/**
 * MGMemoir —— 回忆录（照片幻灯片）场景引擎。横屏、竖屏都画（跟着场景画幅走）。
 *
 * 页面里这么用（和 kinetic.js / reel.js 同一个路子）：
 *   <script src="kb-mg://lib/mg/kit/memoir.js"></script>
 *   <script>MGMemoir.mount(MG.params.memoir)</script>
 *
 * 参数 memoir = { style, theme, photos:[{ key, caption, date, aspect, px, focus:[x, y] }], secPerPhoto,
 *                 title, titleSub, ending, endingSub, deco, font, captionFont, colors:{ bg, title, caption }, music, sfx, seed }
 * 照片走 MG.asset(key)（make_memoir_scene 把素材库里的图换成 kb-media 地址放进 params.__assets）。
 *
 * ## 六种风格
 *
 * - gallery3d 3D 相册（逐帧看「参考/视频风格/文字动画/3D Picture Gallery Slideshow」学来的）：
 *   暖奶油底 + 光斑，几十张白边照片散在三维空间不同深度（远的小、虚），一次一张主照片对焦居中（白边、软阴影、右下角白色手写体一句话）；
 *   镜头在主照片之间前推 / 横移 / 升降，焦点跟着换；路上近处的照片糊着扫过去；开场从黑里淡入、从主照片贴脸往后拉开；
 *   结尾往最后一张里推、整片淡到底色，手写体片名淡入（可带爱心 / 星光），再淡到白。
 * - polaroid 拍立得叠放：木桌上，一张张拍立得从镜头这边落到桌上叠起来（落下时阴影从大到小），照片从发白慢慢显影，底边手写一句话；
 *   镜头跟着最新那张，最后拉远看整堆。
 * - filmstrip 胶片回放：一条 35mm 胶片（齿孔、片边字）斜着横过画面，一格一格往前走，正中那格最亮；背后是这张照片放大虚化的投影，
 *   下面打字机字幕 + 日期；颗粒、闪烁、暗角。竖屏时胶片竖着走。
 * - timeline 时光轴：一条线一路画过去，每到一个节点圆点弹出来、照片从节点长出来（上下交替），旁边大号日期 + 一句话；
 *   镜头沿着线平移。竖屏时线竖着往下。
 * - kenburns 老照片推移：一张一张整屏、慢慢推拉平移（Ken Burns），叠化 + 漏光转场；棕褐调色、颗粒、灰尘划痕、轻微抖动、电影黑边，
 *   左下打字机字幕、右下橙色相机日期戳。和画幅差太多的照片（竖图放横屏）整张放进来，背后垫一层它自己的虚化放大。
 * - carousel 环形相册：照片围成一圈立在镜面地板上，转一格换一张到正前方（对焦、最亮），两边的往后绕、变小变暗变虚，地上有倒影。
 *
 * ## 分工
 *
 * 照片从哪来、每张配什么字、停多久，是工具层（renderer/src/lib/memoirTools.ts + shared/memoirType.ts）定的；
 * 这里拿到 photos，负责摆位置、排镜头、画、查排版。plan / cameraAt / mainRectOf / layoutReport / sampleSetsOf / sfxPlan 是纯函数
 * （离线自检和落地前检查直接调）。
 *
 * ## 画法
 *
 * 全部 2D canvas：照片先做成「卡片」（白边 + 烤进去的软阴影），再往下做一串越来越虚的小图（高斯金字塔）——
 * 景深按要多虚挑相邻两级叠着画，几十张照片每帧也画得动；镜头快的时候一帧画几张平均（运动模糊）。
 * 环形相册的照片是斜着的，按竖条切开逐条投影（透视）。调色（暖色 / 褪色 / 棕褐）、颗粒、暗角、漏光、灰尘划痕每帧最后整屏叠一层。
 */
; (function () {
  'use strict'

  // ── 小工具 ─────────────────────────────────────────────────────

  const TAU = Math.PI * 2
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
  const clamp01 = (v) => clamp(v, 0, 1)
  const lerp = (a, b, k) => a + (b - a) * k
  const rnd = (seed, i, salt) => {
    const x = Math.sin((seed % 100000) * 0.0001 + (i + 1) * 12.9898 + (salt + 1) * 78.233) * 43758.5453
    return x - Math.floor(x)
  }
  const easeOutCubic = (x) => 1 - Math.pow(1 - clamp01(x), 3)
  const easeInCubic = (x) => Math.pow(clamp01(x), 3)
  const easeInOutCubic = (x) => {
    const t = clamp01(x)
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
  }
  const easeInOutSine = (x) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(x))
  /** 冲过头一点再回来（节点圆点、照片从节点长出来） */
  const easeOutBack = (x) => {
    const t = clamp01(x) - 1
    return 1 + 2.70158 * t * t * t + 1.70158 * t * t
  }
  const smoothstep = (a, b, x) => {
    const t = clamp01((x - a) / Math.max(1e-6, b - a))
    return t * t * (3 - 2 * t)
  }
  const hasCjk = (s) => /[\u2e80-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/.test(String(s || ''))
  const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v.trim())
  const hex2rgb = (hex) => {
    const h = String(hex || '#000000').replace('#', '')
    const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6)
    return [parseInt(v.slice(0, 2), 16) || 0, parseInt(v.slice(2, 4), 16) || 0, parseInt(v.slice(4, 6), 16) || 0]
  }
  const rgba = (hex, a) => {
    const c = hex2rgb(hex)
    return `rgba(${c[0]},${c[1]},${c[2]},${clamp01(a)})`
  }
  const str = (v) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')
  const warn = (m) => {
    if (window.MG && typeof MG.warn === 'function') MG.warn(m)
  }
  const r2 = (v) => Math.round(v * 100) / 100

  // ── 风格 / 配色 / 字体 ──────────────────────────────────────────

  /**
   * 六种风格（key 和 shared/memoirType.ts 的 MEMOIR_STYLES 对得上，自检会比）。
   * sec = 每张默认停多久（含转场）；tr = 转场多长；intro = 开场多长（不含片头字）；font = 照片上那句话的字体；endFont = 片尾字的字体。
   */
  const STYLES = {
    gallery3d: { name: '3D 相册', theme: 'cream', sec: 2.7, tr: 1.05, intro: 2.4, font: 'script', endFont: 'script' },
    polaroid: { name: '拍立得叠放', theme: 'table', sec: 2.5, tr: 0.75, intro: 1.0, font: 'marker', endFont: 'script' },
    filmstrip: { name: '胶片回放', theme: 'film', sec: 2.5, tr: 0.7, intro: 1.3, font: 'type', endFont: 'serif' },
    timeline: { name: '时光轴', theme: 'paper', sec: 2.7, tr: 0.95, intro: 1.2, font: 'serif', endFont: 'serif' },
    kenburns: { name: '老照片推移', theme: 'sepia', sec: 3.4, tr: 1.0, intro: 1.0, font: 'type', endFont: 'serif' },
    carousel: { name: '环形相册', theme: 'nightGold', sec: 2.5, tr: 0.9, intro: 1.5, font: 'script', endFont: 'script' }
  }
  const STYLE_KEYS = Object.keys(STYLES)

  /**
   * 配色档：bg 底色、edge 四周压暗的颜色、glow 中间那团光、bokeh 光斑颜色；
   * tint = [颜色, 强度] 柔光叠一层暖色；haze = [颜色, 强度] 滤色提亮暗部（褪色感）；vignette = [颜色, 强度] 暗角；
   * sepia = 去色再上棕褐的程度；grain 颗粒；dust 灰尘划痕；flicker 放映闪烁；
   * title 片名、sub 副标题、caption 照片上那句话（白字带阴影）、ink 写在相纸 / 纸面上的字、accent 线 / 点 / 日期；
   * endFade 最后淡到的颜色；deco 片尾默认点缀（hearts 爱心 / sparkle 星光 / none）；texture = 真实材质照片（resources/mg/textures）。
   */
  const THEMES = {
    cream: { name: '暖奶油', bg: '#f2dcc0', edge: '#e0bc94', glow: '#fff8ee', bokeh: ['#fff6e8', '#ffe6c6', '#ffd9b0'], tint: ['#ff9a48', 0.16], haze: ['#4a2812', 0.5], vignette: ['#7a4522', 0.26], grain: 0.045, title: '#e2466a', sub: '#9a6a52', caption: '#ffffff', ink: '#3a2a22', accent: '#d9705a', endFade: '#ffffff', deco: 'none' },
    blush: { name: '粉色浪漫', bg: '#f7e0e0', edge: '#e6b8bf', glow: '#fff6f6', bokeh: ['#fff2f4', '#ffd6de', '#ffc4d0'], tint: ['#ff7896', 0.12], haze: ['#4a1a28', 0.42], vignette: ['#8a3a52', 0.24], grain: 0.04, title: '#e03a68', sub: '#a85a72', caption: '#ffffff', ink: '#4a2a32', accent: '#e05a7a', endFade: '#ffffff', deco: 'hearts' },
    sepia: { name: '旧时光', bg: '#2a1e14', edge: '#100a05', glow: '#4a3622', bokeh: [], tint: ['#c98a48', 0.3], sepia: 0.72, haze: ['#3a2814', 0.55], vignette: ['#1a0e06', 0.6], grain: 0.1, dust: true, flicker: 0.035, title: '#f1e3c6', sub: '#c9ad84', caption: '#f4e8d0', ink: '#2a1e14', accent: '#e0a060', endFade: '#000000', deco: 'none' },
    nightGold: { name: '夜色金', bg: '#161118', edge: '#040306', glow: '#3d2c1c', bokeh: ['#f6c56a', '#ffdf9a', '#e9a548'], tint: ['#ffb45a', 0.08], haze: ['#1c130a', 0.35], vignette: ['#000000', 0.5], grain: 0.045, title: '#f2cd7c', sub: '#c7a76a', caption: '#f7e6c2', ink: '#f7e6c2', accent: '#e8b55c', endFade: '#000000', deco: 'sparkle' },
    film: { name: '胶片暗房', bg: '#120e0b', edge: '#030202', glow: '#2e2014', bokeh: [], tint: ['#ff9a40', 0.12], haze: ['#24170c', 0.45], vignette: ['#000000', 0.62], grain: 0.09, flicker: 0.045, dust: true, title: '#f4e9d4', sub: '#c8b18c', caption: '#f4e9d4', ink: '#f4e9d4', accent: '#f0a03c', endFade: '#000000', deco: 'none' },
    paper: { name: '纸页', bg: '#efe6d5', edge: '#d6c6aa', glow: '#fffaf0', texture: 'paper.jpg', bokeh: [], tint: ['#ffae68', 0.08], haze: ['#3e2e1c', 0.25], vignette: ['#5a4228', 0.22], grain: 0.035, title: '#2e2622', sub: '#7a6a5a', caption: '#2e2622', ink: '#2e2622', accent: '#c4573a', endFade: '#ffffff', deco: 'none' },
    table: { name: '木桌', bg: '#6e4a30', edge: '#2c1c10', glow: '#ffdcae', texture: 'wood.jpg', bokeh: [], tint: ['#ff9850', 0.12], haze: ['#24140a', 0.3], vignette: ['#120a04', 0.55], grain: 0.04, title: '#fff2dc', sub: '#ecd6b4', caption: '#26262e', ink: '#26262e', accent: '#e8b070', endFade: '#000000', deco: 'none' },
    mint: { name: '清新薄荷', bg: '#e2efe7', edge: '#c0d8ca', glow: '#f8fffb', bokeh: ['#ffffff', '#e2f6ea', '#cdeedb'], tint: ['#7cd2a8', 0.08], haze: ['#18362a', 0.22], vignette: ['#2a5a46', 0.16], grain: 0.03, title: '#1d8a63', sub: '#4f8a72', caption: '#ffffff', ink: '#1f3a2e', accent: '#1d8a63', endFade: '#ffffff', deco: 'sparkle' }
  }
  const THEME_KEYS = Object.keys(THEMES)
  const TEXTURE_BASE = 'kb-mg://lib/mg/textures/'

  /**
   * 字体：系统 / 字体包里有的（参考片那种手写花体 Windows 上落到 Segoe Script；中文落到马善政 / 霞鹜文楷 / 楷体）。
   * est = 量不了字时西文每个字母按多宽估（100px 字号下）；weight 字重。
   */
  const FONTS = {
    script: { name: '手写花体', latin: '"Great Vibes","Allura","Dancing Script","Brush Script MT","Segoe Script","Gabriola"', cjk: '"Ma Shan Zheng","LXGW WenKai","ZCOOL XiaoWei","STXingkai","KaiTi","STKaiti"', generic: 'cursive', weight: '700', est: 50 },
    marker: { name: '马克笔', latin: '"Permanent Marker","Ink Free","Segoe Print","Segoe Script"', cjk: '"ZCOOL KuaiLe","Ma Shan Zheng","LXGW WenKai","KaiTi"', generic: 'cursive', weight: '400', est: 56 },
    type: { name: '打字机', latin: '"Courier Prime","Courier New","Consolas"', cjk: '"Noto Serif SC","FangSong","SimSun"', generic: 'monospace', weight: '700', est: 60 },
    serif: { name: '衬线', latin: '"Playfair Display","Georgia","Palatino Linotype","Times New Roman"', cjk: '"Noto Serif SC","Source Han Serif SC","SimSun"', generic: 'serif', weight: '700', est: 52 },
    sans: { name: '黑体', latin: '"Montserrat","Segoe UI","Arial"', cjk: '"Noto Sans SC","Microsoft YaHei"', generic: 'sans-serif', weight: '600', est: 56 }
  }
  const FONT_KEYS = Object.keys(FONTS)

  // ── 量字 ───────────────────────────────────────────────────────

  let measureCtx = null
  const measureCache = new Map()
  /** 量字用的画布（渲染层 / 挂载时给真画布；离线自检不给就按估的） */
  function setMeasure(ctx) {
    measureCtx = ctx && typeof ctx.measureText === 'function' ? ctx : null
    measureCache.clear()
  }
  /** canvas 的 font 串：有中文就中文字体排前面（标点、数字跟着中文字体走） */
  function fontCss(sheet, fontKey, px, text) {
    const F = FONTS[fontKey] || FONTS.serif
    const fam = hasCjk(text) ? `${F.cjk},${F.latin}` : `${F.latin},${F.cjk}`
    const custom = sheet && sheet.font ? `"${sheet.font}",` : ''
    return `${F.weight} ${Math.max(1, px).toFixed(2)}px ${custom}${fam},${F.generic}`
  }
  /** 一行字在 px 字号下多宽（px） */
  function textWidth(sheet, fontKey, text, px) {
    const s = String(text || '')
    const key = `${(sheet && sheet.font) || ''}|${fontKey}|${s}`
    let w100 = measureCache.get(key)
    if (w100 === undefined) {
      w100 = 0
      if (measureCtx) {
        measureCtx.font = fontCss(sheet, fontKey, 100, s)
        w100 = Number(measureCtx.measureText(s).width) || 0
      }
      if (!(w100 > 0)) {
        const F = FONTS[fontKey] || FONTS.serif
        for (const ch of s) w100 += hasCjk(ch) ? 100 : /\s/.test(ch) ? 28 : /[A-Z]/.test(ch) ? F.est * 1.25 : F.est
      }
      measureCache.set(key, w100)
    }
    return (w100 * px) / 100
  }
  /** 一句话折两行（中文对半、西文按空格挑最匀的地方） */
  function splitTwo(text) {
    const s = String(text || '').trim()
    if (hasCjk(s)) {
      const chars = [...s]
      if (chars.length < 6) return [s]
      const mid = Math.ceil(chars.length / 2)
      return [chars.slice(0, mid).join(''), chars.slice(mid).join('')]
    }
    const parts = s.split(/\s+/).filter(Boolean)
    if (parts.length < 2) return [s]
    let best = 1
    let bestD = Infinity
    for (let i = 1; i < parts.length; i += 1) {
      const d = Math.abs(parts.slice(0, i).join(' ').length - parts.slice(i).join(' ').length)
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    return [parts.slice(0, best).join(' '), parts.slice(best).join(' ')]
  }
  /**
   * 一段字装进 maxW 宽：先按 px 量，太宽就缩（最小 minPx），还装不下折两行再缩。
   * 返回 { lines, px, w, long }（long = 缩到最小、折了行还是装不下）。
   */
  function fitText(sheet, fontKey, text, maxW, px, minPx) {
    const s = String(text || '').trim()
    if (!s) return null
    const one = textWidth(sheet, fontKey, s, px)
    if (one <= maxW) return { lines: [s], px, w: one, long: false }
    const k = maxW / one
    if (px * k >= minPx) return { lines: [s], px: px * k, w: maxW, long: false }
    const two = splitTwo(s)
    if (two.length === 2) {
      const w2 = Math.max(textWidth(sheet, fontKey, two[0], px), textWidth(sheet, fontKey, two[1], px))
      const px2 = Math.min(px, (px * maxW) / w2)
      if (px2 >= minPx * 0.98) return { lines: two, px: px2, w: (w2 * px2) / px, long: false }
      return { lines: two, px: minPx, w: (w2 * minPx) / px, long: true }
    }
    return { lines: [s], px: minPx, w: (one * minPx) / px, long: true }
  }

  // ── 规划：photos → 每张摆在哪、镜头每一拍到哪 ──────────────────

  /**
   * 参数 → 排好的「表」（纯函数）：
   * spec = { style, theme, photos:[{ key, caption, date, aspect, px, focus }], width, height, duration, seed, secPerPhoto, title, ending, … }
   *
   * 时间：开场（片头字 + 开场动作）→ 每张照片一拍（land 落稳 → leave 开始走，转场 tr 秒走到下一张）→ 片尾（片名 + 淡出）。
   */
  function plan(spec) {
    const S = spec || {}
    const notes = []
    const style = STYLES[S.style] ? S.style : 'gallery3d'
    if (S.style && !STYLES[S.style]) notes.push(`没有风格「${S.style}」，用了 gallery3d 3D 相册（有：${STYLE_KEYS.join(' / ')}）`)
    const ST = STYLES[style]
    const themeKey = THEMES[S.theme] ? S.theme : ST.theme
    if (S.theme && !THEMES[S.theme]) notes.push(`没有配色「${S.theme}」，用了 ${themeKey}（有：${THEME_KEYS.join(' / ')}）`)
    const base = THEMES[themeKey]
    const cc = S.colors && typeof S.colors === 'object' ? S.colors : {}
    const theme = Object.assign({}, base, {
      bg: isHex(cc.bg) ? cc.bg.trim() : base.bg,
      title: isHex(cc.title) ? cc.title.trim() : base.title,
      caption: isHex(cc.caption) ? cc.caption.trim() : base.caption
    })
    const W = Number(S.width) > 0 ? Number(S.width) : 1920
    const H = Number(S.height) > 0 ? Number(S.height) : 1080
    const portrait = W / H < 1
    const seed = (Number(S.seed) || 20261017) >>> 0
    const photos = (Array.isArray(S.photos) ? S.photos : [])
      .map((p, i) => {
        const o = p && typeof p === 'object' ? p : { key: p }
        const focus = Array.isArray(o.focus) && o.focus.length === 2 ? [clamp01(Number(o.focus[0]) || 0.5), clamp01(Number(o.focus[1]) || 0.42)] : [0.5, 0.42]
        return {
          i,
          key: str(o.key),
          caption: str(o.caption).slice(0, 80),
          date: str(o.date).slice(0, 24),
          aspect: clamp(Number(o.aspect) || 4 / 3, 0.25, 4),
          px: Math.max(0, Number(o.px) || 0),
          focus
        }
      })
      .filter((p) => p.key)
    photos.forEach((p, k) => {
      p.i = k
    })
    if (!photos.length) notes.push('photos 是空的：没有照片')
    const sec = clamp(Number(S.secPerPhoto) || ST.sec, 1.2, 10)
    const tr = Math.min(ST.tr, sec * 0.45)
    const fontKey = FONTS[S.captionFont] ? S.captionFont : ST.font
    const font = typeof S.font === 'string' && S.font.trim() ? S.font.trim().replace(/["\\;{}]/g, '').slice(0, 60) : ''
    const title = str(S.title).slice(0, 60)
    const ending = str(S.ending).slice(0, 60)
    const deco = ['hearts', 'sparkle', 'none'].includes(S.deco) ? S.deco : theme.deco
    const titleDur = title ? 2.6 : 0
    const introEnd = titleDur + ST.intro
    const n = photos.length
    const beats = photos.map((p, i) => {
      const land = introEnd + i * sec
      return { i, photo: i, from: i === 0 ? 0 : land - tr, land, leave: land + sec - tr }
    })
    const outroAt = n ? beats[n - 1].leave : introEnd
    let outroDur = ending ? 3.8 : 1.5
    let total = outroAt + outroDur
    const want = Number(S.duration)
    if (want > total + 0.05) {
      outroDur += want - total
      total = want
    } else if (want > 0 && want < total - 0.05) notes.push(`场景只有 ${r2(want)} 秒，照片要 ${r2(total)} 秒：结尾会被截掉（少放几张或者 secPerPhoto 调短）`)
    const sheet = {
      style,
      themeKey,
      theme,
      W,
      H,
      portrait,
      seed,
      notes,
      sec,
      tr,
      fontKey,
      endFont: FONTS[S.endFont] ? S.endFont : ST.endFont,
      font,
      deco,
      photos,
      beats,
      intro: { at: 0, titleEnd: titleDur, end: introEnd, title, sub: str(S.titleSub).slice(0, 80) },
      outro: { at: outroAt, dur: outroDur, end: outroAt + outroDur, text: ending, sub: str(S.endingSub).slice(0, 80) },
      total: Math.max(0.5, total),
      issues: []
    }
    if (style === 'gallery3d') planGallery(sheet)
    else if (style === 'polaroid') planPolaroid(sheet)
    else if (style === 'filmstrip') planFilm(sheet)
    else if (style === 'timeline') planTimeline(sheet)
    else if (style === 'kenburns') planKenBurns(sheet)
    else planCarousel(sheet)
    planTitles(sheet)
    return sheet
  }

  /** 片头 / 片尾的字：装进画面宽度里（太长缩小，还不行折两行） */
  function planTitles(sheet) {
    const { W, H } = sheet
    const short = Math.min(W, H)
    const maxW = W * 0.84
    const big = sheet.endFont === 'script' ? 0.15 : 0.11
    if (sheet.intro.title) {
      sheet.intro.fit = fitText(sheet, sheet.endFont, sheet.intro.title, maxW, short * big, short * 0.06)
      if (sheet.intro.fit && sheet.intro.fit.long) sheet.issues.push({ what: 'title', block: false, text: sheet.intro.title, at: 1, amount: Math.round(sheet.intro.fit.px) })
      if (sheet.intro.sub) sheet.intro.subFit = fitText(sheet, 'serif', sheet.intro.sub, maxW, short * 0.038, short * 0.024)
    }
    if (sheet.outro.text) {
      sheet.outro.fit = fitText(sheet, sheet.endFont, sheet.outro.text, maxW, short * big, short * 0.06)
      if (sheet.outro.fit && sheet.outro.fit.long) sheet.issues.push({ what: 'title', block: false, text: sheet.outro.text, at: r2(sheet.outro.at + 1.5), amount: Math.round(sheet.outro.fit.px) })
      if (sheet.outro.sub) sheet.outro.subFit = fitText(sheet, 'serif', sheet.outro.sub, maxW, short * 0.038, short * 0.024)
    }
  }
  /** 照片上那句话排一下：装进 maxW 宽（字号 px，最小 minPx），记下排不下的 */
  function planCaption(sheet, p, maxW, px, minPx, fontKey) {
    if (!p.caption) return null
    const fit = fitText(sheet, fontKey || sheet.fontKey, p.caption, maxW, px, minPx)
    if (fit && fit.long) sheet.issues.push({ what: 'caption', block: false, photo: p.i, text: p.caption, at: sheet.beats[p.i] ? r2(sheet.beats[p.i].land) : 0, amount: Math.round(fit.px) })
    return fit
  }

  /** 白边照片卡的尺寸：照片区宽高比 aspect（夹在 0.62–1.8，太扁的裁一点），白边 = 照片短边 × border，整张缩进 boxW × boxH */
  function cardDims(aspect, boxW, boxH, border) {
    const a = clamp(aspect, 0.62, 1.8)
    const b = border * Math.min(a, 1)
    const cw = a + 2 * b
    const ch = 1 + 2 * b
    const k = Math.min(boxW / cw, boxH / ch)
    return { w: cw * k, h: ch * k, pw: a * k, ph: k, b: b * k, a }
  }

  // ── 3D 相册（参考片）────────────────────────────────────────────

  /** 竖直方向的视角（度） */
  const GALLERY_FOV = 38

  /**
   * 照片都正对着镜头，散在三维里：主照片一张接一张往远处排（前推 / 横移 / 升降轮着），
   * 镜头停在每张主照片正前方一个焦距（这时它是原大、对焦），四周填满别的照片（近的少、远的多，都不许挡住主照片），
   * 前推那几段路上专门放一两张贴着镜头扫过去的（糊的、带运动模糊 —— 参考片 16 秒那几帧）。
   * 世界单位：离镜头一个焦距 f 的地方，1 个单位 = 屏幕 1 像素。
   */
  function planGallery(sheet) {
    const { W, H, seed, portrait, photos } = sheet
    const n = photos.length
    const f = H / 2 / Math.tan((GALLERY_FOV * Math.PI) / 360)
    sheet.f = f
    const short = Math.min(W, H)
    const boxW = W * (portrait ? 0.8 : 0.44)
    const boxH = H * (portrait ? 0.48 : 0.54)
    const items = []
    const rests = []
    sheet.moves = []
    let hx = 0
    let hy = 0
    let hz = f
    let side = rnd(seed, 1, 1) < 0.5 ? 1 : -1
    // 前推往哪边斜着走：前推之间自己左右交替（不然前推永远往同一边）
    let dside = rnd(seed, 1, 3) < 0.5 ? 1 : -1
    const pattern = ['dolly', 'pan', 'dolly', 'rise']
    const start = Math.floor(rnd(seed, 2, 2) * 2) * 2
    const heroAt = (i, cam) => galleryRect(sheet, items[i], cam)
    for (let i = 0; i < n; i += 1) {
      const p = photos[i]
      const hd = cardDims(p.aspect, boxW, boxH, 0.045)
      if (i > 0) {
        const mv = pattern[(start + i - 1) % pattern.length]
        sheet.moves.push(mv)
        const jit = (salt) => rnd(seed, i, salt) - 0.5
        let dx = 0
        let dy = 0
        let dz = 0
        if (mv === 'dolly') {
          // 竖屏主照片占了八成宽，横着多走一点（路上扫过去的那张才有地方放，停住时不挡上一张）
          dx = dside * W * (portrait ? 0.92 + jit(3) * 0.16 : 0.5 + jit(3) * 0.14)
          dy = jit(4) * H * (portrait ? 0.12 : 0.22)
          dz = f * 1.15
          dside = -dside
        } else if (mv === 'pan') {
          if (!portrait) {
            dx = side * W * 1.08
            dy = jit(4) * H * 0.18
          } else {
            dy = side * H * 0.8
            dx = jit(4) * W * 0.24
          }
          dz = f * 0.25
        } else {
          if (!portrait) {
            dy = (jit(5) < 0 ? -1 : 1) * H * 0.86
            dx = side * W * 0.3
          } else {
            dx = (jit(5) < 0 ? -1 : 1) * W * 1.02
            dy = side * H * 0.18
          }
          dz = f * 0.55
        }
        // 前面那几张主照片停在这里时不许挡住新的这张（挡了就往旁边多挪一点再试）
        let tries = 0
        let nx = hx + dx
        let ny = hy + dy
        const nz = hz + dz
        for (; tries < 5; tries += 1) {
          const cam = { x: nx, y: ny, z: nz - f, roll: 0 }
          const me = { x: nx, y: ny, z: nz, w: hd.w, h: hd.h, roll: 0 }
          const mr = galleryRect(sheet, me, cam)
          const bad = items.some((o) => {
            if (o.z >= nz) return false
            const r = galleryRect(sheet, o, cam)
            if (!r) return false
            const inView = r.x1 > 0 && r.x0 < W && r.y1 > 0 && r.y0 < H
            return inView && (r.d < f * 0.5 || (r.x0 < mr.x1 && r.x1 > mr.x0 && r.y0 < mr.y1 && r.y1 > mr.y0))
          })
          if (!bad) break
          nx += (portrait ? 0.3 : 0.4) * W * side
          ny += (portrait ? 0.3 : 0.1) * H * (dy >= 0 ? 1 : -1)
        }
        hx = nx
        hy = ny
        hz = nz
        side = -side
      }
      // 主照片在画面里稍微偏一点；停住的时候镜头还在慢慢推、慢慢漂（到达 a → 离开 b）
      const ox = (rnd(seed, i, 6) - 0.5) * W * 0.03
      const oy = (rnd(seed, i, 7) - 0.5) * H * 0.02 - H * 0.008
      const roll = (rnd(seed, i, 8) - 0.5) * 0.035
      const dr = rnd(seed, i, 9) < 0.5 ? -1 : 1
      const c = { x: hx - ox, y: hy - oy, z: hz - f }
      const drift = { x: dr * W * 0.011, y: H * 0.004, z: f * 0.026 }
      rests.push({
        i,
        a: { x: c.x - drift.x, y: c.y - drift.y, z: c.z - drift.z, roll: roll - 0.004 },
        b: { x: c.x + drift.x, y: c.y + drift.y, z: c.z + drift.z, roll: roll + 0.004 }
      })
      items.push({ kind: 'hero', photo: i, beat: i, x: hx, y: hy, z: hz, w: hd.w, h: hd.h, b: hd.b, pw: hd.pw, ph: hd.ph, roll: (rnd(seed, i, 10) - 0.5) * 0.024, bob: rnd(seed, i, 11) })
    }
    sheet.rests = rests
    // ── 填满四周：每个停留位置凑够十来张看得见的（近的两成多、远的为主），都不许挡住主照片、停住时不许贴着镜头 ──
    const pickPhoto = (salt, avoid) => {
      if (n <= 1) return 0
      let k = Math.floor(rnd(seed, salt, 21) * n)
      if (k === avoid) k = (k + 1 + Math.floor(rnd(seed, salt, 22) * (n - 1))) % n
      return k
    }
    const freeAtRests = (cand) => {
      for (const r of rests) {
        for (const cam of [r.a, r.b]) {
          const rc = galleryRect(sheet, cand, cam)
          if (!rc) continue
          if (!(rc.x1 > 0 && rc.x0 < W && rc.y1 > 0 && rc.y0 < H)) continue
          if (rc.d < f * 0.5) return false
          const hero = items[r.i]
          // 主照片停着的时候，旁边近处看得清的不要正好是同一张（照片够多时；远处很小的一张不算）
          if (n >= 3 && cand.photo === hero.photo && rc.d < f * 2.4) return false
          if (cand.z < hero.z) {
            const hr = heroAt(r.i, cam)
            const m = short * 0.03
            if (hr && rc.x0 < hr.x1 + m && rc.x1 > hr.x0 - m && rc.y0 < hr.y1 + m && rc.y1 > hr.y0 - m) return false
          }
        }
      }
      return true
    }
    const fillers = []
    const visibleAt = (cam) =>
      fillers.filter((it) => {
        const rc = galleryRect(sheet, it, cam)
        return rc && rc.x1 > 0 && rc.x0 < W && rc.y1 > 0 && rc.y0 < H
      })
    const crowded = (cand, cam) => {
      const rc = galleryRect(sheet, cand, cam)
      if (!rc) return true
      const ar = (rc.x1 - rc.x0) * (rc.y1 - rc.y0)
      for (const o of fillers.concat(items)) {
        if (Math.abs(o.z - cand.z) > f * 0.7) continue
        const ro = galleryRect(sheet, o, cam)
        if (!ro) continue
        const ix = Math.max(0, Math.min(rc.x1, ro.x1) - Math.max(rc.x0, ro.x0))
        const iy = Math.max(0, Math.min(rc.y1, ro.y1) - Math.max(rc.y0, ro.y0))
        if (ix * iy > 0.4 * Math.min(ar, (ro.x1 - ro.x0) * (ro.y1 - ro.y0))) return true
      }
      return false
    }
    const want = portrait ? 11 : 13
    rests.forEach((r, ri) => {
      const cam = { x: (r.a.x + r.b.x) / 2, y: (r.a.y + r.b.y) / 2, z: (r.a.z + r.b.z) / 2, roll: 0 }
      let have = visibleAt(cam).length
      for (let k = 0; k < 110 && have < want; k += 1) {
        const salt = ri * 997 + k * 13 + 5
        const near = rnd(seed, salt, 1) < 0.24
        const zeta = near ? lerp(0.58, 0.88, rnd(seed, salt, 2)) : lerp(1.3, 3.3, rnd(seed, salt, 2))
        const u = lerp(-0.06, 1.06, rnd(seed, salt, 3)) * W
        const v = lerp(-0.06, 1.06, rnd(seed, salt, 4)) * H
        const pi = pickPhoto(salt, r.i)
        const sPx = (near ? lerp(0.22, 0.34, rnd(seed, salt, 5)) : lerp(0.16, 0.3, rnd(seed, salt, 5))) * (portrait ? W * 0.95 : H)
        const dims = cardDims(photos[pi].aspect, sPx * 1.7, sPx, 0.045)
        const cand = {
          kind: 'filler',
          photo: pi,
          beat: -1,
          x: cam.x + (u - W / 2) * zeta,
          y: cam.y + (v - H / 2) * zeta,
          z: cam.z + zeta * f,
          w: dims.w * zeta,
          h: dims.h * zeta,
          b: dims.b * zeta,
          roll: (rnd(seed, salt, 6) - 0.5) * 0.06,
          bob: rnd(seed, salt, 7)
        }
        if (!freeAtRests(cand) || crowded(cand, cam)) continue
        fillers.push(cand)
        have += 1
      }
    })
    // 前推那几段：路当中贴着镜头放一两张，转场时糊着扫过去（停住时它在镜头后面 / 远处旁边，不挡主照片）
    for (let i = 1; i < n; i += 1) {
      if (sheet.moves[i - 1] !== 'dolly') continue
      const A = rests[i - 1].b
      const B = rests[i].a
      const mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, z: (A.z + B.z) / 2, roll: 0 }
      let placed = 0
      let firstLeft = null
      const startLeft = rnd(seed, i, 31) < 0.5
      for (let k = 0; k < 40 && placed < 2; k += 1) {
        const salt = 50000 + i * 131 + k * 7
        const zeta = lerp(0.26, 0.42, rnd(seed, salt, 1))
        // 两边轮着试（上一张主照片在哪一边，那一边放不下）；放了一张，第二张放另一边
        const left = firstLeft === null ? (k % 2 === 0) === startLeft : !firstLeft
        const u = W * (left ? lerp(0.1, 0.32, rnd(seed, salt, 2)) : lerp(0.68, 0.9, rnd(seed, salt, 2)))
        const v = H * lerp(0.28, 0.72, rnd(seed, salt, 3))
        const pi = pickPhoto(salt, i)
        const sPx = (portrait ? W * 0.7 : H * 0.62) * lerp(0.85, 1.1, rnd(seed, salt, 4))
        const dims = cardDims(photos[pi].aspect, sPx * 1.6, sPx, 0.045)
        const cand = { kind: 'flyby', photo: pi, beat: -1, x: mid.x + (u - W / 2) * zeta, y: mid.y + (v - H / 2) * zeta, z: mid.z + zeta * f, w: dims.w * zeta, h: dims.h * zeta, b: dims.b * zeta, roll: (rnd(seed, salt, 5) - 0.5) * 0.06, bob: 0 }
        if (!freeAtRests(cand)) continue
        fillers.push(cand)
        placed += 1
        if (firstLeft === null) firstLeft = left
      }
    }
    // 照片按远近排好（镜头一直朝 +z 看，z 大的远，先画）
    sheet.items = items.concat(fillers).sort((a, b) => b.z - a.z)
    sheet.heroes = items
    // 照片上那句话：主照片右下角（横图放右上角，参考片「Sweet Feelings」），白色手写体
    for (const it of items) {
      const p = photos[it.photo]
      const wide = it.w / it.h > 1.2
      // 参考片：字高大约是照片高的 8–10%、占照片宽的一半左右（窄的竖图别撑满整个宽）
      const px = Math.min(it.h * (wide ? 0.1 : 0.085), it.w * 0.13)
      p.cap = planCaption(sheet, p, it.w * 0.66, px, Math.min(it.h * 0.05, px))
      p.capAt = wide ? 'tr' : 'br'
    }
    // 光斑（钉在很远的一层上，跟着镜头慢慢移）
    sheet.bokeh = Array.from({ length: portrait ? 22 : 28 }, (_, k) => ({ u: rnd(seed, k, 41), v: rnd(seed, k, 42), r: lerp(0.02, 0.075, rnd(seed, k, 43)) * short, a: lerp(0.18, 0.55, rnd(seed, k, 44)), c: k % 3, ph: rnd(seed, k, 45) * TAU, front: k % 7 === 3 }))
  }

  /** 一张卡片在镜头 cam 下的屏幕外框（带卡片自己的小角度和镜头滚转）；离镜头太近（< 0.04 个焦距）或在后面返回 null */
  function galleryRect(sheet, it, cam) {
    const f = sheet.f
    const d = it.z - cam.z
    if (d < f * 0.04) return null
    const k = f / d
    const W = sheet.W
    const H = sheet.H
    const dx = (it.x - cam.x) * k
    const dy = (it.y - cam.y) * k
    const cr = Math.cos(-(cam.roll || 0))
    const sr = Math.sin(-(cam.roll || 0))
    const px = W / 2 + dx * cr - dy * sr
    const py = H / 2 + dx * sr + dy * cr
    const ang = (it.roll || 0) - (cam.roll || 0)
    const c = Math.abs(Math.cos(ang))
    const s = Math.abs(Math.sin(ang))
    const hw = (it.w * k) / 2
    const hh = (it.h * k) / 2
    const bw = hw * c + hh * s
    const bh = hw * s + hh * c
    return { x0: px - bw, x1: px + bw, y0: py - bh, y1: py + bh, cx: px, cy: py, k, d, ang }
  }

  // ── 拍立得叠放 ─────────────────────────────────────────────────

  /**
   * 桌面是一张平面（世界单位 = 镜头 s = 1 时的屏幕像素）。每张拍立得在桌子中间一块地方随手放（离上一张至少错开一点、转 ±13°），
   * 镜头对着最新那张（扶正一点、推近），最后拉远框住整堆。
   * 拍立得的边：左右上 7%、下边 30%（照片区的高）；横图用宽幅（照片区 1.5:1）。
   */
  function planPolaroid(sheet) {
    const { W, H, seed, portrait, photos } = sheet
    const n = photos.length
    const boxW = W * (portrait ? 0.72 : 0.36)
    const boxH = H * (portrait ? 0.44 : 0.66)
    const cards = []
    const spread = 1 + Math.min(1, n / 14)
    const sx = W * (portrait ? 0.14 : 0.22) * spread
    const sy = H * (portrait ? 0.16 : 0.14) * spread
    for (let i = 0; i < n; i += 1) {
      const p = photos[i]
      const wide = p.aspect > 1.25
      const pa = wide ? 1.5 : 1
      const cw = pa + 0.14
      const ch = 1 + 0.07 + 0.3
      const k = Math.min(boxW / cw, boxH / ch)
      const prev = cards[i - 1]
      let best = null
      for (let t = 0; t < 14; t += 1) {
        const x = (rnd(seed, i * 17 + t, 1) - 0.5) * 2 * sx
        const y = (rnd(seed, i * 17 + t, 2) - 0.5) * 2 * sy
        const away = prev ? Math.hypot(x - prev.x, y - prev.y) / (cw * k) : 1
        const sc = Math.abs(away - 0.42) + Math.hypot(x / sx, y / sy) * 0.25
        if (!best || sc < best.sc) best = { x, y, sc }
      }
      const rot = (rnd(seed, i, 3) - 0.5) * 0.46
      cards.push({ photo: i, x: best.x, y: best.y, rot, w: cw * k, h: ch * k, pw: pa * k, ph: k, side: 0.07 * k, top: 0.07 * k, bottom: 0.3 * k, wide })
      p.cap = planCaption(sheet, p, pa * k * 0.9, k * 0.13, k * 0.07)
    }
    sheet.cards = cards
    sheet.poses = cards.map((c, i) => {
      const s = 0.97 + rnd(seed, i, 4) * 0.05
      const a = { cx: lerp(c.x, 0, 0.12), cy: lerp(c.y, 0, 0.12), s, r: c.rot * 0.32 }
      return { a, b: { cx: a.cx * 0.98, cy: a.cy * 0.98, s: s * 1.035, r: a.r * 0.97 } }
    })
    // 片尾：拉远框住整堆
    if (cards.length) {
      let x0 = Infinity
      let x1 = -Infinity
      let y0 = Infinity
      let y1 = -Infinity
      for (const c of cards) {
        const bw = (c.w * Math.abs(Math.cos(c.rot)) + c.h * Math.abs(Math.sin(c.rot))) / 2
        const bh = (c.w * Math.abs(Math.sin(c.rot)) + c.h * Math.abs(Math.cos(c.rot))) / 2
        x0 = Math.min(x0, c.x - bw)
        x1 = Math.max(x1, c.x + bw)
        y0 = Math.min(y0, c.y - bh)
        y1 = Math.max(y1, c.y + bh)
      }
      sheet.endPose = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s: Math.min(1, (W * 0.86) / (x1 - x0), (H * 0.82) / (y1 - y0)), r: 0 }
    } else sheet.endPose = { cx: 0, cy: 0, s: 1, r: 0 }
  }

  // ── 胶片回放 ───────────────────────────────────────────────────

  /**
   * 一条胶片：横屏横着（斜 −3°）、竖屏竖着；片框 3:2（竖屏 2:3），齿孔在两边。
   * 走向坐标 u（沿胶片，一格 pitch），镜头 o = 现在正中是第几格（小数）。字幕在胶片外面（横屏下面、竖屏底部）。
   */
  function planFilm(sheet) {
    const { W, H, portrait, photos } = sheet
    const across = portrait ? W : H
    const band = across * (portrait ? 0.68 : 0.54)
    const win = band * 0.7
    const along = win * 1.5
    const pitch = along + band * 0.075
    sheet.film = { band, win, along, pitch, angle: portrait ? 0.02 : -0.052, vertical: portrait }
    const short = Math.min(W, H)
    for (const p of photos) p.cap = planCaption(sheet, p, W * 0.84, short * 0.044, short * 0.026)
  }

  // ── 时光轴 ─────────────────────────────────────────────────────

  /**
   * 一条线：横屏从左往右（节点间距 0.56 屏宽，照片上下交替、日期 + 一句话在线的另一边），
   * 竖屏从上往下（线在左边 18%，照片在右边，日期在照片上面、一句话在下面）。世界单位 = 镜头 s = 1 时的屏幕像素。
   */
  function planTimeline(sheet) {
    const { W, H, portrait, photos, seed } = sheet
    const short = Math.min(W, H)
    const nodes = []
    if (!portrait) {
      // 节点间距不到半屏：停在一个节点时左右邻居露出一截（平移的路上不是一整屏空纸）
      const gap = W * 0.46
      photos.forEach((p, i) => {
        const up = i % 2 === 0
        const d = cardDims(p.aspect, W * 0.4, H * 0.5, 0.04)
        const x = i * gap
        const cardCy = up ? -(H * 0.07 + d.h / 2) : H * 0.07 + d.h / 2
        const dateY = up ? H * 0.1 : -H * 0.1
        const capY = up ? H * 0.18 : -H * 0.18
        const date = p.date ? fitText(sheet, 'serif', p.date, W * 0.4, short * 0.082, short * 0.045) : null
        p.cap = planCaption(sheet, p, W * 0.4, short * 0.046, short * 0.028, 'serif')
        nodes.push({ photo: i, x, y: 0, up, card: { x: x + (rnd(seed, i, 2) - 0.5) * W * 0.02, y: cardCy, w: d.w, h: d.h, b: d.b, rot: (rnd(seed, i, 3) - 0.5) * 0.05 }, dateAt: { x, y: dateY }, capAt: { x, y: capY }, date })
      })
      sheet.line = { vertical: false, gap }
    } else {
      const gap = H * 0.46
      const lx = -W * 0.36
      photos.forEach((p, i) => {
        const d = cardDims(p.aspect, W * 0.66, H * 0.33, 0.04)
        const y = i * gap
        const cx = lx + W * 0.07 + d.w / 2
        const date = p.date ? fitText(sheet, 'serif', p.date, W * 0.64, short * 0.095, short * 0.05) : null
        p.cap = planCaption(sheet, p, W * 0.66, short * 0.052, short * 0.032, 'serif')
        nodes.push({ photo: i, x: lx, y, up: true, card: { x: cx, y: y + d.h * 0.02, w: d.w, h: d.h, b: d.b, rot: (rnd(seed, i, 3) - 0.5) * 0.04 }, dateAt: { x: lx + W * 0.07, y: y - d.h / 2 - H * 0.035 }, capAt: { x: lx + W * 0.07, y: y + d.h / 2 + H * 0.045 }, date })
      })
      sheet.line = { vertical: true, gap, x: lx }
    }
    sheet.nodes = nodes
    // 每个节点的镜头：把照片、日期、一句话一起框在画面中间
    sheet.poses = nodes.map((nd, i) => {
      const ys = [nd.card.y - nd.card.h / 2, nd.card.y + nd.card.h / 2, nd.dateAt.y, nd.capAt.y]
      const cy = (Math.min(...ys) + Math.max(...ys)) / 2
      const cx = sheet.line.vertical ? 0 : nd.x
      const s = 0.98 + rnd(seed, i, 5) * 0.04
      return { a: { cx: cx - (sheet.line.vertical ? 0 : W * 0.006), cy: sheet.line.vertical ? nd.y + H * 0.02 - H * 0.006 : cy, s, r: 0 }, b: { cx: cx + (sheet.line.vertical ? 0 : W * 0.006), cy: sheet.line.vertical ? nd.y + H * 0.02 + H * 0.006 : cy, s: s * 1.03, r: 0 } }
    })
    // 片尾：退远看最后几个节点（最多五个）
    const tail = nodes.slice(-5)
    if (tail.length) {
      let x0 = Infinity
      let x1 = -Infinity
      let y0 = Infinity
      let y1 = -Infinity
      for (const nd of tail) {
        x0 = Math.min(x0, nd.card.x - nd.card.w / 2, nd.x - W * 0.2)
        x1 = Math.max(x1, nd.card.x + nd.card.w / 2, nd.x + W * 0.2)
        y0 = Math.min(y0, nd.card.y - nd.card.h / 2, nd.dateAt.y - short * 0.05)
        y1 = Math.max(y1, nd.card.y + nd.card.h / 2, nd.capAt.y + short * 0.05)
      }
      sheet.endPose = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s: Math.min(1, (W * 0.9) / (x1 - x0), (H * 0.86) / (y1 - y0)), r: 0 }
    } else sheet.endPose = { cx: 0, cy: 0, s: 1, r: 0 }
  }

  // ── 老照片推移 ─────────────────────────────────────────────────

  /**
   * 每张整屏（cover）慢慢推拉平移；照片和画幅宽高比差太多（> 1.45 倍，竖图放横屏）就整张放进来（fit，白边 + 阴影），背后垫它自己的虚化放大。
   * 推拉：偶数张从 1.13 推到 1.0 以内、奇数张反过来；平移在多出来的那圈里从一个点走到另一个点。
   */
  function planKenBurns(sheet) {
    const { W, H, seed, photos, portrait } = sheet
    const A = W / H
    sheet.kb = photos.map((p, i) => {
      const ratio = Math.max(p.aspect / A, A / p.aspect)
      const mode = ratio > 1.45 ? 'fit' : 'cover'
      const zin = i % 2 === 0
      const z0 = zin ? 1.0 : 1.13
      const z1 = zin ? 1.13 : 1.0
      const ang = rnd(seed, i, 1) * TAU
      const amp = 0.9
      return { photo: i, mode, z0, z1, p0: [Math.cos(ang) * amp, Math.sin(ang) * amp * 0.7], p1: [-Math.cos(ang) * amp * 0.6, -Math.sin(ang) * amp * 0.5] }
    })
    // 横屏加电影黑边（上下各 7%）
    sheet.letterbox = portrait ? 0 : H * 0.07
    const short = Math.min(W, H)
    for (const p of photos) p.cap = planCaption(sheet, p, W * (portrait ? 0.84 : 0.62), short * 0.042, short * 0.027)
  }

  // ── 环形相册 ───────────────────────────────────────────────────

  /**
   * 照片立成一圈（都朝外），镜头在圈外正前方；转一格换一张到正前方（离镜头一个焦距 = 原大）。
   * 张数少于 7 张时重复着填满一圈。世界单位：离镜头一个焦距处 1 单位 = 屏幕 1 像素。
   */
  function planCarousel(sheet) {
    const { W, H, portrait, photos } = sheet
    const n = photos.length
    const f = H / 2 / Math.tan((GALLERY_FOV * Math.PI) / 360)
    sheet.f = f
    // 一圈至少 10 格（照片少就重复着填）：正前方左右各露出两张，不显得空
    const N = Math.max(n, 10)
    const ch = H * (portrait ? 0.3 : 0.5)
    const cards = Array.from({ length: N }, (_, k) => {
      const p = photos[k % Math.max(1, n)]
      const d = cardDims(p ? p.aspect : 1.33, (portrait ? W * 0.62 : W * 0.34), ch, 0.04)
      return { slot: k, photo: n ? k % n : 0, w: d.w, h: d.h, b: d.b }
    })
    const maxW = Math.max(...cards.map((c) => c.w))
    const R = Math.max((1.08 * maxW * N) / TAU, W * (portrait ? 0.55 : 0.45))
    sheet.ring = { N, R, cz: f + R, y: H * 0.04, cards, floor: H * 0.04 + ch / 2 + H * 0.012 }
    const short = Math.min(W, H)
    for (const p of photos) p.cap = planCaption(sheet, p, W * 0.8, short * 0.06, short * 0.034)
  }

  // ── 镜头 ───────────────────────────────────────────────────────

  /**
   * t 秒在哪一拍：intro（开场，e 从片头字走完算起）/ hold（第 i 张停着，e = 停了几成）/
   * move（从第 i 张走向第 i+1 张，e = 走了几成）/ outro（片尾，e = 片尾过了几成）。
   */
  function beatAt(sheet, t) {
    const B = sheet.beats
    const n = B.length
    if (!n || t < B[0].land) {
      const t0 = sheet.intro.titleEnd
      const t1 = n ? B[0].land : sheet.intro.end
      return { i: 0, phase: 'intro', e: clamp01((t - t0) / Math.max(0.01, t1 - t0)) }
    }
    for (let i = 0; i < n; i += 1) {
      const b = B[i]
      if (t < b.leave) return { i, phase: 'hold', e: clamp01((t - b.land) / Math.max(0.01, b.leave - b.land)) }
      if (i + 1 < n && t < B[i + 1].land) return { i, phase: 'move', e: clamp01((t - b.leave) / Math.max(0.01, B[i + 1].land - b.leave)) }
    }
    return { i: n - 1, phase: 'outro', e: clamp01((t - sheet.outro.at) / Math.max(0.01, sheet.outro.dur)) }
  }
  /** 平面镜头 { cx, cy, s, r } 插值（缩放按对数插） */
  const lerp2D = (a, b, e) => ({ cx: lerp(a.cx, b.cx, e), cy: lerp(a.cy, b.cy, e), s: Math.exp(lerp(Math.log(Math.max(1e-6, a.s)), Math.log(Math.max(1e-6, b.s)), e)), r: lerp(a.r || 0, b.r || 0, e) })
  const lerp3D = (a, b, e) => ({ x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), z: lerp(a.z, b.z, e), roll: lerp(a.roll || 0, b.roll || 0, e) })

  /** 3D 相册的镜头 { x, y, z, roll, df }（df = 对焦距离）：贴脸往后拉开 → 停住慢慢推 → 缓入缓出走到下一张（焦点跟着换）→ 片尾往最后一张里推 */
  function camGallery(sheet, t) {
    const R = sheet.rests
    const f = sheet.f
    const HZ = sheet.heroes
    if (!R.length) return { x: 0, y: 0, z: 0, roll: 0, df: f }
    const ph = beatAt(sheet, t)
    if (ph.phase === 'intro') {
      const A = R[0].a
      // 片头字那几秒停在贴脸的地方（一片糊），然后慢慢往后拉（参考片前一秒多都是糊的）；焦点一直在停住时的距离 —— 退到位才清楚
      const st = lerp3D({ x: A.x, y: A.y, z: A.z + f * 0.6, roll: A.roll + 0.03 }, A, easeInOutCubic(ph.e))
      st.df = HZ[0].z - A.z
      return st
    }
    if (ph.phase === 'hold') {
      const r = R[ph.i]
      const st = lerp3D(r.a, r.b, ph.e)
      st.df = HZ[ph.i].z - st.z
      return st
    }
    if (ph.phase === 'move') {
      const e = easeInOutCubic(ph.e)
      const st = lerp3D(R[ph.i].b, R[ph.i + 1].a, e)
      // 前推走一条弧线（中间稍微抬一点），不是直线滑过去
      if (sheet.moves[ph.i] === 'dolly') st.y -= Math.sin(Math.PI * e) * sheet.H * 0.04
      const d0 = Math.max(f * 0.3, HZ[ph.i].z - st.z)
      const d1 = Math.max(f * 0.3, HZ[ph.i + 1].z - st.z)
      st.df = lerp(d0, d1, smoothstep(0.2, 0.8, ph.e))
      return st
    }
    // 片尾：往最后一张里推（它变大、虚掉），同时整片淡到底色
    const r = R[R.length - 1]
    const st = Object.assign({}, r.b)
    st.z += f * 0.7 * easeInCubic(clamp01((t - sheet.outro.at) / 1.3))
    st.df = HZ[HZ.length - 1].z - r.b.z
    return st
  }
  /** 拍立得的镜头 { cx, cy, s, r }：开场空桌面慢慢推近 → 停住慢慢推 → 转场前七成走到下一张（新的一张后半段落下来）→ 片尾拉远看整堆 */
  function camPolaroid(sheet, t) {
    const P = sheet.poses
    if (!P.length) return { cx: 0, cy: 0, s: 1, r: 0 }
    const ph = beatAt(sheet, t)
    if (ph.phase === 'intro') {
      const a = P[0].a
      return lerp2D({ cx: a.cx * 0.6, cy: a.cy * 0.6, s: a.s * 0.8, r: a.r * 0.4 }, a, easeInOutSine(ph.e))
    }
    if (ph.phase === 'hold') return lerp2D(P[ph.i].a, P[ph.i].b, ph.e)
    if (ph.phase === 'move') return lerp2D(P[ph.i].b, P[ph.i + 1].a, easeInOutCubic(ph.e / 0.72))
    return lerp2D(P[P.length - 1].b, sheet.endPose, easeInOutCubic(clamp01((t - sheet.outro.at) / 1.4)))
  }
  /** 胶片的镜头 { o, s }：o = 正中是第几格（小数），s = 推近一点 */
  function camFilm(sheet, t) {
    const ph = beatAt(sheet, t)
    const n = sheet.beats.length
    if (ph.phase === 'intro') return { o: lerp(-1.7, 0, easeOutCubic(ph.e)), s: 1 }
    if (ph.phase === 'hold') return { o: ph.i + 0.04 * ph.e, s: 1 + 0.03 * easeInOutSine(ph.e) }
    if (ph.phase === 'move') return { o: lerp(ph.i + 0.04, ph.i + 1, easeInOutCubic(ph.e)), s: lerp(1.03, 1, easeInOutSine(ph.e)) }
    return { o: Math.max(0, n - 1) + 0.04 + 1.9 * easeInCubic(clamp01((t - sheet.outro.at) / 1.2)), s: 1 }
  }
  /** 时光轴的镜头 { cx, cy, s, r }：开场从线的起头滑进来 → 停住慢慢推 → 沿线平移（中间稍微退远一点）→ 片尾退远看最后几个节点 */
  function camTimeline(sheet, t) {
    const P = sheet.poses
    if (!P.length) return { cx: 0, cy: 0, s: 1, r: 0 }
    const ph = beatAt(sheet, t)
    const v = sheet.line.vertical
    if (ph.phase === 'intro') {
      const a = P[0].a
      return lerp2D({ cx: a.cx - (v ? 0 : sheet.W * 0.5), cy: a.cy - (v ? sheet.H * 0.45 : 0), s: a.s * 0.92, r: 0 }, a, easeOutCubic(ph.e))
    }
    if (ph.phase === 'hold') return lerp2D(P[ph.i].a, P[ph.i].b, ph.e)
    if (ph.phase === 'move') {
      const st = lerp2D(P[ph.i].b, P[ph.i + 1].a, easeInOutCubic(ph.e))
      st.s *= 1 - 0.08 * Math.sin(Math.PI * ph.e)
      return st
    }
    return lerp2D(P[P.length - 1].b, sheet.endPose, easeInOutCubic(clamp01((t - sheet.outro.at) / 1.4)))
  }
  /** 环形相册的镜头 { phi }：phi = 正前方是第几格（小数）；开场整圈转进来，停住时极慢地转，片尾越转越快 */
  function camCarousel(sheet, t) {
    const ph = beatAt(sheet, t)
    const n = sheet.beats.length
    if (ph.phase === 'intro') return { phi: lerp(-1.4, 0, easeOutCubic(ph.e)) }
    if (ph.phase === 'hold') return { phi: ph.i + 0.05 * ph.e }
    if (ph.phase === 'move') return { phi: lerp(ph.i + 0.05, ph.i + 1, easeInOutCubic(ph.e)) }
    return { phi: Math.max(0, n - 1) + 0.05 + 1.7 * easeInCubic(clamp01((t - sheet.outro.at) / 1.5)) }
  }
  /** 老照片推移：第 i 张在 t 秒的推拉（scale）和平移（-1..1，按多出来的那圈算）；e = 这张露出来的那段里走了几成 */
  function kbStateOf(sheet, i, t) {
    const b = sheet.beats[i]
    const k = sheet.kb[i]
    const t0 = i === 0 ? 0 : b.from
    const t1 = i + 1 < sheet.beats.length ? b.leave + sheet.tr : sheet.total
    const e = clamp01((t - t0) / Math.max(0.01, t1 - t0))
    const ee = easeInOutSine(e) * 0.7 + e * 0.3
    return { e, scale: lerp(k.z0, k.z1, ee), px: lerp(k.p0[0], k.p1[0], ee), py: lerp(k.p0[1], k.p1[1], ee) }
  }

  /** 镜头在 t 秒的状态（按风格各是各的） */
  function cameraAt(sheet, t) {
    if (sheet.style === 'gallery3d') return camGallery(sheet, t)
    if (sheet.style === 'polaroid') return camPolaroid(sheet, t)
    if (sheet.style === 'filmstrip') return camFilm(sheet, t)
    if (sheet.style === 'timeline') return camTimeline(sheet, t)
    if (sheet.style === 'carousel') return camCarousel(sheet, t)
    const ph = beatAt(sheet, t)
    return { photo: ph.i, phase: ph.phase }
  }

  // ── 屏幕上的框（排版检查 / 抽帧共用）──────────────────────────────

  /** 平面镜头：世界点 → 屏幕（画面中心 + s · R(−r) · (世界 − 镜头中心)） */
  function toScreen2D(sheet, st, x, y) {
    const dx = x - st.cx
    const dy = y - st.cy
    const c = Math.cos(-st.r)
    const s = Math.sin(-st.r)
    return [sheet.W / 2 + st.s * (dx * c - dy * s), sheet.H / 2 + st.s * (dx * s + dy * c)]
  }
  /** 平面上一个转了 rot 的矩形（中心 x, y、宽高 w, h）在镜头下的屏幕外框 */
  function rect2D(sheet, st, x, y, w, h, rot) {
    const c = Math.cos(rot || 0)
    const s = Math.sin(rot || 0)
    let x0 = Infinity
    let x1 = -Infinity
    let y0 = Infinity
    let y1 = -Infinity
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const lx = (u * w) / 2
      const ly = (v * h) / 2
      const p = toScreen2D(sheet, st, x + lx * c - ly * s, y + lx * s + ly * c)
      x0 = Math.min(x0, p[0])
      x1 = Math.max(x1, p[0])
      y0 = Math.min(y0, p[1])
      y1 = Math.max(y1, p[1])
    }
    return { x0, x1, y0, y1 }
  }
  /** 胶片：第 k 格片框中心在屏幕上的位置（镜头 o、推近 s），和片框在屏幕上的宽高 */
  function filmFrameOf(sheet, k, st) {
    const F = sheet.film
    const u = (k - st.o) * F.pitch * st.s
    const ang = F.angle
    const dirx = F.vertical ? -Math.sin(ang) : Math.cos(ang)
    const diry = F.vertical ? Math.cos(ang) : Math.sin(ang)
    const cx = sheet.W / 2 + dirx * u
    const cy = sheet.H / 2 + diry * u - (F.vertical ? sheet.H * 0.06 : sheet.H * 0.04)
    const fw = (F.vertical ? F.win : F.along) * st.s
    const fh = (F.vertical ? F.along : F.win) * st.s
    return { cx, cy, w: fw, h: fh, ang }
  }
  /** 环形相册：第 slot 格卡片在镜头 phi 下的三维位置（中心）、朝向角 th（0 = 正对镜头）、离镜头的深度 */
  function ringPose(sheet, slot, phi) {
    const G = sheet.ring
    let th = ((slot - phi) * TAU) / G.N
    th = Math.atan2(Math.sin(th), Math.cos(th))
    const x = G.R * Math.sin(th)
    const z = G.cz - G.R * Math.cos(th)
    return { th, x, y: G.y, z }
  }
  /** 环形相册：卡片上一点（局部横坐标 lx、竖坐标 ly）→ 屏幕 [x, y, 深度] */
  function ringProject(sheet, pose, lx, ly) {
    const f = sheet.f
    const x = pose.x + lx * Math.cos(pose.th)
    const z = pose.z + lx * Math.sin(pose.th)
    const y = pose.y + ly
    const d = Math.max(f * 0.05, z)
    return [sheet.W / 2 + (f * x) / d, sheet.H / 2 + (f * y) / d, d]
  }

  /**
   * 第 i 张「主照片」在 t 秒的屏幕外框 { x0, x1, y0, y1 }（排版检查 / 自检用）：
   * 3D 相册 = 主照片卡、拍立得 = 这一张、胶片 = 这一格片框、时光轴 = 这个节点的照片、
   * 老照片 = 整屏（cover）或放进来的那张（fit）、环形相册 = 转到正前方的那张。
   */
  function mainRectOf(sheet, i, t) {
    const W = sheet.W
    const H = sheet.H
    if (sheet.style === 'gallery3d') return galleryRect(sheet, sheet.heroes[i], camGallery(sheet, t))
    if (sheet.style === 'polaroid') {
      const c = sheet.cards[i]
      return rect2D(sheet, camPolaroid(sheet, t), c.x, c.y, c.w, c.h, c.rot)
    }
    if (sheet.style === 'filmstrip') {
      const fr = filmFrameOf(sheet, i, camFilm(sheet, t))
      const c = Math.abs(Math.cos(fr.ang))
      const s = Math.abs(Math.sin(fr.ang))
      const bw = (fr.w * c + fr.h * s) / 2
      const bh = (fr.w * s + fr.h * c) / 2
      return { x0: fr.cx - bw, x1: fr.cx + bw, y0: fr.cy - bh, y1: fr.cy + bh }
    }
    if (sheet.style === 'timeline') {
      const nd = sheet.nodes[i]
      return rect2D(sheet, camTimeline(sheet, t), nd.card.x, nd.card.y, nd.card.w, nd.card.h, nd.card.rot)
    }
    if (sheet.style === 'kenburns') {
      const r = kbFitRect(sheet, i, kbStateOf(sheet, i, t))
      return r.mode === 'cover' ? { x0: 0, x1: W, y0: sheet.letterbox, y1: H - sheet.letterbox, cover: true } : r
    }
    const st = camCarousel(sheet, t)
    const card = sheet.ring.cards[i % sheet.ring.N]
    const pose = ringPose(sheet, i % sheet.ring.N, st.phi)
    const pts = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([u, v]) => ringProject(sheet, pose, (u * card.w) / 2, (v * card.h) / 2))
    return { x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])) }
  }
  /** 老照片推移：第 i 张在这一刻画在哪（cover = 盖满整屏，按推拉放大；fit = 整张放进来，留边） */
  function kbFitRect(sheet, i, ks) {
    const W = sheet.W
    const H = sheet.H - sheet.letterbox * 2
    const p = sheet.photos[i]
    const k = sheet.kb[i]
    if (k.mode === 'cover') {
      const base = Math.max(W / p.aspect, H)
      const h = base * ks.scale
      const w = h * p.aspect
      const ox = ((w - W) / 2) * ks.px
      const oy = ((h - H) / 2) * ks.py
      const cx = W / 2 + ox
      const cy = sheet.H / 2 + oy
      return { mode: 'cover', x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2, w, h, cx, cy }
    }
    const fitH = Math.min(H * 0.84, (W * 0.84) / p.aspect)
    const h = fitH * (0.94 + 0.06 * ks.scale)
    const w = h * p.aspect
    const cx = W / 2 + W * 0.012 * ks.px
    const cy = sheet.H / 2 + H * 0.01 * ks.py
    return { mode: 'fit', x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2, w, h, cx, cy }
  }

  /**
   * 排版检查：每张照片落稳那一刻、要走之前那一刻，按屏幕外框查：
   * - cut：主照片有一截在画框外（不该出画的风格）—— 退回；
   * - cover：3D 相册里有别的照片挡在主照片前面 —— 退回；
   * - small：主照片短边不到画面短边的 22%（看不清）—— 提醒；
   * - lowres：照片原图比画出来的小一截（会糊）—— 提醒；
   * - caption / title：一句话 / 片名太长，缩到最小折了行还是装不下 —— 提醒；
   * - fast：每张停不到 1.6 秒 —— 提醒。
   * 返回 [{ what, block, photo, text, at, amount }]。
   */
  function layoutReport(sheet) {
    const W = sheet.W
    const H = sheet.H
    const short = Math.min(W, H)
    const inset = short * 0.01
    const out = []
    for (const b of sheet.beats) {
      const p = sheet.photos[b.photo]
      for (const t of [b.land + 0.05, b.leave - 0.05]) {
        const r = mainRectOf(sheet, b.photo, t)
        if (!r) {
          out.push({ what: 'cut', block: true, photo: b.photo, text: p.caption || p.key, at: r2(t), amount: 1 })
          continue
        }
        if (!r.cover) {
          const area = Math.max(1, (r.x1 - r.x0) * (r.y1 - r.y0))
          const fw = Math.max(0, Math.min(r.x1, W - inset) - Math.max(r.x0, inset))
          const fh = Math.max(0, Math.min(r.y1, H - inset) - Math.max(r.y0, inset))
          const frac = (fw * fh) / area
          if (frac < 0.985) out.push({ what: 'cut', block: true, photo: b.photo, text: p.caption || p.key, at: r2(t), amount: r2(1 - frac) })
          if (Math.min(r.x1 - r.x0, r.y1 - r.y0) < short * 0.22) out.push({ what: 'small', block: false, photo: b.photo, text: p.caption || p.key, at: r2(t), amount: Math.round(Math.min(r.x1 - r.x0, r.y1 - r.y0)) })
        }
        const shown = r.cover ? Math.max(r.w || W, r.h || H) : Math.max(r.x1 - r.x0, r.y1 - r.y0)
        if (t === b.land + 0.05 && p.px > 0 && p.px < shown * 0.75) out.push({ what: 'lowres', block: false, photo: b.photo, text: p.caption || p.key, at: r2(t), amount: Math.round(p.px) })
        if (sheet.style === 'gallery3d') {
          const cam = camGallery(sheet, t)
          const hero = sheet.heroes[b.photo]
          const hr = galleryRect(sheet, hero, cam)
          const ha = Math.max(1, (hr.x1 - hr.x0) * (hr.y1 - hr.y0))
          for (const it of sheet.items) {
            if (it === hero || it.z >= hero.z) continue
            const o = galleryRect(sheet, it, cam)
            if (!o) continue
            const ix = Math.max(0, Math.min(o.x1, hr.x1) - Math.max(o.x0, hr.x0))
            const iy = Math.max(0, Math.min(o.y1, hr.y1) - Math.max(o.y0, hr.y0))
            if ((ix * iy) / ha > 0.02) {
              out.push({ what: 'cover', block: true, photo: b.photo, text: p.caption || p.key, at: r2(t), amount: r2((ix * iy) / ha) })
              break
            }
          }
        }
      }
    }
    for (const it of sheet.issues) out.push(it)
    if (sheet.sec < 1.6) out.push({ what: 'fast', block: false, photo: -1, text: '', at: 0, amount: r2(sheet.sec) })
    return out
  }

  /**
   * 抽帧：每张照片两张（转场在路上 / 落稳、字写好了），开头有片头字加一张、结尾有片名加两张（往里推淡出 / 片名）。
   * 照片多于 max 张时均匀挑（第一张、最后一张一定在里面）。
   */
  function sampleSetsOf(sheet, max) {
    const m = Math.max(2, Math.round(Number(max) || 8))
    const B = sheet.beats
    const r = (v) => Math.round(clamp(v, 0, sheet.total - 0.04) * 100) / 100
    let idx = B.map((_, i) => i)
    if (idx.length > m) idx = [...new Set(Array.from({ length: m }, (_, k) => Math.round((k * (B.length - 1)) / Math.max(1, m - 1))))]
    const sets = []
    if (sheet.intro.title) {
      const t = r(sheet.intro.titleEnd * 0.6)
      sets.push({ shot: -1, kind: 'title', times: [t], calm: t, labels: ['片头字'] })
    }
    for (const i of idx) {
      const b = B[i]
      const moving = i === 0 ? lerp(sheet.intro.titleEnd, b.land, 0.45) : b.land - sheet.tr * 0.5
      const landed = Math.min(b.leave - 0.05, b.land + Math.min(1.3, (b.leave - b.land) * 0.8))
      const times = [...new Set([r(moving), r(landed)])].sort((a, c) => a - c)
      sets.push({ shot: i, kind: 'photo', times, calm: r(landed), labels: times.map((t) => (Math.abs(t - r(landed)) < 0.006 ? '落稳' : i === 0 ? '开场' : '转场')) })
    }
    if (sheet.outro.text) {
      const t1 = r(sheet.outro.at + 0.7)
      const t2 = r(Math.min(sheet.total - 0.9, sheet.outro.at + 2.4))
      sets.push({ shot: B.length, kind: 'ending', times: [...new Set([t1, t2])], calm: t2, labels: [t1, t2].filter((v, k, a) => a.indexOf(v) === k).map((t) => (t === t2 ? '片尾字' : '收尾')) })
    }
    return sets
  }

  // ── 自动音效 ───────────────────────────────────────────────────

  /**
   * 转场一声（3D 相册 / 环形相册软风声、拍立得快门、胶片 / 老照片放映机咔哒、时光轴节点轻敲），片头 / 片尾字一声风铃 / 闪光；
   * normal 档再加：拍立得落桌翻页声、时光轴平移风声、打字机字幕的打字声。off 不出声。
   * 返回 [{ id, at, gain, why, dur? }]（场景时间）。
   */
  function sfxPlan(sheet, opts) {
    const o = opts || {}
    const mode = o.sfx === false || o.sfx === 'off' ? 'off' : o.sfx === 'normal' || o.sfx === 'rich' ? 'normal' : 'sparse'
    if (mode === 'off') return []
    const base = Number.isFinite(Number(o.sfxGain)) && o.sfxGain !== null && o.sfxGain !== '' ? clamp(Number(o.sfxGain), -30, 6) : -12
    const cues = []
    const add = (id, at, gain, why, dur) => {
      if (!(at >= 0) || at > sheet.total - 0.02) return
      if (cues.some((c) => Math.abs(c.at - at) < 0.1)) return
      cues.push(Object.assign({ id, at: Math.round(at * 1000) / 1000, gain: base + gain, why }, dur ? { dur } : {}))
    }
    const style = sheet.style
    sheet.beats.forEach((b, i) => {
      if (style === 'gallery3d' && i > 0) add('whoosh-soft', b.from + sheet.tr * 0.45, -4, sheet.moves[i - 1] === 'dolly' ? '前推穿过照片' : '镜头移到下一张')
      if (style === 'polaroid') add('shutter', Math.max(0, b.land - 0.62), -4, '咔嚓一张')
      if (style === 'filmstrip' && i > 0) add('click', b.from + 0.02, -6, '胶片走一格')
      if (style === 'timeline') add('tap', Math.max(0, i === 0 ? b.land - 0.3 : b.from + sheet.tr * 0.58), -6, '节点弹出')
      if (style === 'kenburns' && i > 0) add('click', b.from + 0.05, -10, '放映机换片')
      if (style === 'carousel' && i > 0) add('whoosh-soft', b.from + sheet.tr * 0.4, -6, '转到下一张')
      if (mode === 'normal') {
        const p = sheet.photos[b.photo]
        if (style === 'polaroid') add('page', b.land - 0.02, -10, '落到桌上')
        if (style === 'timeline' && i > 0) add('whoosh-soft', b.from + 0.12, -12, '沿线平移')
        if ((style === 'kenburns' || style === 'filmstrip') && p.caption) add('typewriter', b.land + 0.3, -16, '打字机字幕', clamp([...p.caption].length * 0.05 + 0.2, 0.4, 2.6))
      }
    })
    if (sheet.intro.title) add('chime', 0.45, -8, '片头字')
    if (sheet.outro.text) add(sheet.deco === 'none' ? 'chime' : 'sparkle', sheet.outro.at + 0.9, -6, '片尾字')
    return cues.sort((a, b) => a.at - b.at)
  }

  // ── 画 ─────────────────────────────────────────────────────────

  const mk = (w, h) => {
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(w))
    c.height = Math.max(1, Math.round(h))
    return c
  }
  /** 照片按 focus（0..1，默认偏上一点 —— 人脸多在上三分之一）裁成 w × h 画进去；没有图画一张占位（远山 + 太阳） */
  function drawCover(g, img, x, y, w, h, focus) {
    if (!img) {
      const lg = g.createLinearGradient(x, y, x, y + h)
      lg.addColorStop(0, '#d9cbb4')
      lg.addColorStop(1, '#a8957a')
      g.fillStyle = lg
      g.fillRect(x, y, w, h)
      g.fillStyle = 'rgba(255,240,210,0.85)'
      g.beginPath()
      g.arc(x + w * 0.72, y + h * 0.32, Math.min(w, h) * 0.1, 0, TAU)
      g.fill()
      g.fillStyle = 'rgba(110,92,70,0.7)'
      g.beginPath()
      g.moveTo(x, y + h * 0.85)
      g.lineTo(x + w * 0.3, y + h * 0.48)
      g.lineTo(x + w * 0.52, y + h * 0.72)
      g.lineTo(x + w * 0.7, y + h * 0.55)
      g.lineTo(x + w, y + h * 0.86)
      g.lineTo(x + w, y + h)
      g.lineTo(x, y + h)
      g.closePath()
      g.fill()
      return
    }
    const iw = img.naturalWidth || img.width || 1
    const ih = img.naturalHeight || img.height || 1
    const a = w / Math.max(1e-6, h)
    let sw = iw
    let sh = ih
    if (iw / ih > a) sw = ih * a
    else sh = iw / a
    const fx = focus ? focus[0] : 0.5
    const fy = focus ? focus[1] : 0.42
    const sx = clamp(fx * iw - sw / 2, 0, Math.max(0, iw - sw))
    const sy = clamp(fy * ih - sh / 2, 0, Math.max(0, ih - sh))
    g.drawImage(img, sx, sy, sw, sh, x, y, w, h)
  }
  /** 心形路径（中心上方凹口在 (x, y)，大小 s） */
  function heartPath(g, x, y, s) {
    g.moveTo(x, y + s * 0.3)
    g.bezierCurveTo(x, y, x - s * 0.5, y - s * 0.05, x - s * 0.5, y + s * 0.27)
    g.bezierCurveTo(x - s * 0.5, y + s * 0.56, x - s * 0.05, y + s * 0.72, x, y + s * 0.95)
    g.bezierCurveTo(x + s * 0.05, y + s * 0.72, x + s * 0.5, y + s * 0.56, x + s * 0.5, y + s * 0.27)
    g.bezierCurveTo(x + s * 0.5, y - s * 0.05, x, y, x, y + s * 0.3)
  }
  /** 四角星（星光点缀） */
  function sparklePath(g, x, y, s) {
    g.moveTo(x, y - s)
    g.quadraticCurveTo(x + s * 0.12, y - s * 0.12, x + s, y)
    g.quadraticCurveTo(x + s * 0.12, y + s * 0.12, x, y + s)
    g.quadraticCurveTo(x - s * 0.12, y + s * 0.12, x - s, y)
    g.quadraticCurveTo(x - s * 0.12, y - s * 0.12, x, y - s)
  }
  /** 相机日期戳：2019.07.23 → '19 07 23；别的写法照原样 */
  function stampOf(date) {
    const m = /(\d{4})\D+(\d{1,2})(?:\D+(\d{1,2}))?/.exec(String(date || ''))
    if (!m) return String(date || '')
    const p2 = (v) => String(v).padStart(2, '0')
    return `'${m[1].slice(2)} ${p2(m[2])}${m[3] ? ` ${p2(m[3])}` : ''}`
  }

  function mount(params, embedded) {
    const pending = []
    const P = params || {}
    const cfg = embedded || (window.MG && MG.config) || {}
    const W = Number(cfg.width) || 1920
    const H = Number(cfg.height) || 1080
    const fps = Number(cfg.fps) || 30
    // 180° 快门（半帧）：镜头快的时候这半帧里叠几张平均（运动模糊）
    const shutter = 0.5 / fps
    try {
      setMeasure(document.createElement('canvas').getContext('2d'))
    } catch (err) {
      setMeasure(null)
    }
    let sheet = plan(Object.assign({}, P, { width: W, height: H, duration: cfg.duration }))
    for (const nt of sheet.notes) warn(`回忆录：${nt}`)
    const theme = sheet.theme
    const short = Math.min(W, H)
    const light = (() => {
      const c = hex2rgb(theme.bg)
      return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255 > 0.5
    })()

    // ── 画布 ──
    const view = mk(W, H)
    view.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block'
    if(!embedded)document.body.appendChild(view)
    let ctx = view.getContext('2d')
    const tmp = mk(W, H)
    const tctx = tmp.getContext('2d')
    const refl = sheet.style === 'carousel' ? mk(W, H) : null
    const rctx = refl ? refl.getContext('2d') : null
    for (const g of [ctx, tctx, rctx]) {
      if (g && 'imageSmoothingQuality' in g) g.imageSmoothingQuality = 'high'
    }

    // ── 照片：先全部加载（MG.delay 保证第一帧之前就绪），再按风格做卡片 ──
    const images = {}
    const failed = []
    const keys = [...new Set(sheet.photos.map((p) => p.key))]
    const loads = keys.map((key) => {
      if(embedded){
        const image=embedded.images.get(String(key))
        if(!image)throw Error('回忆录缺少照片 '+key)
        images[key]=image
        return Promise.resolve()
      }
      const url = window.MG && typeof MG.asset === 'function' ? MG.asset(key) : ''
      if (!url || typeof Image !== 'function') {
        failed.push(key)
        return Promise.resolve(null)
      }
      const load = (cors) =>
        new Promise((resolve) => {
          const im = new Image()
          if (cors) im.crossOrigin = 'anonymous'
          im.onload = () => resolve(im)
          im.onerror = () => resolve(null)
          im.src = url
        })
      return (async () => {
        let im = await load(true)
        if (!im) im = await load(false)
        if (im) images[key] = im
        else failed.push(key)
      })()
    })
    let cards = []
    let built = false
    const ready = Promise.all(loads).then(() => {
      // 照片真实的宽高比和工具层给的不一样（没给 / EXIF 转过）：按真的重排一遍（时间不变，音效不用重登）
      let changed = false
      const photos2 = (P.photos || []).map((p0) => {
        const p = p0 && typeof p0 === 'object' ? Object.assign({}, p0) : { key: p0 }
        const im = images[str(p.key)]
        if (im) {
          const iw = im.naturalWidth || im.width || 0
          const ih = im.naturalHeight || im.height || 0
          if (iw > 0 && ih > 0) {
            const a = iw / ih
            if (!(Number(p.aspect) > 0) || Math.abs(a - Number(p.aspect)) / a > 0.02) changed = true
            p.aspect = a
            p.px = Math.max(iw, ih)
          }
        }
        return p
      })
      if (changed) sheet = plan(Object.assign({}, P, { photos: photos2, width: W, height: H, duration: cfg.duration }))
      for (const key of failed) warn(`回忆录：照片「${key}」没加载出来（没声明或文件丢了），画了一张占位图`)
      cards = sheet.photos.map((p) => buildCards(p, images[p.key] || null))
      built = true
      writeExtra()
    })
    if(embedded)pending.push(ready)
    else if (window.MG && typeof MG.delay === 'function') MG.delay(ready)

    // 真实材质（木桌 / 纸页）
    let texImg = null
    if (theme.texture && typeof Image === 'function') {
      const done = new Promise((resolve) => {
        const im = new Image()
        im.onload = () => {
          texImg = im
          resolve(null)
        }
        im.onerror = () => {
          warn(`回忆录：材质「${theme.texture}」加载失败，用纯色底`)
          resolve(null)
        }
        im.src = TEXTURE_BASE + theme.texture
      })
      if(embedded)pending.push(done)
      else if (window.MG && typeof MG.delay === 'function') MG.delay(done)
    }
    // 等字体（系统字体立刻就有；字体包里的要等加载完）
    if (document.fonts && typeof document.fonts.load === 'function' && window.MG && typeof MG.delay === 'function') {
      const used = [...new Set([sheet.fontKey, sheet.endFont, 'serif', 'type'])]
      const samples = ['Aa', '字']
      MG.delay(Promise.all([...used.flatMap((k) => samples.map((s) => document.fonts.load(fontCss(sheet, k, 100, s), s))), document.fonts.ready]).catch(() => null))
    }

    // ── 公用的小图：光斑、阴影、颗粒 ──
    const bokehSprites = (theme.bokeh || []).map((col) => {
      const c = mk(128, 128)
      const g = c.getContext('2d')
      const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64)
      rg.addColorStop(0, rgba(col, 0.9))
      rg.addColorStop(0.72, rgba(col, 0.75))
      rg.addColorStop(0.86, rgba(col, 0.35))
      rg.addColorStop(1, rgba(col, 0))
      g.fillStyle = rg
      g.fillRect(0, 0, 128, 128)
      return c
    })
    const shadowSprite = (() => {
      const c = mk(256, 256)
      const g = c.getContext('2d')
      g.filter = 'blur(14px)'
      g.fillStyle = 'rgba(0,0,0,1)'
      g.fillRect(40, 40, 176, 176)
      g.filter = 'none'
      return c
    })()
    let grainPat = null
    const grainCanvas = (() => {
      const c = mk(256, 256)
      const g = c.getContext('2d')
      if (!g || typeof g.createImageData !== 'function' || typeof g.putImageData !== 'function') return null
      const im = g.createImageData(256, 256)
      const d = im.data
      for (let i = 0; i < 256 * 256; i += 1) {
        const v = 128 + (rnd(sheet.seed, i, 81) - 0.5) * 230
        d[i * 4] = v
        d[i * 4 + 1] = v
        d[i * 4 + 2] = v
        d[i * 4 + 3] = 255
      }
      g.putImageData(im, 0, 0)
      return c
    })()
    const grainOf = (g) => {
      if (!grainCanvas || typeof g.createPattern !== 'function') return null
      if (!grainPat) grainPat = g.createPattern(grainCanvas, 'repeat')
      return grainPat
    }
    let texPat = null
    const texOf = (g) => {
      if (!texImg || typeof g.createPattern !== 'function') return null
      if (!texPat) texPat = g.createPattern(texImg, 'repeat')
      return texPat
    }

    // ── 卡片 ──

    /**
     * 白边照片卡（3D 相册 / 时光轴 / 环形相册 / 老照片放进来的那张）：照片按 focus 裁成卡片照片区的比例，四周白边，
     * shadow 给了就烤一层软阴影；levels = 往下几级越来越虚的小图（第 k 级 σ ≈ 2.5 · 2^(k−1) 像素，按第 0 级算）。
     */
    function buildBorderCard(img, p, dims, o) {
      const maxSide = o.maxSide || 1024
      const k = maxSide / Math.max(dims.w, dims.h)
      const cw = Math.max(8, Math.round(dims.w * k))
      const ch = Math.max(8, Math.round(dims.h * k))
      const b = Math.max(2, Math.round(dims.b * k))
      const pad = Math.round(Math.max(cw, ch) * (o.pad === undefined ? 0.2 : o.pad))
      const c0 = mk(cw + pad * 2, ch + pad * 2)
      const g = c0.getContext('2d')
      if ('imageSmoothingQuality' in g) g.imageSmoothingQuality = 'high'
      if (o.shadow) {
        g.save()
        g.shadowColor = rgba(o.shadowColor || '#3a1e0a', o.shadowA === undefined ? 0.42 : o.shadowA)
        g.shadowBlur = Math.max(cw, ch) * 0.045
        g.shadowOffsetY = Math.max(cw, ch) * 0.018
        g.fillStyle = '#ffffff'
        g.fillRect(pad, pad, cw, ch)
        g.restore()
      }
      const lg = g.createLinearGradient(pad, pad, pad + cw, pad + ch)
      lg.addColorStop(0, '#fffdf8')
      lg.addColorStop(1, '#f1ebe0')
      g.fillStyle = lg
      g.fillRect(pad, pad, cw, ch)
      drawCover(g, img, pad + b, pad + b, cw - 2 * b, ch - 2 * b, p.focus)
      g.strokeStyle = 'rgba(0,0,0,0.12)'
      g.lineWidth = Math.max(1, b * 0.08)
      g.strokeRect(pad + b, pad + b, cw - 2 * b, ch - 2 * b)
      const levels = [c0]
      let prev = c0
      for (let lv = 1; lv <= (o.levels || 0); lv += 1) {
        const w = Math.round(prev.width / 2)
        const h = Math.round(prev.height / 2)
        if (w < 4 || h < 4) break
        const c = mk(w, h)
        const cg = c.getContext('2d')
        cg.filter = 'blur(1px)'
        cg.drawImage(prev, 0, 0, w, h)
        cg.filter = 'none'
        levels.push(c)
        prev = c
      }
      return { levels, cw, ch, pad, fw: c0.width, fh: c0.height }
    }
    /** 照片按比例裁好的一张（胶片片框 / 老照片整屏），长边 maxSide */
    function buildCrop(img, p, aspect, maxSide) {
      const w = aspect >= 1 ? maxSide : maxSide * aspect
      const h = aspect >= 1 ? maxSide / aspect : maxSide
      const c = mk(w, h)
      const g = c.getContext('2d')
      if ('imageSmoothingQuality' in g) g.imageSmoothingQuality = 'high'
      drawCover(g, img, 0, 0, c.width, c.height, p.focus)
      return c
    }
    /** 一张很虚的整屏底（胶片背后的投影、老照片放进来那张背后垫的）：先缩到很小再虚，画的时候放大 */
    function buildBgBlur(img, p) {
      const c = mk(Math.max(16, W / 12), Math.max(16, H / 12))
      const g = c.getContext('2d')
      g.filter = 'blur(2px)'
      drawCover(g, img, -2, -2, c.width + 4, c.height + 4, p.focus)
      g.filter = 'none'
      return c
    }
    /** 拍立得：相纸（米白、一点纸纹）+ 照片窗（显影前是深灰绿）分开做，显影时照片一点点盖上去 */
    function buildPolaroid(img, p, c) {
      const k = 900 / c.h
      const w = Math.round(c.w * k)
      const h = Math.round(c.h * k)
      const frame = mk(w, h)
      const g = frame.getContext('2d')
      const lg = g.createLinearGradient(0, 0, w, h)
      lg.addColorStop(0, '#fbf9f3')
      lg.addColorStop(1, '#ece7dc')
      g.fillStyle = lg
      g.fillRect(0, 0, w, h)
      for (let i = 0; i < 260; i += 1) {
        g.fillStyle = `rgba(120,100,80,${0.04 + rnd(sheet.seed, i, 91) * 0.05})`
        g.fillRect(rnd(sheet.seed, i, 92) * w, rnd(sheet.seed, i, 93) * h, 1.5, 1.5)
      }
      const win = [Math.round(c.side * k), Math.round(c.top * k), Math.round(c.pw * k), Math.round(c.ph * k)]
      g.fillStyle = '#2b302d'
      g.fillRect(win[0], win[1], win[2], win[3])
      const photo = mk(win[2], win[3])
      const pg = photo.getContext('2d')
      if ('imageSmoothingQuality' in pg) pg.imageSmoothingQuality = 'high'
      drawCover(pg, img, 0, 0, win[2], win[3], p.focus)
      return { frame, photo, w, h, win, k }
    }
    function buildCards(p, img) {
      const s = sheet.style
      if (s === 'gallery3d') {
        const hero = sheet.heroes[p.i]
        return { border: buildBorderCard(img, p, { w: hero.w, h: hero.h, b: hero.b }, { shadow: true, levels: 7, pad: 0.2, maxSide: 1024 }) }
      }
      if (s === 'carousel') {
        const c = sheet.ring.cards.find((x) => x.photo === p.i) || sheet.ring.cards[0]
        return { border: buildBorderCard(img, p, c, { shadow: false, levels: 6, pad: 0.12, maxSide: 900 }) }
      }
      if (s === 'timeline') {
        const nd = sheet.nodes[p.i]
        return { border: buildBorderCard(img, p, nd.card, { shadow: true, shadowA: 0.3, levels: 0, pad: 0.1, maxSide: 1024 }) }
      }
      if (s === 'polaroid') return { pol: buildPolaroid(img, p, sheet.cards[p.i]) }
      if (s === 'filmstrip') {
        const F = sheet.film
        return { crop: buildCrop(img, p, F.vertical ? F.win / F.along : F.along / F.win, 900), bg: buildBgBlur(img, p) }
      }
      // 老照片：盖满整屏的那张按推到最大时也不放大来备；放进来的那张做成白边卡
      const k = sheet.kb[p.i]
      if (k.mode === 'fit') {
        const fitH = Math.min((H - sheet.letterbox * 2) * 0.84, (W * 0.84) / p.aspect)
        const d = cardDims(p.aspect, fitH * p.aspect * 1.04, fitH * 1.04, 0.025)
        // ratio = 整张卡（带白边）比照片区宽多少：画的时候按照片区的框换算
        return { border: buildBorderCard(img, p, d, { shadow: true, shadowColor: '#000000', shadowA: 0.6, levels: 0, pad: 0.12, maxSide: Math.min(2048, Math.max(d.w, d.h) * 1.15) }), bg: buildBgBlur(img, p), ratio: d.w / d.pw }
      }
      const base = Math.max(W / p.aspect, H - sheet.letterbox * 2) * 1.15
      return { crop: buildCrop(img, p, p.aspect, Math.min(2600, Math.max(base, base * p.aspect))) }
    }

    /** 画一张白边卡：中心 (x, y)、卡片宽 w（不含阴影那圈）、转角 ang、要虚 blur 像素、透明度 alpha */
    function drawCardAt(g, card, x, y, w, ang, blur, alpha) {
      if (!card || alpha <= 0.003 || !(w > 0.5)) return
      const sc = w / card.cw
      const fw = card.fw * sc
      const fh = card.fh * sc
      const sig = blur / Math.max(1e-6, sc)
      let lv = sig < 0.4 ? 0 : sig < 2.5 ? sig / 2.5 : 1 + Math.log2(sig / 2.5)
      lv = Math.min(lv, card.levels.length - 1)
      const l0 = Math.floor(lv)
      const fr = lv - l0
      g.save()
      g.translate(x, y)
      if (ang) g.rotate(ang)
      g.globalAlpha = alpha
      g.drawImage(card.levels[l0], -fw / 2, -fh / 2, fw, fh)
      if (fr > 0.02 && card.levels[l0 + 1]) {
        g.globalAlpha = alpha * fr
        g.drawImage(card.levels[l0 + 1], -fw / 2, -fh / 2, fw, fh)
      }
      g.restore()
    }
    /** 一行字从左往右写出来（e 0..1），align 是 fillText 的对齐；bold > 0 = 同色描一圈边加粗（系统的手写体太细） */
    function writeOn(g, text, x, y, px, color, e, alpha, align, bold) {
      if (e <= 0 || alpha <= 0.003) return
      const w = Number(g.measureText(text).width) || px * String(text).length * 0.5
      const x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x
      g.save()
      g.beginPath()
      g.rect(x0 - px * 0.4, y - px * 1.4, (w + px * 0.8) * easeInOutSine(e), px * 2.1)
      g.clip()
      g.globalAlpha = alpha
      g.textAlign = align
      if (bold > 0) {
        g.lineJoin = 'round'
        g.lineWidth = bold
        g.strokeStyle = color
        g.strokeText(text, x, y)
      }
      g.fillStyle = color
      g.fillText(text, x, y)
      g.restore()
    }

    // ── 底：渐变 + 中间一团光、光斑、材质 ──

    function paintBg(g, alpha) {
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.globalCompositeOperation = 'source-over'
      g.globalAlpha = alpha === undefined ? 1 : alpha
      const R = Math.hypot(W, H) * 0.62
      const rg = g.createRadialGradient(W / 2, H * 0.46, 0, W / 2, H * 0.46, R)
      rg.addColorStop(0, theme.glow)
      rg.addColorStop(0.55, theme.bg)
      rg.addColorStop(1, theme.edge)
      g.fillStyle = rg
      g.fillRect(0, 0, W, H)
      g.globalAlpha = 1
    }
    /** 光斑：钉在很远的一层上，镜头走它跟着慢慢移（视差 6%），亮的底上滤色、暗的底上叠加；front = 只画前景那几颗 */
    function paintBokeh(g, t, ox, oy, front, alpha) {
      const list = sheet.bokeh || defaultBokeh
      if (!bokehSprites.length || !list) return
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.globalCompositeOperation = light ? 'screen' : 'lighter'
      for (const b of list) {
        if (Boolean(b.front) !== front) continue
        const spr = bokehSprites[b.c % bokehSprites.length]
        const k = front ? 0.22 : 0.06
        const span = W + b.r * 4
        const x = ((((b.u * W - ox * k + Math.sin(t * 0.21 + b.ph) * W * 0.01) % span) + span) % span) - b.r * 2
        const spanY = H + b.r * 4
        const y = ((((b.v * H - oy * k + Math.cos(t * 0.17 + b.ph) * H * 0.012) % spanY) + spanY) % spanY) - b.r * 2
        const tw = 0.75 + 0.25 * Math.sin(t * 0.9 + b.ph * 3)
        g.globalAlpha = b.a * tw * (alpha === undefined ? 1 : alpha) * (light ? 1 : 0.55)
        const r = b.r * (front ? 1.8 : 1)
        g.drawImage(spr, x - r, y - r, r * 2, r * 2)
      }
      g.globalCompositeOperation = 'source-over'
      g.globalAlpha = 1
    }
    const defaultBokeh = Array.from({ length: 18 }, (_, k) => ({ u: rnd(sheet.seed, k, 141), v: rnd(sheet.seed, k, 142), r: lerp(0.02, 0.06, rnd(sheet.seed, k, 143)) * short, a: lerp(0.15, 0.45, rnd(sheet.seed, k, 144)), c: k % 3, ph: rnd(sheet.seed, k, 145) * TAU, front: false }))
    /** 平面镜头的变换（世界 → 屏幕） */
    function setCam2D(g, st) {
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.translate(W / 2, H / 2)
      g.rotate(-st.r)
      g.scale(st.s, st.s)
      g.translate(-st.cx, -st.cy)
    }
    /** 铺材质（木桌 / 纸页），钉在世界里跟着镜头走；材质没加载就只铺底色 */
    function paintTexture(g, st, alpha, mode) {
      const pat = texOf(g)
      if (!pat) return
      setCam2D(g, st)
      g.globalCompositeOperation = mode || 'source-over'
      g.globalAlpha = alpha
      g.fillStyle = pat
      const reach = Math.hypot(W, H) / Math.max(0.05, st.s)
      g.fillRect(st.cx - reach, st.cy - reach, reach * 2, reach * 2)
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.globalCompositeOperation = 'source-over'
      g.globalAlpha = 1
    }

    // ── 3D 相册 ──

    /** 景深：离对焦距离越远越虚（σ 像素）；近的比远的虚得快 */
    const cocOf = (d, df) => Math.min(short * 0.065, short * 0.011 * (Math.abs(d - df) / Math.max(1e-6, d)) * (d < df ? 1.15 : 1))
    /** 一张卡片在镜头 st 下的屏幕中心和缩放（带慢慢的浮动） */
    function galleryAt(it, st, t) {
      const d = it.z - st.z
      const k = sheet.f / Math.max(1e-6, d)
      const bx = it.bob ? Math.sin(t * 0.5 + it.bob * TAU) * it.w * 0.012 : 0
      const by = it.bob ? Math.cos(t * 0.37 + it.bob * TAU) * it.h * 0.012 : 0
      const dx = (it.x + bx - st.x) * k
      const dy = (it.y + by - st.y) * k
      const cr = Math.cos(-st.roll)
      const sr = Math.sin(-st.roll)
      return { d, k, px: W / 2 + dx * cr - dy * sr, py: H / 2 + dx * sr + dy * cr }
    }
    /**
     * K = 这一帧叠几张（运动模糊）。每张卡按它自己在半帧里走了多远再多虚一点（拖影的几份之间不留缝，
     * 不然快速横移时一张照片会变成一道道竖条）。
     */
    function drawGallery(g, t, K) {
      const st = camGallery(sheet, t)
      const prev = camGallery(sheet, Math.max(0, t - shutter))
      const f = sheet.f
      paintBg(g)
      paintBokeh(g, t, st.x, st.y, false)
      for (const it of sheet.items) {
        const at = galleryAt(it, st, t)
        const d = at.d
        if (d < f * 0.07) continue
        const k = at.k
        const px = at.px
        const py = at.py
        const w = it.w * k
        const rad = Math.hypot(w, it.h * k) / 2
        if (px + rad < -W * 0.05 || px - rad > W * 1.05 || py + rad < -H * 0.05 || py - rad > H * 1.05) continue
        const was = galleryAt(it, prev, Math.max(0, t - shutter))
        const motion = was.d > f * 0.07 ? Math.hypot(px - was.px, py - was.py) + Math.abs(w - it.w * was.k) * 0.5 : 0
        const smear = K > 1 ? (motion / (K - 1)) * 0.8 : motion * 0.3
        const blur = Math.min(short * 0.07, cocOf(d, st.df) + smear)
        // 太远的融进底色、贴到镜头上的淡掉
        const alpha = clamp01((d - f * 0.07) / (f * 0.12)) * clamp01((f * 5.4 - d) / (f * 1.6))
        const card = cards[it.photo] && cards[it.photo].border
        drawCardAt(g, card, px, py, w, (it.roll || 0) - st.roll, blur, alpha)
        if (it.kind === 'hero') captionOnCard(g, it, px, py, k, (it.roll || 0) - st.roll, blur, t)
      }
      paintBokeh(g, t, st.x, st.y, true)
      // 片尾：整片淡到底色（片名在上面另画）
      if (t > sheet.outro.at) {
        const a = smoothstep(sheet.outro.at + 0.35, sheet.outro.at + 1.3, t)
        if (a > 0) {
          paintBg(g, a)
          paintBokeh(g, t, st.x, st.y, false, a)
        }
      }
    }
    /** 3D 相册主照片上那句话：右下角（横图右上角），白色手写体，落稳后 0.25 秒开始写，走的时候淡掉 */
    function captionOnCard(g, it, px, py, k, ang, blur, t) {
      const p = sheet.photos[it.photo]
      const cap = p.cap
      if (!cap) return
      const b = sheet.beats[it.photo]
      const e = clamp01((t - b.land - 0.25) / 0.8)
      const out = 1 - clamp01((t - b.leave) / 0.35)
      if (e <= 0 || out <= 0) return
      const fs = cap.px * k
      const lh = fs * 1.05
      const right = (it.w * k) / 2 - it.b * k * 2.4
      const bottom = (it.h * k) / 2 - it.b * k * 1.9
      const top = -(it.h * k) / 2 + it.b * k * 1.9 + fs * 0.9
      const y0 = p.capAt === 'tr' ? top : bottom - (cap.lines.length - 1) * lh
      g.save()
      g.translate(px, py)
      g.rotate(ang - 0.06)
      g.font = fontCss(sheet, sheet.fontKey, fs, p.caption)
      g.textBaseline = 'alphabetic'
      // 白字压在照片上：阴影深一点（照片亮的地方也读得出）
      g.shadowColor = 'rgba(30,15,6,0.62)'
      g.shadowBlur = fs * 0.26
      g.shadowOffsetY = fs * 0.05
      if (blur > 0.8) g.filter = `blur(${Math.min(14, blur).toFixed(1)}px)`
      cap.lines.forEach((ln, li) => writeOn(g, ln, right, y0 + li * lh, fs, theme.caption, clamp01(e * cap.lines.length - li), out, 'right'))
      g.restore()
    }

    // ── 拍立得 ──

    function drawPolaroid(g, t) {
      const st = camPolaroid(sheet, t)
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.globalAlpha = 1
      g.fillStyle = theme.bg
      g.fillRect(0, 0, W, H)
      paintTexture(g, st, 1)
      // 台灯的光：左上一团暖光，右下压暗（普通叠加 —— 柔光混合在运动模糊的每一张里都做一遍太慢）
      const lg = g.createRadialGradient(W * 0.28, H * 0.12, 0, W * 0.28, H * 0.12, Math.hypot(W, H) * 0.95)
      lg.addColorStop(0, rgba(theme.glow, 0.2))
      lg.addColorStop(0.45, rgba(theme.glow, 0.05))
      lg.addColorStop(1, 'rgba(0,0,0,0.32)')
      g.fillStyle = lg
      g.fillRect(0, 0, W, H)
      sheet.cards.forEach((c, i) => {
        const b = sheet.beats[i]
        const drop0 = b.land - 0.55
        if (t < drop0) return
        const e = clamp01((t - drop0) / 0.55)
        const lift = 1 - easeOutCubic(e)
        const bounce = t > b.land ? Math.sin(clamp01((t - b.land) / 0.2) * Math.PI) * 0.012 : 0
        const side = i % 2 ? 1 : -1
        const x = c.x + side * W * 0.03 * lift
        const y = c.y - H * 0.1 * lift
        const sc = (1 + 0.35 * lift - bounce) * st.s
        const rot = c.rot + 0.16 * lift * side - st.r
        const p = toScreen2D(sheet, st, x, y)
        const alpha = clamp01(e * 4)
        const pc = cards[i] && cards[i].pol
        if (!pc) return
        const w = c.w * sc
        const h = c.h * sc
        // 影子：举得越高越大、越淡、离得越远
        const off = (0.012 + 0.06 * lift) * w
        g.save()
        g.translate(p[0] + off * 0.7, p[1] + off)
        g.rotate(rot)
        g.globalAlpha = alpha * (0.5 - 0.22 * lift)
        const sw = w * (1.16 + 0.1 * lift)
        const sh = h * (1.16 + 0.1 * lift)
        g.drawImage(shadowSprite, -sw / 2, -sh / 2, sw, sh)
        g.restore()
        g.save()
        g.translate(p[0], p[1])
        g.rotate(rot)
        g.globalAlpha = alpha
        g.drawImage(pc.frame, -w / 2, -h / 2, w, h)
        // 显影：深灰绿的底上照片一点点浮出来，最后一点奶白的雾散掉
        const dev = smoothstep(b.land - 0.15, b.land + 1.7, t)
        const kk = w / pc.w
        const wx = -w / 2 + pc.win[0] * kk
        const wy = -h / 2 + pc.win[1] * kk
        const ww = pc.win[2] * kk
        const wh = pc.win[3] * kk
        g.globalAlpha = alpha * Math.pow(dev, 1.3)
        g.drawImage(pc.photo, wx, wy, ww, wh)
        if (dev < 1) {
          g.globalAlpha = alpha * (1 - dev) * 0.32
          g.fillStyle = '#d7dccf'
          g.fillRect(wx, wy, ww, wh)
        }
        g.globalAlpha = alpha * 0.5
        g.strokeStyle = 'rgba(0,0,0,0.35)'
        g.lineWidth = Math.max(1, ww * 0.004)
        g.strokeRect(wx, wy, ww, wh)
        // 底边手写那句话
        const ph = sheet.photos[i]
        if (ph.cap) {
          const fs = ph.cap.px * sc
          const lh = fs * 1.05
          const cy = wy + wh + (h / 2 - (wy + wh)) * 0.5 + fs * 0.32 - ((ph.cap.lines.length - 1) * lh) / 2
          g.font = fontCss(sheet, sheet.fontKey, fs, ph.caption)
          g.textBaseline = 'alphabetic'
          g.rotate(-0.012)
          const ew = clamp01((t - b.land - 0.45) / 0.9)
          ph.cap.lines.forEach((ln, li) => writeOn(g, ln, 0, cy + li * lh, fs, theme.ink, clamp01(ew * ph.cap.lines.length - li), alpha * 0.92, 'center'))
        }
        g.restore()
      })
      if (t > sheet.outro.at && sheet.outro.text) {
        const a = smoothstep(sheet.outro.at + 0.9, sheet.outro.at + 1.6, t) * 0.5
        g.setTransform(1, 0, 0, 1, 0, 0)
        g.globalAlpha = a
        g.fillStyle = '#000000'
        g.fillRect(0, 0, W, H)
        g.globalAlpha = 1
      }
    }

    // ── 胶片回放 ──

    function drawFilm(g, t) {
      const st = camFilm(sheet, t)
      const F = sheet.film
      const n = sheet.photos.length
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.globalAlpha = 1
      g.fillStyle = theme.bg
      g.fillRect(0, 0, W, H)
      // 背后的投影：这一格放大虚化（走格时两张叠化），压暗
      const lo = clamp(Math.floor(st.o), 0, Math.max(0, n - 1))
      const hi = clamp(lo + 1, 0, Math.max(0, n - 1))
      const fe = clamp01(st.o - lo)
      const vis = clamp01(1 - Math.max(0, -st.o) / 1.2) * (1 - clamp01((st.o - (n - 1) - 0.3) / 1.2))
      for (const [k, a] of [[lo, 1], [hi, easeInOutSine(fe)]]) {
        const bg = cards[k] && cards[k].bg
        if (!bg || a <= 0.01 || (k === hi && hi === lo)) continue
        g.globalAlpha = a * vis
        const z = 1.08 + 0.04 * Math.sin(t * 0.3)
        g.drawImage(bg, (W - W * z) / 2, (H - H * z) / 2, W * z, H * z)
      }
      g.globalAlpha = 1
      g.fillStyle = 'rgba(12,7,3,0.58)'
      g.fillRect(0, 0, W, H)
      // 放映机的光：片框后面一团暖光
      const c0 = filmFrameOf(sheet, st.o, st)
      const rg = g.createRadialGradient(c0.cx, c0.cy, 0, c0.cx, c0.cy, Math.max(W, H) * 0.6)
      rg.addColorStop(0, 'rgba(255,200,130,0.22)')
      rg.addColorStop(1, 'rgba(255,200,130,0)')
      g.globalCompositeOperation = 'screen'
      g.fillStyle = rg
      g.fillRect(0, 0, W, H)
      g.globalCompositeOperation = 'source-over'
      // 胶片本身：在片子自己的坐标里画（沿 +x 走），竖屏整个转 90°
      const s = st.s
      const band = F.band * s
      const pitch = F.pitch * s
      g.save()
      // 片子的坐标：原点在正中那一格（k = o），+x 沿着片子走
      g.translate(c0.cx, c0.cy)
      g.rotate(F.vertical ? Math.PI / 2 + F.angle : F.angle)
      const L = Math.hypot(W, H) * 0.75
      g.fillStyle = '#1c1511'
      g.fillRect(-L, -band / 2, L * 2, band)
      g.fillStyle = 'rgba(255,220,170,0.06)'
      g.fillRect(-L, -band / 2, L * 2, band * 0.02)
      g.fillRect(-L, band / 2 - band * 0.02, L * 2, band * 0.02)
      // 齿孔（钉在片子上，跟着走）：贴着两条边，片框和齿孔之间那条窄缝印片边字
      const hs = band * 0.105
      const hw = band * 0.055
      const hh = band * 0.058
      const shift = (((-st.o * pitch) % hs) + hs) % hs
      g.fillStyle = 'rgba(236,222,196,0.82)'
      for (let x = -L - hs + shift; x < L; x += hs) {
        for (const yy of [-band / 2 + band * 0.024, band / 2 - band * 0.024 - hh]) {
          g.beginPath()
          const r = hw * 0.22
          g.moveTo(x + r, yy)
          g.arcTo(x + hw, yy, x + hw, yy + hh, r)
          g.arcTo(x + hw, yy + hh, x, yy + hh, r)
          g.arcTo(x, yy + hh, x, yy, r)
          g.arcTo(x, yy, x + hw, yy, r)
          g.closePath()
          g.fill()
        }
      }
      // 片框（照片）+ 片边字
      const kFirst = Math.floor(st.o - L / pitch) - 1
      const kLast = Math.ceil(st.o + L / pitch) + 1
      const fw = F.along * s
      const fh = F.win * s
      // 片边字在片框和齿孔之间那条缝的正中
      const edgeY = fh / 2 + (band / 2 - band * 0.024 - hh - fh / 2) / 2
      g.font = `700 ${(band * 0.034).toFixed(1)}px "Courier New","Consolas",monospace`
      g.textBaseline = 'middle'
      g.textAlign = 'left'
      for (let k = kFirst; k <= kLast; k += 1) {
        const u = (k - st.o) * pitch
        const real = k >= 0 && k < n
        const card = real ? cards[k] : null
        g.save()
        g.translate(u, 0)
        // 片框：没拍的格（片头 / 片尾）是空的黑格
        g.fillStyle = '#0b0807'
        g.fillRect(-fw / 2 - band * 0.01, -fh / 2 - band * 0.01, fw + band * 0.02, fh + band * 0.02)
        if (card && card.crop) {
          g.save()
          if (F.vertical) {
            g.rotate(-Math.PI / 2)
            g.drawImage(card.crop, -fh / 2, -fw / 2, fh, fw)
          } else g.drawImage(card.crop, -fw / 2, -fh / 2, fw, fh)
          g.restore()
        }
        // 离正中越远越暗（正中那格是放映机正照着的那格）
        const dim = clamp01(Math.abs(k - st.o) * 0.8) * 0.68
        if (dim > 0.01 && card) {
          g.fillStyle = `rgba(8,5,3,${Math.min(0.88, dim)})`
          g.fillRect(-fw / 2, -fh / 2, fw, fh)
        }
        g.fillStyle = 'rgba(240,160,60,0.78)'
        g.fillText(`${k + 14}`, -fw / 2, edgeY)
        g.fillText(`${k + 14}A`, fw * 0.14, edgeY)
        g.fillText(k % 3 === 0 ? 'MEMORY 400' : '▸', -fw * 0.22, -edgeY)
        g.restore()
      }
      g.restore()
      if (t > sheet.outro.at) {
        const a = smoothstep(sheet.outro.at + 0.3, sheet.outro.at + 1.2, t)
        g.setTransform(1, 0, 0, 1, 0, 0)
        g.globalAlpha = a
        g.fillStyle = theme.bg
        g.fillRect(0, 0, W, H)
        g.globalAlpha = 1
      }
    }
    /** 胶片 / 老照片的字幕：日期（橙色、等宽；老照片的日期另打在右下角的相机日期戳上，这里不重复）+ 一句话（打字机，一个字一个字打出来，光标闪） */
    function paintTyped(g, t, x, y, align, px, withDate) {
      const ph = beatAt(sheet, t)
      if (ph.phase === 'intro' || ph.phase === 'outro') return
      const b = sheet.beats[ph.i]
      const p = sheet.photos[b.photo]
      const out = 1 - clamp01((t - b.leave) / 0.3)
      if (out <= 0) return
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.textBaseline = 'alphabetic'
      g.textAlign = align
      g.shadowColor = 'rgba(0,0,0,0.7)'
      g.shadowBlur = px * 0.25
      let yy = y
      if (p.cap) {
        const fs = p.cap.px
        const chars = p.cap.lines.map((l) => [...l])
        const total = chars.reduce((a, c) => a + c.length, 0)
        const shown = Math.floor(clamp((t - b.land - 0.3) / 0.05, 0, total))
        g.font = fontCss(sheet, sheet.fontKey, fs, p.caption)
        g.fillStyle = theme.caption
        g.globalAlpha = out
        g.textAlign = 'left'
        const lh = fs * 1.25
        const y0 = yy - (chars.length - 1) * lh
        let left = shown
        let cursor = null
        chars.forEach((cs, li) => {
          const take = clamp(left, 0, cs.length)
          const s = cs.slice(0, take).join('')
          // 居中的按整行宽定起点（打字时字不左右晃）
          const full = g.measureText(cs.join('')).width
          const x0 = align === 'center' ? x - full / 2 : align === 'right' ? x - full : x
          if (s) g.fillText(s, x0, y0 + li * lh)
          if (!cursor && (take < cs.length || li === chars.length - 1)) cursor = { x: x0 + g.measureText(s).width, y: y0 + li * lh }
          left -= cs.length
        })
        // 光标：打到哪闪到哪
        if (cursor && Math.floor(t * 2.2) % 2 === 0) g.fillRect(cursor.x + fs * 0.08, cursor.y - fs * 0.78, fs * 0.08, fs * 0.92)
        yy = y0 - lh * 1.05
      }
      if (p.date && withDate) {
        const fs = px * 0.62
        g.font = `700 ${fs.toFixed(1)}px "Courier New","Consolas",monospace`
        g.fillStyle = theme.accent
        g.globalAlpha = out * clamp01((t - b.land) / 0.3)
        g.fillText(p.date, x, yy)
      }
      g.shadowBlur = 0
      g.globalAlpha = 1
    }

    // ── 时光轴 ──

    function drawTimeline(g, t) {
      const st = camTimeline(sheet, t)
      const v = sheet.line.vertical
      paintBg(g)
      if (texImg) paintTexture(g, st, 0.55, 'multiply')
      const nodes = sheet.nodes
      if (!nodes.length) return
      const B = sheet.beats
      // 线画到哪：开场从线头画到第一个节点，走的时候画到下一个节点，片尾再往前伸一点
      const ph = beatAt(sheet, t)
      const posOf = (k) => (v ? nodes[clamp(k, 0, nodes.length - 1)].y : nodes[clamp(k, 0, nodes.length - 1)].x)
      const start = posOf(0) - (v ? H * 0.6 : W * 0.6)
      let head
      if (ph.phase === 'intro') head = lerp(start, posOf(0), easeOutCubic(ph.e / 0.8))
      else if (ph.phase === 'hold') head = posOf(ph.i)
      // 线比镜头先到：走了六成线就画到下一个节点，节点在镜头落稳之前就弹出来（平移的路上画面里有东西）
      else if (ph.phase === 'move') head = lerp(posOf(ph.i), posOf(ph.i + 1), easeOutCubic(ph.e / 0.6))
      else head = posOf(nodes.length - 1) + (v ? H : W) * 0.35 * easeOutCubic(ph.e)
      const lw = (short * 0.0055) / st.s
      setCam2D(g, st)
      g.lineCap = 'round'
      // 还没走到的那段：一条很淡的虚线
      g.strokeStyle = rgba(theme.accent, 0.22)
      g.lineWidth = lw * 0.6
      if (typeof g.setLineDash === 'function') g.setLineDash([lw * 2.5, lw * 3])
      g.beginPath()
      if (v) {
        g.moveTo(sheet.line.x, head)
        g.lineTo(sheet.line.x, posOf(nodes.length - 1) + H * 0.4)
      } else {
        g.moveTo(head, 0)
        g.lineTo(posOf(nodes.length - 1) + W * 0.4, 0)
      }
      g.stroke()
      if (typeof g.setLineDash === 'function') g.setLineDash([])
      g.strokeStyle = theme.accent
      g.lineWidth = lw
      g.beginPath()
      if (v) {
        g.moveTo(sheet.line.x, start)
        g.lineTo(sheet.line.x, head)
      } else {
        g.moveTo(start, 0)
        g.lineTo(head, 0)
      }
      g.stroke()
      nodes.forEach((nd, i) => {
        const b = B[i]
        // 线画到这个节点的那一刻（开场是落稳前 0.3 秒）：圆点弹出来，照片、日期、一句话跟着出来
        const t0 = i === 0 ? b.land - 0.3 : b.from + sheet.tr * 0.58
        if (t < t0) return
        const p = sheet.photos[i]
        // 照片从节点长出来：先一根短线，再整张弹开
        const es = clamp01((t - t0 - 0.05) / 0.25)
        const ec = clamp01((t - t0 - 0.12) / 0.45)
        setCam2D(g, st)
        const c = nd.card
        // 短线：节点 → 照片靠线那条边
        const ax = nd.x
        const ay = nd.y
        const bx = v ? c.x - c.w / 2 : nd.x
        const by = v ? ay : c.y + (nd.up ? c.h / 2 : -c.h / 2)
        g.strokeStyle = rgba(theme.accent, 0.9)
        g.lineWidth = lw * 0.7
        g.beginPath()
        g.moveTo(ax, ay)
        g.lineTo(lerp(ax, bx, es), lerp(ay, by, es))
        g.stroke()
        if (ec > 0) {
          const k = lerp(0.84, 1, easeOutBack(ec))
          const card = cards[i] && cards[i].border
          // 以靠线那条边为轴弹开
          const ox = v ? c.x - c.w / 2 : c.x
          const oy = v ? c.y : c.y + (nd.up ? c.h / 2 : -c.h / 2)
          const cx = ox + (c.x - ox) * k
          const cy = oy + (c.y - oy) * k
          const sp = toScreen2D(sheet, st, cx, cy)
          g.setTransform(1, 0, 0, 1, 0, 0)
          drawCardAt(g, card, sp[0], sp[1], c.w * k * st.s, c.rot - st.r, 0, clamp01(ec * 2.5))
        }
        // 圆点：弹出来 + 一圈涟漪
        const ep = clamp01((t - t0) / 0.35)
        const sp = toScreen2D(sheet, st, nd.x, nd.y)
        g.setTransform(1, 0, 0, 1, 0, 0)
        const rr = short * 0.013 * easeOutBack(ep)
        g.fillStyle = theme.accent
        g.beginPath()
        g.arc(sp[0], sp[1], Math.max(0, rr), 0, TAU)
        g.fill()
        g.fillStyle = theme.bg
        g.beginPath()
        g.arc(sp[0], sp[1], Math.max(0, rr * 0.45), 0, TAU)
        g.fill()
        const pr = clamp01((t - t0 - 0.1) / 0.7)
        if (pr > 0 && pr < 1) {
          g.strokeStyle = rgba(theme.accent, 0.5 * (1 - pr))
          g.lineWidth = short * 0.003
          g.beginPath()
          g.arc(sp[0], sp[1], short * (0.014 + 0.04 * pr), 0, TAU)
          g.stroke()
        }
        // 日期：一个字一个字从下面浮上来
        const align = v ? 'left' : 'center'
        if (nd.date) {
          const fs = nd.date.px * st.s
          const dp = toScreen2D(sheet, st, nd.dateAt.x, nd.dateAt.y)
          g.font = fontCss(sheet, 'serif', fs, p.date)
          g.textBaseline = 'middle'
          g.fillStyle = theme.accent
          const chars = [...nd.date.lines.join(' ')]
          const totalW = g.measureText(chars.join('')).width
          let x = align === 'center' ? dp[0] - totalW / 2 : dp[0]
          g.textAlign = 'left'
          chars.forEach((ch, ci) => {
            const e = clamp01((t - t0 - 0.2 - ci * 0.035) / 0.25)
            const cw = g.measureText(ch).width
            if (e > 0) {
              g.globalAlpha = e
              g.fillText(ch, x, dp[1] + (1 - easeOutCubic(e)) * fs * 0.35)
            }
            x += cw
          })
          g.globalAlpha = 1
        }
        if (p.cap) {
          const fs = p.cap.px * st.s
          const cp = toScreen2D(sheet, st, nd.capAt.x, nd.capAt.y)
          const e = clamp01((t - t0 - 0.45) / 0.5)
          if (e > 0) {
            g.font = fontCss(sheet, 'serif', fs, p.caption).replace(/^700 /, '400 ')
            g.textBaseline = 'middle'
            g.textAlign = align
            g.fillStyle = theme.ink
            g.globalAlpha = e
            const lh = fs * 1.3
            p.cap.lines.forEach((ln, li) => g.fillText(ln, cp[0], cp[1] + (1 - easeOutCubic(e)) * fs * 0.4 + li * lh - ((p.cap.lines.length - 1) * lh) / 2))
            g.globalAlpha = 1
          }
        }
      })
      if (t > sheet.outro.at && sheet.outro.text) {
        const a = smoothstep(sheet.outro.at + 0.6, sheet.outro.at + 1.4, t) * 0.88
        paintBg(g, a)
      }
    }

    // ── 老照片推移 ──

    function drawKenBurns(g, t) {
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.globalAlpha = 1
      g.fillStyle = '#000000'
      g.fillRect(0, 0, W, H)
      const B = sheet.beats
      const n = B.length
      const frameNo = Math.floor(t * fps)
      // 放映抖动（gate weave）：一帧一个很小的偏移
      const jx = (rnd(sheet.seed, frameNo, 61) - 0.5) * short * 0.0016
      const jy = (rnd(sheet.seed, frameNo, 62) - 0.5) * short * 0.0012
      for (let i = 0; i < n; i += 1) {
        const b = B[i]
        const vis0 = i === 0 ? 0 : b.from
        const vis1 = i + 1 < n ? b.leave + sheet.tr : sheet.total
        if (t < vis0 || t > vis1) continue
        const a = i === 0 ? 1 : smoothstep(b.from, b.land, t)
        const ks = kbStateOf(sheet, i, t)
        const r = kbFitRect(sheet, i, ks)
        const c = cards[i]
        if (!c) continue
        if (r.mode === 'cover') {
          g.globalAlpha = a
          if (c.crop) g.drawImage(c.crop, r.x0 + jx, r.y0 + jy, r.w, r.h)
        } else {
          g.globalAlpha = a
          if (c.bg) g.drawImage(c.bg, -W * 0.06, -H * 0.06, W * 1.12, H * 1.12)
          g.fillStyle = 'rgba(0,0,0,0.35)'
          g.fillRect(0, 0, W, H)
          g.setTransform(1, 0, 0, 1, 0, 0)
          drawCardAt(g, c.border, r.cx + jx, r.cy + jy, r.w * (c.ratio || 1.04), 0, 0, a)
        }
        g.globalAlpha = 1
      }
      // 漏光：转场那一下一团橙红的光从一边扫到另一边
      for (let i = 1; i < n; i += 1) {
        const b = B[i]
        if (t < b.from || t > b.land + 0.2) continue
        const e = clamp01((t - b.from) / (b.land + 0.2 - b.from))
        const dir = i % 2 ? 1 : -1
        const x = W / 2 + dir * lerp(-0.75, 0.75, e) * W
        const rg = g.createRadialGradient(x, H * 0.38, 0, x, H * 0.38, Math.max(W, H) * 0.7)
        rg.addColorStop(0, `rgba(255,150,70,${0.55 * Math.sin(Math.PI * e)})`)
        rg.addColorStop(0.5, `rgba(255,90,40,${0.22 * Math.sin(Math.PI * e)})`)
        rg.addColorStop(1, 'rgba(255,80,40,0)')
        g.globalCompositeOperation = 'screen'
        g.fillStyle = rg
        g.fillRect(0, 0, W, H)
        g.globalCompositeOperation = 'source-over'
      }
      if (t > sheet.outro.at) {
        g.globalAlpha = smoothstep(sheet.outro.at + 0.2, sheet.outro.at + 1.2, t)
        g.fillStyle = '#000000'
        g.fillRect(0, 0, W, H)
        g.globalAlpha = 1
      }
    }

    // ── 环形相册 ──

    function drawRingCards(g, st, mirror) {
      const G = sheet.ring
      const f = sheet.f
      const list = G.cards.map((c) => ({ c, pose: ringPose(sheet, c.slot, st.phi) })).filter((o) => Math.cos(o.pose.th) > 0.05)
      list.sort((a, b) => b.pose.z - a.pose.z)
      for (const { c, pose } of list) {
        const set = cards[c.photo] && cards[c.photo].border
        if (!set) continue
        const ct = Math.cos(pose.th)
        const blur = Math.min(short * 0.05, short * 0.012 * (Math.abs(pose.z - f) / pose.z))
        const alpha = (0.22 + 0.78 * Math.pow(ct, 1.3)) * (mirror ? 1 : 1)
        // 选虚化级
        const scr = f / pose.z
        const sc = (c.w * scr) / set.cw
        const sig = blur / Math.max(1e-6, sc)
        let lv = sig < 0.4 ? 0 : sig < 2.5 ? sig / 2.5 : 1 + Math.log2(sig / 2.5)
        lv = Math.min(Math.round(lv), set.levels.length - 1)
        const src = set.levels[lv]
        const fwW = c.w * (set.fw / set.cw)
        const fhW = c.h * (set.fh / set.ch)
        const S = clamp(Math.round(Math.abs(Math.sin(pose.th)) * 30) + 2, 2, 32)
        const ly = mirror ? 2 * (G.floor - G.y) : 0
        for (let j = 0; j < S; j += 1) {
          const u0 = j / S
          const u1 = (j + 1) / S
          const xa = (u0 - 0.5) * fwW
          const xb = (u1 - 0.5) * fwW
          const pa = ringProject(sheet, pose, xa, ly)
          const pb = ringProject(sheet, pose, xb, ly)
          if (pb[0] <= pa[0]) continue
          const top = ringProject(sheet, pose, (xa + xb) / 2, ly - fhW / 2)
          const bot = ringProject(sheet, pose, (xa + xb) / 2, ly + fhW / 2)
          const dh = bot[1] - top[1]
          if (!(dh > 0.5)) continue
          g.globalAlpha = alpha
          const sx = u0 * src.width
          const sw = Math.max(0.5, (u1 - u0) * src.width)
          if (mirror) {
            g.save()
            g.translate(0, top[1] + bot[1])
            g.scale(1, -1)
            g.drawImage(src, sx, 0, sw, src.height, pa[0], top[1], pb[0] - pa[0] + 0.7, dh)
            g.restore()
          } else g.drawImage(src, sx, 0, sw, src.height, pa[0], top[1], pb[0] - pa[0] + 0.7, dh)
        }
      }
      g.globalAlpha = 1
    }
    function drawCarousel(g, t) {
      const st = camCarousel(sheet, t)
      const G = sheet.ring
      const f = sheet.f
      paintBg(g)
      paintBokeh(g, t, st.phi * W * 0.3, 0, false)
      // 镜面地板：地平线往下一层淡淡的反光
      const floorY = H / 2 + (f * G.floor) / (G.cz - G.R)
      const horizon = H / 2 + (f * G.floor) / (G.cz + G.R)
      const fg = g.createLinearGradient(0, horizon, 0, H)
      fg.addColorStop(0, rgba(theme.glow, 0))
      fg.addColorStop(0.35, rgba(theme.glow, light ? 0.25 : 0.18))
      fg.addColorStop(1, rgba(theme.edge, 0.6))
      g.fillStyle = fg
      g.fillRect(0, horizon, W, H - horizon)
      // 倒影：另画一张，再遮一层往下淡掉的渐变
      if (rctx) {
        rctx.setTransform(1, 0, 0, 1, 0, 0)
        rctx.globalCompositeOperation = 'source-over'
        rctx.clearRect(0, 0, W, H)
        drawRingCards(rctx, st, true)
        rctx.globalCompositeOperation = 'destination-in'
        const mg = rctx.createLinearGradient(0, horizon, 0, floorY + H * 0.32)
        mg.addColorStop(0, 'rgba(0,0,0,0.5)')
        mg.addColorStop(0.4, 'rgba(0,0,0,0.32)')
        mg.addColorStop(1, 'rgba(0,0,0,0)')
        rctx.fillStyle = mg
        rctx.fillRect(0, 0, W, H)
        rctx.globalCompositeOperation = 'source-over'
        g.drawImage(refl, 0, 0)
      }
      drawRingCards(g, st, false)
      paintBokeh(g, t, st.phi * W * 0.3, 0, true)
      // 正前方那张的一句话：地板上、倒影下面
      const ph = beatAt(sheet, t)
      if (ph.phase === 'hold' || ph.phase === 'move') {
        const b = sheet.beats[ph.i]
        const p = sheet.photos[b.photo]
        if (p.cap) {
          const e = clamp01((t - b.land - 0.15) / 0.5)
          const out = 1 - clamp01((t - b.leave) / 0.3)
          if (e > 0 && out > 0) {
            const fs = p.cap.px
            g.setTransform(1, 0, 0, 1, 0, 0)
            g.font = fontCss(sheet, sheet.fontKey, fs, p.caption)
            g.textAlign = 'center'
            g.textBaseline = 'alphabetic'
            g.shadowColor = rgba(theme.title, 0.6)
            g.shadowBlur = fs * 0.35
            const lh = fs * 1.1
            const y0 = Math.min(H * 0.93 - (p.cap.lines.length - 1) * lh, floorY + H * 0.13)
            p.cap.lines.forEach((ln, li) => writeOn(g, ln, W / 2, y0 + li * lh + (1 - easeOutCubic(e)) * fs * 0.3, fs, theme.caption, clamp01(e * 1.6 * p.cap.lines.length - li), out, 'center'))
            g.shadowBlur = 0
          }
        }
      }
      if (t > sheet.outro.at) {
        const a = smoothstep(sheet.outro.at + 0.4, sheet.outro.at + 1.4, t)
        if (a > 0) paintBg(g, a)
      }
    }

    // ── 片头 / 片尾的字 ──

    function paintTitle(g, fit, text, subFit, sub, life, alpha, withDeco) {
      if (!fit || alpha <= 0.003) return
      const fs = fit.px
      const lh = fs * 1.08
      const lines = fit.lines
      const sc = lerp(0.94, 1, easeOutCubic(life / 1.4))
      const cy = H * 0.47
      g.save()
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.translate(W / 2, cy)
      g.scale(sc, sc)
      g.font = fontCss(sheet, sheet.endFont, fs, text)
      g.textBaseline = 'middle'
      g.shadowColor = rgba(theme.title, light ? 0.25 : 0.55)
      g.shadowBlur = fs * 0.22
      const y0 = -((lines.length - 1) * lh) / 2 - (sub ? fs * 0.18 : 0)
      const e = clamp01(life / 1.2)
      // 参考片的片名是粗毛笔手写体：系统里的手写体细，同色描一圈边加粗
      const bold = sheet.endFont === 'script' || sheet.endFont === 'marker' ? fs * 0.04 : 0
      lines.forEach((ln, li) => writeOn(g, ln, 0, y0 + li * lh, fs, theme.title, clamp01(e * lines.length - li), alpha, 'center', bold))
      g.shadowBlur = 0
      if (sub && subFit) {
        const fs2 = subFit.px
        g.font = fontCss(sheet, 'serif', fs2, sub).replace(/^700 /, '400 ')
        if ('letterSpacing' in g) g.letterSpacing = `${(fs2 * 0.18).toFixed(1)}px`
        g.fillStyle = theme.sub
        g.textAlign = 'center'
        g.globalAlpha = alpha * clamp01((life - 0.7) / 0.6)
        g.fillText(subFit.lines.join(' '), 0, y0 + (lines.length - 1) * lh + fs * 0.62 + fs2 * 0.6)
        if ('letterSpacing' in g) g.letterSpacing = '0px'
      }
      // 点缀：几颗描边的心（像参考片那样一笔画出来）/ 闪烁的星光
      if (withDeco && sheet.deco !== 'none') {
        const spots = [[0.46, -0.62, 0.32], [0.6, -0.34, 0.2], [-0.52, 0.05, 0.22], [-0.38, 0.52, 0.16]]
        const boxW = Math.min(W * 0.84, Math.max(...lines.map((l) => textWidth(sheet, sheet.endFont, l, fs))))
        spots.forEach(([u, v2, s0], k) => {
          const de = clamp01((life - 0.5 - k * 0.18) / 0.7)
          if (de <= 0) return
          const s = fs * s0 * 2.2
          // 贴着字块的四周放，出不了画
          const x = clamp(u * boxW, -W / 2 / sc + s * 0.7, W / 2 / sc - s * 0.7)
          const y = clamp(v2 * (lines.length * lh + fs * 0.6), -cy / sc + s, (H - cy) / sc - s)
          g.globalAlpha = alpha * Math.min(1, de * 1.5)
          g.strokeStyle = theme.title
          g.fillStyle = theme.title
          g.lineWidth = Math.max(1, fs * 0.035)
          g.beginPath()
          if (sheet.deco === 'hearts') {
            heartPath(g, x, y - s * 0.45, s)
            const len = s * 3.4
            if (typeof g.setLineDash === 'function') {
              g.setLineDash([len, len])
              g.lineDashOffset = len * (1 - easeInOutSine(de))
            }
            g.stroke()
            if (typeof g.setLineDash === 'function') g.setLineDash([])
          } else {
            const tw2 = 0.65 + 0.35 * Math.sin(life * 4 + k * 1.7)
            sparklePath(g, x, y, s * 0.42 * tw2 * easeOutBack(de))
            g.fill()
          }
        })
      }
      g.restore()
    }
    function paintTitles(g, t) {
      const I = sheet.intro
      if (I.title && t < I.titleEnd + 0.5) {
        const a = smoothstep(0.25, 0.85, t) * (1 - smoothstep(I.titleEnd - 0.55, I.titleEnd + 0.35, t))
        if (a > 0) {
          // 字后面压一层底色（照片上也看得清）
          g.setTransform(1, 0, 0, 1, 0, 0)
          g.globalAlpha = a * (sheet.style === 'kenburns' || sheet.style === 'filmstrip' ? 0.55 : 0.4)
          g.fillStyle = sheet.style === 'kenburns' || sheet.style === 'filmstrip' ? '#000000' : theme.bg
          g.fillRect(0, 0, W, H)
          g.globalAlpha = 1
          paintTitle(g, I.fit, I.title, I.subFit, I.sub, t - 0.25, a, false)
        }
      }
      const O = sheet.outro
      if (O.text && t > O.at + 0.6) {
        const a = smoothstep(O.at + 0.8, O.at + 1.5, t)
        paintTitle(g, O.fit, O.text, O.subFit, O.sub, t - O.at - 0.8, a, true)
      }
    }

    // ── 调色 / 颗粒 / 灰尘 / 黑边 / 淡入淡出 ──

    function grade(g, t) {
      g.setTransform(1, 0, 0, 1, 0, 0)
      const T = theme
      const fill = (op, color, a) => {
        if (!(a > 0.002)) return
        g.globalCompositeOperation = op
        g.globalAlpha = clamp01(a)
        g.fillStyle = color
        g.fillRect(0, 0, W, H)
      }
      if (T.sepia) {
        fill('saturation', '#808080', T.sepia * 0.9)
        fill('color', '#a8783f', T.sepia * 0.5)
      }
      if (T.tint) fill('soft-light', T.tint[0], T.tint[1])
      if (T.haze) fill('screen', T.haze[0], T.haze[1])
      if (T.vignette && T.vignette[1] > 0) {
        const R = Math.hypot(W, H) / 2
        const rg = g.createRadialGradient(W / 2, H / 2, R * 0.42, W / 2, H / 2, R * 1.02)
        rg.addColorStop(0, 'rgba(255,255,255,0)')
        rg.addColorStop(1, rgba(T.vignette[0], T.vignette[1]))
        g.globalCompositeOperation = 'multiply'
        g.globalAlpha = 1
        g.fillStyle = rg
        g.fillRect(0, 0, W, H)
      }
      if (T.flicker) {
        const fl = (rnd(sheet.seed, Math.floor(t * fps), 71) - 0.5) * 2 * T.flicker
        if (fl > 0) fill('screen', '#ffe2b0', fl * 0.6)
        else fill('source-over', '#000000', -fl)
      }
      g.globalCompositeOperation = 'source-over'
      g.globalAlpha = 1
    }
    function grainAndDust(g, t) {
      g.setTransform(1, 0, 0, 1, 0, 0)
      const frameNo = Math.floor(t * fps)
      if (theme.dust) {
        const nDots = Math.floor(rnd(sheet.seed, frameNo, 73) * 5)
        for (let i = 0; i < nDots; i += 1) {
          const x = rnd(sheet.seed, frameNo * 7 + i, 74) * W
          const y = rnd(sheet.seed, frameNo * 7 + i, 75) * H
          const r = (0.6 + rnd(sheet.seed, frameNo * 7 + i, 76) * 2.2) * (short / 1080)
          g.globalAlpha = 0.35 + rnd(sheet.seed, frameNo * 7 + i, 77) * 0.3
          g.fillStyle = rnd(sheet.seed, frameNo * 7 + i, 78) < 0.7 ? '#140c06' : '#f6ecd8'
          g.beginPath()
          g.arc(x, y, r, 0, TAU)
          g.fill()
        }
        // 划痕：隔一阵来一道，停几帧
        const slot = Math.floor(frameNo / 6)
        if (rnd(sheet.seed, slot, 79) < 0.18) {
          const x = rnd(sheet.seed, slot, 80) * W
          g.globalAlpha = 0.18
          g.fillStyle = '#f2e6d0'
          g.fillRect(x, 0, Math.max(1, short / 1080), H)
        }
      }
      const pat = theme.grain > 0 ? grainOf(g) : null
      if (pat) {
        const ox = Math.floor(rnd(sheet.seed, frameNo, 82) * 256)
        const oy = Math.floor(rnd(sheet.seed, frameNo, 83) * 256)
        g.globalCompositeOperation = 'overlay'
        g.globalAlpha = theme.grain * 2.2
        g.translate(-ox, -oy)
        g.fillStyle = pat
        g.fillRect(0, 0, W + 256, H + 256)
        g.setTransform(1, 0, 0, 1, 0, 0)
      }
      g.globalCompositeOperation = 'source-over'
      g.globalAlpha = 1
    }
    function fades(g, t) {
      g.setTransform(1, 0, 0, 1, 0, 0)
      // 开场从黑里淡入（3D 相册 / 老照片慢一点）
      const fin = sheet.style === 'gallery3d' || sheet.style === 'kenburns' ? 0.9 : 0.45
      const a0 = 1 - smoothstep(0, fin, t)
      if (a0 > 0.002) {
        g.globalAlpha = a0
        g.fillStyle = '#000000'
        g.fillRect(0, 0, W, H)
      }
      const a1 = smoothstep(sheet.total - 0.75, sheet.total - 0.04, t)
      if (a1 > 0.002) {
        g.globalAlpha = a1
        g.fillStyle = theme.endFade
        g.fillRect(0, 0, W, H)
      }
      g.globalAlpha = 1
    }

    // ── 一帧 ──

    function scene(g, t, K) {
      if (sheet.style === 'gallery3d') drawGallery(g, t, K || 1)
      else if (sheet.style === 'polaroid') drawPolaroid(g, t)
      else if (sheet.style === 'filmstrip') drawFilm(g, t)
      else if (sheet.style === 'timeline') drawTimeline(g, t)
      else if (sheet.style === 'kenburns') drawKenBurns(g, t)
      else drawCarousel(g, t)
    }
    /** 这一帧镜头动得多快（屏幕像素 / 半帧），按风格估 */
    function speedOf(t0, t1) {
      const s = sheet.style
      if (s === 'gallery3d') {
        const a = camGallery(sheet, t0)
        const b = camGallery(sheet, t1)
        let m = 0
        for (const it of sheet.items) {
          const ra = galleryRect(sheet, it, a)
          const rb = galleryRect(sheet, it, b)
          if (!ra || !rb || ra.x1 < 0 || ra.x0 > W || ra.y1 < 0 || ra.y0 > H) continue
          m = Math.max(m, Math.hypot(ra.cx - rb.cx, ra.cy - rb.cy) + Math.abs(ra.x1 - ra.x0 - (rb.x1 - rb.x0)) * 0.5)
        }
        return m
      }
      if (s === 'polaroid' || s === 'timeline') {
        const cam = s === 'polaroid' ? camPolaroid : camTimeline
        const a = cam(sheet, t0)
        const b = cam(sheet, t1)
        const R = Math.hypot(W, H) / 2
        return Math.hypot(a.cx - b.cx, a.cy - b.cy) * a.s + Math.abs(Math.log(a.s / b.s)) * R + Math.abs(a.r - b.r) * R
      }
      if (s === 'filmstrip') return Math.abs(camFilm(sheet, t0).o - camFilm(sheet, t1).o) * sheet.film.pitch
      if (s === 'carousel') return (Math.abs(camCarousel(sheet, t0).phi - camCarousel(sheet, t1).phi) * TAU * sheet.ring.R) / sheet.ring.N
      return 0
    }
    function draw(t) {
      if (!built) return
      const move = speedOf(t, Math.max(0, t - shutter))
      // 动得快就一帧叠几张（最多 16 张，快速横移时少了是一道道的）
      const K = clamp(Math.ceil(move / 5), 1, 16)
      if (K <= 1) scene(ctx, t, 1)
      else {
        for (let i = 0; i < K; i += 1) {
          const ti = t - (shutter * i) / (K - 1)
          if (i === 0) scene(ctx, ti, K)
          else {
            scene(tctx, ti, K)
            ctx.setTransform(1, 0, 0, 1, 0, 0)
            ctx.globalAlpha = 1 / (i + 1)
            ctx.drawImage(tmp, 0, 0)
            ctx.globalAlpha = 1
          }
        }
      }
      grade(ctx, t)
      if (sheet.style === 'filmstrip') {
        const F = sheet.film
        const y = F.vertical ? H * 0.92 : Math.min(H * 0.93, H / 2 - H * 0.04 + F.band / 2 + short * 0.1)
        paintTyped(ctx, t, W / 2, y, 'center', short * 0.044, true)
      }
      if (sheet.style === 'kenburns') {
        const lb = sheet.letterbox
        const y = H - lb - short * (sheet.portrait ? 0.1 : 0.06)
        paintTyped(ctx, t, W * 0.06, y, 'left', short * 0.042, false)
        // 右下角相机日期戳
        const ph = beatAt(sheet, t)
        if (ph.phase === 'hold' || ph.phase === 'move') {
          const b = sheet.beats[ph.i]
          const p = sheet.photos[b.photo]
          const a = clamp01((t - b.land - 0.2) / 0.25) * (1 - clamp01((t - b.leave - 0.2) / 0.25))
          if (p.date && a > 0) {
            const fs = short * 0.036
            ctx.setTransform(1, 0, 0, 1, 0, 0)
            ctx.font = `700 ${fs.toFixed(1)}px "Consolas","Courier New",monospace`
            ctx.textAlign = 'right'
            ctx.textBaseline = 'alphabetic'
            ctx.fillStyle = '#ff8a2a'
            ctx.shadowColor = 'rgba(255,90,0,0.8)'
            ctx.shadowBlur = fs * 0.35
            ctx.globalAlpha = a * 0.92
            ctx.fillText(stampOf(p.date), W * 0.94, y)
            ctx.shadowBlur = 0
            ctx.globalAlpha = 1
          }
        }
      }
      paintTitles(ctx, t)
      grainAndDust(ctx, t)
      if (sheet.style === 'kenburns' && sheet.letterbox > 0) {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalAlpha = 1
        ctx.fillStyle = '#000000'
        ctx.fillRect(0, 0, W, sheet.letterbox)
        ctx.fillRect(0, H - sheet.letterbox, W, sheet.letterbox)
      }
      fades(ctx, t)
    }

    // ── 声音：挂载时就登记（分段渲染时 onRender 里登记的会丢）──
    const cues = sfxPlan(sheet, { sfx: P.sfx, sfxGain: P.sfxGain })
    if (cues.length && window.MG && typeof MG.sfx === 'function') {
      const end = Number(cfg.duration) > 0 ? Number(cfg.duration) : sheet.total
      for (const c of cues) if (c.at <= end + 1e-6) MG.sfx(c.id, Object.assign({ at: c.at, gain: c.gain }, c.dur ? { dur: c.dur } : {}))
    }
    const music = P.music === false || P.music === 'none' || P.music === 'off' ? null : str(P.music) || 'warm'
    if (music && window.MG && typeof MG.music === 'function') MG.music({ style: music, fadeIn: 1.2, fadeOut: 2.4, ending: 'fade' })

    function writeExtra() {
      const sets = sampleSetsOf(sheet, 8)
      let layout = []
      try {
        layout = layoutReport(sheet).slice(0, 40)
      } catch (err) {
        layout = [{ what: 'error', block: false, text: String((err && err.message) || err).slice(0, 200) }]
      }
      if(!embedded)window.__mgExtra = Object.assign({}, window.__mgExtra, {
        sampleTimes: sets.flatMap((s) => s.times).slice(0, 24),
        sampleSets: sets,
        memoir: {
          style: sheet.style,
          theme: sheet.themeKey,
          total: r2(sheet.total),
          photos: sheet.photos.length,
          loaded: keys.length - failed.length,
          failed: failed.slice(0, 20),
          beats: sheet.beats.map((b) => ({ photo: b.photo, land: r2(b.land), leave: r2(b.leave) })),
          moves: sheet.moves || null,
          items: sheet.items ? sheet.items.length : null,
          layout,
          sfx: { n: cues.length, list: cues.slice(0, 40).map((c) => `${c.at}s ${c.id}`) },
          music,
          notes: sheet.notes
        }
      })
    }
    writeExtra()
    if(embedded) return {
      canvas:view,
      ready:Promise.all(pending),
      paint(t,run) {
        const base=ctx
        try{run(base,(surface,at)=>{ctx=surface;draw(at??t)})}
        finally{ctx=base}
      },
      dispose(){

        view.width=view.height=1
      }
    }
    if (window.MG && typeof MG.onRender === 'function') MG.onRender((t) => draw(t))
    return {
      get plan() {
        return sheet
      },
      ready,
      draw
    }
  }

  window.MGMemoir = {
    mount,
    plan,
    cameraAt,
    mainRectOf,
    galleryRect,
    layoutReport,
    sampleSetsOf,
    sfxPlan,
    beatAt,
    kbStateOf,
    ringPose,
    filmFrameOf,
    textWidth,
    setMeasure,
    fitText,
    stampOf,
    STYLES,
    STYLE_KEYS,
    THEMES,
    THEME_KEYS,
    FONTS,
    FONT_KEYS
  }
})()
