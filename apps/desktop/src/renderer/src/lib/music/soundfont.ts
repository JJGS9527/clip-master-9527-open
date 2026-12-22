/**
 * SoundFont 2（sf2）/ SoundFont 3（sf3，Ogg Vorbis 压缩采样）解析与解算。
 * 按公开的 SoundFont 2.04 技术规范自写，不含任何第三方代码。
 *
 * 三层结构（规范 §7）：
 *   采样（sample）→ 乐器（instrument：若干区域，每个区域 = 一段键位 / 力度范围 + 一个采样 + 生成器 + 调制器）
 *   → 预设（preset：bank:program，若干区域，每个区域指向一个乐器，生成器 / 调制器在乐器之上做加法微调）。
 * 这里只解析和解算（调制器在按键那一刻静态求值），不发声（发声见 sfSynth.ts）。
 */
import { GM_DRUMS, GM_FAMILIES, gmFamily } from './gm'

// ── 生成器编号（SF2.04 §8.1.2） ─────────────────────────────────────────
export const G = {
  startAddrsOffset: 0,
  endAddrsOffset: 1,
  startloopAddrsOffset: 2,
  endloopAddrsOffset: 3,
  startAddrsCoarseOffset: 4,
  modLfoToPitch: 5,
  vibLfoToPitch: 6,
  modEnvToPitch: 7,
  initialFilterFc: 8,
  initialFilterQ: 9,
  modLfoToFilterFc: 10,
  modEnvToFilterFc: 11,
  endAddrsCoarseOffset: 12,
  modLfoToVolume: 13,
  chorusEffectsSend: 15,
  reverbEffectsSend: 16,
  pan: 17,
  delayModLFO: 21,
  freqModLFO: 22,
  delayVibLFO: 23,
  freqVibLFO: 24,
  delayModEnv: 25,
  attackModEnv: 26,
  holdModEnv: 27,
  decayModEnv: 28,
  sustainModEnv: 29,
  releaseModEnv: 30,
  keynumToModEnvHold: 31,
  keynumToModEnvDecay: 32,
  delayVolEnv: 33,
  attackVolEnv: 34,
  holdVolEnv: 35,
  decayVolEnv: 36,
  sustainVolEnv: 37,
  releaseVolEnv: 38,
  keynumToVolEnvHold: 39,
  keynumToVolEnvDecay: 40,
  instrument: 41,
  keyRange: 43,
  velRange: 44,
  startloopAddrsCoarseOffset: 45,
  keynum: 46,
  velocity: 47,
  initialAttenuation: 48,
  endloopAddrsCoarseOffset: 50,
  coarseTune: 51,
  fineTune: 52,
  sampleID: 53,
  sampleModes: 54,
  scaleTuning: 56,
  exclusiveClass: 57,
  overridingRootKey: 58
} as const

const GEN_COUNT = 61

/** 生成器默认值（规范 §8.1.3） */
const DEFAULTS = new Int32Array(GEN_COUNT)
DEFAULTS[G.initialFilterFc] = 13500
DEFAULTS[G.delayModLFO] = -12000
DEFAULTS[G.delayVibLFO] = -12000
DEFAULTS[G.delayModEnv] = -12000
DEFAULTS[G.attackModEnv] = -12000
DEFAULTS[G.holdModEnv] = -12000
DEFAULTS[G.decayModEnv] = -12000
DEFAULTS[G.releaseModEnv] = -12000
DEFAULTS[G.delayVolEnv] = -12000
DEFAULTS[G.attackVolEnv] = -12000
DEFAULTS[G.holdVolEnv] = -12000
DEFAULTS[G.decayVolEnv] = -12000
DEFAULTS[G.releaseVolEnv] = -12000
DEFAULTS[G.keynum] = -1
DEFAULTS[G.velocity] = -1
DEFAULTS[G.scaleTuning] = 100
DEFAULTS[G.overridingRootKey] = -1

/** 只能出现在乐器层、不能被预设层加减的生成器 */
const INSTRUMENT_ONLY = new Set<number>([
  G.startAddrsOffset, G.endAddrsOffset, G.startloopAddrsOffset, G.endloopAddrsOffset, G.startAddrsCoarseOffset,
  G.endAddrsCoarseOffset, G.startloopAddrsCoarseOffset, G.endloopAddrsCoarseOffset, G.keynum, G.velocity,
  G.sampleModes, G.exclusiveClass, G.overridingRootKey, G.sampleID
])

/** 调制器能改的生成器（实时类参数；键区、采样号、循环方式这种改不了，规范 §8.2.2） */
const MODULATABLE = new Set<number>([
  G.modLfoToPitch, G.vibLfoToPitch, G.modEnvToPitch, G.initialFilterFc, G.initialFilterQ, G.modLfoToFilterFc, G.modEnvToFilterFc,
  G.modLfoToVolume, G.chorusEffectsSend, G.reverbEffectsSend, G.pan, G.delayModLFO, G.freqModLFO, G.delayVibLFO, G.freqVibLFO,
  G.delayModEnv, G.attackModEnv, G.holdModEnv, G.decayModEnv, G.sustainModEnv, G.releaseModEnv, G.delayVolEnv, G.attackVolEnv,
  G.holdVolEnv, G.decayVolEnv, G.sustainVolEnv, G.releaseVolEnv, G.coarseTune, G.fineTune
])

// ── 数据结构 ────────────────────────────────────────────────────────────

/**
 * 调制器（规范 §8.2）：amount × 源 × amount 源，加到目标生成器上。
 * src / amtSrc 是源枚举（低 7 位控制器号、第 7 位 = MIDI CC、第 8 位反向、第 9 位双极、高 6 位曲线类型）。
 */
export type SfModulator = { src: number; dest: number; amount: number; amtSrc: number; trans: number }

/**
 * 要一段程序合成的采样时说明「谁在要」：
 * - priority：插到合成队列最前（按键试听，人在等）；
 * - prewarm：预热的代号（选中音色时顺手准备）。只有预热在等的任务，换音色时可以按代号撤掉。
 */
export type LazyRenderOptions = { priority?: boolean; prewarm?: symbol }

/** 程序合成的采样：数据在第一次发声前才生成（内置音色库用，`key` 标识这段数据、用于缓存） */
export type SfLazySample = {
  key: string
  render: (options?: LazyRenderOptions) => Promise<Float32Array>
  /** 已经在排队 / 合成的：更新「谁在要」（正经要的不能再被撤；试听要的插队）。没在排的什么也不做 */
  claim?: (options?: LazyRenderOptions) => void
  /** 撤掉某次预热的份额；没有别人在等、还没开始合成的任务就从队列里拿掉（它的 promise 以失败结束，返回 true） */
  cancel?: (prewarm: symbol) => boolean
}

export type SfSample = {
  index: number
  name: string
  /** 采样率（Hz） */
  rate: number
  originalPitch: number
  /** 音分（文件里是整数，程序合成的采样可以带小数，用来补采样率取整的误差） */
  pitchCorrection: number
  /** 类型：1 单声道 2 右 4 左 8 链接；0x10 = Ogg Vorbis 压缩（sf3） */
  type: number
  link: number
  compressed: boolean
  /** 未压缩：在 smpl 里的采样帧范围 [start, end)；压缩：字节范围；程序合成：[0, 帧数) */
  start: number
  end: number
  /** 循环点（相对采样起点的帧数，已换算好） */
  loopStart: number
  loopEnd: number
  /**
   * 能不能发声。ROM 采样（类型带 0x8000，指向老声卡芯片里的采样，文件里没有数据）、
   * 范围越界或为空的采样都是 false，解算时跳过。
   */
  playable: boolean
  /** 程序合成的采样（有它就不读 pcm / bytes） */
  lazy?: SfLazySample
}

export type SfZone = {
  keyLo: number
  keyHi: number
  velLo: number
  velHi: number
  /** 该区域写明的生成器（编号 → 值）。范围类已拆到上面四个字段 */
  gens: Map<number, number>
  /** 该区域的调制器（不写 = 没有） */
  mods?: SfModulator[]
}

export type SfInstrument = {
  index: number
  name: string
  global: Map<number, number>
  globalMods?: SfModulator[]
  zones: Array<SfZone & { sample: number }>
}

export type SfPreset = {
  name: string
  bank: number
  program: number
  global: Map<number, number>
  globalMods?: SfModulator[]
  zones: Array<SfZone & { instrument: number }>
}

export type SoundFont = {
  name: string
  kind: 'sf2' | 'sf3'
  info: Record<string, string>
  presets: SfPreset[]
  instruments: SfInstrument[]
  samples: SfSample[]
  /** 未压缩采样数据（16 位） */
  pcm: Int16Array | null
  /** 原始字节（sf3 解压时按字节范围切 Ogg 流） */
  bytes: Uint8Array
}

/** 一次发声用到的全部参数（预设 + 乐器两层已按规范合并、调制器已求值、夹进合法范围） */
export type SfVoice = {
  sample: SfSample
  key: number
  velocity: number
  /** 采样读取起止（相对采样起点的帧数） */
  startOffset: number
  endOffset: number
  loopStart: number
  loopEnd: number
  /** 0 不循环 1 循环 3 按住时循环、松开后放完 */
  loopMode: number
  /** 相对采样原始音高要升降的音分 */
  pitchCents: number
  pan: number
  /** 总衰减（分贝，已含力度曲线） */
  attenuationDb: number
  filterHz: number
  filterQDb: number
  volEnv: { delay: number; attack: number; hold: number; decay: number; sustainDb: number; release: number }
  modEnv: { delay: number; attack: number; hold: number; decay: number; sustain: number; release: number }
  modEnvToPitch: number
  modEnvToFilter: number
  modLfo: { delay: number; hz: number; toPitch: number; toFilter: number; toVolumeDb: number }
  vibLfo: { delay: number; hz: number; toPitch: number }
  reverb: number
  chorus: number
  exclusiveClass: number
}

// ── RIFF 读取 ───────────────────────────────────────────────────────────

class Reader {
  constructor(
    readonly view: DataView,
    readonly bytes: Uint8Array
  ) { }

  fourcc(offset: number): string {
    return String.fromCharCode(this.bytes[offset], this.bytes[offset + 1], this.bytes[offset + 2], this.bytes[offset + 3])
  }

  u32(offset: number): number {
    return this.view.getUint32(offset, true)
  }

  u16(offset: number): number {
    return this.view.getUint16(offset, true)
  }

  i16(offset: number): number {
    return this.view.getInt16(offset, true)
  }

  i8(offset: number): number {
    return this.view.getInt8(offset)
  }

  u8(offset: number): number {
    return this.bytes[offset]
  }

  /**
   * 定长名字（遇到 0 截断）。规范说是 ASCII，但国内做的音色库常写 GBK 中文、新工具写 UTF-8：
   * 先按 UTF-8 严格解，不行再按 GBK，再不行按 Latin-1。
   */
  name(offset: number, length: number): string {
    let end = offset
    while (end < offset + length && end < this.bytes.length && this.bytes[end] !== 0) end += 1
    const raw = this.bytes.subarray(offset, end)
    for (const label of ['utf-8', 'gbk']) {
      try {
        return new TextDecoder(label, { fatal: true }).decode(raw).replace(/[\u0000-\u001f]/g, '').trim()
      } catch {
        // 换下一种编码
      }
    }
    let out = ''
    for (const c of raw) out += c >= 32 ? String.fromCharCode(c) : ''
    return out.trim()
  }
}

type Chunk = { id: string; offset: number; size: number }

function chunksIn(r: Reader, start: number, end: number): Chunk[] {
  const out: Chunk[] = []
  let p = start
  while (p + 8 <= end) {
    const id = r.fourcc(p)
    const size = r.u32(p + 4)
    const offset = p + 8
    if (offset + size > end + 1) break
    out.push({ id, offset, size: Math.min(size, end - offset) })
    p = offset + size + (size & 1)
  }
  return out
}

function listType(r: Reader, chunk: Chunk): string {
  return chunk.size >= 4 ? r.fourcc(chunk.offset) : ''
}

export class SoundFontError extends Error { }

/** 解析 sf2 / sf3 字节。格式不对会抛 SoundFontError（中文说明） */
export function parseSoundFont(buffer: ArrayBuffer, fallbackName = '音色库'): SoundFont {
  const bytes = new Uint8Array(buffer)
  if (bytes.length < 12) throw new SoundFontError('文件太小，不是 SoundFont')
  const r = new Reader(new DataView(buffer), bytes)
  if (r.fourcc(0) !== 'RIFF' || r.fourcc(8) !== 'sfbk') throw new SoundFontError('不是 SoundFont 文件（缺少 RIFF sfbk 头）。只认 sf2 / sf3，sfz、sfArk、DLS 需要先转换成 sf2')
  const top = chunksIn(r, 12, Math.min(bytes.length, 8 + r.u32(4)))
  const lists = new Map<string, Chunk>()
  for (const chunk of top) if (chunk.id === 'LIST') lists.set(listType(r, chunk), chunk)
  const infoList = lists.get('INFO')
  const sdta = lists.get('sdta')
  const pdta = lists.get('pdta')
  if (!sdta || !pdta) throw new SoundFontError('SoundFont 缺少 sdta / pdta 数据块，文件可能损坏')

  const info: Record<string, string> = {}
  let version = 2
  if (infoList) {
    for (const c of chunksIn(r, infoList.offset + 4, infoList.offset + infoList.size)) {
      if (c.id === 'ifil' && c.size >= 4) version = r.u16(c.offset)
      else info[c.id] = r.name(c.offset, c.size)
    }
  }

  let smpl: Chunk | null = null
  for (const c of chunksIn(r, sdta.offset + 4, sdta.offset + sdta.size)) if (c.id === 'smpl') smpl = c
  const pd = new Map<string, Chunk>()
  for (const c of chunksIn(r, pdta.offset + 4, pdta.offset + pdta.size)) pd.set(c.id, c)
  const need = ['phdr', 'pbag', 'pgen', 'inst', 'ibag', 'igen', 'shdr']
  for (const id of need) if (!pd.has(id)) throw new SoundFontError(`SoundFont 缺少 ${id} 块，文件可能损坏`)

  const records = (id: string, size: number): number[] => {
    const c = pd.get(id)
    if (!c) return []
    const count = Math.floor(c.size / size)
    return Array.from({ length: count }, (_, i) => c.offset + i * size)
  }

  // 采样头
  const shdr = records('shdr', 46)
  const samples: SfSample[] = []
  let anyCompressed = false
  shdr.slice(0, Math.max(0, shdr.length - 1)).forEach((o, index) => {
    const type = r.u16(o + 44)
    const compressed = (type & 0x10) !== 0
    if (compressed) anyCompressed = true
    const start = r.u32(o + 20)
    const end = r.u32(o + 24)
    const ls = r.u32(o + 28)
    const le = r.u32(o + 32)
    samples.push({
      index,
      name: r.name(o, 20),
      rate: r.u32(o + 36) || 44100,
      originalPitch: r.u8(o + 40),
      pitchCorrection: r.i8(o + 41),
      type,
      link: r.u16(o + 42),
      compressed,
      start,
      end,
      // 未压缩：规范里循环点是整个 smpl 的绝对位置，这里统一换成相对采样起点；
      // 压缩（sf3）：循环点本来就相对解码后的采样
      loopStart: compressed ? ls : ls - start,
      loopEnd: compressed ? le : le - start,
      playable: (type & 0x8000) === 0 && end > start
    })
  })

  // 生成器 / 调制器 / 区域表（bag：生成器下标 + 调制器下标，两个都要）
  const genTable = (id: string): Array<[number, number]> =>
    records(id, 4).map((o) => [r.u16(o), r.i16(o + 2)] as [number, number])
  const modTable = (id: string): SfModulator[] =>
    records(id, 10).map((o) => ({ src: r.u16(o), dest: r.u16(o + 2), amount: r.i16(o + 4), amtSrc: r.u16(o + 6), trans: r.u16(o + 8) }))
  const bagTable = (id: string): Array<[number, number]> => records(id, 4).map((o) => [r.u16(o), r.u16(o + 2)] as [number, number])
  const igen = genTable('igen')
  const imod = modTable('imod')
  const ibag = bagTable('ibag')
  const pgen = genTable('pgen')
  const pmod = modTable('pmod')
  const pbag = bagTable('pbag')

  const zoneOf = (gens: Array<[number, number]>, rawIndex: (op: number, o: number) => void): SfZone => {
    const zone: SfZone = { keyLo: 0, keyHi: 127, velLo: 0, velHi: 127, gens: new Map() }
    for (const [op, amount] of gens) {
      if (op === G.keyRange) {
        zone.keyLo = amount & 0xff
        zone.keyHi = (amount >> 8) & 0xff
      } else if (op === G.velRange) {
        zone.velLo = amount & 0xff
        zone.velHi = (amount >> 8) & 0xff
      } else if (op === G.instrument || op === G.sampleID) rawIndex(op, amount & 0xffff)
      else if (op < GEN_COUNT) zone.gens.set(op, amount)
    }
    return zone
  }
  /** 区域 b 的调制器（下标越界、倒序的都当没有） */
  const modsOf = (bags: Array<[number, number]>, table: SfModulator[], b: number): SfModulator[] => {
    const from = bags[b]?.[1] ?? 0
    const to = bags[b + 1]?.[1] ?? from
    return to > from ? table.slice(from, Math.min(to, table.length)) : []
  }

  const inst = records('inst', 22)
  const instruments: SfInstrument[] = []
  for (let i = 0; i + 1 < inst.length; i += 1) {
    const from = r.u16(inst[i] + 20)
    const to = r.u16(inst[i + 1] + 20)
    const item: SfInstrument = { index: i, name: r.name(inst[i], 20), global: new Map(), globalMods: [], zones: [] }
    for (let b = from; b < to && b + 1 < ibag.length; b += 1) {
      const gens = igen.slice(ibag[b][0], ibag[b + 1][0])
      const mods = modsOf(ibag, imod, b)
      let sample = -1
      const zone = zoneOf(gens, (op, v) => {
        if (op === G.sampleID) sample = v
      })
      if (sample < 0) {
        // 没有 sampleID 的区域：只有第一个区域算全局区域，其它的按规范忽略
        if (b === from) {
          item.global = zone.gens
          item.globalMods = mods
        }
        continue
      }
      if (sample < samples.length) item.zones.push({ ...zone, mods, sample })
    }
    instruments.push(item)
  }

  const phdr = records('phdr', 38)
  const presets: SfPreset[] = []
  for (let i = 0; i + 1 < phdr.length; i += 1) {
    const from = r.u16(phdr[i] + 24)
    const to = r.u16(phdr[i + 1] + 24)
    const item: SfPreset = { name: r.name(phdr[i], 20), program: r.u16(phdr[i] + 20), bank: r.u16(phdr[i] + 22), global: new Map(), globalMods: [], zones: [] }
    for (let b = from; b < to && b + 1 < pbag.length; b += 1) {
      const gens = pgen.slice(pbag[b][0], pbag[b + 1][0])
      const mods = modsOf(pbag, pmod, b)
      let instrument = -1
      const zone = zoneOf(gens, (op, v) => {
        if (op === G.instrument) instrument = v
      })
      if (instrument < 0) {
        if (b === from) {
          item.global = zone.gens
          item.globalMods = mods
        }
        continue
      }
      if (instrument < instruments.length) item.zones.push({ ...zone, mods, instrument })
    }
    presets.push(item)
  }
  presets.sort((a, b) => a.bank - b.bank || a.program - b.program)

  let pcm: Int16Array | null = null
  if (smpl && !anyCompressed) {
    const frames = Math.floor(smpl.size / 2)
    // 可能不是 2 字节对齐：拷一份再建视图
    pcm = smpl.offset % 2 === 0 ? new Int16Array(buffer, smpl.offset, frames) : new Int16Array(buffer.slice(smpl.offset, smpl.offset + frames * 2))
  }
  if (smpl && anyCompressed) {
    // sf3：start / end 是 smpl 块内的字节偏移，换成整个文件里的绝对偏移，解压时直接切
    for (const s of samples) {
      s.start += smpl.offset
      s.end += smpl.offset
      if (s.end > smpl.offset + smpl.size) s.playable = false
    }
  } else {
    const frames = pcm ? pcm.length : 0
    for (const s of samples) if (s.end > frames) s.playable = false
  }

  const font: SoundFont = {
    name: info.INAM || fallbackName,
    kind: anyCompressed || version >= 3 ? 'sf3' : 'sf2',
    info,
    presets,
    instruments,
    samples,
    pcm,
    bytes
  }
  return hideBulkData(font)
}

/**
 * 把 pcm / bytes（动辄几千万个元素）设成不可枚举。直接读 font.pcm / font.bytes 不受影响，
 * 只是 for…in、Object.keys、展开运算符都带不出它们。
 *
 * 为什么：React 19.2 开发版的性能轨道会对变了的组件 props 做深比较，用 for…in 把类型化数组逐个下标展开、
 * 再整份交给 performance.measure 序列化。音色库对象一旦出现在 props 里，32MB 的 sf2 就要展开近 5000 万项：
 * 切一次音色库主线程卡 25 秒以上，严重时渲染进程直接内存爆掉（实测）。组件里本来就不该传整个音色库，
 * 这里再兜一层底：以后谁不小心把它（或含它的对象）传进 props、打进日志，也不会把界面拖死。
 */
export function hideBulkData(font: SoundFont): SoundFont {
  for (const key of ['pcm', 'bytes'] as const) {
    Object.defineProperty(font, key, { value: font[key], enumerable: false, writable: true, configurable: true })
  }
  return font
}

// ── 单位换算 ────────────────────────────────────────────────────────────

/** 时间音分 → 秒（-12000 以下视为 0） */
export function tcToSec(tc: number): number {
  if (tc <= -12000) return 0
  return Math.pow(2, Math.max(-12000, Math.min(8000, tc)) / 1200)
}

/** 绝对音分 → Hz（8.176Hz = 0 音分） */
export function absCentsToHz(cents: number): number {
  return 8.176 * Math.pow(2, cents / 1200)
}

/** 力度 → 衰减（默认调制器 §8.4.1：负向凹曲线 960cB，等价于幅度 ∝ (v/127)²） */
export function velocityAttenuationDb(velocity: number): number {
  const v = Math.max(1, Math.min(127, velocity))
  return Math.min(96, 40 * Math.log10(127 / v))
}

function clampRange(value: number, lo: number, hi: number): number {
  return value < lo ? lo : value > hi ? hi : value
}

// ── 调制器 ──────────────────────────────────────────────────────────────

/**
 * 默认调制器（规范 §8.4）。只放在按键那一刻能取到值、且会产生作用的那一条：
 * 力度 → 初始衰减（负向凹曲线，960 cB）。
 *
 * 规范里还有一条「力度 → 滤波截止」（-2400 音分），但 2.01 和 2.04 两版的写法不一样
 * （2.01 带一个开关型的 amount 源，力度 63 / 64 之间会跳一档），主流播放器实际上都把它关掉了，
 * 各家免费音色库也是照「不开」调的（MuseScore General 甚至在每个乐器里写了两版的取消项）。
 * 这里同样不加 —— 音色库自己写的「力度 → 滤波」调制器照常生效。
 * 其余默认调制器（CC1 / CC7 / CC10 / CC11 / CC91 / CC93 / 弯音 / 触后）在卷帘里控制器都停在默认位，
 * 求出来是 0，不列。
 */
export const DEFAULT_MODULATORS: readonly SfModulator[] = [{ src: 0x0502, dest: G.initialAttenuation, amount: 960, amtSrc: 0, trans: 0 }]

/**
 * 按键那一刻的 MIDI 控制器值。卷帘没有控制器自动化：音量（CC7）/ 表情（CC11）按满、声像（CC10）居中，
 * 轨道的音量 / 声像 / 混响由轨道自己管，不经过调制器，免得算两遍。其余控制器是 0。
 */
const CC_AT_NOTE_ON: Record<number, number> = { 7: 127, 10: 64, 11: 127 }
/** 规范规定不能当调制源的 CC（§8.2.1） */
const INVALID_CC = new Set([0, 6, 32, 38, 98, 99, 100, 101, 120, 121, 122, 123, 124, 125, 126, 127])

/** 两个调制器「相同」：源、目标、amount 源、变换都一样（amount 可以不同，§9.5.1） */
function sameModulator(a: SfModulator, b: SfModulator): boolean {
  return a.src === b.src && a.dest === b.dest && a.amtSrc === b.amtSrc && a.trans === b.trans
}

/** 一层层覆盖：后面的层里有相同的就替换，没有就追加（默认 ← 全局区域 ← 区域自己） */
function overrideModulators(base: readonly SfModulator[], ...layers: Array<readonly SfModulator[] | undefined>): SfModulator[] {
  const out = base.slice()
  for (const layer of layers) {
    if (!layer) continue
    for (const m of layer) {
      const at = out.findIndex((x) => sameModulator(x, m))
      if (at >= 0) out[at] = m
      else out.push(m)
    }
  }
  return out
}

/** 曲线（§8.2.4）：0 线性 / 1 凹 / 2 凸 / 3 开关；x ∈ [0, 1]。不认识的类型返回 null（整条调制器作废） */
function curve(type: number, x: number): number | null {
  switch (type) {
    case 0:
      return x
    case 1:
      // 凹：-20/96 · log10((1 - x)²)，0 → 0、1 → 1，前面平后面陡（响度感知是对数的）
      return x >= 1 ? 1 : x <= 0 ? 0 : Math.min(1, (-40 / 96) * Math.log10(1 - x))
    case 2:
      // 凸：1 + 20/96 · log10(x²)
      return x <= 0 ? 0 : x >= 1 ? 1 : Math.max(0, 1 + (40 / 96) * Math.log10(x))
    case 3:
      return x >= 0.5 ? 1 : 0
    default:
      return null
  }
}

/** 一个源在按键那一刻的值（单极 0..1、双极 -1..1）；源不认识（链接、未定义）返回 null */
function sourceValue(op: number, key: number, velocity: number): number | null {
  const index = op & 0x7f
  let raw: number
  if (op & 0x80) {
    if (INVALID_CC.has(index)) return null
    raw = CC_AT_NOTE_ON[index] ?? 0
  } else {
    switch (index) {
      case 2:
        raw = velocity
        break
      case 3:
        raw = key
        break
      case 10: // 复音触后
      case 13: // 通道触后
        raw = 0
        break
      case 14: // 弯音轮居中
        raw = 64
        break
      case 16: // 弯音灵敏度：2 个半音
        raw = 2
        break
      default:
        // 0 = 无控制器（按主流播放器的做法：主源是它时整条调制器不起作用）、127 = 链接、其余未定义
        return null
    }
  }
  const negative = (op >> 8) & 1
  const bipolar = (op >> 9) & 1
  const type = op >> 10
  if (!bipolar) {
    const x = clampRange(raw / 127, 0, 1)
    return curve(type, negative ? 1 - x : x)
  }
  // 双极：64 正好是 0（弯音轮、声像居中不该有偏移）
  let t = clampRange((raw - 64) / 64, -1, 1)
  if (negative) t = -t
  if (type === 3) return t >= 0 ? 1 : -1
  const c = curve(type, Math.abs(t))
  return c === null ? null : Math.sign(t) * c
}

/** 一条调制器的输出（目标生成器的单位：音分 / 厘贝 / 0.1% …） */
function modulatorValue(m: SfModulator, key: number, velocity: number): number {
  // 目标是另一条调制器（链接）：不支持，当 0
  if (m.dest & 0x8000) return 0
  const a = sourceValue(m.src, key, velocity)
  if (a === null) return 0
  // amount 源不写（0）= 常数 1
  const b = m.amtSrc === 0 ? 1 : sourceValue(m.amtSrc, key, velocity)
  if (b === null) return 0
  const v = m.amount * a * b
  return m.trans === 2 ? Math.abs(v) : v
}

// ── 解算：一个音（键 + 力度）在某个预设上会发出哪些声 ────────────────────

export function findPreset(font: SoundFont, bank: number, program: number): SfPreset | undefined {
  return font.presets.find((p) => p.bank === bank && p.program === program) ?? font.presets.find((p) => p.program === program) ?? font.presets[0]
}

/**
 * 按规范合并两层：
 *   生成器：乐器层 = 乐器全局区域 ← 被区域自己的值覆盖；预设层 = 预设全局 ← 被区域覆盖；
 *           最终 = 乐器层 + 预设层（预设层是加法偏移；只能写在乐器层的那些生成器不加）。
 *   调制器：乐器层 = 默认调制器 ← 乐器全局 ← 区域（相同的替换）；预设层 = 预设全局 ← 区域；
 *           两层的输出加在一起，再加到目标生成器上。
 */
export function resolveVoices(font: SoundFont, preset: SfPreset, key: number, velocity: number): SfVoice[] {
  const out: SfVoice[] = []
  for (const pz of preset.zones) {
    if (key < pz.keyLo || key > pz.keyHi || velocity < pz.velLo || velocity > pz.velHi) continue
    const instrument = font.instruments[pz.instrument]
    if (!instrument) continue
    const presetMods = overrideModulators([], preset.globalMods, pz.mods)
    for (const iz of instrument.zones) {
      if (key < iz.keyLo || key > iz.keyHi || velocity < iz.velLo || velocity > iz.velHi) continue
      const sample = font.samples[iz.sample]
      if (!sample || !sample.playable) continue
      const g = Int32Array.from(DEFAULTS)
      for (const [op, v] of instrument.global) g[op] = v
      for (const [op, v] of iz.gens) g[op] = v
      const add = new Map(preset.global)
      for (const [op, v] of pz.gens) add.set(op, v)
      for (const [op, v] of add) if (!INSTRUMENT_ONLY.has(op)) g[op] += v
      // 调制器的源用「生效的」键和力度（keynum / velocity 生成器会强行改它们）
      const effKey = g[G.keynum] >= 0 ? g[G.keynum] : key
      const effVel = g[G.velocity] >= 0 ? g[G.velocity] : velocity
      let attenuationMod = 0
      for (const m of [...overrideModulators(DEFAULT_MODULATORS, instrument.globalMods, iz.mods), ...presetMods]) {
        const v = modulatorValue(m, effKey, effVel)
        if (!v) continue
        if (m.dest === G.initialAttenuation) attenuationMod += v
        else if (MODULATABLE.has(m.dest)) g[m.dest] += Math.round(v)
      }
      out.push(buildVoice(g, sample, key, velocity, attenuationMod))
    }
  }
  return out
}

function buildVoice(g: Int32Array, sample: SfSample, key: number, velocity: number, attenuationModCb: number): SfVoice {
  const effKey = g[G.keynum] >= 0 ? g[G.keynum] : key
  const effVel = g[G.velocity] >= 0 ? g[G.velocity] : velocity
  const root = g[G.overridingRootKey] >= 0 ? g[G.overridingRootKey] : sample.originalPitch
  const scale = clampRange(g[G.scaleTuning], 0, 1200)
  const pitchCents = (effKey - root) * scale + clampRange(g[G.coarseTune], -120, 120) * 100 + clampRange(g[G.fineTune], -99, 99) + sample.pitchCorrection
  const length = sample.compressed ? Number.POSITIVE_INFINITY : sample.end - sample.start
  const startOffset = Math.max(0, g[G.startAddrsOffset] + g[G.startAddrsCoarseOffset] * 32768)
  const endOffset = Math.min(length, length + g[G.endAddrsOffset] + g[G.endAddrsCoarseOffset] * 32768)
  const loopStart = sample.loopStart + g[G.startloopAddrsOffset] + g[G.startloopAddrsCoarseOffset] * 32768
  const loopEnd = sample.loopEnd + g[G.endloopAddrsOffset] + g[G.endloopAddrsCoarseOffset] * 32768
  const keyScaled = (tc: number, perKey: number): number => tc + (60 - effKey) * perKey
  const mode = g[G.sampleModes] & 3
  return {
    sample,
    key: effKey,
    velocity: effVel,
    startOffset,
    endOffset,
    loopStart,
    loopEnd,
    loopMode: mode === 2 ? 0 : mode,
    pitchCents,
    pan: clampRange(g[G.pan], -500, 500) / 500,
    // 生成器写的衰减按 E-mu 硬件惯例乘 0.4（绝大多数 SoundFont 是照这个听感调的）；调制器（力度曲线等）原样加
    attenuationDb: clampRange(clampRange(g[G.initialAttenuation], 0, 1440) * 0.4 + attenuationModCb, 0, 1440) / 10,
    filterHz: absCentsToHz(clampRange(g[G.initialFilterFc], 1500, 13500)),
    filterQDb: clampRange(g[G.initialFilterQ], 0, 960) / 10,
    volEnv: {
      delay: tcToSec(clampRange(g[G.delayVolEnv], -12000, 5000)),
      attack: tcToSec(clampRange(g[G.attackVolEnv], -12000, 8000)),
      hold: tcToSec(clampRange(keyScaled(g[G.holdVolEnv], g[G.keynumToVolEnvHold]), -12000, 5000)),
      decay: tcToSec(clampRange(keyScaled(g[G.decayVolEnv], g[G.keynumToVolEnvDecay]), -12000, 8000)),
      sustainDb: clampRange(g[G.sustainVolEnv], 0, 1440) / 10,
      release: tcToSec(clampRange(g[G.releaseVolEnv], -12000, 8000))
    },
    modEnv: {
      delay: tcToSec(clampRange(g[G.delayModEnv], -12000, 5000)),
      attack: tcToSec(clampRange(g[G.attackModEnv], -12000, 8000)),
      hold: tcToSec(clampRange(keyScaled(g[G.holdModEnv], g[G.keynumToModEnvHold]), -12000, 5000)),
      decay: tcToSec(clampRange(keyScaled(g[G.decayModEnv], g[G.keynumToModEnvDecay]), -12000, 8000)),
      sustain: 1 - clampRange(g[G.sustainModEnv], 0, 1000) / 1000,
      release: tcToSec(clampRange(g[G.releaseModEnv], -12000, 8000))
    },
    modEnvToPitch: clampRange(g[G.modEnvToPitch], -12000, 12000),
    modEnvToFilter: clampRange(g[G.modEnvToFilterFc], -12000, 12000),
    modLfo: {
      delay: tcToSec(clampRange(g[G.delayModLFO], -12000, 5000)),
      hz: absCentsToHz(clampRange(g[G.freqModLFO], -16000, 4500)),
      toPitch: clampRange(g[G.modLfoToPitch], -12000, 12000),
      toFilter: clampRange(g[G.modLfoToFilterFc], -12000, 12000),
      toVolumeDb: clampRange(g[G.modLfoToVolume], -960, 960) / 10
    },
    vibLfo: {
      delay: tcToSec(clampRange(g[G.delayVibLFO], -12000, 5000)),
      hz: absCentsToHz(clampRange(g[G.freqVibLFO], -16000, 4500)),
      toPitch: clampRange(g[G.vibLfoToPitch], -12000, 12000)
    },
    reverb: clampRange(g[G.reverbEffectsSend], 0, 1000) / 1000,
    chorus: clampRange(g[G.chorusEffectsSend], 0, 1000) / 1000,
    exclusiveClass: clampRange(g[G.exclusiveClass], 0, 127)
  }
}

// ── GM 名称（给没写名字的预设、以及 AI 选乐器用；数据在 gm.ts） ─────────────

export { GM_DRUMS, GM_FAMILIES, gmFamily }
