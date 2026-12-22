import { useEffect, useMemo, useRef, useState } from 'react'
import {
  SFX_FAMILY_MODEL,
  SFX_FAMILY_ORDER,
  SFX_FAMILY_SPECS,
  clampSfxSeconds,
  sfxFamilyOfModel,
  type SfxFamily
} from '../../../shared/sfxAudio'
import {
  formatDownloadBytes,
  isDownloadableLocalModel,
  type LocalModelDownloadProgress
} from '../../../shared/localModelPacks'
import type { ApiModelInfo } from '../../../shared/apiSettings'
import { useMusic } from '../store/musicStore'
import { useSfx } from '../store/sfxStore'
import { playheadOf, useEditor } from '../store'
import { findSfxEntry, placeSfx } from '../lib/sfxPlace'
import { droppedFilePaths } from '../lib/dnd'
import { uiAction, uiFail } from '../lib/uiLog'
import { MusicGenerationTimer } from './MusicGenerationTimer'

/**
 * AI 音效生成页。
 *
 * 和音乐生成页共用同一个窗口、同一台本地引擎（audio.cpp，主进程里是**串行队列**），
 * 所以放在一起 —— 用户才看得出「这两件事不能同时跑」。
 *
 * 表单**按模型家族变形**：三个家族认的参数不一样（步数 / CFG / 负向提示 / 视频条件
 * 各有各的支持情况），界面直接读 `SFX_FAMILY_SPECS` 决定显示什么。
 * 这样不会出现「界面上能填、引擎压根不认」—— 引擎对未知 request-option 是整次拒绝的。
 *
 * 布局和类名沿用音乐生成页（.msc-gen / .msc-gen__left / .msc-field …），
 * 只有音效独有的几处才加 .sfx-gen__* —— 两页并排放在同一个窗口里，长得不一样才是问题。
 */

function progressText(progress: LocalModelDownloadProgress): string {
  if (progress.phase === 'extract') return progress.message || '解压中…'
  if (progress.total > 0) {
    return `${progress.percent}% · ${formatDownloadBytes(progress.received)} / ${formatDownloadBytes(progress.total)}`
  }
  return progress.message || '下载中…'
}

/** 各家族的下载体积说明。没实测过的写约数，不编精确值 */
const FAMILY_NOTE: Record<SfxFamily, string> = {
  stable_audio: '约 1 GB · 短音效首选，最快',
  controlfoley: '约 1.5 GB · 能跟着视频配音，慢一些',
  midashenglm_gen: '约 2 GB · 结构化标签，一次出混合音频'
}

function RecentSfx() {
  const items = useSfx((s) => s.items)
  const preview = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState('')
  const [placing, setPlacing] = useState(false)
  const [status, setStatus] = useState('')
  useEffect(() => () => {
    preview.current?.pause()
    preview.current = null
  }, [])
  if (!items.length) return null
  const listen = (id: string, path: string): void => {
    preview.current?.pause()
    preview.current = null
    setStatus('')
    setPlaying('')
    if (playing === id) return
    useMusic.getState().pause()
    const audio = new Audio(window.desktop.toMediaUrl(path))
    preview.current = audio
    audio.volume = useSfx.getState().previewVolume
    audio.onended = () => { if (preview.current === audio) setPlaying('') }
    audio.onerror = () => {
      if (preview.current !== audio) return
      setPlaying('')
      setStatus('试听失败，请检查音效文件是否还在')
    }
    setPlaying(id)
    void audio.play().catch(() => {
      if (preview.current === audio) {
        setPlaying('')
        setStatus('无法播放该音效，请检查文件')
      }
    })
  }
  const place = async (id: string): Promise<void> => {
    const entry = findSfxEntry(id)
    if (!entry || placing) return
    setPlacing(true)
    try {
      const result = await placeSfx(entry, { startFrame: playheadOf(useEditor.getState()), volume: useSfx.getState().previewVolume })
      setStatus(result.message)
    } catch (error) {
      setStatus(uiFail('sfx', '音效放入失败', error))
    } finally {
      setPlacing(false)
    }
  }
  return (
    <div className="msc-recent">
      <b>最近生成</b>
      {items.slice(0, 3).map((entry) => (
        <div key={entry.id}>
          <span title={entry.prompt || entry.name}>{entry.name}</span>
          <em>{entry.durationSec.toFixed(1)} 秒</em>
          <button type="button" className="btn btn--mini" onClick={() => listen(entry.id, entry.path)}>{playing === entry.id ? '停止' : '试听'}</button>
          <button type="button" className="btn btn--mini" disabled={placing} onClick={() => void place(entry.id)}>放到时间线</button>
        </div>
      ))}
      {status && <p role="status">{status}</p>}
    </div>
  )
}

export function SfxGenerateView() {
  const form = useMusic((s) => s.sfxForm)
  const setForm = useMusic((s) => s.setSfxForm)
  const busy = useMusic((s) => s.sfxBusy)
  const message = useMusic((s) => s.sfxMessage)
  const generate = useMusic((s) => s.generateSfx)
  const musicBusy = useMusic((s) => s.localMusicBusy)
  const customCount = useSfx((s) => s.items.length)
  const assets = useEditor((s) => s.project.assets)
  /** 工程里的视频素材（ControlFoley 按画面配音时从这里挑） */
  const videoAssets = useMemo(() => assets.filter((asset) => asset.kind === 'video'), [assets])

  const [models, setModels] = useState<ApiModelInfo[]>([])
  const [modelNote, setModelNote] = useState('正在读取音效模型…')
  const [downloadingId, setDownloadingId] = useState('')
  const [progress, setProgress] = useState<Record<string, LocalModelDownloadProgress>>({})

  /**
   * 换模型时把参数拉回该家族的默认值。
   *
   * 不拉的话会留着上一个家族的数值：从 ControlFoley（默认 25 步）切到 Stable Audio
   * （默认 8 步）还留着 25，白等三倍时间；反过来从 8 切到 ControlFoley
   * 则会因为步数太少出一段噪音。
   */
  const pickModel = (modelId: string): void => {
    const next = sfxFamilyOfModel(modelId)
    if (!next) {
      setForm({ modelId })
      return
    }
    const spec = SFX_FAMILY_SPECS[next]
    const current = useMusic.getState().sfxForm
    setForm({
      modelId,
      durationSec: clampSfxSeconds(spec, current.durationSec),
      steps: spec.steps.default,
      guidance: spec.guidance.default,
      // 不支持视频条件的家族要清掉路径，否则切回来会带着一个早就不相关的文件
      videoPath: spec.video ? current.videoPath : ''
    })
  }

  /** 只要音效模型。`kind === 'sfx'` 是 shared 里统一归类的结果，音乐模型不会混进来 */
  const applyModels = (list: ApiModelInfo[]): void => {
    setModels(list)
    const sfx = list.filter((item) => item.kind === 'sfx')
    const installed = sfx.filter((item) => item.ownedBy === 'installed')
    setModelNote(
      installed.length
        ? `已装 ${installed.length} 个`
        : '还没装音效模型，先在下面下一个'
    )
    /**
     * 自动选一个：优先已安装的，其次列表里第一个。
     * 不自动选的话用户点「生成音效」只会得到一句「先选模型」，而下拉里明明只有一个选项。
     */
    const current = useMusic.getState().sfxForm.modelId
    if (!sfx.some((item) => item.id === current) || (installed.length && !installed.some((item) => item.id === current))) {
      const pick = installed.find((item) => sfxFamilyOfModel(item.id) === sfxFamilyOfModel(current)) ?? installed[0] ?? sfx[0]
      if (pick) pickModel(pick.id)
    }
  }

  useEffect(() => {
    let alive = true
    void window.desktop
      .listApiModels('yue')
      .then((result) => {
        if (alive) applyModels(result.models ?? [])
      })
      .catch((error: unknown) => {
        if (alive) setModelNote(uiFail('sfx', '读取音效模型列表失败', error))
      })
    return () => {
      alive = false
    }
    // applyModels / pickModel 只读 store 现值和 setState，不需要进依赖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    return window.desktop.onLocalModelDownload((item) => {
      setProgress((prev) => ({ ...prev, [item.modelId]: item }))
    })
  }, [])

  const sfxModels = useMemo(() => models.filter((item) => item.kind === 'sfx'), [models])
  const installedIds = useMemo(
    () => new Set(models.filter((item) => item.ownedBy === 'installed').map((item) => item.id)),
    [models]
  )

  const family = sfxFamilyOfModel(form.modelId)
  const spec = family ? SFX_FAMILY_SPECS[family] : null
  const seconds = spec ? clampSfxSeconds(spec, form.durationSec) : form.durationSec

  const download = async (modelId: string, label: string): Promise<void> => {
    if (downloadingId) return
    setDownloadingId(modelId)
    setModelNote(`开始下载 ${label}…`)
    uiAction('sfx', '从音效生成页下载模型', { modelId })
    try {
      const result = await window.desktop.downloadLocalModel('yue', modelId)
      if (result.models?.length) applyModels(result.models)
      setModelNote(result.message || (result.ok ? `${label} 下载完成` : `${label} 下载失败`))
      if (!result.ok) uiFail('sfx', '音效模型下载未成功', undefined, { modelId, message: result.message })
    } catch (error) {
      setModelNote(uiFail('sfx', '音效模型下载异常', error, { modelId }))
    } finally {
      setDownloadingId('')
      setProgress((prev) => {
        const next = { ...prev }
        delete next[modelId]
        return next
      })
    }
  }

  const problem = musicBusy ? '本地音乐正在生成，请稍候'
    : !spec ? '请先选择音效模型'
    : !installedIds.has(form.modelId) ? '请先下载所选音效模型，或刷新模型列表'
    : !form.prompt.trim() ? '请填写音效描述'
    : spec.steps.supported && (form.steps < spec.steps.min || form.steps > spec.steps.max) ? `步数范围 ${spec.steps.min}–${spec.steps.max}`
    : spec.guidance.supported && (form.guidance < spec.guidance.min || form.guidance > spec.guidance.max) ? `贴合提示词范围 ${spec.guidance.min}–${spec.guidance.max}` : ''
  const blocked = busy || Boolean(problem)

  return (
    <div className="msc-gen sfx-gen">
      <div className="msc-gen__left">
        <label className="msc-gen__field msc-gen__field--grow">
          <span>
            音效描述
            <em>英文效果最好：物体 + 动作 + 距离 / 材质</em>
          </span>
          <textarea
            value={form.prompt}
            spellCheck={false}
            placeholder="footsteps on gravel, close perspective, crisp natural stone texture"
            onChange={(event) => setForm({ prompt: event.target.value })}
          />
        </label>
        {spec ? <p className="msc-gen__note">{spec.hint}</p> : null}
        {spec?.negativePrompt ? (
          <label className="msc-gen__field msc-gen__field--half">
            <span>
              不要出现
              <em>可留空</em>
            </span>
            <textarea
              value={form.negativePrompt}
              spellCheck={false}
              placeholder="music, speech, long reverb tail"
              onChange={(event) => setForm({ negativePrompt: event.target.value })}
            />
          </label>
        ) : null}
        <RecentSfx />
      </div>

      <div className="msc-gen__right">
        <div className="msc-gen__setup">
          <div className="msc-pane__title">模型与参数</div>

          <label className="msc-field">
            <span>音效模型</span>
            <select value={form.modelId} onChange={(event) => pickModel(event.target.value)}>
              <option value="">（未选择）</option>
              {sfxModels.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.name}
                  {installedIds.has(model.id) ? '' : '（未下载）'}
                </option>
              ))}
            </select>
          </label>
          <div className="msc-model-note">
            <span>{modelNote}</span>
            <button type="button" className="btn btn--mini" disabled={Boolean(downloadingId)} onClick={() => {
              void window.desktop.listApiModels('yue').then((r) => applyModels(r.models)).catch((error) => setModelNote(uiFail('sfx', '刷新失败', error)))
            }}>刷新</button>
            {spec && <button type="button" className="btn btn--mini" title="恢复时长、步数、贴合提示词和种子，保留描述与视频" onClick={() =>
              setForm({ durationSec: spec.defaultSeconds, steps: spec.steps.default, guidance: spec.guidance.default, seed: 0 })
            }>恢复默认</button>}
          </div>

          <label className="msc-field">
            <span>时长</span>
            <div className="msc-field__pair">
              <input
                type="number"
                min={0.5}
                max={spec?.maxSeconds ?? 30}
                step={0.5}
                value={seconds}
                disabled={!spec}
                onChange={(event) => setForm({ durationSec: Number(event.target.value) })}
              />
              <em>秒{spec ? `（≤${spec.maxSeconds}）` : ''}</em>
            </div>
          </label>

          {/* 步数 / CFG 只在这个家族真的支持时才出现 —— 见文件头的说明 */}
          {spec?.steps.supported ? (
            <label className="msc-field">
              <span>细化步数</span>
              <div className="msc-field__pair">
                <input
                  type="number"
                  min={spec.steps.min}
                  max={spec.steps.max}
                  step={1}
                  value={form.steps}
                  onChange={(event) => setForm({ steps: Math.round(Number(event.target.value) || 0) })}
                />
                <em>默认 {spec.steps.default}</em>
              </div>
            </label>
          ) : null}

          {spec?.guidance.supported ? (
            <label className="msc-field">
              <span>贴合提示词</span>
              <div className="msc-field__pair">
                <input
                  type="number"
                  min={spec.guidance.min}
                  max={spec.guidance.max}
                  step={0.1}
                  value={form.guidance}
                  onChange={(event) => setForm({ guidance: Number(event.target.value) })}
                />
                <em>默认 {spec.guidance.default}</em>
              </div>
            </label>
          ) : null}

          <label className="msc-field">
            <span>种子</span>
            <div className="msc-field__pair">
              <input
                type="number"
                min={0}
                value={form.seed}
                onChange={(event) =>
                  setForm({ seed: Math.max(0, Math.floor(Number(event.target.value) || 0)) })
                }
              />
              <em>0 = 随机</em>
            </div>
          </label>

          {spec?.video ? (
            <>
              <div className="msc-pane__title">跟着画面生成</div>
              <p className="msc-gen__note">可留空。给一段视频，生成的声音会对上画面里的动作。</p>
              {/*
                从**工程里已有的视频素材**里选，而不是再开一个文件对话框：
                按画面配音的场景几乎一定是「给我正在剪的这段配」，素材库里就是那些片子。
                下面的输入框保留，用来粘贴路径或把文件直接拖进来。
              */}
              <label className="msc-field">
                <span>工程素材</span>
                <select
                  value={videoAssets.some((asset) => asset.path === form.videoPath) ? form.videoPath : ''}
                  onChange={(event) => setForm({ videoPath: event.target.value })}
                >
                  <option value="">（不使用）</option>
                  {videoAssets.map((asset) => (
                    <option key={asset.id} value={asset.path}>
                      {asset.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="sfx-gen__videorow">
                <input
                  className="sfx-gen__videopath"
                  value={form.videoPath}
                  placeholder="也可以粘贴路径，或把视频拖到这里"
                  onChange={(event) => setForm({ videoPath: event.target.value })}
                  onDragOver={(event) => {
                    event.preventDefault()
                    event.dataTransfer.dropEffect = 'copy'
                  }}
                  onDrop={(event) => {
                    const paths = droppedFilePaths(event.dataTransfer)
                    if (!paths.length) return
                    event.preventDefault()
                    setForm({ videoPath: paths[0] })
                  }}
                />
                {form.videoPath ? (
                  <button type="button" className="btn" onClick={() => setForm({ videoPath: '' })}>
                    清除
                  </button>
                ) : null}
              </div>
            </>
          ) : null}

          <div className="msc-pane__title">模型下载</div>
          <div className="msc-dl">
            {SFX_FAMILY_ORDER.map((key) => {
              const modelId = SFX_FAMILY_MODEL[key]
              const label = SFX_FAMILY_SPECS[key].label
              const done = [...installedIds].some((id) => sfxFamilyOfModel(id) === key)
              const live = progress[modelId]
              const running = downloadingId === modelId
              const downloadable = isDownloadableLocalModel('yue', modelId)
              return (
                <div key={modelId} className="msc-dl__row">
                  <div className="msc-dl__text">
                    <strong>{label}</strong>
                    <em>{running && live ? progressText(live) : FAMILY_NOTE[key]}</em>
                  </div>
                  {done ? (
                    <span className="msc-dl__done" title="模型目录里已经有这个文件">
                      已安装
                    </span>
                  ) : downloadable ? (
                    <button
                      type="button"
                      className="btn"
                      disabled={Boolean(downloadingId)}
                      title="下载到「API 配置 → audio.cpp」设置的模型目录"
                      onClick={() => void download(modelId, label)}
                    >
                      {running ? '下载中…' : '下载'}
                    </button>
                  ) : (
                    <span className="msc-dl__done" title="这个模型没有配下载源，需要手动放进模型目录">
                      需手动
                    </span>
                  )}
                  {running && live && live.total > 0 ? (
                    <div className="msc-dl__bar" style={{ width: `${Math.min(100, live.percent)}%` }} />
                  ) : null}
                </div>
              )
            })}
          </div>
        </div>
        <div className="msc-actions">
          <div className="msc-gen__run">
            <button
              type="button"
              className="btn btn--primary"
              disabled={blocked}
              title={problem || '生成后自动出现在「音效」窗口的「自定义音效」分类里'}
              onClick={() => void generate()}
            >
              {busy ? <MusicGenerationTimer sfx /> : '生成音效'}
            </button>
            <span className="sfx-gen__count">自定义音效 {customCount} 条</span>
          </div>
          {!busy && problem && <p className="msc-gen__note">{problem}</p>}
          {message ? <p className="msc-gen__msg">{message}</p> : null}
        </div>
      </div>
    </div>
  )
}
