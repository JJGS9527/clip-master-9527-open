/**
 * MG 场景（代码写的动画画面）的共享类型：主进程 main/mgScene.ts 与渲染进程的 AI 工具共用。
 *
 * 一个场景 = 一个文件夹（工程缓存「MG场景」/<id>/）：
 *   scene.json  元数据（尺寸 / 帧率 / 时长 / 透明 / 种子 / 参数 / 版本）
 *   index.html  场景代码（HTML + CSS + JS，可以是完整文档或片段）
 *   其它文件    场景自己的数据 / SVG / 图片（index.html 里用相对路径引用）
 *   renders/    渲染出的视频（每次渲染一个新版本号，时间线片段引用它）
 */

export type MgSceneMeta = {
  id: string
  name: string
  width: number
  height: number
  /** 内置模板缩小输出时保留排版坐标，旧工程与自由 HTML 使用实际画布。 */
  designSize?: { width: number; height: number }
  fps: number
  /** 秒 */
  duration: number
  /** true = 背景透明（叠加层），渲染成带透明通道的 WebM */
  transparent: boolean
  seed: number
  /** 场景代码里 MG.config.params 读到的值（文案、颜色、数据…） */
  params: Record<string, unknown>
  /** 一句话说明（给以后改它的人看） */
  notes?: string
  /** 每保存一次 +1 */
  version: number
  createdAt: string
  updatedAt: string
  lastRender?: MgSceneRenderRecord
}

export type MgSceneRenderRecord = {
  path: string
  /** 渲染时的场景版本 */
  version: number
  at: string
  frames: number
  ms: number
  codec: string
  /** 视频里带着场景设计的声音（音效点 + 配乐） */
  audio?: boolean
}

// ── 声音（场景代码里用 MG.sfx / MG.music 声明，渲染完由程序合成、混好、放进视频） ──

/** 场景里 MG.sfx 记下的一个音效点（时间是场景内的秒） */
export type MgSoundCue = {
  /** 音效 id（内置音效 / 我的音效 usfx- / 文件型 csfx-）；写中文名或关键词时渲染端找最接近的 */
  id: string
  at: number
  /** 增益 dB（0 = 音效库的标准响度，约 -16 LUFS） */
  gain?: number
  /** 声像 -1..1 */
  pan?: number
  /** 移调（半音，变速式：音高和长短一起变） */
  pitch?: number
  /** 随机变体 0..1（同一个音效连用几次时各不相同） */
  variation?: number
  seed?: number
  /** 拉伸成这么长（秒）：上升铺垫要铺多久 */
  dur?: number
  /**
   * at 对的是声音的哪一处。不写 = 自动：一下就响的 / 一串的从 at 开始，前面带铺垫的（气流、上升、标题砸入）最响处落在 at（提前起声）。
   * 'start' = 就从 at 开始响；'peak' = 最响处落在 at。
   */
  align?: 'start' | 'peak'
  /** true = 写了 at；false = 在回调里按当时的帧记的（最多晚一帧） */
  timed?: boolean
}

/** 场景里 MG.music 声明的配乐（按风格自动编曲，或用钢琴卷帘里的一首曲子） */
export type MgMusicSpec = {
  /** 风格 id（见 renderer/src/lib/mgMusic.ts 的 MG_MUSIC_STYLES，中文名也认） */
  style?: string
  bpm?: number
  /** 调，如 "A minor"、"C major"、"D 五声" */
  key?: string
  /** 和弦进行，如 "Am F C G"（一个和弦一小节；用 | 分小节） */
  chords?: string
  /** full / light / none，或者自己写步进鼓谱 { kick: "x...x...", snare: "....x..." } */
  drums?: string | Record<string, string>
  /** 增益 dB（0 = 配乐的标准响度，约 -19 LUFS，垫在音效下面） */
  gain?: number
  /** 从场景的第几秒开始 / 到第几秒结束（默认整段） */
  from?: number
  to?: number
  fadeIn?: number
  fadeOut?: number
  /** 收尾：hit = 最后一个和弦重音收住（默认）/ fade = 淡出 / ring = 最后一个和弦轻轻延长 */
  ending?: 'hit' | 'fade' | 'ring'
  /** 用钢琴卷帘里的一首曲子（曲子 id 或曲名），不自动编曲 */
  song?: string
  /** 音色库：builtin（默认，自研内置）/ auto（装了的 GM 全套里挑最好的）/ 音色库名字 */
  bank?: string
  /** 换乐器：{ chords: "电钢琴", bass: "合成贝斯", pad: "弦乐", arp: "方波" } */
  instruments?: Record<string, string>
  /** 力度 0..1（默认 0.7）：越大鼓越满、越响 */
  intensity?: number
  /** 摇摆 0..0.6 */
  swing?: number
  /**
   * 用风格模板自带的原片声音（resources/mg/styles/<名>/audio.m4a，配乐 + 音效已混好）铺底，不自动编曲。
   * 风格模板（style-*）的桥接脚本自动写；gain / from / to / fadeIn / fadeOut 照样生效
   */
  track?: string
}

export type MgSoundDecl = { cues: MgSoundCue[]; music: MgMusicSpec | null }

/**
 * 场景里的一个动画事件（运行时 __mg.events() 从 GSAP 补间 / CSS 动画读出来的）。
 * 用来检查音效有没有对上动作、以及 audio:'auto' 时按动作自动配音效。
 */
export type MgAnimEvent = {
  /**
   * pop 弹出（从小放大）/ slam 砸下（从大缩回、到位砸停）/ enter 飞入（位移 + 淡入）/ exit 出场 / move 位移 / spin 旋转 /
   * move3d 3D 物体或相机在动 / recolor 3D 材质换色（产品换色号）/ count 数字滚动 / type 打字 / draw 描线 / reveal 展开（裁切、宽高）/
   * fade-in 只是淡入 / scale 缩放 / style 只改颜色等
   */
  kind: 'pop' | 'slam' | 'enter' | 'exit' | 'move' | 'spin' | 'move3d' | 'recolor' | 'count' | 'type' | 'draw' | 'reveal' | 'fade-in' | 'scale' | 'style'
  /** 起止（场景秒；stagger 的话是第一个开始到最后一个结束） */
  t0: number
  t1: number
  /** 声音该对在哪一刻：弹出 = 刚出现、砸下 = 到位那一下、飞入 / 出场 / 位移 = 动得最快时、计数 / 打字 / 描线 = 开始 */
  at: number
  /** stagger 逐个错开时每一个的那一刻 */
  hits?: number[]
  step?: number
  /** 到位时砸停 / 冲过头回弹的那一下（可以加一声落定） */
  land?: number
  dur: number
  /** 同时动的元素个数 */
  n: number
  /** 元素：#id / .class / 标签 +「文字」 */
  target: string
  ease?: string
  repeat?: number
  /** 这个动作在画面里有多显眼 0–1（元素大小、位移幅度、动作类型） */
  weight: number
  src: 'gsap' | 'css'
}

/** 渲染完的视频 + 程序合成好的声音 → 带声音的视频（替换掉无声的那一份） */
export type MgAttachAudioRequest = {
  id: string
  /** renderMgScene 返回的视频路径 */
  video: string
  /** 48k 立体声 16 位 wav，长度和视频一致 */
  wav: Uint8Array
}

export type MgAttachAudioResult = { ok: true; path: string; meta: MgSceneMeta } | { ok: false; message: string }

export type MgSceneFile = {
  /** 相对场景目录的文件名，只许字母数字 _-. 和一级子目录 */
  name: string
  text?: string
  base64?: string
}

export type MgSceneSaveRequest = {
  /** 给了就覆盖这个场景（版本 +1），不给就新建 */
  id?: string
  name: string
  html: string
  width?: number
  height?: number
  /** 内置模板缩小输出时保留排版坐标，旧工程与自由 HTML 使用实际画布。 */
  designSize?: { width: number; height: number }
  fps?: number
  duration: number
  transparent?: boolean
  seed?: number
  params?: Record<string, unknown>
  notes?: string
  files?: MgSceneFile[]
}

export type MgSceneSaveResult = { ok: true; meta: MgSceneMeta; dir: string } | { ok: false; message: string }

/** 运行时收集到的一条错误（页面脚本报错、资源加载失败、console.error…） */
export type MgRuntimeError = {
  kind: string
  message: string
  where?: string
  stack?: string
  /** 出错时的虚拟时间（秒） */
  t?: number
}

/** 场景加载后的诊断（运行时 __mg.info()） */
export type MgSceneInfo = {
  width: number
  height: number
  fps: number
  duration: number
  viewport?: [number, number, number]
  libs: Record<string, boolean>
  /** GSAP 全局时间线上所有动画的结束时间（秒）——用来发现「动画比场景短 / 长」 */
  gsapEnd: number | null
  registeredEnd: number
  seekables: number
  onFrame: number
  /** MG.onRender 登记数（kit 的地球 / 火柴人也走这里） */
  onRender?: number
  /** 用到的 MGKit 工具包（geo / draw / stickman / math / diagram / ui / globe3d） */
  kits?: string[]
  rafPending: number
  timers: number
  animations: number
  videos: number
  images: number
  elements: number
  textSample: string
  /** 加载完时已经登记的声音（顶层的 MG.sfx / MG.music；回调里的要推进到那一帧才有） */
  sound?: { cues: number; music: boolean }
  /** 声明式分镜层 MGStudio 搭完写下的报告（window.__mgStudio）；没用 MGStudio 是 null / 没有 */
  studio?: MgStudioReport | null
  /** 场景自己写下的报告（window.__mgExtra）：歌词动效的逐行镜头 / 主题 / 字体清单（resources/mg/kit/lyric.js） */
  extra?: Record<string, unknown> | null
  errors: MgRuntimeError[]
  warnings: string[]
}

/** MGStudio.build 的报告（kit/studio.js 写在 window.__mgStudio；搭建失败时只有 error） */
export type MgStudioReport = {
  version?: number
  theme?: string
  duration?: number
  shots?: unknown[]
  sounds?: unknown
  /** 主题首选字体没装：{ role, family, using（实际用的） } */
  missingFonts?: Array<{ role?: string; family?: string; using?: string }>
  issues?: Array<{ level?: string; path?: string; msg?: string; fix?: string }>
  error?: string
}

/**
 * 抽帧的画面统计（渲染进程截图后缩到 64 像素宽算的）。
 * 透明场景的 JPEG 预览垫了中性灰 #6e6e6e：那里「空白」= 什么都没画。
 */
export type MgFrameStat = {
  t: number
  /** 占比最大的颜色 #rrggbb（透明 PNG 的全透明像素记作 transparent） */
  dominant: string
  /** 和主色接近的像素占比 0–1 */
  coverage: number
  /** 平均亮度 / 亮度标准差（0–255） */
  meanL: number
  stdL: number
  /** 有明暗边缘的像素占比 0–1（纯色 / 平滑渐变 ≈ 0：没有任何图形、文字） */
  edges?: number
  /** 和时间上前一张的平均差（每通道 0–255）；第一张是 null */
  diffPrev: number | null
  /** coverage ≥ 0.985，或整张几乎没有边缘（只剩纯色 / 渐变背景） */
  blank: boolean
  /** coverage ≥ 0.95 */
  nearBlank: boolean
  /** 亮度标准差 < 4：几乎没有明暗变化 */
  flat: boolean
}

/** 运行时 __mg.audit() 的一条发现（纯 DOM 检查：文字出框 / 太小 / 重叠 / 被裁、SVG 路径 NaN、SVG 空白、图片坏了） */
export type MgAuditFinding = {
  kind: string
  level: 'error' | 'warn' | 'info'
  /** 中文说明，含元素（tag#id.class「前 16 个字」）和改法 */
  msg: string
  /** 元素描述（跨帧去重用） */
  el?: string
  /** text-overlap：叠在一起的两块 */
  els?: string[]
  /** text-small：每一块和它的实际字号 */
  items?: Array<{ el: string; px?: number }>
  /** text-small：这个画面的最小字号 */
  minPx?: number
  /** text-offscreen：整块都在画面外（别的帧里它在画面里 = 镜头移走 / 出场，不算问题） */
  full?: boolean
}

export type MgFrameAudit = {
  t: number
  texts: number
  findings: MgAuditFinding[]
  /** 这一帧停稳了、没毛病的文字块 / SVG（同 el 的写法）：别的帧里它们的问题只是入场途中的一瞬间 */
  ok?: string[]
  ms?: number
}

/** Object discovery and edited frames always run in the existing sandboxed MG process. */
export type MgObjectRequest = {
  id: string
  version: number
  session: string
  action: 'inspect' | 'draw' | 'release'
  seconds?: number
  maxSide?: number
  state?: string
}
export type MgObjectNode = {
  key: string
  kind: string
  name: string
  text?: string
  color?: string
  children: string[]
}
export type MgObjectResult =
  | {ok:true; nodes?: MgObjectNode[]; images?: string[]; truncated?: boolean}
  | {ok:false; message:string}

export type MgFramesRequest = {
  id: string
  /** 秒；空数组 = 只加载检查报错 */
  times: number[]
  /**
   * 场景自己挑了抽帧点（window.__mgExtra.sampleTimes，比如 Vox2 图文片每镜「停稳」的那一刻）就按它截，
   * 没挑才用 times。实际截的时间点看 images[].t
   */
  autoTimes?: boolean
  /** 截图长边像素（默认 640） */
  maxSide?: number
  format?: 'jpeg' | 'png'
}

export type MgFrameImage = { t: number; frame: number; mime: string; data: string }

export type MgFramesResult =
  | {
    ok: true
    info: MgSceneInfo
    errors: MgRuntimeError[]
    warnings: string[]
    console: string[]
    images: MgFrameImage[]
    totalFrames: number
    ms: number
    /** 到最后一个抓帧时间点为止记下的声音声明（顶层写的全在；回调里的只到这个时间点） */
    sound?: MgSoundDecl
    /** 动画事件（加载时的全部补间 + 推进到最后一个抓帧点为止新出现的） */
    events?: MgAnimEvent[]
    /** 每张图的画面统计（和 images 同顺序；这张没算出来是 null） */
    stats?: Array<MgFrameStat | null>
    /** 每张图那一帧的 DOM 自检（和 images 同顺序） */
    audits?: MgFrameAudit[]
  }
  | { ok: false; message: string; cancelled?: boolean }

export type MgRenderRequest = {
  id: string
  /** 并行截图的路数（1–3，默认按时长自动） */
  workers?: number
}

export type MgRenderResult =
  | {
    ok: true
    path: string
    frames: number
    fps: number
    width: number
    height: number
    duration: number
    ms: number
    codec: string
    workers: number
    errors: MgRuntimeError[]
    warnings: string[]
    meta: MgSceneMeta
    /** 整段推进完记下的全部声音声明（视频本身还是无声的，要 mgSceneAttachAudio 合进去） */
    sound?: MgSoundDecl
    /** 整段的动画事件（audio:'auto' 按它自动配音效） */
    events?: MgAnimEvent[]
  }
  | { ok: false; message: string; cancelled?: boolean }

export type MgRenderProgress = { id: string; done: number; total: number; ms: number }

export type MgSceneSummary = Pick<MgSceneMeta, 'id' | 'name' | 'width' | 'height' | 'fps' | 'duration' | 'transparent' | 'version' | 'updatedAt' | 'notes' | 'lastRender'>

/** 内置示例场景（resources/mg/examples/index.json 的一条） */
export type MgExampleEntry = {
  name: string
  title: string
  summary: string
  duration: number
  width: number
  height: number
  transparent?: boolean
  /** 用到的库 / 技法关键词 */
  tags?: string[]
  /** 示例场景要的 params（照着传给 write_mg_scene） */
  params?: Record<string, unknown>
  /** 参数说明：键 → 填什么、字数 / 项数限制（风格模板 style-* 有；给模型看） */
  paramDocs?: Record<string, string>
  /** 卡片库条目（name 以 card- 开头，resources/mg/cards）才有 */
  card?: {
    file: string
    style: string
    tier: string
    purpose: string
    variant: string
    compositionId: string
    /** fixed = 卡片里原本写死的英文小字（构建时补成了槽位，可改中文也可保留） */
    slots: Array<{ name: string; type: string; max?: number; fixed?: boolean }>
    durationMax?: number
  }
}

/** 卡片库的风格说明（mgSceneExample('__cards') 一起返回） */
export type MgCardStyleInfo = { short: string; zh: string; look: string }

export type MgExampleResult =
  | { ok: true; list: MgExampleEntry[]; styles?: Record<string, MgCardStyleInfo> }
  | ({ ok: true; html: string } & MgExampleEntry)
  | { ok: false; message: string }

/** Tabler 图标搜索（mg_reference topic=icons query=…） */
export type MgIconHit = { name: string; category: string; tags: string[]; filled: boolean }
export type MgIconSearchResult = { ok: true; total: number; hits: MgIconHit[]; query: string; words: string[] } | { ok: false; message: string }

/**
 * 场景里能用的库名：kb-mg://lib/<名>/…。和 main/mgScene.ts 的 MG_LIBRARIES 一一对应（那边按这个类型写，漏一个 / 多一个都编不过）。
 * 另外 kb-mg://lib/mg/… 是运行时和工具包自己的目录（不在这张表里）。
 */
export const MG_LIBRARY_NAMES = [
  'gsap', 'three', 'anime', 'd3', 'echarts', 'topojson', 'world-atlas', 'lottie', 'matter', 'rough', 'rough-notation', 'katex', 'mathjax',
  'hanzi', 'hanzi-data', 'xkcd', 'icons', 'dagre', 'd3-geo-projection', 'topojson-server', 'polygon-clipping', 'hljs',
  'opentype', 'simplex-noise'
] as const
export type MgLibraryName = (typeof MG_LIBRARY_NAMES)[number]

/** 风格模板的原片声音（resources/mg/styles/<名>/audio.m4a），渲染时当配乐铺底 */
export type MgStyleAudioResult = { ok: true; data: Uint8Array } | { ok: false; message: string }

/** 工具包：kb-mg://lib/mg/kit/<名>.js（resources/mg/kit） */
export const MG_KIT_NAMES = [
  'geo', 'mapstory', 'globeintro', 'travelglobe', 'globe3d', 'product3d', 'saas3d', 'solar3d', 'blockfield3d', 'mememv', 'sakuramath', 'draw', 'stickman', 'math', 'diagram', 'ui', 'collage', 'finance', 'githubtour', 'aitut3d', 'aitutorial',
  'core', 'lyric', 'reel', 'studio', 'studio-fx', 'studio-themes', 'studio-text', 'studio-data', 'studio-visual'
] as const

/** 场景 id：字母数字与短横线，3–48 位 */
export function isMgSceneId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9-]{2,47}$/.test(value)
}

// ---------------------------------------------------------------------------
// 分镜层 MGStudio（resources/mg/kit/studio*.js）：目录与校验，主进程在沙箱里跑
// ---------------------------------------------------------------------------

export type MgStudioIssue = { level: 'error' | 'warn' | 'info'; path: string; msg: string; fix: string }
export type MgStudioProp = { type: string; required?: boolean; default?: unknown; options?: string[]; min?: number; max?: number; desc?: string; alias?: string | string[] }
export type MgStudioCatalog = {
  version: number
  parts: string[]
  themes: Array<{
    name: string
    title: string
    desc: string
    mood: string[]
    dark: boolean
    tempo: string
    transition: string
    camera: string
    backgrounds: string[]
    tokens: Record<string, string>
    fonts: Record<string, string>
    music: { style?: string; bpm?: number } | null
    sfxStyle: string | null
  }>
  layouts: Array<{ name: string; title: string; desc: string; slots: string[] }>
  components: Array<{ type: string; title: string; role: string; desc: string; aliases: string[]; props: Record<string, MgStudioProp>; example: unknown; prefer: string | null }>
  transitions: Array<{ name: string; title: string; desc: string; dur: number; energy: string; aliases: string[] }>
  cameras: Array<{ name: string; title: string; desc: string }>
  enters: Array<{ name: string; title: string }>
  exits: Array<{ name: string; title: string }>
  sounds: string[]
}
export type MgStudioValidation = {
  spec: unknown
  issues: MgStudioIssue[]
  duration: number
  shots: Array<{ index: number; start: number; end: number; transition: string; transitionDur: number }>
}
export type MgStudioRequest = { action: 'catalog' } | { action: 'validate'; spec: unknown }
export type MgStudioResult = { ok: true; catalog?: MgStudioCatalog; validation?: MgStudioValidation } | { ok: false; message: string }

/** Studio 场景固定的页面代码：分镜在 MG.params.studio 里 */
export const MG_STUDIO_HTML =
  '<script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>\n' +
  '<script src="kb-mg://lib/mg/kit/studio.js"></script>\n' +
  '<div id="stage"></div>\n' +
  '<script>MGStudio.build(document.getElementById("stage"), MG.params.studio)</script>\n'
