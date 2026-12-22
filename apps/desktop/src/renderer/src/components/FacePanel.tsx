import { useEffect, useReducer, useRef, useState, type ReactElement } from 'react'
import { clipEndFrame, type Clip } from '@kb/project-schema'
import { FACE_MULTI_IDS, LIVE_LIP_ID, faceMeshLoadState, lipTrack, lipTracks, onFaceMeshesChanged, warmFaceMesh } from '@kb/preview-engine'
import { lipStatus, onLipStatus, prepareLipPreview } from '@kb/preview-engine'
import { livePlayhead } from '../lib/playheadBus'
import { SpeakerStudio } from './SpeakerStudio'
import { playheadOf, useEditor } from '../store'
import { cancelFaceMesh, faceRefsOf, faceSpansOf, missingSpans, runFaceMesh, useFaceJobs, useFaceMeshSync, type FaceJobStatus } from '../lib/cv/faceMeshJobs'

const IDLE: FaceJobStatus = { busy: false, progress: null, message: null, error: false }

function sec(v: number): string {
  if (v < 60) return `${v.toFixed(1)}s`
  return `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, '0')}`
}

/**
 * 人脸类效果（美颜 / 人脸变形）的五官识别面板：状态、进度、重新识别 / 取消。
 * 挂着时自动识别效果条下面缺的那几段（useFaceMeshSync），结果写进参数 mesh，预览和导出都按它画。
 */
export function FacePanel({ clip }: { clip: Clip }): ReactElement {
  const status = useFaceJobs((state) => state.jobs[clip.id]) ?? IDLE
  const project = useEditor((state) => state.project)
  useFaceMeshSync(clip)
  const refs = faceRefsOf(clip)
  const live = clip.effect?.id === LIVE_LIP_ID
  // 五官点文件读没读进来 / 丢没丢：加载状态变了要重画面板
  const [, bump] = useReducer((n: number) => n + 1, 0)
  const mode = clip.effect?.params?.lipMode ?? 'fast'
  const adaptive = ['personal','transfer','hybrid'].includes(String(mode))
  const streaming=mode==='stream'
  const advanced = live && (streaming || mode === 'real' || mode === 'ai' || adaptive)
  const run = useRef(0)
  const [progress, setProgress] = useState('')
  const [preparing, setPreparing] = useState(false)
  useEffect(() => advanced ? onLipStatus(bump) : undefined, [advanced])
  useEffect(() => {
    setProgress('')
    setPreparing(false)
    return () => { run.current++ }
  }, [clip.id, mode, clip.effect?.params?.audioTrackId, clip.effect?.params?.delayMs, clip.effect?.params?.aiSampling, clip.effect?.params?.motionDriver, clip.effect?.params?.lipFlow, clip.effect?.params?.lipReference, clip.effect?.params?.temporalMouth,clip.effect?.params?.portrait3D,clip.effect?.params?.dentition3D,clip.effect?.params?.lowerRender,clip.effect?.params?.actorMotion,clip.effect?.params?.actorTexture])
  const files = refs.map((ref) => ref.f).join('|')
  useEffect(() => (refs.length ? onFaceMeshesChanged(bump) : undefined), [files])
  useEffect(() => {
    if (live) return // 口型按播放头位置分块加载，长片不整条预读
    for (const ref of refs) warmFaceMesh(ref.f, window.desktop.toMediaUrl)
  }, [files, live])
  const spans = faceSpansOf(project, clip.id)
  const missing = missingSpans(clip, spans)
  const broken = refs.filter((ref) => faceMeshLoadState(ref.f) === 'failed')
  const multi = FACE_MULTI_IDS.has(clip.effect?.id ?? '')
  const timeline = live ? project.timelines.find(t => t.clips.some(c => c.id === clip.id)) : undefined
  const selected = String(clip.effect?.params?.audioTrackId ?? '')
  const options = timeline ? lipTracks(timeline, clip) : []
  const source = timeline && lipTrack(timeline, clip, selected)
  const warm = async (): Promise<void> => {
    if (!timeline) return
    const token = ++run.current
    if (preparing) {
      setPreparing(false)
      setProgress('已停止预缓存，已完成的部分仍可预览。')
      return
    }
    setPreparing(true)
    setProgress('正在准备…')
    try {
      const frame = livePlayhead(timeline.id, playheadOf(useEditor.getState(), timeline.id))
      await prepareLipPreview(project, timeline, clip, frame, (done, total) => {
        if (run.current === token) setProgress('已缓存 ' + done + ' / ' + total + ' 帧')
      }, () => run.current !== token)
    } catch (error) {
      if (run.current === token) setProgress(String(error))
    } finally {
      if (run.current === token) setPreparing(false)
    }
  }
  // 多人：一张脸一个引用，帧数按段算（同一段的几张脸帧数一样）
  const frames = multi ? Math.max(0, ...refs.map((ref) => ref.n)) : refs.reduce((sum, ref) => sum + ref.n, 0)
  const lost = multi ? 0 : refs.reduce((sum, ref) => sum + (ref.lost ?? 0), 0)

  let summary: string
  let warn = false
  if (!spans.length) {
    summary = '效果条下面没有人像画面。把效果条拖到人物视频（或照片）上面那条轨，盖住要处理的那段。'
    warn = true
  } else if (broken.length) {
    summary = '⚠ 五官点文件找不到了（工程缓存被清理过？），这段美颜 / 变形不生效。点「重新识别」。'
    warn = true
  } else if (status.busy) {
    summary = live ? '正在定位嘴唇，已识别的部分可以播放和调节。' : '正在逐帧识别五官（每帧 478 个点），识别完就跟着脸走；不用等，可以先调参数。'
  } else if (live && missing.length && (status.error || status.message === '已取消五官识别')) {
    summary = '部分嘴唇还未定位。可点击「识别五官」继续。'
    warn = true
  } else if (missing.length && refs.length) {
    summary = `效果条盖到了还没识别的画面（${missing.length} 段），正在补识别…`
  } else if (missing.length) {
    summary = live ? '首次使用会自动定位嘴唇。调整口型和更换音轨无需重新识别。' : '加上效果后会自动识别五官（每帧 478 个点），识别完美颜 / 变形就跟着脸走。'
  } else if (live) {
    summary = `嘴唇定位完成，可播放、拖动或调整参数。${lost ? '未检测到人脸的画面保持原样。' : ''}`
  } else if (multi) {
    summary = `已识别画面里所有的脸（同时最多 ${refs.length} 张，${frames} 帧），每张脸各自跟着走；中途出现的路人也算在里面。`
  } else {
    const range = refs.length === 1 && refs[0].n > 1 ? `（素材 ${sec(refs[0].t0)} – ${sec(refs[0].t1)}）` : refs.length > 1 ? `（${refs.length} 段素材）` : ''
    summary = `已识别 ${frames} 帧${range}，每帧 478 个点${lost ? `；其中 ${lost} 帧没找到脸，这几帧不做` : ''}。`
  }

  return (
    <div className="prop-group track-panel">
      {timeline && (streaming || adaptive || mode === 'ai' || clip.effect?.params?.drive !== 'manual') ? (
        <>
          <label className="prop-group-title" htmlFor={`lip-track-${clip.id}`}>驱动音轨</label>
          <select className="prop-select" id={`lip-track-${clip.id}`} value={selected}
            onChange={e => useEditor.getState().setEffectParam(clip.id, 'audioTrackId', e.target.value, timeline.id)}>
            <option value="">自动 · {selected ? '优先人声' : source?.name ?? '未找到人声或原声'}</option>
            {selected && !options.some(t => t.id === selected) && <option value={selected}>所选音轨未覆盖这段</option>}
            {options.map(t => {
              const c = timeline.clips.find(s => s.trackId === t.id && s.hasAudio && s.startFrame < clipEndFrame(clip) && clipEndFrame(s) > clip.startFrame)
              return <option key={t.id} value={t.id}>{t.name} · {project.assets.find(a => a.id === c?.assetId)?.name ?? '音频'}{t.muted ? '（静音）' : ''}</option>
            })}
          </select>
          <p className={source ? 'hint' : 'hint hint--warn'}>
            {source ? streaming ? '直接跟随中文人声，无需转录或预缓存。优先用干净的单人配音。动作偏晚时把嘴形延迟调到负值。' : adaptive ? '同源迁移会优先沿用原声对应动作。新配音用本人口型库选段，混合模式只在内唇之间补绘。遇到旧定位漂移请重新识别。'
              : mode === 'ai' ? 'MuseTalk 只补内唇区域。逐帧档建议先缓存。'
              : mode === 'real' ? '同源配音可借用本人嘴形。中英文转录搭配本机 Kokoro 词典估算音素，无词典时跟随声音。'
                : '按声音张合、收圆，适合正面单人。只改嘴形，不改声音，不生成牙齿。' :
              '没有可用的驱动音轨，保留原画面。请检查静音、独听和片段位置，或改用手动模式。'}
          </p>
        </>
      ) : null}
      {timeline && !streaming && (
        <div className="track-actions">
          <button type="button" className="btn" data-lip-flow
            onClick={() => useEditor.getState().setEffectParam(clip.id,'lipFlow',Number(clip.effect?.params?.lipFlow)>0 ? 0 : 1,timeline.id)}>
            {Number(clip.effect?.params?.lipFlow)>0 ? '对比原版动作' : '启用连贯发音'}
          </button>
        </div>
      )}
      {advanced && (
        <>
          {(Number(clip.effect?.params?.portrait3D)>0 || Number(clip.effect?.params?.dentition3D)>0) &&
            <p className="hint">三维下半脸和实测牙冠使用与定位文件匹配的 .kb3d 标定文件。重新定位后请重新标定。</p>}
          {streaming && timeline && <SpeakerStudio key={clip.id} clip={clip.id} timeline={timeline.id}
            current={spans.find(s=>!s.image)?.asset.path} id={String(clip.effect?.params?.speakerId||'')}/>}
          {!streaming && Number(clip.effect?.params?.lowerRender)>0 && <p className="hint">时序渲染使用前后各两帧。更换配音或修改动作后，请重新缓存。</p>}
          {!streaming && Number(clip.effect?.params?.temporalMouth)>0 && <p className="hint">五帧模型按镜头修复内唇纹理。首次使用建议先缓存，逐帧生成更适合快速发音。</p>}
          <p className="hint" data-lip-status>{lipStatus(clip.id)}</p>
          {!streaming && <div className="track-actions">
            <button type="button" className="btn" data-lip-warm disabled={!preparing && (!refs.length || (!source && (adaptive || mode === 'ai' || clip.effect?.params?.drive !== 'manual')))}
              onClick={() => void warm()}>{preparing ? '停止预缓存' : '从播放头缓存最多 20 秒'}</button>
          </div>}
          {!streaming && progress && <p className="hint" data-lip-progress>{progress}</p>}
        </>
      )}
      <div className="prop-group-title">{multi ? '多人识别（所有的脸，每张 478 点）' : '五官识别（478 点）'}</div>
      <p className={`hint${warn ? ' hint--warn' : ''}`} style={{ marginTop: 0 }}>
        {summary}
      </p>
      {status.message ? <p className={`hint${status.error ? ' hint--warn' : ''}`}>{status.message}</p> : null}
      {status.busy && status.progress ? (
        <div className="track-progress" title={`${status.progress.done} / ${status.progress.total}`}>
          <span style={{ width: `${status.progress.total ? Math.round((status.progress.done / status.progress.total) * 100) : 0}%` }} />
        </div>
      ) : null}
      <div className="track-actions">
        {status.busy ? (
          <button type="button" className="btn btn--danger" onClick={() => cancelFaceMesh(clip.id)}>
            取消识别
          </button>
        ) : (
          <button
            type="button"
            className={`btn${missing.length || broken.length ? ' btn--primary' : ''}`}
            disabled={!spans.length}
            onClick={() => void runFaceMesh(clip.id, { force: !missing.length })}
            title="按效果条下面的画面重新逐帧识别五官（不用缓存）"
          >
            {missing.length ? '识别五官' : '重新识别'}
          </button>
        )}
      </div>
    </div>
  )
}
