/**
 * MGKit.githubtour —— GitHub 项目推荐（宣传展示 风格 45）：一个倾斜的浏览器窗口里「录屏」讲一个开源仓库。依赖 GSAP。
 *
 * 画面不是真的录屏，是录屏的样子：网页是程序在隐藏窗口里一屏一屏截下来的长图（main/repoTour.ts），
 * 这里把长图装进一个仿 Chrome 的窗口，按时间表滚动、移鼠标、点按、框选、放大，跟着解说走。
 * 这样每一帧都是确定的（同一份 story 永远画成同一个样子），而且放大到 2 倍字也是清楚的。
 *
 *   <script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>
 *   <script src="kb-mg://lib/mg/kit/githubtour.js"></script>
 *   <div id="stage"></div>
 *   <script>MG.delay(MGKit.githubtour.create({ stage: '#stage', story: MG.params.story }))</script>
 *
 * story（由 编排工具 生成，一般不用手写）：
 *   look: 'dark' | 'light' | 'aurora'（背景）、accent: '#f78166'（框选 / 光标波纹 / 卡片强调色）、sfx: true
 *   repo: { owner, name, fullName, url, description, starsText, forksText, language, licenseName, topics, avatar }
 *   pages: { github: { url, title, width, viewH, height, scale, bg, tiles: [{ src, y, h }] }, site: { … } }
 *   pages.*.live: [{ src, y, ch }]：页面上会动的那几屏的真录像（和同一屏截图一样大），盖在截图上循环播，看得见才挂上
 *   examples: [{ kind: 'video' | 'image', src, poster, w, h, label }]：开场快剪用的示例
 *   acts: [{ t, do, … }]（按时间排好）：
 *     montage { t, d, then: 'intro' | 'window', hook }  开场示例快剪：倾斜作品墙 + 示例真视频一个个转进来（同一个方向，前后叠着走），最后冲向镜头散开
 *     intro { t, d }                      片头：头像 + 仓库名 + 简介 + 数据条，收尾时缩小飞到左上角变成仓库牌，同时窗口从下面翻上来
 *     page { t, page }                    切到这个页面：推近着的话同时退回全景；新页面地址栏打字 + 加载条，整页从右边推进来（旧页同时推出左边）
 *     move { t, d, rect | y, zoom, side, mode: 'browse', d2, rx, ry, max }
 *                                         一个镜头动作：滚动、对焦、推近 / 拉远、窗口姿态同一个起点同一个缓动；推近着去很远的地方中途先退一点再推上去
 *     scroll { t, d, rect | y }           只滚动（旧写法），browse { t, d, rect } 慢慢滚过这一整块
 *     cursor { t, d, x, y }               鼠标沿弧线移到页面上的这个点；click { t } 按下 + 波纹；drag 由 sel 自带
 *     hl { t, rect, label }               框选：高亮框从上一个位置滑过来变形到这一块（周围压暗），label 贴一个小标签；hlOff { t }
 *     sel { t, d, rect }                  像拖鼠标选中文字一样，选区从左往右刷过去
 *     zoom { t, d, rect, side }           镜头推近这一块（side: right / left = 右边 / 左边留给卡片）；unzoom { t, d }
 *     tilt { t, d, rx, ry, rz }           窗口倾斜姿态
 *     card { t, until, type, side, … }    屏幕上的信息卡：stat / license / points / tip / warn / code / tags / info
 *     chapter { t, n, text }              左上角章节标签
 *     burst { t, x, y }                   在页面这个点上炸一圈星星（点 Star）
 *     outro { t, d }                      片尾：窗口退到一边，右边仓库卡 + 地址 + Star 按钮
 *   D：总时长（秒）
 */
; (function () {
  'use strict'
  const K = (window.MGKit = window.MGKit || {})
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
  const lerp = (a, b, k) => a + (b - a) * k
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const mk = (tag, cls, parent, html) => {
    const e = document.createElement(tag)
    if (cls) e.className = cls
    if (html != null) e.innerHTML = html
    if (parent) parent.appendChild(e)
    return e
  }
  const FONT_DIR = 'kb-mg://lib/mg/styles/_shared/fonts/'
  const FONTS = [
    ['GTInter', 'inter-500.woff2', '500'],
    ['GTInter', 'inter-700.woff2', '700'],
    ['GTInter', 'inter-800.woff2', '800'],
    ['GTSans', 'noto-sans-sc-500.woff2', '500'],
    ['GTSans', 'noto-sans-sc-700.woff2', '700'],
    ['GTSans', 'noto-sans-sc-900.woff2', '900'],
    ['GTMono', 'jetbrains-mono-500.woff2', '500']
  ]
  const SANS = "'GTInter','GTSans','Noto Sans SC','Microsoft YaHei',sans-serif"
  const MONO = "'GTMono','Cascadia Code',Consolas,monospace"

  // ── 图标（线性，24 视窗） ──────────────────────────────────────────
  const ICON = {
    github: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"/></svg>',
    starFill: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"/></svg>',
    fork: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="6" cy="5" r="2.2"/><circle cx="18" cy="5" r="2.2"/><circle cx="12" cy="19" r="2.2"/><path d="M6 7.2v1.3a3 3 0 003 3h6a3 3 0 003-3V7.2M12 11.5v5.3"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    scale: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3.5 3.5 0 006 0zM19 7l-3 7a3.5 3.5 0 006 0z"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.5M12 17.4v.1"/></svg>',
    bulb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21.5h4M12 2.5a6.5 6.5 0 00-4 11.6c.7.6 1 1.4 1 2.2V17h6v-.7c0-.8.3-1.6 1-2.2a6.5 6.5 0 00-4-11.6z"/></svg>',
    terminal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l6 6-6 6M12 19h8"/></svg>',
    tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.4" fill="currentColor"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.1M4.5 12h.1M4.5 18h.1"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v6M12 7.3v.1"/></svg>',
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0113 0M16 4.6a3.5 3.5 0 010 6.8M18 14.2a6.5 6.5 0 013.5 5.8"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10.5l5 5 5-5M4 20h16"/></svg>',
    code: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/></svg>',
    rocket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 15c-1.5 1.3-2 5-2 5s3.7-.5 5-2M9.5 14.5l-3-3C8 7 12 3 21 3c0 9-4 13-8.5 14.5zM15 9.5h.1"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5c2.6 2.8 3.8 6 3.8 9.5S14.6 18.7 12 21.5C9.4 18.7 8.2 15.5 8.2 12S9.4 5.3 12 2.5z"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 5.5C5.5 4 9 4 12 6c3-2 6.5-2 9-.5v14c-2.5-1.5-6-1.5-9 .5-3-2-6.5-2-9-.5z"/><path d="M12 6v14"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-8.5-5.2-8.5-11.2A4.8 4.8 0 0112 7a4.8 4.8 0 018.5 2.8C20.5 15.8 12 21 12 21z"/></svg>'
  }
  const icon = (name) => ICON[name] || ICON.info

  // ── 素材地址：先认 write 时声明的素材名，不是素材名就当地址用（自检台直接放相对路径） ──
  function src(key) {
    if (!key) return ''
    const A = (window.MG && MG.params && MG.params.__assets) || {}
    if (typeof A[key] === 'string' && A[key]) return A[key]
    return String(key)
  }
  function loadImg(url) {
    return new Promise((resolve) => {
      if (!url) return resolve(null)
      const im = new Image()
      im.decoding = 'sync'
      im.onload = () => (im.decode ? im.decode().catch(() => undefined) : Promise.resolve()).then(() => resolve(im))
      im.onerror = () => {
        if (window.MG && MG.warn) MG.warn(`githubtour：图片加载失败 ${String(url).slice(0, 120)}`)
        resolve(null)
      }
      im.src = url
    })
  }
  /** 场景里的视频：静音、循环，由运行时按场景时间逐帧对齐（dataset.start = 场景里第几秒从头播） */
  function makeVideo(url, loop) {
    const v = document.createElement('video')
    v.muted = true
    v.loop = loop !== false
    v.playsInline = true
    v.preload = 'auto'
    v.src = url
    return v
  }
  /** 等视频能出第一帧（加载失败不挡：那一格就是空的，记一条提醒） */
  function waitVideo(v) {
    return new Promise((resolve) => {
      if (!v.src) return resolve(false)
      if (v.readyState >= 2) return resolve(true)
      const done = (ok) => {
        v.removeEventListener('loadeddata', onOk)
        v.removeEventListener('error', onErr)
        resolve(ok)
      }
      const onOk = () => done(true)
      const onErr = () => {
        if (window.MG && MG.warn) MG.warn(`githubtour：视频加载失败 ${String(v.src).slice(0, 120)}`)
        done(false)
      }
      v.addEventListener('loadeddata', onOk)
      v.addEventListener('error', onErr)
      v.load()
    })
  }
  async function loadFonts() {
    if (!window.FontFace || !document.fonts) return
    await Promise.all(
      FONTS.map(([family, file, weight]) => {
        const f = new FontFace(family, `url(${FONT_DIR}${file})`, { weight })
        document.fonts.add(f)
        return f.load().catch(() => undefined)
      })
    )
  }

  // ── 样式 ────────────────────────────────────────────────────────
  function css(o) {
    const { W, H, u, acc, light } = o
    const ink = light ? '#1f2328' : '#f0f3f6'
    const sub = light ? '#59636e' : '#9aa4b0'
    const card = light ? 'rgba(255,255,255,.94)' : 'rgba(22,27,34,.92)'
    const line = light ? 'rgba(31,35,40,.12)' : 'rgba(240,246,252,.12)'
    return `
#gt-root{position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;font-family:${SANS};color:${ink};--acc:${acc};-webkit-font-smoothing:antialiased}
#gt-root *{box-sizing:border-box}
.gt-bg,.gt-bg>div{position:absolute;inset:0}
.gt-cam{position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0}
.gt-win{position:absolute;border-radius:${18 * o.s}px;overflow:hidden;background:${light ? '#fff' : '#0d1117'};transform-origin:50% 50%;
  box-shadow:0 ${50 * o.s}px ${120 * o.s}px rgba(0,0,0,${light ? 0.28 : 0.55}),0 ${10 * o.s}px ${30 * o.s}px rgba(0,0,0,.25),0 0 0 1px ${light ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.10)'}}
.gt-chrome{position:absolute;left:0;top:0;right:0;background:${light ? '#dfe3e8' : '#1c2128'}}
.gt-tabs{position:absolute;left:0;right:0;top:0;display:flex;align-items:flex-end;padding-left:${92 * o.s}px;gap:${4 * o.s}px}
.gt-dots{position:absolute;left:${18 * o.s}px;display:flex;gap:${9 * o.s}px}
.gt-dots i{display:block;width:${13 * o.s}px;height:${13 * o.s}px;border-radius:50%}
.gt-tab{position:relative;display:flex;align-items:center;gap:${9 * o.s}px;padding:0 ${16 * o.s}px;border-radius:${10 * o.s}px ${10 * o.s}px 0 0;font-size:${16 * o.s}px;font-weight:500;color:${light ? '#3d444d' : '#c9d1d9'};white-space:nowrap;overflow:hidden}
.gt-tab.on{background:${light ? '#ffffff' : '#2d333b'};color:${light ? '#1f2328' : '#f0f6fc'}}
.gt-tab .fav{width:${17 * o.s}px;height:${17 * o.s}px;flex:none;display:flex;align-items:center;justify-content:center;border-radius:${4 * o.s}px;overflow:hidden}
.gt-tab .fav img{width:100%;height:100%;object-fit:cover}
.gt-tab .fav svg{width:100%;height:100%}
.gt-tab .x{margin-left:auto;opacity:.5;font-size:${15 * o.s}px}
.gt-bar{position:absolute;left:0;right:0;background:${light ? '#ffffff' : '#2d333b'};display:flex;align-items:center;gap:${14 * o.s}px;padding:0 ${16 * o.s}px;border-bottom:1px solid ${line}}
.gt-nav{display:flex;gap:${14 * o.s}px;color:${light ? '#8c959f' : '#768390'};font-size:${18 * o.s}px;font-weight:700}
.gt-url{flex:1;height:${32 * o.s}px;border-radius:${16 * o.s}px;background:${light ? '#eff1f4' : '#1c2128'};display:flex;align-items:center;gap:${9 * o.s}px;padding:0 ${14 * o.s}px;font-size:${17 * o.s}px;color:${light ? '#1f2328' : '#e6edf3'};font-family:${SANS};overflow:hidden;white-space:nowrap}
.gt-url svg{width:${14 * o.s}px;height:${14 * o.s}px;color:${light ? '#59636e' : '#9aa4b0'};flex:none}
.gt-url .host{font-weight:700}
.gt-url .path{opacity:.62}
.gt-url .caret{display:inline-block;width:${2 * o.s}px;height:${18 * o.s}px;background:var(--acc);margin-left:1px;vertical-align:middle}
.gt-view{position:absolute;left:0;right:0;bottom:0;overflow:hidden}
.gt-page{position:absolute;left:0;top:0;transform-origin:0 0}
.gt-page img{position:absolute;left:0;display:block}
.gt-load{position:absolute;left:0;top:0;height:${3 * o.s}px;background:var(--acc);box-shadow:0 0 ${10 * o.s}px var(--acc);z-index:5}
.gt-space{position:absolute;left:0;top:0;width:0;height:0;z-index:4}
.gt-hl{position:absolute;border-radius:${10 * o.s}px;border:${3 * o.s}px solid var(--acc);pointer-events:none}
.gt-sel{position:absolute;background:rgba(56,139,253,.32);border-radius:${3 * o.s}px;mix-blend-mode:${light ? 'multiply' : 'screen'}}
.gt-lab{position:absolute;padding:${7 * o.s}px ${14 * o.s}px;border-radius:${999}px;background:var(--acc);color:#fff;font-weight:700;font-size:${17 * o.s}px;white-space:nowrap;box-shadow:0 ${8 * o.s}px ${22 * o.s}px rgba(0,0,0,.28);transform-origin:0 50%}
.gt-cur{position:absolute;left:0;top:0;width:${30 * o.s}px;height:${42 * o.s}px;transform-origin:${4 * o.s}px ${3 * o.s}px;filter:drop-shadow(0 ${4 * o.s}px ${6 * o.s}px rgba(0,0,0,.35));z-index:9}
.gt-ripple{position:absolute;width:${64 * o.s}px;height:${64 * o.s}px;margin:${-32 * o.s}px 0 0 ${-32 * o.s}px;border-radius:50%;border:${3 * o.s}px solid var(--acc);opacity:0}
.gt-spark{position:absolute;width:${26 * o.s}px;height:${26 * o.s}px;margin:${-13 * o.s}px 0 0 ${-13 * o.s}px;color:#f5c542;opacity:0}
.gt-ui{position:absolute;inset:0;pointer-events:none}
.gt-badge{position:absolute;left:${48 * u}px;top:${40 * u}px;display:flex;align-items:center;gap:${12 * u}px;padding:${9 * u}px ${18 * u}px ${9 * u}px ${10 * u}px;border-radius:999px;background:${card};border:1px solid ${line};font-weight:700;font-size:${21 * u}px;box-shadow:0 ${10 * u}px ${30 * u}px rgba(0,0,0,.25)}
.gt-badge img,.gt-badge .ph{width:${34 * u}px;height:${34 * u}px;border-radius:50%;object-fit:cover;background:var(--acc)}
.gt-badge svg{width:${22 * u}px;height:${22 * u}px}
.gt-badge .o{color:${sub};font-weight:500}
.gt-chap{position:absolute;top:${40 * u}px;display:flex;align-items:center;gap:${12 * u}px;padding:${9 * u}px ${20 * u}px;border-radius:999px;background:var(--acc);color:#fff;font-weight:800;font-size:${21 * u}px;box-shadow:0 ${10 * u}px ${30 * u}px rgba(0,0,0,.25)}
.gt-chap b{font-family:'GTInter',sans-serif;opacity:.8;font-weight:800}
.gt-card{position:absolute;border-radius:${26 * u}px;background:${card};border:1px solid ${line};box-shadow:0 ${30 * u}px ${80 * u}px rgba(0,0,0,${light ? 0.22 : 0.5});padding:${30 * u}px ${34 * u}px;color:${ink};backdrop-filter:blur(${18 * u}px)}
.gt-card .kick{display:flex;align-items:center;gap:${10 * u}px;font-size:${23 * u}px;font-weight:700;color:var(--acc);letter-spacing:.04em}
.gt-card .kick svg{width:${24 * u}px;height:${24 * u}px}
.gt-card .big{font-family:'GTInter','GTSans',sans-serif;font-weight:800;font-size:${100 * u}px;line-height:1.02;letter-spacing:-.02em;margin-top:${10 * u}px}
.gt-card .ttl{font-weight:900;font-size:${52 * u}px;line-height:1.18;margin-top:${12 * u}px;letter-spacing:-.01em}
.gt-card .txt{font-weight:500;font-size:${31 * u}px;line-height:1.5;color:${sub};margin-top:${12 * u}px}
.gt-card .lab{font-weight:700;font-size:${30 * u}px;color:${sub};margin-top:${6 * u}px}
.gt-row{display:flex;align-items:flex-start;gap:${14 * u}px;margin-top:${16 * u}px;font-size:${30 * u}px;font-weight:700;line-height:1.35}
.gt-row .ic{flex:none;width:${36 * u}px;height:${36 * u}px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;margin-top:${-1 * u}px}
.gt-row .ic svg{width:${20 * u}px;height:${20 * u}px}
.gt-row small{display:block;font-size:${22 * u}px;font-weight:500;color:${sub};margin-top:${2 * u}px}
.gt-sec{margin-top:${20 * u}px}
.gt-sec>.h{font-size:${20 * u}px;font-weight:800;letter-spacing:.06em;color:${sub};margin-bottom:${4 * u}px}
.gt-chips{display:flex;flex-wrap:wrap;gap:${10 * u}px;margin-top:${14 * u}px}
.gt-chip{display:flex;align-items:center;gap:${8 * u}px;padding:${8 * u}px ${16 * u}px;border-radius:999px;font-size:${27 * u}px;font-weight:700;background:${light ? 'rgba(9,105,218,.09)' : 'rgba(56,139,253,.15)'};color:${light ? '#0969da' : '#58a6ff'}}
.gt-chip svg{width:${22 * u}px;height:${22 * u}px}
.gt-term{margin-top:${16 * u}px;border-radius:${16 * u}px;background:#0b0e14;color:#e6edf3;padding:${18 * u}px ${22 * u}px;font-family:${MONO};font-size:${31 * u}px;line-height:1.5;overflow:hidden;white-space:pre-wrap;word-break:break-all}
.gt-term .p{color:#3fb950}
.gt-term .c{display:inline-block;width:${13 * u}px;height:${30 * u}px;background:#e6edf3;vertical-align:-${5 * u}px;margin-left:${2 * u}px}
.gt-term .o{color:#8b949e;font-size:${22 * u}px}
.gt-intro{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.gt-intro .gh{width:${74 * u}px;height:${74 * u}px;color:${ink}}
.gt-intro .av{width:${150 * u}px;height:${150 * u}px;border-radius:${36 * u}px;object-fit:cover;box-shadow:0 ${20 * u}px ${50 * u}px rgba(0,0,0,.35);background:var(--acc)}
.gt-intro .nm{margin-top:${34 * u}px;font-family:'GTInter','GTSans',sans-serif;font-size:${118 * u}px;font-weight:800;letter-spacing:-.03em;line-height:1}
.gt-intro .ow{font-size:${34 * u}px;font-weight:500;color:${sub};margin-top:${16 * u}px;font-family:'GTInter','GTSans',sans-serif}
.gt-intro .ds{max-width:${W * 0.72}px;font-size:${38 * u}px;font-weight:700;line-height:1.4;margin-top:${26 * u}px}
.gt-intro .row{display:flex;gap:${14 * u}px;margin-top:${34 * u}px;flex-wrap:wrap;justify-content:center}
.gt-pill{display:flex;align-items:center;gap:${10 * u}px;padding:${11 * u}px ${22 * u}px;border-radius:999px;background:${card};border:1px solid ${line};font-size:${28 * u}px;font-weight:700;box-shadow:0 ${10 * u}px ${26 * u}px rgba(0,0,0,.18)}
.gt-pill svg{width:${26 * u}px;height:${26 * u}px}
.gt-pill.y svg{color:#e3b341}
.gt-sweep{position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.16) 48%,transparent 66%);mix-blend-mode:overlay}
.gt-end{position:absolute;display:flex;flex-direction:column;align-items:flex-start}
.gt-end .av{width:${120 * u}px;height:${120 * u}px;border-radius:${30 * u}px;object-fit:cover;background:var(--acc);box-shadow:0 ${20 * u}px ${50 * u}px rgba(0,0,0,.35)}
.gt-end .nm{font-family:'GTInter','GTSans',sans-serif;font-size:${84 * u}px;font-weight:800;letter-spacing:-.03em;line-height:1.02;margin-top:${26 * u}px}
.gt-end .ow{font-size:${30 * u}px;color:${sub};font-weight:500;margin-top:${10 * u}px}
.gt-end .ds{font-size:${32 * u}px;font-weight:700;line-height:1.45;margin-top:${20 * u}px;max-width:${(o.port ? W * 0.84 : W * 0.4)}px}
.gt-end .url{display:flex;align-items:center;gap:${12 * u}px;margin-top:${30 * u}px;padding:${14 * u}px ${24 * u}px;border-radius:${16 * u}px;background:${card};border:1px solid ${line};font-size:${28 * u}px;font-weight:700;font-family:'GTInter','GTSans',sans-serif}
.gt-end .url svg{width:${28 * u}px;height:${28 * u}px}
.gt-end .btn{display:flex;align-items:center;gap:${12 * u}px;margin-top:${18 * u}px;padding:${14 * u}px ${28 * u}px;border-radius:${16 * u}px;background:var(--acc);color:#fff;font-size:${30 * u}px;font-weight:800;box-shadow:0 ${14 * u}px ${34 * u}px rgba(0,0,0,.3)}
.gt-end .btn svg{width:${30 * u}px;height:${30 * u}px}
.gt-reel{position:absolute;inset:0;overflow:hidden;perspective:${2000 * u}px}
.gt-wall{position:absolute;transform-origin:50% 50%}
.gt-wrow{position:absolute;left:0}
.gt-wcard{position:absolute;top:0;border-radius:${16 * u}px;overflow:hidden;background:#151922;box-shadow:0 ${18 * u}px ${40 * u}px rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.08)}
.gt-wcard img{width:100%;height:100%;object-fit:cover;display:block}
.gt-rdim{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%, rgba(5,7,12,.42), rgba(5,7,12,.84) 75%)}
.gt-hero{position:absolute;border-radius:${22 * u}px;overflow:hidden;background:#000;box-shadow:0 ${40 * u}px ${110 * u}px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.14)}
.gt-hin{position:absolute;inset:0}
.gt-hin video,.gt-hin img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.gt-hchip{position:absolute;left:${18 * u}px;bottom:${16 * u}px;display:flex;align-items:center;gap:${12 * u}px;padding:${8 * u}px ${18 * u}px ${8 * u}px ${8 * u}px;border-radius:999px;background:rgba(10,13,19,.78);backdrop-filter:blur(${10 * u}px);font-size:${28 * u}px;font-weight:800;color:#f0f3f6;box-shadow:0 ${8 * u}px ${24 * u}px rgba(0,0,0,.4);z-index:2}
.gt-hchip b{font-family:'GTInter',sans-serif;background:var(--acc);color:#fff;border-radius:999px;padding:${4 * u}px ${16 * u}px;font-size:${24 * u}px;text-shadow:none}
.gt-hook{position:absolute;left:${W * 0.06}px;right:${W * 0.06}px;text-align:center;font-size:${(o.port ? 64 : 70) * u}px;line-height:1.2;font-weight:900;color:#fff;text-shadow:0 ${6 * u}px ${30 * u}px rgba(0,0,0,.55);perspective:${800 * u}px}
.gt-hook span{display:inline-block;transform-origin:50% 100%}
.gt-grain{position:absolute;inset:0;opacity:${light ? 0.05 : 0.07};mix-blend-mode:overlay}
.gt-vig{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 45%,transparent 55%,rgba(0,0,0,${light ? 0.12 : 0.45}) 100%)}
`
  }

  // ── 主体 ────────────────────────────────────────────────────────
  async function create(opts) {
    const gsap = window.gsap
    if (!gsap) throw new Error('MGKit.githubtour 要先引入 GSAP')
    const stage = typeof opts.stage === 'string' ? document.querySelector(opts.stage) : opts.stage
    const story = opts.story || {}
    const W = (window.MG && MG.config.width) || 1920
    const H = (window.MG && MG.config.height) || 1080
    const D = Number(story.D) || (window.MG && MG.config.duration) || 10
    const port = H > W * 1.05
    const u = Math.min(W, H) / 1080
    const look = story.look === 'light' ? 'light' : story.look === 'aurora' ? 'aurora' : 'dark'
    const light = look === 'light'
    const acc = /^#[0-9a-f]{3,8}$/i.test(String(story.accent || '')) ? story.accent : '#f78166'
    const SFX = story.sfx !== false && window.MG && typeof MG.sfx === 'function'
    const sfx = (id, at, gain) => {
      if (SFX && at >= 0 && at <= D) MG.sfx(id, { at, gain: gain === undefined ? -6 : gain })
    }
    const repo = story.repo || {}
    const pages = story.pages || {}
    const acts = (Array.isArray(story.acts) ? story.acts : []).slice().sort((a, b) => (a.t || 0) - (b.t || 0))

    // 窗口几何
    const winW = Math.round(port ? W * 0.92 : W * 0.76)
    const s = winW / 1460
    const tabH = Math.round(40 * s)
    const barH = Math.round(48 * s)
    const chromeH = tabH + barH
    const viewW = winW
    const viewH = Math.round(port ? winW * 1.3 : (winW * 9) / 16)
    const winH = chromeH + viewH
    const winX = Math.round((W - winW) / 2)
    const winY = Math.round(port ? (H - winH) * 0.55 : (H - winH) / 2 - H * 0.012)

    await loadFonts()
    const st = mk('style', null, document.head)
    st.textContent = css({ W, H, u, s, acc, light, port })
    const root = mk('div', null, stage)
    root.id = 'gt-root'

    // 背景
    const bg = mk('div', 'gt-bg', root)
    const base = light ? '#e9edf2' : look === 'aurora' ? '#0b0b12' : '#0a0d13'
    bg.style.background = base
    const glows = []
    const glowSpec = light
      ? [[0.18, 0.2, 0.62, acc, 0.22], [0.86, 0.82, 0.7, '#7aa7ff', 0.2], [0.6, 0.05, 0.45, '#ffd28a', 0.18]]
      : look === 'aurora'
        ? [[0.15, 0.25, 0.7, acc, 0.5], [0.85, 0.75, 0.75, '#2f81f7', 0.42], [0.55, 0.05, 0.5, '#e3b341', 0.28]]
        : [[0.14, 0.2, 0.62, acc, 0.3], [0.88, 0.85, 0.7, '#2f81f7', 0.26], [0.6, 0.02, 0.4, '#3fb950', 0.12]]
    for (const [x, y, r, c, a] of glowSpec) {
      const g = mk('div', null, bg)
      const R = Math.max(W, H) * r
      Object.assign(g.style, { left: `${x * W - R}px`, top: `${y * H - R}px`, width: `${R * 2}px`, height: `${R * 2}px`, inset: 'auto', borderRadius: '50%', background: `radial-gradient(circle, ${hexA(c, a)} 0%, ${hexA(c, a * 0.35)} 38%, transparent 70%)` })
      glows.push(g)
    }
    // 点阵
    const dots = mk('div', null, bg)
    const gap = Math.round(34 * u)
    dots.style.backgroundImage = `radial-gradient(${light ? 'rgba(31,35,40,.16)' : 'rgba(240,246,252,.09)'} ${1.3 * u}px, transparent ${1.6 * u}px)`
    dots.style.backgroundSize = `${gap}px ${gap}px`
    dots.style.maskImage = 'radial-gradient(ellipse at 50% 50%, #000 30%, transparent 80%)'
    dots.style.webkitMaskImage = dots.style.maskImage

    // 镜头 + 窗口
    const camEl = mk('div', 'gt-cam', root)
    const floor = mk('div', null, camEl)
    Object.assign(floor.style, { position: 'absolute', left: `${winX + winW * 0.08}px`, top: `${winY + winH * 0.94}px`, width: `${winW * 0.84}px`, height: `${winH * 0.14}px`, borderRadius: '50%', background: `radial-gradient(ellipse at 50% 50%, rgba(0,0,0,${light ? 0.22 : 0.5}), transparent 70%)`, filter: `blur(${18 * s}px)` })
    const win = mk('div', 'gt-win', camEl)
    Object.assign(win.style, { left: `${winX}px`, top: `${winY}px`, width: `${winW}px`, height: `${winH}px` })
    const chrome = mk('div', 'gt-chrome', win)
    chrome.style.height = `${chromeH}px`
    const tabs = mk('div', 'gt-tabs', chrome)
    tabs.style.height = `${tabH}px`
    const dotsEl = mk('div', 'gt-dots', chrome, '<i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i>')
    dotsEl.style.top = `${(tabH - 13 * s) / 2 + 2 * s}px`
    const bar = mk('div', 'gt-bar', chrome)
    Object.assign(bar.style, { top: `${tabH}px`, height: `${barH}px` })
    mk('div', 'gt-nav', bar, '<span>←</span><span>→</span><span>↻</span>')
    const urlBox = mk('div', 'gt-url', bar)
    const urlLock = mk('span', null, urlBox, icon('lock'))
    urlLock.style.display = 'flex'
    const urlText = mk('span', null, urlBox)
    const caret = mk('span', 'caret', urlBox)
    mk('div', 'gt-nav', bar, `<span style="display:flex;width:${20 * s}px;height:${20 * s}px">${icon('star')}</span>`)
    const view = mk('div', 'gt-view', win)
    Object.assign(view.style, { top: `${chromeH}px`, height: `${viewH}px` })
    const loadBar = mk('div', 'gt-load', view)

    // 页面（每个页面一层长图）
    const P = {}
    const order = ['github', 'site'].filter((k) => pages[k] && Array.isArray(pages[k].tiles) && pages[k].tiles.length)
    const imgJobs = []
    for (const key of order) {
      const pg = pages[key]
      const width = Number(pg.width) || 1280
      const k = viewW / width
      const layer = mk('div', 'gt-page', view)
      layer.style.width = `${viewW}px`
      layer.style.background = pg.bg || (light ? '#fff' : '#0d1117')
      const height = Number(pg.height) || 800
      layer.style.height = `${height * k}px`
      const scale = Number(pg.scale) || 2
      pg.tiles.forEach((t) => {
        const im = mk('img', null, layer)
        const h = (Number(t.h) || 1600) / scale
        Object.assign(im.style, { top: `${(Number(t.y) || 0) * k}px`, width: `${viewW}px`, height: `${h * k}px` })
        const url = src(t.src)
        imgJobs.push(loadImg(url).then((ok) => { if (ok) im.src = ok.src }))
      })
      // 会动的那几屏：真录像盖在同一屏的截图上循环播（看得见才挂进页面，看不见的不 seek，省渲染时间）
      const lives = []
      for (const lv of Array.isArray(pg.live) ? pg.live : []) {
        const ch = Number(lv.ch) || Number(pg.viewH) || 800
        const v = makeVideo(src(lv.src), true)
        Object.assign(v.style, { position: 'absolute', left: '0px', top: `${(Number(lv.y) || 0) * k}px`, width: `${viewW}px`, height: `${ch * k}px`, objectFit: 'fill' })
        layer.appendChild(v)
        imgJobs.push(waitVideo(v))
        lives.push({ el: v, y: Number(lv.y) || 0, ch, on: true })
      }
      layer.style.opacity = '0'
      P[key] = { key, pg, k, layer, lives, width, height, vh: viewH / k, maxScroll: Math.max(0, height - viewH / k), url: String(pg.url || '') }
    }
    // 标签页
    const tabEls = {}
    const favIcon = (key) => {
      if (key === 'github') return `<span class="fav" style="color:${light ? '#1f2328' : '#f0f6fc'}">${ICON.github}</span>`
      const f = pages[key] && pages[key].favicon ? src(pages[key].favicon) : ''
      return f ? `<span class="fav"><img src="${esc(f)}"></span>` : `<span class="fav" style="color:var(--acc)">${icon('globe')}</span>`
    }
    for (const key of order) {
      const t = mk('div', 'gt-tab', tabs, `${favIcon(key)}<span>${esc(tabTitle(key))}</span><span class="x">×</span>`)
      t.style.height = `${tabH - 6 * s}px`
      t.style.width = `${Math.round(250 * s)}px`
      t.style.opacity = '0'
      tabEls[key] = t
    }
    function tabTitle(key) {
      const pg = pages[key] || {}
      if (key === 'github') return repo.fullName ? `${repo.fullName}` : pg.title || 'GitHub'
      return pg.title || pg.url || '官网'
    }
    // 页面坐标空间（高亮框 / 选区 / 鼠标 / 波纹都在这里，跟着当前页面一起滚）
    const space = mk('div', 'gt-space', view)
    const hl = mk('div', 'gt-hl', space)
    const sel = mk('div', 'gt-sel', space)
    const lab = mk('div', 'gt-lab', space)
    const cur = mk('div', 'gt-cur', space, '<svg viewBox="0 0 30 42" width="100%" height="100%"><path d="M3 2 L3 33 L10.5 26 L15.5 38.5 L21 36 L16 24 L26 24 Z" fill="#fff" stroke="#111" stroke-width="2.2" stroke-linejoin="round"/></svg>')

    // 屏幕层（不跟镜头走）
    const ui = mk('div', 'gt-ui', root)
    const vig = mk('div', 'gt-vig', root)
    void vig
    const grain = mk('canvas', 'gt-grain', root)
    paintGrain(grain, W, H)

    // ── 状态（GSAP 补间这些数，每帧 draw 按它摆 DOM） ──
    const S = {
      winIn: 0, rx: 14, ry: -10, rz: 0, ws: 1, wx: 0, wy: 0,
      z: 1, m: 0, fx: 640, fy: 400, ox: 0, oy: 0,
      active: order[0] || 'github', mix: 0,
      curX: 640, curY: 360, curO: 0, press: 0,
      hx: 0, hy: 0, hw: 10, hh: 10, ho: 0, spot: 0, lo: 0,
      sx: 0, sy: 0, sw: 0, sh: 0, so: 0,
      load: 0, loadO: 0, urlN: 0, caretO: 0,
      bgO: 1
    }
    const scroll = {}
    for (const key of order) scroll[key] = 0
    /** 换标签页时页面横着滑一点（占窗口宽度的比例） */
    const PX = {}
    for (const key of order) PX[key] = 0
    const tl = gsap.timeline({ paused: true })
    if (window.MG) MG.add(tl)
    const vis = {}
    for (const key of order) vis[key] = 0
    let activeKey = order[0] || ''
    const urlOf = (key) => (P[key] ? P[key].url.replace(/^https?:\/\//, '').replace(/\/$/, '') : '')
    const pageSwitches = [] // [t, key]：画面换到这一页的时刻
    const urlSwitches = [] // [t, key]：地址栏 / 标签页换到这一页的时刻（比画面早：先打字再加载）
    const labels = [] // [t, text]

    // ── 编排 ──
    const first = (name) => acts.find((a) => a.do === name)
    const hasIntro = first('intro')
    const hasMontage = first('montage')
    if (!hasIntro && !hasMontage) S.winIn = 1
    /** 编排时记着镜头现在推近到几倍（move 决定要不要中途先退一点再推） */
    const cam = { z: 1, m: 0 }
    /** 编排时记着每个页面滚到哪了 */
    const scrollAt = {}
    let lastCursor = { x: 640, y: 360 }
    let lastHl = null
    let chapEl = null
    /** 左上角仓库牌出来的时刻（片头飞过去落位时定） */
    let badgeAt = null
    const drawHooks = []
    /** 开场快剪里的示例视频：只在自己出场的那几秒挂在页面上（运行时每帧只 seek 挂着的视频） */
    const reelVideos = []
    drawHooks.push((tt) => {
      for (const rv of reelVideos) {
        const want = tt >= rv.a && tt <= rv.b
        if (want && !rv.on) rv.parent.appendChild(rv.el)
        else if (!want && rv.on) rv.el.remove()
        rv.on = want
      }
    })
    // 左上角仓库牌先建好（章节标签要量它的宽度排在它右边）
    const badge = buildBadge()
    for (const a of acts) {
      const t = Math.max(0, Number(a.t) || 0)
      const d = Math.max(0.05, Number(a.d) || 0.8)
      const pk = a.page && P[a.page] ? a.page : activeKey
      const pgOf = P[pk]
      switch (a.do) {
        case 'intro': {
          buildIntro(t, d)
          break
        }
        case 'window': {
          tl.fromTo(S, { winIn: 0, rx: 34, ry: -16, rz: 4 }, { winIn: 1, rx: 10, ry: -8, rz: 0, duration: d, ease: 'expo.out', immediateRender: false }, t)
          sfx('whoosh-soft', t + d * 0.35, -4)
          break
        }
        case 'page': {
          if (!pgOf) break
          const firstOpen = pageSwitches.length === 0
          const prev = firstOpen ? '' : activeKey
          activeKey = pk
          const tab = tabEls[pk]
          const n = urlOf(pk).length
          const pl = P[pk].layer
          const revisit = Boolean(tab && tab.dataset.shown === '1')
          urlSwitches.push([t, pk])
          // 推近着换页：一边换一边退回全景（一个动作，不先退再换）
          if (cam.z > 1.02 || cam.m > 0.01) {
            tl.to(S, { z: 1, m: 0, ox: 0, oy: 0, duration: 0.75, ease: 'power3.inOut' }, t)
            tl.to(S, { rx: 9, ry: -8, duration: 0.9, ease: 'sine.inOut' }, t)
            cam.z = 1
            cam.m = 0
          }
          tl.to(S, { ho: 0, spot: 0, lo: 0, so: 0, duration: 0.25 }, t)
          lastHl = null
          if (tab && !revisit) {
            tab.dataset.shown = '1'
            tl.fromTo(tab, { opacity: 0, width: 0 }, { opacity: 1, width: Math.round(250 * s), duration: 0.35, ease: 'power3.out', immediateRender: false }, t)
          }
          // 地址栏：新开的页面先打字再加载；切回开过的标签页直接换
          const typeDur = revisit ? 0 : firstOpen ? clamp(n * 0.012, 0.25, 0.4) : clamp(n * 0.02, 0.3, 0.6)
          if (revisit) tl.set(S, { urlN: n, caretO: 0 }, t)
          else {
            tl.set(S, { urlN: 0, caretO: 1 }, t)
            tl.to(S, { urlN: n, duration: typeDur, ease: 'none' }, t + 0.08)
            if (n) sfx('keyboard', t + 0.08, -12)
            tl.set(S, { caretO: 0 }, t + 0.08 + typeDur)
            tl.fromTo(S, { load: 0, loadO: 1 }, { load: 1, duration: 0.6, ease: 'power2.out', immediateRender: false }, t + 0.08 + typeDur)
            tl.to(S, { loadO: 0, duration: 0.2 }, t + 0.7 + typeDur)
          }
          // 换页：新页面从右边滑进来、旧页面往左让开（同一个缓动，像浏览器切标签那样一气呵成）；第一次打开就是淡入
          const tSwap = firstOpen ? t : t + 0.08 + typeDur + (revisit ? 0 : 0.12)
          pageSwitches.push([tSwap + 0.12, pk])
          if (firstOpen) tl.fromTo(pl, { opacity: 0 }, { opacity: 1, duration: 0.55, ease: 'power2.out', immediateRender: false }, tSwap)
          else {
            // 推页：新页面从右边整页推进来、旧页面同时被推出左边（同一个缓动），窗口里不会两页叠在一起
            const dur = 0.62
            tl.set(pl, { opacity: 1 }, tSwap)
            tl.fromTo(PX, { [pk]: 1 }, { [pk]: 0, duration: dur, ease: 'power3.inOut', immediateRender: false }, tSwap)
            if (prev && prev !== pk && P[prev]) {
              tl.fromTo(PX, { [prev]: 0 }, { [prev]: -1, duration: dur, ease: 'power3.inOut', immediateRender: false }, tSwap)
              tl.set(P[prev].layer, { opacity: 0 }, tSwap + dur)
              tl.set(PX, { [prev]: 0 }, tSwap + dur + 0.02)
            }
            sfx(revisit ? 'swipe' : 'whoosh-soft', tSwap + 0.15, revisit ? -12 : -10)
          }
          // 页面上的录像从第一次出现时开始播
          for (const lv of P[pk].lives) if (!lv.el.dataset.start) lv.el.dataset.start = String(Math.round(tSwap * 1000) / 1000)
          // 鼠标留在旧页面的坐标上没意义：换页时先藏起来，挪到新页面当前这一屏的中间（下一次移动从这里出发）
          if (!firstOpen) {
            const cx0 = pgOf.width * 0.56
            const cy0 = (scrollAt[pk] ?? 0) + pgOf.vh * 0.55
            tl.to(S, { curO: 0, duration: 0.15 }, t)
            tl.set(S, { curX: cx0, curY: cy0 }, t + 0.16)
            lastCursor = { x: cx0, y: cy0 }
          }
          break
        }
        case 'move': {
          // 镜头一次移到这一块：滚动、对焦、推近 / 拉远、窗口姿态同一个起点、同一个缓动，不分几段走
          if (!pgOf) break
          const r = a.rect
          const browse = a.mode === 'browse'
          let y = Number(a.y)
          if (!Number.isFinite(y) && r) y = browse ? r.y - 30 : r.h <= pgOf.vh * 0.62 ? r.y + r.h / 2 - pgOf.vh * 0.42 : r.y - 40
          if (!Number.isFinite(y)) y = 0
          y = clamp(y, 0, pgOf.maxScroll)
          const side = a.side === 'left' ? -1 : a.side === 'right' ? 1 : 0
          const kk = pgOf.k
          const room = port ? 0.86 : side ? 0.5 : 0.7
          const wantZoom = Boolean(r) && a.zoom !== false && !browse
          const zz = wantZoom ? clamp(Number(a.z) || Math.min((W * room) / (r.w * kk + 90 * s), (H * (port ? 0.42 : 0.62)) / (r.h * kk + 70 * s)), 1.1, Number(a.max) || 2.1) : 1
          const ease = 'power3.inOut'
          const sc0 = scrollAt[pk] ?? 0
          const far = Math.abs(y - sc0) > pgOf.vh * 0.75
          tl.to(scroll, { [pk]: y, duration: d, ease }, t)
          scrollAt[pk] = y
          const fx = r ? r.x + r.w / 2 : pgOf.width / 2
          const fy = r ? r.y + r.h / 2 : y + pgOf.vh / 2
          // 镜头本来没推近：对焦点直接放到新位置（不然推近时镜头会从上一个老位置扫过来）
          if (cam.m < 0.01) tl.set(S, { fx, fy }, t)
          if (cam.z > 1.15 && wantZoom && far) {
            // 推近着去很远的地方：中途先退一些再推上去（像人手动操作镜头那样，不是贴着页面硬拖）
            const dip = Math.max(1, Math.min(cam.z, zz) * 0.68)
            tl.to(S, { keyframes: [{ z: dip, duration: d * 0.5, ease: 'sine.in' }, { z: zz, duration: d * 0.5, ease: 'sine.out' }] }, t)
          } else tl.to(S, { z: zz, duration: d, ease }, t)
          tl.to(S, { m: wantZoom ? 1 : 0, fx, fy, ox: wantZoom && !port ? side * -0.2 : 0, oy: wantZoom && port && side ? 0.14 : 0, duration: d, ease }, t)
          const rx = wantZoom ? 3 + (zz < 1.5 ? 2 : 0) : Number.isFinite(Number(a.rx)) ? Number(a.rx) : 9
          const ry = wantZoom ? (side ? side * 4 : -3) : Number.isFinite(Number(a.ry)) ? Number(a.ry) : -8
          tl.to(S, { rx, ry, rz: 0, duration: d * 1.15, ease: 'sine.inOut' }, t)
          if (wantZoom && cam.z < 1.05) sfx('zoom', t + d * 0.45, -12)
          else if (!wantZoom && cam.z > 1.05) sfx('zoom-out', t + d * 0.4, -14)
          else if (Math.abs(y - sc0) > 120) sfx('scroll', t, -16)
          cam.z = zz
          cam.m = wantZoom ? 1 : 0
          // 滚着看一整块：到位以后再慢慢往下滚
          if (browse && r) {
            const y2 = clamp(r.y + r.h - pgOf.vh + 30, y, pgOf.maxScroll)
            tl.to(scroll, { [pk]: y2, duration: Math.max(0.8, Number(a.d2) || 2), ease: 'sine.inOut' }, t + d)
            scrollAt[pk] = y2
          }
          break
        }
        case 'scroll':
        case 'browse': {
          if (!pgOf) break
          const r = a.rect
          let y = Number(a.y)
          if (!Number.isFinite(y) && r) {
            if (a.do === 'browse') y = r.y - 30
            else y = r.h <= pgOf.vh * 0.62 ? r.y - pgOf.vh * 0.3 : r.y - 40
          }
          if (!Number.isFinite(y)) break
          y = clamp(y, 0, pgOf.maxScroll)
          tl.to(scroll, { [pk]: y, duration: d, ease: a.do === 'browse' ? 'sine.inOut' : 'power3.inOut' }, t)
          scrollAt[pk] = y
          if (a.do === 'browse' && r) {
            const y2 = clamp(r.y + r.h - pgOf.vh + 30, y, pgOf.maxScroll)
            tl.to(scroll, { [pk]: y2, duration: Math.max(0.6, Number(a.d2) || d), ease: 'sine.inOut' }, t + d)
          }
          if (d >= 0.5) sfx('scroll', t, -16)
          break
        }
        case 'cursor': {
          const x = Number(a.x)
          const y = Number(a.y)
          if (!Number.isFinite(x) || !Number.isFinite(y)) break
          const from = { ...lastCursor }
          const bend = { k: 0 }
          const dx = x - from.x
          const dy = y - from.y
          // 弧线：控制点在连线中点往一侧偏 18%
          const cx = from.x + dx / 2 - dy * 0.18
          const cy = from.y + dy / 2 + dx * 0.18
          tl.to(S, { curO: 1, duration: 0.2, ease: 'power1.out' }, t)
          tl.to(bend, {
            k: 1, duration: d, ease: 'power2.inOut',
            onUpdate() {
              const q = bend.k
              S.curX = (1 - q) * (1 - q) * from.x + 2 * (1 - q) * q * cx + q * q * x
              S.curY = (1 - q) * (1 - q) * from.y + 2 * (1 - q) * q * cy + q * q * y
            }
          }, t)
          lastCursor = { x, y }
          break
        }
        case 'click': {
          tl.to(S, { press: 1, duration: 0.08, ease: 'power2.out' }, t)
          tl.to(S, { press: 0, duration: 0.22, ease: 'back.out(3)' }, t + 0.08)
          const rp = mk('div', 'gt-ripple', space)
          const x = Number.isFinite(Number(a.x)) ? Number(a.x) : lastCursor.x
          const y = Number.isFinite(Number(a.y)) ? Number(a.y) : lastCursor.y
          rp.dataset.x = String(x)
          rp.dataset.y = String(y)
          rp.dataset.page = pk
          tl.fromTo(rp, { scale: 0.2, opacity: 0.95 }, { scale: 1.6, opacity: 0, duration: 0.6, ease: 'power2.out', immediateRender: false }, t + 0.04)
          sfx('mouse-click', t, -4)
          break
        }
        case 'burst': {
          const x = Number.isFinite(Number(a.x)) ? Number(a.x) : lastCursor.x
          const y = Number.isFinite(Number(a.y)) ? Number(a.y) : lastCursor.y
          for (let i = 0; i < 9; i += 1) {
            const sp = mk('div', 'gt-spark', space, ICON.starFill)
            sp.dataset.x = String(x)
            sp.dataset.y = String(y)
            sp.dataset.page = pk
            const ang = (i / 9) * Math.PI * 2 + 0.3
            const dist = (70 + (i % 3) * 22) * s
            tl.fromTo(sp, { x: 0, y: 0, scale: 0.3, opacity: 1, rotation: 0 }, { x: Math.cos(ang) * dist, y: Math.sin(ang) * dist, scale: 1 - (i % 3) * 0.2, opacity: 0, rotation: 140, duration: 0.8, ease: 'power3.out', immediateRender: false }, t)
          }
          sfx('sparkle', t, -6)
          break
        }
        case 'hl': {
          const r = a.rect
          if (!r) break
          const pad = 7
          const to = { hx: r.x - pad, hy: r.y - pad, hw: r.w + pad * 2, hh: r.h + pad * 2 }
          if (!lastHl) {
            // 第一次出现：从稍大一圈收进来
            tl.set(S, { hx: to.hx - 24, hy: to.hy - 16, hw: to.hw + 48, hh: to.hh + 32 }, t)
            tl.to(S, { ...to, ho: 1, duration: 0.5, ease: 'expo.out' }, t)
          } else tl.to(S, { ...to, ho: 1, duration: 0.62, ease: 'expo.inOut' }, t)
          tl.to(S, { spot: a.spot === false ? 0 : 1, duration: 0.5, ease: 'power2.out' }, t)
          if (a.label) {
            labels.push([t + 0.3, String(a.label), r])
            tl.fromTo(S, { lo: 0 }, { lo: 1, duration: 0.35, ease: 'back.out(2)', immediateRender: false }, t + 0.3)
          } else tl.to(S, { lo: 0, duration: 0.15 }, t)
          sfx('highlight', t + 0.1, -10)
          lastHl = r
          break
        }
        case 'hlOff': {
          tl.to(S, { ho: 0, spot: 0, lo: 0, so: 0, duration: 0.3, ease: 'power2.in' }, t)
          lastHl = null
          break
        }
        case 'sel': {
          const r = a.rect
          if (!r) break
          tl.set(S, { sx: r.x - 2, sy: r.y - 2, sw: 0, sh: r.h + 4, so: 1 }, t)
          tl.to(S, { sw: r.w + 4, duration: d, ease: 'power1.inOut' }, t)
          // 鼠标跟着拖过去
          const dragFrom = { x: r.x, y: r.y + r.h * 0.6 }
          const drag = { k: 0 }
          tl.set(S, { curO: 1 }, t)
          tl.to(drag, { k: 1, duration: d, ease: 'power1.inOut', onUpdate() { S.curX = dragFrom.x + r.w * drag.k; S.curY = dragFrom.y } }, t)
          lastCursor = { x: r.x + r.w, y: dragFrom.y }
          tl.to(S, { so: 0, duration: 0.35 }, t + d + Math.max(0.6, Number(a.hold) || 1.2))
          break
        }
        case 'zoom': {
          const r = a.rect
          if (!r || !pgOf) break
          const side = a.side === 'left' ? -1 : a.side === 'right' ? 1 : 0
          const kk = pgOf.k
          const room = port ? 0.86 : side ? 0.5 : 0.7
          const zz = clamp(Number(a.z) || Math.min((W * room) / (r.w * kk + 90 * s), (H * (port ? 0.42 : 0.62)) / (r.h * kk + 70 * s)), 1.08, Number(a.max) || 2.2)
          // 卡片在右边 → 目标挪到画面左边三分之一（横屏）；竖屏卡片在上面 → 目标往下挪
          tl.to(S, { z: zz, m: 1, fx: r.x + r.w / 2, fy: r.y + r.h / 2, ox: port ? 0 : side * -0.2, oy: port && side ? 0.14 : 0, duration: d, ease: 'expo.inOut' }, t)
          tl.to(S, { rx: 3 + (zz < 1.5 ? 2 : 0), ry: side ? side * 4 : -3, rz: 0, duration: d, ease: 'power2.inOut' }, t)
          sfx('zoom', t + d * 0.45, -12)
          cam.z = zz
          cam.m = 1
          break
        }
        case 'unzoom': {
          tl.to(S, { z: 1, m: 0, ox: 0, oy: 0, duration: d, ease: 'power3.inOut' }, t)
          tl.to(S, { rx: Number.isFinite(Number(a.rx)) ? Number(a.rx) : 9, ry: Number.isFinite(Number(a.ry)) ? Number(a.ry) : -8, duration: d * 1.15, ease: 'sine.inOut' }, t)
          sfx('zoom-out', t + d * 0.4, -14)
          cam.z = 1
          cam.m = 0
          break
        }
        case 'montage': {
          buildMontage(a, t, d)
          break
        }
        case 'tilt': {
          tl.to(S, { rx: Number(a.rx) || 0, ry: Number(a.ry) || 0, rz: Number(a.rz) || 0, duration: d, ease: 'sine.inOut' }, t)
          break
        }
        case 'card': {
          buildCard(a, t)
          break
        }
        case 'chapter': {
          buildChapter(a, t)
          break
        }
        case 'outro': {
          buildOutro(t, d)
          break
        }
        default:
          break
      }
    }
    // 片头之后左上角常驻仓库牌
    if (badgeAt === null) badgeAt = hasMontage ? (Number(hasMontage.t) || 0) + (Number(hasMontage.d) || 5) + 0.3 : 0.3
    const outroAct = first('outro')
    tl.fromTo(badge, { opacity: 0, x: -20 * u }, { opacity: 1, x: 0, duration: 0.5, ease: 'power3.out', immediateRender: false }, badgeAt)
    if (outroAct) tl.to(badge, { opacity: 0, duration: 0.3 }, Number(outroAct.t) || D)
    if (outroAct && chapEl) tl.to(chapEl, { opacity: 0, duration: 0.3 }, Number(outroAct.t) || D)
    // 背景光晕慢慢漂
    glows.forEach((g, i) => tl.fromTo(g, { x: 0, y: 0 }, { x: (i % 2 ? -1 : 1) * W * 0.05, y: (i ? 1 : -1) * H * 0.05, duration: D, ease: 'sine.inOut', immediateRender: false }, 0))
    tl.set({}, {}, D)

    // ── 每帧摆 DOM ──
    function pageAt(t) {
      let k = order[0] || ''
      for (const [at, key] of pageSwitches) if (t >= at) k = key
      return k
    }
    function draw(t) {
      const key = pageAt(t)
      const pg = P[key]
      // 窗口姿态（再加一点呼吸漂移，静止的窗口显得死）
      const drift = 1 - S.m * 0.6
      const rx = S.rx + Math.sin(t * 0.45) * 0.9 * drift
      const ry = S.ry + Math.sin(t * 0.31 + 1.3) * 1.4 * drift
      const rz = S.rz + Math.sin(t * 0.23 + 0.4) * 0.25 * drift
      const rise = (1 - S.winIn) * H * 0.75
      win.style.transform = `translate(${S.wx}px, ${S.wy + rise}px) perspective(${2600 * s}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${S.ws})`
      win.style.opacity = String(clamp(S.winIn * 1.6, 0, 1))
      floor.style.opacity = String(S.winIn * (1 - S.m * 0.5))
      floor.style.transform = `translate(${S.wx}px, ${S.wy + rise * 0.5}px) scaleX(${S.ws})`
      // 镜头：页面点 (fx, fy) 推到画面中心（ox / oy 是给卡片让位的偏移）
      let Tx = W / 2
      let Ty = H / 2
      if (pg) {
        const sc = scroll[key] || 0
        // 推近以后镜头轻轻跟着鼠标走（录屏软件的「鼠标跟随放大」）
        // 只跟着鼠标在对焦点附近的那一点偏移走（鼠标在很远的地方飞过来时镜头不跟着甩）
        const fol = 0.18 * S.curO
        const dxF = clamp(S.curX - S.fx, -pg.width * 0.25, pg.width * 0.25)
        const dyF = clamp(S.curY - S.fy, -pg.vh * 0.25, pg.vh * 0.25)
        const Fx = winX + (S.fx + dxF * fol) * pg.k
        const Fy = winY + chromeH + (S.fy + dyF * fol - sc) * pg.k
        Tx = lerp(W / 2, Fx, S.m)
        Ty = lerp(H / 2, Fy, S.m)
      }
      const Cx = W / 2 + (S.ox || 0) * W
      const Cy = lerp(H / 2, H * (port ? 0.5 : 0.47), S.m) + (S.oy || 0) * H
      let tx = Cx - S.z * Tx
      let ty = Cy - S.z * Ty
      // 推近时别把窗口外面的背景露出来（像录屏软件那样，放大后画面里全是网页）：窗口放大后比画面大的那个方向，边缘夹在画面外
      // 夹的力度随「窗口比画面大出多少」慢慢加上去（一下子夹上会让窗口跳一下）
      if (S.m > 0.01 && S.z > 1.02) {
        const mg = 24 * s
        const L = winX * S.z
        const R = (winX + winW) * S.z
        const Tp = winY * S.z
        const B = (winY + winH) * S.z
        const ax = clamp((R - L - W - mg * 2) / (W * 0.12), 0, 1)
        const ay = clamp((B - Tp - H - mg * 2) / (H * 0.12), 0, 1)
        if (ax > 0) tx = lerp(tx, clamp(tx, W + mg - R, -L - mg), S.m * ax)
        if (ay > 0) ty = lerp(ty, clamp(ty, H + mg - B, -Tp + (port ? H * 0.04 : 0)), S.m * ay)
      }
      // 停着的时候镜头也极慢地推一点（静止的画面显得死）
      const breathe = 1 + 0.008 * Math.sin(t * 0.42) * (0.4 + S.m)
      camEl.style.transform = `translate(${tx}px, ${ty}px) scale(${S.z * breathe})`
      // 页面滚动 + 换标签页的横滑；会动的那几屏在窗口里看得见才挂上
      for (const k of order) {
        const p = P[k]
        const sc = scroll[k] || 0
        p.layer.style.transform = `translate(${(PX[k] || 0) * viewW}px, ${-sc * p.k}px)`
        const shown = Number(p.layer.style.opacity || 0) > 0.01 && S.winIn > 0.02
        for (const lv of p.lives) {
          const want = shown && lv.y < sc + p.vh && lv.y + lv.ch > sc
          if (want && !lv.on) p.layer.appendChild(lv.el)
          else if (!want && lv.on) lv.el.remove()
          lv.on = want
        }
      }
      if (pg) {
        const kk = pg.k
        const sc = scroll[key] || 0
        space.style.transform = `translate(0px, ${-sc * kk}px)`
        // 高亮框 + 四周压暗
        hl.style.left = `${S.hx * kk}px`
        hl.style.top = `${S.hy * kk}px`
        hl.style.width = `${S.hw * kk}px`
        hl.style.height = `${S.hh * kk}px`
        hl.style.opacity = String(S.ho)
        hl.style.boxShadow = `0 0 0 ${4 * s}px ${hexA(acc, 0.22)}, 0 0 ${26 * s}px ${hexA(acc, 0.55)}, 0 0 0 ${4000 * s}px rgba(8,10,16,${0.3 * S.spot * S.ho})`
        hl.style.background = hexA(acc, 0.06)
        // 标签贴在框下面（下面放不下就放上面）
        let text = ''
        let lr = null
        for (const [at, tx, r] of labels) if (t >= at) { text = tx; lr = r }
        if (lab.textContent !== text) lab.textContent = text
        if (lr) {
          const below = (lr.y + lr.h + 60 - sc) * kk < viewH
          lab.style.left = `${(S.hx + 4) * kk}px`
          lab.style.top = below ? `${(S.hy + S.hh) * kk + 12 * s}px` : `${S.hy * kk - 50 * s}px`
        }
        lab.style.opacity = String(S.lo * S.ho)
        lab.style.transform = `scale(${0.6 + 0.4 * S.lo})`
        // 选区
        sel.style.left = `${S.sx * kk}px`
        sel.style.top = `${S.sy * kk}px`
        sel.style.width = `${S.sw * kk}px`
        sel.style.height = `${S.sh * kk}px`
        sel.style.opacity = String(S.so)
        // 鼠标
        cur.style.transform = `translate(${S.curX * kk - 4 * s}px, ${S.curY * kk - 3 * s}px) scale(${(1 - S.press * 0.16) / Math.max(1, Math.sqrt(S.z))})`
        cur.style.opacity = String(S.curO * S.winIn)
        for (const el of space.querySelectorAll('.gt-ripple,.gt-spark')) {
          const same = el.dataset.page === key
          el.style.left = `${Number(el.dataset.x) * kk}px`
          el.style.top = `${Number(el.dataset.y) * kk}px`
          el.style.visibility = same ? 'visible' : 'hidden'
        }
      }
      // 地址栏
      let uk = order[0] || ''
      for (const [at, k2] of urlSwitches) if (t >= at) uk = k2
      const full = urlOf(uk)
      const n = Math.round(S.urlN)
      const shown = full.slice(0, n)
      const slash = shown.indexOf('/')
      const html = slash > 0 ? `<span class="host">${esc(shown.slice(0, slash))}</span><span class="path">${esc(shown.slice(slash))}</span>` : `<span class="host">${esc(shown)}</span>`
      if (urlText.dataset.v !== shown) {
        urlText.innerHTML = html
        urlText.dataset.v = shown
      }
      caret.style.opacity = String(S.caretO * (Math.floor(t * 3) % 2 ? 1 : 0.2))
      for (const k of order) {
        const tab = tabEls[k]
        const want = k === uk ? 'gt-tab on' : 'gt-tab'
        if (tab && tab.className !== want) tab.className = want
      }
      loadBar.style.width = `${S.load * 100}%`
      loadBar.style.opacity = String(S.loadO)
      for (const fn of drawHooks) fn(t)
    }

    // ── 片头 ──
    function buildIntro(t, d) {
      const box = mk('div', 'gt-intro', ui)
      const av = repo.avatar ? `<img class="av" src="${esc(src(repo.avatar))}">` : `<div class="av" style="display:flex;align-items:center;justify-content:center;color:#fff">${ICON.github}</div>`
      box.innerHTML = `<div class="gh">${ICON.github}</div><div class="x1" style="margin-top:${26 * u}px">${av}</div>` +
        `<div class="nm">${esc(repo.name || '')}</div><div class="ow">${esc(repo.owner ? `github.com/${repo.owner}` : '')}</div>` +
        (repo.descriptionZh || repo.description ? `<div class="ds">${esc(repo.descriptionZh || repo.description)}</div>` : '') +
        `<div class="row">${pill('star', repo.starsText ? `${repo.starsText} Stars` : '', 'y')}${pill('code', repo.language || '')}${pill('scale', repo.licenseName || '')}</div>`
      const sweep = mk('div', 'gt-sweep', box)
      const kids = [...box.children].filter((c) => c !== sweep)
      tl.fromTo(kids[0], { opacity: 0, y: 20 * u, scale: 0.7 }, { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: 'back.out(2)', immediateRender: true }, t + 0.05)
      tl.fromTo(kids[1], { opacity: 0, scale: 0.4, rotation: -8 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.7, ease: 'back.out(1.8)', immediateRender: true }, t + 0.25)
      tl.fromTo(kids.slice(2), { opacity: 0, y: 36 * u }, { opacity: 1, y: 0, duration: 0.6, ease: 'expo.out', stagger: 0.14, immediateRender: true }, t + 0.5)
      const chips = box.querySelectorAll('.row .gt-pill')
      tl.fromTo(chips, { opacity: 0, y: 18 * u, scale: 0.85 }, { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: 'back.out(2)', stagger: 0.1, immediateRender: true }, t + 0.95)
      tl.fromTo(sweep, { xPercent: -100 }, { xPercent: 100, duration: 1.2, ease: 'power2.inOut', immediateRender: true }, t + 0.7)
      sfx('title-hit', t + 0.3, -6)
      sfx('pop', t + 1.0, -12)
      // 收尾：标题缩小飞向左上角的仓库牌（到了就变成仓库牌），同时窗口从下面翻上来 —— 两个动作叠在一起，没有空档
      const out = t + Math.max(1.6, d - 0.75)
      const bx = 48 * u + 140 * u - W / 2
      const by = (port ? H * 0.11 : 40 * u) + 22 * u - H / 2
      tl.to(box, { x: bx, y: by, scale: 0.2, duration: 0.85, ease: 'power3.inOut' }, out)
      tl.to(box, { opacity: 0, duration: 0.45, ease: 'power1.in' }, out + 0.4)
      tl.fromTo(S, { winIn: 0, rx: 30, ry: -14, rz: 3 }, { winIn: 1, rx: 10, ry: -8, rz: 0, duration: 1.25, ease: 'expo.out', immediateRender: true }, out + 0.1)
      sfx('whoosh-soft', out + 0.35, -4)
      badgeAt = out + 0.7
    }
    /**
     * 开场示例快剪：后面一面倾斜的作品墙（每张是一个示例的封面，一排排慢慢横移），
     * 前面一个接一个推出示例的真视频（从侧面转进来、慢慢推近、往另一边转走，前一个走的时候后一个已经在进，中间不停），
     * 下面一行「示例 01 · 名字」。最后整面墙冲向镜头散开，接片头（then: 'intro'）或直接把浏览器窗口翻上来（then: 'window'）。
     */
    function buildMontage(a, t, d) {
      const items = (Array.isArray(story.examples) ? story.examples : []).filter((x) => x && x.src).slice(0, 6)
      if (!items.length) return
      const reel = mk('div', 'gt-reel')
      root.insertBefore(reel, ui)
      const tEnd = t + d
      // 作品墙
      const cols = port ? 3 : 4
      const rows = port ? 6 : 4
      const cw = port ? W * 0.44 : W * 0.27
      const chh = cw * 0.625
      const gap = W * 0.028
      const wallW = (cols + 1) * (cw + gap)
      const wallH = rows * (chh + gap)
      const wall = mk('div', 'gt-wall', reel)
      Object.assign(wall.style, { width: `${wallW}px`, height: `${wallH}px`, left: `${(W - wallW) / 2}px`, top: `${(H - wallH) / 2}px` })
      gsap.set(wall, { rotationX: 26, rotationZ: -9, scale: 1.12, transformPerspective: 2200 })
      for (let r = 0; r < rows; r += 1) {
        const row = mk('div', 'gt-wrow', wall)
        Object.assign(row.style, { top: `${r * (chh + gap)}px`, height: `${chh}px`, width: `${wallW}px` })
        for (let c = 0; c < cols + 1; c += 1) {
          const it = items[(r * 2 + c) % items.length]
          const card = mk('div', 'gt-wcard', row)
          Object.assign(card.style, { left: `${c * (cw + gap)}px`, width: `${cw}px`, height: `${chh}px` })
          const pic = it.poster || (it.kind === 'image' ? it.src : '')
          if (pic) {
            const im = mk('img', null, card)
            imgJobs.push(loadImg(src(pic)).then((ok) => { if (ok) im.src = ok.src }))
          }
        }
        const dir = r % 2 ? 1 : -1
        tl.fromTo(row, { x: dir * -W * 0.07 }, { x: dir * W * 0.07, duration: d + 0.5, ease: 'none', immediateRender: true }, t)
      }
      tl.fromTo(wall, { opacity: 0, scale: 1.3 }, { opacity: 1, scale: 1.12, duration: 1.1, ease: 'expo.out', immediateRender: true }, t)
      const dim = mk('div', 'gt-rdim', reel)
      tl.fromTo(dim, { opacity: 0 }, { opacity: 1, duration: 0.7, ease: 'power1.inOut', immediateRender: true }, t + 0.35)
      // 前面一个个推出来的示例
      const n = Math.min(5, items.length)
      const hookY = a.hook ? (port ? H * 0.15 : H * 0.12) : 0
      const h0 = t + 0.5
      const h1 = tEnd - 0.7
      const seg = Math.max(0.9, (h1 - h0) / n)
      const centerY = a.hook ? (port ? H * 0.5 : H * 0.55) : port ? H * 0.46 : H * 0.48
      const maxW = port ? W * 0.88 : W * 0.6
      const maxH = port ? H * 0.42 : H * (a.hook ? 0.56 : 0.62)
      for (let k = 0; k < n; k += 1) {
        const it = items[k]
        const ar = Number(it.w) > 0 && Number(it.h) > 0 ? Number(it.w) / Number(it.h) : 16 / 10
        let bw = maxW
        let bh = bw / ar
        if (bh > maxH) {
          bh = maxH
          bw = bh * ar
        }
        const hero = mk('div', 'gt-hero', reel)
        Object.assign(hero.style, { left: `${(W - bw) / 2}px`, top: `${centerY - bh / 2}px`, width: `${bw}px`, height: `${bh}px` })
        const inner = mk('div', 'gt-hin', hero)
        const at = h0 + k * seg
        if (it.kind === 'video') {
          const v = makeVideo(src(it.src), true)
          v.dataset.start = String(Math.round(at * 1000) / 1000)
          inner.appendChild(v)
          imgJobs.push(waitVideo(v))
          reelVideos.push({ el: v, parent: inner, a: at - 0.05, b: at + seg + 0.7, on: true })
        } else {
          const im = mk('img', null, inner)
          imgJobs.push(loadImg(src(it.src)).then((ok) => { if (ok) im.src = ok.src }))
        }
        // 名字贴在画面左下角里面（放在画面下面会和字幕撞在一起）
        const chip = mk('div', 'gt-hchip', hero, `<b>${String(k + 1).padStart(2, '0')}</b><span>${esc(String(it.label || '示例').slice(0, 32))}</span>`)
        // 像转盘一样同一个方向走：新的从右边转进来、旧的往左边转出去（两个不会撞在同一边）
        hero.style.zIndex = String(10 + k)
        tl.fromTo(hero, { opacity: 0, scale: 0.78, rotationY: -34, rotationX: 4, x: W * 0.3, y: 24 * u }, { opacity: 1, scale: 1, rotationY: 0, rotationX: 0, x: 0, y: 0, duration: 0.8, ease: 'power3.out', immediateRender: true }, at)
        tl.fromTo(inner, { scale: 1 }, { scale: 1.07, duration: seg + 0.9, ease: 'none', immediateRender: true }, at)
        tl.fromTo(chip, { opacity: 0, y: 18 * u }, { opacity: 1, y: 0, duration: 0.45, ease: 'back.out(1.8)', immediateRender: true }, at + 0.3)
        sfx('whoosh-soft', at + 0.2, -10)
        if (k < n - 1) {
          // 走的时候下一个已经在进：两个动作叠 0.25 秒，中间不停
          tl.to(hero, { opacity: 0, scale: 0.8, rotationY: 30, x: -W * 0.32, duration: 0.6, ease: 'power3.in' }, at + seg - 0.25)
          tl.to(chip, { opacity: 0, y: -12 * u, duration: 0.25, ease: 'power2.in' }, at + seg - 0.3)
        } else {
          // 最后一个：冲向镜头散开
          tl.to(hero, { scale: 1.45, opacity: 0, duration: 0.75, ease: 'power2.in' }, tEnd - 0.75)
          tl.to(chip, { opacity: 0, duration: 0.25 }, tEnd - 0.75)
        }
      }
      if (a.hook) {
        const hk = mk('div', 'gt-hook', reel)
        hk.style.top = `${hookY}px`
        const chars = [...String(a.hook)]
        hk.innerHTML = chars.map((ch) => (ch === ' ' ? ' ' : `<span>${esc(ch)}</span>`)).join('')
        const spans = hk.querySelectorAll('span')
        tl.fromTo(spans, { opacity: 0, y: 40 * u, rotationX: -70 }, { opacity: 1, y: 0, rotationX: 0, duration: 0.6, ease: 'expo.out', stagger: Math.min(0.05, 0.9 / Math.max(1, chars.length)), immediateRender: true }, t + 0.25)
        tl.to(hk, { opacity: 0, y: -30 * u, duration: 0.45, ease: 'power2.in' }, tEnd - 0.8)
        sfx('title-hit', t + 0.3, -8)
      }
      tl.to(wall, { scale: 1.7, opacity: 0, duration: 0.85, ease: 'power2.in' }, tEnd - 0.85)
      tl.to(dim, { opacity: 0, duration: 0.6 }, tEnd - 0.6)
      tl.set(reel, { visibility: 'hidden' }, tEnd + 0.05)
      sfx('whoosh', tEnd - 0.3, -6)
      if (a.then === 'window') {
        tl.fromTo(S, { winIn: 0, rx: 30, ry: -14, rz: 3 }, { winIn: 1, rx: 10, ry: -8, rz: 0, duration: 1.25, ease: 'expo.out', immediateRender: true }, tEnd - 0.45)
        badgeAt = tEnd + 0.3
      }
    }
    function pill(ic, text, cls) {
      return text ? `<div class="gt-pill ${cls || ''}">${icon(ic)}<span>${esc(text)}</span></div>` : ''
    }
    function buildBadge() {
      const b = mk('div', 'gt-badge', ui)
      const av = repo.avatar ? `<img src="${esc(src(repo.avatar))}">` : `<span class="ph"></span>`
      b.innerHTML = `${av}<span style="display:flex;color:inherit">${ICON.github}</span><span><span class="o">${esc(repo.owner || '')} / </span>${esc(repo.name || '')}</span>`
      b.style.opacity = '0'
      if (port) b.style.top = `${H * 0.11}px`
      return b
    }
    function buildChapter(a, t) {
      const x = mk('div', 'gt-chap', ui, `${a.n ? `<b>${esc(String(a.n).padStart(2, '0'))}</b>` : ''}<span>${esc(a.text || '')}</span>`)
      // 放在仓库牌右边（字体已经加载好，直接量仓库牌的宽度）
      const bw = badge.offsetWidth || Math.round(((repo.owner || '').length + (repo.name || '').length) * 12.5 * u + 150 * u)
      x.style.left = `${48 * u + bw + 16 * u}px`
      if (port) {
        x.style.left = `${48 * u}px`
        x.style.top = `${H * 0.11 + 70 * u}px`
      }
      x.style.opacity = '0'
      if (chapEl) tl.to(chapEl, { opacity: 0, y: -14 * u, duration: 0.25, ease: 'power2.in' }, t)
      tl.fromTo(x, { opacity: 0, y: 14 * u }, { opacity: 1, y: 0, duration: 0.4, ease: 'back.out(2)', immediateRender: false }, t + 0.15)
      chapEl = x
      sfx('swipe', t + 0.15, -14)
    }

    // ── 信息卡 ──
    function cardBox(a, t) {
      const c = mk('div', 'gt-card', ui)
      const side = a.side === 'left' ? 'left' : 'right'
      const cw = port ? W * 0.86 : W * 0.335
      c.style.width = `${cw}px`
      if (port) {
        c.style.left = `${(W - cw) / 2}px`
        c.style.top = `${H * 0.17}px`
      } else {
        c.style[side] = `${W * 0.055}px`
        c.style.top = `${H * 0.2}px`
      }
      c.style.opacity = '0'
      const until = Number(a.until) || t + 3
      const dir = port ? 0 : side === 'right' ? 1 : -1
      tl.fromTo(c, { opacity: 0, x: dir * 60 * u, y: port ? -40 * u : 10 * u, scale: 0.92, rotationY: dir * -14 }, { opacity: 1, x: 0, y: 0, scale: 1, rotationY: 0, duration: 0.6, ease: 'expo.out', immediateRender: false }, t)
      tl.to(c, { opacity: 0, x: dir * 40 * u, scale: 0.96, duration: 0.35, ease: 'power2.in' }, Math.max(t + 0.8, until - 0.3))
      sfx('pop', t + 0.05, -8)
      return c
    }
    function stagger(els, t, step) {
      els.forEach((e, i) => tl.fromTo(e, { opacity: 0, y: 16 * u }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out', immediateRender: false }, t + i * (step || 0.16)))
    }
    function buildCard(a, t) {
      const type = String(a.type || 'tip')
      const c = cardBox(a, t)
      if (type === 'stat') {
        c.innerHTML = `<div class="kick">${icon(a.icon || 'star')}<span>${esc(a.kicker || 'GITHUB')}</span></div><div class="big">0</div><div class="lab">${esc(a.label || '')}</div>${a.sub ? `<div class="txt">${esc(a.sub)}</div>` : ''}`
        const big = c.querySelector('.big')
        const target = Number(a.value) || 0
        const fmt = String(a.format || 'zh')
        const cnt = { v: 0 }
        tl.to(cnt, { v: target, duration: 1.1, ease: 'power3.out', onUpdate() { big.textContent = formatNum(cnt.v, target, fmt, a.suffix) } }, t + 0.2)
        big.textContent = formatNum(0, target, fmt, a.suffix)
        sfx('number-roll', t + 0.2, -10)
        stagger([...c.children].slice(2), t + 0.5)
        return
      }
      if (type === 'license') {
        const allow = (a.allow || []).slice(0, 4)
        const must = (a.must || []).slice(0, 3)
        const deny = (a.deny || []).slice(0, 3)
        const row = (ic, color, text) => `<div class="gt-row"><span class="ic" style="background:${color}">${icon(ic)}</span><span>${esc(text)}</span></div>`
        c.innerHTML = `<div class="kick">${icon('scale')}<span>${esc(a.kicker || '开源协议')}</span></div><div class="ttl">${esc(a.name || '')}</div>` +
          (a.short ? `<div class="txt">${esc(a.short)}</div>` : '') +
          (allow.length ? `<div class="gt-chips">${allow.map((x) => `<span class="gt-chip" style="background:rgba(63,185,80,.16);color:#3fb950">${icon('check')}${esc(x)}</span>`).join('')}</div>` : '') +
          must.map((x) => row('alert', '#d29922', x)).join('') + deny.map((x) => row('x', '#f85149', x)).join('')
        stagger([...c.children].slice(1), t + 0.35, 0.22)
        return
      }
      if (type === 'code') {
        const cmd = String(a.text || a.code || '')
        c.innerHTML = `<div class="kick">${icon('terminal')}<span>${esc(a.kicker || '一行命令上手')}</span></div>${a.title ? `<div class="ttl" style="font-size:${36 * u}px">${esc(a.title)}</div>` : ''}<div class="gt-term"><span class="p">$ </span><span class="cmd"></span><span class="c"></span>${a.output ? `<div class="o">${esc(a.output)}</div>` : ''}</div>`
        const cmdEl = c.querySelector('.cmd')
        const caretEl = c.querySelector('.gt-term .c')
        const outEl = c.querySelector('.gt-term .o')
        const typ = { n: 0 }
        const dur = clamp(cmd.length * 0.045, 0.5, 2)
        tl.to(typ, { n: cmd.length, duration: dur, ease: 'none', onUpdate() { cmdEl.textContent = cmd.slice(0, Math.round(typ.n)) } }, t + 0.4)
        sfx('keyboard', t + 0.4, -10)
        drawHooks.push((tt) => { caretEl.style.opacity = Math.floor(tt * 2.6) % 2 ? '1' : '0' })
        if (outEl) tl.fromTo(outEl, { opacity: 0 }, { opacity: 1, duration: 0.3, immediateRender: true }, t + 0.5 + dur)
        return
      }
      if (type === 'points' || type === 'tags' || type === 'info') {
        const items = (a.items || []).slice(0, type === 'tags' ? 10 : 5)
        const ic = type === 'tags' ? 'tag' : type === 'info' ? 'info' : 'list'
        c.innerHTML = `<div class="kick">${icon(a.icon || ic)}<span>${esc(a.kicker || (type === 'tags' ? '关键词' : type === 'info' ? '项目信息' : '重点'))}</span></div>${a.title ? `<div class="ttl">${esc(a.title)}</div>` : ''}`
        if (type === 'tags') {
          const wrap = mk('div', 'gt-chips', c)
          wrap.innerHTML = items.map((x) => `<span class="gt-chip"># ${esc(typeof x === 'string' ? x : x.text)}</span>`).join('')
          stagger([...wrap.children], t + 0.35, 0.09)
        } else {
          items.forEach((x, i) => {
            const it = typeof x === 'string' ? { text: x } : x || {}
            const r = mk('div', 'gt-row', c, `<span class="ic" style="background:var(--acc);font-family:'GTInter';font-weight:800;font-size:${19 * u}px">${type === 'info' ? icon(it.icon || 'info') : i + 1}</span><span>${esc(it.text || '')}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>`)
            const at = Number.isFinite(Number(it.at)) ? Number(it.at) : t + 0.35 + i * 0.3
            tl.fromTo(r, { opacity: 0, x: 24 * u }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out', immediateRender: false }, Math.max(t + 0.3, at))
            if (i) sfx('tick', Math.max(t + 0.3, at), -16)
          })
        }
        return
      }
      // tip / warn
      const warn = type === 'warn'
      if (warn) c.style.borderColor = 'rgba(210,153,34,.6)'
      c.innerHTML = `<div class="kick" style="${warn ? 'color:#d29922' : ''}">${icon(warn ? 'alert' : a.icon || 'bulb')}<span>${esc(a.kicker || (warn ? '注意' : '小科普'))}</span></div>${a.title ? `<div class="ttl">${esc(a.title)}</div>` : ''}${a.text ? `<div class="txt">${esc(a.text)}</div>` : ''}`
      stagger([...c.children].slice(1), t + 0.3, 0.2)
    }

    // ── 片尾 ──
    function buildOutro(t, d) {
      tl.to(S, { z: 1, m: 0, ox: 0, oy: 0, duration: 0.8, ease: 'expo.inOut' }, t)
      tl.to(S, { ho: 0, spot: 0, lo: 0, so: 0, curO: 0, duration: 0.3 }, t)
      if (port) tl.to(S, { ws: 0.62, wy: H * 0.2, rx: 18, ry: 0, rz: 0, duration: 1.0, ease: 'expo.inOut' }, t + 0.1)
      else tl.to(S, { ws: 0.62, wx: -W * 0.2, wy: H * 0.02, rx: 6, ry: 24, rz: -1, duration: 1.0, ease: 'expo.inOut' }, t + 0.1)
      const e = mk('div', 'gt-end', ui)
      if (port) {
        e.style.left = `${W * 0.08}px`
        e.style.top = `${H * 0.12}px`
      } else {
        e.style.left = `${W * 0.53}px`
        e.style.top = `${H * 0.25}px`
      }
      const av = repo.avatar ? `<img class="av" src="${esc(src(repo.avatar))}">` : `<div class="av"></div>`
      e.innerHTML = `${av}<div class="nm">${esc(repo.name || '')}</div><div class="ow">${esc(repo.owner || '')}</div>${repo.descriptionZh || repo.description ? `<div class="ds">${esc(repo.descriptionZh || repo.description)}</div>` : ''}` +
        `<div class="url">${ICON.github}<span>github.com/${esc(repo.fullName || '')}</span></div><div class="btn">${ICON.starFill}<span>Star${repo.starsText ? ` · ${esc(repo.starsText)}` : ''}</span></div>`
      const kids = [...e.children]
      tl.fromTo(kids, { opacity: 0, x: 40 * u }, { opacity: 1, x: 0, duration: 0.55, ease: 'expo.out', stagger: 0.1, immediateRender: true }, t + 0.5)
      const btn = e.querySelector('.btn')
      const pressAt = t + Math.min(d - 0.5, 1.9)
      tl.to(btn, { scale: 0.9, duration: 0.08 }, pressAt)
      tl.to(btn, { scale: 1, duration: 0.35, ease: 'back.out(3)' }, pressAt + 0.08)
      sfx('like', pressAt, -6)
      sfx('whoosh-soft', t + 0.5, -6)
    }

    // 等图片
    await Promise.all(imgJobs)
    if (window.MG) MG.onRender((t) => draw(t))
    draw(0)
    return { tl, S }
  }

  function formatNum(v, target, fmt, suffix) {
    const sfx = suffix || ''
    if (fmt === 'en') {
      if (target >= 1e3) return `${(v / 1e3).toFixed(1)}k${sfx}`
      return `${Math.round(v)}${sfx}`
    }
    if (fmt === 'raw') return `${Math.round(v).toLocaleString('en-US')}${sfx}`
    if (target >= 1e4) return `${(v / 1e4).toFixed(1)}万${sfx}`
    return `${Math.round(v)}${sfx}`
  }
  function hexA(hex, a) {
    const h = String(hex).replace('#', '')
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6)
    const n = parseInt(full, 16)
    if (!Number.isFinite(n)) return `rgba(247,129,102,${a})`
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
  }
  function paintGrain(cv, W, H) {
    const w = Math.round(W / 2)
    const h = Math.round(H / 2)
    cv.width = w
    cv.height = h
    cv.style.width = `${W}px`
    cv.style.height = `${H}px`
    const ctx = cv.getContext('2d')
    const img = ctx.createImageData(w, h)
    let seed = 1234567
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      const v = (seed >> 16) & 255
      img.data[i] = v
      img.data[i + 1] = v
      img.data[i + 2] = v
      img.data[i + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
  }

  K.githubtour = { create }
})()
