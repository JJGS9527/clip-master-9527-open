/**
 * AI 对口型的推理线程（MuseTalk 1.5，ONNX）。主线程见 main/lipSyncService.ts。
 *
 * 为什么不在主线程跑：onnxruntime-node 的 session.run 是同步的原生调用，一批 8 帧几百毫秒，会卡住界面。
 *
 * 一次任务：
 * 1. 每个输出帧的 478 个五官点：从工程的五官识别结果（.kbface，按素材时间）插值出来，算 MuseTalk 人脸框并平滑；
 * 2. 配音 → whisper 特征 → 每帧的音频提示；
 * 3. 参考帧：按头的朝向挑几张嘴闭着的（每帧拿自己当参考的话，原片的嘴型会漏进来；全段只用一张的话，头一转画出来的嘴就偏），
 *    每帧用朝向最接近的那张（lipSyncFace.pickReferences）；
 * 4. 一批 8 帧：裁脸 → VAE 编码（遮下半）→ UNet（一步）→ VAE 解码 → 按遮罩贴回 → 写进编码器。没找到脸的帧原样写。
 *    只换嘴唇时，贴回前在生成的脸和原片上各找一遍嘴唇：生成的嘴左右对齐到原片的嘴，嘴唇颜色对齐原片。
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parentPort, workerData } from 'node:worker_threads'
import { faceMeshSpanAt, parseFaceMeshFile } from '../../../../../packages/preview-engine/src/faceMeshCodec'
import { audioPrompt, parseMelFilters, parsePcm, whisperFeatures } from './lipSyncAudio'
import { S, boxesForTrack, cropFace, pickReferences, sampleGenCrop, type FaceBox } from './lipSyncFace'
import { MESH_INPUT, meshToFrame, roiFromPoints, sampleCrop, sigmoid, type Roi } from '../faceMesh/faceMeshCore'
import type { InferenceSession } from 'onnxruntime-node'
import { createEngine, grabFrame, openReader, openWriter, releaseEngine, type MuseTalkEngine, type Ort } from './lipSyncIo'
import { newLipTone, pasteFace } from './lipSyncPaste'
import type { LipSyncCompositeJob, LipSyncJob, LipSyncWorkerData, LipSyncWorkerIn, LipSyncWorkerOut } from './lipSyncProtocol'

let data = workerData as LipSyncWorkerData
const send = (msg: LipSyncWorkerOut): void => {
  if (parentPort) parentPort.postMessage(msg)
  else process.parentPort.postMessage(msg)
}
const log = (level: 'info' | 'warn' | 'debug', message: string, extra?: Record<string, unknown>): void => send({ t: 'log', level, message, data: extra })

class Cancelled extends Error { }
const cancelled = new Set<number>()
const check = (id: number): void => {
  if (cancelled.has(id)) throw new Cancelled('已取消')
}

let enginePromise: Promise<MuseTalkEngine> | null = null
function engine(): Promise<MuseTalkEngine> {
  if (!enginePromise) {
    const t0 = Date.now()
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ort = require('onnxruntime-node') as Ort
    enginePromise = createEngine(ort, data.dir, data.gpu, data.deviceId, log).then((e) => {
      send({ t: 'ready', provider: e.provider, ms: Date.now() - t0 })
      return e
    })
    enginePromise.catch(() => {
      enginePromise = null
    })
  }
  return enginePromise
}

const IMG = 3 * S * S
const LAT = 4 * 32 * 32
const D = 384

// ── 生成的脸上再找嘴唇（region = 'lips'） ───────────────────────────────

let meshPromise: Promise<InferenceSession | null> | null = null
/** 478 点关键点模型（CPU、两个线程：一次 5–6 毫秒）；没带模型就返回 null，遮罩退回只按原片嘴唇 */
function meshSession(ort: Ort): Promise<InferenceSession | null> {
  if (!meshPromise) {
    const file = data.meshModel
    meshPromise = !file
      ? Promise.resolve(null)
      : ort.InferenceSession.create(new Uint8Array(readFileSync(file)), { executionProviders: ['cpu'], intraOpNumThreads: 2, interOpNumThreads: 1, logSeverityLevel: 3 }).catch((error: unknown) => {
        log('warn', '五官识别模型加载失败：只换嘴唇时按原片嘴唇定范围', { detail: error instanceof Error ? error.message : String(error) })
        return null
      })
  }
  return meshPromise
}

const meshIn = new Float32Array(MESH_INPUT * MESH_INPUT * 3)

/** 嘴的中线 x：两嘴角中点和上下唇正中两点的平均 */
const mouthMidX = (q: Float32Array): number => (q[61 * 2] + q[291 * 2] + q[0 * 2] + q[17 * 2]) / 4

/** meshIn 里的 256×256 裁剪跑一次 478 点网络 → 原画面坐标；没把握（< 0.5）返回 null */
async function runMesh(ort: Ort, mesh: InferenceSession, roi: Roi): Promise<Float32Array | null> {
  const out = await mesh.run({ [mesh.inputNames[0] ?? 'input_12']: new ort.Tensor('float32', meshIn, [1, MESH_INPUT, MESH_INPUT, 3]) })
  let raw: ArrayLike<number> | null = null
  let score = 0
  for (const [name, tensor] of Object.entries(out)) {
    const d = tensor.data as Float32Array
    if (d.length === 478 * 3) raw = d
    else if (name === 'Identity_1' || (d.length === 1 && name !== 'Identity_2')) score = Number(d[0])
  }
  if (!raw || sigmoid(score) < 0.5) return null
  const g = new Float32Array(478 * 2)
  meshToFrame(raw, roi, g)
  return g
}

/**
 * 生成的嘴唇在原画面里的位置：原画面 + 重画的下半张脸，按这一帧原片五官点定裁剪框，跑一次 478 点网络。
 * 再用同一个框、同一个网络在原片上找一遍（orig）：生成的和原片的嘴拿同一把尺子量，左右对齐和嘴唇取色才不带系统偏差
 * （工程里的五官点是另一次识别再插值、平滑过的，和这里差一两个像素）。
 * 生成的没把握或者嘴跑出原片嘴的位置太远（认错）就返回 null。
 */
async function genLips(ort: Ort, mesh: InferenceSession, rgb: Uint8Array, W: number, H: number, box: FaceBox, pts: Float32Array, gen: Float32Array, off: number): Promise<{ gen: Float32Array; orig: Float32Array | null } | null> {
  const roi = roiFromPoints(pts)
  sampleGenCrop(rgb, W, H, roi, box, gen, off, meshIn)
  const g = await runMesh(ort, mesh, roi)
  if (!g) return null
  // 嘴中心（13 / 14 中点）离原片的嘴不能超过半个嘴宽
  const mw = Math.hypot(pts[61 * 2] - pts[291 * 2], pts[61 * 2 + 1] - pts[291 * 2 + 1])
  const ox = (pts[13 * 2] + pts[14 * 2]) / 2
  const oy = (pts[13 * 2 + 1] + pts[14 * 2 + 1]) / 2
  const gx = (g[13 * 2] + g[14 * 2]) / 2
  const gy = (g[13 * 2 + 1] + g[14 * 2 + 1]) / 2
  if (!(mw > 2) || Math.hypot(gx - ox, gy - oy) > mw * 0.5) return null
  sampleCrop(rgb, W, H, roi, meshIn)
  return { gen: g, orig: await runMesh(ort, mesh, roi) }
}

/** 点每帧抖一两个像素，遮罩边和对齐量就跟着闪：和上一帧 6 : 4 平均（就地改 cur） */
const smoothPts = (cur: Float32Array, prev: Float32Array | null): void => {
  if (prev) for (let k = 0; k < cur.length; k += 1) cur[k] = cur[k] * 0.6 + prev[k] * 0.4
}

/** 每个输出帧的五官点（输出画面像素坐标）；没脸 / 识别权重低的帧是 null */
function pointsForFrames(job: Pick<LipSyncJob, 'meshPath' | 'startSec' | 'fps' | 'W' | 'H'>, n: number): Array<Float32Array | null> {
  const file = parseFaceMeshFile(readFileSync(job.meshPath))
  if (!file) throw new Error('五官识别结果读不出来')
  const { header, coords, weights } = file
  const P = header.points
  const out: Array<Float32Array | null> = []
  for (let i = 0; i < n; i += 1) {
    const span = faceMeshSpanAt(header, job.startSec + i / job.fps)
    if (!span) {
      out.push(null)
      continue
    }
    const { i0, i1, f } = span
    if ((weights[i0] ?? 0) * (1 - f) + (weights[i1] ?? 0) * f < 128) {
      out.push(null)
      continue
    }
    const pts = new Float32Array(P * 2)
    for (let k = 0; k < P; k += 1) {
      const a = (i0 * P + k) * 2
      const b = (i1 * P + k) * 2
      pts[k * 2] = ((coords[a] + (coords[b] - coords[a]) * f) / header.scale) * job.W
      pts[k * 2 + 1] = ((coords[a + 1] + (coords[b + 1] - coords[a + 1]) * f) / header.scale) * job.H
    }
    out.push(pts)
  }
  return out
}

async function run(job: LipSyncJob): Promise<void> {
  const t0 = Date.now()
  send({ t: 'progress', id: job.id, phase: 'load', done: 0, total: 0 })
  const e = await engine()
  const { ort } = e
  check(job.id)
  const N = Math.max(1, Math.round(job.durationSec * job.fps))
  const pts = pointsForFrames(job, N)
  const boxes = boxesForTrack(pts, 0.04, 5)
  const noFace = pts.filter((p) => !p).length
  if (noFace === N) throw new Error('这段画面里没找到人脸（脸太小、太侧、被挡住，或者画面里没有人）')
  // 参考帧：按头的朝向挑几张嘴闭着的（见 pickReferences），每帧用朝向最接近的那张
  const { refs, refOf } = pickReferences(pts)
  // 声音
  send({ t: 'progress', id: job.id, phase: 'audio', done: 0, total: 1 })
  const pcm = parsePcm(readFileSync(job.pcmPath))
  const filters = parseMelFilters(readFileSync(join(data.dir, 'mel_filters_201x80.f32')))
  const wf = await whisperFeatures(ort, e.whisper, pcm, filters, () => check(job.id))
  const rows = 10 * wf.layers
  check(job.id)
  // 参考帧的 latent
  const refLatents = new Map<number, Float32Array>()
  const refImg = new Float32Array(IMG)
  for (const r of refs) {
    check(job.id)
    const refRgb = await grabFrame(job.ffmpeg, job.video, job.startSec + r / job.fps, job.W, job.H)
    cropFace(refRgb, job.W, job.H, boxes[r] as NonNullable<(typeof boxes)[number]>, refImg, null, 0)
    const refOut = await e.venc.run({ [e.venc.inputNames[0]]: new ort.Tensor('float32', refImg, [1, 3, S, S]) })
    refLatents.set(r, Float32Array.from(refOut[e.venc.outputNames[0]].data as Float32Array))
  }
  const refUse = new Map<number, number>()
  for (const r of refOf) if (r >= 0) refUse.set(r, (refUse.get(r) ?? 0) + 1)
  const ref = [...refUse.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? refs[0]

  const B = Math.max(1, Math.min(16, job.batch))
  const full = new Float32Array(B * IMG)
  const masked = new Float32Array(B * IMG)
  const sample = new Float32Array(B * 2 * LAT)
  const aud = new Float32Array(B * rows * D)
  const lipsOnly = job.region === 'lips'
  const mesh = lipsOnly ? await meshSession(ort) : null
  /** 上一帧生成嘴唇的点：和这一帧对半平均（点每帧抖一两个像素，遮罩边就跟着闪） */
  let prevGen: Float32Array | null = null
  let prevOrig: Float32Array | null = null
  const lipTone = newLipTone()
  let genFound = 0
  /**
   * 张嘴幅度适配（2026-12-09）：MuseTalk 的参考帧是闭嘴的，画出来的嘴普遍比本人张得小；张嘴幅度大的人（例：测试片 ava raw）
   * 对完口型像含着嘴说话。按「原片张嘴的 85 分位 ÷ 生成嘴张嘴的 85 分位」估一个竖直放大倍数（0.9–1.6），
   * 跨帧平滑，交给贴回那一步在嘴周竖着放大（lipSyncPaste 的 openGain）。张嘴 = 上下唇内侧中点距离 ÷ 嘴宽。
   */
  const openOf = (q: Float32Array): number => {
    const w = Math.abs(q[291 * 2] - q[61 * 2])
    return w > 1 ? Math.max(0, q[14 * 2 + 1] - q[13 * 2 + 1]) / w : 0
  }
  const q85 = (a: number[]): number => {
    if (!a.length) return 0
    const s = [...a].sort((x, y) => x - y)
    return s[Math.min(s.length - 1, Math.floor(s.length * 0.85))]
  }
  const origSorted = pts
    .filter((q): q is Float32Array => Boolean(q))
    .map(openOf)
    .sort((a, b) => a - b)
  const origOpen = q85(origSorted)
  const genOpens: number[] = []
  const origOpens: number[] = []
  let openGain = 1
  let gainSum = 0
  let gainN = 0
  const reader = openReader(job.ffmpeg, job.video, job.startSec, job.durationSec, job.fps, job.W, job.H)
  const writer = openWriter(job.ffmpeg, job.out, job.W, job.H, job.fps, job.encoderArgs)
  let written = 0
  try {
    for (let i0 = 0; i0 < N; i0 += B) {
      check(job.id)
      const frames: Buffer[] = []
      for (let b = 0; b < B && i0 + b < N; b += 1) {
        const f = await reader.next()
        if (!f) break
        frames.push(f)
      }
      if (!frames.length) break
      // 这一批里有脸的帧
      const todo: number[] = []
      frames.forEach((_, b) => {
        if (boxes[i0 + b]) todo.push(b)
      })
      if (todo.length) {
        const n = todo.length
        todo.forEach((b, j) => {
          cropFace(frames[b], job.W, job.H, boxes[i0 + b] as NonNullable<(typeof boxes)[number]>, full, masked, j * IMG)
          audioPrompt(wf, i0 + b, job.fps, aud, j * rows * D)
        })
        const enc = await e.venc.run({ [e.venc.inputNames[0]]: new ort.Tensor('float32', masked.subarray(0, n * IMG), [n, 3, S, S]) })
        const lat = enc[e.venc.outputNames[0]].data as Float32Array
        todo.forEach((b, j) => {
          sample.set(lat.subarray(j * LAT, (j + 1) * LAT), j * 2 * LAT)
          sample.set(refLatents.get(refOf[i0 + b]) ?? (refLatents.get(ref) as Float32Array), j * 2 * LAT + LAT)
        })
        const u = await e.unet.run({
          sample: new ort.Tensor('float32', sample.subarray(0, n * 2 * LAT), [n, 8, 32, 32]),
          audio: new ort.Tensor('float32', aud.subarray(0, n * rows * D), [n, rows, D])
        })
        const pred = u[e.unet.outputNames[0]].data as Float32Array
        const dec = await e.vdec.run({ [e.vdec.inputNames[0]]: new ort.Tensor('float32', pred, [n, 4, 32, 32]) })
        const gen = dec[e.vdec.outputNames[0]].data as Float32Array
        for (const [j, b] of todo.entries()) {
          const i = i0 + b
          const box = boxes[i] as NonNullable<(typeof boxes)[number]>
          const p = pts[i] as Float32Array
          let genPts: Float32Array | null = null
          let origPts: Float32Array | null = null
          if (mesh) {
            const found = await genLips(ort, mesh, frames[b], job.W, job.H, box, p, gen, j * IMG)
            const linked = i > 0 && Boolean(pts[i - 1])
            if (found) {
              genFound += 1
              genPts = found.gen
              origPts = found.orig
              smoothPts(genPts, linked ? prevGen : null)
              if (origPts) smoothPts(origPts, linked ? prevOrig : null)
            }
            prevGen = genPts
            prevOrig = origPts
            if (genPts) {
              const g = openOf(genPts)
              genOpens.push(g)
              if (genOpens.length > 600) genOpens.shift()
              /**
               * 按分位对齐：这一帧生成的嘴张得有多大，在 MuseTalk 自己画过的嘴里排第几（r），
               * 就放大到原片这个人同一排位的张嘴大小。张得越大差得越多（实测 ava：85 分位 0.27 对 0.23，最大的几帧差得更多），
               * 一个固定倍数补不上。闭嘴（< 0.04）不动；前 12 帧样本太少先不放；倍数跨帧平滑，嘴型变化不抖。
               */
              // 原片的张嘴分布用同一个网络在原片上找的点量（和生成的嘴同一把尺子）；还没有就用整段跟踪点的分布
              if (origPts) {
                origOpens.push(openOf(origPts))
                if (origOpens.length > 600) origOpens.shift()
              }
              const ref = origOpens.length >= 12 ? [...origOpens].sort((a, b) => a - b) : origSorted
              if (genOpens.length >= 12 && ref.length) {
                let below = 0
                for (const v of genOpens) if (v <= g) below += 1
                const target = ref[Math.min(ref.length - 1, Math.floor((below / genOpens.length) * ref.length))]
                const want = g < 0.04 ? 1 : Math.min(1.9, Math.max(0.9, target / g))
                openGain = openGain * 0.5 + want * 0.5
                if (g > 0.12) {
                  gainSum += openGain
                  gainN += 1
                }
              }
            }
          }
          // 生成的嘴左右对齐到原片的嘴：嘴的中线（两嘴角中点 + 上下唇中点）差多少就把生成图挪多少，最多 15% 嘴宽。
          // 原片的嘴用同一个网络在原片上找的点（origPts）量，找不到就不挪
          let shiftX = 0
          if (genPts && origPts) {
            const mw = Math.abs(origPts[291 * 2] - origPts[61 * 2])
            shiftX = Math.max(-0.15 * mw, Math.min(0.15 * mw, mouthMidX(origPts) - mouthMidX(genPts)))
            // 挪一份拷贝：prevGen 留着没挪过的点给下一帧平滑
            genPts = Float32Array.from(genPts)
            for (let k = 0; k < genPts.length; k += 2) genPts[k] += shiftX
          }
          pasteFace(frames[b], job.W, job.H, box, p, gen, j * IMG, {
            region: job.region,
            texture: job.texture,
            colorMatch: job.colorMatch,
            seed: i + 1,
            genPts,
            origLips: origPts,
            shiftX,
            lipTone: genPts && job.colorMatch ? lipTone : undefined,
            openGain
          })
        }
      }
      // 这一批里没脸的帧：生成嘴唇的平滑接不上
      if (todo.length < frames.length) {
        prevGen = null
        prevOrig = null
      }
      for (const f of frames) await writer.write(f)
      written += frames.length
      send({ t: 'progress', id: job.id, phase: 'render', done: written, total: N })
    }
    reader.close()
    check(job.id)
    send({ t: 'progress', id: job.id, phase: 'encode', done: written, total: N })
    await writer.end()
  } catch (error) {
    reader.close()
    writer.kill()
    throw error
  }
  if (!written) throw new Error('一帧都没解出来（素材损坏，或者时间超出了素材长度）')
  const ms = Date.now() - t0
  log('info', '对口型完成', {
    帧数: written,
    没找到脸: noFace,
    参考帧: refs.map((r) => `${r}×${refUse.get(r) ?? 0}`).join(' '),
    范围: job.region,
    ...(lipsOnly ? { 生成嘴唇找到: genFound, 五官模型: mesh ? '有' : '没有', 张嘴适配: { 原片85分位: +origOpen.toFixed(3), 原片同网络85分位: +q85(origOpens).toFixed(3), 生成85分位: +q85(genOpens).toFixed(3), 张嘴时平均放大: gainN ? +(gainSum / gainN).toFixed(2) : 1 }, 上唇提亮: +(lipTone.upGain ?? 1).toFixed(2), 上唇诊断: lipTone.upDiag ?? '' } : {}),
    耗时秒: Math.round(ms / 1000),
    每秒帧数: Number(((written / ms) * 1000).toFixed(1))
  })
  send({ t: 'done', id: job.id, frames: written, noFace, ms, fps: job.fps, refFrame: ref, provider: e.provider })
}

/** 外部引擎（TBDub）的脸部方块按五官点遮罩贴回原片（见 LipSyncCompositeJob） */
async function composite(job: LipSyncCompositeJob): Promise<void> {
  const t0 = Date.now()
  const N = Math.max(1, Math.round(job.durationSec * job.fps))
  const pts = pointsForFrames(job, N)
  const boxes = boxesForTrack(pts, 0.04, 5)
  const noFace = pts.filter((p) => !p).length
  const { x: cx, y: cy, side } = job.crop
  const reader = openReader(job.ffmpeg, job.video, job.startSec, job.durationSec, job.fps, job.W, job.H)
  const gen = openReader(job.ffmpeg, job.gen, 0, job.durationSec, job.fps, side, side)
  const writer = openWriter(job.ffmpeg, job.out, job.W, job.H, job.fps, job.encoderArgs)
  const src = Buffer.alloc(job.W * job.H * 3)
  const none = new Float32Array(0)
  let written = 0
  try {
    for (let i = 0; i < N; i += 1) {
      check(job.id)
      const f = await reader.next()
      if (!f) break
      const g = await gen.next()
      const box = boxes[i]
      const p = pts[i]
      if (g && box && p) {
        f.copy(src)
        const rowBytes = side * 3
        for (let r = 0; r < side; r += 1) g.copy(src, ((cy + r) * job.W + cx) * 3, r * rowBytes, (r + 1) * rowBytes)
        pasteFace(f, job.W, job.H, box, p, none, 0, { region: job.region, colorMatch: job.colorMatch, texture: false, src })
      }
      await writer.write(f)
      written += 1
      if (written % 10 === 0 || written === N) send({ t: 'progress', id: job.id, phase: 'render', done: written, total: N })
    }
    reader.close()
    gen.close()
    check(job.id)
    send({ t: 'progress', id: job.id, phase: 'encode', done: written, total: N })
    await writer.end()
  } catch (error) {
    reader.close()
    gen.close()
    writer.kill()
    throw error
  }
  if (!written) throw new Error('一帧都没解出来（素材损坏，或者时间超出了素材长度）')
  const ms = Date.now() - t0
  log('info', '外部引擎结果已贴回', { 帧数: written, 没找到脸: noFace, 耗时秒: Math.round(ms / 1000) })
  send({ t: 'done', id: job.id, frames: written, noFace, ms, fps: job.fps, refFrame: -1, provider: 'none' })
}

let queue: Promise<void> = Promise.resolve()

function handleJob(msg: LipSyncWorkerIn): void {
  if (msg.t === 'cancel') {
    cancelled.add(msg.id)
    return
  }
  if (msg.t === 'dispose') {
    void (async () => {
      const e = enginePromise ? await enginePromise.catch(() => null) : null
      await releaseEngine(e)
      enginePromise = null
    })()
    return
  }
  if (msg.t === 'run' || msg.t === 'composite') {
    queue = queue.then(async () => {
      try {
        if (msg.t === 'run') await run(msg)
        else await composite(msg)
      } catch (error) {
        const isCancel = error instanceof Cancelled
        send({ t: 'error', id: msg.id, message: isCancel ? '已取消' : error instanceof Error ? error.message : String(error), cancelled: isCancel })
      } finally {
        cancelled.delete(msg.id)
      }
    })
  }
}

if (parentPort) parentPort.on('message', handleJob)
else process.parentPort.on('message', ({ data: msg }) => {
  if (msg.t === 'init') data = msg.data
  else handleJob(msg)
})
