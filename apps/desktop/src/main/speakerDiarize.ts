/**
 * 旁人说话检测（听声音）：抽 16k 单声道音频 → sherpa-onnx-offline-speaker-diarization → 每一段谁在说（speaker_00、speaker_01…）。
 * 见 shared/speakers.ts。只有 find_other_speakers 工具会调，平常转写不跑。
 *
 * 实测（2026-12-10，Video 9 6 分 20 秒，CPU 8 线程）：约 67 秒；CUDA 反而更慢（这两个模型太小，搬数据比算还贵），所以固定用 CPU。
 * sherpa 按系统代码页读命令行：使用独立临时目录作为工作目录，只传英文相对文件名。
 */
import { existsSync, readdirSync, statSync } from 'node:fs'
import { copyFile, link, mkdtemp, rm } from 'node:fs/promises'
import { cpus } from 'node:os'
import { dirname, join } from 'node:path'
import { SPEAKER_DIARIZE_BIN, SPEAKER_EMB_DIR, SPEAKER_SEG_DIR, type SpeakerDiarizeRequest, type SpeakerDiarizeResult, type SpeakerSegment } from '../shared/speakers'
import { loadApiSettings } from './apiSettingsStore'
import { runFfmpeg } from './ffmpeg'
import { mainLog } from './fileLog'
import { downloadToFile } from './localModelDownload'
import { resolveLibRoot, resolveSherpaRuntime } from './localRuntime'
import { tempWorkDir } from './paths'
import { runLogged } from './runLog'

/** 模型目录里找一个 .onnx：先找指定的文件夹，再找名字像的文件夹 */
function findModel(root: string, dirName: string, like: RegExp): string {
  const pick = (dir: string): string => {
    if (!existsSync(dir)) return ''
    const files = readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.onnx'))
    const f = files.find((x) => x === 'model.onnx') ?? files.find((x) => !/int8/i.test(x)) ?? files[0]
    return f ? join(dir, f) : ''
  }
  const exact = pick(join(root, dirName))
  if (exact) return exact
  if (!existsSync(root)) return ''
  for (const d of readdirSync(root)) {
    if (!like.test(d)) continue
    const full = join(root, d)
    if (statSync(full).isDirectory()) {
      const m = pick(full)
      if (m) return m
    } else if (d.toLowerCase().endsWith('.onnx')) return full
  }
  return ''
}
/** 两个模型文件：hf-mirror / Hugging Face 上的单文件，声纹另有 GitHub（加速站）地址；字节数固定，下完按它核对 */
const MODEL_FILES = [
  {
    dir: SPEAKER_SEG_DIR,
    bytes: 5_992_913,
    urls: ['https://hf-mirror.com/csukuangfj/sherpa-onnx-pyannote-segmentation-3-0/resolve/main/model.onnx', 'https://huggingface.co/csukuangfj/sherpa-onnx-pyannote-segmentation-3-0/resolve/main/model.onnx']
  },
  {
    dir: SPEAKER_EMB_DIR,
    bytes: 39_593_762,
    urls: (() => {
      const gh = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/3dspeaker_speech_eres2net_base_sv_zh-cn_3dspeaker_16k.onnx'
      return ['https://hf-mirror.com/csukuangfj/speaker-embedding-models/resolve/main/3dspeaker_speech_eres2net_base_sv_zh-cn_3dspeaker_16k.onnx', `https://gh-proxy.com/${gh}`, `https://ghproxy.net/${gh}`, gh, 'https://huggingface.co/csukuangfj/speaker-embedding-models/resolve/main/3dspeaker_speech_eres2net_base_sv_zh-cn_3dspeaker_16k.onnx']
    })()
  }
]
async function speakerModelRoot(): Promise<string> {
  const settings = await loadApiSettings()
  return settings.providers.sherpa?.fields?.modelDir || join(resolveLibRoot(), 'sherpa-onnx-master', 'models')
}
/** 旁人说话检测的模型装没装（一键下载的那一档看它） */
export async function speakerModelsStatus(): Promise<{ installed: boolean; dir: string }> {
  const root = await speakerModelRoot()
  return { installed: Boolean(findModel(root, SPEAKER_SEG_DIR, /pyannote|segmentation/i) && findModel(root, SPEAKER_EMB_DIR, /speaker|eres2net|campplus|titanet|wespeaker/i)), dir: root }
}
/** 下载两个模型到 sherpa 模型目录（程序随 sherpa 引擎来，引擎由一键下载的「sherpa-onnx 引擎」那项装） */
export async function speakerModelsDownload(onProgress?: (p: { percent: number; message: string }) => void): Promise<{ ok: boolean; message: string }> {
  const root = await speakerModelRoot()
  const total = MODEL_FILES.reduce((s, f) => s + f.bytes, 0)
  let base = 0
  try {
    for (const f of MODEL_FILES) {
      const dest = join(root, f.dir, 'model.onnx')
      if (existsSync(dest) && statSync(dest).size === f.bytes) { base += f.bytes; continue }
      await downloadToFile(f.urls, dest, f.dir, 'speakers', (p) => {
        if (typeof p.received === 'number') onProgress?.({ percent: ((base + p.received) / total) * 100, message: p.message ?? '' })
      })
      if (!existsSync(dest) || statSync(dest).size !== f.bytes) return { ok: false, message: `${f.dir} 下载的文件大小不对，删掉重下` }
      base += f.bytes
    }
    return { ok: true, message: '旁人说话检测的模型装好了' }
  } catch (error) {
    return { ok: false, message: `下载失败：${error instanceof Error ? error.message : String(error)}` }
  }
}
export async function speakerDiarize(request: SpeakerDiarizeRequest): Promise<SpeakerDiarizeResult> {
  const t0 = Date.now()
  if (!request.path || !existsSync(request.path)) return { ok: false, message: '素材文件不存在' }
  const settings = await loadApiSettings()
  const fields = settings.providers.sherpa?.fields ?? {}
  const runtime = await resolveSherpaRuntime({ ...fields })
  const binDir = runtime.binary ? dirname(runtime.binary) : ''
  const exe = [join(binDir, `${SPEAKER_DIARIZE_BIN}.exe`), join(binDir, SPEAKER_DIARIZE_BIN)].find((p) => binDir && existsSync(p)) ?? ''
  if (!exe) {
    return { ok: false, missing: 'binary', message: '没有找到 sherpa-onnx 的说话人分离程序：在「设置 → 一键下载模型」里装「旁人说话检测」那一档（会一起装 sherpa 引擎）' }
  }
  const modelRoot = fields.modelDir || join(resolveLibRoot(), 'sherpa-onnx-master', 'models')
  const seg = findModel(modelRoot, SPEAKER_SEG_DIR, /pyannote|segmentation/i)
  const emb = findModel(modelRoot, SPEAKER_EMB_DIR, /speaker|eres2net|campplus|titanet|wespeaker/i)
  if (!seg || !emb) {
    return { ok: false, missing: 'model', message: `模型目录（${modelRoot}）里缺${!seg ? '说话人切分模型' : ''}${!seg && !emb ? '和' : ''}${!emb ? '声纹模型' : ''}：在「设置 → 一键下载模型」里装「旁人说话检测」那一档` }
  }
  const workDir = await mkdtemp(join(tempWorkDir('kb-asr'), 'speakers-'))
  const wav = join(workDir, 'audio.wav')
  try {
    await runFfmpeg(['-y', '-i', request.path, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav], undefined, { 阶段: '说话人分离抽音频', assetId: request.assetId })
    const bytes = existsSync(wav) ? statSync(wav).size : 0
    const audioSec = bytes > 44 ? (bytes - 44) / 32000 : 0
    if (audioSec < 0.5) return { ok: false, message: '素材里几乎没有声音' }
    // 线程数取物理核心数左右（逻辑核数的一半，最多 8）：开满逻辑核反而慢好几倍（2026-12-10 实测 16 线程 394 秒、8 线程 67 秒），看嘴的识别还要同时用 CPU
    const threads = Math.max(2, Math.min(8, Math.floor((cpus().length || 4) / 2)))
    const th = Number.isFinite(request.threshold) ? Math.min(0.99, Math.max(0.3, Number(request.threshold))) : 0.9
    // 进程使用相对路径，中文目录也不必把音频移到盘根。同素材并发检测各有各的目录。
    for (const [from, file] of [[seg, 'segments.onnx'], [emb, 'voice.onnx']] as const) {
      const dest = join(workDir, file)
      await link(from, dest).catch(() => copyFile(from, dest))
    }
    const args = [
      '--segmentation.pyannote-model=segments.onnx',
      '--embedding.model=voice.onnx',
      `--segmentation.num-threads=${threads}`,
      `--embedding.num-threads=${threads}`,
      `--clustering.cluster-threshold=${th}`,
      'audio.wav'
    ]
    let stdout = ''
    const tail: string[] = []
    const res = await runLogged('sherpa:diarize', exe, args, {
      spawn: { cwd: workDir },
      timeoutMs: 2 * 60 * 60 * 1000,
      slowMs: 5 * 60 * 1000,
      captureStdout: false,
      onStdout: (chunk) => { stdout += String(chunk) },
      onStderr: (chunk) => { for (const line of String(chunk).split(/\r?\n/)) if (line.trim()) { tail.push(line); if (tail.length > 40) tail.shift() } },
      failOnNonZero: false,
      data: { assetId: request.assetId, 音频秒: Math.round(audioSec) }
    })
    const segments: SpeakerSegment[] = []
    for (const line of stdout.split(/\r?\n/)) {
      const m = /^\s*([\d.]+)\s+--\s+([\d.]+)\s+speaker_(\d+)/.exec(line)
      if (m) segments.push({ startMs: Math.round(Number(m[1]) * 1000), endMs: Math.round(Number(m[2]) * 1000), speaker: Number(m[3]) })
    }
    if (res.code !== 0 || !segments.length) {
      mainLog('speakers', 'warn', '说话人分离没出结果', { code: res.code, spawnError: res.spawnError, 输出尾部: tail.slice(-6).join(' | ') })
      return { ok: false, message: `说话人分离没出结果：${tail.slice(-3).join(' | ') || res.spawnError || '程序退出码 ' + res.code}` }
    }
    const speakers = new Set(segments.map((s) => s.speaker)).size
    mainLog('speakers', 'info', '说话人分离完成', { assetId: request.assetId, 段数: segments.length, 人数: speakers, 毫秒: Date.now() - t0, 音频秒: Math.round(audioSec) })
    return { ok: true, segments, speakers, ms: Date.now() - t0, audioSec }
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined)
  }
}
