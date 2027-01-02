import type { ProgramUpdateApi, ProgramUpdate } from '../shared/programUpdate'
import type { LivePipeMedia, LivePipeState } from '../shared/livePipe'
import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { connect, type Socket } from 'node:net'
import type { Asset, Project } from '@kb/project-schema'
import type { CompositePlan, ExportSettings } from '@kb/export-ffmpeg'
import type { AgentChatRequest, AgentChatResult } from '../shared/agentChat'
import type { DouyinDownloadProgress, DouyinDownloadRequest, DouyinDownloadResult, DouyinReference, DouyinProfileProgress, DouyinProfileResult } from '../shared/douyinDownload'
import type {
  WebMediaFetchRequest,
  WebMediaFetchResult,
  WebMediaInspectRequest,
  WebMediaInspectResult,
  WebMediaSearchRequest,
  WebMediaSearchResult,
  WebMediaSettings,
  WebMediaSourceNote,
  WebMediaStatus,
  WebFootageCheck,
  WebFootageCleanRequest,
  WebFootageCleanResult,
  WebChannelRequest,
  WebChannelResult
} from '../shared/webMedia'
import type {
  ArticleRequest,
  ArticleResult,
  ReferenceVideoRequest,
  ReferenceVideoResult,
  ResearchRequest,
  ResearchResult,
  VideoSourceRequest,
  VideoSourceResult
} from '../shared/research'
import type { RepoInfoRequest, RepoInfoResult, TourExampleRequest, TourExampleResult, TourPageRequest, TourPageResult } from '../shared/repoTour'
import type { WebSfxFetchRequest, WebSfxFetchResult, WebSfxSearchRequest, WebSfxSearchResult } from '../shared/webSfx'
import type { SoundFontFile, SoundFontImportResult } from '../shared/soundfont'
import type { SoundFontCatalogStatus, SoundFontDownloadProgress, SoundFontDownloadResult } from '../shared/soundfontCatalog'
import type { MidiOpenResult, MidiSaveRequest, MidiSaveResult } from '../shared/pianoRoll'
import { AGENT_SETUP_CHANNEL, AGENT_MODELS_CHANNEL, type AgentModels, type AgentCatalog, type AgentSetup } from '../shared/localAgents'
import type { AgentStreamRequest, AgentStreamEvent, AgentStreamPacket, AgentStreamResult } from '../shared/agentStream'
import {
  AGENT_STREAM_ABORT_CHANNEL,
  AGENT_STREAM_CHANNEL,
  AGENT_STREAM_EVENT_CHANNEL
} from '../shared/agentStream'
import type { InferenceState } from '../shared/inference'
import type { AsrProgress, AsrRequest, AsrResult, ExtractFramesRequest, ExtractFramesResult } from '../shared/asr'
import type { VisionVideoRequest, VisionVideoResult } from '../shared/visionVideo'
import type { ReadDocumentResult } from '../shared/documentText'
import type { SkillFileEntry, SkillFileResult, SkillImportResult, SkillSaveRequest } from '../shared/skillFiles'
import type { CoverPickSaveRequest, CoverPickSaveResult, CoverWriteRequest, CoverWriteResult } from '../shared/coverFile'
import type { ExportDirChangeResult, ExportDirInfo, ExportTargetsRequest, ExportTargetsResult } from '../shared/exportDir'
import type { ManualUpload, UploadRequest } from '../shared/manualUpload'
import type {
  TemplateExportRequest,
  TemplateFileResult,
  TemplateImportResult,
  TemplateKind,
  TemplateLoadResult,
  TemplateMaterializeRequest,
  TemplateMaterializeResult,
  TemplateSaveRequest,
  TemplateSaveResult,
  TemplateSummary
} from '../shared/templates'
import type { SkillPreviewList } from '../shared/skillPreview'
import type {
  FrameBatchRequest,
  FrameBatchResult,
  FrameSequenceRequest,
  FrameSequenceResult
} from '../shared/frameSequence'
import { aiMattingPreferences, resolveMattingRequest } from '../shared/matting'
import type { MattingApplyRequest, MattingApplyResult, MattingProgress } from '../shared/matting'
import type {
  SamDownloadProgress,
  SamDownloadResult,
  SamProposeRequest,
  SamProposeResult,
  SamSegmentRequest,
  SamSegmentResult,
  SamStatus,
  SamTrackProgress,
  SamTrackRequest,
  SamTrackResult
} from '../shared/samModel'
import type { FaceMeshImageResult, FaceMeshTrackProgress, FaceMeshTrackRequest, FaceMeshTrackResult } from '../shared/faceMesh'
import type { SpeakerDiarizeRequest, SpeakerDiarizeResult } from '../shared/speakers'
import type {
  LipSyncDownloadProgress,
  LipSyncDownloadResult,
  LipSyncProgress,
  LipSyncRequest,
  LipSyncResult,
  LipSyncSetupProgress,
  LipSyncSetupResult,
  LipSyncSetupTarget,
  LipSyncStatus
} from '../shared/lipSync'
import type {
  PianoVideoCalibrateRequest,
  PianoVideoCalibrateResult,
  PianoVideoProgress,
  PianoVideoTranscribeRequest,
  PianoVideoTranscribeResult
} from '../shared/pianoVideo'
import type { ColmapEngineStatus, ColmapTrackProgress, ColmapTrackRequest, ColmapTrackResult } from '../shared/colmapTrack'
import { PRE_EDIT_ACTION_CHANNEL, PRE_EDIT_STATE_CHANNEL, type PreEditAction, type PreEditState } from '../shared/preEdit'
import { QUICK_FLOW_ACTION_CHANNEL, QUICK_FLOW_STATE_CHANNEL, type QfAction, type QfWindowState } from '../shared/quickFlow'
import {
  PUBLISH_STATE_CHANNEL,
  type PublishCoverRatio,
  type PublishJob,
  type PublishJobDraft,
  type PublishPlatformId,
  type PublishSettings,
  type PublishState,
  type PublishVideoCandidate
} from '../shared/autoPublish'
import {
  DOUYIN_CLI_PROGRESS_CHANNEL,
  DOUYIN_CLI_STATE_CHANNEL,
  type DouyinAccount,
  type DouyinCliState,
  type DouyinInstallInfo,
  type DouyinInstallProgress,
  type DouyinLoginStep
} from '../shared/douyinCli'
import {
  DA_EDITOR_REQUEST_CHANNEL,
  DA_NAVIGATE_CHANNEL,
  DA_STATE_CHANNEL,
  DA_TASK_CHANNEL,
  type DaCommentBatch,
  type DaCommentPlan,
  type DaEditorInfo,
  type DaEditorRequest,
  type DaNavigate,
  type DaPublishDraft,
  type DaPublishJob,
  type DaPublishPlan,
  type DaQuery,
  type DaQueryResult,
  type DaSettings,
  type DaState,
  type DaTab,
  type DaTaskReply,
  type DaTaskRequest
} from '../shared/douyinAssistant'
import type { LiveOcrEngine, LiveOcrResult, LiveOcrSource, LiveOcrStatus } from '../shared/liveOcr'
import type { IceCubeConfig, IceCubeInstallResult, IceCubeProgress, IceCubeRenderRequest, IceCubeRenderResult, IceCubeStatus } from '../shared/iceCube'
import type {
  BlenderSingerConfig,
  BlenderSingerInstallResult,
  BlenderSingerPlan,
  BlenderSingerPrepareResult,
  BlenderSingerProgress,
  BlenderSingerRenderRequest,
  BlenderSingerRenderResult,
  BlenderSingerStatus
} from '../shared/blenderSinger'
import type { HostEncodeInfo, HostEncodeResult, HostEncodeStart, HostMatteCut } from '../shared/characterHost'
import type { HardwareCheckItem, HardwareDeepProgress, HardwareDeepResult } from '../shared/hardwareCheck'
import type { MetahumanCharacter, MetahumanInstallResult, MetahumanInstallTarget, MetahumanJob, MetahumanSetupStatus, MetahumanStatus, MetahumanSubmitResult, MetahumanTalkRequest } from '../shared/metahuman'
import type {
  MotionFileResult,
  MotionInspectResult,
  MotionProgress,
  MotionRunRequest,
  MotionRunResult,
  MotionStageRequest,
  MotionTemplateInfo,
  MotionWriteRequest
} from '../shared/motionTemplate'
import type { GsLoaded, GsInfo } from '../../../../packages/project-schema/src/gsMotion'
import type { BlenderConvertResult, BlenderStatus } from '../shared/blender'
import type { StickerCutoutResult } from '../shared/stickerCutout'
import type {
  CoverCutoutRequest,
  CoverCutoutResult,
  CoverMaskApplyRequest,
  CoverMaskApplyResult,
  CoverMaskSourceRequest,
  CoverMaskSourceResult
} from '../shared/coverCutout'
import type { DepthMapRequest, DepthMapResult } from '../shared/depthMap'
import type { BeatTrackRequest, BeatTrackResult } from '../shared/beatTrack'
import type { EyeTrackProgress, EyeTrackRequest, FaceDetectResult } from '../shared/faceDetect'
import type { ApiModelListResult, ApiProviderId, ApiSettings, ApiTestResult } from '../shared/apiSettings'
import type { LocalModelDownloadProgress, LocalModelDownloadResult } from '../shared/localModelPacks'
import type { EngineCatalogStatus, EngineDownloadProgress, EngineDownloadResult } from '../shared/enginePacks'
import type {
  FontDownloadProgress,
  FontDownloadResult,
  FontPackStatus,
  InstalledFontFile
} from '../shared/fontPacks'
import type { CanvasImageProgress, CanvasImageRequest, CanvasImageResult } from '../shared/canvasImage'
import { EXTERNAL_SFX_CHANGED_CHANNEL, type ExternalAssetListing, type ExternalAssetTab } from '../shared/externalAssets'
import type { FreeLibraryDirResult } from '../shared/freeLibrary'
import type { FreeMusicListing } from '../shared/freeMusic'
import type { FreeSfxListing } from '../shared/freeSfx'
import type { SfxTagWriteRequest, SfxTagWriteResult } from '../shared/sfxTags'
import type {
  AudioModelDownloadProgress,
  AudioModelDownloadResult,
  AudioModelsStatus,
  AudioModelWhich,
  ClapClassifyResult,
  ClapIndexProgress,
  ClapIndexResult,
  ClapSearchRequest,
  ClapSearchResult,
  CaptionProgress,
  CaptionRunRequest,
  CaptionRunResult
} from '../shared/audioUnderstand'
import type { VideoGenProgress, VideoGenRequest, VideoGenResult, VideoGenResumeRequest } from '../shared/videoGen'
import type { CloudLyricsRequest, CloudLyricsResult, CloudMusicRequest, CloudMusicResult } from '../shared/cloudMusic'
import type {
  ImagePreprocessRequest,
  ImageTransformRequest,
  ImageTransformResult,
  SdStyleAssets
} from '../shared/canvasImage'
import type { YueMusicRequest, YueMusicResult } from '../shared/yueMusic'
import type { SfxGenerateRequest, SfxGenerateResult } from '../shared/sfxAudio'
import type { LyricAlignRequest, LyricAlignResult } from '../shared/lyricAlign'
import type {
  StoryBreakdownProgress,
  StoryBreakdownRequest,
  StoryBreakdownResult
} from '../shared/storyboard'
import type { AudioCppRequest, AudioCppResult } from '../shared/audioCpp'
import type { GpuStatus } from '../shared/gpu'
import type { TransitionPreviewEntry, TransitionPreviewInfo } from '../shared/transitionPreview'
import type { EffectPreviewSources } from '../shared/transitionPreview'
import type { ProxyProgress, ProxyRequest, ProxyResult, ProxyStats } from '../shared/proxyMedia'
import type { TtsRequest, TtsResult, TtsUsed, TtsVoice } from '../shared/tts'
import type { BuiltinVoice } from '../shared/voiceBank'
import type { PrepareCloneRequest, PrepareCloneResult } from '../shared/voiceClone'
import type { VoiceCreateRequest, VoiceCreateResult, VoiceDeleteRequest } from '../shared/voiceLibrary'
import type { PauseSamples, PauseWave } from '../shared/pauseAudio'
import type { WaveformData } from '../shared/waveform'
import type { FilmstripSheetRequest, FilmstripSheetResult } from '../shared/filmstrip'
import type {
  DocCategory,
  GeneratedCategory,
  StorageClearResult,
  StorageInfo,
  StoragePathResult,
  StoragePlace,
  StorageProjectState,
  StorageScope,
  StorageWriteRequest
} from '../shared/storage'
import type { LearnExtractRequest, LearnExtractResult, LearnReadRequest, LearnReadResult } from '../shared/learnReplicate'
import type { MgDataInstallRequest, MgDataInstallResult, MgDataProgress, MgDataStatus } from '../shared/mgData'
import type {
  MgAttachAudioRequest,
  MgAttachAudioResult,
  MgExampleResult,
  MgStyleAudioResult,
  MgIconSearchResult,
  MgObjectRequest,
  MgObjectResult,
  MgFramesRequest,
  MgFramesResult,
  MgRenderProgress,
  MgRenderRequest,
  MgRenderResult,
  MgSceneMeta,
  MgSceneSaveRequest,
  MgSceneSaveResult,
  MgSceneSummary,
  MgStudioRequest,
  MgStudioResult
} from '../shared/mgScene'
import {
  MCP_CALL_CHANNEL,
  MCP_CANCEL_CHANNEL,
  MCP_PROGRESS_CHANNEL,
  MCP_READY_CHANNEL,
  MCP_REPLY_CHANNEL,
  MCP_STATUS_CHANNEL,
  type McpCallReply,
  type McpCallRequest,
  type McpConfigTarget,
  type McpProgress,
  type McpSettingsPatch,
  type McpStatus,
  type McpWriteConfigResult,
  type McpExportSkillResult
} from '../shared/mcp'
import {
  PLUGINS_CHANGED_CHANNEL,
  type PluginActionResult,
  type PluginAiToolsPush,
  type PluginFileFilter,
  type PluginInspectResult,
  type PluginListResult,
  type PluginNetRequest,
  type PluginNetResult,
  type PluginOpenFileResult,
  type PluginPrefKind
} from '../shared/plugins'
import {
  CLOSE_SAVE_DONE_CHANNEL,
  SAVE_BEFORE_CLOSE_CHANNEL,
  type AutosaveEntry,
  type MissingAsset,
  type OpenProjectResult,
  type ProjectDirtyState,
  type ProjectSaveResult,
  type ProjectSaveToResult,
  type RecentProject,
  type RecentProjectThumb,
  type RelinkResult
} from '../shared/projectFile'

/**
 * preload 侧的日志。
 *
 * 主进程有 handleLogged、渲染进程有 previewLog，但这一层有它们都看不见的东西：
 * - 通道没注册（`No handler registered for 'x'`）—— 只有这里能看出是拼错了通道名；
 * - preload 自身抛异常 —— 渲染进程只会看到 `window.desktop.xxx is not a function`；
 * - 事件订阅泄漏 —— 面板反复挂载会叠加监听，表现为「进度回调触发好几次」。
 *
 * 为了不和另外两层重复，这里只记「别处记不到」的：失败、慢调用、订阅数量、参数异常。
 */
/** 日志通道发送失败过（只在控制台提示一次） */
let preloadLogBroken = false
function preloadLog(
  level: 'debug' | 'info' | 'warn' | 'error',
  cat: string,
  msg: string,
  data?: Record<string, unknown>
): void {
  try {
    let extra = ''
    if (data) {
      try {
        extra = ` ${JSON.stringify(data)}`
      } catch {
        extra = ' {不可序列化}'
      }
    }
    ipcRenderer.send('log:append', `${new Date().toISOString()} preload [${level}] ${cat} ${msg}${extra}`)
  } catch (error) {
    // 日志通道本身坏了不能反过来影响业务，最多退到控制台（只提示一次，免得刷屏）
    if (!preloadLogBroken) {
      preloadLogBroken = true
      console.warn('[kb:preload] 日志通道发送失败，preload 日志改为只打到控制台', error)
    }
    if (level !== 'error') console.warn(`[kb:preload:${cat}] ${msg}`, data ?? '')
  }
  if (level === 'error') console.error(`[kb:preload:${cat}] ${msg}`, data ?? '')
}

/** 各通道的调用与失败次数，随诊断一起看能发现「某个通道一直在失败」。 */
const callCount = new Map<string, number>()
const failCount = new Map<string, number>()

/** 通道慢阈值。转码、转写、出图这类本来就慢，不该动不动报警。 */
const SLOW_MS: Record<string, number> = {
  'hardware:check': 120_000,
  // 深度检测：配音、转写、音乐、出图、对口型、听音、对话逐项实跑，听音描述模型约 20 GB，加载要一两分钟（主进程 ipcLog 同值）
  'hardware:deepCheck': 3_600_000,
  // 模板库：打包 / 套用要复制素材文件，导出 / 导入还要等对话框（主进程 ipcLog 同值）
  'templates:save': 1_800_000,
  'templates:materialize': 1_800_000,
  'templates:export': 3_600_000,
  'templates:import': 3_600_000,
  'templates:list': 10_000,
  // MG 场景：抽帧要先加载场景（字体 / 库 / 图片），渲染按帧数线性变长
  'mgScene:objects': 155_000,
  'mgScene:frames': 60_000,
  'mgScene:render': 1_800_000,
  // 画面流拷贝 + 声音编码，一两秒；长场景的 wav 有几十 MB
  'mgScene:attachAudio': 60_000,
  // 地图数据包：历史疆域全量 70 MB，网慢时要好几分钟
  'mgData:install': 900_000,
  'media:import': 120_000,
  // 递归扫目录 + 逐个 ffprobe：一个几百文件的文件夹能跑很久，给足时间
  'media:import-folder': 900_000,
  'media:import-paths': 900_000,
  'project:save-as': 10_000,
  // 静默保存是 Ctrl+S 的常规路径，比另存为少一个对话框往返，但大工程写盘仍然慢
  'project:save-to': 20_000,
  'project:open': 20_000,
  'project:open-path': 20_000,
  // 自动保存是后台定时触发的，慢一点无所谓，但不能被当成「卡住」误报
  'project:autosave': 30_000,
  'project:autosave-list': 10_000,
  'export:render': 3_600_000,
  'export:composite-begin': 60_000,
  /**
   * 单帧写管道。
   *
   * 阈值给到 60 秒是因为它天然带背压：ffmpeg 消化不过来时这一帧就会一直等。
   * 真卡住（编码器死了）由主进程侧 60 秒的写超时兜住，这里只是别误报慢操作。
   */
  'export:composite-frame': 60_000,
  // 收尾要做混音 + 合流，长时间线可以跑很久
  'export:composite-finish': 3_600_000,
  'tts:generate': 1_800_000,
  'asr:transcribe': 3_600_000,
  'asr:extractFrames': 300_000,
  /**
   * 压一段给模型看的视频。实测硬件编码下 1~2 分钟素材只要 2~3 秒，
   * 但退到软件编码（没有独显时）会慢一个数量级，所以给到 5 分钟。
   */
  'vision:packVideo': 300_000,
  // 只抽音轨、不碰画面，比压视频快得多；给 2 分钟够长素材用
  'vision:packAudio': 120_000,
  'matting:apply': 3_600_000,
  // 智能抠像：第一次要加载模型（几秒），之后改提示只跑解码器；跟踪按帧数走，几分钟正常（主进程 ipcLog 同值）
  'sam:segment': 30_000,
  // 自动找物体：首次加载模型 + 编码 + 按预算解码（主进程 ipcLog 同值）
  'sam:propose': 60_000,
  'sam:track': 3_600_000,
  'sam:download': 3_600_000,
  // AI 对口型：模型下载 1 GB；LatentSync / TBDub 慢，长片段要几个小时；一键配置外部备用要下 2–20 GB（主进程 ipcLog 同值）
  'lipsync:download': 3_600_000,
  'audioModels:download': 24 * 3_600_000,
  'clap:index': 3_600_000,
  'clap:search': 600_000,
  'clap:classify': 600_000,
  // 听音写描述：一批几百个、每个十几秒到几分钟（主进程 ipcLog 同值）
  'caption:run': 24 * 3_600_000,
  'lipsync:run': 24 * 3_600_000,
  'lipsync:setup': 24 * 3_600_000,
  // 快捷工作流：人物画面铺满配音（FFmpeg 重新编码，长配音几分钟）（主进程 ipcLog 同值）
  'quickFlow:fitPresenter': 3_600_000,
  // 摄像机跟踪（COLMAP）：几百帧在 CPU 上要几分钟，长素材十几分钟正常（主进程 ipcLog 同值）
  'camtrack:colmap': 3_600_000,
  // 3D合成导入 Blender 工程：Blender 后台打开、导出 GLB，大场景几分钟（主进程 ipcLog 同值）
  'scene3d:blendToGlb': 900_000,
  // 方块人口播：查状态要后台起一次 Blender（冷启动十几秒）；装插件复制 + 起 Blender 启用；出片按帧数走（主进程 ipcLog 同值）
  'icecube:render': 3_600_000,
  'icecube:status': 180_000,
  'icecube:install': 600_000,
  'metahuman:pickEngine': 600_000,
  'metahuman:pickProject': 600_000,
  'metahuman:install': 600_000,
  // Blender 角色唱歌：查状态 / 装插件各起一次 Blender；出片按帧数走（主进程 ipcLog 同值）
  'podcastBalls:make': 14_400_000,
  'podcastBalls:rig': 180_000,
  'pig2d:make': 5_400_000,
  'blenderSinger:status': 180_000,
  'blenderSinger:install': 600_000,
  'blenderSinger:prepareAudio': 300_000,
  'blenderSinger:render': 14_400_000,
  // 角色主播：收尾等 ffmpeg 编完、单帧写带背压、截透明版要重新编码（主进程 ipcLog 同值）
  'visual:draw': 90_000,
  'characterHost:finish': 900_000,
  'characterHost:frame': 60_000,
  'characterHost:cutMatte': 900_000,
  // 停在选文件对话框上等用户挑
  'scene3d:pickModel': 600_000,
  // 五官识别：按帧数走（一分钟素材十几秒），长素材几分钟正常（主进程 ipcLog 同值）
  'facemesh:track': 3_600_000,
  'facemesh:image': 30_000,
  // 视频扒谱：标定几秒，逐帧识别 4 分钟的 1080p 视频约半分钟（主进程 ipcLog 同值）
  'pianoVideo:calibrate': 120_000,
  'pianoVideo:transcribe': 3_600_000,
  'pianoVideo:cancel': 5000,
  // 解一张大图 + 逐像素过几遍：几百毫秒到几秒
  'media:cutoutSticker': 30_000,
  // 封面抠图：首次加载模型几秒到二十秒，CPU 上一张 1024 的推理几秒到十几秒（主进程 ipcLog 同值）
  'cover:cutout': 180_000,
  // 封面自定义抠像：解一张图 + 出预览 JPG 一两秒；应用时 2048 的图做导向滤波 + 写 PNG 几秒（主进程 ipcLog 同值）
  'cover:maskSource': 60_000,
  'cover:maskApply': 120_000,
  // 照片深度图：首次加载模型一两秒，CPU 上一张 518 的推理一两秒；前面有排队的照片要等（主进程 ipcLog 同值）
  'media:depthMap': 180_000,
  // AI 节拍：解码一两秒 + CPU 上每 30 秒音频约 1 秒推理（4 分钟的歌十秒上下）；前面有排队的歌要等（主进程 ipcLog 同值）
  'media:beatTrack': 300_000,
  // 解一张图 + 跑一次小模型（首次要加载模型）：通常几十毫秒
  'media:detectFaces': 30_000,
  'media:trackEyes': 3_600_000,
  /**
   * 必须**大于** sdGenerate 里的 SD_GENERATE_TIMEOUT_MS（20 分钟）。
   *
   * 之前这里是 600s，比引擎的 20 分钟短：大模型慢出图时渲染层先报「IPC 超时」，
   * 而 sd-cli 还在后台烧显存，用户以为失败了再点一次，就并排跑起两个进程。
   * 谁先超时决定了用户看到的是「引擎超时+可执行建议」还是「一句没头没尾的 IPC 超时」。
   */
  'canvas:generate': 1_500_000,
  // 生视频：云端提交 → 排队 → 生成 → 下载，十几分钟是正常的；本机显卡 14B 模型能跑到一小时（引擎超时 85 分钟，主进程 ipcLog 同值）
  'videoGen:generate': 5_400_000,
  'videoGen:resume': 2_700_000,
  'videoGen:cancel': 5000,
  // 云端配乐 / 音色复刻与设计（主进程 ipcLog 同值）
  'cloudMusic:generate': 900_000,
  'cloudMusic:lyrics': 200_000,
  // 豆包复刻要轮询训练状态（最多 5 分钟）+ 上传样本
  'voice:create': 480_000,
  // 抽音轨 + 本地转写（Whisper 第一次要加载模型）
  'voice:prepareClone': 300_000,
  'canvas:generateCancel': 5000,
  'canvas:writeMask': 15_000,
  'yue:generate': 1_800_000,
  'audio:run': 1_800_000,
  // 音效比整首歌短，但首次要加载模型，留 10 分钟（主进程 ipcLog 同值）
  'sfx:generate': 600_000,
  // 分离 + 对齐两段推理串着跑，比单次生成还久
  'lyric:align': 2_400_000,
  // 故事板拆解：两步 LLM × 分块数，一篇长文能跑十几次请求
  'storyboard:breakdown': 1_800_000,
  // 骰子人生写故事（主进程 ipcLog 同值）
  'agent:chat': 300_000,
  'gs:direct': 240_000,
  'agent:stream': 900_000,
  'agent:streamAbort': 3000,
  // 插件：列表要读每个插件的清单；检查插件包要等选文件对话框 + 解压校验（主进程 ipcLog 同值）
  'plugins:list': 10_000,
  'plugins:readFile': 10_000,
  'plugins:inspect': 900_000,
  'plugins:inspectPath': 600_000,
  'plugins:install': 120_000,
  'plugins:uninstall': 60_000,
  'plugins:addDev': 600_000,
  // 插件的联网 / 文件对话框：联网主进程有 30 秒超时，对话框要等用户
  'plugins:netFetch': 40_000,
  'plugins:openFile': 900_000,
  'plugins:saveFile': 900_000,
  'plugins:checkUpdates': 120_000,
  'apiSettings:downloadModel': 3_600_000,
  'apiSettings:test': 60_000,
  'apiSettings:listModels': 60_000,
  // 自定义动效都是几 KB 的小 JSON；慢过这个数说明磁盘或杀软有问题，该报
  'motionDocs:list': 5000,
  'motionDocs:save': 5000,
  // 手绘动画一份可能几 MB，几十份一起读要多给点时间
  'animDocs:list': 30_000,
  'animDocs:save': 30_000,
  // 统计要递归扫工程缓存 + 资产 + 代理目录，文件多时要几秒
  'storage:info': 30_000,
  // 清理 / 换资产目录（带复制）可能要搬几个 GB
  'storage:clear': 120_000,
  'storage:setAssetRoot': 600_000,
  'storage:setCacheRoot': 1_800_000,
  'storage:migrateLegacyCache': 1_800_000,
  'media:splitStreams': 600_000,
  // 关键帧画面变化：正常 1–2 秒，十几分钟的 4K 长素材在机器忙时也可能要半分钟
  'media:visualChange': 120_000,
  'tutorial:finish': 300_000,
  'tutorial:toMp4': 3_600_000,
  'storage:saveAsset': 120_000,
  // 学习复刻：整段参考视频按帧间隔解码落盘 + 一遍镜头检测
  'learn:extract': 900_000,
  'learn:read': 60_000,
  // 停在系统对话框上等用户挑，停多久都正常（主进程 ipcLog 同值）
  'cover:pick-save': 600_000,
  'export:pickDir': 600_000,
  'export:targets': 600_000,
  'dialog:pickPath': 600_000,
  'dialog:pickPaths': 600_000,
  'dialog:saveText': 600_000,
  'skills:import': 600_000,
  'soundfont:import': 600_000,
  'pianoRoll:openMidi': 600_000,
  'pianoRoll:saveMidi': 600_000,
  'skills:export': 600_000,
  // 免费音色库几十 MB，慢网上要下好几分钟（主进程侧同值）
  'soundfont:download': 1_800_000,
  // 引擎下载：CUDA 运行库 700 多 MB，慢网上要半个多小时（主进程侧同值）
  'engines:download': 3_600_000,
  // GIF 动图要跑两遍调色板
  'cover:write': 120_000,
  // 密集抽帧要把整条素材解码一遍，10 分钟素材几十秒是正常的
  'frameSeq:extract': 600_000,
  'frameSeq:read': 60_000,
  'asset:waveform': 60_000,
  'asset:waveformDetail': 60_000,
  'asset:filmstripSheet': 600_000,
  'gpu:status': 15_000,
  'transitionPreview:write': 10_000,
  'export:codecs': 30_000,
  'generated:keep': 15_000,
  'generated:writeAudio': 15_000,
  // 十几分钟的旁白 wav 有上百 MB
  'narration:save': 60_000,
  // 代理转码是串行队列，一次导入几十个长素材可以跑很久，阈值给到 2 小时
  'proxy:ensure': 7_200_000,
  'proxy:clear': 30_000,
  // 联网素材：几个源并行搜 + 拉缩略图；下载视频 / 截网页可能要几分钟（主进程 ipcLog 同值）
  'webMedia:search': 60_000,
  'webMedia:fetch': 900_000,
  'douyinDownload:start': 900_000,
  'douyinDownload:directory': 600_000,
  'douyinDownload:profile': 450_000,
  'douyinDownload:existing': 120_000,
  'webMedia:inspect': 90_000,
  'webMedia:browseChannel': 60_000,
  'webMedia:status': 20_000,
  'webMedia:sources': 20_000,
  'webMedia:checkFootage': 90_000,
  'webMedia:cleanFootage': 300_000,
  'webMedia:installYtDlp': 300_000,
  // 查资料：几个来源并行（维基 / OpenAlex / arXiv / 新闻 RSS）；读正文要真的跑一遍页面；
  // 参考视频还要逐条取详情和字幕
  'research:search': 60_000,
  'research:article': 60_000,
  'research:referenceVideos': 180_000,
  // 读视频资料：取字幕，没字幕时还要用 yt-dlp 下一段音频
  'research:video': 300_000,
  // GitHub 项目推荐：读仓库资料 / 录网页（和主进程 ipcLog 同值）
  'repoTour:info': 200_000,
  'repoTour:capture': 330_000,
  'repoTour:example': 200_000,
  'webSfx:search': 40_000,
  'webSfx:fetch': 90_000,
  // 抖音官方组件 / 抖音助手（主进程 ipcLog 同值）
  'douyinCli:install': 1_800_000,
  'douyinCli:loginBegin': 120_000,
  'douyinCli:loginComplete': 60_000,
  'douyinCli:refresh': 60_000,
  'douyinCli:checkUpdate': 30_000,
  'douyinCli:logout': 600_000,
  'douyinCli:pickExe': 600_000,
  'douyinAssistant:query': 120_000,
  'douyinAssistant:planPublish': 60_000,
  'douyinAssistant:confirmPublish': 600_000,
  'douyinAssistant:confirmComments': 600_000,
  'douyinAssistant:waitBatch': 3_600_000,
  'douyinAssistant:pickFile': 600_000,
  'douyinAssistant:editorTool': 10_800_000,
  'douyinAssistant:askEditor': 10_800_000,
  'douyinAssistant:askAssistant': 7_200_000
}

async function invokeLogged<T>(channel: string, ...args: unknown[]): Promise<T> {
  const started = Date.now()
  callCount.set(channel, (callCount.get(channel) ?? 0) + 1)
  try {
    const result = (await ipcRenderer.invoke(channel, ...args)) as T
    const ms = Date.now() - started
    const slow = SLOW_MS[channel] ?? 3000
    if (ms > slow) {
      preloadLog('warn', `ipc:${channel}`, `调用慢 ${ms}ms（阈值 ${slow}ms）`, { argc: args.length })
    }
    return result
  } catch (error) {
    const ms = Date.now() - started
    failCount.set(channel, (failCount.get(channel) ?? 0) + 1)
    const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
    // 「通道没注册」是纯代码问题，和业务失败要分开看
    const noHandler = /No handler registered/i.test(detail)
    preloadLog('error', `ipc:${channel}`, noHandler ? '通道未在主进程注册' : 'IPC 调用失败', {
      ms,
      argc: args.length,
      detail,
      累计失败: failCount.get(channel),
      提示: noHandler ? '主进程没有 handleLogged/ipcMain.handle 这个通道，检查通道名拼写' : undefined
    })
    throw error
  }
}

// ── 合成导出的帧管道（主进程那头见 main/exportComposite.ts 的 openFramePipe） ──────────

type FramePipeClient = { socket: Socket; frameBytes: number }
const framePipes = new Map<string, FramePipeClient>()
/** 一帧写进管道最多等多久（和 IPC 那条路的 FRAME_WRITE_TIMEOUT_MS 一样）：超时多半是 ffmpeg 卡死了 */
const FRAME_PIPE_WRITE_TIMEOUT_MS = 60_000

function framePipeOpen(jobId: string, path: string, frameBytes: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof path !== 'string' || !path || !(frameBytes > 0)) {
      resolve(false)
      return
    }
    const socket = connect(path)
    const fail = (error: Error): void => {
      preloadLog('warn', 'export:pipe', '帧管道连不上，这一条退回 IPC 传帧', { detail: error.message })
      socket.destroy()
      resolve(false)
    }
    socket.once('error', fail)
    socket.once('connect', () => {
      socket.off('error', fail)
      // 之后的错误（主进程那头断了）由 write 的回调 / close 事件报给调用方，这里只留痕
      socket.on('error', (error) => preloadLog('warn', 'export:pipe', '帧管道写出错', { detail: error.message }))
      framePipes.set(jobId, { socket, frameBytes })
      resolve(true)
    })
  })
}

function framePipeWrite(jobId: string, frame: Uint8Array): Promise<boolean> {
  const client = framePipes.get(jobId)
  if (!client || client.socket.destroyed) return Promise.resolve(false)
  if (!(frame instanceof Uint8Array) || frame.byteLength !== client.frameBytes) {
    // 尺寸不符会让 ffmpeg 从此错行，后半段画面全是斜的：当场拒绝（和 IPC 那条路一样）
    return Promise.reject(
      new Error(`帧数据长度不对：收到 ${frame instanceof Uint8Array ? frame.byteLength : typeof frame} 字节，期望 ${client.frameBytes} 字节`)
    )
  }
  // contextBridge 传进来的已经是一份拷贝：直接包成 Buffer（不再复制）交给系统管道
  return framePipeSend(client, Buffer.from(frame.buffer, frame.byteOffset, frame.byteLength))
}

/**
 * 导出画布（只用到这几样；preload 的类型检查不带 DOM 库，按结构写）。
 * DOM 元素过 contextBridge 不复制内容，两边拿到的是同一个画布、同一个 2D 上下文。
 */
type ExportCanvas = {
  width: number
  height: number
  getContext: (id: '2d', options?: Record<string, unknown>) => { getImageData: (x: number, y: number, w: number, h: number) => { data: Uint8ClampedArray } } | null
}

function exportCanvasContext(canvas: unknown): ReturnType<ExportCanvas['getContext']> {
  const el = canvas as ExportCanvas | null
  if (!el || typeof el.getContext !== 'function') return null
  // 画布在主世界里已经按 willReadFrequently 建过上下文：这里拿到的就是那一个（参数照写一遍，不会改它）
  return el.getContext('2d', { willReadFrequently: true })
}

/** 这个画布 preload 这边读不读得到、尺寸对不对（开渲之前探一次，读不到就用 framePipeWrite） */
function framePipeCanReadCanvas(jobId: string, canvas: unknown): boolean {
  const client = framePipes.get(jobId)
  const el = canvas as ExportCanvas | null
  if (!client || !el) return false
  try {
    return Boolean(exportCanvasContext(canvas)) && el.width * el.height * 4 === client.frameBytes
  } catch {
    return false
  }
}

/**
 * 直接从画布读这一帧写进管道：像素在 preload 这边读出来就交给系统管道，一次都不跨 contextBridge 复制
 * （交一份 8.3 MB 的 Uint8Array 过 contextBridge 要整块拷贝，实测 13–14 毫秒，比读像素本身还贵）。
 */
function framePipeWriteCanvas(jobId: string, canvas: unknown): Promise<boolean> {
  const client = framePipes.get(jobId)
  if (!client || client.socket.destroyed) return Promise.resolve(false)
  const el = canvas as ExportCanvas
  const ctx = exportCanvasContext(canvas)
  if (!ctx) return Promise.reject(new Error('帧管道读不到导出画布'))
  const data = ctx.getImageData(0, 0, el.width, el.height).data
  if (data.byteLength !== client.frameBytes) {
    return Promise.reject(new Error(`帧数据长度不对：画布 ${el.width}×${el.height}（${data.byteLength} 字节），期望 ${client.frameBytes} 字节`))
  }
  return framePipeSend(client, Buffer.from(data.buffer, data.byteOffset, data.byteLength))
}

function framePipeSend(client: FramePipeClient, buffer: Buffer): Promise<boolean> {
  return new Promise((resolve, reject) => {
    let settled = false
    const finish = (error: Error | null, ok: boolean): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      client.socket.off('close', onClose)
      if (error) reject(error)
      else resolve(ok)
    }
    const onClose = (): void => finish(null, false)
    const timer = setTimeout(() => {
      preloadLog('error', 'export:pipe', '写入帧管道超时，编码器可能已经卡死')
      client.socket.destroy()
      finish(new Error('写入帧管道超时，编码器可能已经卡死'), false)
    }, FRAME_PIPE_WRITE_TIMEOUT_MS)
    client.socket.once('close', onClose)
    // 回调在这一帧整块交给系统之后才来：管道满了（ffmpeg 消化不过来）就一直等，天然背压
    client.socket.write(buffer, (error) => finish(null, !error))
  })
}

function framePipeClose(jobId: string): Promise<boolean> {
  const client = framePipes.get(jobId)
  if (!client) return Promise.resolve(false)
  framePipes.delete(jobId)
  client.socket.destroy()
  return Promise.resolve(true)
}

/**
 * 订阅型 API 的统一包装。返回的取消函数会做幂等处理并计数 ——
 * 组件重复挂载导致监听叠加时，日志里能直接看到订阅数在涨。
 */
function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const wrapped = (_event: unknown, payload: T): void => {
    try {
      listener(payload)
    } catch (error) {
      // 回调里抛异常会让后续事件继续来但界面状态卡住，必须记下来
      preloadLog('error', `event:${channel}`, '订阅回调抛出异常', {
        detail: error instanceof Error ? `${error.name}: ${error.message}` : String(error)
      })
    }
  }
  ipcRenderer.on(channel, wrapped)
  const count = ipcRenderer.listenerCount(channel)
  preloadLog('debug', `event:${channel}`, '新增订阅', { 当前订阅数: count })
  if (count > 4) {
    // 正常只有 1 个面板在听；涨到这个数说明取消订阅没生效
    preloadLog('warn', `event:${channel}`, '订阅数偏多，可能有监听泄漏（进度回调会重复触发）', {
      当前订阅数: count
    })
  }
  let released = false
  return () => {
    if (released) {
      preloadLog('debug', `event:${channel}`, '重复取消订阅，已忽略')
      return
    }
    released = true
    ipcRenderer.removeListener(channel, wrapped)
    preloadLog('debug', `event:${channel}`, '取消订阅', {
      剩余订阅数: ipcRenderer.listenerCount(channel)
    })
  }
}

export type ImportResult = {
  assets: Asset[]
  errors: string[]
  /**
   * 导入目录时按「用户选中的那一层目录」分的组：目录名 → 该目录（含子目录）下的素材路径。
   * 渲染层用它把素材自动归到同名素材文件夹（root = 那个目录的绝对路径，用来还原子文件夹），
   * 从而对上「一个文件夹 = 一条时间线/轨道」。只选文件时没有这个字段。
   */
  groups?: Array<{ name: string; root?: string; paths: string[] }>
}

export type DesktopApi = {
  programUpdate: ProgramUpdateApi
  /**
   * 是不是打包出来的正式版（安装包 / 便携版）。主进程建窗口时用 additionalArguments 传进来，启动时同步可读。
   * 实验功能的默认开关按它定：开发版（没打包运行，含 build:test 的自检）默认开，正式版默认关。
   */
  isPackaged: boolean
  toMediaUrl: (filePath: string) => string
  pathFromFile: (file: File) => string
  getGpuStatus: () => Promise<GpuStatus>
  importMedia: (fps: number) => Promise<ImportResult>
  /** 选一个或多个**文件夹**导入，子文件夹会一起递归导入，并按顶层目录名分组返回 */
  importMediaFolder: (fps: number) => Promise<ImportResult>
  /** 传路径导入；路径是目录时会被递归展开（拖放文件夹走这条） */
  importMediaPaths: (filePaths: string[], fps: number) => Promise<ImportResult>
  /**
   * 另存为 / 首次保存：弹对话框。返回 null 表示用户取消。
   * coverPaths / mediaPaths：封面图、软件生成的素材被带进了这个工程的文件夹（旧路径 → 新路径），渲染进程要同步改内存里的引用
   */
  saveProjectAs: (project: Project, suggestedPath?: string) => Promise<ProjectSaveResult | null>
  /** 静默保存到已有路径（Ctrl+S 的常规路径，不弹窗） */
  saveProjectTo: (project: Project, path: string) => Promise<ProjectSaveToResult>
  openProject: () => Promise<OpenProjectResult | null>
  /** 按路径打开（最近项目、恢复草稿走这条） */
  openProjectPath: (path: string) => Promise<OpenProjectResult>
  listRecentProjects: () => Promise<RecentProject[]>
  forgetRecentProject: (path: string) => Promise<RecentProject[]>
  clearRecentProjects: () => Promise<RecentProject[]>
  /** 最近项目的缩略图（主进程按需从工程画面抽一帧，返回 data URL） */
  recentProjectThumb: (path: string) => Promise<RecentProjectThumb>
  /** 写一份自动保存草稿（落在 userData/autosave，不动正式存档） */
  autosaveProject: (project: Project, originPath?: string) => Promise<AutosaveEntry>
  listAutosaves: () => Promise<AutosaveEntry[]>
  dropAutosave: (path: string) => Promise<AutosaveEntry[]>
  /**
   * 素材重链接：在指定文件夹（含子目录）里按文件名找回失链素材。
   * 不传 folder 就弹目录选择框。返回的 `fixed` 里带新路径，由渲染进程写回工程。
   */
  relinkFromFolder: (project: Project, folder?: string) => Promise<RelinkResult>
  /** 只体检不修：列出工程里文件已经不在的素材 */
  listMissingAssets: (project: Project) => Promise<MissingAsset[]>
  /** 把「有未保存修改」同步给主进程，关窗口前它要用这个决定是否拦一下 */
  setProjectDirty: (state: ProjectDirtyState) => Promise<boolean>
  revealProjectFile: (path: string) => Promise<boolean>
  /** 原生确认框，返回被点中的按钮下标。三选（保存/不保存/取消）用得上 */
  confirmDialog: (options: {
    title: string
    message: string
    detail?: string
    buttons: string[]
    defaultId?: number
    cancelId?: number
    type?: 'none' | 'info' | 'error' | 'question' | 'warning'
  }) => Promise<number>
  onSaveBeforeClose: (listener: () => void) => () => void
  reportCloseSave: (ok: boolean) => void
  exportProject: (payload: {
    project: Project
    encoder: 'nvenc' | 'software'
    videoBitrate?: string
    timelineIds?: string[]
    /** 完整导出设置（容器/分辨率/缩放/帧率/码率模式/音频），不传则走旧的 encoder+码率 */
    settings?: ExportSettings
    /** 导出目录里有同名文件时：ask 弹框问（默认）；rename 不弹框直接加序号（外部 AI 自动执行时） */
    onClash?: 'ask' | 'rename'
    outputDir?: string
  }) => Promise<{
    canceled: boolean
    /** 单条是文件路径；批量是导出文件夹 */
    outputPath?: string
    /** 每条的真实文件路径（批量时文件名由主进程拼，渲染进程只能从这里拿） */
    outputs?: string[]
    count?: number
    /** 因为导出目录里已有同名文件而自动加了序号的条数 */
    renamed?: number
    /** 导出目录是临时改用的（设定的目录写不进去）时的说明 */
    note?: string
  }>
  /** 导出目录：实际会写到哪、是不是默认目录（导出窗口顶部那一行） */
  exportDirInfo: () => Promise<ExportDirInfo>
  /** 弹选目录框换导出目录；选中的目录写得进去才记下来（重启后照样用） */
  exportPickDir: () => Promise<ExportDirChangeResult>
  /** 导出目录恢复默认（程序目录下的「导出」） */
  exportResetDir: () => Promise<ExportDirChangeResult>
  /** 在文件管理器里打开导出目录 */
  exportOpenDir: () => Promise<{ ok: boolean; dir: string; message: string }>
  /**
   * 合成导出前定好每条成品的路径：导出目录\时间线名.扩展名。
   * 目录里有同名文件时主进程会弹一次框问覆盖 / 自动改名 / 取消。
   */
  exportTargets: (request: ExportTargetsRequest) => Promise<ExportTargetsResult>
  prepareManualUpload: (request: UploadRequest) => Promise<ManualUpload>
  /**
   * 完整合成导出：建帧管道。
   *
   * 画面由渲染进程用预览引擎逐帧画好再推过来 —— 主进程没有 DOM/WebGL，
   * 复用不了那一万多行效果实现。这三个通道（begin/frame/finish）配套使用。
   */
  compositeExportBegin: (payload: {
    project: Project
    settings: ExportSettings
    timelineId?: string
    /** 给了就直接用（先用 exportTargets 算好）；没给则由主进程按导出目录 + 时间线名定 */
    outputPath?: string
    /** 导出到这一帧为止（裁掉画面结束后只剩声音的尾巴）。不给 = 导到内容结束 */
    endFrame?: number
    /** 截尾时整条声音在末尾淡出多少秒（默认 1） */
    endFadeSec?: number
  }) => Promise<
    | { canceled: true }
    | {
      canceled: false
      jobId: string
      plan: CompositePlan
      audioNotes: string[]
      audioTracks: number
      outputPath: string
      /** 帧管道路径：有就用 compositeFramePipe* 直接写帧（不走 IPC）；没有就用 compositeExportFrame */
      framePipe?: string
    }
  >
  /** 推一帧 RGBA 原始像素（IPC 那条路）。返回 false 表示编码器已经没了，应当停止渲染 */
  compositeExportFrame: (jobId: string, frame: Uint8Array) => Promise<boolean>
  /**
   * 帧管道（begin 返回了 framePipe 时用）：连上主进程为这个任务开的系统管道，之后每帧直接写进去，
   * 不经过 IPC 的整块打包复制（1080p 一帧 8.3 MB，IPC 要 35–39 毫秒，管道 15–18 毫秒）。连不上返回 false，退回 IPC。
   */
  compositeFramePipeOpen: (jobId: string, path: string, frameBytes: number) => Promise<boolean>
  /** 写一帧：写进系统管道才 resolve（管道满了就等，这就是背压）。false = 管道断了（编码器没了），应当停止渲染 */
  compositeFramePipeWrite: (jobId: string, frame: Uint8Array) => Promise<boolean>
  /** 导出画布 preload 这边读不读得到（开渲前探一次；读得到就用 compositeFramePipeWriteCanvas） */
  compositeFramePipeCanReadCanvas: (jobId: string, canvas: object) => boolean
  /**
   * 从导出画布直接读这一帧写进管道（像素在 preload 这边读，不跨 contextBridge 复制）。
   * 像素是调用时同步读走的：返回之后画布就可以画下一帧了。resolve 的含义同 compositeFramePipeWrite。
   */
  compositeFramePipeWriteCanvas: (jobId: string, canvas: object) => Promise<boolean>
  /** 断开帧管道（收尾之后 / 取消时；重复调没关系） */
  compositeFramePipeClose: (jobId: string) => Promise<boolean>
  /** 收尾：关管道、混音、合流。framesSent = 从帧管道送出的帧数（主进程等它们都到了再关 ffmpeg；走 IPC 时不给） */
  compositeExportFinish: (jobId: string, framesSent?: number) => Promise<{
    outputPath: string
    framesWritten: number
    sizeMB?: number
    audioTracks: number
    notes: string[]
    /** 响度标准化结果一行说明（没做时没有） */
    loudness?: string
  }>
  compositeExportCancel: (jobId: string) => Promise<boolean>
  /** 本机 ffmpeg 真有的编码器名单，导出弹窗用它过滤选项 */
  listExportCodecs: () => Promise<string[]>
  appendLog: (line: string) => void
  openLogFolder: () => Promise<void>
  /** 打开随包的第三方许可清单（licenses/THIRD-PARTY-LICENSES.txt） */
  openLicenses: () => Promise<{ ok: boolean; message: string }>
  /** 主进程侧的诊断快照（耗时/错误/计数器/版本），拼进一键导出的报告里。 */
  getMainDiagnostics: () => Promise<string>
  /** 强制把主进程日志缓冲刷盘，返回日志文件路径。导出诊断前调一次，避免丢最后几百毫秒。 */
  flushLog: () => Promise<string>
  /** preload 这一层自己的调用统计，拼进诊断报告。 */
  getBridgeStats: () => { calls: Record<string, number>; failures: Record<string, number> }
  getApiSettings: () => Promise<ApiSettings>
  saveApiSettings: (settings: ApiSettings) => Promise<ApiSettings>
  /** API 配置存盘后（任何一个窗口存的）通知所有窗口。各对话窗口据此重新读配置，不用重启程序 */
  onApiSettingsChanged: (listener: () => void) => () => void
  /**
   * 自定义动效 / 贴纸文档（在动效设计窗口里做出来的）。
   *
   * 一份文档一个文件，落在 `userData/motion-docs/<id>.json`。
   * 这里只负责搬文件，内容的 schema 校验在渲染进程（`loadMotionDocs`）统一做。
   */
  listMotionDocs: () => Promise<
    Array<{ id: string; json: string; scope: 'asset' | 'cache'; category: DocCategory; path: string }>
  >
  /**
   * 写一份文档。默认写进当前工程缓存；scope='asset' 写进资产目录。
   * noOverwrite=true 时同 id 已存在就拒绝（exists=true），「另存为新的」用它防覆盖。
   */
  saveMotionDoc: (
    id: string,
    json: string,
    options?: { scope?: 'asset' | 'cache'; category?: DocCategory; noOverwrite?: boolean }
  ) => Promise<{ ok: boolean; message: string; scope?: 'asset' | 'cache'; path?: string; exists?: boolean }>
  /** 只删工程缓存里的；资产会被拒绝（scope='asset'） */
  deleteMotionDoc: (id: string) => Promise<{ ok: boolean; message: string; scope?: 'asset' | 'cache' }>
  /** 工程缓存里的文档保存为资产 */
  motionDocToAsset: (id: string) => Promise<{ ok: boolean; message: string; scope?: 'asset' | 'cache'; path?: string }>
  motionDocsDir: () => Promise<string>
  /**
   * 手绘动画文档（「手绘动画」窗口里逐帧画的动画，可能有几 MB）。
   * 默认存当前工程缓存「手绘动画」目录；scope='asset' 存资产目录。内容校验在渲染进程（parseAnimDoc）。
   */
  listAnimDocs: () => Promise<Array<{ id: string; json: string; scope: 'asset' | 'cache'; path: string }>>
  saveAnimDoc: (
    id: string,
    json: string,
    options?: { scope?: 'asset' | 'cache'; noOverwrite?: boolean }
  ) => Promise<{ ok: boolean; message: string; scope?: 'asset' | 'cache'; path?: string; exists?: boolean }>
  deleteAnimDoc: (id: string) => Promise<{ ok: boolean; message: string; scope?: 'asset' | 'cache' }>
  animDocToAsset: (id: string) => Promise<{ ok: boolean; message: string; scope?: 'asset' | 'cache'; path?: string }>
  /**
   * 笔画艺术字的汉字笔画数据（hanzi-writer-data，**同步**）：字 → { strokes, medians } | null。
   * 渲染是逐帧同步的（导出也是），所以只能同步给；每个字两边各缓存一次，只有第一次读盘。
   */
  hanziStrokesSync: (chars: string) => Record<string, { strokes: string[]; medians: number[][][] } | null>
  /** 自定义技能：<资产>\技能\<slug>\SKILL.md + references\*.md（内容校验在渲染进程） */
  listSkillFiles: () => Promise<SkillFileEntry[]>
  saveSkillFile: (request: SkillSaveRequest) => Promise<SkillFileResult>
  /** 整个技能目录移到系统回收站 */
  deleteSkillFile: (slug: string) => Promise<SkillFileResult>
  /** 主进程弹对话框：dir = 选技能文件夹（可多选），file = 选 .md 文件 */
  importSkills: (kind: 'dir' | 'file') => Promise<SkillImportResult>
  /** 主进程弹对话框选目标文件夹，把技能目录复制过去 */
  exportSkill: (slug: string) => Promise<SkillFileResult>
  openSkillsDir: () => Promise<{ ok: boolean; dir: string; message: string }>
  /** 另存为文本（对话导出 Markdown 等）：主进程弹保存框 */
  saveTextFile: (request: {
    title?: string
    defaultName?: string
    content: string
    filters?: { name: string; extensions: string[] }[]
  }) => Promise<{ ok: boolean; message: string; path?: string }>
  /**
   * 工程缓存 / 资产（见 shared/storage.ts）。
   *
   * 工程路径一变就要调 storageSetProject：主进程所有生成物的落点都跟着它走。
   * carryFrom 只在「另存为」时传（旧工程目录，null = 未保存工程），用来把自定义文档带过去。
   */
  storageSetProject: (dir: string | null, options?: { carryFrom?: string | null }) => Promise<StorageProjectState>
  firstProjectPath: (name: string) => Promise<string | null>
  storageInfo: () => Promise<StorageInfo>
  /** scope=cache 清当前工程缓存的一个分类（id='*' 全清）；global 清全局缓存；asset 永远拒绝 */
  storageClear: (scope: 'cache' | 'global', id: string) => Promise<StorageClearResult>
  storageOpen: (scope: StorageScope, id?: string) => Promise<{ ok: boolean; dir: string; message: string }>
  /** 保存为资产：复制到资产目录，返回资产路径。缓存那份不删 */
  storageSaveAsset: (request: { path: string; category: GeneratedCategory; name?: string }) => Promise<StoragePathResult>
  storageWriteFile: (request: StorageWriteRequest) => Promise<StoragePathResult>
  storageSetAssetRoot: (dir: string, copyExisting?: boolean) => Promise<{ ok: boolean; assetRoot: string; message: string }>
  /** 换总缓存目录（null = 恢复默认：程序目录下的「缓存」）。重启后生效；moveExisting = 把现有缓存复制过去 */
  storageSetCacheRoot: (dir: string | null, moveExisting?: boolean) => Promise<{ ok: boolean; message: string; restart: boolean; copied: number }>
  /**
   * 音画分离成文件：mode=audio 把视频的音轨导出成音频文件（能原样拷就不重编码），
   * mode=silent 生成一份去掉声音的视频（画面原样拷贝）。产物在当前工程缓存的「音频处理」里，还没进素材库。
   */
  splitMediaStreams: (request: {
    path: string
    mode: 'audio' | 'silent'
    name?: string
  }) => Promise<{ ok: boolean; path: string; message: string; codec?: string; copied?: boolean }>
  /**
   * 画面变化统计（只解关键帧，1–2 秒）：素材识别用它判断一条视频是不是镜头基本不切的口播。
   * 见 main/visualProbe.ts。
   */
  /** 三维动效 风格21「AI 剪辑大测评」：读写测评数据（只认 .json）、媒体信息、海报帧、纯色承载画面、录屏延时视频（main/aiEval/aiEvalMedia.ts） */
  aiEvalReadJson: (path: string) => Promise<{ ok: boolean; message: string; data?: unknown }>
  aiEvalWriteJson: (path: string, data: unknown) => Promise<{ ok: boolean; message: string; path?: string }>
  aiEvalProbe: (path: string) => Promise<{ ok: boolean; message: string; durationSec?: number; width?: number; height?: number; hasAudio?: boolean }>
  /** 编排工具 auto：新建一个测评目录（软件缓存目录\AI测评\run-时间） */
  aiEvalNewRunDir: () => Promise<{ ok: boolean; path: string }>
  /** 随包 AI 公司 logo 的 PNG：没转过时回 svg 原文，渲染进程画成 PNG 后带 png（base64）再调一次 */
  aiEvalLogo: (request: { id: string; png?: string }) => Promise<{ ok: boolean; message: string; path?: string; svg?: string }>
  aiEvalFrame: (request: { input: string; atSec?: number; output?: string }) => Promise<{ ok: boolean; message: string; path?: string }>
  aiEvalSolid: (request: { width: number; height: number; color?: string }) => Promise<{ ok: boolean; message: string; path?: string }>
  aiEvalTimelapse: (request: { input: string; durationSec: number; barStartSec: number; barEndSec: number; mode?: 'whole' | 'first'; speed?: number; height?: number; output?: string }) => Promise<{ ok: boolean; message: string; path?: string; speed?: number }>
  /** 测评采集器：让豆包电脑版剪一条并录两路屏（main/aiEval/aiEvalRunner.ts）；会占用键盘鼠标 */
  aiEvalRunOne: (request: { runDir: string; id: string; model?: string; prompt: string; timeoutMin?: number; idleDoneSec?: number; askIdleSec?: number; autoReply?: boolean; maxAutoReply?: number; replyText?: string; fps?: number; keepLayout?: boolean; permission?: 'deny' | 'wait'; client?: string; clientExe?: string; autoLaunch?: boolean; connectorName?: string }) => Promise<{
    ok: boolean
    message: string
    id: string
    model: string
    client: string
    timeSec: number
    calls: number
    failedCalls: number
    asks: number
    denied?: number
    exported: boolean
    result: string
    editorRec: string
    clientRec: string
    startedAt: string
    endedAt: string
    ending: string
    log: string[]
    recStartedAt?: number
  }>
  aiEvalCancel: () => Promise<{ ok: boolean }>
  /** 测评跑着时注册 / 撤掉全局停止快捷键 Ctrl+Alt+Q */
  aiEvalStopShortcut: (on: boolean) => Promise<{ ok: boolean; message: string }>
  /** 下一次 getDisplayMedia 给整块屏 + 系统声音（只放行一次；录屏配声音用） */
  aiEvalArmLoopback: () => Promise<{ ok: boolean; message: string }>
  aiEvalSaveAudio: (path: string, bytes: Uint8Array) => Promise<{ ok: boolean; message: string; path?: string }>
  aiEvalMuxRecAudio: (request: { videos: string[]; audio: string; offsetSec: number }) => Promise<{ ok: boolean; message: string; done: string[] }>
  /** 开跑前检查：MCP 接口 → 客户端主窗口（launch 时没开就打开）→ 连接器（没连上就去修）；inspect 时连着也去界面上看一眼 */
  aiEvalPreflight: (request?: { client?: string; launch?: boolean; connectorName?: string; inspect?: boolean }) => Promise<{ ok: boolean; message: string; lines: string[]; warn?: boolean }>
  /** 测评进度（每一步、日志、计数；按了停止快捷键时 cancelRequested） */
  onAiEvalProgress: (listener: (event: import('../shared/aiClients').AiEvalProgressEvent) => void) => () => void
  /** 一键 AI 对口型：人物底片铺满配音长度（loop 循环 / pingpong 来回放），对口型视频配上配音 */
  aiEvalExtend: (request: { input: string; durationSec: number; mode?: 'loop' | 'pingpong' }) => Promise<{ ok: boolean; message: string; path?: string }>
  /** 排行榜截图：隐藏窗口打开榜单页，找到这个模型那一行高亮截图，读名次和分数（main/aiEval/leaderboard.ts） */
  aiEvalLeaderboard: (request: { model: string; url?: string; aliases?: string[]; output?: string; timeoutSec?: number }) => Promise<{ ok: boolean; message: string; path?: string; rank?: string; score?: string; row?: string; ctx?: string; blocked?: boolean; listed?: boolean; url?: string; board?: string }>
  /** 模型资料联网取数：官方价格页里的输入价、输出价（每百万 tokens）、上下文（main/aiEval/modelCard.ts） */
  aiEvalModelCard: (request: { provider?: string; model: string; aliases?: string[]; url?: string; timeoutSec?: number }) => Promise<{ ok: boolean; message: string; priceIn?: string; priceOut?: string; ctx?: string; source?: string; url?: string; date: string; row?: string; tried: string[] }>
  aiEvalMux: (request: { video: string; audio: string; audioStartSec?: number; durationSec?: number; output?: string }) => Promise<{ ok: boolean; message: string; path?: string }>
  aiEvalDoubaoModels: (options?: { launch?: boolean }) => Promise<{ ok: boolean; message?: string; current: string; options: string[] }>
  /** 实验功能「鼠标键盘操控（AI 对话）」：AI 工具 desktop_control 的每个动作（main/aiEval/desktopControl.ts）；开没开由渲染进程判断 */
  desktopControl: (request: import('../shared/desktopControl').DesktopControlRequest) => Promise<import('../shared/desktopControl').DesktopControlResult>
  probeVisualChange: (request: { path: string; maxSec?: number }) => Promise<{
    ok: boolean
    message: string
    keyframes: number
    spanSec: number
    median: number
    p90: number
    cuts: number[]
  }>
  /** 把旧位置（userData 里）的全局缓存复制进总缓存目录，旧目录下次启动时删 */
  storageMigrateLegacyCache: () => Promise<{ ok: boolean; message: string; copied: number }>
  /** 重启程序（换了总缓存目录之后用） */
  relaunchApp: () => Promise<boolean>
  /**
   * 「教程（实验）」录屏：拿录制源（window = 本窗口，screen = 本窗口所在的屏幕），同时开始推鼠标位置（onTutorialCursor）、
   * 打开浮动控制条（按钮发 onTutorialCommand）。
   */
  tutorialPrepare: (source: 'window' | 'screen') => Promise<{ ok: boolean; sourceId: string; message: string }>
  /** 开一个录屏文件（资产目录「教程录屏」里），返回 id；数据用 tutorialChunk 一块块写 */
  tutorialBegin: (stem: string) => Promise<{ ok: boolean; id: string; message: string }>
  tutorialChunk: (id: string, data: Uint8Array) => Promise<boolean>
  /** 收尾：关文件、重封装（补时长和索引），返回最终路径 */
  tutorialFinish: (id: string) => Promise<{ ok: boolean; path: string; message: string }>
  /** 不要这一段：关文件并删掉 */
  tutorialCancelFile: (id: string) => Promise<boolean>
  /** 把保存好的录像另转一份 H.264 MP4（WebM 留着）；编码器按本机实测能用的挑（NVENC 优先） */
  tutorialToMp4: (path: string, fps: number, cuts?: [number, number, number][]) => Promise<{ ok: boolean; path: string; message: string; codec?: string }>
  /** 更新浮动控制条（计时、暂停、保存中、倒数） */
  tutorialStatus: (state: { phase: 'countdown' | 'recording' | 'paused' | 'saving'; elapsedMs: number; countdown?: number }) => Promise<void>
  /** 录完 / 取消：停掉鼠标推送、关掉浮动控制条 */
  tutorialEnd: () => Promise<void>
  /** 鼠标位置（录制画面里的比例坐标）；frame / content 是窗口外框和内容区大小（DIP） */
  onTutorialCursor: (
    listener: (cursor: { x: number; y: number; inside: boolean; frameW: number; frameH: number; contentW: number; contentH: number }) => void
  ) => () => void
  /** 浮动控制条上点的按钮 */
  onTutorialCommand: (listener: (command: 'pause' | 'resume' | 'stop' | 'cancel') => void) => () => void
  storageExists: (paths: string[]) => Promise<boolean[]>
  storageClassify: (paths: string[]) => Promise<StoragePlace[]>
  /**
   * 学习复刻：按帧间隔抽参考视频的帧（落在工程缓存 → 学习复刻），并检测镜头切换。
   * 帧只返回路径，要看哪几张再用 learnReadFrames 按批读 base64。
   */
  learnExtract: (request: LearnExtractRequest) => Promise<LearnExtractResult>
  learnReadFrames: (request: LearnReadRequest) => Promise<LearnReadResult>
  /** 叫停正在跑的抽帧（kill ffmpeg、删半截的帧）。不给 sessionId 就停掉所有；返回是否真的停了一个 */
  learnCancel: (sessionId?: string) => Promise<boolean>
  /** MG 场景（AI 写的 HTML 动画）：存源码 / 读源码 / 列表 / 删除 / 抽帧看图 / 整段渲染成视频 / 取消 */
  mgSceneSave: (request: MgSceneSaveRequest) => Promise<MgSceneSaveResult>
  mgSceneRead: (
    id: string
  ) => Promise<{ ok: true; meta: MgSceneMeta; html: string; files: string[]; dir: string } | { ok: false; message: string }>
  mgSceneList: () => Promise<MgSceneSummary[]>
  mgSceneDelete: (id: string) => Promise<{ ok: boolean; message: string }>
  mgSceneObjects: (request: MgObjectRequest) => Promise<MgObjectResult>
  mgSceneFrames: (request: MgFramesRequest) => Promise<MgFramesResult>
  mgSceneRender: (request: MgRenderRequest) => Promise<MgRenderResult>
  mgSceneCancel: (id: string) => Promise<boolean>
  /** 把渲染层合成好的声音（wav）合进刚渲染出的 MG 视频（画面不重新编码），返回带声音的新文件 */
  mgSceneAttachAudio: (request: MgAttachAudioRequest) => Promise<MgAttachAudioResult>
  /** 内置示例：不给 name = 清单，给 name = 那个示例的源码 */
  mgSceneExample: (name?: string) => Promise<MgExampleResult>
  /** 风格模板的原片声音（resources/mg/styles/<名>/audio.m4a 的字节） */
  mgStyleAudio: (name: string) => Promise<MgStyleAudioResult>
  /** Tabler 图标搜索（名字 / 分类 / 英文标签） */
  mgIconSearch: (query: string, limit?: number) => Promise<MgIconSearchResult>
  /** MG 工具包（resources/mg/kit/<名>.js）的 API 文档 */
  mgKitDoc: (name: string) => Promise<{ ok: true; name: string; doc: string } | { ok: false; message: string }>
  /** 分镜层 MGStudio：目录（主题 / 版式 / 组件 / 转场…）或分镜校验（总长、问题） */
  mgStudio: (req: MgStudioRequest) => Promise<MgStudioResult>
  /** MG 地图数据包（中国行政区划 / 历史疆域）的状态 */
  mgDataList: () => Promise<MgDataStatus[]>
  /** 下载一个地图数据包（用户同意之后才调） */
  mgDataInstall: (request: MgDataInstallRequest) => Promise<MgDataInstallResult>
  onMgDataProgress: (listener: (progress: MgDataProgress) => void) => () => void
  onMgSceneProgress: (listener: (progress: MgRenderProgress) => void) => () => void
  /**
   * 长素材密集抽帧（镜头切分用）。
   *
   * 三个通道分开是刻意的：抽帧只返回路径（600 张 base64 一次穿 IPC 是几十 MB），
   * 要哪几张再用 `readFrameBatch` 按批读。见 `shared/frameSequence.ts`。
   */
  extractFrameSequence: (request: FrameSequenceRequest) => Promise<FrameSequenceResult>
  readFrameBatch: (request: FrameBatchRequest) => Promise<FrameBatchResult>
  clearFrameSequence: (assetId: string) => Promise<{ ok: boolean; message: string }>
  testApiProvider: (id: ApiProviderId, draft?: ApiSettings) => Promise<ApiTestResult>
  localModelInventory: () => Promise<string[]>
  listApiModels: (id: ApiProviderId, draft?: ApiSettings) => Promise<ApiModelListResult>
  downloadLocalModel: (
    id: ApiProviderId,
    modelId: string,
    draft?: ApiSettings
  ) => Promise<ApiModelListResult & LocalModelDownloadResult>
  onLocalModelDownload: (listener: (progress: LocalModelDownloadProgress) => void) => () => void
  /** 程序里能下载的原生引擎（sherpa CPU 版 / sd CUDA 版 / CUDA 12 运行库）+ 本机安装状态 */
  engineList: () => Promise<EngineCatalogStatus>
  /** 下载并装好一个引擎包（依赖一起装）；进度走 onEngineDownload，依赖的进度带它自己的 id */
  engineDownload: (id: string) => Promise<EngineDownloadResult>
  /** 引擎和模型装的那个盘还剩多少（libRoot 所在盘） */
  engineDiskFree: () => Promise<{ ok: boolean; dir: string; freeBytes: number; have?: { sherpaBinary: boolean; cudaRuntime: boolean } }>
  onEngineDownload: (listener: (progress: EngineDownloadProgress) => void) => () => void
  /** 可下载的开源字体清单 + 每个在本机的安装状态 */
  listFontPacks: () => Promise<FontPackStatus[]>
  /** 已装好的字体文件（路径 + 族名 + 字重），交给 loadBundledFonts 注册 */
  installedFontFiles: () => Promise<InstalledFontFile[]>
  downloadFontPack: (packId: string) => Promise<FontDownloadResult>
  removeFontPack: (packId: string) => Promise<FontDownloadResult>
  fontsDir: () => Promise<string>
  onFontDownload: (listener: (progress: FontDownloadProgress) => void) => () => void
  /** 外部资产窗口：扫描一个切换项（视频 / 图像 / 音效 / 音乐 / 表情包 / GIF / 动画）的一级 / 二级分类和文件 */
  externalAssetsList: (tab: ExternalAssetTab) => Promise<ExternalAssetListing>
  /** 在资源管理器里打开外部资产文件夹（给了切换项就开那一个）；返回空串 = 成功，否则是错误说明 */
  externalAssetsOpenDir: (tab?: ExternalAssetTab) => Promise<string>
  /** 在资源管理器里选中一个外部资产文件（只认外部资产文件夹里的路径） */
  externalAssetsReveal: (path: string) => Promise<boolean>
  /** 外部资产「音效」文件夹里的文件变了（主进程后台监视，停 1.5 秒才发一次） */
  onExternalSfxChanged: (listener: () => void) => () => void
  /** 音效窗口「无版权音效」页、AI 的无版权音效渠道：列 素材\无版权音效 的分类文件夹和音效（装了完整音效库读完整的，没装读随包那部分；带文件自带的名称 / 描述） */
  freeSfxList: () => Promise<FreeSfxListing>
  /** 在资源管理器里打开无版权音效文件夹；返回空串 = 成功，否则是错误说明 */
  freeSfxOpenDir: () => Promise<string>
  /** 在资源管理器里选中一个无版权音效文件（只认无版权音效文件夹里的路径） */
  freeSfxReveal: (path: string) => Promise<boolean>
  /** 「完整音效库…」：选音效包解压出来的文件夹（要有 catalog.json），记下来以后优先读它 */
  freeSfxPickDir: () => Promise<FreeLibraryDirResult>
  /** 「完整音效库…」→ 改回默认位置（自动找） */
  freeSfxResetDir: () => Promise<FreeLibraryDirResult>
  /** 打开音效包的默认解压位置（没有就先建）；返回空串 = 成功，否则是错误说明 */
  freeSfxOpenUnpackDir: () => Promise<string>
  /** 音效窗口「无版权音乐」页、AI 的无版权音乐渠道：列 素材\无版权音乐 的分类文件夹和曲子（装了完整曲库读完整曲库，没装读随包那部分；带文件自带的名称 / 描述） */
  freeMusicList: () => Promise<FreeMusicListing>
  /** 在资源管理器里打开无版权音乐文件夹；返回空串 = 成功，否则是错误说明 */
  freeMusicOpenDir: () => Promise<string>
  /** 在资源管理器里选中一首无版权音乐（只认无版权音乐文件夹里的路径） */
  freeMusicReveal: (path: string) => Promise<boolean>
  /** 「完整曲库…」：选曲库包解压出来的文件夹（要有 catalog.json），记下来以后优先读它 */
  freeMusicPickDir: () => Promise<FreeLibraryDirResult>
  /** 「完整曲库…」→ 改回默认位置（自动找） */
  freeMusicResetDir: () => Promise<FreeLibraryDirResult>
  /** 打开曲库包的默认解压位置（没有就先建）；返回空串 = 成功，否则是错误说明 */
  freeMusicOpenUnpackDir: () => Promise<string>
  /** 把名称 / 描述写进音效文件自带的标签（外部资产「音效」和无版权音效里的文件；不重新编码） */
  sfxTagsWrite: (req: SfxTagWriteRequest) => Promise<SfxTagWriteResult>
  /** 听音模型（CLAP / 描述模型）装没装、缺哪些文件、已建索引条数 */
  audioModelsStatus: () => Promise<AudioModelsStatus>
  /** 下载听音模型到模型目录（断了接着下）；进度走 onAudioModelsDownloadProgress */
  audioModelsDownload: (which: AudioModelWhich) => Promise<AudioModelDownloadResult>
  onAudioModelsDownloadProgress: (listener: (progress: AudioModelDownloadProgress) => void) => () => void
  /** 给这些音效文件补 CLAP 声音向量（已算过且没改的直接命中缓存）；进度走 onClapIndexProgress */
  clapIndex: (paths: string[]) => Promise<ClapIndexResult>
  onClapIndexProgress: (listener: (progress: ClapIndexProgress) => void) => () => void
  /** 按声音搜索（英文查询；只排已建索引的文件） */
  clapSearch: (req: ClapSearchRequest) => Promise<ClapSearchResult>
  /** 按声音给已建索引的文件排各个音效类别 */
  clapClassify: (paths: string[]) => Promise<ClapClassifyResult>
  /** 听音写描述（英文 → 用对话模型改写成中文三句），只给结果、不写文件；进度走 onCaptionProgress */
  captionRun: (req: CaptionRunRequest) => Promise<CaptionRunResult>
  /** 停在下一条之前 */
  captionCancel: (jobId: string) => Promise<boolean>
  onCaptionProgress: (listener: (progress: CaptionProgress) => void) => () => void
  openExternal: (url: string) => Promise<void>
  pickPath: (options?: {
    type?: 'file' | 'directory'
    title?: string
    filters?: { name: string; extensions: string[] }[]
  }) => Promise<string | null>
  /** 多选文件（最多 20 个）。取消返回空数组；选中的媒体文件主进程已自动放行 */
  pickPaths: (options?: { title?: string; filters?: { name: string; extensions: string[] }[] }) => Promise<string[]>
  /**
   * 导出封面第一步：弹保存对话框选位置和格式（封面里有动画时可选 GIF 动图）。
   * 第二步按返回的格式渲染好，调 coverWrite 写到这个位置。
   */
  coverPickSave: (request: CoverPickSaveRequest) => Promise<CoverPickSaveResult>
  /** 写封面：只能写到刚选定的位置，或刚导出的视频旁边（同名） */
  coverWrite: (request: CoverWriteRequest) => Promise<CoverWriteResult>
  /**
   * 模板库（视频模板 / 封面模板，存在资产目录「模板」下）：列 / 存（可打包素材）/ 读 /
   * 套用前把打包的文件放进当前工程 / 改名 / 移到回收站 / 打开目录 / 导出成一个文件 / 导入。见 shared/templates.ts
   */
  templatesList: (kind: TemplateKind) => Promise<TemplateSummary[]>
  templatesSave: (request: TemplateSaveRequest) => Promise<TemplateSaveResult>
  templatesLoad: (kind: TemplateKind, id: string) => Promise<TemplateLoadResult>
  templatesMaterialize: (request: TemplateMaterializeRequest) => Promise<TemplateMaterializeResult>
  templatesRename: (kind: TemplateKind, id: string, name: string) => Promise<{ ok: boolean; message: string; summary?: TemplateSummary }>
  templatesRemove: (kind: TemplateKind, id: string) => Promise<{ ok: boolean; message: string }>
  templatesReveal: (kind: TemplateKind, id?: string) => Promise<boolean>
  templatesExport: (request: TemplateExportRequest) => Promise<TemplateFileResult>
  templatesImport: (kind: TemplateKind) => Promise<TemplateImportResult>
  /** 对话窗口「技能 → 效果预览」的小样片（素材\技能预览） */
  skillPreviewList: () => Promise<SkillPreviewList>
  /**
   * 放行用户拖进来的媒体文件给 kb-media 读（只放行文件本身、只认图片 / 视频 / 音频）。
   * 返回实际放行的个数。文件选择框挑的主进程已经自动放行了。
   */
  grantMediaFiles: (paths: string[]) => Promise<number>
  agentChat: (request: AgentChatRequest) => Promise<AgentChatResult>
  /**
   * 流式对话。事件先到（逐 token），Promise 最后才 resolve。
   * 返回的 abort() 幂等，调用后主进程会断开 fetch 并推一条 aborted 事件。
   */
  connectionModels: (id: string) => Promise<AgentModels>
  configureAgents: (input: AgentSetup) => Promise<AgentCatalog>
  agentChatStream: (
    request: AgentStreamRequest,
    onEvent: (event: AgentStreamEvent) => void
  ) => { done: Promise<AgentStreamResult>; abort: () => void }
  inferenceSnapshot: () => Promise<InferenceState>
  cancelWaitingModel: (id: string) => Promise<boolean>
  onInferenceChanged: (listener: (state: InferenceState) => void) => () => void
  transcribeAsset: (request: AsrRequest) => Promise<AsrResult>
  extractFrames: (request: ExtractFramesRequest) => Promise<ExtractFramesResult>
  /**
   * 把素材切一段、压到视觉模型能收的体积，返回 base64。
   * 「设置 → AI 剪辑 → 识别路径 = 直接识别视频」时走这条。
   */
  packVisionVideo: (request: VisionVideoRequest) => Promise<VisionVideoResult>
  /**
   * 把素材的音轨抽出来压成 base64，供对话请求当 `input_audio` 发出去 ——
   * 让模型「听」（语气、情绪、背景噪音、音乐风格）。要逐字稿走 transcribeAsset。
   */
  packVisionAudio: (request: { sourcePath: string; startSec?: number; durationSec?: number }) => Promise<
    | { ok: true; mime: 'audio/mpeg'; data: string; seconds: number; bytes: number }
    | { ok: false; message: string }
  >
  /**
   * 读文档 / 表格里的文字（当文案或数据源）—— AI 工具 read_document 用。
   * 支持纯文本 / 代码 / 字幕、docx / xlsx、PDF；长文档用 offset 分段读。
   * 路径是模型给的：只认已知扩展名，拒绝隐藏目录、密钥 / 证书、程序自己的数据目录。
   */
  readDocument: (filePath: string, options?: { offset?: number }) => Promise<ReadDocumentResult>
  /** 读用户在对话框里亲手附的文件：不认识的扩展名也按内容嗅探，是纯文本就读 */
  readDocumentAttachment: (filePath: string) => Promise<ReadDocumentResult>
  captureEditorFrame: (crop?: { x: number; y: number; width: number; height: number }) => Promise<string>
  saveFrame: (request: {
    dataBase64: string
    name: string
    projectDir?: string
    /** 落到工程缓存的哪个分类，默认定格（freezeFrame） */
    category?: GeneratedCategory
    /** 扩展名，默认 .jpg；封面要透明就传 .png */
    ext?: string
  }) => Promise<{ ok: boolean; path: string; message: string }>
  onAsrProgress: (listener: (progress: AsrProgress) => void) => () => void
  /** 效果预览用的真实素材：multi=多轨效果素材，single=其它效果素材 */
  effectPreviewSources: () => Promise<EffectPreviewSources>
  /** 16:9 图池：多轨效果素材目录下的全部图片，给音乐封面随机取图用 */
  effectImagePool: () => Promise<string[]>
  /** 转场缩略预览的素材路径 + 缓存目录 */
  transitionPreviewInfo: () => Promise<TransitionPreviewInfo>
  /** 已经生成过的转场预览小视频 */
  transitionPreviewList: () => Promise<TransitionPreviewEntry[]>
  /** 写入一个转场预览小视频，返回落盘路径 */
  transitionPreviewWrite: (id: string, bytes: Uint8Array) => Promise<string>
  /** 清空转场预览缓存，返回删除数量 */
  transitionPreviewClear: () => Promise<number>
  /** TTS 合成，返回落盘路径 */
  ttsGenerate: (request: TtsRequest) => Promise<TtsResult>
  /** 引擎是否可用（缺 Key 会返回原因） */
  ttsReady: (engineId: string) => Promise<{ ready: boolean; message: string }>
  /** 云端音色复刻 / 设计（MiniMax / 豆包 / 千问） */
  createVoice: (request: VoiceCreateRequest) => Promise<VoiceCreateResult>
  /** 删除云端音色（豆包只能移除本地记录） */
  deleteVoice: (request: VoiceDeleteRequest) => Promise<{ ok: boolean; message: string }>
  /** MiniMax 全部可用音色（系统 + 已正式用过的复刻 / 设计音色） */
  listMinimaxVoices: () => Promise<{ ok: boolean; message: string; voices: TtsVoice[] }>
  /** 随包音色（resources/mg/voices/catalog.json） */
  listBuiltinVoices: () => Promise<BuiltinVoice[]>
  /** 把参考音频存成音色：转 24k 单声道 wav、最长 30 秒，存进 userData/tts-voices/saved/<编号>.wav */
  saveReferenceVoice: (request: { sourcePath: string; code: string }) => Promise<{ ok: boolean; message: string; path?: string; durationSec?: number }>
  /** 对话里克隆音色：整理参考音频（逐句对齐波峰、截到 12 秒内、转写、体检），结果在 userData/tts-voices/clone-work/ */
  prepareVoiceClone: (request: PrepareCloneRequest) => Promise<PrepareCloneResult>
  /** 删掉自己存的参考音频（只删 saved/ 里的） */
  deleteReferenceVoice: (path: string) => Promise<boolean>
  /** 音色试听：按 cacheKey 缓存，合成过的直接返回缓存 */
  ttsPreview: (request: TtsRequest, cacheKey: string) => Promise<{ ok: boolean; message: string; path?: string; cached?: boolean; used?: TtsUsed }>
  applyMatting: (request: MattingApplyRequest) => Promise<MattingApplyResult>
  /** 叫停一个抠像任务（请求里的 jobId）；正在拆帧的 ffmpeg 当场杀掉，推理在下一帧之前停 */
  cancelMatting: (jobId: string) => Promise<boolean>
  onMattingProgress: (listener: (progress: MattingProgress) => void) => () => void
  /** 智能抠像（SAM 2.1）：模型在不在 / 推理设备 */
  samStatus: () => Promise<SamStatus>
  /** 下载智能抠像模型（约 190 MB，逐个文件校验 sha256）；进度走 onSamDownloadProgress */
  samDownload: () => Promise<SamDownloadResult>
  onSamDownloadProgress: (listener: (progress: SamDownloadProgress) => void) => () => void
  /** AI 对口型：MuseTalk 模型在不在、LatentSync / TBDub 外部备用能不能用 */
  lipSyncStatus: () => Promise<LipSyncStatus>
  /** 一键配置外部备用（按顺序装选中的 LatentSync / TBDub）；进度走 onLipSyncSetupProgress */
  lipSyncSetup: (targets: LipSyncSetupTarget[]) => Promise<LipSyncSetupResult>
  lipSyncSetupCancel: () => Promise<boolean>
  onLipSyncSetupProgress: (listener: (progress: LipSyncSetupProgress) => void) => () => void
  /** 下载 MuseTalk 模型（约 1 GB，按字节范围取、逐个文件校验 sha256、断了接着下）；进度走 onLipSyncDownloadProgress */
  lipSyncDownload: () => Promise<LipSyncDownloadResult>
  lipSyncDownloadCancel: () => Promise<boolean>
  onLipSyncDownloadProgress: (listener: (progress: LipSyncDownloadProgress) => void) => () => void
  /** 按配音给一段视频重做嘴型，成片（只有画面）写进工程缓存；进度走 onLipSyncProgress */
  lipSyncRun: (request: LipSyncRequest) => Promise<LipSyncResult>
  onLipSyncProgress: (listener: (progress: LipSyncProgress) => void) => () => void
  lipSyncCancel: (jobId: string) => Promise<boolean>
  /** 一帧 + 提示（框 / 前景点 / 背景点）→ 软边遮罩。同一帧再调只跑解码器（几十毫秒） */
  samSegment: (request: SamSegmentRequest) => Promise<SamSegmentResult>
  /** 一张图 + 一批前景点 → 画面里一个个完整物体的遮罩（色彩分割的候选区域用） */
  samPropose: (request: SamProposeRequest) => Promise<SamProposeResult>
  /** 从参考帧往后、往前传播，逐帧遮罩写进工程缓存（.kbroto）；进度走 onSamTrackProgress */
  samTrack: (request: SamTrackRequest) => Promise<SamTrackResult>
  onSamTrackProgress: (listener: (progress: SamTrackProgress) => void) => () => void
  samCancel: (jobId: string) => Promise<boolean>
  /**
   * 3D合成「摄像机跟踪」：COLMAP 从一段素材里解出每帧摄像机 + 点云（引擎包 colmap-cpu，没装时返回 missingEngine，
   * 用 engineDownload('colmap-cpu') 装）；进度走 onColmapTrackProgress
   */
  colmapTrack: (request: ColmapTrackRequest) => Promise<ColmapTrackResult>
  onColmapTrackProgress: (listener: (progress: ColmapTrackProgress) => void) => () => void
  colmapCancel: (jobId: string) => Promise<boolean>
  /** COLMAP 能怎么跑：CPU 版 / N 卡加速版（colmap-cuda + cuDNN 9 + CUDA 12 运行库）装没装、这次会不会用显卡、还要下载多少 */
  colmapEngineStatus: () => Promise<ColmapEngineStatus>
  /** 3D合成导入模型：选模型文件（glb / gltf / blend / fbx / obj）；选中的文件所在目录主进程已放行（glTF 旁边的 .bin、贴图在那里） */
  scene3dPickModel: () => Promise<string | null>
  /** 拖进来的模型文件：后缀对、文件在，就放行它所在的目录 */
  scene3dGrantModel: (path: string) => Promise<boolean>
  /** Blender 工程 → GLB：调本机装的 Blender 后台导出（贴图打包进去），结果按文件内容缓存 */
  scene3dBlendToGlb: (path: string) => Promise<BlenderConvertResult>
  /** 实验功能「方块人口播」：检查 Blender / Ice Cube 插件 / Python */
  iceCubeStatus: () => Promise<IceCubeStatus>
  iceCubeSetConfig: (cfg: IceCubeConfig) => Promise<IceCubeConfig>
  /**
   * 实验功能「自动发布」（见 main/autoPublish、shared/autoPublish.ts）：独立的发布窗口 + 各平台内嵌浏览器，
   * 模拟鼠标键盘上传视频、填标题和 #话题、换封面，可定时
   */
  accountDesk: import('../shared/accountDesk').DeskApi
  autoPublishEnable: (on: boolean) => Promise<void>
  autoPublishOpen: () => Promise<boolean>
  autoPublishState: () => Promise<PublishState>
  autoPublishSave: (draft: PublishJobDraft) => Promise<{ ok: true; job: PublishJob } | { ok: false; message: string }>
  autoPublishRemove: (id: string) => Promise<PublishState>
  /** 重试 / 立即发布：不给 platform = 整个任务马上发 */
  autoPublishRetry: (id: string, platform?: PublishPlatformId) => Promise<{ ok: boolean; message: string }>
  autoPublishCancel: () => Promise<boolean>
  /** 在电脑上的 Edge / Chrome（发布专用资料夹）里打开这个平台的登录页 */
  autoPublishLogin: (platform: PublishPlatformId) => Promise<{ ok: boolean; message: string }>
  /** 改发布设置：默认浏览器、个别平台用哪个浏览器 */
  autoPublishSettings: (patch: Partial<PublishSettings>) => Promise<PublishState>
  autoPublishVideos: () => Promise<PublishVideoCandidate[]>
  autoPublishPickVideo: () => Promise<PublishVideoCandidate | null>
  autoPublishPickCourses: () => Promise<PublishVideoCandidate[]>
  autoPublishSaveCourses: (drafts: PublishJobDraft[]) => Promise<{ ok: boolean; message: string }>
  autoPublishCheckDesktop: () => Promise<{ ok: boolean; message: string }>
  autoPublishPickCover: () => Promise<{ path: string; ratio: PublishCoverRatio | null } | null>
  onAutoPublishState: (listener: (state: PublishState) => void) => () => void
  /** 抖音（官方接口）任务上的「发布」（只上传的任务）/「重新投稿」（上次结果不确定） */
  autoPublishDouyinAct: (id: string, action: 'publish' | 'resubmit' | 'verified' | 'notPosted') => Promise<{ ok: boolean; message: string }>
  /**
   * 抖音官方组件 douyin-open-cli（自动发布的抖音和抖音助手共用，见 main/douyinCli、shared/douyinCli.ts）：
   * 从官方 CDN 装 / 升级、扫码登录、退出（退出的确认框在主进程弹）、指定一份已有的官方组件
   */
  douyinCliState: () => Promise<DouyinCliState>
  douyinCliInstall: () => Promise<{ ok: boolean; message: string; info: DouyinInstallInfo }>
  douyinCliCheckUpdate: () => Promise<DouyinInstallInfo>
  douyinCliRefresh: () => Promise<DouyinAccount>
  douyinCliLoginBegin: (force?: boolean) => Promise<DouyinLoginStep>
  douyinCliLoginComplete: () => Promise<DouyinLoginStep>
  douyinCliLogout: () => Promise<{ ok: boolean; message: string }>
  douyinCliPickExe: () => Promise<DouyinCliState>
  douyinCliClearExe: () => Promise<DouyinCliState>
  onDouyinCliState: (listener: (state: DouyinCliState) => void) => () => void
  onDouyinCliProgress: (listener: (progress: DouyinInstallProgress) => void) => () => void
  /**
   * 实验功能「抖音助手」（见 main/douyinAssistant、shared/douyinAssistant.ts）。
   * 发布 / 发评论都是先 plan 再 confirm，确认框由主进程弹在发起的窗口上。
   */
  douyinAssistantOpen: (tab?: DaTab) => Promise<{ ok: boolean; message: string }>
  douyinAssistantHello: (info: DaEditorInfo) => Promise<boolean>
  douyinAssistantReady: () => Promise<DaState | false>
  douyinAssistantState: () => Promise<DaState>
  douyinAssistantQuery: (query: DaQuery) => Promise<DaQueryResult>
  douyinAssistantPlanPublish: (draft: DaPublishDraft) => Promise<{ ok: true; plan: DaPublishPlan } | { ok: false; message: string; needsLogin?: boolean }>
  douyinAssistantConfirmPublish: (planId: string) => Promise<{ ok: true; job: DaPublishJob; message: string } | { ok: false; message: string; denied?: boolean }>
  douyinAssistantJobAct: (id: string, action: 'cancel' | 'remove' | 'publish' | 'resubmit' | 'retry') => Promise<{ ok: boolean; message: string }>
  douyinAssistantPlanComments: (items: unknown[]) => Promise<{ ok: true; plan: DaCommentPlan } | { ok: false; message: string; problems: string[] }>
  douyinAssistantConfirmComments: (planId: string) => Promise<{ ok: true; batch: DaCommentBatch; message: string } | { ok: false; message: string; denied?: boolean }>
  douyinAssistantWaitBatch: (id: string) => Promise<DaCommentBatch | null>
  douyinAssistantStopBatch: (id?: string) => Promise<boolean>
  douyinAssistantSettings: (patch: Partial<DaSettings>) => Promise<DaState>
  douyinAssistantRecentVideos: () => Promise<Array<{ path: string; name: string; size: number; modifiedAt: number; cover?: string }>>
  douyinAssistantPickFile: (kind: 'video' | 'image') => Promise<string | null>
  douyinAssistantShowLogin: () => Promise<{ ok: boolean; message: string }>
  /** 抖音助手窗口 → 主窗口：调剪辑工具 / 转交任务 */
  douyinAssistantEditorTool: (name: string, args: string) => Promise<DaTaskReply>
  douyinAssistantAskEditor: (text: string) => Promise<DaTaskReply>
  /** 主窗口回复抖音助手要的剪辑工具结果 / 转交任务结果 */
  douyinAssistantEditorReply: (reqId: string, reply: DaTaskReply) => Promise<boolean>
  /** 主窗口（AI 剪辑）→ 抖音助手：转交任务，等它在自己的对话里做完 */
  douyinAssistantAskAssistant: (text: string) => Promise<DaTaskReply>
  /** 抖音助手窗口回复转交来的任务 */
  douyinAssistantTaskReply: (reqId: string, reply: DaTaskReply) => Promise<boolean>
  onDouyinAssistantState: (listener: (state: DaState) => void) => () => void
  onDouyinAssistantNavigate: (listener: (nav: DaNavigate) => void) => () => void
  onDouyinAssistantTask: (listener: (task: DaTaskRequest) => void) => () => void
  onDouyinAssistantEditorRequest: (listener: (req: DaEditorRequest) => void) => () => void
  aiLiveOpen: () => Promise<string>
  aiLiveStop: () => Promise<void>
  aiLiveClosed: (cb: () => void) => () => void
  aiLiveSession: () => Promise<string>
  aiLiveEditorSource: () => Promise<string>
  aiLiveSnapshot: () => Promise<Uint8Array>
  aiLivePipe: (action: 'start' | 'stop' | 'state' | 'locate') => Promise<LivePipeState>
  aiLiveMedia: (kind: LivePipeMedia, n: number, bytes: Uint8Array) => Promise<boolean>
  aiLiveOutput: (width: number) => Promise<boolean>
  /** 「剪辑前先出效果图」：打开 / 推送 / 读取效果预览窗口的状态（主窗口用），效果预览窗口用 preEditAct 发意见 / 确认 / 放弃 */
  preEditOpen: () => Promise<boolean>
  preEditPush: (state: PreEditState) => Promise<boolean>
  preEditState: () => Promise<PreEditState | null>
  preEditList: () => Promise<PreEditState[]>
  preEditAct: (action: PreEditAction) => Promise<boolean>
  preEditClose: () => Promise<boolean>
  onPreEditState: (listener: (state: PreEditState) => void) => () => void
  onPreEditAction: (listener: (action: PreEditAction) => void) => () => void
  /** 实验功能「快捷工作流」：主窗口推状态 / 收动作，快捷工作流窗口读状态 / 发动作；存文章、铺满人物画面只给主窗口用 */
  quickFlowOpen: () => Promise<boolean>
  quickFlowPush: (state: QfWindowState) => Promise<boolean>
  quickFlowState: () => Promise<QfWindowState | null>
  quickFlowAct: (action: QfAction) => Promise<boolean>
  quickFlowFocusMain: () => Promise<boolean>
  quickFlowClose: () => Promise<boolean>
  quickFlowWriteFiles: (req: { dir: string; files: Array<{ name: string; text?: string; base64?: string }> }) => Promise<{ ok: boolean; dir?: string; paths?: string[]; message: string }>
  quickFlowFitPresenter: (req: { videoPath: string; startSec: number; durationSec: number; targetSec: number; mode: 'pingpong' | 'loop'; fps: number }) => Promise<{ ok: boolean; path?: string; message: string }>
  onQuickFlowState: (listener: (state: QfWindowState) => void) => () => void
  onQuickFlowAction: (listener: (action: QfAction) => void) => () => void
  /** 直播评论识别：Windows 自带文字识别的状态 / 能截的窗口 / 识别一张截图（PNG 字节） */
  liveOcrStatus: (engine?: LiveOcrEngine) => Promise<LiveOcrStatus>
  liveOcrSources: () => Promise<LiveOcrSource[]>
  liveOcrRecognize: (png: Uint8Array, engine?: LiveOcrEngine) => Promise<LiveOcrResult>
  /** 把随软件带的 Ice Cube 插件装进 Blender（force：别处装的那份也换掉） */
  iceCubeInstall: (force?: boolean) => Promise<IceCubeInstallResult>
  /** 配音 + 词级时间 → 方块角色口播 MP4（排队，一次一个） */
  iceCubeRender: (req: IceCubeRenderRequest) => Promise<IceCubeRenderResult>
  iceCubeCancel: (id: string) => Promise<boolean>
  /** 实验功能「Blender 角色唱歌」（角色主播插件）：检查 Blender / 角色文件 / 插件 */
  airSuitMv: (request: Record<string, unknown>) => Promise<Record<string, unknown>>
  prepareClassAudio: (lesson:'a'|'r') => Promise<string[]>
  renderBallRig:(input:import('../shared/ballRig').BallRigInput)=>Promise<import('../shared/ballRig').BallRigResult>
  readBallVisual:(title:string,part:number,version?:string)=>Promise<{data:Uint8Array;version:string;shader?:string}>
  podcastBallsMake: (req: import('../shared/ballShorts').BallRequest) => Promise<import('../shared/ballShorts').BallResult>
  podcastBallsOpen: (action: import('../shared/ballShorts').BallAction) => Promise<string>
  pig2dMake: (req: import('../shared/pig2d').PigRequest) => Promise<import('../shared/pig2d').PigResult>
  blenderSingerStatus: (blend?: string) => Promise<BlenderSingerStatus>
  interiorRun: (req: Record<string, unknown>) => Promise<Record<string, unknown>>
  interiorCancel: (id: string) => Promise<boolean>
  onInteriorProgress: (listener: (p: { id: string; message: string }) => void) => () => void
  blenderSingerInstall: (force?: boolean) => Promise<BlenderSingerInstallResult>
  blenderSingerSetConfig: (cfg: BlenderSingerConfig) => Promise<BlenderSingerConfig>
  /** 歌 → 16 kHz 单声道 WAV（插件读响度） */
  blenderSingerPrepareAudio: (audioPath: string) => Promise<BlenderSingerPrepareResult>
  /** 表演方案存成 JSON，返回路径 */
  blenderSingerSavePlan: (plan: BlenderSingerPlan) => Promise<string>
  /** 表演方案 → 后台 Blender 渲染 → MP4（排队，一次一个） */
  blenderSingerRender: (req: BlenderSingerRenderRequest) => Promise<BlenderSingerRenderResult>
  blenderSingerCancel: (id: string) => Promise<boolean>
  onBlenderSingerProgress: (listener: (progress: BlenderSingerProgress) => void) => () => void
  /**
   * 角色主播（make_character_talk）的编码任务：begin 开 ffmpeg（返回帧管道路径，像素用 compositeFramePipe* 直接写）；
   * 管道开不起来时用 characterHostFrame 一帧一次走 IPC；finish 收尾（送出了几帧）、cancel 停掉。
   */
  visualDraw: (req:import('../shared/visualScene').NativeDrawing)=>Promise<import('../shared/visualScene').DrawingResult>
  characterHostBegin: (req: HostEncodeStart) => Promise<HostEncodeInfo>
  characterHostFrame: (jobId: string, frame: Uint8Array) => Promise<boolean>
  characterHostFinish: (jobId: string, framesSent: number) => Promise<HostEncodeResult>
  characterHostCancel: (jobId: string) => Promise<boolean>
  /** 从角色主播的透明版里截一段（抠像要的是某一段时） */
  characterHostCutMatte: (req: HostMatteCut) => Promise<HostEncodeResult>
  /** MetaHuman 主播（make_metahuman_talk）：虚幻引擎「数字人演播室」插件的本机出片接口 */
  metahumanStatus: () => Promise<MetahumanStatus>
  metahumanCharacters: () => Promise<{ ok: boolean; message: string; characters: MetahumanCharacter[] }>
  metahumanSubmit: (req: MetahumanTalkRequest) => Promise<MetahumanSubmitResult>
  metahumanJob: (jobId: string) => Promise<MetahumanJob | { ok: false; message: string }>
  metahumanCancel: (jobId: string) => Promise<boolean>
  /** UE 的成片搬进工程缓存，返回新路径 */
  metahumanAdopt: (paths: string[]) => Promise<string[]>
  /** 实验功能「MetaHuman 数字人主播」设置页：随包插件、找到的虚幻引擎、一键安装 */
  hardwareCheck: () => Promise<HardwareCheckItem[]>
  /** 硬件自检「深度检测」：逐项实跑推理，进度走 onHardwareDeepProgress */
  hardwareDeepCheck: () => Promise<HardwareDeepResult>
  hardwareDeepCancel: () => Promise<boolean>
  onHardwareDeepProgress: (listener: (progress: HardwareDeepProgress) => void) => () => void
  metahumanSetupStatus: () => Promise<MetahumanSetupStatus>
  metahumanPickEngine: () => Promise<{ ok: boolean; message: string; root?: string }>
  metahumanPickProject: () => Promise<{ ok: boolean; message: string; uproject?: string }>
  metahumanInstall: (target: MetahumanInstallTarget) => Promise<MetahumanInstallResult>
  /** GSmotion 风格库 */
  gsPick: () => Promise<string | null>
  gsInstall: (path: string) => Promise<GsInfo>
  gsList: () => Promise<{ items: GsInfo[]; errors: string[] }>
  gsLoad: (key: string, preview?: boolean) => Promise<GsLoaded>
  gsDirect: (data:import('../shared/gsArt').GsDirectRequest)=>Promise<{model:string;shots:import('../shared/gsArt').GsDecision[]}>
  gsExport: (key: string) => Promise<boolean>
  gsRemove: (key: string) => Promise<void>
  /** MotionGit .motion 模板：导入（查包 + 装进设置目录）、列表、本机环境 */
  motionImport: (path: string) => Promise<MotionInspectResult>
  motionList: () => Promise<MotionTemplateInfo[]>
  /** 系统对话框选 .motion 文件（可多选），取消返回空数组 */
  motionPick: () => Promise<string[]>
  /** 删掉导入过的模板（实例和成片留着） */
  motionRemove: (key: string) => Promise<{ ok: boolean; message: string }>
  motionStatus: () => Promise<{ ok: boolean; message: string; notes: string[]; node?: string }>
  /** 执行模板自己的运行脚本（个人包交给随包官方助手），一次一个操作 */
  motionRun: (req: MotionRunRequest) => Promise<MotionRunResult>
  motionCancel: (runId: string) => Promise<boolean>
  /** 往制作实例里写 film.json / 字幕，放口播视频 / 配乐 / 图片 */
  motionWrite: (req: MotionWriteRequest) => Promise<MotionFileResult>
  motionStage: (req: MotionStageRequest) => Promise<MotionFileResult>
  onMotionProgress: (listener: (progress: MotionProgress) => void) => () => void
  onIceCubeProgress: (listener: (progress: IceCubeProgress) => void) => () => void
  /** 本机的 Blender 在哪（自动找 / 手动指定过的） */
  scene3dBlenderStatus: () => Promise<BlenderStatus>
  /** 手动指定 blender.exe（传空字符串 = 回到自动找） */
  scene3dSetBlenderPath: (path: string) => Promise<BlenderStatus>
  /** 五官识别（478 点，美颜 / 人脸变形用）：一段素材逐帧识别，结果写进工程缓存（.kbface）；进度走 onFaceMeshProgress */
  faceMeshTrack: (request: FaceMeshTrackRequest) => Promise<FaceMeshTrackResult>
  onFaceMeshProgress: (listener: (progress: FaceMeshTrackProgress) => void) => () => void
  faceMeshCancel: (jobId: string) => Promise<boolean>
  /** 旁人说话检测（听声音）：sherpa-onnx 说话人分离，返回每一段谁在说（find_other_speakers 用） */
  speakerDiarize: (request: SpeakerDiarizeRequest) => Promise<SpeakerDiarizeResult>
  /** 旁人说话检测的模型装没装 / 下载（一键下载模型的「旁人说话检测」那一档） */
  speakerModelsStatus: () => Promise<{ installed: boolean; dir: string }>
  speakerModelsDownload: () => Promise<{ ok: boolean; message: string }>
  onSpeakerModelsProgress: (listener: (p: { percent: number; message: string }) => void) => () => void
  /** 一张图片里最大那张脸的 478 个点（效果面板的示例图用） */
  faceMeshImage: (path: string) => Promise<FaceMeshImageResult>
  /** 视频扒谱：自动标定（判定线、琴键车道）。进度走 onPianoVideoProgress（phase = calibrate） */
  pianoVideoCalibrate: (request: PianoVideoCalibrateRequest) => Promise<PianoVideoCalibrateResult>
  /** 视频扒谱：逐帧识别 + 音轨分析。进度走 onPianoVideoProgress（scan 阶段带当前帧的实时检测和新定稿的音） */
  pianoVideoTranscribe: (request: PianoVideoTranscribeRequest) => Promise<PianoVideoTranscribeResult>
  onPianoVideoProgress: (listener: (progress: PianoVideoProgress) => void) => () => void
  pianoVideoCancel: (jobId: string) => Promise<boolean>
  /** 贴纸抠图：去掉纯色 / 棋盘格假透明底、裁掉留白，返回透明 PNG（工程缓存里，有缓存）；背景是实景的返回 ok:false */
  cutoutSticker: (path: string, method?: 'algorithm') => Promise<StickerCutoutResult>
  /** 封面一键抠图：抠人像 / 抠主体，返回同样大小的透明 PNG（工程缓存「封面」里，有缓存）；没下载模型返回 ok:false */
  cutoutCoverImage: (request: CoverCutoutRequest) => Promise<CoverCutoutResult>
  /** 封面 AI 自定义抠像窗口用的源图：不透明预览 JPG（透明处原来的颜色照样显示）+ 输出尺寸 + 有没有透明度 */
  coverMaskSource: (request: CoverMaskSourceRequest) => Promise<CoverMaskSourceResult>
  /** 把抠像窗口里的遮罩合成成同样大小的透明 PNG（放大到原图尺寸、边缘贴合，工程缓存「封面」里） */
  coverMaskApply: (request: CoverMaskApplyRequest) => Promise<CoverMaskApplyResult>
  /** 照片深度图（万物生长用，Depth Anything V2 Small）：8 位近度 PNG（工程缓存「深度图」里，有缓存）；没下载模型返回 ok:false */
  depthMap: (request: DepthMapRequest) => Promise<DepthMapResult>
  /** AI 节拍检测（Beat This!，随包模型，CPU）：拍点、强拍、速度（工程缓存「节拍」里，有缓存）；算不了返回 ok:false，调用方退回 DSP 检测 */
  beatTrack: (request: BeatTrackRequest) => Promise<BeatTrackResult>
  /** 人脸检测（YuNet，随包带的模型）：图片里的人脸框（图片坐标 0–1），make_reel_scene 的排版检查用（字不能压脸） */
  detectFaces: (path: string) => Promise<FaceDetectResult>
  /** 人脸检测模型（YuNet onnx）的字节：渲染进程 OpenCV Worker 做视频人脸跟踪用；找不到模型返回 null */
  faceModel: () => Promise<Uint8Array | null>
  trackVideoEyes: (req: EyeTrackRequest) => Promise<Float32Array>
  onEyeProgress: (listener: (p: EyeTrackProgress) => void) => () => void
  /** 随包实拍纹理（resources/mg/textures，ambientCG CC0）的目录和文件名：卡片式口播的纹理底；找不到目录 dir 为 null */
  bundledTextures: () => Promise<{ dir: string | null; files: string[]; planets?: string | null; xiaoju?: string | null }>
  /**
   * 生成/复用一批素材的预览代理（低分辨率副本）。已有代理会直接复用，所以打开
   * 旧工程时这个调用很便宜。导出不受影响：导出链路读的始终是原始文件。
   */
  ensureProxies: (request: ProxyRequest) => Promise<ProxyResult>
  onProxyProgress: (listener: (progress: ProxyProgress) => void) => () => void
  /** 叫停还在排队的代理任务（改设置 / 关工程时用）。 */
  cancelProxies: () => Promise<boolean>
  getProxyStats: () => Promise<ProxyStats>
  /** 清空代理缓存，返回删除数量。 */
  clearProxyCache: () => Promise<number>
  getWaveform: (filePath: string, buckets?: number) => Promise<number[]>
  /**
   * 带 RMS 的完整波形，绘制用。
   *
   * 和 `getWaveform` 共用主进程那份缓存，所以两个都调不会多解码一次。
   * 时间域是整条素材，按片段 in/out 切片是调用方的事，见 shared/waveform.ts 的说明。
   */
  pauseWave: (path: string, from: number, to: number) => Promise<PauseWave>
  pauseSamples: (path: string, from: number, to: number) => Promise<PauseSamples>
  getWaveformDetail: (filePath: string, buckets?: number) => Promise<WaveformData>
  getLipBands: (filePath: string, block: number) => Promise<number[]>
  lipStudio: (request:import('../shared/speakerStudio').StudioRequest) => Promise<import('../shared/speakerStudio').StudioResult>
  readLiveLip: (request: import('../../../../packages/preview-engine/src/lipData').LipRequest) => Promise<import('../../../../packages/preview-engine/src/lipData').LipReply>
  /**
   * 取片段缩略图用的雪碧图（一张网格图 + 取格所需的元信息）。
   * 主进程会落盘缓存，重开工程不会重抽。见 shared/filmstrip.ts。
   */
  getFilmstripSheet: (request: FilmstripSheetRequest) => Promise<FilmstripSheetResult>
  douyinReferenceDir: (pick?: boolean) => Promise<string>
  recentDouyinReferences: () => Promise<DouyinReference[]>
  douyinProfile: (link: string, interactive: boolean) => Promise<DouyinProfileResult>
  onDouyinProfile: (listener: (progress: DouyinProfileProgress) => void) => () => void
  existingDouyinReferences: (directory: string, ids: string[]) => Promise<DouyinReference[]>
  douyinDownload: (request: DouyinDownloadRequest) => Promise<DouyinDownloadResult>
  cancelDouyinDownload: () => Promise<void>
  onDouyinDownload: (listener: (progress: DouyinDownloadProgress) => void) => () => void
  /** 联网搜素材（图片 / 视频 / 新闻），各源并行，见 main/webMedia.ts */
  webMediaSearch: (request: WebMediaSearchRequest) => Promise<WebMediaSearchResult>
  /** 下载候选 / 直链 / 平台视频（可只下一段），或给网页截图、取文章头图 */
  webMediaFetch: (request: WebMediaFetchRequest) => Promise<WebMediaFetchResult>
  /** 看一条视频的时间轴：章节 + 带时间的预览帧（挑 fromSec / toSec 用） */
  webMediaInspect: (request: WebMediaInspectRequest) => Promise<WebMediaInspectResult>
  /** 按频道 / 博主找素材：频道里搜、列最新 / 最热投稿、按题材找频道（YouTube / B 站），见 main/webChannel.ts */
  webMediaBrowseChannel: (request: WebChannelRequest) => Promise<WebChannelResult>
  webMediaStatus: () => Promise<WebMediaStatus>
  /** 读素材文件旁的出处旁注（`<文件>.source.json`），键是传进去的路径；没有旁注的不在结果里 */
  webMediaSources: (paths: string[]) => Promise<Record<string, WebMediaSourceNote>>
  /** 视频素材画面体检：片尾推荐 / 黑场 / 空白画面 / YouTube 字幕，能用的是哪一段 */
  webMediaCheckFootage: (path: string) => Promise<WebFootageCheck>
  /** 时间线上的老素材去台标 / 水印 / 字带：处理过的副本写在原文件旁边（分辨率不变），见 main/footageOverlay.ts */
  webMediaCleanFootage: (request: WebFootageCleanRequest) => Promise<WebFootageCleanResult>
  webMediaGetSettings: () => Promise<WebMediaSettings>
  webMediaSetSettings: (patch: Partial<WebMediaSettings>) => Promise<WebMediaSettings>
  /** 从 yt-dlp 官方 GitHub 发布页下载到软件工具目录 */
  webMediaInstallYtDlp: () => Promise<{ ok: boolean; message: string; version?: string }>
  /** 写稿查资料：百科 / 学术文献 / 新闻（都是不要 key 的公开接口），见 main/research.ts */
  researchSearch: (request: ResearchRequest) => Promise<ResearchResult>
  /** 读一篇网页的正文（隐藏窗口跑一遍页面再取 innerText，去掉导航和广告） */
  researchArticle: (request: ArticleRequest) => Promise<ArticleResult>
  /** GitHub 项目推荐：仓库资料（星标、协议、README…）和录网页（分屏截图 + 元素位置），见 main/repoTour.ts */
  repoTourInfo: (request: RepoInfoRequest) => Promise<RepoInfoResult>
  repoTourCapture: (request: TourPageRequest) => Promise<TourPageResult>
  /** 用户另给的示例（视频 / GIF / 图片地址下载转码，网页录首屏几秒） */
  repoTourExample: (request: TourExampleRequest) => Promise<TourExampleResult>
  /** 同题材博主的视频 + 播放 / 点赞数 + 简介 / 章节 / 字幕（只作参考，不照搬） */
  researchReferenceVideos: (request: ReferenceVideoRequest) => Promise<ReferenceVideoResult>
  /** 把一条视频当资料读：元数据 + 字幕；没字幕时下好前几分钟音频（渲染进程再交给转写引擎），见 main/videoSource.ts */
  researchVideo: (request: VideoSourceRequest) => Promise<VideoSourceResult>
  /** 联网找真实录音的音效（Openverse / 维基共享资源，CC 授权），见 main/webSfx.ts */
  webSfxSearch: (request: WebSfxSearchRequest) => Promise<WebSfxSearchResult>
  /** 下载一条搜到的音效（旁边写出处旁注） */
  webSfxFetch: (request: WebSfxFetchRequest) => Promise<WebSfxFetchResult>
  generateImage: (request: CanvasImageRequest) => Promise<CanvasImageResult>
  /** 取消一次出图（用 generateImage 时传的 requestId） */
  cancelGenerateImage: (requestId: string) => Promise<boolean>
  /** 订阅出图进度，返回取消订阅函数 */
  onCanvasImageProgress: (listener: (progress: CanvasImageProgress) => void) => () => void
  /** 云端生视频（万相 / HappyHorse / Seedance / MiniMax H3 / 海螺）：从提交跑到下载完，成片在工程缓存「AI视频」 */
  generateVideo: (request: VideoGenRequest) => Promise<VideoGenResult>
  /** 接着取一个已经创建过的生视频任务（只轮询 + 下载，不重复提交） */
  resumeVideo: (request: VideoGenResumeRequest) => Promise<VideoGenResult>
  /** 取消一次生视频（停止轮询；豆包排队中的任务会真的取消） */
  cancelVideo: (requestId: string) => Promise<boolean>
  /** 订阅生视频进度 */
  onVideoProgress: (listener: (progress: VideoGenProgress) => void) => () => void
  /** 云端配乐（MiniMax music-3.0 / 2.6 / 翻唱、千问 Fun-Music）：同步等整首歌，成品在工程缓存「AI音乐」 */
  generateCloudMusic: (request: CloudMusicRequest) => Promise<CloudMusicResult>
  /** MiniMax 歌词生成（配乐窗口的「AI 写词」） */
  generateCloudLyrics: (request: CloudLyricsRequest) => Promise<CloudLyricsResult>
  transformImage: (request: ImageTransformRequest) => Promise<ImageTransformResult>
  /** 把画好的蒙版 PNG 字节落成文件，返回路径（局部重绘要用） */
  writeMaskPng: (bytes: Uint8Array) => Promise<ImageTransformResult>
  /** 列出风格资产目录里的 LoRA / IP-Adapter / CLIP Vision / ControlNet（LoRA、风格节点要用） */
  listSdStyleAssets: () => Promise<SdStyleAssets>
  /** 提取构图控制图（线稿 / 软边缘 / 线框），纯 ffmpeg 滤镜，不需要模型 */
  preprocessImage: (request: ImagePreprocessRequest) => Promise<ImageTransformResult>
  generateMusic: (request: YueMusicRequest) => Promise<YueMusicResult>
  /**
   * AI 音效生成（Stable Audio SFX / ControlFoley / MiDashengLM-Gen）。
   * 参数键按模型家族翻译，映射表在 shared/sfxAudio.ts。
   */
  generateSfx: (request: SfxGenerateRequest) => Promise<SfxGenerateResult>
  /** 歌词强制对齐：分离人声 → 转 16k → align，返回可直接用的 LRC */
  alignLyrics: (request: LyricAlignRequest) => Promise<LyricAlignResult>
  /** 把分镜图另存进故事板持久目录（出图产物在临时目录，会被清理） */
  keepStoryboardImage: (path: string) => Promise<{ ok: boolean; path: string; message: string }>
  /** 删掉一张已持久化的分镜图，只允许删故事板目录内的文件 */
  dropStoryboardImage: (path: string) => Promise<{ ok: boolean; message: string }>
  /** 把 AI 生成产物另存进持久目录再入库，避免临时目录清理后工程里全是失效素材 */
  keepGeneratedAsset: (path: string) => Promise<{ ok: boolean; path: string; message: string }>
  /**
   * 把渲染进程合成好的音频字节落成 wav，同名复用。
   * category：sfxRender（音效，默认）/ pianoRoll（钢琴卷帘渲染的曲子）/ audioProcess（配乐适配这类音频处理产物）
   */
  writeGeneratedAudio: (
    name: string,
    bytes: Uint8Array,
    category?: 'sfxRender' | 'pianoRoll' | 'audioProcess'
  ) => Promise<{ ok: boolean; path: string; message: string; reused: boolean }>
  /** 时间线工具栏「旁白」录好的 wav 写进资产目录「旁白录音」，重名自动加序号，返回落盘路径 */
  narrationSave: (stem: string, bytes: Uint8Array) => Promise<{ ok: boolean; path: string; message: string }>
  /** 资产目录「音色库」里的 SoundFont 清单 */
  soundfontList: () => Promise<SoundFontFile[]>
  /** 弹文件框选 sf2 / sf3，复制进资产目录「音色库」 */
  soundfontImport: () => Promise<SoundFontImportResult>
  /** 免费可商用音色库清单（许可、体积、下没下过） */
  soundfontCatalog: () => Promise<SoundFontCatalogStatus[]>
  /** 下载清单里的一个音色库到资产目录「音色库」（连同许可说明） */
  soundfontDownload: (id: string) => Promise<SoundFontDownloadResult>
  onSoundFontDownload: (listener: (progress: SoundFontDownloadProgress) => void) => () => void
  /** 资产目录「音色库」有变化（任一窗口下载 / 导入完成）：各窗口重新拉清单 */
  onSoundFontChanged: (listener: () => void) => () => void
  /** 钢琴卷帘：弹文件框选 .mid，主进程读出字节（限 16MB） */
  pianoRollOpenMidi: () => Promise<MidiOpenResult>
  /** 钢琴卷帘：弹保存框，把 .mid 写到用户选的位置 */
  pianoRollSaveMidi: (request: MidiSaveRequest) => Promise<MidiSaveResult>
  /** 文章 / 故事 → 结构化分镜（两步 LLM：抽角色场景 → 切镜头） */
  breakdownStory: (request: StoryBreakdownRequest) => Promise<StoryBreakdownResult>
  /** 拆解进度（分块串行跑，长文要让人看到进展） */
  onStoryBreakdownProgress: (listener: (progress: StoryBreakdownProgress) => void) => () => void
  audioRun: (request: AudioCppRequest) => Promise<AudioCppResult>
  /** MCP 接口（外部 IDE 的 Agent 控制本软件）：当前状态，含访问令牌（只有主窗口拿得到） */
  mcpStatus: () => Promise<McpStatus>
  /** 改开关 / 端口 / 工具清单模式，服务按新设置启停 */
  mcpSave: (patch: McpSettingsPatch) => Promise<McpStatus>
  /** 换一个访问令牌（旧令牌立即失效，IDE 里的配置要跟着改） */
  mcpRegenerateToken: () => Promise<McpStatus>
  /** 服务状态变了（启动 / 停止 / 调用进出）；推过来的这份不带令牌 */
  onEditorPanel: (listener: (connected: boolean) => void) => () => void
  stopEditorPanel: () => void
  onMcpStatus: (listener: (status: McpStatus) => void) => () => void
  /** 主进程转来的工具调用（renderer/lib/mcpBridge.ts 执行） */
  onMcpCall: (listener: (request: McpCallRequest) => void) => () => void
  /** 客户端取消了某次调用 */
  onMcpCancel: (listener: (payload: { requestId: string }) => void) => () => void
  /** 回报一次工具调用的结果 */
  mcpReply: (reply: McpCallReply) => void
  /** 回报执行中的进度（状态栏文字、导出帧数） */
  mcpProgress: (progress: McpProgress) => void
  /** 执行桥装好了（页面每次加载都发一次） */
  mcpBridgeReady: () => void
  /** 把这条 MCP 用 ccswitch:// 深链交给 CC Switch 导入（链接在主进程拼，令牌不经过渲染进程） */
  mcpOpenCcSwitch: () => Promise<{ ok: boolean; message: string }>
  /** 「让你的 AI 工具自己接入」：安装目录、kb-agent 命令、AGENTS.md 在哪、复制给 AI 工具的那段话（见 main/agentCli.ts） */
  mcpAgentInstallInfo: () => Promise<{ installDir: string; cli: string; agentsMd: string; agentsMdExists: boolean; packaged: boolean; prompt: string }>
  mcpOpenAgentsMd: () => Promise<{ ok: boolean; message: string }>
  /** 给豆包电脑版装「剪辑高手9527」技能（写进豆包工作模式的用户技能目录；连接器要用户在豆包里建） */
  mcpInstallDoubaoSkill: () => Promise<{ ok: boolean; message: string }>
  /** 把 kb-clip-open（命令行方式，不含令牌）合并进 Kimi Code / MiMo Code 的配置文件；改之前备份原文件 */
  mcpWriteClientConfig: (target: McpConfigTarget) => Promise<McpWriteConfigResult>
  /** 通用的「剪辑高手9527」技能打成 zip 放进下载文件夹（并在资源管理器里选中）；本机装了千问办公 / Kimi Code 的顺手装进去 */
  mcpExportSkill: () => Promise<McpExportSkillResult>
  /**
   * 第三方插件（见 main/pluginFiles.ts）。
   * 安装分两步：pluginsInspect 选文件、解到暂存目录并校验，返回清单和警告给界面确认；
   * 用户点「安装」再 pluginsInstall(stagingId)，点「取消」就 pluginsCancelInstall。
   */
  pluginsList: () => Promise<PluginListResult>
  /** 读插件里的一个文件（着色器 / LUT / 文档）。key 是列表里的 PluginEntry.key */
  pluginsReadFile: (key: string, rel: string) => Promise<{ ok: boolean; message: string; text?: string }>
  pluginsInspect: () => Promise<PluginInspectResult>
  /** 拖进来的插件包（路径来自 pathFromFile） */
  pluginsInspectPath: (path: string) => Promise<PluginInspectResult>
  pluginsInstall: (stagingId: string) => Promise<PluginActionResult>
  pluginsCancelInstall: (stagingId: string) => Promise<PluginActionResult>
  pluginsUninstall: (id: string) => Promise<PluginActionResult>
  pluginsSetEnabled: (id: string, enabled: boolean) => Promise<PluginActionResult>
  /** 主进程弹选文件夹对话框 */
  pluginsAddDev: () => Promise<PluginActionResult>
  pluginsRemoveDev: (dir: string) => Promise<PluginActionResult>
  pluginsOpenDir: () => Promise<PluginActionResult>
  /** 插件装了 / 卸了 / 开关了 / 开发目录里的文件改了 */
  onPluginsChanged: (listener: (payload: { reason: string }) => void) => () => void
  /** 插件管理器里的选择：命令开不开放给 AI、插件常驻、技能启用（见 PluginPrefs） */
  pluginsSetPref: (kind: PluginPrefKind, key: string, value: boolean | null) => Promise<PluginActionResult>
  /**
   * 脚本插件的主进程服务（见 main/pluginHost.ts）。pluginId 由渲染进程的插件宿主传，
   * 权限和白名单在主进程按清单重新查。
   */
  pluginsStorageGet: (pluginId: string, key: string) => Promise<{ ok: boolean; message: string; value?: unknown }>
  pluginsStorageSet: (pluginId: string, key: string, value: unknown) => Promise<PluginActionResult>
  pluginsSecretGet: (pluginId: string, key: string) => Promise<{ ok: boolean; message: string; value?: string | null }>
  pluginsSecretSet: (pluginId: string, key: string, value: string | null) => Promise<PluginActionResult>
  pluginsNetFetch: (pluginId: string, request: PluginNetRequest) => Promise<PluginNetResult>
  pluginsOpenFile: (pluginId: string, options: { title?: string; filters?: PluginFileFilter[] }) => Promise<PluginOpenFileResult>
  pluginsSaveFile: (
    pluginId: string,
    data: string | ArrayBuffer | Uint8Array,
    options: { defaultName: string; title?: string; filters?: PluginFileFilter[] }
  ) => Promise<PluginActionResult & { canceled?: boolean }>
  /** 插件命令开放给 MCP 的工具清单（整批替换） */
  pluginsSetAiTools: (list: PluginAiToolsPush) => Promise<PluginActionResult>
  pluginsCheckUpdates: () => Promise<PluginActionResult>
  /** 打开 updateUrl 查到的下载页（https，系统浏览器） */
  pluginsOpenUpdate: (pluginId: string) => Promise<PluginActionResult>
}

const api: DesktopApi = {
  programUpdate: {
    command: action => ipcRenderer.invoke('program-update:command', action),
    subscribe: listener => {
      const receive = (_event: Electron.IpcRendererEvent, state: ProgramUpdate): void => listener(state)
      ipcRenderer.on('program-update:state', receive)
      return () => { ipcRenderer.removeListener('program-update:state', receive) }
    }
  },
  isPackaged: process.argv.includes('--kb-packaged=1'),
  toMediaUrl: (filePath) => {
    if (!filePath) {
      // 空路径会拼出一个必然 404 的 URL，表现为「预览黑屏」但没人知道是路径丢了
      preloadLog('warn', 'toMediaUrl', '传入了空路径，生成的媒体 URL 必然 404')
      return 'kb-media://local/media?p='
    }
    return `kb-media://local/media?p=${encodeURIComponent(filePath)}`
  },
  pathFromFile: (file) => {
    try {
      const path = webUtils.getPathForFile(file)
      if (!path) {
        // 从浏览器 File 拿不到真实路径（例如来自剪贴板的虚拟文件），拖入会静默失败
        preloadLog('warn', 'pathFromFile', '拿不到文件真实路径，拖入会失败', {
          name: file?.name,
          size: file?.size,
          type: file?.type
        })
      }
      return path
    } catch (error) {
      preloadLog('error', 'pathFromFile', '读取文件路径抛异常', {
        name: file?.name,
        detail: error instanceof Error ? error.message : String(error)
      })
      return ''
    }
  },
  getGpuStatus: () => invokeLogged('gpu:status'),
  importMedia: (fps) => invokeLogged('media:import', fps),
  importMediaFolder: (fps) => invokeLogged('media:import-folder', fps),
  importMediaPaths: (filePaths, fps) => invokeLogged('media:import-paths', filePaths, fps),
  saveProjectAs: (project, suggestedPath) => invokeLogged('project:save-as', project, suggestedPath),
  saveProjectTo: (project, path) => invokeLogged('project:save-to', project, path),
  openProject: () => invokeLogged('project:open'),
  openProjectPath: (path) => invokeLogged('project:open-path', path),
  listRecentProjects: () => invokeLogged('project:recent-list'),
  forgetRecentProject: (path) => invokeLogged('project:recent-forget', path),
  clearRecentProjects: () => invokeLogged('project:recent-clear'),
  recentProjectThumb: (path) => invokeLogged('project:recent-thumb', path),
  autosaveProject: (project, originPath) => invokeLogged('project:autosave', project, originPath),
  listAutosaves: () => invokeLogged('project:autosave-list'),
  dropAutosave: (path) => invokeLogged('project:autosave-drop', path),
  relinkFromFolder: (project, folder) => invokeLogged('project:relink-folder', project, folder),
  listMissingAssets: (project) => invokeLogged('project:missing-assets', project),
  setProjectDirty: (state) => invokeLogged('project:set-dirty', state),
  revealProjectFile: (path) => invokeLogged('project:reveal', path),
  confirmDialog: (options) => invokeLogged('dialog:confirm', options),
  /**
   * 主进程要关窗口、但工程还没保存时会推这条信号。
   * 渲染进程必须在保存结束后（成功或失败）都回一次 reportCloseSave，
   * 否则主进程会挂在 60 秒的兜底超时上，窗口看起来「点了×没反应」。
   */
  onSaveBeforeClose: (listener) => subscribe<void>(SAVE_BEFORE_CLOSE_CHANNEL, () => listener()),
  reportCloseSave: (ok) => {
    try {
      ipcRenderer.send(CLOSE_SAVE_DONE_CHANNEL, ok)
    } catch (error) {
      preloadLog('error', CLOSE_SAVE_DONE_CHANNEL, '回报关闭前保存结果失败', {
        detail: error instanceof Error ? error.message : String(error)
      })
    }
  },
  exportProject: (payload) => invokeLogged('export:render', payload),
  exportDirInfo: () => invokeLogged('export:dirInfo'),
  exportPickDir: () => invokeLogged('export:pickDir'),
  exportResetDir: () => invokeLogged('export:resetDir'),
  exportOpenDir: () => invokeLogged('export:openDir'),
  exportTargets: (request) => invokeLogged('export:targets', request),
  prepareManualUpload: request => invokeLogged('export:manualUpload', request),
  compositeExportBegin: (payload) => invokeLogged('export:composite-begin', payload),
  compositeExportFrame: (jobId, frame) => invokeLogged('export:composite-frame', jobId, frame),
  compositeFramePipeOpen: (jobId, path, frameBytes) => framePipeOpen(jobId, path, frameBytes),
  compositeFramePipeWrite: (jobId, frame) => framePipeWrite(jobId, frame),
  compositeFramePipeCanReadCanvas: (jobId, canvas) => framePipeCanReadCanvas(jobId, canvas),
  compositeFramePipeWriteCanvas: (jobId, canvas) => framePipeWriteCanvas(jobId, canvas),
  compositeFramePipeClose: (jobId) => framePipeClose(jobId),
  compositeExportFinish: (jobId, framesSent) => invokeLogged('export:composite-finish', jobId, framesSent),
  compositeExportCancel: (jobId) => invokeLogged('export:composite-cancel', jobId),
  listExportCodecs: () => invokeLogged('export:codecs'),
  appendLog: (line) => {
    try {
      ipcRenderer.send('log:append', line)
    } catch (error) {
      // 这是日志通道本身，绝不能抛出去打断调用方
      console.error('[kb:preload:appendLog] 转发日志失败', error)
    }
  },
  openLogFolder: () => invokeLogged('log:open'),
  openLicenses: () => invokeLogged('app:openLicenses'),
  getMainDiagnostics: () => invokeLogged('log:mainDiagnostics'),
  flushLog: () => invokeLogged('log:flush'),
  getBridgeStats: () => ({
    calls: Object.fromEntries(callCount),
    failures: Object.fromEntries(failCount)
  }),
  getApiSettings: () => invokeLogged('apiSettings:get'),
  saveApiSettings: (settings) => invokeLogged('apiSettings:save', settings),
  onApiSettingsChanged: (listener) => subscribe('apiSettings:changed', () => listener()),
  listMotionDocs: () => invokeLogged('motionDocs:list'),
  saveMotionDoc: (id, json, options) => invokeLogged('motionDocs:save', id, json, options),
  deleteMotionDoc: (id) => invokeLogged('motionDocs:delete', id),
  motionDocToAsset: (id) => invokeLogged('motionDocs:toAsset', id),
  listAnimDocs: () => invokeLogged('animDocs:list'),
  saveAnimDoc: (id, json, options) => invokeLogged('animDocs:save', id, json, options),
  deleteAnimDoc: (id) => invokeLogged('animDocs:delete', id),
  animDocToAsset: (id) => invokeLogged('animDocs:toAsset', id),
  hanziStrokesSync: (chars) => {
    try {
      const result = ipcRenderer.sendSync('hanzi:strokes', chars) as Record<string, { strokes: string[]; medians: number[][][] } | null> | null
      return result && typeof result === 'object' ? result : {}
    } catch (error) {
      preloadLog('warn', 'hanzi:strokes', '读取汉字笔画数据失败', { detail: error instanceof Error ? error.message : String(error) })
      return {}
    }
  },
  motionDocsDir: () => invokeLogged('motionDocs:dir'),
  listSkillFiles: () => invokeLogged('skills:list'),
  saveSkillFile: (request) => invokeLogged('skills:save', request),
  deleteSkillFile: (slug) => invokeLogged('skills:delete', slug),
  importSkills: (kind) => invokeLogged('skills:import', kind),
  exportSkill: (slug) => invokeLogged('skills:export', slug),
  openSkillsDir: () => invokeLogged('skills:openDir'),
  saveTextFile: (request) => invokeLogged('dialog:saveText', request),
  storageSetProject: (dir, options) => invokeLogged('storage:setProject', dir, options),
  firstProjectPath: (name) => invokeLogged('storage:firstProjectPath', name),
  storageInfo: () => invokeLogged('storage:info'),
  storageClear: (scope, id) => invokeLogged('storage:clear', scope, id),
  storageOpen: (scope, id) => invokeLogged('storage:open', scope, id),
  storageSaveAsset: (request) => invokeLogged('storage:saveAsset', request),
  storageWriteFile: (request) => invokeLogged('storage:writeFile', request),
  storageSetAssetRoot: (dir, copyExisting) => invokeLogged('storage:setAssetRoot', dir, copyExisting),
  storageSetCacheRoot: (dir, moveExisting) => invokeLogged('storage:setCacheRoot', dir, moveExisting),
  splitMediaStreams: (request) => invokeLogged('media:splitStreams', request),
  probeVisualChange: (request) => invokeLogged('media:visualChange', request),
  aiEvalReadJson: (path) => invokeLogged('aiEval:readJson', path),
  aiEvalWriteJson: (path, data) => invokeLogged('aiEval:writeJson', path, data),
  aiEvalProbe: (path) => invokeLogged('aiEval:probe', path),
  aiEvalNewRunDir: () => invokeLogged('aiEval:newRunDir'),
  aiEvalLogo: (request) => invokeLogged('aiEval:logo', request),
  aiEvalFrame: (request) => invokeLogged('aiEval:frame', request),
  aiEvalSolid: (request) => invokeLogged('aiEval:solid', request),
  aiEvalTimelapse: (request) => invokeLogged('aiEval:timelapse', request),
  aiEvalRunOne: (request) => invokeLogged('aiEval:runOne', request),
  aiEvalExtend: (request) => invokeLogged('aiEval:extend', request),
  aiEvalLeaderboard: (request) => invokeLogged('aiEval:leaderboard', request),
  aiEvalModelCard: (request) => invokeLogged('aiEval:modelCard', request),
  aiEvalMux: (request) => invokeLogged('aiEval:mux', request),
  aiEvalCancel: () => invokeLogged('aiEval:cancel'),
  aiEvalStopShortcut: (on) => invokeLogged('aiEval:stopShortcut', on),
  aiEvalArmLoopback: () => invokeLogged('aiEval:armLoopback'),
  aiEvalSaveAudio: (path, bytes) => invokeLogged('aiEval:saveAudio', path, bytes),
  aiEvalMuxRecAudio: (request) => invokeLogged('aiEval:muxRecAudio', request),
  aiEvalPreflight: (request) => invokeLogged('aiEval:preflight', request),
  onAiEvalProgress: (listener) => subscribe('aiEval:progress', listener),
  aiEvalDoubaoModels: (options) => invokeLogged('aiEval:doubaoModels', options),
  desktopControl: (request) => invokeLogged('desktop:control', request),
  storageMigrateLegacyCache: () => invokeLogged('storage:migrateLegacyCache'),
  relaunchApp: () => invokeLogged('app:relaunch'),
  tutorialPrepare: (source) => invokeLogged('tutorial:prepare', source),
  tutorialBegin: (stem) => invokeLogged('tutorial:begin', stem),
  tutorialChunk: (id, data) => invokeLogged('tutorial:chunk', id, data),
  tutorialFinish: (id) => invokeLogged('tutorial:finish', id),
  tutorialCancelFile: (id) => invokeLogged('tutorial:cancelFile', id),
  tutorialToMp4: (path, fps, cuts) => invokeLogged('tutorial:toMp4', path, fps, cuts),
  tutorialStatus: (state) => invokeLogged('tutorial:status', state),
  tutorialEnd: () => invokeLogged('tutorial:end'),
  onTutorialCursor: (listener) => subscribe('tutorial:cursor', listener),
  onTutorialCommand: (listener) => subscribe('tutorial:command', listener),
  storageExists: (paths) => invokeLogged('storage:exists', paths),
  storageClassify: (paths) => invokeLogged('storage:classify', paths),
  learnExtract: (request) => invokeLogged('learn:extract', request),
  learnReadFrames: (request) => invokeLogged('learn:read', request),
  learnCancel: (sessionId) => invokeLogged('learn:cancel', sessionId),
  mgSceneSave: (request) => invokeLogged('mgScene:save', request),
  mgSceneRead: (id) => invokeLogged('mgScene:read', id),
  mgSceneList: () => invokeLogged('mgScene:list'),
  mgSceneDelete: (id) => invokeLogged('mgScene:delete', id),
  mgSceneObjects: (request) => invokeLogged('mgScene:objects', request),
  mgSceneFrames: (request) => invokeLogged('mgScene:frames', request),
  mgSceneRender: (request) => invokeLogged('mgScene:render', request),
  mgSceneCancel: (id) => invokeLogged('mgScene:cancel', id),
  mgSceneAttachAudio: (request) => invokeLogged('mgScene:attachAudio', request),
  mgSceneExample: (name) => invokeLogged('mgScene:example', name),
  mgStyleAudio: (name) => invokeLogged('mgScene:styleAudio', name),
  mgIconSearch: (query, limit) => invokeLogged('mgScene:iconSearch', query, limit),
  mgKitDoc: (name) => invokeLogged('mgScene:kitDoc', name),
  mgStudio: (req) => invokeLogged('mgScene:studio', req),
  mgDataList: () => invokeLogged('mgData:list'),
  mgDataInstall: (request) => invokeLogged('mgData:install', request),
  onMgDataProgress: (listener) => subscribe('mgData:progress', listener),
  onMgSceneProgress: (listener) => subscribe('mgScene:progress', listener),
  extractFrameSequence: (request) => invokeLogged('frameSeq:extract', request),
  readFrameBatch: (request) => invokeLogged('frameSeq:read', request),
  clearFrameSequence: (assetId) => invokeLogged('frameSeq:clear', assetId),
  testApiProvider: (id, draft) => invokeLogged('apiSettings:test', id, draft),
  localModelInventory: () => invokeLogged('apiSettings:localInventory'),
  listApiModels: (id, draft) => invokeLogged('apiSettings:listModels', id, draft),
  downloadLocalModel: (id, modelId, draft) => invokeLogged('apiSettings:downloadModel', id, modelId, draft),
  onLocalModelDownload: (listener) => subscribe('apiSettings:downloadProgress', listener),
  engineList: () => invokeLogged('engines:list'),
  engineDiskFree: () => invokeLogged('engines:diskFree'),
  engineDownload: (id) => invokeLogged('engines:download', id),
  onEngineDownload: (listener) => subscribe('engines:downloadProgress', listener),
  listFontPacks: () => invokeLogged('fonts:list'),
  installedFontFiles: () => invokeLogged('fonts:installed'),
  downloadFontPack: (packId) => invokeLogged('fonts:download', packId),
  removeFontPack: (packId) => invokeLogged('fonts:remove', packId),
  fontsDir: () => invokeLogged('fonts:dir'),
  onFontDownload: (listener) => subscribe('fonts:progress', listener),
  externalAssetsList: (tab) => invokeLogged('externalAssets:list', tab),
  externalAssetsOpenDir: (tab) => invokeLogged('externalAssets:openDir', tab),
  externalAssetsReveal: (path) => invokeLogged('externalAssets:reveal', path),
  onExternalSfxChanged: (listener) => subscribe<void>(EXTERNAL_SFX_CHANGED_CHANNEL, () => listener()),
  freeSfxList: () => invokeLogged('freeSfx:list'),
  freeMusicList: () => invokeLogged('freeMusic:list'),
  freeMusicOpenDir: () => invokeLogged('freeMusic:openDir'),
  freeMusicReveal: (path) => invokeLogged('freeMusic:reveal', path),
  freeMusicPickDir: () => invokeLogged('freeMusic:pickDir'),
  freeMusicResetDir: () => invokeLogged('freeMusic:resetDir'),
  freeMusicOpenUnpackDir: () => invokeLogged('freeMusic:openUnpackDir'),
  freeSfxOpenDir: () => invokeLogged('freeSfx:openDir'),
  freeSfxReveal: (path) => invokeLogged('freeSfx:reveal', path),
  freeSfxPickDir: () => invokeLogged('freeSfx:pickDir'),
  freeSfxResetDir: () => invokeLogged('freeSfx:resetDir'),
  freeSfxOpenUnpackDir: () => invokeLogged('freeSfx:openUnpackDir'),
  sfxTagsWrite: (req) => invokeLogged('sfxTags:write', req),
  audioModelsStatus: () => invokeLogged('audioModels:status'),
  audioModelsDownload: (which) => invokeLogged('audioModels:download', which),
  onAudioModelsDownloadProgress: (listener) => subscribe('audioModels:downloadProgress', listener),
  clapIndex: (paths) => invokeLogged('clap:index', paths),
  onClapIndexProgress: (listener) => subscribe('clap:indexProgress', listener),
  clapSearch: (req) => invokeLogged('clap:search', req),
  clapClassify: (paths) => invokeLogged('clap:classify', paths),
  captionRun: (req) => invokeLogged('caption:run', req),
  captionCancel: (jobId) => invokeLogged('caption:cancel', jobId),
  onCaptionProgress: (listener) => subscribe('caption:progress', listener),
  openExternal: (url) => invokeLogged('shell:open', url),
  pickPath: (options) => invokeLogged('dialog:pickPath', options),
  pickPaths: (options) => invokeLogged('dialog:pickPaths', options),
  coverPickSave: (request) => invokeLogged('cover:pick-save', request),
  coverWrite: (request) => invokeLogged('cover:write', request),
  templatesList: (kind) => invokeLogged('templates:list', kind),
  templatesSave: (request) => invokeLogged('templates:save', request),
  templatesLoad: (kind, id) => invokeLogged('templates:load', kind, id),
  templatesMaterialize: (request) => invokeLogged('templates:materialize', request),
  templatesRename: (kind, id, name) => invokeLogged('templates:rename', kind, id, name),
  templatesRemove: (kind, id) => invokeLogged('templates:remove', kind, id),
  templatesReveal: (kind, id) => invokeLogged('templates:reveal', kind, id),
  templatesExport: (request) => invokeLogged('templates:export', request),
  templatesImport: (kind) => invokeLogged('templates:import', kind),
  skillPreviewList: () => invokeLogged('skillPreview:list'),
  grantMediaFiles: (paths) => invokeLogged('media:grant', paths),
  connectionModels: (id) => invokeLogged(AGENT_MODELS_CHANNEL, id),
  configureAgents: (setup) => invokeLogged(AGENT_SETUP_CHANNEL, setup),
  agentChat: (request) => invokeLogged('agent:chat', request),
  agentChatStream: (request, onEvent) => {
    const streamId = request.streamId
    // 每个流单独挂一个监听并按 streamId 过滤：同时开两个会话时事件不会串台
    const listener = (_event: unknown, packet: AgentStreamPacket): void => {
      if (!packet || packet.streamId !== streamId) return
      try {
        onEvent(packet.event)
      } catch (error) {
        preloadLog('error', `event:${AGENT_STREAM_EVENT_CHANNEL}`, '流事件回调抛出异常', {
          streamId,
          eventType: packet.event?.type,
          detail: error instanceof Error ? `${error.name}: ${error.message}` : String(error)
        })
      }
    }
    ipcRenderer.on(AGENT_STREAM_EVENT_CHANNEL, listener)
    let released = false
    const release = (): void => {
      if (released) return
      released = true
      ipcRenderer.removeListener(AGENT_STREAM_EVENT_CHANNEL, listener)
    }
    const done = invokeLogged<AgentStreamResult>(AGENT_STREAM_CHANNEL, request).finally(release)
    return {
      done,
      abort: () => {
        // 先叫停主进程，再摘监听：否则最后那条 aborted 事件会丢，UI 一直停在「正在处理」
        void invokeLogged(AGENT_STREAM_ABORT_CHANNEL, streamId).catch(() => undefined)
      }
    }
  },
  inferenceSnapshot: () => invokeLogged('inference:snapshot'),
  cancelWaitingModel: (id) => invokeLogged('inference:cancel', id),
  onInferenceChanged: (listener) => subscribe('inference:changed', listener),
  transcribeAsset: (request) => invokeLogged('asr:transcribe', request),
  extractFrames: (request) => invokeLogged('asr:extractFrames', request),
  packVisionVideo: (request) => invokeLogged('vision:packVideo', request),
  packVisionAudio: (request) => invokeLogged('vision:packAudio', request),
  readDocument: (filePath, options) => invokeLogged('doc:read', filePath, options),
  readDocumentAttachment: (filePath) => invokeLogged('doc:readAttachment', filePath),
  captureEditorFrame: (crop) => ipcRenderer.invoke('asset:capture-editor-frame', crop),
  saveFrame: (request) => invokeLogged('asset:save-frame', request),
  onAsrProgress: (listener) => subscribe('asr:progress', listener),
  getWaveform: (filePath, buckets) => invokeLogged('asset:waveform', filePath, buckets),
  pauseWave: (path, from, to) => invokeLogged('pause:wave', path, from, to),
  pauseSamples: (path, from, to) => invokeLogged('pause:samples', path, from, to),
  getWaveformDetail: (filePath, buckets) => invokeLogged('asset:waveformDetail', filePath, buckets),
  getLipBands: (filePath, block) => invokeLogged('asset:lipBands', filePath, block),
  lipStudio: request => invokeLogged('asset:lipStudio', request),
  readLiveLip: request => invokeLogged('asset:liveLip', request),
  getFilmstripSheet: (request) => invokeLogged('asset:filmstripSheet', request),
  ttsGenerate: (request) => invokeLogged('tts:generate', request),
  ttsReady: (engineId) => invokeLogged('tts:ready', engineId),
  createVoice: (request) => invokeLogged('voice:create', request),
  deleteVoice: (request) => invokeLogged('voice:delete', request),
  listMinimaxVoices: () => invokeLogged('voice:listMinimax'),
  listBuiltinVoices: () => invokeLogged('voice:builtin'),
  saveReferenceVoice: (request) => invokeLogged('voice:saveRef', request),
  prepareVoiceClone: (request) => invokeLogged('voice:prepareClone', request),
  deleteReferenceVoice: (path) => invokeLogged('voice:deleteRef', path),
  ttsPreview: (request, cacheKey) => invokeLogged('tts:preview', request, cacheKey),
  effectPreviewSources: () => invokeLogged('effectPreview:sources'),
  effectImagePool: () => invokeLogged('effectPreview:pool'),
  transitionPreviewInfo: () => invokeLogged('transitionPreview:info'),
  transitionPreviewList: () => invokeLogged('transitionPreview:list'),
  transitionPreviewWrite: (id, bytes) => invokeLogged('transitionPreview:write', id, bytes),
  transitionPreviewClear: () => invokeLogged('transitionPreview:clear'),
  douyinReferenceDir: (pick = false) => invokeLogged('douyinDownload:directory', pick),
  recentDouyinReferences: () => invokeLogged('douyinDownload:recent'),
  douyinProfile: (link, interactive) => invokeLogged('douyinDownload:profile', link, interactive),
  onDouyinProfile: (listener) => subscribe('douyinDownload:profileProgress', listener),
  existingDouyinReferences: (directory, ids) => invokeLogged('douyinDownload:existing', directory, ids),
  douyinDownload: (request) => invokeLogged('douyinDownload:start', request),
  cancelDouyinDownload: () => invokeLogged('douyinDownload:cancel'),
  onDouyinDownload: (listener) => subscribe('douyinDownload:progress', listener),
  webMediaSearch: (request) => invokeLogged('webMedia:search', request),
  webMediaFetch: (request) => invokeLogged('webMedia:fetch', request),
  webMediaInspect: (request) => invokeLogged('webMedia:inspect', request),
  webMediaBrowseChannel: (request) => invokeLogged('webMedia:browseChannel', request),
  webMediaStatus: () => invokeLogged('webMedia:status'),
  webMediaSources: (paths) => invokeLogged('webMedia:sources', paths),
  webMediaCheckFootage: (path) => invokeLogged('webMedia:checkFootage', path),
  webMediaCleanFootage: (request) => invokeLogged('webMedia:cleanFootage', request),
  webMediaGetSettings: () => invokeLogged('webMedia:getSettings'),
  webMediaSetSettings: (patch) => invokeLogged('webMedia:setSettings', patch),
  researchSearch: (request) => invokeLogged('research:search', request),
  researchArticle: (request) => invokeLogged('research:article', request),
  repoTourInfo: (request) => invokeLogged('repoTour:info', request),
  repoTourCapture: (request) => invokeLogged('repoTour:capture', request),
  repoTourExample: (request) => invokeLogged('repoTour:example', request),
  researchReferenceVideos: (request) => invokeLogged('research:referenceVideos', request),
  researchVideo: (request) => invokeLogged('research:video', request),
  webSfxSearch: (request) => invokeLogged('webSfx:search', request),
  webSfxFetch: (request) => invokeLogged('webSfx:fetch', request),
  webMediaInstallYtDlp: () => invokeLogged('webMedia:installYtDlp'),
  generateImage: (request) => invokeLogged('canvas:generate', request),
  cancelGenerateImage: (requestId) => invokeLogged('canvas:generateCancel', requestId),
  onCanvasImageProgress: (listener) => subscribe('canvas:generateProgress', listener),
  generateVideo: (request) => invokeLogged('videoGen:generate', request),
  resumeVideo: (request) => invokeLogged('videoGen:resume', request),
  cancelVideo: (requestId) => invokeLogged('videoGen:cancel', requestId),
  onVideoProgress: (listener) => subscribe('videoGen:progress', listener),
  generateCloudMusic: (request) => invokeLogged('cloudMusic:generate', request),
  generateCloudLyrics: (request) => invokeLogged('cloudMusic:lyrics', request),
  transformImage: (request) => invokeLogged('canvas:transformImage', request),
  writeMaskPng: (bytes) => invokeLogged('canvas:writeMask', bytes),
  listSdStyleAssets: () => invokeLogged('canvas:listStyleAssets'),
  preprocessImage: (request) => invokeLogged('canvas:preprocessImage', request),
  generateMusic: (request) => invokeLogged('yue:generate', request),
  generateSfx: (request) => invokeLogged('sfx:generate', request),
  alignLyrics: (request) => invokeLogged('lyric:align', request),
  keepStoryboardImage: (path) => invokeLogged('storyboard:keepImage', path),
  dropStoryboardImage: (path) => invokeLogged('storyboard:dropImage', path),
  keepGeneratedAsset: (path) => invokeLogged('generated:keep', path),
  writeGeneratedAudio: (name, bytes, category) => invokeLogged('generated:writeAudio', name, bytes, category),
  narrationSave: (stem, bytes) => invokeLogged('narration:save', stem, bytes),
  soundfontList: () => invokeLogged('soundfont:list'),
  soundfontImport: () => invokeLogged('soundfont:import'),
  soundfontCatalog: () => invokeLogged('soundfont:catalog'),
  soundfontDownload: (id) => invokeLogged('soundfont:download', id),
  onSoundFontDownload: (listener) => subscribe('soundfont:downloadProgress', listener),
  onSoundFontChanged: (listener) => subscribe('soundfont:changed', () => listener()),
  pianoRollOpenMidi: () => invokeLogged('pianoRoll:openMidi'),
  pianoRollSaveMidi: (request) => invokeLogged('pianoRoll:saveMidi', request),
  breakdownStory: (request) => invokeLogged('storyboard:breakdown', request),
  onStoryBreakdownProgress: (listener) => subscribe('storyboard:breakdownProgress', listener),
  audioRun: (request) => invokeLogged('audio:run', request),
  applyMatting: (request) => invokeLogged('matting:apply', resolveMattingRequest(request, aiMattingPreferences())),
  cancelMatting: (jobId) => invokeLogged('matting:cancel', jobId),
  cutoutSticker: (path, method) => {
    const pref = aiMattingPreferences()
    return invokeLogged('media:cutoutSticker', path, method ?? pref.aiMethod, pref.algorithm)
  },
  cutoutCoverImage: (request) => {
    const pref = aiMattingPreferences()
    return invokeLogged('cover:cutout', { ...request, aiMethod: request.aiMethod ?? pref.aiMethod,
      algorithm: request.algorithm ?? pref.algorithm })
  },
  coverMaskSource: (request) => invokeLogged('cover:maskSource', request),
  coverMaskApply: (request) => invokeLogged('cover:maskApply', request),
  depthMap: (request) => invokeLogged('media:depthMap', request),
  beatTrack: (request) => invokeLogged('media:beatTrack', request),
  detectFaces: (path) => invokeLogged('media:detectFaces', path),
  faceModel: () => invokeLogged('media:faceModel'),
  trackVideoEyes: (req) => invokeLogged('media:trackEyes', req),
  onEyeProgress: (listener) => subscribe('media:eyeProgress', listener),
  bundledTextures: () => invokeLogged('media:bundledTextures'),
  onMattingProgress: (listener) => subscribe('matting:progress', listener),
  samStatus: () => invokeLogged('sam:status'),
  samDownload: () => invokeLogged('sam:download'),
  onSamDownloadProgress: (listener) => subscribe('sam:downloadProgress', listener),
  lipSyncStatus: () => invokeLogged('lipsync:status'),
  lipSyncSetup: (targets) => invokeLogged('lipsync:setup', targets),
  lipSyncSetupCancel: () => invokeLogged('lipsync:setupCancel'),
  onLipSyncSetupProgress: (listener) => subscribe('lipsync:setupProgress', listener),
  lipSyncDownload: () => invokeLogged('lipsync:download'),
  lipSyncDownloadCancel: () => invokeLogged('lipsync:downloadCancel'),
  onLipSyncDownloadProgress: (listener) => subscribe('lipsync:downloadProgress', listener),
  lipSyncRun: (request) => invokeLogged('lipsync:run', request),
  onLipSyncProgress: (listener) => subscribe('lipsync:progress', listener),
  lipSyncCancel: (jobId) => invokeLogged('lipsync:cancel', jobId),
  samSegment: (request) => invokeLogged('sam:segment', request),
  samPropose: (request) => invokeLogged('sam:propose', request),
  samTrack: (request) => invokeLogged('sam:track', { ...request, quality: request.quality ?? aiMattingPreferences().customQuality }),
  onSamTrackProgress: (listener) => subscribe('sam:trackProgress', listener),
  samCancel: (jobId) => invokeLogged('sam:cancel', jobId),
  colmapTrack: (request) => invokeLogged('camtrack:colmap', request),
  onColmapTrackProgress: (listener) => subscribe('camtrack:colmapProgress', listener),
  colmapCancel: (jobId) => invokeLogged('camtrack:colmapCancel', jobId),
  colmapEngineStatus: () => invokeLogged('camtrack:colmapEngine'),
  scene3dPickModel: () => invokeLogged('scene3d:pickModel'),
  scene3dGrantModel: (path) => invokeLogged('scene3d:grantModel', path),
  scene3dBlendToGlb: (path) => invokeLogged('scene3d:blendToGlb', path),
  iceCubeStatus: () => invokeLogged('icecube:status'),
  iceCubeSetConfig: (cfg) => invokeLogged('icecube:config', cfg),
  iceCubeInstall: (force) => invokeLogged('icecube:install', force === true),
  accountDesk: {
    enable: on => invokeLogged('accountDesk:enable', on),
    open: () => invokeLogged('accountDesk:open'),
    run: cmd => invokeLogged('accountDesk:run', cmd),
    exports: paths => invokeLogged('accountDesk:exports', paths),
    agent: args => invokeLogged('accountDesk:agent', args),
    pick: kind => invokeLogged('accountDesk:pick', kind),
    onChanged: fn => subscribe('accountDesk:changed', fn)
  },
  autoPublishEnable: on => invokeLogged('autoPublish:enable', on),
  autoPublishOpen: () => invokeLogged('autoPublish:open'),
  autoPublishState: () => invokeLogged('autoPublish:state'),
  autoPublishSave: (draft) => invokeLogged('autoPublish:save', draft),
  autoPublishRemove: (id) => invokeLogged('autoPublish:remove', id),
  autoPublishRetry: (id, platform) => invokeLogged('autoPublish:retry', id, platform ?? null),
  autoPublishCancel: () => invokeLogged('autoPublish:cancel'),
  autoPublishLogin: (platform) => invokeLogged('autoPublish:login', platform),
  autoPublishSettings: (patch) => invokeLogged('autoPublish:settings', patch),
  autoPublishVideos: () => invokeLogged('autoPublish:videos'),
  autoPublishPickVideo: () => invokeLogged('autoPublish:pickVideo'),
  autoPublishPickCourses: () => invokeLogged('autoPublish:pickVideo', true),
  autoPublishSaveCourses: (drafts) => invokeLogged('autoPublish:saveCourses', drafts),
  autoPublishCheckDesktop: () => invokeLogged('autoPublish:checkDesktop'),
  autoPublishPickCover: () => invokeLogged('autoPublish:pickCover'),
  onAutoPublishState: (listener) => subscribe(PUBLISH_STATE_CHANNEL, listener),
  autoPublishDouyinAct: (id, action) => invokeLogged('autoPublish:douyinAct', id, action),
  douyinCliState: () => invokeLogged('douyinCli:state'),
  douyinCliInstall: () => invokeLogged('douyinCli:install'),
  douyinCliCheckUpdate: () => invokeLogged('douyinCli:checkUpdate'),
  douyinCliRefresh: () => invokeLogged('douyinCli:refresh'),
  douyinCliLoginBegin: (force) => invokeLogged('douyinCli:loginBegin', force === true),
  douyinCliLoginComplete: () => invokeLogged('douyinCli:loginComplete'),
  douyinCliLogout: () => invokeLogged('douyinCli:logout'),
  douyinCliPickExe: () => invokeLogged('douyinCli:pickExe'),
  douyinCliClearExe: () => invokeLogged('douyinCli:clearExe'),
  onDouyinCliState: (listener) => subscribe<DouyinCliState>(DOUYIN_CLI_STATE_CHANNEL, listener),
  onDouyinCliProgress: (listener) => subscribe<DouyinInstallProgress>(DOUYIN_CLI_PROGRESS_CHANNEL, listener),
  douyinAssistantOpen: (tab) => invokeLogged('douyinAssistant:open', tab ?? null),
  douyinAssistantHello: (info) => invokeLogged('douyinAssistant:hello', info),
  douyinAssistantReady: () => invokeLogged('douyinAssistant:ready'),
  douyinAssistantState: () => invokeLogged('douyinAssistant:state'),
  douyinAssistantQuery: (query) => invokeLogged('douyinAssistant:query', query),
  douyinAssistantPlanPublish: (draft) => invokeLogged('douyinAssistant:planPublish', draft),
  douyinAssistantConfirmPublish: (planId) => invokeLogged('douyinAssistant:confirmPublish', planId),
  douyinAssistantJobAct: (id, action) => invokeLogged('douyinAssistant:jobAct', id, action),
  douyinAssistantPlanComments: (items) => invokeLogged('douyinAssistant:planComments', items),
  douyinAssistantConfirmComments: (planId) => invokeLogged('douyinAssistant:confirmComments', planId),
  douyinAssistantWaitBatch: (id) => invokeLogged('douyinAssistant:waitBatch', id),
  douyinAssistantStopBatch: (id) => invokeLogged('douyinAssistant:stopBatch', id ?? null),
  douyinAssistantSettings: (patch) => invokeLogged('douyinAssistant:settings', patch),
  douyinAssistantRecentVideos: () => invokeLogged('douyinAssistant:recentVideos'),
  douyinAssistantPickFile: (kind) => invokeLogged('douyinAssistant:pickFile', kind),
  douyinAssistantShowLogin: () => invokeLogged('douyinAssistant:showLogin'),
  douyinAssistantEditorTool: (name, args) => invokeLogged('douyinAssistant:editorTool', name, args),
  douyinAssistantAskEditor: (text) => invokeLogged('douyinAssistant:askEditor', text),
  douyinAssistantEditorReply: (reqId, reply) => invokeLogged('douyinAssistant:editorReply', reqId, reply),
  douyinAssistantAskAssistant: (text) => invokeLogged('douyinAssistant:askAssistant', text),
  douyinAssistantTaskReply: (reqId, reply) => invokeLogged('douyinAssistant:taskReply', reqId, reply),
  onDouyinAssistantState: (listener) => subscribe<DaState>(DA_STATE_CHANNEL, listener),
  onDouyinAssistantNavigate: (listener) => subscribe<DaNavigate>(DA_NAVIGATE_CHANNEL, listener),
  onDouyinAssistantTask: (listener) => subscribe<DaTaskRequest>(DA_TASK_CHANNEL, listener),
  onDouyinAssistantEditorRequest: (listener) => subscribe<DaEditorRequest>(DA_EDITOR_REQUEST_CHANNEL, listener),
  aiLiveOpen: () => ipcRenderer.invoke('aiLive:open'),
  aiLiveStop: () => ipcRenderer.invoke('aiLive:stop'),
  aiLiveClosed: (cb) => {
    const notify = () => cb()
    ipcRenderer.on('aiLive:closed', notify)
    return () => { ipcRenderer.removeListener('aiLive:closed', notify) }
  },
  aiLiveSession: () => ipcRenderer.invoke('aiLive:session'),
  aiLiveEditorSource: () => ipcRenderer.invoke('aiLive:editorSource'),
  aiLiveSnapshot: () => ipcRenderer.invoke('aiLive:snapshot'),
  aiLivePipe: (action) => ipcRenderer.invoke('aiLive:pipe', action),
  aiLiveMedia: (kind, n, bytes) => ipcRenderer.invoke('aiLive:media', kind, n, bytes),
  aiLiveOutput: (width) => ipcRenderer.invoke('aiLive:output', width),
  preEditOpen: () => invokeLogged('preEdit:open'),
  preEditPush: (state) => invokeLogged('preEdit:push', state),
  preEditState: () => invokeLogged('preEdit:state'),
  preEditList: () => invokeLogged('preEdit:list'),
  preEditAct: (action) => invokeLogged('preEdit:act', action),
  preEditClose: () => invokeLogged('preEdit:close'),
  onPreEditState: (listener) => subscribe<PreEditState>(PRE_EDIT_STATE_CHANNEL, listener),
  onPreEditAction: (listener) => subscribe<PreEditAction>(PRE_EDIT_ACTION_CHANNEL, listener),
  quickFlowOpen: () => invokeLogged('quickFlow:open'),
  quickFlowPush: (state) => invokeLogged('quickFlow:push', state),
  quickFlowState: () => invokeLogged('quickFlow:state'),
  quickFlowAct: (action) => invokeLogged('quickFlow:act', action),
  quickFlowFocusMain: () => invokeLogged('quickFlow:focusMain'),
  quickFlowClose: () => invokeLogged('quickFlow:close'),
  quickFlowWriteFiles: (req) => invokeLogged('quickFlow:writeFiles', req),
  quickFlowFitPresenter: (req) => invokeLogged('quickFlow:fitPresenter', req),
  onQuickFlowState: (listener) => subscribe<QfWindowState>(QUICK_FLOW_STATE_CHANNEL, listener),
  onQuickFlowAction: (listener) => subscribe<QfAction>(QUICK_FLOW_ACTION_CHANNEL, listener),
  liveOcrStatus: (engine) => invokeLogged('liveOcr:status', engine ?? 'paddle'),
  liveOcrSources: () => invokeLogged('liveOcr:sources'),
  liveOcrRecognize: (png, engine) => invokeLogged('liveOcr:recognize', png, engine ?? 'paddle'),
  iceCubeRender: (req) => invokeLogged('icecube:render', req),
  iceCubeCancel: (id) => invokeLogged('icecube:cancel', id),
  airSuitMv: (request) => invokeLogged('airSuitMv:command', request),
  prepareClassAudio: (lesson) => invokeLogged('classAudio:prepare', lesson),
  renderBallRig:(input)=>invokeLogged('podcastBalls:rig',input),
  readBallVisual:(title,part,version)=>invokeLogged('podcastBalls:visual',title,part,version),
  podcastBallsMake: (req) => invokeLogged('podcastBalls:make', req),
  podcastBallsOpen: (action) => invokeLogged('podcastBalls:open', action),
  pig2dMake: (req) => invokeLogged('pig2d:make', req),
  blenderSingerStatus: (blend) => invokeLogged('blenderSinger:status', blend ?? null),
  interiorRun: (req) => invokeLogged('interior:run', req),
  interiorCancel: (id) => invokeLogged('interior:cancel', id),
  onInteriorProgress: (listener) => subscribe('interior:progress', listener),
  blenderSingerInstall: (force) => invokeLogged('blenderSinger:install', force === true),
  blenderSingerSetConfig: (cfg) => invokeLogged('blenderSinger:config', cfg),
  blenderSingerPrepareAudio: (audioPath) => invokeLogged('blenderSinger:prepareAudio', audioPath),
  blenderSingerSavePlan: (plan) => invokeLogged('blenderSinger:savePlan', plan),
  blenderSingerRender: (req) => invokeLogged('blenderSinger:render', req),
  blenderSingerCancel: (id) => invokeLogged('blenderSinger:cancel', id),
  onBlenderSingerProgress: (listener) => subscribe('blenderSinger:progress', listener),
  visualDraw: (req)=>invokeLogged('visual:draw',req),
  characterHostBegin: (req) => invokeLogged('characterHost:begin', req),
  characterHostFrame: (jobId, frame) => invokeLogged('characterHost:frame', jobId, frame),
  characterHostFinish: (jobId, framesSent) => invokeLogged('characterHost:finish', jobId, framesSent),
  characterHostCancel: (jobId) => invokeLogged('characterHost:cancel', jobId),
  characterHostCutMatte: (req) => invokeLogged('characterHost:cutMatte', req),
  metahumanStatus: () => invokeLogged('metahuman:status'),
  metahumanCharacters: () => invokeLogged('metahuman:characters'),
  metahumanSubmit: (req) => invokeLogged('metahuman:submit', req),
  metahumanJob: (jobId) => invokeLogged('metahuman:job', jobId),
  metahumanCancel: (jobId) => invokeLogged('metahuman:cancel', jobId),
  metahumanAdopt: (paths) => invokeLogged('metahuman:adopt', paths),
  hardwareCheck: () => invokeLogged('hardware:check'),
  hardwareDeepCheck: () => invokeLogged('hardware:deepCheck'),
  hardwareDeepCancel: () => invokeLogged('hardware:deepCancel'),
  onHardwareDeepProgress: (listener) => subscribe('hardware:deepProgress', listener),
  metahumanSetupStatus: () => invokeLogged('metahuman:setupStatus'),
  metahumanPickEngine: () => invokeLogged('metahuman:pickEngine'),
  metahumanPickProject: () => invokeLogged('metahuman:pickProject'),
  metahumanInstall: (target) => invokeLogged('metahuman:install', target),
  gsPick: () => invokeLogged('gs:pick'),
  gsInstall: (path) => invokeLogged('gs:install', path),
  gsList: () => invokeLogged('gs:list'),
  gsLoad: (key, preview) => invokeLogged('gs:load', key, preview),
  gsDirect: (data) => invokeLogged('gs:direct', data),
  gsExport: (key) => invokeLogged('gs:export', key),
  gsRemove: (key) => invokeLogged('gs:remove', key),
  motionImport: (path) => invokeLogged('motion:import', path),
  motionList: () => invokeLogged('motion:list'),
  motionPick: () => invokeLogged('motion:pick'),
  motionRemove: (key) => invokeLogged('motion:remove', key),
  motionStatus: () => invokeLogged('motion:status'),
  motionRun: (req) => invokeLogged('motion:run', req),
  motionCancel: (runId) => invokeLogged('motion:cancel', runId),
  motionWrite: (req) => invokeLogged('motion:write', req),
  motionStage: (req) => invokeLogged('motion:stage', req),
  onMotionProgress: (listener) => subscribe('motion:progress', listener),
  onIceCubeProgress: (listener) => subscribe('icecube:progress', listener),
  scene3dBlenderStatus: () => invokeLogged('scene3d:blenderStatus'),
  scene3dSetBlenderPath: (path) => invokeLogged('scene3d:setBlenderPath', path),
  faceMeshTrack: (request) => invokeLogged('facemesh:track', request),
  onFaceMeshProgress: (listener) => subscribe('facemesh:progress', listener),
  faceMeshCancel: (jobId) => invokeLogged('facemesh:cancel', jobId),
  speakerDiarize: (request) => invokeLogged('speakers:diarize', request),
  speakerModelsStatus: () => invokeLogged('speakers:status'),
  speakerModelsDownload: () => invokeLogged('speakers:download'),
  onSpeakerModelsProgress: (listener) => subscribe('speakers:downloadProgress', listener),
  faceMeshImage: (path) => invokeLogged('facemesh:image', path),
  pianoVideoCalibrate: (request) => invokeLogged('pianoVideo:calibrate', request),
  pianoVideoTranscribe: (request) => invokeLogged('pianoVideo:transcribe', request),
  onPianoVideoProgress: (listener) => subscribe('pianoVideo:progress', listener),
  pianoVideoCancel: (jobId) => invokeLogged('pianoVideo:cancel', jobId),
  ensureProxies: (request) => invokeLogged('proxy:ensure', request),
  onProxyProgress: (listener) => subscribe('proxy:progress', listener),
  cancelProxies: () => invokeLogged('proxy:cancel'),
  getProxyStats: () => invokeLogged('proxy:stats'),
  clearProxyCache: () => invokeLogged('proxy:clear'),
  mcpStatus: () => invokeLogged('mcp:status'),
  mcpSave: (patch) => invokeLogged('mcp:save', patch),
  mcpRegenerateToken: () => invokeLogged('mcp:regenerateToken'),
  mcpOpenCcSwitch: () => invokeLogged('mcp:openCcSwitch'),
  mcpAgentInstallInfo: () => invokeLogged('mcp:agentInstallInfo'),
  mcpOpenAgentsMd: () => invokeLogged('mcp:openAgentsMd'),
  mcpInstallDoubaoSkill: () => invokeLogged('mcp:installDoubaoSkill'),
  mcpWriteClientConfig: (target) => invokeLogged('mcp:writeClientConfig', target),
  mcpExportSkill: () => invokeLogged('mcp:exportSkill'),
  onEditorPanel: (listener) => subscribe('mcp:panel-live', listener),
  stopEditorPanel: () => ipcRenderer.send('mcp:panel-stop'),
  onMcpStatus: (listener) => subscribe(MCP_STATUS_CHANNEL, listener),
  onMcpCall: (listener) => subscribe(MCP_CALL_CHANNEL, listener),
  onMcpCancel: (listener) => subscribe(MCP_CANCEL_CHANNEL, listener),
  mcpReply: (reply) => {
    try {
      ipcRenderer.send(MCP_REPLY_CHANNEL, reply)
    } catch (error) {
      // 回不了包主进程那头会一直等到超时：必须留痕（多半是结果里有不能跨进程复制的东西）
      preloadLog('error', MCP_REPLY_CHANNEL, '回报 MCP 工具结果失败', {
        detail: error instanceof Error ? error.message : String(error)
      })
      try {
        ipcRenderer.send(MCP_REPLY_CHANNEL, { requestId: reply?.requestId, ok: false, error: '工具结果无法传回主进程' })
      } catch {
        // 连兜底的回包都发不出去：只能等主进程超时
      }
    }
  },
  mcpProgress: (progress) => {
    try {
      ipcRenderer.send(MCP_PROGRESS_CHANNEL, progress)
    } catch {
      // 进度丢一条无所谓
    }
  },
  mcpBridgeReady: () => {
    try {
      ipcRenderer.send(MCP_READY_CHANNEL)
    } catch (error) {
      preloadLog('error', MCP_READY_CHANNEL, '通知 MCP 执行桥就绪失败', {
        detail: error instanceof Error ? error.message : String(error)
      })
    }
  },
  pluginsList: () => invokeLogged('plugins:list'),
  pluginsReadFile: (key, rel) => invokeLogged('plugins:readFile', key, rel),
  pluginsInspect: () => invokeLogged('plugins:inspect'),
  pluginsInspectPath: (path) => invokeLogged('plugins:inspectPath', path),
  pluginsInstall: (stagingId) => invokeLogged('plugins:install', stagingId),
  pluginsCancelInstall: (stagingId) => invokeLogged('plugins:cancelInstall', stagingId),
  pluginsUninstall: (id) => invokeLogged('plugins:uninstall', id),
  pluginsSetEnabled: (id, enabled) => invokeLogged('plugins:setEnabled', id, enabled),
  pluginsAddDev: () => invokeLogged('plugins:addDev'),
  pluginsRemoveDev: (dir) => invokeLogged('plugins:removeDev', dir),
  pluginsOpenDir: () => invokeLogged('plugins:openDir'),
  onPluginsChanged: (listener) => subscribe(PLUGINS_CHANGED_CHANNEL, listener),
  pluginsSetPref: (kind, key, value) => invokeLogged('plugins:setPref', kind, key, value),
  pluginsStorageGet: (pluginId, key) => invokeLogged('plugins:storageGet', pluginId, key),
  pluginsStorageSet: (pluginId, key, value) => invokeLogged('plugins:storageSet', pluginId, key, value),
  pluginsSecretGet: (pluginId, key) => invokeLogged('plugins:secretGet', pluginId, key),
  pluginsSecretSet: (pluginId, key, value) => invokeLogged('plugins:secretSet', pluginId, key, value),
  pluginsNetFetch: (pluginId, request) => invokeLogged('plugins:netFetch', pluginId, request),
  pluginsOpenFile: (pluginId, options) => invokeLogged('plugins:openFile', pluginId, options),
  pluginsSaveFile: (pluginId, data, options) => invokeLogged('plugins:saveFile', pluginId, data, options),
  pluginsSetAiTools: (list) => invokeLogged('plugins:setAiTools', list),
  pluginsCheckUpdates: () => invokeLogged('plugins:checkUpdates'),
  pluginsOpenUpdate: (pluginId) => invokeLogged('plugins:openUpdate', pluginId)
}

// preload 自身抛异常时，渲染进程只会看到 window.desktop 是 undefined，
// 报错停在「xxx is not a function」，根因完全看不见。这里必须兜住并明确报出来。
try {
  contextBridge.exposeInMainWorld('desktop', api)
  preloadLog('info', 'boot', 'window.desktop 已注入', {
    方法数: Object.keys(api).length,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    sandboxed: process.sandboxed
  })
} catch (error) {
  preloadLog('error', 'boot', 'contextBridge 注入失败，渲染进程将完全不可用', {
    detail: error instanceof Error ? `${error.name}: ${error.message}` : String(error)
  })
  throw error
}

// preload 里的未捕获异常同样要落盘（这里还没有 errorHooks）
process.on('uncaughtException', (error) => {
  preloadLog('error', 'uncaught', 'preload 未捕获异常', {
    detail: `${error.name}: ${error.message}`,
    stack: error.stack?.split('\n').slice(0, 6).join(' | ')
  })
})
process.on('unhandledRejection', (reason) => {
  preloadLog('error', 'unhandled-rejection', 'preload 未处理的 Promise 拒绝', {
    detail: reason instanceof Error ? `${reason.name}: ${reason.message}` : String(reason)
  })
})
