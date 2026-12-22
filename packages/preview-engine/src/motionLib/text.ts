/**
 * 元件 · 文字（txt-）：动态排版。打字机 / 逐词弹出 / 波浪 / 乱码解密 / 滚轮换字 / 描边填充 / 盖章 / 弹幕……
 * 和「标题」的区别：这里是「一句话怎么出来」的文字动画手法，任意一句台词都能套；
 * 多行自动折行、超长自动缩字号，压在视频上的字一律带描边 / HALO / 暗底。
 * 每个是独立设计；参数名避开外层通用控制。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  balanceW,
  blink,
  brackets,
  chars,
  clamp,
  fillRR,
  fract,
  glass,
  hash,
  lerp,
  lin,
  measure,
  mixColor,
  motion,
  onColor,
  polyline,
  radial,
  richChars,
  richParts,
  rgba,
  scribbleRing,
  setFont,
  shade,
  shakeAt,
  spring,
  strokeRR,
  text,
  wrap,
  zone,
  type C,
  type Fam,
  type M
} from './kit'

const INK = '#14161C'

/** 主文字字号（字号参数是百分比） */
const FS = (m: M): number => m.u * (m.P ? 9 : 8.6) * clamp(m.n('sz', 100) / 100, 0.3, 3)
const SZ = (def = 100): ReturnType<typeof P.num> => P.num('sz', '字号', def, 40, 220, 5, '%')
const PY = (def: number): ReturnType<typeof P.num> => P.num('py', '纵向位置', def, 0.1, 0.9, 0.01)
const Y = (m: M, def: number): number => m.h * clamp(m.n('py', def), 0.05, 0.95)

const FAMS: Array<[Fam, string]> = [
  ['sans', '黑体'],
  ['serif', '宋体'],
  ['kai', '楷体'],
  ['round', '圆体'],
  ['mono', '等宽'],
  ['impact', '粗冲击']
]
const FAM = (def: Fam): ReturnType<typeof P.pick> => P.pick('fam', '字体', def, FAMS)
function famOf(m: M, def: Fam): Fam {
  const v = m.s('fam', def) as Fam
  return FAMS.some(([k]) => k === v) ? v : def
}

/** 折行排版：行数超了就缩字号；starts 是每行第一个字在全文里的序号（逐字动画用） */
type Lay = { lines: string[]; size: number; lh: number; starts: number[]; n: number; widths: number[]; bw: number }
function lay(c: C, s: string, o: { size: number; weight: number; fam: Fam; maxW: number; lines?: number; lh?: number }): Lay {
  let size = o.size
  let lines: string[] = []
  for (let i = 0; i < 8; i++) {
    setFont(c, size, o.weight, o.fam)
    lines = wrap(c, s, o.maxW).map((l) => l.trimEnd())
    if (lines.length <= (o.lines ?? 3)) break
    size *= 0.9
  }
  if (lines.length > 1) {
    const bw = balanceW(c, s, { size, weight: o.weight, fam: o.fam, maxW: o.maxW })
    setFont(c, size, o.weight, o.fam)
    lines = wrap(c, s, bw).map((l) => l.trimEnd())
  }
  setFont(c, size, o.weight, o.fam)
  const starts: number[] = []
  const widths: number[] = []
  let n = 0
  for (const l of lines) {
    starts.push(n)
    n += Array.from(l).length
    widths.push(c.measureText(l).width)
  }
  return { lines, size, lh: size * (o.lh ?? 1.28), starts, n, widths, bw: Math.max(0, ...widths) }
}

/** 一块柔和的暗底（椭圆渐隐），垫在文字后面保证可读 */
function scrim(c: C, cx: number, cy: number, w: number, h: number, a: number): void {
  if (a <= 0) return
  c.save()
  c.translate(cx, cy)
  c.scale(w / Math.max(1, h), 1)
  c.fillStyle = radial(c, 0, 0, 0, h * 0.75, [[0, `rgba(0,0,0,${0.62 * a})`], [0.55, `rgba(0,0,0,${0.42 * a})`], [1, 'rgba(0,0,0,0)']])
  c.fillRect(-h, -h, h * 2, h * 2)
  c.restore()
}

const PUNCT = /[，。！？、；：,.!?;:…]/

/** 逐词：空格分词，`**词**` 是重点，换行符强制换行 */
type Tok = { t: string; hi: boolean; nl: boolean }
function toks(s: string): Tok[] {
  const out: Tok[] = []
  s.split('\n').forEach((row, ri) => {
    let first = true
    for (const p of richParts(row)) {
      for (const w of p.t.split(/\s+/)) {
        if (!w) continue
        out.push({ t: w, hi: p.hi, nl: ri > 0 && first })
        first = false
      }
    }
  })
  return out
}

/** 逐字折行（保留每个字的重点标记和行内 x），`\n` 强制换行，行数超了缩字号 */
type RLine = { cs: string[]; hi: boolean[]; xs: number[]; ws: number[]; w: number; g0: number }
type RLay = { rows: RLine[]; size: number; lh: number; n: number }
function richLay(c: C, s: string, o: { size: number; weight: number; fam: Fam; maxW: number; lines?: number; lh?: number; hiW?: number }): RLay {
  const { list, hi } = richChars(s)
  let size = o.size
  let rows: RLine[] = []
  for (let tries = 0; tries < 8; tries++) {
    rows = []
    let g = 0
    let cur: RLine = { cs: [], hi: [], xs: [], ws: [], w: 0, g0: 0 }
    const push = (): void => {
      if (cur.cs.length) rows.push(cur)
      cur = { cs: [], hi: [], xs: [], ws: [], w: 0, g0: g }
    }
    list.forEach((ch, i) => {
      if (ch === '\n') return push()
      setFont(c, size, hi[i] ? (o.hiW ?? o.weight) : o.weight, o.fam)
      const cw = c.measureText(ch).width
      if (cur.cs.length && cur.w + cw > o.maxW && !PUNCT.test(ch)) push()
      if (!cur.cs.length && ch === ' ') return
      cur.cs.push(ch)
      cur.hi.push(hi[i])
      cur.xs.push(cur.w)
      cur.ws.push(cw)
      cur.w += cw
      g++
    })
    push()
    if (rows.length <= (o.lines ?? 3)) break
    size *= 0.9
  }
  return { rows, size, lh: size * (o.lh ?? 1.3), n: rows.reduce((a, r) => a + r.cs.length, 0) }
}

/** 一行里连续重点字的区间（行内 x） */
function hiRuns(r: RLine): Array<[number, number]> {
  const out: Array<[number, number]> = []
  r.cs.forEach((_, i) => {
    if (!r.hi[i]) return
    const x0 = r.xs[i]
    const x1 = r.xs[i] + r.ws[i]
    const last = out[out.length - 1]
    if (last && i > 0 && r.hi[i - 1]) last[1] = x1
    else out.push([x0, x1])
  })
  return out
}

/** 一行字居中排开后每个字的中心 x 和字宽 */
function rowXs(c: C, line: string, size: number, weight: number, fm: Fam, cx: number, ls = 0): { cs: string[]; xs: number[]; ws: number[]; w: number } {
  const cs = Array.from(line)
  setFont(c, size, weight, fm)
  const ws = cs.map((ch) => c.measureText(ch).width)
  const w = ws.reduce((a, b) => a + b, 0) + ls * Math.max(0, cs.length - 1)
  const xs: number[] = []
  let x = cx - w / 2
  for (const cw of ws) {
    xs.push(x + cw / 2)
    x += cw + ls
  }
  return { cs, xs, ws, w }
}

/** 自由落体 + 弹跳：返回离地高度和落地挤压量 */
function fall(tau: number, H0: number, g: number, e: number): { y: number; sq: number } {
  if (tau < 0) return { y: H0, sq: 0 }
  const t1 = Math.sqrt((2 * H0) / g)
  if (tau < t1) return { y: H0 - 0.5 * g * tau * tau, sq: 0 }
  let t = tau - t1
  let v = g * t1 * e
  let amp = 1
  for (let i = 0; i < 6; i++) {
    const d = (2 * v) / g
    if (t < d) return { y: Math.max(0, v * t - 0.5 * g * t * t), sq: Math.exp(-t * 26) * amp }
    t -= d
    v *= e
    amp *= e
  }
  return { y: 0, sq: Math.exp(-t * 26) * amp }
}

const TEXT_A: MotionAssetDef[] = [
  motion({
    id: 'txt-typewriter',
    name: '打字机逐字',
    cat: 'text',
    sec: 6,
    build: 2.6,
    note: '经典打字机：字一个一个「敲」上去，每个字落下时轻轻一弹，节奏有快有慢、遇到标点会停顿一下，像真人在打字；行尾一根强调色光标，打字时常亮、打完后一闪一闪。等宽字体时变成方块光标。文字后面垫一层柔和暗底。开场一句话、旁白、内心独白、引用原话',
    params: [P.text('text', '文字', '每一个好故事\n都从第一句话开始'), FAM('serif'), P.num('cps', '打字速度', 12, 3, 40, 1, '字/秒'), SZ(), PY(0.45), P.accent('#FFD60A')],
    draw(m) {
      const { c, t, T } = m
      const acc = m.col('accent', '#FFD60A')
      const fm = famOf(m, 'serif')
      const z = zone(m)
      const L = lay(c, m.s('text'), { size: FS(m), weight: 700, fam: fm, maxW: z.W * 0.9, lines: 4 })
      if (!L.n) return
      const cps = clamp(m.n('cps', 12), 2, 60)
      const list = Array.from(L.lines.join(''))
      const times: number[] = []
      let acc0 = 0.3
      for (let i = 0; i < list.length; i++) {
        times.push(acc0)
        acc0 += (1 / cps) * (0.55 + hash(i, 3) * 0.9) * (PUNCT.test(list[i]) ? 4 : 1)
      }
      let cur = 0
      while (cur < times.length && times[cur] <= T) cur++
      const size = L.size
      const cy = Y(m, 0.45)
      const y0 = cy - ((L.lines.length - 1) * L.lh) / 2
      const x0 = z.cx - L.bw / 2
      scrim(c, z.cx, cy, L.bw + size * 2.4, L.lines.length * L.lh + size * 1.6, m.k(0, 0.4))
      L.lines.forEach((line, li) => {
        chars(c, line, x0, y0 + li * L.lh, { size, weight: 700, fam: fm, align: 'left', color: '#FFFFFF', shadow: HALO, blur: size * 0.2 }, (i) => {
          const dt = T - times[L.starts[li] + i]
          if (dt < 0) return null
          const kk = clamp(dt / 0.09)
          return { a: kk, s: 1 + (1 - kk) * 0.35, dy: -(1 - kk) * size * 0.08 }
        })
      })
      // 光标
      let cl = 0
      for (let li = 0; li < L.lines.length; li++) if (cur >= L.starts[li]) cl = li
      const line = Array.from(L.lines[cl])
      const within = clamp(cur - L.starts[cl], 0, line.length)
      const cx = x0 + measure(c, line.slice(0, within).join(''), { size, weight: 700, fam: fm })
      const typing = cur < list.length
      if (typing || blink(t, 0.9)) {
        const cyl = y0 + cl * L.lh
        if (fm === 'mono') fillRR(c, cx + size * 0.04, cyl - size * 0.5, size * 0.56, size * 1.0, size * 0.04, rgba(acc, 0.85))
        else fillRR(c, cx + size * 0.08, cyl - size * 0.56, Math.max(2, size * 0.08), size * 1.12, size * 0.03, acc)
      }
    }
  }),
  motion({
    id: 'txt-word-pop',
    name: '逐词弹出',
    cat: 'text',
    sec: 5,
    build: 1.8,
    note: '短视频爆款字幕的节奏：一句话按词（用空格分开）一个一个「蹦」出来，每个词从小放大、冲过头再回弹，白字粗黑描边；用 **双星号** 包住的重点词会变成强调色底的贴纸块、稍大一号并带一点倾斜。换行符强制换行，太长自动折行。口播金句、带货卖点、搞笑台词',
    params: [P.text('text', '文字（空格分词）', '好的 内容\n自己 会 **说话**'), P.num('gap', '每个词间隔', 0.18, 0.06, 0.6, 0.01, '秒'), SZ(110), PY(0.45), P.accent('#FFD60A')],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#FFD60A')
      const z = zone(m)
      const list = toks(m.s('text'))
      if (!list.length) return
      let size = FS(m)
      type It = { tk: Tok; x: number; y: number; w: number }
      let items: It[] = []
      for (let tries = 0; tries < 8; tries++) {
        const gap = size * 0.24
        const rows: Array<{ its: It[]; w: number }> = [{ its: [], w: 0 }]
        for (const tk of list) {
          const fs = tk.hi ? size * 1.14 : size
          const w = measure(c, tk.t, { size: fs, weight: 900, fam: 'sans' }) + (tk.hi ? fs * 0.6 : 0)
          let row = rows[rows.length - 1]
          if (row.its.length && (tk.nl || row.w + gap + w > z.W * 0.92)) {
            row = { its: [], w: 0 }
            rows.push(row)
          }
          row.its.push({ tk, x: row.w + (row.its.length ? gap : 0) + w / 2, y: 0, w })
          row.w += (row.its.length > 1 ? gap : 0) + w
        }
        if (rows.length <= 4 || tries === 7) {
          const lh = size * 1.42
          const cy = Y(m, 0.45)
          items = []
          rows.forEach((r, ri) => {
            for (const it of r.its) items.push({ ...it, x: z.cx - r.w / 2 + it.x, y: cy + (ri - (rows.length - 1) / 2) * lh })
          })
          break
        }
        size *= 0.9
      }
      const gapT = clamp(m.n('gap', 0.18), 0.03, 2)
      items.forEach((it, i) => {
        const dt = T - (0.15 + i * gapT)
        if (dt <= 0) return
        const sp = spring(dt, 17, 0.4)
        const a = clamp(dt / 0.07)
        const fs = it.tk.hi ? size * 1.14 : size
        c.save()
        c.globalAlpha *= a
        c.translate(it.x, it.y + (1 - clamp(sp)) * size * 0.3)
        c.rotate(it.tk.hi ? -0.06 : (hash(i, 4) - 0.5) * 0.12 * Math.max(0, 1 - dt * 4))
        c.scale(sp, sp)
        if (it.tk.hi) {
          const bw = it.w
          const bh = fs * 1.36
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.4)'
          c.shadowBlur = fs * 0.2
          c.shadowOffsetY = fs * 0.06
          fillRR(c, -bw / 2, -bh / 2, bw, bh, fs * 0.2, acc)
          c.restore()
          fillRR(c, -bw / 2, -bh / 2, bw, bh * 0.45, [fs * 0.2, fs * 0.2, 0, 0], 'rgba(255,255,255,0.18)')
          text(c, it.tk.t, 0, fs * 0.04, { size: fs, weight: 900, fam: 'sans', color: onColor(acc) })
        } else {
          text(c, it.tk.t, 0, 0, { size: fs, weight: 900, fam: 'sans', color: '#FFFFFF', stroke: INK, sw: fs * 0.2, shadow: 'rgba(0,0,0,0.35)', blur: fs * 0.15 })
        }
        c.restore()
      })
    }
  }),
  motion({
    id: 'txt-wave',
    name: '波浪跳跳字',
    cat: 'text',
    sec: 5,
    build: 1.2,
    note: '每个字依次从下面「蹦」上来，然后整行像波浪一样一高一低地起伏、轻轻左右摇摆；字的颜色沿着波浪在两种颜色之间流动，粗白描边 + 投影，圆体最可爱。开心、元气、欢迎、可爱向 vlog、儿童 / 宠物内容、「今天也要开开心心」',
    params: [P.text('text', '文字', '今天也要开开心心'), FAM('round'), P.num('amp', '起伏幅度', 16, 0, 40, 1, '%'), SZ(115), PY(0.45), P.accent('#FF5FA2'), P.color('c2', '渐变色 2', '#7C5CFF')],
    draw(m) {
      const { c, t, T } = m
      const a1 = m.col('accent', '#FF5FA2')
      const a2 = m.col('c2', '#7C5CFF')
      const fm = famOf(m, 'round')
      const z = zone(m)
      const L = lay(c, m.s('text'), { size: FS(m), weight: 900, fam: fm, maxW: z.W * 0.8, lines: 3, lh: 1.4 })
      if (!L.n) return
      const size = L.size
      const amp = (clamp(m.n('amp', 16), 0, 60) / 100) * size
      const cy = Y(m, 0.45)
      const y0 = cy - ((L.lines.length - 1) * L.lh) / 2
      L.lines.forEach((line, li) => {
        chars(c, line, z.cx, y0 + li * L.lh, { size, weight: 900, fam: fm, ls: size * 0.08, color: '#FFFFFF', stroke: '#FFFFFF', sw: size * 0.17, shadow: 'rgba(0,0,0,0.45)', blur: size * 0.22 }, (i) => {
          const g = L.starts[li] + i
          const k = m.k(0.1 + g * 0.06, 0.45, E.outBack)
          if (k <= 0) return null
          const ph = t * 4.2 - g * 0.62
          const mix = 0.5 + 0.5 * Math.sin(t * 1.6 - (g / Math.max(1, L.n)) * Math.PI * 2)
          return {
            a: clamp(k * 3),
            dy: Math.sin(ph) * amp * clamp(T - 0.4) + (1 - k) * size * 0.9,
            r: Math.cos(ph) * 0.07,
            sy: 1 + Math.cos(ph) * 0.04,
            s: lerp(0.4, 1, k),
            color: mixColor(a1, a2, mix)
          }
        })
      })
    }
  }),
  motion({
    id: 'txt-scramble',
    name: '乱码解密',
    cat: 'text',
    sec: 5,
    build: 2.2,
    note: '黑客 / 解密风：每个字的位置先出现一串飞快跳动的乱码（等宽字母数字，强调色），然后从左到右、略带随机地一个个「锁定」成真正的字，锁定瞬间闪白；每行下面一根细线跟着解密进度往前推，线头一个小方块。真相揭晓、数据分析、科技发布、悬疑开场、「权限已开启」',
    params: [P.text('text', '文字', '数据不会说谎'), FAM('sans'), P.num('dur', '解密时长', 1.6, 0.4, 5, 0.1, '秒'), SZ(), PY(0.45), P.accent('#22FF9C')],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#22FF9C')
      const fm = famOf(m, 'sans')
      const z = zone(m)
      const L = lay(c, m.s('text'), { size: FS(m), weight: 900, fam: fm, maxW: z.W * 0.88, lines: 3 })
      if (!L.n) return
      const size = L.size
      const dur = clamp(m.n('dur', 1.6), 0.2, 10)
      const GL = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&@$*+=<>/'
      const tick = Math.floor(T * 22)
      const cy = Y(m, 0.45)
      const y0 = cy - ((L.lines.length - 1) * L.lh) / 2
      scrim(c, z.cx, cy, L.bw + size * 2.4, L.lines.length * L.lh + size * 1.4, m.k(0, 0.3) * 0.9)
      L.lines.forEach((line, li) => {
        const list = Array.from(line)
        setFont(c, size, 900, fm)
        const ws = list.map((ch) => c.measureText(ch).width)
        const lw = ws.reduce((a, b) => a + b, 0)
        let x = z.cx - lw / 2
        const y = y0 + li * L.lh
        let front = x
        list.forEach((ch, i) => {
          const g = L.starts[li] + i
          const appear = 0.05 + (g / Math.max(1, L.n)) * 0.35
          const lock = 0.35 + (g / Math.max(1, L.n)) * dur * 0.75 + hash(g, 9) * dur * 0.25
          const cw = ws[i]
          if (T >= appear && ch.trim()) {
            if (T < lock) {
              const gch = GL[Math.floor(hash(g * 3 + tick * 7, 5) * GL.length)]
              text(c, gch, x + cw / 2, y, { size: size * 0.78, weight: 700, fam: 'mono', color: rgba(acc, 0.55 + hash(g + tick, 2) * 0.45) })
            } else {
              const f = clamp((T - lock) / 0.3)
              text(c, ch, x + cw / 2, y, { size: size * (1 + (1 - f) * 0.12), weight: 900, fam: fm, color: mixColor('#FFFFFF', acc, (1 - f) * 0.5), shadow: f < 1 ? rgba(acc, 0.9 * (1 - f)) : HALO, blur: size * 0.3 })
              front = Math.max(front, x + cw)
            }
          }
          x += cw
        })
        const ky = y + size * 0.72
        const x0 = z.cx - lw / 2
        if (front > x0 + 1) {
          c.fillStyle = rgba(acc, 0.85)
          c.fillRect(x0, ky, front - x0, Math.max(1.5, size * 0.035))
          c.fillRect(front - size * 0.06, ky - size * 0.045, size * 0.12, size * 0.12)
        }
      })
    }
  }),
  motion({
    id: 'txt-tracking-in',
    name: '字距收拢 电影感',
    cat: 'text',
    sec: 6,
    build: 2.0,
    note: '电影预告片式的字距动画：大字一开始字距拉得很开、半透明，然后缓缓「收拢」到正常字距、同时淡入并微微缩小；之后字距仍在极慢地向外呼吸，画面一直是活的。下面一行小字副标题带两根从中间向两边展开的细线。片名、章节名、品牌口号、氛围感开场',
    params: [P.text('text', '主文字', '向光而行'), P.text('sub', '副标题', '一部关于坚持的短片'), FAM('serif'), SZ(120), PY(0.45), P.accent('#E8C77A')],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#E8C77A')
      const fm = famOf(m, 'serif')
      const z = zone(m)
      const k = m.k(0, 2.0, E.out4)
      const L0 = lay(c, m.s('text'), { size: FS(m), weight: 700, fam: fm, maxW: z.W * 0.8, lines: 2, lh: 1.3 })
      if (!L0.n) return
      // 收拢后的字距算进宽度里，放不下就缩
      const lsEnd = 0.14
      const maxChars = Math.max(1, ...L0.lines.map((l) => Array.from(l).length))
      const need = L0.bw + L0.size * lsEnd * (maxChars - 1)
      const size = need > z.W * 0.86 ? (L0.size * z.W * 0.86) / need : L0.size
      const lh = size * 1.3
      const ls = size * (lerp(1.1, lsEnd, k) + Math.max(0, T - 2) * 0.012)
      const cy = Y(m, 0.45)
      const sub = m.s('sub')
      const y0 = cy - ((L0.lines.length - 1) * lh) / 2 - (sub ? size * 0.25 : 0)
      const sc = lerp(1.1, 1, k)
      c.save()
      c.translate(z.cx, cy)
      c.scale(sc, sc)
      c.translate(-z.cx, -cy)
      L0.lines.forEach((line, li) => {
        chars(c, line, z.cx, y0 + li * lh, { size, weight: 700, fam: fm, ls, color: '#FFFFFF', shadow: 'rgba(0,0,0,0.6)', blur: size * 0.3 }, (i, n) => {
          const d = Math.abs(i - (n - 1) / 2) / Math.max(1, n / 2)
          return { a: clamp(k * 1.6 - d * 0.35) }
        })
      })
      c.restore()
      if (sub) {
        const ks = m.k(0.9, 1.2, E.out3)
        const ss = size * 0.36
        const sy = y0 + (L0.lines.length - 1) * lh + size * 0.95
        const sw = chars(c, sub, z.cx, sy, { size: ss, weight: 500, fam: fm, ls: ss * lerp(0.9, 0.35, ks), color: acc, shadow: HALO, blur: ss * 0.4 }, () => ({ a: ks }))
        const ll = size * 1.4 * ks
        const gap = sw / 2 + ss * 1.2
        c.fillStyle = rgba(acc, 0.8 * ks)
        c.fillRect(z.cx - gap - ll, sy - 0.5, ll, Math.max(1, ss * 0.06))
        c.fillRect(z.cx + gap, sy - 0.5, ll, Math.max(1, ss * 0.06))
      }
    }
  }),
  motion({
    id: 'txt-slot-roll',
    name: '老虎机滚字',
    cat: 'text',
    sec: 5,
    build: 2.0,
    note: '每个字装在一格深色滚轮窗口里，先一起飞快地往上滚（滚过的是随机字和数字，窗口上下有阴影，像真的滚筒），然后从左到右一格一格「咔」地停下、带一点回弹，停住的那格边框闪一下强调色。抽奖揭晓、公布答案 / 结果、价格揭晓、「今天吃什么」、年度关键词',
    params: [P.text('text', '文字', '恭喜发财'), P.num('stagger', '逐格停顿', 0.22, 0.05, 0.8, 0.01, '秒'), SZ(105), PY(0.45), P.accent('#FFD60A')],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#FFD60A')
      const z = zone(m)
      const raw = m.s('text')
      const L = lay(c, raw, { size: FS(m), weight: 900, fam: 'sans', maxW: z.W * 0.8, lines: 2, lh: 1.6 })
      if (!L.n) return
      const size = L.size
      const pool = Array.from(raw.replace(/\s/g, '') + '0123456789★')
      const cellH = size * 1.3
      const st = clamp(m.n('stagger', 0.22), 0.02, 2)
      const kin = m.k(0, 0.35, E.outBack)
      if (kin <= 0) return
      const cy = Y(m, 0.45)
      const y0 = cy - ((L.lines.length - 1) * L.lh) / 2
      L.lines.forEach((line, li) => {
        const list = Array.from(line)
        setFont(c, size, 900, 'sans')
        const ws = list.map((ch) => Math.max(size * 0.68, c.measureText(ch).width) + size * 0.28)
        const gap = size * 0.1
        const tw = ws.reduce((a, b) => a + b, 0) + gap * (list.length - 1)
        let x = z.cx - tw / 2
        const y = y0 + li * L.lh
        list.forEach((ch, i) => {
          const g = L.starts[li] + i
          const cw = ws[i]
          if (ch.trim()) {
            const ts = 0.7 + g * st
            const N = 9 + g * 3
            const p = clamp(T / ts)
            const v = N * (p < 1 ? E.outBack(p) : 1)
            const lockF = clamp((T - ts) / 0.35)
            c.save()
            c.translate(x + cw / 2, y)
            c.scale(kin, kin)
            c.save()
            c.shadowColor = 'rgba(0,0,0,0.5)'
            c.shadowBlur = size * 0.25
            c.shadowOffsetY = size * 0.06
            fillRR(c, -cw / 2, -cellH / 2, cw, cellH, size * 0.14, lin(c, 0, -cellH / 2, 0, cellH / 2, ['#1C1F28', '#2B2F3B', '#1C1F28']))
            c.restore()
            c.save()
            c.beginPath()
            c.rect(-cw / 2, -cellH / 2, cw, cellH)
            c.clip()
            const j0 = Math.floor(v)
            for (let j = j0 - 1; j <= j0 + 1; j++) {
              const gch = j === N ? ch : pool[Math.floor(hash(j, g + 3) * pool.length)]
              const dy = (j - v) * cellH
              text(c, gch, 0, dy + size * 0.04, { size, weight: 900, fam: 'sans', color: j === N && lockF > 0 ? mixColor(acc, '#FFFFFF', lockF) : '#E5E7EB' })
            }
            c.fillStyle = lin(c, 0, -cellH / 2, 0, cellH / 2, [[0, 'rgba(0,0,0,0.75)'], [0.28, 'rgba(0,0,0,0)'], [0.72, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.75)']])
            c.fillRect(-cw / 2, -cellH / 2, cw, cellH)
            c.restore()
            const flash = T > ts ? Math.exp(-(T - ts) * 5) : 0
            strokeRR(c, -cw / 2, -cellH / 2, cw, cellH, size * 0.14, mixColor('#3A3F4D', acc, T > ts ? 0.55 + flash * 0.45 : 0), Math.max(1.5, size * (0.035 + flash * 0.05)))
            c.restore()
          }
          x += cw + gap
        })
      })
    }
  }),
  motion({
    id: 'txt-outline-fill',
    name: '描边勾勒 再填色',
    cat: 'text',
    sec: 5,
    build: 2.0,
    note: '先用一根细线沿着每个字的轮廓「描」出空心字（像有人拿笔在勾边），描完后实心颜色从下往上斜着灌满整个字；最后空心轮廓错开一点留在字的右下方，变成复古的双线错位字效果。标题、口号、海报感大字、潮流 / 街头风内容',
    params: [P.text('text', '文字', '敢想 就去做'), FAM('impact'), SZ(130), PY(0.45), P.color('fill', '填充色', '#FFFFFF'), P.accent('#FF4D6D')],
    draw(m) {
      const { c } = m
      const acc = m.col('accent', '#FF4D6D')
      const fillC = m.col('fill', '#FFFFFF')
      const fm = famOf(m, 'impact')
      const z = zone(m)
      const L = lay(c, m.s('text'), { size: FS(m), weight: 900, fam: fm, maxW: z.W * 0.86, lines: 3, lh: 1.18 })
      if (!L.n) return
      const size = L.size
      const kd = m.k(0, 1.1, E.io2)
      const kf = m.k(1.0, 0.7, E.io3)
      const ko = m.k(1.5, 0.5, E.out3)
      if (kd <= 0) return
      const cy = Y(m, 0.45)
      const y0 = cy - ((L.lines.length - 1) * L.lh) / 2
      const off = size * 0.1 * ko
      const per = size * 4.2
      L.lines.forEach((line, li) => {
        const y = y0 + li * L.lh
        const lw = L.widths[li]
        setFont(c, size, 900, fm)
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.lineJoin = 'round'
        // 1) 描边（虚线长度推进 = 沿轮廓画出来）
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.5)'
        c.shadowBlur = size * 0.15
        c.strokeStyle = acc
        c.lineWidth = Math.max(2, size * 0.05)
        c.setLineDash([per * kd, per * 2])
        c.strokeText(line, z.cx + off, y + off)
        c.restore()
        // 2) 斜向灌色
        if (kf > 0) {
          const top = y + size * 0.62 - (size * 1.5) * kf
          const sk = size * 0.35
          c.save()
          c.beginPath()
          c.moveTo(z.cx - lw / 2 - size, y + size)
          c.lineTo(z.cx + lw / 2 + size, y + size)
          c.lineTo(z.cx + lw / 2 + size, top - sk)
          c.lineTo(z.cx - lw / 2 - size, top + sk)
          c.closePath()
          c.clip()
          c.shadowColor = 'rgba(0,0,0,0.45)'
          c.shadowBlur = size * 0.2
          c.fillStyle = lin(c, 0, y - size / 2, 0, y + size / 2, [mixColor(fillC, '#FFFFFF', 0.25), fillC, shade(fillC, -0.12)])
          c.fillText(line, z.cx, y)
          c.restore()
        }
      })
    }
  }),
  motion({
    id: 'txt-flow-gradient',
    name: '流光渐变字',
    cat: 'text',
    sec: 6,
    build: 1.2,
    note: '一行行字从遮罩里滑上来，字面是一条一直在缓缓流动的多色渐变（极光 / 日落 / 鎏金 / 冰川四套配色），每隔一会儿一道白色高光从左到右扫过字面，字后面垫一层同色系的柔光。品牌口号、高级感标题、科技 / 美妆 / 时尚、片头大字',
    params: [
      P.text('text', '文字', '让美好\n被看见'),
      P.pick('pal', '配色', 'aurora', [
        ['aurora', '极光'],
        ['sunset', '日落'],
        ['gold', '鎏金'],
        ['ice', '冰川']
      ]),
      FAM('sans'),
      SZ(130),
      PY(0.45)
    ],
    draw(m) {
      const { c, t } = m
      const PALS: Record<string, string[]> = {
        aurora: ['#34F5C5', '#5B8CFF', '#B15CFF', '#FF6FD8', '#34F5C5'],
        sunset: ['#FFB347', '#FF6A5C', '#FF3D81', '#9B5CFF', '#FFB347'],
        gold: ['#FFF1B8', '#E8B64C', '#B7832F', '#FFE08A', '#FFF1B8'],
        ice: ['#E0F7FF', '#7DD3FC', '#3B82F6', '#A5F3FC', '#E0F7FF']
      }
      const pal = PALS[m.s('pal', 'aurora')] ?? PALS.aurora
      const fm = famOf(m, 'sans')
      const z = zone(m)
      const L = lay(c, m.s('text'), { size: FS(m), weight: 900, fam: fm, maxW: z.W * 0.86, lines: 3, lh: 1.2 })
      if (!L.n) return
      const size = L.size
      const cy = Y(m, 0.45)
      const y0 = cy - ((L.lines.length - 1) * L.lh) / 2
      const kg = m.k(0.2, 1.0)
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.fillStyle = radial(c, z.cx, cy, 0, Math.max(L.bw, L.lh * L.lines.length) * 0.75, [[0, rgba(pal[1], 0.22 * kg)], [1, rgba(pal[1], 0)]])
      c.fillRect(z.cx - L.bw, cy - L.bw, L.bw * 2, L.bw * 2)
      c.restore()
      const span = Math.max(L.bw, size * 3)
      const shift = fract(t * 0.12) * span
      L.lines.forEach((line, li) => {
        const y = y0 + li * L.lh
        const k = m.k(li * 0.18, 0.7, E.out4)
        if (k <= 0) return
        const lw = L.widths[li]
        c.save()
        c.beginPath()
        c.rect(z.cx - lw / 2 - size, y - size * 0.68, lw + size * 2, size * 1.36)
        c.clip()
        const yy = y + (1 - k) * size * 1.2
        setFont(c, size, 900, fm)
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        const x0 = z.cx - span / 2 - shift
        const g = c.createLinearGradient(x0, 0, x0 + span * 2, 0)
        for (let r = 0; r < 2; r++) pal.forEach((col, i) => g.addColorStop(clamp((r + i / (pal.length - 1)) / 2), col))
        c.shadowColor = 'rgba(0,0,0,0.45)'
        c.shadowBlur = size * 0.22
        c.fillStyle = g
        c.fillText(line, z.cx, yy)
        c.shadowColor = 'rgba(0,0,0,0)'
        // 高光扫过
        const sp = fract((t - 0.8 - li * 0.15) / 3.2)
        if (t > 0.8 && sp < 0.35) {
          const hx = lerp(z.cx - lw / 2 - size, z.cx + lw / 2 + size, sp / 0.35)
          c.fillStyle = lin(c, hx - size * 0.8, 0, hx + size * 0.8, 0, [[0, 'rgba(255,255,255,0)'], [0.5, 'rgba(255,255,255,0.85)'], [1, 'rgba(255,255,255,0)']])
          c.fillText(line, z.cx, yy)
        }
        c.lineWidth = Math.max(1, size * 0.018)
        c.strokeStyle = 'rgba(255,255,255,0.35)'
        c.strokeText(line, z.cx, yy)
        c.restore()
      })
    }
  }),
  motion({
    id: 'txt-stamp',
    name: '逐字砸下',
    cat: 'text',
    sec: 4.5,
    build: 1.6,
    note: '每个字从镜头前方「砸」下来：先很大、半透明，加速落到纸面上，落地瞬间整块字震一下、字底下崩出一圈短促的尘土线，字身略微歪一点定住；粗白字黑描边 + 错位的强调色硬阴影。态度宣言、重磅结论、「我不同意」、综艺字幕、燃向混剪',
    params: [P.text('text', '文字', '这波必须赢'), P.num('gap', '每个字间隔', 0.16, 0.05, 0.6, 0.01, '秒'), FAM('impact'), SZ(125), PY(0.45), P.accent('#FF3B30')],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#FF3B30')
      const fm = famOf(m, 'impact')
      const z = zone(m)
      const L = lay(c, m.s('text'), { size: FS(m), weight: 900, fam: fm, maxW: z.W * 0.84, lines: 3, lh: 1.25 })
      if (!L.n) return
      const size = L.size
      const gap = clamp(m.n('gap', 0.16), 0.02, 2)
      const hit = (g: number): number => 0.3 + g * gap
      let sx = 0
      let sy = 0
      for (let g = 0; g < L.n; g++) {
        const [a, b] = shakeAt(T, hit(g), size * 0.06, 0.25)
        sx += a
        sy += b
      }
      const cy = Y(m, 0.45)
      const y0 = cy - ((L.lines.length - 1) * L.lh) / 2
      const fx = (li: number) => (i: number) => {
        const g = L.starts[li] + i
        const dt = T - hit(g)
        if (dt < -0.2) return null
        const r = (hash(g, 7) - 0.5) * 0.16
        if (dt < 0) {
          const q = E.in3(1 + dt / 0.2)
          return { s: lerp(2.8, 1, q), a: q, r: r * q }
        }
        return { s: 1 + Math.sin(dt * 30) * Math.exp(-dt * 14) * 0.06, r }
      }
      c.save()
      c.translate(sx, sy)
      L.lines.forEach((line, li) => {
        const y = y0 + li * L.lh
        chars(c, line, z.cx + size * 0.07, y + size * 0.08, { size, weight: 900, fam: fm, color: acc, stroke: INK, sw: size * 0.18 }, fx(li))
        chars(c, line, z.cx, y, { size, weight: 900, fam: fm, color: '#FFFFFF', stroke: INK, sw: size * 0.16 }, fx(li))
        // 落地尘土线
        setFont(c, size, 900, fm)
        const list = Array.from(line)
        const ws = list.map((ch) => c.measureText(ch).width)
        let x = z.cx - ws.reduce((a, b) => a + b, 0) / 2
        list.forEach((ch, i) => {
          const dt = T - hit(L.starts[li] + i)
          const px = x + ws[i] / 2
          x += ws[i]
          if (dt < 0 || dt > 0.4 || !ch.trim()) return
          const q = E.out3(dt / 0.4)
          c.strokeStyle = rgba('#FFFFFF', 1 - q)
          c.lineWidth = Math.max(1.5, size * 0.04)
          c.lineCap = 'round'
          for (let j = 0; j < 7; j++) {
            const a = Math.PI + (j / 6) * Math.PI
            const r0 = size * (0.45 + q * 0.35)
            const r1 = r0 + size * 0.18 * (1 - q * 0.5)
            const ex = Math.cos(a) * 1.3
            c.beginPath()
            c.moveTo(px + ex * r0, y + size * 0.45 + Math.sin(a) * r0 * -0.25)
            c.lineTo(px + ex * r1, y + size * 0.45 + Math.sin(a) * r1 * -0.25)
            c.stroke()
          }
        })
      })
      c.restore()
    }
  }),
  motion({
    id: 'txt-echo',
    name: '重影叠字',
    cat: 'text',
    sec: 6,
    build: 1.2,
    note: '一行实心大字居中，它的空心描边「重影」一层层从字身上下两侧不断向外扩散、越远越淡，像回声一样循环不停；入场时重影从字身里弹出来。潮流海报、音乐 / 舞蹈、品牌口号、「重要的事说三遍」、节奏感转场字',
    params: [P.text('text', '文字', 'NO LIMITS'), P.num('cnt', '重影层数', 4, 1, 8, 1), P.pick('dir', '扩散方向', 'v', [
      ['v', '上下'],
      ['h', '左右'],
      ['z', '放大']
    ]), FAM('impact'), SZ(140), PY(0.45), P.accent('#C6FF3D')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#C6FF3D')
      const fm = famOf(m, 'impact')
      const z = zone(m)
      const L = lay(c, m.s('text').replace(/\n/g, ' '), { size: FS(m), weight: 900, fam: fm, maxW: z.W * 0.84, lines: 1 })
      if (!L.n) return
      const size = L.size
      const line = L.lines[0]
      const cy = Y(m, 0.45)
      const k = m.k(0, 0.5, E.outBack)
      if (k <= 0) return
      const ke = m.k(0.3, 0.8, E.out3)
      const N = Math.round(clamp(m.n('cnt', 4), 1, 12))
      const dir = m.s('dir', 'v')
      setFont(c, size, 900, fm)
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.lineJoin = 'round'
      const step = dir === 'h' ? L.widths[0] * 0.2 : size * 0.98
      for (let j = N; j >= 1; j--) {
        const ph = (j - 1 + fract(t * 0.6)) / N
        const a = (1 - ph) * ke * clamp(ph * N * 1.5)
        if (a <= 0.01) continue
        c.strokeStyle = rgba(acc, a)
        c.lineWidth = Math.max(1.5, size * 0.03)
        const d = ph * N * step * ke
        if (dir === 'z') {
          const sc = 1 + ph * 0.9 * ke
          c.save()
          c.translate(z.cx, cy)
          c.scale(sc, sc)
          c.lineWidth /= sc
          c.strokeText(line, 0, 0)
          c.restore()
        } else if (dir === 'h') {
          c.strokeText(line, z.cx - d, cy)
          c.strokeText(line, z.cx + d, cy)
        } else {
          c.strokeText(line, z.cx, cy - d)
          c.strokeText(line, z.cx, cy + d)
        }
      }
      c.save()
      c.translate(z.cx, cy)
      c.scale(k, k)
      text(c, line, 0, 0, { size, weight: 900, fam: fm, color: acc, shadow: 'rgba(0,0,0,0.5)', blur: size * 0.2 })
      c.restore()
    }
  })
  // A-NEXT
]

const TEXT_B: MotionAssetDef[] = [
  motion({
    id: 'txt-rapid-words',
    name: '快闪关键词',
    cat: 'text',
    sec: 4,
    build: 2.4,
    note: '快闪 / 卡点风：一句话拆成词（空格分开），一拍一个词「怼」在画面正中，每个词都是巨大字号、一出现先放大再收回；白字黑描边、强调色色块反白字、强调色大字三种样式轮流切换，**重点词** 固定用强调色并更大；四个角的取景括号跟着每一拍收缩，下面一排小点标出进度。卡点开场、产品卖点连发、观点轰炸、混剪字幕',
    params: [P.text('text', '文字（空格分词）', '更快 更强 更**懂你**'), P.num('beat', '每拍时长', 0.38, 0.12, 1.5, 0.01, '秒'), P.flag('loop', '循环播放', false), FAM('impact'), SZ(100), PY(0.45), P.accent('#FFD60A')],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#FFD60A')
      const fm = famOf(m, 'impact')
      const z = zone(m)
      const list = toks(m.s('text'))
      const n = list.length
      if (!n || T < 0.05) return
      const beat = clamp(m.n('beat', 0.38), 0.08, 3)
      const el = T - 0.05
      const raw = Math.floor(el / beat)
      const loop = m.b('loop', false)
      const idx = loop ? raw % n : Math.min(n - 1, raw)
      const dt = el - (loop ? raw : idx) * beat
      const tk = list[idx]
      const style = tk.hi ? 2 : idx % 3 === 1 ? 1 : idx % 3 === 2 ? 2 : 0
      let fs = FS(m) * 1.5 * (tk.hi ? 1.15 : 1)
      const tw0 = measure(c, tk.t, { size: fs, weight: 900, fam: fm })
      if (tw0 > z.W * 0.8) fs *= (z.W * 0.8) / tw0
      const w = measure(c, tk.t, { size: fs, weight: 900, fam: fm })
      const pk = E.out3(clamp(dt / 0.14))
      const sc = lerp(1.32, 1, pk)
      const cy = Y(m, 0.45)
      c.save()
      c.translate(z.cx, cy)
      c.rotate(style === 1 ? -0.035 : 0)
      c.scale(sc, sc)
      if (style === 1) {
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.45)'
        c.shadowBlur = fs * 0.2
        fillRR(c, -w / 2 - fs * 0.3, -fs * 0.66, w + fs * 0.6, fs * 1.32, fs * 0.06, acc)
        c.restore()
        text(c, tk.t, 0, fs * 0.03, { size: fs, weight: 900, fam: fm, color: onColor(acc) })
      } else if (style === 2) {
        text(c, tk.t, 0, 0, { size: fs, weight: 900, fam: fm, color: acc, stroke: INK, sw: fs * 0.14, shadow: 'rgba(0,0,0,0.45)', blur: fs * 0.2 })
      } else {
        text(c, tk.t, 0, 0, { size: fs, weight: 900, fam: fm, color: '#FFFFFF', stroke: INK, sw: fs * 0.12, shadow: 'rgba(0,0,0,0.45)', blur: fs * 0.2 })
      }
      c.restore()
      const bw = w / 2 + fs * 0.6
      const bh = fs * 0.9
      const e = (1 - pk) * fs * 0.35
      c.save()
      c.shadowColor = HALO
      c.shadowBlur = fs * 0.1
      brackets(c, z.cx - bw - e, cy - bh - e, (bw + e) * 2, (bh + e) * 2, fs * 0.28, rgba('#FFFFFF', 0.9), Math.max(2, fs * 0.04))
      c.restore()
      if (n > 1) {
        for (let i = 0; i < n; i++) {
          const dx = (i - (n - 1) / 2) * fs * 0.3
          c.fillStyle = i === idx ? acc : 'rgba(255,255,255,0.45)'
          c.beginPath()
          c.arc(z.cx + dx, cy + bh + fs * 0.5, i === idx ? fs * 0.07 : fs * 0.05, 0, Math.PI * 2)
          c.fill()
        }
      }
    }
  }),
  motion({
    id: 'txt-mark',
    name: '重点词手绘标记',
    cat: 'text',
    sec: 5,
    build: 1.6,
    note: '一句话逐行浮现，然后用 **双星号** 包住的重点词被「手绘」标出来：可选手绘圈、波浪下划线、手绘方框、荧光笔四种，笔画是一笔一笔画出来的，同时重点词变成强调色（荧光笔时变深色字压在色块上）。口播划重点、知识点、观点句、「关键就在这两个字」',
    params: [
      P.text('text', '文字（**重点**）', '真正拉开差距的\n是**复盘**的习惯'),
      P.pick('mk', '标记样式', 'circle', [
        ['circle', '手绘圈'],
        ['under', '波浪下划线'],
        ['box', '手绘方框'],
        ['hl', '荧光笔']
      ]),
      FAM('sans'),
      SZ(100),
      PY(0.45),
      P.accent('#FFD60A')
    ],
    draw(m) {
      const { c } = m
      const acc = m.col('accent', '#FFD60A')
      const fm = famOf(m, 'sans')
      const z = zone(m)
      const R = richLay(c, m.s('text'), { size: FS(m), weight: 800, fam: fm, maxW: z.W * 0.84, lines: 3, lh: 1.5 })
      if (!R.n) return
      const size = R.size
      const cy = Y(m, 0.45)
      const y0 = cy - ((R.rows.length - 1) * R.lh) / 2
      const km = m.k(0.85, 0.6, E.io2)
      const kc = m.k(0.8, 0.3)
      const mk = m.s('mk', 'circle')
      R.rows.forEach((r, ri) => {
        const kl = m.k(ri * 0.15, 0.5, E.out3)
        if (kl <= 0) return
        const x0 = z.cx - r.w / 2
        const y = y0 + ri * R.lh + (1 - kl) * size * 0.4
        const runs = hiRuns(r)
        if (mk === 'hl' && km > 0) {
          runs.forEach(([a, b]) => {
            c.save()
            c.translate(x0 + a - size * 0.12, y)
            c.rotate(-0.02)
            fillRR(c, 0, -size * 0.12, (b - a + size * 0.24) * km, size * 0.6, [size * 0.05, size * 0.14, size * 0.05, size * 0.14], rgba(acc, 0.9))
            c.restore()
          })
        }
        r.cs.forEach((ch, i) => {
          const hl = r.hi[i] && mk === 'hl'
          const col = r.hi[i] ? (hl ? mixColor('#FFFFFF', INK, kc) : mixColor('#FFFFFF', acc, kc)) : '#FFFFFF'
          text(c, ch, x0 + r.xs[i] + r.ws[i] / 2, y, { size, weight: 800, fam: fm, color: col, a: kl, shadow: hl && kc > 0.5 ? undefined : HALO, blur: size * 0.25 })
        })
        if (km <= 0 || mk === 'hl') return
        runs.forEach(([a, b], j) => {
          const lw = Math.max(2, size * 0.075)
          const xa = x0 + a
          const xb = x0 + b
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.4)'
          c.shadowBlur = size * 0.12
          if (mk === 'circle') {
            scribbleRing(c, (xa + xb) / 2, y, (xb - xa) / 2 + size * 0.5, size * 0.78, km, acc, lw, ri * 3 + j + 1)
          } else if (mk === 'under') {
            const pts: Array<[number, number]> = []
            const N = Math.max(8, Math.round((xb - xa) / (size * 0.12)))
            for (let i = 0; i <= N; i++) {
              const x = lerp(xa - size * 0.1, xb + size * 0.1, i / N)
              pts.push([x, y + size * 0.64 + Math.sin((i / N) * Math.PI * ((xb - xa) / (size * 0.35))) * size * 0.07])
            }
            polyline(c, pts, km, acc, lw, true)
            const k2 = clamp(km * 2 - 1)
            if (k2 > 0) polyline(c, [[lerp(xa, xb, 0.12), y + size * 0.84], [lerp(xa, xb, 0.9), y + size * 0.8]], k2, acc, lw * 0.8)
          } else {
            const p = size * 0.22
            const jx = (q: number): number => (hash(q, ri * 7 + j) - 0.5) * size * 0.12
            polyline(
              c,
              [
                [xa - p + jx(1), y - size * 0.62 + jx(2)],
                [xb + p + jx(3), y - size * 0.66 + jx(4)],
                [xb + p * 1.2 + jx(5), y + size * 0.62 + jx(6)],
                [xa - p * 1.1 + jx(7), y + size * 0.66 + jx(8)],
                [xa - p + jx(9), y - size * 0.5 + jx(10)],
                [xa - p * 0.4, y - size * 0.7]
              ],
              km,
              acc,
              lw
            )
          }
          c.restore()
        })
      })
    }
  }),
  motion({
    id: 'txt-emph-grow',
    name: '重点词放大挤开',
    cat: 'text',
    sec: 5,
    build: 1.6,
    note: '整句先正常浮现，然后 **重点词** 原地「长大」——字号弹性放大、变成强调色加粗描边，同一行其他字被它平滑地往两边挤开（整行实时重新排版），非重点字同时略微变暗，视线自然落到重点上；重点词下方再长出一根强调色短横。观点句、反转句、「不是 A，是 B」、知识点强调',
    params: [P.text('text', '文字（**重点**）', '努力很重要\n但**方向**更重要'), P.num('gs', '放大倍数', 150, 110, 260, 5, '%'), FAM('sans'), SZ(100), PY(0.45), P.accent('#FFD60A')],
    draw(m) {
      const { c } = m
      const acc = m.col('accent', '#FFD60A')
      const fm = famOf(m, 'sans')
      const z = zone(m)
      const R = richLay(c, m.s('text'), { size: FS(m), weight: 800, fam: fm, maxW: z.W * 0.64, lines: 3, lh: 1.6 })
      if (!R.n) return
      const size = R.size
      const kg = m.k(0.9, 0.7, E.outBack)
      const kc = m.k(0.9, 0.35)
      const grow = lerp(1, clamp(m.n('gs', 150) / 100, 1, 3), kg)
      const cy = Y(m, 0.45)
      const y0 = cy - ((R.rows.length - 1) * R.lh) / 2
      R.rows.forEach((r, ri) => {
        const kl = m.k(ri * 0.14, 0.55, E.out3)
        if (kl <= 0) return
        const y = y0 + ri * R.lh + (1 - kl) * size * 0.4
        const ws = r.ws.map((w, i) => (r.hi[i] ? w * grow : w))
        const tot = ws.reduce((a, b) => a + b, 0)
        const f = Math.min(1, (z.W * 0.94) / Math.max(1, tot))
        let x = z.cx - (tot * f) / 2
        let hx0 = Infinity
        let hx1 = -Infinity
        r.cs.forEach((ch, i) => {
          const cw = ws[i] * f
          const px = x + cw / 2
          x += cw
          if (r.hi[i]) {
            hx0 = Math.min(hx0, px - cw / 2)
            hx1 = Math.max(hx1, px + cw / 2)
            const fs = size * grow * f
            c.save()
            c.translate(px, y - (grow - 1) * size * 0.08)
            c.rotate((hash(r.g0 + i, 5) - 0.5) * 0.1 * clamp(kg))
            text(c, ch, 0, 0, { size: fs, weight: 900, fam: fm, color: mixColor('#FFFFFF', acc, kc), stroke: kc > 0 ? rgba(INK, kc) : undefined, sw: fs * 0.12, a: kl, shadow: HALO, blur: fs * 0.2 })
            c.restore()
          } else {
            text(c, ch, px, y, { size: size * f, weight: 800, fam: fm, color: '#FFFFFF', a: kl * lerp(1, 0.72, clamp(kg)), shadow: HALO, blur: size * 0.25 })
          }
        })
        if (hx1 > hx0) {
          const kb = m.k(1.3, 0.4, E.out3)
          if (kb > 0) {
            const bw = (hx1 - hx0) * 0.8 * kb
            const by = y + size * grow * f * 0.5 + size * 0.12
            c.save()
            c.shadowColor = HALO
            c.shadowBlur = size * 0.15
            fillRR(c, (hx0 + hx1) / 2 - bw / 2, by, bw, Math.max(3, size * 0.1), size * 0.05, acc)
            c.restore()
          }
        }
      })
    }
  }),
  motion({
    id: 'txt-poem',
    name: '竖排诗句',
    cat: 'text',
    sec: 7,
    build: 3.0,
    note: '古籍式的竖排多列：每一行诗是一列，从右往左排，字从上到下一个个像墨一样晕出来（先淡后浓、轻微收缩），列与列之间一根细淡金竖线从上往下画出；最后左下角盖上一枚朱红方印落款。古诗词、国风、书法 / 历史内容、节气、「人生若只如初见」',
    params: [P.text('text', '诗句（每行一列）', '海上生明月\n天涯共此时'), P.text('sig', '落款印章', '九龄'), P.num('gap', '逐字间隔', 0.12, 0.03, 0.5, 0.01, '秒'), FAM('kai'), SZ(100), PY(0.42), P.color('ink', '字色', '#F7F1E3'), P.accent('#C8102E')],
    draw(m) {
      const { c } = m
      const acc = m.col('accent', '#C8102E')
      const ink = m.col('ink', '#F7F1E3')
      const fm = famOf(m, 'kai')
      const z = zone(m)
      const cols = m
        .s('text')
        .split('\n')
        .map((l) => Array.from(l.trim()))
        .filter((l) => l.length)
      if (!cols.length) return
      const maxN = Math.max(...cols.map((l) => l.length))
      let size = Math.min(FS(m) * 1.05, (m.h * 0.6) / maxN)
      let cg = size * 1.75
      if (cols.length * cg > z.W * 0.86) {
        const f = (z.W * 0.86) / (cols.length * cg)
        size *= f
        cg *= f
      }
      const gapT = clamp(m.n('gap', 0.12), 0.01, 2)
      const cy = Y(m, 0.42)
      const top = cy - (maxN * size * 1.12) / 2
      const right = z.cx + ((cols.length - 1) * cg) / 2
      cols.forEach((col, ci) => {
        const x = right - ci * cg
        const t0 = 0.3 + ci * (col.length * gapT + 0.25)
        if (ci > 0) {
          const kr = m.k(t0 - 0.3, 0.6, E.io2)
          if (kr > 0) {
            c.fillStyle = 'rgba(232,199,122,0.55)'
            c.fillRect(x + cg / 2 - 0.5, top - size * 0.4, Math.max(1, size * 0.025), (maxN * size * 1.12 + size * 0.3) * kr)
          }
        }
        col.forEach((ch, i) => {
          const k = m.k(t0 + i * gapT, 0.55, E.out2)
          if (k <= 0) return
          text(c, ch, x, top + size * 0.56 + i * size * 1.12, { size: size * lerp(1.12, 1, k), weight: 500, fam: fm, color: mixColor('#9A9488', ink, k), a: clamp(k * 1.4), shadow: 'rgba(0,0,0,0.65)', blur: size * 0.3 })
        })
      })
      const sig = Array.from(m.s('sig').trim()).slice(0, 4)
      if (sig.length) {
        const lastT = 0.3 + cols.reduce((a, l) => a + l.length * gapT + 0.25, 0)
        const ks = m.k(lastT, 0.35, E.outBack)
        if (ks > 0) {
          const ss = size * 0.74
          const n2 = sig.length > 2 ? 2 : 1
          const rowsN = Math.ceil(sig.length / n2)
          const W = ss * (n2 * 0.95 + 0.4)
          const H = ss * (rowsN * 0.95 + 0.4)
          const lx = right - (cols.length - 1) * cg - cg * 0.75
          const ly = top + maxN * size * 1.12 - H / 2
          c.save()
          c.translate(lx, ly)
          c.rotate(-0.04)
          c.scale(lerp(1.6, 1, ks), lerp(1.6, 1, ks))
          c.globalAlpha *= clamp(ks * 2)
          fillRR(c, -W / 2, -H / 2, W, H, ss * 0.08, acc)
          c.strokeStyle = 'rgba(255,240,230,0.85)'
          c.lineWidth = Math.max(1, ss * 0.05)
          c.strokeRect(-W / 2 + ss * 0.1, -H / 2 + ss * 0.1, W - ss * 0.2, H - ss * 0.2)
          sig.forEach((ch, i) => {
            const col = n2 === 2 ? 1 - Math.floor(i / rowsN) : 0
            const row = n2 === 2 ? i % rowsN : i
            const sx = n2 === 2 ? (col - 0.5) * ss * 0.95 : 0
            text(c, ch, sx, -H / 2 + ss * 0.2 + ss * 0.475 + row * ss * 0.95, { size: ss * 0.86, weight: 700, fam: fm, color: '#FFF4EC' })
          })
          c.restore()
        }
      }
    }
  }),
  motion({
    id: 'txt-swing',
    name: '挂牌摇摆字',
    cat: 'text',
    sec: 6,
    build: 1.8,
    note: '每个字印在一块圆角小方牌上，用细绳挂在一根横杆下面：横杆从中间向两边伸开，字牌一个接一个从杆上「掉」下来、绳子弹两下，然后各自像钟摆一样轻轻摇晃，节奏错开。两种颜色交替。欢迎 / 开张、店铺招牌感、可爱 vlog、儿童 / 宠物、节日问候',
    params: [P.text('text', '文字', '欢迎回来'), FAM('round'), SZ(100), PY(0.42), P.accent('#FF8A3D'), P.color('c2', '配色 2', '#3DB2FF')],
    draw(m) {
      const { c, t, T } = m
      const a1 = m.col('accent', '#FF8A3D')
      const a2 = m.col('c2', '#3DB2FF')
      const fm = famOf(m, 'round')
      const z = zone(m)
      const rows = m
        .s('text')
        .split('\n')
        .map((l) => Array.from(l.replace(/\s/g, '')))
        .filter((l) => l.length)
        .slice(0, 3)
      if (!rows.length) return
      const maxN = Math.max(...rows.map((r) => r.length))
      const tile = Math.min(FS(m) * 1.6, (z.W * 0.9) / (maxN * 1.18))
      const step = tile * 1.18
      const strL = tile * 0.7
      const rowH = tile + strL + tile * 0.55
      const cy = Y(m, 0.42)
      const kr = m.k(0, 0.45, E.out3)
      if (kr <= 0) return
      let g = 0
      rows.forEach((row, ri) => {
        const railY = cy + (ri - (rows.length - 1) / 2) * rowH - (tile + strL) / 2
        const half = ((row.length - 1) / 2) * step + tile * 0.75
        c.save()
        c.shadowColor = HALO
        c.shadowBlur = tile * 0.1
        fillRR(c, z.cx - half * kr, railY - tile * 0.04, half * 2 * kr, Math.max(2, tile * 0.08), tile * 0.04, '#F3F4F6')
        c.restore()
        row.forEach((ch, i) => {
          const gi = g++
          const x = z.cx + (i - (row.length - 1) / 2) * step
          const t0 = 0.3 + gi * 0.09
          const dt = T - t0
          if (dt <= 0) return
          const len = strL * spring(dt, 13, 0.3)
          const ang = Math.sin(t * 2.1 + gi * 0.9) * 0.07 + Math.sin(dt * 7) * 0.28 * Math.exp(-dt * 2.4)
          const col = (gi % 2 ? a2 : a1)
          c.save()
          c.translate(x, railY)
          c.rotate(ang)
          c.strokeStyle = 'rgba(255,255,255,0.9)'
          c.lineWidth = Math.max(1.2, tile * 0.025)
          c.beginPath()
          c.moveTo(-tile * 0.16, len + tile * 0.08)
          c.lineTo(0, 0)
          c.lineTo(tile * 0.16, len + tile * 0.08)
          c.stroke()
          c.fillStyle = '#F3F4F6'
          c.beginPath()
          c.arc(0, 0, tile * 0.06, 0, Math.PI * 2)
          c.fill()
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.4)'
          c.shadowBlur = tile * 0.18
          c.shadowOffsetY = tile * 0.08
          fillRR(c, -tile / 2, len, tile, tile, tile * 0.22, lin(c, 0, len, 0, len + tile, [mixColor(col, '#FFFFFF', 0.18), col, shade(col, -0.12)]))
          c.restore()
          fillRR(c, -tile / 2 + tile * 0.08, len + tile * 0.06, tile * 0.84, tile * 0.3, tile * 0.14, 'rgba(255,255,255,0.18)')
          c.fillStyle = 'rgba(0,0,0,0.25)'
          c.beginPath()
          c.arc(-tile * 0.16, len + tile * 0.11, tile * 0.035, 0, Math.PI * 2)
          c.arc(tile * 0.16, len + tile * 0.11, tile * 0.035, 0, Math.PI * 2)
          c.fill()
          text(c, ch, 0, len + tile * 0.54, { size: tile * 0.62, weight: 900, fam: fm, color: onColor(col) })
          c.restore()
        })
      })
    }
  }),
  motion({
    id: 'txt-drop-bounce',
    name: '掉落弹跳字',
    cat: 'text',
    sec: 5,
    build: 1.8,
    note: '每个字从画面上方按随机顺序掉下来，带真实的重力和弹跳（一次比一次低），每次落地都会被压扁一下再弹回，地面上有跟着高度变大变小的小影子；彩色字 + 白描边（也可单色）。轻松搞笑、可爱、惊喜到来、「叮咚，到啦」、儿童内容',
    params: [P.text('text', '文字', '叮咚！到啦'), P.flag('multi', '彩色字', true), FAM('round'), SZ(115), PY(0.5), P.accent('#FF5C8A')],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#FF5C8A')
      const fm = famOf(m, 'round')
      const z = zone(m)
      const L = lay(c, m.s('text'), { size: FS(m), weight: 900, fam: fm, maxW: z.W * 0.82, lines: 2, lh: 1.4 })
      if (!L.n) return
      const size = L.size
      const PAL = [acc, '#FFC23D', '#3DD6A3', '#4DA3FF', '#B47CFF']
      const multi = m.b('multi', true)
      const H0 = m.h * 0.65
      const gr = (2 * H0) / (0.42 * 0.42)
      const cy = Y(m, 0.5)
      const y0 = cy - ((L.lines.length - 1) * L.lh) / 2
      L.lines.forEach((line, li) => {
        const y = y0 + li * L.lh
        const R = rowXs(c, line, size, 900, fm, z.cx, size * 0.04)
        R.cs.forEach((ch, i) => {
          const gi = L.starts[li] + i
          if (!ch.trim()) return
          const t0 = 0.1 + hash(gi, 2) * 0.6
          if (T < t0) return
          const f = fall(T - t0, H0, gr, 0.42)
          const ha = clamp(1 - f.y / (H0 * 0.6))
          c.fillStyle = `rgba(0,0,0,${0.35 * ha})`
          c.beginPath()
          c.ellipse(R.xs[i], y + size * 0.52, R.ws[i] * 0.42 * (0.4 + 0.6 * ha), size * 0.07, 0, 0, Math.PI * 2)
          c.fill()
          const sq = f.sq * 0.32
          c.save()
          c.translate(R.xs[i], y + size * 0.5 - f.y)
          c.scale(1 + sq * 0.8, 1 - sq)
          text(c, ch, 0, -size * 0.5, { size, weight: 900, fam: fm, color: multi ? PAL[gi % PAL.length] : acc, stroke: '#FFFFFF', sw: size * 0.16, shadow: 'rgba(0,0,0,0.35)', blur: size * 0.15 })
          c.restore()
        })
      })
    }
  }),
  motion({
    id: 'txt-shatter',
    name: '聚字成句 散字退场',
    cat: 'text',
    sec: 5,
    build: 1.3,
    exit: 0.8,
    exitMode: 'self',
    note: '入场时每个字从画面四周随机的位置、带着旋转飞过来，精准地聚合成一句话，聚齐的瞬间迸出一圈小光点；停留时字轻微浮动；退场时整句「炸开」，每个字带着旋转向外飞散、受重力下坠并淡出。转场字幕、揭晓、「一切都会过去」、情绪句',
    params: [P.text('text', '文字', '一切都会好起来'), FAM('sans'), SZ(105), PY(0.45), P.accent('#FFD60A')],
    draw(m) {
      const { c, t, T, X } = m
      const acc = m.col('accent', '#FFD60A')
      const fm = famOf(m, 'sans')
      const z = zone(m)
      const L = lay(c, m.s('text'), { size: FS(m), weight: 900, fam: fm, maxW: z.W * 0.84, lines: 3, lh: 1.3 })
      if (!L.n) return
      const size = L.size
      const cy = Y(m, 0.45)
      const y0 = cy - ((L.lines.length - 1) * L.lh) / 2
      const far = Math.max(m.w, m.h) * 0.6
      L.lines.forEach((line, li) => {
        const y = y0 + li * L.lh
        const R = rowXs(c, line, size, 900, fm, z.cx)
        R.cs.forEach((ch, i) => {
          const gi = L.starts[li] + i
          if (!ch.trim()) return
          const k = m.k(0.05 + hash(gi, 1) * 0.35, 0.8, E.out4)
          if (k <= 0) return
          const a0 = hash(gi, 2) * Math.PI * 2
          const r0 = far * (0.6 + hash(gi, 3) * 0.5)
          let px = R.xs[i] + Math.cos(a0) * r0 * (1 - k)
          let py = y + Math.sin(a0) * r0 * (1 - k) + Math.sin(t * 1.6 + gi) * size * 0.03 * k
          let rot = (hash(gi, 4) - 0.5) * 6 * (1 - k)
          let a = clamp(k * 1.5)
          if (X > 0) {
            const xa = (hash(gi, 6) - 0.5) * Math.PI * 1.4 - Math.PI / 2
            const v = size * (5 + hash(gi, 7) * 6)
            px += Math.cos(xa) * v * X
            py += Math.sin(xa) * v * X + size * 9 * X * X
            rot += (hash(gi, 8) - 0.5) * 5 * X
            a *= 1 - X
          }
          if (a <= 0.01) return
          c.save()
          c.translate(px, py)
          c.rotate(rot)
          c.globalAlpha *= a
          text(c, ch, 0, 0, { size, weight: 900, fam: fm, color: '#FFFFFF', stroke: INK, sw: size * 0.12, shadow: 'rgba(0,0,0,0.4)', blur: size * 0.15 })
          c.restore()
        })
      })
      // 聚齐时的光点
      const ts = 1.15
      const kb = clamp((T - ts) / 0.6)
      if (kb > 0 && kb < 1 && X <= 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        for (let i = 0; i < 28; i++) {
          const a = (i / 28) * Math.PI * 2 + hash(i, 9)
          const r = (L.bw * 0.5 + size * 0.4) * (0.7 + E.out3(kb) * (0.6 + hash(i, 10) * 0.6))
          const px = z.cx + Math.cos(a) * r
          const py = cy + Math.sin(a) * r * 0.45
          c.fillStyle = rgba(i % 3 ? '#FFFFFF' : acc, (1 - kb) * 0.9)
          c.beginPath()
          c.arc(px, py, size * 0.05 * (1 - kb * 0.5), 0, Math.PI * 2)
          c.fill()
        }
        c.restore()
      }
    }
  }),
  motion({
    id: 'txt-marquee',
    name: '交叉跑马灯',
    cat: 'text',
    sec: 6,
    build: 0.8,
    note: '两条宽色带斜着交叉横穿画面（一条强调色、一条深色），上面的大字无限循环地向相反方向滚动，像潮牌海报 / 施工围挡上的跑马灯；也可以切成不带色带的纯文字两行（实心 + 空心描边）。开场、活动宣传、新品上市、「SALE」、节奏感过场',
    params: [
      P.text('text', '文字', 'NEW DROP · 新品上市'),
      P.pick('look', '样式', 'bands', [
        ['bands', '交叉色带'],
        ['plain', '纯文字两行']
      ]),
      P.num('spd', '滚动速度', 100, 20, 400, 5, '%'),
      P.num('tilt', '倾斜角度', 6, 0, 20, 0.5, '°'),
      FAM('impact'),
      SZ(100),
      PY(0.45),
      P.accent('#C6FF3D')
    ],
    draw(m) {
      const { c, t, w, h } = m
      const acc = m.col('accent', '#C6FF3D')
      const fm = famOf(m, 'impact')
      const raw = m.s('text').replace(/\n/g, ' ').trim()
      if (!raw) return
      const bands = m.s('look', 'bands') === 'bands'
      const size = FS(m) * 0.95
      const unit = `${raw}   ·   `
      const uw = Math.max(size, measure(c, unit, { size, weight: 900, fam: fm }))
      const span = Math.hypot(w, h) * 1.1
      const tilt = (clamp(m.n('tilt', 6), -30, 30) * Math.PI) / 180
      const spd = (clamp(m.n('spd', 100), 5, 1000) / 100) * m.u * 14
      const cy = Y(m, 0.45)
      const bandH = size * 1.55
      const rowsDef: Array<{ ang: number; dy: number; dir: number; bg: string; fg: string; outline: boolean }> = bands
        ? [
          { ang: -tilt, dy: 0, dir: 1, bg: INK, fg: '#FFFFFF', outline: false },
          { ang: tilt, dy: 0, dir: -1, bg: acc, fg: onColor(acc), outline: false }
        ]
        : [
          { ang: -tilt, dy: -size * 0.62, dir: 1, bg: '', fg: '#FFFFFF', outline: false },
          { ang: -tilt, dy: size * 0.62, dir: -1, bg: '', fg: acc, outline: true }
        ]
      rowsDef.forEach((r, ri) => {
        const k = m.k(ri * 0.12, 0.6, E.out3)
        if (k <= 0) return
        c.save()
        c.translate(m.w / 2 + (1 - k) * span * 0.6 * (ri ? 1 : -1), cy)
        c.rotate(r.ang)
        c.translate(0, r.dy)
        if (r.bg) {
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.45)'
          c.shadowBlur = size * 0.3
          c.shadowOffsetY = size * 0.1
          c.fillStyle = r.bg
          c.fillRect(-span / 2, -bandH / 2, span, bandH)
          c.restore()
          c.fillStyle = rgba(r.fg, 0.35)
          c.fillRect(-span / 2, -bandH / 2 + size * 0.1, span, Math.max(1, size * 0.03))
          c.fillRect(-span / 2, bandH / 2 - size * 0.13, span, Math.max(1, size * 0.03))
        }
        const off = fract((t * spd * r.dir) / uw) * uw
        setFont(c, size, 900, fm)
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        c.lineJoin = 'round'
        if (!r.bg) {
          c.shadowColor = 'rgba(0,0,0,0.45)'
          c.shadowBlur = size * 0.2
        }
        for (let x = -span / 2 - uw + off; x < span / 2; x += uw) {
          if (r.outline) {
            c.strokeStyle = r.fg
            c.lineWidth = Math.max(1.5, size * 0.045)
            c.strokeText(unit, x, size * 0.04)
          } else {
            if (!r.bg) {
              c.strokeStyle = INK
              c.lineWidth = size * 0.1
              c.strokeText(unit, x, size * 0.04)
            }
            c.fillStyle = r.fg
            c.fillText(unit, x, size * 0.04)
          }
        }
        c.restore()
      })
    }
  }),
  motion({
    id: 'txt-path-flow',
    name: '曲线流动字',
    cat: 'text',
    sec: 6,
    build: 1.0,
    note: '一串文字沿着一条起伏的波浪曲线从左到右源源不断地流过画面，每个字都顺着曲线的切线方向转动，曲线本身也在缓慢起伏，像一条文字丝带在飘；曲线从左边「画」出来，下面跟着一条淡淡的强调色虚线轨迹。音乐 / 歌词、旅行路线、氛围感过场、「慢下来，感受生活」',
    params: [P.text('text', '文字', '慢下来 感受生活的温度'), P.num('amp', '起伏幅度', 9, 0, 25, 0.5), P.num('spd', '流动速度', 100, 10, 400, 5, '%'), FAM('serif'), SZ(80), PY(0.48), P.accent('#FFD9A0')],
    draw(m) {
      const { c, t, w } = m
      const acc = m.col('accent', '#FFD9A0')
      const fm = famOf(m, 'serif')
      const raw = m.s('text').replace(/\n/g, ' ').trim()
      if (!raw) return
      const size = FS(m)
      const cy = Y(m, 0.48)
      const A = m.u * clamp(m.n('amp', 9), 0, 40)
      const lam = Math.max(w * 0.55, m.u * 40)
      const N = 160
      const xs0 = -w * 0.08
      const xs1 = w * 1.08
      const pts: Array<[number, number]> = []
      const cum: number[] = [0]
      for (let i = 0; i <= N; i++) {
        const x = lerp(xs0, xs1, i / N)
        pts.push([x, cy + Math.sin((x / lam) * Math.PI * 2 + t * 0.9) * A + Math.sin((x / lam) * Math.PI * 5 - t * 0.6) * A * 0.18])
        if (i) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
      }
      const total = cum[N]
      const kr = m.k(0, 1.0, E.io2)
      const revealX = lerp(xs0, xs1, kr)
      // 轨迹虚线
      c.save()
      c.strokeStyle = rgba(acc, 0.45)
      c.lineWidth = Math.max(1, size * 0.03)
      c.setLineDash([size * 0.12, size * 0.2])
      c.beginPath()
      pts.forEach(([x, y], i) => {
        if (x > revealX) return
        const yy = y + size * 0.72
        if (i) c.lineTo(x, yy)
        else c.moveTo(x, yy)
      })
      c.stroke()
      c.restore()
      const list = Array.from(`${raw}  ·  `)
      setFont(c, size, 700, fm)
      const ws = list.map((ch) => c.measureText(ch).width)
      const U = ws.reduce((a, b) => a + b, 0)
      const spd = (clamp(m.n('spd', 100), 5, 1000) / 100) * m.u * 10
      const off = fract((t * spd) / U) * U
      let j = 0
      for (let s0 = -U + off; s0 < total; s0 += U) {
        let sAcc = s0
        list.forEach((ch, i) => {
          const sc = sAcc + ws[i] / 2
          sAcc += ws[i]
          if (sc < 0 || sc > total || !ch.trim()) return
          while (j < N - 1 && cum[j + 1] < sc) j++
          while (j > 0 && cum[j] > sc) j--
          const q = (sc - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j])
          const px = lerp(pts[j][0], pts[j + 1][0], q)
          if (px > revealX) return
          const py = lerp(pts[j][1], pts[j + 1][1], q)
          const ang = Math.atan2(pts[j + 1][1] - pts[j][1], pts[j + 1][0] - pts[j][0])
          const edge = clamp((revealX - px) / (size * 2))
          c.save()
          c.translate(px, py)
          c.rotate(ang)
          text(c, ch, 0, 0, { size, weight: 700, fam: fm, color: i % 7 === 0 ? acc : '#FFFFFF', stroke: 'rgba(0,0,0,0.55)', sw: size * 0.14, a: edge })
          c.restore()
        })
      }
    }
  }),
  motion({
    id: 'txt-chalk',
    name: '粉笔板书',
    cat: 'text',
    sec: 6,
    build: 2.4,
    note: '像在黑板上用粉笔写字：每个字从左到右被「写」出来，书写的最前端有一小截粉笔头在动，字面是带颗粒和缺损的粉笔质感（不是平滑的白字），写过的字底下偶尔飘落一点粉笔灰；可选垫一块带木框的墨绿黑板。课堂、知识讲解、公式 / 定义、校园、复古手写感',
    params: [P.text('text', '文字', '温故而知新\n可以为师矣'), P.flag('board', '黑板底', true), P.num('cps', '书写速度', 6, 2, 20, 0.5, '字/秒'), FAM('kai'), SZ(95), PY(0.45), P.accent('#FFF3B0')],
    draw(m) {
      const { c, t, T } = m
      const chalk = m.col('accent', '#FFF3B0')
      const fm = famOf(m, 'kai')
      const z = zone(m)
      const L = lay(c, m.s('text'), { size: FS(m), weight: 700, fam: fm, maxW: z.W * 0.78, lines: 4, lh: 1.35 })
      if (!L.n) return
      const size = L.size
      const cy = Y(m, 0.45)
      const y0 = cy - ((L.lines.length - 1) * L.lh) / 2
      const kb = m.k(0, 0.45, E.out3)
      if (m.b('board', true)) {
        const BW = Math.min(z.W, L.bw + size * 2.4)
        const BH = L.lines.length * L.lh + size * 1.6
        c.save()
        c.translate(z.cx, cy)
        c.scale(lerp(0.92, 1, kb), lerp(0.92, 1, kb))
        c.globalAlpha *= kb
        c.shadowColor = 'rgba(0,0,0,0.5)'
        c.shadowBlur = size * 0.5
        c.shadowOffsetY = size * 0.15
        fillRR(c, -BW / 2 - size * 0.28, -BH / 2 - size * 0.28, BW + size * 0.56, BH + size * 0.56, size * 0.16, lin(c, 0, -BH / 2, 0, BH / 2, ['#8A5A33', '#6B4226']))
        c.restore()
        c.save()
        c.translate(z.cx, cy)
        c.scale(lerp(0.92, 1, kb), lerp(0.92, 1, kb))
        c.globalAlpha *= kb
        fillRR(c, -BW / 2, -BH / 2, BW, BH, size * 0.06, radial(c, 0, 0, 0, BW * 0.6, ['#2F4A3E', '#1E3329']))
        c.fillStyle = 'rgba(255,255,255,0.05)'
        for (let i = 0; i < 6; i++) {
          const ex = (hash(i, 31) - 0.5) * BW * 0.8
          const ey = (hash(i, 32) - 0.5) * BH * 0.6
          c.beginPath()
          c.ellipse(ex, ey, BW * (0.1 + hash(i, 33) * 0.12), BH * 0.08, -0.2, 0, Math.PI * 2)
          c.fill()
        }
        c.restore()
      } else {
        scrim(c, z.cx, cy, L.bw + size * 2.4, L.lines.length * L.lh + size * 1.6, kb)
      }
      // 粉笔颗粒纹理（离屏画一次）
      const pat = chalkPattern(c, chalk)
      const cps = clamp(m.n('cps', 6), 0.5, 60)
      const t0 = 0.45
      const pos = (T - t0) * cps
      const front = { on: false, x: 0, y: 0 }
      L.lines.forEach((line, li) => {
        const y = y0 + li * L.lh
        const R = rowXs(c, line, size, 700, fm, z.cx)
        R.cs.forEach((ch, i) => {
          const gi = L.starts[li] + i
          const k = clamp(pos - gi)
          if (k <= 0) return
          const x0 = R.xs[i] - R.ws[i] / 2
          c.save()
          c.beginPath()
          c.rect(x0 - size * 0.1, y - size * 0.75, R.ws[i] * k + size * 0.1, size * 1.5)
          c.clip()
          setFont(c, size, 700, fm)
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          if (!m.b('board', true)) {
            c.shadowColor = 'rgba(0,0,0,0.6)'
            c.shadowBlur = size * 0.2
            c.fillStyle = 'rgba(0,0,0,0.35)'
            c.fillText(ch, R.xs[i], y)
            c.shadowColor = 'rgba(0,0,0,0)'
          }
          c.fillStyle = pat ?? chalk
          c.fillText(ch, R.xs[i], y)
          c.restore()
          if (k < 1 && ch.trim()) {
            front.on = true
            front.x = x0 + R.ws[i] * k
            front.y = y + Math.sin(k * Math.PI * 3) * size * 0.25
          }
          // 粉笔灰
          const dt = T - (t0 + (gi + 1) / cps)
          if (dt > 0 && dt < 1.2 && hash(gi, 51) > 0.45) {
            for (let d = 0; d < 3; d++) {
              const q = dt / 1.2
              c.fillStyle = rgba(chalk, 0.6 * (1 - q))
              c.fillRect(R.xs[i] + (hash(gi * 3 + d, 52) - 0.5) * R.ws[i], y + size * 0.5 + q * size * (0.6 + hash(gi + d, 53)), Math.max(1, size * 0.03), Math.max(1, size * 0.03))
            }
          }
        })
      })
      if (front.on) {
        c.save()
        c.translate(front.x + size * 0.12, front.y + size * 0.12)
        c.rotate(-0.7 + Math.sin(t * 9) * 0.05)
        c.shadowColor = 'rgba(0,0,0,0.4)'
        c.shadowBlur = size * 0.1
        fillRR(c, -size * 0.07, 0, size * 0.14, size * 0.55, size * 0.05, '#F5F5F0')
        c.restore()
      }
    }
  })
  // B-NEXT
]

/** 粉笔颗粒：一块 192px 的平铺小图（离屏画一次，按颜色缓存） */
let chalkTile: { key: string; ctx: C; pat: CanvasPattern } | null = null
function chalkPattern(c: C, col: string): CanvasPattern | null {
  if (chalkTile && chalkTile.key === col && chalkTile.ctx === c) return chalkTile.pat
  if (typeof document === 'undefined') return null
  const N = 192
  const cv = document.createElement('canvas')
  cv.width = N
  cv.height = N
  const g = cv.getContext('2d')
  if (!g) return null
  g.fillStyle = col
  g.globalAlpha = 0.94
  g.fillRect(0, 0, N, N)
  g.globalAlpha = 1
  // 只在离屏小图上挖颗粒，主画布不用 destination 合成
  g.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 150; i++) {
    g.fillStyle = `rgba(0,0,0,${0.35 + hash(i, 41) * 0.65})`
    const r = 0.6 + hash(i, 42) * 1.6
    g.fillRect(hash(i, 43) * N, hash(i, 44) * N, r * (1 + hash(i, 45) * 2.5), r)
  }
  const pat = c.createPattern(cv, 'repeat')
  if (!pat) return null
  chalkTile = { key: col, ctx: c, pat }
  return pat
}

/** LED 点阵：把文字栅格化成 rows 行的 0/1 点阵（按文字缓存，只算一次） */
const ledCache = new Map<string, { cols: number; bits: Uint8Array }>()
function ledBits(s: string, fm: Fam, rows: number): { cols: number; bits: Uint8Array } | null {
  const key = `${fm}|${rows}|${s}`
  const hit = ledCache.get(key)
  if (hit) return hit
  if (typeof document === 'undefined') return null
  const cv = document.createElement('canvas')
  const g = cv.getContext('2d')
  if (!g) return null
  const fs = rows * 0.92
  setFont(g, fs, 700, fm)
  const W = Math.max(1, Math.ceil(g.measureText(s).width) + 2)
  cv.width = W
  cv.height = rows
  setFont(g, fs, 700, fm)
  g.fillStyle = '#FFFFFF'
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  g.fillText(s, 1, rows / 2 + rows * 0.04)
  const d = g.getImageData(0, 0, W, rows).data
  const bits = new Uint8Array(W * rows)
  for (let i = 0; i < W * rows; i++) bits[i] = d[i * 4 + 3] > 110 ? 1 : 0
  if (ledCache.size > 40) {
    const first = ledCache.keys().next().value
    if (first !== undefined) ledCache.delete(first)
  }
  const out = { cols: W, bits }
  ledCache.set(key, out)
  return out
}

const TEXT_C: MotionAssetDef[] = [
  motion({
    id: 'txt-handwrite',
    name: '手写签字',
    cat: 'text',
    sec: 5,
    build: 2.4,
    note: '一支看不见的笔把整行手写体从左到右「写」出来，笔尖是一颗带微光的墨点、后面跟着一点刚写下的亮色余晖；写完后在字下面一笔甩出一道花式的弧形下划线。英文花体最有味道，也可换手写中文 / 楷体。签名、片尾致谢、「Thank you」、婚礼 / 纪念日、手帐 vlog',
    params: [
      P.text('text', '文字', 'Have a nice day'),
      P.pick('fam', '字体', 'script', [
        ['script', '英文花体'],
        ['hand', '手写体'],
        ['kai', '楷体']
      ]),
      P.flag('swash', '花式下划线', true),
      SZ(120),
      PY(0.45),
      P.accent('#FFE3A3')
    ],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#FFE3A3')
      const fv = m.s('fam', 'script')
      const fm: Fam = fv === 'hand' || fv === 'kai' ? fv : 'script'
      const z = zone(m)
      const L = lay(c, m.s('text'), { size: FS(m) * (fm === 'script' ? 1.1 : 1), weight: fm === 'script' ? 400 : 700, fam: fm, maxW: z.W * 0.84, lines: 3, lh: 1.25 })
      if (!L.n) return
      const size = L.size
      const wt = fm === 'script' ? 400 : 700
      const cy = Y(m, 0.45)
      const y0 = cy - ((L.lines.length - 1) * L.lh) / 2
      const tot = L.widths.reduce((a, b) => a + b, 0)
      const kw = m.k(0.2, Math.max(1.2, tot / (size * 6)), E.io2)
      let left = kw * tot
      const pen = { on: false, x: 0, y: 0 }
      L.lines.forEach((line, li) => {
        const y = y0 + li * L.lh
        const lw = L.widths[li]
        const x0 = z.cx - lw / 2
        const seg0 = clamp(left, 0, lw)
        left -= lw
        if (seg0 <= 0) return
        c.save()
        c.beginPath()
        c.rect(x0 - size * 0.4, y - size, seg0 + size * 0.4, size * 2)
        c.clip()
        text(c, line, z.cx, y, { size, weight: wt, fam: fm, color: '#FFFFFF', shadow: 'rgba(0,0,0,0.6)', blur: size * 0.18 })
        if (seg0 < lw) {
          c.fillStyle = lin(c, x0 + seg0 - size * 1.2, 0, x0 + seg0, 0, [rgba(acc, 0), rgba(acc, 0.85)])
          c.beginPath()
          c.rect(x0 + seg0 - size * 1.2, y - size, size * 1.2, size * 2)
          c.clip()
          text(c, line, z.cx, y, { size, weight: wt, fam: fm, color: acc })
        }
        c.restore()
        if (seg0 < lw) {
          pen.on = true
          pen.x = x0 + seg0
          pen.y = y + Math.sin(T * 26) * size * 0.18
        }
      })
      if (pen.on) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = radial(c, pen.x, pen.y, 0, size * 0.35, [rgba(acc, 0.9), rgba(acc, 0)])
        c.fillRect(pen.x - size * 0.35, pen.y - size * 0.35, size * 0.7, size * 0.7)
        c.restore()
        c.fillStyle = '#FFFFFF'
        c.beginPath()
        c.arc(pen.x, pen.y, Math.max(2, size * 0.05), 0, Math.PI * 2)
        c.fill()
      }
      if (m.b('swash', true)) {
        const t1 = 0.2 + Math.max(1.2, tot / (size * 6))
        const ks = m.k(t1, 0.6, E.io2)
        if (ks > 0) {
          const ll = L.lines.length - 1
          const lw = L.widths[ll]
          const by = y0 + ll * L.lh + size * 0.62
          const xa = z.cx - lw * 0.5
          const xb = z.cx + lw * 0.55
          const pts: Array<[number, number]> = []
          for (let i = 0; i <= 40; i++) {
            const q = i / 40
            pts.push([lerp(xa, xb, q), by + Math.sin(q * Math.PI) * size * 0.16 - q * q * size * 0.3 + Math.sin(q * Math.PI * 2) * size * 0.05])
          }
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.5)'
          c.shadowBlur = size * 0.12
          polyline(c, pts, ks, '#FFFFFF', Math.max(2, size * 0.045), true)
          c.restore()
        }
      }
    }
  }),
  motion({
    id: 'txt-led',
    name: 'LED 点阵屏',
    cat: 'text',
    sec: 6,
    build: 0.8,
    note: '一块黑色 LED 点阵显示屏：文字被真正栅格化成一颗颗圆点灯珠，亮着的灯珠带一圈光晕，没亮的灯珠是暗暗的小点；文字可以像店门口招牌那样从右往左滚动，也可以静止居中。红 / 黄 / 绿 / 蓝随便换。店铺招牌、公告、车站 / 公交报站感、复古电子、「欢迎光临」',
    params: [
      P.text('text', '文字', '欢迎光临 今日全场八折'),
      P.pick('mode', '显示方式', 'scroll', [
        ['scroll', '滚动'],
        ['static', '静止居中']
      ]),
      P.num('spd', '滚动速度', 22, 4, 80, 1, '列/秒'),
      P.pick('fam', '字体', 'sans', [
        ['sans', '黑体'],
        ['mono', '等宽'],
        ['impact', '粗冲击']
      ]),
      SZ(100),
      PY(0.45),
      P.accent('#FF4433')
    ],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#FF4433')
      const fv = m.s('fam', 'sans')
      const fm: Fam = fv === 'mono' || fv === 'impact' ? fv : 'sans'
      const z = zone(m)
      const raw = m.s('text').replace(/\n/g, ' ').trim()
      if (!raw) return
      const rows = 20
      const bits = ledBits(raw, fm, rows)
      if (!bits) return
      const p = (FS(m) * 1.45) / rows
      const colsVis = Math.max(8, Math.floor((z.W * 0.92) / p))
      const scroll = m.s('mode', 'scroll') === 'scroll' || bits.cols > colsVis
      const PW = colsVis * p
      const PH = rows * p
      const cy = Y(m, 0.45)
      const x0 = z.cx - PW / 2
      const y0 = cy - PH / 2
      const kp = m.k(0, 0.4, E.out3)
      if (kp <= 0) return
      c.save()
      c.translate(z.cx, cy)
      c.scale(1, kp)
      c.translate(-z.cx, -cy)
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.55)'
      c.shadowBlur = p * 4
      c.shadowOffsetY = p
      fillRR(c, x0 - p * 1.6, y0 - p * 1.6, PW + p * 3.2, PH + p * 3.2, p * 1.2, '#0A0B0F')
      c.restore()
      strokeRR(c, x0 - p * 1.6, y0 - p * 1.6, PW + p * 3.2, PH + p * 3.2, p * 1.2, '#2C3039', Math.max(1.5, p * 0.35))
      const kOn = m.k(0.35, 0.45, E.lin)
      const shift = scroll ? Math.floor(t * clamp(m.n('spd', 22), 1, 200)) % (bits.cols + colsVis) : 0
      const base = scroll ? shift - colsVis : -Math.floor((colsVis - bits.cols) / 2)
      const r0 = p * 0.36
      c.beginPath()
      const on: Array<[number, number]> = []
      for (let r = 0; r < rows; r++) {
        const yy = y0 + (r + 0.5) * p
        for (let ci = 0; ci < colsVis; ci++) {
          const xx = x0 + (ci + 0.5) * p
          const sc = ci + base
          const lit = ci < colsVis * kOn && sc >= 0 && sc < bits.cols && bits.bits[r * bits.cols + sc] === 1
          if (lit) on.push([xx, yy])
          else {
            c.moveTo(xx + r0 * 0.8, yy)
            c.arc(xx, yy, r0 * 0.8, 0, Math.PI * 2)
          }
        }
      }
      c.fillStyle = 'rgba(255,255,255,0.07)'
      c.fill()
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.beginPath()
      for (const [xx, yy] of on) {
        c.moveTo(xx + r0 * 2, yy)
        c.arc(xx, yy, r0 * 2, 0, Math.PI * 2)
      }
      c.fillStyle = rgba(acc, 0.16)
      c.fill()
      c.restore()
      c.beginPath()
      for (const [xx, yy] of on) {
        c.moveTo(xx + r0, yy)
        c.arc(xx, yy, r0, 0, Math.PI * 2)
      }
      c.fillStyle = mixColor(acc, '#FFFFFF', 0.25)
      c.fill()
      // 玻璃反光
      c.fillStyle = lin(c, 0, y0 - p, 0, y0 + PH * 0.5, ['rgba(255,255,255,0.08)', 'rgba(255,255,255,0)'])
      c.fillRect(x0 - p, y0 - p, PW + p * 2, PH * 0.5)
      c.restore()
    }
  }),
  motion({
    id: 'txt-flip-wave',
    name: '3D 翻转波',
    cat: 'text',
    sec: 6,
    build: 1.4,
    note: '每个字绕竖轴做 3D 翻转：入场时从侧面（看不见的薄片）依次转正，转动时字面的明暗随角度变化；之后每隔几秒一道翻转波从左到右扫过整行，每个字转一整圈，翻到背面时露出强调色。产品名、口号、章节标题、整点报时感、潮流排版',
    params: [P.text('text', '文字', '灵感从不迟到'), P.num('per', '翻转间隔', 3.5, 1.5, 10, 0.5, '秒'), FAM('sans'), SZ(115), PY(0.45), P.accent('#5B8CFF')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#5B8CFF')
      const fm = famOf(m, 'sans')
      const z = zone(m)
      const L = lay(c, m.s('text'), { size: FS(m), weight: 900, fam: fm, maxW: z.W * 0.84, lines: 3, lh: 1.3 })
      if (!L.n) return
      const size = L.size
      const per = clamp(m.n('per', 3.5), 0.8, 30)
      const cy = Y(m, 0.45)
      const y0 = cy - ((L.lines.length - 1) * L.lh) / 2
      L.lines.forEach((line, li) => {
        chars(c, line, z.cx, y0 + li * L.lh, { size, weight: 900, fam: fm, ls: size * 0.04, color: '#FFFFFF', stroke: INK, sw: size * 0.12, shadow: 'rgba(0,0,0,0.4)', blur: size * 0.2 }, (i) => {
          const g = L.starts[li] + i
          const k = m.k(0.1 + g * 0.07, 0.6, E.out3)
          if (k <= 0) return null
          let th = (1 - k) * (Math.PI / 2)
          const tw = t - 1.6 - g * 0.06
          if (tw > 0) th += Math.PI * 2 * E.io3(clamp(fract(tw / per) * (per / 0.9)))
          const cs = Math.cos(th)
          const back = cs < 0
          const lum = Math.abs(cs)
          return {
            sx: Math.max(0.02, lum),
            sy: 1 - (1 - lum) * 0.08,
            dy: Math.sin(th) * size * 0.02,
            color: back ? mixColor(acc, '#FFFFFF', lum * 0.2) : mixColor('#9AA3B5', '#FFFFFF', lum),
            a: clamp(k * 3)
          }
        })
      })
    }
  }),
  motion({
    id: 'txt-rpg-dialog',
    name: '游戏对话框',
    cat: 'text',
    sec: 6,
    build: 2.6,
    note: '像素 RPG 游戏里的对话框：深蓝底 + 白色双层描边的方框从中间横向展开，左上角挂一块强调色名字牌，台词一个字一个字地「哔哔哔」打出来；说完后右下角一个白色小三角上下跳动，提示「按键继续」。剧情旁白、角色台词、游戏实况、搞笑内心戏、「勇者，你终于来了」',
    params: [P.text('text', '台词', '勇者，你终于来了。\n村子外面的森林里，好像藏着什么东西……'), P.text('name', '名字', '村长'), P.num('cps', '打字速度', 16, 4, 50, 1, '字/秒'), P.pick('fam', '字体', 'sans', [
      ['sans', '黑体'],
      ['mono', '等宽'],
      ['round', '圆体']
    ]), SZ(100), PY(0.72), P.accent('#FFC83D')],
    draw(m) {
      const { c, t, T } = m
      const acc = m.col('accent', '#FFC83D')
      const fv = m.s('fam', 'sans')
      const fm: Fam = fv === 'mono' || fv === 'round' ? fv : 'sans'
      const z = zone(m)
      const BW = m.P ? z.W : Math.min(z.W, m.w * 0.76)
      const size0 = m.u * (m.P ? 4.4 : 3.9) * clamp(m.n('sz', 100) / 100, 0.3, 3)
      const pad = size0 * 1.1
      const L = lay(c, m.s('text'), { size: size0, weight: 700, fam: fm, maxW: BW - pad * 2, lines: 3, lh: 1.55 })
      const size = L.size
      const BH = 3 * L.lh + pad * 1.3
      const cy = clamp(Y(m, 0.72), m.h * 0.06 + BH / 2 + size0 * 1.4, m.h * 0.94 - BH / 2)
      const bx = z.cx - BW / 2
      const by = cy - BH / 2
      const k0 = m.k(0, 0.32, E.out3)
      if (k0 <= 0) return
      c.save()
      c.translate(z.cx, cy)
      c.scale(k0, lerp(0.15, 1, k0))
      c.translate(-z.cx, -cy)
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = size0 * 0.8
      c.shadowOffsetY = size0 * 0.25
      fillRR(c, bx, by, BW, BH, size0 * 0.3, 'rgba(12,18,64,0.94)')
      c.restore()
      c.fillStyle = lin(c, 0, by, 0, by + BH, ['rgba(255,255,255,0.08)', 'rgba(255,255,255,0)'])
      c.fillRect(bx, by, BW, BH * 0.5)
      strokeRR(c, bx, by, BW, BH, size0 * 0.3, '#FFFFFF', Math.max(2.5, size0 * 0.16))
      strokeRR(c, bx + size0 * 0.32, by + size0 * 0.32, BW - size0 * 0.64, BH - size0 * 0.64, size0 * 0.15, 'rgba(255,255,255,0.4)', Math.max(1, size0 * 0.06))
      c.restore()
      const name = m.s('name')
      const kn = m.k(0.25, 0.3, E.outBack)
      if (name && kn > 0) {
        const ns = size0 * 1.0
        const nw = measure(c, name, { size: ns, weight: 900, fam: fm }) + ns * 1.4
        const nh = ns * 1.6
        c.save()
        c.translate(bx + pad + nw / 2, by)
        c.scale(kn, kn)
        fillRR(c, -nw / 2, -nh / 2, nw, nh, ns * 0.2, acc)
        strokeRR(c, -nw / 2, -nh / 2, nw, nh, ns * 0.2, '#FFFFFF', Math.max(2, ns * 0.12))
        text(c, name, 0, ns * 0.04, { size: ns, weight: 900, fam: fm, color: onColor(acc) })
        c.restore()
      }
      if (!L.n) return
      const cps = clamp(m.n('cps', 16), 1, 120)
      const count = Math.floor(Math.max(0, T - 0.45) * cps)
      L.lines.forEach((line, li) => {
        const vis = clamp(count - L.starts[li], 0, Array.from(line).length)
        if (vis <= 0) return
        text(c, Array.from(line).slice(0, vis).join(''), bx + pad, by + pad * 0.65 + L.lh * (li + 0.5) + (name ? size0 * 0.2 : 0), { size, weight: 700, fam: fm, color: '#FFFFFF', align: 'left' })
      })
      if (count >= L.n) {
        const ty = by + BH - pad * 0.7 + Math.abs(Math.sin(t * 5)) * size0 * -0.3
        const tx = bx + BW - pad
        c.fillStyle = '#FFFFFF'
        c.beginPath()
        c.moveTo(tx - size0 * 0.42, ty - size0 * 0.3)
        c.lineTo(tx + size0 * 0.42, ty - size0 * 0.3)
        c.lineTo(tx, ty + size0 * 0.3)
        c.closePath()
        c.fill()
      }
    }
  }),
  motion({
    id: 'txt-ransom',
    name: '剪报拼贴字',
    cat: 'text',
    sec: 5,
    build: 1.4,
    note: '每个字像从不同报纸杂志上剪下来的：各自不同的纸色（白报纸 / 黄 / 黑 / 红 / 牛皮纸）、不同字体、不同大小，纸片边缘是剪刀剪出的不规则形状，歪歪扭扭地按随机顺序「啪啪」贴上来，带纸片投影。悬疑 / 恶搞、拼贴风 vlog、潮流海报、「神秘来信」、手作感',
    params: [P.text('text', '文字', '秘密基地见'), P.num('seed', '随机种子', 3, 1, 99, 1), SZ(110), PY(0.45)],
    draw(m) {
      const { c, t } = m
      const z = zone(m)
      const seed = Math.round(m.n('seed', 3))
      const PAPERS: Array<[string, string]> = [
        ['#F5F1E6', '#14161C'],
        ['#FFE14D', '#14161C'],
        ['#16181D', '#FFFFFF'],
        ['#E5383B', '#FFFFFF'],
        ['#C9A27A', '#2B1D10'],
        ['#FFFFFF', '#E5383B'],
        ['#9AD1FF', '#14161C']
      ]
      const FS7: Fam[] = ['serif', 'sans', 'impact', 'kai', 'round', 'cond', 'serif']
      const rows = m
        .s('text')
        .split('\n')
        .map((l) => Array.from(l.trim()))
        .filter((l) => l.length)
        .slice(0, 3)
      if (!rows.length) return
      let size = FS(m)
      const measureRow = (row: string[], g0: number, sz: number): { ws: number[]; w: number } => {
        const ws = row.map((ch, i) => {
          if (!ch.trim()) return sz * 0.35
          const gi = g0 + i
          const fs = sz * (0.9 + hash(gi, seed + 1) * 0.28)
          return measure(c, ch, { size: fs, weight: 900, fam: FS7[Math.floor(hash(gi, seed + 2) * FS7.length)] }) + fs * 0.42
        })
        return { ws, w: ws.reduce((a, b) => a + b, 0) + sz * 0.08 * (row.length - 1) }
      }
      let starts = 0
      const maxW = Math.max(
        ...rows.map((r) => {
          const w = measureRow(r, starts, size).w
          starts += r.length
          return w
        })
      )
      if (maxW > z.W * 0.92) size *= (z.W * 0.92) / maxW
      const lh = size * 1.55
      const cy = Y(m, 0.45)
      let g0 = 0
      rows.forEach((row, ri) => {
        const { ws, w } = measureRow(row, g0, size)
        let x = z.cx - w / 2
        const y = cy + (ri - (rows.length - 1) / 2) * lh
        row.forEach((ch, i) => {
          const gi = g0 + i
          const cw = ws[i]
          const px = x + cw / 2
          x += cw + size * 0.08
          if (!ch.trim()) return
          const k = m.k(0.1 + hash(gi, seed + 9) * 0.8, 0.22, E.out3)
          if (k <= 0) return
          const fs = size * (0.9 + hash(gi, seed + 1) * 0.28)
          const fam = FS7[Math.floor(hash(gi, seed + 2) * FS7.length)]
          const [bg, fg] = PAPERS[Math.floor(hash(gi, seed + 3) * PAPERS.length)]
          const rot = (hash(gi, seed + 4) - 0.5) * 0.3 + Math.sin(t * 1.3 + gi) * 0.01
          const hw = cw / 2
          const hh = fs * (0.68 + hash(gi, seed + 5) * 0.12)
          const j = (q: number): number => (hash(gi * 9 + q, seed + 6) - 0.5) * fs * 0.16
          c.save()
          c.translate(px, y + (hash(gi, seed + 7) - 0.5) * size * 0.16)
          c.rotate(rot)
          const sc = lerp(1.45, 1, k)
          c.scale(sc, sc)
          c.globalAlpha *= clamp(k * 2)
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.45)'
          c.shadowBlur = fs * 0.18 * k
          c.shadowOffsetX = fs * 0.05
          c.shadowOffsetY = fs * 0.08 * k
          c.beginPath()
          c.moveTo(-hw + j(1), -hh + j(2))
          c.lineTo(j(3), -hh + j(4) * 0.5)
          c.lineTo(hw + j(5), -hh + j(6))
          c.lineTo(hw + j(7) * 0.5, j(8))
          c.lineTo(hw + j(9), hh + j(10))
          c.lineTo(j(11), hh + j(12) * 0.5)
          c.lineTo(-hw + j(13), hh + j(14))
          c.lineTo(-hw + j(15) * 0.5, j(16))
          c.closePath()
          c.fillStyle = bg
          c.fill()
          c.restore()
          text(c, ch, 0, fs * 0.03, { size: fs, weight: 900, fam, color: fg, italic: hash(gi, seed + 8) > 0.75 })
          c.restore()
        })
        g0 += row.length
      })
    }
  }),
  motion({
    id: 'txt-jelly',
    name: '果冻弹弹字',
    cat: 'text',
    sec: 5,
    build: 1.4,
    note: '每个字像果冻一样有弹性：入场时被横向拉长、压扁着弹进来，然后在原地「duang duang」地抖动回正（保持体积，横向拉宽时纵向变矮）；之后每隔一会儿一道果冻波从左到右传过去，每个字被压一下再弹起。底边始终贴着基线。可爱、搞笑、美食、萌宠、「Q 弹」',
    params: [P.text('text', '文字', 'Q弹好吃到跺脚'), FAM('round'), SZ(115), PY(0.45), P.accent('#FF7AB6')],
    draw(m) {
      const { c, t, T } = m
      const acc = m.col('accent', '#FF7AB6')
      const fm = famOf(m, 'round')
      const z = zone(m)
      const L = lay(c, m.s('text'), { size: FS(m), weight: 900, fam: fm, maxW: z.W * 0.82, lines: 3, lh: 1.35 })
      if (!L.n) return
      const size = L.size
      const cy = Y(m, 0.45)
      const y0 = cy - ((L.lines.length - 1) * L.lh) / 2
      L.lines.forEach((line, li) => {
        chars(c, line, z.cx, y0 + li * L.lh, { size, weight: 900, fam: fm, ls: size * 0.09, color: acc, stroke: '#FFFFFF', sw: size * 0.17, shadow: 'rgba(0,0,0,0.4)', blur: size * 0.18 }, (i) => {
          const g = L.starts[li] + i
          const dt = T - (0.1 + g * 0.06)
          if (dt <= 0) return null
          const sp = spring(dt, 15, 0.2)
          let sx = lerp(2.3, 1, sp)
          let sy = 1 / Math.sqrt(Math.max(0.3, sx))
          const w = t - 1.6 - g * 0.07
          if (w > 0) {
            const ph = fract(w / 2.8)
            const jp = ph < 0.6 ? Math.sin((ph / 0.6) * Math.PI * 3) * Math.exp(-ph * 6) : 0
            sy *= 1 - jp * 0.28
            sx *= 1 + jp * 0.22
          }
          return { sx, sy, dy: (1 - sy) * size * 0.42 + (1 - clamp(dt * 6)) * size * 0.2, a: clamp(dt * 8) }
        })
      })
    }
  }),
  motion({
    id: 'txt-warp',
    name: '穿越推进字',
    cat: 'text',
    sec: 5,
    build: 2.0,
    note: '星际穿越式的推进：词（空格分开）一个接一个从画面深处的一个小点高速冲到眼前停住，下一个词来时前一个继续冲过镜头、放大淡出；背景有一圈从中心向外飞散的光速线，最后一个词停在画面中央。开场倒数、口号逐词推进、科幻 / 游戏、「准备好了吗」',
    params: [P.text('text', '文字（空格分词）', '准备 好了 **出发**'), P.num('beat', '每个词停留', 0.6, 0.25, 2, 0.05, '秒'), P.flag('streak', '光速线', true), FAM('impact'), SZ(110), PY(0.45), P.accent('#7DD3FC')],
    draw(m) {
      const { c, t, T } = m
      const acc = m.col('accent', '#7DD3FC')
      const fm = famOf(m, 'impact')
      const z = zone(m)
      const list = toks(m.s('text'))
      if (!list.length) return
      const cy = Y(m, 0.45)
      const beat = clamp(m.n('beat', 0.6), 0.1, 5)
      if (m.b('streak', true)) {
        const ks = m.k(0, 0.5)
        const R = Math.hypot(m.w, m.h) * 0.6
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.lineCap = 'round'
        for (let j = 0; j < 40; j++) {
          const a = hash(j, 61) * Math.PI * 2
          const ph = fract(t * (0.5 + hash(j, 62) * 0.5) + hash(j, 63))
          const r0 = R * ph * ph
          const r1 = r0 + R * 0.04 + R * 0.18 * ph
          c.strokeStyle = rgba(j % 4 ? '#FFFFFF' : acc, 0.5 * ph * ks)
          c.lineWidth = Math.max(1, m.u * 0.25 * (0.5 + ph))
          c.beginPath()
          c.moveTo(z.cx + Math.cos(a) * r0, cy + Math.sin(a) * r0)
          c.lineTo(z.cx + Math.cos(a) * r1, cy + Math.sin(a) * r1)
          c.stroke()
        }
        c.restore()
      }
      const items: Array<{ i: number; zz: number }> = []
      list.forEach((_, i) => {
        const tau = T - (0.1 + i * beat)
        if (tau < 0) return
        let zz = lerp(9, 1, E.out3(clamp(tau / 0.45)))
        if (i < list.length - 1 && tau > beat) zz = lerp(1, 0.12, E.in3(clamp((tau - beat) / 0.32)))
        if (zz <= 0.13) return
        items.push({ i, zz })
      })
      items.sort((a, b) => b.zz - a.zz)
      for (const { i, zz } of items) {
        const tk = list[i]
        let fs = FS(m) * 1.35 * (tk.hi ? 1.12 : 1)
        const tw = measure(c, tk.t, { size: fs, weight: 900, fam: fm })
        if (tw > z.W * 0.8) fs *= (z.W * 0.8) / tw
        const sc = 1 / zz
        const a = zz < 1 ? clamp((zz - 0.13) / 0.5) : clamp((9 - zz) / 3)
        c.save()
        c.translate(z.cx, cy)
        c.scale(sc, sc)
        c.globalAlpha *= a
        text(c, tk.t, 0, 0, { size: fs, weight: 900, fam: fm, color: tk.hi ? acc : '#FFFFFF', stroke: INK, sw: fs * 0.1, shadow: rgba(acc, 0.8), blur: fs * 0.35 })
        c.restore()
      }
    }
  }),
  motion({
    id: 'txt-ink',
    name: '水墨晕染字',
    cat: 'text',
    sec: 6,
    build: 2.2,
    note: '先用大毛笔横着刷出一笔浓墨（边缘毛糙，收尾处是飞白的散丝），然后每个字落在墨上：周围溅起几滴小墨点，白色的楷体字从一片模糊的晕影中「收」成清晰的笔画；一个字接一个字，节奏舒缓。国风、诗词、武侠、茶 / 书法、东方美学、节气文案',
    params: [P.text('text', '文字', '山水有相逢'), P.num('gap', '逐字间隔', 0.3, 0.08, 1, 0.01, '秒'), FAM('kai'), SZ(120), PY(0.45), P.color('ink', '墨色', '#0B0B0D'), P.accent('#F4EEE0')],
    draw(m) {
      const { c } = m
      const ink = m.col('ink', '#0B0B0D')
      const fg = m.col('accent', '#F4EEE0')
      const fm = famOf(m, 'kai')
      const z = zone(m)
      const L = lay(c, m.s('text'), { size: FS(m), weight: 500, fam: fm, maxW: z.W * 0.8, lines: 3, lh: 1.45 })
      if (!L.n) return
      const size = L.size
      const gap = clamp(m.n('gap', 0.3), 0.02, 3)
      const cy = Y(m, 0.45)
      const y0 = cy - ((L.lines.length - 1) * L.lh) / 2
      L.lines.forEach((line, li) => {
        const y = y0 + li * L.lh
        const R = rowXs(c, line, size, 500, fm, z.cx, size * 0.12)
        const bx0 = z.cx - R.w / 2 - size * 0.75
        const bx1 = z.cx + R.w / 2 + size * 0.75
        const BH = size * 1.32
        const kbr = m.k(0.05 + li * 0.35, 0.75, E.io2)
        if (kbr > 0) {
          const xe = lerp(bx0, bx1 + size * 0.9, kbr)
          c.save()
          c.beginPath()
          c.rect(bx0 - size, y - BH, xe - bx0 + size, BH * 2)
          c.clip()
          c.fillStyle = rgba(ink, 0.84)
          c.beginPath()
          const N = 28
          for (let j = 0; j <= N; j++) {
            const q = j / N
            const tp = Math.pow(Math.sin(Math.PI * q), 0.3)
            const yy = y - (BH / 2) * (0.7 + 0.3 * tp) + (hash(j, li + 91) - 0.5) * size * 0.12 + (q - 0.5) * size * 0.08
            if (j) c.lineTo(lerp(bx0, bx1, q), yy)
            else c.moveTo(lerp(bx0, bx1, q), yy)
          }
          for (let j = N; j >= 0; j--) {
            const q = j / N
            const tp = Math.pow(Math.sin(Math.PI * q), 0.3)
            c.lineTo(lerp(bx0, bx1, q), y + (BH / 2) * (0.66 + 0.34 * tp) + (hash(j, li + 92) - 0.5) * size * 0.14 - (q - 0.5) * size * 0.06)
          }
          c.closePath()
          c.fill()
          // 飞白收尾
          c.strokeStyle = rgba(ink, 0.7)
          c.lineCap = 'round'
          for (let q = 0; q < 8; q++) {
            const yy = y + (q / 7 - 0.5) * BH * 0.78
            c.lineWidth = Math.max(1, size * (0.03 + hash(q, li + 93) * 0.05))
            c.beginPath()
            c.moveTo(bx1 - size * 0.5, yy)
            c.lineTo(bx1 + size * (0.15 + hash(q, li + 94) * 0.7), yy + (hash(q, li + 95) - 0.5) * size * 0.1)
            c.stroke()
          }
          c.strokeStyle = 'rgba(255,255,255,0.05)'
          c.lineWidth = Math.max(1, size * 0.025)
          for (let q = 0; q < 5; q++) {
            const yy = y + (hash(q, li + 96) - 0.5) * BH * 0.7
            c.beginPath()
            c.moveTo(bx0 + size * hash(q, li + 97), yy)
            c.lineTo(bx1 - size * hash(q, li + 98), yy)
            c.stroke()
          }
          c.restore()
        }
        R.cs.forEach((ch, i) => {
          const g = L.starts[li] + i
          if (!ch.trim()) return
          const t0 = 0.45 + li * 0.35 + g * gap
          const kb = m.k(t0, 0.9, E.out3)
          if (kb <= 0) return
          const x = R.xs[i]
          // 墨团
          c.save()
          c.fillStyle = rgba(ink, 0.7 * Math.min(1, kb * 1.6))
          c.beginPath()
          for (let j = 0; j < 6; j++) {
            const a = hash(g * 7 + j, 74) * Math.PI * 2
            const d = size * (0.62 + hash(g * 7 + j, 75) * 0.4) * kb
            const r = size * 0.035 * (0.5 + hash(g * 7 + j, 76)) * kb
            c.moveTo(x + Math.cos(a) * d + r, y + Math.sin(a) * d * 0.8)
            c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, r, 0, Math.PI * 2)
          }
          c.fill()
          c.restore()
          // 字从晕影里收拢
          const kc = m.k(t0 + 0.15, 0.8, E.out2)
          if (kc <= 0) return
          const spread = (1 - kc) * size * 0.12
          if (spread > 0.5) {
            for (let j = 0; j < 4; j++) {
              const a = (j / 4) * Math.PI * 2 + 0.6
              text(c, ch, x + Math.cos(a) * spread, y + Math.sin(a) * spread, { size: size * (1 + (1 - kc) * 0.08), weight: 500, fam: fm, color: fg, a: 0.22 * kc })
            }
          }
          text(c, ch, x, y, { size, weight: 500, fam: fm, color: fg, a: kc, shadow: 'rgba(0,0,0,0.6)', blur: size * 0.15 })
        })
      })
    }
  }),
  motion({
    id: 'txt-danmaku',
    name: '弹幕飘屏',
    cat: 'text',
    sec: 8,
    build: 0.5,
    note: 'B 站式弹幕：一条条评论从右往左分行飘过画面上半部分，速度按长短自动调（越长越快，同一行不会撞车），大部分是白字细黑边，偶尔有彩色弹幕和带强调色边框的「自己发的」那条；可以设行数和密度，内容用竖线或换行分隔，循环不停。名场面、高能时刻、观众反应、热闹气氛、「前方高能」',
    params: [
      P.text('text', '弹幕（用 | 分隔）', '前方高能！|哈哈哈哈哈哈|这也太好看了吧|第一次见这么用心的 up|泪目了|名场面打卡|awsl|下次一定|已三连|这个转场绝了'),
      P.text('mine', '自己的弹幕（带框）', '我来了我来了'),
      P.num('lanes', '行数', 6, 2, 12, 1),
      P.num('dens', '密度', 100, 30, 300, 5, '%'),
      P.num('area', '占画面高度', 45, 15, 90, 1, '%'),
      SZ(100),
      P.accent('#FFD60A')
    ],
    draw(m) {
      const { c, t, w } = m
      const acc = m.col('accent', '#FFD60A')
      const list = m
        .s('text')
        .split(/[|\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
      const mine = m.s('mine').trim()
      if (mine) list.push(mine)
      if (!list.length) return
      const lanes = Math.round(clamp(m.n('lanes', 6), 1, 20))
      const top = m.h * (m.P ? 0.13 : 0.07)
      const areaH = m.h * (clamp(m.n('area', 45), 5, 95) / 100)
      const laneH = areaH / lanes
      const fs = Math.min(laneH * 0.64, m.u * (m.P ? 4.8 : 4.4) * clamp(m.n('sz', 100) / 100, 0.3, 3))
      const dur = 7
      const interval = (dur / (lanes * 1.6)) / (clamp(m.n('dens', 100), 10, 500) / 100)
      const COLS = ['#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#7DD3FC', '#FF9EC7', '#A7F3D0', acc]
      const kin = m.k(0, 0.4)
      const i1 = Math.floor(t / interval)
      const i0 = Math.max(-Math.ceil(dur / interval), i1 - Math.ceil(dur / interval) - 1)
      setFont(c, fs, 700, 'sans')
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.lineJoin = 'round'
      for (let i = i0; i <= i1; i++) {
        const si = i * interval + hash(i, 81) * interval * 0.5
        const age = t - si + dur * 0.55
        if (age < 0 || age > dur) continue
        const idx = ((i % list.length) + list.length) % list.length
        const s = list[idx]
        const isMine = !!mine && idx === list.length - 1
        const tw = c.measureText(s).width
        const x = w - ((w + tw + fs * 2) * age) / dur
        const lane = (((i * 3 + Math.floor(hash(i, 82) * 2)) % lanes) + lanes) % lanes
        const y = top + (lane + 0.5) * laneH
        const col = isMine ? '#FFFFFF' : COLS[Math.floor(hash(i, 83) * COLS.length)]
        c.globalAlpha = m.A * kin * 0.95
        if (isMine) strokeRR(c, x - fs * 0.35, y - fs * 0.72, tw + fs * 0.7, fs * 1.44, fs * 0.2, acc, Math.max(1.5, fs * 0.08))
        c.strokeStyle = 'rgba(0,0,0,0.75)'
        c.lineWidth = Math.max(1.5, fs * 0.14)
        c.strokeText(s, x, y)
        c.fillStyle = col
        c.fillText(s, x, y)
      }
      c.globalAlpha = m.A
    }
  }),
  motion({
    id: 'txt-select-replace',
    name: '选中改字',
    cat: 'text',
    sec: 6,
    build: 3.4,
    note: '像在编辑器里改稿：一句话出现在一块毛玻璃输入框里，光标移到 **双星号** 标出的词后面，蓝色选区从右往左把这个词「选中」，按下删除——词消失、后面的字平滑地合拢，然后光标处一个字一个字打出新词（强调色），最后新词下面画一道下划线。「我说错了，应该是……」、反转、纠正误区、改口梗',
    params: [P.text('text', '原句（**被替换的词**）', '这个方案**还行**吧'), P.text('rep', '替换成', '绝了'), FAM('sans'), SZ(95), PY(0.45), P.accent('#FFD60A')],
    draw(m) {
      const { c, t, T } = m
      const acc = m.col('accent', '#FFD60A')
      const fm = famOf(m, 'sans')
      const z = zone(m)
      const raw = m.s('text').replace(/\n/g, '')
      const mm = raw.match(/^(.*?)\*\*(.+?)\*\*(.*)$/)
      const pre = mm ? mm[1] : raw
      const old = mm ? mm[2] : ''
      const post = mm ? mm[3] : ''
      const rep = m.s('rep')
      let size = FS(m)
      const full = Math.max(measure(c, pre + old + post, { size, weight: 800, fam: fm }), measure(c, pre + rep + post, { size, weight: 800, fam: fm }))
      if (full > z.W * 0.8) size *= (z.W * 0.8) / full
      const o = { size, weight: 800, fam: fm }
      const wPre = measure(c, pre, o)
      const wOld = measure(c, old, o)
      const wPost = measure(c, post, o)
      const repList = Array.from(rep)
      const kIn = m.k(0, 0.4, E.out3)
      if (kIn <= 0) return
      const kMove = m.k(0.6, 0.35, E.io2)
      const kSel = m.k(1.05, 0.4, E.io2)
      const kDel = m.k(1.75, 0.18, E.out3)
      const tType = 1.95
      const nTyped = Math.min(repList.length, Math.max(0, Math.floor((T - tType) * 9) + (T >= tType ? 1 : 0)))
      const typed = repList.slice(0, nTyped).join('')
      const wTyped = measure(c, typed, o)
      const wRep = measure(c, rep, o)
      const midW = kDel < 1 ? lerp(wOld, 0, kDel) + wTyped : wTyped
      const total = wPre + midW + wPost
      const panelW = Math.max(wPre + Math.max(wOld, wRep) + wPost, size * 4) + size * 1.6
      const panelH = size * 2
      const cy = Y(m, 0.45)
      const px0 = z.cx - panelW / 2
      c.save()
      c.globalAlpha *= kIn
      c.translate(0, (1 - kIn) * size * 0.4)
      glass(c, px0, cy - panelH / 2, panelW, panelH, size * 0.3, { a: 0.55, tint: '#10131A' })
      const x0 = z.cx - total / 2
      text(c, pre, x0, cy, { ...o, color: '#FFFFFF', align: 'left' })
      const oldX = x0 + wPre
      if (kDel < 1 && old) {
        if (kSel > 0) {
          const s0 = lerp(oldX + wOld, oldX, kSel)
          fillRR(c, s0, cy - size * 0.62, oldX + wOld - s0, size * 1.24, size * 0.08, 'rgba(59,130,246,0.6)')
        }
        c.save()
        c.beginPath()
        c.rect(oldX, cy - size, Math.max(0, lerp(wOld, 0, kDel)), size * 2)
        c.clip()
        text(c, old, oldX, cy, { ...o, color: '#FFFFFF', align: 'left', a: 1 - kDel })
        c.restore()
      }
      if (typed) text(c, typed, oldX + (kDel < 1 ? lerp(wOld, 0, kDel) : 0), cy, { ...o, color: acc, align: 'left' })
      text(c, post, oldX + midW, cy, { ...o, color: '#FFFFFF', align: 'left' })
      // 光标
      const endX = x0 + total
      let cx = endX
      if (T >= 0.6 && kSel <= 0) cx = lerp(endX, oldX + wOld, kMove)
      else if (kSel > 0 && kDel <= 0) cx = lerp(oldX + wOld, oldX, kSel)
      else if (kDel > 0) cx = oldX + wTyped
      const busy = (T > 0.6 && T < 1.5) || (T > 1.7 && nTyped < repList.length)
      if (busy || blink(t, 0.9)) fillRR(c, cx - Math.max(1, size * 0.03), cy - size * 0.6, Math.max(2, size * 0.06), size * 1.2, size * 0.02, '#FFFFFF')
      const kU = m.k(tType + repList.length / 9 + 0.15, 0.4, E.out3)
      if (kU > 0 && rep) {
        const pts: Array<[number, number]> = []
        for (let i = 0; i <= 24; i++) pts.push([oldX + (wRep * i) / 24, cy + size * 0.66 + Math.sin(i * 1.3) * size * 0.04])
        polyline(c, pts, kU, acc, Math.max(2, size * 0.07), true)
      }
      c.restore()
    }
  })
  // C-NEXT
]

export const TEXT: MotionAssetDef[] = [...TEXT_A, ...TEXT_B, ...TEXT_C]
