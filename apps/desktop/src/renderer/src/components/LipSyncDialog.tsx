import { LIVE_LIP_ID, lipTrack, lipTracks } from '@kb/preview-engine'
import type { StudioResult } from '../../../shared/speakerStudio'
import { depthLipDefaults, depthLipOff, matchingSpeaker, modelSize, naturalLipDefaults, newLiveLip, recommendedLipTiming, speakerParams } from '../lib/liveLipDefaults'
import { faceSpansOf } from '../lib/cv/faceMeshJobs'
import { SpeakerChoice } from './SpeakerChoice'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Asset, Clip, Timeline } from '@kb/project-schema'
import { completeAssets } from '../lib/completeAsset'
import { uiAction, uiFail } from '../lib/uiLog'
import { useEditor } from '../store'
import { advanceLipAudio } from '../../../shared/lipSync'
import type { LipSyncAudioPart, LipSyncDownloadProgress, LipSyncEngine, LipSyncProgress, LipSyncRegion, LipSyncStatus } from '../../../shared/lipSync'

/**
 * AI 对口型（时间线上右键视频片段 →「AI 对口型」）：按时间线上和这段画面重叠的配音，把画面里人的嘴重新做一遍。
 * 做好的视频（只有画面）替换这个片段的素材，配音还是原来那条（字幕、逐字时间都在它身上）。可以撤销。
 */
export function LipSyncDialog({ clipId, onClose }: { clipId: string | null; onClose: () => void }) {
  const project = useEditor((state) => state.project)
  const [status, setStatus] = useState<LipSyncStatus | null>(null)
  const [engine, setEngine] = useState<LipSyncEngine|'stream'>('stream')
  const [studio,setStudio]=useState<StudioResult>()
  const [depth,setDepth]=useState<boolean|null>(null)
  const [natural,setNatural]=useState<boolean|null>(null)
  const [recommended,setRecommended]=useState(false)
  const [speakerId,setSpeakerId]=useState<string|null>(null)
  const [trackId,setTrackId]=useState<string|null>(null)
  const [region, setRegion] = useState<LipSyncRegion>('lips')
  const [advanceMs, setAdvanceMs] = useState(0)
  const [texture, setTexture] = useState(true)
  const [picked, setPicked] = useState<Set<string> | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<{ percent: number; message: string } | null>(null)
  const [message, setMessage] = useState('')
  const jobRef = useRef('')

  const found = useMemo(() => {
    if (!clipId) return null
    for (const timeline of project.timelines) {
      const clip = timeline.clips.find((item) => item.id === clipId)
      if (clip) return { timeline, clip, asset: project.assets.find((a) => a.id === clip.assetId) ?? null }
    }
    return null
  }, [clipId, project])

  /** 和这段画面在时间上重叠的声音片段（不含它自己） */
  const voices = useMemo(() => {
    if (!found) return [] as Array<{ clip: Clip; asset: Asset; overlapSec: number }>
    const { timeline, clip } = found
    const vs = clip.startFrame
    const ve = vs + (clip.outFrame - clip.inFrame)
    const fps = Math.max(1, project.fps)
    const out: Array<{ clip: Clip; asset: Asset; overlapSec: number }> = []
    for (const c of (timeline as Timeline).clips) {
      if (c.id === clip.id || !c.hasAudio || c.hasVideo || c.hidden) continue
      const a = project.assets.find((x) => x.id === c.assetId)
      if (!a?.path || (a.kind !== 'audio' && a.kind !== 'video')) continue
      const ov = Math.min(ve, c.startFrame + (c.outFrame - c.inFrame)) - Math.max(vs, c.startFrame)
      if (ov > 0) out.push({ clip: c, asset: a, overlapSec: ov / fps })
    }
    return out.sort((x, y) => y.overlapSec - x.overlapSec)
  }, [found, project])

  useEffect(() => {
    if (!clipId) return
    setMessage('')
    setProgress(null)
    setPicked(null)
    setEngine('stream')
    setSpeakerId(null)
    setNatural(null)
    setDepth(null)
    setRecommended(false)
    setTrackId(null)
    setStudio(undefined)
    let active=true
    void window.desktop.lipStudio({action:'status',source:found?.asset?.path}).then(s=>{if(active)setStudio(s)})
      .catch(()=>{if(active)setMessage('无法读取本地模型，请重试或选用离线生成。')})
    void window.desktop.lipSyncStatus().then(s=>{if(active)setStatus(s)}).catch(()=>{if(active)setStatus(null)})
    const offRun = window.desktop.onLipSyncProgress((p: LipSyncProgress) => {
      if (p.jobId !== jobRef.current) return
      setProgress({ percent: p.total > 0 ? Math.round((p.done / p.total) * 100) : 0, message: p.message })
    })
    const offDl = window.desktop.onLipSyncDownloadProgress((p: LipSyncDownloadProgress) => setProgress({ percent: p.percent, message: p.message }))
    return () => {
      active=false
      offRun()
      offDl()
    }
  }, [clipId,found?.asset?.path])

  if (!clipId || !found || !found.asset) return null
  const { timeline, clip, asset } = found
  const chosen = picked ?? new Set(voices.map((v) => v.clip.id))
  const fps = Math.max(1, project.fps)
  const lenFrames = clip.outFrame - clip.inFrame
  const realtime = engine === 'stream'
  const candidates = realtime ? timeline.clips.filter(c => c.effect?.id===LIVE_LIP_ID &&
    c.startFrame===clip.startFrame && c.outFrame-c.inFrame===lenFrames &&
    faceSpansOf(project,c.id).some(s=>s.asset.id===asset.id)) : []
  const existing = candidates[0]
  const current = existing?.effect?.params
  const tracks = realtime ? lipTracks(timeline,clip) : []
  const audioTrack = trackId ?? String(current?.audioTrackId||'')
  const driver = realtime ? lipTrack(timeline,clip,audioTrack) : undefined
  const person = speakerId ?? (existing ? String(current?.speakerId||'') : matchingSpeaker(studio))
  const keepSettings=current?.lipMode==='stream'&&person===String(current.speakerId||'')
  const useNatural=natural??(!keepSettings||Number(current?.naturalMotion??0)>0)
  const depthAvailable=!!studio?.models.some(m=>m.id===person&&m.sequence&&m.parts&&m.reference&&
    (m.personalized||studio.referenceAvailable)&&studio.articulationAvailable&&studio.occlusionAvailable&&studio.pixelsAvailable)
  const useDepth=useNatural&&depthAvailable&&(depth??(!keepSettings||Number(current?.archMotion??0)>0))
  const suggested=recommendedLipTiming(studio,person)
  const offerTiming=keepSettings&&useNatural&&Object.entries(suggested).some(([k,value])=>current?.[k]!==value)
  const speakerMissing = !!person&&!studio?.models.some(m=>m.id===person)
  const blocked = !studio?.resources?.bytes.stream||speakerMissing||!driver||candidates.length>1
  const applyLive = () => {
    if(!studio||!driver||blocked)return
    const store=useEditor.getState()
    const track=timeline.tracks.find(t=>t.id===(existing??clip).trackId)
    if(!track||track.locked){setMessage('请先解锁视频或特效轨道');return}
    const tuning=useNatural ? naturalLipDefaults : {naturalMotion:0,lipSeal:0,nativeDetail:0,nativePlayback:false}
    const layers=useDepth ? depthLipDefaults : depthLipOff
    // Selecting the depth option in an earlier project may require
    // re-enabling the speaker's native bank. Keep manual timing separate.
    const enableBank:Record<string,number|boolean>=keepSettings&&useDepth&&depth===true ? {
      speakerSequence:true,speakerParts:true,speakerCues:true,speakerOcclusion:true,
      speakerPixels:true,speakerReference:true,useReference:true,
      nativeDetail:Number(current.nativeDetail)||naturalLipDefaults.nativeDetail,
      oralPixels:Number(current.oralPixels)||.85,oralFidelity:Number(current.oralFidelity)||.85,
      facePixels:Number(current.facePixels)||.78
    } : {}
    const params={...newLiveLip,...speakerParams(studio,person),...(useNatural?suggested:{}),...tuning,...layers,audioTrackId:driver.id}
    if(existing){
      // Leave hand-tuned amounts alone when only changing the drive track.
      const patch=keepSettings
        ? {audioTrackId:driver.id,...(natural===null?{}:tuning),
          ...(depth===null&&natural===null?{}:layers),...enableBank,...(offerTiming&&recommended?suggested:{})} : params
      store.setEffectParams(existing.id,patch,'更新实时对口型',timeline.id)
      store.selectClip(existing.id)
    }else{
      store.addEffectToTrack(LIVE_LIP_ID,clip.trackId,clip.startFrame,timeline.id,{durationFrames:lenFrames,params})
      const after=useEditor.getState()
      if(!after.project.timelines.find(t=>t.id===timeline.id)?.clips.some(c=>c.id===after.selectedClipId&&c.effect?.id===LIVE_LIP_ID)){
        setMessage(after.status||'添加特效失败')
        return
      }
    }
    store.setPlayhead(clip.startFrame,timeline.id)
    store.setStatus('实时口型已应用，定位嘴唇后可播放预览。可在效果属性中更换音轨或训练个人模型。')
    void import('../layout/flexLayout').then(({selectPanelTab})=>selectPanelTab('preview'))
    onClose()
  }
  const needModel = engine === 'musetalk' && status && !status.musetalk.installed

  const downloadModel = async (): Promise<void> => {
    setBusy(true)
    setMessage('')
    try {
      const result = await window.desktop.lipSyncDownload()
      setStatus(result.status)
      setMessage(result.message)
    } catch (error) {
      setMessage(uiFail('lipsync', '下载对口型模型失败', error))
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const run = async (): Promise<void> => {
    if (busy||engine==='stream') return
    const vs = clip.startFrame
    const ve = vs + lenFrames
    const audio: LipSyncAudioPart[] = []
    for (const v of voices) {
      if (!chosen.has(v.clip.id)) continue
      const as = v.clip.startFrame
      const ae = as + (v.clip.outFrame - v.clip.inFrame)
      const ov0 = Math.max(vs, as)
      const ov1 = Math.min(ve, ae)
      if (ov1 <= ov0) continue
      audio.push({ path: v.asset.path, startSec: (v.clip.inFrame + (ov0 - as)) / fps, offsetSec: (ov0 - vs) / fps, durationSec: (ov1 - ov0) / fps })
    }
    if (!audio.length) {
      setMessage('没有选配音：先把配音放到时间线上、和这段画面对齐')
      return
    }
    const driveAudio = engine === 'musetalk' ? advanceLipAudio(audio, advanceMs, lenFrames / fps) : audio
    if (!driveAudio.length) {
      setMessage('校时后没有可用配音，请减小偏移量')
      return
    }
    const jobId = `lipsync-${Date.now().toString(36)}`
    jobRef.current = jobId
    setBusy(true)
    setMessage('')
    setProgress({ percent: 0, message: '准备中…' })
    uiAction('lipsync', '开始 AI 对口型', { 引擎: engine, 片段: clip.id, 秒数: Number((lenFrames / fps).toFixed(1)), 配音段数: audio.length, 范围: region })
    try {
      const result = await window.desktop.lipSyncRun({
        jobId,
        engine,
        videoPath: asset.path,
        assetId: asset.id,
        startSec: clip.inFrame / fps,
        durationSec: lenFrames / fps,
        fps,
        audio: driveAudio,
        // 「只换嘴唇」只有 MuseTalk 有（要在生成的脸上再找嘴唇），TBDub 用嘴和下巴
        region: engine === 'tbdub' && region === 'lips' ? 'mouth' : region,
        texture,
        colorMatch: true
      })
      if (!result.ok) {
        setMessage(result.message)
        return
      }
      const raw = await window.desktop.importMediaPaths([result.path], fps)
      const imported = await completeAssets(raw.assets, fps)
      const made = imported[0]
      if (!made) {
        setMessage(`成片出好了但导入失败：${raw.errors[0] ?? result.path}`)
        return
      }
      const store = useEditor.getState()
      store.addAssets([{ ...made, name: `${asset.name.replace(/\.[^.]+$/, '')}-对口型.mp4`, synthesized: 'video' }])
      store.patchClip(clip.id, { assetId: made.id, inFrame: 0, outFrame: Math.min(lenFrames, made.durationFrames || lenFrames), hasAudio: false }, timeline.id)
      store.setStatus(result.message)
      setMessage(`${result.message}。已替换时间线上的片段（可以撤销），原素材还在素材库里`)
    } catch (error) {
      setMessage(uiFail('lipsync', 'AI 对口型失败', error))
    } finally {
      setBusy(false)
      setProgress(null)
      jobRef.current = ''
    }
  }

  return (
    <div className="music-dialog__backdrop" onClick={() => !busy && onClose()}>
      <div className="music-dialog lip-dialog" role="dialog" aria-label="AI 对口型" onClick={(event) => event.stopPropagation()}>
        <header className="music-dialog__head">
          <strong>AI 对口型 · {asset.name}</strong>
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            关闭
          </button>
        </header>
        <label className="music-dialog__field">
          <span>对口型方式</span>
          <select data-lip-engine value={engine} disabled={busy} onChange={event=>{setMessage('');setEngine(event.target.value as LipSyncEngine|'stream')}}>
            <option value="stream">实时预览 · 本人参考优先（默认）</option>
            <option value="musetalk">离线生成 · MuseTalk 1.5</option>
            <option value="latentsync" disabled={!status?.latentsync.ready}>离线生成 · LatentSync 1.6{status?.latentsync.ready?'':' · 未配置'}</option>
            <option value="tbdub" disabled={!status?.tbdub.ready}>离线生成 · TBDub{status?.tbdub.ready?'':' · 未配置'}</option>
          </select>
        </label>
        {realtime ? <>
          <div className="lip-dialog__summary">
            <strong>{existing?'更新现有特效':'添加可编辑特效'} · {(lenFrames / fps).toFixed(1)} 秒</strong>
            <span>保留原片和声音，首次需定位嘴唇。配音有变化时自动跟随。</span>
            {studio?.resources&&<span data-lip-bytes>本地运行模型 {modelSize(studio.resources.runtimeBytes)} · 参考生成 {modelSize(studio.resources.bytes.reference+(studio.resources.bytes.depth??0))}</span>}
          </div>
          <label className="music-dialog__field">
            <span>驱动音轨</span>
            <select data-lip-track value={audioTrack} onChange={e=>setTrackId(e.target.value)}>
              <option value="">自动选择{lipTrack(timeline,clip,'')?' · '+lipTrack(timeline,clip,'')?.name:''}</option>
              {audioTrack&&!tracks.some(t=>t.id===audioTrack)&&<option value={audioTrack}>原音轨已不在此范围</option>}
              {tracks.map(t=>{
                const part=voices.find(v=>v.clip.trackId===t.id)
                const active=!!lipTrack(timeline,clip,t.id)
                return <option key={t.id} value={t.id} disabled={!active}>{t.name} · {part?.asset.name??(t.id===clip.trackId?'视频原声':'声音')}{active?'':'（未启用）'}</option>
              })}
            </select>
          </label>
          {!driver&&<p className="hint hint--warn">请添加与画面重叠的人声，检查音轨静音和独听设置。</p>}
          {studio?<div className="music-dialog__field">
            <label htmlFor="lip-dialog-person">人物模型</label>
            <SpeakerChoice state={studio} id={person} labelId="lip-dialog-person" onChange={id=>{setSpeakerId(id);setDepth(null);setRecommended(false)}}/>
          </div>:!message&&<p className="hint">正在检查本机模型…</p>}
          <label className="music-dialog__field">
            <span>自然发音</span>
            <span><input type="checkbox" data-lip-natural checked={useNatural}
              onChange={e=>{setNatural(e.target.checked);setRecommended(false)}}/> 校准嘴宽、开合和闭唇{person?'，有本人参考时保留真实齿列':''}</span>
          </label>
          {useNatural&&depthAvailable&&<label className="music-dialog__field">
            <span><input type="checkbox" data-lip-depth checked={useDepth}
              onChange={e=>setDepth(e.target.checked)}/> 齿舌分层与下颌跟随</span>
            <small>上牙随头部定位，下牙随下颌开合。参考画面看不清两排牙时自动沿用原口腔画面。</small>
          </label>}
          {offerTiming&&<label className="music-dialog__field">
            <span><input type="checkbox" data-lip-recommended checked={recommended}
              onChange={e=>setRecommended(e.target.checked)}/> 使用推荐节奏</span>
            <small>提前 {-suggested.delayMs} 毫秒，同步调整响应、开合、收圆、闭唇阈值和发音力度。不勾选会保留当前数值。</small>
          </label>}
          {studio&&!studio.resources?.bytes.stream&&<p className="hint hint--warn">缺少实时声音模型，请修复本地模型库或改用离线生成。</p>}
          {candidates.length>1&&<p className="hint hint--warn">画面已有多条口型特效，请在时间线上选择需要修改的那一条。</p>}
        </> : <>
        <p className="hint">按时间线上和这段画面重叠的配音，把人的嘴重新做一遍（{(lenFrames / fps).toFixed(1)} 秒）。做好的视频替换这个片段，配音还是原来那条。</p>
        <div className="music-dialog__field">
          <span>用哪段配音</span>
          {voices.length ? (
            <div>
              {voices.map((v) => (
                <label key={v.clip.id} style={{ display: 'block' }}>
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={chosen.has(v.clip.id)}
                    onChange={(event) => {
                      const next = new Set(chosen)
                      if (event.target.checked) next.add(v.clip.id)
                      else next.delete(v.clip.id)
                      setPicked(next)
                    }}
                  />{' '}
                  {v.asset.name}（重叠 {v.overlapSec.toFixed(1)} 秒）
                </label>
              ))}
            </div>
          ) : (
            <em>时间线上没有和这段画面重叠的配音</em>
          )}
        </div>
        {status && !status.latentsync.ready && !status.tbdub.ready ? (
          <p className="hint">外部备用还没配置：在「API 配置 → AI 对口型」里点「一键配置外部备用」。</p>
        ) : null}
        {engine === 'tbdub' ? (
          <p className="hint">TBDub 每 10 秒画面要几分钟，一段要约 13 GB 内存：先关掉同时在跑的 AI 音乐 / 配音 / 出图 / 本地大模型。</p>
        ) : null}
        {engine !== 'latentsync' ? (
          <label className="music-dialog__field">
            <span>换掉哪一块</span>
            <select
              value={engine === 'tbdub' && region === 'lips' ? 'mouth' : region}
              disabled={busy}
              onChange={(event) => setRegion(event.target.value as LipSyncRegion)}
            >
              {engine === 'musetalk' ? <option value="lips">只换嘴唇（精准，头转动也不会出两层，推荐）</option> : null}
              <option value="mouth">嘴和下巴（两颊留原片）</option>
              <option value="jaw">整个下半张脸（张嘴幅度大时下巴也跟着动）</option>
            </select>
          </label>
        ) : null}
        {engine === 'musetalk' ? (
          <label className="music-dialog__field">
            <span>口型校时（保留原音轨）</span>
            <select value={advanceMs} disabled={busy} onChange={event => setAdvanceMs(Number(event.target.value))}>
              {[-120, -80, -40, 0, 40, 80, 120].map(ms => (
                <option key={ms} value={ms}>{ms === 0 ? '不调整' : `${ms > 0 ? '口型提前' : '口型延后'} ${Math.abs(ms)} 毫秒`}</option>
              ))}
            </select>
          </label>
        ) : null}
        {engine === 'musetalk' ? (
          <label className="music-dialog__field">
            <span>
              <input type="checkbox" checked={texture} disabled={busy} onChange={(event) => setTexture(event.target.checked)} /> 叠回原片的皮肤纹理（生成的皮肤偏光滑）
            </span>
          </label>
        ) : null}
        {needModel ? <p className="hint hint--warn">MuseTalk 模型还没下载（约 1 GB，只下一次）。</p> : null}
        {progress ? (
          <>
            <div className="track-progress" title={progress.message}>
              <span style={{ width: `${progress.percent}%` }} />
            </div>
            <p className="hint">{progress.message}</p>
          </>
        ) : null}
        </>}
        {message ? <p className="hint">{message}</p> : null}
        <p className="hint">改真人嘴型属于深度合成：只给本人或拿到授权的人用，发布时按平台规定标注「AI 生成」。</p>
        <footer className="music-dialog__foot">
          {busy && jobRef.current ? (
            <button type="button" className="btn" onClick={() => void window.desktop.lipSyncCancel(jobRef.current)}>
              停止
            </button>
          ) : null}
          {realtime ? (
            <button type="button" data-lip-apply className="btn btn--primary" disabled={blocked} onClick={applyLive}>
              {existing?'更新并预览':'添加特效并预览'}
            </button>
          ) : needModel ? (
            <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void downloadModel()}>
              {busy ? '下载中…' : '下载模型'}
            </button>
          ) : (
            <button type="button" className="btn btn--primary" disabled={busy || !voices.length} onClick={() => void run()}>
              {busy ? '正在对口型…' : '开始对口型'}
            </button>
          )}
        </footer>
      </div>
    </div>
  )
}
