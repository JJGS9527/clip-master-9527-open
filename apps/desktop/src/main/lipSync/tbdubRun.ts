/**
 * AI 对口型的外部备用项：TBDub 学生版（两步）。运行环境由「一键配置外部备用」装好（lipSyncPrep.tbdubLayout）。
 *
 * - 只把脸附近一块方形区域（脸并集的 2.6 倍，边长超过 1024 先缩到 1024）喂给它：TBDub 会把整段画面解进内存；
 * - 每 10 秒一段，各起一个进程（一段的进程峰值约 13 GB 内存；段越长解码时越大）。TBDub 固定 25 fps；
 * - 启动脚本（这里写出的 kb_tbdub_run.py）先看系统提交内存够不够，跑的时候提交内存到上限的 98% 撑 6 秒就自己退出，
 *   不把整台电脑拖死；然后照 ComfyUI-TBDub 的 official_reference.py 跑官方 inference.py
 *   （逐层从硬盘读权重 + 按帧解码，12 GB 显卡也放得下）；
 * - 各段的结果按帧号重排时间戳再接起来（concat 分离器不认 mp4 的编辑表，直接拼会晚 2 帧），
 *   由推理线程按五官点遮罩只把嘴周贴回原片（lipSyncWorker 的 composite）。
 * 进度按日志里的 "[TBDub] clip i/N"。
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { killTree } from './externalSetup'
import { tbdubLayout } from './lipSyncPrep'
import { TBDUB_SETUP } from '../../shared/lipSync'

export type TbdubJob = {
  /** 软件自己的 ffmpeg（裁剪、拼接用） */
  ffmpeg: string
  root: string
  video: string
  startSec: number
  durationSec: number
  /** 16 kHz 单声道 wav，从 0 秒起对齐成片 */
  wav: string
  crop: { x: number; y: number; side: number }
  encoderArgs: string[]
  /** 纯英文路径的临时目录 */
  work: string
  /** 结果：crop 那块方形区域，25 fps */
  out: string
}

const SEG_SEC = 10
const FPS = 25
const MAX_SIDE = 1024

const RUNNER = `# 剪辑高手9527 · AI 对口型 · TBDub 外部备用的启动脚本（软件每次运行时写出）
import ctypes, os, runpy, sys, threading, time

class PERF(ctypes.Structure):
    _fields_ = [('cb', ctypes.c_ulong), ('CommitTotal', ctypes.c_size_t), ('CommitLimit', ctypes.c_size_t),
                ('CommitPeak', ctypes.c_size_t), ('PhysicalTotal', ctypes.c_size_t), ('PhysicalAvailable', ctypes.c_size_t),
                ('SystemCache', ctypes.c_size_t), ('KernelTotal', ctypes.c_size_t), ('KernelPaged', ctypes.c_size_t),
                ('KernelNonpaged', ctypes.c_size_t), ('PageSize', ctypes.c_size_t), ('HandleCount', ctypes.c_ulong),
                ('ProcessCount', ctypes.c_ulong), ('ThreadCount', ctypes.c_ulong)]

def commit():
    p = PERF()
    p.cb = ctypes.sizeof(PERF)
    ctypes.windll.psapi.GetPerformanceInfo(ctypes.byref(p), p.cb)
    return p.CommitTotal * p.PageSize, p.CommitLimit * p.PageSize

GIB = 1024 ** 3
need = float(os.environ.get('KB_TBDUB_NEED_GIB', '10'))
used, limit = commit()
if limit - used < need * GIB:
    print('KB_MEMORY_LOW %.1f %.1f' % (used / GIB, limit / GIB), flush=True)
    sys.exit(76)

# 系统管理的页面文件会在提交内存逼近上限时自己变大（上限跟着涨），所以按「当前上限的 98%、连着 6 秒」才算真要用完
def guard():
    over = 0
    while True:
        time.sleep(1)
        used, limit = commit()
        over = over + 1 if used >= 0.98 * limit else 0
        if over >= 6:
            print('KB_MEMORY_GUARD %.1f %.1f' % (used / GIB, limit / GIB), flush=True)
            os._exit(75)

threading.Thread(target=guard, daemon=True).start()
ref = os.path.join(os.environ['KB_TBDUB_ROOT'], 'ComfyUI-TBDub', 'tools', 'official_reference.py')
sys.argv = [ref] + sys.argv[1:]
runpy.run_path(ref, run_name='__main__')
`

type Run = { child: ChildProcess | null; cancelled: boolean }

function exec(run: Run, cmd: string, args: string[], opts: { env?: NodeJS.ProcessEnv; cwd?: string }, onLine?: (line: string) => void): Promise<string[]> {
  return new Promise((resolve, reject) => {
    if (run.cancelled) {
      reject(new Error('已取消'))
      return
    }
    const p = spawn(cmd, args, { env: opts.env, cwd: opts.cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    run.child = p
    const tail: string[] = []
    let rest = ''
    const eat = (d: Buffer): void => {
      const lines = (rest + d.toString()).split(/\r?\n|\r/)
      rest = lines.pop() ?? ''
      for (const line of lines) {
        if (!line.trim()) continue
        onLine?.(line)
        tail.push(line)
        if (tail.length > 40) tail.shift()
      }
    }
    p.stdout?.on('data', eat)
    p.stderr?.on('data', eat)
    p.on('error', reject)
    p.on('close', (code) => {
      run.child = null
      if (run.cancelled) {
        reject(new Error('已取消'))
        return
      }
      if (code === 0) {
        resolve(tail)
        return
      }
      const text = tail.join('\n')
      const low = /KB_MEMORY_LOW ([\d.]+) ([\d.]+)/.exec(text)
      if (code === 76 || low) {
        reject(new Error(`内存不够：TBDub 一段峰值约 13 GB，开跑前至少要空出 ${TBDUB_SETUP.needCommitGiB} GB，现在系统已用 ${low?.[1] ?? '?'} / ${low?.[2] ?? '?'} GB。先关掉其他占内存的程序（AI 音乐、配音、出图、本地大模型）再试`))
        return
      }
      const guard = /KB_MEMORY_GUARD ([\d.]+) ([\d.]+)/.exec(text)
      if (code === 75 || guard) {
        reject(new Error(`内存快用完了（系统已用 ${guard?.[1] ?? '?'} / ${guard?.[2] ?? '?'} GB），TBDub 自己停了下来，免得整台电脑卡死。先关掉其他占内存的程序（AI 音乐、配音、出图、本地大模型）再试`))
        return
      }
      const said = tail
        .filter((l) => /Error|error|错误|Traceback|No face|face/i.test(l) && !/Warning|W0000|INFO:/.test(l))
        .slice(-3)
        .join(' ')
        .slice(-400)
      const oom = /out of memory|CUDA error|cudaMalloc/i.test(text) ? '（显存不够：先关掉同时在跑的 AI 音乐 / 配音 / 出图再试）' : ''
      reject(new Error(`${said || tail.slice(-2).join(' ').slice(-300) || `退出码 ${code}`}${oom}`))
    })
  })
}

export function runTbdub(job: TbdubJob, onProgress: (done: number, total: number, message: string) => void): { promise: Promise<void>; cancel: () => void } {
  const run: Run = { child: null, cancelled: false }
  const promise = (async (): Promise<void> => {
    const L = tbdubLayout(job.root)
    mkdirSync(job.work, { recursive: true })
    const runner = join(job.work, 'kb_tbdub_run.py')
    writeFileSync(runner, RUNNER)
    const side = job.crop.side
    const inner = Math.min(side, MAX_SIDE)
    const segs = Math.max(1, Math.ceil(job.durationSec / SEG_SEC - 1e-6))
    const path0 = process.env.PATH ?? process.env.Path ?? ''
    const path = [L.ffmpegDir, path0].filter(Boolean).join(';')
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      PATH: path,
      Path: path,
      IMAGEIO_FFMPEG_EXE: join(L.ffmpegDir, 'ffmpeg.exe'),
      PYTHONIOENCODING: 'utf-8',
      PYTHONUTF8: '1',
      PYTORCH_CUDA_ALLOC_CONF: 'expandable_segments:True',
      KB_TBDUB_ROOT: job.root,
      KB_TBDUB_NEED_GIB: String(TBDUB_SETUP.needCommitGiB)
    }
    for (const k of ['PYTHONHOME', 'PYTHONPATH', 'VIRTUAL_ENV', 'CONDA_PREFIX']) delete env[k]
    const list: string[] = []
    for (let k = 0; k < segs; k += 1) {
      const t0 = k * SEG_SEC
      const d = Math.min(SEG_SEC, job.durationSec - t0)
      if (d <= 0.05) break
      const seg = join(job.work, `seg${k}.mp4`)
      const wav = join(job.work, `seg${k}.wav`)
      const outDir = join(job.work, `out${k}`)
      const base = (k / segs) * 100
      const span = 100 / segs
      onProgress(base, 100, `TBDub：准备第 ${k + 1} / ${segs} 段…`)
      await exec(run, job.ffmpeg, ['-v', 'error', '-y', '-ss', (job.startSec + t0).toFixed(4), '-i', job.video, '-t', d.toFixed(4), '-an',
        '-vf', `fps=${FPS},crop=${side}:${side}:${job.crop.x}:${job.crop.y}${inner < side ? `,scale=${inner}:${inner}:flags=lanczos` : ''}`, ...job.encoderArgs, seg], {})
      await exec(run, job.ffmpeg, ['-v', 'error', '-y', '-ss', t0.toFixed(4), '-i', job.wav, '-t', d.toFixed(4), '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wav], {})
      let clips = 0
      await exec(
        run,
        L.python,
        ['-u', runner, '--upstream-dir', L.upstream, '--memory-mode', 'stream', '--decode-mode', 'frame_chunks', '--capture-dir', join(job.work, `cap${k}`), '--',
          '--video', seg, '--audio', wav, '--output-dir', outDir, '--sample-name', `seg${k}`, '--checkpoint-dir', L.checkpoints,
          '--inference-mode', 'student', '--num-student-steps', '2', '--sigma-shift', '1.0', '--motion-from-latents', '--seed', '42'],
        { env, cwd: L.upstream },
        (line) => {
          const m = /clips=(\d+)/.exec(line)
          if (m) clips = Number(m[1])
          const c = /\[TBDub\] clip (\d+)\/(\d+)/.exec(line)
          if (c) {
            clips = Number(c[2])
            const i = Number(c[1])
            onProgress(base + span * 0.1 + span * 0.7 * ((i - 1) / clips), 100, `TBDub 生成中：第 ${k + 1} / ${segs} 段 · 片段 ${i} / ${clips}（很慢，每 10 秒画面要几分钟）`)
          } else if (/\[MediaPipe\]/.test(line)) onProgress(base + span * 0.08, 100, `TBDub：第 ${k + 1} / ${segs} 段，找脸完成`)
          else if (/output saved/.test(line)) onProgress(base + span, 100, `TBDub：第 ${k + 1} / ${segs} 段完成`)
          else if (clips && /final_decode|decode/i.test(line)) onProgress(base + span * 0.85, 100, `TBDub：第 ${k + 1} / ${segs} 段正在解码…`)
        }
      )
      const out = join(outDir, `seg${k}_tbdub.mp4`)
      if (!existsSync(out)) throw new Error('TBDub 没有写出结果')
      list.push(out)
    }
    onProgress(100, 100, 'TBDub：正在接起各段…')
    const listFile = join(job.work, 'segs.txt')
    writeFileSync(listFile, list.map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'))
    await exec(run, job.ffmpeg, ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-an', '-vf', `setpts=N/${FPS}/TB`, '-r', String(FPS), ...job.encoderArgs, job.out], {})
  })()
  return {
    promise,
    cancel: () => {
      run.cancelled = true
      killTree(run.child)
    }
  }
}
