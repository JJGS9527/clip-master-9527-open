/**
 * AI 对口型的外部备用项：LatentSync 1.6（audio.cpp 的 audiocpp_cli，--family latentsync）。用户自己下载引擎和 GGUF。
 *
 * audio.cpp 会把整段参考视频解成 RGB 放进内存（1080p 30 秒就要好几 GB，验证时直接 bad allocation），所以：
 * - 只裁脸附近一块方形区域喂给它（边长超过 640 先缩到 640，回贴时放大回去）；
 * - 每 20 秒一段分开跑（LatentSync 固定 25fps 采样、出片），各段接起来再按原位置叠回原片、转成工程帧率。
 * 进度按日志里每解出一帧打的 latentsync.vae_decoder.wall_ms 数。
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export type LatentSyncJob = {
  ffmpeg: string
  binary: string
  env: NodeJS.ProcessEnv
  model: string
  video: string
  startSec: number
  durationSec: number
  fps: number
  /** 16 kHz 单声道 wav，从 0 秒起对齐成片 */
  wav: string
  /** 原画面里的方形裁剪区 */
  crop: { x: number; y: number; side: number }
  encoderArgs: string[]
  work: string
  out: string
}

const CHUNK_SEC = 20
const LS_FPS = 25

type Run = { child: ChildProcess | null; cancelled: boolean }

function exec(run: Run, cmd: string, args: string[], env: NodeJS.ProcessEnv | undefined, onLine?: (line: string) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    if (run.cancelled) {
      reject(new Error('已取消'))
      return
    }
    const p = spawn(cmd, args, { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    run.child = p
    const tail: string[] = []
    let rest = ''
    const eat = (d: Buffer): void => {
      const text = rest + d.toString()
      const lines = text.split(/\r?\n/)
      rest = lines.pop() ?? ''
      for (const line of lines) {
        onLine?.(line)
        tail.push(line)
        if (tail.length > 30) tail.shift()
      }
    }
    p.stdout?.on('data', eat)
    p.stderr?.on('data', eat)
    p.on('error', reject)
    p.on('close', (code) => {
      run.child = null
      if (run.cancelled) reject(new Error('已取消'))
      else if (code === 0) resolve()
      else {
        const said = tail.filter((l) => l.trim() && !/\[TIMING|warmup complete|^load_backend|ggml_cuda_init|Device \d+:/.test(l)).slice(-4).join(' ').slice(-300)
        // 中途退出、又没说原因：多半是显存被别的程序占了（同时在跑 AI 音乐 / 配音 / 出图）
        const hint = /bad allocation|out of memory|cudaMalloc/i.test(said) || !said ? '（可能是显存或内存不够：先关掉同时在跑的 AI 音乐 / 配音 / 出图再试）' : ''
        reject(new Error(`${said || `退出码 ${code}`}${hint}`))
      }
    })
  })
}

export function runLatentSync(job: LatentSyncJob, onProgress: (done: number, total: number, phase: 'render' | 'encode') => void): { promise: Promise<void>; cancel: () => void } {
  const run: Run = { child: null, cancelled: false }
  const promise = (async (): Promise<void> => {
    mkdirSync(job.work, { recursive: true })
    const side = job.crop.side
    const inner = Math.min(side, 640)
    const chunks = Math.max(1, Math.ceil(job.durationSec / CHUNK_SEC - 1e-6))
    const totalFrames = Math.max(1, Math.round(job.durationSec * LS_FPS))
    let doneBefore = 0
    const list: string[] = []
    for (let k = 0; k < chunks; k += 1) {
      const t0 = k * CHUNK_SEC
      const d = Math.min(CHUNK_SEC, job.durationSec - t0)
      if (d <= 0.05) break
      const crop = join(job.work, `crop${k}.mp4`)
      const wav = join(job.work, `audio${k}.wav`)
      const outDir = join(job.work, `out${k}`)
      mkdirSync(outDir, { recursive: true })
      await exec(run, job.ffmpeg, ['-v', 'error', '-y', '-ss', (job.startSec + t0).toFixed(4), '-i', job.video, '-t', d.toFixed(4), '-an',
        '-vf', `fps=${LS_FPS},crop=${side}:${side}:${job.crop.x}:${job.crop.y},scale=${inner}:${inner}:flags=lanczos`, ...job.encoderArgs, crop], undefined)
      await exec(run, job.ffmpeg, ['-v', 'error', '-y', '-ss', t0.toFixed(4), '-i', job.wav, '-t', d.toFixed(4), '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wav], undefined)
      let decoded = 0
      await exec(
        run,
        job.binary,
        ['--task', 'gen', '--family', 'latentsync', '--model', job.model, '--backend', 'cuda', '--threads', '8', '--audio', wav,
          '--request-option', `reference_video_file=${crop}`, '--request-option', 'num_inference_steps=20', '--request-option', 'guidance_scale=1.5',
          '--request-option', 'seed=1247', '--request-option', 'cache_interval=3', '--out-dir', outDir, '--log'],
        job.env,
        (line) => {
          if (line.includes('latentsync.vae_decoder.wall_ms')) {
            decoded += 1
            if (decoded % 5 === 0) onProgress(Math.min(totalFrames, doneBefore + decoded), totalFrames, 'render')
          }
        }
      )
      const metaPath = join(outDir, 'latentsync_video.json')
      if (!existsSync(metaPath)) throw new Error('LatentSync 没有写出结果')
      const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as { width: number; height: number; fps: number; file?: string }
      const raw = join(outDir, meta.file || 'latentsync_video_rgb24.rgb')
      const face = join(job.work, `face${k}.mp4`)
      await exec(run, job.ffmpeg, ['-v', 'error', '-y', '-f', 'rawvideo', '-pixel_format', 'rgb24', '-video_size', `${meta.width}x${meta.height}`, '-framerate', String(meta.fps || LS_FPS),
        '-i', raw, '-t', d.toFixed(4), ...job.encoderArgs, face], undefined)
      rmSync(raw, { force: true })
      list.push(face)
      doneBefore += Math.round(d * LS_FPS)
      onProgress(Math.min(totalFrames, doneBefore), totalFrames, 'render')
    }
    onProgress(totalFrames, totalFrames, 'encode')
    const listFile = join(job.work, 'faces.txt')
    writeFileSync(listFile, list.map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'))
    const faces = join(job.work, 'faces.mp4')
    await exec(run, job.ffmpeg, ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', faces], undefined)
    // 叠回原片：原片转工程帧率，脸部那块放大回原尺寸叠在原位置
    // -t 放在第一个 -i 前面（输入选项）、输出再限一次：放在两个 -i 之间会变成第二个输入的选项，原片就一直放到素材结尾
    // 方块边缘羽化：LatentSync 出来的整块颜色和原片差一点点，硬边贴回去会看到一个方框
    const dur = job.durationSec.toFixed(4)
    const margin = Math.max(4, Math.round(side * 0.08))
    const innerBox = side - margin * 2
    const blur = Math.max(2, Math.round(margin / 2))
    const graph =
      `[0:v]fps=${job.fps}[bg];` +
      `[1:v]fps=${job.fps},scale=${side}:${side}:flags=lanczos,format=yuva420p[fgs];` +
      // 随包的 ffmpeg 是 LGPL 版，没有 boxblur（GPL），用 gblur
      `color=c=white:s=${innerBox}x${innerBox}:r=${job.fps}:d=${dur},format=gray,pad=${side}:${side}:${margin}:${margin}:black,gblur=sigma=${blur}[m];` +
      `[fgs][m]alphamerge=shortest=1[fg];` +
      `[bg][fg]overlay=${job.crop.x}:${job.crop.y}:eof_action=pass[v]`
    await exec(run, job.ffmpeg, ['-v', 'error', '-y', '-ss', job.startSec.toFixed(4), '-t', dur, '-i', job.video, '-i', faces,
      '-filter_complex', graph, '-map', '[v]', '-an', '-t', dur, ...job.encoderArgs, '-movflags', '+faststart', job.out], undefined)
  })()
  return {
    promise,
    cancel: () => {
      run.cancelled = true
      run.child?.kill()
    }
  }
}
