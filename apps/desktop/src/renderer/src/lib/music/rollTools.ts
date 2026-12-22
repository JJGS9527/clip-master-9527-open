/**
 * 钢琴卷帘的 AI 编曲场景：工具声明、提示词、工具实现。
 *
 * 和动效设计场景（motionDesignTools.ts）同一个结构：这一层不认识 store，
 * 读写曲子、查音色、渲染、播放都由调用方以 `RollHost` 注入 —— 依赖方向单向（store → tools），
 * 自检脚本也能喂一个假 host 在 Node 里直接跑。
 *
 * 工具刻意做成「乐理层」而不是「一个个音」：和弦用符号 + 织体（write_chords），鼓用步进谱（write_drums），
 * 模型不必自己把 Am7 拆成 A C E G、再算每个八分音符的起点 —— 那正是它最容易写错的地方。
 */
import type { AgentToolDef } from '../../../../shared/agentChat'
import type { AgentScene } from '../agentRun'
import type { AgentToolResult } from '../agentTools'
import { chordAt, fitStrongBeats, melodyNotes, parseMelodyPitches, parseRhythm } from './melody'
import {
  CHORD_STYLES,
  CHORD_VOICINGS,
  DRUM_KEYS,
  DYNAMICS_SHAPES,
  MAX_BARS,
  MAX_TRACKS,
  SCALES,
  beatsPerBar,
  chordPitchClasses,
  shapeVelocities,
  type ChordMark,
  type ChordVoicing,
  type DynamicsShape,
  type ProgressionSection,
  dedupeNotes,
  drumKey,
  drumPatternNotes,
  fitToScale,
  gridFromText,
  humanizeNotes,
  inBeatRange,
  inScale,
  keyLabel,
  legatoNotes,
  newTrack,
  normalizeNote,
  parseKey,
  parsePitch,
  parseProgression,
  pitchName,
  progressionNotes,
  quantizeNotes,
  songBars,
  songEndBeats,
  sortNotes,
  stretchNotes,
  tidy,
  type ChordStyle,
  type NoteDraft,
  type RollNote,
  type RollSong,
  type RollTrack
} from './song'
import { wantsDrumKit } from './instrumentMatch'

// ── 宿主 ────────────────────────────────────────────────────────────────

export type InstrumentList = {
  /** license：许可和能不能商用；attribution：要求署名的音色库，发布作品时要写的署名（用了它就要提醒用户） */
  banks: Array<{ bankId: string; name: string; status: string; presets?: number; license?: string; attribution?: string }>
  presets: Array<{ instrument: string; name: string; bank: number; program: number; family: string; bankName: string }>
  total: number
  note?: string
}

export type ResolvedInstrument = { key: string; name: string; drums: boolean; note?: string }

export type RollRenderOptions = { place: boolean; startFrame?: number; volume?: number; title?: string; range?: 'song' | 'loop' }

export type RollHost = {
  /** 当前曲子（每次调用都拿最新的） */
  song: () => RollSong
  /** 提交一次修改（进卷帘的撤销记录，label 是撤销提示） */
  commit: (label: string, next: RollSong) => void
  /** 用户在卷帘上选中的音 */
  selection: () => { trackId: string | null; noteIds: string[] }
  instruments: (query: { query?: string; family?: string; bankId?: string; limit?: number }) => Promise<InstrumentList>
  /** 音色键或一段描述（"piano" / "弦乐" / "fluid|0:48"）→ 具体音色 */
  resolveInstrument: (text: string, drums: boolean) => Promise<ResolvedInstrument | null>
  /** 音色键 → 名字（库没加载过就原样返回键） */
  instrumentName: (key: string) => string
  /** 在这个音色上发不出声的音高（音色的键区没覆盖到） */
  silentPitches?: (instrument: string, pitches: number[]) => Promise<number[]>
  render: (options: RollRenderOptions) => Promise<Record<string, unknown>>
  transport: (action: 'play' | 'stop', fromBeat?: number) => Promise<string>
}

// ── 工具声明 ────────────────────────────────────────────────────────────

const NOTE_ARRAY_DOC =
  '音符数组。每项 [音高, 起点拍, 时长拍, 力度?]，例如 ["C4", 0, 1, 90]。音高写音名（C4 = 60、F#3、Bb2）或键号；' +
  '同时按下的几个音可以写成 [["C4","E4","G4"], 0, 2, 80]。鼓轨的音高可以写鼓件名（kick / snare / hat…）。' +
  '起点相对 startBar 那一小节的第 1 拍（0 = 该小节开头）。也接受 {pitch, start, dur, vel} 对象。'

const RANGE_PROPS = {
  fromBar: { type: 'number', description: '起始小节（从 1 开始，含）' },
  toBar: { type: 'number', description: '结束小节（含）' }
}

export const ROLL_TOOLS: AgentToolDef[] = [
  {
    name: 'get_song',
    description:
      '读当前曲子：速度、拍号、调、小节数、每条轨道（trackId / 名字 / 音色 / 音量…）和音符。**改之前先读** —— 用户可能在卷帘上手动改过。' +
      '音符格式 [音名, 起点拍, 时长拍, 力度]，这里的起点是从曲子开头算的绝对拍（第 1 小节第 1 拍 = 0）。音符多时用 trackId / fromBar / toBar 分段看。',
    parameters: {
      type: 'object',
      properties: { trackId: { type: 'string', description: '只看这条轨道' }, ...RANGE_PROPS }
    }
  },
  {
    name: 'set_song',
    description: '改曲子的整体设置：曲名、速度、拍号、调、小节数、循环区。只改传了的项。',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        bpm: { type: 'number', description: '速度（20–320）' },
        timeSig: { type: 'string', description: '拍号，例如 "4/4"、"3/4"、"6/8"' },
        key: { type: 'string', description: `调，例如 "C major"、"A minor"、"D dorian"、"G pentatonic"；传 "none" 取消。可用调式：${Object.keys(SCALES).join(' / ')}` },
        bars: { type: 'number', description: `曲长（小节，1–${MAX_BARS}）。导出音频按这个长度（音符更长时按音符）` },
        loop: {
          type: 'object',
          description: '循环区（卷帘播放时循环这一段）',
          properties: { on: { type: 'boolean' }, fromBar: { type: 'number' }, toBar: { type: 'number' } }
        }
      }
    }
  },
  {
    name: 'list_instruments',
    description:
      '列出能用的音色（SoundFont 预设）。内置音色库一定有（自研合成：GM 全部 128 个音色 + 标准 / 808 两套鼓组，可商用）；' +
      '用户下载的免费音色库（FluidR3 / MuseScore General / GeneralUser GS 这类 GM 全套，和单件的钢琴、吉他、贝斯、打击乐、合成铺底 / 音效）和自己导入的 sf2 / sf3 也在这里，真实采样通常更像真乐器 —— 有就优先用。' +
      '音色库带 attribution 的要求署名：用了就把署名告诉用户。' +
      '返回的 instrument 字段就是 add_track / update_track 要填的音色键。',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '按名字搜（英文预设名，例如 piano、strings、pad、bass、flute；也认中文乐器族名）' },
        family: { type: 'string', description: 'GM 乐器族：钢琴 / 半音阶打击乐 / 风琴 / 吉他 / 贝斯 / 弦乐 / 合奏 / 铜管 / 簧管 / 笛 / 合成主音 / 合成铺底 / 合成效果 / 民族乐器 / 打击乐 / 音效 / 鼓组' },
        bankId: { type: 'string', description: '只看某个音色库' },
        limit: { type: 'number', description: '最多返回几条（默认 60）' }
      }
    }
  },
  {
    name: 'add_track',
    description: '加一条轨道（一个声部一条：鼓、贝斯、和声、旋律、铺底…）。返回 trackId。',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: '轨道名，例如「贝斯」「钢琴和声」「主旋律」' },
        instrument: { type: 'string', description: '音色键（list_instruments 返回的 instrument），或一段描述让程序去找（"piano"、"strings"、"synth bass"、"鼓"）' },
        drums: { type: 'boolean', description: '鼓轨（音高按 GM 鼓件解释）。instrument 是鼓组时可以不写' },
        volume: { type: 'number', description: '音量 0–1.5（默认 0.8）' },
        pan: { type: 'number', description: '声像 -1 左 … 1 右' },
        reverb: { type: 'number', description: '混响 0–1' }
      },
      required: ['name', 'instrument']
    }
  },
  {
    name: 'update_track',
    description: '改一条轨道的设置（名字、音色、音量、声像、混响、静音、独奏）。只改传了的项。',
    parameters: {
      type: 'object',
      properties: {
        trackId: { type: 'string' },
        name: { type: 'string' },
        instrument: { type: 'string', description: '音色键或描述，同 add_track' },
        drums: { type: 'boolean' },
        volume: { type: 'number' },
        pan: { type: 'number' },
        reverb: { type: 'number' },
        mute: { type: 'boolean' },
        solo: { type: 'boolean' }
      },
      required: ['trackId']
    }
  },
  {
    name: 'remove_track',
    description: '删掉一条轨道（连同它的音符）。用户可以在卷帘上 Ctrl+Z 撤销。',
    parameters: { type: 'object', properties: { trackId: { type: 'string' } }, required: ['trackId'] }
  },
  {
    name: 'write_notes',
    description:
      '往一条轨道按绝对拍写音符（特殊段落、过门、鼓的加花、要精确控制每个音时）。旋律优先用 write_melody（节奏型 + 音高），和声优先用 write_chords，常规鼓型优先用 write_drums。' +
      'mode：add 叠加（默认）/ replaceRange 先清掉这几小节里原有的音再写 / replace 清空整条轨道再写。repeat 把这一段接着重复几遍。',
    parameters: {
      type: 'object',
      properties: {
        trackId: { type: 'string' },
        notes: { type: 'array', description: NOTE_ARRAY_DOC, items: {} },
        startBar: { type: 'number', description: '从第几小节开始（默认 1）' },
        mode: { type: 'string', enum: ['add', 'replaceRange', 'replace'] },
        toBar: { type: 'number', description: 'replaceRange 要清到第几小节（默认按这批音符覆盖到的整小节）' },
        repeat: { type: 'number', description: '这一段总共出现几遍（默认 1）' }
      },
      required: ['trackId', 'notes']
    }
  },
  {
    name: 'write_melody',
    description:
      '用「节奏型 + 音高」写旋律（主旋律、副旋律、独奏）：rhythm 是一串时值（循环使用），notes 是音高（音名或调内级数），程序按节奏排好每个音的起点和时长、加力度起伏。' +
      '同一个节奏型配不同的音就是动机；passes 让整段按调内级数移位再来一遍（模进），一个动机就能发展成一句。fitChords 让强拍落在和弦音上。比 write_notes 容易写出长短有致的旋律。',
    parameters: {
      type: 'object',
      properties: {
        trackId: { type: 'string' },
        startBar: { type: 'number', description: '从第几小节开始（默认 1）' },
        rhythm: {
          type: 'string',
          description:
            '节奏型：q 四分（1 拍）、e 八分（半拍）、s 十六分、h 二分、w 全音符，附点加 .（q. = 1.5 拍），三连音加 3（e3 = 1/3 拍），休止前面加 r（rq、re）；也可以直接写拍数。' +
            '空格分开，| 分小节只为好看。循环使用直到 notes 用完。例 "q. e q q | h. rq"、"e e q e q e"'
        },
        notes: {
          description:
            '音高，空格分开，按顺序配给节奏里的音（休止不占）：音名 "E5 D5 C5 G4"（字母大写），或调内级数 "3 2 1 5,"（1 = 曲子的主音；\' 高八度、, 低八度；#4、b7 升降半音）。~ 把上一个音延长一格，0 休止一格。'
        },
        octave: { type: 'number', description: '写级数时 1 级落在哪个八度（默认 4 = C4 附近；人声 / 长笛 / 小提琴旋律常用 4–5）' },
        passes: { type: 'array', items: { type: 'number' }, description: '模进：每一遍整体在调里移几级。[0, -1, -2, 0] = 原样、低一级、低两级、回原位；不写 = 一遍' },
        everyBars: { type: 'number', description: '每一遍隔几小节（默认按一遍的长度取整到小节）' },
        chords: { description: '这一段的和弦（写法同 write_chords 的 chords，从 startBar 开始）；不写就用 write_chords 记下的和弦进行。fitChords 和调外音检查用' },
        fitChords: { type: 'boolean', description: 'true = 落在强拍上、半拍以上的音如果不是当时和弦里的音，挪到最近的和弦音（默认 false）' },
        vel: { type: 'number', description: '基础力度（默认 90）' },
        dynamics: { type: 'string', enum: Object.keys(DYNAMICS_SHAPES), description: Object.entries(DYNAMICS_SHAPES).map(([k, v]) => `${k} ${v}`).join('；') + '。默认 phrase' },
        phraseBars: { type: 'number', description: '一个乐句几小节（dynamics=phrase 用，默认 4）' },
        legato: { type: 'number', description: '每个音响多长：1 连奏、0.92 默认（音和音之间留一点缝）、0.5 断音' },
        mode: { type: 'string', enum: ['add', 'replaceRange', 'replace'], description: '默认 replaceRange（先清掉这几小节原有的音）' }
      },
      required: ['trackId', 'rhythm', 'notes']
    }
  },
  {
    name: 'write_chords',
    description:
      '按和弦进行写一条轨道（钢琴 / 吉他 / 铺底的和声，或贝斯线）。程序负责把和弦符号拆成音、排声部（相邻和弦自动选最近的转位），按织体展开，并记下和弦进行（写旋律、检查调外音时用）。' +
      'voicing 控制排法（默认 auto：钢琴 / 吉他类织体用 open 开放排列，pad / offbeat 用 drop2）；sections 按段落换织体（主歌分解、副歌柱式…）；dynamics 加力度起伏（默认 phrase）。' +
      '和弦符号：C Cm C7 Cmaj7 Cm7 Cdim Cdim7 Caug Csus2 Csus4 C6 Cm6 C69 C9 Cmaj9 Cm9 Cadd9 C7b9 C7#9 Cm7b5 C11 C13 C/E（斜线低音），休止写 N.C.。',
    parameters: {
      type: 'object',
      properties: {
        trackId: { type: 'string' },
        chords: {
          description:
            '和弦进行。字符串 "Am7 F C G"（每个和弦 beatsPerChord 拍）；用 | 分小节时同一小节里的和弦平分："Am7 | F | C G"。' +
            '也可以是数组 [["Am7", 4], ["F", 2], ["G", 2]]（和弦, 拍数）。'
        },
        startBar: { type: 'number', description: '从第几小节开始（默认 1）' },
        beatsPerChord: { type: 'number', description: '字符串写法里每个和弦几拍（默认一小节）' },
        style: { type: 'string', enum: Object.keys(CHORD_STYLES), description: Object.entries(CHORD_STYLES).map(([k, v]) => `${k} ${v}`).join('；') },
        octave: { type: 'number', description: '和弦所在八度（默认 4 = C4 附近；贝斯织体默认 2）' },
        vel: { type: 'number', description: '力度（默认 84，铺底 72）' },
        step: { type: 'number', description: '琶音 / 阿尔贝蒂的步长（拍），默认 0.5 = 八分音符，0.25 = 十六分' },
        rhythm: { type: 'string', description: '自定义节奏（覆盖 style 的节奏）：x 起音、X 重音、- 延音、. 休止；每格 rhythmStep 拍，在每个和弦里循环。例 "x..x..x.x..x..x."' },
        rhythmStep: { type: 'number', description: 'rhythm 每格几拍（默认 0.25）' },
        voicing: {
          type: 'string',
          enum: ['auto', ...Object.keys(CHORD_VOICINGS)],
          description: `排法：auto（默认）按织体自动选；${Object.entries(CHORD_VOICINGS).map(([k, v]) => `${k} ${v}`).join('；')}`
        },
        sections: {
          type: 'array',
          description:
            '按段落换织体：每项是一段小节（整首曲子的小节号）用的设置，没写的项沿用外面的。例 [{ "fromBar": 1, "toBar": 8, "style": "broken" }, { "fromBar": 9, "toBar": 16, "style": "pulse-8", "vel": 92 }, { "fromBar": 16, "style": "block" }]',
          items: {
            type: 'object',
            properties: {
              fromBar: { type: 'number', description: '从第几小节（含）' },
              toBar: { type: 'number', description: '到第几小节（含）；不写到下一段开始' },
              style: { type: 'string', enum: Object.keys(CHORD_STYLES) },
              voicing: { type: 'string', enum: ['auto', ...Object.keys(CHORD_VOICINGS)] },
              vel: { type: 'number' },
              octave: { type: 'number' },
              step: { type: 'number' },
              rhythm: { type: 'string' },
              rhythmStep: { type: 'number' }
            },
            required: ['fromBar']
          }
        },
        dynamics: { type: 'string', enum: Object.keys(DYNAMICS_SHAPES), description: Object.entries(DYNAMICS_SHAPES).map(([k, v]) => `${k} ${v}`).join('；') + '。默认 phrase' },
        phraseBars: { type: 'number', description: '一个乐句几小节（dynamics=phrase 用，默认 4）' },
        mode: { type: 'string', enum: ['add', 'replaceRange', 'replace'] },
        repeat: { type: 'number', description: '整段进行重复几遍（默认 1）' }
      },
      required: ['trackId', 'chords', 'style']
    }
  },
  {
    name: 'write_drums',
    description:
      '用步进谱写鼓。一行一个鼓件，每个字符一格：X 重音、x 普通、o 轻（鬼音）、1–9 指定力度、. 或 - 休止（空格和 | 只为好看）。' +
      '16 格 = 一小节的十六分音符；一行写 32 格就是两小节的变化；不够 bars 时循环。' +
      `鼓件：${[...new Set(Object.keys(DRUM_KEYS).filter((k) => /^[a-z0-9]+$/.test(k)))].slice(0, 40).join(' ')}，也可以直接写 GM 键号。`,
    parameters: {
      type: 'object',
      properties: {
        trackId: { type: 'string', description: '鼓轨。不写就用第一条鼓轨，没有就新建一条' },
        pattern: { type: 'object', description: '例：{ "kick": "x...x...x...x...", "snare": "....x.......x...", "hat": "x.x.x.x.x.x.x.x." }' },
        startBar: { type: 'number', description: '从第几小节开始（默认 1）' },
        bars: { type: 'number', description: '写几小节（默认 = 最长那一行的长度）' },
        stepsPerBar: { type: 'number', description: '每小节几格（默认 16；三连音律动用 12）' },
        swing: { type: 'number', description: '摇摆 0–0.6：偶数格往后推（lo-fi 0.15–0.25，爵士 0.3）' },
        vel: { type: 'number', description: '整体力度百分比（默认 100）' },
        mode: { type: 'string', enum: ['add', 'replaceRange', 'replace'] }
      },
      required: ['pattern']
    }
  },
  {
    name: 'edit_notes',
    description:
      '批量改已有的音符。范围：target=selection（用户在卷帘上选中的音）/ range（fromBar–toBar，可再加 pitchFrom / pitchTo）/ all（整条轨道）。' +
      'op：transpose 移调（amount 半音）/ shift 平移（amount 拍）/ velocity 力度（mode set|scale|add + amount）/ quantize 量化（grid 如 "1/16"，amount 强度 0–1）/ ' +
      'humanize 人性化（amount 0–1）/ legato 连奏 / stretch 伸缩（amount 倍数，2 = 放慢一倍）/ duplicate 复制到紧接着的后面（times 遍，覆盖目标小节里原有的音）/ delete 删除 / toScale 调外音挪进调内 / dedupe 去重。',
    parameters: {
      type: 'object',
      properties: {
        trackId: { type: 'string', description: 'target 不是 selection 时必填' },
        target: { type: 'string', enum: ['selection', 'range', 'all'] },
        ...RANGE_PROPS,
        pitchFrom: { type: 'string', description: '只改这个音高以上的（含），音名或键号' },
        pitchTo: { type: 'string', description: '只改这个音高以下的（含）' },
        op: { type: 'string', enum: ['transpose', 'shift', 'velocity', 'quantize', 'humanize', 'legato', 'stretch', 'duplicate', 'delete', 'toScale', 'dedupe'] },
        amount: { type: 'number' },
        mode: { type: 'string', enum: ['set', 'scale', 'add'], description: 'velocity 用：set 设成 / scale 乘 / add 加' },
        grid: { type: 'string', description: 'quantize 用：1/4、1/8、1/16、1/8t…' },
        times: { type: 'number', description: 'duplicate 用：复制几遍' }
      },
      required: ['op']
    }
  },
  {
    name: 'play_song',
    description: '在卷帘里播放 / 停止（给用户听；你自己听不到，别用它来「检查」）。',
    parameters: {
      type: 'object',
      properties: { action: { type: 'string', enum: ['play', 'stop'] }, fromBar: { type: 'number', description: '从第几小节开始播（默认 1）' } },
      required: ['action']
    }
  },
  {
    name: 'render_song',
    description:
      '把曲子渲染成 wav：进「AI 音乐」曲库（能试听、保存为资产）；place:"timeline" 同时导入素材并铺到时间线的配乐轨。用户说满意、要用时再调。返回时长、峰值、响度。',
    parameters: {
      type: 'object',
      properties: {
        place: { type: 'string', enum: ['none', 'timeline'], description: '默认 none（只进曲库）' },
        startFrame: { type: 'number', description: '放到时间线第几帧（默认 0）' },
        volume: { type: 'number', description: '时间线片段音量（默认 0.25，配乐垫在口播下面）' },
        title: { type: 'string', description: '曲库里显示的名字（默认曲名）' },
        range: { type: 'string', enum: ['song', 'loop'], description: 'song 整首（默认）/ loop 只渲循环区' }
      }
    }
  }
]

export const ROLL_GUIDE = `你是「钢琴卷帘」里的编曲助手。用户说想要什么样的音乐，你用工具把它写成多轨 MIDI（每条轨道一个 SoundFont 音色）：用户在卷帘上看得到、能播放、能手改，满意了再渲染成音频进曲库或时间线。

# 坐标
- 时间单位是「拍」（四分音符 = 1 拍）。一小节几拍看拍号：4/4 是 4 拍，3/4 是 3 拍，6/8 是 3 拍（6 个八分音符）。
- 八分音符 0.5 拍、十六分 0.25、八分三连音 1/3（写 0.3333）、附点四分 1.5。
- write_* 工具用 startBar（小节号，从 1 开始）+ 小节内的相对起点；get_song 返回的是从头算的绝对拍（第 1 小节第 1 拍 = 0）。
- 音高写音名：C4 = 中央 C = 60，A4 = 69。升号 #、降号 b（F#3、Bb2）。
- 力度 1–127：pp≈35 p≈50 mp≈65 mf≈80 f≈96 ff≈112。

# 流程
1. 先在心里定好：结构（几段、每段几小节，例如 A 8 + A' 8 + B 8 + A 8）、每段的和弦进行、终止在哪、高潮在哪、哪一段用什么织体。
2. set_song 定速度、拍号、调、小节数（口播 BGM 常写 8 或 16 小节、首尾能接上循环）。
3. list_instruments 挑音色。用户下载 / 导入过采样音色库（FluidR3、MuseScore General、GeneralUser GS 这类 GM 全套，单件的钢琴 / 吉他 / 贝斯 / 打击乐 / 合成铺底，或自己的 sf2 / sf3）就优先用那些（真实采样），没有就用内置音色库（GM 128 个音色都有，按 GM 编号挑）。
   只有内置音色、用户又想要更真实的乐器声时，告诉用户可以在卷帘音色菜单里点「免费音色库」下载（许可都允许商用）；自己导入的音色库要提醒用户确认许可。
   音色库带 attribution 的（CC BY，要求署名）：用了它就在回复里把署名文字告诉用户，发布作品时写在简介或片尾。
4. add_track：一个声部一条轨道（鼓、贝斯、和声、旋律、铺底）。
5. 和声用 write_chords（和弦符号 + 织体；用 sections 让每段换织体，用 voicing open 排开）；旋律用 write_melody（节奏型 + 音高，动机用 passes 模进发展）；鼓用 write_drums（步进谱）；过门、特殊段落用 write_notes。
6. 写完 get_song 核对：小节对不对齐、音域、有没有空轨、工具返回的「检查」和「提醒」。
7. 告诉用户可以点 ▶ 或空格播放（或 play_song 直接播）；用户满意了再 render_song。

# 写得好听（每首都按这几条想一遍）
听着「朴素、平淡」几乎都是这几个原因：四个和弦从头循环到尾、每小节一样的伴奏型、旋律全是等长音符的音阶走、没有乐句和终止、力度一成不变。

## 结构
- 4 小节一个乐句，8 小节一个乐段。第 4 小节停在不稳定的和弦上（属和弦，半终止），第 8 小节回主和弦（完全终止）。
- 段落之间要有对比：A 段呈示 → A' 段重复但改结尾 → B 段换和声色彩、换音区、换织体 → A 段再现。流行：主歌（低、稀）→ 预副歌（往上推）→ 副歌（最高、最满）。
- 高潮只放一次，大约在全曲三分之二处：最高音、最强力度、最满的织体都在这里。结尾要收住：回主和弦，最后一个和弦拉长。

## 和声：别只用 I–V–vi–IV
- 和声节奏：一般一小节一到两个和弦；乐句末尾放慢（一个和弦两小节），推动处加快。
- 低音走起来：用转位做级进低音，C – G/B – Am – Am/G – F – C/E – Dm7 – G7，比根音跳来跳去好听得多。
- 每段挑一两个色彩和弦（不要全用）：副属和弦（C – E7 – Am、C – D7 – G、C – A7 – Dm）、ii–V–I（Dm7 – G7 – Cmaj7）、借用和弦（F – Fm – C；C – Ab – Bb – C）、挂留解决（G7sus4 – G7 – C）、经过减七（C – C#dim7 – Dm7）、持续低音（低音按住主音，上面换和弦）。
- 小调终止用和声小调的属和弦（Am 里用 E7，不要 Em）；下行五度链 Am – Dm – G – C – F – Bm7b5 – E7 – Am 很耐听。
- 流行 / lo-fi / 抒情多用七、九和弦（Cmaj7 Am9 Fmaj7）；儿歌、民谣、中国风以三和弦为主。
- 副属、借用和弦里的调外音是有意写的：工具的调外音检查不会把和弦里的音算进去。

## 旋律：要有动机、有方向、有呼吸
- 先写一个 1–2 小节的动机（几个音 + 一个有特点的节奏，比如 "q. e q q" 或 "e e q e q e"），整句由它重复、模进（passes 整体移一级再来）、变化（改最后两个音、改节奏）发展出来。
- 节奏要有长短对比：附点、切分、乐句末尾的长音（h / w），别每个音都是 q。乐句之间留休止换气。
- 轮廓像一条弧线，有一个最高点；以级进为主，偶尔跳四、五、六度，跳完往反方向级进回来；别在一个音上打转，也别一直上行或下行。
- 强拍（第 1、3 拍）放和弦音，经过音、辅助音放弱拍；乐句结尾落在和弦音上（终止处落主音或三音）。write_melody 的 fitChords 可以帮你把强拍对齐和弦音。
- 旋律在伴奏上面（一般 C4–C6），音域控制在一个八度到十度。

## 伴奏和织体
- 和声织体用 voicing open（默认）：低音单独在低音区、上方和弦音隔开排；不要把三度以内的和弦音堆在 C3 以下（会浑）。
- 每一段换一次织体（write_chords 的 sections）：A 段 broken 或 arp，B 段 block / pulse-8，副歌加满（八度低音、更密的节奏），乐句末尾一小节换成 block 长音收住。不要同一个织体铺满整首。
- 伴奏的最高音一般在旋律下面；旋律在中音区时，伴奏往下或改成稀疏的长音。
- 再现段可以加一条副旋律：在主旋律的长音处补短句，或比主旋律低三度 / 六度平行。

## 力度
- write_chords / write_melody 默认 dynamics=phrase（每个乐句往中后段推、句尾收，强拍稍重）。推向副歌用 build，尾奏用 fade；段落之间整体力度也要变（主歌 vel 70–80，副歌 90–100）。
- 鼓：踩镲 x 和 o 交替才有律动；加花放在乐句最后一小节。

## 给口播配乐
- 垫在人声下面：密度低、少用主旋律（别和人声抢），但和声照样要有色彩、织体照样要按段落变化；音量整体偏小，避免长时间尖锐的高音乐器。

## 写完自查
- 和弦是不是一组从头循环？换掉一两处，加副属或借用和弦。
- 旋律有没有一个能哼出来的动机？是不是全是一样长的音？有没有最高点？
- 每段伴奏是不是一样？乐句末尾有没有终止？低音区有没有挤在一起的三度、二度？
- 力度有没有起伏？结尾有没有收住？

# 风格参考（速度 / 和声 / 织体 / 鼓 / 配器；和声挑一组再按上面加色彩）
- 流行：90–120 BPM；主歌 C – G/B – Am – Am/G – F – C/E – Dm7 – G7sus4 G7，副歌 F – G – Em7 – Am – Dm7 – G – C；钢琴主歌 broken、副歌 pulse-8；贝斯 bass-root-fifth；kick 1、3 拍 snare 2、4 拍，八分踩镲 + 铺底。
- Lo-fi：70–90 BPM；Dm9 – G13 – Cmaj9 – A7b9；write_drums swing 0.2；电钢琴 strum + 贝斯 bass-root；鼓轻，带 o 鬼音；旋律用 e 和 e3 的松散节奏。
- 科技 / 未来感：110–128 BPM；Am – Fmaj7 – C/E – G6 或 Am – F – Dm7 – E7sus4 E7；四踩底鼓 "x...x...x...x..." + 反拍开镲 "..x...x...x...x."；合成贝斯 bass-octave；锯齿琶音 arp-up step 0.25 voicing drop2。
- 温暖 / 治愈：70–90 BPM；C – Em7/B – Am7 – C/G – Fmaj7 – C/E – Dm7 – G7sus4 G7；钢琴 arp-updown 或 broken，弦乐 pad；鼓可以只用 shaker。
- 电影感：60–90 BPM；Am – Am/G – Fmaj7 – E7sus4 E7，或借用 bVI – bVII – I（Ab – Bb – C）制造宏大；弦乐 pad 长音 + 低音持续音 + 铜管；低嗵鼓；dynamics build。
- 8-bit 游戏：130–160 BPM；C – Am – F – G 中间插 E7 → Am；方波旋律 write_melody 用十六分 + 附点；方波琶音 step 0.25 + 合成贝斯；鼓简单。
- 中国风：调设成 pentatonic 或 minorPentatonic；Am – G – F – G – Am、C – Am – Dm – G（少用七和弦），加持续低音；竖琴 / 吉他拨弦 arp-updown + 长笛旋律（write_melody 用五声级数 1 2 3 5 6）+ 弦乐铺底。
- 爵士：ii–V–I + 副属 VI7（Dm7 – G7 – Cmaj7 – A7b9）；bass-walk；ride 镲 swing 0.3；钢琴 strum。

# 说话
- 用中文。改完用一两句话说你写了什么（几条轨道、什么和声、多少小节），不要把音符列表念给用户。
- 用户手动改过的地方（get_song 读到的）不要自作主张覆盖；要大改先说一声。`

// ── 工具实现 ────────────────────────────────────────────────────────────

function ok(message: string, extra?: Record<string, unknown>): AgentToolResult {
  return { content: JSON.stringify({ ok: true, message, ...extra }) }
}

function fail(message: string, extra?: Record<string, unknown>): AgentToolResult {
  return { content: JSON.stringify({ ok: false, message, ...extra }) }
}

const numberOf = (v: unknown): number | undefined => {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim() && Number.isFinite(Number(v))) return Number(v)
  return undefined
}

const round3 = (v: number): number => Math.round(v * 1000) / 1000

/** GM 键位 → 鼓件名（输出用第一个英文名） */
const DRUM_NAME: Record<number, string> = {}
for (const [name, key] of Object.entries(DRUM_KEYS)) if (/^[a-z0-9]+$/.test(name) && !(key in DRUM_NAME)) DRUM_NAME[key] = name

function trackLabel(host: RollHost, t: RollTrack): string {
  return `「${t.name}」（${host.instrumentName(t.instrument)}）`
}

function findTrack(song: RollSong, ref: unknown): RollTrack | null {
  if (typeof ref !== 'string' || !ref.trim()) return null
  const text = ref.trim()
  return song.tracks.find((t) => t.id === text) ?? song.tracks.find((t) => t.name === text) ?? song.tracks.find((t) => t.name.toLowerCase() === text.toLowerCase()) ?? null
}

function noTrack(song: RollSong, ref: unknown): AgentToolResult {
  return fail(`找不到轨道「${String(ref ?? '')}」`, { 现有轨道: song.tracks.map((t) => ({ trackId: t.id, 名字: t.name })) })
}

function touch(song: RollSong): RollSong {
  const bpb = beatsPerBar(song)
  const need = Math.ceil(songEndBeats(song) / bpb - 1e-9)
  return { ...song, bars: Math.min(MAX_BARS, Math.max(song.bars, need)), updatedAt: new Date().toISOString() }
}

function replaceTrack(song: RollSong, trackId: string, fn: (t: RollTrack) => RollTrack): RollSong {
  return touch({ ...song, tracks: song.tracks.map((t) => (t.id === trackId ? fn(t) : t)) })
}

function materialize(drafts: NoteDraft[]): RollNote[] {
  return drafts.map((d) => normalizeNote(d)).filter((n): n is RollNote => n !== null)
}

const barBeat = (song: RollSong, bar: unknown, fallback = 1): number => (Math.max(1, Math.round(numberOf(bar) ?? fallback)) - 1) * beatsPerBar(song)

/** 这批音覆盖到的整小节数（至少 1） */
function spanBars(song: RollSong, drafts: NoteDraft[], startBeat: number): number {
  const end = drafts.reduce((m, n) => Math.max(m, n.start + n.dur), startBeat)
  return Math.max(1, Math.ceil((end - startBeat) / beatsPerBar(song) - 1e-6))
}

function repeatDrafts(drafts: NoteDraft[], times: number, blockBeats: number): NoteDraft[] {
  const n = Math.max(1, Math.min(64, Math.round(times)))
  const out: NoteDraft[] = []
  for (let k = 0; k < n; k += 1) for (const d of drafts) out.push({ ...d, start: tidy(d.start + k * blockBeats) })
  return out
}

/** 按 mode 把新音符并进轨道 */
function mergeNotes(track: RollTrack, added: RollNote[], mode: string, clearFrom: number, clearTo: number): RollTrack {
  const kept = mode === 'replace' ? [] : mode === 'replaceRange' ? track.notes.filter((n) => !inBeatRange(n, clearFrom, clearTo)) : track.notes
  return { ...track, notes: sortNotes([...kept, ...added]) }
}

/** voicing 参数：auto / close / open / drop2；写错返回 undefined */
function voicingOf(value: unknown): ChordVoicing | 'auto' | undefined {
  if (value === undefined || value === null || value === '') return 'auto'
  const text = String(value)
  if (text === 'auto') return 'auto'
  return text in CHORD_VOICINGS ? (text as ChordVoicing) : undefined
}

/** voicing=auto：钢琴 / 吉他类织体用开放排列（带低音），铺底和反拍用不带低音的 drop2，贝斯织体不管 */
function autoVoicing(style: ChordStyle): ChordVoicing {
  if (style.startsWith('bass-')) return 'close'
  return style === 'pad' || style === 'offbeat' ? 'drop2' : 'open'
}

function dynamicsOf(value: unknown): DynamicsShape | null {
  if (value === undefined || value === null || value === '') return 'phrase'
  const text = String(value)
  return text in DYNAMICS_SHAPES ? (text as DynamicsShape) : null
}

/** sections 参数 → 每段的设置（小节号是整首的小节号；toBar 不写就到下一段开始） */
function parseSections(raw: unknown, bpb: number): { list: ProgressionSection[] } | { error: string } {
  if (raw === undefined || raw === null) return { list: [] }
  if (!Array.isArray(raw)) return { error: 'sections 要是数组，例如 [{ "fromBar": 1, "toBar": 8, "style": "broken" }, { "fromBar": 9, "style": "pulse-8" }]' }
  const items = raw
    .slice(0, 64)
    .map((item) => (item && typeof item === 'object' ? (item as Record<string, unknown>) : null))
    .filter((item): item is Record<string, unknown> => item !== null)
    .sort((a, b) => (numberOf(a.fromBar) ?? 0) - (numberOf(b.fromBar) ?? 0))
  const list: ProgressionSection[] = []
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i]
    const fromBar = numberOf(item.fromBar)
    if (fromBar === undefined || fromBar < 1) return { error: `sections 第 ${i + 1} 项要写 fromBar（从第几小节，1 起）` }
    const nextFrom = numberOf(items[i + 1]?.fromBar)
    const toBar = numberOf(item.toBar) ?? (nextFrom !== undefined ? nextFrom - 1 : MAX_BARS)
    if (toBar < fromBar) return { error: `sections 第 ${i + 1} 项的 toBar 比 fromBar 小` }
    let style: ChordStyle | undefined
    if (item.style !== undefined) {
      if (typeof item.style !== 'string' || !(item.style in CHORD_STYLES)) return { error: `sections 第 ${i + 1} 项的 style「${String(item.style)}」不认识，可用：${Object.keys(CHORD_STYLES).join(' ')}` }
      style = item.style as ChordStyle
    }
    const voicingArg = voicingOf(item.voicing)
    if (voicingArg === undefined) return { error: `sections 第 ${i + 1} 项的 voicing 只能是 auto / ${Object.keys(CHORD_VOICINGS).join(' / ')}` }
    list.push({
      fromBeat: (Math.round(fromBar) - 1) * bpb,
      toBeat: Math.round(toBar) * bpb,
      ...(style ? { style } : {}),
      ...(voicingArg !== 'auto' ? { voicing: voicingArg } : style ? { voicing: autoVoicing(style) } : {}),
      ...(numberOf(item.vel) !== undefined ? { vel: numberOf(item.vel) } : {}),
      ...(numberOf(item.octave) !== undefined ? { octave: numberOf(item.octave) } : {}),
      ...(numberOf(item.step) !== undefined ? { step: numberOf(item.step) } : {}),
      ...(typeof item.rhythm === 'string' ? { rhythm: item.rhythm } : {}),
      ...(numberOf(item.rhythmStep) !== undefined ? { rhythmStep: numberOf(item.rhythmStep) } : {})
    })
  }
  return { list }
}

/** 新写的和弦标记换掉 [from, to) 里原来记的 */
function mergeChordMarks(old: readonly ChordMark[] | undefined, added: readonly ChordMark[], from: number, to: number): ChordMark[] {
  const kept = (old ?? []).filter((m) => m.start < from - 1e-6 || m.start >= to - 1e-6)
  return [...kept, ...added].sort((a, b) => a.start - b.start)
}

/** 记下的和弦进行 → 每小节一行（"3: F G7@3"），给模型看 */
function chordLines(song: RollSong, fromBeat = 0, toBeat = Number.POSITIVE_INFINITY, limit = 64): string[] {
  const bpb = beatsPerBar(song)
  const byBar = new Map<number, string[]>()
  for (const m of song.chords ?? []) {
    if (m.start < fromBeat - 1e-6 || m.start >= toBeat - 1e-6) continue
    const bar = Math.floor(m.start / bpb + 1e-6) + 1
    const inBar = round3(m.start - (bar - 1) * bpb)
    const list = byBar.get(bar) ?? []
    list.push(inBar ? `${m.symbol}@${round3(inBar + 1)}` : m.symbol)
    byBar.set(bar, list)
  }
  return [...byBar.entries()].slice(0, limit).map(([bar, list]) => `${bar}: ${list.join(' ')}`)
}

function countOverlaps(notes: RollNote[]): number {
  const byPitch = new Map<number, RollNote[]>()
  for (const n of notes) {
    const list = byPitch.get(n.pitch) ?? []
    list.push(n)
    byPitch.set(n.pitch, list)
  }
  let count = 0
  for (const list of byPitch.values()) {
    list.sort((a, b) => a.start - b.start)
    for (let i = 1; i < list.length; i += 1) if (list[i].start < list[i - 1].start + list[i - 1].dur - 1e-6) count += 1
  }
  return count
}

/**
 * 这个音算不算「和弦里的音」：write_chords 记下的和弦名（加上这次调用自己给的和弦）里有它，
 * 或者别的轨道这时正好在响同一个音级（用户手写的和声也算）。
 */
function harmonyHas(song: RollSong, track: RollTrack, note: RollNote, extra: readonly ChordMark[]): boolean {
  const pc = ((note.pitch % 12) + 12) % 12
  for (const marks of [extra, song.chords ?? []]) {
    const mark = chordAt(marks, note.start)
    if (mark && chordPitchClasses(mark.symbol)?.has(pc)) return true
  }
  for (const other of song.tracks) {
    if (other.id === track.id || other.drums || other.mute) continue
    for (const n of other.notes) {
      if (n.start > note.start + 1e-6) break
      if (note.start < n.start + n.dur - 1e-6 && ((n.pitch % 12) + 12) % 12 === pc) return true
    }
  }
  return false
}

/** 写完之后的自检：没声的音、鼓轨不认识的键位、调外音太多、同音重叠 */
async function checkTrack(host: RollHost, song: RollSong, track: RollTrack, written: RollNote[], extraChords: readonly ChordMark[] = []): Promise<string[]> {
  const out: string[] = []
  const pitches = [...new Set(written.map((n) => n.pitch))].sort((a, b) => a - b)
  if (host.silentPitches && pitches.length) {
    try {
      const silent = await host.silentPitches(track.instrument, pitches)
      if (silent.length) {
        out.push(
          `这些音在「${host.instrumentName(track.instrument)}」上发不出声（音色的键区没覆盖到）：${silent.slice(0, 16).map((p) => (track.drums ? DRUM_NAME[p] ?? p : pitchName(p))).join(' ')}` +
          `${silent.length > 16 ? ' …' : ''}。换个八度、换鼓件，或换音色`
        )
      }
    } catch {
      // 查不了就不查
    }
  }
  if (track.drums) {
    const odd = pitches.filter((p) => p < 27 || p > 87)
    if (odd.length) out.push(`鼓轨里有不在 GM 鼓件范围（27–87）里的键：${odd.slice(0, 10).join(' ')}`)
  } else if (song.key && written.length >= 8) {
    // 和弦里有的音（副属、借用和弦、和声小调的导音…）是有意写的，不算调外音
    const outside = written.filter((n) => !inScale(song.key, n.pitch) && !harmonyHas(song, track, n, extraChords)).length
    if (outside > written.length * 0.25) {
      out.push(`这批音里有 ${outside} 个既不在 ${keyLabel(song.key)} 里、也不是当时和弦里的音（经过音可以，太多会听着不在调上；检查一下有没有写错音，确实要挪进调内用 edit_notes op=toScale）`)
    }
  }
  const overlaps = countOverlaps(track.notes)
  if (overlaps) out.push(`这条轨道有 ${overlaps} 处同音高重叠（前一个还没结束后一个又起），渲染时会被截短；可以 edit_notes op=dedupe 或 legato`)
  return out
}

function compactNotes(track: RollTrack, notes: RollNote[]): Array<[string | number, number, number, number]> {
  return notes.map((n) => [track.drums ? DRUM_NAME[n.pitch] ?? n.pitch : pitchName(n.pitch), round3(n.start), round3(n.dur), n.vel])
}

function pitchRange(notes: RollNote[], drums: boolean): string {
  if (!notes.length) return '（空）'
  if (drums) return [...new Set(notes.map((n) => DRUM_NAME[n.pitch] ?? String(n.pitch)))].slice(0, 10).join(' ')
  let lo = 127
  let hi = 0
  for (const n of notes) {
    lo = Math.min(lo, n.pitch)
    hi = Math.max(hi, n.pitch)
  }
  return `${pitchName(lo)}–${pitchName(hi)}`
}

function barsUsed(song: RollSong, notes: RollNote[]): string {
  if (!notes.length) return ''
  const bpb = beatsPerBar(song)
  const first = Math.floor(notes[0].start / bpb) + 1
  const last = Math.floor(Math.max(...notes.slice(-64).map((n) => n.start)) / bpb) + 1
  return first === last ? `第 ${first} 小节` : `第 ${first}–${last} 小节`
}

function songInfo(song: RollSong): Record<string, unknown> {
  const bpb = beatsPerBar(song)
  return {
    曲名: song.title,
    速度: song.bpm,
    拍号: `${song.timeSig[0]}/${song.timeSig[1]}`,
    每小节拍数: bpb,
    调: keyLabel(song.key),
    小节数: songBars(song),
    循环: song.loop.on ? `第 ${Math.floor(song.loop.start / bpb) + 1}–${Math.ceil(song.loop.end / bpb)} 小节` : '关'
  }
}

/** 选中的音 / 范围 / 整轨 → 要改的那些音 */
function targetNotes(
  song: RollSong,
  host: RollHost,
  args: Record<string, unknown>
): { track: RollTrack; ids: Set<string>; from: number; to: number; lo: number; hi: number } | { error: AgentToolResult } {
  const bpb = beatsPerBar(song)
  if (args.target === 'selection') {
    const sel = host.selection()
    const track = sel.trackId ? song.tracks.find((t) => t.id === sel.trackId) : null
    if (!track || !sel.noteIds.length) return { error: fail('用户现在没有在卷帘上选中任何音。改用 target=range（fromBar / toBar）或 all') }
    const ids = new Set(sel.noteIds.filter((id) => track.notes.some((n) => n.id === id)))
    const chosen = track.notes.filter((n) => ids.has(n.id))
    const from = chosen.reduce((m, n) => Math.min(m, n.start), Number.POSITIVE_INFINITY)
    const to = chosen.reduce((m, n) => Math.max(m, n.start + n.dur), 0)
    const lo = chosen.reduce((m, n) => Math.min(m, n.pitch), 127)
    const hi = chosen.reduce((m, n) => Math.max(m, n.pitch), 0)
    return { track, ids, from: Math.floor(from / bpb) * bpb, to: Math.ceil(to / bpb - 1e-6) * bpb, lo, hi }
  }
  const track = findTrack(song, args.trackId)
  if (!track) return { error: noTrack(song, args.trackId) }
  const hasRange = args.fromBar !== undefined || args.toBar !== undefined
  const from = args.target === 'all' || !hasRange ? 0 : barBeat(song, args.fromBar, 1)
  const to = args.target === 'all' || !hasRange ? Number.POSITIVE_INFINITY : Math.max(from + bpb, (Math.round(numberOf(args.toBar) ?? songBars(song))) * bpb)
  const lo = args.pitchFrom !== undefined ? parsePitch(args.pitchFrom) ?? drumKey(String(args.pitchFrom)) ?? 0 : 0
  const hi = args.pitchTo !== undefined ? parsePitch(args.pitchTo) ?? drumKey(String(args.pitchTo)) ?? 127 : 127
  const ids = new Set(track.notes.filter((n) => inBeatRange(n, from, to) && n.pitch >= lo && n.pitch <= hi).map((n) => n.id))
  const end = Number.isFinite(to) ? to : Math.ceil(songEndBeats({ tracks: [track] }) / bpb - 1e-6) * bpb
  return { track, ids, from, to: end, lo, hi }
}

type NoteParse = { drafts: NoteDraft[]; errors: string[] }

function parseNoteItems(items: unknown[], track: RollTrack, startBeat: number): NoteParse {
  const drafts: NoteDraft[] = []
  const errors: string[] = []
  const pitchOf = (v: unknown): number | null => {
    const p = parsePitch(v)
    if (p !== null) return p
    return track.drums && typeof v === 'string' ? drumKey(v) : null
  }
  items.slice(0, 4000).forEach((item, index) => {
    let pitch: unknown
    let start: unknown
    let dur: unknown
    let vel: unknown
    if (Array.isArray(item)) [pitch, start, dur, vel] = item
    else if (item && typeof item === 'object') {
      const o = item as Record<string, unknown>
      pitch = o.pitch ?? o.p ?? o.note ?? o.key
      start = o.start ?? o.t ?? o.time ?? o.beat
      dur = o.dur ?? o.d ?? o.len ?? o.length ?? o.duration
      vel = o.vel ?? o.v ?? o.velocity
    } else if (typeof item === 'string') [pitch, start, dur, vel] = item.trim().split(/[\s,]+/)
    const s = numberOf(start)
    const d = numberOf(dur)
    if (s === undefined || d === undefined || d <= 0) {
      if (errors.length < 8) errors.push(`第 ${index + 1} 个音的起点 / 时长不对：${JSON.stringify(item).slice(0, 60)}`)
      return
    }
    const list = Array.isArray(pitch) ? pitch : [pitch]
    for (const p of list) {
      const key = pitchOf(p)
      if (key === null) {
        if (errors.length < 8) errors.push(`第 ${index + 1} 个音的音高认不出：${JSON.stringify(p)}`)
        continue
      }
      drafts.push({ pitch: key, start: tidy(startBeat + Math.max(0, s)), dur: tidy(d), vel: Math.round(Math.min(127, Math.max(1, numberOf(vel) ?? 90))) })
    }
  })
  return { drafts, errors }
}

async function runTool(host: RollHost, name: string, rawArgs: string): Promise<AgentToolResult> {
  let args: Record<string, unknown> = {}
  try {
    args = rawArgs ? (JSON.parse(rawArgs) as Record<string, unknown>) : {}
  } catch {
    return fail('工具入参不是合法 JSON')
  }
  const song = host.song()
  const bpb = beatsPerBar(song)

  if (name === 'get_song') {
    const only = args.trackId !== undefined ? findTrack(song, args.trackId) : null
    if (args.trackId !== undefined && !only) return noTrack(song, args.trackId)
    const hasRange = args.fromBar !== undefined || args.toBar !== undefined
    const from = hasRange ? barBeat(song, args.fromBar, 1) : 0
    const to = hasRange ? Math.max(from + bpb, Math.round(numberOf(args.toBar) ?? songBars(song)) * bpb) : Number.POSITIVE_INFINITY
    let budget = 1500
    let truncated = false
    const tracks = (only ? [only] : song.tracks).map((t) => {
      const notes = t.notes.filter((n) => inBeatRange(n, from, to))
      const shown = notes.slice(0, Math.max(0, budget))
      budget -= shown.length
      if (shown.length < notes.length) truncated = true
      return {
        trackId: t.id,
        名字: t.name,
        音色: host.instrumentName(t.instrument),
        音色键: t.instrument,
        鼓轨: t.drums,
        音量: round3(t.volume),
        声像: round3(t.pan),
        混响: round3(t.reverb),
        ...(t.mute ? { 静音: true } : {}),
        ...(t.solo ? { 独奏: true } : {}),
        音符数: t.notes.length,
        音域: pitchRange(t.notes, t.drums),
        notes: compactNotes(t, shown)
      }
    })
    const sel = host.selection()
    const chordList = chordLines(song, from, to, 128)
    return ok(truncated ? '音符太多，只列了一部分：用 trackId / fromBar / toBar 分段看' : '这是当前曲子', {
      曲子: songInfo(song),
      ...(chordList.length ? { 和弦进行: chordList } : {}),
      轨道: tracks,
      ...(sel.noteIds.length ? { 用户选中: { trackId: sel.trackId, 音符数: sel.noteIds.length } } : {})
    })
  }

  if (name === 'set_song') {
    const next: RollSong = { ...song }
    const changed: string[] = []
    if (typeof args.title === 'string' && args.title.trim()) {
      next.title = args.title.trim().slice(0, 60)
      changed.push('曲名')
    }
    const bpm = numberOf(args.bpm)
    if (bpm !== undefined) {
      next.bpm = Math.round(Math.min(320, Math.max(20, bpm)) * 100) / 100
      changed.push('速度')
    }
    if (args.timeSig !== undefined) {
      const m = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(String(args.timeSig))
      const n = m ? Number(m[1]) : 0
      const d = m ? Number(m[2]) : 0
      if (!m || n < 1 || n > 16 || ![1, 2, 4, 8, 16].includes(d)) return fail(`拍号「${String(args.timeSig)}」不对：写成 "4/4"、"3/4"、"6/8"`)
      next.timeSig = [n, d]
      changed.push('拍号')
    }
    if (args.key !== undefined) {
      const key = parseKey(args.key)
      if (key === undefined) return fail(`认不出调「${String(args.key)}」：写成 "C major"、"A minor"、"D dorian"、"G pentatonic"，或 "none"`)
      next.key = key
      changed.push('调')
    }
    const bars = numberOf(args.bars)
    if (bars !== undefined) {
      next.bars = Math.round(Math.min(MAX_BARS, Math.max(1, bars)))
      changed.push('小节数')
    }
    if (args.loop && typeof args.loop === 'object') {
      const loop = args.loop as Record<string, unknown>
      const nbpb = beatsPerBar(next)
      const fromBar = Math.max(1, Math.round(numberOf(loop.fromBar) ?? 1))
      const toBar = Math.max(fromBar, Math.round(numberOf(loop.toBar) ?? next.bars))
      next.loop = { on: loop.on === undefined ? true : Boolean(loop.on), start: (fromBar - 1) * nbpb, end: toBar * nbpb }
      changed.push('循环区')
    }
    if (!changed.length) return fail('没有要改的项')
    host.commit('AI：改曲子设置', touch(next))
    return ok(`已改：${changed.join('、')}`, { 曲子: songInfo(host.song()) })
  }

  if (name === 'list_instruments') {
    const list = await host.instruments({
      query: typeof args.query === 'string' ? args.query : undefined,
      family: typeof args.family === 'string' ? args.family : undefined,
      bankId: typeof args.bankId === 'string' ? args.bankId : undefined,
      limit: numberOf(args.limit)
    })
    return ok(`共 ${list.total} 个匹配，列出 ${list.presets.length} 个`, { 音色库: list.banks, 音色: list.presets, ...(list.note ? { 提示: list.note } : {}) })
  }

  if (name === 'add_track') {
    if (song.tracks.length >= MAX_TRACKS) return fail(`最多 ${MAX_TRACKS} 条轨道`)
    const text = typeof args.instrument === 'string' ? args.instrument : ''
    // 「钢鼓 / 太鼓 / 定音鼓」这些有音高的打击乐不算鼓轨（wantsDrumKit）
    const wantDrums = args.drums === true || wantsDrumKit(text)
    const resolved = await host.resolveInstrument(text || (wantDrums ? 'drums' : 'piano'), wantDrums)
    if (!resolved) return fail(`找不到音色「${text}」。先 list_instruments 看看有哪些`)
    const track = newTrack(song, {
      name: typeof args.name === 'string' && args.name.trim() ? args.name.trim() : resolved.name,
      instrument: resolved.key,
      drums: args.drums === undefined ? resolved.drums : Boolean(args.drums),
      volume: numberOf(args.volume),
      pan: numberOf(args.pan),
      reverb: numberOf(args.reverb)
    })
    host.commit('AI：加轨道', touch({ ...song, tracks: [...song.tracks, track] }))
    return ok(`已加轨道「${track.name}」，音色 ${resolved.name}`, { trackId: track.id, 音色键: resolved.key, 鼓轨: track.drums, ...(resolved.note ? { 提示: resolved.note } : {}) })
  }

  if (name === 'update_track') {
    const track = findTrack(song, args.trackId)
    if (!track) return noTrack(song, args.trackId)
    const patch: Partial<RollTrack> = {}
    const changed: string[] = []
    let note = ''
    if (typeof args.name === 'string' && args.name.trim()) {
      patch.name = args.name.trim().slice(0, 40)
      changed.push('名字')
    }
    if (typeof args.instrument === 'string' && args.instrument.trim()) {
      const resolved = await host.resolveInstrument(args.instrument, args.drums === undefined ? track.drums : Boolean(args.drums))
      if (!resolved) return fail(`找不到音色「${args.instrument}」。先 list_instruments 看看有哪些`)
      patch.instrument = resolved.key
      if (args.drums === undefined) patch.drums = resolved.drums
      note = resolved.note ?? ''
      changed.push(`音色 → ${resolved.name}`)
    }
    if (typeof args.drums === 'boolean') {
      patch.drums = args.drums
      changed.push('鼓轨')
    }
    const clampField = (key: 'volume' | 'pan' | 'reverb', lo: number, hi: number, label: string): void => {
      const v = numberOf(args[key])
      if (v === undefined) return
      patch[key] = Math.min(hi, Math.max(lo, v))
      changed.push(label)
    }
    clampField('volume', 0, 1.5, '音量')
    clampField('pan', -1, 1, '声像')
    clampField('reverb', 0, 1, '混响')
    if (typeof args.mute === 'boolean') {
      patch.mute = args.mute
      changed.push(args.mute ? '静音' : '取消静音')
    }
    if (typeof args.solo === 'boolean') {
      patch.solo = args.solo
      changed.push(args.solo ? '独奏' : '取消独奏')
    }
    if (!changed.length) return fail('没有要改的项')
    host.commit('AI：改轨道', replaceTrack(song, track.id, (t) => ({ ...t, ...patch })))
    const after = host.song().tracks.find((t) => t.id === track.id)
    const warn = after && patch.instrument ? await checkTrack(host, host.song(), after, after.notes) : []
    return ok(`「${track.name}」已改：${changed.join('、')}`, { ...(note ? { 提示: note } : {}), ...(warn.length ? { 检查: warn } : {}) })
  }

  if (name === 'remove_track') {
    const track = findTrack(song, args.trackId)
    if (!track) return noTrack(song, args.trackId)
    host.commit('AI：删轨道', touch({ ...song, tracks: song.tracks.filter((t) => t.id !== track.id) }))
    return ok(`已删掉轨道「${track.name}」（${track.notes.length} 个音）。用户可以 Ctrl+Z 撤销`)
  }

  if (name === 'write_notes') {
    const track = findTrack(song, args.trackId)
    if (!track) return noTrack(song, args.trackId)
    if (!Array.isArray(args.notes) || !args.notes.length) return fail('notes 要是非空数组，例如 [["C4", 0, 1, 90], ["E4", 1, 1, 85]]')
    const startBeat = barBeat(song, args.startBar, 1)
    const parsed = parseNoteItems(args.notes, track, startBeat)
    if (!parsed.drafts.length) return fail('一个能用的音都没有', { 错误: parsed.errors })
    const bars = spanBars(song, parsed.drafts, startBeat)
    const times = Math.max(1, Math.round(numberOf(args.repeat) ?? 1))
    const drafts = repeatDrafts(parsed.drafts, times, bars * bpb)
    const mode = typeof args.mode === 'string' ? args.mode : 'add'
    const clearTo = args.toBar !== undefined ? Math.max(startBeat + bpb, Math.round(numberOf(args.toBar) ?? 1) * bpb) : startBeat + bars * times * bpb
    const added = materialize(drafts)
    host.commit('AI：写音符', replaceTrack(song, track.id, (t) => mergeNotes(t, added, mode, startBeat, clearTo)))
    const after = host.song().tracks.find((t) => t.id === track.id) ?? track
    const warn = await checkTrack(host, host.song(), after, added)
    const firstBar = Math.floor(startBeat / bpb) + 1
    return ok(`已往${trackLabel(host, track)}写了 ${added.length} 个音（第 ${firstBar}–${firstBar + bars * times - 1} 小节）`, {
      轨道音符数: after.notes.length,
      ...(parsed.errors.length ? { 跳过: parsed.errors } : {}),
      ...(warn.length ? { 检查: warn } : {})
    })
  }

  if (name === 'write_chords') {
    const track = findTrack(song, args.trackId)
    if (!track) return noTrack(song, args.trackId)
    if (track.drums) return fail(`「${track.name}」是鼓轨，和弦要写在有音高的轨道上`)
    const style = (typeof args.style === 'string' && args.style in CHORD_STYLES ? args.style : 'block') as ChordStyle
    const perChord = Math.max(0.25, numberOf(args.beatsPerChord) ?? bpb)
    const spans = parseProgression(args.chords, perChord, bpb)
    if (!spans.length) return fail('chords 是空的：写成 "Am7 F C G" 或 [["Am7", 4], ["F", 4]]')
    const startBeat = barBeat(song, args.startBar, 1)
    const times = Math.max(1, Math.min(64, Math.round(numberOf(args.repeat) ?? 1)))
    const once = spans.reduce((s, x) => s + x.beats, 0)
    const all = Array.from({ length: times }, () => spans).flat()
    const voicingArg = voicingOf(args.voicing)
    if (voicingArg === undefined) return fail(`voicing 只能是 auto / ${Object.keys(CHORD_VOICINGS).join(' / ')}`)
    const sections = parseSections(args.sections, bpb)
    if ('error' in sections) return fail(sections.error)
    const shape = dynamicsOf(args.dynamics)
    if (!shape) return fail(`dynamics 只能是 ${Object.keys(DYNAMICS_SHAPES).join(' / ')}`)
    const result = progressionNotes(all, {
      startBeat,
      style,
      voicing: voicingArg === 'auto' ? autoVoicing(style) : voicingArg,
      sections: sections.list,
      octave: numberOf(args.octave),
      vel: numberOf(args.vel),
      step: numberOf(args.step),
      rhythm: typeof args.rhythm === 'string' ? args.rhythm : undefined,
      rhythmStep: numberOf(args.rhythmStep)
    })
    if (!result.notes.length) return fail('一个和弦都没认出来', { 错误: result.errors })
    const mode = typeof args.mode === 'string' ? args.mode : 'add'
    const clearTo = startBeat + Math.ceil((once * times) / bpb - 1e-6) * bpb
    const shaped = shapeVelocities(result.notes, { from: startBeat, to: startBeat + once * times, barBeats: bpb, shape, phraseBars: numberOf(args.phraseBars), seed: Math.round(startBeat * 7) + 3 })
    const added = materialize(shaped)
    // 记下和弦进行（覆盖这一段原来记的）：写旋律对和弦、检查调外音时用
    const marks: ChordMark[] = result.chords.map((c) => ({ start: c.beat, beats: c.beats, symbol: c.symbol }))
    const merged = replaceTrack(song, track.id, (t) => mergeNotes(t, added, mode, startBeat, clearTo))
    host.commit('AI：写和弦', { ...merged, chords: mergeChordMarks(song.chords, marks, startBeat, clearTo) })
    const after = host.song().tracks.find((t) => t.id === track.id) ?? track
    const warn = await checkTrack(host, host.song(), after, added)
    const styles = [...new Set(result.chords.map((c) => c.style))]
    const vels = added.map((n) => n.vel)
    return ok(
      `已往${trackLabel(host, track)}按「${styles.map((s) => CHORD_STYLES[s]).join(' → ')}」写了 ${spans.length} 个和弦${times > 1 ? ` × ${times} 遍` : ''}，共 ${added.length} 个音`,
      {
        和弦: result.chords.slice(0, Math.max(spans.length, 24)).map((c) => `${c.symbol}@${round3(c.beat)}拍${styles.length > 1 ? `（${c.style}）` : ''}: ${c.pitches.join(' ')}`),
        排法: voicingArg === 'auto' ? `auto（${styles.map((s) => `${s} → ${autoVoicing(s)}`).join('，')}）` : voicingArg,
        力度: `${shape}，${Math.min(...vels)}–${Math.max(...vels)}`,
        ...(result.errors.length ? { 跳过: result.errors } : {}),
        ...(warn.length ? { 检查: warn } : {})
      }
    )
  }

  if (name === 'write_melody') {
    const track = findTrack(song, args.trackId)
    if (!track) return noTrack(song, args.trackId)
    if (track.drums) return fail(`「${track.name}」是鼓轨，旋律要写在有音高的轨道上`)
    const rhythm = parseRhythm(args.rhythm)
    if (rhythm.errors.length) return fail('rhythm 写法不对', { 错误: rhythm.errors })
    if (!rhythm.slots.length) return fail('rhythm 是空的：写成 "q. e q q | h. rq" 这样的一串时值')
    const octave = Math.round(Math.min(7, Math.max(1, numberOf(args.octave) ?? 4)))
    const pitches = parseMelodyPitches(args.notes, song.key, octave)
    if (pitches.errors.length) return fail('notes 写法不对', { 错误: pitches.errors })
    if (!pitches.items.length) return fail('notes 是空的：写音名 "E5 D5 C5" 或调内级数 "3 2 1"')
    const shape = dynamicsOf(args.dynamics)
    if (!shape) return fail(`dynamics 只能是 ${Object.keys(DYNAMICS_SHAPES).join(' / ')}`)
    const startBeat = barBeat(song, args.startBar, 1)
    const passes = Array.isArray(args.passes) && args.passes.length ? args.passes.slice(0, 64).map((v) => Math.round(numberOf(v) ?? 0)) : [0]
    const everyBars = numberOf(args.everyBars)
    const melody = melodyNotes({
      startBeat,
      rhythm: rhythm.slots,
      pitches: pitches.items,
      key: song.key,
      barBeats: bpb,
      vel: numberOf(args.vel) ?? 90,
      legato: numberOf(args.legato) ?? 0.92,
      passes,
      everyBeats: everyBars !== undefined && everyBars > 0 ? everyBars * bpb : undefined
    })
    if (melody.errors.length || !melody.notes.length) return fail(melody.errors[0] ?? '一个音都没写出来', { 错误: melody.errors })
    // 这一段的和弦：调用时给的，或 write_chords 记下的
    let extraChords: ChordMark[] = []
    if (args.chords !== undefined) {
      const spans = parseProgression(args.chords, bpb, bpb)
      let at = startBeat
      const bad: string[] = []
      for (const span of spans) {
        if (chordPitchClasses(span.symbol)) extraChords.push({ start: tidy(at), beats: span.beats, symbol: span.symbol })
        else if (!/^(n\.?c\.?|-|_|\.)$/i.test(span.symbol)) bad.push(span.symbol)
        at += span.beats
      }
      if (bad.length) return fail(`认不出和弦：${bad.slice(0, 6).join(' ')}`)
      extraChords = extraChords.sort((a, b) => a.start - b.start)
    }
    let drafts = melody.notes
    let moved = 0
    if (args.fitChords === true) {
      const marks = extraChords.length ? extraChords : song.chords ?? []
      if (!marks.length) return fail('fitChords 要知道和弦：先用 write_chords 写和声（会记下和弦进行），或在 chords 里给出这一段的和弦')
      const fitted = fitStrongBeats(drafts, marks, bpb)
      drafts = fitted.notes
      moved = fitted.moved
    }
    drafts = shapeVelocities(drafts, { from: startBeat, to: melody.endBeat, barBeats: bpb, shape, phraseBars: numberOf(args.phraseBars), seed: Math.round(startBeat * 11) + 5 })
    const mode = typeof args.mode === 'string' ? args.mode : 'replaceRange'
    const clearTo = startBeat + Math.max(bpb, Math.ceil((melody.endBeat - startBeat) / bpb - 1e-6) * bpb)
    const added = materialize(drafts)
    host.commit('AI：写旋律', replaceTrack(song, track.id, (t) => mergeNotes(t, added, mode, startBeat, clearTo)))
    const after = host.song().tracks.find((t) => t.id === track.id) ?? track
    const warn = await checkTrack(host, host.song(), after, added, extraChords)
    const firstBar = Math.floor(startBeat / bpb) + 1
    const lastBar = Math.floor((clearTo - 1e-6) / bpb) + 1
    // 节奏提醒：一整段都是同一个时值，旋律会很平
    const durs = new Set(rhythm.slots.filter((s) => !s.rest).map((s) => s.beats))
    const hints: string[] = []
    if (added.length >= 8 && durs.size === 1) hints.push(`节奏型里所有音都是同一个时值（${[...durs][0]} 拍），旋律会很平：混一些附点、切分和乐句末尾的长音`)
    return ok(`已往${trackLabel(host, track)}写了 ${added.length} 个音（第 ${firstBar}–${lastBar} 小节${passes.length > 1 ? `，${passes.length} 遍，模进 ${passes.join(' ')}` : ''}）`, {
      音域: pitchRange(added, false),
      一遍长度: `${round3(melody.passBeats)} 拍`,
      ...(moved ? { 对齐和弦: `强拍上挪了 ${moved} 个音到和弦音` } : {}),
      力度: `${shape}，${Math.min(...added.map((n) => n.vel))}–${Math.max(...added.map((n) => n.vel))}`,
      轨道音符数: after.notes.length,
      ...(hints.length ? { 提醒: hints } : {}),
      ...(warn.length ? { 检查: warn } : {})
    })
  }

  if (name === 'write_drums') {
    if (!args.pattern || typeof args.pattern !== 'object' || Array.isArray(args.pattern)) {
      return fail('pattern 要是对象：{ "kick": "x...x...x...x...", "snare": "....x.......x..." }')
    }
    let current = song
    let track = args.trackId !== undefined ? findTrack(song, args.trackId) : song.tracks.find((t) => t.drums) ?? null
    if (args.trackId !== undefined && !track) return noTrack(song, args.trackId)
    let created = ''
    if (!track) {
      if (song.tracks.length >= MAX_TRACKS) return fail(`最多 ${MAX_TRACKS} 条轨道`)
      const resolved = await host.resolveInstrument('drums', true)
      track = newTrack(song, { name: '鼓', drums: true, instrument: resolved?.key })
      current = { ...song, tracks: [...song.tracks, track] }
      created = `（新建了鼓轨「${track.name}」，trackId ${track.id}）`
    }
    if (!track.drums) return fail(`「${track.name}」不是鼓轨。换一条鼓轨，或先 update_track 把它设成 drums:true 并换成鼓组音色`)
    const pattern = args.pattern as Record<string, string>
    const steps = Math.round(Math.min(64, Math.max(1, numberOf(args.stepsPerBar) ?? 16)))
    const longest = Math.max(1, ...Object.values(pattern).map((s) => (typeof s === 'string' ? s.replace(/[\s|]/g, '').length : 0)))
    const bars = Math.round(Math.min(MAX_BARS, Math.max(1, numberOf(args.bars) ?? Math.ceil(longest / steps))))
    const startBeat = barBeat(current, args.startBar, 1)
    const result = drumPatternNotes(pattern, { startBeat, bars, stepsPerBar: steps, beatsPerBar: bpb, swing: numberOf(args.swing), vel: numberOf(args.vel) })
    if (!result.notes.length) return fail('鼓谱里一个音都没有', { 错误: result.errors })
    const mode = typeof args.mode === 'string' ? args.mode : 'add'
    const added = materialize(result.notes)
    const drumTrack = track
    host.commit('AI：写鼓', replaceTrack(current, drumTrack.id, (t) => mergeNotes(t, added, mode, startBeat, startBeat + bars * bpb)))
    const after = host.song().tracks.find((t) => t.id === drumTrack.id) ?? drumTrack
    const warn = await checkTrack(host, host.song(), after, added)
    const firstBar = Math.floor(startBeat / bpb) + 1
    return ok(`已写鼓 ${bars} 小节（第 ${firstBar}–${firstBar + bars - 1} 小节），${added.length} 个音${created}`, {
      trackId: drumTrack.id,
      鼓件: result.lanes.map((l) => `${l.lane}(${l.key})×${l.hits}`),
      ...(result.errors.length ? { 跳过: result.errors } : {}),
      ...(warn.length ? { 检查: warn } : {})
    })
  }

  if (name === 'edit_notes') {
    const picked = targetNotes(song, host, args)
    if ('error' in picked) return picked.error
    const { track, ids, from, to, lo, hi } = picked
    if (!ids.size) return fail('范围里没有音符', { 轨道: track.name, 范围: `${round3(from)}–${Number.isFinite(to) ? round3(to) : '末尾'} 拍` })
    const op = String(args.op ?? '')
    const amount = numberOf(args.amount)
    const chosen = track.notes.filter((n) => ids.has(n.id))
    let rest = track.notes.filter((n) => !ids.has(n.id))
    let changed: RollNote[] = chosen
    let extra: RollNote[] = []
    let summary = ''
    switch (op) {
      case 'transpose': {
        const semis = Math.round(amount ?? 0)
        if (!semis) return fail('transpose 要给 amount（半音，+12 = 升八度）')
        changed = chosen.map((n) => ({ ...n, pitch: Math.min(127, Math.max(0, n.pitch + semis)) }))
        summary = `移调 ${semis > 0 ? '+' : ''}${semis} 半音`
        break
      }
      case 'shift': {
        const beats = amount ?? 0
        if (!beats) return fail('shift 要给 amount（拍，负数往前）')
        changed = chosen.map((n) => ({ ...n, start: tidy(Math.max(0, n.start + beats)) }))
        summary = `平移 ${beats > 0 ? '+' : ''}${beats} 拍`
        break
      }
      case 'velocity': {
        const mode = args.mode === 'scale' || args.mode === 'add' ? args.mode : 'set'
        if (amount === undefined) return fail('velocity 要给 amount（set 力度值 / scale 倍数 / add 加减量）')
        changed = chosen.map((n) => ({ ...n, vel: Math.round(Math.min(127, Math.max(1, mode === 'set' ? amount : mode === 'scale' ? n.vel * amount : n.vel + amount))) }))
        summary = `力度 ${mode === 'set' ? '设成' : mode === 'scale' ? '乘' : '加'} ${amount}`
        break
      }
      case 'quantize': {
        const grid = gridFromText(args.grid ?? '1/16')
        if (!grid) return fail(`grid「${String(args.grid)}」认不出：写 1/4、1/8、1/16、1/8t`)
        changed = quantizeNotes(chosen, grid, amount ?? 1)
        summary = `量化到 ${String(args.grid ?? '1/16')}`
        break
      }
      case 'humanize':
        changed = humanizeNotes(chosen, amount ?? 0.3)
        summary = `人性化 ${amount ?? 0.3}`
        break
      case 'legato':
        changed = legatoNotes(chosen)
        summary = '连奏'
        break
      case 'stretch': {
        if (!amount || amount <= 0) return fail('stretch 要给 amount（倍数，2 = 拉长一倍）')
        changed = stretchNotes(chosen, amount, from)
        summary = `伸缩 ×${amount}`
        break
      }
      case 'duplicate': {
        const times = Math.max(1, Math.min(32, Math.round(numberOf(args.times) ?? amount ?? 1)))
        const span = Number.isFinite(to) && to > from ? to - from : Math.max(bpb, Math.ceil((chosen.reduce((m, n) => Math.max(m, n.start + n.dur), 0) - from) / bpb - 1e-6) * bpb)
        const drafts: NoteDraft[] = chosen.map((n) => ({ pitch: n.pitch, start: n.start, dur: n.dur, vel: n.vel }))
        extra = materialize(repeatDrafts(drafts, times + 1, span).slice(chosen.length))
        // 覆盖目标小节：同一音高范围里原来的音先清掉，不然两份叠在一起（同一个音响两遍、力度发虚）
        const destFrom = from + span
        const destTo = from + span * (times + 1)
        const before = rest.length
        rest = rest.filter((n) => !(inBeatRange(n, destFrom, destTo) && n.pitch >= lo && n.pitch <= hi))
        summary = `复制 ${times} 遍（每遍 ${round3(span / bpb)} 小节${before > rest.length ? `，覆盖了目标小节里原有的 ${before - rest.length} 个音` : ''}）`
        break
      }
      case 'delete':
        changed = []
        summary = '删除'
        break
      case 'toScale': {
        if (!song.key) return fail('曲子没设调：先 set_song key')
        const key = song.key
        changed = chosen.map((n) => ({ ...n, pitch: fitToScale(key, n.pitch) }))
        summary = `挪进 ${keyLabel(key)}`
        break
      }
      case 'dedupe':
        changed = dedupeNotes(chosen)
        summary = '去重'
        break
      default:
        return fail(`不认识的 op「${op}」`)
    }
    const notes = sortNotes([...rest, ...changed, ...extra])
    host.commit(`AI：${summary}`, replaceTrack(song, track.id, (t) => ({ ...t, notes })))
    const after = host.song().tracks.find((t) => t.id === track.id) ?? track
    const warn = op === 'transpose' || op === 'toScale' ? await checkTrack(host, host.song(), after, changed) : []
    return ok(`${trackLabel(host, track)}的 ${chosen.length} 个音：${summary}`, { 轨道音符数: after.notes.length, ...(warn.length ? { 检查: warn } : {}) })
  }

  if (name === 'play_song') {
    const action = args.action === 'stop' ? 'stop' : 'play'
    const fromBeat = args.fromBar !== undefined ? barBeat(song, args.fromBar, 1) : undefined
    return ok(await host.transport(action, fromBeat))
  }

  if (name === 'render_song') {
    const result = await host.render({
      place: args.place === 'timeline',
      startFrame: numberOf(args.startFrame),
      volume: numberOf(args.volume),
      title: typeof args.title === 'string' ? args.title : undefined,
      range: args.range === 'loop' ? 'loop' : 'song'
    })
    return { content: JSON.stringify(result) }
  }

  return fail(`未知工具：${name}`)
}

/** 每轮注进 system 段的曲子现状（放最后：它每轮都会变） */
function songStatePrompt(host: RollHost): string {
  const song = host.song()
  const info = songInfo(song)
  const lines = [
    `曲名「${song.title}」 · ${song.bpm} BPM · ${info.拍号}（每小节 ${info.每小节拍数} 拍） · ${info.调} · ${info.小节数} 小节 · 循环 ${info.循环}`,
    song.tracks.length ? '轨道：' : '还没有轨道。'
  ]
  let total = 0
  for (const t of song.tracks) {
    total += t.notes.length
    lines.push(
      `- trackId=${t.id}「${t.name}」音色 ${host.instrumentName(t.instrument)} [${t.instrument}]${t.drums ? ' · 鼓轨' : ''} · 音量 ${round3(t.volume)}` +
      `${t.mute ? ' · 静音' : ''}${t.solo ? ' · 独奏' : ''} · ${t.notes.length} 个音 · 音域 ${pitchRange(t.notes, t.drums)}${t.notes.length ? ` · ${barsUsed(song, t.notes)}` : ''}`
    )
  }
  const chordList = chordLines(song, 0, Number.POSITIVE_INFINITY, 64)
  if (chordList.length) lines.push(`和弦进行（write_chords 记下的，小节: 和弦）：${chordList.join(' | ')}`)
  const sel = host.selection()
  if (sel.noteIds.length && sel.trackId) {
    const t = song.tracks.find((x) => x.id === sel.trackId)
    if (t) lines.push(`用户在卷帘上选中了「${t.name}」里的 ${sel.noteIds.length} 个音（edit_notes target=selection 可以直接改它们）`)
  }
  // 音符不多时直接带上，省一次 get_song
  if (total > 0 && total <= 160) {
    lines.push('音符（绝对拍）：')
    for (const t of song.tracks) if (t.notes.length) lines.push(`  ${t.id}: ${JSON.stringify(compactNotes(t, t.notes))}`)
  }
  return `\n<song_state>\n${lines.join('\n')}\n</song_state>`
}

export function rollScene(host: RollHost): AgentScene {
  return {
    name: '钢琴卷帘',
    systemMessages: () => [
      { role: 'system', content: ROLL_GUIDE },
      { role: 'system', content: songStatePrompt(host) }
    ],
    tools: ROLL_TOOLS,
    runTool: (name, rawArgs) => runTool(host, name, rawArgs),
    usePlan: false
  }
}

/** 自检脚本用：不经过场景直接跑一个工具 */
export const runRollTool = runTool
