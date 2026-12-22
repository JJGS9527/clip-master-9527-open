import { useEffect, useReducer, type ReactElement } from 'react'
import type { Clip } from '@kb/project-schema'
import { decodeTrack, fxGeometryOf, maskKeyOf, onRotoMasksChanged, parseRotoRef, rotoLoadState, strParam, trackStats, warmRoto } from '@kb/preview-engine'
import { useEditor } from '../store'
import {
  cancelTracking,
  clearTracking,
  detectFacesHere,
  effectValuesOf,
  pickFace,
  startTracking,
  useSmartMatteSync,
  useTrackJobs,
  type TrackJobStatus
} from '../lib/cv/trackJobs'
import { SAM_DOWNLOAD_MB, downloadSamModel, useSamModel } from '../lib/cv/samClient'

const IDLE: TrackJobStatus = { busy: null, progress: null, message: null, error: false, faces: null, facesAt: null }

function sec(v: number): string {
  return `${v.toFixed(v < 10 ? 2 : 1)}s`
}

/** 智能抠像模型（SAM 2.1）没装时的提示条 + 下载按钮 / 进度 */
function SamModelBar(): ReactElement | null {
  const status = useSamModel((state) => state.status)
  const download = useSamModel((state) => state.download)
  const error = useSamModel((state) => state.error)
  if (!status || status.installed) {
    return status?.installed && status.provider ? (
      <p className="hint" style={{ marginTop: 0 }}>
        智能识别：SAM 2.1（{status.provider === 'dml' ? '显卡加速' : 'CPU，较慢'}）
      </p>
    ) : null
  }
  const active = download && download.phase !== 'error'
  return (
    <div className="sam-model-bar">
      <p className="hint hint--warn" style={{ marginTop: 0 }}>
        智能识别主体要用 SAM 2.1 分割模型（约 {SAM_DOWNLOAD_MB} MB，下一次就够）。没下载时按颜色分割（OpenCV），主体和背景颜色接近就分不准。
      </p>
      {active ? (
        <>
          <div className="track-progress" title={download.message}>
            <span style={{ width: `${download.percent}%` }} />
          </div>
          <p className="hint">{download.message}</p>
        </>
      ) : (
        <button type="button" className="btn btn--primary" onClick={() => void downloadSamModel()}>
          下载智能抠像模型
        </button>
      )}
      {error ? <p className="hint hint--warn">{error}</p> : null}
    </div>
  )
}

/**
 * 跟踪面板（平面跟踪 / 人脸跟踪 / 自定义抠像共用）：框选区域、识别人脸、开始 / 取消跟踪、清除。
 * 平面 / 人脸跟踪在 OpenCV Worker 里跑；自定义抠像装了 SAM 时逐帧重新分割（主进程推理线程），
 * 界面都不卡。结果写进效果参数，预览和导出都按它画。
 */
export function TrackPanel({ clip }: { clip: Clip }): ReactElement {
  const status = useTrackJobs((state) => state.jobs[clip.id]) ?? IDLE
  const drawClipId = useEditor((state) => state.doodleDrawClipId)
  const setDoodleDraw = useEditor((state) => state.setDoodleDraw)
  const setPlaying = useEditor((state) => state.setPlaying)
  const samOn = useSamModel((state) => state.status?.installed === true)
  // 选中自定义抠像时：点一下 / 画笔 / 框 / 撤销之后自动重算智能遮罩
  useSmartMatteSync(clip)
  const effectId = clip.effect?.id ?? ''
  const matte = effectId === 'fx-brush-matte'
  const values = effectValuesOf(clip)
  const data = decodeTrack(strParam(values, 'track', ''))
  const stats = data ? trackStats(data) : null
  const roto = matte ? parseRotoRef(strParam(values, 'roto', '')) : null
  // 逐帧遮罩文件读没读进来 / 丢没丢：加载状态变了要重画面板
  const [, bump] = useReducer((n: number) => n + 1, 0)
  useEffect(() => (roto ? onRotoMasksChanged(bump) : undefined), [roto?.f])
  useEffect(() => {
    if (roto) warmRoto(roto.f, window.desktop.toMediaUrl)
  }, [roto?.f])
  const geometry = fxGeometryOf(clip.id)
  const trackAsset = strParam(values, 'trackAsset', '')
  const mismatch = Boolean((data || roto) && trackAsset && geometry?.targetAssetId && geometry.targetAssetId !== trackAsset)
  const range = roto ? { startSec: roto.t0, endSec: roto.t1 } : stats
  const outside =
    Boolean(range && geometry && typeof geometry.srcTime === 'number') &&
    ((geometry?.srcTime ?? 0) < (range?.startSec ?? 0) - 0.05 || (geometry?.srcTime ?? 0) > (range?.endSec ?? 0) + 0.05)
  const rotoStale = Boolean(roto && roto.k !== maskKeyOf(strParam(values, 'smartMask', '')))
  const rotoMissing = Boolean(roto && rotoLoadState(roto.f) === 'failed')
  const editing = drawClipId === clip.id
  const busy = status.busy
  const faceMode = strParam(values, 'tracker', effectId === 'fx-face-track' ? 'face' : 'perspective') === 'face'
  const smartMode = strParam(values, 'mode', 'smart') === 'smart'

  const enterEdit = (): void => {
    setPlaying(false)
    setDoodleDraw(clip.id)
  }

  const findFaces = async (): Promise<void> => {
    setPlaying(false)
    const faces = await detectFacesHere(clip.id)
    if (!faces || !faces.length) return
    // 只有一张脸就直接用它；好几张进编辑层让人点（点了就开始跟）
    if (faces.length === 1) pickFace(clip.id, faces[0], { track: !matte })
    else setDoodleDraw(clip.id)
  }

  let summary: string
  if (mismatch) summary = '⚠ 跟踪数据是对另一段素材算的（效果条挪到了别的画面上），重新跟踪一次。'
  else if (roto && rotoMissing) summary = '⚠ 逐帧遮罩文件找不到了（工程缓存被清理过？），现在每帧都用参考帧的遮罩。点「跟踪主体」重新跟踪。'
  else if (roto && rotoStale) summary = '⚠ 跟踪之后又改过提示（点 / 笔 / 框），逐帧遮罩已过期，现在每帧都用参考帧的遮罩。点「跟踪主体」按新提示重新跟踪。'
  else if (roto) summary = `已逐帧跟踪 ${roto.n} 帧（素材 ${sec(roto.t0)} – ${sec(roto.t1)}）${roto.lost ? `，其中 ${roto.lost} 帧主体不在画面里` : ''}。主体怎么动、怎么转身都跟着重新分割。`
  else if (stats) summary = `已跟踪 ${stats.frames} 帧（素材 ${sec(stats.startSec)} – ${sec(stats.endSec)}）${stats.lost ? `，${stats.lost} 帧没跟上（橙色框）` : ''}。`
  else if (matte)
    summary = samOn && smartMode
      ? '点「在预览里选主体」，在要抠的东西上点一下（或画一笔 / 框一下），神经网络会认出整个主体；多抠了用背景笔划掉。选好后点「跟踪主体」逐帧跟住。'
      : '先在预览里框选主体（或点「识别人脸」），智能分割抠出来之后，点「跟踪主体」让遮罩跟着画面走。'
  else if (faceMode) summary = '点「识别人脸并跟踪」：自动找到这一帧的人脸，逐帧跟住。好几张脸时在预览里点要跟的那张。'
  else summary = '先「框选区域」：在预览里拖一个框（拖四角对齐屏幕 / 纸面的边），再点「开始跟踪」。'

  return (
    <div className="prop-group track-panel">
      <div className="prop-group-title">{matte ? '智能抠像 · 跟踪' : '跟踪（OpenCV）'}</div>
      {matte && smartMode ? <SamModelBar /> : null}
      <p className={`hint${mismatch || status.error || rotoStale || rotoMissing ? ' hint--warn' : ''}`} style={{ marginTop: 0 }}>
        {summary}
        {outside && !mismatch ? ' 播放头这一帧不在跟踪范围里（效果条拉长过的话重新跟踪）。' : ''}
      </p>
      {status.message ? <p className={`hint${status.error ? ' hint--warn' : ''}`}>{status.message}</p> : null}
      {busy === 'track' && status.progress ? (
        <div className="track-progress" title={`${status.progress.done} / ${status.progress.total}`}>
          <span style={{ width: `${status.progress.total ? Math.round((status.progress.done / status.progress.total) * 100) : 0}%` }} />
        </div>
      ) : null}
      <div className="track-actions">
        {matte ? (
          <button type="button" className={`btn${editing ? ' btn--primary' : ''}`} disabled={busy === 'track'} onClick={() => (editing ? setDoodleDraw(null) : enterEdit())}>
            {editing ? '完成选择' : '在预览里选主体'}
          </button>
        ) : (
          <button type="button" className={`btn${editing ? ' btn--primary' : ''}`} disabled={Boolean(busy)} onClick={() => (editing ? setDoodleDraw(null) : enterEdit())}>
            {editing ? '完成框选' : '框选区域'}
          </button>
        )}
        <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => void findFaces()} title="用 YuNet 找播放头这一帧上的人脸">
          {busy === 'faces' ? '识别中…' : matte ? '识别人脸（抠头像）' : '识别人脸并跟踪'}
        </button>
        {busy === 'track' ? (
          <button type="button" className="btn btn--danger" onClick={() => cancelTracking(clip.id)}>
            取消跟踪
          </button>
        ) : (
          <button
            type="button"
            className="btn btn--primary"
            disabled={Boolean(busy)}
            onClick={() => void startTracking(clip.id)}
            title={matte && samOn && smartMode ? '从参考帧往后、往前逐帧重新分割主体（显卡上大约每秒 4 帧）' : undefined}
          >
            {matte ? (roto ? '重新跟踪主体' : '跟踪主体') : stats ? '重新跟踪' : '开始跟踪'}
          </button>
        )}
        {stats && !matte ? (
          <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => void startTracking(clip.id, { fromHere: true })} title="区域换成这一帧上看到的样子，从这一帧往前往后重新跟（跟丢之后在好的一帧上重来）">
            从这一帧重跟
          </button>
        ) : null}
        {stats || roto ? (
          <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => clearTracking(clip.id)}>
            清除跟踪
          </button>
        ) : null}
      </div>
    </div>
  )
}
