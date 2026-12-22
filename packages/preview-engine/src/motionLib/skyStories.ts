/** 天上有只橘 / 铅笔火箭。人物、道具和声音在时间线上，文字和夜空始终按工程像素绘制。 */
import { P, clamp, fam, motion, rgba, type Fam, type M } from './kit'
import type { MotionParamDef } from '../motionParams'

const only = (p: MotionParamDef, key: string, ...is: string[]): MotionParamDef => ({ ...p, when: [{ key, is }] })
const font = () =>
  P.pick('face', '字体', 'sans', [
    ['sans', '黑体'],
    ['round', '圆体'],
    ['serif', '宋体'],
    ['kai', '楷体']
  ])
const tau = Math.PI * 2
const random = (k: number) => {
  const q = Math.sin(k * 83.19 + 172.8) * 83512.49
  return q - Math.floor(q)
}

function glow(m: M, x: number, y: number, radius: number, color: string, strength: number) {
  if (radius <= 0 || strength <= 0) return
  const c = m.c
  const gr = c.createRadialGradient(x, y, 0, x, y, radius)
  gr.addColorStop(0, rgba(color, strength))
  gr.addColorStop(1, rgba(color, 0))
  c.fillStyle = gr
  c.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
}

function star(m: M, x: number, y: number, size: number, color: string, angle: number, points = 4) {
  const c = m.c
  c.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const a = angle + (i * Math.PI) / points
    const d = size * (i % 2 ? (points === 4 ? 0.21 : 0.56) : 1)
    c.lineTo(x + d * Math.sin(a), y - d * Math.cos(a))
  }
  c.closePath()
  c.fillStyle = color
  c.fill()
}

function night(m: M) {
  const { c, w, h, S, p } = m
  const tint = m.col('starlight'),
    sky = c.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, m.col('zenith'))
  sky.addColorStop(0.6, m.col('dusk'))
  sky.addColorStop(1, m.col('horizon'))
  c.fillStyle = sky
  c.fillRect(0, 0, w, h)
  const tick = m.t * m.n('drift')
  glow(m, w * 0.26, h * 0.32, S * 0.84, m.col('dusk'), 0.56)
  const count = Math.round(m.n('stars'))
  for (let j = 0; j < count; j++) {
    const x = w * ((random(j) + 0.004 * tick) % 1),
      y = h * random(j + 1145)
    const blink = 0.63 + 0.36 * Math.cos(128 * random(j + 1550) + tick * 2.3)
    const radius = S * m.n('starSize') * (0.00073 + Math.pow(random(j + 1254), 9) * 0.012) * blink
    if (radius > S * 0.003) {
      glow(m, x, y, radius * 3.4, tint, 0.23)
      star(m, x, y, radius, tint, blink * 0.34)
    } else {
      c.fillStyle = rgba(tint, blink)
      c.beginPath()
      c.arc(x, y, radius, 0, tau)
      c.fill()
    }
  }
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 14; j++) {
      const x = ((j - 0.7) * w) / 11 + S * 0.026 * Math.sin(tick * 0.37 + i)
      const r = w * (0.085 + 0.058 * random(23 * i + j))
      const y = h * m.n('cloudLine') + r + h * (i * 0.12 - 0.31 * Math.abs(x / w - 0.5) - random(j + 56) * 0.103)
      const mist = c.createRadialGradient(x, y, 0, x, y, r)
      mist.addColorStop(0, m.col('dusk'))
      mist.addColorStop(0.81, m.col('cloud'))
      mist.addColorStop(1, m.col('horizon'))
      c.fillStyle = mist
      c.beginPath()
      c.arc(x, y, r, 0, tau)
      c.fill()
    }
  }
  const motif = m.s('motif')
  if (motif === 'moon') {
    const r = h * m.n('radius') * (1 + 0.034 * Math.sin(tick * 1.61))
    const x = w * m.n('moonX'),
      y = h * m.n('moonY')
    glow(m, x, y, r * 1.68, tint, 0.86)
    c.lineWidth = S * 0.002
    for (const scale of [1.08, 1.19]) {
      c.beginPath()
      c.arc(x, y, scale * r, 0, tau)
      c.strokeStyle = rgba(tint, 0.57)
      c.stroke()
    }
    c.beginPath()
    c.arc(x, y, r, 0, tau)
    c.fillStyle = tint
    c.fill()
    for (let j = 0; j < 9; j++) {
      const a = (j / 9) * tau + tick * 0.36
      star(m, x + 1.17 * r * Math.sin(a), y + 1.17 * r * Math.cos(a), S * (0.016 + 0.015 * random(j)), tint, a)
    }
  } else if (motif === 'wish') {
    const left = m.s('direction') === 'left' ? 1 : -1
    const x = w * (0.5 + left * (0.37 - 0.98 * p)),
      y = h * (0.113 + p * m.n('fall'))
    const length = S * m.n('trail')
    const g = c.createLinearGradient(x, y, x + left * length, y - length * 0.46)
    g.addColorStop(0, tint)
    g.addColorStop(1, rgba(tint, 0))
    for (let i = -1; i <= 1; i++) {
      c.beginPath()
      c.moveTo(x, y + i * S * 0.019)
      c.lineTo(x + left * length, y + i * S * 0.035 - length * 0.46)
      c.strokeStyle = g
      c.lineWidth = S * (i ? 0.005 : 0.012)
      c.stroke()
    }
    const size = m.n('wishSize') * S
    glow(m, x, y, size * 3.4, tint, 0.79)
    star(m, x, y, size, tint, 4 * p, 5)
    star(m, x, y, size * 0.74, '#FFFFFF', 4 * p, 5)
  }
}

function bubble(m: M) {
  const { c, S, w, h, p } = m
  const q = clamp((p + 0.015) / m.n('enterPart'))
  const k = m.s('entry') === 'slide' ? 1 : 1 + (q - 1) ** 2 * (2.48 * q - 0.77)
  const size = S * m.n('typeSize')
  const x = w * m.n('anchorX'),
    y = h * m.n('anchorY')
  const s = m.s('phrase')
  c.save()
  m.alpha(clamp((1 - p) / m.n('leavePart')) * clamp(0.65 + q))
  c.translate(x, y + (m.s('entry') === 'slide' ? (1 - q) ** 2 * size : 0))
  c.rotate((m.n('tilt') * Math.PI) / 180)
  c.scale(k, k)
  c.font = '900 ' + size + 'px ' + fam(m.s('face') as Fam)
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  c.lineJoin = 'round'
  const max = w * m.n('textWidth')
  const border = m.col('border')
  c.strokeStyle = border
  c.shadowColor = rgba(border, 0.75)
  c.shadowOffsetY = size * m.n('shadowDrop')
  c.lineWidth = size * m.n('outline')
  c.strokeText(s, 0, 0, max)
  c.shadowColor = 'transparent'
  c.strokeStyle = c.fillStyle = m.col('ink')
  c.lineWidth = size * 0.031
  c.strokeText(s, 0, 0, max)
  c.fillText(s, 0, 0, max)
  const sparks = Math.round(m.n('sparks'))
  if (sparks) {
    const half = Math.min(max, c.measureText(s).width) / 2
    for (let i = 0; i < sparks; i++) {
      const side = i % 2 ? 1 : -1
      const distance = size * (0.41 + m.n('scatter') * p * (0.7 + random(i)))
      const u = side * (half + distance * (0.4 + random(i + 173)))
      const v = distance * (random(i + 14) * 2.7 - 1.35)
      star(m, u, v, size * m.n('sparkSize') * (1 - p * 0.78), m.col('sparkInk'), 2 * p + i)
    }
  }
  c.restore()
}

function flight(m: M) {
  const { c, w, h, S, p } = m
  const ac = m.col('accent'),
    fg = m.col('ink'),
    ring = m.s('layout') === 'count'
  const x = w * m.n('anchorX'),
    y = h * m.n('anchorY')
  const size = S * m.n('typeSize')
  const slide = Math.pow(1 - clamp(p / m.n('enterPart')), 3)
  const back = c.createLinearGradient(0, y - size * 1.95, 0, y + size * 1.95)
  back.addColorStop(0, 'transparent')
  back.addColorStop(0.5, rgba(m.col('veil'), m.n('shade')))
  back.addColorStop(1, 'transparent')
  c.fillStyle = back
  c.fillRect(0, 0, w, h)
  c.save()
  c.translate(x, y + slide * size * 0.62)
  m.alpha(clamp((1 - p) / m.n('leavePart')))
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  if (ring) {
    const r = size * m.n('dial')
    c.beginPath()
    c.arc(r, 0, r, -Math.PI / 2, -Math.PI / 2 + tau * (1 - p))
    c.strokeStyle = ac
    c.lineWidth = size * m.n('weight')
    c.stroke()
    c.textAlign = 'center'
    c.font = '900 ' + r * 1.35 + 'px ' + fam('num')
    c.fillStyle = fg
    c.fillText(m.s('digit'), r, 0, r * 1.45)
    c.textAlign = 'left'
    c.translate(2 * r + size * 0.45, 0)
  }
  const lineWidth = w * m.n('textWidth')
  c.fillStyle = ac
  c.font = '900 ' + size * (ring ? 0.43 : 1) + 'px ' + fam(m.s('face') as Fam)
  c.fillText(m.s('kicker'), 0, -size * 0.56, lineWidth)
  c.fillStyle = fg
  c.font = '900 ' + size + 'px ' + fam(m.s('face') as Fam)
  c.fillText(m.s('headline'), 0, size * (ring ? 0.29 : 0.59), lineWidth)
  const length = size * m.n('rule')
  c.fillStyle = ac
  c.fillRect(0, size * 1.12, length * (1 - slide * 0.6), size * 0.035)
  c.restore()
}

/** 与铅笔的正交相机使用同一条 24 帧轨迹。以画面高度为基准，横画幅不裁切发光。 */
function exhaust(m: M) {
  const { c, w, h, S } = m
  const smooth = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v))
  const f = Math.min(167, Math.floor(m.p * 168 + 0.0001))
  const n = f + 24
  const arc = smooth((n - 78) / 109),
    k = (n - 36) / 155
  const lens = n < 36 ? 4.82 - 1.04 * smooth(n / 35) : 20.15 - 3.1 * smooth(2 * k) + 3.3 * arc
  const height = Math.min(h, w / (h > w ? 9 / 16 : 16 / 9))
  const manual = m.s('mount') === 'fixed'
  const x = manual ? w * m.n('nozzleX') : w * 0.5 - (arc * 0.238 * height * 9) / 16
  const y = manual
    ? h * m.n('nozzleY')
    : h * 0.5 + height * (n < 36 ? 0.134 - 0.041 * smooth(n / 35) : 0.336 - 0.119 * smooth(k * 2.3) + 0.012 * arc)
  const angle = manual ? (Math.PI * m.n('bearing')) / 180 : arc * Math.PI * 0.15
  const radius = m.n('jetRadius') * (manual ? S * 0.048 : (0.407 * height) / lens)
  const phase = m.t * 24 * m.n('flicker')
  const length = m.n('jetLength') * radius * (1 + 0.055 * Math.sin(phase * 12.87)) * clamp((m.p + 0.006) / m.n('ignite'))
  const fire = m.col('jetEdge'),
    hot = m.col('jetBody'),
    core = m.col('jetCore')
  const light = m.n('flare')
  const flare = (rx: number, ry: number, color: string, a: number) => {
    c.save()
    c.scale(rx, ry)
    glow(m, 0, 0, 1, color, clamp(a * light))
    c.restore()
  }
  c.save()
  c.translate(x, y)
  c.save()
  c.rotate(angle)
  c.save()
  c.translate(0, length * 0.34)
  flare(4 * radius, length, fire, 0.56)
  flare(2.42 * radius, length * 0.68, hot, 0.73)
  c.restore()
  const rough = m.n('turbulence')
  for (let j = 0; j < 5; j++) {
    const len = length * (1 - j * 0.126)
    const shade = [fire, hot, hot, core, '#FFFFFF'][j]
    const ramp = c.createLinearGradient(0, 0, 0, len)
    ramp.addColorStop(0, shade)
    ramp.addColorStop(0.33, rgba(shade, 0.91))
    ramp.addColorStop(0.77, rgba(shade, 0.5))
    ramp.addColorStop(1, rgba(shade, 0))
    c.beginPath()
    for (const sign of [1, -1]) {
      for (let i = 0; i <= 80; i++) {
        const u = sign > 0 ? i / 80 : 1 - i / 80
        const wave =
          0.16 * Math.sin(26 * u - phase * 1.9 + sign) +
          0.12 * Math.sin(49 * u - phase * 2.73) +
          0.076 * Math.cos(169 * u - phase * 1.94 + sign)
        const half =
          radius * (1.33 - j * 0.2) * (0.88 + 0.21 * Math.sin(19 * u) + wave * rough * (0.32 + u * 1.7)) * Math.sqrt(1 - u)
        c.lineTo(0.17 * radius * u * Math.sin(15 * u - phase * 0.65) + sign * half, u * len - radius * 0.05)
      }
    }
    c.closePath()
    c.fillStyle = ramp
    c.fill()
  }
  const count = Math.round(m.n('embers'))
  for (let i = 0; i < count; i++) {
    const u = (random(i) + phase * (0.046 + random(i + 68) * 0.059)) % 1
    const px = (random(i + 139) - 0.5) * radius * (9 * u + 1.53)
    c.strokeStyle = rgba(i % 2 ? hot : core, (1 - u) * 0.92)
    c.lineWidth = Math.max(0.6, radius * (0.02 + random(i + 243) * 0.036))
    c.beginPath()
    c.moveTo(px, u * length)
    c.lineTo(px * 1.03, (u + 0.017 + random(i + 57) * 0.031) * length)
    c.stroke()
  }
  c.restore()
  flare(radius * 2.12, radius * 1.68, core, 0.77)
  flare(radius * 1.59, radius * 0.71, '#FFFFFF', 0.95)
  flare(S * 0.82, S * 0.005, hot, 0.72)
  flare(S * 0.48, S * 0.002, '#FFFFFF', 0.88)
  if (f < 8) flare(S * 1.27, S * 1.36, hot, 0.45 * (1 - f / 8))
  c.restore()
}

const position = (x: number, y: number, size: number) => [
  P.num('anchorX', '文字锚点 · 横向比例', x, 0.02, 0.98, 0.01),
  P.num('anchorY', '文字锚点 · 纵向比例', y, 0.03, 0.97, 0.01),
  P.num('typeSize', '字号占短边比例', size, 0.026, 0.155, 0.001, undefined, 'text'),
  P.num('textWidth', '最大行宽占比', 0.86, 0.1, 0.98, 0.01),
  font(),
  P.num('enterPart', '入场时长占比', 0.19, 0.055, 0.53, 0.005, undefined, 'anim'),
  P.num('leavePart', '淡出时长占比', 0.105, 0.02, 0.41, 0.005, undefined, 'anim')
]
const sparkOnly = (p: MotionParamDef): MotionParamDef => ({ ...p, when: [{ key: 'sparks', not: [0] }] })
export const SKY_STORIES = [
  motion({
    id: 'sky-pencil-jet',
    name: '铅笔火箭 · 星火尾焰',
    cat: 'title',
    sec: 7,
    exitMode: 'self',
    note: '透明尾焰。跟随铅笔镜头或改用固定喷口，替换产品后可以重新定位。',
    params: [
      P.pick('mount', '轨迹', 'pencil', [
        ['pencil', '跟随铅笔'],
        ['fixed', '固定喷口']
      ]),
      only(P.num('nozzleX', '喷口横向比例', 0.5, 0, 1, 0.005), 'mount', 'fixed'),
      only(P.num('nozzleY', '喷口纵向比例', 0.45, 0, 1, 0.005), 'mount', 'fixed'),
      only(P.num('bearing', '喷射倾角', 0, -175, 175, 1, '°'), 'mount', 'fixed'),
      P.color('jetEdge', '焰尾颜色', '#FF3B03'),
      P.color('jetBody', '焰身颜色', '#FF9A1A'),
      P.color('jetCore', '焰心颜色', '#FFF38B'),
      P.num('jetLength', '焰长与半径比', 12.4, 1, 24, 0.1),
      P.num('jetRadius', '喷口半径倍率', 1, 0.15, 2.6, 0.01),
      P.num('turbulence', '边缘起伏', 1, 0, 1.4, 0.02),
      P.num('flare', '光晕强度', 1, 0, 1.8, 0.02),
      P.num('embers', '火星数量', 165, 0, 280, 1),
      P.num('flicker', '火焰跃动速度', 1, 0, 2, 0.01, undefined, 'anim'),
      P.num('ignite', '点火时长占比', 0.015, 0.006, 0.35, 0.001, undefined, 'anim')
    ],
    draw: exhaust
  }),
  motion({
    id: 'sky-cat-night',
    name: '橘猫 · 云海星光',
    cat: 'title',
    sec: 4,
    exitMode: 'self',
    note: '夜空和云海，可选许愿流星或替班月亮。放在透明角色下方。',
    params: [
      P.pick('motif', '夜空事件', 'wish', [
        ['stars', '星空'],
        ['wish', '许愿流星'],
        ['moon', '金色月轮']
      ]),
      P.color('zenith', '天顶颜色', '#070C36'),
      P.color('dusk', '暮色', '#3749A4'),
      P.color('horizon', '云边高光', '#F9B7AC'),
      P.color('cloud', '云朵颜色', '#7D70CB'),
      P.color('starlight', '星光颜色', '#FFE59C'),
      P.num('stars', '星点数量', 460, 32, 1250, 1),
      P.num('starSize', '星点大小倍率', 1, 0.2, 2.7, 0.01),
      P.num('cloudLine', '云海起点占画高比例', 0.89, 0.48, 1.29, 0.01),
      P.num('drift', '星云移动与闪烁速度', 1, 0, 3, 0.02, undefined, 'anim'),
      only(P.num('moonX', '月轮中心横向比例', 0.5, 0, 1, 0.01), 'motif', 'moon'),
      only(P.num('moonY', '月轮中心纵向比例', 0.52, 0, 1, 0.01), 'motif', 'moon'),
      only(P.num('radius', '月轮半径占画高比例', 0.207, 0.04, 0.48, 0.001), 'motif', 'moon'),
      only(
        P.pick('direction', '流星方向', 'left', [
          ['left', '向左'],
          ['right', '向右']
        ]),
        'motif',
        'wish'
      ),
      only(P.num('fall', '流星下落比例', 0.31, 0.05, 0.85, 0.01), 'motif', 'wish'),
      only(P.num('wishSize', '流星半径占短边比例', 0.079, 0.015, 0.168, 0.001), 'motif', 'wish'),
      only(P.num('trail', '流星拖尾长度比例', 0.6, 0.08, 1.5, 0.01), 'motif', 'wish')
    ],
    draw: night
  }),
  motion({
    id: 'sky-cat-line',
    name: '橘猫 · 漫画对白',
    cat: 'title',
    sec: 1.4,
    exitMode: 'self',
    note: '透明对白和拟声字，弹跳或滑入，适合短句、咬合与惊讶反应。',
    params: [
      P.text('phrase', '对白或拟声字', '我就咬一小口'),
      P.color('ink', '字色', '#FFDE5E'),
      P.color('border', '描边和阴影颜色', '#211635'),
      P.num('outline', '描边占字号比例', 0.17, 0.03, 0.34, 0.01),
      P.num('shadowDrop', '投影下移占字号比例', 0.095, 0, 0.28, 0.005),
      ...position(0.5, 0.76, 0.087),
      P.num('tilt', '文字倾角', 0, -30, 30, 1, '°'),
      P.pick('entry', '入场方式', 'pop', [
        ['pop', '弹跳'],
        ['slide', '上滑']
      ]),
      P.num('sparks', '两侧星屑数量', 6, 0, 34, 1),
      sparkOnly(P.num('scatter', '星屑扩散倍率', 0.9, 0, 2.6, 0.02)),
      sparkOnly(P.num('sparkSize', '星屑半径占字号比例', 0.19, 0.04, 0.46, 0.01)),
      sparkOnly(P.color('sparkInk', '星屑颜色', '#FFDD65'))
    ],
    draw: bubble
  }),
  motion({
    id: 'sky-pencil-hud',
    name: '铅笔火箭 · 发射仪表',
    cat: 'title',
    sec: 1,
    exitMode: 'self',
    note: '一拍一镜的倒数，或两行揭晓标语。进度环随片段长度倒计时。',
    params: [
      P.pick('layout', '版式', 'count', [
        ['count', '倒数仪表'],
        ['reveal', '双行标语']
      ]),
      only(P.text('digit', '倒数数字', '3'), 'layout', 'count'),
      only(P.num('dial', '圆环半径倍率', 1.02, 0.55, 1.6, 0.01), 'layout', 'count'),
      only(P.num('weight', '环线粗细倍率', 0.04, 0.01, 0.18, 0.005), 'layout', 'count'),
      P.text('kicker', '第一行', 'T − 03'),
      P.text('headline', '第二行', '笔尖就位'),
      P.accent('#FFAD46', '圆环与首行颜色'),
      P.color('ink', '主文字颜色', '#FFFBEC'),
      { ...P.color('veil', '衬底色', '#050D20'), when: [{ key: 'shade', not: [0] }] },
      P.num('shade', '衬底不透明度', 0.57, 0, 1, 0.01),
      P.num('rule', '底线长度倍率', 1.28, 0, 4, 0.01),
      ...position(0.072, 0.768, 0.072)
    ],
    draw: flight
  })
]
