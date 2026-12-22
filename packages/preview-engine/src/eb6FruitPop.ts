/** 水果助手实录的漫画字、操作演示和展映遮幅。画面尺寸使用 1920 × 1080 设计坐标。 */
import { B, C, R, Sel, T } from './fxWgKit'
import { fontFamilyOf } from './fontKit'
import { E, clamp, fam, hash, motion, rgba, spring, TAU } from './motionLib/kit'

const show = (...is: string[]) => [{ key: 'design', is }]

export const FRUIT_POP = motion({
  id: 'eb6t-fruit-pop',
  name: '水果助手·漫画快剪',
  cat: 'tutorial',
  sec: 4,
  build: 0.4,
  exit: 0.09,
  exitMode: 'self',
  note: '搬运冲线、人物花字、开关、递增计数和样片展映。放在口播或操作录屏的上方。',
  params: [
    Sel('design', '场景', 'look', 'rush', [
      ['rush', '水果搬运'],
      ['hero', '左右大字'],
      ['identity', '人物旁白'],
      ['guide', '操作演示'],
      ['count', '风格计数'],
      ['demo', '样片展映'],
      ['command', '输入指令'],
      ['loop', '片头回放']
    ]),
    B('showApple', '显示手绘苹果贴纸', 'look', true),
    T('tag', '上标', '水果助手  /  搬运中'),
    T('headline', '主标题或目标数', '苹果出动'),
    T('detail', '下标或指令（分行用 |）', '01 / 04'),
    C('accent', '强调色', '#daff36'),
    C('ink', '描边和底色', '#181328'),
    C('cream', '亮字和高光', '#fffdf0'),
    C('berry', '水果和撞色', '#ff485d'),
    Sel('typeface', '标题字体', 'look', 'sans', [
      ['sans', '粗黑'],
      ['round', '圆体'],
      ['serif', '宋体'],
      ['kai', '楷体']
    ]),
    R('mass', '标题字号比例', 'transform', 0.58, 1.45, 0.01, 1),
    R('edge', '文字描边宽度', 'look', 0, 2.5, 0.05, 1),
    R('slant', '标题倾角', 'transform', -14, 14, 1, -5, '°'),
    R('arrive', '弹入用时', 'anim', 0.09, 1, 0.01, 0.32, '秒'),
    R('tempo', '点缀动画速度', 'anim', 0.2, 4, 0.05, 1),
    R('density', '速度线和星点数量', 'look', 5, 72, 1, 28),
    R('drift', '装饰浮动幅度', 'anim', 0, 2, 0.05, 1),
    { ...R('landX', '动作落点 X', 'transform', 0, 1, 0.001, 0.25), when: show('rush') },
    { ...R('landY', '动作落点 Y', 'transform', 0, 1, 0.001, 0.7), when: show('rush') },
    { ...R('blast', '落地冲击范围', 'look', 0.25, 2, 0.05, 1), when: show('rush') },
    {
      ...Sel('actionType', '动作类型', 'anim', 'carry', [
        ['carry', '搬运'],
        ['cut', '剪切'],
        ['type', '打字']
      ]),
      when: show('rush')
    },
    { ...R('impactAt', '落地时刻占片长', 'anim', 0.1, 0.96, 0.01, 0.75), when: show('rush') },
    {
      ...Sel('side', '标题位置', 'transform', 'right', [
        ['left', '人物左边'],
        ['right', '人物右边']
      ]),
      when: show('identity')
    },
    {
      ...Sel('action', '演示动作', 'anim', 'switch', [
        ['switch', '打开开关'],
        ['play', '点击预览']
      ]),
      when: show('guide')
    },
    { ...R('rollSec', '数字滚动时间', 'anim', 0.1, 4, 0.05, 0.92, '秒'), when: show('count') },
    {
      ...Sel('aspect', '样片取景', 'transform', 'tall', [
        ['wide', '横屏'],
        ['tall', '竖屏']
      ]),
      when: show('demo')
    },
    { ...R('monitorX', '监视器中心 X', 'transform', 0, 1, 0.001, 0.57), when: show('loop') },
    { ...R('monitorY', '监视器中心 Y', 'transform', 0, 1, 0.001, 0.285), when: show('loop') },
    { ...R('monitorW', '监视器宽度', 'transform', 0.1, 1, 0.001, 0.36), when: show('loop') },
    { ...R('monitorH', '监视器高度', 'transform', 0.1, 1, 0.001, 0.36), when: show('loop') }
  ],
  draw(m) {
    const { c, t, D } = m
    const mode = m.s('design'),
      tag = m.s('tag'),
      head = m.s('headline'),
      sub = m.s('detail')
    const light = m.col('cream'),
      dark = m.col('ink'),
      green = m.col('accent'),
      red = m.col('berry')
    const face = fontFamilyOf(m.s('typeface'))
    const mass = m.n('mass'),
      edge = m.n('edge'),
      angle = (m.n('slant') * Math.PI) / 180
    const density = Math.round(m.n('density')),
      time = t * m.n('tempo'),
      drift = m.n('drift')
    const float = (i: number) => Math.sin(time * 4.6 + i) * drift
    const k = t / Math.min(m.n('arrive'), D * 0.64)
    const grow = (delay = 0) => spring((k - delay) * 0.31, 18, 0.55)
    const ramp = (v: number) => E.out3(clamp(v))
    const end = mode === 'rush' || mode === 'demo' || mode === 'command' ? 1 : clamp((D - t) / 0.105)
    c.translate(m.w / 2, m.h / 2)
    const fit = Math.min(m.w / 1920, m.h / 1080)
    c.scale(fit, fit)
    c.translate(-960, -540)
    c.globalAlpha *= end
    c.lineJoin = 'round'
    c.lineCap = 'round'
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    const at = (x: number, y: number, r: number, s: number, paint: () => void) => {
      if (s <= 0) return
      c.save()
      c.translate(x, y)
      c.rotate(r)
      c.scale(s, s)
      paint()
      c.restore()
    }
    function path(points: number[], fill: string, line = '', w = 0) {
      c.beginPath()
      c.moveTo(points[0], points[1])
      for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
      c.closePath()
      c.fillStyle = fill
      c.fill()
      if (line && w > 0) {
        c.strokeStyle = line
        c.lineWidth = w
        c.stroke()
      }
    }
    function rect(x: number, y: number, w: number, h: number, r: number, col: string, stroke = '', sw = 0) {
      c.beginPath()
      c.roundRect(x, y, w, h, r)
      c.fillStyle = col
      c.fill()
      if (stroke && sw) {
        c.strokeStyle = stroke
        c.lineWidth = sw
        c.stroke()
      }
    }
    function disc(x: number, y: number, r: number, col: string) {
      c.fillStyle = col
      c.beginPath()
      c.arc(x, y, r, 0, TAU)
      c.fill()
    }
    function star(x: number, y: number, r: number, color: string, a = 0) {
      at(x, y, a, r, () =>
        path([0, -1, 0.22, -0.22, 0.78, 0, 0.22, 0.22, 0, 1, -0.22, 0.22, -0.78, 0, -0.22, -0.22], color, dark, 0.075)
      )
    }
    function label(txt: string, x: number, y: number, size: number, col: string, max: number, heavy = false, family = face) {
      if (!txt) return
      c.font = '900 ' + size + 'px ' + family
      const w = Math.min(max, c.measureText(txt).width)
      if (w <= 0) return
      if (heavy && edge > 0) {
        c.strokeStyle = dark
        c.lineWidth = size * 0.126 * edge
        c.strokeText(txt, x + 3, y + size * 0.068, w)
        c.strokeText(txt, x, y, w)
        c.lineWidth = size * 0.016 * edge
        c.strokeStyle = col
        c.strokeText(txt, x, y, w)
      }
      if (!heavy && edge > 0) {
        c.strokeStyle = col
        c.lineWidth = size * 0.018 * edge
        c.strokeText(txt, x, y, w)
      }
      c.fillStyle = col
      c.fillText(txt, x, y, w)
    }
    function pill(txt: string, x: number, y: number, w: number, color = green, ink = dark) {
      if (!txt) return
      rect(x - w / 2 + 4, y - 25, w, 62, 12, dark)
      rect(x - w / 2, y - 31, w, 62, 12, color, dark, 5)
      label(txt, x, y - 2, 35, ink, w - 32)
    }
    function slash(x: number, y: number, w: number, h: number, col: string) {
      path([x - w / 2 - 4, y + h / 2, x - w / 2 + 18, y - h / 2, x + w / 2 + 20, y - h / 2 - 6, x + w / 2 - 8, y + h / 2 - 7], col)
    }
    function dots(x: number, y: number, r: number, col: string) {
      for (let i = -10; i <= 10; i++)
        for (let j = -8; j <= 8; j++) {
          const q = 1 - Math.hypot(i / 10, j / 8)
          if (q > 0) disc(x + (i * r) / 10, y + (j * r) / 10, (q * r) / 24, col)
        }
    }
    // 漫画苹果贴纸。叶茎、脸和高光分层，按秒眨眼、弹跳。
    function apple(x: number, y: number, s: number, r = 0) {
      if (!m.b('showApple', true)) return
      at(x, y + float(2) * 9, r + 0.055 * float(1), s, () => {
        c.beginPath()
        c.moveTo(0, -57)
        c.bezierCurveTo(-116, -108, -101, 97, -10, 65)
        c.bezierCurveTo(83, 103, 117, -107, 0, -57)
        c.closePath()
        c.lineWidth = 20
        c.strokeStyle = light
        c.stroke()
        c.lineWidth = 8
        c.strokeStyle = dark
        c.stroke()
        c.fillStyle = red
        c.fill()
        c.beginPath()
        c.moveTo(-1, -55)
        c.quadraticCurveTo(-4, -85, -21, -96)
        c.stroke()
        c.beginPath()
        c.moveTo(0, -60)
        c.quadraticCurveTo(7, -107, 62, -96)
        c.quadraticCurveTo(51, -49, 0, -60)
        c.fillStyle = green
        c.fill()
        c.stroke()
        const blink = Math.sin(time * 3.7) > 0.97 ? 0.11 : 1
        for (const side of [-1, 1]) {
          at(30 * side, 0, 0, 1, () => {
            c.scale(1, blink)
            rect(-7, -13, 14, 26, 7, dark)
            disc(-1, -6, 2.8, light)
          })
          rect(side * 44 - 10, 14, 20, 9, 5, '#ffb6a1')
        }
        c.lineWidth = 6
        c.beginPath()
        c.moveTo(-11, 10)
        c.quadraticCurveTo(0, 26, 11, 10)
        c.stroke()
        c.strokeStyle = light
        c.lineWidth = 9
        c.beginPath()
        c.moveTo(-52, -23)
        c.quadraticCurveTo(-49, -38, -35, -40)
        c.stroke()
      })
    }
    function splinters(x: number, y: number, u: number, rad: number) {
      if (u <= 0 || u >= 1) return
      const q = E.out3(u)
      for (let i = 0; i < density; i++) {
        const a = (TAU * i) / density + 0.09 * time
        const l = rad * (0.53 + hash(i) * 0.56) * q
        const col = [red, light, green][i % 3]
        at(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.68, a + u * 4, Math.sqrt(1 - u), () => {
          if (i % 4 === 0) star(0, 0, 31, col)
          else rect(-7, -19, 14, 38, 3, col, dark, 2)
        })
      }
    }
    function lines(amt: number) {
      for (let i = 0; i < density; i++) {
        const a = (TAU * (i + 0.23 * hash(i))) / density
        const f = 0.5 + 0.5 * Math.cos(time * 19 + i * 4.81)
        const dx = Math.cos(a),
          dy = Math.sin(a)
        const dist = Math.min(980 / Math.abs(dx), 555 / Math.abs(dy))
        at(960 + dx * dist, 540 + dy * dist, a, 1, () => {
          path([15, -2 - 7 * f, -amt * (0.24 + f) * dist, 0, 15, 2 + 7 * f], rgba([light, green, light, red][i % 4], 0.38 + 0.55 * f))
        })
      }
    }
    function cursor(x: number, y: number, s: number) {
      at(x, y, -0.16, s, () => path([0, 0, 0, 91, 24, 69, 44, 109, 65, 96, 43, 58, 78, 55], light, dark, 7))
    }
    if (mode === 'rush') {
      const impact = m.n('impactAt')
      const hit = t / D - impact,
        bang = Math.exp(-Math.abs(hit) * 14)
      lines(0.11 + bang * 0.19)
      // 跟准每次落轨的实际位置。先收紧弧线，再向外弹出双圈和星屑。
      const px = m.n('landX') * 1920,
        py = m.n('landY') * 1080
      const radius = m.n('blast')
      const action = m.s('actionType')
      const u = clamp((hit + 0.055) / 0.28)
      at(px, py, 0, radius, () => {
        const a = clamp(1 - Math.abs(hit) * 3.65)
        if (a > 0) {
          c.save()
          c.globalAlpha *= a
          for (const i of [0, 1]) {
            const size = 112 + E.out2(u) * 148 - i * 22
            c.beginPath()
            c.ellipse(0, 0, size, size * 0.32, 0, 0, TAU)
            c.strokeStyle = i ? light : green
            c.lineWidth = (i ? 6 : 11) * (1 - u) + 1
            c.stroke()
          }
          if (action === 'cut') {
            const x = 28 * (1 - u)
            path([-8 + x, -203, 19 + x, -27, 6 + x, -32, 12 + x, 146, -19 + x, -8, -5 + x, -3], light, green, 4)
          }
          if (action === 'type') {
            for (let i = 0; i < 3; i++) rect(i * 50 + 82, -32 - 44 * E.out3(u), 38, 64, 5, i === 1 ? light : green, dark, 3)
          }
          c.restore()
        }
        splinters(0, 0, u, 263)
      })
      const x = 1520,
        y = 272
      dots(x, y, 338, rgba(dark, 0.66))
      splinters(x, y, hit * 2.25, 460)
      at(x + 65 * (1 - ramp(k)), y + float(3) * 7, angle + 0.02 * float(4), 0.83 + 0.17 * grow() + 0.08 * bang, () => {
        slash(0, 8, 560, 139, dark)
        slash(-4, -1, 542, 138, green)
        pill(tag, -72, -113, 372, dark, light)
        label(head, 0, -11, 114 * mass, dark, 491)
        at(140, 113, -0.05, 1, () => pill(sub, 0, 0, 207, light))
        star(280, -90, 45 + bang * 10, light)
        star(-289, 64, 38, green, -0.2)
        apple(-215, 130, 0.78)
      })
      return
    }
    if (mode === 'hero') {
      const w = Math.ceil(Array.from(head).length / 2)
      const words = [Array.from(head).slice(0, w).join(''), Array.from(head).slice(w).join('')]
      lines(0.16)
      splinters(970, 427, k * 0.26, 1120)
      for (const i of [0, 1]) {
        const dir = i ? 1 : -1,
          q = grow(i * 0.46)
        at(960 + dir * 610, 445 + dir * 62 + float(i) * 9, angle, q, () => {
          dots(0, 0, 360, rgba(dark, 0.38))
          slash(4, 72, 566, 113, i ? red : green)
          label(words[i], 0, -26, 251 * mass, i ? green : light, 560, true)
          pill(i ? sub : tag, dir * 64, -209, 272, i ? light : green)
          star(dir * 232, 144, 57, light)
          if (i) apple(-134, 197, 0.98)
        })
      }
      return
    }

    if (mode === 'identity') {
      const dir = m.s('side') === 'left' ? -1 : 1
      const cx = dir < 0 ? 382 : 1540
      const cy = 412
      dots(cx, cy, 344, rgba(dark, 0.48))
      splinters(cx, cy, k * 0.38, 385)
      at(cx + dir * 194 * (1 - ramp(k)), cy + float(3) * 6, angle, 0.68 + 0.32 * grow(), () => {
        // 指向主持人的对白尖角，文字错位压在手绘色条上。
        path([dir * -205, 49, dir * -339, 124, dir * -263, -27], light, dark, 8)
        slash(0, 49, 546, 101, red)
        label(head, 0, -30, 135 * mass, green, 565, true)
        pill(sub, 8, 127, Math.min(560, Math.max(330, sub.length * 34 + 48)), light)
        at(-86, -169, 0.035, grow(0.35), () => pill(tag, 0, 0, 282, green))
        star(237, -132, 41 + float(3) * 6, light)
        star(-252, 121, 33, green, 0.31)
        apple(158, -159, 0.8)
      })
      return
    }
    if (mode === 'guide') {
      const x = 416,
        y = 467
      const play = m.s('action') === 'play'
      const snap = clamp((t / D - 0.52) * 9)
      const press = E.io3(snap)
      const arrive = E.io3(clamp((t / D - 0.17) * 2.7))
      at(x - 250 * (1 - ramp(k)), y + float(2) * 4, angle * 0.26, 0.92 + grow() * 0.08, () => {
        dots(0, 0, 390, rgba(dark, 0.45))
        rect(-321, -184, 651, 412, 34, dark)
        rect(-331, -201, 651, 412, 34, light, dark, 9)
        for (const i of [0, 1, 2]) disc(-283 + i * 32, -150, 9, [red, green, dark][i])
        label(sub, 78, -151, 39, dark, 386)
        rect(-330, -106, 649, 7, 0, dark)
        pill(tag, -157, -244, 306, green)
        label(head, -76, 46, 74 * mass, dark, 395)
        const sw = 183
        if (play) {
          disc(sw, 48, 61 + grow(0.42) * 7, dark)
          disc(sw, 44, 57, press > 0.4 ? green : red)
          path([sw - 15, 14, sw - 15, 74, sw + 31, 44], dark)
        } else {
          rect(sw - 92, 0, 184, 94, 48, press > 0.4 ? green : '#c4c1ce', dark, 6)
          disc(sw - 44 + 88 * press, 47, 36, dark)
          disc(sw - 44 + 88 * press, 45, 30, light)
        }
        splinters(sw, 40, snap, 237)
        cursor(sw + 6 + 125 * (1 - arrive), 52 + 185 * (1 - arrive), 1.01 - 0.18 * Math.sin(snap * Math.PI))
        apple(-248, 204, 1.08)
        star(288, -206, 60 + float(1) * 9, green)
      })
      return
    }
    if (mode === 'count') {
      const n = Number(head)
      const roll = clamp(t / Math.min(D * 0.83, m.n('rollSec')))
      const digits = Number.isFinite(n) ? String(Math.round(n * E.out2(roll))) : head
      const fin = Math.max(0, t - Math.min(D * 0.83, m.n('rollSec')))
      at(418, 462, angle * 0.85, 0.83 + 0.17 * grow() + Math.sin(fin * 15) * 0.13 * Math.exp(-fin * 4), () => {
        dots(0, 0, 417, rgba(dark, 0.72))
        splinters(0, 0, fin * 1.35, 440)
        pill(tag, -136, -225, 313, light)
        slash(3, 64, 627, 116, red)
        label(digits, 0, -4, 366 * mass, green, 601, true, fam('impact'))
        pill(sub, 4, 220, Math.min(668, Math.max(364, sub.length * 37 + 55)), light)
        star(-285, 135, 47, green)
        star(233, -207, 51 + float(1) * 8, light, -0.1)
        apple(91, -229, 0.91)
      })
      return
    }
    if (mode === 'demo' || mode === 'command') {
      const cmd = mode === 'command'
      const wide = cmd || m.s('aspect') === 'wide'
      const x = (cmd ? 0.653 : 0.665) * 1920,
        y = 486
      const w = cmd ? 1080 : wide ? 994 : 454,
        h = cmd ? 594 : wide ? 542 : 820
      // 只在真实视频四周画遮幅，画面留洞。竖版只露出中间的原片，剔除模糊填充。
      c.save()
      c.beginPath()
      c.rect(-1, -1, 1922, 1082)
      c.roundRect(x - w / 2, y - h / 2, w, h, 29)
      c.clip('evenodd')
      c.fillStyle = dark
      c.fillRect(0, 0, 1920, 1080)
      c.strokeStyle = rgba(light, 0.071)
      c.lineWidth = 2
      for (let i = -4; i < 30; i++) {
        const d = i * 84 + ((time * 30) % 84)
        c.beginPath()
        c.moveTo(d, 0)
        c.lineTo(d - 154, 1080)
        c.stroke()
        c.beginPath()
        c.moveTo(0, d)
        c.lineTo(1920, d)
        c.stroke()
      }
      dots(120, 138, 410, rgba(green, 0.42))
      dots(1830, 905, 447, rgba(red, 0.54))
      for (let i = 0; i < density; i++) {
        const px = (hash(i) * 1920 + time * 22) % 1920,
          py = hash(i, 45) * 1040
        if (px > 100 && px < (wide ? 690 : 930) && py > 190 && py < 890) continue
        star(px, py, 6 + hash(i, 3) * 14 + float(i) * 3, i % 2 ? green : light, time + i)
      }
      rect(x - w / 2 + 8, y - h / 2 + 12, w, h, 29, green, green, 24)
      rect(x - w / 2, y - h / 2, w, h, 29, dark, light, 11)
      c.restore()
      if (!wide) {
        for (const sign of [-1, 1])
          for (let i = 0; i < 14; i++) {
            rect(x + sign * (w / 2 + 49) - 13, y - h / 2 + ((i * 58 + time * 94) % 796), 26, 19, 4, light)
          }
      }
      const px = cmd ? 347 : wide ? 387 : 535
      at(px - 200 * (1 - ramp(k)), cmd ? 337 : 468, angle * 0.68, 0.88 + grow() * 0.12, () => {
        pill(tag, -56, -146, 387, green)
        const size = cmd ? 88 : wide ? 108 : 138
        slash(4, 56, px * 1.42, 102, red)
        label(head, 0, -3, size * mass, light, px * 1.65, true)
        if (!cmd) label(sub, 0, 162, 44, green, px * 1.65)
        apple(165, -166, 0.91)
        star(-px * 0.81, -109, 42, light, 0.1)
      })
      if (cmd) {
        const lines = sub.split('|').slice(0, 3)
        for (const [i, txt] of lines.entries()) {
          const progress = clamp((t / D - i * 0.25) * 5)
          const y = 522 + i * 102
          rect(87, y, 53, 53, 12, progress === 1 ? green : dark, light, 4)
          if (progress === 1) {
            c.lineWidth = 7
            c.strokeStyle = dark
            c.beginPath()
            c.moveTo(99, y + 26)
            c.lineTo(112, y + 38)
            c.lineTo(130, y + 14)
            c.stroke()
          }
          c.textAlign = 'left'
          label(
            txt.slice(0, Math.ceil(progress * txt.length)) + (progress < 1 && progress > 0 ? '▍' : ''),
            173,
            y + 23,
            50,
            light,
            457
          )
        }
      }
      return
    }
    if (mode === 'loop') {
      const cx = m.n('monitorX') * 1920,
        cy = m.n('monitorY') * 1080
      const w = m.n('monitorW') * 1920,
        h = m.n('monitorH') * 1080
      c.beginPath()
      c.rect(-2, -2, 1924, 1084)
      c.roundRect(cx - w / 2, cy - h / 2, w, h, 9)
      c.fillStyle = rgba(dark, 0.45 * ramp(k))
      c.fill('evenodd')
      c.lineWidth = 7
      c.strokeStyle = green
      c.beginPath()
      c.roundRect(cx - w / 2, cy - h / 2, w, h, 9)
      c.stroke()
      at(378 - 120 * (1 - ramp(k)), 498, angle, 0.87 + 0.13 * grow(), () => {
        pill(tag, -76, -116, 330, green)
        label(head, 0, 0, 95 * mass, light, 540, true)
        pill(sub, -85, 137, 189, red)
        apple(145, 154, 0.92)
        for (let i = 0; i < 3; i++) {
          const x = 127 + i * 53 + float(i) * 7
          path([x, -114, x + 42, -148, x + 42, -80], green, dark, 5)
        }
      })
      lines(0.09)
      cursor(cx + w * 0.34, cy + h / 2 + float(1) * 11, 1)
    }
  }
})
