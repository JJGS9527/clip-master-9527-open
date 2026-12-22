/**
 * 3D合成页的「输出画面」：一个专门的预览引擎，跑一份合成出来的工程 ——
 * 原工程 + 一条只放这个 3D合成片段的时间线（片段从 0 帧开始、不裁剪、不变换）。
 *
 * 和剪辑页预览、导出走的是同一条路（renderCompoundLayer → renderScene3dLayer），所以三处画面一致。
 * 3D 视口要的平面贴图（各层画面、文字、纯色、投影剪影）也从这个引擎拿（scene3dImages），不用另外再解一遍视频。
 *
 * 拖动中的草稿（scene3dStore.draft）只换进这份合成工程，不进真工程：剪辑页完全不知道有人在拖。
 */
import { PreviewEngine, onEffectFontsLoaded, onMotionImagesChanged, previewLog, type FootageInfo } from '@kb/preview-engine'
import { compoundAssetOfTimeline, syncTimelineTracks, type Project, type Scene3d, type Timeline } from '@kb/project-schema'
import { useEditor } from '../../store'
import { useScene3d } from '../../store/scene3dStore'
import { useSettings } from '../../store/settingsStore'

export const OUT_TIMELINE_ID = 'scene3d-out'
/** 合成工程里宿主片段的 id：引擎按「宿主片段@子时间线#输入节点」缓存每一层，视口按它取图 */
export const OUT_HOST_ID = 'scene3d-host'
const OUT_TRACK_ID = 'scene3d-v1'

/** 最近建的、还没释放的那个（自动化自检读各层画面用，见 perfProbe.ts） */
let current: Scene3dSession | null = null

export function currentScene3dSession(): Scene3dSession | null {
  return current
}

export class Scene3dSession {
  readonly canvas: HTMLCanvasElement
  readonly childId: string
  private readonly engine: PreviewEngine
  private source: Project | null = null
  private sourceDraft: Scene3d | null = null
  private outTimeline: Timeline | null = null
  private outKey = ''
  private length = 1
  private readonly paintListeners = new Set<() => void>()
  private readonly stops: Array<() => void> = []
  /** 用户自己按的暂停：播到头自动停的那一下要绕回开头接着放，用户按的不绕 */
  private userPaused = false
  private disposed = false

  constructor(childId: string, project: Project) {
    this.childId = childId
    this.canvas = document.createElement('canvas')
    this.canvas.className = 's3d-output-canvas'
    this.canvas.width = project.width
    this.canvas.height = project.height
    const composed = this.compose(project, null)
    this.source = project
    this.engine = new PreviewEngine(
      this.canvas,
      composed,
      window.desktop.toMediaUrl,
      (frame) => {
        // 只在播放中往外报：暂停时的跳转是外面发起的，回头再写一遍没意义
        if (this.engine?.clock.playing) useScene3d.getState().setFrame(frame)
      },
      () => this.onStopped(),
      OUT_TIMELINE_ID,
      // depth 0 = 不接管全局卡点解析器（那归剪辑页主预览）；audible = 播放时出声
      { depth: 0, audible: true }
    )
    this.engine.setPreferProxies(useSettings.getState().proxy.enabled)
    this.engine.setVolume(useEditor.getState().previewVolume)
    this.engine.clock.setMaxFrame(this.length - 1)
    this.stops.push(this.engine.onPaint(() => this.notifyPaint()))
    this.stops.push(onMotionImagesChanged(() => this.redraw()))
    this.stops.push(onEffectFontsLoaded(() => this.redraw()))
    const frame = Math.min(this.length - 1, useScene3d.getState().frame)
    this.engine.clock.frame = frame
    void this.engine.drawFrame(frame)
    current = this
    previewLog.info('scene3d', '3D合成页输出画面已建', { 子时间线: childId, 长度帧: this.length })
  }

  /** 合成工程：草稿换进子时间线，再加一条只放这个片段的时间线（这条时间线对象尽量复用，引擎才认得出「各层没变」） */
  private compose(project: Project, draft: Scene3d | null): Project {
    const asset = compoundAssetOfTimeline(project, this.childId)
    const length = Math.max(1, asset?.durationFrames ?? 1)
    this.length = length
    const key = `${asset?.id ?? ''}|${length}|${asset?.hasAudio ? 1 : 0}`
    if (!this.outTimeline || this.outKey !== key) {
      this.outKey = key
      this.outTimeline = syncTimelineTracks({
        id: OUT_TIMELINE_ID,
        name: '3D合成输出',
        // 带一条空字幕轨：时间线没有字幕轨时 schema 每次都会补一条并记日志
        tracks: [
          { id: 'scene3d-s1', kind: 'subtitle', name: 'S1', muted: false, solo: false, locked: false, audioFolded: false },
          { id: OUT_TRACK_ID, kind: 'video', name: 'V1', muted: false, solo: false, locked: false, audioFolded: false }
        ],
        clips: asset
          ? [
            {
              id: OUT_HOST_ID,
              assetId: asset.id,
              trackId: OUT_TRACK_ID,
              startFrame: 0,
              inFrame: 0,
              outFrame: length,
              volume: 1,
              opacity: 1,
              hasVideo: true,
              hasAudio: asset.hasAudio
            }
          ]
          : []
      })
    }
    const timelines = draft
      ? project.timelines.map((timeline) => (timeline.id === this.childId ? { ...timeline, scene3d: draft } : timeline))
      : project.timelines
    return { ...project, timelines: [...timelines, this.outTimeline], activeTimelineId: OUT_TIMELINE_ID }
  }

  get frames(): number {
    return this.length
  }

  get playing(): boolean {
    return this.engine.clock.playing
  }

  /** 工程或草稿变了：换进引擎，暂停中就重画当前帧 */
  setSource(project: Project, draft: Scene3d | null): void {
    if (this.disposed || (project === this.source && draft === this.sourceDraft)) return
    this.source = project
    this.sourceDraft = draft
    if (this.canvas.width !== project.width || this.canvas.height !== project.height) {
      this.canvas.width = project.width
      this.canvas.height = project.height
    }
    this.engine.setProject(this.compose(project, draft), OUT_TIMELINE_ID)
    // setProject 会按时间线长度设上限；停在最后一帧上，而不是片段之后那一帧（那里是空的）
    this.engine.clock.setMaxFrame(this.length - 1)
    this.redraw()
  }

  private redraw(): void {
    if (this.disposed || this.engine.clock.playing) return
    // 合并重画：拖数值 / 取色 / 拖操纵器时草稿一直在变，同时只有一次合成在跑，排着的只画最新的（见引擎 requestPresent）
    this.engine.requestPresent(this.engine.clock.frame)
  }

  seek(frame: number): void {
    if (this.disposed) return
    const target = Math.max(0, Math.min(this.length - 1, Math.round(frame)))
    if (this.engine.clock.playing) {
      if (Math.abs(this.engine.clock.frame - target) > 1) this.engine.clock.seek(target)
      return
    }
    if (this.engine.clock.frame === target) return
    this.engine.scheduleScrub(target)
  }

  play(fromFrame: number): void {
    if (this.disposed || this.engine.clock.playing) return
    this.userPaused = false
    const start = Math.max(0, Math.min(this.length - 1, Math.round(fromFrame)))
    this.engine.clock.frame = start >= this.length - 1 ? 0 : start
    this.engine.clock.play()
  }

  pause(): void {
    if (this.disposed || !this.engine.clock.playing) return
    this.userPaused = true
    this.engine.clock.pause()
  }

  setVolume(volume: number): void {
    this.engine.setVolume(volume)
  }

  private onStopped(): void {
    if (this.disposed) return
    const atEnd = this.engine.clock.frame >= this.length - 1
    if (!this.userPaused && atEnd && useScene3d.getState().playing) {
      // 播到头：绕回开头接着放（做动画要一遍遍看）
      requestAnimationFrame(() => {
        if (this.disposed || !useScene3d.getState().playing) return
        this.engine.clock.frame = 0
        useScene3d.getState().setFrame(0)
        this.engine.clock.play()
      })
      return
    }
    useScene3d.getState().setFrame(this.engine.clock.frame)
    useScene3d.getState().setPlaying(false)
  }

  /** 最近一帧画好的图（图像节点 id → 画布；投影剪影的键以 `~shadow:` 开头），视口拿去当贴图 */
  images(): Map<string, HTMLCanvasElement> {
    return this.engine.scene3dImages(OUT_HOST_ID, this.childId)
  }

  /** 最近一帧里抠像 / 平面跟踪节点对着的素材：素材画面在图里的位置、素材时间、这一帧的四角（视口编辑层按它对齐） */
  footage(): Map<string, FootageInfo> {
    return this.engine.scene3dFootage(OUT_HOST_ID, this.childId)
  }

  onPaint(listener: () => void): () => void {
    this.paintListeners.add(listener)
    return () => {
      this.paintListeners.delete(listener)
    }
  }

  private notifyPaint(): void {
    for (const listener of this.paintListeners) {
      try {
        listener()
      } catch (error) {
        previewLog.error('scene3d', '视口跟着输出画面刷新时出错', error, {})
      }
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    if (current === this) current = null
    for (const stop of this.stops) stop()
    this.paintListeners.clear()
    this.engine.dispose()
    previewLog.info('scene3d', '3D合成页输出画面已释放', { 子时间线: this.childId })
  }
}
