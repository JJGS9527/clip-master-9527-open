/**
 * 直播评论识别：用 Windows 自带的文字识别（Windows.Media.Ocr）读截图里的字。
 *
 * - 不用装模型、不出网、不花钱；中文要系统里有中文识别语言包（中文版 Windows 一般自带）；
 * - 识别跑在一个常驻的 Windows PowerShell 5.1 进程里（resources/liveocr/winocr.ps1，WinRT 只有 5.1 能直接调），
 *   第一次识别时起进程（约 1 秒），之后一张评论区截图一两百毫秒；
 * - 渲染进程把裁好的评论区 PNG 发过来，这里写成临时文件（kb-liveocr\frame.png，每次覆盖），路径交给识别进程，
 *   回来的是逐行文字 + 每行的位置。一次只识别一张，排队。
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { LiveOcrEngine, LiveOcrResult, LiveOcrSource, LiveOcrStatus } from '../shared/liveOcr'
import { ppocrAvailable, ppocrRecognize } from './ppocr'
import { desktopCapturer } from 'electron'
import { mainError, mainLog } from './fileLog'
import { tempWorkDir } from './paths'
import { killTree } from './runLog'
import SCRIPT from '../../resources/liveocr/winocr.ps1?raw'

const CAT = 'liveOcr'
type Pending = { resolve: (r: LiveOcrResult) => void; timer: NodeJS.Timeout }

let proc: ChildProcessWithoutNullStreams | null = null
let ready: Promise<LiveOcrStatus> | null = null
let status: LiveOcrStatus = { ok: false, started: false, message: '还没启动' }
let buf = ''
const waiting: Pending[] = []
let tail: Promise<unknown> = Promise.resolve()
let seq = 0

function powershellExe(): string {
  return join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
}

function start(): Promise<LiveOcrStatus> {
  if (ready && proc && proc.exitCode === null) return ready
  if (process.platform !== 'win32') {
    status = { ok: false, started: false, message: '评论识别用的是 Windows 自带的文字识别，只支持 Windows' }
    return Promise.resolve(status)
  }
  const dir = tempWorkDir('kb-liveocr')
  const script = join(dir, 'winocr.ps1')
  // Windows PowerShell 5.1 按系统代码页读脚本：要带 BOM 才认 UTF-8（脚本里有中文）
  writeFileSync(script, `\uFEFF${SCRIPT}`, 'utf8')
  buf = ''
  const p = spawn(powershellExe(), ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], { windowsHide: true })
  proc = p
  p.stdout.setEncoding('utf8')
  p.stderr.setEncoding('utf8')
  ready = new Promise<LiveOcrStatus>((resolveReady) => {
    const timer = setTimeout(() => {
      status = { ok: false, started: false, message: '文字识别进程 20 秒没起来' }
      resolveReady(status)
    }, 20_000)
    p.stdout.on('data', (chunk: string) => {
      buf += chunk
      let nl = buf.indexOf('\n')
      while (nl >= 0) {
        const line = buf.slice(0, nl).trim()
        buf = buf.slice(nl + 1)
        nl = buf.indexOf('\n')
        if (!line) continue
        if (line.startsWith('READY ')) {
          clearTimeout(timer)
          try {
            const info = JSON.parse(line.slice(6)) as { ok: boolean; lang?: string; langs?: string; chinese?: boolean; message?: string }
            status = info.ok
              ? { ok: true, started: true, lang: info.lang, langs: info.langs, message: info.chinese ? `Windows 文字识别（${info.lang}）` : `Windows 文字识别（没有中文语言包，只能认 ${info.langs}；到「设置 → 时间和语言 → 语言」给中文装上「光学字符识别」）` }
              : { ok: false, started: false, langs: info.langs, message: info.message ?? '文字识别初始化失败' }
          } catch {
            status = { ok: false, started: false, message: `文字识别进程回了看不懂的东西：${line.slice(0, 120)}` }
          }
          mainLog(CAT, status.ok ? 'info' : 'warn', '文字识别进程就绪', status)
          resolveReady(status)
          continue
        }
        const w = waiting.shift()
        if (!w) continue
        clearTimeout(w.timer)
        try {
          w.resolve(JSON.parse(line) as LiveOcrResult)
        } catch {
          w.resolve({ ok: false, message: `识别结果解析失败：${line.slice(0, 120)}` })
        }
      }
    })
    p.stderr.on('data', (chunk: string) => mainLog(CAT, 'warn', '文字识别进程 stderr', { text: chunk.slice(0, 400) }))
    p.on('exit', (code) => {
      clearTimeout(timer)
      mainLog(CAT, 'info', '文字识别进程退出', { code })
      if (proc === p) {
        proc = null
        ready = null
      }
      if (!status.started) resolveReady((status = { ok: false, started: false, message: status.message === '还没启动' ? `文字识别进程启动失败（退出码 ${code}）` : status.message }))
      status = { ...status, started: false }
      for (const w of waiting.splice(0)) {
        clearTimeout(w.timer)
        w.resolve({ ok: false, message: '文字识别进程退出了' })
      }
    })
    p.on('error', (error) => {
      mainError(CAT, '文字识别进程起不来', error)
      status = { ok: false, started: false, message: `文字识别进程起不来：${error.message}` }
      resolveReady(status)
    })
  })
  return ready
}

/** 两个引擎的状态：PP-OCR（随包模型，默认）和 Windows 自带识别（要起 PowerShell 进程，按需） */
export async function liveOcrStatus(engine: LiveOcrEngine = 'paddle'): Promise<LiveOcrStatus> {
  if (engine === 'paddle' && ppocrAvailable()) return { ok: true, started: true, engine: 'paddle', paddle: true, message: 'PP-OCRv4 中文识别（随软件带的模型，不联网）' }
  const st = await start()
  return { ...st, engine: 'windows', paddle: ppocrAvailable() }
}

/** 识别一张 PNG（字节）。排队，一次一张；engine 默认 PP-OCR，没有模型时退回 Windows 自带识别 */
export function liveOcrRecognize(bytes: Uint8Array, engine: LiveOcrEngine = 'paddle'): Promise<LiveOcrResult> {
  const run = tail.then(async (): Promise<LiveOcrResult> => {
    if (!(bytes instanceof Uint8Array) || bytes.byteLength < 64) return { ok: false, message: '截图是空的' }
    if (bytes.byteLength > 30 * 1024 * 1024) return { ok: false, message: '截图太大' }
    if (engine === 'paddle' && ppocrAvailable()) {
      const t0 = Date.now()
      try {
        const r = await ppocrRecognize(bytes)
        return { ok: true, ms: Date.now() - t0, engine: 'paddle', ...r }
      } catch (error) {
        mainError(CAT, 'PP-OCR 识别失败', error)
        return { ok: false, message: `PP-OCR 识别失败：${error instanceof Error ? error.message : String(error)}` }
      }
    }
    const st = await start()
    if (!st.ok || !proc) return { ok: false, message: st.message }
    seq += 1
    // 两个文件轮流用：上一张还在被读时不会被覆盖
    const file = join(tempWorkDir('kb-liveocr'), `frame-${seq % 2}.png`)
    writeFileSync(file, bytes)
    return new Promise<LiveOcrResult>((resolve) => {
      const timer = setTimeout(() => {
        const i = waiting.findIndex((w) => w.timer === timer)
        if (i >= 0) waiting.splice(i, 1)
        resolve({ ok: false, message: '识别超时（15 秒）' })
        // 卡住了就重启进程
        if (proc) killTree(proc)
      }, 15_000)
      waiting.push({ resolve, timer })
      proc?.stdin.write(`${file}\n`)
    })
  })
  tail = run.catch(() => undefined)
  return run
}

/** 可以截的窗口（带缩略图），给「选直播伴侣窗口」用 */
export async function liveOcrSources(): Promise<LiveOcrSource[]> {
  const list = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 320, height: 200 }, fetchWindowIcons: false })
  return list
    .filter((s) => s.name && !/^(AI 剪辑直播|AI 剪辑直播 · 导播台|剪辑高手9527)$/.test(s.name))
    .map((s) => ({ id: s.id, name: s.name, thumb: s.thumbnail.isEmpty() ? '' : s.thumbnail.toDataURL() }))
}

export function disposeLiveOcr(): void {
  if (proc) {
    try {
      proc.stdin.write('EXIT\n')
    } catch {
      // 已经退了
    }
    killTree(proc)
  }
  proc = null
  ready = null
}
