/**
 * 听音写描述（Qwen3-Omni-30B-A3B-Captioner Q4_K_M）在主进程这一侧：llama-server 进程、排队、让显存、中文改写、IPC。
 *
 * - 服务跑在软件带的 llama-server 上（findLlamaEngine），参数照评测 qwen_caption.py：只喂音频，拿英文描述。
 *   专家层放内存（--n-cpu-moe），显存约 8–9 GB、内存约 12 GB。
 * - 排队：每条描述是 audioCpp 串行队列里的一个任务（runInAudioQueue），配音 / 音乐排在两条之间就能插进来；
 *   每条结束后有配音在等或出图在忙，先关服务再让出。开服务前出图队列忙就每 2 秒等一次，并请本地对话模型和 sd-server 让出显存。
 * - 出图 / 超分开始时调 releaseAudioCaptionGpu 立刻关服务：正在写的那条记为「让给出图，稍后重试」，下一条前重起。
 * - 用完释放：全部英文写完就关进程，然后才用用户配的对话模型改写成中文三句（免得本地对话模型和描述模型同时占显存）；闲置 60 秒也关；退出软件时关。
 * - 只读 kb-media 白名单里的文件（isMediaReadable）。
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { basename, join } from 'node:path'
import { app } from 'electron'
import {
  CAPTION_FILES,
  CAPTION_NOT_INSTALLED,
  CAPTION_SHORT_SEC,
  type CaptionItem,
  type CaptionProgress,
  type CaptionRunRequest,
  type CaptionRunResult
} from '../shared/audioUnderstand'
import { loadApiSettings } from './apiSettingsStore'
import { audioQueueDepth, runInAudioQueue } from './audioCpp'
import { audioModelDir } from './audioUnderstand'
import { runFfmpeg } from './ffmpeg'
import { mainCount, mainError, mainLog, registerDiagnosticsSection } from './fileLog'
import { handleLogged } from './ipcLog'
import { runAgentChat } from './llmChat'
import { findLlamaEngine, releaseLlamaGpu } from './llamaServer'
import { isMediaReadable, tempWorkDir } from './paths'
import { sdQueueBusy } from './sdGenerate'
import { stopSdServer } from './sdServer'

const SERVER_EXE = 'llama-server.exe'
const IDLE_MS = 60_000
const REQUEST_TIMEOUT_MS = 15 * 60_000
/** 被出图打断的那一条最多重试几次 */
const MAX_YIELD_RETRIES = 3
/** 评测 zh_rewrite.py 的 SYS 原文 */
const ZH_REWRITE_SYS =
  '你是音效库编辑。用户给你一段英文的听音描述（由听音模型写的），请改写成中文，严格三句：' +
  '1. 是什么声音；2. 什么质感（音色、长短、轻重）；3. 适合在视频剪辑里配什么画面或动作。' +
  '只根据英文描述里说的声音来写，不要补充描述里没有的声源，不要提录音设备、录音环境、是否有人声这些。' +
  '每句不超过 40 个字，直接输出三句，前面带 1. 2. 3.'

type Server = { proc: ChildProcess; port: number; startedAt: number; log: string[]; ready: Promise<void>; exited: Promise<void> }

let server: Server | null = null
let starting: Promise<Server> | null = null
let inflight: AbortController | null = null
/** 出图 / 超分要显存时记下原因：正在写的那条按「让出」处理，稍后重试 */
let yieldReason = ''
let idleTimer: ReturnType<typeof setTimeout> | null = null
let nextId = 1
const cancelledJobs = new Set<string>()

class YieldError extends Error { }

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer()
    srv.unref()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      srv.close(() => resolve(port))
    })
  })
}

/** 模型文件齐了就返回路径，否则 null */
async function captionModel(): Promise<{ model: string; mmproj: string; bytes: number } | null> {
  const dir = await audioModelDir()
  const paths = CAPTION_FILES.map((f) => join(dir, ...f.rel.split('/')))
  const ok = CAPTION_FILES.every((f, i) => {
    try {
      return existsSync(paths[i]) && statSync(paths[i]).size === f.bytes
    } catch {
      return false
    }
  })
  if (!ok) return null
  return { model: paths[0], mmproj: paths[1], bytes: CAPTION_FILES.reduce((s, f) => s + f.bytes, 0) }
}

async function engineDirNow(): Promise<string> {
  const settings = await loadApiSettings()
  return findLlamaEngine(settings.providers.llama?.fields ?? {})
}

/** 关服务，等进程真的退出（最多 15 秒）再返回：显存要在下一个任务开跑前还回去 */
function stopServer(reason: string): Promise<void> {
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = null
  const s = server
  server = null
  if (!s) return Promise.resolve()
  mainLog('caption', 'info', '关掉听音描述服务', { 原因: reason, 跑了秒: Math.round((Date.now() - s.startedAt) / 1000), pid: s.proc.pid })
  try {
    s.proc.kill()
  } catch {
    // 已经退出了
  }
  return Promise.race([s.exited, sleep(15_000)])
}

function armIdle(): void {
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = setTimeout(() => void stopServer('闲置 60 秒'), IDLE_MS)
  idleTimer.unref?.()
}

/**
 * 出图 / 超分开始前调：描述服务占着 8–9 GB 显存，立刻关掉。正在写的那条记为「让给出图，稍后重试」，下一条前重起。
 */
export function releaseAudioCaptionGpu(why: string): void {
  if (!server && !starting) return
  yieldReason = why
  inflight?.abort()
  void stopServer(`给${why}让显存`)
}

async function startServer(onWait: (message: string) => void, isCancelled: () => boolean): Promise<Server> {
  const files = await captionModel()
  if (!files) throw new Error(CAPTION_NOT_INSTALLED)
  const engineDir = await engineDirNow()
  if (!engineDir) throw new Error('没找到软件带的 llama.cpp（llama-server.exe），写描述用不了')
  // 出图在忙就等它用完显卡（不抢）
  let waited = 0
  while (sdQueueBusy()) {
    if (isCancelled()) throw new Error('已取消')
    if (waited === 0) mainLog('caption', 'info', '出图在用显卡，听音描述等它用完')
    onWait('排队中：等出图用完显卡')
    await sleep(2000)
    waited += 2
  }
  if (waited) mainLog('caption', 'info', '出图用完了，开始加载听音描述模型', { 等了秒: waited })
  releaseLlamaGpu('听音描述')
  stopSdServer('听音描述')
  const settings = await loadApiSettings()
  const moeRaw = (settings.providers.audiounderstand?.fields.captionCpuMoe ?? '').trim()
  const cpuMoe = /^\d+$/.test(moeRaw) ? moeRaw : '30'
  const port = await freePort()
  const args = [
    '-m', files.model,
    '--mmproj', files.mmproj,
    '--no-mmproj-offload',
    '-ngl', '99',
    '--n-cpu-moe', cpuMoe,
    '-c', '4096',
    '-np', '1',
    '--fit', 'off',
    '--host', '127.0.0.1',
    '--port', String(port),
    '--no-webui'
  ]
  const env: NodeJS.ProcessEnv = { ...process.env }
  env.PATH = `${engineDir};${env.PATH ?? env.Path ?? ''}`
  env.Path = env.PATH
  mainLog('caption', 'info', '启动听音描述服务', { 引擎: engineDir, 模型: files.model, 专家层放内存: cpuMoe, 端口: port })
  const t0 = Date.now()
  const loadMs = 180_000 + Math.round((files.bytes / 1024 ** 3) * 4000)
  const proc = spawn(join(engineDir, SERVER_EXE), args, { cwd: engineDir, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  const log: string[] = []
  const keep = (chunk: Buffer): void => {
    for (const line of chunk.toString('utf8').split(/\r?\n/)) {
      if (!line.trim()) continue
      log.push(line.slice(0, 400))
      if (log.length > 80) log.shift()
    }
  }
  proc.stdout?.on('data', keep)
  proc.stderr?.on('data', keep)
  let exitCode: number | null = null
  const exited = new Promise<void>((resolve) => {
    proc.once('exit', (code) => {
      exitCode = code
      if (server?.proc === proc) server = null
      mainLog('caption', 'info', '听音描述服务进程已退出', { 代码: code, pid: proc.pid })
      resolve()
    })
    proc.once('error', () => resolve())
  })
  const s: Server = { proc, port, startedAt: t0, log, ready: Promise.resolve(), exited }
  s.ready = (async (): Promise<void> => {
    let spawnError = ''
    proc.once('error', (error) => {
      spawnError = error.message
    })
    while (true) {
      if (spawnError) throw new Error(`llama-server 起不来：${spawnError}`)
      if (proc.exitCode !== null || exitCode !== null) throw new Error(`llama-server 退出了（代码 ${proc.exitCode ?? exitCode}）`)
      if (Date.now() - t0 > loadMs) throw new Error(`${Math.round(loadMs / 60000)} 分钟还没加载完听音描述模型`)
      try {
        const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(2000) })
        if (res.ok) return
      } catch {
        // 还没开始监听
      }
      await sleep(500)
    }
  })()
  server = s
  try {
    await s.ready
  } catch (error) {
    const tail = log.slice(-12).join('\n')
    if (server === s) await stopServer('启动失败')
    if (yieldReason) throw new YieldError(yieldReason)
    mainCount('caption.startFailed')
    mainError('caption', '听音描述服务没起来', error, { 输出末尾: tail })
    const oom = /out of memory|cudaMalloc failed|failed to allocate/i.test(tail)
    throw new Error(oom ? '显存不够，听音描述模型没加载起来（要 8–9 GB 空闲显存）：关掉占显存的程序再试' : `${error instanceof Error ? error.message : String(error)}｜${tail.split('\n').slice(-3).join(' ')}`)
  }
  mainLog('caption', 'info', '听音描述服务就绪', { 端口: port, 加载秒: Math.round((Date.now() - t0) / 100) / 10, pid: proc.pid })
  return s
}

async function ensureServer(onWait: (message: string) => void, isCancelled: () => boolean): Promise<Server> {
  if (server && server.proc.exitCode === null && !starting) return server
  if (starting) return starting
  starting = startServer(onWait, isCancelled)
  try {
    return await starting
  } finally {
    starting = null
  }
}

/** 一条：转 16 kHz 单声道 WAV（不补静音：评测发现补静音会让模型「听到」1000 Hz 正弦音），只喂音频拿英文描述 */
async function captionOne(
  path: string,
  onPhase: (phase: CaptionProgress['phase'], message: string) => void,
  isCancelled: () => boolean
): Promise<{ en: string; sec: number; durationSec: number }> {
  if (!isMediaReadable(path)) throw new Error('这个文件不在允许读取的素材文件夹里')
  const wav = join(tempWorkDir('kb-sfx-ai'), `cap-${process.pid}-${nextId++}.wav`)
  try {
    await runFfmpeg(['-y', '-v', 'error', '-i', path, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', '-f', 'wav', wav], undefined, {
      阶段: '听音描述 解码',
      源: path
    })
    const buf = await readFile(wav)
    const durationSec = Math.max(0, buf.length - 44) / 32000
    if (!server) onPhase('load', '正在加载听音描述模型（约 20 GB，第一次要一两分钟）…')
    const s = await ensureServer((m) => onPhase('wait', m), isCancelled)
    onPhase('listen', `正在听：${basename(path)}`)
    const t0 = Date.now()
    const ctrl = new AbortController()
    inflight = ctrl
    let reply: { choices?: Array<{ message?: { content?: string } }> }
    try {
      const res = await fetch(`http://127.0.0.1:${s.port}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [{ role: 'user', content: [{ type: 'input_audio', input_audio: { data: buf.toString('base64'), format: 'wav' } }] }],
          max_tokens: 200,
          temperature: 0,
          cache_prompt: false
        }),
        signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])
      })
      if (!res.ok) throw new Error(`听音描述服务返回 ${res.status}：${(await res.text()).slice(0, 200)}`)
      reply = (await res.json()) as typeof reply
    } catch (error) {
      if (yieldReason) throw new YieldError(yieldReason)
      throw error
    } finally {
      if (inflight === ctrl) inflight = null
    }
    const en = (reply.choices?.[0]?.message?.content ?? '').trim()
    if (!en) throw new Error('模型没写出描述')
    return { en, sec: Math.round((Date.now() - t0) / 100) / 10, durationSec }
  } finally {
    await rm(wav, { force: true }).catch(() => undefined)
  }
}

/** 改写结果整理：去掉思考段，留三句 */
function cleanZh(text: string): string {
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
    .trim()
}

export async function captionRun(req: CaptionRunRequest, onProgress?: (p: CaptionProgress) => void): Promise<CaptionRunResult> {
  const jobId = String(req.jobId || `cap-${Date.now()}`)
  const paths = [...new Set((Array.isArray(req.paths) ? req.paths : []).filter((p) => typeof p === 'string' && p))]
  const total = paths.length
  const isCancelled = (): boolean => cancelledJobs.has(jobId)
  let done = 0
  let current = ''
  const emit = (phase: CaptionProgress['phase'], message: string): void => {
    try {
      onProgress?.({ jobId, done, total, phase, current, message })
    } catch {
      // 窗口关了发不出去
    }
  }
  try {
    if (!(await captionModel())) return { ok: false, message: CAPTION_NOT_INSTALLED, cancelled: false, items: [] }
    if (!(await engineDirNow())) return { ok: false, message: '没找到软件带的 llama.cpp（llama-server.exe），写描述用不了', cancelled: false, items: [] }
    if (!total) return { ok: false, message: '没有要写描述的文件', cancelled: false, items: [] }
    mainLog('caption', 'info', '开始听音写描述', { jobId, 个数: total })
    const items: CaptionItem[] = []
    for (const path of paths) {
      if (isCancelled()) break
      current = basename(path)
      let tries = 0
      let item: CaptionItem
      while (true) {
        if (audioQueueDepth() > 0) emit('wait', '排队中：等配音 / 出图用完显卡')
        try {
          const r = await runInAudioQueue('听音描述', async () => {
            yieldReason = ''
            // 这一条要用服务：上一条写完时开的闲置计时器先取消，写完再重新计
            if (idleTimer) clearTimeout(idleTimer)
            idleTimer = null
            mainLog('caption', 'info', '听音描述：开始一条', { jobId, 第几个: done + 1, 共: total, 文件: path })
            const one = await captionOne(path, emit, isCancelled)
            mainLog('caption', 'info', '听音描述：写完一条', { jobId, 第几个: done + 1, 秒: one.sec })
            // 有配音 / 音乐在等，或出图在忙：先关服务再让出（下一条前重起）
            const waiting = audioQueueDepth() > 1
            if (waiting || sdQueueBusy()) await stopServer(waiting ? '有配音 / 音乐在排队，先让出显卡' : '出图在排队，先让出显卡')
            else armIdle()
            return one
          })
          item = { path, en: r.en, zh: '', sec: r.sec, durationSec: r.durationSec, short: r.durationSec < CAPTION_SHORT_SEC, note: '' }
          break
        } catch (error) {
          if (error instanceof YieldError && tries < MAX_YIELD_RETRIES && !isCancelled()) {
            tries += 1
            mainLog('caption', 'info', '听音描述：这一条让给出图，稍后重试', { 原因: error.message, 文件: path, 第几次: tries })
            emit('wait', `让给${error.message}，稍后重试`)
            continue
          }
          const message = error instanceof Error ? error.message : String(error)
          mainError('caption', '听音描述：这一条没写成', error, { 文件: path })
          item = { path, en: '', zh: '', sec: 0, durationSec: 0, short: false, note: '', error: message }
          break
        }
      }
      items.push(item)
      done += 1
      emit('listen', `已听完 ${done}/${total}`)
    }
    // 用完释放：英文全写完就关进程，再改写（免得本地对话模型和描述模型同时占显存）
    await stopServer('描述写完了')
    const settings = await loadApiSettings()
    const providerId = settings.defaultProvider
    let rewriteDone = 0
    for (const item of items) {
      if (!item.en || isCancelled()) continue
      current = basename(item.path)
      emit('rewrite', `正在改写成中文（${rewriteDone + 1}/${items.filter((x) => x.en).length}）`)
      try {
        const r = await runAgentChat({
          providerId,
          messages: [
            { role: 'system', content: ZH_REWRITE_SYS },
            { role: 'user', content: `英文听音描述：\n${item.en}` }
          ],
          thinking: false
        })
        const zh = r.ok ? cleanZh(r.content ?? '') : ''
        if (zh) item.zh = zh
        else item.note = `改写成中文没成功（${r.ok ? '对话模型没回内容' : r.message}），先显示英文`
      } catch (error) {
        item.note = `改写成中文没成功（${error instanceof Error ? error.message : String(error)}），先显示英文`
      }
      rewriteDone += 1
    }
    const cancelled = isCancelled()
    const okCount = items.filter((x) => x.en).length
    mainLog('caption', 'info', '听音写描述结束', { jobId, 写成: okCount, 共: total, 已取消: cancelled })
    mainCount(okCount ? 'caption.run.ok' : 'caption.run.empty')
    return {
      ok: okCount > 0,
      cancelled,
      items,
      message: cancelled ? `已取消：写好 ${okCount} 个` : okCount === total ? `写好 ${okCount} 个描述` : `写好 ${okCount}/${total} 个描述`
    }
  } catch (error) {
    mainError('caption', '听音写描述失败', error, { jobId })
    await stopServer('出错')
    return { ok: false, message: error instanceof Error ? error.message : String(error), cancelled: isCancelled(), items: [] }
  } finally {
    cancelledJobs.delete(jobId)
  }
}

/**
 * 硬件自检的深度检测：用写描述的同一条路（同一个服务、同一个请求）听一段音频写英文描述，写完立刻关服务还显存。
 * 不做中文改写：那一步走用户选的对话模型（可能是云端），和这台电脑能不能跑听音模型无关。
 */
export async function captionSelfTest(path: string): Promise<{ ok: true; en: string; sec: number } | { ok: false; message: string }> {
  if (!(await captionModel())) return { ok: false, message: CAPTION_NOT_INSTALLED }
  if (!(await engineDirNow())) return { ok: false, message: '没找到软件带的 llama.cpp（llama-server.exe），写描述用不了' }
  try {
    const one = await runInAudioQueue('听音描述（深度检测）', async () => {
      yieldReason = ''
      if (idleTimer) clearTimeout(idleTimer)
      idleTimer = null
      return captionOne(path, () => undefined, () => false)
    })
    return { ok: true, en: one.en, sec: one.sec }
  } catch (error) {
    mainError('caption', '深度检测：听音描述失败', error, { 文件: path })
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  } finally {
    await stopServer('深度检测结束')
  }
}

export function registerAudioCaptionIpc(): void {
  handleLogged('caption:run', (event, req: unknown) =>
    captionRun((req ?? {}) as CaptionRunRequest, (progress) => {
      if (!event.sender.isDestroyed()) event.sender.send('caption:progress', progress)
    })
  )
  handleLogged('caption:cancel', (_event, jobId: unknown) => {
    if (typeof jobId !== 'string' || !jobId) return false
    cancelledJobs.add(jobId)
    mainLog('caption', 'info', '取消听音写描述（停在下一条之前）', { jobId })
    return true
  })
  app.on('will-quit', () => void stopServer('退出软件'))
  registerDiagnosticsSection('听音描述', () =>
    [`服务：${server ? `运行中，端口 ${server.port}，pid ${server.proc.pid}` : '没在跑'}`, `音频队列：${audioQueueDepth()}`].join('\n')
  )
}
