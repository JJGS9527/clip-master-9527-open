import { getTimelineDurationFrames } from '@kb/composition-graph'
import {
  PreviewEngine,
  TRACK_IDS,
  onEffectFontsLoaded,
  onFaceMeshesChanged,
  onMotionImagesChanged,
  onRotoMasksChanged,
  previewLog,
  setFaceMeshResolver,
  setMotionImageResolver,
  setRotoResolver,
  usesStrokePath
} from '@kb/preview-engine'
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { recordingPreviewActive, subscribeRecordingPreview } from '../lib/tutorialResolution'
import { hookPreviewFileLog } from '../lib/appLog'
import { playheadOf, useEditor } from '../store'
import { useSettings } from '../store/settingsStore'
import { useScene3d } from '../store/scene3dStore'
import { livePlayhead, publishPlayhead, subscribePlayhead } from '../lib/playheadBus'
import { registerPreviewEngine } from '../lib/perfProbe'
import { seekActiveTimeline } from '../lib/shortcuts/editorCommands'
import { uiFail } from '../lib/uiLog'
import { MonitorStage } from './MonitorStage'
import { PreviewDebugHud } from './PreviewDebugHud'
import { PreviewDoodle } from './PreviewDoodle'
import { MeshWarpOverlay } from './MeshWarpOverlay'
import { CornerWarpOverlay } from './CornerWarpOverlay'
import { PlanarTrackOverlay } from './PlanarTrackOverlay'
import { PreviewGuides, PreviewGuidesButton } from './PreviewGuides'
import { TransportBar } from './TransportBar'

function clampNum(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min))
}

/** 播放期间 store 的同步间隔（毫秒）。4Hz 足够让读「当前帧」的逻辑不出错，又不会拖垮渲染。 */
const STORE_SYNC_MS = 250

export function Preview() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<PreviewEngine | null>(null)
  /** 当前引擎实例是按哪个 projectEpoch 建的，见下面 epoch effect 的说明 */
  const engineEpochRef = useRef(-1)
  const lastStoreSyncRef = useRef(0)
  const project = useEditor((s) => s.project)
  const activeId = project.activeTimelineId
  /** 只在换工程时递增。用来把「换工程要重建源」和「改内容不能重建源」分开，见下面那个 effect */
  const projectEpoch = useEditor((s) => s.projectEpoch)
  const playing = useEditor((s) => s.playing)
  const scrubbing = useEditor((s) => s.scrubbing)
  const previewVolume = useEditor((s) => s.previewVolume)
  /** 诊断日志面板的开关（设置 → 诊断 / 日志）。默认关，见 ProjectSettings.showPreviewHud */
  const showPreviewHud = useSettings((s) => s.project.showPreviewHud)
  /** 3D合成页盖在剪辑页上面时，工程变了也不重画（显卡留给 3D 页），回到剪辑页补画一次 */
  const workspacePage = useScene3d((s) => s.page)
  const staleRef = useRef(false)
  const gpu = useEditor((s) => s.gpu)
  const setPlaying = useEditor((s) => s.setPlaying)
  const requestPlay = useEditor((s) => s.requestPlay)
  const setPreviewVolume = useEditor((s) => s.setPreviewVolume)
  const setProjectAspect = useEditor((s) => s.setProjectAspect)
  const duration = getTimelineDurationFrames(project, activeId)
  const selectedClipId = useEditor((s) => s.selectedClipId)
  const doodleClip = useMemo(() => {
    if (!selectedClipId) return null
    for (const timeline of project.timelines) {
      const clip = timeline.clips.find((item) => item.id === selectedClipId)
      // 跟踪效果的区域编辑层也挂在这里（属性面板点「框选区域」才显示）
      if (clip) return usesStrokePath(clip.effect?.id) || TRACK_IDS.has(clip.effect?.id ?? '') ? clip : null
    }
    return null
  }, [project, selectedClipId])

  useEffect(() => {
    hookPreviewFileLog()
  }, [])

  useEffect(() => {
    if (!gpu) return
    previewLog.setGpu({
      canvas: gpu.chromium.canvas,
      compositing: gpu.chromium.compositing,
      videoDecode: gpu.chromium.videoDecode,
      nvenc: gpu.hasNvenc
    })
    if (!('mediaCapabilities' in navigator)) return
    void navigator.mediaCapabilities
      .decodingInfo({
        type: 'file',
        video: {
          contentType: 'video/mp4; codecs="avc1.640028"',
          width: project.width,
          height: project.height,
          bitrate: 8_000_000,
          framerate: project.fps
        }
      })
      .then((info) => {
        previewLog.setGpu({
          canvas: gpu.chromium.canvas,
          compositing: gpu.chromium.compositing,
          videoDecode: gpu.chromium.videoDecode,
          nvenc: gpu.hasNvenc,
          decodePreferred: info.powerEfficient ? 'hardware' : 'software'
        })
      })
      .catch((error: unknown) => {
        // 解码能力探测失败 → HUD 里的「片源偏好」会一直是 unknown，
        // 排查「为什么预览这么卡」时会少一条关键信息
        uiFail('preview', '解码能力探测失败，HUD 的片源偏好会显示 unknown', error, {
          尺寸: `${project.width}x${project.height}`,
          fps: project.fps
        })
      })
  }, [gpu, project.fps, project.height, project.width])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const state = useEditor.getState()
    const engine = new PreviewEngine(
      canvas,
      state.project,
      window.desktop.toMediaUrl,
      // 播放期间**不再每帧写 store**。每帧写 store 会让 zustand 全键 diff + Timeline/
      // Inspector/TransportBar 全树重渲染 30 次/秒，主线程被 React 提交吃满，
      // 解码和 Canvas 合成拿不到预算，画面就掉帧。
      // 现在只往播放头总线广播（订阅方命令式改 transform），store 按 4Hz 低频同步，
      // 供那些真的要读「当前帧」的业务逻辑（加标记、分割、AI 工具）使用。
      (frame) => {
        const timelineId = useEditor.getState().project.activeTimelineId
        publishPlayhead(timelineId, frame)
        const now = performance.now()
        if (now - lastStoreSyncRef.current < STORE_SYNC_MS) return
        lastStoreSyncRef.current = now
        useEditor.getState().setPlayhead(frame, timelineId)
      },
      () => {
        // 暂停时必须把**精确**的落点写回 store：低频同步可能差几十毫秒，
        // 而暂停之后的所有操作（分割、加标记）都以 store 为准。
        const engineNow = engineRef.current
        const timelineId = useEditor.getState().project.activeTimelineId
        if (engineNow) useEditor.getState().setPlayhead(engineNow.clock.frame, timelineId)
        setPlaying(false)
      },
      state.project.activeTimelineId
    )
    engine.setVolume(state.previewVolume)
    // 在第一次画之前就定好取源口径（设置里关了代理就不解代理）
    engine.setPreferProxies(useSettings.getState().proxy.enabled && !recordingPreviewActive())
    engineRef.current = engine
    registerPreviewEngine(engine)
    /**
     * 这个引擎实例是按哪一份工程建的。下面的 epoch effect 用它判断「要不要重建源」：
     * 刚建好的引擎已经和当前工程同步了，不需要再 reset 一次。
     * 不能用「是不是第一次运行」来判断 —— StrictMode 下 effect 会挂载两次，
     * 第二次挂载会重建引擎，而那个布尔标记已经是 true 了，于是刚建好的源立刻被掐掉。
     */
    engineEpochRef.current = state.projectEpoch
    setMotionImageResolver(window.desktop.toMediaUrl)
    const redrawStill = (): void => {
      const current = engineRef.current
      if (!current || current.clock.playing) return
      void current.drawFrame(current.clock.frame, { skipSeek: true, presentOnly: true })
    }
    const stopImages = onMotionImagesChanged(redrawStill)
    // 智能抠像的逐帧遮罩文件（kb-media 读工程缓存）：读进来之后补画一帧
    setRotoResolver(window.desktop.toMediaUrl)
    const stopRoto = onRotoMasksChanged(redrawStill)
    // 美颜 / 人脸变形的逐帧五官点文件（同样走 kb-media 读工程缓存）：读进来之后补画一帧
    setFaceMeshResolver(window.desktop.toMediaUrl)
    const stopFace = onFaceMeshesChanged(redrawStill)
    // 文字遮罩用的随包字体注册完：补画一帧（启动时打开工程，第一帧可能还是回退字体）
    const stopFonts = onEffectFontsLoaded(redrawStill)
    // 注册表变了（自制资产晚于工程打开装载完）：工程里引用的动效 / 贴纸这时才画得出来
    let lastRev = useEditor.getState().customAssetsRev
    const stopRev = useEditor.subscribe((next) => {
      if (next.customAssetsRev === lastRev) return
      lastRev = next.customAssetsRev
      redrawStill()
    })
    // 首帧：让总线也有初值，否则时间码和播放头会先空一拍
    const first = livePlayhead(state.project.activeTimelineId, playheadOf(state))
    // The panel can mount after the user has already scrubbed. Late image,
    // font and video callbacks redraw clock.frame, even before the first play.
    engine.clock.frame = first
    publishPlayhead(state.project.activeTimelineId, first)
    void engine.drawFrame(first)
    return () => {
      stopImages()
      stopRoto()
      stopFace()
      stopFonts()
      stopRev()
      registerPreviewEngine(null)
      engine.dispose()
      engineRef.current = null
    }
  }, [setPlaying])

  useEffect(() => {
    engineRef.current?.setProject(project, activeId)
  }, [project, activeId])

  useEffect(() => {
    engineRef.current?.setVolume(previewVolume)
  }, [previewVolume])

  /**
   * 设置 → 代理素材 → 启用代理。关掉以后预览解原始文件 —— 原来这个开关只管「还生不生成」，
   * 素材上已经记着的代理路径照用不误，和设置页上「已生成的也不会被使用」的说明对不上。
   */
  const recordingPreview = useSyncExternalStore(subscribeRecordingPreview, recordingPreviewActive)
  const proxyEnabled = useSettings((s) => s.proxy.enabled) && !recordingPreview
  useEffect(() => {
    engineRef.current?.setPreferProxies(proxyEnabled)
  }, [proxyEnabled])

  const doodleDrawClipId = useEditor((s) => s.doodleDrawClipId)
  useEffect(() => {
    engineRef.current?.setDoodleAuthoring(doodleDrawClipId)
  }, [doodleDrawClipId])

  useEffect(() => {
    engineRef.current?.setScrubbing(scrubbing)
  }, [scrubbing])

  // 反方向（外部跳转 → 引擎 seek）改成订阅总线：不再依赖 React 状态更新，
  // 拖动播放头、点标尺、AI 工具移动播放头都能立刻出画。
  // 播放中不响应：那时帧号本来就是引擎自己发出来的，回头再 seek 一次会把播放打断。
  useEffect(() => {
    return subscribePlayhead((timelineId, frame) => {
      const engine = engineRef.current
      if (!engine) return
      const active = useEditor.getState().project.activeTimelineId
      if (timelineId !== active) {
        /**
         * 广播的时间线和预览正在渲染的不是同一条 → 这一次拖动完全不会驱动预览。
         *
         * 这条打点是刻意加的：时间线页签绑的 id 存在 flexlayout 布局里（跟工程分开持久化），
         * 换工程后可能和 `activeTimelineId` 错位，而错位的表现就是「拖播放头毫无反应」——
         * 之前这里是静默 return，从日志上完全看不出来。
         */
        previewLog.warnOnce(
          `scrub-timeline-mismatch:${timelineId}`,
          'scrub',
          '拖动的时间线不是预览正在渲染的那条，本次不驱动预览',
          { 广播: timelineId, 预览: active, frame }
        )
        return
      }
      if (engine.clock.playing) return
      if (engine.clock.frame === frame) return
      engine.scheduleScrub(frame)
    })
  }, [])

  /**
   * 换了工程（打开 / 恢复 / 新建）之后重建预览。
   *
   * 这一步和下面那个 `[project, activeId]` 的 effect 是两件不同的事，不能合并：
   * - 那个每次编辑都跑，只负责把当前帧重新呈现一遍；
   * - 这个只在真的换了工程时跑：先把上一份工程的源断开，再用一次完整 draw
   *   把新工程的源建起来。
   *
   * **顺序很重要，这个 effect 必须排在那个之前。** 同一次 commit 里 effect 按声明序执行，
   * 原来的顺序是「先 presentOnly draw、后 resetMediaState + 完整 draw」，于是每次换工程都：
   *   1. presentOnly 那次 draw 已经把 `currentMediaUrl` 写好并发起了加载
   *      （`presentOnly` 并不跳过建源，它只影响导出守卫和绘制打点）；
   *   2. `resetMediaState()` 紧接着 `front.removeAttribute('src') + load()`，
   *      把刚发起的那次加载掐掉；
   *   3. 完整 draw 再把同一个源重新建一遍。
   * 白做一遍加载，还多出一个「源已登记、但实际在重新加载」的窗口 —— 用户在这个窗口里
   * 拖播放头就是全黑（见 engine 里 `loadingSrc` 的说明）。
   * 反过来排之后：先断开、再建源，后面那次呈现发现源正在建，会跟着同一次加载一起等。
   */
  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    /**
     * 引擎刚按这份工程建好时不做：创建 effect 里已经有一次完整的 `drawFrame(first)`
     * 在建源了。这里再 reset 一次只会把那次加载掐掉、然后建一模一样的源 ——
     * 正是上面描述的那个黑屏窗口。「工程在 Preview 挂载前就已恢复」走的就是这条路。
     */
    if (engineEpochRef.current === projectEpoch) return
    engineEpochRef.current = projectEpoch
    const state = useEditor.getState()
    const id = state.project.activeTimelineId
    const frame = playheadOf(state, id)
    engine.resetMediaState(frame)
    publishPlayhead(id, frame)
    // 不带 presentOnly：要让它真的去建源、发 seek
    void engine.drawFrame(frame)
  }, [projectEpoch])

  useEffect(() => {
    const engine = engineRef.current
    if (!engine || engine.clock.playing) return
    if (useScene3d.getState().page !== 'edit') {
      staleRef.current = true
      return
    }
    const frame = livePlayhead(activeId, playheadOf(useEditor.getState(), activeId))
    publishPlayhead(activeId, frame)
    // 合并重画：连续改参数时同时只有一次合成在跑，排着的只画最新的（见引擎 requestPresent）
    engine.requestPresent(frame)
  }, [project, activeId])

  useEffect(() => {
    if (workspacePage !== 'edit' || !staleRef.current) return
    staleRef.current = false
    const engine = engineRef.current
    if (!engine || engine.clock.playing) return
    const id = useEditor.getState().project.activeTimelineId
    void engine.drawFrame(livePlayhead(id, playheadOf(useEditor.getState(), id)), { skipSeek: true, presentOnly: true })
  }, [workspacePage])

  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    if (playing) {
      // 从总线取起播点：播放期间 store 是 4Hz 同步的，直接读 store 会往回跳
      const fromStore = playheadOf(useEditor.getState(), activeId)
      const fromBus = livePlayhead(activeId, fromStore)
      /**
       * 起播点有两个来源，取错就是「点播放从头开始放」。
       * 把两边的值都记下来：不一致时一眼能看出是总线没跟上还是 store 没跟上，
       * 两个都是 0 则说明这条时间线的播放头压根没被广播过（id 错位）。
       */
      if (fromBus !== fromStore) {
        previewLog.log('clock', 'debug', '起播点：总线与 store 不一致，用总线的', {
          总线: fromBus,
          store: fromStore,
          timelineId: activeId
        })
      }
      engine.clock.frame = fromBus
      lastStoreSyncRef.current = performance.now()
      engine.clock.play()
    } else {
      engine.clock.pause()
    }
  }, [activeId, playing])

  return (
    <div className="monitor">
      <MonitorStage aspect={project.width / project.height}>
        <canvas id="kb-preview-canvas" ref={canvasRef} />
        {/*
          安全框 / 参考线 / 短视频安全区：画布的兄弟节点，不画进引擎画布 ——
          导出、封面取帧、AI 截图都只读画布像素，所以这层永远不会进成片。
          放在编辑层（变形手柄、涂抹）前面，z-index 也更低，不挡它们。
        */}
        <PreviewGuides width={project.width} height={project.height} />
        {doodleClip ? (
          doodleClip.effect?.id === 'fx-mesh-warp' &&
            String(doodleClip.effect?.params?.mode ?? '') === 'mesh' ? (
            <MeshWarpOverlay
              clipId={doodleClip.id}
              gx={Math.round(clampNum(Number(doodleClip.effect?.params?.gridX ?? 10), 2, 32))}
              gy={Math.round(clampNum(Number(doodleClip.effect?.params?.gridY ?? 7), 2, 32))}
              raw={String(doodleClip.effect?.params?.gridPoints ?? '')}
            />
          ) : doodleClip.effect?.id === 'fx-corner-warp' ? (
            <CornerWarpOverlay
              clipId={doodleClip.id}
              raw={String(doodleClip.effect?.params?.corners ?? '')}
            />
          ) : TRACK_IDS.has(doodleClip.effect?.id ?? '') ? (
            <PlanarTrackOverlay clip={doodleClip} />
          ) : (
            <PreviewDoodle clip={doodleClip} width={project.width} height={project.height} />
          )
        ) : null}
        {/*
          诊断日志面板默认不挂载，由「设置 → 诊断 / 日志」里的开关控制。

          条件渲染而不是在组件内部隐藏：那个面板有一个 200ms 的 rAF 刷新循环，
          挂着就一直在跑。不挂载才真的不花这份开销。
        */}
        {showPreviewHud ? <PreviewDebugHud /> : null}
      </MonitorStage>
      <TransportBar
        liveTimelineId={activeId}
        duration={duration}
        fps={project.fps}
        playing={playing}
        volume={previewVolume}
        // 和 Home / ← / → 同一个跳转：播放中先停下再跳（原来播放中点「前一帧」没反应）
        onSeek={seekActiveTimeline}
        onPlay={requestPlay}
        onVolume={setPreviewVolume}
        aspectWidth={project.width}
        aspectHeight={project.height}
        onAspect={setProjectAspect}
        extraControls={<PreviewGuidesButton width={project.width} height={project.height} />}
      />
    </div>
  )
}
