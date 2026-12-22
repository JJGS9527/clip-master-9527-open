import { existsSync, statSync } from 'node:fs'
import { unlink } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { FfmpegCancelledError, runFfmpeg, runFfprobeJson } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import { projectCacheDir } from './storage'

/**
 * 音画分离成**文件**：把视频的音轨导出成一条独立的音频，或者生成一份去掉声音的视频。
 *
 * 时间线上的「分离音频」只是把同一个视频文件拆成两个片段（画面一条、声音一条，见 store 的
 * unlinkSelectedAudio），声音仍然是「视频素材」。而卡点、配乐适配、歌词对齐这些功能要的是一首
 * **音频素材**（比如拿一段音乐视频里的歌当卡点音乐），所以这里真的导出一个文件，进素材库。
 *
 * 产物放在当前工程缓存的「音频处理」分类里（工程没保存时在未保存工程的缓存里）。
 * 都尽量不重新编码：音频是 aac / mp3 就原样拷出来，画面一律原样拷贝（随包的 FFmpeg 是 LGPL 版，
 * 没有 x264，本来也重编不了 H.264）。
 */
export type StreamSplitRequest = {
  path: string
  /** audio = 只要声音（导出音频文件）；silent = 只要画面（去掉声音的视频） */
  mode: 'audio' | 'silent'
  /** 文件名主干（不带扩展名），不传就用源文件名 */
  name?: string
}

export type StreamSplitResult = { ok: boolean; path: string; message: string; codec?: string; copied?: boolean }

type ProbeStream = { codec_type?: string; codec_name?: string }

function safeStem(name: string): string {
  return name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/g, '').slice(0, 60) || 'media'
}

/** 同名文件已经在就加序号，不覆盖（之前导出过的那份可能已经在时间线上用着） */
function freePath(dir: string, stem: string, ext: string): string {
  let target = join(dir, `${stem}${ext}`)
  for (let i = 2; existsSync(target) && i < 1000; i += 1) target = join(dir, `${stem}-${i}${ext}`)
  return target
}

async function tryRun(args: string[], target: string, context: Record<string, unknown>): Promise<boolean> {
  try {
    await runFfmpeg(args, undefined, context)
    return existsSync(target) && statSync(target).size > 1024
  } catch (error) {
    if (error instanceof FfmpegCancelledError) throw error
    mainLog('streamSplit', 'warn', '这一种做法没成，换下一种', {
      ...context,
      detail: error instanceof Error ? error.message.slice(0, 300) : String(error)
    })
    await unlink(target).catch(() => undefined)
    return false
  }
}

export async function splitMediaStreams(request: StreamSplitRequest): Promise<StreamSplitResult> {
  const source = (request?.path ?? '').trim()
  if (!source || !existsSync(source)) return { ok: false, path: '', message: '源文件不存在（可能已被移走）' }
  const mode = request.mode === 'silent' ? 'silent' : 'audio'
  let streams: ProbeStream[] = []
  try {
    const probe = (await runFfprobeJson(source)) as { streams?: ProbeStream[] }
    streams = probe.streams ?? []
  } catch (error) {
    mainError('streamSplit', '读不出源文件的音视频流', error, { source })
    return { ok: false, path: '', message: '读不出这个文件的音视频流' }
  }
  const audio = streams.find((item) => item.codec_type === 'audio')
  const video = streams.find((item) => item.codec_type === 'video')
  const stem = safeStem(request.name?.trim() || basename(source, extname(source)))
  const dir = projectCacheDir('audioProcess')

  if (mode === 'audio') {
    if (!audio) return { ok: false, path: '', message: '这个视频没有音轨' }
    const codec = (audio.codec_name ?? '').toLowerCase()
    // 能原样拷出来的就不重编码：aac → m4a、mp3 → mp3、opus / vorbis → ogg、flac → flac
    const copyExt = codec === 'aac' ? '.m4a' : codec === 'mp3' ? '.mp3' : codec === 'opus' || codec === 'vorbis' ? '.ogg' : codec === 'flac' ? '.flac' : ''
    if (copyExt) {
      const target = freePath(dir, stem, copyExt)
      const args = ['-y', '-v', 'error', '-i', source, '-vn', '-sn', '-dn', '-map', '0:a:0', '-c:a', 'copy']
      if (copyExt === '.m4a') args.push('-movflags', '+faststart')
      args.push(target)
      if (await tryRun(args, target, { tag: 'splitAudio.copy', source, codec })) {
        mainCount('streamSplit.audioCopied')
        mainLog('streamSplit', 'info', '音轨已原样导出', { source, target, codec })
        return { ok: true, path: target, codec, copied: true, message: `已导出音轨（${codec}，未重新编码）` }
      }
    }
    // 其它编码（pcm、ac3、eac3…）或原样拷贝失败：转成 AAC 256k
    const target = freePath(dir, stem, '.m4a')
    const ok = await tryRun(
      ['-y', '-v', 'error', '-i', source, '-vn', '-sn', '-dn', '-map', '0:a:0', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', target],
      target,
      { tag: 'splitAudio.aac', source, codec }
    )
    if (!ok) return { ok: false, path: '', message: '导出音轨失败（详见日志）' }
    mainCount('streamSplit.audioEncoded')
    mainLog('streamSplit', 'info', '音轨已转成 AAC 导出', { source, target, 原编码: codec })
    return { ok: true, path: target, codec: 'aac', copied: false, message: `已导出音轨（${codec || '未知编码'} → AAC 256k）` }
  }

  if (!video) return { ok: false, path: '', message: '这个文件没有画面' }
  const ext = extname(source).toLowerCase()
  const sameExt = ['.mp4', '.mov', '.m4v', '.mkv', '.webm'].includes(ext) ? ext : '.mp4'
  const attempts: Array<{ ext: string; tag: string }> = [
    { ext: sameExt, tag: 'silent.same' },
    // 原容器装不下（少见的编码进 mp4 之类）：mkv 几乎什么编码都能装
    ...(sameExt === '.mkv' ? [] : [{ ext: '.mkv', tag: 'silent.mkv' }])
  ]
  for (const attempt of attempts) {
    const target = freePath(dir, `${stem}`, attempt.ext)
    const args = ['-y', '-v', 'error', '-i', source, '-map', '0:v:0', '-an', '-sn', '-dn', '-c:v', 'copy']
    if (attempt.ext === '.mp4' || attempt.ext === '.mov' || attempt.ext === '.m4v') args.push('-movflags', '+faststart')
    args.push(target)
    if (await tryRun(args, target, { tag: attempt.tag, source })) {
      mainCount('streamSplit.silent')
      mainLog('streamSplit', 'info', '已生成无声视频', { source, target })
      return { ok: true, path: target, codec: video.codec_name, copied: true, message: '已生成无声视频（画面原样拷贝，没有重新编码）' }
    }
  }
  return { ok: false, path: '', message: '生成无声视频失败（详见日志）' }
}
