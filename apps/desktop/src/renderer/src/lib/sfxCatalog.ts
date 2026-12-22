import { SFX_PRESETS, SFX_PRESET_CATEGORIES } from './sfx/presets'
import type { SfxCategoryId, SfxPreset } from './sfx/types'
import { sfxQueries } from '../../../shared/sfxLexicon'

/**
 * 音效面板 / AI 工具看到的音效目录。
 *
 * 内置音效是**自研音效引擎**（lib/sfx）的预设：几层声音模型 + 后期，现场合成，没有音频文件。
 * 用户在生成器里调好存下的叫「我的音效」（同样是预设，存在 store/sfxPresetStore.ts）；
 * AI 模型生成的、SoundFont 音色渲出来的是真实 wav 文件，走 CustomSfx。
 */
export type SfxCategory = 'all' | SfxCategoryId | 'mine' | 'custom'

export type SfxItem = {
  id: string
  name: string
  category: SfxCategoryId
  preset: SfxPreset
  /** true = 内置；false = 我的音效（生成器里存下的） */
  builtin: boolean
  tags: readonly string[]
}

/**
 * 文件型音效（AI 模型生成 / SoundFont 音色渲染）。内容是一个**真实 wav 文件**，不是合成参数。
 *
 * 类型放在 lib 层：`SfxEntry` 联合和落轨工具（lib/sfxPlace.ts）都要用它，
 * lib 层不应该反过来依赖 store 层。store 只负责这份列表的持久化。
 */
export type CustomSfx = {
  id: string
  name: string
  /** wav 的绝对路径。存路径而不是 kb-media url —— url 是渲染层现算的，存下来换协议就失效 */
  path: string
  durationSec: number
  prompt: string
  negativePrompt: string
  modelId: string
  /** 来源家族（stable_audio / controlfoley / midashenglm_gen / soundfont） */
  family: string
  seed: number
  steps: number
  guidance: number
  createdAt: string
}

/**
 * 音效面板里的一条。判别联合：合成的（内置 / 我的）和文件型的各走各的分支，
 * 编译器替我们盯着「忘了判断是哪一种」。
 */
export type SfxEntry =
  | { kind: 'synth'; id: string; name: string; item: SfxItem }
  | { kind: 'file'; id: string; name: string; item: CustomSfx }

export function presetItem(preset: SfxPreset, builtin: boolean): SfxItem {
  return { id: preset.id, name: preset.name, category: preset.category, preset, builtin, tags: preset.tags ?? [] }
}

export function synthEntry(item: SfxItem): SfxEntry {
  return { kind: 'synth', id: item.id, name: item.name, item }
}

export function fileEntry(item: CustomSfx): SfxEntry {
  return { kind: 'file', id: item.id, name: item.name, item }
}

export const SFX_CATEGORIES: Array<{ id: SfxCategory; label: string }> = [
  { id: 'all', label: '全部' },
  ...SFX_PRESET_CATEGORIES,
  { id: 'mine', label: '我的音效' },
  { id: 'custom', label: 'AI 生成' }
]

/** 内置音效（377 条，id 稳定；旧引擎的 97 个 id 全部保留） */
export const SFX_ASSETS: SfxItem[] = SFX_PRESETS.map((preset) => presetItem(preset, true))

export function sfxById(id: string): SfxItem | undefined {
  return SFX_ASSETS.find((entry) => entry.id === id)
}

/** 同一个 query 连着比几百条音效：联想出来的英文词只算一次 */
let variantMemo: { query: string; words: string[] } | null = null

function associatedWords(q: string): string[] {
  if (variantMemo?.query === q) return variantMemo.words
  const words = [
    ...new Set(
      sfxQueries(q)
        .filter((variant) => variant !== q)
        .flatMap((variant) => variant.toLowerCase().split(/\s+/))
        .filter((word) => word.length >= 3)
    )
  ]
  variantMemo = { query: q, words }
  return words
}

/**
 * 搜索匹配：名字、id、别名、分类名。字面对不上时按联想再对一次（「快门声」→ shutter、「下雨」→ rain），
 * 联想词按整词对（car 不能算进 cartoon）。
 */
export function sfxMatches(item: SfxItem, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const category = SFX_PRESET_CATEGORIES.find((c) => c.id === item.category)?.label ?? ''
  const fields = [item.name, item.id, category, ...item.tags].map((text) => text.toLowerCase())
  if (fields.some((text) => text.includes(q))) return true
  const words = associatedWords(q)
  if (!words.length) return false
  const tokens = new Set(fields.flatMap((text) => text.split(/[^a-z0-9]+/)).filter(Boolean))
  return words.some((word) => tokens.has(word))
}
