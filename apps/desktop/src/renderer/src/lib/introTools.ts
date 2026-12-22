/**
 * 片头的两个工具：
 *
 * - intro_reference：手册（六组 141 种风格怎么挑、能单独换的参数、素材怎么给、标题、时长、放法、声音）；
 * - make_intro_scene：风格 + 素材库里的图片 / 视频 + 标题 → 时间规划（shared/introType.ts 的 planIntro）→ 存成 MG 场景
 *   （三维引擎 resources/mg/kit/intro3d.js，素材按 kb-media 地址放进 params.__assets）→ 抽帧拼图给模型看 →
 *   （render:true）渲成片段放上时间线：默认插在正片最前面、后面所有内容一起顺延（口播不丢）。
 */
import { assetIdsInFolder, findAssetFolder, folderPathLabel, getTimeline, mapTimeline, syncTimelineTracks, type Asset, type Clip, type Project, type Timeline } from '@kb/project-schema'
import type { AgentImagePart } from '../../../shared/agentChat'
import {
  INTRO_CARD_BACKS,
  INTRO_CROWDS,
  INTRO_FAMILIES,
  INTRO_FIGURES,
  INTRO_FINDER_FRAMES,
  INTRO_FINDER_LAYOUTS,
  INTRO_FINDER_VIEWFINDERS,
  INTRO_FLOORS,
  INTRO_FONTS,
  INTRO_MAX_MEDIA,
  INTRO_MAX_SEC,
  INTRO_MIN_SEC,
  INTRO_OPTION_KEYS,
  INTRO_REVEALS,
  INTRO_SCENE_HTML,
  INTRO_SHOTS,
  INTRO_SKINS,
  INTRO_STOCKS,
  INTRO_STYLES,
  INTRO_TABLES,
  INTRO_TRIMS,
  INTRO_VIEWFINDERS,
  mergeIntroOptions,
  planIntro,
  resolveIntroStyle,
  type IntroStyle
} from '../../../shared/introType'
import { MG_MUSIC_STYLES, matchMusicStyle } from '../../../shared/mgMusicStyles'
import { useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { rippleClips } from './matchCutTools'
import { contactSheets, type SampleSet } from './reelSceneTools'

type Raw = Record<string, unknown>

export const INTRO_TOOL_NAMES: ReadonlySet<string> = new Set(['intro_reference', 'make_intro_scene'])

export type IntroToolDeps = {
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

/** 片头标题偏不偏长：西文按单词数（地面大字常写一整句英文），中文按字数 */
function titleTooLong(title: string): boolean {
  return /\s/.test(title) ? title.split(/\s+/).filter(Boolean).length > 8 : [...title].length > 12
}

function reference(args: Raw): AgentToolResult {
  const fam = str(args.family)
  const pick = (s: IntroStyle): Raw => ({ style: s.key, 名字: s.name, 画面: s.desc })
  const groups = INTRO_FAMILIES.map((f) => ({
    组: `${f.key} ${f.name}`,
    画面: f.desc,
    默认时长: `${f.sec} 秒`,
    素材: f.media,
    风格: !fam || fam === f.key ? INTRO_STYLES.filter((s) => s.family === f.key).map(pick) : `${INTRO_STYLES.filter((s) => s.family === f.key).length} 种（family:"${f.key}" 看全部）`
  }))
  return json({
    ok: true,
    这是什么:
      '片头：真三维引擎（three.js：PBR 材质、环境反射、方向光阴影、透视镜头、着色器后期）做的片头动画，渲成一条视频片段放在正片最前面。' +
      '六组：取景胶片（画一整台老相机：机身 + 取景器 + 胶片）/ 取景传送带（不画相机：主画面就是取景器里看到的画面，一条胶片像传送带一样走）/ ' +
      '拼图（真拼图块飞来拼好）/ 扑克牌（扇形展开、合上、再展开换成素材）/ 快切（越切越快、标题砸进来）/ ' +
      '地面大字（低模小人在地面上往前走，标题像印在地上一样，人从字上走过去）。' +
      '横屏竖屏都行（跟着工程画幅）；素材用图片或视频都行（地面大字可以不给素材）。',
    六组: groups,
    怎么挑:
      '用户说「取景器效果 / 取景框 / 胶片传送带 / 录像界面」、要的是画面本身像在相机取景器里看、下面一条胶片在走 → 取景传送带（fd-classic 数码录像、fd-mirrorless 微单、fd-phone 手机录像、' +
      'fd-stack 上取景下胶片、fd-tilt 斜看传送带、fd-dual 上下双胶片、fd-bw 黑白纪实）；要干净的（取景器就是一块带框的画面，没有 REC / 时码，胶片在框外、二维平面）→ ' +
      '取景传送带 · 简洁 fd-frame-*（上下：fd-frame-down 上框下胶片、fd-frame-up、fd-frame-sandwich 上下夹框；左右：fd-frame-right 左框右胶片、fd-frame-left、fd-frame-sides；' +
      '框的样子：fd-frame-white 宽白边、fd-frame-round 圆角、fd-frame-double 双线、fd-frame-corners 四角标；浅色 fd-frame-light）；要看到整台复古相机（机身皮纹、铭牌、转盘）才用取景胶片 vf-*；' +
      '旅行 / vlog / 回忆 / 摄影 / 电影感 → 取景传送带或取景胶片（经典旁轴 vf-classic、电影摄影机 vf-cine、数码录像 vf-camcorder、复古棕褐 vf-sepia）；' +
      '一张主图有冲击力、讲「拼出全貌」「真相」→ 拼图（pz-ltr / pz-scatter / pz-last）；多张照片做合集 → 一图一块 pz-wall；' +
      '魔术 / 揭晓 / 盘点 / 抽奖 / 综艺 → 扑克牌（cd-fan 经典、cd-pick 抽一张推满、cd-flush 同花顺）；' +
      '节奏快、运动 / 潮流 / 预告 / 卡点 → 快切（ct-flash / ct-punch / ct-glitch / ct-whip / ct-slam）；' +
      '一句话的主题 / 品牌口号 / 展览 / 城市 / 人生感悟、「出发」「向前走」这类、没有合适素材也想要一个有质感的开场 → 地面大字（wk-museum 美术馆大字、wk-ink 一字一印、wk-trail 人过字显、wk-crane 贴地升起、wk-dive 俯冲进字接正片）。',
    能单独换的参数: Object.fromEntries(
      Object.entries(INTRO_OPTION_KEYS).map(([k, v]) => [
        k,
        `${v.desc}（${v.families.join(' / ')}）：${v.values.join(' / ')}${v.byFamily ? Object.entries(v.byFamily).map(([f, vals]) => `；${f} 只收 ${(vals ?? []).join(' / ')}`).join('') : ''}`
      ])
    ),
    选项说明: {
      机身材质: INTRO_SKINS.map((x) => `${x.key} ${x.name}`).join('、'),
      饰条: INTRO_TRIMS.map((x) => `${x.key} ${x.name}`).join('、'),
      取景器: INTRO_VIEWFINDERS.map((x) => `${x.key} ${x.name}：${x.desc}`),
      取景传送带的取景标记: INTRO_FINDER_VIEWFINDERS.map((x) => `${x.key} ${x.name}：${x.desc}`),
      取景传送带版式: INTRO_FINDER_LAYOUTS.map((x) => `${x.key} ${x.name}`).join('、'),
      取景传送带的取景框: `${INTRO_FINDER_FRAMES.map((x) => `${x.key} ${x.name}`).join('、')}（颜色 colors.frame；背景要纯色给 colors.bg）`,
      取景传送带二维款: 'belt:"flat" = 胶片是一条平的带子（不受光、没有反光 / 滚轴 / 影子），镜头不晃、画面没有暗角；配 vf:"clean"（不要取景标记）+ frame 就是简洁款',
      取景传送带画幅: '横屏 / 竖屏 / 方屏 / 4:5 / 4:3 / 21:9 都自适应；竖屏和 4:5 放不下左右版式，side 系列自动换成对应的上下版式；胶片每一格的宽高比跟着取景画面走',
      胶片: INTRO_STOCKS.map((x) => `${x.key} ${x.name}：${x.desc}`),
      桌面: INTRO_TABLES.map((x) => `${x.key} ${x.name}`).join('、'),
      牌背: INTRO_CARD_BACKS.map((x) => `${x.key} ${x.name}`).join('、'),
      标题字体: INTRO_FONTS.map((x) => `${x.key} ${x.name}`).join('、'),
      地面: INTRO_FLOORS.map((x) => `${x.key} ${x.name}`).join('、'),
      行人: INTRO_CROWDS.map((x) => `${x.key} ${x.name}：${x.desc}`),
      小人穿着: INTRO_FIGURES.map((x) => `${x.key} ${x.name}`).join('、'),
      字怎么出来: INTRO_REVEALS.map((x) => `${x.key} ${x.name}`).join('、'),
      地面大字镜头: INTRO_SHOTS.map((x) => `${x.key} ${x.name}`).join('、')
    },
    素材怎么给: {
      点名: 'media:[{ asset:"素材 id", focus:[0.5, 0.4], from: 3 }]（按给的顺序；图片、视频都行；from = 视频从第几秒开始用；focus = 裁切时保住的点）；也可以只写 id 字符串',
      一个文件夹: 'folder:"素材文件夹名"（里面的图片和视频按导入顺序）',
      全部: `都不给 = 素材库里的图片和视频（最多 ${INTRO_MAX_MEDIA} 个）`,
      多少个:
        '取景胶片 / 取景传送带 3–8 个最好（胶片每格一个、取景器里放走到片门那一格）；拼图一般只用第一个（一图一块 / 接力要 3 个以上）；扑克每张牌一个（不够轮着用）；快切 5–12 个（越多越好）；' +
        '地面大字可以一个都不给（素材库空着也行），只有 finale:"fill"（俯冲进字里接正片）用第 1 个素材',
      视频: '视频按场景时间逐帧对齐（有代理就用代理，渲染快）。长视频只用开头几秒（from 指定起点）'
    },
    标题:
      'title = 片头标题（建议 2–10 个字，最多两行）；subtitle = 一行小字（日期 / 账号名）。' +
      '取景胶片刻在机身铭牌上（没地方放铭牌的版式、或者 outro:"pull" 时显示在画面上）；取景传送带显示在取景画面上（胶片退场前淡掉，outro:"hold" 一直在）；拼图拼好后出在下方；扑克在牌的上方 / 下方；快切最后砸进来（最好有标题）；' +
      '地面大字一定要有 title：标题就是印在地上的那几个大字（默认博物馆那种衬线字，中文 2–8 个字、英文一整句会折两行），subtitle 是下面一行字距拉开的小字；font 可以换。' +
      'brand = 取景胶片铭牌上那一行小字（默认 KB · 9527，可以写账号名）。colors:{ title, accent } 改标题颜色；取景传送带还认 colors.frame（取景框颜色）、colors.bg（背景纯色）。',
    时长: `duration 秒（${INTRO_MIN_SEC}–${INTRO_MAX_SEC}，默认按组：取景 6.5 / 取景传送带 6.5 / 拼图 6 / 扑克 6.5 / 快切 5 / 地面大字 7）；越短越快`,
    结尾交接:
      '取景胶片推进取景器、取景传送带胶片退场取景器铺满（outro:"fill"）、拼图接缝消失、扑克抽牌推满、快切停在最后一张、地面大字 finale:"fill" 俯冲进字里 —— 最后几帧是那个素材原样铺满（不受光、不调色），接正片不跳。' +
      '取景 outro:"pull"、取景传送带 outro:"hold"、扑克 finale:"hold"、地面大字默认的 finale:"hold" 这类停在整体画面上',
    放法: {
      insert: '默认：插在正片最前面（最早那段画面的位置），后面所有内容（字幕、配音、B-roll、音效）一起往后顺延片头那么长',
      overlay: '放在 startSec（默认 0）的上层轨道，盖在正片开头上（正片不动；适合片头本来就有一段空白）',
      append: '接在时间线最后',
      none: '只渲染导入素材库，不放上时间线',
      再做一次: '带 sceneId 改：已经在时间线上的那段会被替换（长度变了后面的内容不会自动再挪，返回里会说）'
    },
    声音: {
      音效: 'sfx：sparse（默认：过片咔哒 / 快门 / 拼图落下 / 发牌 / 每一刀）/ normal（再密一点）/ off；sfxGain 整体音量 dB（默认 -10）',
      配乐: `music 默认不配（片头一般接正片的配乐）；要配就给风格 id（${MG_MUSIC_STYLES.map((s) => s.id).join(' / ')}）`
    },
    写法: {
      取景器传送带: { style: 'fd-classic', media: ['素材id1', '素材id2', '素材id3', '素材id4'], title: '周末去哪玩' },
      微单取景换版式: { style: 'fd-mirrorless', media: ['id1', 'id2', 'id3'], title: '城市漫游', options: { layout: 'stack', bg: 'blur', belt: 'tilt' } },
      简洁左右版: { style: 'fd-frame-right', media: ['id1', 'id2', 'id3', 'id4'], title: '周末日常', options: { frame: 'round' }, colors: { frame: '#ffffff', bg: '#1b1d22' } },
      旅行vlog: { style: 'vf-classic', media: ['素材id1', '素材id2', '素材id3', '素材id4'], title: '川西七日', subtitle: '2026.10', brand: '@小美旅行' },
      拼图揭晓: { style: 'pz-last', media: ['主图id'], title: '真相只有一个' },
      扑克盘点: { style: 'cd-fan', media: ['id1', 'id2', 'id3', 'id4', 'id5'], title: '年度五大爆款', options: { back: 'black-gold', table: 'velvet' } },
      快切预告: { style: 'ct-punch', folder: '预告素材', title: '下周见', duration: 4 },
      地面大字: { style: 'wk-museum', title: '一路向前', subtitle: 'KEEP WALKING', options: { floor: 'mint', crowd: 'parade' } },
      地面大字接正片: { style: 'wk-dive', media: ['正片第一个画面的素材id'], title: '城市漫游指南' }
    },
    注意: [
      '先 make_intro_scene 看返回的抽帧拼图：标题读不读得出、主体有没有被裁掉（focus 调）、取景器里的画面清不清楚',
      '一个片头 15 秒以内；要更长的段落用回忆录 / 图文片',
      '不要给片头再套 add_motion 的入场 / 转场：镜头和转场已经是它自己的'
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

/** optional = 这一组可以不用素材（地面大字）：没点名、素材库 / 文件夹里也没有时返回空列表，不报错 */
function pickMedia(args: Raw, optional = false): { ok: true; list: PickedMedia[]; from: string; notes: string[] } | { ok: false; result: AgentToolResult } {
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
        errors.push(`media 第 ${k + 1} 个：「${asset.name}」是 ${asset.kind}，片头只收图片和视频`)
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
    if (!pool.length && optional) return { ok: true, list: [], from: '没有用素材', notes }
    if (!pool.length) {
      return {
        ok: false,
        result: fail(folderRef ? `文件夹「${folderRef}」里没有图片或视频` : '素材库里没有图片或视频：先导入（import_media），或者 media 点名', { 怎么办: 'media:["素材id1","素材id2"]；或 folder:"文件夹名"' })
      }
    }
    list = pool.map((asset) => ({ asset, from: 0 }))
  }
  if (errors.length) return { ok: false, result: fail(`素材有 ${errors.length} 处问题，一处都没落地`, { 问题: errors.slice(0, 12) }) }
  if (!list.length && !optional) return { ok: false, result: fail('没有素材：media 点名、folder 给文件夹，或者先导入') }
  if (list.length > INTRO_MAX_MEDIA) {
    notes.push(`素材有 ${list.length} 个，只用了前 ${INTRO_MAX_MEDIA} 个`)
    list = list.slice(0, INTRO_MAX_MEDIA)
  }
  return { ok: true, list, from, notes }
}

// ── 放上时间线 ──────────────────────────────────────────────────────

const pictureAsset = (project: Project, clip: Clip): boolean => {
  const a = project.assets.find((x) => x.id === clip.assetId)
  return Boolean(a && clip.hasVideo && (a.kind === 'video' || a.kind === 'image'))
}

/** 正片开头：最早的那段画面（同一帧开始的取最下面那条轨），没有画面就第一条视频轨的 0 帧 */
function insertPoint(project: Project, timeline: Timeline): { at: number; trackId: string } | null {
  let best: Clip | null = null
  for (const clip of timeline.clips) {
    const track = timeline.tracks.find((t) => t.id === clip.trackId)
    if (!track || track.kind === 'audio' || track.kind === 'subtitle' || clip.hidden || !pictureAsset(project, clip)) continue
    if (!best || clip.startFrame < best.startFrame) best = clip
  }
  if (best) return { at: best.startFrame, trackId: best.trackId }
  const track = [...timeline.tracks].reverse().find((t) => t.kind === 'video' || t.kind === 'mixed')
  return track ? { at: 0, trackId: track.id } : null
}

async function placeInsert(sceneId: string, timelineId: string, deps: IntroToolDeps): Promise<Raw> {
  const res = JSON.parse((await deps.render({ sceneId, place: 'none', wait: true })).content) as Raw
  if (!res.ok || typeof res.assetId !== 'string') return { ok: false, message: `渲染没成功：${str(res.message) || '未知原因'}`, 渲染: res }
  const assetId = res.assetId
  const state = useEditor.getState()
  const project = state.project
  // 用开始做片头时的那条时间线：渲染要几十秒，期间用户切到别的时间线，片头不该跟着落到那条上
  const timeline = project.timelines.find((item) => item.id === timelineId) ?? getTimeline(project)
  const asset = project.assets.find((a) => a.id === assetId)
  if (!asset) return { ok: false, message: '渲染好的片段没在素材库里找到' }
  const point = insertPoint(project, timeline)
  if (!point) return { ok: false, message: '时间线上没有视频轨：已经渲染进素材库（place_asset 自己放）', assetId }
  const fps = Math.max(1, project.fps)
  const frames = Math.max(1, asset.durationFrames || Math.round(asset.durationSec * fps))
  const rip = rippleClips(project, timeline, point.at, frames, new Set())
  if (rip.locked.length) return { ok: false, message: `要顺延的片段在锁着的轨道上（${rip.locked.join('、')}）：先解锁，或者 place:"overlay"`, assetId }
  useEditor.setState({ project: mapTimeline(project, timeline.id, (tl) => syncTimelineTracks({ ...tl, clips: rip.clips })) })
  const placed = deps.placeAssetOnTrack(assetId, point.trackId, point.at, timeline.id)
  if (!placed.ok) {
    /**
     * 片头没放上去就把顺延还原：原来只回一句「顺延好了但片头没放上去」，时间线开头留下一段和片头等长的空档，
     * 用户得自己一段段挪回去。顺延和放片头之间是同一个同步块，没有别的改动插进来，直接回到顺延前那份就行
     * （同在这次工具调用的撤销分组里，撤销一步照样回到最初）。
     */
    useEditor.setState({ project })
    return { ok: false, message: `片头没放上去（时间线已经还原）：${placed.message}`, assetId }
  }
  useEditor.getState().selectClip(placed.clipId)
  return {
    ok: true,
    message: `片头插在 ${r2(point.at / fps)} 秒，后面 ${rip.moved.size} 个片段一起顺延 ${r2(frames / fps)} 秒`,
    clipId: placed.clipId,
    assetId,
    startSec: r2(placed.startFrame / fps),
    durationSec: r2(placed.durationFrames / fps),
    ...(rip.untouched.length ? { 没跟着挪: `${[...new Set(rip.untouched)].slice(0, 6).join('、')}（跨过插入点，比如更早开始的配乐，没动）` } : {}),
    ...(res.声音 ? { 声音: res.声音 } : {})
  }
}

// ── 主流程 ──────────────────────────────────────────────────────────

async function makeScene(args: Raw, deps: IntroToolDeps): Promise<AgentToolResult> {
  const project = useEditor.getState().project
  const sceneId = str(args.sceneId)
  const style = args.style === undefined || args.style === '' ? INTRO_STYLES[0] : resolveIntroStyle(args.style)
  if (!style) return fail(`没有风格「${String(args.style)}」：intro_reference 看全部（六组：vf-* 取景胶片 / fd-* 取景传送带 / pz-* 拼图 / cd-* 扑克牌 / ct-* 快切 / wk-* 地面大字）`)
  const { cfg, bad } = mergeIntroOptions(style, args.options)
  if (bad.length) return fail(`options 里有不认识的：${bad.join('；')}`)
  const walk = style.family === 'walk'
  if (walk && !str(args.title)) return fail('地面大字要 title：地上印的就是标题（中文 2–8 个字最好，英文一整句会折两行），subtitle 是下面一行小字')
  const duration = num(args.duration)
  if (duration !== undefined && (duration < INTRO_MIN_SEC || duration > INTRO_MAX_SEC)) return fail(`duration=${duration} 不合适（片头 ${INTRO_MIN_SEC}–${INTRO_MAX_SEC} 秒）`)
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
  if (placeArg && !['insert', 'overlay', 'append', 'none'].includes(placeArg)) return fail(`place="${placeArg}" 不认识：insert（默认，插在正片前面、后面顺延）/ overlay / append / none`)
  const font = str(args.font)
  if (font && !INTRO_FONTS.some((f) => f.key === font)) return fail(`font="${font}" 不认识：${INTRO_FONTS.map((f) => `${f.key} ${f.name}`).join(' / ')}`)
  const colorsIn = args.colors && typeof args.colors === 'object' ? (args.colors as Raw) : {}
  const colors: Raw = {}
  // frame / bg 只有取景传送带用（取景框颜色、背景纯色），别的组给了也不影响
  for (const k of ['title', 'accent', 'frame', 'bg']) {
    const v = str(colorsIn[k])
    if (v && !HEX.test(v)) return fail(`colors.${k}="${v}" 要写 #rrggbb`)
    if (v) colors[k] = v
  }

  // ① 素材（地面大字可以不给；不推满的话一个都不放进场景，免得白加载）
  const picked = pickMedia(args, walk)
  if (!picked.ok) return picked.result
  const assetUrls: Record<string, string> = {}
  const assetIds: Record<string, string> = {}
  let videos = 0
  const used = walk ? (cfg.finale === 'fill' ? picked.list.slice(0, 1) : []) : picked.list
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

  // ② 时间规划
  const title = str(args.title).slice(0, 40)
  const subtitle = str(args.subtitle).slice(0, 60)
  const walkNotes: string[] = []
  if (walk && cfg.finale === 'fill' && !media.length) {
    cfg.finale = 'hold'
    walkNotes.push('finale:"fill" 要一个素材推满，现在没有素材，按 hold 停在地面大字上（media 点名正片第一个画面就能接上）')
  }
  const plan = planIntro({ style, cfg, mediaCount: media.length, duration, title, subtitle, sfx: sfx as 'off' | 'sparse' | 'normal', sfxGain: num(args.sfxGain) })
  /**
   * 画幅 / 帧率 / 种子来自大模型，要夹到合法范围：0、负数、小数、奇数宽高或 20000 这种值原样写进场景，
   * 渲染时要么除以 0（fps=0）、要么开一块超大画布、要么编码器拒收奇数宽高。
   */
  const even = (value: number): number => Math.max(64, Math.min(4096, Math.round(value / 2) * 2))
  const width = even(num(args.width) ?? project.width)
  const height = even(num(args.height) ?? project.height)
  const fps = Math.min(120, Math.max(1, Math.round(num(args.fps) ?? project.fps)))
  const seed = Math.abs(Math.trunc(num(args.seed) ?? hashSeed(picked.list.map((p) => p.asset.id).join('|') + style.key))) % 1_000_000_000 || 1
  const intro: Raw = {
    family: style.family,
    style: style.key,
    cfg,
    plan,
    media,
    ...(title ? { title } : {}),
    ...(subtitle ? { subtitle } : {}),
    ...(str(args.brand) ? { brand: str(args.brand).slice(0, 24) } : {}),
    ...(font ? { font } : {}),
    ...(Object.keys(colors).length ? { colors } : {}),
    seed,
    music,
    sfx
  }

  // 提醒（不挡）
  const tips: string[] = [...plan.notes, ...picked.notes]
  const M = media.length
  if ((style.family === 'camera' || style.family === 'finder') && M < 3) tips.push(`只有 ${M} 个素材：胶片上每格都是同几张，看得出重复（3–8 个最好）`)
  if (style.family === 'puzzle' && (cfg.multi === 'wall' || cfg.multi === 'chain' || cfg.multi === 'break') && M < 3) tips.push(`「${style.name}」要 3 个以上素材（现在 ${M} 个，会重复用）`)
  if (style.family === 'puzzle' && !cfg.multi && M > 1) tips.push(`拼图只用第 1 个素材（${picked.list[0]?.asset.name ?? ''}）拼整幅；其余的没用上（多张照片用 pz-wall 一图一块）`)
  if (style.family === 'cards' && M < Number(cfg.count || 5)) tips.push(`${cfg.count || 5} 张牌、${M} 个素材：牌面素材轮着用，会重复`)
  if (style.family === 'cuts' && M < 5) tips.push(`快切只有 ${M} 个素材：越切越快时同几张来回闪（5–12 个更好看）`)
  if (style.family === 'cuts' && !title) tips.push('快切最后没有标题砸进来（title 可以加）')
  if (titleTooLong(title)) tips.push(`标题「${title}」偏长（会折行 / 缩小），片头标题中文 2–10 个字、英文 8 个词以内最好`)
  tips.push(...walkNotes)
  if (walk && cfg.finale === 'fill' && picked.list.length > 1) tips.push(`俯冲进字里只用第 1 个素材（${picked.list[0]?.asset.name ?? ''}）铺满接正片，其余的没用上`)
  if (walk && cfg.finale !== 'fill' && picked.list.length && (Array.isArray(args.media) || str(args.folder))) tips.push('这一款停在地面大字上，给的素材没用上（要接到正片画面就 options:{ finale:"fill" } 或用 wk-dive）')
  if (videos) tips.push(`用了 ${videos} 个视频素材：渲染时逐帧对齐，比图片慢一些${used.some((p) => p.asset.kind === 'video' && !p.asset.proxyPath) ? '（有的视频没有代理，长 GOP 原片会更慢）' : ''}`)

  // ③ 存场景
  const name = str(args.name) || `片头·${style.name}${title ? `·${title}` : ''}`.slice(0, 40)
  const saved = await window.desktop.mgSceneSave({
    id: sceneId || undefined,
    name,
    html: INTRO_SCENE_HTML,
    duration: plan.total,
    width,
    height,
    fps,
    transparent: false,
    seed,
    params: { intro, __assets: assetUrls, __assetIds: assetIds },
    notes: `片头（${style.key} ${style.name}）：${M} 个素材 / ${plan.total} 秒`
  })
  if (!saved.ok) return fail(saved.message)
  const meta = saved.meta

  // ④ 抽帧
  const times = plan.samples.map((s) => s.t)
  const probe = await window.desktop.mgSceneFrames({ id: meta.id, times, autoTimes: true, maxSide: 480, format: 'jpeg' })
  if (!probe.ok) return fail(`场景已保存（${meta.id}），但加载失败：${probe.message}`, { sceneId: meta.id })
  const extra = (probe.info.extra ?? null) as Raw | null
  const engineSets = (Array.isArray(extra?.sampleSets) ? (extra?.sampleSets as SampleSet[]) : plan.samples.map((s, i) => ({ shot: i, times: [s.t], calm: s.t, labels: [s.label] }))).filter((g) => g && Array.isArray(g.times))
  const sample = probe.images.map((im) => r2(im.t))
  const raw: AgentImagePart[] = probe.images.map((im) => ({ mime: im.mime === 'image/png' ? 'image/png' : 'image/jpeg', data: im.data }))
  const sheet = await contactSheets(raw, sample, engineSets, (g, t) => `${g.labels?.[g.times.indexOf(t)] ?? ''} · ${t.toFixed(2)}s`)
  const runtimeErrors = (probe.errors ?? []).slice(0, 6).map((e) => `[${e.kind}] ${e.message}`)

  const famName = INTRO_FAMILIES.find((f) => f.key === style.family)?.name ?? style.family
  const out: Raw = {
    ok: true,
    sceneId: meta.id,
    version: meta.version,
    风格: `${style.key} ${famName} · ${style.name}`,
    画面: style.desc,
    参数: cfg,
    画幅: `${width}×${height}`,
    素材: M ? `${picked.from}，用了 ${M} 个（${media.map((m, i) => `${i + 1}.${used[i]?.asset.name ?? ''}${m.kind === 'video' ? '（视频）' : ''}`).join('、')}）` : '没用素材（地上印的是标题）',
    时长: plan.total,
    分段: Object.fromEntries(Object.entries(plan.beats).map(([k, b]) => [k, `${b.at}–${b.end}s`])),
    ...(plan.marks.length ? { [style.family === 'cuts' ? '每一刀' : '换画面']: plan.marks.slice(0, 40).map((m) => `${m.at}s→${m.media + 1}`).join(' ') } : {}),
    标题: title
      ? `「${title}」${subtitle ? ` / ${subtitle}` : ''}${plan.title ? `（${plan.title.at}–${plan.title.end}s${walk ? '，印在地上' : ''}）` : '（这一款刻在机身铭牌上）'}`
      : '没有（title 可以加）',
    声音: sfx === 'off' ? '不配音效' : `音效 ${plan.cues.length} 个（${[...new Set(plan.cues.map((c) => c.why))].join('、')}）${music !== 'none' ? `，配乐 ${music}` : ''}`,
    抽帧时间点: sample,
    ...(tips.length ? { 提醒: tips } : {}),
    ...(runtimeErrors.length ? { 运行时报错: runtimeErrors } : {}),
    下一步:
      (walk
        ? '看拼图：地上的字读不读得出、行人有没有一直挡在字上（换 crowd / seed）、地面配色合不合适（options.floor）；要改就带 sceneId 再调。'
        : '看拼图：标题读不读得出、主体有没有被裁掉（media 的 focus 调）、画面清不清楚；要改就带 sceneId 再调（换 style / options / title / 素材顺序）。') +
      '满意了传 render:true（默认插在正片最前面、后面顺延；place 可以改 overlay / append / none）'
  }
  if (args.render === true) {
    const place = placeArg || (sceneId && sceneOnTimeline(meta.id) ? 'replace' : 'insert')
    let r: Raw
    if (place === 'insert') r = await placeInsert(meta.id, project.activeTimelineId, deps)
    else if (place === 'overlay') r = await placeOverlay(meta.id, num(args.startSec) ?? 0, project.activeTimelineId, deps)
    else {
      r = JSON.parse((await deps.render({ sceneId: meta.id, wait: args.wait === true || place === 'replace', place })).content) as Raw
      if (place === 'replace') r.提醒 = '替换了时间线上的旧片头；长度变了的话后面的内容没有跟着挪（read_timeline 看一下，必要时 move_clip）'
    }
    return { content: JSON.stringify({ ...out, 渲染: r }), images: sheet.images }
  }
  return { content: JSON.stringify(out), images: sheet.images }
}

/** 盖在正片开头：新建一条视频轨（在现有画面轨上面），片头放在 startSec */
async function placeOverlay(sceneId: string, startSec: number, timelineId: string, deps: IntroToolDeps): Promise<Raw> {
  const res = JSON.parse((await deps.render({ sceneId, place: 'none', wait: true })).content) as Raw
  if (!res.ok || typeof res.assetId !== 'string') return { ok: false, message: `渲染没成功：${str(res.message) || '未知原因'}`, 渲染: res }
  const state = useEditor.getState()
  const before = state.project
  // 同 placeInsert：落在开始做片头时的那条时间线上
  const timeline = before.timelines.find((item) => item.id === timelineId) ?? getTimeline(before)
  const fps = Math.max(1, state.project.fps)
  const trackId = state.addTrack('video', timeline.id)
  if (!trackId) return { ok: false, message: '新建视频轨失败：已经渲染进素材库（place_asset 自己放）', assetId: res.assetId }
  const placed = deps.placeAssetOnTrack(res.assetId, trackId, Math.round(Math.max(0, startSec) * fps), timeline.id)
  if (!placed.ok) {
    // 片头没放上去：把刚建的空轨一起收掉（原来留下一条空视频轨）
    useEditor.setState({ project: before })
    return { ok: false, message: `${placed.message}（新建的轨道已收掉）`, assetId: res.assetId }
  }
  useEditor.getState().selectClip(placed.clipId)
  return {
    ok: true,
    message: `片头盖在 ${r2(placed.startFrame / fps)} 秒（新的一条视频轨，正片没动）`,
    clipId: placed.clipId,
    assetId: res.assetId,
    trackId,
    startSec: r2(placed.startFrame / fps),
    durationSec: r2(placed.durationFrames / fps),
    ...(res.声音 ? { 声音: res.声音 } : {})
  }
}

/** 这个场景渲出来的片段在不在时间线上 */
function sceneOnTimeline(sceneId: string): boolean {
  const project = useEditor.getState().project
  const ids = new Set(project.assets.filter((a) => a.mgScene?.id === sceneId).map((a) => a.id))
  return project.timelines.some((tl) => tl.clips.some((c) => ids.has(c.assetId)))
}

function hashSeed(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return (h % 99991) + 1
}

// ── 入口 ────────────────────────────────────────────────────────────

export async function runIntroTool(name: string, args: Raw, deps: IntroToolDeps): Promise<AgentToolResult | null> {
  if (name === 'intro_reference') return reference(args)
  if (name === 'make_intro_scene') return makeScene(args, deps)
  return null
}
