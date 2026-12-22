/**
 * MGKit.math —— 数学讲解：公式逐笔写出 / 变形 / 高亮，坐标系与函数图像，数轴，几何作图，线性变换。依赖 GSAP；公式要 MathJax。
 *
 *   <script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>
 *   <script src="kb-mg://lib/mg/kit/math.js"></script>                      （要放在 MathJax 前面：它先写好 MathJax 的配置）
 *   <script src="kb-mg://lib/mathjax/es5/tex-svg-full.js"></script>
 *
 * 公式（异步，放进 MG.delay(async () => { … })）：
 *   const f = await M.tex('#svg' 或 HTML 容器, 'a^2+b^2=c^2', { size: 72, color: '#fff', x: 960, y: 400, align: 'center' })
 *     SVG 里 x / y 是锚点（align left / center / right，valign middle / baseline / top）；HTML 容器里就是行内元素
 *     f.write(tl, { at, duration })   逐笔写出（先描边、再填充，Manim 的 Write）
 *     f.show(tl, { at, duration, stagger }) / f.hide(tl, { at })   淡入（逐个字符上浮）/ 淡出
 *     f.part('x') → 字形数组：公式里用 \class{x}{…} 标出来的部分；f.range(i, j) 按序号取
 *     f.color(tl, part, '#ffd23a', { at }) 变色；f.box(tl, part, { at, color }) 画框；f.underline(tl, part, { at }) 下划线；f.flash(tl, part, { at }) 闪一下
 *   M.transform(tl, f1, f2, { at, duration, pairs })  公式变形：同名 \class → 按先后顺序对齐的相同字符 → 剩下的同字符就近配对，飞到新位置；
 *     多出来的淡出、新出现的淡入（TransformMatchingTex）。后面几步先 hidden: true 排好；pairs: [['A 的 class', 'B 的 class']] 手动指定
 *   上色写 \textcolor{#ffd23a}{内容}（\color 在 MathJax 里是开关，会把后面整组都染上）；公式里的中文用 \text{面积}（淡入，不逐笔描）
 *   M.katex(el, latex, { size, color, display }) 用 KaTeX 排静态公式（HTML，要引入 katex.min.js + katex.min.css）
 * 坐标系：
 *   const P = M.plane('#svg', { x: [-4, 4], y: [-2, 5], box: [x, y, w, h], grid: 1, ticks: 1, labels: true, equal: false })
 *   P.toPx(x, y) / P.fromPx(px, py)；P.axes / P.gridEl（<g>，可以 M.drawIn 画出来）
 *   P.plot(x => x * x, { domain, color, width }) → { el, update(), morph(tl, g, { at, duration }) }
 *   P.parametric(t => x, t => y, { t: [0, 2π] }) / P.point(x, y, { label, color }) → { el, set(x, y) }
 *   P.line([x1, y1], [x2, y2], { extend }) / P.vector([x0, y0], [x1, y1]) / P.segment
 *   P.area(f, a, b, { base: 0 或函数 }) → { el, reveal(tl, { at, duration }) } / P.riemann(f, a, b, n) → { el, rects, grow(tl, { at, stagger }) }
 *   P.tangent(f, x0, { length }) → { el, set(x0) }；P.dropLines(x, y) 到坐标轴的虚线；await P.tex(x, y, 'f(x)', opts) 公式标签；P.label(x, y, '文字')
 *   P.linearGrid({ step, extent }) → { apply(tl, [[a, b], [c, d]], { at, duration }) } 3B1B 式线性变换（配 P.vector(…, { transformable: true })）
 *   M.track(tl, from, to, { at, duration, ease }, (v) => { … })  数值追踪器（切线滑动、点沿曲线走、参数变化都用它）
 * 数轴：M.numberLine(svg, { min, max, step, x, y, width }) → { toPx(v), point(v), jump(tl, a, b, { at, label }), range(tl, a, b, { at }) }
 * 几何：const Gm = M.geometry(svg, { color, width })  Gm.point(P, 'A', { dir }) / segment / polygon / circle / arc / angle(A, B, C, { label }) / right(A, B, C) / ticks(A, B, n) / label
 *   M.pt：mid / lerp / dist / foot（垂足）/ intersect / rotate / add / sub / scale / angle
 * 画出来：M.drawIn(tl, 元素或数组, { at, duration, stagger })（线条描边动画；有 MGKit.draw 的话也可以用它的 drawIn）
 */
; (function () {
  'use strict'
  const K = (window.MGKit = window.MGKit || {})
  const NS = 'http://www.w3.org/2000/svg'
  // MathJax 的配置必须在它加载前写好：字形直接内联成路径（逐笔写、变形要拿到每个字形），不自动排版整页
  if (!window.MathJax) {
    window.MathJax = { svg: { fontCache: 'none' }, startup: { typeset: false }, options: { enableMenu: false } }
  }
  const G = () => {
    if (!window.gsap) throw new Error('MGKit.math 要先引入 GSAP：<script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>')
    return window.gsap
  }
  const el = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag)
    for (const k in attrs || {}) if (attrs[k] !== undefined && attrs[k] !== null && attrs[k] !== false) n.setAttribute(k, attrs[k])
    if (parent) parent.appendChild(n)
    return n
  }
  const $ = (x) => (typeof x === 'string' ? document.querySelector(x) : x && x.el instanceof Element ? x.el : x)
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
  const f3 = (v) => (Math.abs(v) < 1e-9 ? '0' : Number(v.toFixed(3)).toString())
  let uid = 0

  // ── MathJax → 扁平字形 ─────────────────────────────────────────────
  async function mathjax() {
    const MJ = window.MathJax
    if (!MJ || !MJ.startup || !MJ.startup.promise) {
      throw new Error('公式要引入 MathJax：<script src="kb-mg://lib/mathjax/es5/tex-svg-full.js"></script>（放在 math.js 后面）')
    }
    await MJ.startup.promise
    return MJ
  }
  async function texToSvg(latex, display) {
    const MJ = await mathjax()
    const node = MJ.tex2svgPromise ? await MJ.tex2svgPromise(latex, { display }) : MJ.tex2svg(latex, { display })
    const err = node.querySelector('[data-mml-node="merror"]')
    if (err) throw new Error(`公式写错了：${err.getAttribute('data-mjx-error') || err.textContent}  ←  ${latex}`)
    const svg = node.querySelector('svg')
    if (!svg) throw new Error('MathJax 没有产出 SVG：' + latex)
    return svg
  }
  const LEAF = 'path,rect,line,polyline,polygon,ellipse,circle,use'
  /** 叶子元素继承到的 fill（\color 在祖先 g 上），currentColor 视为「跟随公式颜色」 */
  function inheritedPaint(n, stop) {
    for (let p = n; p && p !== stop; p = p.parentNode) {
      const f = p.getAttribute && p.getAttribute('fill')
      if (f && f !== 'currentColor') return f
      if (f === 'currentColor') return null
    }
    return null
  }
  function classesOf(n, stop) {
    const out = []
    for (let p = n.parentNode; p && p !== stop; p = p.parentNode) {
      const c = p.getAttribute && p.getAttribute('class')
      if (c) for (const x of c.split(/\s+/)) if (x && !/^(MathJax|mjx-)/.test(x)) out.push(x)
      const id = p.getAttribute && p.getAttribute('id')
      if (id && !/^MJX/.test(id)) out.push('#' + id)
    }
    return out
  }

  class Formula {
    constructor(out, flat, glyphs, scale, latex, box) {
      this.el = out
      this.flat = flat
      this.glyphs = glyphs
      this.scale = scale
      this.latex = latex
      this.width = box.w
      this.height = box.h
    }
    /** \class{name}{…} 标出来的字形；传数组 / 数字区间也行 */
    part(key) {
      if (Array.isArray(key)) return key.flatMap((k) => (typeof k === 'number' ? [this.glyphs[k]] : this.part(k))).filter(Boolean)
      if (typeof key === 'number') return this.glyphs[key] ? [this.glyphs[key]] : []
      if (!key) return this.glyphs.slice()
      const hit = this.glyphs.filter((g) => g.classes.includes(key))
      if (!hit.length) {
        const msg = `MGKit.math：公式里没有 \\class{${key}}{…}：${this.latex}`
        if (window.MG && MG.warn) MG.warn(msg)
        else console.warn(msg)
      }
      return hit
    }
    range(i, j) {
      return this.glyphs.slice(i, j === undefined ? undefined : j + 1)
    }
    _list(part) {
      if (!part) return this.glyphs
      if (Array.isArray(part) && part.length && part[0] && part[0].node) return part
      return this.part(part)
    }
    /** 字形们在屏幕（页面）上的外框 */
    bounds(part) {
      const list = this._list(part)
      let l = Infinity
      let t = Infinity
      let r = -Infinity
      let b = -Infinity
      for (const g of list) {
        const bb = g.node.getBoundingClientRect()
        if (!bb.width && !bb.height) continue
        l = Math.min(l, bb.left)
        t = Math.min(t, bb.top)
        r = Math.max(r, bb.right)
        b = Math.max(b, bb.bottom)
      }
      return { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t, cx: (l + r) / 2, cy: (t + b) / 2 }
    }
    /** 先藏起来（write / show 之前的状态） */
    hideNow() {
      for (const g of this.glyphs) g.node.style.visibility = 'hidden'
      return this
    }
    write(tl, opts) {
      const o = Object.assign({ at: 0, duration: 1.2, lag: null, stroke: 2.2, ease: 'power1.inOut', part: null }, opts)
      const list = this._list(o.part)
      const n = list.length
      if (!n) return o.at
      const lag = o.lag ?? Math.min(0.35, Math.max(0.12, 3 / n))
      const d = o.duration / (1 + (n - 1) * lag)
      for (const g of list) {
        const m = g.base
        const k = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1
        g.sw = o.stroke / (this.scale * k)
        g.L = 0
        try {
          g.L = g.node.getTotalLength ? g.node.getTotalLength() : 0
        } catch (e) { }
        g.node.style.visibility = 'hidden'
      }
      const ease = G().parseEase(o.ease)
      const proxy = { t: 0 }
      tl.to(proxy, {
        t: o.duration,
        duration: o.duration,
        ease: 'none',
        immediateRender: false,
        onUpdate: () => {
          list.forEach((g, i) => {
            const k = clamp01((proxy.t - i * d * lag) / d)
            const s = g.node.style
            if (k <= 0) {
              s.visibility = 'hidden'
              return
            }
            s.visibility = ''
            const border = ease(clamp01(k / 0.6))
            const fill = clamp01((k - 0.4) / 0.5)
            const strokeA = 1 - clamp01((k - 0.75) / 0.25)
            if (g.L > 0 && k < 1) {
              s.stroke = 'currentColor'
              if (g.color) s.stroke = g.color
              s.strokeWidth = String(g.sw)
              s.strokeDasharray = `${g.L} ${g.L + 1}`
              s.strokeDashoffset = String(g.L * (1 - border))
              s.strokeOpacity = String(strokeA)
              s.fillOpacity = String(fill)
            } else {
              s.stroke = ''
              s.strokeWidth = ''
              s.strokeDasharray = ''
              s.strokeDashoffset = ''
              s.strokeOpacity = ''
              s.fillOpacity = k >= 1 ? '' : String(fill)
            }
          })
        }
      }, o.at)
      return o.at + o.duration
    }
    show(tl, opts) {
      const o = Object.assign({ at: 0, duration: 0.6, stagger: 0.03, dy: 0.35, ease: 'power3.out', part: null }, opts)
      const list = this._list(o.part)
      for (const g of list) g.node.style.visibility = 'hidden'
      const proxy = { t: 0 }
      const span = o.duration + o.stagger * Math.max(0, list.length - 1)
      const ease = G().parseEase(o.ease)
      tl.to(proxy, {
        t: span,
        duration: span,
        ease: 'none',
        immediateRender: false,
        onUpdate: () => {
          list.forEach((g, i) => {
            const k = clamp01((proxy.t - i * o.stagger) / o.duration)
            const e = ease(k)
            g.node.style.visibility = k > 0 ? '' : 'hidden'
            g.node.style.opacity = k >= 1 ? '' : String(e)
            setMatrix(g, g.base, 0, (1 - e) * o.dy * 1000)
          })
        }
      }, o.at)
      return o.at + span
    }
    hide(tl, opts) {
      const o = Object.assign({ at: 0, duration: 0.4, part: null }, opts)
      const list = this._list(o.part)
      const proxy = { k: 0 }
      tl.to(proxy, {
        k: 1,
        duration: o.duration,
        ease: 'power1.in',
        immediateRender: false,
        onUpdate: () => {
          for (const g of list) {
            g.node.style.opacity = String(1 - proxy.k)
            if (proxy.k >= 1) g.node.style.visibility = 'hidden'
          }
        }
      }, o.at)
      return o.at + o.duration
    }
    color(tl, part, color, opts) {
      const o = Object.assign({ at: 0, duration: 0.4 }, opts)
      const list = this._list(part)
      for (const g of list) {
        tl.to(g.node, { fill: color, duration: o.duration, ease: 'power1.inOut', immediateRender: false, onComplete: () => (g.color = color) }, o.at)
      }
      return o.at + o.duration
    }
    _overlayRect(part, pad) {
      const b = this.bounds(part)
      const svg = this.el
      const inv = dm(svg.getScreenCTM()).inverse()
      const p1 = new DOMPoint(b.left - pad, b.top - pad).matrixTransform(inv)
      const p2 = new DOMPoint(b.right + pad, b.bottom + pad).matrixTransform(inv)
      return { x: Math.min(p1.x, p2.x), y: Math.min(p1.y, p2.y), w: Math.abs(p2.x - p1.x), h: Math.abs(p2.y - p1.y) }
    }
    box(tl, part, opts) {
      const o = Object.assign({ at: 0, duration: 0.6, color: '#ffd23a', padding: 10, width: 3, radius: 8 }, opts)
      let rect = null
      const proxy = { k: 0 }
      tl.to(proxy, {
        k: 1,
        duration: o.duration,
        ease: 'power2.inOut',
        immediateRender: false,
        onStart: () => {
          if (rect) return
          const r = this._overlayRect(part, o.padding)
          const px = 1 / this.scale
          rect = el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: o.radius * px, fill: 'none', stroke: o.color, 'stroke-width': o.width * px }, this.el)
          rect.__L = rect.getTotalLength()
        },
        onUpdate: () => {
          if (!rect) return
          rect.style.strokeDasharray = `${rect.__L} ${rect.__L}`
          rect.style.strokeDashoffset = String(rect.__L * (1 - proxy.k))
        }
      }, o.at)
      return o.at + o.duration
    }
    underline(tl, part, opts) {
      const o = Object.assign({ at: 0, duration: 0.5, color: '#ffd23a', padding: 8, width: 4 }, opts)
      let line = null
      const proxy = { k: 0 }
      tl.to(proxy, {
        k: 1,
        duration: o.duration,
        ease: 'power2.inOut',
        immediateRender: false,
        onStart: () => {
          if (line) return
          const r = this._overlayRect(part, o.padding)
          const px = 1 / this.scale
          line = el('line', { x1: r.x, y1: r.y + r.h, x2: r.x + r.w, y2: r.y + r.h, stroke: o.color, 'stroke-width': o.width * px, 'stroke-linecap': 'round' }, this.el)
        },
        onUpdate: () => {
          if (!line) return
          const x1 = Number(line.getAttribute('x1'))
          const r = this._overlayRect(part, o.padding)
          line.setAttribute('x2', x1 + r.w * proxy.k)
        }
      }, o.at)
      return o.at + o.duration
    }
    flash(tl, part, opts) {
      const o = Object.assign({ at: 0, color: '#ffd23a', scale: 1.2, duration: 0.6 }, opts)
      const list = this._list(part)
      const proxy = { k: 0 }
      let c = null
      tl.to(proxy, {
        k: 1,
        duration: o.duration,
        ease: 'none',
        immediateRender: false,
        onStart: () => {
          const b = this._overlayRect(list, 0)
          c = [b.x + b.w / 2, b.y + b.h / 2]
        },
        onUpdate: () => {
          if (!c) return
          const s = 1 + (o.scale - 1) * Math.sin(Math.PI * proxy.k)
          for (const g of list) {
            const m = g.base
            // 绕整组中心缩放：M' = T(c) S T(-c) M
            const nm = { a: m.a * s, b: m.b * s, c: m.c * s, d: m.d * s, e: c[0] + (m.e - c[0]) * s, f: c[1] + (m.f - c[1]) * s }
            g.node.setAttribute('transform', `matrix(${f3(nm.a)} ${f3(nm.b)} ${f3(nm.c)} ${f3(nm.d)} ${f3(nm.e)} ${f3(nm.f)})`)
            const base = g.color || getComputedStyle(this.el).color
            g.node.style.fill = proxy.k < 1 ? G().utils.interpolate(base, o.color, Math.sin(Math.PI * proxy.k)) : ''
          }
        }
      }, o.at)
      return o.at + o.duration
    }
  }
  const dm = (m) => new DOMMatrix([m.a, m.b, m.c, m.d, m.e, m.f])
  function setMatrix(g, m, dx, dy) {
    g.node.setAttribute('transform', `matrix(${f3(m.a)} ${f3(m.b)} ${f3(m.c)} ${f3(m.d)} ${f3(m.e + (dx || 0))} ${f3(m.f + (dy || 0))})`)
  }

  async function tex(target, latex, opts) {
    const o = Object.assign({ size: 64, color: null, x: 0, y: 0, align: 'left', valign: 'middle', display: true, hidden: false }, opts)
    const host = $(target)
    if (!host) throw new Error('MGKit.math.tex：找不到容器 ' + target)
    const src = await texToSvg(String(latex), o.display)
    const vb = (src.getAttribute('viewBox') || '0 0 1000 1000').split(/[\s,]+/).map(Number)
    const scale = o.size / 1000
    const w = vb[2] * scale
    const h = vb[3] * scale
    const inSvg = host instanceof SVGElement
    const out = el('svg', { viewBox: vb.join(' '), width: f3(w), height: f3(h), class: 'mg-tex' })
    out.style.overflow = 'visible'
    if (inSvg) {
      const ax = o.align === 'center' ? o.x - w / 2 : o.align === 'right' ? o.x - w : o.x
      // 基线在 viewBox 的 y=0 处
      const baseY = -vb[1] * scale
      const ay = o.valign === 'baseline' ? o.y - baseY : o.valign === 'top' ? o.y : o.y - h / 2
      out.setAttribute('x', f3(ax))
      out.setAttribute('y', f3(ay))
    } else {
      out.style.display = 'inline-block'
      out.style.verticalAlign = `${f3(-(vb[1] + vb[3]) * scale)}px`
    }
    out.setAttribute('fill', o.color || 'currentColor')
    out.setAttribute('stroke', 'none')
    if (o.color) out.style.color = o.color
    host.appendChild(out)
    // 先把 MathJax 的树整个放进来量每个叶子的矩阵，再换成扁平的一层
    const defs = src.querySelector('defs')
    const tree = [...src.childNodes].filter((n) => n.nodeType === 1 && n.tagName.toLowerCase() !== 'defs')
    const holder = el('g', {}, out)
    if (defs) out.insertBefore(defs, holder)
    for (const n of tree) holder.appendChild(n)
    const ctm = out.getScreenCTM()
    if (!ctm) {
      out.remove()
      throw new Error('MGKit.math.tex：容器要先放进页面、而且不能是 display:none（要量字形位置）')
    }
    const inv = dm(ctm).inverse()
    const leaves = [...holder.querySelectorAll(LEAF)].filter((n) => !n.closest('defs'))
    const flat = el('g', { class: 'mg-tex-glyphs' })
    const glyphs = []
    for (const n of leaves) {
      const sc = n.getScreenCTM()
      if (!sc) continue
      const m = inv.multiply(dm(sc))
      let node
      if (n.tagName.toLowerCase() === 'use') {
        const ref = (n.getAttribute('href') || n.getAttribute('xlink:href') || '').replace(/^#/, '')
        const target = ref && (out.querySelector('#' + CSS.escape(ref)) || document.getElementById(ref))
        if (!target) continue
        node = target.cloneNode(true)
        node.removeAttribute('id')
        const c = n.getAttribute('data-c') || target.getAttribute('data-c')
        if (c) node.setAttribute('data-c', c)
      } else {
        node = n.cloneNode(false)
      }
      node.removeAttribute('transform')
      const paint = inheritedPaint(n, holder)
      if (paint) node.setAttribute('fill', paint)
      // MathJax 的叶子是 stroke-width=0 的纯填充；写的时候再加描边
      node.removeAttribute('stroke-width')
      node.removeAttribute('stroke')
      const base = { a: m.a, b: m.b, c: m.c, d: m.d, e: m.e, f: m.f }
      const g = { node, base, key: node.getAttribute('data-c') || node.tagName.toLowerCase(), classes: classesOf(n, holder), color: paint, index: glyphs.length }
      setMatrix(g, base)
      flat.appendChild(node)
      glyphs.push(g)
    }
    holder.remove()
    out.appendChild(flat)
    const f = new Formula(out, flat, glyphs, scale, latex, { w, h })
    f.id = ++uid
    if (o.hidden) f.hideNow()
    return f
  }

  /** 公式变形：配对的字形从旧位置飞到新位置 */
  function transform(tl, A, B, opts) {
    // fadeOut / fadeIn：多出来的字符在前 60% 淡出、新字符在后 60% 淡入（中间有交叠，不会出现「半空」的一瞬）
    const o = Object.assign({ at: 0, duration: 1, ease: 'power2.inOut', arc: 0, fadeOut: 0.6, fadeIn: 0.6, pairs: null }, opts)
    B.hideNow()
    let plan = null
    const build = () => {
      if (plan) return
      const usedA = new Set()
      const usedB = new Set()
      const pairs = []
      const link = (a, b) => {
        if (!a || !b || usedA.has(a) || usedB.has(b)) return
        usedA.add(a)
        usedB.add(b)
        pairs.push([a, b])
      }
      // 1) 手动指定：[[A 的 class 或序号, B 的 class 或序号], …]
      for (const [ka, kb] of o.pairs || []) {
        const la = A.part(ka)
        const lb = B.part(kb)
        for (let i = 0; i < Math.min(la.length, lb.length); i++) link(la[i], lb[i])
      }
      // 2) 同名 \class：组内按顺序配对
      const classes = new Set(A.glyphs.flatMap((g) => g.classes))
      for (const c of classes) {
        const la = A.glyphs.filter((g) => g.classes.includes(c) && !usedA.has(g))
        const lb = B.glyphs.filter((g) => g.classes.includes(c) && !usedB.has(g))
        for (let i = 0; i < Math.min(la.length, lb.length); i++) if (la[i].key === lb[i].key) link(la[i], lb[i])
      }
      // 3) 按顺序对齐（最长公共子序列，像 diff）：大部分没变的字符保持先后顺序一一对应，
      //    避免「第 2 个 a」被配到另一个分式里去、满屏乱飞
      const seqA = A.glyphs.filter((g) => !usedA.has(g))
      const seqB = B.glyphs.filter((g) => !usedB.has(g))
      const n = seqA.length
      const m2 = seqB.length
      const dp = Array.from({ length: n + 1 }, () => new Int16Array(m2 + 1))
      for (let i = n - 1; i >= 0; i--) for (let j = m2 - 1; j >= 0; j--) dp[i][j] = seqA[i].key === seqB[j].key ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
      for (let i = 0, j = 0; i < n && j < m2;) {
        if (seqA[i].key === seqB[j].key) {
          link(seqA[i], seqB[j])
          i++
          j++
        } else if (dp[i + 1][j] >= dp[i][j + 1]) i++
        else j++
      }
      // 4) 剩下的同一个字符：按距离最近的配（换到等号另一边的项飞过去）
      const center = (g) => {
        const b = g.node.getBoundingClientRect()
        return [b.left + b.width / 2, b.top + b.height / 2]
      }
      const restA = A.glyphs.filter((g) => !usedA.has(g))
      const restB = B.glyphs.filter((g) => !usedB.has(g))
      const cand = []
      for (const a of restA) {
        const ca = center(a)
        for (const b of restB) {
          if (a.key !== b.key) continue
          const cb = center(b)
          cand.push([Math.hypot(ca[0] - cb[0], ca[1] - cb[1]), a, b])
        }
      }
      cand.sort((x, y) => x[0] - y[0])
      for (const [, a, b] of cand) link(a, b)
      // getScreenCTM 在这版 Chromium 里是 SVGMatrix，和 DOMMatrix 不能混着乘：统一转成 DOMMatrix
      const SA = dm(A.el.getScreenCTM())
      const SBi = dm(B.el.getScreenCTM()).inverse()
      const toB = (m) => {
        const M = SBi.multiply(SA.multiply(dm(m)))
        return { a: M.a, b: M.b, c: M.c, d: M.d, e: M.e, f: M.f }
      }
      const baseColor = getComputedStyle(A.el).color
      const colorB = getComputedStyle(B.el).color
      plan = {
        moves: pairs.map(([a, b]) => ({ a, b, from: toB(a.base), to: b.base, ca: a.color || baseColor, cb: b.color || colorB })),
        outs: A.glyphs.filter((g) => !usedA.has(g)),
        ins: B.glyphs.filter((g) => !usedB.has(g))
      }
    }
    const proxy = { k: 0 }
    const ease = G().parseEase(o.ease)
    const lerp = (x, y, k) => x + (y - x) * k
    tl.to(proxy, {
      k: 1,
      duration: o.duration,
      ease: 'none',
      immediateRender: false,
      onStart: build,
      onUpdate: () => {
        build()
        const k = proxy.k
        const e = ease(k)
        for (const mv of plan.moves) {
          mv.a.node.style.visibility = 'hidden'
          const s = mv.b.node.style
          s.visibility = ''
          s.opacity = ''
          const lift = o.arc ? Math.sin(Math.PI * e) * o.arc * 1000 : 0
          const m = { a: lerp(mv.from.a, mv.to.a, e), b: lerp(mv.from.b, mv.to.b, e), c: lerp(mv.from.c, mv.to.c, e), d: lerp(mv.from.d, mv.to.d, e), e: lerp(mv.from.e, mv.to.e, e), f: lerp(mv.from.f, mv.to.f, e) - lift }
          setMatrix(mv.b, m)
          s.fill = k < 1 && mv.ca !== mv.cb ? G().utils.interpolate(mv.ca, mv.cb, e) : ''
        }
        const fo = clamp01(k / o.fadeOut)
        for (const g of plan.outs) {
          g.node.style.opacity = String(1 - fo)
          g.node.style.visibility = fo >= 1 ? 'hidden' : ''
        }
        const fi = clamp01((k - (1 - o.fadeIn)) / o.fadeIn)
        for (const g of plan.ins) {
          g.node.style.visibility = fi > 0 ? '' : 'hidden'
          g.node.style.opacity = fi >= 1 ? '' : String(fi)
        }
      }
    }, o.at)
    return o.at + o.duration
  }

  function katexRender(target, latex, opts) {
    const o = Object.assign({ display: true, size: null, color: null }, opts)
    if (!window.katex) throw new Error('要先引入 KaTeX：<link rel="stylesheet" href="kb-mg://lib/katex/dist/katex.min.css"><script src="kb-mg://lib/katex/dist/katex.min.js"></script>')
    const node = $(target)
    window.katex.render(String(latex), node, { displayMode: o.display, throwOnError: true, output: 'html', strict: false })
    if (o.size) node.style.fontSize = typeof o.size === 'number' ? `${o.size}px` : o.size
    if (o.color) node.style.color = o.color
    return node
  }

  // ── 线条描边动画（坐标轴、函数图像、几何图形） ─────────────────────
  function drawIn(tl, targets, opts) {
    const o = Object.assign({ at: 0, duration: 1, stagger: 0, ease: 'power2.inOut' }, opts)
    const list = (Array.isArray(targets) ? targets : [targets]).flatMap((t) => {
      const n = $(t && t.el ? t.el : t)
      if (!n) return []
      return n.matches('path,line,polyline,polygon,circle,ellipse,rect') ? [n] : [...n.querySelectorAll('path,line,polyline,polygon,circle,ellipse,rect')]
    })
    const items = list.map((n) => {
      let L = 0
      try {
        L = n.getTotalLength()
      } catch (e) { }
      const cs = getComputedStyle(n)
      const fill = cs.fill && cs.fill !== 'none' && cs.fill !== 'rgba(0, 0, 0, 0)'
      const stroke = cs.stroke && cs.stroke !== 'none' && parseFloat(cs.strokeWidth) > 0 && L > 0
      n.style.visibility = 'hidden'
      if (fill) n.style.fillOpacity = '0'
      return { n, L, fill, stroke, fo: parseFloat(cs.fillOpacity) || 1 }
    })
    const proxy = { t: 0 }
    const ease = G().parseEase(o.ease)
    const span = o.duration + o.stagger * Math.max(0, items.length - 1)
    tl.to(proxy, {
      t: span,
      duration: span,
      ease: 'none',
      immediateRender: false,
      onUpdate: () => {
        items.forEach((it, i) => {
          const k = clamp01((proxy.t - i * o.stagger) / o.duration)
          const e = ease(k)
          const s = it.n.style
          s.visibility = k > 0 ? '' : 'hidden'
          if (it.stroke) {
            s.strokeDasharray = k >= 1 ? '' : `${it.L} ${it.L + 1}`
            s.strokeDashoffset = k >= 1 ? '' : String(it.L * (1 - e))
          } else s.opacity = k >= 1 ? '' : String(e)
          if (it.fill) s.fillOpacity = k >= 1 ? '' : String(it.fo * clamp01((k - 0.6) / 0.4))
        })
      }
    }, o.at)
    return o.at + span
  }

  function track(tl, from, to, opts, cb) {
    const o = Object.assign({ at: 0, duration: 1, ease: 'power1.inOut', immediate: false }, opts)
    const p = { v: from }
    if (o.immediate) cb(from)
    tl.to(p, { v: to, duration: o.duration, ease: o.ease, immediateRender: false, onUpdate: () => cb(p.v) }, o.at)
    return o.at + o.duration
  }

  // ── 点运算 ─────────────────────────────────────────────────────────
  const pt = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1]],
    scale: (a, k) => [a[0] * k, a[1] * k],
    mid: (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
    lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
    dist: (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]),
    /** 向量 a→b 的方向角（度，屏幕坐标：0 = 向右，90 = 向下） */
    angle: (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI,
    rotate: (p, o, deg) => {
      const r = (deg * Math.PI) / 180
      const c = Math.cos(r)
      const s = Math.sin(r)
      const dx = p[0] - o[0]
      const dy = p[1] - o[1]
      return [o[0] + dx * c - dy * s, o[1] + dx * s + dy * c]
    },
    /** 点 p 到直线 ab 的垂足 */
    foot: (p, a, b) => {
      const dx = b[0] - a[0]
      const dy = b[1] - a[1]
      const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)
      return [a[0] + dx * t, a[1] + dy * t]
    },
    /** 直线 ab 与直线 cd 的交点（平行返回 null） */
    intersect: (a, b, c, d) => {
      const d1 = [b[0] - a[0], b[1] - a[1]]
      const d2 = [d[0] - c[0], d[1] - c[1]]
      const den = d1[0] * d2[1] - d1[1] * d2[0]
      if (Math.abs(den) < 1e-12) return null
      const t = ((c[0] - a[0]) * d2[1] - (c[1] - a[1]) * d2[0]) / den
      return [a[0] + d1[0] * t, a[1] + d1[1] * t]
    }
  }

  // ── 坐标系 ─────────────────────────────────────────────────────────
  class Plane {
    constructor(target, opts) {
      const o = Object.assign({
        x: [-5, 5], y: [-3, 3], box: null, grid: 1, ticks: 1, labels: true, equal: false,
        axisColor: '#e8e8e8', gridColor: 'rgba(255,255,255,.12)', labelColor: '#c9ced6', fontSize: 24,
        axisWidth: 3, arrows: true, xLabel: 'x', yLabel: 'y', font: '"Bahnschrift","Segoe UI","Microsoft YaHei",sans-serif', origin: true
      }, opts)
      const svg = $(target)
      if (!svg) throw new Error('MGKit.math.plane：找不到 SVG ' + target)
      this.svg = svg
      this.o = o
      const W = (window.MG && MG.config.width) || 1920
      const H = (window.MG && MG.config.height) || 1080
      const b = Array.isArray(o.box) ? { x: o.box[0], y: o.box[1], w: o.box[2], h: o.box[3] } : o.box ? { x: o.box.left ?? o.box.x, y: o.box.top ?? o.box.y, w: o.box.width ?? o.box.w, h: o.box.height ?? o.box.h } : { x: W * 0.1, y: H * 0.1, w: W * 0.8, h: H * 0.8 }
      let sx = b.w / (o.x[1] - o.x[0])
      let sy = b.h / (o.y[1] - o.y[0])
      if (o.equal) {
        const s = Math.min(sx, sy)
        b.x += (b.w - s * (o.x[1] - o.x[0])) / 2
        b.y += (b.h - s * (o.y[1] - o.y[0])) / 2
        b.w = s * (o.x[1] - o.x[0])
        b.h = s * (o.y[1] - o.y[0])
        sx = sy = s
      }
      this.b = b
      this.sx = sx
      this.sy = sy
      this.el = el('g', { class: 'mg-plane' }, svg)
      this.gridEl = el('g', { class: 'mg-plane-grid' }, this.el)
      this.axes = el('g', { class: 'mg-plane-axes' }, this.el)
      this.labelsEl = el('g', { class: 'mg-plane-labels' }, this.el)
      this.layer = el('g', { class: 'mg-plane-content' }, this.el)
      this.top = el('g', { class: 'mg-plane-top' }, this.el)
      this._grid()
      this._axes()
    }
    toPx(x, y) {
      return [this.b.x + (x - this.o.x[0]) * this.sx, this.b.y + (this.o.y[1] - y) * this.sy]
    }
    fromPx(px, py) {
      return [this.o.x[0] + (px - this.b.x) / this.sx, this.o.y[1] - (py - this.b.y) / this.sy]
    }
    _ticks(a, b, step) {
      const out = []
      if (!(step > 0)) return out
      const s = Math.ceil(a / step - 1e-9)
      for (let i = s; i * step <= b + 1e-9; i++) out.push(Number((i * step).toFixed(10)))
      return out
    }
    _grid() {
      const o = this.o
      if (!o.grid) return
      const st = { stroke: o.gridColor, 'stroke-width': 1.5 }
      for (const x of this._ticks(o.x[0], o.x[1], o.grid)) {
        const [px] = this.toPx(x, 0)
        el('line', Object.assign({ x1: px, y1: this.b.y, x2: px, y2: this.b.y + this.b.h }, st), this.gridEl)
      }
      for (const y of this._ticks(o.y[0], o.y[1], o.grid)) {
        const [, py] = this.toPx(0, y)
        el('line', Object.assign({ x1: this.b.x, y1: py, x2: this.b.x + this.b.w, y2: py }, st), this.gridEl)
      }
    }
    _axes() {
      const o = this.o
      const x0 = Math.min(Math.max(0, o.x[0]), o.x[1])
      const y0 = Math.min(Math.max(0, o.y[0]), o.y[1])
      const [ox, oy] = this.toPx(x0, y0)
      const st = { stroke: o.axisColor, 'stroke-width': o.axisWidth, 'stroke-linecap': 'round', fill: 'none' }
      const ext = o.arrows ? 18 : 0
      this.xAxis = el('line', Object.assign({ x1: this.b.x - 6, y1: oy, x2: this.b.x + this.b.w + ext, y2: oy }, st), this.axes)
      this.yAxis = el('line', Object.assign({ x1: ox, y1: this.b.y + this.b.h + 6, x2: ox, y2: this.b.y - ext }, st), this.axes)
      if (o.arrows) {
        const hx = this.b.x + this.b.w + ext
        const hy = this.b.y - ext
        el('path', Object.assign({}, st, { d: `M${hx - 14} ${oy - 8} L${hx} ${oy} L${hx - 14} ${oy + 8}`, 'stroke-linejoin': 'round' }), this.axes)
        el('path', Object.assign({}, st, { d: `M${ox - 8} ${hy + 14} L${ox} ${hy} L${ox + 8} ${hy + 14}`, 'stroke-linejoin': 'round' }), this.axes)
      }
      const txt = (x, y, s, anchor, extra) => {
        const t = el('text', Object.assign({ x, y, 'text-anchor': anchor || 'middle', 'dominant-baseline': 'central', 'font-size': o.fontSize, fill: o.labelColor, 'font-family': o.font, 'font-variant-numeric': 'tabular-nums' }, extra), this.labelsEl)
        t.textContent = s
        return t
      }
      const fmt = (v) => (Math.abs(v) < 1e-9 ? '0' : String(Number(v.toFixed(6))).replace('-', '−'))
      if (o.ticks) {
        for (const x of this._ticks(o.x[0], o.x[1], o.ticks)) {
          if (Math.abs(x - x0) < 1e-9) continue
          const [px] = this.toPx(x, 0)
          el('line', Object.assign({}, st, { x1: px, y1: oy - 7, x2: px, y2: oy + 7, 'stroke-width': o.axisWidth * 0.8 }), this.axes)
          if (o.labels) txt(px, oy + o.fontSize * 1.05, fmt(x))
        }
        for (const y of this._ticks(o.y[0], o.y[1], o.ticks)) {
          if (Math.abs(y - y0) < 1e-9) continue
          const [, py] = this.toPx(0, y)
          el('line', Object.assign({}, st, { x1: ox - 7, y1: py, x2: ox + 7, y2: py, 'stroke-width': o.axisWidth * 0.8 }), this.axes)
          if (o.labels) txt(ox - 14, py, fmt(y), 'end')
        }
        if (o.labels && o.origin && x0 === 0 && y0 === 0) txt(ox - 14, oy + o.fontSize * 1.05, '0', 'end')
      }
      if (o.xLabel) txt(this.b.x + this.b.w + ext + 8, oy - o.fontSize * 0.9, o.xLabel, 'end', { 'font-style': 'italic', 'font-size': o.fontSize * 1.2, fill: o.axisColor })
      if (o.yLabel) txt(ox + 16, this.b.y - ext + 4, o.yLabel, 'start', { 'font-style': 'italic', 'font-size': o.fontSize * 1.2, fill: o.axisColor })
    }
    _pathFor(fx, fy, t0, t1, n) {
      const pts = []
      let d = ''
      let pen = false
      const yr = (this.o.y[1] - this.o.y[0]) * 4
      let prev = null
      for (let i = 0; i <= n; i++) {
        const t = t0 + ((t1 - t0) * i) / n
        const x = fx(t)
        const y = fy(t)
        const ok = Number.isFinite(x) && Number.isFinite(y) && Math.abs(y) < 1e6
        // 断点（1/x 这种）：不连线
        if (!ok || (prev && Math.abs(y - prev[1]) > yr)) {
          pen = false
          prev = ok ? [x, y] : null
          if (!ok) continue
        }
        const yc = Math.max(this.o.y[0] - (this.o.y[1] - this.o.y[0]), Math.min(this.o.y[1] + (this.o.y[1] - this.o.y[0]), y))
        const [px, py] = this.toPx(x, yc)
        d += `${pen ? 'L' : 'M'}${px.toFixed(2)} ${py.toFixed(2)}`
        pen = true
        prev = [x, y]
        pts.push([x, y])
      }
      return d
    }
    /** 裁到坐标区域里（函数图像不出框） */
    _clip() {
      if (this.clipId) return this.clipId
      this.clipId = `mgplaneclip${++uid}`
      const defs = el('defs', {}, this.el)
      const cp = el('clipPath', { id: this.clipId }, defs)
      el('rect', { x: this.b.x - 4, y: this.b.y - 4, width: this.b.w + 8, height: this.b.h + 8 }, cp)
      return this.clipId
    }
    plot(fn, opts) {
      const o = Object.assign({ domain: this.o.x, samples: 400, color: '#4fc3f7', width: 5, dash: null, clip: true }, opts)
      const path = el('path', { fill: 'none', stroke: o.color, 'stroke-width': o.width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': o.dash }, this.layer)
      if (o.clip) path.setAttribute('clip-path', `url(#${this._clip()})`)
      let f = fn
      const self = this
      const obj = {
        el: path,
        fn: f,
        update(g) {
          if (g) f = obj.fn = g
          path.setAttribute('d', self._pathFor((x) => x, f, o.domain[0], o.domain[1], o.samples))
          return obj
        },
        /** 变成另一个函数（逐点插值） */
        morph(tl, g, mopts) {
          const m = Object.assign({ at: 0, duration: 1, ease: 'power2.inOut' }, mopts)
          const p = { k: 0 }
          let from = null
          tl.to(p, {
            k: 1,
            duration: m.duration,
            ease: m.ease,
            immediateRender: false,
            onStart: () => {
              from = f
            },
            onUpdate: () => {
              const a = from || f
              const k = p.k
              path.setAttribute('d', self._pathFor((x) => x, (x) => a(x) + (g(x) - a(x)) * k, o.domain[0], o.domain[1], o.samples))
            },
            onComplete: () => {
              f = obj.fn = g
            }
          }, m.at)
          return m.at + m.duration
        },
        get length() {
          return path.getTotalLength()
        }
      }
      obj.update()
      return obj
    }
    parametric(fx, fy, opts) {
      const o = Object.assign({ t: [0, Math.PI * 2], samples: 400, color: '#4fc3f7', width: 5 }, opts)
      const path = el('path', { fill: 'none', stroke: o.color, 'stroke-width': o.width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, this.layer)
      const self = this
      const obj = {
        el: path,
        update(gx, gy) {
          if (gx) fx = gx
          if (gy) fy = gy
          path.setAttribute('d', self._pathFor(fx, fy, o.t[0], o.t[1], o.samples))
          return obj
        }
      }
      return obj.update()
    }
    point(x, y, opts) {
      const o = Object.assign({ r: 9, color: '#ffd23a', stroke: '#111', label: null, dir: 'ne', size: this.o.fontSize * 1.1, labelColor: null }, opts)
      const g = el('g', { class: 'mg-plane-point' }, this.top)
      const dot = el('circle', { r: o.r, fill: o.color, stroke: o.stroke, 'stroke-width': 2 }, g)
      let label = null
      if (o.label) {
        const off = dirOffset(o.dir, o.r + o.size * 0.55)
        label = el('text', { x: off[0], y: off[1], 'text-anchor': off[2], 'dominant-baseline': 'central', 'font-size': o.size, 'font-weight': 700, fill: o.labelColor || o.color, 'font-family': this.o.font }, g)
        label.textContent = o.label
      }
      const self = this
      const obj = {
        el: g,
        dot,
        label,
        x,
        y,
        set(nx, ny) {
          obj.x = nx
          obj.y = ny
          const [px, py] = self.toPx(nx, ny)
          g.setAttribute('transform', `translate(${px.toFixed(2)} ${py.toFixed(2)})`)
          return obj
        },
        move(tl, nx, ny, mopts) {
          const m = Object.assign({ at: 0, duration: 1, ease: 'power2.inOut' }, mopts)
          let sx = null
          let sy = null
          const p = { k: 0 }
          tl.to(p, { k: 1, duration: m.duration, ease: m.ease, immediateRender: false, onStart: () => ((sx = obj.x), (sy = obj.y)), onUpdate: () => obj.set(sx + (nx - sx) * p.k, sy + (ny - sy) * p.k) }, m.at)
          return m.at + m.duration
        }
      }
      return obj.set(x, y)
    }
    segment(p1, p2, opts) {
      return this.line(p1, p2, Object.assign({ extend: false }, opts))
    }
    line(p1, p2, opts) {
      const o = Object.assign({ color: '#ff8a65', width: 4, extend: true, dash: null }, opts)
      const ln = el('line', { stroke: o.color, 'stroke-width': o.width, 'stroke-linecap': 'round', 'stroke-dasharray': o.dash }, this.layer)
      if (o.extend) ln.setAttribute('clip-path', `url(#${this._clip()})`)
      const self = this
      const obj = {
        el: ln,
        set(a, b) {
          let A = a
          let B = b
          if (o.extend) {
            const dx = b[0] - a[0]
            const dy = b[1] - a[1]
            const big = (self.o.x[1] - self.o.x[0] + self.o.y[1] - self.o.y[0]) * 2
            const L = Math.hypot(dx, dy) || 1
            A = [a[0] - (dx / L) * big, a[1] - (dy / L) * big]
            B = [b[0] + (dx / L) * big, b[1] + (dy / L) * big]
          }
          const [x1, y1] = self.toPx(A[0], A[1])
          const [x2, y2] = self.toPx(B[0], B[1])
          ln.setAttribute('x1', x1.toFixed(2))
          ln.setAttribute('y1', y1.toFixed(2))
          ln.setAttribute('x2', x2.toFixed(2))
          ln.setAttribute('y2', y2.toFixed(2))
          return obj
        }
      }
      return obj.set(p1, p2)
    }
    vector(from, to, opts) {
      const o = Object.assign({ color: '#ffd23a', width: 6, head: 22, transformable: false }, opts)
      const g = el('g', { class: 'mg-plane-vector' }, this.top)
      const ln = el('line', { stroke: o.color, 'stroke-width': o.width, 'stroke-linecap': 'round' }, g)
      const hd = el('path', { fill: o.color }, g)
      const self = this
      const obj = {
        el: g,
        from: from.slice(),
        to: to.slice(),
        set(a, b) {
          obj.from = a.slice()
          obj.to = b.slice()
          const [x1, y1] = self.toPx(a[0], a[1])
          const [x2, y2] = self.toPx(b[0], b[1])
          const L = Math.hypot(x2 - x1, y2 - y1) || 1
          const ux = (x2 - x1) / L
          const uy = (y2 - y1) / L
          const h = Math.min(o.head, L * 0.6)
          ln.setAttribute('x1', x1.toFixed(2))
          ln.setAttribute('y1', y1.toFixed(2))
          ln.setAttribute('x2', (x2 - ux * h * 0.8).toFixed(2))
          ln.setAttribute('y2', (y2 - uy * h * 0.8).toFixed(2))
          const bx = x2 - ux * h
          const by = y2 - uy * h
          hd.setAttribute('d', `M${x2.toFixed(2)} ${y2.toFixed(2)} L${(bx - uy * h * 0.5).toFixed(2)} ${(by + ux * h * 0.5).toFixed(2)} L${(bx + uy * h * 0.5).toFixed(2)} ${(by - ux * h * 0.5).toFixed(2)} Z`)
          return obj
        },
        to2(tl, b, mopts) {
          const m = Object.assign({ at: 0, duration: 1, ease: 'power2.inOut' }, mopts)
          let s = null
          const p = { k: 0 }
          tl.to(p, { k: 1, duration: m.duration, ease: m.ease, immediateRender: false, onStart: () => (s = obj.to.slice()), onUpdate: () => obj.set(obj.from, [s[0] + (b[0] - s[0]) * p.k, s[1] + (b[1] - s[1]) * p.k]) }, m.at)
          return m.at + m.duration
        }
      }
      if (o.transformable) {
        this._tvecs = this._tvecs || []
        this._tvecs.push(obj)
      }
      return obj.set(from, to)
    }
    area(fn, a, b, opts) {
      const o = Object.assign({ color: '#4fc3f7', opacity: 0.3, base: 0, samples: 200 }, opts)
      const path = el('path', { fill: o.color, 'fill-opacity': o.opacity, stroke: 'none' }, this.layer)
      path.setAttribute('clip-path', `url(#${this._clip()})`)
      const self = this
      const lower = typeof o.base === 'function' ? o.base : () => o.base
      const obj = {
        el: path,
        update(f2, a2, b2) {
          if (f2) fn = f2
          if (a2 !== undefined) a = a2
          if (b2 !== undefined) b = b2
          let d = ''
          for (let i = 0; i <= o.samples; i++) {
            const x = a + ((b - a) * i) / o.samples
            const [px, py] = self.toPx(x, fn(x))
            d += `${i ? 'L' : 'M'}${px.toFixed(2)} ${py.toFixed(2)}`
          }
          for (let i = o.samples; i >= 0; i--) {
            const x = a + ((b - a) * i) / o.samples
            const [px, py] = self.toPx(x, lower(x))
            d += `L${px.toFixed(2)} ${py.toFixed(2)}`
          }
          path.setAttribute('d', d + 'Z')
          return obj
        },
        /** 从左往右扫出来 */
        reveal(tl, ropts) {
          const r = Object.assign({ at: 0, duration: 1, ease: 'power2.inOut' }, ropts)
          const id = `mgarea${++uid}`
          const defs = el('defs', {}, self.el)
          const cp = el('clipPath', { id }, defs)
          const [x1] = self.toPx(Math.min(a, b), 0)
          const [x2] = self.toPx(Math.max(a, b), 0)
          const rect = el('rect', { x: x1 - 2, y: self.b.y - 10, width: 0, height: self.b.h + 20 }, cp)
          const wrap = el('g', { 'clip-path': `url(#${id})` })
          path.parentNode.insertBefore(wrap, path)
          wrap.appendChild(path)
          tl.to(rect, { attr: { width: x2 - x1 + 4 }, duration: r.duration, ease: r.ease, immediateRender: false }, r.at)
          return r.at + r.duration
        }
      }
      return obj.update()
    }
    riemann(fn, a, b, n, opts) {
      const o = Object.assign({ color: '#4fc3f7', opacity: 0.45, stroke: '#0b1220', mode: 'left' }, opts)
      const g = el('g', { class: 'mg-riemann' }, this.layer)
      const w = (b - a) / n
      const rects = []
      for (let i = 0; i < n; i++) {
        const x = a + i * w
        const sx = o.mode === 'right' ? x + w : o.mode === 'mid' ? x + w / 2 : x
        const y = fn(sx)
        const [px1, py1] = this.toPx(x, Math.max(0, y))
        const [px2, py2] = this.toPx(x + w, Math.min(0, y))
        rects.push(el('rect', { x: px1, y: py1, width: px2 - px1, height: py2 - py1, fill: o.color, 'fill-opacity': o.opacity, stroke: o.stroke, 'stroke-width': 1.5 }, g))
      }
      const [, base] = this.toPx(0, 0)
      return {
        el: g,
        rects,
        grow(tl, gopts) {
          const q = Object.assign({ at: 0, duration: 0.5, stagger: 0.04, ease: 'power2.out' }, gopts)
          rects.forEach((r, i) => tl.from(r, { attr: { y: base, height: 0 }, duration: q.duration, ease: q.ease, immediateRender: true }, q.at + i * q.stagger))
          return q.at + q.duration + q.stagger * (rects.length - 1)
        }
      }
    }
    tangent(fn, x0, opts) {
      const o = Object.assign({ length: 3, color: '#ff8a65', width: 4, h: 1e-4, dot: true }, opts)
      const g = el('g', { class: 'mg-tangent' }, this.layer)
      const ln = el('line', { stroke: o.color, 'stroke-width': o.width, 'stroke-linecap': 'round' }, g)
      const dot = o.dot ? el('circle', { r: 8, fill: o.color, stroke: '#111', 'stroke-width': 2 }, g) : null
      const self = this
      const obj = {
        el: g,
        x: x0,
        slope: 0,
        set(x) {
          obj.x = x
          const y = fn(x)
          const k = (fn(x + o.h) - fn(x - o.h)) / (2 * o.h)
          obj.slope = k
          const dx = o.length / 2 / Math.sqrt(1 + k * k)
          const [x1, y1] = self.toPx(x - dx, y - k * dx)
          const [x2, y2] = self.toPx(x + dx, y + k * dx)
          ln.setAttribute('x1', x1.toFixed(2))
          ln.setAttribute('y1', y1.toFixed(2))
          ln.setAttribute('x2', x2.toFixed(2))
          ln.setAttribute('y2', y2.toFixed(2))
          if (dot) {
            const [px, py] = self.toPx(x, y)
            dot.setAttribute('cx', px.toFixed(2))
            dot.setAttribute('cy', py.toFixed(2))
          }
          return obj
        }
      }
      return obj.set(x0)
    }
    /** 从点到两条坐标轴的虚线 */
    dropLines(x, y, opts) {
      const o = Object.assign({ color: 'rgba(255,255,255,.55)', width: 2.5, dash: '8 8' }, opts)
      const g = el('g', { class: 'mg-drop' }, this.layer)
      const lx = el('line', { stroke: o.color, 'stroke-width': o.width, 'stroke-dasharray': o.dash }, g)
      const ly = el('line', { stroke: o.color, 'stroke-width': o.width, 'stroke-dasharray': o.dash }, g)
      const self = this
      const obj = {
        el: g,
        set(nx, ny) {
          const [px, py] = self.toPx(nx, ny)
          const [ox, oy] = self.toPx(0, 0)
          lx.setAttribute('x1', px); lx.setAttribute('y1', py); lx.setAttribute('x2', px); lx.setAttribute('y2', oy)
          ly.setAttribute('x1', px); ly.setAttribute('y1', py); ly.setAttribute('x2', ox); ly.setAttribute('y2', py)
          return obj
        }
      }
      return obj.set(x, y)
    }
    label(x, y, text, opts) {
      const o = Object.assign({ size: this.o.fontSize * 1.2, color: '#ffffff', anchor: 'middle', dx: 0, dy: 0, weight: 700, italic: false }, opts)
      const [px, py] = this.toPx(x, y)
      const t = el('text', { x: px + o.dx, y: py + o.dy, 'text-anchor': o.anchor, 'dominant-baseline': 'central', 'font-size': o.size, 'font-weight': o.weight, 'font-style': o.italic ? 'italic' : null, fill: o.color, 'font-family': this.o.font }, this.top)
      t.textContent = text
      return t
    }
    async tex(x, y, latex, opts) {
      const [px, py] = this.toPx(x, y)
      const o = Object.assign({ size: this.o.fontSize * 1.5, color: '#ffffff', align: 'center', dx: 0, dy: 0 }, opts)
      return tex(this.top, latex, Object.assign({}, o, { x: px + o.dx, y: py + o.dy }))
    }
    /** 可以做线性变换的网格（每条线是直线，变换后还是直线：只变两个端点） */
    linearGrid(opts) {
      const o = Object.assign({ step: 1, extent: 10, color: '#3d7bd9', width: 2, opacity: 0.8, axes: true }, opts)
      const g = el('g', { class: 'mg-linear-grid', 'clip-path': `url(#${this._clip()})` })
      this.el.insertBefore(g, this.layer)
      const lines = []
      for (let i = -o.extent; i <= o.extent; i += o.step) {
        const main = Math.abs(i) < 1e-9 && o.axes
        const st = { stroke: main ? '#e8e8e8' : o.color, 'stroke-width': main ? o.width * 1.6 : o.width, 'stroke-opacity': main ? 1 : o.opacity }
        lines.push({ a: [i, -o.extent], b: [i, o.extent], el: el('line', st, g) })
        lines.push({ a: [-o.extent, i], b: [o.extent, i], el: el('line', st, g) })
      }
      const self = this
      let cur = [[1, 0], [0, 1]]
      const apply = (m) => {
        const T = (p) => [m[0][0] * p[0] + m[0][1] * p[1], m[1][0] * p[0] + m[1][1] * p[1]]
        for (const l of lines) {
          const A = self.toPx(...T(l.a))
          const B = self.toPx(...T(l.b))
          l.el.setAttribute('x1', A[0].toFixed(2)); l.el.setAttribute('y1', A[1].toFixed(2))
          l.el.setAttribute('x2', B[0].toFixed(2)); l.el.setAttribute('y2', B[1].toFixed(2))
        }
        for (const v of self._tvecs || []) {
          if (!v.__base) v.__base = [v.from.slice(), v.to.slice()]
          v.set(T(v.__base[0]), T(v.__base[1]))
        }
      }
      apply(cur)
      return {
        el: g,
        /** 从当前矩阵补间到 m（2×2，[[a, b], [c, d]]：第一列是 î 落到哪，第二列是 ĵ 落到哪） */
        apply(tl, m, aopts) {
          const q = Object.assign({ at: 0, duration: 1.6, ease: 'power2.inOut' }, aopts)
          const p = { k: 0 }
          let from = null
          tl.to(p, {
            k: 1,
            duration: q.duration,
            ease: q.ease,
            immediateRender: false,
            onStart: () => (from = cur.map((r) => r.slice())),
            onUpdate: () => {
              const f = from || cur
              const L = (i, j) => f[i][j] + (m[i][j] - f[i][j]) * p.k
              const now = [[L(0, 0), L(0, 1)], [L(1, 0), L(1, 1)]]
              apply(now)
              if (p.k >= 1) cur = m.map((r) => r.slice())
            }
          }, q.at)
          return q.at + q.duration
        }
      }
    }
  }
  function dirOffset(dir, d) {
    const m = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0], ne: [0.75, -0.75], nw: [-0.75, -0.75], se: [0.75, 0.75], sw: [-0.75, 0.75] }[dir] || [0.75, -0.75]
    return [m[0] * d, m[1] * d, m[0] > 0.1 ? 'start' : m[0] < -0.1 ? 'end' : 'middle']
  }

  // ── 数轴 ───────────────────────────────────────────────────────────
  function numberLine(target, opts) {
    const o = Object.assign({ min: -5, max: 5, step: 1, x: 260, y: 540, width: 1400, color: '#e8e8e8', labelColor: '#c9ced6', fontSize: 30, labels: true, arrows: true, font: '"Bahnschrift","Segoe UI",sans-serif', width2: 3 }, opts)
    const svg = $(target)
    const g = el('g', { class: 'mg-numberline' }, svg)
    const toPx = (v) => o.x + ((v - o.min) / (o.max - o.min)) * o.width
    const st = { stroke: o.color, 'stroke-width': o.width2, 'stroke-linecap': 'round', fill: 'none' }
    const axis = el('line', Object.assign({ x1: o.x - 20, y1: o.y, x2: o.x + o.width + (o.arrows ? 30 : 20), y2: o.y }, st), g)
    if (o.arrows) el('path', Object.assign({}, st, { d: `M${o.x + o.width + 16} ${o.y - 9} L${o.x + o.width + 30} ${o.y} L${o.x + o.width + 16} ${o.y + 9}` }), g)
    const ticks = el('g', {}, g)
    const labels = el('g', {}, g)
    for (let v = Math.ceil(o.min / o.step) * o.step; v <= o.max + 1e-9; v += o.step) {
      const px = toPx(v)
      el('line', Object.assign({}, st, { x1: px, y1: o.y - 10, x2: px, y2: o.y + 10 }), ticks)
      if (o.labels) {
        const t = el('text', { x: px, y: o.y + o.fontSize * 1.3, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': o.fontSize, fill: o.labelColor, 'font-family': o.font }, labels)
        t.textContent = String(Number(v.toFixed(6))).replace('-', '−')
      }
    }
    const top = el('g', {}, g)
    return {
      el: g,
      axis,
      ticks,
      labels,
      toPx,
      point(v, popts) {
        const p = Object.assign({ color: '#ffd23a', r: 11, label: null }, popts)
        const pg = el('g', { transform: `translate(${toPx(v)} ${o.y})` }, top)
        el('circle', { r: p.r, fill: p.color, stroke: '#111', 'stroke-width': 2 }, pg)
        if (p.label) {
          const t = el('text', { y: -p.r - o.fontSize * 0.7, 'text-anchor': 'middle', 'font-size': o.fontSize, 'font-weight': 700, fill: p.color, 'font-family': o.font }, pg)
          t.textContent = p.label
        }
        return pg
      },
      /** 从 a 跳到 b 的弧线箭头（加减法演示） */
      jump(tl, a, b, jopts) {
        const q = Object.assign({ at: 0, duration: 0.7, color: '#ffd23a', height: null, label: null, width: 4 }, jopts)
        const x1 = toPx(a)
        const x2 = toPx(b)
        const h = q.height ?? Math.min(160, Math.abs(x2 - x1) * 0.45 + 30)
        const up = o.y - h
        const d = `M${x1} ${o.y - 14} Q${(x1 + x2) / 2} ${up - h * 0.3} ${x2} ${o.y - 14}`
        const path = el('path', { d, fill: 'none', stroke: q.color, 'stroke-width': q.width, 'stroke-linecap': 'round' }, top)
        const dirx = x2 >= x1 ? 1 : -1
        const head = el('path', { d: `M${x2 - dirx * 14} ${o.y - 30} L${x2} ${o.y - 14} L${x2 + dirx * 4} ${o.y - 34}`, fill: 'none', stroke: q.color, 'stroke-width': q.width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0 }, top)
        let lab = null
        if (q.label) {
          lab = el('text', { x: (x1 + x2) / 2, y: up - h * 0.2 - 18, 'text-anchor': 'middle', 'font-size': o.fontSize * 1.1, 'font-weight': 800, fill: q.color, 'font-family': o.font, opacity: 0 }, top)
          lab.textContent = q.label
        }
        const L = path.getTotalLength()
        path.style.strokeDasharray = `${L} ${L + 1}`
        path.style.strokeDashoffset = String(L)
        path.style.visibility = 'hidden'
        tl.set(path, { visibility: 'visible' }, q.at)
        tl.to(path, { strokeDashoffset: 0, duration: q.duration, ease: 'power2.inOut', immediateRender: false }, q.at)
        tl.to(head, { opacity: 1, duration: 0.15, immediateRender: false }, q.at + q.duration - 0.1)
        if (lab) tl.to(lab, { opacity: 1, duration: 0.3, immediateRender: false }, q.at + q.duration * 0.4)
        return q.at + q.duration
      },
      /** 区间高亮 */
      range(tl, a, b, ropts) {
        const q = Object.assign({ at: 0, duration: 0.6, color: '#4fc3f7', width: 10, open: [false, false] }, ropts)
        const x1 = toPx(a)
        const x2 = toPx(b)
        const ln = el('line', { x1, y1: o.y, x2: x1, y2: o.y, stroke: q.color, 'stroke-width': q.width, 'stroke-linecap': 'round', opacity: 0.9 }, top)
        const ends = [x1, x2].map((x, i) => el('circle', { cx: x, cy: o.y, r: 12, fill: q.open[i] ? '#111' : q.color, stroke: q.color, 'stroke-width': 4, opacity: 0 }, top))
        tl.to(ln, { attr: { x2 }, duration: q.duration, ease: 'power2.inOut', immediateRender: false }, q.at)
        tl.to(ends, { opacity: 1, duration: 0.2, stagger: q.duration - 0.2, immediateRender: false }, q.at)
        return q.at + q.duration
      }
    }
  }

  // ── 几何作图（像素坐标） ─────────────────────────────────────────────
  function geometry(target, opts) {
    const o = Object.assign({ color: '#f4f1ea', width: 4, fontSize: 40, labelColor: null, font: '"Times New Roman","Noto Serif SC",serif', italic: true, fill: 'none' }, opts)
    const svg = $(target)
    const root = el('g', { class: 'mg-geometry' }, svg)
    const layer = el('g', {}, root)
    const marks = el('g', {}, root)
    const labels = el('g', {}, root)
    const st = (x) => Object.assign({ stroke: o.color, 'stroke-width': o.width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }, x)
    const api = {
      el: root,
      segment: (A, B, a) => el('line', st(Object.assign({ x1: A[0], y1: A[1], x2: B[0], y2: B[1] }, a)), layer),
      dashed: (A, B, a) => el('line', st(Object.assign({ x1: A[0], y1: A[1], x2: B[0], y2: B[1], 'stroke-dasharray': '10 10' }, a)), layer),
      polygon: (pts, a) => el('path', st(Object.assign({ d: 'M' + pts.map((p) => `${p[0]} ${p[1]}`).join(' L') + ' Z', fill: o.fill }, a)), layer),
      circle: (C, r, a) => el('circle', st(Object.assign({ cx: C[0], cy: C[1], r }, a)), layer),
      /** 圆弧：圆心、半径、起止角（度，屏幕坐标 0 = 向右，顺时针为正） */
      arc: (C, r, a0, a1, a) => {
        const p0 = [C[0] + r * Math.cos((a0 * Math.PI) / 180), C[1] + r * Math.sin((a0 * Math.PI) / 180)]
        const p1 = [C[0] + r * Math.cos((a1 * Math.PI) / 180), C[1] + r * Math.sin((a1 * Math.PI) / 180)]
        const large = Math.abs(a1 - a0) > 180 ? 1 : 0
        const sweep = a1 > a0 ? 1 : 0
        return el('path', st(Object.assign({ d: `M${p0[0]} ${p0[1]} A${r} ${r} 0 ${large} ${sweep} ${p1[0]} ${p1[1]}` }, a)), layer)
      },
      point(P, name, a) {
        const q = Object.assign({ dir: 'ne', r: 6, color: o.color, dist: 26 }, a)
        const g = el('g', {}, labels)
        el('circle', { cx: P[0], cy: P[1], r: q.r, fill: q.color }, g)
        if (name) {
          const off = dirOffset(q.dir, q.dist)
          const t = el('text', { x: P[0] + off[0], y: P[1] + off[1], 'text-anchor': off[2], 'dominant-baseline': 'central', 'font-size': o.fontSize, 'font-style': o.italic ? 'italic' : null, fill: o.labelColor || o.color, 'font-family': o.font }, g)
          t.textContent = name
        }
        return g
      },
      label(P, text, a) {
        const q = Object.assign({ dir: 'n', dist: 0, size: o.fontSize, color: o.labelColor || o.color, italic: o.italic }, a)
        const off = dirOffset(q.dir, q.dist)
        const t = el('text', { x: P[0] + off[0], y: P[1] + off[1], 'text-anchor': q.dist ? off[2] : 'middle', 'dominant-baseline': 'central', 'font-size': q.size, 'font-style': q.italic ? 'italic' : null, fill: q.color, 'font-family': o.font }, labels)
        t.textContent = text
        return t
      },
      /** 角 ABC 的弧（顶点 B，取小于 180° 的那个角） */
      angle(A, B, C, a) {
        const q = Object.assign({ r: 46, color: '#ffd23a', label: null, fill: null, width: o.width * 0.8, labelDist: null }, a)
        let a0 = Math.atan2(A[1] - B[1], A[0] - B[0])
        let a1 = Math.atan2(C[1] - B[1], C[0] - B[0])
        let d = a1 - a0
        while (d > Math.PI) d -= Math.PI * 2
        while (d < -Math.PI) d += Math.PI * 2
        a1 = a0 + d
        const p0 = [B[0] + q.r * Math.cos(a0), B[1] + q.r * Math.sin(a0)]
        const p1 = [B[0] + q.r * Math.cos(a1), B[1] + q.r * Math.sin(a1)]
        const sweep = d > 0 ? 1 : 0
        const g = el('g', {}, marks)
        if (q.fill) el('path', { d: `M${B[0]} ${B[1]} L${p0[0]} ${p0[1]} A${q.r} ${q.r} 0 0 ${sweep} ${p1[0]} ${p1[1]} Z`, fill: q.fill, stroke: 'none' }, g)
        el('path', st({ d: `M${p0[0]} ${p0[1]} A${q.r} ${q.r} 0 0 ${sweep} ${p1[0]} ${p1[1]}`, stroke: q.color, 'stroke-width': q.width }), g)
        if (q.label) {
          const mid = a0 + d / 2
          const ld = q.labelDist ?? q.r + o.fontSize * 0.6
          const t = el('text', { x: B[0] + ld * Math.cos(mid), y: B[1] + ld * Math.sin(mid), 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': o.fontSize * 0.85, 'font-style': o.italic ? 'italic' : null, fill: q.color, 'font-family': o.font }, g)
          t.textContent = q.label
        }
        return g
      },
      /** 直角记号（顶点 B） */
      right(A, B, C, a) {
        const q = Object.assign({ size: 26, color: o.color }, a)
        const u = pt.scale(pt.sub(A, B), 1 / (pt.dist(A, B) || 1))
        const v = pt.scale(pt.sub(C, B), 1 / (pt.dist(C, B) || 1))
        const p1 = pt.add(B, pt.scale(u, q.size))
        const p2 = pt.add(p1, pt.scale(v, q.size))
        const p3 = pt.add(B, pt.scale(v, q.size))
        return el('path', st({ d: `M${p1[0]} ${p1[1]} L${p2[0]} ${p2[1]} L${p3[0]} ${p3[1]}`, stroke: q.color, 'stroke-width': o.width * 0.75 }), marks)
      },
      /** 等长记号（线段中点上 n 道短杠） */
      ticks(A, B, n, a) {
        const q = Object.assign({ size: 14, gap: 8, color: o.color }, a)
        const m = pt.mid(A, B)
        const L = pt.dist(A, B) || 1
        const u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L]
        const nrm = [-u[1], u[0]]
        const g = el('g', {}, marks)
        for (let i = 0; i < (n || 1); i++) {
          const c = pt.add(m, pt.scale(u, (i - ((n || 1) - 1) / 2) * q.gap))
          el('line', st({ x1: c[0] - nrm[0] * q.size, y1: c[1] - nrm[1] * q.size, x2: c[0] + nrm[0] * q.size, y2: c[1] + nrm[1] * q.size, stroke: q.color, 'stroke-width': o.width * 0.7 }), g)
        }
        return g
      }
    }
    return api
  }

  K.math = {
    ready: mathjax,
    tex,
    transform,
    katex: katexRender,
    plane: (target, opts) => new Plane(target, opts),
    numberLine,
    geometry,
    drawIn,
    track,
    pt,
    Formula,
    Plane
  }
})()
