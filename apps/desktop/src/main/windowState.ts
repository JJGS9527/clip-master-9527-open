import { app, screen, type BrowserWindow, type Rectangle } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { mainLog } from './fileLog'

/**
 * 主窗口的大小 / 位置 / 是否最大化，下次启动照原样打开。
 *
 * 原来每次都按 1440×920 打开，用惯了全屏的人启动后第一件事就是点最大化 —— 这时候界面刚起来，
 * 字体注册、资产装载、首屏缩略图还在跑，整个停靠区按新尺寸重排、预览画布重新分配，正好叠成「最大化卡一下」。
 * 上次是最大化的，这次**创建窗口时就用最大化后的尺寸**（所在屏幕的工作区），首屏直接按这个尺寸排版；
 * 显示前再 maximize()，尺寸不变、不会再排一遍。还原时回到上次记下的普通大小。
 */

type SavedState = { x: number; y: number; width: number; height: number; maximized: boolean }

export type InitialWindowBounds = {
  width: number
  height: number
  x?: number
  y?: number
  /** 上次是最大化的：显示前要 maximize() */
  maximized: boolean
  /** 最大化时窗口按工作区尺寸创建，第一次还原要回到这个普通大小（没有就用默认大小居中） */
  restore?: Rectangle
}

const file = (): string => join(app.getPath('userData'), 'window-state.json')

function readState(): SavedState | null {
  try {
    const raw = JSON.parse(readFileSync(file(), 'utf8')) as Partial<SavedState>
    const nums = [raw.x, raw.y, raw.width, raw.height]
    if (!nums.every((value) => typeof value === 'number' && Number.isFinite(value))) return null
    return {
      x: Math.round(raw.x as number),
      y: Math.round(raw.y as number),
      width: Math.round(raw.width as number),
      height: Math.round(raw.height as number),
      maximized: raw.maximized === true
    }
  } catch {
    // 第一次启动没有这个文件，正常
    return null
  }
}

/** 记下的位置还在某块屏幕里（拔掉副屏之后不能把窗口开到看不见的地方） */
function visibleOnSomeDisplay(bounds: Rectangle): boolean {
  return screen.getAllDisplays().some((display) => {
    const area = display.workArea
    const overlapW = Math.min(bounds.x + bounds.width, area.x + area.width) - Math.max(bounds.x, area.x)
    const overlapH = Math.min(bounds.y + bounds.height, area.y + area.height) - Math.max(bounds.y, area.y)
    return overlapW >= 200 && overlapH >= 120
  })
}

export function initialWindowBounds(defaults: { width: number; height: number; minWidth: number; minHeight: number }): InitialWindowBounds {
  const saved = readState()
  if (!saved) return { width: defaults.width, height: defaults.height, maximized: false }
  const normal: Rectangle = {
    x: saved.x,
    y: saved.y,
    width: Math.max(defaults.minWidth, saved.width),
    height: Math.max(defaults.minHeight, saved.height)
  }
  const onScreen = visibleOnSomeDisplay(normal)
  if (saved.maximized) {
    const area = (onScreen ? screen.getDisplayMatching(normal) : screen.getPrimaryDisplay()).workArea
    return {
      x: area.x,
      y: area.y,
      width: Math.max(defaults.minWidth, area.width),
      height: Math.max(defaults.minHeight, area.height),
      maximized: true,
      restore: onScreen ? normal : undefined
    }
  }
  if (!onScreen) return { width: normal.width, height: normal.height, maximized: false }
  return { ...normal, maximized: false }
}

/** 关窗口时记下状态。最大化时记的是还原后的普通大小（getNormalBounds），下次还原回到它 */
export function trackWindowState(window: BrowserWindow, initial: InitialWindowBounds, defaults: { width: number; height: number }): void {
  /** 按工作区尺寸创建、还没还原过：这期间 getNormalBounds() 拿到的是工作区，记下来的普通大小要用上次的 */
  let pendingRestore = initial.maximized
  if (initial.maximized) {
    // 窗口是按工作区尺寸创建的：第一次还原时回到上次的普通大小，否则「还原」看起来什么都没变
    window.once('unmaximize', () => {
      pendingRestore = false
      const restore = initial.restore
      if (restore) window.setBounds(restore)
      else {
        window.setSize(defaults.width, defaults.height)
        window.center()
      }
    })
  }
  window.on('close', () => {
    try {
      const maximized = window.isMaximized()
      const normal = pendingRestore && initial.restore ? initial.restore : window.getNormalBounds()
      const bounds = window.isMinimized() || maximized ? normal : window.getBounds()
      const state: SavedState = { ...bounds, maximized }
      writeFileSync(file(), JSON.stringify(state))
    } catch (error) {
      mainLog('window', 'warn', '记录窗口大小失败（下次按默认大小打开）', {
        detail: error instanceof Error ? error.message : String(error)
      })
    }
  })
}
