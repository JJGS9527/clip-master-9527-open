/**
 * MG 场景写法参考（mg_reference 工具的内容）。
 *
 * 和运行时（resources/mg/runtime.js）、渲染进程（resources/mg/worker.cjs）的实际行为逐条对应——
 * 改那边的能力时这里必须同步，否则模型按这里写的做，画面「莫名其妙不对」。
 * 设计规范部分来自 参考\mg动画视频 的 19 条样片（简报见 tmp-audit/mgref/brief.md）
 * 和 HyperFrames 的动效规则（Apache-2.0，只取思路与数值，不搬代码）。
 */
import { MG_MUSIC_STYLES } from '../../../shared/mgMusicStyles'
import { MG_SFX_GROUPS } from './mgSfxGroups'
import { SFX_ASSETS } from './sfxCatalog'
import { studioReference } from './mgStudioGuide'
import { MG_DESIGN_CREDITS, MG_DESIGN_RULES, MG_PALETTES, MG_TRANSITION_GUIDE } from './mgDesignGuide'
import { cardsTopic } from './mgCardGuide'
import { lyricsReference } from './lyricMotionGuide'
import { MG_STYLE_GUIDE } from './mgStyleGuide'

const RUNTIME = `# MG 场景运行时

一个场景 = 一个 HTML 页面（片段或完整文档都行）。画布 = MG.config.width × MG.config.height 像素（默认等于工程画幅），时长 = duration 秒。
渲染时程序**一帧一帧**推进页面里的时间，每帧截一张图 —— 所以画面只能由「时间」决定，和机器快慢无关。

## 时间已经被接管
performance.now / Date / new Date() / requestAnimationFrame / setTimeout / setInterval / Math.random（带种子）全部跟着渲染帧走。
按正常网页写法写就行：GSAP、anime.js、three.js 渲染循环、ECharts 动画、粒子模拟、Matter.js 物理，渲染出来都是确定的、可重复的。

## 三种驱动方式（可混用）
1. **GSAP 时间线（首选，排版 / UI / 图表 / 转场）**
   const tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } })
   tl.from('.title', { y: 60, opacity: 0, duration: 0.6 }, 0.2) …
   MG.add(tl)          // 必须：paused + MG.add（或 window.__timelines.main = tl）
2. **每帧回调（Canvas / three.js / 程序化图形）**
   MG.onFrame((t, frame, dt) => { /* 按 t 画整帧 */ renderer.render(scene, camera) })
   画面只由 t 算出来最稳（位置 = f(t)），也可以按 dt 累积（物理 / 粒子），程序保证每帧 dt = 1/fps。
3. **CSS 动画 / 过渡 / el.animate()**：自动对齐到虚拟时间（从元素出现那一刻算起），无限循环的也行（旋转、呼吸）。

## API
- MG.config：{ width, height, fps, duration, seed, transparent, params }
- MG.params：write_mg_scene 传的 params（文案、数字、颜色…）
- MG.asset('名字')：write_mg_scene 的 assets 里声明的素材库图片 / 视频地址（<img src> / <video src> / three 贴图都能用）
- MG.time / MG.frame：当前秒 / 帧
- MG.add(x)：登记 GSAP 时间线或补间 / anime.js v4 实例 / Lottie 动画 / (t) => void
- MG.onFrame(fn)：每帧调用 fn(t, frame, dt)（在时间线对齐**之前**跑：适合物理 / 粒子这类自己推进的模拟）
- MG.onRender(fn)：每帧在所有时间线对齐**之后**、截图之前调用 fn(t, frame)——画面由 GSAP 补间的数值决定的整帧绘制放这里（three.js 相机被 tl 推着走、读 gsap 数值画 Canvas），不会慢一帧
- MG.warn('提醒')：记一条提醒，write / preview 的返回里会带上（MGKit 用它报「数据包没装」）
- MG.delay(promise)：出第一帧前要等的异步（fetch 数据、加载模型、解码图片）——等完才开始渲染
- MG.random(seed)：返回一个带种子的随机数函数（同一个 seed 永远同一串）
- MG.progress(a, b)：当前时间在 [a, b] 秒区间里的 0..1

## 声音（和画面写在同一份代码里，渲染时自动合成进视频）
页面本身不发声；这几个调用只是「记下什么时候响什么」，render_mg_scene 渲染完用自研音效引擎 / 钢琴卷帘引擎合成、混好，放进视频。
- MG.sfx('音效id', { at: 秒, gain: dB, pan, pitch, dur, align })：音效点。at 用和 GSAP 时间线同一个数（const T_IN = 0.4; tl.from(el, {…}, T_IN); MG.sfx('pop', { at: T_IN })）；
  **at 是重音点**（画面上要对上的那一刻）：前面带铺垫的声音（whoosh 一类、riser、title-hit 前面那口吸气）自动提前起声、最响处落在 at，不用自己往前减；
  简写 MG.sfx('pop', 1.2)；不给 at = 调用的那一刻（写在 tl.call 里，最多晚 1 帧）。
- MG.music({ style: 'tech' })：这个场景的配乐（按风格自动编曲，也能写 bpm / chords / drums / gain / ending）。多个场景拼成的片子别每个场景各放一段——整片配乐用 add_music_bed 铺一条。
- MG.beat(n) / MG.bar(n)：按配乐速度算第 n 拍 / 第 n 小节的秒数，动作卡拍子用。
- 音效 id、什么动作配什么声音、音量怎么给、配乐风格清单：mg_reference topic=sound。

## GSAP 的几个坑（都在示例里踩过）
- 回调照常触发：onStart / onUpdate / onComplete / tl.call / tl.add(fn) 都按时间顺序执行（放在 0 秒的回调在第 1 帧触发）。
- **时间线里的 from / fromTo 默认在搭建时就把起始值写上去**（immediateRender）。同一个元素做第二次 from / fromTo、
  或者 fromTo 的起始状态本不该从第 0 帧就生效（比如一个 1.2 秒才出现的环），要加 immediateRender: false——否则元素从头就被藏起来 / 露出来。
- 居中别写 CSS 的 transform: translate(-50%)，交给 GSAP：gsap.set(el, { xPercent: -50 })，否则 GSAP 的 x / y / scale 会和它抢 transform。
- SVG 元素的旋转缩放轴用 svgOrigin: 'x y'（SVG 自己的坐标）最准；HTML 元素用 transformOrigin。

## 高层工具包 MGKit（地图 / 地球 / 手绘 / 火柴人 / 数学 / 图解 / 界面演示）
常见题材别从零写：<script src="kb-mg://lib/mg/kit/<名>.js"> 引入后用 window.MGKit.<名>（地球、三维产品是 ES 模块：import { createGlobe } from 'kb-mg://lib/mg/kit/globe3d.js'、import { createProduct } from 'kb-mg://lib/mg/kit/product3d.js'）。
清单和选哪个看 mg_reference topic=kits；每个的完整 API 看 topic=geo / globe / product3d / draw / stickman / math / diagram / ui / collage / finance。
底层算法库 MGKit.core（kit/core.js，全局 MGCore）：程序化动态背景、粒子、弹簧、缓动、噪声抖动、形状变形、路径文字，任何题材都能叠（topic=core）。
约定：动画方法都是 (tl, …, { at, duration })——at = 时间线上的秒数，返回这段动画结束的秒数（方便排下一段）。

## 规则
- **顶层变量别叫 top / location / document / window**（普通 <script> 里的 const / let 和 window 上不可改的同名属性冲突，整段脚本不执行）。
- **像素坐标**：按 MG.config.width / height 排版（常见 1920×1080、1080×1920、1080×1080）。position:absolute + px 最可控；vw / vh / vmin 也行（叠加层用 vmin，横竖屏通用）。
- **不许联网**：库只能用 kb-mg://lib/…（见 libs）；数据用 files 附带（fetch('data.json')）或写在代码里；图片视频用 MG.asset()。外部 URL 会被拦截。
- **字体**：用本机已有的，**一律写回退链**（别的电脑不一定有同一套字体）——
  黑体 "Noto Sans SC", "Microsoft YaHei", sans-serif；宋体 / 衬线 "Noto Serif SC", "SimSun", serif；楷体 / 书法 "Ma Shan Zheng", "KaiTi", serif；
  西文数字 "Bahnschrift", "Segoe UI", sans-serif；其它西文 "Arial Black" / "Impact" / "Georgia" / "Consolas"。
  字重 100–900 都能用的是 Noto 系（可变字重），雅黑只有 400 / 700。楷体偏细，做毛笔大字要 font-weight:700 + -webkit-text-stroke 1–2px。
  程序字体库里下载了的字体（设置 → 字体）也能直接用名字引用；这台机器下载了哪些，mg_reference topic=runtime 的末尾会实时列出。
- **时长对齐**：动画总长 ≤ duration；最后 0.3–0.6 秒保持完整画面（给时间线转场）；不要让画面在后半段完全静止（加微动）。
- **透明场景**（transparent: true）：别给 html / body 背景，只画要叠加的东西（标题条、标注、贴片），渲染成带透明通道的视频放在上层轨。
- **视频元素**：<video src="…" data-start="1.5" data-rate="1"> 会按虚拟时间对齐（视频自带的声音不会进成片：场景的声音用 MG.sfx / MG.music 设计，旁白在时间线上配）。
- **声音**：页面里的 AudioContext / <audio> 不会被录进去（渲染不是实时的）——要声音就用 MG.sfx / MG.music。
- **别在动画进行中读布局**（getBoundingClientRect 放到开头算好）；同一个属性不要两个补间同时抢（拆到父子元素上）。
- **不要占位感的装饰**：内容没讲到进度就别画进度条；不要一排小圆点 / 短横当「第几页」指示；标题、眉题旁边不要单独一道短横或竖条；字后面不要闪烁的光标（只有演示「打字」本身时才要）；不要灰色假文字条、空白骨架卡。这些看着像没做完的界面（用户反馈过）。
- 报错会原样回给你（带出错时间点），按报错改；preview_mg_scene 看到的图和成片逐帧一致。`

const LIBS = `# 场景里能用的库（全部本地，版本固定）

- GSAP 3：<script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>
  插件同目录：SplitText、MorphSVGPlugin、DrawSVGPlugin、MotionPathPlugin、CustomEase、CustomBounce、CustomWiggle、ScrambleTextPlugin、TextPlugin、Physics2DPlugin、EasePack、Flip
  例：<script src="kb-mg://lib/gsap/dist/SplitText.min.js"></script> 然后 gsap.registerPlugin(SplitText)
- three.js（ES 模块，import map 已配好）：
  <script type="module">
    import * as THREE from 'three'
    import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
    import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
    import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
  </script>
  new THREE.WebGLRenderer({ canvas, antialias: true }) + renderer.setPixelRatio(1) + renderer.setSize(W, H, false)，在 MG.onFrame 里 render。
  背景色写 scene.background = new THREE.Color('#04050b')——只用 setClearColor 的话，经过 EffectComposer 后暗场会被提亮成灰蓝。
  辉光 UnrealBloomPass(new THREE.Vector2(W, H), 强度 0.6–1.0, 半径 0.4–0.6, 门槛 0.15–0.3)，最后接 OutputPass；门槛太低整片发灰，加色粒子太密中心会过曝。
  粒子要圆点：PointsMaterial 的 map 用 Canvas 画的径向渐变贴图（CanvasTexture），blending: AdditiveBlending, depthWrite: false。
  DOM 标注跟着 3D 点走：每帧 v.copy(点).applyMatrix4(物体.matrixWorld).project(camera)，屏幕 x = (v.x+1)/2*W，y = (1-v.y)/2*H。
  透明场景（叠加层）才用 alpha: true + setClearColor(0, 0)。
  addons 还有：controls、loaders（GLTFLoader / FontLoader）、geometries（TextGeometry、RoundedBoxGeometry）、lines（Line2 粗线）、math、curves、utils。
- anime.js v4：<script src="kb-mg://lib/anime/dist/bundles/anime.umd.min.js"></script>
  const tl = anime.createTimeline({ autoplay: false }); tl.add('.a', { opacity: [0, 1], duration: 500 }); MG.add(tl)
- D3 v7：<script src="kb-mg://lib/d3/dist/d3.min.js"></script>（比例尺、d3.line/area/arc/pie、地理投影 d3.geoMercator、力导向、层级布局）
- ECharts 6：<script src="kb-mg://lib/echarts/dist/echarts.min.js"></script>
  echarts.init(el, null, { renderer: 'canvas', width, height, devicePixelRatio: 1 })（尺寸写死）；ECharts 自带的入场动画照常写（animationDuration / animationDelay / animationEasing），由虚拟时钟驱动。
  setOption 的时机用 GSAP：tl.call(() => chart.setOption(option), null, 1.2)；讲解时 tl.call(() => chart.dispatchAction({ type: 'showTip' | 'highlight', seriesIndex, dataIndex }), null, 3.6)。
  暗场配色要自己写全：axisLabel / splitLine / legend.textStyle / tooltip 的颜色和字号（1080p 下字号 ≥ 22）。
- 地图：**用 MGKit.geo**（topic=geo）——它负责中文国名、投影、中国标准画法（合规）、省市数据包、历史疆域、镜头。
  底层库：topojson-client（kb-mg://lib/topojson/dist/topojson-client.min.js）、world-atlas（kb-mg://lib/world-atlas/countries-50m.json / countries-110m.json / land-110m.json，
  国家 id 是 ISO 3166 数字码）、topojson-server（合并省份）、d3-geo-projection（Robinson / Winkel Tripel 等投影）、polygon-clipping（多边形交并差，geo kit 自动加载）。
  **别直接拿 world-atlas 的国家边界画中国**：里面台湾单列、藏南画给印度，不是中国标准画法——走 MGKit.geo.world()（装了 china 数据包自动换标准画法）。
  投影加 .clipExtent([[-300, -300], [W + 300, H + 300]])：画面外的几何裁掉，路径小、每帧重绘快。
  搭建地图、时间线的代码整个放进 MG.delay(async () => { …fetch… 建图… MG.add(tl) }) 里：数据到了才开始出帧。
- 数学公式：MathJax 3（SVG 输出，能逐笔「写」、能变形，配 MGKit.math）<script src="kb-mg://lib/mathjax/es5/tex-svg-full.js"></script>（放在 math.js 后面）；
  KaTeX（静态排版快、HTML 输出）<link rel="stylesheet" href="kb-mg://lib/katex/dist/katex.min.css"><script src="kb-mg://lib/katex/dist/katex.min.js"></script>，化学式 contrib/mhchem.min.js（\\ce{H2O}）
- 汉字笔顺：hanzi-writer（kb-mg://lib/hanzi/dist/hanzi-writer.min.js）+ 笔画数据 kb-mg://lib/hanzi-data/<字>.json（9000+ 字）；一般直接用 MGKit.draw.hanzi
- 手绘圈注：rough-notation（kb-mg://lib/rough-notation/lib/rough-notation.iife.js，全局 RoughNotation.annotate）；一般直接用 MGKit.draw.mark（位置按时间线算，更稳）
- 手绘风图表：chart.xkcd（kb-mg://lib/xkcd/dist/chart.xkcd.min.js，全局 chartXkcd.Line / Bar / Pie / XY / Radar / StackedBar；本身没入场动画，用 MGKit.draw.drawIn 把线条画出来）
- 图标：Tabler Icons 5000+ 线条图标 kb-mg://lib/icons/icons/outline/<名>.svg（实心 icons/filled/<名>.svg）；名字用 mg_reference topic=icons query=英文关键词 查；
  MGKit.draw.icon(名字, { size, color, stroke, parent }) 直接插进 SVG，能逐笔画出
- 流程图布局：dagre（kb-mg://lib/dagre/dist/dagre.min.js，全局 dagre）；一般直接用 MGKit.diagram.flow
- 代码高亮：highlight.js（kb-mg://lib/hljs/highlight.min.js，主题 kb-mg://lib/hljs/styles/<主题>.min.css）；一般直接用 MGKit.ui.code
- 地球贴图：kb-mg://lib/mg/assets/earth/earth-day.jpg（NASA Blue Marble 卫星图，4096×2048）/ earth-night.jpg（NASA 夜景灯光）；公有领域，建议角落注明「地球影像：NASA」
- Lottie：<script src="kb-mg://lib/lottie/build/player/lottie.min.js"></script>，lottie.loadAnimation({ container, renderer: 'svg', loop: false, autoplay: false, animationData }) → MG.add(anim)
- Matter.js 2D 物理：<script src="kb-mg://lib/matter/build/matter.min.js"></script>（在 MG.onFrame 里 Engine.update(engine, dt * 1000)）
- Rough.js 手绘风：<script src="kb-mg://lib/rough/bundled/rough.js"></script>（rough.svg(svg) / rough.canvas(canvas)，简笔画、草图、手绘框和箭头；seed 固定才稳定）

不需要库也能做很多：CSS（渐变、滤镜、mask、clip-path、backdrop-filter 毛玻璃、mix-blend-mode）、SVG（路径描边、滤镜 feTurbulence 纸纹）、Canvas 2D。`

const DESIGN = `# MG 视觉与节奏规范（从样片提炼，渲染后逐条自查）

## 先定视觉系统，再写场景
一条片子所有场景共用一套：
- 调色板：1 个背景色（暗场 #0b0d12 一类带点冷暖的深色，或米白纸 #f1ede4）+ 1–2 个主色 + 1 个强调色 + 中性灰。别用纯 #000 平涂背景——加径向光斑、颗粒、细网格、超大淡字。
- 字体搭配：标题一种有性格的（粗黑体 900 / 衬线 / 楷体 / Impact），正文一种干净的；一个场景最多两种。
- 质感：纸纹 / 颗粒（feTurbulence，opacity .06–.12）、暗场辉光（text-shadow / bloom）、半调网点、水彩晕染——选一种贯穿全片。
- 版式框架（可选）：四角 HUD 小字（片名 / 页码 01/08 / 时间码 / bpm）、细分隔线、章节编号。

## 场景与节奏
- 一个场景只讲一件事，3–8 秒；开场 0.5 秒内必须有东西动起来（hook）；每 2–3 秒一次变化（换一个元素 / 镜头推进 / 数字变化）。
- 场景结构：建立 0–30%（元素依次入场）→ 停留 30–75%（一个持续微动：呼吸 / 漂浮 / 光扫 / 数字跳动）→ 收束 75–100%（出场或留给转场）。
- 讲解类跟着旁白走：一句话 ≈ 一个画面变化，画面比旁白早 0.1–0.2 秒出现。
- 同一条片子里：慢场景 ≥ 快场景的 3 倍时长，节奏才有起伏；高潮用最强的动作（巨字砸下、镜头急推、粒子爆开）。

## 动作
- 入场 .out（power3.out / expo.out / back.out(1.6) 给弹性元素），出场 .in 且比入场快 25%，画面内移动 .inOut。
- 时长：能量感 0.2–0.35s、专业感 0.4–0.6s、高级感 0.7–1.2s。stagger 总长 ≤ 0.5 秒，按重要性排序。
- 一个场景里至少用 3 种不同缓动；别全用 linear（只有旋转、滚动、跑马灯用 linear）。
- 动画原理：预备（先往反方向一点）、跟随（子元素晚到 0.05–0.1s）、挤压拉伸（落地 scaleY .85 scaleX 1.15）、弧线运动（MotionPath）。
- 镜头感：整个画面层做缓慢推近（scale 1 → 1.04）或平移；重点处急推（0.4s expo.inOut）。

## 构图与文字
- 至少三层：背景处理 / 主体内容 / 点缀（线条、光斑、小图形、编号）。标题宽度占画面 60–80%。
- 安全区：四边留 5%；竖屏上 10% 下 15% 会被平台 UI 盖住。
- 字号（1920×1080）：巨字 180–400px、大标题 96–160、标题 56–80、正文 32–44、标注 22–28；竖屏 1080×1920 放大 1.3 倍。
- 中文：标题 800–900 字重 + letter-spacing 0.02–0.06em；数字 font-variant-numeric: tabular-nums（计数不抖）。
- 暗场文字配发光或亮描边，亮场配投影；重点词换强调色或加底色块 / 下划线。
- 数据：先出坐标 / 容器，再生长数据，最后出数字标签；数值用计数器滚动；单位小一号。

## 风格速查（样片里的 10 种，挑一种当视觉系统）
1. 编辑部动态排版：红 #ff4a2e / 黑 / 米白 / 电光蓝，巨字、HUD 角标、Truchet 与点阵图案、3D 线框球、光标点击波纹
2. 科普暗场：深蓝黑底、粒子星云、发光细线与网格、token 胶囊、热力矩阵、底部字幕关键词高亮
3. 纸感简笔画：米白纸 + 黑色手绘线（Rough.js）、书法大字 + 红色印章、简笔人物 + 对话气泡、地平线
4. 童话卡通：水彩纸纹、方块角色（大眼睛表情）、舞台幕布、温度计 / 仪表贯穿全片、卡拉 OK 歌词字幕
5. 地图纪录片：暗金地形、金色发光路线逐段画出、地名标签、右侧信息卡、章节大字、里程计数器
6. 液态玻璃 UI：柔和渐变背景、毛玻璃卡片（backdrop-filter）、微交互、数字滚动、柱状图卡片
7. Risograph 印刷：粉蓝橙三色、半调网点、放射线背景、巨型动态字、日期戳与百分比徽章
8. BBC 纪录片：分层视差风景（远山 / 树 / 动物剪影）、渐变天空、双语字幕、飘浮 UI 卡片
9. 纸拼贴：米纸 #f2ecdf + 墨 #161513 + 荧光黄 #ffd200 / 红 #e5483f / 钴蓝 #2f5fe8，撕边剪纸、照片贴纸 + 胶带、硬投影、剪报标题、荧光笔、印章、手画圈 / 红线、镜头在调查板上推摇、12 fps 定格抖动（MGKit.collage，示例 collage-vox-explainer、collage-vox-investigation、collage-vox-layers）
10. 财经早报：深蓝 #0B1F3A + 金 #D4AF37，行情跑马灯、K 线、报价卡、万亿大数、涨跌红绿（MGKit.finance，示例 finance-market-brief；免责声明放片尾资料来源卡，场景里不挂）`

const RECIPES = `# 常用效果代码片段（GSAP 为主，直接改着用）

## 逐字入场的大标题（SplitText）
<script src="kb-mg://lib/gsap/dist/gsap.min.js"></script><script src="kb-mg://lib/gsap/dist/SplitText.min.js"></script>
gsap.registerPlugin(SplitText)
const split = SplitText.create('.title', { type: 'chars' })
tl.from(split.chars, { yPercent: 110, opacity: 0, rotate: 8, duration: 0.7, ease: 'expo.out', stagger: 0.035 }, 0.2)
（中文逐字也可以；给 .title 加 overflow:hidden 的外框就是「从底下冒出来」的遮罩效果）

## 计数器
const o = { v: 0 }
tl.to(o, { v: MG.params.value ?? 128000, duration: 1.6, ease: 'power2.out',
  onUpdate: () => (el.textContent = Math.round(o.v).toLocaleString('zh-CN')) }, 0.4)
单位用 <small>，数字 tabular-nums。万 / 亿：v >= 1e8 ? (v/1e8).toFixed(1)+'亿' : v >= 1e4 ? (v/1e4).toFixed(1)+'万' : v

## 柱状图生长（DOM）
bars.forEach((b, i) => tl.fromTo(b, { scaleY: 0 }, { scaleY: 1, transformOrigin: '50% 100%', duration: 0.8, ease: 'power3.out' }, 0.3 + i * 0.08))
数值标签：柱子到顶后 0.1 秒弹出（back.out(2)）。

## 折线描边 / 路径画出
const len = path.getTotalLength(); gsap.set(path, { strokeDasharray: len, strokeDashoffset: len, opacity: 0 })
tl.set(path, { opacity: 1 }, 1.0).to(path, { strokeDashoffset: 0, duration: 1.4, ease: 'power2.inOut' }, 1.0)
（先 opacity 0：圆线帽 stroke-linecap:round 在 offset = 全长时线尾会留一个圆点）
跟着线头走的发光点：const p = { v: 0 }; tl.to(p, { v: 1, duration: 1.4, ease: 'power2.inOut', onUpdate: () => { const q = path.getPointAtLength(len * p.v); dot.setAttribute('cx', q.x); dot.setAttribute('cy', q.y) } }, 1.0)
（缓动要和描边那条一模一样，点才贴着线头）。也可以用 MotionPathPlugin。
小元素的光晕用径向渐变填充（<radialGradient> 或 CSS radial-gradient），别用 feGaussianBlur——滤镜区域会把模糊裁成方块。

## 地图路线（MGKit.geo，合规写法）
MG.delay((async () => {
  const w = await MGKit.geo.world('50m')          // 装了 china 数据包：w.standard = true，中国是标准画法
  const proj = d3.geoMercator().center([85, 38]).scale(1600).translate([W / 2, H / 2])
  const geo = d3.geoPath(proj)
  const shapes = w.standard ? [...w.countries, w.southSea] : [w.land]   // 没有标准画法就只画海陆轮廓，不画国界
  svg.innerHTML = shapes.map((f) => \`<path d="\${geo(f)}" fill="#2a2418" stroke="#6b5a3a" stroke-width="0.6"/>\`).join('')
  const pts = [[108.9, 34.3], [103.8, 36.1], [94.7, 40.1], [89.2, 42.9]].map((p) => proj(p)) // 经纬度 → 像素
  route.setAttribute('d', d3.line().curve(d3.curveCatmullRom)(pts))
})())
然后路径画出 + 里程计数 + 地名标签依次弹出；镜头跟随：给整张地图套一层 g，tl.to(g, { x, y, scale }) 推过去。
更省事：MGKit.geo.map() 建图，map.route / arc / arrow / marker / label / zoomTo 都现成（topic=geo）。

## three.js 粒子星云 + 慢推镜头
const N = 6000, pos = new Float32Array(N * 3), rnd = MG.random(3)
for (let i = 0; i < N; i++) { const r = 2 + rnd() * 6, a = rnd() * Math.PI * 2, y = (rnd() - 0.5) * 1.2
  pos.set([Math.cos(a) * r, y * (8 - r) * 0.2, Math.sin(a) * r], i * 3) }
const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.03, color: 0x9fb4ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }))
MG.onFrame((t) => { pts.rotation.y = t * 0.12; camera.position.z = 14 - t * 0.8; renderer.render(scene, camera) })
要辉光：EffectComposer + UnrealBloomPass（strength 0.8–1.4，radius 0.4，threshold 0.1）。

## 派生动画（影子跟高度、标签跟物体）
MG.add(tl) 之后再 MG.add(() => { const y = gsap.getProperty('#hero', 'y'); shadow.style.transform = \`scale(\${1 + y / 900})\` })
——函数按登记顺序执行，登记在时间线后面，读到的就是这一帧的值（MG.onFrame 在时间线对齐之前跑，会慢一帧）。

## 手绘线（Rough.js）逐笔画出 + 线条抖动
const rc = rough.svg(svg); const g = rc.line(x1, y1, x2, y2, { stroke: '#1d1a17', strokeWidth: 4, roughness: 1.4, seed: 3 }); svg.appendChild(g)
每条 path：L = p.getTotalLength(); p.style.strokeDasharray = \`\${L} \${L + 12}\`; p.style.strokeDashoffset = L + 6 → tl.to(paths, { strokeDashoffset: 0 })
带填充的图形 = [填充路径…, 轮廓路径]：轮廓用描边画出，阴影线用 opacity 淡入。
抖动：线稿组加 filter（feTurbulence + feDisplacementMap scale 3–5），MG.onFrame((t, f) => noise.setAttribute('seed', 1 + Math.floor(f / 3) % 5))。

## 方块角色（SVG）：眨眼 + 弹跳 + 挤压拉伸
<svg viewBox="-60 -80 120 110"><g id="bot"><rect x="-44" y="-50" width="88" height="62" rx="6" fill="#e2703a" stroke="#1d1d1d" stroke-width="3"/>
<g id="eyes"><rect x="-22" y="-32" width="7" height="14" rx="3"/><rect x="15" y="-32" width="7" height="14" rx="3"/></g>
<g stroke="#1d1d1d" stroke-width="5" stroke-linecap="round"><line x1="-26" y1="12" x2="-26" y2="26"/><line x1="-9" y1="12" x2="-9" y2="26"/><line x1="9" y1="12" x2="9" y2="26"/><line x1="26" y1="12" x2="26" y2="26"/></g></g></svg>
跳：tl.to(bot, { y: -120, duration: 0.35, ease: 'power2.out' }).to(bot, { y: 0, duration: 0.3, ease: 'power2.in' })
     .to(bot, { scaleY: 0.82, scaleX: 1.16, transformOrigin: '50% 100%', duration: 0.08, yoyo: true, repeat: 1 })
眨眼：tl.to('#eyes', { scaleY: 0.1, transformOrigin: '50% 50%', duration: 0.06, yoyo: true, repeat: 1 }, 1.8)
表情切换：准备几组嘴 / 眼 <g>，用 autoAlpha 切。

## 卡拉 OK / 关键词高亮字幕
每个词一个 <span>，按时间 tl.to(span, { color: '#ffd23a', duration: 0.12 }, 词开始秒)；重点词再加 scale 1.12 + 发光。
字幕底条：半透明深色圆角条，距底 8%。

## 纸纹 / 颗粒质感（放在最上层，pointer 无关）
<svg style="position:absolute;inset:0;mix-blend-mode:multiply;opacity:.10" width="100%" height="100%">
  <filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="3" seed="7"/><feColorMatrix type="saturate" values="0"/></filter>
  <rect width="100%" height="100%" filter="url(#n)"/></svg>

## HUD 边框
四角 12px 的 L 形细线 + 小字（片名 / 01/08 / 00:00:03:12 / 120 BPM），letter-spacing .2em，opacity .6，贯穿所有场景。

## 场景内转场
- 遮罩擦除：clip-path: inset(0 100% 0 0) → inset(0 0 0 0)（0.6s power4.inOut）
- 圆形揭示：clip-path: circle(0% at 50% 50%) → circle(75% at 50% 50%)
- 色块推走：全屏色块 x -100% → 0 → 100%，中间换内容
- 场景之间也可以在时间线上 add_transition（list_packaging kind=transition 查）

## 跑马灯 / 环形字
跑马灯：一行文字复制两份，tl.fromTo(row, { xPercent: 0 }, { xPercent: -50, duration: 场景时长, ease: 'none' }, 0)
环形字：SVG <textPath href="#circle">，整组 rotate 360 linear。`

const KITS = `# MGKit 高层工具包（题材 → 用哪个）

| 题材 | 工具包 | 引入 | 示例（topic=example name=…） |
|---|---|---|---|
| 平面地图：国家 / 省份高亮、分级设色、路线、进军箭头、疆域变化、镜头推近、卫星底图 | MGKit.geo | d3 + topojson-client (+ topojson-server 合并疆域) + kit/geo.js | map-world-countries、map-china-provinces、map-history-territory、map-route |
| 三维地球：从太空飞到某地、飞线、国家高亮、夜景 / 数据风 / 点阵风 | MGKit.globe3d（ES 模块） | d3 + topojson-client + geo.js + gsap，<script type="module"> import | globe-flight |
| 三维产品展示（美妆 / 电商）：口红、香水瓶、面霜罐、粉饼盒、礼盒；影棚光 + PBR 材质，入场、开盖旋出膏体、转台、换色号、光扫、镜头推拉、3D 标注 | MGKit.product3d（ES 模块） | gsap + <script type="module"> import { createProduct } from 'kb-mg://lib/mg/kit/product3d.js' | product-lipstick-3d |
| 手绘 / 白板 / 简笔画：逐笔画出、手拿笔、手绘箭头 / 圈注 / 荧光笔、粉笔黑板、纸张、图标描边、写汉字（真实笔顺）、手写字 | MGKit.draw | gsap + rough.js + kit/draw.js | whiteboard-explainer、hanzi-writing、chart-xkcd、paper-sketch |
| 火柴人 / 卡通小人：线条火柴人，或描边卡通人（10 个现成角色：上班族、眼镜男、长发女生、短发女生、嘻哈、女学生、老爷爷、西装男、厨师、肌肉男；发型 / 帽子 / 眼镜 / 胡子 / 衣服 / 鞋自由搭配、换装、配色）；姿势、表情、走 / 跑 / 跳、说话气泡、拿东西 | MGKit.stickman | gsap + kit/stickman.js（配 draw 做背景） | stickman-story、stickman-cast |
| 数学：公式逐笔写 / 变形 / 高亮、坐标系与函数图像、切线 / 面积 / 黎曼和、数轴、几何作图、线性变换 | MGKit.math | gsap + kit/math.js + MathJax（math.js 在前） | math-derivation、math-function、math-pythagoras |
| 图解：流程图、思维导图 / 树 / 组织架构、历史时间轴、人物关系图 | MGKit.diagram | gsap + dagre（流程图）/ d3（树、关系图）+ kit/diagram.js | diagram-flow、diagram-mindmap、diagram-timeline、diagram-network |
| 界面演示：手机 / 浏览器 / 窗口、微信聊天记录、代码打字 + 高亮、鼠标点击、通知、搜索、弹幕、进度条、计数 | MGKit.ui | gsap (+ hljs) + kit/ui.js | ui-chat、ui-code |
| 纸拼贴 / 剪报 / 调查板 / Kurzgesagt 扁平：纸底纸纹、撕边剪纸、照片贴纸 + 胶带 + 图钉、模切贴纸、半调网点、剪报标题、勒索信字、荧光笔、删除线、印章、长投影；镜头推摇 / 推进照片穿越、纸条 / 撕开 / 涂满 / 撕边圆 / 翻页转场、手画圈 / 箭头 / 红线 / 涂黑、照片扇开 / 显影、12 fps 定格抖动 | MGKit.collage | gsap + kit/collage.js | collage-vox-explainer、collage-vox-investigation、collage-vox-layers |
| 财经 / 行情：行情跑马灯、K 线逐根生长 + 均线 + 成交量、分时走势描线、涨跌徽章、报价卡、「万亿」大数滚动（红涨绿跌可切；免责声明放片尾资料来源卡） | MGKit.finance | gsap + kit/finance.js | finance-market-brief |
| 任何题材都能加的底层算法（MGCore）：程序化动态背景 20 种（极光 / 噪声渐变 / 颗粒渐变 / 星空 / 焦外光斑 / 代码雨…）、粒子 26 种（火星 / 雪 / 礼花 / 烟花 / 星光 / 冲击波…）、弹簧 / 缓动 / 噪声抖动推 DOM、形状变形、路径文字、OKLab 配色 | MGKit.core | kit/core.js（无依赖，常配 gsap） | 配方在 topic=core |
| 图表：排行榜动态条形图、折线 / 环形、手绘风图表 | ECharts / chart.xkcd | 见 libs | chart-bar-race、chart-echarts、chart-xkcd |
| 现成的单镜头模板（HyperFrames 移植，51 个）：人名条 / 角标（透明叠加）、大数字计数、进度环、评分、标题卡、逐词 / 打字 / 乱码揭示、荧光笔、删除替换、新闻跑马灯、通知堆叠、终端模拟、Logo 定版、结尾 CTA、光圈 / 墨晕 / 网点 / 穿越转场、漏光 / 闪白叠加 | 不用引库：write_mg_scene({ template, params }) | — | hf-*（topic=examples 带 query 筛：「人名条」「计数」「转场」「叠加」） |

整片讲解优先 compose_mg_scene（分镜 JSON，主题 + 组件自动排版配音效，topic=studio）；单个镜头 / 叠加层用 hf-* 模板；要自己写 HTML 再用下面的工具包。
用法都一样：先 mg_reference topic=<工具包> 看 API，再 topic=example 取最接近的示例源码照着改。
几个工具包可以混用（火柴人 + 手绘背景、地图 + 界面卡片、公式 + 坐标系）；MGKit.core 是算法层，任何场景都能叠（程序化背景 / 粒子图层垫底，弹簧和噪声推 DOM）。
kit 自己会在 MG.onRender 里画每一帧（地球、火柴人、地图镜头），你只管往 tl 上排动作。`

const GENRES = `# 按题材的做法

## 历史 / 地理（地图、地球、路线、疆域、版图）
1. 先 mg_data action=list 看数据包。**画中国全图、带国界的世界 / 亚洲地图、高亮中国或印度 → 必须有 china 数据包**（中国标准画法）。
   没装就跟用户说一句「要画标准中国地图，需要下载中国行政区划数据（约 0.6 MB，DataV 来源、MIT 声明）」，同意了再 mg_data install。
   省下面到地级市用 china-city（约 3.9 MB）；古代世界疆域用 history（按年份，公元前写负数）。
2. 选画法：太空 → 地面、跨洲飞线 → globe3d；国家 / 省份 / 路线 / 疆域 → geo 平面地图（mercator 放大区域、naturalEarth / equalEarth 世界、china 中国全图）。
3. 常用组合：卫星暗金底图（map.raster + 滤镜）+ 路线逐段画出 + 地名弹出 + 里程计数 + 信息卡；疆域 = merge 几个现代省份 → reveal 从都城扩散；
   进军 = map.arrow().grow；朝代更替 = 上一个疆域退成淡轮廓 + 年份计数；国家对比 = 逐个 highlight + 右侧排行；镜头 = zoomTo / zoom。
4. 合规（国内发布必须遵守）：
   - 中国国界只能用 china 数据包的标准画法（world() 装了包会自动处理：含台湾、藏南、阿克赛钦，港澳台不单列）；没装包 = 只画海陆轮廓、不画国界，kit 会拦住中国 / 印度的原始边界。
   - 横版中国全图右下角放南海诸岛小图（map.southSeaInset），或者画面范围包含南海时直接画 southSea 十段线。
   - 台湾、香港、澳门是中国的省级行政区：标签写「台湾（省）」「中国香港」「中国澳门」，不能标成国家、不能用和中国不同的颜色当「另一个国家」。
   - 角落注明「地图为示意图」；数据写来源或「示例数据」。
   - 古代疆域是示意（按现代省界拼的只是大致范围，history 数据是英文、个别名称不准）；近现代（1912 年以后）涉及中国的边界不要用 history 数据包。
   - 要正式出版 / 商用，建议到自然资源部「标准地图服务」下载有审图号的标准地图，导入素材库当底图（MG.asset）。
5. 讲解节奏：一句旁白 ≈ 一个地图动作（一个地名、一段路线、一块疆域），画面比旁白早 0.1 秒。

## 手绘 / 简笔画 / 白板 / 火柴人
1. 视觉：纸张（D.paper，米白 + 颗粒 / 方格 / 点阵）、白板（D.board white）、黑板（D.board green / black + D.texture 粉笔）；线条 Rough.js（roughness 1–1.5），D.boil 轻微抖动。
2. 画的顺序就是讲的顺序：D.drawIn(…, { sequential: true, pen }) 一笔一笔画；同一支笔连着画几组用 penExit: false 串起来。
3. 人物用 MGKit.stickman（姿势 + 表情 + 说话气泡），道具 / 场景用 Rough.js 形状或 Tabler 图标（topic=icons 查名字）。
4. 重点：D.mark 手绘圈 / 下划线 / 荧光笔 / 箭头；标题 D.writeText 手写擦出，字体用 "Ma Shan Zheng", "KaiTi" 回退。
5. 写字：D.hanzi 真实笔顺（米字格 / 田字格、毛笔跟随），适合书法、识字、语文。

## 数学 / 物理 / 理科讲解（3Blue1Brown 风）
1. 暗场（#0f1115 一类）+ 细网格；主色蓝 #58c4dd、强调黄 #ffd23a、对比橙 #ff8a65。
2. 公式：第一步 f.write 逐笔写出；推导每一步 M.transform（先 hidden: true 排好所有步骤）；关键部分 \\class 标出来再 f.color / f.box / f.flash。
3. 图像：M.plane 坐标系 → M.drawIn 画出轴和曲线；参数变化用 M.track 推着走（切线、点沿曲线、面积扫出、黎曼和、plot.morph 函数变形）。
4. 几何：M.geometry（直角记号、角弧、等长记号、标注）+ M.pt 算交点 / 垂足 / 旋转；证明过程 = 图形变换 + 右侧公式同步。
5. 文字少、动作慢：每一步停 1–2 秒让观众看清。

## 演示 / 图解 / 知识卡片
- 流程 / 步骤 → diagram.flow（reveal + pulse 走一遍路径 + highlight）；知识结构 → diagram.tree（思维导图）；历史事件 → diagram.timeline；人物关系 → diagram.network。
- 软件 / App / 聊天截图类 → MGKit.ui（phone + chat、browser、code、cursor 点击、notify）；排行榜 → ECharts bar race（chart-bar-race）。
- 数据要真：用户没给数据就写「示例数据」，别编造看起来像真的数字。

## Vox 动态纪实（collage-vox-motion）
默认横屏 Vox 解说，读 explainer-styles 的动态纪实流程。例 {"shots":[{"at":0,"kind":"topology","head":"曲面怎么拼？","tag":"渲染原理","words":["四边形","三角形"],"source":"原理示意"},{"at":4,"kind":"topology","compare":true,"head":"两种图元","tag":"渲染原理","words":["曲边四边形","三角形"],"source":"原理示意"}]}。每镜 at 为本场景的起点秒，beats 为相对该镜的旁白起点数组。kind 也可用 atlas（地图）、device（硬件局部）、pixels（像素分解，stage 0–4）、research（论文）、bars（双组对照，rows / max / unit / reveal）、hundred（比例，value 取 0–100）、rail（日期轴）等，具体字段看模板。先匹配题材再选图解，避免照搬示例中的物件和数据。motion 调入场速度，camera 调推移幅度，entry 与 stagger 控制入场秒数和逐字间隔，transition 控制镜间遮罩秒数，traceWidth 调线宽，grain 调纸纹，captionScale 调字号，showSource 控制出处。
## Vox 人物与公司传记（collage-vox-story）
16:9 档案讲解先读 explainer-styles。params.shots 各镜按 at 秒定位，asset 键通过 assets 传入，别硬写本机路径。数值对照示例 {"shots":[{"at":0,"kind":"bars","head":"测试错误率","rows":[["甲组",27],["乙组",16]],"max":30,"unit":"%","reveal":2.3,"source":"示例数据"}]}。照片用 split / print / full，资料页用 document，百格图 value 在 0 到 100 之间。讲述者独立配音，默认无角色。
## 纸拼贴 / 剪报讲解（MGKit.collage）
（病毒式图文片是另一套（横屏竖屏都行），别手写，用 make_reel_scene。）
1. 主题一句定：C.use('vox-paper')（米纸 + 墨 + 荧光黄 / 红 / 钴蓝）；报纸味 newsprint、瑞士网格 swiss、朋克小报 punk-zine、国风 chinese-ink、Kurzgesagt 扁平星空 flat-space。
   舞台 C.stage() 自带纸纹颗粒和暗角，内容放 S.layer。
2. 一拍（3–5 秒）= 一个剪报标题 + 一两张照片 / 贴纸 + 一个强调动作（荧光笔 / 删除线 / 印章 / 圈注），**一个场景只划一个词**。
3. 动作用 kit 自带的：C.slam 拍入（落定后保留一点歪斜）、C.drop 掉下、C.slide 滑入、C.peel 撕走；力度 calm / punchy / max 三档（主题带默认档）。
   更多入场：C.stick 拍上墙、C.deal 发牌、C.flutter 飘落、C.unfold 展开、C.cutIn 剪出、C.typeOn 打字、C.swing 吊牌摆进来。
   换拍：C.pageSweep / C.strips 纸条 / C.tearOpen 撕开 / C.scribble 马克笔涂满 / C.irisReveal 撕边圆 / C.slideOver 新纸盖上 / C.pageFlip 翻页，或镜头 cam.through 推进照片里；
   一片里换着用，别每拍都同一种。
4. 镜头要动：C.camera(S) —— 开场缓推、讲到哪张推过去（focus）、重音怼一下（punch）、印章落地震一下（shake）。Vox 的调查板就是镜头在一面墙上推来推去。
5. 重点用手画的：C.circle 圈、C.arrow 箭头、C.string 红线、C.redact 涂黑、C.underline 划线、C.scrawl 手写批注（和荧光笔一样克制，一拍一两处）。
   照片一摞 C.fan 扇开、C.develop 显影，数字 C.counter 滚动；几张东西 C.layout('pinboard', n) 摆成调查板。完整写法看示例 collage-vox-investigation。
6. 停留期别死：C.boil(所有纸片) 12 fps 定格抖动；背景网点入场用 ease: C.stepped(时长) 一拍一拍出来。**主体动画保持平滑**，只有背景 / 手绘元素定格。
7. 人物真照片只做白边照片贴纸（C.photo），**不要给真人脸加半调 / 双色调**；照片从 write_mg_scene 的 assets 传进来（MG.asset）；没图先联网找真实照片入库（search_web_media kind=image → fetch_web_media present=none），找不到或被水印挡住才 generate_asset。
8. 配色克制：纸 + 墨 + 一个强调色为主，红 / 蓝只点缀；标题 ≥ 88px（1080p），纸条上的正文 ≥ 44px。
9. 第三版（22 条 Vox / EarnEdits 参考片）：抠像图先用 **cutout_asset** 抠好入库（AI 抠像 / SAM 点哪抠哪；破框、字插在人后传 trim:false，和原图一样大），再做
   C.layered 字插在人后（原图 → 大字 → 抠像）、C.popOut 头伸出圆框、C.contour 沿轮廓的同心环（play 往外流）、C.keepColor 黑白照片只留一种颜色；
   切点上 C.flash：negative 负片闪（放在离开那一拍的最后两帧）/ tv 老电视换台 / white 白闪；C.gobo 窗格光影慢慢走（strength 0.12–0.3）；
   字 C.scramble 乱序拼出、C.writeOn 签名写出来；物件 C.postage 齿孔邮票、C.wave 旗子飘、C.tilt 卡片 3D 后仰转正。完整写法看示例 collage-vox-layers。

## 财经 / 行情（MGKit.finance）
1. F.use({ convention: 'cn' })：红涨绿跌（A 股 / 港股）；讲美股 / 币圈用 'intl'（绿涨红跌）。**全片统一一种**，别一个场景红涨、下一个绿涨。
2. F.stage() 深蓝网格底；顶部 F.ticker 行情条（竖屏放在顶部 12% 安全线下面），F.quote 报价卡，F.candles(…).reveal 逐根长出、k.mark 标关键那根，
   F.line(…).draw 分时走势（base 给昨收画虚线），F.count(…, { zh: true }) 大数滚成「1.28万亿」，F.badge 涨跌幅。
3. **免责声明不挂在场景里**：「不构成投资建议」统一放片尾资料来源卡（add_source_credits 会按题材带上），F.disclaimer 只在用户明确要角标时用；
   用户没给真实数据就在图表上标「示例数据」，别编真实个股代码和收益率。
4. 节奏：一个数一个动作（先出数、再出解释），数字停 ≥ 1.5 秒让人看清；涨跌幅保留两位小数、带 + 号。`

/** 每个工具包在文件头 API 之外，额外要知道的坑和做法 */
const KIT_NOTES: Record<string, string> = {
  geo: `## 要点
- 整个建图放进 MG.delay(async () => { const w = await G.world('50m'); … MG.add(tl) })：数据到了才出帧。
- **合规**：w.standard = true 才能画国界（[...w.countries, w.southSea]）；false 时只画 w.land。中国 / 台湾 / 港澳 / 印度的原始边界 kit 会直接报错拦下。
  中国全图：G.china() 的 provinces（34 个省级，含台湾、港澳）+ outline + southSea；横版全图右下角 map.southSeaInset(c.southSea, c.provinces, { x, y, w, h })，
  主图用 extent 给小图留位置；省名 f.properties.short（「四川」「内蒙古」）。
- 投影：世界 naturalEarth / equalEarth；区域（丝路、欧洲、某国）mercator；中国全图 'china'（等积圆锥）；地球仪 orthographic（SVG 平涂）。
- 镜头：zoomTo(tl, 要素, { padding })（默认只框本土，法国不会把南美洲框进来）、zoom(tl, 1.1)（慢推，卫星底图只做 CSS 缩放，不卡）、camera(tl, { rotate / scale / translate })。
  镜头动的时候所有路径、标签、箭头、跟随物自动重算；map.flush() 立刻重算（要读坐标前调）。
- 标签：G.labelPoint(f) 取最大陆块中心；挤在一起的调 map.declutter([标签…])；数值标签可以轮流放上 / 右 / 左。
- 卫星底图 map.raster 是按像素重投影的：mercator 平移缩放很快；orthographic 转动每帧都要重算（慢），地球转动改用 globe3d。
- 疆域：G.merge(['陕西', '甘肃', …].map(G.province)) 合成一块（内部边界消失）→ map.highlight → map.reveal(tl, node, { from: 都城 })；
  历史数据包：const h = await G.history(-221)，h.features 的 properties.zh 是常见政权中文名（没有的是 null，用英文 name 或自己写），G.polity('唐')。
- 分级设色：d3.scaleSequential(d3.interpolateRgbBasis([...])).domain([min, max])；暗场别经过绿色（和蓝黄混出来很脏）。
- 地级市：G.chinaCities()（china-city 包），G.city('成都')；逐级推进：世界 → zoomTo(中国) → zoomTo(省) → 画市界。`,
  globe3d: `## 要点
- 必须写在 <script type="module"> 里：import { createGlobe } from 'kb-mg://lib/mg/kit/globe3d.js'；可以顶层 await（模块跑完才出第一帧）。
  前面照常 <script src> 引入 d3、topojson-client、geo.js、gsap（地球要用它们查国家、画边界）。
- <canvas id="globe"> 放最底层；标题、卡片等 HTML 放后面并给 z-index（标签是 DOM，默认 z-index 10）。标题压在地球上要加暗角 / 渐变底。
- 镜头 distance 以地球半径计：5 = 太空远景，3 = 半球，2.2 = 国家级，1.6 = 很近（贴图会糊）。flyTo 远距离自动「先拉远再推近」。
- 飞线 arc 的 height 默认按距离；trail: 0.3 只显示一段流星尾；多条飞线错开 0.2 秒。
- 不停转：globe.spin；停留期至少有一样在动（自转、脉冲标记、飞线流星）。
- 贴图来自 NASA（公有领域）：角落注明「地球影像：NASA」。`,
  product3d: `## 要点
- 最省事：write_mg_scene({ template: "product-lipstick-3d", params: { brand, title, subtitle, features, shades, price, cta } })，只换文案和色号就是一条成片。
- 必须写在 <script type="module"> 里：import { createProduct } from 'kb-mg://lib/mg/kit/product3d.js'；const p = await createProduct(…)（可以顶层 await）。
- 全是程序建模，不用也不能导入模型文件；type 选最接近的：口红 lipstick / 香水 bottle / 面霜 jar / 粉饼 compact / 礼盒 box，颜色、材质、金属色用参数调。
- 一条 6–8 秒的产品片 = 入场（intro）→ 一个「打开」动作（open：拔盖旋出膏体 / 掀盖 / 翻开镜面）→ 转台展示 + 2–3 个卖点标注（callout）→ 换色号或光扫（shade / sweep）→ 收尾推近（hero）+ 价格 / 口号。
- 竖屏（1080×1920）：camera: { y: 比产品中心高 0.3–0.4 } 让产品落在中下部、上面留标题；标注放产品左边（口红开盖后盖子放在右后方）。横屏把 x 给负值让产品偏左、右边写字。
- 配色：背景 backdrop 用产品色的深色版（口红 → 暗酒红、香水 → 深紫 / 墨绿、面霜 → 暖灰），字用米金色；一个画面只一个强调色。
- 停留期别死：idle 默认会轻微漂浮摆动，再加 sparkle 闪光粒子或 orbit 慢环绕。
- 声音：入场 whoosh-soft、拔盖 whoosh-up、盖子放下 thud、换色号 bling、光扫 light-sweep、价格卡砸下 title-hit；或者不写，render_mg_scene 按动作自动配。
- 玻璃瓶（bottle）要不透明背景才好看（透明叠加层背景透不出来会发暗）；glow: true 给高光加辉光（不透明背景才有效）。`,
  draw: `## 要点
- 背景 D.paper / D.board 插在 body 最底层（z-index -1），不用自己写背景色。
- 逐笔画：元素建好就调 D.drawIn（它先把元素藏起来）；sequential + pen = 一笔接一笔、笔跟着走；不给 pen 时 stagger 让多组错开。
- Rough.js 形状：const R = D.rough('#svg', { stroke, strokeWidth, roughness })，R.rect / circle / polygon / arrow / brace…，fill + fillStyle（hachure 排线 / solid / zigzag / cross-hatch）；
  parent: 某个 <g> 把一组形状装在一起，D.drawIn(那个 g) 就按顺序画整组（先轮廓、后填充）。
- 图标：await D.icon('rocket', { size, color, stroke: 1.4–2, parent: svg, x, y })，名字用 topic=icons query=… 查（英文）。
- 圈注 D.mark 在动画开始那一刻按元素实际位置画，文字换行 / 移动过也对得上；type：underline / circle / box / highlight / strike / cross / check / bracket / arrow。
- 写汉字：const h = await D.hanzi(容器, '永', { size, grid: 'mi' | 'tian', outline: true })；h.write(tl, { at, speed, pen: D.pen({ type: 'brush' }) })；
  每一笔的进度在 h.chars[0].strokes[i].__mgDraw.p（0..1），可以做「第几笔」计数。
- 手写字 D.writeText：逐字从左往右擦出（配楷体 / 手写体）；D.bubble 对话 / 想法气泡；D.boil(元素) 线条抖动（手绘动画的「活」感）。
- 笔：D.pen({ type: 'marker' | 'pencil' | 'chalk' | 'brush' | 'hand' }) 或自己的图片 D.pen({ src: MG.asset('手'), width, tipX, tipY })。`,
  stickman: `## 要点
- 两种画法：线条火柴人 S.create(svg, { x, y: 地面, size: 身高, color, facing, face, pose, feet: true, rough: true })，size 280–360 适合 1080p 双人对话；
  描边卡通人 S.create(svg, { x, y, size: 380–460, role: 'office' | 'nerd' | 'lady' | 'bob' | 'hiphop' | 'student' | 'grandpa' | 'business' | 'chef' | 'muscle' })——
  人物有身份（职场、老师学生、老人、厨师、健身）时用卡通人，比火柴人好认；同一条片子里别两种混用。
- 卡通人的部件可以单独换：{ role: 'office', hair: 'side', glasses: 'round', colors: { top: '#4a7bd0' } }；不给 role 也能从 build / hair / hat / top / bottom / shoes 自己搭。
  默认白底黑线铅笔风（和白板 / 纸张背景最配）；彩色片子给 colors（skin 肤色、hair、top、bottom…），'dark' = 排线深灰。
- 卡通人头大（身高的 1/3），两人对话间距 ≥ 1.3 个身高；气泡自动放在头侧上方，size 30–40、maxWidth 360–440。
- 换装 bob.outfit(tl, { top: 'suit', tie: 'tie' }, { at })：上班前后、变身、换季这类桥段；体型 build 换不了。
- 走 bob.walk(tl, { to, at, duration })：速度按「每秒 1–1.5 个身高」定 duration 才自然；跑 bob.run 快一倍；走完自动回到原姿势。卡通人走路自动半侧身，步幅按腿长算。
- 说话 bob.say(tl, '台词', { at, duration, size, maxWidth })：气泡跟着头走、逐字打出、嘴一张一合；\\n 手动换行。两人对话时气泡别同时出现。
- 姿势 / 表情可以随时换：bob.pose(tl, 'think', { at, duration: 0.3–0.5 })、bob.face(tl, 'surprised', { at })；动作之间留 0.1–0.2 秒。
- 自定义姿势传关节对象：bob.pose(tl, { armR: 90, elbowR: 0, look: 1 })；也可以 tl.to(bob.j, { armR: 60 }) 直接补间关节。
- 拿东西：做一个 <g>（原点 = 手握的位置，按像素画）→ bob.hold(g, 'R')；牌子上的字不会随转身镜像。
- 别用 GSAP 直接动 bob.x（walk / moveTo 会接管位置）；整个人淡入淡出动 bob.root 的 opacity。`,
  math: `## 要点
- 引入顺序：kit/math.js 在 MathJax 前面（它先写好 MathJax 配置）；M.tex 是异步的，放进 MG.delay。
- M.tex(svg, tex, { size, x, y, align: 'center' })：放进 SVG 按坐标定位；M.tex('#某个 div', tex, { size }) 放进 HTML 容器（右栏公式、卡片里）。
- 推导：所有步骤先排好（后面几步 hidden: true，同一个位置），第一步 write，之后 M.transform 一步步变；每步之间停 1–1.5 秒。
- 标部分：\\class{名字}{…} → f.part('名字') / f.color(tl, '名字', '#ffd23a') / f.box / f.underline / f.flash；上色直接写 \\textcolor{#ffd23a}{…}。
- 坐标系 M.plane('#svg', { x: [a, b], y: [c, d], box: [x, y, w, h], equal: true })：equal 让横纵单位一样长（几何、圆不变形）。
  plot(f) 画函数，M.drawIn 画出来；tangent / point / dropLines 都有 set()，配 M.track(tl, 起, 止, { at, duration }, (v) => …) 推动。
  area(f, a, b).reveal(tl) 面积扫出；riemann(f, a, b, n).grow(tl) 矩形逐个长出；plot.morph(tl, g) 函数变形；linearGrid().apply(tl, [[a, b], [c, d]]) 线性变换。
- 函数写成 JS：(x) => Math.sin(x)；有断点（1/x、tan）会自动断开不连线。
- 几何用像素坐标：const Gm = M.geometry(svg, { color, width })，M.pt.foot / intersect / rotate / mid 算点；M.drawIn 画出图形。`,
  diagram: `## 要点
- 位置用 box: [x, y, w, h]：整张图自动缩放装进这块（最多放大 1.5 倍）；字号 fontSize 按 1080p 给 28–36。
- flow：节点 { id, label, shape, color }，连线 { from, to, label, dashed }；direction 'TB' 竖 / 'LR' 横；label 太长自动折行。
  reveal 按连接顺序出现；pulse(tl, a, b) 光点沿连线跑；highlight(tl, [路径上的 id…]) 点亮一条路径其余变暗。
- tree：{ label, children: [...] }，layout 'mind' 左右分 / 'right' 向右 / 'down' 往下（组织架构、家谱）；一级分支自动配色。
- timeline：[{ year, label, note, color }]，公元前写负数（自动显示「公元前 221 年」）；spacing 'time' 按真实间隔、'even' 等距（年代跨度悬殊时用）；
  playhead(tl, { from, to }) 年份指针 + 大号年份；focus(tl, 序号) 突出一个事件。
- network：nodes [{ id, label, group, note, size, image: MG.asset(…) }]，links [{ source, target, label, dashed }]；布局是确定的（同样数据同样图）。
- theme：'dark' | 'light' | 'paper'（配纸张背景）；colors 可以覆盖主题色。`,
  ui: `## 要点
- 外框 U.phone / U.browser / U.window 返回 { el, screen / content }：自己的内容放进 screen / content；外框本身可以用 GSAP 动（漂浮、推近）。
- 聊天 U.chat(phone.screen, { theme: 'wechat' | 'imessage' | 'dark', title })：chat.msg(tl, { from: 'me' | 'them', name, avatar: '妈', text, at, typing: 0.8 })；
  消息多了自动往上滚；头像可以是一个字或 MG.asset 图片；时间分隔 chat.time(tl, '昨天 21:30', { at })。聊天内容别写真实人名 / 手机号。
- 代码 U.code(父元素, 源码, { x, y, width, language, title, fontSize })：c.type(tl, { at, cps }) 打字（带光标，返回打完的时间）→ c.highlight(tl, [行号], { at }) 讲解。
- 鼠标 U.cursor(父元素, { x, y })：cur.move(tl, x, y, { at, duration }) 走弧线，cur.click(tl, { at }) 按下 + 波纹，配 U.button().press 同一时刻。
- U.type(tl, 元素, '文字', { at, cps }) 打字机；U.count(tl, 元素, 0, 128000, { zh: true, decimals: 1 }) 数字滚动（「12.8万」）。
- U.danmaku(父元素, ['弹幕', …], { at, duration, top, rows })：自动分行不重叠；U.notify(父元素, { app, title, text }).show(tl, { at, duration })。`,
  collage: `## 要点
- 先 C.use(主题) 再建东西：之后的组件默认用这个主题的纸色 / 墨色 / 强调色 / 字体；const S = C.stage() 建纸底，内容放 S.layer（纸纹颗粒压在内容上面才像印在纸上）。
- 组件的 x / y 是**中心点**（px），返回 { el, … }：el 直接交给 GSAP 或 C.slam / C.drop / C.slide（它们会在元素原有的歪斜角上叠一点随机，不会把 rotate 覆盖掉）。
  paper / photo / sticker 建好后是可见的；要入场就在 tl 上排 slam / drop / slide（fromTo 会先把它藏起来）。
- 文字标记：paper / headline / sticker 的文案支持 **词**（强调色）、==词==（给 C.highlight 划的）、~~词~~（给 C.strike 划的）、\\n 换行；
  C.highlight(tl, 容器.querySelectorAll('.c-mark'), { at }) / C.strike(tl, 容器.querySelectorAll('.c-cross'), { at })。
- 剪报标题 C.headline 返回 lines（每行一张纸条）：C.slam(tl, h.lines, { at }) 逐行拍入；invert: [1] 让第 2 行变墨底反白。
- 纸上放自定义内容：C.paper(…, { html }) 或往返回的 face 里 append；钉图钉 C.pin(纸.el, { x, y })（坐标相对这张纸的左上角）。
- 换拍：const t = C.pageSweep(tl, { at, dir }) 返回纸盖满全屏的时刻，在 t 用 tl.set 把上一拍藏起来、下一拍显示出来（两拍各放一个容器）。
  第二版的转场传 from / to（上一拍 / 下一拍的容器）就自己换：C.strips 纸条扫过、C.tearOpen 撕开、C.scribble 马克笔涂满（这三种盖满全屏，返回盖满的时刻）；
  C.irisReveal 撕边圆展开、C.slideOver 新纸盖上、C.pageFlip 翻页（在画面里直接换，之前先 cam.reset 回全景）。
- 镜头：const cam = C.camera(S) 推的是 S.layer；动作**按时间顺序写**（下一记从上一记的落点接着走）。
  一拍里的节奏：开场 cam.push 缓推 → 讲到哪张照片 cam.focus 推过去 → 重音 cam.punch / 印章落地 cam.shake → cam.through(tl, 照片, { at, from, to }) 推进照片里换到下一拍。
  用了盖满全屏的转场时，在返回的时刻 cam.reset(tl, { at: t, dur: 0 }) 把镜头直接跳回全景（被盖住，看不到跳）。
- 手绘注释画在目标所在那一拍里（跟着那一拍一起隐藏）：C.circle 圈、C.arrow 箭头、C.underline 下划线、C.redact 涂黑、C.string 图钉之间拉红线、C.scrawl(…).write 手写批注。
  它们按目标的静止位置算（建好、还没动的位置）；目标要先摆好再画，别对正在飞的东西画圈。
- 第二版入场都会在建好时先把目标藏起来：C.stick 拍上墙、C.deal 发牌、C.flutter 飘落、C.unfold 展开、C.cutIn 剪出、C.typeOn 打字、C.swing 吊牌摆进来。
  物件：C.fan 一摞照片扇开、C.shuffle 洗牌、C.develop(tl, photo.pic) 显影、C.counter 数字滚动、C.wobble 抖一下。几张东西怎么摆用 C.layout('pinboard' | 'scatter' | 'grid' | …, n)。
- C.boil(元素们) 只调用一次（它自己按帧更新）；它改的是 CSS translate / rotate 属性，和 GSAP 的 x / y / rotation 叠加、互不覆盖。
- 第三版：C.layered / C.popOut 的 front 是**和原图一样大**的抠像（cutout_asset trim:false），两张图按同一个框放才对得上；C.contour 的 src 给抠像（裁不裁边都行）。
  C.contour / C.wave 的动画走 play(tl, { at, duration })（补间按时间算，往回拖也对）；C.keepColor 要读像素，返回 Promise（自己会 MG.delay 等它）。
  C.flash negative 反相的是 .c-stage（整个舞台）；tv / white / black 是一层盖在最上面的 div。C.writeOn 用 CSS 遮罩，C.tilt 用 GSAP 的 rotationX / rotationY。
- 半调 C.halftone 一次画进 canvas（逐帧不重算），放在纸片下面当背景；fade: 'radial' 从中间向四周变淡，'left' / 'right' 做方向渐变。
- 确定性：撕边锯齿、胶带角度、勒索信字的配色 / 字体 / 角度都来自 seed（不传按调用顺序分配）。同一份代码每次一样；想换样子给 seed。`,
  finance: `## 要点
- 涨跌色：F.use({ convention: 'cn' | 'intl' }) 全局设一次（cn 红涨绿跌是默认）；自己写的元素用 F.tone(涨跌值) 取颜色，别手写 #F23645。
- F.candles / F.line / F.quote 的 x / y 是**左上角**，w / h 是整块大小（含价格轴和日期）；F.badge 的 x / y 是中心。
- K 线数据 [{ o, h, l, c, v, label }]：reveal(tl, { at, duration }) 按根数平分 duration，返回长完（含均线）的时间，接着排 mark / 结论。
  k.xAt(序号) / k.yAt(价格) 换算成画面坐标，自己加箭头、价位线、标签。
- 走势 F.line(父, 数组, { base: 昨收 })：不给 color 就按「收在 base（或首值）上下」自动选涨跌色；draw 返回描完的时间，终点会脉冲 pulses 次（每次 0.9s，放不进场景结尾的次数自动省掉，不会把时间线拖长）。
- F.ticker 按时间匀速滚动（每帧由时间算位置），不用、也不要自己再给它排动画；label 是左边固定的色块字。
- F.count(tl, 元素, 起, 止, { zh: true }) → 「12.8万 / 3.2亿 / 1.28万亿」；涨跌额加 sign: true, color: true。
- 免责：默认**不在场景里挂**（片尾资料来源卡统一带免责声明）；用户明确要角标时才 F.disclaimer()，它从第 0 帧起常驻、不做动画，竖屏自动放在平台 UI 之外。
  没有真实数据时在图表上标「示例数据」。`,
  core: `## 要点
- 最省事：C.canvasLayer({ background, particles })：整屏 canvas（尺寸 = MG.config，devicePixelRatio 1），已登记 MG.onRender，每帧按 t 重画。
  背景和垫底粒子放同一张图层；要盖在文字上面的（礼花、星光、路径文字）另建一张给 z: 5–10。一个场景 1–2 张图层就够（每张都有合成成本）。
- 图层插在父元素原有内容的前面：定位了的内容（position: absolute / relative）盖在它上面；**没定位的静态文字会被图层盖住**，给它们的容器加 position: relative。
  父元素是有背景色的全屏容器（#stage）时，parent 传它，图层才在那层背景上面。这两种情况第一帧会自动查出来，写进「提醒」。
- 自己画 canvas：在 MG.onRender((t) => …) 里按 t 画整帧，**不要 requestAnimationFrame 自己循环、不要按帧累加状态**（这些函数都是 t 的纯函数，直接算）；
  canvas.width / height = MG.config.width / height，别乘 devicePixelRatio、别用 window.innerWidth。
- 每帧画的东西里随机只用 C.random(seed, i) / C.noise2D（按序号 / 坐标直接算），不要 Math.random / Date：onRender 只在出图的帧跑，预览跳帧和整段渲染调用次数不同，Math.random 的序列就对不上。
- 背景从第 0 帧就在，别淡入；低对比、别抢字（亮背景上压字加暗角或半透明底）。一个画面只要一种明显的环境运动：背景动得多，粒子就少（emitter.rate 调低）。
  透明叠加层（transparent: true）不要背景，只放粒子。
- 成本（1080p 每帧）：多数背景 < 2ms，matrixRain ≈ 5ms、aurora / grainient ≈ 7ms、noiseGradient ≈ 13ms（renderScale 调大更省）；粒子 0.1–3ms。
- 粒子坐标：emitter.x / y 是画面比例 0..1（不是像素），从某个 DOM 元素的位置喷就开头 getBoundingClientRect 算好再除以宽高；尺寸 / 速度是短边 S 的比例（size 0.01 ≈ 1080p 下 11px）。
  at = 从第几秒开始放：一次爆发类（confettiBurst、sparkles、shockwave…）对准画面上的重音，配音效用同一个时间变量。
- spring 的 t 是秒（不是帧）；多个元素错峰用 delay（或 C.timeline.distribute）；duration 把弹簧拉伸成正好几秒走完。
  interpolate 默认两端 clamp（Remotion 默认 extend，要外推写 extrapolateRight: 'extend'）；easing 数组 = 每段一个。缓动名和 GSAP 一致（power3.out = quart.out）。
- 同一个元素的同一个属性不要既被 GSAP 补间、又在 onFrame 里写：噪声漂浮写 CSS 的 translate / rotate 属性（和 transform 分开叠加），入场交给 GSAP 或 spring 写 transform。
- 路径文字 / 形状变形：路径开头建好（C.path.measurePath 一次、morphPath 的 A / B 按对象缓存），别每帧重新解析；环形字铺满一圈加 align: 'justify'，字太多一圈放不下会重叠。
- 参数写错不会停下来：write / preview 返回的「提醒」里会有「MGCore：…」（背景没有这个参数 / 粒子预设不存在 / 缓动写错…），照着改。`
}

/** mg_reference topic=kit 名 */
async function kitTopic(name: string, topic: string): Promise<Record<string, unknown>> {
  const res = await window.desktop.mgKitDoc(name)
  if (!res.ok) return { ok: false, message: res.message }
  let extra = ''
  if (name === 'geo') {
    try {
      const packs = await window.desktop.mgDataList()
      extra = `\n\n## 这台机器的地图数据包（实时）\n${packs
        .map((p) => `- ${p.id}（${p.name}）：${p.installed ? '已装' : p.installedFiles ? `装了 ${p.installedFiles}/${p.totalFiles} 份` : '没装'}${p.years?.length ? `，已有年份 ${p.years.join('、')}` : ''}`)
        .join('\n')}\n没装的要先征得用户同意再 mg_data install（mg_data action=list 看大小、来源、许可）。`
    } catch {
      extra = ''
    }
  }
  return { ok: true, topic, kit: name, content: `# MGKit.${name}\n\n${res.doc}\n\n${KIT_NOTES[name] ?? ''}${extra}` }
}

/** mg_reference topic=icons query=… */
async function iconTopic(query?: string): Promise<Record<string, unknown>> {
  if (!query) return { ok: false, message: 'topic=icons 要给 query（英文关键词，多个词用空格：如 "rocket"、"money growth"、"weather rain"）' }
  const res = await window.desktop.mgIconSearch(query, 40)
  if (!res.ok) return { ok: false, message: res.message }
  return {
    ok: true,
    topic: 'icons',
    查询: res.words.join(' '),
    共找到: res.total,
    图标: res.hits.map((h) => ({ name: h.name, 分类: h.category, 标签: h.tags.join(', '), 有实心版: h.filled || undefined })),
    用法: res.total
      ? "await MGKit.draw.icon('名字', { size: 120, color: '#e2583e', stroke: 1.6, parent: svg, x, y }) 插进 SVG，D.drawIn 逐笔画出；实心版传 filled: true。或直接 <img src=\"kb-mg://lib/icons/icons/outline/名字.svg\">"
      : '没找到：换个更常见的英文词（单数），或者拆成一个词一个词搜'
  }
}

/** 主进程读示例（resources/mg/examples）；query 按标题 / 说明 / 技法筛清单 */
async function examples(name?: string, query?: string): Promise<Record<string, unknown>> {
  const res = await window.desktop.mgSceneExample(name)
  if (!res.ok) return { ok: false, message: res.message }
  if ('html' in res) {
    // 风格模板（style-*）：HTML 只是个壳，画面代码是原片（kb-mg://lib/mg/styles/<名>/），照着改结构没有意义——给参数说明，不给源码
    if (res.name.startsWith('style-')) {
      return {
        ok: true,
        topic: 'example',
        name: res.name,
        标题: res.title,
        说明: res.summary,
        尺寸: `${res.width}×${res.height}`,
        时长秒: res.duration,
        参数: res.paramDocs ?? res.params,
        参数默认值: res.params,
        用法:
          `风格模板：每一帧都是原片，只能换参数里的文字（字数 / 项数按「参数」里的要求，不合适的会用原片的字并写进「提醒」）。` +
          `write_mg_scene({ template: "${res.name}", params: { 只填要换的键 } })；时长、尺寸别改。` +
          `画面代码不在模板里，改不了结构；要同风格但内容不同的场景：mg_reference({ topic: "styles", name: "${res.name.slice(6)}" }) 看风格要点照着写`
      }
    }
    return {
      ok: true,
      topic: 'example',
      name: res.name,
      标题: res.title,
      说明: res.summary,
      建议参数: { duration: res.duration, width: res.width, height: res.height, transparent: res.transparent || undefined, params: res.params },
      html: res.html,
      用法:
        '照这个结构改成自己的内容：保留运行时写法（paused 时间线 + MG.add / MG.onFrame），换文案、配色、元素、节奏。' +
        '示例按 1920×1080 写死了坐标的地方，换画幅要重新排版。不要原样交付示例。' +
        '示例里有 MG.sfx 的，音效点引用的是和动画同一个时间：改了节奏声音跟着改；MG.music 只在单独成片时留着（多场景拼片用 add_music_bed）。'
    }
  }
  const words = (query ?? '').toLowerCase().split(/[\s,，、]+/).filter(Boolean)
  const shape = (e: (typeof res.list)[number]): string => [e.transparent ? '透明' : '', e.height > e.width ? '竖屏' : ''].filter(Boolean).join('、')
  if (!words.length) {
    // 不带 query：80 个示例全展开有一万多字，只给分组的名字 + 标题；要说明和参数带 query 再查
    const groups: Record<string, string[]> = {}
    for (const e of res.list) {
      const tag = (e.tags ?? []).find((t) => t !== 'HyperFrames') ?? '其它'
      const s = shape(e)
      const arr = groups[tag] ?? (groups[tag] = [])
      arr.push(`${e.name}（${e.title}${s ? '，' + s : ''}）`)
    }
    return {
      ok: true,
      topic: 'examples',
      共: `${res.list.length} 个示例（hf-* 是从 HyperFrames 移植的成品模板：人名条、计数、标题卡、转场、叠加光效…；style-* 是 MG 风格片：10 秒原片 + 原片声音，只换文字，风格说明见 topic=styles）`,
      分组: groups,
      用法:
        '先带 query 筛出说明和能改的参数（如 query="人名条"、"计数"、"地图"、"转场"），再 write_mg_scene({ template: name, params: { 只填要换的键 } })；' +
        '讲解类整片优先 compose_mg_scene（分镜 JSON），模板适合单个镜头 / 叠加层'
    }
  }
  const hits = res.list.filter((e) => {
    const hay = `${e.name} ${e.title} ${e.summary} ${(e.tags ?? []).join(' ')}`.toLowerCase()
    return words.some((w) => hay.includes(w))
  })
  const MAX = 12
  const list = hits.slice(0, MAX)
  return {
    ok: true,
    topic: 'examples',
    筛选: `「${words.join(' ')}」命中 ${hits.length} / ${res.list.length} 个${hits.length > MAX ? `，只列前 ${MAX} 个（换更具体的词）` : ''}${hits.length ? '' : '，一个都没有：不带 query 看全部分组'}`,
    示例: list.map((e) => ({
      name: e.name,
      标题: e.title,
      说明: e.summary,
      技法: e.tags?.length ? e.tags.join(' / ') : undefined,
      时长秒: e.duration,
      尺寸: `${e.width}×${e.height}`,
      透明: e.transparent || undefined,
      // 有参数说明（风格模板）、命中的又不多：带上每个参数填什么 / 字数限制；命中多了只列键名（详情 topic=example name=…）
      能改的参数: e.paramDocs && list.length <= 4 ? e.paramDocs : e.params ? Object.keys(e.params).join('、') || undefined : undefined
    })),
    用法:
      '最稳：直接当模板用 write_mg_scene({ template: name, params: { 只填要换的键 } })，排版节奏声音都是调好的（竖屏工程挑竖屏的）；' +
      '要在它基础上改结构再 mg_reference({ topic: "example", name }) 取完整源码'
  }
}

/** 程序字体库的实时状态：下载了的可以直接写 font-family（渲染进程会注册成 @font-face） */
async function fontSection(): Promise<string> {
  try {
    const packs = await window.desktop.listFontPacks()
    const have = packs.filter((p) => p.installed)
    const missing = packs.filter((p) => !p.installed)
    return [
      '',
      '## 字体（这台机器的程序字体库，实时）',
      have.length ? `- 已下载，直接用：${have.map((p) => `"${p.family}"（${p.label}）`).join('、')}` : '- 程序字体库里还没有下载任何字体，只能用系统字体（上面的回退链）',
      missing.length ? `- 没下载（写了也会回退到下一个字体）：${missing.map((p) => `"${p.family}"`).join('、')}。用户想要可以在「设置 → 字体」里下载` : ''
    ]
      .filter(Boolean)
      .join('\n')
  } catch {
    return ''
  }
}

// ---------------------------------------------------------------------------
// 声音（MG.sfx / MG.music）：音效清单和风格清单从音效目录 / 风格表现取，不会写出不存在的 id
// ---------------------------------------------------------------------------

function soundTopic(): string {
  const known = new Map(SFX_ASSETS.map((item) => [item.id, item.name]))
  // 常用音效清单在 mgSfxGroups.ts（按名字找音效、动效文档也用它）；id 不在目录里的自动跳过
  const groups = MG_SFX_GROUPS.map((g) => {
    const items = g.ids.filter((id) => known.has(id)).map((id) => `${id}（${known.get(id)}）`)
    return items.length ? `- ${g.label}：${items.join('、')}${g.note ? `\n  ${g.note}` : ''}` : ''
  })
    .filter(Boolean)
    .join('\n')
  const styles = MG_MUSIC_STYLES.map(
    (s) => `- ${s.id} ${s.label}（${s.bpm} BPM，${s.key}，${s.chords}${s.drums ? '' : '，无鼓'}）：${s.mood}。也认：${s.aliases.filter((a) => a !== s.id).slice(0, 6).join('、')}`
  ).join('\n')
  return `# MG 场景的声音设计

声音和画面写在**同一份场景代码**里：动作的时间点用变量写一次，音效点引用同一个变量——改动画时声音跟着走。
render_mg_scene 渲染完自动合成（自研音效引擎现场合成、钢琴卷帘引擎编配乐），混好后放进视频片段；
时间线上这个片段自己带着声音，移动、裁剪、替换都不会错位（要单独调可以在时间线上「分离音频」）。

## 写法
const T = { title: 0.35, num: 1.6, end: 3.8 }
tl.from('.title', { y: 80, opacity: 0, duration: 0.5, ease: 'back.out(1.6)' }, T.title)
MG.sfx('whoosh', { at: T.title + 0.1, gain: -4 })    // 气流最响处在到位前一点
MG.sfx('title-hit', { at: T.title + 0.19 })          // back.out(1.6) 在补间 38% 处第一次到位：砸在这一下
values.forEach((v, i) => MG.sfx('click', { at: T.num + i * 0.08, gain: -12 }))  // 逐格计数用单下的 click，压低
MG.sfx('riser', { at: T.end, dur: 1.5 })              // 铺垫 1.5 秒，结论出现时正好冲到顶
tl.call(() => MG.sfx('ding'), null, T.end)           // 也能写在回调里（按触发帧记，最多晚 1 帧）
MG.music({ style: 'tech', gain: -2 })                 // 单个独立场景才在这里放配乐（见下面「配乐」）

**at 是重音点**：画面上要对上的那一刻。
- 一下就响的（pop、ding、click、impact、stamp）和一串的（打字、滚数字、滴答、叮叮两下、提示音）：从 at 开始响；
- 前面带铺垫的（whoosh 一类、riser / tension / 蓄力、reverse、title-hit 前面那口吸气）：程序自动提前起声，最响那一下落在 at——不用自己往前减。
渲染返回里每个音效点的「起」是实际开始响的时间。要强制：align: 'start'（就从 at 开始）/ align: 'peak'（最响处落在 at）。
到位的时刻：*.in 缓动（加速砸下）= 补间结束；back.out ≈ 补间的 37%（第一次到位，然后回弹）；elastic.out ≈ 8%；power3.out / expo.out 看着在 60–70% 就停稳了。

参数：gain（dB，0 = 音效库的标准响度）/ pan（-1 左 … 1 右，跟着画面左右走）/ pitch（半音：+ 更轻快，- 更厚重）/
dur（拉伸成几秒：铺垫多长）/ variation（0–1 随机变体；同一个音效连用时程序会自动加一点，听着不像复读机）/ seed / align。
id 写中文名或关键词也行（「砸下」「叮」「嗖」），会换成最接近的那个并在返回里说明——但最好写准确的 id。

## 对没对上：程序读真实的动作时间
程序在运行时从 GSAP 时间线和 CSS 动画里读出每个动作的真实时间（缓动曲线也算进去），不用你心算：
- write / preview 返回的 **动画.关键动作**：谁在几秒弹出 / 砸下 / 飞入 / 飞出 / 位移 / 旋转 / 数字滚动 / 打字 / 描线 / 展开，到位在几秒。
- **声音.对齐**：每个 MG.sfx 对上动作没有（差 ≤80ms 算对上）。「要挪」直接给出该改成的 at；「没有动作」= 前后 0.3 秒里没动作，对到动作上或删掉；
  「缺声音」= 显眼的动作没有声音，给了能直接抄的那行 MG.sfx。
- 对的是这类声音该对的那一刻：砸下类（title-hit、impact、stamp…）只对**到位**那一下，气流类（whoosh…）对动得最快 / 开始动，弹出类（pop…）对刚出现。

## 算不准就别写：让程序按动作配
- 一个音效点都没写的**全屏场景**，render_mg_scene 默认 audio:"auto"：按真实动作自动配——只配看得见的动作（淡入、变色、小幅缩放、循环装饰不配），
  最显眼的那下 0 dB、其余按显眼度降到 -12 dB，同一时刻只留一个、任意 1 秒最多 4 个，一串逐个出现的前几个逐个轻响。
- soundStyle：clean 干净（默认）/ tech 科技 / playful 俏皮 / cinematic 电影感；soundDensity：sparse 只配最显眼的 / normal / rich。
- 写了一部分、想让程序补齐剩下的：传 audio:"auto"（写了的照用，已经有声音的动作不重复配）。只要写了的：audio:"declared"。不要声音：audio:"none"。
- 透明叠加层默认不自动配（不抢人声）；要配就传 audio:"auto"，soundDensity 给 sparse。
- write 返回的「声音.渲染时会自动配」就是程序打算配的清单：满意就直接渲染，不满意照着改写成自己的 MG.sfx。

## 什么动作配什么声音
| 画面动作 | 音效 | at 写哪一刻 |
|---|---|---|
| 元素弹出 / 缩放入场 | pop、bubble、popup | 入场开始那一帧 |
| 横移 / 飞入 / 镜头推拉 / 场景切换 | whoosh、whoosh-soft、swipe、whip、zoom、flyby | 动作最快、快到位的那一刻；转场写切换那一帧 |
| 大字砸下 / 盖章 / 数字定格 | title-hit、impact、stamp、punch、thud | 接触那一帧（回弹缓动的第一次到位） |
| 高潮前的铺垫 | riser、tension、magic-charge（dur 卡长度） | 冲到顶 = 下一个重音那一刻 |
| 数字滚动 / 倒计时 / 进度条 | number-roll、click、countdown | number-roll 滚动开始放一次；逐格计数用 click（-12 dB 以下），别每帧一个 |
| 打字 / 代码 / 聊天气泡 | keyboard、type、message-in、send | 一句 / 一个气泡一个，不是一个字一个 |
| 高亮 / 光扫 / 闪光 | sparkle、bling、light-sweep | 光最亮的那一刻 |
| 结论 / 成就 / 正确 | ding、emphasis-ding、success、correct、ta-da、reveal | 结论出现那一刻 |
| 错误 / 警告 / 风险 | error、warning、glitch | 同上 |
| 故障风 / 数据弹出 | glitch、glitch-cut、data | 闪切那一帧 |
| 拍照 / 截图 | shutter | 闪白那一帧 |

## 音量与密度
- 主音效（砸下、揭晓）gain 0；次要（弹出、气流）-4 ~ -6；碎音（点击、滴答、打字）-10 ~ -14。
- 只给关键动作配：一个场景 2–6 个音效点就够；同一时刻最多叠 2 个（一主一辅）；平均每秒超过 3 个会糊。
- **有旁白的片子**：音效整体再压 -8 ~ -10 dB；场景里**不要** MG.music（要垫配乐用 add_music_bed 给整片铺一条）。
- 没旁白的片子（纯 MG、片头、宣传片）：音效 + 配乐都要。
- 透明叠加层（口播画面上的标题条、标注）：1–2 个轻音效（whoosh-soft / pop，-8 dB 左右）就够，别抢人声。

## 配乐
- **单个独立场景**（片头、10–30 秒的宣传短片、一条纯 MG 小片）：MG.music({ style })，和音效一起混进这个片段；音效响起时配乐自动让开几 dB。
- **多个场景拼成的片子**：场景里只放音效；整片的配乐用 add_music_bed（同一套风格编曲，铺到配乐轨，长度跟着整片走，
  曲子同时存进钢琴卷帘，用户能打开接着改）。每个场景各放一段配乐，会在每个接缝处断一次。
- 用钢琴卷帘里写好的曲子：MG.music({ song: '曲名' })（比场景短会循环接上）。
- 参数：bpm / key（"A minor"）/ chords（"Am F C G"，一个和弦一小节，用 | 分小节）/ drums（full / light / none，或自己写鼓谱 { kick: "x...x...", snare: "....x..." }）/
  gain（dB，0 = 标准：比音效低 3 dB）/ from / to（秒，只在一段里有配乐）/ ending（hit 主和弦重音收住 / ring 延长 / fade 淡出）/
  intensity（0–1，越大越满）/ instruments（{ chords: "电钢琴", bass: "合成贝斯", pad: "弦乐", arp: "方波" }）/ bank（'auto' = 用装好的 GM 全套音色库，更真实）。
- 卡拍子：MG.beat(n) / MG.bar(n) 按配乐速度给出第 n 拍 / 第 n 小节的秒数。把重要动作放在拍子上（每小节换一组数据：tl.to(…, MG.bar(i))），画面和音乐的重拍对上会特别舒服。

风格（style 写 id 或中文都行）：
${styles}

## 常用音效 id（全部 370+ 条用 list_sfx 查，按分类 / 关键词）
${groups}

## 渲染后核对
render_mg_scene 的返回里有「声音」：合成了哪些音效点（秒 = 重音点、起 = 实际开始响的时间 + 名字）、配乐（风格 / 速度 / 和弦 / 响度）、整体响度和峰值、没找到的音效。
write / preview 的返回里也有「声音」：顶层写的音效点、找不到的 id、太密的地方——渲染前先改干净。
响度（最大瞬时）在 -18 ~ -10 LUFS 正常；有旁白的片子 MG 片段的声音在 -26 ~ -18。`
}

// ---------------------------------------------------------------------------
// MG 风格指南（mgStyleGuide.ts，由 scripts/build-mg-styles.mjs 从 mg-styles-15 的提示词生成）
// ---------------------------------------------------------------------------

/** 不带 name：15 种风格的总览（一句话 + 有没有模板）；name = 风格 id / 模板名 / 中英文名的一部分：那一种的风格特征、技法、技术路线、原片分镜 */
function stylesTopic(name?: string, query?: string): Record<string, unknown> {
  const want = (name || query || '').trim()
  const q = want.toLowerCase().replace(/^style-/, '')
  if (!q) {
    return {
      ok: true,
      topic: 'styles',
      共: `${MG_STYLE_GUIDE.length} 种 MG 动态设计风格（改编自 mg-styles-15）。${MG_STYLE_GUIDE.filter((e) => e.template).length} 种有 10 秒的风格模板：每一帧都是原片，自带原片声音，只换文字`,
      风格: MG_STYLE_GUIDE.map((e) => ({
        id: e.id,
        名字: e.name,
        模板: e.template ? `${e.template}（${e.size}）` : '没有（原片画面是 Blender 渲染的）',
        一句话: e.signature.split('\n')[0].trim()
      })),
      用法:
        '要这种风格的整片：write_mg_scene({ template: "style-<id>", params: { 只填要换的文字 } })（每个模板能改什么、字数限制：mg_reference topic=example name=style-<id>）；' +
        '要同风格但内容不同的场景：mg_reference({ topic: "styles", name: "<id>" }) 看风格特征和关键技法，照着自己写'
    }
  }
  const hit =
    MG_STYLE_GUIDE.find((e) => e.id === q) ??
    MG_STYLE_GUIDE.find((e) => e.id.includes(q) || e.name.toLowerCase().includes(q)) ??
    MG_STYLE_GUIDE.find((e) => e.signature.toLowerCase().includes(q))
  if (!hit) return { ok: false, message: `没有风格「${want}」。有：${MG_STYLE_GUIDE.map((e) => `${e.id}（${e.name.split(' ')[0]}）`).join('、')}` }
  return {
    ok: true,
    topic: 'styles',
    id: hit.id,
    名字: hit.name,
    原片: hit.meta,
    模板: hit.template
      ? `${hit.template}（${hit.size}，10 秒）：write_mg_scene({ template: "${hit.template}", params }) 直接出片，能改的参数见 mg_reference topic=example name=${hit.template}`
      : '没有模板（原片画面是 Blender 渲染的序列帧），只能照着下面的要点自己写',
    风格特征与关键技法: hit.signature,
    建议技术路线: hit.route,
    原片的创意分镜: hit.seed,
    用法:
      '自己写这种风格：先把「风格特征与关键技法」逐条落到画面上（这是这种风格一眼被认出来的依据）；技术路线换成本程序的库' +
      '（GSAP / three.js / Canvas / SVG，kb-mg://lib/…，mg_reference topic=libs）；原片分镜是英文写的创意参考，内容换成自己的。' +
      '原片 10 秒一气呵成，口播里的一个场景通常 3–8 秒：挑最有代表性的一两个手法，别把整套都塞进去'
  }
}

/** mg_reference 的主题（agentChat 的工具参数枚举和这里保持一致） */
export const MG_REFERENCE_TOPICS = ['studio', 'runtime', 'libs', 'design', 'recipes', 'sound', 'kits', 'genres', 'geo', 'globe', 'product3d', 'draw', 'stickman', 'math', 'diagram', 'ui', 'collage', 'finance', 'core', 'icons', 'examples', 'example', 'cards', 'lyrics', 'styles'] as const

export async function mgReference(topic: string, name?: string, query?: string): Promise<Record<string, unknown>> {
  switch (topic) {
    case 'runtime':
      return { ok: true, topic, content: RUNTIME + (await fontSection()) }
    case 'libs':
      return { ok: true, topic, content: LIBS }
    case 'design':
    case 'palettes':
    case 'transitions':
      return designTopic(topic === 'design' ? name || query : topic)
    case 'recipes':
      return { ok: true, topic, content: RECIPES }
    case 'sound':
    case 'audio':
      return { ok: true, topic: 'sound', content: soundTopic() }
    case 'kits':
      return { ok: true, topic, content: KITS }
    case 'genres':
      return { ok: true, topic, content: GENRES }
    case 'geo':
    case 'draw':
    case 'stickman':
    case 'math':
    case 'diagram':
    case 'ui':
    case 'collage':
    case 'finance':
    case 'core':
      return kitTopic(topic, topic)
    case 'globe':
    case 'globe3d':
      return kitTopic('globe3d', 'globe')
    case 'product':
    case 'product3d':
      return kitTopic('product3d', 'product3d')
    case 'studio':
    case 'compose':
      return studioReference(name, query)
    case 'icons':
      return iconTopic(query || name)
    case 'examples':
      return examples(undefined, query)
    case 'cards':
    case 'card':
      return cardsTopic(name, query)
    case 'lyrics':
    case 'lyric':
      return lyricsReference(name, query)
    case 'example':
      if (!name) return { ok: false, message: 'topic=example 要给 name（先 topic=examples 看清单，可以带 query 筛选，如 query="地图"）' }
      return examples(name)
    case 'styles':
    case 'style':
      return stylesTopic(name, query)
    default:
      return { ok: false, message: `没有主题「${topic}」。可选：${MG_REFERENCE_TOPICS.join(' / ')}` }
  }
}

/** 9 套情绪配色，一行一套 */
function paletteLines(): string {
  return [
    '# 情绪配色（挑一套全片沿用：bg 背景 / fg 正文 / accent 焦点强调 / accent2 第二组数据 / muted 次要文字和线）',
    ...MG_PALETTES.map((p) => `- ${p.zh} ${p.name}：bg ${p.bg} / fg ${p.fg} / accent ${p.accent} / accent2 ${p.accent2} / muted ${p.muted} —— ${p.use}`)
  ].join('\n')
}

/**
 * topic=design：设计规范（HyperFrames 改编的规则 + 本软件样片提炼的风格速查）+ 转场 + 配色。
 * name / query 写 palettes 或 transitions 只取那一段（省上下文）。
 */
function designTopic(part?: string): Record<string, unknown> {
  const p = (part ?? '').toLowerCase()
  if (/palette|配色|颜色/.test(p)) return { ok: true, topic: 'design', part: 'palettes', content: paletteLines() }
  if (/transition|转场/.test(p)) return { ok: true, topic: 'design', part: 'transitions', content: MG_TRANSITION_GUIDE }
  const styles = DESIGN.slice(DESIGN.indexOf('## 风格速查'))
  const content = [
    '> 用 compose_mg_scene 时选一个 theme（paper-ink / night-gold / tech-dark / editorial / cartoon / nature-doc / finance / clean / kinetic / explainer-dark）就行：下面这些规则主题和组件里已经做好了。手写 write_mg_scene 才需要逐条照做。',
    '',
    MG_DESIGN_RULES,
    '',
    '## 跟着旁白走',
    '- 一个场景只讲一件事，3–8 秒；开场 0.5 秒内必须有东西动起来；每 2–3 秒一次变化（换元素 / 镜头推进 / 数字变化）。',
    '- 一句话 ≈ 一个画面变化，画面比旁白早 0.1–0.2 秒出现；高潮用全片最强的动作（巨字砸下、镜头急推、粒子爆开）。',
    '',
    styles,
    '',
    MG_TRANSITION_GUIDE,
    '',
    paletteLines(),
    '',
    MG_DESIGN_CREDITS
  ].join('\n')
  return { ok: true, topic: 'design', content, 只看一段: 'mg_reference({ topic: "design", name: "palettes" | "transitions" })' }
}

/** 给技能正文引用的精简版运行时要点（load_skill 时一起给，省一次 mg_reference） */
export const MG_RUNTIME_ESSENTIALS = RUNTIME
