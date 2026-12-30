import { MV18_PRESETS, mv18Id, mv18Photo } from '@kb/project-schema'
import { effectFontOptions } from './effectFonts'
import { P } from './motionLib/kit'
import { numParam, strParam, type MotionValues } from './motionParams'
import type { Ctx, Pict } from './fxWgKit'
import type { EffectAssetDef } from './effects'
import { artwork, composite, type Shot, type Plane } from './mv18WebGL'
import { retroArt, ease, sat, pens, rand } from './mv18Art'
import { collage, car } from './mv18Collage'
const samples = [
  '汽水|夏天',
  '风吹过|那年的海',
  '雨夜|霓虹',
  '听见|街角的歌',
  '心跳|加速',
  '今夜|不打烊',
  'Oh|honey|hold|me',
  'I|KNOW|YOUR|NAME',
  'Chase|the|wind',
  'LET|IT|SHINE',
  'my|best|friend',
  'ON THE|STREET|I GO|WILD',
  'STILL|I RUN|INTO|THE|WIDE|BLUE',
  'STAY|WITH|ME',
  'Out|of|orbit',
  'WE FOUND|a little|magic',
  'FOLLOW|THE|SIGNS',
  'WE|CHASE|THE|LAST|GOLDEN|LIGHT',
  'TAKE|ME|HOME'
]
const bloom = [0, 0.08, 0.58, 0, 0.04, 0.42, 0.32, 1.18, 0, 0, 0, 0, 0.09, 1.9, 0, 1.1, 0, 0.04, 0]
const hasCold = (n: number) => n !== 7
const look = (n: number) => [12, 13, 16, 18].includes(n)
export const mv18Assets: EffectAssetDef[] = MV18_PRESETS.map(([, name, , base, ink, hot, cold, font], i) => {
  const n = i + 1
  return {
    id: mv18Id(n),
    name: '18 · ' + n + ' ' + name,
    category: 'editor8mv',
    durationFrames: 120,
    params: [
      P.text('text', '歌词（用 | 分词）', samples[i]),
      P.text('wordTimes', '词起点（句内秒数，用 | 分隔）', ''),
      P.pick('font', '主字体', font, effectFontOptions()),
      P.color('ink', '主字色', ink),
      P.color('accent', '强调色', hot),
      ...(hasCold(n) ? [P.color('accent2', '第二配色', cold)] : []),
      P.color('background', '底色', base),
      P.num('backgroundOpacity', '场景不透明度', 1, 0, 1, 0.01),
      P.num('size', '字组缩放', 1, 0.2, 2, 0.02),
      P.num('x', '横向锚点', 0.5, 0, 1, 0.01),
      P.num('y', '纵向锚点', 0.5, 0, 1, 0.01),
      P.num('angle', '字面旋转', 0, -180, 180, 1, '°'),
      P.num('motion', '节拍弹性', 1, 0, 2, 0.05),
      ...(![7, 8, 11, 14, 17, 19].includes(n) ? [P.num('speed', '场景运动速度', 1, 0, 3, 0.05)] : []),
      P.num('inSec', '开场时长', 0.15, 0, 1, 0.01, '秒', 'anim'),
      P.num('outSec', '收尾时长', 0.12, 0, 1, 0.01, '秒', 'anim'),
      P.num('glow', '柔光增益', bloom[i], 0, 3, 0.02),
      P.num('grain', '胶片颗粒', n === 5 ? 0 : 0.054, 0, 0.5, 0.01),
      P.num('rgb', '色散距离', [2, 3, 6, 8, 13, 14, 16].includes(n) ? 1.2 : 0, 0, 12, 0.2, 'px'),
      ...(look(n)
        ? [
            P.num('depth', '立体透视幅度', 1, 0.1, 1.6, 0.02),
            P.num('lens', '镜头畸变', n === 12 ? 0.32 : n === 16 ? 0.22 : 0.04, -0.6, 0.65, 0.01)
          ]
        : []),
      ...(mv18Photo(n)
        ? [
            P.image('img', '场景照片'),
            P.num('scene', '分镜起点', 0, 0, 0.95, 0.01),
            P.num('span', '分镜长度', 1, 0.05, 1, 0.01)
          ]
        : []),
      ...(n === 3 ? [P.text('sub', '译文', '')] : []),
      ...(n === 7 ? [P.num('palette', '彩字起始色序', 0, 0, 4, 1)] : [])
    ]
  }
})
export const mv18Index = new Map(mv18Assets.map((a, i) => [a.id, i + 1]))
export function paintMv18(
  ctx: Ctx,
  n: number,
  width: number,
  height: number,
  values: MotionValues,
  time: number,
  duration: number,
  pic: Pict | null = null,
  collect?: (shot:Shot)=>void
) {
  if (!width || !height) return
  const f=artwork(width,height,values,time,(c,t)=>makeShot(c,n,width,height,values,t,duration,pic))
  if(!f)return
  if(collect)collect(f)
  else composite(ctx,f,values,time,(at,send)=>paintMv18(ctx,n,width,height,values,at,duration,pic,send))
}

function makeShot(c:Ctx,n:number,width:number,height:number,values:MotionValues,time:number,duration:number,pic:Pict|null) {
  const [, , , bg, fg, accent, accent2, family] = MV18_PRESETS[n - 1]
  const num = (k: string, d: number) => numParam(values, k, d),
    str = (k: string, d: string) => strParam(values, k, d)
  const words = str('text', samples[n - 1])
    .split(/[|\n]/)
    .map((x) => x.trim())
    .filter(Boolean)
  if (!words.length) return
  const times = str('wordTimes', '').split('|').map(Number),
    len = words.length,
    D = Math.max(0.01, duration)
  const stamp = (i: number) =>
    i >= len ? D : times.length === len && Number.isFinite(times[i]) ? times[i] : (D * i) / len
  const a = Math.max(
    0,
    words.reduce((last, _, i) => (time >= stamp(i) ? i : last), -1)
  )
  const age = time - stamp(a),
    localT = sat(age / Math.max(0.03, stamp(a + 1) - stamp(a)))
  const m = num('motion', 1),
    speed = num('speed', 1),
    t = time * speed,
    depth = num('depth', 1)
  const beat = Math.exp(-Math.max(0, age) * 9) * m
  const p = sat(time / D),
    u = sat(num('scene', 0) + num('span', 1) * p)
  const enter = ease(time / Math.max(0.001, num('inSec', 0.15))),
    leave = ease((D - time) / Math.max(0.001, num('outSec', 0.12)))
  const S = 1000 / Math.min(width, height),
    W = width * S,
    H = height * S,
    X = (num('x', 0.5) - 0.5) * W,
    Y = (num('y', 0.5) - 0.5) * H
  const font = str('font', family),
    ink = str('ink', fg),
    hot = str('accent', accent),
    cold = str('accent2', accent2)
  const { rect, circle, local } = pens(c, pic)
  const f: Shot = {
    n,
    width,
    height,
    t,
    base: str('background', bg),
    hot,
    cold,
    beat,
    phase: u,
    rot: 0,
    blur: 0,
    lens: num('lens', 0),
    glow: num('glow', bloom[n - 1]),
    grain: num('grain', 0.054),
    rgb: (num('rgb', [2, 3, 6, 8, 13, 14, 16].includes(n) ? 1.2 : 0) * Math.min(width, height)) / 900,
    vignette: [8, 9, 10, 11, 14, 16].includes(n) ? 0.75 : 0.15,
    opacity: num('backgroundOpacity', 1),
    planes: []
  }
  const scale = num('size', 1) * (0.83 + 0.17 * enter) * (0.9 + 0.1 * leave) * (1 + 0.021 * beat)
  const tilt = (num('angle', 0) * Math.PI) / 180
  const draw = (label: string, x: number, y: number, w: number, h: number, color = ink, opt: Partial<Plane> = {}) => {
    const q: Plane = {
      font,
      label,
      w: w * scale,
      h: h * scale,
      color,
      ...opt,
      x: X + (x * Math.cos(tilt) - y * Math.sin(tilt)) * scale,
      y: Y + (x * Math.sin(tilt) + y * Math.cos(tilt)) * scale,
      spin: (opt.spin ?? 0) + tilt,
      alpha: (time < stamp(0) ? 0 : 1) * (opt.alpha ?? 1) * (0.42 + 0.58 * leave) * (0.54 + 0.46 * enter)
    }
    if (q.z != null) q.z *= scale
    f.planes.push(q)
  }
  const join = (s: string[]) => s.join(s.some((w) => /[一-龥]/.test(w)) ? '' : ' ')
  const full = join(words),
    spoken = join(words.slice(0, a + 1)),
    last = words[len - 1]
  const pop = (i: number) => 1 + 0.13 * m * Math.sin(sat((time - stamp(i)) / 0.21) * Math.PI)
  const block = (x: string) => [...x].reduce((s, ch) => s + (/[一-龥]/.test(ch) ? 1 : ch === ' ' ? 0.28 : 0.61), 0)
  if (n <= 6 || n === 16) retroArt(c, n, W, H, t, beat, hot, cold, ink)
  if (mv18Photo(n)) collage(c, pic, n, W, H, t, u, hot, cold, ink, f.base)
  if (n <= 6) {
    const cut = Math.ceil(len / 2),
      rows = len === 1 ? [full] : [join(words.slice(0, cut)), join(words.slice(cut))]
    if (n === 1 || n === 4 || n === 6) {
      const big = n === 4 ? 225 : 185
      rows.forEach((label, i) => {
        const start = i ? cut : 0
        const entry = ease((time - stamp(start) + 0.02) / 0.24)
        const second = rows.length > 1 ? ease((time - stamp(cut)) / 0.25) : 0
        const travel = (1 - entry) * m
        const x = (i - 0.5) * second * (n === 6 ? 0 : 143) + (i ? 1 : -1) * travel * 240
        const y = (i - 0.5) * second * (big + 13) + (n === 4 ? -75 : n === 6 ? 56 : 0) + (n === 6 ? travel * 119 : 0)
        const spin = n === 6 ? 0 : (n === 4 ? -0.14 : -0.098) + travel * (i ? 0.28 : -0.34)
        const k = pop(start) * (1 + (!i && rows.length > 1 ? 0.09 * (1 - second) : 0)),
          w = Math.min(W * (W < H ? 0.69 : 0.77), 1100) * k,
          h = big * k
        const props = {
          spin,
          alpha: i ? entry : 1,
          yaw: n === 6 ? travel * 1.32 : 0,
          skew: n === 4 ? -0.18 : -0.05,
          curve: n === 6 ? 0.69 : 0,
          arc: n === 6 ? 113 : 0
        }
        draw(label, x + 11, y + 19, w * 1.05, h * 1.12, n === 1 ? ink : '#160f2b', { ...props, stroke: 0.11 })
        draw(label, x, y, w * 1.04, h * 1.11, n === 6 ? hot : n === 4 ? '#151427' : '#fffdf2', {
          ...props,
          stroke: 0.087
        })
        draw(label, x, y, w, h, n === 1 ? (i ? hot : ink) : n === 4 ? (i ? hot : ink) : ink, {
          ...props,
          chrome: n === 6,
          to: n === 6 ? cold : undefined
        })
      })
    } else if (n === 2) {
      rows.forEach((label, i) => {
        const start = i ? cut : 0,
          end = i ? len : cut,
          slice = words.slice(start, end)
        const before = block(join(slice.slice(0, Math.max(0, a - start)))),
          next = block(join(slice.slice(0, Math.max(0, a - start + 1))))
        const wipe = a < start ? 0 : a >= end ? 1.02 : (before + (next - before) * sat(localT * 1.28)) / block(label)
        const x = (i - 0.5) * (rows.length - 1) * W * 0.19,
          y = H * 0.205 + i * 114,
          w = Math.min(W * 0.68, 1090)
        draw(label, x + 4, y + 7, w * 1.05, 105, '#170e38', { stroke: 0.14 })
        draw(label, x, y, w * 1.035, 99, '#283c85', { stroke: 0.082 })
        draw(label, x, y, w, 91, ink)
        draw(label, x, y, w, 91, hot, { wipe })
      })
    } else if (n === 3) {
      const glyphs = Array.from(full),
        cols = Math.ceil(glyphs.length / 6),
        rows = Math.ceil(glyphs.length / cols),
        h = Math.min(149, (H * 0.68) / rows, (W * 0.56) / cols)
      const left = (cols - 1) * h * 0.62
      for (let i = 0; i < cols; i++) {
        const x = left - i * h * 1.24
        rect(x, -30, h * 1.16, h * rows + 71, i % 2 ? cold : hot, 14)
        rect(x, -30, h * 1.08, h * rows + 60, '#100a23', 10)
      }
      glyphs.forEach((g, i) => {
        const x = left - Math.floor(i / rows) * h * 1.24,
          y = ((i % rows) - (rows - 1) / 2) * h - 30
        draw(g, x + 3, y + 6, h * 0.93, h * 0.93, hot)
        draw(g, x, y, h * 0.92, h * 0.92, ink, { alpha: i < spoken.length ? 1 : 0.26 })
      })
      if (str('sub', '')) {
        rect(0, H * 0.41, W, 82, '#08091ddd')
        draw(str('sub', ''), 0, H * 0.408, W * 0.85, 43, ink, { font: 'unbounded' })
      }
    } else {
      draw(full, 0, -80, Math.min(W * 0.77, 1040), 122, ink)
      draw(full, 0, -80, Math.min(W * 0.77, 1040), 122, hot, { wipe: (a + sat(localT * 1.35)) / len })
    }
  } else if (n === 7) {
    const tones = [ink, hot, '#86ed6b', '#ffb952', '#ff83ac']
    const count = Math.min(len, 5),
      start = Math.floor(a / count) * count,
      side = count >= 4 && (num('palette', 0) % 2 === 1 || len >= 5),
      rows = Math.min(len - start, count) - (side ? 1 : 0)
    const unit = Math.min(181, (H * 0.72) / Math.max(rows, 1))
    for (let i = start; i <= a; i++) {
      const j = i - start,
        vertical = side && j === count - 1,
        k = pop(i)
      const w = vertical ? unit * rows : Math.min(W * 0.76, 825) - (side ? 93 : 0)
      const col = tones[(Math.round(num('palette', 0)) + Math.floor(j * 0.83)) % 5]
      const sw = Math.min(w, unit * block(words[i]) * 1.34)
      draw(
        words[i],
        vertical ? -Math.min(W * 0.36, 405) : side ? 60 : 0,
        vertical ? 0 : (j - (rows - 1) / 2) * unit,
        sw * k,
        (vertical ? unit * 0.64 : unit * 0.97) * k,
        col,
        {
          spin: vertical ? -Math.PI / 2 : 0,
          to: tones[(Math.round(num('palette', 0)) + Math.ceil(j * 0.83)) % 5],
          stroke: 0.012
        }
      )
    }
  } else if (n === 8) {
    const turn = ease((age + 0.025) / 0.16),
      switchOn = len === 1 || a === len - 1
    f.phase = switchOn ? turn * 0.68 : 0
    const red = switchOn ? ink : hot
    if (switchOn) {
      draw(last, 0, 0, Math.min(1510, W * 0.96) * (0.9 + 0.12 * turn), Math.min(644, H * 0.45), '#0d0408', {
        font: 'serif',
        stretch: true
      })
      if (len > 1) draw(words[a - 1], 0, 0, Math.min(W * 0.6, 760), 147, ink)
    } else if (a === len - 2 && localT > 0.48) {
      draw(spoken, 0, 0, Math.min(W * 0.9, 1160), 129, red, { alpha: 0.82 })
    } else
      for (let i = Math.max(a - 4, 0); i <= a; i++)
        draw(words[i], 0, (i - a / 2) * 157, 710, 122 * pop(i), red, { alpha: i === a ? 0.65 : 0.42 })
    for (let i = 0; i < 170; i++) circle((rand(i) - 0.5) * W, (rand(i + 99) - 0.5) * H, rand(i + 61) * 2.6, ink + '5a')
  } else if (n === 9) {
    const x = u < 0.36 ? W * 0.17 : u < 0.58 ? -W * 0.16 : 0,
      y = u < 0.36 ? -H * 0.19 : u < 0.58 ? -47 : u < 0.82 ? -177 : H * 0.285
    const col = u < 0.145 ? cold : ink
    const opt = { skew: -0.23, spin: u < 0.36 ? -0.089 : u < 0.58 ? -0.47 : 0.04 }
    draw(spoken, x + 4, y + 5, W * 0.56, 97, '#0e192956', opt)
    draw(spoken, x, y, W * 0.56, 97, col, opt)
  } else if (n === 10) {
    const y0 = u > 0.76 ? H * 0.08 : 0,
      x0 = u > 0.15 && u < 0.76 ? W * 0.186 : 0
    const h = Math.min(157, 610 / len),
      baseW = Math.min(x0 ? W * 0.48 : W * 0.78, 827)
    for (let i = 0; i <= a; i++) {
      const letters = Array.from(words[i]),
        unit = Math.min(h * 0.88, baseW / letters.length)
      letters.forEach((g, j) => {
        const id = i * 11 + j,
          k = pop(i),
          spin = (rand(id) - 0.5) * 0.31,
          dy = 40 * (1 - ease((time - stamp(i)) / 0.14))
        const x = x0 + (j - (letters.length - 1) / 2) * unit,
          y = (i - (len - 1) / 2) * h + y0 + (rand(81 + id) - 0.5) * 19 + dy
        const col = [hot, cold, '#151522', ink][id % 4]
        local(
          X + (x * Math.cos(tilt) - y * Math.sin(tilt)) * scale,
          Y + (x * Math.sin(tilt) + y * Math.cos(tilt)) * scale,
          spin + tilt,
          k * scale,
          () => {
            rect(5, 6, unit * 0.96, h * 0.92, '#00000088')
            rect(0, 0, unit * 0.96, h * 0.92, col)
          }
        )
        draw(g, x, y, unit * 0.88 * k, h * 0.77 * k, id % 4 === 3 ? '#191215' : ink, {
          font: j % 2 ? font : 'fraunces',
          spin
        })
      })
    }
  } else if (n === 11) {
    if (u < 0.27) draw(spoken, 0, 330, W * 0.71, 89, ink, { spin: -0.06 })
    else if (u < 0.58) {
      draw(spoken, 4, 6, W * 0.81, 130, ink, { font: 'poppins' })
      draw(spoken, 0, 0, W * 0.81, 130, cold, { font: 'poppins' })
    } else if (u < 0.81) {
      draw(join(words.slice(0, -1)), 0, -143, W * 0.72, 75, cold, { font: 'poppins' })
      draw(last, 0, 23, Math.min(W * 0.85, 1064), 248, hot, {
        font: 'serif',
        skew: -0.29,
        stretch: true,
        alpha: a === len - 1 ? 1 : 0.61
      })
    } else draw(words[a], 0, 160, 339, 63, cold)
  } else if (n === 12) {
    const shift = ease((age + 0.07) / 0.29),
      surge = Math.sin(shift * Math.PI),
      zoom = 1 + depth * (0.58 * surge + 0.28 * (1 - ease((p - 0.78) * 5)))
    f.rot = Math.sin(t * 1.4) * 0.075 * depth
    f.blur = surge * 0.7
    for (let i = Math.max(0, a - 3); i <= a; i++) {
      const j = i % 4,
        row = i - a + Math.min(a, 3) / 2
      const x = (j % 2 ? 88 : -78) + (1 - shift) * 160 * (j % 2 ? 1 : -1)
      const y = row * 182 + Math.min(a, 3) * (1 - shift) * 63
      draw(
        words[i],
        x * zoom,
        y * zoom,
        Math.min(W * 0.81, 995, Math.max(270, block(words[i]) * 177)) * zoom,
        zoom * 172,
        [cold, ink, hot, ink][j],
        {
          spin: -f.rot,
          curve: 1.03 * depth,
          arc: 156 * depth,
          bulge: 76 * depth,
          stretch: true,
          yaw: 0.24 * Math.cos(t * 2)
        }
      )
    }
  } else if (n === 13 || n === 18) {
    // Three faces share the two right-hand edges of a cube. Camera rotations are evaluated from local time, including on seek.
    const orbit = n === 18,
      ix = a % 6,
      first = a - ix,
      side = 305,
      ang = Math.PI / 2
    const A = orbit ? [0, -0.14, -1.18, -1.42, -0.54, -0.08] : [0, -0.05, -1.07, -1.27, -0.43, -0.17]
    const B = orbit ? [0, 0.02, -0.08, -0.32, -1.19, -1.48] : [0, 0, 0.04, -0.16, -0.96, -1.25]
    const C = orbit ? [0, -0.045, -0.28, 0.3, 0.53, 0.08] : [0, -0.03, -0.07, 0.12, 0.42, -0.18]
    const q = ease(age / Math.min(0.52, Math.max(0.12, (stamp(a + 1) - stamp(a)) * 0.8))),
      z = ease((p - 0.81) / 0.17)
    const key = (k: number[], end: number) => (k[Math.max(0, ix - 1)] * (1 - q) + k[ix] * q) * (1 - z) + end * z
    // The fast roll peaks shortly after the top face reaches camera, then all three faces settle in view.
    const roll = ix === 5 ? ease((localT - 0.18) / 0.48) : 0
    const rx = key(B, -0.62),
      ry = key(A, -0.78),
      rz = key(C, 0.32) + (orbit ? Math.sin(t * 1.9) * 0.084 : 0) + (orbit ? 1 : -1) * Math.PI * 2 * roll
    const surge = Math.sin(q * Math.PI)
    f.blur = depth * (0.24 * surge + 0.38 * Math.sin(Math.PI * roll))
    const zoom =
      (0.94 + surge * (orbit ? 0.39 : 0.29) * depth + Math.sin(t * 2) * 0.055 + 0.14 * Math.sin(roll * Math.PI)) *
      (1 - 0.29 * z)
    for (let i = first; i <= a; i++) {
      const j = i - first,
        face = Math.floor(j / 2),
        row = j % 2 ? 135 : -130
      const val = [ink, ink, hot, n === 13 ? ink : cold, n === 13 ? '#ee3829' : '#f30940', n === 13 ? cold : '#ffbc36'][
        j
      ]
      const v = face === 0 ? Math.cos(rx) * Math.cos(ry) : face === 1 ? -Math.sin(ry) : -Math.sin(rx) * Math.cos(ry)
      if (v < 0.04) continue
      const size = face === 2 ? 265 : 249
      draw(words[i], face === 1 ? side : 0, face === 2 ? -side : row, 591, size, val, {
        z: face === 0 ? side : face === 2 ? row : 0,
        yaw: face === 1 ? ang : 0,
        pitch: face === 2 ? ang : 0,
        spin: 0,
        orbit: [rx, ry, rz],
        stretch: true,
        zoom,
        alpha: Math.min(1, v * 4) * (0.85 + 0.15 * pop(i))
      })
    }
  } else if (n === 14) {
    const focus = ease(age / 0.105) * ease((stamp(a + 1) - time) / 0.09),
      label = Array.from(words[a].toUpperCase()).join(' ')
    const w = Math.min(W * 0.72, block(label) * 66 + 23)
    f.blur = 1 - focus
    if (focus < 0.9) rect(0, 0, w, 6, hot + 'ab', 3)
    draw(label, 0, 0, w, 12 + 72 * focus, ink, {
      stretch: true,
      spin: -0.025,
      stroke: 0.019,
      alpha: 0.45 + 0.55 * focus
    })
  } else if (n === 15) {
    const flame = u > 0.215 && u < 0.4
    draw(
      spoken,
      flame ? -W * 0.22 : 0,
      0,
      flame ? W * 0.39 : Math.min(W * 0.59, 762),
      flame ? 76 : u > 0.4 && u < 0.9 ? 71 : 149 + (1 - ease(u * 9)) * 380,
      flame ? cold : ink,
      { spin: -0.062 }
    )
  } else if (n === 16) {
    const offset = Math.floor(a / 3) * 3,
      rows = Math.min(len - offset, 3)
    for (let i = 0; i < rows; i++) {
      const j = offset + i,
        light = i === 0
      const arch = (i === 0 ? 1 : i === 2 ? -1 : 0.05) * 265 * depth
      const h = (light ? 140 : 177) * pop(j),
        w = Math.min(W * 0.86, 900)
      draw(
        words[j],
        0,
        (i - (rows - 1) / 2) * 238 + (i === 0 ? -56 : 0),
        Math.min(w, Math.max(321, block(words[j]) * h * 1.47)),
        h,
        light ? ink : hot,
        {
          font: light ? font : 'serif',
          alpha: j > a ? 0.102 : 1,
          curve: 1.25 * depth,
          arc: arch,
          bulge: 84 * depth,
          stretch: true,
          skew: light ? -0.06 : -0.13,
          to: light ? ink : cold
        }
      )
    }
  } else if (n === 17) {
    const tx = u > 0.59 && u < 0.9 ? -W * 0.105 : 0
    draw(spoken, tx, u > 0.9 ? 0 : H * 0.354, W * 0.61, u > 0.9 ? 54 : 89, ink, {
      spin: u > 0.59 && u < 0.9 ? -0.08 : 0
    })
  } else if (n === 19) {
    if (u < 0.47) {
      draw(spoken, 0, -52, Math.min(W * 0.85, 1160), u < 0.18 ? 382 : 256, ink, {
        spin: Math.PI * (1 - ease(u / 0.16)),
        stretch: true,
        curve: 0.48
      })
      f.overlay = (layer) => car(layer, W, u, hot)
    } else if (u < 0.72) {
      rect(0, 169, Math.min(W * 0.81, 722), 145, '#233a2d', 22)
      draw(words[a], 0, 165, W * 0.68, 105, ink)
    } else
      for (let i = 0; i < len; i++)
        draw(words[i], 0, (i - a + 1 - localT) * 145, W * 0.76, 125, ink, { spin: -0.16, alpha: i === a ? 1 : 0.4 })
  }
  return f
}
