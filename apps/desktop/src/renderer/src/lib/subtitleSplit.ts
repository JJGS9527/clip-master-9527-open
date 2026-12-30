/**
 * 字幕断句：把转写（或一段文案）切成一条条字幕，每条 5–11 个字，**不把词切开**。
 *
 * ## 旧做法的问题
 *
 * 旧的 `groupTranscriptPhrases` 是「逐个 ASR 词累加，字数 ≥ 14 或停顿 ≥ 280ms 就断」：
 * - 中文 ASR 的「词」经常就是单字，于是按字数硬切会把「粉底液」切成「粉底｜液」、
 *   把「不是皮肤的问题」切成「不是皮肤的问｜题」；
 * - 14 字在竖屏里放不下一行，渲染时自动折成两行，每行再各画一块底色（两条条带叠在一起）；
 * - 一个停顿就断，会出现只有「对」「然后」一两个字的碎字幕。
 *
 * ## 现在的做法
 *
 * 1. 按标点和长停顿切成「分句」—— 这是最自然的断点，标点本身不上屏；
 * 2. 分句内用 `Intl.Segmenter`（ICU 的中文词典分词）切词，再把「的/了/吗/呢…」
 *    这类虚词粘回前一个词、把「3 + 步」这类数量词粘在一起 —— 保证行首不会是虚词、
 *    数字和量词不会被拆开；
 * 3. 每个分句用动态规划在**词边界**上断行：每行不超过 maxChars，尽量不短于 minChars，
 *    并且各行长度尽量均匀（14 个字切成 7+7，而不是 11+3）；
 * 4. 最后把仍然太短的碎句和相邻句合并（合并后不超上限、中间停顿不长才合）。
 *
 * 字数按显示宽度算：汉字 1，英文字母/数字 0.55 —— 英文单词不会被拆开，
 * 也不会因为一个长单词就被当成十几个字。
 */

export const SUBTITLE_MIN_CHARS = 5
export const SUBTITLE_MAX_CHARS = 11

/** 和 project-schema 的 TranscriptWord 同形，这里不引包，保持纯函数好测 */
export type SplitWord = { word: string; startMs: number; endMs: number }

export type SubtitleCue = { text: string; startMs: number; endMs: number }

export type SubtitleSplitOptions = {
  minChars?: number
  maxChars?: number
  /** 超过这个停顿（毫秒）视为分句边界。默认 360ms */
  pauseMs?: number
  /** 两条碎句中间停顿超过它就不合并。默认 800ms */
  mergeGapMs?: number
  /**
   * 识别器自己给的分句边界：每一句的开始时间（毫秒，和词同一个时间轴）。
   *
   * whisper 的词级输出没有标点，停顿也短（这条口播句间停顿 210–320ms，够不上 360ms），
   * 只按标点和停顿切的话整段几十个字是一个「分句」，断行只能按字数硬凑：
   * 「播放量还是三位｜数别急着怪平台」「全是现成的选题第二｜学会抄作业你领域」。
   * 而它的分句（segments）恰好是一句一句的：「你是不是发了几十条视频」「别急着怪平台」「第一」「别自嗨」。
   * 带标点的输入（按文案对齐过的配音）不用它，标点更准。
   */
  breaksMs?: number[]
}

/**
 * 句末标点：字幕**绝不**跨过它合并。
 *
 * 以前句号和逗号一视同仁，碎句合并时会跨句拼接 ——「在狱中写下《我的奋斗》。1929 年的大萧条……」
 * 出来一条「斗 1929年的大萧条」，「……无条件投降。一个落榜的画家……」出来「投降 一个落榜的画家」。
 */
const SENTENCE_PUNCT = /[。！？!?；;…\n\r]/
/** 句中停顿：可以在这里断，句内的碎片也可以跨过它合并 */
const CLAUSE_PUNCT = /[，、,：:~～\t]/
/**
 * 其它不上屏的符号（引号、括号、破折号）：去掉但不强制断句。
 * 书名号《》和外国人名的间隔号「·」要上屏（「《我的奋斗》」「阿道夫·希特勒」），不在这里。
 */
const DROP_PUNCT = /[“”"'‘’「」『』〈〉（）()【】\[\]—–\-]/
const CJK = /[\u3400-\u9fff\uf900-\ufaff]/
/** 上屏但必须和后一个词连着的符号（左书名号） */
const OPEN_MARK = /^[《]+$/
/** 上屏但必须和前一个词连着的符号（右书名号） */
const CLOSE_MARK = /^[》]+$/
/** 两边都连着的符号（间隔号） */
const JOIN_MARK = /^[·•・]+$/
/** 不念出来的符号（对齐文案和转写时跳过它们）：所有标点 + 上屏的书名号 / 间隔号 */
const SILENT_MARK = /[。！？!?；;…\n\r，、,：:~～\t.“”"'‘’「」『』〈〉（）()【】\[\]—–\-《》·•・]/
/** 中文数字：一串数字不拆开（「数千万」「六百万」「第二次」） */
const CN_NUMERAL = /[零〇一二两三四五六七八九十百千万亿兆数几]/
/**
 * 粘到**后一个**词上的单字虚词：介词、连词、副词。断行落在它们后面就成了「第二次世界大战在｜欧洲全面爆发」。
 */
const FORWARD_PARTICLES = new Set([
  '在', '从', '把', '被', '对', '向', '给', '和', '与', '将', '于', '跟', '让', '为', '由', '以', '及', '或', '并',
  '而', '但', '却', '就', '才', '都', '也', '又', '还', '再', '已', '曾', '因', '若', '比', '自', '至', '到',
  // 数量前缀：「约｜六百万」「近｜百年」拆开读起来像两件事
  '约', '近', '超', '逾', '共', '仅', '达', '每', '各'
])
/**
 * 引出下一句的词（序号、顺序、转折、提示）：单独成句时只和**后一句**合，断行也不留在行尾。
 * 「第二，学会抄作业」读作一句；拼到前面就成了「全是现成的选题 第二」。
 */
const LEAD_IN =
  /^(第[一二三四五六七八九十百千0-9]+(步|点|个|条|招|种|次|是|类|名)?|首先|其次|再次|然后|接着|接下来|最后|另外|还有|所以|因此|但是|可是|不过|其实|而且|并且|总之|总的来说|记住|注意|比如|例如|譬如|因为|如果|假如|那么|一是|二是|三是|一来|二来|一方面|另一方面)$/
/** 方位 / 时间后缀：单独出现在词后面时属于前一个词（「战后」「地堡中」「一周后」） */
const LOCATIVE_SUFFIXES = new Set(['中', '上', '下', '里', '内', '外', '前', '后', '间', '旁', '时', '底', '初', '末'])

/** 不能出现在行首的虚词 —— 切词后粘到前一个词上 */
const TRAILING_PARTICLES = new Set([
  '的', '了', '着', '过', '吗', '呢', '吧', '啊', '呀', '嘛', '哦', '哈', '啦', '呗', '们', '地', '得', '么'
])
/** 常见量词：紧跟在数字后面时和数字粘成一个词 */
const MEASURE_WORDS = new Set([
  '个', '种', '步', '次', '天', '年', '月', '日', '号', '岁', '元', '块', '分', '秒', '点', '倍', '层',
  '件', '条', '张', '支', '只', '瓶', '克', '毫', '升', '斤', '米', '度', '周', '遍', '款', '位', '名', '家', '成', '折',
  '场', '届', '批', '份', '项', '座', '所', '部', '本', '封', '架', '艘', '辆', '头', '余', '多', '代', '世纪', '年代',
  '万', '亿', '千', '百', '小时', '分钟', '公里', '吨', '人', '国', '师', '军', '团'
])
/**
 * 常见的名词后缀字。ICU 词典不认识的新词（「妆前乳」「定妆喷雾」）会被切成「妆前 + 乳」，
 * 这些字单独出现在一个词后面时几乎总是那个名词的一部分 —— 粘回去，别在它前面断行。
 */
const NOUN_SUFFIXES = new Set([
  '乳', '液', '霜', '膏', '露', '粉', '油', '水', '笔', '刷', '蛋', '盘', '棒', '膜', '仪', '器', '机', '片',
  '妆', '感', '度', '性', '型', '款', '品', '区', '法', '率', '力', '线', '色', '号', '版', '期', '者', '们',
  // 「英国/人的」「科学/家」：ICU 把「人」「家」切到后面去了
  '人', '家'
])
/**
 * 趋向补语：紧跟在单字动词后面时是一个词。ICU 常切成「加/起来」「站/起来」，断在中间就成了「法国加｜起来还要大」。
 */
const DIRECTIONAL = new Set(['起来', '下来', '上来', '出来', '进来', '回来', '过来', '下去', '上去', '出去', '进去', '回去', '过去', '开来'])
/** 时间单位字：后面跟方位词时连成一个词（「几年/前」「三天/后」），不管后面还有没有单字 */
const TIME_UNIT_END = /[年月天日周代纪岁秒分时]$/

type Char = { ch: string; startMs: number; endMs: number }
type Token = { text: string; width: number; startMs: number; endMs: number }

/** 一个字符的显示宽度（以一个汉字为 1） */
function charWidth(ch: string): number {
  if (ch === ' ') return 0.5
  if (CJK.test(ch)) return 1
  // 全角符号、假名、韩文等按整字算
  if (ch.charCodeAt(0) > 0x2e80) return 1
  return 0.55
}

function textWidth(text: string): number {
  let sum = 0
  for (const ch of text) sum += charWidth(ch)
  return sum
}

/** 把每个 ASR 词拆成带时间的单字（词内按字数均分时长） */
function expandChars(words: SplitWord[]): Char[] {
  const out: Char[] = []
  let previous = ''
  for (const word of words) {
    const chars = [...(word.word ?? '')]
    if (!chars.length) continue
    // Some ASR providers return bare words without leading spaces. Preserve
    // their token boundary before segmenting, but never split character-level
    // alignment, a number, an apostrophe or a hyphenated identifier.
    if (/\p{Script=Latin}[.?!,;:]?$/u.test(previous) && /^\p{Script=Latin}/u.test(word.word) &&
        (/\p{Script=Latin}{2}[.?!,;:]?$/u.test(previous) || /^\p{Script=Latin}{2}/u.test(word.word)) &&
        !/^n['’]t$/i.test(word.word)) {
      const at = out[out.length - 1]!.endMs
      out.push({ ch: ' ', startMs: at, endMs: at })
    }
    previous = word.word
    const span = Math.max(0, word.endMs - word.startMs)
    const step = span / chars.length
    chars.forEach((ch, index) => {
      out.push({
        ch,
        startMs: word.startMs + step * index,
        endMs: word.startMs + step * (index + 1)
      })
    })
  }
  return out
}

/** 分句在哪种边界上结束：句末（。！？）、句中（，、）、长停顿、识别器的分句边界、全文结尾 */
type ClauseEnd = 'sentence' | 'clause' | 'pause' | 'segment' | 'end'
type Clause = { chars: Char[]; end: ClauseEnd }

/**
 * 按标点、长停顿和识别器的分句边界切分句。标点不上屏（书名号、间隔号除外），但记下它是哪种边界。
 * breaks：分句开始时间（升序）。一个字的中点越过了下一条分句的开始，就在它前面断开。
 */
function splitClauses(chars: Char[], pauseMs: number, breaks: number[] = []): Clause[] {
  const clauses: Clause[] = []
  let current: Char[] = []
  let nextBreak = 0
  const flush = (end: ClauseEnd): void => {
    // 去掉首尾空白（全角空格、不换行空格也算）
    while (current.length && /^\s$/.test(current[0]?.ch ?? '')) current.shift()
    while (current.length && /^\s$/.test(current[current.length - 1]?.ch ?? '')) current.pop()
    if (current.length) clauses.push({ chars: current, end })
    // 一句话以标点结束、标点后面又是标点（「。”」）：边界取最强的那个
    else if (end === 'sentence' && clauses.length) {
      const last = clauses[clauses.length - 1] as Clause
      last.end = 'sentence'
    }
    current = []
  }
  const digit = (value: Char | undefined): boolean => Boolean(value && /[0-9０-９]/.test(value.ch))
  const alnum = (value: Char | undefined): boolean => Boolean(value && /[A-Za-z0-9]/.test(value.ch))
  for (let i = 0; i < chars.length; i += 1) {
    const item = chars[i] as Char
    // 「3.5」「10:30」里的点和冒号是数字的一部分，不是标点
    if ((item.ch === '.' || item.ch === ':' || item.ch === '：') && digit(current[current.length - 1]) && digit(chars[i + 1])) {
      current.push(item)
      continue
    }
    /**
     * 英文名、文件名、网址、命令里的点 / 横杠 / 斜杠 / 下划线 / 冒号是词的一部分：
     * 「Node.js」「three.js」「main.js」「lil-gui」「logo-burst」「@openai/codex」「localhost:5173」。
     * 以前点被当成句号断开（字幕出来「js官网」），横杠被当成破折号去掉（「lilgui」）。
     * 「0–3 秒」这种数字之间的短横表示范围，也留着。命令行参数「-g」（前面是空格、后面是字母）也留着。
     */
    const prevCh = current[current.length - 1]
    const nextCh = chars[i + 1]
    if ((/^[.\-/_:]$/.test(item.ch) && alnum(prevCh) && alnum(nextCh)) || (item.ch === ':' && alnum(prevCh) && nextCh?.ch === '/')) {
      current.push(item)
      continue
    }
    if (item.ch === '–' && digit(prevCh) && digit(nextCh)) {
      current.push(item)
      continue
    }
    if (item.ch === '-' && (!prevCh || /^\s$/.test(prevCh.ch)) && nextCh && /[A-Za-z]/.test(nextCh.ch)) {
      current.push(item)
      continue
    }
    if (item.ch === '.' || SENTENCE_PUNCT.test(item.ch)) {
      flush('sentence')
      continue
    }
    if (CLAUSE_PUNCT.test(item.ch)) {
      flush('clause')
      continue
    }
    if (/^['’]$/.test(item.ch) && prevCh && nextCh && /[a-z]/i.test(prevCh.ch) && /[a-z]/i.test(nextCh.ch)) {
      current.push(item)
      continue
    }
    if (DROP_PUNCT.test(item.ch)) continue
    const prev = current[current.length - 1]
    const mid = (item.startMs + item.endMs) / 2
    let crossed = false
    while (nextBreak < breaks.length && (breaks[nextBreak] as number) <= mid) {
      nextBreak += 1
      crossed = true
    }
    /**
     * 一个数字中间不断：TTS 把「1899」读成「一八九九」时，转写对不上阿拉伯数字，几个数字的时间是插值 / 错配出来的，
     * 中间常凭空冒出一大段「停顿」，按停顿切就落出一条只有「1」的字幕、下一条从「899年」开始
     * （2026-11-19 乌干达：「1899年被俘」）。
     */
    const inNumber = digit(prev) && digit(item)
    if (prev && crossed && !inNumber) flush('segment')
    else if (prev && !inNumber && item.startMs - prev.endMs >= pauseMs) flush('pause')
    if (/^\s$/.test(item.ch)) {
      /**
       * 两个汉字中间的空白不上屏：去掉 [停顿] 标签留下的、全角空格、识别器给每个词带的前导空格
       * （「 最」「 大」「 的」逐字带空格时，原样留着就是「最 大 的 油 田」）。
       * 不拿它当断句点：识别器逐词带空格时每个字都会被切成一句。英文单词之间、中英文之间的空格照常保留。
       */
      const before = current[current.length - 1]
      let k = i + 1
      while (k < chars.length && /^\s$/.test((chars[k] as Char).ch)) k += 1
      const after = chars[k]
      if (before && after && CJK.test(before.ch) && CJK.test(after.ch)) {
        i = k - 1
        continue
      }
      // 连续空白压成一个，全角空格 / 不换行空格都换成普通空格
      if (!current.length || current[current.length - 1]?.ch === ' ') continue
      current.push({ ...item, ch: ' ' })
      continue
    }
    current.push(item)
  }
  flush('end')
  return clauses
}

type Segmenter = { segment: (input: string) => Iterable<{ segment: string; isWordLike?: boolean }> }
let segmenter: Segmenter | null | undefined

function getSegmenter(): Segmenter | null {
  if (segmenter !== undefined) return segmenter
  try {
    const Ctor = (Intl as unknown as { Segmenter?: new (locale: string, options: { granularity: string }) => Segmenter })
      .Segmenter
    segmenter = Ctor ? new Ctor('zh-CN', { granularity: 'word' }) : null
  } catch {
    segmenter = null
  }
  return segmenter
}

/** 没有 Intl.Segmenter 时的退路：汉字逐字、连续的字母数字算一个词 */
function fallbackSegments(text: string): string[] {
  const out: string[] = []
  let buffer = ''
  for (const ch of text) {
    if (/[A-Za-z0-9.%+#@&']/.test(ch)) {
      buffer += ch
      continue
    }
    if (buffer) {
      out.push(buffer)
      buffer = ''
    }
    out.push(ch)
  }
  if (buffer) out.push(buffer)
  return out
}

/** 分句 → 词（带时间）。虚词粘前、数量词粘在一起、空格并进前一个词 */
function tokenize(clause: Char[]): Token[] {
  const text = clause.map((item) => item.ch).join('')
  const seg = getSegmenter()
  const raw = seg ? [...seg.segment(text)].map((item) => item.segment) : fallbackSegments(text)
  // 分词器会把「lil-gui」「@openai/codex」「localhost:5173」拆成几段：中间没有空格的英文 / 数字 / 符号连成一个词，断行不从中间断
  const TECH = /^[A-Za-z0-9._@/:+\-–]+$/
  const pieces: string[] = []
  for (const piece of raw) {
    const last = pieces[pieces.length - 1]
    if (last !== undefined && TECH.test(last) && TECH.test(piece) && /[A-Za-z0-9]/.test(last + piece)) pieces[pieces.length - 1] = last + piece
    else pieces.push(piece)
  }
  const tokens: Token[] = []
  let cursor = 0
  for (const piece of pieces) {
    const length = [...piece].length
    const slice = clause.slice(cursor, cursor + length)
    cursor += length
    if (!slice.length) continue
    tokens.push({
      text: piece,
      width: textWidth(piece),
      startMs: (slice[0] as Char).startMs,
      endMs: (slice[slice.length - 1] as Char).endMs
    })
  }
  // 粘连规则
  const merged: Token[] = []
  const singleCjk = (value: Token | undefined): boolean =>
    Boolean(value && [...value.text].length === 1 && CJK.test(value.text))
  /** 上一个词要不要把下一个词吸过来：左书名号、间隔号、「第」、单字介词连词 */
  let pullNext = false
  /** 在书名号里面：《》之间整体不拆 */
  let inTitle = 0
  tokens.forEach((token, index) => {
    if (inTitle > 0) pullNext = true
    const prev = merged[merged.length - 1]
    /**
     * 名词后缀只在它是「孤立的单字」时才粘：后面还跟着单字的话，它多半是一串
     * 生词的开头（「先用/妆/前/乳」里的「妆」），交给 mergeSingleCharRuns 整串处理。
     */
    // 后面跟的单字是「的 / 了」这类虚词也算孤立：「粉底/液/的」里的「液」还是粉底液的一部分
    const following = tokens[index + 1]
    const isolated = !singleCjk(following) || Boolean(following && TRAILING_PARTICLES.has(following.text))
    const prevLast = prev ? prev.text.slice(-1) : ''
    const glueToPrev =
      prev &&
      (pullNext ||
        token.text.trim() === '' ||
        TRAILING_PARTICLES.has(token.text) ||
        CLOSE_MARK.test(token.text) ||
        JOIN_MARK.test(token.text) ||
        (MEASURE_WORDS.has(token.text) && (/\d$/.test(prev.text) || CN_NUMERAL.test(prevLast))) ||
        // 一串中文数字不拆：「数」+「千万」、「六百」+「万」
        // 「同 / 这 / 那 / 每 / 哪」+ 数量（「同/一个」「每/一天」），不然断成「全挤在同｜一个国家里」
        (/[同这那每哪]$/.test(prev.text) && /^[一二两三四五六七八九十几]/.test(token.text) && [...token.text].length <= 3) ||
        // 介词带出来的数字也算（「从十」+「几年」）
        (CN_NUMERAL.test(prevLast) &&
          CN_NUMERAL.test(token.text.charAt(0)) &&
          [...prev.text].every((ch) => CN_NUMERAL.test(ch) || ch === '第' || FORWARD_PARTICLES.has(ch))) ||
        (isolated && LOCATIVE_SUFFIXES.has(token.text) && (CJK.test(prevLast) || CLOSE_MARK.test(prevLast))) ||
        // 「几年/前」「三天/后」：时间词后面的方位词，后面跟着单字也粘
        (LOCATIVE_SUFFIXES.has(token.text) && TIME_UNIT_END.test(prev.text) && /[\d零〇一二两三四五六七八九十百千万几数多半]/.test(prev.text)) ||
        (DIRECTIONAL.has(token.text) && CJK.test(prevLast) && [...prev.text].length <= 2) ||
        (isolated &&
          NOUN_SUFFIXES.has(token.text) &&
          CJK.test(prevLast) &&
          [...prev.text].length >= 2 &&
          [...prev.text].length <= 3) ||
        // 「英国/人的」「领域/里的」：名词后缀 / 方位词 + 「的」被切成一个词（只认「的」：「北海道/下着」的「下」是动词）
        ([...token.text].length === 2 &&
          (NOUN_SUFFIXES.has(token.text.charAt(0)) || LOCATIVE_SUFFIXES.has(token.text.charAt(0))) &&
          token.text.charAt(1) === '的' &&
          CJK.test(prevLast) &&
          [...prev.text].length >= 2 &&
          [...prev.text].length <= 3) ||
        (/^[%％]$/.test(token.text) && /\d$/.test(prev.text)))
    if (glueToPrev && prev) {
      prev.text += token.text
      prev.width += token.width
      prev.endMs = token.endMs
    } else merged.push({ ...token })
    const last = merged[merged.length - 1] as Token
    if (OPEN_MARK.test(token.text)) inTitle += 1
    if (CLOSE_MARK.test(token.text)) inTitle = Math.max(0, inTitle - 1)
    // 这个词本身要和后一个词连着：左书名号、间隔号、「第」、单字介词 / 连词 / 副词（后面还有词时）
    pullNext =
      index < tokens.length - 1 &&
      (inTitle > 0 ||
        OPEN_MARK.test(token.text) ||
        JOIN_MARK.test(token.text) ||
        token.text === '第' ||
        (last.text === token.text && FORWARD_PARTICLES.has(token.text)))
  })
  /**
   * 外国人名：间隔号把「道夫·希特勒」粘在了一起，但名字的头一个字常被 ICU 单独切开（「阿/道夫·希特勒」），
   * 断行就会断成「阿｜道夫·希特勒」。间隔号前面紧挨着的单字（不是虚词）并进去。
   */
  for (let k = merged.length - 1; k > 0; k -= 1) {
    const token = merged[k] as Token
    const before = merged[k - 1] as Token
    const joinAt = [...token.text].findIndex((ch) => JOIN_MARK.test(ch))
    if (joinAt <= 0) continue
    if (!isSingleCjk(before) || FORWARD_PARTICLES.has(before.text) || TRAILING_PARTICLES.has(before.text)) continue
    before.text += token.text
    before.width += token.width
    before.endMs = token.endMs
    merged.splice(k, 1)
  }
  // A space at the end of a token may be in the middle of the final line.
  // Keep it for mixed-language captions. The finished cue is trimmed below.
  return mergeSingleCharRuns(merged.filter(token => token.text.length > 0))
}

const isSingleCjk = (token: Token): boolean => [...token.text].length === 1 && CJK.test(token.text)

/**
 * 音译外国人名 / 地名常用的字。ICU 不认识的音译名会被切成一个个单字（「西/沃/德」），
 * 一串单字里连着三个以上都是这些字时，多半就是一个音译名，整体不拆（「西沃德｜签下了」而不是「西沃｜德签下了」）。
 */
const TRANSLIT = new Set([
  ...'斯德克尔特沃夫尼维亚姆森罗伊埃奥乌普布阿格里西托丁汉弗莱曼诺塔科卡帕吉贝戈兰拉达纳萨索莎娜丽琳杰瑞迪蒂茨兹赫霍胡库基杜图默蒙摩莫穆米佩皮齐契舍谢希辛雅耶约泽扎詹朱茹哈哥洛缪蕾妮'
])


/**
 * 把连续的单字词并成双字/三字词。
 *
 * ICU 的中文词典对口播里的领域词很弱：「妆前乳」切成「妆/前/乳」、「美妆蛋」切成
 * 「美/妆/蛋」、「伪素颜妆容」切成五个单字。断行只看词边界的话，这些地方都会被当成
 * 可断点，于是出现「先用妆｜前乳」。
 *
 * 汉语的词绝大多数是双字、其次三字，所以一串单字按长度分组：
 * ≤3 个整体一组，4 个 2+2，5 个 3+2，更长的两两一组（奇数时开头三字一组）。
 * 这不是真正的分词，但能把「词中间断开」的概率压到很低 —— 而断行本来就优先落在
 * 多字词、标点和停顿上，很少需要进到这些单字串里面去断。
 */
function mergeSingleCharRuns(tokens: Token[]): Token[] {
  const out: Token[] = []
  let i = 0
  while (i < tokens.length) {
    const token = tokens[i] as Token
    if (!isSingleCjk(token)) {
      out.push(token)
      i += 1
      continue
    }
    let j = i
    while (j < tokens.length && isSingleCjk(tokens[j] as Token)) j += 1
    const run = tokens.slice(i, j)
    /** 一段单字按双字词为主分组：≤3 整体，4 → 2+2，5 → 3+2，更长两两一组（奇数时开头三字一组） */
    const plainSizes = (r: number): number[] => {
      if (r <= 0) return []
      if (r <= 3) return [r]
      if (r === 4) return [2, 2]
      if (r === 5) return [3, 2]
      const out: number[] = []
      let left = r
      if (left % 2 === 1) {
        out.push(3)
        left -= 3
      }
      while (left > 0) {
        out.push(2)
        left -= 2
      }
      return out
    }
    // 先找出音译名（连着 3–6 个音译字），它们自成一组，前后剩下的照常分
    const sizes: number[] = []
    let k = 0
    let plain = 0
    while (k < run.length) {
      let e = k
      while (e < run.length && TRANSLIT.has((run[e] as Token).text)) e += 1
      if (e - k >= 3) {
        sizes.push(...plainSizes(plain))
        plain = 0
        let left = e - k
        while (left > 6) {
          sizes.push(3)
          left -= 3
        }
        sizes.push(left)
        k = e
      } else {
        plain += Math.max(1, e - k)
        k = Math.max(e, k + 1)
      }
    }
    sizes.push(...plainSizes(plain))
    let cursor = 0
    for (const size of sizes) {
      const group = run.slice(cursor, cursor + size)
      cursor += size
      out.push({
        text: group.map((item) => item.text).join(''),
        width: group.reduce((sum, item) => sum + item.width, 0),
        startMs: (group[0] as Token).startMs,
        endMs: (group[group.length - 1] as Token).endMs
      })
    }
    i = j
  }
  return out
}

/**
 * 在词边界上把一个分句断成若干行（动态规划，最小化总代价）。
 *
 * 代价：超长 = 不可行（单个词本身超长时例外，只能独占一行）；
 * 短于 minChars 按差距平方重罚；其余按离「理想长度」的偏差轻罚 —— 这一项让各行均匀。
 */
function breakClause(tokens: Token[], minChars: number, maxChars: number): Token[][] {
  const n = tokens.length
  if (!n) return []
  const total = tokens.reduce((sum, token) => sum + token.width, 0)
  if (total <= maxChars) return [tokens]
  const lineCount = Math.ceil(total / maxChars)
  const ideal = Math.min(maxChars, Math.max(minChars, total / lineCount))
  const best = new Array<number>(n + 1).fill(Number.POSITIVE_INFINITY)
  const prevCut = new Array<number>(n + 1).fill(-1)
  best[0] = 0
  for (let end = 1; end <= n; end += 1) {
    let width = 0
    for (let start = end - 1; start >= 0; start -= 1) {
      const token = tokens[start] as Token
      width += start === end - 1 && token.text.endsWith(' ') ? textWidth(token.text.trimEnd()) : token.width
      const single = end - start === 1
      if (width > maxChars + 1e-6 && !single) break
      let cost = (width - ideal) ** 2 * 0.35
      if (width < minChars) cost += (minChars - width) ** 2 * 4
      // 在停顿处断行略占便宜：断点落在人真正停顿的地方，读起来更顺
      const gap = end < n ? (tokens[end] as Token).startMs - (tokens[end - 1] as Token).endMs : 0
      if (gap > 120) cost -= Math.min(2, gap / 150)
      // 下一行以单个汉字开头多半是把一个词拆开了（词典不认识的复合词），尽量别这么断
      const nextToken = end < n ? (tokens[end] as Token) : undefined
      if (nextToken && [...nextToken.text].length === 1 && CJK.test(nextToken.text)) cost += 3
      // 这一行以单个汉字收尾（不是句子的最后一个词）也多半是拆了词：「……夺走了数｜千万人」
      const lastToken = tokens[end - 1] as Token
      if (nextToken && [...lastToken.text].length === 1 && CJK.test(lastToken.text)) cost += 2
      // 「第二」「最后」这类引出下一句的词别留在行尾：「……的选题 第二｜学会抄作业」
      if (nextToken && LEAD_IN.test(lastToken.text)) cost += 3
      // 「的」后面多半是它修饰的那个名词，断在这里就成了「化妆最大的｜问题」
      if (nextToken && lastToken.text.endsWith('的') && CJK.test(nextToken.text.charAt(0))) cost += 1.5
      // 「动词 + 着 / 了 / 过」后面多半是它的宾语：「北海道下着｜雪的时候」读着别扭
      if (
        nextToken &&
        [...lastToken.text].length <= 3 &&
        /[着了过]$/.test(lastToken.text) &&
        CJK.test(nextToken.text.charAt(0)) &&
        !TRAILING_PARTICLES.has(nextToken.text.charAt(0)) &&
        !FORWARD_PARTICLES.has(nextToken.text.charAt(0)) &&
        !LEAD_IN.test(nextToken.text)
      )
        cost += 2
      const candidate = (best[start] as number) + cost
      if (candidate < (best[end] as number)) {
        best[end] = candidate
        prevCut[end] = start
      }
    }
  }
  const lines: Token[][] = []
  let end = n
  while (end > 0) {
    const start = prevCut[end] as number
    if (start < 0) break
    lines.unshift(tokens.slice(start, end))
    end = start
  }
  return lines
}

/** 词之间要空格的文字：字母 / 数字，且不是汉字、假名、韩文这类整字（码位 0x2e80 以上） */
const SPACED_WORD = { test: (ch: string): boolean => /^[\p{L}\p{N}]$/u.test(ch) && (ch.codePointAt(0) ?? 0) < 0x2e80 }

function joinTokens(tokens: Token[]): string {
  let text = ''
  for (const token of tokens) {
    // 两个拼音文字的词之间补回空格（英文、带重音的西语、俄语西里尔字母都算；汉字 / 假名直接拼）。
    // 以前只认 A-Z：俄语配音的字幕拼成了「Всемпривет」，西语以 á / é 结尾的词也会和下一个词粘在一起
    const needSpace = text && SPACED_WORD.test([...text].slice(-1)[0] ?? '') && SPACED_WORD.test([...token.text][0] ?? '')
    text += (needSpace ? ' ' : '') + token.text
  }
  return text
}

/**
 * 转写词 → 字幕条。
 *
 * @returns 每条字幕的文字和起止毫秒（素材内时间，调用方再换算到时间线）
 */
export function splitTranscriptToCues(words: SplitWord[], options: SubtitleSplitOptions = {}): SubtitleCue[] {
  const maxChars = Math.max(2, options.maxChars ?? SUBTITLE_MAX_CHARS)
  const minChars = Math.min(maxChars, Math.max(1, options.minChars ?? SUBTITLE_MIN_CHARS))
  const chars = expandChars(words)
  /**
   * 带标点的输入（按文案对齐过的 TTS 配音、写好的文案）：句子边界已经由标点给出，停顿只用来切真正的大停顿。
   * 这类输入里没对上转写的字是插值出来的时间，词中间常会「凭空」冒出几百毫秒的空隙 ——
   * 按 360ms 切就会把「《我的奋斗》」切成「我的奋｜斗」。
   */
  const marks = chars.filter((item) => SENTENCE_PUNCT.test(item.ch) || CLAUSE_PUNCT.test(item.ch)).length
  const textChars = chars.filter((item) => CJK.test(item.ch)).length
  const punctuated = marks > 0 && marks * 30 >= textChars
  const pauseMs = punctuated ? Math.max(options.pauseMs ?? 360, 1500) : (options.pauseMs ?? 360)
  const mergeGapMs = options.mergeGapMs ?? 800
  // 没标点的识别结果才用识别器的分句（见 breaksMs）；带标点的以标点为准
  const breaks = punctuated
    ? []
    : [...new Set((options.breaksMs ?? []).filter((value) => Number.isFinite(value)))].sort((a, b) => a - b)
  const clauses = splitClauses(chars, pauseMs, breaks)
  /**
   * sentenceEnd：这一行是一句话的最后一行 —— 碎句合并不能越过它。
   * segmentEnd：这一行是识别器一个分句的最后一行 —— 碎句合并只有「第二」「最后」这类引子、或者一两个字的碎片才越过它：
   * 识别器的分句就是说话人的一口气，「一句话能说清的｜别用三句」拼起来重断会成「一句话能说｜清的 别用三句」。
   */
  /**
   * clauseStart / clauseEnd：这一行是分句（标点、停顿切出来的那一段）的第一行 / 最后一行。
   * 两个都是 = 这一行就是一整个分句（「所以」「这么远」）。
   */
  type Line = {
    tokens: Token[]
    width: number
    startMs: number
    endMs: number
    sentenceEnd: boolean
    segmentEnd?: boolean
    clauseStart: boolean
    clauseEnd: boolean
  }
  const lines: Line[] = []
  for (const clause of clauses) {
    const rows = breakClause(tokenize(clause.chars), minChars, maxChars).filter((row) => row.length)
    rows.forEach((row, index) => {
      const last = index === rows.length - 1
      lines.push({
        tokens: row,
        width: row.reduce((sum, token) => sum + token.width, 0),
        startMs: (row[0] as Token).startMs,
        endMs: (row[row.length - 1] as Token).endMs,
        sentenceEnd: last && (clause.end === 'sentence' || clause.end === 'end'),
        segmentEnd: last && clause.end === 'segment',
        clauseStart: index === 0,
        clauseEnd: last
      })
    })
  }
  /**
   * 碎句合并：短于下限的一行，优先和**后一行**合（口播里短句多是下一句的引子，
   * 「所以」「其实」「第一」），合不下再和前一行合。
   *
   * 合并处的分隔：两行之间原来有逗号 / 停顿（前一行是分句的最后一行）就用一个空格代替被去掉的逗号
   * （「俄国和英国 法国」）；同一个分句断出来的两行重新拼回去不加空格 —— 原文那里本来就是连着的，
   * 加了空格就成了「最大的 油田」。
   */
  const SPACE = 0.5
  const seam = (a: Line, b: Line): Token =>
    a.clauseEnd ? { text: ' ', width: SPACE, startMs: a.endMs, endMs: b.startMs } : { text: '', width: 0, startMs: a.endMs, endMs: b.startMs }
  const blank = (token: Token): boolean => token.text.trim() === ''
  /**
   * 越过逗号 / 停顿合并，只给「自己就是一整个分句」的碎句：「这得从十｜几年前说起」里的「这得从十」
   * 是半个分句，把它挪去和别的分句拼，剩下那半句就孤零零了（「这笔交易，价格是……」拼出「交易 价格是」）。
   */
  const crossOk = (short: Line, seamIsClause: boolean): boolean => !seamIsClause || (short.clauseStart && short.clauseEnd)
  const toLine = (row: Token[], sentenceEnd = false, segmentEnd = false, clauseStart = false, clauseEnd = false): Line => ({
    tokens: row,
    width: row.reduce((sum, token) => sum + token.width, 0),
    startMs: (row[0] as Token).startMs,
    endMs: (row[row.length - 1] as Token).endMs,
    sentenceEnd,
    segmentEnd,
    clauseStart,
    clauseEnd
  })
  /**
   * 整句合不下时，把碎句和邻句拼起来**重新断一次**：「第一步」+「先用妆前乳均匀涂抹全脸」
   * 合起来 14 个字超限，但重断成「第一步 先用妆前乳」「均匀涂抹全脸」两行就都在 5–11 里。
   * 只有重断之后每一行都够长才采用，否则保持原样。a 是一句话的结尾时不跨句重断。
   */
  const rebreak = (a: Line, b: Line): Line[] | null => {
    if (a.sentenceEnd || b.startMs - a.endMs > mergeGapMs) return null
    // 跨识别器分句重断会把一口气说完的话从中间劈开（见 segmentEnd）
    if (a.segmentEnd) return null
    const sep = seam(a, b)
    const combined = [...a.tokens, sep, ...b.tokens]
    const raw = breakClause(combined, minChars, maxChars)
    /**
     * 跨逗号重断时 a 不能被拆：拆开就是把上一个分句的尾巴挪去和下一个分句拼
     * （「俄国这笔买卖，亏不亏」→「俄国这笔」「买卖 亏不亏」）。a 整个留在第一行、b 被拆开是可以的（「第一步 先用妆前乳」）。
     */
    if (a.clauseEnd && (raw[0]?.length ?? 0) < a.tokens.length) return null
    // 哪一行的结尾落在接缝上：那里原来是逗号（a.clauseEnd）的话，这一行就是分句结尾
    const endsAtSeam = raw.map((row, index) => row[row.length - 1] === sep || (raw[index + 1]?.[0] === sep))
    const rows = raw
      .map((row) => row.filter((token, index) => !(blank(token) && (index === 0 || index === row.length - 1))))
      .filter((row) => row.some((token) => !blank(token)))
    if (rows.length !== raw.length || !rows.length || rows.some((row) => toLine(row).width < minChars)) return null
    return rows.map((row, index) => {
      const last = index === rows.length - 1
      const startsAfterSeam = index > 0 && Boolean(endsAtSeam[index - 1])
      return toLine(
        row,
        last && b.sentenceEnd,
        last && Boolean(b.segmentEnd),
        index === 0 ? a.clauseStart : startsAfterSeam && a.clauseEnd,
        last ? b.clauseEnd : Boolean(endsAtSeam[index]) && a.clauseEnd
      )
    })
  }
  const isLeadIn = (line: Line): boolean => LEAD_IN.test(line.tokens.map((token) => token.text).join('').replace(/\s+/g, ''))
  /** 越过识别器分句边界合并：只给引子和一两个字的碎片 */
  const mayCross = (line: Line): boolean => isLeadIn(line) || line.width <= 2
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] as Line
    if (line.width >= minChars) continue
    const next = lines[i + 1]
    const prev = lines[i - 1]
    /**
     * 「第二」「最后」「然后」「记住」这类引出下一句的词只往后合：往前合就成了「不然人就划走了 最后」
     * 「全是现成的选题 第二」。反过来，后一行是这类词开头的新一条，这一行也别往后凑过去。
     */
    const leadIn = isLeadIn(line)
    const nextLeads = Boolean(next && isLeadIn(next))
    /**
     * 碎句只在**同一句话里**合：这一行是句子最后一行就不往后合，上一行是上一句的结尾就不往前合。
     * 一句话本身就很短（「战后」之外整句只有三四个字）时宁可单独一条，也不把两句拼成一条。
     */
    // 分句边界两边都是碎片（「先模仿」「再超越」）也可以拼成一条：两句都短，一条一闪更难读
    const forwardOk =
      (!line.segmentEnd || mayCross(line) || Boolean(next && next.width < minChars)) && crossOk(line, line.clauseEnd)
    const backwardOk =
      Boolean(prev) && (!prev?.segmentEnd || mayCross(line) || (prev?.width ?? 0) < minChars) && crossOk(line, Boolean(prev?.clauseEnd))
    const nextSep = next ? seam(line, next) : null
    const prevSep = prev ? seam(prev, line) : null
    const canNext =
      next &&
      nextSep &&
      forwardOk &&
      !line.sentenceEnd &&
      !(nextLeads && !leadIn) &&
      line.width + nextSep.width + next.width <= maxChars &&
      next.startMs - line.endMs <= mergeGapMs
    const canPrev =
      !leadIn &&
      prev &&
      prevSep &&
      backwardOk &&
      !prev.sentenceEnd &&
      prev.width + prevSep.width + line.width <= maxChars &&
      line.startMs - prev.endMs <= mergeGapMs
    if (canNext && next && nextSep) {
      next.tokens = [...line.tokens, nextSep, ...next.tokens]
      next.width += line.width + nextSep.width
      next.startMs = line.startMs
      next.clauseStart = line.clauseStart
      lines.splice(i, 1)
      i -= 1
    } else if (canPrev && prev && prevSep) {
      prev.tokens = [...prev.tokens, prevSep, ...line.tokens]
      prev.width += line.width + prevSep.width
      prev.endMs = line.endMs
      prev.sentenceEnd = line.sentenceEnd
      prev.segmentEnd = line.segmentEnd
      prev.clauseEnd = line.clauseEnd
      lines.splice(i, 1)
      i -= 2
      if (i < -1) i = -1
    } else {
      const withNext = next && forwardOk && !(nextLeads && !leadIn) ? rebreak(line.segmentEnd ? { ...line, segmentEnd: false } : line, next) : null
      if (withNext) {
        lines.splice(i, 2, ...withNext)
        continue
      }
      const withPrev = prev && backwardOk && !leadIn ? rebreak(prev.segmentEnd ? { ...prev, segmentEnd: false } : prev, line) : null
      if (withPrev) {
        lines.splice(i - 1, 2, ...withPrev)
        i -= 1
      }
    }
  }
  /**
   * 一闪而过的字幕（上屏不到 0.38 秒就被下一条换掉）没人看得清：并到邻句上，允许比上限多两个字。
   * 语速快的配音里两三个字的短句会这样（「价格是」念得快只有 0.2 秒）。先并同一句话里的那边。
   */
  const MIN_SHOW_MS = 380
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] as Line
    const next = lines[i + 1]
    const prev = lines[i - 1]
    if ((next ? next.startMs : line.endMs) - line.startMs >= MIN_SHOW_MS) continue
    const limit = maxChars + 2
    const sepN = next ? seam(line, next) : null
    const sepP = prev ? seam(prev, line) : null
    const toNext = Boolean(next && sepN && line.width + sepN.width + next.width <= limit && next.startMs - line.endMs <= mergeGapMs)
    const toPrev = Boolean(prev && sepP && prev.width + sepP.width + line.width <= limit && line.startMs - prev.endMs <= mergeGapMs)
    const usePrev = (toPrev && !prev?.sentenceEnd) || (toPrev && !(toNext && !line.sentenceEnd))
    if (usePrev && prev && sepP) {
      prev.tokens = [...prev.tokens, sepP, ...line.tokens]
      prev.width += line.width + sepP.width
      prev.endMs = line.endMs
      prev.sentenceEnd = line.sentenceEnd
      prev.segmentEnd = line.segmentEnd
      prev.clauseEnd = line.clauseEnd
      lines.splice(i, 1)
      i -= 1
    } else if (toNext && next && sepN) {
      next.tokens = [...line.tokens, sepN, ...next.tokens]
      next.width += line.width + sepN.width
      next.startMs = line.startMs
      next.clauseStart = line.clauseStart
      lines.splice(i, 1)
      i -= 1
    }
  }
  const cues = lines.map((line) => ({
    text: joinTokens(line.tokens).replace(/\s+/g, ' ').trim(),
    startMs: Math.round(line.startMs),
    endMs: Math.round(line.endMs)
  }))
  /**
   * 句间小于半秒的空隙直接补上：上一条一直显示到下一条出现。
   * 不补的话每两条字幕之间都会闪一下空屏，连续口播看起来像字幕在跳。
   */
  for (let i = 0; i < cues.length - 1; i += 1) {
    const cue = cues[i] as SubtitleCue
    const next = cues[i + 1] as SubtitleCue
    if (next.startMs - cue.endMs <= 500) cue.endMs = Math.max(cue.endMs, next.startMs)
  }
  return cues
}


/** Keep ASR's English word boundaries and punctuation while laying out phrases. */
export function splitEnglishTranscriptToCues(words: SplitWord[], maxChars = 32): SubtitleCue[] {
  const limit = Math.min(44, Math.max(24, maxChars))
  const tokens: SplitWord[] = []
  for (const word of words) {
    const text = word.word.trim()
    if (!text) continue
    const previous = tokens[tokens.length - 1]
    if (previous && /^(?:[.,!?;:%]+|(?:n)?['’][a-z]+)$/i.test(text)) {
      previous.word += text
      previous.endMs = Math.max(previous.endMs, word.endMs)
    } else if (/[\p{L}\p{N}]/u.test(text)) tokens.push({ ...word, word: text })
  }

  const cues: SubtitleCue[] = []
  const starts:number[] = []
  let current: SubtitleCue | undefined
  for (const [index, token] of tokens.entries()) {
    if (current) {
      const nextLength = current.text.length + 1 + token.word.length
      const didPause = token.startMs - current.endMs > 290
      const ended = /[.!?]$/.test(current.text)
      const hasPhrase = current.text.includes(' ') || current.endMs - current.startMs > 390
      if (nextLength > limit || didPause || ended || (hasPhrase && /[,;]$/.test(current.text))) {
        cues.push(current)
        current = undefined
      }
    }
    if (current) {
      current.text += ' ' + token.word
      current.endMs = Math.max(current.endMs, token.endMs)
    } else {
      starts.push(index)
      current = { text: token.word, startMs: token.startMs, endMs: token.endMs }
    }
  }
  if (current) cues.push(current)
  // A trimmed source can leave an 80 ms final preposition. Rebalance the
  // adjoining phrase at real word times, without widening either line.
  for (let i = cues.length-1; i>0; --i) {
    const cue = cues[i]!, prev = cues[i-1]!
    if (cue.endMs-cue.startMs >= 400 || cue.startMs-prev.endMs > 245 || /[.!?;]$/.test(prev.text)) continue
    while (cue.endMs-cue.startMs < 400 && starts[i]! - starts[i-1]! >= 3) {
      const from = starts[i]!-1
      const word = tokens[from]!, before = tokens[from-1]!
      if (word.word.length+1+cue.text.length > limit || before.endMs-prev.startMs < 380 || /[.!?;]$/.test(before.word)) break
      cue.text = word.word+' '+cue.text
      cue.startMs = word.startMs
      prev.endMs = before.endMs
      prev.text = tokens.slice(starts[i-1],from).map(w=>w.word).join(' ')
      starts[i] = from
    }
  }
  return cues.map((cue, i) => {
    const next = cues[i + 1]
    const endMs = next && next.startMs - cue.endMs < 245 ? next.startMs : cue.endMs
    return { ...cue, endMs: Math.max(cue.startMs + 35, endMs) }
  })
}

/**
 * 已知文案 + 语音转写 → 以**文案**为准、带时间的逐字序列。
 *
 * TTS 配音的文字是我们自己写的，一个字都不会错；转写只是用来拿「每个字落在第几毫秒」。
 * 直接拿转写落字幕会把同音字、专有名词认错（「妆前乳」认成「装前乳」），标点也不全。
 * 这里做一次字符级对齐（编辑距离回溯），把转写的时间挪到文案的字上：
 * 对上的字直接用转写时间，没对上的在前后已知时间之间插值，标点给零时长当断句点。
 *
 * @returns 每个文案字符一条（含标点），可直接喂给 `splitTranscriptToCues`；
 *   对齐得太差（不到四成的字对上）时返回 null，调用方应退回用转写原文
 */
export function alignTextToWords(content: string, words: SplitWord[]): SplitWord[] | null {
  const asr = expandChars(words).filter((item) => !SILENT_MARK.test(item.ch) && item.ch.trim())
  const chars = [...content]
  const coreIndex: number[] = []
  chars.forEach((ch, index) => {
    if (!SILENT_MARK.test(ch) && ch.trim()) coreIndex.push(index)
  })
  const n = coreIndex.length
  const m = asr.length
  if (!n || !m) return null
  const times: Array<{ startMs: number; endMs: number } | null> = new Array(n).fill(null)
  let matched = 0
  if (n * m > 6_000_000) {
    // 太长就按比例映射，不做 O(n·m) 的对齐
    for (let i = 0; i < n; i += 1) {
      const hit = asr[Math.min(m - 1, Math.floor((i / n) * m))] as Char
      times[i] = { startMs: hit.startMs, endMs: hit.endMs }
    }
    matched = n
  } else {
    const width = m + 1
    const cost = new Uint32Array((n + 1) * width)
    for (let i = 0; i <= n; i += 1) cost[i * width] = i
    for (let j = 0; j <= m; j += 1) cost[j] = j
    for (let i = 1; i <= n; i += 1) {
      const a = chars[coreIndex[i - 1] as number] as string
      for (let j = 1; j <= m; j += 1) {
        const same = a.toLowerCase() === (asr[j - 1] as Char).ch.toLowerCase() ? 0 : 1
        const diag = (cost[(i - 1) * width + j - 1] as number) + same
        const up = (cost[(i - 1) * width + j] as number) + 1
        const left = (cost[i * width + j - 1] as number) + 1
        cost[i * width + j] = Math.min(diag, up, left)
      }
    }
    let i = n
    let j = m
    while (i > 0 && j > 0) {
      const here = cost[i * width + j] as number
      const a = chars[coreIndex[i - 1] as number] as string
      const diff = a.toLowerCase() === (asr[j - 1] as Char).ch.toLowerCase() ? 0 : 1
      if (here === (cost[(i - 1) * width + j - 1] as number) + diff) {
        const hit = asr[j - 1] as Char
        // 替换（同音字认错）也用它的时间，只是不计入匹配率
        times[i - 1] = { startMs: hit.startMs, endMs: hit.endMs }
        if (diff === 0) matched += 1
        i -= 1
        j -= 1
      } else if (here === (cost[(i - 1) * width + j] as number) + 1) {
        i -= 1
      } else {
        j -= 1
      }
    }
  }
  if (matched / n < 0.4) return null
  // 没对上的字：在前后已知时间之间线性插值
  const firstStart = (asr[0] as Char).startMs
  const lastEnd = (asr[m - 1] as Char).endMs
  for (let k = 0; k < n; k += 1) {
    if (times[k]) continue
    let before = k - 1
    while (before >= 0 && !times[before]) before -= 1
    let after = k + 1
    while (after < n && !times[after]) after += 1
    const from = before >= 0 ? (times[before] as { endMs: number }).endMs : firstStart
    const to = after < n ? (times[after] as { startMs: number }).startMs : lastEnd
    const slots = after - before
    const step = Math.max(0, to - from) / Math.max(1, slots)
    const offset = k - before
    times[k] = { startMs: from + step * (offset - 1), endMs: from + step * offset }
  }
  // 时间必须跟着字序单调不减：转写偶尔有时间戳倒挂，下游谁按时间排一下序，字就换了位置（「它面的积」）
  for (let k = 1; k < n; k += 1) {
    const prev = times[k - 1] as { startMs: number; endMs: number }
    const cur = times[k] as { startMs: number; endMs: number }
    if (cur.startMs < prev.startMs) times[k] = { startMs: prev.startMs, endMs: Math.max(prev.startMs, cur.endMs) }
  }
  const out: SplitWord[] = []
  let core = 0
  let lastMs = firstStart
  chars.forEach((ch, index) => {
    if (coreIndex[core] === index) {
      const time = times[core] as { startMs: number; endMs: number }
      out.push({ word: ch, startMs: time.startMs, endMs: time.endMs })
      lastMs = time.endMs
      core += 1
    } else {
      // 标点 / 空格：零时长，只当断句标记
      out.push({ word: ch, startMs: lastMs, endMs: lastMs })
    }
  })
  return out
}

/**
 * 一段文案（没有时间戳）→ 若干条字幕，时长按字数比例分配。
 *
 * 给 `add_subtitle` 这类「模型自己写字幕文案」的入口用：模型经常一次塞进一整句
 * 二十几个字，旧逻辑原样落一条，渲染时折成两行。现在按同一套规则切开。
 */
export function splitTextToCues(
  text: string,
  startMs: number,
  durationMs: number,
  options: SubtitleSplitOptions = {}
): SubtitleCue[] {
  const chars = [...text]
  if (!chars.length) return []
  const step = Math.max(1, durationMs) / chars.length
  const words: SplitWord[] = chars.map((ch, index) => ({
    word: ch,
    startMs: startMs + step * index,
    endMs: startMs + step * (index + 1)
  }))
  // 没有真实停顿信息，停顿切句关掉，只按标点和词切
  const cues = splitTranscriptToCues(words, { ...options, pauseMs: Number.POSITIVE_INFINITY, mergeGapMs: Number.POSITIVE_INFINITY })
  // 首尾对齐到给定区间，中间相接，避免字幕之间出现闪烁的空隙
  return cues.map((cue, index) => ({
    text: cue.text,
    startMs: index === 0 ? Math.round(startMs) : cue.startMs,
    endMs: index === cues.length - 1 ? Math.round(startMs + durationMs) : (cues[index + 1] as SubtitleCue).startMs
  }))
}
