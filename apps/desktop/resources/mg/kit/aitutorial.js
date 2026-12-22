/**
 * MGKit aitutorial —— 宣传展示 风格46「AI 教程」的正片：一镜一个讲解动画，跟着解说走（ES 模块，不依赖 GSAP）。
 *
 *   <div id="stage"></div>
 *   <script type="module">
 *     import { createTutorial } from 'kb-mg://lib/mg/kit/aitutorial.js'
 *     await createTutorial({ stage: '#stage', story: MG.params.story })
 *   </script>
 *
 * story（编排工具 生成，一般不用手写）：
 *   title / subtitle      教程名（右上角小字、片头卡）
 *   look: 'light'（默认，浅色明亮）| 'dark'     accent: '#ff3b6b'
 *   chapters: [{ n, title }]   全片的章节（左上角章节牌 + 进度格）
 *   t0, total             这一段在整片里从第几秒开始、整片多长（顶部细进度条按整片算）
 *   shots: [{ t, d, demo, cues?, chapter?, trans? }]   这一段的镜头（t 是段内秒数）：demo = 讲解动画（类型见 aitutorial-demos.js 的 DEMOS），
 *                         cues = demo 里各项出现的时刻（相对镜头开头，秒；按念到那个词的时刻算），chapter = 这一镜属于第几章，
 *                         trans = 进这一镜用的转场（aitutorial-trans.js 的 TRANSITIONS；不写自动挑，'none' = 硬切）
 *   sfx: true
 * 素材：MG.params.__assets 里的名字 → 地址（@showcase 开场成片、@rec:home 官网录屏…），图标走 Tabler（kb-mg://lib/icons）。
 *
 * 画面每一帧只由时间决定（MG.onRender(t)）：每一镜在 build 时把 DOM 建好，update(lt, d) 按镜头里的秒数摆样子。
 * 版面：上面 11% 是章节牌和标题，下面 17% 留给字幕（时间线上的字幕轨），中间是讲解动画 ——
 * 讲解动画摆到最后的样子量一遍，超出中间这块的整体缩进来（字幕永远不压画面里的东西）。
 * 镜头之间：十几种转场轮着用（推、侧滑、缩放穿越、甩镜头、斜切扫屏、圆形展开、翻牌、立方体、百叶窗、色条、色块圆…），
 * 镜头里画面一直在极慢地推近，背景的光斑和小图形一直在漂。
 */
import { DEMOS, preloadIcons, CSS as DEMO_CSS } from './aitutorial-demos.js'
import { applyTransition, clearTransition, makeOverlay, planTransitions, TRANS_CSS, TRANSITIONS } from './aitutorial-trans.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const clamp01 = (v) => clamp(v, 0, 1)
const seg = (t, a, b) => clamp01((t - a) / Math.max(1e-6, b - a))
const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3)
const easeInOut = (x) => {
  const t = clamp01(x)
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}
export const mk = (tag, cls, parent, html) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (html != null) e.innerHTML = html
  if (parent) parent.appendChild(e)
  return e
}
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

const FONT_DIR = 'kb-mg://lib/mg/styles/_shared/fonts/'
const FONTS = [
  ['ATInter', 'inter-500.woff2', '500'],
  ['ATInter', 'inter-600.woff2', '600'],
  ['ATInter', 'inter-700.woff2', '700'],
  ['ATInter', 'inter-800.woff2', '800'],
  ['ATInter', 'inter-900.woff2', '900'],
  ['ATSans', 'noto-sans-sc-400.woff2', '400'],
  ['ATSans', 'noto-sans-sc-500.woff2', '500'],
  ['ATSans', 'noto-sans-sc-700.woff2', '700'],
  ['ATSans', 'noto-sans-sc-900.woff2', '900'],
  ['ATMono', 'jetbrains-mono-500.woff2', '500'],
  ['ATMono', 'jetbrains-mono-600.woff2', '600']
]
async function loadFonts() {
  if (!window.FontFace || !document.fonts) return
  await Promise.all(
    FONTS.map(([fam, file, w]) =>
      new FontFace(fam, `url(${FONT_DIR}${file})`, { weight: w })
        .load()
        .then((f) => document.fonts.add(f))
        .catch(() => undefined)
    )
  )
  await document.fonts.ready
}

/**
 * 配色。卡片、浅色块、阴影、键帽、画布里的线和字都走这里的变量（讲解动画的 CSS 里不写死深色 / 浅色）。
 * 代码编辑器、终端两种窗口两套配色里都是深色的（屏幕里的屏幕，代码在深底上最好认）。
 */
const THEMES = {
  light: {
    bg0: '#edf0f7', bg1: '#ffffff', panel: '#ffffff', panel2: '#f2f4f9', line: 'rgba(15,23,42,0.09)', text: '#0f172a', muted: '#535d70', dim: '#98a2b5',
    grid: 'rgba(15,23,42,0.085)', card: '#ffffff', 'card-shadow': '0 .25rem .7rem rgba(15,23,42,.05), 0 2.2rem 5.5rem rgba(30,41,59,.11)',
    soft: 'rgba(15,23,42,.045)', soft2: 'rgba(15,23,42,.085)', ghost: 'rgba(15,23,42,.10)', ink: '#0f172a', shadow: 'rgba(30,41,59,.16)',
    'win-shadow': '0 2.6rem 6rem rgba(15,23,42,.24), 0 .4rem 1.2rem rgba(15,23,42,.08)', 'stat-a': '#0f172a', 'stat-b': '#475569',
    'key-top': '#ffffff', 'key-bot': '#eef1f6', 'key-edge': '#c7cedb', 'chip-bg': '#f1f3f8', 'chip-text': '#1f2a44', link: 'var(--accent)', dot: 'var(--accent2)',
    'title-shadow': '0 .5rem 2.4rem rgba(15,23,42,.08)', 'hot-ring': '#0f172a',
    // Codex 桌面应用的浅色界面
    'cx-bg': '#ffffff', 'cx-side': '#f7f7f8', 'cx-line': 'rgba(0,0,0,.08)', 'cx-text': '#0d0d0d', 'cx-text2': '#3f3f46', 'cx-muted': '#8e8e93',
    'cx-bubble': '#f1f1f3', 'cx-input': '#ffffff', 'cx-chip': 'rgba(0,0,0,.05)', 'cx-hover': 'rgba(0,0,0,.06)', 'cx-send': '#e4e4e7', 'cx-send-on': '#0d0d0d', 'cx-send-ink': '#ffffff',
    'cx-av': '#f1f1f3', 'cx-shadow': '0 2.6rem 6rem rgba(15,23,42,.18), 0 .4rem 1.2rem rgba(15,23,42,.06)', 'cx-box-shadow': '0 .6rem 2rem rgba(15,23,42,.08)'
  },
  dark: {
    bg0: '#05070d', bg1: '#0b1121', panel: '#0f1524', panel2: '#151d30', line: 'rgba(148,163,184,0.16)', text: '#eef2f8', muted: '#8d97ab', dim: '#56607a',
    grid: 'rgba(120,140,190,0.07)', card: 'linear-gradient(180deg,rgba(255,255,255,.065),rgba(255,255,255,.022))', 'card-shadow': '0 3rem 8rem rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.07)',
    soft: 'rgba(255,255,255,.06)', soft2: 'rgba(255,255,255,.1)', ghost: 'rgba(255,255,255,.18)', ink: '#ffffff', shadow: 'rgba(0,0,0,.5)',
    'win-shadow': '0 4rem 10rem rgba(0,0,0,.55),0 0 0 1px rgba(0,0,0,.4)', 'stat-a': '#ffffff', 'stat-b': '#b9c6e4',
    'key-top': '#273046', 'key-bot': '#151b2b', 'key-edge': '#0a0d16', 'chip-bg': '#0a0e18', 'chip-text': '#c9d4ea', link: 'color-mix(in srgb,var(--accent) 70%,#fff)', dot: '#ffffff',
    'title-shadow': '0 .6rem 3rem rgba(0,0,0,.45)', 'hot-ring': '#ffffff',
    'cx-bg': '#0d0d0f', 'cx-side': '#151517', 'cx-line': 'rgba(255,255,255,.08)', 'cx-text': '#f4f4f5', 'cx-text2': '#d4d4d8', 'cx-muted': '#71717a',
    'cx-bubble': '#26262b', 'cx-input': '#1c1c1f', 'cx-chip': 'rgba(255,255,255,.07)', 'cx-hover': 'rgba(255,255,255,.08)', 'cx-send': '#3f3f46', 'cx-send-on': '#ffffff', 'cx-send-ink': '#000000',
    'cx-av': '#ffffff', 'cx-shadow': '0 4rem 10rem rgba(0,0,0,.6)', 'cx-box-shadow': 'none'
  }
}
/** 画布讲解动画（运镜 / 球面 / 曲线）用的颜色 */
const CANVAS_PAL = {
  light: { text: '#0f172a', muted: '#5b6477', dim: '#94a0b4', faint: 'rgba(15,23,42,0.07)', line: 'rgba(15,23,42,0.22)', strong: '#0f172a', ink: '#ffffff', pool: 'rgba(255,193,120,0.32)', floor: 'rgba(15,23,42,0.06)', floorLine: 'rgba(15,23,42,0.45)', screen: '#0f172a', screenLine: 'rgba(15,23,42,0.25)' },
  dark: { text: '#ffffff', muted: '#94a3b8', dim: '#64748b', faint: 'rgba(148,163,184,0.08)', line: 'rgba(148,163,184,0.4)', strong: '#ffffff', ink: '#0b0f19', pool: 'rgba(255,244,230,0.22)', floor: 'rgba(241,237,230,0.08)', floorLine: 'rgba(241,237,230,0.6)', screen: '#05070d', screenLine: 'rgba(255,255,255,0.2)' }
}

const CORE_CSS = `
html,body{margin:0;overflow:hidden;background:var(--bg0)}
#at-root{position:absolute;left:0;top:0;overflow:hidden;font-family:'ATInter','ATSans','Noto Sans SC','Microsoft YaHei',sans-serif;color:var(--text);
  -webkit-font-smoothing:antialiased;line-break:strict;font-kerning:normal}
#at-root *{box-sizing:border-box}
.at-bg{position:absolute;inset:0;background:radial-gradient(120% 90% at 50% 0%,var(--bg1) 0%,var(--bg0) 70%)}
.at-light .at-bg{background:radial-gradient(90% 80% at 18% 0%,#ffffff 0%,rgba(255,255,255,0) 60%),radial-gradient(80% 70% at 100% 100%,#f3eefb 0%,rgba(243,238,251,0) 70%),linear-gradient(165deg,#f8f9fd 0%,#eef1f8 55%,#f5f1f7 100%)}
.at-grid{position:absolute;inset:-10%;background-image:linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px);
  background-size:6rem 6rem;mask-image:radial-gradient(70% 60% at 50% 45%,#000 30%,transparent 85%)}
.at-light .at-grid{background-image:radial-gradient(circle,var(--grid) .15rem,transparent .19rem);background-size:3.6rem 3.6rem;
  mask-image:radial-gradient(75% 70% at 50% 48%,#000 25%,transparent 90%)}
.at-glow{position:absolute;border-radius:50%;filter:blur(8rem);opacity:.55;pointer-events:none}
.at-noise{position:absolute;inset:0;opacity:.05;mix-blend-mode:overlay;background-size:256px 256px}
.at-light .at-noise{opacity:.035;mix-blend-mode:multiply}
.at-deco{position:absolute;pointer-events:none;opacity:0}
.at-deco.ring{border-radius:50%;border:.34rem solid var(--c)}
.at-deco.plus::before,.at-deco.plus::after{content:'';position:absolute;left:50%;top:50%;background:var(--c);border-radius:.2rem}
.at-deco.plus::before{width:100%;height:.36rem;margin:-.18rem 0 0 -50%}
.at-deco.plus::after{width:.36rem;height:100%;margin:-50% 0 0 -.18rem}
.at-deco.sq{border-radius:1rem;border:.34rem solid var(--c)}
.at-deco.dots{background-image:radial-gradient(circle,var(--c) .24rem,transparent .28rem);background-size:1.6rem 1.6rem}
.at-hud{position:absolute;left:0;right:0;top:0;height:11%;pointer-events:none;z-index:5}
.at-chap{position:absolute;left:3.2rem;top:2.6rem;display:flex;align-items:center;gap:1.1rem;opacity:0}
.at-chap-n{font:800 2.3rem/1 'ATInter','ATSans';color:#fff;background:var(--accent);padding:.8rem 1.2rem;border-radius:.9rem;letter-spacing:.02em}
.at-chap-t{font:700 2.6rem/1 'ATInter','ATSans';color:var(--text);letter-spacing:.01em}
.at-chap-bars{display:flex;gap:.35rem;margin-left:.6rem}
.at-chap-bar{width:3rem;height:.55rem;border-radius:.3rem;background:var(--line);overflow:hidden}
.at-chap-bar i{display:block;height:100%;width:0;background:var(--accent)}
.at-brand{position:absolute;right:3.2rem;top:3rem;font:600 2.2rem/1 'ATInter','ATSans';color:var(--muted);letter-spacing:.02em;opacity:0;display:flex;align-items:center;gap:.8rem}
.at-brand b{color:var(--text);font-weight:800}
.at-prog{position:absolute;left:0;top:0;height:.32rem;background:linear-gradient(90deg,var(--accent),var(--accent2));width:0}
.at-stage{position:absolute;left:6%;right:6%;top:12.5%;bottom:17%}
.at-shot{position:absolute;inset:0;display:none;will-change:transform,opacity}
.at-fit{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;transform-origin:50% 50%}
.at-flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:6}
`

/** 背景噪点（一张 256 的小图，铺满） */
function noiseUrl() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const g = c.getContext('2d')
  const d = g.createImageData(256, 256)
  let s = 12345
  for (let i = 0; i < 256 * 256; i += 1) {
    s = (s * 1103515245 + 12345) & 0x7fffffff
    const v = (s >> 16) & 255
    d.data[i * 4] = v
    d.data[i * 4 + 1] = v
    d.data[i * 4 + 2] = v
    d.data[i * 4 + 3] = 255
  }
  g.putImageData(d, 0, 0)
  return c.toDataURL('image/png')
}

/** 素材名 → 地址 */
export function assetUrl(key) {
  const P = (window.MG && MG.params) || {}
  const A = { ...((P.story && P.story.__assets) || {}), ...(P.__assets || {}) }
  const k = String(key || '').replace(/^@/, '')
  if (typeof A[k] === 'string' && A[k]) return A[k]
  if (typeof A[`@${k}`] === 'string') return A[`@${k}`]
  return /^(kb-|https?:|file:|data:)/.test(String(key || '')) ? String(key) : ''
}

export function loadImg(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null)
    const im = new Image()
    im.decoding = 'sync'
    im.onload = () => (im.decode ? im.decode().catch(() => undefined) : Promise.resolve()).then(() => resolve(im))
    im.onerror = () => {
      if (window.MG && MG.warn) MG.warn(`aitutorial：图片加载失败 ${String(url).slice(0, 120)}`)
      resolve(null)
    }
    im.src = url
  })
}
/** 视频：静音、不放进 DOM 先加载好（只有在场的那一镜才挂进 DOM，运行时只对齐 DOM 里的视频） */
export function makeVideo(url) {
  const v = document.createElement('video')
  v.muted = true
  v.playsInline = true
  v.preload = 'auto'
  v.loop = false
  v.src = url
  const ready = new Promise((resolve) => {
    if (!url) return resolve(false)
    const done = (ok) => {
      v.removeEventListener('loadeddata', onOk)
      v.removeEventListener('error', onErr)
      resolve(ok)
    }
    const onOk = () => done(true)
    const onErr = () => {
      if (window.MG && MG.warn) MG.warn(`aitutorial：视频加载失败 ${String(url).slice(0, 120)}`)
      done(false)
    }
    v.addEventListener('loadeddata', onOk)
    v.addEventListener('error', onErr)
    v.load()
  })
  return { v, ready }
}

export async function createTutorial(opts = {}) {
  const ready = build(opts)
  if (window.MG && MG.delay) MG.delay(ready)
  return ready
}

/**
 * 量一镜「最后的样子」占了多大：所有子元素的外框并起来（光标、点击波纹不算）。
 * 超出讲解区（上面顶栏、下面字幕区之间那块）就整体缩小、挪回中间。
 */
function fitShot(b, stageRect) {
  const r0 = stageRect
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const e of b.inner.querySelectorAll('*')) {
    if (e.closest('.at-cursor,.at-ripple') || e.tagName === 'path' || e.tagName === 'circle') continue
    const r = e.getBoundingClientRect()
    if (r.width < 1 || r.height < 1) continue
    const cs = getComputedStyle(e)
    if (cs.visibility === 'hidden' || cs.display === 'none') continue
    x0 = Math.min(x0, r.left)
    y0 = Math.min(y0, r.top)
    x1 = Math.max(x1, r.right)
    y1 = Math.max(y1, r.bottom)
  }
  if (!Number.isFinite(x0)) return null
  const pad = 4
  const over = x0 < r0.left - pad || y0 < r0.top - pad || x1 > r0.right + pad || y1 > r0.bottom + pad
  if (!over) return null
  const s = Math.min(1, r0.width / (x1 - x0), r0.height / (y1 - y0)) * 0.98
  // 外框中心挪到讲解区中心（transform-origin 是讲解区中心）
  const cx = (x0 + x1) / 2 - (r0.left + r0.width / 2)
  const cy = (y0 + y1) / 2 - (r0.top + r0.height / 2)
  return { s, dx: -cx * s, dy: -cy * s }
}

async function build(opts) {
  const story = opts.story || {}
  const { width: W, height: H } = MG.config
  const land = W >= H
  const u = Math.min(W, H) / 100
  const look = story.look === 'dark' ? 'dark' : 'light'
  const theme = THEMES[look]
  const accent = /^#[0-9a-f]{6}$/i.test(String(story.accent || '')) ? story.accent : '#ff3b6b'
  const accent2 = /^#[0-9a-f]{6}$/i.test(String(story.accent2 || '')) ? story.accent2 : '#7c5cff'
  const sfxOn = story.sfx !== false && window.MG && typeof MG.sfx === 'function'

  await loadFonts()
  const host = typeof opts.stage === 'string' ? document.querySelector(opts.stage) : opts.stage || document.body
  document.documentElement.style.fontSize = `${u}px`
  const style = document.createElement('style')
  style.textContent = CORE_CSS + TRANS_CSS + DEMO_CSS
  document.head.appendChild(style)
  const root = mk('div', '', host)
  root.id = 'at-root'
  root.style.width = `${W}px`
  root.style.height = `${H}px`
  const vars = { ...theme, accent, accent2, blue: '#4f8cff', green: look === 'light' ? '#16b47a' : '#34d399', amber: look === 'light' ? '#f59e0b' : '#fbbf24', red: look === 'light' ? '#ef4444' : '#f87171', violet: '#8b5cf6', cyan: look === 'light' ? '#0ea5e9' : '#22d3ee' }
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(`--${k}`, v)
  if (!land) root.classList.add('at-portrait')
  root.classList.add(look === 'light' ? 'at-light' : 'at-dark')
  document.body.style.background = theme.bg0

  // ── 背景：渐变 + 点阵 / 网格 + 三团慢慢漂的光 + 几个小图形 ──
  mk('div', 'at-bg', root)
  const grid = mk('div', 'at-grid', root)
  const glows = [
    { c: accent, w: 64, l: -20, t: -28, o: look === 'light' ? 0.2 : 0.16, sx: 6, sy: 4, f: 0.07 },
    { c: accent2, w: 72, r: -26, b: -42, o: look === 'light' ? 0.2 : 0.14, sx: 7, sy: 5, f: 0.06 },
    { c: look === 'light' ? '#38bdf8' : '#22d3ee', w: 46, r: 18, t: -30, o: look === 'light' ? 0.14 : 0.06, sx: 5, sy: 6, f: 0.05 }
  ].map((g) => {
    const e = mk('div', 'at-glow', root)
    Object.assign(e.style, { width: `${g.w}rem`, height: `${g.w}rem`, background: g.c, opacity: String(g.o) })
    if (g.l != null) e.style.left = `${g.l}rem`
    if (g.r != null) e.style.right = `${g.r}rem`
    if (g.t != null) e.style.top = `${g.t}rem`
    if (g.b != null) e.style.bottom = `${g.b}rem`
    return { e, ...g }
  })
  const DECO = [
    ['ring', 7, 4, 18, accent, 0.5],
    ['plus', 3.4, 93, 22, accent2, 0.55],
    ['sq', 5, 90, 70, accent, 0.35],
    ['dots', 12, 2, 66, accent2, 0.35],
    ['ring', 4, 80, 9, '#38bdf8', 0.45],
    ['plus', 2.6, 12, 86, accent, 0.45],
    ['dots', 9, 84, 84, accent, 0.3]
  ].map(([kind, size, x, y, c, o], i) => {
    const e = mk('div', `at-deco ${kind}`, root)
    Object.assign(e.style, { width: `${size}rem`, height: `${size}rem`, left: `${x}%`, top: `${y}%` })
    e.style.setProperty('--c', c)
    return { e, o: o * (look === 'light' ? 1 : 0.6), i, rot: kind === 'sq' || kind === 'plus' }
  })
  const noise = mk('div', 'at-noise', root)
  noise.style.backgroundImage = `url(${noiseUrl()})`

  // ── 镜头 ──
  const stage = mk('div', 'at-stage', root)
  if (!land) Object.assign(stage.style, { left: '5%', right: '5%', top: '9%', bottom: '22%' })
  const shots = (Array.isArray(story.shots) ? story.shots : []).map((s, i) => ({ ...s, i, t: Number(s.t) || 0, d: Math.max(0.4, Number(s.d) || 3) }))
  const icons = new Set(['check', 'x', 'player-play'])
  for (const s of shots) {
    const dm = s.demo || {}
    if (dm.icon) icons.add(dm.icon)
    for (const key of ['items', 'nodes', 'steps']) for (const it of Array.isArray(dm[key]) ? dm[key] : []) if (it && it.icon) icons.add(it.icon)
  }
  await preloadIcons([...icons])
  const pal = CANVAS_PAL[look]
  const ctx = { W, H, u, land, look, pal, accent, accent2, theme, root, story, assetUrl, loadImg, makeVideo, mk, esc, sfx: sfxOn ? (id, at, gain) => MG.sfx(id, { at, gain }) : () => undefined }
  // 连着的 Codex / 提示词镜头是同一个窗口：告诉后一镜「前面已经有了」（不再重新进场）
  for (let i = 1; i < shots.length; i += 1) {
    const a = shots[i - 1]
    const b = shots[i]
    const touch = Math.abs(a.t + a.d - b.t) < 0.08
    const ta = a.demo && a.demo.type
    const tb = b.demo && b.demo.type
    if (touch && ta === 'codex' && tb === 'codex') {
      b.prevCodex = true
      b.prevCodexPhase = a.demo.phase || 'idle'
    }
    // 同一个 Codex 对话：后面几镜没写提示词 / 计划就沿用前面的
    if (ta === 'codex' && tb === 'codex') {
      const pa = a.demo
      const pb = { ...b.demo }
      if (!pb.prompt && pa.prompt) pb.prompt = pa.prompt
      if (!pb.plan && pa.plan) pb.plan = pa.plan
      b.demo = pb
    }
    if (touch && ta === 'prompt' && tb === 'prompt') {
      b.prevPrompt = true
      // 上一镜高亮的是哪一段：这一镜从它渐变过来（不先全亮一下再暗下去）
      b.prevFocus = Number.isFinite(Number(a.demo.focus)) ? Number(a.demo.focus) : -1
    }
  }
  const built = []
  const readies = []
  for (const s of shots) {
    const el = mk('div', 'at-shot', stage)
    const inner = mk('div', 'at-fit', el)
    const kind = DEMOS[s.demo && s.demo.type] ? s.demo.type : 'bullets'
    if (!DEMOS[s.demo && s.demo.type] && MG.warn) MG.warn(`aitutorial：第 ${s.i + 1} 镜的讲解动画类型「${s.demo && s.demo.type}」没有，换成要点列表`)
    let api = null
    try {
      api = await DEMOS[kind].build(inner, s.demo || {}, { ...ctx, shot: s, cues: Array.isArray(s.cues) ? s.cues : [] })
    } catch (err) {
      if (MG.warn) MG.warn(`aitutorial：第 ${s.i + 1} 镜（${kind}）没建出来：${err && err.message}`)
      api = { update() { } }
    }
    built.push({ s, el, inner, api, kind, videos: api && api.videos ? api.videos : [] })
    if (api && api.ready) readies.push(api.ready)
  }
  // 视频都能出第一帧了再开始（加载失败的不挡，那一镜里是黑的，记一条提醒）
  await Promise.all(readies)
  // 连续两镜是同一个讲解动画（同一个 Codex 窗口、同一份提示词、同一段视频）：不做转场，直接接上
  for (let i = 1; i < built.length; i += 1) {
    const a = built[i - 1]
    const b = built[i]
    const key = (x) => (x.api && x.api.group) || `${x.kind}`
    b.cont = key(a) === key(b) && Math.abs(a.s.t + a.s.d - b.s.t) < 0.08 && ['codex', 'prompt', 'timeline', 'sphere', 'camera', 'curve', 'terminal'].includes(b.kind)
    a.contNext = b.cont
  }
  // 连着的一串（cont）算一组：慢推近按整组的时间走，接缝处不跳
  for (let i = 0; i < built.length; i += 1) {
    const b = built[i]
    if (!b.cont) {
      let j = i
      while (j + 1 < built.length && built[j + 1].cont) j += 1
      const end = built[j].s.t + built[j].s.d
      for (let k = i; k <= j; k += 1) {
        built[k].g0 = b.s.t
        built[k].g1 = end
      }
    }
  }
  // 转场：每一镜进场用哪种（第一镜没有上一镜，用最轻的上浮）
  const plan = planTransitions(built.map((b) => b.s))
  built.forEach((b, i) => {
    const p = plan[i]
    b.trans = b.cont ? null : i === 0 ? { type: 'rise', dir: 1 } : p.type === 'none' ? null : p
    b.transD = b.trans ? Math.min((TRANSITIONS[b.trans.type] || TRANSITIONS.rise).d, Math.max(0.25, b.s.d * 0.45)) : 0
  })

  // ── 量一遍每一镜最后的样子：超出讲解区的缩进来（字幕区、顶栏不压） ──
  const stageRect = stage.getBoundingClientRect()
  for (const b of built) {
    b.el.style.display = 'block'
    b.el.style.opacity = '0'
    try {
      if (b.api && b.api.update) b.api.update(Math.max(0.1, b.s.d - 0.05), b.s.d, b.s.t + b.s.d - 0.05)
      b.fit = fitShot(b, stageRect)
    } catch {
      b.fit = null
    }
    if (b.fit) b.inner.style.transform = `translate(${b.fit.dx.toFixed(1)}px,${b.fit.dy.toFixed(1)}px) scale(${b.fit.s.toFixed(4)})`
    b.el.style.display = 'none'
    b.el.style.opacity = ''
  }

  // ── 顶部：章节牌、品牌、进度 ──
  const ov = makeOverlay(root, mk)
  const hud = mk('div', 'at-hud', root)
  const prog = mk('div', 'at-prog', hud)
  const chap = mk('div', 'at-chap', hud)
  const chapN = mk('div', 'at-chap-n', chap)
  const chapT = mk('div', 'at-chap-t', chap)
  const chapters = Array.isArray(story.chapters) ? story.chapters : []
  const bars = mk('div', 'at-chap-bars', chap)
  const barEls = chapters.map(() => mk('i', '', mk('div', 'at-chap-bar', bars)))
  const brand = mk('div', 'at-brand', hud, story.brandHtml || `<b>${esc(story.brand || 'three.js × Codex')}</b><span>${esc(story.title ? '· ' + story.title.split(/[：:]/)[0] : '')}</span>`)
  if (!land) {
    brand.style.display = 'none'
    chap.style.left = '2.6rem'
  }
  const flash = mk('div', 'at-flash', root)

  // 每一章从整片第几秒开始（左上角进度格）
  const T0 = Number(story.t0) || 0
  const TOTAL = Number(story.total) || T0 + (shots.length ? shots[shots.length - 1].t + shots[shots.length - 1].d : 10)
  const chapStart = new Map()
  for (const s of shots) if (s.chapter != null && !chapStart.has(s.chapter)) chapStart.set(s.chapter, s.t)

  // ── 音效：每镜进场按转场配一声，章节卡一声 ──
  if (sfxOn) {
    for (const [i, b] of built.entries()) {
      // lead：上一段场景的最后一镜（只用来给这一段第一镜的转场垫底），它的声音在上一段里放过了
      if (b.cont || b.s.lead) continue
      const at = b.s.t + 0.02
      if (b.kind === 'chapter') MG.sfx('whoosh-up', { at, gain: -15 })
      else if (b.kind === 'title') MG.sfx('title-hit', { at: at + 0.25, gain: -14 })
      else if (i > 0 && b.trans) MG.sfx((TRANSITIONS[b.trans.type] || TRANSITIONS.rise).sfx, { at, gain: -21 })
      if (b.api && typeof b.api.sfx === 'function') b.api.sfx((id, t, gain) => MG.sfx(id, { at: b.s.t + t, gain: gain === undefined ? -16 : gain }))
    }
  }

  const live = new Set()
  const shown = (b, on) => {
    if (!on) {
      if (b.el.style.display !== 'none') {
        b.el.style.display = 'none'
        clearTransition(b.el, null, null)
      }
      if (live.has(b)) {
        for (const v of b.videos) v.remove()
        live.delete(b)
      }
      return
    }
    if (b.el.style.display !== 'block') b.el.style.display = 'block'
    if (!live.has(b)) {
      if (b.api && typeof b.api.attach === 'function') b.api.attach()
      live.add(b)
    }
  }
  function draw(t) {
    // 背景慢慢漂
    grid.style.transform = `translate3d(${(t * 0.6) % (look === 'light' ? 3.6 : 6)}rem, ${(t * 0.35) % (look === 'light' ? 3.6 : 6)}rem, 0)`
    for (const g of glows) g.e.style.transform = `translate3d(${(Math.sin(t * g.f) * g.sx).toFixed(2)}rem, ${(Math.cos(t * g.f * 0.8) * g.sy).toFixed(2)}rem, 0)`
    for (const d of DECO) {
      const ph = d.i * 1.7
      d.e.style.opacity = (d.o * (0.7 + 0.3 * Math.sin(t * 0.4 + ph))).toFixed(3)
      d.e.style.transform = `translate3d(${(Math.sin(t * 0.13 + ph) * 2.4).toFixed(2)}rem, ${(Math.cos(t * 0.11 + ph) * 2).toFixed(2)}rem, 0) rotate(${d.rot ? ((t * 9 + d.i * 30) % 360).toFixed(1) : 0}deg)`
    }
    prog.style.width = `${clamp01((T0 + t) / TOTAL) * 100}%`

    // 当前镜头；它在转场里的话上一镜也要摆着
    let cur = -1
    for (let i = 0; i < built.length; i += 1) if (built[i].s.t <= t + 1e-6) cur = i
    const c = cur >= 0 ? built[cur] : null
    const lt = c ? t - c.s.t : 0
    const inTrans = c && c.trans && lt < c.transD
    const prev = inTrans && cur > 0 ? built[cur - 1] : null
    for (let i = 0; i < built.length; i += 1) {
      const b = built[i]
      shown(b, b === c || b === prev)
    }
    if (prev) {
      try {
        if (prev.api && prev.api.update) prev.api.update(Math.max(0, t - prev.s.t), prev.s.d, t)
      } catch (err) {
        if (MG.warn) MG.warn(`aitutorial：第 ${prev.s.i + 1} 镜更新出错：${err && err.message}`)
      }
      prev.el.style.zIndex = '1'
    }
    if (c) {
      try {
        if (c.api && c.api.update) c.api.update(Math.max(0, lt), c.s.d, t)
      } catch (err) {
        if (MG.warn) MG.warn(`aitutorial：第 ${c.s.i + 1} 镜更新出错：${err && err.message}`)
      }
      c.el.style.zIndex = '2'
      if (inTrans) applyTransition(c.trans.type, prev ? prev.el : null, c.el, lt / c.transD, ov, c.trans)
      else {
        // 转场的样式（遮罩、裁切、模糊…）全清掉：抽帧是跳着的，转场最后一帧不一定正好落在 k = 1
        clearTransition(c.el, prev ? prev.el : null, ov)
        // 镜头里极慢地推近（一组连着的镜头按整组算）
        const g = clamp01((t - (c.g0 ?? c.s.t)) / Math.max(1, (c.g1 ?? c.s.t + c.s.d) - (c.g0 ?? c.s.t)))
        c.el.style.transform = `scale(${(1 + 0.022 * easeInOut(g)).toFixed(4)})`
      }
    }

    // 章节牌
    const cs = c ? c.s : null
    const ch = cs && cs.chapter != null ? chapters.find((x) => x.n === cs.chapter) : null
    const isChapterCard = c && c.kind === 'chapter'
    const isTitle = c && (c.kind === 'title' || c.kind === 'outro')
    if (ch && !isTitle) {
      chapN.textContent = `第 ${ch.n} 步`
      chapT.textContent = ch.title
      const st = chapStart.get(ch.n) ?? 0
      const show = isChapterCard ? easeOut(seg(t - st, 1.2, 1.8)) : 1
      chap.style.opacity = show.toFixed(3)
      chap.style.transform = `translate3d(${(1 - show) * -2}rem,0,0)`
      barEls.forEach((el, k) => {
        const n = chapters[k].n
        el.style.width = n < ch.n ? '100%' : n === ch.n ? `${clamp01((t - st) / 1.2) * 100}%` : '0%'
      })
    } else chap.style.opacity = '0'
    brand.style.opacity = isTitle ? '0' : '1'
    // 章节卡进场闪一下
    let fl = 0
    if (isChapterCard && cs) fl = Math.max(0, 1 - (t - cs.t) / 0.25) * (look === 'light' ? 0.18 : 0.07)
    flash.style.opacity = fl.toFixed(3)
  }
  draw(0)
  MG.onRender((t) => draw(t))
}
