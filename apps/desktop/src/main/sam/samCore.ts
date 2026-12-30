/**
 * SAM 2.1 Hiera-Tiny 视频分割的推理核心：五个 ONNX 图（square-zero-labs/sam2.1-tiny-video-onnx）
 * 拼成 SAM 2 的完整视频跟踪循环 —— 图像编码 → 提示解码 → 记忆编码 → 记忆注意力 → 下一帧。
 *
 * 只依赖 onnxruntime-node 和 Node 内置模块，不碰 Electron：跑在主进程的 worker 线程里（samWorker.ts），
 * 自检脚本也直接 require 打包后的它。
 *
 * ## 为什么比 GrabCut 准
 *
 * GrabCut 只看颜色分布 + 边缘对比，主体和背景颜色一接近（肤色 vs 暖色墙、黑发 vs 暗背景）就分不开；
 * 跟踪时又只是把参考帧那张遮罩按单应「整块搬过去」，人一转身、手一抬，遮罩就对不上了。
 * SAM 是在上千万张标注里学出来的分割模型，认的是「物体」；视频版每一帧都重新分割，
 * 靠记忆（前几帧的遮罩特征 + 物体指针）知道要找的是哪一个 —— 和 AE Roto 笔刷 / 达芬奇魔术遮罩是同一类方法。
 *
 * ## 跟踪循环（和 transformers Sam2VideoModel / 官方 propagate_in_video 一致）
 *
 * - 提示帧：编码 → 解码器吃 feats2_no_mem + 提示点 → 遮罩、物体指针 → 记忆编码（binarize=1）= 条件记忆；
 * - 之后每一帧：编码 → 拼记忆库（条件记忆用时间编码第 6 行；往回第 k 帧用第 k-1 行；最多 6 帧，
 *   不够 7 块用最近一块补齐）+ 16 个物体指针（每个拆成 4 个 64 维 token，时间位置编码按
 *   帧距 / (min(总帧数,16)-1) 归一化，不够也补齐）→ 记忆注意力 → 解码器（一个 label=-1 的占位点）→
 *   记忆编码（binarize=0）→ 进记忆库。
 * - 倒着跟（参考帧往前）对称；和官方一样，倒着跟的头几帧也能看到正向那边紧挨着参考帧的几帧记忆。
 * - 主体被挡住 / 出画：解码器在图里就把遮罩压掉（object_score ≤ 0），物体指针换成「没有物体」，
 *   主体回来时自动接上。
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { InferenceSession, Tensor } from 'onnxruntime-node'
import type { SamPrompt } from '../../shared/samModel'

export type { SamPrompt }

type Ort = typeof import('onnxruntime-node')

export type SamConstants = {
  image_size: number
  feat_size: number
  hidden_dim: number
  mem_dim: number
  num_maskmem: number
  max_object_pointers: number
  memory_temporal_positional_encoding: number[][]
  image_mean: number[]
  image_std: number[]
  no_obj_score: number
}

export const SAM_GRAPH_FILES = [
  'vision_encoder.onnx',
  'mask_decoder.onnx',
  'memory_attention.onnx',
  'memory_encoder.onnx',
  'pointer_tpos.onnx'
] as const

/** 一帧的图像特征（编码器输出，原样留着喂后面几个图） */
export type VisionFeats = {
  feats0: Tensor
  feats1: Tensor
  feats2: Tensor
  feats2NoMem: Tensor
  pos: Tensor
}

export type DecodeResult = {
  /** 256×256 低分辨率 logits（拉伸成方形的输入坐标系） */
  lowRes: Float32Array
  /** 1024×1024 logits（喂记忆编码器） */
  highRes: Tensor
  /** 物体在不在（>0 在） */
  score: number
  iou: number
  /** 物体指针（256） */
  pointer: Float32Array
}

/** 一帧进记忆库的东西 */
export type MemoryEntry = {
  tokens: Float32Array
  pos: Float32Array
  pointer: Float32Array
}

export type SamLoadOptions = {
  /** 优先用 DirectML（显卡）；失败自动回到 CPU */
  gpu: boolean
  deviceId?: number
  log?: (level: 'info' | 'warn', message: string, data?: Record<string, unknown>) => void
}

function sessionOptions(provider: 'dml' | 'cpu', deviceId: number): InferenceSession.SessionOptions {
  // 日志只要错误：「形状相关的节点被放到 CPU 上」这类提示每建一次会话都打，没有信息量
  if (provider === 'dml') {
    // DirectML 不支持内存复用模式和并行执行（ORT 文档的硬性要求，开着会直接建会话失败）
    return {
      executionProviders: [{ name: 'dml', deviceId }, 'cpu'],
      enableMemPattern: false,
      executionMode: 'sequential',
      graphOptimizationLevel: 'all',
      logSeverityLevel: 3
    }
  }
  return { executionProviders: ['cpu'], graphOptimizationLevel: 'all', logSeverityLevel: 3 }
}

/** 推理引擎：五个会话 + 常量。会话建一次反复用（一帧要跑四个图）。 */
export class SamEngine {
  private constructor(
    private readonly ort: Ort,
    private readonly vision: InferenceSession,
    private readonly decoder: InferenceSession,
    private readonly memAttn: InferenceSession,
    private readonly memEnc: InferenceSession,
    private readonly ptrPos: InferenceSession,
    readonly c: SamConstants,
    readonly provider: 'dml' | 'cpu'
  ) { }

  static readConstants(dir: string): SamConstants {
    const raw = JSON.parse(readFileSync(join(dir, 'constants.json'), 'utf8')) as Partial<SamConstants>
    const c = raw as SamConstants
    const tpe = c.memory_temporal_positional_encoding
    if (
      c.image_size !== 1024 ||
      c.feat_size !== 64 ||
      c.mem_dim !== 64 ||
      c.hidden_dim !== 256 ||
      c.num_maskmem !== 7 ||
      c.max_object_pointers !== 16 ||
      !Array.isArray(tpe) ||
      tpe.length !== 7 ||
      tpe.some((row) => !Array.isArray(row) || row.length !== 64) ||
      c.image_mean?.length !== 3 ||
      c.image_std?.length !== 3
    ) {
      throw new Error('SAM 模型的 constants.json 和预期的 1024 输入 / 7 帧记忆 / 16 指针不一致，模型文件可能不对')
    }
    return c
  }

  static async create(ort: Ort, dir: string, opts: SamLoadOptions): Promise<SamEngine> {
    const c = SamEngine.readConstants(dir)
    const tryOpen = async (provider: 'dml' | 'cpu'): Promise<SamEngine> => {
      const so = sessionOptions(provider, opts.deviceId ?? 0)
      const opened: InferenceSession[] = []
      const open = async (name: string, options = so): Promise<InferenceSession> => {
        const s = await ort.InferenceSession.create(join(dir, name), options)
        opened.push(s)
        return s
      }
      try {
        const vision = await open('vision_encoder.onnx')
        const decoder = await open('mask_decoder.onnx')
        const memAttn = await open('memory_attention.onnx')
        const memEnc = await open('memory_encoder.onnx')
        // 指针时间编码是个几十 KB 的小图，放 CPU 上（省一次显存往返）
        const ptrPos = await open('pointer_tpos.onnx', sessionOptions('cpu', 0))
        return new SamEngine(ort, vision, decoder, memAttn, memEnc, ptrPos, c, provider)
      } catch (error) {
        // 建到一半失败：前面建好的会话要放掉（DirectML 的会占着显存）
        for (const s of opened) await s.release().catch(() => undefined)
        throw error
      }
    }
    if (opts.gpu) {
      let engine: SamEngine | null = null
      try {
        engine = await tryOpen('dml')
        // 建会话成功不代表能跑（驱动太旧 / 显存不够在第一次 run 才报），先空跑一帧
        await engine.warmup()
        opts.log?.('info', 'SAM 会话已建在 DirectML（显卡）上', { deviceId: opts.deviceId ?? 0 })
        return engine
      } catch (error) {
        await engine?.release()
        opts.log?.('warn', 'DirectML 不可用，SAM 改用 CPU（会慢很多）', {
          detail: error instanceof Error ? error.message : String(error)
        })
      }
    }
    const engine = await tryOpen('cpu')
    opts.log?.('info', 'SAM 会话已建在 CPU 上')
    return engine
  }

  /** 空跑一遍（DirectML 第一次 run 要编译着色器，几秒；放在建会话时做掉） */
  async warmup(): Promise<void> {
    const n = this.c.image_size
    const pixels = new Float32Array(3 * n * n)
    const v = await this.encode(pixels)
    const d = await this.decode(v, v.feats2NoMem, promptArrays({ points: [{ x: 0.5, y: 0.5, label: 1 }] }))
    await this.encodeMemory(v, d, true)
    const bank = new Float32Array(this.memoryLength() * this.c.mem_dim)
    await this.attend(v, bank, bank)
  }

  /** 记忆库长度：7 帧 × 64² + 16 指针 × 4 */
  memoryLength(): number {
    const { feat_size: f, num_maskmem: m, max_object_pointers: p, hidden_dim: h, mem_dim: d } = this.c
    return m * f * f + p * (h / d)
  }

  async encode(pixelValues: Float32Array): Promise<VisionFeats> {
    const n = this.c.image_size
    const out = await this.vision.run({ pixel_values: new this.ort.Tensor('float32', pixelValues, [1, 3, n, n]) })
    return { feats0: out.feats0, feats1: out.feats1, feats2: out.feats2, feats2NoMem: out.feats2_no_mem, pos: out.vision_pos_embed }
  }

  async decode(v: VisionFeats, feats2Cond: Tensor, prompt: { coords: Float32Array; labels: Int32Array }): Promise<DecodeResult> {
    const count = prompt.labels.length
    const out = await this.decoder.run({
      feats0: v.feats0,
      feats1: v.feats1,
      feats2_cond: feats2Cond,
      input_points: new this.ort.Tensor('float32', prompt.coords, [1, 1, count, 2]),
      input_labels: new this.ort.Tensor('int32', prompt.labels, [1, 1, count])
    })
    return {
      lowRes: out.low_res_mask.data as Float32Array,
      highRes: out.high_res_mask,
      score: Number((out.object_score_logits.data as Float32Array)[0]),
      iou: Number((out.iou.data as Float32Array)[0]),
      pointer: (out.object_pointer.data as Float32Array).slice()
    }
  }

  async encodeMemory(v: VisionFeats, d: DecodeResult, binarize: boolean): Promise<MemoryEntry> {
    const out = await this.memEnc.run({
      feats2: v.feats2,
      high_res_mask: d.highRes,
      object_score_logits: new this.ort.Tensor('float32', new Float32Array([d.score]), [1, 1]),
      binarize: new this.ort.Tensor('float32', new Float32Array([binarize ? 1 : 0]), [])
    })
    return {
      tokens: (out.memory_tokens.data as Float32Array).slice(),
      pos: (out.memory_pos.data as Float32Array).slice(),
      pointer: d.pointer
    }
  }

  /** 记忆注意力：当前帧特征 × 记忆库 → 带记忆的特征（喂解码器的 feats2_cond） */
  async attend(v: VisionFeats, memory: Float32Array, memoryPos: Float32Array): Promise<Tensor> {
    const { feat_size: f, hidden_dim: h, mem_dim: d } = this.c
    const tokens = f * f
    const len = memory.length / d
    const out = await this.memAttn.run({
      current_vision_features: new this.ort.Tensor('float32', nchwToTokens(v.feats2.data as Float32Array, h, tokens), [tokens, 1, h]),
      current_vision_position_embeddings: new this.ort.Tensor('float32', nchwToTokens(v.pos.data as Float32Array, h, tokens), [tokens, 1, h]),
      memory: new this.ort.Tensor('float32', memory, [len, 1, d]),
      memory_pos: new this.ort.Tensor('float32', memoryPos, [len, 1, d])
    })
    return out.conditioned_feats
  }

  /** 物体指针的时间位置编码：P 个归一化帧距 → P×64 */
  async pointerPos(diffs: Float32Array): Promise<Float32Array> {
    const out = await this.ptrPos.run({ normalized_diffs: new this.ort.Tensor('float32', diffs, [diffs.length]) })
    return out.pointer_pos.data as Float32Array
  }

  async release(): Promise<void> {
    for (const s of [this.vision, this.decoder, this.memAttn, this.memEnc, this.ptrPos]) {
      try {
        await s.release()
      } catch {
        // 释放失败不影响什么（进程 / 线程马上就退了）
      }
    }
  }
}

// ── 预处理 ─────────────────────────────────────────────────────────

/** NCHW [C, T] → token 优先 [T, C]（编码器输出是 1×C×64×64，记忆注意力要 4096×1×C） */
export function nchwToTokens(src: Float32Array, channels: number, tokens: number): Float32Array {
  const out = new Float32Array(channels * tokens)
  for (let c = 0; c < channels; c += 1) {
    const base = c * tokens
    for (let t = 0; t < tokens; t += 1) out[t * channels + c] = src[base + t]
  }
  return out
}

/** RGB24（n×n）→ 归一化的 NCHW float32（ImageNet 均值方差） */
export function rgbToPixelValues(rgb: Uint8Array, n: number, mean: number[], std: number[], out?: Float32Array): Float32Array {
  const plane = n * n
  const dst = out && out.length === 3 * plane ? out : new Float32Array(3 * plane)
  const s0 = 1 / (255 * std[0])
  const s1 = 1 / (255 * std[1])
  const s2 = 1 / (255 * std[2])
  const m0 = mean[0] / std[0]
  const m1 = mean[1] / std[1]
  const m2 = mean[2] / std[2]
  for (let i = 0, j = 0; i < plane; i += 1, j += 3) {
    dst[i] = rgb[j] * s0 - m0
    dst[plane + i] = rgb[j + 1] * s1 - m1
    dst[2 * plane + i] = rgb[j + 2] * s2 - m2
  }
  return dst
}

/**
 * 提示 → 解码器的点和标签（输入是拉伸成 1024 方形的画面，坐标按像素）。
 * 框在最前（左上 label 2、右下 label 3，和官方一致），后面是点；什么都没有给一个 label=-1 的占位点。
 */
export function promptArrays(prompt: SamPrompt | null, size = 1024): { coords: Float32Array; labels: Int32Array } {
  const coords: number[] = []
  const labels: number[] = []
  const clamp = (v: number): number => Math.min(1, Math.max(0, v)) * size
  if (prompt?.box) {
    const [x0, y0, x1, y1] = prompt.box
    coords.push(clamp(Math.min(x0, x1)), clamp(Math.min(y0, y1)), clamp(Math.max(x0, x1)), clamp(Math.max(y0, y1)))
    labels.push(2, 3)
  }
  for (const p of prompt?.points ?? []) {
    coords.push(clamp(p.x), clamp(p.y))
    labels.push(p.label === 1 ? 1 : 0)
  }
  if (!labels.length) {
    coords.push(0, 0)
    labels.push(-1)
  }
  return { coords: new Float32Array(coords), labels: new Int32Array(labels) }
}

// ── 记忆库 ─────────────────────────────────────────────────────────

/**
 * 一个方向（正着 / 倒着）的传播状态。帧号是分析序列里的下标（0..total-1），ref 是提示帧。
 * 记忆按帧号存：正向跟完留下的头几帧，倒着跟的时候还要用（和官方一样）。
 */
export class SamMemory {
  private readonly frames = new Map<number, MemoryEntry>()
  // 一次跟踪内串行复用，避免每分析一帧就分配两块大型记忆矩阵。
  private buffers?: { memory: Float32Array; pos: Float32Array }

  constructor(
    readonly engine: SamEngine,
    readonly cond: MemoryEntry,
    readonly ref: number,
    readonly total: number
  ) { }

  put(index: number, entry: MemoryEntry): void {
    this.frames.set(index, entry)
  }

  /** 只留离 keep 帧号最近的 16 帧以内的（指针最多往回看 15 帧，空间记忆 6 帧） */
  prune(around: number, keepRefSide = false): void {
    const span = this.engine.c.max_object_pointers
    for (const k of [...this.frames.keys()]) {
      const near = Math.abs(k - around) <= span
      const refSide = keepRefSide && Math.abs(k - this.ref) <= span
      if (!near && !refSide) this.frames.delete(k)
    }
  }

  /** 给第 index 帧（方向 dir = +1 正着 / -1 倒着）拼记忆库 */
  async bank(index: number, dir: 1 | -1): Promise<{ memory: Float32Array; pos: Float32Array }> {
    const c = this.engine.c
    const tokens = c.feat_size * c.feat_size
    const d = c.mem_dim
    const blockLen = tokens * d
    const tpe = c.memory_temporal_positional_encoding
    // 空间记忆：条件帧（时间编码第 6 行）+ 往回最多 6 帧（第 k 帧用第 k-1 行）
    const blocks: Array<{ e: MemoryEntry; row: number }> = [{ e: this.cond, row: c.num_maskmem - 1 }]
    let mostRecent: { e: MemoryEntry; row: number } | null = null
    for (let k = 1; k < c.num_maskmem; k += 1) {
      const e = this.frames.get(index - k * dir)
      if (!e) continue
      const block = { e, row: k - 1 }
      if (!mostRecent) mostRecent = block
      blocks.push(block)
    }
    const pad = mostRecent ?? blocks[0]
    while (blocks.length < c.num_maskmem) blocks.push(pad)
    // 物体指针：条件帧（帧距 = 离参考帧多远）+ 往回最多 15 帧
    const maxPtr = Math.min(this.total, c.max_object_pointers)
    const ptrs: Array<{ p: Float32Array; diff: number }> = [{ p: this.cond.pointer, diff: Math.abs(index - this.ref) }]
    for (let t = 1; t < maxPtr; t += 1) {
      const f = index - t * dir
      if (f < 0 || f >= this.total) break
      const e = this.frames.get(f)
      if (e) ptrs.push({ p: e.pointer, diff: t })
    }
    const ptrPad = ptrs.length > 1 ? ptrs[1] : ptrs[0]
    while (ptrs.length < c.max_object_pointers) ptrs.push(ptrPad)
    const norm = Math.max(1, maxPtr - 1)
    const diffs = new Float32Array(ptrs.map((item) => item.diff / norm))
    const ptrPos = await this.engine.pointerPos(diffs)

    const split = c.hidden_dim / d
    const len = this.engine.memoryLength()
    const { memory, pos } = this.buffers ??= { memory: new Float32Array(len * d), pos: new Float32Array(len * d) }
    blocks.forEach((block, i) => {
      const off = i * blockLen
      memory.set(block.e.tokens, off)
      const row = tpe[block.row]
      const src = block.e.pos
      for (let t = 0; t < tokens; t += 1) {
        const o = off + t * d
        for (let k = 0; k < d; k += 1) pos[o + k] = src[t * d + k] + row[k]
      }
    })
    const ptrBase = c.num_maskmem * blockLen
    ptrs.forEach((item, j) => {
      for (let q = 0; q < split; q += 1) {
        const o = ptrBase + (j * split + q) * d
        memory.set(item.p.subarray(q * d, (q + 1) * d), o)
        pos.set(ptrPos.subarray(j * d, (j + 1) * d), o)
      }
    })
    return { memory, pos }
  }

  /** 跟一帧：记忆注意力 → 解码 → 记忆编码 → 进库 */
  async track(index: number, dir: 1 | -1, v: VisionFeats): Promise<DecodeResult> {
    const { memory, pos } = await this.bank(index, dir)
    const cond = await this.engine.attend(v, memory, pos)
    const d = await this.engine.decode(v, cond, promptArrays(null, this.engine.c.image_size))
    const entry = await this.engine.encodeMemory(v, d, false)
    this.put(index, entry)
    return d
  }
}

// ── 遮罩后处理 ─────────────────────────────────────────────────────

/**
 * 遮罩的像素尺寸：按素材显示比例，长边 long（默认 1024，不超过素材本身）。
 * SAM 的输入是拉伸成方形的，输出的低分辨率遮罩按这个尺寸拉回原比例。
 */
export function maskSizeFor(aspect: number, long = 1024): { w: number; h: number } {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9
  if (a >= 1) return { w: long, h: Math.max(8, Math.round(long / a)) }
  return { w: Math.max(8, Math.round(long * a)), h: long }
}

/** 一个方向上双线性重采样的下标和权重（align_corners=False，和 PyTorch F.interpolate 一致） */
function axisTaps(src: number, dst: number): { i0: Int32Array; i1: Int32Array; w1: Float32Array } {
  const i0 = new Int32Array(dst)
  const i1 = new Int32Array(dst)
  const w1 = new Float32Array(dst)
  const scale = src / dst
  for (let x = 0; x < dst; x += 1) {
    let f = (x + 0.5) * scale - 0.5
    if (f < 0) f = 0
    const a = Math.min(src - 1, Math.floor(f))
    i0[x] = a
    i1[x] = Math.min(src - 1, a + 1)
    w1[x] = f - a
  }
  return { i0, i1, w1 }
}

const tapsCache = new Map<string, ReturnType<typeof axisTaps>>()
function cachedTaps(src: number, dst: number): ReturnType<typeof axisTaps> {
  const key = `${src}>${dst}`
  let hit = tapsCache.get(key)
  if (!hit) {
    hit = axisTaps(src, dst)
    if (tapsCache.size > 32) tapsCache.clear()
    tapsCache.set(key, hit)
  }
  return hit
}

/** 双线性重采样（align_corners=False，和 PyTorch F.interpolate 一致）。逐帧都要跑，下标权重预先算好 */
export function resizeBilinear(src: Float32Array, sw: number, sh: number, dw: number, dh: number, out?: Float32Array): Float32Array {
  const dst = out && out.length === dw * dh ? out : new Float32Array(dw * dh)
  const tx = cachedTaps(sw, dw)
  const ty = cachedTaps(sh, dh)
  for (let y = 0; y < dh; y += 1) {
    const r0 = ty.i0[y] * sw
    const r1 = ty.i1[y] * sw
    const wy = ty.w1[y]
    const row = y * dw
    for (let x = 0; x < dw; x += 1) {
      const a = tx.i0[x]
      const b = tx.i1[x]
      const wx = tx.w1[x]
      const top = src[r0 + a] + (src[r0 + b] - src[r0 + a]) * wx
      const bottom = src[r1 + a] + (src[r1 + b] - src[r1 + a]) * wx
      dst[row + x] = top + (bottom - top) * wy
    }
  }
  return dst
}

/** 2×2 平均降采样（奇数边多出来的一行 / 一列并进最后一格） */
function halve(src: Float32Array, w: number, h: number): { data: Float32Array; w: number; h: number } {
  const hw = Math.max(1, w >> 1)
  const hh = Math.max(1, h >> 1)
  const out = new Float32Array(hw * hh)
  for (let y = 0; y < hh; y += 1) {
    const y0 = Math.min(h - 1, y * 2)
    const y1 = Math.min(h - 1, y * 2 + 1)
    for (let x = 0; x < hw; x += 1) {
      const x0 = Math.min(w - 1, x * 2)
      const x1 = Math.min(w - 1, x * 2 + 1)
      out[y * hw + x] = (src[y0 * w + x0] + src[y0 * w + x1] + src[y1 * w + x0] + src[y1 * w + x1]) * 0.25
    }
  }
  return { data: out, w: hw, h: hh }
}

/** 方形 RGB 帧（n×n，拉伸过的）→ 遮罩尺寸的灰度（0~1），给导向滤波当引导图 */
export function guideFromRgb(rgb: Uint8Array, n: number, w: number, h: number): Float32Array {
  const gray = new Float32Array(n * n)
  for (let i = 0, j = 0; i < gray.length; i += 1, j += 3) gray[i] = (rgb[j] * 0.299 + rgb[j + 1] * 0.587 + rgb[j + 2] * 0.114) / 255
  // 只缩不放（1024 方形 → 长边 1024 的原比例），缩得最多的那个方向也不到一半，双线性够用
  return resizeBilinear(gray, n, n, w, h)
}

/** 盒式均值滤波（半径 r，边界处按实际覆盖的像素数平均），O(N) */
export function boxMean(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h)
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y += 1) {
    const row = y * w
    let acc = 0
    for (let x = 0; x <= Math.min(w - 1, r); x += 1) acc += src[row + x]
    for (let x = 0; x < w; x += 1) {
      const lo = x - r - 1
      const hi = x + r
      if (x > 0) {
        if (hi < w) acc += src[row + hi]
        if (lo >= 0) acc -= src[row + lo]
      }
      const n = Math.min(w - 1, hi) - Math.max(0, x - r) + 1
      tmp[row + x] = acc / n
    }
  }
  for (let x = 0; x < w; x += 1) {
    let acc = 0
    for (let y = 0; y <= Math.min(h - 1, r); y += 1) acc += tmp[y * w + x]
    for (let y = 0; y < h; y += 1) {
      const lo = y - r - 1
      const hi = y + r
      if (y > 0) {
        if (hi < h) acc += tmp[hi * w + x]
        if (lo >= 0) acc -= tmp[lo * w + x]
      }
      const n = Math.min(h - 1, hi) - Math.max(0, y - r) + 1
      out[y * w + x] = acc / n
    }
  }
  return out
}

/**
 * 导向滤波（He et al.，灰度引导）：遮罩边缘贴到画面里真实的边上（头发丝、衣服轮廓），
 * 离边缘超过 r 的地方遮罩是常数，滤完不变 —— 只动边缘那一圈。
 */
export function guidedFilter(I: Float32Array, p: Float32Array, w: number, h: number, r: number, eps: number): Float32Array {
  const n = w * h
  const Ip = new Float32Array(n)
  const II = new Float32Array(n)
  for (let i = 0; i < n; i += 1) {
    Ip[i] = I[i] * p[i]
    II[i] = I[i] * I[i]
  }
  const mI = boxMean(I, w, h, r)
  const mp = boxMean(p, w, h, r)
  const mIp = boxMean(Ip, w, h, r)
  const mII = boxMean(II, w, h, r)
  const a = new Float32Array(n)
  const b = new Float32Array(n)
  for (let i = 0; i < n; i += 1) {
    const cov = mIp[i] - mI[i] * mp[i]
    const v = mII[i] - mI[i] * mI[i]
    a[i] = cov / (v + eps)
    b[i] = mp[i] - a[i] * mI[i]
  }
  const ma = boxMean(a, w, h, r)
  const mb = boxMean(b, w, h, r)
  const q = new Float32Array(n)
  for (let i = 0; i < n; i += 1) q[i] = ma[i] * I[i] + mb[i]
  return q
}

/**
 * 快速导向滤波（He 2015）：线性系数 a、b 在半分辨率上算，再双线性放大回来乘全分辨率的引导图。
 * 盒式滤波的像素少四倍，边缘贴合效果几乎一样（系数本来就是平滑的）。逐帧跑的是这个。
 */
export function fastGuidedFilter(I: Float32Array, p: Float32Array, w: number, h: number, r: number, eps: number): Float32Array {
  const lowI = halve(I, w, h)
  const lowP = halve(p, w, h)
  const lw = lowI.w
  const lh = lowI.h
  const n = lw * lh
  const rl = Math.max(1, Math.round(r / 2))
  const Ip = new Float32Array(n)
  const II = new Float32Array(n)
  for (let i = 0; i < n; i += 1) {
    Ip[i] = lowI.data[i] * lowP.data[i]
    II[i] = lowI.data[i] * lowI.data[i]
  }
  const mI = boxMean(lowI.data, lw, lh, rl)
  const mp = boxMean(lowP.data, lw, lh, rl)
  const mIp = boxMean(Ip, lw, lh, rl)
  const mII = boxMean(II, lw, lh, rl)
  const a = Ip
  const b = II
  for (let i = 0; i < n; i += 1) {
    const cov = mIp[i] - mI[i] * mp[i]
    const v = mII[i] - mI[i] * mI[i]
    const ai = cov / (v + eps)
    a[i] = ai
    b[i] = mp[i] - ai * mI[i]
  }
  const A = resizeBilinear(boxMean(a, lw, lh, rl), lw, lh, w, h)
  const B = resizeBilinear(boxMean(b, lw, lh, rl), lw, lh, w, h)
  for (let i = 0; i < w * h; i += 1) A[i] = A[i] * I[i] + B[i]
  return A
}

export type MaskOut = {
  w: number
  h: number
  alpha: Uint8Array
  /** 主体外框（源画面归一化）；空遮罩为 null */
  box: [number, number, number, number] | null
  /** 前景占比 */
  coverage: number
}

/**
 * 低分辨率 logits（256×256，拉伸坐标）→ 遮罩尺寸的软边 alpha。
 * guide 给了就做导向滤波细化（半径按遮罩长边约 1/170，1024 长边是 6 像素）。
 */
export function maskFromLogits(lowRes: Float32Array, lowSize: number, w: number, h: number, guide: Float32Array | null, refine = true): MaskOut {
  // 原地把 logits 换成概率（省一块 w×h 的缓冲）
  const p = resizeBilinear(lowRes, lowSize, lowSize, w, h)
  let any = false
  for (let i = 0; i < p.length; i += 1) {
    const l = p[i]
    if (l > 0) any = true
    p[i] = l > 12 ? 1 : l < -12 ? 0 : 1 / (1 + Math.exp(-l))
  }
  let q = p
  if (any && refine && guide && guide.length === w * h) {
    const r = Math.max(2, Math.round(Math.max(w, h) / 170))
    q = fastGuidedFilter(guide, p, w, h, r, 1e-3)
  }
  const alpha = new Uint8Array(w * h)
  let x0 = w
  let y0 = h
  let x1 = -1
  let y1 = -1
  let count = 0
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x
      // 细化后的值稍微拉陡一点（导向滤波会把边缘摊宽），再量化
      const v = Math.min(1, Math.max(0, (q[i] - 0.5) * 1.25 + 0.5))
      const a = v < 0.012 ? 0 : v > 0.988 ? 255 : Math.round(v * 255)
      alpha[i] = a
      if (a >= 128) {
        count += 1
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  return {
    w,
    h,
    alpha,
    box: x1 >= 0 ? [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h] : null,
    coverage: count / (w * h)
  }
}
