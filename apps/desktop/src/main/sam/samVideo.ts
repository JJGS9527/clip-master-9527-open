/**
 * AI 自定义抠像。只解码一次，透明帧直接交给 VP9，不把两套逐帧 PNG 落盘。
 * 输入帧率、颜色和蒙版来自同一帧。自适应只减少模型调用，仍给每个输出帧计算边缘。
 */
import { encodePipe } from '../matting/alphaEncoder'
import { buildRotoFile, encodeRotoFrame, type RotoBox } from '../../../../../packages/preview-engine/src/rotoCodec'
import { renameSync, unlinkSync, writeFileSync } from 'node:fs'
import type { InferenceSession } from 'onnxruntime-node'
import { FACE_INPUT, faceDecode, facePreprocess, type FaceBox } from '../../shared/faceDetect'
import { personPrompt, type SamPrompt } from '../../shared/samModel'
import { refineAlpha } from '../mattingRefine'
import { maskFromLogits, promptArrays, resizeBilinear, SamMemory, type SamEngine, type DecodeResult } from './samCore'
import { openFrames } from './samFrames'
import type { VideoJob } from './samProtocol'

const clamp = (x: number): number => Math.max(0, Math.min(1, x))

/** 小图差异用于决定何时重新分割。单个局部块的变化也会触发，手部不会被静止的背景淹没。 */
export function motionSample(rgb: Uint8Array, w: number, h: number): Uint8Array {
  const sample = new Uint8Array(96 * 96)
  for (let y = 0, k = 0; y < 96; y++) {
    const row = Math.floor((y + 0.5) * h / 96) * w
    for (let x = 0; x < 96; x++) {
      const i = (row + Math.floor((x + 0.5) * w / 96)) * 3
      sample[k++] = (rgb[i] + rgb[i + 1] * 2 + rgb[i + 2]) >> 2
    }
  }
  return sample
}

export function frameChange(a: Uint8Array, b: Uint8Array): { move: boolean; cut: boolean; mean: number } {
  const blocks = new Uint16Array(12 * 12)
  let total = 0, max = 0, changed = 0
  for (let i = 0; i < a.length; i++) {
    const diff = Math.abs(a[i] - b[i])
    total += diff
    if (diff > 32) changed++
    const j = Math.floor(i / (96 * 8)) * 12 + ((i % 96) >> 3)
    blocks[j] += diff
    if (blocks[j] > max) max = blocks[j]
  }
  const mean = total / a.length
  return { mean, cut: mean > 32 && changed > a.length * 0.36, move: mean >= 3.2 || max >= 64 * 24 }
}

type Anchor = { index: number; logits: Float32Array; sample: Uint8Array }

export async function segmentVideo(
  job: VideoJob, sam: SamEngine, check: () => void, progress: (n: number) => void
): Promise<{ inferred: number; cuts: number }> {
  const { w, h, startSec, count, fps } = job
  const manual = Boolean(job.prompt.box || job.prompt.points.some(p => p.label === 1))
  const maxGap = job.quality === 'precise' ? 1 : Math.max(1, Math.min(10, Math.round(fps * 0.30)))
  const n = sam.c.image_size
  const pixels = new Float32Array(3 * n * n)
  const plane = new Float32Array(w * h)
  const frame = new Uint8Array(w * h * 4)
  const mix = new Float32Array(256 * 256)
  const reader = openFrames({ file: job.file, ffmpeg: job.ffmpeg, fromSec: startSec, maxFrames: count, size: n, width: w, height: h, fps, outputFps: fps, still: job.still })
  const rotoFrames: Uint8Array[] = []
  const boxes: RotoBox[] = []
  const tmp = job.out + '.tmp'
  let sink: ReturnType<typeof encodePipe> | undefined
  let faces: InferenceSession | undefined
  let memory: SamMemory | undefined
  let anchorIndex = 0, inferred = 0, cuts = 0, written = 0
  let previousArea = 0
  const autoPrompt = async (rgb: Uint8Array): Promise<SamPrompt> => {
    if (manual) return job.prompt
    let detected: FaceBox[] = []
    if (job.faceModel) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const ort = require('onnxruntime-node') as typeof import('onnxruntime-node')
      faces ??= await ort.InferenceSession.create(job.faceModel, { executionProviders: ['cpu'], intraOpNumThreads: 2 })
      const pre = facePreprocess(rgb, w, h, FACE_INPUT, 3)
      const input = new ort.Tensor('float32', pre.data, [1, 3, FACE_INPUT, FACE_INPUT])
      const out = await faces.run({ [faces.inputNames[0]]: input })
      detected = faceDecode(out as Record<string, { data: Float32Array }>, w, h, pre.k, FACE_INPUT)
    }
    const result = personPrompt(detected)
    result.points.push(...job.prompt.points)
    return result
  }

  const segment = async (rgb: Uint8Array, index: number, sample: Uint8Array, reset: boolean): Promise<Anchor> => {
    check()
    for (let channel = 0; channel < 3; channel++) {
      const scale = 1 / (255 * sam.c.image_std[channel])
      const bias = sam.c.image_mean[channel] / sam.c.image_std[channel]
      for (let i = 0; i < plane.length; i++) plane[i] = rgb[i * 3 + channel] * scale - bias
      resizeBilinear(plane, w, h, n, n, pixels.subarray(channel * n * n, (channel + 1) * n * n))
    }
    const v = await sam.encode(pixels)
    check()
    const seed = async (): Promise<DecodeResult> => {
      const prompt = await autoPrompt(rgb)
      const d = await sam.decode(v, v.feats2NoMem, promptArrays(prompt, n))
      if (d.score <= 0) throw new Error('第 ' + (index + 1) + ' 帧未识别到主体')
      if (!manual) {
        const covered = prompt.points.filter(p => p.label === 1 && d.lowRes[Math.min(255, Math.floor(p.y * 256)) * 256 + Math.min(255, Math.floor(p.x * 256))] > 0).length
        if (covered < Math.ceil(prompt.points.filter(p => p.label === 1).length * 0.75)) throw new Error('人物轮廓不完整，请检查自定义抠像选点')
      }
      anchorIndex = 0
      memory = new SamMemory(sam, await sam.encodeMemory(v, d, true), 0, count - index)
      return d
    }
    const areaOf = (d: DecodeResult): number => {
      let sum = 0
      for (let i = 0; i < d.lowRes.length; i += 4) if (d.lowRes[i] >= 0) sum++
      return sum * 4 / d.lowRes.length
    }
    let d = !memory || reset ? await seed() : await memory.track(++anchorIndex, 1, v)
    let area = areaOf(d)
    if (!manual && !reset && previousArea > 0 && (d.score <= 0 || area < previousArea * 0.55 || area > previousArea * 1.85)) {
      d = await seed()
      area = areaOf(d)
    }
    if (d.score <= 0 || area <= 0 || (!manual && (area > 0.97 || area < 0.008))) {
      throw new Error('第 ' + (index + 1) + ' 帧主体丢失或轮廓异常')
    }
    previousArea = area
    memory?.prune(anchorIndex)
    inferred++
    return { index, logits: d.lowRes, sample }
  }

  const render = async (rgb: Uint8Array, from: Anchor, to: Anchor): Promise<void> => {
    check()
    const t = to.index === from.index ? 1 : clamp((written - from.index) / (to.index - from.index))
    let logits = to.logits
    if (t < 1) {
      // 在分割置信度上插值，再用当前帧的亮度修边，避免淡入淡出造成两重半透明轮廓。
      for (let i = 0; i < mix.length; i++) mix[i] = from.logits[i] + (to.logits[i] - from.logits[i]) * t
      logits = mix
    }
    for (let i = 0, j = 0; i < plane.length; i++, j += 3) {
      plane[i] = (rgb[j] * 0.299 + rgb[j + 1] * 0.587 + rgb[j + 2] * 0.114) / 255
    }
    const mask = maskFromLogits(logits, 256, w, h, plane)
    for (let i = 0, j = 0, k = 0; i < plane.length; i++, j += 3, k += 4) {
      frame[k] = rgb[j]
      frame[k + 1] = rgb[j + 1]
      frame[k + 2] = rgb[j + 2]
      // 衣褶、手表等内部弱置信度区域不应透出背景。外轮廓及用户指定的物体保留软边。
      const alpha = mask.alpha[i]
      frame[k + 3] = !manual && alpha > 70 && alpha < 255 && i >= w * 3 && i < plane.length - w * 3 &&
        i % w >= 3 && i % w < w - 3 && mask.alpha[i - 3] > 70 && mask.alpha[i + 3] > 70 &&
        mask.alpha[i - w * 3] > 70 && mask.alpha[i + w * 3] > 70 ? 255 : alpha
    }
    refineAlpha(frame, w, h, job.refine)
    if (job.roto) {
      let x0 = w, y0 = h, x1 = -1, y1 = -1
      for (let y = 0, i = 0; y < h; y++) {
        for (let x = 0; x < w; x++, i++) {
          const a = mask.alpha[i] = frame[4 * i + 3]
          if (a < 128) continue
          x0 = Math.min(x, x0)
          y0 = Math.min(y, y0)
          x1 = Math.max(x, x1)
          y1 = Math.max(y, y1)
        }
      }
      if (x1 < 0) throw new Error('修边后没有保留主体，请减小收缩量')
      boxes.push([x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h])
      rotoFrames.push(encodeRotoFrame(mask.alpha))
    } else {
      sink ??= encodePipe(job, tmp)
      await sink.write(frame)
    }
    progress(++written)
  }

  try {
    let last: Anchor | undefined
    let previous: Uint8Array | undefined
    const pending: Uint8Array[] = []
    for (let i = 0; i < count; i++) {
      check()
      const raw = await reader.next()
      if (!raw) throw new Error('素材不足 ' + count + ' 帧，实际解出 ' + i + ' 帧')
      const rgb = raw.rgb
      const sample = motionSample(rgb, w, h)
      const cut = !!previous && frameChange(previous, sample).cut
      previous = sample
      if (last && !cut && i < count - 1 && i - last.index < maxGap && !frameChange(last.sample, sample).move) {
        pending.push(rgb)
        continue
      }
      if (cut && last) {
        // 最后一帧在切点前单独推理。两侧遮罩绝不跨镜混合。
        if (pending.length) {
          const end = pending[pending.length - 1]
          const edge = await segment(end, i - 1, motionSample(end, w, h), false)
          for (const image of pending) await render(image, last, edge)
          pending.length = 0
        }
        cuts++
      }
      const next = await segment(rgb, i, sample, cut)
      for (const image of pending) await render(image, last ?? next, next)
      pending.length = 0
      await render(rgb, next, next)
      last = next
    }
    if (written !== count) throw new Error('自定义抠像未输出完整帧')
    if (job.roto) {
      writeFileSync(tmp, buildRotoFile({
        v: 1, w, h, count, times: boxes.map((_, i) => +(startSec + i / fps).toFixed(6)), boxes,
        scores: boxes.map(() => 1), ref: 0, fps, source: job.file, asset: job.roto.asset, key: job.roto.key,
        meta: { model: 'sam2.1-tiny-video', provider: sam.provider, quality: job.quality, inferred }
      }, rotoFrames))
    } else if (sink) await sink.finish()
    else throw new Error('透明视频编码器未启动')
    check()
    renameSync(tmp, job.out)
    return { inferred, cuts }
  } finally {
    reader.close()
    await sink?.stop()
    await faces?.release().catch(() => undefined)
    try { unlinkSync(tmp) } catch { /* 正常完成时已改名 */ }
  }
}
