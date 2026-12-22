/**
 * MGKit.draw —— 手绘 / 白板 / 简笔画 / 写字。依赖 GSAP；D.rough / D.mark / D.bubble 的手绘线要 Rough.js。
 *
 *   <script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>
 *   <script src="kb-mg://lib/rough/bundled/rough.js"></script>
 *   <script src="kb-mg://lib/mg/kit/draw.js"></script>
 *
 * 逐笔画出（任何 SVG 线稿：path / line / polyline / polygon / circle / ellipse / rect / text，或包着它们的 <g> / <svg>）：
 *   const end = D.drawIn(tl, '#house', { at: 0.5, duration: 2, sequential: true, pen: D.pen({ type: 'marker' }) })
 *     sequential：一笔画完再画下一笔（每笔时长按长度分，白板手绘感）；不写 = 同时画，stagger 秒错开
 *     fill：描边画完后填充淡入（默认 true）；ease：每一笔的缓动；pen：跟着笔尖走的笔 / 手；返回画完的时间点
 *     先勾轮廓再上色：只有填充的元素（文字、实心块、Rough.js 的排线 / 实心填充）自动排到同组描边后面；多段路径自动拆开逐段画
 *     同一支笔连着画几组：前面几组 penExit: false（笔停在原地），下一组从这里抬笔移过去；最后一组 penExit: true 笔退出画面
 *     drawIn 接管了元素的 visibility / stroke-dasharray / fill-opacity：别再用 GSAP 动这几个属性（整组淡出用外层 <g> 的 opacity）
 *   D.drawOut(tl, targets, { at, duration })  倒着擦掉；D.prep(targets) 只做「先藏起来」
 * 手绘形状（Rough.js，按调用顺序分配 seed，同一份代码永远同一个样子）：
 *   const R = D.rough('#svg', { stroke: '#222', strokeWidth: 3, roughness: 1.2 })
 *   R.line / rect / circle / ellipse / polygon / curve / path / arrow(x1, y1, x2, y2, { bend, head }) / brace(x1, y1, x2, y2, { depth }) → <g>
 * 圈注（位置在动画开始那一刻按元素实际位置算）：
 *   D.mark(tl, '.keyword', { type: 'underline' | 'circle' | 'box' | 'highlight' | 'strike' | 'cross' | 'check' | 'bracket' | 'arrow', color, at, duration })
 * 写汉字（真实笔顺，9000+ 字；田字格 / 米字格 / 描红底字可选）：
 *   const h = await D.hanzi('#word', '永和', { size: 360, color: '#111', grid: 'tian', outline: true })
 *   h.write(tl, { at: 0.5, speed: 1, pen })
 * 其它：
 *   await D.icon('rocket', { size, color, stroke, parent, x, y })  Tabler 线条图标（英文名；mg_reference topic=icons query=… 查名字）
 *   D.pen({ type: 'marker' | 'pencil' | 'chalk' | 'brush' | 'hand', color, scale }) / D.pen({ src: 图片地址, tipX, tipY, width })
 *   D.boil(el, { scale, every }) 线条抖动（逐帧换噪声）/ D.texture(el, 'chalk' | 'pencil' | 'crayon') 粉笔 / 铅笔质感
 *   D.paper(parent, { color, pattern: 'grid' | 'dots' | 'ruled' }) 纸 / D.board(parent, { type: 'black' | 'green' | 'white' }) 黑板白板
 *   D.bubble(svg, { x, y, w, h, tail: [x, y], text, think }) 对话 / 想法气泡 / D.writeText(tl, el, { at, duration, pen }) 手写字（逐字擦出）
 */
; (function () {
  'use strict'
  const K = (window.MGKit = window.MGKit || {})
  const NS = 'http://www.w3.org/2000/svg'
  const G = () => {
    if (!window.gsap) throw new Error('MGKit.draw 要先引入 GSAP：<script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>')
    return window.gsap
  }
  const R = () => {
    if (!window.rough || !window.rough.svg) throw new Error('手绘形状要先引入 Rough.js：<script src="kb-mg://lib/rough/bundled/rough.js"></script>')
    return window.rough
  }
  const el = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag)
    for (const k in attrs || {}) if (attrs[k] !== undefined && attrs[k] !== null && attrs[k] !== false) n.setAttribute(k, attrs[k])
    if (parent) parent.appendChild(n)
    return n
  }
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
  const $ = (x) => (typeof x === 'string' ? document.querySelector(x) : x && x.el instanceof Element ? x.el : x)
  const warnMsg = (msg) => (window.MG && MG.warn ? MG.warn(msg) : console.warn(msg))
  let uid = 0
  const nextId = (p) => `${p}${++uid}`
  const W = () => (window.MG && MG.config ? MG.config.width : window.innerWidth)
  const H = () => (window.MG && MG.config ? MG.config.height : window.innerHeight)

  // ── 可画元素 ────────────────────────────────────────────────────────
  const SHAPES = 'path,line,polyline,polygon,circle,ellipse,rect,text'
  const SHAPE_SET = new Set(SHAPES.split(','))

  function toList(targets) {
    if (!targets) return []
    if (typeof targets === 'string') return [...document.querySelectorAll(targets)]
    if (targets instanceof Element) return [targets]
    if (targets.el instanceof Element) return [targets.el]
    if (typeof targets.length === 'number') return [...targets].flatMap((t) => toList(t))
    return []
  }
  function paintOf(v) {
    return v && v !== 'none' && !/^rgba\(.*,\s*0\)$/.test(v) && v !== 'transparent'
  }
  const hasStroke = (cs) => paintOf(cs.stroke) && parseFloat(cs.strokeWidth) > 0
  /**
   * 多段路径（一个 d 里好几个 M）拆成一段一个 <path>：Chromium 的虚线在每一段开头重新起算，
   * 不拆的话 Rough.js 的排线填充、双线描边会「一下子全冒出来」。只拆纯描边的（有填充的拆了会破坏镂空）
   */
  function splitSubpaths(n, cs) {
    if (n.tagName.toLowerCase() !== 'path' || n.__mgSplit || paintOf(cs.fill)) return [n]
    const parts = (n.getAttribute('d') || '').match(/[Mm][^Mm]*/g)
    if (!parts || parts.length < 2 || parts.length > 600 || parts.slice(1).some((p) => p[0] === 'm')) return [n]
    n.__mgSplit = true
    n.setAttribute('d', parts[0])
    const out = [n]
    const start = (p) => {
      const m = /^M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/.exec(p)
      return m ? [Number(m[1]), Number(m[2])] : null
    }
    let ref = n
    let prev = start(parts[0])
    for (let i = 1; i < parts.length; i++) {
      const c = n.cloneNode(false)
      c.removeAttribute('id')
      c.__mgSplit = true
      c.__mgLate = n.__mgLate
      c.setAttribute('d', parts[i])
      // Rough.js 的「双线」：同一笔描两遍，两段起点挨得很近 → 标成孪生，和上一段同时画（笔不用回头再描一遍）
      const s = start(parts[i])
      if (s && prev && Math.hypot(s[0] - prev[0], s[1] - prev[1]) < 14 && !out[out.length - 1].__mgTwin) c.__mgTwin = true
      prev = s
      ref.after(c)
      ref = c
      out.push(c)
    }
    return out
  }
  /**
   * 展开成可画的叶子元素（跳过 defs / clipPath / mask 里的，和既没描边也没填充的）。
   * 同一个组里「只有填充」的（实心填充、文字）和 Rough.js 的填充（排线 / 实心）排到描边后面：先勾线、再上色
   */
  function expand(targets) {
    const out = []
    const seen = new Set()
    for (const t of toList(targets)) {
      if (!(t instanceof Element)) continue
      const leafs = SHAPE_SET.has(t.tagName.toLowerCase()) ? [t] : [...t.querySelectorAll(SHAPES)]
      let parent = null
      let pending = []
      for (const n0 of leafs) {
        if (seen.has(n0) || n0.closest('defs,clipPath,mask,marker,pattern,symbol')) continue
        seen.add(n0)
        const cs = getComputedStyle(n0)
        if (cs.display === 'none') continue
        if (!paintOf(cs.stroke) && !paintOf(cs.fill)) continue
        if (n0.parentNode !== parent) {
          out.push(...pending)
          pending = []
          parent = n0.parentNode
        }
        const late = n0.__mgLate || n0.getAttribute('data-mg-late') === '1' || !hasStroke(cs) || n0.tagName.toLowerCase() === 'text'
        for (const n of splitSubpaths(n0, cs)) {
          seen.add(n)
          n.__mgLate = late
          if (late) pending.push(n)
          else out.push(n)
        }
      }
      out.push(...pending)
    }
    return out
  }

  /** 量长度、记原始填充（不改画面） */
  function measure(n) {
    if (n.__mgDraw) return n.__mgDraw
    const cs = getComputedStyle(n)
    const isText = n.tagName.toLowerCase() === 'text'
    const stroke = !isText && paintOf(cs.stroke) && parseFloat(cs.strokeWidth) > 0
    const fill = paintOf(cs.fill) && parseFloat(cs.fillOpacity) > 0
    let L = 0
    if (stroke && typeof n.getTotalLength === 'function') {
      try {
        L = n.getTotalLength()
      } catch (e) {
        L = 0
      }
    }
    const info = {
      node: n,
      L: L > 0 ? L : 0,
      stroke: stroke && L > 0,
      fill,
      fillOpacity: parseFloat(cs.fillOpacity) || 1,
      // 填充类（排线 / 实心 / 文字）：排在描边后面，时长占比封顶
      late: Boolean(n.__mgLate),
      // 和上一笔同时画（Rough.js 双线的第二遍）
      twin: Boolean(n.__mgTwin),
      // 当前画到哪（1 = 完整显示）
      p: 1,
      f: 1,
      hidden: false
    }
    n.__mgDraw = info
    return info
  }
  /** 量好并先藏起来（第 0 帧就是空的）；已经藏过的不重复 */
  function prepOne(n) {
    const info = measure(n)
    if (!info.hidden) {
      info.hidden = true
      setStroke(info, 0)
      if (info.fill && info.stroke) setFill(info, 0)
    }
    return info
  }
  function prep(targets) {
    return expand(targets).map(prepOne)
  }
  function setStroke(it, p) {
    if (it.p === p) return
    it.p = p
    const s = it.node.style
    if (!it.stroke) {
      // 没有描边的（纯填充图形 / 文字）：淡入
      s.opacity = String(p)
      return
    }
    if (p <= 0) {
      s.visibility = 'hidden'
      return
    }
    s.visibility = ''
    if (p >= 1) {
      s.strokeDasharray = ''
      s.strokeDashoffset = ''
      return
    }
    s.strokeDasharray = `${it.L} ${it.L + 1}`
    s.strokeDashoffset = String(it.L * (1 - p))
  }
  function setFill(it, f) {
    if (it.f === f) return
    it.f = f
    it.node.style.fillOpacity = f >= 1 ? '' : String(it.fillOpacity * f)
  }
  /** 元素上某个长度处的点 → 页面坐标 */
  function pagePoint(it, len) {
    const n = it.node
    let p
    try {
      p = n.getPointAtLength(Math.max(0, Math.min(it.L, len)))
    } catch (e) {
      const b = n.getBoundingClientRect()
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 }
    }
    const m = n.getScreenCTM()
    if (!m) return { x: p.x, y: p.y }
    return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f }
  }
  function centerPoint(it) {
    const b = it.node.getBoundingClientRect()
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 }
  }

  /** 排期：每一笔 { s 开始, d 时长 }（相对这次动画的起点） */
  function schedule(items, o) {
    const n = items.length
    if (o.sequential || o.pen) {
      const twin = (i) => i > 0 && items[i].twin
      const raw = items.map((it, i) => (twin(i) ? 0 : it.stroke ? Math.max(it.L, 30) : 60))
      // 排线填充动不动几万像素长：填充类加起来最多占描边的 60%，不然大半时间都在「涂色」
      const main = raw.reduce((a, v, i) => a + (items[i].late ? 0 : v), 0)
      const late = raw.reduce((a, v, i) => a + (items[i].late ? v : 0), 0)
      const k = main > 0 && late > 0 ? Math.min(1, (0.6 * main) / late) : 1
      const lens = raw.map((v, i) => (items[i].late ? v * k : v))
      const sum = lens.reduce((a, b) => a + b, 0) || 1
      const strokes = items.filter((it, i) => !twin(i)).length
      const lift = strokes > 1 ? Math.min(0.12, (o.duration * 0.25) / (strokes - 1)) : 0
      const drawTime = Math.max(0.05, o.duration - lift * (strokes - 1))
      let t = 0
      const out = []
      items.forEach((it, i) => {
        if (twin(i)) {
          out.push(Object.assign({}, out[i - 1]))
          return
        }
        const d = (drawTime * lens[i]) / sum
        out.push({ s: t, d })
        t += d + lift
      })
      return out
    }
    const st = Number(o.stagger) || 0
    return items.map((it, i) => ({ s: i * st, d: o.duration }))
  }

  /**
   * 笔的入场 / 抬笔提前量：落笔前 lead 秒开始把笔移过去。
   *
   * 两条约束原来都没管：
   * - 不能早于 0 秒。at 比 0.3 小时补间被夹到 0 秒起跑，真正落笔比 at 晚、画完也比返回值晚 ——
   *   下一组按返回值接上来，两段动画同时摆这支笔（后开始的那段赢），笔在上一组最后几笔还没写完时就跳走了。
   * - 不能早于这支笔在同一条时间线上画完（含退场）的时刻，理由同上。
   * 时间够就从 at 往前倒推（at 照旧是落笔时刻）；不够 0.12 秒才把落笔往后挪，返回值按真实时刻算。
   * 倒着排（新一组排在上一组开始之前）的不受第二条约束。
   */
  function penTiming(pen, tl, at) {
    const at0 = Math.max(0, Number(at) || 0)
    if (!pen) return { lead: 0, start: at0, begin: at0 }
    const busy = pen.__busy && pen.__busy.tl === tl && at0 >= pen.__busy.from ? pen.__busy.until : 0
    const floor = Math.max(0, busy)
    const lead = Math.min(0.3, Math.max(0.12, at0 - floor))
    const start = Math.max(floor, at0 - lead)
    return { lead, start, begin: start + lead }
  }

  function drawIn(tl, targets, opts) {
    const o = Object.assign({ at: 0, duration: 1, stagger: 0, ease: 'power1.inOut', fill: true, fillDuration: 0.35, sequential: false, pen: null, penExit: true }, opts)
    const items = prep(targets)
    if (!items.length) {
      warnMsg(`MGKit.draw.drawIn：没找到可画的元素（${typeof targets === 'string' ? targets : '传入的元素'}：选择器写错了，或者元素还没插进页面 / 没有描边也没有填充）`)
      return o.at
    }
    const sched = schedule(items, o)
    const ease = G().parseEase(o.ease) || ((x) => x)
    const drawEnd = Math.max(...sched.map((x) => x.s + x.d))
    // 没有「描边 + 填充」的元素就不留填充时间（纯线稿画完就算完，连着画的下一组不用干等）
    const fillDur = o.fill && items.some((it) => it.fill && it.stroke) ? o.fillDuration : 0
    const pen = o.pen
    const { lead, start, begin } = penTiming(pen, tl, o.at)
    const trail = pen && o.penExit ? 0.4 : 0
    const span = lead + Math.max(drawEnd + fillDur, drawEnd + trail)
    // 同一支笔连着画几组：上一组 penExit: false 时笔停在那儿，这一组从上一组的终点移过来（不再从画面外进场）
    const chainFrom = pen ? pen.__chain || null : null
    if (pen) {
      pen.__chain = o.penExit
        ? null
        : () => {
          const it = items[items.length - 1]
          return it.stroke ? pagePoint(it, it.L) : centerPoint(it)
        }
    }
    const proxy = { t: 0 }
    const apply = () => {
      const t = proxy.t - lead
      let active = null
      for (let i = 0; i < items.length; i++) {
        const it = items[i]
        const sc = sched[i]
        const k = clamp01((t - sc.s) / sc.d)
        const e = k <= 0 ? 0 : k >= 1 ? 1 : ease(k)
        setStroke(it, e)
        if (it.fill && it.stroke && o.fill) setFill(it, clamp01((t - (sc.s + sc.d * 0.85)) / Math.max(0.01, fillDur)))
        if (k > 0 && k < 1) active = { i, e }
      }
      if (pen) penFollow(pen, items, sched, t, active, drawEnd, lead, trail, o.penExit, chainFrom)
    }
    tl.to(proxy, { t: span, duration: span, ease: 'none', immediateRender: false, onUpdate: apply }, start)
    if (pen) pen.__busy = { tl, from: begin, until: begin + drawEnd + trail }
    return begin + drawEnd + fillDur
  }

  function penFollow(pen, items, sched, t, active, drawEnd, lead, trail, exit, chainFrom) {
    const tipOf = (i, e) => (items[i].stroke ? pagePoint(items[i], items[i].L * e) : centerPoint(items[i]))
    if (t < 0) {
      const p0 = tipOf(0, 0)
      const k = G().parseEase(chainFrom ? 'power2.inOut' : 'power2.out')(clamp01((t + lead) / lead))
      if (chainFrom) {
        // 接着上一组：从上一组的终点抬笔移过来
        const a = chainFrom()
        pen.place(a.x + (p0.x - a.x) * k, a.y + (p0.y - a.y) * k - Math.sin(Math.PI * k) * 16, 1)
        return
      }
      // 入场：从右下方移到第一笔的起点
      pen.place(p0.x + (1 - k) * 140, p0.y + (1 - k) * 180, k)
      return
    }
    if (active) {
      const p = tipOf(active.i, active.e)
      pen.place(p.x, p.y, 1, true)
      return
    }
    if (t >= drawEnd) {
      const pl = tipOf(items.length - 1, 1)
      if (!exit) return pen.place(pl.x, pl.y, 1)
      const k = G().parseEase('power2.in')(clamp01((t - drawEnd) / Math.max(0.01, trail)))
      pen.place(pl.x + k * 160, pl.y + k * 200, 1 - k)
      return
    }
    // 两笔之间抬笔移动
    for (let i = 0; i < items.length - 1; i++) {
      const endI = sched[i].s + sched[i].d
      const startN = sched[i + 1].s
      if (t >= endI && t <= startN) {
        const a = tipOf(i, 1)
        const b = tipOf(i + 1, 0)
        const k = startN > endI ? (t - endI) / (startN - endI) : 1
        const s = k * k * (3 - 2 * k)
        pen.place(a.x + (b.x - a.x) * s, a.y + (b.y - a.y) * s - Math.sin(Math.PI * s) * 14, 1)
        return
      }
    }
    const p0 = tipOf(0, 0)
    pen.place(p0.x, p0.y, 1)
  }

  function drawOut(tl, targets, opts) {
    const o = Object.assign({ at: 0, duration: 0.6, stagger: 0, ease: 'power1.in' }, opts)
    // 只量不藏：擦除的对象是「到那时已经在画面上」的（之前 drawIn 过的由 drawIn 管开头的状态）
    const items = expand(targets).map(measure)
    const ease = G().parseEase(o.ease)
    const proxy = { k: 0 }
    const n = items.length
    const st = Number(o.stagger) || 0
    const span = o.duration + st * Math.max(0, n - 1)
    tl.to(proxy, {
      k: span,
      duration: span,
      ease: 'none',
      immediateRender: false,
      onUpdate: () => {
        items.forEach((it, i) => {
          const k = clamp01((proxy.k - i * st) / o.duration)
          const e = ease(k)
          if (it.fill && it.stroke) setFill(it, clamp01(1 - e * 2))
          setStroke(it, 1 - e)
        })
      }
    }, o.at)
    return o.at + span
  }

  // ── 笔 / 手 ─────────────────────────────────────────────────────────
  const PEN_ART = {
    marker: (c) => `<g transform="rotate(35)">
      <path d="M0 0 L-6 -16 L6 -16 Z" fill="${c}"/>
      <path d="M-8 -16 L8 -16 L13 -40 L-13 -40 Z" fill="#3a3f47"/>
      <rect x="-15" y="-190" width="30" height="152" rx="7" fill="#f4f4f2" stroke="#2a2d33" stroke-width="2.5"/>
      <rect x="-15" y="-150" width="30" height="22" fill="${c}"/>
      <rect x="-9" y="-184" width="5" height="138" rx="2.5" fill="#fff" opacity=".75"/>
      <rect x="-16.5" y="-206" width="33" height="26" rx="6" fill="${c}" stroke="#2a2d33" stroke-width="2.5"/></g>`,
    pencil: () => `<g transform="rotate(35)">
      <path d="M0 0 L-4.5 -11 L4.5 -11 Z" fill="#333"/>
      <path d="M-4.5 -11 L4.5 -11 L13 -38 L-13 -38 Z" fill="#e9cda6"/>
      <rect x="-13" y="-190" width="26" height="152" fill="#f2b632"/>
      <rect x="-13" y="-190" width="8.6" height="152" fill="#f8cd63"/>
      <rect x="4.4" y="-190" width="8.6" height="152" fill="#d5961c"/>
      <rect x="-13.5" y="-210" width="27" height="22" fill="#b9bcc2"/>
      <rect x="-13" y="-230" width="26" height="22" rx="6" fill="#ee8e99"/></g>`,
    chalk: () => `<g transform="rotate(35)">
      <path d="M-9 -4 Q0 4 9 -4 L9 -80 L-9 -80 Z" fill="#f4f1ea" stroke="#c9c3b6" stroke-width="2"/>
      <rect x="-9" y="-80" width="18" height="14" fill="#e6ded0"/></g>`,
    brush: () => `<g transform="rotate(18)">
      <path d="M0 0 C-10 -14 -12 -36 -9 -56 L9 -56 C12 -36 10 -14 0 0 Z" fill="#161616"/>
      <rect x="-10" y="-68" width="20" height="14" rx="2" fill="#5f341b"/>
      <rect x="-7" y="-270" width="14" height="204" rx="4" fill="#a9763f"/>
      <rect x="-7.5" y="-170" width="15" height="4" fill="#7d5328"/>
      <rect x="-7.5" y="-235" width="15" height="4" fill="#7d5328"/></g>`,
    hand: (c, o) => handArt(c, o && o.armLen)
  }
  /**
   * 卡通右手握马克笔 —— 写字手的经典构图（和 ✍ 表情同一个角度）：
   * 笔尖在左下领着走，笔杆斜向右上（和单独的 marker 一个朝向）；拇指从前面压住笔杆，食指在笔后面，
   * 中指 / 无名指 / 小指蜷在下面，手背在笔的右边，前臂朝右下伸出画面（和入场 / 退场的位移方向一致）。
   * 手整个在笔尖的右侧，从左往右写字时挡的是还没写的地方。
   *
   * 设计坐标：笔尖在原点、笔杆竖直朝上（-y），手在笔的右边；整组 rotate(32) 后笔杆朝右上、前臂朝屏幕 (0.6, 0.8)。
   * 画序：前臂 → 食指（笔后面，暗一档）→ 手背 → 蜷着的三根手指 → 笔 → 拇指（压在笔杆前面，指根并进手背不描边）→ 袖子。
   *
   * armLen：前臂（含袖子）从手腕伸出去多长，按「画面对角线 / 缩放」算 —— 笔尖在画面任何位置手臂都伸得出画面。
   * 以前写死 1100：横屏写左上角的标题、竖屏写上半屏时，袖子的断头就露在画面中间。
   */
  function handArt(c, armLen) {
    const L = Math.max(600, Number(armLen) || 2400)
    // 前臂方向（设计坐标）；w 是垂直于前臂的偏移（负 = 上沿，正 = 下沿），s 是从腕部中心往肘部的距离
    const dx = 0.933
    const dy = 0.36
    const wx = 150
    const wy = -110
    const at = (s, w) => `${(wx + dx * s - dy * w).toFixed(1)} ${(wy + dy * s + dx * w).toFixed(1)}`
    const skin = '#f4c9a6'
    const shade = '#e6aa85'
    const arm = `M118 -170 C146 -170 166 -160 ${at(30, -52)} L${at(L, -78)} L${at(L, 66)} L${at(30, 50)} C${at(14, 50)} 138 -40 120 -40 Z`
    const sleeve = `M${at(96, -64)} C${at(88, -24)} ${at(88, 24)} ${at(98, 62)} L${at(L, 86)} L${at(L, -90)} Z`
    return `<g transform="rotate(32)" stroke="#2a2d33" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">
      <path d="${arm}" fill="${skin}"/>
      <path d="M-4 -56 C-12 -46 -32 -48 -36 -66 L-42 -150 C-44 -176 -26 -192 -2 -190 C10 -189 18 -184 22 -176 L14 -62 Z" fill="${shade}"/>
      <path d="M-40 -110 Q-31 -106 -24 -110" fill="none" stroke-width="2" opacity=".5"/>
      <path d="M-2 -190 C34 -194 82 -184 118 -170 C138 -162 150 -148 152 -130 L148 -66 C146 -50 132 -40 114 -40 L30 -38 C14 -38 4 -46 0 -58 Z" fill="${skin}"/>
      <path d="M12 -44 C8 -24 16 -8 32 -6 C46 -4 56 -14 56 -28 L56 -40" fill="${shade}"/>
      <path d="M54 -40 C52 -20 62 -8 76 -8 C90 -8 98 -18 98 -32 L98 -42" fill="${shade}"/>
      <path d="M96 -42 C96 -26 104 -18 116 -19 C126 -20 132 -28 131 -40 L129 -48" fill="${shade}"/>
      <path d="M0 0 L-6 -16 L6 -16 Z" fill="${c}" stroke="none"/>
      <path d="M-8 -16 L8 -16 L13 -40 L-13 -40 Z" fill="#3a3f47" stroke="none"/>
      <rect x="-15" y="-236" width="30" height="198" rx="7" fill="#f4f4f2"/>
      <rect x="-15" y="-206" width="30" height="20" fill="${c}" stroke="none"/>
      <rect x="-9" y="-230" width="5" height="186" rx="2.5" fill="#fff" opacity=".75" stroke="none"/>
      <rect x="-16.5" y="-252" width="33" height="24" rx="6" fill="${c}"/>
      <path d="M104 -128 C80 -120 52 -108 26 -100 C4 -94 -14 -94 -24 -84 C-34 -72 -28 -56 -14 -54 C8 -52 40 -54 68 -56 C90 -58 108 -62 124 -70 L132 -96 Z" fill="${skin}" stroke="none"/>
      <path d="M86 -122 C64 -114 44 -106 26 -100 C4 -94 -14 -94 -24 -84 C-34 -72 -28 -56 -14 -54 C8 -52 40 -54 68 -56 C90 -58 108 -62 124 -70" fill="none"/>
      <path d="M-21 -86 C-14 -93 -4 -93 0 -86 C3 -79 -3 -71 -12 -71 C-20 -72 -24 -80 -21 -86 Z" fill="#fadccb" stroke-width="1.8"/>
      <path d="M40 -72 Q48 -66 46 -58" fill="none" stroke-width="2" opacity=".45"/>
      <path d="${sleeve}" fill="#3d6fb6"/>
      <path d="M${at(118, -62)} C${at(110, -22)} ${at(110, 22)} ${at(120, 60)}" fill="none" opacity=".5"/>
      <path d="M${at(170, -40)} Q${at(190, -20)} ${at(210, -34)}" fill="none" stroke-width="2" opacity=".35"/>
      <path d="M${at(200, 30)} Q${at(222, 46)} ${at(246, 36)}" fill="none" stroke-width="2" opacity=".35"/></g>`
  }
  // [宽, 高, 笔尖 x, 笔尖 y]：只决定 svg 盒子的大小（overflow 可见）；手臂另按画面大小伸长，见 handArt
  const PEN_BOX = { marker: [60, 230, 30, 215], pencil: [60, 250, 30, 235], chalk: [40, 100, 20, 88], brush: [60, 290, 30, 280], hand: [320, 320, 60, 260] }

  class Pen {
    constructor(opts) {
      const o = Object.assign({ type: 'marker', color: '#1d1a17', scale: 1, parent: document.body, z: 60 }, opts)
      this.el = document.createElement('div')
      this.el.className = 'mg-pen'
      Object.assign(this.el.style, { position: 'absolute', left: '0', top: '0', width: '0', height: '0', pointerEvents: 'none', zIndex: String(o.z), opacity: '0', willChange: 'transform' })
      if (o.src) {
        // 自备的手 / 笔图片（MG.asset）：width 显示宽度，tipX / tipY = 笔尖在显示尺寸里的位置（像素）
        const img = document.createElement('img')
        img.src = o.src
        Object.assign(img.style, { position: 'absolute', width: `${o.width || 260}px`, left: `${-(o.tipX || 0)}px`, top: `${-(o.tipY || 0)}px` })
        this.el.appendChild(img)
      } else {
        const type = PEN_ART[o.type] ? o.type : 'marker'
        const [bw, bh, ox, oy] = PEN_BOX[type]
        // 画在一个「笔尖在 (ox, oy)」的盒子里，盒子左上角挪到 (-ox, -oy)：元素的原点就是笔尖
        const s = Number(o.scale) > 0 ? Number(o.scale) : 1
        // 手臂要从画面任何位置都伸得出去：画面对角线换算到笔的局部坐标（除以缩放），再留一点余量
        const armLen = Math.hypot(W() || 1920, H() || 1080) / s + 240
        const svg = `<svg xmlns="${NS}" width="${(bw + 200) * s}" height="${(bh + 40) * s}" viewBox="${-ox} ${-oy - 20} ${bw + 200} ${bh + 40}" style="position:absolute;left:${-ox * s}px;top:${(-oy - 20) * s}px;overflow:visible">${PEN_ART[type](o.color, { armLen })}</svg>`
        this.el.innerHTML = svg
      }
      o.parent.appendChild(this.el)
      this.last = null
    }
    /** 笔尖放到页面坐标 (x, y)；alpha 不透明度 */
    place(x, y, alpha, drawing) {
      this.last = { x, y }
      // 画的时候笔杆轻微晃动（按位置算，确定性）
      const wob = drawing ? Math.sin(x * 0.05 + y * 0.03) * 1.5 : 0
      this.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${wob.toFixed(2)}deg)`
      this.el.style.opacity = String(alpha)
    }
    hide() {
      this.el.style.opacity = '0'
    }
  }

  // ── Rough.js 手绘形状 ──────────────────────────────────────────────
  function roughKit(target, defaults) {
    const svg = $(target)
    if (!svg) throw new Error('MGKit.draw.rough：找不到 SVG ' + target)
    const rc = R().svg(svg)
    const base = Object.assign({ stroke: '#1d1a17', strokeWidth: 3, roughness: 1.2, bowing: 1, fillStyle: 'hachure', hachureGap: 9, fillWeight: 1.8 }, defaults)
    let seed = Number(base.seed) || 1
    const opt = (o) => {
      const oo = Object.assign({}, base, { seed: seed++ }, o)
      delete oo.parent
      return oo
    }
    /**
     * Rough.js 的输出里填充在前、轮廓在后（实心填充 stroke="none"；排线填充的描边色 = 填充色）。
     * 标成 data-mg-late：drawIn 先勾轮廓、再上色
     */
    const markFills = (node, oo) => {
      if (!oo.fill) return node
      const fw = String(oo.fillWeight > 0 ? oo.fillWeight : oo.strokeWidth / 2)
      for (const c of node.querySelectorAll('path')) {
        const s = c.getAttribute('stroke')
        const f = c.getAttribute('fill')
        if ((f && f !== 'none') || s === 'none' || (s === oo.fill && (s !== oo.stroke || c.getAttribute('stroke-width') === fw))) c.setAttribute('data-mg-late', '1')
      }
      return node
    }
    const put = (node, o) => {
      const parent = $((o && o.parent) || svg)
      parent.appendChild(node)
      return node
    }
    const mk = (fn, o) => {
      const oo = opt(o)
      return put(markFills(fn(oo), oo), o)
    }
    const api = {
      rc,
      line: (x1, y1, x2, y2, o) => mk((oo) => rc.line(x1, y1, x2, y2, oo), o),
      rect: (x, y, w, h, o) => mk((oo) => rc.rectangle(x, y, w, h, oo), o),
      circle: (cx, cy, d, o) => mk((oo) => rc.circle(cx, cy, d, oo), o),
      ellipse: (cx, cy, w, h, o) => mk((oo) => rc.ellipse(cx, cy, w, h, oo), o),
      polygon: (pts, o) => mk((oo) => rc.polygon(pts, oo), o),
      linear: (pts, o) => mk((oo) => rc.linearPath(pts, oo), o),
      curve: (pts, o) => mk((oo) => rc.curve(pts, oo), o),
      path: (d, o) => mk((oo) => rc.path(d, oo), o),
      arc: (cx, cy, w, h, a0, a1, o) => mk((oo) => rc.arc(cx, cy, w, h, a0, a1, Boolean(o && o.closed), oo), o),
      /** 手绘箭头：bend 弯曲（-0.5..0.5，正数往左手边拱），head 箭头长度 */
      arrow(x1, y1, x2, y2, o) {
        const oo = Object.assign({ bend: 0.15, head: 22, spread: 26 }, o)
        const g = el('g', { class: 'mg-arrow' })
        const dx = x2 - x1
        const dy = y2 - y1
        const cx = (x1 + x2) / 2 - dy * oo.bend
        const cy = (y1 + y2) / 2 + dx * oo.bend
        const shaft = rc.path(`M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}`, opt(Object.assign({}, oo, { fill: undefined })))
        g.appendChild(shaft)
        const ang = Math.atan2(y2 - cy, x2 - cx)
        const a = (oo.spread * Math.PI) / 180
        for (const s of [-1, 1]) {
          const hx = x2 - Math.cos(ang + s * a) * oo.head
          const hy = y2 - Math.sin(ang + s * a) * oo.head
          g.appendChild(rc.line(x2, y2, hx, hy, opt(Object.assign({}, oo, { roughness: (oo.roughness ?? base.roughness) * 0.6 }))))
        }
        return put(g, oo)
      },
      /** 大括号：从 (x1, y1) 到 (x2, y2)，尖朝行进方向的左手边（从左往右画 = 朝上）；depth 凸出多少 */
      brace(x1, y1, x2, y2, o) {
        const oo = Object.assign({ depth: 26 }, o)
        return put(rc.path(bracePath(x1, y1, x2, y2, oo.depth), opt(Object.assign({ roughness: 0.6 }, oo))), oo)
      }
    }
    return api
  }

  function bracePath(x1, y1, x2, y2, w) {
    const L = Math.hypot(x2 - x1, y2 - y1) || 1
    const ux = (x2 - x1) / L
    const uy = (y2 - y1) / L
    // 左手法线（屏幕坐标 y 向下：从左往右画时朝上）
    const nx = uy
    const ny = -ux
    const P = (u, v) => `${(x1 + ux * u + nx * v).toFixed(1)} ${(y1 + uy * u + ny * v).toFixed(1)}`
    const h = w / 2
    const q = Math.min(h, L / 8)
    return `M${P(0, 0)} Q${P(0, h)} ${P(q, h)} L${P(L / 2 - q, h)} Q${P(L / 2, h)} ${P(L / 2, w)} Q${P(L / 2, h)} ${P(L / 2 + q, h)} L${P(L - q, h)} Q${P(L, h)} ${P(L, 0)}`
  }

  // ── 圈注 ────────────────────────────────────────────────────────────
  // 圈注画在页面最上层的 SVG 里；荧光笔要和下面的文字「正片叠底」，混合模式得加在这层 SVG 本身上（SVG 内部的混合碰不到外面的 HTML）
  const overlays = {}
  function markLayer(blend) {
    const key = blend || 'normal'
    if (overlays[key] && overlays[key].isConnected) return overlays[key]
    const svg = el('svg', { class: 'mg-marks', width: W(), height: H(), viewBox: `0 0 ${W()} ${H()}` })
    Object.assign(svg.style, { position: 'absolute', left: '0', top: '0', pointerEvents: 'none', zIndex: '50', overflow: 'visible' })
    if (key !== 'normal') svg.style.mixBlendMode = key
    document.body.appendChild(svg)
    overlays[key] = svg
    return svg
  }
  /** 元素的行框（多行文字每行一个），页面坐标 */
  function lineRects(node) {
    const out = []
    if (!(node instanceof SVGElement)) {
      try {
        const r = document.createRange()
        r.selectNodeContents(node)
        for (const b of r.getClientRects()) {
          if (b.width < 1 || b.height < 1) continue
          const same = out.find((o) => Math.abs(o.top + o.height / 2 - (b.top + b.height / 2)) < Math.min(o.height, b.height) * 0.5)
          if (same) {
            const left = Math.min(same.left, b.left)
            const right = Math.max(same.left + same.width, b.right)
            const top = Math.min(same.top, b.top)
            const bottom = Math.max(same.top + same.height, b.bottom)
            Object.assign(same, { left, top, width: right - left, height: bottom - top })
          } else out.push({ left: b.left, top: b.top, width: b.width, height: b.height })
        }
      } catch (e) { }
    }
    if (!out.length) {
      const b = node.getBoundingClientRect()
      out.push({ left: b.left, top: b.top, width: b.width, height: b.height })
    }
    return out
  }

  function mark(tl, target, opts) {
    const o = Object.assign({ type: 'underline', color: '#e8412c', at: 0, duration: 0.6, strokeWidth: 4, padding: 8, roughness: 1.3, seed: 7, ease: 'power1.inOut', opacity: 1, brackets: 'both', from: null }, opts)
    const node = $(target)
    if (!node) throw new Error('MGKit.draw.mark：找不到元素 ' + target)
    const g = el('g', { class: 'mg-mark mg-mark-' + o.type, opacity: o.opacity })
    let items = null
    const build = () => {
      if (items) return
      const layer = markLayer(o.blend || (o.type === 'highlight' ? 'multiply' : 'normal'))
      layer.appendChild(g)
      const rc = R().svg(layer)
      let seed = o.seed
      const ro = (extra) => Object.assign({ stroke: o.color, strokeWidth: o.strokeWidth, roughness: o.roughness, seed: seed++, disableMultiStroke: true }, extra)
      const add = (n) => (g.appendChild(n), n)
      const pad = o.padding
      const rects = lineRects(node)
      const all = rects.reduce((a, r) => ({ l: Math.min(a.l, r.left), t: Math.min(a.t, r.top), r: Math.max(a.r, r.left + r.width), b: Math.max(a.b, r.top + r.height) }), { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity })
      switch (o.type) {
        case 'underline':
          for (const r of rects) add(rc.line(r.left - pad * 0.3, r.top + r.height + pad * 0.4, r.left + r.width + pad * 0.3, r.top + r.height + pad * 0.2, ro()))
          break
        case 'strike':
          for (const r of rects) add(rc.line(r.left - pad * 0.3, r.top + r.height * 0.55, r.left + r.width + pad * 0.3, r.top + r.height * 0.5, ro()))
          break
        case 'highlight':
          for (const r of rects) {
            const y = r.top + r.height * 0.55
            add(el('path', { d: `M${r.left - pad * 0.4} ${y + 1} C${r.left + r.width * 0.3} ${y - 2} ${r.left + r.width * 0.7} ${y + 3} ${r.left + r.width + pad * 0.4} ${y - 1}`, fill: 'none', stroke: o.color, 'stroke-width': r.height * 0.9, 'stroke-linecap': 'butt', opacity: 0.45 }))
          }
          break
        case 'box':
          add(rc.rectangle(all.l - pad, all.t - pad, all.r - all.l + pad * 2, all.b - all.t + pad * 2, ro({ disableMultiStroke: false })))
          break
        case 'circle': {
          const w = all.r - all.l + pad * 4
          const h = all.b - all.t + pad * 3
          add(rc.ellipse((all.l + all.r) / 2, (all.t + all.b) / 2, w, h, ro({ disableMultiStroke: false, roughness: o.roughness * 1.2 })))
          break
        }
        case 'cross':
          add(rc.line(all.l - pad, all.t - pad, all.r + pad, all.b + pad, ro()))
          add(rc.line(all.r + pad, all.t - pad, all.l - pad, all.b + pad, ro()))
          break
        case 'check': {
          const s = Math.max(28, (all.b - all.t) * 0.9)
          const x = all.r + pad * 1.5
          const y = (all.t + all.b) / 2
          add(rc.linearPath([[x, y], [x + s * 0.35, y + s * 0.35], [x + s, y - s * 0.55]], ro({ strokeWidth: o.strokeWidth * 1.3 })))
          break
        }
        case 'bracket': {
          const d = Math.max(10, (all.b - all.t) * 0.18)
          if (o.brackets !== 'right') add(rc.linearPath([[all.l - pad + d, all.t - pad], [all.l - pad, all.t - pad], [all.l - pad, all.b + pad], [all.l - pad + d, all.b + pad]], ro()))
          if (o.brackets !== 'left') add(rc.linearPath([[all.r + pad - d, all.t - pad], [all.r + pad, all.t - pad], [all.r + pad, all.b + pad], [all.r + pad - d, all.b + pad]], ro()))
          break
        }
        case 'arrow': {
          // from：箭尾位置（页面坐标 [x, y]，或相对元素中心的 { dx, dy }）
          const cx = (all.l + all.r) / 2
          const cy = (all.t + all.b) / 2
          const f = Array.isArray(o.from) ? o.from : [cx + ((o.from && o.from.dx) ?? -220), cy + ((o.from && o.from.dy) ?? 140)]
          // 箭头停在元素外框边上
          const dx = cx - f[0]
          const dy = cy - f[1]
          const hw = (all.r - all.l) / 2 + pad
          const hh = (all.b - all.t) / 2 + pad
          const k = Math.min(Math.abs(dx) > 1e-6 ? hw / Math.abs(dx) : Infinity, Math.abs(dy) > 1e-6 ? hh / Math.abs(dy) : Infinity, 1)
          const tx = cx - dx * k
          const ty = cy - dy * k
          const bend = o.bend ?? 0.2
          const mx = (f[0] + tx) / 2 - (ty - f[1]) * bend
          const my = (f[1] + ty) / 2 + (tx - f[0]) * bend
          add(rc.path(`M${f[0]} ${f[1]} Q${mx} ${my} ${tx} ${ty}`, ro()))
          const ang = Math.atan2(ty - my, tx - mx)
          for (const s of [-1, 1]) add(rc.line(tx, ty, tx - Math.cos(ang + s * 0.45) * 24, ty - Math.sin(ang + s * 0.45) * 24, ro({ roughness: o.roughness * 0.5 })))
          break
        }
        default:
          throw new Error('MGKit.draw.mark：不认识的 type ' + o.type)
      }
      items = prep(g)
    }
    const proxy = { t: 0 }
    const ease = G().parseEase(o.ease)
    tl.to(proxy, {
      t: 1,
      duration: o.duration,
      ease: 'none',
      immediateRender: false,
      onStart: build,
      onUpdate: () => {
        build()
        // 多笔的（叉、括号、箭头）按长度依次画；Rough.js 双线的第二遍和第一遍同时画
        if (!items.win) {
          const lens = items.map((it, i) => (i > 0 && it.twin ? 0 : Math.max(it.L, 20)))
          const sum = lens.reduce((a, b) => a + b, 0) || 1
          let acc = 0
          items.win = items.map((it, i) => {
            if (i > 0 && it.twin) return null
            const a = acc / sum
            acc += lens[i]
            return [a, acc / sum]
          })
          for (let i = 1; i < items.win.length; i++) if (!items.win[i]) items.win[i] = items.win[i - 1]
        }
        for (let i = 0; i < items.length; i++) {
          const [a, b] = items.win[i]
          const k = clamp01((proxy.t - a) / Math.max(1e-6, b - a))
          setStroke(items[i], k <= 0 ? 0 : k >= 1 ? 1 : ease(k))
          if (items[i].fill && items[i].stroke) setFill(items[i], k >= 1 ? 1 : 0)
        }
      }
    }, o.at)
    return { el: g, end: o.at + o.duration }
  }

  // ── 写汉字（hanzi-writer-data 的笔画轮廓 + 中线；中线粗描边、按笔画轮廓裁切 → 真实笔锋） ──
  const HAN = /[\u3400-\u9fff\uf900-\ufaff]/
  async function loadHanzi(ch) {
    try {
      const r = await fetch(`kb-mg://lib/hanzi-data/${encodeURIComponent(ch)}.json`)
      if (!r.ok) return null
      return await r.json()
    } catch (e) {
      return null
    }
  }
  function medianPath(pts) {
    // 起笔往回延长 100（笔宽一半），保证起笔处被盖满
    const p = pts.map((q) => [q[0], q[1]])
    if (p.length >= 2) {
      const [a, b] = p
      const dx = a[0] - b[0]
      const dy = a[1] - b[1]
      const L = Math.hypot(dx, dy) || 1
      p[0] = [a[0] + (dx / L) * 100, a[1] + (dy / L) * 100]
    }
    return 'M' + p.map((q) => `${q[0]} ${q[1]}`).join(' L')
  }

  async function hanzi(target, text, opts) {
    const o = Object.assign({ size: 240, color: '#1a1a1a', outline: false, outlineColor: 'rgba(0,0,0,.08)', grid: false, gridColor: '#d9534f', radicalColor: null, gap: null, direction: 'row', x: 0, y: 0, font: '"KaiTi","STKaiti","Noto Serif SC",serif' }, opts)
    const host = $(target)
    if (!host) throw new Error('MGKit.draw.hanzi：找不到容器 ' + target)
    const chars = [...String(text)]
    const gap = o.gap ?? o.size * 0.08
    const inSvg = host instanceof SVGElement
    let wrap
    if (inSvg) wrap = el('g', { class: 'mg-hanzi', transform: `translate(${o.x} ${o.y})` }, host)
    else {
      wrap = document.createElement('div')
      wrap.className = 'mg-hanzi'
      Object.assign(wrap.style, { display: 'flex', flexDirection: o.direction === 'column' ? 'column' : 'row', gap: `${gap}px`, alignItems: 'center' })
      host.appendChild(wrap)
    }
    const datas = await Promise.all(chars.map((c) => (HAN.test(c) ? loadHanzi(c) : Promise.resolve(null))))
    const out = []
    chars.forEach((ch, ci) => {
      const off = ci * (o.size + gap)
      const attrs = { width: o.size, height: o.size, viewBox: '0 0 1024 1024', class: 'mg-hanzi-char' }
      if (inSvg) Object.assign(attrs, o.direction === 'column' ? { x: 0, y: off } : { x: off, y: 0 })
      const svg = el('svg', attrs)
      if (!inSvg) svg.style.overflow = 'visible'
      wrap.appendChild(svg)
      if (o.grid) {
        const gs = { stroke: o.gridColor, 'stroke-width': 6, fill: 'none' }
        el('rect', Object.assign({ x: 3, y: 3, width: 1018, height: 1018 }, gs, { 'stroke-width': 10 }), svg)
        const dash = Object.assign({}, gs, { 'stroke-dasharray': '28 22', opacity: 0.8 })
        el('line', Object.assign({ x1: 512, y1: 0, x2: 512, y2: 1024 }, dash), svg)
        el('line', Object.assign({ x1: 0, y1: 512, x2: 1024, y2: 512 }, dash), svg)
        if (o.grid === 'mi') {
          el('line', Object.assign({ x1: 0, y1: 0, x2: 1024, y2: 1024 }, dash), svg)
          el('line', Object.assign({ x1: 1024, y1: 0, x2: 0, y2: 1024 }, dash), svg)
        }
      }
      const data = datas[ci]
      const entry = { ch, svg, strokes: [], fallback: null }
      if (!data) {
        // 没有笔顺数据的字（标点、字母、生僻字）：用字体写出来，写的时候淡入
        const t = el('text', { x: 512, y: 512, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 820, 'font-family': o.font, fill: o.color }, svg)
        t.textContent = ch
        t.style.opacity = '0'
        entry.fallback = t
        if (ch.trim() && HAN.test(ch)) warnMsg(`MGKit.draw.hanzi：「${ch}」没有笔顺数据，用楷体淡入代替`)
        out.push(entry)
        return
      }
      const g = el('g', { transform: 'translate(0, 900) scale(1, -1)' }, svg)
      const rad = new Set(data.radStrokes || [])
      data.strokes.forEach((d, si) => {
        if (o.outline) el('path', { d, fill: typeof o.outline === 'string' ? o.outline : o.outlineColor }, g)
        const id = nextId('mghz')
        const cp = el('clipPath', { id }, g)
        el('path', { d }, cp)
        const color = o.radicalColor && rad.has(si) ? o.radicalColor : o.color
        const path = el('path', { d: medianPath(data.medians[si]), fill: 'none', stroke: color, 'stroke-width': 200, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'clip-path': `url(#${id})` }, g)
        entry.strokes.push(path)
      })
      out.push(entry)
    })
    // 先藏起来
    const items = []
    for (const c of out) {
      if (c.fallback) continue
      for (const p of c.strokes) items.push(prepOne(p))
    }
    return {
      el: wrap,
      chars: out,
      /** 笔画元素（第 ci 个字的第 si 笔），可以单独改颜色 / 做强调 */
      stroke: (ci, si) => (out[ci] && out[ci].strokes[si]) || null,
      /**
       * 按笔顺写出来。speed 1 ≈ 书写速度（每笔 0.25–0.6 秒，按长度）；strokeGap 笔画间停顿；charGap 字间停顿。返回写完的时间点
       */
      write(tl, wopts) {
        const w = Object.assign({ at: 0, speed: 1, strokeGap: 0.08, charGap: 0.22, ease: 'power1.inOut', pen: null }, wopts)
        const list = []
        let t = 0
        out.forEach((c, ci) => {
          if (ci > 0) t += w.charGap / w.speed
          if (c.fallback) {
            list.push({ fallback: c.fallback, s: t, d: 0.3 / w.speed })
            t += 0.3 / w.speed
            return
          }
          c.strokes.forEach((p, si) => {
            const it = p.__mgDraw
            const d = Math.min(0.62, Math.max(0.22, it.L / 1500)) / w.speed
            list.push({ it, s: t, d })
            t += d + (si < c.strokes.length - 1 ? w.strokeGap / w.speed : 0)
          })
        })
        const ease = G().parseEase(w.ease)
        const { lead, start, begin } = penTiming(w.pen, tl, w.at)
        const trail = w.pen ? 0.4 : 0
        const total = t
        const proxy = { t: 0 }
        tl.to(proxy, {
          t: lead + total + trail,
          duration: lead + total + trail,
          ease: 'none',
          immediateRender: false,
          onUpdate: () => {
            const now = proxy.t - lead
            let active = null
            for (const x of list) {
              const k = clamp01((now - x.s) / x.d)
              if (x.fallback) x.fallback.style.opacity = String(k)
              else {
                const e = k <= 0 ? 0 : k >= 1 ? 1 : ease(k)
                setStroke(x.it, e)
                if (k > 0 && k < 1) active = { x, e }
              }
            }
            if (w.pen) {
              const strokes = list.filter((x) => x.it)
              if (!strokes.length) return
              if (now < 0) {
                const p0 = pagePoint(strokes[0].it, 0)
                const k = clamp01((now + lead) / lead)
                w.pen.place(p0.x + (1 - k) * 140, p0.y + (1 - k) * 180, k)
              } else if (active) {
                const p = pagePoint(active.x.it, active.x.it.L * active.e)
                w.pen.place(p.x, p.y, 1, true)
              } else if (now >= total) {
                const pl = pagePoint(strokes[strokes.length - 1].it, strokes[strokes.length - 1].it.L)
                const k = clamp01((now - total) / trail)
                w.pen.place(pl.x + k * 160, pl.y + k * 200, 1 - k)
              } else {
                // 笔画之间：在上一笔终点和下一笔起点之间移动
                const next = strokes.find((x) => x.s > now)
                const prev = [...strokes].reverse().find((x) => x.s + x.d <= now)
                if (next && prev) {
                  const a = pagePoint(prev.it, prev.it.L)
                  const b = pagePoint(next.it, 0)
                  const k = clamp01((now - (prev.s + prev.d)) / Math.max(0.01, next.s - (prev.s + prev.d)))
                  const s = k * k * (3 - 2 * k)
                  w.pen.place(a.x + (b.x - a.x) * s, a.y + (b.y - a.y) * s - Math.sin(Math.PI * s) * 12, 1)
                }
              }
            }
          }
        }, start)
        if (w.pen) w.pen.__busy = { tl, from: begin, until: begin + total + trail }
        return begin + total
      },
      /** 不写，直接出现（淡入） */
      show(tl, sopts) {
        const s = Object.assign({ at: 0, duration: 0.4 }, sopts)
        const proxy = { k: 0 }
        tl.to(proxy, {
          k: 1,
          duration: s.duration,
          immediateRender: false,
          onUpdate: () => {
            for (const c of out) {
              if (c.fallback) c.fallback.style.opacity = String(proxy.k)
              for (const p of c.strokes) {
                setStroke(p.__mgDraw, proxy.k > 0 ? 1 : 0)
                p.style.opacity = String(proxy.k)
              }
            }
          }
        }, s.at)
        return s.at + s.duration
      }
    }
  }

  // ── 图标（Tabler Icons，线条风，适合逐笔画出） ──────────────────────
  const iconCache = new Map()
  async function icon(name, opts) {
    const o = Object.assign({ size: 96, color: 'currentColor', stroke: 2, filled: false, parent: null, x: null, y: null }, opts)
    const key = (o.filled ? 'filled/' : 'outline/') + name
    if (!iconCache.has(key)) {
      iconCache.set(
        key,
        fetch(`kb-mg://lib/icons/icons/${key}.svg`).then(async (r) => {
          if (!r.ok) throw new Error(`没有图标「${name}」${o.filled ? '（实心版）' : ''}：用 mg_reference topic=icons query=关键词 查名字（英文）`)
          return r.text()
        })
      )
    }
    const text = await iconCache.get(key)
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml')
    const svg = document.importNode(doc.documentElement, true)
    svg.removeAttribute('class')
    svg.setAttribute('width', o.size)
    svg.setAttribute('height', o.size)
    if (o.filled) svg.setAttribute('fill', o.color)
    else {
      svg.setAttribute('stroke', o.color)
      svg.setAttribute('stroke-width', o.stroke)
    }
    // 第一条是 24×24 的透明占位框，去掉（否则会被当成一笔来画）
    for (const p of svg.querySelectorAll('path[stroke="none"]')) p.remove()
    if (o.x !== null) svg.setAttribute('x', o.x)
    if (o.y !== null) svg.setAttribute('y', o.y)
    svg.style.overflow = 'visible'
    const parent = o.parent ? $(o.parent) : null
    if (parent) parent.appendChild(svg)
    return svg
  }

  // ── 质感 / 抖动 ─────────────────────────────────────────────────────
  let defsSvg = null
  function defs() {
    if (defsSvg && defsSvg.isConnected) return defsSvg.firstChild
    defsSvg = el('svg', { width: 0, height: 0, 'aria-hidden': 'true' })
    Object.assign(defsSvg.style, { position: 'absolute', width: '0', height: '0', overflow: 'hidden' })
    el('defs', {}, defsSvg)
    document.body.appendChild(defsSvg)
    return defsSvg.firstChild
  }
  function applyFilter(node, id) {
    if (node instanceof SVGElement && node.tagName.toLowerCase() !== 'svg') node.setAttribute('filter', `url(#${id})`)
    else node.style.filter = `url(#${id})`
  }
  /** 线条抖动（手绘动画的「沸腾线」）：每 every 帧换一次噪声 */
  function boil(target, opts) {
    const o = Object.assign({ scale: 3, frequency: 0.03, every: 3, octaves: 2, variants: 6 }, opts)
    const id = nextId('mgboil')
    const f = el('filter', { id, x: '-5%', y: '-5%', width: '110%', height: '110%' }, defs())
    const turb = el('feTurbulence', { type: 'fractalNoise', baseFrequency: o.frequency, numOctaves: o.octaves, seed: 1, result: 'n' }, f)
    el('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: o.scale, xChannelSelector: 'R', yChannelSelector: 'G' }, f)
    for (const n of toList(target)) applyFilter(n, id)
    let last = -1
    MG.onFrame((t, frame) => {
      const s = 1 + (Math.floor(frame / o.every) % o.variants)
      if (s !== last) {
        last = s
        turb.setAttribute('seed', s)
      }
    })
    return { id, filter: f }
  }
  /** 粉笔 / 铅笔 / 蜡笔质感（线条边缘有颗粒、断续） */
  function texture(target, kind, opts) {
    // holes：挖空的比例（0..0.6）
    const presets = {
      chalk: { freq: 0.9, holes: 0.3, disp: 1.6, alpha: 1 },
      pencil: { freq: 1.4, holes: 0.25, disp: 0.8, alpha: 0.85 },
      crayon: { freq: 0.55, holes: 0.35, disp: 2.2, alpha: 1 }
    }
    const p = Object.assign({}, presets[kind] || presets.chalk, opts)
    const id = nextId('mgtex')
    const f = el('filter', { id, x: '-5%', y: '-5%', width: '110%', height: '110%' }, defs())
    el('feTurbulence', { type: 'fractalNoise', baseFrequency: p.freq, numOctaves: 2, seed: 3, result: 'grain' }, f)
    // 噪声的 alpha 通道（均值 0.5 左右）→ 遮罩：高于门槛 th 的地方挖空；斜率 8 让边缘不至于太硬
    const th = 0.5 + (0.5 - p.holes) * 0.4
    el('feColorMatrix', { in: 'grain', type: 'matrix', values: `0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -8 ${(8 * th + 0.5).toFixed(3)}`, result: 'mask' }, f)
    el('feDisplacementMap', { in: 'SourceGraphic', in2: 'grain', scale: p.disp, xChannelSelector: 'R', yChannelSelector: 'G', result: 'd' }, f)
    el('feComposite', { in: 'd', in2: 'mask', operator: 'in', result: 'c' }, f)
    el('feComponentTransfer', { in: 'c' }, f).appendChild(el('feFuncA', { type: 'linear', slope: p.alpha }))
    for (const n of toList(target)) applyFilter(n, id)
    return { id, filter: f }
  }

  // ── 背景：纸 / 黑板 / 白板 ─────────────────────────────────────────
  function backdrop(parent, css, grain, blend) {
    const host = $(parent) || document.body
    const d = document.createElement('div')
    d.className = 'mg-backdrop'
    // z-index -1：画在 body 背景之上、所有内容（不管有没有定位）之下
    Object.assign(d.style, { position: 'absolute', left: '0', top: '0', width: `${W()}px`, height: `${H()}px`, zIndex: '-1', pointerEvents: 'none' }, css)
    if (grain > 0) {
      const id = nextId('mggrain')
      d.innerHTML = `<svg width="100%" height="100%" style="position:absolute;inset:0;mix-blend-mode:${blend};opacity:${grain}"><filter id="${id}"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" seed="11"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#${id})"/></svg>`
    }
    host.insertBefore(d, host.firstChild)
    return d
  }
  function paper(parent, opts) {
    const o = Object.assign({ color: '#f3eee3', grain: 0.1, pattern: 'none', patternColor: 'rgba(60,80,120,.16)', size: 48, vignette: true }, opts)
    const layers = []
    if (o.pattern === 'grid') layers.push(`linear-gradient(${o.patternColor} 1.5px, transparent 1.5px) 0 0 / ${o.size}px ${o.size}px`, `linear-gradient(90deg, ${o.patternColor} 1.5px, transparent 1.5px) 0 0 / ${o.size}px ${o.size}px`)
    if (o.pattern === 'dots') layers.push(`radial-gradient(${o.patternColor} 2.2px, transparent 2.6px) 0 0 / ${o.size}px ${o.size}px`)
    if (o.pattern === 'ruled') layers.push(`linear-gradient(transparent ${o.size - 2}px, ${o.patternColor} ${o.size - 2}px) 0 0 / 100% ${o.size}px`)
    if (o.vignette) layers.push('radial-gradient(ellipse at 50% 45%, rgba(255,255,255,.35), rgba(0,0,0,.10) 100%)')
    layers.push(o.color)
    return backdrop(parent, { background: layers.join(', ') }, o.grain, 'multiply')
  }
  function board(parent, opts) {
    const o = Object.assign({ type: 'black', grain: null, frame: false }, opts)
    const bg = {
      black: 'radial-gradient(ellipse at 50% 40%, #3a4040, #1f2323 75%, #171a1a)',
      green: 'radial-gradient(ellipse at 50% 40%, #2f5a45, #1e3d2f 75%, #173226)',
      white: 'radial-gradient(ellipse at 50% 40%, #ffffff, #f1f3f5 70%, #e3e7eb)'
    }[o.type] || o.type
    const css = { background: bg }
    if (o.frame) css.boxShadow = 'inset 0 0 0 18px #8a5a33, inset 0 0 0 22px #5e3b1f'
    return backdrop(parent, css, o.grain ?? (o.type === 'white' ? 0.05 : 0.16), o.type === 'white' ? 'multiply' : 'screen')
  }

  // ── 对话 / 想法气泡 ────────────────────────────────────────────────
  function bubble(target, opts) {
    const o = Object.assign({ x: 0, y: 0, w: 360, h: 150, r: 26, tail: null, text: '', size: 38, color: '#1d1a17', fill: '#ffffff', stroke: '#1d1a17', strokeWidth: 3.5, rough: true, think: false, font: '"Noto Sans SC","Microsoft YaHei",sans-serif', weight: 700, seed: 3 }, opts)
    const svg = $(target)
    const g = el('g', { class: 'mg-bubble' }, svg)
    const { x, y, w, h, r } = o
    const tail = o.tail || [x + w * 0.25, y + h + 50]
    let shape
    if (o.think) {
      // 云朵 + 一串小圆
      const bumps = []
      const n = Math.max(7, Math.round((w + h) / 70))
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        bumps.push([x + w / 2 + Math.cos(a) * w * 0.46, y + h / 2 + Math.sin(a) * h * 0.42])
      }
      let d = ''
      bumps.forEach((p, i) => {
        const q = bumps[(i + 1) % n]
        const mx = (p[0] + q[0]) / 2
        const my = (p[1] + q[1]) / 2
        const ox = mx - (x + w / 2)
        const oy = my - (y + h / 2)
        const L = Math.hypot(ox, oy) || 1
        const cx = mx + (ox / L) * Math.min(w, h) * 0.22
        const cy = my + (oy / L) * Math.min(w, h) * 0.22
        d += (i === 0 ? `M${p[0]} ${p[1]}` : '') + ` Q${cx} ${cy} ${q[0]} ${q[1]}`
      })
      shape = d + ' Z'
      const dir = [tail[0] - (x + w / 2), tail[1] - (y + h / 2)]
      for (let i = 0; i < 3; i++) {
        const k = 0.62 + i * 0.16
        const rr = (12 - i * 3.2) * (o.size / 38)
        const cx = x + w / 2 + dir[0] * k
        const cy = y + h / 2 + dir[1] * k
        g.appendChild(o.rough && window.rough ? R().svg(svg).circle(cx, cy, rr * 2, { fill: o.fill, fillStyle: 'solid', stroke: o.stroke, strokeWidth: o.strokeWidth * 0.8, roughness: 0.8, seed: o.seed + i }) : el('circle', { cx, cy, r: rr, fill: o.fill, stroke: o.stroke, 'stroke-width': o.strokeWidth }))
      }
    } else {
      // 圆角矩形 + 尾巴（尾巴从离尾尖最近的一条边伸出去）
      const bx = Math.min(Math.max(tail[0], x + r + 30), x + w - r - 30)
      const below = tail[1] > y + h
      const above = tail[1] < y
      const tw = Math.min(46, w * 0.18)
      if (below) {
        shape = `M${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${bx + tw / 2} L${tail[0]} ${tail[1]} L${bx - tw / 2} ${y + h} H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${y + r} Q${x} ${y} ${x + r} ${y} Z`
      } else if (above) {
        shape = `M${x + r} ${y} H${bx - tw / 2} L${tail[0]} ${tail[1]} L${bx + tw / 2} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${y + r} Q${x} ${y} ${x + r} ${y} Z`
      } else {
        const by = Math.min(Math.max(tail[1], y + r + 20), y + h - r - 20)
        const th = Math.min(40, h * 0.3)
        shape = tail[0] < x
          ? `M${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${by + th / 2} L${tail[0]} ${tail[1]} L${x} ${by - th / 2} V${y + r} Q${x} ${y} ${x + r} ${y} Z`
          : `M${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${by - th / 2} L${tail[0]} ${tail[1]} L${x + w} ${by + th / 2} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${y + r} Q${x} ${y} ${x + r} ${y} Z`
      }
    }
    const body = o.rough && window.rough
      ? R().svg(svg).path(shape, { fill: o.fill, fillStyle: 'solid', stroke: o.stroke, strokeWidth: o.strokeWidth, roughness: 0.9, seed: o.seed })
      : el('path', { d: shape, fill: o.fill, stroke: o.stroke, 'stroke-width': o.strokeWidth, 'stroke-linejoin': 'round' })
    g.insertBefore(body, g.firstChild)
    const text = el('text', { x: x + w / 2, y: y + h / 2, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': o.size, 'font-weight': o.weight, 'font-family': o.font, fill: o.color }, g)
    text.textContent = o.text
    g.text = text
    g.body = body
    return g
  }

  // ── 手写字（逐字从左往右擦出；配手写体 / 楷体） ────────────────────
  function writeText(tl, target, opts) {
    const o = Object.assign({ at: 0, duration: 1.2, ease: 'none', pen: null, penExit: true }, opts)
    const node = $(target)
    if (!node) throw new Error('MGKit.draw.writeText：找不到元素 ' + target)
    if (!node.__mgChars) {
      const text = node.textContent
      node.textContent = ''
      node.__mgChars = [...text].map((c) => {
        const s = document.createElement('span')
        s.textContent = c
        s.style.display = 'inline-block'
        if (c === ' ') s.style.whiteSpace = 'pre'
        s.style.clipPath = 'inset(-20% 100% -20% 0)'
        node.appendChild(s)
        return s
      })
    }
    const spans = node.__mgChars
    const { lead, start, begin } = penTiming(o.pen, tl, o.at)
    const trail = o.pen && o.penExit ? 0.4 : 0
    const proxy = { t: 0 }
    const ease = G().parseEase(o.ease)
    let rects = null
    const chainFrom = o.pen ? o.pen.__chain || null : null
    if (o.pen) {
      o.pen.__chain = o.penExit
        ? null
        : () => {
          const r = spans[spans.length - 1].getBoundingClientRect()
          return { x: r.right, y: r.top + r.height * 0.7 }
        }
    }
    tl.to(proxy, {
      t: lead + o.duration + trail,
      duration: lead + o.duration + trail,
      ease: 'none',
      immediateRender: false,
      onUpdate: () => {
        if (!rects) rects = spans.map((s) => s.getBoundingClientRect())
        const now = proxy.t - lead
        const k = ease(clamp01(now / o.duration))
        const pos = k * spans.length
        spans.forEach((s, i) => {
          const f = clamp01(pos - i)
          s.style.clipPath = f >= 1 ? 'none' : `inset(-20% ${(100 * (1 - f)).toFixed(2)}% -20% 0)`
        })
        if (o.pen) {
          if (now < 0) {
            const r = rects[0]
            const kk = clamp01((now + lead) / lead)
            if (chainFrom) {
              const a = chainFrom()
              const bx = r.left
              const by = r.top + r.height * 0.7
              o.pen.place(a.x + (bx - a.x) * kk, a.y + (by - a.y) * kk - Math.sin(Math.PI * kk) * 16, 1)
            } else o.pen.place(r.left + (1 - kk) * 140, r.top + r.height * 0.7 + (1 - kk) * 180, kk)
          } else if (now > o.duration) {
            const r = rects[rects.length - 1]
            if (!o.penExit) return o.pen.place(r.right, r.top + r.height * 0.7, 1)
            const kk = clamp01((now - o.duration) / trail)
            o.pen.place(r.right + kk * 160, r.top + r.height * 0.7 + kk * 200, 1 - kk)
          } else {
            const i = Math.min(spans.length - 1, Math.floor(pos))
            const f = pos - i
            const r = rects[i]
            // 笔尖在当前字里上下画圈，像在写
            const x = r.left + r.width * f
            const y = r.top + r.height * (0.55 + 0.25 * Math.sin(f * Math.PI * 4))
            o.pen.place(x, y, 1, true)
          }
        }
      }
    }, start)
    if (o.pen) o.pen.__busy = { tl, from: begin, until: begin + o.duration + trail }
    return begin + o.duration
  }

  K.draw = {
    drawIn,
    drawOut,
    prep: (targets) => prep(targets).map((it) => it.node),
    pen: (opts) => new Pen(opts),
    rough: roughKit,
    bracePath,
    mark,
    hanzi,
    icon,
    icons: (names, opts) => Promise.all(names.map((n) => icon(n, opts))),
    boil,
    texture,
    paper,
    board,
    bubble,
    writeText
  }
})()
