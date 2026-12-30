/**
 * 瓷器与金属展台的两个工具：
 *
 * - porcelain_reference：手册（四组 33 种风格怎么挑、台上能放哪些瓷器 / 金属、人怎么给、出场顺序、能单独换的参数、标题、时长、放法、声音）；
 * - make_porcelain_scene：风格 + 东西（items：瓷器 / 金属）+ 人（person：1–4 个全身像，没抠过的程序自己抠）→
 *   出场顺序（shared/porcelainType.ts 的 porcelainSlots）→ 时间规划（planPorcelain）→ 存成 MG 场景（三维片头引擎 intro3d.js 的 porcelain 组）→
 *   抽帧拼图给模型看 →（render:true）渲成片段放上时间线（和麻将 / 玻璃球同一套放法：插在 startSec 后面顺延 / 盖在上面 / 接在最后）。
 *
 * 参数放在 params.intro（family:'porcelain'；persons = media 里第几个是人），声音只用场景里排好的音效点。
 */
import type { Asset } from '@kb/project-schema'
import type { AgentImagePart } from '../../../shared/agentChat'
import {
  PORCELAIN_DISCS,
  PORCELAIN_GROUPS,
  PORCELAIN_ITEMS,
  PORCELAIN_MAX_PERSONS,
  PORCELAIN_MAX_SEC,
  PORCELAIN_MIN_SEC,
  PORCELAIN_OPTION_KEYS,
  PORCELAIN_SCENE_HTML,
  PORCELAIN_STUDIOS,
  PORCELAIN_STYLES,
  mergePorcelainOptions,
  planPorcelain,
  porcelainCounts,
  porcelainItemMissing,
  porcelainNeeds,
  porcelainSlots,
  resolvePorcelainItem,
  resolvePorcelainStyle,
  type PorcelainItem,
  type PorcelainStyle
} from '../../../shared/porcelainType'
import { INTRO_FONTS } from '../../../shared/introType'
import { MG_MUSIC_STYLES, matchMusicStyle } from '../../../shared/mgMusicStyles'
import { toolEditor as useEditor } from '../store'
import { scenePlacementResult } from './craft/insert'
import type { AgentToolResult } from './agentTools'
import { hashSeed, placeInsert, placeOverlay, sceneOnTimeline, type MahjongToolDeps } from './mahjongTools'
import { matteImage, matteVideo } from './reelMatte'
import { contactSheets, type SampleSet } from './reelSceneTools'

type Raw = Record<string, unknown>

export const PORCELAIN_TOOL_NAMES: ReadonlySet<string> = new Set(['porcelain_reference', 'make_porcelain_scene'])
export type PorcelainToolDeps = MahjongToolDeps

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const r2 = (v: number): number => Math.round(v * 100) / 100
const HEX = /^#[0-9a-f]{6}$/i

const itemLine = (it: PorcelainItem): string => `${it.id} ${it.name}${it.toxic ? '（有毒，会标出来）' : ''}`

// ── 手册 ────────────────────────────────────────────────────────────

function reference(args: Raw): AgentToolResult {
  const grp = str(args.group)
  const pick = (s: PorcelainStyle): Raw => ({ style: s.key, 名字: s.name, 画面: s.desc, 要: porcelainNeeds(s).media })
  const groups = PORCELAIN_GROUPS.map((g) => ({
    组: `${g.key} ${g.name}`,
    画面: g.desc,
    素材: g.media,
    风格: !grp || grp === g.key ? PORCELAIN_STYLES.filter((s) => s.group === g.key).map(pick) : `${PORCELAIN_STYLES.filter((s) => s.group === g.key).length} 种（group:"${g.key}" 看全部）`
  }))
  return json({
    ok: true,
    这是什么:
      '瓷器与金属展台：真三维引擎做的一段动画。平视正对的镜头（不俯拍），平面摄影棚（地面和后墙一种颜色），正面一盏平光 + 头顶一盏聚光灯；地面上嵌着圆台，台面和四周地面齐平、切合（只有一圈细缝），' +
      '圆台能转、能像翻板一样翻过去、能降进坑里再升上来，台面颜色跟着台上的瓷器配（青花配钴蓝、霁红配红、龙泉配青绿、金配暗金…）。' +
      '台上每个出场是「一对」：一件比人还大的瓷器（高瘦的瓶子 ≈ 2.45 米，纹饰程序画的）或金属（巨型金银元宝、立着的铜 / 青铜 / 铋 / 钛 / 铅大锭，模型上刻着字；有毒的铅刻「有毒」、标签红色警示），抠好的全身人像站在它正前方。' +
      '翻转换装：一对换成下一对（青花配一套造型 → 霁红配下一套）做变装；一排平移：所有的一对排成一排，镜头一对对平移过去。横屏竖屏都行。',
    四组: groups,
    怎么挑:
      '变装 / 换造型 → 翻转换装：每套造型配一件瓷器（一对），pc-flip 前翻最稳；pc-spin 旋转变身节奏感强；pc-screen 屏风、pc-lift 升降、pc-blackout 熄灯、pc-smoke 烟雾、pc-scan 光环扫描、pc-shatter 碎瓷更有戏；一连串造型用 pc-flip-chain；' +
      '几套造型 / 一系列东西排开看 → 一排平移（pc-row 一对对平移过去，平移时人跟着走、经过每件瓷器换一套 pc-row-walk，暗场追光 pc-row-spot，节奏快 pc-row-whip，先全景 pc-lineup；多宝格 pc-grid、走马灯 pc-carousel、弧形 pc-arc）；' +
      '单件重点展示 → pc-turntable / pc-reveal 升台亮相 / pc-detail 细节巡游；开场迎宾 → pc-pair 对瓶；对比 → pc-duo；' +
      '发财 / 招财 / 黄金话题 → mt-yuanbao、mt-rain 元宝雨、mt-stack 金砖垒起；讲金属 / 科普 → mt-row 元素展台、mt-lineup 金属阵列；讲有毒 / 安全 → mt-toxic。',
    台上能放的东西: {
      瓷器: PORCELAIN_ITEMS.filter((x) => x.family === 'porcelain').map(itemLine),
      金属: PORCELAIN_ITEMS.filter((x) => x.family === 'metal').map(itemLine),
      没收的: '汞（水银）、镉、锡、铝、镍是银白色和银太近，锌和铅太近，黄铜和金太近，都没收；有毒的金属用铅',
      写法: 'items:["qinghua","jihong"] 或中文名 / 简称（青花、霁红、金元宝、铅…）都认；不给按风格默认'
    },
    人怎么给: {
      人: `person:"素材 id" 或 { asset, from?, focus? }，几套造型就给数组（最多 ${PORCELAIN_MAX_PERSONS} 个，同一个人换装前后最好）。图片或视频；已经抠过的（带透明通道）直接用，没抠过的程序自己抠（要装抠像模型）`,
      一对: '每个出场是「一对」：一件比人大的瓷器（≈ 2.45 米）/ 金属（巨型元宝、立着的大锭），人（≈ 1.74 米）站在它正前方。items 和 person 按顺序一一配对：第 1 件配第 1 个人…（人少就轮着用）',
      全身像: '人是立在台上的立牌，最好是全身、正面、脚在画面最下面、头顶留一点空；半身的也能用（腿会被台面切掉）'
    },
    能单独换的参数: Object.fromEntries(Object.entries(PORCELAIN_OPTION_KEYS).map(([k, v]) => [k, `${v.desc}：${v.values.join(' / ')}`])),
    选项说明: {
      摄影棚: PORCELAIN_STUDIOS.map((x) => `${x.key} ${x.name}`).join('、'),
      台面颜色: PORCELAIN_DISCS.map((x) => `${x.key} ${x.name}`).join('、') + '、#rrggbb（单件也能写 items:[{ id, disc:"#rrggbb" }]）',
      标题字体: INTRO_FONTS.map((x) => `${x.key} ${x.name}`).join('、')
    },
    标题: 'title = 标题（建议 2–10 个字，出在画面上方）；subtitle = 一行小字。font / colors 改样式（默认宋体）',
    时长: `duration 秒（${PORCELAIN_MIN_SEC}–${PORCELAIN_MAX_SEC}）：不给按风格和出场个数排；给了就整体加快 / 放慢`,
    放法: {
      insert: '默认：插在 startSec（不给 = 正片最前面）那一刻，后面所有内容一起往后顺延；落在一段画面中间时挪到那段的开头或结尾',
      overlay: '新建一条视频轨盖在 startSec（时间线不动）',
      append: '接在时间线最后',
      none: '只渲染导入素材库',
      再做一次: '带 sceneId 改：已经在时间线上的那段会被替换'
    },
    声音: {
      音效: 'sfx：sparse（默认：翻板气流 + 台面合上、旋转、熄灯开关、烟、碎裂、元宝落地、警示）/ normal / off；sfxGain 整体音量 dB（默认 -10）',
      配乐: `music 默认不配；要配就给风格 id（${MG_MUSIC_STYLES.map((s) => s.id).join(' / ')}）`
    },
    写法: {
      翻板变装: { style: 'pc-flip', person: ['造型1id', '造型2id', '造型3id'], items: ['qinghua', 'jihong', 'longquan'] },
      一排一对对: { style: 'pc-row', person: ['造型1id', '造型2id'], items: ['qinghua', 'fencai'], title: '中国瓷器' },
      元宝雨: { style: 'mt-rain', title: '恭喜发财' },
      有毒的金属: { style: 'mt-toxic', items: ['lead'] }
    },
    注意: [
      '先 make_porcelain_scene 看返回的抽帧拼图：人是不是站在那件大瓷器正前方（脚 / 画面底边对着台面）、瓷器纹饰和台面颜色对不对得上、标签和标题读不读得出；镜头一律平视正对，不俯拍',
      '人像抠像要几秒到几十秒（视频更久）；同一个人、同一段只抠一次',
      '金属上的字是刻在模型上的；铅不管 labels 开不开都会标「有毒」'
    ]
  })
}

// ── 人 / 东西 ───────────────────────────────────────────────────────

type Picked = { asset: Asset; focus?: [number, number]; from: number }

function focusOf(v: unknown): [number, number] | undefined {
  if (Array.isArray(v) && v.length === 2) {
    const x = num(v[0])
    const y = num(v[1])
    if (x !== undefined && y !== undefined) return [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]
  }
  return undefined
}

function refOf(v: unknown, label: string): { ok: true; p: Picked } | { ok: false; message: string } {
  const project = useEditor.getState().project
  const o = v && typeof v === 'object' ? (v as Raw) : { asset: v }
  const ref = str(o.asset) || str(o.assetId) || str(o.id)
  if (!ref) return { ok: false, message: `${label}：要给 asset（素材 id）` }
  const asset = project.assets.find((a) => a.id === ref) ?? project.assets.find((a) => a.name === ref)
  if (!asset) return { ok: false, message: `${label}：素材库里没有「${ref}」（list_assets 查 id）` }
  if (asset.kind !== 'image' && asset.kind !== 'video') return { ok: false, message: `${label}：「${asset.name}」是 ${asset.kind}，只收图片和视频` }
  const start = Math.max(0, num(o.from) ?? 0)
  if (asset.kind === 'video' && asset.durationSec > 0 && start >= asset.durationSec) return { ok: false, message: `${label}：from=${start} 超过了视频长度 ${r2(asset.durationSec)} 秒` }
  return { ok: true, p: { asset, focus: focusOf(o.focus), from: start } }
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

/** items：id / 中文名 / { id, disc } → 东西（台面颜色单独覆盖的另外记下） */
function itemsOf(v: unknown): { ok: true; items: PorcelainItem[]; discs: Map<string, string> } | { ok: false; message: string } {
  if (v === undefined || v === null || v === '') return { ok: true, items: [], discs: new Map() }
  const list = Array.isArray(v) ? v : [v]
  const items: PorcelainItem[] = []
  /** 东西 id → 台面颜色 */
  const discs = new Map<string, string>()
  const errors: string[] = []
  list.forEach((x, k) => {
    const o: Raw = x && typeof x === 'object' ? (x as Raw) : { id: x }
    const ref = str(o.id) || str(o.item) || str(o.name)
    const it = resolvePorcelainItem(ref)
    if (!it) {
      errors.push(porcelainItemMissing(ref) ?? `items 第 ${k + 1} 个「${ref}」不认识`)
      return
    }
    const d = str(o.disc)
    if (d && !HEX.test(d)) errors.push(`items 第 ${k + 1} 个的 disc="${d}" 要写 #rrggbb`)
    else if (d) discs.set(it.id, d.toLowerCase())
    items.push(it)
  })
  if (errors.length) return { ok: false, message: `${errors.join('；')}。能放的：${PORCELAIN_ITEMS.map((x) => `${x.id} ${x.short}`).join('、')}` }
  return { ok: true, items, discs }
}

// ── 主流程 ──────────────────────────────────────────────────────────

async function makeScene(args: Raw, deps: PorcelainToolDeps): Promise<AgentToolResult> {
  const project = useEditor.getState().project
  const sceneId = str(args.sceneId)
  const style = args.style === undefined || args.style === '' ? PORCELAIN_STYLES[0] : resolvePorcelainStyle(args.style)
  if (!style) return fail(`没有风格「${String(args.style)}」：porcelain_reference 看全部（pc-flip 前翻换装、pc-spin 旋转变身、pc-row 一排展台、pc-grid 多宝格、mt-rain 元宝雨…）`)
  const { cfg, bad } = mergePorcelainOptions(style, args.options)
  if (bad.length) return fail(`options 里有不认识的：${bad.join('；')}`)
  const duration = num(args.duration)
  if (duration !== undefined && (duration < PORCELAIN_MIN_SEC || duration > PORCELAIN_MAX_SEC)) return fail(`duration=${duration} 不合适（${PORCELAIN_MIN_SEC}–${PORCELAIN_MAX_SEC} 秒）`)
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

  // ① 东西 / 人
  const its = itemsOf(args.items)
  if (!its.ok) return fail(its.message)
  const needs = porcelainNeeds(style)
  const personArgs = [args.person, args.persons].flatMap((v) => (v === undefined || v === null || v === '' ? [] : Array.isArray(v) ? v : [v]))
  if (personArgs.length > PORCELAIN_MAX_PERSONS) return fail(`人最多 ${PORCELAIN_MAX_PERSONS} 个，给了 ${personArgs.length} 个`)
  const persons: Picked[] = []
  for (const [k, v] of personArgs.entries()) {
    const r = refOf(v, `person 第 ${k + 1} 个`)
    if (!r.ok) return fail(r.message)
    persons.push(r.p)
  }
  const tips: string[] = []
  if (persons.length && needs.person === 'no') {
    tips.push(`「${style.name}」不放人，person 没用上（釉色轮换、细节巡游、元宝雨、金砖、元素展台、有毒警示、金属阵列不放人）`)
    persons.length = 0
  }
  const sl = porcelainSlots({ style, cfg, items: its.items.length ? its.items : undefined, persons: persons.length })
  if (sl.errors.length) return fail(sl.errors.join('；'), { 出场: `「${style.name}」要 ${porcelainCounts(cfg).min}–${porcelainCounts(cfg).max} 个出场` })
  // 单件的台面颜色覆盖：同一件东西出现几次都用它
  if (its.discs.size) {
    for (const s of sl.slots) if (s.kind === 'item' && its.discs.has(s.id)) s.disc = its.discs.get(s.id) as string
    for (const s of sl.slots) {
      if (s.kind !== 'person') continue
      const near = sl.slots.find((x) => x.kind === 'item' && its.discs.has(x.id))
      if (near) s.disc = near.disc
    }
  }
  // 出场里用到的人（一对里的人 + 对瓶中间的人）：只抠这些
  const usedPersons = new Set<number>()
  for (const s of sl.slots) if (s.person !== undefined) usedPersons.add(s.person)
  const title = str(args.title).slice(0, 40)
  const subtitle = str(args.subtitle).slice(0, 60)
  const plan = planPorcelain({ style, cfg, slots: sl.slots, duration, title, sfx: sfx as 'off' | 'sparse' | 'normal', sfxGain: num(args.sfxGain) })
  tips.push(...sl.notes, ...plan.notes)

  // ② 抠人（只抠用得上的）
  const assetUrls: Record<string, string> = {}
  const assetIds: Record<string, string> = {}
  const media: Raw[] = []
  const personIdx: number[] = []
  const personHow: string[] = []
  let videos = 0
  for (const [k, p] of persons.entries()) {
    if (!usedPersons.has(k)) {
      personIdx.push(-1)
      continue
    }
    const cut = await personOf(p, plan.total)
    if (!cut.ok) {
      return fail(`第 ${k + 1} 个人没抠出来：${cut.message}`, {
        怎么办: cut.nomodel
          ? '设置 → AI 抠像里下载一个抠像模型（图片：BiRefNet Portrait / RMBG 2.0；视频：MODNet / BiRefNet），或者先用 cutout_asset 抠好再传抠好的那个 id'
          : '先用 cutout_asset 抠好（可以点 / 框指出是哪个人），再把抠好的那个 id 传给 person'
      })
    }
    const key = `p${k + 1}`
    assetUrls[key] = window.desktop.toMediaUrl(cut.path)
    assetIds[key] = p.asset.id
    media.push({ key, kind: cut.kind, ...(cut.w > 0 && cut.h > 0 ? { aspect: Math.round((cut.w / cut.h) * 10000) / 10000 } : {}), ...(p.focus ? { focus: p.focus } : {}), ...(cut.kind === 'video' && cut.from > 0 ? { from: r2(cut.from) } : {}) })
    personIdx.push(media.length - 1)
    personHow.push(`${k + 1}. ${p.asset.name}：${cut.how}`)
    if (cut.kind === 'video') videos += 1
    if (cut.w > 0 && cut.h > 0 && cut.w / cut.h > 0.9) tips.push(`第 ${k + 1} 个人的画面是横的（${cut.w}×${cut.h}）：立牌会很宽，最好给竖的全身像`)
  }
  // 引擎按 slot.person 取 persons[k]：没用上的人占位成第一个用上的
  const firstUsed = personIdx.find((i) => i >= 0) ?? -1
  const personsParam = personIdx.map((i) => (i >= 0 ? i : firstUsed)).filter((i) => i >= 0)
  if (needs.person === 'need' && !persons.length) tips.push(`没给人：「${style.name}」就在几件东西之间换；要做变装给 person（换装前后各一个全身像）`)
  if ([...title].length > 12) tips.push(`标题 ${[...title].length} 个字偏长，2–10 个字最好`)
  if (videos) tips.push(`用了 ${videos} 个视频人像：渲染时逐帧对齐，比图片慢一些`)

  const even = (value: number): number => Math.max(64, Math.min(4096, Math.round(value / 2) * 2))
  const width = even(num(args.width) ?? project.width)
  const height = even(num(args.height) ?? project.height)
  const fps = Math.min(120, Math.max(1, Math.round(num(args.fps) ?? project.fps)))
  const seed = Math.abs(Math.trunc(num(args.seed) ?? hashSeed([...persons.map((p) => p.asset.id), ...sl.slots.map((s) => (s.kind === 'item' ? s.id : 'p'))].join('|') + style.key))) % 1_000_000_000 || 1
  const intro: Raw = {
    family: 'porcelain',
    style: style.key,
    cfg,
    plan,
    media,
    persons: personsParam,
    ...(title ? { title } : {}),
    ...(subtitle ? { subtitle } : {}),
    ...(font ? { font } : {}),
    ...(Object.keys(colors).length ? { colors } : {}),
    seed,
    music,
    sfx
  }

  // ③ 存场景 → ④ 抽帧
  const slotText = (s: (typeof sl.slots)[number]): string => (s.kind === 'person' ? `人${s.person + 1}` : s.person !== undefined ? `${s.short}+人${s.person + 1}` : s.short)
  const seqText = sl.slots.map(slotText).join(' → ')
  const name = str(args.name) || `瓷器展台·${style.name}${title ? `·${title}` : ''}`.slice(0, 40)
  const saved = await window.desktop.mgSceneSave({
    id: sceneId || undefined,
    name,
    html: PORCELAIN_SCENE_HTML,
    duration: plan.total,
    width,
    height,
    fps,
    transparent: false,
    seed,
    params: { intro, __assets: assetUrls, __assetIds: assetIds },
    notes: `瓷器与金属展台（${style.key} ${style.name}）：${seqText} / ${plan.total} 秒`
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

  const groupName = PORCELAIN_GROUPS.find((g) => g.key === style.group)?.name ?? style.group
  const toxic = sl.slots.filter((s) => s.kind === 'item' && s.toxic).map((s) => (s.kind === 'item' ? s.name : ''))
  const out: Raw = {
    ok: true,
    sceneId: meta.id,
    version: meta.version,
    风格: `${style.key} ${groupName} · ${style.name}`,
    画面: style.desc,
    参数: cfg,
    画幅: `${width}×${height}`,
    出场: seqText,
    台面颜色: sl.slots.map((s) => `${slotText(s)} ${s.disc}`).join('、'),
    ...(personHow.length ? { 人: personHow } : {}),
    ...(toxic.length ? { 有毒标注: `${[...new Set(toxic)].join('、')}：模型上刻「有毒」+ 骷髅警示，标签红色提醒` } : {}),
    时长: plan.total,
    分段: Object.fromEntries(Object.entries(plan.beats).map(([k, b]) => [k, `${b.at}–${b.end}s`])),
    每个出场: plan.marks.map((m, k) => `${k + 1}. ${m.at}–${m.hold}s ${(() => {
      const s = sl.slots[m.slot]
      return !s ? '' : s.kind === 'person' ? `人${s.person + 1}` : s.person !== undefined ? `${s.name} + 人${s.person + 1}` : s.name
    })()}`).join('；'),
    标题: title ? `「${title}」${subtitle ? ` / ${subtitle}` : ''}${plan.title ? `（${plan.title.at}–${plan.title.end}s）` : ''}` : '没有（title 可以加）',
    声音: sfx === 'off' ? '不配音效' : `音效 ${plan.cues.length} 个（${[...new Set(plan.cues.map((c) => c.why))].join('、')}）${music !== 'none' ? `，配乐 ${music}` : ''}`,
    抽帧时间点: sample,
    ...(tips.length ? { 提醒: [...new Set(tips)] } : {}),
    ...(runtimeErrors.length ? { 运行时报错: runtimeErrors } : {}),
    下一步:
      '看拼图：人是不是站在大瓷器正前方的台上、换的那一下看不看得清、台面颜色和瓷器配不配、标签 / 标题读不读得出；要改就带 sceneId 再调（换 style / items / person 的顺序 / options）。' +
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

export async function runPorcelainTool(name: string, args: Raw, deps: PorcelainToolDeps): Promise<AgentToolResult | null> {
  if (name === 'porcelain_reference') return reference(args)
  if (name === 'make_porcelain_scene') return makeScene(args, deps)
  return null
}
