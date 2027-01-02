import { registerProgramUpdates } from './updates/controller'
import './openProfile'
import { firstProjectPath, suggestedProjectPath } from './directoryPaths'
import { captureEditorFrame, registerEditorSurface } from './captureEditorFrame'
import { registerDouyinDownload } from './douyinDownloadIpc'
import { visualBridge } from './visualBridge'
import { localInference, modelResult, connectInferenceQueue } from './modelResources'
import { stopSdServer } from './sdServer'
import { stopLlamaServer } from './llamaServer'
import { existsSync, statSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { BrowserWindow, app, dialog, ipcMain, protocol, session, shell } from 'electron'
import { hideMenuBar, installContextMenu, installEditMenu } from './editMenu'
import { initialWindowBounds, trackWindowState } from './windowState'
import { rendererEntryUrl } from './rendererOrigin'
import { IS_HARDENED_BUILD } from './security/buildFlags'
import { enforceDebugPolicy, hardenedWebPreferences, installDevToolsGuard } from './security/hardening'
import { attachMcpWindow } from './mcp/mcpBridge'
import { applyMcpSettings, registerMcpIpc, stopMcpServer } from './mcp/mcpServer'
import { registerPluginIpc } from './pluginFiles'
import { PLUGIN_SCHEME_PRIVILEGES, installPluginProtocol, registerPluginHostIpc } from './pluginHost'
import { getTimeline, type Asset, type Project } from '@kb/project-schema'
import type { AgentChatRequest } from '../shared/agentChat'
import { AGENT_SETUP_CHANNEL, AGENT_MODELS_CHANNEL, type AgentSetup } from '../shared/localAgents'
import { configureAgents, localAgent } from './localAgentStore'
import { queryAgentModels } from './localAgentModels'
import type { AgentStreamPacket, AgentStreamRequest } from '../shared/agentStream'
import {
  AGENT_STREAM_ABORT_CHANNEL,
  AGENT_STREAM_CHANNEL,
  AGENT_STREAM_EVENT_CHANNEL
} from '../shared/agentStream'
import type { AsrRequest, ExtractFramesRequest } from '../shared/asr'
import type { MattingApplyRequest } from '../shared/matting'
import type { ApiProviderId } from '../shared/apiSettings'
import { localModelInventory } from './localModelDownload'
import { downloadApiModel, listApiModels, loadApiSettings, saveApiSettings, testApiProvider } from './apiSettingsStore'
import {
  deleteMotionDoc,
  listMotionDocs,
  motionDocsDir,
  saveMotionDoc,
  saveMotionDocAsAsset,
  type MotionDocSaveOptions
} from './motionDocFiles'
import { deleteAnimDoc, listAnimDocs, saveAnimDoc, saveAnimDocAsAsset } from './animDocFiles'
import {
  deleteSkillFile,
  exportSkillTo,
  importSkillPaths,
  listSkillFiles,
  openSkillsDir,
  saveSkillFile
} from './skillFiles'
import type { SkillSaveRequest } from '../shared/skillFiles'
import {
  adoptResultPaths,
  classifyPaths,
  clearStorage,
  existsMany,
  initStorage,
  migrateLegacyCache,
  openStorageDir,
  projectCacheDir,
  saveAsAsset,
  setActiveProjectDir,
  setAssetRootDir,
  setCacheRootDir,
  storageInfo,
  writeStorageFile
} from './storage'
import {
  isGeneratedCategory,
  type GeneratedCategory,
  type StorageWriteRequest
} from '../shared/storage'
import { clearFrameSequence, extractFrameSequence, readFrameBatch } from './frameSequence'
import { cancelLearnExtract, extractLearnFrames, readLearnFrames } from './learnReplicate'
import type { LearnExtractRequest, LearnReadRequest } from '../shared/learnReplicate'
import type { FrameBatchRequest, FrameSequenceRequest } from '../shared/frameSequence'
import { extractAssetFrames, transcribeAssetQueued } from './asrService'
import type { VisionVideoRequest } from '../shared/visionVideo'
import { packVisionAudio, packVisionVideo } from './visionVideo'
import { readDocumentText } from './readDocument'
import {
  cancelMgScene,
  deleteMgScene,
  listMgScenes,
  mgIconSearch,
  attachMgSceneAudio,
  mgKitDoc,
  mgStudio,
  mgSceneExamples,
  mgStyleAudio,
  mgSceneFrames,
  mgSceneObjects,
  readMgScene,
  renderMgScene,
  saveMgScene,
  shutdownMgWorker
} from './mgScene'
import type { MgAttachAudioRequest, MgFramesRequest, MgObjectRequest, MgRenderRequest, MgSceneSaveRequest, MgStudioRequest } from '../shared/mgScene'
import { mgDataInstall, mgDataList } from './mgData'
import type { MgDataInstallRequest } from '../shared/mgData'
import { pickCoverSavePath, rememberExportOutput, writeCoverOutput } from './coverFiles'
import { bindExportEditor, prepareManualUpload } from './exportMaterials'
import type { UploadRequest } from '../shared/manualUpload'
import { exportDirInfo, openExportDir, pickExportDir, resetExportDir, resolveExportTargets } from './exportDir'
import type { ExportTargetsRequest } from '../shared/exportDir'
import {
  exportTemplate,
  importTemplate,
  listTemplates,
  loadTemplate,
  materializeTemplate,
  removeTemplate,
  renameTemplate,
  revealTemplate,
  saveTemplate
} from './templateLibrary'
import type { TemplateExportRequest, TemplateMaterializeRequest, TemplateSaveRequest } from '../shared/templates'
import { listSkillPreviews } from './skillPreview'
import type { CoverPickSaveRequest, CoverWriteRequest } from '../shared/coverFile'
import { disposeAlgorithmMatting } from './algorithmMatting'
import { applyMattingQueued, cancelMatting } from './mattingService'
import { disposeSam, samCancel, samDownload, samPropose, samSegment, samStatus, samTrack } from './samService'
import { releaseLipSyncGpu, disposeLipSync, lipSyncCancel, lipSyncDownload, lipSyncDownloadCancel, lipSyncRun, lipSyncSetup, lipSyncSetupCancel, lipSyncStatus } from './lipSyncService'
import type { LipSyncRequest, LipSyncSetupTarget } from '../shared/lipSync'
import type { SamProposeRequest, SamSegmentRequest, SamTrackRequest } from '../shared/samModel'
import { disposeFaceMesh, faceMeshCancel, faceMeshImage, faceMeshTrack } from './faceMeshService'
import { speakerDiarize, speakerModelsDownload, speakerModelsStatus } from './speakerDiarize'
import { disposePianoVideo, pianoVideoCalibrate, pianoVideoCancel, pianoVideoTranscribe } from './pianoVideoService'
import type { PianoVideoCalibrateRequest, PianoVideoTranscribeRequest } from '../shared/pianoVideo'
import { colmapCancel, colmapEngineStatus, colmapTrack, disposeColmap } from './colmapService'
import { cancelIceCube, iceCubeStatus, installIceCube, renderIceCube, setIceCubeConfig } from './iceCubeService'
import { airSuitMv } from './airSuitMv'
import { prepareClassAudio } from './classroomAudio'
import { openPodcastBalls, makePodcastBalls } from './podcastBallService'
import { makePig2d } from './pig2dService'
import { blenderSingerStatus, cancelBlenderSinger, installBlenderSinger, prepareBlenderSingerAudio, renderBlenderSinger, saveBlenderSingerPlan, setBlenderSingerConfig } from './blenderSingerService'
import type { BlenderSingerConfig, BlenderSingerPlan, BlenderSingerRenderRequest } from '../shared/blenderSinger'
import { runInterior, cancelInterior } from './interiorService'
import { beginHostEncode, cancelHostEncode, cutHostMatte, finishHostEncode, writeHostFrame } from './characterHostService'
import { metahumanAdopt, metahumanCancel, metahumanCharacters, metahumanJob, metahumanStatus, metahumanSubmit } from './metahumanService'
import type { MetahumanInstallTarget, MetahumanTalkRequest } from '../shared/metahuman'
import { metahumanInstall, metahumanPickEngine, metahumanPickProject, metahumanSetupStatus } from './metahumanInstall'
import type { HostEncodeStart, HostMatteCut } from '../shared/characterHost'
import { bindAiLiveEditor, closeAiLive, registerAiLiveIpc } from './aiLiveWindow'
import { attachDeskEditor, registerAccountDesk } from './accountDesk/ipc'
import { attachPublishEditor, closeAllPublishWindows, registerAutoPublishIpc } from './autoPublish/ipc'
import { closePreEditWindow, registerPreEditIpc } from './preEditWindow'
import { closeQuickFlowWindow, registerQuickFlowIpc } from './quickFlowWindow'
import { scriptedConfirmAnswer } from './scriptedConfirm'
import { closeDouyinAssistant, registerDouyinAssistantIpc } from './douyinAssistant/ipc'
import { disposeLiveOcr, liveOcrRecognize, liveOcrSources, liveOcrStatus } from './liveOcr'
import type { IceCubeConfig, IceCubeRenderRequest } from '../shared/iceCube'
import {
  cancelMotionRun,
  ensureMotionDirs,
  importMotionTemplate,
  listMotionTemplates,
  motionHostStatus,
  pickMotionFiles,
  removeMotionTemplate,
  runMotion,
  stageMotionMedia,
  writeMotionFile
} from './motionTemplates'
import { pickGs, installGs, listGs, loadGs, exportGs, removeGs } from './gsLibrary'
import type { MotionRunRequest, MotionStageRequest, MotionWriteRequest } from '../shared/motionTemplate'
import { blendToGlb, blenderStatus, grantModelFile, pickModelFile, setBlenderPath } from './blenderService'
import type { ColmapTrackRequest } from '../shared/colmapTrack'
import type { FaceMeshTrackRequest } from '../shared/faceMesh'
import type { SpeakerDiarizeRequest } from '../shared/speakers'
import { cutoutSticker } from './stickerCutout'
import { cutoutCoverImage } from './coverCutout'
import { coverMaskApply, coverMaskSource } from './coverMatte'
import { depthMap } from './depthService'
import { beatTrack } from './beatService'
import { bundledTextures, registerBundledTextures } from './bundledTextures'
import type { CoverCutoutRequest, CoverMaskApplyRequest, CoverMaskSourceRequest } from '../shared/coverCutout'
import type { DepthMapRequest } from '../shared/depthMap'
import type { BeatTrackRequest } from '../shared/beatTrack'
import { detectFaces, faceModelBytes } from './faceDetect'
import type { EyeTrackRequest } from '../shared/faceDetect'
import { trackVideoEyes } from './videoEyes'
import { pauseSamples, pauseWave } from './pauseAudio'
import { extractLipBands, extractWaveform, extractWaveformDetail } from './waveform'
import { lipStudio, cancelLipTraining } from './lipStudio'
import { disposeLiveLip, liveLipRead } from './liveLipService'
import { buildFilmstripSheet } from './filmstripSheet'
import type { FilmstripSheetRequest } from '../shared/filmstrip'
import { preprocessImage, transformImage, writeMaskPng } from './imageTools'
import {
  cancelCanvasImage,
  generateCanvasImageQueued,
  listSdStyleAssets
} from './sdGenerate'
import { generateCloudImage } from './cloudImage'
import { generateCloudLyrics, generateCloudMusic } from './cloudMusic'
import { cancelVideoGen, generateVideo, resumeVideoGen } from './videoGen'
import { sweepGeneratedTemp } from './tempSweep'
import { fontsDir, registerMediaFiles, registerPathsDiagnostics } from './paths'
import { splitMediaStreams, type StreamSplitRequest } from './streamSplit'
import { probeVisualChange, type VisualChangeRequest } from './visualProbe'
import {
  beginTutorialFile,
  cancelTutorialFile,
  closeAllTutorialFiles,
  convertTutorialToMp4,
  endTutorial,
  finishTutorialFile,
  prepareTutorial,
  tutorialOwnerGone,
  updateTutorialBar,
  writeTutorialChunk,
  type TutorialBarState,
  type TutorialSource
} from './tutorialRecorder'
import {
  downloadFontPack,
  installedFontFiles,
  listFontPacks,
  registerFontDiagnostics,
  removeFontPack
} from './fontLibrary'
import { findMissingAssets, rememberImportRoot, relinkFromFolder } from './relinkMedia'
import { ensureExternalAssetsRoot, registerExternalAssetsIpc } from './externalAssets'
import { registerFreeMusicIpc } from './freeMusic'
import { registerFreeSfxIpc } from './freeSfx'
import { registerSfxTagsIpc } from './sfxTags'
import { registerAiEvalMediaIpc } from './aiEval/aiEvalMedia'
import { registerAiEvalRunnerIpc } from './aiEval/aiEvalRunner'
import { registerDesktopControlIpc } from './aiEval/desktopControl'
import { agentCliArgs, registerAgentInstallIpc, runAgentCli } from './agentCli'
import { registerLeaderboardIpc } from './aiEval/leaderboard'
import { registerModelCardIpc } from './aiEval/modelCard'
import { disposeAudioUnderstand, registerAudioUnderstandIpc } from './audioUnderstand'
import { releaseAudioCaptionGpu, registerAudioCaptionIpc } from './audioCaption'
import { audioCppRunQueued } from './audioCpp'
import type {
  CanvasImageRequest,
  ImagePreprocessRequest,
  ImageTransformRequest
} from '../shared/canvasImage'
import type { VideoGenRequest, VideoGenResumeRequest } from '../shared/videoGen'
import type { CloudLyricsRequest, CloudMusicRequest } from '../shared/cloudMusic'
import { yueSamplingOptions, type YueMusicRequest } from '../shared/yueMusic'
import {
  SFX_FAMILY_SPECS,
  sfxFamilyOfModel,
  sfxRequestOptions,
  type SfxGenerateRequest,
  type SfxGenerateResult
} from '../shared/sfxAudio'
import type { LyricAlignRequest } from '../shared/lyricAlign'
import type { StoryBreakdownRequest } from '../shared/storyboard'
import { alignLyricsQueued } from './lyricAlign'
import { breakdownStory } from './storyboardBreakdown'
import { dropStoryboardImage, keepStoryboardImage } from './storyboardFiles'
import { keepGeneratedAsset, writeGeneratedAudio } from './generatedFiles'
import { saveNarration } from './narration'
import { importSoundFonts, listSoundFonts } from './soundfontFiles'
import { downloadSoundFontFromCatalog, listSoundFontCatalog } from './soundfontCatalog'
import { downloadEngine, listEngines } from './engineDownload'
import { openMidiFile, saveMidiFile } from './pianoRollFiles'
import type { MidiSaveRequest } from '../shared/pianoRoll'
import type { TtsRequest } from '../shared/tts'
import { ttsEngineReady, ttsGenerate } from './ttsService'
import { deleteReferenceVoice, listBuiltinVoices, saveReferenceVoice, ttsPreview } from './voiceBank'
import { prepareVoiceClone } from './voiceClone'
import type { PrepareCloneRequest } from '../shared/voiceClone'
import { createCloudVoice, deleteCloudVoice, listMinimaxVoices } from './voiceCreate'
import type { VoiceCreateRequest, VoiceDeleteRequest } from '../shared/voiceLibrary'
import type { AudioCppRequest } from '../shared/audioCpp'
import { runAgentChat } from './llmChat'
import { abortAgentStream, abortAllAgentStreams, runAgentChatStream } from './llmChatStream'
import { availableCodecNames, exportProject } from './export'
import {
  beginCompositeJob,
  cancelCompositeJob,
  disposeCompositeJobs,
  finishCompositeJob,
  sweepCompositeTemp,
  writeCompositeFrame
} from './exportComposite'
import type { ExportSettings } from '@kb/export-ffmpeg'
import {
  clearRecentProjects,
  dropAutosave,
  forgetRecentProject,
  isRecentProjectPath,
  listAutosaves,
  listRecentProjects,
  ProjectNameConflict,
  readProjectFile,
  saveProjectToPath,
  writeAutosave
} from './projectFiles'
import { recentProjectThumb } from './projectThumbs'
import {
  CLOSE_SAVE_DONE_CHANNEL,
  PROJECT_OPEN_FILTERS,
  PROJECT_SAVE_FILTER,
  resolveProjectSaveTarget,
  SAVE_BEFORE_CLOSE_CHANNEL,
  type ProjectDirtyState
} from '../shared/projectFile'
import { expandMediaInputs, IMPORT_DIALOG_FILTERS, probeAsset } from './media'
import { registerMediaProtocol } from './mediaProtocol'
import type { ProxyRequest } from '../shared/proxyMedia'
import { cancelProxyQueue, clearProxyCache, ensureProxies, proxyStats } from './proxyMedia'
import {
  clearTransitionPreviews,
  effectImagePool,
  effectPreviewSources,
  listTransitionPreviews,
  registerEffectAssetRoots,
  transitionPreviewInfo,
  writeTransitionPreview
} from './transitionPreview'
import {
  logMemory,
  mainCount,
  mainError,
  mainLog,
  markPrimaryWebContents,
  registerDiagnosticsSection,
  registerFileLog
} from './fileLog'
import { handleLogged, onLogged } from './ipcLog'
import { readHanziStrokes } from './hanziStrokes'
import { captureTourExample, captureTourPage, repoTourInfo } from './repoTour'
import {
  checkWebFootage,
  fetchWebMedia,
  getWebMediaSettings,
  inspectWebMedia,
  installYtDlp,
  readWebArticle,
  readWebMediaSources,
  searchWebMedia,
  setWebMediaSettings,
  webMediaStatus
} from './webMedia'
import type { WebMediaFetchRequest, WebMediaInspectRequest, WebMediaSearchRequest, WebMediaSettings } from '../shared/webMedia'
import { findReferenceVideos, searchResearch } from './research'
import type { ArticleRequest, ReferenceVideoRequest, ResearchRequest, VideoSourceRequest } from '../shared/research'
import type { RepoInfoRequest, TourExampleRequest, TourPageRequest } from '../shared/repoTour'
import { readVideoSource } from './videoSource'
import { fetchWebSfx, searchWebSfx } from './webSfx'
import type { WebSfxFetchRequest, WebSfxSearchRequest } from '../shared/webSfx'
import { browseWebChannel } from './webChannel'
import { cleanWebFootageFile } from './footageOverlay'
import type { WebChannelRequest, WebFootageCleanRequest } from '../shared/webMedia'
import { enableGpuFlags } from './gpuFlags'
import { ffmpegEncoderList } from './ffmpeg'
import { probeGpu } from './probe'
import { runHardwareCheck } from './hardwareCheck'
import { cancelHardwareDeepCheck, runHardwareDeepCheck } from './hardwareDeepCheck'

// 日志要在任何其它初始化之前就位，否则启动阶段（含 GPU 开关、协议注册）的问题看不见
registerFileLog()
// 正式构建：带调试参数启动直接退出、禁开发者工具（见 security/hardening.ts）
enforceDebugPolicy()
installDevToolsGuard()
enableGpuFlags()


/**
 * 每个窗口最近一次上报的「有未保存修改」状态。
 *
 * 关窗口的拦截点只能在主进程，而脏状态只有渲染进程知道，所以要在这里缓存一份。
 * 窗口关掉后连带删除，避免 id 复用时读到上一个窗口的状态。
 */
const dirtyByWindow = new Map<number, ProjectDirtyState>()

/** 已经确认过可以关的窗口 id（避免 close 拦截无限递归）。 */
const closeApproved = new Set<number>()

/** 正在弹关闭确认的窗口 id。连点 × 时用它挡住第二个对话框。 */
const closeAsking = new Set<number>()

/** 在跑的云端出图，按 requestId 索引（取消用） */
const cloudImageJobs = new Map<string, AbortController>()

/** 窗口相关的运行统计，进诊断报告。 */
const windowStats = {
  created: 0,
  shown: 0,
  loadFailures: 0,
  unresponsive: 0,
  responsive: 0,
  crashes: 0,
  consoleErrors: 0,
  preloadErrors: 0
}

/**
 * 批量识别素材。
 *
 * 入口先过 `expandMediaInputs`：目录会被递归展开成文件清单，并按「用户选中的那一层目录」
 * 分组返回。以前这里直接把路径丢给 ffprobe，所以拖一个文件夹进来必然全部失败，
 * 而且只在 errors 里留一行看不懂的话。
 */
async function probeMany(
  inputPaths: string[],
  fps: number
): Promise<{ assets: Asset[]; errors: string[]; groups?: Array<{ name: string; root: string; paths: string[] }> }> {
  const scan = expandMediaInputs(inputPaths)
  const assets: Asset[] = []
  const errors: string[] = []
  mainLog('media:import', 'info', '开始批量识别素材', {
    输入数: inputPaths.length,
    展开后文件数: scan.files.length,
    目录组: scan.groups.length,
    fps
  })
  for (const filePath of scan.files) {
    try {
      assets.push(await probeAsset(filePath, fps))
      // Only remember directories for files that actually passed the probe.
      rememberImportRoot(filePath)
    } catch (error) {
      // 原来只把 message 塞进 errors 数组，堆栈与上下文全丢；导入面板只显示一行字
      const message = error instanceof Error ? error.message : String(error)
      errors.push(message.includes(filePath) ? message : filePath + ' · ' + message)
      mainCount('media.import.itemFailed')
      mainError('media:import', '单个素材识别失败，已跳过', error, { path: filePath })
    }
  }
  // 这两种「少导了东西」必须说出来，否则用户只会觉得数量不对却查不到原因
  if (scan.truncated) errors.push(`文件太多，只导入了前 ${scan.files.length} 个`)
  if (scan.skipped.length) {
    for (const f of scan.skipped.slice(0, 200)) errors.push('格式不支持 ' + f)
    if (scan.skipped.length > 200) errors.push('另有 ' + (scan.skipped.length - 200) + ' 个不支持的文件')
  }
  mainLog('media:import', errors.length ? 'warn' : 'info', '批量识别完成', {
    成功: assets.length,
    失败: errors.length,
    失败原因: errors.slice(0, 8)
  })
  return { assets, errors, groups: scan.groups.length ? scan.groups : undefined }
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'kb-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true
      /**
       * 不给 bypassCSP：带了它，任何页面的 CSP 都管不住 kb-media（本机素材文件），
       * 插件沙箱页面就能 fetch / <img> 读用户的素材。软件自己的页面都没有 CSP（不受影响），
       * 以后哪个页面加了 CSP、又要显示素材，就在它的 CSP 里写上 kb-media:。
       */
    }
  },
  // 脚本插件的沙箱页面（见 main/pluginHost.ts）。registerSchemesAsPrivileged 只能调一次，所有协议都登记在这里
  PLUGIN_SCHEME_PRIVILEGES
])

/**
 * 对话框统一入口。除了修掉 `window ?? undefined` 的类型问题（fromWebContents 会返回 null），
 * 还把「用户点了取消」和「选了什么」都记下来 —— 之前取消和失败在日志里长得一模一样。
 */
async function showOpen(
  cat: string,
  window: BrowserWindow | null,
  options: Electron.OpenDialogOptions
): Promise<Electron.OpenDialogReturnValue> {
  mainLog(cat, 'debug', '打开「选择文件」对话框', {
    title: options.title,
    properties: options.properties,
    有父窗口: Boolean(window)
  })
  const result = window && !window.webContents.isOffscreen()
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options)
  mainLog(cat, 'info', result.canceled ? '用户取消了选择' : '用户完成了选择', {
    canceled: result.canceled,
    数量: result.filePaths.length,
    首个: result.filePaths[0]
  })
  return result
}

async function showSave(
  cat: string,
  window: BrowserWindow | null,
  options: Electron.SaveDialogOptions
): Promise<Electron.SaveDialogReturnValue> {
  mainLog(cat, 'debug', '打开「保存」对话框', {
    title: options.title,
    defaultPath: options.defaultPath,
    有父窗口: Boolean(window)
  })
  const result = window && !window.webContents.isOffscreen()
    ? await dialog.showSaveDialog(window, options)
    : await dialog.showSaveDialog(options)
  mainLog(cat, 'info', result.canceled ? '用户取消了保存' : '用户选定了保存路径', {
    canceled: result.canceled,
    filePath: result.filePath
  })
  return result
}

// 保存前检查实际写入的文件名，用户取消时返回 null。
async function pickProjectSavePath(
  window: BrowserWindow | null,
  project: Project,
  suggestedPath?: string
): Promise<string | null> {
  const result = await showSave('project:save-as', window, {
    title: '保存工程',
    defaultPath: suggestedProjectPath(suggestedPath, project.name),
    filters: [PROJECT_SAVE_FILTER]
  })
  if (result.canceled || !result.filePath) return null
  const chosen = result.filePath
  const target = resolveProjectSaveTarget(chosen, existsSync)
  if (target.path !== chosen) {
    mainLog('project:save-as', 'info', '保存路径已收成标准扩展名', { 选择的: chosen, 实际: target.path })
  }
  // 保留原始选择，写入时仍能识别后缀变化并保护并发生成的同名文件。
  if (!target.needsConfirm) return chosen
  const options: Electron.MessageBoxOptions = {
    type: 'warning',
    buttons: ['覆盖', '取消'],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
    title: '工程已存在',
    message: `这个文件夹里已经有「${basename(target.path)}」，要覆盖吗？`,
    detail: '目标文件已存在。选择「覆盖」会替换这份工程，选择「取消」可保留原文件。'
  }
  const choice = window && !window.webContents.isOffscreen() ? await dialog.showMessageBox(window, options) : await dialog.showMessageBox(options)
  const overwrite = choice.response === 0
  mainLog('project:save-as', 'info', '标准扩展名的工程已存在，覆盖确认', {
    文件: target.path,
    选择: overwrite ? '覆盖' : '取消'
  })
  return overwrite ? target.path : null
}

/**
 * 窗口 / 任务栏图标。
 *
 * 安装版不用设：exe 里已经带了图标（electron-builder 从 build/icon.ico 打进去），不设就用 exe 的。
 * 开发态跑的是 electron.exe，不设的话任务栏上是 Electron 的原子图标。
 */
function windowIcon(): string | undefined {
  if (app.isPackaged) return undefined
  const icon = join(app.getAppPath(), 'build', 'icon.ico')
  return existsSync(icon) ? icon : undefined
}

function createWindow(): void {
  const startedAt = Date.now()
  // 独立的 Codex 开发工作台只绘制编辑器自身。常规启动、安装版均保持原窗口行为。
  const embedded = !app.isPackaged && !IS_HARDENED_BUILD && process.argv.includes('--kb-codex-panel') &&
    app.listenerCount('kb-codex-editor-created') > 0
  const preloadMjs = join(__dirname, '../preload/index.mjs')
  const preloadJs = join(__dirname, '../preload/index.js')
  const preload = existsSync(preloadMjs) ? preloadMjs : preloadJs
  if (!existsSync(preload)) {
    // preload 缺失 → window.desktop 全是 undefined，渲染进程会在第一次调用时炸掉，
    // 而且报错信息完全看不出根因。这里必须提前点名。
    mainError('window', 'preload 脚本不存在，渲染进程将拿不到 window.desktop', undefined, {
      preloadMjs,
      preloadJs,
      __dirname
    })
  }
  mainLog('window', 'info', '创建主窗口', { preload, __dirname })

  // 上次的大小 / 位置 / 最大化（见 windowState.ts）：最大化的直接按最大化尺寸创建，首屏不用再排一遍
  const windowDefaults = { width: 1440, height: 920, minWidth: 1100, minHeight: 720 }
  const initialBounds = initialWindowBounds(windowDefaults)

  const window = new BrowserWindow({
    width: embedded ? 1440 : initialBounds.width,
    height: embedded ? 900 : initialBounds.height,
    ...(embedded ? { frame: false, useContentSize: true } : {}),
    ...(initialBounds.x !== undefined && initialBounds.y !== undefined ? { x: initialBounds.x, y: initialBounds.y } : {}),
    minWidth: windowDefaults.minWidth,
    minHeight: windowDefaults.minHeight,
    backgroundColor: '#121214',
    title: '剪辑高手9527 · 开源版',
    icon: windowIcon(),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload,
      ...(embedded ? { offscreen: true } : {}),
      contextIsolation: true,
      sandbox: false,
      webgl: true,
      backgroundThrottling: false,
      /**
       * 是不是打包出来的正式版（安装包 / 便携版）。preload 启动时同步读它（window.desktop.isPackaged）：
       * 实验功能的默认开关按它定 —— 开发版（没打包，含 build:test 的自检）默认开，正式版默认关。
       */
      additionalArguments: [`--kb-packaged=${app.isPackaged ? '1' : '0'}`],
      ...hardenedWebPreferences()
    }
  })
  windowStats.created += 1
  if (!embedded) trackWindowState(window, initialBounds, windowDefaults)
  // 主窗口的加载失败 / 无响应 / 控制台报错下面有专门一套（更详细），通用窗口监听跳过它
  markPrimaryWebContents(window.webContents, '主窗口')
  registerEditorSurface(window.webContents)
  bindAiLiveEditor(window.webContents)
  /**
   * 插件跑在主窗口里的 sandbox iframe 中，CSP 管得住 fetch / WebSocket，管不住 WebRTC：
   * 插件动态建一个 about:blank 子帧就能拿到新的 RTCPeerConnection，经 STUN / TURN 把数据发出去（不声明 net 权限也行）。
   * 软件本身不用 WebRTC（录屏只用 getUserMedia），不走代理的 UDP 一律关掉。
   */
  window.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp')
  // MCP 接口的工具调用发给这个窗口执行（见 main/mcp/mcpBridge.ts）
  attachMcpWindow(window)
  // 菜单栏彻底不显示（界面自己有一套），但应用菜单仍然挂着 —— 剪贴板快捷键靠它
  hideMenuBar(window)
  // 「选中文字 → 右键 → 复制」是桌面应用的肌肉记忆，之前右键完全没反应
  installContextMenu(window)

  window.on('ready-to-show', () => {
    if (embedded) return
    windowStats.shown += 1
    // 首屏耗时是「启动慢」这类反馈的唯一客观依据
    mainLog('window', 'info', 'ready-to-show，显示窗口', { 首屏耗时ms: Date.now() - startedAt, 最大化: initialBounds.maximized })
    // 窗口已经是工作区大小，maximize() 只改状态（标题栏按钮、还原行为），不会再触发一遍重排；它自己会把窗口显示出来
    if (initialBounds.maximized) window.maximize()
    window.show()
  })

  const contents = window.webContents
  const updates = registerProgramUpdates(window, () => closeAsking.has(window.id))
  attachDeskEditor(contents)
  attachPublishEditor(contents)
  bindExportEditor(contents)

  contents.on('did-finish-load', () => {
    mainLog('window', 'info', '渲染进程加载完成', {
      url: contents.getURL().slice(0, 200),
      总耗时ms: Date.now() - startedAt
    })
    logMemory('window', '首屏加载完成')
  })
  contents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    // 白屏最常见的直接原因就在这里，之前完全静默
    windowStats.loadFailures += 1
    mainCount('window.loadFailed')
    mainError('window', `页面加载失败：${errorDescription}`, undefined, {
      errorCode,
      url: validatedURL,
      isMainFrame,
      提示: errorCode === -6 ? '文件不存在，检查 out/renderer/index.html 是否已构建' : undefined
    })
  })
  contents.on('preload-error', (_event, preloadPath, error) => {
    // preload 抛异常同样导致 window.desktop 不可用，但渲染进程侧毫无提示
    windowStats.preloadErrors += 1
    mainError('window', 'preload 脚本执行出错，window.desktop 可能不完整', error, { preloadPath })
  })
  // 渲染进程重载 / 崩了：教程录屏那一侧的状态全没了，鼠标推送和浮动控制条一起收掉
  contents.on('did-start-navigation', (details) => {
    if (details.isMainFrame && !details.isSameDocument) tutorialOwnerGone(contents)
  })
  contents.on('render-process-gone', (_event, details) => {
    tutorialOwnerGone(contents)
    windowStats.crashes += 1
    mainCount('window.renderGone')
    mainError('window', `渲染进程消失：${details.reason}`, undefined, {
      exitCode: details.exitCode,
      提示: details.reason === 'oom' ? '内存耗尽，检查是否有超大素材或内存泄漏' : undefined
    })
  })
  contents.on('unresponsive', () => {
    // 「界面卡死」的客观记录点；配合 previewLog 的耗时排行能定位到具体哪段
    windowStats.unresponsive += 1
    mainCount('window.unresponsive')
    mainLog('window', 'error', '渲染进程无响应（界面卡死）')
    logMemory('window', '无响应时刻')
  })
  contents.on('responsive', () => {
    windowStats.responsive += 1
    mainLog('window', 'info', '渲染进程恢复响应')
  })
  // Electron 35 起参数都在事件对象上（level 是 'info' | 'warning' | 'error' | 'debug'）。
  // 监听函数只能收一个参数：多写几个参数 Electron 就当成旧写法，每次启动在终端里打一条废弃警告
  contents.on('console-message', (details) => {
    // 只收 error 级：渲染进程的 console.error 已经被 errorHooks 接走了，
    // 但 preload / 框架早期的报错发生在钩子安装之前，只能在这里兜住。
    if (details.level !== 'error') return
    windowStats.consoleErrors += 1
    mainLog('window:console', 'warn', details.message.slice(0, 400), { line: details.lineNumber, source: details.sourceId.slice(-120) })
  })
  contents.on('did-create-window', (_child, details) => {
    mainLog('window', 'info', '渲染进程打开了新窗口', { url: details.url.slice(0, 200) })
  })
  contents.setWindowOpenHandler((details) => {
    mainLog('window', 'info', '拦截 window.open', { url: details.url.slice(0, 200) })
    return { action: 'deny' }
  })
  /**
   * 关窗口前拦一下未保存的修改。
   *
   * 原来这里什么都没有：随手点右上角的 ×，一整天的剪辑就没了，连一句提示都没有。
   * 「保存并退出」要走一次和渲染进程的握手 —— 主进程不知道该存到哪、也不持有工程数据，
   * 只有渲染进程能完成保存（并在没有路径时弹另存为）。
   */
  window.on('close', (event) => {
    // 界面存在 localStorage 里的东西（布局、插件窗口开着哪些 / 摆在哪、各面板的设置）先写盘：
    // Chromium 对 localStorage 写盘有频率限制，写得勤的时候最近几分钟的改动还在内存里，
    // 退出得快就丢了（2026-12-11 插件窗口重启恢复的端到端里实测：正常关窗口也会回到几分钟前的状态）
    try {
      window.webContents.session.flushStorageData()
    } catch (error) {
      mainError('window', '关窗口前 localStorage 写盘失败', error)
    }
    if (closeApproved.has(window.id)) return
    const state = dirtyByWindow.get(window.id)
    if (!state?.dirty) return
    event.preventDefault()
    /**
     * 连点两次 × 不能弹两个对话框。
     *
     * 第二次的结果是：两个 `ipcMain.once` 抢同一条回报、第一个走完 `window.close()`
     * 之后第二个还在往已销毁的窗口上 `showMessageBox` —— 那会在这个没有 catch 的
     * async IIFE 里变成未处理拒绝。
     */
    if (closeAsking.has(window.id)) {
      mainLog('window', 'debug', '关闭确认已在进行中，忽略这次点击', { windowId: window.id })
      return
    }
    closeAsking.add(window.id)
    void (async () => {
      try {
        await askAndClose(window, state, updates.installing)
      } catch (error) {
        // 对话框本身失败（窗口已销毁等）不能让窗口从此关不掉，也不能静默
        mainError('window', '关闭确认流程出错，窗口保持打开', error, { windowId: window.id })
      } finally {
        if (!window.isDestroyed()) {
          closeAsking.delete(window.id)
          if (!closeApproved.has(window.id)) updates.cancelClose()
        }
      }
    })()
  })

  window.on('closed', () => {
    dirtyByWindow.delete(window.id)
    closeApproved.delete(window.id)
    closeAsking.delete(window.id)
    // 教程录屏的浮动控制条是个单独的窗口：主窗口关了它也得关，不然「所有窗口都关了」等不来、程序退不掉
    tutorialOwnerGone(contents)
    // AI 剪辑直播的控制台和输出窗口
    closeAiLive(contents)
    // 自动发布的控制窗口和各平台窗口也一起关（不然程序退不掉）
    closeAllPublishWindows()
    // 「剪辑前先出效果图」的效果预览窗口也一起关
    closePreEditWindow()
    // 快捷工作流窗口也一起关
    closeQuickFlowWindow()
    // 抖音助手窗口也一起关（在等的转交任务一起结束）
    closeDouyinAssistant()
    mainLog('window', 'info', '主窗口已关闭')
  })

  // 只将编辑器交给工作台。网页素材等功能也会创建离屏窗口，不能凭 offscreen 判断归属。
  if (embedded) app.emit('kb-codex-editor-created', window)

  // 正式构建不认这个环境变量：否则设一下就能让软件加载别处的界面
  if (!IS_HARDENED_BUILD && process.env.ELECTRON_RENDERER_URL) {
    mainLog('window', 'info', '开发模式：加载 dev server', { url: process.env.ELECTRON_RENDERER_URL })
    void window.loadURL(process.env.ELECTRON_RENDERER_URL).catch((error: unknown) => {
      mainError('window', 'loadURL 失败（dev server 没起来？）', error, {
        url: process.env.ELECTRON_RENDERER_URL
      })
    })
  } else {
    const rendererDir = join(__dirname, '../renderer')
    const indexHtml = join(rendererDir, 'index.html')
    if (!existsSync(indexHtml)) {
      mainError('window', '渲染产物 index.html 不存在，窗口会是白屏', undefined, { indexHtml })
    }
    // 不用 loadFile：file:// 和开发态不同源，localStorage 里的界面设置读不到（见 rendererOrigin.ts）
    const url = rendererEntryUrl(rendererDir) + (embedded ? '?host=codex' : '')
    mainLog('window', 'info', '生产模式：加载本地界面', { indexHtml, url })
    void window.loadURL(url).catch((error: unknown) => {
      mainError('window', 'loadURL 失败', error, { indexHtml, url })
    })
  }
}

/** 关窗口前的三选确认 + 「保存并退出」的握手。抽出来是为了让 close 回调保持可读。 */
async function askAndClose(window: BrowserWindow, state: ProjectDirtyState, savingForUpdate: boolean): Promise<void> {
  const prompt: Electron.MessageBoxOptions = {
    type: 'warning',
    buttons: ['保存并退出', '直接退出', '取消'],
    defaultId: 0,
    cancelId: 2,
    noLink: true,
    title: '还有未保存的修改',
    message: `「${state.name || '未命名工程'}」有未保存的修改`,
    detail: state.hasPath
      ? '选择「保存并退出」会写回原来的工程文件。'
      : '这个工程还没保存过，选择「保存并退出」会先让你挑一个保存位置。'
  }
  // 更新已确认过重启。有未保存工程时只走保存握手，取消或失败都留在编辑器。
  const choice = savingForUpdate ? { response: 0 } : window.webContents.isOffscreen()
    ? await dialog.showMessageBox(prompt)
    : await dialog.showMessageBox(window, prompt)
  mainLog('window', 'info', '关闭确认', {
    选择: ['保存并退出', '直接退出', '取消'][choice.response],
    工程: state.name,
    有路径: state.hasPath
  })
  if (choice.response === 2) return
  if (choice.response === 1) {
    closeApproved.add(window.id)
    window.close()
    return
  }
  // 让渲染进程去保存，等它回报结果（60 秒兜底：大工程写盘可能很慢，但不能永远挂着）
  const done = new Promise<boolean>((resolve) => {
    /**
     * 监听要按窗口过滤，而且超时时必须摘掉。
     *
     * `ipcMain.once` 不认窗口：多窗口时 A 的保存回报会被 B 的等待抢走。
     * 超时后不 removeListener 的话，这个监听会一直挂着 ——
     * 下一次关闭确认可能被一条迟到的旧回报直接「放行」，等于绕过了确认。
     */
    const onDone = (event: Electron.IpcMainEvent, ok: boolean): void => {
      if (event.sender !== window.webContents) return
      ipcMain.removeListener(CLOSE_SAVE_DONE_CHANNEL, onDone)
      clearTimeout(timer)
      resolve(ok !== false)
    }
    const timer = setTimeout(() => {
      ipcMain.removeListener(CLOSE_SAVE_DONE_CHANNEL, onDone)
      mainCount('window.closeSaveTimeout')
      mainLog('window', 'warn', '等待渲染进程保存超时，窗口保持打开')
      resolve(false)
    }, 60_000)
    ipcMain.on(CLOSE_SAVE_DONE_CHANNEL, onDone)
  })
  window.webContents.send(SAVE_BEFORE_CLOSE_CHANNEL)
  const ok = await done
  if (!ok) {
    // 保存失败或用户在另存为对话框里取消了 —— 不能关，否则还是丢数据
    mainLog('window', 'info', '保存未完成，取消关闭')
    return
  }
  closeApproved.add(window.id)
  window.close()
}

/** 命令行模式（kb-agent.cmd → `--kb-agent setup / check …`，见 agentCli.ts）：不开窗口、不起服务，做完就退出 */
const AGENT_CLI = agentCliArgs(process.argv)

app
  .whenReady()
  .then(() => {
    if (AGENT_CLI) {
      void runAgentCli(AGENT_CLI).then(
        (code) => app.exit(code),
        () => app.exit(1)
      )
      return
    }
    mainLog('boot', 'info', 'app ready', { 启动耗时ms: Math.round(process.uptime() * 1000) })
    /**
     * 这里原来是 `Menu.setApplicationMenu(null)`。
     *
     * 那一行让**整个应用**的 Ctrl+C / Ctrl+V / Ctrl+X / Ctrl+A 全部失效 ——
     * Electron 的剪贴板快捷键是挂在应用菜单的加速器上的，菜单置空就没有接收者，
     * 连 `<input>` / `<textarea>` 里都复制粘贴不了，而且不报任何错。
     * 现在改成「挂菜单、但让菜单栏不显示」，见 editMenu.ts 的说明。
     */
    installEditMenu()
    registerMediaProtocol()
    /**
     * 素材图目录要在**任何窗口渲染之前**就进 kb-media 白名单。
     *
     * 音乐封面路径是持久化的，打开 AI 音乐窗口时会立刻拿存档里的路径去
     * `kb-media://` 取图；等到「谁扫过一次目录」才登记的话，那一批 `<img>`
     * 已经静默 403 了 —— 表现就是封面全不见。见 registerEffectAssetRoots 的说明。
     */
    registerEffectAssetRoots()
    // 随包实拍纹理（resources/mg/textures）同理：卡片式口播的纹理底按工程里存的 texDir 直接读，见 main/bundledTextures.ts
    registerBundledTextures()
    // 外部资产（resources/外部资产）同理：卡片缩略图、悬停预览、导入后的片段都直接读里面的文件
    ensureExternalAssetsRoot()
    registerExternalAssetsIpc()
    // 音效窗口「无版权音效」页（随包 素材\无版权音效）和右键「编辑名称和描述」（写进音频文件自带的标签）
    registerFreeSfxIpc()
    registerFreeMusicIpc()
    registerSfxTagsIpc()
    // 「AI 剪辑大测评」：读写测评数据、海报、承载画面、录屏延时
    registerAiEvalMediaIpc()
    registerAiEvalRunnerIpc()
    registerDesktopControlIpc()
    registerAgentInstallIpc()
    registerLeaderboardIpc()
    registerModelCardIpc()
    registerAudioUnderstandIpc()
    registerAudioCaptionIpc()
    // 资产目录同理（曲库、自定义动效、封面都可能引用资产），并把旧版自定义动效一次性复制进资产
    void initStorage()

    // MCP 接口（外部 IDE 的 Agent 控制本软件剪辑）：设置页的通道 + 主窗口执行桥的回包通道
    registerMcpIpc()
    // 第三方插件：安装 / 开关 / 开发目录 / 读插件文件（见 main/pluginFiles.ts）
    registerPluginIpc()
    // 脚本插件：kb-plugin 沙箱协议 + 跳转 / 请求兜底 + 存储、联网、文件对话框、更新检查（见 main/pluginHost.ts）
    installPluginProtocol()
    registerPluginHostIpc()

    handleLogged('gpu:status', () => probeGpu())
    handleLogged('hardware:check', () => runHardwareCheck())
    // 深度检测：每项本地 AI 实际跑一次很短的推理（串行，几分钟），进度推 hardware:deepProgress
    handleLogged('hardware:deepCheck', (event) =>
      runHardwareDeepCheck((progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('hardware:deepProgress', progress)
      })
    )
    handleLogged('hardware:deepCancel', () => cancelHardwareDeepCheck())
    handleLogged('apiSettings:get', () => loadApiSettings())
    /**
     * 存完告诉所有窗口重新读一遍。
     *
     * 各个对话窗口（剪辑 / 动效设计 / 动画 / 钢琴卷帘 / AI 画布…）挂载时各读一份 API 配置做「厂商可用吗」的判断，
     * 以前没人通知它们：在 API 配置里刚启用的厂商，对话窗口里一直显示「未启用」、发送按钮灰着，只能重启程序。
     * 主进程这边每次请求都现读文件，后端本来就认新配置，缺的只是这一声通知。
     */
    handleLogged('apiSettings:save', async (_event, settings) => {
      const saved = await saveApiSettings(settings)
      for (const win of BrowserWindow.getAllWindows()) {
        if (!win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send('apiSettings:changed')
      }
      return saved
    })
    handleLogged('motionDocs:list', () => listMotionDocs())
    handleLogged('motionDocs:save', (_event, id: string, json: string, options?: MotionDocSaveOptions) =>
      saveMotionDoc(id, json, options)
    )
    handleLogged('motionDocs:delete', (_event, id: string) => deleteMotionDoc(id))
    // 笔画艺术字：渲染进程逐帧同步绘制（导出也是），汉字笔画数据只能同步给（见 main/hanziStrokes.ts）
    onLogged('hanzi:strokes', (event, chars: string) => {
      event.returnValue = readHanziStrokes(chars)
    })
    // MG 场景：AI 写的 HTML 动画 → 独立渲染进程逐帧截图 → 视频片段（见 main/mgScene.ts）
    handleLogged('mgScene:save', (_event, request: MgSceneSaveRequest) => saveMgScene(request))
    handleLogged('mgScene:read', (_event, id: string) => readMgScene(id))
    handleLogged('mgScene:list', () => listMgScenes())
    handleLogged('mgScene:delete', (_event, id: string) => deleteMgScene(id))
    handleLogged('mgScene:objects', (_event, request: MgObjectRequest) => mgSceneObjects(request))
    handleLogged('mgScene:frames', (_event, request: MgFramesRequest) => mgSceneFrames(request))
    handleLogged('mgScene:render', (event, request: MgRenderRequest) =>
      renderMgScene(request, (progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('mgScene:progress', progress)
      })
    )
    handleLogged('mgScene:cancel', (_event, id: string) => cancelMgScene(id))
    handleLogged('mgScene:attachAudio', (_event, request: MgAttachAudioRequest) => attachMgSceneAudio(request))
    handleLogged('mgScene:example', (_event, name?: string) => mgSceneExamples(typeof name === 'string' ? name : undefined))
    handleLogged('mgScene:styleAudio', (_event, name: string) => mgStyleAudio(String(name ?? '')))
    handleLogged('mgScene:iconSearch', (_event, query: string, limit?: number) => mgIconSearch(String(query ?? ''), typeof limit === 'number' ? limit : 40))
    handleLogged('mgScene:kitDoc', (_event, name: string) => mgKitDoc(String(name ?? '')))
    handleLogged('mgScene:studio', (_event, req: MgStudioRequest) => mgStudio(req && req.action === 'validate' ? { action: 'validate', spec: req.spec } : { action: 'catalog' }))
    // MG 地图数据包（中国行政区划 / 历史疆域）：用户同意后才下载，见 shared/mgData.ts
    handleLogged('mgData:list', () => mgDataList())
    handleLogged('mgData:install', (event, request: MgDataInstallRequest) =>
      mgDataInstall(request, (progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('mgData:progress', progress)
      })
    )
    handleLogged('motionDocs:toAsset', (_event, id: string) => saveMotionDocAsAsset(id))
    handleLogged('motionDocs:dir', () => motionDocsDir())
    // 手绘动画：逐帧动画文档（工程缓存 / 资产 的「手绘动画」目录，见 main/animDocFiles.ts）
    handleLogged('animDocs:list', () => listAnimDocs())
    handleLogged('animDocs:save', (_event, id: string, json: string, options?: { scope?: 'asset' | 'cache'; noOverwrite?: boolean }) =>
      saveAnimDoc(String(id ?? ''), String(json ?? ''), options ?? {})
    )
    handleLogged('animDocs:delete', (_event, id: string) => deleteAnimDoc(String(id ?? '')))
    handleLogged('animDocs:toAsset', (_event, id: string) => saveAnimDocAsAsset(String(id ?? '')))
    /**
     * 自定义技能（<资产>\技能\<slug>\SKILL.md，见 main/skillFiles.ts）。
     * 导入 / 导出的对话框在主进程弹：路径由用户亲手挑，不接受渲染进程传来的任意路径。
     */
    handleLogged('skills:list', () => listSkillFiles())
    handleLogged('skills:save', (_event, request: SkillSaveRequest) => saveSkillFile(request))
    handleLogged('skills:delete', (_event, slug: string) => deleteSkillFile(String(slug ?? '')))
    handleLogged('skills:import', async (event, kind?: 'dir' | 'file') => {
      const window = BrowserWindow.fromWebContents(event.sender)
      const result = await showOpen('skills:import', window, {
        title: kind === 'file' ? '导入技能（选择 SKILL.md 或 .md 文件，可多选）' : '导入技能（选择技能文件夹，可多选）',
        properties: kind === 'file' ? ['openFile', 'multiSelections'] : ['openDirectory', 'multiSelections'],
        filters: kind === 'file' ? [{ name: 'Markdown', extensions: ['md'] }] : undefined
      })
      if (result.canceled || !result.filePaths.length) return { ok: false, message: '已取消', imported: [], failed: [] }
      return importSkillPaths(result.filePaths)
    })
    handleLogged('skills:export', async (event, slug: string) => {
      const window = BrowserWindow.fromWebContents(event.sender)
      const result = await showOpen('skills:export', window, {
        title: `导出技能「${String(slug ?? '')}」到哪个文件夹`,
        properties: ['openDirectory', 'createDirectory']
      })
      const target = result.filePaths[0]
      if (result.canceled || !target) return { ok: false, message: '已取消' }
      return exportSkillTo(String(slug ?? ''), target)
    })
    handleLogged('skills:openDir', () => openSkillsDir())
    /**
     * 通用「另存为文本」：对话导出成 Markdown 之类。路径由用户在保存框里挑，内容限 20MB。
     */
    handleLogged(
      'dialog:saveText',
      async (
        event,
        request: { title?: string; defaultName?: string; content: string; filters?: { name: string; extensions: string[] }[] }
      ) => {
        const content = typeof request?.content === 'string' ? request.content : ''
        if (!content) return { ok: false, message: '内容是空的' }
        if (content.length > 20_000_000) return { ok: false, message: '内容太大（超过 2000 万字）' }
        const window = BrowserWindow.fromWebContents(event.sender)
        const safeName = String(request.defaultName ?? '导出.md').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120)
        const result = await showSave('dialog:saveText', window, {
          title: request.title ?? '另存为',
          defaultPath: join(app.getPath('documents'), safeName),
          filters: request.filters ?? [{ name: 'Markdown', extensions: ['md'] }, { name: '文本', extensions: ['txt'] }]
        })
        if (result.canceled || !result.filePath) return { ok: false, message: '已取消' }
        try {
          await writeFile(result.filePath, content, 'utf8')
          mainLog('dialog:saveText', 'info', '已另存为文本', { path: result.filePath, 字数: content.length })
          return { ok: true, path: result.filePath, message: `已保存到 ${result.filePath}` }
        } catch (error) {
          mainError('dialog:saveText', '另存为文本失败', error, { path: result.filePath })
          return { ok: false, message: error instanceof Error ? error.message : '写文件失败' }
        }
      }
    )
    /**
     * 工程缓存 / 资产（见 main/storage.ts）。
     * 渲染进程在工程路径变化时推 setProject；设置页读 info、按分类 clear / open；
     * 「保存为资产」走 saveAsset（只复制，不删缓存那份）。
     */
    handleLogged('storage:setProject', (_event, dir: string | null, options?: { carryFrom?: string | null }) =>
      setActiveProjectDir(dir, options ?? {})
    )
    handleLogged('storage:firstProjectPath', (_event, name: string) => firstProjectPath(name))
    handleLogged('storage:info', () => storageInfo())
    handleLogged('storage:clear', (_event, scope: string, id: string) => clearStorage(scope, id))
    handleLogged('storage:open', (_event, scope: string, id?: string) => openStorageDir(scope, id))
    handleLogged('storage:saveAsset', (_event, request: { path: string; category: GeneratedCategory; name?: string }) =>
      saveAsAsset(request?.path, request?.category, request?.name)
    )
    handleLogged('storage:writeFile', (_event, request: StorageWriteRequest) => writeStorageFile(request))
    handleLogged('storage:setAssetRoot', (_event, dir: string, copyExisting?: boolean) =>
      setAssetRootDir(dir, Boolean(copyExisting))
    )
    handleLogged('storage:setCacheRoot', (_event, dir: string | null, moveExisting?: boolean) =>
      setCacheRootDir(typeof dir === 'string' ? dir : null, Boolean(moveExisting))
    )
    handleLogged('storage:migrateLegacyCache', () => migrateLegacyCache())
    // 「教程（实验）」录屏：录制源 + 鼠标推送 + 浮动控制条；录到的数据分块写盘，结束时重封装（见 tutorialRecorder.ts）
    handleLogged('tutorial:prepare', (event, source: TutorialSource) => prepareTutorial(event.sender, source === 'screen' ? 'screen' : 'window'))
    handleLogged('tutorial:begin', (_event, stem: string) => beginTutorialFile(typeof stem === 'string' ? stem : ''))
    handleLogged('tutorial:chunk', (_event, id: string, data: Uint8Array) => writeTutorialChunk(id, data))
    handleLogged('tutorial:finish', (_event, id: string) => finishTutorialFile(id))
    handleLogged('tutorial:cancelFile', (_event, id: string) => cancelTutorialFile(id))
    handleLogged('tutorial:toMp4', (_event, path: string, fps: number, cuts?: [number, number, number][]) => convertTutorialToMp4(typeof path === 'string' ? path : '', Number(fps), cuts))
    handleLogged('tutorial:status', (_event, state: TutorialBarState) => updateTutorialBar(state))
    handleLogged('tutorial:end', () => endTutorial())
    // 素材识别：只解关键帧量画面变化，判断是不是镜头基本不切的口播（决定按句子还是按间隔抽帧）
    handleLogged('media:visualChange', (_event, request: VisualChangeRequest) => probeVisualChange(request))
    // 音画分离成文件：视频的音轨导出成音频素材 / 去掉声音的视频（产物在工程缓存「音频处理」里）
    handleLogged('media:splitStreams', async (_event, request: StreamSplitRequest) => {
      const result = await splitMediaStreams(request)
      if (result.ok && result.path) registerMediaFiles([result.path])
      return result
    })
    /**
     * 重启程序（换总缓存目录之后）。走正常的 quit：有未保存的修改时关窗口那一步照样会问要不要保存，
     * 用户在那里点了取消就不会退出（重启标记留着，下次正常退出时再重启一次）。
     */
    handleLogged('app:relaunch', () => {
      mainLog('app', 'info', '按用户要求重启程序')
      app.relaunch()
      app.quit()
      return true
    })
    handleLogged('storage:exists', (_event, paths: string[]) => existsMany(paths))
    handleLogged('storage:classify', (_event, paths: string[]) => classifyPaths(paths))
    handleLogged('frameSeq:extract', (_event, request: FrameSequenceRequest) => extractFrameSequence(request))
    handleLogged('frameSeq:read', (_event, request: FrameBatchRequest) => readFrameBatch(request))
    handleLogged('frameSeq:clear', (_event, assetId: string) => clearFrameSequence(assetId))
    // 学习复刻：参考视频按帧间隔抽帧 + 镜头检测（落在工程缓存 → 学习复刻）
    handleLogged('learn:extract', (_event, request: LearnExtractRequest) => extractLearnFrames(request))
    handleLogged('learn:read', (_event, request: LearnReadRequest) => readLearnFrames(request))
    // 停止按钮：kill 正在跑的抽帧 ffmpeg（不给 sessionId 就停掉所有正在抽的）
    handleLogged('learn:cancel', (_event, sessionId?: string) =>
      cancelLearnExtract(typeof sessionId === 'string' ? sessionId : undefined)
    )
    handleLogged('apiSettings:test', (_event, id: ApiProviderId, draft?: unknown) => testApiProvider(id, draft))
    handleLogged('apiSettings:localInventory', async () => localModelInventory(await loadApiSettings()))
    handleLogged('apiSettings:listModels', (_event, id: ApiProviderId, draft?: unknown) =>
      listApiModels(id, draft)
    )
    handleLogged(AGENT_MODELS_CHANNEL, async (_event, id: string) => queryAgentModels(await localAgent(id)))
    handleLogged(AGENT_SETUP_CHANNEL, (_event, setup: AgentSetup) => configureAgents(setup))
    handleLogged('agent:chat', (_event, request: AgentChatRequest) => runAgentChat(request))
    // 流式对话：事件走 agent:streamEvent 单向推，invoke 的返回值只是收尾用的汇总
    handleLogged(AGENT_STREAM_CHANNEL, (event, request: AgentStreamRequest) =>
      runAgentChatStream(request, (streamEvent) => {
        // 窗口已经关了还在推事件会抛 "Object has been destroyed"
        if (event.sender.isDestroyed()) return
        event.sender.send(AGENT_STREAM_EVENT_CHANNEL, {
          streamId: request.streamId,
          event: streamEvent
        } satisfies AgentStreamPacket)
      })
    )
    handleLogged(AGENT_STREAM_ABORT_CHANNEL, (_event, streamId: string) =>
      streamId ? abortAgentStream(streamId) : abortAllAgentStreams() > 0
    )
    connectInferenceQueue((state) => {
      for (const win of BrowserWindow.getAllWindows()) {
        if (!win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send('inference:changed', state)
      }
    }, () => {
      const reason = '释放空闲模型占用，等待本地任务'
      stopSdServer(reason)
      stopLlamaServer(reason)
      releaseLipSyncGpu(reason)
      releaseAudioCaptionGpu(reason)
      return disposeSam(true)
    })
    handleLogged('inference:snapshot', () => localInference.snapshot())
    handleLogged('inference:cancel', (_event, id: string) => localInference.cancel(id))
    handleLogged('asr:transcribe', (event, request: AsrRequest) =>
      transcribeAssetQueued(request, (progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('asr:progress', { ...progress, requestId: request.requestId })
      })
    )
    handleLogged('asr:extractFrames', (_event, request: ExtractFramesRequest) => extractAssetFrames(request))
    // 「直接识别视频」那一档：把素材切一段压小成 base64，供对话请求当 video_url 发出去
    handleLogged('vision:packVideo', (_event, request: VisionVideoRequest) => packVisionVideo(request))
    // 让模型「听」素材：抽音轨压成 16k 单声道 mp3 的 base64，当 input_audio 发出去
    handleLogged(
      'vision:packAudio',
      (_event, request: { sourcePath: string; startSec?: number; durationSec?: number }) =>
        packVisionAudio(request)
    )
    // 读文档/表格的文字内容（当文案或数据源），不是导入成素材。
    // 两个入口口径不同：doc:read 给 AI 工具（路径是模型给的：只认已知文档扩展名、拒绝隐藏目录 / 密钥 / 程序数据目录）；
    // doc:readAttachment 给用户在对话框里亲手附的文件（不认识的扩展名也按内容嗅探）
    handleLogged('doc:read', (_event, filePath: string, options?: { offset?: number }) =>
      readDocumentText(filePath, { offset: options?.offset, source: 'agent' })
    )
    handleLogged('doc:readAttachment', (_event, filePath: string) => readDocumentText(filePath, { source: 'attachment' }))
    // 快照只交还给发起请求的主窗口，避免图片内容写入 IPC 诊断日志。
    ipcMain.handle('asset:capture-editor-frame', captureEditorFrame)
    // 画面定格：把渲染/抽帧得到的 base64 图片存成素材文件
    handleLogged(
      'asset:save-frame',
      async (
        _event,
        request: {
          dataBase64: string
          name: string
          projectDir?: string
          /** 落到工程缓存的哪个分类，默认定格。封面导出传 cover、合成帧传 compositeFrame */
          category?: GeneratedCategory
          /** 扩展名，默认 .jpg（封面要 .png 才保得住透明） */
          ext?: string
        }
      ) => {
        const useProjectDir = Boolean(request.projectDir && existsSync(request.projectDir))
        if (request.projectDir && !useProjectDir) {
          // 工程目录不存在会落到当前工程（或未保存工程）的缓存里，用户在那个工程文件夹里找不到
          mainLog('asset:save-frame', 'warn', '请求带的工程目录不存在，改存到当前工程缓存', {
            projectDir: request.projectDir
          })
        }
        try {
          const category: GeneratedCategory = isGeneratedCategory(request.category) ? request.category : 'freezeFrame'
          const root = projectCacheDir(category, useProjectDir ? (request.projectDir as string) : undefined)
          await mkdir(root, { recursive: true })
          const ext = /^\.(jpe?g|png|webp)$/i.test(request.ext ?? '') ? (request.ext as string).toLowerCase() : '.jpg'
          const safe =
            request.name
              .replace(/\.(jpe?g|png|webp)$/i, '')
              .replace(/[\\/:*?"<>|]+/g, '_')
              .slice(0, 40) || 'frame'
          const target = join(root, safe + '-' + Date.now() + ext)
          const buffer = Buffer.from(request.dataBase64, 'base64')
          if (!buffer.length) {
            // base64 解不出内容 → 会写出一个 0 字节 jpg，之后当素材用会到处报错
            mainError('asset:save-frame', 'base64 解码后为空，拒绝写入空文件', undefined, {
              name: request.name,
              base64长度: request.dataBase64?.length ?? 0
            })
            return { ok: false, path: '', message: '定格数据为空' }
          }
          await writeFile(target, buffer)
          mainLog('asset:save-frame', 'info', '定格画面已保存', { target, 字节: buffer.length })
          return { ok: true, path: target, message: '已保存定格画面' }
        } catch (error) {
          mainCount('asset.saveFrame.failed')
          mainError('asset:save-frame', '保存定格画面失败', error, {
            name: request.name,
            projectDir: request.projectDir
          })
          return {
            ok: false,
            path: '',
            message: error instanceof Error ? error.message : '保存定格画面失败'
          }
        }
      }
    )
    // TTS：本地 audio.cpp + 云端（豆包 / OpenAI / Gemini / 千问）
    // 产物统一搬进当前工程缓存的「AI配音」（引擎仍写 ASCII 暂存目录，见 main/storage.ts）
    handleLogged('tts:generate', async (_event, request: TtsRequest) =>
      adoptResultPaths(await ttsGenerate(request), 'aiVoice')
    )
    handleLogged('tts:ready', (_event, engineId: string) => ttsEngineReady(engineId))
    /**
     * 云端音色复刻 / 设计（MiniMax / 豆包 / 千问，见 main/voiceCreate.ts）。
     * 试听音频搬进工程缓存「AI配音」，和合成出来的配音放一起。
     */
    handleLogged('voice:create', async (_event, request: VoiceCreateRequest) => {
      const result = await createCloudVoice(request)
      if (!result.ok || !result.voice?.demoPath) return result
      const adopted = await adoptResultPaths({ ok: true, path: result.voice.demoPath }, 'aiVoice')
      return { ...result, voice: { ...result.voice, demoPath: adopted.path ?? result.voice.demoPath } }
    })
    handleLogged('voice:delete', (_event, request: VoiceDeleteRequest) => deleteCloudVoice(request))
    handleLogged('voice:listMinimax', () => listMinimaxVoices())
    // 音色库（TTS 窗口「音色」页）：随包音色、把参考音频存成音色、试听缓存（见 main/voiceBank.ts）
    handleLogged('voice:builtin', () => listBuiltinVoices())
    handleLogged('voice:saveRef', (_event, request: { sourcePath: string; code: string }) => saveReferenceVoice(request))
    handleLogged('voice:prepareClone', (_event, request: PrepareCloneRequest) => prepareVoiceClone(request))
    handleLogged('voice:deleteRef', (_event, path: string) => deleteReferenceVoice(path))
    handleLogged('tts:preview', (_event, request: TtsRequest, cacheKey: string) => ttsPreview(request, cacheKey))
    handleLogged('asset:waveform', (_event, filePath: string, buckets?: number) =>
      extractWaveform(filePath, buckets)
    )
    // 带 RMS 的完整波形：时间线上画片段波形用（只有峰值画出来是一块实心矩形）
    handleLogged('pause:wave', (_event, file: string, from: number, to: number) => pauseWave(file, from, to))
    handleLogged('pause:samples', (_event, file: string, from: number, to: number) => pauseSamples(file, from, to))
    handleLogged('asset:lipBands', (_event, filePath: string, block: number) => extractLipBands(filePath, block))
    handleLogged('asset:lipStudio', (_event,req:Parameters<typeof lipStudio>[0]) => lipStudio(req))
    handleLogged('asset:liveLip', (_event, req: Parameters<typeof liveLipRead>[0]) => liveLipRead(req))
    handleLogged('asset:waveformDetail', (_event, filePath: string, buckets?: number) =>
      extractWaveformDetail(filePath, buckets)
    )
    // 片段缩略图的雪碧图：一次 ffmpeg pass 出一张网格图并落盘，见 shared/filmstrip.ts
    handleLogged('asset:filmstripSheet', (_event, request: FilmstripSheetRequest) =>
      buildFilmstripSheet(request)
    )
    // 转场缩略预览：素材定位 + 小视频缓存
    handleLogged('effectPreview:sources', () => effectPreviewSources())
    handleLogged('effectPreview:pool', () => effectImagePool())
    handleLogged('transitionPreview:info', () => transitionPreviewInfo())
    handleLogged('transitionPreview:list', () => listTransitionPreviews())
    handleLogged('transitionPreview:write', (_event, id: string, bytes: Uint8Array) =>
      writeTransitionPreview(id, bytes)
    )
    handleLogged('transitionPreview:clear', () => clearTransitionPreviews())
    handleLogged('canvas:generate', (event, request: CanvasImageRequest) => {
      // 出图产物从 temp\kb-canvas 搬进当前工程缓存（AI 图像 / 分镜图 / 封面，由请求方指定分类）
      const category: GeneratedCategory = isGeneratedCategory(request?.storageCategory)
        ? request.storageCategory
        : 'aiImage'
      /**
       * 云端出图不进 sd 的串行队列：它不占显卡，排在一张本地 1024² 后面干等几分钟没有道理；
       * 进度也按 requestId 单独推（本地那条的 sink 是全局一份，靠「同一时刻只有一个在跑」才成立）。
       */
      if (request?.engine === 'cloud') {
        const requestId = String(request.requestId ?? '').trim()
        const controller = new AbortController()
        if (requestId) cloudImageJobs.set(requestId, controller)
        return generateCloudImage(
          request,
          (progress) => {
            if (requestId && !event.sender.isDestroyed()) {
              event.sender.send('canvas:generateProgress', { requestId, ...progress })
            }
          },
          controller.signal
        )
          .then((result) => adoptResultPaths(result, category))
          .finally(() => {
            if (requestId) cloudImageJobs.delete(requestId)
          })
      }
      // 进度推给发起这次请求的那个窗口。sd 出图是串行队列，同一时刻只有一个在跑，
      // 所以这里直接覆盖 sink 是安全的
      return generateCanvasImageQueued(request, (progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('canvas:generateProgress', progress)
      }).then((result) => adoptResultPaths(result, category))
    })
    handleLogged('canvas:generateCancel', (_event, requestId: string) => {
      const cloud = cloudImageJobs.get(String(requestId ?? ''))
      if (cloud) {
        cloud.abort()
        return true
      }
      return cancelCanvasImage(requestId)
    })
    /**
     * 云端生视频（见 main/videoGen.ts）：一次调用从提交跑到下载完（几十秒到十几分钟），
     * 进度单向推 videoGen:progress，成片搬进工程缓存「AI视频」。
     */
    handleLogged('videoGen:generate', async (event, request: VideoGenRequest) =>
      adoptResultPaths(
        await generateVideo(request, (progress) => {
          if (!event.sender.isDestroyed()) event.sender.send('videoGen:progress', progress)
        }),
        'aiVideo'
      )
    )
    handleLogged('videoGen:resume', async (event, request: VideoGenResumeRequest) =>
      adoptResultPaths(
        await resumeVideoGen(request, (progress) => {
          if (!event.sender.isDestroyed()) event.sender.send('videoGen:progress', progress)
        }),
        'aiVideo'
      )
    )
    handleLogged('videoGen:cancel', (_event, requestId: string) => cancelVideoGen(String(requestId ?? '')))
    /**
     * 云端配乐（MiniMax music-3.0 / 2.6 / 翻唱、千问 Fun-Music，见 main/cloudMusic.ts）：
     * 同步接口，一次等整首歌出来；成品和本地 YuE 一样搬进工程缓存「AI音乐」。
     */
    handleLogged('cloudMusic:generate', async (_event, request: CloudMusicRequest) =>
      adoptResultPaths(await generateCloudMusic(request), 'aiMusic')
    )
    // MiniMax 歌词生成：配乐窗口的「AI 写词」
    handleLogged('cloudMusic:lyrics', (_event, request: CloudLyricsRequest) => generateCloudLyrics(request))
    // 画布节点无损图像操作（裁剪/放大）：ffmpeg 落文件，节点只存路径
    handleLogged('canvas:transformImage', async (_event, request: ImageTransformRequest) => {
      const result = await transformImage(request)
      // 调用方自己指定了输出目录就尊重它，否则进工程缓存的「图像编辑」
      return request?.outputDir ? result : adoptResultPaths(result, 'imageEdit')
    })
    // 局部重绘的蒙版：渲染层画完把 PNG 字节送过来落盘，sd-cli 只吃文件路径
    handleLogged('canvas:writeMask', (_event, bytes: Uint8Array) => writeMaskPng(bytes))
    // 风格资产（LoRA / IP-Adapter / CLIP Vision / ControlNet）：LoRA 节点的下拉要列真实文件
    handleLogged('canvas:listStyleAssets', () => listSdStyleAssets())
    // 构图控制图（线稿 / 软边缘 / 线框）：纯 ffmpeg 滤镜，不需要模型
    handleLogged('canvas:preprocessImage', async (_event, request: ImagePreprocessRequest) =>
      adoptResultPaths(await preprocessImage(request), 'imageEdit')
    )
    handleLogged('yue:generate', async (_event, request: YueMusicRequest) =>
      adoptResultPaths(
        await audioCppRunQueued({
          task: 'gen',
          // 家族按模型推断（yue2 / heartmula / ace_step）：原来写死 yue2，选了别的歌曲模型也被当 YuE2 跑
          text: request.lyrics,
          lyrics: request.lyrics,
          durationSec: request.durationSec,
          style: request.style,
          cot: request.cot,
          seed: request.seed,
          steps: request.steps,
          modelId: request.modelId,
          // 时长与采样参数统一由 shared 里的换算产出，界面显示的秒数和引擎收到的 token 数同源
          requestOptions: yueSamplingOptions(request)
        }),
        'aiMusic'
      )
    )
    handleLogged('audio:run', async (_event, request: AudioCppRequest) => {
      const result = await audioCppRunQueued(request)
      /**
       * 产出音频的任务搬进工程缓存；识别 / VAD / 对齐只产出文字与时间戳，不搬。
       * gen 按家族分：yue 是音乐，其余（Stable Audio 等）是音效。
       */
      const category: GeneratedCategory | null =
        request.task === 'gen'
          ? /^yue/i.test(request.family ?? '')
            ? 'aiMusic'
            : 'aiSfx'
          : request.task === 'tts'
            ? 'aiVoice'
            : request.task === 'sep' || request.task === 'vc' || request.task === 's2s'
              ? 'audioProcess'
              : null
      return category ? adoptResultPaths(result, category) : result
    })
    /**
     * AI 音效生成。
     *
     * 单独一个通道而不是让渲染层直接调 `audio:run`：参数键要按**模型家族**走
     * （同一个「时长」在三个家族里分别叫 duration_seconds / duration_sec，见 shared/sfxAudio.ts），
     * 而引擎对未知 request-option 是整次拒绝的。把这份映射收在主进程里，渲染层只描述意图。
     */
    handleLogged('sfx:generate', async (_event, request: SfxGenerateRequest): Promise<SfxGenerateResult> => {
      const prompt = request.prompt?.trim() ?? ''
      if (!prompt) return { ok: false, message: '先写一句音效提示词' }
      const modelId = request.modelId?.trim() || ''
      const family = sfxFamilyOfModel(modelId)
      if (!family) {
        return {
          ok: false,
          message: modelId
            ? `「${modelId}」不是音效模型。可选：Stable Audio 3 Small SFX / ControlFoley / MiDashengLM-Gen`
            : '先选一个音效模型（在「API 配置 → audio.cpp」里下载 Stable Audio 3 Small SFX）'
        }
      }
      const spec = SFX_FAMILY_SPECS[family]
      if (request.videoPath?.trim() && !spec.video) {
        return { ok: false, message: `${spec.label} 不支持跟画面生成，想按视频配音请换 ControlFoley` }
      }
      const result = await audioCppRunQueued({
        task: 'gen',
        family,
        modelId,
        text: prompt,
        /**
         * `steps` 和 `seed` 刻意**不**走 AudioCppRequest 的顶层字段，全部塞进 requestOptions ——
         * 顶层那两个字段有自己的兜底和夹取逻辑（给 yue2 调的），音效的范围按家族各不相同，
         * 两套夹取叠在一起会把值悄悄改掉。
         */
        requestOptions: sfxRequestOptions(spec, request)
      })
      const adopted = await adoptResultPaths(result, 'aiSfx')
      return {
        ok: adopted.ok,
        path: adopted.path,
        message: adopted.ok ? `已生成音效（${spec.label}）` : adopted.message,
        family,
        modelId,
        seed: request.seed
      }
    })
    // 歌词强制对齐：分离人声 → 转 16k → align → 归拢成 LRC
    handleLogged('lyric:align', (_event, request: LyricAlignRequest) => alignLyricsQueued(request))
    /**
     * 故事板分镜图的持久化。出图产物落在可清理的临时目录，
     * 故事板把选定的那张另存到自己目录，否则 24 小时后整片变空白。
     */
    handleLogged('storyboard:keepImage', (_event, path: string) => keepStoryboardImage(path))
    handleLogged('storyboard:dropImage', (_event, path: string) => dropStoryboardImage(path))
    /**
     * 这台机器上 ffmpeg 真有的编码器名单。
     * 导出弹窗用它过滤选项 —— 不然会列出 libx264 这种 LGPL 构建里不存在的编码器，
     * 用户选了要等到导出最后一步才报 Unknown encoder。
     */
    handleLogged('export:codecs', async () => availableCodecNames(await ffmpegEncoderList()))
    handleLogged('generated:keep', (_event, path: string) => keepGeneratedAsset(path))
    handleLogged('generated:writeAudio', (_event, name: string, bytes: Uint8Array, category?: unknown) =>
      writeGeneratedAudio(name, bytes, category)
    )
    // 时间线工具栏「旁白」录音：wav 字节写进资产目录「旁白录音」（见 narration.ts）
    handleLogged('narration:save', (_event, stem: string, bytes: Uint8Array) => saveNarration(stem, bytes))
    // SoundFont 音色库：清单 + 导入（文件框在主进程弹，复制进资产目录「音色库」）
    // 导入 / 下载完成后告诉所有窗口（主窗口的音效页和独立的 AI 音乐窗口各有一份音色库清单）
    const soundfontsChanged = (): void => {
      for (const win of BrowserWindow.getAllWindows()) {
        if (!win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send('soundfont:changed')
      }
    }
    handleLogged('soundfont:list', () => listSoundFonts())
    handleLogged('soundfont:import', async (event) => {
      const result = await importSoundFonts(BrowserWindow.fromWebContents(event.sender))
      if (result.items.length) soundfontsChanged()
      return result
    })
    // 免费可商用音色库：清单 + 下载（只认清单里的 id，地址和许可都在 shared/soundfontCatalog.ts 里写死）
    handleLogged('soundfont:catalog', () => listSoundFontCatalog())
    handleLogged('soundfont:download', async (event, id: string) => {
      const result = await downloadSoundFontFromCatalog(String(id ?? ''), (progress) => {
        // 窗口已经关了还在推事件会抛 "Object has been destroyed"
        if (!event.sender.isDestroyed()) event.sender.send('soundfont:downloadProgress', progress)
      })
      if (result.ok) soundfontsChanged()
      return result
    })
    // 引擎下载（sherpa CPU 版 / sd CUDA 版 / CUDA 12 运行库）：只认 shared/enginePacks.ts 清单里的 id，地址和 sha256 都写死在那里
    handleLogged('engines:list', () => listEngines())
    // 一键下载模型前看一眼空间：模型和引擎都装在 libRoot（安装版 = 用户数据下的 lib，不是开发机路径）
    handleLogged('engines:diskFree', async () => {
      const { statfsSync, readdirSync } = await import('node:fs')
      const { libRoot } = await listEngines()
      /**
       * 「已经能用」的引擎不只是程序下载的那几个包：自己编译 / 别处装好的、设置里已经指过去的也算，
       * 不然一键下载会让用户再下一遍用不上的东西（开发机上 sherpa 是自编 CUDA 版、CUDA 运行库跟着生图引擎放在别的目录）。
       */
      const have = { sherpaBinary: false, cudaRuntime: false }
      try {
        const { loadApiSettings } = await import('./apiSettingsStore')
        const st = await loadApiSettings()
        const sherpaBin = st.providers.sherpa?.fields.binaryPath?.trim()
        have.sherpaBinary = Boolean(sherpaBin && existsSync(sherpaBin))
        const yueEngine = st.providers.yue?.fields.engineDir?.trim()
        const dirs = [st.providers.sd?.fields.runtimeDir, st.providers.sd?.fields.engineDir, yueEngine && join(yueEngine, 'build', 'bin'), join(libRoot, 'cudart-cu12-win-x64'), process.env.CUDA_PATH && join(process.env.CUDA_PATH, 'bin'), ...(process.env.PATH ?? '').split(';')].filter(
          (d): d is string => Boolean(d && d.trim())
        )
        const hasAll = (d: string): boolean => existsSync(join(d, 'cudart64_12.dll')) && existsSync(join(d, 'cublas64_12.dll'))
        let found = dirs.some(hasAll)
        // 库根下按名字找（cudart-sd-bin-win-cu12-x64 这类随生图引擎来的运行库）
        if (!found) {
          try {
            found = readdirSync(libRoot).filter((n) => /cudart|cuda/i.test(n)).some((n) => hasAll(join(libRoot, n)))
          } catch {
            found = false
          }
        }
        have.cudaRuntime = found
      } catch {
        /* 读不到设置就只按引擎包判断 */
      }
      try {
        const s = statfsSync(libRoot)
        return { ok: true, dir: libRoot, freeBytes: Number(s.bavail) * Number(s.bsize), have }
      } catch {
        return { ok: false, dir: libRoot, freeBytes: -1, have }
      }
    })
    handleLogged('engines:download', (event, id: string) =>
      downloadEngine(String(id ?? ''), (progress) => {
        // 窗口已经关了还在推事件会抛 "Object has been destroyed"
        if (!event.sender.isDestroyed()) event.sender.send('engines:downloadProgress', progress)
      })
    )
    // 钢琴卷帘：导入 / 导出 .mid（两个文件框都在主进程弹）
    handleLogged('pianoRoll:openMidi', (event) => openMidiFile(BrowserWindow.fromWebContents(event.sender)))
    handleLogged('pianoRoll:saveMidi', (event, request: MidiSaveRequest) => saveMidiFile(BrowserWindow.fromWebContents(event.sender), request))
    /**
     * 文章 / 故事 → 结构化分镜。两步 LLM（抽实体 → 切分镜），长文按段分块串着跑。
     * 进度单向推到 storyboard:breakdownProgress，invoke 的返回值是最终结果。
     */
    handleLogged('storyboard:breakdown', (event, request: StoryBreakdownRequest) =>
      breakdownStory(request, (progress) => {
        // 窗口已经关了还在推事件会抛 "Object has been destroyed"
        if (event.sender.isDestroyed()) return
        event.sender.send('storyboard:breakdownProgress', progress)
      })
    )
    handleLogged('matting:apply', (event, request: MattingApplyRequest) =>
      applyMattingQueued(request, (progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('matting:progress', progress)
      })
    )
    // 叫停一个抠像任务（3D合成「AI 抠像」节点的取消；按请求里的 jobId）
    handleLogged('matting:cancel', (_event, jobId: unknown) => cancelMatting(jobId))
    /**
     * 智能抠像（SAM 2.1 视频分割，见 main/samService.ts）：推理在 worker 线程里，主线程只转发。
     * 跟踪结果写进当前工程缓存的抠像目录，路径由主进程定。
     */
    handleLogged('sam:status', () => samStatus())
    handleLogged('sam:download', (event) =>
      samDownload((progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('sam:downloadProgress', progress)
      })
    )
    handleLogged('sam:segment', (_event, request: SamSegmentRequest) => modelResult('sam', () => samSegment(request)))
    // 色彩分割的候选区域：一张图里一个个完整的物体（一个苹果、一扇窗）
    handleLogged('sam:propose', (_event, request: SamProposeRequest) => modelResult('sam', () => samPropose(request)))
    handleLogged('sam:track', (event, request: SamTrackRequest) =>
      modelResult('sam', () => samTrack(request, (progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('sam:trackProgress', progress)
      }), request?.jobId, request?.path)
    )
    handleLogged('sam:cancel', (_event, jobId: string) => localInference.cancelKey('sam:' + String(jobId ?? '').slice(0, 80)) || samCancel(String(jobId ?? '')))
    /**
     * AI 对口型（见 main/lipSyncService.ts）：MuseTalk 在 worker 线程里（DirectML），LatentSync / TBDub 是外部备用引擎。
     * 成片写进当前工程缓存的「AI 视频」目录，路径由主进程定。
     */
    handleLogged('lipsync:status', () => lipSyncStatus())
    handleLogged('lipsync:download', (event) =>
      lipSyncDownload((progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('lipsync:downloadProgress', progress)
      })
    )
    handleLogged('lipsync:downloadCancel', () => lipSyncDownloadCancel())
    handleLogged('lipsync:run', (event, request: LipSyncRequest) =>
      lipSyncRun(request, (progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('lipsync:progress', progress)
      })
    )
    handleLogged('lipsync:cancel', (_event, jobId: string) => lipSyncCancel(String(jobId ?? '')))
    // 一键配置外部备用（LatentSync / TBDub，见 main/lipSync/externalSetup.ts）：用户点了、确认许可后才下载
    handleLogged('lipsync:setup', (event, targets: LipSyncSetupTarget[]) =>
      lipSyncSetup(Array.isArray(targets) ? targets : [], (progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('lipsync:setupProgress', progress)
      })
    )
    handleLogged('lipsync:setupCancel', () => lipSyncSetupCancel())
    // 3D合成「摄像机跟踪」：COLMAP 子进程（引擎包 colmap-cpu），中间文件在临时目录、跑完即删，见 main/colmapService.ts
    // 3D合成导入模型：选文件 / 放行拖进来的模型目录 / Blender 工程转 GLB（见 main/blenderService.ts）
    handleLogged('scene3d:pickModel', (event) => pickModelFile(BrowserWindow.fromWebContents(event.sender)))
    handleLogged('scene3d:grantModel', (_event, path: unknown) => grantModelFile(path))
    handleLogged('scene3d:blendToGlb', (_event, path: unknown) => blendToGlb(typeof path === 'string' ? path : ''))
    // 实验功能「方块人口播」（Ice Cube 插件）：配音 + 词级时间 → Blender 方块角色出片（见 iceCubeService.ts）
    registerAiLiveIpc()
    // 实验功能「自动发布」：独立窗口 + 各平台内嵌浏览器，按脚本模拟鼠标键盘发布、可定时（见 main/autoPublish）
    registerAutoPublishIpc()
    registerAccountDesk()
    // 「剪辑前先出效果图」：AI 试剪出的效果图在单独的「效果预览」窗口里看、写意见、确认（见 preEditWindow.ts）
    registerPreEditIpc()
    // 实验功能「快捷工作流」：按场景做好的一条龙出片窗口（见 quickFlowWindow.ts）
    registerQuickFlowIpc()
    // 实验功能「抖音助手」：抖音官方接口的发布 / 复盘 / 评论 / 搜索 + 自己的 AI 对话框（见 main/douyinAssistant）
    registerDouyinAssistantIpc()
    // 直播评论识别：截图交给 Windows 自带的文字识别（见 liveOcr.ts）
    handleLogged('liveOcr:status', (_event, engine: unknown) => liveOcrStatus(engine === 'windows' ? 'windows' : 'paddle'))
    handleLogged('liveOcr:sources', () => liveOcrSources())
    handleLogged('liveOcr:recognize', (_event, bytes: unknown, engine: unknown) => modelResult('ocr', () => liveOcrRecognize(bytes instanceof Uint8Array ? bytes : new Uint8Array(0), engine === 'windows' ? 'windows' : 'paddle')))
    handleLogged('icecube:status', () => iceCubeStatus())
    handleLogged('icecube:install', (_event, force: unknown) => installIceCube(force === true))
    handleLogged('icecube:config', (_event, cfg: IceCubeConfig) => setIceCubeConfig(cfg && typeof cfg === 'object' ? cfg : {}))
    handleLogged('icecube:render', (event, req: IceCubeRenderRequest) =>
      renderIceCube(req, (progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('icecube:progress', progress)
      })
    )
    handleLogged('icecube:cancel', (_event, id: unknown) => cancelIceCube(typeof id === 'string' ? id : ''))
    // 实验功能「Blender 角色唱歌」（角色主播插件 kb_character_host）：歌 + 歌词对齐 + 节拍 → Blender 角色唱歌出片（见 blenderSingerService.ts）
    handleLogged('airSuitMv:command', (_event, req: Record<string, unknown>) => airSuitMv(req ?? {}))
    handleLogged('interior:run', (event, req: Record<string, unknown>) =>
      runInterior(req, (message) => {
        if (!event.sender.isDestroyed()) event.sender.send('interior:progress', { id: req.id, message })
      })
    )
    handleLogged('interior:cancel', (_event, id: string) => cancelInterior(id))
    handleLogged('podcastBalls:rig',async (_event, req:import('../shared/ballRig').BallRigInput) =>
      (await import('./ballRigService')).renderBallRig(req))
    handleLogged('podcastBalls:visual', async (_event, title:string, part:number, version?:string) =>
      (await import('./ballVisuals')).readBallVisual(title,part,version))
    handleLogged('podcastBalls:make', (_event, req) => makePodcastBalls(req))
    handleLogged('classAudio:prepare', (_event, lesson) => prepareClassAudio(lesson))
    handleLogged('podcastBalls:open', (_event, action) => openPodcastBalls(action))
    handleLogged('pig2d:make', (_event, req) => makePig2d(req))
    handleLogged('blenderSinger:status', (_event, blend: unknown) => blenderSingerStatus(typeof blend === 'string' ? blend : undefined))
    handleLogged('blenderSinger:install', (_event, force: unknown) => installBlenderSinger(force === true))
    handleLogged('blenderSinger:config', (_event, cfg: BlenderSingerConfig) => setBlenderSingerConfig(cfg && typeof cfg === 'object' ? cfg : {}))
    handleLogged('blenderSinger:prepareAudio', (_event, path: unknown) => prepareBlenderSingerAudio(typeof path === 'string' ? path : ''))
    handleLogged('blenderSinger:savePlan', (_event, plan: BlenderSingerPlan) => saveBlenderSingerPlan(plan))
    handleLogged('blenderSinger:render', (event, req: BlenderSingerRenderRequest) =>
      renderBlenderSinger(req, (progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('blenderSinger:progress', progress)
      })
    )
    handleLogged('blenderSinger:cancel', (_event, id: unknown) => cancelBlenderSinger(typeof id === 'string' ? id : ''))
    // 角色主播（make_character_talk）：渲染进程逐帧画，这边 ffmpeg 编码（见 characterHostService.ts）
    handleLogged('visual:draw', (event,req:import('../shared/visualScene').NativeDrawing) => visualBridge(event.sender,req))
    handleLogged('characterHost:begin', (_event, req: HostEncodeStart) => beginHostEncode(req))
    handleLogged('characterHost:frame', (_event, jobId: unknown, frame: unknown) => writeHostFrame(typeof jobId === 'string' ? jobId : '', frame as Uint8Array))
    handleLogged('characterHost:finish', (_event, jobId: unknown, frames: unknown) => finishHostEncode(typeof jobId === 'string' ? jobId : '', Number(frames)))
    handleLogged('characterHost:cancel', (_event, jobId: unknown) => cancelHostEncode(typeof jobId === 'string' ? jobId : ''))
    handleLogged('characterHost:cutMatte', (_event, req: HostMatteCut) => cutHostMatte(req))
    // MetaHuman 主播（make_metahuman_talk）：调虚幻引擎「数字人演播室」插件的本机出片接口（见 metahumanService.ts）
    handleLogged('metahuman:status', () => metahumanStatus())
    handleLogged('metahuman:characters', () => metahumanCharacters())
    handleLogged('metahuman:submit', (_event, req: MetahumanTalkRequest) => metahumanSubmit(req))
    handleLogged('metahuman:job', (_event, jobId: unknown) => metahumanJob(typeof jobId === 'string' ? jobId : ''))
    handleLogged('metahuman:cancel', (_event, jobId: unknown) => metahumanCancel(typeof jobId === 'string' ? jobId : ''))
    handleLogged('metahuman:adopt', (_event, paths: unknown) => metahumanAdopt(Array.isArray(paths) ? (paths as string[]) : []))
    // 实验功能「MetaHuman 数字人主播」设置页：随包插件装进虚幻引擎 / 工程（见 metahumanInstall.ts）
    handleLogged('metahuman:setupStatus', () => metahumanSetupStatus())
    handleLogged('metahuman:pickEngine', () => metahumanPickEngine())
    handleLogged('metahuman:pickProject', () => metahumanPickProject())
    handleLogged('metahuman:install', (_event, target: MetahumanInstallTarget) => metahumanInstall(target))
    // GSmotion 风格库只读取声明数据，不调用外部脚本。
    handleLogged('gs:pick', () => pickGs())
    handleLogged('gs:install', (_event, path: string) => installGs(path))
    handleLogged('gs:list', () => listGs())
    handleLogged('gs:load', (_event, key: string, preview: boolean) => loadGs(key, preview))
    handleLogged('gs:direct', async (_event, data: unknown) => (await import('./gsDirector')).directGs(data))
    handleLogged('gs:export', (_event, key: string) => exportGs(key))
    handleLogged('gs:remove', (_event, key: string) => removeGs(key))
    // MotionGit .motion 模板（见 motionTemplates.ts）：导入、列表、环境检查、执行模板自己的运行脚本、往实例里写文件 / 放素材
    handleLogged('motion:import', (_event, path: unknown) => importMotionTemplate(typeof path === 'string' ? path : ''))
    handleLogged('motion:list', () => listMotionTemplates())
    handleLogged('motion:pick', (event) => pickMotionFiles(BrowserWindow.fromWebContents(event.sender)))
    handleLogged('motion:remove', (_event, key: unknown) => removeMotionTemplate(typeof key === 'string' ? key : ''))
    handleLogged('motion:status', () => motionHostStatus())
    handleLogged('motion:run', (event, req: MotionRunRequest) =>
      runMotion(req && typeof req === 'object' ? req : ({} as MotionRunRequest), (progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('motion:progress', progress)
      })
    )
    handleLogged('motion:cancel', (_event, runId: unknown) => cancelMotionRun(typeof runId === 'string' ? runId : ''))
    handleLogged('motion:write', (_event, req: MotionWriteRequest) => writeMotionFile(req && typeof req === 'object' ? req : ({} as MotionWriteRequest)))
    handleLogged('motion:stage', (_event, req: MotionStageRequest) => stageMotionMedia(req && typeof req === 'object' ? req : ({} as MotionStageRequest)))
    ensureMotionDirs()
    handleLogged('scene3d:blenderStatus', () => blenderStatus())
    handleLogged('scene3d:setBlenderPath', (_event, path: unknown) => setBlenderPath(typeof path === 'string' ? path : ''))
    handleLogged('camtrack:colmap', (event, request: ColmapTrackRequest) =>
      colmapTrack(request, (progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('camtrack:colmapProgress', progress)
      })
    )
    handleLogged('camtrack:colmapCancel', (_event, jobId: string) => colmapCancel(String(jobId ?? '')))
    // 这台电脑上 COLMAP 能怎么跑：CPU 版 / N 卡加速版装没装、这次会不会用显卡、还要下载多少（属性面板显示、决定下哪个包）
    handleLogged('camtrack:colmapEngine', () => colmapEngineStatus())
    // 五官识别（478 点，美颜 / 人脸变形用）：逐帧点写进工程缓存（.kbface），见 main/faceMeshService.ts
    handleLogged('facemesh:track', (event, request: FaceMeshTrackRequest) =>
      modelResult('face', () => faceMeshTrack(request, (progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('facemesh:progress', progress)
      }), request?.jobId, request?.path)
    )
    handleLogged('facemesh:cancel', (_event, jobId: string) => localInference.cancelKey('face:' + String(jobId ?? '').slice(0, 80)) || faceMeshCancel(String(jobId ?? '')))
    // 旁人说话检测（听声音）：sherpa-onnx 说话人分离，只有 find_other_speakers 工具会调，见 main/speakerDiarize.ts
    handleLogged('speakers:diarize', (_event, request: SpeakerDiarizeRequest) => modelResult('speaker', () => speakerDiarize(request)))
    handleLogged('speakers:status', () => speakerModelsStatus())
    handleLogged('speakers:download', (event) =>
      speakerModelsDownload((p) => {
        if (!event.sender.isDestroyed()) event.sender.send('speakers:downloadProgress', p)
      })
    )
    handleLogged('facemesh:image', (_event, path: string) => modelResult('face', () => faceMeshImage(String(path ?? ''))))
    // 视频扒谱（钢琴卷帘视频 → MIDI）：标定 + 逐帧识别都在 worker 线程里，进度推到 pianoVideo:progress，见 main/pianoVideoService.ts
    handleLogged('pianoVideo:calibrate', (event, request: PianoVideoCalibrateRequest) =>
      modelResult('piano', () => pianoVideoCalibrate(request, (progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('pianoVideo:progress', progress)
      }), request?.jobId, request?.path)
    )
    handleLogged('pianoVideo:transcribe', (event, request: PianoVideoTranscribeRequest) =>
      modelResult('piano', () => pianoVideoTranscribe(request, (progress) => {
        if (!event.sender.isDestroyed()) event.sender.send('pianoVideo:progress', progress)
      }), request?.jobId, request?.path)
    )
    handleLogged('pianoVideo:cancel', (_event, jobId: string) => localInference.cancelKey('piano:' + String(jobId ?? '').slice(0, 80)) || pianoVideoCancel(String(jobId ?? '')))
    // 贴纸抠图：一张图片 → 去掉纯色 / 棋盘格假透明底、裁掉留白的透明 PNG（make_reel_scene 给 sticker 用，见 main/stickerCutout.ts）
    handleLogged('media:cutoutSticker', (_event, path: string, method?: MattingApplyRequest['aiMethod'], algorithm?: MattingApplyRequest['algorithm']) => cutoutSticker(path, method, algorithm))
    // 封面一键抠图：一张图 → 同样大小的透明 PNG（抠人像 / 抠主体，不裁边），见 main/coverCutout.ts
    handleLogged('cover:cutout', (_event, request: CoverCutoutRequest) => cutoutCoverImage(request))
    // 封面 AI 自定义抠像：窗口用的预览图 / 把窗口里的遮罩合成成同样大小的透明 PNG，见 main/coverMatte.ts
    handleLogged('cover:maskSource', (_event, request: CoverMaskSourceRequest) => coverMaskSource(request))
    handleLogged('cover:maskApply', (_event, request: CoverMaskApplyRequest) => coverMaskApply(request))
    // 照片深度图（万物生长按远近拆景物）：一张图 → 8 位近度 PNG，推理在 worker 线程里，见 main/depthService.ts
    handleLogged('media:depthMap', (_event, request: DepthMapRequest) => depthMap(request))
    // AI 节拍检测（Beat This!，随包模型）：一首歌 → 拍点 + 强拍 + 速度，推理在 worker 线程里，见 main/beatService.ts
    handleLogged('media:beatTrack', (_event, request: BeatTrackRequest) => beatTrack(request))
    // 人脸检测（YuNet）：make_reel_scene 的排版检查要知道贴纸 / 照片底里的脸在哪（字不能压脸），见 main/faceDetect.ts
    handleLogged('media:detectFaces', (_event, path: string) => detectFaces(path))
    // 人脸模型字节：视频跟踪（渲染进程 OpenCV Worker 逐帧跑 YuNet）用，见 renderer/lib/cv
    handleLogged('media:faceModel', () => faceModelBytes())
    handleLogged('media:trackEyes', (event, req: EyeTrackRequest) => {
      const sender = event.sender
      return trackVideoEyes(req, (p) => {
        if (!sender.isDestroyed()) sender.send('media:eyeProgress', p)
      }, () => {
        if (sender.isDestroyed()) throw new Error('编辑窗口已关闭，停止眼线检测')
      })
    })
    // 随包实拍纹理目录（卡片式口播的纹理底）：目录 + 文件名，目录已在启动时进白名单，见 main/bundledTextures.ts
    handleLogged('media:bundledTextures', () => bundledTextures())
    // 代理素材：预览专用低分辨率副本。导出永远读原始文件，与这里无关。
    handleLogged('proxy:ensure', (event, request: ProxyRequest) =>
      ensureProxies(request, (progress) => {
        // 窗口在转码过程中被关掉时 send 会抛，不能让它把整条队列带崩
        try {
          event.sender.send('proxy:progress', progress)
        } catch (error) {
          mainLog('proxy', 'debug', '推送代理进度失败（窗口可能已关闭）', {
            detail: error instanceof Error ? error.message : String(error)
          })
        }
      })
    )
    handleLogged('proxy:cancel', () => {
      cancelProxyQueue()
      return true
    })
    handleLogged('proxy:stats', () => proxyStats())
    handleLogged('proxy:clear', () => clearProxyCache())
    handleLogged(
      'apiSettings:downloadModel',
      (event, id: ApiProviderId, modelId: string, draft?: unknown) =>
        downloadApiModel(id, modelId, draft, (progress) => {
          event.sender.send('apiSettings:downloadProgress', progress)
        })
    )
    handleLogged('fonts:list', () => listFontPacks())
    handleLogged('fonts:installed', () => installedFontFiles())
    handleLogged('fonts:download', (event, packId: string) =>
      downloadFontPack(packId, (progress) => {
        event.sender.send('fonts:progress', progress)
      })
    )
    handleLogged('fonts:remove', (_event, packId: string) => removeFontPack(packId))
    handleLogged('fonts:dir', () => fontsDir())
    /**
     * 打开随包的第三方许可清单（「关于 → 开源组件」）。
     * 路径由主进程自己算、只开这一个固定文件：shell:open 只放行 http(s)，不能用来开本地文件。
     * 开发态没有打包产物，退回仓库里 packaging 生成的那份（out/licenses）。
     */
    handleLogged('app:openLicenses', async () => {
      const candidates = [
        join(process.resourcesPath ?? '', 'licenses', 'THIRD-PARTY-LICENSES.txt'),
        join(app.getAppPath(), 'out', 'licenses', 'THIRD-PARTY-LICENSES.txt')
      ]
      const file = candidates.find((path) => existsSync(path))
      if (!file) {
        mainLog('app', 'warn', '找不到第三方许可清单', { 查过: candidates })
        return { ok: false as const, message: '这个版本里没有找到许可清单文件（licenses/THIRD-PARTY-LICENSES.txt）' }
      }
      const problem = await shell.openPath(file)
      if (problem) {
        mainLog('app', 'warn', '打开许可清单失败', { file, problem })
        return { ok: false as const, message: `打不开许可清单：${problem}` }
      }
      mainLog('app', 'info', '打开第三方许可清单', { file })
      return { ok: true as const, message: '' }
    })

    handleLogged('shell:open', (_event, url: string) => {
      if (typeof url === 'string' && /^https?:\/\//.test(url)) {
        mainLog('shell:open', 'info', '用外部浏览器打开链接', { url: url.slice(0, 200) })
        return shell.openExternal(url)
      }
      // 非 http(s) 一律拒绝（防止 file:// 之类被利用），但要留痕
      mainLog('shell:open', 'warn', '拒绝打开非 http(s) 链接', { url: String(url).slice(0, 200) })
      return undefined
    })
    handleLogged(
      'dialog:pickPath',
      async (
        event,
        options?: { type?: 'file' | 'directory'; title?: string; filters?: { name: string; extensions: string[] }[] }
      ) => {
        const window = BrowserWindow.fromWebContents(event.sender)
        const type = options?.type === 'file' ? 'file' : 'directory'
        const result = await showOpen('dialog:pickPath', window, {
          title: options?.title ?? (type === 'file' ? '选择文件' : '选择目录'),
          properties: type === 'file' ? ['openFile'] : ['openDirectory'],
          filters: options?.filters
        })
        if (result.canceled) return null
        const picked = result.filePaths[0] ?? null
        // 用户亲手挑的媒体文件要能被渲染进程读（封面导入、对话附图）；只放行这一个文件，不放行目录
        if (picked && type === 'file') registerMediaFiles([picked])
        return picked
      }
    )
    /**
     * 多选文件（对话框的「＋ 附件」一次挑几个）。
     *
     * 和 pickPath 分开：pickPath 的 `string | null` 契约已经有很多调用方在用。
     * 选中的媒体文件照样只放行文件本身（registerMediaFiles 内部只认媒体扩展名）。
     */
    handleLogged(
      'dialog:pickPaths',
      async (event, options?: { title?: string; filters?: { name: string; extensions: string[] }[] }) => {
        const window = BrowserWindow.fromWebContents(event.sender)
        const result = await showOpen('dialog:pickPaths', window, {
          title: options?.title ?? '选择文件',
          properties: ['openFile', 'multiSelections'],
          filters: options?.filters
        })
        if (result.canceled) return []
        const picked = result.filePaths.slice(0, 20)
        if (picked.length) registerMediaFiles(picked)
        return picked
      }
    )
    // 导出封面：先弹保存对话框（选位置 + 格式），渲染进程按格式渲染好再写（见 main/coverFiles.ts）
    handleLogged('cover:pick-save', async (event, request: CoverPickSaveRequest) =>
      pickCoverSavePath(BrowserWindow.fromWebContents(event.sender), request)
    )
    handleLogged('cover:write', async (_event, request: CoverWriteRequest) => writeCoverOutput(request))
    // 模板库（视频模板 / 封面模板）：存在资产目录「模板」下，见 main/templateLibrary.ts
    handleLogged('templates:list', (_event, kind: unknown) => listTemplates(kind))
    handleLogged('templates:save', (_event, request: TemplateSaveRequest) => saveTemplate(request))
    handleLogged('templates:load', (_event, kind: unknown, id: unknown) => loadTemplate(kind, id))
    handleLogged('templates:materialize', (_event, request: TemplateMaterializeRequest) => materializeTemplate(request))
    handleLogged('templates:rename', (_event, kind: unknown, id: unknown, name: unknown) => renameTemplate(kind, id, name))
    handleLogged('templates:remove', (_event, kind: unknown, id: unknown) => removeTemplate(kind, id))
    handleLogged('templates:reveal', (_event, kind: unknown, id?: unknown) => revealTemplate(kind, id))
    handleLogged('templates:export', (event, request: TemplateExportRequest) =>
      exportTemplate(BrowserWindow.fromWebContents(event.sender), request)
    )
    handleLogged('templates:import', (event, kind: unknown) => importTemplate(BrowserWindow.fromWebContents(event.sender), kind))
    // 对话窗口「技能 → 效果预览」的小样片（素材\技能预览，见 main/skillPreview.ts）
    handleLogged('skillPreview:list', () => listSkillPreviews())
    // 拖进来的文件（对话框、封面）：拖放是用户动作，但路径是渲染进程拿到的，只放行媒体文件本身
    handleLogged('media:grant', (_event, paths: unknown) =>
      registerMediaFiles(Array.isArray(paths) ? paths.filter((item): item is string => typeof item === 'string').slice(0, 50) : [])
    )

    handleLogged('media:import', async (event, fps: number) => {
      const window = BrowserWindow.fromWebContents(event.sender)
      const result = await showOpen('media:import', window, {
        title: '导入素材',
        properties: ['openFile', 'multiSelections'],
        filters: IMPORT_DIALOG_FILTERS
      })
      if (result.canceled) return { assets: [], errors: [] }
      return probeMany(result.filePaths, fps)
    })

    /**
     * 导入整个文件夹（可多选）。
     *
     * 为什么要单独一个 handler 而不是给 media:import 的 properties 加 openDirectory：
     * Windows 和 Linux 的系统对话框**不支持同时选文件和目录**，两个一起传只有第一个生效。
     * 所以只能分成两个入口，由界面上两个按钮各走一条。
     */
    handleLogged('media:import-folder', async (event, fps: number) => {
      const window = BrowserWindow.fromWebContents(event.sender)
      const result = await showOpen('media:import-folder', window, {
        title: '导入素材文件夹（子文件夹会一起导入）',
        properties: ['openDirectory', 'multiSelections']
      })
      if (result.canceled) return { assets: [], errors: [] }
      return probeMany(result.filePaths, fps)
    })

    registerDouyinDownload()

    // ── 联网素材：搜索 / 下载 / 截图（见 webMedia.ts）──
    handleLogged('webMedia:search', (_event, request: WebMediaSearchRequest) => searchWebMedia(request))
    handleLogged('webMedia:fetch', (_event, request: WebMediaFetchRequest) => fetchWebMedia(request))
    handleLogged('webMedia:inspect', (_event, request: WebMediaInspectRequest) => inspectWebMedia(request))
    // 按频道 / 博主找素材：频道里搜、列投稿、按题材找频道（见 webChannel.ts）
    handleLogged('webMedia:browseChannel', (_event, request: WebChannelRequest) => browseWebChannel(request))
    handleLogged('webMedia:status', () => webMediaStatus())
    handleLogged('webMedia:sources', (_event, paths: string[]) => readWebMediaSources(Array.isArray(paths) ? paths : []))
    handleLogged('webMedia:checkFootage', (_event, path: string) => checkWebFootage(path))
    // 时间线上的老素材去台标 / 水印 / 字带：处理过的副本写在原文件旁边（见 footageOverlay.ts）
    handleLogged('webMedia:cleanFootage', (_event, request: WebFootageCleanRequest) => cleanWebFootageFile(request))
    handleLogged('webMedia:getSettings', () => getWebMediaSettings())
    handleLogged('webMedia:setSettings', (_event, patch: Partial<WebMediaSettings>) => setWebMediaSettings(patch))
    handleLogged('webMedia:installYtDlp', () => installYtDlp())

    // ── 写稿资料：文献 / 百科 / 新闻检索、读网页正文、同题材参考视频（见 research.ts）──
    handleLogged('research:search', (_event, request: ResearchRequest) => searchResearch(request))
    handleLogged('research:article', (_event, request: ArticleRequest) => readWebArticle(request))
    // GitHub 项目推荐：仓库资料 + 录网页（隐藏窗口分屏截图 + 元素位置，见 repoTour.ts）
    handleLogged('repoTour:info', (_event, request: RepoInfoRequest) => repoTourInfo(request))
    handleLogged('repoTour:capture', (_event, request: TourPageRequest) => captureTourPage(request))
    handleLogged('repoTour:example', (_event, request: TourExampleRequest) => captureTourExample(request))
    handleLogged('research:referenceVideos', (_event, request: ReferenceVideoRequest) => findReferenceVideos(request))
    // 把一条视频当资料读（字幕 / 下音频待转写，见 videoSource.ts）；联网找真实录音的音效（见 webSfx.ts）
    handleLogged('research:video', (_event, request: VideoSourceRequest) => readVideoSource(request))
    handleLogged('webSfx:search', (_event, request: WebSfxSearchRequest) => searchWebSfx(request))
    handleLogged('webSfx:fetch', (_event, request: WebSfxFetchRequest) => fetchWebSfx(request))

    handleLogged('media:import-paths', async (_event, filePaths: string[], fps: number) => {
      if (!Array.isArray(filePaths)) {
        // 拖拽路径拿不到时会传成 undefined，导入静默无效
        mainLog('media:import', 'warn', '传入的路径不是数组，按空处理', { 实际类型: typeof filePaths })
        return { assets: [], errors: [] }
      }
      return probeMany(filePaths, fps)
    })

    /**
     * 另存为 / 首次保存：弹对话框选路径。
     *
     * 和 `project:save-to` 分开两个通道，是因为「保存」和「另存为」在用户心里是
     * 两件不同的事。原来只有这一条通道且无条件弹框，等于**没有真正的保存** ——
     * 每按一次 Ctrl+S 都要再点一遍对话框，projectFilePath 存了也没人用。
     */
    handleLogged('project:save-as', async (event, project: Project, suggestedPath?: string) => {
      const window = BrowserWindow.fromWebContents(event.sender)
      const target = await pickProjectSavePath(window, project, suggestedPath)
      if (!target) return null
      const saved = await saveProjectToPath(project, target)
      return {
        path: saved.path,
        bytes: saved.bytes,
        savedAt: saved.meta.savedAt,
        coverPaths: saved.coverPaths,
        mediaPaths: saved.mediaPaths,
        mediaCopied: saved.mediaCopied,
        mediaBytes: saved.mediaBytes,
        sourceWarnings: saved.sourceWarnings,
        mediaFailed: saved.mediaFailed
      }
    })

    /** 静默保存到已有路径（Ctrl+S 的常规路径，不弹任何窗）。 */
    handleLogged('project:save-to', async (_event, project: Project, path: string) => {
      if (!path) throw new Error('没有给定保存路径')
      const saved = await saveProjectToPath(project, path).catch((error: unknown) => {
        if (error instanceof ProjectNameConflict) {
          return { ok: false as const, reason: 'name-conflict' as const, message: error.message }
        }
        throw error
      })
      if ('reason' in saved) return saved
      return {
        path: saved.path,
        bytes: saved.bytes,
        savedAt: saved.meta.savedAt,
        coverPaths: saved.coverPaths,
        mediaPaths: saved.mediaPaths,
        mediaCopied: saved.mediaCopied,
        mediaBytes: saved.mediaBytes,
        sourceWarnings: saved.sourceWarnings,
        mediaFailed: saved.mediaFailed
      }
    })

    handleLogged('project:open', async (event) => {
      const window = BrowserWindow.fromWebContents(event.sender)
      const result = await showOpen('project:open', window, {
        title: '打开工程',
        properties: ['openFile'],
        filters: PROJECT_OPEN_FILTERS
      })
      if (result.canceled || !result.filePaths[0]) return null
      return readProjectFile(result.filePaths[0])
    })

    /** 按路径打开（最近项目列表、恢复草稿、命令行参数都走这条）。 */
    handleLogged('project:open-path', async (_event, path: string) => {
      if (!path) throw new Error('没有给定工程路径')
      return readProjectFile(path)
    })

    /**
     * 素材重链接：用户指一个文件夹，在里面（含子目录）找回失链素材。
     *
     * 打开工程时已经自动试过一轮（工程目录 + 历史导入目录），走到这里说明素材
     * 搬到了程序猜不到的地方 —— 比如换了台机器、从别人那里拷来的工程。
     */
    handleLogged('project:relink-folder', async (event, project: Project, folder?: string) => {
      const missing = findMissingAssets(project)
      if (!missing.length) {
        return { fixed: [], stillMissing: [], scannedDirs: 0, message: '没有失链的素材' }
      }
      let dir = folder?.trim() ?? ''
      if (!dir) {
        const picked = await showOpen('project:relink', BrowserWindow.fromWebContents(event.sender), {
          title: `选择素材所在的文件夹（还有 ${missing.length} 个素材找不到）`,
          properties: ['openDirectory']
        })
        if (picked.canceled || !picked.filePaths.length) {
          return { fixed: [], stillMissing: missing, scannedDirs: 0, message: '已取消' }
        }
        dir = picked.filePaths[0]
      }
      return relinkFromFolder(missing, dir)
    })

    /** 只体检不修：素材面板上想显示「哪些素材丢了」时用。 */
    handleLogged('project:missing-assets', async (_event, project: Project) => findMissingAssets(project))

    handleLogged('project:recent-list', async () => listRecentProjects())
    handleLogged('project:recent-forget', async (_event, path: string) => forgetRecentProject(path))
    handleLogged('project:recent-clear', async () => {
      await clearRecentProjects()
      return []
    })
    /** 最近项目的缩略图（开始页的卡片滚进视野才要）。只给最近列表里的工程做，不替任意路径读文件、跑 ffmpeg */
    handleLogged('project:recent-thumb', async (_event, path: string) => {
      if (typeof path !== 'string' || !path || !(await isRecentProjectPath(path))) return { ok: false, reason: '不在最近项目列表里' }
      return recentProjectThumb(path)
    })

    /** 自动保存草稿：只写 userData/autosave，绝不覆盖用户的正式存档。 */
    handleLogged('project:autosave', async (_event, project: Project, originPath?: string) =>
      writeAutosave(project, originPath || undefined)
    )
    handleLogged('project:autosave-list', async () => listAutosaves())
    handleLogged('project:autosave-drop', async (_event, path: string) => {
      await dropAutosave(path)
      return listAutosaves()
    })

    /**
     * 渲染进程同步「有未保存修改」。
     *
     * 主进程不能直接读渲染进程的 store，而关窗口的拦截点在主进程 ——
     * 所以脏状态必须由渲染进程主动推过来缓存一份。
     */
    handleLogged('project:set-dirty', async (event, state: ProjectDirtyState) => {
      const window = BrowserWindow.fromWebContents(event.sender)
      if (window) dirtyByWindow.set(window.id, state)
      return true
    })

    /** 在文件管理器里定位工程文件（最近项目列表的右键菜单用）。 */
    handleLogged('project:reveal', async (_event, path: string) => {
      if (!path || !existsSync(path)) return false
      shell.showItemInFolder(path)
      return true
    })

    /**
     * 通用确认框，返回被点中的按钮下标（-1 = 异常）。
     *
     * 为什么不用渲染进程的 `window.confirm`：它只有「确定 / 取消」两个选项。
     * 「有未保存修改」这个场景必须是三选（保存后继续 / 不保存继续 / 取消），
     * 用两选的 confirm 就一定会丢掉最常用的那一个。
     */
    handleLogged(
      'dialog:confirm',
      async (
        event,
        options: {
          title: string
          message: string
          detail?: string
          buttons: string[]
          defaultId?: number
          cancelId?: number
          type?: 'none' | 'info' | 'error' | 'question' | 'warning'
        }
      ) => {
        const window = BrowserWindow.fromWebContents(event.sender)
        const buttons = options.buttons?.length ? options.buttons : ['确定', '取消']
        // 端到端自检（只有测试构建 + --enable-automation 才认）：按脚本回答，不弹原生框
        const scripted = scriptedConfirmAnswer(options.message)
        if (scripted !== null) return scripted
        const payload: Electron.MessageBoxOptions = {
          type: options.type ?? 'warning',
          title: options.title,
          message: options.message,
          detail: options.detail,
          buttons,
          defaultId: options.defaultId ?? 0,
          cancelId: options.cancelId ?? buttons.length - 1,
          noLink: true
        }
        const result = window && !window.webContents.isOffscreen()
          ? await dialog.showMessageBox(window, payload)
          : await dialog.showMessageBox(payload)
        mainLog('dialog:confirm', 'info', '确认框结果', {
          message: options.message,
          选择: buttons[result.response] ?? result.response
        })
        return result.response
      }
    )

    handleLogged(
      'export:render',
      async (
        event,
        payload: {
          project: Project
          encoder: 'nvenc' | 'software'
          videoBitrate?: string
          timelineIds?: string[]
          settings?: ExportSettings
          onClash?: 'ask' | 'rename'
          outputDir?: string
        }
      ) => {
        const window = BrowserWindow.fromWebContents(event.sender)
        const ids =
          payload.timelineIds?.length ? payload.timelineIds : [payload.project.activeTimelineId]
        // 容器由导出设置决定；没给设置时退回 mp4（老调用方，例如 AI 的 export_video 工具）
        const ext = payload.settings?.container ?? 'mp4'
        mainLog('export:render', 'info', '收到导出请求', {
          时间线数: ids.length,
          时间线: ids,
          encoder: payload.encoder,
          videoBitrate: payload.videoBitrate,
          容器: ext,
          有完整设置: Boolean(payload.settings)
        })

        // 成品直接写进导出目录（导出窗口里设的），文件名 = 时间线名；目录里有同名文件时先问一次覆盖还是改名
        const targets = await resolveExportTargets(
          window,
          ids.map((id) => getTimeline(payload.project, id).name),
          ext,
          // 外部 AI 开着「自动执行」时不弹框，直接自动改名（AI 工具 export_video 的 mode:'fast'）
          payload.onClash === 'rename' ? 'rename' : 'ask',
          payload.outputDir
        )
        if (targets.canceled) {
          mainLog('export:render', 'info', '导出被取消', { 原因: targets.message })
          return { canceled: true }
        }
        const outputs: string[] = []
        for (let index = 0; index < ids.length; index += 1) {
          const outputPath = targets.paths[index] as string
          if (ids.length > 1) {
            mainLog('export:render', 'info', `批量导出 ${index + 1}/${ids.length}`, { 输出: outputPath })
          }
          await exportProject({
            project: payload.project,
            outputPath,
            encoder: payload.encoder,
            mode: 'ffmpeg',
            timelineId: ids[index],
            // 这两项原来被丢在这里：于是导出弹窗里的容器/分辨率/缩放/帧率/码率模式/音频
            // 全是死设置，只有「硬件 vs 软件」这一个二元位真正影响输出
            videoBitrate: payload.videoBitrate,
            settings: payload.settings
          })
          // 同名封面只能写在导出过的视频旁边（见 coverFiles.ts）
          rememberExportOutput(outputPath)
          outputs.push(outputPath)
        }
        if (ids.length > 1) mainLog('export:render', 'info', '批量导出完成', { 数量: outputs.length, 目录: targets.dir })
        // outputs：每条的真实文件路径（文件名是这里拼的，渲染进程自己算不出来），同名封面要用
        return {
          canceled: false,
          outputPath: ids.length === 1 ? outputs[0] : targets.dir,
          outputs,
          count: ids.length,
          renamed: targets.renamed,
          note: targets.note
        }
      }
    )

    /**
     * 完整合成导出：逐帧渲染管道。
     *
     * 三个通道一组用：begin 建管道 → frame 逐帧推 → finish 收尾（混音 + 合流）。
     * 画面由渲染进程用预览引擎画（主进程没有 DOM/WebGL，复用不了那一万多行效果实现），
     * 所以帧数据必须过一次 IPC。invoke 的「等主进程处理完才 resolve」天然就是背压。
     */
    handleLogged(
      'export:composite-begin',
      async (
        event,
        payload: {
          project: Project
          settings: ExportSettings
          timelineId?: string
          /** 给了就直接用（批量导出时由调用方算好文件名），没给则弹保存对话框 */
          outputPath?: string
          /** 导出到这一帧为止（裁掉画面结束后只剩声音的尾巴） */
          endFrame?: number
          endFadeSec?: number
        }
      ) => {
        let outputPath = payload.outputPath
        if (!outputPath) {
          // 调用方没算路径（界面和 AI 工具都会先走 export:targets，这里是兜底）：同样写进导出目录
          const window = BrowserWindow.fromWebContents(event.sender)
          const timeline = getTimeline(payload.project, payload.timelineId)
          const targets = await resolveExportTargets(window, [timeline.name], payload.settings.container)
          if (targets.canceled) return { canceled: true as const }
          outputPath = targets.paths[0] as string
        }
        const info = await beginCompositeJob({
          project: payload.project,
          settings: payload.settings,
          timelineId: payload.timelineId,
          outputPath,
          endFrame: typeof payload.endFrame === 'number' ? payload.endFrame : undefined,
          endFadeSec: typeof payload.endFadeSec === 'number' ? payload.endFadeSec : undefined
        })
        return { canceled: false as const, ...info, outputPath }
      }
    )

    /**
     * 导出目录（导出窗口顶部那一行，见 main/exportDir.ts）。
     * 目录由主进程定、存在主进程（userData\storage-settings.json）；打开目录也只打开这一个，不接受渲染进程给的路径。
     */
    handleLogged('export:manualUpload', (event, request: UploadRequest) => prepareManualUpload(event.sender, request))
    handleLogged('export:dirInfo', () => exportDirInfo())
    handleLogged('export:pickDir', (event) => pickExportDir(BrowserWindow.fromWebContents(event.sender)))
    handleLogged('export:resetDir', () => resetExportDir())
    handleLogged('export:openDir', () => openExportDir())
    // 合成导出前定好每条成品的路径（同名文件在这里问覆盖还是改名），再逐条传给 export:composite-begin
    handleLogged('export:targets', (event, request: ExportTargetsRequest) =>
      resolveExportTargets(
        BrowserWindow.fromWebContents(event.sender),
        request?.names ?? [],
        request?.container ?? 'mp4',
        // 外部 AI 开着「自动执行」时不弹框，直接自动改名（见 ExportTargetsRequest.onClash）
        request?.onClash === 'rename' ? 'rename' : 'ask',
        request?.outputDir
      )
    )

    handleLogged(
      'export:composite-frame',
      async (_event, jobId: string, frame: Uint8Array) => writeCompositeFrame(jobId, frame)
    )

    // framesSent：帧走系统管道时渲染进程报它一共送了几帧，主进程等这些帧都从管道里读出来再关 ffmpeg
    handleLogged('export:composite-finish', async (_event, jobId: string, framesSent?: number) => {
      const result = await finishCompositeJob(jobId, undefined, typeof framesSent === 'number' && Number.isFinite(framesSent) ? framesSent : undefined)
      rememberExportOutput(result.outputPath)
      return result
    })

    handleLogged('export:composite-cancel', async (_event, jobId: string) => {
      await cancelCompositeJob(jobId)
      return true
    })

    // 落盘目录清单与缓存占用进诊断报告：「缓存到底占了多少 / 清缓存会删掉什么」
    // 以前只能翻源码，现在导一份诊断就能看到
    registerPathsDiagnostics()
    // 「装了哪些字体、每档实际落到什么字体」是版式跨机器不一致的唯一线索
    registerFontDiagnostics()
    /**
     * 启动清理。
     *
     * 名单现在由 `paths.ts` 的 TEMP_WORK_DIRS 派生，并且同时做两件事：
     * - 临时工作目录：清 24 小时之前的（画布节点存的是绝对路径，删太早会变裂图）
     * - 长期缓存：按 CACHE_LIMITS 的容量 / 时效淘汰
     *
     * 收口之前这里只扫三个写死的目录名，其中 `kb-audio` 早就搬到 userData 了 ——
     * 也就是说音乐/音效产物**从来没被清过**，而代理、胶片条、生成素材连上限都没有。
     */
    void sweepGeneratedTemp()
    // 合成导出的中间视频单个能有几 GB，强杀/断电时不会走退出清理，启动时兜一次
    sweepCompositeTemp()

    createWindow()
    // 用户开着 MCP 接口就把服务起来（默认关）；界面没加载完之前来的调用会先等界面
    void applyMcpSettings()
    app.on('activate', () => {
      const count = BrowserWindow.getAllWindows().length
      mainLog('boot', 'info', 'activate', { 现有窗口数: count })
      if (count === 0) createWindow()
    })
  })
  .catch((error: unknown) => {
    // whenReady 之后的初始化如果抛异常，之前会变成「应用起来了但什么都不能用」
    mainError('boot', '应用初始化失败，IPC 可能没有注册完整', error)
  })

app.on('window-all-closed', () => {
  mainLog('boot', 'info', 'window-all-closed', { platform: process.platform })
  // 还在跑的导出必须收掉：ffmpeg 是独立进程，窗口关了它照样烧 CPU 和磁盘
  disposeCompositeJobs()
  if (process.platform !== 'darwin') app.quit()
})

// will-quit 在所有窗口确认关闭后触发。取消关窗时仍需保留模型和索引服务。
let modelShutdown: 'open' | 'draining' | 'done' = 'open'
app.on('will-quit', event => {
  if (modelShutdown === 'done') return
  if (modelShutdown === 'draining') {
    event.preventDefault()
    return
  }
  const work = [disposeAudioUnderstand(), disposeSam(), disposeAlgorithmMatting()].filter((p): p is Promise<void> => Boolean(p))
  if (!work.length) return
  event.preventDefault()
  modelShutdown = 'draining'
  void Promise.allSettled(work).then(results => {
    for (const result of results) {
      if (result.status === 'rejected') mainError('boot', '退出前释放本地模型失败', result.reason)
    }
    modelShutdown = 'done'
    app.quit()
  })
})
app.on('before-quit', () => {
  if (modelShutdown !== 'open') return
  // localStorage 写盘（见主窗口 close 里的说明；从托盘 / 菜单退出时不一定先走关窗口）
  try {
    session.defaultSession.flushStorageData()
  } catch (error) {
    mainError('boot', '退出前 localStorage 写盘失败', error)
  }
  // 先关 MCP 端口：退出过程中再进来的外部调用没有界面可执行
  void stopMcpServer()
  closeAllTutorialFiles()
  disposeCompositeJobs()
  shutdownMgWorker()
  disposeFaceMesh()
  disposeLipSync()
  cancelLipTraining()
  disposeLiveLip()
  disposePianoVideo()
  disposeColmap()
  disposeLiveOcr()
  // 本机对话模型的 llama-server 是独立进程：不关的话软件退了它还占着显存
  localInference.close()
  stopLlamaServer('退出软件')
})

// 证书错误会让所有云端请求静默失败（常见于公司代理），必须留痕
app.on('certificate-error', (_event, _webContents, url, error) => {
  mainError('security', `证书校验失败：${error}`, undefined, { url: url.slice(0, 200) })
})

registerDiagnosticsSection('窗口 / 渲染进程', () => {
  const s = windowStats
  const lines = [
    `创建 ${s.created}  显示 ${s.shown}  加载失败 ${s.loadFailures}  崩溃 ${s.crashes}`,
    `无响应 ${s.unresponsive}  恢复 ${s.responsive}  preload 出错 ${s.preloadErrors}  console error ${s.consoleErrors}`
  ]
  for (const window of BrowserWindow.getAllWindows()) {
    const bounds = window.getBounds()
    lines.push(
      `窗口#${window.id} ${bounds.width}x${bounds.height} 可见=${window.isVisible()} 最小化=${window.isMinimized()} url=${window.webContents.getURL().slice(0, 120)}`
    )
  }
  const html = join(__dirname, '../renderer/index.html')
  lines.push(`渲染产物 ${html} 存在=${existsSync(html)}${existsSync(html) ? ` 字节=${statSync(html).size}` : ''}`)
  return lines.join('\n')
})
