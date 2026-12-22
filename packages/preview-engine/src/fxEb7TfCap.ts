/**
 * 风格18「3D 科技金融卡」· 市值与股价（tf-cap）。
 */
import { E, clamp, lerp, mixColor, rgba } from './motionLib/kit'
import { B, R, Sel, T } from './fxWgKit'
import { TF_LOGOS } from './fxEb7TfLogo'
import { chain, fmtDate, fmtNum, headText, mRotAt, mS, mT, numOf, slab, txt, type Mat, type TfCard, type Tx } from './fxEb7TfKit'
import { CAP_MORE } from './fxEb7TfCapB'

// ── marketcap-bars 市值立体柱竞赛 ───────────────────────────────────

function marketcapBars(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const items = x
    .list('items', '')
    .slice(0, 8)
    .map((f, i) => ({ name: f[0] ?? '', logo: f[1] ?? '', v: Math.max(0, numOf(f[2], 0)), i }))
    .filter((it) => it.name || it.v > 0)
  if (!items.length) return
  const sort = x.s('sort', 'desc')
  const growSec = clamp(x.n('growSec', 1.2), 0.2, 4)
  const barK = clamp(x.n('barW', 0.56), 0.15, 0.95)
  const logoPos = x.s('logoOnTop', 'top')
  const unit = x.s('unit', '亿美元')
  const n = items.length
  const ranked = items.slice().sort((a, b) => b.v - a.v)
  const final = sort === 'none' ? items : sort === 'asc' ? ranked.slice().reverse() : ranked
  const slotOf = new Map(final.map((it, k) => [it.i, k]))
  const leader = ranked[0]
  const vmax = Math.max(1e-6, ranked[0].v)
  // 后面竖一块标题板，前面一块透视地台，柱子站在地台上
  const bdTop = -fh / 2
  const floorY = fh * 0.24
  const bdH = floorY - bdTop
  const floorD = fh * 0.36
  slab(x, chain(root, mT(0, bdTop + bdH / 2, 0)), fw, bdH, (g, w, h) => {
    headText(x, g, w, h, x.s('title', '存储三巨头市值'), { unit: `单位：${unit}`, logo: true, size: Math.min(h * 0.12, w * 0.07) })
  })
  const mFloor: Mat = chain(root, mT(0, floorY, 0))
  sc.box(mFloor, 0, fh * 0.015, -floorD / 2, fw, fh * 0.03, floorD, {
    fill: pal.dark ? '#142036' : '#C9D0DB',
    top: {
      fill: pal.dark ? '#18273F' : '#E7EBF1',
      tex: (g, w, h) => {
        g.fillStyle = pal.dark ? '#16243C' : '#E9EDF3'
        g.fillRect(0, 0, w, h)
        g.strokeStyle = rgba(pal.acc, pal.dark ? 0.28 : 0.4)
        g.lineWidth = Math.max(1, w * 0.002)
        for (let i = 1; i < 12; i += 1) {
          g.beginPath()
          g.moveTo((w * i) / 12, 0)
          g.lineTo((w * i) / 12, h)
          g.stroke()
        }
        for (let j = 1; j < 5; j += 1) {
          g.beginPath()
          g.moveTo(0, (h * j) / 5)
          g.lineTo(w, (h * j) / 5)
          g.stroke()
        }
      }
    },
    layer: 1
  })
  const slot = (fw * 0.92) / n
  const bw = slot * barK
  const bd = Math.min(bw * 0.8, floorD * 0.6)
  const maxH = fh * 0.42
  const kSwap = sort === 'none' ? 1 : x.k(0.3 + growSec * 0.45, growSec * 0.55, E.io3)
  const tagH = Math.min(fh * 0.075, slot * 0.22)
  for (const it of items) {
    const kG = x.k(0.3, growSec, E.out3)
    const h = Math.max(1, maxH * (it.v / vmax) * kG)
    const sx = -fw * 0.46 + slot * (lerp(it.i, slotOf.get(it.i) ?? it.i, kSwap) + 0.5)
    const lead = it === leader
    const kLit = lead ? x.k(0.3 + growSec + 0.1, 0.4) : 0
    const col = lead ? pal.acc : mixColor(pal.acc2, pal.dark ? '#0B1220' : '#FFFFFF', 0.25)
    const z = -floorD * 0.45
    const valTxt = fmtNum(it.v * kG)
    sc.box(mFloor, sx, -h / 2, z, bw, h, bd, {
      fill: mixColor(col, '#000000', 0.2),
      top: { fill: mixColor(col, '#FFFFFF', 0.15), glow: kLit > 0.01 ? pal.acc : undefined, glowA: kLit, glowBlur: 22 * x.U },
      front: {
        texBg: col,
        tex: (g, w, hh) => {
          const gr = g.createLinearGradient(0, 0, 0, hh)
          gr.addColorStop(0, mixColor(col, '#FFFFFF', 0.12))
          gr.addColorStop(1, mixColor(col, '#000000', 0.25))
          g.fillStyle = gr
          g.fillRect(0, 0, w, hh)
          const fs = Math.min(w * 0.26, maxH * 0.11)
          if (hh > fs * 1.6) txt(g, valTxt, w / 2, fs * 0.95, { size: fs, weight: 800, fam: 'num', color: '#FFFFFF', align: 'center', maxW: w * 0.92, bg: col })
          if (logoPos === 'front' && it.logo && TF_LOGOS[it.logo] && hh > fs * 3.2) x.logo(g, w / 2, fs * 2.2, fs * 1.1, { id: it.logo, align: 'center', mono: '#FFFFFF', maxW: w * 0.84 })
        }
      },
      layer: 2
    })
    // 柱底的名字牌
    sc.quad(mFloor, sx - slot * 0.47, -tagH, z - bd / 2 - 2, slot * 0.94, tagH, {
      layer: 3,
      flat: true,
      texBg: pal.dark ? '#0A1222' : '#FFFFFF',
      tex: (g, w, hh) => {
        g.fillStyle = pal.dark ? '#0A1222' : '#FFFFFF'
        g.fillRect(0, 0, w, hh)
        txt(g, it.name, w / 2, hh / 2, { size: hh * 0.62, weight: 700, color: pal.ink, align: 'center', maxW: w * 0.94 })
      }
    })
    // 柱顶浮着的 logo 牌
    if (logoPos === 'top' && it.logo && TF_LOGOS[it.logo] && kG > 0.05) {
      const lw = Math.min(bw * 1.15, slot * 0.92)
      const lh = Math.min(lw * 0.42, maxH * 0.16)
      const bob = Math.sin(x.t * 2 + it.i) * lh * 0.04
      const mL: Mat = chain(mFloor, mT(sx, -h - lh * 1.05 + bob, z), mS(Math.max(0.01, kG)))
      sc.box(mL, 0, 0, 0, lw, lh, lh * 0.18, {
        fill: pal.dark ? '#1C2A44' : '#D8DEE7',
        front: {
          texBg: pal.dark ? '#0F1A2E' : '#FFFFFF',
          tex: (g, w, hh) => {
            g.fillStyle = pal.dark ? '#0F1A2E' : '#FFFFFF'
            g.fillRect(0, 0, w, hh)
            g.strokeStyle = lead ? pal.acc : pal.line
            g.lineWidth = Math.max(1, hh * 0.05)
            g.strokeRect(hh * 0.04, hh * 0.04, w - hh * 0.08, hh - hh * 0.08)
            x.logo(g, w / 2, hh / 2, hh * 0.56, { id: it.logo, align: 'center', maxW: w * 0.8 })
          },
          glow: kLit > 0.01 ? pal.acc : undefined,
          glowA: kLit,
          glowBlur: 18 * x.U
        },
        layer: 4
      })
    }
  }
}

// ── stock-candle 立体 K 线 ───────────────────────────────────────────

function stockCandle(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const n = Math.round(clamp(x.n('candles', 24), 4, 80))
  const trend = x.s('trend', 'up')
  const vol = clamp(x.n('volatility', 0.5), 0, 1.5)
  const ma = x.b('ma', true)
  const change = x.s('change', '+120%')
  const r = x.rand(Math.round(x.n('seed', 7)) * 7919 + 13)
  const drift = trend === 'up' ? 0.55 : trend === 'down' ? -0.55 : 0
  const data: Array<{ o: number; c: number; hi: number; lo: number }> = []
  let p = 0
  for (let i = 0; i < n; i += 1) {
    const o = p
    const c = o + drift + (r() - 0.5) * 2 * (0.3 + vol * 1.5) - (trend === 'flat' ? p * 0.25 : 0)
    data.push({ o, c, hi: Math.max(o, c) + r() * (0.25 + vol * 0.9), lo: Math.min(o, c) - r() * (0.25 + vol * 0.9) })
    p = c
  }
  const lo = Math.min(...data.map((d) => d.lo))
  const hi = Math.max(...data.map((d) => d.hi))
  const pad = Math.min(fw, fh) * 0.07
  const headH = Math.min(fh * 0.24, fw * 0.14)
  const cx0 = -fw / 2 + pad
  const cx1 = fw / 2 - pad
  const cy0 = -fh / 2 + headH + pad * 0.6
  const cy1 = fh / 2 - pad
  const Y = (v: number): number => cy1 - ((v - lo) / Math.max(1e-6, hi - lo)) * (cy1 - cy0)
  slab(x, root, fw, fh, (g, w, h) => {
    headText(x, g, w, h, x.s('title', '股价跟着利润走'), { size: Math.min(h * 0.12, w * 0.07) })
    g.strokeStyle = pal.line
    g.lineWidth = Math.max(1, h * 0.003)
    for (let j = 0; j <= 4; j += 1) {
      const yy = h / 2 + cy0 + ((cy1 - cy0) * j) / 4
      g.beginPath()
      g.moveTo(pad, yy)
      g.lineTo(w - pad, yy)
      g.stroke()
    }
  })
  const slotW = (cx1 - cx0) / n
  const bodyW = slotW * 0.62
  const cd = Math.min(slotW * 0.7, fh * 0.05)
  const grow = 1.2
  const tLast = 0.3 + grow + 0.3
  const kPop = x.k(tLast, 0.45, E.outBack)
  for (let i = 0; i < n; i += 1) {
    const d = data[i]
    const kc = x.k(0.3 + (i * grow) / n, 0.25, E.outBack)
    if (kc <= 0.001) continue
    const cx = cx0 + slotW * (i + 0.5)
    const yo = Y(d.o)
    const yc = Y(d.c)
    const top = Math.min(yo, yc)
    const bh = Math.max(2, Math.abs(yc - yo))
    const mid = top + bh / 2
    const upC = d.c >= d.o
    const col = upC ? pal.up : pal.down
    const last = i === n - 1
    const s = last ? 1 + 0.3 * kPop : 1
    const m: Mat = chain(root, mT(cx, mid, 0), mS(s, s * Math.max(0.01, kc), s), mT(-cx, -mid, 0))
    sc.box(m, cx, Y(d.hi) / 2 + Y(d.lo) / 2, -cd / 2, Math.max(1.5, bodyW * 0.16), Math.max(1, Y(d.lo) - Y(d.hi)), cd * 0.3, { fill: mixColor(col, '#000000', 0.2), layer: 1 })
    sc.box(m, cx, mid, -cd / 2, bodyW, bh, cd, {
      fill: mixColor(col, '#000000', 0.15),
      front: { fill: col, flat: true, glow: last && kPop > 0.01 ? col : undefined, glowA: kPop, glowBlur: 20 * x.U },
      layer: 1
    })
  }
  // 均线
  if (ma) {
    const kMa = x.k(0.3 + grow + 0.05, 0.6, E.io2)
    const pts: Array<[number, number, number]> = []
    for (let i = 0; i < n; i += 1) {
      const w0 = Math.max(0, i - 4)
      let sum = 0
      for (let j = w0; j <= i; j += 1) sum += data[j].c
      pts.push([cx0 + slotW * (i + 0.5), Y(sum / (i - w0 + 1)), -cd * 1.4])
    }
    if (kMa > 0.001) sc.line(root, pts, pal.acc2, Math.max(2, fh * 0.006), { layer: 2, k: kMa, glow: 10 * x.U })
  }
  // 涨跌幅牌
  if (kPop > 0.01 && change) {
    const down = /^\s*[-−]/.test(change)
    // 牌子压深一点，白字才够对比度
    const col = mixColor(down ? pal.down : pal.up, '#000000', 0.28)
    const bw = Math.min(fw * 0.3, fh * 0.42)
    const bh = bw * 0.36
    const last = data[n - 1]
    // 牌子放在标题栏右边，一根引线连到最后一根 K 线
    const lastX = cx0 + slotW * (n - 0.5)
    const lx = cx1 - bw
    const ly = -fh / 2 + pad * 0.8
    sc.line(root, [[lx + bw * 0.7, ly + bh, -cd * 2.2], [lastX, Y(last.hi) - slotW * 0.3, -cd * 1.2]], col, Math.max(1.5, fh * 0.004), { layer: 3, k: kPop, dash: [6, 5] })
    const mB: Mat = chain(root, mT(lx + bw / 2, ly + bh / 2, -cd * 2.2), mS(Math.max(0.01, kPop)))
    sc.box(mB, 0, 0, 0, bw, bh, bh * 0.16, {
      fill: mixColor(col, '#000000', 0.3),
      front: {
        texBg: col,
        tex: (g, w, h) => {
          g.fillStyle = col
          g.fillRect(0, 0, w, h)
          txt(g, change, w / 2, h / 2, { size: h * 0.6, weight: 900, fam: 'num', color: '#FFFFFF', align: 'center', maxW: w * 0.9, bg: col })
        },
        glow: col,
        glowA: 0.7,
        glowBlur: 18 * x.U
      },
      layer: 3
    })
  }
}

// ── trillion-club 万亿美元台阶 ───────────────────────────────────────

function trillionClub(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const steps = x
    .list('steps', '')
    .slice(0, 8)
    .map((f) => ({ date: f[0] ?? '', val: f[1] ?? '' }))
  if (!steps.length) return
  const N = steps.length
  const jumpSec = clamp(x.n('jumpSec', 0.45), 0.1, 2)
  const stepK = clamp(x.n('stepH', 1), 0.3, 1.6)
  const unit = x.s('unit', '万亿美元')
  const short = unit.replace(/美元$/, '')
  const pad = Math.min(fw, fh) * 0.07
  const headH = Math.min(fh * 0.2, fw * 0.12)
  slab(x, root, fw, fh, (g, w, h) => {
    headText(x, g, w, h, x.s('title', '万亿美元俱乐部'), { sub: `单位：${unit}`, size: Math.min(h * 0.11, w * 0.065) })
  })
  const baseY = fh / 2 - pad * 0.6
  const room = baseY - (-fh / 2 + headH + pad)
  const maxH = Math.min(room * 0.86, fh * 0.6) * stepK
  const sw = (fw * 0.88) / N
  const stairD = fh * 0.26
  const sxOf = (i: number): number => -fw * 0.44 + sw * (i + 0.5)
  // 台阶不是柱状图：最低一级也留出写字的高度
  const hOf = (i: number): number => maxH * (N > 1 ? 0.26 + (0.74 * i) / (N - 1) : 1)
  // 方块的时间线：先从上面落到第一级，再一级级往上跳
  const tStart = 0.3
  const tLand0 = tStart + 0.35
  let reached = 0
  let cubeX = sxOf(0)
  let cubeY = baseY - hOf(0)
  let squash = 0
  const falling = x.T < tLand0
  if (falling) {
    const u = c01((x.T - tStart) / 0.35)
    cubeY = lerp(-fh * 0.2, baseY - hOf(0), E.in2(u))
  } else {
    reached = 1
    for (let j = 1; j < N; j += 1) {
      const t0 = tLand0 + 0.12 + (j - 1) * jumpSec
      const u = c01((x.T - t0) / (jumpSec * 0.85))
      if (x.T < t0) break
      const y0 = baseY - hOf(j - 1)
      const y1 = baseY - hOf(j)
      cubeX = lerp(sxOf(j - 1), sxOf(j), E.io2(u))
      cubeY = lerp(y0, y1, u) - Math.sin(u * Math.PI) * (fh * 0.12 + (y0 - y1) * 0.5)
      if (u >= 1) reached = j + 1
    }
    const lastLand = reached === 1 ? tLand0 : tLand0 + 0.12 + (reached - 2) * jumpSec + jumpSec * 0.85
    squash = Math.max(0, 1 - (x.T - lastLand) / 0.18) * 0.22
  }
  for (let i = 0; i < N; i += 1) {
    const h = hOf(i)
    const on = i < reached
    const kOn = on ? 1 : 0
    const st = steps[i]
    sc.box(root, sxOf(i), baseY - h / 2, -stairD / 2, sw * 0.96, h, stairD, {
      fill: pal.dark ? '#1A2842' : '#C8D0DB',
      top: { fill: on ? pal.acc : pal.dark ? '#24365A' : '#E2E7EE', glow: on ? pal.acc : undefined, glowA: 0.6 * kOn, glowBlur: 16 * x.U },
      front: {
        texBg: pal.dark ? '#13203A' : '#F2F4F8',
        tex: (g, w, hh) => {
          g.fillStyle = pal.dark ? '#13203A' : '#F2F4F8'
          g.fillRect(0, 0, w, hh)
          // 跳上来过的台阶：顶上一条辅色亮带
          g.fillStyle = on ? pal.acc2 : pal.line
          g.fillRect(0, 0, w, Math.max(2, Math.min(hh * 0.06, fh * 0.03)))
          const fs = Math.min(w * 0.3, fh * 0.08)
          // 高的台阶把字往下放一点（logo 方块站在顶上会挡住最上面那一截）
          const ly = Math.max(fs * 0.9, Math.min(hh * 0.3, hh - fs * 2.2))
          txt(g, `${st.val}${short}`, w / 2, ly, { size: fs, weight: 900, fam: 'num', color: on ? pal.accInk : pal.sub, align: 'center', maxW: w * 0.92 })
          if (hh > ly + fs * 1.5) txt(g, fmtDate(st.date), w / 2, ly + fs * 1.15, { size: fs * 0.52, weight: 600, fam: 'num', color: on ? pal.ink : pal.mute, align: 'center', maxW: w * 0.94 })
        }
      },
      layer: 1
    })
  }
  // logo 方块
  const cs = Math.min(sw * 0.62, fh * 0.19)
  const mC: Mat = chain(root, mT(cubeX, cubeY, -stairD * 0.38), mS(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6), mT(0, -cs / 2, 0))
  sc.box(mC, 0, 0, 0, cs, cs, cs, {
    fill: pal.dark ? '#22324C' : '#DDE3EB',
    top: { fill: pal.acc2 },
    front: {
      texBg: pal.dark ? '#0F1A2E' : '#FFFFFF',
      tex: (g, w, h) => {
        g.fillStyle = pal.dark ? '#0F1A2E' : '#FFFFFF'
        g.fillRect(0, 0, w, h)
        g.strokeStyle = pal.acc
        g.lineWidth = Math.max(1, h * 0.05)
        g.strokeRect(h * 0.04, h * 0.04, w - h * 0.08, h - h * 0.08)
        if (!x.logo(g, w / 2, h / 2, h * 0.42, { align: 'center', maxW: w * 0.84 })) txt(g, '★', w / 2, h / 2, { size: h * 0.5, color: pal.accInk, align: 'center' })
      },
      glow: pal.acc,
      glowA: 0.5,
      glowBlur: 14 * x.U
    },
    layer: 3,
    noFit: falling
  })
  // 印章（左上空着的那块：台阶往右越来越高）
  const tEnd = tLand0 + 0.12 + Math.max(0, N - 2) * jumpSec + jumpSec * 0.85
  if (x.b('stamp', true)) {
    const kS = x.k(tEnd + 0.15, 0.32, E.out3)
    if (kS > 0.001) {
      const text = x.s('stampText', '全球第一家')
      const red = '#E5484D'
      const sw2 = Math.min(fw * 0.3, fh * 0.42)
      const sh2 = sw2 * 0.42
      const mS2: Mat = chain(root, mT(-fw / 2 + pad + sw2 * 0.62, -fh / 2 + headH + pad + sh2 * 0.9, -stairD * 0.3), mRotAt(0, 0, 0, 0, 0, -10), mS(lerp(2.2, 1, kS)))
      sc.quad(mS2, -sw2 / 2, -sh2 / 2, 0, sw2, sh2, {
        layer: 4,
        flat: true,
        alpha: kS,
        tex: (g, w, h) => {
          g.strokeStyle = red
          g.lineWidth = Math.max(2, h * 0.07)
          g.strokeRect(h * 0.08, h * 0.08, w - h * 0.16, h - h * 0.16)
          txt(g, text, w / 2, h / 2, { size: h * 0.44, weight: 900, color: red, align: 'center', maxW: w * 0.84 })
        }
      })
    }
  }
}

const c01 = (v: number): number => clamp(v, 0, 1)

export const CAP_CARDS: TfCard[] = [
  {
    id: 'marketcap-bars',
    cn: '市值立体柱竞赛',
    cat: 'tf-cap',
    family: 'fin',
    sec: 6,
    still: 1.9,
    aspect: [0.75, 2.2],
    alpha: true,
    fit: 'wide',
    tags: ['市值', '对比', '排名', '公司', '几家', '万亿', '亿美元', '柱状图'],
    note: '口播在比几家公司的市值 / 营收这类数字时用：一排立体柱站在透视地台上一起长高、按大小排好，最高的那根顶上的 logo 牌点亮。每项写「名字,logo,数值」。',
    uses: ['logo'],
    defaults: { yaw: 14, pitch: 16, appear: 'swing' },
    layout: 'split-half',
    params: [
      T('title', '标题', '存储三巨头市值'),
      T('items', '柱子（名字,logo,数值 | 分隔）', '三星,samsung,8747|美光,micron,7342|SK 海力士,skhynix,5870'),
      T('unit', '单位', '亿美元'),
      Sel('sort', '排列', 'look', 'desc', [
        ['desc', '从高到低'],
        ['asc', '从低到高'],
        ['none', '按填写顺序']
      ]),
      R('growSec', '长高用时', 'anim', 0.3, 3, 0.05, 1.2, '秒'),
      R('barW', '柱子粗细', 'look', 0.2, 0.9, 0.01, 0.56),
      Sel('logoOnTop', '各家 logo 放哪', 'look', 'top', [
        ['top', '柱顶浮牌'],
        ['front', '贴在柱子正面'],
        ['hide', '不显示']
      ])
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.3, sfx: 'riser', gain: -18 },
      { at: 1.6, sfx: 'cash', gain: -12 }
    ],
    draw: marketcapBars
  },
  {
    id: 'stock-candle',
    cn: '立体 K 线',
    cat: 'tf-cap',
    family: 'fin',
    sec: 6,
    still: 2.3,
    aspect: [0.9, 2.4],
    alpha: true,
    fit: 'wide',
    tags: ['股价', 'K 线', '涨', '跌', '走势', '行情', '市场', '预期'],
    note: '口播说到股价涨跌、行情走势时用：透视坐标板上立体蜡烛逐根长出，均线画出来，最后一根放大、弹出涨跌幅。',
    uses: ['updown'],
    defaults: { yaw: 18, pitch: 8, appear: 'fly' },
    layout: 'pip-corner',
    params: [
      T('title', '标题', '股价跟着利润走'),
      Sel('trend', '走势', 'look', 'up', [
        ['up', '上涨'],
        ['down', '下跌'],
        ['flat', '震荡']
      ]),
      R('candles', 'K 线根数', 'look', 8, 60, 1, 24),
      T('change', '涨跌幅（- 开头 = 跌）', '+120%'),
      R('volatility', '波动大小', 'look', 0, 1.5, 0.05, 0.5),
      B('ma', '画均线', 'look', true),
      R('seed', 'K 线形状（换一个数就换一组）', 'look', 1, 50, 1, 7)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.35, sfx: 'data-transfer', gain: -18 },
      { at: 1.85, sfx: 'ding', gain: -12 }
    ],
    draw: stockCandle
  },
  {
    id: 'trillion-club',
    cn: '万亿美元台阶',
    cat: 'tf-cap',
    family: 'fin',
    sec: 6.5,
    still: 3.05,
    aspect: [0.8, 2.4],
    alpha: true,
    fit: 'wide',
    tags: ['万亿', '市值', '里程碑', '第一家', '突破', '台阶', '一万亿', '五万亿'],
    note: '口播说到市值一级级突破（1 万亿、2 万亿……）时用：logo 方块一级级跳上立体台阶，每级亮起日期，最后盖章。每级写「日期,数值」。',
    uses: ['logo'],
    defaults: { yaw: 16, pitch: 14, appear: 'swing', logo: 'nvidia' },
    layout: 'full-stage',
    params: [
      T('title', '标题', '万亿美元俱乐部'),
      T('steps', '台阶（日期,数值 | 分隔）', '2023-05-30,1|2024-02-23,2|2024-06-05,3|2025-07-09,4|2025-10-29,5'),
      T('unit', '单位', '万亿美元'),
      R('jumpSec', '每跳一级用时', 'anim', 0.2, 1.2, 0.05, 0.45, '秒'),
      R('stepH', '台阶高度', 'look', 0.5, 1.5, 0.05, 1),
      B('stamp', '最后盖章', 'look', true),
      { ...T('stampText', '印章文字', '全球第一家'), when: [{ key: 'stamp', is: [true] }] }
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.65, sfx: 'thud', gain: -12 },
      { at: 1.2, sfx: 'coin-rain', gain: -16 },
      { at: 3.0, sfx: 'stamp', gain: -10 }
    ],
    draw: trillionClub
  },
  ...CAP_MORE
]
