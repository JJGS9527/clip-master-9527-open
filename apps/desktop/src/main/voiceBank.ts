/**
 * 音色库的主进程这一半（渲染进程那一半在 renderer/src/store/voiceBankStore.ts）：
 * - 随包音色：resources/mg/voices/catalog.json → 绝对路径；
 * - 把参考音频存成音色：转成 24kHz 单声道 wav、最长 30 秒，放进 userData/tts-voices/saved/<编号>.wav。
 *   存一份自己的副本，素材被删、工程换了，音色照样能用；转 wav 是因为 MiMo 复刻只收 mp3 / wav、本地引擎只读 wav；
 * - 试听：同一个 引擎|模型|音色|参数 只合成一次，存在 userData/tts-voices/previews/ 里，再点直接播。
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, rm } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import type { TtsRequest, TtsUsed } from '../shared/tts'
import { runFfmpeg, runFfprobeJson } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import { isMediaReadable, voiceBankDir } from './paths'
import { ttsGenerate } from './ttsService'

export { listBuiltinVoices } from './builtinVoices'

async function durationOf(path: string): Promise<number> {
  try {
    const probe = (await runFfprobeJson(path)) as { format?: { duration?: string } }
    return Number(probe.format?.duration) || 0
  } catch {
    return 0
  }
}

/**
 * 参考音频最长留多少秒。2026-11-29 实测：
 * - VoxCPM2 的 AudioVAE 编码器只收 240000 个样本（重采样到 16kHz 后 = 15 秒），超了整段报
 *   「AudioVAE encoder sample capacity exceeded」；
 * - Qwen3-TTS 给 17.5 秒参考时没念新文案，把参考原文又念了一遍。
 * 取 12 秒：两家都稳，也在克隆最好的 3–15 秒里。
 */
const MAX_REF_SEC = 12

export async function saveReferenceVoice(request: {
  sourcePath: string
  code: string
}): Promise<{ ok: boolean; message: string; path?: string; durationSec?: number }> {
  const source = request.sourcePath?.trim() ?? ''
  if (!/^s-[0-9a-z]{6}$/.test(request.code ?? '')) return { ok: false, message: '音色编号不对' }
  if (!source || !existsSync(source)) return { ok: false, message: '参考音频文件不存在' }
  // 只收渲染进程本来就能读的文件（素材库里的、随包的），不替它去读别处的文件
  if (!isMediaReadable(source)) return { ok: false, message: '这个文件不在素材库里：先导入素材再存成音色' }
  const dir = join(voiceBankDir(), 'saved')
  await mkdir(dir, { recursive: true })
  const target = join(dir, `${request.code}.wav`)
  try {
    await runFfmpeg(
      ['-y', '-v', 'error', '-i', source, '-vn', '-t', String(MAX_REF_SEC), '-ac', '1', '-ar', '24000', '-c:a', 'pcm_s16le', target],
      undefined,
      { 阶段: '参考音频存成音色' }
    )
  } catch (error) {
    mainCount('voiceBank.saveFailed')
    mainError('voiceBank', '参考音频转 wav 失败', error, { source })
    return { ok: false, message: `参考音频转换失败：${error instanceof Error ? error.message : String(error)}` }
  }
  const durationSec = await durationOf(target)
  if (durationSec < 1) {
    await rm(target, { force: true })
    return { ok: false, message: '这个文件里没有能用的声音（不到 1 秒）' }
  }
  mainLog('voiceBank', 'info', '参考音频已存成音色', { code: request.code, durationSec })
  const note =
    durationSec < 3 ? '（只有 ' + durationSec.toFixed(1) + ' 秒，偏短，克隆可能不像，建议 3–15 秒）' : durationSec >= MAX_REF_SEC - 0.1 ? `（超过 ${MAX_REF_SEC} 秒的部分已截掉）` : ''
  return { ok: true, path: target, durationSec, message: `已保存参考音频 ${durationSec.toFixed(1)} 秒${note}` }
}

/** 删自己存的参考音频（只删 saved/ 里的，别的路径一律不碰） */
export async function deleteReferenceVoice(path: string): Promise<boolean> {
  const dir = resolve(join(voiceBankDir(), 'saved')) + sep
  const full = resolve(path || '')
  if (!full.toLowerCase().startsWith(dir.toLowerCase())) return false
  await rm(full, { force: true })
  return true
}

/**
 * 试听：合成一小段，按参数缓存。cacheKey 由调用方按 引擎|模型|音色|参考音频|描述 算好（不含试听文字以外的东西就会串音）。
 * 云端会按字数计费，所以只在用户点「试听」时才合成，合成过的直接播缓存。
 */
export async function ttsPreview(
  request: TtsRequest,
  cacheKey: string
): Promise<{ ok: boolean; message: string; path?: string; cached?: boolean; used?: TtsUsed }> {
  const key = createHash('sha1').update(cacheKey || JSON.stringify(request)).digest('hex').slice(0, 16)
  const dir = join(voiceBankDir(), 'previews')
  for (const ext of ['.wav', '.mp3']) {
    const hit = join(dir, `${key}${ext}`)
    if (existsSync(hit)) return { ok: true, path: hit, cached: true, message: '试听（缓存）' }
  }
  const result = await ttsGenerate(request)
  if (!result.ok || !result.path) return { ok: false, message: result.message || '试听合成失败' }
  await mkdir(dir, { recursive: true })
  const target = join(dir, `${key}${extname(result.path).toLowerCase() === '.mp3' ? '.mp3' : '.wav'}`)
  await copyFile(result.path, target)
  mainLog('voiceBank', 'info', '试听已缓存', { engine: request.engine, model: request.model, voice: request.voice })
  return { ok: true, path: target, message: result.message, used: result.used }
}
