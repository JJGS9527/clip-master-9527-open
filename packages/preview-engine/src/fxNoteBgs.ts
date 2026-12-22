/**
 * 「便利签」的纸面背景 b01–b34：黄色横线本、牛皮纸、方格本、点阵本、软木板、蓝图、黑板、手账……
 * 每张纸画一次缓存（按 id + 尺寸），每帧只贴上去，再叠一层缓缓移动的柔光（纸面一直有一点光在走，不是死的）。
 * 纸边自带的装饰（装订孔、螺旋圈、页边红线、角上的和纸胶带、咖啡渍、文件夹标签）也画在纸里 —— 那是背景自己的边。
 */
import { hashN, mkCanvas, rgba, shade, type Ctx, type NE, type NotePal } from './fxNoteKit'

type BgPaint = (g: Ctx, W: number, H: number, S: number) => void
type BgDef = { id: string; name: string; dark?: boolean; paint: BgPaint }

// ── 纸面小画法 ───────────────────────────────────────────────────────

const fill = (g: Ctx, W: number, H: number, a: string, b?: string): void => {
  if (!b) {
    g.fillStyle = a
    g.fillRect(0, 0, W, H)
    return
  }
  const gr = g.createLinearGradient(0, 0, W * 0.3, H)
  gr.addColorStop(0, a)
  gr.addColorStop(1, b)
  g.fillStyle = gr
  g.fillRect(0, 0, W, H)
}
const hLines = (g: Ctx, W: number, H: number, top: number, gap: number, color: string, lw = 1, x0 = 0): void => {
  g.fillStyle = color
  for (let y = top; y < H; y += gap) g.fillRect(x0, Math.round(y), W - x0, lw)
}
const vLine = (g: Ctx, H: number, x: number, color: string, lw = 1): void => {
  g.fillStyle = color
  g.fillRect(Math.round(x), 0, lw, H)
}
const grid = (g: Ctx, W: number, H: number, gap: number, color: string, lw = 1, every = 0, major = color, mlw = lw): void => {
  let i = 0
  for (let x = (W % gap) / 2; x < W; x += gap, i += 1) {
    const big = every > 0 && i % every === 0
    g.fillStyle = big ? major : color
    g.fillRect(Math.round(x), 0, big ? mlw : lw, H)
  }
  i = 0
  for (let y = (H % gap) / 2; y < H; y += gap, i += 1) {
    const big = every > 0 && i % every === 0
    g.fillStyle = big ? major : color
    g.fillRect(0, Math.round(y), W, big ? mlw : lw)
  }
}
const dots = (g: Ctx, W: number, H: number, gap: number, r: number, color: string): void => {
  g.fillStyle = color
  for (let y = (H % gap) / 2; y < H; y += gap) for (let x = (W % gap) / 2; x < W; x += gap) {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
}
/** 纸纹：细小的明暗颗粒（按 1/3 尺寸画再放大，便宜） */
const grain = (g: Ctx, W: number, H: number, amt: number, seed = 1): void => {
  const cw = Math.max(8, Math.round(W / 3))
  const ch = Math.max(8, Math.round(H / 3))
  const cv = mkCanvas(cw, ch)
  const x = cv?.getContext('2d')
  if (!cv || !x) return
  const img = x.createImageData(cw, ch)
  for (let i = 0; i < cw * ch; i += 1) {
    const v = hashN(i, seed)
    const d = v < 0.5 ? 0 : 255
    img.data[i * 4] = d
    img.data[i * 4 + 1] = d
    img.data[i * 4 + 2] = d
    img.data[i * 4 + 3] = Math.round(Math.abs(v - 0.5) * 2 * 255 * amt)
  }
  x.putImageData(img, 0, 0)
  g.save()
  g.imageSmoothingEnabled = true
  g.drawImage(cv, 0, 0, W, H)
  g.restore()
}
/** 纤维：一根根细短的弯线（牛皮纸、宣纸、和纸） */
const fibers = (g: Ctx, W: number, H: number, n: number, color: string, len: number, seed = 3, lw = 1): void => {
  g.strokeStyle = color
  g.lineWidth = lw
  for (let i = 0; i < n; i += 1) {
    const x = hashN(i, seed) * W
    const y = hashN(i, seed + 1) * H
    const a = hashN(i, seed + 2) * Math.PI * 2
    const l = len * (0.4 + hashN(i, seed + 3))
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l)
    g.stroke()
  }
}
const specks = (g: Ctx, W: number, H: number, n: number, color: string, r: number, seed = 5): void => {
  g.fillStyle = color
  for (let i = 0; i < n; i += 1) {
    g.beginPath()
    g.arc(hashN(i, seed) * W, hashN(i, seed + 1) * H, r * (0.4 + hashN(i, seed + 2)), 0, Math.PI * 2)
    g.fill()
  }
}
const vignette = (g: Ctx, W: number, H: number, a: number, color = '0,0,0'): void => {
  const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75)
  gr.addColorStop(0, `rgba(${color},0)`)
  gr.addColorStop(1, `rgba(${color},${a})`)
  g.fillStyle = gr
  g.fillRect(0, 0, W, H)
}
/** 装订孔（左边一列） */
const holes = (g: Ctx, H: number, x: number, r: number, n: number, color = 'rgba(40,40,40,0.16)'): void => {
  for (let i = 0; i < n; i += 1) {
    const y = H * (0.12 + (0.76 * i) / Math.max(1, n - 1))
    g.fillStyle = color
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = 'rgba(255,255,255,0.35)'
    g.beginPath()
    g.arc(x + r * 0.25, y + r * 0.25, r * 0.7, 0, Math.PI * 2)
    g.fill()
  }
}
/** 螺旋圈（速写本上沿 / 左边） */
const spiral = (g: Ctx, W: number, S: number, color = '#8b8f96'): void => {
  const gap = S * 0.05
  for (let x = gap; x < W - gap / 2; x += gap) {
    g.fillStyle = 'rgba(30,30,30,0.25)'
    g.beginPath()
    g.arc(x, S * 0.05, S * 0.009, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = color
    g.lineWidth = S * 0.006
    g.beginPath()
    g.ellipse(x, S * 0.03, S * 0.008, S * 0.028, 0, Math.PI * 0.2, Math.PI * 1.8)
    g.stroke()
  }
}
/** 角上的和纸胶带 */
const washi = (g: Ctx, x: number, y: number, w: number, h: number, rot: number, color: string, stripe?: string): void => {
  g.save()
  g.translate(x, y)
  g.rotate(rot)
  g.fillStyle = color
  g.fillRect(-w / 2, -h / 2, w, h)
  if (stripe) {
    g.fillStyle = stripe
    for (let i = -w / 2; i < w / 2; i += h * 0.5) g.fillRect(i, -h / 2, h * 0.2, h)
  }
  g.restore()
}
const coffee = (g: Ctx, x: number, y: number, r: number): void => {
  g.strokeStyle = 'rgba(120,80,40,0.16)'
  g.lineWidth = r * 0.12
  g.beginPath()
  g.arc(x, y, r, 0.3, Math.PI * 1.85)
  g.stroke()
  g.lineWidth = r * 0.05
  g.beginPath()
  g.arc(x + r * 0.05, y, r * 0.9, 0, Math.PI * 2)
  g.stroke()
}
/** 背景角上的几笔小涂鸦（星星、圈、小箭头）—— 背景自己的边 */
const cornerDoodles = (g: Ctx, W: number, H: number, S: number, color: string, seed = 1): void => {
  g.strokeStyle = color
  g.lineWidth = S * 0.004
  g.lineCap = 'round'
  const star = (x: number, y: number, r: number): void => {
    g.beginPath()
    for (let i = 0; i < 10; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const rr = i % 2 ? r * 0.45 : r
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
    }
    g.closePath()
    g.stroke()
  }
  star(W * 0.955, H * 0.07, S * 0.02)
  star(W * 0.93, H * 0.12, S * 0.011)
  g.beginPath()
  g.arc(W * 0.04, H * 0.93, S * 0.018, 0, Math.PI * 1.8)
  g.stroke()
  for (let i = 0; i < 3; i += 1) {
    g.beginPath()
    g.moveTo(W * (0.028 + i * 0.012), H * (0.06 + hashN(i, seed) * 0.01))
    g.lineTo(W * (0.034 + i * 0.012), H * 0.085)
    g.stroke()
  }
}
const wood = (g: Ctx, W: number, H: number, base: string): void => {
  fill(g, W, H, base)
  for (let i = 0; i < 9; i += 1) {
    const y = (H * i) / 9
    g.fillStyle = rgba(shade(base, -0.25), 0.25)
    g.fillRect(0, y, W, Math.max(1, H * 0.003))
    g.strokeStyle = rgba(shade(base, -0.18), 0.35)
    g.lineWidth = 1
    for (let j = 0; j < 6; j += 1) {
      g.beginPath()
      const yy = y + (H / 9) * hashN(j, i)
      g.moveTo(0, yy)
      g.bezierCurveTo(W * 0.3, yy + H * 0.01, W * 0.6, yy - H * 0.012, W, yy + H * 0.004)
      g.stroke()
    }
  }
}
const sheet = (g: Ctx, W: number, H: number, S: number, color: string, rot = -0.015): void => {
  g.save()
  g.translate(W / 2, H / 2)
  g.rotate(rot)
  g.shadowColor = 'rgba(0,0,0,0.3)'
  g.shadowBlur = S * 0.04
  g.shadowOffsetY = S * 0.012
  g.fillStyle = color
  g.fillRect(-W * 0.45, -H * 0.44, W * 0.9, H * 0.88)
  g.restore()
}

const bg = (id: string, name: string, paint: BgPaint, dark = false): BgDef => ({ id, name, paint, dark })

export const NOTE_BG_DESIGNS: BgDef[] = [
  bg('b01', '黄色横线本（黄纸、蓝横线、左边红色双页边线）', (g, W, H, S) => {
    fill(g, W, H, '#fbe98e', '#f6df78')
    hLines(g, W, H, H * 0.14, S * 0.05, 'rgba(70,110,190,0.32)', Math.max(1, S * 0.0016))
    vLine(g, H, W * 0.085, 'rgba(214,70,62,0.55)', Math.max(1, S * 0.002))
    vLine(g, H, W * 0.092, 'rgba(214,70,62,0.4)', Math.max(1, S * 0.0014))
    grain(g, W, H, 0.05)
  }),
  bg('b02', '牛皮纸（暖棕、纤维、纸边微暗）', (g, W, H, S) => {
    fill(g, W, H, '#c79a66', '#b9894f')
    fibers(g, W, H, 900, 'rgba(90,55,25,0.16)', S * 0.03, 3)
    fibers(g, W, H, 500, 'rgba(255,235,200,0.14)', S * 0.025, 7)
    grain(g, W, H, 0.09)
    vignette(g, W, H, 0.18, '60,35,10')
  }),
  bg('b03', '方格本（白纸、淡蓝小方格）', (g, W, H, S) => {
    fill(g, W, H, '#fbfcfd')
    grid(g, W, H, S * 0.04, 'rgba(90,140,210,0.22)', Math.max(1, S * 0.0012))
    grain(g, W, H, 0.03)
  }),
  bg('b04', '点阵本（米白纸、灰点阵）', (g, W, H, S) => {
    fill(g, W, H, '#f8f4ea')
    dots(g, W, H, S * 0.04, Math.max(1, S * 0.0022), 'rgba(80,80,80,0.3)')
    grain(g, W, H, 0.04)
  }),
  bg('b05', '横线笔记本（白纸、蓝横线、红页边、装订孔）', (g, W, H, S) => {
    fill(g, W, H, '#fdfdfb')
    hLines(g, W, H, H * 0.12, S * 0.048, 'rgba(80,130,200,0.3)', Math.max(1, S * 0.0015))
    vLine(g, H, W * 0.11, 'rgba(220,80,80,0.55)', Math.max(1, S * 0.002))
    holes(g, H, W * 0.045, S * 0.016, 5)
    grain(g, W, H, 0.03)
  }),
  bg('b06', '坐标纸（淡绿细格 + 每 5 格一道深线）', (g, W, H, S) => {
    fill(g, W, H, '#f6fbf4')
    grid(g, W, H, S * 0.022, 'rgba(60,150,90,0.16)', 1, 5, 'rgba(60,150,90,0.34)', Math.max(1, S * 0.0018))
    grain(g, W, H, 0.03)
  }),
  bg('b07', '康奈尔笔记纸（左栏线索、下方总结区）', (g, W, H, S) => {
    fill(g, W, H, '#fcfcf8')
    hLines(g, W, H, H * 0.14, S * 0.05, 'rgba(90,120,170,0.24)', Math.max(1, S * 0.0014))
    vLine(g, H * 0.8, W * 0.26, 'rgba(200,70,70,0.45)', Math.max(1, S * 0.002))
    g.fillStyle = 'rgba(200,70,70,0.45)'
    g.fillRect(0, H * 0.8, W, Math.max(1, S * 0.002))
    grain(g, W, H, 0.03)
  }),
  bg('b08', '工程计算纸（淡绿底、背面透出的方格）', (g, W, H, S) => {
    fill(g, W, H, '#e6f2df', '#dcebd3')
    grid(g, W, H, S * 0.05, 'rgba(70,120,80,0.16)', Math.max(1, S * 0.0016), 5, 'rgba(70,120,80,0.26)')
    hLines(g, W, H * 0.12, H * 0.1, H, 'rgba(70,120,80,0.5)', Math.max(1, S * 0.002))
    grain(g, W, H, 0.04)
  }),
  bg('b09', '软木板（暖棕颗粒、木框）', (g, W, H, S) => {
    fill(g, W, H, '#c08a52')
    specks(g, W, H, 2600, 'rgba(110,65,25,0.35)', S * 0.004, 2)
    specks(g, W, H, 1500, 'rgba(240,200,150,0.3)', S * 0.003, 9)
    g.strokeStyle = '#7a4f2a'
    g.lineWidth = S * 0.035
    g.strokeRect(0, 0, W, H)
    vignette(g, W, H, 0.22, '50,25,5')
  }),
  bg('b10', '马尼拉文件夹（土黄、上沿标签页）', (g, W, H, S) => {
    fill(g, W, H, '#ecd39a', '#e2c47f')
    g.fillStyle = '#e4c47c'
    g.beginPath()
    g.moveTo(W * 0.06, H * 0.07)
    g.lineTo(W * 0.08, H * 0.01)
    g.lineTo(W * 0.3, H * 0.01)
    g.lineTo(W * 0.32, H * 0.07)
    g.closePath()
    g.fill()
    g.fillStyle = 'rgba(120,90,30,0.25)'
    g.fillRect(0, H * 0.07, W, Math.max(1, S * 0.003))
    fibers(g, W, H, 300, 'rgba(140,100,40,0.12)', S * 0.03)
    grain(g, W, H, 0.05)
  }),
  bg('b11', '旧报纸（灰白、栏线、隐约的字行）', (g, W, H, S) => {
    fill(g, W, H, '#e9e5da')
    const cols = 5
    for (let ci = 0; ci < cols; ci += 1) {
      const x0 = W * 0.04 + (ci * W * 0.92) / cols
      const cw = (W * 0.92) / cols - S * 0.02
      for (let y = H * 0.16; y < H * 0.96; y += S * 0.018) {
        g.fillStyle = 'rgba(60,60,60,0.08)'
        g.fillRect(x0, y, cw * (0.7 + hashN(Math.round(y), ci) * 0.3), Math.max(1, S * 0.005))
      }
      if (ci) vLine(g, H, x0 - S * 0.01, 'rgba(60,60,60,0.12)')
    }
    g.fillStyle = 'rgba(40,40,40,0.18)'
    g.fillRect(W * 0.04, H * 0.06, W * 0.92, S * 0.03)
    grain(g, W, H, 0.06)
  }),
  bg('b12', '宣纸（暖白、长纤维）', (g, W, H, S) => {
    fill(g, W, H, '#f7f1e3')
    fibers(g, W, H, 700, 'rgba(160,140,100,0.12)', S * 0.06, 4, 1)
    grain(g, W, H, 0.04)
  }),
  bg('b13', '水彩纸（粗颗粒、边上一抹淡彩）', (g, W, H, S) => {
    fill(g, W, H, '#fbf8f1')
    grain(g, W, H, 0.12, 4)
    const gr = g.createRadialGradient(W * 0.9, H * 0.15, 0, W * 0.9, H * 0.15, S * 0.5)
    gr.addColorStop(0, 'rgba(120,180,220,0.22)')
    gr.addColorStop(1, 'rgba(120,180,220,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, W, H)
  }),
  bg('b14', '蓝图（深蓝底、白色细网格）', (g, W, H, S) => {
    fill(g, W, H, '#1f4f8f', '#1a437b')
    grid(g, W, H, S * 0.04, 'rgba(255,255,255,0.1)', 1, 5, 'rgba(255,255,255,0.22)', Math.max(1, S * 0.0016))
    grain(g, W, H, 0.05)
  }, true),
  bg('b15', '黑板（墨绿底、粉笔灰、木框）', (g, W, H, S) => {
    fill(g, W, H, '#2f4a3c', '#263e32')
    specks(g, W, H, 900, 'rgba(255,255,255,0.05)', S * 0.006, 4)
    for (let i = 0; i < 5; i += 1) {
      g.fillStyle = 'rgba(255,255,255,0.035)'
      g.beginPath()
      g.ellipse(W * hashN(i, 2), H * hashN(i, 3), S * 0.25, S * 0.06, hashN(i, 4), 0, Math.PI * 2)
      g.fill()
    }
    g.strokeStyle = '#8a5a34'
    g.lineWidth = S * 0.03
    g.strokeRect(0, 0, W, H)
  }, true),
  bg('b16', '速写本（厚白纸、上沿螺旋圈）', (g, W, H, S) => {
    fill(g, W, H, '#fbfaf6')
    grain(g, W, H, 0.08, 6)
    spiral(g, W, S)
  }),
  bg('b17', '索引卡（白卡、红色抬头线、蓝横线）', (g, W, H, S) => {
    fill(g, W, H, '#fffefb')
    g.fillStyle = 'rgba(220,70,70,0.6)'
    g.fillRect(0, H * 0.16, W, Math.max(1, S * 0.003))
    hLines(g, W, H, H * 0.16 + S * 0.06, S * 0.06, 'rgba(70,120,200,0.26)', Math.max(1, S * 0.0015))
    grain(g, W, H, 0.03)
  }),
  bg('b18', '五线谱纸（米白、一组组五线）', (g, W, H, S) => {
    fill(g, W, H, '#fbf7ec')
    for (let y = H * 0.12; y < H * 0.95; y += S * 0.16) for (let i = 0; i < 5; i += 1) {
      g.fillStyle = 'rgba(60,60,60,0.22)'
      g.fillRect(W * 0.05, y + i * S * 0.016, W * 0.9, Math.max(1, S * 0.0014))
    }
    grain(g, W, H, 0.04)
  }),
  bg('b19', '账本（淡绿竖栏、红色双竖线）', (g, W, H, S) => {
    fill(g, W, H, '#f3f7ee')
    hLines(g, W, H, H * 0.1, S * 0.045, 'rgba(80,140,100,0.22)', Math.max(1, S * 0.0014))
    for (const f of [0.18, 0.62, 0.76, 0.9]) vLine(g, H, W * f, 'rgba(80,140,100,0.35)', Math.max(1, S * 0.0016))
    vLine(g, H, W * 0.6, 'rgba(210,70,70,0.5)', Math.max(1, S * 0.0016))
    vLine(g, H, W * 0.605, 'rgba(210,70,70,0.5)', Math.max(1, S * 0.0016))
    grain(g, W, H, 0.03)
  }),
  bg('b20', '等距点阵（三角排列的点，画立体草图用）', (g, W, H, S) => {
    fill(g, W, H, '#fbfbf8')
    const gap = S * 0.04
    g.fillStyle = 'rgba(70,90,120,0.35)'
    let row = 0
    for (let y = 0; y < H; y += gap * 0.866, row += 1) for (let x = row % 2 ? gap / 2 : 0; x < W; x += gap) {
      g.beginPath()
      g.arc(x, y, Math.max(1, S * 0.002), 0, Math.PI * 2)
      g.fill()
    }
    grain(g, W, H, 0.03)
  }),
  bg('b21', '六边形网格（淡灰蜂窝）', (g, W, H, S) => {
    fill(g, W, H, '#f9f8f4')
    const r = S * 0.035
    g.strokeStyle = 'rgba(90,100,120,0.18)'
    g.lineWidth = Math.max(1, S * 0.0012)
    let row = 0
    for (let y = 0; y < H + r; y += r * 1.5, row += 1) for (let x = row % 2 ? r * 0.866 : 0; x < W + r; x += r * 1.732) {
      g.beginPath()
      for (let i = 0; i < 6; i += 1) {
        const a = Math.PI / 6 + (i * Math.PI) / 3
        g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
      }
      g.closePath()
      g.stroke()
    }
  }),
  bg('b22', '和纸（米白、彩色长纤维、角上两条胶带）', (g, W, H, S) => {
    fill(g, W, H, '#f8f3ea')
    fibers(g, W, H, 220, 'rgba(230,120,140,0.18)', S * 0.08, 8, 1.2)
    fibers(g, W, H, 220, 'rgba(110,170,210,0.18)', S * 0.08, 9, 1.2)
    washi(g, W * 0.06, H * 0.06, S * 0.22, S * 0.05, -0.6, 'rgba(255,170,190,0.65)', 'rgba(255,255,255,0.35)')
    washi(g, W * 0.94, H * 0.94, S * 0.22, S * 0.05, -0.6, 'rgba(140,200,230,0.65)')
  }),
  bg('b23', '信纸（细横线 + 一圈淡花边）', (g, W, H, S) => {
    fill(g, W, H, '#fffaf2')
    hLines(g, W, H, H * 0.18, S * 0.055, 'rgba(180,140,110,0.22)', Math.max(1, S * 0.0014))
    g.strokeStyle = 'rgba(200,150,120,0.45)'
    g.lineWidth = Math.max(1, S * 0.003)
    g.strokeRect(S * 0.03, S * 0.03, W - S * 0.06, H - S * 0.06)
    g.setLineDash([S * 0.008, S * 0.012])
    g.strokeRect(S * 0.045, S * 0.045, W - S * 0.09, H - S * 0.09)
    g.setLineDash([])
  }),
  bg('b24', '再生纸（灰调、杂色碎屑）', (g, W, H, S) => {
    fill(g, W, H, '#e7e3da')
    specks(g, W, H, 1400, 'rgba(90,80,70,0.25)', S * 0.0025, 3)
    specks(g, W, H, 300, 'rgba(160,120,80,0.25)', S * 0.004, 8)
    grain(g, W, H, 0.07)
  }),
  bg('b25', '羊皮纸（泛黄、边缘烤焦的暗色）', (g, W, H, S) => {
    fill(g, W, H, '#efdcb0', '#e6cc95')
    grain(g, W, H, 0.08, 2)
    vignette(g, W, H, 0.42, '110,60,20')
    fibers(g, W, H, 200, 'rgba(120,80,30,0.1)', S * 0.05)
  }),
  bg('b26', '描图纸（半透明的白蒙在方格上）', (g, W, H, S) => {
    fill(g, W, H, '#eef1f4')
    grid(g, W, H, S * 0.05, 'rgba(60,80,110,0.22)', Math.max(1, S * 0.0014))
    g.fillStyle = 'rgba(255,255,255,0.55)'
    g.fillRect(W * 0.04, H * 0.05, W * 0.92, H * 0.9)
    g.strokeStyle = 'rgba(255,255,255,0.8)'
    g.lineWidth = Math.max(1, S * 0.003)
    g.strokeRect(W * 0.04, H * 0.05, W * 0.92, H * 0.9)
  }),
  bg('b27', '瓦楞纸板（土黄、细竖楞）', (g, W, H, S) => {
    fill(g, W, H, '#c9a26c')
    for (let x = 0; x < W; x += S * 0.012) {
      const gr = g.createLinearGradient(x, 0, x + S * 0.012, 0)
      gr.addColorStop(0, 'rgba(90,60,25,0.12)')
      gr.addColorStop(0.5, 'rgba(255,235,200,0.1)')
      gr.addColorStop(1, 'rgba(90,60,25,0.12)')
      g.fillStyle = gr
      g.fillRect(x, 0, S * 0.012, H)
    }
    grain(g, W, H, 0.06)
  }),
  bg('b28', '日历页（大方格、上方月份条）', (g, W, H, S) => {
    fill(g, W, H, '#fffdf8')
    g.fillStyle = '#e8574d'
    g.fillRect(0, 0, W, H * 0.09)
    const cw = W / 7
    const ch = (H * 0.91) / 5
    g.strokeStyle = 'rgba(60,60,60,0.14)'
    g.lineWidth = Math.max(1, S * 0.0016)
    for (let i = 0; i <= 7; i += 1) {
      g.beginPath()
      g.moveTo(i * cw, H * 0.09)
      g.lineTo(i * cw, H)
      g.stroke()
    }
    for (let j = 0; j <= 5; j += 1) {
      g.beginPath()
      g.moveTo(0, H * 0.09 + j * ch)
      g.lineTo(W, H * 0.09 + j * ch)
      g.stroke()
    }
  }),
  bg('b29', '便利贴墙（淡色墙上贴满褪色的便利贴）', (g, W, H, S) => {
    fill(g, W, H, '#eceae4')
    const cols = ['rgba(255,230,128,0.35)', 'rgba(255,184,198,0.32)', 'rgba(174,228,255,0.35)', 'rgba(190,240,190,0.32)']
    for (let i = 0; i < 26; i += 1) {
      const s = S * (0.12 + hashN(i, 4) * 0.06)
      g.save()
      g.translate(W * hashN(i, 1), H * hashN(i, 2))
      g.rotate((hashN(i, 3) - 0.5) * 0.3)
      g.fillStyle = cols[i % cols.length] as string
      g.fillRect(-s / 2, -s / 2, s, s)
      g.restore()
    }
  }),
  bg('b30', '木桌上的一张纸（木纹桌面、纸、咖啡渍）', (g, W, H, S) => {
    wood(g, W, H, '#9a6b43')
    sheet(g, W, H, S, '#fbf8f0')
    coffee(g, W * 0.9, H * 0.86, S * 0.07)
  }),
  bg('b31', '粉色手账（浅粉点阵、角上波点胶带）', (g, W, H, S) => {
    fill(g, W, H, '#fdeef2')
    dots(g, W, H, S * 0.045, Math.max(1, S * 0.0022), 'rgba(210,120,150,0.3)')
    washi(g, W * 0.08, H * 0.05, S * 0.24, S * 0.055, -0.5, 'rgba(255,200,120,0.7)', 'rgba(255,255,255,0.45)')
    washi(g, W * 0.93, H * 0.93, S * 0.24, S * 0.055, -0.5, 'rgba(170,210,255,0.7)', 'rgba(255,255,255,0.45)')
  }),
  bg('b32', '薄荷格子（薄荷绿底、白格）', (g, W, H, S) => {
    fill(g, W, H, '#dff3ea')
    grid(g, W, H, S * 0.05, 'rgba(255,255,255,0.75)', Math.max(1, S * 0.0026))
    grain(g, W, H, 0.03)
  }),
  bg('b33', '深蓝夜读本（深蓝纸、白色点阵）', (g, W, H, S) => {
    fill(g, W, H, '#1d2738', '#182131')
    dots(g, W, H, S * 0.045, Math.max(1, S * 0.0022), 'rgba(255,255,255,0.22)')
    grain(g, W, H, 0.05)
  }, true),
  bg('b34', '米白素纸（干净的纸，四角几笔涂鸦）', (g, W, H, S) => {
    fill(g, W, H, '#f7f2e7')
    grain(g, W, H, 0.05)
    cornerDoodles(g, W, H, S, 'rgba(60,70,90,0.35)')
  })
]

export const noteBgDesign = (id: string): BgDef | undefined => NOTE_BG_DESIGNS.find((d) => d.id === id)
export const isDarkBg = (id: string): boolean => Boolean(noteBgDesign(id)?.dark)
/** 深色纸（蓝图 / 黑板 / 夜读本）上用浅色的墨（本来就是深色笔色的不动） */
export function notePalOn(p: NotePal, bgId: string): NotePal {
  if (p.dark || !isDarkBg(bgId)) return p
  return { ...p, ink: '#f3efe6', soft: '#c9c3b6', card: '#2b3447', blue: '#7fb2ff', green: '#7fe0a8' }
}

// ── 缓存 + 每帧 ──────────────────────────────────────────────────────

const cache = new Map<string, HTMLCanvasElement>()
function paperOf(id: string, W: number, H: number): HTMLCanvasElement | null {
  const key = `${id}|${Math.round(W)}x${Math.round(H)}`
  const hit = cache.get(key)
  if (hit) return hit
  const d = noteBgDesign(id) ?? (NOTE_BG_DESIGNS[0] as BgDef)
  const cv = mkCanvas(W, H)
  const g = cv?.getContext('2d')
  if (!cv || !g) return null
  d.paint(g, cv.width, cv.height, Math.min(cv.width, cv.height))
  if (cache.size > 6) cache.delete(cache.keys().next().value as string)
  cache.set(key, cv)
  return cv
}

/**
 * 铺背景：缓存的纸 + 一团缓缓移动的柔光（整张纸像被台灯照着，光在慢慢走），
 * drift = 纸面跟着时间极轻地漂一点（±0.4%，静止时看不出、但画面不死）。
 */
export function drawNoteBg(e: NE, id: string, alpha = 1): void {
  const { ctx: c, W, H, S, t } = e
  const cv = paperOf(id, W, H)
  c.save()
  c.globalAlpha *= alpha
  if (cv) {
    const z = 1.008 + Math.sin(t * 0.21) * 0.004
    const dx = Math.sin(t * 0.17) * W * 0.003
    const dy = Math.cos(t * 0.13) * H * 0.003
    c.drawImage(cv, (W - W * z) / 2 + dx, (H - H * z) / 2 + dy, W * z, H * z)
  } else {
    c.fillStyle = '#f7f2e7'
    c.fillRect(0, 0, W, H)
  }
  const lx = W * (0.5 + Math.sin(t * 0.11) * 0.35)
  const ly = H * (0.35 + Math.cos(t * 0.09) * 0.2)
  const gr = c.createRadialGradient(lx, ly, 0, lx, ly, S * 0.9)
  const dark = isDarkBg(id)
  gr.addColorStop(0, dark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,240,0.16)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = gr
  c.fillRect(0, 0, W, H)
  c.restore()
}
