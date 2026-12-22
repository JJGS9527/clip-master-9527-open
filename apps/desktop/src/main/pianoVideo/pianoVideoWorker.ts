/**
 * 视频扒谱的 worker 线程：标定、逐帧扫描、音轨分析都在这里跑，主线程只转发进度和结果。
 *
 * 这里碰不到 Electron：ffmpeg 路径由主线程传进来，日志也发回主线程记。
 * 一次只跑一个活（串行链），取消按任务 id。
 */
import { parentPort } from 'node:worker_threads'
import type { PianoVideoAudioInfo, PianoVideoNote } from '../../shared/pianoVideo'
import type { PvCalibrateJob, PvTranscribeJob, PvWorkerIn, PvWorkerOut } from './pianoVideoProtocol'
import { refineWithAudio } from './pvRefine'
import { calibrateVideo, isCalibrateError } from './pvCalibrate'
import { decodeAudioMono } from './pvMedia'
import { averageSpeed, rollToSec, scanVideo } from './pvScan'
import { PvCancelled } from './pvShared'
import { estimateSustain } from './pvSustain'

const port = parentPort

function send(msg: PvWorkerOut): void {
  port?.postMessage(msg)
}

function log(level: 'info' | 'warn' | 'debug', message: string, data?: Record<string, unknown>): void {
  send({ t: 'log', level, message, data })
}

const cancelled = new Set<number>()

function stopped(job: PvCalibrateJob | PvTranscribeJob): boolean {
  return cancelled.has(job.id) || (!!job.cancelFlag && Atomics.load(job.cancelFlag, 0) !== 0)
}

/** 进度最多每 120ms 推一次：逐帧推会把 IPC 和界面一起拖慢 */
const PROGRESS_MS = 120

async function calibrate(job: PvCalibrateJob): Promise<void> {
  const started = Date.now()
  const calibration = await calibrateVideo(job.ffmpeg, job.file, job.probe, {
    isCancelled: () => stopped(job),
    onProgress: (done, total, message) => send({ t: 'progress', id: job.id, progress: { phase: 'calibrate', done, total, message } }),
    log: (message, data) => log('info', message, data)
  })
  send({ t: 'calibrated', id: job.id, calibration, ms: Date.now() - started })
}

async function transcribe(job: PvTranscribeJob): Promise<void> {
  const started = Date.now()
  const cal = job.calibration
  const isCancelled = (): boolean => stopped(job)
  const totalGuess = Math.max(1, Math.round(cal.frameCount))
  let lastSent = 0
  let pending: PianoVideoNote[] = []
  let noteCount = 0
  const scan = await scanVideo(job.ffmpeg, job.file, cal, {
    isCancelled,
    onFrame: (info) => {
      if (info.notes.length) {
        pending.push(...info.notes)
        noteCount += info.notes.length
      }
      const now = Date.now()
      if (now - lastSent < PROGRESS_MS) return
      lastSent = now
      const total = Math.max(totalGuess, info.frame + 1)
      send({
        t: 'progress',
        id: job.id,
        progress: {
          phase: 'scan',
          done: info.frame + 1,
          total,
          message: `逐帧识别 ${info.frame + 1}/${total} 帧 · 已定下 ${noteCount} 个音`,
          frame: info.frame,
          time: info.time,
          scroll: info.scroll,
          live: info.liveRuns(),
          notes: pending
        }
      })
      pending = []
    },
    log: (message, data) => log('info', message, data)
  })
  if (isCancelled()) throw new PvCancelled()

  const pxPerSec = averageSpeed(scan.scroll, scan.frameTimes)
  if (!(pxPerSec > 0)) throw new Error('没有测到音符下落，检查键盘位置、采样范围和亮度阈值后重试')
  let notes = scan.notes.map(n => ({
    ...n,
    start: n.rollStart === 0 ? 0 : rollToSec(n.rollStart, scan.scroll, scan.frameTimes, pxPerSec),
    end: rollToSec(n.rollEnd, scan.scroll, scan.frameTimes, pxPerSec)
  }))

  const audio: PianoVideoAudioInfo = {
    used: false,
    offsetSec: 0,
    sharpness: 0,
    octaveVote: 0,
    octaveApplied: false,
    velocityEstimated: false,
    pitchAgree: 0,
    message: ''
  }
  if (!job.useAudio) audio.message = '没有用音轨（时间按判定线、力度固定）'
  else if (!cal.hasAudio) audio.message = '视频没有音轨（时间按判定线、力度固定）'
  else if (notes.length < 8) audio.message = '音符太少，没有用音轨'
  else {
    send({ t: 'progress', id: job.id, progress: { phase: 'audio', done: 0, total: 4, message: '解码音轨' } })
    const decoded = await decodeAudioMono(job.ffmpeg, job.file, isCancelled)
    if (isCancelled()) throw new PvCancelled()
    if (!decoded.pcm) {
      audio.message = `音轨用不了：${decoded.reason}`
    } else {
      const pcm = decoded.pcm
      send({ t: 'progress', id: job.id, progress: { phase: 'audio', done: 1, total: 4, message: '用音轨对齐时间' } })
      notes = refineWithAudio(notes, cal, pcm, scan.scroll, scan.frameTimes, pxPerSec, audio, isCancelled, () => {
        send({ t: 'progress', id: job.id, progress: { phase: 'audio', done: 2, total: 4, message: '核对八度、连击和力度' } })
      })
      if (audio.used) {
        send({ t: 'progress', id: job.id, progress: { phase: 'audio', done: 3, total: 4, message: '检查松键后的延音' } })
        const ends = estimateSustain(pcm, notes, cal.duration, isCancelled)
        for (let i = 0; i < notes.length; i++) if (ends[i] > notes[i].end) notes[i].sustainEnd = ends[i]
      }
      if (isCancelled()) throw new PvCancelled()
      log('info', '音轨分析', {
        偏移毫秒: Math.round(audio.offsetSec * 1000), 锐度: audio.sharpness, 采用音轨: audio.used,
        分段对齐点: audio.anchors?.length ?? 0, 八度投票: audio.octaveVote, 采用八度: audio.octaveApplied,
        音高吻合: audio.pitchAgree, 补出连击: audio.repeatedAttacks ?? 0
      })
    }
  }

  // 最后一帧顶端的预告音可能还要几秒才会落键。片尾剪掉的部分不能在 MIDI 中继续演奏。
  const endTime = cal.duration > 0 ? cal.duration : scan.frameTimes[scan.frameTimes.length - 1] + 1 / Math.max(1, cal.fps)
  const audibleNotes = notes.filter(n => {
    n.start = Math.max(0, Math.round(n.start * 10000) / 10000)
    n.end = Math.min(endTime, Math.round(n.end * 10000) / 10000)
    return n.end - n.start >= 0.01
  })
  send({
    t: 'transcribed',
    id: job.id,
    result: {
      ok: true,
      notes: audibleNotes,
      frameTimes: scan.frameTimes,
      scroll: scan.scroll,
      audio,
      registered: scan.registered,
      hidden: scan.hidden,
      pxPerSec: Math.round(pxPerSec * 100) / 100,
      ms: Date.now() - started
    }
  })
}

async function run(job: PvCalibrateJob | PvTranscribeJob): Promise<void> {
  try {
    if (job.t === 'calibrate') await calibrate(job)
    else await transcribe(job)
  } catch (error) {
    const isCancel = error instanceof PvCancelled
    send({ t: 'error', id: job.id, message: isCancel ? '已取消' : error instanceof Error ? error.message : String(error), cancelled: isCancel })
    if (!isCancel && !isCalibrateError(error)) {
      log('warn', `视频扒谱失败（${job.t}）`, { detail: error instanceof Error ? (error.stack ?? error.message) : String(error) })
    }
  } finally {
    cancelled.delete(job.id)
  }
}

let chain: Promise<void> = Promise.resolve()

port?.on('message', (msg: PvWorkerIn) => {
  if (msg.t === 'cancel') {
    cancelled.add(msg.id)
    return
  }
  if (msg.t === 'dispose') {
    port?.close()
    return
  }
  chain = chain.then(() => run(msg))
})
