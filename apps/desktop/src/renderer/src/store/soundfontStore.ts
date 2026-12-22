import { create } from 'zustand'
import { previewLog } from '@kb/preview-engine'
import { persistRead, persistWrite } from '../lib/storeLog'
import { BUILTIN_BANK_ID, BUILTIN_BANK_NAME, builtinSoundFont } from '../lib/music/builtinBank'
import { parseSoundFont, type SoundFont } from '../lib/music/soundfont'
import type { SoundFontFile, SoundFontLicense } from '../../../shared/soundfont'
import {
  BUILTIN_SOUNDFONT_LICENSE,
  UNKNOWN_SOUNDFONT_LICENSE,
  type SoundFontCatalogStatus,
  type SoundFontDownloadProgress
} from '../../../shared/soundfontCatalog'

/**
 * 音色库清单（内置 + 资产目录「音色库」里的 sf2 / sf3）、加载状态，以及免费可商用音色库的下载。
 *
 * 解析后的 SoundFont 对象（可能上百 MB）不放进 zustand 状态：放在模块级 Map 里，
 * 状态里只放轻量的清单和状态，界面订阅不会因为大对象而卡。
 */
export type BankStatus = 'idle' | 'loading' | 'ready' | 'error'

export type BankEntry = {
  id: string
  name: string
  kind: 'builtin' | 'sf2' | 'sf3'
  path?: string
  size?: number
  status: BankStatus
  error?: string
  presetCount?: number
  /** 许可：内置 = 自研；下载目录下的带许可说明；自己导入的 = 许可未知 */
  license: SoundFontLicense
  /** 下载目录里的哪一项（自己导入的没有） */
  catalogId?: string
  /** 单件乐器实际对应的 GM 音色号：加载后把 0:0 那个预设挪过去（见 shared/soundfont.ts SoundFontFile.gmProgram） */
  gmProgram?: number
}

type SoundFontState = {
  banks: BankEntry[]
  /** 在列表里隐藏的文件路径（资产不在软件里删，只能隐藏） */
  hidden: string[]
  /** 免费可商用音色库（下载目录） */
  catalog: SoundFontCatalogStatus[]
  /** 正在下载的：id → 进度 */
  downloads: Record<string, SoundFontDownloadProgress>
  refresh: () => Promise<void>
  importFiles: () => Promise<string>
  hide: (id: string) => void
  /** 取消隐藏（重新导入 / 下载同一个文件，或者在免费音色库里点「恢复」），然后刷新清单 */
  unhide: (paths: string[]) => Promise<void>
  /** 加载（或拿已加载的）音色库 */
  load: (id: string) => Promise<SoundFont>
  refreshCatalog: () => Promise<void>
  /** 下载清单里的一个音色库；返回给人看的结果 */
  download: (catalogId: string) => Promise<{ ok: boolean; message: string; bankId?: string }>
}

const HIDDEN_KEY = 'kb.soundfont.hidden.v1'

/** 这条进度是不是还在进行（下载 / 校验 / 解压） */
export function isDownloading(progress: SoundFontDownloadProgress | undefined): boolean {
  return progress?.phase === 'download' || progress?.phase === 'verify' || progress?.phase === 'extract'
}
const fonts = new Map<string, SoundFont>()
const loading = new Map<string, Promise<SoundFont>>()

export function loadedFont(id: string): SoundFont | undefined {
  return fonts.get(id)
}

const builtinEntry = (): BankEntry => ({
  id: BUILTIN_BANK_ID,
  name: BUILTIN_BANK_NAME,
  kind: 'builtin',
  status: fonts.has(BUILTIN_BANK_ID) ? 'ready' : 'idle',
  license: BUILTIN_SOUNDFONT_LICENSE
})

let progressHooked = false

export const useSoundFonts = create<SoundFontState>((set, get) => {
  const patch = (id: string, change: Partial<BankEntry>): void =>
    set((state) => ({ banks: state.banks.map((bank) => (bank.id === id ? { ...bank, ...change } : bank)) }))

  const hookProgress = (): void => {
    if (progressHooked || typeof window === 'undefined' || !window.desktop?.onSoundFontDownload) return
    progressHooked = true
    window.desktop.onSoundFontDownload((progress) => set((state) => ({ downloads: { ...state.downloads, [progress.id]: progress } })))
  }

  // 任一窗口下载 / 导入了音色库：这个窗口的清单也跟着更新（独立的 AI 音乐窗口里，卷帘的音色菜单和 list_instruments 都看这份）
  if (typeof window !== 'undefined' && window.desktop?.onSoundFontChanged) {
    window.desktop.onSoundFontChanged(() => {
      void get().refresh()
      if (get().catalog.length) void get().refreshCatalog()
    })
  }

  return {
    banks: [builtinEntry()],
    hidden: persistRead<string[] | null>('soundfont', HIDDEN_KEY, null) ?? [],
    catalog: [],
    downloads: {},

    refresh: async () => {
      let files: SoundFontFile[] = []
      try {
        files = await window.desktop.soundfontList()
      } catch (error) {
        previewLog.error('ui:soundfont', '读取音色库清单失败', error)
      }
      const hidden = new Set(get().hidden)
      const prev = new Map(get().banks.map((bank) => [bank.id, bank]))
      const banks: BankEntry[] = [prev.get(BUILTIN_BANK_ID) ?? builtinEntry()]
      for (const file of files) {
        if (hidden.has(file.path)) continue
        const id = `file:${file.path}`
        const old = prev.get(id)
        const license = file.license ?? UNKNOWN_SOUNDFONT_LICENSE
        banks.push(
          old
            ? { ...old, name: file.name, size: file.size, license, catalogId: file.catalogId, gmProgram: file.gmProgram }
            : { id, name: file.name, kind: file.ext, path: file.path, size: file.size, status: fonts.has(id) ? 'ready' : 'idle', license, catalogId: file.catalogId, gmProgram: file.gmProgram }
        )
      }
      set({ banks })
    },

    importFiles: async () => {
      const result = await window.desktop.soundfontImport()
      // 重新导入以前隐藏过的同一个文件（同名同大小会复用那份）：导入就是想用，把它放出来
      await get().unhide(result.items.map((item) => item.path))
      return result.ok ? `${result.message}。自己导入的音色库软件不知道它的许可：商用前请确认来源允许` : result.message
    },

    hide: (id) => {
      const bank = get().banks.find((item) => item.id === id)
      if (!bank?.path) return
      const hidden = [...new Set([...get().hidden, bank.path])]
      persistWrite('soundfont', HIDDEN_KEY, JSON.stringify(hidden))
      fonts.delete(id)
      set({ hidden, banks: get().banks.filter((item) => item.id !== id) })
    },

    unhide: async (paths) => {
      const drop = new Set(paths.map((p) => p.toLowerCase()))
      const hidden = get().hidden.filter((p) => !drop.has(p.toLowerCase()))
      if (hidden.length !== get().hidden.length) {
        persistWrite('soundfont', HIDDEN_KEY, JSON.stringify(hidden))
        set({ hidden })
      }
      await get().refresh()
    },

    load: (id) => {
      const ready = fonts.get(id)
      if (ready) return Promise.resolve(ready)
      const pending = loading.get(id)
      if (pending) return pending
      const bank = get().banks.find((item) => item.id === id)
      const task = (async (): Promise<SoundFont> => {
        patch(id, { status: 'loading', error: undefined })
        try {
          let font: SoundFont
          if (id === BUILTIN_BANK_ID) {
            font = await builtinSoundFont()
          } else {
            if (!bank?.path) throw new Error('找不到这个音色库文件')
            const response = await fetch(window.desktop.toMediaUrl(bank.path))
            if (!response.ok) throw new Error(`读取失败（HTTP ${response.status}）`)
            font = parseSoundFont(await response.arrayBuffer(), bank.name)
            // 单件乐器（FreePats 的都只有一个预设、放在 0:0）：挪到它实际对应的 GM 音色号上，
            // 乐器族、按描述找音色、导出 MIDI 的音色号才对（不然定音鼓、铺底全算成「钢琴」）
            const only = font.presets.length === 1 ? font.presets[0] : null
            if (bank.gmProgram !== undefined && only && only.bank === 0 && only.program === 0) only.program = bank.gmProgram
          }
          fonts.set(id, font)
          patch(id, { status: 'ready', presetCount: font.presets.length })
          previewLog.info('ui:soundfont', '音色库已加载', { id, 预设: font.presets.length, 采样: font.samples.length, 格式: font.kind })
          return font
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          patch(id, { status: 'error', error: message })
          previewLog.error('ui:soundfont', '音色库加载失败', error, { id })
          throw error
        } finally {
          loading.delete(id)
        }
      })()
      loading.set(id, task)
      return task
    },

    refreshCatalog: async () => {
      hookProgress()
      try {
        set({ catalog: await window.desktop.soundfontCatalog() })
      } catch (error) {
        previewLog.error('ui:soundfont', '读取免费音色库清单失败', error)
      }
    },

    download: async (catalogId) => {
      hookProgress()
      if (isDownloading(get().downloads[catalogId])) {
        return { ok: false, message: '已经在下载了' }
      }
      set((state) => ({ downloads: { ...state.downloads, [catalogId]: { id: catalogId, received: 0, total: 0, percent: 0, phase: 'download', message: '正在连接…' } } }))
      let result: { ok: boolean; message: string; path?: string }
      try {
        result = await window.desktop.soundfontDownload(catalogId)
      } catch (error) {
        result = { ok: false, message: error instanceof Error ? error.message : String(error) }
      }
      set((state) => {
        const downloads = { ...state.downloads }
        if (result.ok) delete downloads[catalogId]
        else downloads[catalogId] = { id: catalogId, received: 0, total: 0, percent: 0, phase: 'error', message: result.message }
        return { downloads }
      })
      // 下载（或「已经下载过了」）就是想用：以前隐藏过的放出来
      await Promise.all([result.ok && result.path ? get().unhide([result.path]) : get().refresh(), get().refreshCatalog()])
      return { ok: result.ok, message: result.message, bankId: result.path ? `file:${result.path}` : undefined }
    }
  }
})

/** 预设键：「库 id|bank:program」 —— 曲子里的轨道、AI 工具都用它指定音色（实现在 lib/music/presetKey） */
export { presetKey, parsePresetKey } from '../lib/music/presetKey'
