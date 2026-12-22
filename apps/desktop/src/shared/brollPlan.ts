/**
 * B-roll 编排（`suggest_broll`）的类型、提示词与校验规则。
 *
 * ## 这个工具解决什么
 *
 * 「这条口播哪几句需要配画面、配什么画面」是剪辑里最费脑子的一步。难点有两半：
 *
 * 1. **算清楚时间**。口播粗剪之后主画面轨上是几十个碎片段，每段有自己的入点；
 *    「时间线第 42 秒在说哪句话」要经过 `片段起点 + (词时间 - 片段入点)` 的换算，
 *    而这套换算模型自己算十次会错三次。上层还可能已经压了别的画面，
 *    那些位置再插 B-roll 是白花钱。
 * 2. **判断该配什么**。这是编辑判断，得读懂台词。
 *
 * 第 1 半由这里的纯逻辑算好（`BrollBrief`），第 2 半交给模型，
 * 但**模型只在已经算好的候选位置里挑**，不让它自己算时间。
 *
 * ## 为什么不直接让外层 agent 干
 *
 * 外层 agent 能做，但它得先 `read_timeline` + `get_transcript`，自己把两者对齐，
 * 再自己判断哪里被盖住了 —— 那是三四轮对话和一堆容易错的算术。
 * 这里一次给出对齐好的「第几秒在说什么、主画面是什么、这段空不空」，
 * 它要改哪一条也仍然改得动（返回里带着完整 brief）。
 */

/** 主画面轨上一小段台词，时间已经换算成**时间线**秒。 */
export type SpokenSpan = {
  startSec: number
  endSec: number
  text: string
}

/** 主画面在某一段里拍的是什么（来自素材的 `scenes`，时间已换算到时间线）。 */
export type PictureSpan = {
  startSec: number
  endSec: number
  summary: string
  shot?: string
}

/** 上层轨道已经占住的一段（这里再插 B-roll 是白花钱）。 */
export type CoveredSpan = {
  startSec: number
  endSec: number
  /** 谁占的，用于在返回里说明原因 */
  by: string
}

/**
 * 算好的编排简报。模型拿到的就是它的文本化版本。
 */
export type BrollBrief = {
  timelineName: string
  fps: number
  width: number
  height: number
  /** 主画面轨（V1）的 id 与名字 */
  mainTrackId: string
  mainTrackName: string
  /** 主画面轨从哪到哪（时间线秒） */
  spanStartSec: number
  spanEndSec: number
  spoken: SpokenSpan[]
  picture: PictureSpan[]
  covered: CoveredSpan[]
  /** 还空着、且够长的位置 */
  open: Array<{ startSec: number; endSec: number }>
  /** 上层已有的叠加轨（有就复用，没有就得新建） */
  overlayTrackId?: string
  overlayTrackName?: string
  /** 主画面素材有没有做过镜头切分 —— 没有的话模型只能靠台词判断 */
  hasScenes: boolean
  /** 主画面素材有没有转写 —— 没有的话这个工具基本干不了活 */
  hasTranscript: boolean
  /** 只排其中一段时（长视频一章一章排）：这一段的起止，时间线秒 */
  rangeStartSec?: number
  rangeEndSec?: number
}

/**
 * 插 B-roll 的**语义动机**。
 *
 * ## 为什么要做成封闭枚举
 *
 * 不限定的话，模型给出的理由会是「增强表现力」「让画面更丰富」这类空话 ——
 * 既没法校验，也说明它没真的读懂台词。要求它从一个封闭集合里选一个，
 * 等于强迫它先回答「观众在这一句会因为什么走神」，才谈得上配什么画面。
 *
 * ## 这几类是怎么来的
 *
 * 口播的注意力流失有固定的几个位置：说话人**在列举**、**在报数字**、
 * **在讲抽象概念**、**在做长铺垫还没给结论**。这四类是纯语言内容撐不住的地方。
 * 另外两类来自画面本身而不是台词：主画面**长时间不变**、话题**转折**需要一个隔断。
 *
 * 落点因此不是「每 X 秒切一次」而是「每次表达任务变化时切一次」——
 * 固定间隔一定会切在句子中间，语义驱动才不会。
 */
export type BrollMotive =
  /** 台词在列举（第一…第二…、好几种、一堆） */
  | 'enumerate'
  /** 台词在报数字、比例、价格、前后对比 */
  | 'number'
  /** 台词在讲抽象概念、原理、因果，需要一张图把它具象化 */
  | 'abstract'
  /** 台词在做长铺垫，结论还没来，观众等不住 */
  | 'buildup'
  /** 台词提到了具体的地点、物件、人物、步骤 —— 说出来不如看见 */
  | 'concrete'
  /** 主画面长时间没变化（单机位口播拖太久），需要换口气 */
  | 'stale'
  /** 情绪或话题的转折点，需要一个画面把段落隔开 */
  | 'pivot'

export const BROLL_MOTIVES: Record<BrollMotive, string> = {
  enumerate: '在列举（第一/第二、好几种、一串并列项）',
  number: '在报数字、比例、价格或前后对比',
  abstract: '在讲抽象概念、原理或因果，需要具象化',
  buildup: '在做长铺垫，结论还没给出，观众等不住',
  concrete: '提到了具体的地点、物件、人物或步骤',
  stale: '主画面长时间没变化，观众开始走神',
  pivot: '情绪或话题的转折点，需要一个画面隔开段落'
}

const MOTIVE_KEYS = Object.keys(BROLL_MOTIVES) as BrollMotive[]

/** 模型给的 motive 认不认。认不出来的一律当 `concrete`（最保守的一类） */
export function normalizeMotive(value: unknown): BrollMotive {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return (MOTIVE_KEYS.find((key) => key === raw) ?? 'concrete') as BrollMotive
}

/**
 * 编排口径。
 *
 * - `koubo`（默认）：短口播。人是主角、素材是点缀 —— 宁少勿多，一条 2–6 秒，每 8–12 秒一个画面事件。
 * - `explainer`：财经 / 时政 / 知识类长视频（小lin说这一路）。正好反过来：素材是主角、主播串场。
 *   小lin说 7 支作品、1222 个镜头逐格标注的结果：主播出镜只占约 36% 时长；新闻 / 空镜这类实拍
 *   一镜中位 1.5–1.8 秒、连着切；图表 / 地图 / 示意图 / 文件一张停 5–13 秒，角落挂主播圆头像。
 *   拿短口播那套「宁少勿多」去排这种片子，排出来是一条二十分钟几乎全是人脸的视频。
 * - `commentary`：竖屏财经 / 商业快评（Brand财经社这一路，1.5–9 分钟）。介于两者之间：
 *   8 支 413 格逐格标注 —— 主播出镜约 53%、素材约 47%；中位 8.3 秒才硬切一次（每分钟约 5 次）；
 *   主播一段中位 10.4 秒、素材一段中位 9.6 秒，「长对长」；不到 1.5 秒的快切只占素材的 2%。
 *   出镜说观点（情绪 / 判断 / 设问 / 吐槽 / 总结），素材给事实（专名 / 数字 / 日期 / 来源），素材多是「证据贴片」。
 */
export type BrollProfile = 'koubo' | 'explainer' | 'commentary'

export function normalizeBrollProfile(value: unknown): BrollProfile {
  return value === 'explainer' ? 'explainer' : value === 'commentary' ? 'commentary' : 'koubo'
}

/** 插什么素材（explainer 口径每条必填）。 */
export type BrollMaterial =
  | 'news'
  | 'broll'
  | 'archive'
  | 'person'
  | 'logo'
  | 'web'
  | 'document'
  | 'chart'
  | 'map'
  | 'diagram'
  | 'title'
  | 'meme'

/**
 * 每类素材：一镜多长（小lin说逐格标注的 p25–p75 秒）、实测是否大多挂着主播圆头像、去哪拿。
 *
 * 头像那一列是实测：图表 87%、示意图 76%、文件 69%、网页 60%、地图 56% 的时长里主播都缩在角落；
 * 新闻 12%、空镜 21% —— 实拍快切不挂，讲解画面挂。
 */
export const BROLL_MATERIALS: Record<BrollMaterial, { label: string; shotSec: [number, number]; pip: boolean; get: string }> = {
  news: {
    label: '新闻影像（事件现场、记者会、人物出镜）',
    shotSec: [1.1, 2.8],
    pip: false,
    get: 'find_footage（整张表的实拍需求一次找，按建议区间取 1–3 秒；找不到再 search_web_media kind=news）→ fetch_web_media present=broll'
  },
  broll: {
    label: '实拍空镜（钞票、交易所、工厂、港口、街景）',
    shotSec: [1, 3],
    pip: false,
    get: 'find_footage（和其它实拍需求一起找）→ fetch_web_media present=broll；本地素材库里有合适的就 import_media → place_asset'
  },
  archive: {
    label: '历史档案（老照片、老新闻片）',
    shotSec: [1.1, 4.7],
    pip: false,
    get: 'find_footage（老照片 kind=image；档案馆、Wikimedia 一起搜）→ fetch_web_media present=broll，标出处和年份'
  },
  person: {
    label: '人物照片 + 名卡',
    shotSec: [2.5, 3.3],
    pip: false,
    get: 'search_web_media kind=image → fetch_web_media present=card；第一次出场可用 fin-person-card 人物身份卡'
  },
  logo: {
    label: '公司标识 / 招牌 / 产品图',
    shotSec: [0.8, 2.5],
    pip: false,
    get: 'search_web_media kind=image → fetch_web_media present=broll（一句话点了几家公司就一家一镜连切）'
  },
  web: {
    label: '新闻网页 / 社媒帖子 / 官网（原文高亮 + 中文译注）',
    shotSec: [1.8, 5.9],
    pip: true,
    get: 'search_web_media kind=news 或已知网址 → screenshot_webpage（quote 对齐原话）'
  },
  document: {
    label: '文件原件（财报、招股书、法条、公告），圈出台词说的那个数',
    shotSec: [1.6, 8.8],
    pip: true,
    get: 'screenshot_webpage 截原文页，或 fin-quote-doc 原文引用高亮'
  },
  chart: {
    label: '数据图表（折线 / 柱状 / 占比），跟着台词一个数一个数长出来',
    shotSec: [4.6, 12.7],
    pip: true,
    get: '图表动效（list_packaging query=图表；排名用 fin-rank-table、占比用 fin-split-bar、两个数对比用 fin-dual-stat），数据就写台词里的数'
  },
  map: {
    label: '地图 / 卫星图 / 地球推近 / 航线',
    shotSec: [4.3, 16.3],
    pip: true,
    get: 'MG 场景的 map 组件（真实国界）；资金 / 能源流向示意用 fin-flow-globe'
  },
  diagram: {
    label: '关系图 / 流程图 / 比喻动画（同一张图逐步加元素）',
    shotSec: [3.5, 9.4],
    pip: true,
    get: '产业分层用 fin-eco-layers、传导链用 fin-causal-chain，复杂的用 MG 场景；比喻画面先搜一次对应的真实画面，没有对题的再 generate_asset 出图'
  },
  title: {
    label: '术语卡 / 章节卡 / 提纲卡',
    shotSec: [2.9, 6.7],
    pip: false,
    get: '术语用 fin-term-card、章节用 fin-chapter-axis 或 kb-chapter-card'
  },
  meme: {
    label: '梗 / 反应镜头 / 影视片段 / 电视彩条',
    shotSec: [0.4, 1.5],
    pip: false,
    get: 'search_web_media kind=image / video（反应表情、经典影视片段），或本地素材库；电视彩条一闪当「信号切断」'
  }
}

const MATERIAL_KEYS = Object.keys(BROLL_MATERIALS) as BrollMaterial[]

/** 模型给的 material 认不认；认不出来返回 undefined（不硬猜） */
export function normalizeMaterial(value: unknown): BrollMaterial | undefined {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return MATERIAL_KEYS.find((key) => key === raw)
}

/**
 * commentary（竖屏快评）口径下每类素材的时长和做法：节奏比 explainer 慢得多（实拍空镜一镜中位 8.5 秒、梗 2.3 秒），
 * 素材从不裸放 —— 截图装进三层证据卡再红笔划线、日期配黄字日期条、列举逐个点亮。常规片不挂主播圆头像。
 */
const COMMENTARY_MATERIALS: Partial<Record<BrollMaterial, { shotSec: [number, number]; pip: boolean; get: string }>> = {
  news: {
    shotSec: [3, 8],
    pip: false,
    get: 'find_footage（整张表的实拍需求一次找）→ fetch_web_media present=broll；说到哪一年就叠一条黄字日期条 kc-date-bar'
  },
  broll: {
    shotSec: [4, 12],
    pip: false,
    get: 'find_footage → fetch_web_media present=broll（一镜给足 5–10 秒，不快切）；抽象概念再叠白色特粗大字（add_motion 文字类）'
  },
  archive: {
    shotSec: [2, 5],
    pip: false,
    get: '编年蒙太奇：每镜一张老照片 / 老新闻片 + 黄字日期条 kc-date-bar（日期 + 一句事件），说一个出一个'
  },
  person: {
    shotSec: [3, 6],
    pip: false,
    get: 'search_web_media kind=image → fetch_web_media present=card；第一次出场配人物身份卡'
  },
  logo: {
    shotSec: [2, 6],
    pip: false,
    get: '列举竞品 / 清单：逐个点亮 kc-logo-light（说一个亮一个，最后一个高亮），不要一家一镜快切'
  },
  web: {
    shotSec: [4, 9],
    pip: false,
    get: 'screenshot_webpage 截原文 → 三层证据卡 kc-evidence-card（压暗底片 + 水印条 + 浅灰内容卡，先整页、过一拍红笔划出那一句）；外媒原话用黄色中英引语条 kc-quote-bar'
  },
  document: {
    shotSec: [4, 10],
    pip: false,
    get: 'screenshot_webpage 截原文页 → kc-evidence-card 圈出台词说的那个数；同一份文件第二拍再加一处黄标（再放一个 kc-evidence-mark）'
  },
  chart: {
    shotSec: [3, 8],
    pip: false,
    get: '数据卡（list_packaging query=数据 / 对比）；数字密集段也可以不配图，留在主播脸上靠字幕硬念（实测 41% 的数字是这样）'
  },
  title: {
    shotSec: [2.5, 5],
    pip: false,
    get: '术语即出即科普：白字定义注 kc-term-note；长片章节用大字章节卡（「1. 结构性缺陷」）'
  },
  meme: {
    shotSec: [1.5, 3],
    pip: false,
    get: '情绪词后插影视梗图 / 反应镜头约 2.3 秒定调（search_web_media kind=image / video），全片 2–3 处'
  }
}

/** 某类素材在这个口径下一镜多长、挂不挂主播圆头像、去哪拿（commentary 有自己的一套，其余沿用 explainer 实测） */
export function materialHint(material: BrollMaterial, profile: BrollProfile): { label: string; shotSec: [number, number]; pip: boolean; get: string } {
  const base = BROLL_MATERIALS[material]
  const own = profile === 'commentary' ? COMMENTARY_MATERIALS[material] : undefined
  return own ? { label: base.label, ...own } : base
}

/** 一条 B-roll 建议。 */
export type BrollSuggestion = {
  /** 时间线秒 */
  startSec: number
  endSec: number
  /** 语义动机：观众在这一句会因为什么走神 */
  motive: BrollMotive
  /** 这里为什么需要画面（给用户看的一句话） */
  why: string
  /** 要什么画面（中文描述，给用户确认用） */
  need: string
  /** 生成提示词：真实素材找不到 / 被水印挡住时才丢给 generate_asset（真实素材优先，见 renderer/lib/realFirst.ts） */
  prompt: string
  /** 负向提示词，可空 */
  negative?: string
  /** 去素材库 / 素材网站搜的关键词 */
  keywords?: string[]
  /**
   * 静帧还是动态素材。两种都先找真实的（素材库 / find_footage）；
   * 真实的找不到时 `image` 能用 generate_asset 兜底，`video` 生成不了（生成通道出的是图片）。
   */
  kind: 'image' | 'video'
  /** explainer 口径：插什么素材 */
  material?: BrollMaterial
  /** explainer 口径：这一段切几镜（1 = 一镜到底；一句话点了好几个名词 / 在列举时 2–5） */
  shots?: number
  /** explainer 口径：要不要把主播缩成角落圆头像留在画面里（讲解画面要，实拍快切不要） */
  pip?: boolean
  /** 拿去 search_web_media 搜的英文关键词 */
  query?: string
}

export type BrollPlanResult = {
  ok: boolean
  message: string
  brief?: BrollBrief
  suggestions: BrollSuggestion[]
  usedProvider?: string
  usedModel?: string
}

export type BrollPlanOptions = {
  /** 最多给几条建议 */
  maxSuggestions: number
  /**
   * 一条 B-roll 至少多长（秒）。
   *
   * 短于 2 秒的插入是一闪而过，观众只会觉得乱 —— 还没看清是什么就切走了。
   * 各家实践给的下限在 2–3 秒之间，取 2.0 作为硬下限。
   */
  minSlotSec: number
  /**
   * 一条 B-roll 最多多长（秒）。
   *
   * 盖住口播太久就成了「看不到人」，口播的信任感来自那张脸。
   * 单镜的时长共识是 3–8 秒，取 6 作为上限（口播比纯剪辑片要短一些）。
   */
  maxSlotSec: number
  /** 相邻两条之间至少隔多久（秒），避免通篇糊满 B-roll */
  minGapSec: number
  /**
   * 开头多少秒内不许盖画面（保护钩子）。
   *
   * 短视频的去留在前 1.5–3 秒就决定了，而那几秒观众要看的是**人**：
   * 是谁在说、可不可信、值不值得听下去。这个窗口盖上一张空镜等于把钩子扔了。
   */
  hookGuardSec: number
}

export const BROLL_DEFAULTS: BrollPlanOptions = {
  maxSuggestions: 6,
  minSlotSec: 2,
  maxSlotSec: 6,
  minGapSec: 4,
  hookGuardSec: 3
}

/**
 * explainer 口径的默认值（实测依据见 {@link BrollProfile}）：
 * - 条数按要排的时长给：素材一段中位 8 秒、主播一段中位 5.6 秒，平均约每 14 秒一段素材；
 * - 一段最短 0.8 秒（梗、标识一闪而过是这类片子的常态），最长 25 秒（一张图讲很久的 p90）；
 * - 相邻两段不强制间隔（新闻快切直接接图表很常见），该留给主播的句子由提示词规则留出来；
 * - 钩子窗口仍是 3 秒：她每期第一镜都是自己出镜打招呼，中位 5 秒。
 */
export function explainerDefaults(spanSec: number): BrollPlanOptions {
  return {
    maxSuggestions: Math.min(120, Math.max(6, Math.round(Math.max(0, spanSec) / 14))),
    minSlotSec: 0.8,
    maxSlotSec: 25,
    minGapSec: 0,
    hookGuardSec: 3
  }
}

/**
 * commentary 口径（竖屏快评）的默认值：
 * - 一段素材中位 9.6 秒 + 一段主播中位 10.4 秒 ≈ 20 秒一个来回，条数按时长 / 20 给；
 * - 一段最短 2 秒（梗图中位 2.3 秒），最长 22 秒（素材段 p90 21.7 秒，编年 / 商单演示段能更长）；
 * - 相邻两段至少隔 3 秒：中间那句通常是主播的判断 / 吐槽 / 设问，要留脸；
 * - 钩子窗口 3 秒：前 3 秒必须是主播抛钩。
 */
export function commentaryDefaults(spanSec: number): BrollPlanOptions {
  return {
    maxSuggestions: Math.min(40, Math.max(3, Math.round(Math.max(0, spanSec) / 20))),
    minSlotSec: 2,
    maxSlotSec: 22,
    minGapSec: 3,
    hookGuardSec: 3
  }
}

/** 按口径取默认参数（explainer / commentary 的条数按要排的时长给） */
export function profileDefaults(profile: BrollProfile, spanSec: number): BrollPlanOptions {
  if (profile === 'explainer') return explainerDefaults(spanSec)
  if (profile === 'commentary') return commentaryDefaults(spanSec)
  return BROLL_DEFAULTS
}

/**
 * 把调用方传来的（可能有洞的）取值和默认值合成一套完整参数。
 *
 * **不能直接用 `{ ...BROLL_DEFAULTS, ...partial }`**：工具参数是模型填的，
 * 没填的那些在 JS 里是显式 `undefined`，而展开时 `undefined` 会**盖掉**默认值。
 * 结果是 `maxSuggestions` 成了 undefined，后面所有 `x < undefined` 都是 false ——
 * 全部夹取逻辑静默失效，而返回看起来完全正常。
 *
 * 顺带把互相矛盾的取值理顺（上限小于下限时以下限为准）。
 */
export function resolveBrollOptions(
  partial?: Partial<BrollPlanOptions> | null,
  base: BrollPlanOptions = BROLL_DEFAULTS
): BrollPlanOptions {
  const pick = (value: unknown, fallback: number): number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback
  const minSlotSec = Math.max(0.1, pick(partial?.minSlotSec, base.minSlotSec))
  return {
    maxSuggestions: Math.max(1, Math.round(pick(partial?.maxSuggestions, base.maxSuggestions))),
    minSlotSec,
    maxSlotSec: Math.max(minSlotSec, pick(partial?.maxSlotSec, base.maxSlotSec)),
    minGapSec: Math.max(0, pick(partial?.minGapSec, base.minGapSec)),
    hookGuardSec: Math.max(0, pick(partial?.hookGuardSec, base.hookGuardSec))
  }
}

/** 一小段台词最多多少字算一条。比字幕的 14 字大：读语义要成句，不是要断行。 */
export const BROLL_PHRASE_CHARS = 24

/**
 * 空位至少多长才值得报给模型。
 *
 * 比 `minSlotSec` 略宽一点：正好等长的空位插进去会和两边的画面贴死，
 * 留一点余量才好对齐台词边界。
 */
export const BROLL_MIN_OPEN_SEC = 1.6

/** 给模型的编排提示词。 */
export const BROLL_PROMPT = `你在帮一个视频剪辑软件做 B-roll 编排：判断这条口播**哪几句需要另配画面**，以及配什么。

用户会给你：画面尺寸、主画面轨的时间范围、逐段台词（已经换算成**时间线秒**）、
主画面在各段拍的是什么（有的话）、以及上层已经被占住的时间段。

# 先回答一个问题：观众在这一句会因为什么走神

不要问「这里配个画面是不是更好看」——那个问题的答案永远是「是」，于是你会通篇糊满图。
要问的是「纯听这句话，观众撑得住吗」。撑不住的位置是固定的几类，每条建议**必须**
从下面这张表里选一个 \`motive\`：

| motive | 什么情况 |
| --- | --- |
| \`enumerate\` | 在列举：第一…第二…、好几种、一串并列项 |
| \`number\` | 在报数字、比例、价格，或前后对比 |
| \`abstract\` | 在讲抽象概念、原理、因果，需要一张图把它具象化 |
| \`buildup\` | 在做长铺垫，结论还没给出，观众等不住 |
| \`concrete\` | 提到了具体的地点、物件、人物、步骤 —— 说出来不如看见 |
| \`stale\` | 主画面长时间没变化（单机位拖太久），需要换口气 |
| \`pivot\` | 情绪或话题的转折点，需要一个画面把段落隔开 |

**选不出 motive 就不要排这一条。** 这是硬规则 —— 选不出来说明你也没想清楚为什么要配。

# 什么时候不要配
- **开头几秒不要盖**。视频的去留在前三秒就定了，而那几秒观众要看的是**人**：
  是谁在说、可不可信。盖上一张空镜等于把钩子扔了。（会明确告诉你保护窗口是多少秒）
- 打招呼、自我介绍、看镜头说重话 —— 这些要看到人，盖住就废了
- 主画面自己刚换了镜头、已经有新信息
- 已经被占住的时间段（会明确告诉你哪些），一条都不要往那里排
- **宁少勿多**。一条口播里三到五处恰到好处，好过每句话都盖一张图。

# 时间怎么定

**按表达任务的变化定，不要按固定间隔定。** 每隔 N 秒机械地切一次，一定会切在句子中间。

- 只在给你的**空位**里排，而且**贴着某一小段台词的起止时间** ——
  画面和话同时开始、同时结束才不突兀。不要自己编时间点。
- 每条 2–6 秒。短于 2 秒是一闪而过，观众还没看清就切走了；长过 6 秒就成了「看不到人」。
- 相邻两条之间留出呼吸（会告诉你最小间隔）。一条几十秒的口播里，
  画面事件大致每 8–12 秒来一次是舒服的；比这更密就显得焦躁。
- 音频**全程不受影响** —— B-roll 只盖画面，人声照样连续。所以不用担心「盖住了会不会听不清」。

# 输出格式
只输出一个 JSON 对象，不要任何解释文字、不要代码块围栏：

{"broll":[{"startSec":12.4,"endSec":15.0,"motive":"concrete","why":"这句在讲三年前的老工厂，只有人声太空","need":"老工厂车间的空镜，斑驳的水泥墙和停着的旧机器","prompt":"abandoned factory workshop interior, weathered concrete walls, idle old machinery, dusty light beams through high windows, cinematic, shallow depth of field","negative":"text, watermark, people","keywords":["老工厂","车间空镜","工业废墟"],"kind":"image"}]}

各字段：
- \`startSec\` / \`endSec\`：时间线秒，一位小数。必须落在给你的空位里。
- \`motive\`：上表里的一个值。必填。
- \`why\`：为什么这一句需要画面。要对得上具体台词，不要写"增强表现力"这种空话。
- \`need\`：中文说清要什么画面，给用户确认用。
- \`prompt\`：**英文**生成提示词，真实素材找不到时才拿去喂图片生成模型。写清主体 + 环境 + 光线 + 镜头感。
  不要在画面里要求任何文字（生成模型写不清字，文字一律用字幕层做）。
- \`negative\`：不想出现的东西，可以省略。
- \`keywords\`：中文搜索词，用于在已有素材库或素材网站里找现成的。写画面里**看得见的东西**和它的常见叫法
  （「口红」→ 口红、唇釉、试色；「早上一杯咖啡」→ 手冲咖啡、拉花、晨光），不要写「质感」「氛围」这种看不见的词。
- \`kind\`：\`image\` 表示一张静帧就够；\`video\` 表示必须是动态素材（比如要拍人在走动、水在流）。
  两种都**先找真实的**（素材库里挑、或联网 find_footage 找照片 / 视频），真实的找不到、或被水印大面积挡住，\`image\` 才拿 prompt 去生成。
  按画面本身该动还是该静来定，别为了「能生成」就写 image。`

/**
 * explainer 口径（财经 / 时政 / 知识长视频）的编排提示词。
 *
 * 规则和数字都来自小lin说 7 支作品的逐格标注（tmp-audit/xiaolin/story/aggregate.report.txt）：
 * 每一格记了「这段时间说了什么、画面是什么类型的素材、为什么出现、主播头像在不在」。
 */
export const BROLL_EXPLAINER_PROMPT = `你在帮一个视频剪辑软件给**财经 / 时政 / 知识类长视频**排素材：
逐句判断这一句是留在主播脸上，还是切去素材；切去什么素材、切几镜、停多久。

用户会给你：画面尺寸、主画面轨的时间范围、逐段台词（已经换算成**时间线秒**）、
主画面在各段拍的是什么（有的话）、以及上层已经被占住的时间段。

# 这类片子的节奏和短口播正好相反
以下数字来自同类头部作品逐镜头标注（7 支、1222 格）：
- 主播出镜只占约 **1/3** 时长，素材占约 **2/3**；
- 主播一次出镜中位 5–6 秒（p90 约 12 秒）；素材连续一段中位 8 秒，长的能连续 25–60 秒不露脸；
- 所以问题不是「哪几句需要配图」，而是「**哪几句必须留给主播**」—— 其余按台词内容配素材。

# 哪些话留给主播（不要盖）
开场打招呼和点题、提问 / 设问 / 反问、转折（「但是」「其实」「不过」）、表态 / 吐槽 / 观点、
打比方和举例的那一句、扮演别人的口吻、总结 / 结论、卖关子 / 预告、直接和观众说话（「你发现没有」「对吧」）。
从素材回到主播的第一句，近三成以「但 / 其实 / 那 / 所以 / 当然 / 好」开头 —— 这些词就是回到脸上的信号。

# 其余的话，按「说了什么」配素材（\`material\` 必填）
| 台词里出现了 | material | 一镜多长 | 主播圆头像 |
| --- | --- | --- | --- |
| 人名 / 政要 / 企业家在做某事 | \`news\`（新闻现场、记者会） | 1–3 s | 不挂 |
| 某个人第一次出场、要交代身份 | \`person\`（照片 + 名卡） | 2.5–3.5 s | 不挂 |
| 具体的东西、场景（油价 → 加油站价牌；钱得论斤称 → 往背包塞钞票；ATM 取不出钱 → ATM 前排队） | \`broll\` | 1–3 s，常 2–5 镜连切 | 不挂 |
| 公司 / 品牌 / 产品 | \`logo\`（标识、招牌、产品图） | 1–2.5 s | 不挂 |
| 历史事件、年份（1973 年、80 年代、水门事件） | \`archive\`（老照片、老新闻片） | 1.5–5 s | 偶尔 |
| 「某某宣布 / 报道 / 发文 / 说过」 | \`web\`（新闻页、推文、官网，原文高亮 + 中文译注） | 2–6 s | 挂 |
| 文件、条款、财报、招股书、法条、公告 | \`document\`（原件，圈出台词说的那个数） | 2–9 s | 挂 |
| 数字、涨跌、对比、趋势（「从 65 涨到 110」「翻了 3 倍」） | \`chart\`（跟着台词一个数一个数长出来） | 5–13 s | 挂 |
| 地点、海峡、航线、国与国之间 | \`map\`（地球推近 → 卫星图 / 地图 + 标注） | 4–16 s | 挂 |
| 机制、因果、谁投了谁、打比方 | \`diagram\`（关系图、流程图、比喻动画，同一张图逐步加元素） | 3.5–10 s | 挂 |
| 专有名词第一次出现、章节开头、提纲 | \`title\`（术语大字卡、章节卡、问题卡） | 3–7 s | 不挂 |
| 吐槽 / 跑题后 / 插话收尾 / 自问自答之后的笑点 | \`meme\`（反应镜头、影视片段、OK 表情包、电视彩条） | 0.4–1.5 s | 不挂 |

素材出现的理由，实测占比：说什么给什么 29%、氛围画面 27%、数据图 12%、解释图 9%、结构卡 8%、原文证据 7%、梗 4%、地图 3%。
- **优先「说什么给什么」**：说到特朗普就是特朗普本人，说到油价就是油价牌。找不到具体对象时才用氛围画面（交易所、钞票、街景），氛围画面一镜不超过 3 秒。
- **比喻要直接画出来**：「经济丧失了免疫力」→ 戴氧气罩的病人；「大船小船绑在一起」→ 铁链连着的战船。
- 证据类（web / document）是这类片子的信任来源：说到「招股书里写了」「他发了一条推」，就上原文。

# 节奏
- 新闻、空镜、标识、档案这类实拍素材**一镜 1–3 秒、连着切**：一句话点了好几个名词，就一个词一镜；在列举时 0.3–1 秒一镜的快切也常见。用 \`shots\` 写这一段切几镜。
- 图表、地图、示意图、文件这类讲解画面**一张停 5–15 秒**，跟着台词逐步加线 / 加标注 / 圈数字，角落留主播圆头像（\`pip\`: true）。
- 开场 15 秒内就要上第一个素材（钩子里报的那个数、那个人、那张走势图）；前 60 秒切得最密。
- 同一张图可以在后面再用一次（总结回顾时）。

# 时间怎么定
- 只在给你的**空位**里排，**贴着某一小段台词的起止时间**；相邻两段可以紧挨着（换一种素材接着放），但上面那些该留给主播的句子要空出来。
- 一条 = 一段连续的素材（可以是几镜快切）。startSec / endSec 是这一段的起止。
- 音频全程不受影响，素材只盖画面。

# 输出格式
只输出一个 JSON 对象，不要任何解释文字、不要代码块围栏：

{"broll":[{"startSec":20.7,"endSec":24.2,"motive":"concrete","material":"broll","shots":1,"pip":false,"why":"说到「这可是油价」","need":"美国加油站的油价牌特写","query":"gas station price sign","keywords":["加油站 油价牌"],"prompt":"gas station price sign close-up at night","kind":"video"},{"startSec":24.2,"endSec":38.0,"motive":"number","material":"chart","shots":1,"pip":true,"why":"报油价从 65 涨到 110","need":"布伦特原油价格折线，开战前后，标 65 和 110","query":"","keywords":["原油价格走势"],"prompt":"","kind":"image"}]}

各字段：
- \`material\`：上表里的一个值。必填。
- \`shots\`：这一段切几镜（1 = 一镜到底）。
- \`pip\`：要不要把主播缩成角落圆头像留在画面里。
- \`query\`：拿去联网素材搜索的**英文**关键词（news / broll / archive / person / logo / meme 必填）。
- \`keywords\`：中文搜索词。
- \`need\`：中文说清要什么画面；图表写清画哪几个数，文件写清圈哪一句。
- \`prompt\`：只有要 AI 生成的静帧（比喻画面、示意插画）才写英文生成提示词，否则留空字符串。
- \`kind\`：要动态素材写 \`video\`，一张静帧就够写 \`image\`。
- \`motive\`：沿用 enumerate / number / abstract / buildup / concrete / stale / pivot 之一。
- \`why\`：对得上具体台词的一句话。`

/**
 * commentary 口径（竖屏财经 / 商业快评）的编排提示词。
 *
 * 规则和数字来自 Brand财经社 8 支作品（1.5–9.3 分钟，413 格）的逐格标注：
 * 「这段说了什么 / 画面是什么素材 / 为什么出现 / 和台词什么关系」，见参考目录里的剪辑技巧与排版分析。
 */
export const BROLL_COMMENTARY_PROMPT = `你在帮一个视频剪辑软件给**竖屏财经 / 商业快评**（主播坐着快评一件事，1.5–9 分钟）排素材：
逐句判断这一句留在主播脸上，还是切去素材；切去什么素材、怎么包装、停多久。

用户会给你：画面尺寸、主画面轨的时间范围、逐段台词（已经换算成**时间线秒**）、
主画面在各段拍的是什么（有的话）、以及上层已经被占住的时间段。

# 这类片子的节奏：长对长，不快切
以下数字来自同类头部账号 8 支作品、413 格的逐格标注：
- 主播出镜约 **53%**、素材约 **47%**；中位 8.3 秒才硬切一次（每分钟约 5 次），开头 60 秒也只切 5 次左右；
- 主播一段中位 10 秒（p90 19 秒），素材一段中位 9.6 秒（p90 22 秒）—— 主播讲 8–12 秒，素材停 5–10 秒，每一格信息给足；
- 不到 1.5 秒的快切只占素材的 2%。只有编年和列举才提速，而且是「说一个亮一个」，不是快切轰炸；
- 一段素材里可以换 2 种素材（41% 的素材段这么做，比如先新闻画面、再报道截图）。

# 一条铁律：出镜 = 观点层，素材 = 事实层
**留在主播脸上（不要盖）**：开场钩子（前 3 秒）、情绪和判断、设问 / 反问（90% 的问句都留给脸）、吐槽、玩梗、总结和一句话收束、比喻、过渡句、
从素材回来的那一句（常以「但 / 其实 / 所以 / 不过 / 换句话说」开头，或者一句吐槽「谁也不敢打包票啊」）、结尾的金句（结尾常是一段 30–40 秒的纯口播）。
**切去素材**：专名（地名 / 公司 / 人名）、数字 / 金额 / 百分比、年份 / 日期、来源引用（「据路透社」「报告显示」）、事件原句、抽象概念、术语。

# 名词出口就给，说完就回
名词、数字、人名、年份一出口就切到对应画面，不等句子说完、不用「你看」预告 —— 画面本身就是指认；这件事说完立刻回到脸上。

| 台词里出现了 | material | 怎么包装 |
| --- | --- | --- |
| 地名 / 公司 / 人名（直指，占素材的 53%） | \`broll\` / \`news\` / \`logo\` / \`person\` | 实拍空镜、大楼、logo、肖像，一镜 5–10 秒给足 |
| 「据某某报道 / 报告显示 / 某某宣布」（证据，15%） | \`web\` / \`document\` | 截图装进三层证据卡（压暗底片 + 水印条 + 浅灰内容卡），先整页、过一拍再红笔划出那一句 |
| 数字 / 金额 / 百分比（数据，11%） | \`chart\` | 数据卡或报道截图；但 41% 的数字直接留在主播脸上靠字幕硬念，不是每个数都要配图 |
| 年份 / 日期 / 里程碑 | \`archive\` / \`news\` | 黄字日期条（日期 + 一句事件），编年时一镜一个节点，30 秒不露脸也正常 |
| 外媒原话 / 官方表态 | \`web\` | 黄色中英引语条（英文原话 + 中文译文 + 出处） |
| 列举竞品 / 清单（「瑞幸、库迪、幸运咖」） | \`logo\` | 逐个点亮：说一个亮一个，最后一个高亮 |
| 抽象概念（「代购」「库存」「这么贵？」） | \`broll\` | 实拍上压一行白色特粗大字 |
| 术语（「乏燃料」） | \`title\` | 即出即科普：画面上叠一行白字定义注 |
| 情绪词、笑点、爆点之后 | \`meme\` | 影视梗图 / 反应镜头约 2.3 秒定调，全片 2–3 处 |
| 泛泛的背景（氛围，9%） | \`broll\` | 只在找不到具体对象时用，一镜不超过 6 秒 |

- **优先「说什么给什么」**：每个素材都要能指名道姓对上台词里的一个名词。
- 常规快评**不挂主播圆头像**（\`pip\`: false），素材整屏替换人脸；只有商单 / 产品演示段让主播缩到底部小窗「陪看」（\`pip\`: true）。
- 数字密集、编年的段落可以 20–60 秒不露脸；情绪句和判断句永远回到脸上。

# 时间怎么定
- 只在给你的**空位**里排，**贴着某一小段台词的起止时间**：素材从那个名词出口的那一小段开始，到这件事说完的那一小段结束。
- 一条 = 一段连续的素材（可以换 1–2 种素材），每段 2–22 秒；相邻两段之间留出主播的观点句（会告诉你最小间隔）。
- 前 3 秒是钩子窗口，一条都不要排。
- 音频全程不受影响，素材只盖画面。

# 输出格式
只输出一个 JSON 对象，不要任何解释文字、不要代码块围栏：

{"broll":[{"startSec":8.2,"endSec":15.6,"motive":"concrete","material":"news","shots":1,"pip":false,"why":"说到「月城核电站4号机组」","need":"韩国月城核电站航拍空镜","query":"Wolsong nuclear power plant aerial","keywords":["月城核电站"],"prompt":"","kind":"video"},{"startSec":15.6,"endSec":23.0,"motive":"concrete","material":"web","shots":1,"pip":false,"why":"「根据韩国官方的说法」，引的是报道原文","need":"韩联社报道截图，红笔划出「2.3 吨储存水泄漏」那一句","query":"","keywords":["月城核电站 泄漏 报道"],"prompt":"","kind":"image"}]}

各字段：
- \`material\`：news / broll / archive / person / logo / web / document / chart / map / diagram / title / meme 之一。必填。
- \`shots\`：这一段切几镜（1 = 一镜到底；编年 / 列举时按节点数写）。
- \`pip\`：要不要把主播缩成小窗留在画面里（常规快评 false）。
- \`query\`：拿去联网素材搜索的**英文**关键词（news / broll / archive / person / logo / meme 必填）。
- \`keywords\`：中文搜索词。
- \`need\`：中文说清要什么画面；证据类写清划哪一句、日期条写清日期和事件、逐个点亮写清名单。
- \`prompt\`：只有要 AI 生成的静帧（比喻画面）才写英文生成提示词，否则留空字符串。
- \`kind\`：要动态素材写 \`video\`，一张静帧（截图、照片）就够写 \`image\`。
- \`motive\`：沿用 enumerate / number / abstract / buildup / concrete / stale / pivot 之一。
- \`why\`：对得上具体台词的一句话。`

/** 按口径取系统提示词 */
export function brollPromptFor(profile: BrollProfile): string {
  if (profile === 'explainer') return BROLL_EXPLAINER_PROMPT
  if (profile === 'commentary') return BROLL_COMMENTARY_PROMPT
  return BROLL_PROMPT
}

/** 把简报写成给模型看的文本。 */
export function briefToPrompt(
  brief: BrollBrief,
  options: BrollPlanOptions,
  extra?: { categoryHint?: string; style?: string; profile?: BrollProfile }
): string {
  const lines: string[] = []
  const ratio = gcdRatio(brief.width, brief.height)
  lines.push(
    `画面 ${brief.width}x${brief.height}（${ratio}${brief.height > brief.width ? '，竖屏' : ''}），` +
    `主画面轨「${brief.mainTrackName}」覆盖 ${brief.spanStartSec.toFixed(1)}s – ${brief.spanEndSec.toFixed(1)}s。`
  )
  const from = brief.rangeStartSec ?? brief.spanStartSec
  const to = brief.rangeEndSec ?? brief.spanEndSec
  if (brief.rangeStartSec !== undefined || brief.rangeEndSec !== undefined) {
    lines.push(`**这次只排 ${from.toFixed(1)}s – ${to.toFixed(1)}s 这一段**，下面给的台词和空位也只到这一段。`)
  }
  if (extra?.categoryHint) lines.push(`品类：${extra.categoryHint}。`)
  if (extra?.style) lines.push(`画面风格要求：${extra.style}。生成提示词要往这个风格写。`)
  if (extra?.profile === 'explainer') {
    const span = Math.max(0, to - from)
    lines.push(
      `这一段共 ${span.toFixed(0)} 秒。最多给 ${options.maxSuggestions} 段素材；每段 ${options.minSlotSec}–${options.maxSlotSec} 秒` +
      `（实拍一镜 1–3 秒，一段里可以连切几镜）。目标：素材合计约占 60–65%（约 ${Math.round(span * 0.62)} 秒），主播出镜约 1/3。`
    )
  } else if (extra?.profile === 'commentary') {
    const span = Math.max(0, to - from)
    lines.push(
      `这一段共 ${span.toFixed(0)} 秒。最多给 ${options.maxSuggestions} 段素材；每段 ${options.minSlotSec}–${options.maxSlotSec} 秒` +
      `（一镜给足 5–10 秒，不快切）；相邻两段至少隔 ${options.minGapSec} 秒，中间留给主播的判断 / 吐槽 / 设问。` +
      `目标：素材合计约占 45–50%（约 ${Math.round(span * 0.47)} 秒），主播出镜约一半。`
    )
  } else {
    lines.push(
      `最多给 ${options.maxSuggestions} 条；每条 ${options.minSlotSec}–${options.maxSlotSec} 秒；` +
      `相邻两条至少隔 ${options.minGapSec} 秒。`
    )
  }
  if (options.hookGuardSec > 0) {
    // 钩子窗口要按主画面的实际起点算，不是按 0 算 —— 时间线开头可能有片头留空
    const guardEnd = round1Local(brief.spanStartSec + options.hookGuardSec)
    lines.push(
      `**${brief.spanStartSec.toFixed(1)}s–${guardEnd.toFixed(1)}s 是钩子窗口，一条都不要往这里排** —— ` +
      `开场那几秒观众要看的是人。`
    )
  }

  lines.push('', '# 逐段台词（时间线秒）')
  if (brief.spoken.length) {
    for (const span of brief.spoken) {
      lines.push(`${span.startSec.toFixed(1)}–${span.endSec.toFixed(1)}  ${span.text}`)
    }
  } else {
    lines.push('（没有转写，拿不到台词）')
  }

  lines.push('', '# 主画面拍的是什么')
  if (brief.picture.length) {
    for (const span of brief.picture) {
      lines.push(
        `${span.startSec.toFixed(1)}–${span.endSec.toFixed(1)}  ${span.summary}${span.shot ? `（${span.shot}）` : ''}`
      )
    }
  } else {
    lines.push('（没做过镜头切分。按单机位口播处理：主画面基本不变，更需要靠 B-roll 撑住节奏）')
  }

  lines.push('', '# 已经被上层画面占住的时间段（不要往这里排）')
  if (brief.covered.length) {
    for (const span of brief.covered) {
      lines.push(`${span.startSec.toFixed(1)}–${span.endSec.toFixed(1)}  ${span.by}`)
    }
  } else {
    lines.push('（没有，整条都空着）')
  }

  lines.push('', '# 可以排的空位')
  if (brief.open.length) {
    for (const span of brief.open) {
      lines.push(`${span.startSec.toFixed(1)}–${span.endSec.toFixed(1)}（${(span.endSec - span.startSec).toFixed(1)}s）`)
    }
  } else {
    lines.push('（没有够长的空位）')
  }

  lines.push('', '按上面的格式输出 JSON。')
  return lines.join('\n')
}

/** 一位小数。这里自己留一份，省得 shared 去依赖 renderer 侧的工具 */
function round1Local(value: number): number {
  return Math.round(value * 10) / 10
}

/** 把宽高写成最简比例，例如 1920x1080 → 16:9。 */
export function gcdRatio(width: number, height: number): string {
  const a = Math.max(1, Math.round(width))
  const b = Math.max(1, Math.round(height))
  let x = a
  let y = b
  while (y) {
    const t = x % y
    x = y
    y = t
  }
  const g = Math.max(1, x)
  return `${Math.round(a / g)}:${Math.round(b / g)}`
}
