/**
 * 三维动效 风格3「樱解数学」—— 小学 / 初中 / 高中数学解题讲解 MG（参考：黑底上的樱花枝，扁平插画、深色描边、粉瓣红心金蕊）。
 *
 *   <script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>
 *   <link rel="stylesheet" href="kb-mg://lib/katex/dist/katex.min.css"><script src="kb-mg://lib/katex/dist/katex.min.js"></script>
 *   <script src="kb-mg://lib/mg/kit/math.js"></script><script src="kb-mg://lib/mathjax/es5/tex-svg-full.js"></script>
 *   import { createSakuraMath } from 'kb-mg://lib/mg/kit/sakuramath.js'
 *   await createSakuraMath({ root: '#stage', beats, figure, meta, palette, sfx })
 *
 * 画面：暖黑底 + 一层暗红小花纹；左上 / 右下两枝樱花（开场长出来、花一朵朵开），花瓣一直往下飘。
 * 讲题区：左边图形（几何 / 坐标系 / 数轴 / 线段图），右边公式一行行「写」出来（MathJax 逐笔描），
 * 念到哪个词，那一刻就画出那条线、圈出那个量、写出那一行（时间都由工具按词级时间戳算好，传进来的是绝对秒）。
 *
 * beats[i]（at / end 必填，秒）：
 *   title   { title, sub }                                     开场：枝条长出、花开、大标题 + 毛笔下划线
 *   problem { text（可夹 $公式$）, ask, marks:[{ text, at }], figure: true }   题目卡（有图形时卡片在右、图在左）
 *   board   { label, labelAt, show:[{ id, at }], hi:[{ id, at }], hide:[{ id, at }], clear,
 *             lines:[{ tex, at, note, morph, mark:[{ part, kind, at }] }] }    讲题：画图 + 写公式
 *   answer  { tex 或 text, at }                                答案卡：金框 + 「答」字印章 + 花开、花瓣炸开
 *   tip     { title, points:[{ text, at }] }                    方法总结
 *   outro   { title, sub }                                     收尾提问
 * figure（整片共用一张图，board 里按 id 逐个画出来，画过的一直留着）：
 *   geometry   { points:{ A:[x,y] … }（数学坐标，y 朝上）, items:[{ id, kind: seg|poly|angle|right|circle|ticks|point|label, … }] }
 *   plane      { x:[a,b], y:[c,d], grid, items:[{ id, kind: fn|pt|line|seg|area|drop|tangent, expr, … }] }（expr 如 "x^2-2x-3"）
 *   numberline { min, max, step, items:[{ id, kind: pt|jump|range, … }] }
 *   bars       { rows:[{ id, label, parts:[{ v, label }] }], items:[{ id, kind: brace, row, from, to, label, side }] }
 */

const W = 1920
const H = 1080
const NS = 'http://www.w3.org/2000/svg'

export const SAKURA_PALETTES = {
  sakura: {
    name: '樱花（粉瓣红心）', bg0: '#170b0e', bg1: '#050203', tiny: '#7d1c2c',
    petal: '#f7a1b1', petal2: '#ef7088', edge: '#b8405a', heart: '#c0263e', stamen: '#f5c64c',
    branch: '#4a2a24', branchHi: '#7d4b3d', branchLine: '#1a0e0b',
    ink: '#fbf1ea', soft: '#bfaea9', accent: '#ff8ea5', gold: '#f6c453', red: '#ff5a6a', mint: '#8fe3c8'
  },
  plum: {
    name: '红梅（深红、更沉稳）', bg0: '#140a0a', bg1: '#040202', tiny: '#6e1820',
    petal: '#e8505f', petal2: '#c42c41', edge: '#7e1626', heart: '#5e0b17', stamen: '#f7d66b',
    branch: '#3d2a24', branchHi: '#6b4a3c', branchLine: '#140c0a',
    ink: '#fbf1ea', soft: '#bba8a2', accent: '#ff6f7f', gold: '#f7d36a', red: '#ff5a6a', mint: '#8fe3c8'
  },
  wisteria: {
    name: '紫藤（淡紫、清爽）', bg0: '#100c17', bg1: '#030205', tiny: '#3e2a63',
    petal: '#c8b0f5', petal2: '#9b7be0', edge: '#6a4fb0', heart: '#4b2f8a', stamen: '#f5d36a',
    branch: '#3a2c2a', branchHi: '#6a5248', branchLine: '#130e0d',
    ink: '#f6f2ff', soft: '#b6adc4', accent: '#c4a6ff', gold: '#f6cf62', red: '#ff6b7a', mint: '#8fe3c8'
  }
}

// ── 小工具 ────────────────────────────────────────────────────────────
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const svgEl = (tag, attrs, parent) => {
  const n = document.createElementNS(NS, tag)
  for (const k in attrs || {}) if (attrs[k] !== undefined && attrs[k] !== null && attrs[k] !== false) n.setAttribute(k, attrs[k])
  if (parent) parent.appendChild(n)
  return n
}
const div = (cls, parent, html) => {
  const n = document.createElement('div')
  if (cls) n.className = cls
  if (html !== undefined) n.innerHTML = html
  if (parent) parent.appendChild(n)
  return n
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
/** 带种子的随机数（mulberry32） */
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const hash = (i) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

// ── 表达式（坐标系里的函数）：数字、x、+ - * / ^、括号、隐式乘法（2x、3(x+1)）、常用函数、pi / e ─────
const FN = { sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, sqrt: Math.sqrt, abs: Math.abs, ln: Math.log, log: Math.log10, exp: Math.exp, floor: Math.floor, ceil: Math.ceil }
export function compileExpr(src) {
  const s = String(src).replace(/\s+/g, '').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/π/g, 'pi').replace(/^y=/, '').replace(/^f\(x\)=/, '')
  const toks = []
  for (let i = 0; i < s.length;) {
    const c = s[i]
    if (/[0-9.]/.test(c)) {
      let j = i
      while (j < s.length && /[0-9.]/.test(s[j])) j++
      toks.push({ t: 'n', v: parseFloat(s.slice(i, j)) })
      i = j
    } else if (/[a-z]/i.test(c)) {
      let j = i
      while (j < s.length && /[a-z]/i.test(s[j])) j++
      let word = s.slice(i, j).toLowerCase()
      // 「2xx」「xsin」这类粘在一起的：先切函数名 / 常量，剩下的一个字母一个字母当变量
      while (word) {
        const fn = Object.keys(FN).sort((a, b) => b.length - a.length).find((f) => word.startsWith(f))
        if (fn) {
          toks.push({ t: 'f', v: fn })
          word = word.slice(fn.length)
        } else if (word.startsWith('pi')) {
          toks.push({ t: 'n', v: Math.PI })
          word = word.slice(2)
        } else if (word[0] === 'e') {
          toks.push({ t: 'n', v: Math.E })
          word = word.slice(1)
        } else if (word[0] === 'x') {
          toks.push({ t: 'x' })
          word = word.slice(1)
        } else throw new Error(`函数里有不认识的「${word}」：${src}`)
      }
      i = j
    } else if ('+-*/^()|'.includes(c)) {
      toks.push({ t: c })
      i++
    } else throw new Error(`函数里有不认识的符号「${c}」：${src}`)
  }
  let p = 0
  const peek = () => toks[p]
  const take = (t) => {
    if (!toks[p] || toks[p].t !== t) throw new Error(`函数写法不对（缺「${t}」）：${src}`)
    return toks[p++]
  }
  const startsPrimary = (k) => k && (k.t === 'n' || k.t === 'x' || k.t === 'f' || k.t === '(')
  const expr = () => {
    let a = term()
    while (peek() && (peek().t === '+' || peek().t === '-')) {
      const op = toks[p++].t
      const b = term()
      const l = a
      a = op === '+' ? (x) => l(x) + b(x) : (x) => l(x) - b(x)
    }
    return a
  }
  const term = () => {
    let a = unary()
    for (; ;) {
      const k = peek()
      if (k && (k.t === '*' || k.t === '/')) {
        p++
        const b = unary()
        const l = a
        a = k.t === '*' ? (x) => l(x) * b(x) : (x) => l(x) / b(x)
      } else if (startsPrimary(k)) {
        const b = power()
        const l = a
        a = (x) => l(x) * b(x)
      } else return a
    }
  }
  const unary = () => {
    if (peek() && peek().t === '-') {
      p++
      const a = unary()
      return (x) => -a(x)
    }
    if (peek() && peek().t === '+') {
      p++
      return unary()
    }
    return power()
  }
  const power = () => {
    const a = primary()
    if (peek() && peek().t === '^') {
      p++
      const b = unary()
      return (x) => Math.pow(a(x), b(x))
    }
    return a
  }
  const primary = () => {
    const k = toks[p++]
    if (!k) throw new Error(`函数没写完：${src}`)
    if (k.t === 'n') return () => k.v
    if (k.t === 'x') return (x) => x
    if (k.t === '(') {
      const a = expr()
      take(')')
      return a
    }
    if (k.t === '|') {
      const a = expr()
      take('|')
      return (x) => Math.abs(a(x))
    }
    if (k.t === 'f') {
      const f = FN[k.v]
      if (peek() && peek().t === '(') {
        p++
        const a = expr()
        take(')')
        return (x) => f(a(x))
      }
      const a = power()
      return (x) => f(a(x))
    }
    throw new Error(`函数写法不对（「${k.t}」）：${src}`)
  }
  const f = expr()
  if (p < toks.length) throw new Error(`函数写法不对（多了「${toks[p].t}」）：${src}`)
  return f
}

// ── 樱花：五瓣（瓣尖带缺口）、两层粉、红心、放射线、金色花蕊 ──────────────
const PETAL_D = 'M0 0 C-0.56 -0.22 -0.66 -0.86 -0.24 -1.02 L0 -0.88 L0.24 -1.02 C0.66 -0.86 0.56 -0.22 0 0 Z'
function blossom(parent, x, y, r, rot, pal, opts = {}) {
  const g = svgEl('g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, parent)
  const inner = svgEl('g', { class: 'sk-bloom', transform: `rotate(${rot.toFixed(1)})` }, g)
  const sw = Math.max(1.2, r * 0.07)
  for (let i = 0; i < 5; i++) {
    svgEl('path', { d: PETAL_D, transform: `rotate(${i * 72}) scale(${r})`, fill: opts.dim ? pal.tiny : pal.petal, stroke: opts.dim ? 'none' : pal.edge, 'stroke-width': sw / r, 'stroke-linejoin': 'round' }, inner)
  }
  if (!opts.dim) {
    for (let i = 0; i < 5; i++) svgEl('path', { d: PETAL_D, transform: `rotate(${i * 72}) scale(${r * 0.5})`, fill: pal.petal2, stroke: 'none' }, inner)
    svgEl('circle', { r: r * 0.2, fill: pal.heart }, inner)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.3
      const L = r * (0.36 + (i % 2) * 0.1)
      svgEl('line', { x1: 0, y1: 0, x2: Math.cos(a) * L, y2: Math.sin(a) * L, stroke: pal.heart, 'stroke-width': Math.max(1, r * 0.045), 'stroke-linecap': 'round' }, inner)
      svgEl('circle', { cx: Math.cos(a) * L, cy: Math.sin(a) * L, r: Math.max(1.4, r * 0.06), fill: pal.stamen }, inner)
    }
  }
  return { g, inner }
}

/** 一根有粗细变化的枝条（扁平插画：深色描边 + 一侧亮边），返回中心线上的点（挂花用） */
function branch(parent, pts, w0, w1, pal) {
  // pts：中心线控制点 → Catmull-Rom 插值成平滑曲线
  const P = []
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    for (let k = 0; k < 12; k++) {
      const t = k / 12
      const t2 = t * t
      const t3 = t2 * t
      P.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
      ])
    }
  }
  P.push(pts[pts.length - 1])
  const n = P.length
  const L = []
  const R = []
  const hi = []
  for (let i = 0; i < n; i++) {
    const a = P[Math.max(0, i - 1)]
    const b = P[Math.min(n - 1, i + 1)]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const len = Math.hypot(dx, dy) || 1
    const nx = -dy / len
    const ny = dx / len
    const t = i / (n - 1)
    // 粗细：从 w0 收到 w1，中间带一点疙瘩
    const w = (w0 + (w1 - w0) * Math.pow(t, 0.8)) * (1 + 0.08 * Math.sin(i * 1.7)) * 0.5
    L.push([P[i][0] + nx * w, P[i][1] + ny * w])
    R.push([P[i][0] - nx * w, P[i][1] - ny * w])
    hi.push([P[i][0] + nx * w * 0.45, P[i][1] + ny * w * 0.45])
  }
  const d = 'M' + [...L, ...R.reverse()].map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L') + ' Z'
  svgEl('path', { d, fill: pal.branch, stroke: pal.branchLine, 'stroke-width': 3.2, 'stroke-linejoin': 'round' }, parent)
  svgEl('path', { d: 'M' + hi.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L'), fill: 'none', stroke: pal.branchHi, 'stroke-width': Math.max(1.5, w0 * 0.12), 'stroke-linecap': 'round', opacity: 0.85 }, parent)
  return P
}

/** 一整枝：主干 + 两三根分枝 + 花簇；corner = 'tl' 左上 / 'br' 右下 / 'tr' 右上 */
function sakuraSpray(svg, corner, pal, seed, scale = 1) {
  const R = rng(seed)
  const g = svgEl('g', { class: `sk-spray sk-${corner}` }, svg)
  const wood = svgEl('g', {}, g)
  const flowers = svgEl('g', {}, g)
  const fx = corner === 'br' ? -1 : corner === 'tr' ? -1 : 1
  const fy = corner === 'br' ? -1 : 1
  const ox = corner === 'tl' ? -30 : W + 30
  const oy = corner === 'br' ? H + 30 : -30
  const T = (x, y) => [ox + fx * x * scale, oy + fy * y * scale]
  const main = [T(0, 40), T(150, 70), T(270, 150), T(420, 170), T(560, 240), T(640, 230)]
  const P = branch(wood, main, 46 * scale, 10 * scale, pal)
  const twigs = [
    [T(270, 150), T(300, 60), T(380, 10), T(430, -20)],
    [T(420, 170), T(470, 280), T(450, 340)],
    [T(150, 70), T(170, 170), T(240, 250), T(260, 300)],
    [T(560, 240), T(640, 300), T(720, 310)]
  ]
  const twigPts = twigs.map((tw, i) => branch(wood, tw, (i === 0 ? 20 : 16) * scale, 5 * scale, pal))
  // 花：枝头、枝上成簇（大小不一，有的半开）
  const spots = []
  const along = (pts, ts, rr) => ts.forEach((t) => {
    const p = pts[Math.floor(clamp(t, 0, 1) * (pts.length - 1))]
    spots.push([p[0] + (R() - 0.5) * 50 * scale, p[1] + (R() - 0.5) * 50 * scale, rr * (0.75 + R() * 0.5)])
  })
  along(P, [0.35, 0.5, 0.62, 0.78, 0.9, 1], 34 * scale)
  twigPts.forEach((tp) => along(tp, [0.45, 0.75, 1], 30 * scale))
  // 枝头外再散几朵
  for (let i = 0; i < 5; i++) {
    const p = P[Math.floor((0.5 + R() * 0.5) * (P.length - 1))]
    spots.push([p[0] + (R() - 0.5) * 140 * scale, p[1] + (R() - 0.5) * 110 * scale, 22 * scale * (0.7 + R() * 0.5)])
  }
  const blooms = spots.map(([x, y, r]) => {
    const b = blossom(flowers, x, y, r, R() * 72, pal)
    return { ...b, x, y, r, dist: Math.hypot(x - ox, y - oy) }
  })
  // 花苞
  for (let i = 0; i < 8; i++) {
    const tp = twigPts[i % twigPts.length]
    const p = tp[Math.floor((0.3 + R() * 0.7) * (tp.length - 1))]
    const bud = svgEl('g', { transform: `translate(${(p[0] + (R() - 0.5) * 30).toFixed(1)} ${(p[1] + (R() - 0.5) * 30).toFixed(1)})` }, flowers)
    svgEl('ellipse', { rx: 7 * scale, ry: 9 * scale, fill: pal.petal2, stroke: pal.edge, 'stroke-width': 2, transform: `rotate(${(R() * 90 - 45).toFixed(0)})` }, bud)
    blooms.push({ g: bud, inner: bud, x: p[0], y: p[1], r: 8, dist: Math.hypot(p[0] - ox, p[1] - oy), bud: true })
  }
  blooms.sort((a, b) => a.dist - b.dist)
  // 长出来：一个从角上放大的圆当裁剪
  const id = `skclip-${corner}-${seed}`
  const defs = svgEl('defs', {}, g)
  const cp = svgEl('clipPath', { id }, defs)
  const circ = svgEl('circle', { cx: ox, cy: oy, r: 0 }, cp)
  wood.setAttribute('clip-path', `url(#${id})`)
  return { g, wood, flowers, blooms, grow: circ, origin: [ox, oy], reach: 1100 * scale }
}

// ── CSS ───────────────────────────────────────────────────────────────
const CSS = (pal) => `
.sk-stage { position:absolute; left:0; top:0; width:${W}px; height:${H}px; transform-origin:0 0; overflow:hidden; background:${pal.bg1};
  font-family:"Noto Sans SC","Source Han Sans SC","Microsoft YaHei",sans-serif; color:${pal.ink}; }
.sk-layer { position:absolute; left:0; top:0; width:${W}px; height:${H}px; }
.sk-ui { position:absolute; left:0; top:0; width:${W}px; height:${H}px; pointer-events:none; }
.sk-serif { font-family:"Noto Serif SC","Source Han Serif SC",serif; }
.sk-hand { font-family:"Long Cang","LXGW WenKai","Noto Serif SC",serif; }
.sk-head { position:absolute; right:72px; top:44px; display:flex; align-items:center; gap:14px; padding:10px 26px 10px 16px; border-radius:40px;
  background:rgba(20,10,12,.72); border:2px solid ${pal.accent}55; font-size:30px; font-weight:700; letter-spacing:2px; opacity:0; }
.sk-head .dot { width:34px; height:34px; }
.sk-head .g { color:${pal.accent}; }
.sk-title { position:absolute; left:0; right:0; top:330px; text-align:center; opacity:1; }
.sk-title .kick { display:inline-block; padding:10px 28px; border-radius:40px; border:2px solid ${pal.accent}88; color:${pal.accent}; font-size:34px; font-weight:700; letter-spacing:4px; background:rgba(20,10,12,.6); }
.sk-title .big { margin-top:34px; font-size:112px; font-weight:900; letter-spacing:6px; line-height:1.15; text-shadow:0 6px 30px rgba(0,0,0,.65); }
.sk-title .big span { display:inline-block; }
.sk-title .sub { margin-top:64px; font-size:42px; color:${pal.soft}; letter-spacing:3px; }
.sk-card { position:absolute; border-radius:30px; background:linear-gradient(160deg, rgba(34,16,21,.92), rgba(16,8,10,.9)); border:2px solid ${pal.accent}66;
  box-shadow:0 20px 60px rgba(0,0,0,.55), inset 0 0 0 6px rgba(255,255,255,.02); padding:70px 64px 56px; box-sizing:border-box; }
.sk-card .seal { position:absolute; left:-26px; top:-26px; width:84px; height:84px; border-radius:50%; background:${pal.heart}; color:#fff; font-size:46px; font-weight:900;
  display:flex; align-items:center; justify-content:center; box-shadow:0 0 0 5px ${pal.bg1}, 0 0 0 8px ${pal.accent}88; }
.sk-card .txt { font-size:44px; line-height:1.75; letter-spacing:1px; }
.sk-card .ask { margin-top:22px; font-size:44px; line-height:1.6; font-weight:700; color:${pal.accent}; }
.sk-card .ch { display:inline; }
.sk-mk { position:relative; display:inline; isolation:isolate; }
.sk-mk::before { content:''; position:absolute; left:-4px; right:-4px; bottom:4px; height:42%; border-radius:6px; background:${pal.accent}; opacity:.38; transform:scaleX(var(--k,0)); transform-origin:0 50%; z-index:-1; }
.sk-card .katex { font-size:1em; }
.sk-label { position:absolute; display:flex; align-items:center; gap:14px; font-size:38px; font-weight:800; color:${pal.accent}; letter-spacing:2px; white-space:nowrap; }
.sk-label .ic { width:40px; height:40px; }
.sk-note { position:absolute; font-size:54px; color:${pal.accent}; white-space:nowrap; }
.sk-ans { position:absolute; left:${W / 2}px; top:310px; min-width:820px; max-width:1500px; min-height:300px; border-radius:34px; box-sizing:border-box; padding:64px 80px 56px 190px;
  background:linear-gradient(160deg, rgba(40,22,18,.96), rgba(18,10,9,.95)); border:3px solid ${pal.gold}; box-shadow:0 0 0 10px ${pal.bg1}, 0 0 0 13px ${pal.gold}66, 0 30px 80px rgba(0,0,0,.6);
  display:flex; flex-direction:column; justify-content:center; }
.sk-ans .seal { position:absolute; left:46px; top:50%; margin-top:-58px; width:116px; height:116px; border-radius:50%; border:6px solid ${pal.red}; color:${pal.red}; font-size:64px; font-weight:900;
  display:flex; align-items:center; justify-content:center; transform:rotate(-12deg); }
.sk-ans .cap { font-size:34px; color:${pal.gold}; letter-spacing:4px; font-weight:700; margin-bottom:14px; }
.sk-ans .body { font-size:58px; font-weight:800; line-height:1.4; }
.sk-ans .body .katex { font-size:1.05em; }
.sk-tip { position:absolute; left:${W / 2 - 640}px; top:200px; width:1280px; }
.sk-tip .hd { display:flex; align-items:center; gap:18px; font-size:58px; font-weight:900; letter-spacing:4px; }
.sk-tip .hd .ic { width:64px; height:64px; }
.sk-tip .pt { display:flex; align-items:flex-start; gap:24px; margin-top:34px; font-size:46px; line-height:1.55; padding:22px 34px; border-radius:22px; background:rgba(28,14,18,.78); border:2px solid ${pal.accent}44; }
.sk-tip .pt .no { flex:none; width:58px; height:58px; border-radius:50%; background:${pal.accent}; color:${pal.bg1}; font-weight:900; font-size:36px; display:flex; align-items:center; justify-content:center; margin-top:4px; }
.sk-tip .katex { font-size:1em; }
.sk-out { position:absolute; left:0; right:0; top:380px; text-align:center; }
.sk-out .big { font-size:96px; font-weight:900; letter-spacing:6px; }
.sk-out .sub { margin-top:30px; font-size:44px; color:${pal.soft}; letter-spacing:3px; }
`

/** 小花图标（HTML 里用）：一朵花的 SVG 字符串 */
function bloomIcon(pal) {
  const petals = Array.from({ length: 5 }, (_, i) => `<path d="${PETAL_D}" transform="rotate(${i * 72}) scale(15)" fill="${pal.petal}" stroke="${pal.edge}" stroke-width="0.09"/>`).join('')
  const inner = Array.from({ length: 5 }, (_, i) => `<path d="${PETAL_D}" transform="rotate(${i * 72}) scale(7.5)" fill="${pal.petal2}"/>`).join('')
  return `<svg viewBox="-17 -17 34 34">${petals}${inner}<circle r="3.2" fill="${pal.heart}"/><circle r="1.4" fill="${pal.stamen}"/></svg>`
}

// ── 题目文字：$公式$ 用 KaTeX，其余逐字显出；marks 里的词包一层高亮 ──────────
function problemHTML(text, marks) {
  const parts = String(text || '').split(/(\$[^$]+\$)/g).filter((s) => s !== '')
  const out = []
  const markEls = []
  let ci = 0
  const marked = (marks || []).map((m) => ({ ...m, used: false }))
  for (const part of parts) {
    if (part.startsWith('$') && part.endsWith('$')) {
      const tex = part.slice(1, -1)
      const m = marked.find((x) => !x.used && (x.text === tex || x.text === part))
      let html
      try {
        html = window.katex.renderToString(tex, { throwOnError: false, output: 'html' })
      } catch (e) {
        html = esc(tex)
      }
      const id = m ? (m.used = true) && markEls.push(m) - 1 : -1
      out.push(`<span class="ch sk-m"${id >= 0 ? ` data-mk="${id}"` : ''} data-i="${ci++}">${id >= 0 ? `<span class="sk-mk">${html}</span>` : html}</span>`)
      continue
    }
    // 普通文字：先按 marks 切开
    let rest = part
    while (rest) {
      let best = null
      for (const m of marked) {
        if (m.used || !m.text) continue
        const k = rest.indexOf(m.text)
        if (k >= 0 && (!best || k < best.k)) best = { k, m }
      }
      const head = best ? rest.slice(0, best.k) : rest
      for (const ch of head) out.push(`<span class="ch" data-i="${ci++}">${esc(ch)}</span>`)
      if (!best) break
      best.m.used = true
      const id = markEls.push(best.m) - 1
      const inner = [...best.m.text].map((ch) => `<span class="ch" data-i="${ci++}">${esc(ch)}</span>`).join('')
      out.push(`<span class="sk-mk" data-mk="${id}">${inner}</span>`)
      rest = rest.slice(best.k + best.m.text.length)
    }
  }
  return { html: out.join(''), marks: markEls, count: ci }
}

/** 文字里夹 $公式$ → HTML（总结要点、答案） */
function richHTML(text) {
  return String(text || '')
    .split(/(\$[^$]+\$)/g)
    .map((part) => {
      if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
        try {
          return window.katex.renderToString(part.slice(1, -1), { throwOnError: false, output: 'html' })
        } catch (e) {
          return esc(part)
        }
      }
      return esc(part)
    })
    .join('')
}

// ── 主体 ─────────────────────────────────────────────────────────────
export async function createSakuraMath(opts) {
  const gsap = window.gsap
  const M = window.MGKit && window.MGKit.math
  if (!gsap) throw new Error('sakuramath 要先引入 GSAP')
  if (!M) throw new Error('sakuramath 要先引入 kit/math.js 和 MathJax')
  if (!window.katex) throw new Error('sakuramath 要先引入 KaTeX（题目里的行内公式用）')
  const pal = SAKURA_PALETTES[opts.palette] || SAKURA_PALETTES.sakura
  const beats = Array.isArray(opts.beats) ? opts.beats : []
  const meta = opts.meta || {}
  const fig = opts.figure && typeof opts.figure === 'object' ? opts.figure : null
  const sfxOn = opts.sfx !== false
  const sfxGain = num(opts.sfxGain, 0)
  const total = Math.max(1, num(MG.config.duration, beats.length ? beats[beats.length - 1].end : 10))
  const sfx = (id, at, gain) => {
    if (sfxOn && at >= 0 && at <= total) MG.sfx(id, { at, gain: gain + sfxGain })
  }
  const COLORS = { ink: pal.ink, accent: pal.accent, gold: pal.gold, red: pal.red, soft: pal.soft, mint: pal.mint, pink: pal.petal }
  const colorOf = (c, d) => (c && COLORS[c]) || (typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c) ? c : d)

  // 舞台：按 1920×1080 排版，整体缩放到工程尺寸
  const host = typeof opts.root === 'string' ? document.querySelector(opts.root) : opts.root
  const style = document.createElement('style')
  style.textContent = CSS(pal)
  document.head.appendChild(style)
  const stage = div('sk-stage', host)
  const cw = num(MG.config.width, W)
  const ch = num(MG.config.height, H)
  const k = Math.min(cw / W, ch / H)
  stage.style.transform = `translate(${((cw - W * k) / 2).toFixed(2)}px, ${((ch - H * k) / 2).toFixed(2)}px) scale(${k})`
  if (Math.abs(cw / ch - W / H) > 0.05) MG.warn('樱解数学按横屏 16:9 排版，这个画幅会留边')

  // 底：暖黑渐变 + 暗红小花纹（静态，画一次）
  const bg = document.createElement('canvas')
  bg.width = W
  bg.height = H
  bg.className = 'sk-layer'
  stage.appendChild(bg)
  {
    const g = bg.getContext('2d')
    const grd = g.createRadialGradient(W * 0.5, H * 0.46, 80, W * 0.5, H * 0.5, W * 0.72)
    grd.addColorStop(0, pal.bg0)
    grd.addColorStop(1, pal.bg1)
    g.fillStyle = grd
    g.fillRect(0, 0, W, H)
    const R = rng(7)
    const petal = new Path2D(PETAL_D)
    for (let i = 0; i < 150; i++) {
      const x = R() * W
      const y = R() * H
      // 讲题区中间少放一点，别干扰读公式
      const cx = Math.abs(x - W / 2) / (W / 2)
      const cy = Math.abs(y - H / 2) / (H / 2)
      if (Math.max(cx, cy) < 0.55 && R() < 0.75) continue
      const r = 5 + R() * 6
      g.save()
      g.translate(x, y)
      g.rotate(R() * 6.28)
      g.globalAlpha = 0.28 + R() * 0.22
      g.fillStyle = pal.tiny
      for (let p = 0; p < 5; p++) {
        g.save()
        g.rotate((p * 72 * Math.PI) / 180)
        g.scale(r, r)
        g.fill(petal)
        g.restore()
      }
      g.globalAlpha *= 0.9
      g.fillStyle = pal.bg1
      g.beginPath()
      g.arc(0, 0, r * 0.22, 0, 6.29)
      g.fill()
      g.restore()
    }
  }

  // 枝条（左上、右下）
  const deco = svgEl('svg', { class: 'sk-layer', viewBox: `0 0 ${W} ${H}`, width: W, height: H }, stage)
  const decoG = svgEl('g', {}, deco)
  const sprays = [sakuraSpray(decoG, 'tl', pal, 11, 0.84), sakuraSpray(decoG, 'br', pal, 23, 1.0)]

  // 飘落的花瓣（每帧按 t 画）
  const pc = document.createElement('canvas')
  pc.width = W
  pc.height = H
  pc.className = 'sk-layer'
  stage.appendChild(pc)
  const pg = pc.getContext('2d')
  const petalPath = new Path2D('M0 -1 C0.62 -0.7 0.62 0.55 0 1 C-0.62 0.55 -0.62 -0.7 0 -1 Z M0 -1 L0 -0.72')
  const PET = Array.from({ length: 30 }, (_, i) => ({
    x0: hash(i + 1) * (W + 300) - 150,
    vy: 46 + hash(i + 50) * 70,
    ph: hash(i + 90) * 6.28,
    off: hash(i + 130),
    size: 9 + hash(i + 170) * 13,
    sway: 30 + hash(i + 210) * 60,
    spin: (hash(i + 250) - 0.5) * 2.4,
    flip: 0.8 + hash(i + 290) * 1.8,
    tone: hash(i + 330) < 0.6 ? pal.petal : pal.petal2
  }))
  /** 答案揭晓那一刻炸开的一圈花瓣 */
  const bursts = []

  // 讲题板：图形 + 公式（SVG），UI（HTML）
  const board = svgEl('svg', { class: 'sk-layer', viewBox: `0 0 ${W} ${H}`, width: W, height: H }, stage)
  const boardG = svgEl('g', { class: 'sk-board' }, board)
  const figG = svgEl('g', { class: 'sk-fig', opacity: 0 }, boardG)
  const fxG = svgEl('g', {}, board)
  const ui = div('sk-ui', stage)

  const tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } })
  const notes = []

  // ── 页眉（年级 · 知识点） ──
  const head = div('sk-head', ui, `<span class="dot">${bloomIcon(pal)}</span><span>${esc(meta.grade || '')}${meta.grade && meta.topic ? '<span class="g"> · </span>' : ''}${esc(meta.topic || '')}</span>`)
  if (!meta.grade && !meta.topic) head.style.display = 'none'

  // ── 图形 ──
  // 图形区：左上那枝花下面、字幕上面
  const FIG_BOX = { x: 120, y: 240, w: 780, h: 620 }
  const items = new Map()
  /** 图形元素：el（要画出来的线条）、lab（标签，淡入）、kind */
  const addItem = (id, rec) => {
    if (items.has(id)) notes.push(`图形里 id「${id}」重复了，后面的覆盖前面的`)
    items.set(id, rec)
    return rec
  }
  const ensureAxes = []
  if (fig) await buildFigure()

  async function buildFigure() {
    const type = String(fig.type || 'geometry')
    const ink = pal.ink
    if (type === 'geometry') {
      const pts = fig.points && typeof fig.points === 'object' ? fig.points : {}
      const names = Object.keys(pts)
      if (!names.length) throw new Error('几何图形要写 points：{ A:[0,0], B:[4,0] … }')
      let x0 = Infinity
      let x1 = -Infinity
      let y0 = Infinity
      let y1 = -Infinity
      const grow = (x, y) => {
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
      for (const n of names) grow(pts[n][0], pts[n][1])
      for (const it of fig.items || []) if (it && it.kind === 'circle' && pts[it.c]) grow(pts[it.c][0] - num(it.r, 1), pts[it.c][1] - num(it.r, 1)), grow(pts[it.c][0] + num(it.r, 1), pts[it.c][1] + num(it.r, 1))
      const pad = 70
      const s = Math.min((FIG_BOX.w - pad * 2) / Math.max(1e-6, x1 - x0), (FIG_BOX.h - pad * 2) / Math.max(1e-6, y1 - y0))
      const cx = FIG_BOX.x + FIG_BOX.w / 2
      const cy = FIG_BOX.y + FIG_BOX.h / 2
      const mx = (x0 + x1) / 2
      const my = (y0 + y1) / 2
      const P = {}
      for (const n of names) P[n] = [cx + (pts[n][0] - mx) * s, cy - (pts[n][1] - my) * s]
      const cen = names.reduce((a, n) => [a[0] + P[n][0] / names.length, a[1] + P[n][1] / names.length], [0, 0])
      const Gm = M.geometry(figG, { color: ink, width: 4.5, fontSize: 44, labelColor: ink, font: '"Times New Roman","Noto Serif SC",serif' })
      const dirOf = (p) => {
        const a = Math.atan2(p[1] - cen[1], p[0] - cen[0])
        const dirs = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']
        return dirs[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]
      }
      const ptRec = {}
      // 不标字母的点（辅助顶点）：unlabeled: ['D', 'E']
      const quiet = new Set(Array.isArray(fig.unlabeled) ? fig.unlabeled.map(String) : [])
      const pointItem = (n, extra) => {
        if (ptRec[n]) return ptRec[n]
        if (!P[n]) throw new Error(`几何图形里没有点「${n}」（points 里先写好坐标）`)
        const g = Gm.point(P[n], quiet.has(n) ? '' : n, Object.assign({ dir: dirOf(P[n]), r: quiet.has(n) ? 0.01 : 7, color: pal.gold, dist: 34 }, extra))
        g.setAttribute('opacity', 0)
        ptRec[n] = addItem(n, { kind: 'point', fade: [g], line: [], pts: [n] })
        return ptRec[n]
      }
      for (const raw of fig.items || []) {
        if (!raw || typeof raw !== 'object') continue
        const kind = String(raw.kind || 'seg')
        const col = colorOf(raw.color, ink)
        const st = { stroke: col }
        if (kind === 'point') {
          const r = pointItem(raw.p || raw.id, raw.dir ? { dir: raw.dir } : {})
          if (raw.id && raw.id !== raw.p) items.set(raw.id, r)
          continue
        }
        if (kind === 'seg' || kind === 'dash') {
          const a = raw.a
          const b = raw.b
          if (!P[a] || !P[b]) throw new Error(`线段 ${a}${b}：点没定义`)
          const ln = kind === 'dash' || raw.dash ? Gm.dashed(P[a], P[b], st) : Gm.segment(P[a], P[b], st)
          const fade = []
          if (raw.label) {
            const m = [(P[a][0] + P[b][0]) / 2, (P[a][1] + P[b][1]) / 2]
            const dx = P[b][0] - P[a][0]
            const dy = P[b][1] - P[a][1]
            const L = Math.hypot(dx, dy) || 1
            let nx = -dy / L
            let ny = dx / L
            if ((m[0] - cen[0]) * nx + (m[1] - cen[1]) * ny < 0) (nx = -nx), (ny = -ny)
            const t = Gm.label([m[0] + nx * 40, m[1] + ny * 40], String(raw.label), { color: colorOf(raw.labelColor, pal.gold), size: 40, italic: false })
            t.setAttribute('font-family', '"Noto Sans SC",sans-serif')
            t.setAttribute('font-weight', '700')
            t.setAttribute('opacity', 0)
            fade.push(t)
          }
          addItem(raw.id || a + b, { kind, line: [ln], fade, pts: [a, b], color: col })
          continue
        }
        if (kind === 'poly') {
          const ps = (raw.pts || []).map(String)
          for (const p of ps) if (!P[p]) throw new Error(`多边形里的点「${p}」没定义`)
          const fill = raw.fill ? colorOf(raw.fill === true ? 'accent' : raw.fill, pal.accent) : 'none'
          const el = Gm.polygon(ps.map((p) => P[p]), { stroke: col, fill, 'fill-opacity': raw.fill ? 0.22 : null })
          addItem(raw.id || ps.join(''), { kind, line: [el], fade: [], pts: ps, color: col })
          continue
        }
        if (kind === 'angle' || kind === 'right') {
          const [a, at, b] = [raw.a, raw.at, raw.b]
          if (!P[a] || !P[at] || !P[b]) throw new Error(`角 ${a}${at}${b}：点没定义`)
          const g = kind === 'right' ? Gm.right(P[a], P[at], P[b], { color: colorOf(raw.color, pal.soft) }) : Gm.angle(P[a], P[at], P[b], { r: num(raw.r, 48), color: colorOf(raw.color, pal.accent), label: raw.label ? String(raw.label) : null, fill: raw.fill === false ? null : colorOf(raw.color, pal.accent) + '33' })
          const fade = [...g.querySelectorAll ? g.querySelectorAll('text') : []]
          fade.forEach((t) => t.setAttribute('opacity', 0))
          const lines = g.tagName === 'path' ? [g] : [...g.querySelectorAll('path')]
          addItem(raw.id || `${kind}${a}${at}${b}`, { kind, line: lines, fade, pts: [a, at, b] })
          continue
        }
        if (kind === 'circle') {
          if (!P[raw.c]) throw new Error(`圆心「${raw.c}」没定义`)
          const el = Gm.circle(P[raw.c], num(raw.r, 1) * s, st)
          addItem(raw.id || `circle${raw.c}`, { kind, line: [el], fade: [], pts: [raw.c], color: col })
          continue
        }
        if (kind === 'ticks') {
          const g = Gm.ticks(P[raw.a], P[raw.b], num(raw.n, 1), { color: colorOf(raw.color, pal.accent) })
          addItem(raw.id || `ticks${raw.a}${raw.b}`, { kind, line: [...g.querySelectorAll('line')], fade: [], pts: [] })
          continue
        }
        if (kind === 'label') {
          const p = Array.isArray(raw.at) ? [cx + (raw.at[0] - mx) * s, cy - (raw.at[1] - my) * s] : P[raw.at]
          const t = Gm.label(p, String(raw.text || ''), { color: colorOf(raw.color, pal.accent), size: num(raw.size, 40), italic: false })
          t.setAttribute('font-family', '"Noto Sans SC",sans-serif')
          t.setAttribute('font-weight', '700')
          t.setAttribute('opacity', 0)
          addItem(raw.id || `label${items.size}`, { kind, line: [], fade: [t], pts: [] })
          continue
        }
        notes.push(`几何图形不认识 kind「${kind}」（有 seg / dash / poly / angle / right / circle / ticks / point / label）`)
      }
      // 每个点都有一个点元素（用到它的线画出来时一起出现）
      for (const n of names) pointItem(n)
      return
    }
    if (type === 'plane') {
      const xr = Array.isArray(fig.x) ? fig.x.map(Number) : [-5, 5]
      const yr = Array.isArray(fig.y) ? fig.y.map(Number) : [-5, 5]
      const P = M.plane(figG, { x: xr, y: yr, box: [FIG_BOX.x + 30, FIG_BOX.y + 20, FIG_BOX.w - 60, FIG_BOX.h - 60], grid: fig.grid === false ? 0 : num(fig.grid, 1), ticks: num(fig.ticks, 1), equal: fig.equal === true, axisColor: pal.ink, gridColor: 'rgba(255,220,225,.09)', labelColor: pal.soft, fontSize: 26 })
      const axesRec = addItem('axes', { kind: 'axes', line: [...P.axes.querySelectorAll('line,path')], fade: [P.labelsEl, P.gridEl], pts: [] })
      P.labelsEl.setAttribute('opacity', 0)
      P.gridEl.setAttribute('opacity', 0)
      ensureAxes.push(axesRec)
      const tones = [pal.accent, pal.gold, pal.mint, pal.petal2]
      let tone = 0
      for (const raw of fig.items || []) {
        if (!raw || typeof raw !== 'object') continue
        const kind = String(raw.kind || 'fn')
        const col = colorOf(raw.color, null)
        if (kind === 'fn') {
          const f = compileExpr(raw.expr)
          const c = col || tones[tone++ % tones.length]
          const pl = P.plot(f, { color: c, width: 5.5, domain: Array.isArray(raw.domain) ? raw.domain.map(Number) : xr })
          const fade = []
          if (raw.label) {
            // 标签放在函数在右端附近还在画面里的地方
            let lx = xr[1] - (xr[1] - xr[0]) * 0.12
            for (let i = 0; i < 40; i++) {
              const y = f(lx)
              if (Number.isFinite(y) && y > yr[0] && y < yr[1]) break
              lx -= (xr[1] - xr[0]) / 50
            }
            const ly = f(lx)
            const t = P.label(lx, Number.isFinite(ly) ? ly : yr[1], String(raw.label), { color: c, size: 34, anchor: 'end', dx: -14, dy: -30, weight: 700, italic: true })
            t.setAttribute('font-family', '"Times New Roman","Noto Serif SC",serif')
            t.setAttribute('opacity', 0)
            fade.push(t)
          }
          addItem(raw.id || `fn${items.size}`, { kind, line: [pl.el], fade, pts: [], color: c, plane: true })
          continue
        }
        if (kind === 'pt') {
          const p = P.point(num(raw.x, 0), num(raw.y, 0), { color: col || pal.gold, stroke: pal.bg1, label: raw.label ? String(raw.label) : null, dir: raw.dir || 'ne', size: 32 })
          p.el.setAttribute('opacity', 0)
          if (p.label) p.label.setAttribute('font-family', '"Times New Roman","Noto Serif SC",serif')
          addItem(raw.id || `pt${items.size}`, { kind, line: [], fade: [p.el], pts: [], plane: true })
          continue
        }
        if (kind === 'line' || kind === 'seg') {
          const ln = (kind === 'line' ? P.line : P.segment).call(P, raw.a.map(Number), raw.b.map(Number), { color: col || pal.soft, width: 4, dash: raw.dash ? '12 10' : null })
          addItem(raw.id || `${kind}${items.size}`, { kind, line: [ln.el], fade: [], pts: [], color: col || pal.soft, plane: true })
          continue
        }
        if (kind === 'area') {
          const ar = P.area(compileExpr(raw.expr), num(raw.a, 0), num(raw.b, 1), { color: col || pal.accent, opacity: 0.3 })
          ar.el.setAttribute('opacity', 0)
          addItem(raw.id || `area${items.size}`, { kind, line: [], fade: [ar.el], pts: [], plane: true })
          continue
        }
        if (kind === 'drop') {
          const g = P.dropLines(num(raw.x, 0), num(raw.y, 0), { color: col || pal.soft })
          const el = g && g.el ? g.el : g
          if (el && el.setAttribute) el.setAttribute('opacity', 0)
          addItem(raw.id || `drop${items.size}`, { kind, line: [], fade: el ? [el] : [], pts: [], plane: true })
          continue
        }
        if (kind === 'tangent') {
          const tg = P.tangent(compileExpr(raw.expr), num(raw.x0, 0), { color: col || pal.mint, length: num(raw.length, 3) })
          tg.el.setAttribute('opacity', 0)
          addItem(raw.id || `tangent${items.size}`, { kind, line: [], fade: [tg.el], pts: [], plane: true })
          continue
        }
        notes.push(`坐标系不认识 kind「${kind}」（有 fn / pt / line / seg / area / drop / tangent）`)
      }
      return
    }
    if (type === 'numberline') {
      const min = num(fig.min, -5)
      const max = num(fig.max, 5)
      const step = num(fig.step, 1)
      const x0 = FIG_BOX.x + 40
      const x1 = FIG_BOX.x + FIG_BOX.w - 40
      const y = FIG_BOX.y + FIG_BOX.h * 0.56
      const toPx = (v) => x0 + ((v - min) / (max - min)) * (x1 - x0)
      const axis = svgEl('g', {}, figG)
      const labs = svgEl('g', { opacity: 0 }, figG)
      const lines = [svgEl('line', { x1: x0 - 20, y1: y, x2: x1 + 30, y2: y, stroke: pal.ink, 'stroke-width': 4, 'stroke-linecap': 'round' }, axis), svgEl('path', { d: `M${x1 + 14} ${y - 12} L${x1 + 32} ${y} L${x1 + 14} ${y + 12}`, fill: 'none', stroke: pal.ink, 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, axis)]
      for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) {
        const px = toPx(v)
        lines.push(svgEl('line', { x1: px, y1: y - 12, x2: px, y2: y + 12, stroke: pal.ink, 'stroke-width': 3 }, axis))
        const t = svgEl('text', { x: px, y: y + 50, 'text-anchor': 'middle', 'font-size': 32, fill: pal.soft, 'font-family': '"Noto Sans SC",sans-serif' }, labs)
        t.textContent = String(Number(v.toFixed(6))).replace('-', '−')
      }
      ensureAxes.push(addItem('axes', { kind: 'axes', line: lines, fade: [labs], pts: [] }))
      for (const raw of fig.items || []) {
        if (!raw || typeof raw !== 'object') continue
        const kind = String(raw.kind || 'pt')
        const col = colorOf(raw.color, pal.gold)
        if (kind === 'pt') {
          const g = svgEl('g', { opacity: 0 }, figG)
          svgEl('circle', { cx: toPx(num(raw.v, 0)), cy: y, r: 11, fill: raw.open ? pal.bg1 : col, stroke: col, 'stroke-width': 4 }, g)
          if (raw.label) {
            const t = svgEl('text', { x: toPx(num(raw.v, 0)), y: y - 34, 'text-anchor': 'middle', 'font-size': 36, 'font-weight': 700, fill: col, 'font-family': '"Noto Sans SC",sans-serif' }, g)
            t.textContent = String(raw.label)
          }
          addItem(raw.id || `pt${items.size}`, { kind, line: [], fade: [g], pts: [] })
          continue
        }
        if (kind === 'jump') {
          const a = toPx(num(raw.a, 0))
          const b = toPx(num(raw.b, 1))
          const h = Math.min(160, Math.abs(b - a) * 0.45 + 30)
          const side = raw.side === 'below' ? 1 : -1
          const path = svgEl('path', { d: `M${a} ${y - 6 * -side} Q${(a + b) / 2} ${y + side * h * 1.6} ${b} ${y - 6 * -side}`, fill: 'none', stroke: col, 'stroke-width': 4, 'stroke-linecap': 'round' }, figG)
          const head = svgEl('path', { d: `M${b - 14 * Math.sign(b - a)} ${y + side * 18} L${b} ${y + side * 4} L${b + 4 * Math.sign(b - a)} ${y + side * 24}`, fill: 'none', stroke: col, 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, figG)
          const fade = []
          if (raw.label) {
            const t = svgEl('text', { x: (a + b) / 2, y: y + side * (h * 0.8 + 26), 'text-anchor': 'middle', 'font-size': 36, 'font-weight': 700, fill: col, 'font-family': '"Noto Sans SC",sans-serif', opacity: 0 }, figG)
            t.textContent = String(raw.label)
            fade.push(t)
          }
          addItem(raw.id || `jump${items.size}`, { kind, line: [path, head], fade, pts: [] })
          continue
        }
        if (kind === 'range') {
          const a = toPx(num(raw.a, 0))
          const b = toPx(num(raw.b, 1))
          const ln = svgEl('line', { x1: a, y1: y, x2: b, y2: y, stroke: colorOf(raw.color, pal.accent), 'stroke-width': 12, 'stroke-linecap': 'round', opacity: 0.85 }, figG)
          addItem(raw.id || `range${items.size}`, { kind, line: [ln], fade: [], pts: [] })
          continue
        }
        notes.push(`数轴不认识 kind「${kind}」（有 pt / jump / range）`)
      }
      return
    }
    if (type === 'bars') {
      const rows = Array.isArray(fig.rows) ? fig.rows : []
      if (!rows.length) throw new Error('线段图要写 rows：[{ id, label, parts:[{ v, label }] }]')
      const sums = rows.map((r) => (r.parts || []).reduce((a, p) => a + Math.max(0, num(p.v, 1)), 0))
      const labelW = 150
      const x0 = FIG_BOX.x + labelW
      const usable = FIG_BOX.w - labelW - 30
      const unit = usable / Math.max(1e-6, ...sums)
      const rowH = Math.min(150, (FIG_BOX.h - 80) / rows.length)
      const top = FIG_BOX.y + (FIG_BOX.h - rowH * rows.length) / 2
      const rowPos = {}
      rows.forEach((r, ri) => {
        const y = top + ri * rowH + rowH / 2
        const lines = []
        const fade = []
        const lab = svgEl('text', { x: x0 - 26, y, 'text-anchor': 'end', 'dominant-baseline': 'central', 'font-size': 38, 'font-weight': 700, fill: pal.ink, 'font-family': '"Noto Sans SC",sans-serif', opacity: 0 }, figG)
        lab.textContent = String(r.label || '')
        fade.push(lab)
        let x = x0
        const segX = [x0]
        const col = colorOf(r.color, ri % 2 ? pal.gold : pal.accent)
          ; (r.parts || []).forEach((p) => {
            const w = Math.max(0, num(p.v, 1)) * unit
            const rect = svgEl('rect', { x, y: y - 22, width: w, height: 44, rx: 4, fill: col, 'fill-opacity': p.empty ? 0 : 0.2, stroke: col, 'stroke-width': 4, 'stroke-dasharray': p.dash ? '10 8' : null }, figG)
            lines.push(rect)
            if (p.label) {
              const t = svgEl('text', { x: x + w / 2, y: y + 2, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 30, 'font-weight': 700, fill: pal.ink, 'font-family': '"Noto Sans SC",sans-serif', opacity: 0 }, figG)
              t.textContent = String(p.label)
              fade.push(t)
            }
            x += w
            segX.push(x)
          })
        rowPos[r.id || `r${ri + 1}`] = { y, segX }
        addItem(r.id || `r${ri + 1}`, { kind: 'row', line: lines, fade, pts: [] })
      })
      for (const raw of fig.items || []) {
        if (!raw || raw.kind !== 'brace') {
          if (raw) notes.push(`线段图不认识 kind「${raw.kind}」（有 brace）`)
          continue
        }
        const rp = rowPos[raw.row] || Object.values(rowPos)[0]
        const a = rp.segX[clamp(num(raw.from, 0), 0, rp.segX.length - 1)]
        const b = rp.segX[clamp(num(raw.to, rp.segX.length - 1), 0, rp.segX.length - 1)]
        const side = raw.side === 'top' ? -1 : 1
        const y = rp.y + side * 34
        const d = 18 * side
        const m = (a + b) / 2
        const col = colorOf(raw.color, pal.soft)
        const path = svgEl('path', { d: `M${a} ${y} Q${a} ${y + d} ${a + 16} ${y + d} L${m - 16} ${y + d} Q${m} ${y + d} ${m} ${y + d * 2} Q${m} ${y + d} ${m + 16} ${y + d} L${b - 16} ${y + d} Q${b} ${y + d} ${b} ${y}`, fill: 'none', stroke: col, 'stroke-width': 3.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, figG)
        const fade = []
        if (raw.label) {
          const t = svgEl('text', { x: m, y: y + d * 2 + side * 28, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 34, 'font-weight': 700, fill: colorOf(raw.labelColor, pal.gold), 'font-family': '"Noto Sans SC",sans-serif', opacity: 0 }, figG)
          t.textContent = String(raw.label)
          fade.push(t)
        }
        addItem(raw.id || `brace${items.size}`, { kind: 'brace', line: [path], fade, pts: [] })
      }
      return
    }
    throw new Error(`figure.type 不认识「${type}」（有 geometry / plane / numberline / bars）`)
  }

  // 所有要画的线先藏起来（画出来时 drawIn 再显出）
  for (const rec of items.values()) for (const n of rec.line) n.style.visibility = 'hidden'
  const shown = new Set()
  /** 画出一个图形元素（用到的点、坐标轴一起） */
  const showItem = (id, at, dur = 0.9) => {
    const rec = items.get(id)
    if (!rec) {
      notes.push(`图形里没有 id「${id}」（有：${[...items.keys()].join(' / ')}）`)
      return at
    }
    let t = at
    if (rec.kind !== 'axes') for (const ax of ensureAxes) if (!shown.has('axes')) t = showItem('axes', t, 0.8) - 0.3
    if (shown.has(id)) return t
    shown.add(id)
    if (rec.line.length) M.drawIn(tl, rec.line, { at: t, duration: dur, stagger: rec.line.length > 1 ? Math.min(0.12, 0.6 / rec.line.length) : 0 })
    rec.fade.forEach((n, i) => tl.to(n, { attr: { opacity: 1 }, duration: 0.45, immediateRender: false }, t + dur * 0.6 + i * 0.06))
    for (const p of rec.pts || []) if (p !== id && items.has(p) && !shown.has(p) && items.get(p).kind === 'point') showItem(p, t + 0.1, 0.4)
    return t + dur
  }
  const hiOn = new Map()
  const highlight = (id, at, until) => {
    const rec = items.get(id)
    if (!rec) {
      notes.push(`高亮的图形 id「${id}」不存在`)
      return
    }
    const targets = [...rec.line]
    for (const n of targets) {
      const sw = parseFloat(n.getAttribute('stroke-width') || '4')
      const col = n.getAttribute('stroke') || pal.ink
      tl.to(n, { attr: { stroke: pal.accent, 'stroke-width': sw * 1.7 }, duration: 0.35, ease: 'power2.out', immediateRender: false }, at)
      tl.to(n, { attr: { stroke: col, 'stroke-width': sw }, duration: 0.45, ease: 'power2.inOut', immediateRender: false }, Math.max(at + 0.6, until))
    }
    for (const n of rec.fade) {
      tl.to(n, { scale: 1.18, transformOrigin: '50% 50%', duration: 0.3, yoyo: true, repeat: 1, ease: 'power2.out', immediateRender: false }, at)
    }
    // 点亮的那一刻一圈光
    const bb = (() => {
      try {
        const g = svgEl('g', {}, figG)
        for (const n of [...rec.line, ...rec.fade]) g.appendChild(n.cloneNode(true))
        const b = g.getBBox()
        g.remove()
        return b
      } catch (e) {
        return null
      }
    })()
    if (bb && bb.width + bb.height > 0) {
      const ring = svgEl('ellipse', { cx: bb.x + bb.width / 2, cy: bb.y + bb.height / 2, rx: bb.width / 2 + 30, ry: bb.height / 2 + 30, fill: 'none', stroke: pal.accent, 'stroke-width': 4, opacity: 0 }, fxG)
      tl.fromTo(ring, { attr: { opacity: 0.9 }, scale: 0.85, transformOrigin: '50% 50%' }, { attr: { opacity: 0 }, scale: 1.15, duration: 0.9, ease: 'power2.out', immediateRender: false }, at)
    }
    hiOn.set(id, until)
  }
  const hideItem = (id, at) => {
    const rec = items.get(id)
    if (!rec) return
    for (const n of [...rec.line, ...rec.fade]) tl.to(n, { opacity: 0, duration: 0.4, immediateRender: false }, at)
  }

  // ── 时间线：一拍一拍排 ──
  const firstBoard = beats.findIndex((b) => b.type === 'board' || b.type === 'problem')
  let figVisible = false
  let card = null
  let label = null
  let col = null // 当前的公式栏
  const cols = []
  const FX = { right: { x: 1000, w: 820 }, wide: { x: 360, w: 1200 } }
  const COL_TOP = 300
  const COL_BOTTOM = 870
  let answerBox = null
  let tipBox = null
  let titleBox = null

  const setDeco = (op, at, dur = 0.8) => tl.to(decoG, { opacity: op, duration: dur, ease: 'power2.inOut', immediateRender: false }, at)
  const showFig = (at) => {
    if (figVisible || !fig) return
    figVisible = true
    tl.to(figG, { attr: { opacity: 1 }, duration: 0.01, immediateRender: false }, at)
  }
  const clearCol = (at) => {
    if (!col) return
    // 整栏淡出用外层（内层 g 的 y 是「超出栏底往上推」在用）
    tl.to(col.outer, { opacity: 0, duration: 0.45, ease: 'power2.in', immediateRender: false }, at)
    col.notes.forEach((n) => tl.to(n, { opacity: 0, duration: 0.35, immediateRender: false }, at))
    col = null
  }
  const dropCard = (at) => {
    if (!card) return
    tl.to(card, { opacity: 0, y: -40, duration: 0.45, ease: 'power2.in', immediateRender: false }, at)
    card = null
  }
  const dropLabel = (at) => {
    if (!label) return
    tl.to(label, { opacity: 0, x: -30, duration: 0.35, immediateRender: false }, at)
    label = null
  }
  const newCol = (wide) => {
    const g = svgEl('g', {}, boardG)
    const clipId = `skcol${cols.length}`
    const defs = svgEl('defs', {}, board)
    const cp = svgEl('clipPath', { id: clipId }, defs)
    const area = wide ? FX.wide : FX.right
    svgEl('rect', { x: area.x - 40, y: COL_TOP - 50, width: area.w + 120, height: COL_BOTTOM - COL_TOP + 90 }, cp)
    const outer = svgEl('g', { 'clip-path': `url(#${clipId})` }, boardG)
    outer.appendChild(g)
    const c = { g, outer, wide, area, y: COL_TOP, shift: 0, lines: [], notes: [] }
    cols.push(c)
    return c
  }

  for (const [bi, b] of beats.entries()) {
    const at = num(b.at, 0)
    const end = Math.max(at + 0.5, num(b.end, at + 4))
    const dur = end - at
    const type = String(b.type || 'board')
    // 镜头之间：旧的收走（下一拍开头）
    if (type !== 'board') dropLabel(at)

    if (type === 'title') {
      sprays.forEach((sp, i) => {
        tl.fromTo(sp.grow, { attr: { r: 0 } }, { attr: { r: sp.reach }, duration: 1.8, ease: 'power2.out', immediateRender: true }, at + 0.1 + i * 0.25)
        sp.blooms.forEach((bl, j) => {
          const t = at + 0.5 + i * 0.25 + (bl.dist / sp.reach) * 1.5 + hash(j + i * 40) * 0.25
          tl.fromTo(bl.inner, { scale: 0, rotation: -40, transformOrigin: '0 0' }, { scale: 1, rotation: 0, duration: 0.6, ease: 'back.out(2.2)', immediateRender: true }, t)
        })
      })
      sfx('magic-shimmer', at + 0.7, -14)
      titleBox = div('sk-title', ui)
      const titleText = String(b.title || meta.title || '')
      const chars = [...titleText].map((c) => `<span>${esc(c)}</span>`).join('')
      titleBox.innerHTML = `${meta.grade || meta.topic ? `<div class="kick">${esc([meta.grade, meta.topic].filter(Boolean).join(' · '))}</div>` : ''}<div class="big sk-serif">${chars}</div>${b.sub ? `<div class="sub">${esc(b.sub)}</div>` : ''}`
      const big = titleBox.querySelector('.big')
      // 长标题缩字号：一行最多占 1500 像素
      big.style.fontSize = `${Math.round(clamp(1500 / Math.max(1, [...titleText].length), 64, 112))}px`
      const kick = titleBox.querySelector('.kick')
      if (kick) tl.from(kick, { opacity: 0, y: 20, duration: 0.5, immediateRender: true }, at + 0.9)
      sfx('title-hit', at + 1.3, -12)
      // 毛笔下划线：量好标题的实际宽度和底边再画（建场景时量，动画进行中不读布局）
      const sr = stage.getBoundingClientRect()
      const br = big.getBoundingClientRect()
      const kk = sr.width / W || 1
      const bw = Math.min(1560, (([...big.querySelectorAll('span')].reduce((a, s) => a + s.getBoundingClientRect().width, 0)) / kk) + 40)
      const by = (br.bottom - sr.top) / kk + 14
      const brush = svgEl('path', { d: `M${W / 2 - bw / 2} ${by + 6} C${W / 2 - bw / 4} ${by - 8} ${W / 2 + bw / 4} ${by + 12} ${W / 2 + bw / 2} ${by - 4}`, fill: 'none', stroke: pal.accent, 'stroke-width': 12, 'stroke-linecap': 'round', opacity: 0.85 }, fxG)
      tl.from(titleBox.querySelectorAll('.big span'), { opacity: 0, y: 50, scale: 0.8, duration: 0.55, stagger: 0.07, ease: 'back.out(2)', immediateRender: true }, at + 1.15)
      M.drawIn(tl, brush, { at: at + 1.7, duration: 0.7 })
      const sub = titleBox.querySelector('.sub')
      if (sub) tl.from(sub, { opacity: 0, y: 24, duration: 0.6, immediateRender: true }, at + 2.1)
      // 收：标题飞走，枝条变暗一点，页眉出现
      const out = end - 0.45
      tl.to(titleBox, { opacity: 0, y: -50, duration: 0.45, ease: 'power2.in', immediateRender: false }, out)
      tl.to(brush, { opacity: 0, duration: 0.4, immediateRender: false }, out)
      continue
    }
    // 标题之后页眉一直在（收尾时收走）
    if (type !== 'outro' && head.style.display !== 'none' && !head.__on) {
      head.__on = true
      tl.fromTo(head, { opacity: 0, y: -20 }, { opacity: 1, y: 0, duration: 0.5, immediateRender: false }, at)
    }
    if (bi === firstBoard) setDeco(0.55, at)

    if (type === 'problem') {
      clearCol(at)
      dropCard(at)
      const hasFig = !!fig && b.figure !== false
      const { html, marks } = problemHTML(b.text, b.marks)
      card = div('sk-card', ui)
      if (hasFig) Object.assign(card.style, { left: '990px', top: '200px', width: '840px' })
      else Object.assign(card.style, { left: '260px', top: '220px', width: '1400px' })
      card.innerHTML = `<div class="seal sk-serif">题</div><div class="txt">${html}</div>${b.ask ? `<div class="ask">${richHTML(b.ask)}</div>` : ''}`
      tl.fromTo(card, { opacity: 0, y: 40, scale: 0.96 }, { opacity: 1, y: 0, scale: 1, duration: 0.6, immediateRender: true }, at + 0.15)
      sfx('page', at + 0.2, -12)
      const chs = [...card.querySelectorAll('.txt .ch')]
      const span = clamp(chs.length * 0.03, 0.8, Math.max(0.8, dur * 0.45))
      tl.from(chs, { opacity: 0, y: 8, duration: 0.25, stagger: span / Math.max(1, chs.length), ease: 'power1.out', immediateRender: true }, at + 0.5)
      const ask = card.querySelector('.ask')
      if (ask) tl.from(ask, { opacity: 0, x: -20, duration: 0.5, immediateRender: true }, at + 0.5 + span)
      marks.forEach((m, i) => {
        const node = card.querySelector(`[data-mk="${i}"] .sk-mk, .sk-mk[data-mk="${i}"]`) || card.querySelector(`[data-mk="${i}"]`)
        if (!node) return
        const t = clamp(num(m.at, at + 0.8 + span + i * 0.6), at + 0.6, end - 0.3)
        tl.fromTo(node, { '--k': 0 }, { '--k': 1, duration: 0.45, ease: 'power2.out', immediateRender: true }, t)
        tl.to(node, { color: pal.gold, duration: 0.3, immediateRender: false }, t)
        sfx('tap', t, -16)
      })
      if (hasFig) {
        showFig(at)
        let t = at + 0.6
        const ids = Array.isArray(b.show) && b.show.length ? b.show.map((x) => (typeof x === 'string' ? { id: x } : x)) : [...items.keys()].filter((id) => items.get(id).kind !== 'point' && items.get(id).kind !== 'axes').map((id) => ({ id }))
        for (const it of ids) {
          const tt = Number.isFinite(it.at) ? it.at : t
          t = Math.max(t, showItem(String(it.id), tt, 0.7) - 0.35)
        }
      }
      continue
    }

    if (type === 'board') {
      dropCard(at)
      if (b.clear) clearCol(at)
      // 图形
      const hasFigWork = (Array.isArray(b.show) && b.show.length) || (Array.isArray(b.hi) && b.hi.length) || figVisible
      if (fig && hasFigWork) showFig(at)
      let ft = at + 0.3
      for (const raw of Array.isArray(b.show) ? b.show : []) {
        const it = typeof raw === 'string' ? { id: raw } : raw
        const t = Number.isFinite(it.at) ? it.at : ft
        ft = Math.max(ft, showItem(String(it.id), t, 0.8) - 0.3)
      }
      for (const raw of Array.isArray(b.hi) ? b.hi : []) {
        const it = typeof raw === 'string' ? { id: raw } : raw
        const t = Number.isFinite(it.at) ? it.at : at + 0.6
        if (!shown.has(String(it.id))) showItem(String(it.id), t - 0.4, 0.5)
        highlight(String(it.id), t, end - 0.4)
        sfx('bling', t, -18)
      }
      for (const raw of Array.isArray(b.hide) ? b.hide : []) {
        const it = typeof raw === 'string' ? { id: raw } : raw
        hideItem(String(it.id), Number.isFinite(it.at) ? it.at : at + 0.2)
      }
      // 步骤标题
      if (b.label) {
        dropLabel(at)
        const wide = !fig
        label = div('sk-label', ui, `<span class="ic">${bloomIcon(pal)}</span><span>${esc(b.label)}</span>`)
        Object.assign(label.style, wide ? { left: `${FX.wide.x}px`, top: '200px' } : { left: `${FX.right.x}px`, top: '200px' })
        const lt = Number.isFinite(b.labelAt) ? b.labelAt : at + 0.1
        tl.fromTo(label, { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.5, immediateRender: true }, lt)
        sfx('swipe-text', lt + 0.1, -16)
      }
      // 公式
      const lines = Array.isArray(b.lines) ? b.lines : []
      let lt = at + 0.5
      for (const [li, line] of lines.entries()) {
        if (!line || !line.tex) continue
        const wantWide = !fig
        if (!col || col.wide !== wantWide) {
          clearCol(at)
          col = newCol(wantWide)
        }
        const t = clamp(Number.isFinite(line.at) ? line.at : lt, at + 0.2, end - 0.6)
        const size = num(line.size, 66)
        const ax = col.wide ? W / 2 : col.area.x
        const prev = col.lines[col.lines.length - 1]
        let f
        try {
          if (line.morph && prev) {
            f = await M.tex(col.g, line.tex, { size, color: pal.ink, x: ax, y: prev.y, align: col.wide ? 'center' : 'left', valign: 'top', hidden: true })
            M.transform(tl, prev.f, f, { at: t, duration: 1.0 })
            sfx('whoosh-soft', t + 0.3, -18)
            prev.replacedBy = f
            col.lines.push({ f, y: prev.y, h: f.height, morph: true })
          } else {
            const y = col.y
            f = await M.tex(col.g, line.tex, { size, color: pal.ink, x: ax, y, align: col.wide ? 'center' : 'left', valign: 'top', hidden: true })
            const wd = clamp(0.35 + f.glyphs.length * 0.045, 0.6, 1.8)
            f.write(tl, { at: t, duration: wd, stroke: 2 })
            sfx('swipe-text', t + 0.05, -18)
            col.lines.push({ f, y, h: f.height })
            col.y = y + f.height + num(line.gap, 36)
            // 超出栏底：整栏往上推
            const over = col.y - COL_BOTTOM
            if (over > col.shift) {
              col.shift = over
              tl.to(col.g, { y: -over, duration: 0.6, ease: 'power2.inOut', immediateRender: false }, t - 0.3)
              col.notes.forEach((n) => tl.to(n, { y: -over, duration: 0.6, ease: 'power2.inOut', immediateRender: false }, t - 0.3))
            }
          }
        } catch (e) {
          notes.push(`第 ${bi + 1} 拍第 ${li + 1} 行公式没排出来：${e.message}`)
          continue
        }
        // 旁注（手写字）
        if (line.note) {
          const n = div('sk-note sk-hand', ui, esc(line.note))
          const rec = col.lines[col.lines.length - 1]
          const fitsRight = !col.wide && col.area.x + f.width + 40 + String(line.note).length * 44 < W - 60
          const nx = col.wide ? W / 2 + f.width / 2 + 36 : fitsRight ? col.area.x + f.width + 36 : col.area.x + 20
          const ny = fitsRight || col.wide ? rec.y + f.height / 2 - 30 : rec.y + f.height + 2
          Object.assign(n.style, { left: `${nx}px`, top: `${ny}px` })
          if (!fitsRight && !col.wide) col.y += 56
          if (col.shift) gsap.set(n, { y: -col.shift })
          tl.fromTo(n, { opacity: 0, x: -16 }, { opacity: 1, x: 0, duration: 0.45, immediateRender: true }, t + 0.7)
          col.notes.push(n)
        }
        // 圈注：box / underline / color / flash / cancel
        for (const mk of Array.isArray(line.mark) ? line.mark : []) {
          const mt = Number.isFinite(mk.at) ? mk.at : t + 1.2
          const kind = String(mk.kind || 'box')
          const part = mk.part
          if (kind === 'underline') f.underline(tl, part, { at: mt, color: pal.accent, width: 5 })
          else if (kind === 'color') f.color(tl, part, colorOf(mk.color, pal.gold), { at: mt })
          else if (kind === 'flash') f.flash(tl, part, { at: mt, color: pal.gold })
          else if (kind === 'cancel') {
            const list = f.part(part)
            if (list.length) {
              let ln = null
              const p = { k: 0 }
              tl.to(p, {
                k: 1, duration: 0.4, ease: 'power2.out', immediateRender: false,
                onStart: () => {
                  if (ln) return
                  const r = f._overlayRect(list, 4)
                  const px = 1 / f.scale
                  ln = svgEl('line', { x1: r.x, y1: r.y + r.h, x2: r.x, y2: r.y + r.h, stroke: pal.red, 'stroke-width': 6 * px, 'stroke-linecap': 'round' }, f.el)
                  ln.__r = r
                },
                onUpdate: () => {
                  if (!ln) return
                  ln.setAttribute('x2', ln.__r.x + ln.__r.w * p.k)
                  ln.setAttribute('y2', ln.__r.y + ln.__r.h - ln.__r.h * p.k)
                }
              }, mt)
            }
          } else f.box(tl, part, { at: mt, color: colorOf(mk.color, pal.gold), width: 4 })
          sfx(kind === 'cancel' ? 'swipe' : 'tap', mt, -16)
        }
        lt = t + 1.6
      }
      continue
    }

    if (type === 'answer') {
      dropCard(at)
      dropLabel(at)
      tl.to(boardG, { opacity: 0.16, duration: 0.6, ease: 'power2.inOut', immediateRender: false }, at)
      cols.forEach((c) => c.notes.forEach((n) => tl.to(n, { opacity: 0.16, duration: 0.6, immediateRender: false }, at)))
      answerBox = div('sk-ans', ui)
      const isTex = !!b.tex
      answerBox.innerHTML = `<div class="seal sk-serif">答</div><div class="cap">${esc(b.caption || '答案')}</div><div class="body">${isTex ? '' : richHTML(b.text || '')}</div>`
      const ta = Number.isFinite(b.revealAt) ? b.revealAt : at + 0.4
      // 卡片宽度跟着内容走，水平居中
      gsap.set(answerBox, { xPercent: -50 })
      tl.fromTo(answerBox, { opacity: 0, scale: 0.86, y: 30 }, { opacity: 1, scale: 1, y: 0, duration: 0.6, ease: 'back.out(1.8)', immediateRender: true }, ta)
      tl.fromTo(answerBox.querySelector('.seal'), { opacity: 0, scale: 2.2, rotation: -40 }, { opacity: 1, scale: 1, rotation: -12, duration: 0.45, ease: 'power3.in', immediateRender: true }, ta + 0.5)
      sfx('stamp', ta + 0.92, -10)
      if (isTex) {
        try {
          const holder = answerBox.querySelector('.body')
          const f = await M.tex(holder, b.tex, { size: num(b.size, 68), color: pal.ink, hidden: true })
          f.write(tl, { at: ta + 0.5, duration: 0.9 })
        } catch (e) {
          notes.push(`答案公式没排出来：${e.message}`)
        }
      } else tl.from(answerBox.querySelector('.body'), { opacity: 0, y: 16, duration: 0.5, immediateRender: true }, ta + 0.5)
      sfx('correct', ta + 1.2, -8)
      sfx('sparkle', ta + 1.3, -16)
      // 答案框四周开一圈花 + 花瓣炸开
      const ring = svgEl('g', {}, fxG)
      const cx = W / 2
      const cy = 470
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + 0.4
        const x = cx + Math.cos(a) * (600 + hash(i) * 40)
        const y = cy + Math.sin(a) * (220 + hash(i + 9) * 40)
        const bl = blossom(ring, x, y, 26 + hash(i + 3) * 14, hash(i + 5) * 72, pal)
        tl.fromTo(bl.inner, { scale: 0, rotation: -60, transformOrigin: '0 0' }, { scale: 1, rotation: 0, duration: 0.55, ease: 'back.out(2.4)', immediateRender: true }, ta + 1.1 + i * 0.05)
      }
      bursts.push({ t: ta + 1.15, x: cx, y: cy })
      setDeco(1, ta + 0.8)
      const out = end - 0.4
      if (beats[bi + 1]) {
        tl.to([answerBox, ring], { opacity: 0, y: -30, duration: 0.4, ease: 'power2.in', immediateRender: false }, out)
        answerBox = null
      }
      continue
    }

    if (type === 'tip') {
      tl.to(boardG, { opacity: 0, duration: 0.5, immediateRender: false }, at)
      cols.forEach((c) => c.notes.forEach((n) => tl.to(n, { opacity: 0, duration: 0.5, immediateRender: false }, at)))
      setDeco(0.6, at)
      tipBox = div('sk-tip', ui)
      const pts = Array.isArray(b.points) ? b.points : []
      tipBox.innerHTML = `<div class="hd sk-serif"><span class="ic">${bloomIcon(pal)}</span><span>${esc(b.title || '方法总结')}</span></div>` + pts.map((p, i) => `<div class="pt"><span class="no">${i + 1}</span><span>${richHTML(typeof p === 'string' ? p : p.text)}</span></div>`).join('')
      tl.from(tipBox.querySelector('.hd'), { opacity: 0, y: 30, duration: 0.5, immediateRender: true }, at + 0.2)
      sfx('swipe-text', at + 0.25, -14)
        ;[...tipBox.querySelectorAll('.pt')].forEach((n, i) => {
          const p = pts[i]
          const t = clamp(p && typeof p === 'object' && Number.isFinite(p.at) ? p.at : at + 0.8 + i * Math.max(0.8, (dur - 1.5) / Math.max(1, pts.length)), at + 0.4, end - 0.5)
          tl.from(n, { opacity: 0, x: -50, duration: 0.5, ease: 'power3.out', immediateRender: true }, t)
          sfx('pop', t, -16)
        })
      if (beats[bi + 1]) tl.to(tipBox, { opacity: 0, y: -30, duration: 0.4, ease: 'power2.in', immediateRender: false }, end - 0.4)
      continue
    }

    if (type === 'outro') {
      tl.to(boardG, { opacity: 0, duration: 0.5, immediateRender: false }, at)
      if (answerBox) tl.to(answerBox, { opacity: 0, duration: 0.4, immediateRender: false }, at)
      if (head.__on) tl.to(head, { opacity: 0, y: -20, duration: 0.4, immediateRender: false }, at)
      setDeco(1, at)
      const box = div('sk-out', ui, `<div class="big sk-serif">${esc(b.title || '你学会了吗？')}</div>${b.sub ? `<div class="sub">${esc(b.sub)}</div>` : ''}`)
      tl.from(box.querySelector('.big'), { opacity: 0, y: 40, scale: 0.9, duration: 0.6, ease: 'back.out(1.8)', immediateRender: true }, at + 0.3)
      const sub = box.querySelector('.sub')
      if (sub) tl.from(sub, { opacity: 0, y: 20, duration: 0.5, immediateRender: true }, at + 0.8)
      sfx('notify-soft', at + 0.4, -14)
      // 枝上的花再轻轻点一下头
      sprays.forEach((sp) => sp.blooms.forEach((bl, j) => {
        if (j % 3) return
        tl.to(bl.inner, { scale: 1.15, duration: 0.35, yoyo: true, repeat: 1, ease: 'sine.inOut', immediateRender: false }, at + 0.5 + hash(j) * 1.2)
      }))
      bursts.push({ t: at + 0.6, x: W / 2, y: 470, soft: true })
      continue
    }
    notes.push(`第 ${bi + 1} 拍：不认识的 type「${type}」`)
  }
  // 没有开场拍：枝条直接长好
  if (!beats.some((b) => b.type === 'title')) sprays.forEach((sp) => tl.set(sp.grow, { attr: { r: sp.reach } }, 0))
  tl.to({}, { duration: Math.max(0.1, total - tl.duration()) }, tl.duration())
  MG.add(tl)

  // 每帧：花瓣飘落 + 枝条轻轻摇
  MG.onRender((t) => {
    sprays.forEach((sp, i) => {
      const a = Math.sin(t * 0.55 + i * 1.7) * 0.6
      sp.g.setAttribute('transform', `rotate(${a.toFixed(3)} ${sp.origin[0]} ${sp.origin[1]})`)
    })
    pg.clearRect(0, 0, W, H)
    const draw = (x, y, s, rot, flip, color, alpha) => {
      pg.save()
      pg.translate(x, y)
      pg.rotate(rot)
      pg.scale(s * flip, s)
      pg.globalAlpha = alpha
      pg.fillStyle = color
      pg.fill(petalPath)
      pg.restore()
    }
    const span = H + 160
    for (const p of PET) {
      const y = ((t * p.vy + p.off * span) % span) - 80
      const x = ((p.x0 + t * 22 + Math.sin(t * 0.9 + p.ph) * p.sway) % (W + 300) + W + 300) % (W + 300) - 150
      const flip = Math.cos(t * p.flip + p.ph)
      draw(x, y, p.size, t * p.spin + p.ph, Math.abs(flip) < 0.15 ? 0.15 * Math.sign(flip || 1) : flip, p.tone, 0.78)
    }
    for (const b of bursts) {
      const dt = t - b.t
      if (dt < 0 || dt > 3.2) continue
      for (let i = 0; i < (b.soft ? 16 : 30); i++) {
        const a = hash(i + 400) * Math.PI * 2
        const v = (b.soft ? 260 : 520) * (0.5 + hash(i + 450) * 0.7)
        const x = b.x + Math.cos(a) * v * dt
        const y = b.y + Math.sin(a) * v * dt * 0.7 + 160 * dt * dt
        const s = 10 + hash(i + 500) * 12
        draw(x, y, s, dt * (3 + hash(i + 550) * 4), Math.cos(dt * 5 + i), i % 3 ? pal.petal : pal.petal2, Math.max(0, 1 - dt / 3.2))
      }
    }
  })
  for (const n of notes) MG.warn(n)
  return { tl, items, notes }
}
