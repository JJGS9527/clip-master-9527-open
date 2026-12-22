/**
 * 「病毒式图文片」（Vox2，横屏竖屏都行）的规划器：旁白 → 一段一段的画面设计（底 / 剪贴 / 大字 / 强调 / 运镜）。
 *
 * 风格本身、手法目录、逐帧实测的时间参数都在 `shared/reelStyle.ts`；这里只做「排时间和轮换」，
 * 不读写工程之外的任何东西（纯计算，离线自检 tmp-audit/reel-style-check.cjs 直接调它）。
 *
 * ## 和「画面设计」（visualEditPlan.ts）的分工
 *
 * 画面设计的单位是**一句话**，因为那边的主角是出镜的人：这一句该不该切素材、该不该推近。
 * 这套风格里没有出镜的人，画面是从零搭起来的，单位只能是**一段**（一个「底」活多久）——
 * 实测参考片里 2–4 秒换一次底，一段里往往横跨两三句旁白。所以这里先把句子**并成段**，
 * 再给每段配一套四层（底 + 剪贴 + 大字 + 强调）。
 *
 * 一开始按句排过，出来的结果是「每句换一次底」：3 秒一句的旁白变成 3 秒换一次场景，
 * 看着像幻灯片翻页，而参考片里是「一个底上过两三句话、字一句句换」。差别就在这一层。
 *
 * ## 代码做什么、模型做什么
 *
 * 代码：按词级时间戳并段、轮换手法不连用、按节奏档控制高亮和爆点的密度、按字面 + 联想给每段配素材。
 * 模型：这一段**说的是什么**、大字该写哪几个字、该高亮哪个词、配什么画面。
 * 所以这里只出草案，模型改完交给 apply_reel_style 落地。
 */

import { getTimeline, type Clip } from '@kb/project-schema'
import {
  REEL_MOVES,
  REEL_PACE,
  reelLookOf,
  reelMoveOf,
  type ReelMove,
  type ReelMoveGroup,
  type ReelPace
} from '../../../shared/reelStyle'
import { anchorContext, autoKeyword, emphasisScore, guessRole, sentencesOf, type Sentence } from './agentPlanTools'
import { formatTimecode } from './time'
import { faceFocus, hookWord, libraryMatcher, type LibraryCandidate, type MaterialInfo } from './visualEditPlan'
import { contentSeed } from './reelFrames'

type Ctx = ReturnType<typeof anchorContext>

/** 配素材的范围：any 都行（默认，同分图片先）/ image 只配图片 / video 只配视频 */
export type ReelMedia = 'image' | 'video' | 'any'

/** 认 media 参数：没写、写错都按 any（第五版起视频素材放开了，同分时图片先） */
export function reelMediaOf(value: unknown): ReelMedia {
  return value === 'video' || value === 'image' ? value : 'any'
}

export type ReelPlanInput = {
  /** 视觉基调（REEL_LOOKS 的 key）；认不出的按 inkDoc */
  look: string
  pace: ReelPace
  /** 抠像类手法能不能用（本机装了抠像模型） */
  matting: boolean
  /** 能当底 / 剪贴的素材 */
  materials: MaterialInfo[]
  /**
   * 配素材用图片还是视频。默认 any：第五版起图片、视频都能用（同分图片先）；
   * media="image" 只配图片，media="video" 只配视频。
   */
  media?: ReelMedia
  /** 只用这些手法（REEL_MOVES 的 key） */
  allow?: string[]
  /** 不用这些手法 */
  avoid?: string[]
  fromSec?: number
  toSec?: number
}

export type ReelPlanSegment = {
  n: number
  startSec: number
  endSec: number
  /** 这一段旁白的原话（可能是并起来的两三句） */
  quote: string
  /** 底 */
  base: string
  baseLabel: string
  /** 底 / 剪贴用哪条素材 */
  assetId?: string
  match?: number
  assoc?: string
  need?: string
  candidates?: LibraryCandidate[]
  /** 剪贴素材怎么摆（没有就是这一段没有剪贴层） */
  cutout?: string
  /** 大字 */
  textMove: string
  /** 大字写什么（模型该改的就是这个字段） */
  text: string
  /** 强调 */
  accent?: string
  /** 高亮 / 替换哪个词 */
  hit?: string
  /** 运镜 */
  camera: string
  /**
   * 聚焦推近的焦点（画面比例）。规划器不填：落地时按宿主片段的人脸框、没有就按大字的位置给。
   * 这一段讲的是画面里某个具体东西（桌上那本书、图里那个人）时，模型在这里写它的位置。
   */
  focus?: { x: number; y: number }
  /** 这一段怎么进来：不写 = 硬切（默认）；whip = 从下面甩进来、上一段同方向甩出去 */
  trans?: 'whip'
  why: string
}

export type ReelPlanResult = {
  ok: boolean
  message?: string
  look: string
  pace: ReelPace
  /** 这次配素材用的范围（见 ReelPlanInput.media） */
  media: ReelMedia
  segments: ReelPlanSegment[]
  /** 逐段表（给人看的） */
  beats: Array<{ 时间: string; 原话: string; 底: string; 大字: string; 强调?: string; 进来: string }>
  stats: {
    durationSec: number
    segments: number
    avgBaseSec: number
    markers: number
    crashes: number
    /** 甩镜进来的段数（其余都是硬切） */
    whips: number
    cutouts: number
    missingMaterial: number
  }
  notes: string[]
}

const round2 = (v: number): number => Math.round(v * 100) / 100
const cut = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

function movesOf(group: ReelMoveGroup, allowed: Set<string>): ReelMove[] {
  return REEL_MOVES.filter((m) => m.group === group && allowed.has(m.key))
}

/**
 * 这一段的大字：优先这一段里最有分量的 2–6 个字（autoKeyword / hookWord 那一套），
 * 实在取不出来就用整段的头一句收短。
 *
 * 为什么不整段上字：参考片里一屏最多 4–8 个词，一整段旁白（两三句）铺上去就成了字幕墙。
 */
function bigWords(quote: string, long: boolean): string {
  const first = quote.split(/[。！？!?，,；;]/).map((part) => part.trim()).filter(Boolean)[0] ?? quote
  if (long) return cut(first, 14)
  const key = autoKeyword(quote)
  if (key && key.keyword.length >= 2 && key.keyword.length <= 6) return key.keyword
  return hookWord(first)
}

/** 这一段里「该被高亮的那个词」：优先数字 / 引号词 / 强调词，取不出来就用大字本身 */
function hitWord(quote: string, fallback: string): string {
  const key = autoKeyword(quote)
  if (key && key.keyword.length >= 1 && key.keyword.length <= 6) return key.keyword
  return fallback
}

/**
 * 句子里有没有「一个数变成另一个数」（300 → 381、四年掉到两年）：只有这种句子排数字滚动才有意义。
 *
 * 两个条件都要满足：**有变化的说法**（从 / 掉到 / 翻了 / 变成…）+ **两个数**。
 * 只看「有两个数」会把「第一招…第二招」也当成数字替换；只看「有变化的说法」会把
 * 「销量翻了一倍」也排上（只有一个数，滚动给谁看）。中文数字一样认 —— 旁白里
 * 「四年掉到两年」比「4 年掉到 2 年」常见得多，只认阿拉伯数字等于这条基本不会触发。
 */
function twoNumbers(quote: string): [string, string] | null {
  if (!/从|掉|降|跌|涨|升|变成|改成|提高|减少|翻|增长|缩/.test(quote)) return null
  const nums = quote.match(/\d+(?:[.,]\d+)?|[一二三四五六七八九十百千万亿两零]+/g) ?? []
  // 「一倍」「一次」这种量词不算数（它说的是倍数，不是那个在变的量）
  const real = nums.filter((n) => n.length <= 4)
  if (real.length < 2) return null
  return [real[0]!, real[1]!]
}

/** 一行字大概占画面宽的多少：全角 1 个字号、半角 0.6 个；字号是画面高的比例，乘画幅高宽比折成宽的比例 */
function lineWidthOf(text: string, size: number, aspect: number): number {
  let em = 0
  for (const ch of text) em += /[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(ch) ? 1 : 0.6
  return em * size * aspect
}

/**
 * 这一段的大字落在画面哪、多宽 —— 和 apply_reel_style 落「大字」那几个效果的参数对得上
 * （刻字 / 逐词 0.12 字号、最宽 0.86；马克笔 0.085 字号、最宽 0.88、在 0.5 的高度；词块堆叠三个字一行、从 x=0.12 左对齐）。
 * 垫底的词墙 / 超大字本来就铺满画面，不算。
 */
function textBlockOf(item: ReelPlanSegment, aspect: number): { x: number; y: number; w: number } | null {
  const text = item.text.trim()
  if (!text || item.textMove === 'ghostWall' || item.textMove === 'textBehind') return null
  if (item.textMove === 'stackWords') {
    const lines = text.includes(' ') ? text.split(/\s+/) : (text.match(/.{1,3}/g) ?? [text])
    const w = Math.min(0.86, Math.max(...lines.map((l) => lineWidthOf(l, 0.1, aspect))))
    return { x: 0.12 + w / 2, y: 0.44, w }
  }
  if (item.accent === 'marker') return { x: 0.5, y: 0.5, w: Math.min(0.88, lineWidthOf(text, 0.085, aspect)) }
  const lines = text.split('|').map((l) => l.trim()).filter(Boolean)
  return { x: 0.5, y: 0.44, w: Math.min(0.86, Math.max(...lines.map((l) => lineWidthOf(l, 0.12, aspect)))) }
}

/**
 * 聚焦推近（fx-reel-focus）的参数：镜头冲着这一段的重点去，推、停、再推（教程里 100 → 110 → 停 → 120）。
 *
 * - 焦点：段里写的 focus → 宿主片段的人脸框（set_clip_face）→ 大字的位置。
 * - 推几倍：1.14 / 1.26，但**不把大字推出画** —— 字块宽 w 时最多推到 0.96 / w
 *   （出图台第一版：11 个字的高亮句推到 1.26，两头各被裁掉一个字，高亮的那个词也只剩一半）。
 * - 有马克笔高亮的段：第二拍在高亮擦满的时候（0.55 秒）冲**那个词**推过去 —— 这一句里观众该看的就是它，
 *   句子两头滑出画面没关系，词本身留在画面里。
 * - 其余的段够长（≥2.2 秒）才过半再推一档；推不动（字已经快撑满）就只推一拍。
 * 数都和 make_reel_scene 的 focus 默认值对得上：一记 0.85 秒、snap 曲线、往中心拉 60%。
 */
export function focusParamsOf(
  item: ReelPlanSegment,
  host: Pick<Clip, 'face'> | null,
  dur: number,
  aspect = 16 / 9
): Record<string, unknown> {
  const block = textBlockOf(item, aspect)
  const [x, y] = item.focus
    ? [Math.min(1, Math.max(0, item.focus.x)), Math.min(1, Math.max(0, item.focus.y))]
    : host?.face
      ? faceFocus(host.face)
      : block
        ? [block.x, block.y]
        : [0.5, 0.45]
  const fit = block ? 0.96 / Math.max(0.05, block.w) : Infinity
  // 往下取两位：四舍五入会把 1.116 进成 1.12，刚好多推出那一点
  const floor2 = (v: number): number => Math.floor(v * 100 + 1e-9) / 100
  const zoom = floor2(Math.max(1, Math.min(1.14, fit)))
  const params: Record<string, unknown> = { x: round2(x), y: round2(y), from: 1, zoom, center: 0.6, inSec: 0.85, ease: 'snap' }
  const text = item.text.trim()
  const hit = (item.hit ?? '').trim()
  const at = hit && block ? [...text.slice(0, Math.max(0, text.indexOf(hit)))].length : -1
  if (item.accent === 'marker' && block && at >= 0 && !item.focus) {
    // 高亮那个词在这一行里的位置：字等宽排、整行居中
    const n = Math.max(1, [...text].length)
    const mid = (at + [...hit].length / 2) / n
    const wordW = ([...hit].length / n) * block.w
    Object.assign(params, {
      at2: 0.55,
      x2: round2(Math.min(0.95, Math.max(0.05, block.x + (mid - 0.5) * block.w))),
      y2: round2(block.y),
      zoom2: round2(Math.max(zoom * 1.06, Math.min(1.3, 0.7 / Math.max(0.05, wordW))))
    })
  } else if (dur >= 2.2) {
    const zoom2 = floor2(Math.min(1.26, fit))
    if (zoom2 >= zoom * 1.02) Object.assign(params, { at2: round2(Math.max(1.1, dur * 0.5)), zoom2 })
  }
  return params
}

export function planReelStyle(ctx: Ctx, input: ReelPlanInput): ReelPlanResult {
  const { project } = ctx
  const fps = Math.max(1, project.fps)
  const lookKey = reelLookOf(input.look)?.key ?? 'inkDoc'
  const look = reelLookOf(lookKey)!
  const pace = REEL_PACE[input.pace] ? input.pace : 'normal'
  const rhythm = REEL_PACE[pace]
  const media = reelMediaOf(input.media)
  const notes: string[] = []
  const empty = (message: string): ReelPlanResult => ({
    ok: false,
    message,
    look: lookKey,
    pace,
    media,
    segments: [],
    beats: [],
    stats: { durationSec: 0, segments: 0, avgBaseSec: 0, markers: 0, crashes: 0, whips: 0, cutouts: 0, missingMaterial: 0 },
    notes
  })

  const from = typeof input.fromSec === 'number' ? input.fromSec * fps : -Infinity
  const to = typeof input.toSec === 'number' ? input.toSec * fps : Infinity
  const sentences = sentencesOf(ctx).filter(
    (s) => s.endFrame - s.startFrame >= fps * 0.3 && s.endFrame > from && s.startFrame < to
  )
  if (!sentences.length) {
    return empty(
      '时间线上没有带词级转写的旁白：先 transcribe_media（这套风格全靠词级时间戳对时，没有时间戳就只能手搭）'
    )
  }

  // ── 能用的手法 ──
  const allowed = new Set<string>(input.allow?.length ? input.allow : REEL_MOVES.map((m) => m.key))
  for (const key of input.avoid ?? []) allowed.delete(key)
  if (!input.matting) {
    for (const m of REEL_MOVES) if (m.need === 'matting') allowed.delete(m.key)
    notes.push(
      '抠像类手法（剪贴贴纸、模糊升起、线框重影、大字垫在主体身后）没排：本机没装抠像模型或被关掉了。' +
      '要用就先 install_model modnet-preview（约 25 MB）。不用也能成片，只是少了「贴纸层」这一层。'
    )
  }
  /**
   * 素材范围：默认 any（图片、视频都配，同分图片先 —— 见下面 ⑥）。
   *
   * 第四版默认只配图片：第一版图片视频混着按分数挑，素材库里视频一多，排出来大半是视频底，片子成了「去色的混剪」。
   * 第五版视频放开了（用户：「现在也支持视频素材」），同分图片先这一条保住「以图片为主」；只要图片传 media="image"。
   */
  const materials =
    media === 'image'
      ? input.materials.filter((m) => m.kind === 'image')
      : media === 'video'
        ? input.materials.filter((m) => m.kind === 'video')
        : input.materials
  const leftOut = input.materials.length - materials.length
  const hasLibrary = materials.length > 0
  if (!hasLibrary) {
    notes.push(
      leftOut
        ? media === 'image'
          ? `素材库里能用的 ${leftOut} 条都是视频，这次指定了 media="image"（只配图片），所以底先排成纯图形（放射条纹 / 剪纸波纹）。` +
          '要图片：search_web_media({ kind:"image" }) 联网找真实照片，真实的搜不到或都被水印挡住才 generate_asset 出图（带 searchedQuery + whyNotReal；物件传 transparent=true 直接出透明 PNG）。视频也行就去掉 media。'
          : `素材库里没有视频（${leftOut} 条都是图片），而这次指定了 media="video"：要么找视频素材，要么改回默认的图片。`
        : '素材库是空的：底全部只能用纯图形（放射条纹 / 剪纸波纹）。实拍底要 search_web_media({ kind:"image" }) 联网找真实照片，找不到或都被水印挡住才 generate_asset 出图。'
    )
  } else if (leftOut && media === 'image') {
    notes.push(`素材只从图片里配（这次传了 media="image"）：库里另有 ${leftOut} 条视频没参与。视频也行就去掉 media（默认图片、视频都配，同分图片先）。`)
  }

  // ── 并段：一个「底」活 baseSec[0]–baseSec[1] 秒，横跨若干句 ──
  const [minBase, maxBase] = rhythm.baseSec
  type Seg = { sentences: Sentence[]; start: number; end: number }
  const segs: Seg[] = []
  for (const s of sentences) {
    const start = s.startFrame / fps
    const end = s.endFrame / fps
    const last = segs[segs.length - 1]
    // 接着上一段：没到下限就继续并；超过上限或中间断开 0.8 秒以上就另起一段
    if (last && end - last.start <= maxBase && start - last.end < 0.8 && last.end - last.start < minBase) {
      last.sentences.push(s)
      last.end = end
      continue
    }
    segs.push({ sentences: [s], start, end })
  }
  const total = Math.max(0.1, segs[segs.length - 1]!.end - segs[0]!.start)

  // ── 每段配一套四层 ──
  const baseMoves = movesOf('base', allowed)
  const textMoves = movesOf('text', allowed)
  const cutoutMoves = movesOf('cutout', allowed)
  const cameraMoves = movesOf('camera', allowed)
  if (!baseMoves.length || !textMoves.length) return empty('allow / avoid 把「底」或「大字」那一组全筛掉了，排不出东西')

  /**
   * 底只排「有落地效果」或者「这套基调点名要的」那几种。
   *
   * uiTyping（仿界面）这类 `fx` 是空的、要靠 make_mg_scene 另外做一整屏，自动排进去的话
   * apply_reel_style 落地时那一段只有大字、没有底 —— 用户看到的是「排了六段，两段是空的」。
   * 基调自己点名要（orangeChat）时才排，那种情况下模型本来就该去搭界面。
   */
  const usableBase = baseMoves.filter((m) => m.fx.length > 0 || look.signature.includes(m.key))
  if (usableBase.length) baseMoves.splice(0, baseMoves.length, ...usableBase)

  // 基调标志性的手法排在前面（inkDoc 偏单色底 + 马克笔，scrapbook 偏剪贴 + 邮票）
  const prefer = (list: ReelMove[]): ReelMove[] =>
    [...list].sort((a, b) => {
      const ia = look.signature.indexOf(a.key)
      const ib = look.signature.indexOf(b.key)
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)
    })
  const basePool = prefer(baseMoves)
  const textPool = prefer(textMoves)
  // 甩镜是段与段之间的衔接（见下面的 trans），不是一段里持续的运镜，不进这个池子
  const camPool = prefer(cameraMoves.filter((m) => m.key !== 'whipCut'))

  const scoreOf = libraryMatcher()
  const usedAssets = new Set<string>()
  const segments: ReelPlanSegment[] = []
  let lastBase = ''
  let lastText = ''
  let lastMarker = -Infinity
  let lastCrash = -Infinity
  let lastWhip = -Infinity
  let cutoutCount = 0
  /**
   * 轮换的起点跟着旁白内容走。以前按段号取模（第 0 段用池子里第一个底、每隔 4 段一次词墙、单数段上剪贴……），
   * 不管讲什么，每条片子排出来都是同一个顺序 —— 用户说的「都是一样的模板」。同一段旁白结果不变，换了内容就换一套。
   */
  const phase = contentSeed(segs.map((s) => s.sentences.map((x) => x.text).join('')).join('|'))

  segs.forEach((seg, index) => {
    const quote = seg.sentences.map((s) => s.text).join('')
    const startSec = seg.start
    const endSec = Math.max(seg.end, startSec + minBase * 0.6)
    const first = seg.sentences[0]!
    const role = guessRole(first.text, index === 0)
    const { score: emph } = emphasisScore(first.text, first.gapBeforeMs)
    const isHook = index === 0
    // 纪实段保留原始语境。年代和名次常成对出现，不能据此推断两者是同一个量的变化。
    const evidence = lookKey === 'inkDoc' &&
      /(?:19|20)\d{2}\s*年|[一二][九零〇][零〇一二三四五六七八九]{2}年|财报|季报|年报|披露|论文|据.{1,10}回忆|档案|听证会|错误率|营收|调查显示|原文/.test(quote)
    const why: string[] = []

    // ① 底：轮着用，不连用同一个；要素材的手法在素材库空的时候跳过
    const baseCandidates = basePool.filter((m) => m.key !== lastBase && (m.need !== 'material' || hasLibrary))
    const base = (baseCandidates[(index + phase) % Math.max(1, baseCandidates.length)] ?? basePool[0])!
    lastBase = base.key

    // ② 大字：开场用「垫在主体身后」（有抠像）或「词块堆叠」；长段堆叠、短段逐词；每隔几段换刻字 / 词墙
    const long = quote.length >= 14
    const pick = (keys: string[]): ReelMove | null => {
      for (const key of keys) {
        const hit = textPool.find((m) => m.key === key)
        if (hit && hit.key !== lastText) return hit
      }
      return null
    }
    const textMove =
      (evidence ? ['stackWords', 'engrave', 'wordBlur'].map((key) => textPool.find((m) => m.key === key)).find(Boolean) : null) ??
      (isHook ? pick(['textBehind', 'stackWords', 'wordBlur']) : null) ??
      (role === 'conclusion' || role === 'warning' ? pick(['engrave', 'stackWords']) : null) ??
      (long ? pick(['stackWords', 'wordBlur']) : null) ??
      ((index + phase) % 4 === 3 ? pick(['ghostWall', 'engrave']) : null) ??
      pick(['wordBlur', 'stackWords', 'engrave']) ??
      textPool[0]!
    lastText = textMove.key
    const text = bigWords(quote, textMove.key === 'stackWords')
    if (isHook) why.push('开场：第一眼就得有信息')
    if (evidence) why.push('档案或数据段，留出读图时间，核对年份、单位与来源')

    // ③ 剪贴层：抠像可用、素材够、基调里有这一路时隔段来一次（又慢又抢戏，不每段都上）
    let cutout: string | undefined
    if (!evidence && cutoutMoves.length && hasLibrary && (index + phase) % 2 === 1 && cutoutCount < Math.ceil(segs.length / 2)) {
      const want = cutoutMoves.find((m) => look.signature.includes(m.key)) ?? cutoutMoves[0]!
      cutout = want.key
      cutoutCount += 1
    }

    /**
     * ③½ 衔接：段与段之间默认硬切。开场、转折 / 设问这一段从下面甩进来（上一段同方向甩出去），
     * 次数按爆点预算控 —— 参考片 49 秒里大的甩镜就一两次，多了像在晕车。
     */
    let trans: 'cut' | 'whip' = 'cut'
    const minuteGapWhip = 60 / Math.max(1, rhythm.crashPerMin)
    if (!evidence && allowed.has('whipCut') && (index === 0 || ((role === 'contrast' || role === 'question') && startSec - lastWhip >= minuteGapWhip))) {
      trans = 'whip'
      lastWhip = startSec
      why.push(index === 0 ? '开场：从下面甩进来' : role === 'contrast' ? '转折：甩镜换段' : '设问：甩镜换段')
    }

    // ④ 强调：高亮和爆点都按「每分钟几次」控密度，数字段优先数字滚动
    let accent: string | undefined
    let hit: string | undefined
    const pair = evidence ? null : twoNumbers(quote)
    const minuteGapMarker = 60 / Math.max(1, rhythm.markerPerMin)
    const minuteGapCrash = 60 / Math.max(1, rhythm.crashPerMin)
    if (pair && allowed.has('odometer')) {
      accent = 'odometer'
      hit = `${pair[0]} → ${pair[1]}`
      why.push('这一段里一个数变成另一个数：数字滚动替换')
    } else if (
      !evidence &&
      trans !== 'whip' &&
      !allowed.has('whipCut') &&
      (role === 'contrast' || role === 'question') &&
      allowed.has('crashCut') &&
      startSec - lastCrash >= minuteGapCrash
    ) {
      // 黑场爆点只在甩镜被关掉时才顶上（参考片里转折靠的是甩镜换段，不是爆闪）
      accent = 'crashCut'
      lastCrash = startSec
      why.push(role === 'contrast' ? '转折：黑场爆点' : '设问：黑场爆点')
    } else if (allowed.has('marker') && (emph >= 2 || role === 'conclusion') && startSec - lastMarker >= minuteGapMarker) {
      accent = 'marker'
      hit = hitWord(quote, text)
      lastMarker = startSec
      why.push('这一段有重音 / 是结论：马克笔高亮那个词')
    } else if (!evidence && allowed.has('barWipe') && (index + phase) % 3 === 2) {
      accent = 'barWipe'
      why.push('铺一条底衬条，字坐在条上')
    }

    /**
     * ⑤ 运镜：默认聚焦推近（镜头冲着这一段的重点去）；一句长句铺成词块堆叠、又长到快一整段时，换匀速横移穿字。
     *
     * 第一版这里是「默认缓推、俯拍底加手持晃、隔两段来一次视差」—— 用户一眼看出不对：参考片的镜头不是在晃，
     * 是跟着画面里的重点推和摇。档案与数据优先缓推，若禁用则沿用可用运镜。
     */
    const camOf = (key: string): ReelMove | undefined => camPool.find((m) => m.key === key)
    const camera =
      (evidence ? camOf('slowPush') : undefined) ??
      (textMove.key === 'stackWords' && endSec - startSec >= maxBase * 0.9 ? camOf('panThrough') : undefined) ??
      camOf('focusPush') ??
      camOf('slowPush') ??
      camPool.find((m) => m.key !== 'handheldDrift') ??
      camPool[0]!

    const item: ReelPlanSegment = {
      n: 0,
      startSec: round2(startSec),
      endSec: round2(endSec),
      quote,
      base: base.key,
      baseLabel: base.name,
      textMove: textMove.key,
      text,
      camera: camera.key,
      ...(trans === 'whip' ? { trans } : {}),
      ...(cutout ? { cutout } : {}),
      ...(accent ? { accent } : {}),
      ...(hit ? { hit } : {}),
      why: why.length ? why.join('；') : `第 ${index + 1} 段：换一个底，字一句句上`
    }

    // ⑥ 配素材：底或剪贴要素材时，按画面描述 + 联想挑一条（只在 media 圈定的范围里挑；any 时同分图片先）
    if (base.need === 'material' || cutout) {
      const ranked = materials
        .filter((m) => !usedAssets.has(m.assetId))
        .map((m) => {
          const scored = scoreOf(quote, m)
          return { m, score: scored.score, detail: scored.detail, assoc: scored.assoc }
        })
        .sort((a, b) => b.score - a.score || Number(b.m.kind === 'image') - Number(a.m.kind === 'image'))
      const best = ranked.find(
        (entry) => (entry.detail.hits >= 2 && entry.detail.score >= 0.09) || entry.detail.score >= 0.18 || entry.assoc.tier > 0
      )
      if (best) {
        item.assetId = best.m.assetId
        item.match = round2(Math.min(1, best.score))
        if (best.assoc.tier && best.assoc.via && best.detail.score < 0.18) item.assoc = best.assoc.via
        usedAssets.add(best.m.assetId)
      } else {
        item.need =
          media === 'video'
            ? `和「${cut(quote, 22)}」对得上的视频片段（去色后当底用）`
            : media === 'any'
              ? `和「${cut(quote, 22)}」对得上的画面（图片优先，去色后当底用）`
              : `和「${cut(quote, 22)}」对得上的图片（照片 / 抠好的透明 PNG，去色后当底用）`
        const pool = ranked.filter((entry) => entry.score > 0).slice(0, 3)
        const list = pool.length ? pool : ranked.slice(0, 3)
        if (list.length) {
          item.candidates = list.map((entry) => ({
            assetId: entry.m.assetId,
            name: cut(entry.m.name, 24),
            ...(entry.m.description ? { 描述: cut(entry.m.description, 40) } : {}),
            ...(entry.score > 0 ? { 像不像: round2(Math.min(1, entry.score)) } : {}),
            ...(entry.assoc.tier && entry.assoc.via ? { 联想: entry.assoc.via } : {})
          }))
        }
      }
    }
    segments.push(item)
  })

  segments.forEach((item, index) => {
    item.n = index + 1
  })

  const missing = segments.filter((item) => item.need).length
  if (missing) {
    const kindWord = media === 'video' ? '视频' : media === 'any' ? '素材' : '图片'
    notes.push(
      !materials.length || materials.some((m) => m.description)
        ? `${missing} 段没自动配上${kindWord}（库里的画面描述和旁白对不上）：从 candidates 里挑，或 search_web_media 联网找真实的${media === 'video' ? '视频' : '图片'}；真实的找不到 / 不能用再 generate_asset 出图。`
        : `${missing} 段要${kindWord}，库里的 ${materials.length} 条${kindWord}还没看过画面：先 inspect_assets 看一遍，再重新 plan_reel_style 就能按内容配。`
    )
  }
  const markers = segments.filter((item) => item.accent === 'marker').length
  const crashes = segments.filter((item) => item.accent === 'crashCut').length
  const whips = segments.filter((item) => item.trans === 'whip').length
  if (!segments.some((item) => item.base === 'monoBase') && look.mono && hasLibrary) {
    notes.push('这一套基调要「黑白底 + 一种彩色」，但没有一段排到单色底：落地时记得给实拍底加 fx-reel-mono，否则强调色就只是又一个颜色。')
  }
  notes.push(
    `整片只用一种强调色 ${look.accent}（${look.name}）。时间参数别自己编：逐词落定 0.17 秒、马克笔擦满 0.33 秒、` +
    '主体升起 0.47 秒、底衬条长满 0.13 秒（都是逐帧量的），要查就 reel_style_reference move=<手法>。'
  )

  const videoClips = getTimeline(project).clips.filter((clip) => clip.hasVideo).length
  if (!videoClips) notes.push('时间线上还没有画面片段（只有音频）：底要靠 place_asset 摆素材，摆完再 apply_reel_style。')

  return {
    ok: true,
    look: lookKey,
    pace,
    media,
    segments,
    beats: segments.map((item) => ({
      时间: `${formatTimecode(item.startSec * fps, fps)}–${formatTimecode(item.endSec * fps, fps)}`,
      原话: cut(item.quote, 26),
      底: `${item.baseLabel}${item.assetId ? '' : item.need ? '（缺素材）' : ''}`,
      大字: `${reelMoveOf(item.textMove)?.name ?? item.textMove}：${item.text}`,
      ...(item.accent ? { 强调: `${reelMoveOf(item.accent)?.name ?? item.accent}${item.hit ? `（${item.hit}）` : ''}` } : {}),
      进来: item.trans === 'whip' ? '甩镜' : '硬切'
    })),
    stats: {
      durationSec: round2(total),
      segments: segments.length,
      avgBaseSec: round2(total / Math.max(1, segments.length)),
      markers,
      crashes,
      whips,
      cutouts: cutoutCount,
      missingMaterial: missing
    },
    notes
  }
}
