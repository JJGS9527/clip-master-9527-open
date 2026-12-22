import { RYAN_CODE } from '../../../shared/qwenCustomVoice'
import { create } from 'zustand'
import { builtinVoiceEntry, newSavedCode, type VoiceEntry } from '../../../shared/voiceBank'
import { persistRead, persistWrite, storeAction, storeFail } from '../lib/storeLog'

/**
 * 音色库（TTS 窗口「音色」页）：自己存的音色、收藏、默认音色、最近用过的。
 *
 * 预置音色（各引擎的音色 ID 表）和云端「我的音色」不存在这里 —— 前者是 shared/tts.ts 里的静态表，
 * 后者在 voiceLibraryStore；这里只存用户自己加的那些（参考音频音色、描述音色）和对整张表的标记。
 * 合起来的完整列表见 lib/voiceBank.ts 的 allVoiceEntries。
 */

const STORAGE_KEY = 'kb.voiceBank.v1'

type Persisted = {
  saved: VoiceEntry[]
  favorites: string[]
  defaultCode: string
  afengDefaultCode: string
  recent: Array<{ code: string; at: string }>
}

export type SaveReferenceInput = {
  name: string
  /** 参考音频（素材库里的文件），会另存一份 wav */
  sourcePath: string
  refText?: string
  /** local（本地克隆模型）或 mimo（MiMo 音色复刻） */
  engine?: 'local' | 'mimo'
  /** 本地写模型家族（voxcpm2 / qwen3-tts-1.7b…），MiMo 固定 mimo-v2.5-tts-voiceclone */
  model?: string
  tags?: string[]
}

export type SaveDesignInput = {
  name: string
  instruct: string
  engine: string
  model: string
  tags?: string[]
}

type VoiceBankState = Persisted & {
  builtin: VoiceEntry[]
  builtinLoaded: boolean
  loadBuiltin: () => Promise<void>
  saveReference: (input: SaveReferenceInput) => Promise<{ ok: boolean; message: string; entry?: VoiceEntry }>
  saveDesign: (input: SaveDesignInput) => { ok: boolean; message: string; entry?: VoiceEntry }
  rename: (code: string, name: string) => void
  remove: (code: string) => Promise<void>
  toggleFavorite: (code: string) => void
  /** 传空串 = 取消默认音色 */
  setDefault: (code: string, afeng?: boolean) => void
  noteUsed: (code: string) => void
}

function load(): Persisted {
  const raw = persistRead<Partial<Persisted> | null>('voiceBank', STORAGE_KEY, null)
  return {
    saved: Array.isArray(raw?.saved) ? raw.saved.filter((item) => item?.code && item.engine) : [],
    favorites: Array.isArray(raw?.favorites) ? raw.favorites.filter((item) => typeof item === 'string') : [],
    afengDefaultCode: typeof raw?.afengDefaultCode === 'string' ? raw.afengDefaultCode : RYAN_CODE,
    defaultCode: typeof raw?.defaultCode === 'string' ? raw.defaultCode : '',
    recent: Array.isArray(raw?.recent) ? raw.recent.filter((item) => item?.code) : []
  }
}

function save(state: Persisted): void {
  persistWrite(
    'voiceBank',
    STORAGE_KEY,
    JSON.stringify({ saved: state.saved, favorites: state.favorites, defaultCode: state.defaultCode, afengDefaultCode: state.afengDefaultCode, recent: state.recent })
  )
}

export const useVoiceBank = create<VoiceBankState>((set, get) => {
  const commit = (patch: Partial<Persisted>): void => {
    set(patch)
    const now = get()
    save({ saved: now.saved, favorites: now.favorites, defaultCode: now.defaultCode, afengDefaultCode: now.afengDefaultCode, recent: now.recent })
  }
  return {
    ...load(),
    builtin: [],
    builtinLoaded: false,

    loadBuiltin: async () => {
      if (get().builtinLoaded) return
      try {
        const list = await window.desktop.listBuiltinVoices()
        set({ builtin: list.map(builtinVoiceEntry), builtinLoaded: true })
      } catch (error) {
        storeFail('voiceBank', 'loadBuiltin', error)
        set({ builtinLoaded: true })
      }
    },

    saveReference: async (input) => {
      const name = input.name.trim()
      if (!name) return { ok: false, message: '音色要起个名字' }
      if (!input.sourcePath) return { ok: false, message: '没有参考音频' }
      const code = newSavedCode()
      const stored = await window.desktop.saveReferenceVoice({ sourcePath: input.sourcePath, code })
      if (!stored.ok || !stored.path) return { ok: false, message: stored.message }
      const engine = input.engine === 'mimo' ? 'mimo' : 'local'
      const model = engine === 'mimo' ? 'mimo-v2.5-tts-voiceclone' : input.model?.trim() || 'voxcpm2'
      const refText = input.refText?.trim() || undefined
      const entry: VoiceEntry = {
        code,
        kind: 'reference',
        origin: 'saved',
        name,
        engine,
        model,
        refPath: stored.path,
        refText,
        tags: ['我存的', ...(input.tags ?? [])],
        detail: `参考音频 ${stored.durationSec?.toFixed(1) ?? '?'} 秒${refText ? ' + 跟读文本' : '（没填跟读文本，填上克隆更稳）'}`,
        previewPath: stored.path,
        createdAt: new Date().toISOString()
      }
      commit({ saved: [entry, ...get().saved] })
      storeAction('voiceBank', 'saveReference', { code, engine, model, 秒: stored.durationSec })
      return { ok: true, message: `已存成音色「${name}」（编号 ${code}）：${stored.message}`, entry }
    },

    saveDesign: (input) => {
      const name = input.name.trim()
      const instruct = input.instruct.trim()
      if (!name) return { ok: false, message: '音色要起个名字' }
      if (!instruct) return { ok: false, message: '音色描述是空的' }
      const code = newSavedCode()
      const entry: VoiceEntry = {
        code,
        kind: 'design',
        origin: 'saved',
        name,
        engine: input.engine,
        model: input.model,
        instruct,
        tags: ['我存的', ...(input.tags ?? [])],
        detail: `音色描述「${instruct.slice(0, 60)}」`,
        createdAt: new Date().toISOString()
      }
      commit({ saved: [entry, ...get().saved] })
      storeAction('voiceBank', 'saveDesign', { code, engine: input.engine, model: input.model })
      return { ok: true, message: `已存成音色「${name}」（编号 ${code}）`, entry }
    },

    rename: (code, name) => {
      const next = name.trim()
      if (!next) return
      commit({ saved: get().saved.map((item) => (item.code === code ? { ...item, name: next } : item)) })
    },

    remove: async (code) => {
      const hit = get().saved.find((item) => item.code === code)
      if (!hit) return
      if (hit.refPath) {
        await window.desktop.deleteReferenceVoice(hit.refPath).catch((error: unknown) => storeFail('voiceBank', 'deleteRef', error, { code }))
      }
      const now = get()
      commit({
        saved: now.saved.filter((item) => item.code !== code),
        favorites: now.favorites.filter((item) => item !== code),
        afengDefaultCode: now.afengDefaultCode === code ? RYAN_CODE : now.afengDefaultCode,
        defaultCode: now.defaultCode === code ? '' : now.defaultCode,
        recent: now.recent.filter((item) => item.code !== code)
      })
      storeAction('voiceBank', 'remove', { code })
    },

    toggleFavorite: (code) => {
      const favorites = get().favorites
      commit({ favorites: favorites.includes(code) ? favorites.filter((item) => item !== code) : [code, ...favorites] })
    },

    setDefault: (code, afeng = false) => {
      commit(afeng ? { afengDefaultCode: code } : { defaultCode: code })
      storeAction('voiceBank', 'setDefault', { code: code || '(取消)' })
    },

    noteUsed: (code) => {
      if (!code) return
      const recent = [{ code, at: new Date().toISOString() }, ...get().recent.filter((item) => item.code !== code)].slice(0, 30)
      commit({ recent })
    }
  }
})
