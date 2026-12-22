/* studio-fx.js —— MGStudio 画面小工具（纸纹 / 颗粒 / 暗角 / 光晕 / 点阵 / 网格 / 山水 / 等高线 / 星点 / HUD / 时间码 / 半调）
 * 与主题转场（ink 水墨晕开、glitch 故障切、light-leak 漏光、shutter 快门、slice 斜切、page 翻页盖过）、额外镜头运动（handheld、orbit）。
 * 约定见 STUDIO-CONTRACT.md：载入时只注册，不碰 DOM；纹理只画一次，动画只动 transform / opacity。
 */
(function () {
  const S = window.MGStudio
  if (!S || S.parts['studio-fx']) return
  S.part('studio-fx')
  const U = S.util
  const FX = (S.fx = S.fx || {})
  let uid = 0
  const nextId = (p) => `mgs-${p}-${++uid}`
  const full = (parent, cls, style) => U.mk('div', cls || '', parent, Object.assign({ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', pointerEvents: 'none' }, style || {}))
  const svgBox = (parent, cls, W, H, style) => {
    const box = full(parent, cls, style)
    const svg = U.svg('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', height: '100%', preserveAspectRatio: 'none' }, box)
    return { box, svg, defs: U.svg('defs', {}, svg) }
  }
  /** 闭合平滑曲线（Catmull-Rom → 三次贝塞尔） */
  function closedSmooth(pts) {
    const n = pts.length
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n]
      const p1 = pts[i]
      const p2 = pts[(i + 1) % n]
      const p3 = pts[(i + 2) % n]
      const c1x = p1[0] + (p2[0] - p0[0]) / 6
      const c1y = p1[1] + (p2[1] - p0[1]) / 6
      const c2x = p2[0] - (p3[0] - p1[0]) / 6
      const c2y = p2[1] - (p3[1] - p1[1]) / 6
      d += `C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`
    }
    return d + 'Z'
  }
  /** 开放平滑曲线（过所有点） */
  function openSmooth(pts) {
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)]
      const p1 = pts[i]
      const p2 = pts[i + 1]
      const p3 = pts[Math.min(pts.length - 1, i + 2)]
      d += `C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`
    }
    return d
  }
  /** 平滑的一维「噪声」：几路相位随机的正弦叠加，确定性 */
  function wave(seed, k, x) {
    let v = 0
    for (let j = 1; j <= 3; j++) v += Math.sin(x * j * 1.7 + U.rand01(seed, k * 13 + j, 91) * 6.283) / j
    return v / 1.83
  }
  FX.closedSmooth = closedSmooth
  FX.openSmooth = openSmooth
  FX.wave = wave

  /** 颗粒 / 胶片噪点：SVG 噪声只栅格化一次；animate = 每两帧跳一下位置（胶片感） */
  FX.grain = function (ctx, parent, o) {
    o = o || {}
    const { box, svg, defs } = svgBox(parent, 'mgs-fx-grain', ctx.W, ctx.H, { opacity: o.opacity != null ? o.opacity : 0.14, mixBlendMode: o.blend || 'multiply' })
    const id = nextId('grain')
    const f = U.svg('filter', { id, x: 0, y: 0, width: '100%', height: '100%', filterUnits: 'userSpaceOnUse' }, defs)
    U.svg('feTurbulence', { type: 'fractalNoise', baseFrequency: o.freq || 0.85, numOctaves: o.octaves || 2, seed: (ctx.seed % 997) + 1, stitchTiles: 'stitch' }, f)
    U.svg('feColorMatrix', { type: 'saturate', values: 0 }, f)
    U.svg('rect', { x: -40, y: -40, width: ctx.W + 80, height: ctx.H + 80, filter: `url(#${id})` }, svg)
    if (o.animate) U.css(box, { left: -20, top: -20, width: ctx.W + 40, height: ctx.H + 40 })
    return {
      el: box,
      hold(tl, s, e) {
        if (!o.animate) return
        const step = 2 / 30
        const n = Math.min(900, Math.floor((e - s) / step))
        const kf = []
        for (let i = 0; i < n; i++) kf.push({ x: (U.rand01(ctx.seed, i, 3) - 0.5) * 30, y: (U.rand01(ctx.seed, i, 4) - 0.5) * 30, duration: step, ease: 'steps(1)' })
        if (kf.length) tl.to(box, { keyframes: kf }, s)
      }
    }
  }
  /** 宣纸 / 旧纸：细颗粒 + 横向纤维 + 几块淡水渍 + 发黄暗角 */
  FX.paper = function (ctx, parent, o) {
    o = o || {}
    const box = full(parent, 'mgs-fx-paper')
    FX.grain(ctx, box, { freq: 0.9, octaves: 3, opacity: o.grain != null ? o.grain : 0.22, blend: 'multiply' })
    const { svg, defs } = svgBox(box, 'mgs-fx-fibre', ctx.W, ctx.H, { opacity: o.fibre != null ? o.fibre : 0.16, mixBlendMode: 'multiply' })
    const id = nextId('fibre')
    const f = U.svg('filter', { id, x: 0, y: 0, width: '100%', height: '100%', filterUnits: 'userSpaceOnUse' }, defs)
    U.svg('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.0035 0.09', numOctaves: 3, seed: (ctx.seed % 991) + 5 }, f)
    U.svg('feColorMatrix', { type: 'saturate', values: 0 }, f)
    U.svg('rect', { width: ctx.W, height: ctx.H, filter: `url(#${id})` }, svg)
    const stains = o.stains != null ? o.stains : 3
    for (let i = 0; i < stains; i++) {
      const r = Math.max(ctx.W, ctx.H) * (0.18 + 0.2 * U.rand01(ctx.seed, i, 7))
      U.mk('div', 'mgs-fx-stain', box, {
        position: 'absolute',
        left: ctx.W * U.rand01(ctx.seed, i, 8) - r,
        top: ctx.H * U.rand01(ctx.seed, i, 9) - r,
        width: r * 2,
        height: r * 2,
        borderRadius: '50%',
        background: `radial-gradient(closest-side, ${o.stain || 'color-mix(in srgb, var(--accent3) 16%, transparent)'}, transparent)`,
        mixBlendMode: 'multiply'
      })
    }
    FX.vignette(ctx, box, { color: o.edge || 'color-mix(in srgb, var(--accent3) 34%, transparent)', inner: 50, blend: 'multiply' })
    return { el: box }
  }
  FX.vignette = function (ctx, parent, o) {
    o = o || {}
    return full(parent, 'mgs-fx-vignette', {
      background: `radial-gradient(ellipse ${o.shape || '78% 72%'} at 50% ${o.y || '46%'}, transparent ${o.inner != null ? o.inner : 55}%, ${o.color || 'color-mix(in srgb, var(--fg) 24%, transparent)'} 100%)`,
      opacity: o.opacity != null ? o.opacity : 1,
      mixBlendMode: o.blend || 'normal'
    })
  }
  /** 径向光晕（x / y / r 是画面比例；r 相对长边） */
  FX.glow = function (ctx, parent, o) {
    o = o || {}
    const r = (o.r || 0.45) * Math.max(ctx.W, ctx.H)
    return U.mk('div', 'mgs-fx-glow', parent, {
      position: 'absolute',
      left: (o.x != null ? o.x : 0.5) * ctx.W - r,
      top: (o.y != null ? o.y : 0.5) * ctx.H - r,
      width: r * 2,
      height: r * 2,
      borderRadius: '50%',
      background: `radial-gradient(closest-side, ${o.color || 'color-mix(in srgb, var(--accent) 24%, transparent)'}, transparent)`,
      opacity: o.opacity != null ? o.opacity : 1,
      mixBlendMode: o.blend || 'normal',
      pointerEvents: 'none'
    })
  }
  FX.dotGrid = function (ctx, parent, o) {
    o = o || {}
    const g = (o.gap || 3.2) * ctx.u
    const dot = o.dot || Math.max(1.2, ctx.u * 0.13)
    const mask = o.mask === false ? 'none' : o.mask || 'radial-gradient(ellipse at 50% 45%, #000 25%, transparent 80%)'
    return full(parent, 'mgs-fx-dots', {
      backgroundImage: `radial-gradient(${o.color || 'color-mix(in srgb, var(--fg) 22%, transparent)'} ${dot}px, transparent ${dot + 0.6}px)`,
      backgroundSize: `${g}px ${g}px`,
      backgroundPosition: `${g / 2}px ${g / 2}px`,
      opacity: o.opacity != null ? o.opacity : 0.6,
      webkitMaskImage: mask,
      maskImage: mask
    })
  }
  FX.lineGrid = function (ctx, parent, o) {
    o = o || {}
    const cell = (o.cell || 8) * ctx.u
    const c = o.color || 'color-mix(in srgb, var(--fg) 7%, transparent)'
    const w = o.width || 1
    const mask = o.mask === false ? 'none' : o.mask || 'linear-gradient(to bottom, #000 0%, #000 70%, transparent 100%)'
    return full(parent, 'mgs-fx-grid', {
      backgroundImage: `linear-gradient(to right, ${c} ${w}px, transparent ${w}px), linear-gradient(to bottom, ${c} ${w}px, transparent ${w}px)`,
      backgroundSize: `${cell}px ${cell}px`,
      opacity: o.opacity != null ? o.opacity : 1,
      webkitMaskImage: mask,
      maskImage: mask
    })
  }
  FX.scanlines = function (ctx, parent, o) {
    o = o || {}
    return full(parent, 'mgs-fx-scan', { backgroundImage: `repeating-linear-gradient(to bottom, ${o.color || 'rgba(255,255,255,0.035)'} 0px, ${o.color || 'rgba(255,255,255,0.035)'} 1px, transparent 1px, transparent ${o.gap || 4}px)`, opacity: o.opacity != null ? o.opacity : 1 })
  }
  FX.halftone = function (ctx, parent, o) {
    o = o || {}
    const g = (o.gap || 1.4) * ctx.u
    const mask = o.mask || 'linear-gradient(135deg, #000 0%, transparent 65%)'
    return full(parent, 'mgs-fx-halftone', {
      backgroundImage: `radial-gradient(${o.color || 'var(--accent)'} ${g * 0.32}px, transparent ${g * 0.36}px)`,
      backgroundSize: `${g}px ${g}px`,
      opacity: o.opacity != null ? o.opacity : 0.35,
      mixBlendMode: o.blend || 'multiply',
      webkitMaskImage: mask,
      maskImage: mask
    })
  }
  /** 水墨远山：几层山脊，越远越淡越虚，山脚化进雾里 */
  FX.mountains = function (ctx, parent, o) {
    o = o || {}
    const W = ctx.W
    const H = ctx.H
    const n = o.layers || 3
    const { box, svg, defs } = svgBox(parent, 'mgs-fx-mountains', W, H, { opacity: o.opacity != null ? o.opacity : 1 })
    const groups = []
    for (let i = 0; i < n; i++) {
      const far = n > 1 ? (n - 1 - i) / (n - 1) : 0
      const base = H * (o.base != null ? o.base : 0.8) - far * H * 0.13
      const amp = H * (o.amp != null ? o.amp : 0.2) * (0.7 + 0.5 * (1 - far))
      const gid = nextId('mtn')
      const lg = U.svg('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 }, defs)
      const top = (o.strength != null ? o.strength : 0.34) * (1 - far * 0.55)
      U.svg('stop', { offset: '0%', style: `stop-color:${o.color || 'var(--fg)'};stop-opacity:${top.toFixed(3)}` }, lg)
      U.svg('stop', { offset: '55%', style: `stop-color:${o.color || 'var(--fg)'};stop-opacity:${(top * 0.35).toFixed(3)}` }, lg)
      U.svg('stop', { offset: '100%', style: `stop-color:${o.color || 'var(--fg)'};stop-opacity:0` }, lg)
      const pts = []
      const cnt = 18
      for (let k = 0; k <= cnt; k++) {
        const x = (k / cnt) * W * 1.1 - W * 0.05
        const ridge = Math.pow(0.5 + 0.5 * wave(ctx.seed, i * 7 + 3, (k / cnt) * (2.2 + i * 0.9)), 1.5)
        const y = base - amp * (0.25 + 0.75 * ridge) - amp * 0.18 * U.rand01(ctx.seed, i * 50 + k, 2)
        pts.push([x, y])
      }
      const g = U.svg('g', {}, svg)
      const d = openSmooth(pts) + `L${(W * 1.05).toFixed(1)} ${H}L${(-W * 0.05).toFixed(1)} ${H}Z`
      const path = U.svg('path', { d, fill: `url(#${gid})` }, g)
      if (far > 0.3) {
        const bid = nextId('mblur')
        const bf = U.svg('filter', { id: bid, x: '-5%', y: '-5%', width: '110%', height: '110%' }, defs)
        U.svg('feGaussianBlur', { stdDeviation: (1.5 + far * 4).toFixed(1) }, bf)
        path.setAttribute('filter', `url(#${bid})`)
      }
      groups.push({ g, far })
    }
    return {
      el: box,
      hold(tl, s, e) {
        for (const L of groups) tl.fromTo(L.g, { x: 0 }, { x: -ctx.W * 0.02 * (1.2 - L.far), duration: e - s, ease: 'none' }, s)
      }
    }
  }
  /** 等高线 / 地形纹（暗场纪录片） */
  FX.topo = function (ctx, parent, o) {
    o = o || {}
    const W = ctx.W
    const H = ctx.H
    const { box, svg } = svgBox(parent, 'mgs-fx-topo', W, H, { opacity: o.opacity != null ? o.opacity : 0.16 })
    const centers = o.centers || [
      [0.78, 0.3],
      [0.16, 0.82]
    ]
    const g = U.svg('g', { fill: 'none', style: `stroke:${o.color || 'var(--accent)'}`, 'stroke-width': Math.max(1, ctx.u * 0.1) }, svg)
    centers.forEach((c, ci) => {
      const rings = o.rings || 9
      for (let k = 1; k <= rings; k++) {
        const r = Math.min(W, H) * 0.07 * k
        const pts = []
        for (let i = 0; i < 40; i++) {
          const a = (i / 40) * Math.PI * 2
          const wob = 1 + 0.16 * wave(ctx.seed, ci * 31 + k, a * 1.3) + 0.05 * k * 0.1
          pts.push([c[0] * W + Math.cos(a) * r * wob * 1.25, c[1] * H + Math.sin(a) * r * wob])
        }
        U.svg('path', { d: closedSmooth(pts), opacity: (1 - k / (rings + 2)).toFixed(2) }, g)
      }
    })
    return {
      el: box,
      hold(tl, s, e) {
        tl.fromTo(g, { rotation: 0, transformOrigin: '50% 50%', scale: 1 }, { rotation: 3, scale: 1.04, duration: e - s, ease: 'none', transformOrigin: '50% 50%' }, s)
      }
    }
  }
  FX.stars = function (ctx, parent, o) {
    o = o || {}
    const box = full(parent, 'mgs-fx-stars', { opacity: o.opacity != null ? o.opacity : 0.8 })
    const n = o.count || 70
    const tw = []
    for (let i = 0; i < n; i++) {
      const sz = Math.max(1, ctx.u * (0.08 + 0.22 * Math.pow(U.rand01(ctx.seed, i, 41), 3)))
      const el = U.mk('div', '', box, { position: 'absolute', left: ctx.W * U.rand01(ctx.seed, i, 42), top: ctx.H * U.rand01(ctx.seed, i, 43) * (o.band || 1), width: sz, height: sz, borderRadius: '50%', background: o.color || 'var(--fg)', opacity: 0.25 + 0.6 * U.rand01(ctx.seed, i, 44) })
      if (i % 5 === 0) tw.push(el)
    }
    return {
      el: box,
      hold(tl, s, e) {
        tw.forEach((el, i) => tl.fromTo(el, { opacity: 0.2 }, { opacity: 0.95, duration: 1.2 + (i % 3) * 0.4, ease: 'sine.inOut', repeat: Math.max(1, Math.floor((e - s) / 1.4)), yoyo: true }, s + (i % 4) * 0.3))
      }
    }
  }
  /** 四角取景框标记 */
  FX.hudCorners = function (ctx, parent, o) {
    o = o || {}
    const inset = o.inset != null ? o.inset : ctx.u * 3
    const len = o.len || ctx.u * 3.4
    const w = o.width || Math.max(2, Math.round(ctx.u * 0.22))
    const c = o.color || 'var(--accent)'
    const els = []
    for (const [h, v] of [
      ['left', 'top'],
      ['right', 'top'],
      ['left', 'bottom'],
      ['right', 'bottom']
    ]) {
      const el = U.mk('div', 'mgs-fx-corner', parent, { position: 'absolute', [h]: inset, [v]: inset, width: len, height: len, pointerEvents: 'none', opacity: o.opacity != null ? o.opacity : 0.85 })
      el.style['border' + (v === 'top' ? 'Top' : 'Bottom')] = `${w}px solid ${c}`
      el.style['border' + (h === 'left' ? 'Left' : 'Right')] = `${w}px solid ${c}`
      els.push(el)
    }
    return { els }
  }
  /** 跑动的时间码（按时间线推算，确定性） */
  FX.timecode = function (ctx, parent, o) {
    o = o || {}
    const fps = (window.MG && MG.config && MG.config.fps) || 30
    const el = U.mk('div', 'mgs-fx-tc', parent, {
      position: 'absolute',
      right: o.right != null ? o.right : ctx.u * 3.6,
      top: o.top != null ? o.top : ctx.u * 3.4,
      fontFamily: ctx.font('mono'),
      fontSize: Math.round(ctx.size('label') * 0.78),
      letterSpacing: '0.12em',
      color: o.color || 'var(--muted)',
      opacity: 0.85,
      pointerEvents: 'none'
    })
    const fmt = (t) => {
      const f = Math.floor(t * fps + 1e-6)
      const pad = (n) => String(n).padStart(2, '0')
      return `${o.prefix != null ? o.prefix : 'TC '}${pad(Math.floor(f / (fps * 3600)))}:${pad(Math.floor(f / (fps * 60)) % 60)}:${pad(Math.floor(f / fps) % 60)}:${pad(f % fps)}`
    }
    el.textContent = fmt(0)
    return {
      el,
      hold(tl, s, e) {
        const p = { t: s }
        tl.fromTo(p, { t: s }, { t: e, duration: e - s, ease: 'none', onUpdate: () => (el.textContent = fmt(p.t)) }, s)
      }
    }
  }
  /** 墨点（装饰）：几滴墨 + 飞白 */
  FX.inkSplash = function (ctx, parent, o) {
    o = o || {}
    const r = (o.r || 0.08) * Math.min(ctx.W, ctx.H)
    const cx = (o.x != null ? o.x : 0.85) * ctx.W
    const cy = (o.y != null ? o.y : 0.2) * ctx.H
    const { box, svg } = svgBox(parent, 'mgs-fx-ink', ctx.W, ctx.H, { opacity: o.opacity != null ? o.opacity : 0.12 })
    const k0 = o.k || 0
    for (let b = 0; b < 5; b++) {
      const rr = r * (b === 0 ? 1 : 0.12 + 0.2 * U.rand01(ctx.seed, k0 * 9 + b, 61))
      const ang = U.rand01(ctx.seed, k0 * 9 + b, 62) * 6.283
      const dist = b === 0 ? 0 : r * (1.2 + 1.3 * U.rand01(ctx.seed, k0 * 9 + b, 63))
      const pts = []
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * 6.283
        const w = 1 + 0.22 * wave(ctx.seed, k0 * 17 + b, a * 2)
        pts.push([cx + Math.cos(ang) * dist + Math.cos(a) * rr * w, cy + Math.sin(ang) * dist + Math.sin(a) * rr * w])
      }
      U.svg('path', { d: closedSmooth(pts), style: `fill:${o.color || 'var(--fg)'}` }, svg)
    }
    return { el: box }
  }

  // ───────────── 主题转场 ─────────────
  function blob(cx, cy, r, seed, k, n) {
    const pts = []
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const w = 1 + 0.2 * wave(seed, k * 5 + 1, a * 1.6) + 0.06 * Math.sin(a * 7 + k)
      pts.push([cx + Math.cos(a) * r * w, cy + Math.sin(a) * r * w])
    }
    return closedSmooth(pts)
  }
  S.transition('ink', {
    title: '水墨晕开',
    desc: '几团墨从画面里晕开盖住，再化开露出下一个镜头（国风、人文、历史）',
    dur: 1.0,
    energy: 'calm',
    hit: 0.3,
    aliases: ['水墨', 'ink-bleed', '晕染', '墨'],
    fn(ctx, tl, a, b, at, d) {
      // 墨团先晕开盖住画面（旧镜头在墨下淡出），再像墨渗进纸里一样化开、露出新镜头
      const W = ctx.W
      const H = ctx.H
      const diag = Math.hypot(W, H)
      const blobs = []
      for (let k = 0; k < 5; k++) blobs.push({ x: W * (0.12 + 0.76 * U.rand01(ctx.seed, k, 11)), y: H * (0.15 + 0.7 * U.rand01(ctx.seed, k, 12)), delay: k * 0.06, rmax: diag * (0.26 + 0.14 * U.rand01(ctx.seed, k, 13)) })
      const { box: inkBox, svg } = svgBox(ctx.layer, 'mgs-tr-ink', W, H, { visibility: 'hidden' })
      const inkPath = U.svg('path', { d: 'M0 0Z', style: 'fill:color-mix(in srgb, var(--fg) 88%, var(--bg))' }, svg)
      const P = { p: 0 }
      const grow = (x) => 1 - Math.pow(1 - U.clamp(x, 0, 1), 2.2)
      const paint = () => {
        const p = P.p
        let dInk = ''
        blobs.forEach((bl, k) => {
          const q = (p - bl.delay) / 0.5
          dInk += blob(bl.x, bl.y, Math.max(0.5, grow(q) * bl.rmax), ctx.seed, k, 18)
        })
        inkPath.setAttribute('d', dInk)
        const fade = U.clamp((p - 0.42) / 0.58, 0, 1)
        inkBox.style.opacity = String(0.86 * (1 - fade * fade * (3 - 2 * fade)))
        inkBox.style.filter = fade > 0 ? `blur(${(ctx.u * 2.2 * fade).toFixed(1)}px)` : 'none'
      }
      tl.set(inkBox, { visibility: 'visible' }, at)
      tl.fromTo(P, { p: 0 }, { p: 1, duration: d, ease: 'none', onUpdate: paint, onStart: paint }, at)
      tl.fromTo(a, { opacity: 1 }, { opacity: 0, duration: d * 0.35, ease: 'power1.in', immediateRender: false }, at + d * 0.12)
      tl.fromTo(b, { opacity: 0 }, { opacity: 1, duration: d * 0.3, ease: 'power1.out' }, at + d * 0.45)
      tl.set(inkBox, { visibility: 'hidden' }, at + d)
    }
  })
  S.transition('glitch', {
    title: '故障切',
    desc: '画面撕裂抖动、色带乱跳，一下切过去（科技、快节奏、反转）',
    dur: 0.42,
    energy: 'high',
    hit: 0.5,
    aliases: ['故障', 'rgb', 'rgb-split', '闪切'],
    fn(ctx, tl, a, b, at, d) {
      const W = ctx.W
      const mid = at + d * 0.5
      const cols = ['var(--accent)', '#ff2e63', '#08d9d6', 'var(--fg)', 'var(--accent2)']
      for (let i = 0; i < 8; i++) {
        const r = (k) => U.rand01(ctx.seed, i, 20 + k)
        const bar = U.mk('div', 'mgs-tr-bar', ctx.layer, { position: 'absolute', left: 0, top: r(1) * 100 + '%', width: '100%', height: (1.5 + 7 * r(2)) + '%', background: cols[i % cols.length], mixBlendMode: 'screen', visibility: 'hidden' })
        const t0 = at + d * (0.08 + 0.72 * r(3))
        tl.set(bar, { visibility: 'visible', opacity: 0.5 + 0.45 * r(4), x: (r(5) - 0.5) * W * 0.3 }, t0)
        tl.set(bar, { x: (r(6) - 0.5) * W * 0.2 }, t0 + 0.034)
        tl.set(bar, { visibility: 'hidden' }, t0 + 0.07 + 0.05 * r(7))
      }
      tl.to(a, { keyframes: [{ x: W * 0.018, duration: 0.034 }, { x: -W * 0.012, duration: 0.034 }, { x: W * 0.008, duration: 0.034 }, { x: 0, duration: 0.02 }], ease: 'none' }, at)
      tl.set(a, { filter: 'hue-rotate(28deg) saturate(2) contrast(1.25)' }, at + d * 0.2)
      tl.set(b, { opacity: 0 }, at)
      tl.set(b, { opacity: 1, filter: 'hue-rotate(-28deg) saturate(1.8) contrast(1.3)', x: W * 0.012 }, mid)
      tl.set(a, { opacity: 0 }, mid)
      tl.to(b, { keyframes: [{ x: -W * 0.008, duration: 0.034 }, { x: W * 0.004, duration: 0.034 }, { x: 0, duration: 0.03 }], ease: 'none' }, mid + 0.02)
      tl.set(b, { filter: 'none' }, at + d)
      ctx.sfx('glitch', at + d * 0.1, { gain: -8 })
    }
  })
  S.transition('light-leak', {
    title: '漏光',
    desc: '一团暖光扫过画面，旧画面过曝消失、新画面浮现（纪录片、回忆、温暖）',
    dur: 0.95,
    energy: 'calm',
    hit: 0.35,
    aliases: ['漏光', 'leak', 'flare', '光晕转场'],
    fn(ctx, tl, a, b, at, d) {
      const W = ctx.W
      const H = ctx.H
      const g = U.mk('div', 'mgs-tr-leak', ctx.layer, {
        position: 'absolute',
        left: -W * 0.7,
        top: -H * 0.6,
        width: W * 1.3,
        height: H * 2.2,
        borderRadius: '50%',
        background: 'radial-gradient(closest-side, rgba(255,226,170,0.95), rgba(255,150,70,0.6) 42%, rgba(255,70,60,0.18) 66%, rgba(255,70,60,0) 78%)',
        mixBlendMode: 'screen',
        opacity: 0,
        filter: `blur(${Math.round(ctx.u * 2)}px)`
      })
      tl.fromTo(g, { x: 0, scale: 0.8 }, { x: W * 1.45, scale: 1.15, duration: d, ease: 'sine.inOut' }, at)
      tl.to(g, { keyframes: { opacity: [0, 1, 0.9, 0] }, duration: d, ease: 'none' }, at)
      tl.fromTo(b, { opacity: 0 }, { opacity: 1, duration: d * 0.6, ease: 'sine.inOut' }, at + d * 0.25)
      tl.fromTo(a, { opacity: 1, filter: 'brightness(1)' }, { opacity: 0, filter: 'brightness(1.6)', duration: d * 0.7, ease: 'sine.in', immediateRender: false }, at)
    }
  })
  S.transition('shutter', {
    title: '快门',
    desc: '上下两片合拢再打开（段落切换、强调）',
    dur: 0.6,
    energy: 'high',
    hit: 0.45,
    aliases: ['快门', 'close-open'],
    fn(ctx, tl, a, b, at, d) {
      const P = ctx.orient === 'portrait'
      const one = U.mk('div', 'mgs-tr-panel', ctx.layer, P ? { position: 'absolute', left: 0, top: 0, width: '100%', height: '50.6%', background: 'var(--fg)' } : { position: 'absolute', left: 0, top: 0, width: '50.6%', height: '100%', background: 'var(--fg)' })
      const two = U.mk('div', 'mgs-tr-panel', ctx.layer, P ? { position: 'absolute', left: 0, bottom: 0, width: '100%', height: '50.6%', background: 'var(--fg)' } : { position: 'absolute', right: 0, top: 0, width: '50.6%', height: '100%', background: 'var(--fg)' })
      const k = P ? 'yPercent' : 'xPercent'
      tl.fromTo(one, { [k]: -101 }, { [k]: 0, duration: d * 0.45, ease: 'power3.in' }, at)
      tl.fromTo(two, { [k]: 101 }, { [k]: 0, duration: d * 0.45, ease: 'power3.in' }, at)
      tl.set(b, { opacity: 0 }, at)
      tl.set(b, { opacity: 1 }, at + d * 0.5)
      tl.set(a, { opacity: 0 }, at + d * 0.5)
      tl.to(one, { [k]: -101, duration: d * 0.45, ease: 'power3.out' }, at + d * 0.55)
      tl.to(two, { [k]: 101, duration: d * 0.45, ease: 'power3.out' }, at + d * 0.55)
    }
  })
  S.transition('slice', {
    title: '斜切',
    desc: '一刀斜向划开，新画面从斜边推进（利落、编辑感）',
    dur: 0.65,
    energy: 'medium',
    hit: 0.4,
    aliases: ['斜切', 'diagonal', 'cut-diagonal'],
    fn(ctx, tl, a, b, at, d) {
      // 斜线从左往右扫：线左边是新镜头，线右边是旧镜头（互补的两个多边形同时动）
      const P = { p: 0 }
      const paint = () => {
        const x = -35 + P.p * 170
        b.style.clipPath = P.p >= 1 ? 'none' : `polygon(-40% 0%, ${x + 35}% 0%, ${x}% 100%, -40% 100%)`
        a.style.clipPath = P.p >= 1 ? 'none' : `polygon(${x + 35}% 0%, 140% 0%, 140% 100%, ${x}% 100%)`
      }
      tl.fromTo(P, { p: 0 }, { p: 1, duration: d, ease: 'power3.inOut', onUpdate: paint, onStart: paint }, at)
      tl.fromTo(a, { x: 0 }, { x: -ctx.W * 0.04, duration: d, ease: 'power3.inOut', immediateRender: false }, at)
      tl.set(b, { clipPath: 'none' }, at + d)
      tl.set(a, { clipPath: 'none' }, at + d)
    }
  })
  S.transition('page', {
    title: '翻页盖过',
    desc: '新画面像一页纸从右边盖过来，带阴影（纸质、手账、讲解）',
    dur: 0.75,
    energy: 'medium',
    hit: 0.4,
    aliases: ['翻页', 'paper', 'page-turn'],
    fn(ctx, tl, a, b, at, d) {
      // 一页纸的边（带阴影）从右扫到左：纸边左边是旧镜头、右边是新镜头
      const P = { p: 0 }
      const edge = U.mk('div', 'mgs-tr-page', ctx.layer, { position: 'absolute', top: 0, left: 0, width: ctx.u * 6, height: '100%', background: 'linear-gradient(to right, rgba(0,0,0,0.28), rgba(0,0,0,0))', visibility: 'hidden' })
      const paint = () => {
        const x = 100 - P.p * 100
        a.style.clipPath = P.p >= 1 ? 'none' : `inset(0% ${100 - x}% 0% 0%)`
        b.style.clipPath = P.p >= 1 ? 'none' : `inset(0% 0% 0% ${x}%)`
        edge.style.transform = `translateX(${(x / 100) * ctx.W}px)`
      }
      tl.set(edge, { visibility: 'visible' }, at)
      tl.fromTo(P, { p: 0 }, { p: 1, duration: d, ease: 'power3.inOut', onUpdate: paint, onStart: paint }, at)
      tl.fromTo(b, { x: ctx.W * 0.05 }, { x: 0, duration: d, ease: 'power3.out' }, at)
      tl.set(edge, { visibility: 'hidden' }, at + d)
      tl.set(b, { clipPath: 'none' }, at + d)
      tl.set(a, { clipPath: 'none' }, at + d)
      ctx.sfx('page', at + d * 0.2, { gain: -6 })
    }
  })

  // ───────────── 额外镜头运动 ─────────────
  S.camera('handheld', {
    title: '手持微晃',
    desc: '轻微不规则晃动 + 缓推，纪实、现场感',
    fn(tl, layers, s, e, c) {
      const n = Math.max(2, Math.round((e - s) / 0.9))
      for (const L of layers) {
        const kf = []
        for (let i = 0; i < n; i++) kf.push({ x: (U.rand01(c.seed, i, 31) - 0.5) * c.u * 1.3 * L.depth, y: (U.rand01(c.seed, i, 32) - 0.5) * c.u * 0.9 * L.depth, rotation: (U.rand01(c.seed, i, 33) - 0.5) * 0.45 * L.depth, duration: (e - s) / n, ease: 'sine.inOut' })
        tl.to(L.el, { keyframes: kf }, s)
        tl.fromTo(L.el, { scale: 1.04 }, { scale: 1.065, duration: e - s, ease: 'none', transformOrigin: '50% 50%' }, s)
      }
    }
  })
  S.camera('orbit', {
    title: '微微环绕',
    desc: '轻微的三维转角 + 缓推，产品、物件、地图',
    fn(tl, layers, s, e) {
      for (const L of layers) tl.fromTo(L.el, { rotationY: -4 * L.depth, scale: 1.03, transformPerspective: 1600, transformOrigin: '50% 50%' }, { rotationY: 4 * L.depth, scale: 1.06, duration: e - s, ease: 'sine.inOut' }, s)
    }
  })
})()
