import { releaseDoodleCache } from './fxEb3mPaint'
import { cardImages, hasCardImages } from '@kb/project-schema'
import { EffectStills } from './effectStills'
import { retainEffectHosts } from './effectGpuOwners'
import { NativeFrames, mergeObjectLayers } from './objectLayers'
import { inlayCaptions } from './inlayCaptions'
import { GraphicFrames, graphicRequest } from './graphicFrames'
import { deskGraph } from './fxStoryDesk'
import { registerGsDesigns } from './gsDesign'
import {
  applyParamTracks,
  assignMaterialSlots,
  getAudioLayers,
  getLayersAtFrame,
  getTimelineDurationFrames,
  isMaterialAsset,
  materialClipsFor,
  type MaterialPick,
  type ResolvedLayer
} from '@kb/composition-graph'
import {
  clipDurationFrames,
  elementSourceFrame,
  elementPlaybackFrame,
  clipEndFrame,
  clipFaceAt,
  compoundContentFrames,
  compoundHandleFrame,
  compoundLocalFrame,
  compoundTimelineIdFromPath,
  getTimeline,
  isEffectChainAsset,
  trackGroup,
  audioSoloActive,
  trackPlaysAudio,
  type Clip,
  type CompoundRole,
  type Project,
  type Timeline,
  type Track,
  E11_MASKS, e11Effect
} from '@kb/project-schema'
import { FrameSourcePool, type CachedFrame, type ReadAheadItem } from '@kb/frame-source'
import { PreviewClock } from './clock'
import {
  composeScene3d,
  disposeScene3dOutput,
  evaluateScene3d,
  inputMediaRect,
  inputTrackOf,
  inputTracks,
  pendingScene3dFiles,
  rotoFilesOf,
  scene3dAssetsVersion,
  sceneFilesOf,
  setScene3dMediaUrl,
  type FootageInfo,
  type Scene3dLayerImage
} from './scene3d'
import {
  blitWithEffects,
  effectAssetById,
  effectIdFromPath,
  effectIsPixelStage,
  effectRunsBeforePixelStage,
  effectUsesDestStage,
  effectNeedsCanvas,
  isAiMattingEffect,
  mergeEffectParams,
  paintDoodle,
  setEffectImageLookup,
  setMaskBeatsResolver,
  type AppliedEffect,
  type DrawBox
} from './effects'
import { glEffectNeedsMerge, hasGlEffect } from './gl/glEffects'
import { isPluginEffectId } from './plugins/pluginIds'
import { GlStage, type GlEffectItem, type GlRenderOutput } from './gl/glStage'
import { effectBeats, usesBeatTrack } from './effectBeats'
import { pictureAt, clipOpacityAt } from '@kb/composition-graph'
import { applyEase, isSplitEffect, paintSplitLayout, type SplitPaintSource } from './split'
import {
  hasSubtitleCharPose,
  isLoopSubtitleAnim,
  subtitleAnimOwnsCharScale,
  subtitleAnimOwnsFade,
  subtitleCharPose,
  subtitleGroupPose,
  activeWordRange
} from './subtitleAnims'
import {
  CONTEXT_GAP_SEC,
  SUBTITLE_SCENE_IDS,
  paintSubtitleScene,
  readSubtitleContext,
  subtitleAnimWantsContext,
  subtitleHoldsOut,
  subtitleThumbExtras,
  type SubtitleSceneInfo
} from './subtitleScene'
import { PANEL_BEAT_ID } from './splitPanelBeat'
import { GROW_ID, growPlanMaps, setGrowImageLookup } from './splitGrow'
import { PIP_BEAT_ID, VLOG_CUT_ID } from './splitWindows'
import { TALK_CARD_ID, talkCardImagePaths } from './talkCardLayout'
import { EB7_IDS, eb7ImagePaths } from './fxEb7Planets'
import { setTalkCardImageLookup } from './splitTalkCard'
import { MOTION_TALK_ID } from './motionTalkLayout'
import { DETAIL_SHOW_ID } from './detailShowLayout'
import { PC_WINDOW_ID, pcWindowImagePaths } from './pcWindowLayout'
import { setPcWindowImageLookup } from './splitPcWindow'
import { EB8_MV_IDS, paintEditor8Mv } from './fxEditor8Mv'

/**
 * 只收效果条**下面**画面的分屏类卡点（几何块遮罩卡点、万物生长、蒙版快切片头、小窗卡点、卡片式口播、运动口播、电脑窗口）：
 * 它们的画面片段是工具摆在效果条下面那几条轨上的，上面轨道的图片 / 视频（台标、角标）照常叠在最上层。
 */
const BELOW_ONLY_SPLITS: ReadonlySet<string> = new Set([PANEL_BEAT_ID, GROW_ID, VLOG_CUT_ID, PIP_BEAT_ID, TALK_CARD_ID, MOTION_TALK_ID, DETAIL_SHOW_ID, PC_WINDOW_ID])
/** 自己画底色 / 标题卡 / 黑场的分屏：这一刻下面一条画面都没有也要画（标题卡、片尾字卡那几拍；卡片式口播的纹理底和卡片；运动口播的底和文字；电脑窗口的背景和窗口） */
const SELF_DRAWN_SPLITS: ReadonlySet<string> = new Set([VLOG_CUT_ID, PIP_BEAT_ID, TALK_CARD_ID, MOTION_TALK_ID, DETAIL_SHOW_ID, PC_WINDOW_ID])
import {
  listAttachedTransitions,
  mergeTransitionParams,
  paintTransition,
  pairFromPlan,
  transitionAssetById,
  transitionProgressAt,
  transitionSlotKey,
  type AttachedTransition,
  type TransitionPair,
  type TransitionPlan,
  type TransitionSide,
  type TransitionSlot
} from './transitions'
import { drawMotionAsset, motionAssetById, motionIdFromPath, type MotionMediaRequest } from './motion'
import { drawStickerAsset, stickerAssetById, stickerIdFromPath } from './stickers'
import { boolParam, isMaterialSlot, mergeMotionParams, motionControls, numParam, paramApplies, type MotionParamDef, type MotionValues } from './motionParams'
import { isMaterialToken, livePicture, materialToken, setLivePictures, type MotionPicture } from './motionImages'
import { DEPTH_PUSH_ID } from './depthPush'
import { parseRotoRef } from './rotoCodec'
import { rotoMasksVersion, rotoPending, warmRoto } from './rotoMasks'
import { ROTO_MASK_ID, rotoMaskPaths } from './fxRotoMask'
import { faceMeshRefAt, parseFaceMeshRefs } from './faceMeshCodec'
import { faceMeshFor, faceMeshPending, warmFaceMesh } from './faceMeshes'
import { FACE_IDS } from './fxFace'
import { LIVE_LIP_ID } from './fxLiveLips'
import { liveLipValues } from './liveLipAudio'
import { advancedLips, prefetchLips } from './liveLipCache'
import { FACE_MESH_IDS } from './fxTrackFace'
import { CARRY_IDS, fxGeometryOf, setFxGeometryEpoch } from './fxTrack'
import { carryMatrix } from './fxTrackPlus'
import { effectFontsReady, effectFontsSettled } from './effectFonts'
import { LIST_IDS } from './fxList'
import { EB3_SUBCUT_IDS, EB3_WINDOW_IDS } from './fxEb3'
import { GLASS_SUBJECT_IDS } from './fxGlass'
import { R1_REELS_BEHIND_ID } from './fxEditorR1Reels'
import { EB5FRENZY_IDS } from './fxEb5Frenzy'
import { PreviewMixer, type MixVoiceNeed } from './mixer'
import { previewLog } from './previewLog'
import { AnimatedImageStore, isAnimatedImagePath } from './animatedImage'
import { faceWeight, fontFamilyOf } from './fontKit'
import { subtitleFontRatio } from './subtitleLayout'

/** 合成序号（所有引擎实例共用一个计数）：跟踪绑定只认这一次合成里记下的摆放，见 carryFor */
let geometryEpochSeq = 0

/**
 * 能直接上传成 GL 纹理、同时又能被 Canvas2D `drawImage` 的源。
 *
 * 不用内置的 `TexImageSource`：那个类型包含 `ImageData`，不属于 `CanvasImageSource`，
 * 于是没法写成 `source is TexImageSource` 的类型守卫。这里取两边的交集。
 */
type GlUploadSource = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement | ImageBitmap

/**
 * 一个可绘制源的像素尺寸。
 *
 * 取源点有七处，每一处原来都内联一遍同样的 `instanceof` 三分支 —— 而随着
 * 新解码器给出的 `ImageBitmap` / `OffscreenCanvas` 加入，分支只会更多。
 * 收成一个函数，漏掉某个类型时是一处而不是七处。
 */
function sourcePixelWidth(source: CanvasImageSource | null): number {
  if (!source) return 0
  if (source instanceof HTMLVideoElement) return source.videoWidth
  if (source instanceof HTMLImageElement) return source.naturalWidth
  // SVG 没有可靠的像素尺寸（取决于 viewBox 与 CSS），这条路径上也不会出现
  if (source instanceof SVGImageElement) return 0
  /**
   * `VideoFrame` 用的是 `displayWidth`（已经算上 SAR / 旋转），而不是 `width`。
   * 取 `codedWidth` 会在非方形像素的素材上把画面拉扁。
   */
  if ('displayWidth' in source) return source.displayWidth
  return source.width
}

function sourcePixelHeight(source: CanvasImageSource | null): number {
  if (!source) return 0
  if (source instanceof HTMLVideoElement) return source.videoHeight
  if (source instanceof HTMLImageElement) return source.naturalHeight
  if (source instanceof SVGImageElement) return 0
  if ('displayHeight' in source) return source.displayHeight
  return source.height
}

/** 复合片段最多嵌套多少层（防御异常工程数据造成的无限递归）。 */
const COMPOUND_MAX_DEPTH = 6

/**
 * 两份工程只差在节点图（scene3d）或名字上：每条时间线的片段、轨道和素材表都还是同一份。
 * 这时 3D合成按层出的图（视频解码 + 效果）不用重画，只重做 3D 那一步。
 */
function sameLayerSources(previous: Project, next: Project): boolean {
  if (previous.assets !== next.assets || previous.width !== next.width || previous.height !== next.height) return false
  if (previous.fps !== next.fps || previous.timelines.length !== next.timelines.length) return false
  return next.timelines.every((timeline, index) => {
    const before = previous.timelines[index]
    return before === timeline || (before?.id === timeline.id && before.clips === timeline.clips && before.tracks === timeline.tracks)
  })
}

/**
 * 解码帧缓存的字节预算。
 *
 * 为什么从默认的 256MB 提到 1GB：实测日志里缓存**全程贴着上限**跑 ——
 * 一帧按画布尺寸缓存约 1~2MB（4K 竖屏素材到 8MB），256MB 只装得下 150~250 帧，
 * 而这些帧要被时间线上同时出现的**所有**文件分摊（4 个文件时每个只剩两三秒）。
 * 结果是解码 10683 帧、淘汰 10320 帧（96%），命中率只有 33% ——
 * 也就是拖动播放头时三分之二的位置都得现场 seek + 解码，那就是「静帧」。
 *
 * 1GB 的 `ImageBitmap` 主要占显存。对本项目的目标机器（独显 8GB 以上）是安全的，
 * 而且 LRU 会自己收敛到实际工作集，不会白占 —— 只有真的在拖大工程时才会涨到上限。
 * 真要再调，把它做成设置项比继续猜一个数更合适。
 */
const FRAME_CACHE_BYTES = 1024 * 1024 * 1024

/**
 * 引擎实例编号。
 *
 * 转场合成用的 plate 是模块级全局（主引擎和所有复合片段子引擎共用），
 * 所以「这块 plate 里装的是谁的内容」必须能区分到实例，否则子引擎画一帧
 * 就会把主引擎那一侧的保留内容顶掉。
 */
let engineSeq = 0

/**
 * back 解码器就绪检查的轮询间隔与总预算。
 *
 * 这里原来是「48ms 一到就把 back 推上台，判据只有 videoWidth > 0」。
 * 那个判据既不看 back.seeking 也不看 currentTime 有没有到目标，于是在长 GOP
 * 高分辨率源上（实测 seek P90 554ms、最大 1217ms）几乎每次都会把一个**还在 seek 中、
 * 画面还停在旧位置**的解码器换成 front —— 表现就是拖动时画面黑一下、或者往回跳一段。
 * 日志里 91 次 swap 全部 reason:"timeout"、一次 "seeked" 都没有，就是这个原因。
 *
 * 现在改成：优先等 requestVideoFrameCallback（真有新帧被呈现才算就绪），
 * 定时器只做兜底轮询，并且必须「不在 seek 中 + readyState≥2 + currentTime 到位」才提升。
 * 预算耗尽仍不到位时才退而求其次用旧帧顶住，并单独记一条，便于区分这两种情况。
 */
const BACK_PROMOTE_STEP_MS = 100
const BACK_PROMOTE_BUDGET_MS = 1500

/**
 * 顶层画面暂时取不到源时，最多保持上一帧多久（毫秒）。
 *
 * 为什么需要：播放/暂停切换时必然走一次 `play-sync` seek（front.paused 为真就会触发），
 * 而这一刻 Chromium 会把 front 的 readyState 掉到 1（日志里 `seek issue … "rs":1`），
 * 于是顶层的取源级联全部落空、`source` 为 null。画布此时已经清过、下层也已经画上去了，
 * 顶层被 continue 跳过的直接结果就是**露出下层轨道的画面**。
 * 实测这个窗口：没有代理时 336ms（约 10 帧），有代理时 9~14ms（不到一帧）——
 * 完全对应「代理没生成前格外严重」。
 *
 * 所以宁可整帧不动（保持上一帧完整画面），也不能只丢顶层让下层露出来。
 * 但不能无限保持：素材真的丢了/坏了的时候要让画面落到剩下的层上，否则预览会永久冻住。
 */
const TOP_HOLD_MS = 2000

/**
 * front 连续多少帧都已经对准了，才把顶住画面的备用解码器放手。
 *
 * 这是「转场过后画面短暂定格」的修法。原来的判据是单帧的 `!frontOnTime(...)`：
 * front 只要有**一帧**碰巧对准，备用解码器就会被 `pruneExtras` 销毁
 * （`removeAttribute('src')` + `load()`，不可逆）。而播放中的 front 位置是抖的 ——
 * 下一帧它又漂出容差、或者被 `catch-up` 重新 seek 到 readyState 1，
 * 这时备用解码器已经没了，顶层一个可用源都不剩，于是命中 TOP_HOLD 的
 * 「保持上一帧」分支 —— 画面就定在那里，直到 front 自己好起来。
 *
 * 6 帧在 30fps 下是 0.2 秒，足够跨过 front 换源后的抖动期；
 * 代价只是多留一个解码器 0.2 秒，`pruneExtras` 的上限告警（>8 个）不会因此触发。
 */
const SPARE_RELEASE_STREAK = 6

/**
 * 播放中等 front 换源加载最多给多久（毫秒）。
 *
 * 这是「预览时会出现静帧卡顿」的另一个来源。剪切点上 front 要换源，而换源分支里
 * `await waitForMedia(front)` 用的是默认 10 秒预算 —— 播放中一旦碰上慢加载的素材
 * （大文件、没有代理、机械硬盘、首次读取），整个 drawFrame 就卡在这一行，
 * 而时钟还在走：画面冻住不动，最坏能冻十秒，超时之后还会掉进「无法预览」黑板。
 *
 * 播放中改成短预算 + 超时不算错误：这一帧放弃（画布保留上一帧完整画面），
 * 下一帧 front 就绪后自然接上。冻几帧和冻十秒是两件不同的事。
 * 暂停/逐帧/导出仍然用完整预算 —— 那些场景要的是正确的画面，不是及时的画面。
 */
const PLAYING_LOAD_WAIT_MS = 400

/**
 * `<video>.playbackRate` 能写的范围。
 *
 * Chromium 的 HTMLMediaElement 只接受 0.0625~16（0 除外），超出直接抛 NotSupportedError ——
 * 变速曲线能到 SPEED_V_MAX（100×），所以 applyRate 必须夹在这里面，绝不能把原值赋过去。
 */
const PLAYBACK_RATE_MIN = 0.0625
const PLAYBACK_RATE_MAX = 16

/**
 * 元素还能「连续播放 + 漂移纠偏」的最高倍率；超过它，画面改成「元素暂停 + 逐帧 seek」（见 seekDrive）。
 *
 * 取浏览器上限 16：再往上元素的倍率被夹在 16，目标却以 N× 前进，漂移每帧都超过纠偏容差，
 * 结果是元素一边以 16× 解码一边被反复 seek（每次 seek 都让 readyState 掉到 1），画面抽搐、几乎画不出来。
 * 逐帧 seek 至少保证每一次跳完都能被画出来一帧，画面单调往前跳，不会被拽回去。
 * 只影响走 `<video>` 的素材 —— 走新解码器（pull）的素材本来就是按帧号取帧，倍率多高都一样。
 * 解码跟不上 16× 的重素材（4K 长 GOP）想再早切换，改这一个数即可。
 */
const CONTINUOUS_RATE_MAX = 16

/** 这个倍率下 `<video>` 元素该不该停下来改走逐帧 seek */
function needsSeekDrive(rate: number): boolean {
  return Number.isFinite(rate) && rate > CONTINUOUS_RATE_MAX
}

/**
 * 导出取帧：等一个源加载好最多给多久。
 *
 * 比预览的 10 秒更宽：导出时每帧都要精确到位，而第一次碰到某个素材还要建解码器、
 * 读索引。宁可这一帧多等几秒，也不能写出一个错帧 —— 成品里没法「再看一眼」纠正。
 */
const EXPORT_MEDIA_TIMEOUT_MS = 30_000

/**
 * 同一个源最多重发几次 seek。
 *
 * seekVideo 内部只等 600ms 就 resolve（预览要的是不卡手），长 GOP 高分辨率源实测
 * seek P90 能到 554ms、最大 1217ms。所以导出路径必须能接着等，否则每逢大关键帧间隔
 * 就写出一个偏了十几帧的画面。
 */
const EXPORT_SEEK_ATTEMPTS = 8

/**
 * 播放时往前预读多少个时间线帧（30fps 下约 0.8 秒）。
 *
 * 实测原始 4K 素材一次 seek（重开解码器、从关键帧解到目标）要 300~500ms：剪切点之后那一段
 * 如果等播到了才开始解，画面就在每个剪切点上停 0.3~0.5 秒（同一条素材剪成很多段的口播尤其明显）。
 * 预读窗口要比一次 seek 长，剪切点之后的帧才能在播到之前解好。
 * 总量还会被取帧池按缓存预算截断（多轨时自动变短）。
 */
const READ_AHEAD_FRAMES = 24

/** 预读计划每推进几帧刷新一次（窗口末端每次往前伸这么多帧）。 */
const READ_AHEAD_REFRESH = 4

/**
 * 同一个文件上的转场入场侧，提前多少帧预热（30fps 下 2.5 秒）。见 warmTransitionSides。
 * 要盖住「原始长 GOP 素材重开一次解码器」的最坏耗时（实测 4K60 竖屏 840ms）还留余量。
 */
const WARM_AHEAD_FRAMES = 75

/**
 * 同一帧里同一个文件被几路画面同时要（转场两侧、叠在两层上）：给这些项标上 `concurrent`，
 * 取帧池据此让各路各用各的读取器，不互相抢（见 pool 的 STREAM_HOLD_MS）。
 */
function markConcurrent(items: Array<{ url: string; stream?: string; concurrent?: boolean }>): void {
  if (items.length < 2) return
  const streamsByUrl = new Map<string, Set<string>>()
  for (const item of items) {
    if (item.stream === undefined) continue
    const set = streamsByUrl.get(item.url) ?? new Set<string>()
    set.add(item.stream)
    streamsByUrl.set(item.url, set)
  }
  for (const item of items) {
    if ((streamsByUrl.get(item.url)?.size ?? 0) > 1) item.concurrent = true
  }
}

/**
 * 播放中一次合成最多被「等」多久就允许下一次合成另起炉灶（毫秒）。
 *
 * 正常情况下闸门保证同时只有一次合成在飞（见 onClockFrame）。这个值只防一种情况：
 * 某次合成卡死在一个永远不回来的取帧上 —— 没有它，闸门会一直关着，播放头走、画面永远不动。
 */
const PLAY_DRAW_STUCK_MS = 1500

/**
 * 播放中某一层的帧没在缓存里时，最多等多久就先拿这一层最近的一张现成的帧顶上（毫秒）。
 * 一帧的时长左右：等得到就是精确帧，等不到就让别的层照常往前走。
 */
const PLAY_LAYER_WAIT_MS = 26

/**
 * 拖动中某一层的帧没在缓存里时，最多等多久就先拿最近一张现成的帧顶上（毫秒）。
 *
 * 拖动的出图泵同时只允许一次合成在飞（见 pumpScrubDraw），所以一次合成等得越久，
 * 下一次按最新播放头出图就越晚。原始素材关键帧间隔常常 4~6 秒，快扫时一次请求要前滚上百帧：
 * 原来就干等它走完，画面停在原地，手已经拖出去好几秒。现在等两三个屏幕刷新，等不到就先画
 * 解码路上留下的进度帧（见 SCRUB_PROGRESS_MS），解码在后台接着往前走；停手之后自动补画精确帧。
 */
const SCRUB_LAYER_WAIT_MS = 40

/** 拖动时长距离前滚每隔多久留一张进度帧（毫秒）。 */
const SCRUB_PROGRESS_MS = 40

/** 拖动顶替帧最多往回找多远（秒）。只在同一个片段的入点之后找，不会拿到别的镜头。 */
const SCRUB_STANDIN_BACK_SEC = 4

export const GPU_2D: CanvasRenderingContext2DSettings = {
  alpha: false,
  desynchronized: true,
  willReadFrequently: false
}

export type MediaUrlFactory = (filePath: string) => string

export type DrawFrameOptions = {
  preview?: boolean
  skipSeek?: boolean
  presentOnly?: boolean
  /**
   * 只做「解析图层 + 建源 + 发起 seek」，不合成、不清屏、不递归渲染复合片段。
   *
   * 专给导出的第一遍用。`renderExportFrame` 对同一帧调两次 drawFrame，
   * 第一遍的唯一目的是让引擎算出每个源的目标时间（`frontWantSec` / `extraWanted`）
   * 好让 settleSources 有东西可等 —— 它画出来的那一帧必然是用还没对齐的源画的，
   * 马上就会被第二遍覆盖，整个合成过程是纯浪费。
   *
   * 1080p 一帧完整合成（清屏 + 逐层 drawImage + 效果链 + 转场 + 复合片段递归）
   * 是导出耗时里最大的一块，去掉这一遍相当于把渲染开销砍掉接近一半。
   */
  prepareOnly?: boolean
}

/** 某一帧的合成结构快照（`auditFrame` 的产物，导出自检与诊断报告用）。 */
export type FrameAudit = {
  frame: number
  /** 自下而上的层，`rounds` 是这一层要经过几轮效果 */
  layers: Array<{
    kind: string
    name: string
    clipId: string
    trackId: string
    rounds: number
    opacity: number
  }>
  /** 找不到作用目标、这一帧不生效的效果 */
  deadEffects: string[]
  /** 带参数关键帧的层 */
  keyframed: Array<{ clipId: string; kind: string; params: string[] }>
  transitionLayers: number
  /** 至少有一条转场解出了两侧画面 */
  transitionResolved: boolean
}

function containRect(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number
): { x: number; y: number; w: number; h: number } {
  if (srcW <= 0 || srcH <= 0) return { x: 0, y: 0, w: dstW, h: dstH }
  const scale = Math.min(dstW / srcW, dstH / srcH)
  const w = srcW * scale
  const h = srcH * scale
  return { x: (dstW - w) / 2, y: (dstH - h) / 2, w, h }
}

/**
 * solo 是**按域**判定的：画面轨一个域、字幕轨一个域、音频轨一个域。
 *
 * 原来画面侧的判据是 `track.kind !== 'audio'`，把字幕轨也算进了画面域 ——
 * 于是给某条字幕轨点 solo，所有视频层都被隐藏了（画面全黑只剩字幕）。
 * 而 solo 一条字幕轨的实际意图是「只看这一条字幕轨」，画面不该受影响。
 */
function videoSoloActive(tracks: Track[]): boolean {
  return tracks.some((track) => track.solo && (track.kind === 'video' || track.kind === 'mixed'))
}

function subtitleSoloActive(tracks: Track[]): boolean {
  return tracks.some((track) => track.solo && track.kind === 'subtitle')
}

function trackShowsVideo(
  track: Track | undefined,
  soloVideo: boolean,
  soloSubtitle: boolean
): boolean {
  if (!track || track.kind === 'audio') return false
  // 字幕轨只受字幕域的 solo 影响；画面轨只受画面域的 solo 影响
  if (track.kind === 'subtitle') return soloSubtitle ? Boolean(track.solo) : true
  return soloVideo ? Boolean(track.solo) : true
}

function isStillAsset(kind: string): boolean {
  return kind === 'image' || kind === 'subtitle'
}

/**
 * 复合片段不是文件素材：它的 path 是 `kb-compound:<时间线id>`，
 * 绝对不能当成视频/图片源去加载（会直接 404 让整个预览黑屏），
 * 画面由子引擎渲染子时间线得到。
 */
function isCompoundAsset(kind: string): boolean {
  return kind === 'compound'
}

function isCaptionAsset(path: string): boolean {
  return path.startsWith('kb-caption:')
}

/** 字幕样式与进出场动画（样式/动画由字幕窗口写入 clip.subtitle.params）。 */
function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

/** 圆角矩形路径（字幕底条/卡片用）。 */
function addRoundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, Math.min(w, h) / 2))
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

/**
 * 字幕字体族。
 *
 * 已收口到 `fontKit`。原来这里是五套并行实现之一，而且和 `motion.ts`、`effects.ts`
 * 里的另外两套**互相不一致**（字幕的默认档带 `Segoe UI`、动效的不带、遮罩文字连
 * 楷体分支都没有）—— 同一画面里字幕和花字的中文可能来自不同字体。
 */
function subtitleFontFamily(key: string): string {
  return fontFamilyOf(key)
}

type SubtitleChar = { ch: string; accent: boolean }

/**
 * 字幕渲染：排版（换行/对齐/字距/行距）→ 样式（底色/描边/阴影/渐变/霓虹/卡片/下划线）
 * → 关键词强调 → 逐字动画（打字机/卡拉OK/跳动/波浪/抖动）→ 出场。样式与动画全部来自
 * clip.subtitle.params，因此字幕窗口、属性面板、缩略图三处完全一致。
 */
export function paintSubtitleText(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
  height: number,
  opacity: number,
  params: Record<string, unknown> = {},
  localSec = 0,
  totalSec = 0
): void {
  if (!text.trim()) return
  const num = (key: string, fallback: number): number => {
    const value = Number(params[key])
    return Number.isFinite(value) ? value : fallback
  }
  const str = (key: string, fallback: string): string => {
    const value = params[key]
    return typeof value === 'string' && value ? value : fallback
  }
  const bool = (key: string, fallback: boolean): boolean => {
    const value = params[key]
    return typeof value === 'boolean' ? value : fallback
  }
  const style = str('style', 'default')
  const anim = str('anim', 'none')
  const ease = str('ease', 'easeOut')
  const outMode = str('outMode', 'fade')
  const scale = Math.max(0.05, num('scale', 1))
  const centerX = Math.min(1, Math.max(0, Number.isFinite(num('x', 0.5)) ? num('x', 0.5) : 0.5))
  const centerY = Math.min(1.5, Math.max(-0.5, num('y', 0.86)))
  // 动画时长：可按固定秒数，也可按片段时长比例（进场/出场各占多少）
  const animMode = str('animMode', 'seconds')
  const animRatio = Math.min(0.5, Math.max(0.02, num('animRatio', 0.15)))
  const outRatio = Math.min(0.5, Math.max(0, num('outRatio', 0.12)))
  const useRatio = animMode === 'ratio' && totalSec > 0.01
  const inSec = useRatio ? Math.max(0.02, totalSec * animRatio) : Math.max(0.01, num('animSec', 0.35))
  const outSec = useRatio ? Math.max(0, totalSec * outRatio) : Math.max(0, num('outSec', 0.25))
  const align = str('align', 'center')
  const maxWidth = Math.min(1, Math.max(0.05, num('maxWidth', 0.92))) * width
  const spacing = num('letterSpacing', 0)
  const lineHeightRatio = Math.min(6, Math.max(0.4, num('lineHeight', 1.18)))
  const color = str('color', '#ffffff')
  const accentColor = str('accentColor', '#ffd400')
  const strokeColor = str('strokeColor', '#0b1020')
  const strokeWidth = Math.max(0, num('strokeWidth', style === 'outline' ? 0.22 : 0.12))
  const shadowColor = str('shadowColor', 'rgba(0,0,0,0.75)')
  const shadowBlur = Math.max(0, num('shadowBlur', style === 'pop' || style === 'shadow' ? 0.5 : 0.18))
  const shadowY = num('shadowY', style === 'shadow' ? 0.12 : 0.04)
  const glow = Math.max(0, num('glow', style === 'neon' ? 0.6 : 0))
  const glowColor = str('glowColor', style === 'neon' ? accentColor : color)
  const bgColor = str('bgColor', style === 'block' ? '#ffd400' : 'rgba(0,0,0,0.72)')
  const bgOpacity = Math.min(1, Math.max(0, num('bgOpacity', style === 'block' ? 1 : 0.72)))
  const bgRadius = Math.max(0, num('bgRadius', style === 'card' ? 0.35 : 0))
  const bgPad = Math.max(0, num('bgPad', 0.5))
  const keyword = str('keyword', '').trim()
  const accentMode = str('accentMode', 'color')
  // Older projects inherit the base ink. A light emphasis block can opt in
  // to a dark foreground without recolouring the rest of the sentence.
  const blockTextColor = str('blockTextColor', '')
  const accentScale = Math.max(0.2, num('accentScale', 1.25))
  const showCursor = bool('cursor', anim === 'type')
  const fontKey = str('font', 'sans')
  // 只有一个字重的字体（像素字、毛笔字）按它自己的字重画，不让浏览器合成加粗
  const weight = faceWeight(fontKey, Math.round(Math.min(900, Math.max(100, num('weight', style === 'pop' ? 800 : 600)))))
  const italic = bool('italic', false)
  // 双行 / 双语字幕：副行单独字号、字重、颜色与间距
  const secondText = str('secondText', '')
  const secondScale = Math.min(4, Math.max(0.05, num('secondScale', 0.7)))
  const secondColor = str('secondColor', color)
  const secondWeight = faceWeight(fontKey, Math.round(Math.min(900, Math.max(100, num('secondWeight', 500)))))
  const secondItalic = bool('secondItalic', false)
  const secondGap = Math.max(0, num('secondGap', 0.35))
  const secondDelay = Math.max(0, num('secondDelay', 0.1))
  // 上下滚动（提词器）：当前行清晰，上下行变暗变糊
  const rollDim = Math.min(1, Math.max(0, num('rollDim', 0.78)))
  const rollBlur = Math.max(0, num('rollBlur', 0.55))

  const ratio = subtitleFontRatio(style)
  const fontSize = Math.max(10, height * ratio * scale)
  const lineH = fontSize * lineHeightRatio
  const fontString = `${italic ? 'italic ' : ''}${weight} ${Math.round(fontSize)}px ${subtitleFontFamily(fontKey)}`

  // 关键词切段（高亮用强调色/底色/放大）
  const segs: SubtitleChar[] = []
  const matchRanges: Array<[number, number]> = []
  if (keyword) {
    const lower = text.toLowerCase()
    const key = keyword.toLowerCase()
    // 西文关键词按整词对：「talent」不点亮「talented」里的那一截（2026-12-11 人物聚焦 风格1 英文成片）；
    // 允许复数（-s / -es / 's）。中文照旧按包含
    const latin = /[\p{Script=Latin}\p{N}]/u
    const headLatin = latin.test(key[0] ?? '')
    const tailLatin = latin.test(key[key.length - 1] ?? '')
    const plural = /^(?:'s|’s|es|s)/
    let from = lower.indexOf(key)
    while (from >= 0) {
      let end = from + keyword.length
      if (tailLatin) {
        const tail = plural.exec(lower.slice(end))
        if (tail && !latin.test(lower[end + tail[0].length] ?? '')) end += tail[0].length
      }
      const okHead = !headLatin || !latin.test(lower[from - 1] ?? '')
      const okTail = !tailLatin || !latin.test(lower[end] ?? '')
      if (okHead && okTail) matchRanges.push([from, end])
      from = lower.indexOf(key, from + Math.max(1, keyword.length))
    }
  }
  const isAccent = (index: number): boolean => matchRanges.some(([a, b]) => index >= a && index < b)
  for (let i = 0; i < text.length; i += 1) {
    segs.push({ ch: text[i], accent: isAccent(i) })
  }

  // 排版：按字符测宽 + 自动换行（主行与副行共用同一套排版器）
  ctx.save()
  type Placed = SubtitleChar & { w: number; line: number; x: number; index: number }
  const layoutChars = (
    items: SubtitleChar[],
    size: number,
    itemWeight: number,
    itemItalic: boolean,
    gapPx: number,
    reserveScale = 1
  ): { lines: Placed[][]; placed: Placed[] } => {
    ctx.font = `${itemItalic ? 'italic ' : ''}${itemWeight} ${Math.round(size)}px ${subtitleFontFamily(fontKey)}`
    const spaceW = ctx.measureText(' ').width
    // 英文整词换行默认开：以前默认关，英文字幕在词中间断行（「Ava Juerge / ns」「alway / s」，2026-12-11）。
    // 只影响拉丁字母和数字组成的词，中文照旧逐字断；面板里取消勾选（写 false）还是逐字断
    const preserveWords = bool('wordWrap', true)
    const wordCharacter = /[\p{Script=Latin}\p{N}'’\-]/u
    // 句末 / 句中标点不单独掉到下一行（「Submit your test edit / ,」），挂在上一行末尾，宁可略出一点宽
    const closingPunct = /[,.!?;:…，。！？；：、)\]）】」』”’"]/u
    const widths = items.map((seg) => {
      const baseW = seg.ch === ' ' ? spaceW : ctx.measureText(seg.ch).width
      const reserve = reserveScale > 1.02 && (seg.accent || reserveScaleAll) ? reserveScale : 1
      return (baseW + gapPx) * reserve
    })
    const outLines: Placed[][] = []
    const outPlaced: Placed[] = []
    let row: Placed[] = []
    let rowW = 0
    let idx = 0
    const flush = (): void => {
      if (row.length) outLines.push(row)
      row = []
      rowW = 0
    }
    for (const [at, seg] of items.entries()) {
      if (seg.ch === '\n') {
        flush()
        idx += 1
        continue
      }
      const w = widths[at]
      if (preserveWords && row.length && wordCharacter.test(seg.ch) && !wordCharacter.test(items[at - 1]?.ch ?? '')) {
        let whole = w
        for (let next = at + 1; next < items.length && wordCharacter.test(items[next].ch); next += 1) whole += widths[next]
        if (whole <= maxWidth && rowW + whole > maxWidth) flush()
      }
      if (rowW + w > maxWidth && row.length && !(preserveWords && closingPunct.test(seg.ch))) flush()
      const entry: Placed = { ...seg, w, line: outLines.length, x: rowW, index: idx }
      row.push(entry)
      outPlaced.push(entry)
      rowW += w
      idx += 1
    }
    flush()
    return { lines: outLines, placed: outPlaced }
  }
  // 关键词放大：按放大倍数预留间距（卡拉OK 是逐字扫过，只能全行预留）
  // 重点词放大改色：放大是动画自己做的（倍数至少 1.3），同样要预留
  const popScale = Math.max(1.3, accentScale)
  const reserveScale = accentMode === 'scale' ? accentScale : anim === 'accentPop' ? popScale : 1
  const reserveScaleAll = anim === 'karaoke' || anim === 'wordLight'
  const main = layoutChars(segs, fontSize, weight, italic, fontSize * spacing, reserveScale)
  const lines = main.lines
  const placed = main.placed
  const secondSize = fontSize * secondScale
  const secondLineH = secondSize * lineHeightRatio
  const secondBlock = secondText.trim()
    ? layoutChars(
      [...secondText].map((ch) => ({ ch, accent: false })),
      secondSize,
      secondWeight,
      secondItalic,
      secondSize * spacing
    )
    : { lines: [] as Placed[][], placed: [] as Placed[] }
  const total = placed.length
  if (!total) {
    ctx.restore()
    return
  }
  const totalH = lines.length * lineH
  const secondH = secondBlock.lines.length * secondLineH
  const gapPx = secondBlock.lines.length ? fontSize * secondGap : 0
  const shift = (gapPx + secondH) / 2
  const topY = height * centerY - totalH / 2 + lineH / 2 - shift
  const secondTopY = topY + (lines.length - 1) * lineH + gapPx + secondLineH

  // 时间轴
  const inP = clamp01(applyEase(ease, localSec / inSec))
  // 「接上一句」的动画：下一句接得紧时这句不出场，由下一句把它分割 / 顶走 / 滚走
  const holdOut = subtitleHoldsOut(anim, params)
  const outRaw = outSec > 0 && totalSec > 0 && !holdOut ? clamp01((totalSec - localSec) / outSec) : 1
  const outP = outSec > 0 && totalSec > 0 && !holdOut ? clamp01(applyEase(ease, outRaw)) : 1
  const staggerChar = total > 1 ? (inSec * 0.55) / (total - 1) : 0
  const charP = (i: number): number => clamp01(applyEase(ease, (localSec - i * staggerChar) / inSec))
  const karaokeP = anim === 'karaoke' ? inP : 0
  // 逐词高亮：只有正在念的那个词换强调色（wordMarks 由配音的词级时间写入，见 activeWordRange）
  const wordRange = anim === 'wordLight' ? activeWordRange(text, str('wordMarks', ''), localSec, totalSec) : null
  let alpha = Math.min(1, Math.max(0, opacity))
  let groupScale = 1
  let groupScaleX = 1
  let groupDx = 0
  let groupDy = 0
  let groupRot = 0
  if (anim === 'fade' || anim === 'wordLight') alpha *= inP
  else if (anim === 'up') groupDy = (1 - inP) * height * 0.08
  else if (anim === 'down') groupDy = -(1 - inP) * height * 0.08
  else if (anim === 'left') groupDx = (1 - inP) * width * 0.1
  else if (anim === 'right') groupDx = -(1 - inP) * width * 0.1
  else if (anim === 'pop') groupScale = Math.max(0.05, applyEase('back', localSec / inSec))
  else if (anim === 'zoom') groupScale = 0.55 + 0.45 * inP
  else if (anim === 'rotate') groupScale = 0.7 + 0.3 * inP
  else if (anim === 'stamp') groupScale = 1 + 0.9 * (1 - clamp01(applyEase('back', localSec / inSec)))
  else if (anim === 'flip') groupScaleX = Math.max(0.02, inP)
  else {
    // 新增的整组动画（残影滑入 / 弹性拉伸 / 摇摆 / 呼吸 / 心跳 / 漂动），见 subtitleAnims.ts
    const group = subtitleGroupPose(anim, { localSec, inSec, inP, fontSize, width, lineH })
    if (group) {
      groupScale = group.scale
      groupScaleX = group.scaleX
      groupDx = group.dx
      groupDy = group.dy
      groupRot = group.rot
    }
  }
  if (anim === 'flicker') {
    const dip = Math.floor(localSec * 24) % 7 === 0 ? 0.4 : 1
    alpha *= (0.55 + 0.45 * Math.abs(Math.sin(localSec * 22))) * dip
  }
  // 默认的整组入场淡入；自己管透明度的动画不叠（名单在 subtitleAnims.ts）
  if (!subtitleAnimOwnsFade(anim)) alpha *= 0.25 + 0.75 * inP
  // Raise only the group fade. Never reveal unreached typewriter glyphs,
  // override clip opacity or keep the old sentence visible on its way out.
  const entryInk = clamp01(num('subStartOpacity', 0))
  if (entryInk && localSec >= 0 && localSec < inSec) {
    alpha = Math.max(alpha, entryInk * clamp01(opacity))
  }
  // 字以外的图层（上一句、轨道、巨字…）只跟片段透明度和出场走，不跟这句的入场淡入
  let sceneAlpha = Math.min(1, Math.max(0, opacity))
  if (outP < 1) {
    if (outMode === 'fade') alpha *= outP
    else if (outMode === 'up') {
      groupDy -= (1 - outP) * height * 0.08
      alpha *= outP
    } else if (outMode === 'down') {
      groupDy += (1 - outP) * height * 0.08
      alpha *= outP
    } else if (outMode === 'shrink') groupScale *= Math.max(0.05, outP)
    if (outMode === 'fade' || outMode === 'up' || outMode === 'down') sceneAlpha *= outP
  }
  if (alpha <= 0.002) {
    ctx.restore()
    return
  }

  const lineWidth = (row: Placed[]): number => row.reduce((sum, item) => sum + item.w, 0)
  const alignOffset = (rowW: number): number =>
    align === 'left' ? 0 : align === 'right' ? maxWidth - rowW : (maxWidth - rowW) / 2
  const originX = width * centerX - maxWidth / 2

  // 整组变换之前的坐标系：字以外的「back」图层画在这里（上一句不跟这句的位移 / 缩放走）
  const baseMatrix = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null
  ctx.globalAlpha = alpha
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = fontString
  ctx.lineJoin = 'round'
  if (anim === 'blur') ctx.filter = `blur(${((1 - inP) * fontSize * 0.28).toFixed(2)}px)`
  if (anim === 'shake') {
    ctx.translate(
      Math.sin(localSec * 42) * (1 - inP) * fontSize * 0.16,
      Math.cos(localSec * 37) * (1 - inP) * fontSize * 0.12
    )
  }
  if (groupScale !== 1 || groupScaleX !== 1 || groupDx !== 0 || groupDy !== 0 || groupRot !== 0) {
    ctx.translate(width * centerX + groupDx, height * centerY + groupDy)
    if (groupRot !== 0) ctx.rotate(groupRot)
    ctx.scale(groupScaleX, groupScale)
    ctx.translate(-width * centerX, -height * centerY)
  }
  // 上下滚动（提词器）：当前行停在锚点，上下行按距离变暗/变糊
  const rollAnchorY = height * centerY
  const rollProgress = totalSec > 0.001 ? clamp01(localSec / totalSec) : inP
  const rollActive = anim === 'roll' ? rollProgress * Math.max(1, lines.length - 1) : 0
  const lineY = (rowIndex: number): number =>
    anim === 'roll' ? rollAnchorY + (rowIndex - rollActive) * lineH : topY + rowIndex * lineH
  const rollDistance = (rowIndex: number): number =>
    anim === 'roll' ? Math.abs(rowIndex - rollActive) : 0

  // 字以外要画东西的动画（见 subtitleScene.ts）：排版位置算一次，三层共用
  const scene: SubtitleSceneInfo | null = SUBTITLE_SCENE_IDS.has(anim)
    ? {
      ctx,
      anim,
      width,
      height,
      localSec,
      inSec,
      totalSec,
      alpha: sceneAlpha,
      fontSize,
      lineH,
      font: fontString,
      color,
      accentColor,
      strokeColor,
      strokeWidth,
      shadowColor,
      anchorX: width * centerX,
      anchorY: height * centerY,
      maxWidth,
      rows: lines.map((row, rowIndex) => {
        const rowW = lineWidth(row)
        return { x: originX + alignOffset(rowW), y: lineY(rowIndex), w: rowW }
      }),
      chars: placed.map((item) => {
        const rowW = lineWidth(lines[item.line])
        return {
          cx: originX + alignOffset(rowW) + item.x + item.w / 2,
          y: lineY(item.line),
          w: item.w,
          line: item.line,
          index: item.index,
          ch: item.ch,
          accent: item.accent
        }
      }),
      keyword,
      selectColor: str('selectColor', '#2b6cff'),
      context: subtitleAnimWantsContext(anim) ? readSubtitleContext(params) : null
    }
    : null
  if (scene) {
    ctx.save()
    if (baseMatrix) ctx.setTransform(baseMatrix)
    paintSubtitleScene(scene, 'back')
    ctx.restore()
  }

  /**
   * 样式：整行/整块底色。
   *
   * ## 「默认」样式不再带底条
   *
   * 以前 `default` 也在底色名单里，而且画的是一条**整屏宽**的黑条 —— 用户什么都没选，
   * 字幕下面却压着一条 72% 的黑带。默认就该是干净的白字（细描边 + 轻阴影保证可读），
   * 想要底条的去选「黑底条」（`bar`）。
   *
   * ## 多行不能叠出两条底色
   *
   * 每行底色的高度是 `lineH + padY * 1.4`，比行距 `lineH` 高出一截，于是两行字幕的
   * 两块底色中间叠在一起，重叠处透明度翻倍，看上去就是两条条带压在一起。
   * 现在：
   * - `bar`（整条底）把所有行合成**一整块**画一次；
   * - 逐行底色（block / card / pill / glass）行与行之间只留行距那么高，
   *   上下的额外留白只加在首行顶部和末行底部 —— 相邻两块刚好相接、不重叠。
   */
  const wantLineBg =
    style === 'bar' ||
    style === 'block' ||
    style === 'card' ||
    style === 'pill' ||
    style === 'glass'
  const fillBgPath = (x: number, y: number, w: number, h: number, rounded: boolean, radius: number): void => {
    ctx.beginPath()
    if (rounded) addRoundRectPath(ctx, x, y, w, h, radius)
    else ctx.rect(x, y, w, h)
    ctx.fill()
    if (style === 'glass') {
      ctx.globalAlpha = alpha * 0.7
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'
      ctx.lineWidth = Math.max(1, fontSize * 0.03)
      ctx.stroke()
    }
  }
  if (wantLineBg && style === 'bar' && lines.length && anim !== 'roll') {
    // 整条底：所有行一块底，横向铺满画面
    const padY = fontSize * 0.34
    const top = lineY(0) - lineH / 2 - padY
    const bottom = lineY(lines.length - 1) + lineH / 2 + padY
    ctx.save()
    ctx.globalAlpha = alpha * bgOpacity
    ctx.fillStyle = bgColor
    fillBgPath(0, top, width, bottom - top, bgRadius > 0.01, Math.min((bottom - top) / 2, fontSize * bgRadius))
    ctx.restore()
  } else if (wantLineBg) {
    lines.forEach((row, rowIndex) => {
      const rowW = lineWidth(row)
      const bx = originX + alignOffset(rowW)
      const by = lineY(rowIndex)
      const padX = fontSize * bgPad
      const padY = fontSize * 0.34
      const extra = (padY * 1.4) / 2
      const first = rowIndex === 0 || anim === 'roll'
      const last = rowIndex === lines.length - 1 || anim === 'roll'
      const top = by - lineH / 2 - (first ? extra : 0)
      const bottom = by + lineH / 2 + (last ? extra : 0)
      const x0 = style === 'bar' ? 0 : bx - padX
      const w0 = style === 'bar' ? width : rowW + padX * 2
      const h0 = bottom - top
      const rounded = style === 'pill' || style === 'glass' || bgRadius > 0.01 || style === 'card'
      const r =
        style === 'pill'
          ? h0 / 2
          : style === 'glass'
            ? fontSize * 0.4
            : Math.min(h0 / 2, fontSize * (bgRadius > 0.01 ? bgRadius : 0.3))
      ctx.save()
      ctx.globalAlpha = alpha * bgOpacity * (1 - rollDim * Math.min(1, rollDistance(rowIndex)))
      ctx.fillStyle = style === 'glass' ? 'rgba(255,255,255,0.16)' : bgColor
      fillBgPath(x0, top, w0, h0, rounded, r)
      ctx.restore()
    })
  }
  // 副行（双语）底色：同样只在首尾两行加上下留白，行间相接不重叠
  if (secondBlock.lines.length && wantLineBg) {
    secondBlock.lines.forEach((row, rowIndex) => {
      const rowW = lineWidth(row)
      const bx = originX + alignOffset(rowW)
      const by = secondTopY + rowIndex * secondLineH
      const padX = secondSize * bgPad
      const extra = (secondSize * 0.5) / 2
      const top = by - secondLineH / 2 - (rowIndex === 0 ? extra : 0)
      const bottom = by + secondLineH / 2 + (rowIndex === secondBlock.lines.length - 1 ? extra : 0)
      const h0 = bottom - top
      ctx.save()
      ctx.globalAlpha = alpha * bgOpacity
      ctx.fillStyle = bgColor
      ctx.beginPath()
      if (bgRadius > 0.01 || style === 'card' || style === 'pill') {
        const r = style === 'pill' ? h0 / 2 : Math.min(h0 / 2, secondSize * 0.3)
        addRoundRectPath(ctx, bx - padX, top, rowW + padX * 2, h0, r)
      } else {
        ctx.rect(bx - padX, top, rowW + padX * 2, h0)
      }
      ctx.fill()
      ctx.restore()
    })
  }

  /**
   * 荧光笔：强调色的半透明底条从左往右划过每一行（压在字下面，多行依次划）。
   * 条子盖住字的下半截并伸出字底一截 —— 只放在字身里的话，汉字笔画密，几乎全被字和描边挡住。
   */
  if (anim === 'marker') {
    lines.forEach((row, rowIndex) => {
      const p = clamp01(applyEase(ease, (localSec - rowIndex * inSec * 0.6) / inSec))
      if (p <= 0.001) return
      const rowW = lineWidth(row)
      const padX = fontSize * 0.2
      const bx = originX + alignOffset(rowW) - padX
      const by = lineY(rowIndex)
      ctx.save()
      ctx.globalAlpha = alpha * 0.8
      ctx.fillStyle = accentColor
      addRoundRectPath(ctx, bx, by - fontSize * 0.02, (rowW + padX * 2) * p, fontSize * 0.72, fontSize * 0.12)
      ctx.fill()
      ctx.restore()
    })
  }

  // 底色之上、字之下：鼠标选中框、墨晕（跟着整组变换）
  if (scene) paintSubtitleScene(scene, 'mid')

  // 渐变字（逐行应用）
  const gradientFill = (by: number): CanvasGradient => {
    const g = ctx.createLinearGradient(0, by - fontSize * 0.6, 0, by + fontSize * 0.6)
    g.addColorStop(0, color)
    g.addColorStop(1, accentColor)
    return g
  }

  /**
   * 逐字的姿态（位置 / 位移 / 缩放 / 旋转 / 透明度 / 景深模糊），先全部算好，再**分遍**画。
   *
   * 原来是一个字一个字地「底色块 → 描边 → 填字」画完再画下一个：后一个字的强调底色块（比字宽 0.2 个字号）
   * 和粗描边（「教育」预设 0.28 个字号）会盖到前一个字已经画好的白字上 ——「抄作业」三个字的红底被切成一块块、
   * 前一个字的右半边被后一个字的描边啃掉，看上去就是字叠在一起。现在所有字的底色块先画，再画所有描边，
   * 再画所有影子，最后画所有字：任何字的描边、底色、影子都在所有字的下面。
   */
  type Glyph = {
    item: Placed
    cx: number
    y: number
    dx: number
    dy: number
    sx: number
    sy: number
    rot: number
    alpha: number
    blur: number
    accentOn: boolean
    /** 这一帧画的字（乱码解码会换字，其余就是 item.ch） */
    ch: string
    /** 水平斜切（tan 值） */
    skewX: number
    /** 旋转支点相对字中心的竖直偏移 */
    pivotY: number
    /** 竖直可见范围 [上, 下]，null = 不裁 */
    clip: [number, number] | null
    /** 覆盖填充色，null = 按样式 */
    fill: string | null
    /** 白色高光 0..1 */
    glint: number
  }
  const glyphs: Glyph[] = []
  const charPoseAnim = hasSubtitleCharPose(anim)
  // 乱码解码：汉字的随机字从这条字幕自己的汉字里挑，不会冒出不相干的生僻字
  const scramblePool =
    anim === 'scramble' || anim === 'slotRoll' ? placed.map((p) => p.ch).filter((ch) => ch.charCodeAt(0) >= 0x2e80) : []
  // 关键词字的序号（鼠标选中按这个顺序拖过去）
  const accentRank = new Map<number, number>()
  for (const p of placed) if (p.accent) accentRank.set(p.index, accentRank.size)
  placed.forEach((item) => {
    const row = lines[item.line]
    const rowW = lineWidth(row)
    const startX = originX + alignOffset(rowW)
    const y = lineY(item.line)
    const cx = startX + item.x + item.w / 2
    const cp = charP(item.index)
    const raw = clamp01((localSec - item.index * staggerChar) / inSec)
    if (anim === 'type' && item.index >= Math.ceil(inP * total)) return
    // 遮罩擦除：按行从左到右露出
    if (anim === 'wipe' && item.x + item.w / 2 > inP * rowW) return
    // 滚动：上下行变暗 + 景深模糊
    const dist = rollDistance(item.line)
    const lineAlpha = 1 - rollDim * Math.min(1, dist)
    const lineBlur = anim === 'roll' ? Math.min(1.6, dist) * rollBlur * fontSize * 0.2 : 0
    let dy = 0
    let dx = 0
    let scaleChar = 1
    let scaleCharY = 1
    let rot = anim === 'rotate' ? (1 - cp) * 0.5 : 0
    let charAlpha = 1
    let charBlur = 0
    let skewX = 0
    let pivotY = 0
    let clip: [number, number] | null = null
    let shownCh = item.ch
    let fill: string | null = null
    let glint = 0
    if (charPoseAnim) {
      // 新增的逐字动画，姿态算法见 subtitleAnims.ts
      const pose = subtitleCharPose(anim, {
        index: item.index,
        localSec,
        inSec,
        inP,
        ease,
        raw,
        cp,
        fontSize,
        width,
        height,
        lineH,
        line: item.line,
        y,
        cx,
        rowStartX: startX,
        rowW,
        ch: item.ch,
        pool: scramblePool,
        accentColor,
        strokeWidth,
        accent: item.accent,
        accentRank: accentRank.get(item.index) ?? -1,
        accentCount: accentRank.size,
        total,
        color,
        accentScale: popScale
      })
      if (!pose) return
      dx = pose.dx
      dy = pose.dy
      scaleChar = pose.sx
      scaleCharY = pose.sx > 0 ? pose.sy / pose.sx : 1
      rot = pose.rot
      charAlpha = pose.alpha
      charBlur = entryInk && localSec < inSec
        ? Math.min(pose.blur, fontSize * (1 - entryInk) * .34) : pose.blur
      skewX = pose.skewX
      pivotY = pose.pivotY
      clip = pose.clip
      shownCh = pose.ch
      fill = pose.fill
      glint = pose.glint
    } else if (anim === 'jump') dy = -Math.abs(Math.sin(cp * Math.PI)) * fontSize * 0.4
    else if (anim === 'wave') dy = Math.sin(localSec * 6 + item.index * 0.55) * fontSize * 0.14
    else if (anim === 'glitch') {
      dx = Math.sin(localSec * 57 + item.index * 2.1) * (1 - inP) * fontSize * 0.35
      dy = Math.cos(localSec * 61 + item.index * 1.7) * (1 - inP) * fontSize * 0.2
      if (Math.floor(localSec * 30 + item.index) % 9 === 0) dx += fontSize * 0.5
    } else if (anim === 'flipBig') {
      // 翻转大字：每个字像卡片绕水平轴翻上来（从侧立到正面），逐字错开、带回弹
      const fp = clamp01(applyEase('back', clamp01(cp)))
      scaleCharY = Math.max(0.02, Math.abs(Math.sin((Math.PI * fp) / 2)))
      scaleChar = 0.94 + 0.06 * fp
    }
    // 默认的逐字 0.6→1 放大；自己管逐字缩放的动画不叠（名单在 subtitleAnims.ts）
    if (!subtitleAnimOwnsCharScale(anim)) {
      scaleChar = 0.6 + 0.4 * cp
    }
    const highlighted = karaokeP > 0 ? item.index < karaokeP * total : item.accent
    const spoken = !!wordRange && item.index >= wordRange[0] && item.index < wordRange[1] && item.ch.trim() !== ''
    const accentOn = item.accent || spoken || (karaokeP > 0 && highlighted)
    // 重点词放大改色自己管关键词的放大（先正常大小进场，进完再弹大）
    if (accentOn && accentMode === 'scale' && anim !== 'accentPop') scaleChar *= accentScale
    glyphs.push({
      item,
      cx,
      y,
      dx,
      dy,
      sx: scaleChar,
      sy: scaleChar * scaleCharY,
      rot,
      alpha: alpha * lineAlpha * charAlpha,
      blur: lineBlur + charBlur,
      accentOn,
      ch: shownCh,
      skewX,
      pivotY,
      clip,
      fill,
      glint
    })
  })
  /** 在一个字自己的坐标系里画：原点在字中心，旋转 / 位移 / 缩放 / 透明度 / 模糊都已经套好 */
  // This preset underlines each visible row, even when no keyword was tagged.
  // Use the actual layout so wrapping, tracking, type-on and rolling rows agree.
  if (style === 'underline') {
    const spans = new Map<number, { left: number; right: number; alpha: number }>()
    for (const { item, cx, alpha } of glyphs) {
      if (alpha <= 0 || !item.ch.trim()) continue
      const span = spans.get(item.line) ?? { left: Infinity, right: -Infinity, alpha: 0 }
      span.left = Math.min(span.left, cx - item.w / 2)
      span.right = Math.max(span.right, cx + item.w / 2)
      span.alpha = Math.max(span.alpha, alpha)
      spans.set(item.line, span)
    }
    ctx.save()
    ctx.fillStyle = accentColor
    const thickness = Math.max(1, fontSize * 0.075)
    for (const [line, span] of spans) {
      ctx.globalAlpha = span.alpha
      ctx.fillRect(span.left, lineY(line) + fontSize * 0.5, span.right - span.left, thickness)
    }
    ctx.restore()
  }
  const withGlyph = (glyph: Glyph, draw: () => void): void => {
    ctx.save()
    if (glyph.clip) {
      // 竖直遮罩（升起露出）：在字自己的变换之前裁，裁剪线不跟着字动
      ctx.beginPath()
      ctx.rect(-width * 4, glyph.clip[0], width * 9, glyph.clip[1] - glyph.clip[0])
      ctx.clip()
    }
    if (glyph.rot) {
      const pivotY = glyph.y + glyph.pivotY
      ctx.translate(glyph.cx, pivotY)
      ctx.rotate(glyph.rot)
      ctx.translate(-glyph.cx, -pivotY)
    }
    ctx.globalAlpha = glyph.alpha
    if (glyph.blur > 0.25) ctx.filter = `blur(${glyph.blur.toFixed(2)}px)`
    ctx.translate(glyph.cx + glyph.dx, glyph.y + glyph.dy)
    if (glyph.sx !== 1 || glyph.sy !== 1) ctx.scale(glyph.sx, glyph.sy)
    if (glyph.skewX) ctx.transform(1, 0, glyph.skewX, 1, 0, 0)
    draw()
    ctx.restore()
  }
  const still = (glyph: Glyph): boolean =>
    !glyph.rot &&
    !glyph.dx &&
    !glyph.dy &&
    glyph.sx === 1 &&
    glyph.sy === 1 &&
    glyph.blur <= 0.25 &&
    !glyph.skewX &&
    !glyph.clip

  // ⓪ 残影滑入：滑动途中身后拖三层渐淡的影子
  if (anim === 'ghost' && inP < 0.995) {
    const trail = (1 - inP) * fontSize * 1.1
    const fadeTrail = Math.min(1, (1 - inP) * 3)
    for (let k = 3; k >= 1; k -= 1) {
      for (const glyph of glyphs) {
        withGlyph(glyph, () => {
          ctx.globalAlpha = glyph.alpha * (0.5 / k) * fadeTrail
          ctx.fillStyle = glyph.accentOn && accentMode === 'color' ? accentColor : color
          ctx.fillText(glyph.ch, -trail * k, 0)
        })
      }
    }
  }

  // ① 最底下：VHS 错位的青 / 红影
  if (style === 'vhs') {
    for (const glyph of glyphs) {
      withGlyph(glyph, () => {
        ctx.globalAlpha = ctx.globalAlpha * 0.75
        ctx.fillStyle = '#00e5ff'
        ctx.fillText(glyph.ch, -fontSize * 0.06, 0)
        ctx.fillStyle = '#ff2d55'
        ctx.fillText(glyph.ch, fontSize * 0.06, 0)
      })
    }
  }
  // ② 所有字的描边（背景色也用于压边，保证在任意画面上都可读）
  if (strokeWidth > 0.001) {
    for (const glyph of glyphs) {
      withGlyph(glyph, () => {
        ctx.lineWidth = Math.max(1, fontSize * strokeWidth)
        ctx.strokeStyle = strokeColor
        ctx.strokeText(glyph.ch, 0, 0)
      })
    }
  }
  /**
   * ③ 投影单独一遍（霓虹的「影子」是光晕，跟着字走，不在这里）：字形画到画布外、影子按原位置投回来。
   * 影子的偏移不受变换影响，所以要把「画布外」那一点换算回字自己的坐标系。
   */
  const separateShadow =
    shadowBlur > 0.001 &&
    style !== 'neon' &&
    typeof ctx.getTransform === 'function' &&
    typeof DOMPoint !== 'undefined'
  if (separateShadow) {
    const shift = 100000
    for (const glyph of glyphs) {
      withGlyph(glyph, () => {
        const m = ctx.getTransform()
        const at = m.inverse().transformPoint(new DOMPoint(m.e - shift, m.f))
        ctx.shadowColor = shadowColor
        ctx.shadowBlur = fontSize * shadowBlur
        ctx.shadowOffsetX = shift
        ctx.shadowOffsetY = fontSize * shadowY
        ctx.fillStyle = '#000'
        ctx.fillText(glyph.ch, at.x, at.y)
      })
    }
  }
  /**
   * ④ 强调底色块：压在描边和影子上面、字的下面 —— 强调字是「色块上的白字」，粗描边不再把色块吃掉
   * （原来强调字还单独描一圈深色粗边，色块只剩字缝里露出来的几块红）。
   */
  if (accentMode === 'block') {
    /**
     * 连着的几个强调字（同一行、都没在动）合成一整块底色：一个字一块的话，圆角在字和字之间留出缺口，
     * 底色看上去是断的。还在入场动画里（缩放、位移）的字照旧一个字一块，跟着字走。
     */
    let index = 0
    while (index < glyphs.length) {
      const first = glyphs[index] as Glyph
      if (!first.accentOn) {
        index += 1
        continue
      }
      let last = index
      if (still(first)) {
        while (last + 1 < glyphs.length) {
          const next = glyphs[last + 1] as Glyph
          const prev = glyphs[last] as Glyph
          if (!next.accentOn || !still(next) || next.item.line !== first.item.line || next.item.index !== prev.item.index + 1 || next.alpha !== first.alpha) break
          last += 1
        }
      }
      const head = first
      const tail = glyphs[last] as Glyph
      const pad = fontSize * 0.1
      if (last === index) {
        withGlyph(head, () => {
          ctx.fillStyle = accentColor
          const bw = head.item.w + pad * 2
          addRoundRectPath(ctx, -bw / 2, -fontSize * 0.62, bw, fontSize * 1.24, fontSize * 0.14)
          ctx.fill()
        })
      } else {
        ctx.save()
        ctx.globalAlpha = head.alpha
        ctx.fillStyle = accentColor
        const left = head.cx - head.item.w / 2 - pad
        const right = tail.cx + tail.item.w / 2 + pad
        addRoundRectPath(ctx, left, head.y - fontSize * 0.62, right - left, fontSize * 1.24, fontSize * 0.14)
        ctx.fill()
        ctx.restore()
      }
      index = last + 1
    }
  }
  // ⑤ 所有字
  for (const glyph of glyphs) {
    const { item, accentOn, ch } = glyph
    withGlyph(glyph, () => {
      if (shadowBlur > 0.001 && !separateShadow) {
        ctx.shadowColor = style === 'neon' ? accentColor : shadowColor
        ctx.shadowBlur = fontSize * shadowBlur * (style === 'neon' ? 1.4 : 1)
        ctx.shadowOffsetY = fontSize * shadowY
      }
      // 动画指定的颜色（彩虹流光、乱码解码）优先于样式；强调底色块上的字除外（彩色字压在色块上会看不见）
      if (accentOn && accentMode === 'block' && blockTextColor) ctx.fillStyle = blockTextColor
      else if (glyph.fill && !(accentOn && accentMode === 'block')) ctx.fillStyle = glyph.fill
      else if (style === 'gradient') ctx.fillStyle = gradientFill(0)
      else if (style === 'neon') ctx.fillStyle = accentOn ? accentColor : color
      else ctx.fillStyle = accentOn && accentMode === 'color' ? accentColor : color
      ctx.fillText(ch, 0, 0)
      if (glow > 0.001) {
        // 发光：用同色字形再画一遍，阴影形成光晕（任何样式都能加）
        ctx.shadowColor = glowColor
        ctx.shadowBlur = fontSize * glow * 2
        ctx.shadowOffsetX = 0
        ctx.shadowOffsetY = 0
        ctx.fillText(ch, 0, 0)
      }
      if (style === 'neon') {
        ctx.shadowBlur = 0
        ctx.fillText(ch, 0, 0)
      }
      ctx.shadowBlur = 0
      if (style !== 'underline' && accentOn && accentMode === 'underline') {
        ctx.fillStyle = accentColor
        ctx.fillRect(-item.w / 2, fontSize * 0.5, item.w, fontSize * 0.09)
      }
    })
  }
  /**
   * ⑥ 高光（流光扫过、灯管点亮那一下）：同一个字再叠一层带白色辉光的白字。
   * 只叠白色的话默认白字上看不出来，所以靠辉光（shadowBlur）把扫过的位置显出来。
   */
  for (const glyph of glyphs) {
    if (glyph.glint <= 0.01) continue
    withGlyph(glyph, () => {
      ctx.globalAlpha = glyph.alpha * Math.min(1, glyph.glint)
      ctx.shadowColor = 'rgba(255,255,255,0.95)'
      ctx.shadowBlur = fontSize * 0.7 * Math.min(1, glyph.glint)
      ctx.shadowOffsetX = 0
      ctx.shadowOffsetY = 0
      ctx.fillStyle = '#ffffff'
      ctx.fillText(glyph.ch, 0, 0)
      ctx.shadowBlur = 0
    })
  }
  // 字的上面：鼠标指针、手绘下划线
  if (scene) paintSubtitleScene(scene, 'front')

  // 副行（双语 / 翻译）文字：字号字重颜色独立，可延后进场
  if (secondBlock.placed.length) {
    const staggerSecond =
      secondBlock.placed.length > 1 ? (inSec * 0.5) / (secondBlock.placed.length - 1) : 0
    const secondP = clamp01(applyEase(ease, (localSec - secondDelay) / inSec))
    ctx.font = `${secondItalic ? 'italic ' : ''}${secondWeight} ${Math.round(secondSize)}px ${subtitleFontFamily(fontKey)}`
    // 和主行一样分两遍：先所有字的描边，再所有字（带影子）—— 不然后一个字的描边会啃掉前一个字
    const secondGlyphs: Array<{ ch: string; x: number; y: number; s: number }> = []
    secondBlock.placed.forEach((item) => {
      const row = secondBlock.lines[item.line]
      const rowW = lineWidth(row)
      const startX = originX + alignOffset(rowW)
      const y = secondTopY + item.line * secondLineH
      const cx = startX + item.x + item.w / 2
      const cp = clamp01(applyEase(ease, (localSec - secondDelay - item.index * staggerSecond) / inSec))
      if (anim === 'type' && item.index >= Math.ceil(secondP * secondBlock.placed.length)) return
      if (anim === 'wipe' && item.x + item.w / 2 > secondP * rowW) return
      let s = 1
      let sdy = 0
      if (anim === 'up') sdy = (1 - secondP) * height * 0.06
      else if (anim === 'wave') sdy = Math.sin(localSec * 6 + item.index * 0.55) * secondSize * 0.14
      else if (anim !== 'none' && anim !== 'karaoke' && anim !== 'wordLight' && anim !== 'roll' && anim !== 'wipe' && anim !== 'marker') {
        s = 0.7 + 0.3 * cp
      }
      secondGlyphs.push({ ch: item.ch, x: cx, y: y + sdy, s })
    })
    const secondAlpha = alpha * (anim === 'none' ? 1 : clamp01(0.15 + 0.85 * secondP))
    const withSecond = (glyph: { x: number; y: number; s: number }, draw: () => void): void => {
      ctx.save()
      ctx.globalAlpha = secondAlpha
      ctx.translate(glyph.x, glyph.y)
      if (glyph.s !== 1) ctx.scale(glyph.s, glyph.s)
      draw()
      ctx.restore()
    }
    if (strokeWidth > 0.001) {
      for (const glyph of secondGlyphs) {
        withSecond(glyph, () => {
          ctx.lineWidth = Math.max(1, secondSize * strokeWidth)
          ctx.strokeStyle = strokeColor
          ctx.lineJoin = 'round'
          ctx.strokeText(glyph.ch, 0, 0)
        })
      }
    }
    for (const glyph of secondGlyphs) {
      withSecond(glyph, () => {
        if (shadowBlur > 0.001) {
          ctx.shadowColor = shadowColor
          ctx.shadowBlur = secondSize * shadowBlur
          ctx.shadowOffsetY = secondSize * shadowY
        }
        ctx.fillStyle = secondColor
        ctx.fillText(glyph.ch, 0, 0)
      })
    }
    ctx.font = fontString
  }

  if (showCursor) {
    const cursorVisible = Math.floor(localSec * 3) % 2 === 0 && inP < 1
    if (cursorVisible) {
      const last = placed[Math.max(0, Math.ceil(inP * total) - 1)]
      const row = lines[last.line]
      const rowW = lineWidth(row)
      const startX = originX + alignOffset(rowW)
      ctx.fillStyle = color
      ctx.fillRect(startX + last.x + last.w, topY + last.line * lineH - fontSize * 0.5, fontSize * 0.09, fontSize)
    }
  }
  ctx.restore()
}

/**
 * 字幕样式 / 动画预览缩略图（给字幕窗口的样式卡、动画卡用）。
 * progress 0→1 用来演示进场过程。
 */
export function paintSubtitleThumb(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  style: string,
  anim: string,
  progress = 0.6
): void {
  const p = Math.min(1, Math.max(0, progress))
  const inSec = 0.5
  /**
   * 入场动画把 0..1 映射到前 0.75 秒（进场 + 停一会儿）；
   * 循环动画（摇摆、呼吸、流光…）按真实时间播 2.4 秒 —— 字幕窗口的卡片 40 格 × 60ms 正好 2.4 秒一圈，
   * 新增循环动画的周期都取 1.2 / 2.4 秒，首尾接得上。
   */
  const loop = isLoopSubtitleAnim(anim)
  const localSec = loop ? p * 2.4 : p * (inSec + 0.25)
  const totalSec = loop ? 3 : inSec + 0.7
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = 'rgba(18,21,28,0.92)'
  ctx.fillRect(0, 0, width, height)
  // 假背景条，模拟画面
  ctx.fillStyle = 'rgba(120,140,170,0.25)'
  ctx.fillRect(0, 0, width, height * 0.55)
  try {
    paintSubtitleText(
      ctx,
      '字幕效果',
      width,
      height,
      1,
      // 接上一句、关键词类的动画带一份演示用的上一句 / 关键词，卡片上才看得出效果
      { style, anim, scale: 1.9, y: 0.76, animSec: inSec, outSec: 0, ...subtitleThumbExtras(anim) },
      localSec,
      totalSec
    )
  } catch (error) {
    previewLog.error('subtitle', '字幕缩略图绘制失败', error, { style, anim })
  }
}

function isEffectAsset(kind: string): boolean {
  return kind === 'effect'
}

function isTransitionAsset(kind: string): boolean {
  return kind === 'transition'
}

function isSplitContent(item: { asset: StackAsset; trackKind: string }): boolean {
  return (
    item.asset.kind !== 'effect' &&
    item.asset.kind !== 'sticker' &&
    item.asset.kind !== 'transition' &&
    // 效果链复合片段是效果，不是分屏格子里的画面
    !isEffectChainAsset(item.asset) &&
    item.trackKind !== 'audio' &&
    item.trackKind !== 'subtitle'
  )
}

function videoLaneOf(tracks: Track[], trackId: string): number {
  const named = tracks.find((track) => track.id === trackId)?.name.match(/^V(\d+)$/)
  if (named) return Math.max(1, Number(named[1]))
  const video = tracks.filter((track) => trackGroup(track.kind) === 'video')
  const index = video.findIndex((track) => track.id === trackId)
  if (index < 0) return 1
  return video.length - index
}

function isStickerAsset(kind: string): boolean {
  return kind === 'sticker'
}

/**
 * 在这一帧求出片段某一类参数的**生效值**：静态参数 + 关键帧覆盖。
 *
 * 抽成一个函数是因为原来只有效果（`layerEffect`）走了 `applyParamTracks`，
 * 动效 / 贴纸 / 字幕 / 转场四类全都直接透传静态 params ——
 * 于是这四类的关键帧在界面上能建、能拖曲线、能选插值，渲染时**一个都不生效**。
 * schema 里 `paramTracks` 的注释写的是「效果 / 动效 / 贴纸参数」，
 * 关键帧窗口也会去动效/贴纸/转场的 controls 里找参数标签，所以这是实现漏了，不是设计如此。
 *
 * `paramTracks` 的 frame 是**相对片段起点**的，所以这里传 local。
 */
function resolveClipParams(
  clip: Clip,
  params: Record<string, unknown> | undefined,
  localFrame: number
): MotionValues {
  return applyParamTracks(params ?? {}, clip.paramTracks, localFrame) as MotionValues
}

/** 这一帧生效的交接点转场（含两侧画面与窗口进度）。 */
type ActiveTransition = {
  controlTrackId?: string
  slot: TransitionSlot
  /** 转场预设 id */
  id: string
  /** 窗口内的过渡进度，0 = 完全是前一段，1 = 完全是后一段 */
  progress: number
  params: MotionValues
  plan: TransitionPlan
  pair: TransitionPair
}

function appliedTransition(
  hit: AttachedTransition & { plan: TransitionPlan; pair: TransitionPair },
  frame: number
): ActiveTransition {
  const def = transitionAssetById(hit.transition.id)
  const params=hit.strip ? resolveClipParams(hit.strip,hit.transition.params,frame-hit.strip.startFrame)
    : (hit.transition.params??{}) as MotionValues
  const t=transitionProgressAt(hit.plan.window,frame)
  const bias=hit.strip?Math.max(-1,Math.min(1,Number(params.blendBias)||0)):0
  return {
    slot: hit.slot,
    controlTrackId: hit.strip?.trackId,
    id: hit.transition.id,
    progress:t+bias*t*(1-t),
    params:def?mergeTransitionParams(def,params):params,
    plan: hit.plan,
    pair: hit.pair
  }
}

function layerEffect(
  item: { clip: Clip; asset: { path: string; width?: number; height?: number } },
  frame: number,
  fps: number
): AppliedEffect | null {
  const id = item.clip.effect?.id ?? effectIdFromPath(item.asset.path)
  if (!id) return null
  const duration = item.clip.element?.totalFrames ?? Math.max(1, clipDurationFrames(item.clip))
  const relative = frame - item.clip.startFrame
  const local = elementPlaybackFrame(item.clip, relative)
  // 关键帧参数在这一帧求值后覆盖静态值（local 是片段内相对帧）
  const stored = resolveClipParams(item.clip, item.clip.effect?.params, relative)
  /**
   * 在这里就把注册表里的默认值补齐（转场早就是这么做的，见上面的 `mergeTransitionParams`）。
   *
   * 工程里只存「用户改过的参数」，所以时间轴这条路径传下去的 params 往往是稀疏的。
   * 而 fxGlare / fxMore / fxViral / fxCinema 各自的 `valuesOf` 都是
   * `item.params ?? {}` —— 不合并默认值，缺的键靠每个函数里 `numParam(values, k, 兜底)`
   * 的硬编码兜底。于是同一个效果在三条路径上拿到的默认值可以不一样：
   *
   * - 面板缩略图（effectPreview）合并了默认值 → 看起来是一种样子
   * - GL 快路径（glItemsOf）合并了默认值 → 又一种
   * - 时间轴 / 导出的 Canvas2D 路径不合并 → 用的是各模块的硬编码兜底
   *
   * 真实后果是「拖进来很弱，碰一下滑块突然变强」：碰滑块会把那个键写进工程，
   * 从此走的才是面板上写的值。发光爱心最典型 —— 面板写 amount 0.85 / threshold 0.82 /
   * size 22，实际跑的是 0.55 / 0.86 / 16。
   *
   * 补在这一个点上，下游四个模块和 effects.ts 自己全部受益，而它们的 `numParam` 兜底
   * 仍然留着当安全网（注册表里没声明的键照旧走兜底）。
   */
  const def = effectAssetById(id)
  return {
    id,
    clipId: item.clip.id,
    srcW: item.asset.width,
    srcH: item.asset.height,
    params: def ? mergeEffectParams(def, stored) : stored,
    progress: Math.min(1, Math.max(0, local / duration)),
    time: local / Math.max(1, fps),
    duration: duration / Math.max(1, fps),
    frameSec: 1 / Math.max(1, fps)
  }
}

type StackAsset = { kind: string; path: string; compoundRole?: CompoundRole }

/**
 * 图层栈里的一层。`consumedBy`：这层画面被哪些包装片段收进了素材位（见 `fillMaterialSlots`），
 * 收进去的画面画在包装里，合成时不再单独铺满。
 */
type StackLike = { asset: StackAsset; clip: Clip; consumedBy?: readonly string[] }
type StackLayer = ResolvedLayer & { consumedBy?: readonly string[] }

/** 参数表里的 image 参数（按定义顺序）。按资产定义缓存：每帧每个包装片段都要查一次 */
const imageSpecCache = new WeakMap<object, MotionParamDef[]>()
function imageSpecsOf(def: object, params: () => readonly MotionParamDef[]): MotionParamDef[] {
  let hit = imageSpecCache.get(def)
  if (!hit) {
    hit = params().filter((spec) => spec.type === 'image')
    imageSpecCache.set(def, hit)
  }
  return hit
}

function stillPicture(image: HTMLImageElement | undefined): MotionPicture | null {
  return image && image.naturalWidth > 0 ? { image, width: image.naturalWidth, height: image.naturalHeight } : null
}

/**
 * 动效这一帧要引擎替它解的一块素材画面（MotionAssetDef.media）。
 * id = 取帧用的「路」（动效片段 id + 动效给的 key，同一条消息一直是同一路，解码器能顺着往前读）；
 * key = 合成前挂进 livePictures 的键（动效画的时候按它取）。
 */
type MotionMediaPull = { id: string; key: string; asset: Project['assets'][number]; sec: number; hold: boolean }

/** 一个动效一帧最多要几块素材画面（聊天里同屏能看见的视频 / 图片消息就那么几条） */
const MOTION_MEDIA_MAX = 16

/**
 * 口播主画面在栈里的位置：有声音的最低一层画面素材（都没声音就取最低一层）；
 * 同一个素材叠在更上面的（抠像那份）优先 —— 并列句的「卡片藏在人后 / 人物白描边」要作用在抠像那层。
 */
function personLayerIndex(stack: StackLike[]): number {
  const media = (i: number): boolean => isMaterialAsset(stack[i].asset) && !stack[i].consumedBy?.length
  let base = -1
  for (let i = 0; i < stack.length && base < 0; i += 1) if (media(i) && stack[i].clip.hasAudio) base = i
  for (let i = 0; i < stack.length && base < 0; i += 1) if (media(i)) base = i
  if (base < 0) return -1
  for (let i = stack.length - 1; i > base; i -= 1) {
    if (media(i) && stack[i].clip.assetId === stack[base].clip.assetId) return i
  }
  return base
}

/** 这些层不是「画面」，而是挂在下面那层画面上的：找效果作用目标时要跳过它们。 */
function isFxPassthrough(asset: StackAsset): boolean {
  if (asset.kind === 'sticker' || asset.kind === 'effect' || asset.kind === 'transition') return true
  return isEffectChainAsset(asset)
}

/**
 * 效果作用的目标层：只在图层栈里**往下**找最近的那层画面。
 * 下面没有画面就返回 -1，这个效果不生效 —— 绝不向上层找，
 * 否则把素材挪走之后，孤立的效果条会莫名其妙地跑去作用在上层画面上。
 *
 * ## 动效 / 字幕层默认不是目标
 *
 * 调色、变换（等比缩放填满）这类效果是冲着**视频**去的。旧规则把动效标题也当成
 * 「最近的画面」，于是只要效果条落在标题那条轨的上方，调色就调到了字上、
 * 「变换」把标题放大挪出画面，而视频本身一帧没动 —— 用户看到的就是
 * 「时间线上有包装片段，画面里却没有」。
 *
 * 现在：动效 / 字幕层只有和效果**同轨**时才是目标（同轨 = 用户明确把效果贴在这条字上）；
 * 不同轨时跳过它们继续往下找视频。下面除了动效再没有别的画面时，退回最近的那层动效，
 * 保证「效果单独贴在一条标题上方」的旧用法仍然生效。
 */
function effectTargetIndex(stack: StackLike[], effectIndex: number): number {
  const self = stack[effectIndex]
  if (!self) return -1
  if (EB8_MV_IDS.has(self.clip.effect?.id ?? effectIdFromPath(self.asset.path) ?? '')) return -1
  // 并列句排版作用在口播主画面上：它的素材都叠在口播上方，效果条落在哪条轨都一样
  if (LIST_IDS.has(self.clip.effect?.id ?? effectIdFromPath(self.asset.path) ?? '')) return personLayerIndex(stack)
  const effectTrack = self.clip.trackId
  let graphicFallback = -1
  for (let prev = effectIndex - 1; prev >= 0; prev -= 1) {
    const item = stack[prev]
    if (isFxPassthrough(item.asset)) continue
    // 收进这个效果素材位的画面（比如叠在要遮的画面上方的遮罩图）不是它的作用目标
    if (item.consumedBy?.includes(self.clip.id)) continue
    if ((item.asset.kind === 'motion' || item.asset.kind === 'subtitle') && item.clip.trackId !== effectTrack) {
      if (graphicFallback < 0) graphicFallback = prev
      continue
    }
    return prev
  }
  return graphicFallback
}

/**
 * 片段两端的交接情况（见 engine 的 edgeTransitions）：
 * - headTransition / tailTransition：入点 / 出点上挂着交接点转场
 * - prevAdjacent / nextAdjacent：同轨紧挨着前一段 / 后一段画面（硬切或转场）
 */
type EdgeInfo = { headTransition: boolean; tailTransition: boolean; prevAdjacent: boolean; nextAdjacent: boolean }
type EdgeTransitions = (clip: Clip) => EdgeInfo

/**
 * 动态类效果对它作用的那段画面的计时（见 AppliedEffect.winStart / enterAligned / exitAligned）。
 *
 * 时间窗 = 效果条 ∩ 目标片段：入场从窗口开头起、出场在窗口末尾走完（效果条比画面早开始时，入场从画面出现那一刻起）。
 *
 * 入场 / 出场**跟着效果条走**：
 * - 效果条从画面中间开始 → 在效果条起点入场；效果条在画面中间结束 → 在效果条终点出场。
 *   v2.6 起这两种情况一律不做（「不对齐就不做」），而双击 / 拖放效果的落点就是播放头 / 鼠标处、默认 5 秒，
 *   几乎不会正好对齐画面首尾 —— 弹出、滑入、淡入淡出这一类 30 个效果放上去整段一帧动画都没有，
 *   入场 / 出场时长怎么拖也没反应。用户把一个入场效果放在这里，要的就是从这里开始入场。
 * - 效果条跨过剪切点：只在效果条开头那一段入场、结尾那一段出场；中间每个剪切点不重播入场，也不在剪切点出场。
 *   （原来每段各算一次对齐，入场在每个剪切点重播一遍、出场一次都不做。）
 * - 画面开头 / 结尾挂着交接点转场、效果条又正好盖到那里时，转场就是它的入场 / 出场，动画不再叠一遍：
 *   转场窗口里不在场的那一侧是按边界帧定格画的，入场起点（画外 / 全透明）一定格，过渡的半程就对着一块空画面。
 */
function timedToTarget(
  effect: AppliedEffect,
  own: Clip,
  target: Clip | undefined,
  fps: number,
  edges?: EdgeTransitions
): AppliedEffect {
  if (!target) return effect
  const ownStart = own.startFrame
  const ownEnd = clipEndFrame(own)
  const targetStart = target.startFrame
  const targetEnd = clipEndFrame(target)
  const from = Math.max(ownStart, targetStart)
  const to = Math.min(ownEnd, targetEnd)
  if (to <= from) return effect
  const f = Math.max(1, fps)
  const edge = edges?.(target)
  // 效果条从这段画面里面开始 → 入场；正好从画面开头开始 → 除非那里挂着转场；
  // 更早就开始了 → 前面紧挨着别的画面（效果条从那段延续过来）就不再重播，前面是空的（画面这时才出现）照常入场
  const enterAligned =
    ownStart > targetStart ||
    (ownStart === targetStart ? !edge?.headTransition : !edge?.prevAdjacent && !edge?.headTransition)
  // 效果条在这段画面里面结束 → 出场；正好在画面结尾结束 → 除非那里挂着转场；
  // 更晚才结束 → 后面紧接着别的画面（效果条延续到下一段）就不在这里出场，后面是空的（画面在这里消失）照常出场
  const exitAligned =
    ownEnd < targetEnd ||
    (ownEnd === targetEnd ? !edge?.tailTransition : !edge?.nextAdjacent && !edge?.tailTransition)
  return {
    ...effect,
    winStart: (from - ownStart) / f,
    winEnd: (to - ownStart) / f,
    enterAligned,
    exitAligned,
    ...(target.face ? { face: target.face } : {})
  }
}

/**
 * 作用目标这一帧取的是哪条素材的第几秒（见 AppliedEffect.srcTime）。
 * 跟踪类效果的数据按素材帧号存，靠它对上「画面上正显示的那一帧」；
 * 图层栈里的条目是 ResolvedLayer（带 sourceTimeSec），类型上只声明了 clip / asset，所以这里宽松地取。
 */
function targetSourceOf(item: { clip: Clip } | undefined, effect: AppliedEffect): Pick<AppliedEffect, 'srcTime' | 'targetClipId' | 'targetAssetId' | 'face'> {
  if (!item) return {}
  const sec = (item as { sourceTimeSec?: unknown }).sourceTimeSec
  const srcTime = typeof sec === 'number' && Number.isFinite(sec) ? sec : undefined
  // 分段人脸框（Clip.faceSpans）：小窗 / 主画面框按这一刻所在那一段的人脸取景，所有效果共用（没有分段就是 timedToTarget 给的 Clip.face）
  const spans = item.clip.faceSpans
  let face = spans?.length ? clipFaceAt(item.clip, srcTime) : undefined
  // Only blend the two measured still framings during the hand-off. Never follow per-frame face motion.
  const fixedGlide = (effect.id === 'fx-eb1-s3' && effect.params?.ease === 'glide') ||
    (effect.params?.softFraming === true && ((effect.id === 'fx-eb1-s1' && effect.params.splitReading === true) || (effect.id === 'fx-eb1-s2' && effect.params.sceneDepth === true)))
  if (face && spans && srcTime !== undefined && fixedGlide) {
    const i = spans.findIndex(s => s.from <= srcTime && srcTime < s.to)
    const prev = spans[i - 1], cur = spans[i]
    if (prev?.sampleMode === 'mean3' && cur?.sampleMode === 'mean3' && Math.abs(prev.to - cur.from) < .05) {
      const u = Math.min(1, (srcTime - cur.from) / Math.min(cur.to - cur.from, Math.max(.05, Number(effect.params?.morphSec) || 1.22)))
      if (u < 1) {
        const k = u * u * (3 - 2 * u)
        face = { x: prev.x + (cur.x - prev.x) * k, y: prev.y + (cur.y - prev.y) * k, w: prev.w + (cur.w - prev.w) * k, h: prev.h + (cur.h - prev.h) * k }
      }
    }
  }
  return {
    targetClipId: item.clip.id,
    targetAssetId: item.clip.assetId,
    ...(srcTime !== undefined ? { srcTime } : {}),
    ...(face ? { face } : {})
  }
}

// A media clip owns its placement even without an effect strip. Use the same drawing
// path for normal layers, split layout cells, transition handles and material slots.
function pictureEffects(clip: Clip | undefined, frame: number): AppliedEffect[] {
  if (!clip || !clip.hasVideo || clip.element?.node || clip.effect || clip.motion || clip.sticker) return []
  const params = pictureAt(clip, frame)
  return params ? [{ id: 'fx-transform', params }] : []
}

function localEffectsAt(
  stack: Array<{ asset: StackAsset; clip: Clip }>,
  index: number,
  frame: number,
  fps: number,
  layerIndex = index,
  edges?: EdgeTransitions
): AppliedEffect[] {
  const target = stack[index]?.clip
  const fx = pictureEffects(target, frame)
  for (let i = 0; i < stack.length; i += 1) {
    if (!isEffectAsset(stack[i].asset.kind)) continue
    if (effectTargetIndex(stack, i) !== index) continue
    const effect = layerEffect(stack[i], frame, fps)
    if (!effect || isSplitEffect(effect.id)) continue
    fx.push({ ...timedToTarget(effect, stack[i].clip, target, fps, edges), ...targetSourceOf(stack[index], effect), layerIndex })
  }
  return fx
}

// 轨道发不发声（audioSoloActive / trackPlaysAudio）在 project-schema 里，和导出混音共用一个口径

function createPreviewVideo(): HTMLVideoElement {
  const video = document.createElement('video')
  video.playsInline = true
  video.preload = 'auto'
  video.muted = true
  video.crossOrigin = 'anonymous'
  return video
}

function frameEpsilon(fps: number): number {
  return Math.max(0.001, 0.35 / Math.max(1, fps))
}

function seekVideo(video: HTMLVideoElement, timeSec: number, fps = 30): Promise<void> {
  return new Promise((resolve) => {
    if (!Number.isFinite(timeSec)) {
      resolve()
      return
    }
    const target = Math.max(0, timeSec)
    if (Math.abs(video.currentTime - target) < frameEpsilon(fps) && !video.seeking && video.readyState >= 2) {
      resolve()
      return
    }
    let settled = false
    const finish = (): void => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      video.removeEventListener('seeked', finish)
      video.removeEventListener('error', finish)
      resolve()
    }
    const timer = window.setTimeout(finish, 600)
    video.addEventListener('seeked', finish)
    video.addEventListener('error', finish)
    try {
      video.currentTime = target
    } catch (error) {
      // 赋值 currentTime 在 readyState=0 或源已失效时会抛，静默吞掉会表现成「seek 没反应」
      previewLog.error('seek', 'seekVideo 赋值 currentTime 失败', error, {
        target: Number(target.toFixed(3)),
        readyState: video.readyState,
        networkState: video.networkState
      })
      finish()
    }
  })
}

function waitForMedia(el: HTMLMediaElement, timeoutMs = 10000): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanup = (): void => {
      window.clearTimeout(timer)
      el.removeEventListener('loadeddata', ok)
      el.removeEventListener('canplay', ok)
      el.removeEventListener('error', fail)
    }
    const ok = (): void => {
      cleanup()
      resolve()
    }
    const fail = (): void => {
      cleanup()
      reject(new Error('media error'))
    }
    const timer = window.setTimeout(() => {
      cleanup()
      reject(new Error('media timeout'))
    }, timeoutMs)
    el.addEventListener('loadeddata', ok)
    el.addEventListener('canplay', ok)
    el.addEventListener('error', fail)
    if (el.readyState >= 2) ok()
  })
}

function needsReadback(project: Project): boolean {
  return project.timelines.some(t=>t.clips.some(c=>/^fx-eb3-(?:duotone|caution|snackbox)$/.test(c.effect?.id??'')))
}

export class PreviewEngine {
  // A preview canvas may be reused for a different timeline while a
  // background capture waits. Only accept complete frames of the same snapshot.
  private static readonly displayed = new WeakMap<HTMLCanvasElement, { project: Project; timelineId: string; frame: number }>()
  static isCanvasFrame(canvas: HTMLCanvasElement, project: Project, timelineId: string, frame: number): boolean {
    const shown = PreviewEngine.displayed.get(canvas)
    return !!shown && shown.project === project && shown.timelineId === timelineId && shown.frame === frame
  }

  readonly canvas: HTMLCanvasElement
  private front: HTMLVideoElement
  private back: HTMLVideoElement
  private readonly mixer = new PreviewMixer()
  private project: Project
  private timelineId?: string
  private readonly toMediaUrl: MediaUrlFactory
  private currentAssetId: string | null = null
  private currentMediaUrl = ''
  /**
   * 「front/back 正在加载哪个源」以及这次加载的等待句柄。
   *
   * 必须和 `currentMediaUrl` 分开 —— 这是「刚打开工程时拖播放头全黑、一按播放就正常」
   * 的根因所在。
   *
   * `currentMediaUrl` 是在 `await waitForMedia` **之前**就写好的，所以它只回答
   * 「打算放哪个源」，回答不了「这个源现在能画了吗」。于是在那次加载还没回来的时候，
   * 并发或后续的 draw 会把 `mediaChanged` 判成 false（源没变）——**既不 load 也不等** ——
   * 直奔合成的第一道闸门 `canDrawAny`（要求 `readyState >= 2`）。那道闸门此刻必然不满足，
   * 于是走 `markSkipBlack` 一个像素都不画就 return。
   *
   * 画布上有上一帧时这个早退是对的（保留上一帧远好于闪黑），但**刚打开工程时画布是空的**，
   * 于是就是全黑。而按播放能出画，是因为时钟每帧都重画一次，等源就绪后自然接上；
   * 拖动不会重试（泵在 `pendingFrame` 不变时就停下），手一停就停在黑屏上。
   *
   * 有了这两个字段，后来的 draw 能认出「源已经在建了，只是还没就绪」，跟着同一次加载
   * 一起等即可 —— 谁先发起的不重要，等到就能画。
   */
  private loadingSrc = ''
  private loadingWait: Promise<void> | null = null
  private readonly stills = new Map<string, HTMLImageElement>()
  private readonly effectStills = new EffectStills()
  private stillGeneration = 0

  private releaseStills(): void {
    this.stillGeneration++
    this.stills.clear()
    this.stillPending.clear()
    this.stillFailed.clear()
    this.effectStills.clear()
    for (const plate of this.materialPlates.values()) plate.width = plate.height = 0
    this.materialPlates.clear()
  }
  /** 动图（GIF）按片段时间取帧（见 pullAnimatedImages）；静帧版本照旧在 stills 里，单帧 / 打不开时用它 */
  private readonly animated = new AnimatedImageStore()
  private readonly extraVideos = new Map<string, HTMLVideoElement>()
  private readonly extraWanted = new Map<string, number>()
  /**
   * 超高倍速逐帧 seek（seekDrive）里「seek 已经发出、解好的那一帧还没被画过」的元素。
   * 用 WeakSet 挂在元素上：front/back 会互换、叠加层会被回收，元素没了记录自然跟着没。
   */
  private readonly seekDrivePending = new WeakSet<HTMLVideoElement>()
  /**
   * 素材板（素材片段 id → 画布）：带效果的素材先在这上面过一遍自己的效果；视频素材每帧都拷一份，
   * 片段播完后素材位就用它停在最后一帧。
   */
  private readonly materialPlates = new Map<string, HTMLCanvasElement>()
  private readonly plainStillSlots = new Set<string>()
  private materialPlateFrames = new WeakMap<HTMLCanvasElement, { at: number; w: number; h: number }>()
  /**
   * 效果参数里的图片：素材位收来的轨道素材（这一帧的画面）优先，其次是参数里直接写的路径（引擎解好的静帧）。
   * 每帧合成前重新挂一次：导出引擎和预览引擎在同一个页面里，挂的是谁的就取谁的图。
   */
  private readonly effectImages = (path: string): CanvasImageSource | null => {
    if (!path) return null
    const image = livePicture(path)?.image ?? this.stills.get(this.toMediaUrl(path)) ?? this.stills.get(path)
    return image ? this.effectStills.get(image) : null
  }
  /**
   * 万物生长的深度图（splitGrow.ts）：解好了给图；还在解码给 'pending'（那一帧先不画那张，解好会补画）；
   * 读不到（文件被删 / 坏了）给 null，那张按示意的远近长，不会一直不出来。
   */
  private readonly growImages = (path: string): CanvasImageSource | 'pending' | null => {
    if (!path) return null
    const src = this.toMediaUrl(path)
    const hit = this.stills.get(src)
    if (hit && hit.naturalWidth > 0) return hit
    if (this.stillFailed.has(src)) return null
    this.warmStill(src)
    return this.stillPending.has(src) ? 'pending' : null
  }
  /**
   * 播放中「这一侧已经在本次转场窗口里对齐好了」：clipId → 该窗口的起始帧。
   *
   * 为什么只对齐一次：转场两侧的源时间差
   * `(inA - startA) - (inB - startB)` 是**与当前帧无关的常数**。所以只要两侧都以
   * 原速播放、且在进入窗口时各自落在正确位置上，它们就会一直保持互锁 ——
   * 而「互锁」正是合成需要的东西。逐帧纠偏反而有害：纠偏就是 seek，seek 会把
   * readyState 掉到 1，那几帧这一侧压根画不出来。
   *
   * 至于两侧相对**时间线时钟**的绝对偏差：转场进度是条 0.6 秒的缓慢斜坡，
   * 差一两帧看不出来；而某一侧消失是肉眼可见的。取舍很清楚。
   *
   * 暂停 / 逐帧 / 拖动时这张表不参与判断（只在 `clock.playing` 下生效），
   * 所以静止态仍然是逐帧精确定位。
   */
  private readonly transitionLocked = new Map<string, number>()
  /** 本实例的编号，用于标记转场 plate 的归属（见 engineSeq）。 */
  private readonly engineId = `eng${++engineSeq}`
  /**
   * 真正的解码器：按**帧号**取帧（WebCodecs / mediabunny）。
   *
   * 这是取代 `HTMLVideoElement` 的那一层。差别不在有没有硬件解码（`<video>` 内部也有），
   * 而在 API 语义：`<video>` 只能被告知一个秒数、然后由它自己决定落在哪一帧、什么时候落到，
   * 于是引擎只能事后比对 `currentTime` 再 seek 纠偏 —— 而 seek 会让 readyState 掉级，
   * 那几帧压根画不出来。`FrameSourcePool` 是 pull 的：要第 N 帧就给第 N 帧，
   * 命中缓存是哈希查表，未命中约 1.5ms。
   *
   * 迁移策略是**逐素材**的，不是一刀切：只有 `knownFacts(url)?.decodable === true`
   * 的素材才走这条路（见 `pullable`），其余仍走 `<video>`。这样编解码不支持
   * （HEVC、某些 ProRes、坏容器）时行为不变。
   */
  private readonly frames: FrameSourcePool
  /**
   * 取帧池是不是自己建的。
   *
   * 复合片段的子引擎借用最外层引擎的池子：原来每个子引擎各建一个 1GB 预算的池子、
   * 各开一套解码器，工程里放几个复合片段，显存和硬件解码会话就翻几倍，而且同一个素材文件
   * 在主时间线和子时间线里要各解一遍。借用的池子不能替主人关（dispose / 换取源口径）。
   */
  private readonly ownsFrames: boolean
  /**
   * 预读计划的增量缓存：时间线帧 → 这一帧要用到的 (文件, 源时间)。
   *
   * 播放中每推进几帧刷新一次预读计划。整窗重算要对窗口里每一帧都解析一遍图层栈，
   * 增量之后每次只算新进窗口的那几帧。工程一变（编辑、换时间线）就整体作废。
   */
  private readAheadFrames: Array<{ at: number; items: ReadAheadItem[] }> = []
  private readAheadFrom = -1
  private readAheadProject: Project | null = null
  /** 动效 / 贴纸按屏幕尺寸绘制用的离屏画布，以及预览画布在屏幕上的设备像素尺寸（见 overlayScale） */
  private overlayCanvas: HTMLCanvasElement | null = null
  private overlayCtx: CanvasRenderingContext2D | null = null
  private displayObserver: ResizeObserver | null = null
  private displayPx: { width: number; height: number } | null = null
  /** 动效 / 贴纸首帧预热（见 scheduleOverlayWarm） */
  private readonly warmedOverlays = new Set<string>()
  private overlayWarmPending = false
  /** GL 着色器预编译（见 scheduleGlWarm） */
  private glWarmPending = false
  private released = false
  /**
   * 正在读的逐帧遮罩 / 五官点文件：每个文件只挂一次「读完补画一帧」。
   * 原来每画一帧都给每个还在读的文件挂一次 —— 读完一个文件就补画 N 帧、每帧又给剩下的文件各挂一次，
   * 一个文件时看不出来，多人打码二十几个文件就是指数级的补画（实测重画请求一路翻倍到上百万，渲染进程崩掉）。
   */
  private readonly warmRedrawPaths = new Set<string>()
  private readonly lipWaits = new Set<Promise<boolean>>()
  private warmRedrawQueued = false
  private warmCanvas: HTMLCanvasElement | null = null
  private warmCtx: CanvasRenderingContext2D | null = null
  private assetIndex = new Map<string, Project['assets'][number]>()
  private assetIndexProject: Project | null = null
  /** 字幕跨句上下文（片段 id → 注入参数），见 captionContextOf */
  private captionIndex = new Map<string, Record<string, unknown>>()
  private readonly inlayIndexes = new WeakMap<Project, {
    timeline: string
    tracks: ReadonlySet<string> | null
    at: ReturnType<typeof inlayCaptions>
  }>()
  private captionIndexProject: Project | null = null
  private captionIndexTimeline: string | undefined = undefined
  /** layerOfClipAt 的小缓存（帧 → 图层），工程一换就清 */
  private readonly layerMemo = new Map<string, ReturnType<typeof getLayersAtFrame>>()
  private layerMemoProject: Project | null = null
  /** 播放中「同时只有一次合成在飞」的闸门（见 onClockFrame）。 */
  private playDrawBusy = false
  private playDrawSince = 0
  private playDrawSeq = 0
  private playWanted = -1
  /** 最近一次真正画出来的帧。暂停时拿它判断画面是不是停在了播放头上。 */
  private lastPaintedFrame = -1
  /** A fast lip preview at the correct frame still needs a full-quality redraw on pause. */
  private refineLipsOnPause = false
  /** 最近一轮合成里每个片段要的源时间（判断在飞的取帧还有没有人要，见 pullFrames 的 staleFor）。 */
  private latestWant = new Map<string, number>()
  /** 这一轮合成里顶替帧最多比目标早几个时间线帧（0 = 每一层都是精确帧）。随出图事件报出去。 */
  private standInLag = 0
  /**
   * 预览要不要用代理（设置 → 代理素材 → 启用代理）。
   *
   * 关掉代理以后，界面上写的是「已生成的也不会被使用」，但取源一直是
   * `asset.proxyPath ?? asset.path` —— 只要素材上记着代理路径，预览就还在解代理。
   */
  private preferProxies = true
  /**
   * 每个文件上一次请求的源时间。拖动时用来推断方向与速度，好朝着手的方向预热。
   *
   * 播放方向是已知的（总是 +1 帧），拖动不是：可能往回、可能一秒扫过十秒。
   * 不看上一次的位置就没法预热，而不预热的拖动等于每一帧都现场 seek。
   */
  private readonly lastPullSec = new Map<string, number>()
  /**
   * 这一帧已经解好的画面：clipId → 帧。
   *
   * 在 `drawFrame` 的准备段一次性批量 await 填满，之后所有取源点**同步**读它。
   * 必须同步，因为 `paintTransitionSide` 和分屏格子的 paint 回调都是同步签名的。
   */
  private readonly pulled = new Map<string, CachedFrame>()
  /** 上一次输出取帧统计的时刻，用于按秒节流（逐帧打会把日志冲掉）。 */
  private framesLoggedAt = 0
  private extraSeekTimer = 0
  private backSeekGen = 0
  /** back 这一路当前要去的时间点，用来判断它到底有没有到位（而不是只看「能不能画」）。 */
  private backWantSec = 0
  /** 这一轮等待 back 就绪的起点，用于总预算判断。 */
  private backWaitStartedAt = 0
  /** 最近一次发起 seek 的时刻，只用于日志里算实耗。 */
  private seekStartedAt = 0
  /**
   * 顶层画面「取不到源」这段空档是从什么时候开始的（0 = 当前没有空档）。
   * 用空档起点而不是「最后一次成功时刻」，是为了让刚打开工程的首帧也能正常等待 ——
   * 那时候还没有任何一帧成功过，用「最后成功时刻」会算出无穷大直接放弃。
   */
  private topGapSince = 0
  private userVolume = 1
  private doodleAuthoringClipId: string | null = null
  private readonly scenes=new NativeFrames()
  private readonly graphics = new GraphicFrames()
  private drawToken = 0
  private drawRaf = 0
  /**
   * 拖动路径上是否已经有一次 draw 在飞。见 `pumpScrubDraw` ——
   * 少了这个闸门，拖动期间每一次 draw 都会在 `await pullFrames` 之后被下一次顶掉，
   * 一帧都画不出来。
   */
  private scrubDrawInFlight = false
  private drawExactTimer = 0
  private pendingFrame = 0
  private seekQueuedSec: number | null = null
  private backVfc = 0
  private backReady = true
  private backPromoteTimer = 0
  private forceAudioSync = true
  private readonly liveReview: boolean
  private wasPlaying = false
  private scrubbing = false
  private ctx: CanvasRenderingContext2D | null = null
  /**
   * WebGL 效果台（可选加速器）。
   *
   * 逐像素效果（调色/滤镜/变形，共 104 个）在 Canvas2D 路径上是
   * getImageData → JS 循环 → putImageData，1080p 每帧要搬两趟 800 万字节像素。
   * 已迁移到着色器的那些走这里，全程留在 GPU。没迁的、拿不到 WebGL2 的、
   * 上下文丢失的，一律自动回退 Canvas2D，所以最坏情况只是不提速。
   */
  private readonly glStage = new GlStage()
  private fxCanvas: HTMLCanvasElement | null = null
  private fxCtx: CanvasRenderingContext2D | null = null
  /**
   * 复合片段子引擎缓存：`宿主片段id@子时间线id` -> 离屏画布 + 引擎。
   * 用宿主片段做 key，同一条子时间线被多个复合片段引用（各自裁剪不同段）时互不干扰。
   */
  private compounds = new Map<
    string,
    {
      engine: PreviewEngine
      canvas: HTMLCanvasElement
      frame: number
      /** 正在画的那一次（见 renderCompoundLayer 里「同一帧正在画」那段）；画完 resolve，失败也 resolve */
      busy?: Promise<void>
    }
  >()
  /** 效果链的链式渲染中间画布（两块来回倒）。 */
  private chains: Array<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null> = [null, null]
  /** 子引擎标记：只出画面，音频统一由最外层引擎混（否则会重复播放）。 */
  private silent = false
  /**
   * 只画这几条轨（null = 全画）。3D合成要把子时间线一层一层分开出图：
   * 每个「素材输入」一个子引擎，只画它那条画面轨和压在上面的效果轨（见 scene3d/inputs.ts）。
   */
  private onlyTracks: ReadonlySet<string> | null = null
  /** 底保持透明、不铺 #0b0b0d（3D合成的一层用，见构造参数 transparent） */
  private transparentBg = false
  /**
   * 3D合成片段（子时间线带 scene3d 的复合片段）：
   * - scene3dInputs：`宿主片段id@子时间线id#输入节点id` → 只画那一层的子引擎
   * - scene3dOut：`宿主片段id@子时间线id` → 这个片段合成好的画面，和这一帧各图像节点画好的图（视口当贴图用）
   */
  private scene3dInputs = new Map<
    string,
    { engine: PreviewEngine; canvas: HTMLCanvasElement; frame: number; tracks: string; busy?: Promise<void> }
  >()
  private scene3dOut = new Map<
    string,
    {
      canvas: HTMLCanvasElement
      ctx: CanvasRenderingContext2D
      frame: number
      playing: boolean
      /** 画这一帧时内置字体注册完没有（文字节点注册完要重画） */
      fonts: boolean
      /** 画这一帧时模型 / 贴图读到哪一版了（读完一个要重画，见 scene3d/models.ts） */
      assets: number
      /** 画这一帧时逐帧遮罩（AI 抠像 / 自定义抠像）读到哪一版了 */
      roto: number
      images: Map<string, HTMLCanvasElement>
      /** 抠像 / 平面跟踪节点这一帧的摆放（视口编辑层用） */
      footage: Map<string, FootageInfo>
    }
  >()
  /**
   * 导出取帧模式。
   *
   * 预览的取帧是**实时语义**：容差内就算对齐、来不及就拿旧帧顶住、乐观地把后台解码器
   * 推上台。这些取舍对手感是对的，对导出是错的 —— 导出要的是确定性：
   * 每一帧都必须精确落在目标时间上，等多久都得等。
   * 置位后 issueSeek 不走后台解码器那条乐观路径，settleSources 会逐个源等到位。
   */
  private exporting = false
  /** 顶层画面这一帧的目标源时间。导出时 settleSources 拿它等 front 到位。 */
  private frontWantSec = 0
  /**
   * 正在加载的静帧（src -> promise）。
   *
   * 预览里静帧是「谁先加载好谁先显示」，加载完再补画一帧就行；导出不能这样 ——
   * 图片还没解码完就把这一帧写出去，成品里那一段图片是空的。
   */
  private readonly stillPending = new Map<string, Promise<HTMLImageElement | null>>()
  /** 解码失败过的静帧地址（再解成功就去掉）：万物生长据此分清深度图是「还在解」还是「读不到」 */
  private readonly stillFailed = new Set<string>()
  /**
   * 导出时已经判定「加载不出来」的源 url。
   *
   * 素材坏了/文件没了是一次性事实，但 settleSources 是逐帧跑的 —— 不记下来的话
   * 每一帧都要重新等满一次加载超时，一段坏素材能把导出拖到几小时。
   */
  private readonly badSources = new Set<string>()
  /** 上一帧的层构成签名与记录时刻，给合成自检做节流。 */
  private lastAuditSignature = ''
  private lastAuditAt = 0
  /**
   * 取源时忽略代理素材、一律用原始文件。
   *
   * 代理是为了**预览流畅**转出来的低分辨率产物（设置里 540p/720p 那几档）。
   * 拿它导出等于把成品画质锁死在预览档位上 —— 用户在导出弹窗里选了 4K，
   * 实际得到的是 540p 放大回去的糊图，而且这件事在界面上完全看不出来。
   *
   * 由导出侧在建引擎之后立刻置位；`exporting` 也参与判断做双保险。
   */
  private useOriginalSources = false
  /**
   * front 已经连续多少帧对准了当前顶层画面（见 SPARE_RELEASE_STREAK）。
   *
   * 和 `frontStreakClipId` 配对：顶层画面换到另一个片段时计数要归零，
   * 否则上一段攒的连击会让新片段刚交接就把备用解码器放手。
   */
  private frontOnTimeStreak = 0
  private frontStreakClipId: string | null = null
  /** 递归深度，防止工程数据异常时无限下钻。 */
  private depth = 0
  readonly clock: PreviewClock

  get video(): HTMLVideoElement {
    return this.front
  }

  /**
   * 3D合成片段：节点图求值成一棵图像树（scene3d/evaluate.ts）；用到的每个「素材输入」用一个只画那一层的子引擎出图，
   * 文字、纯色、2D 合并 / 模糊 / 调色在 2D 画布上做，渲染3D 交给 three.js（scene3d/compose.ts、render.ts），
   * 结果拷进这个片段自己的画布。片段自己的不透明度、效果、转场照常由上层套在这张画布上；
   * 导出也走这里（子引擎走严格取帧），所以预览和导出是同一张图。
   */
  private async renderScene3dLayer(
    hostClipId: string,
    child: Timeline,
    localFrame: number,
    W: number,
    H: number
  ): Promise<HTMLCanvasElement | null> {
    const graph = child.scene3d
    if (!graph) return null
    const key = `${hostClipId}@${child.id}`
    let out = this.scene3dOut.get(key)
    if (!out || out.canvas.width !== W || out.canvas.height !== H) {
      const canvas = out?.canvas ?? document.createElement('canvas')
      canvas.width = W
      canvas.height = H
      const ctx = canvas.getContext('2d')
      if (!ctx) return null
      out = { canvas, ctx, frame: -1, playing: this.clock.playing, fonts: effectFontsSettled(), assets: -1, roto: -1, images: new Map(), footage: new Map() }
      this.scene3dOut.set(key, out)
    }
    // 内置字体注册完之前画的文字是回退字体：注册完要重画一次（按帧缓存认不出这件事）
    const fonts = effectFontsSettled()
    const assets = scene3dAssetsVersion()
    const roto = rotoMasksVersion()
    if (!this.exporting && out.frame === localFrame && out.playing === this.clock.playing && out.fonts === fonts && out.assets === assets && out.roto === roto) {
      return out.canvas
    }
    const desc = evaluateScene3d(graph, localFrame, { width: W, height: H, fps: this.project.fps })
    for (const warning of desc.warnings) previewLog.warnOnce(`scene3d:${key}:${warning}`, 'scene3d', warning, { clipId: hostClipId })
    // 模型、纹理图片：还没读进来的先读。导出等读完再画（不能少画一块）；预览先画着，读完补画
    if (desc.main) {
      const pending = pendingScene3dFiles(sceneFilesOf(desc.main.scene))
      if (pending) {
        if (this.exporting) await pending
        else this.redrawWhenLoaded(`scene3d-files:${key}`, pending.then(() => true))
      }
    }
    // AI 抠像 / 自定义抠像的逐帧遮罩：一样，导出等读完，预览读完补画
    for (const path of rotoFilesOf(desc.root)) {
      const job = warmRoto(path, this.toMediaUrl)
      if (!job) continue
      if (this.exporting) await job
      else this.redrawWhenLoaded(`roto:${path}`, job)
    }
    const layers = new Map<string, Scene3dLayerImage>()
    // 每层这一帧的素材时间、资产（逐帧遮罩、跟踪数据按它取；变速 / 倒放都算进去了）
    const atFrame = desc.inputs.length ? getLayersAtFrame(this.project, localFrame, child.id) : []
    for (const input of desc.inputs) {
      const trackId = inputTrackOf(graph.nodes.find((node) => node.id === input.nodeId))
      const tracks = trackId ? inputTracks(child, this.project.assets, trackId) : null
      if (!trackId || !tracks) continue
      const canvas = await this.renderScene3dInput(`${key}#${input.nodeId}`, child.id, tracks, localFrame, W, H)
      if (!canvas) continue
      const media = inputMediaRect(child, this.project.assets, trackId, localFrame, W, H)
      const rect = input.fit === 'media' ? media : null
      const here = atFrame.find((layer) => layer.clip.trackId === trackId && (layer.asset.kind === 'video' || layer.asset.kind === 'image'))
      layers.set(input.nodeId, {
        canvas,
        rect,
        media,
        srcTime: here ? here.sourceTimeSec : null,
        assetId: here ? here.asset.id : null,
        still: here?.asset.kind === 'image'
      })
    }
    const result = composeScene3d(key, desc, layers, W, H, out.ctx)
    if (!result.ok) {
      // 导出不能悄悄出一个走样的画面
      if (this.exporting) throw new Error('3D 渲染不可用（WebGL2 建不起来或上下文丢了），这个 3D合成片段导不出来')
      previewLog.warnOnce('scene3d:fallback', 'scene3d', '3D 渲染不可用，预览里 3D合成片段先按 2D 平铺显示', { clipId: hostClipId })
    }
    out.images = result.images
    out.footage = result.footage
    out.frame = localFrame
    out.playing = this.clock.playing
    out.fonts = fonts
    out.assets = scene3dAssetsVersion()
    out.roto = rotoMasksVersion()
    return out.canvas
  }

  /**
   * 3D合成的一层：子引擎只画 tracks 这几条轨，渲染到自己的离屏画布。
   * 播放状态同步、按帧缓存、导出走严格取帧，规则和 renderCompoundLayer 一样（那边的注释有缘由）。
   */
  private async renderScene3dInput(
    key: string,
    childId: string,
    tracks: Set<string>,
    localFrame: number,
    W: number,
    H: number
  ): Promise<HTMLCanvasElement | null> {
    const signature = [...tracks].sort().join(',')
    let entry = this.scene3dInputs.get(key)
    if (entry && entry.tracks !== signature) {
      entry.engine.setTrackFilter(tracks)
      entry.tracks = signature
      entry.frame = -1
    }
    if (entry && (entry.canvas.width !== W || entry.canvas.height !== H)) {
      entry.canvas.width = W
      entry.canvas.height = H
      entry.frame = -1
    }
    if (!entry) {
      const canvas = document.createElement('canvas')
      canvas.width = W
      canvas.height = H
      /**
       * 先替它建一个**普通**的 2D 上下文（引擎 getCtx 会复用已有的上下文）。
       *
       * 引擎自己建的是 desynchronized：屏幕上的预览要低延迟。但这张画布要被当贴图传给 WebGL，
       * desynchronized 画布被 texImage2D 读到的是上一次提交的内容 —— 实测 3D 里的每一层都慢一帧
       * （第 0 帧那层是空的，第 30 帧画的是第 0 帧）。2D drawImage 读不出这个问题，只有传贴图才暴露。
       */
      canvas.getContext('2d', { alpha: true, desynchronized: false, willReadFrequently: false })
      const engine = new PreviewEngine(canvas, this.project, this.toMediaUrl, () => { }, undefined, childId, {
        depth: this.depth + 1,
        frames: this.frames,
        tracks,
        transparent: true
      })
      engine.setPreferProxies(this.preferProxies)
      entry = { engine, canvas, frame: -1, tracks: signature }
      this.scene3dInputs.set(key, entry)
    }
    const wasPlaying = entry.engine.clock.playing
    entry.engine.clock.playing = this.clock.playing
    entry.engine.clock.frame = localFrame
    if (wasPlaying !== this.clock.playing) entry.frame = -1
    const needsRender = entry.frame !== localFrame
    if (needsRender || this.exporting) {
      entry.frame = localFrame
      const current = entry
      /**
       * 播放中不带 preview：preview 会让走 `<video>` 的素材（编码解不了的 HEVC / ProRes、刚导入还没探测完的）
       * 每一帧都按「差不到 0.35 帧才算对上」去 seek —— 播放中的元素几乎永远差一点，seek 又比一帧长，
       * 于是一直在 seek、一张新画面都出不来，这一层视频整段定住。不带 preview 走播放那一支：元素自己连续播，
       * 偏差超过 0.45 秒才纠正（renderCompoundLayer 注释里说的就是这个）。暂停 / 拖动时照旧 preview。
       */
      const run = this.exporting
        ? needsRender
          ? current.engine.renderExportFrame(localFrame)
          : current.engine.drawFrame(localFrame, { skipSeek: true })
        : current.engine.drawFrame(localFrame, this.clock.playing ? undefined : { preview: true })
      current.busy = run.then(
        () => undefined,
        () => undefined
      )
      try {
        await run
      } catch (error) {
        previewLog.error('scene3d', '3D合成的一层没画出来', error, { key, localFrame, depth: this.depth })
        previewLog.count('scene3d.inputFailed')
        current.frame = -1
        return null
      }
    } else if (entry.busy) {
      /**
       * 同一帧这一层正在画（上一轮合成发起的，解码还没回来）：等它画完再拿画布。
       *
       * 不等的话拿到的是上一帧的画布：暂停时跳一大步，预览先发起一轮（preview），120ms 后再补一轮精确的；
       * 解码慢（读取器闲置 10 秒被关掉、4K 素材从关键帧重解）时，补的那一轮看到「这一帧已经在画了」直接用旧画布合成、
       * 出图，先发起的那一轮画完子画布后又因为 token 被顶掉不出图 —— 画面就一直停在跳之前那一帧，直到下一次重画。
       */
      previewLog.count('scene3d.inputJoinBusy')
      await entry.busy
    }
    return entry.canvas
  }

  /** 换成只画这几条轨（null = 全画）。3D合成的素材输入改接别的轨时用 */
  setTrackFilter(tracks: ReadonlySet<string> | null): void {
    this.onlyTracks = tracks
    this.readAheadFrames = []
    this.readAheadFrom = -1
  }

  /**
   * 3D合成页的视口用：这个 3D合成片段最近一帧画好的图（图像节点 id → 画布；卡片投影的剪影键以 `~shadow:` 开头）。
   * 画布归引擎管，调用方只读（当贴图用），别改尺寸；下一帧画完内容就变。
   */
  scene3dImages(hostClipId: string, childId: string): Map<string, HTMLCanvasElement> {
    return this.scene3dOut.get(`${hostClipId}@${childId}`)?.images ?? new Map()
  }

  /** 3D合成里抠像 / 平面跟踪节点最近一帧的摆放（视口里框选平面、点选主体的编辑层按它对齐） */
  scene3dFootage(hostClipId: string, childId: string): Map<string, FootageInfo> {
    return this.scene3dOut.get(`${hostClipId}@${childId}`)?.footage ?? new Map()
  }

  /** 复合片段：用子引擎把子时间线渲染到离屏画布（按帧缓存，避免重复渲染）。 */
  private async renderCompoundLayer(
    hostClipId: string,
    childId: string,
    localFrame: number
  ): Promise<HTMLCanvasElement | null> {
    if (this.depth >= COMPOUND_MAX_DEPTH) {
      this.warnCompoundDepth('子画布渲染', childId)
      return null
    }
    const W = Math.max(1, this.canvas.width)
    const H = Math.max(1, this.canvas.height)
    // 3D合成：子时间线不按 2D 叠，一层层出图交给 three.js（见 renderScene3dLayer）
    const childTimeline = this.project.timelines.find((timeline) => timeline.id === childId)
    if (childTimeline?.scene3d) return this.renderScene3dLayer(hostClipId, childTimeline, localFrame, W, H)
    const key = `${hostClipId}@${childId}`
    const existing = this.compounds.get(key)
    if (existing && (existing.canvas.width !== W || existing.canvas.height !== H)) {
      existing.canvas.width = W
      existing.canvas.height = H
      existing.frame = -1
    }
    let entry = existing
    if (!entry) {
      const canvas = document.createElement('canvas')
      canvas.width = W
      canvas.height = H
      const engine = new PreviewEngine(canvas, this.project, this.toMediaUrl, () => { }, undefined, childId, {
        depth: this.depth + 1,
        // 和上层共用一个取帧池：同一个素材文件只开一套解码器、只占一份缓存
        frames: this.frames
      })
      engine.setPreferProxies(this.preferProxies)
      entry = { canvas, engine, frame: -1 }
      this.compounds.set(key, entry)
    }
    // 让子引擎跟着上层的播放状态：播放时它会让自己的 video 连续播（只在漂移过大时纠正），
    // 而不是每帧都 seek —— 否则复合片段在播放时会一卡一卡的。
    // 只改标志位、不调用 play()：帧推进由最外层时钟统一驱动。
    const wasPlaying = entry.engine.clock.playing
    entry.engine.clock.playing = this.clock.playing
    entry.engine.clock.frame = localFrame
    // 播放状态翻转时必须重画一次，否则子引擎的 video 不会跟着起停
    if (wasPlaying !== this.clock.playing) entry.frame = -1
    /**
     * 同一帧的子时间线只渲染一次。
     *
     * renderExportFrame 对同一帧调两次 drawFrame，但第一遍带 `prepareOnly`，
     * 走到复合片段之前就返回了 —— 所以这个方法在一帧里只会被调到一次，
     * 命中 `needsCompoundRender` 走完整的 renderExportFrame（子引擎再把它自己的
     * 复合片段往下推一层，递归天然成立）。
     *
     * `else` 那条分支留着不是死代码：任何在同一帧里第二次画到复合片段的路径
     * （比如将来加的补画、或者转场两侧和 stack 同时命中同一个片段）都会落到它上面。
     * 这时子画布已经是这一帧的内容，用 skipSeek 重画一次即可 —— 不能再跑
     * renderExportFrame，否则开销按 2^嵌套深度 放大，三层嵌套就是 8 倍。
     */
    const needsCompoundRender = entry.frame !== localFrame
    if (!needsCompoundRender && !this.exporting && entry.busy) {
      // 同一帧子时间线正在画（上一轮合成发起的）：等它画完再用画布，原因见 renderScene3dInput 里同一段
      previewLog.count('compound.joinBusy')
      await entry.busy
    }
    if (needsCompoundRender || this.exporting) {
      entry.frame = localFrame
      const current = entry
      try {
        /**
         * 导出：子引擎也走严格取帧。
         *
         * 递归在这里天然成立 —— 子引擎的 renderExportFrame 会再把它自己的
         * 复合片段往下推一层。所以 settleSources 不需要处理嵌套。
         *
         * 预览：这里必须让子引擎走正常的 seek/加载流程（不能 skipSeek），
         * 否则子时间线的媒体不会被定位，子画布会是空的（复合片段看起来“没内容”）。
         */
        const run = this.exporting
          ? needsCompoundRender
            ? current.engine.renderExportFrame(localFrame)
            : current.engine.drawFrame(localFrame, { skipSeek: true })
          : current.engine.drawFrame(localFrame, { preview: true })
        current.busy = run.then(
          () => undefined,
          () => undefined
        )
        await run
      } catch (error) {
        // 子引擎画不出来会让复合片段看起来「没内容」，必须留痕，否则只能靠猜
        previewLog.error('compound', '子时间线渲染失败', error, {
          clipId: hostClipId,
          childId,
          localFrame,
          depth: this.depth
        })
        previewLog.count('compound.renderFailed')
        entry.frame = -1
        return null
      }
    }
    return entry.canvas
  }

  /**
   * 导出取帧：把这一帧要用到的每个源都等到精确位置。
   *
   * 返回没能对齐的源清单（空数组 = 这一帧完全精确）。调用方把它写进导出日志 ——
   * 「成品里某一段画面不对」这种反馈，只有逐帧的对齐记录能查。
   *
   * 必须在 drawFrame 之后调：目标时间（frontWantSec / extraWanted）是 drawFrame
   * 解析图层时填进来的，直接调这个方法拿到的是上一帧的目标。
   */
  private async settleSources(): Promise<string[]> {
    const fps = Math.max(1, this.project.fps)
    const stale: string[] = []

    const settle = async (el: HTMLVideoElement, want: number, label: string): Promise<void> => {
      if (!el.src || !Number.isFinite(want)) return
      /**
       * 已经判定坏掉的源直接跳过，不再等。
       *
       * 不记这一笔的话代价是灾难性的：一个坏素材每帧都要等满 30 秒的加载超时，
       * 10 秒 30fps 的坏片段 = 300 帧 × 30 秒 ≈ 2.5 小时，而且取消只在帧循环
       * 之间检查，用户点「停止」还得再等当前这 30 秒走完。
       * 素材坏了是一次性事实，判一次就够。
       */
      if (this.badSources.has(el.src)) {
        stale.push(`${label} 素材不可用（已跳过等待）`)
        return
      }
      if (el.readyState < 2) {
        try {
          await waitForMedia(el, EXPORT_MEDIA_TIMEOUT_MS)
        } catch {
          this.badSources.add(el.src)
          previewLog.error('export', '导出取帧：素材加载失败，后续帧不再等它', undefined, {
            label,
            src: el.src.length > 160 ? `${el.src.slice(0, 160)}…` : el.src,
            readyState: el.readyState,
            networkState: el.networkState,
            mediaErrorCode: el.error?.code
          })
          previewLog.count('export.badSource')
          stale.push(`${label} 加载失败/超时`)
          return
        }
      }
      // 解码器不能一边播一边被 seek，导出路径本来就不该有任何东西在播
      if (!el.paused) el.pause()
      /**
       * 这个循环以前是「固定重试 8 次」，而 8 次在很常见的一种情况下**每次都会跑满**，
       * 是「导出只有十几帧每秒」的主因。
       *
       * 原因是判据用了工程帧率：`hasFrameAt` 要求偏差 < 0.35/工程fps，而 seek 之后
       * Chromium 会把 `currentTime` 设成**实际显示帧的时间戳**，不是我们请求的值。
       * 素材帧率和工程帧率一旦不同（29.97 的手机素材放进 30fps 工程、24fps 的片段、
       * 任何可变帧率的录屏），这个偏差就是源素材的帧间距，恒定大于 0.35/工程fps ——
       * 于是 hasFrameAt 永远 false，8 次 seek 全部跑满，每帧白花 8 次解码器寻址。
       *
       * 改成收敛检测：两次 seek 停在同一个位置，说明解码器已经交出它能给的最近帧，
       * 再 seek 只会得到同一帧。正常素材仍然是 2 轮（seek 一次 + 确认一次），
       * 帧率不匹配的素材也从 8 轮降到 2 轮。
       */
      let previous = Number.NaN
      let attempts = 0
      for (let attempt = 0; attempt < EXPORT_SEEK_ATTEMPTS; attempt += 1) {
        if (this.hasFrameAt(el, want)) return
        await seekVideo(el, want, fps)
        attempts += 1
        const at = el.currentTime
        if (Number.isFinite(previous) && Math.abs(at - previous) < 1e-4) {
          previewLog.count('export.seekConverged')
          break
        }
        previous = at
      }
      if (!this.hasFrameAt(el, want)) {
        const drift = Math.abs(el.currentTime - want)
        /**
         * 偏差小于工程一帧时不报 stale。
         *
         * 这种偏差是源素材帧率决定的物理下限（源素材在那个时刻压根没有帧），
         * 成品里最多差一帧、肉眼不可见，而且无论重试多少次都改善不了。
         * 报出来的代价很实际：`notes` 里会出现「几千帧的画面源没能精确对齐，
         * 多半是素材文件损坏」这种把人吓住的结论，而素材其实完全正常。
         */
        if (drift >= 1 / fps) {
          stale.push(`${label} 偏差 ${Math.round((el.currentTime - want) * 1000)}ms`)
        } else {
          previewLog.count('export.frameQuantized')
        }
        previewLog.record('export.settleAttempts', attempts, EXPORT_SEEK_ATTEMPTS)
      }
    }

    /**
     * 各路源并行等。
     *
     * 原来是串行的 `for await`：转场期间有 front + 两侧共三路解码器，一帧要顺序
     * 寻址三次。它们是三个互不相干的 HTMLVideoElement，谁先谁后没有语义差别，
     * 并行之后转场段的等源耗时从「三次之和」降到「最慢的那一次」。
     */
    const waits: Array<Promise<void>> = [settle(this.front, this.frontWantSec, '顶层画面')]
    for (const [clipId, el] of this.extraVideos) {
      const want = this.extraWanted.get(clipId)
      if (want === undefined) continue
      waits.push(settle(el, want, `叠加层 ${clipId}`))
    }
    await Promise.all(waits)
    // 静帧（图片 / 字幕底图）还在解码就把这一帧写出去，成品里那一段是空的
    if (this.stillPending.size) {
      await Promise.all([...this.stillPending.values()])
    }
    // 智能抠像的逐帧遮罩文件还没读进来就合成，这几帧会退回参考帧遮罩（主体一动就对不上）
    const rotoWaits = rotoPending()
    if (rotoWaits.length) await Promise.all(rotoWaits)
    // 美颜 / 变形的逐帧五官点同理：没读进来就合成，这几帧不变形
    const faceWaits = faceMeshPending()
    if (faceWaits.length) await Promise.all(faceWaits)
    if (this.lipWaits.size) {
      const jobs = [...this.lipWaits]
      this.lipWaits.clear()
      await Promise.all(jobs)
    }
    // 效果用的内置字体（文字遮罩）还在注册就合成，导出的头几帧会是回退字体
    await effectFontsReady()
    return stale
  }

  /**
   * 导出一帧：画面画完时，所有解码器都已精确落在目标时间上。
   *
   * 三步走是必要的：
   * 1. 第一遍 drawFrame(prepareOnly) —— 让引擎按常规路径解析图层、换源、建叠加层解码器，
   *    顺带把每个源的目标时间记下来（这些信息只有 drawFrame 算得出）。
   *    **不合成**：这一遍手上的源必然还没对齐，画出来的东西马上就会被第三步整帧覆盖。
   * 2. settleSources —— 逐个把源等到位；
   * 3. 第二遍 drawFrame(skipSeek) —— 用已经到位的源合成，不再扰动任何解码器。
   *
   * 少了第三步就会写出「源到位了但画布还是上一遍的旧内容」；
   * 少了第二步就是现在这条预览路径的行为：容差内的旧帧也认，导出里那就是错帧。
   */
  async renderExportFrame(frame: number): Promise<string[]> {
    const wasExporting = this.exporting
    this.exporting = true
    // 导出期间不能有任何东西在播：clock 停着、媒体全部暂停，取帧才是确定的
    this.clock.playing = false
    this.scrubbing = false
    try {
      // 第一遍只准备源，不合成：画出来的东西必然用的是还没对齐的源，第二遍会整帧覆盖它
      const brokenBefore = this.pullBroken.size
      await this.drawFrame(frame, { prepareOnly: true })
      // 这一遍里新解码器解某个文件出错（见 pullBroken）：那个文件改走 <video>，再准备一遍，让新建的 <video> 也等到位
      if (this.pullBroken.size > brokenBefore) await this.drawFrame(frame, { prepareOnly: true })
      const stale = await this.settleSources()
      await this.drawFrame(frame, { skipSeek: true })
      if (stale.length) {
        previewLog.warn('export', `第 ${frame} 帧有源没能精确对齐`, { 明细: stale.slice(0, 6) })
        previewLog.count('export.frameStale')
      }
      return stale
    } finally {
      this.exporting = wasExporting
    }
  }

  /** 停止本引擎和所有复合片段子引擎正在播放的媒体。 */
  private pauseMedia(): void {
    this.front.pause()
    this.back.pause()
    this.pauseExtras()
    this.mixer.pauseAll()
    for (const entry of [...this.compounds.values(), ...this.scene3dInputs.values()]) {
      entry.engine.clock.playing = false
      entry.engine.pauseMedia()
    }
  }

  /** 丢弃复合片段的子引擎缓存（工程变化时调用）。 */
  clearCompoundCache(): void {
    for (const entry of this.compounds.values()) entry.engine.dispose()
    this.compounds.clear()
    for (const entry of this.scene3dInputs.values()) entry.engine.dispose()
    this.scene3dInputs.clear()
    for (const key of this.scene3dOut.keys()) disposeScene3dOutput(key)
    this.scene3dOut.clear()
  }

  /** 工程改了：子时间线内容可能变了，缓存的帧全部作废（引擎本体留着复用）。 */
  private refreshCompoundEngines(project: Project, previous: Project): void {
    for (const [key, entry] of [...this.compounds]) {
      const childId = key.slice(key.indexOf('@') + 1)
      if (!project.timelines.some((timeline) => timeline.id === childId)) {
        entry.engine.dispose()
        this.compounds.delete(key)
        continue
      }
      entry.frame = -1
      entry.engine.setProject(project, childId)
    }
    // 3D合成：子时间线没了 / 不再是 3D合成 / 那个输入节点删了 → 放掉；其余换上新工程、下一帧重画
    const scene3dOf = (childId: string) => project.timelines.find((timeline) => timeline.id === childId)?.scene3d
    // 只改了节点图（摆平面、调摄像机、打关键帧）时各层画面没变，按层出的图留着：
    // 3D合成页里拖一个参数每秒要重画几十次，不能每次都把每一层重新解码、重新叠效果
    const sameSources = sameLayerSources(previous, project)
    for (const [key, entry] of [...this.scene3dInputs]) {
      const childId = key.slice(key.indexOf('@') + 1, key.indexOf('#'))
      const inputId = key.slice(key.indexOf('#') + 1)
      if (!scene3dOf(childId)?.nodes.some((node) => node.id === inputId && node.type === 'input')) {
        entry.engine.dispose()
        this.scene3dInputs.delete(key)
        continue
      }
      if (!sameSources) entry.frame = -1
      entry.engine.setProject(project, childId)
    }
    for (const [key, out] of [...this.scene3dOut]) {
      if (!scene3dOf(key.slice(key.indexOf('@') + 1))) {
        disposeScene3dOutput(key)
        this.scene3dOut.delete(key)
        continue
      }
      out.frame = -1
    }
  }

  /**
   * 一条效果链复合片段展开成「一轮一轮」的效果组：
   * 子时间线里自下而上，每个效果自己一轮 —— 上一轮的输出就是下一轮的输入，
   * 所以上层的遮罩吃到的是下层模糊之后的画面。嵌套的效果链再递归展开。
   */
  /**
   * 合成自检：把这一帧「有什么层、每层吃到几轮效果、什么声明了却不生效」记下来。
   *
   * 这是为三类最难查的反馈准备的：
   * - 「效果拖上去了但没反应」→ 看 `不生效的效果`（目标层找不到）
   * - 「导出少了东西」→ 看 `层` 里那一帧到底有哪些层进了合成
   * - 「关键帧没动」→ 看 `有关键帧的层`，确认参数名对不对得上
   *
   * 逐帧跑，所以：结构性问题用 warnOnce（按原因去重，不会冲掉日志），
   * 整帧摘要按 1 秒节流 + 「层构成变了就立刻记一条」。
   */
  private auditComposition(
    stack: Array<{ clip: Clip; asset: StackAsset & { name: string }; opacity: number }>,
    frame: number,
    passesByIndex: Map<number, number>,
    transitionLayers: number,
    transitionResolved: boolean,
    /**
     * 转场两侧各自的取帧来源 + 效果轮数，`null` = 这一帧没有转场。
     *
     * 单靠 `层` 字段看不出来：转场窗口跨剪切点时**有一侧压根不在 stack 里**
     * （取的是余量帧），它吃了几轮效果在日志里没有任何落点。而
     * `previewLog.markTransition` 只写内存 stats（给 HUD 和一键诊断用），
     * 滚动日志里查不到 —— 所以这一行必须自己带上。
     */
    transitionSides: string | null
  ): void {
    /** 这一帧的层构成签名。变了就记一条，否则按秒节流 —— 剪切点附近才是要看的地方。 */
    const signature = stack
      .map((item) => `${item.asset.kind}:${item.clip.id}:${passesByIndex.get(stack.indexOf(item)) ?? 0}`)
      .join('|')
    const now = performance.now()
    const changed = signature !== this.lastAuditSignature
    if (!changed && now - this.lastAuditAt < 1000) return
    this.lastAuditSignature = signature
    this.lastAuditAt = now

    const dead: string[] = []
    const withKeys: string[] = []
    for (let i = 0; i < stack.length; i += 1) {
      const item = stack[i]
      const isChain = isEffectChainAsset(item.asset)
      if ((isEffectAsset(item.asset.kind) || isChain) && !EB8_MV_IDS.has(item.clip.effect?.id ?? effectIdFromPath(item.asset.path) ?? '') && effectTargetIndex(stack, i) < 0) {
        dead.push(`${item.asset.name}（${item.clip.id}）`)
      }
      const tracks = item.clip.paramTracks
      if (tracks && Object.keys(tracks).length) {
        withKeys.push(`${item.asset.name}:${Object.keys(tracks).join(',')}`)
      }
    }

    /**
     * 效果找不到作用目标 —— 这是「效果没反应」的头号原因，而界面上毫无提示。
     * 按片段 id 去重：同一个孤立效果条不该每帧报一次。
     */
    for (const name of dead) {
      previewLog.warnOnce(`fx-notarget:${name}`, 'compose', '效果条下面没有画面层，这个效果不生效', {
        效果: name,
        帧: frame,
        说明: '效果只作用于图层栈里它**下面**最近的那层画面（同轨优先，再往下找更低的轨道）',
        办法: '把效果条拖到画面所在的轨道上，或者拖到画面轨道的上方一条轨'
      })
      previewLog.count('compose.effectNoTarget')
    }

    previewLog.log('compose', 'debug', `第 ${frame} 帧合成`, {
      层数: stack.length,
      层: stack.map((item, index) => {
        const rounds = passesByIndex.get(index) ?? 0
        return `${index}:${item.asset.kind}/${item.asset.name}${rounds ? ` +${rounds}轮效果` : ''}${item.opacity < 1 ? ` α${item.opacity.toFixed(2)}` : ''}`
      }),
      不生效的效果: dead.length ? dead : undefined,
      有关键帧的层: withKeys.length ? withKeys : undefined,
      转场层数: transitionLayers || undefined,
      转场已解析: transitionLayers ? transitionResolved : undefined,
      转场两侧: transitionSides ?? undefined
    })
  }

  /**
   * 嵌套过深时点名一次。
   *
   * 两处下钻（子画布渲染、效果链展开）到上限都是静默 return，于是用户看到的是
   * 「第七层的复合片段莫名没内容 / 效果没生效」，日志里一点线索都没有。
   * warnOnce 是按 key 去重的，逐帧调用不会把日志冲掉。
   */
  private warnCompoundDepth(where: string, id: string): void {
    previewLog.warnOnce(
      `compound-depth:${where}:${id}`,
      'compound',
      `复合片段嵌套超过 ${COMPOUND_MAX_DEPTH} 层，再往里的内容不会渲染`,
      { 位置: where, id, 上限: COMPOUND_MAX_DEPTH, 当前深度: this.depth }
    )
    previewLog.count('compound.depthExceeded')
  }

  private compoundEffectPasses(
    hostClip: Clip,
    childId: string,
    frame: number,
    depth: number
  ): AppliedEffect[][] {
    if (depth >= COMPOUND_MAX_DEPTH) {
      this.warnCompoundDepth('效果链展开', childId)
      return []
    }
    const child = this.project.timelines.find((timeline) => timeline.id === childId)
    if (!child) {
      // 子时间线被删了但效果链片段还在：工程数据不一致，效果会整条失效
      previewLog.warnOnce(
        `chain-missing:${childId}`,
        'compound',
        '效果链的子时间线已丢失，这条链上的效果全部不生效',
        { childId, 宿主片段: hostClip.id, 提示: '解散这个复合片段再重建' }
      )
      previewLog.count('compound.chainMissing')
      return []
    }
    const localFrame = compoundLocalFrame(hostClip, frame)
    const order = new Map(child.tracks.map((track, index) => [track.id, index]))
    // 和主时间线一样：轨道数组里越靠后越靠下，先画下面的
    const inner = getLayersAtFrame(this.project, localFrame, childId)
      .filter((item) => item.trackKind !== 'audio')
      .sort((a, b) => (order.get(b.clip.trackId) ?? 0) - (order.get(a.clip.trackId) ?? 0))
    const passes: AppliedEffect[][] = []
    for (const item of inner) {
      if (isEffectChainAsset(item.asset)) {
        const nestedId = compoundTimelineIdFromPath(item.asset.path)
        if (!nestedId) continue
        passes.push(...this.compoundEffectPasses(item.clip, nestedId, localFrame, depth + 1))
        continue
      }
      if (!isEffectAsset(item.asset.kind)) continue
      const effect = layerEffect(item, localFrame, this.project.fps)
      if (!effect || isSplitEffect(effect.id)) continue
      passes.push(this.decorateMaskBeats([{ ...effect, layerIndex: 0 }]))
    }
    return passes
  }

  /**
   * 某一层画面要经过的所有效果轮次（自下而上）：
   * - 直接挂在它上面的普通效果条，仍然合并成一轮（保持没建复合片段时的老行为）
   * - 每遇到一条效果链复合片段，就断开成新的一轮，按链内顺序逐轮叠加
   */
  private effectPassesAt(
    stack: Array<{ asset: StackAsset; clip: Clip }>,
    index: number,
    frame: number,
    layerIndex: number
  ): AppliedEffect[][] {
    const passes: AppliedEffect[][] = []
    let flat = pictureEffects(stack[index]?.clip, frame)
    const flush = (): void => {
      if (flat.length) passes.push(this.decorateMaskBeats(flat))
      flat = []
    }
    for (let i = 0; i < stack.length; i += 1) {
      const item = stack[i]
      const isChain = isEffectChainAsset(item.asset)
      if (!isChain && !isEffectAsset(item.asset.kind)) continue
      if (effectTargetIndex(stack, i) !== index) continue
      if (isChain) {
        const childId = compoundTimelineIdFromPath(item.asset.path)
        if (!childId) continue
        flush()
        passes.push(...this.compoundEffectPasses(item.clip, childId, frame, this.depth + 1))
        continue
      }
      const effect = layerEffect(item, frame, this.project.fps)
      if (!effect || isSplitEffect(effect.id)) continue
      // 动态类效果按「效果条 ∩ 这段画面」计时，入场 / 出场跟着效果条的起点 / 终点走（见 timedToTarget）；
      // 跟踪类效果要知道目标这一帧取的素材时间（见 targetSourceOf）
      flat.push({
        ...timedToTarget(effect, item.clip, stack[index]?.clip, this.project.fps, this.edgeTransitions),
        ...targetSourceOf(stack[index], effect),
        layerIndex
      })
    }
    flush()
    return passes
  }

  /**
   * 片段两端的交接情况（timedToTarget 据此决定效果条跨过剪切点时在哪一段入场 / 出场）：
   * - headTransition：入点上有交接点转场（自己的 transitionIn，或者同轨紧挨在前面那段的 transitionOut ——
   *   前面有紧邻画面时，剪切点上的转场记在前一段身上）。tailTransition：出点上有转场。
   * - prevAdjacent / nextAdjacent：同轨紧挨着前一段 / 后一段画面（硬切或转场）。挂在同一条轨上的
   *   效果条、贴纸不是画面，不算。
   */
  private readonly edgeTransitions: EdgeTransitions = (clip) => {
    const timeline = getTimeline(this.project, this.timelineId)
    const end = clipEndFrame(clip)
    const info: EdgeInfo = {
      headTransition: Boolean(clip.transitionIn),
      tailTransition: Boolean(clip.transitionOut),
      prevAdjacent: false,
      nextAdjacent: false
    }
    for (const other of timeline.clips) {
      if (other.id === clip.id || other.trackId !== clip.trackId) continue
      if (other.effect || other.sticker || other.hasVideo === false) continue
      if (clipEndFrame(other) === clip.startFrame) {
        info.prevAdjacent = true
        if (other.transitionOut) info.headTransition = true
      }
      if (other.startFrame === end) info.nextAdjacent = true
    }
    return info
  }

  /**
   * 某一帧的图层栈：画面层 + 挂载层（效果 / 效果链 / 贴纸 / 转场），按层序从下往上排。
   *
   * 抽成方法而不是在 drawFrame 里内联算一遍，是因为**转场侧不一定落在当前帧的栈里**：
   * 转场窗口跨剪切点，同轨片段不能重叠，所以窗口内任意一帧最多只有一侧在场，
   * 另一侧取的是 in/out 点之外的余量帧。要知道那一侧该吃哪些效果，就得按它自己
   * 范围内的边界帧重新解一次栈 —— 排序和过滤规则必须和正常合成完全一致，
   * 否则 `effectPassesAt` 的「往下找目标层」会算到别的层上去。
   */
  private stackAtFrame(
    tracks: Track[],
    frame: number,
    soloVideo: boolean,
    soloSubtitle: boolean,
    trackIndex: Map<string, number>
  ): ResolvedLayer[] {
    return mergeObjectLayers(getLayersAtFrame(this.project, frame, this.timelineId)
      .filter(
        (item) =>
          item.trackKind !== 'audio' &&
          (!this.onlyTracks || this.onlyTracks.has(item.clip.trackId)) &&
          (item.asset.kind === 'motion' ||
            item.asset.kind === 'effect' ||
            item.asset.kind === 'sticker' ||
            item.asset.kind === 'transition' ||
            item.clip.hasVideo) &&
          trackShowsVideo(
            tracks[trackIndex.get(item.clip.trackId) ?? -1],
            soloVideo,
            soloSubtitle
          )
      )
      .sort((a, b) => {
        const trackDiff = (trackIndex.get(b.clip.trackId) ?? 0) - (trackIndex.get(a.clip.trackId) ?? 0)
        if (trackDiff !== 0) return trackDiff
        // 同一条轨道上：挂载型（效果/效果链/贴纸/转场）排在画面之上，
        // 这样它往下找目标时能找到同轨的那段画面
        return Number(isFxPassthrough(a.asset)) - Number(isFxPassthrough(b.asset))
      }),frame,this.project.fps)
  }

  /**
   * 复合片段的音频：递归把子时间线里在该帧发声的片段收上来，交给最外层混音器。
   * key 带上宿主片段前缀，避免同一素材在不同复合片段里互相顶掉声道。
   */
  private collectCompoundVoices(
    childId: string,
    localFrame: number,
    gain: number,
    keyPrefix: string,
    depth: number
  ): MixVoiceNeed[] {
    if (depth >= COMPOUND_MAX_DEPTH) return []
    const child = this.project.timelines.find((timeline) => timeline.id === childId)
    if (!child) return []
    const soloAudio = audioSoloActive(child.tracks, child.clips)
    const needs: MixVoiceNeed[] = []
    for (const item of getAudioLayers(this.project, localFrame, childId)) {
      const track = child.tracks.find((entry) => entry.id === item.clip.trackId)
      if (!trackPlaysAudio(track, soloAudio)) continue
      const volume = item.volume * gain
      if (isCompoundAsset(item.asset.kind)) {
        const nestedId = compoundTimelineIdFromPath(item.asset.path)
        if (!nestedId) continue
        needs.push(
          ...this.collectCompoundVoices(
            nestedId,
            compoundLocalFrame(item.clip, localFrame),
            volume,
            `${keyPrefix}${item.clip.id}/`,
            depth + 1
          )
        )
        continue
      }
      // 音速把源用完了就自然收声，别让元素一直在末尾反复 seek
      if (item.audioTimeSec * this.project.fps >= item.asset.durationFrames) continue
      needs.push({
        key: `${keyPrefix}${item.clip.id}`,
        src: this.sourceUrlOf(item.asset),
        time: item.audioTimeSec,
        volume,
        speed: item.audio.rate,
        pitch: item.audio.pitch,
        pan: item.audio.pan,
        fx: item.audio.fx
      })
    }
    needs.push(...this.clipSoundVoices(getLayersAtFrame(this.project, localFrame, childId), child.tracks, soloAudio, localFrame, gain, keyPrefix))
    return needs
  }

  /**
   * 动效 / 贴纸自带的声音（clip.sound：动效文档声明的音效混成的一段 wav）。
   *
   * 和动画用同一个时间：从片段**起点**算（不看 inFrame），所以头部裁剪、分割之后声音和画面还是对齐的。
   * 过了这段声音的长度就不再要这一路 —— 播完的 <audio> 是暂停状态，继续要的话混音器会把它从头再放一遍。
   * key 加 `#sound` 后缀，和片段本身（万一它也有音频）分开两路。
   */
  private clipSoundVoices(
    layers: ReturnType<typeof getLayersAtFrame>,
    tracks: Track[],
    soloAudio: boolean,
    frame: number,
    gain: number,
    keyPrefix: string
  ): MixVoiceNeed[] {
    const out: MixVoiceNeed[] = []
    for (const item of layers) {
      const sound = item.clip.sound
      if (!sound || !sound.path || !(sound.durationSec > 0)) continue
      const time = (frame - item.clip.startFrame) / this.project.fps
      if (time < 0 || time >= sound.durationSec - 0.02) continue
      if (!trackPlaysAudio(tracks.find((track) => track.id === item.clip.trackId), soloAudio)) continue
      out.push({
        key: `${keyPrefix}${item.clip.id}#sound`,
        src: this.toMediaUrl(sound.path),
        time,
        volume: item.volume * gain,
        pan: item.audio.pan,
        fx: item.audio.fx
      })
    }
    return out
  }

  private getCtx(): CanvasRenderingContext2D | null {
    if (!this.ctx) {
      this.ctx = this.canvas.getContext('2d', {
        alpha: true,
        desynchronized: !this.exporting,
        willReadFrequently: this.frames.readback
      })
      previewLog.log('gpu', 'info', 'canvas-2d', {
        desync: !this.exporting,
        alpha: true,
        vendor: this.ctx ? (this.frames.readback ? 'readback-2d' : 'gpu-2d') : 'none'
      })
    }
    return this.ctx
  }

  private getFx(): CanvasRenderingContext2D | null {
    if (!this.fxCanvas) {
      this.fxCanvas = document.createElement('canvas')
      this.fxCtx = this.fxCanvas.getContext('2d', { alpha: true, willReadFrequently: true })
    }
    if (!this.fxCtx) return null
    if (this.fxCanvas.width !== this.canvas.width || this.fxCanvas.height !== this.canvas.height) {
      this.fxCanvas.width = this.canvas.width
      this.fxCanvas.height = this.canvas.height
    }
    return this.fxCtx
  }

  /**
   * 动效 / 贴纸这一类「整层程序化绘制」的图层在预览里按**屏幕上实际显示的像素**画，再放大贴到工程画布上。
   *
   * ## 为什么
   *
   * 预览画布是工程分辨率（1080p / 竖屏 1080×1920），而预览窗口在屏幕上通常只有它的 1/2 到 1/3。
   * 动效几乎全是 GPU 光栅化成本（渐变、阴影模糊、大面积填充），和像素数成正比 —— 实测 1080p 下
   * 293 个内置动效里 85 个单帧超过 8ms、最贵的 38ms（30fps 一帧总共才 33ms）；同样的东西按 960×540 画，
   * 最贵的前 20 个合计从 410ms 降到 111ms。多画出来的那些像素最后会被浏览器缩小到屏幕尺寸，
   * 一个都看不到。
   *
   * ## 为什么只对动效 / 贴纸，不是整块预览降分辨率
   *
   * 动效 / 贴纸的画法全部按画布尺寸取相对单位（字号、线宽、位置都乘 w/h），换尺寸画出来就是等比缩小；
   * 而效果链里有不少参数是**绝对像素**（羽化 8px、模糊 Npx），整块降分辨率会让它们在预览里看起来
   * 比导出的强一倍。
   *
   * 导出、合成帧取图、复合片段子引擎都不走这里（它们的画布不在页面上，没有「屏幕尺寸」），永远全分辨率。
   */
  private overlayScale(): number {
    if (this.exporting || this.useOriginalSources || this.silent) return 1
    if (!this.displayObserver && typeof ResizeObserver !== 'undefined') {
      this.displayObserver = new ResizeObserver((entries) => {
        const entry = entries[entries.length - 1]
        const box = entry?.devicePixelContentBoxSize?.[0]
        const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
        this.displayPx = box
          ? { width: box.inlineSize, height: box.blockSize }
          : { width: (entry?.contentRect.width ?? 0) * dpr, height: (entry?.contentRect.height ?? 0) * dpr }
      })
      try {
        this.displayObserver.observe(this.canvas, { box: 'device-pixel-content-box' })
      } catch {
        this.displayObserver.observe(this.canvas)
      }
    }
    const shown = this.displayPx
    if (!shown || shown.width <= 0 || shown.height <= 0) return 1
    const need = Math.max(shown.width / Math.max(1, this.canvas.width), shown.height / Math.max(1, this.canvas.height))
    // 按 1/8 档向上取（不低于屏幕像素，档位稳定免得窗口一动就重建画布），低于 0.25 的按 0.25
    const step = Math.min(1, Math.max(0.25, Math.ceil(need * 8) / 8))
    return step >= 0.9 ? 1 : step
  }

  /**
   * 带效果的动效 / 贴纸先整层画进这块板（和主画布一样大），再把板当作普通画面交给 paintVisual 过效果链。
   *
   * 原来直接 `paintWithPasses` 把动效画进效果中间画布：那条路只有 Canvas2D —— 每个调色类效果都是一次整帧
   * getImageData + JS 逐像素 + putImageData。2026-11 界面压测里一段动效上叠 10 个调色效果，播放时
   * applyGrainBox / applyVignetteBox / applySaturateBox… 每个都吃掉近 1 秒（4 秒播放），主线程长任务一个接一个。
   * 视频 / 图片层早就先走 GPU（tryPaintVisualGl），动效 / 贴纸层画进板子以后也是一张普通画布，同一条路就能用上。
   * GPU 管不了的效果照旧退回 Canvas2D（paintVisual 内部），画面不变。
   */
  private plateCanvas: HTMLCanvasElement | null = null
  private plateCtx: CanvasRenderingContext2D | null = null
  /** 分屏格子里的动效板（按片段 id 复用，见分屏 motion 的 paint） */
  private splitPlates = new Map<string, HTMLCanvasElement>()
  private splitStill: CanvasRenderingContext2D | null = null

  // Finish the queued draws before evicting a plate. Retimed object commands
  // can still hold a reference to an earlier source until the frame is complete.
  private trimSplitPlates(clear = false): void {
    let pixels = 0
    for (const plate of this.splitPlates.values()) pixels += plate.width * plate.height
    for (const [id, plate] of this.splitPlates) {
      if (!clear && this.splitPlates.size <= 16 && pixels <= 2 * 3840 * 2160) break
      pixels -= plate.width * plate.height
      plate.width = plate.height = 0
      this.splitPlates.delete(id)
    }
    if (clear && this.splitStill) {
      this.splitStill.canvas.width = this.splitStill.canvas.height = 0
      this.splitStill = null
    }
  }

  private paintSplit(
    dest: CanvasRenderingContext2D, effect: AppliedEffect, sources: SplitPaintSource[], hasImage: boolean
  ): void {
    const { width, height } = this.canvas
    // Chromium can switch the image minification filter between repeated
    // reads. Stabilize only the image-heavy beat layout, keeping WebGL active.
    const stable = hasImage && usesBeatTrack(effect.id)
    if (stable && !this.splitStill) this.splitStill = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    const ctx = (stable && this.splitStill) || dest
    if (ctx !== dest) {
      if (ctx.canvas.width !== width) ctx.canvas.width = width
      if (ctx.canvas.height !== height) ctx.canvas.height = height
      ctx.reset()
    }
    try {
      paintSplitLayout(ctx, width, height, effect.id, effect.params, sources, effect.progress ?? 1,
        effect.time ?? 0, effect.duration ?? 5, 1 / Math.max(1, this.project.fps))
      if (ctx !== dest) dest.drawImage(ctx.canvas, 0, 0)
    } finally {
      this.trimSplitPlates()
    }
  }

  private overlayPlateCtx(): CanvasRenderingContext2D | null {
    if (typeof document === 'undefined') return null
    if (!this.plateCanvas) {
      this.plateCanvas = document.createElement('canvas')
      this.plateCtx = this.plateCanvas.getContext('2d', { alpha: true, willReadFrequently: this.frames.readback })
    }
    const c = this.plateCanvas
    const g = this.plateCtx
    if (!g) return null
    if (c.width !== this.canvas.width || c.height !== this.canvas.height) {
      c.width = this.canvas.width
      c.height = this.canvas.height
    } else {
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.globalAlpha = 1
      g.globalCompositeOperation = 'source-over'
      g.filter = 'none'
      g.clearRect(0, 0, c.width, c.height)
    }
    return g
  }

  /** 跟踪绑定：被带着走的那一层先画到这张透明画布上（和主画布一样大），再按跟踪的变换贴上来 */
  private carryCanvas: HTMLCanvasElement | null = null
  private carryCtx: CanvasRenderingContext2D | null = null

  private carryLayer(): CanvasRenderingContext2D | null {
    if (typeof document === 'undefined') return null
    if (!this.carryCanvas) {
      this.carryCanvas = document.createElement('canvas')
      this.carryCtx = this.carryCanvas.getContext('2d', { alpha: true, willReadFrequently: this.frames.readback })
    }
    const c = this.carryCanvas
    const g = this.carryCtx
    if (!g) return null
    if (c.width !== this.canvas.width || c.height !== this.canvas.height) {
      c.width = this.canvas.width
      c.height = this.canvas.height
    } else {
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.globalAlpha = 1
      g.globalCompositeOperation = 'source-over'
      g.filter = 'none'
      g.clearRect(0, 0, c.width, c.height)
    }
    return g
  }

  private flushCarry(ctx: CanvasRenderingContext2D, m: [number, number, number, number, number, number]): void {
    if (!this.carryCanvas) return
    ctx.save()
    ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5])
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(this.carryCanvas, 0, 0)
    ctx.restore()
  }

  /**
   * 跟踪绑定（fxTrack.ts 的 CARRY_IDS）：这一层（动效 / 贴纸 / 字幕）有没有被下面轨道上的「跟踪绑定」带着走。
   * 规则：绑定效果条在这一帧上、在更低的轨道上、这一层整个落在它的时间范围里（前后宽限两帧，免得整片字幕被拖走）；
   * 被跟踪的那层这一帧已经画过、记了摆放（epoch 对得上）。返回输出画布像素的变换，没有就 null。
   */
  private carryFor(
    item: { clip: Clip },
    frame: number,
    trackIndex: Map<string, number>,
    epoch: number,
    caption: boolean
  ): [number, number, number, number, number, number] | null {
    const own = trackIndex.get(item.clip.trackId)
    if (own === undefined) return null
    const timeline = getTimeline(this.project, this.timelineId)
    for (const clip of timeline?.clips ?? []) {
      const id = clip.effect?.id
      if (!id || !CARRY_IDS.has(id) || clip.hidden) continue
      if (frame < clip.startFrame || frame >= clipEndFrame(clip)) continue
      const below = trackIndex.get(clip.trackId)
      if (below === undefined || below <= own) continue
      if (item.clip.startFrame < clip.startFrame - 2 || clipEndFrame(item.clip) > clipEndFrame(clip) + 2) continue
      const g = fxGeometryOf(clip.id)
      if (!g || g.epoch !== epoch) continue
      const def = effectAssetById(id)
      const stored = (clip.effect?.params ?? {}) as MotionValues
      const values = def ? mergeEffectParams(def, stored) : stored
      if (caption && !boolParam(values, 'carryCaptions', false)) continue
      const m = carryMatrix(g, { id, params: values }, values)
      if (m) return m
    }
    return null
  }

  /**
   * 在按屏幕尺寸缩小的离屏画布上画一层，再放大贴到 `ctx`。scale = 1 时直接画在 `ctx` 上。
   * `paint(target, w, h)`：在 w×h 的画布上画（动效 / 贴纸的画法本来就按传入尺寸取相对单位）。
   */
  private paintOverlayScaled(
    ctx: CanvasRenderingContext2D,
    paint: (target: CanvasRenderingContext2D, width: number, height: number) => void
  ): void {
    const scale = this.overlayScale()
    if (scale >= 1) {
      paint(ctx, this.canvas.width, this.canvas.height)
      return
    }
    const w = Math.max(2, Math.round(this.canvas.width * scale))
    const h = Math.max(2, Math.round(this.canvas.height * scale))
    if (!this.overlayCanvas) {
      this.overlayCanvas = document.createElement('canvas')
      this.overlayCtx = this.overlayCanvas.getContext('2d', { alpha: true, willReadFrequently: this.frames.readback })
    }
    const octx = this.overlayCtx
    if (!octx) {
      paint(ctx, this.canvas.width, this.canvas.height)
      return
    }
    if (this.overlayCanvas.width !== w || this.overlayCanvas.height !== h) {
      this.overlayCanvas.width = w
      this.overlayCanvas.height = h
    } else {
      octx.setTransform(1, 0, 0, 1, 0, 0)
      octx.clearRect(0, 0, w, h)
    }
    paint(octx, w, h)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(this.overlayCanvas, 0, 0, this.canvas.width, this.canvas.height)
    ctx.restore()
  }

  /**
   * 动效 / 贴纸的「首帧预热」：在主线程空闲时，把时间线上即将出现的动效 / 贴纸先在一块离屏画布上画一遍。
   *
   * ## 为什么
   *
   * 测速台实测：播放中每个动效 / 贴纸**第一次出现**的那一帧会卡 110~160ms，而第二遍播放同一段只有 38ms，
   * 主线程上也没有长任务 —— 卡在 GPU 侧的首次准备（新字形栅格化、渐变 / 阴影着色器、离屏图层建立）。
   * 这些准备与内容有关、与时刻无关，提前做一次就进了缓存。
   *
   * ## 怎么做
   *
   * 空闲回调里一次只画一个片段（离播放头最近的先画），画在和真正绘制同尺寸的离屏画布上；
   * 用 `createImageBitmap` 异步把命令冲刷到 GPU（不用 getImageData：那会同步等 GPU，播放中就是一次卡顿）。
   * 同一个片段 + 同一个尺寸只预热一次。
   */
  private scheduleOverlayWarm(): void {
    if (this.overlayWarmPending || this.exporting || this.silent || this.useOriginalSources) return
    if (typeof window === 'undefined') return
    this.overlayWarmPending = true
    const run = (deadline?: IdleDeadline): void => {
      this.overlayWarmPending = false
      this.warmOneOverlay(deadline)
    }
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(run, { timeout: 1000 })
    else window.setTimeout(() => run(), 50)
  }

  private warmOneOverlay(deadline?: IdleDeadline): void {
    if (this.exporting || this.silent || this.useOriginalSources) return
    if (deadline && !deadline.didTimeout && deadline.timeRemaining() < 6) {
      this.scheduleOverlayWarm()
      return
    }
    const scale = this.overlayScale()
    const w = Math.max(2, Math.round(this.canvas.width * scale))
    const h = Math.max(2, Math.round(this.canvas.height * scale))
    const fps = Math.max(1, this.project.fps)
    const timeline = getTimeline(this.project, this.timelineId)
    const here = this.clock.frame
    // 播放中只看接下来 3 秒；停着的时候整条时间线都可以慢慢热
    const horizon = this.clock.playing ? fps * 3 : Number.POSITIVE_INFINITY
    let best: { clip: Clip; kind: 'motion' | 'sticker'; id: string; key: string; dist: number } | null = null
    for (const clip of timeline.clips) {
      const end = clipEndFrame(clip)
      if (end <= here && this.clock.playing) continue
      const asset = this.assetById(clip.assetId)
      if (!asset) continue
      const kind = asset.kind === 'motion' ? 'motion' : asset.kind === 'sticker' ? 'sticker' : null
      if (!kind) continue
      const id = kind === 'motion' ? motionIdFromPath(asset.path) : clip.sticker?.id ?? stickerIdFromPath(asset.path)
      if (!id) continue
      // Spatial shots need live decoded frames. An idle warm pass runs after the decoder
      // releases them, so leave these shots to motionMediaAt and the regular paint pass.
      if (asset.graphic) continue
      if (asset.gsDesign && motionAssetById(id)?.media) continue
      const key = `${clip.id}|${id}|${w}x${h}`
      if (this.warmedOverlays.has(key)) continue
      const dist = clip.startFrame >= here ? clip.startFrame - here : here < end ? 0 : here - end + fps
      if (dist > horizon) continue
      if (!best || dist < best.dist) best = { clip, kind, id, key, dist }
    }
    if (!best) return
    this.warmedOverlays.add(best.key)
    if (this.warmedOverlays.size > 2000) this.warmedOverlays.clear()
    if (!this.warmCanvas) {
      this.warmCanvas = document.createElement('canvas')
      this.warmCtx = this.warmCanvas.getContext('2d', { alpha: true })
    }
    const wctx = this.warmCtx
    if (!wctx) return
    if (this.warmCanvas.width !== w || this.warmCanvas.height !== h) {
      this.warmCanvas.width = w
      this.warmCanvas.height = h
    }
    const { clip, kind, id } = best
    const length = Math.max(1, clipDurationFrames(clip))
    // 入场第一帧、中段、出场段各画一次：三个阶段往往用到不同的字形 / 图层 / 着色器
    for (const local of [0, Math.floor(length / 2), Math.max(0, length - Math.round(fps * 0.25))]) {
      wctx.setTransform(1, 0, 0, 1, 0, 0)
      wctx.clearRect(0, 0, w, h)
      try {
        if (kind === 'motion') {
          const params = { ...resolveClipParams(clip, clip.motion?.params, local), __clipSec: length / fps }
          drawMotionAsset(wctx, id, local / length, w, h, undefined, params, 1)
        } else {
          const params = { ...resolveClipParams(clip, clip.sticker?.params, local), __clipSec: length / fps }
          drawStickerAsset(wctx, id, local / length, w, h, params, 1)
        }
      } catch {
        // 预热失败无所谓，真正绘制时会照常报错
      }
    }
    previewLog.count('overlay.warmed')
    void createImageBitmap(this.warmCanvas)
      .then((bitmap) => bitmap.close())
      .catch(() => undefined)
      .finally(() => this.scheduleOverlayWarm())
  }

  private assetById(assetId: string): Project['assets'][number] | undefined {
    if (this.assetIndexProject !== this.project) {
      this.assetIndexProject = this.project
      this.assetIndex = new Map(this.project.assets.map((asset) => [asset.id, asset]))
    }
    return this.assetIndex.get(assetId)
  }

  /**
   * 一条字幕的跨句上下文：同一条轨上紧挨着的前几句（文字、关键词、间隔）和下一句的间隔。
   * 工程一换整张表重建（改字、挪位置、删句子立刻生效）；同一工程里逐帧查是 O(1)。
   */
  private captionContextOf(clip: Clip): Record<string, unknown> {
    if (this.captionIndexProject !== this.project || this.captionIndexTimeline !== this.timelineId) {
      this.captionIndexProject = this.project
      this.captionIndexTimeline = this.timelineId
      const fps = Math.max(1, this.project.fps)
      const byTrack = new Map<string, Array<{ clip: Clip; text: string; key: string }>>()
      for (const entry of getTimeline(this.project, this.timelineId).clips) {
        const asset = this.assetById(entry.assetId)
        if (!asset || !isCaptionAsset(asset.path)) continue
        const key = entry.subtitle?.params?.keyword
        const list = byTrack.get(entry.trackId) ?? []
        list.push({ clip: entry, text: asset.name, key: typeof key === 'string' ? key.trim() : '' })
        byTrack.set(entry.trackId, list)
      }
      const index = new Map<string, Record<string, unknown>>()
      for (const list of byTrack.values()) {
        list.sort((a, b) => a.clip.startFrame - b.clip.startFrame)
        list.forEach((cur, i) => {
          const prev = list[i - 1]
          const next = list[i + 1]
          const before = list.slice(Math.max(0, i - 4), i)
          const out: Record<string, unknown> = {
            __nextGap: next ? Math.max(0, next.clip.startFrame - clipEndFrame(cur.clip)) / fps : 99
          }
          if (prev) {
            out.__prevText = prev.text
            out.__prevKey = prev.key
            out.__prevGap = Math.max(0, cur.clip.startFrame - clipEndFrame(prev.clip)) / fps
            // 只收「接着说」的那一串：中间断开超过阈值的更早句子不算上文
            const chain: typeof before = []
            for (let j = before.length - 1; j >= 0; j -= 1) {
              const after = j + 1 < before.length ? before[j + 1] : cur
              if ((after.clip.startFrame - clipEndFrame(before[j].clip)) / fps > Math.max(CONTEXT_GAP_SEC, 2.5)) break
              chain.unshift(before[j])
            }
            out.__prevTexts = chain.map((entry) => entry.text)
            out.__prevKeys = chain.map((entry) => entry.key)
          }
          index.set(cur.clip.id, out)
        })
      }
      this.captionIndex = index
    }
    return this.captionIndex.get(clip.id) ?? {}
  }

  private onDecoderSeeked = (el: HTMLVideoElement): void => {
    previewLog.stats.seeksCompleted += 1
    previewLog.log('seek', 'info', 'seeked', {
      t: Number(el.currentTime.toFixed(3)),
      rs: el.readyState,
      queued: this.seekQueuedSec,
      role: el === this.front ? 'front' : 'back',
      // 从发起到完成的实耗。长 GOP 高分辨率源上这个值能到 500~1200ms，
      // 是「拖动不跟手」的直接量化指标；代理素材要压的就是它。
      ms: this.seekStartedAt ? Math.round(performance.now() - this.seekStartedAt) : undefined
    })
    if (this.clock.playing) {
      if (el === this.front && this.seekQueuedSec != null && !this.front.seeking) {
        const next = this.seekQueuedSec
        this.seekQueuedSec = null
        this.issueSeek(next, 'queued')
      }
      return
    }
    // 导出时同理：不做游离重绘，也不走后台解码器提升（settleSources 会自己把源等到位）
    if (this.exporting) {
      if (this.seekQueuedSec != null && !this.front.seeking) {
        const next = this.seekQueuedSec
        this.seekQueuedSec = null
        this.issueSeek(next, 'queued')
      }
      return
    }
    if (el === this.back) {
      const gen = Number(el.dataset.seekGen ?? '0')
      if (gen && gen !== this.backSeekGen) return
      this.promoteBack('seeked')
      return
    }
    void this.drawFrame(this.clock.frame, { preview: true, skipSeek: true, presentOnly: true })
    if (this.seekQueuedSec != null) {
      const next = this.seekQueuedSec
      this.seekQueuedSec = null
      this.issueSeek(next, 'queued')
    }
  }

  private onAnySeeked = (event: Event): void => {
    this.onDecoderSeeked(event.currentTarget as HTMLVideoElement)
  }

  /**
   * 源刚加载出第一帧数据时补画一次。
   *
   * 为什么非有不可（这是「刚打开工程时拖播放头不出画面」的直接成因）：
   *
   * 拖动路径上第一次碰到某个视频文件时，`drawFrame` 会设 `front.src` + `load()`，
   * 然后停在 `await waitForMedia(front)` —— 非播放态的预算是 10 秒。这段时间里
   * 拖动泵被 `scrubDrawInFlight` 闸门拦着（那是它该做的：同时只允许一次 draw 在飞），
   * 所以**一帧都画不出来**。而那次卡住的 draw 回来时往往已经被 token 检查作废了。
   *
   * 于是「源终于好了」这件事在 front 这一路上没有任何人接：`seeked` 不会来
   * （load 都没完成，seek 无从发生），泵的续帧条件只看播放头有没有再动，
   * 手一停就彻底停。用户看到的就是拖动毫无反应、一按播放画面立刻出来
   * （播放时时钟每帧都调 drawFrame，那时源已经好了）。
   *
   * 备用解码器 `extraVideos` 一直是挂了 `loadeddata` 的（见 `extraVideo()`），
   * front/back 却只挂了 `seeked` —— 这个不对称就是缺口。
   *
   * 这里刻意**不传 `skipSeek`**：loadeddata 时 `currentTime` 还是 0，直接呈现会画出
   * 片段开头那一帧。让 drawFrame 正常发 seek，seek 完成后 `onDecoderSeeked` 会再补一次呈现。
   */
  private onAnyLoaded = (event: Event): void => {
    const el = event.currentTarget as HTMLVideoElement
    // back 的晋升由 promoteBack 管，这里只管当前在用的那一路
    if (el !== this.front) return
    // 播放中时钟每帧都会画，导出有 settleSources 自己等，都不需要这条补画
    if (this.clock.playing || this.exporting) return
    previewLog.log('media', 'debug', 'loadeddata 补画', {
      frame: this.clock.frame,
      readyState: el.readyState
    })
    void this.drawFrame(this.clock.frame, { preview: true })
  }

  constructor(
    canvas: HTMLCanvasElement,
    project: Project,
    toMediaUrl: MediaUrlFactory,
    onFrame: (frame: number) => void,
    onStop?: () => void,
    timelineId?: string,
    /**
     * 复合片段子引擎：只出画面、不接管全局解析器、不混音。
     * `frames` = 借用上层引擎的取帧池（见 ownsFrames）。
     * `tracks` = 只画这几条轨（3D合成按层出图用，见 renderScene3dLayer）。
     * `transparent` = 底不铺色、保持透明（3D合成的一层：没画到的地方要能透出后面的平面）。
     * `audible` = 照样混音出声（3D合成页的输出画面：独立的一个预览，播放时要听得到片段里的声音）。
     *   全局卡点解析器照样不接管 —— 那归剪辑页的主预览。
     */
    nested?: { depth: number; frames?: FrameSourcePool; tracks?: ReadonlySet<string>; transparent?: boolean; audible?: boolean; liveReview?: boolean }
  ) {
    this.canvas = canvas
    registerGsDesigns(project)
    this.project = project
    retainEffectHosts(this.engineId, project)
    this.timelineId = timelineId
    this.toMediaUrl = toMediaUrl
    // 3D合成的模型、纹理图片也走同一个地址工厂（kb-media）
    setScene3dMediaUrl(toMediaUrl)
    // These painters read image pixels and quantize them into a small palette.
    // Converting a decoded frame through a GPU surface first can change edge
    // colors after a readback and make identical frames differ across seeks.
    this.frames = nested?.frames ?? new FrameSourcePool(FRAME_CACHE_BYTES,
      needsReadback(project))
    this.ownsFrames = !nested?.frames
    this.onlyTracks = nested?.tracks ?? null
    this.transparentBg = Boolean(nested?.transparent)
    this.liveReview = !!nested?.liveReview
    if (nested) {
      this.silent = !nested.audible
      this.depth = nested.depth
    } else {
      // 全局卡点解析器只能由最外层引擎接管，否则子引擎会把主预览的拍点顶掉
      setMaskBeatsResolver((clipId, params, durationSec) => this.computeMaskBeats(clipId, params, durationSec))
    }
    this.front = createPreviewVideo()
    this.back = createPreviewVideo()
    this.front.muted = true
    this.front.volume = 0
    this.front.addEventListener('seeked', this.onAnySeeked)
    this.back.addEventListener('seeked', this.onAnySeeked)
    // loadeddata 是「源第一次可用」的唯一信号，缺了它拖动路径上的首次建源就没人补画
    this.front.addEventListener('loadeddata', this.onAnyLoaded)
    this.back.addEventListener('loadeddata', this.onAnyLoaded)
    this.clock = new PreviewClock(
      project.fps,
      (frame) => {
        onFrame(frame)
        this.onClockFrame(frame)
      },
      () => {
        this.pauseMedia()
        this.afterPlaybackStop()
        onStop?.()
      }
    )
    this.clock.setMaxFrame(getTimelineDurationFrames(project, this.timelineId))
    this.resize()
    this.primeMediaFacts()
    /**
     * 建引擎时工程里已经有效果了（工程先开、预览页签后挂上；StrictMode 重建；换布局重挂）：
     * 紧接着的 setProject 拿的是同一份工程（sameProject），不会触发预编译 ——
     * 不在这里排上，第一次拖到效果段就要现编着色器（实测拖播放头一下卡 200~500ms）。
     * 导出 / 合成帧取图 / 复合片段子引擎是 silent 的，scheduleGlWarm 自己会跳过。
     */
    this.scheduleGlWarm()
  }

  /**
   * 时钟每推进一帧调一次。
   *
   * 播放中**同时只允许一次合成在飞**，跑完发现播放头又走了就直接画最新的那一帧。
   *
   * 原来是每一帧都 `void drawFrame(frame)`：`drawFrame` 的结构是「先 await 取帧、再查 token、
   * token 变了就 return」，所以只要某一帧的取帧超过一个帧间隔（剪切点上要 seek、换素材要重开
   * 解码器、多层同时未命中），下一帧就会把它顶掉，而下一帧又被再下一帧顶掉 —— 一帧都画不出来，
   * 直到解码恰好追上。实测原始 4K 素材的跳剪（同一条素材剪成很多段）每个剪切点停 0.3~0.5 秒，
   * 95 次合成里 72 次被顶掉作废。拖动早就有同样的闸门（pumpScrubDraw），播放没有。
   *
   * 有了闸门，最坏情况是「画面晚一两帧」而不是「画面不动」；配合预读，剪切点之后的帧在播到之前
   * 就已经在缓存里，正常情况下每一帧都是同步命中。
   */
  private onClockFrame(frame: number): void {
    if (!this.clock.playing) {
      void this.drawFrame(frame)
      return
    }
    this.planReadAhead(frame)
    this.scheduleOverlayWarm()
    this.playWanted = frame
    if (this.playDrawBusy) {
      if (performance.now() - this.playDrawSince < PLAY_DRAW_STUCK_MS) {
        previewLog.count('play.coalesced')
        return
      }
      // 在飞的那次卡住了：另起一次（旧的回来时 token 已经不对，会自己作废）
      previewLog.count('play.stuckRestart')
      previewLog.warnOnce('play-stuck', 'draw', '播放中有一次合成超过 1.5 秒没回来，已另起一次', {
        帧: frame,
        说明: '多半是某个素材的取帧卡住了（文件被占用 / 解码器异常），看取帧统计里的排队与 seek'
      })
    }
    this.playDrawBusy = true
    this.runPlaybackDraw(frame)
  }

  private runPlaybackDraw(target: number): void {
    this.playDrawSince = performance.now()
    const mine = ++this.playDrawSeq
    void this.drawFrame(target).finally(() => {
      // 卡住后被另起的那一次接管了：这一次的收尾不归它管
      if (mine !== this.playDrawSeq) return
      if (this.clock.playing && this.playWanted !== target) {
        previewLog.count('play.chased')
        this.runPlaybackDraw(this.playWanted)
        return
      }
      this.playDrawBusy = false
      if (!this.clock.playing) this.settleAfterPlayback()
    })
  }

  /** 播放停了：停止预读；画面如果没停在播放头上（闸门合并掉了最后几帧），补画精确的那一帧。 */
  private afterPlaybackStop(): void {
    // 预读计划归池子的主人管：子引擎被销毁时（时钟随之停）不能把上层正在用的计划清掉
    if (this.ownsFrames) this.frames.setReadAhead([], this.frameWantSize(), this.project.fps)
    this.readAheadFrom = -1
    this.readAheadFrames = []
    if (!this.playDrawBusy) this.settleAfterPlayback()
  }

  private settleAfterPlayback(): void {
    if (this.exporting || this.clock.playing) return
    if (!this.refineLipsOnPause && this.lastPaintedFrame === this.clock.frame) return
    this.refineLipsOnPause = false
    void this.drawFrame(this.clock.frame)
  }

  /**
   * 播放中的预读计划：接下来 READ_AHEAD_FRAMES 帧里每一层、转场两侧要用的 (文件, 源时间)，
   * 按时间线顺序交给取帧池。取帧池在读取器空闲时按顺序往前解。
   *
   * 预读也顺带「探测」：还没探测过的素材在 `pullable` 里被点火，等播到它时已经能走新解码器。
   */
  private planReadAhead(frame: number): void {
    if (this.exporting || !this.ownsFrames) return
    if (this.readAheadProject !== this.project) {
      this.readAheadProject = this.project
      this.readAheadFrames = []
      this.readAheadFrom = -1
    }
    if (this.readAheadFrom >= 0 && frame >= this.readAheadFrom && frame < this.readAheadFrom + READ_AHEAD_REFRESH) {
      return
    }
    this.readAheadFrom = frame
    const fps = Math.max(1, this.project.fps)
    const timeline = getTimeline(this.project, this.timelineId)
    const end = getTimelineDurationFrames(this.project, this.timelineId)
    // 窗口外（已经播过 / 跳走了）的丢掉，只给新进窗口的帧解析图层
    this.readAheadFrames = this.readAheadFrames.filter((entry) => entry.at > frame && entry.at <= frame + READ_AHEAD_FRAMES)
    const known = new Set(this.readAheadFrames.map((entry) => entry.at))
    let soloVideo: boolean | null = null
    let soloSubtitle = false
    let trackIndex: Map<string, number> | null = null
    let attached: ReturnType<typeof listAttachedTransitions> | null = null
    for (let at = frame + 1; at <= frame + READ_AHEAD_FRAMES && at < end; at += 1) {
      if (known.has(at)) continue
      if (soloVideo === null) {
        soloVideo = videoSoloActive(timeline.tracks)
        soloSubtitle = subtitleSoloActive(timeline.tracks)
        trackIndex = new Map(timeline.tracks.map((track, index) => [track.id, index]))
        attached = listAttachedTransitions(timeline.clips, this.project.assets, fps)
      }
      const items: ReadAheadItem[] = []
      for (const item of this.stackAtFrame(timeline.tracks, at, soloVideo, soloSubtitle, trackIndex!)) {
        if (!this.pullable(item.asset)) continue
        items.push({ url: this.sourceUrlOf(item.asset), seconds: item.sourceTimeSec, stream: item.clip.id })
      }
      for (const entry of attached!) {
        if (!entry.plan) continue
        const sides = this.retimePair(pairFromPlan(entry.plan, at, fps), at)
        if (!sides) continue
        for (const side of [sides.out, sides.inn]) {
          if (!side || !this.pullable(side.asset)) continue
          if (items.some((item) => item.stream === side.clip.id)) continue
          items.push({ url: this.sourceUrlOf(side.asset), seconds: side.sourceTimeSec, stream: side.clip.id })
        }
      }
      markConcurrent(items)
      this.readAheadFrames.push({ at, items })
    }
    this.readAheadFrames.sort((a, b) => a.at - b.at)
    const plan: ReadAheadItem[] = []
    for (const entry of this.readAheadFrames) plan.push(...entry.items)
    plan.push(...this.warmTransitionSides(frame, attached ?? listAttachedTransitions(timeline.clips, this.project.assets, fps), fps))
    this.frames.setReadAhead(plan, this.frameWantSize(), fps)
  }

  /**
   * 预热：READ_AHEAD_FRAMES 之外、WARM_AHEAD_FRAMES 之内就要开始的转场，如果两侧是**同一个文件**，
   * 先把入场侧窗口第一帧解出来。
   *
   * 同一个文件的两侧要两个读取器（见 pool 的 STREAM_HOLD_MS），入场侧那个要从关键帧重开 ——
   * 原始长 GOP 素材这一下 400~800ms，比常规预读的 0.8 秒窗口还长，等窗口滑到转场再开就来不及了，
   * 转场头几帧必然卡。提前 2.5 秒在后台开好，播到时就是顺序前滚。
   * 两侧是不同文件时用不着：各自的读取器本来就各管各的。
   */
  private warmTransitionSides(frame: number, attached: AttachedTransition[], fps: number): ReadAheadItem[] {
    const out: ReadAheadItem[] = []
    for (const entry of attached) {
      const plan = entry.plan
      if (!plan?.out || !plan.inn) continue
      const start = plan.window.startFrame
      if (start <= frame + READ_AHEAD_FRAMES || start > frame + WARM_AHEAD_FRAMES) continue
      if (!this.pullable(plan.out.asset) || !this.pullable(plan.inn.asset)) continue
      const url = this.sourceUrlOf(plan.inn.asset)
      if (url !== this.sourceUrlOf(plan.out.asset)) continue
      const sides = this.retimePair(pairFromPlan(plan, start, fps), start)
      if (!sides?.inn) continue
      out.push({ url, seconds: sides.inn.sourceTimeSec, stream: plan.inn.clip.id, concurrent: true, warm: true })
    }
    return out
  }

  /**
   * 转场两侧的源时间按**片段自己的**变速 / 倒放来算。
   *
   * `pairFromPlan` 只知道 1 倍速：`源帧 = inFrame + (帧 - startFrame)`。而变速 / 倒放是挂在片段上方的
   * 效果片段（fx-speed / fx-reverse），由 composition-graph 在解析图层时套上去 —— 片段**在范围内**
   * 那几帧走的是图层那套（取帧时按片段 id 去重，图层先到），**越过剪切点**借余量的那几帧却走 1 倍速。
   * 于是变速片段过转场时，画面在剪切点上前后跳一截；倒放片段的余量甚至朝反方向取。
   *
   * 做法：片段范围内直接用图层算出的源时间；范围外从最近的那个边界帧按边界上的速度 / 方向线性外推
   * （余量里没有效果片段可言，延续边界上的状态是唯一连续的选择）。没有变速 / 倒放时原样返回。
   */
  private retimePair(pair: TransitionPair | null, frame: number): TransitionPair | null {
    if (!pair) return pair
    const out = pair.out ? this.retimeSide(pair.out, frame) : null
    const inn = pair.inn ? this.retimeSide(pair.inn, frame) : null
    if (out === pair.out && inn === pair.inn) return pair
    return { ...pair, out, inn }
  }

  private retimeSide(side: TransitionSide, frame: number): TransitionSide {
    const clip = side.clip
    if (isStillAsset(side.asset.kind) || isCompoundAsset(side.asset.kind)) return side
    const end = clipEndFrame(clip)
    const edge = frame < clip.startFrame ? clip.startFrame : frame >= end ? end - 1 : frame
    const layer = this.layerOfClipAt(clip.id, edge)
    if (!layer) return side
    const retimed = Math.abs(layer.speedRate - 1) > 1e-3 || layer.reverse
    if (!retimed) return side
    const fps = Math.max(1, this.project.fps)
    const dir = layer.reverse ? -1 : 1
    const want = layer.sourceTimeSec + (dir * layer.speedRate * (frame - edge)) / fps
    const lastSec = Math.max(0, (side.asset.durationFrames > 0 ? side.asset.durationFrames - 1 : side.asset.durationSec * fps - 1) / fps)
    const used = Math.min(lastSec, Math.max(0, want))
    return { ...side, sourceTimeSec: used, stalled: side.stalled || Math.abs(used - want) > 1e-6 }
  }

  /** 某个片段在某一帧解析出来的图层（只缓存最近几次：转场窗口里同一帧会被问好几遍）。 */
  private layerOfClipAt(clipId: string, frame: number): ReturnType<typeof getLayersAtFrame>[number] | null {
    const key = `${frame}`
    let layers = this.layerMemo.get(key)
    if (!layers || this.layerMemoProject !== this.project) {
      if (this.layerMemoProject !== this.project) {
        this.layerMemo.clear()
        this.layerMemoProject = this.project
      }
      layers = getLayersAtFrame(this.project, frame, this.timelineId)
      if (this.layerMemo.size > 64) this.layerMemo.clear()
      this.layerMemo.set(key, layers)
    }
    return layers.find((item) => item.clip.id === clipId) ?? null
  }

  /**
   * 后台把工程里的视频素材先探测一遍（取帧池一次探测两个），
   * 并关掉取帧池里不再属于这份工程 / 这个取源口径的读取器（见 FrameSourcePool.retainOnly）。
   * 子引擎借用的是上层的池子，由上层统一探测。
   */
  private primeMediaFacts(): void {
    if (!this.ownsFrames) return
    const urls: string[] = []
    for (const asset of this.project.assets) {
      if (asset.kind !== 'video' || !asset.path || asset.path.startsWith('kb-')) continue
      urls.push(this.sourceUrlOf(asset))
    }
    this.frames.retainOnly(new Set(urls))
    if (urls.length) this.frames.prime(urls)
  }

  /**
   * 这一层画面该从哪个文件取。
   *
   * 预览走代理（低分辨率，为了拖动跟手）；导出一律走原始文件。
   * 收口成一个方法是因为取源点有十一处（顶层画面、叠加层、转场两侧、静帧、
   * 分屏格子、混音声轨…），漏改任何一处都会让成品里那一部分偷偷降级到代理画质。
   */
  private sourceUrlOf(asset: { path: string; proxyPath?: string; alpha?: boolean; durationSec?: number }): string {
    // 带透明通道的素材（透明 MG 场景、抠像结果）永远解原文件：代理是 H.264，透明一转就没了
    const wantOriginal = this.useOriginalSources || this.exporting || asset.alpha === true || !this.preferProxies
    if (wantOriginal || !asset.proxyPath) return this.toMediaUrl(asset.path)
    const proxyUrl = this.toMediaUrl(asset.proxyPath)
    return this.badProxy(proxyUrl, asset) ? this.toMediaUrl(asset.path) : proxyUrl
  }

  /**
   * 代理是坏的就不用它，预览改解原文件：探测过了解不开，或者比原素材短了一截（上次转码没转完就被关掉留下的半截文件）。
   * 不拦的话，半截代理放到它结束的地方以后，取帧池按帧数把后面的请求都夹到最后一帧，
   * 节目预览播放头在走、画面一直停着（2026-12-11 排查「预览时间线是静帧」时加）。代理还没探测过时照常先用它。
   */
  private badProxy(proxyUrl: string, asset: { path: string; durationSec?: number }): boolean {
    if (this.frames.openFailed(proxyUrl)) {
      previewLog.warnOnce(`bad-proxy:${proxyUrl}`, 'media', '代理文件打不开（多半是上次转码没转完），这个素材预览改解原文件', {
        素材: asset.path,
        怎么消除: '设置 → 代理素材里清掉代理重新生成（下次打开工程时也会自动重转）'
      })
      return true
    }
    const facts = this.frames.knownFacts(proxyUrl)
    if (!facts) return false
    const want = Number(asset.durationSec) || 0
    const short = want > 0 && facts.durationSec > 0 && facts.durationSec < want - Math.max(1, want * 0.02)
    if (!facts.decodable || short) {
      previewLog.warnOnce(`bad-proxy:${proxyUrl}`, 'media', '代理文件不完整，这个素材预览改解原文件', {
        素材: asset.path,
        原因: !facts.decodable ? '代理解不开' : `代理 ${facts.durationSec.toFixed(1)} 秒，原素材 ${want.toFixed(1)} 秒`,
        怎么消除: '设置 → 代理素材里清掉代理重新生成'
      })
      return true
    }
    return false
  }

  /**
   * 预览要不要用代理（设置 → 代理素材 → 启用代理）。
   *
   * 换口径和 `setUseOriginalSources` 一样要作废「当前在放哪个源」的记忆，否则 front 还挂着
   * 旧口径的文件、`currentMediaUrl` 也记着它，下一帧会判定「源没变」继续用旧的画。
   * 取帧池不用清：代理和原文件是两个 url，缓存键天然分开，旧口径的读取器按 LRU 自然回收。
   * 子引擎（复合片段）跟着一起换。
   */
  setPreferProxies(value: boolean): void {
    for (const entry of [...this.compounds.values(), ...this.scene3dInputs.values()]) entry.engine.setPreferProxies(value)
    if (this.preferProxies === value) return
    this.preferProxies = value
    this.currentAssetId = null
    this.currentMediaUrl = ''
    this.loadingSrc = ''
    this.loadingWait = null
    this.pruneExtras(new Set())
    this.readAheadFrames = []
    this.readAheadFrom = -1
    this.primeMediaFacts()
    previewLog.info('media', value ? '预览取源：代理优先' : '预览取源：原始文件（代理已关闭）', {
      说明: value ? '有代理的素材预览解代理，导出仍读原始文件' : '代理关闭后已生成的代理也不再用于预览'
    })
    if (!this.clock.playing && !this.exporting && !this.silent) {
      void this.drawFrame(this.clock.frame, { preview: true })
    }
  }

  /** 当前取源口径，导出自检要把它写进日志作为凭据。 */
  get usesOriginalSources(): boolean {
    return this.useOriginalSources || this.exporting
  }

  /**
   * 这个素材能不能走新解码器（按帧号取帧）。
   *
   * **同步**判定，因为整个取源链路都是同步的。素材第一次出现时探测还没完成，
   * 这里返回 false，那一帧退回 `<video>`；探测完成后（通常几十毫秒）就永久走新路。
   * 探测顺手在这里点火 —— 放在取源点上比另起一个预热流程简单，而且天然只探测真正用到的素材。
   *
   * 返回 false 的三种情况都必须继续支持 `<video>`：还没探测完、编解码不支持
   * （HEVC / 某些 ProRes）、容器坏了。
   */
  private pullable(asset: { kind: string; path: string; proxyPath?: string }): boolean {
    // 静帧、复合片段、效果/贴纸/动效这些层压根没有「素材帧」可取
    if (isStillAsset(asset.kind) || isCompoundAsset(asset.kind)) return false
    if (isEffectAsset(asset.kind) || isTransitionAsset(asset.kind)) return false
    if (asset.kind === 'motion' || asset.kind === 'sticker') return false
    const url = this.sourceUrlOf(asset)
    // 新解码器解这个文件报过错（探测说能解、真解起来出错，2026-12-12 Video 9 复现）：以后都走 <video>
    if (this.pullBroken.has(url)) return false
    const known = this.frames.knownFacts(url)
    if (known) return known.decodable
    // 还没探测过：点火，不等。这一帧先走 <video>
    void this.frames.facts(url).catch(() => null)
    return false
  }

  /** 这一帧这个片段解好的画面（同步）。没有就是 null —— 调用方据此决定退回 `<video>` 还是保留上一帧。 */
  /**
   * 新解码器解出错的文件（url）。探测只看编解码器和容器，有的文件探测能过、真解码时报 EncodingError。
   * 主画面那层有 <video> 兜底看不出来；被效果收进素材位 / 当原画用的那层（抠像三明治下面的原画）没有兜底，整块就空了
   * （人像排版 风格29–33、叙事排版 抠像后背景全黑）。记下来以后这个文件改走 <video>。
   */
  private readonly pullBroken = new Set<string>()

  private pickPulled(clipId: string): CachedFrame | null {
    return this.pulled.get(clipId) ?? null
  }

  /**
   * 某层这一帧的画面源（分屏格子、素材位共用）：新解码器 → 复合片段子画布 → 顶层 front → 静帧 → 叠加层解码器。
   * 取不到、或者还没有尺寸就是 null。
   */
  private layerSourceOf(
    item: { clip: Clip; asset: { kind: string; path: string; proxyPath?: string; alpha?: boolean } },
    topVideo: { clip: Clip } | null,
    compoundFrames: Map<string, HTMLCanvasElement>,
    frontReady: boolean
  ): MotionPicture | null {
    const decoded = this.pickPulled(item.clip.id)
    if (decoded) return { image: decoded.image, width: decoded.width, height: decoded.height }
    const source: CanvasImageSource | null = isCompoundAsset(item.asset.kind)
      ? compoundFrames.get(item.clip.id) ?? null
      : topVideo && item.clip.id === topVideo.clip.id
        ? frontReady
          ? this.front
          : this.extraVideos.get(item.clip.id) ?? null
        : isStillAsset(item.asset.kind)
          ? this.stills.get(this.sourceUrlOf(item.asset)) ?? null
          : this.extraVideos.get(item.clip.id) ?? null
    const width = sourcePixelWidth(source)
    const height = sourcePixelHeight(source)
    return source && width > 0 && height > 0 ? { image: source, width, height } : null
  }

  /**
   * 动效自己要画的素材画面（聊天里的视频 / 图片消息，见 MotionAssetDef.media）：这一帧要哪些素材的哪一秒。
   *
   * 这些素材片段本身不在图层栈里（早就播完了、被隐藏了，或者压根不在这条轨上），
   * 普通取帧路径不会碰它们；这里替动效把请求收上来，和图层一起取：
   * 图片走静帧缓存（stillPending），视频走新解码器（pullFrames）或 `<video>` 兜底（extraWanted），
   * 导出的准备遍会等它们全部到位。合成前按 key 挂进 livePictures。
   */
  private motionMediaAt(stack: StackLayer[], frame: number): MotionMediaPull[] {
    const out: MotionMediaPull[] = []
    const fps = Math.max(1, this.project.fps)
    for (const item of stack) {
      if (item.asset.kind !== 'motion') continue
      const id = motionIdFromPath(item.asset.path)
      const graphic = item.asset.graphic
      if (graphic?.inputAssetId) {
        const asset = this.project.assets.find(a => a.id === graphic.inputAssetId)
        if (asset && (asset.kind === 'image' || asset.kind === 'video')) {
          const local = frame - item.clip.startFrame
          const speed = Number(resolveClipParams(item.clip, item.clip.motion?.params, local).speed ?? 1)
          const seconds = (graphic.inputStart ?? 0) + (local + item.clip.inFrame) * speed / fps
          const sec = Math.max(0, Math.min(seconds, asset.durationSec - 1/fps))
          const key = 'graphics:' + item.clip.id
          out.push({ id:key, key, asset, sec, hold:sec!==seconds })
        }
        continue
      }
      const def = id ? motionAssetById(id) : undefined
      if (!def?.media) continue
      const length = item.clip.element?.totalFrames ?? Math.max(1, clipDurationFrames(item.clip))
      const local = frame - item.clip.startFrame
      const params = mergeMotionParams(def, { ...resolveClipParams(item.clip, item.clip.motion?.params, local), __clipSec: length / fps })
      let wants: MotionMediaRequest[] = []
      try {
        wants = def.media(elementPlaybackFrame(item.clip, local) / length, this.canvas.width, this.canvas.height, params)
      } catch (error) {
        previewLog.warnOnce(`motion-media:${def.id}`, 'motion', '动效声明要画的素材画面时出错，这一帧不取', {
          id: def.id,
          detail: error instanceof Error ? error.message : String(error)
        })
        continue
      }
      for (const want of wants.slice(0, MOTION_MEDIA_MAX)) {
        const asset = this.project.assets.find((a) => a.id === want.assetId)
        if (!asset || (asset.kind !== 'video' && asset.kind !== 'image') || !Number.isFinite(want.sec)) continue
        out.push({ id: `${item.clip.id}~${want.key}`, key: want.key, asset, sec: Math.max(0, want.sec), hold: Boolean(want.hold) })
      }
    }
    return out
  }

  /** 静帧还没解就先解，解好了补画一帧。导出的准备遍调到这里，settleSources 就会等它（stillPending） */
  private warmStill(src: string): void {
    if (this.stills.has(src) || this.stillPending.has(src)) return
    void this.loadStill(src).then((loaded) => {
      if (loaded) void this.drawFrame(this.clock.frame, { preview: true, skipSeek: true, presentOnly: true })
    })
  }

  /** 包装片段（效果 / 动效 / 贴纸）的 image 参数，按定义顺序。分屏不算：它自己收所有重叠画面 */
  private imageParamsOf(item: {
    clip: Clip
    asset: { kind: string; path: string }
  }): { field: 'effect' | 'motion' | 'sticker'; id: string; specs: MotionParamDef[] } | null {
    const kind = item.asset.kind
    if (kind === 'effect') {
      const id = item.clip.effect?.id ?? effectIdFromPath(item.asset.path)
      const def = id && !isSplitEffect(id) ? effectAssetById(id) : undefined
      return id && def ? { field: 'effect', id, specs: imageSpecsOf(def, () => def.params) } : null
    }
    if (kind === 'motion') {
      const id = motionIdFromPath(item.asset.path)
      const def = id ? motionAssetById(id) : undefined
      if (!id || !def) return null
      const specs = imageSpecsOf(def, () => motionControls(def))
      if (/^e19-(show|film)-/.test(id)) {
        // 切回单路回放、阅读或街景时，被收起的素材位不能占用相邻的独立画面。
        const values = { treatment: 'classic', ...item.clip.motion?.params }
        return { field: 'motion', id, specs: specs.filter(spec => paramApplies(spec, values)) }
      }
      return { field: 'motion', id, specs }
    }
    if (kind === 'sticker') {
      const id = item.clip.sticker?.id ?? stickerIdFromPath(item.asset.path)
      const def = id ? stickerAssetById(id) : undefined
      return id && def ? { field: 'sticker', id, specs: imageSpecsOf(def, () => def.params) } : null
    }
    return null
  }

  /** 这个文件读完补画一帧：同一个文件只挂一次（见 warmRedrawPaths） */
  private redrawWhenLoaded(key: string, job: Promise<boolean>): void {
    if (this.warmRedrawPaths.has(key)) return
    this.warmRedrawPaths.add(key)
    void job.then(
      (ok) => {
        this.warmRedrawPaths.delete(key)
        if (ok) this.queueWarmRedraw()
      },
      () => this.warmRedrawPaths.delete(key)
    )
  }

  /** 同一拍里读完好几个文件只补画一次 */
  private queueWarmRedraw(): void {
    if (this.warmRedrawQueued || this.released) return
    this.warmRedrawQueued = true
    setTimeout(() => {
      this.warmRedrawQueued = false
      if (this.released) return
      void this.drawFrame(this.clock.frame, { preview: true, skipSeek: true, presentOnly: true })
    }, 0)
  }

  /**
   * 素材位：带 image 参数的效果 / 动效 / 贴纸从轨道上收素材（规则见 composition-graph 的 `materialClipsFor`）。
   *
   * 空着的素材位写上 `materialToken(片段 id)`，合成前由 `setLivePictures` 换成那段片段这一帧的画面；
   * 收进去的素材片段打上 consumedBy，合成时不再单独铺满画面（声音照常）。
   * 图片素材（片段已经结束也照用）和参数里直接写的图片路径都在这里先解码 ——
   * 导出的准备遍就把它们排进了 stillPending。`warm = false`（自检）只算结构，不碰解码。
   */
  private fillMaterialSlots(stack: ResolvedLayer[], warm = true, frame?: number): {
    stack: StackLayer[]
    picks: Map<string, MaterialPick>
    paths: Set<string>
  } {
    const picks = new Map<string, MaterialPick>()
    const paths = new Set<string>()
    const consumers = new Map<string, string[]>()
    let e11Alpha: Set<string> | undefined
    const fps = Math.max(1, this.project.fps)
    const filled = stack.map((item, index): StackLayer => {
      // 自定义抠像跟踪过主体：逐帧遮罩文件先读起来（导出的准备遍在这里排进 rotoPending，settleSources 会等）
      if (warm && item.asset.kind === 'effect' && item.clip.effect?.id === 'fx-eb2-s1' && item.clip.effect.params?.posterMode === true) {
        const path = String(item.clip.effect.params.__posterRoto ?? '')
        if (path) {
          const job = warmRoto(path, this.toMediaUrl)
          if (job) this.redrawWhenLoaded('roto:' + path, job)
        }
      }
      if (warm && item.asset.kind === 'effect' && item.clip.effect?.id === 'fx-brush-matte') {
        const roto = parseRotoRef((item.clip.effect.params as MotionValues | undefined)?.roto)
        if (roto) {
          const job = warmRoto(roto.f, this.toMediaUrl)
          if (job) this.redrawWhenLoaded(`roto:${roto.f}`, job)
        }
      }
      // 逐帧遮罩（人物显隐等）：同样先把遮罩文件读起来
      if (warm && item.asset.kind === 'effect' && item.clip.effect?.id === ROTO_MASK_ID) {
        for (const path of rotoMaskPaths(item.clip.effect.params as MotionValues | undefined)) {
          const job = warmRoto(path, this.toMediaUrl)
          if (job) this.redrawWhenLoaded(`roto:${path}`, job)
        }
      }
      // 要五官点的效果（美颜 / 变形 / 人脸贴纸 / 多人打码 / 跟脸构图）识别过五官：逐帧点文件先读起来
      // （导出的准备遍在这里排进 faceMeshPending）
      if (warm && item.asset.kind === 'effect' && FACE_MESH_IDS.has(item.clip.effect?.id ?? '')) {
        const fx = item.clip.effect
        const refs = parseFaceMeshRefs(fx?.params?.mesh)
        if (fx?.id === LIVE_LIP_ID && frame !== undefined) {
          // 长片可以有数百个块。只加载当前嘴形，优先选时间落在块内的文件，避免交界处提前取到块尾之外。
          const target = stack[effectTargetIndex(stack, index)]
          const t = target?.sourceTimeSec
          const ref = refs.find(r => r.a === target?.asset.id && t >= r.t0 && t <= r.t1)
            ?? faceMeshRefAt(refs, target?.asset.id, t)
          if (ref) {
            const job = warmFaceMesh(ref.f, this.toMediaUrl)
            if (job) this.redrawWhenLoaded(`face:${ref.f}`, job)
          }
          const values = resolveClipParams(item.clip, fx.params, frame - item.clip.startFrame)
          const timeline = getTimeline(this.project, this.timelineId)
          const wait = (key: string, job: Promise<boolean>) => {
            if (this.exporting) this.lipWaits.add(job)
            else this.redrawWhenLoaded(key, job)
          }
          const drive = values.lipMode === 'stream' ? {} : liveLipValues(this.project, timeline, item.clip, frame, ['ai', 'personal', 'transfer', 'hybrid'].includes(String(values.lipMode)) ? { ...values, drive: 'audio' } : values, wait)
          if (target && ref) {
            const lipValues = values.lipMode === 'stream' && this.clock.playing ? { ...values, __streamPlaying: true } : values
            Object.assign(drive, advancedLips(this.project, timeline, item.clip, frame, lipValues, target, ref, refs, wait, this.exporting))
            if (this.clock.playing && !this.exporting && values.lipMode === 'stream' && values.nativePlayback === true)
              this.refineLipsOnPause = true
            if (this.clock.playing && !this.exporting) prefetchLips(this.project, timeline, item.clip, target, refs, frame, values)
          }
          // 只加在这一帧的渲染副本上，工程仍然只保存参数和人脸引用。
          return { ...item, clip: { ...item.clip, effect: { ...fx, params: { ...fx.params, ...drive, mesh: ref ? JSON.stringify([ref]) : '' } } } }
        }
        for (const ref of refs) {
          const job = warmFaceMesh(ref.f, this.toMediaUrl)
          if (job) this.redrawWhenLoaded(`face:${ref.f}`, job)
        }
      }
      // 万物生长：方案里每张照片的深度图先解码（分屏效果不走下面的 image 参数；导出的准备遍在这里排进 stillPending）
      if (warm && item.asset.kind === 'effect' && item.clip.effect?.id === GROW_ID) {
        for (const map of growPlanMaps((item.clip.effect.params as MotionValues | undefined)?.plan)) {
          paths.add(map)
          this.warmStill(this.toMediaUrl(map))
        }
      }
      // 自制动效 / 贴纸的图片图层里直接写了本地图片（动效设计里附的 logo / 产品图）：先解码，导出第一帧就有图
      if (warm && (item.asset.kind === 'motion' || item.asset.kind === 'sticker')) {
        // id 的取法和 imageParamsOf 一致
        const motionId = item.asset.kind === 'motion' ? motionIdFromPath(item.asset.path) : null
        const stickerId = item.asset.kind === 'sticker' ? (item.clip.sticker?.id ?? stickerIdFromPath(item.asset.path)) : null
        const def = motionId ? motionAssetById(motionId) : stickerId ? stickerAssetById(stickerId) : undefined
        for (const path of def?.imagePaths ?? []) {
          paths.add(path)
          this.warmStill(this.toMediaUrl(path))
        }
      }
      // 卡片式口播：实拍纹理底先解码（同上，导出的准备遍会等它；没解好时效果先用程序纸纹顶上）
      if (warm && item.asset.kind === 'effect' && item.clip.effect?.id === TALK_CARD_ID) {
        for (const tex of talkCardImagePaths(item.clip.effect.params as Record<string, unknown> | undefined)) {
          paths.add(tex)
          this.warmStill(this.toMediaUrl(tex))
        }
      }
      // 三维动效 三维天体：天体贴图先解码（同上；没解好时先画渐变球）
      if (warm && item.asset.kind === 'effect' && EB7_IDS.has(item.clip.effect?.id ?? '')) {
        for (const tex of eb7ImagePaths(item.clip.effect?.id ?? '')) {
          paths.add(tex)
          this.warmStill(this.toMediaUrl(tex))
        }
      }
      // 电脑窗口：频道头像图先解码（同上；没解好时先画默认头像）
      if (warm && item.asset.kind === 'effect' && item.clip.effect?.id === PC_WINDOW_ID) {
        for (const pic of pcWindowImagePaths(item.clip.effect.params as Record<string, unknown> | undefined)) {
          paths.add(pic)
          this.warmStill(this.toMediaUrl(pic))
        }
      }
      const desk = item.clip.effect
      if (desk && (desk.id === 'fx-eb6-vows-desk' || desk.id === 'fx-eb6-court-desk')) {
        const clockFrame = frame ?? item.clip.startFrame
        const graph = deskGraph(this.project, getTimeline(this.project, this.timelineId), clockFrame)
        return { ...item, clip: { ...item.clip, effect: { ...desk,
          params: { ...desk.params, __storyDesk: graph, __storyFrame: clockFrame } } } }
      }
      if (hasCardImages(desk?.id)) {
        for (const pic of cardImages(desk?.params?.images)) {
          if (paths.has(pic) || isMaterialToken(pic)) continue
          paths.add(pic)
          if (warm) this.warmStill(this.toMediaUrl(pic))
        }
      }
      const host = this.imageParamsOf(item)
      if (!host?.specs.length) return item
      const payload = item.clip[host.field]
      const stored = (payload?.params ?? {}) as MotionValues
      /**
       * 图片参数的默认值写了路径（插件版式自带的角标图、动效设计里附的 logo 作默认图）：和存进工程的值一样算「已经填了图」——
       * 先解码（画法只认这里解好的静帧和懒加载，导出第一帧要有图），也不再拿时间线素材去填这一位。
       * 内置的图片参数默认值都是空串，不受影响。2026-12-03：插件版式「关键词卡片」的角标图默认值是插件目录里的 pin.png，
       * 原来这里只看工程里存的值，默认值从没解码，画面上一直是占位块。
       */
      const filled: MotionValues = { ...stored }
      for (const spec of host.specs) {
        if (filled[spec.key] === undefined && typeof spec.default === 'string' && spec.default.trim()) filled[spec.key] = spec.default
      }
      for (const spec of host.specs) {
        const path = filled[spec.key]
        if (typeof path !== 'string' || !path.trim() || isMaterialToken(path)) continue
        paths.add(path)
        if (warm) this.warmStill(this.toMediaUrl(path))
      }
      const keys = host.specs.filter(isMaterialSlot).map((spec) => spec.key).filter(key => {
        // 单镜字孔和换卷不收主画面，三窗的两条副机位只按显式绑定取片。
        if (host.id === 'fx-e11-vows' || host.id === 'fx-e11-court' || host.id === 'fx-e11-relay' || host.id.startsWith('fx-e11-ref-') || host.id === 'fx-e11-postcard' || host.id === 'fx-e11-projector' || host.id === 'fx-e11-ribbon' || E11_MASKS.some(s => e11Effect(s.mode) === host.id)) return Boolean(filled[key])
        // 相纸只有第二镜头可自动收片。所有附加角度均显式绑定，空位不能拿走主画面。
        return host.id !== 'fx-e11-contact' || key === 'img' || Boolean(filled[key])
      })
      const candidates = keys.length ? materialClipsFor(this.project, item.clip, this.timelineId) : []
      if ((host.id === 'fx-eb2-s1' && stored.posterMode === true) || (host.id === 'fx-eb1-s1' && stored.splitReading === true) || (host.id === 'fx-eb1-s2' && stored.sceneDepth === true) || (host.id === 'fx-eb1-s3' && typeof stored.materialBlendSec === 'number') || host.id === 'fx-er2-s1' || host.id === 'fx-er2-s3' || host.id === 'fx-er2-s5' || host.id === 'fx-er2-s6' || host.id === 'fx-er2-s7' || host.id === 'fx-er2-s8' || /^fx-er2-s(9|1[0-3])$/.test(host.id) || /^fx-er1-s1[1-5]$/.test(host.id) || host.id === 'fx-er1-px-layout' || host.id.startsWith('fx-er2-wcard-') || host.id.startsWith('fx-e2s-') || host.id.startsWith('fx-e15-') || host.id.startsWith('fx-e19-')) {
        // 面板上的素材位之外，仍把时间线素材收进版式，避免片段单独铺满并盖住 MG。
        // 白卡讲解的独立版式同理：素材轨比配图位多时，多出来的素材不收就会盖在口播上、进了人物窗（2026-12-01 多轨核对复现）。
        const manual = keys.filter((key) => typeof stored[key] === 'string' && String(stored[key]).trim()).length
        while (keys.length < candidates.length + manual) keys.push(`img${keys.length + 1}`)
      }
      const slots = keys.length ? assignMaterialSlots(keys, filled, candidates) : null
      if (!slots?.size) return item
      const patch: MotionValues = {}
      for (const [key, pick] of slots) {
        const token = materialToken(pick.clip.id)
        patch[key] = token
        picks.set(token, pick)
        if (host.id.startsWith('fx-e11-') && stored.treatment && stored.treatment !== 'classic' &&
          pick.asset.alpha && /\.webm$/i.test(pick.asset.path) && pick.asset.nativeFps === fps) {
          e11Alpha ??= new Set()
          e11Alpha.add(pick.clip.id)
        }
        consumers.set(pick.clip.id, [...(consumers.get(pick.clip.id) ?? []), item.clip.id])
        if (warm && pick.asset.kind === 'image') this.warmStill(this.sourceUrlOf(pick.asset))
      }
      // 每段素材的起点（相对效果条，秒）：并列句没填「出现时刻」时，第 N 个词在第 N 段素材出现时冒出来
      if (host.field === 'effect') {
        if (host.id.startsWith('fx-e19-s')) patch.__storyIds = keys.map(key => slots.get(key)?.asset.id ?? '').join(',')
        patch.__materialAt = keys
          .map((key) => {
            const pick = slots.get(key)
            return pick ? ((pick.clip.startFrame - item.clip.startFrame + (item.clip.element ? item.clip.inFrame : 0)) / fps).toFixed(3) : ''
          })
          .join(',')
        // 规整律动：哪几个素材位是 MG 演示（整张放进框，不裁掉字）
        if (host.id === 'fx-er2-s1') patch.__materialMg = keys.map((key) => (slots.get(key)?.asset.mgScene ? '1' : '')).join(',')
      }
      const next = { ...payload, id: payload?.id ?? host.id, params: { ...stored, ...patch } }
      const clip: Clip =
        host.field === 'effect'
          ? { ...item.clip, effect: next }
          : host.field === 'motion'
            ? { ...item.clip, motion: next }
            : { ...item.clip, sticker: next }
      return { ...item, clip }
    })
    const marked = consumers.size
      ? filled.map((item): StackLayer => {
        const by = consumers.get(item.clip.id)
        if (!by) return item
        const sec = item.sourceTimeSec
        // WebM 的透明视频以毫秒记 PTS。30 fps 的第 74 帧写成 2467 ms，
        // 停在 2466.667 ms 时浏览器可能仍显示前一帧。只修正新版精剪
        // 同帧率、整帧取样的透明素材，保留精确的时间线、非整帧变速和音频时码。
        if (e11Alpha?.has(item.clip.id) && Math.abs(sec * fps - Math.round(sec * fps)) < 1e-6) {
          const pts = Math.round(sec * 1000) / 1000
          if (pts > sec) return { ...item, consumedBy: by, sourceTimeSec: pts + .00001 }
        }
        return { ...item, consumedBy: by }
      })
      : filled
    const cut = frame === undefined ? marked : this.cutSubtitles(marked, frame)
    return { stack: this.attachOriginalPlates(cut, picks), picks, paths }
  }

  /**
   * 多层版式 的红版镂空（EB3_SUBCUT_IDS）自己画字幕：字幕要从红版上挖出来，不能浮在上面。
   * 这一帧在场的字幕层（kb-caption）取最上面那条的字和它出现了几秒，写进效果参数 __sub / __subT / __subD；
   * 所有字幕层打上 consumedBy，合成时不再单独画（效果不在场的那几帧字幕照常画）。参数 subs = false 时不收。
   */
  private cutSubtitles(stack: StackLayer[], frame: number): StackLayer[] {
    const hosts: number[] = []
    stack.forEach((item, i) => {
      const effect = item.clip.effect
      if (item.asset.kind !== 'effect' || !effect) return
      // 纸上漫游沿用可编辑的字幕轨。只在选中这个编排时改为 WebGL 纸片拼字。
      const paper = effect.id === 'fx-eb7-arena' && (effect.params as MotionValues | undefined)?.reviewStyle === 'paperRoute'
      if (!paper && !EB3_SUBCUT_IDS.has(effect.id)) return
      if ((effect.params as MotionValues | undefined)?.subs === false) return
      hosts.push(i)
    })
    if (!hosts.length) return stack
    const caps: number[] = []
    stack.forEach((item, i) => {
      if (isStillAsset(item.asset.kind) && isCaptionAsset(item.asset.path) && !item.consumedBy?.length) caps.push(i)
    })
    const fps = Math.max(1, this.project.fps)
    const top = caps.length ? stack[caps[caps.length - 1]] : null
    const patch: MotionValues = top
      ? {
        __sub: top.asset.name,
        __subT: (frame - top.clip.startFrame) / fps,
        __subD: Math.max(1, clipDurationFrames(top.clip)) / fps
      }
      : { __sub: '', __subT: 0, __subD: 0 }
    const out = stack.slice()
    const ids: string[] = []
    for (const i of hosts) {
      const item = out[i]
      const effect = item.clip.effect
      if (!effect) continue
      ids.push(item.clip.id)
      let context = patch
      if (effect.id === 'fx-eb3-inlay') {
        const timeline = getTimeline(this.project, this.timelineId)
        const only = this.onlyTracks
        let index = this.inlayIndexes.get(this.project)
        if (index?.timeline !== timeline.id || index.tracks !== only) {
          const video = videoSoloActive(timeline.tracks)
          const subs = subtitleSoloActive(timeline.tracks)
          const at = inlayCaptions(timeline.clips, timeline.tracks, fps, id => this.assetById(id),
            track => (!only || only.has(track.id)) && trackShowsVideo(track, video, subs))
          index = { timeline: timeline.id, tracks: only, at }
          this.inlayIndexes.set(this.project, index)
        }
        const start = item.clip.startFrame - (item.clip.element ? item.clip.inFrame : 0)
        context = { ...patch, ...index.at(frame, start, top?.asset.name.trim() ?? '') }
      }
      out[i] = { ...item, clip: { ...item.clip, effect: { ...effect, params: { ...(effect.params ?? {}), ...context } } } }
    }
    for (const i of caps) out[i] = { ...out[i], consumedBy: [...(out[i].consumedBy ?? []), ...ids] }
    return out
  }

  /**
   * 多层版式（fx-eb3-*）的「人物窗」要的是**原画**（带原背景）+ 抠像人叠在上面、人头探出窗沿。
   *
   * AI 抠像是换素材（apply_matting 把片段换成透明视频），挂在抠像层上的效果只拿得到透明人像。
   * matte_layer 的三明治里原画面就在抠像层正下方：这里把它当素材位交给效果（参数 __orig = 那段原画的素材位记号），
   * 效果在窗里按和人像同一套变换画原画，再把人画上去 —— 两层对齐，人还能跟着窗一起缩放、开场推拉。
   * 原画层打上 consumedBy：效果铺满整屏，它不用再单独画一遍。
   * 只认「作用目标是带透明通道的视频」（抠像层）：没抠像时不动下面的层。
   */
  private attachOriginalPlates(stack: StackLayer[], picks: Map<string, MaterialPick>): StackLayer[] {
    const needsOriginal = (clip: Clip): boolean => {
      const effect = clip.effect
      return Boolean(effect && (EB3_WINDOW_IDS.has(effect.id) || ((GLASS_SUBJECT_IDS.has(effect.id) || effect.id === R1_REELS_BEHIND_ID) && effect.params?.behind !== false)))
    }
    /**
     * 只抠一部分时间的整片效果（人像排版 风格29–33、叙事排版：人后文字 / 头后 MG 那几段才抠像，2026-12-12）：
     * 效果条加在原画上，抠好的几段人像列在 __depthMattes 里，这一帧在场的那段当 __person 交给效果（和景深推镜同一套）
     */
    const personMattes = (clip: Clip): boolean => Boolean(clip.effect && (clip.effect.id === DEPTH_PUSH_ID || (/^fx-(e2s|e15|e19)-/.test(clip.effect.id) && clip.effect.params?.__depthMattes)))
    if (!stack.some((item) => item.asset.kind === 'effect' && (needsOriginal(item.clip) || personMattes(item.clip)))) return stack
    const out = stack.slice()
    const tracks = getTimeline(this.project, this.timelineId).tracks
    for (let i = 0; i < out.length; i += 1) {
      const item = out[i]
      const effect = item.clip.effect
      if (item.asset.kind !== 'effect' || !effect) continue
      if (personMattes(item.clip)) {
        const ids = String(effect.params?.__depthMattes ?? '').split(',')
        const at = out.findIndex((entry) => entry.asset.alpha === true && ids.includes(entry.clip.id) && !entry.consumedBy?.length)
        if (at < 0) continue
        const person = out[at]
        const track = tracks.find((t) => t.id === person.clip.trackId)
        if (!track) continue
        const token = materialToken(person.clip.id)
        picks.set(token, { clip: person.clip, asset: person.asset, track })
        out[i] = { ...item, clip: { ...item.clip, effect: { ...effect, params: { ...effect.params, __person: token } } } }
        out[at] = { ...person, consumedBy: [...(person.consumedBy ?? []), item.clip.id] }
        continue
      }
      if (!needsOriginal(item.clip)) continue
      const target = effectTargetIndex(out, i)
      const host = out[target]
      /**
       * 节奏快切（fx-eb5-frenzy）的主体不一定是人：物体走 SAM 逐帧遮罩（宿主是同一条素材的复制 + fx-roto-mask，素材本身不透明），
       * 图片走抠好的透明 PNG。所以它认三种宿主：透明视频 / 透明图片 / 和下面原画同一个素材的复制层。
       */
      const loose = EB5FRENZY_IDS.has(effect.id)
      const isPic = (k: string): boolean => k === 'video' || (loose && k === 'image')
      if (!host || !isPic(host.asset.kind)) continue
      if (host.asset.alpha !== true && !loose) continue
      let lower = -1
      for (let j = target - 1; j >= 0; j -= 1) {
        const it = out[j]
        if (isFxPassthrough(it.asset) || it.consumedBy?.length) continue
        if (!isPic(it.asset.kind) || it.asset.alpha === true) continue
        lower = j
        break
      }
      if (lower < 0) continue
      const low = out[lower]
      // 不透明宿主只认「同一个素材的复制」（SAM 抠的那层），别的不透明画面不是原画
      if (host.asset.alpha !== true && low.asset.id !== host.asset.id) continue
      const track = tracks.find((t) => t.id === low.clip.trackId)
      if (!track) continue
      const token = materialToken(low.clip.id)
      picks.set(token, { clip: low.clip, asset: low.asset, track })
      out[i] = { ...item, clip: { ...item.clip, effect: { ...effect, params: { ...(effect.params ?? {}), __orig: token } } } }
      out[lower] = { ...low, consumedBy: [...(low.consumedBy ?? []), item.clip.id] }
    }
    return out
  }

  /**
   * 素材位里一段素材这一帧的画面。素材自己身上的效果（调色、裁剪、抠像…）照样生效：
   * 有效果时先在一块素材比例的离屏画布上过一遍，再交给包装去画。
   */
  private materialPictureAt(
    stack: StackLayer[],
    index: number,
    frame: number,
    topVideo: { clip: Clip } | null,
    compoundFrames: Map<string, HTMLCanvasElement>,
    frontReady: boolean,
    layerIndex: number
  ): MotionPicture | null {
    const item = stack[index]
    const src = this.layerSourceOf(item, topVideo, compoundFrames, frontReady)
    if (!src) return null
    const passes = this.effectPassesAt(stack, index, frame, layerIndex)
    // 视频 / 复合片段即使没效果也拷进素材板：片段播完后素材位停在最后一帧（见 drawFrame 的 livePics）
    if (!passes.length && item.asset.kind === 'image' && !isAnimatedImagePath(item.asset.path)) {
      if (frame === clipEndFrame(item.clip) - 1) this.plainStillSlots.add(item.clip.id)
      return src
    }
    // work 画布和主画布一样大，离屏画布不能比它大
    const scale = Math.min(1, this.canvas.width / src.width, this.canvas.height / src.height)
    const w = Math.max(2, Math.round(src.width * scale))
    const h = Math.max(2, Math.round(src.height * scale))
    let plate = this.materialPlates.get(item.clip.id)
    if (!plate) {
      // 淘汰最久未绘制的槽。一次清空会恰好丢掉第 12、24… 个镜头的退场尾帧。
      if (this.materialPlates.size >= 12) {
        const oldest = this.materialPlates.keys().next()
        if (!oldest.done) this.materialPlates.delete(oldest.value)
      }
      plate = document.createElement('canvas')
    } else this.materialPlates.delete(item.clip.id)
    this.materialPlates.set(item.clip.id, plate)
    if (plate.width !== w || plate.height !== h) {
      plate.width = w
      plate.height = h
    }
    const pctx = plate.getContext('2d')
    if (!pctx) return src
    pctx.setTransform(1, 0, 0, 1, 0, 0)
    pctx.clearRect(0, 0, w, h)
    this.paintWithPasses(pctx, { x: 0, y: 0, w, h }, 1, passes, (layer, dest) => {
      layer.drawImage(src.image, dest.x, dest.y, dest.w, dest.h)
    }, true)
    const fallback = item.asset.kind === 'video' && !this.pulled.has(item.clip.id)
    const video = fallback ? (topVideo?.clip.id === item.clip.id ? this.front : this.extraVideos.get(item.clip.id)) : null
    const positioned = video && !video.seeking && video.readyState >= 2 &&
      Math.abs(video.currentTime - item.sourceTimeSec) <= 0.51 / Math.max(1, this.project.fps)
    if (!this.standInLag && (!fallback || positioned)) {
      this.materialPlateFrames.set(plate, { at: frame, w: this.canvas.width, h: this.canvas.height })
    } else this.materialPlateFrames.delete(plate)
    return { image: plate, width: w, height: h }
  }

  /**
   * 这一帧要不要画编辑辅助线（目前只有网格变形的网格）。
   *
   * 只有**屏幕上的预览**才画。导出那条路径一律不画 —— 辅助线是编辑器的东西，
   * 不是画面内容，以前它无条件画进 `work`，结果导出的成品里也带着那些青色网格线。
   * 子引擎（复合片段）跟着宿主走：`exporting` 在建子引擎时就传下来了。
   */
  private showGuides(): boolean {
    return !this.exporting && !this.useOriginalSources
  }

  /**
   * 解码目标尺寸：主画布尺寸。
   *
   * `paintVisual` 最终用 `containRect(srcW, srcH, canvas.width, canvas.height)` 决定贴图框，
   * 所以按画布尺寸解码就够 —— 1080p 素材放进 960×540 的预览时，缓存密度和绘制填充率
   * 都降到 1/4，而画面质量没有可见损失。
   */
  private frameWantSize(): { width: number; height: number } {
    return {
      width: Math.max(2, this.canvas.width),
      height: Math.max(2, this.canvas.height)
    }
  }

  /**
   * 动图（GIF）片段这一帧要显示的那一帧：按片段内的源时间循环播放（取帧规则见 animatedImage.ts）。
   *
   * 结果和新解码器的视频帧一样按片段 id 放进 `this.pulled`（drawFrame 在 pullFrames 之后合进去）：
   * 合成、转场两侧、素材位、分屏格子都先查 `pickPulled`，动图就和视频走同一条取源路径，不用各处另开分支。
   * - 导出 / 暂停 / 逐帧：等精确帧 —— 预览停在哪一帧，看到的就是导出里的那一帧；
   * - 播放 / 拖动中：最多等一小会儿（和视频层同一把尺子），等不到先拿这个文件上一次给出去的那一帧顶着；
   *   拖动停手后由 drawFrame 补画精确帧（late 里的请求）。
   * 单帧 GIF / 打不开的不在结果里，照旧走静帧（stills）。
   */
  private async pullAnimatedImages(
    layers: Array<{ clip: Clip; asset: { kind: string; path: string }; sourceTimeSec: number }>,
    pair: TransitionPair | null
  ): Promise<{ frames: Map<string, CachedFrame>; late: Array<Promise<unknown>> }> {
    const frames = new Map<string, CachedFrame>()
    const late: Array<Promise<unknown>> = []
    const wanted = new Map<string, { url: string; seconds: number }>()
    const add = (clip: Clip, asset: { kind: string; path: string }, seconds: number): void => {
      if (asset.kind !== 'image' || !isAnimatedImagePath(asset.path) || isCaptionAsset(asset.path)) return
      if (wanted.has(clip.id) || !Number.isFinite(seconds)) return
      // 动图一律读原文件（图片没有代理）：预览和导出取的是同一份数据
      const url = this.toMediaUrl(asset.path)
      if (this.animated.isStill(url)) return
      wanted.set(clip.id, { url, seconds })
    }
    for (const item of layers) add(item.clip, item.asset, item.sourceTimeSec)
    if (pair) {
      for (const side of [pair.out, pair.inn]) {
        if (side) add(side.clip, side.asset, side.sourceTimeSec)
      }
    }
    // 上一轮钉住的帧放开（这一轮要用的下面重新钉）
    this.animated.beginFrame()
    if (!wanted.size) return { frames, late }
    const want = this.frameWantSize()
    const hurry = !this.exporting && (this.clock.playing || this.scrubbing)
    const waitMs = this.clock.playing ? PLAY_LAYER_WAIT_MS : SCRUB_LAYER_WAIT_MS
    await Promise.all(
      [...wanted].map(async ([clipId, req]) => {
        const ready = this.animated.peek(req.url, req.seconds, want)
        if (ready) {
          frames.set(clipId, ready)
          return
        }
        const job = this.animated.frameAt(req.url, req.seconds, want)
        if (hurry) {
          let timer = 0
          const timeout = new Promise<'late'>((resolve) => {
            timer = window.setTimeout(() => resolve('late'), waitMs)
          })
          const first = await Promise.race([job, timeout])
          window.clearTimeout(timer)
          if (first !== 'late') {
            if (first) frames.set(clipId, first)
            return
          }
          previewLog.count('gif.standIn')
          const standIn = this.animated.standIn(req.url)
          if (standIn) frames.set(clipId, standIn)
          if (!this.clock.playing) late.push(job)
          return
        }
        const frame = await job
        if (frame) frames.set(clipId, frame)
      })
    )
    return { frames, late }
  }

  /**
   * 把这一帧要用到的画面**一次性**解出来，填进 `this.pulled`。
   *
   * 为什么批量：一帧里可能同时要顶层画面 + 若干叠加层 + 转场两侧，它们是互不相干的
   * 解码请求，并行之后这一段的耗时从「各次之和」降到「最慢的那一次」。
   *
   * 为什么必须在**清屏之前**：await 期间画布上还是上一帧的完整画面，不会闪黑。
   * 引擎里现有的几处 await（静帧加载、复合片段递归）都在清屏前，出于同一个理由。
   */
  private async pullFrames(
    layers: Array<{
      clip: Clip
      asset: { kind: string; path: string; proxyPath?: string }
      sourceTimeSec: number
      /** 倒放层：预热方向要反过来，见下面预热那段的说明 */
      reverse?: boolean
      /** 变速倍率（1 = 原速）。变速层的帧不在时间线网格上，播放中不拿邻帧顶替 */
      speedRate?: number
    }>,
    pair: TransitionPair | null,
    /** 本轮 draw 的 token。传了就用它判断请求有没有被后续的 draw 顶掉（见下面 stale） */
    token?: number,
    /** 动效要画的视频画面（MotionAssetDef.media，已经筛过 pullable）：按自己的「路」取，结果同样进 this.pulled */
    motionMedia: MotionMediaPull[] = []
  ): Promise<Array<Promise<unknown>>> {
    this.pulled.clear()
    /**
     * 上一帧的图已经画完了，把它们的租约放掉。
     *
     * 租约的存在是因为缓存淘汰会 `close()` 掉 `ImageBitmap`，而一次合成要取好几张帧
     * （多轨 + 转场两侧），后取的那几张会把先取的挤出预算并关闭 —— 于是画到一半拿到空图，
     * 表现是随机黑块。这里不放的话租约会越积越多，最后整个缓存都不可淘汰。
     */
    // 只放自己的：复合片段子引擎和上层共用一个池子，子引擎在上层这一帧的合成中途取帧
    this.frames.releaseLeases(this.engineId)
    this.standInLag = 0
    const want = this.frameWantSize()
    /**
     * clipId → 这一帧要的源时间 + 取源方向。同一个片段只请求一次（转场侧和图层可能是同一个）。
     * `minSeconds` = 播放中拿「最近一张现成的帧」顶替时的下界：片段入点。入点之前的帧属于
     * 前一段（跳剪时就是上一个镜头），拿它顶会让剪切点看起来晚了一帧。变速 / 倒放不顶替。
     */
    const wanted = new Map<string, { url: string; seconds: number; reverse: boolean; minSeconds: number }>()
    const add = (
      clip: Clip,
      asset: { kind: string; path: string; proxyPath?: string },
      seconds: number,
      reverse = false,
      retimed = false
    ): void => {
      if (!Number.isFinite(seconds)) return
      if (!this.pullable(asset)) return
      if (wanted.has(clip.id)) return
      const minSeconds = reverse || retimed ? Number.NaN : clip.inFrame / Math.max(1, this.project.fps)
      wanted.set(clip.id, { url: this.sourceUrlOf(asset), seconds, reverse, minSeconds })
    }
    for (const item of layers) {
      add(item.clip, item.asset, item.sourceTimeSec, item.reverse ?? false, Math.abs((item.speedRate ?? 1) - 1) > 1e-3)
    }
    if (pair) {
      for (const side of [pair.out, pair.inn]) {
        if (side) add(side.clip, side.asset, side.sourceTimeSec)
      }
    }
    for (const item of motionMedia) {
      if (wanted.has(item.id)) continue
      // 停在同一帧的不顶替（要的就是那一帧）；在播的允许拿往回半秒内现成的帧顶一下，和普通图层一样
      wanted.set(item.id, {
        url: this.sourceUrlOf(item.asset),
        seconds: item.sec,
        reverse: false,
        minSeconds: item.hold ? Number.NaN : Math.max(0, item.sec - 0.6)
      })
    }
    if (!wanted.size) return []
    /**
     * 排到解码队列队头时再确认一次「这一轮还是最新的吗」。
     *
     * 同一个文件上的取帧是串行的（读取器是个有状态的向前迭代器，不能并发用）。
     * 拖动时每一次 pointermove 都会发起一轮，于是队列里排的全是播放头已经离开的位置；
     * 不作废的话解码器会把它们一个个老老实实解出来，用户真正停在的那一帧排在最后 ——
     * 这就是「拖着画面不动、手一停才跳一下」。`drawFrame` 本来就会因为 token 不符
     * 丢弃整轮结果，所以这里提前放弃不损失任何一帧画面，只是把解码时间还给最新位置。
     */
    // 导出不参与作废：那条路径要的是「正确的画面」而不是「及时的画面」，
    // 而且它是串行的（每帧 await 完才走下一帧），压根不会出现请求被顶掉的情况
    /**
     * 「这个请求还有人要吗」：被更新的一轮合成顶掉，**并且**新的一轮要的是这一层的另一帧
     * （或者压根不要这一层了）才算作废。
     *
     * 只看 token 不够：拖动停手后会有一次「补画精确帧」的合成，它要的正是还在解的那一帧 ——
     * 只看 token 的话那次正在前滚的解码会被当成作废、半路停下，然后从同一个位置重新排队再解一遍。
     */
    this.latestWant = new Map([...wanted].map(([clipId, req]) => [clipId, req.seconds]))
    const staleFor = (clipId: string, seconds: number): (() => boolean) | undefined =>
      token === undefined || this.exporting
        ? undefined
        : (): boolean => token !== this.drawToken && this.latestWant.get(clipId) !== seconds
    /**
     * 顶替帧（stand-in）：某一层的目标帧没命中时，最多等一小会儿，等不到就先拿这一层
     * 入点之后、目标之前最近的一张现成的帧顶上，解码在后台接着走，解好的帧进缓存。
     * - 播放中：等 PLAY_LAYER_WAIT_MS，最多往回半秒。多层同时播放时一层慢不再拖着整个画面停下来；
     *   下一帧照常往前画，不需要补画。
     * - 拖动中：等 SCRUB_LAYER_WAIT_MS，最多往回 SCRUB_STANDIN_BACK_SEC。长距离前滚每隔
     *   SCRUB_PROGRESS_MS 留一张进度帧，顶上的就是它 —— 画面跟着解码一路往前走，而不是停在原地；
     *   停手之后由 drawFrame 末尾的补画换成精确帧。
     * 导出、暂停态的单击跳转、逐帧都不顶替：那些场景要的是正确的画面。
     * 找不到能顶的（刚拖进一段新区域、一帧都还没有）才老老实实等。
     */
    const playing = this.clock.playing && !this.exporting
    const scrubbing = this.scrubbing && !this.clock.playing && !this.exporting
    const standInWait = playing ? PLAY_LAYER_WAIT_MS : scrubbing ? SCRUB_LAYER_WAIT_MS : 0
    const standInBack = playing ? 0.5 : SCRUB_STANDIN_BACK_SEC
    const baseRequest = {
      gridFps: this.project.fps,
      owner: this.engineId,
      progressMs: scrubbing ? SCRUB_PROGRESS_MS : undefined
    }
    /** 用片段 id 作取帧的「路」：同一个文件这一帧被几路同时要（见 markConcurrent） */
    const urlUses = new Map<string, number>()
    for (const req of wanted.values()) urlUses.set(req.url, (urlUses.get(req.url) ?? 0) + 1)
    /** 用了顶替帧的那些层还在后台解的请求：拖动停手后等它们回来再补画一次精确帧 */
    const standIns: Array<Promise<unknown>> = []
    const jobs = [...wanted].map(async ([clipId, req]) => {
      const ready = this.frames.peekTime(req.url, req.seconds, want, this.engineId)
      if (ready) {
        this.pulled.set(clipId, ready)
        return
      }
      const request = {
        ...baseRequest,
        stale: staleFor(clipId, req.seconds),
        stream: clipId,
        concurrent: (urlUses.get(req.url) ?? 0) > 1
      }
      const pending = this.frames.frameAtTime(req.url, req.seconds, want, request).catch((error: unknown) => {
        if (error instanceof Error && /decod/i.test(error.name + error.message) && !this.pullBroken.has(req.url)) {
          this.pullBroken.add(req.url)
          previewLog.warn('render', '新解码器解这个文件出错，改用 <video> 取帧', { url: req.url, message: error.message })
        }
        return null
      })
      if (standInWait > 0 && Number.isFinite(req.minSeconds)) {
        let timer = 0
        const late = new Promise<'late'>((resolve) => {
          timer = window.setTimeout(() => resolve('late'), standInWait)
        })
        const first = await Promise.race([pending, late])
        window.clearTimeout(timer)
        if (first === 'late') {
          const nearest = this.frames.nearestBefore(req.url, req.seconds, want, req.minSeconds, standInBack, this.engineId)
          if (nearest) {
            previewLog.count(playing ? 'frames.playStandIn' : 'frames.scrubStandIn')
            this.pulled.set(clipId, nearest)
            // 顶上去的这张比目标早了几个时间线帧（出图事件里报出去，测速台据此判断画面是不是精确的）
            const srcFps = this.frames.knownFacts(req.url)?.fps ?? this.project.fps
            const lag = Math.max(0, Math.round((req.seconds - nearest.index / srcFps) * this.project.fps))
            if (lag > this.standInLag) this.standInLag = lag
            if (!playing) standIns.push(pending)
            return
          }
        } else {
          if (first) this.pulled.set(clipId, first)
          else previewLog.count('frames.missed')
          return
        }
      }
      const frame = await pending
      if (frame) this.pulled.set(clipId, frame)
      else previewLog.count('frames.missed')
    })
    await Promise.all(jobs)
    /**
     * 每秒一条取帧统计。
     *
     * 这是判断「新解码器到底有没有在干活、拖动为什么慢」的唯一依据：
     * `命中率` 低说明访问模式在乱跳（或者预算太小），`seek 次数` 远大于解码帧数
     * 说明前滚策略没生效，`解码耗时` 直接回答「是不是解码跟不上」。
     */
    const now = performance.now()
    if (now - this.framesLoggedAt > 1000) {
      this.framesLoggedAt = now
      const s = this.frames.stats()
      const total = s.hits + s.misses
      previewLog.log('frames', 'debug', '取帧统计', {
        本帧请求: wanted.size,
        命中率: total ? `${((s.hits / total) * 100).toFixed(0)}%（${s.hits}/${total}）` : '-',
        已解码帧: s.decoded,
        /**
         * 解出来的帧里有多少真正转换成了图片（其余在路上解完就关）。
         * `预读` = 播放时提前解好的帧，`让位` = 预读被正帧请求打断的次数，
         * `整组` = 往回拖时按「整组画面」解码的次数，`顶替` = 播放中拿邻帧临时顶上的次数。
         */
        转换: `${s.converted}（跳过 ${s.skippedDecode}，预读 ${s.readAhead}，让位 ${s.yields}，整组 ${s.gopRuns}，顶替 ${previewLog.counterOf('frames.playStandIn')}）`,
        耗时ms: `等解码 ${s.decodeWaitMs} / 转换 ${s.convertMs}`,
        seek次数: s.seeks,
        缓存: `${s.entries} 帧 / ${(s.bytes / 1048576).toFixed(1)}MB（淘汰 ${s.evicted}）`,
        文件数: s.files,
        解码器数: s.readers,
        /**
         * 串行化的收支表。`排队` 是因为同一个读取器忙而等过的请求数，
         * `排队后命中` 是等到之后发现帧已经被前一次前滚解出来、于是零解码返回的次数。
         * 后者接近前者说明排队在替我们省解码；远小于前者才说明在纯等。
         */
        排队: `${s.queued}（其中 ${s.lateHits} 次等到了现成的帧）`,
        /**
         * `作废请求` = 排到队头时播放头已经离开、于是一帧都没解就放弃的次数。
         * 这个数**大是好事**：它等于省下来的无用解码。拖动时它应该和 `排队` 同阶；
         * 一直是 0 说明 stale 判断没接上，队列里仍在为作废的位置解码。
         * `预热跳过` = 因为读取器正忙而没发起的预热（预热不许插队）。
         */
        作废请求: s.abandoned,
        预热跳过: s.prefetchSkipped,
        /**
         * 下面三项原来只存在于 `stats` / `counters` 里，也就是只有打开调试 HUD
         * 或者点「一键导出诊断」才看得到 —— 而排查现场给过来的通常只有 preview.log。
         * 它们回答的是三个不同的问题，缺一个就断链：
         *
         * - `顶层源`：这一帧的画面是谁画的（`pull` = 新解码器，其余是 `<video>` 那条老路）。
         * - `GL`：效果链有没有真的跑在 GPU 上。`pass=0` 说明整条效果链退回了 Canvas2D。
         * - `翻转/上传失败`：解码器给的 `ImageBitmap` 有没有真的被 GL 吃下去。
         *   `ImageBitmap` 的行序和 canvas / video 相反（`UNPACK_FLIP_Y_WEBGL` 对它无效），
         *   靠一个内建翻转 pass 补正；`翻转` 为 0 而 `pass` 不为 0 就意味着补正没生效，
         *   画面会上下颠倒 —— 这是接线之后最需要一眼看到的一条。
         */
        /**
         * 前滚跨过的帧数。和 `已解码帧` 一起看：两者接近说明解码几乎全来自顺序前滚（便宜），
         * `已解码帧` 明显大于 `前滚` 说明有大量「seek 到某处只取一帧」的零散访问（贵）。
         */
        前滚: s.rolled,
        /**
         * 发起 / 真正出图 / 半路作废。**这是「拖动时画面不动」唯一的直接证据。**
         *
         * `drawFrame` 的结构是「先 await 取帧、再查 token、token 变了就 return」，
         * 所以一次 draw 被发起不等于画出来了。`作废` 接近 `发起` 而 `出图` 很小，
         * 就是拖动饥饿那个故障（见 `pumpScrubDraw` 的说明）；
         * 健康的拖动应该是 `出图` 和 `发起` 同阶、`作废` 很小。
         */
        出图: `发起 ${previewLog.stats.drawCalls} / 出图 ${previewLog.stats.paints} / 作废 ${previewLog.stats.cancelled} / 跳过黑帧 ${previewLog.stats.skippedBlack}`,
        顶层源: previewLog.stats.topSource,
        GL: `pass=${previewLog.stats.glPasses} 翻转=${previewLog.counterOf('gl.srcFlipPasses')} 上传失败=${previewLog.counterOf('gl.uploadFailed')}`
      })
    }
    /**
     * 拖动时顺手预热接下来要用到的帧（播放时的预读由 planReadAhead 按时间线顺序整体规划，
     * 这里不再逐层 +1 / +2 地预热 —— 那种预热跨不过剪切点，也不知道下一段在哪个文件里）。
     * 不等它（`prefetchTime` 是 fire-and-forget）—— 预热失败不该影响任何一帧的呈现。
     */
    const step = 1 / Math.max(1, this.project.fps)
    for (const req of wanted.values()) {
      const prev = this.lastPullSec.get(req.url)
      this.lastPullSec.set(req.url, req.seconds)
      if (this.clock.playing) continue
      /**
       * 拖动时也要预热，而且方向由**上一次到这一次的实际位移**决定。
       *
       * 原来这段整个包在 `if (this.clock.playing)` 里，也就是拖动播放头**完全没有预热**：
       * 每一帧都等它自己现场 seek + 解码，而解码器只能向前读，往回拖的每一帧都是一次
       * 完整 seek。这是「拖拽播放头不能逐帧预览」最直接的一条 —— 播放反而是优化过的。
       *
       * 步长按实际拖动速度外推（慢拖预热邻帧、快扫预热更远），并夹在 1~12 帧之间：
       * 太小了赶不上手速，太大了预热的位置手已经越过去了。
       * `prefetchTime` 自己会在读取器忙的时候放弃，所以预热永远不会挤到正帧前面。
       */
      if (!this.scrubbing || prev === undefined) continue
      const delta = req.seconds - prev
      /**
       * 只往前预热。往回拖时取帧池会从这组画面的关键帧起解、把会用到的帧整组缓存
       * （见 frame-source pool 的 pullPlan），单独再往回预热一帧只会另开一个解码器去 seek。
       */
      if (delta < step * 0.5) continue
      const span = Math.min(step * 12, Math.max(step, Math.abs(delta)))
      const ahead = delta > 0 ? span : -span
      // 慢拖（一次一两帧）时把路上的帧也留下：下一次要的就在路上。快扫时手一次跨十几帧，留了白转
      const keepPath = delta <= step * 2.5
      this.frames.prefetchTime(req.url, req.seconds + ahead, want, { keepPath })
      this.frames.prefetchTime(req.url, req.seconds + ahead * 2, want, { keepPath })
    }
    return standIns
  }

  /** 导出引擎建好之后立刻调一次：之后所有取源都用原始文件，不碰代理。 */
  setUseOriginalSources(value: boolean): void {
    if (this.useOriginalSources === value) return
    this.useOriginalSources = value
    /**
     * 换了取源口径，已经加载的源全部作废。
     *
     * 不清的话 front 还挂着代理文件的 src，而 `currentMediaUrl` 也记着它 ——
     * 下一帧会判定「源没变」而继续用代理画，导出的前半段就是代理画质。
     */
    this.currentAssetId = null
    this.currentMediaUrl = ''
    // 在飞的加载也作废：它等的是旧口径的那个 url，等到了也不该有人跟着它往下走
    this.loadingSrc = ''
    this.loadingWait = null
    this.releaseStills()
    this.pruneExtras(new Set())
    /**
     * 新解码器的缓存也要整块丢掉。
     *
     * 缓存键里带 url，而代理和原始文件是两个不同的 url，所以理论上不会串。
     * 但读取器和已探测的事实都按 url 挂着，换口径之后那些代理的条目永远不会再被用到，
     * 留着只是白占显存和解码会话 —— 而导出正是最需要显存的时候。
     */
    this.pulled.clear()
    this.readAheadFrames = []
    this.readAheadFrom = -1
    if (this.ownsFrames) void this.frames.dispose()
    this.clearCompoundCache()
    this.primeMediaFacts()
    previewLog.info('media', value ? '取源切换为原始文件（导出）' : '取源切换为代理优先（预览）', {
      说明: '已清空所有已加载的源，避免继续用旧口径的文件画'
    })
  }

  get programAudio(): AudioNode | null {
    return this.mixer.programAudio
  }

  setVolume(volume: number): void {
    this.userVolume = Math.min(1, Math.max(0, volume))
    this.applyGain(this.front, true, 0)
    this.applyGain(this.back, true, 0)
    this.mixer.setMasterVolume(this.userVolume)
  }

  /** 给遮罩卡点效果直接注入拍点（不依赖全局 resolver，避免被其它引擎覆盖）。 */
  private decorateMaskBeats(fx: AppliedEffect[]): AppliedEffect[] {
    return fx.map((effect) => {
      if (!effect.clipId || !usesBeatTrack(effect.id)) return effect
      return {
        ...effect,
        beats: this.computeMaskBeats(effect.clipId, effect.params ?? {}, effect.duration ?? 0)
      }
    })
  }

  /** 按所选音频轨的标记计算卡点（相对效果片段起点的秒数）。 */
  private computeMaskBeats(clipId: string, params: MotionValues, durationSec: number): number[] {
    if (!clipId) return []
    const timeline = getTimeline(this.project, this.timelineId)
    const clip = timeline?.clips.find((item) => item.id === clipId)
    if (!timeline || !clip) return []
    const fps = Math.max(1, this.project.fps)
    const trackId = String((params as Record<string, unknown>)?.audioTrackId ?? '')
    if (!trackId) return []
    return effectBeats(timeline, clip, trackId, fps).filter(time => time <= durationSec + 0.001)
  }

  /** 正在绘制的涂鸦效果条：该条在预览里始终显示完整笔迹（progress=1），方便边画边看。 */
  setDoodleAuthoring(clipId: string | null): void {
    if (this.doodleAuthoringClipId === clipId) return
    this.doodleAuthoringClipId = clipId
    if (!this.clock.playing) {
      void this.drawFrame(this.clock.frame, { skipSeek: true, presentOnly: true })
    }
  }

  setProject(project: Project, timelineId?: string): void {
    const previous = this.project
    const sameProject = previous === project
    if (this.released) return
    if (!sameProject) registerGsDesigns(project)
    if (previous.timelines !== project.timelines) retainEffectHosts(this.engineId, project)
    if (!sameProject && this.ownsFrames && previous.timelines !== project.timelines) {
      const readback = needsReadback(project)
      if (readback !== this.frames.readback) {
        this.frames.readback = readback
        void this.frames.dispose()
      }
    }
    if (previous.timelines !== project.timelines || previous.assets !== project.assets || previous.fps !== project.fps ||
        (timelineId !== undefined && timelineId !== this.timelineId)) {
      this.materialPlateFrames = new WeakMap()
      this.plainStillSlots.clear()
    }
    this.project = project
    if (timelineId !== undefined) this.timelineId = timelineId
    this.clock.fps = project.fps
    this.clock.setMaxFrame(getTimelineDurationFrames(project, this.timelineId))
    this.resize()
    // 子时间线被改过（在复合片段里加了效果、挪了片段…）时，缓存的子画布必须重画
    if (!sameProject && (this.compounds.size || this.scene3dInputs.size || this.scene3dOut.size)) this.refreshCompoundEngines(project, previous)
    // 新导入的视频素材在后台先探测好（已经探测过的会被取帧池直接跳过，很便宜）
    if (!sameProject) this.primeMediaFacts()
    this.scheduleOverlayWarm()
    if (!sameProject) this.scheduleGlWarm()
  }

  /** 时间线上用到、并且有 GL 实现的效果 id。 */
  private glEffectIdsInUse(): string[] {
    const ids = new Set<string>()
    for (const timeline of this.project.timelines) {
      for (const clip of timeline.clips) {
        const asset = this.assetById(clip.assetId)
        if (!asset || !isEffectAsset(asset.kind)) continue
        const id = clip.effect?.id ?? effectIdFromPath(asset.path)
        if (id && hasGlEffect(id)) ids.add(id)
      }
    }
    return [...ids]
  }

  /**
   * GL 着色器预编译：工程里用到的效果，在主线程空闲时提前编好（见 GlStage.warm）。
   *
   * 编译链接是同步的：抠像描边那一串第一次用到时要卡 70ms 上下，播放头第一次走进描边段画面就顿一下。
   * 有并行编译扩展时第一个空闲时段就全部提交、之后只收编完的；没有时每个空闲时段最多两个
   * （播放中只在空闲时间够长时一个），编完为止（见 GlStage.warm）；只对屏幕上的主预览做 ——
   * 导出 / 合成帧取图 / 复合片段子引擎都是一次性的，没必要多建一个 GL 上下文。
   */
  private scheduleGlWarm(): void {
    if (this.glWarmPending || this.released || this.exporting || this.silent || this.useOriginalSources) return
    if (typeof window === 'undefined') return
    const ids = this.glEffectIdsInUse()
    if (!ids.length) return
    this.glWarmPending = true
    const run = (deadline?: IdleDeadline): void => {
      this.glWarmPending = false
      if (this.released || this.exporting || this.silent || this.useOriginalSources) return
      const room = deadline ? deadline.timeRemaining() : 50
      const budget = this.clock.playing ? (room >= 12 ? 1 : 0) : room >= 8 || deadline?.didTimeout ? 2 : 0
      const left = budget > 0 ? this.glStage.warm(ids, budget) : 1
      if (left > 0) this.scheduleGlWarm()
    }
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(run, { timeout: 3000 })
    else window.setTimeout(() => run(), 80)
  }

  /**
   * 换成另一份工程时清掉「当前在放哪个源」的记忆。
   *
   * `setProject` 不做这件事是对的 —— 它每次编辑都会被调用（加片段、改参数都会换
   * project 引用），在那里清会让每次编辑都重新建源，拖动直接卡死。
   *
   * 但**换工程**时必须清，否则 `currentAssetId` / `currentMediaUrl` 还是上一份工程的：
   * `drawFrame` 靠它们判断 `mediaChanged`，判断成「没变」就**不会 load、也不会等**，
   * 于是新工程的素材永远建不起来，画面停在上一份工程的最后一帧或者全空。
   *
   * 由调用方在确知是换工程时调（store 的 `projectEpoch` 变化就是那个信号）。
   */
  resetMediaState(initialFrame = 0): void {
    previewLog.log('media', 'info', '换工程：重置媒体状态', {
      旧源: this.currentMediaUrl ? this.currentMediaUrl.slice(-60) : '(无)',
      旧帧: this.clock.frame
    })
    this.currentAssetId = null
    this.currentMediaUrl = ''
    // 上一份工程的加载没人再需要了；留着会让新工程的 draw 跟着一个无关的 promise 等
    this.loadingSrc = ''
    this.loadingWait = null
    // 打开工程后，外部控制可能在 React 恢复媒体之前已经定位。
    // 取消旧工程排队的重画，异步 seek 完成时也必须画新工程的实际落点。
    if (this.drawRaf) cancelAnimationFrame(this.drawRaf)
    if (this.presentRaf) cancelAnimationFrame(this.presentRaf)
    this.drawRaf = this.presentRaf = 0
    this.presentWanted = null
    this.presentSeq += 1
    this.presentInFlight = false
    this.pendingFrame = initialFrame
    this.pausedDraw=undefined
    this.clock.frame = initialFrame
    this.seekQueuedSec = null
    // 在飞的 draw 全部作废：它们算的是上一份工程的图层
    this.drawToken += 1
    window.clearTimeout(this.drawExactTimer)
    // 源本身也要断开，否则旧文件的 loadeddata/seeked 还会回来补画上一份工程的画面
    this.front.removeAttribute('src')
    this.back.removeAttribute('src')
    this.front.load()
    this.back.load()
    for (const el of this.extraVideos.values()) {
      el.removeAttribute('src')
      el.dataset.src = ''
      el.load()
    }
    this.extraVideos.clear()
    this.extraWanted.clear()
    this.releaseStills()
    this.animated.clear()
    // 上一份工程的预读计划和播放闸门状态都作废
    this.readAheadFrames = []
    this.readAheadFrom = -1
    this.playWanted = -1
    this.lastPaintedFrame = -1
    PreviewEngine.displayed.delete(this.canvas)
    if (this.ownsFrames) this.frames.setReadAhead([], this.frameWantSize(), this.project.fps)
  }

  resize(): void {
    const { width, height } = this.project
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width
      this.canvas.height = height
    }
  }

  setScrubbing(value: boolean): void {
    this.scrubbing = value
    previewLog.setScrubbing(value)
    if (value) this.mixer.pauseAll()
    if (!value && !this.clock.playing) {
      window.clearTimeout(this.drawExactTimer)
      this.drawExactTimer = window.setTimeout(() => {
        void this.drawFrame(this.pendingFrame, { preview: false })
      }, 40)
    }
  }

  scheduleScrub(frame: number): void {
    this.pendingFrame = frame
    this.clock.frame = frame
    previewLog.stats.scheduleScrub += 1
    if (!this.scrubbing) {
      previewLog.log('scrub', 'debug', 'schedule', {
        frame,
        frontSeeking: this.front.seeking,
        backSeeking: this.back.seeking,
        rs: this.front.readyState
      })
    }
    this.pumpScrubDraw()
    if (this.scrubbing) {
      window.clearTimeout(this.drawExactTimer)
      return
    }
    window.clearTimeout(this.drawExactTimer)
    this.drawExactTimer = window.setTimeout(() => {
      void this.drawFrame(this.pendingFrame, { preview: false })
    }, 120)
  }

  /**
   * 拖动时的出图泵：**同时只允许一次 draw 在飞，且总是画最新的播放头**。
   *
   * 为什么必须加这个闸门（这是「多轨拖动时预览不逐帧更新」的直接成因）：
   * 原来这里只有一个 rAF 去重，而 `drawRaf` 在回调**开头**就清零了，
   * 于是下一个 rAF 可以在上一次 `drawFrame` 还停在 `await pullFrames` 的时候就启动。
   * `drawFrame` 的结构是「先 await 取帧、再检查 token、token 变了就 return」——
   * 所以一旦多轨取帧耗时超过一个 rAF 间隔（16ms），就会进入这样的循环：
   *
   *   draw N 等取帧 → draw N+1 启动并把 token 推到 N+1 → draw N 取帧回来，token 不符，
   *   **一个像素都没画就 return** → draw N+1 同样被 N+2 顶掉 → …
   *
   * 净效果是：拖动期间每秒发起二三十次 draw，却一次都画不出来，画面冻在拖动前那一帧，
   * 手一停才更新。轨道越多越必然 —— `pullFrames` 是 `Promise.all` 等**所有**图层，
   * 层数越多耗时越长，越不可能挤进 16ms。
   *
   * 闸门之后的行为：一次 draw 完整跑完并出图，期间播放头的变化只更新 `pendingFrame`；
   * 跑完发现播放头又动了就立刻接着画最新的那一帧。出图频率从「0」变成
   * 「解码能撑多少就多少」，而且永远画的是最新位置，不会追着旧帧补。
   */
  private pumpScrubDraw(): void {
    if (this.scrubDrawInFlight || this.drawRaf) return
    this.drawRaf = requestAnimationFrame(() => {
      this.drawRaf = 0
      const target = this.pendingFrame
      this.scrubDrawInFlight = true
      void this.drawFrame(target, { preview: true }).finally(() => {
        this.scrubDrawInFlight = false
        /**
         * 只在播放头**确实又动了**的时候续帧。相等就停下，避免空转 ——
         * 拖动停住之后还继续泵会让 GPU 和解码器一直忙着重画同一帧。
         */
        if (this.pendingFrame !== target) this.pumpScrubDraw()
      })
    })
  }

  /** requestPresent 要画的那一帧（null = 没有排着的） */
  private presentWanted: number | null = null
  private presentInFlight = false
  private presentRaf = 0
  /** 第几次呈现、什么时候开始的：在飞的那次卡住（取帧一直不回来）时不能把后面的编辑全挡住 */
  private presentSeq = 0
  private presentStartedAt = 0

  /**
   * 工程改了、要把当前帧重新呈现一遍（presentOnly）：**同时只有一次在画，排着的只留最新的一个**。
   *
   * 原来编辑后每次都直接 `drawFrame`：连续改参数（拖取色、拖滑杆）时每次改动都起一次完整合成，
   * 新的一次把 drawToken 推高，在飞的那次在 await 取帧之后发现 token 不对就白跑一趟 return ——
   * 和 pumpScrubDraw 注释里拖播放头的情况一样，改得越快越画不出来，主线程还一直被白跑的合成占着。
   *
   * 现在：没有在画的就立刻画（单次编辑和原来一样快）；正在画的，等它画完、让出一帧再画最新的那一份。
   */
  requestPresent(frame: number): void {
    if (this.released) return
    this.presentWanted = frame
    if (this.presentRaf) return
    // 在飞的那次超过 1 秒还没画完（素材在重新加载、解码卡住）：不再等它，直接起新的（新的会把它的 token 顶掉）
    if (this.presentInFlight && performance.now() - this.presentStartedAt < 1000) return
    this.startPresent()
  }

  private startPresent(): void {
    const frame = this.presentWanted
    if (frame === null || this.released) return
    this.presentWanted = null
    this.presentInFlight = true
    this.presentStartedAt = performance.now()
    const seq = ++this.presentSeq
    void this.drawFrame(frame, { skipSeek: true, presentOnly: true }).finally(() => {
      // 被后来的一次接手了（见 requestPresent 的超时）：收尾归那一次
      if (seq !== this.presentSeq) return
      this.presentInFlight = false
      if (this.presentWanted === null || this.released) return
      // 让出一帧（取色弹窗、界面先画）再画最新的
      this.presentRaf = requestAnimationFrame(() => {
        this.presentRaf = 0
        this.startPresent()
      })
    })
  }

  /**
   * 把变速倍率同步到播放元素（±1% 以内不动它，避免每帧写属性）。
   *
   * 夹在浏览器允许的 PLAYBACK_RATE_MIN~MAX（0.0625~16）。原来夹在 0.25~4：
   * 曲线上 4× 以上的段落元素只跑 4×，0.25× 以下的慢放元素又跑得比目标快，两头都靠漂移纠偏硬拽。
   * 超过 16× 的段落元素会被暂停改走逐帧 seek（needsSeekDrive），这里写进去的 16 只是个合法的占位值。
   * try/catch 是兜底：个别 Chromium 版本的可接受范围不同，抛出来会打断整次 drawFrame。
   */
  private applyRate(el: HTMLMediaElement, rate: number): void {
    const next = Math.min(
      PLAYBACK_RATE_MAX,
      Math.max(PLAYBACK_RATE_MIN, Number.isFinite(rate) && rate > 0 ? rate : 1)
    )
    if (Math.abs(el.playbackRate - next) <= 0.01) return
    try {
      el.playbackRate = next
    } catch (error) {
      previewLog.count('media.rateRejected')
      previewLog.warnOnce('rate-rejected', 'media', '播放元素拒绝了这个倍率，按原倍率继续', {
        想设: next,
        曲线倍率: rate,
        当前: el.playbackRate,
        错误: error instanceof Error ? `${error.name}: ${error.message}` : String(error)
      })
    }
  }

  /**
   * 超高倍速（> CONTINUOUS_RATE_MAX）时 `<video>` 元素的取帧方式：**元素暂停，只靠 seek 往前跳**。
   *
   * 节流规则是这个函数存在的全部理由：
   * - 上一次 seek 还没回来就什么都不做，**也不排队**。排队的话 seeked 一回来就被下一次 seek 接走，
   *   元素永远在 seek、readyState 永远是 1，这一层一帧都画不出来（顶层会一直走「保持上一帧」）；
   * - seek 回来后的第一帧不发新 seek，让合成把这一帧画出来（`seekDrivePending` 记的就是「解好了还没画」），
   *   下一帧再跳到最新的目标。
   * 于是画面以「一次 seek 的耗时」为节奏单调往前跳：会跳帧，但不会被拽回去，也不会因为倍率越界而抛错。
   *
   * `seek` 由调用方给：front 要走 issueSeek（日志、seek 计时、导出口径都在那里），叠加层直接写 currentTime。
   */
  private seekDrive(el: HTMLVideoElement, timeSec: number, tolerance: number, seek: () => void): void {
    if (!Number.isFinite(timeSec)) return
    if (!el.paused) el.pause()
    if (el.readyState < 1 || el.seeking) return
    if (this.seekDrivePending.has(el)) {
      this.seekDrivePending.delete(el)
      return
    }
    if (Math.abs(el.currentTime - timeSec) <= tolerance) return
    this.seekDrivePending.add(el)
    previewLog.count('seek.retimeFast')
    seek()
  }

  /** 叠加层 / 转场侧 / 备用解码器的逐帧 seek（见 seekDrive） */
  private seekDriveExtra(el: HTMLVideoElement, timeSec: number): void {
    this.seekDrive(el, timeSec, this.frameEps() * 2.5, () => {
      try {
        el.currentTime = Math.max(0, timeSec)
      } catch (error) {
        previewLog.error('extra', '超高倍速逐帧定位失败', error, {
          clipId: el.dataset.clipId,
          want: Number(timeSec.toFixed(3)),
          readyState: el.readyState
        })
      }
    })
  }

  /**
   * 叠加层 / 备用解码器按倍率选同步方式：16× 以内照旧 syncExtra（连续播放 + 漂移纠偏），
   * 播放中超过 16× 改逐帧 seek。暂停 / 拖动时 syncExtra 本来就是暂停 + 精确定位，不用区分。
   */
  private syncRetimedExtra(el: HTMLVideoElement, timeSec: number, rate: number, tolerance?: number): void {
    if (this.clock.playing && needsSeekDrive(rate)) this.seekDriveExtra(el, timeSec)
    else this.syncExtra(el, timeSec, tolerance)
  }

  private applyGain(el: HTMLMediaElement, muted: boolean, volume: number): void {
    const nextVolume = Math.min(1, Math.max(0, volume))
    if (el.muted !== muted) el.muted = muted
    if (Math.abs(el.volume - nextVolume) > 0.001) el.volume = nextVolume
  }

  private frameEps(): number {
    return frameEpsilon(this.project.fps)
  }

  /**
   * 画面源的时间容差：两帧以内的偏差眼睛看不出来，超过就是「跳了一下」。
   * 注意它比 front 播放同步用的 0.45s 严格得多 —— 那个容差是为了不打断解码，
   * 但拿一个落后半秒的解码器去画，看到的就是画面往回倒。
   */
  private sourceTolerance(): number {
    return 2 / Math.max(1, this.project.fps)
  }

  /**
   * front 这一路是不是既能画、又确实落在当前帧上。
   * 剪切点上 front 要换源 + seek，之后它可能落后十几帧还在 0.45s 的容差内赖着不纠正；
   * 这时候如果只看「能不能画」就把它拿去画，画面就会从精确的备用解码器往回跳一段，
   * 看起来正是「转场过后开头重播了一小截」。
   */
  private frontOnTime(wantSec: number): boolean {
    if (this.front.videoWidth <= 0 || this.front.readyState < 2) return false
    if (this.front.seeking) return false
    return Math.abs(this.front.currentTime - wantSec) <= this.sourceTolerance()
  }

  /** 能不能拿这个元素去 drawImage。readyState 1 只有尺寸、没有帧数据，画出来是空的。 */
  private canDrawVideoEl(el: HTMLVideoElement | undefined): boolean {
    return Boolean(el && el.videoWidth > 0 && el.readyState >= 2)
  }

  /**
   * 顶层画面这一帧用哪一路解码器。
   *
   * 抽成方法是为了**在清屏之前**就能问出答案：取不到源时要整帧放弃（保持上一帧），
   * 而不是清屏、画完下层、再发现顶层画不出来 —— 那样露出来的就是下层轨道。
   *
   * 选源顺序是「谁的时间对得上」而不是「谁能画」：剪切点上 front 刚换源 + seek，
   * 它常常落后好几帧却仍在 0.45s 的播放容差内不被纠正；转场期间画面来自帧级对齐的
   * 备用解码器，收尾时若改用落后的 front，画面就往回倒一小段再重播。
   * 两个都不准时才退而求其次，错一帧也好过黑一帧。
   */
  private pickTopSource(clipId: string, wantSec: number): { el: HTMLVideoElement | null; state: string } {
    const spare = this.extraVideos.get(clipId)
    const onTime = this.frontOnTime(wantSec)
    const spareOnTime =
      this.canDrawVideoEl(spare) && Math.abs(spare!.currentTime - wantSec) <= this.sourceTolerance()
    const el = onTime
      ? this.front
      : spareOnTime
        ? spare!
        : this.canDrawVideoEl(this.front) && !this.front.seeking
          ? this.front
          : this.canDrawVideoEl(spare)
            ? spare!
            : this.canDrawVideoEl(this.front)
              ? this.front
              : null
    const state = onTime
      ? 'front'
      : spareOnTime
        ? 'spare'
        : el === this.front
          ? 'front-stale'
          : el
            ? 'spare-stale'
            : 'none'
    return { el, state }
  }

  /**
   * 顶层画面一个源都取不到时，把「为什么」摊开。
   *
   * 「转场过后有非常短暂的静帧卡顿」这类反馈，之前只能看到一条去重过的
   * warnOnce，既不知道命中了多少次、也不知道是 front 在 seek 还是备用解码器
   * 已经被回收。返回一个成因标签（用来打计数器，能直接回答「37 次里 35 次是同一个原因」）
   * 和一份完整状态（front 与备用两路的 readyState / seeking / 位置偏差）。
   */
  private describeTopGap(
    clipId: string,
    wantSec: number
  ): { cause: string; detail: Record<string, unknown> } {
    const spare = this.extraVideos.get(clipId)
    const frontSeeking = this.front.seeking
    const cause = frontSeeking
      ? spare
        ? spare.seeking
          ? 'front与备用同时在seek'
          : `备用不可画(rs=${spare.readyState})`
        : '备用解码器已被回收'
      : this.front.readyState < 2
        ? spare
          ? '备用与front都未就绪'
          : 'front未就绪且没有备用'
        : 'front可画但被判定不准'
    const at = (el: HTMLVideoElement): number => Number(el.currentTime.toFixed(3))
    const off = (el: HTMLVideoElement): number =>
      Number(((el.currentTime - wantSec) * Math.max(1, this.project.fps)).toFixed(2))
    return {
      cause,
      detail: {
        成因: cause,
        目标秒: Number(wantSec.toFixed(3)),
        容差帧: Number((this.sourceTolerance() * Math.max(1, this.project.fps)).toFixed(2)),
        front: {
          readyState: this.front.readyState,
          networkState: this.front.networkState,
          seeking: frontSeeking,
          videoWidth: this.front.videoWidth,
          位置秒: at(this.front),
          偏差帧: off(this.front),
          paused: this.front.paused,
          errorCode: this.front.error?.code
        },
        备用解码器: spare
          ? {
            readyState: spare.readyState,
            networkState: spare.networkState,
            seeking: spare.seeking,
            videoWidth: spare.videoWidth,
            位置秒: at(spare),
            偏差帧: off(spare),
            paused: spare.paused
          }
          : '(没有)',
        front连击帧: this.frontOnTimeStreak,
        放手阈值帧: SPARE_RELEASE_STREAK,
        当前解码器数: this.extraVideos.size
      }
    }
  }

  private hasFrameAt(el: HTMLVideoElement, target: number): boolean {
    return (
      !el.seeking &&
      el.readyState >= 2 &&
      el.videoWidth > 0 &&
      Math.abs(el.currentTime - target) < this.frameEps()
    )
  }

  private cancelBackVfc(): void {
    if (this.backVfc && typeof this.back.cancelVideoFrameCallback === 'function') {
      this.back.cancelVideoFrameCallback(this.backVfc)
    }
    this.backVfc = 0
    if (this.backPromoteTimer) {
      window.clearTimeout(this.backPromoteTimer)
      this.backPromoteTimer = 0
    }
  }

  private queueSeek(target: number, reason: string, role: string, current: number): void {
    this.seekQueuedSec = target
    previewLog.stats.seeksQueued += 1
    previewLog.log('seek', 'debug', 'queue', { target, reason, role, current })
  }

  /** back 是不是真的「解到目标帧了」——不是「能不能画」。 */
  private backAtTarget(): boolean {
    return (
      !this.back.seeking &&
      this.back.readyState >= 2 &&
      this.back.videoWidth > 0 &&
      Math.abs(this.back.currentTime - this.backWantSec) <= this.sourceTolerance()
    )
  }

  /**
   * 兜底轮询：到位就提升，没到位就在预算内继续等。
   * 关键是「没到位时绝不提升」——提升一个还在 seek 的解码器就是画面回跳的根源。
   */
  private pollBackReady(gen: number): void {
    this.backPromoteTimer = 0
    if (this.backReady || gen !== this.backSeekGen) return
    if (this.backAtTarget()) {
      this.promoteBack('ready')
      return
    }
    const waited = performance.now() - this.backWaitStartedAt
    if (waited < BACK_PROMOTE_BUDGET_MS) {
      this.backPromoteTimer = window.setTimeout(() => this.pollBackReady(gen), BACK_PROMOTE_STEP_MS)
      return
    }
    // 预算耗尽。宁可拿一个时间对不上的旧帧顶住也别黑屏，但必须记下来：
    // 这条日志出现得多就说明素材解码太慢，该上代理（设置 → 代理素材）。
    const drawable = this.back.videoWidth > 0 && this.back.readyState >= 2
    previewLog.warn('seek', `等了 ${Math.round(waited)}ms 备用解码器仍未到位`, {
      想去: Number(this.backWantSec.toFixed(3)),
      实际在: Number(this.back.currentTime.toFixed(3)),
      偏差秒: Number(Math.abs(this.back.currentTime - this.backWantSec).toFixed(3)),
      seeking: this.back.seeking,
      readyState: this.back.readyState,
      处理: drawable ? '用当前这一帧顶住（画面可能不准）' : '放弃提升，保留上一帧',
      提示: '这条反复出现说明素材解码太慢，开启代理素材（设置 → 代理素材）能显著改善'
    })
    previewLog.count('seek.backTimeoutStale')
    if (drawable) this.promoteBack('timeout-stale')
  }

  private assignTime(el: HTMLVideoElement, target: number, reason: string): void {
    try {
      const from = el.currentTime
      this.seekStartedAt = performance.now()
      if (el === this.back) {
        this.cancelBackVfc()
        this.backReady = false
        this.backWantSec = target
        this.backWaitStartedAt = performance.now()
        this.backSeekGen += 1
        el.dataset.seekGen = String(this.backSeekGen)
        const gen = this.backSeekGen
        /**
         * 首选信号：requestVideoFrameCallback 只在「真有一帧被呈现出来」时回调，
         * 比 seeked 更准（seeked 只保证 currentTime 到了，帧不一定可画）。
         * 这套机制之前有 cancelBackVfc 的清理代码，但从来没有人注册过回调。
         */
        if (typeof this.back.requestVideoFrameCallback === 'function') {
          this.backVfc = this.back.requestVideoFrameCallback(() => {
            this.backVfc = 0
            if (gen !== this.backSeekGen || this.backReady) return
            if (this.backAtTarget()) this.promoteBack('vfc')
            // 呈现的帧还不是目标帧（长 GOP 时会先吐出中间帧）：交给轮询继续等
          })
        }
        this.backPromoteTimer = window.setTimeout(() => this.pollBackReady(gen), BACK_PROMOTE_STEP_MS)
      }
      el.currentTime = target
      previewLog.stats.seeksIssued += 1
      previewLog.log('seek', 'info', 'issue', {
        target: Number(target.toFixed(3)),
        from: Number(from.toFixed(3)),
        reason,
        role: el === this.front ? 'front' : 'back',
        rs: el.readyState
      })
    } catch (error) {
      previewLog.log('seek', 'error', 'issue-fail', { reason, err: String(error) })
    }
  }

  private swapDecoders(): void {
    const prev = this.front
    this.front = this.back
    this.back = prev
    this.back.muted = true
    this.back.volume = 0
    this.back.pause()
  }

  private promoteBack(reason: string): void {
    if (this.backReady) return
    if (this.back.videoWidth <= 0 && this.back.readyState < 2) {
      previewLog.log('seek', 'debug', 'promote-wait', { reason, rs: this.back.readyState })
      return
    }
    // 除了明确的「预算耗尽只能凑」，其它路径一律要求 back 真的解到目标帧了。
    // 少了这道门，一个还在 seek 的解码器会被推上台，画面就会黑一下或往回跳。
    if (reason !== 'timeout-stale' && !this.backAtTarget()) {
      previewLog.log('seek', 'debug', 'promote-skip', {
        reason,
        原因: '备用解码器还没解到目标帧',
        想去: Number(this.backWantSec.toFixed(3)),
        实际在: Number(this.back.currentTime.toFixed(3)),
        seeking: this.back.seeking,
        rs: this.back.readyState
      })
      previewLog.count('seek.promoteSkipped')
      return
    }
    this.backReady = true
    this.cancelBackVfc()
    this.swapDecoders()
    previewLog.log('seek', 'info', 'swap', {
      reason,
      t: Number(this.front.currentTime.toFixed(3)),
      queued: this.seekQueuedSec,
      等待ms: this.backWaitStartedAt ? Math.round(performance.now() - this.backWaitStartedAt) : undefined
    })
    void this.drawFrame(this.clock.frame, { preview: true, skipSeek: true, presentOnly: true })
    if (this.seekQueuedSec != null) {
      const next = this.seekQueuedSec
      this.seekQueuedSec = null
      this.issueSeek(next, 'queued')
    }
  }

  private issueSeek(want: number, reason: string): void {
    if (!Number.isFinite(want)) return
    const target = Math.max(0, want)
    /**
     * 导出：只用 front，不走「后台解码器 + 乐观提升」那条路。
     *
     * 那条路是为手感设计的：back 解到位就换上台，没解到位就用超时兜底先顶一帧旧的。
     * 「先顶一帧旧的」在导出里就是一个错帧，而且 promoteBack 是异步的、
     * settleSources 等不到它 —— 单条路径才能保证「等到位」这件事是可验证的。
     */
    if (this.exporting) {
      if (this.hasFrameAt(this.front, target)) return
      if (this.front.seeking) {
        this.queueSeek(target, reason, 'front-export', this.front.currentTime)
        return
      }
      this.assignTime(this.front, target, reason)
      return
    }
    if (this.clock.playing) {
      if (this.front.seeking) {
        this.queueSeek(target, reason, 'front', this.front.currentTime)
        return
      }
      if (this.hasFrameAt(this.front, target)) return
      this.assignTime(this.front, target, reason)
      return
    }

    if (this.hasFrameAt(this.front, target)) return

    const backLive = this.back.readyState >= 1 && Boolean(this.back.src)
    if (backLive) {
      if (this.hasFrameAt(this.back, target)) {
        this.backReady = false
        // backWantSec 要先跟上：promoteBack 的到位检查是拿它比的，
        // 不更新会被判成「还没解到目标帧」而白白跳过这次免费的提升。
        this.backWantSec = target
        this.promoteBack('already')
        return
      }
      if (this.back.seeking) {
        this.queueSeek(target, reason, 'back', this.back.currentTime)
        return
      }
      this.assignTime(this.back, target, reason)
      return
    }

    if (this.front.seeking) {
      this.queueSeek(target, reason, 'front-fallback', this.front.currentTime)
      return
    }
    this.assignTime(this.front, target, reason)
  }

  private async loadStill(src: string): Promise<HTMLImageElement | null> {
    /**
     * 字幕素材没有文件（path 是 `kb-caption:<id>`，画面由 paintSubtitleText 现画），不能当图片去取。
     *
     * 字幕和图片同属「静帧」（isStillAsset），预取 / 顶层 / 转场两侧好几处都会顺手 loadStill，
     * 每次都发一条注定被拒的 kb-media 请求（带 crossOrigin 和不带各一次），失败又不进缓存、下一帧再来 ——
     * 日志里一天 1054 条「路径不在允许读取的范围内」全是它。
     */
    if (src.includes('kb-caption')) return null
    if (this.released) return null
    const generation = this.stillGeneration
    const cached = this.stills.get(src)
    if (cached && cached.naturalWidth > 0) return cached
    // 同一张图可能被多个层同时请求（字幕轨 + 贴纸 + 转场两侧），共用一个 promise：
    // 既避免重复解码，也让导出侧有一个「这张图还没好」的等待点
    const inflight = this.stillPending.get(src)
    if (inflight) return inflight
    const tryLoad = (cors: boolean): Promise<HTMLImageElement> =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image()
        if (cors) el.crossOrigin = 'anonymous'
        el.onload = () => resolve(el)
        el.onerror = () => reject(new Error(src))
        el.src = src
      })
    const job = (async (): Promise<HTMLImageElement | null> => {
      // 个别环境下自定义协议 + crossOrigin 可能加载失败，退回普通加载再试一次
      const image = (await tryLoad(true).catch(() => null)) ?? (await tryLoad(false).catch(() => null))
      if (this.released || generation !== this.stillGeneration) return null
      if (image) {
        this.stills.set(src, image)
        this.stillFailed.delete(src)
      } else this.stillFailed.add(src)
      return image
    })()
    this.stillPending.set(src, job)
    try {
      return await job
    } finally {
      if (this.stillPending.get(src) === job) this.stillPending.delete(src)
    }
  }

  private onExtraSeeked = (): void => {
    if (this.clock.playing) return
    /**
     * 导出时不要这种「seek 完了顺手补一帧」的游离重绘。
     *
     * 它会递增 drawToken，而 renderExportFrame 正在进行的那次 drawFrame 会在
     * token 检查处早退 —— 结果是这一帧只画了一半就被写进成品。
     * 导出的取帧节奏完全由 renderExportFrame 掌握，不需要任何人帮忙补画。
     */
    if (this.exporting) return
    if (this.extraSeekTimer) return
    this.extraSeekTimer = window.setTimeout(() => {
      this.extraSeekTimer = 0
      void this.drawFrame(this.clock.frame, { preview: true, skipSeek: true, presentOnly: true })
    }, 32)
  }

  private onExtraLoaded = (event: Event): void => {
    const el = event.currentTarget as HTMLVideoElement
    const id = el.dataset.clipId
    if (!id) return
    const want = this.extraWanted.get(id)
    if (want != null && !el.seeking && Math.abs(el.currentTime - want) > this.frameEps()) {
      try {
        el.currentTime = want
      } catch (error) {
        previewLog.error('extra', 'loadeddata 后定位失败', error, {
          clipId: id,
          want: Number(want.toFixed(3)),
          readyState: el.readyState
        })
      }
    }
    this.onExtraSeeked()
  }

  private extraVideo(clipId: string, src: string): HTMLVideoElement {
    let el = this.extraVideos.get(clipId)
    if (!el) {
      el = createPreviewVideo()
      el.dataset.clipId = clipId
      el.addEventListener('seeked', this.onExtraSeeked)
      el.addEventListener('loadeddata', this.onExtraLoaded)
      this.extraVideos.set(clipId, el)
    }
    if (el.dataset.src !== src) {
      el.dataset.src = src
      el.crossOrigin = 'anonymous'
      el.src = src
      el.load()
    }
    return el
  }

  /**
   * 只加载 + 定位，不播放。用于转场两侧的预热：
   * 等到过渡开始那一帧才建 video，它 readyState 一到 2 就会被拿去画，
   * 而此时 currentTime 还是 0 —— 画面直接跳到片段开头再弹回来，这就是边界上的抽搐。
   */
  private warmExtra(el: HTMLVideoElement, timeSec: number): void {
    if (!Number.isFinite(timeSec)) return
    if (!el.paused) el.pause()
    // readyState < 1 时先记在 extraWanted 里，loadeddata 回调会替我们定位
    if (el.readyState < 1 || el.seeking) return
    if (Math.abs(el.currentTime - timeSec) <= this.frameEps() * 2.5) return
    try {
      el.currentTime = Math.max(0, timeSec)
    } catch (error) {
      previewLog.error('extra', '转场预热定位失败', error, {
        clipId: el.dataset.clipId,
        want: Number(timeSec.toFixed(3)),
        readyState: el.readyState
      })
    }
  }

  /** 提前把即将用到的转场两侧解码器加载并定位好（默认往前看 1.2 秒）。 */
  private prerollTransitions(frame: number, keep: Set<string>): void {
    const timeline = getTimeline(this.project, this.timelineId)
    if (!timeline) return
    const fps = Math.max(1, this.project.fps)
    const horizon = Math.round(fps * 1.2)
    for (const item of listAttachedTransitions(timeline.clips, this.project.assets, fps)) {
      const plan = item.plan
      if (!plan) continue
      const at = plan.window.startFrame
      // 已经进入过渡的，正常路径会接管；太远的还不用预热
      if (at <= frame || at > frame + horizon) continue
      const pair = this.retimePair(pairFromPlan(plan, at, fps), at)
      if (!pair) continue
      for (const side of [pair.out, pair.inn]) {
        if (!side) continue
        if (isCompoundAsset(side.asset.kind) || isStillAsset(side.asset.kind)) continue
        // 新解码器不需要「提前把 video 定位好」这种预热：它的预热是解帧进缓存（见 pullFrames）
        if (this.pullable(side.asset)) continue
        // 这一侧当前帧已经在用了（它同时是正在进行的那个转场的一侧、或是别的画面层）：
        // 不能把它的定位抢到未来去，否则当前这一帧就取到错帧、还会被 warmExtra 暂停住
        if (keep.has(side.clip.id)) continue
        keep.add(side.clip.id)
        this.extraWanted.set(side.clip.id, side.sourceTimeSec)
        const src = this.sourceUrlOf(side.asset)
        this.warmExtra(this.extraVideo(side.clip.id, src), side.sourceTimeSec)
      }
    }
  }

  /** 转场两侧是不是都已经有能画的画面（黑场侧不算，它本来就什么都不画）。 */
  private transitionSidesReady(pair: TransitionPair | null): boolean {
    if (!pair) return false
    for (const side of [pair.out, pair.inn]) {
      if (!side) continue
      // 复合片段由子引擎渲染，不占这里的解码器
      if (isCompoundAsset(side.asset.kind)) continue
      if (isStillAsset(side.asset.kind)) {
        const still = this.stills.get(this.sourceUrlOf(side.asset))
        if (!still || still.naturalWidth <= 0) return false
        continue
      }
      const el = this.extraVideos.get(side.clip.id)
      if (!el || el.videoWidth <= 0 || el.readyState < 2) return false
    }
    return true
  }

  private syncExtra(el: HTMLVideoElement, timeSec: number, tolerance = 0.35): void {
    if (!Number.isFinite(timeSec)) return
    if (el.readyState < 1) return
    const drift = Math.abs(el.currentTime - timeSec)
    if (this.clock.playing) {
      if (drift > tolerance && !el.seeking) {
        previewLog.count('extra.driftCorrect')
        try {
          el.currentTime = timeSec
        } catch (error) {
          previewLog.error('extra', '播放中纠偏失败', error, {
            clipId: el.dataset.clipId,
            want: Number(timeSec.toFixed(3)),
            drift: Number(drift.toFixed(3)),
            readyState: el.readyState
          })
        }
      }
      if (el.paused) {
        void el.play().catch((error: unknown) => {
          // 自动播放被拒 / 源失效都会走到这里。这一路是转场两侧的画面源，
          // 播不起来就会定格，必须留痕。
          previewLog.error('extra', 'play() 被拒绝', error, {
            clipId: el.dataset.clipId,
            readyState: el.readyState
          })
        })
      }
      return
    }
    if (!el.paused) el.pause()
    if (el.seeking || drift <= this.frameEps() * 2.5) return
    try {
      el.currentTime = timeSec
    } catch (error) {
      previewLog.error('extra', '静止态定位失败', error, {
        clipId: el.dataset.clipId,
        want: Number(timeSec.toFixed(3)),
        readyState: el.readyState
      })
    }
  }

  private pauseExtras(): void {
    for (const el of this.extraVideos.values()) el.pause()
  }

  private pruneExtras(keep: Set<string>): void {
    for (const [id, el] of this.extraVideos) {
      if (keep.has(id)) continue
      el.removeEventListener('seeked', this.onExtraSeeked)
      el.removeEventListener('loadeddata', this.onExtraLoaded)
      el.pause()
      el.removeAttribute('src')
      el.load()
      this.extraVideos.delete(id)
      this.extraWanted.delete(id)
      this.transitionLocked.delete(id)
      previewLog.count('extra.pruned')
    }
    // 解码器数量是内存和 GPU 压力的直接来源，涨上去不下来就是泄漏
    if (this.extraVideos.size > 8) {
      previewLog.warn('extra', '备用解码器偏多，可能有未释放的层', {
        count: this.extraVideos.size,
        ids: [...this.extraVideos.keys()].slice(0, 12)
      })
    }
  }

  /** 链式渲染用的中间画布（两块来回倒）。 */
  private chainStage(slot: 0 | 1): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
    const W = Math.max(1, this.canvas.width)
    const H = Math.max(1, this.canvas.height)
    let entry = this.chains[slot]
    if (!entry) {
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d', { alpha: true, willReadFrequently: true })
      if (!ctx) return null
      entry = { canvas, ctx }
      this.chains[slot] = entry
    }
    if (entry.canvas.width !== W || entry.canvas.height !== H) {
      entry.canvas.width = W
      entry.canvas.height = H
    }
    entry.ctx.setTransform(1, 0, 0, 1, 0, 0)
    entry.ctx.clearRect(0, 0, W, H)
    return entry
  }

  /**
   * 按「轮次」把效果叠到一层画面上。
   * 一轮 = 一次 blitWithEffects（组内还是按引擎固定管线折叠）；
   * 多轮之间用中间画布串起来，后一轮的输入是前一轮的结果 —— 这就是复合片段要的嵌套语义。
   */
  /**
   * `singleDraw`：drawSource 只是一次 `drawImage`、不改画布状态（视频 / 图片 / GL 结果都是）。
   * 这时纯变换 / 动画 / 不透明度的效果链可以直接画进目标，不经过 work 中间画布（见 blitWithEffects）。
   * 动效、贴纸这种一层里画几十个图元的不能标：整层透明度 / 混合模式要先合成整层再统一作用。
   */
  private paintWithPasses(
    ctx: CanvasRenderingContext2D,
    box: DrawBox,
    opacity: number,
    passes: AppliedEffect[][],
    drawSource: (layer: CanvasRenderingContext2D, dest: DrawBox) => void,
    singleDraw = false
  ): void {
    const fx = this.getFx()
    const work = this.fxCanvas
    if (!fx || !work || passes.length === 0) {
      // 没有效果（或拿不到离屏画布）：直接画
      ctx.save()
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = Math.min(1, Math.max(0, opacity))
      drawSource(ctx, box)
      ctx.restore()
      return
    }
    const W = this.canvas.width
    const H = this.canvas.height
    let currentBox = box
    let draw = drawSource
    let simple = singleDraw
    for (let i = 0; i < passes.length - 1; i += 1) {
      const stage = this.chainStage((i % 2) as 0 | 1)
      if (!stage) break
      const from = draw
      const fromBox = currentBox
      blitWithEffects(stage.ctx, work, fx, fromBox, 1, passes[i], from, this.showGuides(), simple)
      const staged = stage.canvas
      // 中间结果已经是整屏画布，后一轮按整屏 1:1 取用
      currentBox = { x: 0, y: 0, w: W, h: H }
      draw = (layer, dest) => layer.drawImage(staged, dest.x, dest.y, dest.w, dest.h)
      simple = true
    }
    blitWithEffects(
      ctx,
      work,
      fx,
      currentBox,
      opacity,
      passes[passes.length - 1],
      draw,
      this.showGuides(),
      simple
    )
  }

  /**
   * 把这一串效果转成 GL 侧的 item（参数已按 Canvas2D 的规则取好默认值）。
   *
   * 参数默认值的取法必须和 Canvas2D 侧完全一致，见 glEffectNeedsMerge 的注释：
   * effects.ts 里的效果会合并效果定义默认值，fxMore.ts 里的不会。
   * 统一处理会让其中一批在「参数没设过」时取到不同的默认值，画面就对不上。
   *
   * 必须排在 `canHandle` **之前**：有些效果是逐实例判断能不能上 GL 的
   * （遮罩开了边缘描边/毛化就不行），那个判断要读合并后的参数值。
   */
  private glItemsOf(pass: AppliedEffect[]): GlEffectItem[] {
    return pass.map((item) => {
      const def = glEffectNeedsMerge(item.id) ? effectAssetById(item.id) : undefined
      const values = def ? mergeEffectParams(def, item.params) : { ...(item.params ?? {}) }
      const out: GlEffectItem = {
        id: item.id,
        values,
        progress: item.progress ?? 0,
        time: item.time ?? 0,
        // 按画面计时的效果（色彩还原「每段画面重新还原」）要用；CPU 侧从 AppliedEffect 上读同名字段
        duration: item.duration,
        frameSec: item.frameSec,
        winStart: item.winStart,
        winEnd: item.winEnd
      }
      // 人脸类效果：这一帧的五官点按当帧素材时间取好（还没加载完 / 没有这一帧 = 原样通过）
      if (FACE_IDS.has(item.id)) {
        const face = faceMeshFor(item, values)
        out.face = face && face !== 'pending' ? face : null
      }
      return out
    })
  }

  /**
   * GL 只吃能直接上传成纹理的源。
   *
   * `ImageBitmap` 必须在列 —— 解码器（`@kb/frame-source`）拉出来的帧就是这个类型。
   * 漏掉它的后果不是画面错，而是**静默降速**：pullable 素材的整条效果链会退回 Canvas2D，
   * 日志里看不出异常，只有 `glPasses` 归零和帧时间变长。
   * 它其实是最理想的上传源：本来就在 GPU 侧、不可变、没有 `readyState` 这种时序坑。
   *
   * `SVGImageElement` 上传行为不依赖实现，`VideoFrame` 这条路我们不产出，都排除掉。
   */
  private glUploadable(source: CanvasImageSource): source is GlUploadSource {
    return (
      source instanceof HTMLVideoElement ||
      source instanceof HTMLImageElement ||
      source instanceof HTMLCanvasElement ||
      (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap)
    )
  }

  /**
   * 跑一串 GL 效果，返回 GL 的输出画布和结果所在的矩形（尺寸 = box 取整）。失败返回 null。
   *
   * 返回的是 `GlStage` 内部复用的画布，调用方必须在下一次 `render` 之前把它 drawImage 走，
   * 而且要按矩形取（画布只增不减，见 GlPingPong.presentToCanvas）。
   */
  private renderGlItems(
    source: GlUploadSource,
    srcW: number,
    srcH: number,
    box: DrawBox,
    items: readonly GlEffectItem[]
  ): GlRenderOutput | null {
    const width = Math.max(1, Math.round(box.w))
    const height = Math.max(1, Math.round(box.h))
    /**
     * 画布几何：遮罩类效果的坐标系是**整块画布**，不是这一层的绘制框。
     * 不传这个，素材没铺满画布时遮罩会整体偏移（且静默）。见 GlFrameGeometry。
     */
    const out = this.glStage.render(source, srcW, srcH, width, height, items, {
      canvasWidth: this.canvas.width,
      canvasHeight: this.canvas.height,
      boxX: box.x,
      boxY: box.y
    })
    if (!out) return null
    previewLog.stats.glPasses += items.length
    return out
  }

  /**
   * 尝试用 WebGL 跑这一串效果。
   *
   * 成功返回 true（画面已经画进 ctx），失败返回 false 让调用方走 Canvas2D。
   *
   * 两条路：
   * 1. **全 GL** —— 整串都已迁移、且没有 dest 阶段效果。GL 出图后直接 drawImage 进 ctx。
   * 2. **混合** —— 见 `tryPaintVisualGlHybrid`。逐像素那一段交给 GL，剩下的交回 Canvas2D。
   *
   * 多轮（复合效果链）两条路都不走：中间结果要在 GL 和 Canvas2D 之间来回搬，
   * 每次来回都是一次 GPU↔CPU 传输，反而更慢。
   *
   * 这样最坏情况是没提速，不会出现画面不一致。
   */
  private tryPaintVisualGl(
    ctx: CanvasRenderingContext2D,
    source: CanvasImageSource,
    srcW: number,
    srcH: number,
    box: DrawBox,
    opacity: number,
    passes: AppliedEffect[][]
  ): boolean {
    if (passes.length !== 1) return false
    const all = passes[0]
    if (!all?.length) return false
    /**
     * AI 抠像（含跟随全局设置的 fx-auto-matte）应用之后结果已经烧进抠像素材，合成时它们什么都不做。
     * 可它们挂在链上，就会被当成「GL 管不了的效果」：抠像层的描边 / 调色走不了全 GL，
     * 只能绕一趟 Canvas2D 中间画布（要把画面从显存搬回内存）。判定前先把它们摘掉。
     */
    const pass = all.filter((item) => !isAiMattingEffect(item.id))
    // 滤镜 / 调色用上了「作用范围 · 强度 · 混合 · 渐入渐出」（fxAreaControls.ts）：GL 链不认这组控制，交给 Canvas2D 管线
    if (pass.some((item) => effectNeedsCanvas(item))) {
      previewLog.count('gl.skipAreaControls')
      return false
    }
    if (!pass.length) {
      // 只剩已烧进素材的抠像效果：等于没有效果，直接画
      ctx.save()
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = Math.min(1, Math.max(0, opacity))
      ctx.drawImage(source, box.x, box.y, box.w, box.h)
      ctx.restore()
      return true
    }
    /**
     * 插件效果和内置效果叠在同一层：整串交给 Canvas2D 管线。
     *
     * GL 链按数组顺序执行，Canvas2D 管线按固定阶段执行（插件着色器排在内置逐像素效果之后，
     * 见 plugins/pluginStage.ts）。混在一起时两条路的先后可能不同，插件着色器又是任意代码、
     * 和调色不一定可交换 —— 统一走 Canvas2D，画面才和效果面板、导出对得上。
     * 只挂插件效果的层照常走下面的全 GL 快路径。
     */
    const pluginCount = pass.reduce((count, item) => count + (isPluginEffectId(item.id) ? 1 : 0), 0)
    if (pluginCount && pluginCount !== pass.length) {
      previewLog.count('gl.pluginMixed')
      return false
    }
    if (!this.glUploadable(source)) return false
    const items = this.glItemsOf(pass)
    /** 逐项问一遍。`canHandle` 本身就是逐项 AND，所以拆成单项问是等价的。 */
    const glAble = items.map((item) => this.glStage.canHandle([item]))
    const hasDestStage = pass.some((item) => effectUsesDestStage(item.id))
    /**
     * 全 GL 快路径。
     *
     * dest 阶段（混合模式、整层不透明度、整层变换、黑边/边框/光斑这些叠加层）
     * 决定的是「这一层怎么合到目标画布上」，而 GL 只做像素处理那一段 ——
     * 整串交给它就会静默丢掉这些语义（最明显的是混合模式退回普通叠加）。
     * 所以链里只要有一个 dest 阶段效果，全 GL 这条路就走不了（但混合那条可以，
     * 因为那边 dest 阶段效果留在 Canvas2D 后缀里，由 blitWithEffects 正常处理）。
     *
     * 当前 GL_EFFECTS 表里恰好一个 dest 阶段效果都没有，所以 `glAble.every` 通过时
     * `hasDestStage` 必然为假；这条判断是把那个巧合变成显式约束。
     */
    if (glAble.every(Boolean) && !hasDestStage) {
      const out = this.renderGlItems(source, srcW, srcH, box, items)
      if (!out) return false
      ctx.save()
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = Math.min(1, Math.max(0, opacity))
      ctx.drawImage(out.canvas, out.sx, out.sy, out.sw, out.sh, box.x, box.y, box.w, box.h)
      ctx.restore()
      previewLog.count('gl.fullPass')
      return true
    }
    if (hasDestStage) previewLog.count('gl.skipDestStage')
    return this.tryPaintVisualGlHybrid(ctx, source, srcW, srcH, box, opacity, pass, items, glAble)
  }

  /**
   * 混合渲染：GL 跑「逐像素阶段」那一段，输出当作源交给 Canvas2D 管线跑剩下的。
   *
   * 治的是这种链：**带边缘描边的遮罩 + 一串调色**。描边是矢量绘制（沿扰动路径累积弧长的
   * 虚线、按顶点下标打的毛刺），上不了 GL，于是整串退回 Canvas2D —— 连那串本来能在 GPU 上
   * 一个 pass 搞定的调色，也要跟着走一次全画框的 `getImageData`/`putImageData`。
   * 没理由为了描边把调色也拖下水。
   *
   * ## 为什么拆开画面不变
   *
   * `blitWithEffects` 不按数组顺序执行，而是按**固定阶段**执行：
   *
   *   foldMirror → drawSource → applyReflectMirror → applyPixels → applyCropOnWork
   *   → 各类遮罩 → 各类版式/变形 → applyAnimMasks → dest 阶段
   *
   * 数组顺序只在**同一阶段内部**才决定先后（`applyPixels` 按数组顺序遍历效果）。
   * 所以只要满足下面三条，把逐像素那一段整体搬到 GL 前面跑，执行顺序完全不变：
   *
   * 1. 链里的逐像素阶段效果**全部**能上 GL —— 于是 `applyPixels` 整段被 GL 替代，
   *    段内顺序天然保持，后缀里也不会再有第二次 `getImageData`（收益才是确定的）。
   * 2. 至少有一个逐像素效果可搬，且后缀非空 —— 否则该走全 GL 或全 Canvas2D 那两条路。
   * 3. 后缀里没有跑在逐像素阶段**之前**的效果（`fx-flipview` 的镜像折叠、`fx-mirror`
   *    的反射拼贴）。这两个原本读的是**未经调色**的像素，搬完 GL 再让它们读就读到调色后的了。
   *
   * 后缀里剩下的效果（遮罩、裁剪、版式、motion、dest 阶段）所属阶段都排在逐像素之后，
   * 顺序不受影响。
   */
  private tryPaintVisualGlHybrid(
    ctx: CanvasRenderingContext2D,
    source: GlUploadSource,
    srcW: number,
    srcH: number,
    box: DrawBox,
    opacity: number,
    pass: AppliedEffect[],
    items: readonly GlEffectItem[],
    glAble: boolean[]
  ): boolean {
    const runItems: GlEffectItem[] = []
    const rest: AppliedEffect[] = []
    let pixelStageCount = 0
    for (let i = 0; i < pass.length; i += 1) {
      const item = pass[i]
      if (effectIsPixelStage(item.id)) {
        pixelStageCount += 1
        if (glAble[i]) {
          runItems.push(items[i])
          continue
        }
      }
      rest.push(item)
    }
    // 条件 1：逐像素那一段必须整段能上 GL，否则后缀还要再跑一次 getImageData，收益不确定
    if (!runItems.length || runItems.length !== pixelStageCount) {
      previewLog.count(runItems.length ? 'gl.hybridPixelStagePartial' : 'gl.hybridNoPixelStage')
      return false
    }
    // 条件 2：后缀空的话应该走全 GL 那条路（走到这里说明被 dest 阶段拦了，那就不该拆）
    if (!rest.length) return false
    // 条件 3：镜像折叠 / 反射拼贴跑在逐像素之前，留在后缀里会读到已经调过色的像素
    if (rest.some((item) => effectRunsBeforePixelStage(item.id))) {
      previewLog.count('gl.hybridPreStageBlocked')
      return false
    }
    const out = this.renderGlItems(source, srcW, srcH, box, runItems)
    if (!out) return false
    /**
     * GL 的输出画布当作这一层的「源」。
     *
     * `out` 是 GlStage 内部复用的画布，但 `blitWithEffects` 一路都不碰 GL，
     * 所以在它把 `out` 画进 work 之前不会被下一次 render 覆盖。
     *
     * 源是一次 drawImage（singleDraw）：后缀只剩变换 / 动画 / 不透明度这类时，blitWithEffects 直接把
     * GL 结果按变换画进目标，不再先倒进软件 work 画布（那一趟是整帧 GPU→CPU 回读再上传，
     * 「调色 + 变换填满」的 B-roll 每帧都要付）。
     */
    this.paintWithPasses(
      ctx,
      box,
      opacity,
      [rest],
      (layer, dest) => {
        layer.drawImage(out.canvas, out.sx, out.sy, out.sw, out.sh, dest.x, dest.y, dest.w, dest.h)
      },
      true
    )
    previewLog.count('gl.hybrid')
    return true
  }

  private paintVisual(
    ctx: CanvasRenderingContext2D,
    source: CanvasImageSource,
    srcW: number,
    srcH: number,
    opacity: number,
    passes: AppliedEffect[][] = []
  ): void {
    if (srcW <= 0 || srcH <= 0) return
    const box = containRect(srcW, srcH, this.canvas.width, this.canvas.height)
    if (this.tryPaintVisualGl(ctx, source, srcW, srcH, box, opacity, passes)) return
    this.paintWithPasses(
      ctx,
      box,
      opacity,
      passes,
      (layer, dest) => {
        layer.drawImage(source, dest.x, dest.y, dest.w, dest.h)
      },
      true
    )
  }

  /**
   * 只解析这一帧的合成结构，不绘制、不碰解码器。
   *
   * 导出前的自检用它：「这条时间线导出后会不会少东西」这个问题，靠人工核对时间线
   * 是不可能答清楚的（效果作用目标、转场能不能解出两侧、关键帧参数名对不对，
   * 都要跑一遍真实的层序规则才知道）。让引擎自己报，用的就是绘制时那一套判据，
   * 不会出现「自检说没问题、实际画出来少一层」。
   */
  auditFrame(frame: number): FrameAudit {
    const timeline = getTimeline(this.project, this.timelineId)
    const soloVideo = videoSoloActive(timeline.tracks)
    const soloSubtitle = subtitleSoloActive(timeline.tracks)
    const trackIndex = new Map(timeline.tracks.map((track, index) => [track.id, index]))
    // 和 drawFrame 同一套栈（含素材位标记），否则被收进素材位的层会被当成效果目标
    const stack = this.fillMaterialSlots(this.stackAtFrame(timeline.tracks, frame, soloVideo, soloSubtitle, trackIndex), false).stack

    const layers: FrameAudit['layers'] = []
    const deadEffects: string[] = []
    const keyframed: FrameAudit['keyframed'] = []
    /**
     * 交接点转场不是图层，所以不能从 stack 里数。直接问时间线：
     * 这一帧挂了几条转场（transitionLayers），其中有几条真的解出了窗口并盖住本帧。
     */
    const attachedHere = listAttachedTransitions(
      timeline.clips,
      this.project.assets,
      this.project.fps
    ).filter((item) => item.plan && pairFromPlan(item.plan, frame, this.project.fps))
    const transitionLayers = attachedHere.length
    const transitionResolved = attachedHere.some((item) => Boolean(item.plan?.out || item.plan?.inn))

    for (let i = 0; i < stack.length; i += 1) {
      const item = stack[i]
      const isChain = isEffectChainAsset(item.asset)
      const rounds = this.effectPassesAt(stack, i, frame, trackIndex.get(item.clip.trackId) ?? i).length
      layers.push({
        kind: isChain ? 'effect-chain' : item.asset.kind,
        name: item.asset.name,
        clipId: item.clip.id,
        trackId: item.clip.trackId,
        rounds,
        opacity: item.opacity
      })
      if ((isEffectAsset(item.asset.kind) || isChain) && !EB8_MV_IDS.has(item.clip.effect?.id ?? effectIdFromPath(item.asset.path) ?? '') && effectTargetIndex(stack, i) < 0) {
        deadEffects.push(`${item.asset.name}（${item.clip.id}）`)
      }
      const tracks = item.clip.paramTracks
      if (tracks && Object.keys(tracks).length) {
        keyframed.push({
          clipId: item.clip.id,
          kind: item.asset.kind,
          params: Object.keys(tracks)
        })
      }
    }

    return { frame, layers, deadEffects, keyframed, transitionLayers, transitionResolved }
  }

  // A still, font or panel refresh during a paused seek must not cancel
  // the load that is responsible for positioning the decoder. Otherwise the
  // draw token changes, the only real seek is dropped, and frame zero sticks.
  private pausedDraw?: {frame:number; refresh:boolean}

  async drawFrame(frame: number, options?: DrawFrameOptions): Promise<void> {
    if (!this.clock.playing && !this.exporting && options?.presentOnly && this.pausedDraw?.frame===frame) {
      this.pausedDraw.refresh=true
      return
    }
    if (this.clock.playing || this.exporting || options?.skipSeek || options?.prepareOnly || options?.presentOnly) {
      return this.drawFrameNow(frame,options)
    }
    const pending={frame,refresh:false}
    this.pausedDraw=pending
    try {
      await this.drawFrameNow(frame,options)
    } finally {
      if(this.pausedDraw===pending) {
        this.pausedDraw=undefined
        if(pending.refresh && !this.released && !this.clock.playing && !this.exporting && this.clock.frame===frame) {
          this.requestPresent(frame)
        }
      }
    }
  }

  private async drawFrameNow(frame: number, options?: DrawFrameOptions): Promise<void> {
    const started = performance.now()
    /**
     * 导出期间忽略所有「只补画一帧」的游离请求。
     *
     * 引擎里有八处这样的回调（seek 完成、静帧加载好、转场两侧就绪…），它们对预览是
     * 必要的，但对导出是有害的：每一次都会 `++this.drawToken`，而
     * `renderExportFrame` 正在 await 的那次 drawFrame 会在 token 检查处早退 ——
     * 结果就是往成品里写进一帧只画了一半的画面。
     *
     * 判据用 presentOnly：导出自己的两次 drawFrame 都不带这个标志，
     * 所以这一条守卫精准地只挡住游离重绘。
     */
    if (options?.presentOnly && this.exporting) {
      previewLog.count('draw.exportSkipPresent')
      return
    }
    const token = ++this.drawToken
    const preview = Boolean(options?.preview)
    const skipSeek = Boolean(options?.skipSeek)
    const presentOnly = Boolean(options?.presentOnly)
    const prepareOnly = Boolean(options?.prepareOnly)
    const ctx = this.getCtx()
    if (!ctx) return
    if (!preview && !this.clock.playing) {
      previewLog.log('draw', 'debug', 'begin', {
        frame,
        preview,
        skipSeek,
        presentOnly,
        prepareOnly,
        token,
        seeking: this.front.seeking,
        backSeeking: this.back.seeking,
        rs: this.front.readyState
      })
    }

    /**
     * 逐帧分段计时。每调一次记录「上一个检查点到现在」的耗时，
     * 于是 avgDrawMs 偏高时能直接从耗时排行里看出是哪一段拖的，
     * 不用再靠猜（解码等待？复合片段？效果合成？转场？）。
     * 早退分支自然不会记录后面的段，这正是我们想要的。
     */
    let stageAt = started
    // 准备遍与合成遍分桶记录，否则两遍的耗时混在一个桶里，看不出哪一遍在拖
    const stageBucket = prepareOnly ? 'prep' : 'draw'
    const stage = (name: string, budgetMs = 8): void => {
      const at = performance.now()
      previewLog.record(`${stageBucket}.${name}`, at - stageAt, budgetMs)
      stageAt = at
    }

    const timeline = getTimeline(this.project, this.timelineId)
    const soloVideo = videoSoloActive(timeline.tracks)
    const soloSubtitle = subtitleSoloActive(timeline.tracks)
    const allLayers = getLayersAtFrame(this.project, frame, this.timelineId)
    // 只画某几条轨的子引擎（3D合成按层出图）：别的轨上的素材连帧都不取
    const onlyTracks = this.onlyTracks
    const layers = onlyTracks ? allLayers.filter((item) => onlyTracks.has(item.clip.trackId)) : allLayers
    const trackIndex = new Map(timeline.tracks.map((track, index) => [track.id, index]))
    // 素材位：带图片参数的包装从轨道上收素材，收进去的素材片段画在包装里（见 fillMaterialSlots）
    const materials = this.fillMaterialSlots(this.stackAtFrame(timeline.tracks, frame, soloVideo, soloSubtitle, trackIndex), true, frame)
    const stack = materials.stack
    // Adjacent slots can share the screen during a handoff. Rebuild the
    // outgoing picture from its own last frame even on a cold seek. Only
    // visuals are added to decoding, never to the current audio/layer stack.
    const heldPictures = new Map<string, MotionPicture>()
    const ends = new Map<string, { at: number; source: StackLayer[]; index: number }>()
    const endLayers: StackLayer[] = []
    if (materials.picks.size) {
      const active = new Set(stack.map(item => item.clip.id))
      const outgoing = [...materials.picks.values()]
        .filter(({ clip }) => !active.has(clip.id) && frame >= clipEndFrame(clip) && !this.plainStillSlots.has(clip.id))
        .sort((a, b) => clipEndFrame(b.clip) - clipEndFrame(a.clip))
      // The plate cache holds at most 12 simultaneous rendered sources.
      const slots = Math.max(1, 12 - [...materials.picks.values()].filter(
        ({clip, asset}) => asset.kind !== 'image' && active.has(clip.id)
      ).length)
      const byFrame = new Map<number, StackLayer[]>()
      for (const { clip } of outgoing.slice(0, slots)) {
        const at = clipEndFrame(clip) - 1
        const cached = this.materialPlates.get(clip.id)
        const meta = cached && this.materialPlateFrames.get(cached)
        if (cached && meta?.at === at && meta.w === this.canvas.width && meta.h === this.canvas.height) {
          this.materialPlates.delete(clip.id)
          this.materialPlates.set(clip.id, cached)
          heldPictures.set(clip.id, { image: cached, width: cached.width, height: cached.height })
          continue
        }
        let source = byFrame.get(at)
        if (!source) {
          const edge = this.stackAtFrame(timeline.tracks, at, soloVideo, soloSubtitle, trackIndex)
          source = this.fillMaterialSlots(edge, false, at).stack
          byFrame.set(at, source)
        }
        const index = source.findIndex(item => item.clip.id === clip.id)
        if (index < 0) continue
        ends.set(clip.id, { at, source, index })
        endLayers.push(source[index])
      }
    }
    const decodeLayers = endLayers.length ? [...layers, ...endLayers] : layers
    // 动效自己要画的素材画面（聊天里的视频 / 图片消息）：图片现在就排上解码，视频跟着下面的图层一起取
    const motionMedia = this.motionMediaAt(stack, frame)
    for (const item of motionMedia) if (item.asset.kind === 'image') this.warmStill(this.sourceUrlOf(item.asset))
    const visualLayers = stack.filter(
      (item) =>
        item.asset.kind !== 'motion' &&
        !isEffectAsset(item.asset.kind) &&
        !isStickerAsset(item.asset.kind) &&
        !isTransitionAsset(item.asset.kind) &&
        // 效果链复合片段不是画面层，它只是挂在下层画面上的一串效果
        !isEffectChainAsset(item.asset)
    )
    // topVideo 只能是真正的视频层：
    // - 图片/字幕是静帧，占了 video 分支会走 canDrawVideo(front) 失败后 continue，静帧永远画不出来（黑屏）
    // - 复合片段的 path 是 kb-compound:，当视频源加载必然失败，会把整块预览打成「无法预览」
    const topVideo =
      [...visualLayers]
        .reverse()
        .find((item) => !isStillAsset(item.asset.kind) && !isCompoundAsset(item.asset.kind)) ?? null
    const layer = topVideo ?? visualLayers.filter((item) => !isCompoundAsset(item.asset.kind)).at(-1) ?? null

    /**
     * 转场要在加载 front 之前先算出来：过渡期间画面来自两侧各自的解码器，
     * 这时候没必要为了 front 换源而阻塞整帧（那会在剪切点上卡一下）。
     *
     * 转场挂在相邻两段的交接点上（片段的 transitionOut / transitionIn），不是轨道上的层，
     * 所以这里不再扫图层栈找「转场层」，而是直接问时间线：这一帧被哪些交接点转场盖住。
     */
    const attached = listAttachedTransitions(timeline.clips, this.project.assets, this.project.fps)
    /** 挂在这一帧附近、但窗口没盖住这一帧的转场（诊断用）。 */
    let nearbyPlan: TransitionPlan | null = null
    const hits: ActiveTransition[] = []
    for (const item of attached) {
      if (!item.plan) continue
      const carrierTrack = timeline.tracks.find((track) => track.id === item.junction.trackId)
      if(item.strip){
        const controls=timeline.tracks.find(t=>t.id===item.strip!.trackId)
        if(!controls||controls.fxHidden)continue
      }
      // 被 solo / 隐藏过滤掉的轨道上的转场不参与这一帧；轨道的「隐藏效果」开关同样管转场
      if (!trackShowsVideo(carrierTrack, soloVideo, soloSubtitle) || carrierTrack?.fxHidden) continue
      const sidePair = this.retimePair(pairFromPlan(item.plan, frame, this.project.fps), frame)
      if (!sidePair) {
        if (
          !nearbyPlan &&
          frame >= item.plan.window.startFrame - this.project.fps &&
          frame < item.plan.window.endFrame + this.project.fps
        ) {
          nearbyPlan = item.plan
        }
        continue
      }
      hits.push(appliedTransition({ ...item, plan: item.plan, pair: sidePair }, frame))
    }
    /** 有多少条交接点转场盖住了这一帧 —— 诊断用。 */
    const transitionLayers = hits.length
    let activeTransition: ActiveTransition | null = null
    if (hits.length) {
      /**
       * 同一帧上有多条转场（各在一条轨道上）：只有层序最高的那条能画出来。
       *
       * 交接点模型下同一个剪切点不可能挂两条转场，但**不同轨道**的剪切点可以恰好重合，
       * 用户会以为两个过渡叠加，实际只有上层那条在画。必须点名。
       */
      const laneOf = (item: ActiveTransition): number =>
        trackIndex.get(item.controlTrackId ?? item.plan.out?.clip.trackId ?? item.plan.inn?.clip.trackId ?? '') ??
        Number.POSITIVE_INFINITY
      const ordered = [...hits].sort((a, b) => laneOf(a) - laneOf(b))
      activeTransition = ordered[0]
      for (let i = 1; i < ordered.length; i += 1) {
        previewLog.warnOnce(
          `multi-transition:${transitionSlotKey(ordered[0].slot)}:${transitionSlotKey(ordered[i].slot)}`,
          'transition',
          '同一帧上有多条转场，只有层序最高的那条生效',
          {
            实际生效: `${ordered[0].id}（${transitionSlotKey(ordered[0].slot)}）`,
            被覆盖: `${ordered[i].id}（${transitionSlotKey(ordered[i].slot)}）`,
            帧: frame,
            提示: '不同轨道上的剪切点撞在了同一处，把其中一条转场删掉或错开'
          }
        )
        previewLog.count('transition.multiOnFrame')
      }
    }
    const pair = activeTransition?.pair ?? null
    // The offscreen engine is often constructed for a single still. Without
    // waiting here, probe timing chooses between HTMLVideoElement and a decoded
    // sample, sometimes even between prepare and draw for the same frame.
    // Only block offline preparation and only on currently visible sources.
    if (this.exporting && prepareOnly) {
      const urls = new Set<string>()
      const collect = (asset: { kind:string; path:string; proxyPath?:string }) => {
        if (asset.kind !== 'video') return
        const url = this.sourceUrlOf(asset)
        if (!this.pullBroken.has(url) && !this.frames.knownFacts(url) && !this.frames.openFailed(url)) urls.add(url)
      }
      for (const item of decodeLayers) collect(item.asset)
      for (const item of motionMedia) collect(item.asset)
      if (pair?.out) collect(pair.out.asset)
      if (pair?.inn) collect(pair.inn.asset)
      if (urls.size) {
        let timer = 0
        try {
          await Promise.race([
            Promise.allSettled([...urls].map(url=>this.frames.facts(url))),
            new Promise<void>(resolve=>{timer=window.setTimeout(resolve,4000)})
          ])
        } finally {
          window.clearTimeout(timer)
        }
        if (token !== this.drawToken || this.released) return
      }
    }
    if (!activeTransition) {
      // 诊断：把「这一帧压根没有转场」「只是落在窗口外」「解不出窗口」分开报，
      // 否则合成耗时为 0 时看不出是哪一种
      if (nearbyPlan) {
        previewLog.setTransitionState(
          `窗口外 帧${frame} 窗口${nearbyPlan.window.startFrame}-${nearbyPlan.window.endFrame}`
        )
      } else if (attached.some((item) => !item.plan)) {
        previewLog.setTransitionState('两侧片段太短，解不出过渡窗口（转场不生效）')
      } else {
        previewLog.setTransitionState('这一帧没有转场')
      }
    } else {
      previewLog.setTransitionState(
        `生效中 帧${frame} 窗口${activeTransition.plan.window.startFrame}-${activeTransition.plan.window.endFrame} 进度${activeTransition.progress.toFixed(2)}`
      )
    }
    /**
     * 过渡正盖着顶层画面，而且两侧都已经能画了：front 只是备用，不该为它卡帧。
     * 两侧还没就绪时必须照常等 front —— 不等就是两侧全黑，比卡一帧难看得多。
     */
    const transitionCoversTop =
      Boolean(
        pair && topVideo && (pair.out?.clip.id === topVideo.clip.id || pair.inn?.clip.id === topVideo.clip.id)
      ) && this.transitionSidesReady(pair)
    stage('resolveLayers', 4)

    const soloAudio = audioSoloActive(timeline.tracks, timeline.clips)
    const audioLayers = getAudioLayers(this.project, frame, this.timelineId).filter((item) =>
      trackPlaysAudio(
        timeline.tracks.find((track) => track.id === item.clip.trackId),
        soloAudio
      )
    )
    this.applyGain(this.front, true, 0)
    this.applyGain(this.back, true, 0)
    if (this.clock.playing && !this.wasPlaying) this.forceAudioSync = true
    this.wasPlaying = this.clock.playing
    if (!this.silent) {
      const voices: MixVoiceNeed[] = []
      for (const item of audioLayers) {
        // 复合片段本身没有音频文件，声音来自它内部的片段，要递归收上来
        if (isCompoundAsset(item.asset.kind)) {
          const childId = compoundTimelineIdFromPath(item.asset.path)
          if (!childId) continue
          voices.push(
            ...this.collectCompoundVoices(
              childId,
              compoundLocalFrame(item.clip, frame),
              item.volume,
              `${item.clip.id}/`,
              this.depth + 1
            )
          )
          continue
        }
        // 同上：音速用尽源素材后收声，避免元素在末尾反复 seek
        if (item.audioTimeSec * this.project.fps >= item.asset.durationFrames) continue
        voices.push({
          key: item.clip.id,
          src: this.sourceUrlOf(item.asset),
          time: item.audioTimeSec,
          volume: item.volume,
          // rate：音频流实际倍率（变速段「音频同步变速」时就是曲线上的速度）
          speed: item.audio.rate,
          pitch: item.audio.pitch,
          pan: item.audio.pan,
          fx: item.audio.fx
        })
      }
      voices.push(...this.clipSoundVoices(layers, timeline.tracks, soloAudio, frame, 1, ''))
      const endMix = performance.now()
      this.mixer.sync(voices, this.clock.playing, this.scrubbing, this.userVolume, this.forceAudioSync, this.liveReview)
      previewLog.record('draw.mixerSync', performance.now() - endMix, 4)
      if (voices.length > 12) {
        previewLog.warn('mixer', '同时混流的声轨偏多', { voices: voices.length })
      }
    }
    this.forceAudioSync = false
    stage('audio', 4)

    // 参数里的图片在 fillMaterialSlots 里已经排上解码了；合成前还会再挂一次（见那里的注释）
    setEffectImageLookup(this.effectImages)
    setGrowImageLookup(this.growImages)
    setTalkCardImageLookup(this.growImages)
    setPcWindowImageLookup(this.growImages)

    const extraKeep = new Set<string>()
    /**
     * 顶层画面走新解码器时，整块 front/back 换源 + 等加载 + 发 seek 全部跳过。
     *
     * 这一整块（换 src、`await waitForMedia`、`issueSeek`、play/pause）是 `<video>`
     * 专属的：它要先把解码器搬到目标时间，再祈祷它到位。pull 路径不需要任何这些 ——
     * 帧已经在 `pullFrames` 里按帧号解好了。不跳过的话等于双份解码，比只用旧路径更慢；
     * 而且 `await waitForMedia` 在播放中还会白吃掉最多 400ms 的帧预算。
     *
     * 静帧仍然要走下面的 `loadStill`（它和取帧层无关）。
     */
    const layerPulls = Boolean(layer) && !isStillAsset(layer!.asset.kind) && this.pullable(layer!.asset)
    if (layer?.reverse && !layerPulls && !isStillAsset(layer.asset.kind)) {
      /**
       * 倒放落在 `<video>` 路径上 —— 这条路走不了连续倒放。
       *
       * `playbackRate` 不接受负值（`applyRate` 还会把非正值兜成 1），所以元素只能靠
       * 每帧 `issueSeek` 往回定位：暂停和拖动时画面是对的，一播放就会不停 seek，
       * 抖动且必然掉帧。导出不受影响（导出是逐帧定位，本来就等源到位）。
       *
       * 走到这里说明新解码器判定这个素材不可 pull（编码不支持、或首次出现还没探测完）。
       */
      previewLog.warnOnce(
        `reverse-novideo:${layer.asset.id}`,
        'media',
        '这个素材走不了新解码器，倒放在播放时会抖动',
        {
          素材: layer.asset.name,
          assetId: layer.asset.id,
          说明: '倒放需要按帧号随机取帧；<video> 只能靠每帧 seek 往回走',
          办法: '开启代理素材（设置 → 代理素材）让它转成可解码的编码；或者只用暂停/拖动查看'
        }
      )
    }
    if (layer && !layerPulls) {
      const src = this.sourceUrlOf(layer.asset)
      let mediaChanged = false
      if (isStillAsset(layer.asset.kind)) {
        await this.loadStill(src)
        this.currentAssetId = layer.asset.id
        this.currentMediaUrl = src
      } else if (this.currentAssetId !== layer.asset.id || this.currentMediaUrl !== src) {
        mediaChanged = true
        // 把「代理还是源文件」打出来：这是排查「导出画质被锁在预览档位」的唯一凭据
        previewLog.log('media', 'info', 'load-src', {
          name: layer.asset.name,
          id: layer.asset.id,
          取源: this.useOriginalSources || this.exporting ? '原始文件' : layer.asset.proxyPath ? '代理' : '原始文件（无代理）'
        })
        this.currentAssetId = layer.asset.id
        this.currentMediaUrl = src
        this.seekQueuedSec = null
        this.cancelBackVfc()
        this.backReady = true
        this.front.crossOrigin = 'anonymous'
        this.back.crossOrigin = 'anonymous'
        this.front.src = src
        this.back.src = src
        this.front.load()
        this.back.load()
        try {
          // 过渡正盖着画面时不能在这里等：剪切点上顶层画面会从前一段换成后一段，
          // 一等就是几十毫秒的空档，看起来就是转场中间抽一下。
          // 这时只管发起加载，front 什么时候就绪都不影响这一帧（画面来自两侧的解码器）。
          if (!transitionCoversTop) {
            // 播放中用短预算，见 PLAYING_LOAD_WAIT_MS
            const budget = this.clock.playing ? PLAYING_LOAD_WAIT_MS : undefined
            /**
             * 把这次等待登记到 `loadingSrc/loadingWait` 上，让并发的 draw 能跟着一起等
             * （见字段声明处的说明：源「打算放」和「能画了」是两件事）。
             * 登记必须在 await 之前，否则并发的 draw 看到的还是空的。
             */
            const wait = Promise.all([
              waitForMedia(this.front, budget),
              waitForMedia(this.back, budget).catch(() => undefined)
            ]).then(() => undefined)
            this.loadingSrc = src
            this.loadingWait = wait
            try {
              await wait
            } finally {
              // 成功、超时、失败都要摘牌：后面的 draw 不该再挂在一个已经结束的加载上。
              // 只摘自己那一张 —— 期间可能已经有别的 draw 换到了新源。
              if (this.loadingWait === wait) {
                this.loadingSrc = ''
                this.loadingWait = null
              }
            }
          }
        } catch (error) {
          /**
           * 播放中的加载超时不是错误，别掉进黑板。
           *
           * 超时只说明「这个素材还没读进来」，素材本身可能完全正常。
           * 这里直接放弃这一帧 —— 不清屏就是保持上一帧的完整画面，
           * 下一帧 front 就绪（`mediaChanged` 已经是 false，不会重复 load）自然接上。
           * 判据用 message：waitForMedia 对超时和 `error` 事件给的是两个不同的错误。
           */
          if (
            this.clock.playing &&
            error instanceof Error &&
            error.message === 'media timeout' &&
            !this.front.error
          ) {
            previewLog.count('media.loadWaitTimeoutHold')
            previewLog.markSkipBlack('front-loading')
            previewLog.warnOnce(
              `load-slow:${layer.asset.id}`,
              'media',
              '播放中这个素材没能在预算内加载完，本帧保持上一画面',
              {
                素材: layer.asset.name,
                assetId: layer.asset.id,
                预算ms: PLAYING_LOAD_WAIT_MS,
                readyState: this.front.readyState,
                networkState: this.front.networkState,
                说明: '以前这里会等满 10 秒，画面整段冻住；现在放弃本帧，下一帧就绪后接上',
                办法: '开启代理素材（设置 → 代理素材）能大幅缩短首次加载'
              }
            )
            previewLog.markDraw(performance.now() - started)
            return
          }
          // 这里是「无法预览」黑板的唯一来源。原来整个分支不留任何痕迹，
          // 用户只看到一块黑底白字，没法知道是文件没了、编码不支持还是超时。
          previewLog.error('media', '媒体加载失败，预览退化成提示板', error, {
            asset: layer.asset.name,
            assetId: layer.asset.id,
            kind: layer.asset.kind,
            src: src.length > 200 ? `${src.slice(0, 200)}…` : src,
            readyState: this.front.readyState,
            networkState: this.front.networkState,
            mediaErrorCode: this.front.error?.code,
            mediaErrorMessage: this.front.error?.message
          })
          previewLog.count('media.loadFailed')
          if (token !== this.drawToken) {
            previewLog.markCancelled()
            return
          }
          ctx.setTransform(1, 0, 0, 1, 0, 0)
          ctx.fillStyle = '#0b0b0d'
          ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
          /**
           * 「无法预览：xxx」这块提示板只画给人看，绝不能烧进成品。
           *
           * 导出时素材加载失败要画黑场：黑场是「这里本来该有画面但没了」的中性表达，
           * 而一行白色错误文字会被永久压进视频里发出去。
           */
          if (!this.exporting) {
            ctx.fillStyle = '#8b8b8b'
            ctx.font = '16px sans-serif'
            ctx.fillText(`无法预览：${layer.asset.name}`, 24, 36)
          }
          previewLog.log('media', 'error', 'load-fail', { name: layer.asset.name })
          previewLog.markDraw(performance.now() - started)
          return
        }
      } else if (!this.clock.playing && !presentOnly && this.loadingSrc === src) {
        /**
         * 源没变、但**上一次加载还没回来**：跟着同一次加载一起等。
         *
         * 这一支就是「刚打开工程时拖播放头全黑、一按播放才正常」的修复点。
         * 原来这里没有分支，直接落到下面的合成，而 `canDrawAny` 要求
         * `readyState >= 2`，此刻必然不满足 → `markSkipBlack` 一个像素都不画就 return。
         * 恢复工程时画布上没有上一帧可保留，于是就是全黑。
         *
         * 两个排除条件都是刻意的：
         * - 播放中不等：那条路径要的是及时的画面而不是正确的画面，刻意选择
         *   「放弃本帧、下一帧就绪后接上」（见上面超时分支的说明），
         *   在这里等最多 400ms 会白吃掉帧预算。
         * - `presentOnly` 不等：它的语义就是「只把手上已有的东西重新呈现一遍」，
         *   而且它带着 `skipSeek` —— 等到源就绪却不发 seek，画出来的是源的 0 秒，
         *   等于用一帧错位画面换掉黑屏。真正需要出画的是拖动那条路径（`preview: true`），
         *   它不带 `presentOnly`，会正常发 seek。
         */
        previewLog.count('media.joinPendingLoad')
        await this.loadingWait?.catch(() => undefined)
      }

      if (token !== this.drawToken) {
        previewLog.markCancelled()
        return
      }
      /**
       * 变速段里目标取帧在以 N× 前进，播放元素也必须以 N× 前进，否则每过一小段就被
       * 拽回去重播 —— 看到的就是画面不停重复抽搐。所以每帧把曲线上的倍率同步给元素。
       *
       * 超过 CONTINUOUS_RATE_MAX（16×，也是浏览器 playbackRate 的上限）元素追不上，
       * 这一帧改走「暂停 + 逐帧 seek」（下面的 seekDriven 分支，见 seekDrive 的说明）。
       * 只在播放中切换：暂停 / 拖动 / 导出本来就是逐帧精确定位，和倍率无关。
       */
      const seekDriven = this.clock.playing && !isStillAsset(layer.asset.kind) && needsSeekDrive(layer.speedRate)
      if (!isStillAsset(layer.asset.kind)) {
        this.applyRate(this.front, layer.speedRate)
        this.applyRate(this.back, layer.speedRate)
      }
      if (seekDriven) {
        previewLog.warnOnce(
          `retime-seekdrive:${layer.asset.id}`,
          'media',
          '变速倍率超过播放元素上限，这段改为逐帧 seek（画面会跳帧）',
          {
            素材: layer.asset.name,
            assetId: layer.asset.id,
            倍率: Number(layer.speedRate.toFixed(2)),
            元素上限: CONTINUOUS_RATE_MAX,
            说明: '<video> 只能连续播到 16×，再快只能一帧一帧 seek；导出不受影响（导出逐帧精确取帧）',
            办法: '开启代理素材（设置 → 代理素材）让它走新解码器，按帧号取帧会顺很多'
          }
        )
      }
      /**
       * 导出的 settleSources 要拿这个目标时间去等 front 到位。
       *
       * 记在 readyState 判断之外：第一次碰到某个素材时 readyState 可能还是 0，
       * 但目标时间已经确定了 —— 记不下来就等不到正确的位置。
       *
       * 静帧层写 NaN 而不是 0：这一帧的画面压根不来自 front（图片走 stills 缓存），
       * 写 0 会让 settleSources 老老实实把 front 往 0 秒上 seek 一次 ——
       * 每个静帧白等最多 600ms，一整条图片序列能白等好几分钟。
       * settle 里有 `Number.isFinite` 守卫，NaN 会被直接跳过。
       */
      this.frontWantSec = isStillAsset(layer.asset.kind) ? Number.NaN : layer.sourceTimeSec
      if (!isStillAsset(layer.asset.kind) && this.front.readyState >= 1 && (!skipSeek || mediaChanged)) {
        const want = layer.sourceTimeSec
        if (preview || this.scrubbing || mediaChanged) {
          this.issueSeek(want, preview || mediaChanged ? 'preview' : 'scrub')
        } else if (!this.clock.playing) {
          this.issueSeek(want, 'exact')
          if (!this.front.seeking && !this.back.seeking) {
            await seekVideo(this.front, want, this.project.fps)
          }
        } else if (seekDriven) {
          /**
           * 超高倍速：front 暂停，只靠 seek 往前跳（节流规则见 seekDrive）。
           *
           * 播放中的 issueSeek 只动 front，front 在 seek 时会把 seek 排进 seekQueuedSec，
           * seeked 一回来就接着发 —— 这里刻意绕开那个队列：先清掉残留的排队目标
           * （多半是切进这一段之前 play-sync 留下的），再由 seekDrive 决定这一帧发不发。
           */
          if (this.front.seeking) this.seekQueuedSec = null
          if (!this.back.paused) this.back.pause()
          this.seekDrive(this.front, want, this.sourceTolerance(), () => this.issueSeek(want, 'retime-fast'))
        } else {
          // 0.45s 的宽容差是为了不打断解码，代价是 front 能落后十几帧还不被纠正。
          // 但只要顶层画面有备用解码器在顶着（转场刚收尾就是这种情况），
          // 这时候 seek front 卡一下也不会露出来，反而该催它尽快对齐 —— 否则它一直落后，
          // 备用解码器永远下不来班，画面也永远差着那一小截。
          const spareCovering = Boolean(topVideo && this.extraVideos.has(topVideo.clip.id))
          /**
           * 刚从暂停恢复时用更严的尺子（2 帧），而不是播放中的 0.45s ——
           * 但**不再因为「front 是暂停的」就无条件 seek**。
           *
           * 原来的条件是 `this.front.paused || 偏差 > 容差`，于是每次按空格恢复播放都必然
           * 发一次 seek。而 seek 会让 Chromium 把 front 的 readyState 掉到 1
           * （日志里 `seek issue … "rs":1`），顶层这几帧就取不到源、露出下层轨道。
           * 日志里的实际偏差常常只有 1 帧（4.767 → 4.8），压根不需要 seek：
           * 直接 play() 就能接上，空档也就不存在了。
           */
          const resumeTolerance = this.front.paused ? this.sourceTolerance() : 0.45
          const playTolerance = spareCovering ? this.sourceTolerance() * 2 : resumeTolerance
          const drift = Math.abs(this.front.currentTime - want)
          if (drift > playTolerance) {
            this.issueSeek(want, spareCovering ? 'catch-up' : 'play-sync')
          } else if (this.front.paused) {
            previewLog.log('seek', 'debug', 'resume-no-seek', {
              want: Number(want.toFixed(3)),
              at: Number(this.front.currentTime.toFixed(3)),
              偏差帧: Number((drift * Math.max(1, this.project.fps)).toFixed(2)),
              说明: '恢复播放时位置已经够准，跳过 seek，避免 readyState 掉到 1 造成顶层空档'
            })
            previewLog.count('seek.resumeSkipped')
          }
        }
        if (token !== this.drawToken) {
          previewLog.markCancelled()
          return
        }
        if (this.clock.playing) {
          // 逐帧 seek 段里元素必须停着：一 play() 它就以 16× 自己往前跑，和 seek 目标打架
          if (seekDriven) {
            if (!this.front.paused) this.front.pause()
          } else if (this.front.paused) void this.front.play().catch(() => undefined)
        } else if (!this.scrubbing) {
          this.front.pause()
          this.back.pause()
        }
      }
    } else if (!layer && !this.clock.playing && !this.scrubbing) {
      // 这一帧没有画面层：front 用不上，别让导出的 settleSources 去等一个陈旧的目标
      this.frontWantSec = Number.NaN
      this.front.pause()
      this.back.pause()
    }
    // 这一段含 await waitForMedia，是最容易吃掉整帧预算的地方，预算给宽一点
    stage('frontLoadSeek', 24)

    if (token !== this.drawToken) {
      previewLog.markCancelled()
      return
    }

    for (const item of visualLayers) {
      if (topVideo && item.clip.id === topVideo.clip.id) continue
      // 复合片段没有可加载的媒体文件，画面由子引擎渲染
      if (isCompoundAsset(item.asset.kind)) continue
      const src = this.sourceUrlOf(item.asset)
      if (isStillAsset(item.asset.kind)) {
        if (!this.stills.has(src)) {
          void this.loadStill(src).then((loaded) => {
            if (loaded) {
              void this.drawFrame(this.clock.frame, { preview: true, skipSeek: true, presentOnly: true })
            }
          })
        }
        continue
      }
      /**
       * 这个素材走新解码器 → 一个 `<video>` 都不要建。
       *
       * 两套解码器同时跑等于双份显存和双份解码成本，比只用旧路径更慢。
       * `pullable` 是同步判定，探测完成之前返回 false（那几帧仍走 `<video>`），
       * 之后就永久走新路 —— 迁移是逐素材的，编解码不支持时行为不变。
       */
      if (this.pullable(item.asset)) continue
      extraKeep.add(item.clip.id)
      this.extraWanted.set(item.clip.id, item.sourceTimeSec)
      const extra = this.extraVideo(item.clip.id, src)
      this.applyRate(extra, item.speedRate)
      // 叠加层同样：16× 以内连续播放 + 纠偏，超过改逐帧 seek（见 syncRetimedExtra）
      this.syncRetimedExtra(extra, item.sourceTimeSec, item.speedRate)
    }
    if (pair) {
      for (const side of [pair.out, pair.inn]) {
        // 进场/出场时另一侧是黑场，没有素材要加载
        if (!side) continue
        // 复合片段没有媒体文件，转场那一侧交给普通合成路径画
        if (isCompoundAsset(side.asset.kind)) continue
        const src = this.sourceUrlOf(side.asset)
        if (isStillAsset(side.asset.kind)) {
          if (!this.stills.has(src)) {
            void this.loadStill(src).then((loaded) => {
              if (loaded) {
                void this.drawFrame(this.clock.frame, { preview: true, skipSeek: true, presentOnly: true })
              }
            })
          }
          continue
        }
        /**
         * 转场侧走新解码器 → 不建 `<video>`，也就不存在「对齐一次然后别打扰它」
         * 这类权衡了：pull 每一帧都是确定性的第 N 帧，定格侧（`side.stalled`）
         * 天然就是同一帧，不需要按住不播。
         */
        if (this.pullable(side.asset)) continue
        extraKeep.add(side.clip.id)
        this.extraWanted.set(side.clip.id, side.sourceTimeSec)
        const sideExtra = this.extraVideo(side.clip.id, src)
        const sideRate = layers.find((item) => item.clip.id === side.clip.id)?.speedRate ?? 1
        this.applyRate(sideExtra, sideRate)
        const windowKey = pair.window.startFrame
        if (this.clock.playing && !side.stalled && needsSeekDrive(sideRate)) {
          /**
           * 这一侧压着超过 16× 的变速：元素没法以这个倍率连续播放，「对齐一次就锁定」的前提
           * （两侧以各自的倍率连续推进、源时间差恒定）不成立，锁了只会越跑越偏。
           * 改成和顶层一样的逐帧 seek，并解除锁定 —— 倍率回到 16× 以内后按下面的对齐流程重新锁。
           */
          this.seekDriveExtra(sideExtra, side.sourceTimeSec)
          this.transitionLocked.delete(side.clip.id)
        } else if (side.stalled) {
          /**
           * 这一侧已经越过素材边界、取的是 clamp 出来的重复帧（定格）。
           *
           * 必须按住不播。让它继续 `play()` 的后果是：目标时间是个**常数**，
           * 漂移每越过容差就被 seek 拉回定格点，seek 让 readyState 掉到 1，
           * 那几帧取不到源 → plate 被清空 → 整侧画面消失 → 就绪后又出现。
           * `warmExtra` 是「暂停 + 精确定位、已经对齐就什么都不做」，所以定格侧
           * 进入之后最多 seek 一次，之后一帧都不再打扰解码器。
           */
          this.warmExtra(sideExtra, side.sourceTimeSec)
          this.transitionLocked.delete(side.clip.id)
          previewLog.count('transition.sideHeld')
        } else if (this.clock.playing && this.transitionLocked.get(side.clip.id) === windowKey) {
          /**
           * 已经在这个窗口里对齐过了 —— 只保证它在播，**绝不再碰 currentTime**。
           *
           * 见 `transitionLocked` 的注释：两侧源时间差恒定，一次对齐足够维持互锁。
           * 逐帧纠偏会在合成跟不上实时时变成周期性 seek，每次 seek 让这一侧
           * 消失若干帧 —— 那才是抽搐的直接现场。
           */
          if (sideExtra.paused) {
            void sideExtra.play().catch((error: unknown) => {
              previewLog.error('extra', '转场侧 play() 被拒绝', error, {
                clipId: side.clip.id,
                readyState: sideExtra.readyState
              })
            })
          }
          previewLog.count('transition.sideFree')
        } else {
          // 转场两侧要求帧级对齐：进入窗口时对齐到位，之后才交给它自己跑
          this.syncExtra(sideExtra, side.sourceTimeSec, 0.12)
          /**
           * 只有**真的**对齐好了才锁定，否则下一帧继续对齐。
           * 判据和取帧时一致（能画 + 不在 seek + 落在两帧容差内），
           * 这样 readyState 还没上来的那几帧不会被误当成「已对齐」。
           */
          if (
            this.clock.playing &&
            sideExtra.readyState >= 2 &&
            sideExtra.videoWidth > 0 &&
            !sideExtra.seeking &&
            Math.abs(sideExtra.currentTime - side.sourceTimeSec) <= this.sourceTolerance()
          ) {
            this.transitionLocked.set(side.clip.id, windowKey)
            previewLog.count('transition.sideLocked')
          }
        }
      }
    }
    // 顶层画面平时不留备用解码器（它走 front），但 front 刚换源 / 正在 seek 的这几帧画不出东西。
    // 转场收尾恰好撞上这个窗口：front 是在剪切点才换到入场侧的。
    // 这时候如果转场两侧的解码器还在（刚刚才用过），别让 pruneExtras 收走，留着顶住交接。
    if (
      topVideo &&
      !isStillAsset(topVideo.asset.kind) &&
      !isCompoundAsset(topVideo.asset.kind) &&
      // 走新解码器的顶层不需要备用解码器顶交接：它每一帧都拿得到确定的第 N 帧
      !this.pullable(topVideo.asset)
    ) {
      const spare = this.extraVideos.get(topVideo.clip.id)
      /**
       * 放手条件带滞回：front 要连续 SPARE_RELEASE_STREAK 帧都对准才算稳。
       *
       * 单帧判据是「转场过后短暂定格」的成因：front 在播放中位置是抖的，
       * 只要有一帧碰巧落进容差，这里就不 keep，`pruneExtras` 随即把备用解码器
       * 销毁掉（不可逆）。下一帧 front 又漂出去或者被 catch-up 重新 seek 到
       * readyState 1 —— 顶层一个可用源都没有了，于是整帧保持上一画面。
       */
      const onTime = this.frontOnTime(topVideo.sourceTimeSec)
      if (this.frontStreakClipId !== topVideo.clip.id) {
        this.frontStreakClipId = topVideo.clip.id
        this.frontOnTimeStreak = 0
      }
      this.frontOnTimeStreak = onTime ? this.frontOnTimeStreak + 1 : 0
      if (spare && this.frontOnTimeStreak < SPARE_RELEASE_STREAK) {
        extraKeep.add(topVideo.clip.id)
        this.extraWanted.set(topVideo.clip.id, topVideo.sourceTimeSec)
        this.applyRate(spare, topVideo.speedRate)
        /**
         * 交接期用**宽容差**（0.5 秒），原来是 0.12。
         *
         * 这是定格的另一半成因：纠偏就是 seek，而 seek 会把 readyState 掉到 1，
         * 那几帧这一路自己也画不出东西。于是「front 在 seek + 备用也在 seek」
         * 同时发生，顶层彻底没源可用 —— 正好就是转场刚结束的那一刻。
         * 而 0.12 秒对一个**正在连续播放**的解码器来说是很容易越过的线
         * （播放速率与时钟之间本来就有漂移），于是交接期几乎每次都要被 seek 打断一下。
         *
         * 0.5 秒这个值同时照顾两件事：
         * - 播放的自然漂移（几十毫秒量级）不会触发纠偏，交接期它一直可画；
         * - 时间线被跳转（通常是几秒）时仍然会纠偏跟过去，不会停在旧位置画错帧。
         *
         * 暂停/逐帧态不受影响 —— syncExtra 的静止分支不看这个容差，照常精确定位。
         */
        // 超过 16× 时备用解码器也逐帧 seek（syncRetimedExtra），否则它以 16× 连续播放、被反复纠偏
        this.syncRetimedExtra(spare, topVideo.sourceTimeSec, topVideo.speedRate, 0.5)
      }
    } else {
      this.frontStreakClipId = null
      this.frontOnTimeStreak = 0
    }
    /**
     * 动效要画的视频画面，新解码器解不了的（还在探测 / 编码不支持）走 `<video>` 兜底：
     * 和叠加层同一套（extraWanted 记目标时间，导出时 settleSources 等它定位到位）。
     * 停在同一帧的（还没开播的封面、播完的最后一帧）按住不播，免得播放中被反复纠偏 seek。
     */
    for (const item of motionMedia) {
      if (item.asset.kind !== 'video' || this.pullable(item.asset)) continue
      extraKeep.add(item.id)
      this.extraWanted.set(item.id, item.sec)
      const el = this.extraVideo(item.id, this.sourceUrlOf(item.asset))
      if (item.hold) this.warmExtra(el, item.sec)
      else this.syncExtra(el, item.sec)
    }
    // 预热马上要用到的转场两侧，避免过渡开始那一帧拿到还没定位好的解码器
    for (const item of endLayers) {
      if (item.asset.kind !== 'video' || this.pullable(item.asset)) continue
      extraKeep.add(item.clip.id)
      this.extraWanted.set(item.clip.id, item.sourceTimeSec)
      this.warmExtra(this.extraVideo(item.clip.id, this.sourceUrlOf(item.asset)), item.sourceTimeSec)
    }
    this.prerollTransitions(frame, extraKeep)
    this.pruneExtras(extraKeep)
    stage('extras', 6)

    /**
     * 按帧号把这一帧要用到的画面全部解出来（新解码器路径）。
     *
     * 位置是精心选的：
     * - 在 `extras` 之后：每个图层和转场两侧的 `sourceTimeSec` 都已经算好了；
     * - 在**清屏之前**：await 期间画布上还是上一帧的完整画面，不会闪黑；
     * - 在 `prepareOnly` 早退之前：导出的第一遍也要把帧解好（pull 是确定性的，
     *   所以第二遍不需要再等任何东西）。
     *
     * 只有 `pullable()` 为真的素材会进来。其余（编解码不支持、还在探测、静帧、复合片段）
     * 照旧走下面那套 `<video>` / stills / 子画布路径。
     */
    // 动图（GIF）的帧和视频帧并行取；pullFrames 一开头会清空 this.pulled，所以动图的结果等它回来再合进去
    const animatedJob = this.pullAnimatedImages(decodeLayers, pair)
    const standIns = await this.pullFrames(
      decodeLayers,
      pair,
      token,
      motionMedia.filter((item) => item.asset.kind === 'video' && this.pullable(item.asset))
    )
    const animated = await animatedJob
    for (const [clipId, picked] of animated.frames) this.pulled.set(clipId, picked)
    standIns.push(...animated.late)
    if (token !== this.drawToken) {
      previewLog.markCancelled()
      return
    }
    stage('pullFrames', 12)
    /**
     * 拖动中有层用了顶替帧：它们的精确帧还在后台解。解好时如果播放头还停在这一帧
     * （手停了 / 拖动结束了），补画一次精确帧 —— 否则停手之后画面会一直是那张顶替帧。
     * 播放头已经走了就不补：拖动泵自己会画最新位置。
     */
    if (standIns.length) {
      void Promise.all(standIns).then(() => {
        if (this.exporting || this.clock.playing) return
        if (this.clock.frame !== frame) return
        previewLog.count('frames.scrubStandInSettle')
        void this.drawFrame(frame, { preview: true })
      })
    }

    /**
     * 准备遍到此为止 —— 该建的源都建了，该发的 seek 都发了。
     *
     * 这个位置是精心选的，往前一步或往后一步都不对：
     * - 必须在 `extras` 之后：`settleSources` 要等的目标时间就是 `frontWantSec`
     *   和 `extraWanted`，它们分别在 frontLoadSeek 段和这一段里填进去。少了任何一个，
     *   settle 就会拿着上一帧的目标去等，等出来的是错帧。
     * - 必须在 `compound` 之前：复合片段是递归渲染（子引擎再走一遍完整的
     *   renderExportFrame），在准备遍里跑一次、合成遍里再跑一次，开销按嵌套深度指数放大。
     *   跳过之后子画布的 `entry.frame` 仍是旧值，合成遍会判定需要渲染并完整跑一次 ——
     *   结果是每帧只渲染一次子时间线，而不是原来的两次。
     */
    if (prepareOnly) {
      previewLog.count('draw.prepareOnly')
      previewLog.record('draw.prepareTotal', performance.now() - started, 24)
      return
    }

    // 复合片段：先把用到的子时间线渲染成离屏画布。
    // 必须放在清屏之前——合成阶段（含分屏布局）要同步取用，await 放到后面会闪黑。
    const compoundFrames = new Map<string, HTMLCanvasElement>()
    for (const item of endLayers.length ? [...stack, ...endLayers] : stack) {
      // 效果链不用渲染子画布：它的内容会被展开成作用在下层画面上的效果轮次
      if (!isCompoundAsset(item.asset.kind) || isEffectChainAsset(item.asset)) continue
      const childId = compoundTimelineIdFromPath(item.asset.path)
      if (!childId) continue
      // 宿主片段可以被裁剪/移动，子时间线始终从 0 开始，所以要把时间线帧映射成子时间线帧
      const child = await this.renderCompoundLayer(
        item.clip.id,
        childId,
        compoundLocalFrame(item.clip, ends.get(item.clip.id)?.at ?? frame)
      )
      if (child) compoundFrames.set(item.clip.id, child)
    }
    /**
     * 转场两侧的复合片段也要渲染子画布 —— 这是「复合片段参与转场」的关键。
     *
     * 上面那个循环只遍历 `stack`，而 `stack` 是**当前帧覆盖的层**。同一条轨道上
     * 片段不能重叠，所以转场窗口内的任意一帧最多只有一侧在 stack 里：
     * 剪切点之前只有出场侧、之后只有入场侧。另一侧取的是 in/out 点之外的余量帧，
     * 压根不在 stack 里 —— 于是它的子画布从来没被渲染过，`compoundFrames` 里没有它，
     * `paintTransitionSide` 拿不到源（复合片段又没有媒体文件可以退回解码器），
     * 那一侧永远画不出来。表现就是「复合片段不能参与转场」。
     *
     * 这里为两侧补渲染，并且用 `compoundHandleFrame` 而不是 `compoundLocalFrame`：
     * 过渡帧要取的正是片段范围**之外**的余量帧（出场侧 out 点之后、入场侧 in 点之前），
     * 夹在片段范围里就等于让复合片段那一侧在整段过渡里定格。夹到子时间线的内容尽头，
     * 行为才和视频素材侧一致 —— 有余量就真过渡，没余量才定格，
     * 也才对得上属性面板按复合素材 durationFrames（= 子时间线长度）算出来的余量提示。
     */
    if (pair) {
      for (const side of [pair.out, pair.inn]) {
        if (!side) continue
        if (!isCompoundAsset(side.asset.kind) || isEffectChainAsset(side.asset)) continue
        if (compoundFrames.has(side.clip.id)) continue
        const childId = compoundTimelineIdFromPath(side.asset.path)
        if (!childId) continue
        const childTimeline = getTimeline(this.project, childId)
        const child = await this.renderCompoundLayer(
          side.clip.id,
          childId,
          childTimeline
            ? compoundHandleFrame(side.clip, frame, compoundContentFrames(childTimeline))
            : compoundLocalFrame(side.clip, frame)
        )
        if (child) {
          compoundFrames.set(side.clip.id, child)
          previewLog.count('transition.compoundSideRendered')
        }
      }
    }
    // 复合片段是递归渲染，嵌套深了很容易成为主要开销，单独看一段
    stage('compound', 16)
    if (token !== this.drawToken) {
      previewLog.markCancelled()
      return
    }

    const scenes=stack.filter(item=>item.asset.kind==='motion' && item.asset.nativeScene)
    this.scenes.retain(new Set(scenes.map(({clip})=>clip.element?.node?.group??clip.id)))
    for(const {clip,asset} of scenes){
      const current=()=>!this.released&&token===this.drawToken
      const spec=asset.nativeScene!
      try{
        const pictures=spec.inputs.map((ref,i)=>{
          const key=clip.id+'~'+clip.motion!.id+':'+i
          const input=motionMedia.find(m=>m.id===key)
          const pic=input?.asset.kind==='image'?this.stills.get(this.sourceUrlOf(input.asset)):this.pulled.get(key)?.image??this.extraVideos.get(key)
          if(!pic)throw Error('三维场景缺少素材 '+ref.id)
          return pic as CanvasImageSource
        })
        await this.scenes.prepare(clip,spec,this.canvas.width,this.canvas.height,this.project.fps,
          elementSourceFrame(clip, frame - clip.startFrame) / this.project.fps, pictures,current)
      }catch(e){
        if(!current())return
        if(this.exporting)throw e
        previewLog.warnOnce('scene:'+clip.id,'motion',asset.name+' '+String(e))
      }
      if(!current())return
    }

    // Prepare isolated programs before clearing the previous frame, including split and nested timelines.
    const programs = stack.filter(item => item.asset.kind === 'motion' && item.asset.graphic)
    this.graphics.retain(new Set(programs.map(item => item.clip.id)))
    if (programs.length) {
      const current = () => !this.released && token === this.drawToken
      await Promise.all(programs.map(async ({ clip, asset }) => {
        const local = frame - clip.startFrame
        const spec = asset.graphic!
        const values = resolveClipParams(clip, clip.motion?.params, local)
        try {
          const req = graphicRequest(spec, values, this.canvas.width, this.canvas.height, this.project.fps,
            elementSourceFrame(clip, local), clip.motion?.durationFrames ?? clipDurationFrames(clip))
          if (spec.inputAssetId) {
            const key = 'graphics:' + clip.id
            const input = motionMedia.find(m=>m.id===key)
            const picture = input?.asset.kind === 'image' ? this.stills.get(this.sourceUrlOf(input.asset))
              : this.pulled.get(key)?.image ?? this.extraVideos.get(key)
            if (!picture) throw Error('输入素材未就绪 ' + spec.inputAssetId)
            req.input = this.graphics.readInput(picture as CanvasImageSource, spec.mode === 'glsl')
          }
          await this.graphics.prepare(clip.id, spec, req, current)
        } catch (error) {
          if (!current()) return
          this.graphics.clearImage(clip.id)
          const why = asset.name + ' · 第 ' + frame + ' 帧绘图失败 ' + String(error)
          if (this.exporting) throw Error(why)
          previewLog.warnOnce('graphic:' + clip.id, 'motion', why)
        }
      }))
      if (!current()) return
      stage('graphics', 16)
    }

    const wantTime = layer?.sourceTimeSec ?? 0
    previewLog.setVideo(this.front.readyState, this.back.seeking, this.front.currentTime, wantTime)

    /**
     * readyState 1（HAVE_METADATA）只拿到了尺寸，当前播放位置还没有帧数据 ——
     * 拿它 drawImage 什么都画不出来，而这一帧屏已经清过了，结果就是闪一下黑。
     * 引擎别处（hasFrameAt / waitForMedia / promoteBack）都以 2 为准，这里必须跟上：
     * front 刚换源或正在 seek 时宁可保留上一帧，也不能把画面掉成黑的。
     */
    const canDrawVideo = (el: HTMLVideoElement | undefined): boolean =>
      Boolean(el && el.videoWidth > 0 && el.readyState >= 2)
    const canDrawTransitionVideo = canDrawVideo

    /**
     * 自己画底色 / 标题卡的分屏（小窗类卡点）：这一刻下面一条画面都没有（标题卡、片尾字卡那几拍）也画得出来。
     * 下面有画面时照旧按画面的取源情况判断（画面没就绪就保留上一帧，不能先把没有画面的窗画出来）。
     */
    const pictureLayers = stack.filter(
      (item) => !isEffectAsset(item.asset.kind) && !isTransitionAsset(item.asset.kind) && !isCaptionAsset(item.asset.path)
    )
    const selfDrawnOnly =
      !pictureLayers.length && stack.some((item) => {
        const id = item.clip.effect?.id ?? effectIdFromPath(item.asset.path) ?? ''
        return isEffectAsset(item.asset.kind) && (SELF_DRAWN_SPLITS.has(id) || EB8_MV_IDS.has(id))
      })
    const canDrawAny = selfDrawnOnly || stack.some((item) => {
      if (isEffectAsset(item.asset.kind) || isTransitionAsset(item.asset.kind)) return false
      if (item.asset.kind === 'motion') return Boolean(motionIdFromPath(item.asset.path))
      if (item.asset.kind === 'sticker') return Boolean(stickerIdFromPath(item.asset.path))
      // 效果链自己没有画面，得靠下层；独立画面层的复合片段总是可画（子引擎会渲染子时间线）
      if (isEffectChainAsset(item.asset)) return false
      if (isCompoundAsset(item.asset.kind)) return true
      if (isStillAsset(item.asset.kind)) {
        // 字幕由本帧的文字直接生成。字幕独占的时间段也需要导出，不能等待不存在的图片。
        if (isCaptionAsset(item.asset.path)) return this.exporting || !pictureLayers.length
        if (this.pickPulled(item.clip.id)) return true
        const src = this.sourceUrlOf(item.asset)
        const image = this.stills.get(src)
        return Boolean(image && image.naturalWidth > 0)
      }
      // 新解码器已经解出这一帧 → 一定画得出来，不用再问任何解码器状态
      if (this.pickPulled(item.clip.id)) return true
      // 顶层画面正常靠 front，但它没就绪时备用解码器也能顶（转场收尾就是这种情况）
      if (topVideo && item.clip.id === topVideo.clip.id) {
        return canDrawVideo(this.front) || canDrawVideo(this.extraVideos.get(item.clip.id))
      }
      return canDrawVideo(this.extraVideos.get(item.clip.id))
    })
    /**
     * 「一个像素都不画、保留上一帧」只适用于**这一帧确实有画面、只是解码器还没就绪**。
     *
     * 空白段（播放头下没有任何画面层）没有东西可等。走新解码器（pull）路径时 front
     * 从来不建源，readyState 恒为 0，于是空白段的每一帧都会命中下面的早退 ——
     * 画布上一直挂着空白段之前的最后一个镜头，看起来就是「没有片段的地方也有画面」。
     * 字幕、效果、涂鸦都是同步画出来的，同样不用等。这些帧照常往下走：清屏，再把它们叠上去。
     *
     * 导出不受影响：导出在这里本来就不保留上一帧（见下面的注释），仍按原样填黑。
     */
    const waitsForMedia = visualLayers.some((item) => !isCaptionAsset(item.asset.path))
    if (!canDrawAny && !canDrawVideo(this.front) && !pair && (waitsForMedia || this.exporting)) {
      previewLog.markSkipBlack(this.front.seeking ? 'front-seeking' : `readyState-${this.front.readyState}`)
      /**
       * 导出时不能「什么都不画就返回」。
       *
       * 预览这样做是对的：画布保留上一帧，看起来只是卡了一下。但导出是逐帧取画布，
       * 保留上一帧就等于把前一段画面重复写进成品 —— 时间线上明明是空白段，
       * 成品里却还挂着上一个镜头。空白段该是黑的。
       */
      if (this.exporting) {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalAlpha = 1
        ctx.globalCompositeOperation = 'source-over'
        ctx.filter = 'none'
        if (this.transparentBg) ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
        else {
          ctx.fillStyle = '#000000'
          ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
        }
      }
      previewLog.markDraw(performance.now() - started)
      return
    }

    /**
     * 顶层画面的取源要在**清屏之前**问一次。
     *
     * 这就是「播放/暂停切换时闪一下下层轨道」的修法：以前是清屏 → 画下层 → 轮到顶层
     * 才发现取不到源 → continue 跳过，于是下层画面直接露出来。现在提前问：
     * 顶层拿不到源、而它刚刚还好好的（说明只是 seek 的瞬时空档），就整帧不动，
     * 保持上一帧的完整画面；超过 TOP_HOLD_MS 还取不到，才让这一帧照常画下去
     * （素材真丢了的时候不能把预览永久冻住）。
     */
    let topPick: { el: HTMLVideoElement | null; state: string } | null = null
    /**
     * 只有走 `<video>` 的顶层才需要这套「取不到源就整帧不动」的保护。
     *
     * pull 路径下这一帧的画面早就解好放在 `pulled` 里了，再去问 `pickTopSource`
     * 只会得到 `none`（那条路径压根没建 `<video>`），于是每一帧都命中保持分支 ——
     * 画面会永久冻在第一帧。这是接线时最容易踩的坑，必须先判 pull。
     */
    if (topVideo && !pair && !this.pickPulled(topVideo.clip.id)) {
      topPick = this.pickTopSource(topVideo.clip.id, topVideo.sourceTimeSec)
      if (topPick.el) {
        this.topGapSince = 0
      } else {
        const now = performance.now()
        if (!this.topGapSince) this.topGapSince = now
        const heldFor = now - this.topGapSince
        /**
         * 导出时不保持上一帧。
         *
         * 这个「宁可卡一帧也别露出下层」的取舍是给实时预览的：判据是挂钟 2 秒，
         * 而导出每帧要花几百毫秒，一小段坏素材就能连续命中好几十帧 ——
         * 每一帧都把上一帧的画面重复写进成品，成品里看到的是画面卡住不动。
         * 导出已经在 settleSources 里认真等过了，等不到就说明素材真有问题，
         * 这时照常往下画（让下层顶上 / 该黑就黑）才是正确的。
         */
        if (heldFor < TOP_HOLD_MS && !this.exporting) {
          previewLog.setTopSource('none')
          previewLog.markSkipBlack('top-none-hold')
          previewLog.count('draw.topHold')
          /**
           * 定格的成因要分开计数。
           *
           * 「转场过后有短暂静帧」是用户能看见的现象，但看得见的只有结果。
           * 按成因打计数器之后，诊断报告里直接就是「定格 37 帧，其中 35 帧
           * 是备用解码器已被回收」这种可行动的结论 —— 不必再靠猜。
           */
          const gap = this.describeTopGap(topVideo.clip.id, topVideo.sourceTimeSec)
          previewLog.count(`draw.topHold.${gap.cause}`)
          // 这条按成因去重（而不是按片段）：同一个片段的不同成因都能各留一条
          previewLog.warnOnce(
            `top-hold:${topVideo.clip.id}:${gap.cause}`,
            'draw',
            `顶层画面暂时取不到帧，本帧保持上一画面（${gap.cause}）`,
            {
              clipId: topVideo.clip.id,
              素材: topVideo.asset.name,
              帧: frame,
              刚结束转场: transitionLayers > 0,
              ...gap.detail,
              说明:
                'play/pause 切换与转场收尾时 front 的 readyState 会掉到 1，没有代理时这个空档可达 300ms 以上；' +
                '开启代理素材（设置 → 代理素材）能把它压到 10ms 量级'
            }
          )
          previewLog.markDraw(performance.now() - started)
          return
        }
        // 等够了还取不到：素材可能真的没了。照常画这一帧，让下面的层顶上，
        // 但要明确报出来，否则又变成「画面莫名变成下层」这种查不到的现象。
        previewLog.warnOnce(
          `top-give-up:${topVideo.clip.id}`,
          'draw',
          `顶层画面已经 ${Math.round(heldFor)}ms 取不到帧，放弃保持，改由下层画面顶上`,
          {
            clipId: topVideo.clip.id,
            素材: topVideo.asset.name,
            frontReadyState: this.front.readyState,
            frontNetworkState: this.front.networkState,
            mediaErrorCode: this.front.error?.code,
            提示: '多半是素材文件丢了 / 编码不支持 / 代理文件被删'
          }
        )
        previewLog.count('draw.topGaveUp')
      }
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    if (this.transparentBg) ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    else {
      ctx.fillStyle = '#0b0b0d'
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    }

    /** 这一帧转场两侧的取帧来源，只用于诊断（见 previewLog.markTransition）。 */
    const sideSource: { out: string; inn: string } = { out: '-', inn: '-' }
    /**
     * 转场两侧要经过的效果轮次 —— **每侧各解析一次**。
     *
     * 这是「转场在效果的上层时，转场应该对**已加效果的画面**做过渡」这条语义的落点。
     * 按本软件的架构，效果和转场都挂在自己的层序位置上、作用于**下方**的画面：
     * 所以 V1 有画面 + 效果、V2 放转场时，转场拿到的必须是「V1 画面经过效果之后的样子」，
     * 而不是 V1 的原始素材。
     *
     * 原来两侧**共用一组**轮次，用「这一帧恰好在 stack 里的那一侧」的索引去解析。
     * 那个写法的前提是「效果条压在这个层序位置上，对两侧是同一串」—— 但效果条是跟着
     * 某一侧片段的时间范围摆的，不是跟着转场窗口摆的。于是跨剪切点时两头都错：
     * - 剪切点**之前**：出场侧在场，解出来的是出场侧的效果，却被一并套到入场侧的 plate 上；
     * - 剪切点**之后**：出场侧已经不在 stack 里（`findIndex` 返回 -1），落到入场侧去解析，
     *   而入场侧头上往往什么都没有 → 整组解析成空 → 两侧 plate 都退回**原始帧**，
     *   挂在出场侧上的效果在过渡的后半段整段消失。这就是「转场用的是没加效果的帧」。
     *
     * 现在逐侧解析：不在场的那一侧按它自己范围内的**边界帧**
     * （clamp 到 `[startFrame, clipEndFrame - 1]`）重建一次图层栈再解 ——
     * 出场侧在剪切点之后仍然吃到它那条效果条（参数按它的最后一帧求值，和定格的画面对得上），
     * 入场侧在剪切点之前吃到的是它自己的效果，不再借用对面的。
     */
    const sideEffectPasses = (side: TransitionPair['out']): AppliedEffect[][] => {
      if (!side) return []
      const index = stack.findIndex((item) => item.clip.id === side.clip.id)
      if (index >= 0) {
        return this.effectPassesAt(stack, index, frame, trackIndex.get(side.clip.trackId) ?? index)
      }
      /**
       * 这一侧取的是余量帧，压根不在当前帧的栈里。
       * 夹到它自己的范围内：剪切点之后夹到出场侧的最后一帧，之前夹到入场侧的第一帧。
       */
      const edgeFrame = Math.min(
        Math.max(frame, side.clip.startFrame),
        Math.max(side.clip.startFrame, clipEndFrame(side.clip) - 1)
      )
      const edgeStack = this.fillMaterialSlots(
        this.stackAtFrame(timeline.tracks, edgeFrame, soloVideo, soloSubtitle, trackIndex),
        false
      ).stack
      const edgeIndex = edgeStack.findIndex((item) => item.clip.id === side.clip.id)
      if (edgeIndex < 0) return []
      return this.effectPassesAt(
        edgeStack,
        edgeIndex,
        edgeFrame,
        trackIndex.get(side.clip.trackId) ?? edgeIndex
      )
    }
    const transitionPasses: Record<'out' | 'inn', AppliedEffect[][]> = {
      out: pair ? sideEffectPasses(pair.out) : [],
      inn: pair ? sideEffectPasses(pair.inn) : []
    }
    const paintTransitionSide = (
      side: TransitionPair['out'],
      slot: 'out' | 'inn'
    ): ((layer: CanvasRenderingContext2D) => boolean) => {
      /**
       * null = 进场 / 出场的那一侧：这一侧没有画面。
       *
       * 什么都不画，于是转场把「下方已经合成好的画面」当作另一侧 ——
       * 这正是「每层向下作用」的架构该有的行为：V2 的进场转场，过渡的另一头
       * 就是 V1（或更下层）的画面；下面什么都没有时才是黑场。
       */
      if (!side) {
        sideSource[slot] = 'black'
        return () => false
      }
      return (layer) => {
        /**
         * 新解码器优先。
         *
         * 它给的一定是这一侧该有的那一帧，所以下面那条
         * `exact / front / stale / none` 回退梯子在这条路径上完全用不到 ——
         * 那条梯子存在的唯一理由是 `<video>` 不能按帧号取帧，只能事后比对
         * `currentTime` 够不够准，不准就只能「凑一帧」或者「整侧不画」。
         */
        const decoded = this.pickPulled(side.clip.id)
        if (decoded) {
          sideSource[slot] = 'pull'
          this.paintVisual(
            layer,
            decoded.image,
            decoded.width,
            decoded.height,
            clipOpacityAt(side.clip, frame),
            transitionPasses[slot]
          )
          return true
        }
        const extra = this.extraVideos.get(side.clip.id)
        const still = isStillAsset(side.asset.kind)
          ? this.stills.get(this.sourceUrlOf(side.asset)) ?? null
          : null
        // 容差和别处统一用 sourceTolerance()：以前这里是 0.2、extra 是 0.12，
        // 两侧用不同尺子量「算不算对齐」，交接的时候必然错开一小截
        const frontMatch =
          topVideo &&
          side.clip.id === topVideo.clip.id &&
          canDrawTransitionVideo(this.front) &&
          Math.abs(this.front.currentTime - side.sourceTimeSec) <= this.sourceTolerance()
        const compound = isCompoundAsset(side.asset.kind) ? compoundFrames.get(side.clip.id) ?? null : null
        // 优先挑「时间对得上」的解码器：拿一个还停在别处的 video 去画，
        // 就是边界抽搐的来源。都不准时才退而求其次，总比黑一块好。
        const extraReady = canDrawTransitionVideo(extra)
        const extraInTime =
          extraReady && Math.abs(extra!.currentTime - side.sourceTimeSec) <= this.sourceTolerance()
        const source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement | null = compound
          ? compound
          : still && still.naturalWidth > 0
            ? still
            : extraInTime
              ? extra!
              : frontMatch
                ? this.front
                : extraReady
                  ? extra!
                  : null
        sideSource[slot] = compound
          ? 'compound'
          : still && still.naturalWidth > 0
            ? 'still'
            : extraInTime
              ? 'exact'
              : frontMatch
                ? 'front'
                : extraReady
                  ? 'stale'
                  : 'none'
        const srcW =
          source instanceof HTMLVideoElement
            ? source.videoWidth
            : source instanceof HTMLImageElement
              ? source.naturalWidth
              : source instanceof HTMLCanvasElement
                ? source.width
                : 0
        const srcH =
          source instanceof HTMLVideoElement
            ? source.videoHeight
            : source instanceof HTMLImageElement
              ? source.naturalHeight
              : source instanceof HTMLCanvasElement
                ? source.height
                : 0
        if (!source || srcW <= 0 || srcH <= 0) return false
        /**
         * 走 paintVisual 而不是裸 drawImage。
         *
         * 这一行改动就是「转场吃到效果」的全部：paintVisual 会把这一侧的画面
         * 先过一遍 `transitionPasses[slot]`（这一侧自己的效果轮次）、
         * 再按片段自己的 `opacity` 合上去。
         * 原来这里是 `layer.drawImage(source, ...)`，于是两侧都是**原始素材**，
         * 片段的不透明度和挂在它身上的效果全部失效。
         *
         * 取 `transitionPasses[slot]` 而不是一组共用的轮次：两侧各吃自己的效果。
         */
        /**
         * 用片段自己的 opacity。
         *
         * 不从 stack 里查：跨剪切点时这一侧压根不在 stack 里（取的是余量帧），
         * 查不到就会退回 1，表现成「转场期间不透明度突然失效」。
         * 与 getLayersAtFrame 共用不透明度曲线，余量帧取端点。
         */
        const layerOpacity = clipOpacityAt(side.clip, frame)
        this.paintVisual(layer, source, srcW, srcH, layerOpacity, transitionPasses[slot])
        return true
      }
    }
    const transConsumed = new Set<string>()
    if (pair) {
      if (pair.out) transConsumed.add(pair.out.clip.id)
      if (pair.inn) transConsumed.add(pair.inn.clip.id)
    }
    let transPainted = false
    const paintActiveTransition = (): void => {
      if (transPainted || !pair || !activeTransition) return
      const startedTrans = performance.now()
      paintTransition(
        ctx,
        this.canvas.width,
        this.canvas.height,
        activeTransition.id,
        activeTransition.progress,
        numParam(activeTransition.params, 'amount', 1),
        paintTransitionSide(pair.out, 'out'),
        paintTransitionSide(pair.inn, 'inn'),
        /**
         * plate 归属标记：引擎实例 + 这条转场。有了它，某一侧暂时取不到源
         * （解码器在 seek）时会保留它上一帧的内容而不是被挖空 —— 后者会把一次
         * 解码抖动放大成「整侧画面消失若干帧」，是抽搐里最刺眼的那部分。
         */
        `${this.engineId}:${transitionSlotKey(activeTransition.slot)}`,
        activeTransition.params
      )
      /**
       * 两侧各自吃了几轮效果要能看到：「转场没吃到效果」这类反馈靠它一眼定位。
       * 轮数必须**分侧**记 —— 原来两侧打印同一个数字，恰好把「一侧有效果、
       * 另一侧被解析成空」这种最要紧的不对称藏住了。
       */
      const sideTag = (slot: 'out' | 'inn'): string => {
        const rounds = transitionPasses[slot].length
        return rounds ? `${sideSource[slot]}+${rounds}轮` : sideSource[slot]
      }
      const transMs = performance.now() - startedTrans
      previewLog.markTransition(transMs, sideTag('out'), sideTag('inn'))
      previewLog.record('draw.transition', transMs, 6)
      transPainted = true
    }

    /**
     * 素材位这一帧的画面：在场的素材片段取解好的帧（带着它自己的效果），已经结束的图片素材用静帧；
     * 参数里直接写路径的旧图片也放进来（引擎解好的，导出时等过）。
     * 必须紧挨着同步合成挂上：预览、导出、复合片段子引擎共用这一份模块级的表。
     */
    for (const [id, { at, source, index }] of ends) {
      const pic = this.materialPictureAt(source, index, at, null, compoundFrames, false,
        trackIndex.get(source[index].clip.trackId) ?? index)
      if (pic) heldPictures.set(id, pic)
    }
    const livePics = new Map<string, MotionPicture>()
    for (const [token, pick] of materials.picks) {
      const index = stack.findIndex((item) => item.clip.id === pick.clip.id)
      // 已经播完：用素材板上最后画过的那一帧（视频停在最后一帧、带效果的图保留效果），没有就用图片静帧
      const held = heldPictures.get(pick.clip.id)
      const pic =
        index >= 0
          ? this.materialPictureAt(stack, index, frame, topVideo, compoundFrames, canDrawVideo(this.front), trackIndex.get(pick.clip.trackId) ?? index)
          : held
            ? held
            : pick.asset.kind === 'image'
              ? stillPicture(this.stills.get(this.sourceUrlOf(pick.asset)))
              : null
      if (pic) livePics.set(token, pic)
    }
    for (const path of materials.paths) {
      const pic = stillPicture(this.stills.get(this.toMediaUrl(path)))
      if (pic) livePics.set(path, pic)
    }
    // 动效自己要画的素材画面（聊天里的视频 / 图片消息）：解好的帧 → `<video>` 兜底 → 图片静帧
    for (const item of motionMedia) {
      let pic: MotionPicture | null = null
      if (item.asset.kind === 'image') pic = stillPicture(this.stills.get(this.sourceUrlOf(item.asset)))
      else {
        const pulled = this.pulled.get(item.id)
        const el = this.extraVideos.get(item.id)
        if (pulled) pic = { image: pulled.image, width: pulled.width, height: pulled.height }
        else if (el && canDrawVideo(el)) pic = { image: el, width: el.videoWidth, height: el.videoHeight }
      }
      if (pic) livePics.set(item.key, pic)
    }
    setLivePictures(livePics)
    setEffectImageLookup(this.effectImages)
    setGrowImageLookup(this.growImages)
    setTalkCardImageLookup(this.growImages)
    setPcWindowImageLookup(this.growImages)

    let splitEffect: AppliedEffect | null = null
    /** 生效的那条分屏效果在栈里的位置（栈从下往上排）：见下面「分屏收哪些层」 */
    let splitIndex = -1
    for (const [index, item] of stack.entries()) {
      if (!isEffectAsset(item.asset.kind)) continue
      const effect = layerEffect(item, frame, this.project.fps)
      if (effect && isSplitEffect(effect.id)) {
        splitIndex = index
        // 分屏类卡点效果：注入拍点，并把它合并进 params（分屏渲染读的是 params.beats）。
        // MotionValues 只允许标量，而 beats 是数组，split.ts 那边也是按 unknown 取回来的，
        // 所以这里显式开一个口子，别让它在类型上假装是普通参数。
        const decoratedBeatFx = this.decorateMaskBeats([effect])[0] ?? effect
        const injected = (decoratedBeatFx as AppliedEffect & { beats?: number[] }).beats
        splitEffect = injected
          ? {
            ...decoratedBeatFx,
            params: {
              ...(decoratedBeatFx.params ?? {}),
              ...({ beats: injected } as unknown as MotionValues)
            }
          }
          : decoratedBeatFx
      }
    }
    const splitConsumed = new Set<string>()
    const splitSources: SplitPaintSource[] = []
    let splitHasImage = false
    if (splitEffect) {
      stack.forEach((item, index) => {
        if (!isSplitContent(item)) return
        /**
         * 分屏效果**上面**轨道的动效是叠在画面上的包装（金句卡、要点清单、开场大字…），照常画在最上层。
         *
         * 原来分屏把同一时间的所有画面层都收进格子，动效也算：半屏分屏只有一个素材格，
         * 动效又排在素材后面，于是直接被丢掉、也不再单独画 —— 和分屏重叠的卡片整段消失，
         * 放到再高的轨道上也一样（一次成片里 5 张卡片这样没了，AI 抓帧看到 0% 变化还以为是缓存）。
         * 和普通效果一样按层序算：只有分屏**下面**（或同一条轨上）的动效才是格子里的内容。
         */
        if (item.asset.kind === 'motion' && splitIndex >= 0 && index > splitIndex) return
        /**
         * 几何块遮罩卡点 / 万物生长只收效果条**下面**的画面：它们的画面片段是工具摆在效果条下面那几条轨上的，
         * 上面轨道的图片 / 视频（台标 PNG、角标、画中画）是叠在成片上的，照常画在最上层。
         * 别的分屏版式不动：它们一直是收下所有重叠画面（素材放在哪条轨上都进格子），改了旧工程会变样。
         */
        if (BELOW_ONLY_SPLITS.has(splitEffect.id) && splitIndex >= 0 && index > splitIndex) return
        splitConsumed.add(item.clip.id)
        const fxAbove = this.decorateMaskBeats(
          localEffectsAt(stack, index, frame, this.project.fps, trackIndex.get(stack[index].clip.trackId) ?? index, this.edgeTransitions)
        )
        const opacity = item.opacity
        const lane = videoLaneOf(timeline.tracks, item.clip.trackId)
        const localSec = (frame - item.clip.startFrame) / Math.max(1, this.project.fps)
        const startSec = item.clip.startFrame / Math.max(1, this.project.fps)
        if (item.asset.kind === 'motion') {
          const motionId = motionIdFromPath(item.asset.path)
          if (!motionId) return
          const length = item.clip.element?.totalFrames ?? Math.max(1, clipDurationFrames(item.clip))
          const progress = elementPlaybackFrame(item.clip, frame - item.clip.startFrame) / length
          // 分屏格子里的动效同样要吃关键帧，否则同一个动效在分屏内外行为不一致
          const params = resolveClipParams(item.clip, item.clip.motion?.params, frame - item.clip.startFrame)
          splitSources.push({
            opacity,
            srcW: this.canvas.width,
            srcH: this.canvas.height,
            lane,
            kind: 'motion',
            localSec,
            startSec,
            label: item.asset.name,
            clipId: item.clip.id,
            paint: (dest, box) => {
              /**
               * 每个格子一块板，按片段复用（原来每帧每格 createElement('canvas') 一次：
               * 播放时每秒几十块新画布 + 新的 GPU 纹理，全靠垃圾回收收拾）。
               */
              let plate = this.splitPlates.get(item.clip.id)
              if (plate) this.splitPlates.delete(item.clip.id)
              else plate = document.createElement('canvas')
              this.splitPlates.set(item.clip.id, plate)
              const pw = Math.max(2, Math.round(box.w))
              const ph = Math.max(2, Math.round(box.h))
              if (plate.width !== pw || plate.height !== ph) {
                plate.width = pw
                plate.height = ph
              }
              const plateCtx = plate.getContext('2d')
              if (!plateCtx) return
              plateCtx.setTransform(1, 0, 0, 1, 0, 0)
              plateCtx.globalAlpha = 1
              plateCtx.globalCompositeOperation = 'source-over'
              plateCtx.filter = 'none'
              plateCtx.clearRect(0, 0, pw, ph)
              drawMotionAsset(plateCtx, motionId, progress, plate.width, plate.height, undefined, { ...params, __clipSec: length / this.project.fps, __elementPart: item.clip.element?.part ?? '' }, 1, this.graphics.image(item.clip.id) ?? this.scenes.image(item.clip.id))
              const drawPlate = (layer: CanvasRenderingContext2D, destBox: { x: number; y: number; w: number; h: number }): void => {
                layer.drawImage(plate, destBox.x, destBox.y, destBox.w, destBox.h)
              }
              const fx = this.getFx()
              const work = this.fxCanvas
              // drawPlate 只是一次 drawImage（动效已经先画进 plate 了），可以走直绘
              if (fxAbove.length && fx && work)
                blitWithEffects(dest, work, fx, box, 1, fxAbove, drawPlate, this.showGuides(), true)
              else dest.drawImage(plate, box.x, box.y, box.w, box.h)
            }
          })
          return
        }
        // 分屏格子也走新解码器优先（复合片段用子引擎渲染好的离屏画布）
        if (item.asset.kind === 'image') splitHasImage = true
        const picked = this.layerSourceOf(item, topVideo, compoundFrames, canDrawVideo(this.front))
        const source = picked?.image ?? null
        const srcW = picked?.width ?? 0
        const srcH = picked?.height ?? 0
        splitSources.push({
          opacity,
          srcW: srcW || 16,
          srcH: srcH || 9,
          lane,
          kind: 'media',
          localSec,
          startSec,
          label: item.asset.name,
          clipId: item.clip.id,
          hasAudio: Boolean(item.clip.hasAudio),
          // 人物格按人脸取景（split.ts faceFitBox）：人脸框是对着这条片段的源画面标的
          face: item.clip.faceSpans?.length ? clipFaceAt(item.clip, (item as { sourceTimeSec?: number }).sourceTimeSec) : item.clip.face,
          paint: (dest, box) => {
            if (!source || srcW <= 0 || srcH <= 0) return
            const fx = this.getFx()
            const work = this.fxCanvas
            /**
             * 分屏格子里的效果也先走 GPU（和普通图层同一套判定）。原来这里直接 blitWithEffects：
             * 圆头像底下那层素材叠一个基础调色，就是每帧整幅 getImageData + JS 逐像素，一帧多 17 ms。
             */
            if (fxAbove.length && this.tryPaintVisualGl(dest, source, srcW, srcH, box, 1, [fxAbove])) return
            if (fxAbove.length && fx && work) {
              blitWithEffects(
                dest,
                work,
                fx,
                box,
                1,
                fxAbove,
                (layer, destBox) => {
                  layer.drawImage(source, destBox.x, destBox.y, destBox.w, destBox.h)
                },
                this.showGuides(),
                true
              )
            } else {
              dest.drawImage(source, box.x, box.y, box.w, box.h)
            }
          }
        })
      })
    }

    let splitPainted = false
    const pairInStack = Boolean(
      pair &&
      stack.some(
        (item) => item.clip.id === pair.out?.clip.id || item.clip.id === pair.inn?.clip.id
      )
    )
    /**
     * 两侧都不在 stack 里 → 这一帧不画转场。
     *
     * 窗口是被夹在两侧片段的并集范围内算出来的（`resolveTransitionPlan` 里
     * `ws = Math.max(outClip.startFrame, …)` / `we = Math.min(clipEndFrame(inClip), …)`），
     * 所以窗口内每一帧本该至少有一侧在场。两侧同时不在场只有一个原因：
     * 它们被 solo / 隐藏过滤掉了。
     *
     * 原来这里会在**最底层**补画一次转场 —— 那时画布刚清屏，转场的「黑场侧」
     * 露出的是清屏底色，而正常路径下露出的是下层轨道的画面，两种情况表现不一致。
     * 更重要的是：作用目标已经不可见了，还画一个过渡出来是错的。
     */
    if (pair && activeTransition && !splitEffect && !pairInStack) {
      previewLog.setTransitionState('两侧画面都被 solo/隐藏过滤掉了，不画转场')
      previewLog.warnOnce(
        `trans-hidden:${transitionSlotKey(activeTransition.slot)}`,
        'transition',
        '转场的两侧画面都不可见（被 solo 或隐藏过滤），这一帧不画转场',
        {
          转场: `${activeTransition.id}（${transitionSlotKey(activeTransition.slot)}）`,
          出场侧: pair.out?.clip.id ?? '(黑场)',
          入场侧: pair.inn?.clip.id ?? '(黑场)',
          帧: frame,
          提示: '检查是不是有轨道开了 solo，或者两侧片段被设为隐藏'
        }
      )
      previewLog.count('transition.sidesHidden')
    }
    /** 每层吃到几轮效果，合成自检要用（放在循环外累计，循环里填）。 */
    const passesByIndex = new Map<number, number>()
    // 跟踪绑定按「这一帧记下的摆放」带着上方的贴纸走：每次合成换一个号，旧帧 / 别的引擎记的不认
    geometryEpochSeq += 1
    const epoch = geometryEpochSeq
    setFxGeometryEpoch(epoch)
    for (let index = 0; index < stack.length; index += 1) {
      const item = stack[index]
      if (isEffectAsset(item.asset.kind) || isTransitionAsset(item.asset.kind)) {
        const id = item.clip.effect?.id ?? effectIdFromPath(item.asset.path) ?? ''
        if (EB8_MV_IDS.has(id)) {
          const effect = layerEffect(item, frame, this.project.fps)
          if (effect) {
            const params = effect.params ?? {}
            const image = typeof params.img === 'string' && params.img ? this.effectImages(params.img) : null
            paintEditor8Mv(ctx, id, this.canvas.width, this.canvas.height, params, effect.time ?? 0, effect.duration ?? 4, image)
          }
          continue
        }
        // 自己画底色 / 标题卡的分屏（小窗类卡点）：下面这一刻一条画面都没有（标题卡、片尾字卡）也在它自己的层位画
        if (index === splitIndex && splitEffect && !splitPainted && SELF_DRAWN_SPLITS.has(splitEffect.id)) {
          this.paintSplit(ctx, splitEffect, splitSources, splitHasImage)
          splitPainted = true
        }
        continue
      }
      // 收进了包装素材位的画面：画在包装里，不再单独铺满（分屏另算，它自己收所有重叠画面）
      if (item.consumedBy?.length && !splitConsumed.has(item.clip.id)) continue
      if (transConsumed.has(item.clip.id) && !splitConsumed.has(item.clip.id)) {
        /**
         * 这一层被转场吃掉了，轮次也要记进自检表。
         *
         * 原来这里直接 `continue`，`passesByIndex` 压根没填 —— 于是合成日志里
         * 转场两侧的层永远不带「+N轮效果」。排查「转场没吃到效果」时最该看的那一行，
         * 恰好是唯一看不到的，只能靠读代码反推。
         * 转场侧的轮次是 `sideEffectPasses` 按侧解出来的（不在场的一侧走边界帧），
         * 这里按 slot 取回来填上。
         */
        const rounds =
          item.clip.id === pair?.out?.clip.id
            ? transitionPasses.out.length
            : item.clip.id === pair?.inn?.clip.id
              ? transitionPasses.inn.length
              : 0
        if (rounds) passesByIndex.set(index, rounds)
        if (!splitEffect) paintActiveTransition()
        continue
      }
      if (splitConsumed.has(item.clip.id)) {
        if (!splitPainted && splitEffect && splitSources.length) {
          this.paintSplit(ctx, splitEffect, splitSources, splitHasImage)
          splitPainted = true
        }
        continue
      }
      // 作用在这一层上的效果轮次：普通效果条仍然合成一轮，每条效果链复合片段各自展开成若干轮
      const passes = this.effectPassesAt(
        stack,
        index,
        frame,
        trackIndex.get(stack[index].clip.trackId) ?? index
      )
      if (passes.length) passesByIndex.set(index, passes.length)
      // 动效 / 贴纸的参数同样要过一遍关键帧求值（原来这两类直接透传静态值）
      const localFrame = frame - item.clip.startFrame
      if (item.asset.kind === 'motion') {
        const id = motionIdFromPath(item.asset.path)
        if (!id) continue
        const length = item.clip.element?.totalFrames ?? Math.max(1, clipDurationFrames(item.clip))
        const motionTime = elementPlaybackFrame(item.clip, localFrame) / length
        // __clipSec：片段的真实时长（秒）。按秒计时的动作（入场 0.6 秒、秒关键帧、粒子物理）要靠它，
        // 只给进度的话一条 3 秒和一条 8 秒的片段入场快慢会差一倍
        const motionParams = { ...resolveClipParams(item.clip, item.clip.motion?.params, localFrame), __clipSec: length / Math.max(1, this.project.fps), __elementPart: item.clip.element?.part ?? '' }
        const motionAt = performance.now()
        const motionDone = (): void => previewLog.record('draw.motion', performance.now() - motionAt, 6)
        // 跟踪绑定：下面轨道上有「跟踪绑定」带着它时，先画到一张透明画布上，再按跟踪的变换贴上来
        const carry = this.carryFor(item, frame, trackIndex, epoch, false)
        const motionCtx = carry ? this.carryLayer() : ctx
        if (passes.length && motionCtx) {
          // 先整层画进板子，再当普通画面过效果链：能走 GPU（见 overlayPlateCtx）
          const plate = this.overlayPlateCtx()
          if (plate) {
            drawMotionAsset(plate, id, motionTime, plate.canvas.width, plate.canvas.height, undefined, motionParams, 1, this.graphics.image(item.clip.id) ?? this.scenes.image(item.clip.id))
            this.paintVisual(motionCtx, plate.canvas, plate.canvas.width, plate.canvas.height, item.opacity, passes)
            if (carry) this.flushCarry(ctx, carry)
            motionDone()
            continue
          }
          const work = this.fxCanvas ?? (this.getFx(), this.fxCanvas)
          if (work) {
            const box = { x: 0, y: 0, w: work.width, h: work.height }
            this.paintWithPasses(motionCtx, box, item.opacity, passes, (layer) => {
              drawMotionAsset(
                layer,
                id,
                motionTime,
                work.width,
                work.height,
                undefined,
                motionParams,
                1,
                this.graphics.image(item.clip.id) ?? this.scenes.image(item.clip.id)
              )
            })
            if (carry) this.flushCarry(ctx, carry)
            motionDone()
            continue
          }
        }
        this.paintOverlayScaled(motionCtx ?? ctx, (target, w, h) =>
          drawMotionAsset(target, id, motionTime, w, h, undefined, motionParams, item.opacity, this.graphics.image(item.clip.id) ?? this.scenes.image(item.clip.id))
        )
        if (carry && motionCtx) this.flushCarry(ctx, carry)
        motionDone()
        continue
      }
      if (item.asset.kind === 'sticker') {
        const stickerId = item.clip.sticker?.id ?? stickerIdFromPath(item.asset.path)
        if (!stickerId) continue
        const length = item.clip.element?.totalFrames ?? Math.max(1, clipDurationFrames(item.clip))
        const progress = elementPlaybackFrame(item.clip, localFrame) / length
        const params = { ...resolveClipParams(item.clip, item.clip.sticker?.params, localFrame), __clipSec: length / Math.max(1, this.project.fps) }
        const stickerAt = performance.now()
        const stickerDone = (): void => previewLog.record('draw.sticker', performance.now() - stickerAt, 4)
        /**
         * 贴纸也要能吃挂在它身上的效果。
         *
         * 原来这里无条件直接画在主画布上，算出来的 `passes` 被丢掉 —— 而
         * `isFxPassthrough` 又把贴纸当成「挂载层」让效果穿过去作用到下面的画面。
         * 两头都不通的结果是「给贴纸加效果」这件事压根做不到。
         * 现在和动效一致：有效果就在离屏画布上画完再整层过效果链。
         */
        const carry = this.carryFor(item, frame, trackIndex, epoch, false)
        const stickerCtx = carry ? this.carryLayer() : ctx
        if (passes.length && stickerCtx) {
          // 同动效：整层画进板子再过效果链，调色类效果走 GPU
          const plate = this.overlayPlateCtx()
          if (plate) {
            drawStickerAsset(plate, stickerId, progress, plate.canvas.width, plate.canvas.height, params, 1)
            this.paintVisual(stickerCtx, plate.canvas, plate.canvas.width, plate.canvas.height, item.opacity, passes)
            if (carry) this.flushCarry(ctx, carry)
            stickerDone()
            continue
          }
          const work = this.fxCanvas ?? (this.getFx(), this.fxCanvas)
          if (work) {
            const box = { x: 0, y: 0, w: work.width, h: work.height }
            this.paintWithPasses(stickerCtx, box, item.opacity, passes, (layer) => {
              drawStickerAsset(layer, stickerId, progress, work.width, work.height, params, 1)
            })
            if (carry) this.flushCarry(ctx, carry)
            stickerDone()
            continue
          }
        }
        this.paintOverlayScaled(stickerCtx ?? ctx, (target, w, h) => drawStickerAsset(target, stickerId, progress, w, h, params, item.opacity))
        if (carry && stickerCtx) this.flushCarry(ctx, carry)
        stickerDone()
        continue
      }
      const opacity = item.opacity
      // 效果链复合片段本身不画：它已经被展开成作用在下层画面上的效果轮次了
      if (isEffectChainAsset(item.asset)) continue
      // 独立画面层的复合片段：先递归渲染子时间线到离屏画布，再把结果当作本层的“源”，
      // 于是挂在这一层上的效果（遮罩/马赛克…）作用的是整条子时间线合成后的画面。
      if (isCompoundAsset(item.asset.kind)) {
        const child = compoundFrames.get(item.clip.id)
        if (child) {
          this.paintVisual(ctx, child, child.width, child.height, opacity, passes)
        }
        continue
      }
      if (topVideo && item.clip.id === topVideo.clip.id) {
        // 转场收尾那一帧，顶层画面刚从「转场两侧的备用解码器」交回 front，
        // 而 front 是在剪切点上才换源的，这会儿往往还在 seek。
        // 只看 front 就会 continue 掉，清屏后的黑底直接露出来 —— 就是转场过后那下黑帧。
        // 备用解码器还在正确位置上时用它顶住，交接才是连续的。
        // 清屏前已经问过一次了（见上面的 topPick），这里直接复用：
        // 重新算一遍不但浪费，还可能因为 front 状态在这几毫秒里变了而得出不一致的结论。
        // 新解码器优先：它给的一定是第 N 帧，不需要任何「够不够准」的判断
        const decoded = this.pickPulled(item.clip.id)
        if (decoded) {
          previewLog.setTopSource('pull')
          this.paintVisual(ctx, decoded.image, decoded.width, decoded.height, opacity, passes)
          continue
        }
        const pick = topPick ?? this.pickTopSource(item.clip.id, item.sourceTimeSec)
        previewLog.setTopSource(pick.state)
        if (pick.el) {
          this.paintVisual(ctx, pick.el, pick.el.videoWidth, pick.el.videoHeight, opacity, passes)
        }
        continue
      }
      if (isStillAsset(item.asset.kind)) {
        if (isCaptionAsset(item.asset.path)) {
          const capTotal = Math.max(1, clipDurationFrames(item.clip))
          const capLocal = Math.max(0, frame - item.clip.startFrame)
          // 跟踪绑定开了「字幕也跟着走」时字幕同样先画到透明画布上再按变换贴
          const capCarry = this.carryFor(item, frame, trackIndex, epoch, true)
          const capCtx: CanvasRenderingContext2D = (capCarry ? this.carryLayer() : null) ?? ctx
          // 字幕样式参数同样过关键帧：位置/缩放/描边这些都能做成动画
          const capParams: Record<string, unknown> = resolveClipParams(item.clip, item.clip.subtitle?.params, capLocal)
          const capAnim = typeof capParams.anim === 'string' ? capParams.anim : ''
          paintSubtitleText(
            capCtx,
            item.asset.name,
            this.canvas.width,
            this.canvas.height,
            opacity,
            // 「接上一句」的字幕动画：现查同轨前后几条字幕（见 subtitleScene.ts）
            subtitleAnimWantsContext(capAnim) ? { ...capParams, ...this.captionContextOf(item.clip) } : capParams,
            capLocal / Math.max(1, this.project.fps),
            capTotal / Math.max(1, this.project.fps)
          )
          if (capCarry && capCtx !== ctx) this.flushCarry(ctx, capCarry)
          continue
        }
        // 动图（GIF）：这一帧该显示的那一帧已经按片段时间解好放在 pulled 里（见 pullAnimatedImages）
        const animatedFrame = this.pickPulled(item.clip.id)
        if (animatedFrame) {
          this.paintVisual(ctx, animatedFrame.image, animatedFrame.width, animatedFrame.height, opacity, passes)
          continue
        }
        const src = this.sourceUrlOf(item.asset)
        const image = this.stills.get(src)
        if (image && image.naturalWidth > 0) {
          this.paintVisual(ctx, image, image.naturalWidth, image.naturalHeight, opacity, passes)
        } else {
          void this.loadStill(src).then((loaded) => {
            if (loaded) {
              void this.drawFrame(this.clock.frame, { preview: true, skipSeek: true, presentOnly: true })
            }
          })
        }
        continue
      }
      const decoded = this.pickPulled(item.clip.id)
      if (decoded) {
        this.paintVisual(ctx, decoded.image, decoded.width, decoded.height, opacity, passes)
        continue
      }
      const extra = this.extraVideos.get(item.clip.id)
      if (canDrawVideo(extra)) {
        this.paintVisual(ctx, extra!, extra!.videoWidth, extra!.videoHeight, opacity, passes)
      }
    }
    // 合成是效果链 / 分屏 / 转场的实际绘制处，绘制慢基本都慢在这一段
    stage('composite', 16)
    // 涂鸦：引擎级独立叠加层。直接扫描时间线上的 fx-doodle 效果条，
    // 不依赖图层过滤，没有视频时同样能渲染；绘制中该条始终显示完整笔迹。
    {
      const doodleTimeline = getTimeline(this.project, this.timelineId)
      for (const clip of doodleTimeline?.clips ?? []) {
        if (clip.hidden) continue
        const assetPath = this.project.assets.find((asset) => asset.id === clip.assetId)?.path ?? ''
        const effectId = clip.effect?.id ?? effectIdFromPath(assetPath)
        if (effectId !== 'fx-doodle') continue
        if (frame < clip.startFrame || frame >= clipEndFrame(clip)) continue
        const totalFrames = Math.max(1, clipDurationFrames(clip))
        const local = frame - clip.startFrame
        /**
         * 进度分母用 `totalFrames - 1`：`local` 的取值是 0..totalFrames-1，
         * 除以 totalFrames 的话最后一帧只到 (N-1)/N —— 180 帧差 0.56%（最后一笔的尾巴画不出来），
         * 12 帧的短条只画到 91.7%。单帧片段退化成 1（分母钳到 1）。
         */
        const span = Math.max(1, totalFrames - 1)
        const progress = this.doodleAuthoringClipId === clip.id ? 1 : Math.min(1, Math.max(0, local / span))
        paintDoodle(
          ctx,
          this.canvas.width,
          this.canvas.height,
          {
            id: 'fx-doodle',
            params: (clip.effect?.params ?? {}) as MotionValues,
            progress,
            time: local / Math.max(1, this.project.fps),
            duration: totalFrames / Math.max(1, this.project.fps)
          },
          local / Math.max(1, this.project.fps)
        )
      }
    }
    stage('doodle', 4)
    // 诊断：两侧都解出来了却一次都没画 —— 只可能是被分屏效果那条分支吞掉了
    if (pair && activeTransition && !transPainted) {
      previewLog.setTransitionState(
        splitEffect ? '被分屏效果吞掉（转场没画）' : '解出了两侧但没走到绘制'
      )
      previewLog.warn('transition', '转场解出了两侧却没画出来', {
        frame,
        splitEffect: splitEffect?.id ?? null,
        out: pair.out?.clip.id ?? null,
        inn: pair.inn?.clip.id ?? null
      })
    }
    /**
     * 转场两侧的摘要：片段 id + 取帧来源 + 效果轮数，各侧独立。
     * 「出 … +1轮 / 入 … +0轮」这种不对称就是「转场没吃到效果」的指纹。
     */
    const transitionSides = pair
      ? [
        `出:${pair.out ? `${pair.out.clip.id} ${sideSource.out} +${transitionPasses.out.length}轮` : '黑场'}`,
        `入:${pair.inn ? `${pair.inn.clip.id} ${sideSource.inn} +${transitionPasses.inn.length}轮` : '黑场'}`
      ].join(' / ')
      : null
    // 合成自检：这一帧到底画了哪些层、哪些效果没生效（节流 + 层构成变化触发）
    this.auditComposition(stack, frame, passesByIndex, transitionLayers, Boolean(pair), transitionSides)
    const paintReason = presentOnly ? 'seeked' : preview ? 'preview' : 'exact'
    previewLog.markPaint(paintReason)
    previewLog.markDraw(performance.now() - started)
    this.notifyPaint(frame, paintReason, this.standInLag)
  }

  /**
   * 出图回调：每真正画出一帧通知一次（帧号 + 出图原因 + 顶替帧落后几帧）。
   *
   * 给测速台和诊断面板用 —— 「画面到底刷新了几次、画的是哪一帧、落后播放头多少」
   * 只有出图那一刻知道。`standInLag` > 0 表示这一帧里有层用的是更早的现成帧顶上的
   * （画面比播放头慢这么多个时间线帧）。没有订阅者时只是一次空集合判断。
   */
  private readonly paintListeners = new Set<(frame: number, reason: string, standInLag: number) => void>()

  onPaint(listener: (frame: number, reason: string, standInLag: number) => void): () => void {
    this.paintListeners.add(listener)
    return () => {
      this.paintListeners.delete(listener)
    }
  }

  private notifyPaint(frame: number, reason: string, standInLag: number): void {
    // 暂停后的「画面是不是停在播放头上」只认精确帧：顶替帧不算数
    if (standInLag === 0 && !this.released) {
      this.lastPaintedFrame = frame
      PreviewEngine.displayed.set(this.canvas, {
        project: this.project, timelineId: this.timelineId ?? this.project.activeTimelineId, frame
      })
    } else {
      PreviewEngine.displayed.delete(this.canvas)
    }
    if (!this.paintListeners.size) return
    for (const listener of this.paintListeners) {
      try {
        listener(frame, reason, standInLag)
      } catch {
        // 订阅者自己出错不能连带打断出图
      }
    }
  }

  dispose(): void {
    // 排着的着色器预编译不能再跑：GlStage 释放后再调 warm 会重新建一个 GL 上下文（泄漏）
    if (this.released) return
    this.released = true
    PreviewEngine.displayed.delete(this.canvas)
    retainEffectHosts(this.engineId)
    releaseDoodleCache()
    this.graphics.dispose()
    this.scenes.dispose()
    if (this.drawRaf) cancelAnimationFrame(this.drawRaf)
    if (this.presentRaf) cancelAnimationFrame(this.presentRaf)
    this.presentWanted = null
    this.displayObserver?.disconnect()
    this.displayObserver = null
    window.clearTimeout(this.drawExactTimer)
    window.clearTimeout(this.extraSeekTimer)
    this.extraSeekTimer = 0
    this.cancelBackVfc()
    this.front.removeEventListener('seeked', this.onAnySeeked)
    this.back.removeEventListener('seeked', this.onAnySeeked)
    this.clock.dispose()
    this.front.pause()
    this.back.pause()
    this.front.removeAttribute('src')
    this.back.removeAttribute('src')
    this.front.load()
    this.back.load()
    this.mixer.dispose()
    this.pruneExtras(new Set())
    this.releaseStills()
    this.trimSplitPlates(true)
    for (const surface of [this.plateCanvas, this.overlayCanvas, this.carryCanvas, this.fxCanvas,
      this.warmCanvas, ...this.chains.map(stage => stage?.canvas)]) {
      if (surface && surface !== this.canvas) surface.width = surface.height = 0
    }
    this.overlayCanvas = this.carryCanvas = this.fxCanvas = this.warmCanvas = null
    this.overlayCtx = this.carryCtx = this.fxCtx = this.warmCtx = null
    this.plateCanvas = null
    this.plateCtx = null
    this.animated.dispose()
    /**
     * 解码器持有文件句柄和硬件解码会话，缓存持有 GPU 侧的 ImageBitmap ——
     * 都必须显式释放。硬件解码会话的并发数是有上限的，不释放会导致反复开关预览之后
     * 再也拿不到解码器（表现和 WebGL 上下文耗尽一样：静默退回旧路径）。
     */
    this.pulled.clear()
    // 借来的池子不能替主人关，只把自己的租约放掉
    if (this.ownsFrames) void this.frames.dispose()
    else this.frames.releaseLeases(this.engineId)
    this.clearCompoundCache()
    this.chains = [null, null]
    // WebGL 上下文数量有上限（Chromium 约 16 个），不主动释放会导致
    // 反复开关预览之后再也拿不到上下文，效果链静默退回 Canvas2D
    this.glStage.dispose()
  }

  /** 取帧逐次跟踪（诊断 / 测速台用，平时不装）。见 FrameSourcePool.setTrace。 */
  setFrameTrace(trace: ((entry: Record<string, unknown>) => void) | null): void {
    this.frames.setTrace(trace)
  }

  /** GL 效果台的诊断快照（HUD / 一键导出报告用）。 */
  glDiagnostics(): Record<string, unknown> {
    return this.glStage.snapshot()
  }

  /**
   * 取帧管线的诊断快照。
   *
   * 「预览为什么不流畅」在新架构下只有三种答案，这份快照能把它们分开：
   * 命中率低 = 访问模式乱跳或缓存预算不够；seek 次数高 = 前滚策略没生效；
   * 两个都正常但还是慢 = 合成（效果链 / 转场 / 分屏）本身太贵，和取帧无关。
   */
  frameSourceDiagnostics(): Record<string, unknown> {
    const s = this.frames.stats()
    const total = s.hits + s.misses
    return {
      命中率: total ? `${((s.hits / total) * 100).toFixed(1)}%` : '-',
      命中: s.hits,
      未命中: s.misses,
      已解码帧: s.decoded,
      转换帧: s.converted,
      跳过帧: s.skippedDecode,
      预读帧: s.readAhead,
      让位: s.yields,
      整组解码: s.gopRuns,
      等解码ms: s.decodeWaitMs,
      转换ms: s.convertMs,
      播放顶替: previewLog.counterOf('frames.playStandIn'),
      播放合并: previewLog.counterOf('play.coalesced'),
      预读源: this.preferProxies ? '代理优先' : '原始文件',
      seek次数: s.seeks,
      缓存帧数: s.entries,
      缓存占用MB: Number((s.bytes / 1048576).toFixed(1)),
      淘汰: s.evicted,
      打开的文件: s.files,
      解码器: s.readers
    }
  }
}
