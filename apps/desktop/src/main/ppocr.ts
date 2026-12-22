/**
 * PP-OCRv4 中文文字识别（onnxruntime-node，CPU）：直播评论识别的默认引擎，比 Windows 自带的识别准得多
 * （同一张记事本截图：Windows 认错「可爱」、丢冒号；这个五条评论一字不差）。
 *
 * 模型随安装包带（resources/mg/models/ppocr，约 16 MB，Apache-2.0），前后处理照 RapidOCR（rapidocr_onnxruntime 1.4.4）：
 * 1. 检测（DB）：图片按「短边至少 736」缩放、两边取 32 的倍数，BGR、(x/255-0.5)/0.5 → 概率图；
 *    大于 0.3 的算字，2×2 膨胀，连通块 → 框（评论区的字都是横排，用正框，不做旋转框），
 *    框内平均概率低于 0.5 的丢掉，按 DB 的 unclip（面积 × 1.6 / 周长）往外扩；
 * 2. 识别（CTC）：每个框裁出来缩到高 48，同样归一化 → 每列取最大 → 去重、去空白 → 查字表（6623 字 + 空格）；
 *    平均置信度低于 0.5 的丢掉；
 * 3. 同一行的几个框（昵称和内容颜色不同，常被分成两块）按从左到右拼成一行。
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import { PNG } from 'pngjs'
import type { LiveOcrLine } from '../shared/liveOcr'
import { mainLog } from './fileLog'

type OrtModule = typeof import('onnxruntime-node')
type Session = Awaited<ReturnType<OrtModule['InferenceSession']['create']>>

const DIR_PARTS = ['mg', 'models', 'ppocr']
function modelDir(): string | null {
  const candidates = [join(app.getAppPath(), 'resources', ...DIR_PARTS), join(__dirname, '..', '..', 'resources', ...DIR_PARTS), join(process.resourcesPath ?? '', ...DIR_PARTS)]
  return candidates.find((d) => existsSync(join(d, 'ch_PP-OCRv4_rec_infer.onnx'))) ?? null
}

export function ppocrAvailable(): boolean {
  return modelDir() !== null
}

let engine: Promise<{ ort: OrtModule; det: Session; rec: Session; keys: string[] }> | null = null
function load(): Promise<{ ort: OrtModule; det: Session; rec: Session; keys: string[] }> {
  if (!engine) {
    engine = (async () => {
      const dir = modelDir()
      if (!dir) throw new Error('找不到 PP-OCR 模型（resources/mg/models/ppocr）')
      const started = Date.now()
      // 用 require 不用 import()：正式包把主进程编成 V8 字节码，字节码里的动态 import() 会直接报
      // 「A dynamic import callback was not specified」（节拍 / 深度 / 面部网格 / SAM 的 worker 一直是 require）
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const ort = require('onnxruntime-node') as OrtModule
      const opts = { executionProviders: ['cpu'], intraOpNumThreads: 2, interOpNumThreads: 1, logSeverityLevel: 3 as const }
      const det = await ort.InferenceSession.create(join(dir, 'ch_PP-OCRv4_det_infer.onnx'), opts)
      const rec = await ort.InferenceSession.create(join(dir, 'ch_PP-OCRv4_rec_infer.onnx'), opts)
      // 字表：0 是 CTC 的空白，最后补一个空格（和 PaddleOCR 一样）
      const keys = ['', ...readFileSync(join(dir, 'ppocr_keys_v1.txt'), 'utf8').replace(/\r/g, '').split('\n'), ' ']
      mainLog('liveOcr', 'info', 'PP-OCR 模型已加载', { ms: Date.now() - started, 字数: keys.length - 2 })
      return { ort, det, rec, keys }
    })().catch((error: unknown) => {
      engine = null
      throw error
    })
  }
  return engine
}

type Img = { w: number; h: number; data: Uint8Array }

/** 双线性缩放一块（sx, sy, sw, sh）到 dw × dh，写成 BGR、(x/255-0.5)/0.5 的 CHW 浮点 */
function toTensor(img: Img, sx: number, sy: number, sw: number, sh: number, dw: number, dh: number, padW = dw): Float32Array {
  const out = new Float32Array(3 * dh * padW)
  const plane = dh * padW
  const fx = sw / dw
  const fy = sh / dh
  for (let y = 0; y < dh; y += 1) {
    const syf = Math.max(0, Math.min(sh - 1, (y + 0.5) * fy - 0.5)) + sy
    const y0 = Math.floor(syf)
    const y1 = Math.min(img.h - 1, y0 + 1)
    const ty = syf - y0
    for (let x = 0; x < dw; x += 1) {
      const sxf = Math.max(0, Math.min(sw - 1, (x + 0.5) * fx - 0.5)) + sx
      const x0 = Math.floor(sxf)
      const x1 = Math.min(img.w - 1, x0 + 1)
      const tx = sxf - x0
      const i00 = (y0 * img.w + x0) * 4
      const i01 = (y0 * img.w + x1) * 4
      const i10 = (y1 * img.w + x0) * 4
      const i11 = (y1 * img.w + x1) * 4
      const o = y * padW + x
      for (let c = 0; c < 3; c += 1) {
        const v = (img.data[i00 + c] * (1 - tx) + img.data[i01 + c] * tx) * (1 - ty) + (img.data[i10 + c] * (1 - tx) + img.data[i11 + c] * tx) * ty
        // RGBA → BGR：c=0(R) 放第 2 个通道
        out[(2 - c) * plane + o] = (v / 255 - 0.5) / 0.5
      }
    }
  }
  return out
}

/** 透明像素铺白底（PNG 截图一般不透明，兜一下） */
function decode(bytes: Uint8Array): Img {
  const png = PNG.sync.read(Buffer.from(bytes))
  const d = png.data
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]
    if (a < 255) {
      const k = a / 255
      d[i] = d[i] * k + 255 * (1 - k)
      d[i + 1] = d[i + 1] * k + 255 * (1 - k)
      d[i + 2] = d[i + 2] * k + 255 * (1 - k)
    }
  }
  return { w: png.width, h: png.height, data: new Uint8Array(d.buffer, d.byteOffset, d.byteLength) }
}

type Box = { x0: number; y0: number; x1: number; y1: number }

async function detect(e: { ort: OrtModule; det: Session }, img: Img): Promise<Box[]> {
  // 短边至少 736，长边最多 2000，两边取 32 的倍数
  let ratio = Math.min(img.w, img.h) < 736 ? 736 / Math.min(img.w, img.h) : 1
  if (Math.max(img.w, img.h) * ratio > 2000) ratio = 2000 / Math.max(img.w, img.h)
  const rw = Math.max(32, Math.round((img.w * ratio) / 32) * 32)
  const rh = Math.max(32, Math.round((img.h * ratio) / 32) * 32)
  const input = new e.ort.Tensor('float32', toTensor(img, 0, 0, img.w, img.h, rw, rh), [1, 3, rh, rw])
  const res = await e.det.run({ [e.det.inputNames[0]]: input })
  const pred = res[e.det.outputNames[0]].data as Float32Array
  const W = rw
  const H = rh
  // 二值化 + 2×2 膨胀
  const mask = new Uint8Array(W * H)
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const i = y * W + x
      if (pred[i] > 0.3 || (x > 0 && pred[i - 1] > 0.3) || (y > 0 && pred[i - W] > 0.3) || (x > 0 && y > 0 && pred[i - W - 1] > 0.3)) mask[i] = 1
    }
  // 连通块（4 邻接）
  const label = new Int32Array(W * H)
  const boxes: Box[] = []
  const stack: number[] = []
  let next = 0
  for (let start = 0; start < W * H; start += 1) {
    if (!mask[start] || label[start]) continue
    next += 1
    let x0 = W
    let y0 = H
    let x1 = -1
    let y1 = -1
    stack.push(start)
    label[start] = next
    while (stack.length) {
      const i = stack.pop() as number
      const x = i % W
      const y = (i - x) / W
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
      if (x > 0 && mask[i - 1] && !label[i - 1]) (label[i - 1] = next), stack.push(i - 1)
      if (x < W - 1 && mask[i + 1] && !label[i + 1]) (label[i + 1] = next), stack.push(i + 1)
      if (y > 0 && mask[i - W] && !label[i - W]) (label[i - W] = next), stack.push(i - W)
      if (y < H - 1 && mask[i + W] && !label[i + W]) (label[i + W] = next), stack.push(i + W)
    }
    const bw = x1 - x0 + 1
    const bh = y1 - y0 + 1
    if (Math.min(bw, bh) < 3) continue
    // 框内平均概率（DB 的 box_score_fast）
    let s = 0
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) s += pred[y * W + x]
    if (s / (bw * bh) < 0.5) continue
    // unclip：往外扩 面积 × 1.6 / 周长
    const d = (bw * bh * 1.6) / (2 * (bw + bh))
    const ex0 = x0 - d
    const ey0 = y0 - d
    const ex1 = x1 + 1 + d
    const ey1 = y1 + 1 + d
    if (Math.min(ex1 - ex0, ey1 - ey0) < 5) continue
    boxes.push({
      x0: Math.max(0, Math.round((ex0 / W) * img.w)),
      y0: Math.max(0, Math.round((ey0 / H) * img.h)),
      x1: Math.min(img.w, Math.round((ex1 / W) * img.w)),
      y1: Math.min(img.h, Math.round((ey1 / H) * img.h))
    })
  }
  return boxes.filter((b) => b.x1 - b.x0 > 3 && b.y1 - b.y0 > 3)
}

async function recognizeBox(e: { ort: OrtModule; rec: Session; keys: string[] }, img: Img, b: Box): Promise<{ text: string; score: number }> {
  const sw = b.x1 - b.x0
  const sh = b.y1 - b.y0
  const dh = 48
  // PaddleOCR 的最小宽高比是 320 / 48：窄的补到这个宽（右边补 0）
  const dw = Math.max(1, Math.min(3200, Math.ceil((dh * sw) / sh)))
  const padW = Math.max(dw, 320)
  const input = new e.ort.Tensor('float32', toTensor(img, b.x0, b.y0, sw, sh, dw, dh, padW), [1, 3, dh, padW])
  const res = await e.rec.run({ [e.rec.inputNames[0]]: input })
  const out = res[e.rec.outputNames[0]]
  const [, T, C] = out.dims as number[]
  const p = out.data as Float32Array
  let text = ''
  let sum = 0
  let n = 0
  let last = -1
  for (let t = 0; t < T; t += 1) {
    let best = 0
    let bv = -1
    for (let c = 0; c < C; c += 1) {
      const v = p[t * C + c]
      if (v > bv) {
        bv = v
        best = c
      }
    }
    if (best !== 0 && best !== last) {
      text += e.keys[best] ?? ''
      sum += bv
      n += 1
    }
    last = best
  }
  return { text, score: n ? sum / n : 0 }
}

/** 识别一张 PNG：逐行文字 + 位置（像素），和 Windows 识别同一个格式 */
export async function ppocrRecognize(bytes: Uint8Array): Promise<{ w: number; h: number; lines: LiveOcrLine[] }> {
  const e = await load()
  const img = decode(bytes)
  const boxes = await detect(e, img)
  const items: Array<Box & { text: string }> = []
  for (const b of boxes) {
    const r = await recognizeBox(e, img, b)
    if (r.score >= 0.5 && r.text.trim()) items.push({ ...b, text: r.text })
  }
  // 拼行：竖直方向重叠一半以上的算同一行，行内从左到右
  items.sort((a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2)
  const rows: Array<Array<Box & { text: string }>> = []
  for (const it of items) {
    const row = rows.find((r) => {
      const ry0 = Math.min(...r.map((x) => x.y0))
      const ry1 = Math.max(...r.map((x) => x.y1))
      const overlap = Math.min(ry1, it.y1) - Math.max(ry0, it.y0)
      return overlap > Math.min(ry1 - ry0, it.y1 - it.y0) * 0.5
    })
    if (row) row.push(it)
    else rows.push([it])
  }
  const lines: LiveOcrLine[] = rows.map((r) => {
    r.sort((a, b) => a.x0 - b.x0)
    let text = ''
    for (let i = 0; i < r.length; i += 1) {
      const gap = i ? r[i].x0 - r[i - 1].x1 : 0
      const h = r[i].y1 - r[i].y0
      // 隔得开的英文 / 数字之间补个空格，中文直接拼
      text += i && gap > h * 0.6 && /[A-Za-z0-9]$/.test(text) && /^[A-Za-z0-9]/.test(r[i].text) ? ` ${r[i].text}` : r[i].text
    }
    const x0 = Math.min(...r.map((x) => x.x0))
    const y0 = Math.min(...r.map((x) => x.y0))
    return { text, x: x0, y: y0, w: Math.max(...r.map((x) => x.x1)) - x0, h: Math.max(...r.map((x) => x.y1)) - y0 }
  })
  lines.sort((a, b) => a.y - b.y)
  return { w: img.w, h: img.h, lines }
}
