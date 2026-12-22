/* studio-themes.js —— MGStudio 主题包：配色、字体、背景质感、前景质感、每镜装饰、动效性格、默认转场、音效与配乐映射。
 * 参考：参考\mg动画视频（中国通史、玄奘西行、动效作品集、LLM in motion 等）与 HyperFrames house-style / video-composition（Apache-2.0，思路改编）。
 * 约定见 STUDIO-CONTRACT.md：载入时只注册；背景纹理画一次，动画只动 transform / opacity。
 */
(function () {
  const S = window.MGStudio
  if (!S || S.parts['studio-themes']) return
  S.part('studio-themes')
  const U = S.util
  const FX = () => S.fx || {}

  const BRUSH = '"Ma Shan Zheng","STXingkai","华文行楷","KaiTi","楷体","STKaiti",serif'
  const SERIF = '"Noto Serif SC","Source Han Serif SC","思源宋体","SimSun","宋体",serif'
  const KAI = '"LXGW WenKai","KaiTi","楷体","STKaiti",serif'
  const SANS = '"Noto Sans SC","Source Han Sans SC","思源黑体","Microsoft YaHei","微软雅黑",sans-serif'
  const CUTE = '"ZCOOL QingKe HuangYou","Microsoft YaHei","微软雅黑","Noto Sans SC",sans-serif'
  const MONO = '"JetBrains Mono","Cascadia Mono",Consolas,"Courier New",monospace'
  const T = (name) => `.mgs-theme-${name}`

  // ───────────── 国潮纸本 ─────────────
  S.theme('paper-ink', {
    title: '国潮纸本',
    desc: '米黄宣纸 + 墨黑 + 朱砂红 + 毛笔大字 + 水墨远山；历史、人文、国风、传统文化、古诗词',
    mood: ['历史', '人文', '国风', '传统', '文化', '古代', '诗词'],
    dark: false,
    tokens: { bg: '#eee4cf', fg: '#1e1a15', muted: '#5b5145', surface: '#f7efde', border: '#2a241d', accent: '#b3342a', accent2: '#2e5c61', accent3: '#a27a36', mark: 'rgba(179,52,42,0.24)' },
    fonts: { display: BRUSH, title: SERIF, body: SERIF, serif: SERIF, hand: KAI, mono: MONO },
    weights: { display: 400, title: 900, body: 500, serif: 700, hand: 400, mono: 500 },
    type: { hero: 0.25, h1: 0.15, h2: 0.096 },
    tempo: 'calm',
    motion: { stagger: 0.2 },
    camera: 'drift',
    transition: [{ type: 'ink', dur: 1.0 }, { type: 'fade', dur: 0.7 }],
    enter: { title: 'brush', kicker: 'fade-down', subtitle: 'fade-up', text: 'fade-up', list: 'fade-up', quote: 'blur-in', seal: 'stamp', visual: 'blur-in', data: 'fade-up', full: 'fade' },
    sfx: { title: 'swipe', transition: 'whoosh-cloth', whoosh: 'whoosh-cloth', chapter: 'gong', pop: 'wood', tick: 'wood', highlight: 'swipe', success: 'singing-bowl', reveal: 'gong', map: 'whoosh-cloth', stamp: 'stamp' },
    sfxStyle: 'cinematic',
    music: { style: 'chinese', bpm: 72 },
    radius: 0.4,
    stroke: 0.24,
    gap: 2.4,
    css: [
      `${T('paper-ink')} .mgs-title{letter-spacing:.03em;line-height:1.12}`,
      `${T('paper-ink')} .mgs-title-hero{line-height:1.05}`,
      `${T('paper-ink')} .mgs-kicker{letter-spacing:.36em;color:var(--accent)}`,
      `${T('paper-ink')} .mgs-subtitle{letter-spacing:.14em}`,
      `${T('paper-ink')} .mgs-text{color:var(--muted);letter-spacing:.04em}`,
      `${T('paper-ink')} .mgs-em{color:var(--accent)}`
    ].join('\n'),
    background(ctx, layer) {
      const F = FX()
      if (F.paper) F.paper(ctx, layer, { grain: 0.24, fibre: 0.16, stains: 3 })
      const m = F.mountains ? F.mountains(ctx, layer, { layers: 3, strength: 0.14, base: 1.0, amp: 0.2, opacity: 0.85 }) : null
      return { hold: (tl, s, e) => m && m.hold(tl, s, e) }
    },
    overlay(ctx, layer) {
      const F = FX()
      if (F.grain) F.grain(ctx, layer, { opacity: 0.08, blend: 'multiply', freq: 1.1 })
      return null
    },
    decor(ctx, layer, shot) {
      const F = FX()
      if (!F.inkSplash) return null
      // 只点在右上 / 右下角落，避开左侧文字区
      const spots = [
        [0.95, 0.1],
        [0.95, 0.9],
        [0.93, 0.12],
        [0.94, 0.88]
      ]
      const [x, y] = spots[shot.index % spots.length]
      const sp = F.inkSplash(ctx, layer, { x, y, r: 0.045, opacity: 0.12, k: shot.index })
      return {
        enter(tl, at) {
          tl.fromTo(sp.el, { opacity: 0 }, { opacity: 0.12, duration: 1.4, ease: 'power2.out' }, at)
        }
      }
    },
    backgrounds: {
      mountains(ctx, layer) {
        const F = FX()
        const m = F.mountains && F.mountains(ctx, layer, { layers: 4, strength: 0.34, base: 0.95, amp: 0.3 })
        return { hold: (tl, s, e) => m && m.hold(tl, s, e) }
      },
      sun(ctx, layer) {
        const r = Math.min(ctx.W, ctx.H) * 0.2
        U.mk('div', 'mgs-bg-sun', layer, { position: 'absolute', left: ctx.W * 0.72 - r, top: ctx.H * 0.3 - r, width: r * 2, height: r * 2, borderRadius: '50%', background: 'radial-gradient(circle at 42% 40%, color-mix(in srgb, var(--accent) 78%, #fff 8%), color-mix(in srgb, var(--accent) 70%, transparent) 70%, transparent 72%)', opacity: 0.55 })
        const F = FX()
        const m = F.mountains && F.mountains(ctx, layer, { layers: 3, strength: 0.3, base: 0.96, amp: 0.24 })
        return { hold: (tl, s, e) => m && m.hold(tl, s, e) }
      },
      plain() {
        return null
      }
    }
  })

  // ───────────── 暗金纪录 ─────────────
  S.theme('night-gold', {
    title: '暗金纪录',
    desc: '深墨绿夜色 + 暖金 + 等高线与星点 + 胶片颗粒；纪录片、史诗、旅行路线、人物传记',
    mood: ['纪录片', '史诗', '历史', '旅行', '传记', '高级'],
    dark: true,
    tokens: { bg: '#0a1316', fg: '#f1e8d6', muted: '#9aa5a6', surface: 'rgba(15,29,33,0.8)', border: 'rgba(214,176,106,0.5)', accent: '#d6b06a', accent2: '#6c9fae', accent3: '#c65a3f', mark: 'rgba(214,176,106,0.3)' },
    fonts: { display: SERIF, title: SERIF, body: SANS, serif: SERIF, hand: KAI, mono: MONO },
    weights: { display: 900, title: 700, body: 400, serif: 900, hand: 400, mono: 500 },
    tempo: 'calm',
    camera: 'push',
    transition: [{ type: 'light-leak', dur: 0.95 }, { type: 'fade', dur: 0.7 }, { type: 'fade', dur: 0.7 }],
    enter: { title: 'mask-up', kicker: 'fade-right', subtitle: 'fade-up', text: 'fade-up', list: 'fade-up', quote: 'blur-in', seal: 'stamp', visual: 'blur-in', data: 'rise', full: 'fade-up' },
    sfx: { title: 'cinematic-hit', transition: 'whoosh-heavy', whoosh: 'whoosh-soft', chapter: 'braam', pop: 'emphasis-ding', tick: 'click', highlight: 'light-sweep', reveal: 'reveal', map: 'whoosh-soft' },
    sfxStyle: 'cinematic',
    music: { style: 'cinematic', bpm: 70 },
    radius: 0.5,
    stroke: 0.16,
    css: [
      `${T('night-gold')} .mgs-title{text-shadow:0 0 .7em rgba(214,176,106,.16);letter-spacing:.02em}`,
      `${T('night-gold')} .mgs-kicker{letter-spacing:.34em}`,
      `${T('night-gold')} .mgs-subtitle{letter-spacing:.12em}`,
      `${T('night-gold')} .mgs-em{color:var(--accent)}`
    ].join('\n'),
    background(ctx, layer) {
      const F = FX()
      const g1 = F.glow && F.glow(ctx, layer, { x: 0.2, y: 0.12, r: 0.62, color: 'color-mix(in srgb, var(--accent2) 26%, transparent)' })
      const g2 = F.glow && F.glow(ctx, layer, { x: 0.86, y: 0.92, r: 0.5, color: 'color-mix(in srgb, var(--accent) 16%, transparent)' })
      const topo = F.topo && F.topo(ctx, layer, { opacity: 0.13 })
      const stars = F.stars && F.stars(ctx, layer, { count: 70, band: 0.75, opacity: 0.45 })
      if (F.vignette) F.vignette(ctx, layer, { color: 'rgba(0,0,0,0.62)', inner: 42 })
      return {
        hold(tl, s, e) {
          if (g1) tl.fromTo(g1, { x: 0, y: 0 }, { x: ctx.W * 0.05, y: ctx.H * 0.04, duration: e - s, ease: 'sine.inOut' }, s)
          if (g2) tl.fromTo(g2, { x: 0 }, { x: -ctx.W * 0.05, duration: e - s, ease: 'sine.inOut' }, s)
          if (topo) topo.hold(tl, s, e)
          if (stars) stars.hold(tl, s, e)
        }
      }
    },
    overlay(ctx, layer) {
      const F = FX()
      const g = F.grain && F.grain(ctx, layer, { opacity: 0.09, blend: 'overlay', animate: true })
      return { hold: (tl, s, e) => g && g.hold(tl, s, e) }
    },
    decor(ctx, layer) {
      const F = FX()
      const c = F.hudCorners && F.hudCorners(ctx, layer, { color: 'var(--accent)', opacity: 0.55, len: ctx.u * 2.4, width: 2 })
      return {
        enter(tl, at) {
          if (c) tl.fromTo(c.els, { opacity: 0 }, { opacity: 0.55, duration: 0.8, ease: 'power1.out', stagger: 0.06 }, at)
        }
      }
    }
  })

  // ───────────── 暗场科技 ─────────────
  S.theme('tech-dark', {
    title: '暗场科技',
    desc: '近黑蓝底 + 点阵 + 蓝色光晕 + 琥珀点缀 + HUD 角标与时间码；AI、科技、科普、数据、产品发布',
    mood: ['科技', 'AI', '科普', '数据', '互联网', '未来'],
    dark: true,
    tokens: { bg: '#070b12', fg: '#e9eef7', muted: '#8994a8', surface: 'rgba(16,24,38,0.84)', border: 'rgba(120,150,210,0.32)', accent: '#4f7dff', accent2: '#ffb547', accent3: '#39d98a', mark: 'rgba(79,125,255,0.4)' },
    fonts: { display: SANS, title: SANS, body: SANS, serif: SERIF, hand: KAI, mono: MONO },
    weights: { display: 900, title: 800, body: 400, serif: 700, hand: 400, mono: 500 },
    tempo: 'snappy',
    camera: 'push',
    transition: [{ type: 'zoom', dur: 0.5 }, { type: 'push-left', dur: 0.55 }, { type: 'glitch', dur: 0.42 }],
    enter: { title: 'chars-blur', kicker: 'scramble', subtitle: 'fade-up', text: 'fade-up', list: 'fade-up', quote: 'blur-in', visual: 'zoom-in', data: 'rise', full: 'fade-up' },
    sfx: { title: 'impact', transition: 'whoosh', whoosh: 'whoosh', chapter: 'sci-powerup', pop: 'data', tick: 'tap', highlight: 'scanner', reveal: 'hologram', count: 'number-roll', glitch: 'glitch-cut', map: 'radar' },
    sfxStyle: 'tech',
    music: { style: 'tech', bpm: 118 },
    radius: 0.8,
    stroke: 0.18,
    css: [
      `${T('tech-dark')} .mgs-kicker{font-family:var(--font-mono);letter-spacing:.22em}`,
      `${T('tech-dark')} .mgs-title{letter-spacing:-.005em}`,
      `${T('tech-dark')} .mgs-em{color:var(--accent);text-shadow:0 0 .5em color-mix(in srgb,var(--accent) 45%,transparent)}`
    ].join('\n'),
    background(ctx, layer) {
      const F = FX()
      if (F.dotGrid) F.dotGrid(ctx, layer, { gap: 3, opacity: 0.55, color: 'color-mix(in srgb, var(--fg) 20%, transparent)' })
      const g1 = F.glow && F.glow(ctx, layer, { x: 0.16, y: 0.08, r: 0.55, color: 'color-mix(in srgb, var(--accent) 26%, transparent)' })
      const g2 = F.glow && F.glow(ctx, layer, { x: 0.92, y: 0.96, r: 0.42, color: 'color-mix(in srgb, var(--accent2) 12%, transparent)' })
      if (F.scanlines) F.scanlines(ctx, layer, { opacity: 0.7 })
      return {
        hold(tl, s, e) {
          if (g1) tl.fromTo(g1, { x: 0, y: 0, scale: 1 }, { x: ctx.W * 0.06, y: ctx.H * 0.05, scale: 1.08, duration: e - s, ease: 'sine.inOut' }, s)
          if (g2) tl.fromTo(g2, { x: 0 }, { x: -ctx.W * 0.06, duration: e - s, ease: 'sine.inOut' }, s)
        }
      }
    },
    overlay(ctx, layer) {
      const F = FX()
      if (F.hudCorners) F.hudCorners(ctx, layer, { color: 'color-mix(in srgb, var(--accent) 80%, transparent)', opacity: 0.7 })
      const tc = F.timecode && F.timecode(ctx, layer, { prefix: 'REC ● ' })
      if (F.vignette) F.vignette(ctx, layer, { color: 'rgba(0,0,0,0.5)', inner: 55 })
      return { hold: (tl, s, e) => tc && tc.hold(tl, s, e) }
    },
    decor(ctx, layer, shot) {
      const el = U.mk('div', 'mgs-deco-label', layer, { position: 'absolute', left: ctx.u * 3.6, bottom: ctx.u * 3.2, fontFamily: ctx.font('mono'), fontSize: Math.round(ctx.size('label') * 0.72), letterSpacing: '0.2em', color: 'var(--muted)', opacity: 0.8 })
      el.textContent = `SC.${String(shot.index + 1).padStart(2, '0')}  //  ${Math.round(ctx.W)}×${Math.round(ctx.H)}`
      return {
        enter(tl, at) {
          tl.fromTo(el, { opacity: 0, x: -ctx.u * 2 }, { opacity: 0.8, x: 0, duration: 0.4, ease: 'power3.out' }, at)
        }
      }
    }
  })

  // ───────────── 编辑部 ─────────────
  S.theme('editorial', {
    title: '编辑部',
    desc: '暖白纸 + 粗黑体 + 信号红 / 电光蓝 + 细网格与颗粒；观点评论、商业分析、品牌、资讯解读',
    mood: ['评论', '商业', '资讯', '品牌', '分析', '观点'],
    dark: false,
    tokens: { bg: '#f2ede3', fg: '#131211', muted: '#5e5951', surface: '#fbf8f1', border: '#131211', accent: '#e4412b', accent2: '#2554d8', accent3: '#f1c232', mark: 'rgba(241,194,50,0.62)' },
    fonts: { display: SANS, title: SANS, body: SANS, serif: SERIF, hand: KAI, mono: MONO },
    weights: { display: 900, title: 900, body: 500, serif: 900, hand: 400, mono: 500 },
    type: { hero: 0.21, h1: 0.125 },
    tempo: 'snappy',
    camera: 'push',
    transition: [{ type: 'color-wipe', dur: 0.75 }, { type: 'slice', dur: 0.6 }, { type: 'push-left', dur: 0.55 }],
    enter: { title: 'mask-up', kicker: 'fade-right', subtitle: 'fade-up', text: 'fade-up', list: 'fade-up', quote: 'mask-up', visual: 'wipe-right', data: 'rise', full: 'fade-up', seal: 'stamp' },
    sfx: { title: 'title-hit', transition: 'swipe', whoosh: 'whip', chapter: 'punch', pop: 'pop', tick: 'click', highlight: 'swipe-text', reveal: 'reveal', count: 'number-roll' },
    sfxStyle: 'clean',
    music: { style: 'news', bpm: 112 },
    radius: 0.2,
    stroke: 0.26,
    css: [
      `${T('editorial')} .mgs-title{letter-spacing:-.025em;line-height:1.04}`,
      `${T('editorial')} .mgs-kicker{color:var(--fg);letter-spacing:.2em}`,
      `${T('editorial')} .mgs-kicker-bar{background:var(--accent)!important}`,
      `${T('editorial')} .mgs-text{color:var(--muted)}`
    ].join('\n'),
    background(ctx, layer) {
      const F = FX()
      if (F.lineGrid) F.lineGrid(ctx, layer, { cell: 7.5, color: 'color-mix(in srgb, var(--fg) 6%, transparent)', mask: false })
      if (F.grain) F.grain(ctx, layer, { opacity: 0.12, blend: 'multiply' })
      return null
    },
    decor(ctx, layer, shot) {
      const rule = U.mk('div', 'mgs-deco-rule', layer, { position: 'absolute', left: ctx.sb.x, top: ctx.u * 4, width: ctx.u * 7, height: Math.max(4, ctx.u * 0.55), background: 'var(--accent)' })
      const folio = U.mk('div', 'mgs-deco-folio', layer, { position: 'absolute', right: ctx.sb.x, top: ctx.u * 3.2, fontFamily: ctx.font('mono'), fontSize: Math.round(ctx.size('label') * 0.8), fontWeight: 500, letterSpacing: '0.18em', color: 'var(--fg)' })
      folio.textContent = String(shot.index + 1).padStart(2, '0')
      return {
        enter(tl, at) {
          tl.fromTo(rule, { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: 'expo.out', transformOrigin: '0% 50%' }, at)
          tl.fromTo(folio, { opacity: 0, y: -ctx.u }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, at + 0.1)
        }
      }
    }
  })

  // ───────────── 卡通纸感 ─────────────
  S.theme('cartoon', {
    title: '卡通纸感',
    desc: '奶油纸底 + 粗描边硬阴影 + 明快撞色 + 弹跳动效；少儿、轻科普、生活技巧、趣味冷知识',
    mood: ['卡通', '少儿', '趣味', '轻松', '生活', '冷知识'],
    dark: false,
    tokens: { bg: '#fff3d6', fg: '#2a2320', muted: '#6b5e56', surface: '#ffffff', border: '#2a2320', accent: '#ff6547', accent2: '#3aa3ff', accent3: '#ffc53a', mark: 'rgba(255,197,58,0.72)' },
    fonts: { display: CUTE, title: CUTE, body: SANS, serif: SERIF, hand: KAI, mono: MONO },
    weights: { display: 800, title: 800, body: 600, serif: 700, hand: 400, mono: 500 },
    tempo: 'bouncy',
    camera: 'push',
    transition: [{ type: 'iris', dur: 0.65 }, { type: 'push-left', dur: 0.55 }, { type: 'slide-over', dur: 0.6 }],
    enter: { title: 'chars-drop', kicker: 'pop', subtitle: 'fade-up', text: 'fade-up', list: 'fade-up', quote: 'pop', seal: 'stamp', visual: 'pop', data: 'pop', full: 'pop' },
    sfx: { title: 'boing', transition: 'zip-away', whoosh: 'whoosh-soft', chapter: 'ta-da', pop: 'pop', tick: 'bubble', highlight: 'sparkle', success: 'ding-ding', reveal: 'ta-da', stamp: 'bonk', impact: 'bonk', count: 'number-roll' },
    sfxStyle: 'playful',
    music: { style: 'playful', bpm: 120 },
    radius: 2,
    stroke: 0.4,
    css: [
      `${T('cartoon')}{--shadow-hard:calc(var(--u)*0.6) calc(var(--u)*0.6) 0 var(--fg)}`,
      `${T('cartoon')} .mgs-title{text-shadow:.05em .05em 0 var(--accent3);letter-spacing:.02em}`,
      `${T('cartoon')} .mgs-title .mgs-em{color:var(--accent);text-shadow:.05em .05em 0 var(--fg)}`,
      `${T('cartoon')} .mgs-kicker-tag{box-shadow:var(--shadow-hard)}`,
      `${T('cartoon')} .mgs-list-mark{color:var(--accent)}`
    ].join('\n'),
    background(ctx, layer) {
      const F = FX()
      if (F.dotGrid) F.dotGrid(ctx, layer, { gap: 5.5, dot: ctx.u * 0.42, color: 'color-mix(in srgb, var(--accent3) 55%, transparent)', opacity: 0.5, mask: false })
      const b1 = F.glow && F.glow(ctx, layer, { x: 0.1, y: 0.1, r: 0.36, color: 'color-mix(in srgb, var(--accent2) 18%, transparent)' })
      const b2 = F.glow && F.glow(ctx, layer, { x: 0.95, y: 0.9, r: 0.4, color: 'color-mix(in srgb, var(--accent) 14%, transparent)' })
      if (F.grain) F.grain(ctx, layer, { opacity: 0.1, blend: 'multiply' })
      return {
        hold(tl, s, e) {
          if (b1) tl.fromTo(b1, { scale: 1 }, { scale: 1.12, duration: 2.4, ease: 'sine.inOut', repeat: Math.max(1, Math.floor((e - s) / 2.4)), yoyo: true }, s)
          if (b2) tl.fromTo(b2, { scale: 1.1 }, { scale: 0.96, duration: 2.8, ease: 'sine.inOut', repeat: Math.max(1, Math.floor((e - s) / 2.8)), yoyo: true }, s)
        }
      }
    },
    decor(ctx, layer, shot) {
      const stars = []
      const spots = [
        [0.9, 0.14],
        [0.07, 0.8],
        [0.93, 0.78]
      ]
      spots.forEach(([x, y], k) => {
        if ((shot.index + k) % 3 === 2) return
        const size = ctx.u * (2.4 + 1.2 * ctx.rand(k))
        const svg = U.svg('svg', { viewBox: '-12 -12 24 24', width: size, height: size }, layer)
        U.css(svg, { position: 'absolute', left: x * ctx.W - size / 2, top: y * ctx.H - size / 2, overflow: 'visible' })
        U.svg('path', { d: 'M0 -10 C1.5 -2 2 -1.5 10 0 C2 1.5 1.5 2 0 10 C-1.5 2 -2 1.5 -10 0 C-2 -1.5 -1.5 -2 0 -10Z', style: `fill:${k === 1 ? 'var(--accent2)' : 'var(--accent3)'};stroke:var(--fg);stroke-width:1.6;stroke-linejoin:round` }, svg)
        stars.push(svg)
      })
      return {
        enter(tl, at) {
          if (stars.length) tl.fromTo(stars, { scale: 0, rotation: -40, transformOrigin: '50% 50%' }, { scale: 1, rotation: 0, duration: 0.6, ease: 'back.out(2.4)', stagger: 0.12 }, at + 0.2)
        },
        hold(tl, s, e) {
          stars.forEach((st, i) => tl.to(st, { rotation: 18, duration: 1.6 + i * 0.3, ease: 'sine.inOut', repeat: Math.max(1, Math.floor((e - s) / 1.8)), yoyo: true, transformOrigin: '50% 50%' }, s + 0.9))
        }
      }
    }
  })

  // ───────────── 自然纪录 ─────────────
  S.theme('nature-doc', {
    title: '自然纪录',
    desc: '黄昏渐变天空 + 远山剪影 + 衬线标题 + 暖光；自然、地理、动物、环境、BBC 纪录片风',
    mood: ['自然', '地理', '动物', '环境', '纪录片', '旅行'],
    dark: true,
    tokens: { bg: '#1b1a2a', fg: '#fbf1e2', muted: '#d6c3b3', surface: 'rgba(30,26,44,0.72)', border: 'rgba(255,214,170,0.45)', accent: '#ffb870', accent2: '#8fc1c9', accent3: '#e3735e', mark: 'rgba(255,184,112,0.32)' },
    fonts: { display: SERIF, title: SERIF, body: SANS, serif: SERIF, hand: KAI, mono: MONO },
    weights: { display: 900, title: 700, body: 400, serif: 900, hand: 400, mono: 500 },
    tempo: 'calm',
    camera: 'drift',
    transition: [{ type: 'fade', dur: 0.8 }, { type: 'light-leak', dur: 0.95 }],
    enter: { title: 'blur-in', kicker: 'fade-right', subtitle: 'fade-up', text: 'fade-up', list: 'fade-up', quote: 'blur-in', visual: 'blur-in', data: 'rise', full: 'fade-up' },
    sfx: { title: 'whoosh-soft', transition: 'wind-breeze', whoosh: 'whoosh-soft', chapter: 'drama-chord', pop: 'notify-soft', tick: 'click', highlight: 'light-sweep' },
    sfxStyle: 'cinematic',
    music: { style: 'ambient', bpm: 68 },
    radius: 0.6,
    stroke: 0.16,
    css: [`${T('nature-doc')} .mgs-title{text-shadow:0 .08em .5em rgba(0,0,0,.35)}`, `${T('nature-doc')} .mgs-kicker{letter-spacing:.3em}`].join('\n'),
    background(ctx, layer) {
      U.mk('div', 'mgs-bg-sky', layer, { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', background: 'radial-gradient(120% 90% at 50% 88%, #f6a86b 0%, #c96d6a 22%, #6a4f7a 48%, #26233c 72%, #15141f 100%)' })
      const F = FX()
      const sun = F.glow && F.glow(ctx, layer, { x: 0.62, y: 0.74, r: 0.16, color: 'rgba(255,226,170,0.85)' })
      const m = F.mountains && F.mountains(ctx, layer, { layers: 4, strength: 0.92, base: 1.02, amp: 0.2, color: '#15121d' })
      if (F.grain) F.grain(ctx, layer, { opacity: 0.08, blend: 'overlay' })
      if (F.vignette) F.vignette(ctx, layer, { color: 'rgba(0,0,0,0.45)', inner: 50 })
      return {
        hold(tl, s, e) {
          if (sun) tl.fromTo(sun, { y: 0 }, { y: ctx.H * 0.04, duration: e - s, ease: 'none' }, s)
          if (m) m.hold(tl, s, e)
        }
      }
    }
  })

  // ───────────── 财经深蓝 ─────────────
  S.theme('finance', {
    title: '财经深蓝',
    desc: '深海军蓝 + 金色 + 细网格 + 红涨绿跌（中国习惯）；财经、股市、商业数据、公司分析',
    mood: ['财经', '股市', '商业', '数据', '经济', '投资'],
    dark: true,
    tokens: { bg: '#0b1b33', fg: '#eef2f8', muted: '#91a0b8', surface: 'rgba(18,38,68,0.85)', border: 'rgba(212,175,55,0.42)', accent: '#d4af37', accent2: '#e5484d', accent3: '#1fbf75', mark: 'rgba(212,175,55,0.32)' },
    fonts: { display: SANS, title: SANS, body: SANS, serif: SERIF, hand: KAI, mono: MONO },
    weights: { display: 900, title: 800, body: 400, serif: 700, hand: 400, mono: 500 },
    tempo: 'standard',
    camera: 'push',
    transition: [{ type: 'push-left', dur: 0.55 }, { type: 'wipe', dur: 0.55 }, { type: 'fade', dur: 0.5 }],
    enter: { title: 'mask-up', kicker: 'fade-right', subtitle: 'fade-up', text: 'fade-up', list: 'fade-up', visual: 'scale-in', data: 'rise', full: 'fade-up' },
    sfx: { title: 'title-hit', transition: 'whoosh', pop: 'data', tick: 'tap', count: 'number-roll', highlight: 'light-sweep', success: 'cash', chapter: 'cinematic-hit' },
    sfxStyle: 'clean',
    music: { style: 'corporate', bpm: 104 },
    radius: 0.7,
    stroke: 0.18,
    css: [`${T('finance')} .mgs-kicker{letter-spacing:.2em}`, `${T('finance')} .mgs-em{color:var(--accent)}`].join('\n'),
    background(ctx, layer) {
      const F = FX()
      if (F.lineGrid) F.lineGrid(ctx, layer, { cell: 6, color: 'color-mix(in srgb, var(--fg) 5%, transparent)' })
      const g = F.glow && F.glow(ctx, layer, { x: 0.8, y: 0.1, r: 0.55, color: 'color-mix(in srgb, #3d6fd6 28%, transparent)' })
      if (F.vignette) F.vignette(ctx, layer, { color: 'rgba(0,0,0,0.5)', inner: 50 })
      return { hold: (tl, s, e) => g && tl.fromTo(g, { x: 0 }, { x: -ctx.W * 0.06, duration: e - s, ease: 'sine.inOut' }, s) }
    }
  })

  // ───────────── 节拍字效（思路改编自 adu-motion-video「01-E 节拍字效」，MIT）─────────────
  // 浅纸灰 + 细网格 + 宝蓝 / 墨黑两色、超粗大字整词砸落、色条横扫、卡片错峰弹起；左上「// 01 — 章节名」+ 短蓝条，右上时间码
  S.theme('kinetic', {
    title: '节拍字效',
    desc: '浅纸灰 + 细网格 + 宝蓝 / 墨黑超粗大字：整词砸落、色条横扫、卡片错峰弹起，左上章节标签 + 右上时间码；知识口播、方法论、产品介绍、观点输出',
    mood: ['口播', '知识', '方法', '观点', '产品', '教程', '干货'],
    dark: false,
    tokens: { bg: '#f7f7f5', fg: '#0a0a0a', muted: '#777777', surface: '#ffffff', border: '#d9d9d6', accent: '#2462ea', accent2: '#0a0a0a', accent3: '#91b5ff', mark: 'rgba(36,98,234,0.2)' },
    fonts: { display: SANS, title: SANS, body: SANS, serif: SERIF, hand: KAI, mono: MONO },
    weights: { display: 900, title: 900, body: 500, serif: 700, hand: 400, mono: 500 },
    type: { hero: 0.22, h1: 0.14, h2: 0.09 },
    tempo: 'snappy',
    camera: 'drift',
    transition: [{ type: 'cut', dur: 0.1 }, { type: 'push-left', dur: 0.45 }, { type: 'color-wipe', dur: 0.5 }],
    enter: { title: 'drop', kicker: 'type', subtitle: 'mask-up', text: 'fade-up', list: 'pop', quote: 'drop', seal: 'stamp', visual: 'pop', data: 'pop', full: 'fade' },
    sfx: { title: 'impact', transition: 'whoosh', whoosh: 'whoosh', chapter: 'impact', pop: 'tap', tick: 'tap', highlight: 'swipe', reveal: 'impact', count: 'number-roll', success: 'ding' },
    sfxStyle: 'clean',
    music: { style: 'corporate', bpm: 112 },
    radius: 0.55,
    stroke: 0.2,
    gap: 2,
    css: [
      `${T('kinetic')} .mgs-title{letter-spacing:-.02em;line-height:1.04}`,
      `${T('kinetic')} .mgs-title-hero{letter-spacing:-.03em}`,
      `${T('kinetic')} .mgs-kicker{font-family:var(--font-mono);letter-spacing:.14em}`,
      `${T('kinetic')} .mgs-em{color:var(--accent)}`
    ].join('\n'),
    background(ctx, layer) {
      const F = FX()
      const cell = 7 * ctx.u
      const grid = F.lineGrid && F.lineGrid(ctx, layer, { cell: 7, color: 'color-mix(in srgb, var(--fg) 6%, transparent)', mask: false })
      // 停留期网格慢慢斜移半格，大字砸完后画面不至于完全静止
      return { hold: (tl, s, e) => grid && tl.fromTo(grid, { backgroundPosition: '0px 0px' }, { backgroundPosition: `${-cell * 0.5}px ${-cell * 0.25}px`, duration: e - s, ease: 'none' }, s) }
    },
    overlay(ctx, layer) {
      const F = FX()
      const tc = F.timecode && F.timecode(ctx, layer, { prefix: '' })
      return { hold: (tl, s, e) => tc && tc.hold(tl, s, e) }
    },
    decor(ctx, layer, shot) {
      // 只取章节卡的标题当栏目名（眉题 / 标题本身就在画面里，再写一遍是重复）
      const items = (shot && shot.items) || []
      const ch = items.find((x) => x && x.type === 'chapter')
      const raw = ch && ch.props && typeof ch.props.title === 'string' ? ch.props.title : ''
      const name = raw.replace(/\*\*|==|\\n|\n/g, '').trim().slice(0, 14)
      const fs = Math.round(ctx.size('label') * 0.8)
      const el = U.mk('div', 'mgs-deco-label', layer, { position: 'absolute', left: ctx.u * 3.6, top: ctx.u * 3.2, fontFamily: ctx.font('mono'), fontSize: fs, letterSpacing: '0.08em', color: 'var(--muted)', whiteSpace: 'nowrap' })
      el.textContent = `// ${String(((shot && shot.index) || 0) + 1).padStart(2, '0')}${name ? ' — ' + name : ''}`
      const bar = U.mk('div', 'mgs-deco-bar', layer, { position: 'absolute', left: ctx.u * 3.6, top: ctx.u * 3.2 + fs * 1.5, width: ctx.u * 4, height: Math.max(2, Math.round(ctx.u * 0.3)), background: 'var(--accent)', transformOrigin: '0 50%' })
      return {
        enter(tl, at) {
          tl.fromTo(el, { opacity: 0, x: -ctx.u * 1.5 }, { opacity: 1, x: 0, duration: 0.3, ease: 'power3.out' }, at)
          tl.fromTo(bar, { scaleX: 0 }, { scaleX: 1, duration: 0.35, ease: 'expo.out' }, at + 0.08)
        }
      }
    }
  })
  // ───────────── 暗场讲解（思路改编自 anything2explainer 的黑底 MG 讲解片，只借视觉规则）─────────────
  // 纯黑底 + 点阵 + 一束紫色重点光、白色细线图形、超粗黑体；一个镜头一个主角、紫色只给当前重点；顶部胶囊 HUD
  S.theme('explainer-dark', {
    title: '暗场讲解',
    desc: '纯黑底 + 点阵 + 紫色重点光 + 白色细线图形 + 超粗黑体，顶部胶囊标签；科普讲解、技术原理、知识类长视频（一镜一主角，紫色只给当前重点）',
    mood: ['科普', '讲解', '原理', '知识', '技术', 'AI', '解释'],
    dark: true,
    tokens: { bg: '#050507', fg: '#f5f5f7', muted: '#8a8a99', surface: 'rgba(255,255,255,0.05)', border: 'rgba(245,245,247,0.55)', accent: '#a855f7', accent2: '#22d3ee', accent3: '#f5f5f7', mark: 'rgba(168,85,247,0.34)' },
    fonts: { display: SANS, title: SANS, body: SANS, serif: SERIF, hand: KAI, mono: MONO },
    weights: { display: 900, title: 900, body: 500, serif: 700, hand: 400, mono: 500 },
    type: { hero: 0.2, h1: 0.13 },
    tempo: 'standard',
    camera: 'push',
    transition: [{ type: 'fade', dur: 0.6 }, { type: 'zoom', dur: 0.55 }, { type: 'glitch', dur: 0.4 }],
    enter: { title: 'chars-blur', kicker: 'fade-down', subtitle: 'fade-up', text: 'fade-up', list: 'fade-up', quote: 'blur-in', visual: 'zoom-in', data: 'rise', full: 'fade' },
    sfx: { title: 'impact', transition: 'whoosh', whoosh: 'whoosh', chapter: 'sci-powerup', pop: 'data', tick: 'tap', highlight: 'scanner', reveal: 'hologram', count: 'number-roll', glitch: 'glitch-cut' },
    sfxStyle: 'tech',
    music: { style: 'ambient', bpm: 92 },
    radius: 0.9,
    stroke: 0.16,
    css: [
      `${T('explainer-dark')} .mgs-title{letter-spacing:-.01em}`,
      `${T('explainer-dark')} .mgs-kicker{font-family:var(--font-mono);letter-spacing:.2em;color:var(--muted)}`,
      `${T('explainer-dark')} .mgs-em{color:var(--accent);text-shadow:0 0 .6em color-mix(in srgb,var(--accent) 55%,transparent)}`
    ].join('\n'),
    background(ctx, layer) {
      const F = FX()
      if (F.dotGrid) F.dotGrid(ctx, layer, { gap: 2.6, opacity: 0.5, color: 'color-mix(in srgb, var(--fg) 16%, transparent)' })
      const g = F.glow && F.glow(ctx, layer, { x: 0.5, y: 0.62, r: 0.5, color: 'color-mix(in srgb, var(--accent) 18%, transparent)' })
      if (F.stars) F.stars(ctx, layer, { count: 36, opacity: 0.35 })
      return { hold: (tl, s, e) => g && tl.fromTo(g, { scale: 1 }, { scale: 1.1, duration: e - s, ease: 'sine.inOut' }, s) }
    },
    overlay(ctx, layer) {
      const F = FX()
      if (F.vignette) F.vignette(ctx, layer, { color: 'rgba(0,0,0,0.6)', inner: 52 })
      return null
    },
    decor(ctx, layer, shot) {
      // 胶囊里写「PART 0N」；章节卡镜头写章节名（眉题本身就在画面里，不重复）
      const items = (shot && shot.items) || []
      const ch = items.find((it) => it && it.type === 'chapter')
      const raw = ch && ch.props && typeof ch.props.title === 'string' ? ch.props.title : ''
      const part = `PART ${String(((shot && shot.index) || 0) + 1).padStart(2, '0')}`
      const text = raw.trim() ? raw.replace(/\*\*|==|\\n|\n/g, '').trim().slice(0, 12) : part
      const fs = Math.round(ctx.size('label') * 0.72)
      const pill = U.mk('div', 'mgs-deco-pill', layer, {
        position: 'absolute', left: '50%', top: ctx.u * 3, transform: 'translateX(-50%)', padding: `${fs * 0.35}px ${fs * 1.1}px`, borderRadius: fs * 2,
        border: '1px solid color-mix(in srgb, var(--fg) 30%, transparent)', background: 'rgba(255,255,255,0.04)', fontFamily: ctx.font('mono'), fontSize: fs,
        letterSpacing: '0.16em', color: 'var(--muted)', whiteSpace: 'nowrap'
      })
      pill.textContent = text
      return { enter: (tl, at) => tl.fromTo(pill, { opacity: 0, y: -ctx.u }, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, at) }
    }
  })
  // 清爽讲解：在核心默认主题上换成「推 + 叠化」轮换
  const clean = S.registry.themes.clean
  if (clean) {
    clean.transition = [{ type: 'push-left', dur: 0.6 }, { type: 'fade', dur: 0.5 }]
    clean.sfxStyle = 'clean'
    clean.music = { style: 'corporate', bpm: 108 }
  }
})()
