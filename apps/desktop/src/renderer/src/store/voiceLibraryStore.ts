import { create } from 'zustand'
import type { CustomVoice, VoiceCreateRequest, VoiceVendor } from '../../../shared/voiceLibrary'
import { persistRead, persistWrite, storeAction, storeFail, storeNoop } from '../lib/storeLog'

/**
 * 「我的音色」：在云端复刻 / 设计出来的音色（MiniMax / 豆包 / 千问）。
 *
 * 只能存在本地：MiniMax 的 get_voice 查不到还没正式合成过的音色，豆包的复刻槽位要火山 OpenAPI 签名才能列，
 * 千问能列但要一个个翻页 —— 用户刚创建完就要能在 TTS 页选到，本地记录是唯一可靠的来源。
 */

const STORAGE_KEY = 'kb.voiceLibrary.v1'

type VoiceLibraryState = {
  voices: CustomVoice[]
  busy: boolean
  message: string
  create: (request: VoiceCreateRequest) => Promise<CustomVoice | null>
  remove: (id: string, vendor: VoiceVendor) => Promise<void>
  /** 用它正式合成过一次：MiniMax 转正（不再有 7 天期限） */
  markActivated: (id: string, vendor: VoiceVendor) => void
  /** 这个引擎 + 模型能用的音色（千问只认同一个 target_model） */
  voicesFor: (vendor: string, model: string) => CustomVoice[]
}

function load(): CustomVoice[] {
  const parsed = persistRead<{ voices?: CustomVoice[] } | null>('voiceLibrary', STORAGE_KEY, null)
  return Array.isArray(parsed?.voices) ? parsed.voices.filter((item) => item?.id && item.vendor) : []
}

function save(voices: CustomVoice[]): void {
  persistWrite('voiceLibrary', STORAGE_KEY, JSON.stringify({ voices }))
}

export const useVoiceLibrary = create<VoiceLibraryState>((set, get) => ({
  voices: load(),
  busy: false,
  message: '',

  create: async (request) => {
    if (get().busy) {
      storeNoop('voiceLibrary', 'create', '上一个还在创建')
      return null
    }
    set({ busy: true, message: request.mode === 'clone' ? '正在上传样本并复刻…' : '正在设计音色…' })
    storeAction('voiceLibrary', 'create', { vendor: request.vendor, mode: request.mode, name: request.name })
    try {
      const result = await window.desktop.createVoice(request)
      if (!result.ok || !result.voice) {
        storeFail('voiceLibrary', 'create', new Error(result.message), { vendor: request.vendor })
        set({ message: result.message })
        return null
      }
      const voice = result.voice
      // 同一个 ID（豆包同一个槽位重新训练）覆盖旧记录
      const voices = [voice, ...get().voices.filter((item) => !(item.id === voice.id && item.vendor === voice.vendor))]
      set({ voices, message: result.message })
      save(voices)
      return voice
    } catch (error) {
      storeFail('voiceLibrary', 'create', error, { vendor: request.vendor })
      set({ message: error instanceof Error ? error.message : '创建音色失败' })
      return null
    } finally {
      set({ busy: false })
    }
  },

  remove: async (id, vendor) => {
    const voice = get().voices.find((item) => item.id === id && item.vendor === vendor)
    if (!voice) return
    try {
      const result = await window.desktop.deleteVoice({ vendor, id, mode: voice.mode })
      if (!result.ok) {
        set({ message: result.message })
        return
      }
      const voices = get().voices.filter((item) => !(item.id === id && item.vendor === vendor))
      set({ voices, message: `已移除「${voice.name}」：${result.message}` })
      save(voices)
      storeAction('voiceLibrary', 'remove', { vendor, id })
    } catch (error) {
      storeFail('voiceLibrary', 'remove', error, { vendor, id })
      set({ message: error instanceof Error ? error.message : '删除失败' })
    }
  },

  markActivated: (id, vendor) => {
    const voices = get().voices
    const hit = voices.find((item) => item.id === id && item.vendor === vendor)
    if (!hit || hit.activated) return
    const next = voices.map((item) =>
      item === hit ? { ...item, activated: true, expiresAt: undefined } : item
    )
    set({ voices: next })
    save(next)
    storeAction('voiceLibrary', 'activated', { vendor, id })
  },

  voicesFor: (vendor, model) =>
    get().voices.filter((item) => {
      if (item.vendor !== vendor) return false
      // 千问：合成模型必须等于创建时的 target_model
      if (vendor === 'qwen') return item.model === model
      // 豆包：S_ 音色只能配复刻资源
      if (vendor === 'doubao') return /seed-tts-2\.0-(standard|expressive)|seed-icl/.test(model)
      return true
    })
}))
