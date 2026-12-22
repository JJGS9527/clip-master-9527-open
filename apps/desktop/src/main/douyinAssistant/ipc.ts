/**
 * 抖音助手的 IPC 和两个对话框之间的转发。
 *
 * 谁能调什么（按发消息的窗口认，不信参数）：
 * - 主窗口（AI 剪辑）：hello 报信息、打开窗口、查询、出 / 确认方案、转交任务给抖音助手、回复抖音助手要的剪辑工具结果；
 * - 抖音助手窗口：查询、出 / 确认方案、调四个剪辑工具（EDITOR_TOOLS_FOR_ASSISTANT）、转交任务给 AI 剪辑、回复转交来的任务。
 * 确认框都由主进程弹在发起的那个窗口上（publishPlan.ts / commentPlan.ts）。
 *
 * 防套娃：AI 剪辑正在等抖音助手做事时，抖音助手不能再转交回 AI 剪辑；反过来也一样。
 */
import { BrowserWindow, dialog, type WebContents } from 'electron'
import { randomUUID } from 'node:crypto'
import { readdir, stat } from 'node:fs/promises'
import { basename, dirname, extname, join } from 'node:path'
import {
  DA_EDITOR_REQUEST_CHANNEL,
  DA_NAVIGATE_CHANNEL,
  DA_STATE_CHANNEL,
  DA_TASK_CHANNEL,
  isEditorToolForAssistant,
  type DaEditorInfo,
  type DaEditorRequest,
  type DaEditorRequestBody,
  type DaJobSource,
  type DaNavigate,
  type DaPublishDraft,
  type DaQuery,
  type DaSettings,
  type DaState,
  type DaTaskReply
} from '../../shared/douyinAssistant'
import type { AgentToolDef } from '../../shared/agentChat'
import { registerDouyinCliIpc } from '../douyinCli/ipc'
import { douyinCli } from '../douyinCli/service'
import { exportDirInfo } from '../exportDir'
import { mainLog } from '../fileLog'
import { handleLogged } from '../ipcLog'
import { registerMediaFiles } from '../paths'
import { confirmComments, planComments, stopBatch, waitBatch } from './commentPlan'
import { confirmPublish, IMAGE_EXT, isMediaFile, planPublish, VIDEO_EXT } from './publishPlan'
import { runQuery } from './query'
import { cancelDaJob, daRunning, kickDaScheduler, setDaRunningListener, startDaScheduler, stopDaScheduler } from './runner'
import { allBatches, allDaJobs, daSettings, findDaJob, patchDaJob, removeDaJob, setDaChangeListener, setDaSettings } from './store'
import { closeDaWindow, daWindow, markDaWindowReady, openDaWindow, openDaWindowReady, setDaWindowClosedListener } from './window'

let owner: WebContents | null = null
let editorInfo: DaEditorInfo | null = null

const ownerAlive = (): WebContents | null => (owner && !owner.isDestroyed() ? owner : null)
const isOwner = (sender: WebContents): boolean => ownerAlive() === sender
const isAssistant = (sender: WebContents): boolean => daWindow()?.webContents === sender
const sourceOf = (sender: WebContents): DaJobSource => (isOwner(sender) ? 'editorChat' : 'assistantChat')
/** 实验功能关着（主窗口说的）：写操作一律拒绝 */
const disabled = (): boolean => editorInfo?.enabled === false
const OFF = '「抖音助手」实验功能关着：到主窗口「设置 → 实验功能」里打开'

export function daState(): DaState {
  const busy = douyinCli().current()
  const tools: AgentToolDef[] = editorInfo?.editorTools ?? []
  return {
    jobs: allDaJobs(),
    running: daRunning(),
    batches: allBatches(),
    settings: daSettings(),
    editor: editorInfo && ownerAlive() ? { ...editorInfo, connected: true } : { connected: false, ...(editorInfo ? { enabled: editorInfo.enabled } : {}), editorTools: tools },
    cliBusy: busy ? { ...busy, waiting: douyinCli().waiting() } : null
  }
}

let pushTimer: ReturnType<typeof setTimeout> | null = null
function pushState(): void {
  if (pushTimer) return
  pushTimer = setTimeout(() => {
    pushTimer = null
    const w = daWindow()
    if (w) w.webContents.send(DA_STATE_CHANNEL, daState())
  }, 150)
}

// ── 转发：抖音助手 → 主窗口（剪辑工具 / 转交任务） ─────────────────

type Pending = { resolve: (v: DaTaskReply) => void; timer: ReturnType<typeof setTimeout> }
const editorPending = new Map<string, Pending>()
const assistantPending = new Map<string, Pending>()
/** 正在进行的转交：AI 剪辑 → 抖音助手 / 抖音助手 → AI 剪辑 */
let editorToAssistant = 0
let assistantToEditor = 0

function callEditor(req: DaEditorRequestBody, timeoutMs: number): Promise<DaTaskReply> {
  const target = ownerAlive()
  if (!target) return Promise.resolve({ ok: false, content: '主窗口（AI 剪辑）没连上：回到主窗口，从菜单栏「抖音助手」重新打开这个窗口' })
  const reqId = randomUUID()
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      editorPending.delete(reqId)
      resolve({ ok: false, content: `主窗口 ${Math.round(timeoutMs / 60_000)} 分钟没回话（${req.kind === 'tool' ? req.name : '转交的任务'}）` })
    }, timeoutMs)
    editorPending.set(reqId, { resolve, timer })
    target.send(DA_EDITOR_REQUEST_CHANNEL, { ...req, reqId } as DaEditorRequest)
  })
}

function settle(map: Map<string, Pending>, reqId: unknown, reply: unknown): boolean {
  if (typeof reqId !== 'string') return false
  const p = map.get(reqId)
  if (!p) return false
  map.delete(reqId)
  clearTimeout(p.timer)
  const r = (reply && typeof reply === 'object' ? reply : {}) as Partial<DaTaskReply>
  p.resolve({ ok: r.ok === true, content: typeof r.content === 'string' ? r.content.slice(0, 200_000) : '' })
  return true
}

function failAll(map: Map<string, Pending>, content: string): void {
  for (const [id, p] of map) {
    clearTimeout(p.timer)
    p.resolve({ ok: false, content })
    map.delete(id)
  }
}

async function askAssistant(text: string): Promise<DaTaskReply> {
  if (assistantToEditor > 0) return { ok: false, content: '抖音助手正在等 AI 剪辑做事（是它转交过来的），不能再转交回去：直接在这边把事情做完' }
  const w = await openDaWindowReady()
  if (!w) return { ok: false, content: '抖音助手窗口打不开' }
  const reqId = randomUUID()
  editorToAssistant += 1
  try {
    return await new Promise<DaTaskReply>((resolve) => {
      const timer = setTimeout(() => {
        assistantPending.delete(reqId)
        resolve({ ok: false, content: '抖音助手 2 小时没做完，先停了' })
      }, 2 * 3600_000)
      assistantPending.set(reqId, { resolve, timer })
      w.webContents.send(DA_TASK_CHANNEL, { reqId, text: text.slice(0, 20_000) })
    })
  } finally {
    editorToAssistant -= 1
  }
}

// ── 导出目录里最近的视频（发布页「选视频」） ─────────────────────

async function recentVideos(): Promise<Array<{ path: string; name: string; size: number; modifiedAt: number; cover?: string }>> {
  const dir = exportDirInfo().dir
  const names = await readdir(dir).catch(() => [] as string[])
  const out: Array<{ path: string; name: string; size: number; modifiedAt: number; cover?: string }> = []
  for (const name of names) {
    if (!VIDEO_EXT.has(extname(name).toLowerCase())) continue
    const path = join(dir, name)
    const info = await stat(path).catch(() => null)
    if (!info?.isFile()) continue
    const stem = join(dirname(path), basename(path, extname(path)))
    // 随视频导出的同名封面：抖音竖屏优先 3:4 / 9:16
    const cover = [`${stem}-3x4.png`, `${stem}-9x16.png`, `${stem}-3x4.jpg`, `${stem}-9x16.jpg`, `${stem}.png`, `${stem}.jpg`, `${stem}-封面.png`].find((p) => isMediaFile(p, IMAGE_EXT))
    out.push({ path, name, size: info.size, modifiedAt: info.mtimeMs, ...(cover ? { cover } : {}) })
  }
  const list = out.sort((a, b) => b.modifiedAt - a.modifiedAt).slice(0, 30)
  registerMediaFiles(list.flatMap((v) => (v.cover ? [v.cover] : [])))
  return list
}

export function registerDouyinAssistantIpc(): void {
  registerDouyinCliIpc()
  setDaChangeListener(pushState)
  setDaRunningListener(pushState)
  setDaWindowClosedListener(() => {
    failAll(assistantPending, '抖音助手窗口关了，任务没做完')
    // 窗口关了，它要的剪辑工具结果没人收了：不用管（主窗口回话时找不到会丢掉）
  })
  startDaScheduler()
  // 官方组件排队 / 空闲时窗口上要更新「正在做什么」
  setInterval(() => {
    if (daWindow() && douyinCli().current()) pushState()
  }, 2000)

  handleLogged('douyinAssistant:open', (event, tab: unknown) => {
    if (!daWindow()) owner = isAssistant(event.sender) ? owner : event.sender
    if (disabled()) return { ok: false, message: OFF }
    const w = openDaWindow()
    if (typeof tab === 'string') w.webContents.send(DA_NAVIGATE_CHANNEL, { tab } as DaNavigate)
    return { ok: true, message: '已打开抖音助手' }
  })
  // 主窗口挂载 / 设置变化时报一次：实验开关、AI 剪辑选的模型、能调的剪辑工具说明
  handleLogged('douyinAssistant:hello', (event, info: unknown) => {
    if (isAssistant(event.sender)) return false
    owner = event.sender
    const i = (info && typeof info === 'object' ? info : {}) as Partial<DaEditorInfo>
    editorInfo = {
      enabled: i.enabled === true,
      ...(typeof i.providerId === 'string' ? { providerId: i.providerId } : {}),
      ...(typeof i.modelId === 'string' ? { modelId: i.modelId } : {}),
      ...(typeof i.projectName === 'string' ? { projectName: i.projectName.slice(0, 80) } : {}),
      editorTools: Array.isArray(i.editorTools) ? (i.editorTools as AgentToolDef[]).filter((t) => t && isEditorToolForAssistant(String(t.name))) : []
    }
    pushState()
    return true
  })
  handleLogged('douyinAssistant:ready', (event) => {
    if (!isAssistant(event.sender)) return false
    markDaWindowReady()
    return daState()
  })
  handleLogged('douyinAssistant:state', () => daState())
  handleLogged('douyinAssistant:query', (_event, q: DaQuery) => runQuery(q))
  handleLogged('douyinAssistant:planPublish', (event, draft: DaPublishDraft) =>
    disabled() ? { ok: false as const, message: OFF } : planPublish({ ...(draft ?? ({} as DaPublishDraft)), source: isOwner(event.sender) ? 'editorChat' : draft?.source === 'assistantChat' ? 'assistantChat' : 'window' })
  )
  handleLogged('douyinAssistant:confirmPublish', (event, planId: unknown) => (disabled() ? { ok: false, message: OFF } : confirmPublish(planId, BrowserWindow.fromWebContents(event.sender))))
  handleLogged('douyinAssistant:jobAct', (_event, id: unknown, action: unknown) => {
    const job = typeof id === 'string' ? findDaJob(id) : undefined
    if (!job) return { ok: false, message: '任务不在了' }
    switch (action) {
      case 'cancel':
        return cancelDaJob(job.id) ? { ok: true, message: '已请求停止（正在传的写请求结果可能不确定，任务里会写清）' } : { ok: false, message: '这条现在没在发' }
      case 'remove':
        if (job.status === 'running') return { ok: false, message: '正在发，先停止' }
        removeDaJob(job.id)
        return { ok: true, message: '删掉了任务（已经发出去的作品不受影响）' }
      case 'publish':
        if (job.status !== 'uploaded' || !job.remote?.videoId) return { ok: false, message: '这条不是「已上传未发布」的状态' }
        patchDaJob(job.id, { status: 'pending', confirmPublish: true, message: '排队投稿' })
        kickDaScheduler()
        return { ok: true, message: '已排进队列：用已经传上去的视频投稿' }
      case 'resubmit':
        if (job.status === 'running' || job.status === 'done') return { ok: false, message: '这条现在不能重新投稿' }
        patchDaJob(job.id, { status: 'pending', resubmit: true, message: '排队重新投稿' })
        kickDaScheduler()
        return { ok: true, message: '已排进队列：重新投稿' }
      case 'retry':
        if (job.status === 'running' || job.status === 'done') return { ok: false, message: '这条现在不用重试' }
        patchDaJob(job.id, { status: 'pending', message: '排队重试', ...(job.scheduleAt && job.scheduleAt < Date.now() ? { scheduleAt: null } : {}) })
        kickDaScheduler()
        return { ok: true, message: '已排进队列' }
      default:
        return { ok: false, message: '不认识的操作' }
    }
  })
  handleLogged('douyinAssistant:planComments', (event, items: unknown) => (disabled() ? { ok: false, message: OFF, problems: [] } : planComments(items, sourceOf(event.sender))))
  handleLogged('douyinAssistant:confirmComments', (event, planId: unknown) => (disabled() ? { ok: false, message: OFF } : confirmComments(planId, BrowserWindow.fromWebContents(event.sender))))
  handleLogged('douyinAssistant:waitBatch', (_event, id: unknown) => waitBatch(id))
  handleLogged('douyinAssistant:stopBatch', (_event, id: unknown) => stopBatch(id))
  handleLogged('douyinAssistant:settings', (_event, patch: unknown) => {
    if (patch && typeof patch === 'object') setDaSettings(patch as Partial<DaSettings>)
    return daState()
  })
  handleLogged('douyinAssistant:recentVideos', () => recentVideos())
  handleLogged('douyinAssistant:pickFile', async (event, kind: unknown) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const video = kind !== 'image'
    const options: Electron.OpenDialogOptions = {
      title: video ? '选要发到抖音的视频' : '选封面图',
      ...(video ? { defaultPath: exportDirInfo().dir } : {}),
      properties: ['openFile'],
      filters: [video ? { name: '视频', extensions: [...VIDEO_EXT].map((e) => e.slice(1)) } : { name: '图片', extensions: [...IMAGE_EXT].map((e) => e.slice(1)) }]
    }
    const picked = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    const path = picked.canceled ? '' : picked.filePaths[0] ?? ''
    if (!path || !isMediaFile(path, video ? VIDEO_EXT : IMAGE_EXT)) return null
    registerMediaFiles([path])
    return path
  })
  // AI 剪辑要用户扫码：打开抖音助手的账号页并发起扫码（二维码在那个窗口里给用户看）
  handleLogged('douyinAssistant:showLogin', (event) => {
    if (!daWindow() && !isAssistant(event.sender)) owner = event.sender
    if (disabled()) return { ok: false, message: OFF }
    const w = openDaWindow()
    w.webContents.send(DA_NAVIGATE_CHANNEL, { tab: 'account', startLogin: true } as DaNavigate)
    return { ok: true, message: '已在抖音助手窗口打开扫码登录：请用户在那个窗口里用抖音扫码' }
  })

  // 抖音助手 → 主窗口
  handleLogged('douyinAssistant:editorTool', (event, name: unknown, args: unknown) => {
    if (!isAssistant(event.sender)) return { ok: false, content: '只有抖音助手窗口能用' }
    if (typeof name !== 'string' || !isEditorToolForAssistant(name)) return { ok: false, content: `抖音助手不能调这个剪辑工具：${String(name)}` }
    mainLog('douyinAssistant', 'info', '抖音助手调剪辑工具', { 工具: name })
    return callEditor({ kind: 'tool', name, args: typeof args === 'string' ? args.slice(0, 100_000) : '{}' }, name === 'export_video' ? 3 * 3600_000 : 5 * 60_000)
  })
  handleLogged('douyinAssistant:askEditor', async (event, text: unknown) => {
    if (!isAssistant(event.sender)) return { ok: false, content: '只有抖音助手窗口能用' }
    if (editorToAssistant > 0) return { ok: false, content: 'AI 剪辑正在等抖音助手做事（是它转交过来的），不能再转交回去：直接在这边把事情做完，或者用能直接调的剪辑工具' }
    if (typeof text !== 'string' || !text.trim()) return { ok: false, content: '要转交的事情没写' }
    assistantToEditor += 1
    try {
      mainLog('douyinAssistant', 'info', '抖音助手转交任务给 AI 剪辑', { 字数: text.length })
      return await callEditor({ kind: 'task', text: text.slice(0, 20_000) }, 3 * 3600_000)
    } finally {
      assistantToEditor -= 1
    }
  })
  handleLogged('douyinAssistant:editorReply', (event, reqId: unknown, reply: unknown) => (isOwner(event.sender) ? settle(editorPending, reqId, reply) : false))

  // 主窗口 → 抖音助手
  handleLogged('douyinAssistant:askAssistant', async (event, text: unknown) => {
    if (isAssistant(event.sender)) return { ok: false, content: '抖音助手不能转交给自己' }
    owner = event.sender
    if (disabled()) return { ok: false, content: OFF }
    if (typeof text !== 'string' || !text.trim()) return { ok: false, content: '要转交的事情没写' }
    mainLog('douyinAssistant', 'info', 'AI 剪辑转交任务给抖音助手', { 字数: text.length })
    return askAssistant(text)
  })
  handleLogged('douyinAssistant:taskReply', (event, reqId: unknown, reply: unknown) => (isAssistant(event.sender) ? settle(assistantPending, reqId, reply) : false))
}

/** 主窗口关了：抖音助手窗口一起关，在等的都结束 */
export function closeDouyinAssistant(): void {
  failAll(editorPending, '主窗口关了')
  failAll(assistantPending, '主窗口关了')
  closeDaWindow()
}

export function stopDouyinAssistant(): void {
  stopDaScheduler()
  stopBatch()
}
