import { create } from 'zustand'
import { persistRead, persistWrite, storeAction, storeFail, storeNoop, trackedSet } from '../lib/storeLog'
import type { CustomSfx } from '../lib/sfxCatalog'

/**
 * 自定义音效（AI 生成）列表的持久化。
 *
 * 类型 `CustomSfx` 定义在 lib/sfxCatalog.ts —— 落轨工具和面板都要用它，lib 层不该依赖 store 层。
 * 这里只负责「记住用户生成过哪些音效」。
 *
 * 为什么必须持久化：音效面板原来是纯 `useState`，关掉面板什么都不剩。
 * 而 AI 生成一条音效要跑一次本地模型（几十秒到几分钟），生成完不记下来等于白跑。
 */
type SfxState = {
  items: CustomSfx[]
  /**
   * 试听音量。
   *
   * 放进 store 而不是面板的局部 state，是为了让**拖到时间线上的那一条和刚才试听的一样响** ——
   * 时间线不可能知道面板里的滑块拖到哪了，而「听着合适就拖进去，结果进去之后音量不对」
   * 是最让人困惑的一种不一致。随机变体同理。
   */
  previewVolume: number
  /** 随机变体强度（只对合成音效有效） */
  variation: number
  /**
   * 每条音效最近一次试听用的 seed（只在内存里）。
   * 开了随机变体时每次试听都是新的一版；拖到时间线 / 双击放入时用这里记下的 seed，
   * 放上去的就是刚刚听到的那一条，而不是又抽了一版新的。
   */
  previewSeeds: Record<string, number>
  setPreviewSeed: (id: string, seed: number | undefined) => void
  setPreviewVolume: (value: number) => void
  setVariation: (value: number) => void
  /** 新增一条。返回落库后的那条（id 由这里生成） */
  add: (input: Omit<CustomSfx, 'id' | 'createdAt'>) => CustomSfx
  remove: (id: string) => void
  rename: (id: string, name: string) => void
  /** 清空整个自定义列表（只删记录，不删磁盘上的 wav） */
  clear: () => void
}

const STORAGE_KEY = 'kb.sfx.v1'
const PREFS_KEY = 'kb.sfx.prefs.v1'

/**
 * 上限。
 *
 * 不设上限的话，连着生成几百条会让 localStorage 里这一项涨到几百 KB，
 * 而音效面板每次挂载都要 JSON.parse 一遍。1000 条对手工创作来说远远够用，
 * 超了就丢掉最旧的（磁盘上的 wav 不动，用户想找还能自己去 kb-generated 里翻）。
 */
const MAX_ITEMS = 1000

function uid(): string {
  return `csfx-${crypto.randomUUID().slice(0, 8)}`
}

function loadPersist(): CustomSfx[] {
  const parsed = persistRead<CustomSfx[] | null>('sfx', STORAGE_KEY, null)
  if (!Array.isArray(parsed)) return []
  /**
   * 逐条补默认值。老记录可能缺后来才加的字段（negativePrompt / family / guidance），
   * 不补的话界面上会渲染出 undefined，而且 `name.toLowerCase()` 这种搜索代码会直接抛。
   */
  const items = parsed
    .filter((item) => item && typeof item.path === 'string' && item.path)
    .map((item) => ({
      id: typeof item.id === 'string' && item.id ? item.id : uid(),
      name: typeof item.name === 'string' && item.name ? item.name : '未命名音效',
      path: item.path,
      durationSec: Number(item.durationSec) || 0,
      prompt: typeof item.prompt === 'string' ? item.prompt : '',
      negativePrompt: typeof item.negativePrompt === 'string' ? item.negativePrompt : '',
      modelId: typeof item.modelId === 'string' ? item.modelId : '',
      family: typeof item.family === 'string' ? item.family : '',
      seed: Number(item.seed) || 0,
      steps: Number(item.steps) || 0,
      guidance: Number(item.guidance) || 0,
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString()
    }))
  storeAction('sfx', 'load', { 自定义音效数: items.length, 丢弃: parsed.length - items.length })
  return items
}

function persist(items: CustomSfx[]): void {
  persistWrite('sfx', STORAGE_KEY, JSON.stringify(items.slice(0, MAX_ITEMS)))
}

type SfxPrefs = { previewVolume: number; variation: number }

const PREFS_DEFAULT: SfxPrefs = { previewVolume: 0.7, variation: 0 }

function loadPrefs(): SfxPrefs {
  const parsed = persistRead<Partial<SfxPrefs> | null>('sfx', PREFS_KEY, null)
  if (!parsed) return PREFS_DEFAULT
  return {
    previewVolume: Math.min(1, Math.max(0.05, Number(parsed.previewVolume) || PREFS_DEFAULT.previewVolume)),
    variation: Math.min(0.7, Math.max(0, Number(parsed.variation) || 0))
  }
}

function persistPrefs(prefs: SfxPrefs): void {
  persistWrite('sfx', PREFS_KEY, JSON.stringify(prefs))
}

const savedPrefs = loadPrefs()

export const useSfx = create<SfxState>((rawSet, get) => {
  const set = trackedSet<SfxState>('sfx', rawSet, get)
  return {
    items: loadPersist(),
    previewVolume: savedPrefs.previewVolume,
    variation: savedPrefs.variation,
    previewSeeds: {},

    setPreviewSeed: (id, seed) => {
      const next = { ...get().previewSeeds }
      if (seed === undefined) delete next[id]
      else next[id] = seed
      // 纯内存状态、变化频繁：不走 trackedSet 的日志
      rawSet({ previewSeeds: next })
    },

    setPreviewVolume: (value) => {
      const previewVolume = Math.min(1, Math.max(0.05, value))
      set({ previewVolume })
      persistPrefs({ previewVolume, variation: get().variation })
    },

    setVariation: (value) => {
      const variation = Math.min(0.7, Math.max(0, value))
      // 随机强度一变，之前记下的 seed 对应的就不再是「刚才听到的」那一版了
      set({ variation, previewSeeds: {} })
      persistPrefs({ previewVolume: get().previewVolume, variation })
    },

    add: (input) => {
      const entry: CustomSfx = { ...input, id: uid(), createdAt: new Date().toISOString() }
      // 新的放最前面：刚生成完最想试听的就是这一条
      const items = [entry, ...get().items].slice(0, MAX_ITEMS)
      set({ items })
      storeAction('sfx', 'add', {
        name: entry.name,
        时长秒: Number(entry.durationSec.toFixed(2)),
        family: entry.family,
        modelId: entry.modelId,
        总数: items.length
      })
      persist(items)
      return entry
    },

    remove: (id) => {
      const hit = get().items.find((item) => item.id === id)
      if (!hit) {
        storeNoop('sfx', 'remove', '找不到这条自定义音效', { id })
        return
      }
      const items = get().items.filter((item) => item.id !== id)
      set({ items })
      storeAction('sfx', 'remove', { name: hit.name, 剩余: items.length })
      persist(items)
    },

    rename: (id, name) => {
      const next = name.trim()
      if (!next) {
        storeNoop('sfx', 'rename', '新名字是空的', { id })
        return
      }
      const items = get().items.map((item) => (item.id === id ? { ...item, name: next } : item))
      set({ items })
      storeAction('sfx', 'rename', { id, name: next })
      persist(items)
    },

    clear: () => {
      const count = get().items.length
      if (!count) {
        storeNoop('sfx', 'clear', '列表本来就是空的')
        return
      }
      set({ items: [] })
      storeAction('sfx', 'clear', { 清掉: count, 说明: '只删记录，磁盘上的 wav 还在 kb-generated 里' })
      persist([])
    }
  }
})

/**
 * 记一条「自定义音效落盘了但入库失败」。
 *
 * 单独抽出来是因为这条路径特别容易被忽略：模型跑完了、文件也写了，只是元信息探测失败，
 * 于是界面上什么都没多出来 —— 用户会以为白跑了几分钟。至少要在日志里留下文件路径。
 */
export function logSfxOrphan(path: string, reason: string): void {
  storeFail('sfx', 'orphan', new Error(reason), { path, 说明: '文件已落盘但没进自定义音效列表' })
}
