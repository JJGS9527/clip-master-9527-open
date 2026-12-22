/**
 * MGKit.finance —— 财经 / 行情：行情跑马灯、K 线（逐根生长 + 均线 + 成交量）、分时走势（描线 + 光点 + 终点脉冲）、涨跌徽章、报价卡、大数滚动、免责角标。依赖 GSAP。
 *
 *   <script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>
 *   <script src="kb-mg://lib/mg/kit/finance.js"></script>
 *
 * 涨跌色（所有组件都认 convention，也可以每次单独传）：
 *   F.use({ convention: 'cn' | 'intl', theme: 'navy' | 'dark' | 'light' })   cn = 红涨绿跌（A 股 / 港股习惯，默认）；intl = 绿涨红跌（美股 / 币圈）
 *   F.colors() → { up, down, flat }；F.tone(涨跌值) → 对应颜色；F.theme() → 当前主题色（bg / panel / text / sub / accent …）
 * 舞台：const S = F.stage(parent?, { theme, grid: true })   → { el, layer }：深蓝渐变底 + 细网格 + 暗角（内容放进 S.layer）
 * 行情跑马灯：F.ticker(parent, [{ name: '上证指数', price: 3288.6, change: 0.82 }, …], { y: 0, height: 64, speed: 120, label: '行情', width, digits: 2 })
 *   从右往左匀速滚动、首尾相接；位置按时间算，逐帧确定。change 是涨跌幅（百分数）
 * K 线（x / y 是左上角）：const k = F.candles(parent, [{ o, h, l, c, label, v }, …], { x, y, w, h, ma: [5, 10], volume: true, axis: true, digits: 2 })
 *   k.reveal(tl, { at, duration: 2 })   逐根生长：影线先出，实体从开盘价长到收盘价，成交量同步长，均线随后描出；返回结束时间
 *   k.mark(tl, 序号, { at, text: '放量突破', color })   在那根上方画圈 + 标签；k.xAt(序号) / k.yAt(价格) 取画面坐标自己加东西
 * 走势线（x / y 是左上角）：const s = F.line(parent, [3120, 3150, …] 或 [{ label, value }], { x, y, w, h, base: 昨收, color, area: true, smooth: false, label: true })
 *   s.draw(tl, { at, duration: 1.6, pulses: 3 })   描出来，光点跟着笔尖走，终点脉冲（每次 0.9s，超出场景结尾的次数自动省掉）；base 画成虚线；不传 color 就按「收在昨收（或首值）上下」自动选涨跌色
 * 涨跌徽章（x / y 是中心）：const b = F.badge(parent, { x, y, value: 3.2, suffix: '%', size: 40 })；b.pop(tl, { at })   「▲ +3.20%」按正负自动着色
 * 报价卡（x / y 是左上角）：const q = F.quote(parent, { x, y, w: 420, name: '沪深300', code: '000300', price: 3920.52, change: 1.26, series: [...] })；q.show(tl, { at })
 * 大数滚动：F.count(tl, 元素, 0, 1.28e12, { at, duration: 1.2, decimals, prefix: '¥', suffix, zh: true, sign: false, color: false })
 *   zh = 自动换成「万 / 亿 / 万亿」；sign = 正数带 +；color = 按正负着色（涨跌额、涨跌幅用）
 * 角标：F.disclaimer(parent?, { text: '示例数据'（不给 text 是「不构成投资建议」）, corner: 'bottom-left'（默认）| 'bottom-right' | 'top-left' | 'top-right', size: 24 })
 *   从第 0 帧起常驻、不做动画；竖屏自动避开平台顶部 / 底部的按钮区；放顶部时别和行情条（F.ticker）叠在一起。
 *   「不构成投资建议」这类免责声明**不挂在场景里**：片尾资料来源卡统一带（add_source_credits）；用户明确要角标时才用它挂。
 * 数据要真：用户没给数据就标「示例数据」（写进这个角标的 text），不要编造看起来像真的行情、个股代码和收益率。
 */
; (function () {
  'use strict'
  const K = (window.MGKit = window.MGKit || {})
  const NS = 'http://www.w3.org/2000/svg'
  const G = () => {
    if (!window.gsap) throw new Error('MGKit.finance 要先引入 GSAP：<script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>')
    return window.gsap
  }
  const W = () => (window.MG && MG.config ? MG.config.width : window.innerWidth || 1920)
  const H = () => (window.MG && MG.config ? MG.config.height : window.innerHeight || 1080)
  /** 内部常数（线宽、间距）按 1080 短边给；用户给的尺寸是 px 原值 */
  const U = () => Math.min(W(), H()) / 1080
  const $ = (x) => (typeof x === 'string' ? document.querySelector(x) : x && x.el instanceof Element ? x.el : x)
  const list = (x) => {
    if (!x) return []
    if (typeof x === 'string') return [...document.querySelectorAll(x)]
    if (x instanceof Element) return [x]
    if (x.el instanceof Element) return [x.el]
    if (Array.isArray(x) || typeof x.length === 'number') return [...x].flatMap((item) => list(item))
    return []
  }
  const host = (parent) => $(parent) || document.body
  const div = (css, parent, text) => {
    const d = document.createElement('div')
    if (css) Object.assign(d.style, css)
    if (text !== undefined) d.textContent = text
    if (parent) parent.appendChild(d)
    return d
  }
  const span = (css, parent, text) => {
    const s = document.createElement('span')
    if (css) Object.assign(s.style, css)
    if (text !== undefined) s.textContent = text
    if (parent) parent.appendChild(s)
    return s
  }
  const svgEl = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag)
    for (const k in attrs || {}) if (attrs[k] !== undefined && attrs[k] !== null && attrs[k] !== false) n.setAttribute(k, attrs[k])
    if (parent) parent.appendChild(n)
    return n
  }
  let uid = 0
  const nextId = (p) => `${p}${(uid += 1)}`
  const NUM = '"Bahnschrift","DIN Alternate","Roboto Condensed","Segoe UI","Noto Sans SC","Microsoft YaHei",sans-serif'
  const SANS = '"Noto Sans SC","Source Han Sans SC","Microsoft YaHei","PingFang SC",sans-serif'

  // ── 涨跌色 / 主题 ───────────────────────────────────────────────────
  const CONV = {
    cn: { up: '#F23645', down: '#089981' },
    intl: { up: '#089981', down: '#F23645' }
  }
  const FLAT = '#9AA4B2'
  const THEMES = {
    navy: { name: 'navy', light: false, bg: '#0B1F3A', bg2: '#123461', panel: 'rgba(255,255,255,.06)', solid: '#10284A', line: 'rgba(255,255,255,.12)', grid: 'rgba(255,255,255,.055)', text: '#EAF0FA', sub: '#8FA3BF', accent: '#D4AF37', onAccent: '#0B1F3A' },
    dark: { name: 'dark', light: false, bg: '#0D1117', bg2: '#1A2230', panel: 'rgba(255,255,255,.05)', solid: '#161B22', line: 'rgba(255,255,255,.12)', grid: 'rgba(255,255,255,.05)', text: '#E6EDF3', sub: '#8B949E', accent: '#F0B90B', onAccent: '#0D1117' },
    light: { name: 'light', light: true, bg: '#EEF2F7', bg2: '#FFFFFF', panel: '#FFFFFF', solid: '#FFFFFF', line: 'rgba(0,0,0,.1)', grid: 'rgba(0,0,0,.05)', text: '#111827', sub: '#6B7280', accent: '#B8860B', onAccent: '#FFFFFF' }
  }
  const state = { convention: 'cn', theme: 'navy' }
  function use(o) {
    const q = o || {}
    if (q.convention && CONV[q.convention]) state.convention = q.convention
    if (q.theme && THEMES[q.theme]) state.theme = q.theme
    return { convention: state.convention, theme: state.theme }
  }
  const colors = (conv) => Object.assign({ flat: FLAT }, CONV[conv || state.convention] || CONV.cn)
  const tone = (v, conv) => {
    const c = colors(conv)
    return v > 0 ? c.up : v < 0 ? c.down : c.flat
  }
  const themeOf = (t) => (t && typeof t === 'object' ? Object.assign({}, THEMES[state.theme], t) : THEMES[t] || THEMES[state.theme])

  // ── 数字格式 ────────────────────────────────────────────────────────
  const fmt = (v, digits = 2) => Number(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  const signed = (v, digits = 2) => `${v > 0 ? '+' : ''}${Number(v).toFixed(digits)}`
  const arrow = (v) => (v > 0 ? '▲' : v < 0 ? '▼' : '■')
  /** 12800 → 1.3万；128000000 → 1.28亿；1.28e12 → 1.28万亿 */
  function zh(v, decimals) {
    const a = Math.abs(v)
    const sign = v < 0 ? '-' : ''
    const d = (x, dd) => x.toFixed(dd)
    if (a >= 1e12) return `${sign}${d(a / 1e12, decimals ?? 2)}万亿`
    if (a >= 1e8) return `${sign}${d(a / 1e8, decimals ?? 2)}亿`
    if (a >= 1e4) return `${sign}${d(a / 1e4, decimals ?? 1)}万`
    return `${sign}${d(a, decimals ?? 0)}`
  }

  // ── 舞台 ────────────────────────────────────────────────────────────
  function stage(parent, opts) {
    const o = Object.assign({ theme: undefined, grid: true, vignette: true }, opts)
    if (typeof o.theme === 'string' && THEMES[o.theme]) state.theme = o.theme
    const th = themeOf()
    const w = W()
    const h = H()
    const k = U()
    const el = div({ position: 'absolute', left: '0', top: '0', width: `${w}px`, height: `${h}px`, overflow: 'hidden', background: `linear-gradient(160deg, ${th.bg2} 0%, ${th.bg} 62%)` }, host(parent))
    el.className = 'f-stage'
    if (o.grid) {
      const g = Math.round(90 * k)
      div({ position: 'absolute', inset: '0', backgroundImage: `linear-gradient(${th.grid} 1px, transparent 1px), linear-gradient(90deg, ${th.grid} 1px, transparent 1px)`, backgroundSize: `${g}px ${g}px` }, el)
    }
    const layer = div({ position: 'absolute', left: '0', top: '0', width: `${w}px`, height: `${h}px` }, el)
    layer.className = 'f-layer'
    if (o.vignette) {
      div({ position: 'absolute', inset: '0', pointerEvents: 'none', background: th.light ? 'radial-gradient(ellipse at 50% 40%, rgba(0,0,0,0) 60%, rgba(0,0,0,.08) 100%)' : 'radial-gradient(ellipse at 50% 40%, rgba(0,0,0,0) 55%, rgba(0,0,0,.4) 100%)' }, el)
    }
    return { el, layer, theme: th }
  }

  // ── 行情跑马灯 ──────────────────────────────────────────────────────
  function ticker(parent, items, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ x: 0, y: 0, width: W(), height: 64, speed: 120, label: '行情', digits: 2, convention: undefined, fontSize: null, gap: 56 }, opts)
    const k = U()
    const fs = o.fontSize || Math.round(o.height * 0.42)
    const rows = (items || []).filter(Boolean)
    const el = div(
      {
        position: 'absolute',
        left: `${o.x}px`,
        top: `${o.y}px`,
        width: `${o.width}px`,
        height: `${o.height}px`,
        background: th.light ? 'rgba(255,255,255,.94)' : 'rgba(4,11,22,.82)',
        borderTop: `1px solid ${th.line}`,
        borderBottom: `1px solid ${th.line}`,
        display: 'flex',
        alignItems: 'center',
        overflow: 'hidden',
        fontFamily: NUM,
        fontSize: `${fs}px`,
        color: th.text,
        boxSizing: 'border-box'
      },
      host(parent)
    )
    el.className = 'f-ticker'
    if (o.label) {
      div({ position: 'relative', zIndex: '2', flex: 'none', height: '100%', display: 'flex', alignItems: 'center', padding: `0 ${fs * 0.8}px`, background: th.accent, color: th.onAccent, fontFamily: SANS, fontWeight: '900', fontSize: `${fs}px`, letterSpacing: '0.06em' }, el, o.label)
    }
    const track = div({ position: 'relative', flex: '1', height: '100%', overflow: 'hidden' }, el)
    const strip = div({ position: 'absolute', left: '0', top: '0', height: '100%', display: 'flex', alignItems: 'center', whiteSpace: 'nowrap' }, track)
    const makeSet = () => {
      const set = div({ display: 'flex', alignItems: 'center', flex: 'none' }, strip)
      for (const it of rows) {
        const cell = span({ display: 'inline-flex', alignItems: 'baseline', gap: `${fs * 0.4}px`, marginRight: `${o.gap * k}px`, paddingLeft: `${fs * 0.4}px` }, set)
        span({ fontFamily: SANS, fontWeight: '700', color: th.text }, cell, String(it.name ?? ''))
        if (it.price !== undefined && it.price !== null) span({ color: th.text, fontWeight: '600' }, cell, fmt(it.price, o.digits))
        if (it.change !== undefined && it.change !== null) span({ color: tone(Number(it.change), o.convention), fontWeight: '700' }, cell, `${arrow(Number(it.change))} ${signed(Number(it.change), 2)}%`)
      }
      return set
    }
    const first = makeSet()
    makeSet()
    const apply = (t) => {
      const L = first.offsetWidth || 1
      // 两份不够铺满时再补几份（宽度逐帧一样，补出来的结果也一样）
      while (strip.children.length * L < track.clientWidth + L && strip.children.length < 12) makeSet()
      const off = (t * o.speed * k) % L
      strip.style.transform = `translate3d(${(-off).toFixed(2)}px,0,0)`
    }
    apply(0)
    if (window.MG && MG.onRender) MG.onRender((t) => apply(t))
    else {
      const loop = () => {
        apply(performance.now() / 1000)
        requestAnimationFrame(loop)
      }
      requestAnimationFrame(loop)
    }
    return { el, strip }
  }

  // ── K 线 ────────────────────────────────────────────────────────────
  function candles(parent, data, opts) {
    const th = themeOf(opts && opts.theme)
    const rows = (data || []).map((d) => ({ o: Number(d.o), h: Number(d.h), l: Number(d.l), c: Number(d.c), v: d.v === undefined ? null : Number(d.v), label: d.label }))
    const o = Object.assign({ x: 120, y: 160, w: 1100, h: 620, ma: [5], volume: true, axis: true, digits: 2, convention: undefined, labels: true, bodyRatio: 0.62, grid: true, maColors: [th.accent, '#7FB2FF', '#C792EA'] }, opts)
    const c = colors(o.convention)
    const n = Math.max(1, rows.length)
    const k = U()
    const hasVol = o.volume && rows.some((d) => d.v !== null)
    const axisW = o.axis ? 104 * k : 0
    const labelH = o.labels ? 44 * k : 0
    const volGap = hasVol ? 14 * k : 0
    const volH = hasVol ? (o.h - labelH) * 0.2 : 0
    const plotW = o.w - axisW
    const plotH = o.h - labelH - volH - volGap
    const lo = Math.min(...rows.map((d) => d.l))
    const hi = Math.max(...rows.map((d) => d.h))
    const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.01 || 1
    const pMin = lo - pad
    const pMax = hi + pad
    const yOf = (p) => plotH * (1 - (p - pMin) / (pMax - pMin))
    const step = plotW / n
    const xOf = (i) => step * (i + 0.5)
    const bw = Math.max(2, step * o.bodyRatio)
    const wrap = host(parent)
    const svg = svgEl('svg', { width: o.w, height: o.h, viewBox: `0 0 ${o.w} ${o.h}`, style: `position:absolute;left:${o.x}px;top:${o.y}px;overflow:visible` }, wrap)
    svg.classList.add('f-candles')
    const fsAxis = Math.round(20 * k)
    // 网格 / 价格轴 / 日期放一组：reveal 时跟着淡入，不会在 K 线出来之前挂着一张空表（不调 reveal 就一直显示）
    const axisG = svgEl('g', {}, svg)
    if (o.grid || o.axis) {
      for (let i = 0; i <= 4; i += 1) {
        const y = (plotH * i) / 4
        if (o.grid) svgEl('line', { x1: 0, x2: plotW, y1: y, y2: y, stroke: th.grid, 'stroke-width': 1 }, axisG)
        if (o.axis) {
          const t = svgEl('text', { x: plotW + 14 * k, y, 'dominant-baseline': 'middle', fill: th.sub, 'font-size': fsAxis, 'font-family': NUM }, axisG)
          t.textContent = fmt(pMax - ((pMax - pMin) * i) / 4, o.digits)
        }
      }
    }
    if (o.labels) {
      const every = Math.max(1, Math.ceil(n / 6))
      rows.forEach((d, i) => {
        if (d.label === undefined || i % every) return
        const t = svgEl('text', { x: xOf(i), y: o.h - labelH * 0.3, 'text-anchor': 'middle', fill: th.sub, 'font-size': fsAxis, 'font-family': NUM }, axisG)
        t.textContent = String(d.label)
      })
    }
    const maxV = hasVol ? Math.max(...rows.map((d) => d.v || 0)) || 1 : 1
    const volBase = plotH + volGap + volH
    const g = svgEl('g', {}, svg)
    const items = rows.map((d, i) => {
      const col = d.c > d.o ? c.up : d.c < d.o ? c.down : c.flat
      const gi = svgEl('g', {}, g)
      const x = xOf(i)
      const top = yOf(Math.max(d.o, d.c))
      const bot = yOf(Math.min(d.o, d.c))
      const bodyH = Math.max(1.5 * k, bot - top)
      const wick = svgEl('line', { x1: x, x2: x, y1: yOf(d.h), y2: yOf(d.l), stroke: col, 'stroke-width': Math.max(1.5, 2.2 * k), 'stroke-linecap': 'round' }, gi)
      const body = svgEl('rect', { x: x - bw / 2, y: top, width: bw, height: bodyH, fill: col, rx: Math.min(3 * k, bw * 0.12) }, gi)
      let vol = null
      let vh = 0
      if (hasVol && d.v !== null) {
        vh = Math.max(1, (volH * d.v) / maxV)
        vol = svgEl('rect', { x: x - bw / 2, y: volBase - vh, width: bw, height: vh, fill: col, opacity: 0.45 }, gi)
      }
      return { gi, wick, body, vol, vh, x, top, bodyH, open: yOf(d.o), high: yOf(d.h), low: yOf(d.l), col }
    })
    const maPaths = (o.ma || []).map((period, mi) => {
      const p = Math.max(1, Math.round(period))
      const pts = []
      for (let i = p - 1; i < rows.length; i += 1) {
        let s = 0
        for (let j = i - p + 1; j <= i; j += 1) s += rows[j].c
        pts.push(`${xOf(i).toFixed(1)},${yOf(s / p).toFixed(1)}`)
      }
      if (pts.length < 2) return null
      const color = o.maColors[mi % o.maColors.length]
      const path = svgEl('path', { d: `M${pts.join(' L')}`, fill: 'none', stroke: color, 'stroke-width': 2.4 * k, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: 0.95 }, svg)
      const legend = svgEl('text', { x: mi * 120 * k, y: -16 * k, fill: color, 'font-size': fsAxis, 'font-family': NUM, 'font-weight': 700 }, svg)
      legend.textContent = `MA${p}`
      return { path, legend, period: p }
    }).filter(Boolean)
    const labels = []
    return {
      el: svg,
      xAt: (i) => o.x + xOf(i),
      yAt: (price) => o.y + yOf(price),
      /** 逐根生长；返回全部长完（含均线）的时间 */
      reveal(tl, ropts) {
        const q = Object.assign({ at: 0, duration: 2, stagger: null }, ropts)
        const st = q.stagger ?? q.duration / n
        tl.fromTo(axisG, { opacity: 0 }, { opacity: 1, duration: 0.35, ease: 'power1.out' }, Math.max(0, q.at - 0.25))
        items.forEach((it, i) => {
          const t = q.at + i * st
          const mid = (it.high + it.low) / 2
          tl.fromTo(it.gi, { opacity: 0 }, { opacity: 1, duration: 0.05, ease: 'none' }, t)
          tl.fromTo(it.wick, { attr: { y1: mid, y2: mid } }, { attr: { y1: it.high, y2: it.low }, duration: 0.22, ease: 'power2.out' }, t)
          // 实体从开盘价长到收盘价（阳线往上长、阴线往下长）
          tl.fromTo(it.body, { attr: { y: it.open, height: 0.01 } }, { attr: { y: it.top, height: it.bodyH }, duration: 0.3, ease: 'power2.out' }, t + 0.06)
          if (it.vol) tl.fromTo(it.vol, { attr: { y: volBase, height: 0.01 } }, { attr: { y: volBase - it.vh, height: it.vh }, duration: 0.3, ease: 'power2.out' }, t + 0.06)
        })
        let end = q.at + (items.length - 1) * st + 0.36
        maPaths.forEach((m) => {
          const L = m.path.getTotalLength()
          m.path.style.strokeDasharray = `${L} ${L}`
          const start = q.at + st * (m.period - 1)
          const dur = Math.max(0.5, end - start)
          tl.fromTo(m.path, { strokeDashoffset: L }, { strokeDashoffset: 0, duration: dur, ease: 'none' }, start)
          tl.fromTo(m.legend, { opacity: 0 }, { opacity: 1, duration: 0.3 }, start)
          end = Math.max(end, start + dur)
        })
        return end
      },
      /** 在某一根上方画圈 + 标签 */
      mark(tl, index, mopts) {
        const it = items[Math.max(0, Math.min(items.length - 1, Math.round(index)))]
        if (!it) return 0
        const q = Object.assign({ at: 0, text: '', color: th.accent }, mopts)
        const r = Math.max(bw * 1.2, 22 * k)
        const ring = svgEl('ellipse', { cx: it.x, cy: (it.high + it.top) / 2, rx: r, ry: Math.max(r, (it.top - it.high) / 2 + r * 0.6), fill: 'none', stroke: q.color, 'stroke-width': 3.2 * k }, svg)
        // 缩放中心放在这根 K 线的最高点（SVG 坐标）
        G().set(ring, { svgOrigin: `${it.x} ${(it.high + it.top) / 2}` })
        tl.fromTo(ring, { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(2)' }, q.at)
        if (q.text) {
          const lab = div({ position: 'absolute', left: `${o.x + it.x}px`, top: `${o.y + it.high - r * 1.9}px`, padding: `${6 * k}px ${14 * k}px`, borderRadius: `${8 * k}px`, background: q.color, color: th.onAccent, fontFamily: SANS, fontWeight: '800', fontSize: `${Math.round(26 * k)}px`, whiteSpace: 'nowrap', boxShadow: '0 6px 18px rgba(0,0,0,.3)' }, wrap, q.text)
          G().set(lab, { xPercent: -50, yPercent: -100 })
          tl.fromTo(lab, { opacity: 0, y: 12 * k }, { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out' }, q.at + 0.12)
          labels.push(lab)
        }
        return q.at + 0.45
      }
    }
  }

  // ── 走势线 ──────────────────────────────────────────────────────────
  /** Catmull-Rom → 三次贝塞尔（平滑但过每个点） */
  function smoothPath(pts) {
    if (pts.length < 3) return `M${pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' L')}`
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p0 = pts[i - 1] || pts[i]
      const p1 = pts[i]
      const p2 = pts[i + 1]
      const p3 = pts[i + 2] || p2
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
      d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`
    }
    return d
  }
  function line(parent, data, opts) {
    const th = themeOf(opts && opts.theme)
    const vals = (data || []).map((d) => (typeof d === 'number' ? d : Number(d && d.value)))
    const o = Object.assign({ x: 120, y: 200, w: 900, h: 420, base: undefined, color: undefined, area: true, smooth: false, width: 4, label: true, digits: 2, convention: undefined, dot: true, baseLabel: '昨收' }, opts)
    const k = U()
    const n = Math.max(1, vals.length)
    const hasBase = o.base !== undefined && o.base !== null
    const lo = Math.min(...vals, hasBase ? o.base : Infinity)
    const hi = Math.max(...vals, hasBase ? o.base : -Infinity)
    const pad = (hi - lo) * 0.12 || Math.abs(hi) * 0.01 || 1
    const yOf = (v) => o.h * (1 - (v - (lo - pad)) / (hi + pad - (lo - pad)))
    const xOf = (i) => (n <= 1 ? o.w / 2 : (o.w * i) / (n - 1))
    const ref = hasBase ? o.base : vals[0]
    const last = vals[vals.length - 1]
    const col = o.color || tone(last - ref, o.convention)
    const wrap = host(parent)
    const svg = svgEl('svg', { width: o.w, height: o.h, viewBox: `0 0 ${o.w} ${o.h}`, style: `position:absolute;left:${o.x}px;top:${o.y}px;overflow:visible` }, wrap)
    svg.classList.add('f-line')
    const gid = nextId('f-grad-')
    const cid = nextId('f-clip-')
    const defs = svgEl('defs', {}, svg)
    const grad = svgEl('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 }, defs)
    svgEl('stop', { offset: 0, 'stop-color': col, 'stop-opacity': 0.34 }, grad)
    svgEl('stop', { offset: 1, 'stop-color': col, 'stop-opacity': 0 }, grad)
    const clip = svgEl('clipPath', { id: cid }, defs)
    const clipRect = svgEl('rect', { x: -2, y: -o.h, width: o.w + 4, height: o.h * 3 }, clip)
    const pts = vals.map((v, i) => [xOf(i), yOf(v)])
    const d = o.smooth ? smoothPath(pts) : `M${pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' L')}`
    if (hasBase) {
      const by = yOf(o.base)
      svgEl('line', { x1: 0, x2: o.w, y1: by, y2: by, stroke: th.sub, 'stroke-width': 1.6 * k, 'stroke-dasharray': `${8 * k} ${8 * k}`, opacity: 0.75 }, svg)
      if (o.baseLabel) {
        const t = svgEl('text', { x: o.w + 12 * k, y: by, 'dominant-baseline': 'middle', fill: th.sub, 'font-size': Math.round(20 * k), 'font-family': NUM }, svg)
        t.textContent = `${o.baseLabel} ${fmt(o.base, o.digits)}`
      }
    }
    if (o.area) svgEl('path', { d: `${d} L${o.w.toFixed(1)},${o.h.toFixed(1)} L0,${o.h.toFixed(1)} Z`, fill: `url(#${gid})`, 'clip-path': `url(#${cid})` }, svg)
    const path = svgEl('path', { d, fill: 'none', stroke: col, 'stroke-width': o.width * k, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg)
    const end = pts[pts.length - 1] || [o.w / 2, o.h / 2]
    const ring = o.dot ? svgEl('circle', { cx: end[0], cy: end[1], r: 7 * k, fill: 'none', stroke: col, 'stroke-width': 2.4 * k, opacity: 0 }, svg) : null
    const dot = o.dot ? svgEl('circle', { cx: end[0], cy: end[1], r: 7 * k, fill: col, stroke: th.light ? '#fff' : th.bg, 'stroke-width': 2 * k }, svg) : null
    let label = null
    if (o.label && vals.length) {
      const pct = ref ? ((last - ref) / Math.abs(ref)) * 100 : 0
      label = div({ position: 'absolute', left: `${o.x + end[0] + 18 * k}px`, top: `${o.y + end[1]}px`, display: 'flex', flexDirection: 'column', gap: `${2 * k}px`, fontFamily: NUM, whiteSpace: 'nowrap' }, wrap)
      div({ color: th.text, fontWeight: '800', fontSize: `${Math.round(34 * k)}px`, lineHeight: '1' }, label, fmt(last, o.digits))
      div({ color: tone(last - ref, o.convention), fontWeight: '700', fontSize: `${Math.round(24 * k)}px`, lineHeight: '1' }, label, `${arrow(last - ref)} ${signed(pct, 2)}%`)
      G().set(label, { yPercent: -50 })
    }
    return {
      el: svg,
      color: col,
      /** 描出来 + 光点跟着笔尖走 + 终点脉冲；返回描完的时间 */
      draw(tl, dopts) {
        const q = Object.assign({ at: 0, duration: 1.6, pulses: 3, ease: 'power1.inOut' }, dopts)
        const L = path.getTotalLength() || 1
        path.style.strokeDasharray = `${L} ${L}`
        const proxy = { p: 0 }
        const set = () => {
          const len = L * proxy.p
          path.style.strokeDashoffset = String(L - len)
          const pt = path.getPointAtLength(Math.max(0.01, len))
          clipRect.setAttribute('width', String(Math.max(0, pt.x + 2)))
          if (dot) {
            dot.setAttribute('cx', String(pt.x))
            dot.setAttribute('cy', String(pt.y))
          }
        }
        set()
        tl.fromTo(proxy, { p: 0 }, { p: 1, duration: q.duration, ease: q.ease, onUpdate: set }, q.at)
        if (dot) tl.fromTo(dot, { opacity: 0 }, { opacity: 1, duration: 0.12, ease: 'none' }, q.at)
        const done = q.at + q.duration
        // 终点脉冲是装饰：次数收在场景结尾之前，免得时间线比场景长（探针会报「后面的会被截掉」）
        const PULSE = 0.9
        const sceneEnd = window.MG && MG.config && Number(MG.config.duration) > 0 ? Number(MG.config.duration) : Infinity
        const pulses = Math.min(Math.max(0, Math.round(q.pulses)), Math.max(0, Math.floor((sceneEnd - done) / PULSE + 1e-6)))
        if (ring && pulses > 0) {
          // immediateRender: false —— 否则 fromTo 一创建就把「起始态」（不透明的圈）画上去，线还没描到终点圈就先亮了
          tl.fromTo(ring, { opacity: 0.9, attr: { r: 7 * k } }, { opacity: 0, attr: { r: 32 * k }, duration: PULSE, ease: 'power2.out', repeat: pulses - 1, immediateRender: false }, done)
        }
        if (label) tl.fromTo(label, { opacity: 0, x: -12 * k }, { opacity: 1, x: 0, duration: 0.35, ease: 'power3.out' }, done - 0.1)
        return done
      }
    }
  }

  // ── 徽章 / 报价卡 ───────────────────────────────────────────────────
  function badge(parent, opts) {
    const o = Object.assign({ x: W() / 2, y: H() / 2, value: 0, suffix: '%', digits: 2, size: 40, convention: undefined, text: null }, opts)
    const k = U()
    const v = Number(o.value) || 0
    const el = div(
      {
        position: 'absolute',
        left: `${o.x}px`,
        top: `${o.y}px`,
        display: 'inline-flex',
        alignItems: 'center',
        padding: `${o.size * 0.2}px ${o.size * 0.45}px`,
        borderRadius: `${o.size}px`,
        background: tone(v, o.convention),
        color: '#FFFFFF',
        fontFamily: NUM,
        fontWeight: '800',
        fontSize: `${o.size}px`,
        lineHeight: '1',
        whiteSpace: 'nowrap',
        boxShadow: `0 ${6 * k}px ${18 * k}px rgba(0,0,0,.28)`
      },
      host(parent),
      o.text ?? `${arrow(v)} ${signed(v, o.digits)}${o.suffix}`
    )
    el.className = 'f-badge'
    G().set(el, { xPercent: -50, yPercent: -50 })
    return {
      el,
      pop(tl, popts) {
        const q = Object.assign({ at: 0 }, popts)
        tl.fromTo(el, { opacity: 0, scale: 0.5 }, { opacity: 1, scale: 1, duration: 0.42, ease: 'back.out(2.2)' }, q.at)
        return q.at + 0.42
      }
    }
  }
  function quote(parent, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ x: 120, y: 120, w: 420, name: '沪深300', code: '', price: 0, change: 0, digits: 2, series: null, convention: undefined }, opts)
    const k = U()
    const chg = Number(o.change) || 0
    const col = tone(chg, o.convention)
    const el = div(
      {
        position: 'absolute',
        left: `${o.x}px`,
        top: `${o.y}px`,
        width: `${o.w}px`,
        boxSizing: 'border-box',
        padding: `${22 * k}px ${26 * k}px ${22 * k}px ${34 * k}px`,
        borderRadius: `${18 * k}px`,
        background: th.light ? th.panel : `linear-gradient(160deg, rgba(255,255,255,.09), rgba(255,255,255,.03))`,
        border: `1px solid ${th.line}`,
        boxShadow: th.light ? '0 10px 30px rgba(0,0,0,.08)' : '0 18px 40px rgba(0,0,0,.28)',
        color: th.text,
        fontFamily: SANS,
        overflow: 'hidden'
      },
      host(parent)
    )
    el.className = 'f-quote'
    div({ position: 'absolute', left: '0', top: '0', bottom: '0', width: `${6 * k}px`, background: col }, el)
    const head = div({ display: 'flex', alignItems: 'baseline', gap: `${12 * k}px` }, el)
    div({ fontWeight: '800', fontSize: `${Math.round(30 * k)}px` }, head, String(o.name))
    if (o.code) div({ fontFamily: NUM, color: th.sub, fontSize: `${Math.round(20 * k)}px` }, head, String(o.code))
    const row = div({ display: 'flex', alignItems: 'center', gap: `${16 * k}px`, marginTop: `${10 * k}px` }, el)
    div({ fontFamily: NUM, fontWeight: '800', fontSize: `${Math.round(58 * k)}px`, lineHeight: '1', color: th.text }, row, fmt(o.price, o.digits))
    div({ fontFamily: NUM, fontWeight: '800', fontSize: `${Math.round(24 * k)}px`, padding: `${6 * k}px ${12 * k}px`, borderRadius: `${8 * k}px`, background: col, color: '#FFFFFF', whiteSpace: 'nowrap' }, row, `${arrow(chg)} ${signed(chg, 2)}%`)
    let spark = null
    if (Array.isArray(o.series) && o.series.length > 1) {
      const sw = o.w - 60 * k
      const box = div({ position: 'relative', width: `${sw}px`, height: `${70 * k}px`, marginTop: `${14 * k}px` }, el)
      spark = line(box, o.series, { x: 0, y: 0, w: sw, h: 70 * k, base: Number(o.series[0]), baseLabel: '', color: col, label: false, width: 3, convention: o.convention, theme: th })
    }
    return {
      el,
      show(tl, sopts) {
        const q = Object.assign({ at: 0 }, sopts)
        tl.fromTo(el, { opacity: 0, y: 30 * k }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, q.at)
        if (spark) spark.draw(tl, { at: q.at + 0.25, duration: 1, pulses: 1 })
        return q.at + (spark ? 1.25 : 0.5)
      }
    }
  }

  // ── 大数滚动 ────────────────────────────────────────────────────────
  function count(tl, target, from, to, opts) {
    const o = Object.assign({ at: 0, duration: 1.2, decimals: null, prefix: '', suffix: '', zh: false, sign: false, color: false, convention: undefined, ease: 'power2.out' }, opts)
    const els = list(target)
    const proxy = { v: Number(from) || 0 }
    const render = () => {
      const v = proxy.v
      let s = o.zh ? zh(v, o.decimals ?? undefined) : fmt(v, o.decimals ?? 0)
      if (o.sign && v > 0) s = `+${s}`
      const text = `${o.prefix}${s}${o.suffix}`
      for (const el of els) {
        el.textContent = text
        if (o.color) el.style.color = tone(v, o.convention)
      }
    }
    render()
    tl.fromTo(proxy, { v: Number(from) || 0 }, { v: Number(to) || 0, duration: o.duration, ease: o.ease, onUpdate: render }, o.at)
    return o.at + o.duration
  }

  // ── 角标（免责声明默认放片尾资料来源卡，这里只在用户明确要角标、或者标「示例数据」时用） ────────
  function disclaimer(parent, opts) {
    const th = themeOf(opts && opts.theme)
    // 默认左下：顶部通常是行情条，底部正中是字幕。默认文案不改（老场景重渲时意思不能变）
    const o = Object.assign({ text: '不构成投资建议', corner: 'bottom-left', size: 24, x: null, y: null }, opts)
    const w = W()
    const h = H()
    const k = U()
    const tall = h > w
    const mx = o.x ?? Math.round(40 * k)
    // 竖屏避开平台 UI：顶部约 12%、底部约 22% 是按钮 / 标题区
    const my = o.y ?? Math.round(tall ? h * 0.12 : 34 * k)
    const bottom = o.corner.startsWith('bottom')
    const right = o.corner.endsWith('right')
    const el = div(
      {
        position: 'absolute',
        [right ? 'right' : 'left']: `${mx}px`,
        [bottom ? 'bottom' : 'top']: `${bottom ? Math.round(tall ? h * 0.22 : 34 * k) : my}px`,
        zIndex: '900',
        display: 'inline-flex',
        alignItems: 'center',
        gap: `${o.size * 0.4}px`,
        padding: `${o.size * 0.32}px ${o.size * 0.7}px`,
        borderRadius: `${o.size}px`,
        background: th.light ? 'rgba(255,255,255,.86)' : 'rgba(0,0,0,.5)',
        border: `1px solid ${th.line}`,
        color: th.light ? '#374151' : 'rgba(255,255,255,.92)',
        fontFamily: SANS,
        fontWeight: '600',
        fontSize: `${o.size}px`,
        lineHeight: '1',
        whiteSpace: 'nowrap'
      },
      host(parent)
    )
    el.className = 'f-disclaimer'
    span({ width: `${o.size * 0.34}px`, height: `${o.size * 0.34}px`, borderRadius: '50%', background: th.accent, display: 'inline-block', flex: 'none' }, el)
    span({}, el, String(o.text))
    return { el }
  }

  K.finance = {
    use,
    colors,
    tone,
    theme: (name) => themeOf(name),
    themes: Object.keys(THEMES),
    stage,
    ticker,
    candles,
    line,
    badge,
    quote,
    count,
    disclaimer,
    fmt,
    zh,
    signed
  }
})()
