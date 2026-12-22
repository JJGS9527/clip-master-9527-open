/**
 * 「钢琴卷帘 AI 逐音编曲」的无界面入口：AI 剪辑要配乐时，让对话模型用钢琴卷帘的工具
 * 一条条写出和声、贝斯、鼓、旋律，再用 SoundFont 音色渲染成配乐铺到配乐轨。
 *
 * ## 和另外两条路的分工
 *
 * | 路 | 谁在编 | 代价 | 适合 |
 * |---|---|---|---|
 * | 风格模板（mgMusic.arrangeMusic） | 程序按风格表展开 | 几秒、不花 token | 要得急、风格常规 |
 * | **这里** | 对话模型用钢琴卷帘工具逐音写 | 几轮模型请求（半分钟到两分钟） | 要贴合片子的情绪和段落 |
 * | AI 音乐模型（generate_music） | 本地 YuE 等 | 要装几个 GB 的模型、吃显存、几分钟 | 要人声 / 要丰富编曲 |
 *
 * ## 为什么能复用钢琴卷帘那套而不用另写一遍
 *
 * `lib/music/rollTools.ts` 刻意不认识 store：它只要一个 {@link RollHost}。钢琴卷帘窗口给的是
 * 「真的会播、会渲染」的宿主，这里给的是「只写音符，不播不渲染」的宿主 —— 工具声明、
 * 提示词、执行器、每轮注进去的曲子现状全都照用。
 *
 * ## 几处刻意的设计
 *
 * - **不给 play_song / render_song**：前者会在用户耳边放出声来（这是后台任务，用户没要求听），
 *   后者会自己把曲子铺到时间线上 —— 长度、音量、落轨位置由调用方（musicBedTool）统一决定。
 * - **编完微调速度**：模型按「小节数 = 秒数 × BPM ÷ 240」算出来的小节数一定是整数，
 *   和画面长度总差零点几秒到两三秒。编完把速度拉到正好铺满（最多 ±6%，再多就听得出赶或拖），
 *   这样最后一小节的收尾正好落在画面结尾，不用靠淡出遮掩。
 * - **编不出来就退回风格模板**：模型没写出一个音、或者写出来是哑的（都在静音轨上），
 *   调用方照样能出一段配乐，不会让「配乐」这一步整个失败。
 */
import type { AgentChatMessage } from '../../../shared/agentChat'
import { MG_MUSIC_STYLES, matchMusicStyle } from '../../../shared/mgMusicStyles'
import { useSettings } from '../store/settingsStore'
import { usePianoRoll } from '../store/pianoRollStore'
import { previewLog } from '@kb/preview-engine'
import { ROLL_TOOLS, rollScene, type RollHost } from './music/rollTools'
import { beatsPerBar, newSong, songBars, songEndBeats, type RollSong } from './music/song'

export type ComposeBrief = {
  /** 配乐要多长（秒） */
  durationSec: number
  /** 片子讲的是什么 / 要什么情绪（拿去写进给模型的任务说明） */
  topic?: string
  /** 风格 id 或中文；空 = 按设置里的默认风格（设置也是 auto 时让模型自己定） */
  style?: string
  /** 时间线上有旁白：配乐要让路（密度低、少旋律、避开人声频段） */
  narration: boolean
  /** 曲名 */
  title?: string
  /** 用哪家模型（一般传 currentAgentModel()） */
  providerId: string
  modelId: string
  signal?: AbortSignal
  /** 进度文字（界面状态条） */
  onProgress?: (text: string) => void
}

export type ComposeResult =
  | { ok: true; song: RollSong; rounds: number; notes: string[] }
  | { ok: false; message: string }

/** 编曲最多跑几轮：一首 8–32 小节的 BGM，正常是「定曲子 → 挑音色 → 建轨 → 写和声 / 贝斯 / 鼓 / 旋律 → 核对」七八轮 */
const MAX_ROUNDS = 16
/** 速度最多拉多少：再多听得出赶 / 拖 */
const TEMPO_TOLERANCE = 0.06

/**
 * 后台编曲的补充说明。`ROLL_GUIDE` 是写给「钢琴卷帘窗口里陪用户编曲」的（会说「告诉用户」「满意了再渲染」），
 * 这里要把它掰成后台任务：没有用户在等着对话，写完就结束。
 */
function backgroundGuide(brief: ComposeBrief, plan: { bpm: number; bars: number; barSec: number; style: string; mood: string }): string {
  return [
    '# 这一轮是后台任务（没有用户在和你对话）',
    `你在给一条**${Math.round(brief.durationSec)} 秒**的视频编配乐。写完音符就结束，不要问问题、不要等确认、不要说「满意了告诉我」。`,
    '不要调 play_song（会在用户耳边放出声来）、也不要调 render_song（渲染和铺到时间线由程序统一做）。',
    '',
    '# 这条片子',
    `- 时长：${brief.durationSec.toFixed(1)} 秒`,
    `- 风格：${plan.style}${plan.mood ? `（${plan.mood}）` : ''}`,
    brief.topic ? `- 内容 / 情绪：${brief.topic}` : '- 内容：没给，按风格编',
    brief.narration
      ? '- **有口播旁白**：配乐是垫在人声下面的。密度要低、不要主旋律（会和人声抢）、不要长时间停在 1–4kHz（人声最关键的频段）、不要突然的强音；铺底 + 简单鼓点 + 低音就够。'
      : '- 没有旁白：配乐就是主角，可以有明确的旋律和起伏。',
    '',
    '# 长度要正好',
    `- 按 ${plan.bpm} BPM、4/4 算，一小节 ${plan.barSec.toFixed(2)} 秒，**写 ${plan.bars} 小节**正好铺满（set_song 里 bpm=${plan.bpm}、bars=${plan.bars}）。`,
    '- 想换速度就自己按「小节数 = 秒数 × BPM ÷ 240」重算小节数（4/4）。编完程序会把速度微调几个百分点，让最后一小节正好落在画面结尾。',
    '- 最后一小节要**收住**：回到主和弦（或属和弦），别停在半句上；鼓在最后一拍可以给一下收尾。',
    '',
    '# 做完的标准',
    '- 至少 3 条轨道（和声 / 低音 / 鼓，有旋律更好），每条都真的有音符，没有空轨；',
    `- 音符铺满 ${plan.bars} 小节（不要只写前两小节就交差）；重复的段落用 edit_notes duplicate 复制再改几处，别每小节从头写；`,
    '- 写完调一次 get_song 核对：小节对不对齐、有没有空轨、音域合不合理（看返回里的「检查」提醒）。',
    '- 核对完直接用一句话说你编了什么（几条轨道、什么和声、多少小节）就结束。'
  ].join('\n')
}

/** 按风格和时长定个起步方案：速度、一小节几秒、写几小节 */
export function planOf(brief: ComposeBrief): { bpm: number; bars: number; barSec: number; style: string; mood: string } {
  const want = String(brief.style ?? '').trim()
  const setting = useSettings.getState().ai.musicStyle
  const matched = matchMusicStyle(want) ?? (setting && setting !== 'auto' ? MG_MUSIC_STYLES.find((item) => item.id === setting) ?? null : null)
  const bpm = matched?.bpm ?? (brief.narration ? 92 : 108)
  const barSec = (60 / bpm) * 4
  const bars = Math.max(2, Math.min(256, Math.round(brief.durationSec / barSec)))
  return {
    bpm,
    bars,
    barSec,
    style: matched ? `${matched.label}（${matched.id}）` : want || '你自己定（口播配乐一般是温暖、科技、电影感这几类）',
    mood: matched?.mood ?? ''
  }
}

/** 这首曲子有没有真的能响的音符（排掉静音轨：全在静音轨上等于哑的） */
function audibleNotes(song: RollSong): number {
  const solo = song.tracks.some((track) => track.solo)
  return song.tracks.filter((track) => !track.mute && (!solo || track.solo)).reduce((sum, track) => sum + track.notes.length, 0)
}

/**
 * 把速度拉到「曲子正好 durationSec 秒」。
 *
 * 模型写出来的是整数小节，和画面长度总差一点。差得不多（±6% 以内）就改速度铺满 ——
 * 比靠淡出遮掩、或者循环接一段半截的小节干净。超出容差就不动（宁可让 renderMusic 去截 / 淡出）。
 */
export function fitTempo(song: RollSong, durationSec: number): { song: RollSong; note?: string } {
  const beats = Math.max(songEndBeats(song), songBars(song) * beatsPerBar(song))
  if (!(beats > 0) || !(durationSec > 0)) return { song }
  const want = (beats * 60) / durationSec
  const ratio = want / song.bpm
  if (Math.abs(ratio - 1) < 0.002) return { song }
  if (ratio < 1 - TEMPO_TOLERANCE || ratio > 1 + TEMPO_TOLERANCE) {
    return { song, note: `编出来是 ${((beats * 60) / song.bpm).toFixed(1)} 秒，和要的 ${durationSec.toFixed(1)} 秒差得多（超过 6%），没有改速度（渲染时会截断 / 淡出收尾）` }
  }
  const bpm = Math.round(want * 100) / 100
  return {
    song: { ...song, bpm, updatedAt: new Date().toISOString() },
    note: `速度从 ${song.bpm} 微调到 ${bpm} BPM（${(Math.abs(ratio - 1) * 100).toFixed(1)}%），让最后一小节正好落在画面结尾`
  }
}

/**
 * 让对话模型用钢琴卷帘的工具编一首配乐。返回编好的曲子（已经存进钢琴卷帘的曲子列表，用户能打开接着改）。
 *
 * 调用方负责渲染、落轨、音量（见 musicBedTool）。编不出来时返回 ok:false，调用方应当退回风格模板。
 */
export async function composeRollSong(brief: ComposeBrief): Promise<ComposeResult> {
  if (!brief.providerId || !brief.modelId) return { ok: false, message: '没有正在用的对话模型，没法让 AI 编曲' }
  const plan = planOf(brief)
  const bank = useSettings.getState().ai.musicBank
  const title = brief.title?.trim() || `AI 配乐 · ${Math.round(brief.durationSec)} 秒`
  // 空曲子先进曲库：host(songId) 认的是列表里的那一份（不在列表里它会退回「当前曲子」，那就会去改用户正在编的曲子）
  const seed = newSong({ title, bpm: plan.bpm, timeSig: [4, 4], bars: plan.bars, tracks: [] })
  usePianoRoll.getState().addSong(seed)
  const store = usePianoRoll.getState()
  /**
   * 后台宿主：写音符走 store（曲子在钢琴卷帘里看得见、能撤销），但播放和渲染掐掉 ——
   * 工具清单里已经去掉了这两个，这里再兜一层（提示词没看住、或者以后工具改名）。
   */
  const host: RollHost = {
    ...store.host(seed.id),
    transport: async () => '后台编曲，不播放（用户没在听）',
    render: async () => ({ ok: false, message: '后台编曲不自己渲染：写完音符就结束，渲染和铺到时间线由程序做' })
  }
  const base = rollScene(host)
  const guide = backgroundGuide(brief, plan)
  const scene = {
    ...base,
    name: '配乐编曲',
    // play_song / render_song 不给（见文件头）
    tools: ROLL_TOOLS.filter((tool) => tool.name !== 'play_song' && tool.name !== 'render_song'),
    systemMessages: (ctx: { skillId?: string | null; genreId?: string | null }) => {
      const list = base.systemMessages(ctx)
      // 曲子现状（每轮都变）留在最后一条，后台说明插在它前面，这样前缀缓存只在最后一条失效
      return [...list.slice(0, -1), { role: 'system' as const, content: guide }, ...list.slice(-1)]
    },
    usePlan: false,
    maxRounds: MAX_ROUNDS
  }
  const history: AgentChatMessage[] = [
    {
      role: 'user',
      content:
        `给这条片子编一段 ${brief.durationSec.toFixed(1)} 秒的配乐。` +
        `${brief.topic ? `片子讲的是：${brief.topic}。` : ''}` +
        `${brief.narration ? '有口播旁白，配乐垫在人声下面。' : ''}` +
        `音色库：${bank === 'builtin' ? '只用内置音色库（bankId=builtin）' : '有装好的 GM 采样音色库就优先用（先 list_instruments 看一眼）'}。` +
        '按上面的要求写完音符就结束。'
    }
  ]
  const started = Date.now()
  brief.onProgress?.('AI 正在编配乐…')
  let rounds = 0
  try {
    // 动态 import：agentRun → agentTools → musicBedTool → 这里，静态 import 会成环
    const { runAgentTurn } = await import('./agentRun')
    const outcome = await runAgentTurn({
      providerId: brief.providerId,
      modelId: brief.modelId,
      history,
      scene,
      signal: brief.signal,
      onEvent: (event) => {
        if (event.type === 'round') {
          rounds = event.round + 1
          brief.onProgress?.(`AI 正在编配乐（第 ${rounds} 轮）…`)
        }
        if (event.type === 'tool-end' && !event.ok) {
          previewLog.log('agent', 'debug', '编曲工具失败', { tool: event.name, message: event.content.slice(0, 160) })
        }
      }
    })
    previewLog.log('agent', 'info', 'AI 编曲回合结束', {
      轮: rounds,
      ms: Date.now() - started,
      ok: outcome.ok,
      ...(outcome.aborted ? { 中断: true } : {}),
      ...(outcome.exhausted ? { 轮数用完: true } : {}),
      ...(outcome.halted ? { 停下: outcome.halted } : {})
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.log('agent', 'warn', 'AI 编曲失败', { message })
    usePianoRoll.getState().deleteSong(seed.id)
    return { ok: false, message: `AI 编曲失败：${message}` }
  }
  const written = usePianoRoll.getState().songs.find((item) => item.id === seed.id)
  if (!written || audibleNotes(written) < 8) {
    usePianoRoll.getState().deleteSong(seed.id)
    return {
      ok: false,
      message: written
        ? `AI 跑了 ${rounds} 轮但几乎没写出音符（${audibleNotes(written)} 个能响的音）`
        : 'AI 编的曲子不见了（被删掉了？）'
    }
  }
  const fitted = fitTempo(written, brief.durationSec)
  if (fitted.song !== written) usePianoRoll.getState().applyTo(seed.id, '配乐速度微调', fitted.song)
  const notes = [
    `AI 逐音编曲：${fitted.song.tracks.filter((track) => track.notes.length).length} 条轨道、${audibleNotes(fitted.song)} 个音、${songBars(fitted.song)} 小节（跑了 ${rounds} 轮）`,
    ...(fitted.note ? [fitted.note] : [])
  ]
  return { ok: true, song: fitted.song, rounds, notes }
}
