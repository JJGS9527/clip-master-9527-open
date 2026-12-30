/** 单任务 CPU 抠像进程。只依赖像素算法、PNG 读写及应用自带的 FFmpeg。 */
import { writeFile } from 'node:fs/promises'
import { PNG } from 'pngjs'
import { buildRotoFile, encodeRotoFrame, type RotoBox } from '../../../../../packages/preview-engine/src/rotoCodec'
import { alphaBox, cropPixels, padBox } from '../../shared/stickerCutout'
import { refineAlpha } from '../mattingRefine'
import { openFrames } from '../sam/samFrames'
import { AlgorithmMasker } from './algorithm'
import type { AlgorithmJob, AlgorithmReply, AlgorithmStats } from './algorithmProtocol'
import { encodePipe } from './alphaEncoder'

const port = process.parentPort
const send = (msg: AlgorithmReply) => port.postMessage(msg)
let cancelled = false
let interrupt: (() => void) | undefined
function check() {
  if (cancelled) throw Error('已取消')
}

async function processFrames(job: AlgorithmJob): Promise<AlgorithmStats> {
  const { w, h, fps, count, startSec, settings, temp } = job
  const started = Date.now()
  const image = job.kind === 'image' || job.kind === 'sticker'
  const algorithm = new AlgorithmMasker(w, h, settings, job.hints, job.object)
  const reader = openFrames({
    file: job.file,
    ffmpeg: job.ffmpeg,
    width: w,
    height: h,
    maxFrames: count,
    fps,
    fromSec: startSec,
    size: 0,
    outputFps: fps,
    still: job.still,
    rgba: true,
    vp9Alpha: job.vp9Alpha
  })
  const frames: Uint8Array[] = [],
    boxes: Array<RotoBox | null> = []
  const alpha = new Uint8Array(w * h)
  let width = w,
    height = h,
    lost = 0,
    cuts = 0,
    sum = 0,
    last = 0,
    bytes = 0
  let route = ''
  let sink: ReturnType<typeof encodePipe> | undefined
  interrupt = () => {
    reader.close()
    void sink?.stop()
  }
  try {
    for (let i = 0; i < count; i++) {
      check()
      const raw = await reader.next()
      check()
      if (!raw) throw Error('原素材不足 ' + count + ' 帧，实际解出 ' + i + ' 帧')
      const rgba = raw.rgb
      // 已带透明区域的贴纸只裁留白，避免重复抠图破坏原边缘。
      let transparent = 0
      if (job.kind === 'sticker' || job.raw) {
        for (let j = 3; j < rgba.length; j += 4) {
          if (job.raw) rgba[j] = 255
          else if (rgba[j] < 12) transparent++
        }
      }
      if (job.kind === 'sticker' && transparent > w * h * 0.01) {
        route = 'alpha'
      } else {
        if (i === 0) await algorithm.prepare(image || job.still || count < 2)
        check()
        if (job.refine) for (let j = 0; j < alpha.length; j++) alpha[j] = rgba[j * 4 + 3]
        const result = algorithm.apply(rgba)
        route = result.method
        cuts = result.cuts
        if (job.refine) {
          refineAlpha(rgba, w, h, job.refine)
          for (let j = 0; j < alpha.length; j++) rgba[j * 4 + 3] = Math.min(alpha[j], rgba[j * 4 + 3])
        }
      }
      let mass = 0
      for (let j = 0; j < alpha.length; j++) mass += alpha[j] = rgba[j * 4 + 3]
      const share = mass / (w * h * 255)
      sum += share
      if (mass === 0) lost++
      if (image) {
        const tight = alphaBox(rgba, w, h)
        if (!tight) throw Error('抠像后画面全透明，请调整背景色、容差或选框')
        const box = job.kind === 'sticker' ? padBox(tight, w, h) : { x: 0, y: 0, w, h }
        width = box.w
        height = box.h
        const png = new PNG({ width, height })
        png.data = Buffer.from(job.kind === 'sticker' ? cropPixels(rgba, w, box) : rgba)
        await writeFile(temp, PNG.sync.write(png))
      } else if (job.kind === 'roto') {
        const b = alphaBox(rgba, w, h)
        boxes.push(b ? [b.x / w, b.y / h, (b.x + b.w) / w, (b.y + b.h) / h] : null)
        const encoded = encodeRotoFrame(alpha)
        bytes += encoded.length
        if (bytes > 192 * 1024 * 1024) throw Error('逐帧遮罩数据过大，请拆分为较短的抠像区间')
        frames.push(encoded)
      } else {
        sink ??= encodePipe(job, temp)
        await sink.write(rgba)
      }
      if (Date.now() - last > 140 || i === count - 1) {
        last = Date.now()
        send({ t: 'progress', done: i + 1, total: count })
      }
    }
    check()
    if (lost === count || sum / count >= 0.99999)
      throw Error(
        lost === count
          ? settings.mode === 'mog2' || settings.mode === 'knn'
            ? '未发现相对首帧移动的主体。请从空景开始，静止人像请选 GrabCut 或口播人像。'
            : '未找到有效前景，请减小容差或调整选框'
          : '没有分离出背景，请检查背景色、选框或切换为自动分离'
      )
    if (job.kind === 'roto') {
      await writeFile(
        temp,
        buildRotoFile(
          {
            v: 1,
            w,
            h,
            count,
            fps,
            source: job.file,
            asset: job.asset,
            key: job.key,
            ref: 0,
            boxes,
            times: boxes.map((_, i) => +(startSec + i / fps).toFixed(6)),
            scores: boxes.map(b => (b ? 1 : 0)),
            meta: { method: 'algorithm', provider: 'cpu', mode: settings.mode }
          },
          frames
        )
      )
    } else if (sink) await sink.finish()
    check()
    return { w: width, h: height, count, lost, cuts, ms: Date.now() - started, share: sum / count, route }
  } finally {
    algorithm.close()
    reader.close()
    await sink?.stop()
    interrupt = undefined
  }
}

let started = false
port.on('message', event => {
  if (event.data === 'cancel') {
    cancelled = true
    interrupt?.()
    return
  }
  if (started) return
  started = true
  void processFrames(event.data as AlgorithmJob)
    .then(stats => send({ t: 'done', stats }))
    .catch(e => send({ t: 'error', message: e instanceof Error ? e.message : String(e), cancelled }))
})
