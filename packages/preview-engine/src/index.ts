export * from './visualControls'
export { effectBeats, usesBeatTrack } from './effectBeats'
export {inspectPaintNodes,withPaintObjects} from './paintObjects'
export { bindGraphicDocument, registerGraphicDocument } from './embeddedDocument'
export { animationNodes } from './animElements'
export * from './objectLayers'
export { hasMvFinish } from './mv18Post'
export { filterElements } from './filterCues'
export { orbitElements } from './fxZen'
export { arenaElements } from './fxEb7Arena'
export { bookElements } from './book/bookElements'
export { tutorialParts } from './fxEb6Tutorial'
export { episodeParts } from './fxEb7Oops2d'
export { motionSourceOf } from './motionDoc'
export { testGraphic, graphicRequest } from './graphicFrames'
import { installBuiltinDocs as installBuiltinDocsOnLoad } from './builtinDocs'
import { installStickerPack as installStickerPackOnLoad } from './stickerPack'
import { installMotionLibrary as installMotionLibraryOnLoad } from './motionLib'

export * from './scene3d/atlasData'
export { PreviewClock } from './clock'
export { PreviewEngine } from './engine'
export { GPU_2D } from './engine'
export { paintSubtitleText, paintSubtitleThumb } from './engine'
/** 字幕动画注册表：字幕窗口、属性面板、AI 校验都从这里取 id 和名字 */
export { SUBTITLE_ANIM_PRESETS, isLoopSubtitleAnim } from './subtitleAnims'
export type { SubtitleAnimPreset } from './subtitleAnims'
export { depthPushPortraitCaptionStyle, editorCaptionStyle, subtitleBand, subtitleFontRatio } from './subtitleLayout'
export type { DrawFrameOptions, FrameAudit, MediaUrlFactory } from './engine'
export { describeError, previewLog } from './previewLog'
export type { ErrorRecord, LogEntry, LogLevel, PreviewStats, SpanStat } from './previewLog'
export { installGlobalErrorHooks, reportReactError } from './errorHooks'
export { materialToken, isMaterialToken, onMotionImagesChanged, setMotionImageResolver } from './motionImages'
/** 笔画艺术字（书法 / 手写 / 涂鸦字按笔画画出来，不是换字体）：宿主注入汉字笔画数据来源 */
export {
  HAND_DOTS,
  HAND_DOT_LABEL,
  HAND_REVEALS,
  HAND_REVEAL_LABEL,
  HAND_STYLES,
  HAND_STYLE_LABEL,
  handSpec,
  handStrokeCount,
  handWriteSeconds,
  hasHandGlyphProvider,
  measureHandText,
  paintHandText,
  parsePalette,
  setHandGlyphProvider
} from './handLetter'
export type { HandDot, HandFrame, HandGlyphProvider, HandReveal, HandStyle, HandTextSpec, HanziRaw } from './handLetter'
export {
  DEFAULT_FACE_MASK,
  MOTION_ASSETS,
  MOTION_CATEGORIES,
  MOTION_PATH_PREFIX,
  allMotionAssets,
  customMotionAssets,
  drawMotionAsset,
  motionAssetById,
  motionIdFromPath,
  motionPath,
  registerCustomMotion,
  resolveFace,
  setCustomMotionAssets,
  unregisterCustomMotion
} from './motion'
export { handHostCuts } from './fxHdPlan'
export type { FaceMask, MotionAssetDef, MotionCategory, MotionMediaRequest } from './motion'
/** 手绘动画（「手绘动画」窗口逐帧画的动画）：文档模型、画法、填色桶、注册表 */
export {
  ANIM_BRUSHES,
  ANIM_BRUSH_LABEL,
  ANIM_LIMITS,
  ANIM_SCHEMA,
  animCelItems,
  animCharacterInstances,
  animDocSummary,
  animDurationSec,
  animExplodeInstance,
  animFrameAtTick,
  animFrameStarts,
  animInstanceMatrix,
  animItemBounds,
  animItemsToLocal,
  animPart,
  animPartVariant,
  animTickAtTime,
  animTotalTicks,
  animTrackVariantAt,
  animUid,
  animUnionBounds,
  animWithCel,
  blankAnimDoc,
  compactPts,
  parseAnimDoc,
  transformAnimItem
} from './animDoc'
export type {
  AnimBounds,
  AnimBrush,
  AnimCameraKey,
  AnimCharacter,
  AnimDoc,
  AnimDocParsed,
  AnimErase,
  AnimFill,
  AnimFrame,
  AnimInstance,
  AnimItem,
  AnimLayer,
  AnimMatrix,
  AnimPart,
  AnimPartVariant,
  AnimRigSlot,
  AnimStroke,
  AnimTrack
} from './animDoc'
export { animCameraAt, buildAnimStrokePath, paintAnimFrame, renderAnimFrame } from './animPaint'
export type { AnimCameraState, AnimPaintOpts } from './animPaint'
export { animFloodFill } from './animFill'
export type { AnimFillOptions, AnimFillResult } from './animFill'
export { animDocById, animDocToAsset, loadAnimDocs, registerAnimDoc, registeredAnimDocs, unregisterAnimDoc } from './animRegistry'
export { ANIM_BUILTIN_CHARACTERS } from './animCharacterLib'
export type { AnimCharacterPack } from './animCharacterLib'
export {
  MOTION_DOC_ANIM_PRESETS,
  MOTION_DOC_CATEGORY,
  MOTION_DOC_EASES,
  MOTION_DOC_LAYER_TYPES,
  MOTION_DOC_SCHEMA,
  lintMotionDoc,
  imageSlotKey,
  motionDocImageKeys,
  motionDocLayerSchema,
  motionDocLayoutBox,
  motionDocParamSchema,
  motionDocParams,
  motionDocSchema,
  motionDocSounds,
  motionDocToAsset,
  motionDocToSticker,
  normalizeEase,
  paintMotionDoc,
  parseMotionDoc
} from './motionDoc'
export type {
  MotionDoc,
  MotionDocAnimPreset,
  MotionDocEase,
  MotionDocLayer,
  MotionDocParsed,
  MotionDocValue
} from './motionDoc'
export { MOTION_SOUND_MAX_CUES } from './motionSound'
export type { MotionSoundCue } from './motionSound'
export { MOTION_REFERENCE_TOPICS, motionReference } from './motionDocReference'
/**
 * 内置包装组件库（kb- 系列，全部用 MotionDoc 写成）。
 * 包模块一加载就装进 MOTION_ASSETS / STICKER_ASSETS —— 面板、时间线、导出、AI 工具都按内置资产认它，
 * 不需要调用方记得「先初始化」。
 */
export { BUILTIN_DOCS, BUILTIN_DOC_CATALOG, BUILTIN_DOC_ISSUES, installBuiltinDocs } from './builtinDocs'
export type { BuiltinDocInfo } from './builtinDocs'
// 所有 import 求值完之后才执行到这里，MOTION_ASSETS / STICKER_ASSETS 已经就绪；重复调用无副作用
installBuiltinDocsOnLoad()
/** 内置题材贴纸包（口播 / 法律 / 学校 … 15 类，手写 Canvas 画法），同样在加载时装进 STICKER_ASSETS */
export { STICKER_PACK, STICKER_PACK_ISSUES, installStickerPack } from './stickerPack'
installStickerPackOnLoad()
/** 内置动效库（专业数据图表 + 15 类题材动效，手写 Canvas 画法），同样在加载时装进 MOTION_ASSETS */
export { MOTION_LIBRARY, installMotionLibrary } from './motionLib'
export { CURSOR_FLEET_ID, cursorFleetPlan, type FleetClip } from './motionLib/cursorFleet'
installMotionLibraryOnLoad()
// MG 工具箱：按模块分命名空间（mg.ease / mg.fx / mg.text …），手写动效 / 贴纸直接调
export * as mg from './mg'
export {
  EFFECT_DOC_KINDS,
  EFFECT_DOC_KIND_LABEL,
  FANCY_ENTERS,
  FANCY_EXITS,
  FANCY_LOOPS,
  SPLIT_CLIPS,
  customEffectDoc,
  customEffectDocs,
  effectDocPlacement,
  effectDocTargetId,
  loadEffectDocs,
  parseEffectDoc,
  registerEffectDoc,
  unregisterEffectDoc
} from './effectDoc'
export type {
  EffectDoc,
  EffectDocKind,
  EffectDocLoadResult,
  EffectDocParsed,
  EffectDocRegisterResult,
  FancyTextEffectDoc,
  LayersEffectDoc,
  SplitEffectDoc
} from './effectDoc'
export { ART_DECORS, ART_FACES, ART_LAYOUTS, ART_PRESETS, presetParts } from './artCompose'
export {
  customAssetCounts,
  loadMotionDocs,
  registerMotionDoc,
  unregisterMotionDoc
} from './motionDocRegistry'
export type { MotionDocLoadResult } from './motionDocRegistry'
export {
  FACE_PARAM_DEFAULT,
  MOTION_PARAM_GROUPS,
  boolParam,
  compactMotionParams,
  defaultMotionParams,
  faceFromParams,
  formatMotionValue,
  isMaterialSlot,
  paramApplies,
  mergeMotionParams,
  motionControls,
  motionFade,
  motionProgress,
  numParam,
  paramNumberBounds,
  sameMotionValue,
  strParam
} from './motionParams'
export type {
  MotionParamDef,
  MotionParamGroup,
  MotionParamHost,
  MotionParamType,
  MotionParamValue,
  MotionValues
} from './motionParams'
export {
  CURVE_CHANNELS,
  CURVE_CHANNEL_LABEL,
  CURVE_XS,
  curveKey,
  curvePoints,
  evalCurve,
  isIdentityCurve,
  monotoneTangents
} from './colorGrade'
export type { CurveChannel } from './colorGrade'
export {
  AI_MATTING_IDS,
  BASE_EFFECT_GROUPS,
  EFFECT_ASSETS,
  EFFECT_CATEGORIES,
  EFFECT_PARAM_GROUPS,
  EFFECT_PATH_PREFIX,
  KEYFRAME_CATEGORIES,
  NON_KEYFRAME_EFFECT_IDS,
  SPLIT_ANIM_OPTIONS,
  allEffectAssets,
  blitWithEffects,
  compactEffectParams,
  customEffectAssets,
  customSplitEffectParams,
  effectAssetById,
  registerCustomEffect,
  setCustomEffectAssets,
  unregisterCustomEffect,
  effectMatchesCategory,
  effectSupportsKeyframe,
  isAiMattingEffect,
  effectControls,
  effectIdFromPath,
  effectPath,
  mergeEffectParams,
  paintDoodle,
  paintEffectThumb,
  setEffectImageLookup, withEffectImageProbe,
  usesStrokePath
} from './effects'
export type { AppliedEffect, DrawBox, EffectAssetDef, EffectCategory } from './effects'
/** 视频效果面板「按作用分类」（只管面板上放哪一栏，不改 category / id） */
export { EFFECT_PANEL_GROUPS, effectPanelGroupOf, isEffectPanelGroup } from './effectGroups'
export type { EffectPanelGroup, EffectPanelGroupId } from './effectGroups'
/** 跟踪（平面 / 人脸）与自定义抠像：纯数据层 + 引擎侧的取样 / 摆放记录 */
export {
  applyMat3,
  decodeMask,
  decodeTrack,
  encodeMask,
  encodeTrack,
  formatQuad,
  mapQuad,
  mat3Invert,
  maskBounds,
  maskKeyOf,
  parseQuad,
  quadBounds,
  quadToQuadMat,
  quadValid,
  rectQuad,
  scaleQuad,
  trackSampleAt,
  trackStats,
  trackTimeRange,
  TRACK_MODELS
} from './tracking'
export type { MaskData, Mat3, Quad, TrackData, TrackKind, TrackModel, TrackSample } from './tracking'
export {
  CARRY_IDS,
  GEOMETRY_FX_IDS,
  STABILIZE_IDS,
  TRACKER_OPTIONS,
  TRACK_IDS,
  TRACK_PLUS_IDS,
  currentRegionOf,
  defaultRegion,
  fxGeometryOf,
  outputToSource,
  regionOf,
  sourceToOutput,
  trackMotionOf
} from './fxTrack'
export type { FxGeometry, TrackMotion, TrackState } from './fxTrack'
/** 书本开场：时间轴（AI 工具 make_book_intro 按同一份算开头定格多久）、版面、材质表 */
export { BOOK_EFFECT_ID, BOOK_PACES, bookLayout, bookPlayAtSec, bookTimeline } from './book/bookTimeline'
export type { BookOutro, BookTimeline } from './book/bookTimeline'
export { BOOK_DESKS, BOOK_FOILS, BOOK_MATERIALS, BOOK_PAPERS } from './book/bookArt'
export { BOOK_OUTROS, prewarmBook } from './fxBook'
/** 同词快切片头：时间轴（AI 工具 make_match_cut_intro 按同一份配每一刀的音效）、页面种类和选项表 */
export {
  MATCH_CUT_END_BGS,
  MATCH_CUT_ENDINGS,
  MATCH_CUT_ID,
  MATCH_CUT_KINDS,
  MATCH_CUT_LOOKS,
  MATCH_CUT_MARKS,
  MATCH_CUT_MIXES,
  MATCH_CUT_PRINT_KINDS,
  MATCH_CUT_RHYTHMS,
  matchCutKinds,
  matchCutPageAt,
  matchCutSequence,
  matchCutTimeline
} from './motionLib/matchCut/schedule'
export type { MatchCutTimeline } from './motionLib/matchCut/schedule'
export { matchCutWord } from './motionLib/matchCut'
/** 微信聊天剪辑：消息表格式、镜头节拍（AI 工具 make_wechat_chat 写消息表、按同一份配每条消息的提示音）、选项表 */
export {
  CHAT_DEFAULTS,
  CHAT_ID,
  CHAT_LAYOUTS,
  CHAT_THEMES,
  chatBeat,
  chatCueTimes,
  chatDurationLabel,
  chatLatestAt,
  chatPushWindows,
  chatVideoSec,
  parseChatMsgs,
  stringifyChatMsgs
} from './motionLib/chat/schedule'
export type { ChatBeat, ChatMsg, ChatPushWindow } from './motionLib/chat/schedule'
/** 智能抠像「跟踪主体」的逐帧遮罩（SAM 2.1 视频分割的结果，.kbroto 文件） */
export { formatRotoRef, parseRotoRef, rotoIndexAt, ROTO_EXT } from './rotoCodec'
export type { RotoBox, RotoHeader, RotoRef } from './rotoCodec'
export { chokeAlpha, onRotoMasksChanged, rotoFileOf, rotoFrameAt, rotoLoadState, rotoMasksVersion, setRotoResolver, warmRoto } from './rotoMasks'
export type { RotoFrame, RotoLoadState } from './rotoMasks'
/** 人脸（美颜 / 变形）：逐帧 478 个五官点（.kbface 文件）和效果本身 */
export {
  FACE_COORD_SCALE,
  FACE_MESH_EXT,
  FACE_POINTS,
  buildFaceMeshFile,
  faceMeshRefAt,
  faceMeshSpanAt,
  formatFaceMeshRefs,
  parseFaceMeshFile,
  parseFaceMeshRefs
} from './faceMeshCodec'
export type { FaceMeshFile, FaceMeshHeader, FaceMeshRef } from './faceMeshCodec'
export {
  faceMeshAt,
  faceMeshFor,
  faceMeshLoadState,
  faceMeshPending,
  forgetFaceMesh,
  onFaceMeshesChanged,
  setFaceMeshResolver,
  warmFaceMesh
} from './faceMeshes'
export type { FaceMeshItem, FaceMeshLoadState, FaceMeshSample } from './faceMeshes'
export { faceMeshAtTime, faceMeshesFor } from './faceMeshes'
export { FACE_EFFECT_ASSETS, FACE_IDS, facePlan, paintFaceThumb, renderFacePlan } from './fxFace'
export type { FacePlan, FacePrim } from './fxFace'
export { LIVE_LIP_ID } from './fxLiveLips'
export { lipTrack, lipTracks, setLipAudioReader } from './liveLipAudio'
export { setLiveLipReader, lipStatus, onLipStatus, prepareLipPreview } from './liveLipCache'
// 跟踪分类里靠五官点的几款（人脸贴纸 / 说话气泡 / 多人打码 / 跟脸构图）
export { FACE_MESH_IDS, FACE_MULTI_IDS, FRAMING_IDS, TRACK_FACE_ASSETS, TRACK_FACE_IDS, drawFaceSticker, faceGeoOf, framingTransform } from './fxTrackFace'
export type { FaceGeo } from './fxTrackFace'
export { carryMatrix, stabilizeTransform } from './fxTrackPlus'
// 文字遮罩·现代字体一族 + 效果用的内置字体
export { KNOCKOUT_ASSETS, KNOCKOUT_IDS, TEXT_MASK_TRANSITION_PARAMS, paintTextMaskTransition } from './fxKnockout'
// 色彩分割卡点：遮罩 / 切换时间的编码（对话里的工具写、引擎读同一份）
export {
  COLOR_SPLIT_BUILDS,
  COLOR_SPLIT_EDGES,
  COLOR_SPLIT_FINALE_ANIMS,
  COLOR_SPLIT_FINALES,
  COLOR_SPLIT_ID,
  COLOR_SPLIT_SWITCHES,
  colorSplitPassThrough,
  colorSplitPhaseAt,
  colorSplitSchedule,
  decodeColorSplitBeats,
  decodeColorSplitMasks,
  decodeColorSplitReveal,
  encodeColorSplitBeats,
  encodeColorSplitMasks,
  encodeColorSplitReveal
} from './fxColorSplit'
export { tutorialCameraElements } from './fxEb6Tutorial'
export { frenzyElements } from './fxEb5Frenzy'
export { lensElements } from './fxLabLens'
export { colorSplitElements } from './fxColorSplit'
export type { ColorSplitBox, ColorSplitShape, ColorSplitState } from './fxColorSplit'
/** 抠像入场：抠出来的主体怎么进来 + 剪影卡点闪色（对话里的 matte_preroll / matte_lock_swap 写入） */
export { MATTE_CLONES_ID, MATTE_ENTER_ID, SILHOUETTE_FLASH_ID, MATTE_ENTRY_IDS, parseFlashTimes } from './fxMatteEntry'
/** 逐帧遮罩：AI 跟踪出的主体只留 / 挖掉（人物显隐 make_person_vanish 写入） */
export { ROTO_MASK_ID, rotoMaskPaths } from './fxRotoMask'
export {
  PANEL_BEAT_ID,
  PANEL_BEAT_PATTERN_LABELS,
  PANEL_BEAT_PATTERN_ORDER,
  decodePanelBeatPlan,
  encodePanelBeatPlan,
  isPanelBeatPattern,
  panelBeatPatternFull,
  panelBeatPatternMatte,
  panelBeatPatternSize,
  panelBeatPolys
} from './splitPanelBeat'
export type { PanelBeatPhase, PanelBeatPlan } from './splitPanelBeat'
export { GROW_ID, decodeGrowPlan, encodeGrowPlan, growPlanMaps } from './splitGrow'
export type { GrowPhase, GrowPlan } from './splitGrow'
export { GROW_REF_SEC, growLayersFromNearness, growOffsetAt, growSchedule, otsuCuts, syntheticNearness } from './growLayers'
export type { GrowElem, GrowLayerOpts, GrowLayers, GrowOrder, GrowTiming } from './growLayers'
export {
  PIP_BAND,
  PIP_BEAT_ID,
  PIP_BOXES,
  PIP_TELE,
  VLOG_BOXES,
  VLOG_CUT_ID,
  decodeWinPlan,
  encodeWinPlan,
  winBoxRect,
  winShotRectAt
} from './splitWindows'
export type { WinBox, WinOverlay, WinPlan, WinShot, WinView } from './splitWindows'
export {
  FACE_SHAPES,
  TALK_CARD_ID,
  TALK_CARD_KINDS,
  TALK_GALLERY_MAX,
  TALK_MG_KINDS,
  TALK_ORIENT_MAP,
  TALK_PART_KINDS,
  TALK_REAL_TEXTURES,
  TALK_TEMPLATES,
  cardFrame,
  cueAt,
  decodeTalkCardPlan,
  encodeTalkCardPlan,
  isTwoPart,
  layoutIssues,
  mapTemplate,
  partFits,
  pickTemplates,
  stateGeom,
  stateIndexAt,
  setTalkCardTextureDir,
  talkCardFrameAt,
  talkCardImagePaths,
  talkTemplate,
  templateFits
} from './talkCardLayout'
export type {
  CardFrame,
  FaceGeom,
  FaceShape,
  Orient as TalkOrient,
  PickHint as TalkPickHint,
  Rect as TalkRect,
  StateGeom as TalkStateGeom,
  TalkCardCue,
  TalkCardFrame,
  TalkCardKind,
  TalkCardPart,
  TalkCardPlan,
  TalkCardState,
  TalkMgKind,
  TalkPartKind,
  TalkTemplate
} from './talkCardLayout'
export { TALK_TOPICS, TALK_TOPIC_KEYS, TALK_TOPIC_OPTIONS, talkTopic, topicLabel } from './talkCardTopics'
export {
  TALK_BG_PATTERNS,
  TALK_BG_PATTERN_NAMES,
  TALK_BORDER_NAMES,
  TALK_BORDER_STYLES,
  TALK_DECORS,
  TALK_DECOR_KEYS,
  TALK_DECOR_NONE,
  TALK_DECOR_OPTIONS,
  TALK_FRAME_NAMES,
  TALK_FRAME_STYLES,
  TALK_FREE_NAMES,
  TALK_FREE_STYLES,
  TALK_GAP_NAMES,
  TALK_GAP_STYLES,
  freeRegions as talkFreeRegions,
  gapChannels as talkGapChannels,
  talkDecor
} from './talkCardDecor'
export type { TalkBgPattern, TalkBorderStyle, TalkDecor, TalkFrameStyle, TalkFreeStyle, TalkGapStyle } from './talkCardDecor'
export type { TalkLabelStyle, TalkTopic, TalkTopicKey } from './talkCardTopics'
export { TALK_FONT_OPTIONS, TALK_TEXTURE_OPTIONS, TALK_THEMES, TALK_THEME_OPTIONS } from './splitTalkCard'
export {
  MOTION_TALK_ID,
  MT_EASES,
  MT_FAMILIES,
  MT_KINDS,
  MT_LAYOUTS,
  MT_MG_KINDS,
  MT_SHAPES,
  MT_SHAPE_NAMES,
  decodeMotionTalkPlan,
  encodeMotionTalkPlan,
  holdOf as motionHoldOf,
  isMixLayout,
  motionCueAt,
  motionFrameAt,
  motionGeom,
  motionLayout,
  motionLayoutIssues,
  pickMotionLayouts,
  placeParts as motionPlaceParts
} from './motionTalkLayout'
export type {
  MtCue,
  MtFamily,
  MtGeom,
  MtHold,
  MtKind,
  MtLayout,
  MtMgKind,
  MtPickHint,
  MtPlan,
  MtShape,
  MtState
} from './motionTalkLayout'
export {
  MOTION_TALK_BG_OPTIONS,
  MOTION_TALK_BORDER_OPTIONS,
  MOTION_TALK_EASE_OPTIONS,
  MOTION_TALK_FONT_OPTIONS,
  MOTION_TALK_REVEAL_OPTIONS,
  MOTION_TALK_SUB_OPTIONS,
  MOTION_TALK_THEMES,
  MOTION_TALK_THEME_OPTIONS
} from './splitMotionTalk'
export { MT_LOOKS, MT_LOOK_GROUPS, MT_TEMPLATES, motionLook, motionTemplate } from './motionTalkLooks'
export type { MtLook, MtTemplate } from './motionTalkLooks'
export {
  DETAIL_SHOW_ID,
  DS_ARRS,
  DS_BOARDS,
  DS_DETAIL_ARRS,
  DS_ENTERS,
  DS_FAMILIES,
  DS_OUTFIT_ARRS,
  DS_ROLES,
  DS_ROLE_NAMES,
  DS_SHAPES,
  DS_SHAPE_NAMES,
  decodeDetailShowPlan,
  dsArr,
  dsArrCode,
  dsCoverBox,
  dsExitEnd,
  dsFrameAt,
  dsGroupGeom,
  dsPickArrangements,
  encodeDetailShowPlan
} from './detailShowLayout'
export type { DsArr, DsBoard, DsBox, DsFamily, DsGroup, DsGroupGeom, DsItem, DsPick, DsPickHint, DsPlan, DsRole, DsShape } from './detailShowLayout'
export { DS_TEMPLATES, DS_TEMPLATE_OPTIONS, dsTemplate } from './detailShowLooks'
export type { DsTemplate } from './detailShowLooks'
export { DETAIL_SHOW_BG_OPTIONS, DETAIL_SHOW_BORDER_OPTIONS } from './splitDetailShow'
export {
  PC_ASPECT_OPTIONS,
  PC_WINDOW_ID,
  decodePcWindowPlan,
  encodePcWindowPlan,
  pcAspectOf,
  pcCueAt,
  pcGeomSummary,
  pcLayoutIssues,
  pcWindowGeom,
  pcWindowImagePaths
} from './pcWindowLayout'
export type { PcCue, PcGeom, PcWindowPlan } from './pcWindowLayout'
export { PC_DEFAULT_TEMPLATE, PC_GROUPS, PC_TEMPLATES, PC_TEMPLATE_IDS, PC_TEMPLATE_OPTIONS, pcTemplate } from './pcWindowTemplates'
export type { PcTemplate } from './pcWindowTemplates'
export { PC_BG_OPTIONS, PC_ENTER_OPTIONS, PC_EXIT_OPTIONS, PC_FONT_OPTIONS, PC_SUB_ANIM_OPTIONS } from './splitPcWindow'
export {
  EFFECT_FONTS,
  effectFont,
  effectFontDef,
  effectFontOptions,
  effectFontsReady,
  effectFontsSettled,
  onEffectFontsLoaded,
  setEffectFontsLoading
} from './effectFonts'
export type { EffectFontDef } from './effectFonts'
export {
  describeEffectApi,
  effectApiBrief,
  effectTimingApi,
  listEffectApi,
  type EffectApiBrief,
  type EffectParamApi,
  type EffectTimingApi
} from './effectApi'
export { GlStage } from './gl/glStage'
export type { GlEffectItem } from './gl/glStage'
export {
  GL_EFFECTS,
  glEffectDef,
  glEffectIds,
  hasGlEffect,
  registerGlEffect,
  runtimeGlEffectIds,
  unregisterGlEffect
} from './gl/glEffects'
export type { GlEffectDef } from './gl/glEffects'
export { createGlHost } from './gl/glContext'
export type { GlCaps, GlHost } from './gl/glContext'
export {
  customSplitLayout,
  isSplitEffect,
  paintSplitLayout,
  paintSplitThumb,
  registerCustomSplitLayout,
  splitSourceCount,
  unregisterCustomSplitLayout
} from './split'
export type { CustomSplitCell, CustomSplitSpec, SplitPaintSource } from './split'
export {
  TRANSITION_ASSETS,
  TRANSITION_CATEGORIES,
  TRANSITION_DEF_FPS,
  TRANSITION_PARAM_GROUPS,
  TRANSITION_PATH_PREFIX,
  allTransitionAssets,
  attachedTransition,
  compactTransitionParams,
  findTransitionJunction,
  isTransitionId,
  listAttachedTransitions,
  listTransitionJunctions,
  mergeTransitionParams,
  nearestTransitionJunction,
  pairFromPlan,
  paintTransition,
  paintTransitionThumb,
  resolveJunctionPair,
  resolveJunctionPlan,
  sameTransitionSlot,
  transitionAssetById,
  transitionCapacityFrames,
  transitionControls,
  transitionDefaultFrames,
  transitionIdFromPath,
  transitionLostPartner,
  transitionProgressAt,
  transitionRoom,
  transitionSlotKey
} from './transitions'
export type {
  AttachedTransition,
  TransitionAssetDef,
  TransitionCategory,
  TransitionEdge,
  TransitionJunction,
  TransitionPair,
  TransitionPlan,
  TransitionSlot
} from './transitions'
export {
  STICKER_ASSETS,
  STICKER_CATEGORIES,
  STICKER_FORMATS,
  STICKER_PARAM_GROUPS,
  STICKER_PATH_PREFIX,
  allStickerAssets,
  compactStickerParams,
  customStickerAssets,
  drawStickerAsset,
  mergeStickerParams,
  paintStickerThumb,
  registerCustomSticker,
  setCustomStickerAssets,
  stickerAssetById,
  stickerControls,
  stickerIdFromPath,
  stickerPath,
  unregisterCustomSticker
} from './stickers'
export type { StickerAssetDef, StickerCategory, StickerFormat } from './stickers'
export { drawEmoji, emojiKeys, getEmoji, onEmojiReady, warmEmoji } from './emojiArt'
export {
  ATTENTION_NAMES,
  ENTRANCE_NAMES,
  EXIT_NAMES,
  POSE_LABELS,
  applyPose,
  lifePose
} from './fxPose'
export type { Pose } from './fxPose'
/**
 * 字体系统。面板的字体下拉从 `fontOptions()` 派生，不要再各自写死五个 option ——
 * 原来 SubtitlePanel、Inspector 以及 6 处特效参数各写一份，加一档字体要改 8 个地方。
 */
export {
  FONT_FACES,
  collapsedFontPairs,
  faceWeight,
  fontAvailability,
  fontDiagnostics,
  fontFamilyOf,
  fontLicenseReport,
  fontOptions,
  fontSpecOf,
  fontString,
  fontsReady,
  loadBundledFonts
} from './fontKit'
export type { BundledFont, FontAvailability, FontFaceSpec, FontLicense } from './fontKit'
/** 3D合成：节点图求值（图像树 + 场景树）、默认节点图、按层对到子时间线的规则、2D 合成和三维渲染（预览 / 导出 / 3D 视口共用） */
export {
  AI_MATTE_DEFAULTS,
  CUSTOM_MATTE_DEFAULTS,
  PLANAR_TRACK_DEFAULTS,
  planarMotionAt,
  rotoFilesOf,
  BLEND_MODES,
  BLUR_DEFAULTS,
  COLOR_DEFAULTS,
  DEFAULT_FOCAL_MM,
  KEY_DEFAULTS,
  LAYER_DEFAULTS,
  LAYER_PROPS,
  MASK_DEFAULTS,
  MASK_KAPPA,
  MASK_SHAPE_DEFAULTS,
  MASK_SHAPE_IDS,
  MERGE2D_DEFAULTS,
  ORBIT_DEFAULTS,
  PLANE_DEFAULTS,
  PLANE_SPLIT_DEFAULTS,
  REPLICATOR_DEFAULTS,
  SCENE3D_GLSL,
  SENSOR_WIDTH_MM,
  SHADOW_DEFAULTS,
  SOLID_DEFAULTS,
  TEXT_DEFAULTS,
  TRANSFORM3D_DEFAULTS,
  WRAP_DEFAULTS,
  WRAP_MAX_DETAIL,
  bezierAt,
  boolOf,
  buildDefaultScene3d,
  cameraModeOf,
  cameraTrackDataOf,
  cardOutline,
  closedContours,
  colorOf,
  contourBounds,
  curveOverlayIn,
  curveOverlayOf,
  curveSpecAt,
  decodeMaskPath,
  defaultCameraDistance,
  disposeCardMesh,
  editableObject,
  encodeMaskPath,
  evaluateScene3d,
  flattenPlanes,
  flattenSegment,
  followRank,
  imageOwnerOf,
  imageToMask,
  imageVectorToMask,
  inputTrackOf,
  inputTracks,
  insertMaskVertex,
  layerParamKey,
  layerTracks,
  makeCardLineMaterial,
  makeCardMaterial,
  makeCardMesh,
  makeLayerTexture,
  makeShadowMaterial,
  maskDefaultSize,
  maskShapeAt,
  maskShapeCenter,
  maskShapeKindOf,
  maskToImage,
  maskVectorToImage,
  maskVertex,
  numAt,
  parseLayerParamKey,
  presetContours,
  segmentCount,
  segmentOf,
  placeCard,
  placeShadow,
  renderScene3d,
  renderTextImage,
  replicatorSpacing,
  scene3dAvailable,
  setObjectTransform,
  setTextureImage,
  shadowKeyOf,
  shadowPad,
  sortBentCard,
  strOf,
  textStyleAt,
  trackViewOptionsOf,
  CURVE_DEFAULTS,
  CURVE_INSTANCE_DEFAULTS,
  CURVE_INSTANCE_MAX,
  CURVE_SHAPE_IDS,
  buildCurve,
  curveAt,
  curveDefaults,
  curveFrameAt,
  curveInsertIndex,
  curveInstanceSpacing,
  curvePlaneMatrix,
  curveSpots,
  curveToFree,
  decodeCurvePoints,
  defaultFreePoints,
  encodeCurvePoints,
  CAMERA_TRACK_DEFAULTS,
  USER_POINT_COLOR,
  alignPoint,
  bakeCameraSolve,
  decodeCameraTrack,
  decodeTrackAlign,
  decodeUserPoints,
  encodeCameraTrack,
  encodeTrackAlign,
  encodeUserPoints,
  lowpassZeroPhase,
  outlierKeepMask,
  prepareCameraTrack,
  rotationToEulerYXZ,
  trackAlignFrom,
  trackAlignMatrix,
  trackFocalAt,
  trackedCameraAt,
  trackedObjectAt,
  trackedPath,
  trackedPoseAt,
  userPointFrom
} from './scene3d'
export { schoolStrokes, chalkPoint } from './scene3d/schoolBoard'
export { SCIENCE_DEMOS, SCIENCE_DEFAULTS, type ScienceDemo } from './scene3d/scienceBoard'
export type {
  CameraBakeOptions,
  CameraSolveRaw,
  CameraTrackMode,
  CameraTrackSolve,
  TrackAlign,
  TrackSmoothing,
  TrackViewOptions,
  CameraDesc,
  CameraMode,
  CurveAlign,
  CurveBend,
  CurveOverlay,
  CurvePath,
  CurvePlane,
  CurveShape,
  CurveSpec,
  GroupDesc,
  ImageOp,
  LayerDesc,
  LayerProp,
  Layers2dOp,
  MatteOp,
  PlanarApply,
  PlanarFit,
  PlanarOp,
  PlanarState,
  FootageInfo,
  Bezier,
  MaskContour,
  MaskOp,
  MaskPlacement,
  MaskShape,
  MaskShapeKind,
  MaskVertex,
  PieceMove,
  PlaneDesc,
  Render3dOp,
  Scene3dFrame,
  SceneDesc,
  SceneObject,
  ShadowDesc,
  TextStyle,
  Vec3
} from './scene3d'
/** 3D合成：模型、纹理、灯光、空物体、天气大气、白色影棚、办公家具、云、文字拆分、出现时间段 */
export {
  ATMOSPHERE_DEFAULTS,
  STUDIO_DEFAULTS,
  OFFICE_DESK_TOP,
  OFFICE_DISPLAY,
  OFFICE_DISPLAY_V,
  OFFICE_MEDAL,
  OFFICE_BAR,
  OFFICE_CARD,
  OFFICE_PODIUM,
  OFFICE_MODELS,
  OFFICE_PREFIX,
  OFFICE_SEAT_TOP,
  officeName,
  BLEND_EXTENSION,
  CHARACTER_DEFAULTS,
  CHARACTER_EMOTIONS,
  CHARACTER_FRUITS,
  CHARACTER_GESTURES,
  FRUIT_LABELS,
  FRUIT_SPECS,
  REACTION_LOOKS, REACTION_BALLS, isReactionBall,
  characterFaceDefaults,
  characterFruitOf,
  characterGestureOf,
  characterHasGesture,
  characterHopOf,
  characterUsesGestures,
  parseGestureTrack,
  disposeFruitBuddy,
  fruitBuddyAnchors,
  fruitBuddyFrame,
  renderFruitBuddyFrame,
  disposeFruitHost,
  fruitHostCamera,
  renderFruitHostFrame,
  CLOUD_DEFAULTS,
  CLOUD_LAYERS_MAX,
  EMPTY_DEFAULTS,
  LIGHT_DEFAULTS,
  LIGHT_INTENSITY,
  LitRig,
  MODEL_DEFAULTS,
  MODEL_EXTENSIONS,
  MODEL_TEXTURE_PORTS,
  RENDER3D_DEFAULTS,
  TEXT_SPLIT_DEFAULTS,
  TEXT_SPLIT_MAX,
  TEXTURE_DEFAULTS,
  TIME_IN_KEY,
  TIME_OUT_KEY,
  disposeLightView,
  disposeModelView,
  embeddedTexture,
  flattenModels,
  imageTexture,
  loadImageTexture,
  lightKindOf,
  loadModelAsset,
  makeLightView,
  makeModelView,
  modelAsset,
  modelError,
  modelFormatOf,
  modelPart,
  onScene3dAssetsChanged,
  pendingScene3dFiles,
  reloadModelAsset,
  scene3dAssetsVersion,
  sceneFilesOf,
  setCardFog,
  setModelTransform,
  setScene3dMediaUrl,
  splitTextUnits,
  sunDirection,
  sunTint,
  syncLightView,
  syncModelView,
  textSplitUnitsOf,
  textureImagesOf,
  timeRangeOf
} from './scene3d'
export type {
  AtmosphereDesc,
  StudioDesc,
  CharacterEmotion,
  CharacterFruit,
  CharacterGesture,
  CharacterHop,
  FruitBuddyAnchors,
  FruitBuddyFrame,
  FruitBuddyParams,
  FruitHostCamera,
  FruitHostShot,
  CloudDesc,
  CloudKind,
  EmptyDisplay,
  EmptyHelper,
  LightDesc,
  LightKind,
  LightView,
  MaterialDesc,
  MaterialInfo,
  MaterialMapInfo,
  ModelAsset,
  ModelDesc,
  ModelFormat,
  ModelLightInfo,
  ModelNodeInfo,
  ModelPart,
  ModelView,
  RenderSettings,
  TextUnit,
  TextureDesc,
  TextureSlot,
  TextureSource,
  ToneMapping
} from './scene3d'

// ── 插件效果（第三方着色器 / LUT，见 plugins/ 和 方案/插件系统方案.md）──
// 放在最后：插件模块依赖 effects.ts 和 GL 模块，排在它们之后加载
export { isPluginEffectId, pluginEffectId, pluginIdOfEffect, PLUGIN_EFFECT_SEP } from './plugins/pluginIds'
export {
  LUT_PARAMS,
  PLUGIN_SHADER_PRELUDE,
  buildLutEffect,
  buildPluginShaderEffect,
  checkPluginFragment,
  hashText as pluginHashText,
  pluginFragmentSource
} from './plugins/pluginShader'
export type { PluginLutData, ShaderCheckResult } from './plugins/pluginShader'
export { pluginEffectOwner, registerPluginEffect, registeredPluginEffectIds, unregisterPluginEffects } from './plugins/pluginEffects'
export type { PluginEffectOwner } from './plugins/pluginEffects'
export { pluginStageSnapshot } from './plugins/pluginStage'
export {
  PLUGIN_TRANSITION_PRELUDE,
  checkPluginTransition,
  pluginTransitionAssets,
  pluginTransitionOwner,
  pluginTransitionParams,
  registerPluginTransition,
  unregisterPluginTransitions
} from './plugins/pluginTransitions'
export type { PluginTransitionUniform } from './plugins/pluginTransitions'
// 三维动效 三维天体：贴图目录（主进程告诉渲染进程）、3D 合成内置天体模型用的贴图路径
export { EB7_BODIES, eb7ImagePaths, planetTexturePath, setPlanetTextureDir } from './fxEb7Planets'
// 三维动效 风格4「口播 MG」的 MG 零件表（动效 eb7m- / 视频效果 fx-eb7m- 同一份画法）：工具按它校验 plan、给模型列参数
export { EB7M_DESIGNS, EB7M_EFFECT_ASSETS } from './fxEb7Mg'
// 节奏快切 卡点风格（fx-eb5-beat-<look>）：工具按它挑默认节奏、校验风格名
export { BEAT_LOOKS as EB5BEAT_LOOKS, EB5BEAT_LOOK_IDS, eb5BeatId } from './fxEb5Beat'
export type { MgDesign } from './fxEb7Mg'
// 三维动效 风格6「SaaS 网页动效」零件表（动效 eb7p- / 视频效果 fx-eb7p- 同一份画法）：编排工具 按它校验 plan、给模型列参数
export { EB7P_CATS, EB7P_DESIGNS, EB7P_EFFECT_ASSETS, EB7P_SCREENS, EB7P_THEMES, eb7pDesign, SAAS_MG_TEMPLATES, saasMgTemplate, registerSaasMgSprites } from './fxEb7Saas'
export type { SaasMgTemplate } from './fxEb7Saas'
export type { SaasDesign as Eb7pDesign } from './fxEb7Saas'
export { EB7D_CATS, EB7D_DESIGNS, EB7D_EFFECT_ASSETS, EB7D_MISSING, eb7dDesign } from './fxEb7Mv'
export type { MvDesign as Eb7dDesign, MvCat as Eb7dCat } from './fxEb7Mv'
// 三维动效 风格8「发布会大字」零件表（动效 eb7k- / 视频效果 fx-eb7k- 同一份画法）：编排工具 按它校验 plan、给模型列参数
export { EB7K_CATS, EB7K_DESIGNS, EB7K_EFFECT_ASSETS, EB7K_THEMES, eb7kDesign } from './fxEb7Key'
export type { KeyDesign as Eb7kDesign } from './fxEb7Key'
// 三维动效 风格16「青柠手绘」零件表（动效 eb7h- / 视频效果 fx-eb7h- 同一份画法）：编排工具 按它校验 plan、给模型列参数
export { EB7H_CATS, EB7H_DESIGNS, EB7H_EFFECT_ASSETS, EB7H_THEMES, eb7hDesign } from './fxEb7Hand'
export type { HandDesign as Eb7hDesign } from './fxEb7Hand'
// 三维动效 风格18「3D 科技金融卡」卡片表 / 版式表 / 出现方式（动效 eb7t- / 视频效果 fx-eb7t- 同一份画法）：编排工具 按它校验 plan、给模型列参数
export { EB7T_CATS, EB7T_DESIGNS, EB7T_LAYOUTS, EB7T_APPEARS, EB7T_EFFECT_ASSETS, eb7tDesign } from './fxEb7Tf'
export type { Eb7tDesign, Eb7tCat, Eb7tFamily } from './fxEb7Tf'
// 宣传展示 风格47「软件教程」：录屏轨迹 + 镜头规划（编排工具 和教程录屏用）
export { TUTCAM_ID } from './fxEb6Tutorial'
export { STORYCAM_ID, storyStrikeTimes } from './fxEb7Story'
export { planTutCamera, homeFrame as tutHomeFrame, TUT_LOOK, WALLPAPERS as TUT_WALLPAPERS } from './fxEb6TutorialKit'
export type { TutTrack, TutFocus, TutCursorSeg, TutCamKey, TutHighlight, TutStep } from './fxEb6TutorialKit'
export { EB7SCI_ID, EB7SCI_LAYOUTS, EB7SCI_SCENES } from './fxEb7Sci'
export type { Eb7SciLayout } from './fxEb7Sci'
export type { SceneDef as Eb7SciSceneDef } from './fxEb7SciScenes'
export { MOL_NAMES, elementOf, molOf, parseEq } from './fxEb7SciChem'
// 3D合成的三渲二：卡通渲染、内置低多边形模型、骨骼角色（简笔小人）、表情
export { setXiaojuModelResolver } from './scene3d/models'
export { XIAOJU_COLORS, XIAOJU_EMOTIONS, XIAOJU_FILE, XIAOJU_MOVES, XIAOJU_PRESET } from './scene3d/xiaoju'
export { FACE_EXPRESSIONS, LOWPOLY_MODELS, LOWPOLY_PREFIX, KID_GAIT, RIG_DEFAULTS, TOON_DEFAULTS, TOON_KID_CLIPS, TOON_KID_FILE, activeToon, faceExpressionOf, isPlainColor, loadRigSource, lowpolyName, parseRigCues, rigError, rigPoseAt, rigSource, setActiveToon, setToonFrame, toonAutoColor } from './scene3d'
export type { FaceExpression, RigCue, RigPose, ToonPalette, ToonSettings } from './scene3d'
// 3D合成的卡通卡片节点（三渲二 MG 小卡片）
export { LOWPOLY_MOLECULES, TOON_CARD_DEFAULTS, TOON_CARD_KINDS, subjectColor, toonCardAt, toonCardSize } from './scene3d'
export type { ToonCardKind } from './scene3d'
// 三维动效 风格10 / 11「十万个不小心 · 二维 MG」（动效 eb7o-episode）：编排工具 / 11 按这些表校验 plan、写编排
export { EB7O_MOTION_ID, EB7O_MOTIONS, O2_ACTS, O2_CAMS, O2_ITEM_KINDS, O2_LOOKS, O2_MOLS, O2_MOVES, O2_ORGANS, O2_PARTS, O2_PROPS, O2_SETS, oops2dCues } from './fxEb7Oops2d'
export type { O2Beat, O2Cam, O2Item, O2Line, O2Move, O2Part, O2Plan } from './fxEb7Oops2d'
// 人物聚焦 / 人像排版 整片版式底板：编排工具 / 编排工具 按几何表摆零件、写版式编排
export { portraitReading } from './portraitReading'
export { EB1_DECK_IDS, eb1DeckGeom } from './fxEb1Deck'
export { EB2_DECK_IDS, eb2DeckGeom } from './fxEb2Deck'
export { parseDeckBeats, deckStateAt, deckMapSource, type DeckState } from './deckKit'

export { illustratedScene } from './fxIllustratedDeck'
export { illustratedLayoutNames } from './illustratedDeckLayouts'
export { ILLUSTRATED_ELEMENTS, ILLUSTRATED_ELEMENT_SETS } from './illustratedDeckElements'

export { readLiveCue } from './fxLiveEdit'
export { KIT_THEMES, kitTheme, kitTextOrder, KIT_LAYOUTS, KIT_TEXT_STYLES, KIT_MG, KIT_MAT_ENTER, KIT_TRANSITIONS, KIT_CAPTIONS, paintKitScene, type KitTheme } from './styleKit'
export { planKitCards, parseSrt, KIT_CARDS, type KitCard } from './styleKit'
// 人像排版 风格29–33：编排工具报字幕和脸的位置
export { softLayoutFacts, type SoftLayoutFacts } from './fxTrackSoft'

export { scoreFor as mv18Score } from './mv18Tracked'
export { registerGsDesigns } from './gsDesign'
