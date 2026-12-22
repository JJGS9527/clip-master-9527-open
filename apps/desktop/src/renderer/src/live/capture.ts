import type { Box } from './director'

export type Picture = { media: CanvasImageSource; rect: Box }
export function picture(media: CanvasImageSource, w: number, h: number): Picture {
  return { media, rect: { x: 0, y: 0, w, h } }
}
export function crop(p: Picture, r: Box, w = 1, h = 1): Picture {
  const a = p.rect
  return {
    media: p.media,
    rect: { x: a.x + (r.x * a.w) / w, y: a.y + (r.y * a.h) / h, w: (r.w * a.w) / w, h: (r.h * a.h) / h }
  }
}

export class WindowStream {
  readonly video = document.createElement('video')
  private stream?: MediaStream
  private closed = false
  w = 0
  h = 0
  async open(id: string, editor = false) {
    if (!id || (!editor && !id.startsWith('window:'))) throw Error('请选择应用窗口')
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        mandatory: {
          chromeMediaSource: editor ? 'tab' : 'desktop',
          chromeMediaSourceId: id,
          maxWidth: 3840,
          maxHeight: 2160,
          minFrameRate: 2,
          maxFrameRate: editor ? 25 : 12
        }
      }
    } as unknown as MediaStreamConstraints)
    if (this.closed) {
      stream.getTracks().forEach((t) => t.stop())
      throw Error('已取消')
    }
    this.stream = stream
    const v = this.video
    v.muted = true
    v.srcObject = stream
    let timeout = 0
    try {
      await Promise.race([
        v.play(),
        new Promise((_, reject) => {
          timeout = window.setTimeout(() => reject(Error('无画面，请恢复窗口后重试')), 4200)
        })
      ])
      if (!v.videoWidth || !v.videoHeight) throw Error('此窗口暂不可采集')
      this.w = v.videoWidth
      this.h = v.videoHeight
    } catch (err) {
      this.close()
      throw err
    } finally {
      clearTimeout(timeout)
    }
  }
  get ended() {
    return this.closed || this.stream?.getVideoTracks()[0]?.readyState !== 'live'
  }
  current(): Picture | undefined {
    const t = this.stream?.getVideoTracks()[0],
      v = this.video
    if (!t || t.muted || t.readyState !== 'live' || v.readyState < 2) return
    return picture(v, v.videoWidth, v.videoHeight)
  }
  frame() {
    const v = this.video
    const c = document.createElement('canvas')
    c.width = v.videoWidth
    c.height = v.videoHeight
    c.getContext('2d')!.drawImage(v, 0, 0)
    return { dataUrl: c.toDataURL('image/jpeg', 0.94), w: c.width, h: c.height }
  }
  close() {
    this.closed = true
    this.stream?.getTracks().forEach((t) => t.stop())
    this.video.srcObject = null
    this.stream = undefined
  }
}

// 不支持标签页视频的系统改用同一个 WebContents 截帧，永不回退到整个桌面。
export class EditorCapture {
  private tab = new WindowStream()
  private still?: ImageBitmap
  private closed = false
  private timer = 0
  // 标签页长时间静止时 Chromium 可能上报 mute。用最后的编辑器帧衔接首张兼容截帧。
  private held = document.createElement('canvas')
  private copiedAt = -Infinity
  private switching = false
  get fallback() {
    return !!this.still
  }
  async start() {
    try {
      await this.tab.open(await window.desktop.aiLiveEditorSource(), true)
    } catch {
      this.startFallback()
    }
  }
  private startFallback() {
    if (this.closed || this.switching) return
    this.switching = true
    this.tab.close()
    void this.snap()
  }
  private async snap() {
    try {
      const bytes = await window.desktop.aiLiveSnapshot()
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' }))
      if (this.closed) {
        image.close()
        return
      }
      this.still?.close()
      this.still = image
      this.copiedAt = performance.now()
    } catch {
      if (performance.now() - this.copiedAt > 4000) {
        this.still?.close()
        this.still = undefined
      }
    }
    if (!this.closed) this.timer = window.setTimeout(() => void this.snap(), 75)
  }
  current() {
    if (this.still) return picture(this.still, this.still.width, this.still.height)
    const img = this.tab.current()
    const now = performance.now()
    if (img) {
      if (now - this.copiedAt >= 120) {
        const { w, h } = img.rect
        if (this.held.width !== w || this.held.height !== h) {
          this.held.width = w
          this.held.height = h
        }
        this.held.getContext('2d', { alpha: false })!.drawImage(img.media, 0, 0)
        this.copiedAt = now
      }
      return img
    }
    if (this.tab.w) this.startFallback()
    if (now - this.copiedAt < 4000) return picture(this.held, this.held.width, this.held.height)
    return undefined
  }
  close() {
    this.closed = true
    clearTimeout(this.timer)
    this.still?.close()
    this.tab.close()
  }
}

// 只比较选区内缩小后的像素，不读会话文本，不用 OCR，不持久化图像。
export class Activity {
  private ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  private last?: Uint8ClampedArray
  private at = -1000
  update(p: Picture | undefined, now: number) {
    if (!p) {
      this.last = undefined
      return false
    }
    if (now - this.at < 250) return false
    this.at = now
    const { x, y, w, h } = p.rect
    this.ctx.drawImage(p.media, x, y, w, h, 0, 0, 48, 48)
    const data = this.ctx.getImageData(0, 0, 48, 48).data,
      old = this.last
    this.last = data
    if (!old) return false
    let changed = 0
    for (let i = 0; i < data.length; i += 4) {
      if (Math.abs(old[i + 1] - data[i + 1]) > 17) changed++
    }
    return changed > 12
  }
}
