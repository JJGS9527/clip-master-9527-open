import { ProjectIndex } from './projectIndex'
import {
  boolParam,
  numParam,
  sameMotionValue,
  strParam,
  type MotionParamDef,
  type MotionParamGroup,
  type MotionValues
} from './motionParams'
import { isPluginEffectId } from './plugins/pluginIds'
import {
  REVERSE_RATE_MAX,
  REVERSE_RATE_MIN,
  SPEED_AMOUNT_MAX,
  SPEED_AMOUNT_MIN,
  SPEED_PRESETS,
  SPEED_V_MAX,
  SPEED_V_MIN
} from '@kb/composition-graph'
import {
  CURVE_CHANNELS,
  CURVE_CHANNEL_LABEL,
  CURVE_XS,
  buildCurveLuts,
  curveKey,
  readColorGradeExtra,
  toneDelta,
  vibranceFactor
} from './colorGrade'
import { GLARE_IDS, applyGlareOverlay, applyReflectMirror, paintGlareThumb } from './fxGlare'
import { ZEN_EFFECT_ASSETS, ZEN_IDS, applyZenWork, paintZenThumb } from './fxZen'
import { REEL_EFFECT_ASSETS, REEL_IDS, applyReelWork, paintReelThumb } from './fxReel'
import { LIST_EFFECT_ASSETS, LIST_IDS, applyListWork, paintListThumb } from './fxList'
import { WG_EFFECT_ASSETS, WG_IDS, applyWgWork, paintWgThumb } from './fxWanggan'
import { WG_OPEN_ASSETS, WG_OPEN_IDS, applyWgOpenWork, paintWgOpenThumb } from './fxWgOpen'
import { WG_PACKA_ASSETS, WG_PACKA_IDS, applyWgPackAWork, paintWgPackAThumb } from './fxWgPackA'
import { WG_PACKB_ASSETS, WG_PACKB_IDS, applyWgPackBWork, paintWgPackBThumb } from './fxWgPackB'
import { SY_EFFECT_ASSETS, SY_IDS, applySyWork, paintSyThumb } from './fxShiyi'
import { EB1_EFFECT_ASSETS, EB1_IDS, applyEb1Work, paintEb1Thumb } from './fxEb1'
import { EB1_DECK_ASSETS, EB1_DECK_IDS, EB1_DECK_PAINTERS, paintEb1DeckThumb } from './fxEb1Deck'
import { EB2_EFFECT_ASSETS, EB2_IDS, applyEb2Work, paintEb2Thumb } from './fxEb2'
import { EB2B_EFFECT_ASSETS, EB2B_IDS, EB2B_PAINTERS, paintEb2bThumb } from './fxEb2b'
import { EB2_DECK_ASSETS, EB2_DECK_IDS, EB2_DECK_PAINTERS, paintEb2DeckThumb } from './fxEb2Deck'
import { EB3_EFFECT_ASSETS, EB3_IDS, EB3_SUBCUT_IDS, applyEb3Work, paintEb3Thumb } from './fxEb3'
import { SUBFX_MODES } from './fxEb3Subs'
import { EB3S1_BASE_IDS, EB3S1_EFFECT_ASSETS, EB3S1_IDS, EB3S1_PAINTERS, paintEb3s1Thumb } from './fxEb3s1'
import { EB3S1_ZONE_ASSETS, EB3S1_ZONE_IDS, EB3S1_ZONE_PAINTERS } from './fxEb3s1Zone'
import { EB3S2_EFFECT_ASSETS, EB3S2_IDS, EB3S2_ORDER, EB3S2_PAINTERS, paintEb3s2Thumb } from './fxEb3s2'
import { EB3S3_EFFECT_ASSETS, EB3S3_IDS, EB3S3_ORDER, EB3S3_PAINTERS, paintEb3s3Thumb } from './fxEb3s3'
import { endEb3s3Layer } from './fxEb3s3Kit'
import { EB3S4_EFFECT_ASSETS, EB3S4_IDS, EB3S4_ORDER, EB3S4_PAINTERS, paintEb3s4Thumb } from './fxEb3s4'
import { EB3S5_EFFECT_ASSETS, EB3S5_IDS, EB3S5_ORDER, EB3S5_PAINTERS, paintEb3s5Thumb } from './fxEb3s5'
import { endEb3s5Layer } from './fxEb3s5Kit'
import { EB3S6_EFFECT_ASSETS, EB3S6_IDS, EB3S6_ORDER, EB3S6_PAINTERS, paintEb3s6Thumb } from './fxEb3s6'
import { EB3SRC_EFFECT_ASSETS, EB3SRC_IDS, EB3SRC_ORDER, EB3SRC_PAINTERS, paintEb3SrcThumb } from './fxEb3Src'
import { EB3S7_EFFECT_ASSETS, EB3S7_IDS, EB3S7_ORDER, EB3S7_PAINTERS, paintEb3s7Thumb } from './fxEb3s7'
import { EB3S6B_EFFECT_ASSETS, EB3S6B_IDS, EB3S6B_ORDER, EB3S6B_PAINTERS, paintEb3s6bThumb } from './fxEb3s6b'
import { EB3S7B_EFFECT_ASSETS, EB3S7B_IDS, EB3S7B_ORDER, EB3S7B_PAINTERS, paintEb3s7bThumb } from './fxEb3s7b'
import { EB3S8_EFFECT_ASSETS, EB3S8_IDS, EB3S8_ORDER, EB3S8_PAINTERS, paintEb3s8Thumb } from './fxEb3s8'
import { endEb3s8Layer } from './fxEb3s8Kit'
import { EB3S9_EFFECT_ASSETS, EB3S9_IDS, EB3S9_ORDER, EB3S9_PAINTERS, paintEb3s9Thumb } from './fxEb3s9'
import { EB3B_EFFECT_ASSETS, EB3B_IDS, EB3B_PAINTERS, paintEb3bThumb } from './fxEb3b'
import { EB3C_EFFECT_ASSETS, EB3C_IDS, EB3C_PAINTERS, paintEb3cThumb } from './fxEb3c'
import { EB3D_EFFECT_ASSETS, EB3D_IDS, EB3D_PAINTERS, paintEb3dThumb } from './fxEb3d'
import { EB3E_EFFECT_ASSETS, EB3E_IDS, EB3E_PAINTERS, paintEb3eThumb } from './fxEb3e'
import { EB3F_EFFECT_ASSETS, EB3F_IDS, EB3F_ORDER, EB3F_PAINTERS, paintEb3fThumb } from './fxEb3f'
import { EB3G_EFFECT_ASSETS, EB3G_IDS, EB3G_PAINTERS, paintEb3gThumb } from './fxEb3g'
import { EB3H_EFFECT_ASSETS, EB3H_IDS, EB3H_ORDER, EB3H_PAINTERS, paintEb3hThumb } from './fxEb3h'
import { EB3S11_EFFECT_ASSETS, EB3S11_IDS, EB3S11_ORDER, EB3S11_PAINTERS, paintEb3s11Thumb } from './fxEb3s11'
import { EB3I_EFFECT_ASSETS, EB3I_IDS, EB3I_PAINTERS, paintEb3iThumb } from './fxEb3i'
import { EB3CITY_EFFECT_ASSETS, EB3CITY_IDS, EB3CITY_PAINTERS, paintEb3CityThumb } from './fxEb3City'
import { EB3J_EFFECT_ASSETS, EB3J_IDS, EB3J_PAINTERS, paintEb3jThumb } from './fxEb3j'
import { EB3K_EFFECT_ASSETS, EB3K_IDS, EB3K_PAINTERS, paintEb3kThumb } from './fxEb3k'
import { EB3L_EFFECT_ASSETS, EB3L_IDS, EB3L_PAINTERS, paintEb3lThumb } from './fxEb3l'
import { EB3M_EFFECT_ASSETS, EB3M_IDS, EB3M_PAINTERS, paintEb3mThumb } from './fxEb3m'
import { EB3N_EFFECT_ASSETS, EB3N_IDS, EB3N_PAINTERS, paintEb3nThumb } from './fxEb3n'
import { EB3O_EFFECT_ASSETS, EB3O_IDS, EB3O_PAINTERS, paintEb3oThumb } from './fxEb3o'
import { EB3P_EFFECT_ASSETS, EB3P_IDS, EB3P_PAINTERS, paintEb3pThumb } from './fxEb3p'
import { EB3Q_EFFECT_ASSETS, EB3Q_IDS, EB3Q_PAINTERS, paintEb3qThumb } from './fxEb3q'
import { EB3R_EFFECT_ASSETS, EB3R_IDS, EB3R_PAINTERS, paintEb3rThumb } from './fxEb3r'
import { EB3CAUTION_EFFECT_ASSETS, EB3CAUTION_IDS, EB3CAUTION_PAINTERS, paintEb3CautionThumb } from './fxEb3Caution'
import { EB3POP_EFFECT_ASSETS, EB3POP_IDS, EB3POP_PAINTERS, paintEb3PopThumb } from './fxEb3Popdoodle'
import { EB3HT_EFFECT_ASSETS, EB3HT_IDS, EB3HT_PAINTERS, paintEb3HtThumb } from './fxEb3Halftone'
import { EB3BOX_EFFECT_ASSETS, EB3BOX_IDS, EB3BOX_PAINTERS, paintEb3BoxThumb } from './fxEb3Snackbox'
import { EB3SW_EFFECT_ASSETS, EB3SW_IDS, EB3SW_PAINTERS, paintEb3SwThumb } from './fxEb3Sweetwin'
import { EB3TIDE_EFFECT_ASSETS, EB3TIDE_IDS, EB3TIDE_PAINTERS, paintEb3TideThumb } from './fxEb3Tide'
import { EB3DRAFT_EFFECT_ASSETS, EB3DRAFT_IDS, EB3DRAFT_PAINTERS, paintEb3DraftThumb } from './fxEb3Draft'
import { EB3NMETRO_EFFECT_ASSETS, EB3NMETRO_IDS, EB3NMETRO_PAINTERS, paintEb3NordMetroThumb } from './fxEb3NordMetro'
import { EB3NTUN_EFFECT_ASSETS, EB3NTUN_IDS, EB3NTUN_PAINTERS, paintEb3NordTunnelThumb } from './fxEb3NordTunnel'
import { EB3NLIST_EFFECT_ASSETS, EB3NLIST_IDS, EB3NLIST_PAINTERS, paintEb3NordListThumb } from './fxEb3NordList'
import { EB3NXER_EFFECT_ASSETS, EB3NXER_IDS, EB3NXER_PAINTERS, paintEb3NordXeroxThumb } from './fxEb3NordXerox'
import { EB3NWAVE_EFFECT_ASSETS, EB3NWAVE_IDS, EB3NWAVE_PAINTERS, paintEb3NordWaveThumb } from './fxEb3NordWave'
import { EB3NSLICE_EFFECT_ASSETS, EB3NSLICE_IDS, EB3NSLICE_PAINTERS, paintEb3NordSliceThumb } from './fxEb3NordSlice'
import { EB3NTICK_EFFECT_ASSETS, EB3NTICK_IDS, EB3NTICK_PAINTERS, paintEb3NordTickerThumb } from './fxEb3NordTicker'
import { EB3NSLASH_EFFECT_ASSETS, EB3NSLASH_IDS, EB3NSLASH_PAINTERS, paintEb3NordSlashThumb } from './fxEb3NordSlash'
import { EB3NWHEEL_EFFECT_ASSETS, EB3NWHEEL_IDS, EB3NWHEEL_PAINTERS, paintEb3NordWheelThumb } from './fxEb3NordWheel'
import { EB3S_EFFECT_ASSETS, EB3S_IDS, EB3S_PAINTERS, paintEb3sThumb } from './fxEb3s'
import { EB3T_EFFECT_ASSETS, EB3T_IDS, EB3T_PAINTERS, paintEb3tThumb } from './fxEb3t'
import { EB3SKETCH_EFFECT_ASSETS, EB3SKETCH_IDS, EB3SKETCH_PAINTERS, paintEb3SketchThumb } from './fxEb3Sketch'
import { EB3DUO_EFFECT_ASSETS, EB3DUO_IDS, EB3DUO_PAINTERS, paintEb3DuoThumb } from './fxEb3Duo'
import { EB3CLOUD_EFFECT_ASSETS, EB3CLOUD_IDS, EB3CLOUD_PAINTERS, paintEb3CloudThumb } from './fxEb3Cloud'
import { EB3OIL_EFFECT_ASSETS, EB3OIL_IDS, EB3OIL_PAINTERS, paintEb3OilThumb } from './fxEb3Oil'
import { EB3VINYL_EFFECT_ASSETS, EB3VINYL_IDS, EB3VINYL_PAINTERS, paintEb3VinylThumb } from './fxEb3Vinyl'
import { EB3CERAMIC_EFFECT_ASSETS, EB3CERAMIC_IDS, EB3CERAMIC_PAINTERS, paintEb3CeramicThumb } from './fxEb3Ceramic'
import { EB3ENV_EFFECT_ASSETS, EB3ENV_IDS, EB3ENV_PAINTERS, paintEb3EnvelopeThumb } from './fxEb3Envelope'
import { EB3PIX_EFFECT_ASSETS, EB3PIX_IDS, EB3PIX_PAINTERS, paintEb3PixmapThumb } from './fxEb3Pixmap'
import { EB3STOPMO_EFFECT_ASSETS, EB3STOPMO_IDS, EB3STOPMO_PAINTERS, paintEb3StopmoThumb } from './fxEb3Stopmo'
import { EB3ENGRAVE_EFFECT_ASSETS, EB3ENGRAVE_IDS, EB3ENGRAVE_PAINTERS, paintEb3EngraveThumb } from './fxEb3Engrave'
import { EB3CUTMAT_EFFECT_ASSETS, EB3CUTMAT_IDS, EB3CUTMAT_PAINTERS, paintEb3CutmatThumb } from './fxEb3Cutmat'
import { EB7SCI_EFFECT_ASSETS, EB7SCI_IDS, EB7SCI_PAINTERS, paintEb7SciThumb } from './fxEb7Sci'
import { EB3FLOATHEAD_EFFECT_ASSETS, EB3FLOATHEAD_IDS, EB3FLOATHEAD_PAINTERS, paintEb3FloatheadThumb } from './fxEb3Floathead'
import { CLEAN_EFFECT_ASSETS, CLEAN_IDS, CLEAN_PAINTERS, paintCleanThumb } from './fxCleanStyles'
import { ER1S2_EFFECT_ASSETS, ER1S2_IDS, ER1S2_PAINTERS, paintEr1s2Thumb } from './fxEr1s2'
import { ER1S3_EFFECT_ASSETS, ER1S3_IDS, ER1S3_PAINTERS, paintEr1s3Thumb } from './fxEr1s3'
import { ER1S4_EFFECT_ASSETS, ER1S4_IDS, ER1S4_PAINTERS, paintEr1s4Thumb } from './fxEr1s4'
import { FINANCE_EFFECTS, FINANCE_EFFECT_IDS, FINANCE_PAINTERS, paintFinanceThumb } from './fxFinanceReels'
import { E10_REF_ASSETS, E10_REF_IDS, E10_REF_PAINTERS, paintE10RefThumb } from './fxEditor10Reference'
import { E11_ASSETS, E11_IDS, E11_PAINTERS, paintE11Thumb } from './fxEditor11'
import { E12_ASSETS, E12_IDS, E12_PAINTERS, paintE12Thumb } from './fxE12Book'
import { E10_FRAME_ASSETS, E10_FRAME_IDS, E10_FRAME_PAINTERS, paintE10FrameThumb } from './fxEditor10Frames'
import { LAB_LENS, drawLabLens } from './fxLabLens'
import { CASE_ASSETS, CASE_IDS, CASE_PAINT, caseThumb } from './fxCaseFile'
import { E10H_ASSETS, E10H_IDS, E10H_PAINTERS, paintE10HalfThumb } from './fxE10Half'
import { E2T_ASSETS, E2T_IDS, E2T_PAINTERS, paintE2tThumb } from './fxE2t'
import { EB8_MV_ASSETS, EB8_MV_IDS, EB8_MV_PAINTERS, paintEb8MvThumb } from './fxEditor8Mv'
import { VLOG_ASSETS, VLOG_IDS, VLOG_PAINTERS, paintVlogThumb } from './fxEditor10Vlog'
import { R1_REELS_ASSETS, R1_REELS_IDS, R1_REELS_PAINTERS, paintR1ReelsThumb } from './fxEditorR1Reels'
import { AI_DEPTH_FX_ASSETS, AI_DEPTH_FX_IDS, AI_DEPTH_PAINTERS, paintAiDepthThumb } from './fxAiDepth'
import { GLASS_EFFECTS, GLASS_EFFECT_IDS, GLASS_PAINTERS, paintGlassThumb } from './fxGlass'
import { WCARD_EFFECTS, WCARD_EFFECT_IDS, WCARD_PAINTERS, paintWcardThumb } from './fxWcardStyle'
import { HAND_EFFECTS, HAND_EFFECT_IDS, HAND_PAINTERS, paintHandThumb } from './fxHdStyle'
// 律动图文 风格7「手绘卡片」（fxSketchCard.ts，画法在 sketchCard*.ts）
import { SK_EFFECTS, SK_EFFECT_IDS, SK_PAINTERS, paintSketchThumb } from './fxSketchCard'
// 律动图文 风格8「橙色章节卡」（fxOrangeCard.ts，画法在 orangeCard*.ts）
import { OC_EFFECTS, OC_EFFECT_IDS, OC_PAINTERS, paintOrangeThumb } from './fxOrangeCard'
import { PX_EFFECTS, PX_EFFECT_IDS, PX_PAINTERS, paintPixelThumb } from './fxPixelCard'
import { PUSH_EFFECTS, PUSH_EFFECT_IDS, PUSH_PAINTERS, paintPushThumb } from './fxPushStyles'
import { TRACK_SOFT_EFFECTS, TRACK_SOFT_IDS, TRACK_SOFT_PAINTERS, paintTrackSoftThumb } from './fxTrackSoft'

import { BOARD_EFFECTS, BOARD_EFFECT_IDS, BOARD_PAINTERS, paintBoardThumb } from './fxBoardStyle'
import { ER2S2_EFFECT_ASSETS, ER2S2_IDS, ER2S2_PAINTERS, paintEr2s2Thumb } from './fxNoteStyle'
import { EB7_EFFECT_ASSETS, EB7_IDS, EB7_PAINTERS, paintEb7Thumb } from './fxEb7Planets'
import { EB7A_EFFECT_ASSETS, EB7A_IDS, EB7A_PAINTERS, paintEb7aThumb } from './fxEb7Arena'
import { EB7M_EFFECT_ASSETS, EB7M_IDS, EB7M_PAINTERS, paintEb7mThumb } from './fxEb7Mg'
import { EB7P_EFFECT_ASSETS, EB7P_IDS, EB7P_PAINTERS, paintEb7pThumb } from './fxEb7Saas'
import { EB7D_EFFECT_ASSETS, EB7D_IDS, EB7D_PAINTERS, paintEb7dThumb } from './fxEb7Mv'
import { EB7K_EFFECT_ASSETS, EB7K_IDS, EB7K_PAINTERS, paintEb7kThumb } from './fxEb7Key'
import { EB7H_EFFECT_ASSETS, EB7H_IDS, EB7H_PAINTERS, paintEb7hThumb } from './fxEb7Hand'
import { EB7T_EFFECT_ASSETS, EB7T_IDS, EB7T_PAINTERS, paintEb7tThumb } from './fxEb7Tf'
import { E7_DOC_ASSETS, E7_DOC_IDS, E7_DOC_PAINTERS, paintE7DocThumb } from './fxEditor7Doc'
import { E7_REMAKE_ASSETS, E7_REMAKE_IDS, E7_REMAKE_PAINTERS, paintE7RemakeThumb } from './fxEditor7Remake'
import { EB6TUT_EFFECT_ASSETS, TUTCAM_ID, paintEb6TutThumb, tutCamTransform } from './fxEb6Tutorial'
import { STORY_EFFECT_ASSETS, STORYCAM_ID, paintStoryThumb, storyCamTransform } from './fxEb7Story'
import { EB4FISH_EFFECT_ASSETS, EB4FISH_IDS, EB4FISH_PAINTERS, paintEb4FishThumb } from './fxEb4Fish'
import { EB5FRENZY_EFFECT_ASSETS, EB5FRENZY_IDS, EB5FRENZY_PAINTERS, paintEb5FrenzyThumb } from './fxEb5Frenzy'
import { EB5FILTER_EFFECT_ASSETS, EB5FILTER_IDS, EB5FILTER_PAINTERS, paintEb5FilterThumb } from './fxEb5Filter'
import { EB5BEAT_EFFECT_ASSETS, EB5BEAT_IDS, EB5BEAT_PAINTERS, paintEb5BeatThumb } from './fxEb5Beat'
import { EB6COMPARE_EFFECT_ASSETS, EB6COMPARE_IDS, EB6COMPARE_PAINTERS, paintEb6CompareThumb } from './fxEb6Compare'
import { EB6REEL_EFFECT_ASSETS, EB6REEL_IDS, EB6REEL_PAINTERS, paintEb6ReelThumb } from './fxEb6Reel'
import { EB6PROMO_EFFECT_ASSETS, EB6PROMO_IDS, EB6PROMO_PAINTERS, paintEb6PromoThumb } from './fxEb6Promo'
import { REELS2_ASSETS, REELS2_IDS, REELS2_PAINTERS, paintReels2Thumb } from './fxEb6Reels'
import { REELS3_ASSETS, REELS3_IDS, REELS3_PAINTERS, paintReels3Thumb } from './fxEb6Reels3'
import { FACE_EFFECT_ASSETS, FACE_IDS, applyFaceBox, paintFaceThumb } from './fxFace'
import { LIVE_LIP_ID } from './fxLiveLips'
import type { FaceMeshSample } from './faceMeshes'
import { BOOK_EFFECT_ASSETS, BOOK_IDS, applyBookWork, paintBookThumb } from './fxBook'
import { FILM_MASK_ASSETS, FILM_MASK_IDS, applyFilmMaskWork, paintFilmMaskThumb } from './fxFilmMask'
import { KNOCKOUT_ASSETS, KNOCKOUT_IDS, applyKnockoutWork, paintKnockoutThumb } from './fxKnockout'
import { COLOR_SPLIT_ASSETS, COLOR_SPLIT_ID, COLOR_SPLIT_IDS, applyColorSplitWork, colorSplitPassThrough, paintColorSplitThumb } from './fxColorSplit'
import { MATTE_ENTRY_ASSETS, MATTE_ENTRY_IDS, applyMatteEntryWork, paintMatteEntryThumb } from './fxMatteEntry'
import { ROTO_MASK_ASSETS, ROTO_MASK_IDS, applyRotoMaskWork, paintRotoMaskThumb } from './fxRotoMask'
import { FRAMING_IDS, TRACK_FACE_ASSETS, TRACK_FACE_IDS, applyTrackFaceWork, framingTransform, paintTrackFaceThumb } from './fxTrackFace'
import { applyTrackPlusWork, paintTrackPlusThumb, stabilizeTransform } from './fxTrackPlus'
import { colorRestorePixels, colorRestorePlan } from './fxColorRestore'
import { PANEL_BEAT_ID, PANEL_BEAT_PATTERN_LABELS } from './splitPanelBeat'
import { GROW_ID } from './splitGrow'
import { PIP_BEAT_ID, VLOG_CUT_ID } from './splitWindows'
import { TALK_CARD_ID } from './talkCardLayout'
import { TALK_FONT_OPTIONS, TALK_TEXTURE_OPTIONS, TALK_THEME_OPTIONS } from './splitTalkCard'
import { TALK_TOPIC_OPTIONS } from './talkCardTopics'
import {
  TALK_BG_PATTERNS,
  TALK_BG_PATTERN_NAMES,
  TALK_BORDER_NAMES,
  TALK_BORDER_STYLES,
  TALK_DECOR_OPTIONS,
  TALK_FRAME_NAMES,
  TALK_FRAME_STYLES,
  TALK_FREE_NAMES,
  TALK_FREE_STYLES,
  TALK_GAP_NAMES,
  TALK_GAP_STYLES
} from './talkCardDecor'
import { MOTION_TALK_ID } from './motionTalkLayout'
import { DETAIL_SHOW_ID } from './detailShowLayout'
import { DS_TEMPLATE_OPTIONS } from './detailShowLooks'
import { DETAIL_SHOW_ARR_OPTIONS, DETAIL_SHOW_BG_OPTIONS, DETAIL_SHOW_BORDER_OPTIONS } from './splitDetailShow'
import { PC_ASPECT_OPTIONS, PC_WINDOW_ID } from './pcWindowLayout'
import { PC_DEFAULT_TEMPLATE, PC_TEMPLATE_OPTIONS } from './pcWindowTemplates'
import { PC_BG_OPTIONS, PC_ENTER_OPTIONS, PC_EXIT_OPTIONS, PC_FONT_OPTIONS, PC_SUB_ANIM_OPTIONS } from './splitPcWindow'
import {
  MOTION_TALK_BG_OPTIONS,
  MOTION_TALK_BORDER_OPTIONS,
  MOTION_TALK_EASE_OPTIONS,
  MOTION_TALK_FONT_OPTIONS,
  MOTION_TALK_LAYOUT_OPTIONS,
  MOTION_TALK_LOOK_OPTIONS,
  MOTION_TALK_REVEAL_OPTIONS,
  MOTION_TALK_SUB_OPTIONS,
  MOTION_TALK_TEMPLATE_OPTIONS,
  MOTION_TALK_THEME_OPTIONS
} from './splitMotionTalk'
import { effectFontOptions } from './effectFonts'
import {
  MORE_DEST_IDS,
  PASTEL_DEFAULT_AMOUNT,
  MORE_PIXEL_IDS,
  applyMoreDest,
  applyMoreOver,
  applyMoreOverlay,
  applyMorePixels,
  paintMoreThumb
} from './fxMore'
import { fadeEnvelope, glowOffsetPx, glowSizePx, paintGlow, tintMultipliers } from './glowCore'
import {
  applyCinemaDest,
  applyCinemaOver,
  applyCinemaOverlay,
  foldCinemaTransform,
  paintCinemaThumb
} from './fxCinema'
import {
  applyViralDest,
  applyViralOver,
  applyViralOverlay,
  distortViralWork,
  foldViralTransform,
  paintViralThumb,
  viralHidesMain
} from './fxViral'
import {
  applyEase,
  isRailShowcase,
  isSplitEffect,
  paintSplitThumb,
  splitGeometryDefaults,
  splitCellRoles,
  splitGeometrySpec,
  splitParamsInUse,
  splitTitleUse,
  type SplitTitleUse
} from './split'
import { installSplitRef, splitRefEntries } from './splitRef'
import {
  AREA_CONTROL_KEYS,
  AREA_CONTROL_PARAMS,
  areaBlendMode,
  areaControlsActive,
  areaStrength,
  paintAreaMask,
  withoutAreaControls
} from './fxAreaControls'
import {
  FILTER_EXTRA_PARAMS,
  TONAL_PARAMS,
  applyFilterExtras,
  applyTone,
  filterExtrasActive,
  scaledTime,
  toneActive,
  withCenter,
  wrapperActive,
  wrapperParamsOf
} from './fxFilterExtras'
// 「排版」一族（排版-开发 模板图复刻）：模块加载时往 splitRef 的登记表里 defPb，必须排在下面 installSplitRef() 之前
import './layoutPb'
import {
  GEOMETRY_FX_IDS,
  STABILIZE_IDS,
  TRACKER_OPTIONS,
  TRACK_EFFECT_ASSETS,
  TRACK_IDS,
  TRACK_PLUS_IDS,
  applyTrackWork,
  fxGeometryEpoch,
  paintMatteTrackGuide,
  paintRotoGuide,
  paintSourceAlpha,
  paintTrackThumb,
  paintTrackedAlpha,
  recordFxGeometry,
  trackDataParams,
  trackMotionOf,
  type RefAlpha,
  type SrcMap
} from './fxTrack'
import { brushMatteAlpha, decodeMask, maskKeyOf } from './tracking'
import { parseRotoRef } from './rotoCodec'
import { chokeAlpha, rotoFrameAt, type RotoFrame } from './rotoMasks'
import { previewLog } from './previewLog'
import { fontFamilyOf, fontOptions, fontString } from './fontKit'

export const EFFECT_PATH_PREFIX = 'kb-effect:'

export type EffectCategory =
  /** 「基础效果」：面板上的聚合分类，表示支持关键帧的静态参数效果（不对应具体 asset 的 category） */
  | 'base'
  | 'key'
  | 'crop'
  | 'mask'
  | 'color'
  | 'filter'
  | 'style'
  | 'layout'
  /** 排版（layoutPb/：照「排版-开发」模板图复刻的成品排版——格子 + 标题 / 名片 / 清单 / 气泡等整套装饰） */
  | 'template'
  /** 文字遮罩（fxFilmMask.ts：东方电影标题当遮罩，画面从毛笔 / 宋体大字里透出来，可推进穿字入画） */
  | 'textmask'
  /** 并列句排版（fxList.ts：一口气说几个并列的词，每个词卡点出现） */
  | 'list'
  /** 网感口播包装（fxWanggan.ts：学自「Z嗯」教程的开场 / 空间 / 大字包装，现成的） */
  | 'wanggan'
  /** 口播包装（fxShiyi.ts：学自一位口播剪辑博主的成片：缩窗 / 圆头像 / 多画面 / 速度线推近 / 虚化面板 / 换背景） */
  | 'talk'
  /** 人物聚焦（fxEb1.ts：画面效果：圆形聚焦 / 压暗竖排字 / 情绪暗角 / 反应色闪 / 四分屏 / 并列句多窗 / DV / 回忆 / 倒带…） */
  | 'eb1'
  /** 人像排版（fxEb2.ts：口播排版：外框标题版 / 圆头像 / 上下分屏 / 三段条带 / 斜切 / 抠像描边 / 巨字在人后 / 圆形环绕字 / 四角巨字 / 透视卡…） */
  | 'eb2'
  /** 多层版式（fxEb3.ts：第一种剪辑风格：浅色方格纸底 + 顶部标题 + 中间素材 + 底部人物） */
  | 'eb3'
  | 'glass'
  | 'aidepth'
  | 'er1reels'
  | 'editor11'
  /** 读书展示 风格1「绘本长卷」（fxE12Book.ts） */
  | 'editor12'
  | 'editor10vlog'
  /** 旅行影像 风格10–14「半长篇幅剪辑」（fxE10Half.ts） */
  | 'editor17'
  | 'editor10half'
  | 'editor2track'
  | 'editor8mv'
  | 'editor7doc'
  /** 人脸（fxFace.ts：美颜 + 搞怪变形，按逐帧 478 个五官点做，点由属性面板自动识别） */
  | 'face'
  | 'showcase'
  | 'motion'
  | 'viral'
  /** 自定义效果（对话里定义的分屏等，见 effectDoc.ts） */
  | 'custom'
  /** 跟踪（fxTrack.ts：平面跟踪 / 人脸跟踪，OpenCV 在 Worker 里算，结果存在效果参数里） */
  | 'track'

/**
 * 支持关键帧的分类：这些都是「静态参数型」效果，参数可以随时间做插值
 * （其它剪辑软件里同样支持给这些参数打关键帧）。
 * 动态 / 热门 / 分屏 / 展示 属于时间轴动画，不需要关键帧。
 */
export const KEYFRAME_CATEGORIES: ReadonlySet<EffectCategory> = new Set([
  'key',
  'crop',
  'mask',
  'color',
  'filter',
  'style'
])

/**
 * 在支持关键帧的分类里，这几个其实是「时间驱动」的动画（逐字、卡点、多轨滑入等），
 * 参数不随时间插值，所以不算基础效果。
 */
export const NON_KEYFRAME_EFFECT_IDS: ReadonlySet<string> = new Set([
  'fx-doodle',
  'fx-mask-beats',
  // 色彩分割卡点（fxColorSplit.ts）：遮罩按拍点一组组切换，时间由 beats 驱动
  'fx-color-split',
  // 抠像入场动画 / 剪影闪色（fxMatteEntry.ts）：按效果条内的时间走（进场、离场、闪的时间点），不插值
  'fx-matte-enter',
  'fx-silhouette-flash',
  'fx-matte-clones',
  'fx-diag-split-in',
  'fx-split-diag-mask',
  'fx-text-mask',
  'fx-text-mask-kinetic',
  // 病毒式图文片里的一次性动作（升起 / 依次弹出 / 换数字 / 波纹长开）：时间由 inSec 驱动，不插值
  'fx-reel-blurrise',
  'fx-reel-stamps',
  'fx-reel-odometer',
  'fx-reel-ripple'
])

/** 这个效果能不能打关键帧（基础效果） */
export function effectSupportsKeyframe(def: { id: string; category: EffectCategory }): boolean {
  return def.id === LIVE_LIP_ID || (KEYFRAME_CATEGORIES.has(def.category) && !NON_KEYFRAME_EFFECT_IDS.has(def.id))
}

/** 面板 / 助手按分类筛选：'base' 是聚合分类，其余按 asset 自身的 category */
export function effectMatchesCategory(
  def: { id: string; category: EffectCategory },
  filter: EffectCategory | 'all'
): boolean {
  if (filter === 'all') return true
  if (filter === 'base') return effectSupportsKeyframe(def)
  return def.category === filter
}

export type EffectAssetDef = {
  id: string
  name: string
  category: EffectCategory
  durationFrames: number
  params: MotionParamDef[]
}

export type AppliedEffect = {
  id: string
  params?: MotionValues
  progress?: number
  time?: number
  duration?: number
  /** 效果条对应的片段 id（供引擎注入音频卡点等外部数据） */
  clipId?: string
  /** 片段所在层序（用于按轨道差异化，如对角遮罩滑入） */
  layerIndex?: number
  /** 素材自身宽高（原始比例，供撕纸描边这类需要「按素材比例」的效果使用） */
  srcW?: number
  srcH?: number
  /** 音频卡点时间（相对效果片段起点的秒数），由引擎按所选音频轨标记注入 */
  beats?: number[]
  /**
   * 一帧多少秒（引擎传 1/fps）。动态类效果按**帧中点**取样：第一帧不是入场的起点（完全看不见），
   * 最后一帧也不是出场的终点 —— 否则切点两侧各有一帧是空的（出场走完 + 下一段入场还没开始）。
   * 不传按 0 算（缩略图等连续取样的场合）。
   */
  frameSec?: number
  /**
   * 动态类效果在它作用的那段画面上真正起作用的时间窗（秒，相对效果条起点）=
   * 效果条 ∩ 目标片段。入场从窗口开头算、出场在窗口末尾走完、片段太短时入出场按比例压缩。
   * 由引擎在找作用目标时填；不传 = 整条效果条（缩略图、复合效果链里）。
   *
   * 原来计时只看效果条：效果条比画面早开始 10 帧，画面一出现入场就已经走了六成；
   * 效果条压着两段画面，前一段只有入场、后一段只有出场。
   */
  winStart?: number
  winEnd?: number
  /**
   * 作用目标片段的人脸框（源画面 0..1，来自 Clip.face），由引擎在找作用目标时填。
   * 网感这类排版效果靠它避开人脸、把人像窗口对准脸；没有就按口播常见构图猜。
   */
  face?: { x: number; y: number; w: number; h: number }
  /**
   * 作用目标这一帧取的是素材的第几秒（ResolvedLayer.sourceTimeSec），由引擎在找作用目标时填。
   * 跟踪类效果按它查跟踪数据：跟踪结果按素材帧号存，挪片段、裁入点、变速都不用重跟。
   * 不传（缩略图、复合效果链里）= 不跟踪，区域停在参考帧上。
   */
  srcTime?: number
  /** 作用目标片段 / 素材的 id：跟踪数据是对哪条素材算的，效果条挪到别的素材上就不能再用 */
  targetClipId?: string
  targetAssetId?: string
  /**
   * 人脸类效果直接给定的五官点（效果面板的示例图用）。一般不传：引擎按参数 mesh + srcTime 去五官点文件里取。
   */
  faceMesh?: FaceMeshSample | null
  /** 多人打码直接给定的几张脸（自测用）。一般不传：按参数 mesh 里的多张脸取 */
  faceMeshes?: FaceMeshSample[] | null
  /**
   * 这一段时间窗要不要做入场 / 出场，由引擎在找作用目标时填（规则见 engine.ts 的 timedToTarget）：
   * - enterAligned = false：效果条从更早的画面延续过来（跨过了剪切点），或者入点上的交接点转场已经充当入场。
   * - exitAligned = false：效果条还要延续到下一段画面，或者出点上的交接点转场已经充当出场。
   * 效果条从画面中间开始 / 在画面中间结束时照常做（入场从效果条起点开始、出场在效果条终点走完）。
   * 不传（缩略图里）按要做处理。
   */
  enterAligned?: boolean
  exitAligned?: boolean
}

export type MaskBeatsResolver = (
  clipId: string,
  params: MotionValues,
  durationSec: number
) => number[]

let maskBeatsResolver: MaskBeatsResolver = () => []

export function setMaskBeatsResolver(resolver: MaskBeatsResolver): void {
  maskBeatsResolver = resolver
}

export type DrawBox = { x: number; y: number; w: number; h: number }

export type EffectImageLookup = (path: string) => CanvasImageSource | null

let effectImageLookup: EffectImageLookup = () => null

import { withMotionImageProbe } from './motionImages'
export function withEffectImageProbe<T>(sample:HTMLCanvasElement,paint:()=>T):T{
  const previous=effectImageLookup
  // Existing kb-material tokens and local paths also need a placeholder:
  // at inspection time their live frame has usually not been decoded yet.
  effectImageLookup=key=>key?.trim()?sample:null
  try{return withMotionImageProbe(sample,paint)}finally{effectImageLookup=previous}
}
export function setEffectImageLookup(lookup: EffectImageLookup): void {
  effectImageLookup = lookup
}

export const EFFECT_CATEGORIES: Array<{ id: EffectCategory | 'all'; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'base', label: '基础效果' },
  { id: 'track', label: '跟踪' },
  { id: 'layout', label: '分屏' },
  { id: 'template', label: '排版' },
  { id: 'textmask', label: '文字遮罩' },
  { id: 'list', label: '并列句' },
  { id: 'wanggan', label: '网感' },
  { id: 'talk', label: '口播' },
  { id: 'eb1', label: '人物聚焦' },
  { id: 'eb2', label: '人像排版' },
  { id: 'glass', label: '雾面玻璃' },
  { id: 'aidepth', label: '蓝阶实验室' },
  { id: 'er1reels', label: '播客与看房' },
  { id: 'editor11', label: '节奏预告 · 遮罩抠像' },
  { id: 'editor12', label: '读书展示 · 绘本长卷' },
  { id: 'editor10vlog', label: '日常 Vlog' },
  { id: 'editor17', label: '案件解读 · 法律案件解读' },
  { id: 'editor10half', label: '半长篇幅剪辑' },
  { id: 'editor2track', label: '跟头口播' },
  { id: 'editor8mv', label: '歌词影像 · 歌词 MV' },
  { id: 'editor7doc', label: '档案拼贴' },
  { id: 'face', label: '人脸' },
  { id: 'showcase', label: '展示' },
  { id: 'motion', label: '动态' },
  { id: 'viral', label: '热门' },
  { id: 'custom', label: '自定义' }
]

/** 「基础效果」里的二级分类（点进去后再按这些细分） */
export const BASE_EFFECT_GROUPS: Array<{ id: EffectCategory | 'all'; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'crop', label: '画面' },
  { id: 'mask', label: '遮罩' },
  { id: 'color', label: '调色' },
  { id: 'filter', label: '滤镜' },
  { id: 'style', label: '样式' },
  { id: 'key', label: '抠像' }
]

export const EFFECT_PARAM_GROUPS: Array<{ id: MotionParamGroup; label: string }> = [
  { id: 'look', label: '外观' },
  // 人脸分类（fxFace.ts）：美颜的皮肤处理、脸型调整、美妆分成三组
  { id: 'skin', label: '皮肤（磨皮 / 美白）' },
  { id: 'shape', label: '脸型（瘦脸 / 大眼 / 五官）' },
  { id: 'makeup', label: '妆容（口红 / 腮红 / 眼影 / 修容）' },
  { id: 'tone', label: '影调（曝光 / 高光 / 阴影）' },
  { id: 'hue', label: '色彩（色调 / 自然饱和度）' },
  { id: 'curve', label: 'RGB 曲线' },
  { id: 'anim', label: '动画 / 曲线' },
  { id: 'transform', label: '范围' },
  { id: 'text', label: '关键词' },
  // 排版 / 分屏装饰里的元件和图片格：每个一节（显示 / 位移 / 缩放 / 旋转 / 颜色），见 layoutMods.ts
  { id: 'mods', label: '元件（显示 / 位置 / 大小 / 角度）' },
  { id: 'image', label: '素材（来自轨道）' },
  { id: 'top', label: '顶部素材展示' },
  { id: 'box', label: '底部文本框' }
]

function text(key: string, label: string, fallback = ''): MotionParamDef {
  return { key, label, type: 'text', group: 'text', default: fallback }
}

function textIn(group: MotionParamGroup, key: string, label: string, fallback = ''): MotionParamDef {
  return { key, label, type: 'text', group, default: fallback }
}

function colorIn(group: MotionParamGroup, key: string, label: string, fallback: string): MotionParamDef {
  return { key, label, type: 'color', group, default: fallback }
}

function range(
  key: string,
  label: string,
  group: MotionParamGroup,
  min: number,
  max: number,
  step: number,
  fallback: number
): MotionParamDef {
  return { key, label, type: 'range', group, min, max, step, default: fallback }
}

function color(key: string, label: string, fallback: string): MotionParamDef {
  return { key, label, type: 'color', group: 'look', default: fallback }
}

function toggle(key: string, label: string, group: MotionParamGroup, fallback: boolean): MotionParamDef {
  return { key, label, type: 'toggle', group, default: fallback }
}

function image(key: string, label: string): MotionParamDef {
  return { key, label, type: 'image', group: 'image', default: '' }
}

function select(
  key: string,
  label: string,
  group: MotionParamGroup,
  fallback: string,
  options: Array<{ value: string; label: string }>
): MotionParamDef {
  return { key, label, type: 'select', group, default: fallback, options }
}

const FADE_CURVES = [
  { value: 'linear', label: '线性' },
  { value: 'easeIn', label: '渐入' },
  { value: 'easeOut', label: '渐出' },
  { value: 'easeInOut', label: '平滑' },
  { value: 'smooth', label: 'S 曲线' },
  { value: 'bounce', label: '减速' },
  { value: 'step', label: '硬切' }
]

const FADE_REVEAL_BY = [
  { value: 'sweep', label: '从左到右' },
  { value: 'sweep-r', label: '从右到左' },
  { value: 'sweep-d', label: '从上到下' },
  { value: 'sweep-u', label: '从下到上' },
  { value: 'diagonal', label: '对角扫描' },
  { value: 'diagonal-r', label: '反向对角' },
  { value: 'radial', label: '中心扩散' },
  { value: 'radial-in', label: '边缘向心' },
  { value: 'luma', label: '按亮度' },
  { value: 'random', label: '随机溶解' },
  { value: 'cloud', label: '云雾溶解' },
  { value: 'blocks', label: '马赛克溶解' },
  { value: 'ripple', label: '波纹扩散' },
  { value: 'spiral', label: '螺旋溶解' },
  { value: 'cross', label: '十字展开' },
  { value: 'blinds', label: '百叶窗' }
]

const FADE_STYLES = [
  { value: 'bw', label: '黑白' },
  { value: 'sepia', label: '复古' },
  { value: 'cold', label: '冷调' },
  { value: 'warm', label: '暖调' },
  { value: 'faded', label: '褪色' },
  { value: 'noir', label: '黑白高对比' },
  { value: 'retro', label: '胶片交叉' },
  { value: 'silver', label: '银盐' },
  { value: 'dark', label: '暗场' },
  { value: 'duotone', label: '双色调' }
]

const FADE_EDGES = [
  { value: 'grid', label: '像素格发光（画面本色）' },
  { value: 'none', label: '无' },
  { value: 'glow', label: '发光' },
  { value: 'starlight', label: '星光' },
  { value: 'hearts', label: '爱心' },
  { value: 'bokeh', label: '光斑' },
  { value: 'sparkle', label: '闪光十字' },
  { value: 'pixels', label: '彩色像素' },
  { value: 'mosaic', label: '马赛克方块' },
  { value: 'fire', label: '火花' }
]

const FADE_COLOR_MODES = [
  { value: 'global', label: '整体回彩 + 扫光' },
  { value: 'front', label: '扫过才回彩' }
]

/**
 * 色彩还原的参数（公式在 fxColorRestore.ts）。
 *
 * 旧参数的 id 和选项值一个没动（工程里存着）；新增 colorMode / restoreSec / perClip / wash / lumaOrder
 * 和边缘样式 grid。想要旧版的样子：回彩方式「扫过才回彩」、还原时长 0、关掉「每段重新还原」、
 * 泛白 0、亮部先还原 0、边缘样式「发光」。
 */
function colorRestoreParams(): MotionParamDef[] {
  return [
    select('style', '风格', 'look', 'bw', FADE_STYLES),
    select('revealBy', '还原方式', 'look', 'sweep', FADE_REVEAL_BY),
    select('colorMode', '回彩方式', 'look', 'global', FADE_COLOR_MODES),
    range('restoreSec', '还原时长（秒，0 = 铺满）', 'look', 0, 6, 0.05, 1.7),
    toggle('perClip', '每段画面重新还原', 'look', true),
    range('amount', '去色强度', 'look', 0, 1, 0.01, 1),
    range('delay', '延迟', 'look', 0, 0.9, 0.01, 0),
    select('curve', '过渡曲线', 'look', 'linear', FADE_CURVES),
    range('wash', '亮部泛白', 'look', 0, 1, 0.01, 0.85),
    range('lumaOrder', '亮部先还原', 'look', 0, 1, 0.01, 1),
    select('edge', '边缘样式', 'look', 'grid', FADE_EDGES),
    range('edgeWidth', '边缘宽度', 'look', 0.004, 0.25, 0.002, 0.07),
    range('edgeAmount', '边缘强度', 'look', 0, 1, 0.01, 1),
    // 形状大小 / 间距 / 主色只有画形状的边缘样式（星光、爱心、光斑、闪光、彩色像素、火花）用得上
    { ...range('edgeSize', '形状大小', 'look', 0.01, 0.3, 0.005, 0.08), when: [{ key: 'edge', is: ['starlight', 'hearts', 'bokeh', 'sparkle', 'pixels', 'fire'] }] },
    { ...range('edgeDensity', '形状间距', 'look', 0.03, 0.35, 0.005, 0.12), when: [{ key: 'edge', is: ['starlight', 'hearts', 'bokeh', 'sparkle', 'pixels', 'fire'] }] },
    { ...color('edgeColor', '主色', '#ff2d55'), when: [{ key: 'edge', not: ['none', 'grid'] }] },
    { ...color('edgeHot', '副色 / 高光', '#ffffff'), when: [{ key: 'edge', not: ['none'] }] },
    // 发光 / 马赛克 / 像素格边缘都读它（实测），不加条件
    range('block', '像素格 / 马赛克大小', 'look', 4, 40, 1, 12),
    range('rough', '边界错落', 'look', 0, 1, 0.01, 0.45),
    range('wave', '边缘波动', 'look', 0, 1, 0.01, 0.35),
    { ...color('shadow', '双色调·暗部', '#0b1220'), when: [{ key: 'style', is: ['duotone'] }] },
    { ...color('highlight', '双色调·亮部', '#ffd166'), when: [{ key: 'style', is: ['duotone'] }] },
    toggle('reverse', '反向（彩转灰）', 'look', false)
  ]
}

const SHOWCASE_INSERT = [
  { value: 'in-up', label: '从下插入' },
  { value: 'in-down', label: '从上插入' },
  { value: 'in-left', label: '从左插入' },
  { value: 'in-right', label: '从右插入' },
  { value: 'in-up-left', label: '左下插入' },
  { value: 'in-up-right', label: '右下插入' },
  { value: 'in-down-left', label: '左上插入' },
  { value: 'in-down-right', label: '右上插入' },
  { value: 'in-soft-up', label: '从下淡入' },
  { value: 'in-soft-down', label: '从上淡入' },
  { value: 'in-soft-left', label: '从左淡入' },
  { value: 'in-soft-right', label: '从右淡入' },
  { value: 'in-bounce-up', label: '从下弹入' },
  { value: 'in-bounce-down', label: '从上弹入' },
  { value: 'in-pop', label: '原地弹出' },
  { value: 'in-scale', label: '缩放进入' },
  { value: 'in-zoom', label: '放大进入' },
  { value: 'in-fade', label: '淡入' },
  { value: 'in-flip', label: '翻转进入' },
  { value: 'in-spin', label: '旋转进入' },
  { value: 'iris', label: '圆形放大' },
  { value: 'in-throw', label: '甩牌进入' },
  { value: 'in-deal', label: '发牌飞入' },
  { value: 'in-polaroid', label: '拍立得落下' },
  { value: 'in-stamp', label: '盖章拍上' },
  { value: 'in-helix', label: '螺旋升入' },
  { value: 'in-tumble', label: '翻滚插入' },
  { value: 'in-boomerang', label: '回旋切入' },
  { value: 'in-overshoot', label: '冲过回弹' },
  { value: 'in-skid', label: '刹车滑入' },
  { value: 'in-coin', label: '硬币旋落' },
  { value: 'in-swing', label: '荡入落位' },
  { value: 'in-orbit', label: '绕入落位' },
  { value: 'in-impact', label: '冲击落位' },
  { value: 'in-glitch', label: '故障闪入' },
  { value: 'in-peek', label: '探出展开' },
  { value: 'in-fold', label: '折页打开' }
]

const SPLIT_FIT = [
  { value: 'cover', label: '铺满' },
  { value: 'contain', label: '完整' }
]

/** 滑入使用的插值算法。 */
/** 混合模式：直接在合成图层前改写 canvas 的 globalCompositeOperation。 */
const BLEND_MODES: Array<{ value: string; label: string }> = [
  { value: 'source-over', label: '正常' },
  { value: 'multiply', label: '正片叠底' },
  { value: 'screen', label: '滤色' },
  { value: 'overlay', label: '叠加' },
  { value: 'darken', label: '变暗' },
  { value: 'lighten', label: '变亮' },
  { value: 'color-dodge', label: '颜色减淡' },
  { value: 'color-burn', label: '颜色加深' },
  { value: 'hard-light', label: '强光' },
  { value: 'soft-light', label: '柔光' },
  { value: 'difference', label: '差值' },
  { value: 'exclusion', label: '排除' },
  { value: 'hue', label: '色相' },
  { value: 'saturation', label: '饱和度' },
  { value: 'color', label: '颜色' },
  { value: 'luminosity', label: '明度' }
]

/** 计时/倒计时的输出模板（{YYYY} 年 {MM} 月 {DD} 日 {hh} 时 {mm} 分 {ss} 秒 {ms} 毫秒 {n} 数值）。 */
const COUNTER_PATTERNS: Array<{ value: string; label: string }> = [
  { value: '{n}', label: '数字' },
  { value: '{mm}:{ss}', label: '时间 分:秒' },
  { value: '{hh}:{mm}:{ss}', label: '时间 时:分:秒' },
  { value: '{ss}.{ms}', label: '时间 秒.毫秒' },
  { value: '{YYYY}', label: '日期 2026' },
  { value: '{YY}', label: '日期 26' },
  { value: '{YYYY}年', label: '日期 2026年' },
  { value: '{YYYY}.{MM}', label: '日期 2026.12' },
  { value: '{YYYY}.{MM}.{DD}', label: '日期 2026.12.06' },
  { value: '{YYYY}-{MM}-{DD}', label: '日期 2026-12-06' },
  { value: '{YYYY}/{MM}/{DD}', label: '日期 2026/12/06' },
  { value: '{YYYY}年{MM}月', label: '日期 2026年12月' },
  { value: '{YYYY}年{MM}月{DD}日', label: '日期 2026年12月06日' },
  { value: '{YYYY}年{MM}月{DD}号', label: '日期 2026年12月06号' },
  { value: '{MM}月{DD}日', label: '日期 12月06日' },
  { value: '{MM}月{DD}号', label: '日期 12月06号' },
  { value: '{MM}.{DD}', label: '日期 12.06' },
  { value: '{MM}/{DD}', label: '日期 12/06' },
  { value: '{MM}月', label: '日期 12月' },
  { value: '{DD}日', label: '日期 06日' },
  { value: '{DD}号', label: '日期 06号' },
  { value: '{YYYY}.{MM}.{DD} {hh}:{mm}', label: '日期时间 2026.12.06 08:05' },
  { value: '{YYYY}.{MM}.{DD} {hh}:{mm}:{ss}', label: '日期时间 2026.12.06 08:05:03' },
  { value: '{YYYY}年{MM}月{DD}日 {hh}:{mm}', label: '日期时间 2026年12月06日 08:05' }
]

const EASE_OPTIONS = [
  { value: 'linear', label: '线性（全程匀速）' },
  { value: 'easeIn', label: '缓入·三次（起步慢→渐快）' },
  { value: 'easeOut', label: '缓出·三次（起步快→收尾渐慢，默认）' },
  { value: 'easeInOut', label: '缓入缓出·三次（两头慢中间快）' },
  { value: 'easeInQuad', label: '缓入·二次（轻）' },
  { value: 'easeOutQuad', label: '缓出·二次（轻）' },
  { value: 'easeInOutQuad', label: '缓入缓出·二次（轻）' },
  { value: 'easeInQuart', label: '缓入·四次（重）' },
  { value: 'easeOutQuart', label: '缓出·四次（重）' },
  { value: 'easeInOutQuart', label: '缓入缓出·四次（重）' },
  { value: 'easeInSine', label: '缓入·正弦（最柔和）' },
  { value: 'easeOutSine', label: '缓出·正弦（最柔和）' },
  { value: 'easeInOutSine', label: '缓入缓出·正弦（最柔和）' },
  { value: 'easeInExpo', label: '缓入·指数（极陡）' },
  { value: 'easeOutExpo', label: '缓出·指数（极陡）' },
  { value: 'easeInOutExpo', label: '缓入缓出·指数（极陡）' },
  { value: 'easeInCirc', label: '缓入·圆形（末端极慢）' },
  { value: 'easeOutCirc', label: '缓出·圆形（起始极快）' },
  { value: 'easeInOutCirc', label: '缓入缓出·圆形' },
  { value: 'easeInBack', label: '回弹·入（先反向蓄力再冲）' },
  { value: 'easeOutBack', label: '回弹·出（冲过头再退回）' },
  { value: 'easeInOutBack', label: '回弹·入出（两头都冲过头）' },
  { value: 'easeInBounce', label: '弹跳·入（落地前弹几下）' },
  { value: 'easeOutBounce', label: '弹跳·出（落地后弹几下）' },
  { value: 'easeInOutBounce', label: '弹跳·入出' },
  { value: 'easeInElastic', label: '弹性·入（大幅来回摆）' },
  { value: 'easeOutElastic', label: '弹性·出（大幅来回摆）' }
]

const SPLIT_ANIM = [
  { value: 'reveal', label: '依次上浮' },
  { value: 'fade', label: '淡入' },
  { value: 'fadeup', label: '上淡入' },
  { value: 'fadedown', label: '下淡入' },
  { value: 'slide', label: '左右滑入' },
  { value: 'slideleft', label: '从左滑入' },
  { value: 'slideright', label: '从右滑入' },
  { value: 'slideup', label: '上滑进入' },
  { value: 'slidedown', label: '下滑进入' },
  { value: 'slidediag', label: '对角滑入' },
  { value: 'pop', label: '弹出' },
  { value: 'snap', label: '吸附弹出' },
  { value: 'bounce', label: '弹入' },
  { value: 'bounceleft', label: '左侧弹入' },
  { value: 'bounceright', label: '右侧弹入' },
  { value: 'elastic', label: '弹性' },
  { value: 'rubber', label: '橡皮筋' },
  { value: 'zoom', label: '放大进入' },
  { value: 'zoomout', label: '缩小进入' },
  { value: 'zoomrot', label: '旋进放大' },
  { value: 'pushin', label: '推进' },
  { value: 'pullout', label: '拉远落位' },
  { value: 'flip', label: '翻转' },
  { value: 'flipx', label: '左右翻页' },
  { value: 'flipy', label: '上下翻页' },
  { value: 'fold', label: '折叠展开' },
  { value: 'unfold', label: '对折打开' },
  { value: 'pageflip', label: '翻页' },
  { value: 'door', label: '开门' },
  { value: 'cube', label: '立方翻转' },
  { value: 'blinds', label: '百叶展开' },
  { value: 'wipe', label: '横向擦开' },
  { value: 'wipediag', label: '对角擦开' },
  { value: 'expandw', label: '横向展开' },
  { value: 'expandh', label: '纵向展开' },
  { value: 'curtain', label: '开幕' },
  { value: 'iris', label: '圆形放大' },
  { value: 'shutter', label: '快门打开' },
  { value: 'rotate', label: '旋转进入' },
  { value: 'swing', label: '摆入' },
  { value: 'pendulum', label: '钟摆' },
  { value: 'roll', label: '翻滚进入' },
  { value: 'tumble', label: '翻落' },
  { value: 'hinge', label: '铰链打开' },
  { value: 'tiltin', label: '倾斜落入' },
  { value: 'skew', label: '斜切进入' },
  { value: 'drop', label: '落下' },
  { value: 'rise', label: '升起' },
  { value: 'slam', label: '砸入' },
  { value: 'leap', label: '跃入' },
  { value: 'hop', label: '跳入' },
  { value: 'sink', label: '下沉落位' },
  { value: 'rain', label: '落下错位' },
  { value: 'shuffle', label: '散落归位' },
  { value: 'assemble', label: '聚合' },
  { value: 'scatter', label: '聚拢' },
  { value: 'magnet', label: '磁吸' },
  { value: 'spiral', label: '螺旋进入' },
  { value: 'orbit', label: '环绕落入' },
  { value: 'carousel', label: '旋转木马' },
  { value: 'fan', label: '扇形展开' },
  { value: 'lightspeed', label: '光速滑入' },
  { value: 'glitch', label: '故障错位' },
  { value: 'shake', label: '震入' },
  { value: 'rumble', label: '震动落位' },
  { value: 'peel', label: '揭开' },
  { value: 'punch', label: '冲压' },
  { value: 'swell', label: '鼓起' },
  { value: 'grow', label: '生长' },
  { value: 'shrink', label: '收缩落位' },
  { value: 'squeeze', label: '挤压展开' },
  { value: 'stretch', label: '拉伸展开' },
  { value: 'newspaper', label: '报纸展开' },
  { value: 'breathe', label: '呼吸' },
  { value: 'pulse', label: '脉冲' },
  { value: 'heartbeat', label: '心跳' },
  { value: 'kenburns', label: '缓推' },
  { value: 'drift', label: '漂移' },
  { value: 'sway', label: '轻摇' },
  { value: 'wobble', label: '晃动' },
  { value: 'jello', label: '果冻' },
  { value: 'flicker', label: '闪烁' },
  { value: 'flash', label: '闪光' },
  { value: 'strobe', label: '频闪' },
  { value: 'panleft', label: '左移缓推' },
  { value: 'panright', label: '右移缓推' },
  { value: 'none', label: '无' }
]

/** 分屏入场动画的全部取值（自定义分屏的 zod 校验与 AI 说明书用）。 */
export const SPLIT_ANIM_OPTIONS: ReadonlyArray<{ value: string; label: string }> = SPLIT_ANIM

const CARD_RATIOS = [
  { value: 'source', label: '原始' },
  { value: 'free', label: '自由' },
  { value: '16:9', label: '16:9' },
  { value: '9:16', label: '9:16' },
  { value: '1:1', label: '1:1' },
  { value: '4:5', label: '4:5' },
  { value: '3:4', label: '3:4' },
  { value: '4:3', label: '4:3' }
]

function cardRatioParam(fallback = 'source'): MotionParamDef {
  return select('cardRatio', '素材比例', 'look', fallback, CARD_RATIOS)
}

/**
 * 标题参数只在「显示标题」打开时起作用；标题间距只在标题放在格子外（上 / 下 / 左 / 右）时起作用。
 * 用 when 告诉面板，关着时收起来（见 motionParams.ts 的 paramApplies）。
 */
const TITLE_ON = { key: 'showTitle', is: [true] }
function titleParams(showDefault: boolean): MotionParamDef[] {
  return titleParamsRaw(showDefault).map((p): MotionParamDef =>
    p.key === 'showTitle'
      ? p
      : p.key === 'titleGap'
        ? { ...p, when: [TITLE_ON, { key: 'titlePlace', not: ['overlay'] }] }
        : { ...p, when: [TITLE_ON] }
  )
}
function titleParamsRaw(showDefault: boolean): MotionParamDef[] {
  return [
    toggle('showTitle', '显示标题', 'text', showDefault),
    select('titlePlace', '标题位置', 'text', 'overlay', [
      { value: 'overlay', label: '叠加' },
      { value: 'above', label: '上方' },
      { value: 'below', label: '下方' },
      { value: 'left', label: '左侧' },
      { value: 'right', label: '右侧' }
    ]),
    select('titleAlign', '标题对齐', 'text', 'center', [
      { value: 'left', label: '左' },
      { value: 'center', label: '中' },
      { value: 'right', label: '右' }
    ]),
    select('titleFlow', '文字排版', 'text', 'auto', [
      { value: 'auto', label: '自动' },
      { value: 'horizontal', label: '横排' },
      { value: 'vertical', label: '竖排' }
    ]),
    select('titleTiming', '标题时机', 'text', 'after-all', [
      { value: 'follow', label: '跟随素材' },
      { value: 'after-own', label: '各卡落位后' },
      { value: 'after-all', label: '全部入场后齐出' },
      { value: 'after-stagger', label: '全部入场后逐条' }
    ]),
    select('titleMotion', '标题动画', 'text', 'rise', [
      { value: 'fade', label: '淡入' },
      { value: 'rise', label: '上浮' },
      { value: 'drop', label: '下落' },
      { value: 'slide', label: '滑入' },
      { value: 'pop', label: '弹出' },
      { value: 'flip', label: '翻转' },
      { value: 'spin', label: '旋转' },
      { value: 'type', label: '打字出现' },
      { value: 'none', label: '直接出现' }
    ]),
    { ...range('titleInSec', '标题入场', 'text', 0.05, 4, 0.05, 0.4), unit: '秒' },
    range('titleSize', '标题字号', 'text', 10, 160, 1, 28),
    // 是「最多几行」：标题一行放得下时改它不会变，标题长到要折行时才按它截断（见 split.ts 的 wrapAuto）
    range('titleLines', '标题最多行数（0=按框高自动）', 'text', 0, 8, 1, 0),
    // 只在标题放在格子外（上 / 下 / 左 / 右）时起作用；格子贴满画面、外面放不下标题的版式会被裁掉（见 splitParamsInUse）
    range('titleGap', '标题间距（标题在格子外时）', 'text', 0, 160, 1, 8),
    range('titlePad', '标题边距', 'text', 0, 80, 1, 10),
    color('titleColor', '标题颜色', '#f8fafc'),
    range('titleOpacity', '标题不透明度', 'text', 0, 1, 0.01, 1),
    range('titleStroke', '标题描边', 'text', 0, 12, 0.5, 2)
  ]
}

function slashPushParams(): MotionParamDef[] {
  return [
    range('gap', '间距', 'look', 0, 160, 1, 0),
    range('round', '圆角', 'look', 0, 0.5, 0.01, 0),
    select('fit', '适配', 'look', 'cover', SPLIT_FIT),
    select('enter', '入场', 'look', 'meet', [
      { value: 'meet', label: '左右对滑' },
      { value: 'push', label: '左右推入' }
    ]),
    range('tilt', '斜度', 'transform', -70, 70, 1, 28),
    range('ratio', '分割位置', 'transform', 0.08, 0.88, 0.01, 0.36),
    range('strips', '分条数', 'transform', 2, 8, 1, 3),
    { ...range('inSec', '入场时长', 'look', 0.05, 8, 0.05, 0.55), unit: '秒' },
    { ...range('holdSec', HOLD_LABEL, 'look', 0, 30, 0.05, 0), unit: '秒' },
    { ...range('outSec', '出场时长', 'look', 0, 8, 0.05, 0.4), unit: '秒' },
    { ...range('stagger', '错开', 'look', 0, 4, 0.01, 0.12), unit: '秒' },
    ...titleParams(false),
    text('kw1', '素材1 标题'),
    text('kw2', '素材2 标题'),
    text('kw3', '素材3 标题'),
    text('kw4', '素材4 标题')
  ]
}

function splitParams(extra: MotionParamDef[] = []): MotionParamDef[] {
  return [
    range('gap', '间距', 'look', 0, 160, 1, 8),
    range('round', '圆角', 'look', 0, 0.5, 0.01, 0.06),
    select('fit', '适配', 'look', 'cover', SPLIT_FIT),
    select('anim', '动画', 'look', 'reveal', SPLIT_ANIM),
    { ...range('inSec', '入场时长', 'look', 0.05, 8, 0.05, 0.6), unit: '秒' },
    { ...range('holdSec', HOLD_LABEL, 'look', 0, 30, 0.05, 0), unit: '秒' },
    { ...range('outSec', '出场时长', 'look', 0, 8, 0.05, 0.4), unit: '秒' },
    { ...range('stagger', '错开', 'look', 0, 4, 0.01, 0.12), unit: '秒' },
    // 只有呼吸 / 脉冲 / 漂移这类循环动画，和环绕 / 轮播这类会一直转的版式才读它
    range('speed', '循环速度（循环类动画）', 'look', 0.05, 6, 0.01, 1),
    range('tilt', '倾斜', 'transform', -70, 70, 1, 10),
    range('ratio', '主格占比', 'transform', 0.08, 0.9, 0.01, 0.58),
    range('strips', '分条数', 'transform', 2, 16, 1, 4),
    ...titleParams(false),
    text('kw1', '素材1 标题'),
    text('kw2', '素材2 标题'),
    text('kw3', '素材3 标题'),
    text('kw4', '素材4 标题'),
    ...extra
  ]
}

function withAnimDefault(params: MotionParamDef[], anim: string): MotionParamDef[] {
  return params.map((item) => (item.key === 'anim' ? { ...item, default: anim } : item))
}

/**
 * 「排版」模板的「动画」：默认「按版式设计」（每格照设计稿自己的动画，没写的格子用这一款原来的默认动画 animBase），
 * 选了别的就所有格子一起换（split.ts paintSplitLayout 的 cellAnimOf）。原来这个下拉对模板完全不起作用。
 */
function withDesignAnim(params: MotionParamDef[], anim: string): MotionParamDef[] {
  return params.flatMap((item): MotionParamDef[] =>
    item.key === 'anim'
      ? [
        { ...item, default: 'design', options: [{ value: 'design', label: '按版式设计' }, ...(item.options ?? [])] },
        { key: 'animBase', label: '版式默认动画', type: 'select', group: item.group, default: anim, options: item.options, hidden: true }
      ]
      : [item]
  )
}

/** 按 key 覆盖参数默认值（排版模板：间距 0、圆角按设计稿等） */
function withParamDefaults(params: MotionParamDef[], defaults?: Record<string, number | string | boolean>): MotionParamDef[] {
  if (!defaults) return params
  return params.map((item) => (Object.prototype.hasOwnProperty.call(defaults, item.key) ? { ...item, default: defaults[item.key] } : item))
}

function withShowcaseInsert(params: MotionParamDef[], anim: string): MotionParamDef[] {
  return params.map((item) =>
    item.key === 'anim' ? { ...item, label: '插入动画', default: anim, options: SHOWCASE_INSERT } : item
  )
}

const FACE_LANE = select('faceLane', '头像轨道', 'transform', 'bottom', [
  { value: 'bottom', label: '最下层' },
  { value: '1', label: 'V1' },
  { value: '2', label: 'V2' },
  { value: '3', label: 'V3' },
  { value: '4', label: 'V4' },
  { value: '5', label: 'V5' },
  { value: '6', label: 'V6' },
  { value: 'top', label: '最上层' }
])

function headChrome(extra: MotionParamDef[] = []): MotionParamDef[] {
  return [
    range('gap', '间距', 'look', 0, 160, 1, 10),
    range('round', '圆角', 'look', 0, 0.5, 0.01, 0.06),
    select('fit', '适配', 'look', 'cover', SPLIT_FIT),
    select('anim', '动画', 'look', 'reveal', SPLIT_ANIM),
    { ...range('inSec', '入场时长', 'look', 0.05, 8, 0.05, 0.6), unit: '秒' },
    { ...range('holdSec', HOLD_LABEL, 'look', 0, 30, 0.05, 0), unit: '秒' },
    { ...range('outSec', '出场时长', 'look', 0, 8, 0.05, 0.4), unit: '秒' },
    { ...range('stagger', '错开', 'look', 0, 4, 0.01, 0.12), unit: '秒' },
    FACE_LANE,
    ...extra
  ]
}

/**
 * 声明一个区间参数，并**保证默认值落在区间内**。
 *
 * 为什么需要：这一批布局效果的默认值是按「布满」的语义写的（width = 1、ratio = 1），
 * 而区间上限写的是 0.95 / 0.9 —— 默认值在区间外。展示类的 `height` 反过来，
 * 默认 0.14~0.16 却把下限写成 0.18。静态体检一次扫出 30 处。
 *
 * 后果不是渲染错，而是**面板在撒谎**：滑杆只能停在边界上，显示的数和实际生效的数不一致；
 * 点「重置」之后滑杆也回不到默认位置。
 *
 * 这里选择**放宽区间**而不是改默认值：放宽不改变任何已存工程里的取值，也不改变任何一帧的
 * 渲染结果，只是让滑杆能表达出默认值。（下游 split.ts 本来就会按自己的布局上限再 clamp 一次，
 * 那套上限和这里声明的区间原本就不同，所以这里的区间纯粹是 UI 契约。）
 */
function rangeFit(
  key: string,
  label: string,
  group: MotionParamGroup,
  min: number,
  max: number,
  step: number,
  fallback: number
): MotionParamDef {
  return range(key, label, group, Math.min(min, fallback), Math.max(max, fallback), step, fallback)
}

function headParams(
  x: number,
  y: number,
  size: number,
  extra?: { height?: number; anim?: string; stagger?: number }
): MotionParamDef[] {
  let params = headChrome([
    rangeFit('x', '头像水平', 'transform', 0, 0.95, 0.01, x),
    rangeFit('y', '头像垂直', 'transform', 0, 0.95, 0.01, y),
    rangeFit('width', '头像大小', 'transform', 0.08, 0.95, 0.01, size),
    ...(extra?.height != null
      ? [
        rangeFit('height', '头像高度', 'transform', 0.08, 0.95, 0.01, extra.height),
        /**
         * 注意：`ratio`（人物占比）的默认值直接复用了 `extra.height`（头像高度）。
         * 这两个是不同概念，看起来是复制粘贴留下的 —— 但改它会改变现有成品的画面，
         * 所以这里只放宽区间让面板不撒谎，默认值保持原样，等确认意图后再单独动。
         */
        rangeFit('ratio', '人物占比', 'transform', 0.1, 0.9, 0.01, extra.height)
      ]
      : [])
  ])
  if (extra?.anim) params = withAnimDefault(params, extra.anim)
  if (extra?.stagger != null) {
    const stagger = extra.stagger
    params = params.map((item) => (item.key === 'stagger' ? { ...item, default: stagger } : item))
  }
  return [
    ...params,
    ...titleParams(false),
    text('kw1', '素材1 标题'),
    text('faceKw', '头像标题')
  ]
}

/**
 * 口播半屏分屏（fx-split-head-half-*）：一半素材、一半人物，人物格按人脸取景。
 * 默认不留缝（gap 0）、不圆角；进出场是格子自己的「推」（人物从整屏让出半边、素材从那一侧推进来，见 split.ts），
 * anim 默认 none —— 淡入淡出会让整屏先黑一下，花哨的入场又像 PPT。
 */
function halfParams(anim: string): MotionParamDef[] {
  const chrome = headChrome([
    rangeFit('ratio', '素材占比', 'transform', 0.25, 0.75, 0.01, 0.5),
    /**
     * 边缘淡化：素材靠接缝那条边渐隐到人物上（淡化带宽 = 画面宽 / 高的这个比例，以接缝为中心，见 split.ts 的 featherHalfSeam）。
     * 默认 0 = 原来的硬边，存量工程画面不变；0.1–0.2 是比较自然的柔边。
     */
    range('feather', '边缘淡化', 'look', 0, 0.5, 0.01, 0)
  ]).map((item) =>
    item.key === 'gap' ? { ...item, default: 0 } : item.key === 'round' ? { ...item, default: 0 } : item.key === 'inSec' ? { ...item, default: 0.35 } : item
  )
  return [...withAnimDefault(chrome, anim), ...titleParams(false), text('kw1', '素材标题'), text('faceKw', '人物标题')]
}

function showcaseParams(
  x: number,
  y: number,
  width: number,
  height: number,
  extra?: { anim?: string }
): MotionParamDef[] {
  let params = headChrome([
    cardRatioParam('source'),
    rangeFit('x', '素材水平', 'transform', 0.06, 0.2, 0.01, x),
    rangeFit('y', '素材垂直', 'transform', 0.16, 0.32, 0.01, y),
    rangeFit('width', '素材宽度', 'transform', 0.16, 0.38, 0.01, width),
    rangeFit('height', '素材高度', 'transform', 0.18, 0.54, 0.01, height)
  ])
  params = withShowcaseInsert(params, extra?.anim ?? 'in-left')
  return [...params, ...titleParams(true), text('kw1', '素材1 标题'), text('faceKw', '头像标题')]
}

function showcaseBandParams(
  x: number,
  y: number,
  width: number,
  height: number,
  band: 'top' | 'bottom',
  extra?: { anim?: string }
): MotionParamDef[] {
  const top = band === 'top'
  let params = headChrome([
    cardRatioParam('source'),
    rangeFit('x', '素材水平', 'transform', 0.18, 0.82, 0.01, x <= 0.28 ? 0.5 : x),
    rangeFit('y', '素材垂直', 'transform', top ? 0.12 : 0.56, top ? 0.22 : 0.7, 0.01, y),
    rangeFit('width', '素材宽度', 'transform', 0.18, 0.42, 0.01, width),
    rangeFit('height', '素材高度', 'transform', 0.14, 0.32, 0.01, height)
  ])
  params = withShowcaseInsert(params, extra?.anim ?? 'in-up')
  return [...params, ...titleParams(true), text('kw1', '素材1 标题'), text('faceKw', '头像标题')]
}

function showcaseBandMultiParams(
  x: number,
  y: number,
  width: number,
  height: number,
  band: 'top' | 'bottom',
  extra?: { anim?: string; stagger?: number }
): MotionParamDef[] {
  const stagger = extra?.stagger ?? 0.28
  return [
    ...showcaseBandParams(x, y, width, height, band, extra)
      .filter((item) => item.key !== 'faceKw')
      .map((item) => (item.key === 'stagger' ? { ...item, default: stagger } : item)),
    text('kw2', '素材2 标题'),
    text('kw3', '素材3 标题'),
    text('kw4', '素材4 标题'),
    text('faceKw', '头像标题')
  ]
}

function showcaseMultiParams(
  x: number,
  y: number,
  width: number,
  height: number,
  extra?: { anim?: string; stagger?: number }
): MotionParamDef[] {
  const stagger = extra?.stagger ?? 0.28
  return [
    ...showcaseParams(x, y, width, height, extra)
      .filter((item) => item.key !== 'faceKw')
      .map((item) => (item.key === 'stagger' ? { ...item, default: stagger } : item)),
    text('kw2', '素材2 标题'),
    text('kw3', '素材3 标题'),
    text('kw4', '素材4 标题'),
    text('faceKw', '头像标题')
  ]
}

/** 竖排三卡（split.ts 的 showColumn）：卡高由竖栏定，去掉拖了不动的「素材高度」 */
function columnShowcaseParams(x: number, y: number, width: number, height: number): MotionParamDef[] {
  return showcaseMultiParams(x, y, width, height).filter((item) => item.key !== 'height')
}

function titledHeadParams(stagger = 0.28): MotionParamDef[] {
  return [
    ...headChrome([range('ratio', '口播占比', 'transform', 0.1, 0.9, 0.01, 0.44)])
      .filter((item) => item.key !== 'anim')
      .map((item) => (item.key === 'stagger' ? { ...item, default: stagger } : item)),
    ...titleParams(true),
    text('kw1', '素材1 标题'),
    text('kw2', '素材2 标题'),
    text('kw3', '素材3 标题'),
    text('kw4', '素材4 标题'),
    text('faceKw', '头像标题')
  ]
}

function multiHeadParams(): MotionParamDef[] {
  return titledHeadParams(0.28)
}

function turnHeadParams(): MotionParamDef[] {
  return titledHeadParams(1.2)
}

/**
 * 「展示时长」：0 = 跟随效果条（出场在效果条末尾走完，原来的行为）；
 * 大于 0 = 入场后展示这么久就出场，出场走完后这个效果在效果条剩下的时间里不再出现。
 *
 * 原来默认 2 秒、却哪儿都不读（出场永远锚在效果条末尾），四百多个效果的这个滑块拖了没反应。
 * 默认改成 0，没动过它的旧工程渲染结果完全不变；动过的现在按设的值生效。
 */
const HOLD_LABEL = '展示时长（0=跟随效果条）'

function motionTimeParams(extra: MotionParamDef[] = []): MotionParamDef[] {
  return [
    { ...range('inSec', '入场时长', 'look', 0.05, 8, 0.05, 0.55), unit: '秒' },
    { ...range('holdSec', HOLD_LABEL, 'look', 0, 30, 0.05, 0), unit: '秒' },
    { ...range('outSec', '出场时长', 'look', 0, 8, 0.05, 0.35), unit: '秒' },
    ...extra
  ]
}

/**
 * 热门 / 运镜类效果自己没有入出场，面板上这三个原来是从动态效果那里照搬的、渲染时根本不读。
 * 现在它们是这个效果整体强度的淡入 / 展示 / 淡出（见 fadeStrength）；默认全 0 = 不淡，和原来一样。
 */
const FADE_TIME_KEYS: Record<string, Partial<MotionParamDef>> = {
  inSec: { label: '淡入时长（0=直接出现）', min: 0, default: 0 },
  holdSec: { label: HOLD_LABEL, min: 0, default: 0 },
  outSec: { label: '淡出时长（0=直接消失）', min: 0, default: 0 }
}

const MASK_SHAPES: Array<{ value: string; label: string }> = [
  { value: 'ellipse', label: '椭圆' },
  { value: 'circle', label: '圆形' },
  { value: 'rect', label: '矩形' },
  { value: 'roundrect', label: '圆角矩形' },
  { value: 'diamond', label: '菱形' },
  { value: 'triangle', label: '三角' },
  { value: 'hexagon', label: '六边' },
  { value: 'star', label: '星形' },
  { value: 'heart', label: '心形' },
  { value: 'capsule', label: '胶囊' }
]

/** 遮罩边缘描边参数（线性遮罩 / 渐变遮罩共用） */
const MASK_EDGE_PARAMS: MotionParamDef[] = [
  select('edgeMode', '边缘描边', 'look', 'none', [
    { value: 'none', label: '不描边' },
    { value: 'solid', label: '实线' },
    { value: 'glow', label: '发光' },
    { value: 'neon', label: '霓虹（白芯 + 外发光）' },
    { value: 'dash', label: '虚线' },
    { value: 'dots', label: '点线' }
  ]),
  range('edgeWidth', '描边宽度', 'look', 1, 40, 0.5, 4),
  color('edgeColor', '描边颜色', '#ffffff'),
  range('edgeOpacity', '描边不透明度', 'look', 0, 1, 0.01, 1),
  range('edgeGlow', '发光强度', 'look', 0, 1.5, 0.01, 0.6),
  range('edgeGlowSize', '发光大小', 'look', 0, 80, 1, 20),
  range('edgeDash', '虚线长度', 'look', 0, 60, 1, 18),
  range('edgeGap', '虚线间隔', 'look', 0, 60, 1, 14),
  // 不光滑的边：噪波 + 毛刺（0 = 光滑）
  range('edgeRough', '噪波幅度（0=光滑）', 'look', 0, 1, 0.01, 0),
  range('edgeRoughFreq', '噪波密度（沿线几段）', 'look', 2, 80, 1, 20),
  range('edgeNoiseSpeed', '噪波变化（Hz，0=静止）', 'anim', 0, 30, 0.5, 6),
  range('edgeSpike', '毛刺长度', 'look', 0, 1, 0.01, 0),
  range('edgeSpikeEvery', '每隔几点一根毛刺', 'look', 2, 40, 1, 6),
  range('edgeSeed', '噪波随机种子', 'look', 0, 99, 1, 7)
].map((p): MotionParamDef => {
  // 选了「不描边」时下面全都用不上；发光只管发光 / 霓虹，虚线长度 / 间隔只管虚线 / 点线；噪波、毛刺的细项要先开幅度
  if (p.key === 'edgeMode') return p
  const when: NonNullable<MotionParamDef['when']> = [{ key: 'edgeMode', not: ['none'] }]
  if (p.key === 'edgeGlow' || p.key === 'edgeGlowSize') when.push({ key: 'edgeMode', is: ['glow', 'neon'] })
  if (p.key === 'edgeDash' || p.key === 'edgeGap') when.push({ key: 'edgeMode', is: ['dash', 'dots'] })
  if (p.key === 'edgeRoughFreq' || p.key === 'edgeNoiseSpeed') when.push({ key: 'edgeRough', not: [0] })
  if (p.key === 'edgeSpikeEvery') when.push({ key: 'edgeSpike', not: [0] })
  // 随机种子只管噪波和毛刺：两样都是 0 时边是光滑的（参数体检 12-01）
  if (p.key === 'edgeSeed') return { ...p, when, whenAny: [{ key: 'edgeRough', not: [0] }, { key: 'edgeSpike', not: [0] }] }
  return { ...p, when }
})

/** 遮罩边缘毛化参数（线性遮罩 / 渐变遮罩共用） */
const MASK_FRAY_PARAMS: MotionParamDef[] = [
  range('frayAmount', '遮罩边缘毛化（0=光滑）', 'look', 0, 1, 0.01, 0),
  range('frayDepth', '毛化深度（px）', 'look', 1, 80, 1, 12),
  range('frayGrain', '毛化颗粒（px）', 'look', 2, 60, 1, 10),
  range('fraySpeed', '毛化变化（Hz，0=静止）', 'anim', 0, 30, 0.5, 3)
].map((p): MotionParamDef => (p.key === 'frayAmount' ? p : { ...p, when: [{ key: 'frayAmount', not: [0] }] }))


installSplitRef()

/** 通用分屏参数里按版式判得出「用不上」的那些（判法见 split.ts 的 splitParamsInUse） */
const PRUNABLE_SPLIT_KEYS = /^(gap|tilt|ratio|strips|x|y|width|height|round|stagger|titleGap|faceKw|kw\d+|anim)$/
/** 只管格子标题怎么摆、怎么动的几项（版式里没有素材格时按 splitCellRoles 处理） */
const CELL_TITLE_KEYS: ReadonlySet<string> = new Set(titleParamsRaw(false).map((p) => p.key))
/** 人物格的标题只有填了「人物标题」才画 */
const FACE_TITLE_TYPED = { key: 'faceKw', not: [''] }

/**
 * 分屏类效果的参数表按版式裁掉用不上的控件。
 *
 * 通用参数表是整批套在几百个分屏版式上的。能接上的已经在几何里接上了（applySplitGeometry /
 * split.ts 的 SPLIT_GEOMETRY：网格占比和分割线倾斜、条格的条数、拼贴的间距、斜切的留缝和圆角、陈列栏的整组位置…）；
 * 剩下裁掉的是**这个版式里没有对应东西**的项：两格版式的「素材 3 / 4 标题」（没有第三、四格）、
 * 单素材格的「错开」、贴满画面放不下格外标题时的「标题间距」、参考模板这种固定设计稿的占比 / 倾斜 / 分条数、
 * 圆形 / 胶囊 / 菱形裁形的圆角、全屏素材 + 小窗人物的「间距」等。
 * 只裁「改了也不会动」的项，所以裁完任何一帧的渲染结果都不变；存在工程里的旧值照旧原样保留。
 *
 * 裁剪要把版式按横 / 竖 / 方三种画幅各数几十遍格子，三百多个分屏全做完要几十毫秒，
 * 所以推迟到第一次读这个效果的 params 时才做（面板显示它、渲染它取默认值时），启动不付这笔账。
 */
function pruneDeadSplitParams(def: EffectAssetDef): EffectAssetDef {
  if (!isSplitEffect(def.id)) return def
  let pruned: MotionParamDef[] | undefined
  // 按属性描述符复制：排版 / 分屏参考版式的 params 本身也是推迟算的取值器（见下面 splitRefEntries 那段），这里不能先读它
  const out = Object.defineProperties({}, Object.getOwnPropertyDescriptors(def)) as EffectAssetDef
  Object.defineProperty(out, 'params', {
    enumerable: true,
    configurable: true,
    get: (): MotionParamDef[] => {
      if (!pruned) {
        const raw = def.params
        const keys = raw.filter((p) => PRUNABLE_SPLIT_KEYS.test(p.key)).map((p) => p.key)
        if (!keys.length) pruned = raw
        else {
          const used = splitParamsInUse(def.id, keys, mergeEffectParams(def))
          pruned = raw.filter((p) => !PRUNABLE_SPLIT_KEYS.test(p.key) || used.has(p.key))
        }
        // 没有素材格的版式：格子标题只在填了人物标题时才画（见 split.ts 的 splitCellRoles）
        // （带 titlePlace 的才是通用格子标题那一套；版式自己画的大标题参数名不同，不受影响）
        if (pruned.some((p) => p.key === 'titlePlace')) {
          const roles = splitCellRoles(def.id)
          const hasFaceKw = pruned.some((p) => p.key === 'faceKw')
          const faceOnly = (p: MotionParamDef): MotionParamDef => ({ ...p, when: [...(p.when ?? []), FACE_TITLE_TYPED] })
          if (roles.mats === 0) {
            pruned = roles.face && hasFaceKw
              ? pruned.map((p) => (CELL_TITLE_KEYS.has(p.key) ? faceOnly(p) : p))
              : pruned.filter((p) => !CELL_TITLE_KEYS.has(p.key))
          } else {
            // 位置 / 边距 / 间距再按格子细判（split.ts 的 splitTitleUse）：只有人物格用得上的，要先填人物标题；都用不上的裁掉
            const use = splitTitleUse(def.id, mergeEffectParams(def))
            const byKey: Record<string, SplitTitleUse> = { titlePlace: use.place, titlePad: use.pad, titleGap: use.gap }
            pruned = pruned.flatMap((p): MotionParamDef[] => {
              const u = byKey[p.key]
              if (!u || u === 'mats') {
                // 素材格全是预留标题位：标题间距不看「标题位置」（tagTarget 照读间距），去掉「不是叠加」那条
                return p.key === 'titleGap' && use.slotOnly ? [{ ...p, when: (p.when ?? []).filter((w) => w.key !== 'titlePlace') }] : [p]
              }
              return u === 'face' && hasFaceKw ? [faceOnly(p)] : []
            })
          }
        }
        pruned = colorSiblingWhenOf(bgColorWhenOf(pruned))
        // 条格类：默认分条数下没有第 N 格的「素材 N 标题」，要把分条数拉到 N 以上才有（splitParamsInUse 按拉满算才留下它）
        const strips = pruned.find((p) => p.key === 'strips' && p.type === 'range')
        if (strips && typeof strips.default === 'number') {
          const lo = Math.max(1, Math.round(strips.min ?? 1))
          // 默认下实际有几个素材格（格数可能比分条数多，比如另带一个整屏格）：只收超出它的
          const stripDef = Math.round(strips.default)
          const have = Math.max(stripDef, splitCellRoles(def.id).mats)
          pruned = pruned.map((p) => {
            const n = /^kw(\d+)$/.exec(p.key)
            if (!n || Number(n[1]) <= have) return p
            // 格数 = 分条数 + 固定多出来的几格：第 N 格要分条数 ≥ N − 多出来的格数
            const need = Number(n[1]) - (have - stripDef)
            const below = Array.from({ length: Math.max(0, need - lo) }, (_, i) => lo + i)
            return below.length ? { ...p, when: [...(p.when ?? []), { key: 'strips', not: below }] } : p
          })
        }
        // 陈列类按素材比例开卡（cardRatio = 素材原比例）时卡片和素材一样比例，「适配」铺满 / 完整没有区别
        if (pruned.some((p) => p.key === 'cardRatio' && p.type === 'select' && p.default === 'source')) {
          pruned = pruned.map((p) => (p.key === 'fit' ? { ...p, when: [...(p.when ?? []), { key: 'cardRatio', not: ['source'] }] } : p))
        }
      }
      return pruned
    }
  })
  return out
}

/**
 * 运镜类动态效果里，渲染只看进度、自己没有入出场的那几个（其余动态效果的入出场走 timedInOut）。
 * 它们和热门类一样，入场 / 展示 / 出场三个滑块改成整体强度的淡入 / 展示 / 淡出。
 */
const CINEMA_FADE_IDS: ReadonlySet<string> = new Set([
  // 缓推镜头：整段时间窗慢慢推近，入出场时长原来只在「效果条之后画面还要继续」时借来算收回，平时拖了不动
  'fx-kenburns',
  'fx-slowpush',
  'fx-crashout',
  'fx-breathezoom',
  'fx-camshake',
  'fx-landshake',
  'fx-whippan',
  'fx-tiltsway',
  'fx-handmicro',
  'fx-hitzoom'
])
/** 热门类里自己读入出场的（发光两款走 glowFade），不套淡入淡出包络 */
const VIRAL_OWN_TIMING_IDS: ReadonlySet<string> = new Set(['fx-softglow', 'fx-neonedge'])

/** 套「整体强度淡入 / 展示 / 淡出」的效果 id（模块加载时由 finalizeEffectDef 填） */
const FADE_ENVELOPE_IDS = new Set<string>()

/**
 * 版式自己的占比 / 倾斜叫什么。通用参数表里统一叫「主格占比 / 倾斜」，放到具体版式上说不清管的是哪一格。
 */
const SPLIT_GEOMETRY_LABELS: Readonly<Record<string, Partial<Record<'ratio' | 'tilt', string>>>> = {
  '2h': { ratio: '左格占比', tilt: '分割线倾斜' },
  '2v': { ratio: '上格占比', tilt: '分割线倾斜' },
  '3h': { ratio: '第一行占比', tilt: '分割线倾斜' },
  '3v': { ratio: '第一列占比', tilt: '分割线倾斜' },
  '3l': { ratio: '左侧大格占比', tilt: '分割线倾斜' },
  '3r': { ratio: '右侧大格占比', tilt: '分割线倾斜' },
  '3t': { ratio: '上方大格占比', tilt: '分割线倾斜' },
  '3b': { ratio: '下方大格占比', tilt: '分割线倾斜' },
  '4t': { ratio: '上方大格占比', tilt: '分割线倾斜' },
  '4l': { ratio: '左侧大格占比', tilt: '分割线倾斜' },
  '4': { ratio: '左列占比', tilt: '竖分割线倾斜' },
  '6': { ratio: '第一列占比', tilt: '竖分割线倾斜' },
  '9': { ratio: '第一列占比', tilt: '竖分割线倾斜' },
  '2d': { ratio: '对角线位置' },
  offset2: { ratio: '左格占比' },
  overlap2: { tilt: '卡片倾斜角度' },
  polaroid: { tilt: '卡片倾斜角度' },
  fan: { tilt: '卡片倾斜角度' },
  float3: { tilt: '卡片倾斜角度' },
  cascade: { tilt: '卡片倾斜角度' },
  fold: { tilt: '卡片倾斜角度' },
  leanbars: { tilt: '卡片倾斜角度' },
  'rand-pop': { tilt: '随机转角幅度', ratio: '卡片大小（倍数）' },
  'rand-pop-face': { tilt: '随机转角幅度', ratio: '卡片大小（倍数）' },
  vstrips3: { ratio: '第一条占比' },
  vstrips4: { ratio: '第一条占比' },
  vstrips5: { ratio: '第一条占比' },
  hstrips3: { ratio: '第一条占比' },
  hstrips4: { ratio: '第一条占比' },
  unevenv: { ratio: '第一条占比' },
  tiltstrips: { ratio: '第一条占比' },
  venetian: { ratio: '第一条占比' },
  blinds: { ratio: '第一条占比' },
  runway: { ratio: '第一条占比' },
  splinter: { ratio: '第一条占比' },
  accordion: { ratio: '第一条占比' },
  golden: { ratio: '主图占比' },
  magazine: { ratio: '主图占比' },
  comic: { ratio: '主图占比' },
  mosaic: { ratio: '主图大小' },
  arch: { ratio: '顶部横幅高度' },
  ribbon: { ratio: '中间色带高度' },
  duetbar: { ratio: '主画面宽度' },
  tower: { ratio: '中间格宽度' },
  slash: { ratio: '分割位置', tilt: '再倾斜（0=原样）' },
  trap: { ratio: '分割位置', tilt: '再倾斜（0=原样）' },
  notch: { ratio: '缺角位置（越小缺角越大）' },
  wedge: { ratio: '第一格占比', tilt: '再倾斜（0=原样）' },
  prism: { ratio: '第一格占比' },
  tilt2: { ratio: '左格占比' },
  tilt3: { ratio: '第一格占比' },
  slice3: { ratio: '第一格占比' },
  zigzag: { ratio: '分割位置', tilt: '折线幅度（画面宽度 %）' },
  chevron: { ratio: '分割位置', tilt: '人字深度（画面宽度 %，负值朝右）' }
}

/**
 * 栏 / 角 / 网格陈列（右侧竖栏、四角卡片、L 型三卡…）的位置大小：整组偏移 + 每张卡的缩放倍数（split.ts 的 railGroup）。
 * 这些版式上原来的「素材水平 / 垂直 / 宽度 / 高度」照抄左侧单卡的绝对坐标、渲染一个都不读（面板上照旧裁掉）；
 * 换成新参数而不是改那四个的含义：旧工程里可能存着拖过的绝对坐标，按相对含义读出来会把卡片挪走、缩没。
 * 卡片高度跟着「素材比例」走（原始比例下只由宽度定），所以不单独给高度。
 */
const RAIL_GROUP_PARAMS: MotionParamDef[] = [
  range('groupX', '素材组左右移动', 'transform', -0.5, 0.5, 0.01, 0),
  range('groupY', '素材组上下移动', 'transform', -0.5, 0.5, 0.01, 0),
  range('groupScale', '素材大小（倍数）', 'transform', 0.4, 1.6, 0.01, 1)
]

/**
 * 分屏版式按自己的几何改默认值 / 区间 / 名字（数字来自 split.ts 的 SPLIT_GEOMETRY，渲染和面板用同一份）。
 * 默认值都是原来几何里写死的那个数，所以没动过的工程画面不变；必须在裁参数之前做 —— 裁参数按默认值判用不用得上。
 */
function applySplitGeometry(def: EffectAssetDef): EffectAssetDef {
  if (!isSplitEffect(def.id)) return def
  const layout = def.id === 'fx-split-auto' ? 'auto' : def.id.replace('fx-split-', '')
  const spec = splitGeometrySpec(layout)
  const labels = SPLIT_GEOMETRY_LABELS[layout]
  const rail = isRailShowcase(layout)
  if (!spec && !labels && !rail) return def
  const geo = splitGeometryDefaults(layout)
  const params = def.params.flatMap((p): MotionParamDef[] => {
    // 整组位置 / 大小插在原来那几个位置参数前面（那几个读不到，裁参数时会被裁掉）
    if (rail && p.key === 'x') return [...RAIL_GROUP_PARAMS, p]
    let next = p
    if (spec) {
      if (p.key === 'ratio' && spec.ratio != null) {
        next = { ...next, default: geo.ratio, ...(spec.ratioRange ? { min: spec.ratioRange[0], max: spec.ratioRange[1] } : {}) }
      }
      if (p.key === 'tilt') {
        if (spec.tilt != null) next = { ...next, default: geo.tilt }
        if (spec.tiltRange) next = { ...next, min: spec.tiltRange[0], max: spec.tiltRange[1] }
      }
      if (p.key === 'strips') {
        if (spec.strips != null) next = { ...next, default: geo.strips }
        if (spec.stripsMin != null) next = { ...next, min: spec.stripsMin }
      }
      if (p.key === 'gap' && spec.gap != null) next = { ...next, default: spec.gap }
      if (p.key === 'round' && spec.round != null) next = { ...next, default: spec.round }
    }
    const label = p.key === 'ratio' || p.key === 'tilt' ? labels?.[p.key] : undefined
    if (label) next = { ...next, label }
    return [next]
  })
  return { ...def, params }
}

/** 多层版式 自己画字幕的整片风格：统一加一个「字幕动画」下拉（fxEb3Subs.ts；native = 照风格原来的字幕） */
function withSubFxParam(def: EffectAssetDef): EffectAssetDef {
  if (!def.id.startsWith('fx-eb3-') || !EB3_SUBCUT_IDS.has(def.id) || def.params.some((p) => p.key === 'subFx')) return def
  return {
    ...def,
    params: [...def.params, { key: 'subFx', label: '字幕动画（native 照风格原样；两行 / 重点词放大 / 逐字升起 / 卡拉OK…）', type: 'select', group: 'look', default: 'native', options: SUBFX_MODES.map(([value, label]) => ({ value, label })) }]
  }
}

/** 统一挂「作用范围 · 强度 · 混合 · 渐入渐出」的效果分类（见 fxAreaControls.ts） */
const AREA_CONTROL_CATEGORIES: ReadonlySet<string> = new Set(['filter', 'color'])
const AREA_CONTROL_IDS = new Set<string>()
/** 调色类里走逐像素阶段的（能挂「影调范围」：applyPixels 里按原画面亮度混回去） */
const TONE_BASE_IDS: ReadonlySet<string> = new Set([
  'fx-color', 'fx-hue', 'fx-vignette', 'fx-exposure', 'fx-brightness', 'fx-contrast', 'fx-saturate', 'fx-grayscale',
  'fx-sepia', 'fx-duotone', 'fx-tint', 'fx-bleach', 'fx-vibrance'
])
const TONE_IDS = new Set<string>()
/** 不在滤镜 / 调色分类、但也有自己算法参数的（聚光灯、漏光、雾：style 类，只补 x_ 参数，不挂范围控制） */
const EXTRA_ONLY_IDS = new Set<string>()
function withAreaControls(def: EffectAssetDef): EffectAssetDef {
  if (!AREA_CONTROL_CATEGORIES.has(def.category) && FILTER_EXTRA_PARAMS[def.id] && !def.params.some((p) => p.key.startsWith('x_'))) {
    EXTRA_ONLY_IDS.add(def.id)
    return { ...def, params: [...def.params, ...FILTER_EXTRA_PARAMS[def.id]] }
  }
  if (!AREA_CONTROL_CATEGORIES.has(def.category) || isSplitEffect(def.id)) return def
  if (def.params.some((p) => AREA_CONTROL_KEYS.has(p.key))) return def
  AREA_CONTROL_IDS.add(def.id)
  const own = [...(FILTER_EXTRA_PARAMS[def.id] ?? []), ...wrapperParamsOf(def.id)]
  const tone = def.category === 'color' && (TONE_BASE_IDS.has(def.id) || (MORE_PIXEL_IDS as readonly string[]).includes(def.id)) ? TONAL_PARAMS : []
  if (tone.length) TONE_IDS.add(def.id)
  return { ...def, params: [...def.params, ...own, ...tone, ...AREA_CONTROL_PARAMS] }
}
/** 这个效果这一帧有没有用上「作用范围 / 强度 / 混合 / 渐入渐出」（blitWithArea 按它包一层） */
export function effectHasActiveArea(item: AppliedEffect): boolean {
  return AREA_CONTROL_IDS.has(item.id) && areaControlsActive(item.params)
}
/**
 * 这一帧要不要走 Canvas2D：用了范围 / 强度控制、改过这一款的算法参数（fxFilterExtras.ts 接手）、或者开了影调范围。
 * GL 链不认这些（engine.ts tryPaintVisualGl 先问它）。
 */
export function effectNeedsCanvas(item: AppliedEffect): boolean {
  if (E11_IDS.has(item.id) || E12_IDS.has(item.id) || EB8_MV_IDS.has(item.id)) return true
  if (EXTRA_ONLY_IDS.has(item.id)) return filterExtrasActive(item.id, item.params)
  if (!AREA_CONTROL_IDS.has(item.id)) return false
  return (
    areaControlsActive(item.params) ||
    filterExtrasActive(item.id, item.params) ||
    wrapperActive(item.id, item.params) ||
    (TONE_IDS.has(item.id) && toneActive(item.params))
  )
}

/**
 * 放大镜：「仅放大」（默认）只画镜片里的放大画面，镜圈 / 阴影 / 玻璃 / 压暗 / 入出场 / 标签 / 装饰都不画
 * （applyMagnifierWork 的 plainStyle）。这些参数要选了「完整镜片」才显示；各自的细项再跟着自己的开关。
 */
const MAGNIFIER_LENS_ONLY: ReadonlySet<string> = new Set([
  'borderW', 'borderColor', 'glass', 'shadowBlur', 'shadowAlpha', 'shadowColor', 'dim', 'dimColor', 'appearFrom',
  'phaseMode', 'inRatio', 'outRatio', 'inSec', 'outSec', 'delay', 'easeIn', 'easeOut', 'zoomLabel', 'labelSize', 'labelColor',
  'handle', 'handleLen', 'handleW', 'handleAngle', 'handleColor', 'crosshair', 'crossW', 'crossColor',
  'ticks', 'tickCount', 'tickLen', 'tickW', 'tickColor'
])
const MAGNIFIER_SUB: Readonly<Record<string, { key: string; is?: MotionParamDef['default'][]; not?: MotionParamDef['default'][] }>> = {
  radius: { key: 'shape', is: ['rounded'] },
  srcX: { key: 'source', is: ['custom'] },
  srcY: { key: 'source', is: ['custom'] },
  borderColor: { key: 'borderW', not: [0] },
  shadowColor: { key: 'shadowAlpha', not: [0] },
  dimColor: { key: 'dim', not: [0] },
  inRatio: { key: 'phaseMode', is: ['ratio'] },
  outRatio: { key: 'phaseMode', is: ['ratio'] },
  inSec: { key: 'phaseMode', is: ['seconds'] },
  outSec: { key: 'phaseMode', is: ['seconds'] },
  moveAmp: { key: 'holdAnim', not: ['none'] },
  moveSec: { key: 'holdAnim', not: ['none'] },
  labelSize: { key: 'zoomLabel', is: [true] },
  labelColor: { key: 'zoomLabel', is: [true] },
  handleLen: { key: 'handle', is: [true] },
  handleW: { key: 'handle', is: [true] },
  handleAngle: { key: 'handle', is: [true] },
  handleColor: { key: 'handle', is: [true] },
  crossW: { key: 'crosshair', is: [true] },
  crossColor: { key: 'crosshair', is: [true] },
  tickCount: { key: 'ticks', is: [true] },
  tickLen: { key: 'ticks', is: [true] },
  tickW: { key: 'ticks', is: [true] },
  tickColor: { key: 'ticks', is: [true] }
}
function magnifierWhen(p: MotionParamDef): MotionParamDef {
  const when: NonNullable<MotionParamDef['when']> = []
  if (MAGNIFIER_LENS_ONLY.has(p.key)) when.push({ key: 'style', is: ['lens'] })
  const sub = MAGNIFIER_SUB[p.key]
  if (sub) when.push(sub as NonNullable<MotionParamDef['when']>[number])
  return when.length ? { ...p, when } : p
}

/**
 * 要先在预览窗口画出路径 / 拖出控制点才有画面的效果：没画之前其它参数拖了都没反应（2026-11-28 参数体检），
 * 画了之后再显示。上屏文字本身照常显示（可以先填字再画路径）。
 * 网格变形有两种输入（拖控制点 / 推挤轨迹），when 写不出「或」，也不收。
 */
const DRAWN_INPUT: Readonly<Record<string, string>> = {
  // 涂鸦的笔刷 / 颜色是「画之前先选好」的，四角变形的网格是拖的时候看的，这两款不收
  'fx-path-motion': 'strokes',
  'fx-text-path': 'strokes'
}
function withDrawnInput(def: EffectAssetDef): EffectAssetDef {
  const key = DRAWN_INPUT[def.id]
  if (!key) return def
  const empty = { key, not: ['', '[]'] }
  return {
    ...def,
    params: def.params.map((p) => (p.key === key || p.key === 'text' || p.hidden ? p : { ...p, when: [...(p.when ?? []), empty] }))
  }
}

/**
 * 「背景色 / 纯色背景 / 遮罩外填充色」只在背景选了「纯色」、或者填充不透明度不是 0 时才画（2026-11-28 参数体检：30 款里这个颜色拖了没反应）。
 * 写了 when 的不动；两种开关都没有的不收（那种是真要查画法）。
 */
function withBgColorWhen(def: EffectAssetDef): EffectAssetDef {
  // 分屏的参数表是推迟算的取值器，这里不能先读；分屏在 pruneDeadSplitParams 里另走
  if (isSplitEffect(def.id)) return def
  const params = bgColorWhenOf(def.params)
  return params === def.params ? def : { ...def, params }
}
function bgColorWhenOf(list: MotionParamDef[]): MotionParamDef[] {
  const def = { params: list }
  const bg = def.params.find((p) => p.key === 'bgColor')
  if (!bg || bg.when?.length) return list
  // 只认标着「纯色背景」的：网感 / 出框这些的底色在网格、网点底里也用（2026-11-28 核对过，不能收）
  const kind =
    bg.label === '纯色背景' && def.params.find((p) => p.key === 'bg' && p.type === 'select' && p.options?.some((o) => o.value === 'color'))
  const opacity = def.params.find((p) => p.key === 'bgOpacity' && p.type === 'range' && p.default === 0)
  const when = kind ? { key: 'bg', is: ['color'] } : opacity ? { key: 'bgOpacity', not: [0] } : null
  if (!when) return list
  return list.map((p) => (p === bg ? { ...p, when: [when] } : p))
}

/**
 * 「描边颜色 ← 描边粗细」「光圈颜色 ← 光圈宽度」「标题底色 ← 标题底不透明度」这种成对的：
 * 数值默认 0 = 不画，颜色这时拖了没反应（2026-11-28 参数体检：分屏卡片 / 方形文字 / 窗口描边一批 28 个）。
 * 颜色挂「数值不是 0」。配对按名字：xxxColor / xxx ↔ xxx、xxxW、xxxWidth、xxxSize、xxxStrength、xxxOpacity、xxxAlpha；
 * strokeColor 另认 strokeW。只收默认为 0 的数值，写了 when 的不动。
 */
function colorSiblingKey(p: MotionParamDef, params: readonly MotionParamDef[]): string | null {
  if (p.type !== 'color' || p.when?.length) return null
  const stem = p.key.replace(/Color$/, '')
  const cands = [stem, `${stem}W`, `${stem}Width`, `${stem}Size`, `${stem}Strength`, `${stem}Opacity`, `${stem}Alpha`]
  const sib = params.find((q) => q.type === 'range' && q.default === 0 && q.key !== p.key && cands.includes(q.key))
  return sib ? sib.key : null
}
function withColorSiblingWhen(def: EffectAssetDef): EffectAssetDef {
  if (isSplitEffect(def.id)) return def
  const params = colorSiblingWhenOf(def.params)
  return params === def.params ? def : { ...def, params }
}
function colorSiblingWhenOf(list: MotionParamDef[]): MotionParamDef[] {
  let changed = false
  const params = list.map((p) => {
    const sib = colorSiblingKey(p, list)
    if (!sib) return p
    changed = true
    return { ...p, when: [{ key: sib, not: [0] }] }
  })
  return changed ? params : list
}

/** Keep optional layout controls in sync with the branches that draw them. */
function splitConditions(def: EffectAssetDef): EffectAssetDef {
  if (!def.id.startsWith('fx-split-')) return def
  const id = def.id.slice(9)
  const keys = new Set(def.params.map(p => p.key))
  const params = def.params.map(spec => {
    const extra: NonNullable<MotionParamDef['when']> = []
    const key = spec.key
    if (keys.has('phaseMode')) {
      if (key === 'inRatio' || key === 'outRatio') extra.push({ key: 'phaseMode', is: ['ratio'] })
      if (key === 'inSec' || key === 'outSec') extra.push({ key: 'phaseMode', is: ['seconds'] })
    }
    if (key === 'aspectRatio' && keys.has('aspectMode')) extra.push({ key: 'aspectMode', is: ['custom'] })
    if (id === 'card-scale') {
      if (spec.group === 'top' && key !== 'topMode') extra.push({ key: 'topMode', not: ['off'] })
      if (key === 'topRatio') extra.push({ key: 'topAspect', is: ['custom'] })
      if (key === 'topDir') extra.push({ key: 'topMode', is: ['pan', 'scan'] })
      if (key === 'holdSec' || key === 'moveSec') extra.push({ key: 'topMode', is: ['pan', 'drop', 'scan'] })
      if (key === 'scanW' || key === 'scanGlow') extra.push({ key: 'topMode', is: ['scan'] })
      if (key.startsWith('topTitle') && key !== 'topTitleMode') extra.push({ key: 'topTitleMode', not: ['off'] })
    }
    if (id === 'pull-cards') {
      if (key === 'baseIndex') extra.push({ key: 'baseMode', is: ['index'] })
      if (key === 'cardRatio') extra.push({ key: 'cardAspect', is: ['custom'] })
    }
    if ((id === 'slide-cards' || id === 'cursor-click') && key.startsWith('title') && key !== 'titleMode') {
      extra.push({ key: 'titleMode', not: ['off'] })
    }
    if (id === 'slide-cards') {
      if (key === 'floatSec') extra.push({ key: 'holdAnim', not: ['none'] })
      if (key === 'floatAmp') extra.push({ key: 'holdAnim', is: ['updown', 'leftright', 'updown+spin'] })
      if (key === 'floatDeg') extra.push({ key: 'holdAnim', is: ['spin', 'updown+spin'] })
    }
    if (id === 'matrix-zoom' && key === 'stagger') extra.push({ key: 'layout', is: ['stagger'] })
    if (id === 'circle-open' && key === 'ringGlow') extra.push({ key: 'ringWidth', not: [0] })
    if (id === 'page-flip' && /^back(Shade|Blur|Bend)$/.test(key)) extra.push({ key: 'mode', is: ['fold'] })
    if (!extra.length) return spec
    return { ...spec, when: [...(spec.when ?? []), ...extra] }
  })
  return { ...def, params }
}

function finalizeEffectDef(def0: EffectAssetDef): EffectAssetDef {
  const def = withColorSiblingWhen(withBgColorWhen(withDrawnInput(withAreaControls(withSubFxParam(def0)))))
  const pruned = splitConditions(pruneDeadSplitParams(applySplitGeometry(def)))
  const fades = (def.category === 'viral' && !VIRAL_OWN_TIMING_IDS.has(def.id)) || CINEMA_FADE_IDS.has(def.id)
  if (!fades || !pruned.params.some((p) => p.key in FADE_TIME_KEYS)) return pruned
  FADE_ENVELOPE_IDS.add(def.id)
  return { ...pruned, params: pruned.params.map((p) => (p.key in FADE_TIME_KEYS ? { ...p, ...FADE_TIME_KEYS[p.key] } : p)) }
}

/**
 * MODNet / BiRefNet 抠像的边缘修整（2026-12-11 补，原来一个参数都没有）。
 * 不在合成时画：点「应用抠像」时交给主进程跑完模型再修（shared/matting.ts 的 mattingRefineFromParams、main/mattingRefine.ts），
 * 所以要在应用之前调；已经应用过的，先「恢复抠像」再改、再应用。都是 0 = 模型原样（和原来一模一样）。
 */
const MATTING_REFINE_PARAMS: MotionParamDef[] = [
  { ...range('choke', '边缘收缩（应用抠像时生效；负数 = 往外扩）', 'look', -10, 10, 1, 0), unit: 'px' },
  range('hardness', '边缘硬度（应用抠像时生效；0 = 模型原样的半透明边）', 'look', 0, 1, 0.05, 0),
  { ...range('feather', '边缘羽化（应用抠像时生效）', 'look', 0, 20, 1, 0), unit: 'px' }
]

export const EFFECT_ASSETS: EffectAssetDef[] = ([
  {
    id: 'fx-chroma',
    name: '色度抠像',
    category: 'key',
    durationFrames: 150,
    params: [
      color('color', '抠像色', '#00ff00'),
      range('similarity', '相似度', 'look', 0.01, 1, 0.01, 0.12),
      range('blend', '边缘融合', 'look', 0, 0.6, 0.01, 0.1),
      range('spill', '溢色抑制', 'look', 0, 1, 0.01, 0.45),
      range('clipBlack', '黑场裁切', 'look', 0, 0.5, 0.01, 0),
      range('clipWhite', '白场裁切', 'look', 0.5, 1, 0.01, 1),
      range('gamma', '遮罩伽马', 'look', 0.4, 2.4, 0.01, 1),
      toggle('invert', '反转抠像', 'look', false),
      toggle('quality', '3×3 平滑', 'look', true)
    ]
  },
  {
    id: 'fx-auto-matte',
    name: '自动抠像（跟随 AI 剪辑设置）',
    category: 'key',
    durationFrames: 150,
    params: MATTING_REFINE_PARAMS
  },
  {
    id: 'fx-algorithm-matte',
    name: '纯算法抠像（无需模型）',
    category: 'key',
    durationFrames: 150,
    params: [
      select('mode', '分离方式', 'look', 'auto', [
        { value: 'auto', label: '自动分离' },
        { value: 'portrait', label: '口播人像' },
        { value: 'color', label: '指定背景色' },
        { value: 'grabcut', label: 'OpenCV GrabCut · 图割' },
        { value: 'mog2', label: 'OpenCV MOG2 · 首帧空景' },
        { value: 'knn', label: 'KNN 近邻法 · 首帧空景' }
      ]),
      { ...color('keyColor', '背景色', '#00ff00'), when: [{ key: 'mode', is: ['color'] }] },
      range('tolerance', '背景容差', 'look', 0, 1, 0.01, 0.18),
      range('softness', '边缘柔和', 'look', 0, 1, 0.01, 0.12),
      { ...range('despill', '去溢色', 'look', 0, 1, 0.01, 0.65), when: [{ key: 'mode', is: ['color'] }] },
      range('stability', '视频稳定性', 'look', 0, 1, 0.01, 0.5),
      range('insetLeft', '选区 · 左侧排除比例', 'look', 0, 0.98, 0.01, 0),
      range('insetRight', '选区 · 右侧排除比例', 'look', 0, 0.98, 0.01, 0),
      range('insetTop', '选区 · 顶部排除比例', 'look', 0, 0.98, 0.01, 0),
      range('insetBottom', '选区 · 底部排除比例', 'look', 0, 0.98, 0.01, 0),
      ...MATTING_REFINE_PARAMS
    ]
  },
  {
    id: 'fx-modnet',
    name: 'MODNet 抠像（预览档）',
    category: 'key',
    durationFrames: 150,
    params: MATTING_REFINE_PARAMS
  },
  {
    id: 'fx-birefnet',
    name: 'BiRefNet 抠像（成片档）',
    category: 'key',
    durationFrames: 150,
    params: MATTING_REFINE_PARAMS
  },
  {
    id: 'fx-luma',
    name: '亮度键',
    category: 'key',
    durationFrames: 150,
    params: [
      select('mode', '模式', 'look', 'bright', [
        { value: 'bright', label: '抠亮部' },
        { value: 'dark', label: '抠暗部' },
        { value: 'range', label: '亮度区间' }
      ]),
      { ...range('threshold', '阈值', 'look', 0, 1, 0.01, 0.82), when: [{ key: 'mode', not: ['range'] }] },
      range('softness', '边缘', 'look', 0, 0.4, 0.01, 0.08),
      { ...range('lumaMin', '最低亮度', 'look', 0, 1, 0.01, 0.12), when: [{ key: 'mode', is: ['range'] }] },
      { ...range('lumaMax', '最高亮度', 'look', 0, 1, 0.01, 0.88), when: [{ key: 'mode', is: ['range'] }] },
      toggle('invert', '反转', 'look', false)
    ]
  },
  {
    id: 'fx-screenclean',
    name: '滤色净底（AI 抠像清理）',
    category: 'key',
    durationFrames: 150,
    params: [
      select('mode', '模式', 'look', 'residual', [
        { value: 'residual', label: '去底色残留' },
        { value: 'spill', label: '只去色溢' }
      ]),
      color('color', '滤除颜色', '#ffffff'),
      range('tolerance', '容差', 'look', 0.01, 0.6, 0.01, 0.16),
      range('softness', '边缘柔和', 'look', 0.01, 0.5, 0.01, 0.12),
      // 这两项只管「去底色残留」那一步（applyScreenCleanBox 的 residual 分支）
      { ...range('edgeOnly', '只清边缘', 'look', 0, 1, 0.01, 0.65), when: [{ key: 'mode', is: ['residual'] }] },
      { ...range('strength', '净底强度', 'look', 0, 1, 0.01, 1), when: [{ key: 'mode', is: ['residual'] }] },
      range('despill', '去色溢', 'look', 0, 1, 0.01, 0.5),
      toggle('keepSolid', '保护实心主体', 'look', true)
    ]
  },
  {
    id: 'fx-outline',
    name: '抠像描边',
    category: 'key',
    durationFrames: 150,
    params: [
      color('color', '描边颜色', '#ffffff'),
      range('width', '描边宽度', 'look', 1, 40, 1, 4),
      range('softness', '羽化', 'look', 0, 40, 1, 1),
      range('opacity', '不透明度', 'look', 0, 1, 0.01, 1),
      select('position', '位置', 'look', 'outside', [
        { value: 'outside', label: '外描边' },
        { value: 'center', label: '居中' },
        { value: 'inside', label: '内描边' }
      ]),
      range('threshold', '主体阈值', 'look', 0.05, 0.95, 0.01, 0.5),
      // 线型与动态
      select('lineStyle', '线型', 'look', 'solid', [
        { value: 'solid', label: '实线' },
        { value: 'dash', label: '虚线（斜纹）' },
        { value: 'dots', label: '点线' },
        { value: 'ring', label: '环形刻度' }
      ]),
      // 线段 / 间隔 / 流动只在不是实线时起作用，斜纹角度只管虚线；晃动频率要先开晃动或粗细脉动（AND 条件写不出「或」，按晃动挂）
      { ...range('dashLen', '线段长度', 'look', 2, 60, 1, 14), when: [{ key: 'lineStyle', not: ['solid'] }] },
      { ...range('dashGap', '间隔', 'look', 1, 60, 1, 10), when: [{ key: 'lineStyle', not: ['solid'] }] },
      { ...range('dashAngle', '斜纹角度（虚线用）', 'look', 0, 180, 1, 45), when: [{ key: 'lineStyle', is: ['dash'] }] },
      { ...range('dashFlow', '虚线流动（px/秒，0=静止）', 'anim', -300, 300, 1, 40), when: [{ key: 'lineStyle', not: ['solid'] }] },
      range('wobbleAmp', '晃动幅度（px）', 'anim', 0, 30, 0.5, 0),
      // 频率要先开晃动或粗细脉动（参数体检 12-01）
      { ...range('wobbleFreq', '晃动/脉动频率（Hz）', 'anim', 0.1, 8, 0.1, 1.6), whenAny: [{ key: 'wobbleAmp', not: [0] }, { key: 'throb', not: [0] }] },
      range('throb', '粗细脉动', 'anim', 0, 1, 0.01, 0),
      range('glow', '发光强度', 'look', 0, 1.5, 0.01, 0),
      { ...range('glowSize', '发光大小', 'look', 0, 40, 1, 8), when: [{ key: 'glow', not: [0] }] }
    ]
  },
  {
    id: 'fx-crop',
    name: '裁剪',
    category: 'crop',
    durationFrames: 150,
    params: [
      range('left', '左', 'transform', 0, 0.49, 0.01, 0),
      range('right', '右', 'transform', 0, 0.49, 0.01, 0),
      range('top', '上', 'transform', 0, 0.49, 0.01, 0),
      range('bottom', '下', 'transform', 0, 0.49, 0.01, 0),
      range('round', '圆角', 'look', 0, 0.5, 0.01, 0),
      range('feather', '羽化', 'look', 0, 80, 1, 0)
    ]
  },
  {
    id: 'fx-transform',
    name: '变换',
    category: 'crop',
    durationFrames: 150,
    params: [
      range('scale', '缩放', 'transform', 0.2, 3, 0.01, 1),
      range('scaleX', '横向缩放 X', 'transform', 0.2, 3, 0.01, 1),
      range('scaleY', '纵向缩放 Y', 'transform', 0.2, 3, 0.01, 1),
      range('x', '水平', 'transform', -1, 1, 0.01, 0),
      range('y', '垂直', 'transform', -1, 1, 0.01, 0),
      range('rotate', '旋转', 'transform', -180, 180, 1, 0)
    ]
  },
  {
    id: 'fx-mask',
    name: '遮罩',
    category: 'mask',
    durationFrames: 150,
    params: [
      select('shape', '形状', 'look', 'ellipse', MASK_SHAPES),
      select('mode', '方式', 'look', 'reveal', [
        { value: 'reveal', label: '只留内部' },
        { value: 'hide', label: '遮住内部' }
      ]),
      range('cx', '水平', 'transform', 0, 1, 0.01, 0.5),
      range('cy', '垂直', 'transform', 0, 1, 0.01, 0.5),
      range('width', '宽度', 'transform', 0.04, 1.4, 0.01, 0.56),
      range('height', '高度', 'transform', 0.04, 1.4, 0.01, 0.62),
      range('rotate', '旋转', 'transform', -180, 180, 1, 0),
      // 圆角只管矩形 / 圆角矩形，角数只管星形（drawMaskShape）
      { ...range('round', '圆角', 'look', 0, 0.5, 0.01, 0.12), when: [{ key: 'shape', is: ['rect', 'roundrect'] }] },
      range('feather', '羽化', 'look', 0, 80, 1, 8),
      { ...range('points', '角数', 'look', 3, 12, 1, 5), when: [{ key: 'shape', is: ['star'] }] },
      color('bgColor', '遮罩外填充色', '#000000'),
      range('bgOpacity', '遮罩外填充不透明度（0=透出下层）', 'look', 0, 1, 0.01, 0)
    ]
  },
  LAB_LENS,
  {
    id: 'fx-circle-title',
    name: '圆形头像标题',
    category: 'layout',
    durationFrames: 150,
    params: [
      range('cx', '圆心水平', 'transform', 0, 1, 0.01, 0.5),
      range('cy', '圆心垂直', 'transform', 0, 1, 0.01, 0.36),
      range('size', '圆直径', 'transform', 0.1, 1.2, 0.01, 0.46),
      range('zoom', '素材缩放', 'transform', 0.4, 4, 0.01, 1),
      range('faceX', '取景左右', 'transform', -1, 1, 0.01, 0),
      range('faceY', '取景上下', 'transform', -1, 1, 0.01, 0),
      range('ringWidth', '描边宽度', 'look', 0, 40, 1, 6),
      color('ringColor', '描边颜色', '#ffffff'),
      toggle('showTitle', '显示标题', 'look', true),
      text('title', '标题文字', '关键词 / 重点句'),
      range('titleSize', '标题字号', 'look', 0.02, 0.14, 0.002, 0.058),
      color('titleColor', '标题颜色', '#ffffff'),
      color('titleBg', '标题底色', '#111827'),
      range('titleBgOpacity', '底色透明度', 'look', 0, 1, 0.01, 0.72),
      range('titleGap', '标题间距', 'look', 0, 0.3, 0.005, 0.06)
    ]
  },
  {
    id: 'fx-doodle',
    name: '涂鸦绘制',
    category: 'style',
    durationFrames: 180,
    params: [
      select('mode', '绘制方式', 'look', 'time', [
        { value: 'time', label: '按时间绘制' },
        { value: 'order', label: '逐笔绘制' },
        { value: 'sweep', label: '从左到右' },
        { value: 'center', label: '中心扩散' },
        { value: 'random', label: '随机出现' },
        { value: 'fade', label: '整体渐显' }
      ]),
      range('stagger', '笔迹错开', 'look', 0, 0.95, 0.01, 0.5),
      select('brush', '笔刷', 'look', 'round', [
        { value: 'round', label: '圆笔' },
        { value: 'marker', label: '马克笔' },
        { value: 'neon', label: '霓虹' },
        { value: 'spray', label: '喷枪' },
        { value: 'dashed', label: '虚线' },
        { value: 'calligraphy', label: '书法' },
        { value: 'stamp', label: '图片印章' }
      ]),
      // 笔刷纹理是画笔的样子，不是画面素材：不从轨道收，还在属性面板里选
      { ...image('brushImg', '笔刷图片（印章用，留空用内置）'), material: false },
      // 内置笔刷图 / 印章间距只管「图片印章」笔刷（参数体检 12-01）
      {
        ...select('stamp', '内置笔刷图', 'look', 'soft', [
          { value: 'soft', label: '柔圆' },
          { value: 'hard', label: '硬圆' },
          { value: 'dot', label: '实心点' },
          { value: 'ring', label: '圆环' },
          { value: 'sparkle', label: '星光' },
          { value: 'cross', label: '十字光' },
          { value: 'star5', label: '五角星' },
          { value: 'heart', label: '爱心' },
          { value: 'leaf', label: '叶形' },
          { value: 'grass', label: '草叶' },
          { value: 'chalk', label: '粉笔' },
          { value: 'watercolor', label: '水彩' },
          { value: 'ink', label: '墨点' }
        ]),
        when: [{ key: 'brush', is: ['stamp'] }]
      },
      range('brushSize', '笔刷大小', 'look', 0.5, 24, 0.5, 6),
      { ...range('spacing', '印章间距', 'look', 0.1, 3, 0.05, 0.6), when: [{ key: 'brush', is: ['stamp'] }] },
      range('width', '笔宽倍率', 'look', 0.2, 6, 0.1, 1),
      color('color', '默认颜色', '#ffe14a'),
      range('glow', '发光', 'look', 0, 1, 0.01, 0.35),
      range('opacity', '不透明度', 'look', 0, 1, 0.01, 1),
      toggle('bg', '显示背景', 'look', false),
      color('bgColor', '背景颜色', '#ffffff'),
      range('bgOpacity', '背景不透明度', 'look', 0, 1, 0.01, 1),
      text('strokes', '笔迹数据（由画布生成）', '[]')
    ]
  },
  {
    id: 'fx-mask-beats',
    name: '遮罩卡点揭示',
    category: 'style',
    durationFrames: 150,
    params: [
      select('shape', '遮罩形状', 'look', 'rect', [
        { value: 'rect', label: '矩形' },
        { value: 'rounded', label: '圆角矩形' },
        { value: 'circle', label: '圆形' },
        { value: 'ellipse', label: '椭圆' },
        { value: 'diamond', label: '菱形' },
        { value: 'triangle', label: '三角形' },
        { value: 'hexagon', label: '六边形' },
        { value: 'star', label: '五角星' },
        { value: 'blob', label: '不规则形' },
        { value: 'heart', label: '心形' },
        { value: 'mixed', label: '混合（随机形状）' }
      ]),
      select('aspectMode', '长宽比', 'look', 'auto', [
        { value: 'auto', label: '随机（按变化程度）' },
        { value: 'square', label: '正方形' },
        { value: 'wide', label: '横向长方形' },
        { value: 'tall', label: '竖向长方形' },
        { value: 'banner', label: '超宽 21:9' },
        { value: 'portrait', label: '竖版 3:4' }
      ]),
      range('aspectRange', '长宽变化程度', 'look', 0, 1, 0.01, 0.6),
      select('rotateMode', '旋转', 'look', 'random', [
        { value: 'none', label: '不旋转' },
        { value: 'random', label: '随机旋转' },
        { value: 'fixed', label: '固定角度' }
      ]),
      range('rotateRange', '随机范围(±度)', 'look', 0, 90, 1, 12),
      // 细项只在对应选项下起作用（参数体检 12-01）
      { ...range('rotateAngle', '固定角度', 'look', -180, 180, 1, 0), when: [{ key: 'rotateMode', is: ['fixed'] }] },
      select('edge', '边缘效果', 'look', 'none', [
        { value: 'none', label: '无' },
        { value: 'outline', label: '描边' },
        { value: 'glow', label: '发光' },
        { value: 'neon', label: '霓虹' },
        { value: 'shadow', label: '阴影' },
        { value: 'soft', label: '柔光' }
      ]),
      { ...color('edgeColor', '边缘颜色', '#ffffff'), when: [{ key: 'edge', is: ['outline', 'glow', 'neon', 'soft'] }] },
      { ...range('edgeWidth', '边缘宽度', 'look', 1, 60, 1, 6), when: [{ key: 'edge', not: ['none'] }] },
      { ...range('edgeStrength', '边缘强度', 'look', 0, 1, 0.01, 0.85), when: [{ key: 'edge', not: ['none'] }] },
      { ...range('glowSize', '发光范围', 'look', 0, 120, 1, 28), when: [{ key: 'edge', is: ['glow', 'neon', 'soft'] }] },
      { ...range('glowStrength', '发光强度', 'look', 0, 1, 0.01, 0.9), when: [{ key: 'edge', is: ['glow', 'neon', 'soft'] }] },
      { ...toggle('keepRatio', '对称形状保持等比（圆不变椭圆）', 'look', true), when: [{ key: 'shape', is: ['circle', 'hexagon', 'star', 'blob', 'heart', 'mixed'] }] },
      text('audioTrackId', '音频轨（在下方下拉选择）', ''),
      { ...range('interval', '默认卡点间隔（没选卡点音频轨 / 轨上没标记时用）', 'look', 0.1, 5, 0.05, 0.5), unit: '秒' },
      range('minSize', '最小尺寸', 'transform', 0.06, 0.6, 0.01, 0.18),
      range('maxSize', '最大尺寸', 'transform', 0.1, 1, 0.01, 0.42),
      range('maxCount', '最多遮罩数（0=不限）', 'look', 0, 128, 1, 0),
      { ...range('inSec', '出现时长', 'look', 0.05, 2, 0.05, 0.25), unit: '秒', when: [{ key: 'switchAnim', not: ['none'] }] },
      { ...range('finalSec', '最后放大时长', 'look', 0.1, 4, 0.05, 0.8), unit: '秒' },
      select('switchAnim', '切换动画', 'look', 'none', [
        { value: 'none', label: '无动画（直接切）' },
        { value: 'fade', label: '淡入' },
        { value: 'scale', label: '放大' },
        { value: 'pop', label: '弹出（回弹）' },
        { value: 'bounce', label: '弹跳' },
        { value: 'spin', label: '旋转淡入' },
        { value: 'iris', label: '光圈扩散' },
        { value: 'slide-left', label: '从左侧滑入' },
        { value: 'slide-right', label: '从右侧滑入' },
        { value: 'slide-up', label: '从上方滑入' },
        { value: 'slide-down', label: '从下方滑入' }
      ]),
      color('bgColor', '遮罩外填充色', '#000000'),
      range('bgOpacity', '遮罩外填充不透明度（0=透出下层）', 'look', 0, 1, 0.01, 0)
    ]
  },
  {
    id: 'fx-diag-split-in',
    name: '对角遮罩滑入（单层）',
    category: 'mask',
    durationFrames: 120,
    params: [
      select('diagonal', '对角方向', 'look', 'auto', [
        { value: 'auto', label: '自动（按轨道轮流两条对角）' },
        { value: 'main', label: '主对角线 ↘（右上＋左下）' },
        { value: 'anti', label: '副对角线 ↙（左上＋右下）' }
      ]),
      select('ease', '插值算法', 'look', 'easeOut', EASE_OPTIONS),
      range('distance', '起始距离（画面倍数）', 'look', 0, 2, 0.05, 1),
      { ...range('duration', '动画时长', 'look', 0.1, 3, 0.05, 0.7), unit: '秒' },
      { ...range('delay', '延迟', 'look', 0, 3, 0.05, 0), unit: '秒' },
      { ...range('stagger', '两块错开', 'look', 0, 1, 0.01, 0), unit: '秒' },
      toggle('seam', '显示对角接缝', 'look', false),
      color('seamColor', '接缝颜色', '#ffffff'),
      range('seamWidth', '接缝宽度', 'look', 1, 40, 1, 4),
      color('bgColor', '背景色', '#000000'),
      range('bgOpacity', '背景不透明度（0=透出下层）', 'look', 0, 1, 0.01, 0)
    ]
  },
  {
    id: 'fx-text-mask',
    name: '文字遮罩计时',
    // 归到「文字遮罩」分类（原来在 mask，那个分类不在面板顶栏上，只能在「全部」里翻到）
    category: 'textmask',
    durationFrames: 180,
    params: [
      { ...text('text', '文字（\\n 换行）', '口播专精'), when: [{ key: 'counter', is: ['none'] }] },
      select('mode', '方式', 'look', 'inside', [
        { value: 'inside', label: '文字内显示素材' },
        { value: 'outside', label: '文字外显示素材（文字挖空）' },
        { value: 'overlay', label: '文字叠在素材上' }
      ]),
      select('counter', '计时/倒计时', 'look', 'countdown', [
        { value: 'none', label: '不计时（静态文字）' },
        { value: 'number', label: '数字' },
        { value: 'countdown', label: '倒计时数字' },
        { value: 'time', label: '时间（秒数换算）' },
        { value: 'countdown-clock', label: '倒计时（秒数换算）' },
        { value: 'time-ms', label: '时间（含毫秒）' },
        { value: 'year', label: '年份（数值=年）' },
        { value: 'month', label: '月份（数值=月）' },
        { value: 'date', label: '日期（数值=天数偏移）' }
      ]),
      { ...select('pattern', '输出模板', 'look', '{n}', COUNTER_PATTERNS), when: [{ key: 'counter', not: ['none'] }] },
      range('from', '起始值', 'look', -100000, 100000, 1, 10),
      range('to', '结束值', 'look', -100000, 100000, 1, 0),
      { ...range('duration', '计时时长', 'look', 0.1, 30, 0.05, 2), unit: '秒' },
      { ...range('delay', '延迟', 'look', 0, 10, 0.05, 0), unit: '秒' },
      select('ease', '计时插值', 'look', 'linear', EASE_OPTIONS),
      { ...range('pad', '补零位数', 'look', 0, 6, 1, 2), when: [{ key: 'counter', not: ['none'] }] },
      { ...toggle('group', '千分位', 'look', false), when: [{ key: 'counter', not: ['none'] }] },
      { ...text('suffix', '后缀', ''), when: [{ key: 'counter', not: ['none'] }] },
      { ...text('dateStart', '日期起始(YYYY-MM-DD)', '2026-01-01'), when: [{ key: 'counter', is: ['date'] }] },
      select('after', '计时完成后', 'look', 'none', [
        { value: 'none', label: '无动画（保持遮罩）' },
        { value: 'zoom', label: '遮罩放大铺满（显示完整画面）' },
        { value: 'shrink', label: '遮罩缩小消失' },
        { value: 'fade', label: '遮罩淡出' }
      ]),
      { ...range('afterSec', '完成动画时长', 'look', 0.1, 8, 0.05, 1.2), unit: '秒', when: [{ key: 'after', not: ['none'] }] },
      { ...select('afterEase', '完成动画插值', 'look', 'easeInOut', EASE_OPTIONS), when: [{ key: 'after', not: ['none'] }] },
      range('scale', '基础缩放', 'look', 0.1, 6, 0.01, 1),
      range('size', '字号（画面比例）', 'look', 0.03, 0.6, 0.005, 0.16),
      select('font', '字体', 'look', 'sans', fontOptions()),
      range('weight', '字重', 'look', 100, 900, 100, 800),
      { ...color('color', '文字颜色（叠加用）', '#ffffff'), when: [{ key: 'mode', is: ['overlay'] }] },
      range('strokeWidth', '描边宽度', 'look', 0, 30, 1, 0),
      range('letterSpacing', '字距（画面比例）', 'look', 0, 0.3, 0.005, 0),
      // 行距只在文字有换行时起作用（计时数字只有一行）
      { ...range('lineHeight', '行距', 'look', 0.8, 2, 0.05, 1.15), when: [{ key: 'counter', is: ['none'] }, { key: 'text', has: '\n' }] },
      range('x', '水平中心', 'transform', 0, 1, 0.01, 0.5),
      range('y', '垂直中心', 'transform', 0, 1, 0.01, 0.5),
      { ...color('bgColor', '遮罩外填充色', '#000000'), when: [{ key: 'bgOpacity', not: [0] }] },
      range('bgOpacity', '遮罩外填充不透明度（0=透出下层）', 'look', 0, 1, 0.01, 0)
    ]
  },
  {
    id: 'fx-text-mask-kinetic',
    name: '文字遮罩·逐字',
    category: 'textmask',
    durationFrames: 180,
    params: [
      text('text', '文字（\\n 换行）', '口播专精'),
      select('mode', '方式', 'look', 'inside', [
        { value: 'inside', label: '文字内显示素材' },
        { value: 'outside', label: '文字外显示素材（文字挖空）' },
        { value: 'overlay', label: '文字叠在素材上' }
      ]),
      select('anim', '单字动画', 'look', 'wave', [
        { value: 'wave', label: '依次放大回弹' },
        { value: 'grow', label: '依次放大保持' },
        { value: 'shrink', label: '依次缩小回弹' },
        { value: 'pop', label: '依次弹出放大' },
        { value: 'all', label: '整句放大' },
        { value: 'breathe', label: '整句呼吸' },
        { value: 'none', label: '无动画（静态遮罩）' }
      ]),
      range('charScale', '单字放大倍数', 'look', 0.1, 4, 0.05, 1.8),
      text('bigChars', '静态放大单字（如 2,4-5，空=不放大）', ''),
      range('bigScale', '静态放大倍数', 'look', 0.1, 4, 0.05, 2),
      select('anchor', '放大对齐', 'look', 'bottom', [
        { value: 'center', label: '居中（字心）' },
        { value: 'bottom', label: '底部齐平' },
        { value: 'top', label: '顶部齐平' }
      ]),
      { ...range('perSec', '单字时长', 'look', 0.03, 3, 0.01, 0.28), unit: '秒' },
      { ...range('stagger', '逐字错开', 'look', 0, 1.5, 0.01, 0.12), unit: '秒' },
      select('ease', '插值算法', 'look', 'easeOut', EASE_OPTIONS),
      toggle('reverse', '从后往前', 'look', false),
      toggle('loop', '循环播放', 'look', false),
      { ...range('delay', '延迟', 'look', 0, 10, 0.05, 0), unit: '秒' },
      select('after', '动画完成后', 'look', 'none', [
        { value: 'none', label: '无动画（保持遮罩）' },
        { value: 'zoom', label: '遮罩放大铺满（显示完整画面）' },
        { value: 'shrink', label: '遮罩淡出' }
      ]),
      // 同 fx-text-mask：完成动画选了「无」时用不上；文字颜色只在「叠在素材上」时画（参数体检 12-01）
      { ...range('afterSec', '完成动画时长', 'look', 0.1, 8, 0.05, 1.2), unit: '秒', when: [{ key: 'after', not: ['none'] }] },
      { ...select('afterEase', '完成动画插值', 'look', 'easeInOut', EASE_OPTIONS), when: [{ key: 'after', not: ['none'] }] },
      range('size', '字号（画面比例）', 'look', 0.03, 0.6, 0.005, 0.16),
      select('font', '字体', 'look', 'sans', fontOptions()),
      range('weight', '字重', 'look', 100, 900, 100, 800),
      { ...color('color', '文字颜色（叠加用）', '#ffffff'), when: [{ key: 'mode', is: ['overlay'] }] },
      range('letterSpacing', '字距（画面比例）', 'look', 0, 0.3, 0.005, 0),
      { ...range('lineHeight', '行距', 'look', 0.8, 2, 0.05, 1.15), when: [{ key: 'text', has: '\n' }] },
      range('x', '水平中心', 'transform', 0, 1, 0.01, 0.5),
      range('y', '垂直中心', 'transform', 0, 1, 0.01, 0.5),
      color('bgColor', '遮罩外填充色', '#000000'),
      range('bgOpacity', '遮罩外填充不透明度（0=透出下层）', 'look', 0, 1, 0.01, 0)
    ]
  },
  {
    id: 'fx-text-square',
    name: '方形文字',
    category: 'style',
    durationFrames: 180,
    params: [
      text('text', '文字（每格一个字，自动换行）', '口播专精'),
      select('mode', '方式', 'look', 'overlay', [
        { value: 'overlay', label: '叠在素材上' },
        { value: 'inside', label: '方块内显示素材' },
        { value: 'outside', label: '方块外显示素材' }
      ]),
      range('cols', '每行字数', 'look', 1, 6, 1, 2),
      range('size', '方块边长（画面短边比例）', 'look', 0.1, 1.2, 0.01, 0.5),
      range('gap', '格子间距', 'look', 0, 0.4, 0.005, 0.04),
      select('cell', '格子样式', 'look', 'round', [
        { value: 'round', label: '圆角方卡' },
        { value: 'square', label: '直角方卡' },
        { value: 'circle', label: '圆形' },
        { value: 'solid', label: '实心方块' },
        { value: 'none', label: '无（只显示文字）' }
      ]),
      color('cellColor', '格子颜色', '#111827'),
      range('cellOpacity', '格子不透明度', 'look', 0, 1, 0.01, 0.85),
      range('radius', '圆角', 'look', 0, 0.5, 0.01, 0.18),
      range('cellStroke', '格子描边', 'look', 0, 30, 1, 0),
      color('cellStrokeColor', '格子描边色', '#ffffff'),
      toggle('shadow', '格子投影', 'look', true),
      select('anim', '出现动画', 'look', 'scale', [
        { value: 'none', label: '无动画' },
        { value: 'scale', label: '依次放大出现' },
        { value: 'bounce', label: '依次弹出' },
        { value: 'grow', label: '依次膨胀' },
        { value: 'slide-up', label: '依次上滑' },
        { value: 'slide-left', label: '依次左滑' },
        { value: 'fade', label: '依次淡入' }
      ]),
      select('ease', '插值算法', 'look', 'easeOut', EASE_OPTIONS),
      { ...range('perSec', '单格时长', 'look', 0.03, 3, 0.01, 0.32), unit: '秒' },
      { ...range('stagger', '逐格错开', 'look', 0, 1.5, 0.01, 0.1), unit: '秒' },
      { ...range('delay', '延迟', 'look', 0, 10, 0.05, 0), unit: '秒' },
      toggle('reverse', '从后往前', 'look', false),
      range('fontScale', '字占格子比例', 'look', 0.15, 1, 0.01, 0.62),
      select('font', '字体', 'look', 'sans', fontOptions()),
      range('weight', '字重', 'look', 100, 900, 100, 800),
      color('color', '文字颜色', '#ffffff'),
      range('textStroke', '文字描边', 'look', 0, 20, 1, 0),
      color('textStrokeColor', '文字描边色', '#0b1020'),
      range('rotate', '整体旋转', 'transform', -180, 180, 1, 0),
      range('x', '水平中心', 'transform', 0, 1, 0.01, 0.5),
      range('y', '垂直中心', 'transform', 0, 1, 0.01, 0.5),
      color('bgColor', '遮罩外填充色', '#000000'),
      range('bgOpacity', '遮罩外填充不透明度（0=透出下层）', 'look', 0, 1, 0.01, 0)
    ]
  },
  {
    id: 'fx-split-card-scale',
    name: '卡片缩放上移',
    category: 'motion',
    durationFrames: 150,
    params: [
      select('timingMode', '时间来源', 'anim', 'fixed', [
        { value: 'fixed', label: '固定时长（默认，按下面的秒数/比例走）' },
        { value: 'beats', label: '跟随音频卡点（整段动画卡在播放头所在的两拍之间）' }
      ]),
      text('audioTrackId', '音频轨（在下方下拉选择）', ''),
      select('easeIn', '入场插值（0→卡片）', 'look', 'easeOut', EASE_OPTIONS),
      select('easeOut', '出场插值（卡片→原样）', 'look', 'easeIn', EASE_OPTIONS),
      select('phaseMode', '三段时长分配', 'look', 'ratio', [
        { value: 'ratio', label: '按比例（占效果总时长）' },
        { value: 'seconds', label: '按秒数' }
      ]),
      range('inRatio', '入场占比', 'look', 0, 0.9, 0.01, 0.2),
      range('outRatio', '出场占比', 'look', 0, 0.9, 0.01, 0.2),
      range('inSec', '入场秒数（按秒数时用）', 'look', 0.1, 5, 0.05, 0.6),
      range('outSec', '出场秒数（按秒数时用）', 'look', 0.1, 5, 0.05, 0.6),
      select('order', '抠像人物层', 'look', 'personTop', [
        { value: 'personTop', label: '人物在上层（默认，叠在背景卡片上）' },
        { value: 'personBottom', label: '人物在下层（反了就用这个）' }
      ]),
      range('scaleFrom', '整组起始缩放', 'look', 0.05, 2, 0.01, 1),
      range('scaleTo', '整组结束缩放（卡片态）', 'look', 0.05, 2, 0.01, 0.72),
      range('cropTop', '裁掉背景上方（卡片态）', 'look', 0, 0.95, 0.01, 0.5),
      range('cropBottom', '裁掉背景下方（卡片态）', 'look', 0, 0.95, 0.01, 0),
      select('fit', '素材适配（换预览比例用）', 'look', 'cover', SPLIT_FIT),
      range('lift', '整组上移量（画面比）', 'transform', 0, 0.5, 0.005, 0.12),
      range('cardOffset', '卡片上下位置（负=上移）', 'transform', -0.5, 0.5, 0.005, 0),
      range('personOffset', '人物上下位置（相对卡片，负=上移）', 'transform', -0.5, 0.5, 0.005, 0),
      range('radius', '背景卡片圆角', 'look', 0, 0.5, 0.005, 0.06),
      range('strokeW', '卡片描边', 'look', 0, 20, 0.5, 0),
      color('strokeColor', '描边颜色', '#ffffff'),
      color('bgColor', '背景色', '#000000'),
      range('bgOpacity', '背景不透明度（0=透出下层）', 'look', 0, 1, 0.01, 0),
      // 顶部素材展示：素材放在人物轨之上的轨道，按 stack 顺序参与展示
      select('topMode', '顶部展示方式', 'top', 'row', [
        { value: 'off', label: '关闭' },
        { value: 'row', label: '并排（有几张排几张）' },
        { value: 'pan', label: '平移轮播（左右一张一张）' },
        { value: 'drop', label: '滑入滑出（上下进出）' },
        { value: 'scan', label: '扫描展示（光带扫过切换）' }
      ]),
      range('topW', '展示区宽度（画面比）', 'top', 0.1, 1, 0.01, 0.8),
      range('topY', '距顶部（画面比）', 'top', 0, 0.6, 0.005, 0.04),
      range('topH', '展示区高度（画面比）', 'top', 0.03, 0.6, 0.005, 0.24),
      range('topGap', '素材间距（画面比）', 'top', 0, 0.1, 0.002, 0.02),
      range('topRadius', '素材圆角', 'top', 0, 0.5, 0.005, 0.05),
      range('topStroke', '素材描边', 'top', 0, 20, 0.5, 0),
      colorIn('top', 'topStrokeColor', '描边颜色', '#ffffff'),
      select('topAspect', '素材比例', 'top', 'auto', [
        { value: 'auto', label: '跟随素材原比例' },
        { value: '1', label: '1:1 方形' },
        { value: '1.3333333333', label: '4:3 横向' },
        { value: '0.75', label: '3:4 竖向' },
        { value: '1.7777777778', label: '16:9 横向' },
        { value: '0.5625', label: '9:16 竖向' },
        { value: '1.5', label: '3:2 横向' },
        { value: '0.6666666667', label: '2:3 竖向' },
        { value: '2.35', label: '2.35:1 宽银幕' },
        { value: '1.9', label: '1.9:1 竖屏满宽' },
        { value: 'custom', label: '自定义（用下面的比例）' }
      ]),
      range('topRatio', '自定义比例（宽÷高）', 'top', 0.2, 5, 0.01, 1.5),
      select('topFit', '素材适配', 'top', 'cover', SPLIT_FIT),
      select('topDir', '进出方向', 'top', 'left', [
        { value: 'left', label: '向左（右进左出）' },
        { value: 'right', label: '向右（左进右出）' }
      ]),
      range('holdSec', '每张停留（秒）', 'top', 0.1, 6, 0.05, 1.1),
      range('moveSec', '切换用时（秒）', 'top', 0.05, 3, 0.05, 0.5),
      range('scanW', '扫描光带宽（画面比）', 'top', 0.01, 0.5, 0.005, 0.12),
      range('scanGlow', '扫描光带亮度', 'top', 0, 1.5, 0.01, 0.6),
      // 素材标题：默认用素材名，也可以按顺序自定义
      select('topTitleMode', '素材标题位置', 'top', 'below', [
        { value: 'off', label: '不显示' },
        { value: 'below', label: '素材下方' },
        { value: 'over', label: '叠加在素材上' }
      ]),
      textIn('top', 'topTitleText', '标题文字（按顺序用 | 分隔，- 表示跳过）', ''),
      range('topTitleSize', '标题字号（画面比）', 'top', 0.01, 0.2, 0.002, 0.05),
      colorIn('top', 'topTitleColor', '标题颜色', '#ffffff'),
      range('topTitleGlow', '标题发光', 'top', 0, 1.5, 0.01, 0.4),
      range('topTitleStroke', '标题描边', 'top', 0, 12, 0.5, 0),
      colorIn('top', 'topTitleStrokeColor', '标题描边色', '#000000'),
      colorIn('top', 'topTitleBg', '标题底色', '#000000'),
      range('topTitleBgOpacity', '标题底色不透明度（0=无底）', 'top', 0, 1, 0.01, 0),
      range('topTitleGap', '标题与素材间距（画面比）', 'top', 0, 0.06, 0.002, 0.012),
      // 底部文本框：入场动画完成后从下往上滑入，叠在人物层之上
      toggle('boxOn', '显示底部文本框', 'box', true),
      textIn('box', 'boxText', '文本框内容', '这里是标题文字'),
      range('boxInSec', '滑入用时（秒）', 'box', 0.05, 3, 0.05, 0.4),
      range('boxW', '文本框宽度（画面比）', 'box', 0.1, 1, 0.01, 0.6),
      range('boxH', '文本框高度（画面比）', 'box', 0.02, 0.5, 0.005, 0.1),
      range('boxGap', '与卡片间距（画面比，负=压住卡片）', 'box', -0.2, 0.2, 0.005, 0.02),
      range('boxRadius', '文本框圆角', 'box', 0, 0.5, 0.005, 0.08),
      colorIn('box', 'boxColor', '文本框底色', '#111827'),
      range('boxOpacity', '文本框不透明度', 'box', 0, 1, 0.01, 0.85),
      range('boxStroke', '文本框描边', 'box', 0, 20, 0.5, 0),
      colorIn('box', 'boxStrokeColor', '描边颜色', '#ffffff'),
      colorIn('box', 'boxTextColor', '文字颜色', '#ffffff'),
      range('boxSize', '字号（画面比）', 'box', 0.01, 0.3, 0.005, 0.06),
      range('boxTextGlow', '文字发光', 'box', 0, 1.5, 0.01, 0.2),
      range('boxTextStroke', '文字描边', 'box', 0, 12, 0.5, 0),
      colorIn('box', 'boxTextStrokeColor', '文字描边色', '#000000'),
      select('boxAlign', '文字对齐', 'box', 'center', [
        { value: 'left', label: '左对齐' },
        { value: 'center', label: '居中' },
        { value: 'right', label: '右对齐' }
      ])
    ]
  },
  {
    id: 'fx-split-column-roll',
    name: '列轮播',
    category: 'motion',
    durationFrames: 180,
    params: [
      select('axis', '版式', 'look', 'v', [
        { value: 'v', label: '竖版（竖分列，上下滚动）' },
        { value: 'h', label: '横版（横分行，左右滚动）' }
      ]),
      range('cols', '列数（横版=行数）', 'look', 1, 12, 1, 6),
      select('direction', '滚动方向', 'look', 'alternate', [
        { value: 'alternate', label: '交替（奇偶列反向）' },
        { value: 'down', label: '全部自上而下' },
        { value: 'up', label: '全部自下而上' }
      ]),
      range('speed', '滚动速度（屏/秒）', 'look', 0.02, 2, 0.01, 0.35),
      select('aspect', '画面比例', 'look', '9:16', [
        { value: '9:16', label: '竖版 9:16' },
        { value: '1:1', label: '方形 1:1' },
        { value: '4:3', label: '横向 4:3' },
        { value: '3:4', label: '竖向 3:4' },
        { value: '16:9', label: '横版 16:9' },
        { value: 'custom', label: '自定义（用小格高度）' }
      ]),
      range('tileRatio', '小格高度（自定义时用）', 'look', 0.08, 1, 0.01, 0.26),
      range('gap', '小格间距', 'look', 0, 0.5, 0.005, 0.02),
      range('colGap', '列间隙', 'look', 0, 0.6, 0.005, 0.06),
      range('radius', '画面圆角', 'look', 0, 0.5, 0.005, 0.08),
      range('strokeW', '画面描边', 'look', 0, 20, 0.5, 0),
      color('strokeColor', '描边颜色', '#ffffff'),
      range('stagger', '各列错开', 'look', 0, 1, 0.01, 0.4),
      select('fit', '适配', 'look', 'cover', SPLIT_FIT),
      range('fade', '边缘淡出', 'look', 0, 1, 0.01, 0.5),
      toggle('reversePick', '换一套随机素材', 'look', false),
      toggle('titleIn', '画面中标题', 'look', true),
      toggle('titleUnder', '画面下方标题', 'look', false),
      text('titleText', '标题文字（空=用素材名）', ''),
      range('titleSize', '标题字号（画面比）', 'look', 0.02, 0.5, 0.01, 0.12),
      color('titleColor', '标题颜色', '#ffffff'),
      range('titleGlow', '标题发光', 'look', 0, 1.5, 0.01, 0.5),
      range('titleStroke', '标题描边', 'look', 0, 12, 0.5, 0),
      color('titleStrokeColor', '标题描边色', '#000000'),
      color('bgColor', '背景色', '#000000'),
      range('bgOpacity', '背景不透明度（0=透出下层）', 'look', 0, 1, 0.01, 0)
    ]
  },
  {
    id: 'fx-split-circle-open',
    name: '圆形开场（卡点）',
    category: 'motion',
    durationFrames: 180,
    params: [
      select('corner', '起始角', 'look', 'auto', [
        { value: 'auto', label: '四角轮流' },
        { value: 'tl', label: '左上' },
        { value: 'tr', label: '右上' },
        { value: 'br', label: '右下' },
        { value: 'bl', label: '左下' }
      ]),
      range('startSize', '起始半径（画面倍数）', 'look', 0, 0.5, 0.01, 0.06),
      { ...range('growSec', '放大用时', 'look', 0.05, 3, 0.05, 0.6), unit: '秒' },
      select('ease', '插值算法', 'look', 'easeOut', EASE_OPTIONS),
      range('soften', '边缘柔化', 'look', 0, 1, 0.01, 0.25),
      color('ringColor', '光圈颜色', '#ffffff'),
      range('ringWidth', '光圈宽度', 'look', 0, 20, 0.5, 0),
      range('ringGlow', '光圈发光', 'look', 0, 1, 0.01, 0.5),
      { ...range('interval', '默认卡点间隔（没选卡点音频轨 / 轨上没标记时用）', 'look', 0.1, 5, 0.05, 0.5), unit: '秒' },
      { ...range('offset', '起始相位（按默认卡点间隔时用）', 'look', 0, 5, 0.05, 0), unit: '秒' },
      // 每一层都按铺满画面画，只有素材半透明 / 带透明处时才露得出背景
      color('bgColor', '背景色（素材透明处可见）', '#000000'),
      range('bgOpacity', '背景不透明度（素材透明处可见）', 'look', 0, 1, 0.01, 0)
    ]
  },
  {
    id: 'fx-split-angular-sweep',
    name: '卡点扇形扫描换层',
    category: 'motion',
    durationFrames: 180,
    params: [
      select('align', '对齐方式', 'look', 'equal', [
        { value: 'equal', label: '素材等长（卡点启动扫描）' },
        { value: 'clipStart', label: '按素材起点（起点已对齐卡点）' }
      ]),
      range('fastDeg', '常规段角度', 'look', 5, 89, 1, 80),
      range('slowDeg', '慢扫段角度', 'look', 0, 45, 1, 10),
      select('ease', '常规段插值', 'look', 'easeOut', EASE_OPTIONS),
      select('easeSlow', '慢扫段插值', 'look', 'easeInOut', EASE_OPTIONS),
      { ...range('fastSec', '常规段用时', 'look', 0.05, 3, 0.05, 0.4), unit: '秒' },
      { ...range('slowSec', '慢扫段用时', 'look', 0.05, 3, 0.05, 0.5), unit: '秒' },
      { ...range('interval', '默认卡点间隔（没选卡点音频轨 / 轨上没标记时用）', 'look', 0.1, 5, 0.05, 0.5), unit: '秒' },
      { ...range('offset', '起始相位（按默认卡点间隔时用）', 'look', 0, 5, 0.05, 0), unit: '秒' },
      range('soften', '扫描边缘柔化', 'look', 0, 1, 0.01, 0.3),
      color('edgeColor', '扫描前缘亮线', '#ffffff'),
      range('edgeWidth', '亮线宽度', 'look', 0, 20, 0.5, 0),
      range('pulse', '拍点闪光', 'look', 0, 1, 0.01, 0.4),
      range('pulseSec', '闪光时长', 'look', 0.02, 1, 0.01, 0.12),
      color('bgColor', '背景色（素材透明处可见）', '#000000'),
      range('bgOpacity', '背景不透明度（素材透明处可见）', 'look', 0, 1, 0.01, 0)
    ]
  },
  {
    id: 'fx-split-beat-layer-flash',
    name: '卡点逐格换层',
    category: 'motion',
    durationFrames: 150,
    params: [
      range('count', '格子数', 'look', 2, 24, 1, 5),
      select('order', '闪光顺序', 'look', 'ltr', [
        { value: 'ltr', label: '从左到右' },
        { value: 'rtl', label: '从右到左' },
        { value: 'random', label: '随机（固定）' }
      ]),
      toggle('flash', '闪光', 'look', true),
      color('flashColor', '闪光颜色', '#ffffff'),
      range('flashStrength', '闪光强度', 'look', 0, 1, 0.01, 0.85),
      range('flashSec', '闪光时长', 'look', 0.03, 1, 0.01, 0.14),
      { ...range('interval', '默认卡点间隔（没选卡点音频轨 / 轨上没标记时用）', 'look', 0.1, 5, 0.05, 0.5), unit: '秒' },
      { ...range('offset', '起始相位（按默认卡点间隔时用）', 'look', 0, 5, 0.05, 0), unit: '秒' },
      range('seamWidth', '格子缝隙', 'look', 0, 6, 0.5, 0),
      color('seamColor', '缝隙颜色', '#000000'),
      color('bgColor', '背景色（素材透明处可见）', '#000000'),
      range('bgOpacity', '背景不透明度（素材透明处可见）', 'look', 0, 1, 0.01, 0)
    ]
  },
  // ---- 几何块遮罩卡点：下一段画面按拍点一块块「闪白 → 显出来」，盖满再换下一段（splitPanelBeat.ts，对话工具 make_shape_mask_beats 落地） ----
  {
    id: PANEL_BEAT_ID,
    name: '几何块遮罩卡点',
    category: 'motion',
    durationFrames: 150,
    params: [
      { ...text('plan', '每段的块和闪的时间（对话里的工具按拍点写入）', ''), hidden: true },
      select('pattern', '块的样子（没有工具写的方案时）', 'look', 'mix', [
        { value: 'mix', label: '轮换（竖条 → 对角三角 → 横带 → 扇形 → …）' },
        // 人物剪影要抠好的画面，只由对话工具用
        ...PANEL_BEAT_PATTERN_LABELS.filter(([value]) => value !== 'person').map(([value, label]) => ({ value, label }))
      ]),
      { ...range('interval', '每块用时（没有工具写的方案时）', 'anim', 0.04, 1, 0.01, 0.13), unit: '秒' },
      range('flash', '闪白强度', 'look', 0, 1, 0.01, 1),
      color('flashColor', '闪光颜色', '#ffffff'),
      select('fit', '适配', 'look', 'cover', SPLIT_FIT),
      range('seamWidth', '块边线宽', 'look', 0, 8, 0.5, 0),
      color('seamColor', '块边线颜色', '#ffffff'),
      color('bgColor', '没有底层画面时的底色', '#000000')
    ]
  },
  // ---- 万物生长：每张照片按深度一块块从画面底边升起（近处先、天空最后），长完停一下再长下一张（splitGrow.ts，对话工具 make_grow_beats 落地） ----
  {
    id: GROW_ID,
    name: '万物生长',
    category: 'motion',
    durationFrames: 150,
    params: [
      { ...text('plan', '每张从哪一秒开始长、长多久、深度图（对话里的工具按拍点写入）', ''), hidden: true },
      { ...range('growSec', '每张长多久（没有工具写的方案时）', 'anim', 0.3, 4, 0.05, 1.1), unit: '秒' },
      select('order', '先长哪里', 'anim', 'near', [
        { value: 'near', label: '近处先、天空最后（参考片）' },
        { value: 'far', label: '天空先、近处最后' }
      ]),
      range('speed', '升起速度', 'anim', 0.5, 2, 0.05, 1),
      range('blur', '动态模糊', 'look', 0, 2.5, 0.05, 1),
      range('bands', '按远近分几层', 'look', 2, 6, 1, 4),
      select('fit', '适配', 'look', 'cover', SPLIT_FIT),
      color('bgColor', '第一张之前的底色', '#000000')
    ]
  },
  // ---- 蒙版快切片头：蓝底小方窗半拍一跳 + 大标题卡 + 虚化底上的竖条展开 + 擦入快切 + 片尾字（splitWindows.ts，对话工具 make_mask_cut_opener 落地） ----
  {
    id: VLOG_CUT_ID,
    name: '蒙版快切片头',
    category: 'motion',
    durationFrames: 150,
    params: [
      { ...text('plan', '每段画面怎么摆、标题卡和片尾在哪几拍（对话里的工具按拍点写入）', ''), hidden: true },
      text('title', '标题（小方窗中间的小字 + 大标题卡）', 'Travel Vlog'),
      text('endText', '片尾字（「|」分开：前面深蓝大字、后面白色小字；不分开两行同一句）', 'Keep the passion'),
      select('font', '字体', 'look', 'anton', effectFontOptions().map(([value, label]) => ({ value, label }))),
      toggle('smallTitle', '画面中间压小标题', 'look', true),
      color('bgColor', '底色（小方窗后面、蓝底标题卡）', '#1B406D'),
      color('titleColor', '白底标题卡的字色', '#1B669C'),
      color('endColor', '片尾大字颜色', '#0A3E7D'),
      range('shadow', '小方窗阴影', 'look', 0, 1, 0.01, 0.85),
      range('blur', '虚化铺底的模糊', 'look', 0, 3, 0.05, 1)
    ]
  },
  // ---- 小窗卡点：小窗踩 1/4 拍弹出 / 收掉、套娃缩小、蒙版小窗 → 横条 → 铺满、一排竖窗（splitWindows.ts，对话工具 make_pip_window_beats 落地） ----
  {
    id: PIP_BEAT_ID,
    name: '小窗卡点',
    category: 'motion',
    durationFrames: 150,
    params: [
      { ...text('plan', '每段画面怎么摆、什么时候变（对话里的工具按拍点写入）', ''), hidden: true },
      range('leak', '漏光强度', 'look', 0, 1, 0.01, 1),
      color('bgColor', '没有画面时的底色', '#000000')
    ]
  },
  // ---- 卡片式口播：纹理底 + 圆角卡片，卡片里人像格 / 内容格 / 字幕格互不重叠，按方案换版式；九套题材模板（splitTalkCard.ts / talkCardTopics.ts，对话工具 make_talk_cards 落地） ----
  {
    id: TALK_CARD_ID,
    name: '卡片式口播',
    category: 'talk',
    durationFrames: 300,
    params: [
      { ...text('plan', '每一段放什么、用哪个版式、字幕（对话里的工具写入）', ''), hidden: true },
      { ...text('texDir', '随包实拍纹理的目录（对话里的工具写入）', ''), hidden: true },
      // 题材模板（talkCardTopics.ts）：定小标题的措辞和样式；配色 / 纹理 / 字体选「跟随题材模板」时也跟着它
      select('topic', '题材模板', 'look', 'talk', TALK_TOPIC_OPTIONS.map(([value, label]) => ({ value, label }))),
      select('theme', '配色', 'look', 'auto', [{ value: 'auto', label: '跟随题材模板' }, ...TALK_THEME_OPTIONS.map(([value, label]) => ({ value, label }))]),
      select('texture', '背景纹理', 'look', 'auto', [{ value: 'auto', label: '跟随题材模板' }, ...TALK_TEXTURE_OPTIONS.map(([value, label]) => ({ value, label }))]),
      select('font', '重点句 / 关键词字体', 'look', 'auto', [{ value: 'auto', label: '跟随题材模板' }, ...TALK_FONT_OPTIONS.map(([value, label]) => ({ value, label }))]),
      select('labels', '小标题', 'look', 'zh', [
        { value: 'zh', label: '中文（措辞跟着题材模板）' },
        { value: 'en', label: '英文小字（KEY POINT / KEY WORDS）' },
        { value: 'none', label: '不要小标题' }
      ]),
      // 装饰风格（talkCardDecor.ts，37 套）：背景花纹 + 卡片边框 + 人像框花纹 + 间隙的线 + 空白处的小图形；下面五项单独改，auto = 跟着风格
      select('decor', '装饰风格', 'look', 'none', TALK_DECOR_OPTIONS.map(([value, label]) => ({ value, label }))),
      select('bgPattern', '背景花纹', 'look', 'auto', [{ value: 'auto', label: '跟随装饰风格' }, ...TALK_BG_PATTERNS.map((value) => ({ value, label: TALK_BG_PATTERN_NAMES[value] }))]),
      select('frameStyle', '人像框花纹', 'look', 'auto', [{ value: 'auto', label: '跟随装饰风格' }, ...TALK_FRAME_STYLES.map((value) => ({ value, label: TALK_FRAME_NAMES[value] }))]),
      select('gapStyle', '格子间隙的线', 'look', 'auto', [{ value: 'auto', label: '跟随装饰风格' }, ...TALK_GAP_STYLES.map((value) => ({ value, label: TALK_GAP_NAMES[value] }))]),
      select('freeStyle', '空白处的小图形', 'look', 'auto', [{ value: 'auto', label: '跟随装饰风格' }, ...TALK_FREE_STYLES.map((value) => ({ value, label: TALK_FREE_NAMES[value] }))]),
      select('borderStyle', '卡片边框', 'look', 'auto', [{ value: 'auto', label: '跟随装饰风格' }, ...TALK_BORDER_STYLES.map((value) => ({ value, label: TALK_BORDER_NAMES[value] }))]),
      select('labelStyle', '小标题样式', 'look', 'auto', [
        { value: 'auto', label: '跟随题材模板' },
        { value: 'line', label: '下划线' },
        { value: 'block', label: '实心方块（新闻 / 财经）' },
        { value: 'tag', label: '胶囊标签（美妆 / 穿搭 / 美食）' },
        { value: 'dot', label: '圆点 + 虚线（科普 / 数码）' }
      ]),
      toggle('subtitles', '字幕画在卡片的字幕格里', 'look', true),
      range('subScale', '字幕大小', 'look', 0.6, 1.6, 0.05, 1),
      toggle('ruled', '重点句下面画横格线', 'look', true),
      toggle('tint', '换版式时卡片底色交替', 'look', true),
      { ...range('trans', '换版式的过渡时长', 'anim', 0.2, 1.5, 0.05, 0.6), unit: '秒' },
      range('shadow', '卡片 / 人像投影', 'look', 0, 1, 0.01, 0.6),
      range('zoom', '人像推近（1 = 按人脸自动取景）', 'look', 0.5, 3, 0.05, 1),
      // 海报版（装饰风格「火花海报」）头带 / 脚带上的字；空着用默认
      text('posterTitle', '海报头带大字（火花海报；空 = SPARK!）', ''),
      text('posterBadge', '海报星章小字（火花海报；空 = ON AIR）', ''),
      text('posterFoot', '海报脚带字（火花海报；空 = KEEP TALKING）', ''),
      text('posterTags', '海报脚带小标签（逗号分开）', '')
    ]
  },
  // ---- 运动口播：主画面始终在画面里，靠遮罩 + 移动给重点词 / 句子 / 素材腾位置；30 种基础版式 + 20 种混合版式（splitMotionTalk.ts / motionTalkLayout.ts，对话工具 make_motion_talk 落地） ----
  {
    id: MOTION_TALK_ID,
    name: '运动口播',
    category: 'talk',
    durationFrames: 300,
    params: [
      { ...text('plan', '每一段用哪个版式、放什么、字幕（对话里的工具写入）', ''), hidden: true },
      // 模板 = 一个题材的现成搭配（样式 + 优先轮的版式 + 移动节奏 + 进场方式）；样式 = 一整套视觉（配色 / 字体 / 背景装饰 / 窗口边框 / 底板 / 强调字 / 字幕 / 叠层）
      select('template', '模板（题材）', 'look', '', [{ value: '', label: '不用模板' }, ...MOTION_TALK_TEMPLATE_OPTIONS.map(([value, label]) => ({ value, label }))]),
      select('look', '样式', 'look', 'auto', [
        { value: 'auto', label: '跟随模板（没有模板 = 经典）' },
        { value: 'classic', label: '经典（只按配色画，无装饰）' },
        ...MOTION_TALK_LOOK_OPTIONS.map(([value, label]) => ({ value, label }))
      ]),
      select('layout', '没有方案时演示哪个版式', 'look', 'auto', MOTION_TALK_LAYOUT_OPTIONS.map(([value, label]) => ({ value, label }))),
      select('theme', '配色', 'look', 'auto', [{ value: 'auto', label: '跟随样式' }, ...MOTION_TALK_THEME_OPTIONS.map(([value, label]) => ({ value, label }))]),
      select('bg', '底', 'look', 'auto', [{ value: 'auto', label: '跟随模板（默认主题色 + 装饰）' }, ...MOTION_TALK_BG_OPTIONS.map(([value, label]) => ({ value, label }))]),
      range('decor', '背景装饰强度', 'look', 0, 1, 0.01, 1),
      toggle('filmFx', '样式的叠层（宽银幕黑边 / 暗角 / 颗粒 / 扫描线）', 'look', true),
      toggle('tone', '样式的画面色调（黑白 / 暖调 / 青橙 / 柔光）', 'look', true),
      select('font', '重点词 / 重点句字体', 'look', 'auto', [{ value: 'auto', label: '跟随样式' }, ...MOTION_TALK_FONT_OPTIONS.map(([value, label]) => ({ value, label }))]),
      toggle('subtitles', '字幕画在版式的字幕位置', 'look', true),
      select('subStyle', '字幕样式', 'look', 'auto', [{ value: 'auto', label: '跟随样式' }, ...MOTION_TALK_SUB_OPTIONS.map(([value, label]) => ({ value, label }))]),
      range('subScale', '字幕大小', 'look', 0.6, 1.6, 0.05, 1),
      range('border', '小窗描边粗细', 'look', 0, 1, 0.01, 0.6),
      select('borderColor', '小窗描边颜色', 'look', 'auto', [{ value: 'auto', label: '跟随样式' }, ...MOTION_TALK_BORDER_OPTIONS.map(([value, label]) => ({ value, label }))]),
      range('round', '圆角大小', 'look', 0, 2.5, 0.05, 1),
      range('shadow', '小窗 / 素材投影', 'look', 0, 1, 0.01, 0.6),
      toggle('divider', '分屏交界画强调色分隔线', 'look', true),
      range('zoom', '主画面推近（1 = 按人脸自动取景）', 'look', 0.5, 3, 0.05, 1),
      { ...range('trans', '换版式的过渡时长', 'anim', 0.2, 1.5, 0.05, 0.55), unit: '秒' },
      select('ease', '主画面移动的节奏', 'anim', 'auto', [{ value: 'auto', label: '跟随模板（默认平滑）' }, ...MOTION_TALK_EASE_OPTIONS.map(([value, label]) => ({ value, label }))]),
      select('reveal', '内容进场', 'anim', 'auto', [{ value: 'auto', label: '跟随模板（默认遮罩擦出）' }, ...MOTION_TALK_REVEAL_OPTIONS.map(([value, label]) => ({ value, label }))]),
      toggle('push', '铺满的素材慢慢推近', 'anim', true)
    ]
  },
  // ---- 细节展示口播：说到细节词就弹出对应素材的遮罩小窗（躲开人脸），连说几个就是一组，按编排依次顶开 / 传送带 / 环绕 / 散落 / 推移入场 / 主画面遮罩拼底；穿搭类一块大位置放全身（splitDetailShow.ts / detailShowLayout.ts，对话工具 make_detail_show 落地） ----
  {
    id: DETAIL_SHOW_ID,
    name: '细节展示口播',
    category: 'talk',
    durationFrames: 300,
    params: [
      { ...text('plan', '每个细节什么时候出、放哪个素材、每组用哪种编排（对话里的工具写入）', ''), hidden: true },
      select('template', '题材模板', 'look', '', [{ value: '', label: '不用模板' }, ...DS_TEMPLATE_OPTIONS.map(([value, label]) => ({ value, label }))]),
      select('look', '样式', 'look', 'auto', [
        { value: 'auto', label: '跟随模板（没有模板 = 经典）' },
        { value: 'classic', label: '经典（只按配色画，无装饰）' },
        ...MOTION_TALK_LOOK_OPTIONS.map(([value, label]) => ({ value, label }))
      ]),
      select('arr', '没有方案时演示哪种编排', 'look', 'auto', DETAIL_SHOW_ARR_OPTIONS.map(([value, label]) => ({ value, label }))),
      select('board', '没有模板时演示哪一类', 'look', 'detail', [
        { value: 'detail', label: '细节叠窗（美妆类）' },
        { value: 'outfit', label: '全身展示（穿搭类）' }
      ]),
      select('theme', '配色', 'look', 'auto', [{ value: 'auto', label: '跟随模板 / 样式' }, ...MOTION_TALK_THEME_OPTIONS.map(([value, label]) => ({ value, label }))]),
      select('bg', '主画面让开后露出来的底', 'look', 'auto', [{ value: 'auto', label: '跟随模板（默认主题色 + 装饰）' }, ...DETAIL_SHOW_BG_OPTIONS.map(([value, label]) => ({ value, label }))]),
      range('decor', '背景装饰强度', 'look', 0, 1, 0.01, 1),
      toggle('labels', '小窗带细节词标签（口红 / 外套 / 价格）', 'look', true),
      toggle('lines', '指示线（侧边小窗连到对应部位）', 'look', true),
      range('size', '小窗大小', 'look', 0.6, 1.5, 0.05, 1),
      range('border', '小窗描边粗细', 'look', 0, 1, 0.01, 0.6),
      select('borderColor', '小窗描边颜色', 'look', 'auto', [{ value: 'auto', label: '跟随样式' }, ...DETAIL_SHOW_BORDER_OPTIONS.map(([value, label]) => ({ value, label }))]),
      range('round', '圆角大小', 'look', 0, 2.5, 0.05, 1),
      range('shadow', '小窗投影', 'look', 0, 1, 0.01, 0.6),
      range('zoom', '主画面窗口里推近（1 = 按人脸自动取景）', 'look', 0.5, 3, 0.05, 1),
      toggle('filmFx', '样式的叠层（暗角 / 颗粒 / 扫描线）', 'look', true),
      toggle('tone', '样式的画面色调（黑白 / 暖调 / 青橙 / 柔光）', 'look', true),
      { ...range('trans', '主画面让位 / 小窗挪动的时长', 'anim', 0.2, 1.2, 0.05, 0.5), unit: '秒' },
      toggle('float', '散落 / 环绕的小窗轻轻漂浮', 'anim', true),
      toggle('push', '小窗里的素材慢慢推近', 'anim', true)
    ]
  },
  // ---- 电脑窗口：整个画面是背景，中间一个仿电脑窗口（标题栏 + 最小化 / 最大化 / 关闭 → 画面框放剪辑画面 → 字幕行 → 频道行），40 套模板，任意画幅 / 画面框比例（splitPcWindow.ts / pcWindowLayout.ts，对话工具 make_pc_window 落地） ----
  {
    id: PC_WINDOW_ID,
    name: '电脑窗口',
    category: 'talk',
    durationFrames: 300,
    params: [
      { ...text('plan', '字幕（对话里的工具写入）', ''), hidden: true },
      select('template', '模板', 'look', PC_DEFAULT_TEMPLATE, PC_TEMPLATE_OPTIONS.map(([value, label]) => ({ value, label }))),
      select('aspect', '画面框比例', 'look', 'auto', PC_ASPECT_OPTIONS.map(([value, label]) => ({ value, label }))),
      text('channel', '频道名称', '我的频道'),
      text('title', '视频标题（频道行 / 画面左上角）', ''),
      text('winTitle', '标题栏文字（不写 = 跟随模板）', ''),
      { ...image('avatar', '频道头像（不选 = 默认卡通头像）'), material: false },
      toggle('verified', '名字后面的认证标', 'look', true),
      toggle('showChannel', '显示频道行', 'look', true),
      toggle('subtitles', '显示字幕行', 'look', true),
      text('subText', '没有字幕时字幕行写的字（**字** 强调）', ''),
      range('subScale', '字幕大小', 'look', 0.6, 1.5, 0.05, 1),
      select('font', '字幕字体', 'look', 'auto', PC_FONT_OPTIONS.map(([value, label]) => ({ value, label }))),
      select('bg', '背景', 'look', 'auto', PC_BG_OPTIONS.map(([value, label]) => ({ value, label }))),
      range('scale', '窗口大小', 'look', 0.5, 1, 0.01, 1),
      range('offsetY', '窗口上下位置', 'look', -0.3, 0.3, 0.01, 0),
      range('chrome', '边框 / 字号粗细', 'look', 0.6, 1.6, 0.05, 1),
      range('shadow', '窗口投影', 'look', 0, 1, 0.01, 0.6),
      range('zoom', '画面推近（1 = 不推近）', 'look', 1, 3, 0.05, 1),
      toggle('decor', '模板装饰（角上的小图形、字幕条两头的图形）', 'look', true),
      select('enter', '开场动画', 'anim', 'pop', PC_ENTER_OPTIONS.map(([value, label]) => ({ value, label }))),
      select('exit', '结尾动画', 'anim', 'none', PC_EXIT_OPTIONS.map(([value, label]) => ({ value, label }))),
      select('subAnim', '字幕换句动画', 'anim', 'auto', PC_SUB_ANIM_OPTIONS.map(([value, label]) => ({ value, label }))),
      toggle('ambient', '常驻小动画（星星闪、声波跳、叶子摆、扫光）', 'anim', true)
    ]
  },
  {
    id: 'fx-split-strip-slide',
    name: '多轨条格滑入',
    category: 'motion',
    durationFrames: 150,
    params: [
      select('timingMode', '时间来源', 'anim', 'fixed', [
        { value: 'fixed', label: '固定时长（默认，按下面的秒数/比例走）' },
        { value: 'beats', label: '跟随音频卡点（整段动画卡在播放头所在的两拍之间）' }
      ]),
      text('audioTrackId', '音频轨（在下方下拉选择）', ''),
      select('axis', '切分方向', 'look', 'v', [
        { value: 'v', label: '竖分成竖条' },
        { value: 'h', label: '横分成横条' }
      ]),
      range('count', '格数（0=按轨道数）', 'look', 0, 24, 1, 0),
      select('direction', '滑入方向', 'look', 'alternate', [
        { value: 'alternate', label: '交替（一上一下）' },
        { value: 'up', label: '统一从上滑入' },
        { value: 'down', label: '统一从下滑入' }
      ]),
      select('order', '顺序', 'look', 'ltr', [
        { value: 'ltr', label: '从左到右（或从上到下）' },
        { value: 'rtl', label: '从右到左（或从下到上）' },
        { value: 'center', label: '由中间向两侧' },
        { value: 'edges', label: '由两侧向中间' }
      ]),
      select('ease', '插值算法', 'look', 'easeOut', EASE_OPTIONS),
      range('distance', '滑入距离（倍数）', 'look', 0.1, 3, 0.05, 1),
      select('fit', '适配', 'look', 'cover', SPLIT_FIT),
      { ...range('inSec', '入场时长', 'look', 0.05, 4, 0.05, 0.6), unit: '秒' },
      { ...range('stagger', '每条错开', 'look', 0, 2, 0.05, 0.1), unit: '秒' },
      toggle('seam', '显示格子缝隙线', 'look', false),
      color('seamColor', '缝隙颜色', '#ffffff'),
      range('seamWidth', '缝隙宽度', 'look', 0.5, 6, 0.5, 1.5),
      color('bgColor', '背景色', '#000000'),
      range('bgOpacity', '背景不透明度（0=透出下层）', 'look', 0, 1, 0.01, 0)
    ]
  },
  {
    id: 'fx-split-cursor-click',
    name: '鼠标点击放大',
    category: 'motion',
    durationFrames: 300,
    params: [
      select('timingMode', '时间来源', 'anim', 'fixed', [
        { value: 'fixed', label: '固定时长（默认，按下面的秒数/比例走）' },
        { value: 'beats', label: '跟随音频卡点（整段动画卡在播放头所在的两拍之间）' }
      ]),
      text('audioTrackId', '音频轨（在下方下拉选择）', ''),
      range('cols', '网格列数（0=自动）', 'look', 0, 8, 1, 0),
      range('gap', '网格间距（画面比）', 'look', 0, 0.06, 0.002, 0.012),
      range('areaW', '网格区宽度（画面比）', 'look', 0.2, 1, 0.01, 1),
      range('areaY', '网格区距顶（画面比）', 'look', 0, 0.8, 0.005, 0),
      range('areaH', '网格区高度（画面比）', 'look', 0.15, 1, 0.01, 1),
      range('radius', '卡片圆角', 'look', 0, 0.4, 0.005, 0.03),
      select('aspectMode', '卡片比例', 'look', 'auto', [
        { value: 'auto', label: '跟随素材原比例' },
        { value: 'mixed', label: '混合比例（每张不同）' },
        { value: '1', label: '1:1 方形' },
        { value: '1.3333333333', label: '4:3 横向' },
        { value: '0.75', label: '3:4 竖向' },
        { value: '1.7777777778', label: '16:9 横向' },
        { value: '0.5625', label: '9:16 竖向' },
        { value: '1.5', label: '3:2 横向' },
        { value: '0.6666666667', label: '2:3 竖向' },
        { value: 'custom', label: '自定义（用下面的比例）' }
      ]),
      range('aspectRatio', '自定义比例（宽÷高）', 'look', 0.2, 5, 0.01, 1.33),
      select('titleMode', '标题位置', 'text', 'off', [
        { value: 'off', label: '不显示' },
        { value: 'below', label: '卡片下方（格子内单独留位）' },
        { value: 'inside', label: '卡片内' }
      ]),
      text('titleText', '标题文字（按顺序用 | 分隔，- 跳过）', ''),
      range('titleSize', '标题字号（画面比）', 'text', 0.01, 0.2, 0.002, 0.04),
      colorIn('text', 'titleColor', '标题颜色', '#ffffff'),
      range('titleGlow', '标题发光', 'text', 0, 1.5, 0.01, 0.35),
      range('titleStroke', '标题描边', 'text', 0, 12, 0.5, 0),
      colorIn('text', 'titleStrokeColor', '标题描边色', '#000000'),
      colorIn('text', 'titleBg', '标题底色', '#000000'),
      range('titleBgOpacity', '标题底色不透明度（0=无底）', 'text', 0, 1, 0.01, 0),
      range('titleGap', '标题与卡片间距（画面比）', 'text', 0, 0.06, 0.002, 0.01),
      select('fit', '素材适配', 'look', 'cover', SPLIT_FIT),
      range('strokeW', '卡片描边', 'look', 0, 16, 0.5, 0),
      color('strokeColor', '描边颜色', '#ffffff'),
      range('shadowBlur', '阴影模糊', 'look', 0, 60, 1, 14),
      range('shadowAlpha', '阴影不透明度', 'look', 0, 1, 0.01, 0.35),
      color('shadowColor', '阴影颜色', '#000000'),
      range('pick', '点击放大的素材（按轨道顺序，1=最底层）', 'look', 1, 16, 1, 1),
      select('cursorFrom', '光标起点', 'look', 'br', [
        { value: 'br', label: '右下角' },
        { value: 'bl', label: '左下角' },
        { value: 'tr', label: '右上角' },
        { value: 'tl', label: '左上角' }
      ]),
      { ...range('gridHold', '先展示卡片（停留）', 'anim', 0, 5, 0.05, 0.8), unit: '秒' },
      { ...range('gridInSec', '卡片入场用时', 'anim', 0, 2, 0.05, 0.35), unit: '秒' },
      range('gridStagger', '卡片入场错开', 'look', 0, 1, 0.01, 0.4),
      select('moveEase', '光标进入插值', 'look', 'easeOut', EASE_OPTIONS),
      { ...range('moveSec', '光标移动用时', 'anim', 0.1, 3, 0.05, 0.5), unit: '秒' },
      { ...range('pressSec', '点击按下用时', 'anim', 0.05, 1, 0.01, 0.15), unit: '秒' },
      { ...range('zoomSec', '放大到全屏用时', 'anim', 0.1, 3, 0.05, 0.6), unit: '秒' },
      select('zoomEase', '放大插值', 'look', 'easeInOut', EASE_OPTIONS),
      select('bigFit', '放大后的适配', 'look', 'contain', [
        { value: 'contain', label: '跟随素材（正常全屏显示）' },
        { value: 'cover', label: '铺满画面' }
      ]),
      range('clickScale', '点击瞬间弹一下（倍数）', 'look', 1, 1.6, 0.01, 1.08),
      range('dim', '放大过程中压暗其他', 'look', 0, 1, 0.01, 0.45),
      color('dimColor', '压暗颜色', '#000000'),
      range('cursorSize', '光标大小（画面比）', 'look', 0.01, 0.4, 0.002, 0.07),
      color('cursorColor', '光标颜色', '#ffffff'),
      range('cursorGlow', '光标发光', 'look', 0, 1.5, 0.01, 0.35),
      range('pulse', '点击波纹', 'look', 0, 1.5, 0.01, 0.7),
      range('pulseSize', '波纹最大半径（画面比）', 'look', 0.02, 0.4, 0.005, 0.1),
      { ...range('pulseSec', '波纹时长', 'anim', 0.1, 1.5, 0.05, 0.5), unit: '秒' },
      select('phaseMode', '三段时长分配', 'anim', 'ratio', [
        { value: 'ratio', label: '按比例（占效果总时长）' },
        { value: 'seconds', label: '按秒数' }
      ]),
      range('inRatio', '淡入占比', 'anim', 0, 0.9, 0.01, 0.1),
      { ...range('inSec', '淡入秒数（按秒数时用）', 'anim', 0.1, 5, 0.05, 0.35), unit: '秒' },
      { ...range('delay', '延迟', 'anim', 0, 3, 0.05, 0), unit: '秒' },
      // 只有淡入：这个效果停在「点中的那张放大到全屏」收尾，没有出场段（原来挂着的「出场插值」哪儿都不读）
      select('easeIn', '入场插值', 'look', 'easeOut', EASE_OPTIONS)
    ]
  },
  {
    id: 'fx-split-doc-stack',
    name: '多轨资料叠加',
    category: 'motion',
    durationFrames: 180,
    params: [
      // 时间来源：固定时长 / 跟随音频卡点（和「多轨抽卡展示」同一套时间表）
      select('timingMode', '时间来源', 'anim', 'fixed', [
        { value: 'fixed', label: '固定时长（默认，按下面的秒数一段段走）' },
        { value: 'beats', label: '跟随音频卡点（每段从拍点开始，展示到下一个拍点）' }
      ]),
      text('audioTrackId', '音频轨（在下方下拉选择）', ''),
      // 节奏
      { ...range('inSec', '入场用时（从画面下方一起升起）', 'anim', 0.1, 2, 0.05, 0.55), unit: '秒' },
      { ...range('inStagger', '逐张错开（0=一起入场）', 'anim', 0, 0.6, 0.01, 0), unit: '秒' },
      { ...range('holdSec', '每张展示时长（统一值）', 'anim', 0.15, 8, 0.05, 0.9), unit: '秒' },
      textIn('anim', 'holdList', '每张展示时长（秒，用 | 分隔；留空用上面的统一值）', ''),
      { ...range('slideSec', '滑出用时', 'anim', 0.1, 1.5, 0.05, 0.45), unit: '秒' },
      toggle('fitDuration', '超出片段时长时自动压缩（跟随卡点时不压缩）', 'anim', true),
      select('afterMode', '全部展示完后', 'anim', 'keep', [
        { value: 'keep', label: '保留最后一张和标题（默认）' },
        { value: 'clear', label: '淡出，只剩主画面' }
      ]),
      // 底层 a-roll + 叠放排版
      select('bottomMode', '最底层素材', 'look', 'normal', [
        { value: 'normal', label: '正常显示（a-roll，不叠卡，默认）' },
        { value: 'all', label: '也叠成一张卡' }
      ]),
      select('baseFit', 'a-roll 填充', 'look', 'cover', [
        { value: 'cover', label: '铺满画面' },
        { value: 'contain', label: '完整显示' }
      ]),
      range('cardW', '卡片宽度（画面比）', 'look', 0.25, 0.95, 0.01, 0.62),
      select('aspectMode', '卡片比例', 'look', 'auto', [
        { value: 'auto', label: '跟随素材（推荐）' },
        { value: '1.7778', label: '16:9' },
        { value: '1.3333', label: '4:3' },
        { value: '1', label: '1:1' },
        { value: '0.75', label: '3:4 竖版' },
        { value: '0.5625', label: '9:16 竖版' },
        { value: 'custom', label: '自定义（用下面的比例）' }
      ]),
      range('aspectRatio', '自定义比例（宽÷高）', 'look', 0.4, 3, 0.01, 1.33),
      range('bottomY', '整摞底部位置（画面比，越大越靠下）', 'look', 0.2, 1.2, 0.01, 0.93),
      range('step', '每层阶梯露头高度', 'look', 0.005, 0.14, 0.005, 0.05),
      range('depthScale', '纵深逐层缩小', 'look', 0, 0.2, 0.005, 0.028),
      range('tilt', '倾斜角', 'look', -14, 14, 0.1, 1.6),
      range('xJitter', '横向错位', 'look', -0.1, 0.1, 0.005, 0.012),
      range('enterDist', '下方外进入距离（画面比）', 'look', 0.1, 1.5, 0.05, 0.9),
      select('exitDir', '滑出方向', 'look', 'left', [
        { value: 'left', label: '向左滑出（默认）' },
        { value: 'right', label: '向右滑出' }
      ]),
      range('exitDist', '滑出距离（画面比）', 'look', 0.5, 1.9, 0.05, 1.15),
      toggle('exitFade', '滑出时同时淡出', 'look', false),
      range('radius', '圆角', 'look', 0, 0.2, 0.005, 0.035),
      select('fit', '素材填充', 'look', 'cover', [
        { value: 'cover', label: '铺满（可能裁边）' },
        { value: 'contain', label: '完整显示（可能留边）' }
      ]),
      range('strokeW', '描边宽度', 'look', 0, 8, 0.5, 0),
      color('strokeColor', '描边颜色', '#ffffff'),
      range('shadowBlur', '阴影模糊', 'look', 0, 60, 1, 24),
      range('shadowAlpha', '阴影浓度', 'look', 0, 1, 0.01, 0.42),
      color('shadowColor', '阴影颜色', '#000000'),
      color('bgColor', '空白处颜色', '#000000'),
      range('bgOpacity', '空白处不透明度（0=透出下层）', 'look', 0, 1, 0.01, 0),
      // 上方标题
      select('titleMode', '上方标题', 'look', 'perCard', [
        { value: 'perCard', label: '跟随每张素材（默认用素材名）' },
        { value: 'fixed', label: '固定一条' },
        { value: 'off', label: '不显示' }
      ]),
      textIn('look', 'titleText', '标题文字（多条用 | 或换行分隔，按素材顺序）', ''),
      range('titleSize', '标题字号（画面比）', 'look', 0.02, 0.25, 0.005, 0.05),
      select('titlePos', '标题位置', 'look', 'above', [
        { value: 'above', label: '整摞上方（默认）' },
        { value: 'inside', label: '卡片内顶部' }
      ]),
      range('titleGap', '标题与卡片间距', 'look', 0, 0.08, 0.005, 0.02),
      color('titleColor', '标题颜色', '#ffffff'),
      range('titleGlow', '标题光晕', 'look', 0, 1.5, 0.01, 0.35),
      range('titleStroke', '标题描边', 'look', 0, 12, 0.5, 0),
      color('titleStrokeColor', '标题描边颜色', '#000000'),
      color('titleBg', '标题底色', '#000000'),
      range('titleBgOpacity', '标题底色不透明度', 'look', 0, 1, 0.01, 0)
    ]
  },
  {
    id: 'fx-split-pull-cards',
    name: '多轨抽卡展示',
    category: 'motion',
    durationFrames: 210,
    params: [
      // 时间来源：固定时长 / 跟随音频卡点
      select('timingMode', '时间来源', 'anim', 'fixed', [
        { value: 'fixed', label: '固定时长（默认，按下面的秒数一段段走）' },
        { value: 'beats', label: '跟随音频卡点（每段从拍点开始，展示到下一个拍点）' }
      ]),
      text('audioTrackId', '音频轨（在下方下拉选择）', ''),
      // 节奏：抽出 → 展示 → 回落，一段接一段到最后一层
      { ...range('pullSec', '抽出用时', 'anim', 0.15, 2, 0.05, 0.55), unit: '秒' },
      { ...range('holdSec', '每张展示时长（统一值）', 'anim', 0.15, 8, 0.05, 1.2), unit: '秒' },
      textIn('anim', 'holdList', '每张展示时长（秒，用 | 分隔；留空用上面的统一值）', ''),
      { ...range('dropSec', '回落用时', 'anim', 0.1, 1.5, 0.05, 0.4), unit: '秒' },
      toggle('fitDuration', '超出片段时长时自动压缩（跟随卡点时不压缩）', 'anim', true),
      select('order', '抽取顺序', 'anim', 'last', [
        { value: 'last', label: '从最下面那一层开始（默认）' },
        { value: 'first', label: '从最上面那一层开始' }
      ]),
      select('afterMode', '全部展示完后', 'anim', 'keep', [
        { value: 'keep', label: '保留展示框和一摞（默认）' },
        { value: 'clear', label: '淡出，只剩主画面' }
      ]),
      // 主画面（a-roll）：默认自动挑「带声音的那一层」，避免把口播那层也当成卡片
      select('baseMode', '主画面层', 'look', 'auto', [
        { value: 'auto', label: '自动（带声音的那层；找不到用最下层，默认）' },
        { value: 'index', label: '指定第几层（从下往上数）' }
      ]),
      range('baseIndex', '主画面是第几层', 'look', 1, 8, 1, 1),
      select('baseFit', '主画面填充', 'look', 'cover', [
        { value: 'cover', label: '铺满画面（默认，正常显示）' },
        { value: 'contain', label: '完整显示（可能留黑边）' }
      ]),
      // 展示比例预设 → 卡片尺寸 → 展示框由内部反算
      select('cardAspect', '展示比例预设', 'look', '1.7778', [
        { value: '1.7778', label: '16:9 横版（默认）' },
        { value: '1.3333', label: '4:3' },
        { value: '1', label: '1:1 方形' },
        { value: '0.75', label: '3:4 竖版' },
        { value: '0.5625', label: '9:16 竖版' },
        { value: 'custom', label: '自定义（用下面的比例）' }
      ]),
      range('cardRatio', '自定义比例（宽÷高）', 'look', 0.15, 6, 0.01, 1.7778),
      range('cardW', '卡片宽度（画面比）', 'look', 0.08, 1.3, 0.01, 0.5),
      range('frameY', '展示框底部位置（画面比）', 'look', 0, 1.2, 0.01, 0.95),
      range('posX', '整体横向偏移（可移出画面）', 'look', -0.9, 0.9, 0.01, 0),
      range('posY', '整体纵向偏移（可移出画面）', 'look', -0.9, 0.9, 0.01, 0),
      // 叠加的一摞（整齐阶梯：每层露出一样高的一条）
      range('peek', '每层露出高度（画面比）', 'look', 0.002, 0.12, 0.002, 0.03),
      range('tilt', '叠加倾斜角（0=整齐，可为每层加一点手放感）', 'look', -12, 12, 0.1, 0),
      range('xJitter', '叠加横向错位（0=对齐）', 'look', -0.08, 0.08, 0.002, 0),
      color('paperColor', '叠加纸背颜色（抽走那层露出的底色）', '#1b2430'),
      range('pad', '展示框与内容的边距（画面比）', 'look', 0, 0.25, 0.005, 0.025),
      range('radius', '圆角', 'look', 0, 0.2, 0.005, 0.03),
      select('fit', '素材在卡片里的缩放', 'look', 'cover', [
        { value: 'cover', label: '按素材比例缩放后裁剪填充（默认，不拉伸）' },
        { value: 'contain', label: '按素材比例完整显示（不裁剪，比例不同会留边）' }
      ]),
      range('panX', '裁剪位置·横向（cover 时用）', 'look', -0.5, 0.5, 0.01, 0),
      range('panY', '裁剪位置·纵向（cover 时用）', 'look', -0.5, 0.5, 0.01, 0),
      color('cardBg', '卡片底色（contain 时的留边颜色）', '#0b0f16'),
      range('cardBgOpacity', '卡片底色不透明度（0=透出下层）', 'look', 0, 1, 0.01, 1),
      color('frameBg', '框底色', '#0b0f16'),
      range('frameBgOpacity', '框底不透明度', 'look', 0, 1, 0.01, 0.28),
      color('frameBorder', '框边框颜色', '#7dd3fc'),
      range('frameBorderW', '框边框宽度', 'look', 0, 14, 0.5, 2),
      range('strokeW', '卡片描边', 'look', 0, 8, 0.5, 0),
      color('strokeColor', '卡片描边颜色', '#ffffff'),
      range('shadowBlur', '阴影模糊', 'look', 0, 60, 1, 26),
      range('shadowAlpha', '阴影浓度', 'look', 0, 1, 0.01, 0.45),
      color('shadowColor', '阴影颜色', '#000000'),
      // 展示画面左上角的标题 / 小标题
      textIn('look', 'titleText', '标题文字（按抽取顺序一行一条，用 | 或换行分隔；留空用素材名）', ''),
      textIn('look', 'subtitleText', '小标题文字（同样一行一条，可留空）', ''),
      select('titlePos', '标题位置', 'look', 'card', [
        { value: 'card', label: '展示画面左上角（默认）' },
        { value: 'top', label: '展示位置顶部（图片自动让出顶部）' }
      ]),
      range('titleSize', '标题字号（画面比）', 'look', 0.01, 0.2, 0.002, 0.042),
      range('subtitleSize', '小标题字号（画面比）', 'look', 0.008, 0.12, 0.002, 0.024),
      range('titlePad', '标题内边距', 'look', 0, 0.2, 0.005, 0.05),
      color('titleColor', '标题颜色', '#ffffff'),
      color('subtitleColor', '小标题颜色', '#cbd5e1'),
      range('titleBgOpacity', '标题底色不透明度', 'look', 0, 1, 0.01, 0.35),
      color('titleBg', '标题底色', '#000000'),
      range('titleGlow', '标题光晕', 'look', 0, 1.5, 0.01, 0.2),
      range('titleStroke', '标题描边', 'look', 0, 10, 0.5, 0),
      color('titleStrokeColor', '标题描边颜色', '#000000')
    ]
  },
  {
    id: 'fx-split-slide-cards',
    name: '多轨滑入卡片',
    category: 'motion',
    durationFrames: 150,
    params: [
      select('timingMode', '时间来源', 'anim', 'fixed', [
        { value: 'fixed', label: '固定时长（默认，按下面的秒数/比例走）' },
        { value: 'beats', label: '跟随音频卡点（整段动画卡在播放头所在的两拍之间）' }
      ]),
      text('audioTrackId', '音频轨（在下方下拉选择）', ''),
      select('layout', '铺排方式', 'look', 'random', [
        { value: 'random', label: '随机大小（不同尺寸拼贴，默认）' },
        { value: 'even', label: '尺寸接近（整齐）' },
        { value: 'grid', label: '等分网格（全部一样）' }
      ]),
      select('entryDir', '入场方向', 'look', 'alternate', [
        { value: 'alternate', label: '左右交替滑入' },
        { value: 'random', label: '随机左右' },
        { value: 'left', label: '全部从左滑入' },
        { value: 'right', label: '全部从右滑入' }
      ]),
      select('exitMode', '出场方向', 'look', 'back', [
        { value: 'back', label: '原路返回' },
        { value: 'forward', label: '向前推出' }
      ]),
      range('count', '卡片数（0=按图层数；可大于图层数，素材会重复）', 'look', 0, 40, 1, 0),
      range('areaW', '铺满区宽度（画面比）', 'look', 0.2, 1, 0.01, 1),
      range('areaY', '铺满区距顶（画面比）', 'look', 0, 0.8, 0.005, 0),
      range('areaH', '铺满区高度（画面比）', 'look', 0.15, 1, 0.01, 1),
      range('gap', '卡片间距（0=严丝合缝）', 'look', 0, 0.12, 0.005, 0),
      range('brickStagger', '砖墙错缝量（隔行偏移）', 'look', 0, 0.6, 0.01, 0.25),
      range('sizeVar', '格内再缩小（0=铺满）', 'look', 0, 0.5, 0.01, 0),
      select('aspectMode', '格子比例预设（决定行列）', 'look', 'mixed', [
        { value: 'auto', label: '跟随素材原比例' },
        { value: 'mixed', label: '混合比例（默认）' },
        { value: '1', label: '1:1 方形' },
        { value: '1.3333333333', label: '4:3 横向' },
        { value: '0.75', label: '3:4 竖向' },
        { value: '1.7777777778', label: '16:9 横向' },
        { value: '0.5625', label: '9:16 竖向' },
        { value: '1.5', label: '3:2 横向' },
        { value: '0.6666666667', label: '2:3 竖向' },
        { value: 'custom', label: '自定义（用下面的比例）' }
      ]),
      range('aspectRatio', '自定义比例（宽÷高）', 'look', 0.2, 5, 0.01, 1.33),
      range('radius', '卡片圆角', 'look', 0, 0.5, 0.005, 0.04),
      select('fit', '素材适配', 'look', 'cover', SPLIT_FIT),
      range('strokeW', '描边宽度', 'look', 0, 24, 0.5, 0),
      color('strokeColor', '描边颜色', '#ffffff'),
      range('shadowBlur', '阴影模糊', 'look', 0, 80, 1, 22),
      range('shadowX', '阴影水平偏移', 'look', -60, 60, 1, 0),
      range('shadowY', '阴影垂直偏移', 'look', -60, 60, 1, 10),
      color('shadowColor', '阴影颜色', '#000000'),
      range('shadowAlpha', '阴影不透明度', 'look', 0, 1, 0.01, 0.45),
      range('stagger', '逐张错开（占入场比例）', 'anim', 0, 1, 0.01, 0.35),
      select('phaseMode', '三段时长分配', 'anim', 'ratio', [
        { value: 'ratio', label: '按比例（占效果总时长）' },
        { value: 'seconds', label: '按秒数' }
      ]),
      range('inRatio', '入场占比', 'anim', 0, 0.9, 0.01, 0.3),
      range('outRatio', '出场占比', 'anim', 0, 0.9, 0.01, 0.25),
      { ...range('inSec', '入场秒数（按秒数时用）', 'anim', 0.1, 5, 0.05, 0.7), unit: '秒' },
      { ...range('outSec', '出场秒数（按秒数时用）', 'anim', 0.1, 5, 0.05, 0.6), unit: '秒' },
      { ...range('delay', '延迟', 'anim', 0, 3, 0.05, 0), unit: '秒' },
      select('easeIn', '入场插值', 'look', 'easeOut', EASE_OPTIONS),
      select('easeOut', '出场插值', 'look', 'easeIn', EASE_OPTIONS),
      select('holdAnim', '展示动画', 'look', 'none', [
        { value: 'none', label: '静止' },
        { value: 'updown', label: '漂浮·上下' },
        { value: 'leftright', label: '漂浮·左右' },
        { value: 'spin', label: '微微旋转' },
        { value: 'updown+spin', label: '上下 + 微微旋转' }
      ]),
      { ...range('floatSec', '漂浮周期', 'anim', 0.5, 12, 0.1, 4), unit: '秒' },
      range('floatAmp', '漂浮幅度（画面比）', 'anim', 0, 0.12, 0.002, 0.02),
      range('floatDeg', '旋转幅度', 'anim', 0, 12, 0.1, 2.5),
      toggle('shuffle', '展示时随机素材', 'look', true),
      { ...range('swapSec', '展示中换素材（0=不换）', 'anim', 0, 10, 0.5, 0), unit: '秒' },
      // 标题：卡片下方 / 卡片内
      select('titleMode', '标题位置', 'text', 'below', [
        { value: 'off', label: '不显示' },
        { value: 'below', label: '卡片下方' },
        { value: 'inside', label: '卡片内' }
      ]),
      text('titleText', '标题文字（按顺序用 | 分隔，- 跳过）', ''),
      range('titleSize', '标题字号（画面比）', 'text', 0.01, 0.2, 0.002, 0.045),
      colorIn('text', 'titleColor', '标题颜色', '#ffffff'),
      range('titleGlow', '标题发光', 'text', 0, 1.5, 0.01, 0.35),
      range('titleStroke', '标题描边', 'text', 0, 12, 0.5, 0),
      colorIn('text', 'titleStrokeColor', '标题描边色', '#000000'),
      colorIn('text', 'titleBg', '标题底色', '#000000'),
      range('titleBgOpacity', '标题底色不透明度（0=无底）', 'text', 0, 1, 0.01, 0),
      range('titleGap', '标题与卡片间距（画面比）', 'text', 0, 0.06, 0.002, 0.012)
    ]
  },
  {
    id: 'fx-split-page-flip',
    name: '多轨向下翻页',
    category: 'motion',
    durationFrames: 150,
    params: [
      select('dir', '翻页方向', 'look', 'down', [
        { value: 'down', label: '向下（上边固定，向下展开）' },
        { value: 'up', label: '向上（下边固定，向上展开）' },
        { value: 'right', label: '向右（左边固定，向右展开）' },
        { value: 'left', label: '向左（右边固定，向左展开）' }
      ]),
      select('mode', '翻页方式', 'look', 'squash', [
        { value: 'squash', label: '拉伸展开（先压到一半再拉回）' },
        { value: 'reveal', label: '揭示展开（不压缩，逐段露出）' },
        { value: 'fold', label: '对折展开（背面镜像 + 折痕）' }
      ]),
      range('from', '展开起点（0=从顶边开始展开）', 'look', 0, 0.95, 0.01, 0),
      {
        ...range('stagger', '每层错开（占翻页时长比例）', 'anim', 0, 2, 0.05, 0.35),
        unit: '倍'
      },
      { ...range('delay', '延迟', 'anim', 0, 3, 0.05, 0), unit: '秒' },
      { ...range('intro', '拉到顶用时（0=直接从顶边展开）', 'anim', 0, 1.5, 0.05, 0), unit: '秒' },
      { ...range('duration', '每层展开用时', 'anim', 0.1, 4, 0.05, 0.7), unit: '秒' },
      range('speedSplit', '前段轨道比例（用基础速度）', 'anim', 0, 1, 0.01, 0.4),
      range('fastSpeed', '后段速度倍数', 'anim', 0.25, 4, 0.05, 2),
      select('ease', '插值算法', 'look', 'easeOut', EASE_OPTIONS),
      select('fit', '素材适配', 'look', 'cover', SPLIT_FIT),
      range('crease', '折痕阴影', 'look', 0, 1, 0.01, 0.45),
      color('creaseColor', '折痕颜色', '#000000'),
      range('creaseW', '折痕宽度', 'look', 0, 60, 1, 10),
      range('backShade', '背面压暗', 'look', 0, 1, 0.01, 0.35),
      range('backBlur', '背面模糊', 'look', 0, 20, 0.5, 0),
      range('backBend', '背面透视压缩', 'look', 0, 1, 0.01, 0.35),
      range('edgeGlow', '翻动边高光', 'look', 0, 1.5, 0.01, 0.25),
      color('edgeColor', '高光颜色', '#ffffff'),
      color('bgColor', '空白处颜色', '#000000'),
      range('bgOpacity', '空白处不透明度（0=透出下层）', 'look', 0, 1, 0.01, 0)
    ]
  },
  {
    id: 'fx-magnifier',
    name: '放大镜',
    category: 'motion',
    durationFrames: 90,
    params: [
      select('style', '风格', 'look', 'plain', [
        { value: 'plain', label: '仅放大（默认，只有放大画面）' },
        { value: 'lens', label: '完整镜片（镜圈/阴影/玻璃/压暗/动画）' }
      ]),
      select('shape', '镜片形状', 'look', 'circle', [
        { value: 'circle', label: '圆形' },
        { value: 'rounded', label: '圆角方形' },
        { value: 'square', label: '方形' }
      ]),
      range('zoom', '放大倍数', 'look', 1.1, 8, 0.1, 2.2),
      range('size', '镜片大小（画面比）', 'look', 0.06, 1.2, 0.01, 0.32),
      range('x', '镜片水平位置（画面比）', 'transform', 0, 1, 0.005, 0.5),
      range('y', '镜片垂直位置（画面比）', 'transform', 0, 1, 0.005, 0.5),
      select('source', '放大来源', 'look', 'same', [
        { value: 'same', label: '镜片正下方（真放大镜）' },
        { value: 'custom', label: '指定另一处内容' }
      ]),
      range('srcX', '来源位置 X（画面比）', 'transform', 0, 1, 0.005, 0.5),
      range('srcY', '来源位置 Y（画面比）', 'transform', 0, 1, 0.005, 0.5),
      range('radius', '方形圆角', 'look', 0, 0.5, 0.005, 0.18),
      range('borderW', '镜片描边', 'look', 0, 30, 0.5, 6),
      color('borderColor', '描边颜色', '#ffffff'),
      range('glass', '玻璃高光', 'look', 0, 1.5, 0.01, 0.35),
      range('shadowBlur', '阴影模糊', 'look', 0, 80, 1, 26),
      range('shadowAlpha', '阴影不透明度', 'look', 0, 1, 0.01, 0.5),
      color('shadowColor', '阴影颜色', '#000000'),
      range('dim', '镜外压暗', 'look', 0, 1, 0.01, 0),
      color('dimColor', '压暗颜色', '#000000'),
      range('appearFrom', '出现时的大小（1=不缩放）', 'look', 0.05, 1, 0.01, 0.6),
      select('phaseMode', '三段时长分配', 'anim', 'ratio', [
        { value: 'ratio', label: '按比例（占效果总时长）' },
        { value: 'seconds', label: '按秒数' }
      ]),
      range('inRatio', '入场占比', 'anim', 0, 0.9, 0.01, 0.18),
      range('outRatio', '出场占比', 'anim', 0, 0.9, 0.01, 0.15),
      { ...range('inSec', '入场秒数（按秒数时用）', 'anim', 0.1, 5, 0.05, 0.5), unit: '秒' },
      { ...range('outSec', '出场秒数（按秒数时用）', 'anim', 0.1, 5, 0.05, 0.4), unit: '秒' },
      { ...range('delay', '延迟', 'anim', 0, 3, 0.05, 0), unit: '秒' },
      select('easeIn', '入场插值', 'look', 'easeOut', EASE_OPTIONS),
      select('easeOut', '出场插值', 'look', 'easeIn', EASE_OPTIONS),
      select('holdAnim', '展示动画', 'look', 'none', [
        { value: 'none', label: '静止' },
        { value: 'sweepX', label: '左右扫过' },
        { value: 'sweepY', label: '上下扫过' },
        { value: 'float', label: '漂浮' },
        { value: 'breathe', label: '呼吸放大' }
      ]),
      range('moveAmp', '移动幅度（画面比）', 'anim', 0, 0.5, 0.005, 0.18),
      { ...range('moveSec', '移动周期', 'anim', 0.5, 12, 0.1, 3.5), unit: '秒' },
      toggle('zoomLabel', '显示倍数标签', 'look', false),
      range('labelSize', '标签字号（画面比）', 'text', 0.01, 0.15, 0.002, 0.04),
      colorIn('text', 'labelColor', '标签颜色', '#ffffff'),
      // 装饰（默认关；仅放大风格下不显示）
      toggle('handle', '握把', 'look', false),
      range('handleLen', '握把长度（占镜片直径）', 'look', 0.1, 1.2, 0.01, 0.34),
      range('handleW', '握把粗细（占镜片直径）', 'look', 0.04, 0.4, 0.005, 0.12),
      range('handleAngle', '握把角度', 'look', 0, 360, 1, 45),
      color('handleColor', '握把颜色', '#334155'),
      toggle('crosshair', '十字准星', 'look', false),
      range('crossW', '准星线宽（占镜片直径）', 'look', 0.002, 0.05, 0.001, 0.012),
      color('crossColor', '准星颜色', '#ffffff'),
      toggle('ticks', '刻度环', 'look', false),
      range('tickCount', '刻度数量', 'look', 4, 72, 1, 24),
      range('tickLen', '刻度长度（占半径）', 'look', 0.02, 0.3, 0.005, 0.08),
      range('tickW', '刻度线宽（占镜片直径）', 'look', 0.002, 0.05, 0.001, 0.008),
      color('tickColor', '刻度颜色', '#ffffff')
    ].map(magnifierWhen)
  },
  {
    id: 'fx-speed',
    name: '变速',
    category: 'motion',
    durationFrames: 90,
    params: [
      select(
        'preset',
        '变速预设',
        'anim',
        'const2',
        SPEED_PRESETS.map((item) => ({ value: item.id, label: item.label }))
      ),
      // 范围常量在 speedCurve.ts：resolveSpeedCurve 按同一组数夹紧，滑块和实际生效的值不会对不上
      range('amount', '整体强度（1=用曲线原值）', 'anim', SPEED_AMOUNT_MIN, SPEED_AMOUNT_MAX, 0.01, 1),
      range('smooth', '曲线平滑（0=直线折线，1=圆滑曲线）', 'anim', 0, 1, 0.01, 0.7),
      textIn(
        'anim',
        'curve',
        `自定义曲线（JSON：[[t,v],…]，v 为 ${SPEED_V_MIN}~${SPEED_V_MAX} 倍速，留空=用预设）`,
        ''
      ),
      select('audioMode', '变速段音频', 'look', 'mute', [
        { value: 'mute', label: '静音（默认，避免音画不同步）' },
        { value: 'keep', label: '保留原音频（按原速播放）' },
        { value: 'follow', label: '音频同步变速（语音一起快慢）' }
      ])
    ]
  },
  /**
   * 倒放。
   *
   * 和「变速」一样是纯**时间重定位**效果：不画任何像素，只改下层画面这一帧该取素材的第几帧
   * （见 composition-graph 的 speedWindowsAtFrame / getLayersAtFrame）。
   * 所以它没有 paint 分支，摆放语义、目标解析、和变速完全对等 —— 压住哪段画面就倒放那段。
   *
   * 为什么不做成「变速曲线的负值」：曲线的 v 被夹在 SPEED_V_MIN~SPEED_V_MAX（0.05~100，见 speedCurve.ts），
   * 放开下界会让积分式 `∫(v-1)dt` 的语义、素材边界夹取、以及 atempo 导出链全部要重新定义。
   * 独立成一个效果片段更简单，也和多数剪辑软件的做法一致。
   */
  {
    id: 'fx-reverse',
    name: '倒放',
    category: 'motion',
    durationFrames: 90,
    params: [
      // 和 composition-graph 里的夹紧同一份范围（REVERSE_RATE_*），默认 1 不变
      range('rate', '倒放速度（1=原速倒放）', 'anim', REVERSE_RATE_MIN, REVERSE_RATE_MAX, 0.01, 1),
      select('audioMode', '倒放段音频', 'look', 'mute', [
        // 没有 follow：音频没法实时反向播放（playbackRate 不接受负值），
        // 要倒放的声音得离线生成一段倒放素材再替换
        { value: 'mute', label: '静音（默认，音频无法实时倒放）' },
        { value: 'keep', label: '保留原音频（正向播，会明显不同步）' }
      ])
    ]
  },
  {
    id: 'fx-page-flip',
    name: '向下翻页',
    category: 'motion',
    durationFrames: 60,
    params: [
      select('dir', '翻页方向', 'look', 'down', [
        { value: 'down', label: '向下（上边固定，向下展开）' },
        { value: 'up', label: '向上（下边固定，向上展开）' },
        { value: 'right', label: '向右（左边固定，向右展开）' },
        { value: 'left', label: '向左（右边固定，向左展开）' }
      ]),
      select('mode', '翻页方式', 'look', 'squash', [
        { value: 'squash', label: '拉伸展开（先压到一半再拉回）' },
        { value: 'reveal', label: '揭示展开（不压缩，逐段露出）' },
        { value: 'fold', label: '对折展开（背面镜像 + 折痕）' }
      ]),
      range('from', '展开起点（0=从顶边开始展开）', 'look', 0, 0.95, 0.01, 0),
      { ...range('delay', '延迟', 'anim', 0, 3, 0.05, 0), unit: '秒' },
      { ...range('intro', '拉到顶用时（0=直接从顶边展开）', 'anim', 0, 1.5, 0.05, 0), unit: '秒' },
      { ...range('duration', '展开用时', 'anim', 0.1, 4, 0.05, 0.7), unit: '秒' },
      select('ease', '插值算法', 'look', 'easeOut', EASE_OPTIONS),
      range('crease', '折痕阴影', 'look', 0, 1, 0.01, 0.45),
      color('creaseColor', '折痕颜色', '#000000'),
      range('creaseW', '折痕宽度', 'look', 0, 60, 1, 10),
      // 背面只在「对折展开」时画（参数体检 12-01）
      { ...range('backShade', '背面压暗', 'look', 0, 1, 0.01, 0.35), when: [{ key: 'mode', is: ['fold'] }] },
      { ...range('backBlur', '背面模糊', 'look', 0, 20, 0.5, 0), when: [{ key: 'mode', is: ['fold'] }] },
      { ...range('backBend', '背面透视压缩', 'look', 0, 1, 0.01, 0.35), when: [{ key: 'mode', is: ['fold'] }] },
      range('edgeGlow', '翻动边高光', 'look', 0, 1.5, 0.01, 0.25),
      color('edgeColor', '高光颜色', '#ffffff'),
      color('bgColor', '空白处颜色', '#000000'),
      range('bgOpacity', '空白处不透明度（0=透出下层）', 'look', 0, 1, 0.01, 0)
    ]
  },
  {
    id: 'fx-strip-slide',
    name: '条格错位滑入',
    category: 'motion',
    durationFrames: 150,
    params: [
      range('count', '格数', 'look', 2, 24, 1, 5),
      select('axis', '切分方向', 'look', 'v', [
        { value: 'v', label: '竖分成竖条' },
        { value: 'h', label: '横分成横条' }
      ]),
      select('direction', '滑入方式', 'look', 'alternate', [
        { value: 'alternate', label: '交替（一上一下）' },
        { value: 'up', label: '统一从起始边（上／左）' },
        { value: 'down', label: '统一从另一侧（下／右）' },
        { value: 'wave', label: '波浪（起伏错开）' },
        { value: 'random', label: '随机方向（固定随机）' }
      ]),
      toggle('sync', '同步滑入（关掉才逐格错开）', 'look', false),
      select('order', '顺序', 'look', 'ltr', [
        { value: 'ltr', label: '从左到右（或从上到下）' },
        { value: 'rtl', label: '从右到左（或从下到上）' },
        { value: 'center', label: '由中间向两侧' },
        { value: 'edges', label: '由两侧向中间' }
      ]),
      select('ease', '插值算法', 'look', 'easeOut', EASE_OPTIONS),
      range('distance', '滑入距离（倍数）', 'look', 0.1, 3, 0.05, 1),
      { ...range('duration', '每格时长', 'look', 0.1, 3, 0.05, 0.6), unit: '秒' },
      { ...range('stagger', '逐格错开', 'look', 0, 1, 0.01, 0.08), unit: '秒' },
      { ...range('delay', '延迟', 'look', 0, 3, 0.05, 0), unit: '秒' },
      toggle('seam', '显示格子缝隙线', 'look', false),
      color('seamColor', '缝隙颜色', '#ffffff'),
      range('seamWidth', '缝隙宽度', 'look', 0.5, 6, 0.5, 1.5),
      color('bgColor', '背景色', '#000000'),
      range('bgOpacity', '背景不透明度（0=透出下层）', 'look', 0, 1, 0.01, 0)
    ]
  },
  {
    id: 'fx-brush-matte',
    /**
     * 自定义抠像：在预览里点一下 / 框选 / 画前景背景笔，或者一键识别人脸。
     * 智能方式用 SAM 2.1（神经网络分割，认的是「物体」）：点一下脸就能抠出整个人，结果存进 smartMask；
     * 「跟踪主体」逐帧重新分割（视频记忆传播，和 AE Roto 笔刷 / 达芬奇魔术遮罩同一类方法），
     * 逐帧遮罩落在工程缓存（.kbroto），参数 roto 只记路径和提示签名（rotoCodec.ts）。
     * 没下载 SAM 模型时退回 OpenCV GrabCut + 平面跟踪（跟踪数据和平面跟踪同一套，见 fxTrack.ts）。
     * 笔迹 / 框 / 区域都是源画面归一化坐标、画在参考帧（refTime）上。
     */
    name: '自定义抠像（智能识别主体 · 逐帧跟踪）',
    category: 'key',
    durationFrames: 150,
    params: [
      select('mode', '抠像方式', 'look', 'smart', [
        { value: 'smart', label: '智能（SAM 2.1 识别主体，点一下 / 框一下）' },
        { value: 'brush', label: '画笔距离（不分析画面，最快）' }
      ]),
      { ...text('strokes', '前景笔迹（预览里绘制=保留）', '[]'), hidden: true },
      { ...text('bgStrokes', '背景笔迹（预览里绘制=擦除）', '[]'), hidden: true },
      { ...text('smartMask', '智能遮罩（参考帧上分割的结果）', ''), hidden: true },
      { ...text('roto', '逐帧遮罩（「跟踪主体」生成，存在工程缓存里）', ''), hidden: true },
      toggle('useBox', '启用框选（智能方式按框分割；画笔方式框外擦除）', 'look', false),
      range('boxX', '框选 左', 'transform', 0, 1, 0.01, 0.2),
      range('boxY', '框选 上', 'transform', 0, 1, 0.01, 0.1),
      range('boxW', '框选 宽', 'transform', 0.02, 1, 0.01, 0.6),
      range('boxH', '框选 高', 'transform', 0.02, 1, 0.01, 0.8),
      range('brush', '笔刷半径（画面比例）', 'look', 0.005, 0.15, 0.005, 0.03),
      range('contrast', '边界硬度（画笔方式）', 'look', 0.2, 12, 0.1, 3),
      range('soften', '羽化', 'look', 0, 1, 0.01, 0.5),
      range('choke', '边缘收缩 / 扩展（负=往里收、正=往外扩）', 'look', -1, 1, 0.05, 0),
      toggle('invert', '反选（挖掉选中的主体、留下其余）', 'look', false),
      toggle('follow', '跟随跟踪（跟踪过才生效）', 'look', true),
      select(
        'tracker',
        '跟踪方式',
        'look',
        'perspective',
        TRACKER_OPTIONS.map(([value, label]) => ({ value, label }))
      ),
      range('smooth', '跟踪平滑（前后各几帧）', 'look', 0, 12, 1, 0),
      toggle('show', '预览里显示跟踪框（导出不带）', 'look', true),
      ...trackDataParams()
    ]
  },
  {
    id: 'fx-matte-text',
    name: '抠像文字',
    category: 'style',
    durationFrames: 150,
    params: [
      text('text', '文字（\\n 换行）', '口播精剪辑'),
      select('mode', '方式', 'look', 'behind', [
        { value: 'behind', label: '文字在人物背后（推荐）' },
        { value: 'overlay', label: '文字叠在人物上（背景保留）' },
        { value: 'fill', label: '人物填充纯色+文字' },
        { value: 'replace', label: '人物只剩文字' }
      ]),
      range('size', '字号（画面比例）', 'look', 0.02, 0.3, 0.005, 0.06),
      select('font', '字体', 'look', 'sans', fontOptions()),
      range('weight', '字重', 'look', 100, 900, 100, 800),
      color('color', '文字颜色', '#ffffff'),
      { ...color('bgColor', '人物填充色（填充方式用）', '#111827'), when: [{ key: 'mode', is: ['fill'] }] },
      toggle('tile', '整屏平铺', 'look', true),
      range('spacing', '字距（相对字号）', 'look', 0, 0.6, 0.01, 0.04),
      range('angle', '倾斜', 'look', -90, 90, 1, 0),
      range('opacity', '文字不透明度', 'look', 0, 1, 0.01, 0.9),
      range('x', '水平中心', 'transform', 0, 1, 0.01, 0.5),
      range('y', '垂直中心', 'transform', 0, 1, 0.01, 0.5)
    ]
  },
  {
    id: 'fx-corner-warp',
    name: '网格变形',
    category: 'style',
    durationFrames: 150,
    params: [
      text('corners', '四角控制点（预览里拖拽）', ''),
      range('meshX', '网格细分（列）', 'look', 2, 32, 1, 12),
      range('meshY', '网格细分（行）', 'look', 2, 32, 1, 8),
      toggle('showGrid', '显示网格', 'look', true),
      color('gridColor', '网格颜色', '#38bdf8'),
      range('gridWidth', '网格线宽', 'look', 0.5, 8, 0.5, 1.5),
      color('bgColor', '背景色', '#000000'),
      range('bgOpacity', '背景不透明度（0=透出下层）', 'look', 0, 1, 0.01, 0)
    ]
  },
  {
    id: 'fx-mesh-warp',
    name: '扭曲畸变',
    category: 'style',
    durationFrames: 150,
    params: [
      select('mode', '变形方式', 'look', 'wave', [
        { value: 'wave', label: '横向波浪' },
        { value: 'waveX', label: '纵向波浪' },
        { value: 'ripple', label: '水波涟漪' },
        { value: 'bulge', label: '膨胀' },
        { value: 'pinch', label: '收缩' },
        { value: 'swirl', label: '漩涡' },
        { value: 'twist', label: '螺旋扭转' },
        { value: 'perspective', label: '透视（顶端收窄）' },
        { value: 'perspectiveY', label: '透视（左右收窄）' },
        { value: 'taperX', label: '横向梯形' },
        { value: 'taperY', label: '纵向梯形' },
        { value: 'bend', label: '弧形弯曲' },
        { value: 'noise', label: '噪波抖动' },
        { value: 'pulse', label: '呼吸缩放' },
        { value: 'mesh', label: '网格拖拽（预览里拖控制点）' },
        { value: 'custom', label: '自定义推挤（预览里拖动）' }
      ]),
      text('gridPoints', '网格控制点偏移（预览里拖拽生成）', ''),
      text('strokes', '推挤轨迹（在预览窗口拖动生成）', '[]'),
      range('gridX', '网格列数', 'look', 2, 32, 1, 10),
      range('gridY', '网格行数', 'look', 2, 32, 1, 7),
      range('amount', '变形强度', 'look', -1, 1, 0.01, 0.25),
      range('freq', '频率', 'look', 0.2, 6, 0.05, 1.4),
      range('radius', '作用半径', 'look', 0.05, 1.5, 0.01, 0.55),
      range('cx', '中心水平', 'transform', 0, 1, 0.01, 0.5),
      range('cy', '中心垂直', 'transform', 0, 1, 0.01, 0.5),
      range('speed', '动画速度', 'look', 0, 4, 0.05, 1),
      range('phase', '相位', 'look', 0, 1, 0.01, 0),
      toggle('showGrid', '显示网格', 'look', false),
      color('gridColor', '网格颜色', '#38bdf8'),
      range('gridWidth', '网格线宽', 'look', 0.5, 8, 0.5, 1.5),
      color('bgColor', '背景色', '#000000'),
      range('bgOpacity', '背景不透明度（0=透出下层）', 'look', 0, 1, 0.01, 0)
    ]
  },
  {
    id: 'fx-blend',
    name: '混合模式',
    category: 'style',
    durationFrames: 150,
    params: [
      select('mode', '混合模式', 'look', 'multiply', BLEND_MODES),
      range('opacity', '图层不透明度', 'look', 0, 1, 0.01, 1)
    ]
  },
  {
    id: 'fx-path-motion',
    name: '路径动画',
    category: 'motion',
    durationFrames: 180,
    params: [
      text('strokes', '路径（在预览窗口绘制）', '[]'),
      select('mode', '移动方式', 'look', 'once', [
        { value: 'once', label: '沿路径一次' },
        { value: 'pingpong', label: '往返' },
        { value: 'loop', label: '循环' }
      ]),
      select('align', '朝向', 'look', 'tangent', [
        { value: 'none', label: '不旋转' },
        { value: 'tangent', label: '切向跟随' },
        { value: 'tangent-rev', label: '反向切向' },
        { value: 'fixed', label: '固定方向' }
      ]),
      select('ease', '插值算法', 'look', 'linear', EASE_OPTIONS),
      range('angleOffset', '角度偏移', 'look', -180, 180, 1, 0),
      range('spin', '附加旋转', 'look', -720, 720, 1, 0),
      range('startAt', '起点位置', 'transform', 0, 1, 0.01, 0),
      range('endAt', '终点位置', 'transform', 0, 1, 0.01, 1),
      range('normalOffset', '法向偏移', 'transform', -1, 1, 0.01, 0),
      range('scaleFrom', '起始缩放', 'transform', 0.1, 3, 0.01, 1),
      range('scaleTo', '终点缩放', 'transform', 0.1, 3, 0.01, 1),
      { ...range('duration', '移动时长', 'look', 0.1, 10, 0.05, 1.6), unit: '秒' },
      { ...range('delay', '延迟', 'look', 0, 10, 0.05, 0), unit: '秒' },
      toggle('showPath', '显示路径', 'look', false),
      // 路径颜色 / 宽度要先打开「显示路径」，背景色要先给背景不透明度（参数体检 12-01）
      { ...color('pathColor', '路径颜色', '#38bdf8'), when: [{ key: 'showPath', is: [true] }] },
      { ...range('pathWidth', '路径宽度', 'look', 1, 30, 1, 4), when: [{ key: 'showPath', is: [true] }] },
      { ...color('bgColor', '背景色', '#000000'), when: [{ key: 'bgOpacity', not: [0] }] },
      range('bgOpacity', '背景不透明度（0=透出下层）', 'look', 0, 1, 0.01, 0)
    ]
  },
  {
    id: 'fx-text-path',
    name: '文字路径',
    category: 'style',
    durationFrames: 180,
    params: [
      text('strokes', '路径（在预览窗口绘制）', '[]'),
      text('text', '文字', '文字沿路径'),
      range('size', '字号（画面比例）', 'look', 0.02, 0.3, 0.005, 0.09),
      select('font', '字体', 'look', 'sans', fontOptions()),
      color('color', '文字颜色', '#ffffff'),
      range('strokeWidth', '描边宽度', 'look', 0, 20, 1, 0),
      // 细项只在对应设置下起作用（参数体检 12-01）：描边色要描边宽度；字距管「固定字距」排布和整段滑入 / 滚动 / 往返的长度；逐字错开只管逐字弹入
      { ...color('strokeColor', '描边颜色', '#111827'), when: [{ key: 'strokeWidth', not: [0] }] },
      select('layout', '排布', 'look', 'even', [
        { value: 'even', label: '沿路径均分' },
        { value: 'spaced', label: '固定字距' }
      ]),
      { ...range('letterSpacing', '字距（画面比例）', 'look', 0, 0.2, 0.005, 0.03), whenAny: [{ key: 'layout', is: ['spaced'] }, { key: 'anim', is: ['slide', 'loop', 'pingpong'] }] },
      select('align', '朝向', 'look', 'tangent', [
        { value: 'tangent', label: '沿路径旋转' },
        { value: 'upright', label: '保持直立' }
      ]),
      range('normalOffset', '法向偏移', 'transform', -0.5, 0.5, 0.005, 0),
      toggle('flip', '路径反向', 'look', false),
      select('anim', '动画', 'look', 'type', [
        { value: 'none', label: '直接显示' },
        { value: 'type', label: '逐字写出' },
        { value: 'bounce', label: '逐字弹入' },
        { value: 'fade', label: '整体淡入' },
        { value: 'slide', label: '整段沿路径滑入' },
        { value: 'loop', label: '整段沿路径循环滚动' },
        { value: 'pingpong', label: '整段沿路径往返' }
      ]),
      select('ease', '插值算法', 'look', 'linear', EASE_OPTIONS),
      { ...range('duration', '动画时长', 'look', 0.1, 10, 0.05, 1.6), unit: '秒' },
      { ...range('delay', '延迟', 'look', 0, 10, 0.05, 0), unit: '秒' },
      { ...range('stagger', '逐字错开', 'look', 0, 0.6, 0.01, 0.06), unit: '秒', when: [{ key: 'anim', is: ['bounce'] }] },
      toggle('showPath', '显示路径', 'look', false),
      { ...color('pathColor', '路径颜色', '#38bdf8'), when: [{ key: 'showPath', is: [true] }] },
      { ...range('pathWidth', '路径宽度', 'look', 1, 30, 1, 4), when: [{ key: 'showPath', is: [true] }] }
    ]
  },
  {
    id: 'fx-torn-paper',
    name: '撕纸描边',
    category: 'style',
    durationFrames: 150,
    params: [
      /**
       * 原来三个选项渲染时一个都不读（作用范围怎么选都一样）。纸张一直是矩形：
       * 「自动」按画面里实际有内容的范围裁纸（抠像素材就贴着人物的外框），「整幅矩形」不看透明边、按整幅素材做纸。
       * 「跟随素材轮廓」从来没实现过（和自动完全一样），去掉；存过这个值的工程按自动渲染，和原来一样。
       */
      select('silhouette', '作用范围', 'look', 'auto', [
        { value: 'auto', label: '自动（按画面里有内容的范围）' },
        { value: 'frame', label: '整幅矩形（不看抠像留下的透明边）' }
      ]),
      range('edge', '撕边深度', 'look', 0, 80, 1, 18),
      select('aspectMode', '纸张比例', 'look', 'visible', [
        { value: 'visible', label: '按可见内容（推荐）' },
        { value: 'asset', label: '按素材自身' },
        { value: 'custom', label: '自定义比例' },
        { value: 'canvas', label: '按预览画布' }
      ]),
      { ...range('customAspect', '自定义宽高比', 'look', 0.3, 3, 0.01, 0.75), when: [{ key: 'aspectMode', is: ['custom'] }] },
      toggle('inset', '按纸张大小收缩', 'look', true),
      range('paperScale', '纸张大小（占素材比例）', 'look', 0.2, 1, 0.01, 0.62),
      range('rough', '撕边粗糙度', 'look', 0, 1, 0.01, 0.6),
      range('cell', '撕边颗粒', 'look', 4, 160, 1, 34),
      range('border', '纸边宽度', 'look', 0, 80, 1, 12),
      color('paperColor', '纸张颜色', '#ffffff'),
      toggle('shadow', '投影', 'look', true),
      color('shadowColor', '投影颜色', '#000000'),
      range('shadowBlur', '投影模糊', 'look', 0, 80, 1, 18),
      range('shadowX', '投影偏移X', 'look', -80, 80, 1, 6),
      range('shadowY', '投影偏移Y', 'look', -80, 80, 1, 10),
      range('shadowOpacity', '投影不透明度', 'look', 0, 1, 0.01, 0.45)
    ]
  },
  {
    id: 'fx-image-mask',
    name: '图像遮罩',
    category: 'mask',
    durationFrames: 150,
    params: [
      image('img', '遮罩图（轨道上叠在这段画面上方的图片 / 视频）'),
      select('channel', '通道', 'look', 'alpha', [
        { value: 'alpha', label: '透明通道' },
        { value: 'luma', label: '亮度' },
        { value: 'red', label: '红色' }
      ]),
      select('fit', '适配', 'look', 'cover', [
        { value: 'cover', label: '铺满' },
        { value: 'contain', label: '完整' },
        { value: 'stretch', label: '拉伸' }
      ]),
      select('mode', '方式', 'look', 'reveal', [
        { value: 'reveal', label: '白/不透明处保留' },
        { value: 'hide', label: '白/不透明处挖空' }
      ]),
      range('feather', '羽化', 'look', 0, 80, 1, 0),
      toggle('invert', '反转', 'look', false)
    ]
  },
  {
    id: 'fx-mask-linear',
    name: '线性遮罩',
    category: 'mask',
    durationFrames: 150,
    params: [
      select('mode', '方式', 'look', 'reveal', [
        { value: 'reveal', label: '只留一侧' },
        { value: 'hide', label: '挖空一侧' }
      ]),
      // 「角度」就是这条遮罩的旋转 —— 原来只叫「角度」，在「范围」分组里很难被认出来是旋转
      range('angle', '旋转角度（分界线朝向）', 'transform', 0, 360, 1, 90),
      range('pos', '分界位置', 'transform', 0, 1, 0.01, 0.5),
      range('feather', '羽化', 'look', 0, 1, 0.01, 0.18),
      range('strength', '强度', 'look', 0, 1, 0.01, 1),
      toggle('invert', '反转', 'look', false),
      ...MASK_FRAY_PARAMS,
      ...MASK_EDGE_PARAMS,
    ]
  },
  {
    id: 'fx-mask-gradient',
    name: '渐变遮罩',
    category: 'mask',
    durationFrames: 150,
    params: [
      select('type', '渐变类型', 'look', 'mirror', [
        { value: 'mirror', label: '镜面（上下/左右对称）' },
        { value: 'radial', label: '径向' },
        { value: 'circle', label: '圆形' },
        { value: 'rect', label: '矩形' },
        { value: 'diamond', label: '菱形' },
        { value: 'angle', label: '角度（扇形）' }
      ]),
      select('mode', '方式', 'look', 'reveal', [
        { value: 'reveal', label: '只留渐变内' },
        { value: 'hide', label: '挖空渐变内' }
      ]),
      // 同 fx-mask-linear：这个「角度」是遮罩整体的旋转，镜面/角度两种类型下最明显
      range('angle', '旋转角度', 'transform', 0, 360, 1, 90),
      range('cx', '中心水平', 'transform', 0, 1, 0.01, 0.5),
      range('cy', '中心垂直', 'transform', 0, 1, 0.01, 0.5),
      range('size', '大小', 'transform', 0.05, 2, 0.01, 0.7),
      // 镜面类型是固定的两端透明、中间不透明（CPU 和 GL 都不读羽化）（参数体检 12-01）
      { ...range('feather', '羽化', 'look', 0, 1, 0.01, 0.35), when: [{ key: 'type', not: ['mirror'] }] },
      range('strength', '强度', 'look', 0, 1, 0.01, 1),
      toggle('invert', '反转', 'look', false),
      ...MASK_FRAY_PARAMS,
      ...MASK_EDGE_PARAMS,
    ]
  },
  {
    id: 'fx-split-diag-mask',
    name: '多层对角滑入',
    category: 'mask',
    durationFrames: 150,
    params: [
      select('timingMode', '时间来源', 'anim', 'fixed', [
        { value: 'fixed', label: '固定时长（默认，按下面的秒数/比例走）' },
        { value: 'beats', label: '跟随音频卡点（整段动画卡在播放头所在的两拍之间）' }
      ]),
      text('audioTrackId', '音频轨（在下方下拉选择）', ''),
      select('corner', '滑入角', 'look', 'cycle', [
        { value: 'cycle', label: '四角轮流（每层不同角）' },
        { value: 'tl', label: '左上' },
        { value: 'tr', label: '右上' },
        { value: 'bl', label: '左下' },
        { value: 'br', label: '右下' }
      ]),
      select('ease', '插值算法', 'look', 'easeOut', EASE_OPTIONS),
      range('distance', '起始距离（画面倍数）', 'look', 0, 2, 0.05, 1),
      select('fit', '适配', 'look', 'cover', SPLIT_FIT),
      { ...range('inSec', '入场时长', 'look', 0.05, 4, 0.05, 0.7), unit: '秒' },
      { ...range('stagger', '每条错开', 'look', 0, 2, 0.05, 0.14), unit: '秒' },
      toggle('seam', '显示对角接缝', 'look', false),
      color('seamColor', '接缝颜色', '#ffffff'),
      range('seamWidth', '接缝宽度', 'look', 1, 40, 1, 4),
      color('bgColor', '背景色', '#000000'),
      range('bgOpacity', '背景不透明度（0=透出下层）', 'look', 0, 1, 0.01, 0)
    ]
  },
  {
    id: 'fx-color',
    name: '基础调色（亮度对比 / 曲线）',
    category: 'color',
    durationFrames: 150,
    params: [
      // 原有五项：自动校色（auto_grade）写的就是这五个，含义和顺序都不能动
      range('brightness', '亮度', 'look', -0.6, 0.6, 0.01, 0),
      range('contrast', '对比度', 'look', 0.2, 2.4, 0.01, 1),
      range('saturation', '饱和度', 'look', 0, 2.4, 0.01, 1),
      range('gamma', '伽马（中间调）', 'look', 0.4, 2.4, 0.01, 1),
      range('temperature', '色温（冷 ← → 暖）', 'look', -0.4, 0.4, 0.01, 0),
      // 扩展项：默认全是恒等，不影响已有工程和自动校色。见 colorGrade.ts
      { ...range('exposure', '曝光', 'tone', -3, 3, 0.01, 0), unit: '档' },
      range('highlights', '高光', 'tone', -1, 1, 0.01, 0),
      range('shadows', '阴影', 'tone', -1, 1, 0.01, 0),
      range('whites', '白场', 'tone', -1, 1, 0.01, 0),
      range('blacks', '黑场', 'tone', -1, 1, 0.01, 0),
      range('tint', '色调（绿 ← → 品红）', 'hue', -1, 1, 0.01, 0),
      range('vibrance', '自然饱和度（保护肤色）', 'hue', -1, 1, 0.01, 0),
      ...CURVE_CHANNELS.flatMap((channel) =>
        CURVE_XS.map((x, index) =>
          range(
            curveKey(channel, index),
            `${CURVE_CHANNEL_LABEL[channel]} · 输入 ${Math.round(x * 100)}%`,
            'curve',
            0,
            1,
            0.005,
            x
          )
        )
      )
    ]
  },
  {
    id: 'fx-hue',
    name: '色相',
    category: 'color',
    durationFrames: 150,
    params: [range('hue', '色相', 'look', -180, 180, 1, 0), range('saturation', '饱和度', 'look', 0, 2, 0.01, 1)]
  },
  {
    id: 'fx-vignette',
    name: '暗角',
    category: 'color',
    durationFrames: 150,
    params: [
      range('amount', '强度', 'look', 0, 1, 0.01, 0.45),
      range('size', '范围', 'look', 0.15, 1, 0.01, 0.55),
      range('round', '圆度', 'look', 0.4, 2, 0.01, 1)
    ]
  },
  {
    id: 'fx-blur',
    name: '模糊',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '半径', 'look', 0, 24, 0.5, 4)]
  },
  {
    id: 'fx-sharpen',
    name: '锐化',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 2, 0.01, 0.55)]
  },
  {
    id: 'fx-mosaic',
    name: '马赛克',
    category: 'filter',
    durationFrames: 150,
    params: [range('size', '块大小', 'look', 2, 48, 1, 12)]
  },
  {
    id: 'fx-mirror',
    name: '镜像',
    category: 'filter',
    durationFrames: 150,
    params: [
      select('mode', '对镜', 'look', 'left-right', [
        { value: 'left-right', label: '左右对镜' },
        { value: 'right-left', label: '右左对镜' },
        { value: 'top-bottom', label: '上下对镜' },
        { value: 'bottom-top', label: '下上对镜' },
        { value: 'quad', label: '四角对镜' }
      ])
    ]
  },
  {
    id: 'fx-flipview',
    name: '翻转',
    category: 'filter',
    durationFrames: 150,
    params: [
      select('axis', '方向', 'look', 'h', [
        { value: 'h', label: '水平翻转' },
        { value: 'v', label: '垂直翻转' },
        { value: 'both', label: '水平+垂直' }
      ])
    ]
  },
  {
    id: 'fx-invert',
    name: '反相',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 1)]
  },
  {
    id: 'fx-round',
    name: '圆角',
    category: 'style',
    durationFrames: 150,
    params: [range('radius', '半径', 'look', 0, 0.5, 0.01, 0.12)]
  },
  {
    id: 'fx-stroke',
    name: '描边',
    category: 'style',
    durationFrames: 150,
    params: [color('color', '颜色', '#ffffff'), range('width', '宽度', 'look', 1, 24, 1, 4)]
  },
  {
    id: 'fx-shadow',
    name: '投影',
    category: 'style',
    durationFrames: 150,
    params: [
      color('color', '颜色', '#000000'),
      range('blur', '模糊', 'look', 0, 40, 1, 12),
      range('x', '水平', 'transform', -80, 80, 1, 8),
      range('y', '垂直', 'transform', -80, 80, 1, 10),
      range('opacity', '不透明度', 'look', 0, 1, 0.01, 0.55)
    ]
  },
  {
    id: 'fx-glow',
    name: '发光',
    category: 'style',
    durationFrames: 150,
    /**
     * 发光是两半合起来的一个效果：剪影外侧那一圈（对抠像 / 遮罩 / 画中画有效）
     * + 画面亮部的辉光（满屏素材上也看得见）。`threshold` 只管后半。
     * 原来只有前半，所以拖到一整条口播素材上时完全没有反应。
     */
    params: [
      color('color', '颜色', '#60a5fa'),
      range('size', '大小', 'look', 2, 48, 1, 16),
      range('threshold', '亮部阈值', 'look', 0.2, 0.98, 0.01, 0.58),
      range('opacity', '不透明度', 'look', 0, 1, 0.01, 0.7)
    ]
  },
  /**
   * 高光辉光族（fx-hl-*）。
   *
   * 两处参数口径和早期版本不同，是刻意改的：
   *
   * 1. **`threshold` 现在是绝对亮度**（0.3 = 亮度超过 30% 的地方开始发光）。
   *    原来它被当成「86 分位 → 99.7 分位之间的插值位置」，默认值 0.86 实际落在
   *    约 99.5 分位 —— 只有最亮的 0.5% 像素能出光，滑块推到最低也只能退到约 93 分位。
   *    面板上写着「亮度阈值」，但用户无论怎么调都做不到「亮度过半就发光」。
   *    下限也从 0.5 放到 0.2，柔光素材才有可用区间。
   * 2. **默认值以 fxGlare 里的实际兜底值为准**。两边原来是各写一套：面板说爱心
   *    `amount 0.85 / threshold 0.82 / size 22`，代码里跑的却是 `0.55 / 0.86 / 16`
   *    （时间轴这条路径不合并默认值，只传「用户改过的参数」）。于是「碰一下滑块
   *    效果就突然变了」。现在两边同源，并且强度整体上调 —— 原来 gate 被平方衰减，
   *    去掉之后同样的 amount 亮得多，所以默认值是按真实素材量过之后重定的
   *    （tmp-audit/glow.cjs）。
   */
  {
    id: 'fx-hl-bloom',
    name: '高光辉光',
    category: 'style',
    durationFrames: 150,
    params: [
      range('threshold', '亮度阈值', 'look', 0.2, 0.98, 0.01, 0.72),
      range('amount', '强度', 'look', 0, 1, 0.01, 0.7),
      range('size', '扩散', 'look', 4, 48, 1, 16),
      color('color', '颜色', '#fff8ec')
    ]
  },
  {
    id: 'fx-hl-star',
    name: '星芒',
    category: 'style',
    durationFrames: 150,
    params: [
      range('threshold', '亮度阈值', 'look', 0.2, 0.98, 0.01, 0.75),
      range('amount', '强度', 'look', 0, 1, 0.01, 0.7),
      range('size', '长度', 'look', 6, 48, 1, 16),
      range('rays', '芒数', 'look', 4, 12, 1, 6),
      /**
       * 角度量程是 0..30 而不是 0..180。
       *
       * 星芒的涂抹是**双向对称**的（每个方向同时向 ±dx 拉），所以整组芒线的朝向
       * 以 180°/芒数 为周期重复。芒数取值范围让周期落在 30°~90°，量程给到 180 的话
       * 0° 和 180° 画出来**一模一样**，中间还夹着 2~6 个完全重复的周期 ——
       * 用户拖满一圈滑块，画面回到原点。tmp-audit/fx-audit 的死控件检查就是靠
       * 「min 与 max 画面完全相同」抓到它的。
       */
      range('angle', '角度', 'look', 0, 30, 1, 12),
      color('color', '颜色', '#fff8ec')
    ]
  },
  {
    id: 'fx-hl-cross',
    name: '十字星光',
    category: 'style',
    durationFrames: 150,
    params: [
      range('threshold', '亮度阈值', 'look', 0.2, 0.98, 0.01, 0.75),
      range('amount', '强度', 'look', 0, 1, 0.01, 0.7),
      range('size', '长度', 'look', 6, 48, 1, 16),
      color('color', '颜色', '#fff8ec')
    ]
  },
  {
    id: 'fx-hl-heart',
    name: '发光爱心',
    category: 'style',
    durationFrames: 150,
    params: [
      range('threshold', '亮度阈值', 'look', 0.2, 0.98, 0.01, 0.7),
      range('amount', '强度', 'look', 0, 1, 0.01, 0.85),
      range('size', '大小', 'look', 8, 56, 1, 22),
      color('color', '颜色', '#ff4d7a')
    ]
  },
  {
    id: 'fx-hl-ghost',
    name: '镜头光斑',
    category: 'style',
    durationFrames: 150,
    params: [
      range('threshold', '亮度阈值', 'look', 0.2, 0.98, 0.01, 0.78),
      range('amount', '强度', 'look', 0, 1, 0.01, 0.7),
      range('size', '大小', 'look', 6, 40, 1, 16),
      range('ghosts', '光斑数', 'look', 2, 8, 1, 4),
      color('color', '颜色', '#fff4dc')
    ]
  },
  {
    id: 'fx-hl-streak',
    name: '变形宽光',
    category: 'style',
    durationFrames: 150,
    params: [
      range('threshold', '亮度阈值', 'look', 0.2, 0.98, 0.01, 0.75),
      range('amount', '强度', 'look', 0, 1, 0.01, 0.7),
      range('size', '长度', 'look', 6, 48, 1, 18),
      color('color', '颜色', '#d8ecff')
    ]
  },
  {
    id: 'fx-hl-spark',
    name: '高光碎钻',
    category: 'style',
    durationFrames: 150,
    params: [
      range('threshold', '亮度阈值', 'look', 0.2, 0.98, 0.01, 0.8),
      range('amount', '强度', 'look', 0, 1, 0.01, 0.75),
      range('size', '大小', 'look', 4, 28, 1, 10),
      color('color', '颜色', '#fff8ec')
    ]
  },
  {
    id: 'fx-hl-iris',
    name: '光圈星',
    category: 'style',
    durationFrames: 150,
    params: [
      range('threshold', '亮度阈值', 'look', 0.2, 0.98, 0.01, 0.78),
      range('amount', '强度', 'look', 0, 1, 0.01, 0.7),
      range('size', '大小', 'look', 6, 40, 1, 14),
      color('color', '颜色', '#fff4dc')
    ]
  },
  {
    id: 'fx-hl-orb',
    name: '高光光球',
    category: 'style',
    durationFrames: 150,
    params: [
      range('threshold', '亮度阈值', 'look', 0.2, 0.98, 0.01, 0.78),
      range('amount', '强度', 'look', 0, 1, 0.01, 0.7),
      range('size', '大小', 'look', 6, 40, 1, 16),
      color('color', '颜色', '#fff8ec')
    ]
  },
  {
    id: 'fx-hl-beam',
    name: '高光光束',
    category: 'style',
    durationFrames: 150,
    params: [
      range('threshold', '亮度阈值', 'look', 0.2, 0.98, 0.01, 0.75),
      range('amount', '强度', 'look', 0, 1, 0.01, 0.7),
      range('size', '粗细', 'look', 6, 36, 1, 14),
      color('color', '颜色', '#fff4dc')
    ]
  },
  {
    id: 'fx-colorkey',
    name: '颜色键',
    category: 'key',
    durationFrames: 150,
    params: [
      color('color', '抠除色', '#ffffff'),
      range('similarity', '相似度', 'look', 0, 1, 0.01, 0.12),
      range('blend', '边缘', 'look', 0, 0.5, 0.01, 0.06),
      toggle('invert', '反转', 'look', false)
    ]
  },
  {
    id: 'fx-opacity',
    name: '不透明度',
    category: 'style',
    durationFrames: 150,
    params: [range('amount', '不透明度', 'look', 0, 1, 0.01, 0.7)]
  },
  {
    id: 'fx-exposure',
    name: '曝光',
    category: 'color',
    durationFrames: 150,
    params: [range('stops', '档位', 'look', -2, 2, 0.01, 0.35)]
  },
  {
    id: 'fx-brightness',
    name: '亮度',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '亮度', 'look', -1, 1, 0.01, 0.15)]
  },
  {
    id: 'fx-contrast',
    name: '对比度',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '对比', 'look', -1, 1, 0.01, 0.2)]
  },
  {
    id: 'fx-saturate',
    name: '饱和度',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '饱和', 'look', -1, 1, 0.01, 0.25)]
  },
  {
    id: 'fx-grayscale',
    name: '黑白',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 1)]
  },
  {
    id: 'fx-sepia',
    name: '棕褐',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.85)]
  },
  // ---- 色彩还原：每段画面从黑白开始，整体回彩 + 亮部扫光泛白 + 像素格发光（暗部第二波），默认 1.7 秒还原完（fxColorRestore.ts） ----
  { id: 'fx-fade-color', name: '色彩还原', category: 'filter', durationFrames: 150, params: colorRestoreParams() },
  {
    id: 'fx-posterize',
    name: '色调分离',
    category: 'filter',
    durationFrames: 150,
    params: [range('levels', '色阶', 'look', 2, 12, 1, 4)]
  },
  {
    id: 'fx-threshold',
    name: '阈值',
    category: 'filter',
    durationFrames: 150,
    params: [range('level', '阈值', 'look', 0, 1, 0.01, 0.5)]
  },
  {
    id: 'fx-solarize',
    name: '日晒',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.7)]
  },
  {
    id: 'fx-duotone',
    name: '双色调',
    category: 'color',
    durationFrames: 150,
    params: [color('shadow', '暗部', '#0f172a'), color('highlight', '亮部', '#f59e0b')]
  },
  {
    id: 'fx-tint',
    name: '着色',
    category: 'color',
    durationFrames: 150,
    params: [color('color', '颜色', '#38bdf8'), range('amount', '强度', 'look', 0, 1, 0.01, 0.35)]
  },
  {
    id: 'fx-grain',
    name: '胶片颗粒',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 0.4, 0.01, 0.12)]
  },
  {
    id: 'fx-scanline',
    name: '扫描线',
    category: 'filter',
    durationFrames: 150,
    params: [range('gap', '间距', 'look', 2, 12, 1, 3), range('amount', '强度', 'look', 0, 1, 0.01, 0.35)]
  },
  {
    id: 'fx-chromatic',
    name: '色差',
    category: 'filter',
    durationFrames: 150,
    params: [range('offset', '偏移', 'look', 0, 16, 1, 4)]
  },
  {
    id: 'fx-emboss',
    name: '浮雕',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 2, 0.01, 1)]
  },
  {
    id: 'fx-edges',
    name: '边缘',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 2, 0.01, 1)]
  },
  {
    id: 'fx-letterbox',
    name: '宽银幕',
    category: 'style',
    durationFrames: 150,
    params: [range('ratio', '画幅', 'look', 1.2, 2.8, 0.01, 2.35), color('color', '条色', '#000000')]
  },
  {
    id: 'fx-bleach',
    name: '漂白',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.45)]
  },
  {
    id: 'fx-night',
    name: '夜视',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.8)]
  },
  {
    id: 'fx-vibrance',
    name: '自然饱和',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', -1, 1, 0.01, 0.35)]
  },
  {
    id: 'fx-dither',
    name: '抖动',
    category: 'filter',
    durationFrames: 150,
    params: [range('levels', '色阶', 'look', 2, 8, 1, 4)]
  },
  {
    id: 'fx-wave',
    name: '波浪',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '幅度', 'look', 0, 40, 1, 10), range('freq', '频率', 'look', 0.5, 8, 0.1, 2)]
  },
  {
    id: 'fx-split-auto',
    name: '智能分屏',
    category: 'layout',
    durationFrames: 150,
    params: splitParams()
  },
  {
    id: 'fx-split-conveyor',
    name: '多轨传送带·右到左轮播',
    category: 'motion',
    durationFrames: 240,
    params: [
      range('speed', '传送速度', 'anim', 0.02, 0.6, 0.01, 0.12),
      range('cardW', '卡片宽度', 'look', 0.12, 0.8, 0.01, 0.38),
      range('cardH', '卡片高度', 'look', 0.18, 0.85, 0.01, 0.56),
      range('gap', '卡片间距', 'look', 0, 0.2, 0.005, 0.035),
      range('y', '垂直位置', 'transform', 0.1, 0.9, 0.01, 0.52),
      range('tilt', '倾斜', 'transform', -25, 25, 1, 0),
      range('round', '圆角', 'look', 0, 0.5, 0.01, 0.06),
      select('fit', '适配', 'look', 'cover', SPLIT_FIT),
      color('bgColor', '背景色', '#050506'),
      range('bgOpacity', '背景不透明度', 'look', 0, 1, 0.01, 1)
    ]
  },
  {
    id: 'fx-split-matrix-zoom',
    name: '镜头拉远·视频矩阵',
    category: 'motion',
    durationFrames: 210,
    params: [
      { ...range('holdSec', '开始停留', 'anim', 0, 2, 0.05, 0.3), unit: '秒' },
      { ...range('zoomSec', '镜头拉远时长', 'anim', 0.2, 4, 0.05, 1.35), unit: '秒' },
      range('cols', '矩阵列数', 'transform', 2, 4, 1, 3),
      range('rows', '矩阵行数', 'transform', 2, 4, 1, 3),
      select('layout', '矩阵样式', 'look', 'normal', [
        { value: 'normal', label: '正常矩阵' },
        { value: 'tilt', label: '整列倾斜' },
        { value: 'stagger', label: '上下错位' }
      ]),
      range('tilt', '倾斜角度', 'transform', 0, 30, 1, 12),
      range('stagger', '上下错位', 'look', 0, 0.2, 0.01, 0.05),
      range('gap', '间距', 'look', 0, 0.08, 0.002, 0.018),
      range('round', '圆角', 'look', 0, 0.3, 0.01, 0.035),
      select('fit', '适配', 'look', 'cover', SPLIT_FIT),
      select('mainMode', '主画面', 'look', 'auto', [
        { value: 'auto', label: '自动（有声音的那层）' },
        { value: 'first', label: '最下层' },
        { value: 'last', label: '最上层' }
      ]),
      color('bgColor', '背景色', '#050506'),
      range('bgOpacity', '背景不透明度', 'look', 0, 1, 0.01, 1)
    ]
  },
  {
    id: 'fx-split-2h',
    name: '左右二分',
    category: 'layout',
    durationFrames: 150,
    params: splitParams()
  },
  {
    id: 'fx-split-2v',
    name: '上下二分',
    category: 'layout',
    durationFrames: 150,
    params: splitParams()
  },
  {
    id: 'fx-split-2d',
    name: '对角二分',
    category: 'layout',
    durationFrames: 150,
    params: splitParams()
  },
  { id: 'fx-split-slash-push', name: '多角斜分', category: 'layout', durationFrames: 150, params: slashPushParams() },
  {
    id: 'fx-split-3h',
    name: '三横分屏',
    category: 'layout',
    durationFrames: 150,
    params: splitParams()
  },
  {
    id: 'fx-split-3v',
    name: '三竖分屏',
    category: 'layout',
    durationFrames: 150,
    params: splitParams()
  },
  {
    id: 'fx-split-3l',
    name: '左大右二',
    category: 'layout',
    durationFrames: 150,
    params: splitParams()
  },
  {
    id: 'fx-split-3r',
    name: '右大左二',
    category: 'layout',
    durationFrames: 150,
    params: splitParams()
  },
  {
    id: 'fx-split-3t',
    name: '上大下二',
    category: 'layout',
    durationFrames: 150,
    params: splitParams()
  },
  {
    id: 'fx-split-3b',
    name: '下大上二',
    category: 'layout',
    durationFrames: 150,
    params: splitParams()
  },
  {
    id: 'fx-split-4',
    name: '四宫格',
    category: 'layout',
    durationFrames: 150,
    params: splitParams()
  },
  {
    id: 'fx-split-4t',
    name: '上一下三',
    category: 'layout',
    durationFrames: 150,
    params: splitParams()
  },
  {
    id: 'fx-split-4l',
    name: '左一右三',
    category: 'layout',
    durationFrames: 150,
    params: splitParams()
  },
  {
    id: 'fx-split-6',
    name: '六分屏',
    category: 'layout',
    durationFrames: 150,
    params: splitParams()
  },
  {
    id: 'fx-split-9',
    name: '九宫格',
    category: 'layout',
    durationFrames: 150,
    params: splitParams()
  },
  {
    id: 'fx-split-pip',
    name: '画中画',
    category: 'layout',
    durationFrames: 150,
    params: splitParams([
      range('x', '小窗水平', 'transform', 0, 0.92, 0.01, 0.68),
      range('y', '小窗垂直', 'transform', 0, 0.92, 0.01, 0.62),
      range('width', '小窗宽度', 'transform', 0.08, 0.92, 0.01, 0.28),
      range('height', '小窗高度', 'transform', 0.08, 0.92, 0.01, 0.28)
    ])
  },
  { id: 'fx-split-head-show-card', name: '左侧卡片', category: 'showcase', durationFrames: 150, params: showcaseParams(0.09, 0.22, 0.3, 0.44) },
  { id: 'fx-split-head-show-photo', name: '左侧竖图', category: 'showcase', durationFrames: 150, params: showcaseParams(0.09, 0.2, 0.28, 0.48) },
  { id: 'fx-split-head-show-wide', name: '左侧横图', category: 'showcase', durationFrames: 150, params: showcaseParams(0.08, 0.26, 0.34, 0.24) },
  { id: 'fx-split-head-show-round', name: '左侧圆窗', category: 'showcase', durationFrames: 150, params: showcaseParams(0.09, 0.24, 0.28, 0.38) },
  { id: 'fx-split-head-show-polaroid', name: '左侧拍立得', category: 'showcase', durationFrames: 150, params: showcaseParams(0.09, 0.2, 0.28, 0.42) },
  { id: 'fx-split-head-show-tilt', name: '左侧斜卡', category: 'showcase', durationFrames: 150, params: showcaseParams(0.1, 0.22, 0.3, 0.42) },
  { id: 'fx-split-head-show-phone', name: '左侧竖屏', category: 'showcase', durationFrames: 150, params: showcaseParams(0.1, 0.2, 0.22, 0.5) },
  { id: 'fx-split-head-show-square', name: '左侧方窗', category: 'showcase', durationFrames: 150, params: showcaseParams(0.09, 0.24, 0.3, 0.36) },
  { id: 'fx-split-head-show-capsule', name: '左侧胶囊', category: 'showcase', durationFrames: 150, params: showcaseParams(0.1, 0.2, 0.22, 0.5) },
  { id: 'fx-split-head-show-soft', name: '左侧柔窗', category: 'showcase', durationFrames: 150, params: showcaseParams(0.09, 0.22, 0.3, 0.4, { anim: 'iris' }) },
  { id: 'fx-split-head-show-stack', name: '左侧双卡', category: 'showcase', durationFrames: 150, params: showcaseParams(0.09, 0.18, 0.3, 0.24) },
  { id: 'fx-split-head-show-offset', name: '左侧错开', category: 'showcase', durationFrames: 150, params: showcaseParams(0.08, 0.18, 0.28, 0.24) },
  { id: 'fx-split-head-show-reel-top', name: '左上轮播', category: 'showcase', durationFrames: 180, params: showcaseMultiParams(0.09, 0.18, 0.3, 0.28) },
  { id: 'fx-split-head-show-reel-mid', name: '左中轮播', category: 'showcase', durationFrames: 180, params: showcaseMultiParams(0.09, 0.28, 0.3, 0.3) },
  { id: 'fx-split-head-show-reel-top4', name: '左上四轮播', category: 'showcase', durationFrames: 210, params: showcaseMultiParams(0.09, 0.18, 0.3, 0.28, { stagger: 0.36 }) },
  { id: 'fx-split-head-show-reel-wide', name: '左中横播', category: 'showcase', durationFrames: 180, params: showcaseMultiParams(0.08, 0.28, 0.34, 0.22) },
  { id: 'fx-split-head-show-reel-duo', name: '双槽轮播', category: 'showcase', durationFrames: 210, params: showcaseMultiParams(0.09, 0.18, 0.3, 0.22, { stagger: 0.24 }) },
  // 竖排三卡（showColumn）：三张卡的高度由竖栏可用高度定，「素材高度」只能在 0.16~0.17 之间动（再大就被压回去），
  // 拖了等于没反应，不放在面板上（渲染照旧按默认值）
  { id: 'fx-split-head-show-trio', name: '左侧三卡', category: 'showcase', durationFrames: 180, params: columnShowcaseParams(0.09, 0.18, 0.3, 0.16) },
  { id: 'fx-split-head-show-trio-top', name: '左上三卡', category: 'showcase', durationFrames: 180, params: columnShowcaseParams(0.09, 0.17, 0.28, 0.14) },
  { id: 'fx-split-head-show-trio-mid', name: '左中三卡', category: 'showcase', durationFrames: 180, params: columnShowcaseParams(0.09, 0.24, 0.3, 0.15) },
  { id: 'fx-split-head-show-trio-fan', name: '三卡扇形', category: 'showcase', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.28, 0.36) },
  { id: 'fx-split-head-show-trio-tilt', name: '三卡斜错', category: 'showcase', durationFrames: 180, params: columnShowcaseParams(0.08, 0.18, 0.28, 0.16) },
  { id: 'fx-split-head-show-north-card', name: '上方卡片', category: 'showcase', durationFrames: 150, params: showcaseBandParams(0.12, 0.14, 0.32, 0.24, 'top') },
  { id: 'fx-split-head-show-north-wide', name: '上方横图', category: 'showcase', durationFrames: 150, params: showcaseBandParams(0.1, 0.15, 0.38, 0.2, 'top') },
  { id: 'fx-split-head-show-north-duo', name: '上方双卡', category: 'showcase', durationFrames: 150, params: showcaseBandMultiParams(0.1, 0.14, 0.28, 0.22, 'top') },
  { id: 'fx-split-head-show-north-reel', name: '上方轮播', category: 'showcase', durationFrames: 180, params: showcaseBandMultiParams(0.12, 0.14, 0.32, 0.24, 'top') },
  { id: 'fx-split-head-show-north-trio', name: '上方三卡', category: 'showcase', durationFrames: 180, params: showcaseBandMultiParams(0.1, 0.14, 0.22, 0.2, 'top') },
  { id: 'fx-split-head-show-north-offset', name: '上方错开', category: 'showcase', durationFrames: 180, params: showcaseBandMultiParams(0.1, 0.13, 0.22, 0.2, 'top') },
  { id: 'fx-split-head-show-south-card', name: '下方卡片', category: 'showcase', durationFrames: 150, params: showcaseBandParams(0.12, 0.62, 0.32, 0.22, 'bottom') },
  { id: 'fx-split-head-show-south-wide', name: '下方横图', category: 'showcase', durationFrames: 150, params: showcaseBandParams(0.1, 0.64, 0.38, 0.18, 'bottom') },
  { id: 'fx-split-head-show-south-duo', name: '下方双卡', category: 'showcase', durationFrames: 150, params: showcaseBandMultiParams(0.1, 0.62, 0.28, 0.2, 'bottom') },
  { id: 'fx-split-head-show-south-reel', name: '下方轮播', category: 'showcase', durationFrames: 180, params: showcaseBandMultiParams(0.12, 0.62, 0.32, 0.22, 'bottom') },
  { id: 'fx-split-head-show-south-trio', name: '下方三卡', category: 'showcase', durationFrames: 180, params: showcaseBandMultiParams(0.1, 0.62, 0.22, 0.2, 'bottom') },
  { id: 'fx-split-head-show-south-offset', name: '下方错开', category: 'showcase', durationFrames: 180, params: showcaseBandMultiParams(0.1, 0.6, 0.22, 0.2, 'bottom') },
  { id: 'fx-split-head-show-right-rail', name: '右侧竖栏', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-right' }) },
  { id: 'fx-split-head-show-left-rail', name: '左侧竖栏', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4) },
  { id: 'fx-split-head-show-top-rail', name: '顶部横栏', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-down' }) },
  { id: 'fx-split-head-show-bottom-rail', name: '底部横栏', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-up' }) },
  { id: 'fx-split-head-show-four-corners', name: '四角卡片', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-pop' }) },
  { id: 'fx-split-head-show-diagonal3', name: '对角三卡', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-down-right' }) },
  { id: 'fx-split-head-show-overlap-pair', name: '叠加双卡', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-polaroid' }) },
  { id: 'fx-split-head-show-l-shape', name: 'L 型三卡', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4) },
  { id: 'fx-split-head-show-hero3', name: '主次三卡', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4) },
  { id: 'fx-split-head-show-grid4', name: '侧四宫格', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-right' }) },
  { id: 'fx-split-head-show-film-vertical', name: '竖版胶片', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-right' }) },
  { id: 'fx-split-head-show-fan3', name: '扇形展开', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-deal' }) },
  { id: 'fx-split-head-show-polaroid3', name: '拍立得散卡', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-polaroid' }) },
  { id: 'fx-split-head-show-push-left2', name: '左侧推入双卡', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-left' }) },
  { id: 'fx-split-head-show-push-right2', name: '右侧推入双卡', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-right' }) },
  { id: 'fx-split-head-show-push-up2', name: '底部推入双卡', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-up' }) },
  { id: 'fx-split-head-show-push-down2', name: '顶部推入双卡', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-down' }) },
  { id: 'fx-split-head-show-center-badge', name: '顶部圆徽', category: 'layout', durationFrames: 150, params: showcaseParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-pop' }) },
  { id: 'fx-split-head-show-ticker', name: '底部通栏', category: 'layout', durationFrames: 150, params: showcaseParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-up' }) },
  { id: 'fx-split-head-show-tri-band', name: '三段通栏', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-up' }) },
  { id: 'fx-split-head-show-stack-right', name: '右侧层叠卡', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-right' }) },
  { id: 'fx-split-head-show-quad-grid', name: '左上四宫格', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4, { anim: 'in-pop' }) },
  { id: 'fx-split-head-show-duo-halves', name: '左右夹屏', category: 'layout', durationFrames: 180, params: showcaseMultiParams(0.09, 0.22, 0.3, 0.4) },
  // 默认「淡入」：格子从中心长出来本身就是它的入场，叠淡入正好是原来的样子（原默认「依次上浮」实际渲成的就是淡入）
  { id: 'fx-split-rand-pop', name: '随机卡点', category: 'layout', durationFrames: 150, params: withAnimDefault(splitParams(), 'fade') },
  { id: 'fx-split-rand-pop-face', name: '人物+随机卡点', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-golden', name: '黄金分割', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-offset2', name: '错位二分', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-overlap2', name: '叠片二分', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-slash', name: '斜切二分', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-peek', name: '圆形窥窗', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-magazine', name: '杂志拼贴', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-stair', name: '阶梯三分', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-polaroid', name: '拍立得', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-fan', name: '扇形叠卡', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-arch', name: '横幅不等分', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-float3', name: '悬浮卡片', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-comic', name: '漫画分格', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-ribbon', name: '色带三分', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-mosaic', name: '不均四宫', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-cascade', name: '层叠四卡', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-cluster', name: '圆块集群', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-filmstrip', name: '胶片条', category: 'layout', durationFrames: 150, params: splitParams() },
  {
    id: 'fx-split-orbit',
    name: '环绕画中画',
    category: 'layout',
    durationFrames: 150,
    params: splitParams([
      range('width', '小窗宽度', 'transform', 0.08, 0.85, 0.01, 0.26),
      range('height', '小窗高度', 'transform', 0.08, 0.85, 0.01, 0.26)
    ])
  },
  { id: 'fx-split-head-half-top', name: '上素材下人物（半屏）', category: 'layout', durationFrames: 150, params: halfParams('none') },
  { id: 'fx-split-head-half-bottom', name: '上人物下素材（半屏）', category: 'layout', durationFrames: 150, params: halfParams('none') },
  { id: 'fx-split-head-half-left', name: '左素材右人物（半屏）', category: 'layout', durationFrames: 150, params: halfParams('none') },
  { id: 'fx-split-head-half-right', name: '左人物右素材（半屏）', category: 'layout', durationFrames: 150, params: halfParams('none') },
  { id: 'fx-split-head-br', name: '右下圆头像', category: 'layout', durationFrames: 150, params: headParams(0.68, 0.58, 0.3) },
  { id: 'fx-split-head-bl', name: '左下圆头像', category: 'layout', durationFrames: 150, params: headParams(0.04, 0.58, 0.3) },
  { id: 'fx-split-head-tr', name: '右上圆头像', category: 'layout', durationFrames: 150, params: headParams(0.68, 0.06, 0.3) },
  { id: 'fx-split-head-tl', name: '左上圆头像', category: 'layout', durationFrames: 150, params: headParams(0.04, 0.06, 0.3) },
  { id: 'fx-split-head-left', name: '左侧圆头像', category: 'layout', durationFrames: 150, params: headParams(0.04, 0.22, 0.42) },
  { id: 'fx-split-head-right', name: '右侧圆头像', category: 'layout', durationFrames: 150, params: headParams(0.56, 0.22, 0.42) },
  { id: 'fx-split-head-bottom', name: '底中圆头像', category: 'layout', durationFrames: 150, params: headParams(0.36, 0.64, 0.32) },
  { id: 'fx-split-head-top', name: '顶中圆头像', category: 'layout', durationFrames: 150, params: headParams(0.36, 0.04, 0.32) },
  { id: 'fx-split-head-center', name: '中心圆头像', category: 'layout', durationFrames: 150, params: headParams(0.32, 0.22, 0.36) },
  { id: 'fx-split-head-duo', name: '头像双素材', category: 'layout', durationFrames: 150, params: headParams(0.04, 0.2, 0.4) },
  { id: 'fx-split-head-strip', name: '头像胶片条', category: 'layout', durationFrames: 150, params: headParams(0.03, 0.22, 0.38) },
  { id: 'fx-split-head-mag', name: '头像杂志页', category: 'layout', durationFrames: 150, params: headParams(0.04, 0.18, 0.4) },
  { id: 'fx-split-head-cap', name: '头像底栏', category: 'layout', durationFrames: 150, params: headParams(0.7, 0.62, 0.28) },
  { id: 'fx-split-head-rect-br', name: '右下方窗', category: 'layout', durationFrames: 150, params: headParams(0.66, 0.56, 0.3, { height: 0.36 }) },
  { id: 'fx-split-head-rect-bl', name: '左下方窗', category: 'layout', durationFrames: 150, params: headParams(0.04, 0.56, 0.3, { height: 0.36 }) },
  { id: 'fx-split-head-rect-tr', name: '右上方窗', category: 'layout', durationFrames: 150, params: headParams(0.66, 0.06, 0.3, { height: 0.36 }) },
  { id: 'fx-split-head-capsule', name: '胶囊头像', category: 'layout', durationFrames: 150, params: headParams(0.7, 0.2, 0.24, { height: 0.58 }) },
  { id: 'fx-split-head-capsule-left', name: '左侧胶囊', category: 'layout', durationFrames: 150, params: headParams(0.04, 0.12, 0.28, { height: 0.76 }) },
  { id: 'fx-split-head-diamond', name: '菱形头像', category: 'layout', durationFrames: 150, params: headParams(0.06, 0.22, 0.38) },
  { id: 'fx-split-head-hex', name: '六边头像', category: 'layout', durationFrames: 150, params: headParams(0.62, 0.52, 0.32) },
  { id: 'fx-split-head-oval', name: '椭圆头像', category: 'layout', durationFrames: 150, params: headParams(0.62, 0.58, 0.34, { height: 0.28 }) },
  { id: 'fx-split-head-arch-win', name: '拱窗头像', category: 'layout', durationFrames: 150, params: headParams(0.08, 0.16, 0.36, { height: 0.68 }) },
  { id: 'fx-split-head-square', name: '方形头像', category: 'layout', durationFrames: 150, params: headParams(0.66, 0.54, 0.3) },
  { id: 'fx-split-head-fade-bottom', name: '底部渐隐', category: 'layout', durationFrames: 150, params: headParams(0, 0.54, 1, { height: 0.46, anim: 'fade' }) },
  { id: 'fx-split-head-fade-top', name: '顶部渐隐', category: 'layout', durationFrames: 150, params: headParams(0, 0, 1, { height: 0.46, anim: 'fade' }) },
  { id: 'fx-split-head-fade-left', name: '左侧渐隐', category: 'layout', durationFrames: 150, params: headParams(0, 0, 0.46, { height: 1, anim: 'fade' }) },
  { id: 'fx-split-head-fade-right', name: '右侧渐隐', category: 'layout', durationFrames: 150, params: headParams(0.54, 0, 0.46, { height: 1, anim: 'fade' }) },
  { id: 'fx-split-head-fade-radial', name: '径向柔化', category: 'layout', durationFrames: 150, params: headParams(0.18, 0.14, 0.64, { anim: 'iris' }) },
  { id: 'fx-split-head-grad-split', name: '上下柔分', category: 'layout', durationFrames: 150, params: headParams(0, 0.5, 1, { height: 0.5, anim: 'fade' }) },
  { id: 'fx-split-head-grad-side', name: '左右柔分', category: 'layout', durationFrames: 150, params: headParams(0, 0, 0.5, { height: 1, anim: 'fade' }) },
  { id: 'fx-split-head-soft-circle', name: '柔边圆头像', category: 'layout', durationFrames: 150, params: headParams(0.6, 0.5, 0.38, { anim: 'iris' }) },
  { id: 'fx-split-head-slide-down', name: '人物下滑', category: 'layout', durationFrames: 150, params: headParams(0, 0.54, 1, { height: 0.46, anim: 'none' }) },
  { id: 'fx-split-head-slide-up', name: '人物上滑', category: 'layout', durationFrames: 150, params: headParams(0, 0, 1, { height: 0.46, anim: 'none' }) },
  { id: 'fx-split-head-slide-left', name: '人物左滑', category: 'layout', durationFrames: 150, params: headParams(0, 0, 0.46, { height: 1, anim: 'none' }) },
  { id: 'fx-split-head-slide-right', name: '人物右滑', category: 'layout', durationFrames: 150, params: headParams(0.54, 0, 0.46, { height: 1, anim: 'none' }) },
  { id: 'fx-split-head-push-down', name: '上插素材', category: 'layout', durationFrames: 150, params: headParams(0, 0.54, 1, { height: 0.46, anim: 'none' }) },
  { id: 'fx-split-head-push-left', name: '右侧插素材', category: 'layout', durationFrames: 150, params: headParams(0, 0, 0.42, { height: 1, anim: 'none' }) },
  { id: 'fx-split-head-push-right', name: '左侧插素材', category: 'layout', durationFrames: 150, params: headParams(0.58, 0, 0.42, { height: 1, anim: 'none' }) },
  { id: 'fx-split-head-cover-top', name: '顶栏插入', category: 'layout', durationFrames: 150, params: headParams(0, 0.32, 1, { height: 0.68, anim: 'none' }) },
  { id: 'fx-split-head-cover-side', name: '侧栏插入', category: 'layout', durationFrames: 150, params: headParams(0, 0, 0.68, { height: 1, anim: 'none' }) },
  { id: 'fx-split-head-dock-bottom', name: '底栏滑入', category: 'layout', durationFrames: 150, params: headParams(0.08, 0.68, 0.84, { height: 0.28, anim: 'none' }) },
  { id: 'fx-split-head-dock-left', name: '左栏滑入', category: 'layout', durationFrames: 150, params: headParams(0.03, 0.12, 0.28, { height: 0.76, anim: 'none' }) },
  { id: 'fx-split-head-rise-plate', name: '上方落卡', category: 'layout', durationFrames: 150, params: headParams(0.04, 0.46, 0.4, { anim: 'none' }) },
  { id: 'fx-split-head-peek-in', name: '圆头滑入', category: 'layout', durationFrames: 150, params: headParams(0.66, 0.56, 0.3, { anim: 'none' }) },
  { id: 'fx-split-head-wipe-up', name: '上擦插入', category: 'layout', durationFrames: 150, params: headParams(0, 0.54, 1, { height: 0.46, anim: 'none' }) },
  { id: 'fx-split-head-insert-bar', name: '顶条插入', category: 'layout', durationFrames: 150, params: headParams(0, 0.26, 1, { height: 0.74, anim: 'none' }) },
  { id: 'fx-split-head-swap-v', name: '上下对滑', category: 'layout', durationFrames: 150, params: headParams(0, 0.5, 1, { height: 0.5, anim: 'none' }) },
  { id: 'fx-split-head-multi-top3', name: '顶三错开推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-film', name: '胶片错开推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-side3', name: '右侧三卡错开', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-left3', name: '左侧三卡错开', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-down3', name: '底三错开推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-cols', name: '三列下栏错开', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-mag', name: '杂志三卡错开', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-stair', name: '阶梯三卡错开', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-fan', name: '扇形三卡错开', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-quad', name: '四角错开推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-around', name: '四面围入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-cards', name: '拍立得错开', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-l', name: 'L型三卡错开', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-duo-top', name: '顶双错开推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-duo-side', name: '两侧夹入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-corners', name: '三角错开推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-mosaic', name: '马赛克错开', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-ribbon', name: '色带错开推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-shelf', name: '搁架错开推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-tiles', name: '四格顶栏错开', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-diag', name: '对角三卡错开', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-pile', name: '叠卡错开落下', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-strips', name: '竖条交错推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-multi-orbit-in', name: '多圆围入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-named-rows', name: '横条标题栏', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-named-stack', name: '侧图大标题', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-named-board', name: '看板标题列', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-named-poster', name: '海报大标题', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-named-list', name: '列表大标题', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-named-banner', name: '顶栏大标题', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-named-aside', name: '左侧图右侧词', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-named-strip', name: '图下标题带', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-named-quote', name: '留白大标题', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-named-rail', name: '左词右图轨', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-march-rtl3', name: '上三右推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-march-rtl2', name: '上双右推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-march-rtl4', name: '上四右推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-march-rtl-rows', name: '上横条右推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-march-rtl-hero', name: '上主次右推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-march-rtl-tall', name: '上高卡右推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-march-rtl-low', name: '上薄条右推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-march-rtl-cards', name: '上卡片右推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-march-rtl-dots', name: '上圆头右推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-march-ltr3', name: '上三左推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-march-rtl-gap', name: '上疏栏右推入', category: 'layout', durationFrames: 180, params: multiHeadParams() },
  { id: 'fx-split-head-turn-ltr', name: '上栏依次左入', category: 'layout', durationFrames: 240, params: turnHeadParams() },
  { id: 'fx-split-head-turn-ltr-wide', name: '上高栏依次左入', category: 'layout', durationFrames: 240, params: turnHeadParams() },
  { id: 'fx-split-head-turn-ltr-low', name: '上薄栏依次左入', category: 'layout', durationFrames: 240, params: turnHeadParams() },
  { id: 'fx-split-head-turn-ltr-card', name: '上中卡依次左入', category: 'layout', durationFrames: 240, params: turnHeadParams() },
  { id: 'fx-split-head-turn-ltr4', name: '上栏四次左入', category: 'layout', durationFrames: 300, params: turnHeadParams() },
  { id: 'fx-split-head-turn-rtl', name: '上栏依次右入', category: 'layout', durationFrames: 240, params: turnHeadParams() },
  { id: 'fx-split-vstrips3', name: '竖切三线', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-vstrips4', name: '竖切四线', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-vstrips5', name: '竖切五线', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-hstrips3', name: '横切三线', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-hstrips4', name: '横切四线', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-unevenv', name: '不等宽竖条', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-tilt2', name: '倾斜二分', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-tilt3', name: '倾斜三分', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-tiltstrips', name: '倾斜竖条', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-venetian', name: '百叶竖条', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-zigzag', name: '折线斜切', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-chevron', name: '人字分割', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-wedge', name: '楔形三分', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-trap', name: '梯形对切', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-duetbar', name: '主画面竖条', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-columns', name: '错位竖栏', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-blinds', name: '斜百叶', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-prism', name: '三棱斜切', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-fold', name: '折页分割', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-tower', name: '中宽侧窄', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-runway', name: '倾斜跑道', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-splinter', name: '碎片斜条', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-notch', name: '斜缺角', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-slice3', name: '三道斜切', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-leanbars', name: '斜靠竖卡', category: 'layout', durationFrames: 150, params: splitParams() },
  { id: 'fx-split-accordion', name: '手风琴条', category: 'layout', durationFrames: 150, params: splitParams() },
  // 参考版式分屏（splitRef.ts：格子 + 霓虹边框 / 手写字 / REC / 时间轴 / 聊天气泡等成套装饰）
  // 和「排版」模板（layoutPb/，同一条注册通道，分类单列「排版」，间距等默认值按设计稿覆盖）
  // 参数表推迟到第一次读（面板显示 / 取默认值时）：每款要把装饰空画两遍量元件（splitRef 的 decoUsage），
  // 三百多款全在启动时做要一秒多
  ...splitRefEntries().map((entry): EffectAssetDef => {
    let params: MotionParamDef[] | undefined
    const def = {
      id: entry.id,
      name: entry.name,
      category: entry.family === 'pb' ? 'template' : 'layout',
      durationFrames: entry.family === 'pb' ? 180 : 150
    } as EffectAssetDef
    return Object.defineProperty(def, 'params', {
      enumerable: true,
      configurable: true,
      get: (): MotionParamDef[] =>
      (params ??=
        entry.family === 'pb'
          ? withDesignAnim(withParamDefaults(splitParams(entry.params), entry.defaults), entry.anim)
          : withAnimDefault(withParamDefaults(splitParams(entry.params), entry.defaults), entry.anim))
    })
  }),
  {
    id: 'fx-kenburns',
    name: '缓推镜头',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '幅度', 'look', 0.02, 0.25, 0.01, 0.1), range('speed', '速度', 'look', 0.2, 2, 0.01, 1)])
  },
  {
    id: 'fx-pulse',
    name: '呼吸缩放',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '幅度', 'look', 0.01, 0.2, 0.01, 0.06), range('speed', '速度', 'look', 0.2, 3, 0.01, 1)])
  },
  {
    id: 'fx-shake',
    name: '抖动',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '幅度', 'look', 1, 28, 1, 8), range('speed', '速度', 'look', 0.5, 8, 0.1, 3)])
  },
  {
    id: 'fx-float',
    name: '漂浮',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '幅度', 'look', 2, 40, 1, 12), range('speed', '速度', 'look', 0.2, 2, 0.01, 0.8)])
  },
  {
    id: 'fx-spin',
    name: '旋转',
    category: 'motion',
    durationFrames: 150,
    // 一直转的循环效果：只有出场（淡出），没有入场 —— 「入场时长」拖了画面不变，不放在面板上（渲染照旧按默认值算）
    params: motionTimeParams([range('speed', '转速', 'look', -2, 2, 0.01, 0.25)]).filter((p) => p.key !== 'inSec')
  },
  {
    id: 'fx-wipe',
    name: '擦除进入',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([
      select('dir', '方向', 'look', 'right', [
        { value: 'right', label: '左→右' },
        { value: 'left', label: '右→左' },
        { value: 'down', label: '上→下' },
        { value: 'up', label: '下→上' }
      ])
    ])
  },
  {
    id: 'fx-iris',
    name: '圆形展开',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '大小', 'look', 0.4, 1.4, 0.01, 1)])
  },
  {
    id: 'fx-slidein',
    name: '滑入',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([
      /**
       * 值是「从哪边进来」：up = 从上方往下滑进来，down = 从下方往上滑进来。
       * 标签把运动方向也写上：说「向上滑入」的人要的是 down，只看「从上 / 从下」很容易选反（AI 也一样）。
       */
      select('dir', '方向', 'look', 'left', [
        { value: 'left', label: '从左（向右滑入）' },
        { value: 'right', label: '从右（向左滑入）' },
        { value: 'up', label: '从上（向下滑入）' },
        { value: 'down', label: '从下（向上滑入）' }
      ])
    ])
  },
  {
    id: 'fx-bounce',
    name: '弹入',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '弹性', 'look', 0.2, 1.4, 0.01, 0.8)])
  },
  {
    id: 'fx-flicker',
    name: '闪烁',
    category: 'motion',
    durationFrames: 150,
    // 同「旋转」：循环效果只有出场淡出，没有入场
    params: motionTimeParams([range('amount', '深度', 'look', 0.1, 1, 0.01, 0.45), range('speed', '速度', 'look', 1, 12, 0.1, 6)]).filter(
      (p) => p.key !== 'inSec'
    )
  },
  {
    id: 'fx-zoomin',
    name: '放大进入',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '起点', 'look', 0.05, 0.7, 0.01, 0.18)])
  },
  {
    id: 'fx-zoomout',
    name: '缩小进入',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '起点', 'look', 1.05, 2, 0.01, 1.42)])
  },
  {
    id: 'fx-fadein',
    name: '淡入淡出',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams()
  },
  {
    id: 'fx-rotatein',
    name: '旋转进入',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '角度', 'look', 20, 180, 1, 90)])
  },
  {
    id: 'fx-swing',
    name: '摆入',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '幅度', 'look', 8, 40, 1, 22)])
  },
  {
    id: 'fx-drop',
    name: '落下',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '距离', 'look', 0.2, 1.2, 0.01, 0.7)])
  },
  {
    id: 'fx-rise',
    name: '升起',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '距离', 'look', 0.2, 1.2, 0.01, 0.65)])
  },
  {
    id: 'fx-flip',
    name: '翻转进入',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([
      select('dir', '轴向', 'look', 'x', [
        { value: 'x', label: '左右' },
        { value: 'y', label: '上下' }
      ])
    ])
  },
  {
    id: 'fx-elastic',
    name: '弹性进入',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '弹性', 'look', 0.2, 1.4, 0.01, 0.7)])
  },
  {
    id: 'fx-pop',
    name: '弹出',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '起点', 'look', 0.1, 0.7, 0.01, 0.32)])
  },
  {
    id: 'fx-snap',
    name: '吸附弹出',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '回弹', 'look', 0.2, 1.4, 0.01, 0.85)])
  },
  {
    id: 'fx-expand',
    name: '横向展开',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams()
  },
  {
    id: 'fx-motionfold',
    name: '纵向展开',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams()
  },
  {
    id: 'fx-roll',
    name: '翻滚进入',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '角度', 'look', 60, 240, 1, 160)])
  },
  {
    id: 'fx-tumble',
    name: '翻落',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '幅度', 'look', 0.3, 1.2, 0.01, 0.7)])
  },
  {
    id: 'fx-slam',
    name: '砸入',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '力度', 'look', 0.4, 1.6, 0.01, 0.9)])
  },
  {
    id: 'fx-hinge',
    name: '铰链打开',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '角度', 'look', 30, 90, 1, 68)])
  },
  {
    id: 'fx-skew',
    name: '倾斜进入',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '倾角', 'look', 6, 28, 1, 14)])
  },
  {
    id: 'fx-spinonce',
    name: '转一圈',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '圈数', 'look', 0.5, 2, 0.05, 1)])
  },
  {
    id: 'fx-push',
    name: '推进',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '幅度', 'look', 0.08, 0.4, 0.01, 0.22)])
  },
  {
    id: 'fx-pull',
    name: '拉远落位',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '幅度', 'look', 0.08, 0.5, 0.01, 0.24)])
  },
  {
    id: 'fx-newspaper',
    name: '报纸展开',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '旋转', 'look', 8, 40, 1, 18)])
  },
  {
    id: 'fx-lightspeed',
    name: '光速滑入',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([
      select('dir', '方向', 'look', 'left', [
        { value: 'left', label: '从左（向右滑入）' },
        { value: 'right', label: '从右（向左滑入）' }
      ])
    ])
  },
  {
    id: 'fx-sway',
    name: '轻摇',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '幅度', 'look', 2, 16, 0.5, 5), range('speed', '速度', 'look', 0.2, 3, 0.01, 0.7)])
  },
  {
    id: 'fx-wobble',
    name: '晃动',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '幅度', 'look', 2, 18, 0.5, 7), range('speed', '速度', 'look', 0.3, 4, 0.01, 1.1)])
  },
  {
    id: 'fx-pendulum',
    name: '钟摆',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '幅度', 'look', 4, 28, 1, 12), range('speed', '速度', 'look', 0.2, 2.5, 0.01, 0.55)])
  },
  {
    id: 'fx-heartbeat',
    name: '心跳',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '幅度', 'look', 0.02, 0.16, 0.01, 0.07), range('speed', '速度', 'look', 0.4, 3, 0.01, 1.1)])
  },
  {
    id: 'fx-drift',
    name: '漂移',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '幅度', 'look', 0.01, 0.12, 0.005, 0.04), range('speed', '速度', 'look', 0.15, 2, 0.01, 0.45)])
  },
  {
    id: 'fx-pan',
    name: '横移',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([
      range('amount', '幅度', 'look', 0.02, 0.2, 0.01, 0.08),
      range('speed', '速度', 'look', 0.15, 2, 0.01, 0.4),
      select('dir', '方向', 'look', 'left', [
        { value: 'left', label: '向左' },
        { value: 'right', label: '向右' }
      ])
    ])
  },
  {
    id: 'fx-bob',
    name: '起伏',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '幅度', 'look', 0.01, 0.12, 0.005, 0.035), range('speed', '速度', 'look', 0.2, 2.5, 0.01, 0.7)])
  },
  {
    id: 'fx-orbit',
    name: '环绕',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '半径', 'look', 0.01, 0.12, 0.005, 0.04), range('speed', '速度', 'look', 0.15, 2, 0.01, 0.5)])
  },
  {
    id: 'fx-glitchmove',
    name: '错位抖动',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '幅度', 'look', 2, 28, 1, 10), range('speed', '速度', 'look', 1, 16, 0.1, 8)])
  },
  {
    id: 'fx-clock',
    name: '时钟擦除',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams()
  },
  {
    id: 'fx-barn',
    name: '中缝开合',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams()
  },
  {
    id: 'fx-diagwipe',
    name: '对角擦除',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams()
  },
  {
    id: 'fx-motionblinds',
    name: '百叶擦开',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '叶片', 'look', 4, 16, 1, 8)])
  },
  {
    id: 'fx-punchzoom',
    name: '卡点冲击',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '冲击', 'look', 0.04, 0.35, 0.01, 0.14), range('speed', '速度', 'look', 0.4, 3, 0.01, 1)])
  },
  {
    id: 'fx-beatzoom',
    name: '卡点缩放',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '幅度', 'look', 0.02, 0.28, 0.01, 0.1), range('speed', '速度', 'look', 0.4, 3, 0.01, 1.1)])
  },
  {
    id: 'fx-flashwhite',
    name: '闪白',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '亮度', 'look', 0.2, 1, 0.01, 0.7), range('speed', '速度', 'look', 0.4, 3, 0.01, 1)])
  },
  {
    id: 'fx-beatflash',
    name: '卡点闪白',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '亮度', 'look', 0.15, 1, 0.01, 0.65), range('speed', '速度', 'look', 0.5, 4, 0.01, 1.2)])
  },
  {
    id: 'fx-speedlines',
    name: '速度线',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '密度', 'look', 0.2, 1.4, 0.01, 0.7)])
  },
  {
    id: 'fx-focuslines',
    name: '集中线',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '密度', 'look', 0.2, 1.4, 0.01, 0.75)])
  },
  {
    id: 'fx-afterimage',
    name: '残影分身',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '层数', 'look', 0.2, 1.6, 0.01, 0.8)])
  },
  {
    id: 'fx-ghosttrail',
    name: '残影拖尾',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '拖尾', 'look', 0.2, 1.6, 0.01, 0.85)])
  },
  {
    id: 'fx-clone3',
    name: '三重分身',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '间距', 'look', 0.3, 1.4, 0.01, 0.8)])
  },
  {
    id: 'fx-sparkle',
    name: '闪光碎钻',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '密度', 'look', 0.3, 1.6, 0.01, 0.8), color('color', '颜色', '#f8fafc')])
  },
  {
    id: 'fx-snowfall',
    name: '飘雪',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '密度', 'look', 0.3, 1.6, 0.01, 0.8), range('speed', '速度', 'look', 0.3, 2.2, 0.01, 0.9)])
  },
  {
    id: 'fx-raindrop',
    name: '下雨',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '密度', 'look', 0.3, 1.6, 0.01, 0.85), range('speed', '速度', 'look', 0.4, 2.4, 0.01, 1.1)])
  },
  {
    id: 'fx-handheld',
    name: '手持晃',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '晃动', 'look', 0.04, 0.35, 0.01, 0.12), range('speed', '速度', 'look', 0.4, 2.5, 0.01, 1)])
  },
  {
    id: 'fx-zoomshake',
    name: '运镜抖动',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '幅度', 'look', 0.04, 0.3, 0.01, 0.12), range('speed', '速度', 'look', 0.4, 2.8, 0.01, 1.1)])
  },
  {
    id: 'fx-dynazoom',
    name: '动态推进',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '推进', 'look', 0.04, 0.35, 0.01, 0.14)])
  },
  {
    id: 'fx-rgbpulse',
    name: 'RGB脉冲',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '错位', 'look', 0.2, 1.6, 0.01, 0.7)])
  },
  {
    id: 'fx-filmburn',
    name: '胶片烧灼',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '灼烧', 'look', 0.2, 1.4, 0.01, 0.7)])
  },
  {
    id: 'fx-comicdot',
    name: '漫画网点',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '网点', 'look', 0.2, 1.4, 0.01, 0.65)])
  },
  {
    id: 'fx-progress',
    name: '底部进度',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([color('color', '颜色', '#fe2c55')])
  },
  {
    id: 'fx-strobe',
    name: '闪光灯',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '强度', 'look', 0.2, 1, 0.01, 0.55), range('speed', '速度', 'look', 0.6, 4, 0.01, 1.4)])
  },
  {
    id: 'fx-neonedge',
    name: '霓虹描边',
    category: 'viral',
    durationFrames: 150,
    // 颜色与粗细原来都写死（青色、8px），而且实现是「整幅画面染色后模糊」——
    // 那是一圈整体外扩的色边，不是描边。现在走高通拿真正的轮廓能量。
    params: motionTimeParams([
      range('amount', '光晕', 'look', 0.2, 1.5, 0.01, 0.5),
      range('size', '粗细', 'look', 4, 40, 1, 14),
      color('color', '颜色', '#22d3ee')
    ])
  },
  {
    id: 'fx-lightsweep',
    name: '扫光',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '亮度', 'look', 0.2, 1.4, 0.01, 0.7), range('speed', '速度', 'look', 0.3, 2.2, 0.01, 0.8)])
  },
  {
    id: 'fx-shockring',
    name: '冲击波',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '强度', 'look', 0.2, 1.4, 0.01, 0.75), range('speed', '速度', 'look', 0.3, 2.2, 0.01, 0.9)])
  },
  {
    id: 'fx-glitchbar',
    name: '色块故障',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '强度', 'look', 0.2, 1.4, 0.01, 0.7), range('speed', '速度', 'look', 0.4, 3, 0.01, 1.1)])
  },
  {
    id: 'fx-filmjump',
    name: '跳帧闪黑',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('speed', '速度', 'look', 0.5, 3, 0.01, 1.2)])
  },
  {
    id: 'fx-heatripple',
    name: '热浪',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '热度', 'look', 0.2, 1.4, 0.01, 0.65)])
  },
  {
    id: 'fx-pixelin',
    name: '像素显现',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams()
  },
  {
    id: 'fx-vhsjump',
    name: '信号跳动',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '强度', 'look', 0.2, 1.4, 0.01, 0.7), range('speed', '速度', 'look', 0.4, 3, 0.01, 1)])
  },
  {
    id: 'fx-softglow',
    name: '氛围光晕',
    category: 'viral',
    durationFrames: 150,
    // 原来没有阈值也没有扩散控件（写死 16px），而且没设混合模式 —— 就算不被覆盖，
    // 出来的也只是一张模糊副本，不是光。
    params: motionTimeParams([
      range('threshold', '亮度阈值', 'look', 0.2, 0.98, 0.01, 0.55),
      range('amount', '光晕', 'look', 0.2, 1.5, 0.01, 0.55),
      range('size', '扩散', 'look', 6, 64, 1, 26)
    ])
  },
  {
    id: 'fx-kaleido',
    name: '万花筒',
    category: 'filter',
    durationFrames: 150,
    params: [range('segments', '瓣数', 'look', 3, 16, 1, 6), range('rotate', '旋转', 'look', -180, 180, 1, 0)]
  },
  {
    id: 'fx-tile',
    name: '画面重复',
    category: 'filter',
    durationFrames: 150,
    params: [range('tiles', '份数', 'look', 2, 10, 1, 3)]
  },
  {
    id: 'fx-fisheye',
    name: '鱼眼',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1.2, 0.01, 0.45)]
  },
  {
    id: 'fx-swirl',
    name: '漩涡',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', -3, 3, 0.01, 1.2)]
  },
  {
    id: 'fx-ripple',
    name: '波纹',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '幅度', 'look', 0, 24, 1, 8), range('freq', '频率', 'look', 2, 24, 0.5, 10)]
  },
  {
    id: 'fx-bulge',
    name: '凸起',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.45)]
  },
  {
    id: 'fx-pinch',
    name: '收缩',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.45)]
  },
  {
    id: 'fx-glitch',
    name: '故障',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.35)]
  },
  {
    id: 'fx-vhs',
    name: '录像带',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.55)]
  },
  {
    id: 'fx-crt',
    name: '显像管',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.65)]
  },
  {
    id: 'fx-sketch',
    name: '素描',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 2, 0.01, 0.85)]
  },
  {
    id: 'fx-cartoon',
    name: '卡通',
    category: 'filter',
    durationFrames: 150,
    params: [range('levels', '色阶', 'look', 3, 10, 1, 5)]
  },
  {
    id: 'fx-thermal',
    name: '热成像',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 1)]
  },
  {
    id: 'fx-infrared',
    name: '红外',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 1)]
  },
  {
    id: 'fx-spotlight',
    name: '聚光',
    category: 'style',
    durationFrames: 150,
    params: [
      range('amount', '强度', 'look', 0, 1, 0.01, 0.75),
      range('radius', '范围', 'look', 0.1, 0.9, 0.01, 0.45),
      range('cx', '水平', 'transform', 0, 1, 0.01, 0.5),
      range('cy', '垂直', 'transform', 0, 1, 0.01, 0.5)
    ]
  },
  {
    id: 'fx-halftone',
    name: '半色调',
    category: 'filter',
    durationFrames: 150,
    params: [range('size', '网点', 'look', 3, 16, 1, 6)]
  },
  {
    id: 'fx-bloom',
    name: '绽放',
    category: 'style',
    durationFrames: 150,
    // 新增亮度阈值：原来是把**整幅**画面模糊后加色，暗部一起被抬亮，观感是起雾发灰
    // 而不是辉光。现在只让亮部绽放。
    params: [
      range('threshold', '亮度阈值', 'look', 0.2, 0.98, 0.01, 0.7),
      range('amount', '强度', 'look', 0, 1, 0.01, 0.7),
      range('size', '大小', 'look', 4, 48, 1, 18)
    ]
  },
  {
    id: 'fx-neon',
    name: '霓虹',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 2, 0.01, 0.8)]
  },
  {
    id: 'fx-tilt',
    name: '移轴',
    category: 'filter',
    durationFrames: 150,
    params: [
      range('amount', '虚化', 'look', 0, 1, 0.01, 0.7),
      range('band', '清晰带', 'look', 0.04, 0.4, 0.01, 0.18),
      range('cy', '位置', 'transform', 0, 1, 0.01, 0.5)
    ]
  },
  {
    id: 'fx-frost',
    name: '磨砂',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.45)]
  },
  {
    id: 'fx-prism',
    name: '棱镜',
    category: 'filter',
    durationFrames: 150,
    params: [range('offset', '偏移', 'look', 0, 20, 1, 6)]
  },
  {
    id: 'fx-oldfilm',
    name: '老电影',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.7)]
  },
  {
    id: 'fx-lightleak',
    name: '漏光',
    category: 'style',
    durationFrames: 150,
    params: [
      range('amount', '强度', 'look', 0, 1, 0.01, 0.45),
      select('side', '方向', 'look', 'right', [
        { value: 'right', label: '右侧' },
        { value: 'left', label: '左侧' },
        { value: 'top', label: '上方' }
      ])
    ]
  },
  {
    id: 'fx-comic',
    name: '漫画',
    category: 'filter',
    durationFrames: 150,
    params: [range('levels', '色阶', 'look', 3, 8, 1, 4)]
  },
  {
    id: 'fx-polar',
    name: '极坐标',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 1)]
  },
  {
    id: 'fx-temperature',
    name: '色温',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '冷暖', 'look', -1, 1, 0.01, 0.35)]
  },
  {
    id: 'fx-gamma',
    name: '伽马',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '伽马', 'look', 0.3, 2.2, 0.01, 0.7)]
  },
  {
    id: 'fx-highlights',
    name: '高光',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '高光', 'look', -1, 1, 0.01, -0.25)]
  },
  {
    id: 'fx-lift',
    name: '阴影提升',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '阴影', 'look', -0.5, 1, 0.01, 0.25)]
  },
  {
    id: 'fx-clarity',
    name: '清晰度',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '清晰', 'look', 0, 1.5, 0.01, 0.45)]
  },
  {
    id: 'fx-fade',
    name: '褪色',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.4)]
  },
  {
    id: 'fx-cinematic',
    name: '青橙电影',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.55)]
  },
  {
    id: 'fx-cyberpunk',
    name: '赛博朋克',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.65)]
  },
  {
    id: 'fx-lomo',
    name: '洛莫',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.7)]
  },
  {
    id: 'fx-xray',
    name: 'X 光',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 1)]
  },
  {
    id: 'fx-underwater',
    name: '水下',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.7)]
  },
  {
    id: 'fx-oilpaint',
    name: '油画',
    category: 'filter',
    durationFrames: 150,
    params: [range('radius', '笔触', 'look', 2, 12, 1, 3)]
  },
  {
    id: 'fx-crystallize',
    name: '结晶',
    category: 'filter',
    durationFrames: 150,
    params: [range('size', '晶体', 'look', 4, 40, 1, 14)]
  },
  {
    id: 'fx-motionblur',
    name: '运动模糊',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '长度', 'look', 1, 40, 1, 12), range('angle', '角度', 'look', -180, 180, 1, 0)]
  },
  {
    id: 'fx-radialblur',
    name: '旋转模糊',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1.5, 0.01, 0.45)]
  },
  {
    id: 'fx-zoomblur',
    name: '变焦模糊',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1.2, 0.01, 0.4)]
  },
  {
    id: 'fx-quadmirror',
    name: '四向镜像',
    category: 'filter',
    durationFrames: 150,
    params: [
      select('mode', '轴向', 'look', 'both', [
        { value: 'both', label: '四象限' },
        { value: 'h', label: '左右' },
        { value: 'v', label: '上下' }
      ])
    ]
  },
  {
    id: 'fx-tunnel',
    name: '隧道',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1.6, 0.01, 0.85)]
  },
  {
    id: 'fx-slice',
    name: '切片错位',
    category: 'filter',
    durationFrames: 150,
    params: [range('size', '条宽', 'look', 4, 48, 1, 18), range('amount', '错位', 'look', 0, 80, 1, 16)]
  },
  {
    id: 'fx-led',
    name: 'LED 点阵',
    category: 'filter',
    durationFrames: 150,
    params: [range('size', '格子', 'look', 3, 20, 1, 8)]
  },
  {
    id: 'fx-gameboy',
    name: '掌机',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '对比', 'look', 0, 1, 0.01, 0.2)]
  },
  {
    id: 'fx-tritone',
    name: '三色调',
    category: 'color',
    durationFrames: 150,
    params: [color('shadow', '暗部', '#1e1b4b'), color('mid', '中间', '#e11d48'), color('highlight', '亮部', '#fde68a')]
  },
  {
    id: 'fx-channelswap',
    name: '通道交换',
    category: 'color',
    durationFrames: 150,
    params: [
      select('mode', '通道', 'look', 'rbg', [
        { value: 'rbg', label: 'RBG' },
        { value: 'grb', label: 'GRB' },
        { value: 'bgr', label: 'BGR' }
      ])
    ]
  },
  {
    id: 'fx-dream',
    name: '柔光梦境',
    category: 'style',
    durationFrames: 150,
    // 扩散半径原来写死 10px（面板上压根没有这个控件），而且是目标画布的绝对像素 ——
    // 预览调好的柔光到导出时相对范围只剩 1/4。
    params: [
      range('threshold', '亮度阈值', 'look', 0.2, 0.98, 0.01, 0.5),
      range('amount', '强度', 'look', 0, 1, 0.01, 0.35),
      range('size', '扩散', 'look', 6, 64, 1, 26)
    ]
  },
  {
    id: 'fx-anamorphic',
    name: '变形光晕',
    category: 'style',
    durationFrames: 150,
    // 同上，原来模糊半径写死 18px
    params: [
      range('threshold', '亮度阈值', 'look', 0.2, 0.98, 0.01, 0.75),
      range('amount', '强度', 'look', 0, 1, 0.01, 0.7),
      range('size', '扩散', 'look', 6, 56, 1, 22)
    ]
  },
  {
    id: 'fx-frame',
    name: '画框',
    category: 'style',
    durationFrames: 150,
    params: [color('color', '颜色', '#f8fafc'), range('width', '宽度', 'look', 8, 80, 1, 28)]
  },
  {
    id: 'fx-dehaze',
    name: '去雾',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.45)]
  },
  {
    id: 'fx-splittone',
    name: '分离色调',
    category: 'color',
    durationFrames: 150,
    params: [
      color('shadow', '暗部', '#1d4ed8'),
      color('highlight', '亮部', '#f97316'),
      range('amount', '强度', 'look', 0, 1, 0.01, 0.45)
    ]
  },
  {
    id: 'fx-crossprocess',
    name: '交叉冲印',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.6)]
  },
  {
    id: 'fx-moonlight',
    name: '月光',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.7)]
  },
  {
    id: 'fx-sunset',
    name: '日落',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.6)]
  },
  {
    id: 'fx-pastel',
    name: '粉彩',
    category: 'color',
    durationFrames: 150,
    // 默认强度从 fxMore 取，别在这里另写一个数 —— 详见 PASTEL_DEFAULT_AMOUNT 的注释
    params: [range('amount', '强度', 'look', 0, 1, 0.01, PASTEL_DEFAULT_AMOUNT)]
  },
  {
    id: 'fx-metallic',
    name: '金属',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.7)]
  },
  {
    id: 'fx-ice',
    name: '冰色',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.65)]
  },
  {
    id: 'fx-matrix',
    name: '矩阵',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.85)]
  },
  {
    id: 'fx-noir',
    name: '黑色电影',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1.5, 0.01, 0.8)]
  },
  {
    id: 'fx-isolate',
    name: '保留单色',
    category: 'color',
    durationFrames: 150,
    params: [
      color('color', '保留色', '#ef4444'),
      range('range', '容差', 'look', 0.04, 0.6, 0.01, 0.22),
      range('gray', '其余变灰', 'look', 0, 1, 0.01, 1)
    ]
  },
  {
    id: 'fx-equalize',
    name: '均衡',
    category: 'color',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.7)]
  },
  {
    id: 'fx-barrel',
    name: '桶形畸变',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.35)]
  },
  {
    id: 'fx-pincushion',
    name: '枕形畸变',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.35)]
  },
  {
    id: 'fx-echo',
    name: '重影',
    category: 'filter',
    durationFrames: 150,
    params: [range('offset', '偏移', 'look', 2, 48, 1, 14), range('amount', '强度', 'look', 0, 1, 0.01, 0.4)]
  },
  {
    id: 'fx-hologram',
    name: '全息',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.7)]
  },
  {
    id: 'fx-fog',
    name: '雾',
    category: 'style',
    durationFrames: 150,
    params: [range('amount', '浓度', 'look', 0, 1, 0.01, 0.45)]
  },
  {
    id: 'fx-popart',
    name: '波普',
    category: 'filter',
    durationFrames: 150,
    params: [range('levels', '色阶', 'look', 2, 6, 1, 3)]
  },
  {
    id: 'fx-blueprint',
    name: '蓝图',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.9)]
  },
  {
    id: 'fx-radialchroma',
    name: '径向色差',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '偏移', 'look', 0, 24, 1, 8)]
  },
  {
    id: 'fx-watercolor',
    name: '水彩',
    category: 'filter',
    durationFrames: 150,
    params: [range('radius', '晕开', 'look', 1, 12, 1, 4)]
  },
  {
    id: 'fx-hexcell',
    name: '六边像素',
    category: 'filter',
    durationFrames: 150,
    params: [range('size', '格子', 'look', 6, 36, 1, 16)]
  },
  {
    id: 'fx-security',
    name: '监控',
    category: 'filter',
    durationFrames: 150,
    params: [range('amount', '强度', 'look', 0, 1, 0.01, 0.7)]
  },
  {
    id: 'fx-filmborder',
    name: '胶片齿孔',
    category: 'style',
    durationFrames: 150,
    params: [range('width', '边宽', 'look', 16, 72, 1, 36)]
  },
  {
    /**
     * 望远镜 / 单筒镜。
     *
     * 原来这里是 `params: []` —— 一个可调参数都没有，半径、位置、形状全写死在绘制里，
     * 用户选上它之后面板是空的。而它的实现也只是一块挖了两个洞的黑挡板，没有「放大」。
     * 现在参数化：目镜大小、双筒间距、放大倍数、羽化、渐晕、位移都能调，
     * 并支持单筒（狙击镜 / 探店特写用）与十字准线。
     */
    id: 'fx-binocular',
    name: '望远镜',
    category: 'style',
    durationFrames: 150,
    params: [
      range('zoom', '放大倍数', 'look', 1, 4, 0.05, 1.6),
      // 半径与间距都是「相对短边」的比例，所以横屏竖屏切换时目镜大小不变
      range('radius', '目镜大小', 'look', 0.06, 0.62, 0.01, 0.3),
      toggle('single', '单筒（狙击镜）', 'look', false),
      range('gap', '双筒间距', 'look', 0, 0.95, 0.01, 0.34),
      range('feather', '边缘羽化', 'look', 0, 0.6, 0.01, 0.12),
      range('vignette', '目镜渐晕', 'look', 0, 1, 0.01, 0.45),
      range('offsetX', '水平位移', 'transform', -0.5, 0.5, 0.005, 0),
      range('offsetY', '垂直位移', 'transform', -0.5, 0.5, 0.005, 0),
      color('maskColor', '镜筒颜色', '#000000'),
      toggle('crosshair', '十字准线', 'look', false),
      color('crossColor', '准线颜色', '#e5e7eb')
    ]
  },
  {
    id: 'fx-godrays',
    name: '丁达尔',
    category: 'style',
    durationFrames: 150,
    // 原来只有一个「强度」，而且实现是「整帧模糊 + 偏移 + 缩放」—— 既不径向、
    // 也和光源位置无关，根本不是丁达尔。现在按画面最亮处做径向涂抹。
    params: [
      range('threshold', '亮度阈值', 'look', 0.2, 0.98, 0.01, 0.78),
      range('amount', '强度', 'look', 0, 1, 0.01, 0.7),
      range('size', '柔化', 'look', 6, 56, 1, 24)
    ]
  },
  {
    id: 'fx-redflash',
    name: '警示红闪',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '强度', 'look', 0.15, 1, 0.01, 0.55), range('speed', '速度', 'look', 0.4, 3, 0.01, 1.1)])
  },
  {
    id: 'fx-goldflash',
    name: '金句闪',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '强度', 'look', 0.15, 1, 0.01, 0.5), range('speed', '速度', 'look', 0.4, 3, 0.01, 1)])
  },
  {
    id: 'fx-sidefade',
    name: '两侧压暗',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '压暗', 'look', 0.2, 1, 0.01, 0.65)])
  },
  {
    id: 'fx-letterboxth',
    name: '口播宽银幕',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '条高', 'look', 0.04, 0.18, 0.01, 0.1)])
  },
  {
    id: 'fx-softpulse',
    name: '呼吸光晕',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '光晕', 'look', 0.15, 1, 0.01, 0.45), range('speed', '速度', 'look', 0.3, 2.2, 0.01, 0.8)])
  },
  {
    id: 'fx-scanbar',
    name: '扫描条',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '亮度', 'look', 0.2, 1, 0.01, 0.55), range('speed', '速度', 'look', 0.3, 2.4, 0.01, 0.9)])
  },
  {
    id: 'fx-nudgezoom',
    name: '轻推近',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '推进', 'look', 0.03, 0.22, 0.01, 0.08)])
  },
  {
    id: 'fx-snapzoom',
    name: '快推回',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '冲击', 'look', 0.04, 0.3, 0.01, 0.12), range('speed', '速度', 'look', 0.5, 3, 0.01, 1.3)])
  },
  {
    id: 'fx-cornerburn',
    name: '四角压暗',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '压暗', 'look', 0.2, 1, 0.01, 0.7)])
  },
  {
    id: 'fx-impactflash',
    name: '冲击闪环',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '强度', 'look', 0.2, 1.2, 0.01, 0.7), range('speed', '速度', 'look', 0.4, 2.8, 0.01, 1)])
  },
  {
    id: 'fx-rgbglitch',
    name: 'RGB故障闪',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '错位', 'look', 0.2, 1.4, 0.01, 0.7), range('speed', '速度', 'look', 0.5, 3, 0.01, 1.2)])
  },
  {
    id: 'fx-splitwipe',
    name: '中缝开幕',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '缝宽', 'look', 0.02, 0.2, 0.01, 0.06)])
  },
  {
    id: 'fx-colwipe',
    name: '竖条擦开',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '条数', 'look', 4, 14, 1, 8)])
  },
  {
    id: 'fx-papergrain',
    name: '纸感颗粒',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '颗粒', 'look', 0.15, 1, 0.01, 0.45)])
  },
  {
    id: 'fx-softiris',
    name: '圆形压暗',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '范围', 'look', 0.2, 1, 0.01, 0.55)])
  },
  {
    id: 'fx-beatdim',
    name: '卡点压暗',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '压暗', 'look', 0.1, 0.8, 0.01, 0.35), range('speed', '速度', 'look', 0.4, 3, 0.01, 1.1)])
  },
  {
    id: 'fx-crashzoom',
    name: '冲击变焦',
    category: 'motion',
    durationFrames: 90,
    params: motionTimeParams([range('amount', '幅度', 'look', 0.08, 0.45, 0.01, 0.22)])
  },
  {
    id: 'fx-slowpush',
    name: '缓慢推近',
    category: 'motion',
    durationFrames: 180,
    params: motionTimeParams([range('amount', '幅度', 'look', 0.04, 0.32, 0.01, 0.12)])
  },
  {
    id: 'fx-crashout',
    name: '急速拉远',
    category: 'motion',
    durationFrames: 90,
    params: motionTimeParams([range('amount', '幅度', 'look', 0.08, 0.45, 0.01, 0.2)])
  },
  {
    id: 'fx-breathezoom',
    name: '呼吸变焦',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '幅度', 'look', 0.03, 0.22, 0.01, 0.08), range('speed', '速度', 'look', 0.2, 2.4, 0.01, 0.7)])
  },
  {
    id: 'fx-focuspunch',
    name: '焦点冲击',
    category: 'motion',
    durationFrames: 90,
    params: motionTimeParams([range('amount', '冲击', 'look', 0.08, 0.4, 0.01, 0.18)])
  },
  {
    id: 'fx-camshake',
    name: '镜头震动',
    category: 'motion',
    durationFrames: 90,
    params: motionTimeParams([range('amount', '幅度', 'look', 0.04, 0.4, 0.01, 0.16), range('speed', '速度', 'look', 0.5, 4, 0.01, 1.4)])
  },
  {
    id: 'fx-landshake',
    name: '落地一震',
    category: 'motion',
    durationFrames: 75,
    params: motionTimeParams([range('amount', '力度', 'look', 0.06, 0.4, 0.01, 0.18)])
  },
  {
    id: 'fx-whippan',
    name: '甩镜',
    category: 'motion',
    durationFrames: 60,
    params: motionTimeParams([
      select('dir', '方向', 'look', 'left', [
        { value: 'left', label: '向左' },
        { value: 'right', label: '向右' }
      ])
    ])
  },
  {
    id: 'fx-tiltsway',
    name: '倾斜摆动',
    category: 'motion',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '角度', 'look', 2, 16, 0.5, 6), range('speed', '速度', 'look', 0.15, 2, 0.01, 0.55)])
  },
  {
    id: 'fx-handmicro',
    name: '手持微晃',
    category: 'motion',
    durationFrames: 180,
    params: motionTimeParams([range('amount', '晃动', 'look', 0.02, 0.2, 0.01, 0.07), range('speed', '速度', 'look', 0.3, 2, 0.01, 0.8)])
  },
  {
    id: 'fx-whitehit',
    name: '白闪冲击',
    category: 'viral',
    durationFrames: 45,
    params: motionTimeParams([range('amount', '亮度', 'look', 0.2, 1, 0.01, 0.75)])
  },
  {
    id: 'fx-chromapulse',
    name: '色差脉冲',
    category: 'viral',
    durationFrames: 90,
    params: motionTimeParams([range('amount', '错位', 'look', 0.2, 1.5, 0.01, 0.7), range('speed', '速度', 'look', 0.4, 3, 0.01, 1.1)])
  },
  {
    id: 'fx-glitchcut',
    name: '故障闪切',
    category: 'viral',
    durationFrames: 75,
    params: motionTimeParams([range('amount', '强度', 'look', 0.2, 1.5, 0.01, 0.75), range('speed', '速度', 'look', 0.5, 3.5, 0.01, 1.3)])
  },
  {
    id: 'fx-speedtrail',
    name: '速度残影',
    category: 'viral',
    durationFrames: 90,
    params: motionTimeParams([
      range('amount', '拖尾', 'look', 0.2, 1.6, 0.01, 0.8),
      select('dir', '方向', 'look', 'left', [
        { value: 'left', label: '向左' },
        { value: 'right', label: '向右' }
      ])
    ])
  },
  {
    id: 'fx-timefreeze',
    name: '时间冻结',
    category: 'viral',
    durationFrames: 75,
    params: motionTimeParams([range('amount', '压暗', 'look', 0.15, 1, 0.01, 0.55)])
  },
  {
    id: 'fx-hitzoom',
    name: '卡点缩放',
    category: 'motion',
    durationFrames: 120,
    params: motionTimeParams([range('amount', '幅度', 'look', 0.04, 0.3, 0.01, 0.12), range('speed', '速度', 'look', 0.4, 3, 0.01, 1.15)])
  },
  {
    id: 'fx-zoomradial',
    name: '径向模糊',
    category: 'viral',
    durationFrames: 90,
    params: motionTimeParams([range('amount', '强度', 'look', 0.15, 1.4, 0.01, 0.65)])
  },
  {
    id: 'fx-followspot',
    name: '聚光追光',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '压暗', 'look', 0.2, 1, 0.01, 0.7), range('speed', '速度', 'look', 0.2, 2, 0.01, 0.6)])
  },
  {
    id: 'fx-warmleak',
    name: '光晕漏光',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '亮度', 'look', 0.15, 1.4, 0.01, 0.7), range('speed', '速度', 'look', 0.2, 2, 0.01, 0.55)])
  },
  {
    id: 'fx-edgeburn',
    name: '胶片烧灼',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '灼烧', 'look', 0.2, 1.4, 0.01, 0.7), range('speed', '速度', 'look', 0.2, 2.2, 0.01, 0.7)])
  },
  {
    id: 'fx-oldtv',
    name: '老电视抖动',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '强度', 'look', 0.15, 1.4, 0.01, 0.7), range('speed', '速度', 'look', 0.3, 2.8, 0.01, 1)])
  },
  {
    id: 'fx-softmist',
    name: '雾气柔光',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '浓度', 'look', 0.15, 1.3, 0.01, 0.55)])
  },
  {
    id: 'fx-rainsilk',
    name: '雨丝叠层',
    category: 'viral',
    durationFrames: 150,
    params: motionTimeParams([range('amount', '密度', 'look', 0.2, 1.6, 0.01, 0.8), range('speed', '速度', 'look', 0.4, 2.6, 0.01, 1.1)])
  },
  {
    id: 'fx-dustmotes',
    name: '粒子扬尘',
    category: 'viral',
    durationFrames: 180,
    params: motionTimeParams([range('amount', '密度', 'look', 0.2, 1.6, 0.01, 0.75), range('speed', '速度', 'look', 0.15, 1.8, 0.01, 0.45)])
  },
  // 网感口播包装（fxZen.ts）：聚焦虚线框 / 环绕文字 / 出框相框 / 样机框
  ...ZEN_EFFECT_ASSETS,
  // 病毒式竖屏图文片（fxReel.ts）：单色底 / 马克笔高亮 / 剪贴贴纸 / 幽灵词墙 / 刻字 / 数字滚动
  ...REEL_EFFECT_ASSETS,
  // 并列句九种排版（fxList.ts）
  ...LIST_EFFECT_ASSETS,
  // 网感口播包装第二辑（fxWanggan.ts）：撕版缩图 / 文字先出再露脸 / 圆头像气泡 / 大字压人 / 旋转三卡 / 拼贴空间
  ...WG_EFFECT_ASSETS,
  // 网感第三辑（fxWgOpen.ts）：开场黄金三秒与空间招式逐招复刻
  ...WG_OPEN_ASSETS,
  // 高级感橱窗 A（fxWgPackA.ts）：紫波纹 / healthy / $200K / 十字照片墙 / 进度条 / 设计选区 / 半调卡 / 头像簇
  ...WG_PACKA_ASSETS,
  // 高级感橱窗 B（fxWgPackB.ts）：胶囊堆叠 / 三卡三层字 / 白圆窗 / 分屏金字 / LUXURY 图卡条 / 杂志卡 / 茶叶图卡
  ...WG_PACKB_ASSETS,
  // 口播包装（fxShiyi.ts，学自参考成片）：缩窗 / 卡片 / 圆头像 / 多画面 / 双头像 / 速度线推近 / 虚化面板 / 搜索框 / 换背景 / 放射光 / 纸纹底 / 发光描边 / 头后大字
  ...SY_EFFECT_ASSETS,
  // 人物聚焦（fxEb1.ts）：画面效果，面板里单独一栏「人物聚焦」
  ...EB1_EFFECT_ASSETS,
  // 人物聚焦 整片版式底板（fxEb1Deck.ts）：纸上留白 / 实验笔记 / 手帐日常，一条盖住整段口播，也在「人物聚焦」一栏
  ...CASE_ASSETS,
  ...EB1_DECK_ASSETS,
  // 人像排版（fxEb2.ts）：口播排版，面板里单独一栏「人像排版」
  ...EB2_EFFECT_ASSETS,
  // 人像排版 第二批（fxEb2b.ts）：破框 / 头顶大标题 / 画面主次 / 物品清单 / 人后图形 / 文档讲解 / 封面
  ...EB2B_EFFECT_ASSETS,
  // 人像排版 整片版式底板（fxEb2Deck.ts）：工业说明书 / 教辅讲义 / 封面专题，一条盖住整段口播，也在「人像排版」一栏
  ...EB2_DECK_ASSETS,
  // 多层版式（fxEb3.ts）：第一种剪辑风格：浅色方格纸底 + 顶部标题 + 中间素材 + 底部人物
  ...EB3_EFFECT_ASSETS,
  // 多层版式 风格 1 的元件车间（fxEb3s1.ts / fxEb3s1Zone.ts）：版式、片头、片尾、章节卡、整屏重点、点缀 + 素材区的各种内容
  ...EB3S1_EFFECT_ASSETS,
  ...EB3S1_ZONE_ASSETS,
  // 多层版式 风格 2 的元件车间（fxEb3s2.ts / fxEb3s2Dock.ts）：氛围、推近、冲击、章节、片头、片尾、身份条、进度条、反应贴、批注 + 人头下方叠加区的各种内容
  ...EB3S2_EFFECT_ASSETS,
  // 多层版式 风格 3 的元件车间（fxEb3s3*.ts）：舞台（背景处理 + 人物边）、身后层（素材 / 巨字 / 数字 / 图形 / 跑马灯）、身前层（重点卡 / 标签）、片头、章节、片尾
  ...EB3S3_EFFECT_ASSETS,
  // 多层版式 风格 4 的元件车间（fxEb3s4*.ts）：移出 / 推移 / 收进窗口 / 让出半屏 / 缩到角落 / 穿进去 / 翻过去 / 标题卡 / 片头 / 片尾
  ...EB3S4_EFFECT_ASSETS,
  // 多层版式 风格 5 的元件车间（fxEb3s5*.ts）：动效舞台 / 片头 / 片尾 / MG 图表、大数字、流程、对比、清单 / 图形转场 / 动效装饰
  ...EB3S5_EFFECT_ASSETS,
  // 多层版式 风格 6 补充元件（fxEb3s6.ts）：大数字花章 / 双贴纸对比 / 金句斜带 / 盖章 / 片尾海报（其余在 fxEb3c / fxEb3d）
  ...EB3S6_EFFECT_ASSETS,
  // 多层版式 各风格共用（fxEb3Src.ts）：透明口播垫背景
  ...EB3SRC_EFFECT_ASSETS,
  // 多层版式 风格 7 补充元件（fxEb3s7.ts）：光带清单 / 云上大数字 / 前后对比 / 云朵金句 / 片尾（其余在 fxEb3e）
  ...EB3S7_EFFECT_ASSETS,
  // 多层版式 风格 6 / 7 第二批（fxEb3s6b / fxEb3s7b.ts）：版式（主画面从边框变形成别的排法）/ 标注 / 时间轴 / 跑马字带 / 气泡 / 评分
  ...EB3S6B_EFFECT_ASSETS,
  ...EB3S7B_EFFECT_ASSETS,
  // 多层版式 风格 8（fxEb3s8.ts）：火花卡片舞台 + 格子内容 + 章节页 / 闪电转场 / 片尾
  ...EB3S8_EFFECT_ASSETS,
  // 多层版式 风格 9 第二批（fxEb3s9.ts）：拼贴版式 / 便签 / 票根 / 照片对比 / 手账清单 / 胶带字条 / 片尾
  ...EB3S9_EFFECT_ASSETS,
  // 多层版式 风格 11 第二批（fxEb3s11.ts）：海报版式 / 大数字 / 索引清单 / 黑白对比 / 金句 / 条码标签 / 跑马字带 / 片尾
  ...EB3S11_EFFECT_ASSETS,
  // 多层版式 第二批（fxEb3b.ts）：背后素材 / 主画面移出推移 / 动效剪辑
  ...EB3B_EFFECT_ASSETS,
  // 多层版式 第三批（fxEb3c.ts）：花爆海报
  ...EB3C_EFFECT_ASSETS,
  // 多层版式 第四批（fxEb3d.ts）：花爆海报的整套剪辑元件（边框 / 素材贴纸 / 重点字 / 清单 / 网点转场）
  ...EB3D_EFFECT_ASSETS,
  // 多层版式 第五批（fxEb3e.ts）：绿野光带（草地窗框 / 光带 / 背后大字 / 卡片 / 花字 / 云朵转场）
  ...EB3E_EFFECT_ASSETS,
  // 多层版式 第六批（fxEb3f.ts）：纸片拼贴（纸页窗框 / 剪报字 / 纸片素材 / 模切贴纸 / 指针清单 / 纸张转场 / 纸片人章节页）
  ...EB3F_EFFECT_ASSETS,
  // 多层版式 第七批（fxEb3g.ts）：红版镂空（主画面 / 素材 / 大字 / 清单 / 字幕都从一张红版上挖出来）
  ...EB3G_EFFECT_ASSETS,
  // 多层版式 第八批（fxEb3h.ts）：黑白显影（黑白转场 / 入场出场显影 / 素材卡 / 黑白标题 / 海报栏）
  ...EB3H_EFFECT_ASSETS,
  // 多层版式 第九批（fxEb3i.ts）：热像拼接（主画面切条错开只平移、素材放大入场缩小出场、热成像 + 故障、字幕拼进标签纸）
  ...EB3I_EFFECT_ASSETS,
  // 多层版式 风格 25（fxEb3City.ts）：城市插画海报
  ...EB3CITY_EFFECT_ASSETS,
  // 多层版式 第十批（fxEb3j.ts）：机械罗盘（立体机械钟表、指针弹射素材卡、四角拆主画面、主画面逆时针飞进飞出）
  ...EB3J_EFFECT_ASSETS,
  // 多层版式 第十一批（fxEb3k.ts）：点开文件夹（正箭头光标点文件夹弹出红字 / 素材，圆形主画面，字幕嵌在格子里）
  ...EB3K_EFFECT_ASSETS,
  // 多层版式 第十二批（fxEb3l.ts）：多米诺（每句字幕骨牌从右到左立起来，卡片顶上加对面色滤镜的主画面，字长在卡片上方）
  ...EB3L_EFFECT_ASSETS,
  // 多层版式 第十三批（fxEb3m.ts）：涂鸦房间（背景隔几帧重画成手绘水粉涂鸦，重点词 / 素材在人身后、头顶上方出现）
  ...EB3M_EFFECT_ASSETS,
  // 多层版式 第十四批（fxEb3n.ts）：线描波浪（纸上排线画，每个元素外面一圈波浪轮廓的排线，各占一块不重叠）
  ...EB3N_EFFECT_ASSETS,
  // 多层版式 第十五批（fxEb3o.ts）：斜切字海报（背后斜切大字 / 素材，中间主画面 + 不含头的小窗，前面压在身体上的斜切字）
  ...EB3O_EFFECT_ASSETS,
  // 多层版式 第十六批（fxEb3p.ts）：复古印刷海报（画布纹理纸 + 两三色油墨，大标题、棋盘格舞台、圆角便当格素材、竖排油墨色块重点字、胶囊字幕）
  ...EB3P_EFFECT_ASSETS,
  // 多层版式 第十七批（fxEb3q.ts）：漫画分格（上面大小不一的矩形分格装主画面裁切 / 素材，版式连续变形，字幕嵌在格子缝里，下面同宽大标题）
  ...EB3Q_EFFECT_ASSETS,
  // 多层版式 第十八批（fxEb3r.ts）：大字镶嵌（字幕拆成上下两行大小字放中间，带框主画面 / 素材 / 自带矩形底的关键词镶嵌在周围）
  ...EB3R_EFFECT_ASSETS,
  // 多层版式 风格 26（fxEb3Caution.ts）：红底人像海报（白纸细框 + 细体大标题，红底抠像人 / 素材原画大图，右对齐两行大字字幕，眼睛裁切 + 页码胶囊）
  ...EB3CAUTION_EFFECT_ASSETS,
  // 多层版式 风格 29（fxEb3Popdoodle.ts）：彩色涂鸦边（圆角细框里的主画面 / 素材，框角、框线和背景四周长满平涂粗描边的卡通涂鸦，中间空着）
  ...EB3POP_EFFECT_ASSETS,
  // 多层版式 风格 31（fxEb3Halftone.ts）：波点框（主画面 / 素材 / 字都是框、各占一块，统一从零放大入场、缩到零出场；框外动态珊瑚红网点，离框越近越大越密）
  ...EB3HT_EFFECT_ASSETS,
  // 多层版式 风格 33（fxEb3Snackbox.ts）：甜点包装盒（橙红底上摊开的米白包装盒，墨绿 + 朱红线稿，内容都嵌在盒面里，小花 / 小动物 / 甜点装饰）
  ...EB3BOX_EFFECT_ASSETS,
  // 多层版式 风格 35（fxEb3Sweetwin.ts）：甜品造型窗（橙红底 + 小花墙纸，内容嵌在萌物 / 甜品造型的窗里：猫耳牌标题、兔子窗主画面、蛋糕窗素材、饼干字幕、大花重点词）
  ...EB3SW_EFFECT_ASSETS,
  // 风格 47 靛蓝浪涌（fxEb3Tide.ts）
  ...EB3TIDE_EFFECT_ASSETS,
  // 风格 46 蓝线制图（fxEb3Draft.ts）
  ...EB3DRAFT_EFFECT_ASSETS,
  // 多层版式 风格 45（fxEb3NordMetro.ts）：青绿线路图（霓虹海报九色系列）
  ...EB3NMETRO_EFFECT_ASSETS,
  // 多层版式 风格 43（fxEb3NordTunnel.ts）：橙色隧道（霓虹海报九色系列）
  ...EB3NTUN_EFFECT_ASSETS,
  // 多层版式 风格 42（fxEb3NordList.ts）：红色名单（霓虹海报九色系列）
  ...EB3NLIST_EFFECT_ASSETS,
  // 多层版式 风格 41（fxEb3NordXerox.ts）：黄色复印（霓虹海报九色系列）
  ...EB3NXER_EFFECT_ASSETS,
  // 多层版式 风格 40（fxEb3NordWave.ts）：青色水纹（霓虹海报九色系列）
  ...EB3NWAVE_EFFECT_ASSETS,
  // 多层版式 风格 39（fxEb3NordSlice.ts）：琥珀切条（霓虹海报九色系列）
  ...EB3NSLICE_EFFECT_ASSETS,
  // 多层版式 风格 38（fxEb3NordTicker.ts）：粉色跑马灯（霓虹海报九色系列）
  ...EB3NTICK_EFFECT_ASSETS,
  // 多层版式 风格 37（fxEb3NordSlash.ts）：绿色斜切（霓虹海报九色系列）
  ...EB3NSLASH_EFFECT_ASSETS,
  // 多层版式 风格 44（fxEb3NordWheel.ts）：紫色轮盘（霓虹海报九色系列；左边矩形主画面 + 下面字幕，右边半个轮盘上一圈 3:4 卡片，讲到哪转到哪、停住带回弹）
  ...EB3NWHEEL_EFFECT_ASSETS,
  // 多层版式 风格 22（fxEb3s.ts）：日历（日历卡片，上面显示区放当前内容，天号格子里是内容缩略图，光标点哪天切到哪天，显示区下面一行字幕，底部标题 + 页码）
  ...EB3S_EFFECT_ASSETS,
  // 多层版式 风格 24（fxEb3t.ts）：漫画海报（白纸上错落的细黑框画面格，平时原色、入场 / 换版式时先黑白网点再显影，字幕打在署名栏里，拟声关键词，右下角粗大标题）
  ...EB3T_EFFECT_ASSETS,
  // 多层版式 风格 27（fxEb3Sketch.ts）：手绘蓝笔（米色纸上圆珠笔速写的一页：标题 / 主画面 / 素材 / 重点字 / 字幕都在抖动的手绘框里，抠像人身后手绘背景，框之间画涂鸦）
  ...EB3SKETCH_EFFECT_ASSETS,
  // 多层版式 风格 30（fxEb3Duo.ts）：双色海报（两色海报轮播，每换一页整张反色、墨团涨满；顶上撑满的大标题、两色抠像人 + 头两边小词、底下两行大字字幕、重点词页、墨团素材框、墨团涂鸦）
  ...EB3DUO_EFFECT_ASSETS,
  // 多层版式 风格 32（fxEb3Cloud.ts）：祥云镂空（正红剪纸上镂空的主画面 / 素材 / 重点词 / 字幕矩形窗，各占一块不重叠；米白祥云贴在空当里慢慢飘）
  ...EB3CLOUD_EFFECT_ASSETS,
  // 多层版式 风格 34（fxEb3Oil.ts）：厚涂油画（亮色油画布 + 厚涂大字标题 / 重点词，抠像人画成油画带奶白颜料边，素材刷成带厚涂边框的油画，厚涂字幕，空白处厚涂兔子 / 小花）
  ...EB3OIL_EFFECT_ASSETS,
  // 多层版式 风格 36（fxEb3Vinyl.ts）：黑胶唱片（三张唱片一列，封套封面是主画面 + 侧条标题、滤镜各不同；中间唱片顺时针转着刻出字幕，上面唱片抽出来印素材，下面唱片抽出来印重点词）
  ...EB3VINYL_EFFECT_ASSETS,
  // 多层版式 风格 48（fxEb3Ceramic.ts）：釉粉瓷展（陶艺展海报：粉色孔版颗粒 + 白瓷盘里的粉色颗粒主画面，字幕一字一块烧在瓷砖上，黑框排版重点词，素材落成大瓷砖，青色小标签）
  ...EB3CERAMIC_EFFECT_ASSETS,
  // 多层版式 风格 28（fxEb3Envelope.ts）：信封（渐变背景上的牛皮纸信封，前片第一行字幕 + 带遮罩的主画面，标题信露在口上，素材 / MG / 关键词 / 重点句从标题信后面往上弹出，都印在纸上）
  ...EB3ENV_EFFECT_ASSETS,
  // 多层版式 风格 49（fxEb3Pixmap.ts）：像素地图桌面（淡蓝网格桌面，叠纸复古窗口卡 + 红色地图钉装主画面 / 素材，键帽标题按下翻成关键词，对话气泡里打字幕，鼠标箭头点开每样东西，四周积木像素方块）
  ...EB3PIX_EFFECT_ASSETS,
  // 多层版式 风格 50（fxEb3Stopmo.ts）：定格拼贴（黄色横线便签纸上一颗抠出来的大头以嘴为中心左右摇晃，低帧率一跳一跳的定格动画；大字一行行蹦出来，素材进手绘笔记本电脑 / 窗口卡 / 贴纸 / 拍立得）
  ...EB3STOPMO_EFFECT_ASSETS,
  ...EB3ENGRAVE_EFFECT_ASSETS,
  ...EB3CUTMAT_EFFECT_ASSETS,
  ...EB7SCI_EFFECT_ASSETS,
  ...EB3FLOATHEAD_EFFECT_ASSETS,
  // 简约演示 / 律动图文 风格 1（fxCleanStyles.ts，零件在 fxClean*.ts）：素白讲述 / 规整律动
  ...CLEAN_EFFECT_ASSETS,
  // 简约演示 风格2「光影叙事」（fxEr1s2.ts）：电影调色 + 2.5D 视差 + 人身后的大字
  ...ER1S2_EFFECT_ASSETS,
  // 简约演示 风格3「双色海报」（fxEr1s3.ts，零件在 fxR3*.ts，也单独放在动效窗口「双色海报」五类）
  ...ER1S3_EFFECT_ASSETS,
  // 简约演示 风格4「霓光快剪」（fxEr1s4.ts，零件在 fxR4Parts.ts）
  ...ER1S4_EFFECT_ASSETS,
  // 律动图文 风格2「便利签」（fxNoteStyle.ts，零件在 fxNote*.ts，也单独放在动效窗口「便利签」几类）
  ...ER2S2_EFFECT_ASSETS,
  ...BOARD_EFFECTS,
  ...FINANCE_EFFECTS,
  // 律动图文 风格5「白卡讲解」（fxWcardStyle.ts，卡片在 fxWcardCards.ts；动效窗口 / 贴纸动画「白卡讲解」可单独用）
  ...WCARD_EFFECTS,
  // 律动图文 风格6「手绘讲解台」（fxHdStyle.ts，版式 fxHdLayouts.ts，内容 fxHdCards / fxHdWords / fxHdTopics.ts）
  ...HAND_EFFECTS,
  // 律动图文 风格7「手绘卡片」（fxSketchCard.ts）
  ...SK_EFFECTS,
  // 律动图文 风格8「橙色章节卡」（fxOrangeCard.ts）
  ...OC_EFFECTS,
  ...PX_EFFECTS,
  ...PUSH_EFFECTS,
  ...TRACK_SOFT_EFFECTS,
  ...GLASS_EFFECTS,
  ...AI_DEPTH_FX_ASSETS,
  ...R1_REELS_ASSETS,
  ...VLOG_ASSETS,
  ...E10_REF_ASSETS, ...E10_FRAME_ASSETS, ...E10H_ASSETS, ...E2T_ASSETS, ...E11_ASSETS, ...E12_ASSETS, ...EB8_MV_ASSETS,
  // 三维动效 三维天体：太阳、八大行星、月球（fxEb7Planets.ts，WebGL 逐像素求交 + 随包贴图）
  ...EB7_EFFECT_ASSETS,
  // 三维动效 风格21「AI 剪辑大测评」整片舞台（fxEb7Arena.ts，WebGL2 三维大画布，渲染在 fxEb7ArenaGl.ts）
  ...EB7A_EFFECT_ASSETS,
  // 三维动效 风格4「口播 MG」的 MG 零件（fxEb7Mg.ts）：和动效窗口 eb7m- 同一份画法，面板上也在「三维动效」一栏
  ...EB7M_EFFECT_ASSETS,
  // 三维动效 风格6「SaaS 网页动效」的零件（fxEb7Saas*.ts）：和动效窗口 eb7p- 同一份画法，面板上单独一栏「三维动效 · SaaS 网页动效」
  ...EB7P_EFFECT_ASSETS,
  ...EB7D_EFFECT_ASSETS,
  // 三维动效 风格8「发布会大字」的零件（fxEb7Key*.ts）：和动效窗口 eb7k- 同一份画法，面板上单独一栏「三维动效 · 发布会大字」
  ...EB7K_EFFECT_ASSETS,
  // 三维动效 风格16「青柠手绘」的零件（fxEb7Hand*.ts）：和动效窗口 eb7h- 同一份画法，面板上单独一栏「三维动效 · 青柠手绘」
  ...EB7H_EFFECT_ASSETS,
  // 三维动效 风格18「3D 科技金融卡」（fxEb7Tf*.ts）：卡片 + 版式 + 主画面底板，和动效窗口 eb7t- 同一份画法，面板上单独一栏「三维动效 · 3D 科技金融卡」
  ...EB7T_EFFECT_ASSETS, ...E7_DOC_ASSETS, ...E7_REMAKE_ASSETS,
  // 宣传展示 风格47「软件教程」的镜头（fxEb6Tutorial.ts）：只改录屏这一层的缩放和位置（foldTransform 里），没有 painter
  ...EB6TUT_EFFECT_ASSETS,
  // 三维动效 风格17「火柴人故事」的镜头（fxEb7Story.ts）：插画推近 / 拉远 / 摇镜，只改整层变换（foldTransform 里）
  ...STORY_EFFECT_ASSETS,
  // 插画叙事 风格 1（fxEb4Fish.ts）：说话的鱼（不出镜视频：纸上蓝色网点版画的鱼，嘴巴跟着字幕一张一合，字幕 / 素材 / 关键词按鱼的姿势各占一块。分类借 eb3 走同一套分发，面板上单独一栏「插画叙事」）
  ...EB4FISH_EFFECT_ASSETS,
  // 节奏快切 风格 1（fxEb5Frenzy.ts）：疯狂快闪（背景原画不动，只有抠出来的人换滤镜 / 白闪 / 长出元素，标题夹在背景和人之间，没有字幕。分类借 eb3 走同一套分发，面板上单独一栏「节奏快切」）
  ...EB5FRENZY_EFFECT_ASSETS,
  ...EB5FILTER_EFFECT_ASSETS,
  // 节奏快切 风格 4 起（fxEb5Beat.ts）：卡点风格（胶片闪切 / 霓虹描边 / 数码故障 / 漫画分格 / 镜像万花筒 / 格子快闪 / 瑞士网格 / 动漫冲击 / 双色波普 / 复古录像 / 像素街机 / 孔版印刷），一条效果条盖住整段快切
  ...EB5BEAT_EFFECT_ASSETS,
  // 宣传展示 风格 1（fxEb6Compare.ts）：剪辑前后对比（方格纸上左边剪辑前原片、右边剪辑后成片、下面时间线录屏，给软件做宣传片。分类借 eb3 走同一套分发，面板上单独一栏「宣传展示」）
  ...EB6COMPARE_EFFECT_ASSETS,
  // 宣传展示 风格 2（fxEb6Reel.ts）：作品轮播墙（多个视频 / 产品：倾斜的作品墙滚着播，一个个飞到正中当主角 + 编号标签，收尾网格 + 大标题）
  ...EB6REEL_EFFECT_ASSETS,
  ...REELS2_ASSETS,
  ...REELS3_ASSETS,
  // 宣传展示 宣传片风格 3–14（fxEb6Promo.ts）：发布会 / 卖点卡片 / 卡点快剪 / 产品展台 / 数据说话 / 痛点对比 / 杂志画册 / 科技 HUD / 用户口碑 / 限时开售 / App 演示 / 品牌短片
  ...EB6PROMO_EFFECT_ASSETS,
  // 人脸（fxFace.ts）：美颜 / 精致美颜 + 大眼大嘴、大眼萌、大嘴怪、大头、外星人、小五官、嘟嘟脸（逐帧 478 个五官点）
  ...FACE_EFFECT_ASSETS,
  // 书本开场（fxBook.ts）：合着的书翻开、推近到目标页，片段画面嵌在书页里播（WebGL2 立体书，Canvas2D 兜底）
  ...BOOK_EFFECT_ASSETS,
  // 文字遮罩·东方标题（fxFilmMask.ts）：毛笔 / 宋体大标题当遮罩，字外宣纸 / 墨黑 / 虚化，可推进穿字入画
  ...FILM_MASK_ASSETS,
  // 文字遮罩·现代字体（fxKnockout.ts）：镂空大字、揭示、字里 B-roll、文字墙、每字一段画面、隧道、描边窗口
  ...KNOCKOUT_ASSETS,
  // 跟踪（fxTrack.ts）：平面跟踪 / 人脸跟踪（OpenCV 在 Worker 里算，结果存参数里），
  // 以及屏幕放视频、绑定、标注、放大镜、稳定、光效（fxTrackPlus.ts 画）
  ...TRACK_EFFECT_ASSETS,
  // 跟踪·靠五官点的（fxTrackFace.ts）：人脸贴纸、说话气泡、多人打码、跟脸构图
  ...TRACK_FACE_ASSETS,
  // 色彩分割卡点（fxColorSplit.ts）：遮罩里原色、外面黑白，按拍点一组组切换，最后一拍恢复原色
  ...COLOR_SPLIT_ASSETS,
  // 抠像入场（fxMatteEntry.ts）：抠出来的主体怎么进来（硬出现 / 探出跳到位 / 分档上升 / 驶入 / 白剪影先行）+ 剪影卡点闪色
  ...MATTE_ENTRY_ASSETS,
  // 逐帧遮罩（fxRotoMask.ts）：AI 跟踪出的主体只留 / 挖掉（人物显隐用它把人挖掉、透出下面的空景）
  ...ROTO_MASK_ASSETS
] as EffectAssetDef[]).map(finalizeEffectDef)

import { AI_MATTING_EFFECT_IDS, isMattingEffectId } from '../../project-schema/src/matting'
export const AI_MATTING_IDS = AI_MATTING_EFFECT_IDS
export const isAiMattingEffect = isMattingEffectId

// ---------------------------------------------------------------------------
// 自定义效果（对话里定义的分屏等，见 effectDoc.ts）
// ---------------------------------------------------------------------------

/**
 * 运行时注册的效果。和动效 / 贴纸的自定义注册表同一套规则：
 * - 不许和内置 id 撞（撞了拒绝，免得一份用户文档把内置效果顶掉）
 * - 自定义之间同 id 替换（「更新」就是这么实现的）
 */
export const projectEffects = new ProjectIndex<EffectAssetDef>()
const customEffects = new Map<string, EffectAssetDef>()

export function registerCustomEffect(def: EffectAssetDef): { ok: boolean; message: string } {
  if (EFFECT_ASSETS.some((item) => item.id === def.id)) {
    return { ok: false, message: `id「${def.id}」和内置效果重名，换一个 id` }
  }
  customEffects.set(def.id, def)
  return { ok: true, message: `已注册自定义效果「${def.name}」` }
}

export function unregisterCustomEffect(id: string): boolean {
  return customEffects.delete(id)
}

/** 整批替换（换工程重载自定义资产时用）。 */
export function setCustomEffectAssets(defs: EffectAssetDef[]): void {
  customEffects.clear()
  for (const def of defs) {
    if (EFFECT_ASSETS.some((item) => item.id === def.id)) continue
    customEffects.set(def.id, def)
  }
}

export function customEffectAssets(): EffectAssetDef[] {
  return [...customEffects.values()]
}

/** 内置 + 自定义。面板列表、AI 的 list_packaging 都该用它，而不是只看 EFFECT_ASSETS。 */
export function allEffectAssets(): EffectAssetDef[] {
  return customEffects.size ? [...EFFECT_ASSETS, ...customEffects.values()] : EFFECT_ASSETS
}

/**
 * 自定义分屏的参数表：通用分屏参数（间距 / 圆角 / 适配 / 入场动画 / 时长 / 标题…）
 * + 文档自己声明的参数。文档可以改通用参数的默认值（比如「间距默认 0」）。
 * 标题关键字 kw1..kwN 按格子数补齐。
 */
export function customSplitEffectParams(
  cellCount: number,
  defaults: MotionValues,
  extra: MotionParamDef[] = []
): MotionParamDef[] {
  const own = new Set(extra.map((item) => item.key))
  const kwCount = Math.max(4, Math.min(12, cellCount))
  const base = splitParams(
    Array.from({ length: Math.max(0, kwCount - 4) }, (_unused, index) => text(`kw${index + 5}`, `素材${index + 5} 标题`))
  )
  return [
    ...base
      .filter((item) => !own.has(item.key))
      .map((item) => (item.key in defaults ? { ...item, default: defaults[item.key] as MotionParamDef['default'] } : item)),
    ...extra
  ]
}

export function effectAssetById(id: string): EffectAssetDef | undefined {
  return EFFECT_ASSETS.find((item) => item.id === id) ?? projectEffects.get(id) ?? customEffects.get(id)
}

export function effectPath(id: string): string {
  return `${EFFECT_PATH_PREFIX}${id}`
}

export function effectIdFromPath(path: string): string | null {
  return path.startsWith(EFFECT_PATH_PREFIX) ? path.slice(EFFECT_PATH_PREFIX.length) : null
}

export function effectControls(def: EffectAssetDef): MotionParamDef[] {
  return def.params
}

export function mergeEffectParams(def: EffectAssetDef, stored?: MotionValues | null): MotionValues {
  const defaults = Object.fromEntries(def.params.map((item) => [item.key, item.default]))
  return { ...defaults, ...(stored ?? {}) }
}

export function compactEffectParams(def: EffectAssetDef, values: MotionValues): MotionValues {
  const defaults = mergeEffectParams(def)
  const next: MotionValues = {}
  for (const [key, value] of Object.entries(values)) {
    if (key.startsWith('obj') && value!==undefined) {next[key]=value;continue}
    if (value === undefined || sameMotionValue(value, defaults[key] ?? (typeof value === 'string' ? '' : 0))) {
      continue
    }
    next[key] = value
  }
  return next
}

function valuesOf(item: AppliedEffect): MotionValues {
  const def = effectAssetById(item.id)
  if (!def) {
    // 效果 id 查不到 → 只能用片段自带的裸参数，默认值全丢，
    // 表现为「这个效果看起来不对/根本没变化」。逐帧会走到，故只警告一次。
    previewLog.warnOnce(
      `effect-miss:${item.id}`,
      'effect',
      `效果 id 不存在，只能用裸参数（默认值全部丢失）：${item.id}`,
      { id: item.id, 已注册数量: EFFECT_ASSETS.length }
    )
  }
  return def ? mergeEffectParams(def, item.params) : { ...(item.params ?? {}) }
}

function parseHex(hex: string): [number, number, number] {
  const raw = hex.trim().replace('#', '')
  const full =
    raw.length === 3
      ? raw
        .split('')
        .map((ch) => ch + ch)
        .join('')
      : raw
  const n = Number.parseInt(full.slice(0, 6), 16)
  if (!Number.isFinite(n)) return [0, 255, 0]
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex)
  return `rgba(${r},${g},${b},${clamp(alpha, 0, 1)})`
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Rec.601 chroma plane, same family as FFmpeg chromakey / OBS. */
function rgbToUv(r: number, g: number, b: number): [number, number] {
  const rf = r / 255
  const gf = g / 255
  const bf = b / 255
  return [-0.168736 * rf - 0.331264 * gf + 0.5 * bf, 0.5 * rf - 0.418688 * gf - 0.081312 * bf]
}

function foldCrop(effects: AppliedEffect[]): { left: number; right: number; top: number; bottom: number; round: number; feather: number } {
  let left = 0
  let right = 0
  let top = 0
  let bottom = 0
  let round = 0
  let feather = 0
  for (const item of effects) {
    const values = valuesOf(item)
    if (item.id === 'fx-round') {
      round = Math.max(round, numParam(values, 'radius', 0.12))
      continue
    }
    if (item.id !== 'fx-crop') continue
    left += numParam(values, 'left', 0)
    right += numParam(values, 'right', 0)
    top += numParam(values, 'top', 0)
    bottom += numParam(values, 'bottom', 0)
    round = Math.max(round, numParam(values, 'round', 0))
    feather = Math.max(feather, numParam(values, 'feather', 0))
  }
  return {
    left: clamp(left, 0, 0.49),
    right: clamp(right, 0, 0.49),
    top: clamp(top, 0, 0.49),
    bottom: clamp(bottom, 0, 0.49),
    round: clamp(round, 0, 0.5),
    feather
  }
}

function cropBox(box: DrawBox, crop: ReturnType<typeof foldCrop>): DrawBox {
  return {
    x: box.x + box.w * crop.left,
    y: box.y + box.h * crop.top,
    w: Math.max(1, box.w * (1 - crop.left - crop.right)),
    h: Math.max(1, box.h * (1 - crop.top - crop.bottom))
  }
}

function addRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number): void {
  const r = Math.min(Math.max(0, radius), w / 2, h / 2)
  if (r < 0.5) {
    ctx.rect(x, y, w, h)
    return
  }
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function addMaskShape(ctx: CanvasRenderingContext2D, width: number, height: number, values: MotionValues): void {
  const cx = numParam(values, 'cx', 0.5) * width
  const cy = numParam(values, 'cy', 0.5) * height
  const rw = Math.max(2, numParam(values, 'width', 0.56) * width * 0.5)
  const rh = Math.max(2, numParam(values, 'height', 0.62) * height * 0.5)
  const rot = (numParam(values, 'rotate', 0) * Math.PI) / 180
  const shape = strParam(values, 'shape', 'ellipse')
  const round = numParam(values, 'round', 0.12)
  const points = Math.round(clamp(numParam(values, 'points', 5), 3, 12))
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(rot)
  ctx.beginPath()
  if (shape === 'circle') {
    ctx.arc(0, 0, Math.min(rw, rh), 0, Math.PI * 2)
  } else if (shape === 'rect' || shape === 'roundrect') {
    addRoundRect(ctx, -rw, -rh, rw * 2, rh * 2, Math.min(rw, rh) * (shape === 'rect' ? round : Math.max(round, 0.08)))
  } else if (shape === 'capsule') {
    addRoundRect(ctx, -rw, -rh, rw * 2, rh * 2, Math.min(rw, rh))
  } else if (shape === 'diamond') {
    ctx.moveTo(0, -rh)
    ctx.lineTo(rw, 0)
    ctx.lineTo(0, rh)
    ctx.lineTo(-rw, 0)
    ctx.closePath()
  } else if (shape === 'triangle') {
    ctx.moveTo(0, -rh)
    ctx.lineTo(rw, rh)
    ctx.lineTo(-rw, rh)
    ctx.closePath()
  } else if (shape === 'hexagon' || shape === 'star') {
    const count = shape === 'hexagon' ? 6 : points
    const inner = shape === 'star' ? 0.45 : 1
    for (let i = 0; i < count * (shape === 'star' ? 2 : 1); i += 1) {
      const t = (i * Math.PI * 2) / (shape === 'star' ? count * 2 : count) - Math.PI / 2
      const s = shape === 'star' && i % 2 ? inner : 1
      const x = Math.cos(t) * rw * s
      const y = Math.sin(t) * rh * s
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
  } else if (shape === 'heart') {
    ctx.moveTo(0, rh * 0.7)
    ctx.bezierCurveTo(rw, rh * 0.1, rw * 0.6, -rh * 0.85, 0, -rh * 0.25)
    ctx.bezierCurveTo(-rw * 0.6, -rh * 0.85, -rw, rh * 0.1, 0, rh * 0.7)
    ctx.closePath()
  } else {
    ctx.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2)
  }
  ctx.restore()
}

function applyChromaBox(data: Uint8ClampedArray, width: number, height: number, item: AppliedEffect): void {
  const values = valuesOf(item)
  const [kr, kg, kb] = parseHex(strParam(values, 'color', '#00ff00'))
  const [ku, kv] = rgbToUv(kr, kg, kb)
  const similarity = clamp(numParam(values, 'similarity', 0.12), 0.00001, 1)
  const blend = Math.max(0, numParam(values, 'blend', 0.1))
  const spill = clamp(numParam(values, 'spill', 0.45), 0, 1)
  const clipBlack = clamp(numParam(values, 'clipBlack', 0), 0, 0.49)
  const clipWhite = clamp(numParam(values, 'clipWhite', 1), 0.5, 1)
  const gamma = clamp(numParam(values, 'gamma', 1), 0.2, 3)
  const invert = boolParam(values, 'invert', false)
  const quality = boolParam(values, 'quality', true)
  const keyChan = kg >= kr && kg >= kb ? 1 : kb >= kr ? 2 : 0
  const dist = new Float32Array(width * height)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const [u, v] = rgbToUv(data[i], data[i + 1], data[i + 2])
      dist[y * width + x] = Math.hypot(u - ku, v - kv)
    }
  }
  const sample = (x: number, y: number): number => {
    if (!quality) return dist[y * width + x]
    let sum = 0
    let count = 0
    for (let oy = -1; oy <= 1; oy += 1) {
      for (let ox = -1; ox <= 1; ox += 1) {
        const xx = clamp(x + ox, 0, width - 1)
        const yy = clamp(y + oy, 0, height - 1)
        sum += dist[yy * width + xx]
        count += 1
      }
    }
    return sum / count
  }
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      let alpha = blend > 1e-4 ? clamp((sample(x, y) - similarity) / blend, 0, 1) : sample(x, y) > similarity ? 1 : 0
      if (gamma !== 1) alpha = alpha ** gamma
      if (invert) alpha = 1 - alpha
      if (clipWhite > clipBlack) {
        alpha = clamp((alpha - clipBlack) / Math.max(1e-4, clipWhite - clipBlack), 0, 1)
      }
      let r = data[i]
      let g = data[i + 1]
      let b = data[i + 2]
      if (spill > 0) {
        const others = keyChan === 0 ? (g + b) / 2 : keyChan === 1 ? (r + b) / 2 : (r + g) / 2
        const chan = keyChan === 0 ? r : keyChan === 1 ? g : b
        if (chan > others) {
          const next = chan + (others - chan) * spill * (1 - alpha * 0.35)
          if (keyChan === 0) r = next
          else if (keyChan === 1) g = next
          else b = next
        }
        const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
        const desat = clamp(spill * (1 - alpha), 0, 1) * 0.55
        r += (luma - r) * desat
        g += (luma - g) * desat
        b += (luma - b) * desat
      }
      data[i] = clamp(r, 0, 255)
      data[i + 1] = clamp(g, 0, 255)
      data[i + 2] = clamp(b, 0, 255)
      data[i + 3] = Math.round(data[i + 3] * alpha)
    }
  }
}

/**
 * 滤色净底：AI 抠像后的收尾。
 * 在保留已有 alpha 的前提下，只削减与目标纯色接近的残留像素（尤其半透明边缘），
 * 并对残留色做去色溢；可选保护实心主体，避免误伤眼睛/牙齿/白衣服等。
 */
function applyScreenCleanBox(data: Uint8ClampedArray, width: number, height: number, item: AppliedEffect): void {
  const values = valuesOf(item)
  const mode = strParam(values, 'mode', 'residual')
  const [kr, kg, kb] = parseHex(strParam(values, 'color', '#ffffff'))
  const tolerance = clamp(numParam(values, 'tolerance', 0.16), 0.001, 1)
  const softness = Math.max(0.0001, numParam(values, 'softness', 0.12))
  const edgeOnly = clamp(numParam(values, 'edgeOnly', 0.65), 0, 1)
  const strength = clamp(numParam(values, 'strength', 1), 0, 1)
  const despill = clamp(numParam(values, 'despill', 0.5), 0, 1)
  const keepSolid = boolParam(values, 'keepSolid', true)
  const keyChan = kg >= kr && kg >= kb ? 1 : kb >= kr ? 2 : 0
  const norm = Math.sqrt(3)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const dr = (r - kr) / 255
      const dg = (g - kg) / 255
      const db = (b - kb) / 255
      const dist = Math.sqrt(dr * dr + dg * dg + db * db) / norm
      let keep = clamp((dist - tolerance) / softness, 0, 1)
      const alpha = data[i + 3] / 255
      const edge = 1 - Math.abs(alpha * 2 - 1)
      const edgeWeight = edgeOnly * edge + (1 - edgeOnly)
      if (keepSolid && alpha > 0.92) keep = 1
      if (mode === 'residual' && strength > 0) {
        const factor = clamp(1 - (1 - keep) * edgeWeight * strength, 0, 1)
        data[i + 3] = Math.round(data[i + 3] * factor)
      }
      if (despill > 0) {
        const chan = keyChan === 0 ? r : keyChan === 1 ? g : b
        const others = keyChan === 0 ? (g + b) / 2 : keyChan === 1 ? (r + b) / 2 : (r + g) / 2
        let rr = r
        let gg = g
        let bb = b
        if (chan > others) {
          const next = chan + (others - chan) * despill
          if (keyChan === 0) rr = next
          else if (keyChan === 1) gg = next
          else bb = next
        }
        const luma = 0.2126 * rr + 0.7152 * gg + 0.0722 * bb
        const desat = clamp(despill * (1 - keep), 0, 1) * 0.7
        data[i] = clamp(rr + (luma - rr) * desat, 0, 255)
        data[i + 1] = clamp(gg + (luma - gg) * desat, 0, 255)
        data[i + 2] = clamp(bb + (luma - bb) * desat, 0, 255)
      }
    }
  }
}

function dilateAxis(
  src: Float32Array,
  width: number,
  height: number,
  radius: number,
  horizontal: boolean
): Float32Array {
  const out = new Float32Array(src.length)
  const len = horizontal ? width : height
  const outer = horizontal ? height : width
  const at = (o: number, i: number): number => (horizontal ? o * width + i : i * width + o)
  const deque = new Int32Array(len)
  for (let o = 0; o < outer; o += 1) {
    let head = 0
    let tail = 0
    for (let i = 0; i < len; i += 1) {
      const value = src[at(o, i)]
      while (tail > head && src[at(o, deque[tail - 1])] <= value) tail -= 1
      deque[tail] = i
      tail += 1
      while (deque[head] < i - radius) head += 1
      out[at(o, i)] = src[at(o, deque[head])]
    }
    head = 0
    tail = 0
    for (let i = len - 1; i >= 0; i -= 1) {
      const value = src[at(o, i)]
      while (tail > head && src[at(o, deque[tail - 1])] <= value) tail -= 1
      deque[tail] = i
      tail += 1
      while (deque[head] > i + radius) head += 1
      const best = src[at(o, deque[head])]
      const index = at(o, i)
      if (best > out[index]) out[index] = best
    }
  }
  return out
}

function dilateMask(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  return dilateAxis(dilateAxis(src, width, height, radius, true), width, height, radius, false)
}

function boxBlurMask(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  if (radius <= 0) return src
  const window = radius * 2 + 1
  const tmp = new Float32Array(src.length)
  const out = new Float32Array(src.length)
  for (let y = 0; y < height; y += 1) {
    const row = y * width
    let sum = 0
    for (let x = -radius; x <= radius; x += 1) sum += src[row + clamp(x, 0, width - 1)]
    for (let x = 0; x < width; x += 1) {
      tmp[row + x] = sum / window
      sum += src[row + clamp(x + radius + 1, 0, width - 1)] - src[row + clamp(x - radius, 0, width - 1)]
    }
  }
  for (let x = 0; x < width; x += 1) {
    let sum = 0
    for (let y = -radius; y <= radius; y += 1) sum += tmp[clamp(y, 0, height - 1) * width + x]
    for (let y = 0; y < height; y += 1) {
      out[y * width + x] = sum / window
      sum +=
        tmp[clamp(y + radius + 1, 0, height - 1) * width + x] -
        tmp[clamp(y - radius, 0, height - 1) * width + x]
    }
  }
  return out
}

/**
 * 抠像描边：按 alpha 形态学（膨胀/腐蚀）生成描边。
 * outside = 只在主体外扩一圈；center = 骑在边缘；inside = 向主体内缩一圈。
 * 相比 8 方向偏移的 fx-stroke，宽描边不会出现八边形缺口，且支持羽化/内外位置。
 */
function applyOutlineBox(data: Uint8ClampedArray, width: number, height: number, item: AppliedEffect): void {
  const values = valuesOf(item)
  const [cr, cg, cb] = parseHex(strParam(values, 'color', '#ffffff'))
  const scale = Math.max(width, height) / 720
  const baseRadius = Math.max(0, Math.min(80, Math.round(numParam(values, 'width', 4) * scale)))
  const soft = Math.max(0, Math.min(80, Math.round(numParam(values, 'softness', 1) * scale)))
  const opacity = clamp(numParam(values, 'opacity', 1), 0, 1)
  const threshold = clamp(numParam(values, 'threshold', 0.5), 0.01, 0.99)
  const position = strParam(values, 'position', 'outside')
  if (baseRadius <= 0 || opacity <= 0) return

  // ── 动画：晃动（整体位移采样）+ 粗细脉动 + 虚线流动 ──
  const time = item.time ?? 0
  const wobbleAmp = Math.max(0, numParam(values, 'wobbleAmp', 0)) * scale
  const wobbleFreq = Math.max(0.05, numParam(values, 'wobbleFreq', 1.6))
  const throb = clamp(numParam(values, 'throb', 0), 0, 1)
  const wave = Math.sin(time * Math.PI * 2 * wobbleFreq)
  const radius = Math.max(1, Math.round(baseRadius * (1 + throb * 0.25 * wave)))
  const offX = wobbleAmp > 0.01 ? Math.round(Math.sin(time * Math.PI * 2 * wobbleFreq) * wobbleAmp) : 0
  const offY = wobbleAmp > 0.01 ? Math.round(Math.cos(time * Math.PI * 2 * wobbleFreq * 0.83) * wobbleAmp) : 0

  const count = width * height
  const mask = new Float32Array(count)
  let sumX = 0
  let sumY = 0
  let sumW = 0
  for (let p = 0; p < count; p += 1) {
    const keep = data[p * 4 + 3] / 255 >= threshold ? 1 : 0
    mask[p] = keep
    if (keep > 0) {
      const px = p % width
      sumX += px
      sumY += (p - px) / width
      sumW += 1
    }
  }
  const cx = sumW > 0 ? sumX / sumW : width / 2
  const cy = sumW > 0 ? sumY / sumW : height / 2

  const dilate = dilateMask(mask, width, height, radius)
  const dilated = soft > 0 ? boxBlurMask(dilate, width, height, soft) : dilate
  const outline = new Float32Array(count)
  if (position === 'outside') {
    for (let p = 0; p < count; p += 1) outline[p] = clamp(dilated[p] - mask[p], 0, 1)
  } else {
    const inverse = new Float32Array(count)
    for (let p = 0; p < count; p += 1) inverse[p] = 1 - mask[p]
    const erodedRaw = dilateMask(inverse, width, height, radius)
    if (position === 'inside') {
      const eroded = new Float32Array(count)
      for (let p = 0; p < count; p += 1) eroded[p] = 1 - erodedRaw[p]
      const softened = soft > 0 ? boxBlurMask(eroded, width, height, soft) : eroded
      for (let p = 0; p < count; p += 1) outline[p] = clamp(mask[p] - softened[p], 0, 1)
    } else {
      /**
       * 居中：边缘两侧各 r 的一圈 = 「离主体 r 以内」且「离背景 r 以内」= dilated + erodedRaw - 1。
       * 原来写成 dilated - erodedRaw，算出来正好反了：边缘那圈是 0，主体深处整片涂成描边色。
       */
      for (let p = 0; p < count; p += 1) outline[p] = clamp(dilated[p] + erodedRaw[p] - 1, 0, 1)
    }
  }

  // ── 线型：实线 / 虚线（斜纹）/ 点线 / 环形刻度 ──
  const lineStyle = strParam(values, 'lineStyle', 'solid')
  const dashLen = Math.max(1, numParam(values, 'dashLen', 14) * scale)
  const dashGap = Math.max(1, numParam(values, 'dashGap', 10) * scale)
  const period = Math.max(2, dashLen + dashGap)
  const feather = Math.max(0.75, 1.5 * scale)
  const flow = numParam(values, 'dashFlow', 40) * scale * time
  const dashAngle = (numParam(values, 'dashAngle', 45) * Math.PI) / 180
  const cosA = Math.cos(dashAngle)
  const sinA = Math.sin(dashAngle)
  // 环形刻度：按轮廓平均半径决定格数，保证刻度沿圆周均匀
  let spokes = 24
  if (lineStyle === 'ring') {
    let sumR = 0
    let n = 0
    for (let p = 0; p < count; p += 1) {
      if ((outline[p] as number) <= 0.02) continue
      const px = p % width
      const py = (p - px) / width
      sumR += Math.hypot(px - cx, py - cy)
      n += 1
    }
    const avgR = n > 0 ? sumR / n : radius * 1.5
    spokes = Math.max(6, Math.round((Math.PI * 2 * avgR) / period))
  }
  const dutyPattern = (x: number, y: number): number => {
    if (lineStyle === 'solid') return 1
    if (lineStyle === 'dash') {
      const m = (((x * cosA + y * sinA + flow) % period) + period) % period
      return 1 - clamp((m - dashLen) / feather, 0, 1)
    }
    if (lineStyle === 'dots') {
      const gx = (((x + flow) % period) + period) % period
      const gy = (((y - flow * 0.6) % period) + period) % period
      const half = dashLen * 0.6
      return (1 - clamp((gx - half) / feather, 0, 1)) * (1 - clamp((gy - half) / feather, 0, 1))
    }
    const ang = Math.atan2(y - cy, x - cx) / (Math.PI * 2) + 0.5 + flow / Math.max(8, Math.PI * 2 * Math.max(1, radius))
    const m = ((((ang * spokes) % 1) + 1) % 1) * period
    return 1 - clamp((m - dashLen) / feather, 0, 1)
  }

  // ── 发光：把轮廓模糊一层垫在下面 ──
  const glow = clamp(numParam(values, 'glow', 0), 0, 1.5)
  const glowSize = Math.max(0, numParam(values, 'glowSize', 8) * scale)
  const glowMask =
    glow > 0.01 && glowSize > 0.5 ? boxBlurMask(outline, width, height, Math.round(glowSize)) : null

  for (let p = 0; p < count; p += 1) {
    const px = p % width
    const py = (p - px) / width
    // 晃动：以位移后的坐标去采样轮廓
    let raw = outline[p] as number
    if (offX !== 0 || offY !== 0) {
      const sx = px + offX
      const sy = py + offY
      raw = sx >= 0 && sx < width && sy >= 0 && sy < height ? (outline[sy * width + sx] as number) : 0
    }
    const dash = lineStyle === 'solid' ? 1 : dutyPattern(px, py)
    const glowRaw = glowMask ? (glowMask[p] as number) * glow * 0.7 : 0
    const amount = Math.max(raw * dash, glowRaw * dash) * opacity
    if (amount <= 0.002) continue
    const i = p * 4
    if (mask[p] < 0.5) {
      data[i] = cr
      data[i + 1] = cg
      data[i + 2] = cb
      data[i + 3] = Math.max(data[i + 3], Math.round(clamp(amount, 0, 1) * 255))
    } else {
      data[i] = clamp(data[i] + (cr - data[i]) * amount, 0, 255)
      data[i + 1] = clamp(data[i + 1] + (cg - data[i + 1]) * amount, 0, 255)
      data[i + 2] = clamp(data[i + 2] + (cb - data[i + 2]) * amount, 0, 255)
    }
  }
}

function applyLumaBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const values = valuesOf(item)
  const mode = strParam(values, 'mode', 'bright')
  const threshold = clamp(numParam(values, 'threshold', 0.82), 0, 1)
  const softness = Math.max(0.0001, numParam(values, 'softness', 0.08))
  const lumaMin = clamp(numParam(values, 'lumaMin', 0.12), 0, 1)
  const lumaMax = clamp(numParam(values, 'lumaMax', 0.88), 0, 1)
  const invert = boolParam(values, 'invert', false)
  for (let i = 0; i < data.length; i += 4) {
    const luma = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255
    let keep = 1
    if (mode === 'dark') {
      keep = clamp((luma - (threshold - softness)) / softness, 0, 1)
    } else if (mode === 'range') {
      const low = clamp((luma - (lumaMin - softness)) / softness, 0, 1)
      const high = clamp(((lumaMax + softness) - luma) / softness, 0, 1)
      keep = Math.min(low, high)
    } else {
      keep = 1 - clamp((luma - (threshold - softness)) / softness, 0, 1)
    }
    if (invert) keep = 1 - keep
    data[i + 3] = Math.round(data[i + 3] * keep)
  }
}

function applyColorBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const values = valuesOf(item)
  const brightness = numParam(values, 'brightness', 0)
  const contrast = numParam(values, 'contrast', 1)
  const saturation = numParam(values, 'saturation', 1)
  const gamma = clamp(numParam(values, 'gamma', 1), 0.2, 3)
  const temp = numParam(values, 'temperature', 0)
  // 扩展参数（曝光 / 色调 / 影调分区 / 自然饱和度 / RGB 曲线），默认全是恒等。见 colorGrade.ts
  const extra = readColorGradeExtra(values)
  const expMul = 2 ** extra.exposure
  const luts = extra.curvesActive ? buildCurveLuts(extra) : null
  const lutMax = 1023
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue
    let r = (data[i] / 255) * expMul
    let g = (data[i + 1] / 255) * expMul
    let b = (data[i + 2] / 255) * expMul
    r = (r - 0.5) * contrast + 0.5 + brightness
    g = (g - 0.5) * contrast + 0.5 + brightness
    b = (b - 0.5) * contrast + 0.5 + brightness
    r = clamp(r, 0, 1) ** (1 / gamma)
    g = clamp(g, 0, 1) ** (1 / gamma)
    b = clamp(b, 0, 1) ** (1 / gamma)
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
    r = luma + (r - luma) * saturation
    g = luma + (g - luma) * saturation
    b = luma + (b - luma) * saturation
    r += temp * 0.18
    b -= temp * 0.18
    if (!extra.identity) {
      g -= extra.tint * 0.12
      r += extra.tint * 0.06
      b += extra.tint * 0.06
      const lumaTone = 0.2126 * r + 0.7152 * g + 0.0722 * b
      const delta = toneDelta(lumaTone, extra)
      r += delta
      g += delta
      b += delta
      if (extra.vibrance !== 0) {
        r = clamp(r, 0, 1)
        g = clamp(g, 0, 1)
        b = clamp(b, 0, 1)
        const k = vibranceFactor(r, g, b, extra.vibrance)
        const lv = 0.2126 * r + 0.7152 * g + 0.0722 * b
        r = lv + (r - lv) * k
        g = lv + (g - lv) * k
        b = lv + (b - lv) * k
      }
      if (luts) {
        r = luts[0][Math.round(clamp(r, 0, 1) * lutMax)] as number
        g = luts[1][Math.round(clamp(g, 0, 1) * lutMax)] as number
        b = luts[2][Math.round(clamp(b, 0, 1) * lutMax)] as number
      }
    }
    data[i] = clamp(r * 255, 0, 255)
    data[i + 1] = clamp(g * 255, 0, 255)
    data[i + 2] = clamp(b * 255, 0, 255)
  }
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return [h / 6, s, l]
}

function hueToRgb(p: number, q: number, t: number): number {
  if (t < 0) t += 1
  if (t > 1) t -= 1
  if (t < 1 / 6) return p + (q - p) * 6 * t
  if (t < 1 / 2) return q
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
  return p
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [l, l, l]
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  return [hueToRgb(p, q, h + 1 / 3), hueToRgb(p, q, h), hueToRgb(p, q, h - 1 / 3)]
}

function applyHueBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const values = valuesOf(item)
  const shift = numParam(values, 'hue', 0) / 360
  const saturation = numParam(values, 'saturation', 1)
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue
    const [h, s, l] = rgbToHsl(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255)
    const [r, g, b] = hslToRgb((h + shift + 1) % 1, clamp(s * saturation, 0, 1), l)
    data[i] = r * 255
    data[i + 1] = g * 255
    data[i + 2] = b * 255
  }
}

function applyVignetteBox(data: Uint8ClampedArray, width: number, height: number, item: AppliedEffect): void {
  const values = valuesOf(item)
  const amount = numParam(values, 'amount', 0.45)
  const size = numParam(values, 'size', 0.55)
  const round = numParam(values, 'round', 1)
  const cx = (width - 1) / 2
  const cy = (height - 1) / 2
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const dx = (x - cx) / Math.max(1, cx)
      const dy = (y - cy) / Math.max(1, cy)
      const d = (Math.abs(dx) ** (2 / round) + Math.abs(dy) ** (2 / round)) ** (round / 2)
      const t = clamp((d - size) / Math.max(0.05, 1 - size), 0, 1)
      const mul = 1 - amount * t * t
      data[i] *= mul
      data[i + 1] *= mul
      data[i + 2] *= mul
    }
  }
}

function applyInvertBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const amount = numParam(valuesOf(item), 'amount', 1)
  for (let i = 0; i < data.length; i += 4) {
    data[i] += (255 - data[i] - data[i]) * amount
    data[i + 1] += (255 - data[i + 1] - data[i + 1]) * amount
    data[i + 2] += (255 - data[i + 2] - data[i + 2]) * amount
  }
}

function applyMosaicBox(data: Uint8ClampedArray, width: number, height: number, item: AppliedEffect): void {
  const size = Math.max(2, Math.round(numParam(valuesOf(item), 'size', 12)))
  const copy = new Uint8ClampedArray(data)
  for (let y = 0; y < height; y += size) {
    for (let x = 0; x < width; x += size) {
      const i = (y * width + x) * 4
      const r = copy[i]
      const g = copy[i + 1]
      const b = copy[i + 2]
      const a = copy[i + 3]
      for (let oy = 0; oy < size && y + oy < height; oy += 1) {
        for (let ox = 0; ox < size && x + ox < width; ox += 1) {
          const j = ((y + oy) * width + (x + ox)) * 4
          data[j] = r
          data[j + 1] = g
          data[j + 2] = b
          data[j + 3] = a
        }
      }
    }
  }
}

function applySharpenBox(data: Uint8ClampedArray, width: number, height: number, item: AppliedEffect): void {
  const amount = numParam(valuesOf(item), 'amount', 0.55)
  const src = new Uint8ClampedArray(data)
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = (y * width + x) * 4
      for (let c = 0; c < 3; c += 1) {
        const center = src[i + c]
        const blur =
          (src[i - 4 + c] + src[i + 4 + c] + src[i - width * 4 + c] + src[i + width * 4 + c] + center * 4) / 8
        data[i + c] = clamp(center + (center - blur) * amount * 2, 0, 255)
      }
    }
  }
}

function applyColorKeyBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const values = valuesOf(item)
  const [kr, kg, kb] = parseHex(strParam(values, 'color', '#ffffff'))
  const similarity = numParam(values, 'similarity', 0.12)
  const blend = Math.max(0.0001, numParam(values, 'blend', 0.06))
  const invert = boolParam(values, 'invert', false)
  for (let i = 0; i < data.length; i += 4) {
    const dist = Math.hypot(data[i] - kr, data[i + 1] - kg, data[i + 2] - kb) / 441.67
    let keep = clamp((dist - similarity) / blend, 0, 1)
    if (invert) keep = 1 - keep
    data[i + 3] = Math.round(data[i + 3] * keep)
  }
}

function mixChannel(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function applyExposureBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const mul = 2 ** numParam(valuesOf(item), 'stops', 0.35)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = clamp(data[i] * mul, 0, 255)
    data[i + 1] = clamp(data[i + 1] * mul, 0, 255)
    data[i + 2] = clamp(data[i + 2] * mul, 0, 255)
  }
}

function applyBrightnessBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const add = numParam(valuesOf(item), 'amount', 0.15) * 255
  for (let i = 0; i < data.length; i += 4) {
    data[i] = clamp(data[i] + add, 0, 255)
    data[i + 1] = clamp(data[i + 1] + add, 0, 255)
    data[i + 2] = clamp(data[i + 2] + add, 0, 255)
  }
}

function applyContrastBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const amount = numParam(valuesOf(item), 'amount', 0.2)
  const factor = (259 * (amount * 255 + 255)) / (255 * (259 - amount * 255))
  for (let i = 0; i < data.length; i += 4) {
    data[i] = clamp(factor * (data[i] - 128) + 128, 0, 255)
    data[i + 1] = clamp(factor * (data[i + 1] - 128) + 128, 0, 255)
    data[i + 2] = clamp(factor * (data[i + 2] - 128) + 128, 0, 255)
  }
}

function applySaturateBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const amount = 1 + numParam(valuesOf(item), 'amount', 0.25)
  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
    data[i] = clamp(luma + (data[i] - luma) * amount, 0, 255)
    data[i + 1] = clamp(luma + (data[i + 1] - luma) * amount, 0, 255)
    data[i + 2] = clamp(luma + (data[i + 2] - luma) * amount, 0, 255)
  }
}

function applyGrayscaleBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const amount = numParam(valuesOf(item), 'amount', 1)
  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
    data[i] = mixChannel(data[i], luma, amount)
    data[i + 1] = mixChannel(data[i + 1], luma, amount)
    data[i + 2] = mixChannel(data[i + 2], luma, amount)
  }
}

function applySepiaBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const amount = numParam(valuesOf(item), 'amount', 0.85)
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    data[i] = mixChannel(r, Math.min(255, r * 0.393 + g * 0.769 + b * 0.189), amount)
    data[i + 1] = mixChannel(g, Math.min(255, r * 0.349 + g * 0.686 + b * 0.168), amount)
    data[i + 2] = mixChannel(b, Math.min(255, r * 0.272 + g * 0.534 + b * 0.131), amount)
  }
}

function fadeHash(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n)
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function valueNoise2(x: number, y: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const u = xf * xf * (3 - 2 * xf)
  const v = yf * yf * (3 - 2 * yf)
  const a = fadeHash(xi, yi)
  const b = fadeHash(xi + 1, yi)
  const c = fadeHash(xi, yi + 1)
  const d = fadeHash(xi + 1, yi + 1)
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v
}

/**
 * 色彩还原（fx-fade-color）的 CPU 版：公式和 GL 版共用 fxColorRestore.ts。
 * 计时（每段画面重新还原、还原时长）要用 winStart / winEnd / duration / frameSec，引擎都填在 item 上。
 */
function applyColorRestoreBox(data: Uint8ClampedArray, width: number, height: number, item: AppliedEffect): void {
  colorRestorePixels(data, width, height, colorRestorePlan(valuesOf(item), item, width, height))
}

function applyPosterizeBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const levels = Math.max(2, Math.round(numParam(valuesOf(item), 'levels', 4)))
  const step = 255 / (levels - 1)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.round(data[i] / step) * step
    data[i + 1] = Math.round(data[i + 1] / step) * step
    data[i + 2] = Math.round(data[i + 2] / step) * step
  }
}

function applyThresholdBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const level = numParam(valuesOf(item), 'level', 0.5) * 255
  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
    const v = luma >= level ? 255 : 0
    data[i] = v
    data[i + 1] = v
    data[i + 2] = v
  }
}

function applySolarizeBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const amount = numParam(valuesOf(item), 'amount', 0.7)
  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c += 1) {
      const v = data[i + c]
      data[i + c] = mixChannel(v, v > 127 ? 255 - v : v, amount)
    }
  }
}

function applyDuotoneBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const values = valuesOf(item)
  const [sr, sg, sb] = parseHex(strParam(values, 'shadow', '#0f172a'))
  const [hr, hg, hb] = parseHex(strParam(values, 'highlight', '#f59e0b'))
  for (let i = 0; i < data.length; i += 4) {
    const t = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255
    data[i] = mixChannel(sr, hr, t)
    data[i + 1] = mixChannel(sg, hg, t)
    data[i + 2] = mixChannel(sb, hb, t)
  }
}

function applyTintBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const values = valuesOf(item)
  const [tr, tg, tb] = parseHex(strParam(values, 'color', '#38bdf8'))
  const amount = numParam(values, 'amount', 0.35)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = mixChannel(data[i], tr, amount)
    data[i + 1] = mixChannel(data[i + 1], tg, amount)
    data[i + 2] = mixChannel(data[i + 2], tb, amount)
  }
}

function applyGrainBox(data: Uint8ClampedArray, width: number, height: number, item: AppliedEffect): void {
  const amount = numParam(valuesOf(item), 'amount', 0.12) * 255
  for (let i = 0; i < data.length; i += 4) {
    const n = (Math.random() - 0.5) * amount * 2
    data[i] = clamp(data[i] + n, 0, 255)
    data[i + 1] = clamp(data[i + 1] + n, 0, 255)
    data[i + 2] = clamp(data[i + 2] + n, 0, 255)
  }
  void width
  void height
}

function applyScanlineBox(data: Uint8ClampedArray, width: number, height: number, item: AppliedEffect): void {
  const values = valuesOf(item)
  const gap = Math.max(2, Math.round(numParam(values, 'gap', 3)))
  const amount = numParam(values, 'amount', 0.35)
  for (let y = 0; y < height; y += 1) {
    if (y % gap) continue
    const mul = 1 - amount
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      data[i] *= mul
      data[i + 1] *= mul
      data[i + 2] *= mul
    }
  }
}

function applyChromaticBox(data: Uint8ClampedArray, width: number, height: number, item: AppliedEffect): void {
  const offset = Math.round(numParam(valuesOf(item), 'offset', 4))
  if (offset <= 0) return
  const src = new Uint8ClampedArray(data)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const xl = clamp(x - offset, 0, width - 1)
      const xr = clamp(x + offset, 0, width - 1)
      data[i] = src[(y * width + xl) * 4]
      data[i + 2] = src[(y * width + xr) * 4 + 2]
    }
  }
}

function applyEmbossBox(data: Uint8ClampedArray, width: number, height: number, item: AppliedEffect): void {
  const amount = numParam(valuesOf(item), 'amount', 1)
  const src = new Uint8ClampedArray(data)
  for (let y = 1; y < height; y += 1) {
    for (let x = 1; x < width; x += 1) {
      const i = (y * width + x) * 4
      const j = ((y - 1) * width + (x - 1)) * 4
      for (let c = 0; c < 3; c += 1) {
        data[i + c] = clamp(128 + (src[i + c] - src[j + c]) * amount, 0, 255)
      }
    }
  }
}

function applyEdgesBox(data: Uint8ClampedArray, width: number, height: number, item: AppliedEffect): void {
  const amount = numParam(valuesOf(item), 'amount', 1)
  const src = new Uint8ClampedArray(data)
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = (y * width + x) * 4
      let gx = 0
      let gy = 0
      for (let c = 0; c < 3; c += 1) {
        gx += src[i + 4 + c] - src[i - 4 + c]
        gy += src[i + width * 4 + c] - src[i - width * 4 + c]
      }
      const mag = clamp(Math.hypot(gx, gy) * 0.2 * amount, 0, 255)
      data[i] = mag
      data[i + 1] = mag
      data[i + 2] = mag
    }
  }
}

function applyBleachBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const amount = numParam(valuesOf(item), 'amount', 0.45)
  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
    data[i] = mixChannel(data[i], Math.min(255, luma + (255 - luma) * 0.35), amount)
    data[i + 1] = mixChannel(data[i + 1], Math.min(255, luma + (255 - luma) * 0.25), amount)
    data[i + 2] = mixChannel(data[i + 2], Math.min(255, luma + (255 - luma) * 0.15), amount)
  }
}

function applyNightBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const amount = numParam(valuesOf(item), 'amount', 0.8)
  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
    data[i] = mixChannel(data[i], luma * 0.15, amount)
    data[i + 1] = mixChannel(data[i + 1], Math.min(255, luma * 1.35), amount)
    data[i + 2] = mixChannel(data[i + 2], luma * 0.2, amount)
  }
}

function applyVibranceBox(data: Uint8ClampedArray, item: AppliedEffect): void {
  const amount = numParam(valuesOf(item), 'amount', 0.35)
  for (let i = 0; i < data.length; i += 4) {
    const max = Math.max(data[i], data[i + 1], data[i + 2])
    const avg = (data[i] + data[i + 1] + data[i + 2]) / 3
    const sat = max - avg
    const t = amount * (1 - sat / 255)
    const luma = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
    data[i] = clamp(luma + (data[i] - luma) * (1 + t), 0, 255)
    data[i + 1] = clamp(luma + (data[i + 1] - luma) * (1 + t), 0, 255)
    data[i + 2] = clamp(luma + (data[i + 2] - luma) * (1 + t), 0, 255)
  }
}

function applyDitherBox(data: Uint8ClampedArray, width: number, height: number, item: AppliedEffect): void {
  const levels = Math.max(2, Math.round(numParam(valuesOf(item), 'levels', 4)))
  const step = 255 / (levels - 1)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      const bay = ((x * 3 + y * 5) % 8) / 8 - 0.5
      for (let c = 0; c < 3; c += 1) {
        data[i + c] = Math.round(clamp(data[i + c] + bay * step, 0, 255) / step) * step
      }
    }
  }
}

function applyWaveBox(data: Uint8ClampedArray, width: number, height: number, item: AppliedEffect): void {
  const values = valuesOf(item)
  const amp = numParam(values, 'amount', 10)
  const freq = numParam(values, 'freq', 2)
  if (amp <= 0) return
  const src = new Uint8ClampedArray(data)
  for (let y = 0; y < height; y += 1) {
    const shift = Math.round(Math.sin((y / height) * Math.PI * 2 * freq) * amp)
    for (let x = 0; x < width; x += 1) {
      const sx = clamp(x + shift, 0, width - 1)
      const i = (y * width + x) * 4
      const j = (y * width + sx) * 4
      data[i] = src[j]
      data[i + 1] = src[j + 1]
      data[i + 2] = src[j + 2]
      data[i + 3] = src[j + 3]
    }
  }
}

/**
 * 插件着色器阶段（实现在 plugins/pluginStage.ts，第一次登记插件效果时装上）。
 *
 * 用注入而不是直接 import：那边要 import 这个文件（效果登记表、AppliedEffect），
 * 这边再 import 回去就成环了。没装（没有插件效果）时什么都不做。
 */
export type PluginShaderStage = (
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  effects: readonly AppliedEffect[],
  values: (item: AppliedEffect) => MotionValues
) => void

let pluginShaderStage: PluginShaderStage | null = null

export function setPluginShaderStage(stage: PluginShaderStage | null): void {
  pluginShaderStage = stage
}

function applyPixels(workCtx: CanvasRenderingContext2D, box: DrawBox, effects: AppliedEffect[]): void {
  const x = Math.max(0, Math.floor(box.x))
  const y = Math.max(0, Math.floor(box.y))
  const w = Math.max(1, Math.floor(box.w))
  const h = Math.max(1, Math.floor(box.h))
  if (w < 2 || h < 2) return
  const image = workCtx.getImageData(x, y, w, h)
  for (const item of effects) {
    // 这一款的算法参数改过（fxFilterExtras.ts）：整款由那边接手
    if (AREA_CONTROL_IDS.has(item.id) && applyFilterExtras(item.id, image.data, w, h, valuesOf(item), item.time ?? 0)) continue
    // 调色的「影调范围」：先记下调之前的像素，调完按原亮度混回去
    const toneValues = TONE_IDS.has(item.id) ? valuesOf(item) : null
    const orig = toneValues && toneActive(toneValues) ? new Uint8ClampedArray(image.data) : null
    // 挪效果中心 / 变化速度（fxFilterExtras.ts 的 withCenter / scaledTime）
    const wrap = AREA_CONTROL_IDS.has(item.id) ? valuesOf(item) : null
    if (wrap && wrapperActive(item.id, wrap)) {
      const timed = { ...item, time: scaledTime(item.id, wrap, item.time ?? 0) }
      withCenter(item.id, image.data, w, h, wrap, () => applyPixelItem(image, w, h, timed, effects))
    } else applyPixelItem(image, w, h, item, effects)
    if (orig && toneValues) applyTone(orig, image.data, toneValues)
  }
  workCtx.putImageData(image, x, y)
}

function applyPixelItem(image: ImageData, w: number, h: number, item: AppliedEffect, effects: AppliedEffect[]): void {
  {
    if (item.id === 'fx-chroma') applyChromaBox(image.data, w, h, item)
    else if (item.id === 'fx-screenclean') applyScreenCleanBox(image.data, w, h, item)
    else if (item.id === 'fx-outline') applyOutlineBox(image.data, w, h, item)
    else if (item.id === 'fx-luma') applyLumaBox(image.data, item)
    else if (item.id === 'fx-color') applyColorBox(image.data, item)
    else if (item.id === 'fx-hue') applyHueBox(image.data, item)
    else if (item.id === 'fx-vignette') applyVignetteBox(image.data, w, h, item)
    else if (item.id === 'fx-invert') applyInvertBox(image.data, item)
    else if (item.id === 'fx-mosaic') applyMosaicBox(image.data, w, h, item)
    else if (item.id === 'fx-sharpen') applySharpenBox(image.data, w, h, item)
    else if (item.id === 'fx-colorkey') applyColorKeyBox(image.data, item)
    else if (item.id === 'fx-exposure') applyExposureBox(image.data, item)
    else if (item.id === 'fx-brightness') applyBrightnessBox(image.data, item)
    else if (item.id === 'fx-contrast') applyContrastBox(image.data, item)
    else if (item.id === 'fx-saturate') applySaturateBox(image.data, item)
    else if (item.id === 'fx-grayscale') applyGrayscaleBox(image.data, item)
    else if (item.id === 'fx-sepia') applySepiaBox(image.data, item)
    else if (item.id === 'fx-posterize') applyPosterizeBox(image.data, item)
    else if (item.id === 'fx-threshold') applyThresholdBox(image.data, item)
    else if (item.id === 'fx-solarize') applySolarizeBox(image.data, item)
    else if (item.id === 'fx-duotone') applyDuotoneBox(image.data, item)
    else if (item.id === 'fx-tint') applyTintBox(image.data, item)
    else if (item.id === 'fx-grain') applyGrainBox(image.data, w, h, item)
    else if (item.id === 'fx-scanline') applyScanlineBox(image.data, w, h, item)
    else if (item.id === 'fx-chromatic') applyChromaticBox(image.data, w, h, item)
    else if (item.id === 'fx-emboss') applyEmbossBox(image.data, w, h, item)
    else if (item.id === 'fx-edges') applyEdgesBox(image.data, w, h, item)
    else if (item.id === 'fx-bleach') applyBleachBox(image.data, item)
    else if (item.id === 'fx-night') applyNightBox(image.data, item)
    else if (item.id === 'fx-vibrance') applyVibranceBox(image.data, item)
    else if (item.id === 'fx-dither') applyDitherBox(image.data, w, h, item)
    else if (item.id === 'fx-wave') applyWaveBox(image.data, w, h, item)
    else if (item.id === 'fx-fade-color') applyColorRestoreBox(image.data, w, h, item)
    else if (FACE_IDS.has(item.id)) applyFaceBox(image.data, w, h, item, valuesOf(item), foldMirror(effects))
    else applyMorePixels(item, image.data, w, h)
  }
}

function applyCropOnWork(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const crop = foldCrop(effects)
  if (crop.left <= 0 && crop.right <= 0 && crop.top <= 0 && crop.bottom <= 0 && crop.round <= 0 && crop.feather <= 0) {
    return
  }
  const inset = cropBox(box, crop)
  const scratch = scratchCanvas('crop', width, height)
  if (!scratch) return
  const mask = scratch.canvas
  const m = scratch.ctx
  if (crop.feather > 0) m.filter = `blur(${crop.feather}px)`
  m.fillStyle = '#fff'
  const radius = Math.min(inset.w, inset.h) * crop.round
  m.beginPath()
  addRoundRect(m, inset.x, inset.y, inset.w, inset.h, radius)
  m.fill()
  ctx.save()
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(mask, 0, 0)
  ctx.restore()
}

/** 形状遮罩（fx-mask）的画布缓存，同 `gradientMaskCache` 的理由。 */
let softMaskCache: { key: string; canvas: HTMLCanvasElement } | null = null

/**
 * 逐帧复用的临时画布池。
 *
 * 为什么需要：Canvas2D 那批效果里有 29 处「开一张和画面等大的临时画布」的写法，
 * 而这些 `apply*Work` 是**逐帧**跑的。1080p 一张 8MB、4K 一张 33MB，每帧新建就是每帧
 * 一次大块分配 + 一次 GPU 纹理创建，然后立刻变成垃圾 —— 这是「加了某些效果立刻卡」里
 * 和分辨率成正比的那一半（另一半是这些效果压根没有 GL 实现，见 glEffects 的迁移表）。
 *
 * `slot` 区分同一帧里同时要两张的情况（例如人像层 + 遮罩层）。同一个 slot 在一帧里只会
 * 被一个效果占用：`apply*Work` 都是叶子函数，用完当场就把结果画回 `work` 了。
 */
const scratchPool = new Map<string, HTMLCanvasElement>()

/**
 * 当前 `blitWithEffects` 的嵌套深度，进 slot 键。
 *
 * 复合片段是「子引擎渲染到离屏画布，再把结果当本层的源」，而 `effects.ts` 的模块级状态
 * 是**所有引擎实例共享**的。只要有任何一条路径能让子层的 blit 跑在父层 blit 中间，
 * 两边就会抢同一张 scratch —— 症状是某一层画面随机变成另一层的内容，只在用了复合片段时
 * 出现，而且极难复现。把深度编进 slot 键，这类风险一次性排除掉，代价只是多留几张画布。
 */
let blitDepth = 0

function scratchCanvas(
  slot: string,
  width: number,
  height: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (width <= 0 || height <= 0) return null
  const key = `${blitDepth}/${slot}`
  let canvas = scratchPool.get(key)
  if (!canvas) {
    canvas = document.createElement('canvas')
    scratchPool.set(key, canvas)
  }
  const ctx = canvas.getContext('2d',{willReadFrequently:slot==='eb3-duotone'||slot==='eb3-caution'||slot==='eb3-envelope'||slot==='eb3-snackbox'})
  if (!ctx) return null
  if (canvas.width !== width || canvas.height !== height) {
    // 改尺寸本身就会清空画布并重置全部状态，不必再 clear
    canvas.width = width
    canvas.height = height
  } else {
    // 复用就必须把上一帧留下的状态全部收干净，否则会带着别人的 transform / filter 画
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    ctx.clearRect(0, 0, width, height)
  }
  return { canvas, ctx }
}

/** 把 `work` 的当前内容快照到一张复用画布上（十几处效果共用的固定写法）。 */
/**
 * 多层版式 风格 1 的版式（fx-eb3s1-page）会清空本层、重画整屏：同一层上它要先画，叠在上面的素材区元件再画，
 * 不管效果条放在哪条轨上。其余效果的先后不变。
 */
function eb3BaseFirst<T extends { id: string }>(effects: T[]): T[] {
  // 风格 2：推近 / 冲击 / 片头 / 章节 / 片尾重画整层画面，氛围压在画面上，都要排在叠加区和贴纸前面（EB3S2_ORDER 数越小越先画）
  // 风格 3：舞台 / 片头 / 章节 / 片尾 1 → 身后层 5 → 身前层 8（人在身后层和身前层之间画，见 fxEb3s3Kit.ts）
  const rank = (id: string): number => (EB3SRC_ORDER[id] !== undefined ? EB3SRC_ORDER[id] : EB3S1_BASE_IDS.has(id) ? 0 : (EB3S2_ORDER[id] ?? EB3S3_ORDER[id] ?? EB3S4_ORDER[id] ?? EB3S5_ORDER[id] ?? EB3S6_ORDER[id] ?? EB3S7_ORDER[id] ?? EB3S6B_ORDER[id] ?? EB3S7B_ORDER[id] ?? EB3S8_ORDER[id] ?? EB3S9_ORDER[id] ?? EB3F_ORDER[id] ?? EB3S11_ORDER[id] ?? EB3H_ORDER[id] ?? 9))
  if (!effects.some((item) => rank(item.id) < 9)) return effects
  // 稳定排序：同一档里保持效果条原来的先后
  return effects.map((item, i) => ({ item, i, r: rank(item.id) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.item)
}

function snapshotWork(slot: string, work: HTMLCanvasElement): HTMLCanvasElement | null {
  const scratch = scratchCanvas(slot, work.width, work.height)
  if (!scratch) return null
  scratch.ctx.drawImage(work, 0, 0)
  return scratch.canvas
}

function paintSoftMask(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const masks = effects.filter((item) => item.id === 'fx-mask')
  if (!masks.length) return
  /**
   * 形状遮罩同样按参数缓存：原来每一帧都开一张等大画布（1080p 8MB / 4K 33MB）
   * 再重画一遍形状 + `filter: blur()`。Skia 的 blur 每次赋值都会重建滤镜，
   * 这两件事叠起来就是「加上遮罩立刻卡」。参数没动时结果逐帧相同，没有重算的理由。
   */
  const key = [
    width,
    height,
    masks.map((item) => `${item.clipId}:${JSON.stringify(valuesOf(item))}`).join(';')
  ].join('|')
  if (softMaskCache && softMaskCache.key === key) {
    ctx.save()
    ctx.globalCompositeOperation = 'destination-in'
    ctx.drawImage(softMaskCache.canvas, 0, 0)
    ctx.restore()
    void box
    return
  }
  const mask = document.createElement('canvas')
  mask.width = width
  mask.height = height
  const m = mask.getContext('2d')
  if (!m) return
  m.fillStyle = '#fff'
  m.fillRect(0, 0, width, height)
  for (const item of masks) {
    const values = valuesOf(item)
    const hide = strParam(values, 'mode', 'reveal') === 'hide'
    const feather = numParam(values, 'feather', 8)
    m.save()
    if (feather > 0) m.filter = `blur(${feather}px)`
    m.globalCompositeOperation = hide ? 'destination-out' : 'destination-in'
    m.fillStyle = '#fff'
    addMaskShape(m, width, height, values)
    m.fill()
    m.restore()
  }
  softMaskCache = { key, canvas: mask }
  ctx.save()
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(mask, 0, 0)
  ctx.restore()
  void box
}

/**
 * 渐变遮罩画布的缓存。
 *
 * 为什么必须有：`buildGradientMask` 是**逐帧**被调用的，而它每次都
 * `document.createElement('canvas')` 开一张和画面等大的画布（1080p 是 8MB、4K 是 33MB），
 * 再把渐变/240 片扇形重画一遍。参数没动的时候这些工作每一帧的结果完全相同 ——
 * 于是「加上遮罩立刻开始卡」就是这么来的：一帧多出一次全尺寸分配 + 一次全画布填充，
 * GC 压力和显存带宽都翻倍，而遮罩本身在 GL 那条路上压根没有实现（mask 类 0/8 迁移）。
 *
 * 缓存键必须覆盖 `buildGradientMask` 读到的**全部**输入，漏一个就会出现「拖参数没反应」。
 * 只缓存一张：同一帧里叠多个渐变遮罩的情况很少，而留一张就够把逐帧重建这件事去掉。
 */
let gradientMaskCache: { key: string; canvas: HTMLCanvasElement } | null = null

function gradientMaskKey(W: number, H: number, type: string, values: MotionValues): string {
  return [
    W,
    H,
    type,
    boolParam(values, 'invert', false) ? 1 : 0,
    numParam(values, 'strength', 1),
    numParam(values, 'feather', 0.35),
    numParam(values, 'cx', 0.5),
    numParam(values, 'cy', 0.5),
    numParam(values, 'size', 0.7),
    numParam(values, 'angle', 90),
    numParam(values, 'pos', 0.5)
  ].join('|')
}

/**
 * 取渐变遮罩画布，参数没变就复用上一帧那张。
 *
 * `fresh` 由调用方在「接下来要就地改这张画布」时传 true（边缘毛化会直接扰动 alpha）。
 * 那种情况不能给缓存的实例，否则毛化会一帧一帧累加，遮罩边缘越啃越烂。
 */
function gradientMaskFor(
  W: number,
  H: number,
  type: string,
  values: MotionValues,
  fresh: boolean
): HTMLCanvasElement {
  if (fresh) return buildGradientMask(W, H, type, values)
  const key = gradientMaskKey(W, H, type, values)
  if (gradientMaskCache && gradientMaskCache.key === key) return gradientMaskCache.canvas
  const canvas = buildGradientMask(W, H, type, values)
  gradientMaskCache = { key, canvas }
  return canvas
}

/** 生成渐变遮罩的 alpha 画布（白色，alpha 由渐变决定）。 */
function buildGradientMask(
  W: number,
  H: number,
  type: string,
  values: MotionValues
): HTMLCanvasElement {
  const mask = document.createElement('canvas')
  mask.width = W
  mask.height = H
  const m = mask.getContext('2d')
  if (!m) return mask
  const invert = boolParam(values, 'invert', false)
  const strength = clamp(numParam(values, 'strength', 1), 0, 1)
  const feather = clamp(numParam(values, 'feather', 0.35), 0, 1)
  const cx = numParam(values, 'cx', 0.5) * W
  const cy = numParam(values, 'cy', 0.5) * H
  const size = clamp(numParam(values, 'size', 0.7), 0.02, 2)
  const angle = (numParam(values, 'angle', 90) * Math.PI) / 180
  const maxDim = Math.max(W, H)
  const alpha = (a: number): number => clamp((invert ? 1 - a : a) * strength, 0, 1)

  if (type === 'rect' || type === 'diamond') {
    const blur = feather * maxDim * 0.5
    const half = (size * maxDim) / 2
    const shape = (): void => {
      m.beginPath()
      if (type === 'diamond') {
        m.moveTo(0, -half)
        m.lineTo(half, 0)
        m.lineTo(0, half)
        m.lineTo(-half, 0)
        m.closePath()
      } else {
        m.rect(-half, -half, half * 2, half * 2)
      }
    }
    m.save()
    m.translate(cx, cy)
    if (invert) {
      m.fillStyle = `rgba(255,255,255,${strength})`
      m.fillRect(-W, -H, W * 2, H * 2)
      if (blur > 0) m.filter = `blur(${blur}px)`
      m.globalCompositeOperation = 'destination-out'
      m.fillStyle = '#fff'
      shape()
      m.fill()
    } else {
      if (blur > 0) m.filter = `blur(${blur}px)`
      m.fillStyle = '#fff'
      m.globalAlpha = strength
      shape()
      m.fill()
    }
    m.restore()
    return mask
  }

  if (type === 'angle') {
    const start = angle
    const band = Math.max(0.001, feather * Math.PI)
    const slices = 240
    for (let i = 0; i < slices; i += 1) {
      const a0 = start + (i / slices) * Math.PI * 2
      const a1 = start + ((i + 1) / slices) * Math.PI * 2
      const mid = (i + 0.5) / slices
      const dist = Math.min(mid, 1 - mid) * Math.PI * 2
      const a = alpha(clamp(dist / band, 0, 1))
      if (a <= 0.002) continue
      m.beginPath()
      m.moveTo(cx, cy)
      m.arc(cx, cy, maxDim * 1.5, a0, a1)
      m.closePath()
      m.fillStyle = `rgba(255,255,255,${a})`
      m.fill()
    }
    return mask
  }

  if (type === 'radial' || type === 'circle') {
    const r = Math.max(1, (size * maxDim) / 2)
    const g = m.createRadialGradient(cx, cy, 0, cx, cy, r)
    const inner = clamp(1 - feather, 0, 0.995)
    g.addColorStop(0, `rgba(255,255,255,${alpha(1)})`)
    g.addColorStop(inner, `rgba(255,255,255,${alpha(1)})`)
    g.addColorStop(1, `rgba(255,255,255,${alpha(0)})`)
    m.fillStyle = g
    m.fillRect(0, 0, W, H)
    return mask
  }

  const ux = Math.cos(angle)
  const uy = Math.sin(angle)
  const corners: Array<[number, number]> = [
    [0, 0],
    [W, 0],
    [W, H],
    [0, H]
  ]
  let pmin = Infinity
  let pmax = -Infinity
  for (const [px, py] of corners) {
    const p = (px - W / 2) * ux + (py - H / 2) * uy
    if (p < pmin) pmin = p
    if (p > pmax) pmax = p
  }
  const span = Math.max(1, pmax - pmin)
  const x0 = W / 2 + ux * pmin
  const y0 = H / 2 + uy * pmin
  const x1 = W / 2 + ux * pmax
  const y1 = H / 2 + uy * pmax
  const g = m.createLinearGradient(x0, y0, x1, y1)
  const at = (p: number): number => clamp((p - pmin) / span, 0, 1)

  if (type === 'mirror') {
    g.addColorStop(0, `rgba(255,255,255,${alpha(0)})`)
    g.addColorStop(0.5, `rgba(255,255,255,${alpha(1)})`)
    g.addColorStop(1, `rgba(255,255,255,${alpha(0)})`)
  } else {
    const pos = clamp(numParam(values, 'pos', 0.5), 0, 1)
    const center = pmin + span * pos
    const half = Math.max(1, span * feather * 0.5)
    g.addColorStop(at(center - half), `rgba(255,255,255,${alpha(0)})`)
    g.addColorStop(at(center + half), `rgba(255,255,255,${alpha(1)})`)
  }
  m.fillStyle = g
  m.fillRect(0, 0, W, H)
  return mask
}

/** 线性遮罩 / 渐变遮罩：用渐变 alpha 作用于画面。 */
/** 遮罩边缘描边：读取参数 */
type MaskEdge = {
  mode: string
  width: number
  color: string
  glow: number
  glowSize: number
  dash: number
  gap: number
  opacity: number
  /** 噪波幅度（0=光滑） */
  rough: number
  /** 噪波密度：沿边分成几段 */
  roughFreq: number
  /** 噪波变化频率（Hz，0=静止） */
  noiseSpeed: number
  /** 毛刺长度 */
  spike: number
  /** 每隔几个采样点一根毛刺 */
  spikeEvery: number
  seed: number
}

function maskEdgeOf(values: MotionValues, scale: number): MaskEdge | null {
  const mode = strParam(values, 'edgeMode', 'none')
  if (mode === 'none') return null
  const width = Math.max(0, numParam(values, 'edgeWidth', 4) * scale)
  const opacity = clamp(numParam(values, 'edgeOpacity', 1), 0, 1)
  if (width <= 0.2 || opacity <= 0.01) return null
  return {
    mode,
    width,
    color: strParam(values, 'edgeColor', '#ffffff'),
    glow: clamp(numParam(values, 'edgeGlow', 0.6), 0, 1.5),
    glowSize: Math.max(0, numParam(values, 'edgeGlowSize', 20) * scale),
    dash: Math.max(0, numParam(values, 'edgeDash', 18) * scale),
    gap: Math.max(0, numParam(values, 'edgeGap', 14) * scale),
    opacity,
    rough: clamp(numParam(values, 'edgeRough', 0), 0, 1),
    roughFreq: clamp(numParam(values, 'edgeRoughFreq', 20), 2, 80),
    noiseSpeed: clamp(numParam(values, 'edgeNoiseSpeed', 6), 0, 30),
    spike: clamp(numParam(values, 'edgeSpike', 0), 0, 1),
    spikeEvery: Math.max(2, Math.round(numParam(values, 'edgeSpikeEvery', 6))),
    seed: Math.round(numParam(values, 'edgeSeed', 7))
  }
}

/** 采样遮罩边缘为折线（毛刺/噪波描边需要点列） */
function maskEdgePolylines(
  type: string,
  W: number,
  H: number,
  values: MotionValues
): Array<{ pts: Array<{ x: number; y: number }>; closed: boolean }> {
  const cx = numParam(values, 'cx', 0.5) * W
  const cy = numParam(values, 'cy', 0.5) * H
  const size = clamp(numParam(values, 'size', 0.7), 0.02, 2)
  const angle = (numParam(values, 'angle', 90) * Math.PI) / 180
  const feather = clamp(numParam(values, 'feather', 0.35), 0, 1)
  const maxDim = Math.max(W, H)
  const half = (size * maxDim) / 2
  const L = maxDim * 2
  const line = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    steps = 96
  ): { pts: Array<{ x: number; y: number }>; closed: boolean } => {
    const pts: Array<{ x: number; y: number }> = []
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps
      pts.push({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t })
    }
    return { pts, closed: false }
  }
  if (type === 'linear') {
    const pos = clamp(numParam(values, 'pos', 0.5), 0, 1)
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    const px = -dy
    const py = dx
    const ox = cx + (pos - 0.5) * maxDim * dx
    const oy = cy + (pos - 0.5) * maxDim * dy
    return [line(ox - px * L, oy - py * L, ox + px * L, oy + py * L, 128)]
  }
  if (type === 'rect' || type === 'diamond') {
    const corners =
      type === 'rect'
        ? [
          { x: cx - half, y: cy - half },
          { x: cx + half, y: cy - half },
          { x: cx + half, y: cy + half },
          { x: cx - half, y: cy + half }
        ]
        : [
          { x: cx, y: cy - half },
          { x: cx + half, y: cy },
          { x: cx, y: cy + half },
          { x: cx - half, y: cy }
        ]
    const pts: Array<{ x: number; y: number }> = []
    for (let i = 0; i < corners.length; i += 1) {
      const a = corners[i] as { x: number; y: number }
      const b = corners[(i + 1) % corners.length] as { x: number; y: number }
      const steps = 32
      for (let k = 0; k < steps; k += 1) {
        const t = k / steps
        pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
      }
    }
    return [{ pts, closed: true }]
  }
  if (type === 'angle') {
    const band = Math.max(0.001, feather * Math.PI)
    const a0 = angle - band
    const a1 = angle + band
    return [
      line(cx, cy, cx + Math.cos(a0) * L, cy + Math.sin(a0) * L, 64),
      line(cx, cy, cx + Math.cos(a1) * L, cy + Math.sin(a1) * L, 64)
    ]
  }
  if (type === 'mirror') {
    /**
     * 镜像渐变遮罩是铺满整幅、以画面中心对称的渐变（见 buildGradientMask：两头 0、正中 1，不看 size / cx / cy），
     * 描边画在它两侧透明度过半的地方：沿方向离画面中心 1/4 个投影跨度。
     * 原来按 cx / cy ± size 放，默认参数下两条线都在画面外 —— 渐变遮罩的边缘描边怎么选都看不见。
     */
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    const px = -dy
    const py = dx
    const off = (Math.abs(W * dx) + Math.abs(H * dy)) / 4
    const mx = W / 2
    const my = H / 2
    return [
      line(mx - off * dx - px * L, my - off * dy - py * L, mx - off * dx + px * L, my - off * dy + py * L, 64),
      line(mx + off * dx - px * L, my + off * dy - py * L, mx + off * dx + px * L, my + off * dy + py * L, 64)
    ]
  }
  // circle / radial：一圈折线
  const pts: Array<{ x: number; y: number }> = []
  const steps = 160
  const r = Math.max(2, half)
  for (let i = 0; i < steps; i += 1) {
    const a = (i / steps) * Math.PI * 2
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r })
  }
  return [{ pts, closed: true }]
}

/** 把折线加上噪波/毛刺后描边（实线 / 发光 / 霓虹 / 虚线 / 点线） */
function strokeMaskEdgePolylines(
  ctx: CanvasRenderingContext2D,
  polylines: Array<{ pts: Array<{ x: number; y: number }>; closed: boolean }>,
  edge: MaskEdge,
  maxDim: number,
  time: number
): void {
  const roughAmp = edge.rough * maxDim * 0.03
  const spikeLen = edge.spike * maxDim * 0.06
  const frame = edge.noiseSpeed > 0.01 ? Math.floor(time * edge.noiseSpeed) : 0
  // 「噪波随机种子」原来存进了 edge 却不进哈希，换种子毛边一点不变；按和默认种子 7 的差值加进去，默认画面不变
  const seedSalt = (edge.seed - 7) * 3266489917
  const hash = (i: number, salt: number): number => {
    let h = Math.imul(i * 374761393 + salt * 668265263 + frame * 2246822519 + seedSalt, 1274126177)
    h = (h ^ (h >>> 13)) >>> 0
    return (h % 1000) / 1000
  }
  const path = (): void => {
    polylines.forEach((polyline, lineIndex) => {
      const pts = polyline.pts
      if (pts.length < 2) return
      ctx.beginPath()
      pts.forEach((point, i) => {
        const prev = pts[i === 0 ? (polyline.closed ? pts.length - 1 : 0) : i - 1] as { x: number; y: number }
        const next = pts[i === pts.length - 1 ? (polyline.closed ? 0 : pts.length - 1) : i + 1] as {
          x: number
          y: number
        }
        const tx = next.x - prev.x
        const ty = next.y - prev.y
        const len = Math.max(0.0001, Math.hypot(tx, ty))
        // 法线方向
        const nx = -ty / len
        const ny = tx / len
        const bucket = Math.floor((i / Math.max(1, pts.length - 1)) * edge.roughFreq)
        let offset = (hash(bucket, lineIndex) - 0.5) * 2 * roughAmp
        if (spikeLen > 0.2 && i % edge.spikeEvery === 0) {
          offset += (hash(bucket * 3 + 11, lineIndex) > 0.45 ? 1 : -0.6) * spikeLen
        }
        const x = point.x + nx * offset
        const y = point.y + ny * offset
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      })
      if (polyline.closed) ctx.closePath()
      ctx.stroke()
    })
  }

  // 只有「虚线 / 点线」两个模式才断线。
  //
  // 这里以前还带一条 `|| edge.dash > 0.5` 的兜底，那是个 bug：`edgeDash` 的默认值是 18，
  // 而 `maskEdgeOf` 会按 `max(W,H)/720` 放大它（1080p 下变成 48），于是这个条件恒为真 ——
  // 选「实线 / 发光 / 霓虹」也会被画成 48px 实、37px 空的虚线，而且「实线」和「虚线」
  // 两个模式渲染结果完全一样，等于白给了两个选项。
  // 虚线参数应该只在用户真的选了虚线模式时才生效。
  //
  // 注意：这会改变已有工程的画面 —— 之前用默认 `edgeDash` 画描边的遮罩，从虚线变成实线。
  const dashed = edge.mode === 'dash' || edge.mode === 'dots'
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = edge.mode === 'dots' ? 'round' : 'butt'
  ctx.lineWidth = edge.mode === 'dots' ? Math.max(1, edge.width * 1.2) : edge.width
  ctx.strokeStyle = edge.color
  ctx.globalAlpha = edge.opacity
  if (dashed) ctx.setLineDash([Math.max(1, edge.dash), Math.max(1, edge.gap)])
  if (edge.mode === 'glow' || edge.mode === 'neon') {
    ctx.shadowColor = edge.color
    ctx.shadowBlur = Math.max(2, edge.glowSize * edge.glow)
    ctx.shadowOffsetX = 0
    ctx.shadowOffsetY = 0
  }
  path()
  if (edge.mode === 'glow' || edge.mode === 'neon') {
    path()
    ctx.shadowBlur = 0
    if (edge.mode === 'neon') {
      ctx.lineWidth = Math.max(1, edge.width * 0.55)
      ctx.strokeStyle = '#ffffff'
      path()
    }
  }
  ctx.restore()
}

/**
 * 遮罩边缘毛化：把遮罩 alpha 在"边缘带"内用 2D 噪声扰动，
 * 这样被 destination-in 裁出来的素材边缘本身就是毛的（不只是描边毛）。
 */
function applyMaskFray(
  mask: HTMLCanvasElement,
  amount: number,
  depthPx: number,
  grainPx: number,
  speed: number,
  time: number
): void {
  if (amount <= 0.001) return
  const m = mask.getContext('2d')
  if (!m) return
  const W = mask.width
  const H = mask.height
  if (W <= 2 || H <= 2) return
  const img = m.getImageData(0, 0, W, H)
  const data = img.data
  const count = W * H
  const hard = new Float32Array(count)
  for (let p = 0; p < count; p += 1) hard[p] = (data[p * 4 + 3] as number) > 127 ? 1 : 0
  const radius = Math.max(1, Math.round(depthPx))
  const grown = dilateMask(hard, W, H, radius)
  const shrunkSource = new Float32Array(count)
  for (let p = 0; p < count; p += 1) shrunkSource[p] = 1 - (hard[p] as number)
  const shrunk = dilateMask(shrunkSource, W, H, radius)
  const freq = 1 / Math.max(2, grainPx)
  const t = time * speed
  for (let p = 0; p < count; p += 1) {
    // 只在边缘 depth 像素内毛化
    const nearEdge = Math.max(grown[p] as number, 1 - (shrunk[p] as number))
    if (nearEdge <= 0.02) continue
    const x = p % W
    const y = (p - x) / W
    const n =
      Math.sin(x * freq + t) * 0.5 +
      Math.sin(y * freq * 1.3 + t * 1.3) * 0.3 +
      Math.sin((x + y) * freq * 0.7 + t * 0.7) * 0.2
    const a = (data[p * 4 + 3] as number) / 255
    data[p * 4 + 3] = Math.round(clamp(a + n * amount, 0, 1) * 255)
  }
  m.putImageData(img, 0, 0)
}

function applyGradientMasks(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const items = effects.filter(
    (item) => item.id === 'fx-mask-linear' || item.id === 'fx-mask-gradient'
  )
  if (!items.length) return
  for (const item of items) {
    const values = valuesOf(item)
    const type = item.id === 'fx-mask-linear' ? 'linear' : strParam(values, 'type', 'mirror')
    const hide = strParam(values, 'mode', 'reveal') === 'hide'
    // 遮罩边缘毛化：直接扰动遮罩 alpha（素材边缘会被啃出毛边）
    const frayAmount = clamp(numParam(values, 'frayAmount', 0), 0, 1)
    // 开了毛化就必须拿一张新的：毛化是就地改 alpha，复用缓存那张会一帧一帧累加
    const mask = gradientMaskFor(W, H, type, values, frayAmount > 0.001)
    if (frayAmount > 0.001) {
      const scaleFactor = Math.max(W, H) / 720
      applyMaskFray(
        mask,
        frayAmount,
        Math.max(1, numParam(values, 'frayDepth', 12) * scaleFactor),
        Math.max(2, numParam(values, 'frayGrain', 10) * scaleFactor),
        clamp(numParam(values, 'fraySpeed', 3), 0, 30),
        item.time ?? 0
      )
    }
    ctx.save()
    ctx.globalCompositeOperation = hide ? 'destination-out' : 'destination-in'
    ctx.globalAlpha = 1
    ctx.drawImage(mask, 0, 0)
    ctx.restore()
    // 遮罩边缘描边（几何边界上描；可加噪波/毛刺，边缘就不光滑了）
    const edge = maskEdgeOf(values, Math.max(W, H) / 720)
    if (edge) {
      ctx.save()
      ctx.globalCompositeOperation = 'source-over'
      strokeMaskEdgePolylines(
        ctx,
        maskEdgePolylines(type, W, H, values),
        edge,
        Math.max(W, H),
        item.time ?? 0
      )
      ctx.restore()
    }
  }
  void box
}

/**
 * 圆形头像标题：把人像缩进一个圆形遮罩（可加描边），并在下方绘制关键词/重点句标题（可开关）。
 * 直接在 work 画布上重组，之后按正常流程绘制到 dest。
 */
function applyCircleTitleWork(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const item = effects.find((effect) => effect.id === 'fx-circle-title')
  if (!item) return
  const values = valuesOf(item)
  const W = work.width
  const H = work.height
  if (W <= 1 || H <= 1) return
  const cx = numParam(values, 'cx', 0.5) * W
  const cy = numParam(values, 'cy', 0.36) * H
  const size = clamp(numParam(values, 'size', 0.46), 0.05, 1.3)
  const d = Math.max(16, Math.min(W, H) * size)
  const r = d / 2
  const faceY = clamp(numParam(values, 'faceY', 0), -0.5, 0.5)

  const temp = snapshotWork('circle-title', work)
  if (!temp) return

  workCtx.setTransform(1, 0, 0, 1, 0, 0)
  workCtx.clearRect(0, 0, W, H)

  workCtx.save()
  workCtx.beginPath()
  workCtx.arc(cx, cy, r, 0, Math.PI * 2)
  workCtx.clip()
  // 按**素材实际所占范围**取样（引擎把素材 contain 放在 box 里，直接拿整块画布会把黑边也放大）。
  // 再乘用户缩放，并支持水平/垂直取景。
  const zoom = clamp(numParam(values, 'zoom', 1), 0.4, 4)
  const faceX = clamp(numParam(values, 'faceX', 0), -1, 1)
  const src = box
  const srcW = Math.max(1, src.w)
  const srcH = Math.max(1, src.h)
  const cover = Math.max(d / srcW, d / srcH) * zoom
  const dw = srcW * cover
  const dh = srcH * cover
  workCtx.drawImage(
    temp,
    src.x,
    src.y,
    srcW,
    srcH,
    cx - dw / 2 + faceX * d,
    cy - dh / 2 + faceY * d,
    dw,
    dh
  )
  workCtx.restore()

  // 描边宽度按短边归一化（原来是裸像素，4K 上只有 1080p 一半的相对粗细）
  const ringWidth = scalePx(clamp(numParam(values, 'ringWidth', 6), 0, 60), W, H)
  if (ringWidth > 0) {
    workCtx.save()
    workCtx.strokeStyle = strParam(values, 'ringColor', '#ffffff')
    workCtx.lineWidth = ringWidth
    workCtx.beginPath()
    workCtx.arc(cx, cy, r + ringWidth / 2, 0, Math.PI * 2)
    workCtx.stroke()
    workCtx.restore()
  }

  if (!boolParam(values, 'showTitle', true)) return
  const title = strParam(values, 'title', '').trim()
  if (!title) return
  const fontSize = Math.max(10, numParam(values, 'titleSize', 0.058) * Math.min(W, H) * 2)
  const lines = title.split('\n').map((line) => line.trim()).filter(Boolean)
  const gap = numParam(values, 'titleGap', 0.06) * H
  const lineHeight = fontSize * 1.25
  const padX = fontSize * 0.7
  const padY = fontSize * 0.42
  workCtx.save()
  workCtx.font = `700 ${fontSize}px system-ui, "Microsoft YaHei", sans-serif`
  workCtx.textAlign = 'center'
  workCtx.textBaseline = 'middle'
  const boxW = Math.max(...lines.map((line) => workCtx.measureText(line).width)) + padX * 2
  const boxH = lineHeight * lines.length + padY * 2
  const boxX = cx - boxW / 2
  const boxY = cy + r + gap
  workCtx.globalAlpha = clamp(numParam(values, 'titleBgOpacity', 0.72), 0, 1)
  workCtx.fillStyle = strParam(values, 'titleBg', '#111827')
  addRoundRect(workCtx, boxX, boxY, boxW, boxH, Math.min(boxH / 2, fontSize * 0.5))
  workCtx.fill()
  workCtx.globalAlpha = 1
  workCtx.fillStyle = strParam(values, 'titleColor', '#ffffff')
  lines.forEach((line, index) => {
    workCtx.fillText(line, cx, boxY + padY + lineHeight * (index + 0.5))
  })
  workCtx.restore()
  void box
}

type DoodleStroke = {
  color?: string
  width?: number
  brush?: string
  opacity?: number
  points: Array<[number, number]>
}

function parseDoodleStrokes(raw: string): DoodleStroke[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as DoodleStroke[]
    if (!Array.isArray(parsed)) {
      previewLog.warnOnce('doodle-not-array', 'effect', '涂鸦数据不是数组，涂鸦效果不会显示', {
        长度: raw.length
      })
      return []
    }
    return parsed.filter((stroke) => stroke && Array.isArray(stroke.points) && stroke.points.length >= 2)
  } catch (error) {
    // 逐帧解析，所以只记一次：解析失败意味着画好的涂鸦在预览里完全不出现
    previewLog.warnOnce('doodle-parse-fail', 'effect', '涂鸦数据解析失败，涂鸦效果不会显示', {
      长度: raw.length,
      开头: raw.slice(0, 60),
      detail: error instanceof Error ? error.message : String(error)
    })
    return []
  }
}

/** 取笔迹前 upTo 比例的点（含插值末点）。 */
function partialDoodlePoints(pts: Array<[number, number]>, upTo: number): Array<[number, number]> {
  if (upTo <= 0 || pts.length < 2) return []
  if (upTo >= 1) return pts.slice()
  const segs: number[] = []
  let total = 0
  for (let i = 1; i < pts.length; i += 1) {
    const length = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    segs.push(length)
    total += length
  }
  if (total <= 0) return pts.slice()
  const target = total * upTo
  const out: Array<[number, number]> = [pts[0]]
  let acc = 0
  for (let i = 1; i < pts.length; i += 1) {
    const seg = segs[i - 1]
    if (acc + seg <= target) {
      out.push(pts[i])
      acc += seg
      continue
    }
    const t = seg > 0 ? (target - acc) / seg : 0
    out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t])
    break
  }
  return out
}

/**
 * 按「这个点可见吗」把一条折线切成若干段**连续可见**的子折线。
 *
 * 原来 sweep / center 两种揭示方式是 `pts.filter(...)` —— 把不可见的点**剔掉**，
 * 再把剩下的点连成一条折线。手写笔迹几乎必然回头，于是被剔掉那一段的两端会被
 * 一条直线"抄近道"连上，画面上出现一条凭空的横贯直线。
 *
 * 正确做法是**断开**成多段，各段独立绘制。边界处做线性插值，
 * 让揭示边缘平滑推进，而不是按采样点一格一格跳。
 *
 * `metric` 返回该点的"揭示量"（sweep 用 x 比例，center 用到中心的归一化距离），
 * `threshold` 是当前进度对应的阈值。
 */
function splitDoodleVisible(
  pts: Array<[number, number]>,
  metric: (point: [number, number]) => number,
  threshold: number
): Array<Array<[number, number]>> {
  const out: Array<Array<[number, number]>> = []
  const lerp = (a: [number, number], b: [number, number], t: number): [number, number] => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t
  ]
  /** 交点参数：从 prev 到 cur 上，metric 正好等于 threshold 的位置。 */
  const crossing = (prev: [number, number], cur: [number, number]): number => {
    const vp = metric(prev)
    const vc = metric(cur)
    if (vp === vc) return -1
    const t = (threshold - vp) / (vc - vp)
    return t > 0 && t < 1 ? t : -1
  }
  let run: Array<[number, number]> = []
  for (let i = 0; i < pts.length; i += 1) {
    const cur = pts[i]
    if (metric(cur) <= threshold) {
      if (!run.length && i > 0) {
        const t = crossing(pts[i - 1], cur)
        if (t >= 0) run.push(lerp(pts[i - 1], cur, t))
      }
      run.push(cur)
      continue
    }
    if (run.length) {
      const t = crossing(pts[i - 1], cur)
      if (t >= 0) run.push(lerp(pts[i - 1], cur, t))
      if (run.length >= 2) out.push(run)
      run = []
    }
  }
  if (run.length >= 2) out.push(run)
  return out
}

/** 按固定间距在折线上采样（喷枪 / 印章用）。 */
function sampleDoodlePoints(pts: Array<[number, number]>, step: number): Array<[number, number]> {
  const out: Array<[number, number]> = []
  if (pts.length < 2) return out
  const gap = Math.max(0.5, step)
  out.push(pts[0])
  let carry = 0
  for (let i = 1; i < pts.length; i += 1) {
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i]
    const seg = Math.hypot(x1 - x0, y1 - y0)
    if (seg <= 0) continue
    let pos = gap - carry
    while (pos <= seg) {
      const t = pos / seg
      out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t])
      pos += gap
    }
    carry = (carry + seg) % gap
  }
  return out
}

/** 相邻点间隔过大时线性补点，保证笔迹贴合鼠标轨迹而不是“抄近道”。 */
function resampleDoodlePoints(pts: Array<[number, number]>, maxGap: number): Array<[number, number]> {
  if (pts.length < 2) return pts.slice()
  const out: Array<[number, number]> = [pts[0]]
  const gap = Math.max(0.75, maxGap)
  for (let i = 1; i < pts.length; i += 1) {
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i]
    const dist = Math.hypot(x1 - x0, y1 - y0)
    const steps = Math.max(1, Math.ceil(dist / gap))
    for (let k = 1; k <= steps; k += 1) {
      const t = k / steps
      out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t])
    }
  }
  return out
}

/** 轻度平滑：权重偏向当前点，既去抖又不明显偏离原始轨迹。 */
function smoothDoodlePoints(pts: Array<[number, number]>, passes = 1): Array<[number, number]> {
  let out = pts
  for (let k = 0; k < passes; k += 1) {
    if (out.length < 3) break
    const next: Array<[number, number]> = [out[0]]
    for (let i = 1; i < out.length - 1; i += 1) {
      next.push([
        (out[i - 1][0] + out[i][0] * 6 + out[i + 1][0]) / 8,
        (out[i - 1][1] + out[i][1] * 6 + out[i + 1][1]) / 8
      ])
    }
    next.push(out[out.length - 1])
    out = next
  }
  return out
}

/**
 * perfect-freehand（steveruizok/perfect-freehand）思路的变宽描边轮廓：
 * 按移动速度收窄、两端收尖，再生成左右偏移点合成多边形，填色得到自然笔迹。
 */
function doodleStrokeOutline(pts: Array<[number, number]>, width: number, taper: number): Array<[number, number]> {
  const n = pts.length
  if (n < 2) return []
  const radius: number[] = []
  for (let i = 0; i < n; i += 1) {
    const prev = pts[Math.max(0, i - 1)]
    const next = pts[Math.min(n - 1, i + 1)]
    const speed = Math.hypot(next[0] - prev[0], next[1] - prev[1])
    const norm = Math.min(1, speed / Math.max(1, width * 4))
    radius.push(width * (1 - norm * 0.45))
  }
  const taperCount = Math.max(1, Math.round(n * taper))
  for (let i = 0; i < taperCount; i += 1) {
    const f = (i + 1) / taperCount
    radius[i] *= f
    radius[n - 1 - i] *= f
  }
  const left: Array<[number, number]> = []
  const right: Array<[number, number]> = []
  for (let i = 0; i < n; i += 1) {
    const prev = pts[Math.max(0, i - 1)]
    const next = pts[Math.min(n - 1, i + 1)]
    let dx = next[0] - prev[0]
    let dy = next[1] - prev[1]
    const len = Math.hypot(dx, dy) || 1
    dx /= len
    dy /= len
    const nx = -dy
    const ny = dx
    const r = radius[i]
    left.push([pts[i][0] + nx * r, pts[i][1] + ny * r])
    right.push([pts[i][0] - nx * r, pts[i][1] - ny * r])
  }
  return [...left, ...right.reverse()]
}

function fillDoodleOutline(ctx: CanvasRenderingContext2D, poly: Array<[number, number]>): void {
  if (poly.length < 3) return
  ctx.beginPath()
  ctx.moveTo(poly[0][0], poly[0][1])
  for (let i = 1; i < poly.length; i += 1) ctx.lineTo(poly[i][0], poly[i][1])
  ctx.closePath()
  ctx.fill()
}

type StampSample = { x: number; y: number; angle: number }

function sampleDoodleStamps(pts: Array<[number, number]>, step: number): StampSample[] {
  const out: StampSample[] = []
  if (pts.length < 2) return out
  const gap = Math.max(0.5, step)
  let carry = 0
  for (let i = 1; i < pts.length; i += 1) {
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i]
    const seg = Math.hypot(x1 - x0, y1 - y0)
    if (seg <= 0) continue
    const angle = Math.atan2(y1 - y0, x1 - x0)
    let pos = gap - carry
    while (pos <= seg) {
      const t = pos / seg
      out.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, angle })
      pos += gap
    }
    carry = (carry + seg) % gap
  }
  return out
}

const builtinStampCache = new Map<string, HTMLCanvasElement>()

/** 程序化生成内置笔刷图（无需随包图片素材）。 */
function getBuiltinStamp(kind: string): HTMLCanvasElement {
  const cached = builtinStampCache.get(kind)
  if (cached) return cached
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const c = size / 2
  ctx.fillStyle = '#ffffff'
  if (kind === 'soft') {
    const gradient = ctx.createRadialGradient(c, c, 0, c, c, c)
    gradient.addColorStop(0, 'rgba(255,255,255,1)')
    gradient.addColorStop(0.55, 'rgba(255,255,255,0.75)')
    gradient.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.arc(c, c, c, 0, Math.PI * 2)
    ctx.fill()
  } else if (kind === 'hard') {
    ctx.beginPath()
    ctx.arc(c, c, c * 0.86, 0, Math.PI * 2)
    ctx.fill()
  } else if (kind === 'dot') {
    ctx.beginPath()
    ctx.arc(c, c, c * 0.9, 0, Math.PI * 2)
    ctx.fill()
  } else if (kind === 'ring') {
    ctx.beginPath()
    ctx.arc(c, c, c * 0.9, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath()
    ctx.arc(c, c, c * 0.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalCompositeOperation = 'source-over'
  } else if (kind === 'sparkle') {
    ctx.beginPath()
    for (let i = 0; i < 8; i += 1) {
      const r = i % 2 === 0 ? c * 0.98 : c * 0.3
      const a = (i * Math.PI) / 4 - Math.PI / 2
      const x = c + Math.cos(a) * r
      const y = c + Math.sin(a) * r
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
    ctx.fill()
  } else if (kind === 'cross') {
    const arm = c * 0.92
    const thick = c * 0.3
    ctx.fillRect(c - thick, c - arm, thick * 2, arm * 2)
    ctx.fillRect(c - arm, c - thick, arm * 2, thick * 2)
  } else if (kind === 'star5') {
    const outer = c * 0.96
    const inner = c * 0.42
    ctx.beginPath()
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? outer : inner
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const x = c + Math.cos(a) * r
      const y = c + Math.sin(a) * r
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
    ctx.fill()
  } else if (kind === 'heart') {
    const s = size * 0.8
    ctx.beginPath()
    ctx.moveTo(c, c + s * 0.35)
    ctx.bezierCurveTo(c - s * 0.5, c - s * 0.05, c - s * 0.3, c - s * 0.5, c, c - s * 0.15)
    ctx.bezierCurveTo(c + s * 0.3, c - s * 0.5, c + s * 0.5, c - s * 0.05, c, c + s * 0.35)
    ctx.closePath()
    ctx.fill()
  } else if (kind === 'grass') {
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath()
      ctx.moveTo(c, c * 1.7)
      ctx.quadraticCurveTo(c + i * c * 0.65, c * 0.8, c + i * c * 0.95, c * 0.08)
      ctx.quadraticCurveTo(c + i * c * 0.5, c * 0.95, c, c * 1.7)
      ctx.closePath()
      ctx.fill()
    }
  } else if (kind === 'chalk') {
    ctx.beginPath()
    ctx.arc(c, c, c * 0.78, 0, Math.PI * 2)
    ctx.fill()
    for (let i = 0; i < 64; i += 1) {
      const a = fadeHash(i * 1.7, 3.3) * Math.PI * 2
      const rr = c * (0.6 + fadeHash(i * 2.3, 5.1) * 0.36)
      ctx.globalAlpha = 0.35 + fadeHash(i, 9.1) * 0.55
      ctx.beginPath()
      ctx.arc(c + Math.cos(a) * rr, c + Math.sin(a) * rr, 1 + fadeHash(i, 4.7) * 2.4, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  } else if (kind === 'watercolor') {
    for (let i = 0; i < 10; i += 1) {
      const a = fadeHash(i * 3.7, 1.9) * Math.PI * 2
      const rr = fadeHash(i * 5.1, 7.3) * c * 0.5
      ctx.globalAlpha = 0.12 + fadeHash(i * 2.1, 4.4) * 0.2
      ctx.beginPath()
      ctx.arc(c + Math.cos(a) * rr, c + Math.sin(a) * rr, c * (0.22 + fadeHash(i, 6.1) * 0.38), 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  } else if (kind === 'leaf') {
    ctx.beginPath()
    ctx.moveTo(c, c * 0.1)
    ctx.quadraticCurveTo(c * 1.9, c, c, c * 1.9)
    ctx.quadraticCurveTo(c * 0.1, c, c, c * 0.1)
    ctx.closePath()
    ctx.fill()
  } else {
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2
      const rr = c * (0.3 + fadeHash(i * 3.1, 7.7) * 0.4)
      const r = c * (0.28 + fadeHash(i * 5.3, 1.1) * 0.3)
      ctx.beginPath()
      ctx.arc(c + Math.cos(a) * rr, c + Math.sin(a) * rr, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  builtinStampCache.set(kind, canvas)
  return canvas
}

const tintedStampCache = new Map<string, HTMLCanvasElement>()

function getTintedStamp(kind: string, color: string): HTMLCanvasElement {
  const key = `${kind}|${color}`
  const cached = tintedStampCache.get(key)
  if (cached) return cached
  const base = getBuiltinStamp(kind)
  const canvas = document.createElement('canvas')
  canvas.width = base.width
  canvas.height = base.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return base
  ctx.drawImage(base, 0, 0)
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = color
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  tintedStampCache.set(key, canvas)
  return canvas
}

/** 用指定笔刷画一段折线（圆笔 / 马克笔 / 霓虹 / 喷枪 / 虚线 / 书法 / 印章）。 */
function paintDoodleBrush(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  color: string,
  width: number,
  glow: number,
  brush: string,
  brushImg: CanvasImageSource | null,
  stampKind: string,
  spacing: number,
  seed: number
): void {
  if (pts.length < 2) return
  const smooth = smoothDoodlePoints(resampleDoodlePoints(pts, Math.max(1, width * 0.4)), 1)
  ctx.save()
  const baseAlpha = ctx.globalAlpha
  ctx.fillStyle = color
  ctx.strokeStyle = color
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = width
  if (brush === 'spray') {
    for (const [x, y] of sampleDoodlePoints(smooth, Math.max(1, width * 0.22))) {
      for (let k = 0; k < 7; k += 1) {
        const angle = fadeHash(x * 0.13 + k * 1.7 + seed, y * 0.17 + k * 2.3) * Math.PI * 2
        const radius = Math.sqrt(fadeHash(x * 0.31 + k * 3.1, y * 0.29 + k * 0.7 + seed)) * width * 0.85
        ctx.globalAlpha = baseAlpha * 0.5
        ctx.beginPath()
        ctx.arc(
          x + Math.cos(angle) * radius,
          y + Math.sin(angle) * radius,
          Math.max(0.5, width * (0.08 + fadeHash(x + k, y - k) * 0.14)),
          0,
          Math.PI * 2
        )
        ctx.fill()
      }
    }
    ctx.globalAlpha = baseAlpha
  } else if (brush === 'stamp') {
    const image = brushImg ?? getTintedStamp(stampKind, color)
    const size = width * 3.2
    for (const sample of sampleDoodleStamps(smooth, Math.max(2, size * Math.max(0.12, spacing)))) {
      const jitter = fadeHash(sample.x * 0.05, sample.y * 0.07 + seed)
      const scale = 1 + (jitter - 0.5) * 0.35
      ctx.save()
      ctx.translate(sample.x, sample.y)
      ctx.rotate(sample.angle + (jitter - 0.5) * 0.6)
      ctx.drawImage(image, (-size * scale) / 2, (-size * scale) / 2, size * scale, size * scale)
      ctx.restore()
    }
  } else if (brush === 'dashed') {
    ctx.setLineDash([Math.max(2, width * 1.8), Math.max(2, width * 1.3)])
    ctx.lineWidth = width * 0.9
    ctx.beginPath()
    ctx.moveTo(smooth[0][0], smooth[0][1])
    for (let i = 1; i < smooth.length; i += 1) ctx.lineTo(smooth[i][0], smooth[i][1])
    ctx.stroke()
  } else {
    if (brush === 'marker') ctx.globalAlpha = baseAlpha * 0.5
    if (brush === 'neon') {
      ctx.shadowColor = color
      ctx.shadowBlur = width * 4
    } else if (glow > 0) {
      ctx.shadowColor = color
      ctx.shadowBlur = glow * width * 2.5
    }
    const taper = brush === 'calligraphy' ? 0.1 : 0.22
    fillDoodleOutline(ctx, doodleStrokeOutline(smooth, width * (brush === 'marker' ? 1.25 : 1), taper))
    if (brush === 'neon') {
      ctx.shadowBlur = 0
      ctx.globalAlpha = baseAlpha
      fillDoodleOutline(ctx, doodleStrokeOutline(smooth, width * 0.45, taper))
    }
  }
  ctx.restore()
}

/**
 * 在合成画布上绘制涂鸦效果（引擎级独立叠加层，与目标图层无关，无视频也能渲染）。
 * - bg 打开时先铺满背景（可遮住下层画面）
 * - 笔迹按 mode 做显影动画；支持多种笔刷与图片印章
 */
/**
 * 长度类参数的归一化基准（短边像素）。
 *
 * 一批描边 / 光圈 / 笔宽参数原来是**裸像素** —— 比如 `lineWidth = ringWidth` 直接用。
 * 后果是同一个数值在不同画幅下相对粗细完全不同：1080p 上合适的描边，4K 上只有一半相对宽度，
 * 540p 预览上又粗一倍。表现就是「预览和成片长得不一样」。
 *
 * 取 1080 当基准而不是 1：1080p 下换算系数正好是 1，**既有工程的观感一点不变**，
 * 其它分辨率跟着等比缩放。
 */
const PX_BASE_SHORT_SIDE = 1080

/** 把按 1080p 标定的像素值换算到当前画幅。 */
function scalePx(value: number, width: number, height: number): number {
  return (value / PX_BASE_SHORT_SIDE) * Math.min(width, height)
}

/** 笔宽沿用同一个基准。 */
const DOODLE_WIDTH_BASE = PX_BASE_SHORT_SIDE

export function paintDoodle(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  effect: AppliedEffect,
  /**
   * 片段内时间（秒）。**刻意不参与笔刷种子**。
   *
   * 原来最后一个分支传的种子是 `index + timeSec`（逐帧递增），而喷枪的散点角度/半径与
   * 印章的抖动/旋转都由种子经 `fadeHash` 决定 —— 于是 time / order 两种模式下
   * 每一帧都重新洗牌，颗粒在原地"沸腾"闪烁。种子必须只跟笔画序号有关。
   * 参数保留是为了不破坏调用方签名。
   */
  _timeSec = 0
): void {
  const values = valuesOf(effect)
  const strokes = parseDoodleStrokes(strParam(values, 'strokes', '[]'))
  if (boolParam(values, 'bg', false)) {
    ctx.save()
    ctx.globalAlpha = clamp(numParam(values, 'bgOpacity', 1), 0, 1)
    ctx.fillStyle = strParam(values, 'bgColor', '#ffffff')
    ctx.fillRect(0, 0, width, height)
    ctx.restore()
  }
  if (!strokes.length) return
  const p = clamp(effect.progress ?? 1, 0, 1)
  const mode = strParam(values, 'mode', 'time')
  const stagger = clamp(numParam(values, 'stagger', 0.5), 0, 0.95)
  const glow = clamp(numParam(values, 'glow', 0.35), 0, 1)
  const opacity = clamp(numParam(values, 'opacity', 1), 0, 1)
  const widthScale = clamp(numParam(values, 'width', 1), 0.2, 6)
  const defColor = strParam(values, 'color', '#ffe14a')
  const defBrush = strParam(values, 'brush', 'round')
  const brushSize = clamp(numParam(values, 'brushSize', 6), 0.5, 48)
  const spacing = clamp(numParam(values, 'spacing', 0.6), 0.1, 3)
  const brushPath = strParam(values, 'brushImg', '')
  const brushImg = brushPath ? effectImageLookup(brushPath) : null
  const stampKind = strParam(values, 'stamp', 'soft')
  const total = strokes.length
  const cx = width / 2
  const cy = height / 2
  const maxDist = Math.hypot(cx, cy)
  // 笔宽按短边等比：横屏竖屏、预览与导出，相对粗细都一致
  const widthUnit = Math.min(width, height) / DOODLE_WIDTH_BASE
  ctx.save()
  strokes.forEach((stroke, index) => {
    const pts = stroke.points.map(([x, y]) => [x * width, y * height] as [number, number])
    const color = stroke.color || defColor
    const brush = stroke.brush || defBrush
    const strokeWidth = Math.max(0.6, (stroke.width ?? brushSize) * widthScale * widthUnit)
    const strokeAlpha = clamp(opacity * (stroke.opacity ?? 1), 0, 1)
    ctx.globalAlpha = strokeAlpha
    const paint = (line: Array<[number, number]>): void => {
      // 种子恒为 index：喷枪/印章的颗粒必须在时间上稳定，不能逐帧重洗
      paintDoodleBrush(ctx, line, color, strokeWidth, glow, brush, brushImg, stampKind, spacing, index)
    }
    if (mode === 'sweep' || mode === 'center') {
      /**
       * 空间揭示。断成多段而不是剔点 —— 见 `splitDoodleVisible` 的说明。
       * 阈值仍留 1.08 的余量，保证进度到 1 时边缘的笔迹一定全部画出来。
       */
      const metric =
        mode === 'sweep'
          ? ([x]: [number, number]): number => x / Math.max(1, width)
          : ([x, y]: [number, number]): number => Math.hypot(x - cx, y - cy) / Math.max(1, maxDist)
      for (const line of splitDoodleVisible(pts, metric, p * 1.08)) paint(line)
      return
    }
    if (mode === 'random') {
      const appear = clamp((p - fadeHash(index * 3.7, 1.3) * 0.6) / 0.4, 0, 1)
      if (appear <= 0) return
      ctx.globalAlpha = strokeAlpha * appear
      paint(pts)
      return
    }
    if (mode === 'fade') {
      /**
       * 整体渐显。原来这个分支根本不存在 —— fade 既不进 sweep/center 也不进 random，
       * 落到最后的 `upTo = 1` 上，于是全程满不透明度画全部笔迹，**这个选项是死的**。
       * （编辑器自己 repaint 时固定传 `mode:'fade', progress:1`，所以在编辑器里永远看不出来。）
       */
      ctx.globalAlpha = strokeAlpha * p
      paint(pts)
      return
    }
    let upTo = 1
    if (mode === 'time') {
      const start = total > 1 ? (index / (total - 1)) * stagger : 0
      upTo = clamp((p - start) / Math.max(0.05, 1 - start), 0, 1)
    } else if (mode === 'order') {
      /**
       * 逐笔绘制。原来是 `index * slot * (1 - stagger)`，也就是 stagger 越大越**不**错开 ——
       * 和 time 模式（越大越错开）方向相反，同一根滑杆在两个模式下行为矛盾。
       *
       * 现在统一语义：stagger=0 全部同时画，stagger=1 严格一笔接一笔。
       * `span` 是单笔的绘制时长，`start` 是它的起点，两者都随 stagger 单调变化。
       */
      const slot = 1 / total
      const start = index * slot * stagger
      const span = Math.max(0.05, 1 - start - (total - 1 - index) * slot * stagger)
      upTo = clamp((p - start) / span, 0, 1)
    }
    const partial = partialDoodlePoints(pts, upTo)
    if (partial.length >= 2) paint(partial)
  })
  ctx.restore()
}

/**
 * 遮罩卡点揭示：按卡点用不同尺寸/位置的遮罩逐个揭开画面（新遮罩出现即替换旧的），
 * 最后一个遮罩居中并放大到全屏，完成揭示。卡点优先用所选音频轨的标记，没有则用默认间隔。
 */
function maskEaseOutBack(t: number): number {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

function maskEaseOutBounce(t: number): number {
  const n1 = 7.5625
  const d1 = 2.75
  if (t < 1 / d1) return n1 * t * t
  if (t < 2 / d1) {
    const x = t - 1.5 / d1
    return n1 * x * x + 0.75
  }
  if (t < 2.5 / d1) {
    const x = t - 2.25 / d1
    return n1 * x * x + 0.9375
  }
  const x = t - 2.625 / d1
  return n1 * x * x + 0.984375
}

/** 单个遮罩形状路径（矩形/圆角/圆/椭圆/菱形/三角/六边/星形/不规则）。 */
function maskShapePath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  bw: number,
  bh: number,
  shape: string
): void {
  const rx = bw / 2
  const ry = bh / 2
  const x = cx - rx
  const y = cy - ry
  ctx.beginPath()
  if (shape === 'circle' || shape === 'ellipse') {
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
    return
  }
  if (shape === 'rounded') {
    addRoundRect(ctx, x, y, bw, bh, Math.min(bw, bh) * 0.16)
    return
  }
  if (shape === 'diamond') {
    ctx.moveTo(cx, y)
    ctx.lineTo(x + bw, cy)
    ctx.lineTo(cx, y + bh)
    ctx.lineTo(x, cy)
    ctx.closePath()
    return
  }
  if (shape === 'triangle') {
    ctx.moveTo(cx, y)
    ctx.lineTo(x + bw, y + bh)
    ctx.lineTo(x, y + bh)
    ctx.closePath()
    return
  }
  if (shape === 'hexagon') {
    const k = bw * 0.25
    ctx.moveTo(x + k, y)
    ctx.lineTo(x + bw - k, y)
    ctx.lineTo(x + bw, cy)
    ctx.lineTo(x + bw - k, y + bh)
    ctx.lineTo(x + k, y + bh)
    ctx.lineTo(x, cy)
    ctx.closePath()
    return
  }
  if (shape === 'star') {
    const outer = Math.min(rx, ry)
    const inner = outer * 0.45
    for (let i = 0; i < 10; i += 1) {
      const rr = i % 2 === 0 ? outer : inner
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const px = cx + Math.cos(a) * rr * (rx / outer)
      const py = cy + Math.sin(a) * rr * (ry / outer)
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    return
  }
  if (shape === 'blob') {
    const steps = 24
    for (let i = 0; i <= steps; i += 1) {
      const a = (i / steps) * Math.PI * 2
      const wobble =
        1 + (fadeHash(Math.cos(a) * 3.1 + 7.7, Math.sin(a) * 2.9 + 1.3) - 0.5) * 0.35
      const px = cx + Math.cos(a) * rx * wobble
      const py = cy + Math.sin(a) * ry * wobble
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    return
  }
  if (shape === 'heart') {
    const dip = cy - ry * 0.35
    const tip = cy + ry * 0.9
    ctx.moveTo(cx, tip)
    ctx.bezierCurveTo(cx - rx * 1.2, cy - ry * 0.1, cx - rx * 0.85, cy - ry * 1.0, cx, dip)
    ctx.bezierCurveTo(cx + rx * 0.85, cy - ry * 1.0, cx + rx * 1.2, cy - ry * 0.1, cx, tip)
    ctx.closePath()
    return
  }
  addRoundRect(ctx, x, y, bw, bh, 6)
}

function applyMaskBeatsWork(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const item = [...effects].reverse().find((effect) => effect.id === 'fx-mask-beats')
  if (!item) return
  const values = valuesOf(item)
  const W = work.width
  const H = work.height
  if (W <= 1 || H <= 1) return
  const time = item.time ?? 0
  const duration = Math.max(0.1, item.duration ?? 5)
  const interval = clamp(numParam(values, 'interval', 0.5), 0.05, 5)
  const resolved =
    item.beats && item.beats.length
      ? item.beats
      : maskBeatsResolver(item.clipId ?? '', values, duration)
  let beats = (resolved.length ? resolved : []).filter((t) => t >= -0.0001 && t <= duration + 0.0001)
  if (!beats.length) {
    for (let t = 0; t < duration; t += interval) beats.push(t)
  }
  beats = [...new Set(beats.map((t) => Math.max(0, t)))].sort((a, b) => a - b)
  const maxCount = Math.max(0, Math.round(numParam(values, 'maxCount', 0)))
  if (maxCount > 0 && beats.length > maxCount) {
    const sampled: number[] = []
    for (let i = 0; i < maxCount; i += 1) {
      sampled.push(beats[Math.round((i / Math.max(1, maxCount - 1)) * (beats.length - 1))])
    }
    beats = [...new Set(sampled)].sort((a, b) => a - b)
  }

  const temp = snapshotWork('mask-beats', work)
  if (!temp) return

  workCtx.setTransform(1, 0, 0, 1, 0, 0)
  workCtx.clearRect(0, 0, W, H)
  workCtx.save()
  workCtx.globalAlpha = clamp(numParam(values, 'bgOpacity', 0), 0, 1)
  workCtx.fillStyle = strParam(values, 'bgColor', '#000000')
  workCtx.fillRect(0, 0, W, H)
  workCtx.restore()
  if (!beats.length) return

  let index = -1
  for (let i = 0; i < beats.length; i += 1) if (time >= beats[i] - 0.0001) index = i
  if (index < 0) return

  const shapeRaw = strParam(values, 'shape', 'rect')
  const minSize = clamp(numParam(values, 'minSize', 0.18), 0.03, 1)
  const maxSize = clamp(Math.max(minSize + 0.02, numParam(values, 'maxSize', 0.42)), 0.05, 1.4)
  const inSec = Math.max(0.05, numParam(values, 'inSec', 0.25))
  const finalSec = Math.max(0.05, numParam(values, 'finalSec', 0.8))
  const isLast = index === beats.length - 1

  let shape = shapeRaw
  if (shapeRaw === 'mixed') {
    const pool = ['rect', 'rounded', 'circle', 'ellipse', 'diamond', 'triangle', 'hexagon', 'star', 'blob', 'heart']
    shape = pool[Math.floor(fadeHash(index * 7.3 + 0.9, 4.1) * pool.length) % pool.length]
  }

  const aspectMode = strParam(values, 'aspectMode', 'auto')
  const aspectRange = clamp(numParam(values, 'aspectRange', 0.6), 0, 1)
  const baseAspect =
    aspectMode === 'square'
      ? 1
      : aspectMode === 'wide'
        ? 1.6
        : aspectMode === 'tall'
          ? 0.62
          : aspectMode === 'banner'
            ? 2.33
            : aspectMode === 'portrait'
              ? 0.75
              : 1
  const jitter =
    1 + (fadeHash(index * 2.3 + 0.5, 5.7) - 0.5) * (aspectMode === 'auto' ? 1.6 : 0.9) * aspectRange
  const keepRatio = boolParam(values, 'keepRatio', true)
  const symmetric =
    shape === 'circle' ||
    shape === 'star' ||
    shape === 'hexagon' ||
    shape === 'heart' ||
    shape === 'blob'
  const aspect = keepRatio && symmetric ? 1 : clamp(baseAspect * jitter, 0.3, 3)

  let bw = (minSize + fadeHash(index * 4.3 + 1.7, 2.9) * (maxSize - minSize)) * W
  let bh = bw / aspect
  if (bh > H * 0.86) {
    const k = (H * 0.86) / bh
    bh *= k
    bw *= k
  }
  if (bw > W * 0.86) {
    const k = (W * 0.86) / bw
    bw *= k
    bh *= k
  }
  let cx = fadeHash(index * 3.9 + 0.7, 7.3) * Math.max(1, W - bw) + bw / 2
  let cy = fadeHash(index * 5.7 + 1.1, 3.1) * Math.max(1, H - bh) + bh / 2

  const rotateMode = strParam(values, 'rotateMode', 'random')
  let rotate = 0
  if (rotateMode === 'fixed') {
    rotate = clamp(numParam(values, 'rotateAngle', 0), -180, 180)
  } else if (rotateMode === 'random') {
    rotate = (fadeHash(index * 6.1, 8.7) - 0.5) * 2 * clamp(numParam(values, 'rotateRange', 12), 0, 90)
  }

  let alpha = 1
  if (isLast) {
    const startScale = 0.42 + fadeHash(0.37, 0.91) * 0.16
    const t = clamp((time - beats[index]) / finalSec, 0, 1)
    const e = 1 - Math.pow(1 - t, 3)
    const scale = startScale + (1 - startScale) * e
    bw = W * scale
    bh = H * scale
    cx = W / 2
    cy = H / 2
    rotate = 0
  } else {
    const t = clamp((time - beats[index]) / inSec, 0, 1)
    const anim = strParam(values, 'switchAnim', 'none')
    const e = 1 - Math.pow(1 - t, 3)
    if (anim === 'fade') {
      alpha = t
    } else if (anim === 'scale') {
      const s = 0.45 + 0.55 * e
      bw *= s
      bh *= s
    } else if (anim === 'pop') {
      const s = Math.max(0.15, maskEaseOutBack(t))
      bw *= s
      bh *= s
    } else if (anim === 'bounce') {
      const s = Math.max(0.15, maskEaseOutBounce(t))
      bw *= s
      bh *= s
    } else if (anim === 'spin') {
      const s = 0.4 + 0.6 * e
      bw *= s
      bh *= s
      rotate += (1 - e) * 35
    } else if (anim === 'iris') {
      const s = 0.05 + 0.95 * e
      bw *= s
      bh *= s
    } else if (anim === 'slide-left') {
      cx -= (1 - e) * (W * 0.5 + bw)
    } else if (anim === 'slide-right') {
      cx += (1 - e) * (W * 0.5 + bw)
    } else if (anim === 'slide-up') {
      cy -= (1 - e) * (H * 0.5 + bh)
    } else if (anim === 'slide-down') {
      cy += (1 - e) * (H * 0.5 + bh)
    }
  }
  const edge = strParam(values, 'edge', 'none')
  const edgeColor = strParam(values, 'edgeColor', '#ffffff')
  const edgeWidth = Math.max(1, numParam(values, 'edgeWidth', 6))
  const edgeStrength = clamp(numParam(values, 'edgeStrength', 0.85), 0, 1)
  const fullFrame = bw >= W * 0.985 && bh >= H * 0.985
  const applyRotate = (): void => {
    if (rotate !== 0) {
      workCtx.translate(cx, cy)
      workCtx.rotate((rotate * Math.PI) / 180)
      workCtx.translate(-cx, -cy)
    }
  }

  workCtx.save()
  if (edge === 'shadow' && !fullFrame) {
    workCtx.save()
    applyRotate()
    workCtx.translate(0, Math.max(2, edgeWidth * 0.6))
    workCtx.globalAlpha = edgeStrength * 0.55
    workCtx.fillStyle = '#000000'
    maskShapePath(workCtx, cx, cy, bw, bh, shape)
    workCtx.fill()
    workCtx.restore()
  }
  workCtx.save()
  applyRotate()
  maskShapePath(workCtx, cx, cy, bw, bh, shape)
  workCtx.clip()
  workCtx.setTransform(1, 0, 0, 1, 0, 0)
  workCtx.globalAlpha = alpha
  workCtx.drawImage(temp, 0, 0)
  workCtx.restore()
  if (edge !== 'none' && edge !== 'shadow' && !fullFrame) {
    const glowSize = Math.max(0, numParam(values, 'glowSize', 28))
    const glowStrength = clamp(numParam(values, 'glowStrength', 0.9), 0, 1)
    if (edge === 'glow' || edge === 'neon' || edge === 'soft') {
      if (glowSize > 0 && glowStrength > 0) {
        workCtx.save()
        applyRotate()
        maskShapePath(workCtx, cx, cy, bw, bh, shape)
        workCtx.strokeStyle = edgeColor
        workCtx.lineWidth = Math.max(1, edgeWidth)
        workCtx.shadowColor = edgeColor
        workCtx.shadowBlur = edge === 'soft' ? glowSize * 1.4 : glowSize
        workCtx.globalAlpha = edge === 'soft' ? glowStrength * 0.6 : glowStrength
        workCtx.stroke()
        if (edge !== 'soft') workCtx.stroke()
        workCtx.restore()
      }
      workCtx.save()
      applyRotate()
      maskShapePath(workCtx, cx, cy, bw, bh, shape)
      workCtx.strokeStyle = edge === 'neon' ? '#ffffff' : edgeColor
      workCtx.lineWidth = edge === 'neon' ? Math.max(1, edgeWidth * 0.6) : edgeWidth
      workCtx.globalAlpha = edgeStrength
      workCtx.stroke()
      workCtx.restore()
    } else {
      workCtx.save()
      applyRotate()
      maskShapePath(workCtx, cx, cy, bw, bh, shape)
      workCtx.strokeStyle = edgeColor
      workCtx.lineWidth = edgeWidth
      workCtx.globalAlpha = edgeStrength
      workCtx.stroke()
      workCtx.restore()
    }
  }
  workCtx.restore()
  void box
}

/**
 * 对角遮罩滑入（单层）：沿一条对角线把素材切成两块，两块同时从对角的两端滑入，
 * 到位后拼合成完整素材（遮罩随素材一起滑动）。不同轨道自动轮流使用两条对角线。
 */
function applyDiagSplitWork(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const item = [...effects].reverse().find((effect) => effect.id === 'fx-diag-split-in')
  if (!item) return
  const values = valuesOf(item)
  const W = work.width
  const H = work.height
  if (W <= 1 || H <= 1) return
  const time = Math.max(0, item.time ?? 0)
  const delay = clamp(numParam(values, 'delay', 0), 0, 5)
  const dur = clamp(numParam(values, 'duration', 0.7), 0.05, 5)
  const stagger = clamp(numParam(values, 'stagger', 0), 0, 2)
  const distance = clamp(numParam(values, 'distance', 1), 0, 3)
  const ease = strParam(values, 'ease', 'easeOut')
  const diagRaw = strParam(values, 'diagonal', 'auto')
  const layerIndex = item.layerIndex ?? 0
  const useMain = diagRaw === 'main' ? true : diagRaw === 'anti' ? false : layerIndex % 2 === 0

  const p0: [number, number] = useMain ? [0, 0] : [W, 0]
  const p1: [number, number] = useMain ? [W, H] : [0, H]
  const pieces = useMain
    ? [
      { tri: [[0, 0], [W, 0], [W, H]], ux: 1, uy: -1 },
      { tri: [[0, 0], [0, H], [W, H]], ux: -1, uy: 1 }
    ]
    : [
      { tri: [[0, 0], [W, 0], [0, H]], ux: -1, uy: -1 },
      { tri: [[W, 0], [W, H], [0, H]], ux: 1, uy: 1 }
    ]

  const temp = snapshotWork('diag-split', work)
  if (!temp) return

  workCtx.setTransform(1, 0, 0, 1, 0, 0)
  workCtx.clearRect(0, 0, W, H)
  const bgOpacity = clamp(numParam(values, 'bgOpacity', 0), 0, 1)
  if (bgOpacity > 0) {
    workCtx.save()
    workCtx.globalAlpha = bgOpacity
    workCtx.fillStyle = strParam(values, 'bgColor', '#000000')
    workCtx.fillRect(0, 0, W, H)
    workCtx.restore()
  }

  const travel = distance * Math.max(W, H) * 0.7071
  const diagLen = Math.max(1, Math.hypot(W, H))
  const tanx = (p1[0] - p0[0]) / diagLen
  const tany = (p1[1] - p0[1]) / diagLen

  const locals = pieces.map((_, index) => clamp((time - delay - index * stagger) / dur, 0, 1))
  const offsets = locals.map((local) => travel * (1 - clamp(applyEase(ease, local), 0, 1)))
  const lastLocal = locals.reduce((max, value) => Math.max(max, value), 0)
  // 两块都拼合到位后直接整幅绘制，避免对角两块拼接处的抗锯齿接缝。
  if (offsets.every((value) => value <= 0.01)) {
    workCtx.globalAlpha = 1
    workCtx.drawImage(temp, 0, 0)
  } else {
    pieces.forEach((piece, index) => {
      const off = offsets[index]
      workCtx.save()
      workCtx.translate(piece.ux * off, piece.uy * off)
      workCtx.beginPath()
      workCtx.moveTo(piece.tri[0][0], piece.tri[0][1])
      workCtx.lineTo(piece.tri[1][0], piece.tri[1][1])
      workCtx.lineTo(piece.tri[2][0], piece.tri[2][1])
      workCtx.closePath()
      workCtx.clip()
      workCtx.globalAlpha = 1
      workCtx.drawImage(temp, 0, 0)
      workCtx.restore()
    })
  }

  if (boolParam(values, 'seam', false) && lastLocal > 0) {
    const spread = diagLen * 1.2
    workCtx.save()
    workCtx.globalAlpha = lastLocal
    workCtx.strokeStyle = strParam(values, 'seamColor', '#ffffff')
    workCtx.lineWidth = Math.max(1, numParam(values, 'seamWidth', 4))
    workCtx.beginPath()
    workCtx.moveTo(p0[0] - tanx * spread, p0[1] - tany * spread)
    workCtx.lineTo(p1[0] + tanx * spread, p1[1] + tany * spread)
    workCtx.stroke()
    workCtx.restore()
  }
  void box
}

/**
 * 撕纸描边：把素材（抠像轮廓或整幅矩形）裁成撕纸边，外面加纸张色边与投影。
 * inner = 素材撕边切口；outer = 纸边外沿。低分辨率算距离场与噪声后放大，保证实时。
 */

/** `contentBounds` 的复用探测画布（≤200px 宽，带 willReadFrequently）。 */
let probeCanvas: HTMLCanvasElement | null = null

/** 实测画面里「可见素材」的像素范围（alpha 包围盒），比任何适配推算都可靠。 */
function contentBounds(work: HTMLCanvasElement): { x: number; y: number; w: number; h: number } | null {
  const pw = Math.min(200, Math.max(8, work.width))
  const ph = Math.max(2, Math.round((work.height * pw) / Math.max(1, work.width)))
  /**
   * 探测画布单独留一张，不走 `scratchCanvas`：它要 `willReadFrequently: true`
   * （每帧都 getImageData），而那个标记只能在 getContext 时给一次，混进通用池会污染别人。
   */
  if (!probeCanvas) probeCanvas = document.createElement('canvas')
  const probe = probeCanvas
  if (probe.width !== pw || probe.height !== ph) {
    probe.width = pw
    probe.height = ph
  }
  const pc = probe.getContext('2d', { willReadFrequently: true })
  if (!pc) return null
  pc.clearRect(0, 0, pw, ph)
  pc.drawImage(work, 0, 0, pw, ph)
  const data = pc.getImageData(0, 0, pw, ph).data
  let minX = pw
  let minY = ph
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < ph; y += 1) {
    for (let x = 0; x < pw; x += 1) {
      if (data[(y * pw + x) * 4 + 3] <= 24) continue
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
    }
  }
  if (maxX < 0) return null
  const sx = work.width / pw
  const sy = work.height / ph
  return {
    x: minX * sx,
    y: minY * sy,
    w: (maxX - minX + 1) * sx,
    h: (maxY - minY + 1) * sy
  }
}

/** 撕纸描边：带异常兜底 —— 任何内部错误都还原画面，避免整层被清空成黑屏。 */
function applyTornPaperWork(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const item = [...effects].reverse().find((effect) => effect.id === 'fx-torn-paper')
  if (!item) return
  const W = work.width
  const H = work.height
  if (W <= 1 || H <= 1) return
  // 失败回滚用的备份。撕纸实现自己还要一张 scratch，两张必须分开 slot
  const backup = snapshotWork('torn-paper-backup', work)
  try {
    tornPaperImpl(work, workCtx, box, valuesOf(item), item.srcW && item.srcH ? item.srcW / item.srcH : 0)
  } catch (error) {
    // 撕纸效果失败 → 回滚到备份画面（等于这个效果没生效）。
    // 之前完全静默，用户只会觉得「这个效果时好时坏」。
    previewLog.warnOnce('torn-paper-fail', 'effect', '撕纸效果绘制失败，已回滚为原画面', {
      id: item.id,
      画布: `${W}x${H}`,
      detail: error instanceof Error ? `${error.name}: ${error.message}` : String(error)
    })
    previewLog.count('effect.tornPaper.failed')
    workCtx.setTransform(1, 0, 0, 1, 0, 0)
    workCtx.globalAlpha = 1
    workCtx.globalCompositeOperation = 'source-over'
    workCtx.filter = 'none'
    workCtx.clearRect(0, 0, W, H)
    if (backup) workCtx.drawImage(backup, 0, 0)
  }
}

function tornPaperImpl(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  values: MotionValues,
  srcAspect = 0
): void {
  const W = work.width
  const H = work.height
  const edge = Math.max(0, numParam(values, 'edge', 18))
  const rough = clamp(numParam(values, 'rough', 0.6), 0, 1)
  const cell = Math.max(2, numParam(values, 'cell', 34))
  const border = Math.max(0, numParam(values, 'border', 12))

  const scratch = scratchCanvas('torn-paper', W, H)
  if (!scratch) return
  const temp = scratch.canvas
  const tc = scratch.ctx
  // 纸张基准：
  //  · 可见内容（默认）：实测画面里素材的像素范围 —— 素材比画布小多少，纸就多大
  //  · 素材自身 / 自定义比例 / 画布：按比例做一张 contain 进画布的纸
  // 作用范围「整幅矩形」：不量画面里实际有内容的范围，纸张按素材 / 画布比例做（见参数表 silhouette）
  const content = strParam(values, 'silhouette', 'auto') === 'frame' ? null : contentBounds(work)
  const contentOk = Boolean(content && (content.w < W * 0.95 || content.h < H * 0.95))
  const aspectFromAsset = srcAspect > 0 ? srcAspect : 0
  const aspectMode = strParam(values, 'aspectMode', 'visible')
  const paperScale = clamp(numParam(values, 'paperScale', 0.62), 0.1, 1)
  const scale = boolParam(values, 'inset', true) ? paperScale : 1
  let paperW: number
  let paperH: number
  let paperCx: number
  let paperCy: number
  let k: number
  if (aspectMode === 'visible' && contentOk && content) {
    paperW = Math.max(2, content.w * scale)
    paperH = Math.max(2, content.h * scale)
    paperCx = content.x + content.w / 2
    paperCy = content.y + content.h / 2
    k = scale
  } else {
    const aspect =
      aspectMode === 'custom'
        ? clamp(numParam(values, 'customAspect', 0.75), 0.1, 5)
        : aspectMode === 'canvas'
          ? W / Math.max(1, H)
          : aspectFromAsset > 0
            ? aspectFromAsset
            : Math.max(0.05, box.w / Math.max(1, box.h))
    let pw = W
    let ph = W / aspect
    if (ph > H) {
      ph = H
      pw = H * aspect
    }
    paperW = Math.max(2, pw * scale)
    paperH = Math.max(2, ph * scale)
    paperCx = W / 2
    paperCy = H / 2
    k = paperW / Math.max(1, box.w)
  }
  const mw = Number.isFinite(paperW) ? Math.max(2, paperW) : Math.max(2, W * 0.6)
  const mh = Number.isFinite(paperH) ? Math.max(2, paperH) : Math.max(2, H * 0.6)
  const dx = (Number.isFinite(paperCx) ? paperCx : W / 2) - mw / 2
  const dy = (Number.isFinite(paperCy) ? paperCy : H / 2) - mh / 2
  if (!Number.isFinite(k) || k <= 0.01) k = 1
  // 等比缩放整块画面，让素材正好落进这张纸
  tc.save()
  tc.translate(paperCx, paperCy)
  tc.scale(k, k)
  tc.translate(-paperCx, -paperCy)
  tc.drawImage(work, 0, 0)
  tc.restore()

  const paperColor = strParam(values, 'paperColor', '#ffffff')
  const shadowOn = boolParam(values, 'shadow', true)
  const shadowColor = strParam(values, 'shadowColor', '#000000')
  const shadowOpacity = clamp(numParam(values, 'shadowOpacity', 0.45), 0, 1)
  const shadowBlur = Math.max(0, numParam(values, 'shadowBlur', 18))
  const shadowX = numParam(values, 'shadowX', 6)
  const shadowY = numParam(values, 'shadowY', 10)

  // 撕纸轮廓：直接在纸张矩形上生成一条锯齿多边形（幅度=撕边深度，颗粒=锯齿密度）
  const rect = { x: dx, y: dy, w: mw, h: mh }
  const amp = Math.min(Math.max(0, edge), Math.min(mw, mh) * 0.22)
  const seed = Math.abs(Math.round(numParam(values, 'phase', 0) * 97)) + 7
  const buildPath = (): void => tornPath(workCtx, rect, amp, cell, seed, rough)

  workCtx.setTransform(1, 0, 0, 1, 0, 0)
  workCtx.clearRect(0, 0, W, H)

  // 投影：沿同一条撕纸轮廓偏移 + 模糊
  if (shadowOn && shadowOpacity > 0.001) {
    workCtx.save()
    workCtx.globalAlpha = shadowOpacity
    workCtx.filter = shadowBlur > 0.5 ? `blur(${shadowBlur}px)` : 'none'
    workCtx.fillStyle = shadowColor
    workCtx.translate(shadowX, shadowY)
    workCtx.beginPath()
    buildPath()
    workCtx.fill()
    workCtx.restore()
  }

  // 素材：按撕纸轮廓裁切；随后沿轮廓向内描一圈纸色，形成均匀纸边（外沿就是撕边）
  workCtx.save()
  workCtx.beginPath()
  buildPath()
  workCtx.clip()
  workCtx.drawImage(temp, 0, 0)
  if (border > 0.2) {
    workCtx.lineJoin = 'round'
    workCtx.lineWidth = border * 2
    workCtx.strokeStyle = paperColor
    workCtx.beginPath()
    buildPath()
    workCtx.stroke()
  }
  workCtx.restore()
  workCtx.beginPath()
  void box
}

/** 分形值噪声（撕边/噪波变形用）。 */
function fractalNoise(x: number, y: number): number {
  return (
    valueNoise2(x, y) * 0.62 +
    valueNoise2(x * 2.13 + 5.1, y * 2.13 + 7.7) * 0.26 +
    valueNoise2(x * 4.7 + 11.3, y * 4.7 + 3.9) * 0.12
  )
}

/** 生成撕纸轮廓：矩形每边按 cell 步长采样，法向做两档噪声偏移后连成闭合折线。 */
function tornPath(
  ctx: CanvasRenderingContext2D,
  rect: { x: number; y: number; w: number; h: number },
  amp: number,
  cell: number,
  seed: number,
  rough = 0.6
): void {
  if (rect.w < 4 || rect.h < 4) {
    ctx.rect(rect.x, rect.y, Math.max(2, rect.w), Math.max(2, rect.h))
    return
  }
  const step = Math.max(4, cell)
  const sides: Array<{ ax: number; ay: number; bx: number; by: number }> = [
    { ax: rect.x, ay: rect.y, bx: rect.x + rect.w, by: rect.y },
    { ax: rect.x + rect.w, ay: rect.y, bx: rect.x + rect.w, by: rect.y + rect.h },
    { ax: rect.x + rect.w, ay: rect.y + rect.h, bx: rect.x, by: rect.y + rect.h },
    { ax: rect.x, ay: rect.y + rect.h, bx: rect.x, by: rect.y }
  ]
  let t = 0
  sides.forEach((side, sideIndex) => {
    const dxs = side.bx - side.ax
    const dys = side.by - side.ay
    const len = Math.max(1, Math.hypot(dxs, dys))
    const count = Math.max(3, Math.round(len / step))
    // 法线（指向纸内）：外扩时取反
    const nx = -dys / len
    const ny = dxs / len
    for (let i = 0; i <= count; i += 1) {
      const f = i / count
      const x = side.ax + dxs * f
      const y = side.ay + dys * f
      const n1 = fractalNoise(t * 0.9 + seed, sideIndex * 3.1) * 2 - 1
      const n2 = fractalNoise(t * 3.3 + seed + 11.7, sideIndex * 5.7) * 2 - 1
      const off = (n1 * 0.72 + n2 * 0.4) * amp * (0.35 + clamp(rough, 0, 1))
      const px = x + nx * off
      const py = y + ny * off
      if (t === 0 && sideIndex === 0 && i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
      t += step / 24
    }
  })
  ctx.closePath()
}

/** 遮罩类效果「遮罩外」的填充：擦除后的透明区可以用指定颜色补上（而不是只剩黑底）。 */
const MASK_BG_IDS = new Set([
  'fx-mask',
  'fx-mask-linear',
  'fx-mask-gradient',
  'fx-image-mask',
  'fx-text-mask',
  'fx-text-mask-kinetic',
  'fx-text-square',
  'fx-diag-split-in',
  'fx-torn-paper'
])

function foldMaskBackground(effects: AppliedEffect[]): { color: string; opacity: number } | null {
  for (const item of effects) {
    if (!MASK_BG_IDS.has(item.id)) continue
    const values = valuesOf(item)
    const opacity = clamp(numParam(values, 'bgOpacity', 0), 0, 1)
    if (opacity > 0.001) {
      return { color: strParam(values, 'bgColor', '#000000'), opacity }
    }
  }
  return null
}

/** 解析四角控制点偏移（归一化，[tl,tr,br,bl] 各 2 个数；非法时全 0 = 未变形）。 */
export function parseCornerOffsets(raw: string): Float32Array {
  const out = new Float32Array(8)
  if (!raw) return out
  try {
    const data = JSON.parse(raw) as unknown
    if (!Array.isArray(data)) {
      previewLog.warnOnce('corner-not-array', 'effect', '四角变形数据不是数组，变形不会生效', {
        长度: raw.length
      })
      return out
    }
    for (let i = 0; i < 8; i += 1) {
      const value = Number(data[i])
      if (Number.isFinite(value)) out[i] = value
    }
  } catch (error) {
    // 全 0 偏移 = 未变形：拖过的四角会「弹回去」，而原来没有任何提示
    previewLog.warnOnce('corner-parse-fail', 'effect', '四角变形数据解析失败，变形不会生效', {
      长度: raw.length,
      开头: raw.slice(0, 60),
      detail: error instanceof Error ? error.message : String(error)
    })
    return out
  }
  return out
}

/** 网格变形：只拖四个角，四角构成四边形，内部用双线性插值铺网格做仿射贴图。 */
function applyCornerWarpWork(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const item = [...effects].reverse().find((effect) => effect.id === 'fx-corner-warp')
  if (!item) return
  const values = valuesOf(item)
  const W = work.width
  const H = work.height
  if (W <= 1 || H <= 1) return
  const o = parseCornerOffsets(strParam(values, 'corners', ''))
  // 四角（归一化）：＋偏移
  const tlX = o[0] * W
  const tlY = o[1] * H
  const trX = W + o[2] * W
  const trY = o[3] * H
  const brX = W + o[4] * W
  const brY = H + o[5] * H
  const blX = o[6] * W
  const blY = H + o[7] * H
  const mx = Math.round(clamp(numParam(values, 'meshX', 12), 2, 32))
  const my = Math.round(clamp(numParam(values, 'meshY', 8), 2, 32))

  const temp = snapshotWork('corner-warp', work)
  if (!temp) return

  workCtx.setTransform(1, 0, 0, 1, 0, 0)
  workCtx.clearRect(0, 0, W, H)
  const bgOpacity = clamp(numParam(values, 'bgOpacity', 0), 0, 1)
  if (bgOpacity > 0) {
    workCtx.save()
    workCtx.globalAlpha = bgOpacity
    workCtx.fillStyle = strParam(values, 'bgColor', '#000000')
    workCtx.fillRect(0, 0, W, H)
    workCtx.restore()
  }

  const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
  const gridSrc: Array<[number, number]> = []
  const gridDst: Array<[number, number]> = []
  for (let j = 0; j <= my; j += 1) {
    for (let i = 0; i <= mx; i += 1) {
      const u = i / mx
      const v = j / my
      // 目标：四边形的双线性插值（上边 tl→tr，下边 bl→br）
      const topX = lerp(tlX, trX, u)
      const topY = lerp(tlY, trY, u)
      const botX = lerp(blX, brX, u)
      const botY = lerp(blY, brY, u)
      gridDst.push([lerp(topX, botX, v), lerp(topY, botY, v)])
      gridSrc.push([u * W, v * H])
    }
  }
  const at = (list: Array<[number, number]>, i: number, j: number): [number, number] =>
    list[j * (mx + 1) + i]
  for (let j = 0; j < my; j += 1) {
    for (let i = 0; i < mx; i += 1) {
      const s00 = at(gridSrc, i, j)
      const s10 = at(gridSrc, i + 1, j)
      const s11 = at(gridSrc, i + 1, j + 1)
      const s01 = at(gridSrc, i, j + 1)
      const d00 = at(gridDst, i, j)
      const d10 = at(gridDst, i + 1, j)
      const d11 = at(gridDst, i + 1, j + 1)
      const d01 = at(gridDst, i, j + 1)
      paintWarpTriangle(workCtx, temp, s00, s10, s11, d00, d10, d11)
      paintWarpTriangle(workCtx, temp, s00, s11, s01, d00, d11, d01)
    }
  }

  /**
   * 网格线是**编辑辅助线**，只在预览里画。
   *
   * 它以前无条件画进 `work`，而 `work` 就是最终被 drawImage 到成品上的那张画布 ——
   * 于是导出的视频里也带着这些青色网格线，而且 `showGrid` 默认还是开的。
   * 辅助线属于编辑器，不属于画面内容，所以再加一道 `guidesOn()`（导出时为 false）。
   */
  if (guidesOn() && boolParam(values, 'showGrid', true)) {
    workCtx.save()
    workCtx.setTransform(1, 0, 0, 1, 0, 0)
    workCtx.strokeStyle = strParam(values, 'gridColor', '#38bdf8')
    workCtx.lineWidth = Math.max(0.5, numParam(values, 'gridWidth', 1.5))
    workCtx.beginPath()
    for (let j = 0; j <= my; j += 1) {
      for (let i = 0; i <= mx; i += 1) {
        const [x, y] = at(gridDst, i, j)
        if (i === 0) workCtx.moveTo(x, y)
        else workCtx.lineTo(x, y)
      }
    }
    for (let i = 0; i <= mx; i += 1) {
      for (let j = 0; j <= my; j += 1) {
        const [x, y] = at(gridDst, i, j)
        if (j === 0) workCtx.moveTo(x, y)
        else workCtx.lineTo(x, y)
      }
    }
    workCtx.stroke()
    workCtx.restore()
  }
  void box
}

/** 解析网格拖拽的控制点偏移（归一化，长度必须匹配网格才生效）。 */
export function parseMeshOffsets(raw: string, gx: number, gy: number): Float32Array {
  const count = (gx + 1) * (gy + 1) * 2
  const out = new Float32Array(count)
  if (!raw) return out
  try {
    const data = JSON.parse(raw) as unknown
    if (!Array.isArray(data)) {
      previewLog.warnOnce('mesh-not-array', 'effect', '网格变形数据不是数组，变形不会生效', {
        长度: raw.length
      })
      return out
    }
    if (data.length !== count) {
      // 网格密度改过之后旧数据长度对不上，只会套用前面一部分点 → 变形结果和之前不一样
      previewLog.warnOnce(
        `mesh-len-${data.length}-${count}`,
        'effect',
        '网格变形数据长度与当前网格不匹配，只会套用前一部分控制点',
        { 数据长度: data.length, 期望长度: count, 网格: `${gx}x${gy}` }
      )
    }
    for (let i = 0; i < Math.min(count, data.length); i += 1) {
      const value = Number(data[i])
      if (Number.isFinite(value)) out[i] = value
    }
  } catch (error) {
    previewLog.warnOnce('mesh-parse-fail', 'effect', '网格变形数据解析失败，变形不会生效', {
      长度: raw.length,
      开头: raw.slice(0, 60),
      detail: error instanceof Error ? error.message : String(error)
    })
    return out
  }
  return out
}

/** 使用 strokes 参数在预览里画路径的效果。 */
export const STROKE_EFFECT_IDS = [
  'fx-doodle',
  'fx-path-motion',
  'fx-text-path',
  'fx-mesh-warp',
  'fx-corner-warp',
  'fx-brush-matte'
]

export function usesStrokePath(id: string | undefined | null): boolean {
  return Boolean(id && STROKE_EFFECT_IDS.includes(id))
}

type PathSample = { x: number; y: number; angle: number }

/** 把笔迹（归一化坐标）转成带弧长参数的路径采样表；取最长的一笔作为路径。 */
function buildPath(raw: string, W: number, H: number): { samples: PathSample[]; total: number } {
  const strokes = parseDoodleStrokes(raw)
  let best: Array<[number, number]> = []
  let bestLen = 0
  for (const stroke of strokes) {
    const pts = stroke.points.map((p) => [p[0] * W, p[1] * H] as [number, number])
    let len = 0
    for (let i = 1; i < pts.length; i += 1) {
      len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    }
    if (pts.length >= 2 && len > bestLen) {
      best = pts
      bestLen = len
    }
  }
  if (best.length < 2 || bestLen <= 0) return { samples: [], total: 0 }
  const cum: number[] = [0]
  for (let i = 1; i < best.length; i += 1) {
    cum.push(cum[i - 1] + Math.hypot(best[i][0] - best[i - 1][0], best[i][1] - best[i - 1][1]))
  }
  const count = 240
  const samples: PathSample[] = []
  for (let i = 0; i <= count; i += 1) {
    const want = (i / count) * bestLen
    let k = 1
    while (k < cum.length - 1 && cum[k] < want) k += 1
    const seg = Math.max(1e-6, cum[k] - cum[k - 1])
    const t = clamp((want - cum[k - 1]) / seg, 0, 1)
    const x = best[k - 1][0] + (best[k][0] - best[k - 1][0]) * t
    const y = best[k - 1][1] + (best[k][1] - best[k - 1][1]) * t
    const angle = Math.atan2(best[k][1] - best[k - 1][1], best[k][0] - best[k - 1][0])
    samples.push({ x, y, angle })
  }
  return { samples, total: bestLen }
}

function pathSampleAt(path: { samples: PathSample[]; total: number }, t: number): PathSample {
  const list = path.samples
  if (!list.length) return { x: 0, y: 0, angle: 0 }
  const p = clamp(t, 0, 1) * (list.length - 1)
  const i0 = Math.floor(p)
  const i1 = Math.min(list.length - 1, i0 + 1)
  const f = p - i0
  return {
    x: list[i0].x + (list[i1].x - list[i0].x) * f,
    y: list[i0].y + (list[i1].y - list[i0].y) * f,
    angle: list[i0].angle + (list[i1].angle - list[i0].angle) * f
  }
}

function paintPathGuide(
  ctx: CanvasRenderingContext2D,
  path: { samples: PathSample[] },
  color: string,
  width: number,
  upTo = 1
): void {
  const list = path.samples
  if (list.length < 2) return
  const end = Math.max(1, Math.round(clamp(upTo, 0, 1) * (list.length - 1)))
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(1, width)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(list[0].x, list[0].y)
  for (let i = 1; i <= end; i += 1) ctx.lineTo(list[i].x, list[i].y)
  ctx.stroke()
  ctx.restore()
}

/** 路径动画：素材沿绘制路径移动，可切向跟随、往返/循环、缩放与附加旋转。 */
function applyPathMotionWork(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const item = [...effects].reverse().find((effect) => effect.id === 'fx-path-motion')
  if (!item) return
  const values = valuesOf(item)
  const W = work.width
  const H = work.height
  if (W <= 1 || H <= 1) return
  const path = buildPath(strParam(values, 'strokes', '[]'), W, H)
  if (!path.samples.length) return
  const time = Math.max(0, item.time ?? 0)
  const delay = Math.max(0, numParam(values, 'delay', 0))
  const dur = Math.max(0.05, numParam(values, 'duration', 1.6))
  const mode = strParam(values, 'mode', 'once')
  const align = strParam(values, 'align', 'tangent')
  const ease = strParam(values, 'ease', 'linear')
  const angleOffset = numParam(values, 'angleOffset', 0)
  const spin = numParam(values, 'spin', 0)
  const startAt = clamp(numParam(values, 'startAt', 0), 0, 1)
  const endAt = clamp(numParam(values, 'endAt', 1), 0, 1)
  const normalOffset = numParam(values, 'normalOffset', 0)
  const scaleFrom = Math.max(0.02, numParam(values, 'scaleFrom', 1))
  const scaleTo = Math.max(0.02, numParam(values, 'scaleTo', 1))
  const raw = clamp((time - delay) / dur, 0, 1)
  let e = clamp(applyEase(ease, raw), 0, 1)
  if (mode === 'loop' || mode === 'pingpong') {
    const cycle = clamp((time - delay) / dur, 0, 1e6) % 1
    e = applyEase(ease, cycle)
    if (mode === 'pingpong') e = cycle < 0.5 ? applyEase(ease, cycle * 2) : applyEase(ease, (1 - cycle) * 2)
  }
  const t = startAt + (endAt - startAt) * e
  const sample = pathSampleAt(path, t)
  const nx = -Math.sin(sample.angle)
  const ny = Math.cos(sample.angle)
  const px = sample.x + nx * normalOffset * W
  const py = sample.y + ny * normalOffset * H
  const baseAngle =
    align === 'tangent'
      ? sample.angle
      : align === 'tangent-rev'
        ? sample.angle + Math.PI
        : 0
  const rot = ((baseAngle * 180) / Math.PI + angleOffset + spin * e) * (Math.PI / 180)
  const sc = scaleFrom + (scaleTo - scaleFrom) * e

  const temp = snapshotWork('path-motion', work)
  if (!temp) return

  workCtx.setTransform(1, 0, 0, 1, 0, 0)
  workCtx.clearRect(0, 0, W, H)
  const bgOpacity = clamp(numParam(values, 'bgOpacity', 0), 0, 1)
  if (bgOpacity > 0) {
    workCtx.save()
    workCtx.globalAlpha = bgOpacity
    workCtx.fillStyle = strParam(values, 'bgColor', '#000000')
    workCtx.fillRect(0, 0, W, H)
    workCtx.restore()
  }
  workCtx.save()
  workCtx.translate(px, py)
  workCtx.rotate(rot)
  workCtx.scale(sc, sc)
  workCtx.translate(-W / 2, -H / 2)
  workCtx.drawImage(temp, 0, 0)
  workCtx.restore()

  if (boolParam(values, 'showPath', false)) {
    paintPathGuide(
      workCtx,
      path,
      strParam(values, 'pathColor', '#38bdf8'),
      numParam(values, 'pathWidth', 4),
      mode === 'once' ? raw : 1
    )
  }
  void box
}

/** 文字路径：把文字沿绘制路径排布，可切向旋转、逐字出现。 */
function applyTextPathWork(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const item = [...effects].reverse().find((effect) => effect.id === 'fx-text-path')
  if (!item) return
  const values = valuesOf(item)
  const W = work.width
  const H = work.height
  if (W <= 1 || H <= 1) return
  const path = buildPath(strParam(values, 'strokes', '[]'), W, H)
  const content = strParam(values, 'text', '')
  if (!path.samples.length || !content) return
  const time = Math.max(0, item.time ?? 0)
  const delay = Math.max(0, numParam(values, 'delay', 0))
  const dur = Math.max(0.05, numParam(values, 'duration', 1.6))
  const ease = strParam(values, 'ease', 'linear')
  const anim = strParam(values, 'anim', 'type')
  const stagger = Math.max(0, numParam(values, 'stagger', 0.06))
  const layout = strParam(values, 'layout', 'even')
  const align = strParam(values, 'align', 'tangent')
  const flip = boolParam(values, 'flip', false)
  const normalOffset = numParam(values, 'normalOffset', 0)
  const size = Math.max(6, numParam(values, 'size', 0.09) * H)
  const spacing = Math.max(0, numParam(values, 'letterSpacing', 0.03) * H)
  const fontKey = strParam(values, 'font', 'sans')
  // 楷体走字体表（原来这张内联表没有 kai 分支，选「楷体」静默退回黑体）；其它几项保持原样
  const family =
    fontKey === 'serif'
      ? 'serif'
      : fontKey === 'mono'
        ? 'ui-monospace, monospace'
        : fontKey === 'round'
          ? '"PingFang SC", "Microsoft YaHei", sans-serif'
          : fontKey === 'kai'
            ? maskFontFamily('kai')
            : '"Noto Sans SC", "Microsoft YaHei", sans-serif'
  const raw = clamp((time - delay) / dur, 0, 1)
  const e = clamp(applyEase(ease, raw), 0, 1)
  const chars = [...content]
  const advance = size + spacing
  const span = Math.max(1, path.total - size)
  const maxIndex = Math.max(1, chars.length - 1)
  const textSpan = (size + spacing) * Math.max(0, chars.length - 1) + size
  const spanT = textSpan / Math.max(1, path.total)
  let travel = 0
  let alpha = 1
  let shown = chars.length
  if (anim === 'type') shown = Math.max(0, Math.ceil(e * chars.length))
  else if (anim === 'fade') alpha = e
  else if (anim === 'slide') travel = (1 - e) * -(spanT + 0.12)
  else if (anim === 'loop') {
    const cycle = clamp((time - delay) / dur, 0, 1e6) % 1
    travel = cycle * (1 + spanT + 0.12)
  } else if (anim === 'pingpong') {
    const cycle = clamp((time - delay) / dur, 0, 1e6) % 2
    const back = cycle > 1 ? 2 - cycle : cycle
    travel = back * (1 + spanT + 0.12)
  }

  workCtx.save()
  workCtx.font = `700 ${Math.round(size)}px ${family}`
  workCtx.textAlign = 'center'
  workCtx.textBaseline = 'middle'
  workCtx.lineJoin = 'round'
  // 描边宽度按短边归一化（原来是裸像素，换画幅后相对粗细就变了）
  const strokeWidth = scalePx(Math.max(0, numParam(values, 'strokeWidth', 0)), W, H)
  for (let i = 0; i < chars.length; i += 1) {
    if (i >= shown) break
    if (chars[i] === ' ') continue
    let scale = 1
    let charAlpha = alpha
    if (anim === 'bounce') {
      const local = clamp((time - delay - i * stagger) / Math.max(0.1, dur * 0.7), 0, 1)
      scale = Math.max(0.02, applyEase('easeOutBack', local))
      charAlpha = clamp(local * 2, 0, 1)
    }
    const base = layout === 'even' ? i / maxIndex : clamp((i * advance) / span, 0, 1)
    const t = base + travel
    if (t < -0.05 || t > 1.05) continue
    const at = clamp(flip ? 1 - t : t, 0, 1)
    const sample = pathSampleAt(path, at)
    const angle = align === 'tangent' ? sample.angle : 0
    const nx = -Math.sin(sample.angle)
    const ny = Math.cos(sample.angle)
    const x = sample.x + nx * normalOffset * H
    const y = sample.y + ny * normalOffset * H
    workCtx.save()
    workCtx.globalAlpha = charAlpha
    workCtx.translate(x, y)
    if (align === 'tangent') workCtx.rotate(angle)
    if (scale !== 1) workCtx.scale(scale, scale)
    if (strokeWidth > 0) {
      workCtx.lineWidth = strokeWidth
      workCtx.strokeStyle = strParam(values, 'strokeColor', '#111827')
      workCtx.strokeText(chars[i], 0, 0)
    }
    workCtx.fillStyle = strParam(values, 'color', '#ffffff')
    workCtx.fillText(chars[i], 0, 0)
    workCtx.restore()
  }
  workCtx.restore()

  if (boolParam(values, 'showPath', false)) {
    paintPathGuide(
      workCtx,
      path,
      strParam(values, 'pathColor', '#38bdf8'),
      numParam(values, 'pathWidth', 4),
      1
    )
  }
  void box
}

/** 混合模式：直接在合成图层前改写 canvas 的 globalCompositeOperation。 */
function foldBlend(effects: AppliedEffect[]): { mode: string; opacity: number } {
  let mode = 'source-over'
  let opacity = 1
  for (const item of effects) {
    if (item.id !== 'fx-blend') continue
    const values = valuesOf(item)
    mode = strParam(values, 'mode', 'source-over')
    opacity = clamp(numParam(values, 'opacity', 1), 0, 1)
  }
  return { mode, opacity }
}

/** 计时/倒计时取值拆成日期时间分量。 */
function counterParts(
  value: number,
  counter: string,
  dateStart: string
): { y: number; m: number; d: number; h: number; mi: number; s: number; ms: number; n: number } {
  const n = value
  if (counter === 'time' || counter === 'countdown-clock' || counter === 'time-ms') {
    const t = Math.max(0, value)
    return {
      y: 0,
      m: 0,
      d: 0,
      h: Math.floor(t / 3600),
      mi: Math.floor((t % 3600) / 60),
      s: Math.floor(t % 60),
      ms: Math.round((t - Math.floor(t)) * 1000),
      n
    }
  }
  if (counter === 'number' || counter === 'countdown') {
    return { y: 0, m: 0, d: 0, h: 0, mi: 0, s: 0, ms: 0, n }
  }
  const base = Date.parse(`${dateStart.trim()}T00:00:00`)
  const baseDate = new Date(Number.isFinite(base) ? base : Date.now())
  if (counter === 'year') {
    return {
      y: Math.round(value),
      m: baseDate.getMonth() + 1,
      d: baseDate.getDate(),
      h: 0,
      mi: 0,
      s: 0,
      ms: 0,
      n
    }
  }
  if (counter === 'month') {
    return {
      y: baseDate.getFullYear(),
      m: Math.max(1, Math.min(12, Math.round(value))),
      d: baseDate.getDate(),
      h: 0,
      mi: 0,
      s: 0,
      ms: 0,
      n
    }
  }
  const day = new Date(baseDate.getTime() + Math.round(value) * 86400000)
  return {
    y: day.getFullYear(),
    m: day.getMonth() + 1,
    d: day.getDate(),
    h: 0,
    mi: 0,
    s: 0,
    ms: 0,
    n
  }
}

/** 用模板拼出计时文本，月/日/时/分/秒一律补零。 */
function expandCounterPattern(
  tpl: string,
  parts: { y: number; m: number; d: number; h: number; mi: number; s: number; ms: number; n: number },
  pad: number,
  group: boolean
): string {
  const p2 = (v: number): string => String(Math.round(v)).padStart(2, '0')
  const p3 = (v: number): string => String(Math.round(v)).padStart(3, '0')
  const raw = Math.round(parts.n)
  const nStr =
    raw < 0
      ? `-${String(Math.abs(raw)).padStart(Math.max(0, pad), '0')}`
      : group
        ? raw.toLocaleString('en-US')
        : String(raw).padStart(Math.max(0, pad), '0')
  return tpl
    .replace(/\{YYYY\}/g, String(parts.y).padStart(4, '0'))
    .replace(/\{YY\}/g, p2(parts.y % 100))
    .replace(/\{MM\}/g, p2(parts.m))
    .replace(/\{DD\}/g, p2(parts.d))
    .replace(/\{hh\}/g, p2(parts.h))
    .replace(/\{mm\}/g, p2(parts.mi))
    .replace(/\{ss\}/g, p2(parts.s))
    .replace(/\{ms\}/g, p3(parts.ms))
    .replace(/\{n\}/g, nStr)
}

/** 文字遮罩：用文字（可计时/倒计时）作为遮罩显示素材，计时完成后可播放缩放等动画。 */
function applyTextMaskWork(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const item = [...effects].reverse().find((effect) => effect.id === 'fx-text-mask')
  if (!item) return
  const values = valuesOf(item)
  const W = work.width
  const H = work.height
  if (W <= 1 || H <= 1) return
  const time = Math.max(0, item.time ?? 0)
  const delay = Math.max(0, numParam(values, 'delay', 0))
  const dur = Math.max(0.05, numParam(values, 'duration', 2))
  const counter = strParam(values, 'counter', 'none')
  const countEase = strParam(values, 'ease', 'linear')
  const raw = clamp((time - delay) / dur, 0, 1)
  const p = clamp(applyEase(countEase, raw), 0, 1)
  const from = numParam(values, 'from', 10)
  const to = numParam(values, 'to', 0)
  const value = from + (to - from) * p
  const suffix = strParam(values, 'suffix', '')
  const label =
    counter === 'none'
      ? strParam(values, 'text', '')
      : expandCounterPattern(
        strParam(values, 'pattern', '{n}'),
        counterParts(value, counter, strParam(values, 'dateStart', '2026-01-01')),
        Math.round(numParam(values, 'pad', 2)),
        boolParam(values, 'group', false)
      ) + suffix
  if (!label) return

  const after = strParam(values, 'after', 'none')
  const afterSec = Math.max(0.05, numParam(values, 'afterSec', 1.2))
  const aE =
    after === 'none'
      ? 0
      : clamp(applyEase(strParam(values, 'afterEase', 'easeInOut'), clamp((time - delay - dur) / afterSec, 0, 1)), 0, 1)
  let scale = Math.max(0.05, numParam(values, 'scale', 1))
  let alpha = 1
  if (after === 'zoom') scale *= 1 + aE * 6
  else if (after === 'shrink') scale *= Math.max(0, 1 - aE)
  else if (after === 'fade') alpha = Math.max(0, 1 - aE)

  const size = Math.max(8, numParam(values, 'size', 0.16) * H)
  const weight = Math.round(clamp(numParam(values, 'weight', 800), 100, 900))
  const fontKey = strParam(values, 'font', 'sans')
  // 楷体走字体表（原来这张内联表没有 kai 分支，选「楷体」静默退回黑体）；其它几项保持原样
  const family =
    fontKey === 'serif'
      ? 'serif'
      : fontKey === 'mono'
        ? 'ui-monospace, monospace'
        : fontKey === 'round'
          ? '"PingFang SC", "Microsoft YaHei", sans-serif'
          : fontKey === 'kai'
            ? maskFontFamily('kai')
            : '"Noto Sans SC", "Microsoft YaHei", sans-serif'
  const spacing = numParam(values, 'letterSpacing', 0) * H
  const lineHeight = Math.max(0.5, numParam(values, 'lineHeight', 1.15))
  const cx = numParam(values, 'x', 0.5) * W
  const cy = numParam(values, 'y', 0.5) * H
  // 描边宽度按短边归一化（原来是裸像素）
  const strokeWidth = scalePx(Math.max(0, numParam(values, 'strokeWidth', 0)), W, H)

  const scratch = scratchCanvas('text-mask', W, H)
  if (!scratch) return
  const mask = scratch.canvas
  const mc = scratch.ctx
  mc.save()
  mc.globalAlpha = alpha
  mc.translate(cx, cy)
  mc.scale(scale, scale)
  mc.fillStyle = '#ffffff'
  mc.strokeStyle = '#ffffff'
  mc.lineJoin = 'round'
  /**
   * `strokeWidth` 原来只被当**开关**用（`if (strokeWidth > 0) strokeText(...)`），
   * 而 `lineWidth` 一次都没设过 —— 于是不管用户填 1 还是 30，描边永远是默认的 1px。
   * 这根滑杆等于只有「有/无」两档。
   *
   * 设在 `mc.scale()` 之后是有意的：描边跟着文字一起缩放，
   * 否则文字放大动画过程中描边会显得越来越细。
   */
  mc.lineWidth = strokeWidth
  mc.textAlign = 'center'
  mc.textBaseline = 'middle'
  mc.font = `${weight} ${Math.round(size)}px ${family}`
  const lines = label.split('\n')
  const step = size * lineHeight * (1 + spacing / Math.max(1, size))
  const top = -((lines.length - 1) * step) / 2
  lines.forEach((line, index) => {
    if (spacing > 0.5) {
      const chars = [...line]
      const totalW = chars.length * (size * 0.62 + spacing)
      let x = -totalW / 2 + (size * 0.62 + spacing) / 2
      for (const ch of chars) {
        if (strokeWidth > 0) mc.strokeText(ch, x, top + index * step)
        mc.fillText(ch, x, top + index * step)
        x += size * 0.62 + spacing
      }
    } else {
      if (strokeWidth > 0) mc.strokeText(line, 0, top + index * step)
      mc.fillText(line, 0, top + index * step)
    }
  })
  mc.restore()

  if (after === 'zoom' && aE > 0.45) {
    mc.save()
    mc.globalAlpha = clamp((aE - 0.45) / 0.55, 0, 1)
    mc.fillStyle = '#ffffff'
    mc.fillRect(0, 0, W, H)
    mc.restore()
  }

  applyMaskPlate(workCtx, mask, strParam(values, 'mode', 'inside'), strParam(values, 'color', '#ffffff'))
  void box
}

/** 把文字遮罩画布作用到素材上（文字内保留 / 文字挖空 / 文字着叠）。 */
function applyMaskPlate(
  workCtx: CanvasRenderingContext2D,
  mask: HTMLCanvasElement,
  mode: string,
  color: string
): void {
  if (mode === 'overlay') {
    // 单独一个 slot：调用方手里握着 mask，这里不能复用同一张
    const scratch = scratchCanvas('mask-plate', mask.width, mask.height)
    if (!scratch) return
    const plate = scratch.canvas
    const pc = scratch.ctx
    pc.drawImage(mask, 0, 0)
    pc.globalCompositeOperation = 'source-in'
    pc.fillStyle = color
    pc.fillRect(0, 0, plate.width, plate.height)
    workCtx.save()
    workCtx.setTransform(1, 0, 0, 1, 0, 0)
    workCtx.drawImage(plate, 0, 0)
    workCtx.restore()
    return
  }
  workCtx.save()
  workCtx.setTransform(1, 0, 0, 1, 0, 0)
  workCtx.globalCompositeOperation = mode === 'outside' ? 'destination-out' : 'destination-in'
  workCtx.drawImage(mask, 0, 0)
  workCtx.restore()
}

/**
 * 文字字体族（遮罩文字用）。
 *
 * 已收口到 `fontKit`。原实现是五套并行版本里最不完整的一个 —— **连楷体分支都没有**，
 * 所以在遮罩文字上选「楷体」会静默退回黑体，而字幕选楷体是生效的。
 */
function maskFontFamily(key: string): string {
  return fontFamilyOf(key)
}

/** 解析“放大单字”序号表：支持 2,4-5 这种写法（1 起始）。 */
function parseIndexSet(raw: string): Set<number> {
  const out = new Set<number>()
  for (const part of raw.split(/[,，\s]+/)) {
    if (!part) continue
    const rangeMatch = part.match(/^(\d+)\s*[-~]\s*(\d+)$/)
    if (rangeMatch) {
      const a = Number(rangeMatch[1])
      const b = Number(rangeMatch[2])
      for (let i = Math.min(a, b); i <= Math.max(a, b); i += 1) out.add(i)
      continue
    }
    if (/^\d+$/.test(part)) out.add(Number(part))
  }
  return out
}

/** 文字遮罩·逐字：每个字可依次放大/回弹/弹出，形成动态文字遮罩。 */
function applyTextKineticMaskWork(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const item = [...effects].reverse().find((effect) => effect.id === 'fx-text-mask-kinetic')
  if (!item) return
  const values = valuesOf(item)
  const W = work.width
  const H = work.height
  if (W <= 1 || H <= 1) return
  const text = strParam(values, 'text', '')
  if (!text) return
  const time = Math.max(0, item.time ?? 0)
  const delay = Math.max(0, numParam(values, 'delay', 0))
  const perSec = Math.max(0.03, numParam(values, 'perSec', 0.28))
  const stagger = Math.max(0, numParam(values, 'stagger', 0.12))
  const anim = strParam(values, 'anim', 'wave')
  const ease = strParam(values, 'ease', 'easeOut')
  const charScale = Math.max(0.05, numParam(values, 'charScale', 1.8))
  const bigSet = parseIndexSet(strParam(values, 'bigChars', ''))
  const bigScale = Math.max(0.05, numParam(values, 'bigScale', 2))
  const anchor = strParam(values, 'anchor', 'bottom')
  const anchorK = anchor === 'bottom' ? 0.5 : anchor === 'top' ? -0.5 : 0
  const reverse = boolParam(values, 'reverse', false)
  const loop = boolParam(values, 'loop', false)
  const mode = strParam(values, 'mode', 'inside')
  const size = Math.max(8, numParam(values, 'size', 0.16) * H)
  const weight = Math.round(clamp(numParam(values, 'weight', 800), 100, 900))
  const family = maskFontFamily(strParam(values, 'font', 'sans'))
  const spacing = numParam(values, 'letterSpacing', 0) * H
  const lineHeight = Math.max(0.5, numParam(values, 'lineHeight', 1.15))
  const cx = numParam(values, 'x', 0.5) * W
  const cy = numParam(values, 'y', 0.5) * H
  const lines = text.split('\n')
  const flat = lines.join('')
  const total = Math.max(1, [...flat].length)
  const adv = size * 0.62 + spacing
  const cycleLen = stagger * Math.max(0, total - 1) + perSec + 0.25
  const after = strParam(values, 'after', 'none')
  const afterSec = Math.max(0.05, numParam(values, 'afterSec', 1.2))
  const aE =
    after === 'none'
      ? 0
      : clamp(
        applyEase(
          strParam(values, 'afterEase', 'easeInOut'),
          clamp((time - delay - (cycleLen + 0.2)) / afterSec, 0, 1)
        ),
        0,
        1
      )

  const scratch = scratchCanvas('text-mask-kinetic', W, H)
  if (!scratch) return
  const mask = scratch.canvas
  const mc = scratch.ctx
  mc.save()
  mc.translate(cx, cy)
  mc.fillStyle = '#ffffff'
  mc.textAlign = 'center'
  mc.textBaseline = 'middle'
  let globalIndex = 0
  lines.forEach((line, lineIndex) => {
    const chars = [...line]
    const lineWidth = chars.length * adv
    const startX = -lineWidth / 2 + adv / 2
    const lineY = (lineIndex - (lines.length - 1) / 2) * size * lineHeight
    chars.forEach((ch, charIndex) => {
      const order = reverse ? total - 1 - globalIndex : globalIndex
      globalIndex += 1
      if (ch === ' ') return
      let local = clamp((time - delay - order * stagger) / perSec, 0, 1)
      if (loop) {
        const cycle = ((time - delay) % cycleLen + cycleLen) % cycleLen
        local = clamp((cycle - order * stagger) / perSec, 0, 1)
      }
      const e = clamp(applyEase(ease, local), 0, 1)
      let scale = 1
      if (anim === 'grow') scale = 1 + (charScale - 1) * e
      else if (anim === 'wave') scale = 1 + (charScale - 1) * Math.sin(Math.PI * e)
      else if (anim === 'shrink') scale = 1 - (1 - 1 / charScale) * Math.sin(Math.PI * e)
      else if (anim === 'pop') scale = Math.max(0.02, applyEase('easeOutBack', local) * charScale)
      else if (anim === 'all') {
        // 整句放大：所有字一起放大（不错开）。原来和「依次放大保持」用的是同一个逐字进度，两个选项一模一样
        const whole = clamp(applyEase(ease, clamp((time - delay) / perSec, 0, 1)), 0, 1)
        scale = 1 + (charScale - 1) * whole
      }
      else if (anim === 'breathe') {
        const t = (time - delay) * 2 * Math.PI * 0.6
        scale = 1 + (charScale - 1) * 0.5 * (1 + Math.sin(t))
      }
      const x = startX + charIndex * adv
      if (bigSet.has(globalIndex)) scale *= bigScale
      mc.save()
      mc.translate(x, lineY + anchorK * size)
      mc.scale(scale, scale)
      mc.font = `${weight} ${Math.round(size)}px ${family}`
      mc.fillText(ch, 0, -anchorK * size)
      mc.restore()
    })
  })
  mc.restore()

  if (after === 'zoom' && aE > 0.45) {
    mc.save()
    mc.globalAlpha = clamp((aE - 0.45) / 0.55, 0, 1)
    mc.fillStyle = '#ffffff'
    mc.fillRect(0, 0, W, H)
    mc.restore()
  } else if (after === 'shrink' && aE > 0) {
    // 第三张：mask 还在用，applyMaskPlate 内部还可能再要一张（mask-plate），三者 slot 各自独立
    const scratch2 = scratchCanvas('text-mask-kinetic-fade', W, H)
    if (scratch2) {
      const plate = scratch2.canvas
      scratch2.ctx.globalAlpha = Math.max(0, 1 - aE)
      scratch2.ctx.drawImage(mask, 0, 0)
      applyMaskPlate(workCtx, plate, mode, strParam(values, 'color', '#ffffff'))
      void box
      return
    }
  }

  applyMaskPlate(workCtx, mask, mode, strParam(values, 'color', '#ffffff'))
  void box
}

/** 方形文字：文字按网格排成方块（如两行四个字），每格可独立出入场。 */
function applyTextSquareWork(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const item = [...effects].reverse().find((effect) => effect.id === 'fx-text-square')
  if (!item) return
  const values = valuesOf(item)
  const W = work.width
  const H = work.height
  if (W <= 1 || H <= 1) return
  const chars = [...strParam(values, 'text', '').replace(/[\n\r]/g, '')]
  if (!chars.length) return
  const time = Math.max(0, item.time ?? 0)
  const delay = Math.max(0, numParam(values, 'delay', 0))
  const perSec = Math.max(0.03, numParam(values, 'perSec', 0.32))
  const stagger = Math.max(0, numParam(values, 'stagger', 0.1))
  const ease = strParam(values, 'ease', 'easeOut')
  const anim = strParam(values, 'anim', 'scale')
  const reverse = boolParam(values, 'reverse', false)
  const mode = strParam(values, 'mode', 'overlay')
  const cols = Math.round(clamp(numParam(values, 'cols', 2), 1, 6))
  const rows = Math.max(1, Math.ceil(chars.length / cols))
  const block = clamp(numParam(values, 'size', 0.5), 0.05, 1.5) * Math.min(W, H)
  const gap = clamp(numParam(values, 'gap', 0.04), 0, 0.4) * block
  const cell = Math.max(8, (block - gap * (cols - 1)) / cols)
  const totalW = cell * cols + gap * (cols - 1)
  const totalH = cell * rows + gap * (rows - 1)
  const cx = numParam(values, 'x', 0.5) * W
  const cy = numParam(values, 'y', 0.5) * H
  const rotate = (numParam(values, 'rotate', 0) * Math.PI) / 180
  const cellStyle = strParam(values, 'cell', 'round')
  const cellColor = strParam(values, 'cellColor', '#111827')
  const cellOpacity = clamp(numParam(values, 'cellOpacity', 0.85), 0, 1)
  const radius = clamp(numParam(values, 'radius', 0.18), 0, 0.5)
  const cellStroke = Math.max(0, numParam(values, 'cellStroke', 0))
  const cellStrokeColor = strParam(values, 'cellStrokeColor', '#ffffff')
  const shadow = boolParam(values, 'shadow', true)
  const weight = Math.round(clamp(numParam(values, 'weight', 800), 100, 900))
  const family = maskFontFamily(strParam(values, 'font', 'sans'))
  const fontScale = clamp(numParam(values, 'fontScale', 0.62), 0.1, 1)
  const textColor = strParam(values, 'color', '#ffffff')
  const textStroke = Math.max(0, numParam(values, 'textStroke', 0))
  const textStrokeColor = strParam(values, 'textStrokeColor', '#0b1020')

  const scratch = scratchCanvas('text-square', W, H)
  if (!scratch) return
  const plate = scratch.canvas
  const mc = scratch.ctx
  mc.save()
  mc.translate(cx, cy)
  mc.rotate(rotate)
  mc.translate(-totalW / 2, -totalH / 2)
  const total = chars.length
  chars.forEach((ch, index) => {
    const col = index % cols
    const row = Math.floor(index / cols)
    const x = col * (cell + gap)
    const y = row * (cell + gap)
    const order = reverse ? total - 1 - index : index
    const local = clamp((time - delay - order * stagger) / perSec, 0, 1)
    const e = anim === 'none' ? 1 : clamp(applyEase(ease, local), 0, 1)
    let scale = 1
    let dx = 0
    let dy = 0
    let alpha = 1
    if (anim === 'scale') scale = Math.max(0.02, e)
    else if (anim === 'bounce') scale = Math.max(0.02, applyEase('easeOutBack', local))
    else if (anim === 'grow') scale = 1 + 0.3 * e
    else if (anim === 'slide-up') dy = cell * (1 - e)
    else if (anim === 'slide-left') dx = -cell * (1 - e)
    else if (anim === 'fade') alpha = e
    if (alpha <= 0.002) return
    mc.save()
    mc.globalAlpha = alpha
    mc.translate(x + cell / 2 + dx, y + cell / 2 + dy)
    mc.scale(scale, scale)
    if (cellStyle !== 'none') {
      mc.save()
      if (shadow) {
        mc.shadowColor = 'rgba(0,0,0,0.35)'
        mc.shadowBlur = cell * 0.12
        mc.shadowOffsetY = cell * 0.05
      }
      // 「实色方块」：直角、不透明（原来没有这个分支，画出来和「圆角方卡」一模一样）
      mc.globalAlpha = alpha * (cellStyle === 'solid' ? 1 : cellOpacity)
      mc.fillStyle = cellColor
      const half = cell / 2
      mc.beginPath()
      if (cellStyle === 'circle') mc.arc(0, 0, half, 0, Math.PI * 2)
      else addRoundRect(mc, -half, -half, cell, cell, cellStyle === 'square' || cellStyle === 'solid' ? 0 : cell * radius)
      mc.fill()
      mc.restore()
      if (cellStroke > 0) {
        mc.save()
        mc.globalAlpha = alpha
        mc.strokeStyle = cellStrokeColor
        mc.lineWidth = cellStroke
        const half = cell / 2
        mc.beginPath()
        if (cellStyle === 'circle') mc.arc(0, 0, half, 0, Math.PI * 2)
        else addRoundRect(mc, -half, -half, cell, cell, cellStyle === 'square' || cellStyle === 'solid' ? 0 : cell * radius)
        mc.stroke()
        mc.restore()
      }
    }
    let fontSize = cell * fontScale
    mc.font = `${weight} ${Math.round(fontSize)}px ${family}`
    const width = mc.measureText(ch).width
    if (width > cell * 0.86) {
      fontSize *= (cell * 0.86) / Math.max(1, width)
      mc.font = `${weight} ${Math.round(fontSize)}px ${family}`
    }
    mc.textAlign = 'center'
    mc.textBaseline = 'middle'
    mc.fillStyle = textColor
    if (textStroke > 0) {
      mc.lineWidth = textStroke
      mc.lineJoin = 'round'
      mc.strokeStyle = textStrokeColor
      mc.strokeText(ch, 0, 0)
    }
    mc.fillText(ch, 0, 0)
    mc.restore()
  })
  mc.restore()

  workCtx.save()
  workCtx.setTransform(1, 0, 0, 1, 0, 0)
  if (mode === 'overlay') {
    workCtx.drawImage(plate, 0, 0)
  } else {
    workCtx.globalCompositeOperation = mode === 'outside' ? 'destination-out' : 'destination-in'
    workCtx.drawImage(plate, 0, 0)
  }
  workCtx.restore()
  void box
}

/** 3×3 矩阵乘法（行主序，参考 javax.media.jai.PerspectiveTransform）。 */
function mat3Mul(a: number[], b: number[]): number[] {
  const out: number[] = []
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      out[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]
    }
  }
  return out
}

function mat3Inverse(m: number[]): number[] {
  const [a, b, c, d, e, f, g, h, i] = m
  const det = a * e * i - a * f * h - b * d * i + b * f * g + c * d * h - c * e * g
  const k = Math.abs(det) < 1e-9 ? 1e-9 : det
  return [
    (e * i - f * h) / k,
    (c * h - b * i) / k,
    (b * f - c * e) / k,
    (f * g - d * i) / k,
    (a * i - c * g) / k,
    (c * d - a * f) / k,
    (d * h - e * g) / k,
    (b * g - a * h) / k,
    (a * e - b * d) / k
  ]
}

/** 单位正方形四角 → 任意四边形的投影矩阵。 */
function squareToQuad(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number
): number[] {
  const dx1 = x1 - x2
  const dy1 = y1 - y2
  const dx2 = x3 - x2
  const dy2 = y3 - y2
  const dx3 = x0 - x1 + x2 - x3
  const dy3 = y0 - y1 + y2 - y3
  const det = dx1 * dy2 - dx2 * dy1
  const k = Math.abs(det) < 1e-9 ? 1e-9 : det
  const a = (dx3 * dy2 - dx2 * dy3) / k
  const b = (dx1 * dy3 - dx3 * dy1) / k
  return [
    x1 - x0 + a * x1,
    y1 - y0 + a * y1,
    a,
    x3 - x0 + b * x3,
    y3 - y0 + b * y3,
    b,
    x0,
    y0,
    1
  ]
}

/**
 * 网格变形取样：给定变形后的目标点，返回它应该从源图哪个位置取样（逆映射，与 glfx.js 一致）。
 * 逆映射比正向推顶点更稳：不会出现重叠/空洞，边界外自动取样透明。
 */
function meshWarpSample(
  mode: string,
  dx: number,
  dy: number,
  W: number,
  H: number,
  values: MotionValues,
  t: number
): [number, number] {
  const minSide = Math.min(W, H)
  const strength = clamp(numParam(values, 'amount', 0.25), -1, 1)
  const radius = Math.max(0.03, numParam(values, 'radius', 0.55)) * minSide
  const cx = numParam(values, 'cx', 0.5) * W
  const cy = numParam(values, 'cy', 0.5) * H
  const freq = numParam(values, 'freq', 1.4)
  const nx = dx / W
  const ny = dy / H
  const vx = dx - cx
  const vy = dy - cy
  const r = Math.hypot(vx, vy)
  switch (mode) {
    case 'bulge':
    case 'pinch': {
      if (r >= radius || r < 1e-4) return [dx, dy]
      const percent = r / radius
      let k: number
      if (strength >= 0) {
        const smooth = smoothstep01(0, radius / r, percent)
        const amp = Math.abs(strength) * 0.75
        k = 1 + (smooth - 1) * amp
      } else {
        const target = Math.pow(percent, 1 + strength * 0.75) * (radius / r)
        k = 1 + (target - 1) * (1 - percent)
      }
      return [cx + vx * k, cy + vy * k]
    }
    case 'swirl': {
      if (r >= radius) return [dx, dy]
      const percent = (radius - r) / radius
      const theta = percent * percent * strength * Math.PI
      const cos = Math.cos(theta)
      const sin = Math.sin(theta)
      return [cx + vx * cos - vy * sin, cy + vx * sin + vy * cos]
    }
    case 'ripple': {
      const w = Math.sin((r / (minSide * 0.05)) * freq - t * 2) * strength * minSide * 0.12
      const fall = clamp(1 - r / (radius * 1.8), 0, 1)
      const ux = r > 1e-4 ? vx / r : 0
      const uy = r > 1e-4 ? vy / r : 0
      return [dx - ux * w * fall, dy - uy * w * fall]
    }
    case 'waveX':
      return [dx - strength * minSide * 0.25 * Math.sin(nx * Math.PI * 2 * freq + t), dy]
    case 'taperX':
      return [cx + vx * (1 + strength * (ny - 0.5) * 2), dy]
    case 'taperY':
      return [dx, cy + vy * (1 + strength * (nx - 0.5) * 2)]
    case 'bend':
      return [dx, dy - strength * minSide * 0.4 * Math.pow((nx - 0.5) * 2, 2)]
    case 'twist': {
      const percent = clamp(1 - r / (radius * 2), 0, 1)
      const theta = percent * percent * strength * Math.PI
      const cos = Math.cos(theta)
      const sin = Math.sin(theta)
      return [cx + vx * cos - vy * sin, cy + vx * sin + vy * cos]
    }
    case 'noise': {
      const seed = numParam(values, 'phase', 0) * 37
      const edge = clamp(Math.min(nx, 1 - nx, ny, 1 - ny) * 6, 0, 1)
      const a = fractalNoise(nx * 4 + seed, ny * 4 + t * 0.2)
      const b = fractalNoise(nx * 4 + seed + 11.3, ny * 4 + t * 0.2 + 7.1)
      return [
        dx - (a - 0.5) * 2 * strength * minSide * 0.3 * edge,
        dy - (b - 0.5) * 2 * strength * minSide * 0.3 * edge
      ]
    }
    case 'pulse': {
      const k = Math.sin(t * 2) * strength
      return [cx + vx * (1 + k), cy + vy * (1 + k)]
    }
    default:
      return [dx, dy - strength * minSide * 0.25 * Math.sin(ny * Math.PI * 2 * freq + t)]
  }
}

/** 透视单应：把画面四角映射成梯形（顶端或左右收窄），返回取样的逆矩阵。 */
function perspectiveMatrix(mode: string, W: number, H: number, strength: number): number[] {
  const k = clamp(strength, -1, 1)
  const before = [0, 0, W, 0, W, H, 0, H]
  const after =
    mode === 'perspective'
      ? [k * W * 0.5, 0, W - k * W * 0.5, 0, W, H, 0, H]
      : [0, k * H * 0.5, W, k * H * 0.5, W, H - k * H * 0.5, 0, H - k * H * 0.5]
  return mat3Mul(
    mat3Inverse(squareToQuad(after[0], after[1], after[2], after[3], after[4], after[5], after[6], after[7])),
    squareToQuad(before[0], before[1], before[2], before[3], before[4], before[5], before[6], before[7])
  )
}

/** 分三角形仿射贴图：把源三角形映射到变形后的目标三角形。 */
function paintWarpTriangle(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  s0: [number, number],
  s1: [number, number],
  s2: [number, number],
  d0: [number, number],
  d1: [number, number],
  d2: [number, number]
): void {
  const det = (s1[0] - s0[0]) * (s2[1] - s0[1]) - (s2[0] - s0[0]) * (s1[1] - s0[1])
  if (Math.abs(det) < 1e-6) return
  const a = ((d1[0] - d0[0]) * (s2[1] - s0[1]) - (d2[0] - d0[0]) * (s1[1] - s0[1])) / det
  const b = ((d1[1] - d0[1]) * (s2[1] - s0[1]) - (d2[1] - d0[1]) * (s1[1] - s0[1])) / det
  const c = ((d2[0] - d0[0]) * (s1[0] - s0[0]) - (d1[0] - d0[0]) * (s2[0] - s0[0])) / det
  const d = ((d2[1] - d0[1]) * (s1[0] - s0[0]) - (d1[1] - d0[1]) * (s2[0] - s0[0])) / det
  const e = d0[0] - a * s0[0] - c * s0[1]
  const f = d0[1] - b * s0[0] - d * s0[1]
  const ex = (d0[0] + d1[0] + d2[0]) / 3
  const ey = (d0[1] + d1[1] + d2[1]) / 3
  const grow = (px: number, py: number): [number, number] => {
    const gx = px - ex
    const gy = py - ey
    const len = Math.hypot(gx, gy) || 1
    const k = (len + 0.7) / len
    return [ex + gx * k, ey + gy * k]
  }
  const g0 = grow(d0[0], d0[1])
  const g1 = grow(d1[0], d1[1])
  const g2 = grow(d2[0], d2[1])
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.beginPath()
  ctx.moveTo(g0[0], g0[1])
  ctx.lineTo(g1[0], g1[1])
  ctx.lineTo(g2[0], g2[1])
  ctx.closePath()
  ctx.clip()
  ctx.setTransform(a, b, c, d, e, f)
  ctx.drawImage(source, 0, 0)
  ctx.restore()
}

/** 网格变形：控制网格顶点按位移场变形，逐三角形仿射贴图渲染。 */
function applyMeshWarpWork(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const item = [...effects].reverse().find((effect) => effect.id === 'fx-mesh-warp')
  if (!item) return
  const values = valuesOf(item)
  const W = work.width
  const H = work.height
  if (W <= 1 || H <= 1) return
  const gx = Math.round(clamp(numParam(values, 'gridX', 10), 2, 32))
  const gy = Math.round(clamp(numParam(values, 'gridY', 7), 2, 32))
  const mode = strParam(values, 'mode', 'wave')
  const time = Math.max(0, item.time ?? 0)
  const speed = numParam(values, 'speed', 1)
  const t = numParam(values, 'phase', 0) * Math.PI * 2 + time * speed * Math.PI * 2 * 0.5
  const strength = clamp(numParam(values, 'amount', 0.25), -1, 1)
  const persp =
    mode === 'perspective' || mode === 'perspectiveY'
      ? perspectiveMatrix(mode, W, H, strength)
      : null
  // 自定义推挤：预览里拖动的轨迹累积成位移场（拖动方向 = 推挤方向）
  const pushes = mode === 'custom' ? parseDoodleStrokes(strParam(values, 'strokes', '[]')) : []
  // 网格拖拽：每格点的偏移（归一化），用于把目标网格顶点推到位
  const meshOffsets = parseMeshOffsets(strParam(values, 'gridPoints', ''), gx, gy)
  const brushR = Math.max(4, numParam(values, 'radius', 0.3) * Math.min(W, H))
  const pushAmp = Math.max(0, numParam(values, 'amount', 1))
  const pushAt = (x: number, y: number): [number, number] => {
    let offX = 0
    let offY = 0
    for (const stroke of pushes) {
      for (let i = 1; i < stroke.points.length; i += 1) {
        const px = stroke.points[i][0] * W
        const py = stroke.points[i][1] * H
        const segX = (stroke.points[i][0] - stroke.points[i - 1][0]) * W
        const segY = (stroke.points[i][1] - stroke.points[i - 1][1]) * H
        const dist = Math.hypot(x - px, y - py)
        if (dist >= brushR) continue
        const f = 1 - dist / brushR
        const w = f * f * (3 - 2 * f) * pushAmp
        offX += segX * w
        offY += segY * w
      }
    }
    return [offX, offY]
  }

  const srcX = new Float32Array((gx + 1) * (gy + 1))
  const srcY = new Float32Array((gx + 1) * (gy + 1))
  const dstX = new Float32Array((gx + 1) * (gy + 1))
  const dstY = new Float32Array((gx + 1) * (gy + 1))
  for (let j = 0; j <= gy; j += 1) {
    for (let i = 0; i <= gx; i += 1) {
      const k = j * (gx + 1) + i
      const dx = (i / gx) * W
      const dy = (j / gy) * H
      let sx = dx
      let sy = dy
      if (persp) {
        const w = persp[6] * dx + persp[7] * dy + persp[8]
        if (Math.abs(w) > 1e-6) {
          sx = (persp[0] * dx + persp[1] * dy + persp[2]) / w
          sy = (persp[3] * dx + persp[4] * dy + persp[5]) / w
        }
      } else if (mode === 'custom') {
        const [ox, oy] = pushAt(dx, dy)
        sx = dx - ox
        sy = dy - oy
      } else if (mode === 'mesh') {
        // 网格拖拽：源点保持规则网格，把「目标点」按控制点偏移推走（逆映射）
        sx = dx
        sy = dy
      } else {
        ;[sx, sy] = meshWarpSample(mode, dx, dy, W, H, values, t)
      }
      const offX = mode === 'mesh' ? (meshOffsets[k * 2] ?? 0) : 0
      const offY = mode === 'mesh' ? (meshOffsets[k * 2 + 1] ?? 0) : 0
      dstX[k] = dx + offX * W
      dstY[k] = dy + offY * H
      srcX[k] = sx
      srcY[k] = sy
    }
  }

  const temp = snapshotWork('mesh-warp', work)
  if (!temp) return

  workCtx.setTransform(1, 0, 0, 1, 0, 0)
  workCtx.clearRect(0, 0, W, H)
  const bgOpacity = clamp(numParam(values, 'bgOpacity', 0), 0, 1)
  if (bgOpacity > 0) {
    workCtx.save()
    workCtx.globalAlpha = bgOpacity
    workCtx.fillStyle = strParam(values, 'bgColor', '#000000')
    workCtx.fillRect(0, 0, W, H)
    workCtx.restore()
  }

  const pt = (arrX: Float32Array, arrY: Float32Array, i: number, j: number): [number, number] => {
    const k = j * (gx + 1) + i
    return [arrX[k], arrY[k]]
  }
  for (let j = 0; j < gy; j += 1) {
    for (let i = 0; i < gx; i += 1) {
      const s00 = pt(srcX, srcY, i, j)
      const s10 = pt(srcX, srcY, i + 1, j)
      const s11 = pt(srcX, srcY, i + 1, j + 1)
      const s01 = pt(srcX, srcY, i, j + 1)
      const d00 = pt(dstX, dstY, i, j)
      const d10 = pt(dstX, dstY, i + 1, j)
      const d11 = pt(dstX, dstY, i + 1, j + 1)
      const d01 = pt(dstX, dstY, i, j + 1)
      const outside =
        (s00[0] < 0 && s10[0] < 0 && s11[0] < 0 && s01[0] < 0) ||
        (s00[0] > W && s10[0] > W && s11[0] > W && s01[0] > W) ||
        (s00[1] < 0 && s10[1] < 0 && s11[1] < 0 && s01[1] < 0) ||
        (s00[1] > H && s10[1] > H && s11[1] > H && s01[1] > H)
      if (outside) continue
      paintWarpTriangle(workCtx, temp, s00, s10, s11, d00, d10, d11)
      paintWarpTriangle(workCtx, temp, s00, s11, s01, d00, d11, d01)
    }
  }

  // 同 fx-corner-warp：辅助网格只在预览里画，不进成品
  if (guidesOn() && boolParam(values, 'showGrid', false)) {
    workCtx.save()
    workCtx.setTransform(1, 0, 0, 1, 0, 0)
    workCtx.strokeStyle = strParam(values, 'gridColor', '#38bdf8')
    workCtx.lineWidth = Math.max(0.5, numParam(values, 'gridWidth', 1.5))
    workCtx.beginPath()
    for (let j = 0; j <= gy; j += 1) {
      for (let i = 0; i <= gx; i += 1) {
        const [x, y] = pt(dstX, dstY, i, j)
        if (i === 0) workCtx.moveTo(x, y)
        else workCtx.lineTo(x, y)
      }
    }
    for (let i = 0; i <= gx; i += 1) {
      for (let j = 0; j <= gy; j += 1) {
        const [x, y] = pt(dstX, dstY, i, j)
        if (j === 0) workCtx.moveTo(x, y)
        else workCtx.lineTo(x, y)
      }
    }
    workCtx.stroke()
    workCtx.restore()
  }
  void box
}

/**
 * 抠像文字：作用于已经抠像的素材（本层 alpha = 人物，背景透明由下层提供）。
 * · 叠字：文字只出现在人物上，背景与人物本身都保留
 * · 填充：人物变成纯色 + 文字
 * · 替换：人物被抹掉，只剩文字组成的人形（背景照旧）
 */
function applyMatteTextWork(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const item = [...effects].reverse().find((effect) => effect.id === 'fx-matte-text')
  if (!item) return
  const values = valuesOf(item)
  const W = work.width
  const H = work.height
  if (W <= 1 || H <= 1) return
  const text = strParam(values, 'text', '')
  if (!text.trim()) return
  const mode = strParam(values, 'mode', 'overlay')
  const size = Math.max(8, numParam(values, 'size', 0.06) * Math.min(W, H))
  const weight = Math.round(clamp(numParam(values, 'weight', 800), 100, 900))
  const color = strParam(values, 'color', '#ffffff')
  const bgColor = strParam(values, 'bgColor', '#111827')
  const angle = (numParam(values, 'angle', 0) * Math.PI) / 180
  const opacity = clamp(numParam(values, 'opacity', 0.9), 0, 1)
  const spacing = numParam(values, 'spacing', 0.04) * size
  const cx = numParam(values, 'x', 0.5) * W
  const cy = numParam(values, 'y', 0.5) * H
  const tile = boolParam(values, 'tile', true)
  /**
   * 字体走 fontKit，不再写死。
   *
   * 这里原来是 `"Noto Sans SC","Microsoft YaHei",sans-serif` 硬编码 —— 是字体收口时
   * 漏掉的第六套并行实现。参数表里明明有 `select('font', '字体', …)`，
   * 拖它完全没反应：典型的死控件，而且改的人看不出哪里不对（那行字符串本身很合理）。
   */
  const fontStr = fontString({
    family: strParam(values, 'font', 'sans'),
    size: Math.round(size),
    weight
  })

  // 这个函数同一帧要三张画布（文字层 / 人像快照 / 人像遮罩），slot 必须各自独立
  const textScratch = scratchCanvas('matte-text-plate', W, H)
  if (!textScratch) return
  const plate = textScratch.canvas
  const pc = textScratch.ctx
  pc.fillStyle = color
  pc.font = fontStr
  pc.textAlign = 'center'
  pc.textBaseline = 'middle'

  const lines = text.split('\n')
  pc.save()
  pc.translate(cx, cy)
  pc.rotate(angle)
  if (tile) {
    /**
     * 平铺步长必须按**文字实际占的尺寸**算。
     *
     * 原来 x 方向用的是 `step * lines.length + spacing`（step = 字号 + 字距），
     * 也就是横向间距由**行数**决定、和文字有多宽毫无关系：默认文案「口播精剪辑」
     * 五个字宽约 5 个字号，而横向步长只有约 1 个字号 —— 相邻列叠了五层，
     * 画面糊成一片实色。行数越多反而铺得越稀，正好是反的。
     *
     * y 方向同理：原来固定 `step * 1.6`，多行文案时一个 tile 自己就占
     * `lines.length * step`，于是纵向也重叠。
     */
    let textW = 0
    for (const line of lines) textW = Math.max(textW, pc.measureText(line).width)
    const lineStep = size + spacing
    const stepX = Math.max(size * 0.5, textW) + spacing + size * 0.35
    const stepY = lines.length * lineStep + spacing + size * 0.35
    // 旋转后要盖住整个画面，得按对角线铺（用 max(W,H) 会在 45° 时露出空白角）
    const half = Math.hypot(W, H) / 2 + stepX
    for (let y = -half; y <= half; y += stepY) {
      for (let x = -half; x <= half; x += stepX) {
        lines.forEach((line, index) => {
          pc.fillText(line, x, y + (index - (lines.length - 1) / 2) * lineStep)
        })
      }
    }
  } else {
    lines.forEach((line, index) => {
      pc.fillText(line, 0, (index - (lines.length - 1) / 2) * (size + spacing))
    })
  }
  pc.restore()

  workCtx.setTransform(1, 0, 0, 1, 0, 0)

  if (mode === 'behind') {
    /**
     * 文字在人物**背后**：文字只在人物**之外**可见。
     *
     * 这里原来是坏的，而且它是默认值、标签还写着「推荐」—— 把这个效果拖上去的
     * 默认表现就是「什么都没发生」。原因：文字层在这之前被统一
     * `destination-in work` 裁成了「文字 ∩ 人物」，而这个分支紧接着又
     * `destination-out person` 把人物范围挖掉 —— 文字本来就只在人物范围内，
     * 于是被整个挖干净，只在抠像羽化边缘残留几个像素。最终画出来就是原样的人物。
     *
     * 正确做法是这一档**不裁剪**文字层：铺满 → 挖掉人物 → 人物盖回来。
     */
    const person = snapshotWork('matte-text-person', work)
    if (person) {
      workCtx.save()
      workCtx.globalAlpha = opacity
      workCtx.drawImage(plate, 0, 0)
      workCtx.globalAlpha = 1
      workCtx.globalCompositeOperation = 'destination-out'
      workCtx.drawImage(person, 0, 0)
      workCtx.globalCompositeOperation = 'source-over'
      workCtx.drawImage(person, 0, 0)
      workCtx.restore()
      void box
      return
    }
    // 拿不到人像快照就往下走「叠字」，至少文字看得见
  }

  /**
   * 其余三档（叠字 / 填充 / 替换）才需要「文字只出现在人物上」。
   *
   * 裁剪必须放在 behind 分支**之后** —— 放在前面就是上面说的那个 bug。
   */
  pc.globalCompositeOperation = 'destination-in'
  pc.drawImage(work, 0, 0)
  pc.globalCompositeOperation = 'source-over'
  if (mode === 'replace') {
    // 先抹掉人物，再画文字 → 人形只剩文字
    const maskScratch = scratchCanvas('matte-text-mask', W, H)
    if (maskScratch) {
      const mask = maskScratch.canvas
      const mc = maskScratch.ctx
      mc.fillStyle = '#fff'
      mc.fillRect(0, 0, W, H)
      mc.globalCompositeOperation = 'destination-in'
      mc.drawImage(work, 0, 0)
      workCtx.save()
      workCtx.globalCompositeOperation = 'destination-out'
      workCtx.drawImage(mask, 0, 0)
      workCtx.restore()
    }
  } else if (mode === 'fill') {
    // 人物先变成纯色块（只画在人物上），再叠文字
    workCtx.save()
    workCtx.globalCompositeOperation = 'source-atop'
    workCtx.globalAlpha = 1
    workCtx.fillStyle = bgColor
    workCtx.fillRect(0, 0, W, H)
    workCtx.restore()
  }
  workCtx.save()
  workCtx.globalAlpha = opacity
  workCtx.drawImage(plate, 0, 0)
  workCtx.restore()
  void box
}

/**
 * 自定义抠像的参考帧遮罩缓存（按输入拼的 key）。
 * 原来是单个全局槽位：时间线上有两个抠像效果时每帧互相顶掉、每帧重算。
 */
const matteAlphaCache = new Map<string, RefAlpha>()

function cachedMatteAlpha(key: string, build: () => RefAlpha | null): RefAlpha | null {
  const hit = matteAlphaCache.get(key)
  if (hit) return hit
  const made = build()
  if (!made) return null
  if (matteAlphaCache.size >= 8) matteAlphaCache.delete(matteAlphaCache.keys().next().value as string)
  matteAlphaCache.set(key, made)
  return made
}

/** 短哈希（FNV-1a）：智能遮罩字符串有几 KB，别整串拿去拼每帧的缓存 key */
function strHash(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return `${text.length}:${(h >>> 0).toString(36)}`
}

let matteLayer: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null

/**
 * 自定义抠像。遮罩都画在参考帧上、用源画面归一化坐标：
 *
 * - 智能方式、跟踪过主体（roto，提示没改过）→ SAM 逐帧遮罩里当帧那一张（rotoMasks.ts）；
 * - 智能方式、已经分割过（smartMask）→ 参考帧上的分割结果（SAM 软边 / 没装模型时 OpenCV GrabCut 硬边）；
 * - 否则按笔迹做距离场（tracking.ts 的 brushMatteAlpha —— 原来这里的 BFS 队列写成
 *   `queue[tail += 1]`，第 n 次入队写出界、出队读到 undefined 后永远停不下来，画一笔渲染线程就卡死）；
 * - 只开了框、没有笔迹 → 框内保留。
 *
 * 有跟踪数据且开着「跟随跟踪」时，遮罩按「参考帧 → 当帧」的单应画到当帧（fxTrack.paintTrackedAlpha）。
 * 原来笔迹按整张 work 画布归一化，片段一缩放 / 挪位 / 放进不同比例的工程，抠的位置就偏了；
 * 现在按源画面坐标、经 map 换算，跟着画面内容走。
 */
function applyBrushMatteWork(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  effects: AppliedEffect[],
  map: SrcMap
): void {
  const item = [...effects].reverse().find((effect) => effect.id === 'fx-brush-matte')
  if (!item) return
  const values = valuesOf(item)
  const W = work.width
  const H = work.height
  if (W <= 1 || H <= 1) return
  const mode = strParam(values, 'mode', 'smart')
  const smartRaw = strParam(values, 'smartMask', '')
  const fgRaw = strParam(values, 'strokes', '[]')
  const bgRaw = strParam(values, 'bgStrokes', '[]')
  const useBox = boolParam(values, 'useBox', false)
  const bx = clamp(numParam(values, 'boxX', 0.2), 0, 1)
  const by = clamp(numParam(values, 'boxY', 0.1), 0, 1)
  const boxRect: [number, number, number, number] | null = useBox
    ? [bx, by, Math.min(1, bx + clamp(numParam(values, 'boxW', 0.6), 0.02, 1)), Math.min(1, by + clamp(numParam(values, 'boxH', 0.8), 0.02, 1))]
    : null
  let ref: RefAlpha | null = null
  const fgStrokes = parseDoodleStrokes(fgRaw)
  const follow = boolParam(values, 'follow', true)
  const choke = clamp(numParam(values, 'choke', 0), -1, 1)
  // 框关了、前景笔也清空了：智能遮罩是按旧输入算的，不能再用（撤销 / 清空之后不该还抠着）
  const smartLive = mode === 'smart' && Boolean(smartRaw) && Boolean(boxRect || fgStrokes.length)
  /**
   * SAM「跟踪主体」的逐帧遮罩：当帧素材时间对应的那一帧，主体怎么动、怎么变形都跟得上。
   * 只在提示没改过时用（遮罩文件记的提示签名 = 智能遮罩的签名）—— 加了一笔、挪了框之后，
   * 旧的逐帧遮罩就过期了，退回参考帧的智能遮罩，面板提示重新跟踪。
   */
  let roto: RotoFrame | null = null
  if (smartLive && follow && typeof item.srcTime === 'number' && Number.isFinite(item.srcTime)) {
    const rotoRef = parseRotoRef(strParam(values, 'roto', ''))
    if (rotoRef && rotoRef.k === maskKeyOf(smartRaw) && (!rotoRef.a || !item.targetAssetId || rotoRef.a === item.targetAssetId)) {
      const hit = rotoFrameAt(rotoRef.f, item.srcTime, choke)
      if (hit && hit !== 'pending') roto = hit
    }
  }
  if (roto) {
    ref = { key: roto.key, w: roto.w, h: roto.h, rect: [0, 0, 1, 1], alpha: roto.alpha }
  } else if (smartLive) {
    const key = `s|${strHash(smartRaw)}|${choke}`
    ref = cachedMatteAlpha(key, () => {
      const mask = decodeMask(smartRaw)
      if (!mask) return null
      let alpha: Uint8ClampedArray = new Uint8ClampedArray(mask.w * mask.h)
      // SAM 的遮罩带软边（v2 alpha），GrabCut 的只有硬边 bits
      if (mask.alpha) alpha.set(mask.alpha)
      else for (let i = 0; i < alpha.length; i += 1) alpha[i] = mask.bits[i] ? 255 : 0
      if (choke) alpha = chokeAlpha(alpha, mask.w, mask.h, choke)
      return { key, w: mask.w, h: mask.h, rect: mask.rect, alpha }
    })
  }
  if (!ref) {
    const fg = fgStrokes
    const bg = parseDoodleStrokes(bgRaw)
    if (fg.length) {
      const brush = clamp(numParam(values, 'brush', 0.03), 0.002, 0.3)
      const contrast = Math.max(0.2, numParam(values, 'contrast', 3))
      const aspect = box.w / Math.max(1e-6, box.h)
      // 低分辨率距离场（足够快，放大本身就带一点柔边）；格子按源画面比例，笔刷才是圆的
      const lw = aspect >= 1 ? 320 : Math.max(32, Math.round(320 * aspect))
      const lh = aspect >= 1 ? Math.max(32, Math.round(320 / aspect)) : 320
      const key = `b|${strHash(fgRaw)}|${strHash(bgRaw)}|${brush}|${contrast}|${boxRect?.join(',') ?? '-'}|${lw}x${lh}`
      ref = cachedMatteAlpha(key, () => ({
        key,
        w: lw,
        h: lh,
        rect: [0, 0, 1, 1],
        alpha: brushMatteAlpha(fg, bg, { lw, lh, brush, aspect, contrast, box: boxRect })
      }))
    } else if (boxRect) {
      const key = `r|${boxRect.join(',')}`
      ref = cachedMatteAlpha(key, () => ({ key, w: 64, h: 64, rect: boxRect, alpha: new Uint8ClampedArray(64 * 64).fill(255) }))
    }
  }
  // 什么输入都没有：不抠（属性面板会提示去预览里框选 / 画）
  if (!ref) return
  // 逐帧遮罩自己就是当帧的，不再套参考帧 → 当帧的单应（OpenCV 平面跟踪那套）
  const motion = roto ? { H: null, state: 'none' as const, data: null } : trackMotionOf(item, values)
  const blurPx = clamp(numParam(values, 'soften', 0.5), 0, 1) * Math.min(W, H) * 0.004
  if (!matteLayer) {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    matteLayer = { canvas, ctx }
  }
  const layer = matteLayer
  if (layer.canvas.width !== W || layer.canvas.height !== H) {
    layer.canvas.width = W
    layer.canvas.height = H
  }
  layer.ctx.setTransform(1, 0, 0, 1, 0, 0)
  layer.ctx.clearRect(0, 0, W, H)
  const H3 = follow ? motion.H : null
  if (H3) paintTrackedAlpha(layer.ctx, ref, H3, map, blurPx)
  else paintSourceAlpha(layer.ctx, ref, map, blurPx)
  workCtx.save()
  workCtx.setTransform(1, 0, 0, 1, 0, 0)
  workCtx.filter = 'none'
  workCtx.globalAlpha = 1
  workCtx.globalCompositeOperation = boolParam(values, 'invert', false) ? 'destination-out' : 'destination-in'
  workCtx.drawImage(layer.canvas, 0, 0)
  workCtx.restore()
  if (follow && guidesOn() && boolParam(values, 'show', true)) {
    if (roto) paintRotoGuide(workCtx, roto.box, roto.present, map)
    else paintMatteTrackGuide(workCtx, item, values, motion, map)
  }
}

/**
/**
 * 放大镜：把画面里的一块区域放大显示在镜片里。
 * - source=same 是「真放大镜」（镜片正下方的内容放大）；换位置可"指哪放哪"
 * - 三段式入场/展示/出场；展示可左右扫过、上下扫过、漂浮或呼吸放大
 * - 镜片形状（圆 / 圆角方 / 方）+ 描边 + 阴影 + 玻璃高光 + 镜外压暗 + 可选倍数标签
 */
function applyMagnifierWork(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const item = [...effects].reverse().find((effect) => effect.id === 'fx-magnifier')
  if (!item) return
  const values = valuesOf(item)
  const W = work.width
  const H = work.height
  if (W <= 2 || H <= 2 || box.w <= 2 || box.h <= 2) return

  // 三段式：入场 → 展示 → 出场
  const dur = Math.max(0.001, item.duration ?? 3)
  const t = clamp(item.progress ?? 1, 0, 1)
  const easeInName = strParam(values, 'easeIn', 'easeOut')
  const easeOutName = strParam(values, 'easeOut', 'easeIn')
  const bySeconds = strParam(values, 'phaseMode', 'ratio') === 'seconds'
  let inT = clamp(numParam(values, 'inRatio', 0.18), 0, 0.9)
  let outT = clamp(numParam(values, 'outRatio', 0.15), 0, 0.9)
  if (bySeconds) {
    inT = clamp(numParam(values, 'inSec', 0.5) / dur, 0, 0.9)
    outT = clamp(numParam(values, 'outSec', 0.4) / dur, 0, 0.9)
  }
  const delaySec = Math.max(0, numParam(values, 'delay', 0))
  const delayT = clamp(delaySec / dur, 0, 0.9)
  let shown = 1
  let exitFrac = 0
  if (t < delayT) shown = 0
  else if (t < delayT + inT) shown = clamp(applyEase(easeInName, (t - delayT) / Math.max(0.0001, inT)), 0, 1)
  else if (t > 1 - outT) {
    shown = 1
    exitFrac = clamp(applyEase(easeOutName, (t - (1 - outT)) / Math.max(0.0001, outT)), 0, 1)
  }
  /** 仅放大：只要镜片里的放大画面，不要描边/阴影/玻璃/压暗/标签，也不做缩放与淡入淡出 */
  const plainStyle = strParam(values, 'style', 'plain') === 'plain'
  if (!plainStyle && shown <= 0.002 && exitFrac <= 0.002) return
  const alpha = plainStyle ? 1 : clamp(shown * (1 - exitFrac), 0, 1)
  const holdGain = plainStyle ? 1 : clamp(shown, 0, 1) * (1 - exitFrac)

  const shape = strParam(values, 'shape', 'circle')
  const zoom = clamp(numParam(values, 'zoom', 2.2), 1.05, 8)
  const lensSize = clamp(numParam(values, 'size', 0.32), 0.05, 1.2)
  const cornerR = clamp(numParam(values, 'radius', 0.18), 0, 0.5)
  const appearFrom = clamp(numParam(values, 'appearFrom', 0.6), 0.05, 1)
  const grow = plainStyle ? 1 : appearFrom + (1 - appearFrom) * shown
  const borderW = plainStyle ? 0 : Math.max(0, numParam(values, 'borderW', 6))
  const borderColor = strParam(values, 'borderColor', '#ffffff')
  const glass = plainStyle ? 0 : clamp(numParam(values, 'glass', 0.35), 0, 1.5)
  const shadowBlur = plainStyle ? 0 : Math.max(0, numParam(values, 'shadowBlur', 26))
  const shadowAlpha = plainStyle ? 0 : clamp(numParam(values, 'shadowAlpha', 0.5), 0, 1)
  const shadowColor = strParam(values, 'shadowColor', '#000000')
  const dim = plainStyle ? 0 : clamp(numParam(values, 'dim', 0), 0, 1)
  const dimColor = strParam(values, 'dimColor', '#000000')

  // 展示运动：左右/上下扫过、漂浮、呼吸放大
  const holdAnim = strParam(values, 'holdAnim', 'none')
  const moveAmp = numParam(values, 'moveAmp', 0.18)
  const moveSec = Math.max(0.2, numParam(values, 'moveSec', 3.5))
  const phase = (Math.max(0, (item.time ?? 0) - delaySec - inT * dur) / moveSec) * Math.PI * 2
  let cx = clamp(numParam(values, 'x', 0.5), 0, 1) * box.w + box.x
  let cy = clamp(numParam(values, 'y', 0.5), 0, 1) * box.h + box.y
  if (holdAnim === 'sweepX') cx += Math.sin(phase) * moveAmp * box.w * holdGain
  if (holdAnim === 'sweepY') cy += Math.sin(phase) * moveAmp * box.h * holdGain
  if (holdAnim === 'float') {
    cx += Math.sin(phase) * moveAmp * 0.5 * box.w * holdGain
    cy += Math.cos(phase) * moveAmp * 0.5 * box.h * holdGain
  }
  const zoomNow = holdAnim === 'breathe' ? zoom * (1 + 0.12 * Math.sin(phase) * holdGain) : zoom
  const half = Math.min(box.w, box.h) * lensSize * 0.5 * grow
  if (half <= 1) return

  const lensPath = (): void => {
    if (shape === 'circle') {
      workCtx.beginPath()
      workCtx.arc(cx, cy, half, 0, Math.PI * 2)
      return
    }
    const r = shape === 'square' ? 0 : cornerR * half
    addRoundRect(workCtx, cx - half, cy - half, half * 2, half * 2, r)
  }

  // 复制当前画面：放大镜放大的就是"已经处理过"的画面
  const temp = snapshotWork('magnifier', work)
  if (!temp) return

  // 镜外压暗（挖掉镜片）
  if (dim > 0.01) {
    workCtx.save()
    workCtx.globalAlpha = dim * alpha
    workCtx.fillStyle = dimColor
    workCtx.beginPath()
    workCtx.rect(0, 0, W, H)
    if (shape === 'circle') workCtx.arc(cx, cy, half, 0, Math.PI * 2)
    else addRoundRect(workCtx, cx - half, cy - half, half * 2, half * 2, shape === 'square' ? 0 : cornerR * half)
    workCtx.fill('evenodd')
    workCtx.restore()
  }

  workCtx.save()
  workCtx.globalAlpha = alpha
  // 阴影层
  workCtx.save()
  workCtx.shadowColor = shadowAlpha > 0.01 ? shadowColor : 'rgba(0,0,0,0)'
  workCtx.shadowBlur = shadowBlur
  workCtx.shadowOffsetY = shadowBlur * 0.25
  workCtx.globalAlpha = alpha * Math.max(0.2, shadowAlpha)
  workCtx.fillStyle = 'rgba(0,0,0,0.9)'
  lensPath()
  workCtx.fill()
  workCtx.restore()

  // 镜片内容：来源区域按倍数放大后画进镜片
  const sameSource = strParam(values, 'source', 'same') === 'same'
  const srcCx = sameSource ? cx : clamp(numParam(values, 'srcX', 0.5), 0, 1) * box.w + box.x
  const srcCy = sameSource ? cy : clamp(numParam(values, 'srcY', 0.5), 0, 1) * box.h + box.y
  const srcHalf = half / zoomNow
  workCtx.save()
  lensPath()
  workCtx.clip()
  workCtx.drawImage(
    temp,
    srcCx - srcHalf,
    srcCy - srcHalf,
    srcHalf * 2,
    srcHalf * 2,
    cx - half,
    cy - half,
    half * 2,
    half * 2
  )
  if (glass > 0.01) {
    const grad = workCtx.createLinearGradient(cx - half, cy - half, cx + half, cy + half)
    grad.addColorStop(0, `rgba(255,255,255,${clamp(0.5 * glass, 0, 1)})`)
    grad.addColorStop(0.35, 'rgba(255,255,255,0.06)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    workCtx.fillStyle = grad
    workCtx.fillRect(cx - half, cy - half, half * 2, half * 2)
  }
  workCtx.restore()

  if (borderW > 0.2) {
    workCtx.strokeStyle = borderColor
    workCtx.lineWidth = borderW
    lensPath()
    workCtx.stroke()
  }

  // ── 装饰（默认关闭；仅放大风格下不画）──
  if (!plainStyle) {
    // 握把：从镜圈往外伸出一段圆头杆
    if (boolParam(values, 'handle', false)) {
      const handleLen = Math.max(4, numParam(values, 'handleLen', 0.34) * half * 2)
      const handleW = Math.max(2, numParam(values, 'handleW', 0.12) * half * 2)
      const angle = (numParam(values, 'handleAngle', 45) * Math.PI) / 180
      const hx = cx + Math.cos(angle) * half
      const hy = cy + Math.sin(angle) * half
      workCtx.save()
      workCtx.translate(hx, hy)
      workCtx.rotate(angle)
      workCtx.fillStyle = strParam(values, 'handleColor', '#334155')
      addRoundRect(workCtx, 0, -handleW / 2, handleLen, handleW, handleW / 2)
      workCtx.fill()
      workCtx.restore()
    }
    // 十字准星：镜片内两条细线
    if (boolParam(values, 'crosshair', false)) {
      workCtx.save()
      lensPath()
      workCtx.clip()
      workCtx.strokeStyle = strParam(values, 'crossColor', '#ffffff')
      workCtx.globalAlpha = alpha * 0.75
      workCtx.lineWidth = Math.max(0.5, numParam(values, 'crossW', 0.012) * half * 2)
      workCtx.beginPath()
      workCtx.moveTo(cx - half, cy)
      workCtx.lineTo(cx + half, cy)
      workCtx.moveTo(cx, cy - half)
      workCtx.lineTo(cx, cy + half)
      workCtx.stroke()
      workCtx.restore()
    }
    // 刻度环：镜圈内侧一圈刻度
    if (boolParam(values, 'ticks', false)) {
      const count = Math.max(4, Math.round(numParam(values, 'tickCount', 24)))
      const tickLen = Math.max(1, numParam(values, 'tickLen', 0.08) * half)
      workCtx.save()
      lensPath()
      workCtx.clip()
      workCtx.strokeStyle = strParam(values, 'tickColor', '#ffffff')
      workCtx.globalAlpha = alpha * 0.6
      workCtx.lineWidth = Math.max(0.5, numParam(values, 'tickW', 0.008) * half * 2)
      workCtx.beginPath()
      // 刻度从镜圈描边的内沿往里画：原来从镜片边缘画起，短刻度整条落在镜圈描边里（同色时完全看不见）
      const rim = Math.max(1, half - (borderW > 0.2 ? borderW / 2 : 0))
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * Math.PI * 2
        const cos = Math.cos(a)
        const sin = Math.sin(a)
        workCtx.moveTo(cx + cos * (rim - tickLen), cy + sin * (rim - tickLen))
        workCtx.lineTo(cx + cos * rim, cy + sin * rim)
      }
      workCtx.stroke()
      workCtx.restore()
    }
    // 倍数标签
    if (boolParam(values, 'zoomLabel', false)) {
      const labelSize = Math.max(8, clamp(numParam(values, 'labelSize', 0.04), 0.01, 0.2) * H)
      workCtx.save()
      workCtx.globalAlpha = alpha
      workCtx.font = `700 ${Math.round(labelSize)}px "Noto Sans SC","Microsoft YaHei",sans-serif`
      workCtx.textAlign = 'center'
      workCtx.textBaseline = 'middle'
      workCtx.fillStyle = strParam(values, 'labelColor', '#ffffff')
      workCtx.shadowColor = 'rgba(0,0,0,0.7)'
      workCtx.shadowBlur = labelSize * 0.4
      workCtx.fillText(`${zoomNow.toFixed(1)}×`, cx, cy + half + labelSize * 1.1)
      workCtx.restore()
    }
  }
  workCtx.restore()
}

/**
 * 向下翻页：素材像一页纸，从「压缩到一半」展开回正常。
 * 方向可换（上/下/左/右），可选对折（背面镜像 + 折痕 + 背面压暗/模糊）；
 * 空白处默认透明，所以多轨叠起来就是一层层向下翻页。
 */
function applyPageFlipWork(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const item = [...effects].reverse().find((effect) => effect.id === 'fx-page-flip')
  if (!item) return
  const values = valuesOf(item)
  const W = work.width
  const H = work.height
  if (W <= 2 || H <= 2 || box.w <= 1 || box.h <= 1) return
  const dir = strParam(values, 'dir', 'down')
  const mode = strParam(values, 'mode', 'squash')
  const from = clamp(numParam(values, 'from', 0), 0, 0.95)
  const delay = Math.max(0, numParam(values, 'delay', 0))
  const intro = Math.max(0, numParam(values, 'intro', 0))
  const duration = Math.max(0.05, numParam(values, 'duration', 0.7))
  const ease = strParam(values, 'ease', 'easeOut')
  const local = Math.max(0, (item.time ?? 0) - delay)
  // q：1 = 停在「起始压缩量」，0 = 完全正常；先可选回拉，再从一半展开回正常
  const q =
    intro > 0 && local < intro
      ? clamp(applyEase(ease, local / intro), 0, 1)
      : 1 - clamp(applyEase(ease, (local - intro) / duration), 0, 1)
  const grow = 1 - (1 - from) * clamp(q, 0, 1)
  if (grow >= 0.999) return

  const vertical = dir === 'down' || dir === 'up'
  const anchoredStart = dir === 'down' || dir === 'right'

  const temp = snapshotWork('page-flip', work)
  if (!temp) return

  workCtx.setTransform(1, 0, 0, 1, 0, 0)
  workCtx.clearRect(0, 0, W, H)
  const bgOpacity = clamp(numParam(values, 'bgOpacity', 0), 0, 1)
  if (bgOpacity > 0) {
    workCtx.save()
    workCtx.globalAlpha = bgOpacity
    workCtx.fillStyle = strParam(values, 'bgColor', '#000000')
    workCtx.fillRect(0, 0, W, H)
    workCtx.restore()
  }

  // 压缩后的画面矩形；reveal 模式不压缩，只裁掉还没露出的部分
  let dx = box.x
  let dy = box.y
  let dw = box.w
  let dh = box.h
  let sx = box.x
  let sy = box.y
  let sw = box.w
  let sh = box.h
  if (vertical) {
    dh = box.h * grow
    if (mode === 'reveal') {
      sh = dh
      if (!anchoredStart) {
        sy = box.y + box.h - sh
        dy = sy
      }
    } else if (!anchoredStart) {
      dy = box.y + box.h - dh
    }
  } else {
    dw = box.w * grow
    if (mode === 'reveal') {
      sw = dw
      if (!anchoredStart) {
        sx = box.x + box.w - sw
        dx = sx
      }
    } else if (!anchoredStart) {
      dx = box.x + box.w - dw
    }
  }
  // 拉到顶时高度为 0，就不画画面了（折痕与高光还在，视觉上就是纸卷到顶边）
  if (grow > 0.002) workCtx.drawImage(temp, sx, sy, sw, sh, dx, dy, dw, dh)
  // 翻动边（折痕）位置
  const edgeX = anchoredStart ? dx + dw : dx
  const edgeY = anchoredStart ? dy + dh : dy
  const crease = clamp(numParam(values, 'crease', 0.45), 0, 1)
  const creaseColor = strParam(values, 'creaseColor', '#000000')
  const creaseW = Math.max(0, numParam(values, 'creaseW', 10))

  if (mode === 'fold') {
    const backShade = clamp(numParam(values, 'backShade', 0.35), 0, 1)
    const backBlur = Math.max(0, numParam(values, 'backBlur', 0))
    const backBend = clamp(numParam(values, 'backBend', 0.35), 0, 1)
    const keep = 1 - backBend * 0.6
    const flapW = vertical ? box.w : box.w - dw
    const flapH = vertical ? box.h - dh : box.h
    const flapRect = (): void => {
      if (vertical) {
        const flapY = anchoredStart ? edgeY : edgeY - flapH * keep
        workCtx.rect(box.x, flapY, box.w, Math.max(0, flapH * keep))
      } else {
        const flapX = anchoredStart ? edgeX : edgeX - flapW * keep
        workCtx.rect(flapX, box.y, Math.max(0, flapW * keep), box.h)
      }
    }
    // 背面：以折痕为镜面翻转画一遍
    workCtx.save()
    workCtx.beginPath()
    flapRect()
    workCtx.clip()
    if (vertical) {
      workCtx.translate(0, edgeY * 2)
      workCtx.scale(1, -1)
    } else {
      workCtx.translate(edgeX * 2, 0)
      workCtx.scale(-1, 1)
    }
    workCtx.filter = backBlur > 0.1 ? `blur(${backBlur}px)` : 'none'
    workCtx.drawImage(temp, sx, sy, sw, sh, dx, dy, dw, dh)
    workCtx.filter = 'none'
    workCtx.restore()
    if (backShade > 0.01) {
      workCtx.save()
      workCtx.beginPath()
      flapRect()
      workCtx.globalAlpha = backShade * 0.85
      workCtx.fillStyle = creaseColor
      workCtx.fill()
      workCtx.restore()
    }
  }

  // 折痕：一条渐变阴影，让纸"折"起来
  if (crease > 0.01 && creaseW > 0.5 && grow < 0.999) {
    workCtx.save()
    workCtx.globalAlpha = crease
    if (vertical) {
      const top = Math.max(0, edgeY - creaseW / 2)
      const grad = workCtx.createLinearGradient(0, top, 0, top + creaseW)
      grad.addColorStop(0, 'rgba(0,0,0,0)')
      grad.addColorStop(0.5, creaseColor)
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      workCtx.fillStyle = grad
      workCtx.fillRect(box.x, top, box.w, creaseW)
    } else {
      const left = Math.max(0, edgeX - creaseW / 2)
      const grad = workCtx.createLinearGradient(left, 0, left + creaseW, 0)
      grad.addColorStop(0, 'rgba(0,0,0,0)')
      grad.addColorStop(0.5, creaseColor)
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      workCtx.fillStyle = grad
      workCtx.fillRect(left, box.y, creaseW, box.h)
    }
    workCtx.restore()
  }

  // 翻动边高光
  const edgeGlow = clamp(numParam(values, 'edgeGlow', 0.25), 0, 1.5)
  if (edgeGlow > 0.01) {
    workCtx.save()
    workCtx.globalAlpha = clamp(edgeGlow, 0, 1)
    workCtx.fillStyle = strParam(values, 'edgeColor', '#ffffff')
    if (vertical) workCtx.fillRect(box.x, edgeY - (anchoredStart ? 1.5 : 0), box.w, 1.5)
    else workCtx.fillRect(edgeX - (anchoredStart ? 1.5 : 0), box.y, 1.5, box.h)
    workCtx.restore()
  }
}

/**
 * 条格错位滑入：把画面竖分成 N 格，每格按顺序错开滑入，且方向可交替（一上一下）。
 * 格数、方向策略、顺序、时长与错开都可调。
 */
function applyStripSlideWork(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const item = [...effects].reverse().find((effect) => effect.id === 'fx-strip-slide')
  if (!item) return
  const values = valuesOf(item)
  const W = work.width
  const H = work.height
  if (W <= 1 || H <= 1) return
  const count = Math.round(clamp(numParam(values, 'count', 5), 2, 24))
  const axis = strParam(values, 'axis', 'v')
  const direction = strParam(values, 'direction', 'alternate')
  const orderMode = strParam(values, 'order', 'ltr')
  const ease = strParam(values, 'ease', 'easeOut')
  const distance = clamp(numParam(values, 'distance', 1), 0.1, 3)
  const dur = Math.max(0.05, numParam(values, 'duration', 0.6))
  const staggerRaw = Math.max(0, numParam(values, 'stagger', 0.08))
  // 「同步滑入」= 所有格子同一时刻出发；关掉才逐格错开（同方向也不同步）
  const stagger = boolParam(values, 'sync', false) ? 0 : staggerRaw
  const delay = Math.max(0, numParam(values, 'delay', 0))
  const time = Math.max(0, item.time ?? 0)
  const feather = Math.max(0, numParam(values, 'gap', 0))
  const showSeam = boolParam(values, 'seam', false)
  const seamColor = strParam(values, 'seamColor', '#ffffff')
  const seamWidth = Math.max(0.5, numParam(values, 'seamWidth', 1.5))

  const temp = snapshotWork('strip-slide', work)
  if (!temp) return

  workCtx.setTransform(1, 0, 0, 1, 0, 0)
  workCtx.clearRect(0, 0, W, H)
  const bgOpacity = clamp(numParam(values, 'bgOpacity', 0), 0, 1)
  if (bgOpacity > 0) {
    workCtx.save()
    workCtx.globalAlpha = bgOpacity
    workCtx.fillStyle = strParam(values, 'bgColor', '#000000')
    workCtx.fillRect(0, 0, W, H)
    workCtx.restore()
  }

  // 每格的播放顺序（用于错开时间）
  const ordered = Array.from({ length: count }, (_, i) => i)
  const rank = new Map<number, number>()
  if (orderMode === 'rtl') ordered.forEach((i, k) => rank.set(i, count - 1 - k))
  else if (orderMode === 'center') {
    const mid = (count - 1) / 2
    ordered.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))
    ordered.forEach((i, k) => rank.set(i, k))
  } else if (orderMode === 'edges') {
    const mid = (count - 1) / 2
    ordered.sort((a, b) => Math.abs(b - mid) - Math.abs(a - mid))
    ordered.forEach((i, k) => rank.set(i, k))
  } else ordered.forEach((i, k) => rank.set(i, k))

  const cellW = axis === 'v' ? W / count : H / count
  // 每格的滑入方向（-1 = 从起始边，+1 = 从另一侧），支持交替/同向/波浪/随机等
  const dirOf = (i: number): number => {
    if (direction === 'alternate') return i % 2 === 0 ? -1 : 1
    if (direction === 'wave') return Math.sin(i * 0.9) >= 0 ? -1 : 1
    if (direction === 'random') return fadeHash(i * 3.7 + 1.3, i * 1.9 + 5.1) > 0.5 ? -1 : 1
    if (direction === 'down' || direction === 'right' || direction === 'end') return 1
    return -1
  }
  // 波浪模式：错开量也随位置起伏，形成"一波一波"的观感
  const waveRank = (i: number): number =>
    direction === 'wave' ? (rank.get(i) ?? i) + Math.sin(i * 0.7) * 1.6 : rank.get(i) ?? i
  for (let i = 0; i < count; i += 1) {
    const step = waveRank(i)
    const local = clamp((time - delay - step * stagger) / dur, 0, 1)
    const e = clamp(applyEase(ease, local), 0, 1)
    const sign = dirOf(i)
    const travel = (1 - e) * cellW * distance * count * 0.5
    workCtx.save()
    if (axis === 'v') {
      workCtx.beginPath()
      workCtx.rect(i * cellW, 0, cellW + (feather > 0 ? 0.5 : 1), H)
      workCtx.clip()
      workCtx.drawImage(temp, 0, sign * travel)
    } else {
      workCtx.beginPath()
      workCtx.rect(0, i * cellW, W, cellW + 1)
      workCtx.clip()
      workCtx.drawImage(temp, sign * travel, 0)
    }
    workCtx.restore()
  }

  if (showSeam && feather >= 0) {
    workCtx.save()
    workCtx.strokeStyle = seamColor
    workCtx.lineWidth = seamWidth
    workCtx.beginPath()
    for (let i = 1; i < count; i += 1) {
      if (axis === 'v') {
        workCtx.moveTo(i * cellW, 0)
        workCtx.lineTo(i * cellW, H)
      } else {
        workCtx.moveTo(0, i * cellW)
        workCtx.lineTo(W, i * cellW)
      }
    }
    workCtx.stroke()
    workCtx.restore()
  }
  void box
}

function sourceSize(source: CanvasImageSource): { w: number; h: number } {
  if (source instanceof HTMLImageElement) return { w: source.naturalWidth, h: source.naturalHeight }
  if (source instanceof HTMLVideoElement) return { w: source.videoWidth, h: source.videoHeight }
  if (source instanceof HTMLCanvasElement) return { w: source.width, h: source.height }
  return { w: 0, h: 0 }
}

function fitInto(srcW: number, srcH: number, dest: DrawBox, mode: string): DrawBox {
  if (mode === 'stretch' || srcW <= 0 || srcH <= 0) return dest
  const scale = mode === 'contain' ? Math.min(dest.w / srcW, dest.h / srcH) : Math.max(dest.w / srcW, dest.h / srcH)
  const w = srcW * scale
  const h = srcH * scale
  return { x: dest.x + (dest.w - w) / 2, y: dest.y + (dest.h - h) / 2, w, h }
}

/**
 * 「颜色通道 → alpha」用的 SVG 滤镜，注册一次，之后用 `ctx.filter = url(#id)` 引用。
 *
 * 为什么要它：图像遮罩支持按「亮度」或「红通道」取遮罩，而 Canvas2D 没有任何**合成运算**
 * 能把颜色搬进 alpha —— 原来只能 `getImageData` + JS 逐像素 + `putImageData`。
 * 1080p 一帧就是把 8MB 像素从 GPU 读回 CPU、循环 200 万次、再传回去，而且**逐帧都在跑**。
 * GPU→CPU 回读会强制同步整条渲染管线，是画布上最贵的单个操作，这就是「加上图像遮罩
 * 立刻卡到不能用」的直接原因。
 *
 * `feColorMatrix` 正好能表达这两种映射，而且整个过程留在 GPU 上。两个细节必须写对：
 * - `color-interpolation-filters="sRGB"`：SVG 默认在 **linearRGB** 里做滤镜运算，
 *   那样算出来的亮度和原来按 sRGB 字节值算的对不上（暗部会明显偏亮）。
 * - 亮度系数直接写死成和原来 JS 一样的 0.2126/0.7152/0.0722，不用 `luminanceToAlpha`
 *   类型 —— 那个类型在不同 SVG 版本里的系数有 0.2125/0.7154/0.0721 的历史差异。
 */
const CHANNEL_FILTER_IDS: Record<string, string> = {
  luma: 'kb-fx-luma-alpha',
  red: 'kb-fx-red-alpha'
}

let channelFilterReady: boolean | null = null

function ensureChannelFilters(): boolean {
  if (channelFilterReady !== null) return channelFilterReady
  channelFilterReady = false
  try {
    const NS = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(NS, 'svg')
    svg.setAttribute('width', '0')
    svg.setAttribute('height', '0')
    svg.setAttribute('aria-hidden', 'true')
    // 不能用 display:none：那样整棵子树不参与渲染，滤镜引用会失效
    svg.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden')
    const add = (id: string, values: string): void => {
      const filter = document.createElementNS(NS, 'filter')
      filter.setAttribute('id', id)
      filter.setAttribute('color-interpolation-filters', 'sRGB')
      const matrix = document.createElementNS(NS, 'feColorMatrix')
      matrix.setAttribute('type', 'matrix')
      matrix.setAttribute('values', values)
      filter.appendChild(matrix)
      svg.appendChild(filter)
    }
    // 只有 alpha 行有意义：plate 是通过 destination-in / destination-out 当遮罩用的，
    // 合成只取 src 的 alpha，RGB 会被丢掉 —— 所以不必像原来那样把 RGB 刷成白色。
    add(CHANNEL_FILTER_IDS.luma, '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.2126 0.7152 0.0722 0 0')
    add(CHANNEL_FILTER_IDS.red, '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0')
    document.body.appendChild(svg)

    /**
     * 实测一次滤镜到底生不生效，而不是假定它生效。
     *
     * 判据：一个**不透明的纯黑**像素经过亮度→alpha 之后应该变成全透明。没生效的话
     * alpha 仍是 255，那样图像遮罩会静默退化成「按图片自身的 alpha 取遮罩」——
     * 用一张不带透明通道的 jpg 当遮罩就会整块全留，而且完全看不出为什么。
     */
    const probe = document.createElement('canvas')
    probe.width = 1
    probe.height = 1
    const pc = probe.getContext('2d')
    const out = document.createElement('canvas')
    out.width = 1
    out.height = 1
    const oc = out.getContext('2d', { willReadFrequently: true })
    if (pc && oc) {
      pc.fillStyle = '#000000'
      pc.fillRect(0, 0, 1, 1)
      oc.filter = `url(#${CHANNEL_FILTER_IDS.luma})`
      oc.drawImage(probe, 0, 0)
      oc.filter = 'none'
      channelFilterReady = oc.getImageData(0, 0, 1, 1).data[3] < 8
    }
    if (!channelFilterReady) {
      previewLog.warnOnce(
        'channel-filter-unavailable',
        'effect',
        '画布不支持 SVG 滤镜引用，图像遮罩的「亮度 / 红通道」会退回逐像素处理（慢）',
        {}
      )
    }
  } catch (error) {
    previewLog.warnOnce('channel-filter-failed', 'effect', '注册通道→alpha 滤镜失败，图像遮罩退回逐像素处理', {
      detail: error instanceof Error ? `${error.name}: ${error.message}` : String(error)
    })
  }
  return channelFilterReady
}

/** 兜底路径：GPU 滤镜不可用时才走，逐像素把颜色通道搬进 alpha。 */
function channelToAlphaFallback(
  p: CanvasRenderingContext2D,
  width: number,
  height: number,
  channel: string
): void {
  const image = p.getImageData(0, 0, width, height)
  const pixels = image.data
  for (let i = 0; i < pixels.length; i += 4) {
    const tone =
      channel === 'red'
        ? pixels[i]
        : 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]
    pixels[i] = 255
    pixels[i + 1] = 255
    pixels[i + 2] = 255
    pixels[i + 3] = tone
  }
  p.putImageData(image, 0, 0)
}

function applyImageMasks(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const items = effects.filter((item) => item.id === 'fx-image-mask')
  if (!items.length) return
  const maskScratch = scratchCanvas('image-mask', width, height)
  if (!maskScratch) return
  const mask = maskScratch.canvas
  const m = maskScratch.ctx
  m.fillStyle = '#fff'
  m.fillRect(0, 0, width, height)
  for (const item of items) {
    const values = valuesOf(item)
    const path = strParam(values, 'img', '')
    const source = path ? effectImageLookup(path) : null
    const size = source ? sourceSize(source) : { w: 0, h: 0 }
    if (!source || size.w <= 0) continue
    const hide = strParam(values, 'mode', 'reveal') === 'hide'
    const invert = boolParam(values, 'invert', false)
    const feather = numParam(values, 'feather', 0)
    const channel = strParam(values, 'channel', 'alpha')
    const fitted = fitInto(size.w, size.h, box, strParam(values, 'fit', 'cover'))
    // mask 还在用，plate 必须是另一个 slot
    const plateScratch = scratchCanvas('image-mask-plate', width, height)
    if (!plateScratch) continue
    const plate = plateScratch.canvas
    const p = plateScratch.ctx
    /**
     * 通道映射在**画进去的同时**由 GPU 完成，不再回读像素。
     * `channel === 'alpha'` 时直接用图片自身的透明通道，本来就不需要任何转换。
     */
    const wantFilter = channel !== 'alpha'
    const filterId = wantFilter ? (CHANNEL_FILTER_IDS[channel] ?? CHANNEL_FILTER_IDS.luma) : ''
    const useGpu = wantFilter && ensureChannelFilters()
    p.save()
    if (useGpu) p.filter = `url(#${filterId})`
    p.drawImage(source, fitted.x, fitted.y, fitted.w, fitted.h)
    p.restore()
    if (wantFilter && !useGpu) channelToAlphaFallback(p, width, height, channel)
    if (invert) {
      p.globalCompositeOperation = 'xor'
      p.fillStyle = '#fff'
      p.fillRect(0, 0, width, height)
      p.globalCompositeOperation = 'source-over'
    }
    m.save()
    if (feather > 0) m.filter = `blur(${feather}px)`
    m.globalCompositeOperation = hide ? 'destination-out' : 'destination-in'
    m.drawImage(plate, 0, 0)
    m.restore()
  }
  ctx.save()
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(mask, 0, 0)
  ctx.restore()
}

function easeOutCubic(t: number): number {
  const p = clamp(t, 0, 1)
  return 1 - (1 - p) ** 3
}

function clipDurationSec(item: AppliedEffect): number {
  if (item.duration && item.duration > 0) return item.duration
  const time = item.time ?? 0
  const progress = item.progress ?? 0
  return progress > 0.001 ? time / progress : 4
}

type InOutPhase = {
  /** 入场进度（缓动后）：0 = 起点，1 = 落位。不做入场时恒为 1 */
  inT: number
  /** 入场的线性进度（回弹曲线套在它上面，见 foldTransform 的 backT） */
  inLinear: number
  /** 出场剩余（缓动后）：1 = 还没开始出场，0 = 走完。不做出场时恒为 1 */
  outT: number
  /**
   * 强调 / 循环类的幅度包络：在时间窗开头长出来、结尾收回去。**不看对齐** ——
   * 抖动、漂浮、摇摆只是「镜头怎么动」，不管效果条从哪开始，幅度都该平滑地起、平滑地收，
   * 不能一上来就是满幅（效果条从画面中间开始时原来就是这样一下跳起来的）。
   */
  env: number
  /** 包络的收尾那一半（缓推这种「一路推到底」的效果，只在画面还要继续播时才收回来） */
  envOut: number
  /** 时间窗内的线性进度 0..1（帧中点取样） */
  span01: number
}

/**
 * 动态类效果的入场 / 出场进度（参数：入场时长 inSec、出场时长 outSec）。
 *
 * - 时间窗 = 效果条 ∩ 目标片段（winStart / winEnd，引擎填）。入场从窗口开头起、出场在窗口末尾走完。
 * - 按帧中点取样（frameSec）：第一帧不是完全看不见的起点，最后一帧也不是完全消失的终点 ——
 *   原来是切点两侧各一帧空画面（前一段出场走完 + 后一段入场还没开始）。
 * - 窗口比「入场 + 出场」还短：两段按比例压缩。原来入场照样走满、出场被挤到不足一帧，
 *   最后一帧硬跳；窗口比入场还短时入场到末帧都走不完（「弹出」停在冲过头的 106%）。
 * - 不对齐就不做（enterAligned / exitAligned，见 AppliedEffect）。
 *
 * holdSec（展示时长）：默认 0 = 出场在时间窗末尾走完（和原来一样）；设了值就在「入场 + 展示」之后出场。
 * 原来默认 2 秒却从来不读（出场被 `endSec - outSec` 压住），滑块拖了没反应；默认改成 0 后
 * 没动过它的旧工程不受影响，动过的按设的值生效。
 */
function timedInOut(item: AppliedEffect): InOutPhase {
  const values = valuesOf(item)
  const time = item.time ?? 0
  const duration = clipDurationSec(item)
  const inSec = Math.max(0.05, numParam(values, 'inSec', 0.55))
  const outSec = Math.max(0, numParam(values, 'outSec', 0.35))
  const frameSec = Math.max(0, item.frameSec ?? 0)
  const winStart = clamp(item.winStart ?? 0, 0, Math.max(0, duration))
  const winEnd = clamp(item.winEnd ?? duration, winStart, Math.max(winStart, duration))
  const span = Math.max(1e-3, winEnd - winStart)
  const local = clamp(time - winStart + frameSec / 2, 0, span)
  const doIn = item.enterAligned !== false
  const doOut = item.exitAligned !== false && outSec > 0
  const holdSec = Math.max(0, numParam(values, 'holdSec', 0))
  const want = (doIn ? inSec : 0) + (doOut ? outSec : 0)
  const k = want > span ? span / want : 1
  const inLinear = doIn ? clamp(local / Math.max(1e-3, inSec * k), 0, 1) : 1
  /**
   * 出场在哪儿走完：默认时间窗末尾；设了展示时长（> 0）就是「入场 + 展示 + 出场」，不晚于末尾 ——
   * 之后这一层保持出场后的样子（淡出 / 缩没 / 滑走），直到效果条结束。
   */
  const outEnd = holdSec > 0 ? Math.min(span, (doIn ? inSec * k : 0) + holdSec + outSec * k) : span
  const outLinear = doOut ? clamp((outEnd - local) / Math.max(1e-3, outSec * k), 0, 1) : 1
  // 包络两头都走（不看对齐），窗口太短时同样按比例压缩；展示时长同样决定包络从哪儿开始收
  const envK = inSec + outSec > span ? span / (inSec + outSec) : 1
  const envEnd = holdSec > 0 ? Math.min(span, inSec * envK + holdSec + outSec * envK) : span
  const envIn = easeOutCubic(local / Math.max(1e-3, inSec * envK))
  const envOut = outSec > 0 ? easeOutCubic((envEnd - local) / Math.max(1e-3, outSec * envK)) : holdSec > 0 && local >= envEnd ? 0 : 1
  return {
    inT: easeOutCubic(inLinear),
    inLinear,
    outT: easeOutCubic(outLinear),
    env: envIn * envOut,
    envOut,
    span01: clamp(local / span, 0, 1)
  }
}

/**
 * 热门 / 运镜类效果整体强度的淡入 / 展示 / 淡出（0..1，参数见 FADE_TIME_KEYS）。没设（全 0）恒为 1。
 *
 * 计时和动态效果一样按「效果条 ∩ 目标画面」的时间窗、帧中点取样；入场 / 出场是否做也跟着
 * enterAligned / exitAligned 走（效果条跨过剪切点时，只在效果条起点淡入、终点淡出）。
 */
function fadeStrength(item: AppliedEffect): number {
  if (!FADE_ENVELOPE_IDS.has(item.id)) return 1
  const values = valuesOf(item)
  const inSec = item.enterAligned === false ? 0 : Math.max(0, numParam(values, 'inSec', 0))
  const holdSec = Math.max(0, numParam(values, 'holdSec', 0))
  const outSec = item.exitAligned === false ? 0 : Math.max(0, numParam(values, 'outSec', 0))
  if (inSec <= 0 && outSec <= 0 && holdSec <= 0) return 1
  const duration = clipDurationSec(item)
  const winStart = clamp(item.winStart ?? 0, 0, Math.max(0, duration))
  const winEnd = clamp(item.winEnd ?? duration, winStart, Math.max(winStart, duration))
  const local = (item.time ?? 0) - winStart + Math.max(0, item.frameSec ?? 0) / 2
  return clamp(fadeEnvelope({ time: local, duration: Math.max(1e-3, winEnd - winStart), inSec, holdSec, outSec }), 0, 1)
}

/** 自己是「画面怎么动」的热门 / 运镜效果：淡入淡出按强度缩放位移 / 缩放 / 旋转，不做画面交叉淡化（会出重影） */
function isMotionFade(item: AppliedEffect): boolean {
  return item.id === 'fx-kenburns' || Boolean(foldCinemaTransform(item) || foldViralTransform(item))
}

/**
 * 时间窗最后 sec 秒从 1 收到 0（缓出；窗口太短时最多占一半）。
 * 缓推镜头在「效果条之后画面还要继续播」时用它在结尾收回原样，免得效果条一结束画面跳回 100%。
 * 原来借的是出场时长（默认 0.35 秒）；出场时长现在是推近强度的淡出（默认 0），收回这一段固定按 0.35 秒走，行为不变。
 */
function windowTail(item: AppliedEffect, sec: number): number {
  const duration = clipDurationSec(item)
  const winStart = clamp(item.winStart ?? 0, 0, Math.max(0, duration))
  const winEnd = clamp(item.winEnd ?? duration, winStart, Math.max(winStart, duration))
  const span = Math.max(1e-3, winEnd - winStart)
  const local = clamp((item.time ?? 0) - winStart + Math.max(0, item.frameSec ?? 0) / 2, 0, span)
  const len = Math.max(1e-3, Math.min(sec, span / 2))
  return easeOutCubic(clamp((span - local) / len, 0, 1))
}

function easeOutBackXf(t: number): number {
  const p = clamp(t, 0, 1)
  const c = 1.70158
  return 1 + (p - 1) ** 2 * ((c + 1) * (p - 1) + c)
}

/** foldTransform 需要的版面信息：这一层的绘制框 + work 画布尺寸（位移是按画布宽高的比例算的）。 */
type XfFrame = { box: DrawBox; width: number; height: number }

/**
 * 把画面整块移出画布要走多远（画布宽 / 高的比例），按**最终**的位置、缩放、旋转算：
 * 放大 1.5 倍的画面要滑 1.25 个画宽才出得去，原来固定滑 1 个画宽，入场第一帧还露着四分之一。
 * 不知道版面（缩略图之类）时退回 1 个画宽 / 画高。
 */
function offscreenReach(
  frame: XfFrame | undefined,
  x: number,
  y: number,
  scaleX: number,
  scaleY: number,
  rotate: number
): { left: number; right: number; up: number; down: number } {
  if (!frame || frame.width <= 0 || frame.height <= 0) return { left: 1, right: 1, up: 1, down: 1 }
  const { box, width: W, height: H } = frame
  const cx = box.x + box.w / 2 + x * W
  const cy = box.y + box.h / 2 + y * H
  const hw0 = (Math.abs(scaleX) * box.w) / 2
  const hh0 = (Math.abs(scaleY) * box.h) / 2
  const rad = (rotate * Math.PI) / 180
  const c = Math.abs(Math.cos(rad))
  const s = Math.abs(Math.sin(rad))
  const hw = c * hw0 + s * hh0
  const hh = s * hw0 + c * hh0
  return {
    left: Math.max(0, (cx + hw) / W),
    right: Math.max(0, (W - (cx - hw)) / W),
    up: Math.max(0, (cy + hh) / H),
    down: Math.max(0, (H - (cy - hh)) / H)
  }
}

function foldTransform(
  effects: AppliedEffect[],
  frame?: XfFrame
): {
  x: number
  y: number
  scale: number
  rotate: number
  alpha: number
  sx: number
  sy: number
} {
  let x = 0
  let y = 0
  let scale = 1
  let rotate = 0
  let alpha = 1
  let sx = 1
  let sy = 1
  /**
   * 「整块滑出画面」的请求：方向 × 进度（0 = 落位，1 = 刚好完全在画面外）。
   * 要等所有效果折叠完、知道最终的缩放和位置，才换算得出该走多远（见 offscreenReach）。
   */
  const slides: Array<{ dx: number; dy: number; u: number }> = []
  /** 绘制框占画布的比例：漂移 / 平移的幅度按它缩放，才不会超出放大留出的余量（素材没铺满画布时尤其要紧） */
  const boxW = frame ? clamp(frame.box.w / Math.max(1, frame.width), 0.05, 4) : 1
  const boxH = frame ? clamp(frame.box.h / Math.max(1, frame.height), 0.05, 4) : 1
  for (const item of effects) {
    const values = valuesOf(item)
    const time = item.time ?? 0
    const speed = numParam(values, 'speed', 1)
    const phase = timedInOut(item)
    const inT = phase.inT
    const leave = 1 - phase.outT
    const u = 1 - inT + leave
    /** 回弹曲线套在线性进度上（原来套在已经缓动过的 inT 上，冲过头那一下挤在最前面，后面全是慢慢落位） */
    const backT = easeOutBackXf(phase.inLinear)
    /**
     * 「从某个姿态变过来」的入场（落下、升起、旋转进入、放大进入…）第一帧画面就在那儿，
     * 原来是凭空整张冒出来（半截画面突然出现在画面上方）。入场头四分之一里把透明度带起来；
     * 滑入、光速滑入从画面外进来，不需要。
     */
    const appear = Math.min(1, phase.inLinear * 4)
    /**
     * 循环 / 强调类（呼吸、抖动、漂浮、摇摆…）的包络：幅度在时间窗开头长出来、结尾收回去。
     * 原来是整层 alpha *= outT —— 效果条一走完画面就淡到黑（再一帧又整个弹回来），
     * 它们的语义只是「镜头怎么动」，不该把画面淡掉。
     */
    const env = phase.env
    if (item.id === 'fx-transform') {
      x += numParam(values, 'x', 0)
      y += numParam(values, 'y', 0)
      scale *= numParam(values, 'scale', 1)
      // 横向 / 纵向单独缩放
      sx *= numParam(values, 'scaleX', 1)
      sy *= numParam(values, 'scaleY', 1)
      rotate += numParam(values, 'rotate', 0)
    } else if (item.id === STORYCAM_ID) {
      // 故事镜头（fxEb7Story.ts）：插画推近 / 拉远 / 摇镜，对准画里一点
      const f = storyCamTransform(item, values, frame)
      if (f) {
        x += f.x
        y += f.y
        scale *= f.scale
      }
    } else if (item.id === TUTCAM_ID) {
      // 软件教程镜头（fxEb6Tutorial.ts）：按录屏轨迹推近 / 平移 / 拉回
      const f = tutCamTransform(item, values, frame)
      if (f) {
        x += f.x
        y += f.y
        scale *= f.scale
      }
    } else if (FRAMING_IDS.has(item.id)) {
      // 跟脸构图（fxTrackFace.ts）：按五官点把脸挪到目标位置、推近 / 铺满
      const f = framingTransform(item, values, frame)
      if (f) {
        x += f.x
        y += f.y
        scale *= f.scale
      }
    } else if (STABILIZE_IDS.has(item.id)) {
      // 画面稳定（fxTrackPlus.ts）：反着跟踪的运动挪回去，放大遮黑边
      const s = stabilizeTransform(item, values, frame)
      if (s) {
        x += s.x
        y += s.y
        scale *= s.scale
        rotate += s.rotate
      }
    } else if (item.id === 'fx-kenburns') {
      /**
       * 缓推：整段时间窗里慢慢推近（缓入缓出），漂移幅度跟着推近量走、不超过放大留出的余量（不露边）。
       * 原来是 0.55 秒里推满、结尾 0.35 秒拉回 —— 实际是「快推一下、停住、再快拉回」，不是缓推。
       * 画面在效果条之后还要继续播时（不对齐），结尾那一段收回原样，免得效果条一结束画面跳回 100%。
       */
      const amount = numParam(values, 'amount', 0.1)
      const p = phase.span01
      // 淡入 / 展示 / 淡出（默认全 0 = 不淡）按推近强度缩放，见 fadeStrength
      const push =
        amount * (0.5 - 0.5 * Math.cos(Math.PI * p)) * fadeStrength(item) * (item.exitAligned === false ? windowTail(item, 0.35) : 1)
      scale *= 1 + push
      x += Math.sin(p * Math.PI * 2 * speed) * push * 0.35 * boxW
      y += Math.cos(p * Math.PI * 2 * speed) * push * 0.28 * boxH
    } else if (item.id === 'fx-pulse') {
      scale *= 1 + Math.sin(time * speed * Math.PI * 2) * numParam(values, 'amount', 0.06) * env
    } else if (item.id === 'fx-shake') {
      const amount = numParam(values, 'amount', 8) * env
      x += (Math.sin(time * speed * 37) * amount) / 1920
      y += (Math.cos(time * speed * 29) * amount) / 1080
    } else if (item.id === 'fx-float') {
      y += (Math.sin(time * speed * Math.PI * 2) * numParam(values, 'amount', 12) * env) / 1080
    } else if (item.id === 'fx-spin') {
      rotate += time * speed * 360
      alpha *= phase.outT
    } else if (item.id === 'fx-slidein') {
      /**
       * 滑入：「从左」= 从画面左边外面滑进来（向右移动），「从下」= 从下面往上滑入（就是常说的「向上滑入」）。
       * 起点按最终的缩放 / 位置算到刚好完全在画面外（见 offscreenReach），出场原路滑回去。
       * 全程不透明：进出场靠位移完成，原来出场时还边滑边淡，看着发虚。
       */
      const dir = strParam(values, 'dir', 'left')
      slides.push({ dx: dir === 'left' ? -1 : dir === 'right' ? 1 : 0, dy: dir === 'up' ? -1 : dir === 'down' ? 1 : 0, u })
    } else if (item.id === 'fx-bounce') {
      const amount = numParam(values, 'amount', 0.8)
      const t = inT
      scale *= 0.7 + t * 0.3 + Math.sin(t * Math.PI) * 0.12 * amount
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-flicker') {
      const amount = numParam(values, 'amount', 0.45)
      alpha *= 1 - amount * (0.5 + 0.5 * Math.sin(time * speed * Math.PI * 8))
      alpha *= phase.outT
    } else if (item.id === 'fx-zoomin') {
      const start = numParam(values, 'amount', 0.18)
      scale *= start + (1 - start) * inT
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-zoomout') {
      const start = numParam(values, 'amount', 1.42)
      scale *= start + (1 - start) * inT
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-fadein') {
      alpha *= inT * phase.outT
    } else if (item.id === 'fx-rotatein') {
      rotate += u * numParam(values, 'amount', 90)
      scale *= 0.55 + inT * 0.45
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-swing') {
      rotate += u * numParam(values, 'amount', 22)
      y -= u * 0.08
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-drop') {
      // 落下：从上方落下来、冲过头再回弹；距离 = 画高的比例（默认 0.7，起点还露着下面一截，所以要淡入）
      y -= (1 - backT + leave) * numParam(values, 'amount', 0.7)
      scale *= 0.9 + inT * 0.1
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-rise') {
      y += u * numParam(values, 'amount', 0.65)
      scale *= 0.92 + inT * 0.08
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-flip') {
      if (strParam(values, 'dir', 'x') === 'y') sy *= Math.max(0.02, inT * phase.outT)
      else sx *= Math.max(0.02, inT * phase.outT)
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-elastic') {
      const amount = numParam(values, 'amount', 0.7)
      scale *= 1 + Math.sin(inT * Math.PI) * 0.2 * (1 - inT) * amount
      sx *= 0.68 + inT * 0.32
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-pop') {
      // 弹出：冲过头再落回（原来线性放大，和「放大进入」一模一样）；出场缩回去再淡掉
      const start = numParam(values, 'amount', 0.32)
      scale *= (start + (1 - start) * backT) * (1 - leave * (1 - start))
      alpha *= Math.min(1, phase.inLinear * 3) * phase.outT
    } else if (item.id === 'fx-snap') {
      /**
       * 吸附弹出：回弹部分按 amount 混进线性部分，两者落位时都是 1。
       * 原来写成 0.25 + back·0.75·amount + (1-amount)·t，落位时 = 1.25 - 0.25·amount：
       * 默认 0.85 会让画面一直多放大 3.75%，amount 0.2 多放大 20%，1.4 反而缩到 90% 露黑边。
       */
      const amount = numParam(values, 'amount', 0.85)
      scale *= 0.25 + 0.75 * (amount * backT + (1 - amount) * inT)
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-expand') {
      sx *= Math.max(0.03, inT * phase.outT)
      // 从一条细线展开：第一帧那条线别实打实地画出来
      alpha *= Math.min(1, inT * phase.outT * 8)
    } else if (item.id === 'fx-motionfold') {
      sy *= Math.max(0.03, inT * phase.outT)
      alpha *= Math.min(1, inT * phase.outT * 8)
    } else if (item.id === 'fx-roll') {
      rotate += u * numParam(values, 'amount', 160)
      x += u * 0.22
      scale *= 0.75 + inT * 0.25
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-tumble') {
      rotate += u * 120
      y -= u * numParam(values, 'amount', 0.7)
      x += u * 0.08
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-slam') {
      const amount = numParam(values, 'amount', 0.9)
      y -= (1 - backT + leave) * 0.85 * amount
      scale *= 1.1 - backT * 0.1
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-hinge') {
      rotate += u * numParam(values, 'amount', 68)
      x += u * 0.14
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-skew') {
      rotate += u * numParam(values, 'amount', 14)
      sx *= 0.74 + inT * 0.26
      x += u * 0.1
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-spinonce') {
      rotate += u * 360 * numParam(values, 'amount', 1)
      scale *= 0.7 + inT * 0.3
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-push') {
      scale *= 1 - numParam(values, 'amount', 0.22) * u
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-pull') {
      scale *= 1 + numParam(values, 'amount', 0.24) * u
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-newspaper') {
      scale *= 0.22 + backT * 0.78
      rotate += u * numParam(values, 'amount', 18)
      alpha *= appear * phase.outT
    } else if (item.id === 'fx-lightspeed') {
      /**
       * 光速滑入：拉长着从画面外冲进来、落位时收回原宽。原来只挪 0.7 个画宽 ——
       * 拉长 2 倍的画面这时几乎整个还在画面里，看着是「拉伸 + 淡入」，不像滑入。
       * 现在起点按拉长后的宽度算到画面外，开头一小段带一点淡入（拖影感），出场原路冲出去。
       */
      const dir = strParam(values, 'dir', 'left') === 'right' ? 1 : -1
      sx *= 1 + u * 1.15
      slides.push({ dx: dir, dy: 0, u })
      alpha *= Math.min(1, phase.inLinear * 3)
    } else if (item.id === 'fx-sway') {
      rotate += Math.sin(time * speed * Math.PI * 2) * numParam(values, 'amount', 5) * env
    } else if (item.id === 'fx-wobble') {
      rotate += Math.sin(time * speed * Math.PI * 2) * numParam(values, 'amount', 7) * env
      sx *= 1 + Math.sin(time * speed * Math.PI * 1.8) * 0.04 * env
    } else if (item.id === 'fx-pendulum') {
      rotate += Math.sin(time * speed * Math.PI * 2) * numParam(values, 'amount', 12) * env
    } else if (item.id === 'fx-heartbeat') {
      scale *= 1 + Math.max(0, Math.sin(time * speed * Math.PI * 4)) ** 6 * numParam(values, 'amount', 0.07) * env
    } else if (item.id === 'fx-drift') {
      const amount = numParam(values, 'amount', 0.04) * env
      x += Math.sin(time * speed * Math.PI * 2) * amount
      y += Math.cos(time * speed * Math.PI * 1.6) * amount * 0.8
    } else if (item.id === 'fx-pan') {
      /**
       * 横移：放大后在画框里左右移。平移幅度必须被放大留出的余量盖住（每侧余量 = (放大 - 1) / 2），
       * 原来固定放大 8% 只留得出 ±4%，默认幅度 8% 一移就露黑边；幅度也按绘制框宽度折算（素材没铺满画布时）。
       */
      const amount = numParam(values, 'amount', 0.08)
      const dir = strParam(values, 'dir', 'left') === 'right' ? 1 : -1
      x += Math.sin(phase.span01 * Math.PI * 2 * speed) * amount * dir * env * boxW
      scale *= 1 + (2 * amount + 0.01) * env
    } else if (item.id === 'fx-bob') {
      y += Math.sin(time * speed * Math.PI * 2) * numParam(values, 'amount', 0.035) * env
    } else if (item.id === 'fx-orbit') {
      // 半径跟着包络长出来：原来第一帧就偏出去一个半径（cos(0) = 1），效果条一开始画面就跳一下
      const amount = numParam(values, 'amount', 0.04) * env
      x += Math.cos(time * speed * Math.PI * 2) * amount
      y += Math.sin(time * speed * Math.PI * 2) * amount * 0.75
      rotate += time * speed * 20
      alpha *= phase.outT
    } else if (item.id === 'fx-glitchmove') {
      const amount = numParam(values, 'amount', 10) * env
      x += (Math.sin(time * speed * 51) * amount) / 1920
      y += (Math.cos(time * speed * 39) * amount * 0.6) / 1080
      sx *= 1 + Math.sin(time * speed * 23) * 0.03 * env
    } else if (
      item.id === 'fx-wipe' ||
      item.id === 'fx-iris' ||
      item.id === 'fx-clock' ||
      item.id === 'fx-barn' ||
      item.id === 'fx-diagwipe' ||
      item.id === 'fx-motionblinds'
    ) {
      alpha *= phase.outT
    } else {
      const cinema = foldCinemaTransform(item)
      // 淡入 / 展示 / 淡出：运动幅度按强度缩放（没设就是 1，见 fadeStrength）
      const k = fadeStrength(item)
      if (cinema) {
        x += cinema.x * k
        y += cinema.y * k
        scale *= 1 + (cinema.scale - 1) * k
        rotate += cinema.rotate * k
        sx *= 1 + (cinema.sx - 1) * k
        sy *= 1 + (cinema.sy - 1) * k
        /**
         * cinema 变换类**一律不叠整层淡出**。
         *
         * 这里原来是 `if (id !== 'fx-crashzoom' && id !== 'fx-focuspunch') alpha *= phase.outT`，
         * 排除名单只有两个 —— 而当时写下的理由（「出场是缩回原样，再叠一层淡出
         * 就变成又缩又淡」）对 `foldCinemaTransform` 覆盖的**全部 14 个**都成立：
         * 冲击变焦 / 缓推 / 冲击退 / 呼吸缩放 / 焦点冲击 / 摄像机抖 / 落地震 /
         * 甩镜 / 倾斜摇摆 / 手持微抖 / 节拍推进 / 时间冻结 / 老电视 / 故障闪切，
         * 没有一个的语义是「到末尾把画面淡掉」，它们都只是「镜头怎么动」。
         *
         * 不排除的后果：`time` 走到 `duration` 时 `outT=0`，整层 alpha 归零，
         * 画面连素材一起消失（故障闪切 / 时间冻结 / 老电视抖动三个就是这么来的，
         * 见 tmp-audit/thumb.report.txt）。
         */
      } else {
        const viral = foldViralTransform(item)
        if (viral) {
          x += viral.x * k
          y += viral.y * k
          scale *= 1 + (viral.scale - 1) * k
          rotate += viral.rotate * k
          /**
           * 运镜类（卡点冲击 / 卡点缩放 / 手持晃 / 运镜抖动 / 动态推进 / 轻推近 / 快推回）
           * 同样**不叠整层淡出**，理由和上面 cinema 分支对 crashzoom / focuspunch 的处理一致：
           * 它们的收尾是「运动回到原样」，再乘一层 outT 就变成又缩又淡，
           * 而 `time` 走到 `duration` 时 outT=0，画面直接消失。
           */
        }
        /**
         * ## 这里原来有一条 viral 类的兜底：`alpha *= phase.outT`
         *
         * 已删除。它的后果是**片段末尾整个画面（连素材一起）淡成透明**：
         * `phase.outT` 来自 `timedInOut`，读 `inSec/holdSec/outSec`
         * （`numParam` 有默认值，所以效果没声明这些参数也照样生效），
         * `time` 走到 `duration` 时归零，于是下面那句
         * `dest.globalAlpha = … * xf.alpha * …` 直接变成 0，主画面画不上去。
         *
         * 拿真实帧量过（tmp-audit/thumb.cjs --ids=cat:viral）：
         * **58 个 viral 效果里 48 个**在最后一帧只剩背景色 —— 卡点冲击、手持晃、
         * 运镜抖动、飘雪、下雨、纸感颗粒、底部进度、口播宽银幕、扫光……
         * 没有一个的语义是「到末尾把画面淡掉」。它们各自的收尾本来就由自己的实现负责，
         * 这条兜底不提供任何有意义的收尾，只是把画面抹掉。
         *
         * 症状最明显的地方是效果面板：悬停预览按 0→1 循环播，于是每一轮末尾
         * 画面闪一次全黑；时间线上则是片段最后几帧突然黑掉。
         *
         * 真正需要整层淡出的效果（fx-fadein / fx-fadeout 这类）在上面都有**显式分支**，
         * 不依赖这条兜底。所以要给某个 viral 效果加淡出，请在上面写明确的分支，
         * 不要恢复按 category 的兜底。
         */
      }
    }
  }
  if (slides.length) {
    // 所有效果都折叠完了，按最终的缩放 / 位置 / 旋转算「刚好出画」要走多远，再按各自进度加上去
    const fs = clamp(scale, 0.05, 8)
    const reach = offscreenReach(frame, x, y, fs * clamp(sx, 0.02, 8), fs * clamp(sy, 0.02, 8), rotate)
    for (const slide of slides) {
      if (slide.dx) x += slide.dx * slide.u * (slide.dx < 0 ? reach.left : reach.right)
      if (slide.dy) y += slide.dy * slide.u * (slide.dy < 0 ? reach.up : reach.down)
    }
  }
  return {
    x,
    y,
    scale: clamp(scale, 0.05, 8),
    rotate,
    alpha: clamp(alpha, 0, 1),
    sx: clamp(sx, 0.02, 8),
    sy: clamp(sy, 0.02, 8)
  }
}

function applyAnimMasks(ctx: CanvasRenderingContext2D, box: DrawBox, effects: AppliedEffect[]): void {
  for (const item of effects) {
    const progress = timedInOut(item).inT
    const values = valuesOf(item)
    if (item.id === 'fx-wipe') {
      const dir = strParam(values, 'dir', 'right')
      ctx.save()
      ctx.globalCompositeOperation = 'destination-in'
      ctx.fillStyle = '#fff'
      if (dir === 'right') ctx.fillRect(box.x, box.y, box.w * progress, box.h)
      else if (dir === 'left') ctx.fillRect(box.x + box.w * (1 - progress), box.y, box.w * progress, box.h)
      else if (dir === 'down') ctx.fillRect(box.x, box.y, box.w, box.h * progress)
      else ctx.fillRect(box.x, box.y + box.h * (1 - progress), box.w, box.h * progress)
      ctx.restore()
    } else if (item.id === 'fx-iris') {
      const amount = numParam(values, 'amount', 1)
      ctx.save()
      ctx.globalCompositeOperation = 'destination-in'
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.arc(box.x + box.w / 2, box.y + box.h / 2, Math.hypot(box.w, box.h) * 0.55 * progress * amount, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    } else if (item.id === 'fx-clock') {
      const cx = box.x + box.w / 2
      const cy = box.y + box.h / 2
      ctx.save()
      ctx.globalCompositeOperation = 'destination-in'
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.arc(cx, cy, Math.hypot(box.w, box.h), -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    } else if (item.id === 'fx-barn') {
      const half = (box.w * 0.5) * progress
      ctx.save()
      ctx.globalCompositeOperation = 'destination-in'
      ctx.fillStyle = '#fff'
      ctx.fillRect(box.x + box.w / 2 - half, box.y, half * 2, box.h)
      ctx.restore()
    } else if (item.id === 'fx-diagwipe') {
      ctx.save()
      ctx.globalCompositeOperation = 'destination-in'
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.moveTo(box.x, box.y)
      ctx.lineTo(box.x + box.w * progress * 2, box.y)
      ctx.lineTo(box.x, box.y + box.h * progress * 2)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    } else if (item.id === 'fx-motionblinds') {
      /**
       * 所有叶片拼成**一条路径**、一次 destination-in。
       * 原来每片叶子各填一次 destination-in：第二片就把第一片以外的东西全清掉了（destination-in
       * 会清掉形状以外的整张画布），叠完 8 片什么都不剩 —— 「百叶擦开」从头到尾整段画面都是空的。
       */
      const slats = Math.max(2, Math.round(numParam(values, 'amount', 8)))
      const sh = box.h / slats
      ctx.save()
      ctx.globalCompositeOperation = 'destination-in'
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      for (let i = 0; i < slats; i += 1) {
        ctx.rect(box.x, box.y + i * sh, box.w, sh * progress)
      }
      ctx.fill()
      ctx.restore()
    }
  }
}

function foldMirror(effects: AppliedEffect[]): { h: boolean; v: boolean } {
  let h = false
  let v = false
  for (const item of effects) {
    if (item.id !== 'fx-flipview') continue
    const axis = strParam(valuesOf(item), 'axis', 'h')
    if (axis === 'v') v = !v
    else if (axis === 'both') {
      h = !h
      v = !v
    } else h = !h
  }
  return { h, v }
}

function foldBlur(effects: AppliedEffect[]): number {
  return effects.reduce((sum, item) => {
    if (item.id !== 'fx-blur') return sum
    return sum + numParam(valuesOf(item), 'amount', 4)
  }, 0)
}

/**
 * 「逐像素阶段」效果 —— 由 `applyPixels` 在一次 `getImageData` / `putImageData` 里统一处理。
 *
 * 这个阶段在固定管线里的位置是：`foldMirror` → `drawSource` → `applyReflectMirror` → **这里** →
 * `applyCropOnWork` → 各种遮罩 → … → dest 阶段。
 *
 * 之所以要把清单提成常量而不是内联在 `needsPixelPass` 里：`engine.ts` 的混合管线要靠它
 * 判断「某个效果是不是正好落在逐像素阶段」，从而决定能不能把它切给 GL 跑。
 */
const PIXEL_STAGE_EFFECT_IDS: ReadonlySet<string> = new Set<string>([
  'fx-chroma',
  'fx-screenclean',
  'fx-outline',
  'fx-luma',
  'fx-color',
  'fx-hue',
  'fx-vignette',
  'fx-invert',
  'fx-mosaic',
  'fx-sharpen',
  'fx-colorkey',
  'fx-exposure',
  'fx-brightness',
  'fx-contrast',
  'fx-saturate',
  'fx-grayscale',
  'fx-sepia',
  'fx-posterize',
  'fx-threshold',
  'fx-solarize',
  'fx-duotone',
  'fx-tint',
  'fx-grain',
  'fx-scanline',
  'fx-chromatic',
  'fx-emboss',
  'fx-edges',
  'fx-bleach',
  'fx-night',
  'fx-vibrance',
  'fx-dither',
  'fx-wave',
  'fx-fade-color',
  ...MORE_PIXEL_IDS,
  // 人脸（美颜 / 变形）：逐像素逆向映射 + 磨皮美白，GL 版在 gl/glFace.ts
  ...FACE_IDS
])

/**
 * 这两个效果跑在**逐像素阶段之前**：
 * - `fx-flipview` 由 `foldMirror` 折进 `drawSource` 之前的变换；
 * - `fx-mirror` 由 `applyReflectMirror` 在 `drawSource` 之后、`applyPixels` 之前做反射拼贴。
 *
 * 混合管线一旦把它们留在 Canvas2D 后缀里，就会出现「先调色再镜像」变成「先镜像再调色」
 * 之外更糟的情况 —— 镜像读的是已经被 GL 改过的像素，而原本它读的是未调色的原图。
 * 所以后缀里出现这两个 id 就直接放弃拆分。
 */
const PRE_PIXEL_STAGE_EFFECT_IDS: ReadonlySet<string> = new Set<string>(['fx-flipview', 'fx-mirror'])

/** 这个效果是否正好落在「逐像素阶段」（`applyPixels` 负责的那一段）。 */
export function effectIsPixelStage(id: string): boolean {
  return PIXEL_STAGE_EFFECT_IDS.has(id)
}

/** 这个效果是否跑在「逐像素阶段」之前（镜像折叠 / 反射拼贴）。 */
export function effectRunsBeforePixelStage(id: string): boolean {
  return PRE_PIXEL_STAGE_EFFECT_IDS.has(id)
}

function needsPixelPass(effects: AppliedEffect[]): boolean {
  return effects.some((item) => PIXEL_STAGE_EFFECT_IDS.has(item.id))
}

function foldOpacity(effects: AppliedEffect[]): number {
  return effects.reduce((alpha, item) => {
    if (item.id !== 'fx-opacity') return alpha
    return alpha * numParam(valuesOf(item), 'amount', 0.7)
  }, 1)
}

/**
 * 这些效果在 `blitWithEffects` 的**最后一段**（dest 阶段）才起作用 ——
 * 它们改的不是"这一层画面本身"，而是「这一层怎么合到目标画布上」：
 * 混合模式、整层不透明度、变换、以及画在画面之上的叠加层（黑边、边框、光斑…）。
 *
 * WebGL 快路径只做「像素处理」那一段，dest 阶段完全不经过它。所以一旦这些 id
 * 被加进 `GL_EFFECTS`，GL 与 Canvas2D 两条路径就会画出不同的结果
 * （最典型的是混合模式丢失，画面从 screen/multiply 变回普通叠加）。
 *
 * 当前 `GL_EFFECTS` 里确实一个都没有，所以 `canHandle` 天然会回退到 Canvas2D。
 * 但那是**隐式**的依赖 —— 以后谁往 GL 表里加一个 `fx-blend` 就会静默出错。
 * 这里把它显式化：`effectUsesDestStage` 命中的效果一律不走 GL。
 *
 * 新增 dest 阶段效果时，记得把 id 加进来。
 */
const DEST_STAGE_EFFECT_IDS: ReadonlySet<string> = new Set<string>([
  // 合成语义类：改混合模式 / 整层透明度 / 整层变换
  'fx-blend',
  'fx-opacity',
  'fx-transform',
  // 画在画面之上的叠加层
  'fx-letterbox',
  ...MORE_DEST_IDS,
  ...GLARE_IDS
])

export function effectUsesDestStage(id: string): boolean {
  return DEST_STAGE_EFFECT_IDS.has(id)
}

/**
 * 把画面剪影染成单色（投影 / 发光 / 描边三个效果共用）。
 *
 * 用复用画布：这个函数在 `paintLayerStyles` 里**逐帧逐效果**被调，描边那一路还会拿结果
 * 连画 8 次。以前每次调用都开一张等大画布，同一帧里叠了发光 + 描边就是两张。
 * 两个效果的颜色可能不同，所以按用途分了两个 slot；同一帧同一个 slot 只被一个效果用。
 */
function tintedSilhouette(work: HTMLCanvasElement, color: string, slot: string): HTMLCanvasElement {
  const scratch = scratchCanvas(slot, work.width, work.height)
  if (!scratch) return work
  scratch.ctx.drawImage(work, 0, 0)
  scratch.ctx.globalCompositeOperation = 'source-in'
  scratch.ctx.fillStyle = color
  scratch.ctx.fillRect(0, 0, scratch.canvas.width, scratch.canvas.height)
  return scratch.canvas
}

function destAnchor(box: DrawBox): { ox: number; oy: number } {
  return { ox: -(box.x + box.w / 2), oy: -(box.y + box.h / 2) }
}

/**
 * 把这一层的变换（foldTransform 的结果）按合成时同样的锚点直接画进 work：
 * 书本开场要的是「画面在书页上推拉 / 淡入」，书本身不动（见 blitWithEffectsInner 里的 book）。
 * 单位变换时什么都不做。
 */
function bakeLayerTransform(
  work: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  box: DrawBox,
  xf: ReturnType<typeof foldTransform>
): void {
  const sx = xf.scale * xf.sx
  const sy = xf.scale * xf.sy
  const identity = xf.x === 0 && xf.y === 0 && xf.rotate === 0 && sx === 1 && sy === 1 && xf.alpha >= 0.999
  if (identity) return
  const snap = snapshotWork('book-layer-xf', work)
  if (!snap) return
  const anchor = destAnchor(box)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, work.width, work.height)
  ctx.globalAlpha = clamp(xf.alpha, 0, 1)
  ctx.translate(box.x + box.w / 2 + xf.x * work.width, box.y + box.h / 2 + xf.y * work.height)
  ctx.rotate((xf.rotate * Math.PI) / 180)
  ctx.scale(sx, sy)
  ctx.drawImage(snap, anchor.ox, anchor.oy)
  ctx.restore()
}

function paintLayerStyles(
  dest: CanvasRenderingContext2D,
  work: HTMLCanvasElement,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const { ox, oy } = destAnchor(box)
  const minSide = Math.min(box.w, box.h)
  for (const item of effects) {
    const values = valuesOf(item)
    if (item.id === 'fx-shadow') {
      /**
       * 模糊半径与偏移都按画幅归一。
       *
       * 原来三个都是目标画布的**绝对像素**：480×270 预览上调好的投影，到 1920×1080
       * 导出时相对偏移和虚化只有 1/4，看起来像换了一个效果。和发光族的 `size` 是
       * 同一类问题，一起收口到 glowCore 的换算里。
       */
      dest.save()
      dest.shadowColor = rgba(strParam(values, 'color', '#000000'), numParam(values, 'opacity', 0.55))
      dest.shadowBlur = glowSizePx(numParam(values, 'blur', 12), minSide)
      dest.shadowOffsetX = glowOffsetPx(numParam(values, 'x', 8), minSide)
      dest.shadowOffsetY = glowOffsetPx(numParam(values, 'y', 10), minSide)
      dest.drawImage(work, ox, oy)
      dest.restore()
    } else if (item.id === 'fx-glow') {
      /**
       * 外发光：从剪影边缘往外溢的一圈光。
       *
       * 这一半只对**有透明区**的层有意义（抠像后的人物、遮罩后的画面、缩小了的画中画）。
       * 满屏不透明素材上它必然被主画面完全盖住 —— 那不是 bug，是「外发光」的定义。
       * 能在满屏素材上看见的那一半在 {@link paintLayerGlowOver}。
       */
      const tint = tintedSilhouette(work, strParam(values, 'color', '#60a5fa'), 'tint-glow')
      dest.save()
      dest.globalAlpha *= numParam(values, 'opacity', 0.7)
      dest.shadowColor = strParam(values, 'color', '#60a5fa')
      dest.shadowBlur = glowSizePx(numParam(values, 'size', 16), Math.min(box.w, box.h))
      dest.shadowOffsetX = 0
      dest.shadowOffsetY = 0
      dest.drawImage(tint, ox, oy)
      dest.drawImage(tint, ox, oy)
      dest.restore()
    } else if (item.id === 'fx-stroke') {
      // 同投影：描边宽度原来是绝对像素，预览与成片的相对粗细差好几倍
      const width = Math.max(1, glowSizePx(numParam(values, 'width', 4), minSide))
      const tint = tintedSilhouette(work, strParam(values, 'color', '#ffffff'), 'tint-stroke')
      const dirs = [
        [width, 0],
        [-width, 0],
        [0, width],
        [0, -width],
        [width, width],
        [width, -width],
        [-width, width],
        [-width, -width]
      ]
      for (const [dx, dy] of dirs) dest.drawImage(tint, ox + dx, oy + dy)
    }
  }
}

/**
 * 「发光」在主画面**之上**的那一半。
 *
 * `paintLayerStyles` 里的外发光只画在剪影外侧，满屏不透明素材上一点都看不见
 * （真实帧上量到的亮度增益是 0，见 tmp-audit/glow.cjs）。但用户把「发光」拖到
 * 一整条口播素材上时，期望的显然是「画面亮部发光」。
 *
 * 所以拆成两半：外侧那一圈留在原位（对抠像 / 遮罩 / 画中画有效），这里再补一层
 * 按亮度阈值提取的辉光，用 `screen` 叠在画面之上。两半共用同一个 color / size /
 * opacity，语义上是一个效果。
 *
 * 投影（fx-shadow）和描边（fx-stroke）**不做这个处理**：它们的定义就是「在主体外侧」，
 * 满屏素材上无效是物理必然，硬塞一层到画面上只会变成脏兮兮的暗边。改成在这种情况下
 * 留一条日志，用户至少知道为什么没反应。
 */
function paintLayerGlowOver(
  dest: CanvasRenderingContext2D,
  work: HTMLCanvasElement,
  box: DrawBox,
  effects: AppliedEffect[]
): void {
  const minSide = Math.min(box.w, box.h)
  // 坐标原点此刻在绘制框中心（见 destAnchor 的用法），画等大贴图必须用这个矩形
  const rect: DrawBox = { x: -box.w / 2, y: -box.h / 2, w: box.w, h: box.h }
  for (const item of effects) {
    if (item.id === 'fx-glow') {
      const values = valuesOf(item)
      paintGlow(dest, work, box, rect, {
        threshold: numParam(values, 'threshold', 0.58),
        localness: 0,
        tint: tintMultipliers(strParam(values, 'color', '#60a5fa')),
        slot: 'layer-glow',
        sizePx: glowSizePx(numParam(values, 'size', 16), minSide),
        amount: numParam(values, 'opacity', 0.7),
        blend: 'screen'
      })
    } else if (item.id === 'fx-shadow' || item.id === 'fx-stroke') {
      warnIfOpaque(item.id, work, box)
    }
  }
}

/**
 * 投影 / 描边被用在满屏不透明素材上时留一条日志。
 *
 * 只探 5 个点（四角 + 中心），并且**每个 id 只探一次** —— 这是逐帧调的路径，
 * 哪怕一次 getImageData 都不该每帧做。
 */
const OPAQUE_PROBED = new Set<string>()

function warnIfOpaque(id: string, work: HTMLCanvasElement, box: DrawBox): void {
  if (OPAQUE_PROBED.has(id)) return
  OPAQUE_PROBED.add(id)
  const ctx = work.getContext('2d', { willReadFrequently: true })
  if (!ctx) return
  const xs = [box.x + 1, box.x + box.w / 2, box.x + box.w - 2]
  const ys = [box.y + 1, box.y + box.h / 2, box.y + box.h - 2]
  const points: Array<[number, number]> = [
    [xs[0], ys[0]],
    [xs[2], ys[0]],
    [xs[1], ys[1]],
    [xs[0], ys[2]],
    [xs[2], ys[2]]
  ]
  try {
    const allOpaque = points.every(([x, y]) => {
      const px = ctx.getImageData(Math.max(0, Math.round(x)), Math.max(0, Math.round(y)), 1, 1).data
      return px[3] > 250
    })
    if (allOpaque) {
      previewLog.warnOnce(`layer-style-opaque:${id}`, 'effects', `「${id}」画在主体外侧，这一层没有透明区，看不到效果`, {
        原因: '投影 / 描边是沿剪影外缘绘制的，满屏不透明画面会把它整个盖住',
        怎么用: '先抠像（fx-auto-matte）、加遮罩，或把画面缩小成画中画',
        想要整片发光: '用「发光」fx-glow 或「高光辉光」fx-hl-bloom'
      })
    }
  } catch {
    // 跨源画布会让 getImageData 抛安全错误。这只是一条诊断，静默即可
  }
}

function applyLetterbox(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  effects: AppliedEffect[]
): void {
  for (const item of effects) {
    if (item.id !== 'fx-letterbox') continue
    const values = valuesOf(item)
    const ratio = Math.max(0.2, numParam(values, 'ratio', 2.35))
    dest.save()
    dest.setTransform(1, 0, 0, 1, 0, 0)
    dest.globalAlpha = 1
    dest.globalCompositeOperation = 'source-over'
    dest.filter = 'none'
    dest.fillStyle = strParam(values, 'color', '#000000')
    const frame = width / Math.max(1, height)
    if (frame > ratio) {
      const w = height * ratio
      const x = (width - w) / 2
      dest.fillRect(0, 0, x, height)
      dest.fillRect(x + w, 0, width - x - w, height)
    } else {
      const h = width / ratio
      const y = (height - h) / 2
      dest.fillRect(0, 0, width, y)
      dest.fillRect(0, y + h, width, height - y - h)
    }
    dest.restore()
  }
}

/**
 * 只决定「这一层摆在哪、多透明、怎么混合」的效果：变换、整层不透明度、混合模式，
 * 以及**全部作用都在 foldTransform 里**的动画类（位移 / 缩放 / 旋转 / 整层透明度）。
 *
 * 一串效果全是这些时，不需要 work 中间画布（见 blitDirect）。
 * 往这里加 id 之前确认：它在 blitWithEffectsInner 的其它阶段（逐像素、遮罩、版式、dest 叠加层、
 * applyAnimMasks…）里一处都不出现。擦除进入 / 圆形展开这类带遮罩的入场就不能加。
 */
const DIRECT_BLIT_EFFECT_IDS: ReadonlySet<string> = new Set<string>([
  'fx-transform',
  // 跟脸构图：只改整层变换（推近 / 铺满），直绘时放大后的画面直接从原帧取样，不糊
  'fx-tk-framing',
  'fx-tk-reframe',
  // 软件教程镜头：推近后录屏直接从原帧取样，界面上的字不糊
  'fx-eb6-tutcam',
  // 故事镜头：插画放大后直接从原图取样
  'fx-eb7-storycam',
  'fx-opacity',
  'fx-blend',
  'fx-kenburns',
  'fx-pulse',
  'fx-shake',
  'fx-float',
  'fx-spin',
  'fx-slidein',
  'fx-bounce',
  'fx-flicker',
  'fx-zoomin',
  'fx-zoomout',
  'fx-fadein',
  'fx-rotatein',
  'fx-swing',
  'fx-drop',
  'fx-rise',
  'fx-flip',
  'fx-elastic',
  'fx-pop',
  'fx-snap',
  'fx-expand',
  'fx-motionfold',
  'fx-roll',
  'fx-tumble',
  'fx-slam',
  'fx-hinge',
  'fx-skew',
  'fx-spinonce',
  'fx-push',
  'fx-pull',
  'fx-newspaper',
  'fx-lightspeed',
  'fx-sway',
  'fx-wobble',
  'fx-pendulum',
  'fx-heartbeat',
  'fx-drift',
  'fx-pan',
  'fx-bob',
  'fx-orbit',
  'fx-glitchmove'
])

/**
 * 直绘：源画面按这一层的变换直接画进目标，不经过 work 中间画布。
 *
 * 和 blitWithEffectsInner 的最后一段逐项对应（同样的 alpha、混合模式、平移 / 旋转 / 缩放、锚点），
 * 只是把「先画进 work，再把整张 work 贴上来」合成了一步：
 * - work 是开了 willReadFrequently 的软件画布，视频帧 / GL 结果画进去是一次整帧 GPU→CPU 回读，
 *   再贴回目标又是一次整帧上传 —— B-roll「变换填满」、推近、所有入场动画每帧都在付这两趟；
 * - 原来源画面要重采样两次（源 → box，box → 变换后），直绘只采一次，缩放时还更清楚。
 * work 的边界用一个裁剪矩形复刻（只在绘制框伸出画布时才需要）。
 *
 * 只在调用方声明「drawSource 就是一次 drawImage」（singleDraw）时才走：一层里画很多图元的
 * （动效、贴纸）必须先合成整层再统一乘透明度 / 混合，否则叠在一起的部分会被重复混合。
 */
function blitDirect(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  box: DrawBox,
  opacity: number,
  effects: AppliedEffect[],
  drawSource: (ctx: CanvasRenderingContext2D, box: DrawBox) => void
): void {
  const xf = foldTransform(effects, { box, width, height })
  const blend = foldBlend(effects)
  dest.save()
  dest.globalCompositeOperation = blend.mode as GlobalCompositeOperation
  dest.globalAlpha = clamp(opacity * foldOpacity(effects) * xf.alpha * blend.opacity, 0, 1)
  dest.filter = 'none'
  dest.translate(box.x + box.w / 2 + xf.x * width, box.y + box.h / 2 + xf.y * height)
  dest.rotate((xf.rotate * Math.PI) / 180)
  dest.scale(xf.scale * xf.sx, xf.scale * xf.sy)
  const anchor = destAnchor(box)
  dest.translate(anchor.ox, anchor.oy)
  if (box.x < 0 || box.y < 0 || box.x + box.w > width || box.y + box.h > height) {
    dest.beginPath()
    dest.rect(0, 0, width, height)
    dest.clip()
  }
  drawSource(dest, box)
  dest.restore()
}

export function blitWithEffects(
  dest: CanvasRenderingContext2D,
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  opacity: number,
  effects: AppliedEffect[],
  drawSource: (ctx: CanvasRenderingContext2D, box: DrawBox) => void,
  /** 预览专用：为 true 时才画编辑辅助线（网格变形的网格）。导出一律不传。 */
  showGuides = false,
  /**
   * drawSource 只是一次 drawImage、不改画布状态（视频帧 / 图片 / GL 结果 / 预先画好的底板）。
   * 为 true 且效果全是变换 / 动画 / 不透明度类时走直绘（见 blitDirect）。
   */
  singleDraw = false
): void {
  blitDepth += 1
  guideStack.push(showGuides)
  try {
    blitWithArea(dest, work, workCtx, box, opacity, effects, drawSource, singleDraw, 0)
  } finally {
    guideStack.pop()
    blitDepth -= 1
  }
}

/**
 * 滤镜 / 调色的「作用范围 · 强度 · 混合 · 渐入渐出」（fxAreaControls.ts）。
 *
 * 链里有一个用上了这组控制的效果 E：这一层「不加 E」和「加 E（这组控制复位）」各画一遍，
 * 「加 E」那版按混合方式合到「不加 E」上，再按范围遮罩 × 强度 × 渐入渐出混回去。
 * 有好几个就逐个套（最多 3 层，再多的按复位处理 —— 实际很少同一层挂三个以上调了范围的滤镜）。
 * 没有用上的效果（默认）直接走原来那条路，和原来完全一样。
 */
function blitWithArea(
  dest: CanvasRenderingContext2D,
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  opacity: number,
  effects: AppliedEffect[],
  drawSource: (ctx: CanvasRenderingContext2D, box: DrawBox) => void,
  singleDraw: boolean,
  depth: number
): void {
  const index = depth < 3 ? effects.findIndex((item) => effectHasActiveArea(item)) : -1
  if (index < 0) {
    blitFaded(dest, work, workCtx, box, opacity, depth >= 3 ? effects.map(clearArea) : effects, drawSource, singleDraw)
    return
  }
  const target = effects[index]
  const canvas = dest.canvas
  const before = scratchCanvas(`area-before-${depth}`, canvas.width, canvas.height)
  const without = scratchCanvas(`area-without-${depth}`, canvas.width, canvas.height)
  const withFx = scratchCanvas(`area-with-${depth}`, canvas.width, canvas.height)
  const mask = scratchCanvas(`area-mask-${depth}`, canvas.width, canvas.height)
  if (!before || !without || !withFx || !mask) {
    blitFaded(dest, work, workCtx, box, opacity, effects.map(clearArea), drawSource, singleDraw)
    return
  }
  const copy = (from: CanvasImageSource, to: CanvasRenderingContext2D, mode: GlobalCompositeOperation = 'copy'): void => {
    to.save()
    to.setTransform(1, 0, 0, 1, 0, 0)
    to.globalAlpha = 1
    to.globalCompositeOperation = mode
    to.filter = 'none'
    to.drawImage(from, 0, 0)
    to.restore()
  }
  const values = valuesOf(target)
  const duration = clipDurationSec(target)
  const k = areaStrength(values, (target.time ?? 0) + Math.max(0, target.frameSec ?? 0) / 2, duration)
  const rest = effects.filter((_, i) => i !== index)
  copy(canvas, before.ctx)
  blitWithArea(dest, work, workCtx, box, opacity, rest, drawSource, singleDraw, depth + 1)
  if (k <= 0.002) return
  copy(canvas, without.ctx)
  copy(before.canvas, dest)
  const plain = effects.map((item, i) => (i === index ? { ...item, params: withoutAreaControls(item.params) } : item))
  blitWithArea(dest, work, workCtx, box, opacity, plain, drawSource, singleDraw, depth + 1)
  // 「加 E」那一版：按混合方式合到「不加 E」上（正常 = 直接用加了的那版）
  const blend = areaBlendMode(values)
  if (blend === 'source-over') copy(canvas, withFx.ctx)
  else {
    copy(without.canvas, withFx.ctx)
    copy(canvas, withFx.ctx, blend)
  }
  // 范围遮罩：和目标画布同一个变换，范围跟着这一层的落位走
  mask.ctx.save()
  mask.ctx.setTransform(1, 0, 0, 1, 0, 0)
  mask.ctx.clearRect(0, 0, canvas.width, canvas.height)
  mask.ctx.restore()
  mask.ctx.save()
  mask.ctx.setTransform(dest.getTransform())
  paintAreaMask(mask.ctx, box, values, k)
  mask.ctx.restore()
  copy(mask.canvas, withFx.ctx, 'destination-in')
  copy(without.canvas, dest)
  copy(withFx.canvas, dest, 'source-over')
}

function clearArea(item: AppliedEffect): AppliedEffect {
  return AREA_CONTROL_IDS.has(item.id) ? { ...item, params: withoutAreaControls(item.params) } : item
}

/** 原来 blitWithEffects 的主体：热门 / 运镜类的淡入淡出包络 + 一次合成 */
function blitFaded(
  dest: CanvasRenderingContext2D,
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  opacity: number,
  effects: AppliedEffect[],
  drawSource: (ctx: CanvasRenderingContext2D, box: DrawBox) => void,
  singleDraw: boolean
): void {
  {
    /**
     * 热门 / 运镜类的淡入 / 展示 / 淡出（见 fadeStrength）。强度 0 的这一帧当它不在；
     * 强度介于 0~1、又不是「画面怎么动」那种的（压暗、光效、颗粒、闪光、故障…，运动类在 foldTransform
     * 里缩放幅度），把「没有它」和「有它」两版按强度交叉淡化 —— 各自怎么画（混合模式、逐像素、叠加层）都对得上。
     * 没设淡入淡出时（默认）这一段什么都不做，和原来完全一样。
     */
    let list = effects
    let fadeK = 1
    if (effects.some((item) => FADE_ENVELOPE_IDS.has(item.id))) {
      list = []
      for (const item of effects) {
        if (!FADE_ENVELOPE_IDS.has(item.id) || isMotionFade(item)) {
          list.push(item)
          continue
        }
        const k = fadeStrength(item)
        if (k <= 0.002) continue
        list.push(item)
        if (k < 0.998) fadeK = Math.min(fadeK, k)
      }
    }
    if (fadeK < 0.998) blitCrossfade(dest, work, workCtx, box, opacity, list, drawSource, singleDraw, fadeK)
    else blitOnce(dest, work, workCtx, box, opacity, list, drawSource, singleDraw)
  }
}

function blitOnce(
  dest: CanvasRenderingContext2D,
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  opacity: number,
  effects: AppliedEffect[],
  drawSource: (ctx: CanvasRenderingContext2D, box: DrawBox) => void,
  singleDraw: boolean
): void {
  // 色彩分割的最后一拍已经完整恢复原色、收尾动画也走完时，把它从这一帧的链里摘掉。
  // 这样只剩变换的图片重新走直绘，不为一条已无视觉作用的效果多绕一次全画幅离屏取样（高分辨率照片会因此略软）。
  const active = effects.some((item) => item.id === COLOR_SPLIT_ID && colorSplitPassThrough(item, valuesOf(item)))
    ? effects.filter((item) => item.id !== COLOR_SPLIT_ID || !colorSplitPassThrough(item, valuesOf(item)))
    : effects
  if (singleDraw && active.every((item) => DIRECT_BLIT_EFFECT_IDS.has(item.id))) {
    blitDirect(dest, work.width, work.height, box, opacity, active, drawSource)
    previewLog.count('fx.directBlit')
  } else {
    blitWithEffectsInner(dest, work, workCtx, box, opacity, active, drawSource)
  }
}

/**
 * 交叉淡化：先记下目标画布原样，画一版「淡入中的效果都不加」并收起来，还原目标画布后画完整版，
 * 再把收起来的那一版按 (1 - k) 盖回去 = 两版按强度 k 混合。只在淡入 / 淡出那几帧发生。
 * 调用方的裁剪区和变换都保留：拷贝时临时换单位变换，裁剪区本来就限住了这一层能画到的地方。
 */
function blitCrossfade(
  dest: CanvasRenderingContext2D,
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  opacity: number,
  effects: AppliedEffect[],
  drawSource: (ctx: CanvasRenderingContext2D, box: DrawBox) => void,
  singleDraw: boolean,
  k: number
): void {
  const canvas = dest.canvas
  const before = scratchCanvas('fade-before', canvas.width, canvas.height)
  const without = scratchCanvas('fade-without', canvas.width, canvas.height)
  if (!before || !without) {
    blitOnce(dest, work, workCtx, box, opacity, effects, drawSource, singleDraw)
    return
  }
  const copy = (from: CanvasImageSource, to: CanvasRenderingContext2D, alpha = 1, mode: GlobalCompositeOperation = 'copy'): void => {
    to.save()
    to.setTransform(1, 0, 0, 1, 0, 0)
    to.globalAlpha = alpha
    to.globalCompositeOperation = mode
    to.filter = 'none'
    to.drawImage(from, 0, 0)
    to.restore()
  }
  const fading = (item: AppliedEffect): boolean =>
    FADE_ENVELOPE_IDS.has(item.id) && !isMotionFade(item) && fadeStrength(item) < 0.998
  copy(canvas, before.ctx)
  blitOnce(dest, work, workCtx, box, opacity, effects.filter((item) => !fading(item)), drawSource, singleDraw)
  copy(canvas, without.ctx)
  copy(before.canvas, dest)
  blitOnce(dest, work, workCtx, box, opacity, effects, drawSource, singleDraw)
  copy(without.canvas, dest, 1 - clamp(k, 0, 1), 'source-over')
}

/**
 * 「现在这一层该不该画编辑辅助线」。
 *
 * 辅助线（目前只有网格变形的网格）是**编辑器的**东西，不是画面内容。它以前被画进 `work`，
 * 而 `work` 是最终 `drawImage` 到成品上的那张画布 —— 于是导出的成品里也带着那些青色线。
 * 用栈而不是单个变量：复合片段是嵌套 blit，内层结束后要能恢复外层的口径。
 */
const guideStack: boolean[] = []

function guidesOn(): boolean {
  return guideStack.length > 0 ? guideStack[guideStack.length - 1] : false
}

/**
 * 给预览里的编辑层记下「这个效果片段这一帧摆在哪」（fxTrack.fxGeometryOf）：
 * work 画布 → 目标画布的变换 + 源画面在 work 上的落位。编辑层按它把鼠标位置换回源画面坐标。
 * 只记需要的那几个效果（跟踪 / 自定义抠像），缩略图（没有 clipId）不记。
 */
function recordGeometry(dest: CanvasRenderingContext2D, box: DrawBox, effects: AppliedEffect[], map: SrcMap): void {
  let m: DOMMatrix | null = null
  for (const item of effects) {
    if (!item.clipId || !GEOMETRY_FX_IDS.has(item.id)) continue
    if (!m) {
      const anchor = destAnchor(box)
      m = dest.getTransform().translate(anchor.ox, anchor.oy)
    }
    recordFxGeometry(item.clipId, {
      map,
      m: [m.a, m.b, m.c, m.d, m.e, m.f],
      destW: dest.canvas.width,
      destH: dest.canvas.height,
      srcTime: item.srcTime,
      targetClipId: item.targetClipId,
      targetAssetId: item.targetAssetId,
      at: Date.now(),
      epoch: fxGeometryEpoch()
    })
  }
}

function blitWithEffectsInner(
  dest: CanvasRenderingContext2D,
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: DrawBox,
  opacity: number,
  effects: AppliedEffect[],
  drawSource: (ctx: CanvasRenderingContext2D, box: DrawBox) => void
): void {
  const mirror = foldMirror(effects)
  const blur = foldBlur(effects)
  const layerXf = foldTransform(effects, { box, width: work.width, height: work.height })
  /**
   * 书本开场整层换成书的场景：这一层的变换 / 入出场（推拉、平移、旋转、淡入）作用在「印在书页上的那幅画面」上，
   * 不去挪整本书 —— 先烤进 work（见 bakeLayerTransform），合成时按单位变换画。没有书本开场时完全照旧。
   */
  const book = effects.some((item) => BOOK_IDS.has(item.id))
  const xf = book ? { x: 0, y: 0, scale: 1, rotate: 0, alpha: 1, sx: 1, sy: 1 } : layerXf
  workCtx.setTransform(1, 0, 0, 1, 0, 0)
  workCtx.clearRect(0, 0, work.width, work.height)
  workCtx.save()
  if (mirror.h || mirror.v) {
    workCtx.translate(mirror.h ? work.width : 0, mirror.v ? work.height : 0)
    workCtx.scale(mirror.h ? -1 : 1, mirror.v ? -1 : 1)
  }
  const lens = effects.find(effect => effect.id === LAB_LENS.id)
  if (lens) drawLabLens(workCtx, box, lens.progress ?? 0, valuesOf(lens), drawSource, lens.duration || 1)
  else drawSource(workCtx, box)
  workCtx.restore()
  applyReflectMirror(work, workCtx, box, effects)
  if (needsPixelPass(effects)) applyPixels(workCtx, box, effects)
  // 插件着色器：内置逐像素效果之后、裁剪和遮罩之前（见 plugins/pluginStage.ts）
  if (pluginShaderStage && effects.some((item) => isPluginEffectId(item.id))) {
    pluginShaderStage(work, workCtx, box, effects.filter((item) => isPluginEffectId(item.id)), valuesOf)
  }
  applyCropOnWork(workCtx, work.width, work.height, box, effects)
  // 色彩分割卡点：调色之后、各类遮罩之前（遮罩按源画面坐标落位，跟着镜像走）
  if (effects.some((item) => COLOR_SPLIT_IDS.has(item.id))) {
    applyColorSplitWork(work, workCtx, effects, {
      values: valuesOf,
      snapshot: snapshotWork,
      scratch: scratchCanvas,
      map: { box, W: work.width, H: work.height, flipX: mirror.h, flipY: mirror.v }
    })
  }
  if (effects.some((item) => item.id === 'fx-mask')) {
    paintSoftMask(workCtx, work.width, work.height, box, effects)
  }
  if (effects.some((item) => item.id === 'fx-mask-linear' || item.id === 'fx-mask-gradient')) {
    applyGradientMasks(workCtx, work.width, work.height, box, effects)
  }
  if (effects.some((item) => item.id === 'fx-image-mask')) {
    applyImageMasks(workCtx, work.width, work.height, box, effects)
  }
  if (effects.some((item) => item.id === 'fx-mask-beats')) {
    applyMaskBeatsWork(work, workCtx, box, effects)
  }
  if (effects.some((item) => item.id === 'fx-diag-split-in')) {
    applyDiagSplitWork(work, workCtx, box, effects)
  }
  if (effects.some((item) => item.id === 'fx-circle-title')) {
    applyCircleTitleWork(work, workCtx, box, effects)
  }
  if (effects.some((item) => item.id === 'fx-path-motion')) {
    applyPathMotionWork(work, workCtx, box, effects)
  }
  if (effects.some((item) => item.id === 'fx-text-path')) {
    applyTextPathWork(work, workCtx, box, effects)
  }
  if (effects.some((item) => item.id === 'fx-strip-slide')) {
    applyStripSlideWork(work, workCtx, box, effects)
  }
  if (effects.some((item) => item.id === 'fx-page-flip')) {
    applyPageFlipWork(work, workCtx, box, effects)
  }
  if (effects.some((item) => item.id === 'fx-magnifier')) {
    applyMagnifierWork(work, workCtx, box, effects)
  }
  // 源画面归一化 → work 坐标：画面画在 box 里，镜像效果再整张翻（跟踪 / 自定义抠像按它落位）
  const srcMap: SrcMap = { box, W: work.width, H: work.height, flipX: mirror.h, flipY: mirror.v }
  if (effects.some((item) => item.id === 'fx-brush-matte')) {
    applyBrushMatteWork(work, workCtx, box, effects, srcMap)
  }
  if (effects.some((item) => ROTO_MASK_IDS.has(item.id))) {
    applyRotoMaskWork(work, workCtx, effects, { values: valuesOf, map: srcMap, scratch: scratchCanvas })
  }
  if (effects.some((item) => TRACK_IDS.has(item.id))) {
    applyTrackWork(work, workCtx, effects, { values: valuesOf, map: srcMap, guides: guidesOn() })
  }
  if (effects.some((item) => TRACK_PLUS_IDS.has(item.id))) {
    applyTrackPlusWork(work, workCtx, effects, {
      values: valuesOf,
      map: srcMap,
      guides: guidesOn(),
      snapshot: snapshotWork,
      image: (path) => effectImageLookup(path)
    })
  }
  if (effects.some((item) => TRACK_FACE_IDS.has(item.id) && !FRAMING_IDS.has(item.id))) {
    applyTrackFaceWork(work, workCtx, effects, { values: valuesOf, map: srcMap })
  }
  // 抠像入场 / 剪影闪色：排在自定义抠像（fx-brush-matte）和跟踪之后 —— 要的是抠好的剪影；描边 / 发光在后面沿改写后的剪影画
  if (effects.some((item) => MATTE_ENTRY_IDS.has(item.id))) {
    applyMatteEntryWork(work, workCtx, effects, { values: valuesOf, snapshot: snapshotWork, scratch: scratchCanvas })
  }
  if (effects.some((item) => item.id === 'fx-matte-text')) {
    applyMatteTextWork(work, workCtx, box, effects)
  }
  if (effects.some((item) => item.id === 'fx-corner-warp')) {
    applyCornerWarpWork(work, workCtx, box, effects)
  }
  if (effects.some((item) => item.id === 'fx-mesh-warp')) {
    applyMeshWarpWork(work, workCtx, box, effects)
  }
  if (effects.some((item) => item.id === 'fx-text-square')) {
    applyTextSquareWork(work, workCtx, box, effects)
  }
  if (effects.some((item) => item.id === 'fx-text-mask-kinetic')) {
    applyTextKineticMaskWork(work, workCtx, box, effects)
  }
  if (effects.some((item) => item.id === 'fx-text-mask')) {
    applyTextMaskWork(work, workCtx, box, effects)
  }
  if (effects.some((item) => FILM_MASK_IDS.has(item.id))) {
    applyFilmMaskWork(work, workCtx, box, effects, { values: valuesOf, snapshot: snapshotWork, scratch: scratchCanvas })
  }
  if (effects.some((item) => KNOCKOUT_IDS.has(item.id))) {
    applyKnockoutWork(work, workCtx, box, effects, {
      values: valuesOf,
      snapshot: snapshotWork,
      scratch: scratchCanvas,
      image: (path) => effectImageLookup(path)
    })
  }
  if (effects.some((item) => item.id === 'fx-torn-paper')) {
    applyTornPaperWork(work, workCtx, box, effects)
  }
  if (effects.some((item) => ZEN_IDS.has(item.id))) {
    applyZenWork(work, workCtx, box, effects, { values: valuesOf, snapshot: snapshotWork })
  }
  if (effects.some((item) => REEL_IDS.has(item.id))) {
    applyReelWork(work, workCtx, box, effects, { values: valuesOf, snapshot: snapshotWork })
  }
  if (effects.some((item) => LIST_IDS.has(item.id))) {
    applyListWork(work, workCtx, box, effects, { values: valuesOf, snapshot: snapshotWork, image: (path) => effectImageLookup(path) })
  }
  if (effects.some((item) => WG_IDS.has(item.id))) {
    applyWgWork(work, workCtx, box, effects, { values: valuesOf, snapshot: snapshotWork, image: (path) => effectImageLookup(path) })
  }
  if (effects.some((item) => WG_OPEN_IDS.has(item.id))) {
    applyWgOpenWork(work, workCtx, box, effects, { values: valuesOf, snapshot: snapshotWork })
  }
  if (effects.some((item) => WG_PACKA_IDS.has(item.id))) {
    applyWgPackAWork(work, workCtx, box, effects, { values: valuesOf, snapshot: snapshotWork, image: (path) => effectImageLookup(path) })
  }
  if (effects.some((item) => WG_PACKB_IDS.has(item.id))) {
    applyWgPackBWork(work, workCtx, box, effects, { values: valuesOf, snapshot: snapshotWork, image: (path) => effectImageLookup(path) })
  }
  if (effects.some((item) => SY_IDS.has(item.id))) {
    applySyWork(work, workCtx, box, effects, { values: valuesOf, snapshot: snapshotWork })
  }
  if (effects.some((item) => EB1_IDS.has(item.id))) {
    applyEb1Work(work, workCtx, box, effects, { values: valuesOf, snapshot: snapshotWork })
  }
  if (effects.some((item) => EB2_IDS.has(item.id) || EB2B_IDS.has(item.id))) {
    applyEb2Work(work, workCtx, box, effects, { values: valuesOf, snapshot: snapshotWork, image: (path) => effectImageLookup(path) }, EB2B_PAINTERS)
  }
  // 人物聚焦 整片版式底板：排在 fx-eb1 / fx-eb2 之后（那些作用在真人画面上，随真人窗一起走），走整片效果的画法表
  if (effects.some((item) => CASE_IDS.has(item.id))) {
    applyEb3Work(work, workCtx, box, effects.filter((item) => CASE_IDS.has(item.id)), { values: valuesOf, snapshot: snapshotWork, image: (path) => effectImageLookup(path) }, CASE_PAINT)
  }
  if (effects.some((item) => EB1_DECK_IDS.has(item.id))) {
    applyEb3Work(work, workCtx, box, effects.filter((item) => EB1_DECK_IDS.has(item.id)), { values: valuesOf, snapshot: snapshotWork, image: (path) => effectImageLookup(path) }, EB1_DECK_PAINTERS)
  }
  // 人像排版 整片版式底板：同上，排在 fx-eb2 之后
  if (effects.some((item) => EB2_DECK_IDS.has(item.id))) {
    applyEb3Work(work, workCtx, box, effects.filter((item) => EB2_DECK_IDS.has(item.id)), { values: valuesOf, snapshot: snapshotWork, image: (path) => effectImageLookup(path) }, EB2_DECK_PAINTERS)
  }
  if (effects.some((item) => PUSH_EFFECT_IDS.has(item.id) || TRACK_SOFT_IDS.has(item.id) || EB3_IDS.has(item.id) || EB3S1_IDS.has(item.id) || EB3S1_ZONE_IDS.has(item.id) || EB3S2_IDS.has(item.id) || EB3S3_IDS.has(item.id) || EB3S4_IDS.has(item.id) || EB3S5_IDS.has(item.id) || EB3S6_IDS.has(item.id) || EB3SRC_IDS.has(item.id) || EB3S7_IDS.has(item.id) || EB3S6B_IDS.has(item.id) || EB3S7B_IDS.has(item.id) || EB3S8_IDS.has(item.id) || EB3S9_IDS.has(item.id) || EB3B_IDS.has(item.id) || EB3C_IDS.has(item.id) || EB3D_IDS.has(item.id) || EB3E_IDS.has(item.id) || EB3F_IDS.has(item.id) || EB3G_IDS.has(item.id) || EB3H_IDS.has(item.id) || EB3S11_IDS.has(item.id) || EB3I_IDS.has(item.id) || EB3CITY_IDS.has(item.id) || EB3J_IDS.has(item.id) || EB3K_IDS.has(item.id) || EB3L_IDS.has(item.id) || EB3M_IDS.has(item.id) || EB3N_IDS.has(item.id) || EB3O_IDS.has(item.id) || EB3P_IDS.has(item.id) || EB3Q_IDS.has(item.id) || EB3R_IDS.has(item.id) || EB3CAUTION_IDS.has(item.id) || EB3POP_IDS.has(item.id) || EB3HT_IDS.has(item.id) || EB3BOX_IDS.has(item.id) || EB3SW_IDS.has(item.id) || EB3TIDE_IDS.has(item.id) || EB3DRAFT_IDS.has(item.id) || EB3NMETRO_IDS.has(item.id) || EB3NTUN_IDS.has(item.id) || EB3NLIST_IDS.has(item.id) || EB3NXER_IDS.has(item.id) || EB3NWAVE_IDS.has(item.id) || EB3NSLICE_IDS.has(item.id) || EB3NTICK_IDS.has(item.id) || EB3NSLASH_IDS.has(item.id) || EB3NWHEEL_IDS.has(item.id) || EB3S_IDS.has(item.id) || EB3T_IDS.has(item.id) || EB3SKETCH_IDS.has(item.id) || EB3DUO_IDS.has(item.id) || EB3CLOUD_IDS.has(item.id) || EB3OIL_IDS.has(item.id) || EB3VINYL_IDS.has(item.id) || EB3CERAMIC_IDS.has(item.id) || EB3ENV_IDS.has(item.id) || EB3PIX_IDS.has(item.id) || EB3STOPMO_IDS.has(item.id) || EB3ENGRAVE_IDS.has(item.id) || EB3CUTMAT_IDS.has(item.id) || EB7SCI_IDS.has(item.id) || EB3FLOATHEAD_IDS.has(item.id) || CLEAN_IDS.has(item.id) || ER1S2_IDS.has(item.id) || ER1S3_IDS.has(item.id) || ER1S4_IDS.has(item.id) || ER2S2_IDS.has(item.id) || FINANCE_EFFECT_IDS.has(item.id) || AI_DEPTH_FX_IDS.has(item.id) || R1_REELS_IDS.has(item.id) || VLOG_IDS.has(item.id) || E10_REF_IDS.has(item.id) || E10_FRAME_IDS.has(item.id) || E10H_IDS.has(item.id) || E2T_IDS.has(item.id) || E11_IDS.has(item.id) || E12_IDS.has(item.id) || EB8_MV_IDS.has(item.id) || GLASS_EFFECT_IDS.has(item.id) || WCARD_EFFECT_IDS.has(item.id) || HAND_EFFECT_IDS.has(item.id) || SK_EFFECT_IDS.has(item.id) || OC_EFFECT_IDS.has(item.id) || PX_EFFECT_IDS.has(item.id) || BOARD_EFFECT_IDS.has(item.id) || EB4FISH_IDS.has(item.id) || EB5FRENZY_IDS.has(item.id) || EB5FILTER_IDS.has(item.id) || EB5BEAT_IDS.has(item.id) || EB6COMPARE_IDS.has(item.id) || EB6REEL_IDS.has(item.id) || REELS2_IDS.has(item.id) || REELS3_IDS.has(item.id) || EB6PROMO_IDS.has(item.id) || EB7_IDS.has(item.id) || EB7M_IDS.has(item.id) || EB7P_IDS.has(item.id) || EB7D_IDS.has(item.id) || EB7K_IDS.has(item.id) || EB7H_IDS.has(item.id) || EB7T_IDS.has(item.id) || E7_DOC_IDS.has(item.id) || E7_REMAKE_IDS.has(item.id))) {
    applyEb3Work(work, workCtx, box, eb3BaseFirst(effects), { values: valuesOf, snapshot: snapshotWork, image: (path) => effectImageLookup(path) }, { ...PUSH_PAINTERS, ...TRACK_SOFT_PAINTERS, ...EB3S1_PAINTERS, ...EB3S1_ZONE_PAINTERS, ...EB3S2_PAINTERS, ...EB3S3_PAINTERS, ...EB3S4_PAINTERS, ...EB3S5_PAINTERS, ...EB3S6_PAINTERS, ...EB3SRC_PAINTERS, ...EB3S7_PAINTERS, ...EB3S6B_PAINTERS, ...EB3S7B_PAINTERS, ...EB3S8_PAINTERS, ...EB3S9_PAINTERS, ...EB3B_PAINTERS, ...EB3C_PAINTERS, ...EB3D_PAINTERS, ...EB3E_PAINTERS, ...EB3F_PAINTERS, ...EB3G_PAINTERS, ...EB3H_PAINTERS, ...EB3S11_PAINTERS, ...EB3I_PAINTERS, ...EB3CITY_PAINTERS, ...EB3J_PAINTERS, ...EB3K_PAINTERS, ...EB3L_PAINTERS, ...EB3M_PAINTERS, ...EB3N_PAINTERS, ...EB3O_PAINTERS, ...EB3P_PAINTERS, ...EB3Q_PAINTERS, ...EB3R_PAINTERS, ...EB3CAUTION_PAINTERS, ...EB3POP_PAINTERS, ...EB3HT_PAINTERS, ...EB3BOX_PAINTERS, ...EB3SW_PAINTERS, ...EB3TIDE_PAINTERS, ...EB3DRAFT_PAINTERS, ...EB3NMETRO_PAINTERS, ...EB3NTUN_PAINTERS, ...EB3NLIST_PAINTERS, ...EB3NXER_PAINTERS, ...EB3NWAVE_PAINTERS, ...EB3NSLICE_PAINTERS, ...EB3NTICK_PAINTERS, ...EB3NSLASH_PAINTERS, ...EB3NWHEEL_PAINTERS, ...EB3S_PAINTERS, ...EB3T_PAINTERS, ...EB3SKETCH_PAINTERS, ...EB3DUO_PAINTERS, ...EB3CLOUD_PAINTERS, ...EB3OIL_PAINTERS, ...EB3VINYL_PAINTERS, ...EB3CERAMIC_PAINTERS, ...EB3ENV_PAINTERS, ...EB3PIX_PAINTERS, ...EB3STOPMO_PAINTERS, ...EB3ENGRAVE_PAINTERS, ...EB3CUTMAT_PAINTERS, ...EB7SCI_PAINTERS, ...EB3FLOATHEAD_PAINTERS, ...CLEAN_PAINTERS, ...ER1S2_PAINTERS, ...ER1S3_PAINTERS, ...ER1S4_PAINTERS, ...ER2S2_PAINTERS, ...BOARD_PAINTERS, ...FINANCE_PAINTERS, ...GLASS_PAINTERS, ...AI_DEPTH_PAINTERS, ...R1_REELS_PAINTERS, ...VLOG_PAINTERS, ...E10_REF_PAINTERS, ...E10_FRAME_PAINTERS, ...E10H_PAINTERS, ...E2T_PAINTERS, ...E11_PAINTERS, ...E12_PAINTERS, ...EB8_MV_PAINTERS, ...WCARD_PAINTERS, ...HAND_PAINTERS, ...SK_PAINTERS, ...OC_PAINTERS, ...PX_PAINTERS, ...EB4FISH_PAINTERS, ...EB5FRENZY_PAINTERS, ...EB5FILTER_PAINTERS, ...EB5BEAT_PAINTERS, ...EB6COMPARE_PAINTERS, ...EB6REEL_PAINTERS, ...REELS2_PAINTERS, ...REELS3_PAINTERS, ...EB6PROMO_PAINTERS, ...EB7_PAINTERS, ...EB7M_PAINTERS, ...EB7P_PAINTERS, ...EB7D_PAINTERS, ...EB7K_PAINTERS, ...EB7H_PAINTERS, ...EB7T_PAINTERS, ...E7_DOC_PAINTERS, ...E7_REMAKE_PAINTERS })
    // 风格 3：舞台收着的人还没画（这一层没有身前层元件）就在这里补上
    endEb3s3Layer(workCtx)
    // 风格 5：舞台这一帧记下的镜头 / 图层位置清掉（下一层 / 下一帧重新记）
    endEb3s5Layer()
    // 风格 8：舞台这一帧记下的格子清掉
    endEb3s8Layer()
  }
  // 三维动效 风格21「AI 剪辑大测评」整片舞台：整帧重画（WebGL2），素材位里的录屏 / 成片从时间线收进来
  if (effects.some((item) => EB7A_IDS.has(item.id))) {
    applyEb3Work(work, workCtx, box, effects.filter((item) => EB7A_IDS.has(item.id)), { values: valuesOf, snapshot: snapshotWork, image: (path) => effectImageLookup(path) }, EB7A_PAINTERS)
  }
  // 书本开场排在 work 阶段最后：前面的调色 / 遮罩 / 包装都已经作用在片段画面上，整张当纹理印进书页
  if (book) {
    bakeLayerTransform(work, workCtx, box, layerXf)
    applyBookWork(work, workCtx, box, effects, { values: valuesOf, snapshot: snapshotWork })
  }
  // 遮罩外填充：擦除后的透明区补色（用 destination-over，只画在透明处，不影响素材）
  {
    const maskBg = foldMaskBackground(effects)
    if (maskBg) {
      workCtx.save()
      workCtx.setTransform(1, 0, 0, 1, 0, 0)
      workCtx.globalCompositeOperation = 'destination-over'
      workCtx.globalAlpha = maskBg.opacity
      workCtx.fillStyle = maskBg.color
      workCtx.fillRect(0, 0, work.width, work.height)
      workCtx.restore()
    }
  }
  applyAnimMasks(workCtx, box, effects)
  distortViralWork(work, workCtx, box, effects)
  dest.save()
  const blend = foldBlend(effects)
  dest.globalCompositeOperation = blend.mode as GlobalCompositeOperation
  dest.globalAlpha = clamp(opacity * foldOpacity(effects) * xf.alpha * blend.opacity, 0, 1)
  dest.filter = 'none'
  dest.translate(box.x + box.w / 2 + xf.x * work.width, box.y + box.h / 2 + xf.y * work.height)
  dest.rotate((xf.rotate * Math.PI) / 180)
  dest.scale(xf.scale * xf.sx, xf.scale * xf.sy)
  paintLayerStyles(dest, work, box, effects)
  applyMoreDest(dest, work, box, effects)
  applyViralDest(dest, work, box, effects)
  applyCinemaDest(dest, work, box, effects)
  dest.filter = blur > 0 ? `blur(${blur}px)` : 'none'
  recordGeometry(dest, box, effects, srcMap)
  if (!viralHidesMain(effects)) dest.drawImage(work, destAnchor(box).ox, destAnchor(box).oy)
  dest.filter = 'none'
  /**
   * 主画面之上的光效。
   *
   * 这一段是新加的阶段，专门收「发光」类。它们原来都画在 `dest.drawImage(work)`
   * **之前**，而满屏不透明素材会把之前画的一切完全覆盖 —— 拿真实帧量过，
   * fx-glow / fx-bloom / fx-dream / fx-anamorphic / fx-godrays / fx-softglow /
   * fx-neonedge 七个的亮度增益全是 0（tmp-audit/glow.cjs）。
   *
   * 位置选在 `dest.restore()` **之内**是刻意的：光晕要跟着 `fx-transform` 的
   * 缩放旋转一起走（它是这一层画面的一部分）。而 letterbox / 画框 / 望远镜那些
   * 是「观看者的器械」，固定在画框上，所以留在 restore 之外。
   */
  paintLayerGlowOver(dest, work, box, effects)
  applyMoreOver(dest, work, box, effects)
  applyViralOver(dest, work, box, effects)
  applyCinemaOver(dest, work, box, effects)
  dest.restore()
  applyLetterbox(dest, work.width, work.height, effects)
  applyMoreOverlay(dest, work, box, effects)
  applyViralOverlay(dest, work, box, effects)
  applyCinemaOverlay(dest, box, effects)
  applyGlareOverlay(dest, work, box, effects)
}

export function paintEffectThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): void {
  if (
    paintSplitThumb(ctx, id, width, height) ||
    paintZenThumb(ctx, id, width, height) ||
    paintReelThumb(ctx, id, width, height) ||
    paintListThumb(ctx, id, width, height) ||
    paintWgThumb(ctx, id, width, height) ||
    paintWgOpenThumb(ctx, id, width, height) ||
    paintWgPackAThumb(ctx, id, width, height) ||
    paintWgPackBThumb(ctx, id, width, height) ||
    paintSyThumb(ctx, id, width, height) ||
    paintEb1Thumb(ctx, id, width, height) ||
    paintEb1DeckThumb(ctx, id, width, height) ||
    paintEb2Thumb(ctx, id, width, height) ||
    paintEb2bThumb(ctx, id, width, height) ||
    paintEb2DeckThumb(ctx, id, width, height) ||
    paintEb3Thumb(ctx, id, width, height) ||
    paintEb3s1Thumb(ctx, id, width, height) ||
    paintEb3s2Thumb(ctx, id, width, height) ||
    paintEb3s3Thumb(ctx, id, width, height) ||
    paintEb3s4Thumb(ctx, id, width, height) ||
    paintEb3s5Thumb(ctx, id, width, height) ||
    paintEb3s6Thumb(ctx, id, width, height) ||
    paintEb3SrcThumb(ctx, id, width, height) ||
    paintEb3s7Thumb(ctx, id, width, height) ||
    paintEb3s6bThumb(ctx, id, width, height) ||
    paintEb3s7bThumb(ctx, id, width, height) ||
    paintEb3s8Thumb(ctx, id, width, height) ||
    paintEb3s9Thumb(ctx, id, width, height) ||
    paintEb3bThumb(ctx, id, width, height) ||
    paintEb3cThumb(ctx, id, width, height) ||
    paintEb3dThumb(ctx, id, width, height) ||
    paintEb3eThumb(ctx, id, width, height) ||
    paintEb3fThumb(ctx, id, width, height) ||
    paintEb3gThumb(ctx, id, width, height) ||
    paintEb3hThumb(ctx, id, width, height) ||
    paintEb3s11Thumb(ctx, id, width, height) ||
    paintEb3iThumb(ctx, id, width, height) ||
    paintEb3CityThumb(ctx, id, width, height) ||
    paintEb3jThumb(ctx, id, width, height) ||
    paintEb3kThumb(ctx, id, width, height) ||
    paintEb3lThumb(ctx, id, width, height) ||
    paintEb3mThumb(ctx, id, width, height) ||
    paintEb3nThumb(ctx, id, width, height) ||
    paintEb3oThumb(ctx, id, width, height) ||
    paintEb3pThumb(ctx, id, width, height) ||
    paintEb3qThumb(ctx, id, width, height) ||
    paintEb3rThumb(ctx, id, width, height) ||
    paintEb3CautionThumb(ctx, id, width, height) ||
    paintEb3PopThumb(ctx, id, width, height) ||
    paintEb3HtThumb(ctx, id, width, height) ||
    paintEb3BoxThumb(ctx, id, width, height) ||
    paintEb3SwThumb(ctx, id, width, height) ||
    paintEb3TideThumb(ctx, id, width, height) ||
    paintEb3DraftThumb(ctx, id, width, height) ||
    paintEb3NordMetroThumb(ctx, id, width, height) ||
    paintEb3NordTunnelThumb(ctx, id, width, height) ||
    paintEb3NordListThumb(ctx, id, width, height) ||
    paintEb3NordXeroxThumb(ctx, id, width, height) ||
    paintEb3NordWaveThumb(ctx, id, width, height) ||
    paintEb3NordSliceThumb(ctx, id, width, height) ||
    paintEb3NordTickerThumb(ctx, id, width, height) ||
    paintEb3NordSlashThumb(ctx, id, width, height) ||
    paintEb3NordWheelThumb(ctx, id, width, height) ||
    paintEb3sThumb(ctx, id, width, height) ||
    paintEb3tThumb(ctx, id, width, height) ||
    paintEb3SketchThumb(ctx, id, width, height) ||
    paintEb3DuoThumb(ctx, id, width, height) ||
    paintEb3CloudThumb(ctx, id, width, height) ||
    paintEb3OilThumb(ctx, id, width, height) ||
    paintEb3VinylThumb(ctx, id, width, height) ||
    paintEb3CeramicThumb(ctx, id, width, height) ||
    paintEb3EnvelopeThumb(ctx, id, width, height) ||
    paintEb3PixmapThumb(ctx, id, width, height) ||
    paintEb3StopmoThumb(ctx, id, width, height) ||
    paintEb3EngraveThumb(ctx, id, width, height) ||
    paintEb3CutmatThumb(ctx, id, width, height) ||
    paintEb7SciThumb(ctx, id, width, height) ||
    paintEb3FloatheadThumb(ctx, id, width, height) ||
    paintCleanThumb(ctx, id, width, height) ||
    paintEr1s2Thumb(ctx, id, width, height) ||
    paintEr1s3Thumb(ctx, id, width, height) ||
    paintEr1s4Thumb(ctx, id, width, height) ||
    paintEr2s2Thumb(ctx, id, width, height) ||
    paintFinanceThumb(ctx, id, width, height) ||
    paintAiDepthThumb(ctx, id, width, height) ||
    paintR1ReelsThumb(ctx, id, width, height) ||
    paintVlogThumb(ctx, id, width, height) ||
    caseThumb(ctx, id, width, height) ||
    paintE10RefThumb(ctx, id, width, height) || paintE10FrameThumb(ctx, id, width, height) || paintE10HalfThumb(ctx, id, width, height) || paintE2tThumb(ctx, id, width, height) || paintE11Thumb(ctx, id, width, height) || paintE12Thumb(ctx, id, width, height) || paintEb8MvThumb(ctx, id, width, height) ||
    paintGlassThumb(ctx, id, width, height) ||
    paintWcardThumb(ctx, id, width, height) ||
    paintHandThumb(ctx, id, width, height) ||
    paintSketchThumb(ctx, id, width, height) ||
    paintOrangeThumb(ctx, id, width, height) ||
    paintPixelThumb(ctx, id, width, height) ||
    paintPushThumb(ctx, id, width, height) ||
    paintTrackSoftThumb(ctx, id, width, height) ||
    paintBoardThumb(ctx, id, width, height) ||
    paintEb7Thumb(ctx, id, width, height) ||
    paintEb7aThumb(ctx, id, width, height) ||
    paintEb7mThumb(ctx, id, width, height) ||
    paintEb7pThumb(ctx, id, width, height) ||
    paintEb7dThumb(ctx, id, width, height) ||
    paintEb7kThumb(ctx, id, width, height) ||
    paintEb7hThumb(ctx, id, width, height) ||
    paintEb7tThumb(ctx, id, width, height) || paintE7DocThumb(ctx, id, width, height) || paintE7RemakeThumb(ctx, id, width, height) ||
    paintEb6TutThumb(ctx, id, width, height) ||
    paintStoryThumb(ctx, id, width, height) ||
    paintEb4FishThumb(ctx, id, width, height) ||
    paintEb5FrenzyThumb(ctx, id, width, height) ||
    paintEb5FilterThumb(ctx, id, width, height) ||
    paintEb5BeatThumb(ctx, id, width, height) ||
    paintEb6CompareThumb(ctx, id, width, height) ||
    paintEb6ReelThumb(ctx, id, width, height) ||
    paintReels2Thumb(ctx, id, width, height) ||
    paintReels3Thumb(ctx, id, width, height) ||
    paintEb6PromoThumb(ctx, id, width, height) ||
    paintFaceThumb(ctx, id, width, height) ||
    paintBookThumb(ctx, id, width, height) ||
    paintFilmMaskThumb(ctx, id, width, height) ||
    paintKnockoutThumb(ctx, id, width, height) ||
    paintColorSplitThumb(ctx, id, width, height) ||
    paintMatteEntryThumb(ctx, id, width, height) ||
    paintRotoMaskThumb(ctx, id, width, height) ||
    paintTrackFaceThumb(ctx, id, width, height) ||
    paintTrackPlusThumb(ctx, id, width, height) ||
    paintCinemaThumb(ctx, id, width, height) ||
    paintMoreThumb(ctx, id, width, height) ||
    paintViralThumb(ctx, id, width, height) ||
    paintGlareThumb(ctx, id, width, height) ||
    paintTrackThumb(ctx, id, width, height)
  )
    return
  ctx.fillStyle = '#15171c'
  ctx.fillRect(0, 0, width, height)
  const pad = Math.min(width, height) * 0.16
  if (id === 'fx-magnifier') {
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    const cx = width / 2
    const cy = height / 2
    const r = Math.min(width, height) * 0.2
    ctx.fillStyle = '#0f172a'
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
    // 镜片里放大的一小块：用亮色方块示意
    ctx.fillStyle = '#93c5fd'
    ctx.beginPath()
    ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#f8fafc'
    ctx.lineWidth = Math.max(1, height * 0.03)
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.stroke()
    return
  }
  if (id === 'fx-page-flip') {
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    const w = width - pad * 2
    const h = height - pad * 2
    const pageH = h * 0.58
    ctx.fillStyle = '#93c5fd'
    ctx.fillRect(pad, pad, w, pageH)
    ctx.save()
    ctx.globalAlpha = 0.4
    ctx.fillStyle = '#60a5fa'
    ctx.translate(0, (pad + pageH) * 2)
    ctx.scale(1, -1)
    ctx.fillRect(pad, pad, w, pageH * 0.5)
    ctx.restore()
    ctx.globalAlpha = 1
    ctx.strokeStyle = '#f8fafc'
    ctx.lineWidth = Math.max(1, height * 0.03)
    ctx.beginPath()
    ctx.moveTo(pad, pad + pageH)
    ctx.lineTo(pad + w, pad + pageH)
    ctx.stroke()
    const arrow = Math.max(3, height * 0.1)
    ctx.fillStyle = '#f8fafc'
    ctx.beginPath()
    ctx.moveTo(width / 2, pad + h - 1)
    ctx.lineTo(width / 2 - arrow * 0.6, pad + h - arrow * 1.4)
    ctx.lineTo(width / 2 + arrow * 0.6, pad + h - arrow * 1.4)
    ctx.closePath()
    ctx.fill()
    return
  }
  if (id === 'fx-clock') {
    ctx.fillStyle = '#334155'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#facc15'
    ctx.beginPath()
    ctx.moveTo(width / 2, height / 2)
    ctx.arc(width / 2, height / 2, Math.min(width, height) * 0.28, -Math.PI / 2, Math.PI * 0.4)
    ctx.closePath()
    ctx.fill()
    return
  }
  if (id === 'fx-barn') {
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#eab308'
    ctx.fillRect(pad, pad, (width - pad * 2) * 0.28, height - pad * 2)
    ctx.fillRect(width - pad - (width - pad * 2) * 0.28, pad, (width - pad * 2) * 0.28, height - pad * 2)
    return
  }
  if (id === 'fx-diagwipe') {
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#38bdf8'
    ctx.beginPath()
    ctx.moveTo(pad, pad)
    ctx.lineTo(width * 0.72, pad)
    ctx.lineTo(pad, height * 0.72)
    ctx.closePath()
    ctx.fill()
    return
  }
  if (id === 'fx-torn-paper') {
    ctx.fillStyle = '#15171c'
    ctx.fillRect(0, 0, width, height)
    const w = width - pad * 2
    const h = height - pad * 2
    ctx.fillStyle = '#e2e8f0'
    ctx.beginPath()
    ctx.moveTo(pad, pad)
    const teeth = 14
    for (let i = 0; i <= teeth; i += 1) {
      const t = i / teeth
      ctx.lineTo(pad + w * t, pad + (i % 2 === 0 ? 0 : h * 0.05))
    }
    for (let i = 0; i <= teeth; i += 1) {
      const t = i / teeth
      ctx.lineTo(pad + w + (i % 2 === 0 ? 0 : -w * 0.05), pad + h * t)
    }
    for (let i = teeth; i >= 0; i -= 1) {
      const t = i / teeth
      ctx.lineTo(pad + w * t, pad + h + (i % 2 === 0 ? 0 : -h * 0.05))
    }
    for (let i = teeth; i >= 0; i -= 1) {
      const t = i / teeth
      ctx.lineTo(pad + (i % 2 === 0 ? 0 : w * 0.05), pad + h * t)
    }
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#334155'
    ctx.fillRect(pad + w * 0.14, pad + h * 0.14, w * 0.72, h * 0.72)
    return
  }
  if (id === 'fx-text-square') {
    ctx.fillStyle = '#15171c'
    ctx.fillRect(0, 0, width, height)
    const half = Math.min(width, height) * 0.42
    const c = Math.max(10, half)
    const left = width / 2 - c
    const top = height / 2 - c
    const gap = c * 0.08
    const cs = (c * 2 - gap) / 2
    ctx.fillStyle = '#38bdf8'
    for (let r = 0; r < 2; r += 1) {
      for (let k = 0; k < 2; k += 1) {
        addRoundRect(ctx, left + k * (cs + gap), top + r * (cs + gap), cs, cs, cs * 0.2)
        ctx.fill()
      }
    }
    ctx.fillStyle = '#0b1020'
    ctx.font = `800 ${Math.round(cs * 0.6)}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const label = ['口', '播', '专', '精']
    for (let r = 0; r < 2; r += 1) {
      for (let k = 0; k < 2; k += 1) {
        ctx.fillText(label[r * 2 + k], left + k * (cs + gap) + cs / 2, top + r * (cs + gap) + cs / 2)
      }
    }
    return
  }
  if (id === 'fx-text-mask-kinetic') {
    ctx.fillStyle = '#15171c'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#38bdf8'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#0b1020'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const unit = width * 0.22
    const word = '文字'
    const chars = [...word]
    const startX = width / 2 - (chars.length - 1) * unit * 0.55
    chars.forEach((ch, i) => {
      const big = i === 1
      ctx.font = `800 ${Math.round(unit * (big ? 1.5 : 1))}px sans-serif`
      ctx.fillText(ch, startX + i * unit * 1.1, height / 2)
    })
    return
  }
  if (id === 'fx-text-mask') {
    ctx.fillStyle = '#15171c'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#38bdf8'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#0b1020'
    ctx.font = `800 ${Math.round(height * 0.5)}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('10', width / 2, height / 2)
    return
  }
  if (id === 'fx-blend') {
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.globalCompositeOperation = 'multiply'
    ctx.fillStyle = '#38bdf8'
    ctx.beginPath()
    ctx.arc(width * 0.42, height * 0.5, Math.min(width, height) * 0.26, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#f59e0b'
    ctx.beginPath()
    ctx.arc(width * 0.58, height * 0.5, Math.min(width, height) * 0.26, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalCompositeOperation = 'source-over'
    return
  }
  if (id === 'fx-mask-linear') {
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    const g = ctx.createLinearGradient(0, pad, 0, height - pad)
    g.addColorStop(0, 'rgba(56,189,248,0)')
    g.addColorStop(1, 'rgba(56,189,248,0.95)')
    ctx.fillStyle = g
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    return
  }
  if (id === 'fx-mask-gradient') {
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    const g = ctx.createLinearGradient(pad, 0, width - pad, 0)
    g.addColorStop(0, 'rgba(56,189,248,0)')
    g.addColorStop(0.5, 'rgba(56,189,248,0.95)')
    g.addColorStop(1, 'rgba(56,189,248,0)')
    ctx.fillStyle = g
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    return
  }
  if (id === 'fx-diag-split-in') {
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    const w = width - pad * 2
    const h = height - pad * 2
    ctx.fillStyle = '#38bdf8'
    ctx.beginPath()
    ctx.moveTo(pad, pad)
    ctx.lineTo(pad + w, pad)
    ctx.lineTo(pad + w, pad + h)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#f97316'
    ctx.lineWidth = Math.max(1, width * 0.04)
    ctx.beginPath()
    ctx.moveTo(pad, pad)
    ctx.lineTo(pad + w, pad + h)
    ctx.stroke()
    return
  }
  if (id === 'fx-motionblinds') {
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#f59e0b'
    const slat = (height - pad * 2) / 5
    for (let i = 0; i < 5; i += 1) ctx.fillRect(pad, pad + i * slat, (width - pad * 2) * 0.7, slat * 0.45)
    return
  }
  if (id === 'fx-wipe') {
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#60a5fa'
    ctx.fillRect(pad, pad, (width - pad * 2) * 0.55, height - pad * 2)
    return
  }
  if (id === 'fx-iris') {
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#34d399'
    ctx.beginPath()
    ctx.arc(width / 2, height / 2, Math.min(width, height) * 0.22, 0, Math.PI * 2)
    ctx.fill()
    return
  }
  if (EFFECT_ASSETS.some((item) => item.id === id && item.category === 'motion')) {
    const palette = ['#38bdf8', '#a78bfa', '#f97316', '#22d3ee', '#f472b6', '#eab308', '#34d399', '#60a5fa', '#fb7185', '#facc15', '#c084fc', '#2dd4bf']
    let hash = 0
    for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0
    ctx.fillStyle = palette[hash % palette.length]
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = 'rgba(15,23,42,0.35)'
    ctx.fillRect(pad + 6, height * 0.55, width - pad * 2 - 12, 6)
    return
  }
  if (id === 'fx-auto-matte' || id === 'fx-algorithm-matte' || id === 'fx-modnet') {
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = id === 'fx-auto-matte' ? '#45dbad' : id === 'fx-algorithm-matte' ? '#fbbf24' : '#38bdf8'
    ctx.beginPath()
    ctx.ellipse(width * 0.5, height * 0.42, width * 0.16, height * 0.18, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillRect(width * 0.38, height * 0.55, width * 0.24, height * 0.22)
    ctx.fillStyle = 'rgba(56,189,248,0.35)'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    return
  }
  if (id === 'fx-birefnet') {
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#f472b6'
    ctx.beginPath()
    ctx.ellipse(width * 0.5, height * 0.4, width * 0.17, height * 0.19, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillRect(width * 0.37, height * 0.54, width * 0.26, height * 0.24)
    return
  }
  if (id === 'fx-chroma') {
    ctx.fillStyle = '#16a34a'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#f4d0b0'
    ctx.beginPath()
    ctx.ellipse(width * 0.5, height * 0.42, width * 0.16, height * 0.18, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillRect(width * 0.38, height * 0.55, width * 0.24, height * 0.22)
    return
  }
  if (id === 'fx-screenclean') {
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#94a3b8'
    ctx.beginPath()
    ctx.ellipse(width * 0.5, height * 0.42, width * 0.15, height * 0.17, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillRect(width * 0.39, height * 0.54, width * 0.22, height * 0.2)
    ctx.strokeStyle = '#22d3ee'
    ctx.lineWidth = Math.max(1, width * 0.03)
    ctx.setLineDash([width * 0.05, width * 0.04])
    ctx.beginPath()
    ctx.ellipse(width * 0.5, height * 0.42, width * 0.22, height * 0.24, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])
    return
  }
  if (id.startsWith('fx-fade-')) {
    const innerW = width - pad * 2
    const innerH = height - pad * 2
    ctx.fillStyle = '#7c3aed'
    ctx.fillRect(pad, pad, innerW, innerH)
    ctx.fillStyle = '#25f4ee'
    ctx.fillRect(pad + innerW * 0.45, pad, innerW * 0.55, innerH * 0.5)
    ctx.fillStyle = '#fe2c55'
    ctx.fillRect(pad, pad + innerH * 0.5, innerW * 0.55, innerH * 0.5)
    ctx.save()
    ctx.beginPath()
    ctx.rect(pad, pad, innerW * 0.62, innerH)
    ctx.clip()
    ctx.fillStyle = '#9aa3ad'
    ctx.fillRect(pad, pad, innerW, innerH)
    ctx.fillStyle = '#6b7280'
    ctx.fillRect(pad, pad, innerW, innerH * 0.5)
    ctx.restore()
    const bandX = pad + innerW * 0.4
    const bandW = innerW * 0.14
    const cell = Math.max(3, Math.round(innerW / 14))
    const bandGrad = ctx.createLinearGradient(bandX, 0, bandX + bandW, 0)
    bandGrad.addColorStop(0, '#ff2d55')
    bandGrad.addColorStop(1, '#ffffff')
    ctx.fillStyle = bandGrad
    ctx.fillRect(bandX, pad, bandW, innerH)
    ctx.fillStyle = 'rgba(255,255,255,0.35)'
    for (let gy = 0; gy < Math.ceil(innerH / cell); gy += 1) {
      for (let gx = 0; gx < Math.ceil(bandW / cell); gx += 1) {
        if (((gx + gy) & 1) === 0) ctx.fillRect(bandX + gx * cell, pad + gy * cell, cell, cell)
      }
    }
    return
  }
  if (id === 'fx-outline') {
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#22d3ee'
    ctx.beginPath()
    ctx.ellipse(width * 0.5, height * 0.44, width * 0.2, height * 0.22, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillRect(width * 0.37, height * 0.58, width * 0.26, height * 0.24)
    ctx.fillStyle = '#64748b'
    ctx.beginPath()
    ctx.ellipse(width * 0.5, height * 0.44, width * 0.13, height * 0.15, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillRect(width * 0.4, height * 0.6, width * 0.2, height * 0.2)
    return
  }
  if (id === 'fx-luma') {
    const g = ctx.createLinearGradient(pad, 0, width - pad, 0)
    g.addColorStop(0, '#111827')
    g.addColorStop(1, '#f9fafb')
    ctx.fillStyle = g
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath()
    ctx.ellipse(width * 0.72, height * 0.5, width * 0.16, height * 0.22, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalCompositeOperation = 'source-over'
    return
  }
  if (id === 'fx-crop') {
    ctx.fillStyle = '#1e2937'
    ctx.fillRect(pad * 0.6, pad * 0.6, width - pad * 1.2, height - pad * 1.2)
    ctx.clearRect(pad * 1.6, pad * 1.3, width - pad * 3.2, height - pad * 2.6)
    ctx.strokeStyle = '#60a5fa'
    ctx.strokeRect(pad * 1.6, pad * 1.3, width - pad * 3.2, height - pad * 2.6)
    return
  }
  if (id === 'fx-transform') {
    ctx.save()
    ctx.translate(width * 0.52, height * 0.5)
    ctx.rotate(0.35)
    ctx.scale(0.86, 0.86)
    ctx.fillStyle = '#38bdf8'
    ctx.fillRect(-width * 0.22, -height * 0.16, width * 0.44, height * 0.32)
    ctx.restore()
    return
  }
  if (id === 'fx-mask-beats') {
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#fe2c55'
    ctx.fillRect(width * 0.1, height * 0.16, width * 0.26, height * 0.24)
    ctx.fillStyle = '#25f4ee'
    ctx.beginPath()
    ctx.ellipse(width * 0.68, height * 0.34, width * 0.14, height * 0.16, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ffe14a'
    ctx.fillRect(width * 0.56, height * 0.62, width * 0.24, height * 0.22)
    ctx.fillStyle = '#64748b'
    ctx.fillRect(width * 0.3, height * 0.36, width * 0.4, height * 0.28)
    return
  }
  if (id === 'fx-doodle') {
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, width, height)
    ctx.strokeStyle = '#ffe14a'
    ctx.lineWidth = Math.max(1.5, width * 0.03)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.shadowColor = '#ffe14a'
    ctx.shadowBlur = width * 0.06
    ctx.beginPath()
    ctx.moveTo(width * 0.18, height * 0.68)
    ctx.bezierCurveTo(width * 0.32, height * 0.28, width * 0.5, height * 0.8, width * 0.66, height * 0.36)
    ctx.bezierCurveTo(width * 0.72, height * 0.22, width * 0.8, height * 0.6, width * 0.86, height * 0.44)
    ctx.stroke()
    ctx.shadowBlur = 0
    return
  }
  if (id === LAB_LENS.id) {
    ctx.save()
    ctx.fillStyle = '#122334'
    ctx.fillRect(0, 0, width, height)
    ctx.strokeStyle = '#8bf1cd'
    ctx.lineWidth = Math.max(1, height * .044)
    ctx.beginPath()
    ctx.roundRect(.14*width,.18*height,.72*width,.64*height,.08*height)
    ctx.stroke()
    ctx.strokeStyle = '#ffbc47'
    ctx.beginPath()
    ctx.arc(.48*width,.46*height,.158*height,0,Math.PI*2)
    ctx.moveTo(.48*width+.113*height,.573*height)
    ctx.lineTo(.48*width+.256*height,.716*height)
    ctx.stroke()
    ctx.restore()
    return
  }
  if (id === 'fx-circle-title') {
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, width, height)
    const r = Math.min(width, height) * 0.26
    const cx = width / 2
    const cy = height * 0.36
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.clip()
    ctx.fillStyle = '#64748b'
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2)
    ctx.fillStyle = '#94a3b8'
    ctx.beginPath()
    ctx.arc(cx, cy - r * 0.15, r * 0.4, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillRect(cx - r * 0.55, cy + r * 0.25, r * 1.1, r * 0.8)
    ctx.restore()
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = Math.max(1.5, width * 0.02)
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(width * 0.22, cy + r + height * 0.06, width * 0.56, height * 0.12)
    return
  }
  if (id === 'fx-mask') {
    ctx.fillStyle = '#1f2937'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = 'rgba(14, 165, 233, 0.6)'
    ctx.beginPath()
    ctx.moveTo(width * 0.5, pad * 1.2)
    ctx.lineTo(width - pad * 1.1, height * 0.4)
    ctx.lineTo(width * 0.72, height - pad)
    ctx.lineTo(width * 0.28, height - pad)
    ctx.lineTo(pad * 1.1, height * 0.4)
    ctx.closePath()
    ctx.fill()
    return
  }
  if (id === 'fx-image-mask') {
    ctx.fillStyle = '#334155'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#e2e8f0'
    ctx.beginPath()
    ctx.arc(width * 0.5, height * 0.5, Math.min(width, height) * 0.22, 0, Math.PI * 2)
    ctx.fill()
    return
  }
  if (id === 'fx-color') {
    const g = ctx.createLinearGradient(pad, 0, width - pad, 0)
    g.addColorStop(0, '#0f172a')
    g.addColorStop(1, '#f8fafc')
    ctx.fillStyle = g
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    return
  }
  if (id === 'fx-hue') {
    const g = ctx.createLinearGradient(pad, 0, width - pad, 0)
    g.addColorStop(0, '#ef4444')
    g.addColorStop(0.5, '#22c55e')
    g.addColorStop(1, '#3b82f6')
    ctx.fillStyle = g
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    return
  }
  if (id === 'fx-vignette') {
    ctx.fillStyle = '#94a3b8'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    const g = ctx.createRadialGradient(width / 2, height / 2, 8, width / 2, height / 2, width / 2)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, 'rgba(0,0,0,0.75)')
    ctx.fillStyle = g
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    return
  }
  if (id === 'fx-blur') {
    ctx.fillStyle = '#64748b'
    ctx.beginPath()
    ctx.ellipse(width * 0.5, height * 0.5, width * 0.22, height * 0.18, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.filter = 'blur(3px)'
    ctx.fill()
    ctx.filter = 'none'
    return
  }
  if (id === 'fx-sharpen') {
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(width * 0.45, pad * 1.4, 3, height - pad * 2.8)
    return
  }
  if (id === 'fx-mosaic') {
    const cell = 8
    for (let y = pad; y < height - pad; y += cell) {
      for (let x = pad; x < width - pad; x += cell) {
        ctx.fillStyle = ((x + y) / cell) % 2 ? '#38bdf8' : '#0ea5e9'
        ctx.fillRect(x, y, cell - 1, cell - 1)
      }
    }
    return
  }
  if (id === 'fx-mirror') {
    ctx.fillStyle = '#1e2937'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#38bdf8'
    ctx.beginPath()
    ctx.moveTo(width * 0.5, height * 0.22)
    ctx.lineTo(width * 0.28, height * 0.72)
    ctx.lineTo(width * 0.5, height * 0.62)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(width * 0.5, height * 0.22)
    ctx.lineTo(width * 0.72, height * 0.72)
    ctx.lineTo(width * 0.5, height * 0.62)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(248,250,252,0.35)'
    ctx.beginPath()
    ctx.moveTo(width * 0.5, pad)
    ctx.lineTo(width * 0.5, height - pad)
    ctx.stroke()
    return
  }
  if (id === 'fx-invert') {
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(width * 0.5, pad, width * 0.5 - pad, height - pad * 2)
    return
  }
  if (id === 'fx-round') {
    ctx.fillStyle = '#38bdf8'
    ctx.beginPath()
    addRoundRect(ctx, pad, pad, width - pad * 2, height - pad * 2, Math.min(width, height) * 0.22)
    ctx.fill()
    return
  }
  if (id === 'fx-stroke') {
    ctx.strokeStyle = '#f8fafc'
    ctx.lineWidth = 4
    ctx.beginPath()
    addRoundRect(ctx, pad + 4, pad + 4, width - pad * 2 - 8, height - pad * 2 - 8, 8)
    ctx.stroke()
    return
  }
  if (id === 'fx-shadow') {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'
    ctx.fillRect(pad + 8, pad + 10, width - pad * 2, height - pad * 2.4)
    ctx.fillStyle = '#38bdf8'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2.4)
    return
  }
  if (id === 'fx-glow') {
    ctx.shadowColor = '#60a5fa'
    ctx.shadowBlur = 14
    ctx.fillStyle = '#93c5fd'
    ctx.beginPath()
    ctx.arc(width * 0.5, height * 0.5, Math.min(width, height) * 0.18, 0, Math.PI * 2)
    ctx.fill()
    ctx.shadowBlur = 0
    return
  }
  if (id === 'fx-colorkey') {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#f4d0b0'
    ctx.fillRect(width * 0.32, height * 0.28, width * 0.36, height * 0.44)
    return
  }
  if (id === 'fx-opacity') {
    ctx.fillStyle = '#1e2937'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.globalAlpha = 0.35
    ctx.fillStyle = '#38bdf8'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.globalAlpha = 1
    return
  }
  if (id === 'fx-exposure') {
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    return
  }
  if (id === 'fx-brightness') {
    ctx.fillStyle = '#fde68a'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    return
  }
  if (id === 'fx-contrast') {
    ctx.fillStyle = '#111827'
    ctx.fillRect(pad, pad, (width - pad * 2) / 2, height - pad * 2)
    ctx.fillStyle = '#f9fafb'
    ctx.fillRect(width / 2, pad, (width - pad * 2) / 2, height - pad * 2)
    return
  }
  if (id === 'fx-saturate') {
    ctx.fillStyle = '#f43f5e'
    ctx.fillRect(pad, pad, (width - pad * 2) / 3, height - pad * 2)
    ctx.fillStyle = '#22c55e'
    ctx.fillRect(pad + (width - pad * 2) / 3, pad, (width - pad * 2) / 3, height - pad * 2)
    ctx.fillStyle = '#3b82f6'
    ctx.fillRect(pad + ((width - pad * 2) * 2) / 3, pad, (width - pad * 2) / 3, height - pad * 2)
    return
  }
  if (id === 'fx-grayscale') {
    const g = ctx.createLinearGradient(pad, 0, width - pad, 0)
    g.addColorStop(0, '#111827')
    g.addColorStop(1, '#e5e7eb')
    ctx.fillStyle = g
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    return
  }
  if (id === 'fx-sepia') {
    ctx.fillStyle = '#c4a574'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    return
  }
  if (id === 'fx-posterize') {
    const bands = ['#0f172a', '#334155', '#64748b', '#e2e8f0']
    const bw = (width - pad * 2) / bands.length
    bands.forEach((color, i) => {
      ctx.fillStyle = color
      ctx.fillRect(pad + bw * i, pad, bw, height - pad * 2)
    })
    return
  }
  if (id === 'fx-threshold') {
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(pad, pad, (width - pad * 2) / 2, height - pad * 2)
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(width / 2, pad, (width - pad * 2) / 2, height - pad * 2)
    return
  }
  if (id === 'fx-solarize') {
    const g = ctx.createLinearGradient(pad, 0, width - pad, 0)
    g.addColorStop(0, '#0f172a')
    g.addColorStop(0.5, '#f8fafc')
    g.addColorStop(1, '#0f172a')
    ctx.fillStyle = g
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    return
  }
  if (id === 'fx-duotone') {
    const g = ctx.createLinearGradient(pad, 0, width - pad, 0)
    g.addColorStop(0, '#0f172a')
    g.addColorStop(1, '#f59e0b')
    ctx.fillStyle = g
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    return
  }
  if (id === 'fx-tint') {
    ctx.fillStyle = '#38bdf8'
    ctx.globalAlpha = 0.55
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.globalAlpha = 1
    return
  }
  if (id === 'fx-grain') {
    ctx.fillStyle = '#64748b'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    for (let i = 0; i < 40; i += 1) {
      ctx.fillStyle = i % 2 ? '#cbd5e1' : '#334155'
      ctx.fillRect(pad + ((i * 17) % (width - pad * 2)), pad + ((i * 11) % (height - pad * 2)), 2, 2)
    }
    return
  }
  if (id === 'fx-scanline') {
    ctx.fillStyle = '#1e2937'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#0f172a'
    for (let y = pad; y < height - pad; y += 4) ctx.fillRect(pad, y, width - pad * 2, 2)
    return
  }
  if (id === 'fx-chromatic') {
    ctx.fillStyle = '#ef4444'
    ctx.fillRect(pad, pad + 6, width - pad * 2, height - pad * 2 - 12)
    ctx.globalAlpha = 0.55
    ctx.fillStyle = '#3b82f6'
    ctx.fillRect(pad + 6, pad, width - pad * 2 - 6, height - pad * 2)
    ctx.globalAlpha = 1
    return
  }
  if (id === 'fx-emboss') {
    ctx.fillStyle = '#94a3b8'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(pad, pad, 8, height - pad * 2)
    ctx.fillStyle = '#334155'
    ctx.fillRect(width - pad - 8, pad, 8, height - pad * 2)
    return
  }
  if (id === 'fx-edges') {
    ctx.strokeStyle = '#e2e8f0'
    ctx.lineWidth = 2
    ctx.strokeRect(pad + 4, pad + 6, width - pad * 2 - 8, height - pad * 2 - 12)
    ctx.beginPath()
    ctx.moveTo(pad + 8, height * 0.65)
    ctx.lineTo(width * 0.5, pad + 10)
    ctx.lineTo(width - pad - 8, height * 0.7)
    ctx.stroke()
    return
  }
  if (id === 'fx-letterbox') {
    ctx.fillStyle = '#334155'
    ctx.fillRect(pad, pad + 10, width - pad * 2, height - pad * 2 - 20)
    ctx.fillStyle = '#000'
    ctx.fillRect(pad, pad, width - pad * 2, 8)
    ctx.fillRect(pad, height - pad - 8, width - pad * 2, 8)
    return
  }
  if (id === 'fx-bleach') {
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = 'rgba(255,255,255,0.5)'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    return
  }
  if (id === 'fx-night') {
    ctx.fillStyle = '#052e16'
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.fillStyle = '#4ade80'
    ctx.globalAlpha = 0.55
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    ctx.globalAlpha = 1
    return
  }
  if (id === 'fx-vibrance') {
    const g = ctx.createLinearGradient(pad, 0, width - pad, 0)
    g.addColorStop(0, '#ef4444')
    g.addColorStop(0.5, '#22c55e')
    g.addColorStop(1, '#3b82f6')
    ctx.fillStyle = g
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
    return
  }
  if (id === 'fx-dither') {
    const cell = 6
    for (let y = pad; y < height - pad; y += cell) {
      for (let x = pad; x < width - pad; x += cell) {
        ctx.fillStyle = ((x / cell + y / cell) | 0) % 2 ? '#e2e8f0' : '#334155'
        ctx.fillRect(x, y, cell, cell)
      }
    }
    return
  }
  if (id === 'fx-wave') {
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = 3
    ctx.beginPath()
    for (let x = pad; x <= width - pad; x += 2) {
      const y = height * 0.5 + Math.sin((x / width) * Math.PI * 4) * height * 0.18
      if (x === pad) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
    return
  }
  ctx.fillStyle = '#f8fafc'
  ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2)
  ctx.fillStyle = '#0f172a'
  ctx.fillRect(pad, pad, width - pad * 2, (height - pad * 2) / 2)
}
