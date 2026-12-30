/**
 * MGKit.collage —— Vox1 纸拼贴：纸底、撕边剪纸、照片贴纸、胶带、图钉、模切贴纸、半调网点、剪报标题、勒索信字、荧光笔、删除线、印章、长投影、翻页转场、12 fps 定格；
 * 第二版加了镜头（推 / 摇 / 怼 / 震 / 推进照片穿越）、七种转场、七种入场、手绘注释（圈 / 箭头 / 红线 / 涂黑 / 手写）、物件动画（扇开 / 洗牌 / 显影 / 数字）、摆位。依赖 GSAP。
 *
 *   <script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>
 *   <script src="kb-mg://lib/mg/kit/collage.js"></script>
 *
 * 主题（配色 / 字体 / 纸纹 / 动效力度一起换；之后的组件默认用它）：
 *   const th = C.use('vox-paper' | 'newsprint' | 'swiss' | 'punk-zine' | 'chinese-ink' | 'flat-space')，或 C.use({ red: '#d62828' }) 在当前主题上改几项
 *   th.paper 纸底 / th.paper2 浅纸 / th.ink 墨 / th.yellow / th.red / th.blue / th.orange / th.accent / th.font.head · body · hand
 * 舞台：const S = C.stage(parent?, { theme, grain: 1, vignette: true })   → { el, layer }：纸底 + 纸纹颗粒（固定种子）+ 暗角；内容放进 S.layer（颗粒压在内容上面）
 *   flat-space 主题是深色星空底（Kurzgesagt 风），没有纸纹
 * 剪纸 / 照片（x / y 是中心点，单位 px；返回的 el 直接用 GSAP 动，内容放 face / pic 里）：
 *   C.paper(parent, { x, y, w, h, color, edge: 'torn' | 'cut' | 'clean', sides: 'all' | 'tb' | 'lr' | 'top' | 'bottom' | 'left' | 'right', rotate, text, size, font, html, shadow: true })  → { el, face }
 *     撕边会露出一圈白色纸芯；text 支持 **词**（强调色）/ ==词==（荧光笔目标）/ ~~词~~（删除线目标）/ \n 换行
 *   C.torn(parent, { … })  同 paper，四边撕得更狠（碎纸片）
 *   C.photo(parent, { x, y, w, h, src: MG.asset('图'), border: 14, rotate, tape: 'top' | 'corners' | 'none', caption, halftone: false, duotone: ['#161513', '#ffd200'] })  → { el, pic }
 *     没有 src 画占位图；duotone = 双色调（暗部色, 亮部色）；halftone = 叠一层网点。**人脸照片别加半调 / 双色调**，只做白边贴纸
 *   C.tape(parent, { x, y, w: 170, h: 46, rotate, color })  半透明胶带（两端锯齿）；C.pin(parent, { x, y, color, size: 38 })  图钉
 *   C.sticker(parent, { x, y, text, shape: 'burst' | 'circle' | 'pill' | 'rect', size: 220, color, textColor, rotate, fontSize })  白边模切贴纸
 * 网点 / 质感：
 *   C.halftone(parent, { x, y, w, h, color, cell: 16, angle: 45, fade: 'left' | 'right' | 'top' | 'bottom' | 'radial' | 'none', min: 0, max: 1, opacity: 0.9, shape: 'rect' | 'circle' })
 *     网点面积按渐变分级（最大半径 0.62 × cell），一次画进 canvas（逐帧不重算）
 *   C.longShadow(元素, { angle: 45, length: 120, color, fade: true, kind: 'text' | 'box' })  长投影（Kurzgesagt 风的 45° 拖影）
 * 文字：
 *   C.headline(parent, '第一行\n第二行', { x, y, size: 96, color, strip: true, stripColor, invert: [1], rotate, align: 'left' | 'center' | 'right', font, edge: 'cut' | 'torn' })
 *     → { el, lines: [每行一个元素] }：剪报标题，每行贴在一条纸条上；invert 里的行号反色（墨底浅字）；逐行进场用 C.slide / C.slam(tl, h.lines)
 *   C.ransom(parent, '勒索信', { x, y, size: 88, rotate })  → { el, chars }：每个字一块不同颜色 / 字体 / 角度的剪报底
 *   C.highlight(tl, 目标, { at, duration: 0.45, color })  荧光笔从左往右划过（目标 = 元素 / 选择器，常用 '.c-mark'）；**一个场景只划一个词**
 *   C.strike(tl, 目标, { at, duration: 0.35, color, angle: -2.5 })  删除线（常用 '.c-cross'）
 * 印章：const st = C.stamp(parent, { x, y, text: '已核实', sub, color, size: 200, rotate: -12, shape: 'rect' | 'circle' })；st.slam(tl, { at })  从大砸下来（之前不显示）
 * 动作（力度三档：calm 稳 / punchy 默认 / max 夸张；主题带默认档，也可以每次传 level）：
 *   C.slam(tl, 目标, { at, level, stagger })  贴纸拍入：从大一点落定、略回弹，停住时保留一点歪斜
 *   C.drop(tl, 目标, { at, level, stagger })  从上方掉下来；C.slide(tl, 目标, { at, from: 'left' | 'right' | 'top' | 'bottom', level, stagger })  从画外滑进来
 *   C.peel(tl, 目标, { at, stagger })  撕下飞走（出场）
 *   C.pageSweep(tl, { at, duration: 0.8, dir: 'left' | 'right' | 'up' | 'down', color })  一张撕边纸扫过全屏；返回盖满全屏的时间点（在那一刻 tl.set 换内容）
 *   C.boil(目标, { fps: 12, px: 1.2, deg: 0.5 })  定格抖动：每 1/12 秒换一个固定的小偏移（手工拼贴的「活」感；主体动画照常平滑）
 *   C.stepped(时长, fps = 12)  → GSAP 缓动字符串 'steps(n)'：把一个补间量化成 12 fps 一拍一拍（背景、手绘元素用）
 *   这些函数都返回动作结束的时间点，可以直接接着排
 * 确定性：撕边、胶带、勒索信字、定格抖动的随机都来自 seed（不传就按调用顺序自动分配），同一份代码永远同一个样子；换 seed 换一套。
 *
 * ── 第二版：镜头 / 转场 / 入场 / 手绘注释 / 物件动画 / 摆位（都返回时间点，可以接着排）──
 * 镜头（推 S.layer；纸纹颗粒、暗角不跟着动）：const cam = C.camera(S)，动作按时间顺序写，下一记从上一记的落点接着走
 *   cam.focus(tl, 元素 | { x, y }, { at, zoom: 1.35, dur: 0.9, offset: [dx, dy] })  推 / 摇到一个东西，它的中心落到画面中心
 *   cam.push(tl, { at, to: 1.08, dur: 3 })  缓推（Ken Burns）；cam.pan(tl, { at, x, y, dur })  倍率不变摇到 layer 上一点
 *   cam.punch(tl, { at, amount: 0.06 })  重音上怼一下；cam.shake(tl, { at, amp: 10, dur: 0.32 })  冲击震动（印章砸下、东西落地）
 *   cam.through(tl, 照片, { at, dur: 0.55, from: 上一拍, to: 下一拍 })  推进照片里、在最快的那一刻换拍、从 1.25 倍落回全景；返回换拍时间
 *   cam.reset(tl, { at, dur: 0.8 })  回全景（dur: 0 = 直接跳，用在转场盖满的那一刻）
 * 转场（拍 = 铺满画面的一层 div；from / to 传了就自己换，返回盖满 / 换拍的时间点）：
 *   C.strips(tl, { at, n: 5, duration: 0.9, dir: 'left' | 'right' | 'up' | 'down', from, to })  几条撕边纸条错开着扫过
 *   C.tearOpen(tl, { at, duration: 1, dir: 'horizontal' | 'vertical', from, to })  两半撕纸合上、换拍、沿锯齿撕缝撕开
 *   C.scribble(tl, { at, duration: 0.9, color, from, to })  粗马克笔来回涂满、换拍、淡掉
 *   C.irisReveal(tl, 下一拍, { at, duration: 0.7, x, y, from })  从一点开一个撕边圆（带白色纸芯）长满画面
 *   C.slideOver(tl, 下一拍, { at, duration: 0.7, dir: 'right', from })  下一拍像新纸从一边盖上来
 *   C.pageFlip(tl, 上一拍, 下一拍, { at, duration: 0.9, dir: 'left' | 'right' })  剪贴簿 3D 翻页
 *   （irisReveal / slideOver / pageFlip 会给下一拍垫纸底 background，镜头要先 cam.reset 回全景）
 * 入场（建好时先藏好，到点出现）：
 *   C.stick(tl, 目标, { at, stagger })  一巴掌拍上墙、压扁一下贴住；C.flutter(tl, 目标, { at, duration: 1.4, sway: 70 })  纸片左右摆着飘落
 *   C.unfold(tl, 目标, { at, from: 'top' | 'bottom' | 'left' | 'right' })  折着的纸展开；C.cutIn(tl, 目标, { at, from: 'left' })  沿剪刀齿剪出来
 *   C.typeOn(tl, 目标, { at, cps: 14 })  打字机（保留 **强调** 等样式）；C.deal(tl, 一组, { at, from: { x, y }, stagger })  从牌堆一张张甩到位
 *   C.swing(tl, 目标, { at, amp: 22 })  挂在钉子上摆进来（吊牌、价签）
 * 手绘注释（画在目标所在的那一拍里，跟着那一拍隐藏）：
 *   C.circle(tl, 目标 | { x, y, w, h }, { at, color, width: 7 })  手画圈；C.underline(tl, 目标, { at, double: false })  手画下划线
 *   C.arrow(tl, 从, 到, { at, bend: 0.22 })  弯箭头（从边到边）；C.string(tl, 图钉A, 图钉B, { at, sag: 0.12 })  调查板红线
 *   C.redact(tl, 目标, { at })  黑条涂掉；const n = C.scrawl(parent, '手写字', { x, y, size: 54, rotate: -4 })；n.write(tl, { at })  手写批注
 * 物件动画：
 *   C.fan(tl, 一摞, { at, spread: 50, hold: 1, close: true })  捏着下沿扇开（close:false 不收）；C.shuffle(tl, 一摞, { at, every: 0.9 })  洗牌
 *   C.develop(tl, photo.pic, { at, duration: 1.4 })  照片显影；C.counter(tl, 元素, { at, from, to, suffix, zh })  数字滚动（贴纸给 sticker.label）
 *   C.wobble(tl, 目标, { at, amp: 4 })  纸片被碰一下抖几下
 * 摆位：C.layout('pinboard' | 'scatter' | 'grid' | 'row' | 'column' | 'fan' | 'circle', n, { area: { x, y, w, h }, seed, tilt: 6 })  → [{ x, y, rotate }]
 * 外框：C.boxOf(元素, 相对的容器)  → { x, y, w, h, cx, cy }（静止位置，不算 GSAP 位移）
 * 完整示例：examples/collage-vox-investigation.html（调查板 → 推进照片 → 档案 → 撕开 → 数字 → 纸条 → 结论）
 *
 * ── 第三版：抠像合成 / 屏幕效果 / 字的出法（22 条 Vox / EarnEdits 参考片逐帧看出来的）──
 * 抠像图用 cutout_asset 先抠好入库（AI 抠像 / SAM 自定义抠像；破框 / 字插在人后要 trim:false，和原图一样大），assets 里引用：
 *   C.layered(parent, { x, y, w, h, src: 原图, front: 抠像, text: 'GUCCI', size: 200, color, face: 'fill' | 'outline', textY: 0.32, border })  → { el, back, text, front }
 *     字插在人后：原照片 → 大字 → 抠出来的人，人挡住字的一截（text 用 C.slam / C.scramble 出，front 也能单独动）
 *   C.popOut(parent, { x, y, size: 420, src: 原图, front: 抠像, ring, ringWidth: 6, plate, mode: 'top' | 'all', scale: 1 })  → { el, disc, ring, front }
 *     破框：圆里放照片、圆线一圈，抠出来的人头和肩膀伸出圆框（x / y 是圆心）
 *   const c = C.contour(parent, { x, y, w, h, src: 抠像, colors: [红, 白], width: 22, rings: 7, wobble: 1 })；c.play(tl, { at, duration, speed: 0.6 })
 *     沿轮廓一圈圈往外扩的同心环（巴菲特那条），play 让环往外流、边轻轻扭
 *   C.keepColor(img 或 photo.pic, { color: th.red, tol: 0.09 })  黑白照片里只留一种颜色（法拉利只有车是红的）→ Promise
 * 屏幕效果：
 *   C.flash(tl, { at, kind: 'negative' | 'white' | 'black' | 'tv', frames: 2 })  切点上 1–3 帧：去色反相（闪回）/ 白闪 / 黑一下 / 老电视雪花换台
 *   const g = C.gobo(S.el 或一拍, { angle: -28, count: 4, strength: 0.2 })；g.drift(tl, { at, duration })  窗格 / 百叶窗光影斜压在画面上、慢慢走（strength 0.12–0.3，别压过内容）
 *   负片闪放在离开的那一拍最后两帧：C.flash(tl, { at: 换拍时间 - 2 / 30, kind: 'negative' })
 * 字：
 *   C.scramble(tl, 目标, { at, duration: 0.6, flicker: true })  字母乱序拼出（每个字先闪一帧别的字母）
 *   C.writeOn(tl, 目标, { at, duration: 0.9, feather: 0.08, dir: 'right' })  签名一样写出来（软边扫过，什么元素都能用）
 * 物件：
 *   C.postage(parent, { x, y, w, h, src, brand, caption, value, perf: 9 })  → { el, pic }  齿孔邮票
 *   const f = C.wave(parent, { x, y, w, h, src, strips: 28 })；f.play(tl, { at, duration, amp: 0.05, waves: 1.6, pin: 'left' })  旗子 / 布 / 海报飘（竖条正弦错开）
 *   C.tilt(tl, 目标, { at, from: { x: 28, y: -18 }, x: 0, y: 0, duration: 1.2 })  卡片 / 屏幕 3D 后仰侧转、慢慢转正
 * 完整示例：examples/collage-vox-layers.html（字插在人后 → 破框 → 同心环 → 只留红色 → 负片闪 → 邮票 → 飘动的旗 → 乱序拼字）
 */
; (function () {
  'use strict'
  const K = (window.MGKit = window.MGKit || {})
  const G = () => {
    if (!window.gsap) throw new Error('MGKit.collage 要先引入 GSAP：<script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>')
    return window.gsap
  }
  const warn = (m) => (window.MG && MG.warn ? MG.warn(m) : console.warn(m))
  const W = () => (window.MG && MG.config ? MG.config.width : window.innerWidth || 1920)
  const H = () => (window.MG && MG.config ? MG.config.height : window.innerHeight || 1080)
  /** 内部的「设计常数」（投影偏移、撕边振幅）按 1080 短边给，换画幅等比；用户给的尺寸一律是 px 原值 */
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
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
  const div = (css, parent, html) => {
    const d = document.createElement('div')
    if (css) Object.assign(d.style, css)
    if (html !== undefined) d.innerHTML = html
    if (parent) parent.appendChild(d)
    return d
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  /** 行内标记：**词** = 强调色；==词== = 荧光笔目标 .c-mark；~~词~~ = 删除线目标 .c-cross；\n = 换行 */
  const inline = (s) =>
    esc(s)
      .replace(/\*\*(.+?)\*\*/g, '<span class="c-em">$1</span>')
      .replace(/==(.+?)==/g, '<span class="c-mark">$1</span>')
      .replace(/~~(.+?)~~/g, '<span class="c-cross">$1</span>')
      .replace(/\n/g, '<br>')
  const px = (v) => `${Number(v).toFixed(1)}px`

  // ── 确定性随机 ──────────────────────────────────────────────────────
  function mulberry32(seed) {
    let a = seed >>> 0
    return function random() {
      a = (a + 0x6d2b79f5) | 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }
  let calls = 0
  const baseSeed = () => (window.MG && MG.config && Number.isFinite(Number(MG.config.seed)) ? Number(MG.config.seed) : 7)
  /** 不传 seed 就按调用顺序分配：同一份代码每次都拿到同一串 seed */
  const seedOf = (s) =>
    s !== undefined && s !== null && s !== '' && Number.isFinite(Number(s)) ? Number(s) >>> 0 : (Math.imul(baseSeed() >>> 0, 2654435761) + (calls += 1) * 40503) >>> 0
  const rng = (s) => mulberry32(seedOf(s))

  // ── 主题 ────────────────────────────────────────────────────────────
  const SANS = '"Noto Sans SC","Source Han Sans SC","Microsoft YaHei","PingFang SC",sans-serif'
  const SERIF = '"Noto Serif SC","Source Han Serif SC","SimSun","Songti SC",serif'
  const HAND = '"LXGW WenKai","Ma Shan Zheng","KaiTi","STKaiti",serif'
  const BRUSH = '"Ma Shan Zheng","KaiTi","STKaiti",serif'
  const ROUND = '"ZCOOL QingKe HuangYou","Noto Sans SC","Microsoft YaHei",sans-serif'
  const DISPLAY = '"Bahnschrift","Oswald","Impact","Noto Sans SC","Microsoft YaHei",sans-serif'
  const THEMES = {
    // 取值来自 Vox 风格的开源复刻（Cele-san/vox-style-animation，MIT）：米纸 + 墨 + 荧光黄 / 红 / 钴蓝，硬投影 16%
    'vox-paper': {
      name: 'vox-paper', dark: false, paper: '#f2ecdf', paper2: '#fbf8f1', core: '#fffdf8', ink: '#161513',
      yellow: '#ffd200', red: '#e5483f', blue: '#2f5fe8', orange: '#f26a1b', accent: '#ffd200',
      shadow: 'rgba(22,21,19,.16)', tape: 'rgba(246,236,204,.78)', grain: 0.55, motion: 'punchy',
      font: { head: SANS, body: SANS, hand: HAND }
    },
    newsprint: {
      name: 'newsprint', dark: false, paper: '#e8e2d2', paper2: '#f3efe4', core: '#fbf9f2', ink: '#1b1b1b',
      yellow: '#f2d14b', red: '#c8102e', blue: '#1f3a93', orange: '#d9822b', accent: '#c8102e',
      shadow: 'rgba(0,0,0,.18)', tape: 'rgba(240,232,210,.8)', grain: 0.7, motion: 'calm',
      font: { head: SERIF, body: SERIF, hand: HAND }
    },
    swiss: {
      name: 'swiss', dark: false, paper: '#f4f1ea', paper2: '#ffffff', core: '#ffffff', ink: '#111111',
      yellow: '#ffcc00', red: '#e3000f', blue: '#0057b8', orange: '#ff6a00', accent: '#e3000f',
      shadow: 'rgba(0,0,0,.12)', tape: 'rgba(235,235,230,.8)', grain: 0.2, motion: 'calm',
      font: { head: SANS, body: SANS, hand: SANS }
    },
    'punk-zine': {
      name: 'punk-zine', dark: false, paper: '#f5f0e6', paper2: '#ffffff', core: '#ffffff', ink: '#0d0d0d',
      yellow: '#ffe600', red: '#ff2d55', blue: '#1f6bff', orange: '#ff7a00', accent: '#ff2d95', pink: '#ff2d95', green: '#2bff88',
      shadow: 'rgba(0,0,0,.24)', tape: 'rgba(255,250,220,.72)', grain: 0.9, motion: 'max',
      font: { head: SANS, body: SANS, hand: HAND }
    },
    'chinese-ink': {
      name: 'chinese-ink', dark: false, paper: '#f3ecdc', paper2: '#faf6ec', core: '#fffcf4', ink: '#1d1a17',
      yellow: '#e0b44c', red: '#b8261f', blue: '#2f5d62', orange: '#c46a2f', accent: '#b8261f',
      shadow: 'rgba(29,26,23,.14)', tape: 'rgba(236,226,200,.75)', grain: 0.65, motion: 'calm',
      font: { head: BRUSH, body: SERIF, hand: BRUSH }
    },
    // Kurzgesagt 风：深蓝紫底 + 高饱和霓虹色 + 长投影，没有纸纹
    'flat-space': {
      name: 'flat-space', dark: true, paper: '#161a3a', paper2: '#262d63', core: '#3a4280', ink: '#f5f3ff',
      yellow: '#ffd166', red: '#ff5c8a', blue: '#4cc9f0', orange: '#ff9f43', accent: '#ffd166', purple: '#7b61ff',
      shadow: 'rgba(0,0,0,.32)', tape: 'rgba(255,255,255,.28)', grain: 0, motion: 'punchy',
      font: { head: ROUND, body: SANS, hand: ROUND }
    }
  }
  let current = 'vox-paper'
  const themeOf = (t) => (t && typeof t === 'object' ? Object.assign({}, THEMES[current], t) : THEMES[t] || THEMES[current])
  function use(name) {
    if (name && typeof name === 'object') {
      THEMES.custom = Object.assign({}, THEMES[current], name, { name: 'custom' })
      current = 'custom'
    } else if (name && THEMES[name]) current = name
    else if (name) warn(`MGKit.collage 没有主题「${name}」，可选：${Object.keys(THEMES).filter((k) => k !== 'custom').join(' / ')}`)
    return THEMES[current]
  }

  // ── 力度档 ──────────────────────────────────────────────────────────
  // 贴纸拍入：放大 1.15 → 1（back.out 回弹）；student-kit 更夸张 back.out(2.2)、stagger 0.08–0.14
  const LEVELS = {
    calm: { dur: 0.62, ease: 'power3.out', over: 1.06, rot: 0.4, stagger: 0.14, dist: 36, drop: 'power3.out', slide: 'power3.out' },
    punchy: { dur: 0.52, ease: 'back.out(1.7)', over: 1.15, rot: 0.6, stagger: 0.1, dist: 64, drop: 'back.out(1.5)', slide: 'back.out(1.2)' },
    max: { dur: 0.46, ease: 'back.out(2.4)', over: 1.28, rot: 0.8, stagger: 0.08, dist: 110, drop: 'bounce.out', slide: 'back.out(1.8)' }
  }
  const levelOf = (o) => LEVELS[(o && o.level) || themeOf(o && o.theme).motion] || LEVELS.punchy

  // ── 样式 ────────────────────────────────────────────────────────────
  let styled = false
  function ensureCss() {
    if (styled) return
    styled = true
    const s = document.createElement('style')
    s.textContent = [
      '.c-em{color:var(--c-em,#e5483f)}',
      '.c-mark,.c-cross{position:relative;z-index:0;display:inline-block}',
      '.c-hl{position:absolute;left:-.08em;right:-.08em;top:.44em;bottom:-.03em;z-index:-1;transform-origin:0 50%;border-radius:.06em;pointer-events:none;display:block}',
      '.c-strike{position:absolute;left:-.06em;right:-.06em;top:50%;height:.1em;margin-top:-.05em;z-index:1;transform-origin:0 50%;border-radius:.05em;pointer-events:none;display:block}'
    ].join('\n')
    document.head.appendChild(s)
  }

  // ── 撕边 / 剪刀边 ───────────────────────────────────────────────────
  function sidesOf(spec) {
    const all = { top: true, right: true, bottom: true, left: true }
    const none = { top: false, right: false, bottom: false, left: false }
    if (!spec || spec === 'all') return all
    if (spec === 'none') return none
    if (spec === 'tb') return { top: true, right: false, bottom: true, left: false }
    if (spec === 'lr') return { top: false, right: true, bottom: false, left: true }
    const names = Array.isArray(spec) ? spec : String(spec).split(/[\s,|]+/)
    const out = Object.assign({}, none)
    for (const n of names) if (n in out) out[n] = true
    return out
  }
  /**
   * 沿边往里收的锯齿折线 → clip-path polygon()。坐标用「百分比 + px」混写（calc），
   * 元素实际尺寸未知（字体还没加载完、文字撑开）时也画得对；nx / ny = 上下边 / 左右边各分几段。
   */
  function edgePath(o, rnd) {
    const sides = sidesOf(o.sides)
    const amp = o.amp || 0
    const inset = o.inset || 0
    const pts = []
    const off = (on) => (on ? inset + amp * (0.15 + 0.85 * rnd()) : inset)
    const walk = (on, n, fn) => {
      const m = on ? Math.max(2, Math.round(n)) : 1
      for (let i = 0; i <= m; i += 1) {
        // 端点不抖，中间点沿边方向错开一点，锯齿就不是等距的
        const j = i === 0 || i === m ? 0 : (rnd() - 0.5) * (0.7 / m)
        fn(clamp01(i / m + j) * 100, off(on))
      }
    }
    const nx = o.nx || 16
    const ny = o.ny || 10
    walk(sides.top, nx, (p, d) => pts.push(`${p.toFixed(2)}% ${d.toFixed(1)}px`))
    walk(sides.right, ny, (p, d) => pts.push(`calc(100% - ${d.toFixed(1)}px) ${p.toFixed(2)}%`))
    walk(sides.bottom, nx, (p, d) => pts.push(`${(100 - p).toFixed(2)}% calc(100% - ${d.toFixed(1)}px)`))
    walk(sides.left, ny, (p, d) => pts.push(`${d.toFixed(1)}px ${(100 - p).toFixed(2)}%`))
    return `polygon(${pts.join(',')})`
  }
  const hardShadow = (th, k, scale = 1) => `drop-shadow(${px(10 * k * scale)} ${px(12 * k * scale)} 0 ${th.shadow})`
  /** 定位：left / top 是中心点，xPercent / yPercent 居中（尺寸由内容撑开也居中），x / y 留给动画 */
  const center = (el, o) => G().set(el, { xPercent: -50, yPercent: -50, rotation: Number(o.rotate) || 0 })

  // ── 舞台 ────────────────────────────────────────────────────────────
  function grainCanvas(parent, w, h, seed, amount, dark) {
    const cw = Math.max(2, Math.ceil(w / 2))
    const ch = Math.max(2, Math.ceil(h / 2))
    const c = document.createElement('canvas')
    c.width = cw
    c.height = ch
    Object.assign(c.style, { position: 'absolute', left: '0', top: '0', width: `${w}px`, height: `${h}px`, pointerEvents: 'none', mixBlendMode: dark ? 'screen' : 'multiply', opacity: String(clamp01(amount)) })
    c.className = 'c-grain'
    const ctx = c.getContext('2d')
    const r = mulberry32(seed)
    ctx.fillStyle = dark ? '#000' : '#fff'
    ctx.fillRect(0, 0, cw, ch)
    // 低频斑驳（纸张吸墨不匀）
    for (let i = 0; i < 14; i += 1) {
      const x = r() * cw
      const y = r() * ch
      const rad = (0.12 + r() * 0.3) * Math.max(cw, ch)
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad)
      g.addColorStop(0, dark ? 'rgba(255,255,255,.05)' : 'rgba(120,96,60,.07)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, cw, ch)
    }
    // 细颗粒：大部分接近白（乘法下几乎不变色），少量偏暗的纤维点
    const img = ctx.getImageData(0, 0, cw, ch)
    const d = img.data
    for (let i = 0; i < d.length; i += 4) {
      const n = r()
      const k = n * n * n
      if (dark) {
        const v = k * 90
        d[i] = Math.min(255, d[i] + v)
        d[i + 1] = Math.min(255, d[i + 1] + v)
        d[i + 2] = Math.min(255, d[i + 2] + v)
      } else {
        const v = k * 110
        d[i] = Math.max(0, d[i] - v)
        d[i + 1] = Math.max(0, d[i + 1] - v * 1.04)
        d[i + 2] = Math.max(0, d[i + 2] - v * 1.12)
      }
    }
    ctx.putImageData(img, 0, 0)
    parent.appendChild(c)
    return c
  }
  function starCanvas(parent, w, h, seed, th) {
    const c = document.createElement('canvas')
    c.width = Math.ceil(w)
    c.height = Math.ceil(h)
    Object.assign(c.style, { position: 'absolute', left: '0', top: '0', width: `${w}px`, height: `${h}px`, pointerEvents: 'none' })
    const ctx = c.getContext('2d')
    const r = mulberry32(seed)
    const blobs = [th.purple || th.blue, th.blue, th.red]
    for (let i = 0; i < 3; i += 1) {
      const x = r() * w
      const y = r() * h
      const rad = (0.25 + r() * 0.25) * Math.max(w, h)
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad)
      g.addColorStop(0, `${blobs[i]}26`)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
    }
    const n = Math.round((w * h) / 9000)
    for (let i = 0; i < n; i += 1) {
      const x = r() * w
      const y = r() * h
      const s = r()
      ctx.globalAlpha = 0.25 + s * 0.75
      ctx.fillStyle = s > 0.92 ? th.yellow : '#ffffff'
      ctx.beginPath()
      ctx.arc(x, y, 0.6 + s * s * 2.2, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    parent.appendChild(c)
    return c
  }
  function stage(parent, opts) {
    const o0 = opts || {}
    if (typeof o0.theme === 'string') use(o0.theme)
    const th = themeOf(o0.theme && typeof o0.theme === 'object' ? o0.theme : undefined)
    const o = Object.assign({ grain: 1, vignette: true, stars: th.dark, seed: undefined }, o0)
    const w = W()
    const h = H()
    const seed = seedOf(o.seed)
    const el = div({ position: 'absolute', left: '0', top: '0', width: `${w}px`, height: `${h}px`, overflow: 'hidden', background: th.dark ? `radial-gradient(120% 95% at 50% 38%, ${th.paper2} 0%, ${th.paper} 72%)` : th.paper }, host(parent))
    el.className = 'c-stage'
    el.style.setProperty('--c-em', th.red)
    if (o.stars) starCanvas(el, w, h, seed ^ 0x5bd1e995, th)
    const layer = div({ position: 'absolute', left: '0', top: '0', width: `${w}px`, height: `${h}px` }, el)
    layer.className = 'c-layer'
    if (th.grain > 0 && o.grain > 0) grainCanvas(el, w, h, seed, th.grain * o.grain, th.dark)
    if (o.vignette) {
      div({ position: 'absolute', left: '0', top: '0', width: `${w}px`, height: `${h}px`, pointerEvents: 'none', background: th.dark ? 'radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 50%, rgba(0,0,0,.5) 100%)' : 'radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 58%, rgba(70,48,20,.2) 100%)' }, el)
    }
    return { el, layer, theme: th }
  }

  // ── 剪纸 ────────────────────────────────────────────────────────────
  function paper(parent, opts) {
    ensureCss()
    const th = themeOf(opts && opts.theme)
    const o = Object.assign(
      { x: W() / 2, y: H() / 2, w: 520, h: 300, color: th.paper2, edge: 'torn', sides: 'all', rotate: 0, shadow: true, core: undefined, padding: 28, seed: undefined, html: undefined, text: undefined, textColor: th.ink, font: th.font.head, size: 44, weight: 900, align: 'center', rough: 1 },
      opts
    )
    const rnd = rng(o.seed)
    const k = U()
    const torn = o.edge === 'torn'
    const cut = o.edge === 'cut'
    const amp = (torn ? 6 : cut ? 1.6 : 0) * k * o.rough
    const step = (torn ? 13 : 70) * k
    const el = div({ position: 'absolute', left: `${o.x}px`, top: `${o.y}px`, width: `${o.w}px`, height: `${o.h}px` }, host(parent))
    el.className = 'c-paper'
    if (o.shadow) el.style.filter = hardShadow(th, k)
    const seg = { nx: o.w / step, ny: o.h / step }
    if (torn && o.core !== false) {
      // 撕开的纸边露出一圈白色纸芯：外层纸芯、里层本色，两层锯齿各自随机
      div({ position: 'absolute', inset: '0', background: o.core || th.core, clipPath: edgePath(Object.assign({ sides: o.sides, amp, inset: 0 }, seg), rnd) }, el)
    }
    const face = div(
      {
        position: 'absolute',
        inset: '0',
        background: o.color,
        clipPath: amp > 0 ? edgePath(Object.assign({ sides: o.sides, amp: amp * 0.9, inset: torn ? 2.4 * k * o.rough : 0 }, seg), rnd) : 'none',
        display: 'flex',
        flexDirection: 'column',
        alignItems: o.align === 'left' ? 'flex-start' : o.align === 'right' ? 'flex-end' : 'center',
        justifyContent: 'center',
        boxSizing: 'border-box',
        padding: `${o.padding}px`,
        color: o.textColor,
        fontFamily: o.font,
        fontWeight: String(o.weight),
        fontSize: `${o.size}px`,
        lineHeight: '1.22',
        textAlign: o.align,
        overflow: 'hidden'
      },
      el
    )
    face.className = 'c-face'
    face.style.setProperty('--c-em', th.red)
    if (o.html !== undefined || o.text !== undefined) {
      // 内容包一层：否则文字和 <span> 会变成 flex 的几个子项、被竖着排开
      const inner = div({ maxWidth: '100%' }, face)
      inner.className = 'c-text'
      inner.innerHTML = o.html !== undefined ? o.html : inline(o.text)
    }
    center(el, o)
    return { el, face }
  }
  const torn = (parent, opts) => paper(parent, Object.assign({ edge: 'torn', sides: 'all', rough: 1.7 }, opts))

  // ── 照片 ────────────────────────────────────────────────────────────
  const duoCache = new Map()
  let defs = null
  function svgDefs() {
    if (defs) return defs
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('width', '0')
    svg.setAttribute('height', '0')
    svg.style.position = 'absolute'
    svg.innerHTML = '<defs></defs>'
    document.body.appendChild(svg)
    defs = svg.querySelector('defs')
    return defs
  }
  function rgb01(color) {
    const probe = document.createElement('i')
    probe.style.color = color
    document.body.appendChild(probe)
    const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(getComputedStyle(probe).color) || [0, 0, 0, 0]
    probe.remove()
    return [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255]
  }
  /** 双色调滤镜：先转亮度，再把 0..1 映射到（暗部色 → 亮部色） */
  function duotone(dark, light) {
    const key = `${dark}|${light}`
    if (duoCache.has(key)) return duoCache.get(key)
    const id = `c-duo-${duoCache.size + 1}`
    const a = rgb01(dark)
    const b = rgb01(light)
    const f = document.createElementNS('http://www.w3.org/2000/svg', 'filter')
    f.setAttribute('id', id)
    f.setAttribute('color-interpolation-filters', 'sRGB')
    f.innerHTML =
      '<feColorMatrix type="matrix" values="0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0 0 0 1 0"/>' +
      `<feComponentTransfer><feFuncR type="table" tableValues="${a[0].toFixed(3)} ${b[0].toFixed(3)}"/><feFuncG type="table" tableValues="${a[1].toFixed(3)} ${b[1].toFixed(3)}"/><feFuncB type="table" tableValues="${a[2].toFixed(3)} ${b[2].toFixed(3)}"/></feComponentTransfer>`
    svgDefs().appendChild(f)
    duoCache.set(key, id)
    return id
  }
  function photo(parent, opts) {
    ensureCss()
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ x: W() / 2, y: H() / 2, w: 460, h: 340, src: '', border: 14, rotate: 0, tape: 'top', caption: '', halftone: false, duotone: null, shadow: true, fit: 'cover', frame: th.dark ? '#f5f3ff' : '#fdfcf8', seed: undefined }, opts)
    const rnd = rng(o.seed)
    const k = U()
    const b = o.border
    const capH = o.caption ? Math.round(Math.max(44 * U(), b * 3.6)) : 0
    const fw = o.w + b * 2
    const fh = o.h + b * 2 + capH
    const el = div({ position: 'absolute', left: `${o.x}px`, top: `${o.y}px`, width: `${fw}px`, height: `${fh}px`, background: o.frame, boxSizing: 'border-box', padding: `${b}px`, borderRadius: px(2 * k) }, host(parent))
    el.className = 'c-photo'
    if (o.shadow) el.style.filter = hardShadow(th, k)
    const pic = div({ position: 'relative', width: `${o.w}px`, height: `${o.h}px`, overflow: 'hidden', background: th.dark ? '#2e3566' : '#d8d0bf' }, el)
    if (o.src) {
      const img = document.createElement('img')
      img.src = o.src
      Object.assign(img.style, { width: '100%', height: '100%', objectFit: o.fit, display: 'block' })
      if (o.duotone) img.style.filter = `url(#${duotone(o.duotone[0] || th.ink, o.duotone[1] || th.yellow)})`
      else if (o.halftone) img.style.filter = 'grayscale(1) contrast(1.18)'
      pic.appendChild(img)
    } else {
      // 占位：远山 + 太阳（用户没给图时也有画面，提醒去 MG.asset 换真图）
      pic.innerHTML = `<svg width="100%" height="100%" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice"><rect width="400" height="300" fill="${th.dark ? '#2e3566' : '#cfc6b3'}"/><circle cx="300" cy="92" r="38" fill="${th.yellow}"/><path d="M0 250 L110 130 L190 210 L260 150 L400 262 L400 300 L0 300 Z" fill="${th.dark ? '#4a5396' : '#9d9280'}"/><path d="M0 300 L0 262 L90 200 L170 262 L240 222 L330 280 L400 250 L400 300 Z" fill="${th.dark ? '#5d68b8' : '#7b715f'}"/></svg>`
    }
    if (o.halftone) halftone(pic, { x: o.w / 2, y: o.h / 2, w: o.w, h: o.h, color: th.ink, cell: 8, fade: 'none', max: 0.5, opacity: 0.35, theme: th })
    if (o.caption) {
      div({ position: 'absolute', left: '0', right: '0', bottom: '0', height: `${capH + b * 0.4}px`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: th.font.hand, fontWeight: '700', fontSize: `${Math.round(capH * 0.58)}px`, color: '#161513' }, el, inline(o.caption))
    }
    if (o.tape === 'top') tape(el, { x: fw / 2, y: 2, w: Math.max(90, o.w * 0.36), h: Math.max(30, 44 * k), rotate: (rnd() - 0.5) * 9, theme: th, seed: Math.floor(rnd() * 1e9) })
    else if (o.tape === 'corners') {
      const tw = Math.max(80, o.w * 0.26)
      tape(el, { x: tw * 0.28, y: tw * 0.1, w: tw, h: Math.max(28, 40 * k), rotate: -38 - rnd() * 6, theme: th, seed: Math.floor(rnd() * 1e9) })
      tape(el, { x: fw - tw * 0.28, y: tw * 0.1, w: tw, h: Math.max(28, 40 * k), rotate: 38 + rnd() * 6, theme: th, seed: Math.floor(rnd() * 1e9) })
    }
    center(el, o)
    return { el, pic }
  }

  // ── 胶带 / 图钉 / 贴纸 ─────────────────────────────────────────────
  function tape(parent, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ x: W() / 2, y: H() / 2, w: 170, h: 46, rotate: 0, color: th.tape, seed: undefined }, opts)
    const rnd = rng(o.seed)
    const k = U()
    const el = div(
      {
        position: 'absolute',
        left: `${o.x}px`,
        top: `${o.y}px`,
        width: `${o.w}px`,
        height: `${o.h}px`,
        background: `linear-gradient(180deg, rgba(255,255,255,.34), rgba(255,255,255,0) 45%, rgba(0,0,0,.06)), ${o.color}`,
        clipPath: edgePath({ sides: 'lr', amp: 4.5 * k, inset: 0, nx: 1, ny: Math.max(4, o.h / (5 * k)) }, rnd)
      },
      host(parent)
    )
    el.className = 'c-tape'
    center(el, o)
    return { el }
  }
  function pin(parent, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ x: W() / 2, y: H() / 2, color: th.red, size: 38 }, opts)
    const s = o.size
    const el = div({ position: 'absolute', left: `${o.x}px`, top: `${o.y}px`, width: `${s}px`, height: `${s * 1.25}px` }, host(parent))
    el.className = 'c-pin'
    el.innerHTML = `<svg width="${s}" height="${s * 1.25}" viewBox="0 0 40 50"><ellipse cx="25" cy="45" rx="7.5" ry="2.6" fill="rgba(0,0,0,.28)"/><path d="M20 27 L24 44" stroke="#8b8b8b" stroke-width="2.4" stroke-linecap="round"/><circle cx="20" cy="17" r="13.5" fill="${o.color}"/><circle cx="20" cy="17" r="13.5" fill="none" stroke="rgba(0,0,0,.22)" stroke-width="2"/><circle cx="15" cy="12" r="4.2" fill="rgba(255,255,255,.6)"/></svg>`
    G().set(el, { xPercent: -50, yPercent: -34 })
    return { el }
  }
  function sticker(parent, opts) {
    ensureCss()
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ x: W() / 2, y: H() / 2, text: 'NEW', shape: 'burst', size: 220, color: th.yellow, textColor: th.ink, rotate: -8, rim: 8, font: th.font.head, fontSize: null, points: 14, seed: undefined }, opts)
    const rnd = rng(o.seed)
    const k = U()
    const s = o.size
    const h = o.shape === 'pill' ? Math.round(s * 0.42) : o.shape === 'rect' ? Math.round(s * 0.62) : s
    const rim = o.rim * k
    const el = div({ position: 'absolute', left: `${o.x}px`, top: `${o.y}px`, width: `${s}px`, height: `${h}px` }, host(parent))
    el.className = 'c-sticker'
    el.style.filter = hardShadow(th, k, 0.8)
    let shape = ''
    if (o.shape === 'circle') shape = `<circle cx="${s / 2}" cy="${h / 2}" r="${s / 2 - rim}"/>`
    else if (o.shape === 'pill') shape = `<rect x="${rim}" y="${rim}" width="${s - rim * 2}" height="${h - rim * 2}" rx="${(h - rim * 2) / 2}"/>`
    else if (o.shape === 'rect') shape = `<rect x="${rim}" y="${rim}" width="${s - rim * 2}" height="${h - rim * 2}" rx="${10 * k}"/>`
    else {
      const n = Math.max(6, Math.round(o.points)) * 2
      const R = s / 2 - rim
      const pts = []
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2
        const r = i % 2 === 0 ? R * (0.96 + rnd() * 0.04) : R * (0.8 + rnd() * 0.04)
        pts.push(`${(s / 2 + Math.cos(a) * r).toFixed(1)},${(h / 2 + Math.sin(a) * r).toFixed(1)}`)
      }
      shape = `<polygon points="${pts.join(' ')}"/>`
    }
    el.innerHTML =
      `<svg width="${s}" height="${h}" viewBox="0 0 ${s} ${h}" style="position:absolute;left:0;top:0;overflow:visible">` +
      `<g fill="#ffffff" stroke="#ffffff" stroke-width="${rim * 2}" stroke-linejoin="round">${shape}</g><g fill="${o.color}">${shape}</g></svg>`
    const wide = o.shape === 'pill' || o.shape === 'rect'
    const padX = s * (wide ? 0.1 : 0.14)
    // 按字数估一个装得下的字号（中文 1em、其它约 0.58em）：胶囊 / 矩形一行放下，圆 / 爆炸形最多两行
    const plain = String(o.text).replace(/\*\*|==|~~/g, '')
    const longest = Math.max(1, ...plain.split('\n').map((line) => [...line].reduce((n, ch) => n + (/[\u2e80-\u9fff\uff00-\uffef]/.test(ch) ? 1 : 0.58), 0)))
    const fit = (s - padX * 2) / longest
    const fs = o.fontSize || Math.min(wide ? h * 0.4 : s * 0.2, wide ? fit * 0.96 : fit * 1.6)
    const label = div({ position: 'absolute', inset: '0', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', color: o.textColor, fontFamily: o.font, fontWeight: '900', fontSize: `${fs.toFixed(1)}px`, lineHeight: '1.05', padding: `0 ${padX}px`, boxSizing: 'border-box', whiteSpace: wide ? 'nowrap' : 'normal' }, el, inline(o.text))
    label.style.setProperty('--c-em', th.red)
    center(el, o)
    // label：贴纸上的字（数字滚动 C.counter 直接给它）
    return { el, label }
  }

  // ── 半调网点 ────────────────────────────────────────────────────────
  function halftone(parent, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ x: W() / 2, y: H() / 2, w: 700, h: 500, color: th.ink, cell: 16, angle: 45, fade: 'left', min: 0, max: 1, opacity: 0.9, blend: null, shape: 'rect' }, opts)
    const w = Math.max(2, Math.ceil(o.w))
    const h = Math.max(2, Math.ceil(o.h))
    const cvs = document.createElement('canvas')
    cvs.width = w
    cvs.height = h
    Object.assign(cvs.style, { position: 'absolute', left: `${o.x}px`, top: `${o.y}px`, width: `${o.w}px`, height: `${o.h}px`, opacity: String(o.opacity), pointerEvents: 'none' })
    if (o.blend) cvs.style.mixBlendMode = o.blend
    cvs.className = 'c-halftone'
    host(parent).appendChild(cvs)
    const ctx = cvs.getContext('2d')
    ctx.fillStyle = o.color
    const c = Math.max(3, o.cell)
    const rMax = 0.62 * c
    const a = (o.angle * Math.PI) / 180
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    const cx = w / 2
    const cy = h / 2
    const R = Math.hypot(w, h) / 2 + c
    const level = (x, y) => {
      const u = clamp01(x / w)
      const v = clamp01(y / h)
      let t = 1
      if (o.fade === 'left') t = 1 - u
      else if (o.fade === 'right') t = u
      else if (o.fade === 'top') t = 1 - v
      else if (o.fade === 'bottom') t = v
      // 径向：按内切椭圆归一，边上正好收到 0（不留一圈硬边的方框）
      else if (o.fade === 'radial') t = 1 - Math.min(1, Math.hypot((u - 0.5) * 2, (v - 0.5) * 2))
      return o.min + (o.max - o.min) * t
    }
    for (let gy = -R; gy <= R; gy += c) {
      for (let gx = -R; gx <= R; gx += c) {
        const x = cx + gx * ca - gy * sa
        const y = cy + gx * sa + gy * ca
        if (x < -rMax || y < -rMax || x > w + rMax || y > h + rMax) continue
        if (o.shape === 'circle' && Math.hypot((x - cx) / (w / 2), (y - cy) / (h / 2)) > 1) continue
        // 面积和浓度成正比：半径 ∝ √浓度
        const r = rMax * Math.sqrt(clamp01(level(x, y)))
        if (r < 0.4) continue
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    G().set(cvs, { xPercent: -50, yPercent: -50, rotation: Number(o.rotate) || 0 })
    return { el: cvs }
  }

  // ── 长投影 ──────────────────────────────────────────────────────────
  function longShadow(target, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ angle: 45, length: 120, color: th.dark ? 'rgba(0,0,0,.34)' : 'rgba(22,21,19,.2)', fade: true, step: 1.5, kind: null }, opts)
    const c = rgb01(o.color)
    const alphaMatch = /rgba\([^)]*,\s*([\d.]+)\s*\)/.exec(o.color)
    const alpha = alphaMatch ? Number(alphaMatch[1]) : 1
    const a = (o.angle * Math.PI) / 180
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    const n = Math.max(1, Math.round(o.length / o.step))
    const parts = []
    for (let i = 1; i <= n; i += 1) {
      const d = i * o.step
      const al = o.fade ? alpha * (1 - (i - 1) / n) ** 1.4 : alpha
      parts.push(`${(dx * d).toFixed(1)}px ${(dy * d).toFixed(1)}px 0 rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${al.toFixed(3)})`)
    }
    const value = parts.join(',')
    for (const el of list(target)) {
      const kind = o.kind || (el.children.length === 0 && el.textContent.trim() ? 'text' : 'box')
      if (kind === 'text') el.style.textShadow = value
      else el.style.boxShadow = value
    }
    return value
  }

  // ── 文字 ────────────────────────────────────────────────────────────
  function headline(parent, text, opts) {
    ensureCss()
    const th = themeOf(opts && opts.theme)
    const o = Object.assign(
      { x: W() / 2, y: H() / 2, size: 96, color: th.ink, strip: true, stripColor: th.paper2, invert: [], rotate: 0, align: 'left', font: th.font.head, weight: 900, gap: 0.14, pad: [0.16, 0.36], edge: 'cut', shadow: true, seed: undefined },
      opts
    )
    const rnd = rng(o.seed)
    const k = U()
    const el = div({ position: 'absolute', left: `${o.x}px`, top: `${o.y}px`, display: 'flex', flexDirection: 'column', alignItems: o.align === 'center' ? 'center' : o.align === 'right' ? 'flex-end' : 'flex-start', gap: `${o.size * o.gap}px` }, host(parent))
    el.className = 'c-headline'
    el.style.setProperty('--c-em', th.red)
    const invert = new Set((o.invert || []).map(Number))
    const lines = String(text)
      .split('\n')
      .map((line, i) => {
        const inv = invert.has(i)
        const box = div({ position: 'relative', zIndex: '0', padding: `${o.size * o.pad[0]}px ${o.size * o.pad[1]}px`, fontFamily: o.font, fontWeight: String(o.weight), fontSize: `${o.size}px`, lineHeight: '1.08', color: inv ? th.paper2 : o.color, whiteSpace: 'nowrap' }, el)
        box.className = 'c-line'
        if (o.strip) {
          const approx = Math.max(4, [...line].length * 1.05)
          const torn = o.edge === 'torn'
          const bg = div({ position: 'absolute', inset: '0', zIndex: '-1', background: inv ? th.ink : o.stripColor, clipPath: edgePath({ sides: torn ? 'all' : 'tb', amp: (torn ? 5 : 1.8) * k, nx: approx * (torn ? 5 : 1.5), ny: torn ? 5 : 1 }, rnd) }, box)
          bg.className = 'c-strip'
          if (o.shadow) box.style.filter = hardShadow(th, k, 0.7)
        } else if (o.shadow) {
          box.style.textShadow = `${px(4 * k)} ${px(5 * k)} 0 ${th.shadow}`
        }
        const span = document.createElement('span')
        span.innerHTML = inline(line)
        box.appendChild(span)
        if (inv) span.style.setProperty('--c-em', th.yellow)
        G().set(box, { rotation: (rnd() - 0.5) * 2.6, x: (rnd() - 0.5) * o.size * 0.24 })
        return box
      })
    center(el, o)
    return { el, lines }
  }
  function ransom(parent, text, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ x: W() / 2, y: H() / 2, size: 88, rotate: 0, gap: 0.06, palette: null, seed: undefined }, opts)
    const rnd = rng(o.seed)
    const k = U()
    const pal = o.palette || [
      [th.paper2, th.ink],
      [th.ink, th.paper2],
      [th.yellow, th.ink],
      [th.red, '#ffffff'],
      [th.blue, '#ffffff'],
      ['#ffffff', th.red]
    ]
    const fonts = [th.font.head, SERIF, ROUND, DISPLAY, HAND]
    const el = div({ position: 'absolute', left: `${o.x}px`, top: `${o.y}px`, display: 'flex', alignItems: 'center', gap: `${o.size * o.gap}px`, whiteSpace: 'nowrap' }, host(parent))
    el.className = 'c-ransom'
    el.style.filter = hardShadow(th, k, 0.6)
    const chars = []
    let last = -1
    for (const ch of [...String(text)]) {
      if (ch === ' ') {
        div({ width: `${o.size * 0.3}px`, flex: 'none' }, el)
        continue
      }
      // 相邻两块不撞同一种配色
      let pick = Math.floor(rnd() * pal.length)
      if (pick === last) pick = (pick + 1) % pal.length
      last = pick
      const [bg, fg] = pal[pick]
      const f = fonts[Math.floor(rnd() * fonts.length)]
      const c = div(
        {
          flex: 'none',
          background: bg,
          color: fg,
          fontFamily: f,
          fontWeight: rnd() > 0.3 ? '900' : '700',
          fontSize: `${o.size * (0.84 + rnd() * 0.3)}px`,
          lineHeight: '1',
          padding: `${o.size * (0.08 + rnd() * 0.06)}px ${o.size * (0.1 + rnd() * 0.06)}px`,
          clipPath: edgePath({ sides: 'all', amp: 2.2 * k, nx: 4, ny: 4 }, rnd)
        },
        el,
        esc(ch)
      )
      c.className = 'c-char'
      G().set(c, { rotation: (rnd() - 0.5) * 14, y: (rnd() - 0.5) * o.size * 0.16 })
      chars.push(c)
    }
    center(el, o)
    return { el, chars }
  }
  function prepMark(el) {
    const cs = getComputedStyle(el)
    if (cs.position === 'static') el.style.position = 'relative'
    if (!el.style.zIndex) el.style.zIndex = '0'
    if (cs.display === 'inline') el.style.display = 'inline-block'
  }
  function highlight(tl, target, opts) {
    ensureCss()
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ at: 0, duration: 0.45, color: th.dark ? th.purple || th.blue : th.yellow, ease: 'power2.out', rotate: -1, stagger: 0.12, opacity: th.dark ? 0.9 : 1 }, opts)
    let end = o.at
    list(target).forEach((el, i) => {
      prepMark(el)
      const bar = document.createElement('i')
      bar.className = 'c-hl'
      bar.style.background = o.color
      bar.style.opacity = String(o.opacity)
      el.insertBefore(bar, el.firstChild)
      G().set(bar, { scaleX: 0, rotation: o.rotate })
      const t = o.at + i * o.stagger
      tl.to(bar, { scaleX: 1, duration: o.duration, ease: o.ease }, t)
      end = Math.max(end, t + o.duration)
    })
    return end
  }
  function strike(tl, target, opts) {
    ensureCss()
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ at: 0, duration: 0.35, color: th.red, ease: 'power2.out', angle: -2.5, stagger: 0.12 }, opts)
    let end = o.at
    list(target).forEach((el, i) => {
      prepMark(el)
      const bar = document.createElement('i')
      bar.className = 'c-strike'
      bar.style.background = o.color
      el.appendChild(bar)
      G().set(bar, { scaleX: 0, rotation: o.angle })
      const t = o.at + i * o.stagger
      tl.to(bar, { scaleX: 1, duration: o.duration, ease: o.ease }, t)
      end = Math.max(end, t + o.duration)
    })
    return end
  }

  // ── 印章 ────────────────────────────────────────────────────────────
  let inkFilters = 0
  function inkFilter(seed) {
    inkFilters += 1
    const id = `c-ink-${inkFilters}`
    const f = document.createElementNS('http://www.w3.org/2000/svg', 'filter')
    f.setAttribute('id', id)
    f.setAttribute('x', '-10%')
    f.setAttribute('y', '-10%')
    f.setAttribute('width', '120%')
    f.setAttribute('height', '120%')
    // 边缘毛糙（位移）+ 零星掉墨（噪声挖洞）：种子固定，逐帧不变
    f.innerHTML =
      `<feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="${seed % 9973}" result="n"/>` +
      '<feDisplacementMap in="SourceGraphic" in2="n" scale="4" xChannelSelector="R" yChannelSelector="G" result="d"/>' +
      `<feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="${(seed + 17) % 9973}" result="m"/>` +
      // 噪声 alpha 平均约 0.5：-3a + 2.6 让大部分地方实心、只在噪声高处掉墨（再狠一点细笔画的字就认不出了）
      '<feColorMatrix in="m" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -3 2.6" result="holes"/>' +
      '<feComposite in="d" in2="holes" operator="in"/>'
    svgDefs().appendChild(f)
    return id
  }
  function stamp(parent, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ x: W() / 2, y: H() / 2, text: '已核实', sub: '', color: th.red, size: 200, rotate: -12, shape: 'rect', font: th.font.head, seed: undefined }, opts)
    const s = o.size
    const h = o.shape === 'circle' ? s : Math.round(s * 0.56)
    const fid = inkFilter(seedOf(o.seed))
    const el = div({ position: 'absolute', left: `${o.x}px`, top: `${o.y}px`, width: `${s}px`, height: `${h}px`, opacity: '0.92', mixBlendMode: th.dark ? 'normal' : 'multiply' }, host(parent))
    el.className = 'c-stamp'
    const main = esc(o.text)
    const sub = o.sub ? esc(o.sub) : ''
    let body
    if (o.shape === 'circle') {
      body =
        `<circle cx="${s / 2}" cy="${s / 2}" r="${s / 2 - 6}" fill="none" stroke="${o.color}" stroke-width="${s * 0.04}"/>` +
        `<circle cx="${s / 2}" cy="${s / 2}" r="${s / 2 - s * 0.1}" fill="none" stroke="${o.color}" stroke-width="${s * 0.014}"/>` +
        `<text x="${s / 2}" y="${sub ? s * 0.5 : s * 0.53}" text-anchor="middle" dominant-baseline="middle" font-family='${o.font}' font-weight="900" font-size="${s * (([...o.text].length > 3 ? 0.18 : 0.24))}" fill="${o.color}" letter-spacing="${s * 0.01}">${main}</text>` +
        (sub ? `<text x="${s / 2}" y="${s * 0.72}" text-anchor="middle" dominant-baseline="middle" font-family='${o.font}' font-weight="700" font-size="${s * 0.075}" fill="${o.color}" letter-spacing="${s * 0.02}">${sub}</text>` : '')
    } else {
      body =
        `<rect x="4" y="4" width="${s - 8}" height="${h - 8}" rx="${s * 0.04}" fill="none" stroke="${o.color}" stroke-width="${s * 0.035}"/>` +
        `<rect x="${s * 0.05}" y="${s * 0.05}" width="${s - s * 0.1}" height="${h - s * 0.1}" rx="${s * 0.025}" fill="none" stroke="${o.color}" stroke-width="${s * 0.012}"/>` +
        `<text x="${s / 2}" y="${sub ? h * 0.44 : h * 0.54}" text-anchor="middle" dominant-baseline="middle" font-family='${o.font}' font-weight="900" font-size="${Math.min(h * 0.5, (s * 0.8) / Math.max(2, [...o.text].length))}" fill="${o.color}" letter-spacing="${s * 0.012}">${main}</text>` +
        (sub ? `<text x="${s / 2}" y="${h * 0.78}" text-anchor="middle" dominant-baseline="middle" font-family='${o.font}' font-weight="700" font-size="${h * 0.14}" fill="${o.color}" letter-spacing="${s * 0.02}">${sub}</text>` : '')
    }
    el.innerHTML = `<svg width="${s}" height="${h}" viewBox="0 0 ${s} ${h}" style="overflow:visible"><g filter="url(#${fid})">${body}</g></svg>`
    center(el, o)
    return {
      el,
      /** 从大砸下来（这之前不显示），落定后轻微回弹 */
      slam(tl, sopts) {
        const q = Object.assign({ at: 0 }, sopts)
        tl.fromTo(el, { opacity: 0, scale: 2.1, rotation: o.rotate - 9 }, { opacity: 0.92, scale: 1, rotation: o.rotate, duration: 0.22, ease: 'power4.in' }, q.at)
        tl.to(el, { scale: 1.035, duration: 0.07, yoyo: true, repeat: 1, ease: 'power1.out' }, q.at + 0.22)
        return q.at + 0.36
      }
    }
  }

  // ── 动作 ────────────────────────────────────────────────────────────
  const rotOf = (el) => Number(G().getProperty(el, 'rotation')) || 0
  /** 元素建好时自带的位移（headline 每行的错位、用户自己 set 的偏移）：动作落定回到这里，而不是归零 */
  const posOf = (el) => [Number(G().getProperty(el, 'x')) || 0, Number(G().getProperty(el, 'y')) || 0]
  function slam(tl, target, opts) {
    const o = Object.assign({ at: 0, stagger: null, seed: undefined }, opts)
    const L = levelOf(o)
    const rnd = rng(o.seed)
    const els = list(target)
    const st = o.stagger ?? L.stagger
    els.forEach((el, i) => {
      const r0 = rotOf(el)
      const tilt = (rnd() - 0.5) * 2 * L.rot
      const t = o.at + i * st
      // 透明度一闪就到（真的「拍」上去，不是慢慢显现）；缩放和角度走回弹
      tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.06, ease: 'none' }, t)
      tl.fromTo(el, { scale: L.over, rotation: r0 + tilt * 5 }, { scale: 1, rotation: r0 + tilt, duration: L.dur, ease: L.ease }, t)
    })
    return els.length ? o.at + (els.length - 1) * st + L.dur : o.at
  }
  function drop(tl, target, opts) {
    const o = Object.assign({ at: 0, stagger: null, seed: undefined }, opts)
    const L = levelOf(o)
    const rnd = rng(o.seed)
    const els = list(target)
    const st = o.stagger ?? L.stagger
    const k = U()
    els.forEach((el, i) => {
      const r0 = rotOf(el)
      const y0 = posOf(el)[1]
      const tilt = (rnd() - 0.5) * 2 * L.rot
      const t = o.at + i * st
      tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.1, ease: 'none' }, t)
      tl.fromTo(el, { y: y0 - L.dist * 4 * k, rotation: r0 + tilt * 8 }, { y: y0, rotation: r0 + tilt, duration: L.dur * 1.35, ease: L.drop }, t)
    })
    return els.length ? o.at + (els.length - 1) * st + L.dur * 1.35 : o.at
  }
  const DIRS = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] }
  function slide(tl, target, opts) {
    const o = Object.assign({ at: 0, from: 'left', stagger: null, seed: undefined }, opts)
    const L = levelOf(o)
    const rnd = rng(o.seed)
    const els = list(target)
    const st = o.stagger ?? L.stagger
    const [dx, dy] = DIRS[o.from] || DIRS.left
    els.forEach((el, i) => {
      const r0 = rotOf(el)
      const [x0, y0] = posOf(el)
      const tilt = (rnd() - 0.5) * 2 * L.rot
      const t = o.at + i * st
      tl.fromTo(el, { x: x0 + dx * W() * 0.85, y: y0 + dy * H() * 0.85, rotation: r0 + tilt * 6 + dx * 4 }, { x: x0, y: y0, rotation: r0 + tilt, duration: L.dur * 1.25, ease: L.slide }, t)
    })
    return els.length ? o.at + (els.length - 1) * st + L.dur * 1.25 : o.at
  }
  function peel(tl, target, opts) {
    const o = Object.assign({ at: 0, stagger: 0.06, duration: 0.38, seed: undefined }, opts)
    const rnd = rng(o.seed)
    const els = list(target)
    const k = U()
    els.forEach((el, i) => {
      const side = rnd() > 0.5 ? 1 : -1
      tl.to(el, { rotation: `+=${side * (8 + rnd() * 6)}`, x: `+=${side * (60 + rnd() * 60) * k}`, y: `-=${(120 + rnd() * 80) * k}`, opacity: 0, scale: 0.94, duration: o.duration, ease: 'power2.in' }, o.at + i * o.stagger)
    })
    return els.length ? o.at + (els.length - 1) * o.stagger + o.duration : o.at
  }
  function pageSweep(tl, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ at: 0, duration: 0.8, dir: 'left', color: th.paper2, parent: null, zIndex: 1000, seed: undefined }, opts)
    const rnd = rng(o.seed)
    const w = W()
    const h = H()
    const k = U()
    const horiz = o.dir === 'left' || o.dir === 'right'
    const sw = horiz ? w * 1.18 : w
    const sh = horiz ? h : h * 1.18
    const wrap = div({ position: 'absolute', left: '0', top: '0', width: `${sw}px`, height: `${sh}px`, zIndex: String(o.zIndex), pointerEvents: 'none', filter: horiz ? `drop-shadow(${px(-14 * k)} 0 0 rgba(0,0,0,.18)) drop-shadow(${px(14 * k)} 0 0 rgba(0,0,0,.18))` : `drop-shadow(0 ${px(-14 * k)} 0 rgba(0,0,0,.18)) drop-shadow(0 ${px(14 * k)} 0 rgba(0,0,0,.18))` }, host(o.parent || document.body))
    wrap.className = 'c-sweep'
    div({ position: 'absolute', inset: '0', background: `linear-gradient(${horiz ? 90 : 180}deg, rgba(0,0,0,.05), rgba(255,255,255,0) 20%, rgba(255,255,255,0) 80%, rgba(0,0,0,.05)), ${o.color}`, clipPath: edgePath({ sides: horiz ? 'lr' : 'tb', amp: 16 * k, nx: sw / (20 * k), ny: sh / (20 * k) }, rnd) }, wrap)
    const half = o.duration / 2
    // 停在画外时要连投影（14px）和锯齿一起让出去，否则画面边上会留一条细边
    const M = 48 * k
    if (horiz) {
      const enter = o.dir === 'left' ? w + M : -sw - M
      const exit = o.dir === 'left' ? -sw - M : w + M
      const cover = -(sw - w) / 2
      tl.fromTo(wrap, { x: enter }, { x: cover, duration: half, ease: 'power3.in' }, o.at)
      tl.to(wrap, { x: exit, duration: half, ease: 'power3.out' }, o.at + half)
    } else {
      const enter = o.dir === 'up' ? h + M : -sh - M
      const exit = o.dir === 'up' ? -sh - M : h + M
      const cover = -(sh - h) / 2
      tl.fromTo(wrap, { y: enter }, { y: cover, duration: half, ease: 'power3.in' }, o.at)
      tl.to(wrap, { y: exit, duration: half, ease: 'power3.out' }, o.at + half)
    }
    return o.at + half
  }
  function boil(target, opts) {
    const o = Object.assign({ fps: 12, px: 1.2, deg: 0.5, seed: undefined }, opts)
    const els = list(target)
    const base = seedOf(o.seed)
    const k = U()
    const apply = (t) => {
      const step = Math.floor(t * o.fps + 1e-6)
      els.forEach((el, i) => {
        const r = mulberry32((base + step * 7919 + i * 104729) >>> 0)
        // 用独立的 translate / rotate 属性：和 GSAP 写的 transform 叠加，互不覆盖
        el.style.translate = `${((r() - 0.5) * 2 * o.px * k).toFixed(2)}px ${((r() - 0.5) * 2 * o.px * k).toFixed(2)}px`
        el.style.rotate = `${((r() - 0.5) * 2 * o.deg).toFixed(3)}deg`
      })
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
    return { els }
  }
  const stepped = (duration, fps = 12) => `steps(${Math.max(1, Math.round((Number(duration) || 1) * fps))})`

  // ════════════════════════════════════════════════════════════════════
  // 第二版：镜头 / 更多转场 / 更多入场 / 手绘注释 / 物件动画 / 摆位
  // 用户：「完善和丰富 Vox1」—— 以前只有 slam / drop / slide / peel 四个动作、一种 pageSweep 转场，镜头不会动，
  // 讲到一个词只能划荧光笔。Vox 原片里镜头会推到一张照片上、在调查板上摇过去，转场是撕开 / 纸条扫过 / 推进照片里，
  // 重点用手画的圈、箭头、红线，照片一摞摞扇开、显影。
  // ════════════════════════════════════════════════════════════════════

  /** 元素在 host 坐标里的外框（静止位置：不算 GSAP 的 x / y 位移，算 xPercent / yPercent 的居中） */
  function pageOff(el) {
    let x = 0
    let y = 0
    let n = el
    // kit 的元件都是 left / top = 中心、再用 xPercent / yPercent -50 居中（transform，不算进 offsetLeft）：一路往上把这份位移也加上
    while (n && n !== document.body && n !== document.documentElement) {
      x += (n.offsetLeft || 0) + ((n.offsetWidth || 0) * (Number(G().getProperty(n, 'xPercent')) || 0)) / 100
      y += (n.offsetTop || 0) + ((n.offsetHeight || 0) * (Number(G().getProperty(n, 'yPercent')) || 0)) / 100
      n = n.offsetParent
    }
    return [x, y]
  }
  function boxOf(target, host) {
    if (target && typeof target === 'object' && !(target instanceof Element) && !(target.el instanceof Element) && Number.isFinite(Number(target.x))) {
      const w = Number(target.w) || 0
      const h = Number(target.h) || 0
      return { x: Number(target.x) - w / 2, y: Number(target.y) - h / 2, w, h, cx: Number(target.x), cy: Number(target.y) }
    }
    const el = $(target)
    if (!el) return { x: W() / 2, y: H() / 2, w: 0, h: 0, cx: W() / 2, cy: H() / 2 }
    const [ex, ey] = pageOff(el)
    const [hx, hy] = host ? pageOff(host) : [0, 0]
    const w = el.offsetWidth || 0
    const h = el.offsetHeight || 0
    const x = ex - hx
    const y = ey - hy
    return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 }
  }
  const svgNS = 'http://www.w3.org/2000/svg'
  /**
   * 注释层的 z-index 只在它那一拍里面比：拍自己没有层叠上下文的话，圈 / 红线 / 黑条会浮到下一拍上面
   * （下一拍盖上来、撕开、圆形展开的时候上一拍的注释还飘在最上面）
   */
  const isolate = (host) => {
    if (host && host !== document.body && host !== document.documentElement && host.style && !host.style.isolation) host.style.isolation = 'isolate'
  }
  /** 铺满 host 的一张 SVG（手绘注释画在上面；不挡鼠标、不裁边） */
  function overlay(host, z) {
    isolate(host)
    const svg = document.createElementNS(svgNS, 'svg')
    svg.setAttribute('width', String(W()))
    svg.setAttribute('height', String(H()))
    svg.setAttribute('viewBox', `0 0 ${W()} ${H()}`)
    Object.assign(svg.style, { position: 'absolute', left: '0', top: '0', overflow: 'visible', pointerEvents: 'none', zIndex: String(z || 50) })
    host.appendChild(svg)
    return svg
  }
  /** 一条 SVG 路径从头画出来（stroke-dashoffset），返回画完的时间 */
  function drawPath(tl, path, at, duration, ease) {
    const len = path.getTotalLength ? path.getTotalLength() : 1000
    path.style.strokeDasharray = `${len} ${len}`
    G().set(path, { strokeDashoffset: len })
    tl.to(path, { strokeDashoffset: 0, duration, ease: ease || 'power2.inOut' }, at)
    return at + duration
  }
  const pathEl = (svg, d, stroke, width, extra) => {
    const p = document.createElementNS(svgNS, 'path')
    p.setAttribute('d', d)
    p.setAttribute('fill', 'none')
    p.setAttribute('stroke', stroke)
    p.setAttribute('stroke-width', String(width))
    p.setAttribute('stroke-linecap', 'round')
    p.setAttribute('stroke-linejoin', 'round')
    if (extra) for (const [k, v] of Object.entries(extra)) p.setAttribute(k, String(v))
    svg.appendChild(p)
    return p
  }
  const hostOf = (target, opts) => (opts && opts.parent ? $(opts.parent) : null) || (($(target) && $(target).closest && $(target).closest('.beat, .c-layer')) || null) || document.querySelector('.c-layer') || document.body

  // ── 镜头 ────────────────────────────────────────────────────────────
  /**
   * 镜头作用在 S.layer 上（纸纹颗粒、暗角在 layer 外面，不跟着推，像镜头镀膜）。
   * const cam = C.camera(S)；每个动作返回结束的时间点，可以接着排；动作之间状态接力（下一记从上一记的落点出发）。
   */
  function camera(S, opts) {
    const layer = S && S.layer ? S.layer : $(S)
    if (!layer) throw new Error('C.camera(S)：要给 C.stage() 返回的 S')
    const o = Object.assign({ ease: 'power3.inOut' }, opts)
    G().set(layer, { transformOrigin: '0px 0px', x: 0, y: 0, scale: 1, rotation: 0 })
    const st = { x: 0, y: 0, s: 1, r: 0 }
    const k = U()
    const go = (tl, to, at, dur, ease) => {
      tl.to(layer, { x: to.x, y: to.y, scale: to.s, rotation: to.r, duration: dur, ease: ease || o.ease }, at)
      Object.assign(st, to)
      return at + dur
    }
    /** 让 layer 里的点 (px, py) 落到画面上的 (sx, sy)、放大 s 倍 */
    const aim = (px, py, s, sx, sy, r) => ({ x: sx - px * s, y: sy - py * s, s, r: r || 0 })
    return {
      layer,
      /** 推 / 摇到一个元素（或 { x, y } 点）：它的中心落到画面中心（offset 偏一点），放大 zoom 倍 */
      focus(tl, target, q) {
        const p = Object.assign({ at: 0, zoom: 1.35, dur: 0.9, ease: 'power3.inOut', offset: [0, 0], rotate: 0 }, q)
        const b = boxOf(target, layer)
        return go(tl, aim(b.cx, b.cy, p.zoom, W() / 2 + p.offset[0], H() / 2 + p.offset[1], p.rotate), p.at, p.dur, p.ease)
      },
      /** 缓推：绕画面中心（或 { x, y }）慢慢推到 to 倍（Ken Burns），默认整段 3 秒 */
      push(tl, q) {
        const p = Object.assign({ at: 0, to: 1.08, dur: 3, ease: 'sine.inOut', x: W() / 2, y: H() / 2 }, q)
        // 当前画面中心在 layer 里是哪一点：按它推，推的时候画面中心不跑
        const cx = (p.x - st.x) / st.s
        const cy = (p.y - st.y) / st.s
        return go(tl, aim(cx, cy, st.s * p.to, p.x, p.y, st.r), p.at, p.dur, p.ease)
      },
      /** 摇到画布上的一点（layer 坐标 px）：镜头横着 / 竖着走过去，倍率不变 */
      pan(tl, q) {
        const p = Object.assign({ at: 0, x: W() / 2, y: H() / 2, dur: 1, ease: 'power2.inOut' }, q)
        return go(tl, aim(p.x, p.y, st.s, W() / 2, H() / 2, st.r), p.at, p.dur, p.ease)
      },
      /** 重音上怼一下：0.1 秒推近 amount、再 0.25 秒回去（字砸下来、数字出来的那一拍） */
      punch(tl, q) {
        const p = Object.assign({ at: 0, amount: 0.06 }, q)
        const cx = (W() / 2 - st.x) / st.s
        const cy = (H() / 2 - st.y) / st.s
        const big = aim(cx, cy, st.s * (1 + p.amount), W() / 2, H() / 2, st.r)
        const back = Object.assign({}, st)
        tl.to(layer, { x: big.x, y: big.y, scale: big.s, duration: 0.1, ease: 'power2.out' }, p.at)
        tl.to(layer, { x: back.x, y: back.y, scale: back.s, duration: 0.25, ease: 'power2.inOut' }, p.at + 0.1)
        return p.at + 0.35
      },
      /** 冲击震动：几下衰减的抖（印章砸下、东西掉地上）；种子固定，每次一样 */
      shake(tl, q) {
        const p = Object.assign({ at: 0, amp: 10, dur: 0.32, seed: undefined }, q)
        const rnd = rng(p.seed)
        const n = 6
        for (let i = 0; i < n; i += 1) {
          const f = 1 - i / n
          tl.to(layer, { x: st.x + (rnd() - 0.5) * 2 * p.amp * k * f, y: st.y + (rnd() - 0.5) * 2 * p.amp * k * f, duration: p.dur / n, ease: 'none' }, p.at + (p.dur * i) / n)
        }
        tl.to(layer, { x: st.x, y: st.y, duration: 0.06, ease: 'power1.out' }, p.at + p.dur)
        return p.at + p.dur + 0.06
      },
      /**
       * 推进穿越：冲着一个元素（照片 / 纸片）越推越快、放到铺满画面（toScale 倍），在最快的那一刻换拍（from 隐藏、to 显示），
       * 镜头从 1.25 倍接着落回全景 —— 「镜头推进照片里，照片变成下一幕」。返回换拍的时间点。
       */
      through(tl, target, q) {
        const p = Object.assign({ at: 0, dur: 0.55, toScale: 6, land: 0.6, from: null, to: null }, q)
        const b = boxOf(target, layer)
        const cut = go(tl, aim(b.cx, b.cy, p.toScale, W() / 2, H() / 2, 0), p.at, p.dur, 'power3.in')
        if (p.from) tl.set($(p.from), { opacity: 0 }, cut)
        if (p.to) tl.set($(p.to), { opacity: 1 }, cut)
        // 落回全景：换拍那一刻直接跳到 1.25 倍（新一拍的中心），再缓出到 1 倍
        const near = aim(W() / 2, H() / 2, 1.25, W() / 2, H() / 2, 0)
        tl.set(layer, { x: near.x, y: near.y, scale: near.s, rotation: 0 }, cut)
        Object.assign(st, near)
        go(tl, { x: 0, y: 0, s: 1, r: 0 }, cut, p.land, 'power3.out')
        return cut
      },
      /** 回到全景 */
      reset(tl, q) {
        const p = Object.assign({ at: 0, dur: 0.8, ease: 'power3.inOut' }, q)
        return go(tl, { x: 0, y: 0, s: 1, r: 0 }, p.at, p.dur, p.ease)
      },
      state: () => Object.assign({}, st)
    }
  }

  // ── 转场（都返回「盖满 / 换拍」的那一刻；传了 from / to 的自己换，不传就在返回的时间点 tl.set 换）──
  const swapAt = (tl, from, to, at) => {
    if (from) tl.set($(from), { opacity: 0 }, at)
    if (to) tl.set($(to), { opacity: 1 }, at)
  }
  /**
   * 纸条扫过：n 条撕边纸条（纸 / 墨 / 强调色轮着）错开着从一边扫过来盖满全屏，换拍后再从另一边扫走。比 pageSweep 碎、更有节奏。
   */
  function strips(tl, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ at: 0, n: 5, duration: 0.9, dir: 'left', colors: [th.paper2, th.ink, th.accent, th.paper2, th.red], parent: null, zIndex: 1000, from: null, to: null, seed: undefined }, opts)
    const rnd = rng(o.seed)
    const k = U()
    const w = W()
    const h = H()
    const horiz = o.dir === 'left' || o.dir === 'right'
    const n = Math.max(2, Math.round(o.n))
    const half = o.duration / 2
    const stagger = half * 0.35 / (n - 1)
    const sweep = half - stagger * (n - 1)
    const host0 = host(o.parent || document.body)
    for (let i = 0; i < n; i += 1) {
      const thick = (horiz ? h : w) / n
      const sw = horiz ? w * 1.25 : thick * 1.3
      const sh = horiz ? thick * 1.3 : h * 1.25
      const el = div({ position: 'absolute', left: horiz ? '0' : `${i * thick - thick * 0.15}px`, top: horiz ? `${i * thick - thick * 0.15}px` : '0', width: `${sw}px`, height: `${sh}px`, zIndex: String(o.zIndex + i), pointerEvents: 'none', filter: hardShadow(th, k, 0.6) }, host0)
      div({ position: 'absolute', inset: '0', background: o.colors[i % o.colors.length], clipPath: edgePath({ sides: horiz ? 'tb' : 'lr', amp: 9 * k, nx: sw / (24 * k), ny: sh / (24 * k) }, rnd) }, el)
      el.className = 'c-strip-sweep'
      const M = 60 * k
      const sign = o.dir === 'left' || o.dir === 'up' ? 1 : -1
      const far = (horiz ? w : h) + M
      const cover = horiz ? -(sw - w) / 2 : -(sh - h) / 2
      const prop = horiz ? 'x' : 'y'
      const t0 = o.at + stagger * i
      tl.fromTo(el, { [prop]: sign * far, rotation: (rnd() - 0.5) * 3 }, { [prop]: cover, rotation: (rnd() - 0.5) * 2, duration: sweep, ease: 'power3.in' }, t0)
      tl.to(el, { [prop]: -sign * (far + (horiz ? sw : sh) - (horiz ? w : h)), duration: sweep, ease: 'power3.out' }, o.at + half + stagger * i)
    }
    const cut = o.at + half
    swapAt(tl, o.from, o.to, cut)
    return cut
  }
  /**
   * 撕开：一张撕边纸从左右两边（或上下）合拢盖住画面，换拍，再沿一条锯齿撕缝往两边撕开 —— 「真相被撕开」「另一面」。
   */
  function tearOpen(tl, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ at: 0, duration: 1, dir: 'horizontal', color: th.paper2, parent: null, zIndex: 1000, from: null, to: null, seed: undefined }, opts)
    const rnd = rng(o.seed)
    const k = U()
    const w = W()
    const h = H()
    const horiz = o.dir !== 'vertical'
    const half = o.duration / 2
    const host0 = host(o.parent || document.body)
    // 两半各比半屏宽一截（在中间重叠），三条直边伸到画外 pad：纸芯只露在撕缝上，不在画面边上留白线
    const pad = 40 * k
    const amp = 26 * k
    const pieces = [0, 1].map((side) => {
      const pw = horiz ? w * 0.6 + pad : w + pad * 2
      const ph = horiz ? h + pad * 2 : h * 0.6 + pad
      const left = horiz ? (side === 0 ? -pad : w * 0.4) : -pad
      const top = horiz ? -pad : side === 0 ? -pad : h * 0.4
      const el = div({ position: 'absolute', left: `${left}px`, top: `${top}px`, width: `${pw}px`, height: `${ph}px`, zIndex: String(o.zIndex), pointerEvents: 'none', filter: hardShadow(th, k, 0.8) }, host0)
      const tornSide = horiz ? (side === 0 ? 'right' : 'left') : side === 0 ? 'bottom' : 'top'
      const seg = { nx: horiz ? 4 : 22, ny: horiz ? 22 : 4 }
      // 和 C.paper 一样两层：外层纸芯（白）、里层本色往里缩一点，撕缝上露出一圈参差的白边
      div({ position: 'absolute', inset: '0', background: th.core, clipPath: edgePath(Object.assign({ sides: tornSide, amp }, seg), rnd) }, el)
      div({ position: 'absolute', inset: '0', background: side === 1 && o.secondColor ? o.secondColor : o.color, clipPath: edgePath(Object.assign({ sides: tornSide, amp: amp * 0.9, inset: 4 * k }, seg), rnd) }, el)
      el.className = 'c-tear'
      return { el, side }
    })
    for (const { el, side } of pieces) {
      const prop = horiz ? 'x' : 'y'
      const span = (horiz ? w : h) * 0.62
      const out = side === 0 ? -span : span
      tl.fromTo(el, { [prop]: out, rotation: 0 }, { [prop]: 0, duration: half, ease: 'power3.in' }, o.at)
      tl.to(el, { [prop]: out * 1.05, rotation: (side === 0 ? -1 : 1) * 4, duration: half, ease: 'power2.out' }, o.at + half + 0.04)
    }
    const cut = o.at + half
    swapAt(tl, o.from, o.to, cut)
    return cut
  }
  /**
   * 撕边圆形展开：下一拍（to）从一个点（x / y，默认画面中心）开一个锯齿边的圆长出来盖过上一拍；返回长满的时间点。
   */
  function irisReveal(tl, to, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ at: 0, duration: 0.7, x: W() / 2, y: H() / 2, torn: true, from: null, background: th.paper, seed: undefined }, opts)
    const el = $(to)
    if (!el) return o.at
    // 下一拍要有自己的纸底，不然圆里透出来的还是上一拍
    if (o.background && !el.style.background) el.style.background = o.background
    const rnd = rng(o.seed)
    const n = 36
    const jag = Array.from({ length: n }, () => (o.torn ? 0.9 + rnd() * 0.16 : 1))
    const far = Math.hypot(Math.max(o.x, W() - o.x), Math.max(o.y, H() - o.y)) * 1.12
    const k = U()
    // 撕口一圈白色纸芯 + 投影：纸底接纸底时也看得出是「撕开了一个洞」（clip-path 会把元素自己的投影裁掉，所以另画一圈）
    let ring = null
    if (o.torn && el.parentNode) {
      const svg = overlay(el.parentNode, 999)
      ring = pathEl(svg, 'M0,0', th.core, 7 * k, { style: `filter: drop-shadow(0 ${(3 * k).toFixed(1)}px ${(5 * k).toFixed(1)}px rgba(0,0,0,.32))` })
      G().set(svg, { opacity: 0 })
      tl.set(svg, { opacity: 1 }, o.at)
      tl.set(svg, { opacity: 0 }, o.at + o.duration)
    }
    const prog = { r: 0 }
    const apply = () => {
      const pts = jag.map((j, i) => {
        const a = (i / n) * Math.PI * 2
        const r = prog.r * j
        return [o.x + Math.cos(a) * r, o.y + Math.sin(a) * r]
      })
      el.style.clipPath = prog.r >= far * 0.999 ? 'none' : `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`
      if (ring) ring.setAttribute('d', `M${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L')} Z`)
    }
    tl.set(el, { opacity: 1 }, o.at)
    tl.fromTo(prog, { r: 0 }, { r: far, duration: o.duration, ease: 'power2.inOut', onUpdate: apply, onStart: apply }, o.at)
    if (o.from) tl.set($(o.from), { opacity: 0 }, o.at + o.duration)
    return o.at + o.duration
  }
  /**
   * 新纸盖上：下一拍（to）像一张新纸从 dir 那一边滑进来盖住上一拍（from），带投影、落定时转正；上一拍压暗一点、盖满后隐藏。
   */
  function slideOver(tl, to, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ at: 0, duration: 0.7, dir: 'right', from: null, background: th.paper }, opts)
    const el = $(to)
    if (!el) return o.at
    const [dx, dy] = DIRS[o.dir] || DIRS.right
    const k = U()
    if (o.background && !el.style.background) el.style.background = o.background
    tl.set(el, { opacity: 1, boxShadow: `${-dx * 18 * k}px ${-dy * 18 * k}px ${40 * k}px rgba(0,0,0,.28)` }, o.at)
    tl.fromTo(el, { x: dx * W() * 1.05, y: dy * H() * 1.05, rotation: dx * 4 + dy * 2 }, { x: 0, y: 0, rotation: 0, duration: o.duration, ease: 'power3.out' }, o.at)
    if (o.from) {
      tl.fromTo($(o.from), { filter: 'brightness(1)' }, { filter: 'brightness(0.82)', duration: o.duration * 0.8, ease: 'none', immediateRender: false }, o.at)
      tl.set($(o.from), { opacity: 0, filter: 'none' }, o.at + o.duration)
    }
    tl.set(el, { boxShadow: 'none' }, o.at + o.duration)
    return o.at + o.duration
  }
  /**
   * 3D 翻页：上一拍绕左边（dir:"left"，默认）/ 右边翻过去，下一拍从背面翻上来 —— 一本剪贴簿翻到下一页。
   */
  function pageFlip(tl, from, to, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ at: 0, duration: 0.9, dir: 'left', background: th.paper }, opts)
    const a = $(from)
    const b = $(to)
    // 两页都垫上纸底：翻过去的是一整页，不是一堆零件各自转
    for (const el of [a, b]) if (el && o.background && !el.style.background) el.style.background = o.background
    const half = o.duration / 2
    const origin = o.dir === 'right' ? '100% 50%' : '0% 50%'
    const sign = o.dir === 'right' ? 1 : -1
    if (a) {
      G().set(a, { transformPerspective: W() * 1.6, transformOrigin: origin })
      tl.fromTo(a, { rotationY: 0, filter: 'brightness(1)' }, { rotationY: sign * 90, filter: 'brightness(0.55)', duration: half, ease: 'power2.in' }, o.at)
      tl.set(a, { opacity: 0, rotationY: 0, filter: 'none' }, o.at + half)
    }
    if (b) {
      G().set(b, { transformPerspective: W() * 1.6, transformOrigin: origin })
      tl.set(b, { opacity: 1 }, o.at + half)
      tl.fromTo(b, { rotationY: -sign * 90, filter: 'brightness(0.55)' }, { rotationY: 0, filter: 'brightness(1)', duration: half, ease: 'power2.out' }, o.at + half)
    }
    return o.at + half
  }
  /**
   * 马克笔涂满：几道粗马克笔来回涂满全屏（换拍），再整块淡掉露出下一拍 —— 手工感最强的一种换段。
   */
  function scribble(tl, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ at: 0, duration: 0.9, color: th.accent, parent: null, zIndex: 1000, from: null, to: null, seed: undefined }, opts)
    const rnd = rng(o.seed)
    const w = W()
    const h = H()
    const svg = overlay(host(o.parent || document.body), o.zIndex)
    const rows = 7
    // 笔宽 ≈ 两倍行距：每行起止的随机抖动、弧度加起来也不会在两行之间漏出一条缝
    const lw = (h / rows) * 2
    let d = ''
    for (let i = 0; i <= rows; i += 1) {
      const y = (h * i) / rows + (rnd() - 0.5) * lw * 0.2
      const x0 = i % 2 ? w + lw : -lw
      const x1 = i % 2 ? -lw : w + lw
      d += `${i ? 'L' : 'M'}${x0.toFixed(1)},${y.toFixed(1)} Q${(w / 2).toFixed(1)},${(y + (rnd() - 0.5) * lw * 0.6).toFixed(1)} ${x1.toFixed(1)},${(y + h / rows / 2).toFixed(1)} `
    }
    const p = pathEl(svg, d, o.color, lw)
    const cover = o.at + o.duration * 0.6
    drawPath(tl, p, o.at, o.duration * 0.6, 'power1.inOut')
    swapAt(tl, o.from, o.to, cover)
    tl.to(svg, { opacity: 0, scale: 1.04, transformOrigin: '50% 50%', duration: o.duration * 0.4, ease: 'power2.in' }, cover + 0.02)
    return cover
  }

  // ── 入场 ────────────────────────────────────────────────────────────
  /** 拍上：一巴掌拍上去 —— 大一点、歪一点地出现，压扁一下贴住（便签、照片贴墙、证据） */
  function stick(tl, target, opts) {
    const o = Object.assign({ at: 0, stagger: 0.12, seed: undefined }, opts)
    const rnd = rng(o.seed)
    const els = list(target)
    els.forEach((el, i) => {
      const r0 = rotOf(el)
      const t = o.at + i * o.stagger
      const tilt = (rnd() - 0.5) * 10
      tl.fromTo(el, { opacity: 0, scale: 1.12, rotation: r0 + tilt }, { opacity: 1, scale: 1, rotation: r0, duration: 0.14, ease: 'power3.in' }, t)
      tl.to(el, { scaleY: 0.95, scaleX: 1.03, duration: 0.06, yoyo: true, repeat: 1, ease: 'power1.out' }, t + 0.14)
    })
    return els.length ? o.at + (els.length - 1) * o.stagger + 0.26 : o.at
  }
  /** 纸片飘落：从上面左右摆着、转着飘下来落定（一张纸、一片叶子、一张钞票） */
  function flutter(tl, target, opts) {
    const o = Object.assign({ at: 0, duration: 1.4, sway: 70, stagger: 0.18, seed: undefined }, opts)
    const rnd = rng(o.seed)
    const els = list(target)
    const k = U()
    els.forEach((el, i) => {
      const [x0, y0] = posOf(el)
      const r0 = rotOf(el)
      const t = o.at + i * o.stagger
      const side = rnd() > 0.5 ? 1 : -1
      const amp = o.sway * k * (0.7 + rnd() * 0.6)
      tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.15, ease: 'none' }, t)
      // keyframes 只能放在 to() 里：起点用一个 set 摆好，再按关键帧飘下来
      tl.set(el, { x: x0 + side * amp, y: y0 - H() * 0.7, rotation: r0 + side * 25 }, t)
      tl.to(
        el,
        {
          keyframes: [
            { x: x0 - side * amp, y: y0 - H() * 0.42, rotation: r0 - side * 18, ease: 'sine.inOut' },
            { x: x0 + side * amp * 0.6, y: y0 - H() * 0.18, rotation: r0 + side * 12, ease: 'sine.inOut' },
            { x: x0 - side * amp * 0.25, y: y0 - H() * 0.04, rotation: r0 - side * 5, ease: 'sine.inOut' },
            { x: x0, y: y0, rotation: r0, ease: 'power2.out' }
          ],
          duration: o.duration
        },
        t
      )
    })
    return els.length ? o.at + (els.length - 1) * o.stagger + o.duration : o.at
  }
  /** 展开：像折着的纸从上沿（from:"top"）/ 左边往下 / 往右展开，展开时暗面变亮 */
  function unfold(tl, target, opts) {
    const o = Object.assign({ at: 0, from: 'top', duration: 0.5, stagger: 0.1 }, opts)
    const els = list(target)
    const vert = o.from === 'top' || o.from === 'bottom'
    const origin = { top: '50% 0%', bottom: '50% 100%', left: '0% 50%', right: '100% 50%' }[o.from] || '50% 0%'
    els.forEach((el, i) => {
      const t = o.at + i * o.stagger
      // 展开之前不显示（fromTo 会立刻套用起点，起点要是可见的就会提前露出一条细线）
      tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.04, ease: 'none' }, t)
      tl.set(el, { transformOrigin: origin }, t)
      // 纸片自带硬投影（filter: drop-shadow）：亮度接在它后面，别把投影顶掉
      const base = el.style.filter && el.style.filter !== 'none' ? `${el.style.filter} ` : ''
      tl.fromTo(el, { [vert ? 'scaleY' : 'scaleX']: 0.02, filter: `${base}brightness(0.7)` }, { [vert ? 'scaleY' : 'scaleX']: 1, filter: `${base}brightness(1)`, duration: o.duration, ease: 'back.out(1.4)', immediateRender: false }, t)
    })
    return els.length ? o.at + (els.length - 1) * o.stagger + o.duration : o.at
  }
  /** 剪出来：沿一条剪刀边（锯齿）从一边剪出来 —— 像剪刀把这一块从报纸上剪下来 */
  function cutIn(tl, target, opts) {
    const o = Object.assign({ at: 0, from: 'left', duration: 0.6, stagger: 0.12 }, opts)
    const els = list(target)
    els.forEach((el, i) => {
      const prog = { p: 0 }
      const teeth = 9
      const apply = () => {
        const p = prog.p * 100
        if (prog.p >= 0.999) {
          el.style.clipPath = 'none'
          return
        }
        const pts = []
        for (let j = 0; j <= teeth; j += 1) {
          const q = (j / teeth) * 100
          const z = j % 2 ? -2.5 : 2.5
          if (o.from === 'top' || o.from === 'bottom') pts.push(`${q}% ${(o.from === 'top' ? p + z : 100 - p - z).toFixed(1)}%`)
          else pts.push(`${(o.from === 'left' ? p + z : 100 - p - z).toFixed(1)}% ${q}%`)
        }
        const base = o.from === 'left' ? ['0% 100%', '0% 0%'] : o.from === 'right' ? ['100% 100%', '100% 0%'] : o.from === 'top' ? ['100% 0%', '0% 0%'] : ['100% 100%', '0% 100%']
        el.style.clipPath = `polygon(${[...base, ...(o.from === 'left' || o.from === 'right' ? pts : pts.reverse())].join(',')})`
      }
      const t = o.at + i * o.stagger
      // 剪之前不显示：建好时先藏起来（tl.set 往回拖时回到建好时的值）
      G().set(el, { opacity: 0 })
      tl.set(el, { opacity: 1 }, t)
      tl.fromTo(prog, { p: 0 }, { p: 1, duration: o.duration, ease: 'power1.inOut', onUpdate: apply, onStart: apply }, t)
    })
    return els.length ? o.at + (els.length - 1) * o.stagger + o.duration : o.at
  }
  /** 打字机：一个字一个字打出来（cps 每秒几个字；保留里面的 **强调** / ==荧光笔== 标记的样式） */
  function typeOn(tl, target, opts) {
    const o = Object.assign({ at: 0, cps: 14 }, opts)
    let t = o.at
    for (const el of list(target)) {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      const nodes = []
      while (walker.nextNode()) nodes.push(walker.currentNode)
      for (const node of nodes) {
        const frag = document.createDocumentFragment()
        for (const ch of [...node.textContent]) {
          const s = document.createElement('span')
          s.textContent = ch
          s.style.opacity = '0'
          frag.appendChild(s)
          if (ch.trim()) {
            tl.set(s, { opacity: 1 }, t)
            t += 1 / o.cps
          } else tl.set(s, { opacity: 1 }, t)
        }
        node.parentNode.replaceChild(frag, node)
      }
      tl.set(el, { opacity: 1 }, o.at)
    }
    return t
  }
  /** 发牌：一组照片 / 卡片从一个牌堆（from，默认画面下方正中）一张张甩到各自的位置，带着转 */
  function deal(tl, targets, opts) {
    const o = Object.assign({ at: 0, from: { x: W() / 2, y: H() * 1.15 }, stagger: 0.12, duration: 0.5, seed: undefined }, opts)
    const rnd = rng(o.seed)
    const els = list(targets)
    els.forEach((el, i) => {
      const b = boxOf(el, el.offsetParent)
      const [x0, y0] = posOf(el)
      const r0 = rotOf(el)
      const t = o.at + i * o.stagger
      tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.05 }, t)
      tl.fromTo(el, { x: x0 + (o.from.x - b.cx), y: y0 + (o.from.y - b.cy), rotation: r0 + (rnd() - 0.5) * 70, scale: 0.85 }, { x: x0, y: y0, rotation: r0, scale: 1, duration: o.duration, ease: 'back.out(1.3)' }, t)
    })
    return els.length ? o.at + (els.length - 1) * o.stagger + o.duration : o.at
  }
  /** 摆进来：挂在钉子上（绕上沿）摆进来、阻尼摆几下停住（价签、吊牌、相框） */
  function swing(tl, target, opts) {
    const o = Object.assign({ at: 0, amp: 22, duration: 1.2, stagger: 0.15 }, opts)
    const els = list(target)
    els.forEach((el, i) => {
      const r0 = rotOf(el)
      const t = o.at + i * o.stagger
      tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.08 }, t)
      tl.set(el, { transformOrigin: '50% 0%', rotation: r0 + o.amp * 1.4 }, t)
      const keys = [1, -0.62, 0.38, -0.2, 0.08, 0].map((f) => ({ rotation: r0 + o.amp * f, ease: 'sine.inOut' }))
      tl.to(el, { keyframes: keys, duration: o.duration }, t)
    })
    return els.length ? o.at + (els.length - 1) * o.stagger + o.duration : o.at
  }

  // ── 手绘注释（画在 parent / 元素所在的那一拍上；返回画完的时间点）──
  /** 一圈手画的圈：比外框大一点、首尾错开、略斜（手画的圈收不回原点）；也能圈住 { x, y, w, h } */
  function circle(tl, target, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ at: 0, duration: 0.55, color: th.red, width: 7, pad: 0.18, seed: undefined, parent: null }, opts)
    const rnd = rng(o.seed)
    const hostEl = hostOf(target, o)
    const b = boxOf(target, hostEl)
    const k = U()
    const svg = overlay(hostEl)
    // 横向留边按短边算：圈一条长横条时不会圈得比横条宽出一大截（竖向照旧多留一点，手画的圈总是偏扁偏高）
    const rx = b.w / 2 + Math.min(b.w, b.h) * o.pad + 14 * k
    const ry = (b.h / 2) * (1 + o.pad * 1.6) + 10 * k
    const tilt = (rnd() - 0.5) * 0.25
    const pts = []
    const turns = 1.12
    const n = 40
    for (let i = 0; i <= n; i += 1) {
      const a = -Math.PI * 0.62 + (i / n) * Math.PI * 2 * turns
      const wob = 1 + (rnd() - 0.5) * 0.05 + (i / n) * 0.06
      const x = Math.cos(a) * rx * wob
      const y = Math.sin(a) * ry * wob
      pts.push([b.cx + x * Math.cos(tilt) - y * Math.sin(tilt), b.cy + x * Math.sin(tilt) + y * Math.cos(tilt)])
    }
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
    return drawPath(tl, pathEl(svg, d, o.color, o.width * k), o.at, o.duration)
  }
  /** 手画下划线：微弯、两头略翘，可以 double:true 画两道 */
  function underline(tl, target, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ at: 0, duration: 0.35, color: th.red, width: 7, double: false, seed: undefined, parent: null }, opts)
    const rnd = rng(o.seed)
    const hostEl = hostOf(target, o)
    const b = boxOf(target, hostEl)
    const k = U()
    const svg = overlay(hostEl)
    let end = o.at
    for (let j = 0; j < (o.double ? 2 : 1); j += 1) {
      const y = b.y + b.h + (6 + j * 12) * k
      const x0 = b.x - 6 * k
      const x1 = b.x + b.w + 6 * k
      const d = `M${x0.toFixed(1)},${(y + (rnd() - 0.5) * 6 * k).toFixed(1)} Q${((x0 + x1) / 2).toFixed(1)},${(y + 8 * k).toFixed(1)} ${x1.toFixed(1)},${(y - 4 * k).toFixed(1)}`
      end = drawPath(tl, pathEl(svg, d, o.color, o.width * k), o.at + j * 0.12, o.duration)
    }
    return end
  }
  /** 手画箭头：从 from 的边上画到 to 的边上（元素或 { x, y }），弯一点，箭头在后半程画出来 */
  function arrow(tl, from, to, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ at: 0, duration: 0.6, color: th.red, width: 7, bend: 0.22, parent: null }, opts)
    const hostEl = (o.parent && $(o.parent)) || hostOf(to, o)
    const a = boxOf(from, hostEl)
    const b = boxOf(to, hostEl)
    const k = U()
    const svg = overlay(hostEl)
    const edge = (B, tx, ty) => {
      const dx = tx - B.cx
      const dy = ty - B.cy
      if (!B.w || !B.h) return [B.cx, B.cy]
      const t = Math.min(dx ? (B.w / 2 + 14 * k) / Math.abs(dx) : Infinity, dy ? (B.h / 2 + 14 * k) / Math.abs(dy) : Infinity)
      return t < 1 ? [B.cx + dx * t, B.cy + dy * t] : [B.cx, B.cy]
    }
    const [x0, y0] = edge(a, b.cx, b.cy)
    const [x1, y1] = edge(b, a.cx, a.cy)
    const mx = (x0 + x1) / 2 - (y1 - y0) * o.bend
    const my = (y0 + y1) / 2 + (x1 - x0) * o.bend
    const shaft = pathEl(svg, `M${x0.toFixed(1)},${y0.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`, o.color, o.width * k)
    const ang = Math.atan2(y1 - my, x1 - mx)
    const hl = 34 * k
    const hx = (s) => (x1 - Math.cos(ang + s * 0.5) * hl).toFixed(1)
    const hy = (s) => (y1 - Math.sin(ang + s * 0.5) * hl).toFixed(1)
    const head = pathEl(svg, `M${hx(1)},${hy(1)} L${x1.toFixed(1)},${y1.toFixed(1)} L${hx(-1)},${hy(-1)}`, o.color, o.width * k)
    drawPath(tl, shaft, o.at, o.duration * 0.72)
    return drawPath(tl, head, o.at + o.duration * 0.68, o.duration * 0.32, 'power2.out')
  }
  /** 黑条涂掉：一条黑色马克笔条从左往右盖住（解密文件、「这一段被删了」） */
  function redact(tl, target, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ at: 0, duration: 0.35, color: th.ink, pad: 6, parent: null }, opts)
    const hostEl = hostOf(target, o)
    const b = boxOf(target, hostEl)
    const k = U()
    isolate(hostEl)
    const bar = div({ position: 'absolute', left: `${b.x - o.pad * k}px`, top: `${b.y - o.pad * 0.6 * k}px`, width: `${b.w + o.pad * 2 * k}px`, height: `${b.h + o.pad * 1.2 * k}px`, background: o.color, transformOrigin: '0% 50%', zIndex: '60', borderRadius: `${3 * k}px` }, hostEl)
    bar.className = 'c-redact'
    G().set(bar, { scaleX: 0, rotation: -0.8 })
    tl.to(bar, { scaleX: 1, duration: o.duration, ease: 'power2.out' }, o.at)
    return o.at + o.duration
  }
  /** 调查板红线：两个点 / 图钉之间拉一根带一点下垂的红线（毛线），从 A 牵到 B */
  function string(tl, from, to, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ at: 0, duration: 0.6, color: th.red, width: 4, sag: 0.12, parent: null }, opts)
    const hostEl = (o.parent && $(o.parent)) || hostOf(from, o)
    const a = boxOf(from, hostEl)
    const b = boxOf(to, hostEl)
    const k = U()
    const svg = overlay(hostEl, 55)
    const len = Math.hypot(b.cx - a.cx, b.cy - a.cy)
    const mx = (a.cx + b.cx) / 2
    const my = (a.cy + b.cy) / 2 + len * o.sag
    const p = pathEl(svg, `M${a.cx.toFixed(1)},${a.cy.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${b.cx.toFixed(1)},${b.cy.toFixed(1)}`, o.color, o.width * k, { style: `filter: drop-shadow(${2 * k}px ${3 * k}px 0 rgba(0,0,0,.25))` })
    return drawPath(tl, p, o.at, o.duration, 'power1.inOut')
  }
  /** 手写批注：一行手写字（主题的手写字体），从左往右「写」出来；返回 { el, write(tl, { at, duration }) } */
  function scrawl(parent, text, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ x: W() / 2, y: H() / 2, size: 54, color: th.red, rotate: -4, font: th.font.hand }, opts)
    const el = div({ position: 'absolute', left: `${o.x}px`, top: `${o.y}px`, fontFamily: o.font, fontWeight: '700', fontSize: `${o.size}px`, color: o.color, whiteSpace: 'nowrap', lineHeight: '1.1' }, host(parent), inline(text))
    el.className = 'c-scrawl'
    center(el, o)
    G().set(el, { clipPath: 'inset(0% 100% 0% 0%)' })
    return {
      el,
      write(tl, q) {
        const p = Object.assign({ at: 0, duration: Math.max(0.4, [...String(text)].length * 0.07) }, q)
        const prog = { v: 100 }
        tl.fromTo(prog, { v: 100 }, { v: 0, duration: p.duration, ease: 'none', onUpdate: () => (el.style.clipPath = `inset(-20% ${prog.v.toFixed(2)}% -20% -5%)`) }, p.at)
        return p.at + p.duration
      }
    }
  }

  // ── 物件动画 ────────────────────────────────────────────────────────
  /** 扇形展开：几张叠在一起的照片 / 卡片捏着下沿扇形展开、停 hold 秒、再收回（close:false 不收） */
  function fan(tl, targets, opts) {
    const o = Object.assign({ at: 0, spread: 50, hold: 1, close: true, duration: 0.5, pivot: 0.8 }, opts)
    const els = list(targets)
    const n = els.length
    els.forEach((el, i) => {
      const r0 = rotOf(el)
      const [x0, y0] = posOf(el)
      const ang = n > 1 ? -o.spread / 2 + (o.spread * i) / (n - 1) : 0
      /**
       * 捏着下沿（中心往下 pivot 个自身高）扇开：不中途改 transformOrigin（照片本来就歪着，改支点会跳一下），
       * 换成绕中心转 φ + 把中心挪到绕支点转过去的位置：Δ = (D·sinφ, D·(1 − cosφ))
       */
      const D = (el.offsetHeight || 0) * o.pivot
      const phi = (ang * Math.PI) / 180
      tl.to(el, { rotation: r0 + ang, x: x0 + D * Math.sin(phi), y: y0 + D * (1 - Math.cos(phi)), duration: o.duration, ease: 'back.out(1.6)' }, o.at + i * 0.04)
      if (o.close) tl.to(el, { rotation: r0, x: x0, y: y0, duration: o.duration * 0.8, ease: 'power2.in' }, o.at + o.duration + o.hold)
    })
    return o.at + o.duration + (o.close ? o.hold + o.duration * 0.8 : 0)
  }
  /** 洗牌：最上面那张往一边抽出来、塞到最底下，一张接一张（看完一张换下一张） */
  function shuffle(tl, targets, opts) {
    const o = Object.assign({ at: 0, every: 0.9, rounds: null, dir: 1 }, opts)
    const els = list(targets)
    const n = els.length
    const rounds = o.rounds === null ? n - 1 : o.rounds
    const k = U()
    els.forEach((el, i) => G().set(el, { zIndex: 100 + i }))
    for (let r = 0; r < rounds; r += 1) {
      const top = els[(n - 1 - (r % n) + n) % n]
      const t = o.at + r * o.every
      const [x0, y0] = posOf(top)
      tl.to(top, { x: x0 + o.dir * 380 * k, rotation: `+=${o.dir * 8}`, duration: 0.25, ease: 'power2.out' }, t)
      tl.set(top, { zIndex: 100 - r - 1 }, t + 0.25)
      tl.to(top, { x: x0, y: y0, rotation: `-=${o.dir * 8}`, duration: 0.3, ease: 'power2.inOut' }, t + 0.25)
    }
    return o.at + rounds * o.every
  }
  /** 显影：照片从一片发白发灰慢慢显出颜色（拍立得 / 老照片 / 证据照片）；目标给 C.photo 返回的 pic 或里面的 img */
  function develop(tl, target, opts) {
    const o = Object.assign({ at: 0, duration: 1.4 }, opts)
    for (const el of list(target)) {
      // 传的是整张照片（自带投影）也不丢投影：显影的滤镜接在原来的后面
      const base = el.style.filter && el.style.filter !== 'none' ? `${el.style.filter} ` : ''
      tl.fromTo(el, { filter: `${base}brightness(1.9) saturate(0) contrast(0.55) blur(2px)` }, { filter: `${base}brightness(1) saturate(1) contrast(1) blur(0px)`, duration: o.duration, ease: 'power1.out' }, o.at)
    }
    return o.at + o.duration
  }
  /** 数字滚动：元素里的数字从 from 滚到 to（decimals 位小数，prefix / suffix 前后缀，zh:true ≥ 1 万用万 / 亿） */
  function counter(tl, target, opts) {
    const o = Object.assign({ at: 0, from: 0, to: 100, duration: 1, decimals: 0, prefix: '', suffix: '', zh: false }, opts)
    const els = list(target)
    const fmt = (v) => {
      if (o.zh && Math.abs(o.to) >= 1e4) {
        const unit = Math.abs(o.to) >= 1e8 ? [1e8, '亿'] : [1e4, '万']
        return `${o.prefix}${(v / unit[0]).toFixed(Math.max(1, o.decimals))}${unit[1]}${o.suffix}`
      }
      return `${o.prefix}${v.toFixed(o.decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${o.suffix}`
    }
    const v = { n: o.from }
    for (const el of els) el.textContent = fmt(o.from)
    tl.to(v, { n: o.to, duration: o.duration, ease: 'power2.out', onUpdate: () => els.forEach((el) => (el.textContent = fmt(v.n))) }, o.at)
    return o.at + o.duration
  }
  /** 纸片抖一下：一张纸被风吹 / 被碰了一下，轻轻扭几下停住（重点物件、「注意这里」） */
  function wobble(tl, target, opts) {
    const o = Object.assign({ at: 0, amp: 4, duration: 0.6 }, opts)
    for (const el of list(target)) {
      const r0 = rotOf(el)
      tl.to(el, { keyframes: [1, -0.7, 0.45, -0.2, 0].map((f) => ({ rotation: r0 + o.amp * f, scale: 1 + 0.025 * Math.abs(f) })), duration: o.duration, ease: 'sine.inOut' }, o.at)
    }
    return o.at + o.duration
  }

  // ── 摆位 ────────────────────────────────────────────────────────────
  /**
   * 几张东西怎么摆：返回 n 个 { x, y, rotate } 的中心点（px），area = { x, y, w, h } 能摆的那块（默认画面里留一圈边）。
   * pinboard 调查板（错落成两三排、各自歪一点）/ scatter 散落（不重叠的随机）/ grid 整齐排 / fan 扇形一排 / column 竖排 / row 横排 / circle 围一圈
   */
  function layout(kind, n, opts) {
    const o = Object.assign({ area: null, seed: undefined, tilt: 6 }, opts)
    const rnd = rng(o.seed)
    const a = o.area || { x: W() * 0.08, y: H() * 0.12, w: W() * 0.84, h: H() * 0.76 }
    const out = []
    const m = Math.max(1, Math.round(n))
    // 先按区域长宽比估列数，定下行数后再把列数收紧（4 张是 2×2，不是 3 + 1）；最后一行不满时居中
    const rows = Math.ceil(m / Math.ceil(Math.sqrt(m * (a.w / a.h))))
    const cols = Math.ceil(m / rows)
    const cell = (i) => {
      const row = Math.floor(i / cols)
      const inRow = row === rows - 1 ? m - cols * (rows - 1) : cols
      return [a.x + a.w / 2 + ((i % cols) - (inRow - 1) / 2) * (a.w / cols), a.y + (row + 0.5) * (a.h / rows)]
    }
    for (let i = 0; i < m; i += 1) {
      if (kind === 'grid') {
        const [x, y] = cell(i)
        out.push({ x, y, rotate: 0 })
      } else if (kind === 'row' || kind === 'column') {
        const f = m === 1 ? 0.5 : i / (m - 1)
        out.push(kind === 'row' ? { x: a.x + a.w * (0.1 + 0.8 * f), y: a.y + a.h / 2, rotate: 0 } : { x: a.x + a.w / 2, y: a.y + a.h * (0.1 + 0.8 * f), rotate: 0 })
      } else if (kind === 'fan') {
        const f = m === 1 ? 0.5 : i / (m - 1)
        const ang = (-28 + 56 * f) * (Math.PI / 180)
        out.push({ x: a.x + a.w / 2 + Math.sin(ang) * a.w * 0.42, y: a.y + a.h * 0.62 - Math.cos(ang) * a.h * 0.22, rotate: (-28 + 56 * f) * 0.8 })
      } else if (kind === 'circle') {
        const ang = (i / m) * Math.PI * 2 - Math.PI / 2
        out.push({ x: a.x + a.w / 2 + Math.cos(ang) * a.w * 0.38, y: a.y + a.h / 2 + Math.sin(ang) * a.h * 0.38, rotate: (rnd() - 0.5) * o.tilt })
      } else {
        // pinboard / scatter：格子里随机挪一点（scatter 挪得多），各自歪一点
        const [x, y] = cell(i)
        const j = kind === 'scatter' ? 0.32 : 0.16
        out.push({ x: x + (rnd() - 0.5) * (a.w / cols) * j * 2, y: y + (rnd() - 0.5) * (a.h / rows) * j * 2, rotate: (rnd() - 0.5) * 2 * o.tilt })
      }
    }
    return out
  }

  // ── 第三版：抠像合成 / 屏幕效果 / 字的出法（22 条 Vox / EarnEdits 参考片）────────────────
  /** 等一件事做完再出帧（图片解码、像素处理）：MG.delay 有就交给它 */
  const waitFor = (p) => {
    if (window.MG && typeof MG.delay === 'function') MG.delay(p)
    return p
  }
  /** 读一张图的像素（kb-media 带 CORS 头）：返回 { img, w, h }；读不了 reject */
  function loadPixels(src) {
    return new Promise((resolve, reject) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => resolve({ img, w: img.naturalWidth || img.width, h: img.naturalHeight || img.height })
      img.onerror = () => reject(new Error(`图片读不出来：${src}`))
      img.src = src
    })
  }
  const imgEl = (src, css, parent) => {
    const img = document.createElement('img')
    if (src) img.src = src
    img.draggable = false
    Object.assign(img.style, { position: 'absolute', display: 'block', pointerEvents: 'none' }, css)
    parent.appendChild(img)
    return img
  }

  /**
   * 字插在人后（「GUCCI」压在人身后、人挡住字的一截）：底 = 原照片、中间 = 大字、上面 = 同一张照片抠出来的人（cutout_asset trim:false，和原图一样大）。
   * C.layered(parent, { x, y, w, h, src, front, text, size, color, stroke, face: 'fill' | 'outline', textY: 0.32, font, border: 0, rotate })
   *   → { el, back, text, front }（三层各自能动：text 用 C.slam / C.scramble，front 用 C.slide…）
   */
  function layered(parent, opts) {
    ensureCss()
    const th = themeOf(opts && opts.theme)
    const k = U()
    const o = Object.assign({ x: W() / 2, y: H() / 2, w: 640, h: 820, src: '', front: '', text: 'TITLE', size: 200, color: th.yellow, stroke: th.ink, face: 'fill', textY: 0.32, font: th.font.head, border: 0, frame: '#fdfcf8', rotate: 0, shadow: true }, opts)
    const b = o.border
    const el = div({ position: 'absolute', left: `${o.x}px`, top: `${o.y}px`, width: `${o.w + b * 2}px`, height: `${o.h + b * 2}px`, background: b ? o.frame : 'transparent', boxSizing: 'border-box' }, host(parent))
    el.className = 'c-layered'
    if (o.shadow && b) el.style.filter = hardShadow(th, k)
    const box = div({ position: 'absolute', left: `${b}px`, top: `${b}px`, width: `${o.w}px`, height: `${o.h}px`, overflow: 'hidden', background: th.dark ? '#2e3566' : '#d8d0bf' }, el)
    const fill = { left: '0', top: '0', width: '100%', height: '100%', objectFit: 'cover' }
    const back = imgEl(o.src, fill, box)
    const outline = o.face === 'outline'
    const text = div(
      {
        position: 'absolute',
        left: '-10%',
        right: '-10%',
        top: `${(o.textY * 100).toFixed(1)}%`,
        transform: 'translateY(-50%)',
        textAlign: 'center',
        fontFamily: o.font,
        fontWeight: '900',
        fontSize: `${o.size}px`,
        lineHeight: '0.9',
        letterSpacing: '-0.02em',
        whiteSpace: 'pre',
        color: outline ? 'transparent' : o.color,
        WebkitTextStroke: outline ? `${Math.max(2, o.size * 0.035).toFixed(1)}px ${o.color}` : `${Math.max(1, o.size * 0.02).toFixed(1)}px ${o.stroke}`,
        textShadow: outline ? 'none' : `${px(6 * k)} ${px(8 * k)} 0 ${th.shadow}`
      },
      box,
      inline(o.text)
    )
    text.className = 'c-layered-text'
    const front = imgEl(o.front, fill, box)
    if (!o.front) front.style.display = 'none'
    center(el, o)
    return { el, back, text, front }
  }

  /**
   * 破框（Supreme 那条：人从圆框里伸出头）：圆里放原照片、圆线描一圈、抠出来的人（cutout_asset trim:false）在圆心以上那半再画一次盖在圆线上。
   * C.popOut(parent, { x, y, size: 420, src, front, ring, ringWidth: 6, plate, mode: 'top' | 'all', scale: 1, rotate })
   *   → { el, disc, ring, front }。x / y 是圆心；照片按宽 = size × scale 放、下沿贴着圆的下沿
   */
  function popOut(parent, opts) {
    ensureCss()
    const th = themeOf(opts && opts.theme)
    const k = U()
    const o = Object.assign({ x: W() / 2, y: H() / 2, size: 420, src: '', front: '', ring: th.ink, ringWidth: 6, plate: th.paper2 || '#f4efe4', mode: 'top', scale: 1, rotate: 0, shadow: true }, opts)
    const s = o.size
    const tall = s * 1.45
    const el = div({ position: 'absolute', left: `${o.x}px`, top: `${o.y - (tall - s) / 2}px`, width: `${s}px`, height: `${tall}px` }, host(parent))
    el.className = 'c-popout'
    const pw = s * o.scale
    const photoCss = { left: `${(s - pw) / 2}px`, bottom: '0', width: `${pw}px`, height: 'auto' }
    const disc = div({ position: 'absolute', left: '0', top: `${tall - s}px`, width: `${s}px`, height: `${s}px`, borderRadius: '50%', overflow: 'hidden', background: o.plate }, el)
    if (o.shadow) disc.style.boxShadow = `${px(10 * k)} ${px(14 * k)} 0 ${th.shadow}`
    imgEl(o.src, photoCss, disc)
    const ring = div({ position: 'absolute', left: '0', top: `${tall - s}px`, width: `${s}px`, height: `${s}px`, borderRadius: '50%', boxSizing: 'border-box', border: `${o.ringWidth * k}px solid ${o.ring}` }, el)
    const front = imgEl(o.front, photoCss, el)
    if (!o.front) front.style.display = 'none'
    // top：只有圆心以上那半盖在圆线上（头和肩膀伸出去，身体还在圆里）
    if (o.mode !== 'all') front.style.clipPath = `inset(0 0 ${(s / 2).toFixed(1)}px 0)`
    center(el, o)
    return { el, disc, ring, front }
  }

  /**
   * 沿抠像轮廓一圈圈往外扩的同心环（巴菲特那条：红白剪纸环、边一直在轻轻扭）。src 给抠好的透明 PNG（cutout_asset）。
   * const c = C.contour(parent, { x, y, w, h, src, colors: [th.red, '#fff'], width: 22, rings: 7, wobble: 1 })  → { el, img, play }
   *   c.play(tl, { at, duration, speed: 0.6 })  环往外流（不调就是静止的环）。环按像素现算（轮廓的距离场，一张图算一次）
   */
  function contour(parent, opts) {
    ensureCss()
    const th = themeOf(opts && opts.theme)
    const k = U()
    const o = Object.assign({ x: W() / 2, y: H() / 2, w: 520, h: 700, src: '', colors: [th.red, '#ffffff'], width: 22, rings: 7, wobble: 1, res: 420 }, opts)
    const ringW = o.width * k
    const pad = Math.ceil(ringW * o.rings)
    const ew = o.w + pad * 2
    const eh = o.h + pad * 2
    const el = div({ position: 'absolute', left: `${o.x}px`, top: `${o.y}px`, width: `${ew}px`, height: `${eh}px` }, host(parent))
    el.className = 'c-contour'
    const canvas = document.createElement('canvas')
    Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', width: `${ew}px`, height: `${eh}px` })
    el.appendChild(canvas)
    const img = imgEl(o.src, { left: `${pad}px`, top: `${pad}px`, width: `${o.w}px`, height: `${o.h}px`, objectFit: 'contain' }, el)
    G().set(el, { xPercent: -50, yPercent: -50, rotation: Number(o.rotate) || 0 })
    // 颜色数组（list() 是选元素用的，颜色字符串不能交给它）
    const cols = (Array.isArray(o.colors) ? o.colors : [o.colors]).map(String)
    const rgbOf = cols.map((c) => rgb01(c).map((v) => Math.round(v * 255)))
    let field = null
    let cw = 0
    let ch = 0
    let scale = 1
    let imgData = null
    const draw = (phase) => {
      // 补间的 onUpdate 里抛错会卡住整条时间线：没准备好 / 没颜色就不画
      if (!field || !imgData || !rgbOf.length) return
      const d = imgData.data
      const maxR = o.rings * ringW
      for (let y = 0; y < ch; y += 1) {
        for (let x = 0; x < cw; x += 1) {
          const i = y * cw + x
          const dist = field[i] * scale
          const p = i * 4
          if (dist <= 0 || dist > maxR) {
            d[p + 3] = 0
            continue
          }
          const wob = o.wobble ? o.wobble * ringW * 0.22 * (Math.sin(x * 0.09 + phase * 2.1) + Math.cos(y * 0.07 - phase * 1.7)) : 0
          const idx = Math.floor((dist - phase * ringW + wob + ringW * 1000) / ringW)
          const c = rgbOf[((idx % rgbOf.length) + rgbOf.length) % rgbOf.length]
          d[p] = c[0]
          d[p + 1] = c[1]
          d[p + 2] = c[2]
          // 最外一圈慢慢淡掉
          d[p + 3] = Math.round(255 * Math.min(1, (maxR - dist) / (ringW * 0.8)))
        }
      }
      canvas.getContext('2d').putImageData(imgData, 0, 0)
    }
    const ready = o.src
      ? loadPixels(o.src)
        .then(({ img: im, w: iw, h: ih }) => {
          // 低分辨率算距离场（长边 res），画的时候 CSS 放大：环本来就是软的
          const kRes = Math.min(1, o.res / Math.max(ew, eh))
          cw = Math.max(8, Math.round(ew * kRes))
          ch = Math.max(8, Math.round(eh * kRes))
          scale = ew / cw
          canvas.width = cw
          canvas.height = ch
          const tmp = document.createElement('canvas')
          tmp.width = cw
          tmp.height = ch
          const tx = tmp.getContext('2d')
          // contain：和上面那张 img 同一个摆法
          const fit = Math.min(o.w / iw, o.h / ih)
          const dw = iw * fit
          const dh = ih * fit
          tx.drawImage(im, (pad + (o.w - dw) / 2) / scale, (pad + (o.h - dh) / 2) / scale, dw / scale, dh / scale)
          const a = tx.getImageData(0, 0, cw, ch).data
          // 两遍倒角距离（3-4）：主体里面 0，外面 = 离主体多远（低分辨率像素）
          const INF = 1e9
          field = new Float32Array(cw * ch)
          for (let i = 0; i < cw * ch; i += 1) field[i] = a[i * 4 + 3] > 110 ? 0 : INF
          const at = (x, y) => (x < 0 || y < 0 || x >= cw || y >= ch ? INF : field[y * cw + x])
          for (let y = 0; y < ch; y += 1)
            for (let x = 0; x < cw; x += 1) {
              const i = y * cw + x
              if (!field[i]) continue
              field[i] = Math.min(field[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414)
            }
          for (let y = ch - 1; y >= 0; y -= 1)
            for (let x = cw - 1; x >= 0; x -= 1) {
              const i = y * cw + x
              if (!field[i]) continue
              field[i] = Math.min(field[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414)
            }
          imgData = canvas.getContext('2d').createImageData(cw, ch)
          draw(0)
        })
        .catch((e) => warn(`C.contour：${e.message}（同心环没画）`))
      : Promise.resolve()
    waitFor(ready)
    const play = (tl, popts) => {
      const p = Object.assign({ at: 0, duration: 3, speed: 0.6 }, popts)
      const v = { t: 0 }
      tl.fromTo(v, { t: 0 }, { t: p.duration * p.speed, duration: p.duration, ease: 'none', onUpdate: () => draw(v.t) }, p.at)
      return p.at + p.duration
    }
    return { el, img, play }
  }

  /**
   * 一两帧的屏幕效果（切点上的重音）：negative 去色反相（闪回）/ white 白闪 / black 黑一下 / tv 老电视雪花 + 扫描线。
   * C.flash(tl, { at, kind: 'negative', frames: 2, fps: 30, target })  target = 被反相的那一层（默认 .c-stage）；返回结束时间
   */
  function flash(tl, opts) {
    const o = Object.assign({ at: 0, kind: 'negative', frames: 2, fps: 30, target: null }, opts)
    const dur = Math.max(1, o.frames) / o.fps
    if (o.kind === 'negative') {
      const t = $(o.target) || document.querySelector('.c-stage') || document.body
      tl.set(t, { filter: 'invert(1) grayscale(1) contrast(1.25)' }, o.at)
      tl.set(t, { filter: 'none' }, o.at + dur)
      return o.at + dur
    }
    const el = div({ position: 'fixed', left: '0', top: '0', width: `${W()}px`, height: `${H()}px`, zIndex: '9999', pointerEvents: 'none', opacity: '0', background: o.kind === 'black' ? '#000' : '#fff' }, document.body)
    el.className = 'c-flash'
    if (o.kind === 'tv') {
      // 雪花：固定种子的噪点 + 扫描线（每帧换一张，画 3 张轮着用）
      el.style.background = '#111'
      const rnd = rng(o.seed)
      const frames = []
      for (let f = 0; f < 3; f += 1) {
        const c = document.createElement('canvas')
        c.width = 240
        c.height = Math.round((240 * H()) / W())
        const x = c.getContext('2d')
        const id = x.createImageData(c.width, c.height)
        for (let i = 0; i < id.data.length; i += 4) {
          const v = Math.floor(rnd() * 255)
          id.data[i] = id.data[i + 1] = id.data[i + 2] = v
          id.data[i + 3] = 255
        }
        x.putImageData(id, 0, 0)
        x.fillStyle = 'rgba(0,0,0,0.35)'
        for (let yy = 0; yy < c.height; yy += 3) x.fillRect(0, yy, c.width, 1)
        Object.assign(c.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', opacity: '0', imageRendering: 'pixelated' })
        el.appendChild(c)
        frames.push(c)
      }
      // 中间一块白（电视换台那一下）
      const bar = div({ position: 'absolute', left: '15%', right: '15%', top: '44%', height: '12%', background: '#fff', opacity: '0' }, el)
      const n = Math.max(3, o.frames)
      for (let f = 0; f < n; f += 1) {
        const t = o.at + f / o.fps
        frames.forEach((c, j) => tl.set(c, { opacity: j === f % 3 && f < n - 1 ? 1 : 0 }, t))
        tl.set(bar, { opacity: f === n - 1 ? 1 : 0 }, t)
      }
      tl.set(el, { opacity: 1 }, o.at)
      tl.set(el, { opacity: 0 }, o.at + n / o.fps)
      return o.at + n / o.fps
    }
    tl.set(el, { opacity: 1 }, o.at)
    tl.set(el, { opacity: 0 }, o.at + dur)
    return o.at + dur
  }

  /**
   * 窗格 / 百叶窗光影（Michelin / 营销心理学那条）：几道斜的明暗带压在画面上、慢慢走。放在 S.el（不跟镜头）或某一拍里。
   * const g = C.gobo(parent, { angle: -28, count: 4, strength: 0.2 })  → { el, drift }；g.drift(tl, { at, duration, dist: 0.25 })
   */
  function gobo(parent, opts) {
    const o = Object.assign({ angle: -28, count: 4, strength: 0.2, warm: '#fff2d6', z: 40 }, opts)
    const host0 = host(parent)
    isolate(host0)
    const L = Math.hypot(W(), H()) * 2
    const box = div({ position: 'absolute', left: `${(W() - L) / 2}px`, top: `${(H() - L) / 2}px`, width: `${L}px`, height: `${L}px`, pointerEvents: 'none', zIndex: String(o.z), transform: `rotate(${o.angle}deg)` }, host0)
    box.className = 'c-gobo'
    // 一个周期 = 画面对角线 / count：斜着看过去正好 count 道窗格
    const band = Math.hypot(W(), H()) / (Math.max(1, o.count) * 2)
    const s = Math.max(0.02, Math.min(0.9, o.strength))
    const shade = div({ position: 'absolute', inset: '0', mixBlendMode: 'multiply', filter: `blur(${(band * 0.08).toFixed(1)}px)`, background: `repeating-linear-gradient(90deg, rgba(0,0,0,0) 0, rgba(0,0,0,${(s * 0.9).toFixed(3)}) ${(band * 0.35).toFixed(1)}px, rgba(0,0,0,${(s * 0.9).toFixed(3)}) ${(band * 0.65).toFixed(1)}px, rgba(0,0,0,0) ${band.toFixed(1)}px, rgba(0,0,0,0) ${(band * 2).toFixed(1)}px)` }, box)
    const light = div({ position: 'absolute', inset: '0', mixBlendMode: 'soft-light', background: `repeating-linear-gradient(90deg, rgba(255,255,255,0) 0, rgba(255,255,255,0) ${(band * 1.1).toFixed(1)}px, ${o.warm} ${(band * 1.5).toFixed(1)}px, rgba(255,255,255,0) ${(band * 1.9).toFixed(1)}px, rgba(255,255,255,0) ${(band * 2).toFixed(1)}px)`, opacity: String(Math.min(0.8, s * 1.3)) }, box)
    const drift = (tl, dopts) => {
      const d = Object.assign({ at: 0, duration: 6, dist: 0.25 }, dopts)
      tl.fromTo([shade, light], { x: 0 }, { x: band * 2 * d.dist * 4, duration: d.duration, ease: 'none' }, d.at)
      return d.at + d.duration
    }
    return { el: box, drift }
  }

  /** 把目标里的字拆成一个个 span（保留里面的 **强调** 样式），返回 span 列表（空白不算） */
  function splitChars(el) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    const nodes = []
    while (walker.nextNode()) nodes.push(walker.currentNode)
    const spans = []
    for (const node of nodes) {
      const frag = document.createDocumentFragment()
      for (const ch of [...node.textContent]) {
        const s = document.createElement('span')
        s.textContent = ch
        frag.appendChild(s)
        if (ch.trim()) spans.push(s)
      }
      node.parentNode.replaceChild(frag, node)
    }
    return spans
  }
  /**
   * 乱序拼出（MICHELIN GUIDE / EDITORS 那种）：字母不按顺序、每一拍随机多亮几个，很快拼齐；flicker:true 先闪一帧别的字母。
   * C.scramble(tl, 目标, { at, duration: 0.6, flicker: true, seed })  → 拼齐的时间
   */
  function scramble(tl, target, opts) {
    const o = Object.assign({ at: 0, duration: 0.6, flicker: true, fps: 15, seed: undefined }, opts)
    const rnd = rng(o.seed)
    const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    for (const el of list(target)) {
      const spans = splitChars(el)
      const order = spans.map((s, i) => [rnd(), i]).sort((a, b) => a[0] - b[0])
      order.forEach(([, i], rank) => {
        const s = spans[i]
        const t = o.at + (rank / Math.max(1, spans.length)) * o.duration
        G().set(s, { opacity: 0 })
        const real = s.textContent
        if (o.flicker && /[A-Za-z0-9]/.test(real)) {
          // 先闪一帧别的字母：真字和假字叠在一起，按时间切透明度（往回拖时间轴也对）
          s.style.position = 'relative'
          s.textContent = ''
          const r = document.createElement('span')
          r.textContent = real
          const f = document.createElement('span')
          f.textContent = ABC[Math.floor(rnd() * ABC.length)]
          Object.assign(f.style, { position: 'absolute', left: '0', top: '0' })
          s.append(r, f)
          G().set(f, { opacity: 0 })
          tl.set(s, { opacity: 1 }, t)
          tl.set(r, { opacity: 0 }, t)
          tl.set(f, { opacity: 1 }, t)
          tl.set(r, { opacity: 1 }, t + 1 / o.fps)
          tl.set(f, { opacity: 0 }, t + 1 / o.fps)
        } else tl.set(s, { opacity: 1 }, t)
      })
      tl.set(el, { opacity: 1 }, o.at)
    }
    return o.at + o.duration + 1 / o.fps
  }
  /**
   * 写出来（签名 / 手写大字）：一道软边从左往右扫过，扫过的露出来（Jensen Huang 那条）。CSS 遮罩，什么元素都能用。
   * C.writeOn(tl, 目标, { at, duration: 0.9, feather: 0.08, dir: 'right' | 'left' | 'down' })
   */
  function writeOn(tl, target, opts) {
    const o = Object.assign({ at: 0, duration: 0.9, feather: 0.08, dir: 'right', ease: 'power1.inOut' }, opts)
    const deg = o.dir === 'left' ? 270 : o.dir === 'down' ? 180 : 90
    const f = Math.round(o.feather * 100)
    for (const el of list(target)) {
      const mask = `linear-gradient(${deg}deg, #000 calc(var(--c-wp) - ${f}%), transparent var(--c-wp))`
      el.style.setProperty('--c-wp', '0%')
      el.style.webkitMaskImage = mask
      el.style.maskImage = mask
      tl.fromTo(el, { '--c-wp': '0%' }, { '--c-wp': `${100 + f}%`, duration: o.duration, ease: o.ease }, o.at)
    }
    return o.at + o.duration
  }

  /**
   * 齿孔邮票（意大利邮票 / 老广告那条）：米白纸 + 一圈半圆齿孔，四角小字（brand 左上、caption 左下、value 右下竖排）。
   * C.postage(parent, { x, y, w: 300, h: 380, src, brand, caption, value, perf: 9, paperColor, rotate })  → { el, pic }
   */
  function postage(parent, opts) {
    ensureCss()
    const th = themeOf(opts && opts.theme)
    const k = U()
    const o = Object.assign({ x: W() / 2, y: H() / 2, w: 300, h: 380, src: '', brand: '', caption: '', value: '', perf: 9, paperColor: '#f6f2e8', rotate: 0, shadow: true, duotone: null }, opts)
    const r = o.perf * k
    // 四角的小字要在手机上读得出（≥ 18px@1080）：白边按字号留
    const fs = Math.max(18 * k, o.w * 0.08)
    const pad = Math.max(r * 3, fs * 1.9)
    const fw = o.w + pad * 2
    const fh = o.h + pad * 2
    const step = r * 2.7
    const el = div({ position: 'absolute', left: `${o.x}px`, top: `${o.y}px`, width: `${fw}px`, height: `${fh}px` }, host(parent))
    el.className = 'c-postage'
    if (o.shadow) el.style.filter = `drop-shadow(${px(6 * k)} ${px(9 * k)} ${px(6 * k)} rgba(0,0,0,.35))`
    // 齿孔：整块打满一格格圆孔，再并上「留了 r 宽边」的实心内框 —— 只有边上那一圈是孔
    const holes = `radial-gradient(circle at ${(step / 2).toFixed(1)}px ${(step / 2).toFixed(1)}px, transparent ${r.toFixed(1)}px, #000 ${(r + 0.6).toFixed(1)}px) ${(-step / 2 + (fw % step) / 2).toFixed(1)}px ${(-step / 2 + (fh % step) / 2).toFixed(1)}px / ${step.toFixed(1)}px ${step.toFixed(1)}px`
    const inner = `linear-gradient(#000, #000) ${r.toFixed(1)}px ${r.toFixed(1)}px / ${(fw - r * 2).toFixed(1)}px ${(fh - r * 2).toFixed(1)}px no-repeat`
    const sheet = div({ position: 'absolute', inset: '0', background: o.paperColor, WebkitMask: `${inner}, ${holes}`, mask: `${inner}, ${holes}` }, el)
    const pic = div({ position: 'absolute', left: `${pad}px`, top: `${pad}px`, width: `${o.w}px`, height: `${o.h}px`, overflow: 'hidden', background: '#d8d0bf' }, sheet)
    const img = imgEl(o.src, { left: '0', top: '0', width: '100%', height: '100%', objectFit: 'cover' }, pic)
    if (o.duotone) img.style.filter = `url(#${duotone(o.duotone[0] || th.ink, o.duotone[1] || th.yellow)})`
    const font = { position: 'absolute', fontFamily: '"Arial","Microsoft YaHei",sans-serif', fontWeight: '700', fontSize: `${fs.toFixed(1)}px`, color: '#1a1a1a', whiteSpace: 'nowrap' }
    if (o.brand) div(Object.assign({}, font, { left: `${pad}px`, top: `${(pad - fs) / 2}px` }), sheet, esc(o.brand))
    if (o.caption) div(Object.assign({}, font, { left: `${pad}px`, bottom: `${(pad - fs) / 2}px` }), sheet, esc(o.caption))
    if (o.value) div(Object.assign({}, font, { right: `${(pad - fs) / 2}px`, bottom: `${pad}px`, writingMode: 'vertical-rl', transform: 'rotate(180deg)' }), sheet, esc(o.value))
    center(el, o)
    return { el, pic }
  }

  /**
   * 旗子 / 布 / 海报飘（网格变形那一路）：一张图拆成竖条，每条按正弦上下错开、离钉住的那一边越远飘得越大，明暗跟着波走。
   * const f = C.wave(parent, { x, y, w, h, src, strips: 28, rotate })  → { el, play }；f.play(tl, { at, duration, amp: 0.05, waves: 1.6, speed: 0.7, pin: 'left' | 'right' | 'none' })
   */
  function wave(parent, opts) {
    ensureCss()
    const o = Object.assign({ x: W() / 2, y: H() / 2, w: 520, h: 340, src: '', strips: 28, rotate: 0 }, opts)
    const el = div({ position: 'absolute', left: `${o.x}px`, top: `${o.y}px`, width: `${o.w}px`, height: `${o.h}px` }, host(parent))
    el.className = 'c-wave'
    const n = Math.max(6, Math.round(o.strips))
    const sw = o.w / n
    const strips = []
    for (let i = 0; i < n; i += 1) {
      // 每条多 1px 盖住接缝
      strips.push(div({ position: 'absolute', left: `${(i * sw).toFixed(2)}px`, top: '0', width: `${(sw + 1).toFixed(2)}px`, height: '100%', backgroundImage: o.src ? `url("${o.src}")` : 'none', backgroundColor: o.src ? 'transparent' : '#c9c0ad', backgroundSize: `${o.w}px ${o.h}px`, backgroundPosition: `${(-i * sw).toFixed(2)}px 0` }, el))
    }
    center(el, o)
    const play = (tl, popts) => {
      const p = Object.assign({ at: 0, duration: 3, amp: 0.05, waves: 1.6, speed: 0.7, pin: 'left' }, popts)
      const v = { t: 0 }
      const step = () => {
        const ramp = Math.min(1, v.t / 0.4)
        strips.forEach((s, i) => {
          const u = (i + 0.5) / n
          const kk = p.pin === 'none' ? 1 : p.pin === 'right' ? 1 - u : u
          const ph = Math.PI * 2 * (u * p.waves - v.t * p.speed)
          const dy = Math.sin(ph) * p.amp * o.h * kk * ramp
          s.style.transform = `translateY(${dy.toFixed(2)}px)`
          s.style.filter = `brightness(${(1 + 0.12 * Math.cos(ph) * kk * ramp).toFixed(3)})`
        })
      }
      tl.fromTo(v, { t: 0 }, { t: p.duration, duration: p.duration, ease: 'none', onUpdate: step }, p.at)
      return p.at + p.duration
    }
    return { el, play }
  }

  /**
   * 黑白照片里只留一种颜色（法拉利那条只有车是红的、Gucci 只留绿红条）：按色相挑，其余去色。像素处理一次（图片要能读像素）。
   * C.keepColor(img 或 C.photo 返回的 pic, { color: th.red, tol: 0.09, sat: 0.18 })  → Promise
   */
  function keepColor(target, opts) {
    const th = themeOf(opts && opts.theme)
    const o = Object.assign({ color: th.red, tol: 0.09, sat: 0.18 }, opts)
    const [kr, kg, kb] = rgb01(o.color)
    const hueOf = (r, g, b) => {
      const mx = Math.max(r, g, b)
      const mn = Math.min(r, g, b)
      const d = mx - mn
      if (d < 1e-6) return [0, 0]
      let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
      h /= 6
      if (h < 0) h += 1
      return [h, d / Math.max(1e-6, mx)]
    }
    const [kh] = hueOf(kr, kg, kb)
    const jobs = list(target).map((t) => {
      const img = t.tagName === 'IMG' ? t : t.querySelector && t.querySelector('img')
      if (!img || !img.src) return Promise.resolve()
      return loadPixels(img.src)
        .then(({ img: im, w, h }) => {
          const c = document.createElement('canvas')
          const kk = Math.min(1, 1600 / Math.max(w, h))
          c.width = Math.round(w * kk)
          c.height = Math.round(h * kk)
          const x = c.getContext('2d')
          x.drawImage(im, 0, 0, c.width, c.height)
          const id = x.getImageData(0, 0, c.width, c.height)
          const d = id.data
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i] / 255
            const g = d[i + 1] / 255
            const b = d[i + 2] / 255
            const [hh, ss] = hueOf(r, g, b)
            const dh = Math.min(Math.abs(hh - kh), 1 - Math.abs(hh - kh))
            const keep = ss > o.sat ? Math.max(0, Math.min(1, (o.tol * 1.6 - dh) / (o.tol * 0.6))) : 0
            const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
            d[i] = Math.round(l + (d[i] - l) * keep)
            d[i + 1] = Math.round(l + (d[i + 1] - l) * keep)
            d[i + 2] = Math.round(l + (d[i + 2] - l) * keep)
          }
          x.putImageData(id, 0, 0)
          img.src = c.toDataURL('image/jpeg', 0.92)
          return new Promise((res) => {
            if (img.complete) res()
            else img.onload = () => res()
          })
        })
        .catch((e) => warn(`C.keepColor：${e.message}（照原样）`))
    })
    return waitFor(Promise.all(jobs))
  }

  /**
   * 3D 透视：卡片 / 屏幕 / 照片后仰、侧转，慢慢转正（或转过去）。C.tilt(tl, 目标, { at, x: 0, y: 0, from: { x: 28, y: -18 }, duration: 1.2, perspective: 1400 })
   */
  function tilt(tl, target, opts) {
    const o = Object.assign({ at: 0, x: 0, y: 0, from: null, duration: 1.2, perspective: 1400, ease: 'power2.out' }, opts)
    for (const el of list(target)) {
      const from = o.from || { x: 0, y: 0 }
      tl.fromTo(el, { rotationX: Number(from.x) || 0, rotationY: Number(from.y) || 0, transformPerspective: o.perspective }, { rotationX: o.x, rotationY: o.y, transformPerspective: o.perspective, duration: o.duration, ease: o.ease }, o.at)
    }
    return o.at + o.duration
  }

  K.collage = {
    use,
    theme: (name) => themeOf(name),
    themes: Object.keys(THEMES),
    levels: Object.keys(LEVELS),
    stage,
    paper,
    torn,
    photo,
    tape,
    pin,
    sticker,
    halftone,
    longShadow,
    headline,
    ransom,
    highlight,
    strike,
    stamp,
    slam,
    drop,
    slide,
    peel,
    pageSweep,
    boil,
    stepped,
    rng,
    inline,
    // 第二版
    camera,
    strips,
    tearOpen,
    irisReveal,
    slideOver,
    pageFlip,
    scribble,
    stick,
    flutter,
    unfold,
    cutIn,
    typeOn,
    deal,
    swing,
    circle,
    underline,
    arrow,
    redact,
    string,
    scrawl,
    fan,
    shuffle,
    develop,
    counter,
    wobble,
    layout,
    boxOf,
    // 第三版
    layered,
    popOut,
    contour,
    flash,
    gobo,
    scramble,
    writeOn,
    postage,
    wave,
    keepColor,
    tilt
  }
})()
