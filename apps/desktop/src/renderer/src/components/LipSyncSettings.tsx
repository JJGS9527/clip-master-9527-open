import { useEffect, useState, type ReactElement } from 'react'
import {
  LATENTSYNC_LINKS,
  LATENTSYNC_SETUP,
  MUSETALK_BYTES,
  TBDUB_LINKS,
  TBDUB_SETUP,
  TBDUB_WEIGHT_BYTES,
  type LipSyncDownloadProgress,
  type LipSyncSetupProgress,
  type LipSyncSetupTarget,
  type LipSyncStatus
} from '../../../shared/lipSync'
import type { StudioResult } from '../../../shared/speakerStudio'
import { modelSize, trainingHint } from '../lib/liveLipDefaults'
import { uiAction, uiFail } from '../lib/uiLog'

const gb = (bytes: number): string => `${(bytes / 1e9).toFixed(1)} GB`
const LATENT_BYTES = LATENTSYNC_SETUP.engine.bytes + LATENTSYNC_SETUP.model.bytes
const TBDUB_BYTES = TBDUB_WEIGHT_BYTES + TBDUB_SETUP.envDownloadBytes

/**
 * 「API 配置 → AI 对口型 → 引擎配置」最上面那块：
 * - 内置 MuseTalk 模型下载（第一次用时下，约 1 GB）；
 * - 两个外部备用（LatentSync 默认、TBDub）的状态和「一键配置外部备用」：勾要装的、看清大小和许可后点开始，
 *   主进程按顺序下载、解压、装运行环境（lipSync/externalSetup.ts），装到默认位置，不用改下面的路径。
 */
export function LipSyncSettings(): ReactElement {
  const [live,setLive]=useState<StudioResult>()
  const [status, setStatus] = useState<LipSyncStatus | null>(null)
  const [progress, setProgress] = useState<LipSyncDownloadProgress | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [planOpen, setPlanOpen] = useState(false)
  const [pick, setPick] = useState<Record<LipSyncSetupTarget, boolean>>({ latentsync: true, tbdub: false })
  const [setupBusy, setSetupBusy] = useState(false)
  const [setupProgress, setSetupProgress] = useState<LipSyncSetupProgress | null>(null)
  const [setupMessage, setSetupMessage] = useState('')

  const refresh = async (): Promise<void> => {
    try {
      const st = await window.desktop.lipSyncStatus()
      setStatus(st)
      // 窗口关了再打开时还在装：勾选框按正在装的那个显示（进度接着走 onLipSyncSetupProgress）
      const running = st.setup.running
      if (running) {
        setSetupBusy(true)
        setPick((cur) => ({ ...cur, [running]: true }))
      }
    } catch (error) {
      setMessage(uiFail('lipsync', '读对口型状态失败', error))
    }
  }

  useEffect(() => {
    void refresh()
    void window.desktop.lipStudio({action:'status'}).then(setLive).catch(()=>setMessage('实时模型检查失败'))
    const offDl = window.desktop.onLipSyncDownloadProgress((p) => setProgress(p))
    const offSetup = window.desktop.onLipSyncSetupProgress((p) => {
      setSetupBusy(p.phase !== 'error')
      setSetupProgress(p)
    })
    return () => {
      offDl()
      offSetup()
    }
  }, [])

  useEffect(() => {
    if(!live?.busy)return
    const timer=setTimeout(()=>void window.desktop.lipStudio({action:'status'}).then(setLive).catch(()=>setMessage('实时模型检查失败')),1000)
    return ()=>clearTimeout(timer)
  },[live])

  const download = async (): Promise<void> => {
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

  const openPlan = (): void => {
    // 默认勾 LatentSync（外部默认项）；已经能用的不勾（要修复的话自己勾上再装一遍）
    setPick({ latentsync: !status?.latentsync.ready, tbdub: Boolean(status?.latentsync.ready && !status?.tbdub.ready) })
    setSetupMessage('')
    setPlanOpen(true)
  }

  const startSetup = async (): Promise<void> => {
    const targets = (['latentsync', 'tbdub'] as const).filter((t) => pick[t])
    if (!targets.length) return
    setSetupBusy(true)
    setSetupMessage('')
    setSetupProgress(null)
    uiAction('lipsync', '一键配置外部备用', { 装: targets })
    try {
      const result = await window.desktop.lipSyncSetup([...targets])
      setStatus(result.status)
      setSetupMessage(result.message)
      if (result.ok) setPlanOpen(false)
    } catch (error) {
      setSetupMessage(uiFail('lipsync', '一键配置外部备用失败', error))
    } finally {
      setSetupBusy(false)
      setSetupProgress(null)
    }
  }

  const mt = status?.musetalk
  const ls = status?.latentsync
  const tb = status?.tbdub
  const machine = status?.machine
  const downloading = busy || Boolean(mt?.downloading)
  const picked = pick.latentsync || pick.tbdub

  return (
    <div className="api-dialog__defaults">
      <div className="api-dialog__defaults-title">默认 · 实时对口型</div>
      {live?.resources&&<>
        <p className={live.resources.bytes.stream?'hint':'hint hint--warn'} data-live-model-size>
          {live.resources.bytes.stream?'本地运行':'缺少声音模型'} · 共 {modelSize(live.resources.modelBytes)}（预览 {modelSize(live.resources.runtimeBytes)}，个人适配 {modelSize(live.resources.trainingBytes)}）
        </p>
        <p className="hint">本人参考生成 {modelSize(live.resources.bytes.reference)} · 内置角色 {live.models.filter(m=>m.builtin).length} 个，个人模型 {live.models.filter(m=>!m.builtin).length} 个，共 {modelSize(live.models.reduce((total,m)=>total+(m.bytes??0),0))}。用户训练的个人模型仅保存在本机。</p>
        {Object.values(live.resources.bytes).some(n=>!n)&&<p className="hint hint--warn">本地模型不完整，部分口型功能不可用。</p>}
      </>}
      <p className="hint">右键视频选择「AI 对口型」，在效果属性中选择「训练个人模型」。预览和导出已有模型无需下载训练环境。</p>
      {live?.environment&&<p className="hint" data-training-environment>{live.busy?live.message+' · '+live.progress+'%':trainingHint(live.environment)}</p>}
      <div className="api-dialog__defaults-title">离线生成 · MuseTalk 1.5</div>
      {mt ? (
        <>
          <p className={`hint${mt.installed ? '' : ' hint--warn'}`}>
            {mt.installed
              ? `模型已就绪：${mt.dir}${mt.provider ? `（上次推理用的是${mt.provider === 'dml' ? '显卡' : ' CPU'}）` : ''}`
              : `模型还没下载（约 ${Math.round(MUSETALK_BYTES / 1048576)} MB，仅离线使用 MuseTalk 时需要）`}
          </p>
          {!mt.installed || downloading ? (
            <div className="api-dialog__fields">
              {downloading && progress ? (
                <>
                  <div className="track-progress" title={progress.message}>
                    <span style={{ width: `${progress.percent}%` }} />
                  </div>
                  <p className="hint">{progress.message}</p>
                </>
              ) : null}
              <span>
                <button type="button" className="btn" disabled={downloading} onClick={() => void download()}>
                  {downloading ? '下载中…' : '下载 MuseTalk 模型'}
                </button>{' '}
                {downloading ? (
                  <button type="button" className="btn" onClick={() => void window.desktop.lipSyncDownloadCancel()}>
                    停止（下次接着下）
                  </button>
                ) : null}
              </span>
            </div>
          ) : null}
          <p className="api-dialog__catalog-note">
            模型来自 Hugging Face 的 nextgenomni/ngo-media-assets（MuseTalk 1.5 UNet、sd-vae-ft-mse、whisper-tiny，MIT），国内走 hf-mirror，按字节只取要的文件、逐个核对 sha256。
            找脸和五官点用软件自带的模型。改真人嘴型属于深度合成，发布时请按平台规定标注「AI 生成」，只给本人或拿到授权的人用。
          </p>
        </>
      ) : (
        <p className="hint">正在检查…</p>
      )}

      <div className="api-dialog__defaults-title">外部备用（画质更好、慢几十倍，要 N 卡）</div>
      {ls ? <p className={`hint${ls.ready ? '' : ' hint--warn'}`}>LatentSync 1.6（外部默认）：{ls.message}</p> : null}
      {tb ? <p className={`hint${tb.ready ? '' : ' hint--warn'}`}>TBDub 学生版：{tb.message}</p> : null}
      {machine && !machine.nvidia ? <p className="hint hint--warn">这台电脑没检测到 NVIDIA 显卡：两个外部备用都要 N 卡，用不了，请用内置的 MuseTalk。</p> : null}
      <span>
        <button type="button" className="btn btn--primary" disabled={setupBusy || !status} onClick={openPlan}>
          一键配置外部备用
        </button>{' '}
        <button type="button" className="btn" disabled={setupBusy} onClick={() => void refresh()}>
          重新检查
        </button>
      </span>

      {planOpen || setupBusy ? (
        <div className="api-dialog__fields">
          <label style={{ display: 'block' }}>
            <input type="checkbox" checked={pick.latentsync} disabled={setupBusy} onChange={(e) => setPick({ ...pick, latentsync: e.target.checked })} />{' '}
            <strong>LatentSync 1.6（外部默认）</strong>{ls?.ready ? ' · 已可用' : ''}：下载约 {gb(LATENT_BYTES)}（{LATENTSYNC_SETUP.engine.label} + 模型；没有 CUDA 12 运行库时另下约 0.8 GB），要约 10 GB 显存，生成时间约为视频时长的 45 倍。
          </label>
          <p className="api-dialog__catalog-note">
            来源：GitHub 0xShug0/audio.cpp 官方发布包、Hugging Face audio-cpp/LatentSync-1.6-GGUF（国内走 hf-mirror），逐个核对 sha256。许可：代码 Apache-2.0、权重
            OpenRAIL++-M（可商用，禁止用来造谣、诽谤、骚扰等）；<strong>模型包里打包的 InsightFace 找脸权重只许非商用研究</strong>，勾选即表示由你自己下载并负责合规使用，商用请自行向
            InsightFace 取得授权。
          </p>
          <label style={{ display: 'block' }}>
            <input type="checkbox" checked={pick.tbdub} disabled={setupBusy} onChange={(e) => setPick({ ...pick, tbdub: e.target.checked })} />{' '}
            <strong>TBDub 学生版</strong>{tb?.ready ? ' · 已可用' : ''}：下载约 {gb(TBDUB_BYTES)}（模型 {gb(TBDUB_WEIGHT_BYTES)} + Python / PyTorch 运行环境约 {gb(TBDUB_SETUP.envDownloadBytes)}），装完占约{' '}
            {gb(TBDUB_WEIGHT_BYTES + TBDUB_SETUP.envDiskBytes)}；要 N 卡（12 GB 显存可用）和 32 GB 内存，每 10 秒画面要几分钟。装到 {tb?.root || '默认位置'}。
          </label>
          {pick.tbdub && machine && machine.totalMemGiB < 30 ? (
            <p className="hint hint--warn">这台电脑内存 {machine.totalMemGiB} GB：TBDub 一段要约 13 GB，基本跑不动，建议只装 LatentSync。</p>
          ) : null}
          <p className="api-dialog__catalog-note">
            来源：GitHub TaoLiveAIGC/TBDub（钉死提交）、hiroki-abe-58/ComfyUI-TBDub（Windows 补丁）、Hugging Face 的 TBDub / Wan2.2 VAE / HuBERT 权重、MediaPipe 人脸关键点，
            Python 由 uv 装，PyTorch 安装包从 PyTorch 官方源 / 阿里云镜像分块下载，其余依赖走清华 / 阿里云镜像（不行再走官方 PyPI），都核对 sha256。许可：TBDub 代码和权重 Apache-2.0，Wan2.2 VAE、HuBERT、MediaPipe 也是 Apache-2.0。
          </p>
          {setupProgress ? (
            <>
              <div className="track-progress" title={setupProgress.message}>
                <span style={setupProgress.total > 0 ? { width: `${setupProgress.percent}%` } : { width: '100%', opacity: 0.35 }} />
              </div>
              <p className="hint">
                {setupProgress.target === 'tbdub' ? 'TBDub' : 'LatentSync'}
                {setupProgress.steps ? ` · 第 ${setupProgress.step} / ${setupProgress.steps} 步` : ''}：{setupProgress.message}
              </p>
            </>
          ) : setupBusy ? (
            <p className="hint">准备中…</p>
          ) : null}
          <span>
            {setupBusy ? (
              <button type="button" className="btn" onClick={() => void window.desktop.lipSyncSetupCancel()}>
                停止（下次接着装）
              </button>
            ) : (
              <>
                <button type="button" className="btn btn--primary" disabled={!picked || machine?.nvidia === false} onClick={() => void startSetup()}>
                  开始配置
                </button>{' '}
                <button type="button" className="btn" onClick={() => setPlanOpen(false)}>
                  收起
                </button>{' '}
                <button type="button" className="btn" onClick={() => void window.desktop.openExternal(LATENTSYNC_LINKS.model)}>
                  LatentSync 模型页
                </button>{' '}
                <button type="button" className="btn" onClick={() => void window.desktop.openExternal(TBDUB_LINKS.code)}>
                  TBDub 项目页
                </button>
              </>
            )}
          </span>
        </div>
      ) : null}
      {setupMessage ? (
        <p className="hint">{setupMessage}</p>
      ) : !setupBusy && status?.setup.last ? (
        <p className={`hint${status.setup.last.ok ? '' : ' hint--warn'}`}>上次一键配置：{status.setup.last.message}</p>
      ) : null}
      <p className="api-dialog__catalog-note">
        也可以自己装：LatentSync 要 {LATENTSYNC_LINKS.engineAsset} 和 {LATENTSYNC_LINKS.modelFile}，填到下面两个路径；TBDub 的运行环境目录要有 venv、TBDub、ComfyUI-TBDub、checkpoints
        和 ready.json（按一键配置的布局）。
      </p>
      {message ? <p className="hint">{message}</p> : null}
    </div>
  )
}
