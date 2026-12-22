/**
 * 内置音色库：没下载、没导入任何 SoundFont 时也能写曲子 —— GM 1 全部 128 个旋律音色 + 标准 / 808 两套鼓组。
 *
 * 全部由自研合成器生成（发声方法 gmVoices.ts、音色参数 gmBank.ts），不含任何第三方采样或音色数据，
 * 版权归本软件，可随软件和用它做出的作品商用。
 * 按 SoundFont 的结构（采样 → 乐器区域 → 预设）装好，和导入的 sf2 / sf3 走同一条发声链（sfSynth），
 * 钢琴卷帘、AI 编曲、音色做音效都不用区分。
 *
 * 采样按需合成：搭音色库只建结构（毫秒级）；某个音色第一次发声前才合成它用到的那几个采样
 * （Worker 里算，一个几十到几百毫秒），合成过的常驻内存。用不到的音色一个字节都不占。
 */
import { cancelBuiltinPrewarm, claimBuiltinSample, renderBuiltinSample } from './synthClient'
import { BUILTIN_BANK_VERSION, DRUM_KITS, GM_DEFS, attenuationOf, drumPiece, layerRoots, specKey, synthLayout, type LayerDef, type SynthSpec } from './gmBank'
import { GM_PROGRAMS } from './gm'
import { G, hideBulkData, type SfInstrument, type SfModulator, type SfPreset, type SfSample, type SoundFont } from './soundfont'

export const BUILTIN_BANK_ID = 'builtin'
export const BUILTIN_BANK_NAME = '内置音色（自研合成）'
export { BUILTIN_BANK_VERSION }

const tc = (sec: number): number => Math.round(1200 * Math.log2(Math.max(0.001, sec)))
const NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const noteName = (n: number): string => `${NOTE[n % 12]}${Math.floor(n / 12) - 1}`
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/** 相邻根音之间的分界：每个根音管到它和下一个根音的中点；两头一直铺到 0 / 127 */
function keySplits(roots: number[]): Array<[number, number, number]> {
  return roots.map((root, i) => {
    const lo = i === 0 ? 0 : Math.floor((roots[i - 1] + root) / 2) + 1
    const hi = i === roots.length - 1 ? 127 : Math.floor((root + roots[i + 1]) / 2)
    return [root, lo, hi]
  })
}

let built: SoundFont | null = null

/** 内置音色库（只建结构，立即可用；采样第一次发声前才合成） */
export function builtinSoundFont(): Promise<SoundFont> {
  try {
    if (!built) built = build()
    return Promise.resolve(built)
  } catch (error) {
    // 不缓存失败：下次还能重试
    return Promise.reject(error instanceof Error ? error : new Error(String(error)))
  }
}

function build(): SoundFont {
  const samples: SfSample[] = []
  const bySpec = new Map<string, number>()
  const sampleFor = (spec: SynthSpec, name: string, root: number): number => {
    const key = specKey(spec)
    const hit = bySpec.get(key)
    if (hit !== undefined) return hit
    const lay = synthLayout(spec)
    const index = samples.length
    samples.push({
      index,
      name,
      rate: lay.rate,
      originalPitch: root,
      pitchCorrection: lay.pitchCorrection,
      type: 1,
      link: 0,
      compressed: false,
      start: 0,
      end: lay.frames,
      loopStart: lay.loopStart,
      loopEnd: lay.loopEnd,
      playable: true,
      lazy: {
        key: `builtin-v${BUILTIN_BANK_VERSION}:${key}`,
        render: (options) => renderBuiltinSample(spec, options),
        claim: (options) => claimBuiltinSample(spec, options),
        cancel: (prewarm) => cancelBuiltinPrewarm(spec, prewarm)
      }
    })
    bySpec.set(key, index)
    return index
  }

  const instruments: SfInstrument[] = []
  const presets: SfPreset[] = []
  const addInstrument = (name: string, program: number, bank: number, zones: SfInstrument['zones'], globalMods: SfModulator[] = []): void => {
    const index = instruments.length
    instruments.push({ index, name, global: new Map(), globalMods, zones })
    presets.push({ name, bank, program, global: new Map(), globalMods: [], zones: [{ keyLo: 0, keyHi: 127, velLo: 0, velHi: 127, gens: new Map(), instrument: index }] })
  }

  for (const def of GM_DEFS) {
    const [en, zh] = GM_PROGRAMS[def.program]
    const zones: SfInstrument['zones'] = []
    const addLayer = (layer: LayerDef, part: 0 | 1): void => {
      const looped = synthLayout({ kind: 'gm', program: def.program, part, root: layer.lo, layer: 0 }).looped
      const unison = layer.unison?.length ? layer.unison : ([[0, 0]] as const)
      for (const [root, lo, hi] of keySplits(layerRoots(layer))) {
        for (let l = 0; l < layer.layers; l += 1) {
          const spec: SynthSpec = { kind: 'gm', program: def.program, part, root, layer: l }
          const label = `${zh} ${noteName(root)}${layer.layers > 1 ? (l ? ' 硬' : ' 软') : ''}${part ? ' 叠层' : ''}`
          const sample = sampleFor(spec, label, root)
          const [velLo, velHi] = layer.layers > 1 ? (l ? [80, 127] : [0, 79]) : [0, 127]
          for (const [cents, pan] of unison) {
            const gens = new Map<number, number>([[G.sampleModes, looped ? 1 : 0], ...layer.gens.map(([k, v]) => [k, v] as [number, number])])
            if (cents) {
              const coarse = Math.trunc(cents / 100)
              if (coarse) gens.set(G.coarseTune, (gens.get(G.coarseTune) ?? 0) + coarse)
              gens.set(G.fineTune, (gens.get(G.fineTune) ?? 0) + Math.round(cents - coarse * 100))
            }
            if (pan) gens.set(G.pan, clamp((gens.get(G.pan) ?? 0) + Math.round(pan * 500), -500, 500))
            // 音量：层的微调 + 叠层补偿（几份失谐的副本叠在一起按功率变响，每份压回去一点，总响度不变）
            const trim = Math.max(0, -layer.gain) + (unison.length > 1 ? 10 * Math.log10(unison.length) : 0)
            if (trim > 0) gens.set(G.initialAttenuation, (gens.get(G.initialAttenuation) ?? 0) + attenuationOf(trim))
            zones.push({ keyLo: lo, keyHi: hi, velLo, velHi, gens, sample })
          }
        }
      }
    }
    addLayer(def.main, 0)
    if (def.extra) addLayer(def.extra, 1)
    const mods: SfModulator[] = []
    // 力度 → 亮度：负向线性（力度满格不变，越轻越暗）
    if (def.velBright) mods.push({ src: 0x0102, dest: G.initialFilterFc, amount: -def.velBright, amtSrc: 0, trans: 0 })
    // 和默认的力度 → 音量调制器「相同」、amount 为 0：按规范就是把它取消
    if (def.noVelocity) mods.push({ src: 0x0502, dest: G.initialAttenuation, amount: 0, amtSrc: 0, trans: 0 })
    addInstrument(`${zh} · ${en}`, def.program, 0, zones, mods)
  }

  for (const kit of DRUM_KITS) {
    const zones: SfInstrument['zones'] = []
    for (let key = 27; key <= 87; key += 1) {
      const hit = drumPiece(kit.program, key)
      if (!hit) continue
      const sample = sampleFor({ kind: 'drum', kit: hit.kit, key }, hit.piece.name, key)
      const gens = new Map<number, number>([
        [G.overridingRootKey, key],
        // 鼓件照 GM 惯例基本不理松键：释放拉到发声链的上限 20 秒，一击放完自己的采样（吊镲、808 长底鼓不被
        // write_drums 那 0.9 格的时值掐短）。踩镲开 / 闭靠互斥组掐断
        [G.releaseVolEnv, tc(20)],
        [G.initialAttenuation, attenuationOf(-hit.piece.gainDb)]
      ])
      if (hit.piece.exclusive) gens.set(G.exclusiveClass, hit.piece.exclusive)
      if (hit.piece.pan) gens.set(G.pan, Math.round(hit.piece.pan * 500))
      zones.push({ keyLo: key, keyHi: key, velLo: 0, velHi: 127, gens, sample })
    }
    addInstrument(kit.name, kit.program, 128, zones)
  }
  presets.sort((a, b) => a.bank - b.bank || a.program - b.program)

  return hideBulkData({
    name: BUILTIN_BANK_NAME,
    kind: 'sf2',
    info: { INAM: BUILTIN_BANK_NAME, ICOP: '本软件自研合成，不含第三方采样，可商用', ICMT: `GM 128 音色 + 2 套鼓组，按需合成（版本 ${BUILTIN_BANK_VERSION}）` },
    presets,
    instruments,
    samples,
    pcm: null,
    bytes: new Uint8Array(0)
  })
}
