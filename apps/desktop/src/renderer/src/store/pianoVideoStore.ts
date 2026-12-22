/**
 * AI 音乐窗口「视频扒谱」页的状态：选视频 → 自动标定 → 逐帧识别（实时预览）→ 标左右手 → 打开到钢琴卷帘 / 导出 MIDI。
 *
 * 识别在主进程的 worker 线程里跑（main/pianoVideoService.ts）。进度在这里订阅（不放在组件里）：
 * 识别中途切到别的页签、组件卸载了，进度和定稿的音照样收着，切回来接着看。
 *
 * 最近一次的视频、标定、识别结果和左右手标记存在本机（kb.pianovideo.v1），重开软件还在。
 */
import { create } from 'zustand'
import { needsPianoCalibration } from '../../../shared/pianoVideo'
import type {
  PianoVideoAudioInfo,
  PianoVideoCalibration,
  PianoVideoNote,
  PianoVideoProgress
} from '../../../shared/pianoVideo'
import { grantMedia } from '../lib/mediaGrant'
import { writeMidi } from '../lib/music/midi'
import { buildSong, carryHands, packTimes, unpackTimes, type PackedTimes, type PvHand, type PvNote } from '../lib/pianoVideo'
import { persistRead, persistWrite, storeAction, storeFail, storeNoop } from '../lib/storeLog'
import { useMusic } from './musicStore'
import { usePianoRoll } from './pianoRollStore'

export type PvPhase = 'empty' | 'calibrating' | 'ready' | 'scanning' | 'done'

/** 识别中最近一帧的实时检测（卷帘坐标，扁平 [midi, 下沿, 上沿, …]） */
export type PvLive = { frame: number; time: number; scroll: number; live: number[] }

export type PvResult = {
  /**
   * 这次识别用的标定（含音轨修正过的八度）。画面上的音符框按它投影 ——
   * 识别完之后再改判定线 / 阈值只影响下一次识别，已有结果的框不能跟着跑。
   */
  cal: PianoVideoCalibration
  frameTimes: number[]
  scroll: number[]
  audio: PianoVideoAudioInfo
  registered: number
  hidden?: number
  pxPerSec: number
  ms: number
}

/** 可以在界面上手改的标定项 */
export type PvCalibrationPatch = Partial<Pick<PianoVideoCalibration, 'hitY' | 'scanTop' | 'scanBottom' | 'brightness' | 'saturation'>>

type PvState = {
  path: string
  /** 文件名（不含扩展名），也是导出的曲名 */
  name: string
  phase: PvPhase
  jobId: string
  progress: { phase: PianoVideoProgress['phase']; done: number; total: number; message: string } | null
  message: string
  calibration: PianoVideoCalibration | null
  /** 标定改过之后、还没重新识别：结果仍然是旧标定的 */
  dirty: boolean
  useAudio: boolean
  useSustain: boolean
  live: PvLive | null
  /** 识别中途已经定稿的音（还没换算秒数） */
  liveNotes: PianoVideoNote[]
  result: PvResult | null
  notes: PvNote[]
  /** 选中的音（id） */
  selected: number[]
  /** 自动分手的分界音：低于它算左手 */
  splitMidi: number

  pickVideo: () => Promise<void>
  /** 拖进来的视频走这里（先放行给 kb-media，再标定） */
  openVideo: (path: string) => Promise<void>
  calibrate: () => Promise<void>
  patchCalibration: (patch: PvCalibrationPatch) => void
  shiftOctave: (delta: number) => void
  setUseAudio: (on: boolean) => void
  setUseSustain: (on: boolean) => void
  transcribe: () => Promise<void>
  cancel: () => void
  setSelection: (ids: number[]) => void
  /** 给选中的音（或传进来的音）标手；hand = null 清除标记 */
  markHand: (hand: PvHand | null, ids?: number[]) => void
  undoHands: () => void
  redoHands: () => void
  canUndoHands: boolean
  canRedoHands: boolean
  setSplitMidi: (midi: number) => void
  /** 按分界音分手：有选中的只分选中的，没有就分全部 */
  autoSplit: () => void
  openInPianoRoll: () => void
  exportMidi: () => Promise<void>
}

const STORAGE_KEY = 'kb.pianovideo.v1'
/** 存档超过这个大小就不存识别结果了（只存视频和标定），免得挤占别的页面的本地存储 */
const PERSIST_MAX_CHARS = 3_000_000

type PersistShape = {
  dirty?: boolean
  path: string
  name: string
  calibration: PianoVideoCalibration | null
  useAudio: boolean
  useSustain?: boolean
  splitMidi: number
  result: (Omit<PvResult, 'frameTimes'> & { frameTimes: PackedTimes }) | null
  notes: PvNote[]
}

function baseName(path: string): string {
  const file = path.split(/[\\/]/).pop() ?? path
  return file.replace(/\.[^.]+$/, '') || '视频扒谱'
}

function loadPersist(): Partial<PersistShape> | null {
  const saved = persistRead<Partial<PersistShape> | null>('pianoVideo', STORAGE_KEY, null)
  if (!saved || typeof saved !== 'object') return null
  return saved
}

const saved = loadPersist()
const savedResult: PvResult | null =
  saved?.result && Array.isArray(saved.result.scroll) && saved.result.cal && Array.isArray(saved.result.cal.lanes)
    ? { ...saved.result, frameTimes: unpackTimes(saved.result.frameTimes) }
    : null
const savedNotes: PvNote[] = Array.isArray(saved?.notes) ? saved.notes.filter((n) => n && Number.isFinite(n.midi) && Number.isFinite(n.rollStart)) : []
const savedPhase: PvPhase = saved?.calibration ? (savedResult && savedNotes.length ? 'done' : 'ready') : 'empty'
// 上次的视频要重新放行给 kb-media 才能播（放行只在本次运行有效）
if (saved?.path) void grantMedia([saved.path])

let unsubscribe: (() => void) | null = null
let persistTimer: number | null = null

const r2 = (v: number): number => Math.round(v * 100) / 100

export const usePianoVideo = create<PvState>((set, get) => {
  let opening = 0
  // 取消可能和识别结果同时到达。用户已点取消时，晚到的结果不能替换旧谱。
  let cancelledId = ''
  const past: Array<Array<PvHand | null>> = []
  const future: Array<Array<PvHand | null>> = []
  const clearHandsHistory = (): void => {
    past.length = 0
    future.length = 0
    set({ canUndoHands: false, canRedoHands: false })
  }
  const persistNow = (): void => {
    if (persistTimer !== null) {
      window.clearTimeout(persistTimer)
      persistTimer = null
    }
    const s = get()
    const body: PersistShape = {
      dirty: s.dirty,
      path: s.path,
      name: s.name,
      calibration: s.calibration,
      useAudio: s.useAudio,
      useSustain: s.useSustain,
      splitMidi: s.splitMidi,
      result: s.result ? { ...s.result, frameTimes: packTimes(s.result.frameTimes), scroll: s.result.scroll.map(r2) } : null,
      notes: s.result ? s.notes : []
    }
    let text = JSON.stringify(body)
    const tooLarge = text.length > PERSIST_MAX_CHARS
    if (tooLarge) {
      text = JSON.stringify({ ...body, result: null, notes: [] })
      storeNoop('pianoVideo', 'persist', '识别结果太大，只存视频和标定', { 字符数: text.length })
    }
    if (!persistWrite('pianoVideo', STORAGE_KEY, text)) {
      set({ message: '本地存储空间不足，结果未保存，请先导出 MIDI 备份' })
    } else if (s.result && tooLarge) {
      set({ message: '识别结果过大，重启后只保留标定，请先导出 MIDI 或打开到钢琴卷帘' })
    }
  }
  const persistSoon = (): void => {
    if (persistTimer !== null) return
    persistTimer = window.setTimeout(persistNow, 400)
  }
  if (typeof window !== 'undefined') window.addEventListener('beforeunload', persistNow)

  const commitHands = (notes: PvNote[], message: string): void => {
    if (get().jobId) return
    const old = get().notes
    if (!notes.some((n, i) => n.hand !== old[i].hand)) {
      set({ message: '左右手标记没有变化' })
      return
    }
    past.push(old.map((n) => n.hand))
    if (past.length > 50) past.shift()
    future.length = 0
    set({ notes, message, canUndoHands: true, canRedoHands: false })
    persistSoon()
  }
  const restoreHands = (redo: boolean): void => {
    if (get().jobId) return
    const hands = (redo ? future : past).pop()
    if (!hands) return
    const notes = get().notes
    const dest = redo ? past : future
    dest.push(notes.map((n) => n.hand))
    set({
      notes: notes.map((n, i) => ({ ...n, hand: hands[i] })),
      message: redo ? '已重做左右手标记' : '已撤销左右手标记',
      canUndoHands: past.length > 0,
      canRedoHands: future.length > 0
    })
    persistSoon()
  }

  /** 进度在 store 里订阅：组件卸载了也照样收（识别中切到别的页签） */
  const ensureProgress = (): void => {
    if (unsubscribe) return
    unsubscribe = window.desktop.onPianoVideoProgress((p) => {
      const s = get()
      if (!s.jobId || p.jobId !== s.jobId || p.jobId === cancelledId) return
      const patch: Partial<PvState> = { progress: { phase: p.phase, done: p.done, total: p.total, message: p.message } }
      if (p.phase === 'scan' && p.frame !== undefined && p.time !== undefined && p.scroll !== undefined) {
        patch.live = { frame: p.frame, time: p.time, scroll: p.scroll, live: p.live ?? [] }
        if (p.notes?.length) patch.liveNotes = [...s.liveNotes, ...p.notes]
      }
      set(patch)
    })
  }

  const newJobId = (kind: string): string => `pv-${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`

  /** 已经标过左右手时，换视频 / 重新标定会把它们清掉：先问一句 */
  const confirmDropMarks = (action: string): boolean => {
    const marked = get().notes.filter((n) => n.hand).length
    if (!marked) return true
    return window.confirm(`${action}会清掉现在的识别结果和 ${marked} 个音的左右手标记（想留着先「导出 MIDI」或「打开到钢琴卷帘」）。继续？`)
  }

  return {
    path: saved?.path ?? '',
    name: saved?.name ?? '',
    phase: savedPhase,
    jobId: '',
    progress: null,
    message: '',
    calibration: saved?.calibration ?? null,
    dirty: Boolean(savedPhase === 'done' && saved?.dirty),
    canUndoHands: false,
    canRedoHands: false,
    undoHands: () => restoreHands(false),
    redoHands: () => restoreHands(true),
    useAudio: saved?.useAudio ?? true,
    useSustain: saved?.useSustain === true && savedNotes.some(n => (n.sustainEnd ?? 0) > n.end),
    live: null,
    liveNotes: [],
    result: savedPhase === 'done' ? savedResult : null,
    notes: savedPhase === 'done' ? savedNotes : [],
    selected: [],
    splitMidi: Number.isFinite(saved?.splitMidi) ? (saved?.splitMidi as number) : 60,

    pickVideo: async () => {
      if (get().jobId) {
        storeNoop('pianoVideo', 'pickVideo', '正在标定 / 识别')
        return
      }
      const picked = await window.desktop.pickPath({
        type: 'file',
        title: '选一条钢琴卷帘视频（音符往下落到键盘上的那种）',
        filters: [{ name: '视频', extensions: ['mp4', 'mov', 'mkv', 'webm', 'm4v', 'avi'] }]
      })
      if (picked) await get().openVideo(picked)
    },

    openVideo: async (path) => {
      if (get().jobId) {
        storeNoop('pianoVideo', 'openVideo', '正在标定 / 识别')
        return
      }
      if (!confirmDropMarks('换视频')) return
      const request = ++opening
      await grantMedia([path])
      if (request !== opening || get().jobId) return
      clearHandsHistory()
      set({
        path,
        name: baseName(path),
        useSustain: false,
        calibration: null,
        result: null,
        notes: [],
        liveNotes: [],
        live: null,
        selected: [],
        dirty: false,
        phase: 'empty',
        message: ''
      })
      storeAction('pianoVideo', 'openVideo', { path })
      persistSoon()
      await get().calibrate()
    },

    calibrate: async () => {
      const { path, jobId } = get()
      if (!path || jobId) return
      if (get().calibration && !confirmDropMarks('重新标定')) return
      ensureProgress()
      const id = newJobId('cal')
      set({ jobId: id, phase: 'calibrating', progress: { phase: 'calibrate', done: 0, total: 1, message: '抽帧看键盘' }, message: '' })
      try {
        const response = await window.desktop.pianoVideoCalibrate({ jobId: id, path })
        const res = cancelledId === id ? { ok: false, cancelled: true, message: '已取消' } as const : response
        if (!res.ok) {
          // 重新标定失败 / 取消：旧的标定和结果都还在，回到原来的状态
          set({ phase: get().result ? 'done' : get().calibration ? 'ready' : 'empty', message: res.cancelled ? '已取消标定' : `标定失败：${res.message}` })
          return
        }
        const cal = res.calibration
        clearHandsHistory()
        set({
          calibration: cal,
          phase: 'ready',
          result: null,
          notes: [],
          liveNotes: [],
          live: null,
          selected: [],
          dirty: false,
          message: `认出 ${cal.lanes.length} 个琴键（${cal.blackKeys === 36 ? '完整 88 键' : `${cal.blackKeys} 个黑键`}），判定线 y=${cal.hitY}。检查画面上的线和键名对不对，然后点「开始识别」${cal.warnings.length ? `。注意：${cal.warnings.join('；')}` : ''}`
        })
        storeAction('pianoVideo', 'calibrated', { 车道: cal.lanes.length, 黑键: cal.blackKeys, 判定线: cal.hitY, 毫秒: res.ms })
        persistSoon()
      } catch (error) {
        storeFail('pianoVideo', 'calibrate', error, { path })
        set({ phase: get().result ? 'done' : get().calibration ? 'ready' : 'empty', message: cancelledId === id ? '已取消标定' : `标定失败：${error instanceof Error ? error.message : String(error)}` })
      } finally {
        cancelledId = ''
        set({ jobId: '', progress: null })
      }
    },

    patchCalibration: (patch) => {
      const cal = get().calibration
      if (!cal || get().jobId) return
      const next = { ...cal }
      if (patch.hitY !== undefined) {
        // 挪判定线时采样区跟着平移，闪光留白的高度不变
        const gap = cal.hitY - cal.scanBottom
        next.hitY = Math.round(Math.min(cal.height - 2, Math.max(40, patch.hitY)))
        next.scanTop = Math.min(next.scanTop, next.hitY - 20)
        next.scanBottom = Math.min(next.hitY, Math.max(next.scanTop + 20, next.hitY - gap))
      }
      if (patch.scanTop !== undefined) next.scanTop = Math.round(Math.min(next.scanBottom - 20, Math.max(0, patch.scanTop)))
      if (patch.scanBottom !== undefined) next.scanBottom = Math.round(Math.min(next.hitY, Math.max(next.scanTop + 20, patch.scanBottom)))
      if (patch.brightness !== undefined) next.brightness = Math.round(Math.min(250, Math.max(20, patch.brightness)))
      if (patch.saturation !== undefined) next.saturation = Math.round(Math.min(95, Math.max(0, patch.saturation)))
      set({ calibration: next, dirty: get().phase === 'done' })
      persistSoon()
    },

    shiftOctave: (delta) => {
      const cal = get().calibration
      if (!cal || get().jobId || !delta) return
      const shift = Math.min(3, Math.max(-3, cal.octaveShift + delta))
      const d = shift - cal.octaveShift
      if (!d) return
      const lanes = cal.lanes.map((l) => ({ ...l, midi: l.midi + 12 * d }))
      if (lanes.some((l) => l.midi < 0 || l.midi > 127)) {
        set({ message: '再移就超出 MIDI 音域了' })
        return
      }
      // 已经识别过的音跟着一起移（左右手标记保留），不用重扫；结果自己的那份标定也要移，画面上的框才找得到车道
      const notes = get().notes.map((n) => ({ ...n, midi: Math.min(127, Math.max(0, n.midi + 12 * d)) }))
      const result = get().result
      const nextResult = result
        ? { ...result, cal: { ...result.cal, octaveShift: result.cal.octaveShift + d, lanes: result.cal.lanes.map((l) => ({ ...l, midi: l.midi + 12 * d })) } }
        : null
      set({ calibration: { ...cal, lanes, octaveShift: shift }, notes, result: nextResult, message: `整体移到 ${shift > 0 ? '+' : ''}${shift} 个八度` })
      storeAction('pianoVideo', 'shiftOctave', { shift })
      persistSoon()
    },

    setUseAudio: (on) => {
      set({ useAudio: on, dirty: get().phase === 'done' })
      persistSoon()
    },

    setUseSustain: (on) => {
      if (get().jobId || (on && !get().notes.some(n => (n.sustainEnd ?? 0) > n.end))) return
      set({ useSustain: on, message: on ? 'MIDI 试听、导出和转入卷帘将使用估算延音。原始音块保持不变' : '已恢复画面上的原始音长' })
      persistSoon()
    },

    transcribe: async () => {
      const { path, calibration, jobId, useAudio } = get()
      if (!path || !calibration || jobId) return
      ensureProgress()
      const id = newJobId('scan')
      const previous = get().result
      const keep = previous ? { result: previous, notes: get().notes, selected: get().selected } : null
      set({
        jobId: id,
        phase: 'scanning',
        progress: { phase: 'scan', done: 0, total: Math.max(1, calibration.frameCount), message: '开始逐帧识别' },
        live: null,
        liveNotes: [],
        selected: [],
        message: ''
      })
      try {
        // 沿用旧版错位的车道会让新版重扫仍然错音。重测键位，保留用户的采样范围和阈值。
        let scanCal = calibration
        if (needsPianoCalibration(calibration)) {
          const update = await window.desktop.pianoVideoCalibrate({ jobId: id, path })
          if (cancelledId === id || (!update.ok && update.cancelled)) {
            set({ phase: keep ? 'done' : 'ready', ...(keep ?? {}), message: '已取消识别' })
            return
          }
          if (!update.ok) throw new Error(`更新键位失败：${update.message}`)
          const next = update.calibration
          const shift = calibration.octaveShift
          const shifted = next.lanes.map(l => ({ ...l, midi: l.midi + 12 * shift }))
          const preserveOctave = shifted.every(l => l.midi >= 0 && l.midi <= 127)
          // 旧版默认阈值未做颜色适配。只有两个阈值仍是旧默认值时才采用新的自动测量。
          const autoColor = calibration.brightness === 160 && calibration.saturation === 35
          scanCal = {
            ...next,
            hitY: calibration.hitY,
            scanTop: calibration.scanTop,
            scanBottom: calibration.scanBottom,
            brightness: autoColor ? next.brightness : calibration.brightness,
            saturation: autoColor ? next.saturation : calibration.saturation,
            octaveShift: preserveOctave ? shift : 0,
            lanes: preserveOctave ? shifted : next.lanes
          }
          set({ calibration: scanCal, progress: { phase: 'scan', done: 0, total: next.frameCount, message: '键位已更新，开始逐帧识别' } })
        }
        const response = await window.desktop.pianoVideoTranscribe({ jobId: id, path, calibration: scanCal, useAudio })
        const res = cancelledId === id ? { ok: false, cancelled: true, message: '已取消' } as const : response
        if (!res.ok) {
          set({
            phase: keep ? 'done' : 'ready',
            calibration,
            ...(keep ?? { result: null, notes: [] }),
            message: res.cancelled ? '已取消识别' : `识别失败：${res.message}`
          })
          return
        }
        let cal = scanCal
        // 音轨把八度改了：车道也跟着改，画面上的键名和音符对得上
        if (res.audio.octaveApplied && res.audio.octaveVote) {
          const d = res.audio.octaveVote
          cal = { ...scanCal, octaveShift: scanCal.octaveShift + d, lanes: scanCal.lanes.map((l) => ({ ...l, midi: l.midi + 12 * d })) }
        }
        const notes: PvNote[] = res.notes.map((n) => ({ ...n, hand: null }))
        if (keep && !notes.length) {
          set({ ...keep, calibration, phase: 'done', live: null, liveNotes: [], message: '这次没有识别出音符，已保留上一次的结果和左右手标记' })
          return
        }
        const carried = keep ? carryHands(notes, keep.notes, { ...res, cal }, keep.result) : 0
        clearHandsHistory()
        set({
          calibration: cal,
          phase: 'done',
          dirty: false,
          useSustain: get().useSustain && notes.some(n => (n.sustainEnd ?? 0) > n.end),
          result: { cal, frameTimes: res.frameTimes, scroll: res.scroll, audio: res.audio, registered: res.registered, hidden: res.hidden, pxPerSec: res.pxPerSec, ms: res.ms },
          notes,
          liveNotes: [],
          live: null,
          message: `识别出 ${notes.length} 个音（${(res.ms / 1000).toFixed(1)} 秒）。${res.audio.message}。${carried ? `沿用了上一次 ${carried} 个音的左右手标记` : '点选 / 框选音符标左右手，或者用「按分界音分手」先粗分'
            }`
        })
        storeAction('pianoVideo', 'transcribed', { 音符: notes.length, 帧: res.frameTimes.length, 配准: res.registered, 毫秒: res.ms, 音轨: res.audio.message })
        persistSoon()
      } catch (error) {
        storeFail('pianoVideo', 'transcribe', error, { path })
        set({
          phase: keep ? 'done' : 'ready',
          calibration,
          ...(keep ?? {}),
          message: cancelledId === id ? '已取消识别' : `识别失败：${error instanceof Error ? error.message : String(error)}`
        })
      } finally {
        cancelledId = ''
        set({ jobId: '', progress: null, live: null, liveNotes: [] })
      }
    },

    cancel: () => {
      const id = get().jobId
      if (!id || cancelledId === id) return
      cancelledId = id
      void window.desktop.pianoVideoCancel(id).catch(() => undefined)
      set({ message: '正在取消…' })
    },

    setSelection: (ids) => set({ selected: ids }),

    markHand: (hand, ids) => {
      if (get().jobId) return
      const target = new Set(ids ?? get().selected)
      if (!target.size) {
        set({ message: '先点选或框选要标记的音符' })
        return
      }
      commitHands(get().notes.map((n) => (target.has(n.id) ? { ...n, hand } : n)), `已更新 ${target.size} 个音的左右手标记`)
      storeAction('pianoVideo', 'markHand', { hand: hand ?? '清除', 个数: target.size })
    },

    setSplitMidi: (midi) => {
      set({ splitMidi: Math.min(108, Math.max(21, Math.round(midi))) })
      persistSoon()
    },

    autoSplit: () => {
      const { notes, selected, splitMidi } = get()
      if (!notes.length || get().jobId) return
      const only = selected.length ? new Set(selected) : null
      let left = 0
      let right = 0
      const next = notes.map((n) => {
        if (only && !only.has(n.id)) return n
        const hand: PvHand = n.midi < splitMidi ? 'L' : 'R'
        if (hand === 'L') left += 1
        else right += 1
        return { ...n, hand }
      })
      commitHands(next, `${only ? '选中的音' : '全部音'}按分界音分好了：左手 ${left} 个、右手 ${right} 个`)
      storeAction('pianoVideo', 'autoSplit', { splitMidi, 范围: only ? '选中' : '全部', left, right })
    },

    openInPianoRoll: () => {
      const { notes, name, useSustain } = get()
      const song = buildSong(notes, name || '视频扒谱', useSustain)
      if (!song) {
        set({ message: '还没有识别出音符' })
        return
      }
      const roll = usePianoRoll.getState()
      roll.addSong(song)
      roll.selectSong(song.id)
      useMusic.getState().setTab('roll')
      storeAction('pianoVideo', 'openInPianoRoll', { 轨道: song.tracks.length, 音符: notes.length })
    },

    exportMidi: async () => {
      const { notes, name, useSustain } = get()
      const song = buildSong(notes, name || '视频扒谱', useSustain)
      if (!song) {
        set({ message: '还没有识别出音符' })
        return
      }
      try {
        const res = await window.desktop.pianoRollSaveMidi({ name: song.title, bytes: writeMidi(song) })
        if (res.ok || res.message !== '已取消') set({ message: res.message })
      } catch (error) {
        storeFail('pianoVideo', 'exportMidi', error)
        set({ message: `导出失败：${error instanceof Error ? error.message : String(error)}` })
      }
    }
  }
})
