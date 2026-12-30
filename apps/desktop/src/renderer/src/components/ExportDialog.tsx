import { writePublishCopy } from '../publish/publishAi'
import type { ExportCopy } from '../../../shared/accountDesk'
import { getTimeline, type Project } from '@kb/project-schema'
import {
  AUDIO_BITRATES,
  AUDIO_CODECS,
  AUDIO_SAMPLE_RATES,
  CONTAINERS,
  FPS_PRESETS,
  LOUDNESS_PRESETS,
  RATE_MODES,
  RESOLUTION_PRESETS,
  SCALE_MODES,
  SPEED_PRESETS,
  VIDEO_BITRATES,
  VIDEO_CODECS,
  defaultExportSettings,
  reconcileSettings,
  videoCodecInfo,
  supportsFullChroma,
  type ExportContainer,
  type ExportSettings
} from '@kb/export-ffmpeg'
import { useEffect, useMemo, useState } from 'react'
import type { CoverFormat } from '../../../shared/coverFile'
import { useEditor } from '../store'
import { COVER_VARIANT_RATIOS, hasVisibleCoverContent, useCover } from '../store/coverStore'
import { coverHasAnimation } from '../lib/coverDraw'
import { requestExportCancel, useExportRender } from '../lib/exportRender'
import { planTailTrim } from '../lib/audioTail'
import { uiAction, uiFail, uiWarn } from '../lib/uiLog'
import type { ExportDirInfo, ExportDirSource } from '../../../shared/exportDir'

const DIR_SOURCE_LABEL: Record<ExportDirSource, string> = {
  default: '默认（程序目录）',
  custom: '自定义',
  fallback: '临时改用'
}

export type { ExportSettings }

/**
 * 两条导出路径。
 *
 * - `composite`：逐帧渲染。画面由预览引擎一帧一帧画出来再编码，
 *   所以效果、动效、贴纸、转场、字幕、多轨叠加、变换与关键帧、变速全都在成品里，
 *   音频也走完整的混音（多轨、音量包络、淡入淡出、声像、移调）。慢，但正确。
 * - `fast`：FFmpeg 直接拼素材文件。只有主视频轨的入出点与顺序，
 *   其余一切都没有。快，适合「纯剪辑、没做任何包装」的长视频。
 */
export type ExportMode = 'composite' | 'fast'

function hasVideoClips(timelineId: string, project: Project): boolean {
  const timeline = getTimeline(project, timelineId)
  return timeline.clips.some((clip) => {
    if (!clip.hasVideo) return false
    const asset = project.assets.find((item) => item.id === clip.assetId)
    if (asset?.kind === 'motion' || asset?.kind === 'effect' || asset?.kind === 'sticker') return false
    const track = timeline.tracks.find((item) => item.id === clip.trackId)
    return Boolean(track && track.kind !== 'audio')
  })
}

/**
 * 统计这条时间线上**不会**出现在成品里的东西。
 *
 * 导出走的是 FFmpeg 快路径：只把主视频轨的片段裁出来拼接，
 * 叠加层（动效/效果/贴纸）、交接点上的转场、字幕轨、其它画面轨、独立音频轨
 * 全都不参与合成（见 export-ffmpeg 的 isOverlayKind / mainVideoClips）。
 * 这个事实必须写在弹窗上 —— 否则用户把包装做得很漂亮，导出后一个都没有，
 * 只会以为是软件坏了。
 */
function missingInExport(timelineId: string, project: Project): string[] {
  const timeline = getTimeline(project, timelineId)
  const kindOf = (assetId: string): string | undefined =>
    project.assets.find((item) => item.id === assetId)?.kind
  const overlays = timeline.clips.filter((clip) => {
    const kind = kindOf(clip.assetId)
    return kind === 'motion' || kind === 'effect' || kind === 'sticker'
  }).length
  // 转场挂在片段两端的交接点上，不是片段，所以要单独数
  const transitions = timeline.clips.filter((clip) => clip.transitionIn || clip.transitionOut).length
  // 轨道头点了「隐」的字幕轨不烧进画面，不算
  const subtitleTracks = new Set(
    timeline.tracks.filter((track) => track.kind === 'subtitle' && !track.fxHidden).map((track) => track.id)
  )
  const subtitles = timeline.clips.filter((clip) => subtitleTracks.has(clip.trackId)).length

  // 主视频轨 = 自上而下第一条有画面的 video/mixed 轨；其它画面轨不参与
  const videoTracks = timeline.tracks.filter(
    (track) =>
      (track.kind === 'video' || track.kind === 'mixed') &&
      timeline.clips.some((clip) => clip.trackId === track.id && clip.hasVideo)
  )
  const extraVideoClips =
    videoTracks.length > 1
      ? timeline.clips.filter(
        (clip) =>
          videoTracks.slice(0, -1).some((track) => track.id === clip.trackId) &&
          clip.hasVideo &&
          !['motion', 'effect', 'sticker'].includes(kindOf(clip.assetId) ?? '')
      ).length
      : 0

  const audioTracks = timeline.tracks.filter((track) => track.kind === 'audio')
  const audioClips = timeline.clips.filter((clip) =>
    audioTracks.some((track) => track.id === clip.trackId)
  ).length

  const out: string[] = []
  if (overlays) out.push(`${overlays} 个包装（动效/效果/贴纸）`)
  if (transitions) out.push(`${transitions} 条转场`)
  if (subtitles) out.push(`${subtitles} 条字幕`)
  if (extraVideoClips) out.push(`${extraVideoClips} 个叠加画面片段`)
  if (audioClips) out.push(`${audioClips} 段独立音频（配乐/配音）`)
  return out
}

/** 把秒数写成「3 分 20 秒」。 */
function etaLabel(sec: number): string {
  if (sec <= 0) return '计算中'
  if (sec < 60) return `${Math.round(sec)} 秒`
  const m = Math.floor(sec / 60)
  const s = Math.round(sec % 60)
  return `${m} 分 ${s} 秒`
}

export function ExportDialog({
  open,
  busy,
  hardwareAvailable,
  hardwareNote,
  onClose,
  onExport
}: {
  open: boolean
  busy: boolean
  /** GPU 探测的结论：硬件编码这台机器上是否真能用 */
  hardwareAvailable: boolean
  hardwareNote: string
  onClose: () => void
  /**
   * cover：视频导出成功后在旁边写一张同名封面（格式）；null = 不导出封面。
   * options.trimAudioTail：画面结束后只剩声音的那段裁不裁（完整合成才有意义）。
   */
  onExport: (
    timelineIds: string[],
    settings: ExportSettings,
    mode: ExportMode,
    cover: CoverFormat | null,
    options: { trimAudioTail: boolean; copy?: ExportCopy }
  ) => void
}) {
  const project = useEditor((s) => s.project)
  /** 画面结束后还在响的声音：默认裁掉（否则成品末尾是一段黑屏配声音） */
  const [trimTail, setTrimTail] = useState(true)
  const [selected, setSelected] = useState<string[]>([])
  const [drafts, setDrafts] = useState<Record<string, ExportCopy>>({})
  const [writing, setWriting] = useState(false)
  const [copyError, setCopyError] = useState('')
  const selectedId = selected.length === 1 ? selected[0] : ''
  const current = project.timelines.find(t => t.id === selectedId)
  const draft = drafts[selectedId] || { title: '', description: '' }
  const copy = selectedId && (draft.title.trim() || draft.description.trim()) ? draft : undefined
  const invalid = !!copy && (!copy.title.trim() || [...copy.title.trim()].length > 30 || copy.description.length > 1000)
  const updateCopy = (value: ExportCopy) => {
    setCopyError('')
    setDrafts(prev => ({ ...prev, [selectedId]: value }))
  }
  async function draftCopy() {
    if (!current || writing) return
    setWriting(true)
    setCopyError('')
    try {
      const assets = new Map(project.assets.map(a => [a.id, a]))
      const brief = current.clips.filter(c => c.subtitle && !c.hidden && !current.tracks.find(t => t.id === c.trackId)?.fxHidden)
        .sort((a,b) => a.startFrame - b.startFrame).map(c => String(c.subtitle?.params?.text || assets.get(c.assetId)?.name || ''))
        .join(' ').slice(0, 3500)
      const reply = await writePublishCopy({ videoName: current.name, brief, platforms: ['douyin'] })
      if (!reply.ok) { setCopyError(reply.message); return }
      const next = reply.perPlatform.douyin || reply.common
      if (!next.title) throw new Error('没有生成标题，请重试或手动填写')
      updateCopy({ title: next.title, description: [next.description, next.tags.slice(0,5).map(t => '#' + t).join(' ')].filter(Boolean).join('\n') })
    } catch (e) { setCopyError(String(e)) } finally { setWriting(false) }
  }
  const [settings, setSettings] = useState<ExportSettings>(defaultExportSettings)
  /**
   * 封面窗口里设计过封面（有图层或底图）才导出同名封面；没设计过这一行是灰的，也不会导出。
   * 默认勾上：设计了封面，多半就是要跟视频一起交出去。
   */
  const coverLayers = useCover((s) => s.layers)
  const coverHasBg = useCover((s) => Boolean(s.bgSrc || s.bgDataUrl))
  // 比例版本（自动封面做的 4:3 / 3:4…）：每个版本另写一张「视频名-4x3.png」
  const variantRatios = useCover((s) => s.variants)
  const coverVariants = useMemo(() => COVER_VARIANT_RATIOS.filter((ratio) => hasVisibleCoverContent(variantRatios[ratio])), [variantRatios])
  const coverDesigned = coverLayers.length > 0 || coverHasBg || coverVariants.length > 0
  const coverAnimated = useMemo(() => coverHasAnimation({ layers: coverLayers }), [coverLayers])
  const [withCover, setWithCover] = useState(true)
  const [coverFormat, setCoverFormat] = useState<CoverFormat>('png')
  // 封面里的动画贴纸都删掉了，GIF 就没意义了：退回 PNG
  const effectiveCoverFormat: CoverFormat = coverFormat === 'gif' && !coverAnimated ? 'png' : coverFormat
  const coverChoice: CoverFormat | null = coverDesigned && withCover ? effectiveCoverFormat : null
  /**
   * 导出方式。
   *
   * 默认 composite：这才是「所见即所得」。fast 保留下来是有实际用处的 ——
   * 纯剪辑（没有任何包装）的长视频，快路径能快十几倍，而成品是一样的。
   */
  const [mode, setMode] = useState<ExportMode>('composite')
  const progress = useExportRender()
  /** 本机 ffmpeg 真有的编码器。空数组 = 还没查到，先不过滤 */
  const [codecs, setCodecs] = useState<string[]>([])
  const exportable = project.timelines.filter((timeline) => !timeline.isCompound)
  /**
   * 导出目录：存在主进程（userData\storage-settings.json），换过之后重启照样用。
   * 每次打开弹窗都重新问一次 —— 目录可能在两次导出之间变得写不进去（移动硬盘拔了）。
   */
  const [dirInfo, setDirInfo] = useState<ExportDirInfo | null>(null)
  const [dirNote, setDirNote] = useState('')
  const [dirBusy, setDirBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setDirNote('')
    window.desktop
      .exportDirInfo()
      .then(setDirInfo)
      .catch((error: unknown) => {
        setDirNote(uiFail('export', '读取导出目录失败', error))
      })
  }, [open])

  const changeDir = async (action: 'pick' | 'reset'): Promise<void> => {
    setDirBusy(true)
    try {
      const result = action === 'pick' ? await window.desktop.exportPickDir() : await window.desktop.exportResetDir()
      setDirInfo(result.info)
      if (result.canceled) return
      // 成功时路径已经显示在那一行里了；只有「没能写盘」这种要提醒的才留一句
      setDirNote(result.ok ? (/没能写盘/.test(result.message) ? result.message : '') : result.message)
      if (result.ok) uiAction('export', action === 'pick' ? '更换导出目录' : '导出目录恢复默认', { dir: result.info.dir })
    } catch (error) {
      setDirNote(uiFail('export', '更换导出目录失败', error))
    } finally {
      setDirBusy(false)
    }
  }

  const openDir = async (): Promise<void> => {
    try {
      const result = await window.desktop.exportOpenDir()
      if (!result.ok) setDirNote(`打不开导出目录：${result.message}`)
    } catch (error) {
      setDirNote(uiFail('export', '打开导出目录失败', error))
    }
  }

  useEffect(() => {
    if (!open) return
    window.desktop
      .listExportCodecs()
      .then(setCodecs)
      .catch((error: unknown) => {
        // 查不到就不过滤：宁可多列几个选项，也不要把弹窗变成空的
        uiWarn('export', '读取本机编码器清单失败，导出选项不做过滤', {
          detail: error instanceof Error ? error.message : String(error)
        })
      })
  }, [open])

  useEffect(() => {
    if (!open) return
    const active = project.timelines.find((item) => item.id === project.activeTimelineId)
    const target = active && !active.isCompound ? active.id : exportable[0]?.id
    setSelected(target && hasVideoClips(target, project) ? [target] : [])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, project])

  // 编码器清单或硬件可用性变了要重新收敛一次：默认的 h264_nvenc 在没有 N 卡的机器上不能留
  useEffect(() => {
    if (!open) return
    setSettings((current) => {
      const base = { ...current }
      if (!hardwareAvailable && videoCodecInfo(base.videoCodec).hardware) {
        const soft = VIDEO_CODECS.find(
          (item) =>
            !item.hardware &&
            item.containers.includes(base.container) &&
            (codecs.length === 0 || codecs.includes(item.id))
        )
        if (soft) base.videoCodec = soft.id
      }
      return reconcileSettings(base, codecs)
    })
  }, [open, codecs, hardwareAvailable])

  /** 改一项之后统一收敛，避免出现「webm + H.264」这种非法组合 */
  const patch = (next: Partial<ExportSettings>): void => {
    setSettings((current) => reconcileSettings({ ...current, ...next }, codecs))
  }

  const usable = (codec: string): boolean => codecs.length === 0 || codecs.includes(codec)

  const videoOptions = useMemo(
    () =>
      VIDEO_CODECS.filter(
        (item) =>
          item.containers.includes(settings.container) &&
          usable(item.id) &&
          // 硬件编码不可用时不列硬件编码器，选了必失败
          (hardwareAvailable || !item.hardware)
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.container, codecs, hardwareAvailable]
  )
  const audioOptions = useMemo(
    () =>
      AUDIO_CODECS.filter(
        (item) => item.containers.includes(settings.container) && (item.id === 'none' || usable(item.id))
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.container, codecs]
  )

  const vInfo = videoCodecInfo(settings.videoCodec)
  const aInfo = AUDIO_CODECS.find((item) => item.id === settings.audioCodec) ?? AUDIO_CODECS[0]
  const rateOptions = RATE_MODES.filter((item) => vInfo.rateModes.includes(item.id))
  const resolutionId =
    RESOLUTION_PRESETS.find((item) => item.width === settings.width && item.height === settings.height)?.id ??
    'project'
  const fpsId = FPS_PRESETS.find((item) => item.fps === settings.fps)?.id ?? 'project'
  const outSize =
    settings.width && settings.height
      ? `${settings.width}×${settings.height}`
      : `${project.width}×${project.height}`
  const outFps = settings.fps ?? project.fps

  // 勾选的时间线里合计有多少东西不会被导出
  const missing = useMemo(() => {
    const all = new Map<string, number>()
    for (const id of selected) {
      for (const item of missingInExport(id, project)) {
        // 同类项合并计数：多条时间线时不要刷出一长串
        const label = item.replace(/^\d+\s*/, '')
        const count = Number(/^(\d+)/.exec(item)?.[1] ?? 0)
        all.set(label, (all.get(label) ?? 0) + count)
      }
    }
    return [...all.entries()].map(([label, count]) => `${count} ${label}`)
  }, [selected, project])

  // 勾选的时间线里，画面结束后还在响的声音（导出后是末尾一段黑屏配声音）
  const tails = useMemo(
    () =>
      selected.flatMap((id) => {
        const timeline = project.timelines.find((item) => item.id === id)
        if (!timeline) return []
        const plan = planTailTrim(timeline, project.assets, project.fps)
        return plan.trim || plan.voiceOverFrames > Math.round(project.fps * 0.5) ? [{ id, name: timeline.name, plan }] : []
      }),
    [selected, project]
  )

  if (!open) return null

  const toggle = (id: string): void => {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
  }

  return (
    // 导出进行中不能点背景关掉：弹窗是唯一能看到进度和按「停止导出」的地方
    <div
      className="export-dialog-backdrop"
      onPointerDown={() => {
        if (!progress.running) onClose()
      }}
    >
      <div
        className="export-dialog export-dialog--wide"
        role="dialog"
        aria-labelledby="export-dialog-title"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="export-dialog__title" id="export-dialog-title">
          导出
        </div>

        <div className="export-dialog__section">导出方式</div>
        <div className="export-mode">
          <button
            type="button"
            className={`export-mode__item${mode === 'composite' ? ' is-on' : ''}`}
            disabled={busy}
            onClick={() => setMode('composite')}
          >
            <strong>完整合成（推荐）</strong>
            <span>
              逐帧渲染，效果 / 动效 / 贴纸 / 转场 / 字幕 / 多轨叠加 / 关键帧 / 变速全部保留，
              音频按时间线完整混音。和预览一致，但慢。
            </span>
          </button>
          <button
            type="button"
            className={`export-mode__item${mode === 'fast' ? ' is-on' : ''}`}
            disabled={busy}
            onClick={() => setMode('fast')}
          >
            <strong>快路径（只拼素材）</strong>
            <span>
              FFmpeg 直接拼接主视频轨的片段，快很多，但**只有画面裁切与顺序** ——
              适合完全没做包装的纯剪辑。
            </span>
          </button>
        </div>

        <div className="export-dialog__cols">
          <div className="export-dialog__col">
            <div className="export-dialog__section">输出</div>
            <label className="export-dialog__field">
              <span className="export-dialog__label">格式</span>
              <select
                className="export-dialog__select"
                value={settings.container}
                disabled={busy}
                onChange={(event) => patch({ container: event.target.value as ExportContainer })}
              >
                {CONTAINERS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label} · {item.note}
                  </option>
                ))}
              </select>
            </label>
            <label className="export-dialog__field">
              <span className="export-dialog__label">分辨率</span>
              <select
                className="export-dialog__select"
                value={resolutionId}
                disabled={busy}
                onChange={(event) => {
                  const preset = RESOLUTION_PRESETS.find((item) => item.id === event.target.value)
                  if (preset) patch({ width: preset.width, height: preset.height })
                }}
              >
                {RESOLUTION_PRESETS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {/* 「跟工程」要显示真实数值，否则用户不知道它到底是多少
                        （工程画幅在 设置 → 项目 / 画幅帧率 里改） */}
                    {item.id === 'project' ? `跟工程（${project.width}×${project.height}）` : item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="export-dialog__field">
              <span className="export-dialog__label">画面适配</span>
              <select
                className="export-dialog__select"
                value={settings.scaleMode}
                disabled={busy || resolutionId === 'project'}
                onChange={(event) => patch({ scaleMode: event.target.value as ExportSettings['scaleMode'] })}
              >
                {SCALE_MODES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label} · {item.note}
                  </option>
                ))}
              </select>
            </label>
            <label className="export-dialog__field">
              <span className="export-dialog__label">帧率</span>
              <select
                className="export-dialog__select"
                value={fpsId}
                disabled={busy}
                onChange={(event) => {
                  const preset = FPS_PRESETS.find((item) => item.id === event.target.value)
                  if (preset) patch({ fps: preset.fps })
                }}
              >
                {FPS_PRESETS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.id === 'project' ? `跟工程（${project.fps}）` : item.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="export-dialog__col">
            <div className="export-dialog__section">画面编码</div>
            <label className="export-dialog__field">
              <span className="export-dialog__label">编码器</span>
              <select
                className="export-dialog__select"
                value={settings.videoCodec}
                disabled={busy}
                onChange={(event) => patch({ videoCodec: event.target.value as ExportSettings['videoCodec'] })}
              >
                {videoOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="export-dialog__field">
              <span className="export-dialog__label">色度采样</span>
              <select
                aria-label="色度采样"
                className="export-dialog__select"
                disabled={busy || !supportsFullChroma(settings.videoCodec)}
                value={settings.pixelFormat ?? 'yuv420p'}
                onChange={event => patch({pixelFormat:event.target.value === 'yuv444p' ? 'yuv444p' : 'yuv420p'})}
              >
                <option value="yuv420p">4:2:0 · 兼容优先</option>
                <option value="yuv444p">4:4:4 · 细字与彩色线条</option>
              </select>
            </label>
            {settings.pixelFormat === 'yuv444p' && (
              <p className="export-dialog__sub">保留完整色度，适合图形母版。部分播放器无法解码，上传前请确认平台支持。</p>
            )}
            <label className="export-dialog__field">
              <span className="export-dialog__label">码率控制</span>
              <select
                className="export-dialog__select"
                value={settings.rateMode}
                disabled={busy}
                onChange={(event) => patch({ rateMode: event.target.value as ExportSettings['rateMode'] })}
              >
                {rateOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label} · {item.note}
                  </option>
                ))}
              </select>
            </label>
            {(settings.rateMode === 'quality' || settings.rateMode === 'constqp') && vInfo.qualityRange ? (
              <label className="export-dialog__field">
                <span className="export-dialog__label">
                  {settings.rateMode === 'constqp' ? 'QP' : vInfo.qualityRange.label} {settings.quality}
                  <span className="export-dialog__sub">（越小越清晰）</span>
                </span>
                <input
                  className="export-dialog__range"
                  type="range"
                  min={vInfo.qualityRange.min}
                  max={vInfo.qualityRange.max}
                  step={1}
                  value={settings.quality}
                  disabled={busy}
                  onChange={(event) => patch({ quality: Number(event.target.value) })}
                />
              </label>
            ) : (
              <label className="export-dialog__field">
                <span className="export-dialog__label">码率</span>
                <select
                  className="export-dialog__select"
                  value={settings.videoBitrate}
                  disabled={busy}
                  onChange={(event) => patch({ videoBitrate: event.target.value })}
                >
                  {VIDEO_BITRATES.map((item) => (
                    <option key={item} value={item}>
                      {item}bps
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="export-dialog__row">
              <label className="export-dialog__field">
                <span className="export-dialog__label">编码速度</span>
                <select
                  className="export-dialog__select"
                  value={settings.preset}
                  disabled={busy || !vInfo.supportsPreset}
                  onChange={(event) => patch({ preset: event.target.value as ExportSettings['preset'] })}
                >
                  {SPEED_PRESETS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="export-dialog__field">
                <span className="export-dialog__label">关键帧间隔</span>
                <select
                  className="export-dialog__select"
                  value={String(settings.gopSeconds)}
                  disabled={busy}
                  onChange={(event) => patch({ gopSeconds: Number(event.target.value) })}
                >
                  <option value="1">1 秒（流媒体）</option>
                  <option value="2">2 秒（默认）</option>
                  <option value="5">5 秒（存档）</option>
                </select>
              </label>
            </div>
            {vInfo.note ? <p className="export-dialog__sub">{vInfo.note}</p> : null}
          </div>

          <div className="export-dialog__col">
            <div className="export-dialog__section">音频</div>
            <label className="export-dialog__field">
              <span className="export-dialog__label">编码器</span>
              <select
                className="export-dialog__select"
                value={settings.audioCodec}
                disabled={busy}
                onChange={(event) => patch({ audioCodec: event.target.value as ExportSettings['audioCodec'] })}
              >
                {audioOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="export-dialog__field">
              <span className="export-dialog__label">码率</span>
              <select
                className="export-dialog__select"
                value={settings.audioBitrate}
                disabled={busy || !aInfo.hasBitrate}
                onChange={(event) => patch({ audioBitrate: event.target.value })}
              >
                {AUDIO_BITRATES.map((item) => (
                  <option key={item} value={item}>
                    {item}bps
                  </option>
                ))}
              </select>
            </label>
            <div className="export-dialog__row">
              <label className="export-dialog__field">
                <span className="export-dialog__label">采样率</span>
                <select
                  className="export-dialog__select"
                  value={String(settings.audioSampleRate)}
                  disabled={busy || settings.audioCodec === 'none' || Boolean(aInfo.fixedSampleRate)}
                  onChange={(event) => patch({ audioSampleRate: Number(event.target.value) })}
                >
                  {AUDIO_SAMPLE_RATES.map((item) => (
                    <option key={item} value={String(item)}>
                      {item} Hz
                    </option>
                  ))}
                </select>
              </label>
              <label className="export-dialog__field">
                <span className="export-dialog__label">声道</span>
                <select
                  className="export-dialog__select"
                  value={String(settings.audioChannels)}
                  disabled={busy || settings.audioCodec === 'none'}
                  onChange={(event) => patch({ audioChannels: event.target.value === '1' ? 1 : 2 })}
                >
                  <option value="2">立体声</option>
                  <option value="1">单声道</option>
                </select>
              </label>
            </div>
            <label className="export-dialog__field">
              <span className="export-dialog__label">响度</span>
              <select
                className="export-dialog__select"
                value={LOUDNESS_PRESETS.find((item) => item.lufs === settings.loudnessTarget)?.id ?? 'custom'}
                disabled={busy || settings.audioCodec === 'none' || mode === 'fast'}
                title={mode === 'fast' ? '快路径直接拼素材，没有整条混音这一步，不做响度标准化' : undefined}
                onChange={(event) => {
                  const preset = LOUDNESS_PRESETS.find((item) => item.id === event.target.value)
                  if (preset) patch({ loudnessTarget: preset.lufs })
                }}
              >
                {LOUDNESS_PRESETS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
                {LOUDNESS_PRESETS.some((item) => item.lufs === settings.loudnessTarget) ? null : (
                  <option value="custom">{settings.loudnessTarget} LUFS</option>
                )}
              </select>
            </label>
            {settings.audioCodec !== 'none' && mode !== 'fast' && settings.loudnessTarget !== null ? (
              <p className="export-dialog__sub">
                整条成品测完响度后统一调到 {settings.loudnessTarget} LUFS，峰值限在 {settings.truePeakDb} dBTP（不改人声和配乐的比例）
              </p>
            ) : null}
            <p className="export-dialog__sub">
              输出 {outSize} · {outFps}fps · {settings.container.toUpperCase()}
              {resolutionId === 'project' || fpsId === 'project' ? (
                <>
                  <br />
                  工程画幅/帧率在「设置 → 项目 / 画幅帧率」里改
                </>
              ) : null}
            </p>
            {!hardwareAvailable && hardwareNote ? (
              <p className="export-dialog__warn">{hardwareNote}</p>
            ) : null}
          </div>
        </div>

        <div className="export-dialog__section">导出目录</div>
        <div className="export-dialog__item export-dir">
          <span className="export-dialog__name" title={dirInfo?.dir}>
            {dirInfo?.dir ?? '正在读取…'}
          </span>
          {dirInfo ? <span className="export-dialog__meta">{DIR_SOURCE_LABEL[dirInfo.source]}</span> : null}
          <button
            type="button"
            className="btn btn--mini"
            disabled={busy || dirBusy}
            title="换一个导出目录，之后每次导出都写到这里（重启后也记得）"
            onClick={() => void changeDir('pick')}
          >
            更改…
          </button>
          <button
            type="button"
            className="btn btn--mini"
            disabled={!dirInfo}
            title="在资源管理器里打开导出目录"
            onClick={() => void openDir()}
          >
            打开
          </button>
          {dirInfo && dirInfo.source !== 'default' ? (
            <button
              type="button"
              className="btn btn--mini"
              disabled={busy || dirBusy}
              title={`恢复为程序目录下的「导出」：${dirInfo.defaultDir}`}
              onClick={() => void changeDir('reset')}
            >
              恢复默认
            </button>
          ) : null}
        </div>
        {dirInfo?.source === 'fallback' && dirInfo.reason ? (
          <p className="export-dialog__warn export-dir__warn">{dirInfo.reason}，这次会导出到上面这个目录。</p>
        ) : null}
        {dirNote ? <p className="export-dialog__warn export-dir__warn">{dirNote}</p> : null}

        <div className="export-dialog__section">时间线</div>
        <p className="export-dialog__hint">
          勾几条就导出几个文件，都放进上面的导出目录，文件名用时间线的名字；目录里已有同名文件时会先问你覆盖还是自动改名。
        </p>
        <div className="export-dialog__list">
          {exportable.map((timeline) => {
            const ready = hasVideoClips(timeline.id, project)
            return (
              <label key={timeline.id} className={`export-dialog__item${!ready ? ' is-disabled' : ''}`}>
                <input
                  type="checkbox"
                  checked={selected.includes(timeline.id)}
                  disabled={!ready || busy}
                  onChange={() => toggle(timeline.id)}
                />
                <span className="export-dialog__name">{timeline.name}</span>
                <span className="export-dialog__meta">{ready ? `${timeline.clips.length} 段` : '没有视频片段'}</span>
              </label>
            )
          })}
        </div>

        <div className="export-dialog__section">发布资料 · 选填</div>
        {current ? <div style={{display:'grid',gap:7,marginBottom:12}}>
          <div style={{display:'flex',gap:10,alignItems:'center'}}>
            <input className="export-dialog__select" style={{flex:1, minWidth:100}} placeholder="发布标题，与导出文件名分开" aria-label="发布标题"
              value={draft.title} disabled={busy || writing} onChange={e => updateCopy({...draft,title:e.target.value})}/>
            <small>{[...draft.title].length}/30</small>
            <button type="button" className="export-dialog__btn" disabled={busy || writing} onClick={() => void draftCopy()}
              title="使用配置的对话模型，根据时间线名称和可见字幕生成标题、简介和话题">{writing ? '正在编写…' : 'AI 写标题和文案'}</button>
          </div>
          <textarea aria-label="发布文案" placeholder="发布文案和 #话题" rows={3} disabled={busy || writing} value={draft.description}
            style={{resize:'vertical',padding:8,border:'1px solid var(--border)',borderRadius:5,color:'inherit',background:'var(--panel)',font:'inherit'}}
            onChange={e => updateCopy({...draft,description:e.target.value})}/>
          <small className={invalid || copyError ? 'export-dialog__warn' : 'export-dialog__hint'}>
            {copyError || (invalid ? '请填写 1 至 30 字的标题，文案最多 1000 字。' : draft.description.length + '/1000 · 同名 .publish.json 会保存在视频旁，开启账号管理后可预览送审。不会自动发布。')}
          </small>
        </div> : <p className="export-dialog__hint">单选时间线可编写发布资料，批量导出不会共用一份文案。</p>}
        <div className="export-dialog__section">封面</div>
        <div className={`export-dialog__item export-cover${!coverDesigned ? ' is-disabled' : ''}`}>
          <label className="export-cover__check">
            <input
              type="checkbox"
              checked={coverDesigned && withCover}
              disabled={!coverDesigned || busy}
              onChange={(event) => setWithCover(event.target.checked)}
            />
            <span className="export-dialog__name">同时导出封面（与视频同名，放在视频旁边）</span>
          </label>
          <select
            className="export-dialog__select export-cover__format"
            value={effectiveCoverFormat}
            disabled={!coverDesigned || !withCover || busy}
            title="封面的格式。GIF 动图里贴纸动画会动（封面里有动画贴纸 / 动效时才能选）"
            onChange={(event) => setCoverFormat(event.target.value as CoverFormat)}
          >
            <option value="png">PNG</option>
            <option value="jpg">JPG</option>
            {coverAnimated ? <option value="gif">GIF 动图</option> : null}
          </select>
          <span className="export-dialog__meta">
            {coverDesigned
              ? coverChoice
                ? `例如 ${exportable.find((item) => selected.includes(item.id))?.name ?? '视频'}.${settings.container} → 同名.${coverChoice}` +
                (coverVariants.length
                  ? `，另有比例版本 ${coverVariants.map((ratio) => `-${ratio.replace(':', 'x')}`).join(' / ')}${coverChoice === 'gif' ? '（版本按 PNG 出）' : ''}`
                  : '')
                : '这次不导出封面'
              : '还没设计封面，不会导出'}
          </span>
        </div>

        {mode === 'composite' && tails.length ? (
          <div className="export-dialog__warn export-tail" role="status">
            <label className="export-cover__check">
              <input
                type="checkbox"
                checked={trimTail}
                disabled={busy || !tails.some((item) => item.plan.trim)}
                onChange={(event) => setTrimTail(event.target.checked)}
              />
              <span className="export-dialog__name">裁到画面结束（末尾声音淡出）</span>
            </label>
            <ul className="export-tail__list">
              {tails.map((item) => (
                <li key={item.id}>
                  {tails.length > 1 ? `「${item.name}」` : ''}
                  {item.plan.summary}
                </li>
              ))}
            </ul>
            {!trimTail ? <span className="export-dialog__meta">不裁的话，成品末尾会有一段黑屏只有声音。更好的做法是先让配乐适配画面长度（时间线上右键配乐 → 适配到画面长度）</span> : null}
          </div>
        ) : null}

        {mode === 'fast' && missing.length ? (
          <p className="export-dialog__warn">
            快路径只拼接主视频轨，以下内容**不会**出现在成品里：{missing.join('、')}。
            要保留它们请改用「完整合成」。
          </p>
        ) : null}
        {mode === 'composite' && missing.length ? (
          <p className="export-dialog__hint">
            完整合成会把这些一起渲进成品：{missing.join('、')}。
          </p>
        ) : null}

        {progress.running || progress.notes.length ? (
          <div className="export-progress">
            {progress.running ? (
              <>
                <div className="export-progress__bar">
                  <div
                    className="export-progress__fill"
                    style={{
                      width: `${progress.totalFrames ? Math.min(100, (progress.frame / progress.totalFrames) * 100) : 0}%`
                    }}
                  />
                </div>
                <div className="export-progress__line">
                  {progress.itemTotal > 1 ? `[${progress.itemIndex}/${progress.itemTotal}] ` : ''}
                  {progress.message}
                  {progress.phase === 'rendering' ? (
                    <>
                      {' · '}
                      {progress.frame}/{progress.totalFrames} 帧 · {progress.fps.toFixed(1)} 帧/秒 · 预计还要{' '}
                      {etaLabel(progress.etaSec)}
                    </>
                  ) : null}
                </div>
              </>
            ) : null}
            {progress.notes.length ? (
              <ul className="export-progress__notes">
                {progress.notes.slice(0, 4).map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <div className="export-dialog__actions">
          {progress.running ? (
            <button type="button" className="btn" onClick={requestExportCancel}>
              停止导出
            </button>
          ) : (
            <button type="button" className="btn" onClick={onClose} disabled={busy}>
              取消
            </button>
          )}
          <button
            type="button"
            className="btn btn--primary"
            disabled={busy || writing || invalid || selected.length === 0}
            onClick={() => onExport(selected, settings, mode, coverChoice, { trimAudioTail: trimTail, copy })}
          >
            {busy
              ? '导出中…'
              : selected.length > 1
                ? `导出 ${selected.length} 条`
                : mode === 'composite'
                  ? '合成导出'
                  : '快速导出'}
          </button>
        </div>
      </div>
    </div>
  )
}
