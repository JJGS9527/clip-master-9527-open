/**
 * 麻将的两个工具：
 *
 * - mahjong_reference：手册（三组 39 种风格怎么挑、能单独换的参数、素材怎么给、标题、时长、放法、声音）；
 * - make_mahjong_scene：风格 + 素材库里的图片 / 视频 + 标题 → 时间规划（shared/mahjongType.ts 的 planMahjong）→ 存成 MG 场景
 *   （三维片头引擎 resources/mg/kit/intro3d.js 的 mahjong 组，素材按 kb-media 地址放进 params.__assets）→ 抽帧拼图给模型看 →
 *   （render:true）渲成片段放上时间线：默认插在 startSec（不给 = 正片最前面），后面所有内容一起顺延（口播不丢）；也可以盖在上层轨道 / 接在最后。
 *
 * 参数放在 params.intro（family:'mahjong'）：和片头共用同一个引擎入口、同一套「声音只用场景里排好的音效点」规则（mgSceneTools.ts）。
 */
import { assetIdsInFolder, clipEndFrame, findAssetFolder, folderPathLabel, mapTimeline, syncTimelineTracks, type Asset, type Clip, type Project, type Timeline } from '@kb/project-schema'
import type { AgentImagePart } from '../../../shared/agentChat'
import {
  MAHJONG_BACKS,
  MAHJONG_GLYPHS,
  MAHJONG_GROUPS,
  MAHJONG_MAX_MEDIA,
  MAHJONG_MAX_SEC,
  MAHJONG_MIN_SEC,
  MAHJONG_OPTION_KEYS,
  MAHJONG_SCENE_HTML,
  MAHJONG_STYLES,
  MAHJONG_TABLES,
  mergeMahjongOptions,
  planMahjong,
  resolveMahjongStyle,
  type MahjongStyle
} from '../../../shared/mahjongType'
import { INTRO_FONTS } from '../../../shared/introType'
import { MG_MUSIC_STYLES, matchMusicStyle } from '../../../shared/mgMusicStyles'
import { toolEditor as useEditor } from '../store'
import { scenePlacementResult, shiftFilmEdits } from './craft/insert'
import type { AgentToolResult } from './agentTools'
import { rippleClips } from './matchCutTools'
import { contactSheets, type SampleSet } from './reelSceneTools'

type Raw = Record<string, unknown>

export const MAHJONG_TOOL_NAMES: ReadonlySet<string> = new Set(['mahjong_reference', 'make_mahjong_scene'])

export type MahjongToolDeps = {
  /** mgSceneTools 的 render_mg_scene（同一条渲染 / 导入路径） */
  render: (args: Raw) => Promise<AgentToolResult>
  /** agentTools 的落轨（返回实际落点） */
  placeAssetOnTrack: (assetId: string, trackId: string, startFrame: number, timelineId: string) => { ok: true; clipId: string; startFrame: number; durationFrames: number } | { ok: false; message: string }
}

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const r2 = (v: number): number => Math.round(v * 100) / 100
const HEX = /^#[0-9a-f]{6}$/i

// ── 手册 ────────────────────────────────────────────────────────────

function reference(args: Raw): AgentToolResult {
  const grp = str(args.group)
  const pick = (s: MahjongStyle): Raw => ({ style: s.key, 名字: s.name, 画面: s.desc })
  const groups = MAHJONG_GROUPS.map((g) => ({
    组: `${g.key} ${g.name}`,
    画面: g.desc,
    素材: g.media,
    风格: !grp || grp === g.key ? MAHJONG_STYLES.filter((s) => s.group === g.key).map(pick) : `${MAHJONG_STYLES.filter((s) => s.group === g.key).length} 种（group:"${g.key}" 看全部）`
  }))
  return json({
    ok: true,
    这是什么:
      '麻将：真三维引擎（three.js：一体的真麻将牌 —— 背面一截彩色、其余象牙白，凹刻花色、台灯 + 方向光阴影、台呢）做的一段动画，渲成视频片段放上时间线。' +
      '桌面颜色 options.table、牌背颜色 options.back 都能换：预设名，或者直接写 #rrggbb 自定义颜色。' +
      '镜头一直在正上方、和桌面 / 牌面平行，只推近、复位、平移。规矩：牌走开的那一格地面、翻过来的牌面、推开的牌墙底下，露出来的就是你的素材；' +
      '每露出一个，镜头轻轻推近一下再慢慢复位。结尾默认最后一个素材铺满整屏（最后几帧是素材原样整屏，接下一段不跳）。横屏竖屏都行，图片视频都能当素材。',
    三组: groups,
    怎么挑:
      '一张一张按顺序亮出来（旅行打卡、产品一个个看、步骤）→ 单牌走位（mj-slide 平移揭幕最稳；想更活：mj-roll 翻滚、mj-hop 跳格、mj-coin 抛起；素材多用 mj-track 镜头跟着走）；' +
      '一个一个揭晓、像开奖 → 翻转换面（mj-flip 翻牌、mj-shell 猜牌、mj-circle 圆阵）；' +
      '一张主图有冲击力 → mj-mosaic / mj-ripple / mj-pushdown 推倒胡（整张图拆在牌面上拼出来）；' +
      '当转场用（两段画面之间）→ mj-sweep 推牌转场、mj-wall 牌墙开门、mj-trail 拖影、mj-dragon 一条龙、mj-scatter 散牌（都是整屏换画面）；' +
      '要麻将味、梗多 → mj-pushdown 推倒胡、mj-pong 碰杠、mj-wind 四风、mj-dragon 一条龙、mj-dice 掷骰开局、mj-shuffle 洗牌码牌、mj-huarong 华容道。',
    能单独换的参数: Object.fromEntries(Object.entries(MAHJONG_OPTION_KEYS).map(([k, v]) => [k, `${v.desc}：${v.values.join(' / ')}${v.hex ? ' / #rrggbb' : ''}`])),
    选项说明: {
      桌面: `${MAHJONG_TABLES.map((x) => `${x.key} ${x.name}`).join('、')}；或 #rrggbb（这个颜色的台呢，比如 "#1f3f6b" 深蓝、"#7a1f2b" 酒红；灯光下看着会比色值亮一点，想要深一点的桌面就给暗一点的颜色）`,
      牌背: `${MAHJONG_BACKS.map((x) => `${x.key} ${x.name}`).join('、')}；或 #rrggbb（牌背那一截彩色部分的颜色，牌面象牙白不变）`,
      牌面: MAHJONG_GLYPHS.map((x) => `${x.key} ${x.name}`).join('、'),
      标题字体: INTRO_FONTS.map((x) => `${x.key} ${x.name}`).join('、')
    },
    素材怎么给: {
      点名: 'media:[{ asset:"素材 id", focus:[0.5, 0.4], from: 3 }]（按给的顺序；图片、视频都行；from = 视频从第几秒开始用；focus = 裁切时保住的点）；也可以只写 id 字符串',
      一个文件夹: 'folder:"素材文件夹名"（里面的图片和视频按导入顺序）',
      全部: `都不给 = 素材库里的图片和视频（最多 ${MAHJONG_MAX_MEDIA} 个）`,
      多少个: '一个素材一轮：单牌走位 2–8 个、翻转换面 1–8 个、拼图 / 牌墙 / 转场 1–6 个；拖影 / 一条龙 1–3 个；四风固定 4 轮；素材不够轮着用，多了只用前面的（返回里会说）',
      裁切: '地面格和牌面嵌片是竖的（3:4 左右），横着拍的素材会裁掉两边：人脸 / 主体用 focus 保住；拼图 / 牌墙 / 转场 / 结尾铺满是整屏比例',
      视频: '视频按场景时间逐帧对齐（有代理就用代理，渲染快）'
    },
    标题: 'title = 标题（建议 2–10 个字）；subtitle = 一行小字。结尾铺满的风格：标题压在最后那张整屏素材上（会多停 1.1 秒）；绕圈 / 圆阵：标题在正中间；finale:"hold" 时出在牌桌下方。colors:{ title, accent }、font 改样式（默认宋体）',
    时长: `duration 秒（${MAHJONG_MIN_SEC}–${MAHJONG_MAX_SEC}）：不给就按素材个数排（每一轮动作 + 停一下）；给了就整体加快 / 放慢（太挤 / 太松会提醒，按能放下的排）`,
    放法: {
      insert: '默认：插在 startSec（不给 = 正片最前面）那一刻，后面所有内容（字幕、配音、B-roll、音效）一起往后顺延这一段那么长；startSec 落在一段画面中间时挪到那段的开头或结尾（返回里会说）',
      overlay: '新建一条视频轨放在 startSec（默认 0），盖在下面的画面上（时间线不动）',
      append: '接在时间线最后',
      none: '只渲染导入素材库，不放上时间线',
      再做一次: '带 sceneId 改：已经在时间线上的那段会被替换（长度变了后面的内容不会自动再挪，返回里会说）'
    },
    声音: {
      音效: 'sfx：sparse（默认：推牌、落桌咔哒、翻牌、盖章、洗牌哗啦、骰子…）/ normal（再密一点）/ off；sfxGain 整体音量 dB（默认 -10）',
      配乐: `music 默认不配；要配就给风格 id（${MG_MUSIC_STYLES.map((s) => s.id).join(' / ')}）`
    },
    写法: {
      平移揭幕: { style: 'mj-slide', media: ['素材id1', '素材id2', '素材id3', '素材id4'], title: '周末去哪玩' },
      翻滚换背: { style: 'mj-roll', media: ['id1', 'id2', 'id3'], options: { back: 'blue', glyph: 'fa' } },
      自定义颜色: { style: 'mj-flip', media: ['id1', 'id2'], options: { table: '#1f3f6b', back: '#f2b705' } },
      推倒胡: { style: 'mj-pushdown', media: ['主图id'], title: '胡了！' },
      当转场: { style: 'mj-sweep', media: ['下一段第一帧的图'], place: 'insert', startSec: 12.5, options: { open: 'cut' } }
    },
    注意: [
      '先 make_mahjong_scene 看返回的抽帧拼图：素材格里主体有没有被裁掉（focus 调）、标题读不读得出、最后停在哪个素材上',
      '放在两段画面中间当转场：options.open:"cut"（不从黑里淡入），最后一个素材用下一段画面的第一帧或同一段视频，接过去才不跳',
      '不要给它再套 add_motion 的入场 / 转场：镜头和转场已经是它自己的'
    ]
  })
}

// ── 素材 ────────────────────────────────────────────────────────────

type PickedMedia = { asset: Asset; focus?: [number, number]; from: number }

function focusOf(v: unknown): [number, number] | undefined {
  if (Array.isArray(v) && v.length === 2) {
    const x = num(v[0])
    const y = num(v[1])
    if (x !== undefined && y !== undefined) return [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]
  }
  return undefined
}

function pickMedia(args: Raw): { ok: true; list: PickedMedia[]; from: string; notes: string[] } | { ok: false; result: AgentToolResult } {
  const project = useEditor.getState().project
  const notes: string[] = []
  const usable = (a: Asset): boolean => a.kind === 'image' || a.kind === 'video'
  const byRef = (v: string): Asset | undefined => project.assets.find((a) => a.id === v) ?? project.assets.find((a) => a.name === v)
  const errors: string[] = []
  let list: PickedMedia[] = []
  let from = ''
  const given = Array.isArray(args.media) ? (args.media as unknown[]) : Array.isArray(args.photos) ? (args.photos as unknown[]) : null
  if (given && given.length) {
    given.forEach((p0, k) => {
      const o = p0 && typeof p0 === 'object' ? (p0 as Raw) : { asset: p0 }
      const ref = str(o.asset) || str(o.assetId) || str(o.id)
      if (!ref) {
        errors.push(`media 第 ${k + 1} 个：要给 asset（素材 id）`)
        return
      }
      const asset = byRef(ref)
      if (!asset) {
        errors.push(`media 第 ${k + 1} 个：素材库里没有「${ref}」（list_assets 查 id）`)
        return
      }
      if (!usable(asset)) {
        errors.push(`media 第 ${k + 1} 个：「${asset.name}」是 ${asset.kind}，只收图片和视频`)
        return
      }
      const start = Math.max(0, num(o.from) ?? 0)
      if (asset.kind === 'video' && asset.durationSec > 0 && start >= asset.durationSec) errors.push(`media 第 ${k + 1} 个：from=${start} 超过了视频长度 ${r2(asset.durationSec)} 秒`)
      list.push({ asset, focus: focusOf(o.focus), from: start })
    })
    from = `点名的 ${list.length} 个`
  } else {
    let pool = project.assets.filter(usable)
    const folderRef = str(args.folder)
    if (folderRef) {
      const folder = findAssetFolder(project.folders, folderRef)
      if (!folder) return { ok: false, result: fail(`没有素材文件夹「${folderRef}」`, { 有这些: (project.folders ?? []).map((f) => folderPathLabel(project.folders, f.id)).slice(0, 30) }) }
      const inside = new Set(assetIdsInFolder(project.assets, project.folders, folder.id))
      pool = pool.filter((a) => inside.has(a.id))
      from = `文件夹「${folderPathLabel(project.folders, folder.id)}」里的 ${pool.length} 个`
    } else from = `素材库里的 ${pool.length} 个图片 / 视频`
    if (!pool.length) {
      return {
        ok: false,
        result: fail(folderRef ? `文件夹「${folderRef}」里没有图片或视频` : '素材库里没有图片或视频：先导入（import_media），或者 media 点名', { 怎么办: 'media:["素材id1","素材id2"]；或 folder:"文件夹名"' })
      }
    }
    list = pool.map((asset) => ({ asset, from: 0 }))
  }
  if (errors.length) return { ok: false, result: fail(`素材有 ${errors.length} 处问题，一处都没落地`, { 问题: errors.slice(0, 12) }) }
  if (!list.length) return { ok: false, result: fail('没有素材：media 点名、folder 给文件夹，或者先导入') }
  if (list.length > MAHJONG_MAX_MEDIA) {
    notes.push(`素材有 ${list.length} 个，只用了前 ${MAHJONG_MAX_MEDIA} 个`)
    list = list.slice(0, MAHJONG_MAX_MEDIA)
  }
  return { ok: true, list, from, notes }
}

// ── 放上时间线 ──────────────────────────────────────────────────────

const pictureAsset = (project: Project, clip: Clip): boolean => {
  const a = project.assets.find((x) => x.id === clip.assetId)
  return Boolean(a && clip.hasVideo && (a.kind === 'video' || a.kind === 'image'))
}

/**
 * 插在哪：主画面轨 = 最早那段画面所在的轨（没有画面就第一条视频轨）；
 * 给了 startSec 就插在那一刻，落在一段画面中间时挪到这段的开头或结尾（近的那头），不把一段画面劈开。
 */
function insertPoint(project: Project, timeline: Timeline, atFrame: number | null): { at: number; trackId: string; note?: string } | null {
  let best: Clip | null = null
  for (const clip of timeline.clips) {
    const track = timeline.tracks.find((t) => t.id === clip.trackId)
    if (!track || track.kind === 'audio' || track.kind === 'subtitle' || clip.hidden || !pictureAsset(project, clip)) continue
    if (!best || clip.startFrame < best.startFrame) best = clip
  }
  const trackId = best ? best.trackId : [...timeline.tracks].reverse().find((t) => t.kind === 'video' || t.kind === 'mixed')?.id
  if (!trackId) return null
  if (atFrame === null) return { at: best ? best.startFrame : 0, trackId }
  let at = Math.max(0, Math.round(atFrame))
  const hit = timeline.clips.find((c) => c.trackId === trackId && !c.hidden && c.startFrame < at && clipEndFrame(c) > at)
  let note: string | undefined
  if (hit) {
    const end = clipEndFrame(hit)
    const snapped = at - hit.startFrame <= end - at ? hit.startFrame : end
    note = `startSec 落在「${project.assets.find((a) => a.id === hit.assetId)?.name ?? hit.id}」中间，挪到这段的${snapped === hit.startFrame ? '开头' : '结尾'}`
    at = snapped
  }
  return { at, trackId, note }
}

/** Shared insertion for the five native opener families. */
export async function placeInsert(sceneId: string, timelineId: string, startSec: number | undefined, deps: MahjongToolDeps): Promise<Raw> {
  const res = JSON.parse((await deps.render({ sceneId, place: 'none', wait: true })).content) as Raw
  if (!res.ok || typeof res.assetId !== 'string') return { ok: false, message: `渲染没成功：${str(res.message) || '未知原因'}`, 渲染: res }
  const assetId = res.assetId
  const project = useEditor.getState().project
  // 用开始做的时候那条时间线：渲染要几十秒，期间用户切到别的时间线，不该跟着落到那条上
  const timeline = project.timelines.find(item => item.id === timelineId)
  if (!timeline || project.activeTimelineId !== timelineId) return { ok: false, assetId, message: '原时间线已切换或关闭，未顺延或插入片头' }
  const asset = project.assets.find((a) => a.id === assetId)
  if (!asset) return { ok: false, message: '渲染好的片段没在素材库里找到' }
  const fps = Math.max(1, project.fps)
  const point = insertPoint(project, timeline, startSec === undefined ? null : startSec * fps)
  if (!point) return { ok: false, message: '时间线上没有视频轨：已经渲染进素材库（place_asset 自己放）', assetId }
  const frames = Math.max(1, asset.durationFrames || Math.round(asset.durationSec * fps))
  const rip = rippleClips(project, timeline, point.at, frames, new Set())
  if (rip.locked.length) return { ok: false, message: `要顺延的片段在锁着的轨道上（${rip.locked.join('、')}）：先解锁，或者 place:"overlay"`, assetId }
  useEditor.setState({ project: mapTimeline(project, timeline.id, tl => syncTimelineTracks({
    ...tl, clips: rip.clips, filmEdits: shiftFilmEdits(tl, point.at, frames, rip.moved)
  })) })
  const placed = deps.placeAssetOnTrack(assetId, point.trackId, point.at, timeline.id)
  if (placed.ok && placed.startFrame !== point.at) {
    useEditor.setState({ project })
    return { ok: false, assetId, message: '片头未落在预定剪点，已恢复原时间线。请检查目标轨的可用位置' }
  }
  if (!placed.ok) {
    // 没放上去就把顺延还原（顺延和落轨在同一个同步块里，回到顺延前那份就行）
    useEditor.setState({ project })
    return { ok: false, message: `没放上去（时间线已经还原）：${placed.message}`, assetId }
  }
  useEditor.getState().selectClip(placed.clipId)
  return {
    ok: true,
    message: `插在 ${r2(point.at / fps)} 秒，后面 ${rip.moved.size} 个片段一起顺延 ${r2(frames / fps)} 秒`,
    clipId: placed.clipId,
    assetId,
    startSec: r2(placed.startFrame / fps),
    durationSec: r2(placed.durationFrames / fps),
    ...(point.note ? { 提醒: point.note } : {}),
    ...(rip.untouched.length ? { 没跟着挪: `${[...new Set(rip.untouched)].slice(0, 6).join('、')}（跨过插入点，比如更早开始的配乐，没动）` } : {}),
    ...(res.声音 ? { 声音: res.声音 } : {})
  }
}

/** 盖在上面：新建一条视频轨（在现有画面轨上面），放在 startSec */
export async function placeOverlay(sceneId: string, startSec: number, timelineId: string, deps: MahjongToolDeps): Promise<Raw> {
  const res = JSON.parse((await deps.render({ sceneId, place: 'none', wait: true })).content) as Raw
  if (!res.ok || typeof res.assetId !== 'string') return { ok: false, message: `渲染没成功：${str(res.message) || '未知原因'}`, 渲染: res }
  const state = useEditor.getState()
  const before = state.project
  const timeline = before.timelines.find(item => item.id === timelineId)
  if (!timeline || before.activeTimelineId !== timelineId || !before.assets.some(a => a.id === res.assetId)) {
    return { ok: false, assetId: res.assetId, message: '原时间线已切换、关闭或素材失效，未创建叠放轨道' }
  }
  const fps = Math.max(1, before.fps)
  const trackId = state.addTrack('video', timeline.id)
  if (!trackId) return { ok: false, message: '新建视频轨失败：已经渲染进素材库（place_asset 自己放）', assetId: res.assetId }
  const placed = deps.placeAssetOnTrack(res.assetId, trackId, Math.round(Math.max(0, startSec) * fps), timeline.id)
  if (!placed.ok) {
    useEditor.setState({ project: before })
    return { ok: false, message: `${placed.message}（新建的轨道已收掉）`, assetId: res.assetId }
  }
  useEditor.getState().selectClip(placed.clipId)
  return {
    ok: true,
    message: `盖在 ${r2(placed.startFrame / fps)} 秒（新的一条视频轨，下面的画面没动）`,
    clipId: placed.clipId,
    assetId: res.assetId,
    trackId,
    startSec: r2(placed.startFrame / fps),
    durationSec: r2(placed.durationFrames / fps),
    ...(res.声音 ? { 声音: res.声音 } : {})
  }
}

/** 这个场景渲出来的片段在不在时间线上 */
export function sceneOnTimeline(sceneId: string): boolean {
  const project = useEditor.getState().project
  const ids = new Set(project.assets.filter((a) => a.mgScene?.id === sceneId).map((a) => a.id))
  return project.timelines.some((tl) => tl.clips.some((c) => ids.has(c.assetId)))
}

export function hashSeed(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return (h % 99991) + 1
}

// ── 主流程 ──────────────────────────────────────────────────────────

async function makeScene(args: Raw, deps: MahjongToolDeps): Promise<AgentToolResult> {
  const project = useEditor.getState().project
  const sceneId = str(args.sceneId)
  const style = args.style === undefined || args.style === '' ? MAHJONG_STYLES[0] : resolveMahjongStyle(args.style)
  if (!style) return fail(`没有风格「${String(args.style)}」：mahjong_reference 看全部（mj-slide 平移揭幕、mj-roll 翻滚、mj-flip 翻牌、mj-mosaic 牌阵拼图、mj-wall 牌墙开门…）`)
  const { cfg, bad } = mergeMahjongOptions(style, args.options)
  if (bad.length) return fail(`options 里有不认识的：${bad.join('；')}`)
  const duration = num(args.duration)
  if (duration !== undefined && (duration < MAHJONG_MIN_SEC || duration > MAHJONG_MAX_SEC)) return fail(`duration=${duration} 不合适（${MAHJONG_MIN_SEC}–${MAHJONG_MAX_SEC} 秒）`)
  const sfx = args.sfx === false ? 'off' : str(args.sfx) || 'sparse'
  if (!['off', 'sparse', 'normal'].includes(sfx)) return fail(`sfx="${String(args.sfx)}" 不认识：sparse（默认）/ normal / off`)
  const musicRaw = args.music === false ? 'none' : str(args.music)
  let music = 'none'
  if (musicRaw && !['none', 'off', '无', '不要'].includes(musicRaw.toLowerCase())) {
    const m = matchMusicStyle(musicRaw)
    if (!m) return fail(`music="${musicRaw}" 不认识：${MG_MUSIC_STYLES.map((s) => `${s.id} ${s.label}`).join(' / ')} / none`)
    music = m.id
  }
  const placeArg = str(args.place)
  if (placeArg && !['insert', 'overlay', 'append', 'none'].includes(placeArg)) return fail(`place="${placeArg}" 不认识：insert（默认，插进去、后面顺延）/ overlay / append / none`)
  const startSec = num(args.startSec)
  if (startSec !== undefined && startSec < 0) return fail(`startSec=${startSec} 不能是负数`)
  const font = str(args.font)
  if (font && !INTRO_FONTS.some((f) => f.key === font)) return fail(`font="${font}" 不认识：${INTRO_FONTS.map((f) => `${f.key} ${f.name}`).join(' / ')}`)
  const colorsIn = args.colors && typeof args.colors === 'object' ? (args.colors as Raw) : {}
  const colors: Raw = {}
  for (const k of ['title', 'accent']) {
    const v = str(colorsIn[k])
    if (v && !HEX.test(v)) return fail(`colors.${k}="${v}" 要写 #rrggbb`)
    if (v) colors[k] = v
  }

  // ① 素材（只带这种风格用得上的那几个，多的不加载）
  const picked = pickMedia(args)
  if (!picked.ok) return picked.result
  const title = str(args.title).slice(0, 40)
  const subtitle = str(args.subtitle).slice(0, 60)
  const plan0 = planMahjong({ style, cfg, mediaCount: picked.list.length, duration, title, sfx: sfx as 'off' | 'sparse' | 'normal', sfxGain: num(args.sfxGain) })
  const used = picked.list.slice(0, Math.max(1, Math.min(picked.list.length, plan0.marks.length)))
  const assetUrls: Record<string, string> = {}
  const assetIds: Record<string, string> = {}
  let videos = 0
  const media = used.map((p, i) => {
    const key = `m${i + 1}`
    const isVideo = p.asset.kind === 'video'
    if (isVideo) videos += 1
    // 视频优先用代理（全关键帧小文件，逐帧对齐快得多）
    const file = isVideo && p.asset.proxyPath ? p.asset.proxyPath : p.asset.path
    assetUrls[key] = window.desktop.toMediaUrl(file)
    assetIds[key] = p.asset.id
    const w = p.asset.width ?? 0
    const h = p.asset.height ?? 0
    return {
      key,
      kind: isVideo ? 'video' : 'image',
      ...(w > 0 && h > 0 ? { aspect: Math.round((w / h) * 10000) / 10000 } : {}),
      ...(p.focus ? { focus: p.focus } : {}),
      ...(isVideo && p.from > 0 ? { from: r2(p.from) } : {})
    }
  })
  // 素材个数变了（多的没用上）时间规划不变：轮数只看素材个数和风格，用上的个数 = 轮数
  const plan = used.length === picked.list.length ? plan0 : planMahjong({ style, cfg, mediaCount: used.length, duration, title, sfx: sfx as 'off' | 'sparse' | 'normal', sfxGain: num(args.sfxGain) })

  /**
   * 画幅 / 帧率 / 种子来自大模型，要夹到合法范围：0、负数、小数、奇数宽高或 20000 这种值原样写进场景，
   * 渲染时要么除以 0（fps=0）、要么开一块超大画布、要么编码器拒收奇数宽高。
   */
  const even = (value: number): number => Math.max(64, Math.min(4096, Math.round(value / 2) * 2))
  const width = even(num(args.width) ?? project.width)
  const height = even(num(args.height) ?? project.height)
  const fps = Math.min(120, Math.max(1, Math.round(num(args.fps) ?? project.fps)))
  const seed = Math.abs(Math.trunc(num(args.seed) ?? hashSeed(used.map((p) => p.asset.id).join('|') + style.key))) % 1_000_000_000 || 1
  const intro: Raw = {
    family: 'mahjong',
    style: style.key,
    cfg,
    plan,
    media,
    ...(title ? { title } : {}),
    ...(subtitle ? { subtitle } : {}),
    ...(font ? { font } : {}),
    ...(Object.keys(colors).length ? { colors } : {}),
    seed,
    music,
    sfx
  }

  // 提醒（不挡）
  const tips: string[] = [...plan0.notes.filter((n) => !n.includes('只用前')), ...picked.notes]
  if (picked.list.length > used.length) tips.push(`「${style.name}」排了 ${plan.marks.length} 轮，只用了前 ${used.length} 个素材（多的没用上：要都用就换素材多的风格，或者分两段做）`)
  if ([...title].length > 12) tips.push(`标题 ${[...title].length} 个字偏长（会折行 / 缩小），2–10 个字最好`)
  if (videos) tips.push(`用了 ${videos} 个视频素材：渲染时逐帧对齐，比图片慢一些${used.some((p) => p.asset.kind === 'video' && !p.asset.proxyPath) ? '（有的视频没有代理，长 GOP 原片会更慢）' : ''}`)
  const landscapeMedia = used.filter((p) => (p.asset.width ?? 0) > (p.asset.height ?? 0) * 1.2).length
  if (landscapeMedia && ['walk', 'train', 'stamp', 'flip', 'spin', 'air', 'shell', 'circle', 'huarong', 'wind'].includes(String(cfg.seq)) && !used.some((p) => p.focus)) {
    tips.push(`有 ${landscapeMedia} 个横着拍的素材：地面格 / 牌面嵌片是竖的，两边会裁掉，看拼图确认主体在不在（不在就给 focus）`)
  }

  // ② 存场景
  const name = str(args.name) || `麻将·${style.name}${title ? `·${title}` : ''}`.slice(0, 40)
  const saved = await window.desktop.mgSceneSave({
    id: sceneId || undefined,
    name,
    html: MAHJONG_SCENE_HTML,
    duration: plan.total,
    width,
    height,
    fps,
    transparent: false,
    seed,
    params: { intro, __assets: assetUrls, __assetIds: assetIds },
    notes: `麻将（${style.key} ${style.name}）：${media.length} 个素材 / ${plan.marks.length} 轮 / ${plan.total} 秒`
  })
  if (!saved.ok) return fail(saved.message)
  const meta = saved.meta

  // ③ 抽帧
  const times = plan.samples.map((s) => s.t)
  const probe = await window.desktop.mgSceneFrames({ id: meta.id, times, autoTimes: true, maxSide: 480, format: 'jpeg' })
  if (!probe.ok) return fail(`场景已保存（${meta.id}），但加载失败：${probe.message}`, { sceneId: meta.id })
  const extra = (probe.info.extra ?? null) as Raw | null
  const engineSets = (Array.isArray(extra?.sampleSets) ? (extra?.sampleSets as SampleSet[]) : plan.samples.map((s, i) => ({ shot: i, times: [s.t], calm: s.t, labels: [s.label] }))).filter((g) => g && Array.isArray(g.times))
  const sample = probe.images.map((im) => r2(im.t))
  const raw: AgentImagePart[] = probe.images.map((im) => ({ mime: im.mime === 'image/png' ? 'image/png' : 'image/jpeg', data: im.data }))
  const sheet = await contactSheets(raw, sample, engineSets, (g, t) => `${g.labels?.[g.times.indexOf(t)] ?? ''} · ${t.toFixed(2)}s`)
  const runtimeErrors = (probe.errors ?? []).slice(0, 6).map((e) => `[${e.kind}] ${e.message}`)

  const groupName = MAHJONG_GROUPS.find((g) => g.key === style.group)?.name ?? style.group
  const out: Raw = {
    ok: true,
    sceneId: meta.id,
    version: meta.version,
    风格: `${style.key} ${groupName} · ${style.name}`,
    画面: style.desc,
    参数: cfg,
    画幅: `${width}×${height}`,
    素材: `${picked.from}，用了 ${media.length} 个（${media.map((m, i) => `${i + 1}.${used[i]?.asset.name ?? ''}${m.kind === 'video' ? '（视频）' : ''}`).join('、')}）`,
    时长: plan.total,
    每一轮: plan.marks.map((m, k) => `${k + 1}. ${m.at}–${m.end}s 亮出第 ${m.media + 1} 个`).join('；'),
    结尾: cfg.finale === 'hold' ? `${plan.beats.finale.at}s 起停在牌桌上` : `${plan.beats.spread.at}–${plan.beats.spread.end}s 第 ${(plan.marks[plan.marks.length - 1]?.media ?? 0) + 1} 个素材铺满整屏`,
    标题: title ? `「${title}」${subtitle ? ` / ${subtitle}` : ''}${plan.title ? `（${plan.title.at}–${plan.title.end}s）` : ''}` : '没有（title 可以加）',
    声音: sfx === 'off' ? '不配音效' : `音效 ${plan.cues.length} 个（${[...new Set(plan.cues.map((c) => c.why))].join('、')}）${music !== 'none' ? `，配乐 ${music}` : ''}`,
    抽帧时间点: sample,
    ...(tips.length ? { 提醒: tips } : {}),
    ...(runtimeErrors.length ? { 运行时报错: runtimeErrors } : {}),
    下一步:
      '看拼图：素材格 / 牌面里主体有没有被裁掉（media 的 focus 调）、标题读不读得出、最后停在哪个素材上；要改就带 sceneId 再调（换 style / options / 素材顺序）。' +
      '满意了传 render:true（默认插在 startSec，不给 = 正片最前面，后面顺延；place 可以改 overlay / append / none）'
  }
  if (args.render === true) {
    const place = placeArg || (sceneId && sceneOnTimeline(meta.id) ? 'replace' : 'insert')
    let r: Raw
    if (place === 'insert') r = await placeInsert(meta.id, project.activeTimelineId, startSec, deps)
    else if (place === 'overlay') r = await placeOverlay(meta.id, startSec ?? 0, project.activeTimelineId, deps)
    else {
      r = JSON.parse((await deps.render({ sceneId: meta.id, wait: args.wait === true || place === 'replace', place })).content) as Raw
      if (place === 'replace') r.提醒 = '替换了时间线上的旧片段；长度变了的话后面的内容没有跟着挪（read_timeline 看一下，必要时 move_clip）'
    }
    return { content: JSON.stringify(scenePlacementResult(out, r)), images: sheet.images }
  }
  return { content: JSON.stringify(out), images: sheet.images }
}

// ── 入口 ────────────────────────────────────────────────────────────

export async function runMahjongTool(name: string, args: Raw, deps: MahjongToolDeps): Promise<AgentToolResult | null> {
  if (name === 'mahjong_reference') return reference(args)
  if (name === 'make_mahjong_scene') return makeScene(args, deps)
  return null
}
