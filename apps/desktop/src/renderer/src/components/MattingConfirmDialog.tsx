import { useEffect, useRef, useState } from 'react'
import { algorithmParams, mattingRefineFromParams, type MattingProgress } from '../../../shared/matting'
import { mattingConflict, projectDirFromFile, type PendingMatting } from '../lib/aiMatting'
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
  const activeJob=useRef<string | null>(null)
  const [cancelling,setCancelling]=useState(false)

  useEffect(() => {
    if (!pending) {
      setProgress(null)
      return
    }
    return window.desktop.onMattingProgress((next) => {
      if (!activeJob.current || activeJob.current!==next.jobId) return
      setProgress(next)
      useEditor.getState().setStatus(next.message)
    })
  }, [pending])

  if (!pending) return null

  const applying = busy || (progress !== null && progress.phase !== 'done' && progress.phase !== 'error')
  const saved = Boolean(projectFilePath)
  const mode = algorithmParams(pending.effectId, pending.effectClip.effect?.params).algorithm?.mode

  const cancel = async () => {
    const id=activeJob.current
    if (!id) {
      if (!applying) dismissMattingPrompt()
      return
    }
    setCancelling(true)
    try {
      const accepted=await window.desktop.cancelMatting(id)
      if (!accepted && id===activeJob.current) setStatus('抠像正在收尾')
    } catch (error) {
      setStatus(error instanceof Error?error.message:'取消抠像失败')
      setCancelling(false)
    }
  }
  const apply = async (item: PendingMatting): Promise<void> => {
    if (activeJob.current) return
    const before=useEditor.getState()
    const conflict=mattingConflict(before.project,item)
    if(conflict){
      setStatus(conflict)
      setProgress({phase:'error',percent:0,message:conflict})
      return
    }
    const jobId='matte-'+crypto.randomUUID()
    activeJob.current=jobId
    setCancelling(false)
    try {
      setBusy(true)
      setProgress({ phase: 'extract', percent: 1, message: '正在准备抠像…' })
      // 角色主播这类自带透明版的素材直接用透明版（见 presetMatte.ts）
      const result = await applyMattingPreferPreset({
        jobId,
        explicitModel: item.effectId !== 'fx-auto-matte',
        ...algorithmParams(item.effectId, item.effectClip.effect?.params),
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
      if (result.cancelled) {
        setStatus('已取消抠像')
        if (useEditor.getState().mattingPrompt===item) dismissMattingPrompt()
        return
      }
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
      if (!applyMattingResult(item,result.asset,before.projectEpoch)) {
        setProgress({phase:'error',percent:0,message:useEditor.getState().status||'片段已改变，未应用抠像'})
        return
      }
      uiAction('matting', '抠像完成并应用', {
        effectId: item.effectId,
        产物: result.asset.name,
        时长秒: result.asset.durationSec,
        带音频: result.asset.hasAudio
      })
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
      activeJob.current=null
      setCancelling(false)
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
          「{pending.effectName}」会在应用后生成透明素材，保存到「缓存/抠像」，只替换效果条覆盖的部分。
        </p>
        <p className="export-dialog__hint">
          {saved ? '本次结果保存在工程目录。' : '工程还没保存，本次结果写入软件缓存。'}
          {mode === 'mog2' || mode === 'knn'
            ? '固定机位下，每个镜头首帧作为背景。请从空景开始，否则画面中静止的人物也会被去除。'
            : mode ? '本次只用本地算法。可先在效果条参数中调整分离方式、选区和边缘。'
              : '有绿幕可用「色度抠像」实时预览。需要用画笔或框选实时抠像时可用「自定义抠像」。'}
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
          <button type="button" className="btn" onClick={() => void cancel()} disabled={cancelling||(applying&&!activeJob.current)}>
            {cancelling?'正在取消…':applying?'停止抠像':'取消'}
          </button>
          <button type="button" className="btn btn--primary" disabled={applying} onClick={() => void apply(pending)}>
            {applying ? '抠像中…' : '应用抠像'}
          </button>
        </div>
      </div>
    </div>
  )
}
