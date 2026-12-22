/**
 * MGKit.diagram —— 图解：流程图（自动布局）、思维导图 / 树（家谱、组织架构）、时间轴（历史事件）、关系图（人物关系）。依赖 GSAP。
 *
 *   <script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>
 *   <script src="kb-mg://lib/dagre/dist/dagre.min.js"></script>      （flow 要）
 *   <script src="kb-mg://lib/d3/dist/d3.min.js"></script>              （tree / network 要）
 *   <script src="kb-mg://lib/rough/bundled/rough.js"></script>         （rough: true 手绘风，可选）
 *   <script src="kb-mg://lib/mg/kit/diagram.js"></script>
 *
 * 通用选项：box: [x, y, w, h] 放在哪（自动缩放装进去）、theme: 'dark' | 'light' | 'paper'、fontSize、font、rough
 * 流程图：
 *   const fl = Dg.flow('#svg', { nodes: [{ id: 'a', label: '开始', shape: 'pill' }, …], edges: [{ from: 'a', to: 'b', label: '是' }], direction: 'TB' | 'LR' })
 *     shape：rect（默认）/ pill / diamond 判断 / circle / parallelogram 输入输出 / hexagon / cylinder 数据库 / note；节点可单独给 color（强调色）
 *   fl.reveal(tl, { at, step })  按连接顺序：节点弹出、连线画出；fl.node(id) / fl.edge(from, to) → <g>
 *   fl.highlight(tl, ['a', 'b'], { at, color }) 点亮一条路径；fl.pulse(tl, 'a', 'b', { at, duration }) 连线上跑一个光点
 * 思维导图 / 树：
 *   const mm = Dg.tree('#svg', { label: '中心', children: [{ label: '分支', children: [...] }] }, { layout: 'mind' | 'right' | 'down' })
 *   mm.reveal(tl, { at, step })  一层层长出来；mm.nodes（每个 { el, data, depth }）
 * 时间轴：
 *   const tv = Dg.timeline('#svg', [{ year: -221, label: '秦统一六国', note: '…' }, …], { orientation: 'h' | 'v', spacing: 'time' | 'even' })
 *   tv.reveal(tl, { at, duration })  轴画出去、事件依次弹出；tv.focus(tl, i, { at })
 *   tv.playhead(tl, { from, to, at, duration, label: 'corner' | 'follow' }) 年份指针 + 年份计数（默认大字放在区域右上角，不压卡片）
 *   Dg.year(-221) → '公元前221年'
 * 关系图：
 *   const net = Dg.network('#svg', { nodes: [{ id, label, group, size, image }], links: [{ source, target, label }] })
 *   net.reveal(tl, { at, step })；net.focus(tl, id, { at, duration }) 突出一个人和他的关系
 */
; (function () {
  'use strict'
  const K = (window.MGKit = window.MGKit || {})
  const NS = 'http://www.w3.org/2000/svg'
  const G = () => {
    if (!window.gsap) throw new Error('MGKit.diagram 要先引入 GSAP')
    return window.gsap
  }
  const el = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag)
    for (const k in attrs || {}) if (attrs[k] !== undefined && attrs[k] !== null && attrs[k] !== false) n.setAttribute(k, attrs[k])
    if (parent) parent.appendChild(n)
    return n
  }
  const $ = (x) => (typeof x === 'string' ? document.querySelector(x) : x)
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
  const f2 = (v) => Number(v).toFixed(2)
  let uid = 0

  const THEMES = {
    dark: { node: '#1b2230', stroke: '#51627f', text: '#f2f4f8', edge: '#8a9bb8', accent: '#4fc3f7', label: '#c9d1dd', labelBg: '#0e1117', palette: ['#4fc3f7', '#ffd23a', '#ff7a59', '#7bd88f', '#c792ea', '#ff5c8a', '#56d4c9', '#f5a623'] },
    light: { node: '#ffffff', stroke: '#2b2f38', text: '#1d2027', edge: '#5b6475', accent: '#2b59c3', label: '#4a5160', labelBg: '#f4f6fa', palette: ['#2b59c3', '#e2583e', '#f2a93b', '#3aa675', '#8e5cc7', '#d6457a', '#1f9eaa', '#c77d1e'] },
    paper: { node: '#fffdf7', stroke: '#1d1a17', text: '#1d1a17', edge: '#1d1a17', accent: '#e2583e', label: '#3a332c', labelBg: '#f3eee3', palette: ['#e2583e', '#2b59c3', '#f2a93b', '#3aa675', '#8e5cc7', '#d6457a', '#1f9eaa', '#7a4b2a'] }
  }
  const FONT = '"Noto Sans SC","Microsoft YaHei",sans-serif'
  const ctx = document.createElement('canvas').getContext('2d')
  function measure(text, size, weight, font) {
    ctx.font = `${weight || 700} ${size}px ${font || FONT}`
    return ctx.measureText(text).width
  }
  /** 按宽度折行（中文逐字、英文按词） */
  function wrap(text, maxW, size, weight, font) {
    const out = []
    for (const para of String(text).split('\n')) {
      let cur = ''
      const tokens = para.match(/[A-Za-z0-9_.,'’\-]+|\s+|./gu) || []
      for (const tk of tokens) {
        const next = cur + tk
        if (cur && measure(next.trimEnd(), size, weight, font) > maxW) {
          out.push(cur.trimEnd())
          cur = tk.trimStart()
        } else cur = next
      }
      out.push(cur.trimEnd())
    }
    return out
  }
  function textBlock(parent, lines, o) {
    const lh = o.size * (o.lh || 1.3)
    const t = el('text', { 'text-anchor': o.anchor || 'middle', 'font-size': o.size, 'font-weight': o.weight || 700, 'font-family': o.font || FONT, fill: o.color }, parent)
    lines.forEach((ln, i) => {
      const s = el('tspan', { x: o.x || 0, y: (o.y || 0) + (i - (lines.length - 1) / 2) * lh, 'dominant-baseline': 'central' }, t)
      s.textContent = ln
    })
    return t
  }
  function boxOf(o) {
    const W = (window.MG && MG.config.width) || 1920
    const H = (window.MG && MG.config.height) || 1080
    if (Array.isArray(o.box)) return { x: o.box[0], y: o.box[1], w: o.box[2], h: o.box[3] }
    if (o.box) return { x: o.box.x ?? o.box.left, y: o.box.y ?? o.box.top, w: o.box.w ?? o.box.width, h: o.box.h ?? o.box.height }
    return { x: W * 0.06, y: H * 0.1, w: W * 0.88, h: H * 0.82 }
  }
  /** 布局坐标 → 装进 box（居中，最多放大 maxScale 倍） */
  function fitGroup(g, bounds, box, maxScale) {
    const s = Math.min(box.w / Math.max(1, bounds.w), box.h / Math.max(1, bounds.h), maxScale || 1.6)
    const tx = box.x + (box.w - bounds.w * s) / 2 - bounds.x * s
    const ty = box.y + (box.h - bounds.h * s) / 2 - bounds.y * s
    g.setAttribute('transform', `translate(${f2(tx)} ${f2(ty)}) scale(${s.toFixed(4)})`)
    return s
  }
  /** d3.curveBasis 同款的 B 样条（连线平滑） */
  function basis(pts) {
    if (pts.length < 3) return 'M' + pts.map((p) => `${f2(p.x)} ${f2(p.y)}`).join(' L')
    let d = `M${f2(pts[0].x)} ${f2(pts[0].y)}`
    let x0 = pts[0].x
    let y0 = pts[0].y
    let x1 = pts[1].x
    let y1 = pts[1].y
    d += ` L${f2((5 * x0 + x1) / 6)} ${f2((5 * y0 + y1) / 6)}`
    for (let i = 2; i < pts.length; i++) {
      const x = pts[i].x
      const y = pts[i].y
      d += ` C${f2((2 * x0 + x1) / 3)} ${f2((2 * y0 + y1) / 3)} ${f2((x0 + 2 * x1) / 3)} ${f2((y0 + 2 * y1) / 3)} ${f2((x0 + 4 * x1 + x) / 6)} ${f2((y0 + 4 * y1 + y) / 6)}`
      x0 = x1
      y0 = y1
      x1 = x
      y1 = y
    }
    d += ` C${f2((2 * x0 + x1) / 3)} ${f2((2 * y0 + y1) / 3)} ${f2((x0 + 2 * x1) / 3)} ${f2((y0 + 2 * y1) / 3)} ${f2(x1)} ${f2(y1)}`
    return d
  }
  function roughen(parent, d, opts, seed) {
    if (!window.rough) return null
    const rc = window.rough.svg(parent.ownerSVGElement || parent)
    return rc.path(d, Object.assign({ roughness: 1.1, bowing: 0.8, seed, disableMultiStroke: false }, opts))
  }

  // 节点形状（中心在 0,0）
  function shapePath(shape, w, h) {
    const x = -w / 2
    const y = -h / 2
    const r = Math.min(14, h / 3)
    switch (shape) {
      case 'pill':
        return `M${x + h / 2} ${y} H${x + w - h / 2} A${h / 2} ${h / 2} 0 0 1 ${x + w - h / 2} ${y + h} H${x + h / 2} A${h / 2} ${h / 2} 0 0 1 ${x + h / 2} ${y} Z`
      case 'diamond':
        return `M0 ${y} L${x + w} 0 L0 ${y + h} L${x} 0 Z`
      case 'circle': {
        const R = Math.max(w, h) / 2
        return `M${-R} 0 A${R} ${R} 0 1 0 ${R} 0 A${R} ${R} 0 1 0 ${-R} 0 Z`
      }
      case 'parallelogram': {
        const k = h * 0.35
        return `M${x + k} ${y} H${x + w} L${x + w - k} ${y + h} H${x} Z`
      }
      case 'hexagon': {
        const k = h * 0.4
        return `M${x + k} ${y} H${x + w - k} L${x + w} 0 L${x + w - k} ${y + h} H${x + k} L${x} 0 Z`
      }
      case 'cylinder': {
        const e = h * 0.14
        return `M${x} ${y + e} A${w / 2} ${e} 0 0 1 ${x + w} ${y + e} V${y + h - e} A${w / 2} ${e} 0 0 1 ${x} ${y + h - e} Z M${x} ${y + e} A${w / 2} ${e} 0 0 0 ${x + w} ${y + e}`
      }
      case 'note': {
        const k = Math.min(18, h * 0.3)
        return `M${x} ${y} H${x + w - k} L${x + w} ${y + k} V${y + h} H${x} Z M${x + w - k} ${y} V${y + k} H${x + w}`
      }
      default:
        return `M${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${y + r} Q${x} ${y} ${x + r} ${y} Z`
    }
  }

  // ── 共用的出场动画 ─────────────────────────────────────────────────
  function hideNode(g) {
    g.style.opacity = '0'
    g.__shown = false
  }
  function popIn(tl, g, at, dur) {
    const proxy = { k: 0 }
    const ease = G().parseEase('back.out(1.7)')
    tl.to(proxy, {
      k: 1,
      duration: dur,
      ease: 'none',
      immediateRender: false,
      onUpdate: () => {
        const e = ease(proxy.k)
        g.style.opacity = String(clamp01(proxy.k * 2.2))
        g.setAttribute('transform', `${g.__base} scale(${Math.max(0.01, e).toFixed(3)})`)
      }
    }, at)
  }
  function hideLine(path) {
    const L = path.getTotalLength()
    path.__L = L
    path.style.strokeDasharray = `${L} ${L + 1}`
    path.style.strokeDashoffset = String(L)
    path.style.visibility = 'hidden'
    return L
  }
  function drawLine(tl, path, at, dur, after) {
    const proxy = { k: 0 }
    const ease = G().parseEase('power2.inOut')
    tl.to(proxy, {
      k: 1,
      duration: dur,
      ease: 'none',
      immediateRender: false,
      onUpdate: () => {
        const e = ease(proxy.k)
        path.style.visibility = proxy.k > 0 ? '' : 'hidden'
        path.style.strokeDashoffset = String(path.__L * (1 - e))
        if (proxy.k >= 1) path.style.strokeDasharray = ''
        if (after) after(proxy.k)
      }
    }, at)
  }

  // ── 流程图 ─────────────────────────────────────────────────────────
  function flow(target, opts) {
    const o = Object.assign({ nodes: [], edges: [], direction: 'TB', theme: 'dark', fontSize: 34, maxWidth: 320, nodeSep: 60, rankSep: 80, rough: false, font: FONT, lineWidth: 3.5, maxScale: 1.5 }, opts)
    if (!window.dagre || !window.dagre.layout) throw new Error('流程图要先引入 dagre：<script src="kb-mg://lib/dagre/dist/dagre.min.js"></script>')
    const th = Object.assign({}, THEMES[o.theme] || THEMES.dark, o.colors)
    const svg = $(target)
    const box = boxOf(o)
    const g = new window.dagre.graphlib.Graph({ multigraph: true })
    g.setGraph({ rankdir: o.direction, nodesep: o.nodeSep, ranksep: o.rankSep, edgesep: 20, marginx: 10, marginy: 10 })
    g.setDefaultEdgeLabel(() => ({}))
    const info = new Map()
    for (const n of o.nodes) {
      const lines = wrap(n.label ?? n.id, o.maxWidth, o.fontSize, 700, o.font)
      const tw = Math.max(...lines.map((l) => measure(l, o.fontSize, 700, o.font)))
      let w = tw + o.fontSize * 1.6
      let h = lines.length * o.fontSize * 1.3 + o.fontSize * 1.1
      const shape = n.shape || 'rect'
      if (shape === 'diamond') {
        w = w * 1.45 + 20
        h = h * 1.5
      }
      if (shape === 'circle') w = h = Math.max(w, h)
      if (shape === 'parallelogram' || shape === 'hexagon') w += h * 0.5
      info.set(String(n.id), { n, lines, w, h, shape })
      g.setNode(String(n.id), { width: w, height: h })
    }
    o.edges.forEach((e, i) => {
      const lab = e.label ? { width: measure(e.label, o.fontSize * 0.72, 700, o.font) + 24, height: o.fontSize * 1.2, labelpos: 'c' } : {}
      g.setEdge(String(e.from), String(e.to), lab, 'e' + i)
    })
    window.dagre.layout(g)
    const gw = g.graph().width
    const gh = g.graph().height
    const root = el('g', { class: 'mg-flow' }, svg)
    fitGroup(root, { x: 0, y: 0, w: gw, h: gh }, box, o.maxScale)
    const edgeLayer = el('g', {}, root)
    const nodeLayer = el('g', {}, root)
    const edges = []
    o.edges.forEach((e, i) => {
      const lay = g.edge({ v: String(e.from), w: String(e.to), name: 'e' + i })
      const pts = lay.points
      const eg = el('g', { class: 'mg-flow-edge' }, edgeLayer)
      const color = e.color || th.edge
      const d = basis(pts)
      const path = el('path', { d, fill: 'none', stroke: color, 'stroke-width': o.lineWidth, 'stroke-linecap': 'round', 'stroke-dasharray': e.dashed ? '10 10' : null }, eg)
      let rough = null
      if (o.rough) {
        rough = roughen(eg, d, { stroke: color, strokeWidth: o.lineWidth }, 11 + i)
        if (rough) {
          path.setAttribute('stroke', 'none')
          eg.appendChild(rough)
        }
      }
      // 箭头：沿最后一段的方向
      const a = pts[pts.length - 2]
      const b = pts[pts.length - 1]
      const ang = Math.atan2(b.y - a.y, b.x - a.x)
      const hl = o.lineWidth * 5
      const head = el('path', { d: `M${f2(b.x)} ${f2(b.y)} L${f2(b.x - Math.cos(ang - 0.42) * hl)} ${f2(b.y - Math.sin(ang - 0.42) * hl)} L${f2(b.x - Math.cos(ang + 0.42) * hl)} ${f2(b.y - Math.sin(ang + 0.42) * hl)} Z`, fill: color }, eg)
      let label = null
      if (e.label) {
        label = el('g', { transform: `translate(${f2(lay.x)} ${f2(lay.y)})` }, eg)
        const lw = measure(e.label, o.fontSize * 0.72, 700, o.font) + 24
        el('rect', { x: -lw / 2, y: -o.fontSize * 0.6, width: lw, height: o.fontSize * 1.2, rx: o.fontSize * 0.3, fill: th.labelBg, stroke: color, 'stroke-width': 1.5 }, label)
        textBlock(label, [e.label], { size: o.fontSize * 0.72, color: e.color || th.label, font: o.font })
      }
      edges.push({ e, el: eg, path: rough ? rough.querySelector('path') || path : path, head, label, from: String(e.from), to: String(e.to) })
    })
    const nodes = new Map()
    let ci = 0
    for (const [id, it] of info) {
      const lay = g.node(id)
      const accent = it.n.color || null
      const ng = el('g', { class: 'mg-flow-node' }, nodeLayer)
      ng.__base = `translate(${f2(lay.x)} ${f2(lay.y)})`
      ng.setAttribute('transform', ng.__base)
      const d = shapePath(it.shape, it.w, it.h)
      const fill = it.n.fill || (accent ? accent : th.node)
      const stroke = accent || th.stroke
      if (o.rough && window.rough) {
        const rc = window.rough.svg(svg)
        ng.appendChild(rc.path(d, { fill, fillStyle: 'solid', stroke, strokeWidth: o.lineWidth, roughness: 1, seed: 31 + ci }))
      } else {
        el('path', { d, fill, stroke, 'stroke-width': o.lineWidth, 'stroke-linejoin': 'round' }, ng)
      }
      textBlock(ng, it.lines, { size: o.fontSize, color: it.n.textColor || (accent && !it.n.fill ? '#0e1117' : th.text), font: o.font })
      nodes.set(id, { id, el: ng, lay, it })
      ci++
    }
    const api = {
      el: root,
      node: (id) => (nodes.get(String(id)) || {}).el || null,
      edge: (from, to) => (edges.find((x) => x.from === String(from) && x.to === String(to)) || {}).el || null,
      nodes,
      edges,
      /** 按连接顺序出现：源头先弹出，连线画过去，下一个节点接着弹出 */
      reveal(tl, ropts) {
        const r = Object.assign({ at: 0, step: 0.45, pop: 0.35, line: 0.35 }, ropts)
        for (const n of nodes.values()) hideNode(n.el)
        for (const e of edges) {
          hideLine(e.path)
          e.head.style.opacity = '0'
          if (e.label) e.label.style.opacity = '0'
        }
        const indeg = new Map([...nodes.keys()].map((k) => [k, 0]))
        for (const e of edges) indeg.set(e.to, (indeg.get(e.to) || 0) + 1)
        const time = new Map()
        const queue = []
        let t0 = r.at
        for (const id of nodes.keys()) {
          if (!indeg.get(id)) {
            time.set(id, t0)
            queue.push(id)
            t0 += r.step * 0.5
          }
        }
        if (!queue.length && nodes.size) {
          const first = nodes.keys().next().value
          time.set(first, r.at)
          queue.push(first)
        }
        const drawn = new Set()
        while (queue.length) {
          const u = queue.shift()
          const tu = time.get(u)
          for (const e of edges) {
            if (e.from !== u || drawn.has(e)) continue
            drawn.add(e)
            const start = tu + r.pop * 0.6
            if (!time.has(e.to)) {
              time.set(e.to, start + r.line)
              queue.push(e.to)
            }
            const end = time.get(e.to)
            const dur = Math.max(0.15, Math.min(r.line, end - start > 0 ? end - start : r.line))
            drawLine(tl, e.path, start, dur, (k) => {
              e.head.style.opacity = k >= 0.9 ? '1' : '0'
              if (e.label) e.label.style.opacity = String(clamp01((k - 0.4) * 2))
            })
          }
          // 没连上的节点（孤立）也要出来
          if (!queue.length) {
            for (const id of nodes.keys()) {
              if (!time.has(id)) {
                time.set(id, Math.max(...time.values()) + r.step)
                queue.push(id)
                break
              }
            }
          }
        }
        for (const [id, t] of time) popIn(tl, nodes.get(id).el, t, r.pop)
        for (const e of edges) {
          if (drawn.has(e)) continue
          drawLine(tl, e.path, (time.get(e.from) || r.at) + r.pop, r.line, (k) => (e.head.style.opacity = k >= 0.9 ? '1' : '0'))
        }
        return Math.max(...time.values()) + r.pop
      },
      highlight(tl, ids, hopts) {
        const h = Object.assign({ at: 0, color: th.accent, duration: 0.3 }, hopts)
        const set = new Set(ids.map(String))
        for (const n of nodes.values()) {
          const shape = n.el.querySelector('path')
          if (set.has(n.id)) tl.to(shape, { attr: { stroke: h.color, 'stroke-width': o.lineWidth * 1.8 }, duration: h.duration, immediateRender: false }, h.at)
          else tl.to(n.el, { opacity: 0.35, duration: h.duration, immediateRender: false }, h.at)
        }
        for (const e of edges) {
          if (set.has(e.from) && set.has(e.to)) {
            tl.to(e.path, { attr: { stroke: h.color }, duration: h.duration, immediateRender: false }, h.at)
            tl.to(e.head, { attr: { fill: h.color }, duration: h.duration, immediateRender: false }, h.at)
          } else tl.to(e.el, { opacity: 0.3, duration: h.duration, immediateRender: false }, h.at)
        }
        return h.at + h.duration
      },
      pulse(tl, from, to, popts) {
        const p = Object.assign({ at: 0, duration: 0.8, color: th.accent, r: 9 }, popts)
        const e = edges.find((x) => x.from === String(from) && x.to === String(to))
        if (!e) throw new Error(`MGKit.diagram.flow.pulse：没有 ${from} → ${to} 的连线`)
        const dot = el('circle', { r: p.r, fill: p.color, opacity: 0 }, root)
        const L = e.path.getTotalLength()
        const proxy = { k: 0 }
        tl.to(proxy, {
          k: 1,
          duration: p.duration,
          ease: 'power1.inOut',
          immediateRender: false,
          onUpdate: () => {
            const q = e.path.getPointAtLength(L * proxy.k)
            dot.setAttribute('cx', f2(q.x))
            dot.setAttribute('cy', f2(q.y))
            dot.setAttribute('opacity', proxy.k > 0 && proxy.k < 1 ? 1 : 0)
          }
        }, p.at)
        return p.at + p.duration
      }
    }
    return api
  }

  // ── 思维导图 / 树 ─────────────────────────────────────────────────
  function tree(target, data, opts) {
    const o = Object.assign({ layout: 'mind', theme: 'dark', fontSize: 32, maxWidth: 300, levelGap: 90, siblingGap: 22, rough: false, font: FONT, lineWidth: 4, maxScale: 1.5 }, opts)
    const d3 = window.d3
    if (!d3 || !d3.hierarchy) throw new Error('树 / 思维导图要先引入 D3：<script src="kb-mg://lib/d3/dist/d3.min.js"></script>')
    const th = Object.assign({}, THEMES[o.theme] || THEMES.dark, o.colors)
    const svg = $(target)
    const box = boxOf(o)
    const sizeOf = (depth) => (depth === 0 ? o.fontSize * 1.25 : depth === 1 ? o.fontSize : o.fontSize * 0.82)
    const hier = d3.hierarchy(data, (d) => d.children)
    // 每个节点量尺寸
    hier.each((n) => {
      const s = sizeOf(n.depth)
      n.lines = wrap(n.data.label ?? '', o.maxWidth, s, n.depth <= 1 ? 800 : 600, o.font)
      n.tw = Math.max(...n.lines.map((l) => measure(l, s, n.depth <= 1 ? 800 : 600, o.font)))
      n.w = n.tw + (n.depth <= 1 ? s * 1.4 : s * 0.8)
      n.h = n.lines.length * s * 1.3 + (n.depth <= 1 ? s * 0.9 : s * 0.5)
    })
    const horizontal = o.layout !== 'down'
    // 一层的「厚度」取这一层最宽（横向）/ 最高（纵向）的节点
    const depthMax = []
    hier.each((n) => (depthMax[n.depth] = Math.max(depthMax[n.depth] || 0, horizontal ? n.w : n.h)))
    const offs = [0]
    for (let i = 1; i < depthMax.length; i++) offs[i] = offs[i - 1] + depthMax[i - 1] / 2 + o.levelGap + depthMax[i] / 2
    const layoutSide = (rootNode, sign) => {
      const lay = d3.tree().nodeSize([1, 1]).separation((a, b) => {
        const ea = horizontal ? a.h : a.w
        const eb = horizontal ? b.h : b.w
        return (ea + eb) / 2 + o.siblingGap
      })
      lay(rootNode)
      rootNode.each((n) => {
        const along = offs[n.depth] * sign
        if (horizontal) {
          n.px = along
          n.py = n.x
        } else {
          n.px = n.x
          n.py = along
        }
      })
    }
    let all
    if (o.layout === 'mind' && hier.children && hier.children.length > 1) {
      // 左右两边各分一半子树
      const kids = hier.children
      const half = Math.ceil(kids.length / 2)
      const right = d3.hierarchy(Object.assign({}, data, { children: kids.slice(0, half).map((k) => k.data) }), (d) => d.children)
      const left = d3.hierarchy(Object.assign({}, data, { children: kids.slice(half).map((k) => k.data) }), (d) => d.children)
      for (const h of [right, left]) {
        h.each((n) => {
          const s = sizeOf(n.depth)
          n.lines = wrap(n.data.label ?? '', o.maxWidth, s, n.depth <= 1 ? 800 : 600, o.font)
          n.tw = Math.max(...n.lines.map((l) => measure(l, s, n.depth <= 1 ? 800 : 600, o.font)))
          n.w = n.tw + (n.depth <= 1 ? s * 1.4 : s * 0.8)
          n.h = n.lines.length * s * 1.3 + (n.depth <= 1 ? s * 0.9 : s * 0.5)
        })
      }
      layoutSide(right, 1)
      layoutSide(left, -1)
      // 两边的根对齐到同一个点
      const dy = right.py - left.py
      left.each((n) => (n.py += dy))
      let bi = 0
      right.children.forEach((c) => (c.branch = bi++))
      left.children.forEach((c) => (c.branch = bi++))
      all = [right, ...right.descendants().slice(1), ...left.descendants().slice(1)]
      for (const n of left.descendants().slice(1)) if (n.parent === left) n.parent = right
      for (const n of all) n.side = n.px < 0 ? -1 : 1
    } else {
      layoutSide(hier, 1)
      if (hier.children) hier.children.forEach((c, i) => (c.branch = i))
      all = hier.descendants()
      for (const n of all) n.side = 1
    }
    for (const n of all) if (n.depth > 1) n.branch = n.parent.branch
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (const n of all) {
      x0 = Math.min(x0, n.px - n.w / 2)
      x1 = Math.max(x1, n.px + n.w / 2)
      y0 = Math.min(y0, n.py - n.h / 2)
      y1 = Math.max(y1, n.py + n.h / 2)
    }
    const root = el('g', { class: 'mg-tree' }, svg)
    fitGroup(root, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, box, o.maxScale)
    const linkLayer = el('g', {}, root)
    const nodeLayer = el('g', {}, root)
    const colorOf = (n) => (n.data.color ? n.data.color : n.depth === 0 ? th.accent : th.palette[(n.branch || 0) % th.palette.length])
    const items = []
    for (const n of all) {
      const color = colorOf(n)
      let link = null
      if (n.parent) {
        const p = n.parent
        let d
        if (horizontal) {
          const sx = p.px + (p.w / 2) * n.side
          const ex = n.px - (n.w / 2) * n.side
          const mx = (sx + ex) / 2
          d = `M${f2(sx)} ${f2(p.py)} C${f2(mx)} ${f2(p.py)} ${f2(mx)} ${f2(n.py)} ${f2(ex)} ${f2(n.py)}`
        } else {
          const sy = p.py + p.h / 2
          const ey = n.py - n.h / 2
          const my = (sy + ey) / 2
          d = `M${f2(p.px)} ${f2(sy)} C${f2(p.px)} ${f2(my)} ${f2(n.px)} ${f2(my)} ${f2(n.px)} ${f2(ey)}`
        }
        link = el('path', { d, fill: 'none', stroke: color, 'stroke-width': Math.max(2, o.lineWidth - (n.depth - 1) * 0.8), 'stroke-linecap': 'round', opacity: 0.9 }, linkLayer)
      }
      const ng = el('g', { class: 'mg-tree-node' }, nodeLayer)
      ng.__base = `translate(${f2(n.px)} ${f2(n.py)})`
      ng.setAttribute('transform', ng.__base)
      const s = sizeOf(n.depth)
      if (n.depth === 0) {
        el('path', { d: shapePath('pill', n.w, n.h), fill: color, stroke: 'none' }, ng)
        textBlock(ng, n.lines, { size: s, color: '#0e1117', weight: 900, font: o.font })
      } else if (n.depth === 1) {
        el('path', { d: shapePath('rect', n.w, n.h), fill: th.node, stroke: color, 'stroke-width': o.lineWidth }, ng)
        textBlock(ng, n.lines, { size: s, color: th.text, weight: 800, font: o.font })
      } else {
        // 更深的层：文字 + 下划线（XMind 风）
        el('line', { x1: -n.w / 2, y1: n.h / 2, x2: n.w / 2, y2: n.h / 2, stroke: color, 'stroke-width': 2.5, 'stroke-linecap': 'round' }, ng)
        textBlock(ng, n.lines, { size: s, color: th.text, weight: 600, font: o.font })
      }
      items.push({ el: ng, link, data: n.data, depth: n.depth, node: n })
    }
    return {
      el: root,
      nodes: items,
      reveal(tl, ropts) {
        const r = Object.assign({ at: 0, step: 0.12, pop: 0.35, line: 0.35, levelDelay: 0.3 }, ropts)
        for (const it of items) {
          hideNode(it.el)
          if (it.link) hideLine(it.link)
        }
        const time = new Map()
        const order = items.slice().sort((a, b) => a.depth - b.depth)
        const byDepth = new Map()
        for (const it of order) {
          if (!byDepth.has(it.depth)) byDepth.set(it.depth, [])
          byDepth.get(it.depth).push(it)
        }
        let end = r.at
        for (const it of order) {
          if (it.depth === 0) {
            time.set(it.node, r.at)
            popIn(tl, it.el, r.at, r.pop)
            continue
          }
          const idx = byDepth.get(it.depth).indexOf(it)
          const pt = time.get(it.node.parent) ?? r.at
          const start = Math.max(pt + r.pop * 0.6, r.at + (it.depth - 1) * r.levelDelay) + idx * r.step
          drawLine(tl, it.link, start, r.line)
          time.set(it.node, start + r.line * 0.8)
          popIn(tl, it.el, start + r.line * 0.8, r.pop)
          end = Math.max(end, start + r.line * 0.8 + r.pop)
        }
        return end
      }
    }
  }

  // ── 时间轴 ─────────────────────────────────────────────────────────
  const year = (y) => (y < 0 ? `公元前${-y}年` : `${y}年`)
  function timeline(target, events, opts) {
    const o = Object.assign({ orientation: 'h', spacing: 'time', theme: 'dark', fontSize: 30, range: null, cardWidth: 280, font: FONT, lineWidth: 4, format: year, axisColor: null }, opts)
    const th = Object.assign({}, THEMES[o.theme] || THEMES.dark, o.colors)
    const svg = $(target)
    const box = boxOf(o)
    const list = events.slice().sort((a, b) => a.year - b.year)
    const horiz = o.orientation !== 'v'
    const lo = o.range ? o.range[0] : list[0].year
    const hi = o.range ? o.range[1] : list[list.length - 1].year
    const pad = o.range ? 0 : Math.max(1, (hi - lo) * 0.06)
    const a0 = lo - pad
    const a1 = hi + pad
    const len = horiz ? box.w : box.h
    const posOf = (y, i) => (o.spacing === 'even' && !o.range ? ((i + 0.5) / list.length) * len : ((y - a0) / (a1 - a0 || 1)) * len)
    const root = el('g', { class: 'mg-timeline' }, svg)
    const axisY = horiz ? box.y + box.h / 2 : null
    const axisX = horiz ? null : box.x + Math.min(box.w * 0.3, 260)
    const axisColor = o.axisColor || th.edge
    const axis = horiz
      ? el('line', { x1: box.x, y1: axisY, x2: box.x + box.w, y2: axisY, stroke: axisColor, 'stroke-width': o.lineWidth, 'stroke-linecap': 'round' }, root)
      : el('line', { x1: axisX, y1: box.y, x2: axisX, y2: box.y + box.h, stroke: axisColor, 'stroke-width': o.lineWidth, 'stroke-linecap': 'round' }, root)
    const evs = list.map((ev, i) => {
      const p = posOf(ev.year, i)
      const color = ev.color || th.palette[i % th.palette.length]
      const g = el('g', { class: 'mg-timeline-event' }, root)
      const side = horiz ? (i % 2 === 0 ? -1 : 1) : 1
      const ax = horiz ? box.x + p : axisX
      const ay = horiz ? axisY : box.y + p
      const dot = el('circle', { cx: ax, cy: ay, r: o.fontSize * 0.36, fill: color, stroke: th.labelBg, 'stroke-width': 4 }, g)
      const stemLen = o.fontSize * 1.6
      const sx2 = horiz ? ax : ax + stemLen
      const sy2 = horiz ? ay + side * stemLen : ay
      const stem = el('line', { x1: ax, y1: ay, x2: sx2, y2: sy2, stroke: color, 'stroke-width': 3 }, g)
      const card = el('g', {}, g)
      const lines = wrap(ev.label, o.cardWidth - o.fontSize, o.fontSize, 800, o.font)
      const notes = ev.note ? wrap(ev.note, o.cardWidth - o.fontSize, o.fontSize * 0.7, 500, o.font) : []
      const yearS = o.fontSize * 0.78
      const hCard = yearS * 1.5 + lines.length * o.fontSize * 1.28 + notes.length * o.fontSize * 0.7 * 1.35 + o.fontSize * 0.8
      const wCard = Math.min(o.cardWidth, Math.max(...lines.map((l) => measure(l, o.fontSize, 800, o.font)), ...notes.map((l) => measure(l, o.fontSize * 0.7, 500, o.font)), measure(o.format(ev.year), yearS, 800, o.font)) + o.fontSize)
      let cx
      let cy
      if (horiz) {
        cx = ax
        cy = side < 0 ? sy2 - hCard / 2 : sy2 + hCard / 2
      } else {
        cx = sx2 + wCard / 2
        cy = ay
      }
      card.__base = `translate(${f2(cx)} ${f2(cy)})`
      card.setAttribute('transform', card.__base)
      el('rect', { x: -wCard / 2, y: -hCard / 2, width: wCard, height: hCard, rx: 12, fill: th.node, stroke: color, 'stroke-width': 2.5 }, card)
      let yy = -hCard / 2 + o.fontSize * 0.4 + yearS * 0.75
      textBlock(card, [o.format(ev.year)], { size: yearS, color, weight: 800, y: yy, font: o.font })
      yy += yearS * 0.75 + (lines.length * o.fontSize * 1.28) / 2
      textBlock(card, lines, { size: o.fontSize, color: th.text, weight: 800, y: yy, font: o.font, lh: 1.28 })
      if (notes.length) {
        yy += (lines.length * o.fontSize * 1.28) / 2 + (notes.length * o.fontSize * 0.7 * 1.35) / 2 + o.fontSize * 0.1
        textBlock(card, notes, { size: o.fontSize * 0.7, color: th.label, weight: 500, y: yy, font: o.font, lh: 1.35 })
      }
      return { ev, g, dot, stem, card, pos: p, ax, ay }
    })
    let head = null
    return {
      el: root,
      events: evs,
      toPos(y) {
        const k = (y - a0) / (a1 - a0 || 1)
        return horiz ? [box.x + k * len, axisY] : [axisX, box.y + k * len]
      },
      /** 轴从头画到尾（duration），轴走到哪个事件，哪个事件就弹出来 */
      reveal(tl, ropts) {
        const r = Object.assign({ at: 0, duration: 3, pop: 0.35 }, ropts)
        hideLine(axis)
        drawLine(tl, axis, r.at, r.duration)
        const ease = G().parseEase('power2.inOut')
        for (const e of evs) {
          e.dot.style.opacity = '0'
          hideLine(e.stem)
          hideNode(e.card)
          // 反解缓动：轴画到这个位置的时间
          const frac = e.pos / len
          let lo2 = 0
          let hi2 = 1
          for (let i = 0; i < 30; i++) {
            const m = (lo2 + hi2) / 2
            if (ease(m) < frac) lo2 = m
            else hi2 = m
          }
          const t = r.at + lo2 * r.duration
          tl.to(e.dot, { opacity: 1, duration: 0.15, immediateRender: false }, t)
          tl.fromTo(e.dot, { attr: { r: 0 } }, { attr: { r: o.fontSize * 0.36 }, duration: 0.35, ease: 'back.out(3)', immediateRender: false }, t)
          drawLine(tl, e.stem, t + 0.05, 0.2)
          popIn(tl, e.card, t + 0.2, r.pop)
        }
        return r.at + r.duration + r.pop
      },
      /** 年份指针：从 from 年走到 to 年，旁边的年份数字跟着跳 */
      playhead(tl, popts) {
        const p = Object.assign({ from: lo, to: hi, at: 0, duration: 3, color: th.accent, ease: 'power1.inOut', format: o.format }, popts)
        if (!head) {
          head = el('g', { class: 'mg-timeline-head', opacity: 0 }, root)
          el('path', { d: horiz ? `M0 ${-o.fontSize * 0.7} L${o.fontSize * 0.4} ${-o.fontSize * 1.3} H${-o.fontSize * 0.4} Z` : `M${-o.fontSize * 0.7} 0 L${-o.fontSize * 1.3} ${-o.fontSize * 0.4} V${o.fontSize * 0.4} Z`, fill: p.color }, head)
          el('circle', { r: o.fontSize * 0.5, fill: 'none', stroke: p.color, 'stroke-width': 4 }, head)
          // 年份数字：label 'corner'（默认）固定在时间轴区域右上角，不会压到事件卡片；'follow' 跟着指针走
          const corner = p.label !== 'follow'
          head.__txt = el('text', corner
            ? { x: box.x + box.w, y: box.y - o.fontSize * 0.2, 'text-anchor': 'end', 'dominant-baseline': 'auto', 'font-size': o.fontSize * 2.2, 'font-weight': 900, fill: p.color, 'font-family': o.font, 'font-variant-numeric': 'tabular-nums', opacity: 0 }
            : { x: horiz ? 0 : -o.fontSize * 2.1, y: horiz ? -o.fontSize * 1.9 : 0, 'text-anchor': horiz ? 'middle' : 'end', 'dominant-baseline': 'central', 'font-size': o.fontSize * 1.1, 'font-weight': 900, fill: p.color, 'font-family': o.font, 'font-variant-numeric': 'tabular-nums' }, corner ? root : head)
        }
        const proxy = { y: p.from }
        const upd = () => {
          const [x, y] = this.toPos(proxy.y)
          head.setAttribute('transform', `translate(${f2(x)} ${f2(y)})`)
          head.__txt.textContent = p.format(Math.round(proxy.y))
        }
        tl.to([head, head.__txt], { attr: { opacity: 1 }, duration: 0.25, immediateRender: false }, p.at)
        tl.to(proxy, { y: p.to, duration: p.duration, ease: p.ease, immediateRender: false, onStart: upd, onUpdate: upd }, p.at)
        return p.at + p.duration
      },
      focus(tl, i, fopts) {
        const f = Object.assign({ at: 0, duration: 0.4, dim: 0.3 }, fopts)
        evs.forEach((e, j) => {
          if (j === i) tl.to(e.card, { attr: { transform: `${e.card.__base} scale(1.12)` }, duration: f.duration, ease: 'back.out(2)', immediateRender: false }, f.at)
          else tl.to(e.g, { opacity: f.dim, duration: f.duration, immediateRender: false }, f.at)
        })
        return f.at + f.duration
      }
    }
  }

  // ── 关系图 ─────────────────────────────────────────────────────────
  function network(target, opts) {
    const o = Object.assign({ nodes: [], links: [], theme: 'dark', fontSize: 28, radius: 46, distance: 220, charge: -900, font: FONT, lineWidth: 3, iterations: 400, maxScale: 1.6 }, opts)
    const d3 = window.d3
    if (!d3 || !d3.forceSimulation) throw new Error('关系图要先引入 D3：<script src="kb-mg://lib/d3/dist/d3.min.js"></script>')
    const th = Object.assign({}, THEMES[o.theme] || THEMES.dark, o.colors)
    const svg = $(target)
    const box = boxOf(o)
    const nodes = o.nodes.map((n) => Object.assign({}, n, { id: String(n.id) }))
    const links = o.links.map((l) => Object.assign({}, l, { source: String(l.source), target: String(l.target) }))
    const groups = [...new Set(nodes.map((n) => n.group ?? 0))]
    const rOf = (n) => o.radius * (n.size || 1)
    // 初始位置按顺序排在圆上（确定性），再跑力导向
    nodes.forEach((n, i) => {
      const a = (i / nodes.length) * Math.PI * 2
      n.x = Math.cos(a) * 300
      n.y = Math.sin(a) * 300
    })
    // 按放置区域的宽高比拉伸：竖向拉力大一些，图就摊得宽（横屏里不会挤成一竖条）
    const aspect = box.w / Math.max(1, box.h)
    const sim = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(links).id((d) => d.id).distance((l) => l.distance || o.distance))
      .force('charge', d3.forceManyBody().strength(o.charge))
      .force('x', d3.forceX(0).strength(0.05 / Math.sqrt(aspect)))
      .force('y', d3.forceY(0).strength(0.05 * Math.sqrt(aspect)))
      .force('center', d3.forceCenter(0, 0))
      .force('collide', d3.forceCollide().radius((d) => rOf(d) + o.fontSize * 1.6))
      .stop()
    for (let i = 0; i < o.iterations; i++) sim.tick()
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (const n of nodes) {
      const r = rOf(n) + o.fontSize * 1.8
      x0 = Math.min(x0, n.x - r)
      x1 = Math.max(x1, n.x + r)
      y0 = Math.min(y0, n.y - r)
      y1 = Math.max(y1, n.y + r)
    }
    const root = el('g', { class: 'mg-network' }, svg)
    fitGroup(root, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, box, o.maxScale)
    const linkLayer = el('g', {}, root)
    const nodeLayer = el('g', {}, root)
    const defs = el('defs', {}, root)
    const L = links.map((l, i) => {
      const s = l.source
      const t = l.target
      const g = el('g', {}, linkLayer)
      const dx = t.x - s.x
      const dy = t.y - s.y
      const dist = Math.hypot(dx, dy) || 1
      const rs = rOf(s) + 6
      const rt = rOf(t) + 6
      const p1 = [s.x + (dx / dist) * rs, s.y + (dy / dist) * rs]
      const p2 = [t.x - (dx / dist) * rt, t.y - (dy / dist) * rt]
      const color = l.color || th.edge
      const path = el('path', { d: `M${f2(p1[0])} ${f2(p1[1])} L${f2(p2[0])} ${f2(p2[1])}`, stroke: color, 'stroke-width': o.lineWidth, 'stroke-dasharray': l.dashed ? '10 8' : null, fill: 'none' }, g)
      let label = null
      if (l.label) {
        label = el('g', { transform: `translate(${f2((p1[0] + p2[0]) / 2)} ${f2((p1[1] + p2[1]) / 2)})` }, g)
        const w = measure(l.label, o.fontSize * 0.7, 700, o.font) + 20
        el('rect', { x: -w / 2, y: -o.fontSize * 0.5, width: w, height: o.fontSize, rx: o.fontSize * 0.5, fill: th.labelBg, stroke: color, 'stroke-width': 1.5 }, label)
        textBlock(label, [l.label], { size: o.fontSize * 0.7, color: th.label, font: o.font })
      }
      return { l, g, path, label, s: s.id, t: t.id }
    })
    const N = nodes.map((n, i) => {
      const color = n.color || th.palette[groups.indexOf(n.group ?? 0) % th.palette.length]
      const g = el('g', {}, nodeLayer)
      g.__base = `translate(${f2(n.x)} ${f2(n.y)})`
      g.setAttribute('transform', g.__base)
      const r = rOf(n)
      if (n.image) {
        const id = `mgnet${++uid}`
        const cp = el('clipPath', { id }, defs)
        el('circle', { r }, cp)
        el('image', { href: n.image, x: -r, y: -r, width: r * 2, height: r * 2, 'clip-path': `url(#${id})`, preserveAspectRatio: 'xMidYMid slice' }, g)
        el('circle', { r, fill: 'none', stroke: color, 'stroke-width': 5 }, g)
      } else {
        el('circle', { r, fill: th.node, stroke: color, 'stroke-width': 5 }, g)
        const initial = [...String(n.label || n.id)][0]
        textBlock(g, [n.avatar || initial], { size: r * 0.9, color, weight: 900, font: o.font })
      }
      textBlock(g, [n.label || n.id], { size: o.fontSize, color: th.text, weight: 800, y: r + o.fontSize * 0.85, font: o.font })
      if (n.note) textBlock(g, [n.note], { size: o.fontSize * 0.65, color: th.label, weight: 500, y: r + o.fontSize * 1.9, font: o.font })
      return { n, g, id: n.id }
    })
    return {
      el: root,
      nodes: N,
      links: L,
      reveal(tl, ropts) {
        const r = Object.assign({ at: 0, step: 0.25, pop: 0.35, line: 0.4 }, ropts)
        for (const x of N) hideNode(x.g)
        for (const x of L) {
          hideLine(x.path)
          if (x.label) x.label.style.opacity = '0'
        }
        // 从连得最多的人开始，广度优先
        const deg = new Map(N.map((x) => [x.id, 0]))
        for (const x of L) {
          deg.set(x.s, deg.get(x.s) + 1)
          deg.set(x.t, deg.get(x.t) + 1)
        }
        const start = [...N].sort((a, b) => deg.get(b.id) - deg.get(a.id))[0]
        const time = new Map()
        const queue = []
        if (start) {
          time.set(start.id, r.at)
          queue.push(start.id)
        }
        let t = r.at
        while (queue.length || time.size < N.length) {
          if (!queue.length) {
            const rest = N.find((x) => !time.has(x.id))
            t += r.step
            time.set(rest.id, t)
            queue.push(rest.id)
          }
          const u = queue.shift()
          for (const x of L) {
            const v = x.s === u ? x.t : x.t === u ? x.s : null
            if (!v || time.has(v)) continue
            t += r.step
            time.set(v, t + r.line * 0.7)
            queue.push(v)
          }
        }
        for (const x of N) popIn(tl, x.g, time.get(x.id), r.pop)
        for (const x of L) {
          const a = Math.max(time.get(x.s), time.get(x.t)) - r.line * 0.5
          drawLine(tl, x.path, Math.max(r.at, a), r.line, (k) => x.label && (x.label.style.opacity = String(clamp01(k * 2 - 1))))
        }
        return Math.max(...time.values()) + r.pop
      },
      focus(tl, id, fopts) {
        const f = Object.assign({ at: 0, duration: 0.4, dim: 0.18 }, fopts)
        const keep = new Set([String(id)])
        for (const x of L) if (x.s === String(id) || x.t === String(id)) (keep.add(x.s), keep.add(x.t))
        for (const x of N) if (!keep.has(x.id)) tl.to(x.g, { opacity: f.dim, duration: f.duration, immediateRender: false }, f.at)
        for (const x of L) if (!(x.s === String(id) || x.t === String(id))) tl.to(x.g, { opacity: f.dim, duration: f.duration, immediateRender: false }, f.at)
        const me = N.find((x) => x.id === String(id))
        if (me) tl.to(me.g, { attr: { transform: `${me.g.__base} scale(1.18)` }, duration: f.duration, ease: 'back.out(2)', immediateRender: false }, f.at)
        return f.at + f.duration
      }
    }
  }

  K.diagram = { flow, tree, timeline, network, year, wrap, measure, themes: THEMES }
})()
