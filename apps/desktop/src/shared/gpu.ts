export type ChromiumGpu = {
  canvas: string
  compositing: string
  videoDecode: string
  rasterization: string
  webgl: string
}

export type GpuStatus = {
  ffmpeg: string | null
  ffprobe: string | null
  hasNvidia: boolean
  nvidiaName: string | null
  hasNvenc: boolean
  encoder: 'nvenc' | 'software'
  message: string
  chromium: ChromiumGpu
}
