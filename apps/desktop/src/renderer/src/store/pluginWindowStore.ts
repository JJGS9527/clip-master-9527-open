/**
 * 插件窗口：脚本插件的面板（plugin.json 的 contributes.panels）从「设置 → 扩展」点开时，默认开在停靠区上面的浮窗里
 * （components/PluginWindows.tsx，外壳是 FloatFrame）。浮窗标题栏有「停靠」：变成界面里的一个面板标签
 * （flexLayout.ts 的 openPluginPanelTab）；停靠着的标签上方有「弹出为窗口」：变回浮窗。
 *
 * - 同一个插件的同一个面板只开一个：浮着就提到最前，停靠着就切到那个标签；
 * - 浮窗的位置和大小按「插件 id / 面板 id」记住；
 * - 关软件时开着的浮窗也记住（kb.pluginWindows.open.v1），下次启动、插件装载好以后自动打开；
 *   停靠着的标签跟着布局一起存（flexlayout 的布局本来就存），不用这里管；
 * - 点 × 关掉的、停靠进界面的，就不再记着自动打开；
 * - 恢复之前（插件还没装载好）开关窗口不改记录，免得把上次记着的冲掉，恢复时一起合并。
 */
import { create } from 'zustand'
import type { FloatRect } from '../components/FloatFrame'
import { persistRead, persistWrite, storeAction } from '../lib/storeLog'

export type PluginWindow = {
  /** `<插件 id>/<面板 id>` */
  key: string
  pluginId: string
  panelId: string
  title: string
  /** null = 还没定位置（挂载时按停靠区大小算默认的） */
  rect: FloatRect | null
  /** 叠放次序：越大越靠前 */
  z: number
}

type OpenRecord = { pluginId: string; panelId: string; title: string }

type PluginWindowState = {
  windows: PluginWindow[]
  /** 启动时恢复过没有（只恢复一次） */
  restored: boolean
  open: (pluginId: string, panelId: string, title: string) => void
  close: (key: string) => void
  focus: (key: string) => void
  setRect: (key: string, rect: FloatRect) => void
  /**
   * 启动后插件装载好时调一次：把上次关软件时开着的浮窗再打开。
   * available 判断这个面板现在还能开（插件还在、启用着、没停靠在界面里）；不能开的从记录里去掉。
   */
  restore: (available: (record: OpenRecord) => string | null) => void
}

const RECT_KEY = 'kb.pluginWindows.rects.v1'
const OPEN_KEY = 'kb.pluginWindows.open.v1'
/** 在对话 / 画布这些浮窗（45）之上、菜单栏（50）之下：插件窗口一次最多叠这几层 */
export const PLUGIN_WINDOW_Z_BASE = 46
const Z_SPAN = 3

type SavedRects = Record<string, FloatRect>

function savedRects(): SavedRects {
  const raw = persistRead<SavedRects | null>('pluginWindows', RECT_KEY, null)
  return raw && typeof raw === 'object' ? raw : {}
}

function savedOpen(): OpenRecord[] {
  const raw = persistRead<unknown>('pluginWindows', OPEN_KEY, [])
  if (!Array.isArray(raw)) return []
  return raw.filter(
    (item): item is OpenRecord =>
      Boolean(item) && typeof item === 'object' && typeof (item as OpenRecord).pluginId === 'string' && typeof (item as OpenRecord).panelId === 'string'
  )
}

/** 记下现在开着哪些浮窗（按叠放次序，最前的在最后：恢复时也是它在最前） */
function saveOpen(windows: PluginWindow[]): void {
  const list: OpenRecord[] = windows
    .slice()
    .sort((a, b) => a.z - b.z)
    .map((w) => ({ pluginId: w.pluginId, panelId: w.panelId, title: w.title }))
  persistWrite('pluginWindows', OPEN_KEY, JSON.stringify(list))
}

const validRect = (rect: unknown): rect is FloatRect =>
  Boolean(rect) && ['x', 'y', 'width', 'height'].every((k) => Number.isFinite((rect as Record<string, unknown>)[k]))

/** 重新排叠放次序：保持先后，压在 PLUGIN_WINDOW_Z_BASE 起的几层里 */
function restack(windows: PluginWindow[], topKey?: string): PluginWindow[] {
  const order = windows.slice().sort((a, b) => a.z - b.z)
  if (topKey) {
    const at = order.findIndex((w) => w.key === topKey)
    if (at >= 0) order.push(...order.splice(at, 1))
  }
  const zOf = new Map(order.map((w, i) => [w.key, PLUGIN_WINDOW_Z_BASE + Math.max(0, Z_SPAN - (order.length - i))]))
  // 超过 Z_SPAN 个窗口时，最底下的几个共用一层
  return windows.map((w) => ({ ...w, z: zOf.get(w.key) ?? PLUGIN_WINDOW_Z_BASE }))
}

function makeWindow(record: OpenRecord, z: number): PluginWindow {
  const key = `${record.pluginId}/${record.panelId}`
  const saved = savedRects()[key]
  return { key, pluginId: record.pluginId, panelId: record.panelId, title: record.title, rect: validRect(saved) ? saved : null, z }
}

export const usePluginWindows = create<PluginWindowState>((set, get) => ({
  windows: [],
  restored: false,
  open: (pluginId, panelId, title) => {
    const key = `${pluginId}/${panelId}`
    const existing = get().windows.find((w) => w.key === key)
    if (existing) {
      set({ windows: restack(get().windows.map((w) => (w.key === key ? { ...w, title } : w)), key) })
      return
    }
    storeAction('pluginWindows', 'open', { 插件: pluginId, 面板: panelId })
    const windows = restack([...get().windows, makeWindow({ pluginId, panelId, title }, 1000)], key)
    set({ windows })
    if (get().restored) saveOpen(windows)
  },
  close: (key) => {
    storeAction('pluginWindows', 'close', { key })
    const windows = restack(get().windows.filter((w) => w.key !== key))
    set({ windows })
    if (get().restored) saveOpen(windows)
  },
  focus: (key) => {
    const windows = get().windows
    const top = windows.reduce((max, w) => Math.max(max, w.z), 0)
    if (windows.find((w) => w.key === key)?.z === top && windows.filter((w) => w.z === top).length === 1) return
    const next = restack(windows, key)
    set({ windows: next })
    if (get().restored) saveOpen(next)
  },
  setRect: (key, rect) => {
    set({ windows: get().windows.map((w) => (w.key === key ? { ...w, rect } : w)) })
    persistWrite('pluginWindows', RECT_KEY, JSON.stringify({ ...savedRects(), [key]: rect }))
  },
  restore: (available) => {
    if (get().restored) return
    const records = savedOpen()
    const kept: PluginWindow[] = [...get().windows]
    records.forEach((record, i) => {
      const title = available(record)
      if (!title) return
      const key = `${record.pluginId}/${record.panelId}`
      if (kept.some((w) => w.key === key)) return
      kept.push(makeWindow({ ...record, title }, i))
    })
    const windows = restack(kept, kept[kept.length - 1]?.key)
    if (records.length) storeAction('pluginWindows', 'restore', { 记着的: records.length, 打开了: windows.length })
    set({ windows, restored: true })
    saveOpen(windows)
  }
}))
