/**
 * 写稿资料库（这次对话里查过、读过的所有资料）+ 稿子的事实核对。
 *
 * ## 为什么要它
 *
 * 以前写稿流程里「列事实表」「每个数字都要有出处」只是提示词里的一句话：模型查完资料，
 * 写的时候照样会顺手补一个记忆里的数字、把「约 30%」写成「35%」、给一句自己编的话加上引号 ——
 * 没有任何东西会发现。这里把查到的资料**按编号存下来**（S1、S2…），写完的稿子逐句拿去对：
 *
 * - 稿子里的**数字**（百分比、倍数、金额、人数、年份…）在哪份资料里出现过？一份都没有 → 报出来；
 * - 句末标了 [S3]，S3 里却没有这个数字 → 引用标错了（常见：数字其实在 S5 里）；
 * - 加了引号的**原话**在资料里找不到 → 要么是转述（去掉引号），要么是编的；
 * - 「研究显示 / 数据表明 / 专家指出」这类说法没标出处 → 提示可能出自哪份资料。
 *
 * 这是机械比对，判不了「理解对没对」，但能把最常见的两种毛病（凭记忆补数字、编引语）抓出来。
 * 思路来自 STORM / GPT Researcher 这类「先检索、带引用写作」的开源研究代理：资料先成库、写作只引用库里的东西。
 *
 * 正文和字幕只在内存里、不落盘 —— 和 researchTools 的合规约定一致。编号和元信息（标题、地址、媒体、日期）
 * 随工程保存（exportLedger / restoreLedger），重开工程后 [S3] 还对得上、编号接着往后数。
 */
/** 和 researchTools.normalizeForCompare 同一个口径（这里单写一份，免得两个文件互相 import） */
function normalizeForCompare(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

export type LedgerKind = '百科' | '学术文献' | '新闻报道' | '网页' | '统计 / 数据' | '公众号文章' | '书籍' | '视频' | '同题材参考视频' | '用户资料'

export type LedgerSource = {
  /** S1、S2…（这次运行里稳定不变） */
  id: string
  kind: LedgerKind
  title: string
  url: string
  outlet: string
  author?: string
  published?: string
  /** 能拿来核对的全部文字：摘要 + 正文 / 字幕 / 书里的片段（只在本地核对用，不整段发给模型） */
  text: string
  /** fulltext = 读过正文 / 字幕；snippet = 只有搜索摘要（细节别替它脑补） */
  depth: 'snippet' | 'fulltext'
  addedAt: number
  /**
   * 这份是重开工程时从存档里还原的：只有编号、标题、地址，正文没随工程保存（版权材料不落盘）。
   * 核对数字前要 read_article 重读；再登记同一个地址会补回正文、去掉这个标记。
   */
  bodyDropped?: boolean
}

const MAX_SOURCES = 300
const MAX_TEXT = 60_000

const byKey = new Map<string, LedgerSource>()
const byId = new Map<string, LedgerSource>()
let nextId = 1

function keyOf(url: string, title: string): string {
  const clean = url.trim().replace(/#.*$/, '').replace(/[?&](utm_[^=&]+|spm|from|share_source|vd_source)=[^&]*/gi, '').replace(/\/$/, '').toLowerCase()
  return clean || `title:${normalizeForCompare(title)}`
}

/**
 * 登记一份资料（同一个网址再登记就合并：补正文、升级成 fulltext，编号不变）。
 * aliases：同一篇的别的地址（搜索结果给的跳转链接 vs 读正文时落到的原文地址）。
 */
export function registerSource(input: {
  kind: LedgerKind
  title: string
  url: string
  outlet?: string
  author?: string
  published?: string
  text?: string
  depth?: 'snippet' | 'fulltext'
  aliases?: string[]
}): LedgerSource {
  const keys = [keyOf(input.url, input.title), ...(input.aliases ?? []).filter(Boolean).map((url) => keyOf(url, input.title))]
  const existing = keys.map((key) => byKey.get(key)).find((item): item is LedgerSource => Boolean(item))
  const text = String(input.text ?? '').trim()
  if (existing) {
    if (text && !existing.text.includes(text.slice(0, 200))) existing.text = `${existing.text}\n${text}`.slice(0, MAX_TEXT)
    // 重开工程后只剩元信息的那份：重读之后正文又有了
    if (text && existing.bodyDropped) delete existing.bodyDropped
    if (input.depth === 'fulltext') existing.depth = 'fulltext'
    if (!existing.published && input.published) existing.published = input.published
    if (!existing.author && input.author) existing.author = input.author
    // 读正文时拿到的是原文地址（跳转链接换成了真地址）：引用写真地址
    if (input.depth === 'fulltext' && /^https?:\/\//i.test(input.url) && !/sogou\.com\/link|so\.com\/link|bing\.com\/ck/i.test(input.url)) existing.url = input.url
    for (const key of keys) byKey.set(key, existing)
    return existing
  }
  const source: LedgerSource = {
    id: `S${nextId}`,
    kind: input.kind,
    title: input.title.trim() || input.url,
    url: input.url,
    outlet: input.outlet?.trim() || hostOf(input.url),
    ...(input.author ? { author: input.author } : {}),
    ...(input.published ? { published: input.published } : {}),
    text: text.slice(0, MAX_TEXT),
    depth: input.depth ?? 'snippet',
    addedAt: Date.now()
  }
  nextId += 1
  for (const key of keys) byKey.set(key, source)
  byId.set(source.id, source)
  // 太多了丢最早的（编号不回收，免得旧稿子里的 [S3] 指到别的资料上）
  if (byId.size > MAX_SOURCES) {
    const oldest = [...byId.values()].sort((a, b) => a.addedAt - b.addedAt)[0]
    if (oldest) {
      byId.delete(oldest.id)
      for (const [key, value] of byKey) if (value === oldest) byKey.delete(key)
    }
  }
  return source
}

export function sourceById(id: string): LedgerSource | undefined {
  return byId.get(id.trim().toUpperCase())
}

export function listSources(): LedgerSource[] {
  return [...byId.values()].sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)))
}

export function clearSources(): number {
  const count = byId.size
  byId.clear()
  byKey.clear()
  return count
}

/**
 * 随工程保存的资料库：编号、标题、地址、媒体、作者、日期 —— **不存正文**。
 *
 * 文章正文、视频字幕只进上下文供分析、不落盘（researchTools 的合规约定，版权材料）。
 * 存元信息是为了：重开工程后对话里的 [S3] 还能对上是哪份资料（出处卡、简介按它写），
 * 新查的资料接着往后编号，不会顶掉老编号。正文没了的资料标 bodyDropped，核对时按「要重读」报，不误报成「编的」。
 */
export function exportLedger(): { nextId: number; sources: LedgerSource[] } | undefined {
  const list = listSources()
  if (!list.length) return undefined
  return { nextId, sources: list.map((source) => ({ ...source, text: '', bodyDropped: true })) }
}

/** 打开工程时换成存档里的资料库（没有就清空：别的工程查的资料和编号不该带过来）。返回还原的份数 */
export function restoreLedger(raw: unknown): number {
  clearSources()
  const record = raw && typeof raw === 'object' ? (raw as { nextId?: unknown; sources?: unknown }) : null
  let maxId = 0
  for (const item of Array.isArray(record?.sources) ? record.sources : []) {
    if (!item || typeof item !== 'object') continue
    const source = item as Partial<LedgerSource>
    if (typeof source.id !== 'string' || !/^S\d+$/.test(source.id) || typeof source.url !== 'string' || typeof source.title !== 'string') continue
    const restored: LedgerSource = {
      id: source.id,
      kind: (source.kind ?? '网页') as LedgerKind,
      title: source.title,
      url: source.url,
      outlet: typeof source.outlet === 'string' ? source.outlet : hostOf(source.url),
      ...(typeof source.author === 'string' ? { author: source.author } : {}),
      ...(typeof source.published === 'string' ? { published: source.published } : {}),
      text: '',
      depth: source.depth === 'fulltext' ? 'fulltext' : 'snippet',
      addedAt: typeof source.addedAt === 'number' ? source.addedAt : Date.now(),
      bodyDropped: true
    }
    byId.set(restored.id, restored)
    byKey.set(keyOf(restored.url, restored.title), restored)
    maxId = Math.max(maxId, Number(restored.id.slice(1)))
  }
  // 编号接着往后数，不回收（旧稿子里的 [S3] 不能指到别的资料上）
  nextId = Math.max(maxId + 1, typeof record?.nextId === 'number' && record.nextId > 0 ? Math.floor(record.nextId) : 1)
  if (!byId.size) nextId = 1
  return byId.size
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

/**
 * 参考资料一行（视频简介 / 片尾出处可以直接用）。
 * 公众号经搜狗跳转来的地址带临时签名（几个小时后就打不开），不写进简介：写标题 + 公众号名，读者在微信里一搜就到。
 */
export function citeLine(source: LedgerSource): string {
  const parts = [source.title, source.author, source.outlet, source.published?.slice(0, 10)].filter((part): part is string => Boolean(part && part.trim()))
  const temporary = /mp\.weixin\.qq\.com\/s\?.*(?:signature|timestamp)=/i.test(source.url)
  const tail = !source.url || /^user-material:/.test(source.url) ? '' : temporary ? '（公众号文章，在微信里搜标题）' : ` ${source.url}`
  return `[${source.id}] ${[...new Set(parts)].join('，')}${tail}`
}

// ---------------------------------------------------------------------------
// 要点摘录（research_brief 用）：从一份资料里挑出和问题最相关、最有信息量的几句
// ---------------------------------------------------------------------------

/** 两字片段（中文）+ 英文单词：和联网素材那边的相关度口径一样粗，但够用 */
export function termsOf(text: string): string[] {
  const out: string[] = []
  for (const word of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (!word) continue
    const han = word.replace(/[^\u3400-\u9fff]/g, '')
    if (han.length >= 2) {
      if (han.length <= 3) out.push(han)
      for (let i = 0; i + 2 <= han.length; i += 1) out.push(han.slice(i, i + 2))
    }
    const latin = word.replace(/[\u3400-\u9fff]/g, '')
    if (latin.length >= 3 && !/^\d+$/.test(latin)) out.push(latin)
  }
  const STOP = new Set(['什么', '怎么', '为什么', '如何', '多少', '哪些', '是否', '有没', '没有', '可以', '这个', '那个', '一个', 'the', 'and', 'for', 'with', 'what', 'how', 'why', 'does'])
  return [...new Set(out)].filter((term) => !STOP.has(term)).slice(0, 24)
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .split(/(?<=[。！？!?；;])|\n+|(?<=[.!?])\s+(?=[A-Z0-9“"])/)
    .map((item) => item.replace(/\s+/g, ' ').trim())
    .filter((item) => item.length >= 8)
}

const HAS_FIGURE = /\d|[一二三四五六七八九十百千万亿两]+(?:倍|成|万|亿|%|个百分点)|百分之/

/** 一份资料里和问题最相关的几句（命中关键词多、带数字的优先），每句最多 maxLen 字 */
export function pickEvidence(text: string, question: string, count = 2, maxLen = 160): string[] {
  const terms = termsOf(question)
  if (!text.trim()) return []
  const scored = splitSentences(text)
    .slice(0, 800)
    // 参考文献列表、版权声明这类行关键词多、数字多，但不是内容（实测会被当成「要点」挑出来）
    .filter((sentence) => !/^\s*\[\d+\]|\[[JDMCNRSP]\]|\bet al\.?|\bdoi:|ISSN|ISBN|^\s*(?:参考文献|References|版权所有|Copyright)/i.test(sentence))
    .map((sentence, index) => {
      const lower = sentence.toLowerCase()
      const hits = terms.filter((term) => lower.includes(term)).length
      const figure = HAS_FIGURE.test(sentence) ? 0.8 : 0
      // 太短的句子信息少、太长的多半是没断开的段落
      const len = sentence.length < 16 ? -0.6 : sentence.length > 260 ? -0.3 : 0
      return { sentence, index, score: hits + figure + len }
    })
    .filter((entry) => entry.score > 0.5)
    .sort((a, b) => b.score - a.score || a.index - b.index)
  const out: string[] = []
  for (const entry of scored) {
    const clip = entry.sentence.length > maxLen ? `${entry.sentence.slice(0, maxLen)}…` : entry.sentence
    if (out.some((item) => item.slice(0, 30) === clip.slice(0, 30))) continue
    out.push(clip)
    if (out.length >= count) break
  }
  return out
}

// ---------------------------------------------------------------------------
// 数字的识别和归一
// ---------------------------------------------------------------------------

export type FigureUnit = 'percent' | 'times' | 'year' | 'plain'

/**
 * 一个数字。step = 这个写法的精度（「16.4%」是 0.1，「1.5 万」是 1000，「四成」是 10 个百分点）：
 * 稿子里的数是资料里的数四舍五入来的就算对得上（16.43% 写成 16.4%、15,234 写成 1.5 万）。
 */
export type Figure = { value: number; unit: FigureUnit; raw: string; approx: boolean; index: number; step: number }

const CN_DIGIT: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
const CN_UNIT: Record<string, number> = { 十: 10, 百: 100, 千: 1000 }

/** 「三千五百」「一万五」「十六」「二〇一九」→ 数字；认不出返回 NaN */
export function cnToNumber(text: string): number {
  if (!text) return Number.NaN
  // 年份 / 编号式写法：二〇一九、一九四五
  if (/^[零〇一二三四五六七八九]{3,}$/.test(text)) return Number([...text].map((ch) => CN_DIGIT[ch]).join(''))
  // 分三级累计：亿以上 / 万级 / 千百十个（「一亿二千万」= 1 亿 + 2000 万，万只乘它自己那一级）
  let yi = 0
  let wan = 0
  let section = 0
  let digit = -1
  let lastUnit = 1
  for (const ch of text) {
    if (ch === '零' || ch === '〇') {
      // 「一百零五」：零后面的数字是个位
      digit = -1
      lastUnit = 10
    } else if (ch in CN_DIGIT) {
      digit = CN_DIGIT[ch] ?? 0
    } else if (ch in CN_UNIT) {
      const unit = CN_UNIT[ch] ?? 1
      section += (digit < 0 ? 1 : digit) * unit
      digit = -1
      lastUnit = unit
    } else if (ch === '万') {
      section += digit > 0 ? digit : 0
      wan += section * 1e4
      section = 0
      digit = -1
      lastUnit = 1e4
    } else if (ch === '亿') {
      section += digit > 0 ? digit : 0
      yi = (yi + wan + section) * 1e8
      wan = 0
      section = 0
      digit = -1
      lastUnit = 1e8
    } else return Number.NaN
  }
  // 「一万五」= 15000、「三千五」= 3500：末尾单独一个数字按上一位单位的十分之一算
  if (digit >= 0) section += lastUnit >= 10 ? digit * (lastUnit / 10) : digit
  return yi + wan + section
}

const APPROX_BEFORE = /(约|大约|大概|近|将近|接近|超过|超|逾|多达|高达|至少|不到|不足|少于|上下|左右|约莫|around|about|nearly|almost|over|more than|less than|roughly|approximately)\s*$/i
const APPROX_AFTER = /^\s*(多|余|左右|上下|出头|以上|以下|来|plus|\+)/i

/** 一段文字里的数字（阿拉伯数字 + 常见中文数字写法），带单位类别 */
export function figuresOf(text: string): Figure[] {
  const out: Figure[] = []
  const src = text.replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0)).replace(/％/g, '%').replace(/，(?=\d{3}(?!\d))/g, ',')
  const push = (value: number, unit: FigureUnit, raw: string, index: number, step = 1): void => {
    if (!Number.isFinite(value)) return
    const before = src.slice(Math.max(0, index - 6), index)
    const after = src.slice(index + raw.length, index + raw.length + 4)
    out.push({ value, unit, raw, approx: APPROX_BEFORE.test(before) || APPROX_AFTER.test(after), index, step })
  }
  // 阿拉伯数字：1,234.5 / 3.2万 / 45% / 2.5倍 / 2019年
  for (const hit of src.matchAll(/(?<![\w.])(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s*(%|percent|个百分点|万亿|亿|万|千|倍|年|成)?/gi)) {
    const whole = (hit[1] ?? '').replace(/,/g, '')
    let value = Number(`${whole}${hit[2] ? `.${hit[2]}` : ''}`)
    let step = 10 ** -(hit[2]?.length ?? 0)
    const suffix = (hit[3] ?? '').toLowerCase()
    let unit: FigureUnit = 'plain'
    const scale = (factor: number): void => {
      value *= factor
      step *= factor
    }
    if (suffix === '%' || suffix === 'percent' || suffix === '个百分点') unit = 'percent'
    else if (suffix === '成') {
      unit = 'percent'
      scale(10)
    } else if (suffix === '倍') unit = 'times'
    else if (suffix === '万亿') scale(1e12)
    else if (suffix === '亿') scale(1e8)
    else if (suffix === '万') scale(1e4)
    else if (suffix === '千') scale(1e3)
    else if (suffix === '年' && value >= 1000 && value <= 2100) unit = 'year'
    push(value, unit, hit[0], hit.index ?? 0, step)
  }
  // 百分之三十五 / 百分之3.5
  for (const hit of src.matchAll(/百分之([零〇一二两三四五六七八九十百]+|\d+(?:\.\d+)?)/g)) {
    const body = hit[1] ?? ''
    const decimals = /\.(\d+)/.exec(body)?.[1]?.length ?? 0
    push(/\d/.test(body) ? Number(body) : cnToNumber(body), 'percent', hit[0], hit.index ?? 0, 10 ** -decimals)
  }
  // 中文数字 + 单位：三成 / 两倍 / 三千人 / 一万五千元 / 二〇一九年
  for (const hit of src.matchAll(/(?<![零〇一二两三四五六七八九十百千万亿])([零〇一二两三四五六七八九十百千万亿]{1,10})(成|倍|年|万|亿|人|元|美元|块|岁|天|小时|分钟|公斤|斤|克|千卡|大卡|次|项|篇|例|名|家|个|种)/g)) {
    const body = hit[1] ?? ''
    const suffix = hit[2] ?? ''
    // 「一个」「一种」「一次」「两个」这类是量词用法，不是要核对的数字
    if (/^[一两二三四五六七八九]$/.test(body) && /^(个|种|次|项|篇|名|家|天|年|人|块|元|岁)$/.test(suffix)) continue
    let value = cnToNumber(body)
    // 「十年」「三十天」「二十岁」这类用中文写的时长 / 年龄多半是口语，不当成要核对的数据（阿拉伯数字写的照样核）
    if (/^(年|天|小时|分钟|岁|个|种|次)$/.test(suffix) && value < 100 && !(suffix === '年' && value >= 1000)) continue
    let unit: FigureUnit = 'plain'
    let step = 1
    if (suffix === '成') {
      // 「四成」是按十个百分点取整的说法
      unit = 'percent'
      value *= 10
      step = 10
    } else if (suffix === '倍') unit = 'times'
    else if (suffix === '万') value *= 1e4
    else if (suffix === '亿') value *= 1e8
    else if (suffix === '年' && value >= 1000 && value <= 2100) unit = 'year'
    push(value, unit, hit[0], hit.index ?? 0, step)
  }
  return out
}

/** 数字后面紧跟着计量单位（「5 斤」「3 小时」「8 元」）：这种 1–9 的整数也是要核对的数据 */
const MEASURE_AFTER = /^\s*(?:斤|公斤|千克|kg|克|g\b|毫克|mg|元|块|美元|欧元|日元|英镑|小时|分钟|秒|天|周|个月|岁|cm|厘米|毫米|米|公里|km|度|℃|千卡|大卡|卡路里|kcal|升|毫升|ml|吨|亩|平方米|倍)/i

/**
 * 稿子里哪些数字值得核对：
 * - 百分比、倍数、年份、带小数的、≥ 10 的数都核；
 * - 1–9 的整数不核（「三个方法」「第二点」「两种人」）；
 * - 16:8 这种比例当成一个整体核。
 */
export function checkableFigures(sentence: string): Figure[] {
  return figuresOf(sentence).filter((figure) => {
    if (figure.unit === 'percent' || figure.unit === 'times' || figure.unit === 'year') return true
    if (!Number.isInteger(figure.value)) return true
    if (/^第/.test(sentence.slice(Math.max(0, figure.index - 1), figure.index))) return false
    if (figure.value >= 10) return true
    // 1–9 的整数：后面跟着计量单位的才核（「多减 5 斤」要核，「三个方法」不核）
    return /\d/.test(figure.raw) && MEASURE_AFTER.test(sentence.slice(figure.index + figure.raw.length, figure.index + figure.raw.length + 6))
  })
}

/**
 * 资料里有没有这个数。百分比只认百分比；
 * 允许的误差 = 稿子里这个写法的精度的一半（四舍五入来的就算对得上），说了「约 / 近 / 超过」再放宽到 ±6%。
 */
export function figureMatches(claim: Figure, candidates: Figure[]): boolean {
  return candidates.some((item) => {
    if (claim.unit === 'percent' && item.unit !== 'percent') return false
    if (claim.unit !== 'percent' && item.unit === 'percent') return false
    if (claim.value === item.value) return true
    /**
     * 四舍五入的余量只给「写法本身就是取整」的：带小数的（16.4%）和带量级的（1.5 万、四成）。
     * 普通整数不给 —— 不然「8 斤」会对上「7.6 公斤」（单位不同，程序又分不出来）。
     */
    const rounding = claim.step === 1 ? 0 : claim.step / 2
    const relative = (claim.approx || item.approx ? 0.06 : 0.0005) * Math.abs(item.value)
    return Math.abs(claim.value - item.value) <= Math.max(rounding, relative) + 1e-9
  })
}

/** 16:8、5:2 这种比例（断食、配比、比分） */
function ratiosOf(text: string): string[] {
  return [...text.matchAll(/(\d{1,3})\s*(?::|：|比|\/)\s*(\d{1,3})(?!\d)/g)].map((hit) => `${hit[1]}:${hit[2]}`)
}

// ---------------------------------------------------------------------------
// 核对
// ---------------------------------------------------------------------------

export type FactCheckIssue = { 句子: string; 问题: string; 内容?: string; 可能出自?: string[] }

export type FactCheckReport = {
  sentences: number
  checked: number
  unsupported: FactCheckIssue[]
  miscited: FactCheckIssue[]
  quotes: FactCheckIssue[]
  uncitedClaims: FactCheckIssue[]
  supported: Array<{ 内容: string; 出处: string[] }>
  cited: string[]
  weakOnly: Array<{ 内容: string; 出处: string[] }>
}

/** 句子里标的出处：[S3]、【S3】、（S3、S5）、[S3,S5] */
export function citationsOf(sentence: string): string[] {
  const out: string[] = []
  for (const group of sentence.matchAll(/[[【（(]\s*(S\d{1,3}(?:\s*[,，、;；]\s*S?\d{1,3})*)\s*[\]】）)]/gi)) {
    for (const id of (group[1] ?? '').split(/[,，、;；]/)) {
      const n = /\d{1,3}/.exec(id)?.[0]
      if (n) out.push(`S${Number(n)}`)
    }
  }
  return [...new Set(out)]
}

const ATTRIBUTION = /(研究|调查|数据|报告|统计|实验|论文|试验|专家|科学家|医生|学者|报道|官方|机构|权威|哈佛|斯坦福|世卫|WHO|国家统计局)(?:[^，。！？]{0,12})(显示|表明|发现|指出|证实|证明|认为|称|建议|提示|统计)/i

/** 「研究显示…」这句话可能出自哪几份资料（按关键词重合粗排，给模型一个去确认的方向） */
function likelySources(sentence: string, pool: LedgerSource[]): string[] {
  const terms = termsOf(sentence)
  if (terms.length < 2) return []
  return pool
    .map((source) => {
      const text = `${source.title}\n${source.text}`.toLowerCase()
      return { id: source.id, score: terms.filter((term) => text.includes(term)).length / terms.length }
    })
    .filter((entry) => entry.score >= 0.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((entry) => entry.id)
}

/**
 * 逐句核对稿子：数字、引号里的原话、「研究显示」这类说法。
 * pool 是资料库里的资料（调用方会先把用户这次额外给的材料登记成「用户资料」，那些也算出处）。
 */
export function factCheck(draft: string, pool: LedgerSource[]): FactCheckReport {
  const figuresBySource = new Map<string, Figure[]>()
  const ratiosBySource = new Map<string, Set<string>>()
  const normBySource = new Map<string, string>()
  for (const source of pool) {
    const text = `${source.title}\n${source.text}`
    figuresBySource.set(source.id, figuresOf(text))
    ratiosBySource.set(source.id, new Set(ratiosOf(text)))
    normBySource.set(source.id, normalizeForCompare(text))
  }
  const report: FactCheckReport = { sentences: 0, checked: 0, unsupported: [], miscited: [], quotes: [], uncitedClaims: [], supported: [], cited: [], weakOnly: [] }
  const cited = new Set<string>()
  const cut = (text: string, max = 90): string => (text.length > max ? `${text.slice(0, max)}…` : text)
  const weakKinds = new Set<LedgerKind>(['同题材参考视频'])
  const stripMarks = (text: string): string => text.replace(/[[【（(]\s*S\d{1,3}(?:\s*[,，、;；]\s*S?\d{1,3})*\s*[\]】）)]/gi, '')
  for (const sentence of splitSentences(draft)) {
    report.sentences += 1
    const refs = citationsOf(sentence)
    for (const ref of refs) cited.add(ref)
    const plain = stripMarks(sentence)
    let sentenceSupported = false
    /**
     * ① 数字：按分句对编号。「近 3000 人的研究 [S1]，多减了 1.8 公斤 [S2]」里 1.8 归 S2 管，不能因为整句里有 S1 就算对。
     * 分句自己没标编号时，用后面最近一个标了编号的分句的（编号常常写在句末），再没有就用前面的。
     */
    const clauses = sentence.split(/(?<=[，,；;：:])/).map((text) => ({ text, refs: citationsOf(text) }))
    clauses.forEach((clause, index) => {
      const after = clauses.slice(index + 1).find((item) => item.refs.length)?.refs
      const before = [...clauses.slice(0, index)].reverse().find((item) => item.refs.length)?.refs
      const clauseRefs = clause.refs.length ? clause.refs : (after ?? before ?? [])
      for (const figure of checkableFigures(stripMarks(clause.text))) {
        report.checked += 1
        const hits = pool.filter((source) => figureMatches(figure, figuresBySource.get(source.id) ?? [])).map((source) => source.id)
        if (!hits.length) {
          // 标的出处是重开工程前查的、正文没随工程保存：对不上是因为手里没正文，不是编的
          const dropped = clauseRefs.filter((ref) => pool.find((source) => source.id === ref)?.bodyDropped)
          report.unsupported.push({
            句子: cut(plain),
            内容: figure.raw.trim(),
            问题: dropped.length
              ? `标的 ${dropped.join('、')} 是重开工程前查的资料，正文没随工程保存（版权材料不落盘）：先 read_article 重读再核对`
              : '这个数字在查过的资料里一份都没出现过（凭记忆写的？换算过的？）'
          })
          continue
        }
        sentenceSupported = true
        const strong = hits.filter((id) => !weakKinds.has(pool.find((source) => source.id === id)?.kind ?? '用户资料'))
        if (!strong.length) report.weakOnly.push({ 内容: figure.raw.trim(), 出处: hits.slice(0, 3) })
        if (clauseRefs.length && !clauseRefs.some((ref) => hits.includes(ref))) {
          report.miscited.push({
            句子: cut(plain),
            内容: figure.raw.trim(),
            问题: `标的是 ${clauseRefs.join('、')}，但这个数字出现在 ${hits.slice(0, 3).join('、')}`,
            可能出自: hits.slice(0, 3)
          })
        } else report.supported.push({ 内容: figure.raw.trim(), 出处: hits.slice(0, 3) })
      }
    })
    // ② 比例（16:8 这类）
    for (const ratio of ratiosOf(plain)) {
      report.checked += 1
      const hits = pool.filter((source) => ratiosBySource.get(source.id)?.has(ratio)).map((source) => source.id)
      if (hits.length) {
        sentenceSupported = true
        report.supported.push({ 内容: ratio, 出处: hits.slice(0, 3) })
      } else report.unsupported.push({ 句子: cut(plain), 内容: ratio, 问题: '这个比例在资料里没出现过' })
    }
    // ③ 引号里的原话（8 个字以上才算引语）
    for (const hit of plain.matchAll(/[“"「『]([^”"」』]{8,200})[”"」』]/g)) {
      const quote = normalizeForCompare(hit[1] ?? '')
      if (quote.length < 8) continue
      report.checked += 1
      const exact = pool.filter((source) => (normBySource.get(source.id) ?? '').includes(quote)).map((source) => source.id)
      if (exact.length) {
        sentenceSupported = true
        report.supported.push({ 内容: cut(`「${hit[1]}」`, 40), 出处: exact.slice(0, 3) })
      } else {
        report.quotes.push({
          句子: cut(plain),
          内容: cut(hit[1] ?? '', 60),
          问题: '加了引号，但资料里找不到这句原话：是转述就去掉引号写成「某某认为…」，找不到出处就删掉',
          可能出自: likelySources(hit[1] ?? '', pool)
        })
      }
    }
    // ④ 「研究显示 / 数据表明」却没标出处、也没有能对上的数字
    if (ATTRIBUTION.test(plain) && !refs.length && !sentenceSupported) {
      report.uncitedClaims.push({ 句子: cut(plain), 问题: '说了「研究 / 数据 / 专家…」，但没标出处', 可能出自: likelySources(plain, pool) })
    }
  }
  report.cited = [...cited]
  return report
}
