import { LIVE_LIP_ID, PreviewEngine, previewLog, type FrameAudit, fontsReady } from '@kb/preview-engine'
import type { ExportSettings } from '@kb/export-ffmpeg'
import { clipIsPreviewHidden, type Project } from '@kb/project-schema'
import { create } from 'zustand'
import { planTailTrim } from './audioTail'
import { uiAction, uiFail } from './uiLog'
import { yieldToUi } from './uiYield'

/**
 * 完整合成导出的渲染侧驱动。
 *
 * ## 它解决的是什么
 *
 * 快路径导出（FFmpeg 直接拼素材）只能拼出「主视频轨的入出点 + 片段顺序」。
 * 时间线上其余一切 —— 效果、动效、贴纸、转场、字幕、遮罩、多轨叠加、不透明度、
 * 变换与关键帧、变速 —— 都是渲染器合成出来的，磁盘上没有对应的文件可以拼。
 * 所以要让成品和预览一致，只有一条路：**用同一个渲染器逐帧画出来**。
 *
 * ## 为什么用离屏引擎而不是复用预览那个
 *
 * 预览引擎正在被界面驱动（播放头、拖动、用户操作都会打断它的取帧），而导出要的是
 * 「一帧一帧、互不干扰、精确到位」。共用一个实例的结果是两边互相抢解码器，
 * 导出画面会随机错帧。所以这里新建一个隐藏 canvas + 独立引擎，用完就销毁。
 *
 * ## 为什么用 nested 模式构造
 *
 * `nested: { depth: 0 }` 会让引擎进入 silent：不混音。导出的音频走主进程的
 * ffmpeg 混音图（时间线音频远不止「播放器里听到的那一路」），
 * 这里如果也混一遍，用户会在导出过程中听到整条时间线被快速播放一遍。
 * 同时 nested 不接管全局的卡点解析器 —— 不会把主预览的拍点顶掉。
 */

export type ExportProgress = {
  /** 正在导出 */
  running: boolean
  /** 当前阶段 */
  phase: 'idle' | 'preparing' | 'rendering' | 'finishing' | 'done' | 'failed' | 'canceled'
  frame: number
  totalFrames: number
  /** 平均渲染速度（帧/秒） */
  fps: number
  /** 预计剩余秒数，算不出来时为 0 */
  etaSec: number
  /** 当前正在导出的时间线名 */
  timelineName: string
  /** 批量导出时的进度 */
  itemIndex: number
  itemTotal: number
  message: string
  /** 值得让用户知道的近似/取舍（音频变速近似、没对齐的源等） */
  notes: string[]
}

const IDLE: ExportProgress = {
  running: false,
  phase: 'idle',
  frame: 0,
  totalFrames: 0,
  fps: 0,
  etaSec: 0,
  timelineName: '',
  itemIndex: 0,
  itemTotal: 0,
  message: '',
  notes: []
}

export const useExportRender = create<ExportProgress>(() => IDLE)

/** 取消标记。导出是一个长循环，取消靠它在每帧之间退出。 */
let cancelRequested = false
/** 当前任务 id（取消时要通知主进程把 ffmpeg 收掉）。 */
let activeJobId: string | null = null

export function requestExportCancel(): void {
  if (!useExportRender.getState().running) return
  cancelRequested = true
  uiAction('export', '用户请求取消合成导出', { jobId: activeJobId })
  useExportRender.setState({ message: '正在取消…' })
}

export function isExportRunning(): boolean {
  return useExportRender.getState().running
}

/** 每渲多少帧让出一次主线程。不让的话界面会整段卡死（进度条也不动）。 */
const YIELD_EVERY = 4

type RenderTarget = {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  engine: PreviewEngine
}

function createTarget(project: Project, timelineId: string): RenderTarget {
  const canvas = document.createElement('canvas')
  canvas.width = project.width
  canvas.height = project.height
  /**
   * `willReadFrequently: true` 很关键。
   *
   * 导出要对每一帧调 getImageData —— 这是典型的「频繁读回」模式。
   * 不给这个提示的话浏览器会把 canvas 放在 GPU 上，每次读回都要做一次同步的
   * GPU→CPU 传输，实测能慢一个数量级。预览侧是相反的取舍（那边只写不读）。
   *
   * `alpha: false` 不能用：引擎的合成链依赖透明通道叠层，关掉会让部分效果画错。
   */
  const ctx = canvas.getContext('2d', { alpha: true, willReadFrequently: true })
  if (!ctx) throw new Error('无法创建导出画布（2D 上下文不可用）')
  const engine = new PreviewEngine(
    canvas,
    project,
    (filePath) => window.desktop.toMediaUrl(filePath),
    () => undefined,
    undefined,
    timelineId,
    // silent：不混音（音频由主进程的 ffmpeg 混音图负责），也不抢全局卡点解析器
    { depth: 0 }
  )
  /**
   * 导出必须用原始文件，不能用代理。
   *
   * 代理是为了预览拖动跟手而生成的低分辨率副本（通常 540p 甚至更低）。
   * 引擎的取源默认是「有代理就用代理」，如果不在这里显式切过来，
   * 成品画质会被锁死在预览档位 —— 输出参数写着 4K 也救不回来，
   * ffmpeg 那一步的 scale 只是把 540p 拉大，细节早就没了。
   *
   * 放在建引擎之后、第一次 drawFrame 之前，此时还没有任何源被加载。
   */
  engine.setUseOriginalSources(true)
  return { canvas, ctx, engine }
}

/**
 * 导出前的合成自检。
 *
 * 「导出的成品和我看到的一样吗」这个问题，靠人工核对时间线是答不清楚的：
 * 效果能不能找到作用目标、转场能不能解出两侧、关键帧打在哪个参数上，
 * 都要跑一遍真实的层序规则才知道。这里让引擎在若干采样帧上自报结构，
 * 汇总成「会不生效的东西」清单 —— 既写进日志，也作为 notes 显示在导出弹窗里。
 *
 * 采样点选在**每个片段的起点与中点**而不是逐帧：逐帧要跑几千次层序解析，
 * 而元素的「在不在、生不生效」在片段内部是稳定的，起点+中点足够覆盖。
 */
function auditBeforeExport(
  engine: PreviewEngine,
  project: Project,
  timelineId: string,
  totalFrames: number
): string[] {
  const timeline = project.timelines.find((item) => item.id === timelineId)
  if (!timeline) return []
  const samples = new Set<number>([0])
  for (const clip of timeline.clips) {
    const duration = Math.max(1, clip.outFrame - clip.inFrame)
    samples.add(Math.min(totalFrames - 1, clip.startFrame))
    samples.add(Math.min(totalFrames - 1, clip.startFrame + Math.floor(duration / 2)))
  }
  const frames = [...samples].filter((frame) => frame >= 0 && frame < totalFrames).sort((a, b) => a - b)

  const deadEffects = new Set<string>()
  const keyframedKinds = new Map<string, number>()
  let maxLayers = 0
  let maxRounds = 0
  let transitionFrames = 0
  let transitionUnresolved = 0
  const audits: FrameAudit[] = []

  for (const frame of frames) {
    const audit = engine.auditFrame(frame)
    audits.push(audit)
    for (const name of audit.deadEffects) deadEffects.add(name)
    for (const entry of audit.keyframed) {
      keyframedKinds.set(entry.kind, (keyframedKinds.get(entry.kind) ?? 0) + entry.params.length)
    }
    maxLayers = Math.max(maxLayers, audit.layers.length)
    maxRounds = Math.max(maxRounds, ...audit.layers.map((layer) => layer.rounds), 0)
    if (audit.transitionLayers > 0) {
      transitionFrames += 1
      if (!audit.transitionResolved) transitionUnresolved += 1
    }
  }

  // 素材文件缺失是导出失败/黑屏的头号原因，这里一次性报全
  const missingAssets = project.assets.filter(
    (asset) => !asset.path.startsWith('kb-') && !asset.path.startsWith('data:')
  )

  // 有代理的素材数：只要取源口径是原始文件，这个数字多大都不影响成品画质
  const proxied = project.assets.filter((asset) => asset.proxyPath).length

  previewLog.info('export', '导出前合成自检', {
    时间线: timeline.name,
    取源: engine.usesOriginalSources ? '原始文件' : '⚠ 代理（成品画质会被锁在预览档位）',
    有代理的素材: `${proxied}/${project.assets.length}`,
    采样帧数: frames.length,
    总帧数: totalFrames,
    最多同时层数: maxLayers,
    最多效果轮次: maxRounds,
    带关键帧的层: [...keyframedKinds.entries()].map(([kind, count]) => `${kind}:${count}个参数`),
    不生效的效果: deadEffects.size ? [...deadEffects] : '(无)',
    有转场的采样帧: transitionFrames,
    解不出两侧的转场帧: transitionUnresolved,
    素材数: missingAssets.length,
    // 层构成最复杂的那一帧，排查「导出比预览少东西」时先看它
    最复杂帧: audits.reduce<FrameAudit | null>(
      (best, item) => (!best || item.layers.length > best.layers.length ? item : best),
      null
    )?.layers.map((layer) => `${layer.kind}/${layer.name}${layer.rounds ? `+${layer.rounds}轮` : ''}`)
  })

  const notes: string[] = []
  if (deadEffects.size) {
    notes.push(
      `${deadEffects.size} 个效果下面没有画面层，不会出现在成品里：${[...deadEffects].slice(0, 3).join('、')}${deadEffects.size > 3 ? ' 等' : ''}（效果只作用于它下面最近的那层画面）`
    )
  }
  if (transitionUnresolved) {
    notes.push(
      `${transitionUnresolved} 个采样帧上的转场找不到两段画面的交接，那里会退化成硬切（把转场条挪到两段画面的接缝上）`
    )
  }
  return notes
}

export type CompositeExportRequest = {
  project: Project
  settings: ExportSettings
  /** 要导出的时间线。多条时走批量 */
  timelineIds: string[]
  /**
   * 每条时间线的输出路径（调用方先用 window.desktop.exportTargets 在导出目录里定好）。
   * 留空时主进程按导出目录 + 时间线名自己定。
   */
  outputPaths?: string[]
  /**
   * 画面结束后只剩声音（配乐 / 音效 / 字幕伸出去）的那一段裁不裁。默认裁：
   * 不裁的话成品末尾就是一段黑屏配声音。旁白比画面长时只裁到旁白结束（不吃掉话），见 lib/audioTail.ts。
   */
  trimAudioTail?: boolean
}

export type CompositeExportResult = {
  canceled: boolean
  outputs: string[]
  notes: string[]
  message: string
  /** 每条成品的响度标准化结果（实测 LUFS / dBTP）；没做标准化的不在里面 */
  loudness?: string[]
}

/**
 * 跑一条时间线的合成导出。
 *
 * 每帧三件事：严格取帧 → 读像素 → 推给主进程。推帧和下一帧的渲染**并行**（流水线）：
 * 第 N 帧交出去之后不等它送到就开始画第 N+1 帧，画完再等第 N 帧送到、交出第 N+1 帧。
 * 路上最多一帧，内存占用照样恒定（不会把几 GB 帧数据堆起来），顺序也不会乱。
 *
 * 帧默认走系统管道（主进程为这个任务开的，见 main/exportComposite.ts 的 openFramePipe），
 * 不经过 IPC 的整块打包复制；管道连不上才退回 IPC。
 */
async function exportOneTimeline(
  project: Project,
  settings: ExportSettings,
  timelineId: string,
  outputPath: string | undefined,
  itemIndex: number,
  itemTotal: number,
  trimAudioTail: boolean
): Promise<{ canceled: boolean; outputPath?: string; notes: string[]; loudness?: string }> {
  const timeline = project.timelines.find((item) => item.id === timelineId)
  // 刚放入效果就导出时，初始快照不含后续完成的嘴唇定位。只补派生的 mesh，不带入后来改的参数。
  const lipClips = timeline?.clips.filter(c => c.effect?.id === LIVE_LIP_ID &&
    !clipIsPreviewHidden(c, timeline.tracks.find(t => t.id === c.trackId), project.assets.find(a => a.id === c.assetId)))
  const lipNotes: string[] = []
  if (timeline && lipClips?.length) {
    const { faceSpansOf, faceStatusOf, missingSpans, runFaceMesh } = await import('./cv/faceMeshJobs')
    const { useEditor } = await import('../store')
    const updated = new Map<string, string>()
    for (const c of lipClips) {
      const spans = faceSpansOf(project, c.id)
      if (!missingSpans(c, spans).length) continue
      useExportRender.setState({ message: '正在等待实时口型定位嘴唇…' })
      if (!faceStatusOf(c.id).busy) void runFaceMesh(c.id, { auto: true })
      while (faceStatusOf(c.id).busy && !cancelRequested) await new Promise(resolve => setTimeout(resolve, 100))
      if (cancelRequested) return { canceled: true, notes: [] }
      const done = useEditor.getState().project.timelines.find(t => t.id === timelineId)?.clips.find(item => item.id === c.id)
      const mesh = done?.effect?.params?.mesh
      if (typeof mesh === 'string') updated.set(c.id, mesh)
      if (!done || missingSpans(done, spans).length) lipNotes.push('实时口型有未定位到嘴唇的片段，这些画面保留原样。')
    }
    if (updated.size) {
      const clips = timeline.clips.map(c => c.effect && updated.has(c.id)
        ? { ...c, effect: { ...c.effect, params: { ...c.effect.params, mesh: updated.get(c.id)! } } }
        : c)
      project = { ...project, timelines: project.timelines.map(t => t === timeline ? { ...t, clips } : t) }
    }
  }
  const tail = timeline ? planTailTrim(timeline, project.assets, project.fps) : null
  if (tail?.summary) previewLog.info('export', '画面结束后的声音尾巴', { 时间线: timeline?.name, 裁尾: trimAudioTail && tail.trim, 说明: tail.summary })
  const begin = await window.desktop.compositeExportBegin({
    project,
    settings,
    timelineId,
    outputPath,
    ...(trimAudioTail && tail?.trim ? { endFrame: tail.endFrame, endFadeSec: tail.endFadeSec } : {})
  })
  if (begin.canceled) return { canceled: true, notes: [] }

  activeJobId = begin.jobId
  const { plan } = begin
  const notes = [...begin.audioNotes, ...lipNotes]
  if (!begin.audioTracks) notes.push('这条时间线没有可导出的音频，成品是无声的')
  if (tail?.trim && !trimAudioTail) notes.push(`${tail.summary.split('；')[0]}，这次按要求没裁 —— 成品末尾会有一段黑屏配声音`)
  if (tail && tail.voiceOverFrames > Math.round(project.fps * 0.5)) {
    notes.push(`旁白比画面长 ${(tail.voiceOverFrames / Math.max(1, project.fps)).toFixed(1)} 秒，末尾那段是黑屏配旁白：把最后一个镜头拉长或补一张片尾卡`)
  }

  useExportRender.setState({
    running: true,
    phase: 'rendering',
    frame: 0,
    totalFrames: plan.totalFrames,
    fps: 0,
    etaSec: 0,
    timelineName: plan.timelineName,
    itemIndex,
    itemTotal,
    message: `正在渲染「${plan.timelineName}」`,
    notes
  })

  let target: RenderTarget | null = null
  /** 没能精确对齐的帧数。多了说明素材有问题（缺文件/编码异常），要报出来。 */
  let staleFrames = 0
  /**
   * 每帧耗时的三段累计。
   *
   * 「导出只有十几帧每秒」这个反馈没法靠一个总帧率回答 —— 必须知道时间花在哪：
   * - 渲染：`renderExportFrame`，含等源到位、合成、复合片段递归。
   * - 读回：`getImageData`，1080p 一帧 8.3MB。
   * - 管道：等上一帧送到主进程（画这一帧时它已经在路上了，没送完才要等）+ 把这一帧交出去，含 ffmpeg 的背压。
   *   改成系统管道 + 流水线之前，这一段常年占八成（IPC 整块打包复制一帧要 35–39 毫秒）。
   *
   * 三段占比一摊开，该优化哪里就没有争议了（比如管道占比低就说明换编码器没用）。
   */
  let renderMs = 0
  let readbackMs = 0
  let pipeMs = 0
  let yieldMs = 0
  /** 帧走系统管道（true）还是 IPC */
  let piped = false
  /** 帧走管道时像素由 preload 直接从画布读（不跨 contextBridge 拷贝） */
  let canvasDirect = false
  let transport: '系统管道' | '系统管道（画布直读）' | 'IPC' = 'IPC'
  /**
   * 路上那一帧（流水线：交出去之后不等，先画下一帧）。包成「不会 reject」的结果：
   * 不然它在下一帧渲染期间失败，会先被当成没人接的 rejection 报一次错。
   */
  type SendOutcome = { ok: boolean; error?: unknown }
  let inflight: Promise<SendOutcome> | null = null
  const wrapSend = (p: Promise<boolean>): Promise<SendOutcome> => p.then((ok) => ({ ok }), (error: unknown) => ({ ok: false, error }))
  const settle = async (p: Promise<SendOutcome>): Promise<boolean> => {
    const outcome = await p
    if (outcome.error !== undefined) throw outcome.error
    return outcome.ok
  }
  /** 确认送到了的帧数（帧走系统管道时收尾要报给主进程，它等这些帧都到了再关编码器） */
  let sent = 0
  let encoderGone = false
  const startedAt = performance.now()
  try {
    /**
     * 开渲之前等字体就绪。
     *
     * 全仓原来一处 `document.fonts.ready` 都没有。现在字体全靠系统已装的，所以首帧
     * 一般不会翻车；但一旦内置了字体文件（做到「换台机器也一样」和「可闭源商用」的
     * 唯一办法），导出的**前几帧**必然用回退字体画出来 —— 而预览因为用户已经看了
     * 几秒所以是对的。那种「只有开头几帧字体不对」的问题极难被发现，成片交出去才知道。
     */
    await fontsReady()
    // 帧怎么送：系统管道（快）；没开 / 连不上就退回 IPC
    piped = begin.framePipe
      ? await window.desktop.compositeFramePipeOpen(begin.jobId, begin.framePipe, plan.frameBytes).catch((error: unknown) => {
        previewLog.info('export', '帧管道打开抛错，改走 IPC', { detail: error instanceof Error ? error.message : String(error) })
        return false
      })
      : false
    transport = piped ? '系统管道' : 'IPC'
    if (!piped) previewLog.info('export', '帧走 IPC（帧管道没开起来或连不上，会慢一些）', { 时间线: plan.timelineName })
    const sendFrame = (bytes: Uint8Array): Promise<boolean> =>
      piped ? window.desktop.compositeFramePipeWrite(begin.jobId, bytes) : window.desktop.compositeExportFrame(begin.jobId, bytes)
    target = createTarget(project, timelineId)
    /**
     * 画布直读：preload 那边直接从导出画布读像素写进管道。
     * 否则读出来的 8.3 MB 要整块拷过 contextBridge 才到得了 preload（实测 13–14 毫秒，比读像素本身还贵）。
     */
    canvasDirect = piped && window.desktop.compositeFramePipeCanReadCanvas(begin.jobId, target.canvas)
    if (canvasDirect) transport = '系统管道（画布直读）'
    // 开渲之前先自检一遍：哪些效果不生效、哪些转场解不出两侧，现在说比事后说有用
    notes.push(...auditBeforeExport(target.engine, project, timelineId, plan.totalFrames))
    for (let frame = 0; frame < plan.totalFrames; frame += 1) {
      if (cancelRequested) {
        // 路上那一帧不管了（取消会把编码器和管道一起收掉）
        inflight = null
        await window.desktop.compositeExportCancel(begin.jobId)
        return { canceled: true, notes }
      }
      const tRender = performance.now()
      const stale = await target.engine.renderExportFrame(frame)
      if (stale.length) staleFrames += 1
      const tReadback = performance.now()
      renderMs += tReadback - tRender
      // 直接从画布读 RGBA。和主进程约定的 `-pix_fmt rgba` 是同一个内存布局，零转换。
      // 画布直读时这一步挪到 preload 里做（见下面），这里不读
      const pixels = canvasDirect ? null : target.ctx.getImageData(0, 0, target.canvas.width, target.canvas.height)
      const tPipe = performance.now()
      readbackMs += tPipe - tReadback
      // 流水线：上一帧在这一帧渲染的时候已经在路上了，等它送到再交出这一帧（路上最多一帧，顺序不乱）
      if (inflight) {
        const accepted = await settle(inflight)
        inflight = null
        if (!accepted) {
          pipeMs += performance.now() - tPipe
          // 编码器提前退出（参数被拒、磁盘满、进程被杀）。finish 会把 stderr 里的根因带回来
          previewLog.warn('export', '编码器不再接收帧，提前收尾', { frame, 总帧数: plan.totalFrames, 帧传输: transport })
          encoderGone = true
          break
        }
        sent += 1
      }
      const tHand = performance.now()
      pipeMs += tHand - tPipe
      inflight = wrapSend(
        pixels
          ? sendFrame(new Uint8Array(pixels.data.buffer, pixels.data.byteOffset, pixels.data.byteLength))
          : window.desktop.compositeFramePipeWriteCanvas(begin.jobId, target.canvas)
      )
      // 画布直读：这次调用里同步读了像素（算读回）；否则是把这一帧交出去（算管道）
      if (pixels) pipeMs += performance.now() - tHand
      else readbackMs += performance.now() - tHand

      const done = frame + 1
      const elapsed = (performance.now() - startedAt) / 1000
      const fps = done / Math.max(0.001, elapsed)
      useExportRender.setState({
        frame: done,
        fps: Number(fps.toFixed(2)),
        etaSec: fps > 0 ? Math.round((plan.totalFrames - done) / fps) : 0
      })
      /**
       * 逐帧进度按每 5 秒素材记一条。
       *
       * 不按「每 N 帧」是因为不同帧率下密度差很多；按输出时长记，
       * 一条长时间线的日志量是可预期的（10 分钟素材 = 120 条）。
       * 「导出到一半变慢了」「卡在第几秒」都要靠这条定位。
       */
      if (done % Math.max(1, Math.round(plan.renderFps * 5)) === 0) {
        const share = (ms: number): string => `${Math.round((ms / Math.max(1, elapsed * 1000)) * 100)}%`
        previewLog.info('export', '逐帧渲染进度', {
          时间线: plan.timelineName,
          已渲帧: done,
          总帧数: plan.totalFrames,
          进度: `${((done / plan.totalFrames) * 100).toFixed(1)}%`,
          渲染帧率: Number(fps.toFixed(2)),
          已用秒: Number(elapsed.toFixed(1)),
          预计剩余秒: fps > 0 ? Math.round((plan.totalFrames - done) / fps) : 0,
          源未对齐帧数: staleFrames || undefined,
          // 单帧分段均值 + 占比：回答「慢在哪一段」，也是判断该不该换编码器的依据
          单帧渲染ms: Number((renderMs / done).toFixed(1)),
          单帧读回ms: Number((readbackMs / done).toFixed(1)),
          单帧管道ms: Number((pipeMs / done).toFixed(1)),
          耗时占比: `渲染${share(renderMs)} 读回${share(readbackMs)} 管道${share(pipeMs)} 让出${share(yieldMs)}`,
          帧传输: `${transport}，和下一帧渲染并行`,
          最慢一段:
            renderMs >= readbackMs && renderMs >= pipeMs
              ? '渲染（合成/等源/复合片段）'
              : pipeMs >= readbackMs
                ? `管道（${transport} + ffmpeg 背压）`
                : '读回（getImageData）'
        })
      }
      // 每几帧让出一次主线程：不让的话界面整段卡死，进度条也不会动
      if (done % YIELD_EVERY === 0) {
        const tYield = performance.now()
        await yieldToUi()
        yieldMs += performance.now() - tYield
      }
    }

    // 最后一帧还在路上：等它送到再收尾
    if (inflight && !encoderGone) {
      const tPipe = performance.now()
      const accepted = await settle(inflight)
      inflight = null
      pipeMs += performance.now() - tPipe
      if (accepted) sent += 1
      else previewLog.warn('export', '最后一帧没送到编码器', { 总帧数: plan.totalFrames, 帧传输: transport })
    }

    /**
     * 渲染侧的耗时总账。
     *
     * 三段占比 + 引擎内部的分段排行一起看，「为什么只有十几帧每秒」就是一个可回答的问题了：
     * 引擎的分段桶（`draw.*` / `prep.*`）会指出是等源、复合片段递归、还是效果合成在拖。
     */
    const totalSec = (performance.now() - startedAt) / 1000
    const rendered = Math.max(1, useExportRender.getState().frame)
    const share = (ms: number): string => `${Math.round((ms / Math.max(1, totalSec * 1000)) * 100)}%`
    previewLog.info('export', '逐帧渲染耗时汇总', {
      时间线: plan.timelineName,
      已渲帧: rendered,
      总帧数: plan.totalFrames,
      总秒: Number(totalSec.toFixed(1)),
      平均每秒帧: Number((rendered / Math.max(0.001, totalSec)).toFixed(2)),
      单帧渲染ms: Number((renderMs / rendered).toFixed(1)),
      单帧读回ms: Number((readbackMs / rendered).toFixed(1)),
      单帧管道ms: Number((pipeMs / rendered).toFixed(1)),
      耗时占比: `渲染${share(renderMs)} 读回${share(readbackMs)} 管道${share(pipeMs)} 让出${share(yieldMs)}`,
      帧传输: `${transport}，和下一帧渲染并行`,
      送到编码器的帧: sent,
      单帧字节: plan.frameBytes,
      // 引擎内部分段：准备遍（prep.*）与合成遍（draw.*）分开统计，平均耗时倒排
      引擎分段均值ms: previewLog
        .topSpans(40, false)
        .filter((span) => span.name.startsWith('draw.') || span.name.startsWith('prep.'))
        .slice(0, 12)
        .map((span) => `${span.name}=${span.avgMs.toFixed(1)}(×${span.count})`),
      源未对齐帧数: staleFrames || undefined
    })

    if (staleFrames) {
      notes.push(
        `${staleFrames} 帧的画面源没能精确对齐（多半是素材文件损坏或缺失），详情见日志`
      )
    }

    useExportRender.setState({
      phase: 'finishing',
      message: `正在混音与封装「${plan.timelineName}」`,
      notes
    })
    // 帧走管道时报上送出的帧数：主进程等它们都从管道里读出来再关编码器，不会丢最后几帧
    const result = await window.desktop.compositeExportFinish(begin.jobId, piped ? sent : undefined)
    activeJobId = null
    if (result.loudness) previewLog.info('export', '响度标准化', { 时间线: plan.timelineName, 结果: result.loudness })
    return { canceled: false, outputPath: result.outputPath, notes: [...notes, ...result.notes], loudness: result.loudness }
  } finally {
    // 帧管道这头也断开（正常收尾时主进程已经断了，出错 / 取消时靠这里；重复断没关系）
    if (piped) void window.desktop.compositeFramePipeClose(begin.jobId).catch(() => false)
    // 引擎持有两个 video 解码器 + WebGL 上下文 + 若干中间画布，不销毁会一直占显存
    target?.engine.dispose()
    if (target) target.canvas.width = target.canvas.height = 0
  }
}

/**
 * 完整合成导出入口。
 *
 * 批量导出时逐条串行：并行跑多条只会让解码器互相抢显存/IO，总时间反而更长，
 * 而且进度没法给出一个有意义的数字。
 */
export async function runCompositeExport(
  request: CompositeExportRequest
): Promise<CompositeExportResult> {
  if (useExportRender.getState().running) {
    return { canceled: true, outputs: [], notes: [], message: '已经有一个导出在跑了' }
  }
  cancelRequested = false
  activeJobId = null
  const ids = request.timelineIds.length
    ? request.timelineIds
    : [request.project.activeTimelineId]

  uiAction('export', '发起合成导出', {
    时间线数: ids.length,
    格式: request.settings.container,
    尺寸:
      request.settings.width && request.settings.height
        ? `${request.settings.width}x${request.settings.height}`
        : '跟工程',
    视频编码: request.settings.videoCodec,
    音频编码: request.settings.audioCodec
  })

  useExportRender.setState({
    ...IDLE,
    running: true,
    phase: 'preparing',
    itemTotal: ids.length,
    message: '正在准备导出…'
  })

  const outputs: string[] = []
  const allNotes: string[] = []
  const loudness: string[] = []
  try {
    for (let index = 0; index < ids.length; index += 1) {
      const outcome = await exportOneTimeline(
        request.project,
        request.settings,
        ids[index],
        request.outputPaths?.[index],
        index + 1,
        ids.length,
        request.trimAudioTail !== false
      )
      allNotes.push(...outcome.notes)
      if (outcome.loudness) loudness.push(outcome.loudness)
      if (outcome.canceled) {
        useExportRender.setState({
          running: false,
          phase: 'canceled',
          message: outputs.length ? `已取消，前 ${outputs.length} 条已完成` : '已取消导出'
        })
        return {
          canceled: true,
          outputs,
          notes: [...new Set(allNotes)],
          message: outputs.length ? `已取消（前 ${outputs.length} 条已导出）` : '已取消导出',
          loudness
        }
      }
      if (outcome.outputPath) outputs.push(outcome.outputPath)
    }
    const base = outputs.length > 1 ? `已合成导出 ${outputs.length} 条时间线` : `已合成导出 ${outputs[0] ?? ''}`
    // 单条导出时把实测响度带进状态栏：用户一眼能看到「这条是 -14 LUFS」
    const message = outputs.length === 1 && loudness.length === 1 ? `${base}（${loudness[0].split('（')[0]}）` : base
    useExportRender.setState({
      running: false,
      phase: 'done',
      message,
      notes: [...new Set(allNotes)]
    })
    uiAction('export', '合成导出完成', { 数量: outputs.length, 输出: outputs.slice(0, 4), 响度: loudness })
    return { canceled: false, outputs, notes: [...new Set(allNotes)], message, loudness }
  } catch (error) {
    const message = uiFail('export', '合成导出失败', error, { 时间线数: ids.length })
    // 任务还开着就把 ffmpeg 收掉，否则它会一直挂在那里占着 CPU 和临时文件
    if (activeJobId) {
      const jobId = activeJobId
      await window.desktop.compositeExportCancel(jobId).catch((cancelError: unknown) => {
        // 收不掉 = ffmpeg 可能还挂在后台占着 CPU 和临时文件
        previewLog.warn('export', '导出失败后收掉 ffmpeg 任务也失败了，后台可能还残留编码进程', {
          jobId,
          detail: cancelError instanceof Error ? cancelError.message : String(cancelError)
        })
      })
      activeJobId = null
    }
    useExportRender.setState({ running: false, phase: 'failed', message })
    return { canceled: false, outputs, notes: [...new Set(allNotes)], message }
  } finally {
    cancelRequested = false
  }
}
