/**
 * 时钟剪辑的两个工具：
 *
 * - clock_reference：手册（四组 57 种风格怎么挑、能单独换的参数、素材怎么给、标题、时长、放法、声音）；
 * - make_clock_scene：风格 + 素材库里的图片 / 视频 + 标题 → 时间规划（shared/clockType.ts 的 planClock）→ 存成 MG 场景
 *   （三维片头引擎 resources/mg/kit/intro3d.js 的 clock 组，素材按 kb-media 地址放进 params.__assets）→ 抽帧拼图给模型看 →
 *   （render:true）渲成片段放上时间线：和麻将同一套放法（插在 startSec 后面顺延 / 盖在上面 / 接在最后）。
 *
 * 参数放在 params.intro（family:'clock'），声音只用场景里排好的音效点（mgSceneTools.ts）。
 */
import { assetIdsInFolder, findAssetFolder, folderPathLabel, type Asset } from '@kb/project-schema'
import type { AgentImagePart } from '../../../shared/agentChat'
import {
  CLOCK_BGS,
  CLOCK_FRAMES,
  CLOCK_GROUPS,
  CLOCK_LOOKS,
  CLOCK_MAX_MEDIA,
  CLOCK_MAX_SEC,
  CLOCK_MIN_SEC,
  CLOCK_OPTION_KEYS,
  CLOCK_SCENE_HTML,
  CLOCK_STYLES,
  CLOCK_WHEELS,
  clockMediaUsed,
  clockSlots,
  mergeClockOptions,
  planClock,
  resolveClockStyle,
  type ClockStyle
} from '../../../shared/clockType'
import { INTRO_FONTS } from '../../../shared/introType'
import { MG_MUSIC_STYLES, matchMusicStyle } from '../../../shared/mgMusicStyles'
import { toolEditor as useEditor } from '../store'
import { scenePlacementResult } from './craft/insert'
import type { AgentToolResult } from './agentTools'
import { hashSeed, placeInsert, placeOverlay, sceneOnTimeline, type MahjongToolDeps } from './mahjongTools'
import { contactSheets, type SampleSet } from './reelSceneTools'

type Raw = Record<string, unknown>

export const CLOCK_TOOL_NAMES: ReadonlySet<string> = new Set(['clock_reference', 'make_clock_scene'])
export type ClockToolDeps = MahjongToolDeps

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const r2 = (v: number): number => Math.round(v * 100) / 100
const HEX = /^#[0-9a-f]{6}$/i
const DIR_NAME: Record<string, string> = { left: '左', right: '右', up: '上', down: '下' }

// ── 手册 ────────────────────────────────────────────────────────────

function reference(args: Raw): AgentToolResult {
  const grp = str(args.group)
  const pick = (s: ClockStyle): Raw => ({ style: s.key, 名字: s.name, 画面: s.desc })
  const groups = CLOCK_GROUPS.map((g) => ({
    组: `${g.key} ${g.name}`,
    画面: g.desc,
    素材: g.media,
    风格: !grp || grp === g.key ? CLOCK_STYLES.filter((s) => s.group === g.key).map(pick) : `${CLOCK_STYLES.filter((s) => s.group === g.key).length} 种（group:"${g.key}" 看全部）`
  }))
  return json({
    ok: true,
    这是什么:
      '时钟剪辑：真三维引擎（three.js：车出来的金属 / 木头 / 塑料表圈、程序画的表盘、挤出来的时分秒针、表镜反光、方向光软阴影）做的一段动画，渲成视频片段放上时间线。' +
      '钟放在纸 / 布 / 木头 / 大理石 / 黑绒布上，镜头在钟面上方（正对或斜拍）。四组：' +
      '扫盘外环 —— 秒针快速扫一圈，扫过的地方一格格露出素材（30° / 45° / 60° 扇形，外端是秒针针尖画出的弧），扫完镜头拉出钟外，钟外一圈是每格对应的完整图片（圆角带阴影，有相框 / 无相框，竖在每格弧线中点的径向上），' +
      '镜头往左 / 右 / 上 / 下平移对准那边那张，快到正中心时外环开始转（一格格顿挫 / 每格回弹 / 一口气转过去）；' +
      '数字换图 —— 表盘上的数字换成图片，镜头贴着秒针针尖跟着走（跟着转 / 只平移）；表盘换画 —— 表盘内圆就是画面，秒针极速扫一圈换下一张；' +
      '拨轮 —— 老式拨号转轮（只有转轮，没有电话），孔里是圆形 / 方形素材，镜头跟着正在拨的那张转到止挡，松手后整个转轮快速回转一圈（镜头不动），快停时镜头沿着这一圈挪到下一次拨的起点。' +
      '结尾默认最后一张素材铺满整屏（最后几帧是素材原样整屏，接下一段不跳）。横屏竖屏都行，图片视频都能当素材。',
    四组: groups,
    怎么挑:
      '一组照片要「钟」的感觉、要一个能记住的转场 → 扫盘外环（ck-sweep 经典 30°；素材少用 ck-sweep-60 / ck-sweep-45，一圈格子少、不重复；要相框 ck-polaroid 拍立得 / ck-gallery 金色画框 / ck-wood-frame 木框；要往别的方向走 ck-right / ck-up / ck-down；像摩天轮 ck-wheel）；' +
      '一张张看过去、每张停一下 → 数字换图（cn-follow 跟着转最有冲击力；cn-pan 只平移更稳；cn-glide 顺滑；cn-sweep 一路掠过不停；素材少用 cn-quarter 四张大图 / cn-six）；' +
      '一段段视频 / 图片快速换、像时间在走 → 表盘换画（cf-wipe 雷达扫过最直观；cf-cut 一圈一切节奏感强；cf-double 半圈就换更快；cf-back 倒带；cf-fly 时光飞逝）；' +
      '复古、怀旧、拨电话的仪式感 → 拨轮（cd-dial 黑色经典；cd-square 方孔；cd-six 六孔素材大；cd-chrome / cd-brass / cd-red / cd-wood 换材质）。',
    能单独换的参数: Object.fromEntries(Object.entries(CLOCK_OPTION_KEYS).map(([k, v]) => [k, `${v.desc}：${v.values.join(' / ')}${v.hex ? ' / #rrggbb' : ''}（${v.seqs.join(' / ')} 组）`])),
    选项说明: {
      钟的样子: CLOCK_LOOKS.map((x) => `${x.key} ${x.name}`).join('、'),
      拨轮材质: CLOCK_WHEELS.map((x) => `${x.key} ${x.name}`).join('、'),
      背景: `${CLOCK_BGS.map((x) => `${x.key} ${x.name}`).join('、')}；或 #rrggbb（这个颜色的绒布）`,
      相框: CLOCK_FRAMES.map((x) => `${x.key} ${x.name}`).join('、'),
      标题字体: INTRO_FONTS.map((x) => `${x.key} ${x.name}`).join('、')
    },
    素材怎么给: {
      点名: 'media:[{ asset:"素材 id", focus:[0.5, 0.4], from: 3 }]（按给的顺序；图片、视频都行；from = 视频从第几秒开始用；focus = 裁切时保住的点）；也可以只写 id 字符串',
      一个文件夹: 'folder:"素材文件夹名"（里面的图片和视频按导入顺序）',
      全部: `都不给 = 素材库里的图片和视频（最多 ${CLOCK_MAX_MEDIA} 个）`,
      多少个: '扫盘外环：30° 一圈 12 格、45° 8 格、60° 6 格（一格一个，素材少就轮着用 —— 素材少就选大扇形）；数字换图：auto 按素材个数（3–12）排一圈；表盘换画：一张换一次（1–12）；拨轮：拨一次一个（1–8）',
      裁切: '扇形 / 圆形 / 方形里的素材会被裁：主体（人脸）不在中间就给 focus；外环图片、结尾铺满是素材原比例 / 整屏比例',
      视频: '视频按场景时间逐帧对齐（有代理就用代理，渲染快）'
    },
    标题: 'title = 标题（建议 2–10 个字）；subtitle = 一行小字。铺满结尾：标题压在最后那张整屏素材上（会多停 1.1 秒）；finale:"hold" 时出在钟 / 转轮下方。colors:{ title, accent }、font 改样式',
    时长: `duration 秒（${CLOCK_MIN_SEC}–${CLOCK_MAX_SEC}）：不给就按风格和素材个数排；给了就整体加快 / 放慢（太挤 / 太松会提醒，按能放下的排）`,
    放法: {
      insert: '默认：插在 startSec（不给 = 正片最前面）那一刻，后面所有内容（字幕、配音、B-roll、音效）一起往后顺延这一段那么长；startSec 落在一段画面中间时挪到那段的开头或结尾（返回里会说）',
      overlay: '新建一条视频轨放在 startSec（默认 0），盖在下面的画面上（时间线不动）',
      append: '接在时间线最后',
      none: '只渲染导入素材库，不放上时间线',
      再做一次: '带 sceneId 改：已经在时间线上的那段会被替换（长度变了后面的内容不会自动再挪，返回里会说）'
    },
    声音: {
      音效: 'sfx：sparse（默认：钟表滴答、分针跳格、外环顿挫、拨号棘轮、止挡金属声、转轮回转…）/ normal（再密一点）/ off；sfxGain 整体音量 dB（默认 -10）',
      配乐: `music 默认不配；要配就给风格 id（${MG_MUSIC_STYLES.map((s) => s.id).join(' / ')}）`
    },
    写法: {
      经典扫盘: { style: 'ck-sweep', media: ['素材id1', '素材id2', '素材id3', '素材id4', '素材id5', '素材id6'], title: '周末去哪玩' },
      素材少换大扇形往右: { style: 'ck-sweep-60', media: ['id1', 'id2', 'id3'], options: { dir: 'right', frame: 'polaroid' } },
      数字换图: { style: 'cn-follow', media: ['id1', 'id2', 'id3', 'id4', 'id5'] },
      表盘换画放视频: { style: 'cf-wipe', media: [{ asset: '视频id1', from: 2 }, '视频id2', '视频id3'] },
      拨轮: { style: 'cd-dial', media: ['id1', 'id2', 'id3', 'id4'], options: { mask: 'square', wheel: 'red' } },
      当转场: { style: 'cf-cut', media: ['上一段最后一帧的图', '下一段第一帧的图'], place: 'insert', startSec: 12.5, options: { open: 'cut' } }
    },
    注意: [
      '先 make_clock_scene 看返回的抽帧拼图：扇形 / 圆 / 方块里主体有没有被裁掉（focus 调）、标题读不读得出、最后停在哪张素材上',
      '放在两段画面中间当转场：options.open:"cut"（不从黑里淡入），最后一张素材用下一段画面的第一帧或同一段视频，接过去才不跳',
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
  if (list.length > CLOCK_MAX_MEDIA) {
    notes.push(`素材有 ${list.length} 个，只用了前 ${CLOCK_MAX_MEDIA} 个`)
    list = list.slice(0, CLOCK_MAX_MEDIA)
  }
  return { ok: true, list, from, notes }
}

// ── 主流程 ──────────────────────────────────────────────────────────

/** 每一段说给模型听 */
function markLine(m: { at: number; end: number; media: number; kind: string; slot: number; deg?: number }, k: number): string {
  const n = m.media + 1
  if (m.kind === 'wedge') return `${k + 1}. ${m.at}–${m.end}s 秒针扫出第 ${m.slot + 1} 格（第 ${n} 个素材）`
  if (m.kind === 'ring') return `${k + 1}. ${m.at}–${m.end}s 外环转到第 ${n} 个素材`
  if (m.kind === 'num') return `${k + 1}. ${m.at}–${m.end}s 秒针指到第 ${n} 个素材`
  if (m.kind === 'face') return `${k + 1}. ${m.at}–${m.end}s 扫一圈换成第 ${n} 个素材`
  return `${k + 1}. ${m.at}–${m.end}s 拨第 ${m.slot + 1} 个孔（第 ${n} 个素材，转 ${Math.round(m.deg ?? 0)}°）`
}

async function makeScene(args: Raw, deps: ClockToolDeps): Promise<AgentToolResult> {
  const project = useEditor.getState().project
  const sceneId = str(args.sceneId)
  const style = args.style === undefined || args.style === '' ? CLOCK_STYLES[0] : resolveClockStyle(args.style)
  if (!style) return fail(`没有风格「${String(args.style)}」：clock_reference 看全部（ck-sweep 经典扫盘、cn-follow 跟针看图、cf-wipe 扫针换画、cd-dial 经典拨轮…）`)
  const { cfg, bad } = mergeClockOptions(style, args.options)
  if (bad.length) return fail(`options 里有不认识的：${bad.join('；')}`)
  const duration = num(args.duration)
  if (duration !== undefined && (duration < CLOCK_MIN_SEC || duration > CLOCK_MAX_SEC)) return fail(`duration=${duration} 不合适（${CLOCK_MIN_SEC}–${CLOCK_MAX_SEC} 秒）`)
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
  const usedN = clockMediaUsed(cfg, picked.list.length)
  const used = picked.list.slice(0, usedN)
  const plan = planClock({ style, cfg, mediaCount: used.length, duration, title, sfx: sfx as 'off' | 'sparse' | 'normal', sfxGain: num(args.sfxGain) })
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
    family: 'clock',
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
  const tips: string[] = [...plan.notes, ...picked.notes]
  if ([...title].length > 12) tips.push(`标题 ${[...title].length} 个字偏长（会折行 / 缩小），2–10 个字最好`)
  if (videos) tips.push(`用了 ${videos} 个视频素材：渲染时逐帧对齐，比图片慢一些${used.some((p) => p.asset.kind === 'video' && !p.asset.proxyPath) ? '（有的视频没有代理，长 GOP 原片会更慢）' : ''}`)
  if (style.group === 'sweep' && Number(cfg.wedge) === 30 && !used.some((p) => p.focus)) tips.push('30° 扇形很窄（大约 1:2 竖条）：人脸 / 主体不在正中的素材看拼图确认有没有被裁掉（不在就给 focus）')

  // ② 存场景
  const name = str(args.name) || `时钟·${style.name}${title ? `·${title}` : ''}`.slice(0, 40)
  const saved = await window.desktop.mgSceneSave({
    id: sceneId || undefined,
    name,
    html: CLOCK_SCENE_HTML,
    duration: plan.total,
    width,
    height,
    fps,
    transparent: false,
    seed,
    params: { intro, __assets: assetUrls, __assetIds: assetIds },
    notes: `时钟剪辑（${style.key} ${style.name}）：${media.length} 个素材 / ${plan.marks.length} 段 / ${plan.total} 秒`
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

  const groupName = CLOCK_GROUPS.find((g) => g.key === style.group)?.name ?? style.group
  const lastMark = plan.marks[plan.marks.length - 1]
  const slots = clockSlots(cfg, used.length)
  const layoutLine =
    style.group === 'sweep'
      ? `一圈 ${slots} 格（${cfg.wedge}° 扇形），扫完镜头往${DIR_NAME[String(cfg.dir)] ?? '左'}平移，外环转 ${plan.layout.steps} 格`
      : style.group === 'numbers'
        ? `表盘上 ${slots} 个数字位`
        : style.group === 'face'
          ? `扫 ${plan.marks.length} 圈换 ${plan.marks.length} 张`
          : `${slots} 个孔，拨 ${plan.marks.length} 次`
  const out: Raw = {
    ok: true,
    sceneId: meta.id,
    version: meta.version,
    风格: `${style.key} ${groupName} · ${style.name}`,
    画面: style.desc,
    参数: cfg,
    版式: layoutLine,
    画幅: `${width}×${height}`,
    素材: `${picked.from}，用了 ${media.length} 个（${media.map((m, i) => `${i + 1}.${used[i]?.asset.name ?? ''}${m.kind === 'video' ? '（视频）' : ''}`).join('、')}）`,
    时长: plan.total,
    每一段: plan.marks.map(markLine).join('；'),
    结尾: cfg.finale === 'hold' ? `${plan.beats.finale.at}s 起镜头拉远停在${style.group === 'dial' ? '转轮' : '钟'}上` : `${plan.beats.spread.at}–${plan.beats.spread.end}s 第 ${(lastMark?.media ?? 0) + 1} 个素材铺满整屏`,
    标题: title ? `「${title}」${subtitle ? ` / ${subtitle}` : ''}${plan.title ? `（${plan.title.at}–${plan.title.end}s）` : ''}` : '没有（title 可以加）',
    声音: sfx === 'off' ? '不配音效' : `音效 ${plan.cues.length} 个（${[...new Set(plan.cues.map((c) => c.why))].join('、')}）${music !== 'none' ? `，配乐 ${music}` : ''}`,
    抽帧时间点: sample,
    ...(tips.length ? { 提醒: tips } : {}),
    ...(runtimeErrors.length ? { 运行时报错: runtimeErrors } : {}),
    下一步:
      '看拼图：扇形 / 圆 / 方块里主体有没有被裁掉（media 的 focus 调）、标题读不读得出、最后停在哪个素材上；要改就带 sceneId 再调（换 style / options / 素材顺序）。' +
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

export async function runClockTool(name: string, args: Raw, deps: ClockToolDeps): Promise<AgentToolResult | null> {
  if (name === 'clock_reference') return reference(args)
  if (name === 'make_clock_scene') return makeScene(args, deps)
  return null
}
