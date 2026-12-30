/**
 * MGKinetic —— 动态文字（Kinetic Typography）场景引擎。横屏、竖屏都画，镜头跟着最新的那个词走。
 *
 * 页面里这么用（和 reel.js / lyric.js 同一个路子）：
 *   <script src="kb-mg://lib/mg/kit/kinetic.js"></script>
 *   <script>MGKinetic.mount(MG.params.kinetic)</script>
 *
 * ## 八种风格（逐帧看参考片学来的，见 shared/kineticType.ts 的说明）
 *
 * - block 旋转词块（「Smooth 3D Camera movement in After Effects」，逐帧对过 254 帧）：
 *   新词贴着**上一个词（或最近两三个词）**的下边 / 右边 / 上边，字号缩放到和那条边一样长，拼成一路拐弯的台阶；
 *   隔一两个词新词横过来放，镜头在三维里转 90° 把它转正（大多逆时针）—— 越早的词越小、方向各不相同。
 *   镜头一直斜着透视看这张纸、顺滑地漂；转身那一下，离新词远的那一截旧字沿一条线往纸后面折过去（像盒子的侧面），过一会儿再展开。
 *   进场：大多逐字母从下面淡入浮上来；一部分整词从贴着的那条边翻开（像开门 / 翻页）；开头两个词整词淡入。
 *   最后一个词出来后拉远看整块，最后 0.4 秒顺时针甩走、推近、重运动模糊。
 * - fisheye 鱼眼词流（「Kinetic Typography Animation in After Effects」）：
 *   白色方格纸上，一句话拆成几个词错落摆开（左右交错、大小不一）；每个词出来镜头就带模糊「甩」到它上面停住，
 *   一句说完镜头横着甩到下一块空地上开始下一句。整个画面套一层桶形（鱼眼）畸变，方格线是弯的、字也跟着弯。
 * - tunnel 文字隧道：词沿纵深一个个排开、绕着中心螺旋错开，镜头往前飞，讲到哪个词正好飞到它面前，飞过去它就放大消失。
 * - flash 一词一屏：每个词撑满整屏，硬切换下一个；重点词反色、放大，虚词变小。
 *
 * 下面四种逐帧看「参考/视频风格/文字动画」里的 Kinetic Typography #3–#6 学来的：
 * - rise 升起长阶（#3）：字一行行铺在一张往远处倒的地面上（镜头低头看），新行出在远处，镜头沿地面往前推，
 *   近处的旧行变大、虚掉（景深）；新词从镜头这边落到地面上。和旋转词块共用三维渲染。
 * - lockup 拼字海报（#4）：左对齐、两端齐的海报字块（大词一行，右边挂两个上下叠的小词），
 *   镜头每个词都甩过去推近（横向重运动模糊），一句说完拉远露出整块。
 * - cluster 词团甩镜（#5）：方格纸 + 鱼眼，一句一团，团里粗细 / 斜体混排、每个词歪一点，弹出来或横着拉开。
 * - scatter 倾斜散字（#6）：词歪着（±22°）随手撒开、大小悬殊、挨着前几个词，镜头跟着新词慢慢移，新词从很小弹出来。
 *
 * ## 分工
 *
 * 文案怎么切成词、每个词什么时候出来、哪些是重点（emph 0 虚词 / 1 普通 / 2 重点），是工具层 shared/kineticType.ts 做的；
 * 这里拿到 units = [{ text, at, end, emph, phrase }]（场景内秒数），负责摆位置、排镜头、画、查排版。
 * plan / cameraAt / layoutReport / sampleSetsOf 是纯函数（离线自检和渲染层的落地前检查直接调）。
 *
 * ## 画法
 *
 * 2D canvas 画字（字号按屏幕像素算，镜头推得再近字也是清的），镜头动得快时一帧画几张平均（运动模糊）；
 * 透视倾斜 / 鱼眼 / 色差用一层 WebGL 后处理（画面先画在一张四周多留一圈的画布上，着色器按反向映射去取）。
 * 没有 WebGL 就直接画、不带镜头畸变（并记一条提醒）。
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
  const easeOutQuint = (x) => 1 - Math.pow(1 - clamp01(x), 5)
  const easeInCubic = (x) => Math.pow(clamp01(x), 3)
  /** 冲过头一点再回来（弹出来的词） */
  const easeOutBack = (x) => {
    const t = clamp01(x) - 1
    return 1 + 2.7 * t * t * t + 1.7 * t * t
  }
  /** 起步极快、收尾极慢（AE 里把速度峰值往左拖的那条曲线） */
  const easeSnap = (x) => {
    const t = clamp01(x)
    return 1 - Math.pow(1 - t, 4.2)
  }
  /** AE 的缓入缓出（Easy Ease）：慢起、慢停 —— 旋转词块的镜头一直在顺滑地漂，不是一拍一甩 */
  const easeSmooth = (x) => {
    const t = clamp01(x)
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
  }
  const EASES = { snap: easeSnap, smooth: easeSmooth, out: easeOutCubic, quint: easeOutQuint, in: easeInCubic, linear: (x) => clamp01(x) }
  const isCjk = (ch) => /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3040-\u30ff\uac00-\ud7af]/.test(ch)
  const hasCjk = (s) => /[\u2e80-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/.test(String(s || ''))
  const hex2rgb = (hex) => {
    const h = String(hex || '#000000').replace('#', '')
    const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6)
    return [parseInt(v.slice(0, 2), 16) || 0, parseInt(v.slice(2, 4), 16) || 0, parseInt(v.slice(4, 6), 16) || 0]
  }
  const rgba = (hex, a) => {
    const c = hex2rgb(hex)
    return `rgba(${c[0]},${c[1]},${c[2]},${a})`
  }
  const lumOf = (hex) => {
    const c = hex2rgb(hex)
    return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255
  }
  const warn = (m) => {
    if (window.MG && typeof MG.warn === 'function') MG.warn(m)
  }
  /** 最短的转角差（弧度） */
  const angDiff = (a, b) => {
    let d = (b - a) % TAU
    if (d > Math.PI) d -= TAU
    if (d < -Math.PI) d += TAU
    return d
  }

  // ── 风格 / 配色 / 字型 ──────────────────────────────────────────

  /** 八种风格（key 和 shared/kineticType.ts 的 KINETIC_STYLES 对得上，自检会比） */
  const STYLES = {
    /**
     * 旋转词块是**真 3D**（逐帧对过参考片 254 帧，见 planBlock）：字是一张平铺在三维里的纸，镜头一直斜着透视看它。
     * - 新词占画面半屏多宽、差不多正对着，已经说过的字往纸面远处退（lean：纸面朝旧字那一侧倒）；
     *   走的那一下多倒一点（sway），转 90° 那一拍倒得最狠（flip）。
     * - 转身时**折页**：离新词远的那一截旧字沿一条直线往纸后面折到 fold 度（参考片 2.5 秒「certain MAN」、
     *   5.1 秒「he was AGO」被压成盒子侧面那样的一条，前面的字还是正对着 —— 一张平纸怎么斜都斜不出这条折痕），过一会儿再展开。
     * fov 是画面短边方向的视角（度）；perBlock 一块最多攒几个词（参考片 16 个词是一整块）。
     */
    block: { name: '旋转词块', theme: 'noir', lens: { k: 0.04, ca: 0, tiltX: 0, tiltY: 0 }, perBlock: 16, fov: 72, lean: 22, sway: 7, flip: 28, fold: 80 },
    fisheye: { name: '鱼眼词流', theme: 'gridPaper', lens: { k: 0.3, ca: 0.0035, tiltX: 3, tiltY: 0 } },
    tunnel: { name: '文字隧道', theme: 'deep', lens: { k: 0.08, ca: 0.003, tiltX: 0, tiltY: 0 } },
    flash: { name: '一词一屏', theme: 'mono', lens: { k: 0, ca: 0, tiltX: 0, tiltY: 0 } },
    // 下面四种逐帧看「参考/视频风格/文字动画」里的 Kinetic Typography #3–#6 学来的
    /** #3 字铺在往远处倒的地面上，镜头往前推，近处的行虚掉（pitch = 镜头低头的角度，dof = 景深强弱） */
    rise: { name: '升起长阶', theme: 'fog', face: 'geoItalic', lens: { k: 0, ca: 0, tiltX: 0, tiltY: 0 }, fov: 50, pitch: 52, dof: 1 },
    /** #4 左对齐两端齐的海报字块，镜头每个词都甩过去推近 */
    lockup: { name: '拼字海报', theme: 'emerald', face: 'geo', lens: { k: 0, ca: 0, tiltX: 0, tiltY: 0 } },
    /** #5 方格纸 + 鱼眼，一句一团、粗细斜体混排、词歪一点 */
    cluster: { name: '词团甩镜', theme: 'mintGrid', face: 'geo', lens: { k: 0.28, ca: 0.003, tiltX: 2, tiltY: 0 } },
    /** #6 词歪着随手撒开、大小悬殊，镜头跟着新词慢慢移 */
    scatter: { name: '倾斜散字', theme: 'chalk', face: 'geo', lens: { k: 0, ca: 0, tiltX: 0, tiltY: 0 } }
  }
  const STYLE_KEYS = Object.keys(STYLES)

  /**
   * 配色档：bg 底色、fg 普通词、accents 重点词轮着用的几种强调色；grid = 方格线（鱼眼词流那张方格纸）；
   * texture = 真实材质照片（resources/mg/textures）；transparent = 透明底（叠在口播画面上，字带深色描边）。
   */
  const THEMES = {
    noir: { name: '黑底彩字', bg: '#0b0b0c', fg: '#f4f4f2', accents: ['#7cf03a', '#2fc6dc', '#ff2b54', '#ffb21f'], vignette: 0.35 },
    gridPaper: { name: '方格纸', bg: '#f4f4f1', fg: '#121212', accents: ['#c8102e', '#f2b705', '#8e1b1b'], grid: '#c9c9c4', vignette: 0.12 },
    deep: { name: '深空', bg: '#05060f', fg: '#ffffff', accents: ['#5ad7ff', '#ff4fd8', '#ffe14d'], ring: '#3a4a8a', vignette: 0.45, glow: true },
    mono: { name: '白底黑字', bg: '#f3f0e8', fg: '#111111', accents: ['#e8362c'], vignette: 0.06 },
    neon: { name: '霓虹', bg: '#0a0618', fg: '#ffffff', accents: ['#ff3df2', '#3df2ff', '#fff23d'], vignette: 0.4, glow: true },
    paper: { name: '真实纸面', bg: '#e9e4d8', fg: '#1a1a1a', accents: ['#d62828', '#1d4ed8', '#e0a100'], texture: 'paper.jpg', vignette: 0.18 },
    kraft: { name: '牛皮纸', bg: '#b88f5e', fg: '#1b1410', accents: ['#f6efe0', '#b3171f'], texture: 'kraft.jpg', vignette: 0.2 },
    transparent: { name: '透明叠加', bg: null, fg: '#ffffff', accents: ['#ffd400', '#3df2ff', '#ff4d6d'], stroke: '#111111', vignette: 0 },
    /** 升起长阶：中间发白、四周发灰的雾面，地面上一层淡格子，字带一点软阴影（#3） */
    fog: { name: '雾白地面', bg: '#dededb', fg: '#121212', accents: ['#1fd65f'], floorGrid: '#c9c9c5', radial: { color: '#ffffff', a: 0.95, x: 0.5, y: 0.42, r: 0.7 }, shadow: true, vignette: 0.2 },
    /** 拼字海报：近黑底，左上一团墨绿的光，白字 + 薄荷绿（#4） */
    emerald: { name: '墨绿夜', bg: '#030605', fg: '#f4f6f4', accents: ['#33f5a0'], radial: { color: '#0f5c35', a: 0.9, x: 0.32, y: 0.12, r: 0.85 }, vignette: 0.4 },
    /** 词团甩镜：浅灰方格纸，黑字 + 绿（#5） */
    mintGrid: { name: '方格纸·绿', bg: '#e6e6e4', fg: '#111111', accents: ['#36d27d'], grid: '#b7b7b3', vignette: 0.1 },
    /** 倾斜散字：平平的浅灰纸，黑字 + 绿（#6） */
    chalk: { name: '浅灰纸', bg: '#d7d7d5', fg: '#151515', accents: ['#17c35f'], vignette: 0.06 }
  }
  const THEME_KEYS = Object.keys(THEMES)
  const TEXTURE_BASE = 'kb-mg://lib/mg/textures/'

  /**
   * 字型：condensed 窄长粗黑（参考片那种，西文 Impact 系、中文横向收窄一点）；heavy 宽粗黑；serif 粗宋 / 粗衬线。
   * 中文字体用系统 / 字体包里有的（Impact 没有中文字形，浏览器按顺序往后找）。
   */
  const GEO_FAMILY = '"Montserrat","Poppins","Gilroy","Segoe UI Black","Segoe UI","Microsoft YaHei","Noto Sans SC",sans-serif'
  /** 细一档要从有常规字重的字族里取（Segoe UI Black 只有一个特粗字重，要 500 也还是特粗） */
  const GEO_LIGHT_FAMILY = '"Montserrat","Poppins","Gilroy","Segoe UI","Microsoft YaHei","Noto Sans SC",sans-serif'
  /** canvas 的 font 串：斜体 + 字重 + 字号 + 字体 */
  const fontOf = (face, px) => `${face.italic ? 'italic ' : ''}${face.weight} ${px}px ${face.family}`
  const FACES = {
    condensed: { name: '窄长粗黑', family: '"Impact","Bahnschrift SemiBold Condensed","Arial Narrow","ZCOOL QingKe HuangYou","Microsoft YaHei","Noto Sans SC",sans-serif', weight: '900', cjkScale: 0.84, upper: true },
    heavy: { name: '宽粗黑', family: '"Arial Black","Segoe UI Black","Microsoft YaHei","Noto Sans SC",sans-serif', weight: '900', cjkScale: 1, upper: false },
    serif: { name: '粗衬线', family: '"Georgia","Times New Roman","Noto Serif SC","Source Han Serif SC","SimSun",serif', weight: '700', cjkScale: 1, upper: false },
    /** 几何圆润的粗黑（参考片 #3–#6 那种 Montserrat 系；没装就用系统的 Segoe UI Black / 微软雅黑） */
    geo: { name: '圆润粗黑', family: GEO_FAMILY, weight: '900', cjkScale: 1, upper: false },
    geoItalic: { name: '圆润粗斜', family: GEO_FAMILY, weight: '900', italic: true, cjkScale: 1, upper: false },
    /** 词团甩镜里混排用的细一档（不单独给用户挑） */
    geoLight: { name: '圆润细黑', family: GEO_LIGHT_FAMILY, weight: '400', cjkScale: 1, upper: false }
  }
  const FACE_KEYS = Object.keys(FACES)

  // ── 量字 ───────────────────────────────────────────────────────

  let measureCtx = null
  const measureCache = new Map()
  /** 量字用的画布（渲染层 / 挂载时给真画布；离线自检不给就按估的） */
  function setMeasure(ctx) {
    measureCtx = ctx && typeof ctx.measureText === 'function' ? ctx : null
    measureCache.clear()
  }
  /**
   * 一个词按 100px 量：{ w, asc, desc }（px）。中文按字型收窄；量不了就估：
   * 中文 1 个字号，窄长体的西文大写 0.55、小写 0.48、数字 0.52、空格 0.22（宽粗黑另一套）。
   */
  function measureWord(text, faceKey) {
    const face = FACES[faceKey] || FACES.condensed
    const s = String(text || '')
    const key = `${faceKey}|${s}`
    const hit = measureCache.get(key)
    if (hit) return hit
    const cjk = hasCjk(s)
    const k = cjk ? face.cjkScale : 1
    let w = 0
    let asc = 0
    let desc = 0
    if (measureCtx) {
      measureCtx.font = fontOf(face, 100)
      const m = measureCtx.measureText(s)
      w = Number(m.width) || 0
      asc = Number(m.actualBoundingBoxAscent)
      desc = Number(m.actualBoundingBoxDescent)
    }
    const condensed = faceKey === 'condensed' || !FACES[faceKey]
    if (!(w > 0)) {
      for (const ch of s) {
        if (isCjk(ch)) w += 100
        else if (/\s/.test(ch)) w += 22
        else if (/[0-9]/.test(ch)) w += condensed ? 52 : 70
        else if (/[A-Z]/.test(ch)) w += condensed ? 55 : 78
        else w += condensed ? 48 : 64
      }
    }
    const measured = Number.isFinite(asc) && asc > 0
    if (!measured) asc = cjk ? 88 : /[A-Z0-9bdfhklt]/.test(s) ? 80 : 58
    if (!measured || !Number.isFinite(desc) || desc < 0) desc = cjk ? 12 : /[gjpqy]/.test(s) ? 20 : 1
    const out = { w: Math.max(1, w * k), asc, desc, h: Math.max(1, asc + desc), cjk, k }
    measureCache.set(key, out)
    return out
  }
  /**
   * 引擎画的时候实际用的文本（窄长体的重点词西文转大写）。keepCase = 照原文大小写
   * （旋转词块：参考片里「certain」「Russia」「in his」是小写、「MAN」「AGO」「GLOW」是大写，全照文案）。
   */
  const shownText = (text, faceKey, emph, keepCase) => {
    const face = FACES[faceKey] || FACES.condensed
    const s = String(text || '')
    if (hasCjk(s) || keepCase) return s
    return face.upper && emph >= 2 ? s.toUpperCase() : s
  }

  // ── 规划：units → 每个词摆在哪、镜头每一拍到哪 ─────────────────

  /**
   * 镜头状态 { cx, cy, s, r }：屏幕 = 画面中心 + s · R(−r) · (世界 − (cx, cy))。
   * 一拍 = { at, dur, ease, goal, from? }：from 不给 = 上一拍算出来的当时状态（拍子可以叠：上一拍没走完下一拍就出发）。
   */
  const STILL = { cx: 0, cy: 0, s: 1, r: 0 }

  function resolveStyle(v) {
    return STYLES[v] ? v : 'block'
  }
  function resolveTheme(v, style) {
    return THEMES[v] ? v : STYLES[style].theme
  }

  /**
   * 参数 → 排好的「表」（纯函数）：
   * spec = { style, theme, face, colors?, units:[{ text, at, end, emph, phrase }], width, height, duration, seed, perBlock, lens }
   */
  function plan(spec) {
    const S = spec || {}
    const notes = []
    const style = resolveStyle(S.style)
    if (S.style && !STYLES[S.style]) notes.push(`没有风格「${S.style}」，用了 block 旋转词块（有：${STYLE_KEYS.join(' / ')}）`)
    const themeKey = resolveTheme(S.theme, style)
    if (S.theme && !THEMES[S.theme]) notes.push(`没有配色「${S.theme}」，用了 ${themeKey}（有：${THEME_KEYS.join(' / ')}）`)
    const base = THEMES[themeKey]
    const custom = S.colors && typeof S.colors === 'object' ? S.colors : {}
    const theme = Object.assign({}, base, {
      bg: custom.bg === undefined ? base.bg : custom.bg,
      fg: custom.fg || base.fg,
      accents: Array.isArray(custom.accents) && custom.accents.length ? custom.accents.slice(0, 6) : base.accents
    })
    const faceKey = FACES[S.face] ? S.face : STYLES[style].face || (style === 'flash' ? 'heavy' : 'condensed')
    const W = Number(S.width) > 0 ? Number(S.width) : 1080
    const H = Number(S.height) > 0 ? Number(S.height) : 1920
    const seed = (Number(S.seed) || 20261017) >>> 0
    const portrait = W / H < 1
    const units = (Array.isArray(S.units) ? S.units : [])
      .map((u, i) => ({
        i,
        text: String((u && u.text) || '').trim(),
        at: Math.max(0, Number(u && u.at) || 0),
        end: Number(u && u.end),
        emph: [0, 1, 2].includes(Number(u && u.emph)) ? Number(u.emph) : 1,
        phrase: Number.isInteger(u && u.phrase) ? u.phrase : 0,
        color: u && typeof u.color === 'string' ? u.color : ''
      }))
      .filter((u) => u.text)
    if (!units.length) notes.push('units 是空的：没有要出的字')
    units.sort((a, b) => a.at - b.at || a.i - b.i)
    units.forEach((u, k) => {
      const next = units[k + 1]
      if (!(u.end > u.at)) u.end = next ? next.at : u.at + 0.6
      if (next && u.end > next.at) u.end = next.at
      u.end = Math.max(u.end, u.at + 0.08)
      u.k = k
    })
    const lastEnd = units.length ? units[units.length - 1].end : 0
    const tail = style === 'block' ? 1.4 : style === 'lockup' || style === 'rise' || style === 'scatter' ? 1 : 0.6
    // 给了总长就按它（但至少留到最后一个词出来后 1 秒）—— 以前取 max，给短了结尾的拉远 / 甩走会落到场景外面被裁掉
    const lastAt = units.length ? units[units.length - 1].at : 0
    const total = Number(S.duration) > 0 ? Math.max(Number(S.duration), lastAt + 1) : lastEnd + tail
    const lensBase = STYLES[style].lens
    const lensSpec = S.lens === false || S.lens === 'none' ? { k: 0, ca: 0, tiltX: 0, tiltY: 0 } : Object.assign({}, lensBase, S.lens && typeof S.lens === 'object' ? S.lens : {})
    if (S.lens === 'strong') Object.assign(lensSpec, { k: lensBase.k * 1.6 + 0.05, ca: lensBase.ca * 1.6 + 0.003 })
    if (S.lens === 'subtle') Object.assign(lensSpec, { k: lensBase.k * 0.5, ca: lensBase.ca * 0.5, tiltX: lensBase.tiltX * 0.5, tiltY: lensBase.tiltY * 0.5 })
    const lens = { k: clamp(Number(lensSpec.k) || 0, 0, 0.6), ca: clamp(Number(lensSpec.ca) || 0, 0, 0.02), tiltX: clamp(Number(lensSpec.tiltX) || 0, -25, 25), tiltY: clamp(Number(lensSpec.tiltY) || 0, -25, 25) }

    const sheet = { style, themeKey, theme, faceKey, W, H, seed, portrait, total, notes, lens, words: [], segs: [], keys: [] }
    const ctx = { S, sheet, units, W, H, seed, portrait, faceKey, theme }
    if (style === 'block') planBlock(ctx)
    else if (style === 'fisheye' || style === 'cluster') planFisheye(ctx)
    else if (style === 'tunnel') planTunnel(ctx)
    else if (style === 'rise') planRise(ctx)
    else if (style === 'lockup') planLockup(ctx)
    else if (style === 'scatter') planScatter(ctx)
    else planFlash(ctx)
    finishKeys(sheet)
    return sheet
  }

  /** 词的配色：手写的 > 重点词轮强调色 > 普通词偶尔一个强调色（旋转词块那种每个词一个颜色）> 前景色 */
  function colorOf(u, theme, n, style) {
    if (u.color) return u.color
    const acc = theme.accents
    if (u.emph >= 2) return acc[n.a++ % acc.length]
    // 普通词偶尔也上强调色（旋转词块几乎每个词一个颜色、鱼眼词流黑红黄混着）；一词一屏只给重点词
    if (style !== 'flash' && u.emph === 1 && rnd(n.seed, u.k, 5) < (style === 'fisheye' ? 0.35 : 0.28)) return acc[n.a++ % acc.length]
    return theme.fg
  }

  /**
   * 旋转词块的配色（参考片：白字为主，大约三个词里一个上强调色，绿 / 青 / 红 / 橙轮着；
   * 两个上色的词中间至少隔一个白字 —— 「certain」绿、「Russia」青、「BIG」红、「STRONG」橙、「A FLAMING」青，「MAN」「AGO」「EYES」「GLOW」都是白的）
   */
  function blockColorOf(u, theme, n) {
    if (u.color) return u.color
    const acc = theme.accents
    if (!acc || !acc.length) return theme.fg
    const p = u.emph >= 2 ? 0.5 : u.emph === 1 ? 0.3 : 0.05
    if (u.k - n.last >= 2 && rnd(n.seed, u.k, 5) < p) {
      n.last = u.k
      return acc[n.a++ % acc.length]
    }
    return theme.fg
  }

  /** 词框（世界坐标）：中心 (x, y)、宽高（词自己的方向）、转角 ang；keepCase = 照原文大小写 */
  function wordOf(u, size, x, y, ang, color, faceKey, seg, keepCase) {
    const text = shownText(u.text, faceKey, u.emph, keepCase)
    const m = measureWord(text, faceKey)
    const k = size / 100
    return { i: u.k, text, at: u.at, end: u.end, emph: u.emph, phrase: u.phrase, seg, x, y, ang, size, w: m.w * k, h: m.h * k, asc: m.asc * k, desc: m.desc * k, cjk: m.cjk, cond: m.k, color }
  }

  // ── 旋转词块 ───────────────────────────────────────────────────

  /** 旋转词块的入场（秒）：逐字母每个字母 0.2 秒、一个个错开；整词淡入 0.34 秒；整词翻开 0.3 秒 */
  const BLOCK_LETTER = 0.2
  const BLOCK_FADE = 0.34
  const BLOCK_FLAP = 0.3
  /** 字母之间错开多少秒（参考片：「MAN」一个字母 0.11 秒、「Russia」0.06 秒、「A FLAMING」0.05 秒） */
  const letterStagger = (n) => Math.min(0.1, 0.34 / Math.max(1, n - 1))
  /** 折页在 t 秒折了多少度（0 = 平的）：转身那一拍折过去，t2 起再展开 */
  function foldAngleOf(f, t) {
    if (!f || t <= f.t0) return 0
    const a = easeSmooth((t - f.t0) / Math.max(0.01, f.t1 - f.t0))
    const b = Number.isFinite(f.t2) && t > f.t2 ? easeSmooth((t - f.t2) / Math.max(0.01, f.t3 - f.t2)) : 0
    return f.max * a * (1 - b)
  }

  /**
   * 旋转词块（逐帧对过参考片 254 帧总结出来的规矩）：
   *
   * - **贴在哪**：新词贴在**上一个词（或最近两三个词拼成的那一摞）**的下边 / 右边 / 上边，字号缩放到和那条边一样长
   *   （「lived a」和「there」一样宽、「certain」和「there lived a」两行一样高、「MAN」和「certain」一样宽）；
   *   偶尔只占那条边的六成（「long」贴在「Russia」下面靠右，左边空出来的那格后面「AGO」横着填进去）。
   *   和已经摆好的字叠了就不要；挑的时候看：新词比上一个词大多少（重点词大一点、虚词小一点）、整块方不方、别老贴同一边。
   * - **转身**：隔一两个词（参考片在第 5、8、11、12、14、16 个词）新词横过来放，镜头在三维里转 90° 把它转正，
   *   大多是逆时针（画面里的字往左转）。
   * - **折页**：转身那一拍，新词和它贴着的那几个词留在前面，另一侧整截旧字沿一条直线往纸后面折到 80°（像盒子侧面一条），
   *   过一会儿（或下一次转身时）再展开 —— 参考片「in」转过来时「certain MAN」折成顶上一条，「AND」转过来时「he was AGO…」折成左边一条。
   * - **镜头**：新词正着、占画面半屏多宽，尽量连它贴着的那几个词一起框进来，整块在画面中间偏上；
   *   纸面一直朝旧字那一侧倒（旧字往远处退），镜头顺滑地漂，下一个词出来前一点点就慢慢起步。
   * - **进场**：开头两个词整词淡入浮上来（「there」「lived a」）；有颜色 / 重点、又没转身的词一半整词从贴着的那条边翻开
   *   （「certain」从左边一条竖线像门一样转开、「BIG」从上边一条红线往下翻开）；别的逐字母从下面淡入浮上来（M、A、N 一个个）。
   * - **收尾**：最后一个词出来后拉远看整块（时间不够就让最后一拍直接框整块），最后 0.42 秒整块顺时针甩走、推近、重运动模糊。
   */
  function planBlock(c) {
    const { S, sheet, units, W, H, seed, faceKey, theme } = c
    const portrait = c.portrait
    const B = STYLES.block
    const per = clamp(Number(S.perBlock) || B.perBlock, 4, 40)
    // 分块：攒够 per 个词、而且到了一句话的开头就换一块；一句话太长攒到 1.5 倍也换
    const blocks = []
    let cur = []
    units.forEach((u, k) => {
      const prev = units[k - 1]
      const phraseStart = !prev || prev.phrase !== u.phrase
      if (cur.length && ((cur.length >= per && phraseStart) || cur.length >= Math.round(per * 1.5))) {
        blocks.push(cur)
        cur = []
      }
      cur.push(u)
    })
    if (cur.length) blocks.push(cur)
    const n = { a: 0, seed, last: -9 }
    // 新词落稳时占多大（竖屏量过参考片：宽约半屏多、高不到两成）；连它贴着的那几个词一起尽量框进来的范围
    const fitW = W * (portrait ? 0.58 : 0.36)
    const fitH = H * (portrait ? 0.16 : 0.3)
    const grpW = W * (portrait ? 0.92 : 0.72)
    const grpH = H * (portrait ? 0.58 : 0.82)
    /** 纸面朝 (nx, ny)（镜头方向下、指向旧字那一侧的单位向量）倒 deg 度：那一侧离镜头远 */
    const leanTo = (nx, ny, deg) => ({ pitch: deg * ny, yaw: -deg * nx })
    /** 镜头方向 q（转了 q 个 90°）下的两条轴：U = 往右（读的方向）、V = 往下 */
    const axes = (q) => {
      const a = (q * Math.PI) / 2
      return [[Math.cos(a), Math.sin(a)], [-Math.sin(a), Math.cos(a)]]
    }
    const camBoxOf = (bb, q) => {
      const [U, V] = axes(q)
      const pts = [[bb.x0, bb.y0], [bb.x1, bb.y0], [bb.x0, bb.y1], [bb.x1, bb.y1]]
      const us = pts.map((p) => p[0] * U[0] + p[1] * U[1])
      const vs = pts.map((p) => p[0] * V[0] + p[1] * V[1])
      return { u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs) }
    }
    const toWorld = (u, v, q) => {
      const [U, V] = axes(q)
      return [U[0] * u + V[0] * v, U[1] * u + V[1] * v]
    }
    const worldBoxOfCam = (u0, u1, v0, v1, q) => {
      const ps = [toWorld(u0, v0, q), toWorld(u1, v0, q), toWorld(u0, v1, q), toWorld(u1, v1, q)]
      const xs = ps.map((p) => p[0])
      const ys = ps.map((p) => p[1])
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
    }
    const unionOf = (list) => list.reduce((a, b) => ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) }))
    const areaOf = (b) => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0)
    /** 镜头方向下：从 (x, y) 看，seg 里这些词的中心在哪个方向（单位向量；没有就朝右上） */
    const dirTo = (list, x, y, ang) => {
      if (!list.length) return [0.55, -0.83]
      const ox = list.reduce((a, w) => a + w.x, 0) / list.length - x
      const oy = list.reduce((a, w) => a + w.y, 0) / list.length - y
      const ca = Math.cos(-ang)
      const sa = Math.sin(-ang)
      const qx = ox * ca - oy * sa
      const qy = ox * sa + oy * ca
      const L = Math.hypot(qx, qy)
      return L > 1e-6 ? [qx / L, qy / L] : [0.55, -0.83]
    }

    blocks.forEach((list, bi) => {
      const segAt = bi === 0 ? 0 : Math.max(0, list[0].at - 0.12)
      const segEnd = bi + 1 < blocks.length ? Math.max(segAt + 0.3, blocks[bi + 1][0].at - 0.12) : sheet.total
      const seg = { kind: 'block', index: bi, at: segAt, end: segEnd, words: [], folds: [] }
      sheet.segs.push(seg)
      const isLast = bi + 1 >= blocks.length
      const last = list[list.length - 1]
      // 收尾：最后一块最后 0.42 秒整块甩走（参考片 8.03–8.45 秒）；中间的块进下一块前 0.26 秒转一下
      const spinDur = isLast ? 0.42 : 0.26
      const spin = !isLast || (list.length >= 3 && segEnd - last.at >= 0.95)
      const endAt = spin ? segEnd - spinDur : segEnd
      // 拉远看全貌：最后一个词说完还有 1.15 秒以上就单独拉一拍；不够就让最后一个词那一拍直接框整块
      // （参考片「GLOW」转过来的同时整块就拉远了，停 0.3 秒就甩走）
      const tailRoom = endAt - last.at
      const ownPull = list.length >= 3 && tailRoom >= 1.15
      const mergePull = list.length >= 3 && !ownPull && tailRoom >= 0.45
      const pullAt = ownPull ? Math.max(last.at + 0.6, endAt - 1.2) : endAt
      let q = 0
      let sinceTurn = 0
      let lastSide = ''
      let prevSide = ''
      let lastEnter = ''
      let noTurnNext = false
      /** 每个词的世界外框（同一块里，按出现顺序；字都是 90° 的倍数转，外框是精确的） */
      const boxes = []
      /**
       * 整块（到现在为止）框进画面：方向 qq，纸面朝 dirv 轻轻倒一点。
       * 太小的旧字（不到最大那个词的 18%）不硬框进来 —— 参考片最后那张整块里，最早那几个词小得出了画也不管，框的是后面那一大截
       */
      const wholeGoal = (qq, dirv) => {
        const big = Math.max(...seg.words.map((w) => w.size))
        const shown = seg.words.filter((w) => w.size >= big * 0.18)
        const bb = camBoxOf(unionOf(shown.map((w) => boxes[seg.words.indexOf(w)])), qq)
        const bw = Math.max(1e-6, bb.u1 - bb.u0)
        const bh = Math.max(1e-6, bb.v1 - bb.v0)
        const s = Math.min((W * (portrait ? 0.84 : 0.7)) / bw, (H * (portrait ? 0.6 : 0.8)) / bh) * 0.94
        const [cx, cy] = toWorld((bb.u0 + bb.u1) / 2, (bb.v0 + bb.v1) / 2 + ((portrait ? 0.04 : 0.02) * H) / s, qq)
        const g = Object.assign({ cx, cy, s, r: (qq * Math.PI) / 2 }, leanTo(dirv[0], dirv[1], 9))
        return keepInFrame(g, shown, W, H, blockProj(sheet))
      }
      list.forEach((u, j) => {
        const text = shownText(u.text, faceKey, u.emph, true)
        const m = measureWord(text, faceKey)
        const qPrev = q
        const isLastWord = j === list.length - 1
        let pick = null
        if (j === 0) {
          pick = { q: 0, side: 'first', size: 100, cu: 0, cv: 0, box: { x0: -m.w / 2, x1: m.w / 2, y0: -m.h / 2, y1: m.h / 2 }, anchor: [] }
        } else {
          const prevW = seg.words[j - 1]
          const prevSize = prevW.size
          const sPrev = sheet.keys.length ? sheet.keys[sheet.keys.length - 1].goal.s : 1
          // 转 90° 要时间：这个词停得够 0.4 秒才转；停不到 0.34 秒的（会和下一个词合成一拍框）看两个词一共停多久
          // （参考片「in」只停 0.2 秒「Russia」就出来了，镜头是带着两个词一起转过去的）。一块的前四个词不转；
          // 合成一拍转身的，下一个词别再转；上一个词一闪而过（要和这个词合成一拍）的，这个词不转
          const room = Math.min(list[j + 1] ? list[j + 1].at : endAt, u.end) - u.at
          const fastU = u.end - u.at < 0.34 && j + 1 < list.length
          const room2 = (list[j + 2] ? list[j + 2].at : endAt) - u.at
          const pu = list[j - 1]
          const prevFast = j >= 2 && pu.end - pu.at < 0.34
          const canTurn = j >= 4 && !noTurnNext && !prevFast && (room >= 0.4 || (fastU && room2 >= 0.5))
          const wantTurn = canTurn && (sinceTurn >= 2 || (sinceTurn >= 1 && rnd(seed, u.k, 13) < 0.45))
          // 新词该多大：参考片里一路慢慢变大（16 个词从头到尾大了六七倍，旧字镜头拉远后显得越来越小），重点词大一截、虚词小一点。
          // 按「第 j 个词 ≈ 第一个词 × 1.1^j」这条线走（不按上一个词乘 —— 贴两行高的边、一路乘下去，十几个词就差出几十倍）
          const targetSize = 100 * Math.pow(1.1, j) * (u.emph >= 2 ? 1.3 : u.emph === 0 ? 0.72 : 1)
          // 候选方向：不转 / 逆时针转（参考片大多这样）/ 顺时针转；想转就给不转的加分，不想转就给转的加分（放不下时还能转着放）
          const orients = [[q, wantTurn ? (sinceTurn >= 3 ? 1.1 : 0.7) : 0]]
          if (canTurn) orients.push([(q + 1) % 4, wantTurn ? 0 : 1.2], [(q + 3) % 4, wantTurn ? 0.3 : 1.5])
          const cands = []
          let ci = 0
          for (const [qq, pen] of orients) {
            for (let kk = 1; kk <= Math.min(3, j); kk += 1) {
              const anchor = Array.from({ length: kk }, (_, i) => j - 1 - i)
              const ab = camBoxOf(unionOf(anchor.map((i) => boxes[i])), qq)
              const aw = ab.u1 - ab.u0
              const ah = ab.v1 - ab.v0
              // 字缝按这几个词里最小的那个算（参考片字挨得很紧；大字贴小字时缝也只有小字的一点点）
              const aMinH = Math.min(...anchor.map((i) => seg.words[i].h))
              const aCam = anchor.map((i) => camBoxOf(boxes[i], qq))
              for (const side of ['below', 'right', 'above']) {
                for (const frac of [1, 0.62]) {
                  for (const align of frac === 1 ? ['start'] : ['start', 'end']) {
                    ci += 1
                    let k = 0
                    let u0 = 0
                    let v0 = 0
                    if (side === 'right') {
                      k = (frac * ah) / m.h
                      u0 = ab.u1 + Math.min(m.h * k, aMinH) * 0.08
                      v0 = align === 'start' ? ab.v0 : ab.v1 - m.h * k
                    } else {
                      k = (frac * aw) / m.w
                      const gap = Math.min(m.h * k, aMinH) * 0.08
                      u0 = align === 'start' ? ab.u0 : ab.u1 - m.w * k
                      v0 = side === 'below' ? ab.v1 + gap : ab.v0 - gap - m.h * k
                    }
                    const size = 100 * k
                    const ratio = size / prevSize
                    if (!(ratio > 0.22 && ratio < 3.4)) continue
                    const cw = m.w * k
                    const ch = m.h * k
                    // 真的贴在字上：那条边上和这几个词挨着的长度要有新词那条边的三成五（几个词拼成的外框是 L 形时，角上可能是空的）
                    const slack = Math.min(ch, aMinH) * 0.12 + 1e-6
                    let contact = 0
                    for (const cb of aCam) {
                      if (side === 'right') {
                        if (Math.abs(cb.u1 - ab.u1) <= slack) contact += Math.max(0, Math.min(v0 + ch, cb.v1) - Math.max(v0, cb.v0))
                      } else if (side === 'below') {
                        if (Math.abs(cb.v1 - ab.v1) <= slack) contact += Math.max(0, Math.min(u0 + cw, cb.u1) - Math.max(u0, cb.u0))
                      } else if (Math.abs(cb.v0 - ab.v0) <= slack) contact += Math.max(0, Math.min(u0 + cw, cb.u1) - Math.max(u0, cb.u0))
                    }
                    if (contact < (side === 'right' ? ch : cw) * 0.35) continue
                    const box = worldBoxOfCam(u0, u0 + cw, v0, v0 + ch, qq)
                    const tol = Math.min(cw, ch) * 0.02
                    if (boxes.some((o) => box.x0 + tol < o.x1 && box.x1 - tol > o.x0 && box.y0 + tol < o.y1 && box.y1 - tol > o.y0)) continue
                    const bb = camBoxOf(unionOf([...boxes, box]), qq)
                    const asp = (bb.u1 - bb.u0) / Math.max(1e-6, bb.v1 - bb.v0)
                    // 大小：离该有的大小越远扣得越多；比上一个词大两倍多 / 小一半以上扣得很重（一拍里大小跳太猛）
                    let sc = pen + Math.abs(Math.log(size / targetSize)) * 0.6 + Math.max(0, Math.log(ratio) - Math.log(2.5)) * 2.5 + Math.max(0, Math.log(0.5) - Math.log(ratio)) * 2.5
                    sc += Math.abs(Math.log(asp / (portrait ? 1.05 : 1.5))) * 0.2
                    // 贴哪边（参考片 15 次：没转身的 9 次里 6 次贴下边、2 次上边、1 次右边；转身的 6 次里 5 次贴右边、1 次上边）
                    const turnedHere = qq !== q
                    if (turnedHere) sc += side === 'right' ? 0 : side === 'above' ? 0.3 : 0.45
                    else sc += side === 'below' ? 0 : side === 'right' ? 0.18 : 0.4
                    if (!turnedHere && side === lastSide && side !== 'below') sc += 0.25
                    // 同一边连着贴三次就成了一根长条（参考片「there / lived a」贴了两次下边，第三个词「certain」就贴到右边去了）
                    if (!turnedHere && side === lastSide && side === (prevSide === 'first' ? 'below' : prevSide)) sc += 0.45
                    if (frac < 1) sc += 0.3
                    // 别伸出去太长：贴右边的长词按高对齐会变得又大又长（「STRONG」贴在「AND」右边，宽成三倍半），块就散了；
                    // 参考片的长词都是贴上 / 下边按宽对齐的（字反而小），短词才贴右边（in / AGO / AND / EYES / GLOW）
                    const reach = side === 'right' ? cw / Math.max(1e-6, aw) : ch / Math.max(1e-6, ah)
                    sc += Math.max(0, Math.log(reach) - Math.log(2.4)) * 1.0
                    // 贴最近两三个词拼成的那一摞（参考片里多半是：「Russia」贴「there lived a / in」、「he was」贴「Russia long AGO」）
                    sc += kk === 2 ? -0.08 : kk === 3 ? 0 : 0.04
                    // 镜头一拍别推拉太猛：框住新词要的远近和上一拍差 2.2 倍以上就扣分（参考片一拍最多拉远 / 推近两倍左右，「certain」那一拍拉远了两倍；
                    // 一个很长的词贴在一个短词边上，镜头要一下子拉远三四倍，转身那几帧新词的字母就是一整屏大的糊块）
                    // （按真正排镜头时的算法估：框住新词、尽量连它贴着的那几个词一起框，最多因此缩到 0.6 倍）
                    const sW1 = Math.min(fitW / cw, fitH / ch)
                    const gw = Math.max(ab.u1, u0 + cw) - Math.min(ab.u0, u0)
                    const gh = Math.max(ab.v1, v0 + ch) - Math.min(ab.v0, v0)
                    const sCand = Math.min(sW1, Math.max(sW1 * 0.6, Math.min(grpW / gw, grpH / gh))) * 0.96
                    sc += Math.max(0, Math.abs(Math.log(sCand / sPrev)) - Math.log(2.2)) * 1.6
                    sc += rnd(seed, u.k * 31 + ci, 19) * 0.2
                    cands.push({ q: qq, side, size, cu: u0 + cw / 2, cv: v0 + ch / 2, box, anchor, sc })
                  }
                }
              }
            }
          }
          cands.sort((a, b) => a.sc - b.sc)
          pick = cands[0] || null
          if (!pick) {
            // 实在放不下（一般不会）：贴在整块下边（整块外面一定是空的），别比上一个词大 1.6 倍以上
            const bb = camBoxOf(unionOf(boxes), q)
            const k = Math.min((bb.u1 - bb.u0) / m.w, (prevSize * 1.6) / 100)
            const v0 = bb.v1 + m.h * k * 0.08
            const box = worldBoxOfCam(bb.u0, bb.u0 + m.w * k, v0, v0 + m.h * k, q)
            pick = { q, side: 'below', size: 100 * k, cu: bb.u0 + (m.w * k) / 2, cv: v0 + (m.h * k) / 2, box, anchor: [j - 1] }
          }
        }
        const turned = j > 0 && pick.q !== qPrev
        q = pick.q
        sinceTurn = turned ? 0 : sinceTurn + 1
        noTurnNext = turned && u.end - u.at < 0.34
        // 转身以后换了方向，「连着贴同一边」从头算
        prevSide = turned ? '' : lastSide
        lastSide = pick.side
        const [x, y] = toWorld(pick.cu, pick.cv, q)
        const ang = (q * Math.PI) / 2
        const color = blockColorOf(u, theme, n)
        const wd = wordOf(u, pick.size, x, y, ang, color, faceKey, bi, true)
        wd.mode = pick.side
        wd.turn = turned
        let enter = 'letters'
        if (j <= 1) enter = 'fade'
        else if (!turned && lastEnter !== 'flap' && color !== theme.fg && rnd(seed, u.k, 23) < 0.6) enter = 'flap'
        wd.enter = enter
        // 整词翻开时的合页 = 贴着的那条边
        wd.hinge = pick.side === 'right' ? 'left' : pick.side === 'above' ? 'bottom' : 'top'
        lastEnter = enter
        sheet.words.push(wd)
        seg.words.push(wd)
        boxes.push(pick.box)

        // 镜头：新词正着、占半屏多宽；尽量连它贴着的那几个词一起框（最多因此缩到 0.6 倍 —— 参考片「AND」贴在「BIG」边上时只占三成宽，
        // 镜头框的是 BIG + AND，推拉才顺）；瞄准点往那几个词让四成，整块在画面中间偏上
        const grp = unionOf([pick.box, ...pick.anchor.map((i) => boxes[i])])
        const gc = camBoxOf(grp, q)
        const sW = Math.min(fitW / wd.w, fitH / wd.h)
        const sG = Math.min(grpW / Math.max(1e-6, gc.u1 - gc.u0), grpH / Math.max(1e-6, gc.v1 - gc.v0))
        const s = Math.min(sW, Math.max(sW * 0.6, sG)) * 0.96
        const aU = lerp(pick.cu, (gc.u0 + gc.u1) / 2, j === 0 ? 0 : 0.4)
        const aV = lerp(pick.cv, (gc.v0 + gc.v1) / 2, j === 0 ? 0 : 0.4) + ((portrait ? 0.05 : 0.02) * H) / s
        const [ax, ay] = toWorld(aU, aV, q)
        const dir = dirTo(seg.words.slice(0, -1), x, y, ang)
        // 一块的头两个词差不多正对着（参考片「there / lived a」那一秒是平的），第三个词起纸面才倒过去
        const lean = leanTo(dir[0], dir[1], B.lean * (j === 0 ? 0.25 : j === 1 ? 0.45 : 1))
        let goal = keepInFrame(Object.assign({ cx: ax, cy: ay, s, r: ang }, lean), [wd], W, H, blockProj(sheet))
        if (isLastWord && mergePull) goal = wholeGoal(q, dirTo(seg.words, x, y, ang))
        /**
         * 这一拍走多久：镜头**一直在顺滑地漂**（片名就叫 Smooth 3D Camera）—— 新词出来前一点点就慢慢起步，
         * 缓入缓出一路走到下一个词出发；转 90° 那一拍在新词出来后一点点才转（参考片：字先冒出来，0.1 秒后整块开始转，0.4–0.55 秒转完）。
         */
        const LEAD = 0.12
        // 上一拍是转身：等它转完再出发（不然上一个词还没转正就被下一拍带走了）
        const prevKey = j > 0 ? sheet.keys[sheet.keys.length - 1] : null
        const turnDone = prevKey && prevKey.turn ? prevKey.at + prevKey.dur : -Infinity
        const nxt = list[j + 1]
        // 转身晚一点点出发（字先冒头），但这个词停得短就别晚：要赶在它说完（下一个词出来）前转正
        const stayEnd = Math.min(nxt ? nxt.at : endAt, u.end)
        const turnLag = clamp(stayEnd - u.at - 0.44, -0.02, 0.06)
        // 要拉远一大截（新词比镜头里的字大很多）的转身提前一点出发：字母冒出来时镜头已经在往后退，不会先糊一整屏
        const bigPull = prevKey && goal.s < prevKey.goal.s * 0.6
        const at = j === 0 ? segAt : Math.max(turned ? u.at + (bigPull ? -0.1 : turnLag) : Math.max(segAt, u.at - LEAD), turnDone)
        let dur
        if (nxt) dur = turned ? clamp(Math.min(nxt.at - 0.06, stayEnd - 0.02) - at, 0.4, 0.8) : clamp(nxt.at - 0.06 - at, 0.3, 1.1)
        else if (mergePull) dur = clamp(endAt - 0.3 - at, 0.42, 0.85)
        else dur = clamp((ownPull ? pullAt + 0.1 : endAt) - at, turned ? 0.42 : 0.3, turned ? 0.8 : 1.1)
        const key = { seg: bi, at, dur, ease: 'smooth', goal, word: wd.i, turn: turned }
        if (j > 0) {
          // 走的那一下纸面朝旧字那一侧再倒一截（转 90° 那一拍倒得最狠），落稳回到 lean
          const bump = leanTo(dir[0], dir[1], turned ? B.flip : B.sway)
          key.flip = { x: bump.pitch, y: bump.yaw }
        } else {
          if (bi === 0) {
            // 第一块第一个词：镜头几乎不动，字淡入时轻轻往里推一点（参考片「there」）
            key.from = Object.assign({}, goal, { s: goal.s * 0.93, r: goal.r - 0.03 })
          } else {
            // 后面每一块的开头：从斜着、远一点、纸面倒得很厉害的地方转进来（接上一块甩走的那一下）
            key.from = Object.assign({ cx: x, cy: y, s: s * 0.55, r: ang - Math.PI / 4 }, leanTo(dir[0], dir[1], 55))
          }
          key.at = segAt
          key.dur = Math.max(0.35, Math.min(1.1, (list[1] ? list[1].at - LEAD : u.at + 0.6) - segAt))
          key.enter = true
        }
        sheet.keys.push(key)

        // 折页：转身那一拍，新词和它贴着的那几个词留在前面，另一侧整截旧字（不跨线的）往纸后面折
        if (turned && j >= 3 && !isLastWord) {
          // 留在前面的：新词和它贴着的那几个词。折哪一侧：先挑贴着的那几个词「背后」那一侧（新词贴在 BIG 右边 → 折 BIG 左边那一截，
          // 参考片「AND」）；背后没字就挑旁边字最多的那一侧（「in」贴在「there lived a」右边 → 折上面的「certain MAN」）；
          // 一下子折掉七成以上的旧字就往后排（画面里只剩一两个词，空荡荡的）
          const members = new Set(pick.anchor)
          const keep = unionOf([pick.box, ...[...members].map((i) => boxes[i])])
          const anc = unionOf(pick.anchor.map((i) => boxes[i]))
          const ddx = (pick.box.x0 + pick.box.x1) / 2 - (anc.x0 + anc.x1) / 2
          const ddy = (pick.box.y0 + pick.box.y1) / 2 - (anc.y0 + anc.y1) / 2
          // 背后那条边：新词在锚的哪个方向，反过来
          const behind = Math.abs(ddx) >= Math.abs(ddy) ? ['x', ddx > 0 ? -1 : 1] : ['y', ddy > 0 ? -1 : 1]
          const oldArea = boxes.slice(0, j).reduce((a, b, i) => a + (members.has(i) ? 0 : areaOf(b)), 0)
          const eps = Math.min(wd.w, wd.h) * 0.01
          let best = null
          for (const [axis, val, sign] of [['x', keep.x0, -1], ['x', keep.x1, 1], ['y', keep.y0, -1], ['y', keep.y1, 1]]) {
            const got = []
            let bad = false
            for (let i = 0; i < j; i += 1) {
              if (members.has(i)) continue
              const b = boxes[i]
              const lo = axis === 'x' ? b.x0 : b.y0
              const hi = axis === 'x' ? b.x1 : b.y1
              const beyond = sign > 0 ? lo >= val - eps : hi <= val + eps
              const before = sign > 0 ? hi <= val + eps : lo >= val - eps
              if (beyond) got.push(i)
              else if (!before) {
                bad = true
                break
              }
            }
            if (bad || !got.length) continue
            const ar = got.reduce((a, i) => a + areaOf(boxes[i]), 0)
            const frac = ar / Math.max(1e-6, oldArea)
            const pref = (axis === behind[0] && sign === behind[1] ? 0 : 1) + (frac > 0.7 ? 1 : 0) - frac * 0.5
            if (!best || pref < best.pref) best = { axis, val, sign, got, ar, pref }
          }
          // 折过去的快慢跟着这一拍（合拍以后这一拍会变长，t0 / t1 等合完拍再按它算）
          if (best) seg.folds.push({ axis: best.axis, at: best.val, sign: best.sign, words: best.got.map((i) => seg.words[i].i), key, t0: 0, t1: 0, t2: null, t3: null, max: B.fold })
        }
      })
      seg.box = unionOf(boxes)
      mergeFastKeys(sheet, bi, W, H, portrait)
      // 折页什么时候展开：过 0.9 秒、或者下一次转身折别的那一刻；拉远看整块之前一定全展开
      const lastKey = sheet.keys.filter((k) => k.seg === bi && Number.isInteger(k.word)).slice(-1)[0]
      const flatBy = ownPull ? pullAt + 0.35 : lastKey ? lastKey.at + lastKey.dur : endAt
      for (const f of seg.folds) {
        f.t0 = f.key.at + f.key.dur * 0.05
        f.t1 = f.key.at + f.key.dur * 0.9
        delete f.key
      }
      seg.folds.sort((a, b) => a.t0 - b.t0)
      seg.folds.forEach((f, i) => {
        const nx = seg.folds[i + 1]
        let t2 = Math.min(nx ? nx.t0 : Infinity, f.t1 + 0.9, flatBy - 0.5)
        f.t2 = Math.max(f.t1, t2)
        f.t3 = f.t2 + 0.5
      })
      if (ownPull) {
        const lw = seg.words[seg.words.length - 1]
        sheet.keys.push({ seg: bi, at: pullAt, dur: Math.min(0.8, endAt - pullAt), ease: 'smooth', goal: wholeGoal(q, dirTo(seg.words, lw.x, lw.y, lw.ang)), pull: true })
      }
      // 进下一块之前转一下、推进去；最后一块结尾整块顺时针甩走（画面里的字往右转约 150°）、推近、往前倒
      // （参考片 8.03–8.45 秒：四分之一处转了 20°、一半多一点转了 90°、最后转到 180° 左右、推近三倍，越转越快 —— 约 x^1.6）
      if (spin) seg.exitSpin = isLast ? { at: endAt, dur: spinDur, roll: -Math.PI, push: 2.2, tilt: 34, pow: 1.6 } : { at: endAt, dur: spinDur, roll: -Math.PI / 3, push: 1.1, tilt: 24 }
    })
  }

  /**
   * 说得快的地方（一个词停不到 0.34 秒）镜头追不过来：这个词和下一个词一起框（两个词的外框），下一个词那一拍去掉 ——
   * 镜头一拍落在两个词上，比一拍一拍追着跑、哪个都没落稳强。下一个词转了 90° 的不并（转身要它自己那一拍）。
   */
  function mergeFastKeys(sheet, seg, W, H, portrait) {
    const keys = sheet.keys.filter((k) => k.seg === seg && Number.isInteger(k.word))
    const byI = new Map(sheet.words.map((w) => [w.i, w]))
    for (let i = 0; i < keys.length - 1; i += 1) {
      const k = keys[i]
      const n = keys[i + 1]
      if (k.enter || n.turn || n.merged) continue
      const w = byI.get(k.word)
      const v = byI.get(n.word)
      if (!w || !v || w.end - w.at >= 0.34) continue
      const b1 = worldBoxOf(w)
      const b2 = worldBoxOf(v)
      const b = { x0: Math.min(b1.x0, b2.x0), x1: Math.max(b1.x1, b2.x1), y0: Math.min(b1.y0, b2.y0), y1: Math.max(b1.y1, b2.y1) }
      // 外框换到相机方向下量宽高（都是 90° 的倍数）
      const odd = Math.round(k.goal.r / (Math.PI / 2)) % 2 !== 0
      const bw = odd ? b.y1 - b.y0 : b.x1 - b.x0
      const bh = odd ? b.x1 - b.x0 : b.y1 - b.y0
      // 按后一个词自己那一拍来框（镜头最后停在它身上，参考片「long AGO」那一拍 AGO 占半屏多；远近和排的时候估的一样，下一拍推拉才顺），
      // 再保证两个词都装得下、瞄准点往两个词中间让一点
      const sB = Math.min((W * (portrait ? 0.92 : 0.72)) / bw, (H * (portrait ? 0.58 : 0.82)) / bh) * 0.96
      const s = Math.min(n.goal.s, sB)
      const cx = lerp(n.goal.cx, (b.x0 + b.x1) / 2, 0.3)
      const cy = lerp(n.goal.cy, (b.y0 + b.y1) / 2, 0.3)
      k.goal = keepInFrame(Object.assign({}, k.goal, { pitch: n.goal.pitch, yaw: n.goal.yaw, cx, cy, s }), [w, v], W, H, blockProj(sheet))
      const nextNext = keys[i + 2]
      const until = (nextNext ? nextNext.at : v.end) - k.at
      k.dur = sheet.style === 'block' ? clamp(until, 0.3, 1.1) : clamp(until * 0.92, 0.24, 0.6)
      k.words = [w.i, v.i]
      n.merged = true
      i += 1
    }
    sheet.keys = sheet.keys.filter((k) => !k.merged)
  }
  /**
   * 镜头的目标状态里，这几个词要整个在画面里（四周留 3.5%）：太大就退远一点，挨着边就挪一点。
   * 往块中心让、两个词一起框、真字体比估的宽 —— 都可能把字顶出去，落到这里统一兜住。
   */
  function keepInFrame(goal, words, W, H, proj) {
    const inset = Math.min(W, H) * (proj ? 0.05 : 0.035)
    const g = Object.assign({}, goal)
    // proj 给了（旋转词块的三维投影）就按四个角投影；不给按平面
    const project = proj || ((st, x, y) => toScreen(st, x, y, W / 2, H / 2))
    for (let pass = 0; pass < 4; pass += 1) {
      let x0 = Infinity
      let x1 = -Infinity
      let y0 = Infinity
      let y1 = -Infinity
      for (const w of words) {
        const c = Math.cos(w.ang)
        const s = Math.sin(w.ang)
        for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const lx = (u * w.w) / 2
          const ly = (v * w.h) / 2
          const p = project(g, w.x + lx * c - ly * s, w.y + lx * s + ly * c)
          x0 = Math.min(x0, p[0])
          x1 = Math.max(x1, p[0])
          y0 = Math.min(y0, p[1])
          y1 = Math.max(y1, p[1])
        }
      }
      const k = Math.min(1, (W - inset * 2) / Math.max(1, x1 - x0), (H - inset * 2) / Math.max(1, y1 - y0))
      if (k < 0.999) {
        g.s *= k * 0.995
        continue
      }
      // 屏幕上要挪多少 → 世界坐标（镜头往同一个方向挪）
      const dx = x0 < inset ? x0 - inset : x1 > W - inset ? x1 - (W - inset) : 0
      const dy = y0 < inset ? y0 - inset : y1 > H - inset ? y1 - (H - inset) : 0
      if (!dx && !dy) break
      const c = Math.cos(g.r)
      const s = Math.sin(g.r)
      g.cx += (dx * c - dy * s) / g.s
      g.cy += (dx * s + dy * c) / g.s
    }
    return g
  }
  /** 旋转词块按镜头目标里的斜度（pitch / yaw）做三维投影（排镜头时兜框用） */
  function blockProj(sheet) {
    return (g, x, y) => project3D(sheet, g, x, y, 0, sheet.W / 2, sheet.H / 2)
  }
  function worldBoxOf(w) {
    const c = Math.abs(Math.cos(w.ang))
    const s = Math.abs(Math.sin(w.ang))
    const bw = w.w * c + w.h * s
    const bh = w.w * s + w.h * c
    return { x0: w.x - bw / 2, x1: w.x + bw / 2, y0: w.y - bh / 2, y1: w.y + bh / 2 }
  }

  // ── 鱼眼词流 ───────────────────────────────────────────────────

  function planFisheye(c) {
    const { sheet, units, W, H, seed, faceKey, theme } = c
    // 词团甩镜（#5）：同一套镜头，团里粗细 / 斜体混排、每个词歪一点、弹出来或横着拉开
    const cluster = sheet.style === 'cluster'
    const famOf = (u) => {
      if (!cluster || !String(faceKey).startsWith('geo')) return faceKey
      const r = rnd(seed, u.k, 17)
      if (u.emph >= 2) return r < 0.45 ? 'geoItalic' : 'geo'
      if (u.emph === 0) return r < 0.7 ? 'geoLight' : 'geoItalic'
      return r < 0.4 ? 'geoLight' : r < 0.75 ? 'geo' : 'geoItalic'
    }
    const phrases = []
    for (const u of units) {
      const p = phrases[phrases.length - 1]
      if (p && p.id === u.phrase) p.list.push(u)
      else phrases.push({ id: u.phrase, list: [u] })
    }
    // last：词团甩镜按 blockColorOf 上强调色，要知道上一个上色的词是第几个（不给的话一个都上不了色）
    const n = { a: 0, seed, last: -9 }
    const short = Math.min(W, H)
    let ox = 0
    const typical = 1.15
    phrases.forEach((p, pi) => {
      const segAt = pi === 0 ? 0 : Math.max(0, p.list[0].at - 0.25)
      const segEnd = pi + 1 < phrases.length ? Math.max(segAt + 0.3, phrases[pi + 1].list[0].at - 0.25) : sheet.total
      const seg = { kind: 'phrase', index: pi, at: segAt, end: segEnd, words: [] }
      sheet.segs.push(seg)
      // 排行：重点词自己一行、大；两个短词并一行；虚词小一号
      const lines = []
      for (const u of p.list) {
        const text = shownText(u.text, famOf(u), u.emph, cluster)
        const shortWord = hasCjk(text) ? [...text].length <= 3 : text.length <= 7
        const line = lines[lines.length - 1]
        if (line && u.emph < 2 && line.items.length < 2 && line.open && shortWord) line.items.push(u)
        else lines.push({ items: [u], open: u.emph < 2 && shortWord })
      }
      // 词团里大小差得更多（参考片「this」「you」「that」大得压过整团，「will」「how」很小）
      const sizeOf = (u) => (u.emph >= 2 ? (cluster ? 172 : 150) : u.emph === 0 ? (cluster ? 66 : 74) : 104) * (cluster ? 0.82 + rnd(seed, u.k, 3) * 0.36 : 0.92 + rnd(seed, u.k, 3) * 0.16)
      let y = 0
      let maxW = 0
      const placed = []
      lines.forEach((line, li) => {
        const sizes = line.items.map(sizeOf)
        const lineSize = Math.max(...sizes)
        const ms = line.items.map((u, k) => {
          const m = measureWord(shownText(u.text, famOf(u), u.emph, cluster), famOf(u))
          const w = (m.w * sizes[k]) / 100
          const h = (m.h * sizes[k]) / 100
          // 词团里每个词歪 ±8°（长词歪得少：斜过去多出来的高度不超过字高的 35%，参考片「challenging」只歪两三度）；鱼眼词流只歪一点点
          const lim = cluster ? Math.min(0.14, Math.asin(Math.min(1, (0.35 * h) / w))) : 0.025
          const ang = clamp((rnd(seed, u.k, 9) - 0.5) * (cluster ? 0.28 : 0.05), -lim, lim)
          // 鱼眼长词在镜头转动时两端还会扫过邻行。保留词团原本的倾角，
          // 鱼眼另留镜头最大滚角和上一行横向错位的余量。
          const tilt = Math.abs(ang) + (cluster ? 0 : 0.035)
          const bw = w * Math.cos(tilt) + h * Math.sin(tilt)
          const bh = w * Math.sin(tilt) + h * Math.cos(tilt) + (cluster ? 0 : w * 0.018)
          return { w: bw, h: bh, ang }
        })
        const gap = lineSize * 0.22
        const lw = ms.reduce((a, m) => a + m.w, 0) + gap * (ms.length - 1)
        const lh = Math.max(...ms.map((m) => m.h))
        // 左右交错的阶梯：奇数行往右挪、偶数行往左，带一点随机
        const shift = (li % 2 ? 0.22 : -0.14) * lw + (rnd(seed, pi * 31 + li, 7) - 0.5) * lineSize * 0.6
        let x = -lw / 2 + shift
        y += li === 0 ? lh / 2 : lh / 2 + lineSize * 0.12
        line.items.forEach((u, k) => {
          placed.push({ u, size: sizes[k], x: x + ms[k].w / 2, y, w: ms[k].w, ang: ms[k].ang })
          x += ms[k].w + gap
        })
        maxW = Math.max(maxW, lw + Math.abs(shift) * 2)
        y += lh / 2
      })
      const oy = (pi % 2 ? 1 : -1) * short * 0.12 - y / 2
      const px = ox + maxW / 2
      for (const q of placed) {
        const ang = q.ang
        const fk = famOf(q.u)
        const wd = wordOf(q.u, q.size, px + q.x, oy + q.y, ang, cluster ? blockColorOf(q.u, theme, n) : colorOf(q.u, theme, n, 'fisheye'), fk, pi, cluster)
        if (cluster) {
          wd.face = fk
          // 入场：缩放弹出来（「this」「like」）/ 先是一条横线再上下拉开（「challenging」）
          wd.enter = rnd(seed, q.u.k, 19) < 0.3 ? 'stretch' : 'pop'
        }
        sheet.words.push(wd)
        seg.words.push(wd)
      }
      seg.box = { x0: px - maxW / 2, x1: px + maxW / 2, y0: oy, y1: oy + y }
      ox += maxW + (W / typical) * 1.3
      // 镜头：一个词一拍，甩过去停住；一句的头一拍从上一句甩过来（走得久一点）
      seg.words.forEach((wd, j) => {
        const s = clamp(Math.min((W * 0.62) / wd.w, (H * (c.portrait ? 0.2 : 0.3)) / wd.h), 0.45, 3.2)
        const goal = keepInFrame({ cx: wd.x, cy: wd.y, s, r: (rnd(seed, wd.i, 13) - 0.5) * 0.07 }, [wd], W, H)
        sheet.keys.push({ seg: pi, at: Math.max(0, wd.at - (j === 0 ? 0.3 : 0.06)), dur: j === 0 && pi > 0 ? 0.5 : 0.3, ease: j === 0 ? 'quint' : 'snap', goal, word: wd.i, whip: j === 0 && pi > 0 })
      })
    })
  }

  // ── 文字隧道 ───────────────────────────────────────────────────

  const TUNNEL_F = 900
  const TUNNEL_DZ = 950

  function planTunnel(c) {
    const { sheet, units, W, H, seed, faceKey, theme } = c
    const n = { a: 0, seed }
    const short = Math.min(W, H)
    const R = short * 0.2
    let seg = null
    units.forEach((u, k) => {
      if (!seg || k % 5 === 0) {
        if (seg) seg.end = Math.max(seg.at + 0.3, u.at - 0.1)
        seg = { kind: 'run', index: sheet.segs.length, at: k === 0 ? 0 : Math.max(0, u.at - 0.1), end: sheet.total, words: [] }
        sheet.segs.push(seg)
      }
      const text = shownText(u.text, faceKey, u.emph)
      const m = measureWord(text, faceKey)
      let size = u.emph >= 2 ? 190 : u.emph === 0 ? 95 : 140
      size = Math.min(size, ((W * 0.78) / m.w) * 100, ((H * 0.3) / m.h) * 100)
      const phi = k * 2.2 + rnd(seed, k, 4) * 0.6
      const rad = R * (0.55 + rnd(seed, k, 5) * 0.6)
      const wd = wordOf(u, size, Math.cos(phi) * rad, Math.sin(phi) * rad * 0.75, (rnd(seed, k, 6) - 0.5) * 0.35, colorOf(u, theme, n, 'tunnel'), faceKey, seg.index)
      wd.z = (k + 1) * TUNNEL_DZ
      sheet.words.push(wd)
      seg.words.push(wd)
      // 镜头：飞到这个词正前方一个焦距的地方（这时它是原大），往它那边偏一点、转一点；下一个词出来之前飞到
      const at = Math.max(0, u.at - 0.12)
      const next = units[k + 1]
      const until = (next ? next.at - 0.04 : sheet.total) - at
      // 短词也要有自己的焦点，否则下一拍会跨过它，投影在读完之前冲出画框。
      // 按相邻镜头的真实出发时差收短推进，留出落稳时间，长停顿沿用原速度。
      const available = next ? next.at - 0.12 - at : Infinity
      const dur = Math.min(clamp(until * 0.92, 0.22, 0.62), Math.max(0.06, available * 0.88))
      sheet.keys.push({ seg: -1, at, dur, ease: 'out', goal: { cx: wd.x * 0.8, cy: wd.y * 0.8, s: 1, r: wd.ang * 0.7, z: wd.z - TUNNEL_F }, word: wd.i })
    })
    // 开头：从远一点的地方飞进来
    if (sheet.keys.length) sheet.keys[0].from = { cx: 0, cy: 0, s: 1, r: 0, z: sheet.keys[0].goal.z - TUNNEL_DZ * 1.5 }
  }

  // ── 一词一屏 ───────────────────────────────────────────────────

  function planFlash(c) {
    const { sheet, units, W, H, seed, faceKey, theme } = c
    const n = { a: 0, seed }
    let seg = null
    units.forEach((u, k) => {
      if (!seg || k % 4 === 0) {
        if (seg) seg.end = u.at
        seg = { kind: 'run', index: sheet.segs.length, at: k === 0 ? 0 : u.at, end: sheet.total, words: [] }
        sheet.segs.push(seg)
      }
      const text = shownText(u.text, faceKey, u.emph)
      // 长了折两行（中文按字数对半、西文按空格）
      const lines = splitLines(text)
      const ms = lines.map((l) => measureWord(l, faceKey))
      const w100 = Math.max(...ms.map((m) => m.w))
      const h100 = ms.reduce((a, m) => a + m.h, 0) + (lines.length - 1) * 14
      const maxW = W * (c.portrait ? 0.86 : 0.72)
      const maxH = H * (c.portrait ? 0.36 : 0.56)
      let size = Math.min((maxW / w100) * 100, (maxH / h100) * 100)
      if (u.emph === 0) size *= 0.62
      if (u.emph >= 2) size = Math.min(size * 1.08, (maxW / w100) * 100 * 1.04)
      const variant = (seed + k) % 4
      const ang = variant === 3 ? -0.06 : u.emph >= 2 ? (rnd(seed, k, 2) - 0.5) * 0.06 : 0
      // 斜着放的外框更大：缩到斜过来也装得下（左右留 4%、上下留 6%），入场那一下放大 12% 也不出画
      {
        const bw = (w100 * size) / 100
        const bh = (h100 * size) / 100
        const ow = bw * Math.abs(Math.cos(ang)) + bh * Math.abs(Math.sin(ang))
        const oh = bw * Math.abs(Math.sin(ang)) + bh * Math.abs(Math.cos(ang))
        const kk = Math.min(1, (W * 0.92) / (ow * 1.04), (H * 0.88) / (oh * 1.04))
        size *= kk
      }
      const bw = (w100 * size) / 100
      const bh = (h100 * size) / 100
      const ow = bw * Math.abs(Math.cos(ang)) + bh * Math.abs(Math.sin(ang))
      const oh = bw * Math.abs(Math.sin(ang)) + bh * Math.abs(Math.cos(ang))
      // 偏左 / 偏右摆：偏多少看还剩多少地方
      const roomX = Math.max(0, (W * 0.92 - ow * 1.04) / 2)
      const roomY = Math.max(0, (H * 0.88 - oh * 1.04) / 2)
      const x = variant === 1 ? -Math.min(W * 0.06, roomX) : variant === 2 ? Math.min(W * 0.06, roomX) : 0
      const y = variant === 1 ? Math.min(H * 0.06, roomY) : variant === 2 ? -Math.min(H * 0.06, roomY) : 0
      const wd = wordOf(u, size, x, y, ang, u.emph >= 2 ? theme.bg || '#111111' : colorOf(u, theme, n, 'flash'), faceKey, seg.index)
      wd.lines = lines
      wd.invert = u.emph >= 2 ? theme.accents[n.a++ % theme.accents.length] : ''
      if (wd.invert) wd.color = lumOf(wd.invert) > 0.55 ? '#111111' : '#ffffff'
      wd.w = (w100 * size) / 100
      wd.h = (h100 * size) / 100
      sheet.words.push(wd)
      seg.words.push(wd)
    })
  }
  function splitLines(text) {
    const s = String(text || '')
    if (hasCjk(s)) {
      const chars = [...s]
      if (chars.length <= 5) return [s]
      const mid = Math.ceil(chars.length / 2)
      return [chars.slice(0, mid).join(''), chars.slice(mid).join('')]
    }
    const parts = s.split(/\s+/).filter(Boolean)
    if (parts.length < 2 || s.length <= 10) return [s]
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

  // ── 升起长阶（Kinetic Typography #3）─────────────────────────────

  /**
   * 字一行一行铺在一张往远处倒的地面上（镜头低头看着地面），新的一行出在远处（画面上方），
   * 镜头沿着地面往前推，旧的行从画面下方靠近镜头、变大、虚掉（景深）。
   * 一行一个词（重点词 / 长词）或两个短词左右分开摆；短词放大、长词缩小，每行差不多一样宽；新词从镜头这边落到地面上。
   */
  function planRise(c) {
    const { sheet, units, W, H, seed, faceKey, theme, portrait } = c
    const R = STYLES.rise
    const n = { a: 0, seed, last: -9 }
    const COL = 1000
    const rows = []
    for (const u of units) {
      const text = shownText(u.text, faceKey, u.emph, true)
      const m = measureWord(text, faceKey)
      const row = rows[rows.length - 1]
      // 两个短词并一行（「like … this」「will … help」「to … do」）：都不是重点、同一句、125px 字号下不到半栏宽
      // （m.w 是 100px 字号下的宽）
      const short = m.w * 1.25 <= COL * 0.46
      if (row && row.items.length === 1 && row.open && short && u.emph < 2 && row.items[0].u.phrase === u.phrase) {
        row.items.push({ u, m })
        row.open = false
      } else rows.push({ items: [{ u, m }], open: short && u.emph < 2 })
    }
    let y = 0
    let prevH = 0
    const seg = { kind: 'run', index: 0, at: 0, end: sheet.total, words: [] }
    sheet.segs.push(seg)
    rows.forEach((row, ri) => {
      let sizes
      if (row.items.length === 1) {
        const { u, m } = row.items[0]
        // 一行一个词：重点词撑满一栏、普通词七成多、虚词一半；短词高度封顶（「but」「you」不会大成一整屏）
        const f = u.emph >= 2 ? 0.96 : u.emph === 0 ? 0.5 : 0.74
        sizes = [clamp(((COL * f) / m.w) * 100, 60, 330)]
      } else {
        const [a, b] = row.items
        const k = ((COL * 0.92) / (a.m.w + b.m.w + 30)) * 100
        sizes = [clamp(k, 60, 220), clamp(k * (0.85 + rnd(seed, b.u.k, 3) * 0.3), 60, 220)]
      }
      const hs = row.items.map((it, k) => (it.m.h * sizes[k]) / 100)
      const rowH = Math.max(...hs)
      y -= ri === 0 ? 0 : prevH / 2 + Math.min(prevH, rowH) * 0.14 + rowH / 2
      prevH = rowH
      const shift = (rnd(seed, ri, 7) - 0.5) * COL * 0.14
      row.items.forEach((it, k) => {
        const w = (it.m.w * sizes[k]) / 100
        let x = shift
        if (row.items.length === 2) x = k === 0 ? shift - COL * 0.46 + w / 2 : shift + COL * 0.46 - w / 2
        const wd = wordOf(it.u, sizes[k], x, y, 0, blockColorOf(it.u, theme, n), faceKey, 0, true)
        wd.enter = 'drop'
        wd.row = ri
        sheet.words.push(wd)
        seg.words.push(wd)
      })
    })
    // 镜头：低头看着地面（pitch < 0 = 画面上方是远处），对着最新那一行、整栏占画面七成宽（参考片新词很大）；行和行之间顺滑地往前推
    const s = (W * (portrait ? 0.9 : 0.7)) / COL
    const words = seg.words
    words.forEach((wd, j) => {
      const nxt = words[j + 1]
      const sameRow = nxt && nxt.row === wd.row
      const rowWords = words.filter((o) => o.row === wd.row && o.i <= wd.i)
      const cx = rowWords.reduce((a, o) => a + o.x, 0) / rowWords.length
      // 新的一行停在画面中间偏上：瞄准点往镜头这边（世界里往下）让一点
      const goal = { cx: lerp(cx, 0, 0.35), cy: wd.y + (H * 0.07) / s, s: s * (0.97 + rnd(seed, wd.i, 11) * 0.06), r: (rnd(seed, wd.i, 12) - 0.5) * 0.03, pitch: -R.pitch, yaw: (rnd(seed, wd.i, 13) - 0.5) * 7 }
      const at = Math.max(0, wd.at - 0.1)
      const until = (nxt ? nxt.at - 0.1 : Math.min(sheet.total, wd.at + 1.2)) - at
      sheet.keys.push({ seg: 0, at, dur: clamp(until, 0.3, sameRow ? 0.6 : 1.2), ease: 'smooth', goal, word: wd.i })
    })
    if (sheet.keys.length) {
      const k0 = sheet.keys[0]
      // 开头：从更远的地方慢慢推过来（参考片第一个词在远处小小地出来）
      k0.from = Object.assign({}, k0.goal, { s: k0.goal.s * 0.55, cy: k0.goal.cy - 380 })
      k0.at = 0
      k0.dur = Math.max(0.5, Math.min(1.4, (words[1] ? words[1].at : 1) - 0.1))
    }
  }

  // ── 拼字海报（Kinetic Typography #4）─────────────────────────────

  /**
   * 词拼成左对齐、两端齐的海报字块：一行一个大词，大词右边可以挂两个上下叠的小词（「like」+「this / can be」）；
   * 每行一样宽，行高跟着词长短变（短词一行就特别大）。镜头每个词都甩过去推近（横向重运动模糊），说完一句拉远露出整块。
   */
  function planLockup(c) {
    const { sheet, units, W, H, seed, faceKey, theme, portrait } = c
    const n = { a: 0, seed, last: -9 }
    const COL = 1000
    const GAP = 0.05
    const lines = []
    for (const u of units) {
      const text = shownText(u.text, faceKey, u.emph, true)
      const m = measureWord(text, faceKey)
      const line = lines[lines.length - 1]
      const short = hasCjk(text) ? [...text].length <= 3 : text.length <= 6
      // 挂在大词右边的小词：同一句、不是重点、够短；一行最多挂两个（上下叠）
      if (line && line.side.length < 2 && short && u.emph < 2 && line.main.u.phrase === u.phrase && !line.closed) line.side.push({ u, m })
      else {
        if (line) line.closed = true
        lines.push({ main: { u, m }, side: [], closed: false })
      }
    }
    let y = 0
    const seg = { kind: 'run', index: 0, at: 0, end: sheet.total, words: [] }
    sheet.segs.push(seg)
    lines.forEach((line, li) => {
      const mm = line.main.m
      const sideW = line.side.length ? Math.max(...line.side.map((sd) => sd.m.w)) : 0
      // 后面的行一行比一行宽（参考片：开头的「animating text」最后看是小小一行，「how to do that」最大）
      const col = COL * Math.min(2.2, 1 + 0.14 * li)
      // 小词字号 = 大词的 0.42（两个叠起来差不多一个大词高）；整行宽 = col（大词 + 缝 + 小词）；大词高不超过半栏
      const K = line.side.length ? 0.42 : 0
      let size = (col * (1 - (line.side.length ? GAP * 0.6 : 0))) / (mm.w / 100 + (K * sideW) / 100)
      size = Math.min(size, (col * 0.5) / (mm.h / 100))
      const mainW = (mm.w * size) / 100
      const mainH = (mm.h * size) / 100
      y += li === 0 ? mainH / 2 : mainH / 2 + mainH * 0.06
      const wd = wordOf(line.main.u, size, mainW / 2, y, 0, blockColorOf(line.main.u, theme, n), faceKey, 0, true)
      wd.enter = 'letters'
      wd.col = col
      sheet.words.push(wd)
      seg.words.push(wd)
      line.side.forEach((sd, k) => {
        const ss = size * K
        const sw = (sd.m.w * ss) / 100
        const sh = (sd.m.h * ss) / 100
        const sx = mainW + col * GAP * 0.6 + sw / 2
        const sy = line.side.length === 1 ? y - mainH / 2 + sh / 2 + mainH * 0.08 : k === 0 ? y - mainH / 2 + sh / 2 + mainH * 0.04 : y + mainH / 2 - sh / 2 - mainH * 0.04
        const sdw = wordOf(sd.u, ss, sx, sy, 0, blockColorOf(sd.u, theme, n), faceKey, 0, true)
        sdw.enter = 'letters'
        sheet.words.push(sdw)
        seg.words.push(sdw)
      })
      y += mainH / 2
    })
    sheet.words.sort((a, b) => a.at - b.at)
    seg.words.sort((a, b) => a.at - b.at)
    const all = seg.words
    const blockH = y
    // 镜头：每个词一拍，甩过去推近（新词占画面半屏多宽）；一句说完（下一句前有 0.5 秒以上空）拉远看已经拼好的那几行
    all.forEach((wd, j) => {
      const nxt = all[j + 1]
      const s = Math.min((W * (portrait ? 0.66 : 0.52)) / wd.w, (H * (portrait ? 0.24 : 0.4)) / wd.h)
      const goal = keepInFrame({ cx: wd.x, cy: wd.y, s, r: 0 }, [wd], W, H)
      const prev = sheet.keys[sheet.keys.length - 1]
      const far = prev ? Math.hypot(prev.goal.cx - goal.cx, prev.goal.cy - goal.cy) * Math.min(prev.goal.s, goal.s) > W * 0.35 : false
      sheet.keys.push({ seg: 0, at: Math.max(0, wd.at - 0.08), dur: 0.34, ease: 'snap', goal, word: wd.i, whip: far })
      const gapNext = nxt ? nxt.at - wd.at : sheet.total - wd.at
      const phraseEnd = !nxt || nxt.phrase !== wd.phrase
      if (phraseEnd && gapNext >= 0.9 && j >= 2) {
        const shown = all.slice(0, j + 1)
        const bb = shown.reduce((a, o) => ({ x0: Math.min(a.x0, o.x - o.w / 2), x1: Math.max(a.x1, o.x + o.w / 2), y0: Math.min(a.y0, o.y - o.h / 2), y1: Math.max(a.y1, o.y + o.h / 2) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity })
        const s2 = Math.min((W * 0.84) / (bb.x1 - bb.x0), (H * 0.8) / (bb.y1 - bb.y0))
        const g2 = keepInFrame({ cx: (bb.x0 + bb.x1) / 2, cy: (bb.y0 + bb.y1) / 2, s: s2, r: 0 }, shown, W, H)
        sheet.keys.push({ seg: 0, at: wd.at + Math.min(0.5, gapNext * 0.45), dur: Math.min(0.6, gapNext * 0.45), ease: 'snap', goal: g2, pull: true, whip: true })
      }
    })
    seg.box = { x0: 0, x1: Math.max(...all.map((o) => o.x + o.w / 2), COL), y0: 0, y1: blockH }
  }

  // ── 词团甩镜（Kinetic Typography #5）─────────────────────────────
  // 方格纸 + 鱼眼，和鱼眼词流同一套镜头（见 planFisheye 的 cluster 分支）：一句话一团，团里粗细 / 斜体混排、每个词歪一点，
  // 词缩放弹出来或者横着拉开；镜头一个词一个词地甩，一句说完甩到下一团。

  // ── 倾斜散字（Kinetic Typography #6）─────────────────────────────

  /**
   * 词随手撒在纸上：每个词歪着（±22°）、大小悬殊，挨着前面几个词找空地放（允许压一点边），越攒越多；
   * 镜头跟着新词慢慢移、推，新词从很小弹大出来。
   */
  function planScatter(c) {
    const { sheet, units, W, H, seed, faceKey, theme, portrait } = c
    const n = { a: 0, seed, last: -9 }
    const seg = { kind: 'run', index: 0, at: 0, end: sheet.total, words: [] }
    sheet.segs.push(seg)
    /** 歪着放的词的外框（轴对齐，缩一点算「可以压一点边」） */
    const boxOf = (x, y, w, h, a, shrink) => {
      const cw = Math.abs(Math.cos(a))
      const sw = Math.abs(Math.sin(a))
      const bw = (w * cw + h * sw) * shrink
      const bh = (w * sw + h * cw) * shrink
      return { x0: x - bw / 2, x1: x + bw / 2, y0: y - bh / 2, y1: y + bh / 2 }
    }
    const hits = (b, list) => list.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0)
    const boxes = []
    units.forEach((u, j) => {
      const text = shownText(u.text, faceKey, u.emph, true)
      const m = measureWord(text, faceKey)
      // 大小悬殊（参考片「to」「you」「that」大得压过一片，「how」「will」很小）
      const size = (u.emph >= 2 ? 190 : u.emph === 0 ? 66 : 108) * (0.72 + rnd(seed, u.k, 3) * 0.56)
      const ang = (rnd(seed, u.k, 4) - 0.5) * (u.emph >= 2 ? 0.5 : 0.75)
      const w = (m.w * size) / 100
      const h = (m.h * size) / 100
      let x = 0
      let y = 0
      if (j > 0) {
        // 挨着最近的三个词找空地：绕着它们的中心一圈圈试，先试右下、右上（参考片一路往右上 / 下面铺开）
        const near = seg.words.slice(-3)
        const cx = near.reduce((a, o) => a + o.x, 0) / near.length
        const cy = near.reduce((a, o) => a + o.y, 0) / near.length
        const ref = near[near.length - 1]
        let best = null
        for (let ring = 1; ring <= 4 && !best; ring += 1) {
          for (let k = 0; k < 16; k += 1) {
            const th = ((k * 2 + (ring % 2)) / 32) * TAU + rnd(seed, u.k * 7 + ring, 5) * 0.4
            const dist = (Math.max(ref.w, ref.h) * 0.4 + Math.max(w, h) * 0.4) * (0.75 + ring * 0.3)
            const px = lerp(ref.x, cx, 0.3) + Math.cos(th) * dist
            const py = lerp(ref.y, cy, 0.3) + Math.sin(th) * dist * 0.8
            const b = boxOf(px, py, w, h, ang, 0.82)
            if (hits(b, boxes)) continue
            // 离最近几个词越近越好；太往上 / 往左扣一点（版面慢慢往右下长）
            const sc = Math.hypot(px - ref.x, py - ref.y) / Math.max(w, h) + (px < cx - w ? 0.4 : 0) + (rnd(seed, u.k * 13 + k, 6) * 0.35)
            if (!best || sc < best.sc) best = { x: px, y: py, sc }
          }
        }
        if (!best) {
          const all = boxes.reduce((a, o) => ({ x0: Math.min(a.x0, o.x0), x1: Math.max(a.x1, o.x1), y0: Math.min(a.y0, o.y0), y1: Math.max(a.y1, o.y1) }))
          best = { x: all.x1 + w / 2, y: (all.y0 + all.y1) / 2 }
        }
        x = best.x
        y = best.y
      }
      const wd = wordOf(u, size, x, y, ang, blockColorOf(u, theme, n), faceKey, 0, true)
      wd.enter = 'pop'
      sheet.words.push(wd)
      seg.words.push(wd)
      boxes.push(boxOf(x, y, w, h, ang, 0.82))
      // 镜头：新词占画面三成多宽，往最近四个词的中心让四成（参考片一屏总有六七个词挤在一起）；一直顺滑地跟着走
      const near2 = seg.words.slice(-4)
      const mx = near2.reduce((a, o) => a + o.x, 0) / near2.length
      const my = near2.reduce((a, o) => a + o.y, 0) / near2.length
      const bw = w * Math.abs(Math.cos(ang)) + h * Math.abs(Math.sin(ang))
      const bh = w * Math.abs(Math.sin(ang)) + h * Math.abs(Math.cos(ang))
      const s = Math.min((W * (portrait ? 0.56 : 0.34)) / bw, (H * (portrait ? 0.24 : 0.36)) / bh)
      const goal = keepInFrame({ cx: lerp(x, mx, 0.4), cy: lerp(y, my, 0.4), s, r: (rnd(seed, u.k, 8) - 0.5) * 0.05 }, [wd], W, H)
      const nxt = units[j + 1]
      const at = Math.max(0, u.at - 0.12)
      // 说完这个词之前镜头就到（一句的最后一个词后面有停顿也不拖成一秒多 —— 那样它说完了镜头才走到一半，字还压在画边上）
      const arrive = Math.min(nxt ? nxt.at - 0.1 : u.at + 0.9, u.end + 0.05)
      sheet.keys.push({ seg: 0, at, dur: clamp(arrive - at, 0.3, 1.1), ease: 'smooth', goal, word: wd.i })
    })
  }

  // ── 镜头 ───────────────────────────────────────────────────────

  /** 每一拍的起点状态（叠着的拍子按上一拍走到那一刻算），排一次存下来 */
  function finishKeys(sheet) {
    const keys = sheet.keys
    keys.sort((a, b) => a.at - b.at)
    let prev = null
    for (const k of keys) {
      if (!k.from) k.from = prev ? stateOf(prev, k.at) : Object.assign({}, k.goal)
      // 旋转词块：这一拍要拉远一截（新词比镜头里的字大一圈）就先拉远、再慢慢摇过去 —— 不然新词的字母一冒出来就是一整屏大
      if (sheet.style === 'block' && k.goal.s < k.from.s * 0.75) k.zoomEase = 'out'
      prev = k
    }
  }
  function lerpState(a, b, e) {
    const out = {
      cx: lerp(a.cx, b.cx, e),
      cy: lerp(a.cy, b.cy, e),
      s: Math.exp(lerp(Math.log(Math.max(1e-6, a.s)), Math.log(Math.max(1e-6, b.s)), e)),
      r: a.r + angDiff(a.r, b.r) * e
    }
    if (a.z !== undefined || b.z !== undefined) out.z = lerp(a.z === undefined ? b.z : a.z, b.z === undefined ? a.z : b.z, e)
    // 旋转词块：纸面斜度跟着拍子走
    if (a.pitch !== undefined || b.pitch !== undefined) {
      out.pitch = lerp(a.pitch || 0, b.pitch === undefined ? a.pitch || 0 : b.pitch, e)
      out.yaw = lerp(a.yaw || 0, b.yaw === undefined ? a.yaw || 0 : b.yaw, e)
    }
    return out
  }
  function stateOf(k, t) {
    const x = (t - k.at) / Math.max(0.01, k.dur)
    const st = lerpState(k.from, k.goal, (EASES[k.ease] || easeSnap)(x))
    if (k.zoomEase) {
      const ez = (EASES[k.zoomEase] || easeOutCubic)(x)
      st.s = Math.exp(lerp(Math.log(Math.max(1e-6, k.from.s)), Math.log(Math.max(1e-6, k.goal.s)), ez))
    }
    return st
  }

  /**
   * 镜头在 t 秒的状态 { cx, cy, s, r, z?, seg }：最后一拍按它走；旋转词块的块和块之间是硬接（各块各自一个世界）。
   * 落稳以后还在极慢地推（每秒 1.2%），画面不死。
   */
  function cameraAt(sheet, t) {
    const segIdx = segAt(sheet, t)
    const pool = sheet.style === 'block' ? sheet.keys.filter((k) => k.seg === segIdx) : sheet.keys
    let k = null
    for (const key of pool) if (key.at <= t + 1e-9) k = key
    if (!k) k = pool[0]
    if (!k) return Object.assign({}, STILL, { seg: segIdx })
    const st = t < k.at ? Object.assign({}, k.from) : stateOf(k, t)
    // 极慢的推（拍和拍之间）
    const since = Math.max(0, t - (k.at + k.dur))
    if (sheet.style !== 'tunnel') st.s *= 1 + 0.012 * Math.min(4, since)
    // 旋转词块：进下一块之前转一下推进去
    const seg = sheet.segs[segIdx]
    const spinE = (sp) => {
      const x = clamp01((t - sp.at) / sp.dur)
      return sp.pow ? Math.pow(x, sp.pow) : easeInCubic(x)
    }
    if (seg && seg.exitSpin && t > seg.exitSpin.at) {
      const e = spinE(seg.exitSpin)
      st.r += (seg.exitSpin.roll || Math.PI / 4) * e
      st.s *= 1 + (seg.exitSpin.push || 0.9) * e
    }
    st.seg = segIdx
    // 旋转词块：纸面在三维里的斜度（一直斜着慢慢晃 + 转身那一拍翻一下）
    if (sheet.style === 'block') {
      // 拍子里带的斜度（朝旧字那一侧倒）+ 一点慢慢的晃（画面不死）
      st.pitch = (st.pitch || 0) + 4 * Math.sin(t * 0.7 + 1.1)
      st.yaw = (st.yaw || 0) + 4 * Math.cos(t * 0.53)
      for (const key of pool) {
        if (!key.flip || t < key.at || t > key.at + key.dur) continue
        const e = clamp01((t - key.at) / key.dur)
        // 先快后慢地翻过去再翻回来：峰值落在前三成（镜头一出发纸面就侧过去，落稳时已经平回来）
        // 和镜头的缓入缓出同步：走到一半倒得最狠，起步 / 落稳时回到 lean
        const bump = Math.sin(Math.PI * e)
        st.pitch += key.flip.x * bump
        st.yaw += key.flip.y * bump
      }
      if (seg && seg.exitSpin && t > seg.exitSpin.at) st.pitch += (seg.exitSpin.tilt || 30) * spinE(seg.exitSpin)
    }
    return st
  }
  /**
   * 旋转词块的焦距（像素）：画面短边方向 72° 的超广角（80° 时紧挨着新词、靠镜头那一侧的旧字会被放成大半屏） —— 贴得近，离新词一两个词远的字就明显斜着退远、压扁。
   * （以前按长边 50–60° 算，竖屏里等于长焦：整块只是平平地歪一下，看着像 2D 斜切。）
   */
  function focalOf(sheet) {
    const fov = ((((STYLES[sheet.style] && STYLES[sheet.style].fov) || STYLES.block.fov) * Math.PI) / 180)
    return (Math.min(sheet.W, sheet.H) * 0.5) / Math.tan(fov / 2)
  }
  /**
   * 旋转词块的三维投影：纸面上的点 (x, y)（世界坐标，z = 0 是纸面，z > 0 往纸后面）→ 屏幕 [x, y, 深度]。
   * 镜头对着 (cx, cy)、纸面上 1 个单位在那里是 s 像素（距离 = 焦距 / s），先按 r 转、再按 pitch（绕横轴）/ yaw（绕竖轴）斜过去。
   * 目标点永远在画面中心，斜着看只是离镜头近的那一侧大、远的那一侧小。
   */
  function project3D(sheet, st, x, y, z, cx0, cy0) {
    const f = focalOf(sheet)
    const d = f / Math.max(1e-6, st.s)
    const dx = x - st.cx
    const dy = y - st.cy
    const c = Math.cos(-st.r)
    const s = Math.sin(-st.r)
    const qx = dx * c - dy * s
    const qy = dx * s + dy * c
    const a = ((st.pitch || 0) * Math.PI) / 180
    const b = ((st.yaw || 0) * Math.PI) / 180
    const y1 = qy * Math.cos(a) - z * Math.sin(a)
    const z1 = qy * Math.sin(a) + z * Math.cos(a)
    const x2 = qx * Math.cos(b) + z1 * Math.sin(b)
    const z2 = -qx * Math.sin(b) + z1 * Math.cos(b)
    const depth = Math.max(d * 0.05, d + z2)
    return [cx0 + (f * x2) / depth, cy0 + (f * y1) / depth, depth, x2, y1, d + z2, f]
  }
  /** 这一种风格的字是不是画在三维里（旋转词块的纸、升起长阶的地面） */
  const is3D = (sheet) => sheet.style === 'block' || sheet.style === 'rise'
  function segAt(sheet, t) {
    const segs = sheet.segs
    if (!segs.length) return 0
    let i = 0
    for (let k = 0; k < segs.length; k += 1) if (segs[k].at <= t + 1e-9) i = k
    return i
  }
  /** 镜头三维倾斜（度）：旋转词块一直斜着、慢慢晃，走得快的时候多斜一点 */
  function tiltAt(sheet, t, speed) {
    const L = sheet.lens
    const wob = sheet.style === 'block' ? 1 : 0.4
    const sp = clamp(speed || 0, 0, 1)
    return {
      x: L.tiltX * (0.75 + 0.25 * Math.sin(t * 0.7 + 1.1)) * wob + L.tiltX * 0.5 * sp,
      y: L.tiltY * (0.75 + 0.25 * Math.cos(t * 0.53)) * wob + L.tiltY * 0.5 * sp
    }
  }

  // ── 屏幕上的框（排版检查 / 抽帧共用）──────────────────────────────

  /** 世界点 → 屏幕（不算镜头畸变；cx0 / cy0 = 画面中心） */
  function toScreen(st, x, y, cx0, cy0) {
    const dx = x - st.cx
    const dy = y - st.cy
    const c = Math.cos(-st.r)
    const s = Math.sin(-st.r)
    return [cx0 + st.s * (dx * c - dy * s), cy0 + st.s * (dx * s + dy * c)]
  }
  /** 一个词在 t 秒的屏幕外框和屏幕字号（tunnel 按透视；flash 本来就在屏幕上） */
  function screenBoxOf(sheet, wd, st) {
    const W = sheet.W
    const H = sheet.H
    if (sheet.style === 'flash') {
      const cx = W / 2 + wd.x
      const cy = H / 2 + wd.y
      return box4(cx, cy, wd.w, wd.h, wd.ang, 1, wd.size)
    }
    if (sheet.style === 'tunnel') {
      const dz = wd.z - (st.z || 0)
      if (dz <= 1) return null
      const k = TUNNEL_F / dz
      const p = toScreen({ cx: st.cx, cy: st.cy, s: k, r: st.r }, wd.x, wd.y, W / 2, H / 2)
      return box4(p[0], p[1], wd.w * k, wd.h * k, wd.ang - st.r, 1, wd.size * k)
    }
    if (is3D(sheet)) {
      // 三维：四个角各自投影（离镜头近的那头大），字号按词中心那一点的缩放算
      const c = Math.cos(wd.ang)
      const s = Math.sin(wd.ang)
      const pts = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([u, v]) => {
        const lx = (u * wd.w) / 2
        const ly = (v * wd.h) / 2
        return project3D(sheet, st, wd.x + lx * c - ly * s, wd.y + lx * s + ly * c, 0, W / 2, H / 2)
      })
      const mid = project3D(sheet, st, wd.x, wd.y, 0, W / 2, H / 2)
      const k = focalOf(sheet) / mid[2]
      return { x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])), px: wd.size * k }
    }
    const p = toScreen(st, wd.x, wd.y, W / 2, H / 2)
    return box4(p[0], p[1], wd.w * st.s, wd.h * st.s, wd.ang - st.r, 1, wd.size * st.s)
  }
  function box4(cx, cy, w, h, a, k, px) {
    const c = Math.abs(Math.cos(a))
    const s = Math.abs(Math.sin(a))
    const bw = (w * c + h * s) * k
    const bh = (w * s + h * c) * k
    return { x0: cx - bw / 2, x1: cx + bw / 2, y0: cy - bh / 2, y1: cy + bh / 2, px }
  }
  const area = (b) => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0)
  const inter = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0))

  /** 这个词「落稳」的那一刻（镜头到它那一拍走完；拍子还没走完它就该换下一个了，取它最后那一刻） */
  function landOf(sheet, wd) {
    const key = sheet.keys.find((k) => k.word === wd.i || (k.words && k.words.includes(wd.i)))
    const enter = enterSec(sheet, wd)
    let t = Math.max(wd.at + enter, key ? key.at + key.dur * 0.96 : wd.at + enter)
    // 一段里最后一个词说完还留在画面上（直到往后拉 / 下一段），不按它的 end 截；
    // 说得快、和下一个词合成一拍框的（key.words）也不截 —— 它一直留在画面上，镜头那一拍走完才同时框住两个词
    const lastInSeg = !sheet.words.some((o) => o.seg === wd.seg && o.at > wd.at)
    const merged = Boolean(key && key.words) && sheet.style !== 'flash'
    if ((!lastInSeg && !merged) || sheet.style === 'flash') t = Math.min(t, wd.end - 0.02)
    else t = Math.min(t, sheet.total - 0.02)
    // 下一拍出发之前（下一个词要转身的话，镜头会在它出来之前一点点就开始转）
    if (key) {
      const after = sheet.keys.find((k) => k.at > key.at + 1e-6 && (sheet.style !== 'block' || k.seg === key.seg))
      if (after) t = Math.min(t, after.at - 0.01)
    }
    // 旋转词块：进下一块之前那一下转身推进（整屏糊掉）之前
    const seg = sheet.segs[wd.seg]
    if (sheet.style === 'block' && seg && seg.exitSpin) t = Math.min(t, seg.exitSpin.at - 0.01)
    return Math.max(wd.at, t)
  }

  /**
   * 排版检查：每个词落稳的那一刻，按真量的外框查：
   * - cut：这个词有一截在画框外（不是整个在）—— 退回；
   * - overlap：同一时刻画面上两个词叠在一起（鱼眼词流 / 一词一屏）—— 退回；
   * - small：落稳时字号比短边的 3.5% 还小（看不清）—— 提醒；
   * - fast：这个词在屏幕上不到 0.16 秒 —— 提醒。
   * 返回 [{ what, block, word, text, at, amount }]。
   */
  function layoutReport(sheet) {
    const W = sheet.W
    const H = sheet.H
    const short = Math.min(W, H)
    const inset = short * 0.02
    const out = []
    for (const wd of sheet.words) {
      const t = landOf(sheet, wd)
      const st = cameraAt(sheet, t)
      const b = screenBoxOf(sheet, wd, st)
      if (!b) continue
      const at = Math.round(t * 100) / 100
      const fw = Math.max(0, Math.min(b.x1, W - inset) - Math.max(b.x0, inset))
      const fh = Math.max(0, Math.min(b.y1, H - inset) - Math.max(b.y0, inset))
      const frac = (fw * fh) / Math.max(1, area(b))
      if (frac < 0.985) out.push({ what: 'cut', block: true, word: wd.i, text: wd.text, at, amount: Math.round((1 - frac) * 100) / 100 })
      if (b.px < short * 0.035) out.push({ what: 'small', block: false, word: wd.i, text: wd.text, at, amount: Math.round(b.px) })
      if (wd.end - wd.at < 0.16) out.push({ what: 'fast', block: false, word: wd.i, text: wd.text, at, amount: Math.round((wd.end - wd.at) * 100) / 100 })
      if (sheet.style === 'fisheye' || sheet.style === 'flash') {
        for (const o of sheet.words) {
          if (o === wd || o.seg !== wd.seg || o.at > t || (sheet.style === 'flash' && o.end <= t)) continue
          const ob = screenBoxOf(sheet, o, st)
          if (!ob) continue
          const ov = inter(b, ob) / Math.max(1, Math.min(area(b), area(ob)))
          if (ov > 0.15) out.push({ what: 'overlap', block: true, word: wd.i, text: wd.text, at, amount: Math.round(ov * 100) / 100, with: o.text })
        }
      }
    }
    return out
  }

  /**
   * 抽帧：每段（一块 / 一句 / 几个词）三张 —— 镜头在路上、中间那个词落稳、这一段最后那一刻（旋转词块是往后拉露出整块那一刻）。
   * 段多于 max 个时均匀挑（最后一段一定在里面）。
   */
  function sampleSetsOf(sheet, max) {
    const m = Math.max(1, Math.round(Number(max) || 8))
    let idx = sheet.segs.map((_, i) => i)
    if (idx.length > m) idx = [...new Set(Array.from({ length: m }, (_, k) => Math.round((k * (sheet.segs.length - 1)) / Math.max(1, m - 1))))]
    const r = (v) => Math.round(v * 100) / 100
    return idx
      .map((i) => {
        const seg = sheet.segs[i]
        if (!seg.words.length) return null
        const ws = seg.words
        const mid = ws[Math.floor((ws.length - 1) / 2)]
        const second = ws[Math.min(ws.length - 1, 1)]
        const key = sheet.keys.find((k) => k.word === second.i)
        const moving = key ? key.at + key.dur * 0.25 : second.at + 0.05
        const landed = landOf(sheet, mid)
        const endT = Math.max(seg.at + 0.05, Math.min(sheet.total - 0.05, (seg.exitSpin ? seg.exitSpin.at : seg.end) - 0.06))
        const times = [...new Set([moving, landed, endT].map((t) => r(clamp(t, seg.at, sheet.total - 0.04))))].sort((a, b) => a - b)
        return { shot: i, times, calm: r(endT), labels: times.map((t) => (Math.abs(t - r(endT)) < 0.006 ? (sheet.style === 'block' ? '整块' : '段尾') : Math.abs(t - r(landed)) < 0.006 ? '落稳' : '镜头在走')) }
      })
      .filter(Boolean)
  }

  // ── 自动音效 ───────────────────────────────────────────────────

  /**
   * 镜头大动（转 90°、甩到下一句、进下一块）配一声风声；normal 档每个重点词再垫一声轻的；sparse 只留大动；off 不出声。
   * 返回 [{ id, at, gain, why }]（场景时间）。
   */
  function sfxPlan(sheet, opts) {
    const o = opts || {}
    const mode = o.sfx === false || o.sfx === 'off' ? 'off' : o.sfx === 'normal' || o.sfx === 'rich' ? o.sfx : 'sparse'
    if (mode === 'off') return []
    const base = Number.isFinite(Number(o.sfxGain)) && o.sfxGain !== null && o.sfxGain !== '' ? clamp(Number(o.sfxGain), -30, 6) : -10
    const cues = []
    const add = (id, at, gain, why) => {
      if (!(at >= 0) || at > sheet.total - 0.02) return
      if (cues.some((c) => Math.abs(c.at - at) < 0.12)) return
      cues.push({ id, at: Math.round(at * 1000) / 1000, gain: base + gain, why })
    }
    for (const k of sheet.keys) {
      if (k.turn) add('whoosh-soft', k.at + 0.08, -2, '转 90°')
      if (k.whip) add('whoosh-soft', k.at + 0.1, -1, '甩到下一句')
      if (k.enter && k.seg > 0) add('whip', k.at, -3, '进下一块')
    }
    if (mode !== 'sparse') {
      for (const wd of sheet.words) {
        if (wd.emph >= 2) add(sheet.style === 'flash' ? 'tap' : 'pop', wd.at, -6, `重点词「${wd.text}」`)
        else if (mode === 'rich') add('tap', wd.at, -12, wd.text)
      }
    }
    return cues.sort((a, b) => a.at - b.at)
  }

  // ── 画 ─────────────────────────────────────────────────────────

  /** 一个词从出现开始的入场时长（秒）：旋转词块逐字母淡入 / 整词淡入 / 整词翻开、隧道逐字亮、鱼眼整词弹、一词一屏直接到位 */
  function enterSec(sheet, wd) {
    if (sheet.style === 'block') {
      if (wd.enter === 'fade') return BLOCK_FADE
      if (wd.enter === 'flap') return BLOCK_FLAP
      const nl = [...wd.text].length
      return Math.min(0.8, BLOCK_LETTER + letterStagger(nl) * (nl - 1))
    }
    if (sheet.style === 'tunnel') return 0.32
    if (sheet.style === 'fisheye') return 0.16
    // 升起长阶：整词从镜头这边落到地面上；拼字海报：逐字母由暗变亮；词团 / 散字：弹出来或横着拉开
    if (wd.enter === 'drop') return 0.34
    if (sheet.style === 'lockup') {
      const nl = [...wd.text].length
      return Math.min(0.6, 0.18 + 0.03 * (nl - 1))
    }
    if (wd.enter === 'pop' || wd.enter === 'stretch') return sheet.style === 'scatter' ? 0.3 : 0.22
    return 0.12
  }

  /**
   * 画一个词：p = 屏幕中心、a = 屏幕转角、px = 屏幕字号；e = 入场进度 0..1（逐字错开）。
   */
  function drawWord(g, sheet, wd, p, a, px, t, alpha) {
    if (px < 0.8 || alpha <= 0.003) return
    const face = FACES[wd.face || sheet.faceKey] || FACES.condensed
    const k = px / wd.size
    const w = wd.w * k
    const h = wd.h * k
    const asc = wd.asc * k
    const life = t - wd.at
    const enter = enterSec(sheet, wd)
    const theme = sheet.theme
    g.save()
    g.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), p[0], p[1])
    if (wd.cond !== 1) g.scale(wd.cond, 1)
    const sx = 1 / wd.cond
    g.font = fontOf(face, px.toFixed(2))
    g.textBaseline = 'alphabetic'
    g.textAlign = 'left'
    const glow = theme.glow && px > 6
    const stroke = theme.stroke
    const paint = (txt, x, y, col, al) => {
      g.globalAlpha = alpha * al
      if (glow) {
        g.shadowColor = rgba(col, 0.7)
        // 封顶：推得很近的大字整团发光会糊成一块（也很慢）
        g.shadowBlur = Math.min(36, px * 0.18)
      }
      if (stroke) {
        g.lineJoin = 'round'
        g.lineWidth = Math.max(1, px * 0.09)
        g.strokeStyle = stroke
        g.strokeText(txt, x, y)
      }
      g.fillStyle = col
      g.fillText(txt, x, y)
      if (glow) g.shadowBlur = 0
    }
    if (sheet.style === 'flash') {
      const e = easeOutCubic(life / enter)
      const sc = lerp(1.12, 1, e)
      g.scale(sc, sc)
      const lines = wd.lines || [wd.text]
      const lh = h / lines.length
      const k100 = px / 100
      lines.forEach((ln, li) => {
        const m = measureWord(ln, sheet.faceKey)
        const lw = m.w * k100 * sx
        paint(ln, -lw / 2, -h / 2 + lh * li + m.asc * k100 + (lh - m.h * k100) / 2, wd.color, 1)
      })
    } else if (sheet.style === 'fisheye') {
      const e = easeOutCubic(life / enter)
      const sc = lerp(1.35, 1, e)
      g.scale(sc, sc)
      paint(wd.text, (-w / 2) * sx, -h / 2 + asc, wd.color, e)
    } else if (wd.enter === 'pop' || wd.enter === 'stretch' || wd.enter === 'drop') {
      // 弹出来（从很小放大、略冲过头，参考片 #6「text」「like」）/ 先是一条横线再上下拉开（#5「challenging」）/
      // 从镜头这边落下来（升起长阶没有 WebGL 时的平面画法）
      const e = clamp01(life / enter)
      let kx = 1
      let ky = 1
      let al = 1
      if (wd.enter === 'pop') {
        kx = ky = lerp(sheet.style === 'scatter' ? 0.12 : 0.3, 1, easeOutBack(e))
        al = clamp01(e * 3)
      } else if (wd.enter === 'stretch') {
        const ee = easeOutCubic(e)
        kx = lerp(1.25, 1, ee)
        ky = lerp(0.06, 1, ee)
        al = clamp01(e * 2.5)
      } else {
        const ee = easeOutCubic(e)
        kx = ky = lerp(1.35, 1, ee)
        al = ee
      }
      g.scale(kx, ky)
      paint(wd.text, (-w / 2) * sx, -h / 2 + asc, wd.color, al)
    } else if (sheet.style === 'block' && wd.enter !== 'letters') {
      // 旋转词块（没有 WebGL 时的平面画法）：整词淡入浮上来 / 整词从合页那条边压扁着展开
      const e = clamp01(life / enter)
      const ee = easeOutCubic(e)
      g.save()
      if (wd.enter === 'flap') {
        const k2 = lerp(0.08, 1, ee)
        if (wd.hinge === 'left') {
          g.translate(-w / 2, 0)
          g.scale(k2, 1)
          g.translate(w / 2, 0)
        } else {
          const hy = wd.hinge === 'bottom' ? h / 2 : -h / 2
          g.translate(0, hy)
          g.scale(1, k2)
          g.translate(0, -hy)
        }
        paint(wd.text, (-w / 2) * sx, -h / 2 + asc, wd.color, clamp01(e * 2.5))
      } else paint(wd.text, (-w / 2) * sx, -h / 2 + asc + (1 - ee) * h * 0.4, wd.color, ee)
      g.restore()
    } else {
      // 逐字：每个字母从下面淡入浮上来（旋转词块）/ 由暗到亮（隧道）
      const chars = [...wd.text]
      const block = sheet.style === 'block'
      const per = block ? letterStagger(chars.length) : Math.min(0.045, (enter * 0.55) / Math.max(1, chars.length))
      const dur = block ? BLOCK_LETTER : Math.max(0.05, enter - per * (chars.length - 1))
      let x = (-w / 2) * sx
      for (let ci = 0; ci < chars.length; ci += 1) {
        const ch = chars[ci]
        const cw = g.measureText(ch).width
        const e = clamp01((life - ci * per) / dur)
        if (e > 0) {
          const ee = easeOutCubic(e)
          if (block) {
            g.save()
            g.translate(x + cw / 2, -h / 2 + asc)
            g.scale(lerp(0.8, 1, ee), lerp(0.55, 1, ee))
            g.translate(0, (1 - ee) * h * 0.6)
            paint(ch, -cw / 2, 0, wd.color, clamp01(ee * 1.3))
            g.restore()
          } else paint(ch, x, -h / 2 + asc, wd.color, ee)
        }
        x += cw
      }
    }
    g.restore()
  }

  function mount(params, embedded) {
    const pending = []
    const P = params || {}
    const cfg = embedded || (window.MG && MG.config) || {}
    const W = Number(cfg.width) || 1080
    const H = Number(cfg.height) || 1920
    const fps = Number(cfg.fps) || 30
    // 量字用一张单独的画布（不碰要做 WebGL 的那张）
    try {
      const mc = document.createElement('canvas')
      setMeasure(mc.getContext('2d'))
    } catch (err) {
      setMeasure(null)
    }
    const sheet = plan(Object.assign({}, P, { width: W, height: H, duration: cfg.duration }))
    const theme = sheet.theme
    const transparent = !theme.bg || Boolean(cfg.transparent)
    for (const n of sheet.notes) warn(`动态文字：${n}`)

    // ── 画布：要镜头畸变就画在一张四周多留一圈的 2D 画布上，再用 WebGL 取；没有 WebGL 直接画 ──
    const L = sheet.lens
    const wantLens = L.k > 0.001 || L.ca > 0.0001 || Math.abs(L.tiltX) > 0.1 || Math.abs(L.tiltY) > 0.1
    const asp = W / H
    const r2max = (asp * asp) / 4 + 0.25
    const tiltPad = sheet.style === 'block' ? 0 : (Math.abs(L.tiltX) + Math.abs(L.tiltY)) * 0.012
    const OS = wantLens ? clamp(1.06 * (1 + (L.k + L.ca) * r2max) + tiltPad, 1, 1.7) : 1
    const view = document.createElement('canvas')
    view.width = W
    view.height = H
    view.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block'
    if(!embedded)document.body.appendChild(view)
    let gl = null
    if (wantLens) {
      try {
        gl = view.getContext('webgl', { alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false })
      } catch (err) {
        gl = null
      }
      if (gl && typeof gl.createShader !== 'function') gl = null
      if (!gl) warn('动态文字：这台机器没有 WebGL，镜头的鱼眼 / 透视倾斜没画（字照常）')
    }
    const DW = gl ? Math.round(W * OS) : W
    const DH = gl ? Math.round(H * OS) : H
    let main = view
    if (gl) {
      main = document.createElement('canvas')
      main.width = DW
      main.height = DH
    }
    let ctx = main.getContext('2d')
    const tmp = document.createElement('canvas')
    tmp.width = DW
    tmp.height = DH
    const tctx = tmp.getContext('2d')
    const post = gl ? makePost(gl, W, H, OS) : null
    let b3 = null
    if (is3D(sheet)) {
      try {
        b3 = makeBlock3D(sheet, DW, DH)
      } catch (err) {
        b3 = null
      }
      if (!b3) warn('动态文字：这台机器没有 WebGL，旋转词块的三维翻字没画（按透视平着画）')
    }

    // 真实材质底
    let texImg = null
    if (theme.texture && typeof Image === 'function') {
      const done = new Promise((resolve) => {
        const im = new Image()
        im.onload = () => {
          texImg = im
          resolve(null)
        }
        im.onerror = () => {
          warn(`动态文字：材质「${theme.texture}」加载失败，用纯色底`)
          resolve(null)
        }
        im.src = TEXTURE_BASE + theme.texture
      })
      if(embedded)pending.push(done)
      else if (window.MG && typeof MG.delay === 'function') MG.delay(done)
    }
    // 等字体（系统字体立刻就有；字体包里的要等加载完）
    if (document.fonts && typeof document.fonts.load === 'function' && window.MG && typeof MG.delay === 'function') {
      // 用到的每一种字型都等（词团甩镜一句里粗细 / 斜体混排）
      const used = [...new Set([sheet.faceKey, ...sheet.words.map((w) => w.face).filter(Boolean)])].map((k) => FACES[k]).filter(Boolean)
      MG.delay(Promise.all([...used.map((f) => document.fonts.load(fontOf(f, 100), '字A')), document.fonts.ready]).catch(() => null))
    }

    function paintBg(g, st) {
      const cx0 = DW / 2
      const cy0 = DH / 2
      g.setTransform(1, 0, 0, 1, 0, 0)
      if (transparent) g.clearRect(0, 0, DW, DH)
      else {
        g.fillStyle = theme.bg
        g.fillRect(0, 0, DW, DH)
      }
      if (texImg && !transparent) {
        const iw = texImg.naturalWidth || texImg.width || 1
        const ih = texImg.naturalHeight || texImg.height || 1
        const kk = Math.max(DW / iw, DH / ih) * 1.15
        const ox = ((-st.cx * 0.05) % (iw * kk * 0.1)) || 0
        g.globalAlpha = 1
        g.drawImage(texImg, (DW - iw * kk) / 2 + ox, (DH - ih * kk) / 2, iw * kk, ih * kk)
      }
      if (theme.grid && sheet.style !== 'tunnel') {
        // 方格纸：格子钉在世界里（镜头动它跟着动），按镜头远近换格子大小，屏幕上一格 110–220px
        const cell = 100 * Math.pow(2, Math.round(Math.log2(160 / Math.max(1e-6, st.s * 100))))
        g.setTransform(1, 0, 0, 1, 0, 0)
        g.translate(cx0, cy0)
        g.rotate(-st.r)
        g.scale(st.s, st.s)
        g.translate(-st.cx, -st.cy)
        const reach = Math.hypot(DW, DH) / 2 / st.s
        const x0 = Math.floor((st.cx - reach) / cell) * cell
        const y0 = Math.floor((st.cy - reach) / cell) * cell
        g.strokeStyle = theme.grid
        g.lineWidth = 1.6 / st.s
        g.beginPath()
        for (let x = x0; x <= st.cx + reach; x += cell) {
          g.moveTo(x, st.cy - reach)
          g.lineTo(x, st.cy + reach)
        }
        for (let y = y0; y <= st.cy + reach; y += cell) {
          g.moveTo(st.cx - reach, y)
          g.lineTo(st.cx + reach, y)
        }
        g.stroke()
        g.setTransform(1, 0, 0, 1, 0, 0)
      }
      if (sheet.style === 'tunnel') paintTunnelBg(g, st)
      if (theme.radial && !transparent) {
        // 一团柔光（雾白地面：中间发白；墨绿夜：左上一团墨绿）—— 钉在屏幕上，不跟镜头走
        const R0 = theme.radial
        const rg = g.createRadialGradient(DW * R0.x, DH * R0.y, 0, DW * R0.x, DH * R0.y, Math.max(DW, DH) * R0.r)
        rg.addColorStop(0, rgba(R0.color, R0.a))
        rg.addColorStop(1, rgba(R0.color, 0))
        g.setTransform(1, 0, 0, 1, 0, 0)
        g.globalAlpha = 1
        g.fillStyle = rg
        g.fillRect(0, 0, DW, DH)
      }
      if (theme.floorGrid && is3D(sheet)) paintFloor(g, st)
    }
    /** 地面上的格子（升起长阶）：在三维里画直线、按远近淡掉；跨到镜头后面的那一截不画 */
    function paintFloor(g, st) {
      const cx0 = DW / 2
      const cy0 = DH / 2
      const d = focalOf(sheet) / Math.max(1e-6, st.s)
      const G = 260
      const x0 = Math.floor((st.cx - 3200) / G) * G
      const y0 = Math.floor((st.cy - 5200) / G) * G
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.lineWidth = Math.max(1, Math.min(DW, DH) / 900)
      const seg = (ax, ay, bx, by) => {
        const N = 10
        let prev = null
        for (let i = 0; i <= N; i += 1) {
          const x = lerp(ax, bx, i / N)
          const y = lerp(ay, by, i / N)
          const p = project3D(sheet, st, x, y, 0, cx0, cy0)
          const ok = p[5] > d * 0.2
          if (ok && prev) {
            g.globalAlpha = clamp01(1.5 - p[5] / (d * 2.2)) * 0.55
            g.beginPath()
            g.moveTo(prev[0], prev[1])
            g.lineTo(p[0], p[1])
            g.stroke()
          }
          prev = ok ? p : null
        }
      }
      g.strokeStyle = theme.floorGrid
      for (let x = x0; x <= st.cx + 3200; x += G) seg(x, st.cy - 5200, x, st.cy + 2400)
      for (let y = y0; y <= st.cy + 2400; y += G) seg(st.cx - 3200, y, st.cx + 3200, y)
      g.globalAlpha = 1
    }
    function paintTunnelBg(g, st) {
      const cx0 = DW / 2
      const cy0 = DH / 2
      const z = st.z || 0
      const step = TUNNEL_DZ / 2
      const first = Math.floor(z / step) + 1
      g.lineWidth = 2
      for (let i = first; i < first + 14; i += 1) {
        const dz = i * step - z
        if (dz <= 20) continue
        const k = TUNNEL_F / dz
        const a = clamp01(1 - dz / (step * 14)) * 0.55
        const hw = W * 0.62 * k
        const hh = H * 0.62 * k
        const p = toScreen({ cx: st.cx, cy: st.cy, s: k, r: st.r }, 0, 0, cx0, cy0)
        g.save()
        g.translate(p[0], p[1])
        g.rotate(-st.r + i * 0.08)
        g.strokeStyle = rgba(theme.ring || theme.fg, a)
        g.strokeRect(-hw, -hh, hw * 2, hh * 2)
        g.restore()
      }
      // 星点（按深度放大、飞过去）
      for (let i = 0; i < 90; i += 1) {
        const zz = (rnd(sheet.seed, i, 21) * 14 * step + 14 * step * 10 - ((z * 1.0) % (14 * step))) % (14 * step)
        const dz = zz + 30
        const k = TUNNEL_F / dz
        const wx = (rnd(sheet.seed, i, 22) - 0.5) * W * 2.4
        const wy = (rnd(sheet.seed, i, 23) - 0.5) * H * 2.4
        const p = toScreen({ cx: st.cx, cy: st.cy, s: k, r: st.r }, wx, wy, cx0, cy0)
        const rr = Math.max(0.6, 2.4 * k)
        g.fillStyle = rgba(theme.fg, clamp01(1.2 - dz / (step * 14)) * 0.7)
        g.fillRect(p[0] - rr / 2, p[1] - rr / 2, rr, rr)
      }
    }
    function paintWords(g, t, st) {
      const cx0 = DW / 2
      const cy0 = DH / 2
      if (sheet.style === 'flash') {
        const wd = [...sheet.words].reverse().find((w) => w.at <= t + 1e-9)
        if (!wd) return
        if (wd.invert) {
          g.setTransform(1, 0, 0, 1, 0, 0)
          g.fillStyle = wd.invert
          g.fillRect(0, 0, DW, DH)
        }
        // 每个词一个镜头：极慢地推一点
        const life = t - wd.at
        const push = 1 + 0.035 * clamp01(life / Math.max(0.3, wd.end - wd.at))
        drawWord(g, sheet, wd, [cx0 + wd.x * push, cy0 + wd.y * push], wd.ang, wd.size * push, t, 1)
        return
      }
      if (sheet.style === 'tunnel') {
        const list = sheet.words.filter((w) => w.at - 0.6 <= t).map((w) => ({ w, dz: w.z - (st.z || 0) }))
        list.sort((a, b) => b.dz - a.dz)
        for (const { w, dz } of list) {
          if (dz <= 30) continue
          const k = TUNNEL_F / dz
          const p = toScreen({ cx: st.cx, cy: st.cy, s: k, r: st.r }, w.x, w.y, cx0, cy0)
          const far = clamp01(1 - (dz - TUNNEL_F) / (TUNNEL_F * 4.5))
          const near = clamp01((dz - TUNNEL_F * 0.22) / (TUNNEL_F * 0.45))
          const pre = w.at > t ? 0.35 * clamp01(1 - (w.at - t) / 0.6) : 1
          drawWord(g, sheet, w, p, w.ang - st.r, w.size * k, Math.max(t, w.at), far * near * pre)
        }
        return
      }
      const seg = st.seg
      if (is3D(sheet)) {
        // 真三维：纸面透视 + 逐字从纸后面翻起来（WebGL）；没有 WebGL 时每个词按投影后的中心 / 方向 / 大小平着画
        if (b3) {
          b3.render(t, st)
          g.setTransform(1, 0, 0, 1, 0, 0)
          g.globalAlpha = 1
          g.drawImage(b3.canvas, 0, 0)
          return
        }
        for (const w of sheet.words) {
          if (w.at > t + 1e-9 || w.seg !== seg) continue
          const c = Math.cos(w.ang)
          const s = Math.sin(w.ang)
          const hw = w.w / 2
          const p = project3D(sheet, st, w.x, w.y, 0, cx0, cy0)
          const pa = project3D(sheet, st, w.x - hw * c, w.y - hw * s, 0, cx0, cy0)
          const pb = project3D(sheet, st, w.x + hw * c, w.y + hw * s, 0, cx0, cy0)
          const len = Math.hypot(pb[0] - pa[0], pb[1] - pa[1])
          const px = w.size * (len / Math.max(1e-6, w.w))
          // 贴到镜头上的（升起长阶近处的行）不画
          if (px < 0.5 || p[5] < (focalOf(sheet) / Math.max(1e-6, st.s)) * 0.25) continue
          drawWord(g, sheet, w, [p[0], p[1]], Math.atan2(pb[1] - pa[1], pb[0] - pa[0]), px, t, 1)
        }
        return
      }
      for (const w of sheet.words) {
        if (w.at > t + 1e-9) continue
        if (sheet.style === 'block' && w.seg !== seg) continue
        if ((sheet.style === 'fisheye' || sheet.style === 'cluster') && (w.seg < seg - 1 || w.seg > seg)) continue
        const p = toScreen(st, w.x, w.y, cx0, cy0)
        const px = w.size * st.s
        const rr = (Math.max(w.w, w.h) * st.s) / 2
        if (p[0] + rr < -DW * 0.2 || p[0] - rr > DW * 1.2 || p[1] + rr < -DH * 0.2 || p[1] - rr > DH * 1.2) continue
        drawWord(g, sheet, w, p, w.ang - st.r, px, t, 1)
      }
    }
    function paintFx(g) {
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.globalAlpha = 1
      // 有 WebGL 后处理时暗角在着色器里画（见 makePost）
      const v = post ? 0 : theme.vignette || 0
      if (v > 0.004 && !transparent) {
        const rg = g.createRadialGradient(DW / 2, DH / 2, Math.min(DW, DH) * 0.3, DW / 2, DH / 2, Math.max(DW, DH) * 0.75)
        rg.addColorStop(0, rgba('#000000', 0))
        rg.addColorStop(1, rgba('#000000', v))
        g.fillStyle = rg
        g.fillRect(0, 0, DW, DH)
      }
    }
    function frame(g, t) {
      const st = cameraAt(sheet, t)
      paintBg(g, st)
      paintWords(g, t, st)
      paintFx(g)
      return st
    }
    /** 镜头在一帧里走了多远（屏幕像素，按画面边上的点算：转、推、摇都算进去） */
    function moveOf(a, b) {
      const R = Math.hypot(W, H) / 2
      const dPan = Math.hypot((a.cx - b.cx) * a.s, (a.cy - b.cy) * a.s)
      const dRot = Math.abs(angDiff(a.r, b.r)) * R
      const dZoom = Math.abs(Math.log(Math.max(1e-6, a.s / b.s))) * R
      const dZ = a.z !== undefined && b.z !== undefined ? (Math.abs(a.z - b.z) / TUNNEL_F) * R : 0
      // 旋转词块的纸面翻转（pitch / yaw）也是动：边上的点大约走 半径 × 角度 × 0.5
      const dTilt = ((Math.abs((a.pitch || 0) - (b.pitch || 0)) + Math.abs((a.yaw || 0) - (b.yaw || 0))) * Math.PI) / 180 * R * 0.5
      return dPan + dRot + dZoom + dZ + dTilt
    }
    // 180° 快门（半帧）：参考片转身那几帧有拖影但字还认得出；整帧快门糊成一片
    const shutter = 0.5 / fps
    function draw(t) {
      const a = cameraAt(sheet, t)
      const b = cameraAt(sheet, Math.max(0, t - shutter))
      const move = sheet.style === 'flash' ? 0 : moveOf(a, b)
      // 运动模糊：动得快就一帧画几张平均（最多 8 张）
      // 张数少了拖影是一道道的（真机里转 90° 那几帧看得出台阶），最多 12 张
      const K = a.seg !== b.seg ? 1 : clamp(Math.ceil(move / 6), 1, 12)
      if (K <= 1) frame(ctx, t)
      else {
        for (let i = 0; i < K; i += 1) {
          const ti = t - (shutter * i) / (K - 1)
          if (i === 0) frame(ctx, ti)
          else {
            frame(tctx, ti)
            ctx.setTransform(1, 0, 0, 1, 0, 0)
            ctx.globalAlpha = 1 / (i + 1)
            ctx.drawImage(tmp, 0, 0)
            ctx.globalAlpha = 1
          }
        }
      }
      if (post) {
        const speed = clamp01(move / 120)
        // 旋转词块的斜度已经在三维里画了（project3D），后处理只做鱼眼 / 色差
        const tl = is3D(sheet) ? { x: 0, y: 0 } : tiltAt(sheet, t, speed)
        post.render(main, { k: L.k, ca: L.ca * (1 + speed * 1.5), tiltX: tl.x, tiltY: tl.y, bg: transparent ? null : theme.bg, vignette: transparent ? 0 : theme.vignette || 0 })
      }
    }

    // 自动音效：挂载时就登记（分段渲染时 onRender 里登记的会丢）
    const cues = sfxPlan(sheet, { sfx: P.sfx, sfxGain: P.sfxGain })
    if (cues.length && window.MG && typeof MG.sfx === 'function') {
      const end = Number(cfg.duration) > 0 ? Number(cfg.duration) : sheet.total
      for (const c of cues) if (c.at <= end + 1e-6) MG.sfx(c.id, { at: c.at, gain: c.gain })
    }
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
      kinetic: {
        style: sheet.style,
        theme: sheet.themeKey,
        face: sheet.faceKey,
        total: Math.round(sheet.total * 100) / 100,
        words: sheet.words.length,
        segs: sheet.segs.map((s) => ({ kind: s.kind, at: Math.round(s.at * 100) / 100, end: Math.round(s.end * 100) / 100, words: s.words.length })),
        lens: gl ? sheet.lens : null,
        sfx: { n: cues.length, list: cues.slice(0, 40).map((c) => `${c.at}s ${c.id}`) },
        layout,
        notes: sheet.notes
      }
    })
    if(embedded) return {
      canvas:view,
      ready:Promise.all(pending),
      paint(t,run) {
        const base=ctx
        try{run(base,(surface,at)=>{ctx=surface;draw(at??t)})}
        finally{ctx=base}
      },
      dispose(){
        gl?.getExtension('WEBGL_lose_context')?.loseContext()
        b3?.canvas?.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext()
        view.width=view.height=1
      }
    }
    if (window.MG && typeof MG.onRender === 'function') MG.onRender((t) => draw(t))
    else draw(0)
    return { plan: sheet, draw }
  }

  // ── 旋转词块的三维渲染（WebGL）─────────────────────────────────────

  const nextPow2 = (v) => {
    let n = 1
    while (n < v) n *= 2
    return n
  }

  /**
   * 每个词画成一张贴图（字号按它被推得最近的时候要多大，2 的幂、带 mipmap —— 拉远看全貌时不闪），
   * 每个字母一个四边形：沿着自己的底边从纸面后面翻起来（翻到一半偏暗），整块在三维里按 project3D 投影、透视正确地贴图。
   * 返回 null = 没有 WebGL（退回平面画法）。
   */
  function makeBlock3D(sheet, DW, DH) {
    const cv = document.createElement('canvas')
    cv.width = DW
    cv.height = DH
    let gl = null
    try {
      gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: true })
    } catch (err) {
      gl = null
    }
    if (!gl || typeof gl.createShader !== 'function') return null
    const vs = 'attribute vec4 a_pos;attribute vec2 a_uv;attribute vec3 a_sa;varying vec2 v_uv;varying vec3 v_sa;void main(){v_uv=a_uv;v_sa=a_sa;gl_Position=a_pos;}'
    // 贴图是预乘过的：颜色乘「亮度 × 不透明度」、alpha 乘不透明度（逐字母淡入时是一个个由黑变亮，参考片里刚冒出来的字母是深灰的）；
    // 第三个数 = 景深虚化（按 mipmap 往粗一级取，升起长阶近处的行虚掉）
    const fs = 'precision mediump float;uniform sampler2D u_tex;varying vec2 v_uv;varying vec3 v_sa;void main(){vec4 c=texture2D(u_tex,v_uv,v_sa.z);gl_FragColor=vec4(c.rgb*(v_sa.x*v_sa.y),c.a*v_sa.y);}'
    const sh = (type, src) => {
      const s = gl.createShader(type)
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) warn(`动态文字：三维着色器编译失败 ${gl.getShaderInfoLog(s)}`)
      return s
    }
    const prog = gl.createProgram()
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs))
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs))
    gl.linkProgram(prog)
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    const aPos = gl.getAttribLocation(prog, 'a_pos')
    const aUv = gl.getAttribLocation(prog, 'a_uv')
    const aSh = gl.getAttribLocation(prog, 'a_sa')
    const STRIDE = 9 * 4
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 4, gl.FLOAT, false, STRIDE, 0)
    gl.enableVertexAttribArray(aUv)
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, STRIDE, 16)
    gl.enableVertexAttribArray(aSh)
    gl.vertexAttribPointer(aSh, 3, gl.FLOAT, false, STRIDE, 24)
    gl.uniform1i(gl.getUniformLocation(prog, 'u_tex'), 0)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.viewport(0, 0, DW, DH)
    const face = FACES[sheet.faceKey] || FACES.condensed
    const theme = sheet.theme
    const maxTex = Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048)
    /** 词 → { tex, kW（世界单位 / 贴图像素）, cw, ch（内容大小）, tw, th（2 的幂）, letters: [[x0, x1]]（贴图像素） } */
    const cache = new Map()
    /** 每个词被推得最近的时候 1 个世界单位多少像素（贴图的清晰度按它） */
    const sOf = new Map()
    for (const k of sheet.keys) {
      for (const i of k.words || (Number.isInteger(k.word) ? [k.word] : [])) sOf.set(i, Math.max(sOf.get(i) || 0, k.goal.s))
    }
    function texOf(wd) {
      const hit = cache.get(wd.i)
      if (hit) return hit
      const sMax = (sOf.get(wd.i) || 1) * 1.25
      let fp = clamp(Math.round(wd.size * sMax), 40, 420)
      const pad = Math.ceil(fp * 0.22)
      const kW = wd.size / fp
      let cw = Math.ceil(wd.w / kW) + pad * 2
      let ch = Math.ceil(wd.h / kW) + pad * 2
      // 太宽就降一点字号（贴图最大 2048）
      if (cw > maxTex) {
        const r = maxTex / cw
        fp = Math.max(24, Math.floor(fp * r))
        return texWith(wd, fp)
      }
      return texWith(wd, fp, pad, cw, ch, kW)
    }
    function texWith(wd, fp, pad0, cw0, ch0, kW0) {
      const kW = kW0 || wd.size / fp
      const pad = pad0 || Math.ceil(fp * 0.22)
      const cw = cw0 || Math.ceil(wd.w / kW) + pad * 2
      const ch = ch0 || Math.ceil(wd.h / kW) + pad * 2
      const tw = Math.min(maxTex, nextPow2(cw))
      const th = Math.min(maxTex, nextPow2(ch))
      const c2 = document.createElement('canvas')
      c2.width = tw
      c2.height = th
      const g = c2.getContext('2d')
      g.clearRect(0, 0, tw, th)
      g.font = fontOf(FACES[wd.face || sheet.faceKey] || face, fp)
      g.textBaseline = 'alphabetic'
      g.textAlign = 'left'
      const chars = [...wd.text]
      const asc = wd.asc / kW
      const letters = []
      let x = 0
      for (const chh of chars) {
        const w = g.measureText(chh).width * wd.cond
        letters.push([pad + x, pad + x + w])
        x += w
      }
      // 字整体按量出来的宽收一收（逐字量和整词量差一点点：字距）
      const fit = x > 0 ? wd.w / kW / x : 1
      for (const l of letters) {
        l[0] = pad + (l[0] - pad) * fit
        l[1] = pad + (l[1] - pad) * fit
      }
      g.save()
      g.translate(pad, pad + asc)
      g.scale(wd.cond * fit, 1)
      if (theme.glow) {
        g.shadowColor = rgba(wd.color, 0.75)
        g.shadowBlur = Math.min(40, fp * 0.2)
      } else if (theme.shadow) {
        // 软阴影（雾白地面上的字，参考片 #3 字底下一圈淡淡的影子）
        g.shadowColor = 'rgba(0,0,0,0.26)'
        g.shadowBlur = Math.min(30, fp * 0.08)
        g.shadowOffsetY = fp * 0.05
      }
      if (theme.stroke) {
        g.lineJoin = 'round'
        g.lineWidth = Math.max(1, fp * 0.09)
        g.strokeStyle = theme.stroke
        g.strokeText(wd.text, 0, 0)
      }
      g.fillStyle = wd.color
      g.fillText(wd.text, 0, 0)
      g.restore()
      if (letters.length) {
        letters[0][0] = 0
        letters[letters.length - 1][1] = cw
      }
      const tex = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c2)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      const out = { tex, kW, pad, cw, ch, tw, th, letters }
      cache.set(wd.i, out)
      return out
    }
    let liveSeg = -1
    /**
     * 画一个词：每个字母一片四边形（贴图里切出这个字母那一竖条），按入场方式动，再按折页往纸后面折，最后 project3D 投影。
     * - letters：每个字母绕自己中心缩一点、上沿往后仰、从下面浮上来、由黑变亮（一个个错开）；
     * - fade：整词从下面浮上来、淡入；
     * - flap：整词绕贴着的那条边（合页）从镜头这边转下来贴到纸上（翻开的那头离镜头不近于 0.45 个镜头距离）。
     */
    function drawOne(it, t, st, cx0, cy0, dCam, nearZ) {
      const wd = it.wd
      const T = texOf(wd)
      const life = t - wd.at
      const n = T.letters.length
      const c = Math.cos(wd.ang)
      const s = Math.sin(wd.ang)
      const kW = T.kW
      const top = -T.ch / 2
      const bot = T.ch / 2
      // 字的实际内容（不含贴图四周的留白）在词的局部坐标里的四条边
      const xL = (T.pad - T.cw / 2) * kW
      const xR = (T.cw / 2 - T.pad) * kW
      const yT = (top + T.pad) * kW
      const yB = (bot - T.pad) * kW
      const hW = Math.max(1e-6, yB - yT)
      const foldShade = 0.4 + 0.6 * Math.cos(it.foldMax)
      const stg = letterStagger(n)
      let phi0 = 0
      if (wd.enter === 'flap') {
        const L = wd.hinge === 'left' ? xR - xL : hW
        phi0 = Math.min(1.45, Math.asin(Math.min(1, (0.45 * dCam) / Math.max(1e-6, L))))
      }
      const verts = []
      const dof = (STYLES[sheet.style] && STYLES[sheet.style].dof) || 0
      // 落下来（升起长阶）：整词从镜头这边（抬起 0.7 个字高）落到地面上，由透明、虚到实
      const eDrop = wd.enter === 'drop' ? easeOutCubic(clamp01(life / 0.34)) : 1
      const dropBlur = wd.enter === 'drop' ? (1 - eDrop) * 3 : 0
      for (let li = 0; li < n; li += 1) {
        let e = 1
        if (wd.enter === 'letters') e = clamp01((life - li * stg) / BLOCK_LETTER)
        else if (wd.enter === 'fade') e = clamp01(life / BLOCK_FADE)
        else if (wd.enter === 'flap') e = clamp01(life / BLOCK_FLAP)
        else if (wd.enter === 'drop') e = clamp01(life / 0.34)
        if (e <= 0) continue
        const ee = easeOutCubic(e)
        let al = 1
        let sh = 1
        let phiF = 0
        if (wd.enter === 'letters') {
          al = clamp01(ee * 1.3)
          sh = 0.7 + 0.3 * ee
        } else if (wd.enter === 'fade' || wd.enter === 'drop') al = ee
        else if (wd.enter === 'flap') {
          phiF = phi0 * (1 - ee)
          al = clamp01(e * 2.5)
          sh = 0.55 + 0.45 * Math.cos(phiF)
        }
        const [lx0, lx1] = T.letters[li]
        const lcx = ((lx0 + lx1) / 2 - T.cw / 2) * kW
        const lcy = (yT + yB) / 2
        const tilt = wd.enter === 'letters' ? (1 - ee) * 0.8 : 0
        const rise = wd.enter === 'letters' ? (1 - ee) * 0.6 * hW : wd.enter === 'fade' ? (1 - ee) * 0.4 * hW : 0
        const sc = wd.enter === 'letters' ? 0.8 + 0.2 * ee : 1
        const corner = (px, py) => {
          let lx = (px - T.cw / 2) * kW
          let ly = py * kW
          let lz = 0
          if (wd.enter === 'letters' && e < 1) {
            const dx = (lx - lcx) * sc
            const dy = (ly - lcy) * sc
            lz = -dy * Math.sin(tilt)
            lx = lcx + dx
            ly = lcy + dy * Math.cos(tilt) + rise
          } else if (wd.enter === 'fade') ly += rise
          else if (wd.enter === 'drop' && eDrop < 1) {
            lx *= lerp(1.18, 1, eDrop)
            ly *= lerp(1.18, 1, eDrop)
            lz = -(1 - eDrop) * 0.7 * hW
          } else if (phiF > 1e-4) {
            if (wd.hinge === 'left') {
              const d = lx - xL
              lx = xL + d * Math.cos(phiF)
              lz = -d * Math.sin(phiF)
            } else if (wd.hinge === 'bottom') {
              const d = yB - ly
              ly = yB - d * Math.cos(phiF)
              lz = -d * Math.sin(phiF)
            } else {
              const d = ly - yT
              ly = yT + d * Math.cos(phiF)
              lz = -d * Math.sin(phiF)
            }
          }
          let X = wd.x + lx * c - ly * s
          let Y = wd.y + lx * s + ly * c
          let Z = lz
          // 折页：这条线那一侧的绕线往纸后面转 phi（几次折页按先后叠起来）
          for (const { f, phi } of it.fl) {
            const cp = Math.cos(phi)
            const sp = Math.sin(phi)
            const d = f.sign * ((f.axis === 'x' ? X : Y) - f.at)
            if (d <= 0) continue
            const d2 = d * cp - Z * sp
            Z = d * sp + Z * cp
            if (f.axis === 'x') X = f.at + f.sign * d2
            else Y = f.at + f.sign * d2
          }
          const p = project3D(sheet, st, X, Y, Z, cx0, cy0)
          // 真正的齐次裁剪坐标（不先除深度）：斜着看时纸面远处跨过地平线、跑到镜头后面的那一截交给 GPU 裁掉；
          // z 取 w − 2·近平面，近平面以内的也裁掉
          const w = p[5]
          return [(p[6] * p[3]) / (DW / 2), (-p[6] * p[4]) / (DH / 2), w - 2 * nearZ, w, px / T.tw, (py + T.ch / 2) / T.th]
        }
        const a = corner(lx0, top)
        const b = corner(lx1, top)
        const cc = corner(lx0, bot)
        const d = corner(lx1, bot)
        // 离镜头太近（纸面斜过来、近的那一侧贴到镜头上）：不画，快到的时候淡掉 —— 否则一个字母糊满整屏
        const zMin = Math.min(a[3], b[3], cc[3], d[3])
        const near = clamp01((zMin / dCam - 0.22) / 0.2)
        if (near <= 0) continue
        const shade = sh * foldShade
        const alpha = al * near
        // 景深（升起长阶）：离对焦的那一行（镜头对着的那一点）越远越虚；刚落下来的词也虚一点
        // 参考片 #3：镜头脚下那两行糊得厉害（十几二十像素），远处的新行清楚
        const blurOf = (v) => (dof > 0 ? clamp(Math.abs(v[3] / dCam - 1) * 8 * dof, 0, 6) : 0) + dropBlur
        for (const v of [a, b, cc, b, d, cc]) verts.push(v[0], v[1], v[2], v[3], v[4], v[5], shade, alpha, blurOf(v))
      }
      if (!verts.length) return
      gl.bindTexture(gl.TEXTURE_2D, T.tex)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW)
      gl.drawArrays(gl.TRIANGLES, 0, verts.length / 9)
    }
    function render(t, st) {
      // 换块了：上一块的贴图放掉
      if (st.seg !== liveSeg) {
        for (const [i, e] of cache) {
          const w = sheet.words.find((x) => x.i === i)
          if (!w || w.seg !== st.seg) {
            gl.deleteTexture(e.tex)
            cache.delete(i)
          }
        }
        liveSeg = st.seg
      }
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      const cx0 = DW / 2
      const cy0 = DH / 2
      const dCam = focalOf(sheet) / Math.max(1e-6, st.s)
      const nearZ = dCam * 0.02
      const seg = sheet.segs[st.seg]
      const folds = seg && Array.isArray(seg.folds) ? seg.folds.map((f) => ({ f, phi: (foldAngleOf(f, t) * Math.PI) / 180 })).filter((x) => x.phi > 1e-4) : []
      const live = []
      for (const wd of sheet.words) {
        if (wd.seg !== st.seg || wd.at > t + 1e-9) continue
        const fl = folds.filter((x) => x.f.words.includes(wd.i))
        live.push({ wd, fl, foldMax: fl.reduce((a, x) => Math.max(a, x.phi), 0), entering: t - wd.at < enterSec(sheet, wd) ? 1 : 0 })
      }
      // 折到纸后面的先画，正在进场的最后画（翻开的那张在最前面）
      live.sort((a, b) => b.foldMax - a.foldMax || a.entering - b.entering || a.wd.at - b.wd.at)
      for (const it of live) drawOne(it, t, st, cx0, cy0, dCam, nearZ)
      return cv
    }
    return { canvas: cv, render }
  }

  // ── WebGL 后处理：透视倾斜 + 桶形畸变 + 色差 ─────────────────────

  function makePost(gl, W, H, OS) {
    const vs = 'attribute vec2 a;varying vec2 v;void main(){v=a*0.5+0.5;gl_Position=vec4(a,0.0,1.0);}'
    const fs = [
      'precision highp float;',
      'uniform sampler2D u_tex;uniform vec2 u_res;uniform float u_os;uniform float u_k;uniform float u_ca;uniform mat3 u_h;uniform vec4 u_bg;',
      'varying vec2 v;',
      'vec2 mapUv(vec2 uv,float kk){',
      '  float asp=u_res.x/u_res.y;',
      '  vec2 p=(uv-0.5)*vec2(asp,1.0);',
      '  float r2=dot(p,p);',
      '  p=p*(1.0+kk*r2);',
      '  vec3 q=u_h*vec3(p,1.0);',
      '  p=q.xy/q.z;',
      '  return p/vec2(asp,1.0)/u_os+0.5;',
      '}',
      'vec4 tap(vec2 uv){',
      '  if(uv.x<0.0||uv.x>1.0||uv.y<0.0||uv.y>1.0) return u_bg;',
      // 贴图没翻（UNPACK_FLIP_Y 关）：t = 0 就是画布的第一行（顶上），和 uv 的「y 朝下」一致
      '  return texture2D(u_tex,uv);',
      '}',
      'uniform float u_vig;',
      'void main(){',
      '  vec2 uv=vec2(v.x,1.0-v.y);',
      '  vec4 g=tap(mapUv(uv,u_k));',
      '  vec4 c=g;',
      '  if(u_ca>0.00001){',
      '    vec4 r=tap(mapUv(uv,u_k+u_ca));',
      '    vec4 b=tap(mapUv(uv,u_k-u_ca));',
      '    c=vec4(r.r,g.g,b.b,max(g.a,max(r.a,b.a)));',
      '  }',
      // 暗角画在最后（输出画面上）：画在 2D 那张上会被透视 / 鱼眼拉歪，四周露出一圈没压暗的边
      '  float asp=u_res.x/u_res.y;',
      '  float d=length((uv-0.5)*vec2(asp,1.0))/length(vec2(asp*0.5,0.5));',
      '  c.rgb*=1.0-u_vig*smoothstep(0.35,1.0,d);',
      '  gl_FragColor=c;',
      '}'
    ].join('\n')
    const sh = (type, src) => {
      const s = gl.createShader(type)
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) warn(`动态文字：着色器编译失败 ${gl.getShaderInfoLog(s)}`)
      return s
    }
    const prog = gl.createProgram()
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs))
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs))
    gl.linkProgram(prog)
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'a')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    const U = (n) => gl.getUniformLocation(prog, n)
    const uRes = U('u_res')
    const uOs = U('u_os')
    const uK = U('u_k')
    const uCa = U('u_ca')
    const uH = U('u_h')
    const uBg = U('u_bg')
    const uTex = U('u_tex')
    const uVig = U('u_vig')
    gl.viewport(0, 0, W, H)
    /**
     * 输出点 → 原图点的单应：画面是一张绕**自己中心**转了 (tiltX, tiltY) 度的纸，放在针孔前一个焦距 f 处（以画面高为 1）。
     * 从眼睛射过输出点的那条线和纸面的交点，换成纸面上的坐标就是要取的点 —— 纸的中心永远落在画面中心（只斜、不平移）。
     * （以前写成了「相机转了这个角度」，等于整张画面平移出去大半个屏 —— 真机里旋转词块拉远露全貌那张整屏是黑的。）
     */
    const homography = (ax, ay) => {
      const f = 1.6
      const x = (ax * Math.PI) / 180
      const y = (ay * Math.PI) / 180
      const cx = Math.cos(x)
      const sx = Math.sin(x)
      const cy = Math.cos(y)
      const sy = Math.sin(y)
      // R = Ry · Rx：纸面的两条轴 ex / ey 和法线 n
      const ex = [cy, 0, -sy]
      const ey = [sy * sx, cx, cy * sx]
      const n = [sy * cx, -sx, cy * cx]
      // 交点在纸面上的坐标 = (f·n_z·e − f·e_z·n)·r / (n·r)，r = (px, py, f)
      const row = (e) => [f * n[2] * e[0] - f * e[2] * n[0], f * n[2] * e[1] - f * e[2] * n[1], f * n[2] * e[2] - f * e[2] * n[2]]
      const rx = row(ex)
      const ry = row(ey)
      const Hm = [
        [rx[0], rx[1], rx[2] * f],
        [ry[0], ry[1], ry[2] * f],
        [n[0], n[1], n[2] * f]
      ]
      // 列主序
      return new Float32Array([Hm[0][0], Hm[1][0], Hm[2][0], Hm[0][1], Hm[1][1], Hm[2][1], Hm[0][2], Hm[1][2], Hm[2][2]])
    }
    return {
      render(src, o) {
        gl.bindTexture(gl.TEXTURE_2D, tex)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src)
        gl.uniform1i(uTex, 0)
        gl.uniform2f(uRes, W, H)
        gl.uniform1f(uOs, OS)
        gl.uniform1f(uK, o.k)
        gl.uniform1f(uCa, o.ca)
        gl.uniformMatrix3fv(uH, false, homography(o.tiltX, o.tiltY))
        const bg = o.bg ? hex2rgb(o.bg) : [0, 0, 0]
        gl.uniform4f(uBg, bg[0] / 255, bg[1] / 255, bg[2] / 255, o.bg ? 1 : 0)
        gl.uniform1f(uVig, o.vignette || 0)
        gl.clearColor(0, 0, 0, 0)
        gl.clear(gl.COLOR_BUFFER_BIT)
        gl.drawArrays(gl.TRIANGLES, 0, 6)
      }
    }
  }

  window.MGKinetic = {
    mount,
    plan,
    cameraAt,
    layoutReport,
    sampleSetsOf,
    sfxPlan,
    screenBoxOf,
    project3D,
    focalOf,
    foldAngleOf,
    landOf,
    measureWord,
    setMeasure,
    splitLines,
    STYLES,
    STYLE_KEYS,
    THEMES,
    THEME_KEYS,
    FACES,
    FACE_KEYS,
    TUNNEL_F,
    TUNNEL_DZ
  }
})()
