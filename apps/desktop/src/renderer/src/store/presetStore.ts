import { create } from 'zustand'
import type { CoverSpec } from '../lib/coverDraw'
import { persistRead, persistWrite, storeAction } from '../lib/storeLog'

/** 封面预设：一份封面"配方" + 名字 */
export type CoverPreset = {
  id: string
  name: string
  createdAt: string
  spec: CoverSpec
}

/** 视频模板：当前时间线的片段布局（素材按路径记录，套用时自动匹配/导入） */
export type TemplateClip = {
  assetPath: string
  assetKind: string
  trackKind: 'video' | 'audio'
  startFrame: number
  durationFrames: number
  inFrame: number
  outFrame: number
}

export type VideoTemplate = {
  id: string
  name: string
  createdAt: string
  fps: number
  width: number
  height: number
  clips: TemplateClip[]
}

type PresetState = {
  /** 其它面板请求套用一份封面（CoverPanel 会消费它） */
  applyRequest: CoverSpec | null
  covers: CoverPreset[]
  templates: VideoTemplate[]
  saveCover: (name: string, spec: CoverSpec) => CoverPreset
  removeCover: (id: string) => void
  renameCover: (id: string, name: string) => void
  saveTemplate: (name: string, template: Omit<VideoTemplate, 'id' | 'createdAt' | 'name'>) => VideoTemplate
  removeTemplate: (id: string) => void
  renameTemplate: (id: string, name: string) => void
  requestApply: (spec: CoverSpec) => void
  consumeApply: () => void
  clearAll: () => void
}

const STORAGE_KEY = 'kb.presets.v1'

type PersistShape = { covers: CoverPreset[]; templates: VideoTemplate[] }

function load(): PersistShape {
  const parsed = persistRead<Partial<PersistShape>>('presets', STORAGE_KEY, {})
  const result = {
    covers: Array.isArray(parsed.covers) ? parsed.covers : [],
    templates: Array.isArray(parsed.templates) ? parsed.templates : []
  }
  storeAction('presets', 'load', { 封面预设: result.covers.length, 视频模板: result.templates.length })
  return result
}

function persist(state: PersistShape): void {
  // 原来这里是空 catch：配额满了预设静默丢失，用户重启后发现存的封面/模板都没了
  persistWrite(
    'presets',
    STORAGE_KEY,
    JSON.stringify({ covers: state.covers, templates: state.templates })
  )
}

let seq = 0

export const usePresets = create<PresetState>((set) => ({
  ...load(),
  applyRequest: null,
  saveCover: (name, spec) => {
    seq += 1
    const preset: CoverPreset = {
      id: `cover-${Date.now()}-${seq}`,
      name: name.trim() || `封面预设 ${seq}`,
      createdAt: new Date().toISOString(),
      spec
    }
    storeAction('presets', 'saveCover', { id: preset.id, name: preset.name })
    set((state) => {
      const next = { ...state, covers: [preset, ...state.covers] }
      persist(next)
      return { covers: next.covers }
    })
    return preset
  },
  removeCover: (id) =>
    set((state) => {
      const next = { ...state, covers: state.covers.filter((item) => item.id !== id) }
      persist(next)
      return { covers: next.covers }
    }),
  renameCover: (id, name) =>
    set((state) => {
      const next = {
        ...state,
        covers: state.covers.map((item) => (item.id === id ? { ...item, name } : item))
      }
      persist(next)
      return { covers: next.covers }
    }),
  saveTemplate: (name, template) => {
    seq += 1
    const saved: VideoTemplate = {
      ...template,
      id: `tpl-${Date.now()}-${seq}`,
      name: name.trim() || `视频模板 ${seq}`,
      createdAt: new Date().toISOString()
    }
    // 模板里存的是素材路径，套用时要重新匹配；片段数是「套用后对不上」的排查起点
    storeAction('presets', 'saveTemplate', {
      id: saved.id,
      name: saved.name,
      片段数: saved.clips.length,
      fps: saved.fps,
      尺寸: `${saved.width}x${saved.height}`
    })
    set((state) => {
      const next = { ...state, templates: [saved, ...state.templates] }
      persist(next)
      return { templates: next.templates }
    })
    return saved
  },
  removeTemplate: (id) =>
    set((state) => {
      const next = { ...state, templates: state.templates.filter((item) => item.id !== id) }
      persist(next)
      return { templates: next.templates }
    }),
  renameTemplate: (id, name) =>
    set((state) => {
      const next = {
        ...state,
        templates: state.templates.map((item) => (item.id === id ? { ...item, name } : item))
      }
      persist(next)
      return { templates: next.templates }
    }),
  requestApply: (spec) => set({ applyRequest: spec }),
  consumeApply: () => set({ applyRequest: null }),
  clearAll: () => {
    storeAction('presets', 'clearAll', { 提示: '所有封面预设与视频模板都会被清空' })
    persist({ covers: [], templates: [] })
    set({ covers: [], templates: [] })
  }
}))
