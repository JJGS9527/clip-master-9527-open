/**
 * 水果助手：谁在哪个窗口、AI 的每个工具交给谁做、做的时候说什么、做什么动作。
 *
 * 六只水果（3D合成里那六种水果角色）各管一个窗口：
 * - 火龙果 · AI 对话：想、做计划、找技能、上网查（认不出来的工具也归它）
 * - 苹果 · 素材库：导入、翻找、检查、生成素材
 * - 橘子 · 时间线：切、挪、删、放、转场、一键成片
 * - 西红柿 · 时间线（声音和字幕）：听写、字幕、配音、配乐、音效
 * - 草莓 · 属性：调参数、关键帧、调色、抠像
 * - 香蕉 · 预览：抓帧看效果、审片、封面、导出
 */
import type { CharacterFruit, FruitBuddyParams } from '@kb/preview-engine'

export type BuddyStation = 'chat' | 'assets' | 'timeline' | 'audio' | 'inspector' | 'preview'

export type BuddyPose =
  | 'idle'
  | 'think'
  | 'work'
  | 'point'
  | 'cheer'
  | 'sweat'
  | 'hop'
  | 'wave'
  | 'sleepy'
  // 闲着时的小动作（没活干一阵子以后轮着来，见 REST_POSES）
  | 'phone'
  | 'read'
  | 'mahjong'
  | 'box'
  | 'brawl'
  | 'bath'

export type BuddyDef = {
  station: BuddyStation
  fruit: CharacterFruit
  /** 名字（气泡、悬停提示里用） */
  name: string
  /** 管什么（一句话） */
  duty: string
  /** 主色（高亮框、气泡边） */
  color: string
  /** 在窗口里蹲哪个角：离右下角往左挪几个身位（时间线上两只并排） */
  slot: number
}

export const BUDDIES: ReadonlyArray<BuddyDef> = [
  { station: 'chat', fruit: 'dragonfruit', name: '火龙果', duty: 'AI 主脑：想办法、做计划', color: '#e8458b', slot: 0 },
  { station: 'assets', fruit: 'apple', name: '苹果', duty: '素材库：导入、翻找、检查素材', color: '#e5483b', slot: 0 },
  { station: 'timeline', fruit: 'orange', name: '橘子', duty: '时间线：切、挪、放、转场', color: '#f59a23', slot: 0 },
  { station: 'audio', fruit: 'tomato', name: '西红柿', duty: '声音和字幕：配音、配乐、字幕', color: '#e8392f', slot: 1 },
  { station: 'inspector', fruit: 'strawberry', name: '草莓', duty: '属性：调参数、关键帧、调色', color: '#e23d5a', slot: 0 },
  { station: 'preview', fruit: 'banana', name: '香蕉', duty: '预览：抓帧检查、导出成片', color: '#e2b72a', slot: 0 }
]

export const BUDDY_OF: Record<BuddyStation, BuddyDef> = Object.fromEntries(BUDDIES.map((b) => [b.station, b])) as Record<BuddyStation, BuddyDef>

/** 窗口 → 页面上的锚点（App.tsx 给面板外层加的 data-fruit-station；声音和字幕蹲在时间线里） */
export const STATION_PANEL: Record<BuddyStation, string> = {
  chat: 'chat',
  assets: 'assets',
  timeline: 'timeline',
  audio: 'timeline',
  inspector: 'inspector',
  preview: 'preview'
}

// ── 每个动作在 3D 角色上的参数（和 3D合成「水果角色」节点同一套） ──

/** turn：一圈里慢慢左右转身多少度（闲着的小动作用；道具跟着转，看得出朝向和厚度） */
export type PoseSpec = { params: FruitBuddyParams; seconds: number; fps: number; turn?: number }
/** 这一帧的角色参数：带转身的动作按一圈进度 u（0..1）把身子左右转过去再转回来，首尾接得上 */
export function poseParamsAt(spec: PoseSpec, u: number): FruitBuddyParams {
  if (!spec.turn) return spec.params
  return { ...spec.params, rotationY: Math.round(spec.turn * Math.sin(Math.PI * 2 * u) * 100) / 100 }
}

export const POSES: Record<BuddyPose, PoseSpec> = {
  /** 站着呼吸、眨眼（呼吸一个来回 2.6 秒） */
  idle: { params: { smile: 28, idle: 120, hop: 'off' }, seconds: 2.6, fps: 8 },
  /** 托腮想事情（看东西、读数据） */
  think: { params: { gesture: 'think', puzzled: 35, lookY: 25, hop: 'off' }, seconds: 2, fps: 8 },
  /** 边说边干活（摊手讲） */
  work: { params: { gesture: 'present', gestureAmount: 75, talk: 100, happy: 35, hop: 'off' }, seconds: 2, fps: 10 },
  /** 指着那块（到了目标旁边） */
  point: { params: { gesture: 'point', happy: 45, talk: 60, hop: 'off' }, seconds: 1.6, fps: 10 },
  /** 做成了：举手蹦 */
  cheer: { params: { gesture: 'cheer', happy: 95, hop: 'always', hopTime: 0.5, hopHeight: 22 }, seconds: 0.5, fps: 16 },
  /** 没做成：流汗挠头 */
  sweat: { params: { sweat: 90, smile: -20, hop: 'off' }, seconds: 1.6, fps: 10 },
  /** 赶路：一跳一跳（一跳 0.4 秒，横着走靠界面挪） */
  hop: { params: { happy: 45, hop: 'always', hopTime: 0.4, hopHeight: 24 }, seconds: 0.4, fps: 20 },
  /** 打招呼 */
  wave: { params: { gesture: 'wave', happy: 80, hop: 'off' }, seconds: 1.6, fps: 10 },
  /** 很久没事干：打瞌睡（头上冒 Z） */
  sleepy: { params: { sleepy: 85, idle: 60, hop: 'off' }, seconds: 2.6, fps: 8 },
  // ── 闲着时的小动作：手在 3D 角色上（character.ts 的手势），道具在精灵条上画（fruitBuddyProps.ts） ──
  // seconds 取手势一圈的整数倍，精灵条首尾接得上；idle 关掉（呼吸 2.6 秒一圈，和这些节拍对不上会在接缝跳一下）
  // turn：一圈里左右转一次身（道具是 3D 的，跟着转），seconds 放长到转身不急
  /** 低头看手机，拇指点点，偶尔笑一下 */
  phone: { params: { gesture: 'phone', gestureSpeed: 114, happy: 30, idle: 0, hop: 'off' }, seconds: 4, fps: 10, turn: 22 },
  /** 捧着书看，过一会儿翻一页 */
  read: { params: { gesture: 'read', content: 40, idle: 0, hop: 'off' }, seconds: 3.2, fps: 8, turn: 18 },
  /** 打麻将：坐在小牌桌后面摸牌、推牌，一脸得意 */
  mahjong: { params: { gesture: 'mahjong', smug: 45, idle: 0, hop: 'off' }, seconds: 3.2, fps: 10, turn: 16 },
  /** 格斗：戴拳套轮流出直拳 */
  box: { params: { gesture: 'box', angry: 40, idle: 0, hop: 'off' }, seconds: 3.6, fps: 12, turn: 20 },
  /** 打架：气鼓鼓地抡拳，一跳一跳，身边一团烟尘 */
  brawl: { params: { gesture: 'brawl', gestureSpeed: 96, furious: 65, idle: 0, hop: 'always', hopTime: 0.4, hopHeight: 10 }, seconds: 2.4, fps: 15, turn: 14 },
  /** 洗澡：泡在澡盆里搓头，冒泡泡 */
  bath: { params: { gesture: 'scrub', cozy: 75, idle: 0, hop: 'off' }, seconds: 4, fps: 10, turn: 24 }
}

/** 闲着时轮着做的小动作（睡觉也是其中一种） */
export const REST_POSES: readonly BuddyPose[] = ['sleepy', 'phone', 'read', 'mahjong', 'box', 'brawl', 'bath']
/** 每个小动作的中文名（悬停提示 / 气泡） */
export const REST_LABEL: Partial<Record<BuddyPose, string>> = {
  sleepy: '打个盹',
  phone: '刷会儿手机',
  read: '看会儿书',
  mahjong: '搓两圈麻将',
  box: '练会儿拳击',
  brawl: '跟空气打一架',
  bath: '泡个澡'
}

// ── 工具 → 谁做 ──

const BY_NAME: Record<string, BuddyStation> = {
  // 时间线
  read_timeline: 'timeline',
  batch_edit: 'timeline',
  split_clip: 'timeline',
  trim_clip: 'timeline',
  move_clip: 'timeline',
  delete_clip: 'timeline',
  edit_track: 'timeline',
  edit_cut: 'timeline',
  ensure_timeline: 'timeline',
  rename_timeline: 'timeline',
  set_project_format: 'timeline',
  select_clip: 'timeline',
  set_playhead: 'timeline',
  place_asset: 'timeline',
  add_transition: 'timeline',
  add_effect: 'timeline',
  add_motion: 'timeline',
  add_sticker: 'timeline',
  apply_cut_ranges: 'timeline',
  apply_j_cuts: 'timeline',
  auto_rough_cut: 'timeline',
  describe_clip_timing: 'timeline',
  find_retakes: 'timeline',
  plan_punch_ins: 'timeline',
  align_match_cut: 'timeline',
  align_visuals_to_voiceover: 'timeline',
  apply_visual_edit: 'timeline',
  apply_reel_style: 'timeline',
  undo_edit: 'timeline',
  spread_folders_to_tracks: 'timeline',
  run_full_auto: 'timeline',
  run_folders_auto: 'timeline',
  // 声音和字幕
  transcribe_media: 'audio',
  get_transcript: 'audio',
  add_subtitle: 'audio',
  add_subtitles_from_transcript: 'audio',
  style_subtitles: 'audio',
  emphasize_keywords: 'audio',
  edit_subtitle_text: 'audio',
  resplit_subtitles: 'audio',
  generate_voiceover: 'audio',
  add_music_bed: 'audio',
  fit_music: 'audio',
  generate_music: 'audio',
  add_sfx: 'audio',
  add_web_sfx: 'audio',
  search_web_sfx: 'audio',
  list_sfx: 'audio',
  list_music: 'audio',
  add_room_tone: 'audio',
  listen_audio: 'audio',
  separate_audio: 'audio',
  separate_vocals: 'audio',
  set_volume_keyframes: 'audio',
  detect_audio_anchors: 'audio',
  // 素材库
  import_media: 'assets',
  list_assets: 'assets',
  list_asset_folders: 'assets',
  inspect_assets: 'assets',
  assign_assets_folder: 'assets',
  generate_asset: 'assets',
  generate_video: 'assets',
  canvas_read: 'assets',
  canvas_add_node: 'assets',
  canvas_link: 'assets',
  canvas_set: 'assets',
  canvas_run: 'assets',
  canvas_remove_node: 'assets',
  find_footage: 'assets',
  fetch_web_media: 'assets',
  search_web_media: 'assets',
  audit_web_footage: 'assets',
  inspect_web_video: 'assets',
  cutout_asset: 'assets',
  list_external_assets: 'assets',
  detect_scenes: 'assets',
  suggest_broll: 'assets',
  list_favorites: 'assets',
  web_media_setup: 'assets',
  // 属性
  set_clip_props: 'inspector',
  set_param_keyframes: 'inspector',
  list_param_keyframes: 'inspector',
  set_packaging_params: 'inspector',
  add_color: 'inspector',
  auto_grade: 'inspector',
  analyze_color_split: 'inspector',
  describe_effect: 'inspector',
  define_effect: 'inspector',
  remove_custom_effect: 'inspector',
  list_custom_effects: 'inspector',
  track_effect: 'inspector',
  set_clip_face: 'inspector',
  edit_transition: 'inspector',
  fill_frame: 'inspector',
  apply_matting: 'inspector',
  matte_fill: 'inspector',
  matte_layer: 'inspector',
  matte_lock_swap: 'inspector',
  matte_preroll: 'inspector',
  // 预览 / 导出
  capture_preview: 'preview',
  review_video: 'preview',
  independent_review: 'preview',
  extract_clip_frames: 'preview',
  export_video: 'preview',
  export_cover: 'preview',
  render_cover: 'preview',
  edit_cover: 'preview',
  auto_cover: 'preview',
  get_cover: 'preview',
  record_timeline: 'preview',
  check_timeline_health: 'preview',
  check_cut_rhythm: 'preview',
  check_originality: 'preview',
  preview_mg_scene: 'preview',
  render_mg_scene: 'preview',
  wait_mg_renders: 'preview',
  read_video: 'preview'
}

export function stationOfTool(name: string): BuddyStation {
  const hit = BY_NAME[name]
  if (hit) return hit
  if (/^make_|^compose_|^design_motion|^write_mg_scene|^motion_template_run/.test(name)) return 'timeline'
  if (/subtitle|voice|music|sfx|audio|vocal|transcri/.test(name)) return 'audio'
  if (/asset|footage|media|broll/.test(name)) return 'assets'
  if (/^set_|keyframe|matte|color|grade|effect/.test(name)) return 'inspector'
  if (/^export|^render_|preview|review|cover|^check_/.test(name)) return 'preview'
  return 'chat'
}

/** 看一眼 / 查一下的工具（动作用「想」，不跳去目标） */
export function isLookTool(name: string): boolean {
  return /^(read_|list_|describe_|inspect_|get_|search_|check_|find_|detect_|analyze_|listen_|review_|capture_|independent_review|research_|web_search|verify_|scan_|creator_profile|describe_capabilities|clock_reference|.*_reference$)/.test(name)
}

// ── 说什么 ──

const SAY: Record<string, string> = {
  read_timeline: '我看看时间线现在什么样',
  batch_edit: '一口气改好几处',
  split_clip: '咔嚓，切一刀',
  trim_clip: '修一修片段两头',
  move_clip: '把这段挪个位置',
  delete_clip: '这段不要了，删掉',
  edit_track: '整理一下轨道',
  edit_cut: '调一下剪切点',
  ensure_timeline: '准备好时间线',
  set_project_format: '调画幅',
  select_clip: '选中这一段',
  set_playhead: '把播放头挪过去',
  place_asset: '把素材搬上时间线',
  add_transition: '加个转场',
  add_effect: '加视频效果',
  add_motion: '放一段动效',
  add_sticker: '贴个贴纸',
  apply_cut_ranges: '把不要的部分剪掉',
  auto_rough_cut: '自动粗剪中',
  undo_edit: '撤回上一步',
  transcribe_media: '我来听写口播',
  get_transcript: '翻一下口播原话',
  add_subtitle: '加一句字幕',
  add_subtitles_from_transcript: '按口播上字幕',
  style_subtitles: '给字幕换个样式',
  emphasize_keywords: '把重点词标亮',
  generate_voiceover: '我来配音',
  add_music_bed: '铺一段配乐',
  list_music: '翻一翻曲库',
  generate_music: '作一首曲子',
  add_sfx: '加个音效',
  listen_audio: '仔细听一听',
  import_media: '把素材搬进素材库',
  list_assets: '翻翻素材库',
  inspect_assets: '看看素材里拍了什么',
  assign_assets_folder: '把素材分好文件夹',
  generate_asset: '画一张新素材',
  find_footage: '去找合适的素材',
  fetch_web_media: '从网上取素材',
  search_web_media: '上网搜素材',
  cutout_asset: '把主体抠出来',
  set_clip_props: '调一下属性',
  set_param_keyframes: '打几个关键帧',
  add_color: '调个色',
  auto_grade: '一键调色',
  describe_effect: '查查这个效果怎么调',
  apply_matting: '抠像中',
  capture_preview: '抓几帧看看效果',
  review_video: '从头看一遍',
  extract_clip_frames: '截几帧画面看看',
  export_video: '导出成片中',
  render_cover: '做封面',
  render_mg_scene: '渲染动画中',
  load_skill: '翻一下技能手册',
  update_plan: '列个计划',
  search_tools: '找找用哪个工具',
  web_search: '上网查资料',
  configure_settings: '改一下设置'
}

function shortName(name: string): string {
  return name.replace(/^make_/, '').replace(/_/g, ' ')
}

export function sayFor(name: string, nested: boolean): string {
  const hit = SAY[name]
  if (hit) return nested ? `· ${hit}` : hit
  let s: string
  if (/^make_/.test(name)) s = `一键制作：${shortName(name)}`
  else if (/^add_/.test(name)) s = `添加 ${shortName(name.slice(4))}`
  else if (/^(set|edit)_/.test(name)) s = `调整 ${shortName(name.replace(/^(set|edit)_/, ''))}`
  else if (/^generate_/.test(name)) s = `生成 ${shortName(name.slice(9))}`
  else if (isLookTool(name)) s = `查看 ${shortName(name.replace(/^(read|list|describe|inspect|get|search|check|find|detect)_/, ''))}`
  else s = `执行 ${shortName(name)}`
  return nested ? `· ${s}` : s
}

/** 结果那句话缩短（气泡放得下） */
export function briefOf(message: string, max = 28): string {
  // 工具结果里给 AI 看的 Markdown 记号（**加粗**、`代码`）去掉
  const one = message
    .replace(/\*\*|__|`/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[（(][^）)]{18,}[）)]/g, '')
    .trim()
  const cut = one.split(/(?<=[。！!；;])/)[0] ?? one
  const s = cut.length > max ? `${cut.slice(0, max - 1)}…` : cut
  return s.replace(/[。；;]$/, '')
}

// ── 参数里提到的片段 / 素材 ──

const strs = (v: unknown): string[] => (typeof v === 'string' && v ? [v] : Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && Boolean(x)) : [])

export function clipIdsIn(args: Record<string, unknown>): string[] {
  return [...strs(args.clipId), ...strs(args.clipIds), ...strs(args.targetClipId)].slice(0, 12)
}

export function assetIdsIn(args: Record<string, unknown>): string[] {
  return [...strs(args.assetId), ...strs(args.assetIds)].slice(0, 12)
}
