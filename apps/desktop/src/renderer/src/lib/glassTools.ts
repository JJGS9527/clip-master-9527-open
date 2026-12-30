/**
 * 玻璃球的两个工具：
 *
 * - glass_reference：手册（六组 64 种风格怎么挑、能单独换的参数、素材 / 人怎么给、标题、时长、放法、声音）；
 * - make_glass_scene：风格 + 素材（正对镜头那段 / 球上的画面）+ 人（person：没抠过的程序自己抠，图片走 AI 抠像、视频走 AI 视频抠像）→
 *   时间规划（shared/glassType.ts 的 planGlass）→ 存成 MG 场景（三维片头引擎 intro3d.js 的 glass 组）→ 抽帧拼图给模型看 →
 *   （render:true）渲成片段放上时间线（和麻将同一套放法：插在 startSec 后面顺延 / 盖在上面 / 接在最后）。
 *
 * 参数放在 params.intro（family:'glass'；person 是 media 里 personIndex 那一个），声音只用场景里排好的音效点（mgSceneTools.ts）。
 */
import { assetIdsInFolder, findAssetFolder, folderPathLabel, type Asset } from '@kb/project-schema'
import type { AgentImagePart } from '../../../shared/agentChat'
import {
  GLASS_GROUPS,
  GLASS_MAX_MEDIA,
  GLASS_MAX_SEC,
  GLASS_MIN_SEC,
  GLASS_OPTION_KEYS,
  GLASS_SCENE_HTML,
  GLASS_STYLES,
  GLASS_TINTS,
  GLASS_TONES,
  glassNeeds,
  mergeGlassOptions,
  planGlass,
  resolveGlassStyle,
  type GlassStyle
} from '../../../shared/glassType'
import { INTRO_FONTS } from '../../../shared/introType'
import { MG_MUSIC_STYLES, matchMusicStyle } from '../../../shared/mgMusicStyles'
import { toolEditor as useEditor } from '../store'
import { scenePlacementResult } from './craft/insert'
import type { AgentToolResult } from './agentTools'
import { hashSeed, placeInsert, placeOverlay, sceneOnTimeline, type MahjongToolDeps } from './mahjongTools'
import { matteImage, matteVideo } from './reelMatte'
import { contactSheets, type SampleSet } from './reelSceneTools'

type Raw = Record<string, unknown>

export const GLASS_TOOL_NAMES: ReadonlySet<string> = new Set(['glass_reference', 'make_glass_scene'])
export type GlassToolDeps = MahjongToolDeps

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
  const pick = (s: GlassStyle): Raw => {
    const n = glassNeeds(s)
    return { style: s.key, 名字: s.name, 画面: s.desc, 要: [n.person ? '人（person）' : '', n.minMedia || n.balls ? n.media : n.person ? '' : '不用素材'].filter(Boolean).join(' + ') || '不用素材' }
  }
  const groups = GLASS_GROUPS.map((g) => ({
    组: `${g.key} ${g.name}`,
    画面: g.desc,
    素材: g.media,
    风格: !grp || grp === g.key ? GLASS_STYLES.filter((s) => s.group === g.key).map(pick) : `${GLASS_STYLES.filter((s) => s.group === g.key).length} 种（group:"${g.key}" 看全部）`
  }))
  return json({
    ok: true,
    这是什么:
      '玻璃球：真三维引擎做的一段动画，球全是实心玻璃，折射是逐像素算的真光路（球透镜：后面的东西在球里倒过来、缩小；边上一点色散；表面反射看不见的灯箱，黑背景上勾出亮边）。' +
      '没有墙：黑背景 + 一盏聚光灯；地面可选（只有光池是亮的，往外自然黑掉）。镜头完全正对，可以小角度俯拍 / 仰拍。' +
      '素材不当背景用：要么是中间抠出来的人（球绕着人转，转到前面的把人折射成倒影；全身像时球只在头和脚之间），' +
      '要么在球上（每颗球一个永远正对镜头的圆形羽化画面 / 一堆球拼成一整幅 / 每颗球折射自己身后一整张倒着的），要么是正对镜头的一段（穹顶中间那段、穿越转场尽头那段）。' +
      '结尾 finale:"hold" 停在玻璃球画面上；"through" 镜头穿过玻璃球推到正对镜头那段素材上整屏；"into" 镜头推进一颗球、它上面的画面盖满整屏（这两种最后几帧是素材原样，接下一段不跳）。横屏竖屏都行，图片视频都能当素材。',
    六组: groups,
    怎么挑:
      '口播 / 人物出场 / 个人介绍 → 环绕人像（gl-star 星环最稳、gl-ring 玻璃环、gl-rings 大小环、gl-orbit 随机环绕、gl-halo 背后光圈、gl-atom 原子轨道），要地面就用地面星环（gl-floor-star、gl-stand-ring 立杆环、gl-hang 悬吊）；' +
      '一段片段要有质感地亮出来 → gl-dome 半球一对一（中间正对镜头放主片段）/ gl-dome-through 穹顶穿越；几段一起 → gl-dome-multi 半球一对多、gl-dots-multi、gl-ring-media；' +
      '眼睛特写 / 悬疑 / 「被很多人看着」→ gl-dots-eyes 满地眼睛、gl-wall-eyes 复眼平面、gl-ring-eyes 眼睛星环、gl-dots-refract 千眼折射；' +
      '人走路的镜头（侧面）→ 侧面行走（gl-walk 两侧立杆、gl-walk-float、gl-walk-hang、gl-walk-star 随身星环）；' +
      '当转场 → 穿越转场（gl-fly 穿越珠林、gl-fly-rings 珠环隧道）、gl-dots-into 推进一颗；装饰 / 产品感 → 隐形容器（gl-box 方形堆、gl-sphere 球形聚落、gl-pillars 立柱阵、gl-box-mosaic 画面方块）。',
    能单独换的参数: Object.fromEntries(Object.entries(GLASS_OPTION_KEYS).map(([k, v]) => [k, `${v.desc}：${v.values.join(' / ')}`])),
    选项说明: {
      地面和灯光: GLASS_TONES.map((x) => `${x.key} ${x.name}`).join('、'),
      玻璃颜色: GLASS_TINTS.map((x) => `${x.key} ${x.name}`).join('、'),
      标题字体: INTRO_FONTS.map((x) => `${x.key} ${x.name}`).join('、')
    },
    素材怎么给: {
      人: 'person:{ asset:"素材 id", from?:秒, focus?:[x, y] }（也可以只写 id）：图片或视频。半身像下边缘放在画面外；全身像（能看到脚）球只在头和脚之间转、有地面时站在地上（options.body 可以指定 full / half）。已经抠过的（带透明通道）直接用；没抠过的程序自己抠（图片 AI 抠人像、视频 AI 视频抠像，要装抠像模型）。侧面行走那组给侧面走路的人',
      素材: 'media:[{ asset, focus, from }]（按顺序）：穹顶 / 穿越这种有「正对镜头那段」的，第 1 段是它，后面是球上的；其它的全部是球上的（multi 每颗一段轮着用）。也可以只写 id；folder:"文件夹名"',
      不用素材: '纯玻璃的风格（环绕人像里不带画面的、隐形容器里不带画面的）不用 media；要球上带画面就 options.balls:"one" / "multi" / "mosaic" 再给素材',
      眼睛: '眼睛那几种：眼睛特写越紧越好；不够紧给 focus 对准眼睛，程序只取眼睛那一块（options.balls:"eyes"）',
      多少个: `一对一 2 段（只给 1 段就共用）；一对多 / 多画面 2–6 段；最多 ${GLASS_MAX_MEDIA} 段`
    },
    标题: 'title = 标题（建议 2–10 个字）；subtitle = 一行小字。结尾整屏的风格：标题压在最后那张整屏素材上（多停 1.1 秒）；停在玻璃球画面上的：最后一段出在下方。font / colors 改样式（默认宋体）',
    时长: `duration 秒（${GLASS_MIN_SEC}–${GLASS_MAX_SEC}）：不给按风格排（6–9 秒）；给了就整体加快 / 放慢`,
    放法: {
      insert: '默认：插在 startSec（不给 = 正片最前面）那一刻，后面所有内容一起往后顺延；落在一段画面中间时挪到那段的开头或结尾',
      overlay: '新建一条视频轨盖在 startSec（时间线不动）',
      append: '接在时间线最后',
      none: '只渲染导入素材库',
      再做一次: '带 sceneId 改：已经在时间线上的那段会被替换'
    },
    声音: {
      音效: 'sfx：sparse（默认：碰杯 / 风铃 / 闪光 / 旋进来 / 穿过去）/ normal / off；sfxGain 整体音量 dB（默认 -10）',
      配乐: `music 默认不配；要配就给风格 id（${MG_MUSIC_STYLES.map((s) => s.id).join(' / ')}）`
    },
    写法: {
      人站在星环中间: { style: 'gl-star', person: '人像素材id', title: '你好，我是小美' },
      星环带画面: { style: 'gl-star-media', person: '人像素材id', media: ['片段id'] },
      半球一对多: { style: 'gl-dome-multi', media: ['主片段id', '球上片段1', '球上片段2', '球上片段3'] },
      侧面走过: { style: 'gl-walk-hang', person: '侧面走路的视频id' },
      穿越转场: { style: 'gl-fly', media: ['下一段的片段id'], options: { open: 'cut' } }
    },
    注意: [
      '先 make_glass_scene 看返回的抽帧拼图：人有没有被球挡住脸、球上的画面清不清楚、标题读不读得出',
      '球在空间里互不穿插；平面类摆法画面上也不叠（换 seed 换一种摆法；density 多了放不下的会自动少放几颗）',
      '人像抠像要几秒到几十秒（视频更久）；同一个人、同一段只抠一次',
      '玻璃球是逐像素算折射，渲染比普通片头慢一些（球越多、越大越慢）'
    ]
  })
}

// ── 素材 ────────────────────────────────────────────────────────────

type Picked = { asset: Asset; focus?: [number, number]; from: number }

function focusOf(v: unknown): [number, number] | undefined {
  if (Array.isArray(v) && v.length === 2) {
    const x = num(v[0])
    const y = num(v[1])
    if (x !== undefined && y !== undefined) return [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]
  }
  return undefined
}
const usable = (a: Asset): boolean => a.kind === 'image' || a.kind === 'video'

function refOf(v: unknown, label: string): { ok: true; p: Picked } | { ok: false; message: string } {
  const project = useEditor.getState().project
  const o = v && typeof v === 'object' ? (v as Raw) : { asset: v }
  const ref = str(o.asset) || str(o.assetId) || str(o.id)
  if (!ref) return { ok: false, message: `${label}：要给 asset（素材 id）` }
  const asset = project.assets.find((a) => a.id === ref) ?? project.assets.find((a) => a.name === ref)
  if (!asset) return { ok: false, message: `${label}：素材库里没有「${ref}」（list_assets 查 id）` }
  if (!usable(asset)) return { ok: false, message: `${label}：「${asset.name}」是 ${asset.kind}，只收图片和视频` }
  const start = Math.max(0, num(o.from) ?? 0)
  if (asset.kind === 'video' && asset.durationSec > 0 && start >= asset.durationSec) return { ok: false, message: `${label}：from=${start} 超过了视频长度 ${r2(asset.durationSec)} 秒` }
  return { ok: true, p: { asset, focus: focusOf(o.focus), from: start } }
}

function pickMedia(args: Raw, exclude: string | null): { ok: true; list: Picked[]; from: string; notes: string[] } | { ok: false; result: AgentToolResult } {
  const project = useEditor.getState().project
  const notes: string[] = []
  const errors: string[] = []
  let list: Picked[] = []
  let from = ''
  const given = Array.isArray(args.media) ? (args.media as unknown[]) : null
  if (given && given.length) {
    given.forEach((p0, k) => {
      const r = refOf(p0, `media 第 ${k + 1} 个`)
      if (r.ok) list.push(r.p)
      else errors.push(r.message)
    })
    from = `点名的 ${list.length} 个`
  } else {
    let pool = project.assets.filter((a) => usable(a) && a.id !== exclude && !a.alpha)
    const folderRef = str(args.folder)
    if (folderRef) {
      const folder = findAssetFolder(project.folders, folderRef)
      if (!folder) return { ok: false, result: fail(`没有素材文件夹「${folderRef}」`, { 有这些: (project.folders ?? []).map((f) => folderPathLabel(project.folders, f.id)).slice(0, 30) }) }
      const inside = new Set(assetIdsInFolder(project.assets, project.folders, folder.id))
      pool = pool.filter((a) => inside.has(a.id))
      from = `文件夹「${folderPathLabel(project.folders, folder.id)}」里的 ${pool.length} 个`
    } else from = pool.length ? `素材库里的 ${pool.length} 个图片 / 视频` : ''
    list = pool.map((asset) => ({ asset, from: 0 }))
  }
  if (errors.length) return { ok: false, result: fail(`素材有 ${errors.length} 处问题，一处都没落地`, { 问题: errors.slice(0, 12) }) }
  if (list.length > GLASS_MAX_MEDIA) {
    notes.push(`素材有 ${list.length} 个，只用了前 ${GLASS_MAX_MEDIA} 个`)
    list = list.slice(0, GLASS_MAX_MEDIA)
  }
  return { ok: true, list, from, notes }
}

/** 人：带透明通道的直接用；没抠过的抠一份（图片 AI 抠人像 / 视频 AI 视频抠像，从 from 起抠 needSec 秒） */
async function personOf(p: Picked, needSec: number): Promise<{ ok: true; path: string; kind: 'image' | 'video'; w: number; h: number; how: string; from: number } | { ok: false; message: string; nomodel?: boolean }> {
  const a = p.asset
  const w0 = a.width ?? 0
  const h0 = a.height ?? 0
  if (a.alpha) return { ok: true, path: a.kind === 'video' && a.proxyPath ? a.proxyPath : a.path, kind: a.kind === 'video' ? 'video' : 'image', w: w0, h: h0, how: '已经是抠好的透明素材，直接用', from: p.from }
  if (a.kind === 'image') {
    const out = await matteImage(a.path, { mode: 'person' }, w0 && h0 ? w0 / h0 : 1)
    if ('error' in out) return { ok: false, message: out.error, nomodel: out.nomodel }
    return { ok: true, path: out.path, kind: 'image', w: out.width, h: out.height, how: out.how, from: 0 }
  }
  const total = a.durationSec > 0 ? a.durationSec : needSec
  const dur = Math.max(0.5, Math.min(total - p.from, needSec + 0.5, 30))
  const out = await matteVideo(a, { mode: 'person' }, p.from, dur, useEditor.getState().project.fps)
  if ('error' in out) return { ok: false, message: out.error, nomodel: out.nomodel }
  return { ok: true, path: out.path, kind: 'video', w: out.width, h: out.height, how: out.how, from: 0 }
}

// ── 主流程 ──────────────────────────────────────────────────────────

async function makeScene(args: Raw, deps: GlassToolDeps): Promise<AgentToolResult> {
  const project = useEditor.getState().project
  const sceneId = str(args.sceneId)
  const style = args.style === undefined || args.style === '' ? GLASS_STYLES[0] : resolveGlassStyle(args.style)
  if (!style) return fail(`没有风格「${String(args.style)}」：glass_reference 看全部（gl-star 星环、gl-dome 半球一对一、gl-dots 满地光珠、gl-walk 两侧立杆、gl-fly 穿越珠林…）`)
  const { cfg, bad } = mergeGlassOptions(style, args.options)
  if (bad.length) return fail(`options 里有不认识的：${bad.join('；')}`)
  const duration = num(args.duration)
  if (duration !== undefined && (duration < GLASS_MIN_SEC || duration > GLASS_MAX_SEC)) return fail(`duration=${duration} 不合适（${GLASS_MIN_SEC}–${GLASS_MAX_SEC} 秒）`)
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
  if (placeArg && !['insert', 'overlay', 'append', 'none'].includes(placeArg)) return fail(`place="${placeArg}" 不认识：insert（默认）/ overlay / append / none`)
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

  // ① 人 / 素材
  const needs = glassNeeds(style, cfg)
  let person: Picked | null = null
  if (args.person !== undefined && args.person !== null && args.person !== '') {
    if (!needs.person) return fail(`「${style.name}」不放人；要人就换环绕人像 / 地面星环 / 侧面行走这几组（gl-star、gl-floor-star、gl-walk…）`)
    const r = refOf(args.person, 'person')
    if (!r.ok) return fail(r.message)
    person = r.p
  }
  if (needs.person && !person) return fail(`「${style.name}」要一个人（person：图片或视频，没抠过的程序自己抠）`)
  // 不用素材的风格（纯玻璃）：没点名就不去素材库里拿
  const wantMedia = needs.minMedia > 0 || needs.balls || (Array.isArray(args.media) && args.media.length > 0) || Boolean(str(args.folder))
  const picked = wantMedia ? pickMedia(args, person ? person.asset.id : null) : ({ ok: true, list: [], from: '', notes: [] } as const)
  if (!picked.ok) return picked.result
  const title = str(args.title).slice(0, 40)
  const subtitle = str(args.subtitle).slice(0, 60)
  if (picked.list.length < needs.minMedia || (needs.balls && !picked.list.length)) {
    return fail(`「${style.name}」要素材：${needs.media}（media 点名、folder 给文件夹，或者先导入）`)
  }
  // 用几段：一对一 = 2 段；每颗一段 = 最多 6 段；只放一段的 = 1 段（正对镜头的那段 + 球上那段）
  const want = cfg.balls === 'multi' ? GLASS_MAX_MEDIA : (needs.front ? 1 : 0) + (needs.balls ? 1 : 0)
  const used = picked.list.slice(0, Math.min(picked.list.length, Math.max(needs.minMedia, want)))
  const plan = planGlass({ style, cfg, mediaCount: used.length, duration, title, sfx: sfx as 'off' | 'sparse' | 'normal', sfxGain: num(args.sfxGain) })

  const assetUrls: Record<string, string> = {}
  const assetIds: Record<string, string> = {}
  const tips: string[] = [...plan.notes, ...picked.notes]
  if (needs.front && needs.balls && used.length === 1) tips.push(`只给了 1 段：正对镜头那段和球上的是同一段（一对一要给 2 段：第 1 段正对镜头，第 2 段放在球上）`)
  let videos = 0
  const media: Raw[] = used.map((p, i) => {
    const key = `m${i + 1}`
    const isVideo = p.asset.kind === 'video'
    if (isVideo) videos += 1
    const file = isVideo && p.asset.proxyPath ? p.asset.proxyPath : p.asset.path
    assetUrls[key] = window.desktop.toMediaUrl(file)
    assetIds[key] = p.asset.id
    const w = p.asset.width ?? 0
    const h = p.asset.height ?? 0
    return { key, kind: isVideo ? 'video' : 'image', ...(w > 0 && h > 0 ? { aspect: Math.round((w / h) * 10000) / 10000 } : {}), ...(p.focus ? { focus: p.focus } : {}), ...(isVideo && p.from > 0 ? { from: r2(p.from) } : {}) }
  })
  let personIndex = -1
  let personHow = ''
  if (person) {
    const cut = await personOf(person, plan.total)
    if (!cut.ok) {
      return fail(`人没抠出来：${cut.message}`, {
        怎么办: cut.nomodel
          ? '设置 → AI 抠像里下载一个抠像模型（图片：BiRefNet Portrait / RMBG 2.0；视频：MODNet / BiRefNet），或者先用 cutout_asset 抠好再传抠好的那个 id'
          : '先用 cutout_asset 抠好（可以点 / 框指出是哪个人），再把抠好的那个 id 传给 person'
      })
    }
    personHow = cut.how
    const key = `p1`
    assetUrls[key] = window.desktop.toMediaUrl(cut.path)
    assetIds[key] = person.asset.id
    media.push({ key, kind: cut.kind, ...(cut.w > 0 && cut.h > 0 ? { aspect: Math.round((cut.w / cut.h) * 10000) / 10000 } : {}), ...(person.focus ? { focus: person.focus } : {}), ...(cut.kind === 'video' && cut.from > 0 ? { from: r2(cut.from) } : {}) })
    personIndex = media.length - 1
    if (cut.kind === 'video') videos += 1
  }
  if (cfg.finale === 'through' && !needs.front) tips.push('finale:"through" 要有正对镜头的那段（穹顶 / 穿越转场这几种）；这一款没有，结尾停在玻璃球画面上')
  if (cfg.finale === 'into' && !needs.balls) tips.push('finale:"into" 要球上有画面（options.balls）；这一款没有，结尾停在玻璃球画面上')
  if (picked.list.length > used.length && used.length) tips.push(`「${style.name}」只用 ${used.length} 个素材，多的没用上`)
  if ([...title].length > 12) tips.push(`标题 ${[...title].length} 个字偏长，2–10 个字最好`)
  if (videos) tips.push(`用了 ${videos} 个视频：渲染时逐帧对齐，比图片慢一些`)
  if (cfg.balls === 'eyes' && !used.some((p) => p.focus)) tips.push('眼睛：眼睛特写越紧越好；看拼图里每颗球上是不是一只清楚的眼睛，不是就给 focus 对准眼睛')
  if (style.group === 'walk') tips.push('侧面行走：人要是侧面走路的素材（视频最好，人在画面里原地走、不往外走出去）；图片会加一点走路的起伏')

  const even = (value: number): number => Math.max(64, Math.min(4096, Math.round(value / 2) * 2))
  const width = even(num(args.width) ?? project.width)
  const height = even(num(args.height) ?? project.height)
  const fps = Math.min(120, Math.max(1, Math.round(num(args.fps) ?? project.fps)))
  const seed = Math.abs(Math.trunc(num(args.seed) ?? hashSeed([...used.map((p) => p.asset.id), person?.asset.id ?? ''].join('|') + style.key))) % 1_000_000_000 || 1
  const intro: Raw = {
    family: 'glass',
    style: style.key,
    cfg,
    plan,
    media,
    personIndex,
    ...(person?.focus ? { personFocus: true } : {}),
    ...(title ? { title } : {}),
    ...(subtitle ? { subtitle } : {}),
    ...(font ? { font } : {}),
    ...(Object.keys(colors).length ? { colors } : {}),
    seed,
    music,
    sfx
  }

  // ② 存场景 → ③ 抽帧
  const name = str(args.name) || `玻璃球·${style.name}${title ? `·${title}` : ''}`.slice(0, 40)
  const saved = await window.desktop.mgSceneSave({
    id: sceneId || undefined,
    name,
    html: GLASS_SCENE_HTML,
    duration: plan.total,
    width,
    height,
    fps,
    transparent: false,
    seed,
    params: { intro, __assets: assetUrls, __assetIds: assetIds },
    notes: `玻璃球（${style.key} ${style.name}）：${used.length} 个素材${person ? ' + 1 个人' : ''} / ${plan.total} 秒`
  })
  if (!saved.ok) return fail(saved.message)
  const meta = saved.meta
  const times = plan.samples.map((s) => s.t)
  const probe = await window.desktop.mgSceneFrames({ id: meta.id, times, autoTimes: true, maxSide: 480, format: 'jpeg' })
  if (!probe.ok) return fail(`场景已保存（${meta.id}），但加载失败：${probe.message}`, { sceneId: meta.id })
  const extra = (probe.info.extra ?? null) as Raw | null
  const engineSets = (Array.isArray(extra?.sampleSets) ? (extra?.sampleSets as SampleSet[]) : plan.samples.map((s, i) => ({ shot: i, times: [s.t], calm: s.t, labels: [s.label] }))).filter((g) => g && Array.isArray(g.times))
  const sample = probe.images.map((im) => r2(im.t))
  const raw: AgentImagePart[] = probe.images.map((im) => ({ mime: im.mime === 'image/png' ? 'image/png' : 'image/jpeg', data: im.data }))
  const sheet = await contactSheets(raw, sample, engineSets, (g, t) => `${g.labels?.[g.times.indexOf(t)] ?? ''} · ${t.toFixed(2)}s`)
  const runtimeErrors = (probe.errors ?? []).slice(0, 6).map((e) => `[${e.kind}] ${e.message}`)

  const groupName = GLASS_GROUPS.find((g) => g.key === style.group)?.name ?? style.group
  const out: Raw = {
    ok: true,
    sceneId: meta.id,
    version: meta.version,
    风格: `${style.key} ${groupName} · ${style.name}`,
    画面: style.desc,
    参数: cfg,
    画幅: `${width}×${height}`,
    素材: used.length ? `${picked.from}，用了 ${used.length} 个（${used.map((p, i) => `${i + 1}.${p.asset.name}${p.asset.kind === 'video' ? '（视频）' : ''}`).join('、')}${needs.front ? '；第 1 个正对镜头' : ''}）` : '没用素材（纯玻璃）',
    ...(person ? { 人: `${person.asset.name}：${personHow}` } : {}),
    时长: plan.total,
    分段: Object.fromEntries(Object.entries(plan.beats).map(([k, b]) => [k, `${b.at}–${b.end}s`])),
    结尾:
      cfg.finale === 'through' && needs.front
        ? `${plan.beats.spread.at}–${plan.beats.spread.end}s 镜头穿过玻璃球推到正对镜头那段上整屏（最后几帧是素材原样）`
        : cfg.finale === 'into' && needs.balls
          ? `${plan.beats.spread.at}–${plan.beats.spread.end}s 镜头推进一颗球、它的画面盖满整屏（最后几帧是素材原样）`
          : '停在玻璃球的画面上',
    标题: title ? `「${title}」${subtitle ? ` / ${subtitle}` : ''}${plan.title ? `（${plan.title.at}–${plan.title.end}s）` : ''}` : '没有（title 可以加）',
    声音: sfx === 'off' ? '不配音效' : `音效 ${plan.cues.length} 个（${[...new Set(plan.cues.map((c) => c.why))].join('、')}）${music !== 'none' ? `，配乐 ${music}` : ''}`,
    抽帧时间点: sample,
    ...(tips.length ? { 提醒: tips } : {}),
    ...(runtimeErrors.length ? { 运行时报错: runtimeErrors } : {}),
    下一步:
      '看拼图：人的脸有没有被球挡住、球里的倒影清不清楚、标题读不读得出；要改就带 sceneId 再调（换 style / options / seed / 素材 / person 的 focus）。' +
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

export async function runGlassTool(name: string, args: Raw, deps: GlassToolDeps): Promise<AgentToolResult | null> {
  if (name === 'glass_reference') return reference(args)
  if (name === 'make_glass_scene') return makeScene(args, deps)
  return null
}
