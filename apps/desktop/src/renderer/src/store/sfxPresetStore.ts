import { create } from 'zustand'
import { persistRead, persistWrite, storeAction, storeNoop, trackedSet } from '../lib/storeLog'
import { SFX_PRESET_CATEGORIES } from '../lib/sfx/presets'
import type { SfxPreset } from '../lib/sfx/types'

/**
 * 「我的音效」：在音效生成器里调好、存下来的预设（合成参数，不是音频文件）。
 *
 * 存参数而不是 wav：几百字节一条，随时能再调；落轨时和内置音效走同一条渲染链。
 * id 一律 `usfx-` 前缀，和内置音效、AI 生成音效（csfx-）不撞。
 */
type SfxPresetState = {
  presets: SfxPreset[]
  /** 新增一条（自动给 id）。返回存下的那条 */
  add: (preset: Omit<SfxPreset, 'id'> & { id?: string }) => SfxPreset
  /** 按 id 覆盖更新 */
  update: (preset: SfxPreset) => void
  remove: (id: string) => void
}

const STORAGE_KEY = 'kb.sfx.presets.v1'
const MAX_PRESETS = 600
const CATEGORY_IDS = new Set(SFX_PRESET_CATEGORIES.map((c) => c.id))

function uid(): string {
  return `usfx-${crypto.randomUUID().slice(0, 8)}`
}

function sanitize(raw: unknown): SfxPreset | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Partial<SfxPreset>
  if (!Array.isArray(item.layers) || !item.layers.length) return null
  const layers = item.layers.filter((layer) => layer && typeof layer.model === 'string')
  if (!layers.length) return null
  return {
    id: typeof item.id === 'string' && item.id.startsWith('usfx-') ? item.id : uid(),
    name: typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 40) : '我的音效',
    category: item.category && CATEGORY_IDS.has(item.category) ? item.category : 'mood',
    layers,
    ...(item.post && typeof item.post === 'object' ? { post: item.post } : {}),
    ...(Array.isArray(item.tags) ? { tags: item.tags.filter((tag) => typeof tag === 'string').slice(0, 12) } : {}),
    ...(typeof item.seed === 'number' ? { seed: item.seed >>> 0 } : {})
  }
}

function load(): SfxPreset[] {
  const parsed = persistRead<unknown[] | null>('sfxPresets', STORAGE_KEY, null)
  if (!Array.isArray(parsed)) return []
  return parsed.map(sanitize).filter((item): item is SfxPreset => item !== null)
}

function save(presets: SfxPreset[]): void {
  persistWrite('sfxPresets', STORAGE_KEY, JSON.stringify(presets.slice(0, MAX_PRESETS)))
}

export const useSfxPresets = create<SfxPresetState>((rawSet, get) => {
  const set = trackedSet<SfxPresetState>('sfxPresets', rawSet, get)
  return {
    presets: load(),
    add: (input) => {
      const preset = sanitize({ ...input, id: uid() })
      if (!preset) throw new Error('音效预设无效（没有任何一层）')
      const presets = [preset, ...get().presets].slice(0, MAX_PRESETS)
      set({ presets })
      storeAction('sfxPresets', 'add', { id: preset.id, name: preset.name, 层数: preset.layers.length })
      save(presets)
      return preset
    },
    update: (preset) => {
      const clean = sanitize(preset)
      if (!clean || !get().presets.some((item) => item.id === preset.id)) {
        storeNoop('sfxPresets', 'update', '找不到要更新的音效', { id: preset.id })
        return
      }
      const presets = get().presets.map((item) => (item.id === preset.id ? { ...clean, id: preset.id } : item))
      set({ presets })
      storeAction('sfxPresets', 'update', { id: preset.id, name: clean.name })
      save(presets)
    },
    remove: (id) => {
      if (!get().presets.some((item) => item.id === id)) {
        storeNoop('sfxPresets', 'remove', '找不到这条音效', { id })
        return
      }
      const presets = get().presets.filter((item) => item.id !== id)
      set({ presets })
      storeAction('sfxPresets', 'remove', { id, 剩余: presets.length })
      save(presets)
    }
  }
})
