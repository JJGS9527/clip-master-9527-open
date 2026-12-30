/**
 * 实验功能「快捷工作流」的主进程部分（写法照 preEditWindow.ts）：
 * - 快捷工作流窗口（flow.html，和主窗口同一个 preload / 同源）：主窗口推状态过来，窗口里的动作校验后转回主窗口执行；
 * - 存文章：把文章重制版写好的 .md / .txt / .docx 写到工程目录下（只许写在工程目录、资产目录、文档目录里）；
 * - 人物画面铺满配音：用 FFmpeg 把一段人物视频往返播放 / 循环到配音那么长（真人无声口播对口型之前）。
 */
import { app, BrowserWindow, screen, type WebContents } from 'electron'
import { existsSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, normalize, relative, resolve } from 'node:path'
import { QUICK_FLOW_ACTION_CHANNEL, QUICK_FLOW_STATE_CHANNEL, sanitizeQfAction, type QfWindowState } from '../shared/quickFlow'
import { hideMenuBar } from './editMenu'
import { availableCodecNames } from './export'
import { ffmpegEncoderList, runFfmpeg } from './ffmpeg'
import { labelWebContents, mainError, mainLog } from './fileLog'
import { handleLogged } from './ipcLog'
import { IS_HARDENED_BUILD } from './security/buildFlags'
import { hardenedWebPreferences } from './security/hardening'
import { RENDERER_ORIGIN, rendererEntryUrl } from './rendererOrigin'
import { storageInfo } from './storage'

let win: BrowserWindow | null = null
let owner: WebContents | null = null
let state: QfWindowState | null = null

function flowUrl(): string {
  if (!IS_HARDENED_BUILD && process.env.ELECTRON_RENDERER_URL) return `${process.env.ELECTRON_RENDERER_URL.replace(/\/+$/, '')}/flow.html`
  rendererEntryUrl(join(__dirname, '../renderer'))
  return `${RENDERER_ORIGIN}/flow.html`
}

function liveWindow(): BrowserWindow | null {
  return win && !win.isDestroyed() ? win : null
}

function openFlowWindow(): void {
  const existing = liveWindow()
  if (existing) {
    if (existing.isMinimized()) existing.restore()
    existing.show()
    existing.focus()
    return
  }
  const preloadMjs = join(__dirname, '../preload/index.mjs')
  const preload = existsSync(preloadMjs) ? preloadMjs : join(__dirname, '../preload/index.js')
  const host = owner && !owner.isDestroyed() ? BrowserWindow.fromWebContents(owner) : null
  const { workArea } = host ? screen.getDisplayMatching(host.getBounds()) : screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const width = Math.min(2240, Math.round(workArea.width * 0.96))
  const height = Math.min(1430, Math.round(workArea.height * 0.94))
  const w = new BrowserWindow({
    width, height,
    x: workArea.x + Math.floor((workArea.width - width) / 2),
    y: workArea.y + Math.floor((workArea.height - height) / 2),
    minWidth: Math.min(width, 880),
    minHeight: Math.min(height, 520),
    fullscreenable: true,
    title: '快捷工作流（实验功能）',
    backgroundColor: '#17181b',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload,
      contextIsolation: true,
      sandbox: false,
      additionalArguments: [`--kb-packaged=${app.isPackaged ? '1' : '0'}`],
      ...hardenedWebPreferences()
    }
  })
  labelWebContents(w.webContents, '快捷工作流')
  hideMenuBar(w)
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-navigate', (event) => event.preventDefault())
  w.once('ready-to-show', () => w.show())
  w.on('closed', () => {
    if (win === w) win = null
  })
  const url = flowUrl()
  void w.loadURL(url).catch((error: unknown) => mainError('quickFlow', '快捷工作流窗口加载失败', error, { url }))
  win = w
  mainLog('quickFlow', 'info', '打开快捷工作流窗口', { url })
}

function isOwner(sender: WebContents): boolean {
  return owner !== null && !owner.isDestroyed() && owner === sender
}

// ── 存文章 ───────────────────────────────────────────────────────────

export type QfWriteFile = { name: string; text?: string; base64?: string }
export type QfWriteRequest = { dir: string; files: QfWriteFile[] }

/** 只许写在这几个根目录下面：当前工程目录、工程缓存、资产目录（主进程自己知道的），再加文档、桌面 */
async function allowedRoots(): Promise<string[]> {
  const info = await storageInfo().catch(() => null)
  return [app.getPath('documents'), app.getPath('desktop'), info?.projectDir ?? '', info?.projectCacheRoot ?? '', info?.assetRoot ?? ''].filter(Boolean).map((p) => resolve(p))
}

function inside(root: string, target: string): boolean {
  const rel = relative(root, target)
  return Boolean(rel) && !rel.startsWith('..') && !isAbsolute(rel)
}

const SAFE_NAME = /^[^\\/:*?"<>|\r\n]{1,120}$/

async function writeArticleFiles(req: QfWriteRequest): Promise<{ ok: boolean; dir?: string; paths?: string[]; message: string }> {
  if (!req || typeof req.dir !== 'string' || !Array.isArray(req.files) || !req.files.length || req.files.length > 12) return { ok: false, message: '参数不对' }
  const base = resolve(normalize(req.dir))
  if (!(await allowedRoots()).some(root => inside(root,base))) {
    return { ok:false, message:`请在工程或资产目录下为文章指定独立的文件夹：${base}` }
  }
  const entries = new Map<string,Buffer|string>()
  for (const f of req.files) {
    if (!f || typeof f.name !== 'string' || !SAFE_NAME.test(f.name) || /\.\.|[. ]$/.test(f.name) ||
        [...entries.keys()].some(name=>name.toLowerCase()===f.name.toLowerCase()))
      return { ok:false, message:`文件名无效或重复：${String(f?.name)}` }
    if (typeof f.text === 'string' && f.text.length <= 2_000_000) entries.set(f.name,f.text)
    else if (typeof f.base64 === 'string' && f.base64.length <= 40_000_000) entries.set(f.name,Buffer.from(f.base64,'base64'))
    else return {ok:false,message:`${f.name} 没有内容或超出长度限制`}
  }
  // Same title and minute (including concurrent writes) must not overwrite a previous revision.
  await mkdir(dirname(base), {recursive:true})
  let dir=base
  for (let revision=1;;revision++) {
    dir=revision===1 ? base : `${base}-${revision}`
    try { await mkdir(dir); break }
    catch(error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || revision>=10000) throw error }
  }
  const paths:string[]=[]
  try {
    for(const [name,data] of entries) {
      const target=join(dir,name)
      await writeFile(target,data,{flag:'wx'})
      paths.push(target)
    }
  } catch(error) {
    await rm(dir,{recursive:true,force:true}).catch(()=>undefined)
    throw error
  }
  mainLog('quickFlow', 'info', '存文章', { dir, 文件: req.files.map((f) => f.name) })
  return { ok: true, dir, paths, message: `存好了 ${paths.length} 个文件` }
}

// ── 人物画面铺满配音 ──────────────────────────────────────────────────

export type QfFitRequest = { videoPath: string; startSec: number; durationSec: number; targetSec: number; mode: 'pingpong' | 'loop'; fps: number }

/**
 * 截出 [startSec, startSec + durationSec] 这一段（不要声音），再按 mode 补到 targetSec：
 * - loop：同一段接着放；
 * - pingpong：正放 → 倒放 → 正放…（倒放按 2 秒一块分别倒、再倒序拼，FFmpeg 的 reverse 滤镜要把整段读进内存，整段倒会爆内存）。
 * 比 targetSec 长的直接截 targetSec。输出 H.264 MP4（对口型引擎读它）。
 */
async function fitPresenter(req: QfFitRequest): Promise<{ ok: boolean; path?: string; message: string }> {
  if (!req || typeof req.videoPath !== 'string' || !existsSync(req.videoPath)) return { ok: false, message: '人物视频找不到' }
  const target = Math.max(0.5, Math.min(3600, Number(req.targetSec) || 0))
  const dur = Math.max(0.3, Math.min(3600, Number(req.durationSec) || 0))
  const start = Math.max(0, Number(req.startSec) || 0)
  const fps = Math.max(10, Math.min(60, Math.round(Number(req.fps) || 30)))
  // 输出放在工程缓存里（不收主窗口给的目录）
  const info = await storageInfo().catch(() => null)
  const outDir = join(info?.projectCacheRoot || app.getPath('temp'), '快捷工作流')
  await mkdir(outDir, { recursive: true })
  const work = join(outDir, `qf-fit-${Date.now().toString(36)}`)
  await mkdir(work, { recursive: true })
  // 随包的 FFmpeg 是 LGPL 构建，没有 libx264：和导出一样按这台机器真有的编码器挑（libx264 → libopenh264 → NVENC）
  const names = availableCodecNames((await ffmpegEncoderList().catch(() => '')) ?? '')
  const codec = names.includes('libx264')
    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17']
    : names.includes('libopenh264')
      ? ['-c:v', 'libopenh264', '-b:v', '14M', '-maxrate', '20M']
      : ['-c:v', 'h264_nvenc', '-preset', 'p4', '-cq', '19']
  const enc = ['-an', ...codec, '-pix_fmt', 'yuv420p', '-r', String(fps)]
  const out = join(outDir, `人物画面-${Math.round(target)}秒-${Date.now().toString(36)}.mp4`)
  try {
    const fwd = join(work, 'fwd.mp4')
    const take = Math.min(dur, target)
    await runFfmpeg(['-y', '-ss', start.toFixed(3), '-t', take.toFixed(3), '-i', req.videoPath, ...enc, fwd], undefined, { 用途: '快捷工作流·截人物画面' })
    if (target <= dur + 0.02) {
      await rm(out, { force: true })
      await runFfmpeg(['-y', '-i', fwd, '-c', 'copy', out])
      return { ok: true, path: out, message: `人物视频比配音长，截了 ${take.toFixed(1)} 秒` }
    }
    const parts: string[] = [fwd]
    if (req.mode === 'pingpong') {
      const chunk = 2
      const n = Math.ceil(dur / chunk)
      const revChunks: string[] = []
      for (let i = 0; i < n; i += 1) {
        const p = join(work, `r${i}.mp4`)
        await runFfmpeg(['-y', '-ss', (i * chunk).toFixed(3), '-t', chunk.toFixed(3), '-i', fwd, '-vf', 'reverse', ...enc, p])
        revChunks.push(p)
      }
      const revList = join(work, 'rev.txt')
      await writeFile(revList, revChunks.reverse().map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'), 'utf8')
      const rev = join(work, 'rev.mp4')
      await runFfmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', revList, '-c', 'copy', rev])
      parts.push(rev)
    }
    const list: string[] = []
    let total = 0
    for (let i = 0; total < target + 0.1 && i < 4000; i += 1) {
      list.push(parts[i % parts.length])
      total += dur
    }
    const listFile = join(work, 'all.txt')
    await writeFile(listFile, list.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'), 'utf8')
    await runFfmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-t', target.toFixed(3), ...enc, out], undefined, { 用途: '快捷工作流·铺满配音' })
    return { ok: true, path: out, message: `人物视频 ${dur.toFixed(1)} 秒，${req.mode === 'pingpong' ? '往返播放' : '循环'}补到 ${target.toFixed(1)} 秒` }
  } catch (error) {
    mainError('quickFlow', '人物画面铺满配音失败', error, { videoPath: req.videoPath })
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => undefined)
  }
}

export function registerQuickFlowIpc(): void {
  handleLogged('quickFlow:open', (event) => {
    owner = event.sender
    openFlowWindow()
    return true
  })
  handleLogged('quickFlow:push', (event, next: unknown) => {
    // 窗口关着时也收（主窗口先推、窗口后开），但只收主窗口的
    if (owner && !isOwner(event.sender)) return false
    if (!owner) owner = event.sender
    if (!next || typeof next !== 'object') return false
    state = next as QfWindowState
    const w = liveWindow()
    if (w) w.webContents.send(QUICK_FLOW_STATE_CHANNEL, state)
    return true
  })
  handleLogged('quickFlow:state', () => state)
  handleLogged('quickFlow:act', (event, raw: unknown) => {
    const w = liveWindow()
    if (!w || event.sender !== w.webContents) return false
    const action = sanitizeQfAction(raw)
    if (!action) {
      mainLog('quickFlow', 'warn', '快捷工作流窗口发来的动作不合法，已丢弃')
      return false
    }
    if (!owner || owner.isDestroyed()) return false
    owner.send(QUICK_FLOW_ACTION_CHANNEL, action)
    return true
  })
  handleLogged('quickFlow:focusMain', () => {
    if (owner && !owner.isDestroyed()) BrowserWindow.fromWebContents(owner)?.focus()
    return true
  })
  // 这两件只给主窗口用（快捷工作流窗口不能直接写盘、跑 FFmpeg）
  handleLogged('quickFlow:writeFiles', (event, req: QfWriteRequest) => (liveWindow()?.webContents === event.sender ? { ok: false, message: '只有主窗口能存文件' } : writeArticleFiles(req)))
  handleLogged('quickFlow:fitPresenter', (event, req: QfFitRequest) => (liveWindow()?.webContents === event.sender ? { ok: false, message: '只有主窗口能用' } : fitPresenter(req)))
  handleLogged('quickFlow:close', () => {
    closeQuickFlowWindow()
    return true
  })
}

export function closeQuickFlowWindow(): void {
  const w = liveWindow()
  if (w) w.close()
  win = null
}
