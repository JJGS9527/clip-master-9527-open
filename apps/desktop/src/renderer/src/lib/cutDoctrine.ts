/**
 * 剪气口的判定准则 —— 机剪（看波形）和转写粗剪（看词时间戳）**共用同一套规则**。
 *
 * ## 为什么要有这个文件
 *
 * 改造之前，两条路各自硬编码了一个 `keepSec = 0.12`，含义是「静默段两端各退 0.12 秒，
 * 怕切到字」。一个数同时在干两件互相冲突的事：
 *
 * | 职责 | 想要的行为 | 合理量级 |
 * | --- | --- | --- |
 * | 安全余量（别切到字） | 越小越好，只要别切进音节 | 1 帧 |
 * | 节奏留白（气口该留多长） | 按语义边界变化，逗号短、段落长 | 3–6 帧 |
 *
 * 用一个 0.12 双边一起管，结果是两头都不对。实测后果（30fps、默认设置）：
 *
 * - 0.29s 的气口：`0.29 - 0.24 = 0.05`，卡在旧代码的 `> 0.05` 上 → **一刀不剪**
 * - 0.60s 的气口：剪掉 0.36s，**残留 0.24s**
 * - 1.20s 的气口：剪掉 0.96s，**残留 0.24s**
 *
 * 也就是「短于约 0.30 秒的气口完全不剪，长气口一律残留约 0.24 秒」。这不是 bug，
 * 是参数语义错误的必然结果，也是成品里那些「不合理的空隙」的直接来源。
 *
 * ## 改成什么
 *
 * 拆成两个正交的概念：
 *
 * - **`residualFrames`（留白）**：这个气口剪完之后**要留下多少帧**。按语义分级，
 *   是用户该调的东西，可解释、可讲。
 * - **安全余量**：由「切范围向内取整」承担（`ceil` 起点 / `floor` 终点），
 *   天然不超过 1 帧，不需要单独的参数。宁可少剪一帧，绝不多剪一帧切进音节。
 *
 * 再加两条来自 [auto-editor `--smooth`](https://auto-editor.com/ref/options) 的平滑规则：
 * `minCutFrames`（剪不到这么多帧就别动刀，免得白添一个接缝）与
 * `minClipFrames`（保留段短于这么多帧就不单独成段，消灭 1 帧碎片）。
 *
 * ## 门限为什么改成测噪底
 *
 * 旧代码的门限是 `maxPeak * 0.06` —— **相对该片段自身最大峰值**的比例。素材底噪一大
 * （机头音、空调、房间混响）或者混了 BGM，门限就永远过不去，表现为「点了机剪没动静」。
 *
 * 正确的判定量是噪声地板，不是峰值。这条和 [resolve-jcut](https://github.com/ezin-rev/resolve-jcut)
 * 的做法一致：逐文件测量各自的噪底，因为固定 dB 门限在相机机头音上什么都找不到。
 */

/** 气口的语义级别。决定这个气口剪完之后该留多少帧 */
export type BreathKind =
  /** 字词之间：本来就不该有停顿，不是气口 */
  | 'withinPhrase'
  /** 句内停顿，对应 `，、；` */
  | 'comma'
  /** 句末，对应 `。？！` */
  | 'sentence'
  /** 段落 / 话题切换 */
  | 'paragraph'
  /** 片段头尾的死气口：没有节奏职责，留最少 */
  | 'edge'

export type CutDoctrine = {
  /**
   * 各级气口**剪完后要留下**的帧数。这是节奏参数，不是防咬字参数。
   *
   * 默认值按 30fps 读：4 帧 = 133ms，10 帧 = 333ms，14 帧 = 467ms。
   * 只管「拖长的停顿剪完留多少」，剪不剪看 `naturalMaxSec`。留得太短（3–4 帧）听着喘不过气。
   */
  residualFrames: Record<BreathKind, number>
  /**
   * 各级气口的**自然上限**（秒）：不超过它的停顿是正常换气，不剪。
   * `withinPhrase` 是句子中间（上一个词没有标点）的停顿，超过它就是卡顿。
   */
  naturalMaxSec: Record<BreathKind, number>
  /**
   * 留白里分给**上一句尾音**的比例，其余给下一句起音。
   *
   * 为什么不是对半分：句尾有气息收束和混响尾巴，切太近听起来像被掐断；
   * 而起音（塞音、爆破音）前面只需要极短的余量。
   */
  residualTailRatio: number
  /**
   * 算出来要剪掉的时长不足这么多帧就**不剪**。
   *
   * 为两三帧动一刀是亏的：省下的时间听不出来，但接缝是实打实多了一个。
   * 对应 auto-editor 的 `--smooth` MINCUT（它的默认值是 0.2s）。
   */
  minCutFrames: number
  /**
   * 保留段短于这么多帧就**不单独成段**（与相邻保留段合并，即放弃中间那一刀）。
   *
   * 旧代码的 `keepRangesFromRemoves` 允许 1 帧的保留段 —— 33ms 的碎片在导出时
   * 就是一声咔嗒。对应 auto-editor 的 `--smooth` MINCLIP。
   *
   * 5 帧（30fps 下 167ms）是个折中：能杀掉碎片，又不会把「对。」这种
   * 单字短句给合并掉（一个汉字音节约 150–250ms）。
   */
  minClipFrames: number
  /** 噪底之上多少 dB 才算「有声」 */
  gateAboveNoiseFloorDb: number
  /**
   * 门限的绝对下限。录音很干净（噪底 -70dB）时不要把门限压到 -61dB 去，
   * 那样一点点电流声都会被当成人声。
   */
  gateFloorDb: number
  /**
   * 门限的绝对上限。这条是**防止误伤的保险**：素材里几乎没有静默时，
   * 低分位数会落在人声里，算出来的「噪底」虚高，门限跟着飘到 -11dB
   * 就会把大半人声判成静音剪掉。钳在 -30dB 以下，最坏情况也只是剪得保守。
   */
  gateCeilDb: number
  /**
   * 退出门限比进入门限低多少 dB（hysteresis）。
   *
   * 单门限会在门限附近来回抖，把一段连续静默切成十几个碎段。
   * 进入静音要跌破低门限，退出静音要越过高门限。
   */
  hysteresisDb: number
  /** 波形分析窗长（秒）。语音 VAD 的常规窗长是 10–20ms */
  windowSec: number
  /**
   * 连续静默至少这么长才算气口。低于此的是字间停顿，是语音的一部分，不能剪。
   *
   * 注意它和 `minCutFrames` 的分工：这条判「**是不是**气口」，
   * 那条判「这个气口**值不值得**动刀」。
   */
  minSilenceSec: number
}

/**
 * 剪气口是为了**流畅**（去掉卡顿、拖长的空白、语气词、重复），不是为了缩短时长。
 *
 * 正常说话的换气本身就是节奏：句中词与词之间零点几秒、逗号处小半秒、句与句之间半秒多，
 * 剪掉它们只会让人听着喘不过气、画面每一刀都跳一下（2026-12-07 用户反馈：豆包把一条
 * 本来就流畅的口播剪了七八刀 2–6 帧的「气口」）。业内的做法一致：短停顿留着，只有明显
 * 拖长的停顿才剪，而且剪到自然换气的长度而不是剪到零（见 [Cutora](https://dev.to/mo-cutoraai/deciding-what-to-cut-in-a-talking-head-video-pauses-are-easy-retakes-are-not-389a)、
 * [ChatCut](https://chatcut.io/apps/remove-silence-from-video) 的 0.15 / 0.25 / 0.4 秒三档、
 * [AEJuice](https://forum.aejuice.com/t/tutorial-cut-the-silence-between-your-phrases-automatically/2133) 的「超过 0.8 秒才剪、留 0.33 秒」）。
 *
 * 所以每一级气口有一个**自然上限**：不超过它的停顿是正常换气，一刀不剪；超过了才剪，
 * 剪完留 `residualFrames` 帧（比自然上限短），再跑一遍也不会再剪（不会重复剪）。
 */
export type Pace = 'tight' | 'natural' | 'relaxed'
export const PACE_NATURAL_MAX: Record<Pace, Record<BreathKind, number>> = {
  // 紧凑：网感、快节奏
  tight: { withinPhrase: 0.25, comma: 0.3, sentence: 0.45, paragraph: 0.7, edge: 0.15 },
  // 自然（默认）：只剪明显的卡顿和拖长的空白
  natural: { withinPhrase: 0.35, comma: 0.45, sentence: 0.7, paragraph: 1.0, edge: 0.3 },
  // 舒缓：访谈、故事感
  relaxed: { withinPhrase: 0.5, comma: 0.6, sentence: 0.9, paragraph: 1.3, edge: 0.5 }
}

export const DEFAULT_CUT_DOCTRINE: CutDoctrine = {
  // 30fps：4 帧 0.13s、7 帧 0.23s、10 帧 0.33s、14 帧 0.47s —— 剪完还是一口自然的气
  residualFrames: {
    withinPhrase: 4,
    comma: 7,
    sentence: 10,
    paragraph: 14,
    edge: 3
  },
  naturalMaxSec: PACE_NATURAL_MAX.natural,
  residualTailRatio: 0.6,
  // 一刀至少剪 6 帧（0.2 秒，同 auto-editor 的 MINCUT）：再少听不出差别，画面却多跳一下
  minCutFrames: 6,
  minClipFrames: 5,
  gateAboveNoiseFloorDb: 9,
  gateFloorDb: -50,
  gateCeilDb: -30,
  hysteresisDb: 3,
  windowSec: 0.012,
  minSilenceSec: 0.22
}

/** 按语义级别把留白拆成「给上一句尾音的帧数」和「给下一句起音的帧数」 */
export function splitResidual(
  kind: BreathKind,
  doctrine: CutDoctrine
): { tailFrames: number; headFrames: number; totalFrames: number } {
  const total = Math.max(0, Math.round(doctrine.residualFrames[kind] ?? 0))
  const tail = Math.min(total, Math.round(total * doctrine.residualTailRatio))
  return { tailFrames: tail, headFrames: total - tail, totalFrames: total }
}

/**
 * 没有转写时，用**静默自身的长度**当语义级别的代理。
 *
 * 人说话时停得越久，语义边界越大 —— 逗号喘一下，句号换口气，换话题才会真停下来。
 * 这个代理不完美，但不需要任何额外输入，而且方向是对的。
 */
export function breathKindFromDuration(silenceSec: number, doctrine: CutDoctrine): BreathKind {
  if (silenceSec < doctrine.minSilenceSec) return 'withinPhrase'
  /**
   * 没有标点时看不出这是逗号还是句号：一律按句间算（自然上限 0.7 秒）。
   * 以前按时长分级（越长越当成段落）是循环论证 —— 停得越久越被当成「该停」，拖长的空白反而剪不掉。
   */
  return 'sentence'
}

/** 这个停顿在它这一级里是不是正常换气（不超过自然上限）：是就不剪 */
export function isNaturalPause(lengthSec: number, kind: BreathKind, doctrine: CutDoctrine): boolean {
  return lengthSec <= (doctrine.naturalMaxSec?.[kind] ?? DEFAULT_CUT_DOCTRINE.naturalMaxSec[kind])
}

/** 按节奏挡位取自然上限（residualFrames 不动） */
export function paceDoctrine(pace: unknown): Partial<CutDoctrine> | undefined {
  return pace === 'tight' || pace === 'relaxed' || pace === 'natural' ? { naturalMaxSec: PACE_NATURAL_MAX[pace] } : undefined
}

/** 线性幅度（0..1）→ dBFS。0 映射成一个足够低的有限值，避免 -Infinity 污染后续运算 */
export function ampToDb(amp: number): number {
  if (!Number.isFinite(amp) || amp <= 0) return -120
  return 20 * Math.log10(Math.min(1, amp))
}

/** dBFS → 线性幅度（0..1） */
export function dbToAmp(db: number): number {
  return Math.pow(10, db / 20)
}

/**
 * 测这段音频的噪声地板（dBFS）。
 *
 * 取低分位数而不是最小值：最小值会落在某个恰好全零的桶上（数字绝对静音），
 * 那不代表环境底噪，用它算门限会让门限低到毫无作用。
 *
 * 传 RMS 比传峰值准 —— 峰值受单个瞬态影响大，而底噪是持续的。
 * 但只有峰值可用时也能凑合，`gateAboveNoiseFloorDb` 的余量足够兜住差异。
 */
export function noiseFloorDb(levels: number[], percentile = 0.1): number {
  const usable = levels.filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b)
  if (!usable.length) return -120
  const index = Math.min(usable.length - 1, Math.max(0, Math.floor(usable.length * percentile)))
  return ampToDb(usable[index] as number)
}

/**
 * 由噪底推出静默判定门限（返回线性幅度，直接和波形值比）。
 *
 * 两个门限：`enter` 是「越过它才算说话了」，`exit` 是「跌破它才算静下来了」。
 * `exit < enter`，这就是 hysteresis。
 */
export function silenceGates(
  floorDb: number,
  doctrine: CutDoctrine
): { enterAmp: number; exitAmp: number; gateDb: number } {
  const raw = floorDb + doctrine.gateAboveNoiseFloorDb
  const gateDb = Math.min(doctrine.gateCeilDb, Math.max(doctrine.gateFloorDb, raw))
  return {
    enterAmp: dbToAmp(gateDb),
    exitAmp: dbToAmp(gateDb - doctrine.hysteresisDb),
    gateDb
  }
}

/** 一段判定出来的静默（源素材时间，秒） */
export type SilenceSpan = { fromSec: number; toSec: number }

/**
 * 带 hysteresis 的静默段扫描。
 *
 * 状态机而不是逐桶独立判定：独立判定会在门限附近抖，一段连续的气口被切成
 * 十几个碎段，后面每一段都要各自过 `minSilence` 检查，于是**整个气口一段都没剪掉**。
 *
 * @param levels 每桶的电平（线性幅度 0..1），时间域是整条音频
 * @param bucketSec 每桶对应的秒数
 */
export function scanSilenceSpans(
  levels: number[],
  bucketSec: number,
  gates: { enterAmp: number; exitAmp: number }
): SilenceSpan[] {
  const spans: SilenceSpan[] = []
  let quiet = true
  let runStart = 0
  for (let index = 0; index < levels.length; index += 1) {
    const level = levels[index] as number
    if (quiet) {
      // 静音中：只有越过**高**门限才认定说话开始
      if (level > gates.enterAmp) {
        if (index > runStart) spans.push({ fromSec: runStart * bucketSec, toSec: index * bucketSec })
        quiet = false
      }
    } else if (level <= gates.exitAmp) {
      // 说话中：跌破**低**门限才认定静下来
      quiet = true
      runStart = index
    }
  }
  if (quiet && levels.length > runStart) {
    spans.push({ fromSec: runStart * bucketSec, toSec: levels.length * bucketSec })
  }
  return spans
}

export type CutPlanInput = {
  /** 判定出来的静默段（源素材时间，秒），时间域可以超出片段范围 */
  silences: SilenceSpan[]
  /** 片段在源素材里的范围（秒） */
  inSec: number
  outSec: number
  fps: number
  doctrine?: Partial<CutDoctrine>
  /**
   * 语义级别判定。给了转写就可以按标点判，没给就退回按静默长度猜。
   *
   * 入参是这段静默的起止（源素材秒），返回 `null` 表示「这个气口受保护、不要剪」——
   * 强调前的蓄力、反问后的留白、笑声和叹气都走这条路。
   */
  classify?: (span: SilenceSpan) => BreathKind | null
}

export type PlannedCut = {
  startMs: number
  endMs: number
  kind: BreathKind
  /** 这一刀省下多少秒（诊断用） */
  savedSec: number
}

export type CutPlan = {
  cuts: PlannedCut[]
  /** 判定出来但**故意没剪**的气口，带原因。「为什么没剪」要能答得上来 */
  skipped: Array<{ fromSec: number; toSec: number; reason: string }>
  /** 在自然换气范围内、没动的停顿个数 */
  natural: number
  savedSec: number
}

/**
 * 静默段 → 要剪掉的范围。
 *
 * 核心公式（替代旧的 `start + keepSec` / `end - keepSec`）：
 *
 * ```
 * 留白 = residualFrames[语义级别]
 * 切点起 = 静默起点 + 留白 * tailRatio      ← 留给上一句的尾音
 * 切点止 = 静默终点 - 留白 * (1 - tailRatio) ← 留给下一句的起音
 * ```
 *
 * 和旧公式的关键差别不在数字大小，而在**留白时长从副产品变成了设计值**：
 * 想让成片紧一点就把 `residualFrames` 调小，而不是去猜 `keepSec` 该填多少。
 */
export function planCuts(input: CutPlanInput): CutPlan {
  const doctrine = { ...DEFAULT_CUT_DOCTRINE, ...input.doctrine }
  const fps = Math.max(1, input.fps)
  const frameSec = 1 / fps
  const cuts: PlannedCut[] = []
  const skipped: CutPlan['skipped'] = []
  let natural = 0

  for (const span of input.silences) {
    // 先夹到片段范围内：片段外的静默不是这条片段的事
    const fromSec = Math.max(input.inSec, span.fromSec)
    const toSec = Math.min(input.outSec, span.toSec)
    const lengthSec = toSec - fromSec
    if (lengthSec <= 0) continue

    if (lengthSec < doctrine.minSilenceSec) {
      // 字间停顿，是语音的一部分。这里不记 skipped，否则日志会被几百条噪音刷爆
      continue
    }

    // 贴着片段头尾的静默没有节奏职责（它前面/后面没有句子），留最少
    const touchesHead = fromSec - input.inSec < frameSec
    const touchesTail = input.outSec - toSec < frameSec
    const kind = input.classify
      ? input.classify({ fromSec, toSec })
      : touchesHead || touchesTail
        ? 'edge'
        : breathKindFromDuration(lengthSec, doctrine)

    if (kind === null) {
      skipped.push({ fromSec, toSec, reason: '受保护的气口（表演停顿 / 有可闻内容）' })
      continue
    }
    const effectiveKind: BreathKind = touchesHead || touchesTail ? 'edge' : kind
    // 正常换气：一刀不剪（剪它不会更流畅，只会更赶、多一处跳切）
    if (isNaturalPause(lengthSec, effectiveKind, doctrine)) {
      natural += 1
      continue
    }
    const { tailFrames, headFrames } = splitResidual(effectiveKind, doctrine)
    const cutStartSec = fromSec + tailFrames * frameSec
    const cutEndSec = toSec - headFrames * frameSec
    const cutFrames = (cutEndSec - cutStartSec) * fps

    if (cutFrames < doctrine.minCutFrames) {
      skipped.push({
        fromSec,
        toSec,
        reason: `只能剪 ${cutFrames.toFixed(1)} 帧，不足 ${doctrine.minCutFrames} 帧，不值得添一个接缝`
      })
      continue
    }

    cuts.push({
      startMs: Math.round(cutStartSec * 1000),
      endMs: Math.round(cutEndSec * 1000),
      kind: effectiveKind,
      savedSec: Number((cutEndSec - cutStartSec).toFixed(3))
    })
  }

  return {
    cuts,
    skipped,
    natural,
    savedSec: Number(cuts.reduce((sum, cut) => sum + cut.savedSec, 0).toFixed(3))
  }
}

/**
 * 这个静默段里有没有**可闻内容**（笑声、叹气、吸气、语气词）。
 *
 * 判据：段内峰值明显高于噪底，但没到说话的电平。这种是「有声音但不是词」，
 * 剪掉会让人觉得被掐了一下。
 *
 * 这条规则抄自 [cut-video](https://github.com/louisedesadeleer/cut-video)，
 * 它的说法是笑声不是静音、喜剧停顿是内容。口播同理：反问后的那一拍是表达。
 */
export function hasAudibleContent(
  levels: number[],
  bucketSec: number,
  span: SilenceSpan,
  floorDb: number,
  aboveFloorDb = 14
): boolean {
  const from = Math.max(0, Math.floor(span.fromSec / bucketSec))
  const to = Math.min(levels.length, Math.ceil(span.toSec / bucketSec))
  let peak = 0
  for (let index = from; index < to; index += 1) peak = Math.max(peak, levels[index] as number)
  return ampToDb(peak) > floorDb + aboveFloorDb
}

// ────────────────────────────────────────────────────────────────────────────
// 转写 → 语义级别
//
// ## 为什么转写只用来判级别，不用来算切点
//
// ASR 的词时间戳精度不够做切点。[cut-video](https://github.com/louisedesadeleer/cut-video)
// 说明了原因：Whisper 的词时间戳误差约 ±100–300ms，而且**停顿被吞进了词的时长里** ——
// 一个词的 `endMs` 里可能已经包含了它后面那段沉默。
//
// 这对「按词间空隙找气口」是致命的：`下一词.start - 上一词.end` 会**系统性偏小**，
// 于是大量真实气口被判成「间隔不够」而剪不掉。旧代码的 transcript 粗剪就栽在这里。
//
// 正确的分工：
// - **波形**（RMS + 噪底门限）定气口的精确边界 —— 它看的是能量，不会撒谎
// - **转写**定这个气口的语义级别 —— 标点告诉我们这是逗号还是句号
// ────────────────────────────────────────────────────────────────────────────

/** 判级别只需要这三样，不依赖 project-schema 的完整 TranscriptWord */
export type TimedWord = { startMs: number; endMs: number; text?: string }

/** 句末标点：中英文都收 */
const SENTENCE_MARKS = /[。！？!?….]+["'”’)）】》]*\s*$/
/** 句内标点 */
const CLAUSE_MARKS = /[，、；：,;:]+["'”’)）】》]*\s*$/
/** 换行 = 段落边界。转写里出现换行通常意味着说话人真的停下来换了话题 */
const PARAGRAPH_MARKS = /\n\s*$/

/**
 * 按**上一个词的尾标点**判这个气口的语义级别。
 *
 * 返回 `undefined` 表示标点给不出结论（这个词后面没有标点），调用方应该退回按时长猜。
 * 注意不要把「没标点」当成 `withinPhrase` —— 很多 ASR 根本不输出标点，
 * 那样会导致一个气口都判不出来。
 */
export function breathKindFromPunctuation(prevText: string | undefined): BreathKind | undefined {
  if (!prevText) return undefined
  if (PARAGRAPH_MARKS.test(prevText)) return 'paragraph'
  if (SENTENCE_MARKS.test(prevText) && !/\b(?:Mr|Mrs|Ms|Dr|Prof|e\.g|i\.e)\.$/i.test(prevText.trim())) return 'sentence'
  if (CLAUSE_MARKS.test(prevText)) return 'comma'
  return undefined
}

/**
 * 造一个「按时间点查语义级别」的函数，给 `planCuts` 的 `classify` 用。
 *
 * 做法：对每个气口，找到**结束于它之前**的最后一个词，看那个词的尾标点。
 * 标点给不出结论就退回按气口时长猜（`breathKindFromDuration`）。
 *
 * `protect` 是保护名单：命中的气口返回 `null`，一刀都不剪。用它来实现
 * 「强调前的蓄力」「反问后的留白」这类表演停顿。
 */
export function classifierFromWords(
  words: TimedWord[],
  doctrine: CutDoctrine,
  protect?: (span: SilenceSpan, prevText: string | undefined) => boolean
): (span: SilenceSpan) => BreathKind | null {
  // 按结束时间排序，二分查找「最后一个在 span 起点之前结束的词」
  const sorted = words
    .filter((word) => Number.isFinite(word.startMs) && Number.isFinite(word.endMs))
    .slice()
    .sort((a, b) => a.endMs - b.endMs)

  const lastWordBefore = (ms: number): TimedWord | undefined => {
    let low = 0
    let high = sorted.length - 1
    let found: TimedWord | undefined
    while (low <= high) {
      const mid = (low + high) >> 1
      const word = sorted[mid] as TimedWord
      // 容一点余量：词的 endMs 常常已经探进了气口里（见本节开头的说明）
      if (word.endMs <= ms + 120) {
        found = word
        low = mid + 1
      } else {
        high = mid - 1
      }
    }
    return found
  }

  // 转写带标点时，上一个词没有标点 = 停在句子中间（卡顿），自然上限最短；转写整段没标点才退回按时长猜
  const punctuated = sorted.some((word) => breathKindFromPunctuation(word.text) !== undefined)
  return (span: SilenceSpan): BreathKind | null => {
    const prev = lastWordBefore(span.fromSec * 1000)
    const prevText = prev?.text
    if (protect?.(span, prevText)) return null
    return (
      breathKindFromPunctuation(prevText) ?? (punctuated && prev ? 'withinPhrase' : breathKindFromDuration(span.toSec - span.fromSec, doctrine))
    )
  }
}

/**
 * 别人（AI）按词间空隙给的剪辑范围的把关，apply_cut_ranges 用。
 * 中间有字的范围：只切到一个词的一部分的不剪；整词包进去的，只有语气词（嗯、呃、um…）
 * 或 reason 写明口误 / 重复的照剪，别的词是话，不剪。中间没有字的（纯停顿）：
 * 停顿本身在正常换气范围内的不剪、一刀不到 minCutFrames 的不剪、剪完不足一口气的收短到留够一口气。
 * 2026-12-07：豆包电脑版对一条本来就流畅的口播按词间空隙剪了七八刀 2–6 帧，画面一跳一跳，这里挡住。
 */
/** 有字（中日韩文字或字母数字）才算一个说出来的词 */
const SPOKEN = /[\p{L}\p{N}]/u
/** 语气词：当成「气口」剪掉也不伤内容 */
const FILLER_WORD = /^(嗯+|呃+|额+|啊+|哦+|唔+|诶+|欸+|呐+|em+|um+|uh+|uhm+|er+|erm+|ah+|hmm+|mm+)[,.，。!?！？…]*$/i

export function guardPauseCuts<R extends { startMs: number; endMs: number }>(
  wordsIn: TimedWord[],
  ranges: R[],
  fps: number,
  doctrine: CutDoctrine = DEFAULT_CUT_DOCTRINE
): { keep: R[]; skipped: Array<{ 从秒: number; 到秒: number; 原因: string }> } {
  const words = wordsIn.filter((w) => Number.isFinite(w.startMs) && Number.isFinite(w.endMs)).slice().sort((a, b) => a.startMs - b.startMs)
  if (!words.length) return { keep: ranges, skipped: [] }
  const frame = 1 / Math.max(1, fps)
  const punctuated = words.some((w) => breathKindFromPunctuation(w.text) !== undefined)
  const keep: R[] = []
  const skipped: Array<{ 从秒: number; 到秒: number; 原因: string }> = []
  for (const r of ranges) {
    const s = Math.min(r.startMs, r.endMs)
    const e = Math.max(r.startMs, r.endMs)
    const skip = (why: string): void => {
      skipped.push({ 从秒: Number((s / 1000).toFixed(2)), 到秒: Number((e / 1000).toFixed(2)), 原因: why })
    }
    // 只看真正的词（转写里单独成一个的标点不算话）
    const hit = words.filter((w) => SPOKEN.test(w.text ?? '') && w.endMs > s + 40 && w.startMs < e - 40)
    if (hit.length) {
      // 只切掉一个词的一部分（没把整个词包进去）= 切进了话里：气口不会在词中间，不剪
      const cutInto = hit.find((w) => !(w.startMs >= s - 60 && w.endMs <= e + 60) && Math.min(w.endMs, e) - Math.max(w.startMs, s) > 60)
      if (cutInto) {
        skip(`会切掉「${String(cutInto.text ?? '').trim() || '一个词'}」的一部分，不剪`)
        continue
      }
      // 整词在范围里：说成「口误 / 重复」的照剪；说成「气口」的只有语气词能剪（嗯、呃、um…），别的词是话
      const why = String((r as { reason?: unknown }).reason ?? '')
      const content = hit.find((w) => !FILLER_WORD.test(String(w.text ?? '').trim()))
      if (content && !/mistake|repeat|retake|口误|重复|重来|说错/i.test(why)) {
        skip(`里面有「${String(content.text ?? '').trim()}」这个词，不是气口（真是说错重来的话 reason 写 repeat）`)
        continue
      }
      keep.push(r)
      continue
    }
    let prev: TimedWord | undefined
    for (const w of words) if (w.endMs <= s + 120) prev = w
    const next = words.find((w) => w.startMs >= e - 120)
    const gapSec = ((next?.startMs ?? e) - (prev?.endMs ?? s)) / 1000
    const lenSec = (e - s) / 1000
    const kind: BreathKind = !prev || !next ? 'edge' : breathKindFromPunctuation(prev.text) ?? (punctuated ? 'withinPhrase' : 'sentence')
    if (lenSec < doctrine.minCutFrames * frame) {
      skip(`只剪 ${lenSec.toFixed(2)} 秒：听不出差别，画面却多跳一下`)
      continue
    }
    if (isNaturalPause(gapSec, kind, doctrine)) {
      skip(`正常换气（停 ${gapSec.toFixed(2)} 秒），剪了不会更流畅`)
      continue
    }
    // 剪完至少留一口气（按这一级的留白帧数）
    const minRemain = doctrine.residualFrames[kind] * frame
    const remain = gapSec - lenSec
    const end = remain < minRemain ? e - (minRemain - remain) * 1000 : e
    if ((end - s) / 1000 < doctrine.minCutFrames * frame) {
      skip('剪完不够留一口气，不剪')
      continue
    }
    keep.push({ ...r, startMs: s, endMs: Math.round(end) })
  }
  return { keep, skipped }
}

/**
 * 表演停顿的默认识别规则：**上一句以省略号或破折号结尾**就保护。
 *
 * 这两个标点在中文里就是「这里要停一下」的意思 —— 省略号是欲言又止，
 * 破折号是拖音或被打断。作者特意写了它们，剪掉就是把表演剪掉。
 * MiMo 的 TTS 文档也把这两个标点当成表演指令看。
 */
export function isPerformancePause(_span: SilenceSpan, prevText: string | undefined): boolean {
  if (!prevText) return false
  return /[…—－\-]{1,}["'”’)）】》]*\s*$/.test(prevText) || /\.{3,}\s*$/.test(prevText)
}

// ────────────────────────────────────────────────────────────────────────────
// 底噪取样
// ────────────────────────────────────────────────────────────────────────────

export type ToneCandidate = {
  fromSec: number
  toSec: number
  /** 这一段的峰值（dBFS）。越低越干净 */
  peakDb: number
  /** 峰值与中位电平的差（dB）。越小越平稳 —— 大就说明里面有瞬态 */
  crestDb: number
  /** 综合评分，越大越适合当底噪 */
  score: number
}

/**
 * 从静默段里挑最适合当**底噪取样**的一段。
 *
 * ## 挑选标准
 *
 * 好的底噪要满足三件事，而且优先级就是这个顺序：
 *
 * 1. **够长**。太短的话铺满整条时间线要几百个片段，接缝比内容还多。
 * 2. **平稳**（crest 小）。段内有布料摩擦、远处鸣笛、一声咳嗽的话，这个声音会在
 *    每一个缺口里**重复出现** —— 观众听三遍就发现了。这是 room tone 最经典的坑。
 * 3. **干净**（峰值低）。峰值高说明这段其实不是纯底噪，可能含气息或字尾。
 *
 * 评分把三者揉在一起：时长取对数（超过几秒之后再长没有额外价值），
 * crest 和峰值都是越低越好。
 */
export function pickRoomTone(
  levels: number[],
  peaks: number[],
  bucketSec: number,
  silences: SilenceSpan[],
  minToneSec = 0.35
): ToneCandidate | null {
  const candidates: ToneCandidate[] = []
  for (const span of silences) {
    const lengthSec = span.toSec - span.fromSec
    if (lengthSec < minToneSec) continue
    const from = Math.max(0, Math.floor(span.fromSec / bucketSec))
    const to = Math.min(levels.length, Math.ceil(span.toSec / bucketSec))
    if (to - from < 4) continue
    let peak = 0
    const window: number[] = []
    for (let index = from; index < to; index += 1) {
      peak = Math.max(peak, (peaks[index] ?? 0) as number)
      window.push((levels[index] ?? 0) as number)
    }
    window.sort((a, b) => a - b)
    const median = window[Math.floor(window.length / 2)] ?? 0
    const peakDb = ampToDb(peak)
    const crestDb = peakDb - ampToDb(median)
    /**
     * 时长用 log 而不是线性：0.4s → 1.2s 的提升很大（片段数少 3 倍），
     * 5s → 15s 就没多大意义了（都够铺）。线性权重会让评分被一段又长又脏的气口垄断。
     */
    const lengthScore = Math.log2(1 + lengthSec) * 6
    candidates.push({
      fromSec: span.fromSec,
      toSec: span.toSec,
      peakDb: Number(peakDb.toFixed(1)),
      crestDb: Number(crestDb.toFixed(1)),
      score: Number((lengthScore - crestDb * 0.8 - Math.max(0, peakDb + 60) * 0.3).toFixed(2))
    })
  }
  if (!candidates.length) return null
  candidates.sort((a, b) => b.score - a.score)
  return candidates[0] as ToneCandidate
}
