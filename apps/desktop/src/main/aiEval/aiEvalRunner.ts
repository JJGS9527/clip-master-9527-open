/**
 * 测评采集器的主进程部分（三维动效 风格21「AI 剪辑大测评」）：让一个参赛模型在 AI 客户端里剪一条，全程录两路屏。
 *
 * 一次 aiEval:runOne：
 * 1. 找到豆包电脑版的主窗口；两个窗口都最大化（两块屏各占一块，一块屏时豆包在前、剪辑高手9527 在后，PrintWindow 被挡住也拍得到）；
 * 2. 新开工作任务 → 切到指定模型（读回按钮上的模型名，写进结果）→ 两路逐帧截图开始录；
 * 3. 粘贴提示词、回车；从这一刻起计时；
 * 4. 盯着 MCP：每一次工具调用都算动静。export_video 成功、之后 idleDoneSec 没有新调用 = 剪完；
 *    没导出、又 askIdleSec 没动静 = 多半在等人回答：自动回一句「按你推荐的做法直接继续」（最多 maxAutoReply 次，次数记进结果）；
 *    超过 timeoutMin 分钟 = 超时；一直没有调用 = 客户端没连上剪辑高手9527；
 * 5. 超时 / 中止时点豆包的停止键、等 MCP 安静；停止录屏，两路补齐空格后编成 MP4；找导出目录里这段时间新出的成片。
 *
 * 跑的时候占用键盘鼠标（只在粘贴、回车时短暂用一下，平时只用 UI 自动化）；渲染进程调用前要先提示用户。
 */
import { app, BrowserWindow, desktopCapturer, globalShortcut, screen, type IpcMainInvokeEvent, type WebContents } from 'electron'
import { copyFileSync, existsSync, linkSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { dirname, extname, join } from 'node:path'
import { runFfmpeg, runFfprobeJson } from '../ffmpeg'
import { mainLog } from '../fileLog'
import { handleLogged } from '../ipcLog'
import { exportDirInfo } from '../exportDir'
import { registerMediaFiles } from '../paths'
import { mcpStatus, onMcpCallEvent, type McpCallEvent } from '../mcp/mcpServer'
import { doubaoLaunch, doubaoModelOptions, doubaoNewTask, doubaoWindow } from './doubaoDesktop'
import { stdioInfo } from '../mcp/stdioBridge'
import { AI_EVAL_PROGRESS_CHANNEL, AI_EVAL_STOP_ACCELERATOR, AI_EVAL_STOP_KEYS_LABEL, type AiEvalProgressEvent } from '../../shared/aiClients'
import { clientDriver } from './clients'
import { stopWinHelper, win } from './winHelper'
import { evalEncoder, withExt } from './aiEvalEncode'

export type AiEvalRunRequest = {
  runDir: string
  id: string
  model?: string
  prompt: string
  timeoutMin?: number
  idleDoneSec?: number
  askIdleSec?: number
  autoReply?: boolean
  maxAutoReply?: number
  replyText?: string
  fps?: number
  /** 参赛客户端（shared/aiClients.ts，默认 doubao-desktop 豆包电脑版） */
  client?: string
  /** 客户端的 exe（没开时用它打开；不给自己找） */
  clientExe?: string
  /** 客户端没开时自动打开（默认 true） */
  autoLaunch?: boolean
  /** 客户端里剪辑高手9527 连接器的名字（默认 kb-clip-open） */
  connectorName?: string
  /** 不摆窗口（用户自己摆好了） */
  keepLayout?: boolean
  /**
   * 豆包弹「是否允许…」（要在本机跑终端命令、删文件）时：deny = 替用户点「拒绝」（默认，测评只该用剪辑高手9527 的工具）；
   * wait = 不管，等用户自己点（期间不算没动静）。不提供「允许」：无人值守时替用户放行本机操作不安全。
   */
  permission?: 'deny' | 'wait'
}

export type AiEvalRunResult = {
  ok: boolean
  message: string
  id: string
  model: string
  client: string
  timeSec: number
  calls: number
  failedCalls: number
  asks: number
  /** 豆包要做本机操作、被拒绝了几次 */
  denied?: number
  exported: boolean
  result: string
  editorRec: string
  clientRec: string
  startedAt: string
  endedAt: string
  ending: 'done' | 'timeout' | 'no-calls' | 'cancelled' | 'error'
  log: string[]
  /** 两路录屏第 0 帧的时刻（毫秒时间戳）：渲染进程录的系统声音按它对齐 */
  recStartedAt?: number
}

let cancelFlag = false
let running = false

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

function hwndOf(w: BrowserWindow): number {
  const buf = w.getNativeWindowHandle()
  return buf.length >= 8 ? Number(buf.readBigUInt64LE(0)) : buf.readUInt32LE(0)
}

const frameName = (n: number): string => `f${String(n).padStart(6, '0')}.jpg`

/**
 * 补齐帧号：小助手按时间格编号，拍不到的格子（窗口最小化、被藏起来、PrintWindow 卡住）是空的。
 * ffmpeg 的图片序列遇到空号就停（2026-12-06 实测：剪辑软件那一路 2081 张只编进去 1283 张），
 * 所以空的格子拿前一张补（开头空的拿第一张），一直补到 slots 格：两路录屏一样长、时间轴对得上。
 * 返回补了几张。
 */
function fillFrameGaps(dir: string, slots: number): number {
  const nums = readdirSync(dir).filter((f) => /^f\d{6}\.jpg$/.test(f)).map((f) => Number(f.slice(1, 7)))
  if (!nums.length) return 0
  const have = new Set(nums)
  const top = Math.max(slots - 1, ...nums)
  let prev = Math.min(...nums)
  let filled = 0
  for (let n = 0; n <= top; n++) {
    if (have.has(n)) {
      prev = n
      continue
    }
    const dst = join(dir, frameName(n))
    try {
      linkSync(join(dir, frameName(prev)), dst)
    } catch {
      copyFileSync(join(dir, frameName(prev)), dst)
    }
    filled += 1
  }
  return filled
}

/** 测评采集器正在跑（录着屏、盯着豆包）：鼠标键盘操控的录屏不能同时开（小助手只有一套录制） */
export function aiEvalBusy(): boolean {
  return running
}

/** 帧目录编成 MP4（fps 跟录的一致；空号先补齐到 slots 格；没帧返回空串）。desktopControl 的 record_stop 也用它 */
export async function encodeFrames(dir: string, fps: number, out: string, slots: number): Promise<{ file: string; filled: number }> {
  const count = existsSync(dir) ? readdirSync(dir).filter((f) => /^f\d{6}\.jpg$/.test(f)).length : 0
  if (count < 2) return { file: '', filled: 0 }
  const filled = fillFrameGaps(dir, slots)
  const first = await runFfprobeJson(join(dir,'f000000.jpg')) as { streams?: { width?: number; height?: number }[] }
  const w = first.streams?.[0]?.width, h = first.streams?.[0]?.height
  if (!w || !h) throw new Error('无法确定测评录屏像素，已保留原帧')
  const enc = await evalEncoder(h, { width:w, fps })
  const target = withExt(out, enc.ext)
  await runFfmpeg(['-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(fps), '-start_number', '0', '-i', join(dir, 'f%06d.jpg'), '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p', ...enc.args, ...(enc.ext === '.mp4' ? ['-movflags', '+faststart'] : []), target], undefined, { 用途: 'AI 测评录屏' })
  if (!existsSync(target)) return { file: '', filled }
  // 卡住的截图线程可能晚一步往目录里写最后一张，删不掉就留着（下一次开录前会再清）
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
  } catch {
    /* 留着 */
  }
  registerMediaFiles([target])
  return { file: target, filled }
}

/** 导出目录里 since 之后新写出来的视频，取最新的一个 */
function newestExport(since: number): string {
  try {
    const dir = exportDirInfo().dir
    const vids = readdirSync(dir)
      .filter((f) => /\.(mp4|mov|webm|mkv)$/i.test(f))
      .map((f) => ({ f: join(dir, f), t: statSync(join(dir, f)).mtimeMs }))
      .filter((x) => x.t >= since)
      .sort((a, b) => b.t - a.t)
    return vids[0]?.f ?? ''
  } catch {
    return ''
  }
}

async function runOne(event: IpcMainInvokeEvent, req: AiEvalRunRequest): Promise<AiEvalRunResult> {
  const log: string[] = []
  // 进度推给界面（测评进度面板）：每一步、每一行日志、每 2 秒一次计数
  const sender: WebContents = event.sender
  const send = (p: AiEvalProgressEvent): void => {
    if (!sender.isDestroyed()) sender.send(AI_EVAL_PROGRESS_CHANNEL, { id: req.id, ...p })
  }
  const note = (s: string): void => {
    log.push(`${new Date().toISOString().slice(11, 19)} ${s}`)
    mainLog('aiEval', 'info', s, { 模型: req.model, 编号: req.id })
    send({ note: s })
  }
  const phase = (p: string): void => send({ phase: p })
  const startedAt = new Date()
  const base: AiEvalRunResult = { ok: false, message: '', id: req.id, model: req.model ?? '', client: req.client || 'doubao-desktop', timeSec: 0, calls: 0, failedCalls: 0, asks: 0, exported: false, result: '', editorRec: '', clientRec: '', startedAt: startedAt.toISOString(), endedAt: '', ending: 'error', log }
  if (running) return { ...base, message: '已经有一个测评在跑' }
  const driver = clientDriver(req.client)
  if (typeof driver === 'string') return { ...base, message: driver }
  running = true
  cancelFlag = false
  const fps = Math.min(6, Math.max(1, req.fps ?? 3))
  const dir = join(req.runDir, req.id)
  mkdirSync(dir, { recursive: true })
  const dirA = join(dir, 'frames-editor')
  const dirB = join(dir, 'frames-client')
  let recording = false
  let off: (() => void) | null = null
  let restoreLayout: (() => Promise<void>) | null = null
  /** 两个窗口录制时该占的屏幕矩形（物理像素）：[剪辑高手9527, 豆包]；不摆窗口时是 null */
  let fullRect: [Electron.Rectangle, Electron.Rectangle] | null = null
  try {
    const appWin = BrowserWindow.fromWebContents(event.sender)
    if (!appWin) return { ...base, message: '找不到剪辑高手9527 的主窗口' }
    // MCP 接口没在监听（刚启动、端口被占）时客户端连不上：等它起来，最多 60 秒
    phase('检查 MCP 接口')
    for (let i = 0; i < 30 && !mcpStatus(false).running && !cancelFlag; i += 1) await sleep(2000)
    if (!mcpStatus(false).running) return { ...base, message: `MCP 接口没在监听（设置 → MCP 接口 看看开关和端口，端口被别的程序占着也起不来）：${driver.label}连不上剪辑高手9527` }
    // 客户端没开（或缩在托盘里）：自动打开，等到界面能用
    let found = await driver.findWindow()
    if (!found) {
      if (req.autoLaunch === false) return { ...base, message: `${driver.label}没开（或主窗口找不到）：先打开它并登录` }
      phase(`打开${driver.label}`)
      const launched = await driver.launch(req.clientExe)
      note(launched.message)
      if (!launched.ok || !launched.win) return { ...base, message: launched.message }
      found = launched.win
    }
    const db = found
    note(`${driver.label}主窗口 ${db.hwnd}「${db.title}」`)
    // 开跑前检查连接器（豆包的 kb-clip-open 启动失败后不会自己重试，2026-12-10）：没连上这一份剪辑高手9527 就去修
    phase('检查连接器')
    const cc = await driver.ensureConnector(db.hwnd, { bridgeScript: stdioInfo().script, connectorName: req.connectorName || 'kb-clip-open', waitSec: 30, note })
    note(`连接器：${cc.message}`)
    if (!cc.ok) return { ...base, message: cc.message }
    if (cancelFlag) return { ...base, message: '用户中止', ending: 'cancelled' }
    /*
     * ① 摆窗口：两个窗口都最大化录（用户 2026-12-06 要求；半屏时剪辑软件的菜单栏挤成竖排字、豆包的模型名也被藏起来）。
     *    有两块屏：剪辑高手9527 放到豆包不在的那块屏上最大化；只有一块屏：两个都在这块屏上最大化，豆包在前面
     *    （要往它的输入框里粘贴），剪辑高手9527 在后面——PrintWindow 被挡住也拍得到，主窗口关了后台节流，挡住时照常画。
     *    跑完放回原样。
     */
    if (req.keepLayout && db.min) {
      await win('show', { hwnd: db.hwnd, state: 4 })
      await sleep(1200)
    }
    if (!req.keepLayout) {
      const appWasMax = appWin.isMaximized()
      const appWasMin = appWin.isMinimized()
      const appBounds = appWin.getNormalBounds()
      const [dx, dy, dw, dh] = db.rect.split(',').map(Number)
      const dbWasMin = db.min
      const dbWasMax = db.max === true
      restoreLayout = async () => {
        if (appWin.isMaximized()) appWin.unmaximize()
        appWin.setBounds(appBounds)
        if (appWasMax) appWin.maximize()
        if (appWasMin) appWin.minimize()
        // 豆包：原来最小化的最小化回去（SW_MINIMIZE）；原来最大化的留着；原来摆着的还原（SW_RESTORE）再放回原位置和大小
        if (dbWasMin) await win('show', { hwnd: db.hwnd, state: 6 })
        else if (!dbWasMax) {
          await win('show', { hwnd: db.hwnd, state: 9 })
          if (dw > 100 && dh > 100) await win('place', { hwnd: db.hwnd, x: dx, y: dy, w: dw, h: dh })
        }
      }
      const displays = screen.getAllDisplays()
      // 豆包现在在哪块屏（最小化着的坐标是 -32000，按主屏算）
      const dbDisplay = dbWasMin || dx < -30000 ? screen.getPrimaryDisplay() : screen.getDisplayNearestPoint(screen.screenToDipPoint({ x: dx + dw / 2, y: dy + dh / 2 }))
      const other = displays.find((d) => d.id !== dbDisplay.id)
      const target = other ?? dbDisplay
      if (appWin.isMinimized()) appWin.restore()
      if (appWin.isMaximized()) appWin.unmaximize()
      const wa = target.workArea
      appWin.setBounds({ x: wa.x + 40, y: wa.y + 40, width: Math.max(800, wa.width - 80), height: Math.max(600, wa.height - 80) })
      appWin.maximize()
      await sleep(400)
      // 豆包最大化（SW_MAXIMIZE，同时拉到前面）
      if (dbWasMin) {
        await win('show', { hwnd: db.hwnd, state: 4 })
        await sleep(600)
      }
      await win('show', { hwnd: db.hwnd, state: 3 })
      // 录着录着被最小化了要还原时，不抢焦点地还原再铺满它那块屏的工作区（不用 SW_MAXIMIZE：它会把窗口拉到最前面）
      fullRect = [screen.dipToScreenRect(null, target.workArea), screen.dipToScreenRect(null, dbDisplay.workArea)]
      note(other ? `摆窗口：豆包在一块屏上最大化，剪辑高手9527 在另一块屏上最大化` : '摆窗口：两个窗口都在主屏上最大化，豆包在前面')
      await sleep(900)
    }
    // ② 新任务、切模型
    phase('新开任务、切模型')
    const nt = await driver.newTask(db.hwnd)
    if (!nt.ok) return { ...base, message: nt.message }
    if (nt.message) note(`新开任务：${nt.message}`)
    let model = await driver.currentModel(db.hwnd)
    if (req.model) {
      const set = await driver.setModel(db.hwnd, req.model)
      note(`切模型：${set.message}`)
      if (!set.ok) {
        const opts = await driver.modelOptions(db.hwnd)
        return { ...base, message: `${set.message}${opts.options.length ? `（${driver.label}里能选：${opts.options.join('、')}）` : ''}` }
      }
      model = set.current
    }
    base.model = model || req.model || ''
    // ③ 开录、发提示词
    // 先停掉可能残留的录制，再清帧目录（目录里还有文件在写时 rmdir 会 ENOTEMPTY：重试几次）
    await win('rec_stop')
    for (const d of [dirA, dirB]) {
      for (let k = 0; k < 5; k += 1) {
        try {
          rmSync(d, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
          break
        } catch {
          await sleep(400)
        }
      }
      mkdirSync(d, { recursive: true })
    }
    // 保留两路窗口的实际像素，采集端只限制 4K 边界。
    const appHwnd = hwndOf(appWin)
    const rec = await win('rec_start', { hwnds: [appHwnd, db.hwnd], dirs: [dirA, dirB], fps, maxW: 3840 })
    if (!rec.ok) return { ...base, message: `录屏没开起来：${rec.message}` }
    recording = true
    base.recStartedAt = Date.now()
    // 最小化监视：哪个窗口、什么时候、那一刻前台是谁（查「录着录着被最小化」是谁干的），一来就还原
    await win('minwatch_start', { hwnds: [appHwnd, db.hwnd] }).catch(() => undefined)
    let calls = 0
    let failed = 0
    let inFlight = 0
    let exported = false
    let lastActivity = Date.now()
    let firstCall = 0
    let lastTool = ''
    off = onMcpCallEvent((e: McpCallEvent) => {
      lastActivity = Date.now()
      if (e.phase === 'start') {
        inFlight += 1
        lastTool = e.tool
        if (!firstCall) firstCall = e.at
        return
      }
      if (e.phase === 'detached') {
        calls += 1
        return
      }
      inFlight = Math.max(0, inFlight - 1)
      if (!e.ok) failed += 1
      // 转后台的那次在 detached 时已经记过一次调用
      if (!e.bg) calls += 1
      if (/export_video/.test(e.tool) && e.ok) exported = true
    })
    await sleep(1200)
    phase('发提示词')
    const sent = await driver.send(db.hwnd, req.prompt)
    if (!sent.ok) return { ...base, message: `提示词没发出去：${sent.message}` }
    const t0 = Date.now()
    lastActivity = t0
    note('提示词已发送，开始计时')
    phase(`${base.model || driver.label}在剪`)
    // ④ 盯着
    const timeout = (req.timeoutMin ?? 40) * 60_000
    const idleDone = (req.idleDoneSec ?? 45) * 1000
    const askIdle = (req.askIdleSec ?? 90) * 1000
    const maxReply = req.maxAutoReply ?? 3
    let asks = 0
    let ending: AiEvalRunResult['ending'] = 'done'
    let doneAt = 0
    // 录屏体检：每 10 秒问一次小助手，哪一路超过 10 秒没拍到画面就记一笔（最小化 / 被藏起来 / 卡住），恢复了再记一笔
    const recNames = ['剪辑高手9527', driver.label]
    const recGap = [false, false]
    const restores = [0, 0]
    let tick = 0
    const checkRec = async (): Promise<void> => {
      const st = await win('rec_status', {}, 5000).catch(() => null)
      const raw = st && typeof st.status === 'string' ? st.status : ''
      if (!raw) return
      const [slotsRaw, ...wins] = raw.split(';')
      const slotNow = Number(slotsRaw)
      wins.forEach((w, i) => {
        const [lastRaw, , why, sinceRaw] = w.split('|')
        const behindSec = (slotNow - 1 - Number(lastRaw)) / fps
        const stuckSec = Number(sinceRaw) / 1000
        const bad = behindSec > 10 || stuckSec > 10
        if (bad && !recGap[i]) {
          recGap[i] = true
          const reason = stuckSec > 10 ? `截图卡住 ${Math.round(stuckSec)} 秒（窗口没响应）` : why === 'min' ? '窗口最小化了' : why === 'hidden' ? '窗口被藏起来了' : why === 'gone' ? '窗口关掉了' : why ? `拍不到（${why}）` : '拍不到'
          note(`录屏：${recNames[i] ?? `第 ${i + 1} 路`}${reason}，这段用前一张补`)
        }
        // 干着活窗口被最小化了（2026-12-06 实测：豆包、剪辑高手9527 都出现过，原因不明）：不抢焦点地还原，录屏接着拍；
        // 每个窗口最多还原 5 次，免得和用户较劲（用户自己点了最小化，还原几次以后就随他）
        if (bad && why === 'min' && restores[i] < 5) {
          restores[i] += 1
          const n2 = restores[i]
          const hwnd = i === 0 ? hwndOf(appWin) : db.hwnd
          const rect = fullRect?.[i]
          void win('show', { hwnd, state: 4 })
            .then(async (r) => {
              if (r.ok && rect) await win('place', { hwnd, x: rect.x, y: rect.y, w: rect.width, h: rect.height })
              return r
            })
            .then((r) => note(`录屏：${recNames[i]}窗口不抢焦点地还原（第 ${n2} 次）${r.ok ? '' : `没成：${r.message}`}`))
        }
        if (!bad && recGap[i]) {
          recGap[i] = false
          note(`录屏：${recNames[i] ?? `第 ${i + 1} 路`}恢复了`)
        }
      })
    }
    /*
     * 豆包界面状态（每 10 秒看一次，见 doubaoState）：
     * - 只有这一轮里真看到过 busy（停止键），idle 才可信，才拿它判「剪完了 / 在等人回答」；
     * - 导出过、MCP 也安静了 idleDoneSec，但界面还是 busy：它还在干（复查、重导），接着等，不算剪完（2026-12-06：DeepSeek V4.1 Flash 被提前判完，其实又导了一遍）；
     * - permission：按 req.permission 处理，默认替用户点「拒绝」。
     */
    type UiState = 'permission' | 'busy' | 'idle' | 'unknown'
    // 在 checkUi 里改：初值写成 UiState，免得 TS 按初值收窄成 'unknown'
    let ui = 'unknown' as UiState
    let uiIdleSince = 0
    let busySeen = false
    let denied = 0
    const checkUi = async (): Promise<void> => {
      const st = await driver.state(db.hwnd).catch(() => ({ state: 'unknown' as const, ask: '' }))
      if (st.state === 'busy') busySeen = true
      if (st.state === 'idle' && ui !== 'idle') uiIdleSince = Date.now()
      ui = st.state
      if (st.state === 'permission') {
        lastActivity = Date.now()
        if ((req.permission ?? 'deny') === 'deny') {
          const ok = await driver.deny(db.hwnd)
          denied += 1
          note(`${driver.label}请求本机操作${st.ask ? `「${st.ask.slice(0, 120)}」` : ''}：${ok ? '替用户点了拒绝' : '想点拒绝没点上'}`)
        }
      }
    }
    // 最小化事件：记下当时前台是谁、最近一次工具调用，马上不抢焦点地还原（每个窗口最多 5 次）
    const takeMinimized = async (): Promise<void> => {
      const r = await win('minwatch_take', {}, 5000).catch(() => null)
      const events = r && Array.isArray(r.events) ? (r.events as Array<{ at: string; hwnd: number; fgProc: string; fgTitle: string }>) : []
      for (const ev of events) {
        const i = ev.hwnd === appHwnd ? 0 : 1
        note(`录屏：${recNames[i]}窗口被最小化（${ev.at} UTC，那一刻前台是 ${ev.fgProc || '?'}「${String(ev.fgTitle || '').slice(0, 60)}」，最近一次工具调用 ${lastTool || '还没有'}）`)
        if (restores[i] >= 5) continue
        restores[i] += 1
        const hwnd = i === 0 ? appHwnd : db.hwnd
        const rect = fullRect?.[i]
        const s = await win('show', { hwnd, state: 4 })
        if (s.ok && rect) await win('place', { hwnd, x: rect.x, y: rect.y, w: rect.width, h: rect.height })
        note(`录屏：${recNames[i]}窗口马上不抢焦点地还原了（第 ${restores[i]} 次）`)
      }
    }
    for (; ;) {
      await sleep(2000)
      tick += 1
      await takeMinimized()
      if (tick % 5 === 0) {
        await checkRec()
        await checkUi()
      }
      send({ elapsedSec: Math.round((Date.now() - t0) / 1000), calls, failed, asks, ui })
      const now = Date.now()
      if (cancelFlag) {
        ending = 'cancelled'
        break
      }
      const quiet = now - lastActivity
      const uiIdle = busySeen && ui === 'idle' && now - uiIdleSince > 8000
      if (exported && inFlight === 0 && (uiIdle ? quiet > 10_000 : quiet > idleDone && !(busySeen && ui === 'busy'))) {
        doneAt = lastActivity
        break
      }
      if (!firstCall && now - t0 > 180_000) {
        ending = 'no-calls'
        break
      }
      if (!exported && inFlight === 0 && ui !== 'permission' && (uiIdle ? quiet > 20_000 : quiet > askIdle && !(busySeen && ui === 'busy'))) {
        if (req.autoReply !== false && asks < maxReply) {
          asks += 1
          const r = await driver.send(db.hwnd, req.replyText || '按你推荐的做法直接继续，不用问我，做完导出成片。')
          note(`${Math.round((now - lastActivity) / 1000)} 秒没动静，自动回复第 ${asks} 次${r.ok ? '' : `（没发出去：${r.message}）`}`)
          lastActivity = Date.now()
        } else {
          ending = 'timeout'
          break
        }
      }
      if (now - t0 > timeout) {
        // 已经导出、手上也没有在跑的调用：算剪完了（只是还没等满 idleDoneSec），用时记到最后一次动静
        if (exported && inFlight === 0 && ui !== 'busy') {
          doneAt = lastActivity
          note('到了时限，已经导出过成片、没有在跑的调用：按剪完算')
        } else ending = 'timeout'
        break
      }
    }
    const end = doneAt || Date.now()
    // 收尾前豆包还在干活（超时、中止、或判完以后它还在收尾）：点停止键让它停下，再等 MCP 安静下来（最多 90 秒），
    // 免得它接着调工具、改到下一个参赛模型的工程上（2026-12-06：豆包 2.1 Lite 超时后一直跑到下一位做完）
    await checkUi()
    if (ui === 'busy' || ui === 'permission' || ending === 'timeout' || ending === 'cancelled') {
      if (ui === 'permission') await driver.deny(db.hwnd)
      const st = ui === 'permission' ? (await driver.state(db.hwnd)).state : ui
      if (st === 'busy') {
        const sk = await driver.stop(db.hwnd)
        note(sk.ok ? `${driver.label}还在干活：${sk.message}` : `${driver.label}还在干活，停止键没点上：${sk.message}`)
      }
      const drainEnd = Date.now() + 90_000
      while (Date.now() < drainEnd && (inFlight > 0 || Date.now() - lastActivity < 15_000)) await sleep(1000)
      if (inFlight > 0) note(`等了 90 秒还有 ${inFlight} 个调用没结束`)
    }
    off()
    off = null
    // ⑤ 收尾
    phase('停止录屏、编码录屏')
    await takeMinimized()
    await win('minwatch_stop').catch(() => undefined)
    const stopped = await win('rec_stop')
    recording = false
    const slots = typeof stopped.frames === 'number' ? stopped.frames : 0
    const editorEnc = await encodeFrames(dirA, fps, join(dir, 'editor-rec.mp4'), slots)
    const clientEnc = await encodeFrames(dirB, fps, join(dir, 'client-rec.mp4'), slots)
    const editorRec = editorEnc.file
    const clientRec = clientEnc.file
    if (editorEnc.filled || clientEnc.filled) note(`录屏补帧：剪辑高手9527 ${editorEnc.filled} 张、${driver.label} ${clientEnc.filled} 张（共 ${slots} 格）`)
    const result = exported ? newestExport(startedAt.getTime()) : ''
    const timeSec = Math.round((end - t0) / 1000)
    note(`结束：${ending}，用时 ${timeSec} 秒，调用 ${calls} 次（失败 ${failed}），追问 ${asks} 次${denied ? `，拒绝本机操作 ${denied} 次` : ''}，成片 ${result || '没有'}`)
    return {
      ...base,
      ok: ending === 'done' && Boolean(result),
      message: ending === 'done' ? (result ? '剪完了' : '导出成功了但在导出目录里没找到成片') : ending === 'timeout' ? '超时没剪完' : ending === 'no-calls' ? `3 分钟里${driver.label}一次都没调剪辑高手9527 的工具：检查它的连接器 ${req.connectorName || 'kb-clip-open'} 是不是连着这个软件` : '用户中止',
      timeSec,
      calls,
      failedCalls: failed,
      asks,
      denied,
      exported,
      result,
      editorRec,
      clientRec,
      endedAt: new Date().toISOString(),
      ending
    }
  } catch (error) {
    return { ...base, message: error instanceof Error ? error.message : String(error), endedAt: new Date().toISOString() }
  } finally {
    off?.()
    if (recording) {
      await win('minwatch_stop').catch(() => undefined)
      await win('rec_stop').catch(() => undefined)
    }
    if (restoreLayout) await restoreLayout().catch(() => undefined)
    running = false
  }
}

/**
 * 测评跑着的时候按 Ctrl+Alt+Q 停（豆包铺满在最前面时点不到剪辑软件里的停止键）：全局快捷键只在一次测评采集期间注册（渲染进程开、关）。
 * 按下去：主进程这边马上停（cancelFlag），再告诉界面（进度面板、渲染进程那一圈循环也停）。
 */
let shortcutOwner: WebContents | null = null
function setStopShortcut(owner: WebContents, on: boolean): { ok: boolean; message: string } {
  if (globalShortcut.isRegistered(AI_EVAL_STOP_ACCELERATOR)) globalShortcut.unregister(AI_EVAL_STOP_ACCELERATOR)
  shortcutOwner = on ? owner : null
  if (!on) return { ok: true, message: '' }
  const ok = globalShortcut.register(AI_EVAL_STOP_ACCELERATOR, () => {
    cancelFlag = true
    mainLog('aiEval', 'info', `按了 ${AI_EVAL_STOP_KEYS_LABEL}：停止测评`)
    if (shortcutOwner && !shortcutOwner.isDestroyed()) shortcutOwner.send(AI_EVAL_PROGRESS_CHANNEL, { cancelRequested: true, note: `按了 ${AI_EVAL_STOP_KEYS_LABEL}：正在停止` } satisfies AiEvalProgressEvent)
  })
  return { ok, message: ok ? '' : `${AI_EVAL_STOP_KEYS_LABEL} 被别的程序占了，只能点进度面板里的「停止」` }
}

/**
 * 录屏配上系统声音：渲染进程在采集期间用 getDisplayMedia 录系统声音（loopback，Windows），录完按两路录屏第 0 帧的时刻对齐合进去。
 * offsetSec = 声音开始时刻 − 录屏开始时刻（正：声音晚开始，往后挪；负：声音早开始，剪掉开头）。
 */
async function muxRecAudio(req: { videos?: unknown; audio?: unknown; offsetSec?: unknown }): Promise<{ ok: boolean; message: string; done: string[] }> {
  const audio = typeof req.audio === 'string' ? req.audio : ''
  if (!audio || !existsSync(audio)) return { ok: false, message: '声音文件不存在', done: [] }
  const off = Number(req.offsetSec) || 0
  const done: string[] = []
  for (const v of Array.isArray(req.videos) ? (req.videos as unknown[]).map(String) : []) {
    if (!v || !existsSync(v)) continue
    const webm = /\.webm$/i.test(v)
    const tmp = join(dirname(v), `有声-${Date.now()}${extname(v)}`)
    const audioIn = off >= 0 ? ['-itsoffset', off.toFixed(3), '-i', audio] : ['-ss', (-off).toFixed(3), '-i', audio]
    try {
      await runFfmpeg(['-hide_banner', '-loglevel', 'error', '-y', '-i', v, ...audioIn, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', webm ? 'libopus' : 'aac', '-b:a', '128k', '-af', 'apad', '-shortest', ...(webm ? [] : ['-movflags', '+faststart']), tmp], undefined, { 用途: 'AI 测评录屏配上系统声音' })
      if (existsSync(tmp) && statSync(tmp).size > 1000) {
        rmSync(v, { force: true })
        renameSync(tmp, v)
        done.push(v)
      }
    } catch (error) {
      mainLog('aiEval', 'warn', '录屏配声音没成', { 文件: v, 原因: error instanceof Error ? error.message : String(error) })
      rmSync(tmp, { force: true })
    }
  }
  return { ok: done.length > 0, message: done.length ? '' : '录屏没配上声音', done }
}

export function registerAiEvalRunnerIpc(): void {
  // 软件退出时把常驻的小助手一起关掉
  app.on('will-quit', () => {
    if (globalShortcut.isRegistered(AI_EVAL_STOP_ACCELERATOR)) globalShortcut.unregister(AI_EVAL_STOP_ACCELERATOR)
    stopWinHelper()
  })
  handleLogged('aiEval:runOne', (event, req: AiEvalRunRequest) => runOne(event, req))
  handleLogged('aiEval:cancel', () => {
    cancelFlag = true
    return { ok: true }
  })
  handleLogged('aiEval:stopShortcut', (event, on: unknown) => setStopShortcut(event.sender, on === true))
  // 下一次 getDisplayMedia 给「整块屏 + 系统声音（loopback）」：只放行这一次，用完就撤（软件别处没有 getDisplayMedia，平时一律不给）
  handleLogged('aiEval:armLoopback', (event) => {
    if (process.platform !== 'win32') return { ok: false, message: '只在 Windows 上能录系统声音' }
    const ses = event.sender.session
    ses.setDisplayMediaRequestHandler((_request, callback) => {
      ses.setDisplayMediaRequestHandler(null)
      desktopCapturer
        .getSources({ types: ['screen'] })
        .then((sources) => callback(sources[0] ? { video: sources[0], audio: 'loopback' } : {}))
        .catch(() => callback({}))
    })
    return { ok: true, message: '' }
  })
  handleLogged('aiEval:saveAudio', async (_event, path: unknown, bytes: unknown) => {
    const p = typeof path === 'string' ? path : ''
    if (!p || extname(p).toLowerCase() !== '.webm') return { ok: false, message: '只能存 .webm' }
    if (!(bytes instanceof Uint8Array) || bytes.byteLength < 100) return { ok: false, message: '声音是空的' }
    mkdirSync(dirname(p), { recursive: true })
    await writeFile(p, bytes)
    return { ok: true, message: '', path: p }
  })
  handleLogged('aiEval:muxRecAudio', (_event, req: { videos?: unknown; audio?: unknown; offsetSec?: unknown }) => muxRecAudio(req ?? {}))
  // 开跑前检查（一键任务设置窗口的「检查豆包和连接器」、自检）：MCP 接口 → 客户端主窗口（launch 时没开就打开）→ 连接器（没连上就去修）；
  // inspect 时连接器连着也去客户端设置里看一眼那一行（不重启）
  handleLogged('aiEval:preflight', async (_event, req?: { client?: string; launch?: boolean; connectorName?: string; inspect?: boolean }) => {
    const lines: string[] = []
    const note = (s: string): void => {
      lines.push(s)
    }
    const driver = clientDriver(req?.client)
    if (typeof driver === 'string') return { ok: false, message: driver, lines }
    if (running) return { ok: false, message: '测评正在跑，跑完再检查', lines }
    if (!mcpStatus(false).running) return { ok: false, message: 'MCP 接口没在监听：到「设置 → MCP 接口」打开（端口被别的程序占着也起不来）', lines }
    note('MCP 接口在监听')
    let w = await driver.findWindow()
    if (!w) {
      if (req?.launch !== true) return { ok: false, message: `${driver.label}没开`, lines }
      const launched = await driver.launch()
      note(launched.message)
      if (!launched.ok || !launched.win) return { ok: false, message: launched.message, lines }
      w = launched.win
    }
    note(`${driver.label}主窗口「${w.title}」`)
    const name = req?.connectorName || 'kb-clip-open'
    const cc = await driver.ensureConnector(w.hwnd, { bridgeScript: stdioInfo().script, connectorName: name, waitSec: 30, note })
    note(`连接器：${cc.message}`)
    if (cc.ok && req?.inspect === true && driver.inspectConnector) {
      const row = await driver.inspectConnector(w.hwnd, name)
      note(`界面上：${row.message}`)
    }
    return { ok: cc.ok, message: cc.message, lines, ...(cc.warn ? { warn: true } : {}) }
  })
  handleLogged('aiEval:doubaoModels', async (_event, opts?: { launch?: boolean }) => {
    let db = await doubaoWindow()
    if (!db && opts?.launch === true) {
      const launched = await doubaoLaunch()
      if (!launched.ok || !launched.win) return { ok: false, message: launched.message, current: '', options: [] }
      db = launched.win
    }
    if (!db) return { ok: false, message: '豆包电脑版没开', current: '', options: [] }
    // 最小化的 Chromium 窗口只给出外壳的控件树：先不抢焦点地还原（SW_SHOWNOACTIVATE），读完再最小化回去
    // 停在插件页、设置页（刚检查过连接器）时没有输入框和模型按钮：新开一个工作任务再读
    const read = async (hwnd: number): Promise<Awaited<ReturnType<typeof doubaoModelOptions>>> => {
      const r = await doubaoModelOptions(hwnd)
      if (!r.message || !/找不到模型按钮/.test(r.message)) return r
      await doubaoNewTask(hwnd)
      await sleep(1200)
      return doubaoModelOptions(hwnd)
    }
    if (db.min) {
      await win('show', { hwnd: db.hwnd, state: 4 })
      await sleep(1500)
      const r = await read(db.hwnd)
      await win('show', { hwnd: db.hwnd, state: 6 })
      return { ok: !r.message, ...r }
    }
    const r = await read(db.hwnd)
    return { ok: !r.message, ...r }
  })
}
