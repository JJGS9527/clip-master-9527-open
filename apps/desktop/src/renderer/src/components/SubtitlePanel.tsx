import { clipDurationFrames, getTimeline, type Asset, type Clip } from '@kb/project-schema'
import { paintSubtitleThumb, fontOptions, SUBTITLE_ANIM_PRESETS } from '@kb/preview-engine'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactElement } from 'react'
import { API_PROVIDERS, type ApiProviderId, type ApiSettings } from '../../../shared/apiSettings'
import { CLOUD_ASR_DEDICATED, CLOUD_ASR_KINDS } from '../../../shared/asr'
import { transcribeOne } from '../lib/asrQueue'
import { groupTranscriptPhrases, sourceMsToTimelineFrame } from '../lib/packaging'
import { MOTION_GAP, keepMotionGridMetrics, motionGridMetrics, observeMotionGrid, type MotionGridMetrics } from '../lib/motionGrid'
import { playheadOf, useEditor } from '../store'
import { pickFavorites, useFavorites } from '../store/favoriteStore'
import { uiFail, uiWarn } from '../lib/uiLog'
import { useApiSettings } from '../lib/useApiSettings'
import { focusCameFromKeyboard } from '../lib/shortcuts/dispatcher'
import { useInstalledFontsRev } from '../lib/fontInstall'
import { CategoryRail, FAVORITES_CATEGORY, FavStar } from './CategoryRail'
import { ColorInput } from './ColorInput'

type Page = 'list' | 'fx' | 'text' | 'setting'

const FALLBACK = motionGridMetrics(739)

const STYLE_PRESETS: Array<{ id: string; label: string }> = [
  { id: 'default', label: '默认' },
  { id: 'outline', label: '描边白字' },
  { id: 'bar', label: '黑底条' },
  { id: 'block', label: '黄底黑字' },
  { id: 'pop', label: '大字标题' },
  { id: 'shadow', label: '投影白字' },
  { id: 'gradient', label: '渐变字' },
  { id: 'neon', label: '霓虹发光' },
  { id: 'card', label: '圆角卡片' },
  { id: 'underline', label: '下划线' },
  { id: 'minimal', label: '极简小字' },
  { id: 'vhs', label: 'VHS 复古' },
  { id: 'pill', label: '胶囊底' },
  { id: 'glass', label: '玻璃' }
]

/** 动画列表来自 preview-engine 的注册表（属性面板、AI 校验用同一份） */
const ANIM_PRESETS = [...SUBTITLE_ANIM_PRESETS]

const EASE_OPTIONS = [
  ['linear', '线性'],
  ['easeOut', '缓出'],
  ['easeIn', '缓入'],
  ['easeInOut', '缓入缓出'],
  ['back', '回弹'],
  ['bounce', '弹跳'],
  ['expo', '指数'],
  ['elastic', '弹性']
] as const

const OUT_OPTIONS = [
  ['fade', '淡出'],
  ['up', '上移淡出'],
  ['down', '下移淡出'],
  ['shrink', '缩小消失'],
  ['none', '直接消失']
] as const

const ACCENT_OPTIONS = [
  ['color', '变色'],
  ['block', '底色块'],
  ['underline', '下划线'],
  ['scale', '放大']
] as const

function hexOf(value: unknown, fallback: string): string {
  const text = typeof value === 'string' ? value : ''
  return /^#[0-9a-fA-F]{6}$/.test(text) ? text : fallback
}

function fmtTime(frames: number, fps: number): string {
  const total = Math.max(0, Math.round(frames))
  const seconds = total / fps
  const whole = Math.floor(seconds)
  const cs = Math.round((seconds - whole) * 100)
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}.${String(cs).padStart(2, '0')}`
}

function SubtitleCard({
  style,
  anim,
  label,
  favId,
  active,
  tick,
  metrics,
  onClick,
  onApplyTrack
}: {
  style: string
  anim: string
  label: string
  /** 收藏用的 id：`style:<样式>` 或 `anim:<动画>` */
  favId: string
  active: boolean
  tick: number
  metrics: MotionGridMetrics
  onClick: () => void
  onApplyTrack: (event: { clientX: number; clientY: number }) => void
}): ReactElement {
  const ref = useRef<HTMLCanvasElement>(null)
  const progress = anim === 'none' ? 1 : (tick % 40) / 39
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    try {
      paintSubtitleThumb(ctx, canvas.width, canvas.height, style, anim, progress)
    } catch (error) {
      // 单张缩略图出错不要连累整个面板（原样抛出会被错误边界捕获，整页崩）。
      // 走 uiFail 而不是 console.error：能进日志文件，也会被错误表按样式去重。
      uiFail('subtitle', '字幕样式缩略图绘制失败，该卡片会是空的', error, { style, anim })
    }
  }, [anim, metrics.thumbH, metrics.thumbW, progress, style])
  return (
    <div
      className={`motion-item${active ? ' motion-item--selected' : ''}`}
      role="button"
      tabIndex={0}
      title={`${label}（右键可应用到整轨）`}
      onClick={onClick}
      onContextMenu={(event) => {
        event.preventDefault()
        onApplyTrack(event)
      }}
      onKeyDown={(event) => {
        /**
         * Enter = 应用；Space 只在用 Tab 走到这张卡片时才算「按下」。
         * 原来两个键都直接 onClick 又不 preventDefault：鼠标点完一张样式再按空格想播放，
         * 结果样式又套了一遍（多一步撤销）、全局那边也照样播放 —— 一次按键做了两件事。
         */
        if (event.key === 'Enter' || (event.key === ' ' && focusCameFromKeyboard())) {
          event.preventDefault()
          onClick()
        }
      }}
    >
      <div className="motion-thumb">
        <canvas ref={ref} className="motion-canvas" width={metrics.thumbW * 2} height={metrics.thumbH * 2} />
      </div>
      <span className="motion-item-name">{label}</span>
      <FavStar scope="subtitle" id={favId} name={label} />
    </div>
  )
}

/** 字幕效果页左侧的分类（「收藏」由 CategoryRail 自己放在最上面） */
type SubtitleFxCategory = 'all' | 'style' | 'anim' | typeof FAVORITES_CATEGORY

const SUBTITLE_FX_RAIL = [
  { id: 'all', label: '全部', count: STYLE_PRESETS.length + ANIM_PRESETS.length },
  { id: 'style', label: '字幕样式', count: STYLE_PRESETS.length },
  { id: 'anim', label: '进出场动画', count: ANIM_PRESETS.length, title: '进场 / 出场动画' }
]

export function SubtitlePanel(): ReactElement {
  // 字体下拉的「（需下载）」标注：字体注册完要跟着重画（见 useInstalledFontsRev）
  useInstalledFontsRev()
  const project = useEditor((s) => s.project)
  const selectedClipId = useEditor((s) => s.selectedClipId)
  const selectClip = useEditor((s) => s.selectClip)
  const setPlayhead = useEditor((s) => s.setPlayhead)
  const addSubtitleClip = useEditor((s) => s.addSubtitleClip)
  const deleteClip = useEditor((s) => s.deleteClip)
  const setSubtitleParam = useEditor((s) => s.setSubtitleParam)
  const setSubtitleText = useEditor((s) => s.setSubtitleText)
  const clearSubtitleTrack = useEditor((s) => s.clearSubtitleTrack)
  const applySubtitleParamToTrack = useEditor((s) => s.applySubtitleParamToTrack)
  const applySubtitleParamsToClips = useEditor((s) => s.applySubtitleParamsToClips)
  const [page, setPage] = useState<Page>('list')
  const [fxCat, setFxCat] = useState<SubtitleFxCategory>('all')
  const favSubtitleIds = useFavorites((s) => s.lists.subtitle)
  const [tick, setTick] = useState(0)
  const [metrics, setMetrics] = useState<MotionGridMetrics>(FALLBACK)
  const [trackId, setTrackId] = useState<string>('')
  const [selText, setSelText] = useState('')
  const [pickedLines, setPickedLines] = useState<string[]>([])
  const [accentPick, setAccentPick] = useState('scale')
  const previewRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; key: string; value: string } | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    // 藏起来（宽 0）、没变都不更新，见 observeMotionGrid
    return observeMotionGrid(el, (next) => setMetrics(keepMotionGridMetrics(next)))
  }, [])

  const timeline = getTimeline(project)
  const fps = Math.max(1, project.fps)
  const subtitleTracks = useMemo(
    () => timeline.tracks.filter((track) => track.kind === 'subtitle'),
    [timeline.tracks]
  )

  useEffect(() => {
    if (page !== 'fx') return
    const id = window.setInterval(() => setTick((value) => value + 1), 60)
    return () => window.clearInterval(id)
  }, [page])

  useEffect(() => {
    if (!menu) return
    const close = (event: PointerEvent | Event): void => {
      // 点在菜单内部不关闭（否则按钮的 click 会被这次 pointerdown 抢先关掉）
      if (menuRef.current && event.target instanceof Node && menuRef.current.contains(event.target)) {
        return
      }
      setMenu(null)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('blur', close)
    }
  }, [menu])

  const rows = useMemo(() => {
    const list: Array<{ clip: Clip; asset: Asset }> = []
    for (const clip of timeline.clips) {
      const asset = project.assets.find((item) => item.id === clip.assetId)
      if (!asset || asset.kind !== 'subtitle') continue
      list.push({ clip, asset })
    }
    return list.sort((a, b) => a.clip.startFrame - b.clip.startFrame)
  }, [project.assets, timeline.clips])

  const selected = rows.find((row) => row.clip.id === selectedClipId) ?? null
  const params = (selected?.clip.subtitle?.params ?? {}) as Record<string, unknown>
  const activeStyle = String(params.style ?? 'default')
  const activeAnim = String(params.anim ?? 'none')

  // 字幕效果页：左侧分类（收藏 / 全部 / 字幕样式 / 进出场动画）决定右边显示哪几组卡片
  const favoriteStyles = useMemo(
    () =>
      pickFavorites(
        favSubtitleIds.filter((id) => id.startsWith('style:')).map((id) => id.slice(6)),
        STYLE_PRESETS,
        (preset) => preset.id
      ),
    [favSubtitleIds]
  )
  const favoriteAnims = useMemo(
    () =>
      pickFavorites(
        favSubtitleIds.filter((id) => id.startsWith('anim:')).map((id) => id.slice(5)),
        ANIM_PRESETS,
        (preset) => preset.id
      ),
    [favSubtitleIds]
  )
  const onFxFavorites = fxCat === FAVORITES_CATEGORY
  const styleCards = onFxFavorites ? favoriteStyles : fxCat === 'all' || fxCat === 'style' ? STYLE_PRESETS : []
  const animCards = onFxFavorites ? favoriteAnims : fxCat === 'all' || fxCat === 'anim' ? ANIM_PRESETS : []
  const targetTrack = (subtitleTracks.some(t => t.id === trackId) ? trackId : null) ??
    subtitleTracks.find(t => !t.locked && !t.muted)?.id ?? subtitleTracks[0]?.id ?? null

  // ── AI 转录字幕：引擎 / 模型 / 音频轨道 ──────────────────────────────
  // API 配置存盘后会自动重读（见 useApiSettings）：在 API 配置里刚启用的转写厂商不用重启就能选
  const asrSettings = useApiSettings('subtitle')
  const [asrEngine, setAsrEngine] = useState<ApiProviderId>('whisper')
  const [asrModel, setAsrModel] = useState('')
  const [asrTrackId, setAsrTrackId] = useState('')
  const epoch = useEditor(s => s.projectEpoch)
  const runKey = epoch + '/' + timeline.id
  const [transcribing, setTranscribing] = useState<string[]>([])
  const asrBusy = transcribing.includes(runKey)

  // 转写模型只在第一次读到配置时取默认值；之后配置刷新（任何窗口存盘都会触发）不能把用户刚选的冲掉
  const asrModelSeeded = useRef(false)
  useEffect(() => {
    if (!asrSettings || asrModelSeeded.current) return
    asrModelSeeded.current = true
    setAsrModel(asrSettings.providers.whisper?.fields?.defaultAsrModel ?? '')
  }, [asrSettings])

  const asrModels = useMemo(() => {
    const config = asrSettings?.providers[asrEngine]
    const all = config?.models ?? []
    // 流式（WebSocket）识别模型没接，列出来只会选了就失败（千问 qwen-audio-…-asr-flash-streaming 这类）
    const asrOnly = all.filter((item) => item.kind === 'asr' && !/streaming/i.test(item.id))
    if (asrOnly.length) return asrOnly
    // 云端厂商的目录里可能只有 defaultAsrModel，把它当唯一选项
    const fallback = config?.fields?.defaultAsrModel
    return fallback ? [{ id: fallback, name: fallback, kind: 'asr' as const }] : []
  }, [asrEngine, asrSettings])

  /**
   * 引擎下拉：两个本地引擎 + 所有声明了 ASR 模型的云厂商。
   *
   * 本地引擎必须手写在前面、并在下面的循环里跳过，不能让它们走云厂商那套逻辑：
   * 那里的 note 是按 CLOUD_ASR_KINDS 算的，本地引擎查不到就会被标成
   * 「这个厂商的 ASR 还没接」并 disabled —— 明明能用却选不了。
   */
  const asrEngines = useMemo(() => {
    const list: Array<{ id: ApiProviderId; label: string; note: string }> = [
      { id: 'whisper', label: 'Whisper（本地 GPU）', note: '' },
      { id: 'sherpa', label: 'Sherpa-ONNX（本地 GPU）', note: '' }
    ]
    if (!asrSettings) return list
    for (const item of API_PROVIDERS) {
      if (item.id === 'whisper' || item.id === 'sherpa') continue
      const config = asrSettings.providers[item.id]
      if (!config) continue
      const hasAsr = (config.models ?? []).some((model) => model.kind === 'asr') || Boolean(config.fields?.defaultAsrModel)
      if (!hasAsr) continue
      list.push({
        id: item.id,
        label: item.name,
        note: CLOUD_ASR_KINDS[item.id] ? '' : (CLOUD_ASR_DEDICATED[item.id] ?? '这个厂商的 ASR 还没接')
      })
    }
    return list
  }, [asrSettings])

  /** 能转写的轨道：音频轨，以及含音频的素材所在的视频轨 */
  const asrTracks = useMemo(() => {
    // A detached picture still points at the original asset. Only the audio
    // copy should be counted, transcribed and used to position new captions.
    const audioIds = new Set(project.assets
      .filter(asset => asset.hasAudio && (asset.kind === 'audio' || asset.kind === 'video'))
      .map(asset => asset.id))
    const sources = new Map<string, Clip[]>()
    for (const clip of timeline.clips) {
      if (!clip.hasAudio || !audioIds.has(clip.assetId) || clipDurationFrames(clip) < 1) continue
      const list = sources.get(clip.trackId) ?? []
      list.push(clip)
      sources.set(clip.trackId, list)
    }
    return timeline.tracks
      .filter(track => track.kind !== 'subtitle' && sources.has(track.id))
      .map(track => ({ track, clips: sources.get(track.id)! }))
  }, [project.assets, timeline.clips, timeline.tracks])

  useEffect(() => {
    if (asrTrackId && asrTracks.some((item) => item.track.id === asrTrackId)) return
    setAsrTrackId(asrTracks[0]?.track.id ?? '')
  }, [asrTrackId, asrTracks])

  /** 转写完成后：把这条轨道上相关片段的转写**落成字幕片段**（与智能体同一套断句逻辑） */
  const cuesFromAsset = (assetId: string, placed: Set<string>) => {
    const cues: Array<{ text: string; sourceClipId: string; startFrame: number; durationFrames: number }> = []
    const editor = useEditor.getState()
    const fps = Math.max(1, editor.project.fps)
    const asset = editor.project.assets.find((item) => item.id === assetId)
    const words = asset?.transcript?.words ?? []
    const owner = editor.project.timelines.find(t => t.id === timeline.id)
    if (!words.length || !owner) return cues
    const clips = owner.clips.filter(clip =>
      clip.hasAudio && clip.assetId === assetId && clip.trackId === asrTrackId)
    const requested = new Set(asrTracks.find(item => item.track.id === asrTrackId)?.clips.map(c => c.id))
    for (const clip of clips) {
      if (!requested.has(clip.id)) continue
      const inRange = words.filter((word) => {
        const start = (word.startMs / 1000) * fps
        return start >= clip.inFrame && start < clip.outFrame
      })
      if (!inRange.length) continue
      // 带上识别器的分句：没标点、停顿短的口播只靠停顿切会几句拼成一条
      const phrases = groupTranscriptPhrases(inRange, undefined, undefined, asset?.transcript?.segments)
      const framed = phrases.map((phrase) => ({
        text: phrase.text,
        startFrame: sourceMsToTimelineFrame(phrase.startMs, clip.startFrame, clip.inFrame, fps),
        endFrame: sourceMsToTimelineFrame(phrase.endMs, clip.startFrame, clip.inFrame, fps)
      }))
      for (const [index, cue] of framed.entries()) {
        // 最短 0.6 秒但不压到下一条：字幕轨重叠会触发避让，后面整串错位
        const next = framed[index + 1]
        const startFrame = Math.max(clip.startFrame, cue.startFrame)
        const key = startFrame + '/' + cue.text.trim()
        const end = clip.startFrame + clipDurationFrames(clip)
        const room = Math.min(end, next?.startFrame ?? end) - startFrame
        if (room <= 0 || placed.has(key)) continue
        const durationFrames = Math.min(room, Math.max(Math.round(fps * 0.6), cue.endFrame - startFrame, 1))
        cues.push({ text: cue.text, startFrame, durationFrames, sourceClipId: clip.id })
        placed.add(key)
      }
    }
    return cues
  }

  const startTranscribe = async (): Promise<void> => {
    if (asrBusy) return
    const input = asrTracks.find(item => item.track.id === asrTrackId)
    const ids = new Set(input?.clips.map(clip => clip.assetId))
    const targets = project.assets.filter(asset => ids.has(asset.id))
    if (!targets.length) {
      useEditor.getState().setStatus('这条轨道上没有可转写的音频素材')
      return
    }
    setTranscribing(keys => [...keys,runKey])
    try {
      // 把选中的引擎/模型写回设置，主进程转写就按它跑
      if (asrSettings && asrModel) {
        /**
         * 存之前现读一份最新的配置再改这一项。
         * 拿面板里那份快照整份写回的话，用户在这之后到「API 配置」里改过的东西（刚启用的厂商、新填的密钥）
         * 会被这份旧快照悄悄盖掉。存完主进程会广播，面板里的 asrSettings 自己会刷新。
         */
        const latest = await window.desktop.getApiSettings().catch(() => asrSettings)
        const provider = latest.providers[asrEngine] ?? latest.providers.whisper
        const next: ApiSettings = {
          ...latest,
          providers: {
            ...latest.providers,
            [asrEngine]: { ...provider, fields: { ...provider.fields, defaultAsrModel: asrModel } }
          }
        }
        // 保存失败会让「记住选的转写模型」失效，下次又要重选 —— 原来完全静默
        await window.desktop.saveApiSettings(next).catch((error: unknown) => {
          uiWarn('subtitle', '保存转写引擎选择失败，下次会恢复成默认', {
            detail: error instanceof Error ? error.message : String(error)
          })
        })
      }
      let done = 0
      for (const asset of targets) {
        if (useEditor.getState().projectEpoch !== epoch) return
        const message = await transcribeOne(asset, false, { providerId: asrEngine, modelId: asrModel })
        useEditor.getState().setStatus(message)
        if (!message.includes('已经转写过')) done += 1
      }
      const editor = useEditor.getState()
      if (editor.projectEpoch !== epoch) return
      const latest = editor.project
      const owner = latest.timelines.find(t => t.id === timeline.id)
      if (!owner?.tracks.some(t => t.id === asrTrackId) || latest.fps !== fps ||
        targets.some(asset => latest.assets.find(a => a.id === asset.id)?.path !== asset.path)) {
        editor.setStatus('目标时间线、源轨、帧率或素材已更换，未插入字幕')
        return
      }
      const texts = new Map(latest.assets.filter(a => a.kind === 'subtitle').map(a => [a.id,a.name]))
      const placed = new Set(owner.clips.filter(c => texts.has(c.assetId)).map(c => c.startFrame + '/' + texts.get(c.assetId)))
      const cues = targets.flatMap(asset => cuesFromAsset(asset.id, placed))
      if (cues.length) {
        const added = editor.addSubtitleClips(cues, {
          timelineId: owner.id, trackId: targetTrack ?? undefined, newTrackIfBusy: true, label: '转录字幕'
        })
        editor.setStatus(added.message)
      } else {
        editor.setStatus(done > 0 ? '转录结束，所选轨道没有可新增的字幕' : '这些素材都已经转写过了')
      }
    } finally {
      setTranscribing(keys => keys.filter(k => k !== runKey))
    }
  }
  const textRows = useMemo(
    () => (targetTrack ? rows.filter((row) => row.clip.trackId === targetTrack) : rows),
    [rows, targetTrack]
  )

  const createSubtitle = (): void => {
    const state = useEditor.getState()
    const result = addSubtitleClip({
      text: '新字幕', timelineId: timeline.id, trackId: targetTrack ?? undefined,
      startFrame: playheadOf(state, timeline.id),
      durationFrames: Math.round(fps * 2)
    })
    state.setStatus(result.message)
  }

  const applyParams = (patch: Record<string, unknown>): void => {
    if (!selected) {
      useEditor.getState().setStatus('先在「字幕」页选中一条字幕')
      return
    }
    for (const [key, value] of Object.entries(patch)) {
      setSubtitleParam(selected.clip.id, key, value as never)
    }
  }

  return (
    <div
      className="asset-library"
      style={
        {
          '--motion-grid-gap': `${MOTION_GAP}px`,
          '--motion-cols': String(metrics.cols),
          '--motion-card-w': `${metrics.cardW}px`,
          '--motion-thumb-w': `${metrics.thumbW}px`,
          '--motion-thumb-h': `${metrics.thumbH}px`
        } as CSSProperties
      }
    >
      <div className="asset-header">
        <div className="asset-tabs">
          <button
            type="button"
            className={`asset-tab${page === 'list' ? ' asset-tab--active' : ''}`}
            onClick={() => setPage('list')}
          >
            字幕
          </button>
          <button
            type="button"
            className={`asset-tab${page === 'fx' ? ' asset-tab--active' : ''}`}
            onClick={() => setPage('fx')}
          >
            字幕效果
          </button>
          <button
            type="button"
            className={`asset-tab${page === 'text' ? ' asset-tab--active' : ''}`}
            onClick={() => setPage('text')}
          >
            字幕文本
          </button>
          <button
            type="button"
            className={`asset-tab${page === 'setting' ? ' asset-tab--active' : ''}`}
            onClick={() => setPage('setting')}
          >
            字幕设置
          </button>
        </div>
        {page === 'fx' || page === 'text' ? (
          <div className="sub-trackbar">
            <select
              value={targetTrack ?? ''}
              onChange={(event) => setTrackId(event.target.value)}
              title={page === 'fx' ? '选择要批量处理的字幕轨' : '选择要全局预览的字幕轨'}
            >
              {subtitleTracks.length === 0 ? <option value="">（无字幕轨）</option> : null}
              {subtitleTracks.map((track) => (
                <option key={track.id} value={track.id}>
                  {track.name}
                </option>
              ))}
            </select>
            {page === 'fx' ? (
              <>
                <button
                  type="button"
                  onClick={() => clearSubtitleTrack(targetTrack, 'all')}
                  title="清掉这条轨上所有字幕的样式与动画"
                >
                  清样式+动画
                </button>
                <button
                  type="button"
                  onClick={() => clearSubtitleTrack(targetTrack, 'style')}
                  title="只清样式，保留动画"
                >
                  只清样式
                </button>
                <button
                  type="button"
                  onClick={() => clearSubtitleTrack(targetTrack, 'anim')}
                  title="只清动画，保留样式"
                >
                  只清动画
                </button>
              </>
            ) : (
              <span className="sub-editor-title">拖选词语 → 底部一行加重点词</span>
            )}
          </div>
        ) : null}
        {/*
          「字幕」页的工具栏（新建 / AI 转录）放在固定的页头里，不放进下面的滚动区：
          面板窄时它会折成两行，放在滚动区里就会跟着字幕列表一起滚走。
        */}
        {page === 'list' ? (
          <div className="sub-topbar">
            <button type="button" className="sub-mini" onClick={createSubtitle}>
              ＋ 播放头加字幕
            </button>
            <span className="sub-asr-label">AI 转录字幕</span>
            <select
              className="sub-select"
              value={asrEngine}
              onChange={(event) => {
                const next = event.target.value as ApiProviderId
                setAsrEngine(next)
                setAsrModel(asrSettings?.providers[next]?.fields?.defaultAsrModel ?? '')
              }}
              title="转录引擎"
            >
              {asrEngines.map((engine) => (
                <option key={engine.id} value={engine.id} disabled={engine.note !== ''}>
                  {engine.note ? `${engine.label}（${engine.note}）` : engine.label}
                </option>
              ))}
            </select>
            <select
              className="sub-select"
              value={asrModel}
              onChange={(event) => setAsrModel(event.target.value)}
              title="转录模型"
            >
              {asrModels.length === 0 ? <option value="">（没扫到模型）</option> : null}
              {asrModels.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.name || model.id}
                </option>
              ))}
            </select>
            <select
              className="sub-select"
              value={asrTrackId}
              onChange={(event) => setAsrTrackId(event.target.value)}
              title="要转录哪条轨道上的音频"
            >
              {asrTracks.length === 0 ? <option value="">（没有带音频的轨道）</option> : null}
              {asrTracks.map((item) => (
                <option key={item.track.id} value={item.track.id}>
                  {item.track.name}（{item.track.kind === 'mixed' ? '混合轨' : item.track.kind === 'audio' ? '音频轨' : '视频轨'} · {item.clips.length} 段）
                </option>
              ))}
            </select>
            <button
              type="button"
              className="sub-mini sub-mini--primary"
              disabled={asrBusy || !asrTrackId}
              onClick={() => void startTranscribe()}
              title="对这条轨道上的素材做词级转写"
            >
              {asrBusy ? '转录中…' : '开始转录'}
            </button>
            <span className="sub-editor-title">
              {selected ? `已选中：${selected.asset.name}` : '点列表项可直接改文字'}
            </span>
          </div>
        ) : null}
      </div>

      <div className="asset-body">
        {page === 'fx' ? (
          <CategoryRail
            label="字幕效果分类"
            items={SUBTITLE_FX_RAIL}
            active={fxCat}
            favoriteCount={favoriteStyles.length + favoriteAnims.length}
            onSelect={(id) => setFxCat(id as SubtitleFxCategory)}
          />
        ) : null}
        <div className="asset-scroll" ref={scrollRef}>
          {page === 'list' ? (
            <>
              {rows.length === 0 ? (
                <p className="asset-note">还没有字幕，点右上「＋ 播放头加字幕」新建一条 2 秒字幕。</p>
              ) : (
                <div className="sub-list">
                  {rows.map(({ clip, asset }) => (
                    <div
                      key={clip.id}
                      className={`sub-item${clip.id === selectedClipId ? ' is-on' : ''}`}
                      onClick={() => {
                        selectClip(clip.id)
                        setPlayhead(clip.startFrame, timeline.id)
                      }}
                      title={`${fmtTime(clip.startFrame, fps)} · ${(clipDurationFrames(clip) / fps).toFixed(1)}s`}
                    >
                      <span className="sub-time">{fmtTime(clip.startFrame, fps)}</span>
                      {/*
                        textarea 而不是 input：字幕可以在属性面板里写成两行，input 设 value 时会删掉换行，
                        在这里点一下再点走（blur）就会把分行冲掉。Enter 仍是「改完了」，Shift+Enter 换行。
                      */}
                      <textarea
                        className="sub-input"
                        rows={Math.min(4, Math.max(1, asset.name.split('\n').length))}
                        defaultValue={asset.name}
                        key={`${clip.id}:${asset.name}`}
                        spellCheck={false}
                        onClick={(event) => event.stopPropagation()}
                        onBlur={(event) => {
                          if (event.target.value !== asset.name) setSubtitleText(clip.id, event.target.value)
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' && !event.shiftKey) {
                            event.preventDefault()
                            event.currentTarget.blur()
                          }
                        }}
                      />
                      <span className="sub-len">{(clipDurationFrames(clip) / fps).toFixed(1)}s</span>
                      <button
                        type="button"
                        className="sub-del"
                        title="删除这条字幕"
                        onClick={(event) => {
                          event.stopPropagation()
                          const result = deleteClip(clip.id)
                          useEditor.getState().setStatus(result.message)
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : null}

          {page === 'fx' ? (
            <>
              <p className="asset-note">
                {onFxFavorites ? '收藏的字幕样式和动画（最近收藏的在前）。鼠标移到卡片上点左上角的 ☆ 收藏，再点一次取消。' : null}
                {onFxFavorites ? <br /> : null}
                {selected ? `点击应用到：${selected.asset.name}` : '未选中字幕：点击先选中，「右键」可应用到整轨。'}
              </p>
              {onFxFavorites && !styleCards.length && !animCards.length ? (
                <p className="asset-note">还没有收藏的字幕效果。把鼠标移到任意样式或动画卡片上，点左上角的 ☆ 就收进来了。</p>
              ) : null}
              {styleCards.length ? (
                <>
                  <div className="sub-section">字幕样式</div>
                  <div className="motion-grid">
                    {styleCards.map((preset) => (
                      <SubtitleCard
                        key={preset.id}
                        style={preset.id}
                        anim={activeAnim}
                        label={preset.label}
                        favId={`style:${preset.id}`}
                        active={activeStyle === preset.id}
                        tick={tick}
                        metrics={metrics}
                        onClick={() => applyParams({ style: preset.id })}
                        onApplyTrack={(event) =>
                          setMenu({ x: event.clientX, y: event.clientY, key: 'style', value: preset.id })
                        }
                      />
                    ))}
                  </div>
                </>
              ) : null}
              {animCards.length ? (
                <>
                  <div className="sub-section">进场 / 出场动画</div>
                  <div className="motion-grid">
                    {animCards.map((preset) => (
                      <SubtitleCard
                        key={preset.id}
                        style={activeStyle}
                        anim={preset.id}
                        label={preset.label}
                        favId={`anim:${preset.id}`}
                        active={activeAnim === preset.id}
                        tick={tick}
                        metrics={metrics}
                        onClick={() => applyParams({ anim: preset.id })}
                        onApplyTrack={(event) =>
                          setMenu({ x: event.clientX, y: event.clientY, key: 'anim', value: preset.id })
                        }
                      />
                    ))}
                  </div>
                </>
              ) : null}
            </>
          ) : null}

          {page === 'text' ? (
            <>
              {textRows.length === 0 ? (
                <p className="asset-note">这条字幕轨上还没有字幕。</p>
              ) : (
                <div
                  className="sub-preview"
                  ref={previewRef}
                  onMouseUp={() => {
                    const selection = window.getSelection()
                    const picked = selection?.toString().replace(/\s+/g, ' ').trim() ?? ''
                    if (!selection || selection.isCollapsed || !picked) {
                      setSelText('')
                      setPickedLines([])
                      return
                    }
                    const range = selection.getRangeAt(0)
                    const nodes = previewRef.current?.querySelectorAll<HTMLElement>('.sub-preview-line')
                    const ids: string[] = []
                    nodes?.forEach((node) => {
                      if (!range.intersectsNode(node)) return
                      const id = node.dataset.clip
                      if (id) ids.push(id)
                    })
                    setSelText(picked)
                    setPickedLines(ids)
                  }}
                >
                  {textRows.map(({ clip, asset }) => (
                    <div
                      key={clip.id}
                      data-clip={clip.id}
                      className={`sub-preview-line${clip.id === selectedClipId ? ' is-on' : ''}${pickedLines.includes(clip.id) ? ' is-picked' : ''
                        }`}
                      title={`${fmtTime(clip.startFrame, fps)} · ${(clipDurationFrames(clip) / fps).toFixed(1)}s`}
                      onClick={() => {
                        selectClip(clip.id)
                        setPlayhead(clip.startFrame, timeline.id)
                      }}
                    >
                      <span className="sub-preview-time">{fmtTime(clip.startFrame, fps)}</span>
                      <span className="sub-preview-text">{asset.name}</span>
                      {clip.subtitle?.params?.keyword ? (
                        <span className="sub-preview-badge">重点「{String(clip.subtitle.params.keyword)}」</span>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}

              {/* 底部只有一行：已选词语 + 强调方式 + 加入重点词（只作用于被选中的字幕行） */}
              <div className="sub-batch sub-sticky-bottom">
                <span className="sub-sel" title={selText}>
                  {selText
                    ? `已选「${selText}」· ${pickedLines.length} 行`
                    : '在上方拖选词语（可跨行多选）'}
                </span>
                <select
                  value={accentPick}
                  onChange={(event) => setAccentPick(event.target.value)}
                  title="重点词的表现方式"
                >
                  {ACCENT_OPTIONS.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selText || !pickedLines.length}
                  onClick={() => {
                    const word = selText.trim()
                    if (!word || !pickedLines.length) return
                    pickedLines.forEach((id) => {
                      const row = rows.find((item) => item.clip.id === id)
                      if (!row) return
                      const existing = String(row.clip.subtitle?.params?.keyword ?? '')
                      const list = existing
                        .split(/[,，]/)
                        .map((item) => item.trim())
                        .filter(Boolean)
                      if (!list.includes(word)) list.push(word)
                      applySubtitleParamsToClips([id], {
                        keyword: list.join('，'),
                        accentMode: accentPick,
                        accentScale: accentPick === 'scale' ? 1.3 : 1
                      })
                    })
                    useEditor.getState().setStatus(`已把「${word}」标为 ${pickedLines.length} 行字幕的重点词`)
                  }}
                >
                  加入重点词
                </button>
                <button
                  type="button"
                  disabled={!pickedLines.length}
                  onClick={() => {
                    applySubtitleParamsToClips(pickedLines, { keyword: '' })
                    useEditor.getState().setStatus(`已清掉所选 ${pickedLines.length} 行的重点词`)
                  }}
                  title="只清掉被选中行上的重点词"
                >
                  清所选重点词
                </button>
              </div>
            </>
          ) : null}

          {page === 'setting' ? (
            <>
              <p className="asset-note">
                {selected ? `正在编辑：${selected.asset.name}` : '先在「字幕」页选中一条字幕，再调整下面参数。'}
              </p>
              <div className="sub-editor">
                <div className="sub-grid2">
                  <label className="sub-inline-item">
                    <span>主色</span>
                    <ColorInput
                      disabled={!selected}
                      value={hexOf(params.color, '#ffffff')}
                      onChange={(color) => applyParams({ color })}
                    />
                    <em />
                  </label>
                  <label className="sub-inline-item">
                    <span>强调色</span>
                    <ColorInput
                      disabled={!selected}
                      value={hexOf(params.accentColor, '#ffd400')}
                      onChange={(color) => applyParams({ accentColor: color })}
                    />
                    <em />
                  </label>
                  {params.accentMode === 'block' && <label className="sub-inline-item">
                    <span>色块内字色</span>
                    <ColorInput disabled={!selected} value={hexOf(params.blockTextColor,hexOf(params.color,'#ffffff'))}
                      onChange={(color) => applyParams({blockTextColor:color})} />
                    <em />
                  </label>}
                  <label className="sub-inline-item">
                    <span>字体</span>
                    {/* 选项从 fontKit 的注册表派生：原来这里和 Inspector 各写死一份五个
                      option，加一档字体要改 8 个地方，还容易漏掉某一处 */}
                    <select
                      disabled={!selected}
                      value={String(params.font ?? 'sans')}
                      onChange={(event) => applyParams({ font: event.target.value })}
                    >
                      {fontOptions().map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                    <em />
                  </label>
                  <label className="sub-inline-item">
                    <span>字重</span>
                    <select
                      disabled={!selected}
                      value={String(params.weight ?? 600)}
                      onChange={(event) => applyParams({ weight: Number(event.target.value) })}
                    >
                      <option value="300">细</option>
                      <option value="400">常规</option>
                      <option value="600">中粗</option>
                      <option value="800">粗</option>
                      <option value="900">特粗</option>
                    </select>
                    <em />
                  </label>
                  <label className="sub-inline-item">
                    <span>对齐</span>
                    <select
                      disabled={!selected}
                      value={String(params.align ?? 'center')}
                      onChange={(event) => applyParams({ align: event.target.value })}
                    >
                      <option value="center">居中</option>
                      <option value="left">左对齐</option>
                      <option value="right">右对齐</option>
                    </select>
                    <em />
                  </label>
                  <label className="sub-inline-item">
                    <span>缓动</span>
                    <select
                      disabled={!selected}
                      value={String(params.ease ?? 'easeOut')}
                      onChange={(event) => applyParams({ ease: event.target.value })}
                    >
                      {EASE_OPTIONS.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <em />
                  </label>
                  <label className="sub-inline-item">
                    <span>出场方式</span>
                    <select
                      disabled={!selected}
                      value={String(params.outMode ?? 'fade')}
                      onChange={(event) => applyParams({ outMode: event.target.value })}
                    >
                      {OUT_OPTIONS.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <em />
                  </label>
                  <label className="sub-inline-item">
                    <span>强调方式</span>
                    <select
                      disabled={!selected}
                      value={String(params.accentMode ?? 'color')}
                      onChange={(event) => applyParams({ accentMode: event.target.value })}
                    >
                      {ACCENT_OPTIONS.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <em />
                  </label>
                  <label className="sub-inline-item">
                    <span>关键词</span>
                    <input
                      type="text"
                      disabled={!selected}
                      defaultValue={String(params.keyword ?? '')}
                      placeholder="要高亮的词"
                      onBlur={(event) => applyParams({ keyword: event.target.value })}
                    />
                    <em />
                  </label>
                  <label className="sub-inline-item">
                    <span>字号</span>
                    <input
                      type="range"
                      min={0.5}
                      max={2.5}
                      step={0.05}
                      disabled={!selected}
                      value={Number(params.scale ?? 1)}
                      onChange={(event) => applyParams({ scale: Number(event.target.value) })}
                    />
                    <em>{Number(params.scale ?? 1).toFixed(2)}×</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>水平位置</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      disabled={!selected}
                      value={Number(params.x ?? 0.5)}
                      onChange={(event) => applyParams({ x: Number(event.target.value) })}
                    />
                    <em>{Math.round(Number(params.x ?? 0.5) * 100)}%</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>垂直位置</span>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.01}
                      disabled={!selected}
                      value={Number(params.y ?? 0.86)}
                      onChange={(event) => applyParams({ y: Number(event.target.value) })}
                    />
                    <em>{Math.round(Number(params.y ?? 0.86) * 100)}%</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>最大宽度</span>
                    <input
                      type="range"
                      min={0.3}
                      max={1}
                      step={0.01}
                      disabled={!selected}
                      value={Number(params.maxWidth ?? 0.92)}
                      onChange={(event) => applyParams({ maxWidth: Number(event.target.value) })}
                    />
                    <em>{Math.round(Number(params.maxWidth ?? 0.92) * 100)}%</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>字距</span>
                    <input
                      type="range"
                      min={0}
                      max={0.4}
                      step={0.005}
                      disabled={!selected}
                      value={Number(params.letterSpacing ?? 0)}
                      onChange={(event) => applyParams({ letterSpacing: Number(event.target.value) })}
                    />
                    <em>{Number(params.letterSpacing ?? 0).toFixed(2)}</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>行距</span>
                    <input
                      type="range"
                      min={0.8}
                      max={2.2}
                      step={0.05}
                      disabled={!selected}
                      value={Number(params.lineHeight ?? 1.18)}
                      onChange={(event) => applyParams({ lineHeight: Number(event.target.value) })}
                    />
                    <em>{Number(params.lineHeight ?? 1.18).toFixed(2)}</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>描边</span>
                    <input
                      type="range"
                      min={0}
                      max={0.5}
                      step={0.01}
                      disabled={!selected}
                      value={Number(params.strokeWidth ?? 0.12)}
                      onChange={(event) => applyParams({ strokeWidth: Number(event.target.value) })}
                    />
                    <em>{Number(params.strokeWidth ?? 0.12).toFixed(2)}</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>描边色</span>
                    <ColorInput
                      disabled={!selected}
                      value={hexOf(params.strokeColor, '#0b1020')}
                      onChange={(color) => applyParams({ strokeColor: color })}
                    />
                    <em />
                  </label>
                  <label className="sub-inline-item">
                    <span>发光</span>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.01}
                      disabled={!selected}
                      value={Number(params.glow ?? (params.style === 'neon' ? 0.6 : 0))}
                      onChange={(event) => applyParams({ glow: Number(event.target.value) })}
                    />
                    <em>{Number(params.glow ?? 0).toFixed(2)}</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>发光色</span>
                    <ColorInput
                      disabled={!selected}
                      value={hexOf(params.glowColor, '#7dd3fc')}
                      onChange={(color) => applyParams({ glowColor: color })}
                    />
                    <em />
                  </label>
                  <label className="sub-inline-item">
                    <span>阴影模糊</span>
                    <input
                      type="range"
                      min={0}
                      max={1.2}
                      step={0.01}
                      disabled={!selected}
                      value={Number(params.shadowBlur ?? 0.18)}
                      onChange={(event) => applyParams({ shadowBlur: Number(event.target.value) })}
                    />
                    <em>{Number(params.shadowBlur ?? 0.18).toFixed(2)}</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>阴影颜色</span>
                    <ColorInput
                      disabled={!selected}
                      value={hexOf(params.shadowColor, '#000000')}
                      onChange={(color) => applyParams({ shadowColor: color })}
                    />
                    <em />
                  </label>
                  <label className="sub-inline-item">
                    <span>阴影偏移</span>
                    <input
                      type="range"
                      min={0}
                      max={0.4}
                      step={0.01}
                      disabled={!selected}
                      value={Number(params.shadowY ?? 0.04)}
                      onChange={(event) => applyParams({ shadowY: Number(event.target.value) })}
                    />
                    <em>{Number(params.shadowY ?? 0.04).toFixed(2)}</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>背景色</span>
                    <ColorInput
                      disabled={!selected}
                      value={hexOf(params.bgColor, params.style === 'block' ? '#ffd400' : '#000000')}
                      onChange={(color) => applyParams({ bgColor: color })}
                    />
                    <em />
                  </label>
                  <label className="sub-inline-item">
                    <span>背景内边距</span>
                    <input
                      type="range"
                      min={0}
                      max={1.4}
                      step={0.01}
                      disabled={!selected}
                      value={Number(params.bgPad ?? 0.5)}
                      onChange={(event) => applyParams({ bgPad: Number(event.target.value) })}
                    />
                    <em>{Number(params.bgPad ?? 0.5).toFixed(2)}</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>斜体</span>
                    <select
                      disabled={!selected}
                      value={params.italic ? '1' : '0'}
                      onChange={(event) => applyParams({ italic: event.target.value === '1' })}
                    >
                      <option value="0">正常</option>
                      <option value="1">斜体</option>
                    </select>
                    <em />
                  </label>
                  <label className="sub-inline-item">
                    <span>打字机光标</span>
                    <select
                      disabled={!selected}
                      value={params.cursor === false ? '0' : params.cursor === true ? '1' : 'auto'}
                      onChange={(event) =>
                        applyParams({
                          cursor: event.target.value === 'auto' ? undefined : event.target.value === '1'
                        })
                      }
                    >
                      <option value="auto">自动</option>
                      <option value="1">显示</option>
                      <option value="0">隐藏</option>
                    </select>
                    <em />
                  </label>
                  <label className="sub-inline-item">
                    <span>动画计时</span>
                    <select
                      disabled={!selected}
                      value={String(params.animMode ?? 'seconds')}
                      onChange={(event) => applyParams({ animMode: event.target.value })}
                    >
                      <option value="seconds">固定秒数</option>
                      <option value="ratio">按片段比例</option>
                    </select>
                    <em />
                  </label>
                  <label className="sub-inline-item">
                    <span>进场占比</span>
                    <input
                      type="range"
                      min={0.02}
                      max={0.5}
                      step={0.01}
                      disabled={!selected}
                      value={Number(params.animRatio ?? 0.15)}
                      onChange={(event) => applyParams({ animRatio: Number(event.target.value) })}
                    />
                    <em>{Math.round(Number(params.animRatio ?? 0.15) * 100)}%</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>出场占比</span>
                    <input
                      type="range"
                      min={0}
                      max={0.5}
                      step={0.01}
                      disabled={!selected}
                      value={Number(params.outRatio ?? 0.12)}
                      onChange={(event) => applyParams({ outRatio: Number(event.target.value) })}
                    />
                    <em>{Math.round(Number(params.outRatio ?? 0.12) * 100)}%</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>副行字重</span>
                    <select
                      disabled={!selected}
                      value={String(params.secondWeight ?? 500)}
                      onChange={(event) => applyParams({ secondWeight: Number(event.target.value) })}
                    >
                      <option value="300">细</option>
                      <option value="400">常规</option>
                      <option value="500">中</option>
                      <option value="700">粗</option>
                    </select>
                    <em />
                  </label>
                  <label className="sub-inline-item">
                    <span>副行延后</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      disabled={!selected}
                      value={Number(params.secondDelay ?? 0.1)}
                      onChange={(event) => applyParams({ secondDelay: Number(event.target.value) })}
                    />
                    <em>{Number(params.secondDelay ?? 0.1).toFixed(2)}s</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>背景</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      disabled={!selected}
                      value={Number(params.bgOpacity ?? 0.72)}
                      onChange={(event) => applyParams({ bgOpacity: Number(event.target.value) })}
                    />
                    <em>{Number(params.bgOpacity ?? 0.72).toFixed(2)}</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>圆角</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      disabled={!selected}
                      value={Number(params.bgRadius ?? 0)}
                      onChange={(event) => applyParams({ bgRadius: Number(event.target.value) })}
                    />
                    <em>{Number(params.bgRadius ?? 0).toFixed(2)}</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>进场时长</span>
                    <input
                      type="range"
                      min={0.1}
                      max={2}
                      step={0.05}
                      disabled={!selected}
                      value={Number(params.animSec ?? 0.35)}
                      onChange={(event) => applyParams({ animSec: Number(event.target.value) })}
                    />
                    <em>{Number(params.animSec ?? 0.35).toFixed(2)}s</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>出场时长</span>
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      disabled={!selected}
                      value={Number(params.outSec ?? 0.25)}
                      onChange={(event) => applyParams({ outSec: Number(event.target.value) })}
                    />
                    <em>{Number(params.outSec ?? 0.25).toFixed(2)}s</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>副行文字</span>
                    <input
                      type="text"
                      disabled={!selected}
                      defaultValue={String(params.secondText ?? '')}
                      placeholder="双语 / 翻译行"
                      onBlur={(event) => applyParams({ secondText: event.target.value })}
                    />
                    <em />
                  </label>
                  <label className="sub-inline-item">
                    <span>副行字号</span>
                    <input
                      type="range"
                      min={0.35}
                      max={1.6}
                      step={0.01}
                      disabled={!selected}
                      value={Number(params.secondScale ?? 0.7)}
                      onChange={(event) => applyParams({ secondScale: Number(event.target.value) })}
                    />
                    <em>{Number(params.secondScale ?? 0.7).toFixed(2)}×</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>副行颜色</span>
                    <ColorInput
                      disabled={!selected}
                      value={hexOf(params.secondColor, '#e5e7eb')}
                      onChange={(color) => applyParams({ secondColor: color })}
                    />
                    <em />
                  </label>
                  <label className="sub-inline-item">
                    <span>副行间距</span>
                    <input
                      type="range"
                      min={0}
                      max={1.2}
                      step={0.01}
                      disabled={!selected}
                      value={Number(params.secondGap ?? 0.35)}
                      onChange={(event) => applyParams({ secondGap: Number(event.target.value) })}
                    />
                    <em>{Number(params.secondGap ?? 0.35).toFixed(2)}</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>强调放大</span>
                    <input
                      type="range"
                      min={1}
                      max={2}
                      step={0.01}
                      disabled={!selected}
                      value={Number(params.accentScale ?? 1.25)}
                      onChange={(event) => applyParams({ accentScale: Number(event.target.value) })}
                    />
                    <em>{Number(params.accentScale ?? 1.25).toFixed(2)}×</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>滚动变暗</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      disabled={!selected}
                      value={Number(params.rollDim ?? 0.78)}
                      onChange={(event) => applyParams({ rollDim: Number(event.target.value) })}
                    />
                    <em>{Number(params.rollDim ?? 0.78).toFixed(2)}</em>
                  </label>
                  <label className="sub-inline-item">
                    <span>滚动模糊</span>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.01}
                      disabled={!selected}
                      value={Number(params.rollBlur ?? 0.55)}
                      onChange={(event) => applyParams({ rollBlur: Number(event.target.value) })}
                    />
                    <em>{Number(params.rollBlur ?? 0.55).toFixed(2)}</em>
                  </label>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>

      {menu ? (
        <div
          className="sub-menu"
          ref={menuRef}
          style={{ left: menu.x, top: menu.y }}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              applyParams({ [menu.key]: menu.value })
              useEditor.getState().setStatus('已应用到选中字幕')
              setMenu(null)
            }}
            disabled={!selected}
          >
            应用到选中字幕
          </button>
          <button
            type="button"
            onClick={() => {
              applySubtitleParamToTrack(targetTrack, menu.key, menu.value as never)
              setMenu(null)
            }}
          >
            应用到整轨（{subtitleTracks.find((track) => track.id === targetTrack)?.name ?? '全部字幕'}）
          </button>
          <button
            type="button"
            onClick={() => {
              applySubtitleParamToTrack(null, menu.key, menu.value as never)
              setMenu(null)
            }}
          >
            应用到所有字幕
          </button>
        </div>
      ) : null}
    </div>
  )
}
