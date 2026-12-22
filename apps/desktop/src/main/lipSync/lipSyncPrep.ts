/**
 * AI 对口型主进程这一侧的准备工作：读设置、找模型 / 外部引擎、探画面尺寸、把配音拼成和成片一样长的 16 kHz 单声道、
 * 挑视频编码器、给 LatentSync 算脸部裁剪区。
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, parse } from 'node:path'
import { loadApiSettings } from '../apiSettingsStore'
import { ffmpegEncoderList, runFfprobeJson } from '../ffmpeg'
import { mainError } from '../fileLog'
import { buildYueEnv, resolveLibRoot, resolveYueEngine } from '../localRuntime'
import { parseFaceMeshFile } from '../../../../../packages/preview-engine/src/faceMeshCodec'
import { LATENTSYNC_SETUP, MUSETALK_DIR_NAME, TBDUB_SETUP, type LipSyncAudioPart } from '../../shared/lipSync'

export type LipSyncSettings = { musetalkDir: string; deviceId: number; latentEngineDir: string; latentModel: string; tbdubDir: string }

const hasNonAscii = (s: string): boolean => /[^\x00-\x7f]/.test(s)

/** 一键配置装 LatentSync 引擎的位置（库目录下；audio.cpp 认中文路径，模型另做 ASCII 镜像） */
export function latentSyncSetupEngineDir(): string {
  return join(resolveLibRoot(), 'lipsync-engines', LATENTSYNC_SETUP.engineDirName)
}

/** 一键配置下 LatentSync 模型的位置（= 「模型文件」字段的默认值） */
export function latentSyncSetupModelPath(): string {
  return join(resolveLibRoot(), 'lipsync-models', 'latentsync-1.6-gguf', LATENTSYNC_SETUP.model.path)
}

/**
 * TBDub 运行环境的默认位置：库目录下的 lipsync-engines\tbdub；库目录有中文（开发机、中文用户名）时
 * 改放到同一个盘根下的 clipmaster-open-lipsync\tbdub —— MediaPipe 打不开中文路径，venv 里的 Python 也最好别碰中文。
 */
export function tbdubDefaultRoot(): string {
  const lib = resolveLibRoot()
  const inLib = join(lib, 'lipsync-engines', 'tbdub')
  if (!hasNonAscii(inLib)) return inLib
  /**
   * 盘根不让普通用户建目录的电脑：退到 `%PUBLIC%` / `%ProgramData%`（中文用户名下也是英文路径，只认纯英文的值）。
   * 已经装在哪个候选里就用哪个；都没装时挑第一个写得进的（试写完把自己建的目录删掉，只看状态不留空目录）。
   */
  const candidates = [join(parse(lib).root || 'C:\\', 'clipmaster-open-lipsync', 'tbdub')]
  for (const envDir of [process.env.PUBLIC, process.env.ProgramData]) {
    if (envDir && isAbsolute(envDir) && !hasNonAscii(envDir)) candidates.push(join(envDir, 'clipmaster-open-lipsync', 'tbdub'))
  }
  const installed = candidates.find((dir) => existsSync(join(dir, 'ready.json')))
  if (installed) return installed
  const writable = candidates.find((dir) => {
    try {
      const made = mkdirSync(dir, { recursive: true })
      const probe = join(dir, `.kb-write-${process.pid}-${Date.now()}`)
      writeFileSync(probe, '')
      rmSync(probe, { force: true })
      if (made) rmSync(made, { recursive: true, force: true })
      return true
    } catch {
      return false
    }
  })
  return writable ?? candidates[0]
}

export async function lipSyncSettings(): Promise<LipSyncSettings> {
  let fields: Record<string, string> = {}
  try {
    const settings = await loadApiSettings()
    fields = (settings.providers as Record<string, { fields?: Record<string, string> }>).lipsync?.fields ?? {}
  } catch (error) {
    mainError('lipsync', '读 API 设置失败，对口型按默认位置找模型', error)
  }
  const lib = resolveLibRoot()
  return {
    musetalkDir: fields.modelDir?.trim() || join(lib, 'lipsync-models', MUSETALK_DIR_NAME),
    deviceId: Math.max(0, Math.round(Number(fields.device) || 0)),
    latentEngineDir: fields.latentEngineDir?.trim() || '',
    latentModel: fields.latentModel?.trim() || join(lib, 'lipsync-models', 'latentsync-1.6-gguf', 'latentsync-1.6-q8_0-f16.gguf'),
    tbdubDir: fields.tbdubDir?.trim() || ''
  }
}

export type LatentEngine = { ready: boolean; binary: string; env: NodeJS.ProcessEnv; model: string; message: string }

/** LatentSync 外部引擎：audio.cpp 要带 latentsync 的模型说明（v0.9.6 起才有），GGUF 要在 */
export async function resolveLatentSync(s: LipSyncSettings): Promise<LatentEngine> {
  const lib = resolveLibRoot()
  const dirs: string[] = []
  if (s.latentEngineDir && existsSync(s.latentEngineDir)) dirs.push(s.latentEngineDir)
  // 没填 / 填的目录不在：一键配置装的那份优先，再在库目录里找 audio.cpp*
  dirs.push(latentSyncSetupEngineDir())
  try {
    for (const name of readdirSync(lib)) if (/^audio\.?cpp/i.test(name)) dirs.push(join(lib, name))
  } catch {
    // 库目录读不了：当没装
  }
  let binary = ''
  let env: NodeJS.ProcessEnv = process.env
  for (const dir of dirs) {
    const engine = await resolveYueEngine({ engineDir: dir, binaryPath: '' })
    if (!engine.binary) continue
    const specs = [join(dirname(engine.binary), 'model_specs', 'latentsync.json'), join(dir, 'model_specs', 'latentsync.json')]
    if (specs.some((p) => existsSync(p))) {
      binary = engine.binary
      env = buildYueEnv(engine)
      break
    }
  }
  const setupModel = latentSyncSetupModelPath()
  const model = existsSync(s.latentModel) ? s.latentModel : existsSync(setupModel) ? setupModel : ''
  if (!binary) return { ready: false, binary: '', env, model, message: '没找到支持 LatentSync 的 audio.cpp（要 v0.9.6 以上的 CUDA 版）' }
  if (!model) return { ready: false, binary, env, model: '', message: `找到 audio.cpp，但没有 LatentSync 模型：${s.latentModel}` }
  return { ready: true, binary, env, model, message: `LatentSync 可用 · ${binary}` }
}

export type TbdubEngine = { ready: boolean; root: string; python: string; message: string }

/** TBDub 运行环境里要有的东西（一键配置装出来的布局，见 shared/lipSync.ts 的 TBDUB_SETUP） */
export function tbdubLayout(root: string): { python: string; upstream: string; patches: string; reference: string; checkpoints: string; ffmpegDir: string; ready: string } {
  return {
    python: join(root, 'venv', 'Scripts', 'python.exe'),
    upstream: join(root, 'TBDub'),
    patches: join(root, 'ComfyUI-TBDub'),
    reference: join(root, 'ComfyUI-TBDub', 'tools', 'official_reference.py'),
    checkpoints: join(root, 'checkpoints'),
    ffmpegDir: join(root, 'tools'),
    ready: join(root, 'ready.json')
  }
}

export function resolveTbdub(s: LipSyncSettings): TbdubEngine {
  const root = s.tbdubDir && existsSync(s.tbdubDir) ? s.tbdubDir : tbdubDefaultRoot()
  const L = tbdubLayout(root)
  if (hasNonAscii(root)) return { ready: false, root, python: '', message: `TBDub 运行环境目录有中文（MediaPipe 打不开）：${root}` }
  if (!existsSync(L.ready)) return { ready: false, root, python: '', message: '还没配置（在「一键配置外部备用」里装 TBDub）' }
  const lack: string[] = []
  if (!existsSync(L.python)) lack.push('venv')
  if (!existsSync(join(L.upstream, 'inference.py'))) lack.push('TBDub 代码')
  if (!existsSync(L.reference)) lack.push('ComfyUI-TBDub 补丁')
  if (!existsSync(join(L.ffmpegDir, 'ffmpeg.exe'))) lack.push('ffmpeg')
  for (const f of TBDUB_SETUP.weights) {
    try {
      if (statSync(join(root, ...f.path.split('/'))).size !== f.bytes) lack.push(f.label)
    } catch {
      lack.push(f.label)
    }
  }
  if (lack.length) return { ready: false, root, python: '', message: `TBDub 运行环境不完整（缺 ${lack.join('、')}），再点一次一键配置会补上` }
  return { ready: true, root, python: L.python, message: `TBDub 可用 · ${root}` }
}

/** 素材摆正后的尺寸（宽高取偶数，yuv420p 编码要偶数） */
export async function probeVideoSize(path: string): Promise<{ W: number; H: number } | null> {
  try {
    const raw = (await runFfprobeJson(path)) as {
      streams?: Array<{ codec_type?: string; width?: number; height?: number; tags?: { rotate?: string }; side_data_list?: Array<{ rotation?: number }> }>
    }
    const v = (raw.streams ?? []).find((s) => s.codec_type === 'video')
    if (!v?.width || !v.height) return null
    const rot = Number(v.side_data_list?.find((d) => typeof d.rotation === 'number')?.rotation ?? v.tags?.rotate ?? 0)
    const turned = Math.abs(Math.round(rot / 90)) % 2 === 1
    const w = turned ? v.height : v.width
    const h = turned ? v.width : v.height
    return { W: w - (w % 2), H: h - (h % 2) }
  } catch (error) {
    mainError('lipsync', '探不出素材尺寸', error, { path })
    return null
  }
}

/** 视频编码参数：有 NVENC 用 NVENC，没有用 libx264 / openh264 */
export async function encoderArgs(): Promise<string[]> {
  const list = await ffmpegEncoderList().catch(() => '')
  if (/h264_nvenc/.test(list)) return ['-c:v', 'h264_nvenc', '-preset', 'p5', '-rc', 'vbr', '-cq', '17', '-b:v', '0', '-pix_fmt', 'yuv420p']
  if (/libx264/.test(list)) return ['-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p']
  return ['-c:v', 'libopenh264', '-b:v', '20M', '-pix_fmt', 'yuv420p']
}

export function runFf(ffmpeg: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpeg, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    p.stderr?.on('data', (d: Buffer) => {
      err = (err + d.toString()).slice(-2000)
    })
    p.on('error', reject)
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(err.trim().slice(-400) || `ffmpeg 退出码 ${code}`))))
  })
}

/**
 * 把几段配音拼成成片那么长的 16 kHz 单声道：每段从 startSec 取 durationSec，放到 offsetSec，其余是静音。
 * format：f32 = float32 裸数据（MuseTalk）；wav = 16 位 wav（LatentSync）。
 */
export async function buildDriveAudio(ffmpeg: string, parts: LipSyncAudioPart[], durationSec: number, out: string, format: 'f32' | 'wav'): Promise<void> {
  const args = ['-v', 'error', '-y']
  const used = parts.filter((p) => p.durationSec > 0.02 && p.offsetSec < durationSec)
  used.forEach((p) => args.push('-ss', Math.max(0, p.startSec).toFixed(4), '-t', p.durationSec.toFixed(4), '-i', p.path))
  let graph: string
  if (!used.length) {
    args.push('-f', 'lavfi', '-i', `anullsrc=r=16000:cl=mono`)
    graph = `[0:a]atrim=0:${durationSec.toFixed(4)}[out]`
  } else {
    const chains = used.map((p, i) => `[${i}:a]aresample=16000,aformat=sample_fmts=fltp:channel_layouts=mono,adelay=${Math.round(Math.max(0, p.offsetSec) * 1000)}:all=1[a${i}]`)
    const mixed = used.length === 1 ? '[a0]' : `${used.map((_, i) => `[a${i}]`).join('')}amix=inputs=${used.length}:normalize=0:duration=longest[m];[m]`
    graph = `${chains.join(';')};${mixed}apad,atrim=0:${durationSec.toFixed(4)}[out]`
  }
  args.push('-filter_complex', graph, '-map', '[out]', '-ar', '16000', '-ac', '1')
  if (format === 'f32') args.push('-f', 'f32le', out)
  else args.push('-c:a', 'pcm_s16le', out)
  await runFf(ffmpeg, args)
}

/**
 * 外部引擎的脸部裁剪区：整段所有帧脸轮廓的并集，往外放到 grow 倍、取方形。
 * LatentSync 用 1.7（它自己再裁脸）；TBDub 用 2.6（它自己的人脸框比脸大一圈，裁得太紧会被切掉）。
 */
export function faceCropFromMesh(meshPath: string, W: number, H: number, grow = 1.7): { x: number; y: number; side: number } | null {
  const file = parseFaceMeshFile(readFileSync(meshPath))
  if (!file) return null
  const { header, coords, weights } = file
  let x1 = Infinity
  let y1 = Infinity
  let x2 = -Infinity
  let y2 = -Infinity
  for (let f = 0; f < header.count; f += 1) {
    if ((weights[f] ?? 0) < 128) continue
    for (let k = 0; k < header.points; k += 1) {
      const x = (coords[(f * header.points + k) * 2] / header.scale) * W
      const y = (coords[(f * header.points + k) * 2 + 1] / header.scale) * H
      if (x < x1) x1 = x
      if (x > x2) x2 = x
      if (y < y1) y1 = y
      if (y > y2) y2 = y
    }
  }
  if (!Number.isFinite(x1)) return null
  let side = Math.round((Math.max(x2 - x1, y2 - y1) * grow) / 2) * 2
  side = Math.max(128, Math.min(side, W - (W % 2), H - (H % 2)))
  const cx = (x1 + x2) / 2
  const cy = (y1 + y2) / 2 + (y2 - y1) * 0.1
  const x = Math.round(Math.max(0, Math.min(W - side, cx - side / 2)))
  const y = Math.round(Math.max(0, Math.min(H - side, cy - side / 2)))
  return { x, y, side }
}
