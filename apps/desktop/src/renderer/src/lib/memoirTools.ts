/**
 * 回忆录（照片幻灯片）的两个工具：
 *
 * - memoir_reference：手册（六种风格怎么挑、配色、字体、照片和每张那句话怎么给、片头片尾、配乐音效）；
 * - make_memoir_scene：素材库里的照片（点名 / 一个文件夹 / 全部图片）+ 每张一句话 / 日期 → 引擎摆位置排镜头（resources/mg/kit/memoir.js）
 *   → 落地前查排版（主照片出画 / 被挡直接退回）→ 存成 MG 场景（照片按 kb-media 地址放进 params.__assets）→ 抽帧拼图给模型看 →
 *   （render:true）渲成片段放上时间线（给了 startSec 就落在那一秒，不给接在最后）。
 *
 * 参考片：参考/视频风格/文字动画/3D Picture Gallery Slideshow（见 shared/memoirType.ts 的说明）。
 */
import { assetIdsInFolder, findAssetFolder, folderPathLabel, type Asset } from '@kb/project-schema'
import type { AgentImagePart } from '../../../shared/agentChat'
import {
  MEMOIR_DECOS,
  MEMOIR_FONTS,
  MEMOIR_MAX_PHOTOS,
  MEMOIR_SCENE_HTML,
  MEMOIR_STYLES,
  MEMOIR_THEMES,
  resolveMemoirDeco,
  resolveMemoirFont,
  resolveMemoirStyle,
  resolveMemoirTheme
} from '../../../shared/memoirType'
import { MG_MUSIC_STYLES, matchMusicStyle } from '../../../shared/mgMusicStyles'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { memoirEngine, type MemoirEngine, type MemoirIssue, type MemoirSheet } from './memoirEngine'
import { contactSheets, type SampleSet } from './reelSceneTools'

type Raw = Record<string, unknown>

export const MEMOIR_TOOL_NAMES: ReadonlySet<string> = new Set(['memoir_reference', 'make_memoir_scene'])

export type MemoirToolDeps = {
  /** mgSceneTools 的 render_mg_scene（同一条落位 / 导入路径） */
  render: (args: Raw) => Promise<AgentToolResult>
}

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const r2 = (v: number): number => Math.round(v * 100) / 100

// ── 手册 ────────────────────────────────────────────────────────────

function reference(): AgentToolResult {
  return json({
    ok: true,
    这是什么:
      '回忆录：把一组照片做成一段有镜头、有景深、有一句句手写字的照片幻灯片（After Effects 那种 3D Picture Gallery），渲成一条视频片段上时间线。' +
      '六种风格是六种「翻相册」的方式；横屏竖屏都行（跟着工程画幅走）。每张照片配一句话（caption）、可选日期（date），开头可以有片名、结尾一行片尾字。',
    风格: MEMOIR_STYLES,
    怎么挑:
      '情侣 / 纪念日 / 婚礼 / 家庭、照片多 → gallery3d 3D 相册（参考片）；旅行 / 闺蜜 / 生活记录 → polaroid 拍立得叠放；' +
      '怀旧 / 纪录 / 年代感 → filmstrip 胶片回放；有日期、讲成长或经过 → timeline 时光轴；追忆 / 悼念 / 老照片、照片少 → kenburns 老照片推移；' +
      '年会 / 颁奖 / 生日 / 作品集 → carousel 环形相册。一个场景一种风格；照片很多可以分几段、每段换一种。',
    配色: MEMOIR_THEMES,
    字体: MEMOIR_FONTS,
    片尾点缀: MEMOIR_DECOS,
    照片从哪来: {
      点名: 'photos:[{ asset:"素材 id", caption:"这一张的一句话", date:"2019.07.12", focus:[0.5, 0.4] }]（按给的顺序）；也可以只给 id 字符串',
      一个文件夹: 'folder:"素材文件夹名"（里面的图片按导入顺序全用）',
      全部: '都不给 = 素材库里所有图片（最多 60 张）',
      注意: '只收图片素材（视频先截一帧存成图片）。focus 是裁切时要保住的那个点（0..1，默认 [0.5, 0.42] —— 人脸多在上三分之一），白边卡 / 拍立得 / 胶片都按比例裁'
    },
    每张那句话:
      '先看照片（list_assets 带缩略图 / 看拼图）再写：一张一句、4–12 个字最好（英文 2–3 个词，参考片是 Happy Moments / Sweet Feelings 这种）；' +
      '写这张照片里的那一刻（「第一次看海」「她笑得最开心的那天」），别写空话。有日期就给 date（时光轴 / 胶片 / 老照片会显示出来）。不想要字就不给 caption',
    片头片尾: 'title / titleSub = 开头的片名和一行小字（2.6 秒）；ending / endingSub = 结尾那一行手写体片名和一行小字（参考片：Happy Valentine\'s Day）；deco 片尾点缀 hearts / sparkle / none',
    时长: 'secPerPhoto 每张停多久（含转场，默认按风格 2.5–3.4 秒）；总长 = 开场 + 张数 × secPerPhoto + 片尾。一个场景最好 90 秒以内（照片多就分几个场景）',
    声音: {
      配乐: `music 默认 warm 温暖治愈（程序按风格编曲，淡入淡出）；可以换风格 id（${MG_MUSIC_STYLES.map((s) => s.id).join(' / ')}）；时间线上已经有用户自己的歌就传 music:"none"`,
      音效: 'sfx：sparse（默认，转场一声：3D 相册风声、拍立得快门、胶片 / 老照片放映机咔哒、时光轴轻敲）/ normal（再加落桌声、打字声）/ off'
    },
    写法: {
      情侣纪念: { style: 'gallery3d', photos: [{ asset: '素材id1', caption: 'Happy Moments' }, { asset: '素材id2', caption: '第一次旅行' }], ending: "Happy Valentine's Day", deco: 'hearts' },
      成长记录: { style: 'timeline', folder: '宝宝', ending: '一岁快乐', photos: [{ asset: '素材id', caption: '出生那天', date: '2023.05.20' }] },
      追忆: { style: 'kenburns', theme: 'sepia', title: '外婆的老房子', ending: '想念', music: 'ambient' }
    },
    排版检查: '落地前用同一份引擎排一遍：主照片落稳的那一刻有一截在画外、3D 相册里有照片挡在主照片前面 —— 直接退回；一句话太长、原图分辨率不够、每张停得太短只提醒',
    注意: [
      '3D 相册四周的照片是从这组照片里重复取的：照片少于 5 张会看出重复，少的话选拍立得 / 老照片推移',
      '竖图放横屏（或横图放竖屏）：3D 相册 / 时光轴 / 环形相册按原比例放白边卡；老照片推移整张放进来、背后垫虚化；胶片 / 拍立得按片框比例裁（用 focus 保住脸）',
      '照片原图小（几百像素）放到半屏会糊：返回的「排版提醒」会点名，换清楚的原图',
      '渲染按帧画，照片越多越慢：40 张左右一个场景'
    ]
  })
}

// ── 照片 ────────────────────────────────────────────────────────────

type PickedPhoto = { asset: Asset; caption: string; date: string; focus?: [number, number] }

function focusOf(v: unknown): [number, number] | undefined {
  if (Array.isArray(v) && v.length === 2) {
    const x = num(v[0])
    const y = num(v[1])
    if (x !== undefined && y !== undefined) return [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]
  }
  if (v && typeof v === 'object') {
    const o = v as Raw
    const x = num(o.x)
    const y = num(o.y)
    if (x !== undefined && y !== undefined) return [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]
  }
  return undefined
}

/** 照片三种给法：photos 点名 / folder 一个文件夹 / 都不给 = 素材库里全部图片 */
function pickPhotos(args: Raw): { ok: true; photos: PickedPhoto[]; from: string; notes: string[] } | { ok: false; result: AgentToolResult } {
  const project = useEditor.getState().project
  const notes: string[] = []
  const captions = Array.isArray(args.captions) ? (args.captions as unknown[]).map(str) : []
  const errors: string[] = []
  const byIdOrName = (v: string): Asset | undefined => project.assets.find((a) => a.id === v) ?? project.assets.find((a) => a.name === v)
  let picked: PickedPhoto[] = []
  let from = ''
  if (Array.isArray(args.photos) && args.photos.length) {
    ; (args.photos as unknown[]).forEach((p0, k) => {
      const o = p0 && typeof p0 === 'object' ? (p0 as Raw) : { asset: p0 }
      const ref = str(o.asset) || str(o.assetId) || str(o.id)
      if (!ref) {
        errors.push(`photos 第 ${k + 1} 张：要给 asset（素材 id）`)
        return
      }
      const asset = byIdOrName(ref)
      if (!asset) {
        errors.push(`photos 第 ${k + 1} 张：素材库里没有「${ref}」（list_assets 查 id）`)
        return
      }
      if (asset.kind !== 'image') {
        errors.push(`photos 第 ${k + 1} 张：「${asset.name}」是 ${asset.kind}，回忆录只收照片（图片素材；视频先截一帧存成图片）`)
        return
      }
      if (o.focus !== undefined && !focusOf(o.focus)) errors.push(`photos 第 ${k + 1} 张：focus 要写 [x, y]（0..1）`)
      picked.push({ asset, caption: str(o.caption) || captions[k] || '', date: str(o.date), focus: focusOf(o.focus) })
    })
    from = `点名的 ${picked.length} 张`
  } else {
    const folderRef = str(args.folder)
    let images = project.assets.filter((a) => a.kind === 'image')
    if (folderRef) {
      // id、名字或「上级/子文件夹」路径都认；子文件夹里的照片一起收
      const folder = findAssetFolder(project.folders, folderRef)
      if (!folder) {
        return {
          ok: false,
          result: fail(`没有素材文件夹「${folderRef}」`, {
            有这些: (project.folders ?? []).map((f) => folderPathLabel(project.folders, f.id)).slice(0, 30)
          })
        }
      }
      const inside = new Set(assetIdsInFolder(project.assets, project.folders, folder.id))
      images = images.filter((a) => inside.has(a.id))
      from = `文件夹「${folderPathLabel(project.folders, folder.id)}」里的 ${images.length} 张图片`
    } else from = `素材库里全部 ${images.length} 张图片`
    if (!images.length) {
      return {
        ok: false,
        result: fail(folderRef ? `文件夹「${folderRef}」里没有图片` : '素材库里没有图片：先导入照片（import_media），或者 photos 点名', {
          怎么办: 'photos:[{ asset:"素材 id", caption:"一句话" }]；或 folder:"文件夹名"'
        })
      }
    }
    picked = images.map((asset, k) => ({ asset, caption: captions[k] || '', date: '' }))
  }
  if (errors.length) return { ok: false, result: fail(`照片有 ${errors.length} 处问题，一处都没落地`, { 问题: errors.slice(0, 12) }) }
  if (!picked.length) return { ok: false, result: fail('没有照片：photos 点名、folder 给文件夹，或者先导入照片') }
  if (picked.length > MEMOIR_MAX_PHOTOS) {
    notes.push(`照片有 ${picked.length} 张，只用了前 ${MEMOIR_MAX_PHOTOS} 张（多的分几个场景做）`)
    picked = picked.slice(0, MEMOIR_MAX_PHOTOS)
  }
  return { ok: true, photos: picked, from, notes }
}

// ── 主流程 ──────────────────────────────────────────────────────────

const ISSUE_ZH: Record<string, string> = {
  cut: '主照片出画',
  cover: '主照片被别的照片挡住',
  small: '主照片太小',
  lowres: '原图分辨率不够（放大会糊）',
  caption: '这句话太长',
  title: '片名太长',
  fast: '每张停得太短',
  error: '引擎出错'
}

async function makeScene(args: Raw, deps: MemoirToolDeps): Promise<AgentToolResult> {
  const project = useEditor.getState().project
  const sceneId = str(args.sceneId)
  const style = args.style === undefined || args.style === '' ? 'gallery3d' : resolveMemoirStyle(args.style)
  if (!style) return fail(`没有风格「${String(args.style)}」，有 ${MEMOIR_STYLES.map((s) => `${s.key} ${s.name}`).join(' / ')}`)
  let theme: string | undefined
  if (args.theme !== undefined && args.theme !== '') {
    const t = resolveMemoirTheme(args.theme)
    if (!t) return fail(`没有配色「${String(args.theme)}」，有 ${MEMOIR_THEMES.map((x) => `${x.key} ${x.name}`).join(' / ')}`)
    theme = t
  }
  let captionFont: string | undefined
  if (args.captionFont !== undefined && args.captionFont !== '') {
    const f = resolveMemoirFont(args.captionFont)
    if (!f) return fail(`没有字体「${String(args.captionFont)}」，有 ${MEMOIR_FONTS.map((x) => `${x.key} ${x.name}`).join(' / ')}`)
    captionFont = f
  }
  let deco: string | undefined
  if (args.deco !== undefined && args.deco !== '') {
    const d = resolveMemoirDeco(args.deco)
    if (!d) return fail(`deco="${String(args.deco)}" 不认识：hearts 爱心 / sparkle 星光 / none`)
    deco = d
  }
  const musicRaw = args.music === false ? 'none' : str(args.music)
  let music = 'warm'
  if (musicRaw) {
    if (['none', 'off', '无', '不要'].includes(musicRaw.toLowerCase())) music = 'none'
    else {
      const m = matchMusicStyle(musicRaw)
      if (!m) return fail(`music="${musicRaw}" 不认识：${MG_MUSIC_STYLES.map((s) => `${s.id} ${s.label}`).join(' / ')} / none（用时间线上自己的歌）`)
      music = m.id
    }
  }
  const sfx = args.sfx === false ? 'off' : str(args.sfx) || 'sparse'
  if (!['off', 'sparse', 'normal'].includes(sfx)) return fail(`sfx="${String(args.sfx)}" 不认识：sparse（默认，转场一声）/ normal / off`)
  const secPerPhoto = num(args.secPerPhoto)
  if (secPerPhoto !== undefined && (secPerPhoto < 1.2 || secPerPhoto > 10)) return fail(`secPerPhoto=${secPerPhoto} 不合适（每张停多久，1.2–10 秒）`)
  const startSec = num(args.startSec)
  if (startSec !== undefined && startSec < 0) return fail(`startSec=${startSec} 不对（场景放在时间线第几秒，≥ 0）`)

  // ① 照片
  const pickedRes = pickPhotos(args)
  if (!pickedRes.ok) return pickedRes.result
  const picked = pickedRes.photos
  const assetUrls: Record<string, string> = {}
  const assetIds: Record<string, string> = {}
  const photos = picked.map((p, i) => {
    const key = `p${i + 1}`
    assetUrls[key] = window.desktop.toMediaUrl(p.asset.path)
    assetIds[key] = p.asset.id
    const w = p.asset.width ?? 0
    const h = p.asset.height ?? 0
    return {
      key,
      ...(p.caption ? { caption: p.caption.slice(0, 80) } : {}),
      ...(p.date ? { date: p.date.slice(0, 24) } : {}),
      ...(w > 0 && h > 0 ? { aspect: Math.round((w / h) * 10000) / 10000, px: Math.max(w, h) } : {}),
      ...(p.focus ? { focus: p.focus } : {})
    }
  })

  // ② 引擎排一遍（真画布量字）、查排版
  const width = num(args.width) ?? project.width
  const height = num(args.height) ?? project.height
  const seed = num(args.seed) ?? hashSeed(picked.map((p) => p.asset.id).join('|') + style)
  const colors = args.colors && typeof args.colors === 'object' ? (args.colors as Raw) : undefined
  const spec: Raw = {
    style,
    ...(theme ? { theme } : {}),
    photos,
    ...(secPerPhoto !== undefined ? { secPerPhoto } : {}),
    ...(str(args.title) ? { title: str(args.title).slice(0, 60) } : {}),
    ...(str(args.titleSub) ? { titleSub: str(args.titleSub).slice(0, 80) } : {}),
    ...(str(args.ending) ? { ending: str(args.ending).slice(0, 60) } : {}),
    ...(str(args.endingSub) ? { endingSub: str(args.endingSub).slice(0, 80) } : {}),
    ...(deco ? { deco } : {}),
    ...(captionFont ? { captionFont } : {}),
    ...(str(args.font) ? { font: str(args.font).slice(0, 60) } : {}),
    ...(colors ? { colors } : {}),
    music,
    sfx,
    ...(num(args.sfxGain) !== undefined ? { sfxGain: num(args.sfxGain) } : {}),
    seed,
    ...(startSec !== undefined ? { timelineStartSec: startSec } : {})
  }
  let engine: MemoirEngine
  try {
    engine = memoirEngine()
  } catch (error) {
    return fail(`回忆录引擎没加载起来：${error instanceof Error ? error.message : String(error)}`)
  }
  let sheet: MemoirSheet
  let report: MemoirIssue[]
  try {
    sheet = engine.plan({ ...spec, width, height })
    report = engine.layoutReport(sheet)
  } catch (error) {
    return fail(`排版没跑起来（引擎出错）：${error instanceof Error ? error.message : String(error)}`)
  }
  const nameOf = (i: number | undefined): string => (i !== undefined && i >= 0 && picked[i] ? `第 ${i + 1} 张（${picked[i]?.asset.name ?? ''}）` : '')
  const issueLine = (r: MemoirIssue): string =>
    `${nameOf(r.photo)}${typeof r.at === 'number' && r.at > 0 ? `（场景 ${r.at.toFixed(2)} 秒）` : ''}${ISSUE_ZH[r.what] ?? r.what}` +
    (r.what === 'cut' || r.what === 'cover' ? ` ${Math.round((r.amount ?? 0) * 100)}%` : r.what === 'lowres' ? `：原图长边只有 ${r.amount}px` : r.what === 'caption' || r.what === 'title' ? `「${r.text ?? ''}」缩到 ${r.amount}px 还装不下，写短一点` : r.what === 'small' ? `（短边 ${r.amount}px）` : r.what === 'fast' ? `（${r.amount} 秒）` : '')
  const blocks = report.filter((r) => r.block)
  if (blocks.length) {
    return fail(`排版检查没过：${blocks.length} 处主照片出画 / 被挡，一处都没落地`, {
      问题: blocks.slice(0, 12).map(issueLine),
      怎么改: '换个 seed 重排；还不行换一种风格（照片比例特别极端的长图先裁一下）'
    })
  }
  const warns = report.filter((r) => !r.block)
  const duration = r2(sheet.total)
  if (duration > 180) return fail(`这一段 ${duration} 秒太长了：一个场景最好 90 秒以内，照片分几个场景做（或者 secPerPhoto 调短）`)

  // ③ 存场景
  const styleName = MEMOIR_STYLES.find((s) => s.key === style)?.name ?? style
  const name = str(args.name) || `回忆录·${styleName}·${str(args.title) || str(args.ending) || picked[0]?.caption || picked.length + ' 张'}`.slice(0, 40)
  const saved = await window.desktop.mgSceneSave({
    id: sceneId || undefined,
    name,
    html: MEMOIR_SCENE_HTML,
    duration,
    width,
    height,
    fps: num(args.fps) ?? project.fps,
    transparent: false,
    seed,
    params: { memoir: spec, __assets: assetUrls, __assetIds: assetIds },
    notes: `回忆录（${style}）：${picked.length} 张照片 / ${duration} 秒`
  })
  if (!saved.ok) return fail(saved.message)
  const meta = saved.meta

  // ④ 抽帧：每张两张（转场 / 落稳），片头片尾各加；拼成每张一条
  const sets = engine.sampleSetsOf(sheet, 8)
  const fallback = [...new Set(sets.flatMap((s) => s.times))].slice(0, 24)
  const probe = await window.desktop.mgSceneFrames({ id: meta.id, times: fallback, autoTimes: true, maxSide: 480, format: 'jpeg' })
  if (!probe.ok) return fail(`场景已保存（${meta.id}），但加载失败：${probe.message}`, { sceneId: meta.id })
  const extra = (probe.info.extra ?? null) as Raw | null
  const report2 = extra && typeof extra.memoir === 'object' ? (extra.memoir as Raw) : null
  const engineSets = (Array.isArray(extra?.sampleSets) ? (extra?.sampleSets as Array<SampleSet & { kind?: string }>) : sets).filter((g) => g && Array.isArray(g.times))
  const sample = probe.images.map((im) => r2(im.t))
  const raw: AgentImagePart[] = probe.images.map((im) => ({ mime: im.mime === 'image/png' ? 'image/png' : 'image/jpeg', data: im.data }))
  const sheetImgs = await contactSheets(raw, sample, engineSets, (g, t) => {
    const k = g.times.indexOf(t)
    const lab = g.labels?.[k] ?? ''
    const kind = (g as SampleSet & { kind?: string }).kind
    if (kind === 'title') return `片头 · ${t.toFixed(2)}s`
    if (kind === 'ending') return `片尾 · ${t.toFixed(2)}s${lab ? ` · ${lab}` : ''}`
    return `第 ${g.shot + 1} 张 · ${t.toFixed(2)}s${lab ? ` · ${lab}` : ''}`
  })
  const runtimeErrors = (probe.errors ?? []).slice(0, 6).map((e) => `[${e.kind}] ${e.message}`)
  const mounted = Array.isArray(report2?.layout) ? (report2?.layout as MemoirIssue[]).filter((r) => r.block) : []
  const failedKeys = Array.isArray(report2?.failed) ? (report2?.failed as string[]) : []

  const out: Raw = {
    ok: true,
    sceneId: meta.id,
    version: meta.version,
    风格: `${style} ${styleName}`,
    配色: sheet.themeKey,
    画幅: `${width}×${height}`,
    照片: pickedRes.from,
    张数: picked.length,
    每张: `${r2(sheet.sec)} 秒（转场 ${r2(sheet.tr)} 秒）`,
    总长: duration,
    照片表: sheet.beats.slice(0, 60).map((b) => {
      const p = picked[b.photo]
      return `${b.land.toFixed(2)}s 第 ${b.photo + 1} 张 ${p?.asset.name ?? ''}${p?.caption ? `「${p.caption}」` : ''}${p?.date ? ` ${p.date}` : ''}`
    }),
    ...(sheet.moves && sheet.moves.length ? { 镜头: sheet.moves.map((m, i) => `${i + 1}→${i + 2} ${m === 'dolly' ? '前推' : m === 'pan' ? '横移' : '升降'}`).join('、') } : {}),
    ...(startSec !== undefined ? { 落位: `场景放在时间线 ${startSec} 秒（render_mg_scene 默认放回这里）` } : { 落位: 'render_mg_scene 默认接在时间线最后（要放到某一秒传 startSec 重做，或 render 时传 place）' }),
    片头: sheet.intro.title ? `「${sheet.intro.title}」${sheet.intro.sub ? ` / ${sheet.intro.sub}` : ''}` : '没有（title 可以加）',
    片尾: sheet.outro.text ? `「${sheet.outro.text}」${sheet.outro.sub ? ` / ${sheet.outro.sub}` : ''}` : '没有片尾字（ending 可以加）',
    配乐: music === 'none' ? '不配（用时间线上的歌）' : `${music}（${MG_MUSIC_STYLES.find((s) => s.id === music)?.label ?? ''}，渲染时编曲，淡入淡出）`,
    ...(report2?.sfx && typeof report2.sfx === 'object' ? { 音效: sfx === 'off' ? '关' : `转场配了 ${(report2.sfx as { n?: number }).n ?? 0} 声` } : {}),
    抽帧时间点: sample,
    ...(sheetImgs.stitched ? { 抽帧怎么看: '每张照片一条：「转场」带运动模糊 / 景深糊是正常的，照片和字清不清楚、脸有没有被裁掉看「落稳」那张' } : {}),
    排版检查: '过了：每张主照片落稳的那一刻都整个在画面里、没有被挡',
    ...(warns.length ? { 排版提醒: warns.slice(0, 10).map(issueLine) } : {}),
    ...(pickedRes.notes.length ? { 提醒: pickedRes.notes } : {}),
    ...(picked.length < 5 && style === 'gallery3d' ? { 照片少: `只有 ${picked.length} 张：3D 相册四周的照片是从这几张里重复取的，看得出重复（照片少用 polaroid / kenburns 更好）` } : {}),
    ...(picked.some((p) => !p.caption) ? { 没写字的: `${picked.filter((p) => !p.caption).length} 张没有 caption（看过照片后每张写一句，更像回忆录）` } : {}),
    ...(failedKeys.length ? { 照片没加载出来: failedKeys.map((k) => assetIds[k] ?? k) } : {}),
    ...(mounted.length ? { 成片里又查出: mounted.slice(0, 8).map(issueLine) } : {}),
    ...(Array.isArray(report2?.notes) && (report2?.notes as unknown[]).length ? { 引擎提醒: report2?.notes } : {}),
    ...(runtimeErrors.length ? { 运行时报错: runtimeErrors } : {}),
    下一步:
      '看拼图：每张落稳时照片清不清楚、脸有没有被裁掉（用 focus 调）、那句话读不读得出；要改就带 sceneId 再调' +
      '（换 style / theme、改 caption、调 secPerPhoto）。满意了 render_mg_scene 渲成片段，或者这次直接传 render:true'
  }
  if (args.render === true) {
    const res = await deps.render({ sceneId: meta.id, wait: args.wait === true })
    return { content: JSON.stringify({ ...out, 渲染: JSON.parse(res.content) }), images: sheetImgs.images }
  }
  return { content: JSON.stringify(out), images: sheetImgs.images }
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

export async function runMemoirTool(name: string, args: Raw, deps: MemoirToolDeps): Promise<AgentToolResult | null> {
  if (name === 'memoir_reference') return reference()
  if (name === 'make_memoir_scene') return makeScene(args, deps)
  return null
}
