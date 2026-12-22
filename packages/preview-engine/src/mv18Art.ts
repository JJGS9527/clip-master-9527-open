import type { Ctx, Pict } from './fxWgKit'
export const sat = (t: number) => Math.max(0, Math.min(1, t))
export const ease = (t: number) => sat(t) ** 2 * (3 - 2 * sat(t))
export const rand = (i: number) => {
  const x = Math.sin(i * 42.452 + 4.3) * 43758
  return x - Math.floor(x)
}
const tau = Math.PI * 2
export function pens(c: Ctx, image: Pict | null) {
  const rect = (x: number, y: number, w: number, h: number, fill: string, r = 0) => {
    c.fillStyle = fill
    c.beginPath()
    c.roundRect(x - w / 2, y - h / 2, w, h, r)
    c.fill()
  }
  const circle = (x: number, y: number, r: number, fill: string) => {
    c.fillStyle = fill
    c.beginPath()
    c.arc(x, y, Math.max(0.01, r), 0, tau)
    c.fill()
  }
  const path = (fill: string, ...pts: number[]) => {
    c.beginPath()
    c.moveTo(pts[0], pts[1])
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1])
    c.closePath()
    c.fillStyle = fill
    c.fill()
  }
  const line = (fill: string, w: number, ...pts: number[]) => {
    c.strokeStyle = fill
    c.lineWidth = w
    c.beginPath()
    c.moveTo(pts[0], pts[1])
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1])
    c.stroke()
  }
  const star = (x: number, y: number, r: number, fill: string, k = 4) => {
    const pts: number[] = []
    for (let i = 0; i < k * 2; i++) {
      const a = (i * Math.PI) / k
      const h = i % 2 ? r * 0.26 : r
      pts.push(x + Math.sin(a) * h, y + Math.cos(a) * h)
    }
    path(fill, ...pts)
  }
  const local = (x: number, y: number, a: number, k: number, fn: () => void) => {
    c.save()
    c.translate(x, y)
    c.rotate(a)
    c.scale(k, k)
    fn()
    c.restore()
  }
  const photo = (x: number, y: number, w: number, h: number, z = 1, fx = 'none', cy = 0.5, cx = 0.5) => {
    if (!image) {
      rect(x, y, w, h, '#9cc7df')
      circle(x + w * 0.22, y - h * 0.18, h * 0.165, '#ffe3ab')
      path(
        '#345875',
        x - w / 2,
        y + h / 2,
        x - w / 2,
        y + h * 0.13,
        x - w * 0.21,
        y - h * 0.15,
        x + w * 0.2,
        y + h * 0.27,
        x + w / 2,
        y - h * 0.04,
        x + w / 2,
        y + h / 2
      )
      return
    }
    const { img, iw, ih } = image,
      k = Math.max(w / iw, h / ih) * z
    c.save()
    c.filter = fx
    c.drawImage(img, (iw - w / k) * cx, (ih - h / k) * cy, w / k, h / k, x - w / 2, y - h / 2, w, h)
    c.restore()
  }
  const sail = (x: number, y: number, k: number, col: string) =>
    local(x, y, 0, k, () => {
      path(col, -70, 0, 82, -4, 56, 14, -46, 14)
      line(col, 4, 0, -135, 0, 3)
      path(col, -6, -129, -62, -13, -6, -10)
      path(col, 6, -115, 11, -12, 71, -15)
    })
  const icon = (type: number, x: number, y: number, k: number, a: number, t: number) =>
    local(x, y, a, k, () => {
      const d = '#151327',
        w = '#fff7d7'
      if (type % 8 === 0) {
        for (let i = 0; i < 7; i++)
          for (let j = 0; j < 7; j++)
            if (['0110110', '1111111', '1111111', '1111111', '0111110', '0011100', '0001000'][i][j] === '1')
              rect((j - 3) * 15, (i - 3) * 15, 16, 16, i === 1 && j === 1 ? w : i >= 4 ? '#c00a36' : '#f33245')
      }
      if (type % 8 === 1) {
        rect(0, 0, 91, 103, d)
        rect(0, 0, 109, 70, d)
        rect(0, 0, 82, 85, '#ffb726')
        rect(0, 0, 63, 90, '#ffea39')
        rect(2, -3, 12, 54, d)
        rect(-22, -17, 9, 24, w)
      }
      if (type % 8 === 2) {
        circle(0, 0, 55, d)
        for (const r of [39, 46]) {
          c.beginPath()
          c.arc(0, 0, r, 0, tau)
          c.strokeStyle = '#524560'
          c.lineWidth = 2
          c.stroke()
        }
        circle(0, 0, 22, '#c94254')
        circle(0, 0, 7, w)
        rect(0, 14, 4, 6, w)
      }
      if (type % 8 === 3) {
        rect(0, -12, 9, 56, '#346645')
        for (const s of [-1, 1]) {
          rect(29 * s, -31, 41, 31, '#608728')
          rect(31 * s, -45, 36, 20, '#94c830')
        }
        rect(0, 22, 73, 58, d)
        rect(0, 22, 55, 52, '#4d69a6')
        rect(0, 5, 93, 18, '#7897cf')
        rect(-15, 26, 10, 32, w)
      }
      if (type % 8 === 4) {
        rect(0, 0, 116, 74, d)
        rect(0, -25, 116, 22, '#9da1bc')
        rect(-25, -44, 23, 13, d)
        circle(8, 3, 33, w)
        circle(8, 3, 28, d)
        circle(3, -2, 9, '#98d4e9')
        rect(-38, -21, 12, 9, '#ee4830')
      }
      if (type % 8 === 5) {
        rect(0, 0, 120, 84, d)
        rect(0, -6, 106, 51, '#f6999a')
        rect(0, -5, 82, 24, w, 12)
        for (const s of [-1, 1]) circle(s * 27, -4, 9, d)
        rect(0, 33, 73, 15, '#747273')
      }
      if (type % 8 === 6) {
        rect(0, 3, 103, 65, d)
        rect(0, 3, 84, 48, '#878ca9')
        rect(0, -28, 110, 15, w)
        for (let i = 0; i < 5; i++) path(d, -52 + i * 22, -21, -38 + i * 22, -36, -25 + i * 22, -36, -40 + i * 22, -21)
        rect(0, 7, 53, 5, d)
      }
      if (type % 8 === 7) {
        rect(0, 0, 92, 70, d)
        rect(0, 0, 74, 90, d)
        rect(-9, 0, 76, 69, '#ffce44')
        rect(13, -21, 33, 28, w)
        rect(19, -22, 9, 15, d)
        rect(49, 5, 34, 21, '#ff6925')
        rect(-37, 10 + 16 * Math.sin(13 * t), 40, 25, w)
      }
    })
  return { rect, circle, line, path, local, photo, star, icon, sail }
}
export function retroArt(
  c: Ctx,
  n: number,
  W: number,
  H: number,
  t: number,
  beat: number,
  hot: string,
  cold: string,
  ink: string
) {
  const { rect, circle, line, path, star, local, sail, icon } = pens(c, null),
    d = '#18132f',
    white = '#fff8dc'
  if (n === 1) {
    for (let i = 0; i < 25; i++) {
      const x = W * (rand(i) - 0.5),
        y = H * (rand(i + 71) - 0.5)
      local(x, y + t * 6 * Math.cos(i), i + t * 0.26, 1, () => {
        if (i % 3 === 0) star(0, 0, 30 + 24 * beat, d)
        else if (i % 3 === 1) line(d, 9, -42, 9, -19, -14, 5, 9, 28, -14, 51, 9)
        else {
          circle(0, 0, 22, d)
          circle(0, 0, 13, white)
        }
      })
    }
    local(W * 0.285, -H * 0.19 + 18 * Math.cos(3 * t), 0.29 + 0.14 * Math.sin(t * 2), 1 + beat * 0.06, () => {
      rect(10, 14, 193, 343, d, 34)
      rect(0, 0, 193, 343, d, 34)
      rect(0, 0, 176, 326, hot, 28)
      rect(0, -153, 170, 27, d, 11)
      rect(0, -154, 152, 10, white, 5)
      rect(0, 151, 162, 11, white)
      rect(-64, -8, 10, 245, '#ffffff77', 6)
      path(cold, -88, -23, 88, -110, 88, 0, -88, 90)
      star(0, -8, 83, white, 9)
      path(d, 32, -90, -48, 5, -3, 5, -26, 82, 45, -21, 4, -21)
    })
    local(-W * 0.32, H * 0.275, -t * 0.55, 1, () => {
      circle(0, 0, 120, d)
      circle(0, 0, 113, '#ff853c')
      circle(0, 0, 99, white)
      circle(0, 0, 89, '#ffaf23')
      for (let i = 0; i < 9; i++) {
        c.rotate(tau / 9)
        line(white, 6, 0, 0, 0, 93)
        circle(28, 56, 6, white)
      }
    })
  }
  if (n === 2) {
    for (let i = 0; i < 9; i++)
      local(-W * 0.42 + rand(i) * W * 0.5 + t * 10, -H * 0.25 + rand(i + 30) * 90, 0, 0.45 + rand(i + 5) * 0.55, () => {
        const y = 11 * Math.sin(4 * t + i)
        line('#302442', 4, -23, y - 7, -11, -3, 0, 6, 11, -4, 23, y - 8)
      })
    sail(-W * 0.22 + 17 * t, H * 0.11 + 3 * Math.sin(t * 3), 1.03, '#231a39')
    const shore = [-W / 2, H * 0.08]
    for (let i = 0; i < 130; i++) {
      const x = W * (i / 129 - 0.5)
      shore.push(
        x,
        H * 0.079 - 31 * (0.5 + 0.5 * Math.cos(x * 0.024)) * (1 - Math.exp(-Math.abs(x - 128) / 220)) - rand(i + 62) * 8
      )
    }
    path('#392944', ...shore, W / 2, H * 0.08)
    for (let i = 0; i < 18; i++)
      star(110 + rand(i) * 320 - 160, H * (0.1 + rand(i * 4) * 0.27), 2 + 9 * Math.pow(Math.sin(t * 3 + i), 8), white)
    for (const x of [-1, 1])
      for (const y of [-1, 1])
        line('#ffffffa1', 3, x * W * 0.44, y * H * 0.44, x * W * 0.46, y * H * 0.44, x * W * 0.46, y * (H * 0.44 - 32))
  }
  if (n === 3) {
    for (const s of [-1, 1])
      for (let j = 8; j >= 0; j--) {
        const k = 1 / (1 + j * 0.48),
          x = s * W * 0.48 * k,
          y = H * 0.26
        rect(x, y - 610 * k, 264 * k, 1220 * k, '#0c0926')
        for (let i = 0; i < 15; i++)
          for (let col = -2; col <= 2; col++)
            if (rand(i * 81 + col + j * 412) > 0.36)
              rect(x + col * 43 * k, y - (i * 52 + 38) * k, 24 * k, 31 * k, i % 3 ? cold + '65' : ink + '87')
        local(x - s * 135 * k, y - (403 + (j % 3) * 217) * k, 0.035 * s, k, () => {
          const col = j % 2 ? hot : cold
          c.shadowBlur = 15
          c.shadowColor = col
          rect(0, 0, 93, 300, col, 10)
          rect(0, 0, 82, 288, '#180b2a', 8)
          for (let i = -2; i <= 2; i++) {
            circle(0, i * 52, 19, col)
            circle(0, i * 52, 12, '#180b2a')
            line(col, 5, -23, i * 52 + 12, 22, i * 52 - 12)
          }
        })
      }
    for (let i = 0; i < 72; i++) {
      const x = rand(i) * W - W / 2
      circle(x, rand(93 + i) * H * 0.22 + 100, 3 + rand(i) * 12, (i % 2 ? hot : cold) + '8c')
    }
  }
  if (n === 4) {
    for (let i = 0; i < 1100; i++) {
      const a = rand(i) * tau,
        r = 120 + 390 * rand(i + 880) ** 2
      circle(Math.cos(a) * r, Math.sin(a) * r * 0.58 - 45, rand(i + 42) ** 6 * 14 + 1, i % 3 === 1 ? hot : cold)
    }
    for (let i = 0; i < 12; i++)
      line(
        i % 2 ? cold : d,
        46,
        rand(i) * 100 - 430,
        rand(i + 23) * 270 - 140,
        rand(i + 9) * 280 + 138,
        rand(i + 33) * 270 - 250
      )
    local(W * 0.17, H * 0.29, -0.09, 1 + beat * 0.048, () => {
      rect(0, -105, 262, 100, d, 18)
      rect(0, -118, 230, 40, '#574c7a', 8)
      rect(0, 0, 510, 224, d, 12)
      rect(0, 0, 492, 204, '#d7cfc8', 8)
      rect(0, -70, 474, 50, d, 5)
      for (let i = 0; i < 48; i++) rect(-221 + i * 9.5, -72, 3, i % 4 ? 12 : 24, white)
      rect(-160 + 300 * beat, -72, 7, 33, cold)
      rect(0, 29, 139, 110, d)
      icon(5, 0, 27, 0.92, 0, t)
      for (const s of [-1, 1]) {
        const x = s * 159
        circle(x, 27, 75, d)
        circle(x, 27, 62, '#756780')
        circle(x, 27, 58, d)
        circle(x, 27, 41 + beat * 8, '#3e3752')
        circle(x, 27, 23 + beat * 5, hot)
      }
    })
  }
  if (n === 5) {
    for (let i = 0; i < 32; i++) {
      const x = ((rand(i) * W + W - ((t * 34) % W)) % W) - W / 2
      star(x, -H * 0.28 + 170 * (rand(60 + i) - 0.5), 5 + rand(i) * 13, white)
    }
    for (let i = 0; i < 7; i++) {
      const x = ((W * 1.5 + (i * W) / 7 - ((t * 222) % W)) % W) - W / 2
      if (x > -W * 0.24) icon(1, x, 172 + 28 * Math.sin(t * 4 + i), 0.52, 0, t)
    }
    icon(7, -W * 0.25, 200 - 100 * Math.abs(Math.sin(3.14 * t)), 1.04, -0.14, t)
    rect(0, -80, Math.min(W * 0.86, 1150), 246, d)
    rect(0, -80, Math.min(W * 0.86, 1150) - 16, 230, white)
    rect(0, -80, Math.min(W * 0.86, 1150) - 32, 214, d)
    for (let i = 0; i < 3; i++) icon(0, -W * 0.37 + i * 68, -H * 0.39, 0.51, 0, t)
  }
  if (n === 6 || n === 16) {
    for (let i = 0; i < (n === 6 ? 66 : 500); i++) {
      const x = W * (rand(i) - 0.5),
        y = H * (rand(i + 651) - 0.5)
      const r = (n === 6 ? 18 : 2.8) * Math.pow(Math.cos(t * 2 + i), 6)
      if (n === 6 || i % 30 === 0) star(x, y, r * (n === 6 ? 1 : 5), white)
      else circle(x, y, r, ink + '85')
    }
  }
}
