/**
 * 黑框眼镜球 · 风格2「AI 剪辑大测评」的编排（纯函数，不碰 store）：
 *
 * - parseEvalScript：按【开场】【看点】【工具】【选手】【介绍 · 第 n 位】【规则】【原片】【提示词】【剪辑 · 第 n 位】【点评 · 第 n 位】
 *   【小结】【颁奖】【结尾】切测评稿；
 * - defaultEvalScript：没给稿子时照测评数据 + 眼镜球的打分（reviews）写一篇（数字只从数据里来，点评只从 reviews 里来）；
 * - layoutEval：给每段配音的长度，排出整条片子的分镜时间（配音段、原片 / 成片原声段、轮流回看）。
 *
 * 时间都是秒，相对 3D合成（= 时间线 0 秒）。数据结构取自采集器（evalTiming 的 EvalTimingData）。
 */
import { secondsLike, type EvalTimingData } from './evalTiming'
import { GLASSES_BALL_HOST } from './glassesBallSkill'

export type EvalPieceKey =
  | 'open'
  | 'hook'
  | 'tools'
  | 'lineup'
  | `intro:${number}`
  | 'rules'
  | 'source'
  | 'prompt'
  | `run:${number}`
  | `review:${number}`
  | 'summary'
  | 'verdict'
  | 'ask'
export type EvalPiece = { key: EvalPieceKey; text: string }

/** 眼镜球对一条成片的主观打分：score 0–10，verdict = 评分牌上的一句话（12 个字以内），good / bad 是念出来的优点、不足 */
export type EvalReview = { score: number; verdict: string; good: string[]; bad: string[]; say: string }

/** 稿子标记 → 段（第 n 位的段按 n 编号，没写 n 按出现顺序） */
const NAMES: Array<[RegExp, string]> = [
  [/^(开场|开头|片头)/, 'open'],
  [/^(看点|本期看点|亮点)/, 'hook'],
  [/^(工具|工具介绍)/, 'tools'],
  [/^(选手|选手登场|登场|参赛选手)/, 'lineup'],
  [/^(介绍|模型介绍|选手介绍)/, 'intro'],
  [/^(规则|测评规则|评分规则|怎么评)/, 'rules'],
  [/^(原片|原片介绍|考题)/, 'source'],
  [/^(提示词|指令)/, 'prompt'],
  [/^(剪辑|剪辑过程|过程)/, 'run'],
  [/^(点评|成片点评|打分|评分)/, 'review'],
  [/^(小结|数据小结|数据|汇总)/, 'summary'],
  [/^(颁奖|结论|总结|推荐|排名)/, 'verdict'],
  [/^(结尾|结尾问询|收尾|互动)/, 'ask']
]
const MARK = /【([^】]+)】/g
const CN: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }
const numOf = (s: string | undefined): number => (s ? (/^\d+$/.test(s) ? Number(s) : CN[s] ?? Number.NaN) : Number.NaN)

/** 必须有的段（每位的介绍、剪辑、点评另算）；看点、工具、选手、规则可以不写（不写那个分镜就不出） */
export const EVAL_REQUIRED = ['open', 'source', 'prompt', 'summary', 'verdict', 'ask'] as const
export const EVAL_MARK_CN: Record<string, string> = {
  open: '开场',
  hook: '看点',
  tools: '工具',
  lineup: '选手',
  intro: '介绍',
  rules: '规则',
  source: '原片',
  prompt: '提示词',
  run: '剪辑',
  review: '点评',
  summary: '小结',
  verdict: '颁奖',
  ask: '结尾'
}

export function parseEvalScript(raw: string, n: number): { pieces: EvalPiece[]; problems: string[]; notes: string[] } {
  const problems: string[] = []
  const notes: string[] = []
  const marks: Array<{ at: number; end: number; name: string; nth: number }> = []
  for (const m of raw.matchAll(MARK)) {
    const inner = (m[1] ?? '').trim()
    const hit = NAMES.find(([re]) => re.test(inner))
    const nth = /第\s*([0-9一二两三四五六七八九十]+)\s*位/.exec(inner)?.[1]
    marks.push({ at: m.index ?? 0, end: (m.index ?? 0) + m[0].length, name: hit ? hit[1] : `?${inner}`, nth: numOf(nth) })
  }
  if (!marks.length) return { pieces: [], problems: ['稿子里没有【开场】【介绍 · 第 1 位】这类标记'], notes }
  const pieces: EvalPiece[] = []
  const seen = new Map<string, EvalPiece>()
  const count: Record<string, number> = { intro: 0, run: 0, review: 0 }
  marks.forEach((m, k) => {
    const body = raw.slice(m.end, marks[k + 1]?.at ?? raw.length)
    // 括号里的舞台说明（「（成片原声）」）不念
    const text = body.replace(/[（(][^）)]*(?:原声|不配音|静音|播放|无声|镜头)[^）)]*[）)]/g, '').replace(/\s+/g, ' ').trim()
    if (m.name.startsWith('?')) {
      if (text) notes.push(`【${m.name.slice(1)}】不认识，这段没念`)
      return
    }
    let key: EvalPieceKey
    if (m.name === 'intro' || m.name === 'run' || m.name === 'review') {
      const i = Number.isFinite(m.nth) ? m.nth - 1 : (count[m.name] as number)
      count[m.name] = (count[m.name] as number) + 1
      if (i < 0 || i >= n) {
        notes.push(`【${EVAL_MARK_CN[m.name]} · 第 ${i + 1} 位】：只有 ${n} 位选手，这段没念`)
        return
      }
      key = `${m.name}:${i}` as EvalPieceKey
    } else key = m.name as EvalPieceKey
    if (!text) return
    const prev = seen.get(key)
    if (prev) {
      notes.push(`「${key}」写了两段，后一段接在前一段后面`)
      prev.text = `${prev.text} ${text}`
      return
    }
    const piece = { key, text }
    seen.set(key, piece)
    pieces.push(piece)
  })
  for (const need of EVAL_REQUIRED) if (!seen.has(need)) problems.push(`缺【${EVAL_MARK_CN[need]}】这一段`)
  for (let i = 0; i < n; i += 1) {
    for (const k of ['intro', 'run', 'review'] as const) if (!seen.has(`${k}:${i}`)) problems.push(`缺【${EVAL_MARK_CN[k]} · 第 ${i + 1} 位】`)
  }
  return { pieces, problems, notes }
}

const ORD = ['第一位', '第二位', '第三位', '第四位', '第五位', '第六位', '第七位', '第八位']
const NUM_CN = ['零', '一', '两', '三', '四', '五', '六', '七', '八']
/** 念出来的写法：「1–2 元」念「1 到 2 元」，「1M」念「100 万」 */
const say = (s: string): string => s.replace(/(\d)\s*[–-]\s*(\d)/g, '$1 到 $2').replace(/(\d+(?:\.\d+)?)\s*M\b/g, (_m, v: string) => `${Math.round(Number(v) * 100)} 万`)
/** 分数念法：8 → 8 分，8.5 → 8.5 分 */
export const scoreText = (v: number): string => `${Math.round(v * 10) / 10}`

/** 按眼镜球的打分排名（同分用时短的在前）：返回选手序号 */
export function rankByScore(models: EvalTimingData[], reviews: EvalReview[]): number[] {
  return models
    .map((m, i) => ({ i, s: reviews[i]?.score ?? 0, t: secondsLike(m.time) }))
    .sort((a, b) => b.s - a.s || (Number.isFinite(a.t) && Number.isFinite(b.t) ? a.t - b.t : 0))
    .map((x) => x.i)
}

/** 没给稿子时照数据和眼镜球的打分写一篇 */
export function defaultEvalScript(o: {
  models: EvalTimingData[]
  reviews: EvalReview[]
  topic: string
  duration: string
  aspect: string
  prompt: string
  board: string
  client?: string
  /** 每位自己的提示词（测评目录里每位记的；都一样或没有时按 prompt 念） */
  prompts?: string[]
  /** 主持人的名字（默认小讲师） */
  host?: string
}): string {
  const n = o.models.length
  const nCn = NUM_CN[n] ?? String(n)
  const client = o.client || '豆包电脑版'
  const L: string[] = []
  L.push(`【开场】同一段口播素材，交给${nCn}个 AI，各自用剪辑高手9527 从头剪到尾。我是${o.host || GLASSES_BALL_HOST}，这期 AI 剪辑大测评，我不光看数据，还要亲自给每条片子打分。`)
  L.push('【看点】这期看三件事：谁剪得最快，谁花得最少，还有，谁剪出来的片子我最想直接发出去。')
  L.push(
    client === '豆包电脑版'
      ? '【工具】先认识一下这次的两个工具。剪辑高手9527 是一款 AI 视频剪辑软件，剪辑、字幕、包装都能交给 AI；豆包电脑版是字节跳动的 AI 助手，它通过连接器直接操作剪辑高手9527，还能换不同的大模型来剪。'
      : `【工具】这次的工具是剪辑高手9527，一款 AI 视频剪辑软件；参赛的 AI 都通过${client}来操作它，剪辑、字幕、导出全程自己完成。`
  )
  L.push(`【选手】今天上场的${nCn}位选手：${o.models.map((m) => m.model).join('、')}。`)
  o.models.forEach((m, i) => {
    const who = i === 0 ? '第一位选手' : i === n - 1 ? '最后一位' : ORD[i]
    const params = /未公开|—|^$/.test(m.params) ? '参数量官方没有公开' : `参数量${m.params}`
    const rank = /未收录|—|^$/.test(m.rank) ? `${o.board}上暂时没有收录它` : `在${o.board}上，它排${m.rank}`
    const ctx = /^—?$/.test(m.ctx) ? '' : `上下文长度${say(m.ctx)}，`
    const price = /^—?$/.test(m.priceIn) && /^—?$/.test(m.priceOut) ? '价格官方页上没查到' : `输入每百万 token ${say(m.priceIn)}，输出 ${say(m.priceOut)}`
    L.push(`【介绍 · 第 ${i + 1} 位】${who}来自${m.provider}，用的模型是${m.model}。${params}，${ctx}${price}。${rank}。`)
  })
  L.push('【规则】规则很简单：用时、调用次数、花费，这些看数据，谁也不能瞎说；片子剪得好不好，看我的主观打分，满分十分。')
  L.push(`【原片】这次的考题是一段 ${o.duration} 的${o.aspect}口播，主题是${o.topic}。先看看原片。`)
  const cut = (p: string, max: number): string => (p.length > max ? `${p.slice(0, max - 2)}……` : p)
  const own = (o.prompts ?? []).map((p) => p.trim())
  if (new Set(own.filter(Boolean)).size >= 2) {
    // 每位拿到的提示词不一样（比如一位不指定风格、一位指定风格）：分别念
    const each = o.models.map((m, i) => `${m.model}拿到的是：${cut(own[i] || o.prompt, 40)}`).join('；')
    L.push(`【提示词】这次${nCn}位拿到的提示词不一样。${each}。发送。`)
  } else {
    L.push(`【提示词】${nCn}位选手拿到的是同一句提示词，一个字都不改：${cut(own.find(Boolean) || o.prompt, 60)}发送。`)
  }
  o.models.forEach((m, i) => {
    const lead = i === 0 ? `${m.model}先来。` : i === n - 1 ? `最后是${m.model}。` : `轮到${m.model}。`
    const cost = /免费/.test(m.cost) ? '这次用的是免费额度' : `折合 ${m.cost}`
    const tokens = /—|^$|免费/.test(m.tokens) ? '' : `，用掉 ${m.tokens} 个 token`
    const asks = m.asks > 0 ? `中途停下来问了 ${m.asks} 次。` : ''
    L.push(`【剪辑 · 第 ${i + 1} 位】${lead}它一共用了 ${m.time}，调用工具 ${m.calls} 次${tokens}，${cost}。${asks}来看看它剪出来的片子。`)
    const r = o.reviews[i]
    const given = r && (r.score > 0 || r.verdict || r.good.length || r.bad.length || r.say)
    L.push(`【点评 · 第 ${i + 1} 位】${given ? reviewSpeech(m.model, r) : `${m.model}这条的点评还没写：看过成片后在 reviews 里给分数和点评。`}`)
  })
  const secs = o.models.map((m) => secondsLike(m.time))
  const fastest = secs.reduce((b, v, i) => (Number.isFinite(v) && (b < 0 || v < (secs[b] as number)) ? i : b), -1)
  const slowest = secs.reduce((b, v, i) => (Number.isFinite(v) && (b < 0 || v > (secs[b] as number)) ? i : b), -1)
  const sum: string[] = [`${nCn}位放在一起看数据：`]
  if (fastest >= 0) sum.push(`最快的是${o.models[fastest]?.model}，只用了 ${o.models[fastest]?.time}；`)
  if (slowest >= 0 && slowest !== fastest) sum.push(`最慢的是${o.models[slowest]?.model}，用了 ${o.models[slowest]?.time}。`)
  const asker = o.models.reduce((b, m, i) => (m.asks > (o.models[b]?.asks ?? 0) ? i : b), 0)
  if ((o.models[asker]?.asks ?? 0) > 0) sum.push(`${o.models[asker]?.model}中途停下来问了 ${o.models[asker]?.asks} 次。`)
  sum.push('不过快不等于好，下面是我的打分。')
  L.push(`【小结】${sum.join('')}`)
  const order = rankByScore(o.models, o.reviews)
  const top = order[0] ?? 0
  const parts = order.map((i, k) => `${k === 0 ? '第一名' : k === 1 ? '第二名' : k === 2 ? '第三名' : `第 ${k + 1} 名`}，${o.models[i]?.model}，${scoreText(o.reviews[i]?.score ?? 0)} 分`)
  L.push(`【颁奖】我心里的排名：${parts.join('；')}。${o.models[top]?.model}拿走奖杯，${o.reviews[top]?.verdict || '剪得最合我心意'}。`)
  L.push('【结尾】你同意我的打分吗？你觉得哪一条剪得最好，在评论区打出它的编号。下期还想看哪个模型来比，也可以留言告诉我。')
  return L.join('\n\n')
}

/** 一位的点评稿：reviews 里写了 say 用它，不然按分数 + 优点 + 不足 + 一句话拼 */
export function reviewSpeech(model: string, r: EvalReview): string {
  if (r.say) return r.say
  const good = r.good.length ? `做得好的是${r.good.join('、')}。` : ''
  const bad = r.bad.length ? `不足的是${r.bad.join('、')}。` : ''
  const mood = r.score >= 8.5 ? '这条我很喜欢，' : r.score >= 7 ? '这条还不错，' : r.score >= 5 ? '这条中规中矩，' : '这条我不太满意，'
  return `${mood}${good}${bad}我给${model} ${scoreText(r.score)} 分：${r.verdict || '还有进步空间'}。`
}

export type EvalSegKey =
  | 'open'
  | 'hook'
  | 'tools'
  | 'lineup'
  | 'intro'
  | 'rules'
  | 'source'
  | 'sourcePlay'
  | 'prompt'
  | 'run'
  | 'result'
  | 'review'
  | 'summary'
  | 'wall'
  | 'verdict'
  | 'ask'

/** 一个分镜：t0..t1 是它占的时间（镜头在 t0 前后换过来）；voice = 这段配音从哪一秒开口；play = 原声段（素材从第几秒放） */
export type EvalSeg = {
  k: EvalSegKey
  i: number
  t0: number
  t1: number
  voice?: { key: EvalPieceKey; at: number; dur: number }
  play?: { what: 'source' | 'result'; i: number; from: number }
}

export type EvalLayout = {
  segs: EvalSeg[]
  /** 原声段（配乐在这里静音，角色闭嘴） */
  quiet: Array<[number, number]>
  total: number
}

const r3 = (v: number): number => Math.round(v * 1000) / 1000

/**
 * 排整条片子：配音段 = 镜头先过来（lead 秒）再开口，念完留 tail 秒；原片念完后放 playSec 秒原声；
 * 每位：剪辑过程（配音）→ 成片（整条原声）→ 点评（配音）；小结后轮流回看（每条 turnSec 秒原声）。
 * 没有配音的可选段（看点、工具、选手、规则）不出
 */
export function layoutEval(o: {
  n: number
  voice: Partial<Record<EvalPieceKey, number>>
  resultSec: number[]
  sourceSec: number
  playSec: number
  turnSec: number
  lead?: number
}): EvalLayout {
  const lead = o.lead ?? 0.7
  const tail = 0.45
  const segs: EvalSeg[] = []
  const quiet: Array<[number, number]> = []
  let t = 0
  const voiced = (k: EvalSegKey, key: EvalPieceKey, i = 0, min = 2.6): void => {
    const dur = o.voice[key]
    if (dur === undefined) return
    const t0 = t
    const at = t0 + (segs.length === 0 ? 0.9 : lead)
    const t1 = Math.max(t0 + min, at + dur + tail)
    segs.push({ k, i, t0: r3(t0), t1: r3(t1), voice: { key, at: r3(at), dur: r3(dur) } })
    t = t1
  }
  const played = (k: EvalSegKey, what: 'source' | 'result', i: number, from: number, len: number): void => {
    if (len <= 0.3) return
    const t0 = t
    // 镜头先过来 0.5 秒再出声，放完留 0.4 秒
    const t1 = t0 + len + 0.9
    segs.push({ k, i, t0: r3(t0), t1: r3(t1), play: { what, i, from: r3(from) } })
    quiet.push([r3(t0 + 0.5), r3(t0 + 0.5 + len)])
    t = t1
  }
  voiced('open', 'open', 0, 4.5)
  voiced('hook', 'hook')
  voiced('tools', 'tools')
  voiced('lineup', 'lineup', 0, 2.2 + o.n * 0.5)
  for (let i = 0; i < o.n; i += 1) voiced('intro', `intro:${i}`, i, 4)
  voiced('rules', 'rules')
  voiced('source', 'source')
  played('sourcePlay', 'source', 0, 0, Math.max(0, Math.min(o.playSec, o.sourceSec || o.playSec)))
  voiced('prompt', 'prompt', 0, 4)
  for (let i = 0; i < o.n; i += 1) {
    voiced('run', `run:${i}`, i, 5)
    played('result', 'result', i, 0, o.resultSec[i] ?? 0)
    voiced('review', `review:${i}`, i, 4.5)
  }
  voiced('summary', 'summary', 0, 4.5 + o.n * 0.6)
  // 轮流回看：每条从中间偏前那一段放 turnSec 秒
  {
    const t0 = t
    for (let i = 0; i < o.n; i += 1) {
      const len = Math.min(o.turnSec, Math.max(0.5, (o.resultSec[i] ?? 0) - 0.5))
      const from = Math.max(0, Math.min((o.resultSec[i] ?? 0) * 0.3, (o.resultSec[i] ?? 0) - len))
      const a = t + (i === 0 ? 0.5 : 0)
      segs.push({ k: 'wall', i, t0: r3(i === 0 ? t0 : t), t1: r3(a + len + (i === o.n - 1 ? 0.5 : 0)), play: { what: 'result', i, from: r3(from) } })
      quiet.push([r3(a), r3(a + len)])
      t = a + len + (i === o.n - 1 ? 0.5 : 0)
    }
  }
  voiced('verdict', 'verdict', 0, 6)
  voiced('ask', 'ask', 0, 4.5)
  t += 1.2
  return { segs, quiet, total: r3(t) }
}
