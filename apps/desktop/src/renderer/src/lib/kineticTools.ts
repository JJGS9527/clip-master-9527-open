/**
 * 动态文字（Kinetic Typography）的两个工具：
 *
 * - kinetic_reference：手册（八种风格怎么挑、配色、字型、文案从哪来、怎么标重点）；
 * - make_kinetic_scene：文案 / 时间线上的口播 / 字幕 → 一个个词（shared/kineticType.ts）→ 引擎排版排镜头（resources/mg/kit/kinetic.js）
 *   → 落地前查排版（切字 / 字叠字直接退回）→ 存成 MG 场景 → 抽帧拼图给模型看 →（render:true）渲成片段放回时间线那一秒。
 *
 * 用途：整篇口播（跟着说话的词一个个出来）、歌词 MV（字幕 / 歌词跟着唱）、片头（一句口号）。横屏竖屏都行，跟着工程画幅走。
 */
import type { AgentImagePart } from '../../../shared/agentChat'
import {
  KINETIC_FACES,
  KINETIC_LENSES,
  KINETIC_SCENE_HTML,
  KINETIC_STYLES,
  KINETIC_THEMES,
  buildUnits,
  resolveKineticFace,
  resolveKineticLens,
  resolveKineticStyle,
  resolveKineticTheme,
  splitScript,
  type KineticPhrase,
  type KineticUnit
} from '../../../shared/kineticType'
import { getTimeline } from '@kb/project-schema'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { transcriptWords } from './agentPlanTools'
import { joinSpeech } from './speechWords'
import { fitKineticLayout } from './kineticLayout'
import { kineticEngine, type KineticEngine, type KineticIssue } from './kineticEngine'
import { contactSheets, type SampleSet } from './reelSceneTools'

type Raw = Record<string, unknown>

export const KINETIC_TOOL_NAMES: ReadonlySet<string> = new Set(['kinetic_reference', 'make_kinetic_scene'])

export type KineticToolDeps = {
  /** mgSceneTools 的 render_mg_scene（同一条落位 / 导入路径） */
  render: (args: Raw) => Promise<AgentToolResult>
  /** 原话 → 时间线秒（起止），按词级转写找；没接（离线）时 say 报错 */
  anchor?: (quotes: string[], opts: { afterSec?: number }) => Array<{ quote: string; startSec?: number; endSec?: number; error?: string }>
}

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const r2 = (v: number): number => Math.round(v * 100) / 100
const CJK = /[\u2e80-\u9fff]/

// ── 手册 ────────────────────────────────────────────────────────────

function reference(): AgentToolResult {
  return json({
    ok: true,
    这是什么:
      '动态文字（Kinetic Typography）：字摆在一块大画布上，**镜头去追最新的那个词** —— 不是一行字一镜。' +
      '八种风格是同一个逻辑的八种追法。横屏、竖屏都行（跟着工程画幅走，别为它改工程画幅）。' +
      '用途：整篇口播（跟着说话的词一个个出来）、歌词 MV（跟着唱）、片头 / 口号、观点短片。',
    风格: KINETIC_STYLES,
    怎么挑:
      '讲故事、一段金句、片头 → block 旋转词块（一段话拼成一块，最后拉远看全貌）；快节奏口播、说唱、观点 → fisheye 鱼眼词流（一句一句甩）；' +
      '递进、列举、「然后…然后…」、科技感 → tunnel 文字隧道；每个词都要砸进观众脑子、开场钩子、卡点 → flash 一词一屏；' +
      '慢一点的金句、情绪口播、片头 → rise 升起长阶（字铺在地面上一路往前推）；观点 / 宣言 / 品牌口号 → lockup 拼字海报（拼成一张海报字块）；' +
      '轻快的教程 / 生活方式 → cluster 词团甩镜（方格纸鱼眼、粗细混排）；热闹的清单 / 关键词墙 → scatter 倾斜散字。一条片子一种风格最稳，换段落可以换一种。',
    配色: KINETIC_THEMES,
    字型: KINETIC_FACES,
    镜头畸变: { 清单: KINETIC_LENSES, 说明: '鱼眼词流 / 词团甩镜默认一层桶形畸变 + 一点色差，旋转词块默认 3D 透视倾斜（升起长阶的地面透视和景深是风格本身，不受 lens 影响）；不要就 lens:"none"' },
    文案从哪来: {
      整段口播:
        '时间线上已经有转写的口播：传 fromSec / toSec（时间线秒），程序按词级转写把这一段每个词什么时候说出来对上，断句按停顿；' +
        '场景自动放回这一段的起点（render 时 place=at）。字是转写原文 —— 转写有错字先改转写，或者改用 phrases 自己写文案 + say 对齐',
      歌词或字幕: '时间线上有字幕（歌词转好了字幕）：传 source:"subtitles" + fromSec / toSec，一条字幕一句，按字幕的起止分字',
      自己写文案:
        'phrases:[{ text, say? }]：text 是屏幕上的字（可以和说的不完全一样），say 是旁白原话（程序按转写对齐这一句的起止和每个字）；' +
        '不写 say 就写 at / sec（场景内秒），都不写按语速排（片头、口号）。只给 text:"一整段"会按句号 / 逗号自动断句、按语速排',
      重点词: '文案里 ==词== 标重点（放大、上强调色、西文大写）；emphasize:["词"] 也行；不标的话程序每句挑最长的那个实词当重点，数字自动是重点'
    },
    写法: {
      整段口播: { style: 'fisheye', fromSec: 12.5, toSec: 41 },
      片头口号: { style: 'block', phrases: [{ text: '这是一个关于==勇气==的故事' }, { text: '也是一个关于==选择==的故事' }] },
      跟着旁白: { style: 'flash', startSec: 3.2, phrases: [{ text: '==99%== 的人都不知道', say: '百分之九十九的人' }, { text: '这个按钮', say: '这个按钮' }] },
      歌词MV: { style: 'block', source: 'subtitles', fromSec: 0, toSec: 60, theme: 'neon', sfx: 'off' },
      叠在人上: { style: 'tunnel', fromSec: 5, toSec: 18, theme: 'transparent' }
    },
    排版检查: '落地前用同一份引擎、真字体排一遍：每个词落稳的那一刻有一截在画外（切字）、两个词叠在一起 —— 直接退回；字太小、一闪而过（< 0.16 秒）只提醒',
    注意: [
      '一个场景最好 60 秒以内（整篇口播就按段落分几个场景，fromSec / toSec 分开调）—— 渲染按帧画，越长越慢',
      '说得很快的地方词会一闪而过：返回的「提醒」里会列出来；可以用 phrases 自己合并几个词',
      '旋转词块一块攒 perBlock 个词（默认 16，参考片一整块就是 16 个词），一段话说完才换块；想要块大一点就调大',
      '声音：默认只在镜头大动（转 90°、甩到下一句）配一声轻的风声；歌词 MV 传 sfx:"off"（声音就是那首歌）'
    ]
  })
}

// ── 文案 → 一段段话（带时间：时间线秒）──────────────────────────────

type TimedPhrase = KineticPhrase & { abs?: boolean }

/** 时间线上的词 → 一句句（停顿 > 0.38 秒、句末标点、一句太长就断） */
function phrasesFromWords(words: Array<{ text: string; startSec: number; endSec: number; gapMs: number }>, maxWeight = 18): TimedPhrase[] {
  const out: TimedPhrase[] = []
  let cur: Array<{ text: string; at: number; end: number }> = []
  let weight = 0
  const flush = (): void => {
    if (!cur.length) return
    const text = joinSpeech(cur.map(w => w.text))
    out.push({ text: text.replace(/\s+([,.!?，。！？])/g, '$1'), at: cur[0]?.at, end: cur[cur.length - 1]?.end, words: cur, abs: true })
    cur = []
    weight = 0
  }
  for (const w of words) {
    const t = String(w.text || '').trim()
    if (!t) continue
    if (cur.length && (w.gapMs > 380 || weight >= maxWeight)) flush()
    cur.push({ text: t, at: w.startSec, end: w.endSec })
    weight += CJK.test(t) ? [...t.replace(/[^\u2e80-\u9fff]/g, '')].length : 0.4
    if (/[。！？!?；;…]$/.test(t)) flush()
  }
  flush()
  return out
}

/** 时间线上 [fromSec, toSec) 里的字幕 → 一句句 */
function phrasesFromSubtitles(fromSec: number, toSec: number): TimedPhrase[] {
  const project = useEditor.getState().project
  const fps = project.fps
  const timeline = getTimeline(project)
  const out: TimedPhrase[] = []
  for (const clip of timeline.clips) {
    const asset = project.assets.find((a) => a.id === clip.assetId)
    if (!asset || asset.kind !== 'subtitle' || clip.hidden) continue
    const at = clip.startFrame / fps
    const end = (clip.startFrame + clip.outFrame - clip.inFrame) / fps
    if (end <= fromSec || at >= toSec) continue
    const text = str(asset.name)
    if (text) out.push({ text, at, end, abs: true })
  }
  return out.sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
}

// ── 主流程 ──────────────────────────────────────────────────────────

const ISSUE_ZH: Record<string, string> = { cut: '切字', overlap: '字叠字', small: '字太小', fast: '一闪而过' }

async function makeScene(args: Raw, deps: KineticToolDeps): Promise<AgentToolResult> {
  const project = useEditor.getState().project
  const sceneId = str(args.sceneId)
  const style = args.style === undefined || args.style === '' ? 'block' : resolveKineticStyle(args.style)
  if (!style) return fail(`没有风格「${String(args.style)}」，有 ${KINETIC_STYLES.map((s) => `${s.key} ${s.name}`).join(' / ')}`)
  let theme: string | undefined
  if (args.theme !== undefined && args.theme !== '') {
    const t = resolveKineticTheme(args.theme)
    if (!t) return fail(`没有配色「${String(args.theme)}」，有 ${KINETIC_THEMES.map((x) => `${x.key} ${x.name}`).join(' / ')}`)
    theme = t
  }
  if (args.transparent === true) theme = 'transparent'
  let face: string | undefined
  if (args.face !== undefined && args.face !== '') {
    const f = resolveKineticFace(args.face)
    if (!f) return fail(`没有字型「${String(args.face)}」，有 ${KINETIC_FACES.map((x) => `${x.key} ${x.name}`).join(' / ')}`)
    face = f
  }
  let lens: string | undefined
  if (args.lens !== undefined && args.lens !== '' && args.lens !== 'auto') {
    const l = args.lens === false ? 'none' : resolveKineticLens(args.lens)
    if (!l) return fail(`lens="${String(args.lens)}" 不认识：${KINETIC_LENSES.map((x) => `${x.key} ${x.name}`).join(' / ')}`)
    if (l !== 'auto') lens = l
  }
  const sfxRaw = args.sfx === false ? 'off' : str(args.sfx) || (args.purpose === 'lyrics' ? 'off' : 'sparse')
  if (!['off', 'sparse', 'normal', 'rich'].includes(sfxRaw)) return fail(`sfx="${String(args.sfx)}" 不认识：off / sparse（默认，只在镜头大动时）/ normal / rich`)
  const emphasize = Array.isArray(args.emphasize) ? (args.emphasize as unknown[]).map(str).filter(Boolean) : []
  const fromSec = num(args.fromSec)
  const toSec = num(args.toSec)
  if (fromSec !== undefined && fromSec < 0) return fail(`fromSec=${fromSec} 不对（时间线秒，≥ 0）`)
  if (fromSec !== undefined && toSec !== undefined && toSec <= fromSec) return fail(`toSec=${toSec} 要大于 fromSec=${fromSec}`)

  // ① 文案 → 一段段话
  let phrases: TimedPhrase[] = []
  let from = ''
  const errors: string[] = []
  if (Array.isArray(args.phrases) && args.phrases.length) {
    const list = args.phrases as unknown[]
    const says: Array<{ k: number; quote: string }> = []
    list.forEach((p0, k) => {
      const p = p0 && typeof p0 === 'object' ? (p0 as Raw) : { text: p0 }
      const text = str(p.text)
      if (!text) {
        errors.push(`phrases 第 ${k + 1} 句：要给 text（屏幕上的字）`)
        return
      }
      const at = num(p.at)
      const sec = num(p.sec)
      if (p.at !== undefined && (at === undefined || at < 0)) errors.push(`phrases 第 ${k + 1} 句：at=${String(p.at)} 不对（场景内秒，≥ 0）`)
      if (p.sec !== undefined && (sec === undefined || sec <= 0.2 || sec > 60)) errors.push(`phrases 第 ${k + 1} 句：sec=${String(p.sec)} 不合适（这句停多久，0.2–60 秒）`)
      phrases.push({ text, ...(at !== undefined ? { at } : {}), ...(at !== undefined && sec !== undefined ? { end: at + sec } : {}) })
      if (str(p.say)) says.push({ k: phrases.length - 1, quote: str(p.say) })
      else if (sec !== undefined && at === undefined) (phrases[phrases.length - 1] as TimedPhrase & { sec?: number }).sec = sec
    })
    if (says.length) {
      if (!deps.anchor) return fail('say 要按转写的词时间对齐，这里拿不到转写（不在编辑器里调的？）—— 改用 at / sec 写秒数')
      const found = deps.anchor(says.map((s) => s.quote), { afterSec: fromSec })
      found.forEach((r, i) => {
        const s = says[i] as { k: number; quote: string }
        if (!r || r.error || r.startSec === undefined) {
          errors.push(`say「${s.quote.slice(0, 20)}」：${r?.error ?? '转写里找不到这句'}`)
          return
        }
        const ph = phrases[s.k] as TimedPhrase
        const end = r.endSec ?? r.startSec + 1.5
        const ws = transcriptWords(project, r.startSec - 0.01, end + 0.01)
        ph.at = r.startSec
        ph.end = end
        ph.words = ws.map((w) => ({ text: w.text, at: w.startSec, end: w.endSec }))
        ph.abs = true
      })
      // 写了 say 的和没写的混着：没写的按语速接在前一句后面（时间线秒）
      if (!errors.length && says.length < phrases.length) {
        let cursor = phrases.find((p) => p.abs)?.at ?? 0
        for (const p of phrases) {
          if (p.abs) cursor = (p.end ?? cursor) + 0.25
          else {
            const n = [...p.text].length
            p.at = cursor
            p.end = cursor + Math.max(0.8, n * 0.22)
            p.abs = true
            cursor = p.end + 0.25
          }
        }
      }
    }
    from = says.length ? `按旁白对齐了 ${says.length} 句` : '按给的文案'
  } else if (str(args.text)) {
    phrases = splitScript(str(args.text)).map((text) => ({ text }))
    from = `文案按标点断成 ${phrases.length} 句、按语速排`
  } else {
    const subs = args.source === 'subtitles'
    if (subs) {
      phrases = phrasesFromSubtitles(fromSec ?? 0, toSec ?? Infinity)
      if (!phrases.length) return fail(`时间线 ${fromSec ?? 0}–${toSec ?? '结尾'} 秒里没有字幕：先上字幕（或者改用 source:"transcript" / phrases）`)
      from = `时间线上 ${phrases.length} 条字幕`
    } else {
      const words = transcriptWords(project, fromSec, toSec)
      if (!words.length) {
        return fail('这一段没有带词级转写的口播：先 transcribe_media；或者传 phrases / text 自己写文案', {
          怎么办: '整段口播传 fromSec / toSec（时间线秒）；歌词传 source:"subtitles"；片头口号传 phrases:[{ text }]'
        })
      }
      phrases = phrasesFromWords(words)
      from = `转写里 ${words.length} 个词，按停顿断成 ${phrases.length} 句`
    }
  }
  if (errors.length) return fail(`文案有 ${errors.length} 处问题，一处都没落地`, { 问题: errors.slice(0, 12) })
  if (!phrases.length) return fail('没有文案：给 phrases / text，或者 fromSec / toSec 取时间线上的口播')

  // ② 时间线秒 → 场景秒：场景从第一个字前 0.2 秒开始（startSec 给了按给的）
  const absolute = phrases.some((p) => p.abs)
  let startSec = num(args.startSec)
  if (startSec !== undefined && startSec < 0) return fail(`startSec=${startSec} 不对（场景放在时间线第几秒，≥ 0）`)
  if (absolute) {
    const first = Math.min(...phrases.map((p) => p.at ?? Infinity))
    if (startSec === undefined) startSec = Math.max(0, Math.round((first - 0.2) * 100) / 100)
    const s0 = startSec
    for (const p of phrases) {
      if (p.at !== undefined) p.at -= s0
      if (p.end !== undefined) p.end -= s0
      if (p.words) p.words = p.words.map((w) => ({ text: w.text, at: w.at - s0, end: w.end - s0 }))
    }
    if (phrases.some((p) => (p.at ?? 0) < -0.05)) return fail(`startSec=${s0} 比第一句开口还晚：去掉 startSec，或者改成 ≤ ${r2(first)}`)
  }
  // 只写了 sec 的：按顺序接着排
  {
    let cursor = 0.15
    for (const p of phrases as Array<TimedPhrase & { sec?: number }>) {
      if (p.at === undefined && p.sec !== undefined) {
        p.at = cursor
        p.end = cursor + p.sec
      }
      if (p.end !== undefined) cursor = p.end + 0.25
      else if (p.at !== undefined) cursor = p.at + 1
    }
  }
  const built = buildUnits(phrases, { emphasize, maxChars: style === 'flash' ? 5 : 4 })
  let units: KineticUnit[] = built.units
  if (!units.length) return fail('文案切完一个词都没有（全是标点？）')

  // ③ 引擎排一遍（真画布量字）、查排版
  const width = num(args.width) ?? project.width
  const height = num(args.height) ?? project.height
  const perBlock = num(args.perBlock)
  if (perBlock !== undefined && (perBlock < 4 || perBlock > 40)) return fail(`perBlock=${perBlock} 不合适（旋转词块一块几个词，4–40，默认 16）`)
  const seed = num(args.seed) ?? hashSeed(units.map((u) => u.text).join('|'))
  const colors = args.colors && typeof args.colors === 'object' ? (args.colors as Raw) : undefined
  const spec: Raw = {
    style,
    ...(theme ? { theme } : {}),
    ...(face ? { face } : {}),
    ...(lens ? { lens } : {}),
    ...(colors ? { colors } : {}),
    units,
    seed,
    ...(perBlock !== undefined ? { perBlock: Math.round(perBlock) } : {}),
    sfx: sfxRaw,
    ...(num(args.sfxGain) !== undefined ? { sfxGain: num(args.sfxGain) } : {}),
    ...(args.purpose ? { purpose: str(args.purpose) } : {}),
    ...(startSec !== undefined ? { timelineStartSec: startSec } : {})
  }
  let engine: KineticEngine
  try {
    engine = kineticEngine()
  } catch (error) {
    return fail(`动态文字引擎没加载起来：${error instanceof Error ? error.message : String(error)}`)
  }
  let sheet
  let report: KineticIssue[]
  try {
    const fitted = fitKineticLayout(engine, spec, units, width, height, absolute && !Array.isArray(args.phrases))
    sheet = fitted.sheet
    report = fitted.report
    if (units.length !== fitted.units.length) {
      built.notes.push('按语速和实测字宽重组了 ' + (units.length - fitted.units.length) + ' 处拥挤的词，保留原声起止。')
      units = fitted.units
      spec.units = units
    }
  } catch (error) {
    return fail(`排版没跑起来（引擎出错）：${error instanceof Error ? error.message : String(error)}`)
  }
  const issueLine = (r: KineticIssue): string =>
    `「${r.text ?? ''}」${typeof r.at === 'number' ? `（场景 ${r.at.toFixed(2)} 秒）` : ''}${ISSUE_ZH[r.what] ?? r.what}${r.what === 'cut' ? ` ${Math.round((r.amount ?? 0) * 100)}%` : r.what === 'overlap' ? `：和「${r.with ?? ''}」叠了 ${Math.round((r.amount ?? 0) * 100)}%` : r.what === 'small' ? `（落稳时字只有 ${r.amount}px）` : r.what === 'fast' ? `（只停 ${r.amount} 秒）` : ''}`
  const blocks = report.filter((r) => r.block)
  if (blocks.length) {
    return fail(`排版检查没过：${blocks.length} 处切字 / 字叠字，一处都没落地`, {
      问题: blocks.slice(0, 12).map(issueLine),
      怎么改: '把那个词拆短（phrases 里自己断开、或者用 ==…== 只标一两个字）；一词一屏的长词换 face:"condensed"；还不行换一种风格'
    })
  }
  const warns = report.filter((r) => !r.block)
  const duration = num(args.duration) ?? r2(sheet.total)
  if (duration > 180) return fail(`这一段 ${r2(duration)} 秒太长了：一个场景最好 60 秒以内，按段落分几次调（fromSec / toSec 分开）`)

  // ④ 存场景
  const transparent = (theme ?? (engine.STYLES[style]?.theme as string)) === 'transparent'
  const name = str(args.name) || `动态文字·${KINETIC_STYLES.find((s) => s.key === style)?.name ?? style}·${units.slice(0, 3).map((u) => u.text).join('')}`.slice(0, 40)
  const saved = await window.desktop.mgSceneSave({
    id: sceneId || undefined,
    name,
    html: KINETIC_SCENE_HTML,
    duration,
    width,
    height,
    fps: num(args.fps) ?? project.fps,
    transparent,
    seed,
    params: { kinetic: spec },
    notes: `动态文字（${style}）：${units.length} 个词 / ${r2(duration)} 秒`
  })
  if (!saved.ok) return fail(saved.message)
  const meta = saved.meta

  // ⑤ 抽帧：每段三张（镜头在走 / 落稳 / 段尾），拼成每段一条
  const sets = engine.sampleSetsOf(sheet, 8)
  const fallback = [...new Set(sets.flatMap((s) => s.times))].slice(0, 24)
  const probe = await window.desktop.mgSceneFrames({ id: meta.id, times: fallback, autoTimes: true, maxSide: 480, format: 'jpeg' })
  if (!probe.ok) return fail(`场景已保存（${meta.id}），但加载失败：${probe.message}`, { sceneId: meta.id })
  const extra = (probe.info.extra ?? null) as Raw | null
  const report2 = extra && typeof extra.kinetic === 'object' ? (extra.kinetic as Raw) : null
  const engineSets = (Array.isArray(extra?.sampleSets) ? (extra?.sampleSets as SampleSet[]) : sets).filter((g) => g && Array.isArray(g.times))
  const sample = probe.images.map((im) => r2(im.t))
  const raw: AgentImagePart[] = probe.images.map((im) => ({ mime: im.mime === 'image/png' ? 'image/png' : 'image/jpeg', data: im.data }))
  const segWord = style === 'block' ? '块' : style === 'fisheye' ? '句' : '段'
  const sheetImgs = await contactSheets(raw, sample, engineSets, (g, t) => {
    const k = g.times.indexOf(t)
    return `第 ${g.shot + 1} ${segWord} · ${t.toFixed(2)}s${g.labels?.[k] ? ` · ${g.labels[k]}` : ''}`
  })
  const runtimeErrors = (probe.errors ?? []).slice(0, 6).map((e) => `[${e.kind}] ${e.message}`)
  const mounted = Array.isArray(report2?.layout) ? (report2?.layout as KineticIssue[]).filter((r) => r.block) : []
  const segs = Array.isArray(report2?.segs) ? (report2?.segs as Array<{ at: number; end: number; words: number }>) : []

  const out: Raw = {
    ok: true,
    sceneId: meta.id,
    version: meta.version,
    风格: `${style} ${KINETIC_STYLES.find((s) => s.key === style)?.name ?? ''}`,
    配色: sheet.themeKey,
    字型: sheet.faceKey,
    画幅: `${width}×${height}`,
    文案: from,
    词数: units.length,
    段: segs.length ? segs.map((s, i) => `第 ${i + 1} ${segWord} ${s.at}–${s.end} 秒 ${s.words} 个词`).slice(0, 16) : `${sheet.segs.length} ${segWord}`,
    总长: r2(duration),
    词表: units.slice(0, 60).map((u) => `${u.at.toFixed(2)}s ${u.text}${u.emph === 2 ? '（重点）' : u.emph === 0 ? '（虚）' : ''}`),
    ...(units.length > 60 ? { 词表说明: `只列了前 60 个（共 ${units.length} 个）` } : {}),
    ...(startSec !== undefined ? { 落位: `场景放在时间线 ${startSec} 秒（render_mg_scene 默认放回这里，声音还是时间线上原来的口播 / 歌）` } : {}),
    抽帧时间点: sample,
    ...(sheetImgs.stitched ? { 抽帧怎么看: `每${segWord}三张横着拼成一条：「镜头在走」带运动模糊是正常的，字清不清楚看「落稳」那张${style === 'block' ? '，「整块」是一块说完往后拉露出全貌' : ''}` } : {}),
    排版检查: '过了：每个词落稳的那一刻都在画面里、没有字叠字',
    ...(warns.length ? { 排版提醒: warns.slice(0, 10).map(issueLine) } : {}),
    ...(built.notes.length ? { 提醒: built.notes } : {}),
    ...(mounted.length ? { 成片里又查出: mounted.slice(0, 8).map(issueLine) } : {}),
    ...(report2?.sfx && typeof report2.sfx === 'object' ? { 音效: sfxRaw === 'off' ? '关' : `镜头大动时配了 ${(report2.sfx as { n?: number }).n ?? 0} 声` } : {}),
    ...(Array.isArray(report2?.notes) && (report2?.notes as unknown[]).length ? { 引擎提醒: report2?.notes } : {}),
    ...(runtimeErrors.length ? { 运行时报错: runtimeErrors } : {}),
    下一步:
      '看拼图：每个词出来时镜头是不是追到了它、落稳那张字清不清楚、重点词是不是够大够显眼。要改就带 sceneId 再调' +
      '（换 style / theme、用 phrases 改断句、==词== 标重点）。满意了 render_mg_scene 渲成片段（给了 startSec 就落回那一秒），或者这次直接传 render:true'
  }
  if (args.render === true) {
    const res = await deps.render({ sceneId: meta.id, wait: args.wait === true })
    return { content: JSON.stringify({ ...out, 渲染: JSON.parse(res.content) }), images: sheetImgs.images }
  }
  return { content: JSON.stringify(out), images: sheetImgs.images }
}

function hashSeed(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return (h % 99991) + 1
}

// ── 入口 ────────────────────────────────────────────────────────────

export async function runKineticTool(name: string, args: Raw, deps: KineticToolDeps): Promise<AgentToolResult | null> {
  if (name === 'kinetic_reference') return reference()
  if (name === 'make_kinetic_scene') return makeScene(args, deps)
  return null
}
