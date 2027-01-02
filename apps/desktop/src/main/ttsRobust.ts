import { DASHAN_HZ, DASHAN_MAX_CHARS, DASHAN_NAME, DASHAN_SEEDS, dashanReadingMismatch } from '../shared/dashanVoice'
import { dashanDrift, dashanColorCost, polishDashanPcm } from './dashanPitch'
import { writeFile as writeDashanPcm } from 'node:fs/promises'
import { wavBytes as dashanWav } from './ttsMaster'
/**
 * 本地 VoxCPM2 配音的「稳定版」流程：固定音色 + 按句分段合成 + 每段转写质检 + 拼接。
 *
 * 2026-11-15 的日志（一条 290 字的口播稿，AI 来回配了 11 次）暴露了直接整段扔给 VoxCPM2 的几个问题：
 * - **音色不统一 / 普通话里冒方言**：没给参考音频时 VoxCPM2 每次随机「抽」一个说话人，文字一变人声就变；
 * - **丢句**：长文本切块续写（text_chunk_size=120, continuation）时，后一块开头的句子会被吞掉
 *   （「口癖、气口、重来的句子……」整句没了、「第三步」没了）；
 * - **结尾念成乱码**：最后一块越念越飘，转写出来是「猴其汉 逃避干嘛地价 反呼」；
 * - **同样的文字重配结果一模一样**：引擎默认种子固定（1234），AI 发现有错重配同一段字，拿回的是同一个错的文件，
 *   于是它开始改稿、删片段、开新时间线，时间线就乱了。
 *
 * 这里的做法：
 * 1. 音色锚点：用户给了参考音频就用它；没给就用音色设计（文本开头的「(描述)」，VoxCPM2 原生支持、不会念出来）
 *    合成一句固定的开场白当锚点，转写验过、存在 userData/tts-voices 里 —— 之后每一段、每一次配音都克隆这同一个声音；
 * 2. 分段：按句子切、几句拼成一段（每段不超过 SEG_CHARS 字），整句不拆；[停顿] / [长停顿] / 空行 变成段间的静音；
 * 3. 质检：每段合成完马上本地转写，和这一段的文字比字（最长公共子序列占比）、看语速是否离谱；
 *    不合格就换种子重配（常规最多 SEG_TRIES 次，猪大山按固定候选数），留最好的那一次；
 * 4. 拼接：每段裁掉首尾静音，按句间 / 段间 / 停顿标签的时长插静音拼成一条；要变速用 atempo（VoxCPM2 不收语速）。
 * 质检结果（几段、重配了几段、还有哪几句没对上）交回给调用方，AI 据此决定要不要改写那几句，而不是盲目重配。
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { copyFile, mkdir, open, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { app } from 'electron'
import type { TtsRequest, TtsResult } from '../shared/tts'
import { audioCppRunQueued } from './audioCpp'
import { transcribeAssetQueued } from './asrService'
import { runFfmpeg } from './ffmpeg'
import { mainCount, mainLog } from './fileLog'
import { ttsDir } from './paths'
import { analyzeVoice, decodeTtsPcm, soundsMuffled } from './ttsMaster'
import { QWEN_CUSTOM } from '../shared/qwenCustomVoice'
import { RYAN_CHARS, intactRead, registerCost, speechRegister, type Register } from './ryanNarration'
import { effectiveTtsLanguage, ttsLanguageById } from '../shared/ttsLanguage'
import { toTraditionalForCantonese } from '../shared/zhS2T'
import { headScore, matchScore, normalizeForMatch, plainChars, straySounds } from '../shared/ttsMatch'

/** 一段最多多少字（中文按字、英文按字母算；整句不拆，所以个别段会超一点） */
const SEG_CHARS = 46
/** 一句超过这么长才在逗号处拆开 */
const LONG_SENTENCE = 70
/** 每段最多合成几次（第一次 + 换种子重配） */
const SEG_TRIES = 3
/**
 * 前 3 个是逐段质检用的；音色锚点要挑不闷的，会把 6 个都试到。
 * 2026-11-29 用 6 句（含年份开头、普通开头）× 8 个种子测 VoxCPM2 段首：1234（引擎默认、以前排第一）有 3 句开头念糊
 * （「1960年」→「他表九零年」），2468 有 2 句、7777 有 1 句，3141 / 5926 / 9091 都没有 —— 1234 挪到最后。
 * 音色不受种子影响（参考音频锁着，CAM++ 声纹核对过），换的只是这一段怎么念。
 */
const SEEDS = [3141, 5926, 9091, 7777, 2468, 1234]
/** 音色锚点最多试几个种子 */
const ANCHOR_TRIES = 6
/**
 * 粤语的及格线放低：whisper small 没有粤语，只能当普通话听，粤语字（嘅 / 嚟）换成普通话字再比也对不齐全。
 */
function passScoreFor(language: string): number {
  return language === 'yue' ? 0.6 : PASS_SCORE
}
/** 质检通过线：转写和原文的字对上多少 */
const PASS_SCORE = 0.72
/**
 * 粤语用 SenseVoice 核对时，没对齐全就接着换种子（最多 SEEDS 全部 6 个），留对上最多的那次。
 * 2026-12-01 实测：「跟住，将节奏收紧，最后加埋字幕同音乐」VoxCPM2 换种子时有的一字不差，有的念成「褶奏」「音约」，
 * 每处只错一两个字，总分照样过 0.6 的线，以前第一次过线就收了。及格线不变（没对上的照旧报出来）。
 */
const YUE_GOOD = 0.97
/** 句间、段落间默认的静音（秒） */
const GAP_SENTENCE = 0.26
const GAP_PARAGRAPH = 0.5
const GAP_PAUSE = 0.55
const GAP_LONG_PAUSE = 1.0

const ANCHOR_TEXT = '大家好，欢迎来到我的频道，今天我们一起聊一个很实用的话题。'
const DEFAULT_DESIGN = '年轻女性，标准普通话，声音清亮自然，吐字清晰，语速适中'

export type TtsQc = {
  /** 分了几段 */
  segments: number
  /** 有几段是重配过才过的 */
  retried: number
  /** 重配几次还没对上的（文字、转写出来的、对上的比例） */
  bad: Array<{ text: string; heard: string; score: number }>
  /** 音色从哪来 */
  voice: string
}

type Piece = { text: string; gapAfter: number }

/**
 * 文案 → 一段段要念的字 + 段后静音。
 * - 「(描述)」开头 = 音色设计（交给调用方，不念）
 * - [停顿] / [长停顿] / 空行 → 静音；别的 [..] 标签、（小声）这种表演括注 VoxCPM2 不认，去掉免得念出来
 */
export function splitScript(raw: string, language: string = 'zh', continuousLimit?: number): { design?: string; pieces: Piece[] } {
  /**
   * 拼音文字（英 / 西 / 俄）：句末多一个「.」（小数点先保护起来）、句子之间拼回去要补空格、
   * 段长按字母算（一个汉字约等于三四个字母），所以上限放大到 160 / 230。
   */
  const han = language === 'zh' || language === 'yue' || language === 'ja'
  const segChars = continuousLimit ?? (han ? SEG_CHARS : 160)
  const longSentence = continuousLimit ?? (han ? LONG_SENTENCE : 230)
  const join = (a: string, b: string): string => (han || !a ? a + b : `${a} ${b}`)
  let text = raw.replace(/\r/g, '').trim()
  let design: string | undefined
  const lead = /^[(（]([^()（）\n]{2,60})[)）]\s*/.exec(text)
  if (lead && !/^[\u4e00-\u9fff]{1,6}$/.test(lead[1])) {
    design = lead[1].trim()
    text = text.slice(lead[0].length)
  }
  // 停顿标签先换成占位符，再统一切
  text = text
    .replace(/\[(长停顿|long[ _-]?pause)\]/gi, '\u0002')
    .replace(/\[(停顿|pause)\]/gi, '\u0001')
    .replace(/\[[^\]\n]{1,12}\]/g, '')
    .replace(/[（(][\u4e00-\u9fff]{1,6}[）)]/g, '')
  type Sent = { text: string; gapAfter: number }
  const sents: Sent[] = []
  const paragraphs = text.split(/\n\s*\n+/)
  paragraphs.forEach((para, pi) => {
    const flat = han
      ? (continuousLimit ? para.replace(/([。！？!?；;，,、])\s*\n+/g, '$1') : para).replace(/\n+/g, '。').replace(/。{2,}/g, '。')
      : para.replace(/\n+/g, '. ').replace(/(\d)\.(\d)/g, '$1\u0003$2')
    // 句末标点 / 停顿占位符处断开（标点留在句子里）
    const parts = (han
      ? flat.match(/[^。！？!?；;\u0001\u0002]+[。！？!?；;]*|[\u0001\u0002]/g)
      : flat.match(/[^。！？!?；;.\u0001\u0002]+[。！？!?；;.…]*|[\u0001\u0002]/g)) ?? []
    for (const part of parts) {
      if (part === '\u0001' || part === '\u0002') {
        const last = sents[sents.length - 1]
        if (last) last.gapAfter = Math.max(last.gapAfter, part === '\u0002' ? GAP_LONG_PAUSE : GAP_PAUSE)
        continue
      }
      const s = part.trim().replace(/\u0003/g, '.')
      if (!plainChars(s)) continue
      if (plainChars(s).length > longSentence) {
        // 太长的句子在逗号处拆成两三截（还是同一句，截间留很短的气口）
        const bits = s.match(/[^，,、]+[，,、]?/g) ?? [s]
        let cur = ''
        for (const bit of bits) {
          if (cur && plainChars(cur + bit).length > segChars) {
            sents.push({ text: cur.trim(), gapAfter: 0.12 })
            cur = ''
          }
          cur += bit
        }
        if (cur) sents.push({ text: cur, gapAfter: GAP_SENTENCE })
      } else sents.push({ text: s, gapAfter: GAP_SENTENCE })
    }
    const last = sents[sents.length - 1]
    if (last && pi < paragraphs.length - 1) last.gapAfter = Math.max(last.gapAfter, GAP_PARAGRAPH)
  })
  // 几句拼成一段：不超过 SEG_CHARS；遇到长停顿 / 段落就断开（那里本来就要插静音）
  // 无标点的粘贴稿也必须有上限。优先在已有句末和逗号处分开。
  const units: Sent[] = []
  for (const s of sents) {
    if (!continuousLimit || plainChars(s.text).length <= segChars) {
      units.push(s)
      continue
    }
    let chunk = '', count = 0
    for (const ch of s.text) {
      if (plainChars(ch) && ++count > segChars) {
        units.push({ text: chunk, gapAfter: 0.12 })
        chunk = ''
        count = 1
      }
      chunk += ch
    }
    units.push({ text: chunk, gapAfter: s.gapAfter })
  }
  const pieces: Piece[] = []
  let cur: Piece | null = null
  for (const s of units) {
    if (cur && (plainChars(cur.text + s.text).length > segChars || cur.gapAfter > GAP_SENTENCE + 0.01)) {
      pieces.push(cur)
      cur = null
    }
    if (!cur) cur = { text: s.text, gapAfter: s.gapAfter }
    else cur = { text: join(cur.text, s.text), gapAfter: s.gapAfter }
  }
  if (cur) pieces.push(cur)
  if (pieces.length) pieces[pieces.length - 1].gapAfter = 0
  return { design, pieces }
}

async function wavSeconds(path: string): Promise<number> {
  try {
    // 字节数 / 每秒字节数（WAV 头第 28 字节）。VoxCPM2 是 48k，CosyVoice3 24k、IndexTTS2 22.05k，不能写死 96000。
    // 只用来判语速离谱，不求精确（头和别的块忽略不计）
    const s = await stat(path)
    let byteRate = 96000
    const fd = await open(path, 'r')
    try {
      const head = Buffer.alloc(32)
      await fd.read(head, 0, 32, 0)
      if (head.toString('ascii', 0, 4) === 'RIFF' && head.toString('ascii', 8, 12) === 'WAVE') byteRate = head.readUInt32LE(28) || byteRate
    } finally {
      await fd.close()
    }
    return s.size / byteRate
  } catch {
    return 0
  }
}

async function heardText(path: string, tag: string, language: string = 'zh'): Promise<string | null> {
  const whisper = ttsLanguageById(language)?.whisper ?? 'zh'
  /**
   * 粤语：whisper small 没有粤语，把粤语听成乱七八糟的普通话（「跟住，将节奏收紧」→「根据这样启造烧梗」），
   * 质检会把念对的判成念错、反复重配。先用本地 sherpa 的 SenseVoice（认粤语）转，没装 / 失败再退回 whisper。
   */
  if (language === 'yue') {
    const sv = await transcribeAssetQueued({ assetId: `ttsqc-${tag}-yue`, filePath: path, force: true, providerId: 'sherpa', language: 'yue' })
    const t = sv.ok && sv.transcript ? sv.transcript.segments?.map((s) => s.text).join('') || sv.transcript.words.map((w) => w.word).join('') : ''
    if (t.trim()) return t
    // 没有 SenseVoice：whisper 判不了粤语，交给调用方跳过比字（只查语速）
    return null
  }
  const r = await transcribeAssetQueued({ assetId: `ttsqc-${tag}`, filePath: path, force: true, language: whisper })
  if (!r.ok || !r.transcript) return ''
  const segs = r.transcript.segments?.map((s) => s.text).join(whisper === 'zh' || whisper === 'ja' ? '' : ' ') ?? ''
  return segs || r.transcript.words.map((w) => w.word).join('')
}

type Synth = { path: string; heard: string; score: number; tries: number; register?: Register; drift?: number }
export type Narration = { anchor?: Register; prev?: Register; dashan?: boolean }
const resourceLimit = /out of memory|cuda.*(?:alloc|memory)|alloc.*fail|显存不足|内存不足|context length/i

/** 用某个种子合成一段字（各模型自己的调用方式） */
export type SeededSynth = (text: string, seed: number) => Promise<{ ok: boolean; path?: string; message?: string }>

/** VoxCPM2 的一次合成：克隆参考音频，或者音色设计（文本开头的「(描述)」） */
function voxcpmSynth(request: TtsRequest, voice: { ref?: string; refText?: string; design?: string }): SeededSynth {
  return (text, seed) =>
    audioCppRunQueued({
      task: 'tts',
      modelId: request.model || '',
      // 粤语稿换成繁体再送（念得准得多，见 shared/zhS2T.ts）；质检比字还是拿原文比
      text: ((t: string) => (voice.design ? `(${voice.design})${t}` : t))(
        effectiveTtsLanguage(request.language, text).id === 'yue' ? toTraditionalForCantonese(text) : text
      ),
      // VoxCPM2 只认 Auto，传了语种会被拒；念什么语言看文字本身
      voiceRef: voice.ref,
      referenceText: voice.ref ? voice.refText : undefined,
      requestOptions: { seed: String(seed) }
    })
}

/** 合成一段并质检；不合格换种子重配，返回最好的那次 */
async function synthChecked(
  synth: SeededSynth,
  text: string,
  tag: string,
  tries = SEG_TRIES,
  /** 转写过了之后的额外验收（音色锚点用它挑掉闷的）；验收没过的只在全都没过时才用 */
  accept?: (path: string) => Promise<boolean>,
  /** 这段字的语种（见 shared/ttsLanguage.ts）：转写语种、比字规则、语速范围都跟着它 */
  language: string = 'zh',
  firstSeed?: number,
  narration?: Narration
): Promise<(Synth & { accepted: boolean }) | { error: string }> {
  let best: (Synth & { accepted: boolean }) | null = null
  let lastError = ''
  const limit = language === 'yue' ? Math.max(tries, SEEDS.length) : tries
  for (let k = 0; k < limit; k += 1) {
    // 粤语多试的那几次只给「过了线但没对齐全」的段：到了原来的次数还没过线的，照原来收（不过线的多试也多半不过）
    if (k >= tries && !(best && best.score >= passScoreFor(language))) break
    const seed = narration?.dashan ? DASHAN_SEEDS[k % DASHAN_SEEDS.length]
      : k === 0 && firstSeed != null ? firstSeed : SEEDS[k % SEEDS.length]
    const r = await synth(text, seed)
    if (!r.ok || !r.path) {
      lastError = r.message || '本地 TTS 失败'
      if (narration && resourceLimit.test(lastError)) break
      continue
    }
    const heardOrNull = await heardText(r.path, `${tag}-${k}`, language)
    const pass = passScoreFor(language)
    // 转写判不了（粤语、本机没有 SenseVoice）：不比字，只看语速
    const judged = heardOrNull !== null
    const heard = heardOrNull ?? ''
    let score = judged ? matchScore(text, heard, language) : 1
    /**
     * 开头念糊了单独卡：2026-11-29 查「莫名其妙、很短的嘻嘻声」—— VoxCPM2 用种子 1234（引擎默认、也是以前每段第一次用的）
     * 时，一段的开头常念成含糊的怪音（「1960年」→「他表九零年」、「十九世纪」→「沙海尔世纪」），
     * 整段只错两三个字，总分照样过线。开头 4 个字对不上一半以上就当没过，换种子重配。
     */
    const head = judged ? headScore(text, heard, language) : 1
    if (head < 0.75) {
      score = Math.min(score, pass - 0.01)
      mainLog('tts', 'info', '分段开头念糊了', { 段: tag, 第几次: k + 1, 开头对上: Number(head.toFixed(2)), 原文: text.slice(0, 12), 听到: heard.slice(0, 12) })
    }
    // 段首 / 段尾多出来的语气声（「…工地上哼」）：同样当没过
    const stray = judged ? straySounds(text, heard, language) : []
    if (stray.length) {
      score = Math.min(score, pass - 0.01)
      mainLog('tts', 'info', '分段多了语气声', { 段: tag, 第几次: k + 1, 问题: stray, 听到: heard.slice(-12) })
    }
    // 语速离谱多半是吞字或拖成怪声：汉字一字 0.1–0.5 秒，拼音文字一个字母 0.025–0.2 秒
    const sec = await wavSeconds(r.path)
    const n = normalizeForMatch(text, language).length
    const [lo, hi] = language === 'zh' || language === 'yue' || language === 'ja' ? [0.1, 0.5] : [0.025, 0.2]
    if (n >= 6 && sec > 0 && (sec / n < lo || sec / n > hi)) score = Math.min(score, 0.5)
    let accepted = accept && score >= pass ? await accept(r.path) : true
    let register: Register | undefined
    let drift = 0
    if (narration) {
      if (heard && !intactRead(text, heard)) score = Math.min(score, pass - 0.01)
      if (narration.dashan && heard && dashanReadingMismatch(normalizeForMatch(text), normalizeForMatch(heard))) {
        // 交给现有候选重选和未通过提示，仍然只合成原稿。
        score = Math.min(score, pass - 0.02)
        mainLog('tts', 'info', '猪大山剪辑术语读音待复核', { 段: tag, 次数: k + 1 })
      }
      // ASR 服务可能未配置。即使没有转写也要测音区，并继续在 qc.bad 中标明文案未经核对。
      if (narration.dashan || score >= pass || !heard) {
        try {
          register = speechRegister(await decodeTtsPcm(r.path, 8000)) ?? undefined
          if (register) drift = narration.dashan ? dashanDrift(register, n < 7) : registerCost(register, narration.anchor, narration.prev)
          else if (narration.dashan && n > 6) drift = 4
          if (narration.dashan) {
            const cost = dashanColorCost(await decodeTtsPcm(r.path, 24000))
            if (cost) {
              drift = Math.max(drift, cost)
              mainLog('tts', 'info', '猪大山频谱复核偏差', { 段: tag, 次数: k + 1, 偏差: Number(cost.toFixed(2)) })
            }
          }
        } catch (e) {
          mainLog('tts', 'warn', '无法检查音区，保留转写结果', { 段: tag, 原因: String(e) })
        }
      }
      accepted = score >= pass && drift === 0
    }
    // 比字合格优先。几次都越出音区时，在内容合格的候选中兼顾偏移与错字。
    const rank = (s: number, d = 0) => narration ? (s >= pass ? 2 : 0) + s - Math.min(1, d * 0.12) : s
    if (!best || (accepted && !best.accepted) || (accepted === best.accepted && rank(score, drift) > rank(best.score, best.drift))) {
      best = { path: r.path, heard, score, tries: k + 1, accepted, register, drift }
    } else best.tries = k + 1
    // 粤语（SenseVoice 判过的）要对齐全才收；判不了的（没装 SenseVoice）照原来过线就收
    const good = language === 'yue' && judged ? Math.max(pass, YUE_GOOD) : pass
    if (accepted && score >= good) break
    if (narration && !heard && register && !drift && !best.heard) break
    if (score >= pass && accepted) {
      mainLog('tts', 'info', '粤语段过线但没对齐全，换种子再试', { 段: tag, 第几次: k + 1, 对上: Number(score.toFixed(2)), 听到: heard.slice(0, 40) })
      continue
    }
    if (score >= pass) {
      mainLog('tts', 'info', '转写对上了但验收没过，换种子重配', { 段: tag, 第几次: k + 1 })
      continue
    }
    mainLog('tts', 'info', '分段质检没过，换种子重配', { 段: tag, 第几次: k + 1, 对上: Number(score.toFixed(2)), 原文: text.slice(0, 40), 听到: heard.slice(0, 40) })
  }
  return best ?? { error: lastError || '本地 TTS 失败' }
}

type DefaultVoice = { ref: string; text: string }
let defaultVoiceCache: DefaultVoice | null | undefined
/**
 * 随包的默认音色（resources/mg/voices/voxcpm2-default.wav + 同名 json 里的原文）。
 * 以前没给参考音频时按 instruct 现做一个音色锚点：instruct 只要换个说法（「沉稳客观」「轻松调侃」）声音就换一个人，
 * 一个系列里每集的声音都不一样。现在 instruct 只描述语气、没说是什么样的声音时，一律克隆这个默认音色。
 */
export function defaultVoice(): DefaultVoice | null {
  if (defaultVoiceCache !== undefined) return defaultVoiceCache
  defaultVoiceCache = null
  const parts = ['mg', 'voices']
  const dirs = [join(app.getAppPath(), 'resources', ...parts), join(__dirname, '..', '..', 'resources', ...parts), join(process.resourcesPath ?? '', ...parts)]
  for (const dir of dirs) {
    const meta = join(dir, 'voxcpm2-default.json')
    if (!existsSync(meta)) continue
    try {
      const j = JSON.parse(readFileSync(meta, 'utf8')) as { file?: string; text?: string }
      const ref = join(dir, j.file || 'voxcpm2-default.wav')
      if (existsSync(ref) && j.text) {
        defaultVoiceCache = { ref, text: j.text }
        break
      }
    } catch (error) {
      mainLog('tts', 'warn', '默认音色的说明文件读不了', { meta, 原因: String(error) })
    }
  }
  if (!defaultVoiceCache) mainLog('tts', 'warn', '找不到随包的默认音色（resources/mg/voices/voxcpm2-default.*），退回按音色描述做锚点', { 找过: dirs })
  return defaultVoiceCache
}

/** instruct 里写了「是什么样的声音」（性别、年龄、音色）才当音色描述；只写语气 / 节奏的不换人 */
function describesVoice(instruct: string | undefined): boolean {
  const s = instruct?.trim() ?? ''
  return Boolean(s) && /男|女|童|孩子|小孩|老人|老年|老者|少年|少女|大叔|阿姨|奶奶|爷爷|嗓|声线|音色|声音|低沉|浑厚|沙哑|磁性|萝莉|御姐|青年|中年|baritone|male|female|voice/i.test(s)
}

/** 没给参考音频时的音色锚点（按音色描述各存一份，同一台电脑上所有工程都是同一个声音） */
async function anchorVoice(request: TtsRequest, design: string): Promise<{ ref: string; refText: string; note: string } | null> {
  const key = createHash('sha1').update(`${request.model || 'voxcpm2'}|${design}`).digest('hex').slice(0, 12)
  const dir = join(app.getPath('userData'), 'tts-voices')
  const file = join(dir, `voxcpm2-${key}.wav`)
  if (existsSync(file)) return { ref: file, refText: ANCHOR_TEXT, note: `固定音色「${design}」` }
  await mkdir(dir, { recursive: true })
  /**
   * 锚点不能闷：2026-11-29 实测同一段描述换种子，有的有效带宽 6.8kHz，有的只有 3.5kHz（像电话音、没有齿音），
   * 闷的那个存成锚点后整个系列都闷。转写对上了还要过这一关，6 个种子都闷才退而求其次。
   */
  const made = await synthChecked(voxcpmSynth(request, { design }), ANCHOR_TEXT, `anchor-${key}`, ANCHOR_TRIES, async (path) => {
    const p = await analyzeVoice(path)
    return !p || !soundsMuffled(p)
  })
  if ('error' in made) return null
  if (!made.accepted) {
    mainCount('tts.voxcpm2.anchorMuffled')
    mainLog('tts', 'warn', `音色锚点试了 ${ANCHOR_TRIES} 个种子都偏闷，用转写最好的那个`, { design })
  }
  if (made.score < 0.8) {
    mainLog('tts', 'warn', '音色锚点转写对不上，这次不锁音色', { 对上: made.score, 听到: made.heard })
    return null
  }
  await copyFile(made.path, file)
  mainLog('tts', 'info', '新建了配音音色锚点', { file, design })
  mainCount('tts.voxcpm2.anchorCreated')
  return { ref: file, refText: ANCHOR_TEXT, note: `固定音色「${design}」（第一次用，已存下）` }
}

/**
 * 各段响度对齐：每段是单独合成的，模型每次出声的音量不一样，拼起来某一句会突然变响。
 * 2026-11-29 一条 81 字三段的试听：CosyVoice3 最后一段比前两段响 3–4dB、VoxCPM2 响 2dB，听着就是「结尾一句声量变大」。
 * 按有声部分的 RMS 把每段拉到所有段的中位数，最多 ±6dB（再多多半是那段本身有问题，不硬拉）；差不到 0.5dB 的不动。
 */
async function segmentGains(paths: string[]): Promise<number[]> {
  if (paths.length < 2) return paths.map(() => 0)
  const levels: Array<number | null> = []
  const peaks: number[] = []
  for (const p of paths) {
    const prof = await analyzeVoice(p)
    levels.push(prof && Number.isFinite(prof.speechDb) ? prof.speechDb : null)
    peaks.push(prof?.peakDb ?? 0)
  }
  const known = levels.filter((v): v is number => v !== null).sort((a, b) => a - b)
  if (known.length < 2) return paths.map(() => 0)
  const target = known[Math.floor(known.length / 2)]
  const gains = levels.map((v, k) => {
    if (v === null) return 0
    // 往上提时峰值不能过 -1dB（拼接是 16 位，过了 0dB 就削波，事后修不回来）
    let g = Math.max(-6, Math.min(6, target - v))
    if (g > 0) g = Math.min(g, Math.max(0, -1 - peaks[k]))
    return Math.abs(g) < 0.5 ? 0 : Math.round(g * 10) / 10
  })
  if (gains.some((g) => g)) mainLog('tts', 'info', '分段响度对齐', { 各段有声响度: levels.map((v) => (v === null ? null : +v.toFixed(1))), 目标: +target.toFixed(1), 各段增益dB: gains })
  return gains
}

/** 拼接：每段裁首尾静音、按 gains 对齐响度，段间插静音；要变速就最后过一道 atempo */
async function joinPieces(paths: string[], gaps: number[], speed: number | undefined, out: string, gains: number[] = []): Promise<void> {
  const args: string[] = ['-y', '-v', 'error']
  for (const p of paths) args.push('-i', p)
  const chains: string[] = []
  const order: string[] = []
  paths.forEach((_, k) => {
    const gain = gains[k] ? `volume=${gains[k]}dB,` : ''
    chains.push(
      `[${k}:a]${gain}aformat=sample_fmts=s16:sample_rates=48000:channel_layouts=mono,` +
      'silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.04,areverse,' +
      `silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.06,areverse[s${k}]`
    )
    order.push(`[s${k}]`)
    const gap = gaps[k] ?? 0
    if (gap > 0.01 && k < paths.length - 1) {
      chains.push(`aevalsrc=0:d=${gap.toFixed(3)}:s=48000:c=mono,aformat=sample_fmts=s16[g${k}]`)
      order.push(`[g${k}]`)
    }
  })
  let tail = `${order.join('')}concat=n=${order.length}:v=0:a=1`
  if (speed && Math.abs(speed - 1) > 0.01) {
    const s = Math.max(0.25, Math.min(4, speed))
    tail += s > 2 ? `,atempo=2,atempo=${(s / 2).toFixed(4)}` : s < 0.5 ? `,atempo=0.5,atempo=${(s / 0.5).toFixed(4)}` : `,atempo=${s.toFixed(4)}`
  }
  chains.push(`${tail}[out]`)
  args.push('-filter_complex', chains.join(';'), '-map', '[out]', '-c:a', 'pcm_s16le', out)
  await runFfmpeg(args, undefined, { 阶段: '配音分段拼接', 段数: paths.length })
}

/** VoxCPM2 稳定版合成（见文件头）。失败时返回 ok:false，调用方不再回退整段合成（那条路正是出问题的那条） */
export async function voxcpmRobustTts(request: TtsRequest): Promise<TtsResult & { qc?: TtsQc }> {
  const started = Date.now()
  const lang = effectiveTtsLanguage(request.language, request.text).id
  const { design: leadDesign, pieces } = splitScript(request.text, lang)
  if (!pieces.length) return { ok: false, message: '没有要念的字' }
  // 音色：参考音频 > 开头的音色设计「(…)」/ 描述了声音的 instruct > 随包默认音色 > 按 DEFAULT_DESIGN 做的锚点
  let voice: { ref?: string; refText?: string }
  let voiceNote: string
  /** 用到的随包音色（resources/mg/voices/catalog.json 的 id），界面 / AI 用它对上音色编号 */
  let builtinVoice: string | undefined
  if (request.referencePath && existsSync(request.referencePath)) {
    voice = { ref: request.referencePath, refText: request.referenceText?.trim() || undefined }
    voiceNote = '用户给的参考音频（克隆）'
  } else if (!leadDesign && !describesVoice(request.instruct) && defaultVoice()) {
    const dv = defaultVoice() as DefaultVoice
    voice = { ref: dv.ref, refText: dv.text }
    voiceNote = '默认音色（《阿拉斯加购地》那条的解说声音）'
    builtinVoice = 'alaska-narrator'
  } else {
    const design = (leadDesign || request.instruct?.trim() || DEFAULT_DESIGN).slice(0, 60)
    const anchor = await anchorVoice(request, design)
    if (design === DEFAULT_DESIGN) builtinVoice = 'clear-female'
    if (anchor) {
      voice = { ref: anchor.ref, refText: anchor.refText }
      voiceNote = anchor.note
    } else {
      voice = {}
      voiceNote = '没锁住音色（锚点没做成），各段可能有差别'
    }
  }
  const paths: string[] = []
  const gaps: number[] = []
  const bad: TtsQc['bad'] = []
  let retried = 0
  const stamp = Date.now()
  for (let i = 0; i < pieces.length; i += 1) {
    const piece = pieces[i]
    const made = await synthChecked(voxcpmSynth(request, voice), piece.text, `${stamp}-${i}`, SEG_TRIES, undefined, lang)
    if ('error' in made) return { ok: false, message: `第 ${i + 1} 段（「${piece.text.slice(0, 16)}…」）合成失败：${made.error}` }
    if (made.score < passScoreFor(lang)) bad.push({ text: piece.text, heard: made.heard, score: Number(made.score.toFixed(2)) })
    if (made.tries > 1) retried += 1
    paths.push(made.path)
    gaps.push(piece.gapAfter)
  }
  const out = join(ttsDir(), `voxcpm2-${stamp}.wav`)
  await mkdir(dirname(out), { recursive: true })
  await joinPieces(paths, gaps, request.speed, out, await segmentGains(paths))
  const qc: TtsQc = { segments: pieces.length, retried, bad, voice: voiceNote }
  mainLog('tts', 'info', 'VoxCPM2 分段配音完成', { 段数: pieces.length, 重配段数: retried, 没对上: bad.length, 音色: voiceNote, 用时ms: Date.now() - started })
  mainCount(bad.length ? 'tts.voxcpm2.qcBad' : 'tts.voxcpm2.qcOk')
  const msg =
    `分 ${pieces.length} 段合成、逐段转写核对过${retried ? `（${retried} 段重配过）` : ''}；音色：${voiceNote}` +
    (bad.length ? `；还有 ${bad.length} 段没对上：${bad.map((b) => `「${b.text.slice(0, 18)}」`).join('、')}` : '')
  return {
    ok: true,
    path: out,
    message: msg,
    qc,
    referenceUsed: voice.ref,
    used: { engine: 'local', model: request.model || 'voxcpm2-q8_0', voice: voiceNote, speed: request.speed && request.speed > 0 ? request.speed : 1, builtinVoice }
  }
}

/**
 * 其它本地克隆模型（CosyVoice3、IndexTTS2）的逐段转写核对：和 VoxCPM2 同一套切段、质检、换种子重配、拼接，
 * 每段怎么合成由调用方给（ttsService 的单次本地合成，语速 / 情感 / 音色描述照旧，语速在每段里做）。
 * 音色锚点那一套不用：这两个模型必须给参考音频（没给时 ttsService 已经换成随包默认音色），参考音频就是锚点。
 */
export async function checkedSegmentsTts(request: TtsRequest, synth: SeededSynth, label: string, firstSeed?: number, session?: Narration): Promise<TtsResult & { qc?: TtsQc }> {
  const started = Date.now()
  const lang = effectiveTtsLanguage(request.language, request.text).id
  const dashan = label === 'qwen-dashan'
  const narration: Narration | undefined = dashan && lang === 'zh'
    ? { ...session, dashan: true }
    : request.model === QWEN_CUSTOM && lang === 'zh' ? session ?? {} : undefined
  const { pieces } = splitScript(request.text, lang, dashan ? DASHAN_MAX_CHARS : narration ? RYAN_CHARS : undefined)
  if (!pieces.length) return { ok: false, message: '没有要念的字' }
  const paths: string[] = []
  const gaps: number[] = []
  const bad: TtsQc['bad'] = []
  let retried = 0
  let lastMessage = ''
  let adjusted = 0
  const unverified: number[] = []
  const review: number[] = []
  const stamp = Date.now()
  for (let i = 0; i < pieces.length; i += 1) {
    const piece = pieces[i]
    let message = ''
    const made = await synthChecked(
      async (text, seed) => {
        const r = await synth(text, seed)
        message = r.message || ''
        return r
      },
      piece.text,
      `${label}-${stamp}-${i}`,
      dashan ? DASHAN_SEEDS.length : SEG_TRIES,
      undefined,
      lang,
      firstSeed,
      narration
    )
    // 显存不足或确实缺句时仅拆问题段。无转写结果时不要因质检服务不可用而把整篇切碎。
    if (narration && plainChars(piece.text).length > 160 &&
      ('error' in made ? resourceLimit.test(made.error) : made.heard && made.score < passScoreFor(lang))) {
      const smaller = splitScript(piece.text, lang, 160).pieces
      if (smaller.length > 1) {
        smaller[smaller.length - 1].gapAfter = piece.gapAfter
        pieces.splice(i, 1, ...smaller)
        i--
        continue
      }
    }
    if ('error' in made) return { ok: false, message: `第 ${i + 1} 段（「${piece.text.slice(0, 16)}…」）合成失败：${made.error}` }
    if (narration && made.register) {
      narration.anchor ??= made.register
      narration.prev = made.register
      if (made.drift && !dashan) review.push(i + 1)
      mainLog('tts', 'info', dashan ? '猪大山音区复核' : 'Ryan 连续讲述音区复核', { 段: i + 1, 中位Hz: made.register.hz, 窗口Hz: made.register.windows, 超出半音: made.drift })
    }
    if (made.score < passScoreFor(lang)) bad.push({ text: piece.text, heard: made.heard, score: Number(made.score.toFixed(2)) })
    if (made.tries > 1) retried += 1
    let selectedPath = made.path
    if (dashan) {
      if (!made.heard) unverified.push(i + 1)
      if (made.drift) review.push(i + 1)
      if (made.register && plainChars(piece.text).length >= 7) {
        try {
          const original = await decodeTtsPcm(made.path, 24000)
          const fixed = polishDashanPcm(original, made.register.hz)
          if (fixed.groups > 0) {
            const candidate = join(ttsDir(), 'dashan-' + stamp + '-' + i + '-pitch.wav')
            await mkdir(dirname(candidate), { recursive: true })
            await writeDashanPcm(candidate, dashanWav(fixed.pcm, 24000))
            const register = speechRegister(await decodeTtsPcm(candidate, 8000))
            if (register && Math.abs(register.hz - DASHAN_HZ) < Math.abs(made.register.hz - DASHAN_HZ)) {
              selectedPath = candidate
              adjusted++
              mainLog('tts','info','猪大山按句校正音区',{ 段: i + 1, 校正前: made.register.hz, 校正后: register.hz })
            }
          }
        } catch (error) {
          if (!review.includes(i + 1)) review.push(i + 1)
          mainLog('tts','warn','本段保留原始语调',{ 段: i + 1, 原因: String(error) })
        }
      } else if (!made.register && plainChars(piece.text).length >= 7 && !review.includes(i + 1)) review.push(i + 1)
    }
    paths.push(selectedPath)
    gaps.push(piece.gapAfter)
    lastMessage = message
  }
  const out = join(ttsDir(), `${label}-${stamp}.wav`)
  await mkdir(dirname(out), { recursive: true })
  await joinPieces(paths, gaps, dashan ? request.speed : undefined, out, await segmentGains(paths))
  const voiceNote = dashan ? DASHAN_NAME : request.referencePath ? '参考音频克隆' : request.voice || '模型默认音色'
  const qc: TtsQc = { segments: pieces.length, retried, bad, voice: voiceNote }
  mainLog('tts', 'info', '本地模型分段配音完成', { 模型: request.model, 段数: pieces.length, 重配段数: retried, 没对上: bad.length, 用时ms: Date.now() - started })
  mainCount(bad.length ? `tts.${label}.qcBad` : `tts.${label}.qcOk`)
  // 单次合成里的说明（例如「这个模型不收语速，已用变速不变调做到 1.2 倍」）留着
  const extra = /（[^）]*）\s*$/.exec(lastMessage)?.[0] ?? ''
  const msg =
    (dashan ? '猪大山 · 固定参考音，' + (adjusted ? adjusted + ' 段音区已校正，' : '') : narration ? 'Ryan 连续讲述，' : '') +
    '分 ' + pieces.length + ' 段合成' + (unverified.length ? '，第 ' + unverified.join('、') + ' 段未取得转写，请复听' : '、逐段转写核对过') +
    `${retried ? `（${retried} 段重配过）` : ''}${extra}` +
    (review.length ? `。第 ${review.join('、')} 段${dashan ? '音色或音高可能有偏差' : '语调起伏较大'}，建议试听` : '') +
    (bad.length ? `；还有 ${bad.length} 段没对上：${bad.map((b) => `「${b.text.slice(0, 18)}」`).join('、')}` : '')
  return {
    ok: true,
    path: out,
    message: msg,
    qc,
    referenceUsed: request.referencePath,
    used: { engine: 'local', model: request.model || '', voice: voiceNote, speed: request.speed && request.speed > 0 ? request.speed : 1 }
  }
}
