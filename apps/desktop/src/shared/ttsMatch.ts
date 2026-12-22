/**
 * 配音质检的比字（ttsRobust.ts 用）：原文和转写统一写法后比最长公共子序列，外加「开头几个字对没对上」。
 * 纯函数，不依赖 electron，tmp-audit/tts-quality/norm-test.ts 直接跑。
 */
import { toSimplified } from './zhT2S'

/** 计字：去掉空白和标点 */
export function plainChars(text: string): string {
  return text.replace(/[\s\p{P}\p{S}]/gu, '')
}

const CN_DIGITS = '零一二三四五六七八九'
/** 整数按读法写成汉字（20 → 二十，1960 → 一千九百六十，16 → 十六） */
function readInteger(digits: string): string {
  const s = digits.replace(/^0+(?=\d)/, '')
  if (s.length > 12) return Array.from(s, (d) => CN_DIGITS[Number(d)]).join('')
  const n = Number(s)
  if (n === 0) return '零'
  const units = ['', '十', '百', '千']
  const four = (v: number): string => {
    let out = ''
    let zero = false
    for (let i = 3; i >= 0; i -= 1) {
      const d = Math.floor(v / 10 ** i) % 10
      if (d === 0) {
        if (out) zero = true
        continue
      }
      if (zero) out += '零'
      zero = false
      out += CN_DIGITS[d] + units[i]
    }
    return out
  }
  const parts: string[] = []
  const big = ['', '万', '亿']
  let v = n
  let k = 0
  while (v > 0) {
    const chunk = v % 10000
    const higher = v >= 10000
    if (chunk) parts.unshift((higher && chunk < 1000 ? '零' : '') + four(chunk) + big[k])
    else if (parts.length && !parts[0].startsWith('零')) parts.unshift('零')
    v = Math.floor(v / 10000)
    k += 1
  }
  let out = parts.join('').replace(/零+$/, '')
  // 10–19 口语读「十几」，不读「一十几」
  if (/^一十/.test(out)) out = out.slice(1)
  return out
}

/**
 * 质检比字前的统一写法：原文和转写写法不同但念的是同一个音，不能算念错。
 * - 本地 Whisper 转写有时出繁体（「法軍開進了傳說中的」）→ 转简体；
 * - 阿拉伯数字按读法换成汉字：「1890年」念「一八九零年」（年份逐位读），「20日」念「二十日」，「3.5」念「三点五」；
 * - 〇 → 零，两 → 二（「两个月」常被转写成「二个月」或反过来）。
 * 以前不统一写法，带数字的句子天生就对不上几个字，质检线只好放松，开头念糊了也过得去。
 */
export function normalizeForMatch(text: string, language: string = 'zh'): string {
  if (language !== 'zh' && language !== 'yue') return normalizeForeign(text)
  let s = toSimplified(text)
  if (language === 'yue') s = cantoneseToMandarin(s)
  s = s.replace(/(\d+)\.(\d+)/g, (_m, a: string, b: string) => `${readInteger(a)}点${Array.from(b, (d) => CN_DIGITS[Number(d)]).join('')}`)
  // 三四位数 + 年 = 年份，逐位读；两位数 + 年多半是「16年」这种年数，按数读
  s = s.replace(/(?<!\d)\d{3,4}(?=年(?!代))/g, (m) => Array.from(m, (d) => CN_DIGITS[Number(d)]).join(''))
  s = s.replace(/\d+/g, (m) => readInteger(m))
  s = s.replace(/〇/g, '零').replace(/两/g, '二')
  return plainChars(s).toLowerCase()
}

/**
 * 粤语稿：whisper（small 没有粤语）把粤语听成普通话用字（嘅 → 的、嚟 → 来），两边都换成普通话用字再比。
 */
const YUE_TO_ZH: Record<string, string> = { 嘅: '的', 嚟: '来', 喺: '在', 咗: '了', 哋: '们', 佢: '他', 冇: '没', 唔: '不', 係: '是', 嗰: '那', 啲: '些', 咁: '这么', 乜: '什么', 嘢: '东西', 睇: '看', 攞: '拿', 俾: '给', 畀: '给', 点样: '怎样', 今日: '今天' }
function cantoneseToMandarin(s: string): string {
  let out = s
  for (const [k, v] of Object.entries(YUE_TO_ZH)) out = out.split(k).join(v)
  return out
}

/**
 * 拼音文字（英 / 西 / 俄…）：小写、去掉重音（vídeo = video）、去标点空白；数字两边都去掉 ——
 * 原文写「2025」，whisper 有时写数字有时写成词（twenty twenty-five），按数字比不公平，多出来的字由 matchScore 的长度惩罚兜着。
 */
function normalizeForeign(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\d+/g, '')
    .replace(/[\s\p{P}\p{S}]/gu, '')
}

function lcsLength(a: string[], b: string[]): number {
  const prev = new Array<number>(b.length + 1).fill(0)
  const row = new Array<number>(b.length + 1).fill(0)
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) row[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], row[j - 1])
    for (let j = 0; j <= b.length; j += 1) prev[j] = row[j]
  }
  return prev[b.length]
}

/** 开头几个字对上了多少：原文前 4 个字在转写前 6 个字里能对上几个（拼音文字按字母：前 12 个对转写前 16 个） */
const HEAD_CHARS = 4
export function headScore(target: string, heard: string, language: string = 'zh'): number {
  const han = language === 'zh' || language === 'yue'
  const want = han ? HEAD_CHARS : 12
  const a = Array.from(normalizeForMatch(target, language)).slice(0, want)
  const b = Array.from(normalizeForMatch(heard, language)).slice(0, want + (han ? 2 : 4))
  if (a.length < want) return 1
  if (!b.length) return 0
  return lcsLength(a, b) / a.length
}

/** 原文里没有、模型自己加出来的语气声（笑声、哼声、气声被转写出来的样子） */
const STRAY_SOUNDS = '哼嗯啊哈嘿嘻呵呃唉哎噢哦喔呀呐咯嗷嘶呼'
/**
 * 段首 / 段尾多出来的语气声：转写的第一个 / 最后一个字是语气字，原文对应位置却不是。
 * 2026-11-29 CosyVoice3 一段念完「不少人死在工地上」后又冒出一声「哼」；这种多一个字的总分不受影响，要单独查。
 */
export function straySounds(target: string, heard: string, language: string = 'zh'): string[] {
  const out: string[] = []
  // 语气字表是中文的；粤语稿本来就满是「啊、呀、喎」，不查
  if (language !== 'zh') return out
  const a = normalizeForMatch(target)
  const b = normalizeForMatch(heard)
  if (!a || !b) return out
  const bFirst = Array.from(b)[0]
  const bLast = Array.from(b).slice(-1)[0]
  if (STRAY_SOUNDS.includes(bFirst) && !a.startsWith(bFirst)) out.push(`开头多了「${bFirst}」`)
  if (STRAY_SOUNDS.includes(bLast) && !a.endsWith(bLast)) out.push(`结尾多了「${bLast}」`)
  return out
}

/** 最长公共子序列占原文的比例（统一写法后只比汉字 / 字母 / 数字，见 normalizeForMatch） */
export function matchScore(target: string, heard: string, language: string = 'zh'): number {
  const a = Array.from(normalizeForMatch(target, language))
  const b = Array.from(normalizeForMatch(heard, language))
  if (!a.length) return 1
  if (!b.length) return 0
  const lcs = lcsLength(a, b)
  // 念出来比原文多出一大截（乱码、重复）也要扣分
  // 拼音文字放宽到 1.6 倍：原文的「2025」whisper 可能写成「twenty twenty-five」，一下多出十几个字母
  const room = language === 'zh' || language === 'yue' || language === 'ja' ? 1.25 : 1.6
  const extra = Math.max(0, b.length - a.length * room) / a.length
  return Math.max(0, lcs / a.length - extra * 0.5)
}
