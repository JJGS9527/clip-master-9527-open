/**
 * 快捷键：用户改过的键位（持久化在 localStorage，和其它设置同一套写法）+「快捷键」弹窗开关 + 录制状态。
 *
 * 只存「改过的」命令：没改过的跟着默认键位走 —— 以后调整默认键位，老用户没动过的那些也能跟上。
 * 读存档时逐条校验（命令还在不在、键位写法对不对），手改坏的、已经删掉的命令直接丢掉。
 */
import { create } from 'zustand'
import { COMMANDS, bindingsOf, commandById, type KeyOverrides } from '../lib/shortcuts/commands'
import { RESERVED_CHORDS, normalizeChord } from '../lib/shortcuts/keys'
import { persistRead, persistWrite, storeAction } from '../lib/storeLog'

const STORAGE_KEY = 'kb.shortcuts.v1'
/** 一条命令最多几个键位 */
export const MAX_BINDINGS = 4

function sanitize(raw: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [id, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!commandById(id) || !Array.isArray(list)) continue
    const chords: string[] = []
    for (const item of list) {
      const chord = normalizeChord(item)
      if (chord && !RESERVED_CHORDS.has(chord) && !chords.includes(chord)) chords.push(chord)
    }
    out[id] = chords.slice(0, MAX_BINDINGS)
  }
  return out
}

/** 和默认一模一样的就不算改过（从覆盖表里拿掉） */
function sameAsDefault(id: string, chords: readonly string[]): boolean {
  const defaults = commandById(id)?.defaults ?? []
  return defaults.length === chords.length && defaults.every((chord, i) => chord === chords[i])
}

type ShortcutState = {
  overrides: KeyOverrides
  /** 「快捷键」弹窗 */
  open: boolean
  /** 正在给哪条命令录键（录键时全局分发器让开，按什么都不执行） */
  recording: string | null
  setOpen: (open: boolean) => void
  setRecording: (id: string | null) => void
  /** 把一条命令的键位整个换成 chords（会去重、去掉保留键） */
  setBindings: (id: string, chords: readonly string[]) => void
  /**
   * 给命令绑一个键：replaceIndex 给了就替换那一个，否则追加。
   * 这个键原来属于别的命令时，从那条命令上摘掉（界面先问过用户）。
   */
  assignChord: (id: string, chord: string, replaceIndex?: number) => { ok: boolean; message: string; tookFrom?: string }
  removeChord: (id: string, chord: string) => void
  resetBinding: (id: string) => void
  resetAll: () => void
}

const initial = sanitize(persistRead<unknown>('shortcuts', STORAGE_KEY, null))

export const useShortcuts = create<ShortcutState>((set, get) => {
  const persist = (): void => {
    persistWrite('shortcuts', STORAGE_KEY, JSON.stringify(get().overrides))
  }
  /** 写一条命令的键位（等于默认就删掉覆盖） */
  const write = (draft: Record<string, string[]>, id: string, chords: string[]): void => {
    if (sameAsDefault(id, chords)) delete draft[id]
    else draft[id] = chords
  }
  storeAction('shortcuts', 'load', { 改过的命令: Object.keys(initial) })
  return {
    overrides: initial,
    open: false,
    recording: null,
    setOpen: (open) => set({ open, ...(open ? {} : { recording: null }) }),
    setRecording: (recording) => set({ recording }),
    setBindings: (id, chords) => {
      if (!commandById(id)) return
      const clean = sanitize({ [id]: chords })[id] ?? []
      const draft = { ...get().overrides } as Record<string, string[]>
      write(draft, id, clean)
      storeAction('shortcuts', 'setBindings', { 命令: id, 键位: clean })
      set({ overrides: draft })
      persist()
    },
    assignChord: (id, raw, replaceIndex) => {
      const def = commandById(id)
      const chord = normalizeChord(raw)
      if (!def || !chord) return { ok: false, message: '认不出这个按键' }
      const reserved = RESERVED_CHORDS.get(chord)
      if (reserved) return { ok: false, message: `${chord} 是系统保留键（${reserved}），换一个` }
      const overrides = get().overrides
      const draft = { ...overrides } as Record<string, string[]>
      let tookFrom: string | undefined
      for (const other of COMMANDS) {
        if (other.id === id) continue
        const list = bindingsOf(other.id, overrides)
        if (!list.includes(chord)) continue
        tookFrom = other.id
        write(draft, other.id, list.filter((item) => item !== chord))
      }
      const own = [...bindingsOf(id, overrides)]
      // 替换就放回原来那个位置（排第一个的是菜单上显示的那个），否则追加；同一个键只留第一次出现的
      const replacing = replaceIndex !== undefined && replaceIndex >= 0 && replaceIndex < own.length
      const merged = replacing ? own.map((item, i) => (i === replaceIndex ? chord : item)) : [...own, chord]
      const next = merged.filter((item, i) => merged.indexOf(item) === i)
      if (next.length > MAX_BINDINGS) return { ok: false, message: `一条命令最多 ${MAX_BINDINGS} 个快捷键，先删掉一个` }
      write(draft, id, next)
      storeAction('shortcuts', 'assignChord', { 命令: id, 键位: chord, 替换第几个: replaceIndex, 从这条命令摘下: tookFrom })
      set({ overrides: draft, recording: null })
      persist()
      return { ok: true, message: '', tookFrom }
    },
    removeChord: (id, chord) => {
      const overrides = get().overrides
      const draft = { ...overrides } as Record<string, string[]>
      write(draft, id, bindingsOf(id, overrides).filter((item) => item !== chord))
      storeAction('shortcuts', 'removeChord', { 命令: id, 键位: chord })
      set({ overrides: draft })
      persist()
    },
    resetBinding: (id) => {
      const draft = { ...get().overrides } as Record<string, string[]>
      delete draft[id]
      /**
       * 恢复默认时，默认键位如果已经被别的命令（用户改过的）占了，从那边摘掉 ——
       * 否则同一个键挂在两条命令上，按下去只有目录里靠前的那条生效，用户会以为恢复没成功。
       */
      for (const chord of commandById(id)?.defaults ?? []) {
        for (const other of COMMANDS) {
          if (other.id === id || !draft[other.id]?.includes(chord)) continue
          write(draft, other.id, draft[other.id].filter((item) => item !== chord))
        }
      }
      storeAction('shortcuts', 'resetBinding', { 命令: id })
      set({ overrides: draft })
      persist()
    },
    resetAll: () => {
      storeAction('shortcuts', 'resetAll', { 原来改过: Object.keys(get().overrides).length })
      set({ overrides: {}, recording: null })
      persist()
    }
  }
})
