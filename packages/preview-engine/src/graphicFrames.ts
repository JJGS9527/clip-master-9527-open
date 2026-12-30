import type { Graphic } from '@kb/project-schema'
import type { MotionAssetDef } from './motion'
import type { MotionValues } from './motionParams'
import { graphicRelay, workerSource } from './graphicWorker'

export function graphicMotion(id: string, name: string, durationFrames: number, spec: Graphic): MotionAssetDef {
  return {
    id, name, category: 'custom', durationFrames, animated: true, transparent: true, ownsText: true,
    ownParams: spec.controls.map(c => ({ ...c, group: c.type === 'text' ? 'text' : 'look',
      ...(c.type === 'range' ? { hardMin: c.min, hardMax: c.max } : {}) })),
    // The bitmap arrives asynchronously during drawFrame, before any compositing begins.
    draw() {}
  }
}

export type GraphicRequest = {
  width: number; height: number; fps: number; frame: number; duration: number
  time: number; progress: number; params: MotionValues; input?: ImageData
}

export function graphicRequest(spec: Graphic, values: MotionValues, width: number, height: number,
  fps: number, local: number, length: number): GraphicRequest {
  const frame = local * Number(values.speed ?? 1)
  const params: MotionValues = {}
  for (const c of spec.controls) {
    const v = values[c.key] ?? c.default
    if (typeof v !== typeof c.default || (c.type === 'color' && !/^#[0-9a-f]{6}$/i.test(String(v)))) throw Error('绘图参数类型错误 ' + c.key)
    params[c.key] = c.type === 'range' ? Math.max(c.min, Math.min(c.max, Number(v))) : v
  }
  return { width, height, fps, frame, time: frame / fps, duration: length / fps, progress: frame / length, params }
}

type Pending = {
  data: GraphicRequest
  resolve: (value: ImageBitmap | undefined) => void
  reject: (error: Error) => void
}

/** A dedicated worker per visible element. At most one in-flight and one latest scrub request. */
class GraphicThread {
  private iframe = document.createElement('iframe')
  private channel = new MessageChannel()
  private active?: Pending
  private next?: Pending
  private timer = 0
  private first = true
  private dead = false
  private failure?: Error

  constructor(readonly spec: Graphic) {
    const port = this.channel.port1
    port.onmessage = ({data}) => {
      if (!(data instanceof ImageBitmap)) return this.close(new Error(String(data?.error ?? '图形程序返回错误').replaceAll('\0', '').trim()))
      const job = this.active
      if (!job) { data.close(); return }
      if (data.width !== job.data.width || data.height !== job.data.height) {
        data.close()
        this.close(new Error('程序改变了输出画布尺寸'))
        return
      }
      window.clearTimeout(this.timer)
      this.first = false
      this.active = undefined
      job.resolve(data)
      if (this.next) { this.send(this.next); this.next = undefined }
    }
    this.iframe.hidden = true
    this.iframe.sandbox.add('allow-scripts')
    this.iframe.srcdoc = graphicRelay
    this.iframe.onload = () => {
      if (this.dead) return
      this.iframe.contentWindow?.postMessage(workerSource(spec), '*', [this.channel.port2])
    }
    document.body.appendChild(this.iframe)
  }

  private send(job: Pending): void {
    this.active = job
    this.timer = window.setTimeout(() => this.close(new Error('绘图线程超时，已终止')), this.first ? 6000 : 1800)
    try {
      this.channel.port1.postMessage(job.data, job.data.input ? [job.data.input.data.buffer] : [])
    } catch (error) {
      this.close(error instanceof Error ? error : new Error(String(error)))
    }
  }

  render(data: GraphicRequest): Promise<ImageBitmap | undefined> {
    return new Promise((resolve, reject) => {
      if (this.failure) { reject(this.failure); return }
      if (this.dead) { resolve(undefined); return }
      const job = { data, resolve, reject }
      if (!this.active) this.send(job)
      else { this.next?.resolve(undefined); this.next = job }
    })
  }

  close(error?: Error): void {
    if (this.dead) return
    this.dead = true
    this.failure = error
    window.clearTimeout(this.timer)
    for (const job of [this.active, this.next]) {
      if (error) job?.reject(error)
      else job?.resolve(undefined)
    }
    this.active = this.next = undefined
    this.channel.port1.postMessage(null)
    this.channel.port1.close()
    this.iframe.onload = null
    this.iframe.remove()
  }
}

export async function testGraphic(spec: Graphic, request: GraphicRequest): Promise<void> {
  const worker = new GraphicThread(spec)
  try {
    if (spec.inputAssetId) {
      request.input = new ImageData(request.width, request.height)
    }
    const frame = await worker.render(request)
    if (!frame) throw Error('图形测试被中断')
    frame.close()
  } finally { worker.close() }
}

export class GraphicFrames {
  private threads = new Map<string, GraphicThread>()
  private scratch?: OffscreenCanvas

  // Never transfer decoder-backed D3D textures across an opaque frame. Read once
  // into a reusable CPU surface and transfer ownership of the pixel buffer.
  readInput(source: CanvasImageSource, flipY: boolean): ImageData {
    const size = source as {displayWidth?:number;displayHeight?:number;videoWidth?:number;videoHeight?:number;
      naturalWidth?:number;naturalHeight?:number;width?:number;height?:number}
    const w = size.displayWidth ?? size.videoWidth ?? size.naturalWidth ?? size.width
    const h = size.displayHeight ?? size.videoHeight ?? size.naturalHeight ?? size.height
    if (!w || !h) throw Error('尚未解码出输入画面')
    const canvas = this.scratch ??= new OffscreenCanvas(w,h)
    if (canvas.width !== w || canvas.height !== h) {canvas.width=w; canvas.height=h}
    const ctx = canvas.getContext('2d',{willReadFrequently:true})!
    ctx.setTransform(1,0,0,flipY ? -1 : 1,0,flipY ? h : 0)
    ctx.globalCompositeOperation = 'copy'
    ctx.drawImage(source,0,0,w,h)
    return ctx.getImageData(0,0,w,h)
  }
  private images = new Map<string, ImageBitmap>()
  image(clipId: string): ImageBitmap | undefined { return this.images.get(clipId) }
  retain(ids: Set<string>): void {
    if (!ids.size && this.scratch) {
      this.scratch.width = this.scratch.height = 0
      this.scratch = undefined
    }
    for (const [id, worker] of this.threads) if (!ids.has(id)) {
      worker.close()
      this.threads.delete(id)
      this.images.get(id)?.close()
      this.images.delete(id)
    }
  }
  dispose(): void { this.retain(new Set()) }
  clearImage(id: string): void {
    this.images.get(id)?.close()
    this.images.delete(id)
  }
  async prepare(id: string, spec: Graphic, request: GraphicRequest, current: () => boolean): Promise<void> {
    let thread = this.threads.get(id)
    if (!thread || thread.spec !== spec) {
      thread?.close()
      this.clearImage(id)
      thread = new GraphicThread(spec)
      this.threads.set(id, thread)
    }
    const image = await thread.render(request)
    if (!image) return
    if (!current() || this.threads.get(id) !== thread) { image.close(); return }
    this.images.get(id)?.close()
    this.images.set(id, image)
  }
}
