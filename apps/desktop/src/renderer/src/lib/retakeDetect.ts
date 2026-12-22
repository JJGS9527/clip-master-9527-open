/**
 * 口误重说检测（find_retakes 的算法部分，纯函数，没有工程依赖，tmp-audit 里能直接跑）。
 *
 * 规则来源：chengfeng-videocut 的语义删除判例（只借规则，代码自写）——
 * - **删前保后**：前一次不完整 / 说错的表达删掉，后一次完整重说的保留；
 * - **按播放顺序判断**：词流是剪辑后时间线上的播放顺序（不是素材里的顺序），剪过的地方两句可能刚好挨着；
 * - 五类：整句重录 / 句内重复（只删前面那截）/ 残句连缀（连续几个起头一起删）/ 分叉重说（同开头后半不同，高风险）/
 *   英文卡壳（词头、字母重复）；外加连串语气词（≥2 个连着才算，单个自然语气词保留）。
 * - **风险**：前面那截完整包含在后面一句里（只是没说完 / 多了个字）= 低；整句级、分叉、改了专名数字 = 高（要看上下文复核）。
 *
 * 判定都在归一化字符上做（全角转半角、小写、去掉空白和标点），所以 ASR 分词粗细不影响。
 */

export type RetakeToken = {
  /** 显示用原文 */
  text: string
  /** 素材时间（毫秒） */
  startMs: number
  endMs: number
  clipId: string
  /** 时间线帧（排序 / 报时用） */
  tlStart: number
  /** 和前一个词之间的静音（同一素材内，毫秒） */
  gapMs: number
}

export type RetakeKind = 'retake' | 'inline-repeat' | 'fork' | 'stutter' | 'stutter-en' | 'filler-run' | 'filler'

export type RetakeCandidate = {
  kind: RetakeKind
  risk: 'low' | 'high'
  /** 删除的词（含）范围 */
  from: number
  to: number
  /** 保留的那一遍从这个词开始（语气词类 = to + 1） */
  keepFrom: number
  /** 同一句说了几遍（含保留的那遍） */
  attempts: number
  why: string
}

export type RetakeOptions = {
  /** 一次起头最长多少字（超过就不当成「同一句重说」），默认 48 */
  maxAttemptChars?: number
  /** 两遍之间最远多少帧，默认 25 秒 */
  maxSpanFrames?: number
  fps?: number
  /** 查不查语气词，默认查 */
  fillers?: boolean
}

const norm = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '')
const CJK = /[\u3400-\u9fff]/
const LATIN = /^[a-z0-9]+$/

/** 叠词 / 常见重复用法：不是卡壳 */
const REDUP = new Set(
  '看看 想想 试试 听听 说说 走走 聊聊 谈谈 问问 等等 谢谢 刚刚 常常 天天 人人 个个 慢慢 好好 渐渐 偷偷 悄悄 往往 明明 白白 轻轻 静静 早早 多多 大大 小小 宝宝 妈妈 爸爸 哥哥 姐姐 弟弟 妹妹 爷爷 奶奶 星星 默默 稍稍 处处 时时 年年 家家 哈哈 嘻嘻 呵呵 嗯嗯 对对 是是 行行 来来 快快 乖乖 漂漂 亮亮 干干 净净 清清 楚楚 高高 兴兴 仔仔 细细 简简 单单'.split(' ')
)
const EMPHATIC = new Set(['对', '好', '是', '嗯', '行', '来', '快', '走', '哈', '不'])
/** 口吃最常卡的单字：没停顿也算卡壳（我我觉得、这这个、因因为） */
// 会（去会会他）、可（可可）、被（被子）、让（让让）这类能叠用的字不放进来
const STUTTER_CHARS = new Set(['我', '你', '他', '她', '它', '这', '那', '就', '在', '有', '要', '能', '因', '所', '但', '如', '其', '还', '也', '都', '把'])
/** 迟疑音：连着两个以上算「连串语气词」；单个只算这几个（呃 / 额 / um / uh / er） */
const FILLER_CHARS = /^(嗯|呃|额|唔|啊|哦|噢|欸|诶|哎|呐|um|umm|uh|uhm|er|erm|hmm|mm|ah|eh)+$/
const SINGLE_FILLER = /^(呃|额|呃呃|额额|um|umm|uh|uhm|er|erm)$/

function lcp(S: string, a: number, b: number): number {
  let k = 0
  while (a + k < S.length && b + k < S.length && a + k < b && S[a + k] === S[b + k]) k += 1
  return k
}

/** 前一截是不是后一截（开头一段）的子序列：只差几个字（「最近我就关心」→「最近我就很关心」） */
function isSubsequence(needle: string, hay: string): boolean {
  let i = 0
  for (let k = 0; k < hay.length && i < needle.length; k += 1) if (hay[k] === needle[i]) i += 1
  return i === needle.length
}

/** 最长公共子序列长度（只用在 ≤ 16 字的开头，量「同一句的不同说法」有多像） */
function lcsLen(a: string, b: string): number {
  const dp = new Array<number>(b.length + 1).fill(0)
  for (let i = 1; i <= a.length; i += 1) {
    let prev = 0
    for (let j = 1; j <= b.length; j += 1) {
      const tmp = dp[j]
      dp[j] = a[i - 1] === b[j - 1] ? prev + 1 : Math.max(dp[j], dp[j - 1])
      prev = tmp
    }
  }
  return dp[b.length]
}

export function detectRetakes(tokens: RetakeToken[], opts: RetakeOptions = {}): RetakeCandidate[] {
  const fps = opts.fps ?? 30
  const MAXA = opts.maxAttemptChars ?? 48
  const MAXSPAN = opts.maxSpanFrames ?? Math.round(fps * 25)
  const N = tokens.length
  const norms = tokens.map((t) => norm(t.text))
  // 字符串 + 每个词在里面的起点（空词 = 纯标点，-1）
  let S = ''
  const cs: number[] = []
  for (const n of norms) {
    cs.push(n ? S.length : -1)
    S += n
  }
  const words = tokens.map((_, i) => i).filter((i) => cs[i] >= 0)
  const out: RetakeCandidate[] = []

  // ── 1. 重说：在每个可能的「重新开口」位置 j，往回找同一句的前几次起头 i ──
  for (let wj = 1; wj < words.length; wj += 1) {
    const j = words[wj]
    const cj = cs[j]
    const pauseBefore = tokens[j].gapMs
    const cjk = CJK.test(S[cj] ?? '')
    let best: { i: number; kind: RetakeKind; risk: 'low' | 'high'; why: string } | null = null
    for (let wi = wj - 1; wi >= 0; wi -= 1) {
      const i = words[wi]
      const ci = cs[i]
      const A = cj - ci
      if (A > MAXA) break
      if (tokens[j].tlStart - tokens[i].tlStart > MAXSPAN) break
      const L = lcp(S, ci, cj)
      if (L === 0) continue
      const attempt = S.slice(ci, cj)
      const after = S.slice(cj, cj + A + 4)
      // 叠词 / 强调重复（看看、对对对）不算
      if (A <= 2 && (REDUP.has(S.slice(ci, ci + 2)) || (A === 1 && EMPHATIC.has(attempt)))) continue
      let hit: { kind: RetakeKind; risk: 'low' | 'high'; why: string } | null = null
      if (L >= A && A >= 1) {
        // 前一截完整出现在后一句开头：没说完 / 卡了一下就重来
        if (A <= 2) {
          // 一两个字的重复：有停顿、或者是常见的卡壳字（我 / 这 / 就 / 因…），才算卡壳；「一个一个」这种 AB AB 不算
          // 卡住的那个字自己得是一句话的开口（前面有停顿 / 是第一个词），「给我 / 我看」里的「我」是上一句的尾巴
          const opensPhrase = wi === 0 || tokens[i].gapMs >= 80 || cs[i - 1] === -1
          if (cjk && opensPhrase && !attempt.startsWith('一') && (pauseBefore >= 80 || (A === 1 && STUTTER_CHARS.has(attempt)))) {
            hit = { kind: 'stutter', risk: 'low', why: `「${attempt}」重复了一下才接着说（卡壳），删前保后` }
          }
        } else if (A <= 6 && pauseBefore >= 250 && tokens[j].tlStart > tokens[i].tlStart) {
          hit = { kind: 'inline-repeat', risk: 'high', why: `「${attempt}」连说了两遍、中间停了一下：可能是重来，也可能是故意强调（「很重要，很重要」），读上下文再定` }
        } else {
          hit = {
            kind: A >= 10 ? 'retake' : 'inline-repeat',
            risk: A >= 10 ? 'high' : 'low',
            why: A >= 10 ? '整句重录：前一遍完整包含在后一遍里（后一遍更完整），删前保后；整句级删除要读上下文确认' : '同一个起头说了两遍，前一截完整包含在后一句里，只删前面那截'
          }
        }
      } else if (L >= 3 && isSubsequence(attempt, after)) {
        hit = { kind: 'inline-repeat', risk: 'low', why: '前一截是后一句少了几个字的版本（只差一两个字），删前保后' }
      } else if (L >= 3) {
        const head = Math.min(A, 16)
        const sim = lcsLen(attempt.slice(0, head), S.slice(cj, cj + head)) / head
        if ((L >= Math.max(4, Math.ceil(A * 0.5)) || (sim >= 0.6 && L >= 3)) && pauseBefore >= 120) {
          const names = (attempt.match(/[a-z]{3,}/g) ?? []).filter((w) => !S.slice(cj, cj + A + 12).includes(w))
          hit = {
            kind: 'fork',
            risk: 'high',
            why:
              (names.length ? `前一遍的「${names.join('、')}」后一遍没有（可能是说错 / 听错的专名，改口了）；` : '') +
              '同一个开头、后半句不一样（分叉重说）：两遍信息相同取后一遍；前一遍有后一遍没有的独立信息就不是重复，不要删'
          }
        }
      }
      if (hit) best = { i, ...hit }
    }
    if (!best) continue
    const firstDel = best.i
    const lastDel = words[wj - 1] ?? firstDel
    // 删掉的那截里同一个开头出现了几次 = 前面起了几次头（R1：一句录了三遍）
    const opening = S.slice(cj, cj + Math.min(4, lcp(S, cs[firstDel], cj)))
    let starts = 0
    if (opening.length >= 2) for (let p = S.indexOf(opening, cs[firstDel]); p >= 0 && p < cj; p = S.indexOf(opening, p + 1)) starts += 1
    const attempts = Math.max(2, starts + 1)
    if (attempts >= 3) {
      best.kind = 'retake'
      best.why = `同一句起头说了 ${attempts} 遍，只留最后完整的一遍（删前保后）；整句级删除要读上下文确认`
      best.risk = 'high'
    }
    out.push({ kind: best.kind, risk: best.risk, from: firstDel, to: lastDel, keepFrom: j, attempts, why: best.why })
  }

  // ── 2. 英文卡壳：词头 / 字母重复（C Codex、the the）──
  for (let w = 0; w + 1 < words.length; w += 1) {
    const a = words[w]
    const b = words[w + 1]
    const na = norms[a]
    const nb = norms[b]
    if (!LATIN.test(na) || !LATIN.test(nb) || /^\d+$/.test(na)) continue
    if (nb.startsWith(na) && (na.length < nb.length || ['the', 'a', 'i', 'to', 'and', 'we', 'it', 'you'].includes(na))) {
      out.push({
        kind: 'stutter-en',
        risk: na === nb && ['that', 'had', 'is'].includes(na) ? 'high' : 'low',
        from: a,
        to: a,
        keepFrom: b,
        attempts: 2,
        why: na === nb ? `英文词「${tokens[a].text}」连说了两遍` : `英文词头「${tokens[a].text}」卡了一下才说出「${tokens[b].text}」`
      })
    }
  }

  // ── 3. 语气词：连着 ≥2 个一组删；单个只删呃 / 额 / um / uh ──
  if (opts.fillers !== false) {
    for (let w = 0; w < words.length; w += 1) {
      const a = words[w]
      if (!FILLER_CHARS.test(norms[a])) continue
      let e = w
      while (e + 1 < words.length && FILLER_CHARS.test(norms[words[e + 1]])) e += 1
      const run = e - w + 1
      const text = words.slice(w, e + 1).map((k) => tokens[k].text).join('')
      if (run >= 2 || norms[a].length >= 2) out.push({ kind: 'filler-run', risk: 'low', from: a, to: words[e], keepFrom: words[e + 1] ?? words[e] + 1, attempts: 1, why: `连串迟疑音「${text}」` })
      else if (SINGLE_FILLER.test(norms[a])) out.push({ kind: 'filler', risk: 'low', from: a, to: a, keepFrom: words[w + 1] ?? a + 1, attempts: 1, why: `单独的迟疑音「${text}」（不表态度）` })
      w = e
    }
  }

  return mergeChains(out, N)
}

/**
 * 链式合并：A 保留的那一遍又被 B 当成「前一次」删掉 → 同一句说了三遍以上，合成一条（删到最后一遍之前）。
 * 范围互相包含 / 重叠的也合并，风险取高的。
 */
function mergeChains(list: RetakeCandidate[], N: number): RetakeCandidate[] {
  const sorted = list.slice().sort((a, b) => a.from - b.from || b.to - a.to)
  const merged: RetakeCandidate[] = []
  for (const c of sorted) {
    const last = merged[merged.length - 1]
    if (last && c.from <= last.keepFrom && c.to >= last.from) {
      const keepFrom = Math.max(last.keepFrom, c.keepFrom)
      const chain = last.keepFrom >= c.from && last.keepFrom <= c.to
      last.from = Math.min(last.from, c.from)
      last.to = Math.max(last.to, c.to)
      last.keepFrom = Math.min(N, keepFrom)
      last.attempts = chain ? last.attempts + c.attempts - 1 : Math.max(last.attempts, c.attempts)
      if (c.risk === 'high') last.risk = 'high'
      if (chain) {
        last.kind = 'retake'
        last.why = `同一句起头说了 ${last.attempts} 遍，只留最后完整的一遍（删前保后）；` + (last.risk === 'high' ? '整句级删除要读上下文确认' : '')
      }
      continue
    }
    merged.push({ ...c })
  }
  return merged
}
