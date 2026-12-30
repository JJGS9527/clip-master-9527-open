export * from './matting'
export * from './cardImages'
export * from './objectKeys'
export * from './graphic'
export * from './picture'
export * from './gsMotion'
export * from './editorTopicGraphic'
export * from './editorR2BoardCatalog'
export * from './financeReels'
export * from './editorR2WcardCatalog'

export {
  AUDIO_ROLE_ORDER,
  COMPOUND_PREFIX,
  compoundPath,
  compoundRoleFor,
  compoundTimelineIdFromPath,
  CompoundRoleSchema,
  isCompoundAssetKind,
  isEffectChainAsset,
  MIXED_TRACK_HEIGHT,
  PROJECT_EXT,
  PROJECT_VERSION,
  SOLO_TRACK_HEIGHT,
  TRACK_GROUP_CODE,
  TRACK_KIND_LABEL,
  TRANSITION_PATH_PREFIX,
  AssetFolderSchema,
  AssetKindSchema,
  AssetOriginSchema,
  AssetSchema,
  AssetTranscriptSchema,
  AssetSceneSchema,
  AssetScenesSchema,
  AssetAnalysisSchema,
  AssetAudioNoteSchema,
  AssetVisualAnalysisSchema,
  TranscriptSegmentSchema,
  TranscriptWordSchema,
  ClipEffectSchema,
  ClipMotionSchema,
  ClipStickerSchema,
  ClipTransitionSchema,
  ClipTransitionEdgeSchema,
  TransitionAlignSchema,
  ClipSchema,
  ClipSubtitleSchema,
  ProjectSchema,
  TimelineSchema,
  TrackKindSchema,
  TrackRoleSchema,
  TrackSchema,
  canDetachClipAudio,
  canRelinkClipAudio,
  canRestoreAudio,
  clipIsPreviewHidden,
  clipHiddenByTrackFx,
  audioSoloActive,
  trackPlaysAudio,
  findAudioTrackWithRoom,
  findDetachedAudioClips,
  findSourceVideoClip,
  isOverlayAssetKind,
  clipDurationFrames,
  elementPlaybackFrame,
  elementSourceFrame,
  clipEndFrame,
  clipMediaLimit,
  clipMarkerFrames,
  clipMarkersInRange,
  clipVolumeAt,
  sliceAudioFades,
  sliceVolumeKeyframes,
  clipStreamsForAsset,
  createEmptyProject,
  normalizeFrameSize,
  createEmptyTimeline,
  createTrack,
  ensureTrackLayout,
  getTimeline,
  insertTrackOfKind,
  isDefaultTimelineName,
  mapTimeline,
  nextTrackName,
  normalizeTrackLayout,
  checkProjectLoadable,
  normalizeProjectPayloads,
  parseProject,
  parseProjectWithReport,
  projectView,
  syncTimelineTracks,
  trackGroup,
  trackLaneHeight,
  unfoldMixedTrack,
  visualTrackKind
} from './schema'
export {
  compoundAssetOfClip,
  compoundAssetOfTimeline,
  compoundChildIdOfAsset,
  compoundChildOfClip,
  compoundContentFrames,
  compoundDescendants,
  compoundHandleFrame,
  compoundHostClips,
  compoundLocalFrame,
  compoundParentOf,
  compoundPlacementWouldRecurse,
  isCompoundClip,
  syncAllCompoundAssets,
  syncCompoundAsset,
  timelineReferences
} from './compound'
export {
  concedeTransitionHandles,
  restoreTransitionHandles,
  transitionShortfall,
  transitionSplit
} from './transitionHandles'
export type { TransitionConsumed, TransitionEdgeRef } from './transitionHandles'
export {
  canRemoveTrack,
  clearTrackClips,
  clipBlocksLane,
  clipConflictsLane,
  clipFitsTrack,
  findOverlayTrackWithRoom,
  findEffectLaneForHost,
  inferAudioRole,
  insertTrackRelative,
  isPassthroughAsset,
  neighborBounds,
  removeTrackFromTimeline,
  resolveAudioLane,
  resolveUnoccupiedStart
} from './timelineEdit'
export {
  assertAudioContinuity,
  checkTimelineHealth,
  clipProducesPicture,
  clipProducesSound,
  findAudioTail,
  findBlackRanges,
  findGaps,
  findOverlaps,
  findSlivers,
  pictureEndFrame,
  soundEndFrame,
  trackGapSpans
} from './gaps'
export type { AudioTail, AudioTailClip, BlackRange, Gap, GapScanOptions, Overlap, TimelineHealth, TrackGapSpan } from './gaps'
export { intersectsRemoved, remapFrame, removedSpansOf, rippleTracks } from './ripple'
export type { RemovedSpan, RippleResult } from './ripple'
export { DEFAULT_ASPECT_FILL, aspectLabel, planAspectFill } from './aspectFill'
export type { AspectFillOptions, AspectFillPlan } from './aspectFill'
export {
  DEFAULT_AUTO_GRADE,
  DEFAULT_GRADE_TARGET,
  PARAM_LIMITS,
  deriveReferenceTarget,
  gradeConsistencyScore,
  measureFrameStats,
  mergeFrameStats,
  planAutoGrade,
  simulateGrade
} from './autoGrade'
export type { AutoGradeOptions, AutoGradePlan, FrameStats, GradeParams, GradeTarget } from './autoGrade'
export type {
  AssetFolder,
  ClipMarker,
  VolumeKeyframe,
  Asset,
  AssetKind,
  AssetOrigin,
  AssetTranscript,
  AssetScene,
  AssetScenes,
  AssetAnalysis,
  AssetAudioNote,
  AssetVisualAnalysis,
  TranscriptSegment,
  TranscriptWord,
  Clip,
  ClipEffect,
  ClipMotion,
  ClipSticker,
  ClipTransition,
  ClipTransitionEdge,
  TransitionAlign,
  CompoundRole,
  Project,
  ProjectParseReport,
  ProjectView,
  Timeline,
  Track,
  TrackGroup,
  TrackKind,
  TrackRole
} from './schema'
export {
  TIMELINE_FPS_PRESETS,
  conformNote,
  conformProjectFps,
  measureFpsConform
} from './fpsConform'
export type { FpsConformImpact } from './fpsConform'
export {
  FOLDER_PATH_SEP,
  assetIdsInFolder,
  childFolders,
  findAssetFolder,
  folderChain,
  folderPathLabel,
  folderSubtreeIds,
  isFolderInside,
  normalizeFolders,
  rootFolders,
  uniqueFolderName
} from './folders'
export { createId } from './ids'
export {
  Scene3dAnimatedSchema,
  Scene3dGroupPortSchema,
  Scene3dKeySchema,
  Scene3dLinkSchema,
  Scene3dNodeSchema,
  Scene3dParamSchema,
  Scene3dSchema
} from './scene3d'
export type { Scene3d, Scene3dAnimated, Scene3dGroupPort, Scene3dKey, Scene3dLink, Scene3dNode, Scene3dParam } from './scene3d'
export { resetSchemaLogOnce, schemaLog, schemaWarnOnce, setSchemaLogSink, withSchemaLogMuted } from './log'
export type { SchemaLogLevel, SchemaLogSink } from './log'
export { GLASS_GROUPS, GLASS_PRESETS, glassHasItems, glassMediaSlots } from './editorR1GlassCatalog'
export type { GlassGroup, GlassPreset } from './editorR1GlassCatalog'
export { GLASS_MG, glassMgItems } from './editorR1GlassMg'
export type { GlassMgMode, GlassMgExtension } from './editorR1GlassMg'
export { AI_DEPTH_CARDS, AI_DEPTH_EFFECTS, AI_DEPTH_LAYERS } from './editorR1AiDepth'
export type { AiDepthDiagram, AiDepthCard } from './editorR1AiDepth'
export { AD_GROUPS, AD_PRESETS, AD_DEFAULT_ITEMS, adItems } from './editorR1AiDepthCatalog'
export type { AdGroup, AdPreset } from './editorR1AiDepthCatalog'
export { EDITOR_R1_REELS, EDITOR_R1_REEL_LAYOUTS, editorR1ReelId, type EditorR1Reel, type EditorR1ReelLayout } from './editorR1ReelsCatalog'
export { EDITOR10_VLOG_LAYOUTS, vlogEffectId, type VlogLayout } from './editor10VlogCatalog'
export { E10H_CATALOG, E10H_BY_NUMBER, e10hEffectIdOf, e10hLayoutIds, type E10hStyleCatalog, type E10hEntry, type E10hCard } from './editor10HalfCatalog'
export { E10_REFERENCE_STYLES, E10_LEGACY_STYLES, e10EffectId, e10FrameEffectId, type E10Part, type E10ReferenceStyle, type E10LegacyPart, type E10LegacyStyle, type E10FrameMode } from './editor10ReferenceCatalog'
export { E11_STYLES, e11Effect, e11Points, type E11Style } from './editor11Catalog'
export { E11_TRAILERS, type E11Trailer } from './editor11Trailers'
export { E11_MASKS, type E11Mask, type MaskMode } from './editor11Masks'
export * from './editor11Scores'
export * from './editor11Relay'
export * from './frameStories'
export { E11_BEAT_STYLE, E11_BEAT_EFFECT, E11_BEAT_DIR, E11_BEAT_VARIANTS, type E11BeatVariant } from './editor11Beat'
export { E7_DOCUMENTARY_PARTS, E7_DOCUMENTARY_REMAKE_PARTS, E7_DOCUMENTARY_ALL_PARTS, type E7DocRemakePart, e7DocEffectId, parseE7DocSeries, type E7DocPart, type E7DocKey } from './editor7Documentary'
export * from './animalChoir'
export { EDITOR8_MV, MV90S_LYRIC_OFFSET, mv90sLyricStyleNo, editor8MvEffectId } from './editor8MvCatalog'
export * from './depthPushEntry'
export * from './editorR2HandCatalog'
export { clipFaceAt, faceSpansCover } from './faceSpans'
export type { FaceBox, FaceSpan } from './faceSpans'
export { E2T_CATALOG, E2T_BY_NUMBER, E2T_TRANS, e2tEffectIdOf, type E2tStyleCatalog, type E2tEntry, type E2tKeyword, type E2tMg } from './editor2TrackCatalog'
export * from './editor18Mv'
export { orderLayoutSlots } from './layerSlots'
