/**
 * 给 SAM 喂帧：一次 ffmpeg 调用按顺序吐出一串拉伸成方形的 RGB24 帧（stdout 管道），
 * 每帧的**真实素材时间**从 showinfo 打在 stderr 上的 pts_time 读回来（-copyts 保留原始时间戳）。
 *
 * 不按「起点 + 帧号 / 帧率」去算时间：可变帧率的手机素材、隔帧分析时，算出来的时间和预览取到的帧
 * 对不上，遮罩就会慢半拍。时间是测出来的，引擎按它找最近的一帧。
 *
 * 只用 Node 内置模块（跑在 worker 线程里，碰不到 Electron）。
 */
import { spawn } from 'node:child_process'

export type FrameRequest = {
  ffmpeg: string
  file: string
  /**
   * 第一帧的素材时间。会往前退半帧去 seek —— 实测 ffmpeg 的精确 seek 给的是「覆盖 seek 时刻的那一帧」
   * （seek 0.983 出来的是 0.967 那帧），所以开头可能多出一帧更早的，由调用方按时间丢掉。
   * 隔帧分析也在调用方按时间挑（不用 select 滤镜：它按「seek 之后第几帧」数，开头多出来的那帧会把节奏带偏）。
   */
  fromSec: number
  /** 最多解几帧 */
  maxFrames: number
  /** 方形边长（SAM 输入 1024） */
  size: number
  /** 纯算法抠像需保留源透明度，RGB 调用方保持原布局。 */
  rgba?: boolean
  vp9Alpha?: boolean
  /**
   * 不拉成方形、按这个宽高出帧（五官识别要不变形的画面）。两个都给才生效；
   * 宽高按摆正之后的显示方向算（ffmpeg 转码默认自动旋转，滤镜看到的就是摆正的画面）。
   */
  width?: number
  height?: number
  /**
   * 先裁出这一块再出帧（视频扒谱只读判定线上方的下落区，原分辨率）。坐标按摆正后的画面算。
   * 给了 crop 而没给 width / height 时按裁出来的尺寸原样出帧，不缩放。
   */
  crop?: { x: number; y: number; w: number; h: number }
  /** 输出透明视频时按工程帧率采样。常规跟踪仍按源文件 PTS 读取。 */
  outputFps?: number
  still?: boolean
  /** 素材帧率（只用来退半帧） */
  fps: number
}

export type RawFrame = { time: number; rgb: Uint8Array }

export type FrameStream = {
  /** 下一帧；读完 / 关掉了返回 null；ffmpeg 出错抛异常 */
  next(): Promise<RawFrame | null>
  close(): void
}

export function openFrames(req: FrameRequest): FrameStream {
  const sized = Boolean(req.width && req.height)
  const crop = req.crop
    ? { x: Math.max(0, Math.round(req.crop.x)), y: Math.max(0, Math.round(req.crop.y)), w: Math.max(1, Math.round(req.crop.w)), h: Math.max(1, Math.round(req.crop.h)) }
    : null
  const outW = sized ? Math.round(req.width as number) : crop ? crop.w : req.size
  const outH = sized ? Math.round(req.height as number) : crop ? crop.h : req.size
  const format = req.rgba ? 'rgba' : 'rgb24'
  const frameBytes = outW * outH * (req.rgba ? 4 : 3)
  const grid = req.outputFps
  const seek = Math.max(0, req.fromSec - (grid ? 0 : 0.5 / Math.max(1, req.fps)))
  const filters = [
    ...(grid ? ['fps=' + grid + ':start_time=0:round=near:eof_action=pass'] : []),
    // YUV 4:2:0 默认把奇数宽高向下取整，输出会比 frameBytes 少一行，逐帧读取就会错位。
    ...(crop ? [`crop=${crop.w}:${crop.h}:${crop.x}:${crop.y}:exact=1`] : []),
    // 裁出来的尺寸就是要的尺寸时不过 scale（省一次整帧拷贝）
    ...(crop && outW === crop.w && outH === crop.h ? [] : [`scale=${outW}:${outH}:flags=bicubic`]),
    'format=' + format,
    ...(grid ? [] : ['showinfo'])
  ]
  const args = [
    '-hide_banner',
    '-nostdin',
    '-nostats',
    '-loglevel',
    'info',
    // 从头解就不 seek：图片输入带 -ss 0 一帧都出不来（实测 ffmpeg 8.1：「Output file is empty」），视频从 0 开始本来也不用 seek
    ...(req.still && grid ? ['-loop', '1', '-framerate', String(grid)] : seek > 0 ? ['-ss', seek.toFixed(4)] : []),
    ...(grid ? [] : ['-copyts']),
    ...(req.vp9Alpha ? ['-c:v', 'libvpx-vp9'] : []),
    '-i',
    req.file,
    '-map',
    '0:v:0',
    '-an',
    '-sn',
    '-dn',
    '-vf',
    filters.join(','),
    // 不让 ffmpeg 为了凑恒定帧率去复制 / 丢帧（可变帧率素材会被它补帧，和 showinfo 的条数对不上）
    '-fps_mode',
    'passthrough',
    '-frames:v',
    String(Math.max(1, Math.floor(req.maxFrames))),
    '-f',
    'rawvideo',
    '-pix_fmt',
    format,
    'pipe:1'
  ]
  const proc = spawn(req.ffmpeg, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  const frames: Uint8Array[] = []
  const times: number[] = []
  const tail: string[] = []
  let current = new Uint8Array(frameBytes)
  let filled = 0
  let ended = false
  let exitCode: number | null = null
  let spawnError: Error | null = null
  let paused = false
  let closed = false
  let wake: (() => void) | null = null
  let lastTime = Number.NaN
  const notify = (): void => {
    const w = wake
    wake = null
    w?.()
  }

  proc.stdout.on('data', (chunk: Buffer) => {
    let offset = 0
    while (offset < chunk.length) {
      const take = Math.min(frameBytes - filled, chunk.length - offset)
      current.set(chunk.subarray(offset, offset + take), filled)
      filled += take
      offset += take
      if (filled === frameBytes) {
        frames.push(current)
        current = new Uint8Array(frameBytes)
        filled = 0
      }
    }
    // 推理比解码慢：攒到 3 帧就先停读，管道满了 ffmpeg 自己会等（不然几百帧 1024² 全堆在内存里）
    if (frames.length >= 3 && !paused) {
      paused = true
      proc.stdout.pause()
    }
    notify()
  })
  let stderrBuf = ''
  proc.stderr.on('data', (chunk: Buffer) => {
    stderrBuf += chunk.toString('utf8')
    let nl = stderrBuf.indexOf('\n')
    while (nl >= 0) {
      const line = stderrBuf.slice(0, nl).trim()
      stderrBuf = stderrBuf.slice(nl + 1)
      nl = stderrBuf.indexOf('\n')
      if (!line) continue
      if (line.includes('Parsed_showinfo')) {
        const m = /pts_time:\s*(-?[\d.]+(?:e-?\d+)?)/.exec(line)
        if (m) {
          times.push(Number(m[1]))
          notify()
        }
        continue
      }
      tail.push(line)
      if (tail.length > 20) tail.shift()
    }
  })
  proc.on('error', (error) => {
    spawnError = error
    ended = true
    notify()
  })
  proc.on('close', (code) => {
    exitCode = code
    ended = true
    notify()
  })

  const take = (): RawFrame | null => {
    if (!frames.length) return null
    // 时间还没从 stderr 读到：等一下（两条管道到达顺序不保证）；进程都退了还没有就按帧率估
    if (!grid && !times.length && !ended) return null
    const rgb = frames.shift() as Uint8Array
    let time = times.length ? (times.shift() as number) : Number.NaN
    if (!Number.isFinite(time)) time = Number.isFinite(lastTime) ? lastTime + 1 / Math.max(1, grid ?? req.fps) : req.fromSec
    lastTime = time
    if (paused && frames.length < 2) {
      paused = false
      proc.stdout.resume()
    }
    return { time, rgb }
  }

  return {
    async next(): Promise<RawFrame | null> {
      for (; ;) {
        if (closed) return null
        const got = take()
        if (got) return got
        if (ended && !frames.length) {
          if (spawnError) throw new Error(`ffmpeg 启动失败：${spawnError.message}`)
          // 一帧都没出来就退了才算失败（读够帧数后被我们关掉 / 读到文件尾都是正常结束）
          if (exitCode !== 0 && exitCode !== null && Number.isNaN(lastTime)) {
            throw new Error(`ffmpeg 解码失败（退出码 ${exitCode}）：${tail.slice(-3).join(' | ')}`)
          }
          return null
        }
        await new Promise<void>((resolve) => {
          wake = resolve
        })
      }
    },
    close(): void {
      if (closed) return
      closed = true
      frames.length = 0
      // 停止时 stdout 可能仍因背压处于暂停状态，显式释放两条管道，避免任务线程一直等待 close。
      proc.stdout.destroy()
      proc.stderr.destroy()
      try {
        if (!ended) proc.kill()
      } catch {
        // 已经退了
      }
      notify()
    }
  }
}
