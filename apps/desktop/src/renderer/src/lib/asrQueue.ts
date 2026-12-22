import type { Asset } from '@kb/project-schema'
import type { ApiProviderId } from '../../../shared/apiSettings'
import type { AsrProgress, AsrResult } from '../../../shared/asr'
import { asrLanguageFor } from '../../../shared/ttsLanguage'
import { useEditor } from '../store'
import { useSettings } from '../store/settingsStore'
import { desktopCall, uiAction, uiFail, uiThrottled, uiWarn } from './uiLog'

const pending = new Set<string>()

function canTranscribe(asset: Asset): boolean {
  if (asset.transcript?.words.length) return false
  if (!asset.hasAudio) return false
  return asset.kind === 'video' || asset.kind === 'audio'
}

export function watchAsrProgress(): () => void {
  uiAction('asr', '开始监听转写进度')
  return window.desktop.onAsrProgress((progress: AsrProgress) => {
    // 进度每秒好几条，节流记录；phase 变化能看出卡在抽音频还是转写
    uiThrottled(`asr-progress:${progress.assetId}`, 2000, 'asr', '转写进度', {
      assetId: progress.assetId,
      phase: progress.phase,
      percent: progress.percent,
      message: progress.message
    })
    if (progress.phase === 'error') {
      uiWarn('asr', '转写进度报告了错误', {
        assetId: progress.assetId,
        message: progress.message
      })
    }
    useEditor.getState().setStatus(progress.message)
  })
}

/**
 * 按配音语种（Asset.spokenLanguage）转写一次：外语按对应语种识别；粤语在本地引擎下先走 SenseVoice，不成再退回 whisper。
 * 没标语种时，本地 Whisper 自动检测，云引擎按自己的设置。
 */
export async function transcribeBySpokenLanguage(
  asset: Pick<Asset, 'id' | 'path' | 'spokenLanguage'>,
  request: { assetId?: string; force: boolean; providerId?: ApiProviderId | 'whisper' | ''; modelId?: string; language?: string }
): Promise<AsrResult> {
  const base = { assetId: request.assetId ?? asset.id, filePath: asset.path, force: request.force, providerId: request.providerId, modelId: request.modelId }
  if (request.language === 'auto') return window.desktop.transcribeAsset(base)
  const lang = asrLanguageFor(request.language ?? asset.spokenLanguage) ?? (request.language ? { language: request.language, sherpa: false } : undefined)
  if (!lang) return window.desktop.transcribeAsset(base)
  const local = !request.providerId || request.providerId === 'whisper'
  if (lang.sherpa && local) {
    const sv = await window.desktop.transcribeAsset({ ...base, providerId: 'sherpa', modelId: undefined, language: 'yue' })
    if (sv.ok && sv.transcript?.words.length) return sv
    uiWarn('asr', '粤语配音用 SenseVoice 转写没成，退回 whisper（粤语会听成普通话，字幕按文案纠正）', { assetId: asset.id, message: sv.message })
  }
  return window.desktop.transcribeAsset({ ...base, language: lang.language })
}

export async function transcribeOne(
  asset: Asset,
  force = false,
  options?: { providerId?: ApiProviderId | 'whisper' | ''; modelId?: string; language?: string }
): Promise<string> {
  const asked = options?.language
  const languageChanged = !!asked && asked !== 'auto' && asked !== asset.transcript?.language
  if (!force && !languageChanged && asset.transcript?.words.length) {
    return `「${asset.name}」已经转写过，${asset.transcript.words.length} 个词`
  }
  if (!asset.hasAudio) {
    // 「转写没反应」的常见原因：素材根本没有音轨（ffprobe 那步已经记过 hasAudio）
    uiWarn('asr', '素材没有音频，跳过转写', { assetId: asset.id, name: asset.name, kind: asset.kind })
    return `「${asset.name}」没有音频`
  }
  if (pending.has(asset.id)) {
    uiWarn('asr', '该素材已在转写队列中，忽略重复请求', { assetId: asset.id, 队列中: pending.size })
    return `「${asset.name}」正在转写`
  }
  pending.add(asset.id)
  useEditor.getState().setStatus(`后台转写「${asset.name}」…`)
  uiAction('asr', '发起转写', {
    assetId: asset.id,
    name: asset.name,
    kind: asset.kind,
    时长秒: asset.durationSec,
    force,
    providerId: options?.providerId || '(默认 whisper)',
    modelId: options?.modelId,
    队列中: pending.size
  })
  try {
    // 配音素材按它念的语种转写（英语配音按英语识别、粤语走 SenseVoice），见 transcribeBySpokenLanguage
    const result = await desktopCall('asr', 'transcribeAsset', () =>
      transcribeBySpokenLanguage(asset, { force: force || languageChanged, providerId: options?.providerId, modelId: options?.modelId, language: asked })
    )
    if (!result.ok || !result.transcript) {
      // 主进程侧已经记了详细原因，这里补上「是哪个素材」的关联
      uiWarn('asr', '转写未成功', { assetId: asset.id, name: asset.name, message: result.message })
      useEditor.getState().setStatus(result.message)
      return result.message
    }
    uiAction('asr', '转写完成', {
      assetId: asset.id,
      词数: result.transcript.words.length,
      句数: result.transcript.segments?.length ?? 0,
      provider: result.transcript.provider,
      modelId: result.transcript.modelId
    })
    useEditor.getState().patchAssetTranscript(asset.id, result.transcript)
    return result.message
  } catch (error) {
    // IPC 层抛异常（主进程 handler reject）原来会一路冒到 queueImportedTranscripts
    // 的无 catch 异步循环里，变成一条 unhandledrejection
    const message = uiFail('asr', '转写调用异常', error, { assetId: asset.id, name: asset.name })
    useEditor.getState().setStatus(message)
    return message
  } finally {
    pending.delete(asset.id)
  }
}

export function queueImportedTranscripts(assets: Asset[]): void {
  /**
   * 默认不在导入时自动转写。
   *
   * 原来是无条件对每个有音轨的素材排队跑本地 whisper，代价有两头：
   * - 转写本身很重（长素材几分钟），和导入后马上要做的代理转码抢 CPU；
   * - 进度会一路写到菜单栏右侧那行 status（「转写完成，1234 个词」），
   *   用户只是导个素材，却被一串转录信息刷屏；引擎没配好时更是只剩一行错误提示。
   *
   * 需要转写的场景（AI 语境剪辑、生成字幕）都会各自调 transcribeOne，不受这里影响。
   * 想恢复自动转写就去 设置 → AI 剪辑 打开开关。
   */
  if (!useSettings.getState().ai.autoTranscribeOnImport) {
    const skipped = assets.filter(canTranscribe)
    if (skipped.length) {
      uiAction('asr', '导入后不自动转写（设置里没开）', {
        跳过素材数: skipped.length,
        提示: '需要词级时间戳时在 设置 → AI 剪辑 打开「导入后自动转写」，或用字幕/AI 剪辑功能按需触发'
      })
    }
    return
  }
  const jobs = assets.filter(canTranscribe)
  if (!jobs.length) {
    if (assets.length) {
      uiAction('asr', '导入后无需转写', {
        素材数: assets.length,
        原因: '都已有转写结果、没有音频、或不是音视频'
      })
    }
    return
  }
  uiAction('asr', '导入后自动排队转写', {
    任务数: jobs.length,
    素材: jobs.map((item) => item.name).slice(0, 8)
  })
  void (async () => {
    let done = 0
    let failed = 0
    for (const asset of jobs) {
      // transcribeOne 内部已兜住异常，这里只统计
      const before = useEditor.getState().project.assets.find((item) => item.id === asset.id)
      await transcribeOne(asset)
      const after = useEditor.getState().project.assets.find((item) => item.id === asset.id)
      if (after?.transcript?.words.length && !before?.transcript?.words.length) done += 1
      else failed += 1
    }
    uiAction('asr', '批量转写结束', { 成功: done, 未成功: failed, 总数: jobs.length })
  })()
}
