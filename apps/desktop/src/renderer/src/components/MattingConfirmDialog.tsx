import { useEffect, useState } from 'react'
import { mattingRefineFromParams, type MattingProgress } from '../../../shared/matting'
import { projectDirFromFile, type PendingMatting } from '../lib/aiMatting'
import { applyMattingPreferPreset } from '../lib/presetMatte'
import { useEditor } from '../store'
import { uiAction, uiFail } from '../lib/uiLog'

export function MattingConfirmDialog() {
  const pending = useEditor((s) => s.mattingPrompt)
  const projectFilePath = useEditor((s) => s.projectFilePath)
  const busy = useEditor((s) => s.busy)
  const dismissMattingPrompt = useEditor((s) => s.dismissMattingPrompt)
  const applyMattingResult = useEditor((s) => s.applyMattingResult)
  const requestPlay = useEditor((s) => s.requestPlay)
  const setBusy = useEditor((s) => s.setBusy)
  const setStatus = useEditor((s) => s.setStatus)
  const [progress, setProgress] = useState<MattingProgress | null>(null)

  useEffect(() => {
    if (!pending) {
      setProgress(null)
      return
    }
    return window.desktop.onMattingProgress((next) => {
      setProgress(next)
      useEditor.getState().setStatus(next.message)
    })
  }, [pending])

  if (!pending) return null

  const applying = busy || (progress !== null && progress.phase !== 'done' && progress.phase !== 'error')
  const saved = Boolean(projectFilePath)

  const apply = async (item: PendingMatting): Promise<void> => {
    try {
      setBusy(true)
      setProgress({ phase: 'extract', percent: 1, message: '正在准备抠像…' })
      // 角色主播这类自带透明版的素材直接用透明版（见 presetMatte.ts）
      const result = await applyMattingPreferPreset({
        effectId: item.effectId,
        sourcePath: item.sourcePath,
        startSec: item.startSec,
        durationSec: item.durationSec,
        fps: useEditor.getState().project.fps,
        projectDir: projectDirFromFile(useEditor.getState().projectFilePath),
        sourceName: item.sourceName,
        hasAudio: item.hasAudio,
        // 抠像效果条上的边缘收缩 / 硬度 / 羽化（都是 0 = 模型原样）
        refine: mattingRefineFromParams(item.effectClip.effect?.params as Record<string, unknown> | undefined)
      })
      if (!result.ok || !result.asset) {
        // 主进程 matting 日志里有模型/编码环节的详情，这里记「哪一次抠像失败了」
        uiFail('matting', '抠像未成功', undefined, {
          effectId: item.effectId,
          source: item.sourceName,
          message: result.message
        })
        setStatus(result.message)
        setProgress({ phase: 'error', percent: 0, message: result.message })
        return
      }
      uiAction('matting', '抠像完成并应用', {
        effectId: item.effectId,
        产物: result.asset.name,
        时长秒: result.asset.durationSec,
        带音频: result.asset.hasAudio
      })
      applyMattingResult(item, result.asset)
      setStatus(result.message)
      requestPlay(true)
    } catch (error) {
      const message = uiFail('matting', '抠像调用异常', error, {
        effectId: item.effectId,
        source: item.sourceName
      })
      setStatus(message)
      setProgress({ phase: 'error', percent: 0, message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="export-dialog-backdrop"
      onPointerDown={() => {
        if (!applying) dismissMattingPrompt()
      }}
    >
      <div
        className="export-dialog"
        role="dialog"
        aria-labelledby="matting-dialog-title"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="export-dialog__title" id="matting-dialog-title">
          应用抠像
        </div>
        <p className="export-dialog__hint">
          「{pending.effectName}」不会实时预览。点「应用抠像」后：拆帧 → ONNX 推理 → 写出带透明通道的视频到「缓存/抠像」，并加入左侧素材页，再替换当前片段才能播放。
        </p>
        <p className="export-dialog__hint">
          {saved
            ? '结果会写到工程目录的「缓存/抠像」。有绿幕请用「色度抠像」实时预览；想用画笔/框选实时抠像请用「自定义抠像（无模型）」。'
            : '工程还没保存，这次会写到软件缓存；保存工程后新的抠像会写到工程目录。想用画笔/框选实时抠像请用「自定义抠像（无模型）」。'}
        </p>
        <div className="export-dialog__item">
          <span className="export-dialog__name">{pending.sourceName}</span>
          <span className="export-dialog__meta">{pending.effectName}</span>
        </div>
        {progress ? (
          <div className="export-dialog__progress">
            <div className="export-dialog__bar" style={{ width: `${Math.max(0, Math.min(100, progress.percent))}%` }} />
            <span>{progress.message}</span>
          </div>
        ) : null}
        <div className="export-dialog__actions">
          <button type="button" className="btn" onClick={dismissMattingPrompt} disabled={applying}>
            取消
          </button>
          <button type="button" className="btn btn--primary" disabled={applying} onClick={() => void apply(pending)}>
            {applying ? '抠像中…' : '应用抠像'}
          </button>
        </div>
      </div>
    </div>
  )
}
