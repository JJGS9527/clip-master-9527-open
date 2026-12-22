import { create } from 'zustand'
import {
  animCelItems,
  animCharacterInstances,
  animDurationSec,
  animExplodeInstance,
  animItemsToLocal,
  animUid,
  animWithCel as withCel,
  blankAnimDoc,
  motionAssetById,
  parseAnimDoc,
  transformAnimItem,
  type AnimBrush,
  type AnimCharacter,
  type AnimDoc,
  type AnimFrame,
  type AnimInstance,
  type AnimItem,
  type AnimLayer,
  type AnimMatrix,
  type AnimPart
} from '@kb/preview-engine'
import { getTimeline } from '@kb/project-schema'
import { persistRead, persistWrite, storeAction, storeNoop, trackedSet } from '../lib/storeLog'
import { animDocPlace, animDocToAssetOnDisk, saveAnimDocToDisk } from '../lib/animDocs'
import { playheadOf, useEditor } from '../store'

/**
 * 「手绘动画」窗口的状态：窗口形态（隐藏 / 浮窗 / 停靠）、正在编辑的动画文档、工具设置、撤销栈。
 *
 * 文档是不可变数据：每改一笔就换一份新文档（只换改到的那张画 / 那一层，其余共享），
 * 撤销栈存的就是旧文档的引用，几十步撤销也不占多少内存。
 * AI 画布工具（lib/animTools.ts）改文档也走这里的 commit —— 和用户手画同一条路、同一个撤销栈。
 */

export type AnimTool = 'brush' | 'eraser' | 'fill' | 'select' | 'pan' | 'eyedrop'
export type AnimDockMode = 'hidden' | 'float' | 'docked'
export type AnimRect = { x: number; y: number; width: number; height: number }
export type AnimSelection = { frame: number; layerId: string; ids: string[] }
export type AnimOnion = { on: boolean; prev: number; next: number; opacity: number }

export const DEFAULT_SWATCHES = ['#111111', '#2b1b14', '#ffffff', '#e8c4a8', '#d94b4b', '#f2a33a', '#f5d547', '#5bb36a', '#3b82f6', '#8b5cf6', '#ec6fa3', '#9aa3ad']

type Prefs = {
  rect: AnimRect | null
  tool: AnimTool
  brush: AnimBrush
  color: string
  size: number
  alpha: number
  pressure: boolean
  stabilize: number
  eraserMode: 'stroke' | 'area'
  eraserSize: number
  fillGap: number
  fillAllLayers: boolean
  swatches: string[]
  onion: AnimOnion
}

const STORAGE_KEY = 'kb.animStudio.v1'
const HISTORY_MAX = 80

const savedPrefs = persistRead<Partial<Prefs> | null>('animStudio', STORAGE_KEY, null)

type AnimStudioState = Prefs & {
  mode: AnimDockMode
  /** 正在编辑的文档（唯一真相） */
  doc: AnimDoc
  /** 每改一次 +1（画面重画、缩略图失效用） */
  rev: number
  /** 当前帧序号 / 当前图层 */
  frame: number
  layerId: string
  /** 这份文档存过盘没有（存过 = doc.id；自动保存只对存过的生效） */
  savedId: string | null
  dirty: boolean
  past: AnimDoc[]
  future: AnimDoc[]
  playing: boolean
  /** 播放中的当前拍（不进日志、不进撤销栈；帧条跟着它高亮） */
  playTick: number
  selection: AnimSelection | null
  status: string

  setPlayTick: (tick: number) => void
  openFloat: (rect: AnimRect) => void
  dock: () => void
  hide: () => void
  setRect: (rect: AnimRect) => void
  setPrefs: (patch: Partial<Prefs>) => void
  setOnion: (patch: Partial<AnimOnion>) => void
  addSwatch: (color: string) => void
  setStatus: (status: string) => void

  /** 改文档的唯一入口：进撤销栈、标脏、安排自动保存 */
  commit: (next: AnimDoc, label: string) => void
  undo: () => void
  redo: () => void
  setFrame: (index: number) => void
  setLayer: (id: string) => void
  newDoc: (options?: { width?: number; height?: number; name?: string }) => void
  openDoc: (doc: AnimDoc) => void

  /** 往某张画某层加内容（默认当前帧、当前层） */
  addItems: (items: AnimItem[], target?: { frame?: number; layerId?: string }, label?: string) => { ok: boolean; message: string }
  removeItems: (ids: string[], target?: { frame?: number; layerId?: string }) => number
  /** 改某张画某层的全部内容 */
  editCel: (fn: (items: AnimItem[]) => AnimItem[], target?: { frame?: number; layerId?: string }, label?: string) => { ok: boolean; message: string }

  insertFrame: (after: number, mode: 'blank' | 'duplicate', hold?: number) => number
  setFrameNote: (index: number, note: string) => void
  /**
   * 按分镜铺帧：每一镜一张画（停拍 = 这一镜的长度，带分镜备注）。template = 每张画先复制哪一帧的内容
   * （角色、背景摆好的那张），不给 = 空白；replace = 换掉现有的所有帧，否则接在最后
   */
  layoutShots: (shots: Array<{ hold: number; note?: string }>, opts?: { template?: number; replace?: boolean }) => { first: number; count: number }
  deleteFrame: (index: number) => void
  moveFrame: (from: number, to: number) => void
  setHold: (index: number, hold: number) => void

  addLayer: (name?: string, shared?: boolean) => string
  deleteLayer: (id: string) => { ok: boolean; message: string }
  patchLayer: (id: string, patch: Partial<Pick<AnimLayer, 'name' | 'visible' | 'locked' | 'opacity'>>) => void
  moveLayer: (id: string, delta: number) => void
  setLayerShared: (id: string, shared: boolean) => void

  patchDoc: (patch: Partial<Pick<AnimDoc, 'name' | 'fps' | 'bg' | 'loop' | 'boil' | 'tracks' | 'camera' | 'audio'>>, label?: string) => void
  resizeDoc: (width: number, height: number, scaleContent: boolean) => void

  /**
   * 把某格里的几项存成部件的一个变体（anchor = 部件原点，旋转 / 缩放绕它；同名变体覆盖）。
   * replace = 把这几项原地换成一个部件实例（画面不变）
   */
  savePart: (opts: {
    ids: string[]
    frame?: number
    layerId?: string
    part?: string
    name?: string
    kind?: string
    character?: string
    variant?: string
    anchor: [number, number]
    replace?: boolean
  }) => { ok: boolean; message: string; partId?: string; instanceId?: string }
  placePart: (opts: { part: string; variant?: string; x: number; y: number; r?: number; s?: number; fx?: boolean; g?: string; frame?: number; layerId?: string }) => {
    ok: boolean
    message: string
    id?: string
  }
  /** 部件实例拆回普通笔迹（之后可以擦改、重画，再存回部件） */
  explodeInstances: (ids: string[], target?: { frame?: number; layerId?: string }) => number
  /** 删部件（连同画里所有用到它的实例、角色站姿里的位置、表演轨） */
  deletePart: (partId: string) => { ok: boolean; message: string }
  patchPart: (partId: string, patch: { name?: string; kind?: string; character?: string }) => void
  deleteVariant: (partId: string, variant: string) => { ok: boolean; message: string }
  /** 从别的动画 / 内置角色导入部件和角色（同 id 的已经有了就跳过） */
  importParts: (from: { parts: AnimPart[]; characters?: AnimCharacter[] }, label?: string) => { added: number; skipped: number; characters: number }
  placeCharacter: (opts: { character: string; x: number; y: number; scale?: number; flip?: boolean; frame?: number; layerId?: string }) => {
    ok: boolean
    message: string
    ids?: string[]
  }

  setSelection: (selection: AnimSelection | null) => void
  transformSelection: (m: AnimMatrix, label?: string) => void
  deleteSelection: () => void
  recolorSelection: (color: string) => void

  setPlaying: (playing: boolean) => void
  save: (options?: { asNew?: boolean; asAsset?: boolean; quiet?: boolean; name?: string }) => Promise<{ ok: boolean; message: string; id?: string }>
  promoteToAsset: () => Promise<{ ok: boolean; message: string }>
  placeOnTimeline: (options?: { atSec?: number }) => Promise<{ ok: boolean; message: string; clipId?: string }>
}

/** 跟工程画幅走：长边 1920 */
function projectSizedDoc(name?: string): AnimDoc {
  const project = useEditor.getState().project
  const w = Math.max(1, project.width)
  const h = Math.max(1, project.height)
  const even = (n: number): number => Math.max(64, Math.round(n / 2) * 2)
  const size = w >= h ? { width: 1920, height: even((1920 * h) / w) } : { width: even((1920 * w) / h), height: 1920 }
  return blankAnimDoc(size.width, size.height, name)
}

/** 默认画在哪层：叫「线稿」的那层，没有就最上面一个非共用层 */
function defaultLayer(doc: AnimDoc): string {
  const line = doc.layers.find((l) => l.name === '线稿' && !l.locked)
  if (line) return line.id
  const free = [...doc.layers].reverse().find((l) => !l.shared && !l.locked)
  return (free ?? doc.layers[doc.layers.length - 1]).id
}

function freshAnimId(): string {
  for (let i = 0; i < 40; i += 1) {
    const id = `anim-${animUid('')}`
    if (!motionAssetById(id)) return id
  }
  return `anim-${Date.now().toString(36)}`
}

function prefsOf(state: AnimStudioState): Prefs {
  const { rect, tool, brush, color, size, alpha, pressure, stabilize, eraserMode, eraserSize, fillGap, fillAllLayers, swatches, onion } = state
  return { rect, tool, brush, color, size, alpha, pressure, stabilize, eraserMode, eraserSize, fillGap, fillAllLayers, swatches, onion }
}

let autosaveTimer: number | null = null

export const useAnimStudio = create<AnimStudioState>((rawSet, get) => {
  const set = trackedSet<AnimStudioState>('animStudio', rawSet, get)
  const persist = (): void => {
    persistWrite('animStudio', STORAGE_KEY, JSON.stringify({ ...prefsOf(get()), mode: get().mode }))
  }
  const initial = projectSizedDoc()

  const scheduleAutosave = (): void => {
    if (autosaveTimer !== null) window.clearTimeout(autosaveTimer)
    autosaveTimer = null
    const state = get()
    if (!state.savedId || state.savedId !== state.doc.id) return
    autosaveTimer = window.setTimeout(() => {
      autosaveTimer = null
      if (get().dirty) void get().save({ quiet: true })
    }, 2500)
  }

  /** 撤销 / 删帧 / 删层之后，当前帧和当前层要落在还存在的地方 */
  const fixCursor = (): void => {
    const { doc, frame, layerId, selection } = get()
    const nextFrame = Math.min(Math.max(0, frame), doc.frames.length - 1)
    const nextLayer = doc.layers.some((l) => l.id === layerId) ? layerId : defaultLayer(doc)
    const keepSel = selection && selection.frame === nextFrame && selection.layerId === nextLayer
    if (nextFrame !== frame || nextLayer !== layerId || (selection && !keepSel)) {
      set({ frame: nextFrame, layerId: nextLayer, selection: keepSel ? selection : null })
    }
  }

  const resolveTarget = (target?: { frame?: number; layerId?: string }): { frame: number; layer: AnimLayer } | { error: string } => {
    const { doc, frame, layerId } = get()
    const f = target?.frame ?? frame
    if (!doc.frames[f]) return { error: `没有第 ${f} 帧（共 ${doc.frames.length} 帧，从 0 数）` }
    const lid = target?.layerId ?? layerId
    const layer = doc.layers.find((l) => l.id === lid || l.name === lid)
    if (!layer) return { error: `没有图层「${lid}」` }
    if (layer.locked) return { error: `图层「${layer.name}」锁定了，先解锁` }
    return { frame: f, layer }
  }

  return {
    mode: 'hidden',
    rect: savedPrefs?.rect ?? null,
    tool: savedPrefs?.tool ?? 'brush',
    brush: savedPrefs?.brush ?? 'pen',
    color: savedPrefs?.color ?? '#111111',
    size: savedPrefs?.size ?? 6,
    alpha: savedPrefs?.alpha ?? 1,
    pressure: savedPrefs?.pressure ?? true,
    stabilize: savedPrefs?.stabilize ?? 0.35,
    eraserMode: savedPrefs?.eraserMode ?? 'stroke',
    eraserSize: savedPrefs?.eraserSize ?? 24,
    fillGap: savedPrefs?.fillGap ?? 3,
    fillAllLayers: savedPrefs?.fillAllLayers ?? true,
    swatches: savedPrefs?.swatches?.length ? savedPrefs.swatches : DEFAULT_SWATCHES,
    onion: { on: true, prev: 1, next: 0, opacity: 0.28, ...(savedPrefs?.onion ?? {}) },
    doc: initial,
    rev: 0,
    frame: 0,
    layerId: defaultLayer(initial),
    savedId: null,
    dirty: false,
    past: [],
    future: [],
    playing: false,
    playTick: 0,
    selection: null,
    status: '',

    // 播放时每拍都会改：直接 rawSet，不走日志包装
    setPlayTick: (tick) => {
      if (tick !== get().playTick) rawSet({ playTick: tick })
    },
    openFloat: (rect) => {
      set({ mode: 'float', rect })
      persist()
    },
    dock: () => {
      set({ mode: 'docked' })
      persist()
    },
    hide: () => {
      set({ mode: 'hidden', playing: false })
      persist()
    },
    setRect: (rect) => {
      set({ rect })
      persist()
    },
    setPrefs: (patch) => {
      set(patch)
      persist()
    },
    setOnion: (patch) => {
      set((s) => ({ onion: { ...s.onion, ...patch } }))
      persist()
    },
    addSwatch: (color) => {
      if (!/^#[0-9a-f]{6}$/i.test(color)) return
      set((s) => ({ swatches: [color, ...s.swatches.filter((c) => c.toLowerCase() !== color.toLowerCase())].slice(0, 18) }))
      persist()
    },
    setStatus: (status) => set({ status }),

    commit: (next, label) => {
      const prev = get().doc
      if (next === prev) return
      set((s) => ({ doc: next, past: [...s.past.slice(-(HISTORY_MAX - 1)), prev], future: [], dirty: true, rev: s.rev + 1 }))
      fixCursor()
      scheduleAutosave()
      if (label !== '画一笔' && label !== '擦除') storeAction('animStudio', label, { 帧数: next.frames.length })
    },
    undo: () => {
      const { past, doc } = get()
      const prev = past[past.length - 1]
      if (!prev) {
        storeNoop('animStudio', 'undo', '没有可撤销的')
        return
      }
      set((s) => ({ doc: prev, past: s.past.slice(0, -1), future: [doc, ...s.future].slice(0, HISTORY_MAX), dirty: true, rev: s.rev + 1, selection: null }))
      fixCursor()
      scheduleAutosave()
    },
    redo: () => {
      const { future, doc } = get()
      const next = future[0]
      if (!next) return
      set((s) => ({ doc: next, future: s.future.slice(1), past: [...s.past, doc].slice(-HISTORY_MAX), dirty: true, rev: s.rev + 1, selection: null }))
      fixCursor()
      scheduleAutosave()
    },
    setFrame: (index) => {
      const n = get().doc.frames.length
      const frame = Math.min(n - 1, Math.max(0, Math.round(index)))
      if (frame !== get().frame) set({ frame, selection: null })
    },
    setLayer: (id) => {
      if (get().doc.layers.some((l) => l.id === id) && id !== get().layerId) set({ layerId: id, selection: null })
    },
    newDoc: (options = {}) => {
      const doc = options.width && options.height ? blankAnimDoc(options.width, options.height, options.name) : projectSizedDoc(options.name)
      set({ doc, rev: get().rev + 1, frame: 0, layerId: defaultLayer(doc), savedId: null, dirty: false, past: [], future: [], selection: null, playing: false })
      storeAction('animStudio', 'newDoc', { 画布: `${doc.width}×${doc.height}` })
    },
    openDoc: (input) => {
      const parsed = parseAnimDoc(input)
      if (!parsed.ok) {
        set({ status: `打不开：${parsed.message}` })
        return
      }
      const doc = parsed.doc
      set({ doc, rev: get().rev + 1, frame: 0, layerId: defaultLayer(doc), savedId: animDocPlace(doc.id) ? doc.id : null, dirty: false, past: [], future: [], selection: null, playing: false })
      storeAction('animStudio', 'openDoc', { id: doc.id, 帧数: doc.frames.length })
    },

    addItems: (items, target, label = '画一笔') => {
      if (!items.length) return { ok: false, message: '没有要加的内容' }
      const t = resolveTarget(target)
      if ('error' in t) return { ok: false, message: t.error }
      const { doc } = get()
      const cur = animCelItems(doc, t.frame, t.layer)
      get().commit(withCel(doc, t.frame, t.layer.id, [...cur, ...items]), label)
      return { ok: true, message: `已加到第 ${t.frame} 帧「${t.layer.name}」` }
    },
    removeItems: (ids, target) => {
      const t = resolveTarget(target)
      if ('error' in t) return 0
      const { doc } = get()
      const drop = new Set(ids)
      const cur = animCelItems(doc, t.frame, t.layer)
      const next = cur.filter((item) => !drop.has(item.id))
      if (next.length === cur.length) return 0
      get().commit(withCel(doc, t.frame, t.layer.id, next), '擦除')
      return cur.length - next.length
    },
    editCel: (fn, target, label = '修改') => {
      const t = resolveTarget(target)
      if ('error' in t) return { ok: false, message: t.error }
      const { doc } = get()
      const cur = animCelItems(doc, t.frame, t.layer)
      const next = fn(cur)
      if (next === cur) return { ok: true, message: '没有变化' }
      get().commit(withCel(doc, t.frame, t.layer.id, next), label)
      return { ok: true, message: `已改第 ${t.frame} 帧「${t.layer.name}」` }
    },

    insertFrame: (after, mode, hold) => {
      const { doc } = get()
      const at = Math.min(doc.frames.length - 1, Math.max(-1, Math.round(after)))
      const src = doc.frames[Math.max(0, at)]
      const frame: AnimFrame =
        mode === 'duplicate' && src
          ? { id: animUid('F'), hold: hold ?? src.hold, cels: { ...src.cels } }
          : { id: animUid('F'), hold: Math.max(1, Math.round(hold ?? src?.hold ?? 2)), cels: {} }
      const frames = doc.frames.slice()
      frames.splice(at + 1, 0, frame)
      get().commit({ ...doc, frames }, mode === 'duplicate' ? '复制帧' : '新建帧')
      set({ frame: at + 1, selection: null })
      return at + 1
    },
    setFrameNote: (index, note) => {
      const { doc } = get()
      const f = doc.frames[index]
      const text = note.trim().slice(0, 300)
      if (!f || (f.note ?? '') === text) return
      const frames = doc.frames.slice()
      const { note: _old, ...rest } = f
      frames[index] = text ? { ...rest, note: text } : rest
      get().commit({ ...doc, frames }, '改分镜备注')
    },
    layoutShots: (shots, opts = {}) => {
      const { doc } = get()
      const src = opts.template !== undefined ? doc.frames[opts.template] : undefined
      const made: AnimFrame[] = shots.map((s) => ({
        id: animUid('F'),
        hold: Math.min(600, Math.max(1, Math.round(s.hold))),
        cels: src ? { ...src.cels } : {},
        ...(s.note?.trim() ? { note: s.note.trim().slice(0, 300) } : {})
      }))
      const frames = opts.replace ? made : [...doc.frames, ...made]
      const first = opts.replace ? 0 : doc.frames.length
      get().commit({ ...doc, frames }, '按分镜铺帧')
      set({ frame: first, selection: null })
      return { first, count: made.length }
    },
    deleteFrame: (index) => {
      const { doc } = get()
      if (!doc.frames[index]) return
      if (doc.frames.length === 1) {
        get().commit({ ...doc, frames: [{ ...doc.frames[0], cels: {} }] }, '清空帧')
        return
      }
      const frames = doc.frames.filter((_, i) => i !== index)
      get().commit({ ...doc, frames }, '删除帧')
      set({ frame: Math.min(index, frames.length - 1), selection: null })
    },
    moveFrame: (from, to) => {
      const { doc } = get()
      if (!doc.frames[from] || to < 0 || to >= doc.frames.length || from === to) return
      const frames = doc.frames.slice()
      const [moved] = frames.splice(from, 1)
      frames.splice(to, 0, moved)
      get().commit({ ...doc, frames }, '移动帧')
      set({ frame: to })
    },
    setHold: (index, hold) => {
      const { doc } = get()
      const f = doc.frames[index]
      const h = Math.min(600, Math.max(1, Math.round(hold)))
      if (!f || f.hold === h) return
      const frames = doc.frames.slice()
      frames[index] = { ...f, hold: h }
      get().commit({ ...doc, frames }, '改停帧')
    },

    addLayer: (name, shared = false) => {
      const { doc, layerId } = get()
      const layer: AnimLayer = { id: animUid('L'), name: (name ?? '').trim() || `图层 ${doc.layers.length + 1}`, visible: true, locked: false, opacity: 1, shared, items: [] }
      const at = doc.layers.findIndex((l) => l.id === layerId)
      const layers = doc.layers.slice()
      layers.splice(at < 0 ? layers.length : at + 1, 0, layer)
      get().commit({ ...doc, layers }, '新建图层')
      set({ layerId: layer.id, selection: null })
      return layer.id
    },
    deleteLayer: (id) => {
      const { doc } = get()
      if (doc.layers.length <= 1) return { ok: false, message: '至少要留一个图层' }
      const layer = doc.layers.find((l) => l.id === id)
      if (!layer) return { ok: false, message: '没有这个图层' }
      const frames = doc.frames.map((f) => {
        if (!f.cels[id]) return f
        const cels = { ...f.cels }
        delete cels[id]
        return { ...f, cels }
      })
      get().commit({ ...doc, layers: doc.layers.filter((l) => l.id !== id), frames }, '删除图层')
      return { ok: true, message: `已删除图层「${layer.name}」` }
    },
    patchLayer: (id, patch) => {
      const { doc } = get()
      if (!doc.layers.some((l) => l.id === id)) return
      get().commit({ ...doc, layers: doc.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) }, '改图层')
    },
    moveLayer: (id, delta) => {
      const { doc } = get()
      const i = doc.layers.findIndex((l) => l.id === id)
      const j = i + delta
      if (i < 0 || j < 0 || j >= doc.layers.length) return
      const layers = doc.layers.slice()
      const [moved] = layers.splice(i, 1)
      layers.splice(j, 0, moved)
      get().commit({ ...doc, layers }, '调整图层顺序')
    },
    setLayerShared: (id, shared) => {
      const { doc, frame } = get()
      const layer = doc.layers.find((l) => l.id === id)
      if (!layer || layer.shared === shared) return
      if (shared) {
        // 变成共用层：拿当前帧这一层的内容当共用内容，别的帧里这一层的内容丢掉（界面上先确认过）
        const items = doc.frames[frame]?.cels[id] ?? []
        const frames = doc.frames.map((f) => {
          if (!f.cels[id]) return f
          const cels = { ...f.cels }
          delete cels[id]
          return { ...f, cels }
        })
        get().commit({ ...doc, frames, layers: doc.layers.map((l) => (l.id === id ? { ...l, shared: true, items } : l)) }, '设为共用层')
      } else {
        // 变成逐帧层：共用内容复制进每一帧，画面不变
        const frames = doc.frames.map((f) => (layer.items.length ? { ...f, cels: { ...f.cels, [id]: layer.items } } : f))
        get().commit({ ...doc, frames, layers: doc.layers.map((l) => (l.id === id ? { ...l, shared: false, items: [] } : l)) }, '设为逐帧层')
      }
    },

    patchDoc: (patch, label = '改动画设置') => {
      const { doc } = get()
      const next: AnimDoc = {
        ...doc,
        ...(patch.name !== undefined ? { name: patch.name.trim().slice(0, 60) || doc.name } : {}),
        ...(patch.fps !== undefined ? { fps: Math.min(60, Math.max(1, Math.round(patch.fps))) } : {}),
        ...(patch.bg !== undefined ? { bg: patch.bg } : {}),
        ...(patch.loop !== undefined ? { loop: patch.loop } : {}),
        ...(patch.boil !== undefined ? { boil: { amp: Math.min(20, Math.max(0, patch.boil.amp)), fps: Math.min(24, Math.max(1, Math.round(patch.boil.fps))) } } : {}),
        ...(patch.tracks !== undefined ? { tracks: patch.tracks } : {}),
        ...(patch.camera !== undefined ? { camera: [...patch.camera].sort((a, b) => a.tick - b.tick) } : {}),
        ...('audio' in patch ? { audio: patch.audio } : {})
      }
      if (!next.audio) delete next.audio
      get().commit(next, label)
    },
    resizeDoc: (width, height, scaleContent) => {
      const { doc } = get()
      const w = Math.min(4096, Math.max(64, Math.round(width)))
      const h = Math.min(4096, Math.max(64, Math.round(height)))
      if (w === doc.width && h === doc.height) return
      if (!scaleContent) {
        get().commit({ ...doc, width: w, height: h }, '改画布尺寸')
        return
      }
      const k = Math.min(w / doc.width, h / doc.height)
      const m: AnimMatrix = [k, 0, 0, k, (w - doc.width * k) / 2, (h - doc.height * k) / 2]
      const map = (items: AnimItem[]): AnimItem[] => items.map((item) => transformAnimItem(item, m))
      get().commit(
        {
          ...doc,
          width: w,
          height: h,
          layers: doc.layers.map((l) => (l.shared ? { ...l, items: map(l.items) } : l)),
          frames: doc.frames.map((f) => ({ ...f, cels: Object.fromEntries(Object.entries(f.cels).map(([lid, items]) => [lid, map(items)])) })),
          camera: doc.camera.map((key) => ({ ...key, x: key.x * k + m[4], y: key.y * k + m[5] }))
        },
        '缩放画布'
      )
    },

    savePart: (opts) => {
      const t = resolveTarget({ frame: opts.frame, layerId: opts.layerId })
      if ('error' in t) return { ok: false, message: t.error }
      const { doc } = get()
      const cel = animCelItems(doc, t.frame, t.layer)
      const want = new Set(opts.ids)
      const picked = cel.filter((item) => want.has(item.id))
      if (!picked.length) return { ok: false, message: '这一格里找不到要存的内容' }
      const variantName = (opts.variant ?? '').trim().slice(0, 40) || '默认'
      const items = animItemsToLocal(picked, opts.anchor).map((item) => {
        const { g: _g, ...rest } = item
        return { ...rest, id: animUid(item.t) } as AnimItem
      })
      const key = (opts.part ?? '').trim()
      const existing = key ? doc.parts.find((p) => p.id === key || p.name === key) : undefined
      let part: AnimPart
      if (existing) {
        const has = existing.variants.some((v) => v.name === variantName)
        part = {
          ...existing,
          ...(opts.kind ? { kind: opts.kind.slice(0, 20) } : {}),
          ...(opts.character ? { character: opts.character.slice(0, 40) } : {}),
          variants: has ? existing.variants.map((v) => (v.name === variantName ? { ...v, items } : v)) : [...existing.variants, { id: animUid('V'), name: variantName, items }]
        }
      } else {
        part = {
          id: animUid('p'),
          name: ((opts.name ?? key) || `部件 ${doc.parts.length + 1}`).trim().slice(0, 40),
          kind: (opts.kind ?? 'prop').slice(0, 20),
          ...(opts.character ? { character: opts.character.slice(0, 40) } : {}),
          variants: [{ id: animUid('V'), name: variantName, items }]
        }
      }
      let next: AnimDoc = { ...doc, parts: existing ? doc.parts.map((p) => (p.id === existing.id ? part : p)) : [...doc.parts, part] }
      let instanceId: string | undefined
      if (opts.replace !== false) {
        const g = picked.find((item) => item.g)?.g
        const inst: AnimInstance = {
          t: 'i',
          id: animUid('i'),
          part: part.id,
          x: Math.round(opts.anchor[0] * 10) / 10,
          y: Math.round(opts.anchor[1] * 10) / 10,
          ...(variantName !== part.variants[0].name ? { v: variantName } : {}),
          ...(g ? { g } : {})
        }
        // 实例放在原来第一项的位置上，前后的压叠关系不变
        const first = cel.findIndex((item) => want.has(item.id))
        const rest = cel.filter((item) => !want.has(item.id))
        rest.splice(cel.slice(0, first).filter((item) => !want.has(item.id)).length, 0, inst)
        next = withCel(next, t.frame, t.layer.id, rest)
        instanceId = inst.id
      }
      get().commit(next, '存为部件')
      if (instanceId) set({ selection: { frame: t.frame, layerId: t.layer.id, ids: [instanceId] } })
      return {
        ok: true,
        partId: part.id,
        instanceId,
        message: `已存为部件「${part.name}」的变体「${variantName}」（${items.length} 项；部件现有变体：${part.variants.map((v) => v.name).join('、')}）`
      }
    },
    placePart: (opts) => {
      const t = resolveTarget({ frame: opts.frame, layerId: opts.layerId })
      if ('error' in t) return { ok: false, message: t.error }
      const { doc } = get()
      const part = doc.parts.find((p) => p.id === opts.part || p.name === opts.part)
      if (!part) return { ok: false, message: `没有部件「${opts.part}」${doc.parts.length ? `，现有：${doc.parts.map((p) => p.name).join('、')}` : '（还没有部件）'}` }
      if (opts.variant && !part.variants.some((v) => v.name === opts.variant)) {
        return { ok: false, message: `部件「${part.name}」没有变体「${opts.variant}」，有：${part.variants.map((v) => v.name).join('、')}` }
      }
      const inst: AnimInstance = {
        t: 'i',
        id: animUid('i'),
        part: part.id,
        x: Math.round(opts.x * 10) / 10,
        y: Math.round(opts.y * 10) / 10,
        ...(opts.r ? { r: opts.r } : {}),
        ...(opts.s && Math.abs(opts.s - 1) > 1e-6 ? { s: opts.s } : {}),
        ...(opts.fx ? { fx: true } : {}),
        ...(opts.variant && opts.variant !== part.variants[0].name ? { v: opts.variant } : {}),
        ...(opts.g ? { g: opts.g.slice(0, 40) } : {})
      }
      get().commit(withCel(doc, t.frame, t.layer.id, [...animCelItems(doc, t.frame, t.layer), inst]), '放部件')
      return { ok: true, id: inst.id, message: `已在第 ${t.frame} 帧「${t.layer.name}」放了部件「${part.name}」${inst.v ? `（${inst.v}）` : ''}` }
    },
    explodeInstances: (ids, target) => {
      const t = resolveTarget(target)
      if ('error' in t) return 0
      const { doc } = get()
      const want = new Set(ids)
      let n = 0
      const next = animCelItems(doc, t.frame, t.layer).flatMap((item) => {
        if (item.t !== 'i' || !want.has(item.id)) return [item]
        n += 1
        return animExplodeInstance(doc, item)
      })
      if (n) get().commit(withCel(doc, t.frame, t.layer.id, next), '拆开部件')
      return n
    },
    deletePart: (partId) => {
      const { doc } = get()
      const part = doc.parts.find((p) => p.id === partId)
      if (!part) return { ok: false, message: '没有这个部件' }
      let removed = 0
      const strip = (items: AnimItem[]): AnimItem[] => {
        const out = items.filter((item) => !(item.t === 'i' && item.part === partId))
        removed += items.length - out.length
        return out
      }
      get().commit(
        {
          ...doc,
          layers: doc.layers.map((l) => (l.shared ? { ...l, items: strip(l.items) } : l)),
          frames: doc.frames.map((f) => ({ ...f, cels: Object.fromEntries(Object.entries(f.cels).map(([k, v]) => [k, strip(v)] as const).filter(([, v]) => v.length)) })),
          parts: doc.parts.filter((p) => p.id !== partId).map((p) => ({ ...p, variants: p.variants.map((v) => ({ ...v, items: strip(v.items) })) })),
          tracks: doc.tracks.filter((tr) => tr.part !== partId),
          characters: doc.characters.map((c) => ({ ...c, rig: c.rig.filter((s) => s.part !== partId) })).filter((c) => c.rig.length)
        },
        '删除部件'
      )
      return { ok: true, message: `已删除部件「${part.name}」${removed ? `，画里用到它的 ${removed} 处也删了（可以撤销）` : ''}` }
    },
    patchPart: (partId, patch) => {
      const { doc } = get()
      if (!doc.parts.some((p) => p.id === partId)) return
      get().commit(
        {
          ...doc,
          parts: doc.parts.map((p) =>
            p.id === partId
              ? {
                ...p,
                ...(patch.name?.trim() ? { name: patch.name.trim().slice(0, 40) } : {}),
                ...(patch.kind?.trim() ? { kind: patch.kind.trim().slice(0, 20) } : {}),
                ...(patch.character !== undefined ? { character: patch.character.trim().slice(0, 40) || undefined } : {})
              }
              : p
          )
        },
        '改部件'
      )
    },
    deleteVariant: (partId, variant) => {
      const { doc } = get()
      const part = doc.parts.find((p) => p.id === partId)
      if (!part) return { ok: false, message: '没有这个部件' }
      if (part.variants.length <= 1) return { ok: false, message: '部件至少要留一个变体（整个不要了就删部件）' }
      if (!part.variants.some((v) => v.name === variant)) return { ok: false, message: `没有变体「${variant}」` }
      get().commit({ ...doc, parts: doc.parts.map((p) => (p.id === partId ? { ...p, variants: p.variants.filter((v) => v.name !== variant) } : p)) }, '删除变体')
      return { ok: true, message: `已删除「${part.name}」的变体「${variant}」（用到它的地方改用默认变体）` }
    },
    importParts: (from, label = '导入部件') => {
      const { doc } = get()
      const have = new Set(doc.parts.map((p) => p.id))
      const parts = from.parts.filter((p) => !have.has(p.id))
      const haveChars = new Set(doc.characters.map((c) => c.id))
      const characters = (from.characters ?? []).filter((c) => !haveChars.has(c.id))
      if (parts.length || characters.length) get().commit({ ...doc, parts: [...doc.parts, ...parts], characters: [...doc.characters, ...characters] }, label)
      return { added: parts.length, skipped: from.parts.length - parts.length, characters: characters.length }
    },
    placeCharacter: (opts) => {
      const t = resolveTarget({ frame: opts.frame, layerId: opts.layerId })
      if ('error' in t) return { ok: false, message: t.error }
      const { doc } = get()
      const ch = doc.characters.find((c) => c.id === opts.character || c.name === opts.character)
      if (!ch) {
        return {
          ok: false,
          message: `没有角色「${opts.character}」${doc.characters.length ? `，现有：${doc.characters.map((c) => c.name).join('、')}` : '（这份动画里还没有角色：先导入一个）'}`
        }
      }
      const insts = animCharacterInstances(ch, opts.x, opts.y, { scale: opts.scale, flip: opts.flip })
      get().commit(withCel(doc, t.frame, t.layer.id, [...animCelItems(doc, t.frame, t.layer), ...insts]), '放角色')
      return { ok: true, ids: insts.map((i) => i.id), message: `已放角色「${ch.name}」（${insts.length} 个部件，分组：${[...new Set(insts.map((i) => i.g))].join('、')}）` }
    },

    setSelection: (selection) => set({ selection: selection && selection.ids.length ? selection : null }),
    transformSelection: (m, label = '变换选区') => {
      const sel = get().selection
      if (!sel) return
      const ids = new Set(sel.ids)
      get().editCel((items) => items.map((item) => (ids.has(item.id) ? transformAnimItem(item, m) : item)), { frame: sel.frame, layerId: sel.layerId }, label)
    },
    deleteSelection: () => {
      const sel = get().selection
      if (!sel) return
      get().removeItems(sel.ids, { frame: sel.frame, layerId: sel.layerId })
      set({ selection: null })
    },
    recolorSelection: (color) => {
      const sel = get().selection
      if (!sel) return
      const ids = new Set(sel.ids)
      get().editCel((items) => items.map((item) => (ids.has(item.id) && (item.t === 's' || item.t === 'f') ? { ...item, c: color } : item)), { frame: sel.frame, layerId: sel.layerId }, '换颜色')
    },

    setPlaying: (playing) => {
      if (playing !== get().playing) rawSet({ playing })
    },

    save: async (options = {}) => {
      if (autosaveTimer !== null) {
        window.clearTimeout(autosaveTimer)
        autosaveTimer = null
      }
      const state = get()
      let doc = options.name ? { ...state.doc, name: options.name.trim().slice(0, 60) || state.doc.name } : state.doc
      // 另存为新的 / 从没存过：用新 id，绝不覆盖已有作品
      const isNew = options.asNew === true || state.savedId !== doc.id
      if (options.asNew) doc = { ...doc, id: freshAnimId() }
      let result = await saveAnimDocToDisk(doc, { asAsset: options.asAsset, noOverwrite: isNew })
      if (!result.ok && isNew && /已经有一份/.test(result.message)) {
        doc = { ...doc, id: freshAnimId() }
        result = await saveAnimDocToDisk(doc, { asAsset: options.asAsset, noOverwrite: true })
      }
      // 存盘期间用户可能又画了几笔：只把 id / 名字写回，不拿存盘那一刻的文档覆盖现在的
      const now = get().doc
      const sameContent = now === state.doc
      if (result.registered) {
        const merged = doc.id !== now.id || doc.name !== now.name ? { ...now, id: doc.id, name: doc.name } : now
        set({ doc: merged, savedId: doc.id, dirty: !(result.ok && sameContent), status: options.quiet ? get().status : result.ok ? `已保存「${doc.name}」` : `保存失败：${result.message}` })
      } else if (!options.quiet) set({ status: `保存失败：${result.message}` })
      if (!options.quiet) storeAction('animStudio', 'save', { id: doc.id, ok: result.ok, 位置: result.scope })
      return {
        ok: result.ok,
        id: doc.id,
        message: result.ok
          ? `已保存「${doc.name}」（id=${doc.id}，${result.scope === 'asset' ? '资产，所有工程通用' : '当前工程缓存'}），动效面板「手绘动画」里能找到`
          : result.registered
            ? `已加进动效面板，但写文件失败（${result.message}）—— 本次会话可用，重启后会丢`
            : `保存失败：${result.message}`
      }
    },
    promoteToAsset: async () => {
      const state = get()
      if (state.savedId !== state.doc.id || state.dirty) {
        const saved = await get().save({ asAsset: true })
        return { ok: saved.ok, message: saved.message }
      }
      return animDocToAssetOnDisk(state.doc.id)
    },
    placeOnTimeline: async (options = {}) => {
      const state = get()
      if (state.dirty || state.savedId !== state.doc.id || !motionAssetById(state.doc.id)) {
        const saved = await get().save()
        if (!saved.ok && !motionAssetById(get().doc.id)) return { ok: false, message: saved.message }
      }
      const doc = get().doc
      const editor = useEditor.getState()
      const timeline = getTimeline(editor.project)
      const track = timeline.tracks.find((t) => t.kind !== 'audio' && t.kind !== 'subtitle' && !t.locked)
      if (!track) return { ok: false, message: '当前时间线上没有可用的视频轨' }
      const fps = Math.max(1, editor.project.fps)
      // 对过口型的动画默认放回对口型的那一秒（嘴才对得上声音）
      const synced = doc.audio?.path === 'timeline' ? doc.audio.offsetSec : undefined
      const atSec = options.atSec ?? synced
      const at = atSec !== undefined ? Math.max(0, Math.round(atSec * fps)) : playheadOf(editor)
      editor.addMotionToTrack(doc.id, track.id, at, timeline.id)
      const after = useEditor.getState()
      const clipId = after.selectedClipId
      const clip = clipId ? getTimeline(after.project, timeline.id).clips.find((c) => c.id === clipId) : undefined
      if (!clip || !clip.motion || clip.motion.id !== doc.id) return { ok: false, message: after.status || '放上时间线失败' }
      // 片段长度 = 动画长度（按工程帧率换算；动效默认按 30fps 记长度）
      const frames = Math.max(1, Math.round(animDurationSec(doc) * fps))
      if (clip.outFrame - clip.inFrame !== frames) after.patchClip(clip.id, { outFrame: clip.inFrame + frames }, timeline.id)
      storeAction('animStudio', 'placeOnTimeline', { id: doc.id, 起点帧: at, 长度帧: frames })
      return { ok: true, clipId: clip.id, message: `已放到时间线 ${(at / fps).toFixed(2)} 秒处（${animDurationSec(doc).toFixed(2)} 秒）` }
    }
  }
})

/** 当前帧当前层的内容（组件里常用） */
export function currentCel(state: Pick<AnimStudioState, 'doc' | 'frame' | 'layerId'>): AnimItem[] {
  const layer = state.doc.layers.find((l) => l.id === state.layerId)
  return layer ? animCelItems(state.doc, state.frame, layer) : []
}
