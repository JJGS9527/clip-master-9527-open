/**
 * 实验功能「鼠标键盘操控（AI 对话）」的主进程部分：AI 工具 desktop_control 的每个动作落到测评采集器的 Windows 小助手（winHelper）上。
 *
 * 动作：windows 列窗口 / shot 窗口截图 / controls 读控件 / front 拉到前台 / click 点（按控件名字，或按截图上的位置）/
 * type 往输入框里粘贴文字 / key 按键、快捷键 / record_start、record_stop 录一个窗口的屏（逐帧截图编成 MP4）。
 *
 * 开没开由渲染进程判断（设置里的实验功能开关在渲染进程；关着时 AI 工具根本走不到这里）。
 * 截图里的坐标：shot 返回的图按窗口等比缩小（宽最多 maxW），click 的 x / y 写图上的像素，这里换算回屏幕坐标再点。
 */
import { mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { mainLog } from '../fileLog'
import { handleLogged } from '../ipcLog'
import { cacheRoot } from '../paths'
import type { DesktopControlRequest, DesktopControlResult } from '../../shared/desktopControl'
import { aiEvalBusy, encodeFrames } from './aiEvalRunner'
import { findWindows, win, type WinInfo } from './winHelper'

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const DEFAULT_TYPES = ['Button', 'Edit', 'MenuItem', 'CheckBox', 'ComboBox', 'TabItem', 'ListItem', 'Hyperlink']
const TYPE_OK = new Set([...DEFAULT_TYPES, 'Text', 'Group', 'Image', 'Document', 'Pane', 'Window', 'RadioButton', 'Slider', 'Tree', 'TreeItem'])

/** 上一次截图的缩放：图上 1 像素 = 屏幕上几像素，和截图那一刻窗口的左上角 */
const shotScale = new Map<number, { left: number; top: number; scale: number; w: number; h: number }>()

function rectOf(w: WinInfo): { left: number; top: number; width: number; height: number } {
  const [left, top, width, height] = String(w.rect).split(',').map(Number)
  return { left: left || 0, top: top || 0, width: width || 0, height: height || 0 }
}

async function windowOf(hwnd: number | undefined): Promise<WinInfo | null> {
  if (!hwnd) return null
  const all = await findWindows('')
  return all.find((w) => w.hwnd === hwnd) ?? null
}

const VK: Record<string, number> = {
  enter: 0x0d, return: 0x0d, tab: 0x09, esc: 0x1b, escape: 0x1b, backspace: 0x08, delete: 0x2e, del: 0x2e, space: 0x20,
  up: 0x26, down: 0x28, left: 0x25, right: 0x27, home: 0x24, end: 0x23, pageup: 0x21, pagedown: 0x22, insert: 0x2d
}
const MOD: Record<string, number> = { ctrl: 0x11, control: 0x11, shift: 0x10, alt: 0x12 }

/** 「ctrl+shift+k」→ 键码 + 修饰键；认不出返回说明 */
export function parseKeys(keys: string): { vk: number; mods: number[] } | string {
  const parts = String(keys ?? '').toLowerCase().split('+').map((s) => s.trim()).filter(Boolean)
  if (!parts.length) return 'keys 要写按哪个键，比如「enter」「ctrl+n」'
  const mods: number[] = []
  let vk = 0
  for (const p of parts) {
    if (MOD[p]) mods.push(MOD[p])
    else if (VK[p]) vk = VK[p]
    else if (/^f([1-9]|1[0-2])$/.test(p)) vk = 0x6f + Number(p.slice(1))
    else if (/^[a-z0-9]$/.test(p)) vk = p.toUpperCase().charCodeAt(0)
    else if (p === 'win' || p === 'windows') return '不按 Win 键（会打开开始菜单、切桌面）'
    else return `认不出「${p}」：可以写 enter / tab / esc / backspace / delete / space / 方向键 up down left right / home / end / pageup / pagedown / f1–f12 / 一个字母或数字，前面加 ctrl+ / shift+ / alt+`
  }
  if (!vk) return '只写了修饰键，要再写一个键（比如 ctrl+s）'
  if (vk === 0x73 && mods.includes(0x12)) return '不按 Alt+F4（会把窗口关掉）'
  return { vk, mods }
}

let recording: { hwnd: number; dir: string; fps: number; title: string; startedAt: number } | null = null

export async function desktopControl(req: DesktopControlRequest): Promise<DesktopControlResult> {
  if (process.platform !== 'win32') return { ok: false, message: '鼠标键盘操控只在 Windows 上能用' }
  const action = req?.action
  if (action === 'windows') {
    const list = (await findWindows(String(req.process ?? ''), String(req.title ?? ''))).filter((w) => {
      const r = rectOf(w)
      return w.min || (r.width >= 80 && r.height >= 60)
    })
    return {
      ok: true,
      message: `找到 ${list.length} 个窗口`,
      windows: list.slice(0, 40).map((w) => ({ hwnd: w.hwnd, title: w.title, pid: w.pid, minimized: w.min, maximized: w.max === true, rect: w.rect }))
    }
  }
  if (action === 'record_stop') return recordStop()
  const target = await windowOf(req.hwnd)
  if (!target) return { ok: false, message: req.hwnd ? `窗口 ${req.hwnd} 没了（先 windows 重新找）` : '要给 hwnd（先用 windows 找窗口）' }
  const hwnd = target.hwnd
  if (action === 'front') {
    const r = await win('front', { hwnd })
    return { ok: r.ok && r.done !== false, message: r.ok && r.done !== false ? `「${target.title}」已经在前台` : `拉不到前台：${r.message ?? '系统不让抢焦点'}` }
  }
  if (action === 'shot') {
    if (target.min) {
      await win('show', { hwnd, state: 4 })
      await sleep(800)
    }
    const fresh = (await windowOf(hwnd)) ?? target
    const rect = rectOf(fresh)
    const maxW = Math.max(320, Math.min(1920, Math.round(Number(req.maxW) || 1280)))
    const dir = join(cacheRoot(), 'AI操控')
    mkdirSync(dir, { recursive: true })
    const file = join(dir, `shot-${hwnd}.jpg`)
    const r = await win('shot', { hwnd, path: file, maxW }, 30000)
    if (!r.ok || r.done === false) return { ok: false, message: `「${fresh.title}」没拍到：${r.message ?? '窗口最小化、被藏起来，或者对方界面卡住'}` }
    const w = Math.min(maxW, rect.width)
    const h = Math.round((rect.height * w) / Math.max(1, rect.width))
    shotScale.set(hwnd, { left: rect.left, top: rect.top, scale: rect.width / Math.max(1, w), w, h })
    const data = (await readFile(file)).toString('base64')
    return { ok: true, message: `「${fresh.title}」截图 ${w}×${h}（click 的 x / y 写这张图上的像素）`, mime: 'image/jpeg', data, width: w, height: h, title: fresh.title }
  }
  if (action === 'controls') {
    const types = (Array.isArray(req.types) && req.types.length ? req.types : DEFAULT_TYPES).filter((t) => TYPE_OK.has(t)).slice(0, 10)
    const rect = rectOf(target)
    const s = shotScale.get(hwnd)
    const out: Array<Record<string, unknown>> = []
    for (const type of types) {
      const r = await win('uia_list', { hwnd, type }, 30000)
      for (const it of (Array.isArray(r.items) ? r.items : []) as Array<{ name: string; x: number; y: number; w: number; h: number; off: boolean }>) {
        if (it.off || !it.name || it.w <= 0 || it.h <= 0) continue
        const cx = it.x + it.w / 2
        const cy = it.y + it.h / 2
        // 中心不在窗口里的（外层容器给错坐标、在别的屏上）不给图上位置
        const inside = cx >= rect.left && cx <= rect.left + rect.width && cy >= rect.top && cy <= rect.top + rect.height
        out.push({
          type,
          name: it.name.length > 80 ? `${it.name.slice(0, 80)}…` : it.name,
          ...(inside && s ? { at: [Math.round((cx - s.left) / s.scale), Math.round((cy - s.top) / s.scale)] } : {})
        })
        if (out.length >= 200) break
      }
      if (out.length >= 200) break
    }
    return { ok: true, message: `「${target.title}」里读到 ${out.length} 个控件${shotScale.has(hwnd) ? '（at 是上一张截图上的位置）' : '（先 shot 一张，才有图上位置）'}`, controls: out }
  }
  if (action === 'click') {
    if (req.exact || req.name) {
      const by = req.exact ? { exact: String(req.exact) } : { prefix: String(req.name) }
      for (const type of ['Button', 'MenuItem', 'TabItem', 'ListItem', 'CheckBox', 'Hyperlink', 'Text']) {
        const r = await win('uia_invoke', { hwnd, type, ...by }, 30000)
        if (r.ok) return { ok: true, message: `点了「${String(r.name ?? '')}」`, how: r.how }
        if (!/找不到/.test(String(r.message ?? ''))) {
          // 找到了但点不动（豆包左栏那种）：改用真鼠标点它的中心
          const c = await win('uia_click', { hwnd, type, ...by }, 30000)
          return c.ok ? { ok: true, message: `点了「${String(c.name ?? '')}」（鼠标）`, how: 'mouse' } : { ok: false, message: `「${req.exact ?? req.name}」点不动：${c.message ?? r.message ?? ''}` }
        }
      }
      return { ok: false, message: `窗口里找不到名字${req.exact ? '是' : '开头是'}「${req.exact ?? req.name}」的控件（controls 看看有哪些）` }
    }
    const s = shotScale.get(hwnd)
    if (!s) return { ok: false, message: '按位置点要先 shot 这个窗口（x / y 写那张图上的像素）' }
    const x = Number(req.x)
    const y = Number(req.y)
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > s.w || y > s.h) return { ok: false, message: `x / y 要在截图范围里（0–${s.w}、0–${s.h}）` }
    const sx = Math.round(s.left + x * s.scale)
    const sy = Math.round(s.top + y * s.scale)
    const r = await win('click_xy', { hwnd, x: sx, y: sy }, 30000)
    return r.ok ? { ok: true, message: `点了图上 (${Math.round(x)}, ${Math.round(y)})` } : { ok: false, message: `没点：${r.message ?? ''}（窗口挪过的话重新 shot 一张）` }
  }
  if (action === 'type') {
    const text = String(req.text ?? '')
    if (!text) return { ok: false, message: 'text 要给要输入的文字' }
    if (text.length > 20000) return { ok: false, message: '一次最多输入 20000 个字' }
    if (req.exact || req.name) {
      const by = req.exact ? { exact: String(req.exact) } : { prefix: String(req.name) }
      const f = await win('uia_click', { hwnd, type: 'Edit', ...by }, 30000)
      if (!f.ok) {
        const g = await win('uia_click', { hwnd, type: 'Text', ...by }, 30000)
        if (!g.ok) return { ok: false, message: `找不到输入框「${req.exact ?? req.name}」：${f.message ?? ''}` }
      }
      await sleep(250)
    }
    const r = await win('paste', { hwnd, text }, 30000)
    return r.ok ? { ok: true, message: `输入了 ${text.length} 个字` } : { ok: false, message: `没输入：${r.message ?? ''}` }
  }
  if (action === 'key') {
    const k = parseKeys(String(req.keys ?? ''))
    if (typeof k === 'string') return { ok: false, message: k }
    const r = await win('key', { hwnd, vk: k.vk, mods: k.mods }, 15000)
    return r.ok ? { ok: true, message: `按了 ${req.keys}` } : { ok: false, message: `没按：${r.message ?? ''}` }
  }
  if (action === 'record_start') {
    if (aiEvalBusy()) return { ok: false, message: 'AI 剪辑大测评正在录屏，等它跑完' }
    if (recording) return { ok: false, message: `已经在录「${recording.title}」，先 record_stop` }
    const fps = Math.max(1, Math.min(10, Number(req.fps) || 4))
    const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14)
    const dir = join(cacheRoot(), 'AI操控', `rec-${stamp}`)
    mkdirSync(dir, { recursive: true })
    const r = await win('rec_start', { hwnds: [hwnd], dirs: [dir], fps, maxW: 3840 }, 30000)
    if (!r.ok) return { ok: false, message: `没录上：${r.message ?? ''}` }
    recording = { hwnd, dir, fps, title: target.title, startedAt: Date.now() }
    mainLog('desktopControl', 'info', '开始录窗口', { title: target.title, fps })
    return { ok: true, message: `开始录「${target.title}」（每秒 ${fps} 张，窗口被挡住也拍得到，最小化的那几秒用前一张补）` }
  }
  return { ok: false, message: `不认识的动作「${String(action)}」` }
}

/** 停止录屏（不用给 hwnd：同一时间只录一个窗口） */
async function recordStop(): Promise<DesktopControlResult> {
  if (!recording) return { ok: false, message: '没有在录' }
  const rec = recording
  recording = null
  const stopped = await win('rec_stop', {}, 30000)
  const slots = typeof stopped.frames === 'number' ? stopped.frames : 0
  const out = await encodeFrames(rec.dir, rec.fps, `${rec.dir}.mp4`, slots)
  const sec = Math.round((Date.now() - rec.startedAt) / 1000)
  mainLog('desktopControl', 'info', '录窗口停止', { title: rec.title, 秒: sec, 文件: out.file })
  return out.file
    ? { ok: true, message: `录好了「${rec.title}」${sec} 秒（补帧 ${out.filled} 张），可以 import_media 导进素材库`, path: out.file }
    : { ok: false, message: '一张都没拍到（窗口一直最小化或被藏起来）' }
}

export function registerDesktopControlIpc(): void {
  handleLogged('desktop:control', (_event, req: DesktopControlRequest) => desktopControl(req))
}
