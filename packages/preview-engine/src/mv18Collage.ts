import type { Ctx, Pict } from './fxWgKit'
import { pens, rand, ease } from './mv18Art'
export function collage(
  c: Ctx,
  pic: Pict | null,
  n: number,
  W: number,
  H: number,
  t: number,
  u: number,
  hot: string,
  cold: string,
  ink: string,
  base: string
) {
  const { photo, rect, path, circle, line, local, star, icon, sail } = pens(c, pic)
  const tau = Math.PI * 2,
    dark = '#16151b',
    paper = '#fff4df'
  const stars = (col: string) => {
    for (let i = 0; i < 200; i++) star(W * (rand(i) - 0.5), H * (rand(i + 213) - 0.5), 1 + 5 * rand(i + 5), col)
  }
  const clock = (x: number, y: number, s: number) =>
    local(x, y, 0.23, s, () => {
      circle(0, 0, 137, dark)
      circle(0, 0, 130, '#aa6947')
      circle(0, 0, 118, paper)
      for (let i = 0; i < 60; i++) {
        c.rotate(tau / 60)
        rect(0, -98, i % 5 ? 2 : 7, i % 5 ? 6 : 24, dark)
      }
      line(dark, 6, -55, -31, 0, 0, 27, -82)
      c.rotate(t * 2)
      line(hot, 3, 0, 16, 0, -91)
      circle(0, 0, 7, dark)
    })
  if (n === 9) {
    if (u < 0.36) {
      photo(0, 0, W, H, 1.02 + u * 0.4)
      if (u < 0.145) {
        rect(0, 0, W, H, base)
        rect(0, 0, W, H, '#f6efe4cc')
      }
      const hill = H * (0.29 - u * 0.49)
      for (let j = 0; j < 2; j++) {
        const a = [-W / 2, H * 0.5]
        for (let i = 0; i <= 140; i++) {
          const x = W * (i / 140 - 0.5)
          a.push(x, hill + 86 * j - 47 * Math.cos(x * 0.006 + t * 0.45 + j * 2) + rand(i) * 7)
        }
        a.push(W / 2, H / 2)
        path(j ? cold : '#86a645', ...a)
      }
      local(-W * 0.237, hill - 158, -0.038, 1.32 - u, () => {
        path('#573420', -98, 221, -49, -71, 0, -105, 51, -68, 86, 220)
        path('#bb975e', -89, 211, -45, -63, 35, -69, 65, 203)
        for (let i = 0; i < 27; i++) line('#59422c', 2, -38 - i * 1.6, -63 + i * 10, 38 + i, -63 + i * 10)
        rect(0, 163, 43, 99, dark)
        rect(-8, 75, 25, 35, dark)
        c.rotate(t * 1.1)
        for (let i = 0; i < 4; i++) {
          c.rotate(tau / 4)
          path('#e9d7b5', 10, -55, 10, -201, 68, -201, 47, -57)
          line(dark, 8, 0, 0, 8, -204, 69, -204, 48, -55, 9, -54)
          for (let j = 0; j < 8; j++) line('#694328', 3, 10, -60 - j * 18, 45 + j * 2.85, -60 - j * 18)
        }
        circle(0, 0, 18, dark)
      })
    } else if (u < 0.58) {
      rect(0, 0, W, H, '#14193d')
      stars(paper)
      const mx = W * 0.16,
        my = 100 - 880 * (u - 0.36)
      circle(mx, my, 148, paper)
      for (let i = 0; i < 40; i++) {
        const a = rand(i) * tau,
          r = rand(2 + i) * 125
        circle(mx + r * Math.sin(a), my + r * Math.cos(a), rand(i + 33) * 17, '#c1bbb0aa')
      }
      for (let i = 0; i < 26; i++)
        local((rand(i) - 0.5) * W, H / 2, 0.06 * Math.sin(i + t), 0.58 + rand(i + 4), () => {
          rect(0, 0, 14, 300, dark)
          for (let j = 0; j < 4; j++)
            path(dark, -87 + j * 12, -50 - j * 61, 0, -220 - j * 50, 87 - j * 12, -50 - j * 61)
        })
    } else {
      rect(0, 0, W, H, '#795544')
      for (let i = 0; i < 280; i++)
        line('#23100633', rand(i) * 5, -W * 0.5, H * (rand(i + 9) - 0.5), W * 0.5, H * (rand(i + 9) - 0.5) + 40)
      const zoom = ease((u - 0.82) / 0.18)
      local(-W * 0.23 * zoom, 6, -0.15 * zoom, 1 + zoom * 2.7, () => {
        local(-310 * zoom, 0, 0, 2 - ease((u - 0.58) / 0.19), () => {
          rect(0, 0, 941, 641, dark)
          rect(0, 0, 915, 615, '#b4874f')
          rect(0, 0, 890, 590, dark)
          photo(0, 0, 859, 560, 1.25)
          rect(0, 0, 859, 560, '#04244841')
          if (!pic) sail(-102 + t * 16, 72 + 5 * Math.sin(t * 3), 1.7, paper)
        })
        clock(715 - 652 * zoom, 0, 1.36)
      })
    }
  }
  if (n === 10) {
    const bloom = (x: number, y: number, k: number) =>
      local(x, y, -t * 0.32, k, () => {
        for (let i = 0; i < 14; i++) {
          c.rotate(tau / 14)
          rect(0, 65, 51, 117, '#ffe6d5', 25)
          rect(0, 59, 42, 107, '#e37581', 22)
          line('#b22c51', 4, 0, 0, 0, 97)
        }
        circle(0, 0, 31, '#ebac33')
      })
    if (u > 0.15 && u < 0.76) {
      if (u > 0.4) {
        local(0, 0, 0.06, 1, () => {
          rect(0, 0, W * 0.87, H * 0.78, paper)
          line('#957454', 7, -W * 0.435, -H * 0.39, 0, 81, W * 0.435, -H * 0.39)
          rect(W * 0.35, -H * 0.29, 114, 138, hot)
        })
      }
      local(-W * 0.2, 18, -0.14 + Math.sin(t * 2) * 0.06, 0.91, () => {
        rect(-137, 20, 155, 690, '#90643d')
        path('#553b26', -231, -321, -142, -529, -38, -321)
        clock(-140, -211, 0.61)
        const mask = [
          -220, 315, -183, 88, -113, 43, -117, -138, -46, -246, 77, -252, 148, -159, 142, -22, 218, 61, 247, 319
        ]
        c.save()
        path(paper, ...mask.map((x) => x * 1.07))
        path(paper, ...mask)
        c.clip()
        photo(0, 0, 510, 640, 1.1, 'grayscale(1) contrast(1.2)', 0.5, 0.31)
        c.restore()
      })
      bloom(-W * 0.315, 210, 1.09)
      bloom(W * 0.32, -270, 0.64)
    } else if (u >= 0.76) {
      local(0, 0, 0.035, 1.6 - ease((u - 0.77) / 0.2) * 0.74, () => {
        rect(0, 0, 961, 680, dark, 58)
        rect(-50, 0, 800, 593, '#463e3e', 44)
        for (const s of [-1, 1]) {
          photo(-50 + s * 188, 0, 374, 546, 1.14, 'grayscale(1)')
          rect(-50 + s * 188, 0, 374, 546, (s === 1 ? hot : cold) + '90')
          circle(412, s * 90, 35, paper)
          circle(412, s * 90, 26, dark)
        }
        for (let i = 0; i < 110; i++) rect(-50, -269 + i * 5, 750, 1.2, '#00000077')
      })
    }
  }
  if (n === 11) {
    if (u < 0.27) {
      local(18, -35 + 420 * (1 - ease(u * 20)), 0.18 - 0.48 * u, 1, () => {
        rect(12, 9, 600, 605, '#452c165c')
        rect(0, 0, 599, 605, cold)
        photo(0, -28, 553, 493, 1.1 + 0.27 * u)
        rect(-155, -291, 224, 70, '#b89362a8')
        line('#a8211d', 6, -263, 266, -230, 247, -212, 271, -178, 245)
      })
    } else if (u < 0.58) {
      for (const s of [-1, 0, 1])
        local(s * W * 0.307, 0, 0, ease((u - 0.22 - Math.abs(s) * 0.08) * 17), () => {
          rect(0, 0, W * 0.29, H * 0.69, dark)
          photo(0, 0, W * 0.27, H * 0.61, 1.32 + s * 0.29, s === 0 ? 'none' : 'grayscale(1)')
          for (let i = 0; i < 10; i++)
            for (const y of [-1, 1]) rect((i - 4.5) * W * 0.027, y * H * 0.325, 10, 14, paper)
        })
    } else if (u < 0.81) {
      photo(0, 0, W, H, 1 + u * 0.24)
      rect(0, 0, W, H, '#090603a6')
      for (let i = 0; i < 160; i++) rect(0, (i / 160 - 0.5) * H, W, 1.4, '#00000074')
    } else
      local(0, 10, u * 0.56 - 0.54, 1.1 + ease((u - 0.92) / 0.08) * 0.48, () => {
        rect(0, 0, 395, 742, '#626463', 52)
        rect(0, 0, 387, 734, dark, 49)
        photo(0, -84, 357, 420, 1.32)
        rect(0, -320, 68, 12, '#414043', 6)
        for (let i = 0; i < 30; i++) rect((i - 15) * 10, 210, 5, rand(i) * 59 + 12, hot)
        rect(0, 318, 89, 9, cold, 5)
      })
  }
  if (n === 15) {
    if (u > 0.215 && u < 0.4) {
      rect(0, 0, W, H, dark)
      if (pic) {
        photo(W * 0.215, 0, W * 0.56, H, 1.47, 'grayscale(1) contrast(2) sepia(1) saturate(8) hue-rotate(-32deg)')
        rect(W * 0.215, 0, W * 0.56, H, '#e427162c')
      } else {
        circle(250, -89, 160, hot)
        path(hot, 42, 0, 130, -160, 506, 439, 106, 439, 144, 0)
      }
    } else if (u > 0.37 && u < 0.91) {
      const d = ease((u - 0.74) / 0.16),
        r = Math.min(W * 0.32, 478) * (1 + 0.21 * Math.sin(t * 3))
      const items = Array.from({ length: 8 }, (_, i) => {
        const a = (i * tau) / 8 + t * 1.64
        return { i, a, z: Math.sin(a) }
      }).sort((a, b) => a.z - b.z)
      for (const { i, a, z } of items)
        icon(
          i,
          Math.cos(a) * r * (1 + d * 2),
          z * (121 + 164 * Math.sin(u * 4)) * (1 + d * 5),
          (0.93 + z * 0.47) * 1.69,
          a * 0.29,
          t
        )
    } else {
      for (let i = 0; i < 23; i++) {
        const r = 160 + rand(i) * 560
        star(Math.sin(i) * r, Math.cos(i) * r, rand(i + 7) * 25, i % 3 ? ink : hot)
      }
      const l = []
      for (let i = 0; i < 91; i++)
        l.push((i - 45) * 6 + Math.cos(i * 0.29) * 35, 135 + Math.sin(i * 0.22 + t) * 33 + rand(i) * 16)
      line(ink, 2, ...l)
    }
  }
  if (n === 17) {
    const person = (x: number, y: number, k: number) =>
      local(x, y, 0, k, () => {
        circle(0, -119, 34, hot)
        rect(0, -18, 81, 108, hot, 14)
        for (const s of [-1, 1]) {
          rect(s * 23, 71, 34, 123, hot, 11)
          rect(s * 58, -5, 23, 135, hot, 15)
        }
        rect(0, -65, 129, 21, hot, 9)
      })
    if (u < 0.22) {
      for (let i = 0; i < 5; i++)
        local(
          ((i % 3) - 1) * 302 + (i > 2 ? 144 : 0),
          i < 3 ? -122 : 144,
          Math.sin(i) * 0.05,
          ease((u + 0.03 - i * 0.025) * 16),
          () => {
            rect(0, 0, 287, 218, hot, 10)
            rect(0, 0, 276, 207, '#ffffff', 8)
            rect(0, 0, 263, 194, hot, 6)
            if (i % 2) {
              line('#ffffff', 28, -80, 0, 66, 0)
              path('#ffffff', 32, -62, 96, 0, 32, 62)
            } else {
              circle(0, 0, 64, '#ffffff')
              star(0, 0, 62, hot, 6)
            }
          }
        )
    } else if (u < 0.592) {
      const r = ease((u - 0.34) / 0.18)
      const x = r * W * 0.39
      for (let j = 0; j < 24; j++) {
        const y = -H * 0.75 + rand(j) * H * 1.5
        path(j % 3 ? hot : cold, x, 91, x - W * r, y, x - W * r, y - 53 * rand(j))
      }
      person(x, 120, 1 - 0.46 * r)
    } else if (u < 0.903) {
      const r = ease((u - 0.588) * 13) * Math.min(H * 0.47, W * 0.44)
      circle(W * 0.12, 0, r + 7, cold)
      c.save()
      circle(W * 0.12, 0, r, '#ffffff')
      c.clip()
      photo(W * 0.12, 0, 2 * r + 1, 2 * r + 1, 1.15)
      c.restore()
      for (let i = 0; i < 28; i++)
        local(W * (rand(i) - 0.5), H * (((t * 0.55 + rand(i + 55)) % 1) - 0.5), i + t, 1, () =>
          rect(0, 0, 22, 33 + rand(i + 77) * 67, hot)
        )
    } else
      for (let i = 0; i < 400; i++)
        circle((rand(i) - 0.5) * W, (rand(i + 41) - 0.5) * H, rand(i + 74) * 7 * (1 - ease((u - 0.9) * 12)), ink)
  }
  if (n === 19) {
    if (u < 0.47) {
      if (u > 0.18) {
        photo(0, -42, W, H * 0.63, 1 + u, 'grayscale(1) contrast(1.45)')
        rect(0, -42, W, H * 0.63, '#0a2917a4')
      }
      for (let i = 0; i < 9; i++) line('#fffad533', 6, -W / 2 - i * 60, H * 0.39, W / 2, H * 0.32 - i * 11)
    } else if (u < 0.72) {
      rect(0, 0, W, H, '#e0ddcd')
      local(0, 0, t * 0.05, 1 + u, () => {
        for (let i = -10; i <= 10; i++) {
          line('#fdfbf3', 12, -W, i * 67, W, i * 67 + 95)
          line('#fbfbf8', 12, i * 74, -H, i * 74 - 135, H)
        }
        line('#2e81de', 14, -483, 104, -15, 118, 0, -17)
      })
      path('#b91a2a', -91, -118, 91, -118, 0, 22)
      circle(0, -138, 94, '#b91a2a')
      circle(0, -138, 46, paper)
    }
  }
}
export function car(c: Ctx, W: number, u: number, hot: string) {
  const { path, rect, circle, local } = pens(c, null)
  local(W * (1.31 - ease((u - 0.065) / 0.39) * 2.62), 218, 0, 1.19, () => {
    const d = '#13141a'
    rect(0, 63, 530, 17, '#00000066', 8)
    path(hot, -273, 29, -261, -34, -150, -54, -76, -127, 91, -127, 170, -58, 247, -42, 257, 35)
    path(d, -123, -58, -64, -116, 0, -116, 0, -58)
    path(d, 12, -58, 12, -116, 86, -116, 146, -58)
    rect(-22, -15, 478, 12, d)
    rect(-248, -23, 40, 17, '#fffad5')
    for (const s of [-1, 1]) {
      circle(s * 164, 23, 55, d)
      circle(s * 164, 23, 36, '#d1cfb2')
      circle(s * 164, 23, 23, d)
    }
  })
}
