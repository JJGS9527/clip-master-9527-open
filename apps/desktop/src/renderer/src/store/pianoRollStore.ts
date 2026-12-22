import { create } from 'zustand'
import { persistRead, persistWrite, storeAction, storeFail, storeNoop } from '../lib/storeLog'
import {
  DEFAULT_INSTRUMENT,
  DRUM_INSTRUMENT,
  MAX_BARS,
  MAX_TRACKS,
  MAX_NOTES_PER_TRACK,
  MIN_DUR,
  beatsPerBar,
  drumPatternNotes,
  keyLabel,
  newSong,
  newTrack,
  normalizeNote,
  normalizeSong,
  parseProgression,
  progressionNotes,
  snapBeats,
  snapFloor,
  snapTo,
  songAudioKey,
  songBars,
  songBeats,
  tidy,
  withTrackNotes,
  type NoteDraft,
  type RollNote,
  type RollSong,
  type RollTrack,
  type SnapId
} from '../lib/music/song'
import { readMidi, writeMidi } from '../lib/music/midi'
import { parsePresetKey, presetKey } from '../lib/music/presetKey'
import {
  RollTransport,
  ensureBankList,
  instrumentCatalog,
  instrumentName,
  matchingPreset,
  renderSong,
  resolveInstrumentText,
  silentPitches
} from '../lib/music/songAudio'
import { useSoundFonts } from './soundfontStore'
import { runRollTool, type RollHost, type RollRenderOptions } from '../lib/music/rollTools'
import { renderSoundFontNotes, renderVersionTag } from '../lib/music/sfRender'
import { G, type SfInstrument, type SoundFont } from '../lib/music/soundfont'
import { encodeWav } from '../lib/sfx/engine'
import { importAndPlaceAudio } from '../lib/agentTools'
import { useMusic } from './musicStore'
import { playheadOf, useEditor } from '../store'

/**
 * 钢琴卷帘的 store：曲库（多首曲子）、当前编辑状态、撤销 / 重做、走带、导入导出。
 *
 * 曲子是**单一真相**：卷帘画布、轨道列表、AI 编曲工具都读写同一份 RollSong。
 * 每次修改都整份替换（不可变更新，没改的轨道共享同一个数组），撤销栈直接存整份快照 ——
 * 实现简单、不会漏掉某种编辑的反向操作，内存也只多出改过的那条轨道。
 *
 * 拖拽类的编辑（移动 / 拉长 / 画音符 / 刷力度）走「手势」：按下时记住起点，
 * 拖动中只预览不进撤销栈，松手才记一步 —— 否则拖一下就是几十步撤销。
 */

export type RollTool = 'draw' | 'select'

type RollState = {
  songs: RollSong[]
  activeId: string
  /** 当前编辑的轨道 */
  trackId: string
  /** 当前轨道里选中的音 */
  selection: string[]
  snap: SnapId
  tool: RollTool
  brushDur: number
  brushVel: number
  /** 横向缩放：每拍多少像素 */
  zoomX: number
  /** 纵向缩放：每个半音一行多高 */
  zoomY: number
  /** 在当前轨道后面淡淡地显示其它轨道的音 */
  ghosts: boolean
  chatOpen: boolean
  /** 「免费音色库」面板开着（不存档） */
  catalogOpen: boolean
  /** 播放时卷帘跟着滚 */
  follow: boolean
  /** 播放起点 / 停下时的播放头（拍） */
  cursor: number
  playing: boolean
  preparing: boolean
  /** 正在做的慢活（渲染、导入）；空 = 空闲 */
  busy: string
  message: string
  canUndo: boolean
  canRedo: boolean

  newSong: (template?: 'blank' | 'demo') => void
  /** 放进一首现成的曲子（AI 给片子编的配乐）：排到曲子列表最前面，不切换正在编辑的曲子 */
  addSong: (song: RollSong) => void
  selectSong: (id: string) => void
  duplicateSong: () => void
  deleteSong: (id: string) => void
  /** 提交一次修改（进撤销栈） */
  apply: (label: string, next: RollSong) => void
  /**
   * 改指定的那首曲子。是当前曲子就等于 apply（进撤销栈）；不是（AI 还在写、用户切去看别的曲子了）
   * 就只替换它，不碰当前曲子的撤销栈 —— 绝不能把 AI 算出来的结果写到另一首曲子上。
   */
  applyTo: (songId: string, label: string, next: RollSong) => void
  update: (label: string, fn: (song: RollSong) => RollSong) => void
  beginGesture: () => void
  /** 手势进行中：只预览，不进撤销栈 */
  previewGesture: (next: RollSong) => void
  endGesture: (label: string) => void
  cancelGesture: () => void
  undo: () => void
  redo: () => void
  setSongInfo: (patch: Partial<Pick<RollSong, 'title' | 'bpm' | 'timeSig' | 'key' | 'bars' | 'loop'>>) => void
  /** 整首换库。找不到同号音色的轨道沿用原库。 */
  remapBank: (bankId: string) => Promise<void>
  addTrack: (partial?: Partial<RollTrack>) => string
  updateTrack: (id: string, patch: Partial<RollTrack>, label?: string) => void
  removeTrack: (id: string) => void
  moveTrack: (id: string, dir: -1 | 1) => void
  selectTrack: (id: string) => void
  setSelection: (ids: string[]) => void
  selectAll: () => void
  deleteSelection: () => void
  copySelection: (cut?: boolean) => void
  paste: () => void
  duplicateSelection: () => void
  transposeSelection: (semitones: number) => void
  nudgeSelection: (beats: number) => void
  quantizeSelection: () => void
  setNoteValues: (values: Partial<NoteDraft>) => void
  splitSelection: () => void
  loopSelection: () => void
  toggleLoop: () => void
  pause: () => void
  setSnap: (snap: SnapId) => void
  setTool: (tool: RollTool) => void
  setZoom: (zoomX?: number, zoomY?: number) => void
  setGhosts: (on: boolean) => void
  setChatOpen: (on: boolean) => void
  setCatalogOpen: (on: boolean) => void
  setFollow: (on: boolean) => void
  setCursor: (beat: number) => void
  play: (fromBeat?: number) => Promise<void>
  stop: () => void
  toggle: () => void
  /** 播放中 = 走带位置；停着 = 播放头 */
  position: () => number
  importMidi: () => Promise<void>
  importMidiBytes: (bytes: Uint8Array, name: string) => void
  exportMidi: () => Promise<void>
  /** 渲染成 wav → 「AI 音乐」曲库（place 时再导入素材、铺到时间线配乐轨） */
  renderToLibrary: (options?: Partial<RollRenderOptions> & { origin?: 'panel' | 'agent'; songId?: string }) => Promise<Record<string, unknown>>
  /** AI 编曲工具的宿主。songId = 这一轮对话锁定的曲子（默认当前曲子） */
  host: (songId?: string) => RollHost
}

const STORAGE_KEY = 'kb.pianoroll.v1'
/** 撤销步数上限。快照只复制改过的那条轨道，但导入的大 MIDI 一条轨道就能上万个音，别无限攒 */
const HISTORY_LIMIT = 100

type PersistShape = {
  songs: RollSong[]
  activeId: string
  trackId?: string
  snap?: SnapId
  tool?: RollTool
  zoomX?: number
  zoomY?: number
  ghosts?: boolean
  chatOpen?: boolean
  follow?: boolean
}

function demoSong(): RollSong {
  const song = newSong({ title: '示例：温暖流行', bpm: 92, key: { tonic: 0, scale: 'major' }, bars: 8 })
  song.tracks = []
  const prog = parseProgression('C G Am F C G F C', 4, 4)
  const notes = (drafts: NoteDraft[]): RollNote[] => drafts.map((d) => normalizeNote(d)).filter((n): n is RollNote => n !== null)
  const add = (partial: Partial<RollTrack>): void => {
    song.tracks.push(newTrack(song, partial))
  }
  add({ name: '钢琴', instrument: DEFAULT_INSTRUMENT, volume: 0.8, notes: notes(progressionNotes(prog, { startBeat: 0, style: 'broken', octave: 4, vel: 76 }).notes) })
  add({ name: '铺底', instrument: presetKey('builtin', 0, 89), volume: 0.45, reverb: 0.4, notes: notes(progressionNotes(prog, { startBeat: 0, style: 'pad', octave: 4, vel: 58 }).notes) })
  add({ name: '贝斯', instrument: presetKey('builtin', 0, 33), volume: 0.8, notes: notes(progressionNotes(prog, { startBeat: 0, style: 'bass-root-fifth', vel: 90 }).notes) })
  add({
    name: '鼓',
    drums: true,
    instrument: DRUM_INSTRUMENT,
    volume: 0.75,
    notes: notes(drumPatternNotes({ kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.' }, { startBeat: 0, bars: 8, stepsPerBar: 16, beatsPerBar: 4 }).notes)
  })
  return song
}

function loadPersist(): PersistShape | null {
  const parsed = persistRead<PersistShape | null>('pianoRoll', STORAGE_KEY, null)
  if (!parsed || !Array.isArray(parsed.songs)) return null
  const songs = parsed.songs.map((s) => normalizeSong(s))
  storeAction('pianoRoll', 'load', { 曲子数: songs.length, 音符数: songs.reduce((n, s) => n + s.tracks.reduce((m, t) => m + t.notes.length, 0), 0) })
  return { ...parsed, songs }
}

const saved = loadPersist()
const initialSongs = saved?.songs.length ? saved.songs : [demoSong()]
const initialActive = saved?.activeId && initialSongs.some((s) => s.id === saved.activeId) ? saved.activeId : initialSongs[0].id

/** 撤销 / 重做栈（只对当前曲子；切曲子时清空） */
let past: RollSong[] = []
let future: RollSong[] = []
let gestureBase: RollSong | null = null
/** 卷帘内部的剪贴板（和时间线的剪贴板分开：一个是音符、一个是片段） */
let clipboard: { notes: NoteDraft[]; span: number } | null = null
let persistTimer: number | null = null
let transport: RollTransport | null = null

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

export const usePianoRoll = create<RollState>((set, get) => {
  const current = (): RollSong => get().songs.find((s) => s.id === get().activeId) ?? get().songs[0]
  const activeTrack = (song = current()): RollTrack | undefined => song.tracks.find((t) => t.id === get().trackId) ?? song.tracks[0]

  const persistNow = (): void => {
    if (persistTimer !== null) {
      window.clearTimeout(persistTimer)
      persistTimer = null
    }
    const s = get()
    const body: PersistShape = {
      songs: s.songs,
      activeId: s.activeId,
      trackId: s.trackId,
      snap: s.snap,
      tool: s.tool,
      zoomX: s.zoomX,
      zoomY: s.zoomY,
      ghosts: s.ghosts,
      chatOpen: s.chatOpen,
      follow: s.follow
    }
    if (!persistWrite('pianoRoll', STORAGE_KEY, JSON.stringify(body))) {
      set({ message: '⚠ 本地存储写不下了（曲子太大）：先「导出 MIDI」备份，或删掉几首不用的曲子' })
    }
  }
  const persistSoon = (): void => {
    if (persistTimer !== null) return
    persistTimer = window.setTimeout(persistNow, 400)
  }
  if (typeof window !== 'undefined') window.addEventListener('beforeunload', persistNow)

  /** 选区、当前轨道跟着曲子校正（撤销之后被删的音、被删的轨道不能还挂着） */
  const reconcile = (song: RollSong): Partial<RollState> => {
    const track = song.tracks.find((t) => t.id === get().trackId) ?? song.tracks[0]
    const ids = new Set(track?.notes.map((n) => n.id) ?? [])
    return { trackId: track?.id ?? '', selection: get().selection.filter((id) => ids.has(id)) }
  }

  const replaceActive = (next: RollSong): void => {
    const previous = current()
    set((state) => ({ songs: state.songs.map((s) => (s.id === next.id ? next : s)), ...reconcile(next) }))
    transport?.songChanged(previous)
    persistSoon()
  }

  const resetHistory = (): void => {
    past = []
    future = []
    gestureBase = null
    set({ canUndo: false, canRedo: false })
  }

  const selectionNotes = (): { track: RollTrack; notes: RollNote[] } | null => {
    const track = activeTrack()
    if (!track || !get().selection.length) return null
    const ids = new Set(get().selection)
    const notes = track.notes.filter((n) => ids.has(n.id))
    return notes.length ? { track, notes } : null
  }

  const gridOf = (): number => snapBeats(get().snap, current())
  const canAppend = (track: RollTrack, count: number): boolean => {
    if (track.notes.length + count <= MAX_NOTES_PER_TRACK) return true
    set({ message: `每条轨道最多 ${MAX_NOTES_PER_TRACK} 个音，请分到另一条轨道` })
    return false
  }

  transport = new RollTransport(
    () => current(),
    (state) => set({ playing: state.playing, preparing: state.preparing, ...(state.message ? { message: state.message } : {}) })
  )

  return {
    songs: initialSongs,
    activeId: initialActive,
    trackId: (initialSongs.find((s) => s.id === initialActive)?.tracks.find((t) => t.id === saved?.trackId)
      ?? initialSongs.find((s) => s.id === initialActive)?.tracks[0])?.id ?? '',
    selection: [],
    snap: saved?.snap ?? '1/16',
    tool: saved?.tool ?? 'draw',
    brushDur: 1,
    brushVel: 96,
    zoomX: clamp(saved?.zoomX ?? 48, 6, 320),
    zoomY: clamp(saved?.zoomY ?? 14, 6, 32),
    ghosts: saved?.ghosts ?? true,
    chatOpen: saved?.chatOpen ?? true,
    catalogOpen: false,
    follow: saved?.follow ?? true,
    cursor: 0,
    playing: false,
    preparing: false,
    busy: '',
    message: '',
    canUndo: false,
    canRedo: false,

    newSong: (template = 'blank') => {
      get().stop()
      const song = template === 'demo' ? demoSong() : newSong({ title: `新曲子 ${get().songs.length + 1}` })
      resetHistory()
      set((state) => ({ songs: [song, ...state.songs], activeId: song.id, trackId: song.tracks[0]?.id ?? '', selection: [], cursor: 0, message: `已新建「${song.title}」` }))
      storeAction('pianoRoll', 'newSong', { template })
      persistSoon()
    },
    addSong: (song) => {
      const next = normalizeSong(song)
      set((state) => ({ songs: [next, ...state.songs.filter((s) => s.id !== next.id)] }))
      storeAction('pianoRoll', 'addSong', { title: next.title, 轨道: next.tracks.length, 小节: next.bars })
      persistSoon()
    },
    selectSong: (id) => {
      if (id === get().activeId) return
      const song = get().songs.find((s) => s.id === id)
      if (!song) return
      get().stop()
      resetHistory()
      set({ activeId: id, trackId: song.tracks[0]?.id ?? '', selection: [], cursor: 0 })
      persistSoon()
    },
    duplicateSong: () => {
      get().stop()
      const src = current()
      const copy = normalizeSong({ ...JSON.parse(JSON.stringify(src)), id: undefined, title: `${src.title} 副本`, createdAt: undefined, updatedAt: undefined })
      resetHistory()
      set((state) => ({ songs: [copy, ...state.songs], activeId: copy.id, trackId: copy.tracks[0]?.id ?? '', selection: [], cursor: 0, message: `已复制成「${copy.title}」` }))
      persistSoon()
    },
    deleteSong: (id) => {
      const target = get().songs.find((s) => s.id === id)
      if (!target) return
      if (id === get().activeId) get().stop()
      const rest = get().songs.filter((s) => s.id !== id)
      const songs = rest.length ? rest : [newSong()]
      const activeId = id === get().activeId ? songs[0].id : get().activeId
      if (id === get().activeId) resetHistory()
      set({ songs, activeId, ...(id === get().activeId ? { trackId: songs[0].tracks[0]?.id ?? '', selection: [], cursor: 0 } : {}), message: `已删除「${target.title}」` })
      storeAction('pianoRoll', 'deleteSong', { title: target.title })
      persistSoon()
    },

    apply: (label, next) => {
      const prev = current()
      if (next === prev) return
      const fixed = next.id === prev.id ? next : { ...next, id: prev.id }
      past.push(prev)
      if (past.length > HISTORY_LIMIT) past.shift()
      future = []
      replaceActive(fixed)
      set({ canUndo: true, canRedo: false })
      if (label.startsWith('AI：')) storeAction('pianoRoll', 'aiEdit', { label })
    },
    applyTo: (songId, label, next) => {
      if (songId === get().activeId) {
        get().apply(label, next.id === songId ? next : { ...next, id: songId })
        return
      }
      if (!get().songs.some((s) => s.id === songId)) {
        storeNoop('pianoRoll', 'applyTo', '要改的曲子已经被删了', { songId, label })
        return
      }
      set((state) => ({ songs: state.songs.map((s) => (s.id === songId ? { ...next, id: songId } : s)) }))
      persistSoon()
    },
    update: (label, fn) => get().apply(label, fn(current())),
    beginGesture: () => {
      gestureBase = current()
    },
    previewGesture: (next) => {
      if (!gestureBase || next.id !== gestureBase.id || next.id !== get().activeId) return
      replaceActive(next)
    },
    endGesture: (label) => {
      const base = gestureBase
      gestureBase = null
      if (!base || current() === base) return
      past.push(base)
      if (past.length > HISTORY_LIMIT) past.shift()
      future = []
      set({ canUndo: true, canRedo: false, message: label })
    },
    cancelGesture: () => {
      if (gestureBase) replaceActive(gestureBase)
      gestureBase = null
    },
    undo: () => {
      const prev = past.pop()
      if (!prev) {
        storeNoop('pianoRoll', 'undo', '没有可撤销的')
        return
      }
      future.push(current())
      replaceActive(prev)
      set({ canUndo: past.length > 0, canRedo: true, message: '已撤销' })
    },
    redo: () => {
      const next = future.pop()
      if (!next) return
      past.push(current())
      replaceActive(next)
      set({ canUndo: true, canRedo: future.length > 0, message: '已重做' })
    },
    setSongInfo: (patch) => {
      const song = current()
      const next: RollSong = { ...song, ...patch, updatedAt: new Date().toISOString() }
      if (patch.bpm !== undefined) next.bpm = Math.round(clamp(patch.bpm, 20, 320) * 100) / 100
      if (patch.bars !== undefined) next.bars = Math.round(clamp(patch.bars, 1, MAX_BARS))
      if (patch.title !== undefined) next.title = patch.title.slice(0, 60) || song.title
      if (patch.bars !== undefined || patch.timeSig) {
        const end = songBeats(next)
        if (song.loop.end > end || (song.loop.start === 0 && song.loop.end === songBeats(song))) {
          next.loop = { ...song.loop, start: song.loop.start >= end ? 0 : song.loop.start, end }
        }
        if (get().cursor >= end) set({ cursor: 0 })
      }
      get().apply('改曲子设置', next)
    },
    remapBank: async (bankId) => {
      if (!bankId || get().busy) return
      const song = current()
      set({ busy: '正在读取音色库…' })
      try {
        const font = await useSoundFonts.getState().load(bankId)
        if (song !== current()) {
          if (song.id === get().activeId) set({ message: '读取音色库时曲子有修改，已保留修改，请重新选库' })
          return
        }
        let changed = 0
        const skipped: string[] = []
        const tracks = song.tracks.map((t) => {
          const p = parsePresetKey(t.instrument)
          const match = p && matchingPreset(font, t.drums ? 128 : p.bank, p.program)
          if (!match) {
            skipped.push(t.name)
            return t
          }
          const instrument = presetKey(bankId, match.bank, match.program)
          if (instrument === t.instrument) return t
          changed++
          return { ...t, instrument }
        })
        if (changed) get().apply('整首换音色库', { ...song, tracks })
        const result = changed ? `已更换 ${changed} 轨音色` : '没有更换音色'
        set({ message: skipped.length ? `${result}，${skipped.join('、')} 没有对应音色，保留原音色` : result })
      } catch (error) {
        if (song.id === get().activeId) set({ message: `无法更换音色库：${error instanceof Error ? error.message : String(error)}` })
      } finally {
        set({ busy: '' })
      }
    },
    addTrack: (partial = {}) => {
      const song = current()
      if (song.tracks.length >= MAX_TRACKS) {
        set({ message: `最多 ${MAX_TRACKS} 条轨道` })
        return ''
      }
      const track = newTrack(song, partial)
      get().apply('加轨道', { ...song, tracks: [...song.tracks, track] })
      set({ trackId: track.id, selection: [] })
      return track.id
    },
    updateTrack: (id, patch, label = '改轨道') => {
      const song = current()
      const track = song.tracks.find((t) => t.id === id)
      if (!track) return
      if (patch.drums !== undefined && patch.drums !== track.drums && !patch.instrument) {
        const p = parsePresetKey(track.instrument)
        patch = { ...patch, instrument: presetKey(p?.bankId ?? 'builtin', patch.drums ? 128 : 0, 0) }
      }
      get().apply(label, { ...song, tracks: song.tracks.map((t) => (t.id === id ? { ...t, ...patch } : t)) })
    },
    removeTrack: (id) => {
      const song = current()
      const target = song.tracks.find((t) => t.id === id)
      if (!target) return
      get().apply('删轨道', { ...song, tracks: song.tracks.filter((t) => t.id !== id) })
      set({ message: `已删掉轨道「${target.name}」（Ctrl+Z 撤销）` })
    },
    moveTrack: (id, dir) => {
      const song = current()
      const index = song.tracks.findIndex((t) => t.id === id)
      const to = index + dir
      if (index < 0 || to < 0 || to >= song.tracks.length) return
      const tracks = song.tracks.slice()
      const [item] = tracks.splice(index, 1)
      tracks.splice(to, 0, item)
      get().apply('调整轨道顺序', { ...song, tracks })
    },
    selectTrack: (id) => {
      if (id === get().trackId) return
      set({ trackId: id, selection: [] })
      persistSoon()
    },
    setSelection: (selection) => set({ selection }),
    selectAll: () => set({ selection: activeTrack()?.notes.map((n) => n.id) ?? [] }),
    deleteSelection: () => {
      const picked = selectionNotes()
      if (!picked) return
      const ids = new Set(picked.notes.map((n) => n.id))
      get().apply('删除音符', withTrackNotes(current(), picked.track.id, (notes) => notes.filter((n) => !ids.has(n.id))))
      set({ selection: [] })
    },
    copySelection: (cut = false) => {
      const picked = selectionNotes()
      if (!picked) return
      const from = picked.notes.reduce((m, n) => Math.min(m, n.start), Number.POSITIVE_INFINITY)
      const end = picked.notes.reduce((m, n) => Math.max(m, n.start + n.dur), 0)
      clipboard = { notes: picked.notes.map((n) => ({ pitch: n.pitch, start: tidy(n.start - from), dur: n.dur, vel: n.vel })), span: end - from }
      set({ message: `已${cut ? '剪切' : '复制'} ${picked.notes.length} 个音` })
      if (cut) get().deleteSelection()
    },
    paste: () => {
      const track = activeTrack()
      if (!track || !clipboard?.notes.length || !canAppend(track, clipboard.notes.length)) return
      const at = snapFloor(get().position(), gridOf())
      const added = clipboard.notes.map((d) => normalizeNote({ ...d, start: d.start + at })).filter((n): n is RollNote => n !== null)
      get().apply('粘贴音符', withTrackNotes(current(), track.id, (notes) => [...notes, ...added]))
      set({ selection: added.map((n) => n.id), message: `已粘贴 ${added.length} 个音到第 ${Math.floor(at / beatsPerBar(current())) + 1} 小节` })
    },
    duplicateSelection: () => {
      const picked = selectionNotes()
      if (!picked) return
      const grid = gridOf()
      const from = picked.notes.reduce((m, n) => Math.min(m, n.start), Number.POSITIVE_INFINITY)
      const end = picked.notes.reduce((m, n) => Math.max(m, n.start + n.dur), 0)
      if (!canAppend(picked.track, picked.notes.length)) return
      const span = grid ? Math.max(grid, Math.ceil((end - from) / grid - 1e-6) * grid) : end - from
      const added = picked.notes.map((n) => normalizeNote({ pitch: n.pitch, start: n.start + span, dur: n.dur, vel: n.vel })).filter((n): n is RollNote => n !== null)
      get().apply('复制一份', withTrackNotes(current(), picked.track.id, (notes) => [...notes, ...added]))
      set({ selection: added.map((n) => n.id) })
    },
    transposeSelection: (semitones) => {
      const picked = selectionNotes()
      if (!picked) return
      // 和弦整体移动，碰到 MIDI 边界时保留音程。
      const delta = clamp(Math.round(semitones), -Math.min(...picked.notes.map((n) => n.pitch)), 127 - Math.max(...picked.notes.map((n) => n.pitch)))
      if (!delta) return
      const ids = new Set(picked.notes.map((n) => n.id))
      get().apply('移调', withTrackNotes(current(), picked.track.id, (notes) => notes.map((n) => (ids.has(n.id) ? { ...n, pitch: n.pitch + delta } : n))))
    },
    nudgeSelection: (beats) => {
      const picked = selectionNotes()
      if (!picked) return
      const ids = new Set(picked.notes.map((n) => n.id))
      const earliest = picked.notes.reduce((m, n) => Math.min(m, n.start), Number.POSITIVE_INFINITY)
      const delta = Math.max(-earliest, beats)
      if (!delta) return
      get().apply('平移', withTrackNotes(current(), picked.track.id, (notes) => notes.map((n) => (ids.has(n.id) ? { ...n, start: tidy(n.start + delta) } : n))))
    },
    quantizeSelection: () => {
      const track = activeTrack()
      if (!track) return
      const grid = gridOf()
      if (!grid) {
        set({ message: '先选择吸附格再量化' })
        return
      }
      const ids = new Set(get().selection.length ? get().selection : track.notes.map((n) => n.id))
      let count = 0
      const next = withTrackNotes(current(), track.id, (notes) => notes.map((n) => {
        if (!ids.has(n.id)) return n
        const start = snapTo(n.start, grid)
        if (start === n.start) return n
        count++
        return { ...n, start }
      }))
      if (count) get().apply('量化', next)
      set({ message: count ? `已量化 ${count} 个音（按当前吸附格）` : '没有需要量化的音符' })
    },
    setNoteValues: (values) => {
      const picked = selectionNotes()
      if (!picked) return
      const ids = new Set(picked.notes.map((n) => n.id))
      const { pitch, start, dur, vel } = values
      if (ids.size > 1 && (pitch !== undefined || start !== undefined)) return
      if (Object.values(values).some((v) => !Number.isFinite(v))
        || (dur !== undefined && (dur < MIN_DUR || dur > 256))
        || (vel !== undefined && (vel < 1 || vel > 127))
        || (pitch !== undefined && (pitch < 0 || pitch > 127))
        || (start !== undefined && (start < 0 || start >= Math.max(MAX_BARS * beatsPerBar(current()), songBeats(current()))))) {
        set({ message: '音符参数超出范围，已保留原值' })
        return
      }
      let changed = false
      const next = withTrackNotes(current(), picked.track.id, (notes) => notes.map((n) => {
        if (!ids.has(n.id)) return n
        const note = normalizeNote({ ...n, ...values, id: n.id })
        if (!note || (note.start === n.start && note.pitch === n.pitch && note.vel === n.vel && note.dur === n.dur)) return n
        changed = true
        return note
      }))
      if (changed) {
        get().apply('编辑音符', next)
        set({ message: `已调整 ${ids.size} 个音` })
      }
    },
    splitSelection: () => {
      const picked = selectionNotes()
      if (!picked) return
      const at = tidy(get().position())
      const split = new Set(picked.notes.filter((n) => at >= n.start + MIN_DUR && at <= n.start + n.dur - MIN_DUR).map((n) => n.id))
      if (!split.size) {
        set({ message: '请把播放头放在选中音符的中间再切分' })
        return
      }
      if (!canAppend(picked.track, split.size)) return
      const selection = [...get().selection]
      const next = withTrackNotes(current(), picked.track.id, (notes) => notes.flatMap((n) => {
        if (!split.has(n.id)) return [n]
        const right = normalizeNote({ pitch: n.pitch, vel: n.vel, start: at, dur: n.start + n.dur - at })!
        selection.push(right.id)
        return [{ ...n, dur: tidy(at - n.start) }, right]
      }))
      get().apply('切分音符', next)
      set({ selection, message: `已在播放头处切分 ${split.size} 个音` })
    },
    loopSelection: () => {
      const picked = selectionNotes()
      if (!picked) return
      const start = Math.min(...picked.notes.map((n) => n.start))
      const end = tidy(Math.max(start + 4 * MIN_DUR, ...picked.notes.map((n) => n.start + n.dur)))
      get().setSongInfo({ loop: { on: true, start, end } })
      get().setCursor(start)
      set({ message: `循环选区 · ${tidy(end - start)} 拍` })
    },
    toggleLoop: () => {
      const song = current()
      const loop = song.loop.end > song.loop.start && song.loop.end <= songBeats(song) + 1e-6
        ? song.loop : { start: 0, end: songBeats(song) }
      get().setSongInfo({ loop: { ...loop, on: !song.loop.on } })
    },
    setSnap: (snap) => {
      set({ snap })
      persistSoon()
    },
    setTool: (tool) => {
      set({ tool })
      persistSoon()
    },
    setZoom: (zoomX, zoomY) => {
      set((state) => ({ zoomX: clamp(zoomX ?? state.zoomX, 6, 320), zoomY: clamp(zoomY ?? state.zoomY, 6, 32) }))
      persistSoon()
    },
    setGhosts: (ghosts) => {
      set({ ghosts })
      persistSoon()
    },
    setChatOpen: (chatOpen) => {
      set({ chatOpen })
      persistSoon()
    },
    setCatalogOpen: (catalogOpen) => set({ catalogOpen }),
    setFollow: (follow) => {
      set({ follow })
      persistSoon()
    },
    setCursor: (beat) => {
      const cursor = Math.max(0, tidy(beat))
      set({ cursor })
      if (get().playing || get().preparing) void get().play(cursor)
    },

    play: async (fromBeat) => {
      const beat = fromBeat ?? get().cursor
      const from = beat >= songBeats(current()) ? 0 : Math.max(0, beat)
      if (from !== get().cursor) set({ cursor: from })
      if (useMusic.getState().playing) useMusic.getState().pause()
      try {
        await transport?.play(from)
      } catch (error) {
        storeFail('pianoRoll', 'play', error)
        set({ message: `播放失败：${error instanceof Error ? error.message : String(error)}` })
      }
    },
    pause: () => {
      const cursor = get().position()
      get().stop()
      set({ cursor: tidy(cursor) })
    },
    stop: () => {
      if (!transport?.playing && !get().preparing) return
      transport?.stop()
    },
    toggle: () => {
      if (get().playing || get().preparing) get().pause()
      else void get().play()
    },
    position: () => transport?.position() ?? get().cursor,

    importMidi: async () => {
      try {
        const picked = await window.desktop.pianoRollOpenMidi()
        if (!picked.ok) {
          if (picked.message !== '已取消') set({ message: `导入 MIDI 失败：${picked.message}` })
          return
        }
        get().importMidiBytes(picked.bytes, picked.name)
      } catch (error) {
        storeFail('pianoRoll', 'openMidi', error)
        set({ message: `打开 MIDI 失败：${error instanceof Error ? error.message : String(error)}` })
      }
    },
    importMidiBytes: (bytes, name) => {
      try {
        // 导入时音色先落在「当前轨道用的那个音色库」上：用户已经挑好了一个好听的 GM 库，导进来的曲子直接用它
        const bankId = parsePresetKey(activeTrack()?.instrument ?? '')?.bankId ?? 'builtin'
        const { song, warnings, noteCount } = readMidi(bytes, { title: name, bankId })
        get().stop()
        resetHistory()
        set((state) => ({
          songs: [song, ...state.songs],
          activeId: song.id,
          trackId: song.tracks[0]?.id ?? '',
          selection: [],
          cursor: 0,
          message: `已导入「${song.title}」：${song.tracks.length} 条轨道、${noteCount} 个音、${song.bars} 小节${warnings.length ? `（${warnings.join('；')}）` : ''}`
        }))
        storeAction('pianoRoll', 'importMidi', { name, 轨道: song.tracks.length, 音符: noteCount, 警告: warnings })
        persistSoon()
      } catch (error) {
        storeFail('pianoRoll', 'importMidi', error, { name })
        set({ message: `导入 MIDI 失败：${error instanceof Error ? error.message : String(error)}` })
      }
    },
    exportMidi: async () => {
      const song = current()
      try {
        const result = await window.desktop.pianoRollSaveMidi({ name: song.title, bytes: writeMidi(song) })
        if (result.ok || result.message !== '已取消') set({ message: result.message })
      } catch (error) {
        storeFail('pianoRoll', 'exportMidi', error)
        set({ message: `导出 MIDI 失败：${error instanceof Error ? error.message : String(error)}` })
      }
    },

    renderToLibrary: async (options = {}) => {
      if (get().busy) return { ok: false, message: `正在${get().busy}，等它做完` }
      const song = options.songId ? get().songs.find((s) => s.id === options.songId) : current()
      if (!song) return { ok: false, message: '要渲染的曲子已被删除' }
      const range = options.range === 'loop' ? 'loop' : 'song'
      set({ busy: '渲染中…' })
      try {
        const res = await renderSong(song, { range, onProgress: (text) => set({ busy: text }) })
        // 文件名 = 发声链 / 内置音色库版本 + 曲子内容指纹：同一首没改过就复用，引擎或音色改了就重渲
        const stem = `roll-${renderVersionTag()}-${songAudioKey(song, res.instruments)}${range === 'loop' ? `-loop${Math.round(song.loop.start * 1000)}-${Math.round(song.loop.end * 1000)}` : ''}`
        const written = await window.desktop.writeGeneratedAudio(stem, encodeWav(res.l, res.r, 48000), 'pianoRoll')
        if (!written.ok) throw new Error(written.message || '写文件失败')
        const title = options.title?.trim() || `${song.title}${range === 'loop' ? '（循环段）' : ''}`
        const instruments = [...new Set(Array.from(res.instruments.values(), (i) => i.name))]
        const libraryTrack = await useMusic.getState().addGeneratedTrack({
          path: written.path,
          lyrics: '',
          style: `钢琴卷帘 · ${song.bpm} BPM · ${keyLabel(song.key)} · ${instruments.join(' / ')}`,
          title,
          durationSec: res.duration,
          modelId: 'piano-roll',
          origin: options.origin ?? 'panel'
        })
        let placed: Record<string, unknown> | null = null
        if (options.place) {
          const fps = Math.max(1, useEditor.getState().project.fps)
          const startFrame = options.startFrame ?? (options.origin === 'agent' ? 0 : playheadOf(useEditor.getState()))
          // AI 放的：伸出画面就收（余音截短、按小节收尾），短了不循环；用户自己放的原样
          placed = await importAndPlaceAudio(written.path, fps, { startFrame, ...(options.volume !== undefined ? { volume: options.volume } : {}) }, '配乐', 'music', { fit: options.origin === 'agent' ? 'shrink' : 'none' })
        }
        const warnings = [
          ...res.fallbacks,
          ...res.silent.map((s) => `「${s.track}」有 ${s.count} 个音在它的音色上发不出声`),
          ...(res.peakDb > -0.5 ? [`混音峰值 ${res.peakDb} dBFS，已经压到 -1 dB 以内；想要更干净就把几条轨道的音量调小一点`] : [])
        ]
        // 用到了要求署名的音色库（CC BY）：发布作品时要写上，渲染完就说清楚
        const creditNote = res.credits.length ? `。用到的音色库要求署名，发布时在简介或片尾写上：${res.credits.join('；')}` : ''
        const message = `已渲染《${title}》（${res.duration.toFixed(1)} 秒）进「AI 音乐」曲库${placed ? (placed.ok === false ? `；放到时间线失败：${String(placed.message ?? '')}` : '，并放到了时间线的配乐轨') : ''}${creditNote}`
        set({ message: [message, ...warnings].join('；') })
        storeAction('pianoRoll', 'render', { title, 秒: Math.round(res.duration), 峰值: res.peakDb, 响度: res.lufs, 复用: written.reused, 放到时间线: Boolean(placed && placed.ok !== false) })
        return {
          ok: true,
          message,
          path: written.path,
          时长秒: Math.round(res.duration * 100) / 100,
          峰值dBFS: res.peakDb,
          最大瞬时响度LUFS: res.lufs,
          曲库: libraryTrack.title,
          ...(placed ? { 时间线: placed } : {}),
          ...(warnings.length ? { 提醒: warnings } : {}),
          ...(res.credits.length ? { 需要署名: res.credits } : {})
        }
      } catch (error) {
        storeFail('pianoRoll', 'render', error)
        const message = `渲染失败：${error instanceof Error ? error.message : String(error)}`
        set({ message })
        return { ok: false, message }
      } finally {
        set({ busy: '' })
      }
    },

    host: (songId = get().activeId) => {
      const locked = (): RollSong => get().songs.find((s) => s.id === songId) ?? current()
      const isActive = (): boolean => songId === get().activeId
      return {
        song: locked,
        commit: (label, next) => get().applyTo(songId, label, next),
        // 选区只属于当前曲子：用户切去看别的曲子时，对 AI 来说就是「没选中」
        selection: () => (isActive() && get().selection.length ? { trackId: get().trackId, noteIds: get().selection } : { trackId: null, noteIds: [] }),
        instruments: (query) => instrumentCatalog(query),
        resolveInstrument: (text, drums) => resolveInstrumentText(text, drums),
        instrumentName,
        silentPitches,
        render: (options) => get().renderToLibrary({ ...options, origin: 'agent', songId }),
        transport: async (action, fromBeat) => {
          if (!isActive()) return '当前已切换曲子，未改变播放状态'
          if (action === 'stop') {
            get().stop()
            return '已停止'
          }
          await get().play(fromBeat ?? 0)
          return get().playing ? '已开始播放（用户能听到）' : `没播起来：${get().message}`
        }
      }
    }
  }
})

/** 当前曲子（组件外面用） */
export function activeSong(): RollSong {
  const s = usePianoRoll.getState()
  return s.songs.find((x) => x.id === s.activeId) ?? s.songs[0]
}

/**
 * 自动化测试入口：只有浏览器处在自动化控制下（带 --enable-automation 启动，navigator.webdriver 为真）才挂。
 * 端到端自检用它不经过模型、直接在真实的 store / 音色库 / 渲染链上跑一遍编曲工具。平时启动不会有这个对象。
 */
if (typeof navigator !== 'undefined' && navigator.webdriver) {
  ; (window as unknown as Record<string, unknown>).__kbPianoRoll = {
    state: () => usePianoRoll.getState(),
    runTool: async (name: string, args: unknown) => JSON.parse((await runRollTool(usePianoRoll.getState().host(), name, JSON.stringify(args ?? {}))).content) as unknown,
    /** 重新扫资产目录「音色库」（测试临时拷进一个 sf2 / sf3 之后用） */
    refreshBanks: () => ensureBankList(true),
    banks: () => useSoundFonts.getState().banks,
    /** 音色库 store（下载 / 隐藏 / 恢复的自检用） */
    soundfonts: () => useSoundFonts.getState(),
    /**
     * 同一首渲两遍，逐样本比：最大浮点差、16 位量化后差几级、有多少个样本不一样；顺带报峰值 / 响度 / 时长。
     * （WebAudio 在混音节点上累加各路输入的顺序不固定，浮点误差会让个别样本差一个量化级 —— 这里把它量出来）
     */
    renderCheck: async () => {
      const song = activeSong()
      const a = await renderSong(song)
      const b = await renderSong(song)
      let maxDiff = 0
      let lsb = 0
      let mismatches = 0
      let peak = 0
      const n = Math.min(a.l.length, b.l.length)
      for (let i = 0; i < n; i += 1) {
        maxDiff = Math.max(maxDiff, Math.abs(a.l[i] - b.l[i]), Math.abs(a.r[i] - b.r[i]))
        const ql = Math.abs(Math.round(a.l[i] * 32767) - Math.round(b.l[i] * 32767))
        const qr = Math.abs(Math.round(a.r[i] * 32767) - Math.round(b.r[i] * 32767))
        if (ql || qr) mismatches += 1
        lsb = Math.max(lsb, ql, qr)
        peak = Math.max(peak, Math.abs(a.l[i]), Math.abs(a.r[i]))
      }
      return { sameLength: a.l.length === b.l.length, exact: maxDiff === 0, maxDiff, lsb, mismatches, frames: a.l.length, peak, lufs: a.lufs, rawPeakDb: a.peakDb, duration: a.duration }
    },
    /**
     * 循环段渲染的接缝：前 4 小节当循环区渲一遍，看回绕那一步（最后一个样本 → 第一个样本）是不是和段内的相邻样本一样平滑、
     * 结尾有没有被淡出（以前末尾 10ms 淡出 → 每次回绕凹一下）、长度是不是正好整小节。
     */
    loopCheck: async () => {
      const song = activeSong()
      const bpb = beatsPerBar(song)
      const end = Math.min(songBars(song), 4) * bpb
      const res = await renderSong({ ...song, loop: { on: true, start: 0, end } }, { range: 'loop' })
      const n = res.l.length
      const steps: number[] = []
      for (let i = 1; i < n; i += 1) steps.push(Math.abs(res.l[i] - res.l[i - 1]))
      steps.sort((x, y) => x - y)
      const rms = (a: number, b: number): number => {
        let s = 0
        for (let i = a; i < b; i += 1) s += res.l[i] * res.l[i] + res.r[i] * res.r[i]
        return Math.sqrt(s / (2 * Math.max(1, b - a)))
      }
      return {
        frames: n,
        expected: Math.round(end * (60 / song.bpm) * 48000),
        seam: Math.max(Math.abs(res.l[0] - res.l[n - 1]), Math.abs(res.r[0] - res.r[n - 1])),
        p999: steps[Math.floor(steps.length * 0.999)] ?? 0,
        last5ms: rms(n - 240, n),
        before50ms: rms(n - 2640, n - 240),
        first5ms: rms(0, 240)
      }
    },
    /**
     * 互斥组：拿一个内存里现拼的小音色库（440Hz 正弦，全部区域同一个互斥组）走真实的离线发声链。
     * - 键 64 有左右两个声部（立体声对）：两边都要响（同一次按键的声部互不相掐）；
     * - 键 60（只在左声道）按住，0.3 秒后键 62（只在右声道）按下：左边应该被很快掐掉，右边照响。
     */
    exclusiveCheck: async () => {
      const frames = 48000
      const pcm = new Int16Array(frames + 46)
      for (let i = 0; i < frames; i += 1) pcm[i] = Math.round(Math.sin((2 * Math.PI * 440 * i) / 48000) * 16000)
      const tc = (sec: number): number => Math.round(1200 * Math.log2(sec))
      const zone = (key: number, pan: number): SfInstrument['zones'][number] => ({
        keyLo: key,
        keyHi: key,
        velLo: 0,
        velHi: 127,
        gens: new Map([[G.sampleModes, 1], [G.overridingRootKey, 69], [G.pan, pan], [G.exclusiveClass, 1], [G.releaseVolEnv, tc(0.03)]]),
        sample: 0
      })
      const font: SoundFont = {
        name: 'exclusive-check',
        kind: 'sf2',
        info: {},
        presets: [{ name: 'x', bank: 0, program: 0, global: new Map(), globalMods: [], zones: [{ keyLo: 0, keyHi: 127, velLo: 0, velHi: 127, gens: new Map(), instrument: 0 }] }],
        instruments: [{ index: 0, name: 'x', global: new Map(), globalMods: [], zones: [zone(64, -500), zone(64, 500), zone(60, -500), zone(62, 500)] }],
        samples: [{ index: 0, name: 'sine', rate: 48000, originalPitch: 69, pitchCorrection: 0, type: 1, link: 0, compressed: false, start: 0, end: frames, loopStart: 0, loopEnd: frames, playable: true }],
        pcm,
        bytes: new Uint8Array(0)
      }
      const res = await renderSoundFontNotes(font, font.presets[0], [
        { key: 64, vel: 110, start: 0, dur: 0.25 },
        { key: 60, vel: 110, start: 0.5, dur: 1 },
        { key: 62, vel: 110, start: 0.8, dur: 0.5 }
      ], { reverb: 0, normalize: false })
      const rms = (ch: Float32Array, a: number, b: number): number => {
        let s = 0
        const from = Math.round(a * 48000)
        const to = Math.min(ch.length, Math.round(b * 48000))
        for (let i = from; i < to; i += 1) s += ch[i] * ch[i]
        return Math.sqrt(s / Math.max(1, to - from))
      }
      return {
        pairLeft: rms(res.l, 0.05, 0.2),
        pairRight: rms(res.r, 0.05, 0.2),
        heldLeftBefore: rms(res.l, 0.6, 0.78),
        heldLeftAfter: rms(res.l, 0.9, 1.3),
        nextRight: rms(res.r, 0.9, 1.25)
      }
    }
  }
}
