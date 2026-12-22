/**
 * 瓷器与金属展台（make_porcelain_scene）的目录 + 出场顺序 + 时间规划（纯数据 + 纯函数：工具层、预览样片脚本、自检共用；
 * Node 22.18+ 能直接 import，所以这里不 import 任何东西）。
 *
 * 画面由三维片头引擎画：resources/mg/kit/intro3d.js 的 porcelain 组（intro3d-porcelain.js 场景 / 镜头 / 动作，intro3d-porcelain-items.js 模型和纹饰，three.js）。
 * 场景：正视角，平面摄影棚（地面 + 后墙一种颜色），正面一盏平光 + 头顶一盏聚光灯；地面上嵌着圆台，台面和四周地面齐平、切合（只留一圈细缝），
 * 圆台能转、能像翻板一样翻过去、能降下去再升上来，台下是黑的坑。台面颜色跟着台上的东西走（青花配钴蓝、霁红配红、金配暗金…）。
 * 台上站的东西叫「一个出场」（slot）：
 * - 瓷器：高瘦的瓶子（梅瓶 / 玉壶春 / 胆瓶 / 柳叶瓶 / 观音瓶 / 棒槌瓶 / 凤尾尊 / 赏瓶 / 花觚，旋转体），纹饰是程序画的（缠枝莲、莲瓣、如意云头、回纹、蕉叶、牡丹…）；
 * - 金属：金元宝、银元宝，铜 / 青铜 / 铋 / 钛 / 铅锭（颜色互相拉得开），模型上刻着字；有毒的（铅）模型上和标签上都标「有毒」；
 * - 人：抠好的全身像（立牌），站在那件东西的正前方，和它是「一对」（东西比人大：瓶子 ≈ 2.5 米，人 ≈ 1.74 米）；没抠过的工具层自己抠。
 *
 * 镜头一律平视正对（机位和取景中心一样高，不俯拍），只做平移 / 推拉。
 *
 * 四组：swap 翻转换装（一个圆台：翻板 / 旋转 / 屏风 / 升降 / 熄灯 / 烟雾 / 光环扫描 / 碎瓷，把这一对换成下一对 —— 青花配一套造型 → 霁红配下一套，做变装）、
 * row 一排平移（一排圆台：镜头逐个平移 / 甩镜 / 追光 / 走到就翻 / 依次升台 / 弧形 / 走马灯大转台 / 多宝格）、
 * show 转台展示（单件转台、升台亮相、釉色轮换、细节巡游、对瓶、对比）、metal 金银元宝（元宝转台、元宝雨、金砖垒起、元素展台、有毒警示、金属阵列）。
 */

export type PorcelainCfg = Record<string, string | number | boolean>
export type PorcelainGroup = 'swap' | 'row' | 'show' | 'metal'
export type PorcelainStyle = {
  key: string
  group: PorcelainGroup
  groupName: string
  name: string
  desc: string
  cfg: PorcelainCfg
}
export type PorcelainItemKind = 'vase' | 'yuanbao' | 'ingot'
export type PorcelainItem = {
  id: string
  kind: PorcelainItemKind
  family: 'porcelain' | 'metal'
  /** 全名（标签第一行） */
  name: string
  /** 简称：金属上刻的字 */
  short: string
  /** 标签第二行 */
  sub: string
  /** 圆台台面颜色（和纹饰 / 金属配色一致） */
  disc: string
  /** 台面描边、标签点缀色 */
  line: string
  symbol?: string
  number?: number
  /** 有毒：模型上刻「有毒」、标签上红色警示（这一句是标签上的提醒） */
  toxic?: string
  aliases: string[]
}
export type PorcelainSlot =
  | { kind: 'person'; person: number; name: string; disc: string; line: string }
  | {
    kind: 'item'
    id: string
    itemKind: PorcelainItemKind
    family: 'porcelain' | 'metal'
    name: string
    short: string
    sub: string
    disc: string
    line: string
    symbol?: string
    number?: number
    toxic?: string
    /** 站在它正前方的人（person 列表里第几个）；不给 = 只有这件东西。给了就是「一对」：东西比人大，人在正前方 */
    person?: number
  }

// ── 台上的东西 ───────────────────────────────────────────────────────

export const PORCELAIN_ITEMS: ReadonlyArray<PorcelainItem> = [
  // 瓷器（高瘦的瓶子，台面颜色 = 纹饰的主色）
  { id: 'qinghua', kind: 'vase', family: 'porcelain', name: '青花缠枝莲纹梅瓶', short: '青花', sub: '青花 · 梅瓶', disc: '#1f3f8c', line: '#e9eef7', aliases: ['青花瓷', '青花', '梅瓶', '缠枝莲', '蓝白', 'blue and white'] },
  { id: 'fencai', kind: 'vase', family: 'porcelain', name: '粉彩牡丹纹玉壶春瓶', short: '粉彩', sub: '粉彩 · 玉壶春瓶', disc: '#d4849b', line: '#fff1f4', aliases: ['粉彩', '玉壶春', '牡丹', '粉色'] },
  { id: 'jihong', kind: 'vase', family: 'porcelain', name: '霁红釉胆瓶', short: '霁红', sub: '霁红釉 · 胆瓶', disc: '#9b1426', line: '#f1ddd0', aliases: ['霁红', '祭红', '郎窑红', '红釉', '胆瓶', '红色'] },
  { id: 'longquan', kind: 'vase', family: 'porcelain', name: '龙泉青瓷凤尾尊', short: '龙泉', sub: '梅子青釉 · 凤尾尊', disc: '#6f9f80', line: '#e4efe4', aliases: ['龙泉', '青瓷', '梅子青', '凤尾尊', '绿色'] },
  { id: 'huangyou', kind: 'vase', family: 'porcelain', name: '黄地绿彩缠枝纹棒槌瓶', short: '黄釉', sub: '黄地绿彩 · 棒槌瓶', disc: '#d6a51c', line: '#2f6b35', aliases: ['黄釉', '明黄', '娇黄', '棒槌瓶', '黄色'] },
  { id: 'wujin', kind: 'vase', family: 'porcelain', name: '乌金釉描金柳叶瓶', short: '乌金', sub: '乌金釉描金 · 柳叶瓶', disc: '#18181a', line: '#c9a14a', aliases: ['乌金', '黑釉', '描金', '柳叶瓶', '黑色'] },
  { id: 'dehua', kind: 'vase', family: 'porcelain', name: '德化白瓷观音瓶', short: '德化', sub: '象牙白 · 观音瓶', disc: '#ece4d2', line: '#b9a27a', aliases: ['德化', '白瓷', '象牙白', '中国白', '观音瓶', '白色'] },
  { id: 'falang', kind: 'vase', family: 'porcelain', name: '珐琅彩松石绿地缠枝莲赏瓶', short: '珐琅彩', sub: '松石绿地 · 赏瓶', disc: '#24998a', line: '#f0d27a', aliases: ['珐琅彩', '松石绿', '赏瓶', '绿松石'] },
  { id: 'jun', kind: 'vase', family: 'porcelain', name: '钧窑玫瑰紫花觚', short: '钧窑', sub: '玫瑰紫窑变 · 花觚', disc: '#74305f', line: '#a4c4de', aliases: ['钧窑', '钧瓷', '玫瑰紫', '窑变', '花觚', '紫色'] },
  // 金属（颜色互相拉得开：黄 / 白 / 红橙 / 古铜绿 / 彩虹 / 蓝紫 / 暗蓝灰）
  { id: 'gold', kind: 'yuanbao', family: 'metal', name: '金元宝', short: '金', sub: '金 Au · 79', symbol: 'Au', number: 79, disc: '#a87a22', line: '#ffe08a', aliases: ['金', '黄金', '金子', '金元宝', '元宝', 'gold'] },
  { id: 'silver', kind: 'yuanbao', family: 'metal', name: '银元宝', short: '银', sub: '银 Ag · 47', symbol: 'Ag', number: 47, disc: '#8c949e', line: '#ffffff', aliases: ['银', '白银', '银子', '银元宝', 'silver'] },
  { id: 'copper', kind: 'ingot', family: 'metal', name: '紫铜锭', short: '铜', sub: '铜 Cu · 29', symbol: 'Cu', number: 29, disc: '#9a4526', line: '#f3c4a6', aliases: ['铜', '紫铜', '红铜', '铜锭', 'copper'] },
  { id: 'bronze', kind: 'ingot', family: 'metal', name: '青铜锭', short: '青铜', sub: '青铜 · 铜锡合金', symbol: 'Cu-Sn', disc: '#56693c', line: '#d0ad6c', aliases: ['青铜', '古铜', '铜锡合金', 'bronze'] },
  { id: 'bismuth', kind: 'ingot', family: 'metal', name: '铋锭', short: '铋', sub: '铋 Bi · 83', symbol: 'Bi', number: 83, disc: '#4f3f86', line: '#7fe3d4', aliases: ['铋', '铋晶体', '彩虹金属', 'bismuth'] },
  { id: 'titanium', kind: 'ingot', family: 'metal', name: '钛锭（阳极氧化）', short: '钛', sub: '钛 Ti · 22', symbol: 'Ti', number: 22, disc: '#2c4cad', line: '#dcc66c', aliases: ['钛', '钛金属', '阳极氧化钛', 'titanium'] },
  {
    id: 'lead',
    kind: 'ingot',
    family: 'metal',
    name: '铅锭',
    short: '铅',
    sub: '铅 Pb · 82',
    symbol: 'Pb',
    number: 82,
    disc: '#454d57',
    line: '#f2c230',
    toxic: '有毒：铅会损害神经和血液，别徒手长期接触、别入口',
    aliases: ['铅', '铅块', '铅锭', 'lead']
  }
]

/** 没收进来的（用户点名时告诉他为什么） */
const NOT_INCLUDED: Record<string, string> = {
  汞: '汞（水银）是液体、颜色和银几乎一样，没收；要有毒的金属用铅（lead）',
  水银: '汞（水银）是液体、颜色和银几乎一样，没收；要有毒的金属用铅（lead）',
  镉: '镉是银白色，和银太近，没收；要有毒的金属用铅（lead）',
  锡: '锡是银白色，和银太近，没收',
  铝: '铝是浅灰白，和银太近，没收',
  镍: '镍是银白色，和银太近，没收',
  锌: '锌是蓝灰色，和铅太近，没收',
  黄铜: '黄铜和金太近，没收（要铜色用 copper 紫铜、bronze 青铜）'
}

export const PORCELAIN_DEFAULT_VASES: ReadonlyArray<string> = ['qinghua', 'fencai', 'jihong', 'longquan', 'huangyou', 'falang', 'wujin', 'dehua', 'jun']
/** 铅排在第 4 个：默认 4 件以上的金属风格里就能看到「有毒」怎么标 */
export const PORCELAIN_DEFAULT_METALS: ReadonlyArray<string> = ['gold', 'silver', 'copper', 'lead', 'bismuth', 'titanium', 'bronze']

const normItem = (v: unknown): string => (typeof v === 'string' ? v.trim().toLowerCase().replace(/[\s_·・.（）()]+/g, '') : '')

/** 东西：id（qinghua）、全名（青花缠枝莲纹梅瓶）、简称 / 别名（青花瓷、金元宝、铅…）都认 */
export function resolvePorcelainItem(v: unknown): PorcelainItem | null {
  const s = normItem(v)
  if (!s) return null
  return (
    PORCELAIN_ITEMS.find((x) => x.id === s) ??
    PORCELAIN_ITEMS.find((x) => normItem(x.name) === s || normItem(x.short) === s) ??
    PORCELAIN_ITEMS.find((x) => x.aliases.some((a) => normItem(a) === s)) ??
    PORCELAIN_ITEMS.find((x) => normItem(x.name).includes(s) && s.length >= 2) ??
    null
  )
}
/** 点名了没收的东西（汞 / 镉 / 锡…）：为什么没收 */
export function porcelainItemMissing(v: unknown): string | null {
  const s = typeof v === 'string' ? v.trim() : ''
  return NOT_INCLUDED[s] ?? null
}

// ── 摄影棚 / 台面颜色 ─────────────────────────────────────────────────

export const PORCELAIN_STUDIOS: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'paper', name: '米白（默认）' },
  { key: 'gray', name: '浅灰' },
  { key: 'warm', name: '暖杏' },
  { key: 'match', name: '随台面的淡色（青花配淡蓝…）' },
  { key: 'dark', name: '暗场（聚光灯更显）' },
  { key: 'black', name: '纯黑舞台' },
  { key: 'red', name: '中国红（配金银）' },
  { key: 'ink', name: '墨蓝' }
]
export const PORCELAIN_DISCS: ReadonlyArray<{ key: string; name: string; hex?: string }> = [
  { key: 'match', name: '跟着台上的东西配色（默认）' },
  { key: 'red', name: '中国红', hex: '#a3141f' },
  { key: 'black', name: '黑漆', hex: '#151517' },
  { key: 'white', name: '白', hex: '#efece6' },
  { key: 'gold', name: '金', hex: '#c9a14a' },
  { key: 'wood', name: '红木', hex: '#5a2e1c' }
]

// ── 风格 ─────────────────────────────────────────────────────────────

export const PORCELAIN_GROUPS: ReadonlyArray<{ key: PorcelainGroup; name: string; desc: string; media: string }> = [
  {
    key: 'swap',
    name: '翻转换装',
    desc: '一个和地面齐平的圆台，台上是「一对」：一件比人还大的瓷器（金属），抠好的人站在它正前方；翻板 / 旋转 / 屏风 / 升降 / 熄灯 / 烟雾 / 光环扫描 / 碎瓷，换成下一对（青花配一套造型 → 霁红配下一套）—— 做变装',
    media: 'person 给 2–4 个人（同一个人的几套造型，全身像；没抠过的工具自己抠）；items 按顺序和 person 一一配对（不给按默认）'
  },
  {
    key: 'row',
    name: '一排平移',
    desc: '所有的「一对」（大瓷器 + 正前方的人）整整齐齐排成一排，镜头逐个平移 / 甩镜 / 追光 / 走到就翻 / 依次升台过去，每到一对换一套造型，最后拉远看全景；还有平移变装、弧形、走马灯大转台、多宝格',
    media: 'items 2–9 件，person 按顺序配对（不给人就只排东西）'
  },
  {
    key: 'show',
    name: '转台展示',
    desc: '单件在转台上慢慢转（升台亮相、釉色轮换、细节巡游），对瓶迎宾（人站中间）、双台对比',
    media: '1 件（轮换 / 对比 2–4 件；对瓶中间可以放 person）'
  },
  {
    key: 'metal',
    name: '金银元宝',
    desc: '金元宝转台、元宝雨、金砖垒起、元素展台（每件后面立一块元素牌）、有毒警示（铅）、金属阵列；金属上刻着字，有毒的标出来',
    media: 'items 给金属（不给 = 金、银、铜、铋、钛、铅、青铜）'
  }
]

const G_SW = '翻转换装'
const G_RW = '一排平移'
const G_SH = '转台展示'
const G_MT = '金银元宝'
const sw = (key: string, name: string, desc: string, cfg: PorcelainCfg): PorcelainStyle => ({ key, group: 'swap', groupName: G_SW, name, desc, cfg: { seq: 'swap', labels: 'off', spin: 'on', ...cfg } })
const rw = (key: string, name: string, desc: string, cfg: PorcelainCfg): PorcelainStyle => ({ key, group: 'row', groupName: G_RW, name, desc, cfg: { labels: 'on', spin: 'on', finale: 'pull', ...cfg } })
const sh = (key: string, name: string, desc: string, cfg: PorcelainCfg): PorcelainStyle => ({ key, group: 'show', groupName: G_SH, name, desc, cfg: { labels: 'on', spin: 'on', ...cfg } })
const mt = (key: string, name: string, desc: string, cfg: PorcelainCfg): PorcelainStyle => ({ key, group: 'metal', groupName: G_MT, name, desc, cfg: { labels: 'on', spin: 'on', metal: true, ...cfg } })

/**
 * 全部风格。cfg：seq 动作（swap 一个台换东西 / row 一排平移 / arc 弧形 / carousel 大转台 / grid 多宝格 / solo 单件 / set 几个台同时摆着 / rain 元宝雨 / stack 垒起来），
 * via 换的办法（flip 翻板 / spin 高速旋转 / screen 屏风转台 / lift 升降 / blackout 熄灯 / smoke 烟雾 / scan 光环扫描 / shatter 碎瓷），axis 翻的轴（x 前后翻 / z 左右翻），dir 往前（1）/ 往后（-1），
 * chain 越翻越快，pattern（items 只放东西、不配人），walk 人跟着镜头走（经过每件换一套造型），cam 镜头（pan 平移 / whip 甩镜 / lineup 先全景再逐个 / push 慢推 / detail 细节巡游），
 * light（follow 只有镜头到的那个亮），reveal 到了才亮出来（flip 翻上来 / rise 升上来），enter（rise 从坑里升上来），set（pair 对瓶 / duo 对比 / lineup 阵列），
 * tiles 元素牌，hazard 有毒警示，sparkle 金光，beam 看得见的光柱，labels 名字标签，spin 台上的东西自己慢慢转，finale（hold 停住 / pull 拉远看全部），
 * items 默认放哪几件（逗号分开），metal 默认放金属，studio 摄影棚。
 */
export const PORCELAIN_STYLES: ReadonlyArray<PorcelainStyle> = [
  // ── 翻转换装（11）：台上是「一对」—— 比人大的瓷器（金属）+ 站在它正前方的人，换成下一对 ──
  sw('pc-flip', '前翻换装', '圆台像翻板一样往前翻：这一对（大瓷器和它前面的人）朝镜头倒进地里，背面的下一对从后面翻上来站好（青花配一套造型 → 霁红配下一套）', { via: 'flip', axis: 'x', dir: 1, studio: 'paper' }),
  sw('pc-flip-back', '后翻换装', '圆台往后翻：这一对往后倒下去，下一对从镜头这边翻上来', { via: 'flip', axis: 'x', dir: -1, studio: 'gray' }),
  sw('pc-flip-side', '侧翻换装', '圆台像硬币一样左右翻：这一对往一边倒进地里，下一对从另一边翻起来', { via: 'flip', axis: 'z', dir: 1, studio: 'warm' }),
  sw('pc-flip-chain', '连环翻板', '一对接一对翻、越翻越快，适合一连串变装（3–8 对）', { via: 'flip', axis: 'x', dir: 1, chain: true, studio: 'paper' }),
  sw('pc-spin', '旋转变身', '圆台带着这一对越转越快（拖影），转到最快那一下换成下一对，再慢慢停下来，正对镜头', { via: 'spin', studio: 'gray' }),
  sw('pc-screen', '旋转屏风', '圆台中间立一扇比瓷器还高的屏风（纹饰和瓷器同色），这一对在屏风前、下一对藏在屏风后；圆台转半圈换过来', { via: 'screen', studio: 'warm' }),
  sw('pc-lift', '升降换装', '圆台带着这一对降进地里（地面只剩一个黑洞），升上来的是下一对', { via: 'lift', studio: 'gray' }),
  sw('pc-blackout', '熄灯换装', '灯一下全灭，黑里换好，聚光灯先「啪」地亮、平光再亮，台上已经是下一对', { via: 'blackout', studio: 'paper' }),
  sw('pc-smoke', '烟雾换装', '台上「噗」地腾起一大团白烟把这一对裹住，烟散开站着的是下一对', { via: 'smoke', studio: 'paper' }),
  sw('pc-scan', '光环扫描', '一圈光环从瓶口往下扫，扫过的地方换成下一对（上面是新的、下面还是旧的）', { via: 'scan', studio: 'ink', beam: 'on' }),
  sw('pc-shatter', '碎瓷现身', '大瓷器碎成一地碎片、人在白光里消失，下一件瓷器的碎片从地上飞回去拼好、下一个人出现（金属不碎，换成烟雾）', { via: 'shatter', studio: 'gray' }),

  // ── 一排平移（10）：所有的「一对」排成一排，镜头过去一对换一套造型 ──
  rw('pc-row', '一排展台', '所有的一对（大瓷器 + 正前方的人）整齐排成一排，台面各配各的颜色，镜头一对对平移过去停住，最后拉远看全排', { seq: 'row', cam: 'pan', studio: 'paper' }),
  rw('pc-row-walk', '平移变装', '一排大瓷器，人站在画面正中跟着镜头走，每经过一件瓷器（甩一下）就换成配那件瓷器的一套造型', { seq: 'row', cam: 'pan', walk: true, labels: 'off', studio: 'gray' }),
  rw('pc-row-spot', '追光一排', '暗场里一排，镜头走到哪一对，哪一对的聚光灯就亮（光柱看得见），走开就暗下去', { seq: 'row', cam: 'pan', light: 'follow', studio: 'dark', beam: 'on' }),
  rw('pc-row-whip', '甩镜快切', '镜头在一排之间甩过去（横向拖影），一下一对，节奏快', { seq: 'row', cam: 'whip', finale: 'hold', studio: 'gray' }),
  rw('pc-lineup', '全景巡礼', '先拉远看整排，再推进到第一对，一对对平移过去，最后再拉回全景', { seq: 'row', cam: 'lineup', studio: 'warm' }),
  rw('pc-row-flip', '走到就翻', '一排空圆台，镜头走到哪个哪个就翻过来，背面的一对翻上来站好', { seq: 'row', cam: 'pan', reveal: 'flip', studio: 'paper' }),
  rw('pc-row-rise', '依次升台', '一排地面上的黑洞，镜头走到哪个，哪个圆台就带着一对升上来', { seq: 'row', cam: 'pan', reveal: 'rise', studio: 'dark', beam: 'on' }),
  rw('pc-arc', '弧形巡礼', '一对对排成一道弧，围着镜头，镜头原地转过去一对对看（每对都正对镜头）', { seq: 'arc', studio: 'paper' }),
  rw('pc-carousel', '走马灯转台', '一个大转台和地面齐平，边上一圈小圆台各站一对，大转台一格格转，把下一对转到正前方的聚光灯下', { seq: 'carousel', finale: 'hold', studio: 'gray' }),
  rw('pc-grid', '多宝格', '红木多宝格，每一格里一个小转台站一对（按比例缩小），镜头一格格移过去，最后拉远看整面', { seq: 'grid', studio: 'warm' }),

  // ── 转台展示（6）──
  sh('pc-turntable', '转台独展', '一件大瓷器站在配色圆台上，在聚光灯下慢慢转一整圈，镜头慢推（给了人就站在它正前方）', { seq: 'solo', cam: 'push', studio: 'match' }),
  sh('pc-reveal', '升台亮相', '暗场，地上一个黑洞；聚光灯亮起，圆台带着大瓷器（和它前面的人）从坑里升上来，和地面合上', { seq: 'solo', enter: 'rise', cam: 'push', studio: 'dark', beam: 'on' }),
  sh('pc-glaze', '釉色轮换', '同一个圆台上，一圈光环从上往下扫，青花换成霁红、换成龙泉……台面颜色跟着一起变', { seq: 'swap', via: 'scan', pattern: 'items', items: 'qinghua,jihong,longquan,huangyou', studio: 'match' }),
  sh('pc-detail', '细节巡游', '镜头从瓶口的纹饰贴近开始，沿着瓶身往下看到底足，再拉远看全身（金属就是从刻字开始）', { seq: 'solo', cam: 'detail', studio: 'paper' }),
  sh('pc-pair', '对瓶迎宾', '三个圆台：两边一对一样的大瓶子（对瓶，比人高），中间站人（不给人就放第二件），一起从地里升上来，聚光灯一盏盏亮', { seq: 'set', set: 'pair', items: 'qinghua', studio: 'warm' }),
  sh('pc-duo', '双台对比', '两个圆台左右各一对（或各一件），聚光灯轮流打在一边（对比 / 前后），最后两边一起亮', { seq: 'set', set: 'duo', items: 'qinghua,jihong', studio: 'gray' }),

  // ── 金银元宝（6）──
  mt('mt-yuanbao', '元宝转台', '一个大金元宝站在圆台上慢慢转，表面一闪一闪的金光，镜头慢推（给了人：一个比人还宽的巨型元宝，人站在它正前方）', { seq: 'solo', cam: 'push', sparkle: true, items: 'gold', studio: 'red' }),
  mt('mt-rain', '元宝雨', '金银元宝从天上哗哗掉下来，弹两下铺一地，最后一个大元宝砸在圆台正中', { seq: 'rain', items: 'gold,silver', studio: 'red' }),
  mt('mt-stack', '金砖垒起', '金属锭一块块从上面落下来，在圆台上垒成金字塔（每块正面刻着字）', { seq: 'stack', items: 'gold,silver,copper', spin: 'off', studio: 'dark' }),
  mt('mt-row', '元素展台', '一排圆台放各种金属，每件后面立一块元素周期表牌子（符号、序号、名字），镜头逐个平移；有毒的牌子和标签标红', { seq: 'row', cam: 'pan', tiles: true, finale: 'pull', studio: 'gray' }),
  mt('mt-toxic', '有毒警示', '暗场里一块铅锭，台面一圈黄黑警示条，红光一下下闪，锭上刻着「有毒」，标签红色警示', { seq: 'solo', cam: 'push', hazard: true, items: 'lead', studio: 'dark' }),
  mt('mt-lineup', '金属阵列', '几种金属一字排开同时摆着，聚光灯一盏盏点亮（每件一个标签），最后全亮', { seq: 'set', set: 'lineup', studio: 'ink' })
]

export const PORCELAIN_STYLE_KEYS: ReadonlyArray<string> = PORCELAIN_STYLES.map((s) => s.key)

// ── 名字解析 ────────────────────────────────────────────────────────

const norm = (v: unknown): string => (typeof v === 'string' ? v.trim().toLowerCase().replace(/[\s_·・.]+/g, '') : '')

const STYLE_ALIASES: Record<string, string> = {
  瓷器: 'pc-flip', 翻板: 'pc-flip', 翻转: 'pc-flip', 变装: 'pc-flip', 换装: 'pc-flip', 前翻: 'pc-flip', 后翻: 'pc-flip-back', 侧翻: 'pc-flip-side', 连翻: 'pc-flip-chain',
  旋转: 'pc-spin', 转圈: 'pc-spin', 屏风: 'pc-screen', 升降: 'pc-lift', 熄灯: 'pc-blackout', 关灯: 'pc-blackout', 烟雾: 'pc-smoke', 扫描: 'pc-scan', 光环: 'pc-scan', 碎裂: 'pc-shatter', 碎瓷: 'pc-shatter',
  一排: 'pc-row', 平移: 'pc-row', 排一行: 'pc-row', 追光: 'pc-row-spot', 甩镜: 'pc-row-whip', 全景: 'pc-lineup', 弧形: 'pc-arc', 走马灯: 'pc-carousel', 大转台: 'pc-carousel', 多宝阁: 'pc-grid', 博古架: 'pc-grid',
  平移变装: 'pc-row-walk', 走一排: 'pc-row-walk',
  转台: 'pc-turntable', 展示: 'pc-turntable', 亮相: 'pc-reveal', 升台: 'pc-reveal', 轮换: 'pc-glaze', 细节: 'pc-detail', 对瓶: 'pc-pair', 对比: 'pc-duo',
  元宝: 'mt-yuanbao', 金元宝: 'mt-yuanbao', 元宝雨: 'mt-rain', 金砖: 'mt-stack', 元素: 'mt-row', 周期表: 'mt-row', 有毒: 'mt-toxic', 警示: 'mt-toxic', 金属: 'mt-lineup'
}

/** 风格：key（pc-flip）、中文名（前翻换装）、别名（翻板 / 变装 / 一排 / 元宝雨…）都认 */
export function resolvePorcelainStyle(v: unknown): PorcelainStyle | null {
  const s = norm(v)
  if (!s) return null
  const byKey = PORCELAIN_STYLES.find((x) => norm(x.key) === s) ?? PORCELAIN_STYLES.find((x) => norm(x.name) === s)
  if (byKey) return byKey
  const alias = STYLE_ALIASES[s]
  if (alias) return PORCELAIN_STYLES.find((x) => x.key === alias) ?? null
  return PORCELAIN_STYLES.find((x) => norm(x.name).includes(s) || (s.length >= 2 && s.includes(norm(x.name)))) ?? null
}

/** 用户能单独换的参数（disc 另外还收 #rrggbb） */
export const PORCELAIN_OPTION_KEYS: Record<string, { values: ReadonlyArray<string>; desc: string }> = {
  studio: { values: PORCELAIN_STUDIOS.map((x) => x.key), desc: '摄影棚颜色（地面和后墙一种颜色）' },
  disc: { values: PORCELAIN_DISCS.map((x) => x.key), desc: '圆台台面颜色：match 跟着台上的东西配色（默认）/ 固定一种（也可以写 #rrggbb）' },
  labels: { values: ['on', 'off'], desc: '名字标签（有毒的金属不管开不开都标）' },
  spin: { values: ['on', 'off'], desc: '台上的瓷器 / 金属自己慢慢转' },
  beam: { values: ['on', 'off'], desc: '看得见的聚光灯光柱（暗场更明显）' },
  finale: { values: ['hold', 'pull'], desc: '结尾：停在最后一个 / 拉远看全部（一排类）' },
  open: { values: ['fade', 'cut'], desc: '开场：从黑里淡入 / 直接开始（接在别的画面后面用 cut）' }
}

const HEX = /^#[0-9a-f]{6}$/i

export function mergePorcelainOptions(style: PorcelainStyle, options: unknown): { cfg: PorcelainCfg; bad: string[] } {
  const cfg: PorcelainCfg = { ...style.cfg }
  const bad: string[] = []
  if (!options || typeof options !== 'object') return { cfg, bad }
  for (const [k, v] of Object.entries(options as Record<string, unknown>)) {
    const spec = PORCELAIN_OPTION_KEYS[k]
    if (!spec) {
      bad.push(`${k}（没有这个参数）`)
      continue
    }
    const val = typeof v === 'string' ? v.trim() : typeof v === 'boolean' ? (v ? 'on' : 'off') : ''
    if (k === 'disc' && HEX.test(val)) cfg.disc = val.toLowerCase()
    else if (val && spec.values.includes(val)) cfg[k] = val
    else bad.push(`${k}=${String(v)}（可选：${spec.values.join(' / ')}${k === 'disc' ? ' / #rrggbb' : ''}）`)
  }
  return { cfg, bad }
}

/** 台面颜色：match = 东西自己的；固定色 / #rrggbb 全部换成它 */
function discOf(cfg: PorcelainCfg, own: { disc: string; line: string }): { disc: string; line: string } {
  const d = String(cfg.disc || 'match')
  if (d === 'match') return own
  if (HEX.test(d)) return { disc: d, line: own.line }
  const hit = PORCELAIN_DISCS.find((x) => x.key === d)
  return hit && hit.hex ? { disc: hit.hex, line: own.line } : own
}

// ── 出场顺序 ────────────────────────────────────────────────────────

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const r3 = (v: number): number => Math.round(v * 1000) / 1000
const r2 = (v: number): number => Math.round(v * 100) / 100

/** 每种动作放几个出场：默认 / 最少 / 最多 */
export function porcelainCounts(cfg: PorcelainCfg): { def: number; min: number; max: number } {
  const seq = String(cfg.seq || 'swap')
  if (seq === 'swap') return cfg.pattern === 'items' ? { def: 4, min: 2, max: 6 } : cfg.chain ? { def: 4, min: 3, max: 8 } : { def: 3, min: 2, max: 6 }
  if (seq === 'row') return { def: cfg.tiles ? 5 : 4, min: 2, max: 7 }
  if (seq === 'arc') return { def: 5, min: 3, max: 7 }
  if (seq === 'carousel') return { def: 5, min: 3, max: 6 }
  if (seq === 'grid') return { def: 6, min: 4, max: 9 }
  if (seq === 'set') return cfg.set === 'pair' ? { def: 3, min: 3, max: 3 } : cfg.set === 'duo' ? { def: 2, min: 2, max: 2 } : { def: 4, min: 3, max: 5 }
  if (seq === 'rain') return { def: 2, min: 1, max: 3 }
  if (seq === 'stack') return { def: 3, min: 1, max: 6 }
  return { def: 1, min: 1, max: 1 }
}

/** 风格要不要人（工具层提醒用） */
export function porcelainNeeds(style: PorcelainStyle): { person: 'need' | 'optional' | 'no'; media: string } {
  const cfg = style.cfg
  // 不放人的：釉色轮换、元宝雨、金砖、有毒警示、细节巡游（人会挡住纹饰）、元素展台（挡住元素牌）、金属阵列
  if (cfg.pattern === 'items' || cfg.seq === 'rain' || cfg.seq === 'stack' || cfg.hazard || cfg.cam === 'detail' || cfg.tiles || cfg.set === 'lineup') return { person: 'no', media: cfg.seq === 'solo' ? '1 件瓷器 / 金属' : '瓷器 / 金属' }
  if (cfg.seq === 'swap') return { person: 'need', media: '2–4 个人（同一个人的几套造型，全身像）+ 每人配一件瓷器 / 金属（items 按顺序配对）' }
  if (cfg.walk) return { person: 'need', media: '2–4 个人（几套造型）+ 一排瓷器，人和瓷器按顺序配对' }
  if (cfg.seq === 'set' && cfg.set === 'pair') return { person: 'optional', media: '一对大瓶子 + 中间站的人（可选）' }
  if (cfg.seq === 'solo') return { person: 'optional', media: '1 件瓷器 / 金属（给了人就站在它正前方）' }
  return { person: 'optional', media: '瓷器 / 金属（给了人就和东西按顺序配成一对一对）' }
}

const itemSlot = (it: PorcelainItem, cfg: PorcelainCfg): PorcelainSlot => {
  const d = discOf(cfg, it)
  return {
    kind: 'item',
    id: it.id,
    itemKind: it.kind,
    family: it.family,
    name: it.name,
    short: it.short,
    sub: it.sub,
    disc: d.disc,
    line: d.line,
    ...(it.symbol ? { symbol: it.symbol } : {}),
    ...(it.number ? { number: it.number } : {}),
    ...(it.toxic ? { toxic: it.toxic } : {})
  }
}

export type PorcelainSlotSpec = {
  style: PorcelainStyle
  cfg: PorcelainCfg
  /** 点名的东西（已解析）；不给按风格默认 */
  items?: ReadonlyArray<PorcelainItem>
  /** 有几个人（person 列表的长度） */
  persons: number
}

/**
 * 排出场：每个出场是「一对」—— 一件（比人大的）瓷器 / 金属 + 站在它正前方的人，items 和 person 按顺序一一配对（人少就轮着用）。
 * 不给人就只有东西；对瓶迎宾两边同一件、中间只站人；元宝雨 / 金砖 / 有毒警示 / 釉色轮换不放人。
 */
export function porcelainSlots(spec: PorcelainSlotSpec): { slots: PorcelainSlot[]; notes: string[]; errors: string[] } {
  const { cfg, style } = spec
  const notes: string[] = []
  const errors: string[] = []
  const seq = String(cfg.seq || 'swap')
  const C = porcelainCounts(cfg)
  const P = Math.max(0, Math.min(4, Math.round(spec.persons) || 0))
  const given = spec.items && spec.items.length ? [...spec.items] : null
  const defIds = typeof cfg.items === 'string' && cfg.items ? String(cfg.items).split(',') : cfg.metal ? PORCELAIN_DEFAULT_METALS : PORCELAIN_DEFAULT_VASES
  const defaults = defIds.map((id) => PORCELAIN_ITEMS.find((x) => x.id === id)).filter((x): x is PorcelainItem => Boolean(x))
  // 东西池：点名的在前，不够用默认的补（只在没点名时补）
  const pool = (n: number): PorcelainItem[] => {
    const src = given ?? defaults
    const out: PorcelainItem[] = []
    for (let i = 0; i < n; i += 1) out.push(src[i % src.length])
    if (given && n > given.length && !['rain', 'stack'].includes(seq)) notes.push(`点名了 ${given.length} 件，这一款要 ${n} 个出场，轮着用（会重复）`)
    return out
  }
  const needs = porcelainNeeds(style)
  const usePersons = P > 0 && needs.person !== 'no'
  /** n 对：第 k 件配第 k 个人（人少就轮着用） */
  const pairs = (n: number): PorcelainSlot[] => pool(n).map((it, k) => ({ ...itemSlot(it, cfg), ...(usePersons ? { person: k % P } : {}) }) as PorcelainSlot)
  let slots: PorcelainSlot[] = []
  if (P && !usePersons) notes.push(`「${style.name}」不放人，person 没用上`)

  if (seq === 'set' && cfg.set === 'pair') {
    // 对瓶：两边同一件（比人高的一对瓶子），中间只站人；不给人中间放第二件
    const things = given ?? defaults
    const side = things[0]
    const mid: PorcelainSlot = usePersons
      ? { kind: 'person', person: 0, name: '人 1', disc: discOf(cfg, side).disc, line: discOf(cfg, side).line }
      : itemSlot(things[1] ?? (PORCELAIN_ITEMS.find((x) => x.id === 'fencai') as PorcelainItem), cfg)
    slots = [itemSlot(side, cfg), mid, itemSlot(side, cfg)]
    if (P > 1) notes.push('对瓶中间只站一个人，只用第一个 person')
  } else if (seq === 'solo') {
    slots = pairs(1)
    if (given && given.length > 1) notes.push(`「${style.name}」只放一件，只用第一件（${given[0].name}）`)
    if (usePersons && P > 1) notes.push(`「${style.name}」只站一个人，只用第一个 person`)
  } else {
    // 配对：给了几件就几对；只给了人就按人数（不少于默认）；都没给按默认
    const want = given ? given.length : usePersons ? Math.max(C.def, P) : C.def
    const n = clamp(want, C.min, ['rain', 'stack'].includes(seq) ? Math.max(C.max, want) : C.max)
    slots = pairs(n)
    if (usePersons && P < n && needs.person === 'need') notes.push(`${n} 件东西只给了 ${P} 个人：人轮着用（同一套造型会出现两次），每件配一套造型最好`)
    if (usePersons && P > n) notes.push(`${P} 个人只配上了前 ${n} 个（「${style.name}」最多 ${C.max} 对）`)
    if (needs.person === 'need' && !usePersons) notes.push(`没给人：「${style.name}」只换瓷器 / 金属；变装要给 person（每套造型配一件）`)
    if (given && given.length > n) notes.push(`「${style.name}」最多 ${C.max} 件，只用前 ${n} 件`)
  }
  if (slots.some((s) => s.kind === 'item' && s.toxic)) notes.push('里面有有毒的金属（铅）：模型上刻着「有毒」，标签用红色警示（labels 关了也标）')
  if (cfg.via === 'shatter' && slots.some((s) => s.kind === 'item' && s.family === 'metal')) notes.push('金属不碎：碎瓷现身里金属那一下换成烟雾')
  return { slots, notes, errors }
}

// ── 时间规划 ────────────────────────────────────────────────────────

export type PorcelainCue = { id: string; at: number; gain: number; why: string; dur?: number }
export type PorcelainSample = { t: number; label: string }
export type PorcelainBeat = { at: number; end: number }
export type PorcelainMark = { at: number; end: number; hold: number; slot: number }
export type PorcelainPlan = {
  family: 'porcelain'
  total: number
  /** setup 开场 / body 主体 / finale 结尾（含标题停留）/ tail 定格 */
  beats: Record<string, PorcelainBeat>
  /** 每个出场：at–end 换上来（镜头过去 / 翻过来…），end–hold 停住看；第 0 个 at = end（开场就在） */
  marks: PorcelainMark[]
  slots: PorcelainSlot[]
  title: PorcelainBeat | null
  cues: PorcelainCue[]
  samples: PorcelainSample[]
  notes: string[]
}
export type PorcelainPlanSpec = {
  style: PorcelainStyle
  cfg: PorcelainCfg
  slots: PorcelainSlot[]
  duration?: number
  title?: string
  sfx?: 'sparse' | 'normal' | 'off'
  sfxGain?: number
}

export const PORCELAIN_MIN_SEC = 3
export const PORCELAIN_MAX_SEC = 30
export const PORCELAIN_MAX_PERSONS = 4

/** 换的办法：换一次多久、换完停多久 */
const VIA_T: Record<string, [number, number]> = {
  flip: [0.8, 1.5],
  spin: [1.7, 1.5],
  screen: [1.25, 1.5],
  lift: [2.0, 1.4],
  blackout: [1.0, 1.5],
  smoke: [1.3, 1.4],
  scan: [1.5, 1.4],
  shatter: [1.5, 1.6]
}

/** 每种动作的节奏：setup 开场、act0 第一个出场前的动作、act / hold 每个出场、main 单件主体、finale 结尾 */
function seqTiming(cfg: PorcelainCfg): { setup: number; act0: number; hold0: number; act: number; hold: number; finale: number } {
  const seq = String(cfg.seq || 'swap')
  const pull = cfg.finale === 'pull'
  switch (seq) {
    case 'swap': {
      const [act, hold] = VIA_T[String(cfg.via)] ?? VIA_T.flip
      return { setup: 0.6, act0: 0, hold0: 1.4, act, hold, finale: 0.7 }
    }
    case 'row': {
      const whip = cfg.cam === 'whip'
      const lineup = cfg.cam === 'lineup'
      const extra = cfg.reveal === 'flip' || cfg.reveal === 'rise' ? 0.7 : 0
      return { setup: lineup ? 1.7 : 0.5, act0: lineup ? 1.1 : 0, hold0: 1.5 + extra, act: whip ? 0.34 : 1.05, hold: (whip ? 1.15 : 1.5) + extra, finale: pull ? 1.9 : 0.7 }
    }
    case 'arc':
      return { setup: 0.5, act0: 0, hold0: 1.5, act: 1.1, hold: 1.5, finale: pull ? 1.8 : 0.7 }
    case 'carousel':
      return { setup: 0.8, act0: 0, hold0: 1.5, act: 1.25, hold: 1.4, finale: pull ? 1.6 : 0.7 }
    case 'grid':
      return { setup: 1.5, act0: 1.1, hold0: 1.4, act: 1.0, hold: 1.4, finale: pull ? 1.9 : 0.7 }
    case 'solo':
      if (cfg.enter === 'rise') return { setup: 2.2, act0: 0, hold0: 3.6, act: 0, hold: 0, finale: 0.8 }
      if (cfg.cam === 'detail') return { setup: 0.4, act0: 0, hold0: 6.0, act: 0, hold: 0, finale: 0.8 }
      return { setup: 0.6, act0: 0, hold0: cfg.hazard ? 4.4 : 4.8, act: 0, hold: 0, finale: 0.8 }
    case 'set':
      if (cfg.set === 'pair') return { setup: 2.3, act0: 0.35, hold0: 0.9, act: 0.35, hold: 0.9, finale: 1.4 }
      if (cfg.set === 'duo') return { setup: 0.8, act0: 0.4, hold0: 1.7, act: 0.4, hold: 1.7, finale: 1.6 }
      return { setup: 0.7, act0: 0.3, hold0: 1.05, act: 0.3, hold: 1.05, finale: 1.6 }
    case 'rain':
      return { setup: 0.2, act0: 0, hold0: 4.6, act: 0, hold: 0, finale: 1.0 }
    case 'stack':
      return { setup: 0.4, act0: 0, hold0: 0, act: 0, hold: 0, finale: 1.8 }
    default:
      return { setup: 0.6, act0: 0, hold0: 3.6, act: 0, hold: 0, finale: 0.8 }
  }
}

/** 金砖垒起：一共几块、每块落下的间隔（3-2-1 金字塔） */
export const PORCELAIN_STACK_BARS = 6
const STACK_GAP = 0.52

export function planPorcelain(spec: PorcelainPlanSpec): PorcelainPlan {
  const notes: string[] = []
  const cfg = spec.cfg
  const seq = String(cfg.seq || 'swap')
  const via = String(cfg.via || '')
  const T = seqTiming(cfg)
  const slots = spec.slots.length ? spec.slots : []
  const n = Math.max(1, seq === 'solo' || seq === 'rain' || seq === 'stack' ? 1 : slots.length)
  const hasTitle = Boolean(spec.title && spec.title.trim())
  const titleHold = hasTitle ? 1.2 : 0
  const tail = 0.25
  // 连环翻板：越往后越快
  const speed = (k: number): number => (cfg.chain ? Math.max(0.5, Math.pow(0.84, k - 1)) : 1)
  const holdK = (k: number): number => (cfg.chain ? Math.max(0.42, Math.pow(0.72, k - 1)) : 1)
  let body = T.act0 + T.hold0
  for (let k = 1; k < n; k += 1) body += T.act * speed(k) + T.hold * holdK(k)
  if (seq === 'stack') body = PORCELAIN_STACK_BARS * STACK_GAP + 0.6
  let natural = T.setup + body + T.finale + titleHold + tail
  let s = 1
  const want = Number(spec.duration)
  if (Number.isFinite(want) && want > 0) {
    let w = want
    if (w < PORCELAIN_MIN_SEC || w > PORCELAIN_MAX_SEC) {
      notes.push(`${r2(w)} 秒不合适，按 ${clamp(w, PORCELAIN_MIN_SEC, PORCELAIN_MAX_SEC)} 秒排（${PORCELAIN_MIN_SEC}–${PORCELAIN_MAX_SEC} 秒）`)
      w = clamp(w, PORCELAIN_MIN_SEC, PORCELAIN_MAX_SEC)
    }
    s = (w - tail) / Math.max(0.1, natural - tail)
    if (s < 0.55 || s > 2.4) {
      const s2 = clamp(s, 0.55, 2.4)
      notes.push(`放进 ${r2(w)} 秒${s < 0.55 ? '太挤' : '太松'}，按 ${r2((natural - tail) * s2 + tail)} 秒排`)
      s = s2
    }
  }
  natural = 0
  const beats: Record<string, PorcelainBeat> = {}
  const marks: PorcelainMark[] = []
  let t = T.setup * s
  beats.setup = { at: 0, end: r3(t) }
  if (seq === 'stack') {
    for (let k = 0; k < PORCELAIN_STACK_BARS; k += 1) {
      const at = t + k * STACK_GAP * s
      marks.push({ at: r3(at), end: r3(at + 0.42 * s), hold: r3(at + STACK_GAP * s), slot: k % Math.max(1, slots.length) })
    }
    t += body * s
  } else {
    marks.push({ at: r3(t), end: r3(t + T.act0 * s), hold: r3(t + (T.act0 + T.hold0) * s), slot: 0 })
    t += (T.act0 + T.hold0) * s
    for (let k = 1; k < n; k += 1) {
      const at = t
      const end = at + T.act * speed(k) * s
      const hold = end + T.hold * holdK(k) * s
      marks.push({ at: r3(at), end: r3(end), hold: r3(hold), slot: k })
      t = hold
    }
  }
  beats.body = { at: beats.setup.end, end: r3(t) }
  beats.finale = { at: r3(t), end: r3(t + (T.finale + titleHold) * s) }
  t += (T.finale + titleHold) * s
  const total = r3(t + tail)
  beats.tail = { at: beats.finale.end, end: total }

  let title: PorcelainBeat | null = null
  if (hasTitle) title = { at: r3(beats.finale.at + Math.min(0.5, T.finale * 0.4) * s), end: total }

  // ── 音效 ──
  const cues: PorcelainCue[] = []
  const mode = spec.sfx === 'off' ? 'off' : spec.sfx === 'normal' ? 'normal' : 'sparse'
  const base = Number.isFinite(Number(spec.sfxGain)) ? clamp(Number(spec.sfxGain), -30, 6) : -10
  const cue = (id: string, at: number, gain: number, why: string, dur?: number): void => {
    if (mode === 'off' || !(at >= 0) || at > total - 0.02) return
    if (cues.some((c) => Math.abs(c.at - at) < 0.07)) return
    cues.push({ id, at: r3(at), gain: base + gain, why, ...(dur ? { dur: r2(dur) } : {}) })
  }
  const metalAt = (k: number): boolean => {
    const sl = slots[k]
    return Boolean(sl && sl.kind === 'item' && sl.family === 'metal')
  }
  const vaseAt = (k: number): boolean => {
    const sl = slots[k]
    return Boolean(sl && sl.kind === 'item' && sl.itemKind === 'vase')
  }
  marks.forEach((m, k) => {
    const d = m.end - m.at
    if (seq === 'swap' && k > 0) {
      if (via === 'flip') {
        cue('whoosh', m.at + d * 0.5, -10, '翻过去')
        cue(metalAt(k) ? 'metal-hit' : 'thud', m.end, -14, '台面合上')
      } else if (via === 'spin') {
        cue('spin', m.at, -14, '转起来', d)
        cue('whoosh', m.at + d * 0.5, -12, '换')
        if (mode === 'normal') cue('bling', m.end, -16, '停稳')
      } else if (via === 'screen') {
        cue('whoosh-soft', m.at + d * 0.5, -10, '屏风转过去')
        cue('wood-hit', m.end, -18, '转到位')
      } else if (via === 'lift') {
        cue('whoosh-down', m.at + d * 0.25, -12, '降下去')
        cue('whoosh-up', m.at + d * 0.8, -12, '升上来')
        cue('thud', m.end, -16, '合上')
      } else if (via === 'blackout') {
        cue('switch-off', m.at, -10, '灭灯')
        cue('switch-on', m.at + d * 0.62, -8, '聚光灯亮')
      } else if (via === 'smoke') cue('poof', m.at + d * 0.3, -8, '腾起烟')
      else if (via === 'scan') cue('scanner', m.at, -14, '光环扫下来', d)
      else if (via === 'shatter') {
        if (vaseAt(k - 1)) {
          cue('ice-break', m.at + d * 0.08, -6, '瓷器碎了')
          if (mode === 'normal') cue('glass', m.at + d * 0.45, -16, '碎片落地')
        }
        if (vaseAt(k)) cue('reverse', m.at + d * 0.85, -10, '碎片飞回去拼好')
        if (!vaseAt(k - 1) && !vaseAt(k)) cue('poof', m.at + d * 0.3, -8, '腾起烟')
      }
    } else if ((seq === 'row' || seq === 'arc' || seq === 'grid') && (k > 0 || m.end > m.at)) {
      cue(cfg.cam === 'whip' ? 'whip' : 'whoosh-soft', m.at + d * 0.5, cfg.cam === 'whip' ? -10 : -16, '镜头过去')
      if (cfg.reveal === 'flip') {
        cue('whoosh', m.end + 0.3 * s, -12, '翻上来')
        cue('thud', m.end + 0.62 * s, -16, '合上')
      } else if (cfg.reveal === 'rise') cue('whoosh-up', m.end + 0.25 * s, -12, '升上来')
      if (cfg.light === 'follow') cue('switch-on', m.end - 0.05, -14, '聚光灯亮')
    } else if (seq === 'carousel' && k > 0) cue('whoosh-soft', m.at + d * 0.5, -14, '转盘转一格')
    else if (seq === 'set') cue('switch-on', m.at + 0.02, -12, '聚光灯亮')
    else if (seq === 'stack') cue('metal-hit', m.end - 0.03, -10 - (k % 2) * 2, '落下来')
  })
  if (seq === 'set' && cfg.set === 'pair') cue('whoosh-up', 0.3 * s, -12, '升上来', 1.6)
  if (seq === 'solo') {
    if (cfg.enter === 'rise') {
      cue('switch-on', 0.25 * s, -10, '聚光灯亮')
      cue('whoosh-up', 0.6 * s, -12, '升上来', 1.4)
      cue('thud', beats.setup.end - 0.05, -16, '合上')
    }
    if (cfg.sparkle) {
      cue('bling', beats.setup.end + 0.3, -12, '金光')
      if (mode === 'normal') cue('coin', beats.setup.end + 2.2 * s, -14, '金光')
    }
    if (cfg.hazard) {
      cue('warning', beats.setup.end + 0.2, -10, '有毒警示')
      cue('sci-alarm', beats.setup.end + 1.6 * s, -18, '警示')
    }
  }
  if (seq === 'rain') {
    cue('coin-rain', 0.3 * s, -8, '元宝掉下来')
    for (let i = 0; i < (mode === 'normal' ? 6 : 3); i += 1) cue('coin-drop', (0.9 + i * 0.55) * s, -12 - (i % 2) * 3, '落地')
    cue('metal-hit', beats.setup.end + 3.6 * s, -6, '大元宝砸下来')
    cue('bling', beats.setup.end + 3.85 * s, -12, '金光')
  }
  if (cfg.finale === 'pull' && ['row', 'arc', 'grid', 'carousel'].includes(seq)) cue('zoom-out', beats.finale.at + 0.3 * s, -14, '拉远看全部')
  if (title) cue('sparkle', title.at, -12, '标题')

  // ── 抽帧点 ──
  const samples: PorcelainSample[] = []
  const sample = (tt: number, label: string): void => {
    const v = r2(clamp(tt, 0, total - 0.04))
    if (!samples.some((x) => Math.abs(x.t - v) < 0.05)) samples.push({ t: v, label })
  }
  const nameOf = (k: number): string => {
    const sl = slots[k]
    if (!sl) return ''
    if (sl.kind === 'person') return sl.name
    return sl.person !== undefined ? `${sl.short} + 人 ${sl.person + 1}` : sl.name
  }
  sample(beats.setup.end * 0.5, '开场')
  if (seq === 'stack') {
    sample(marks[2]?.end ?? beats.body.at, '垒到一半')
    sample(beats.body.end, '垒好')
  } else if (seq === 'solo' || seq === 'rain') {
    const m = marks[0]
    for (const f of [0.15, 0.45, 0.75, 0.98]) sample(m.at + (m.hold - m.at) * f, seq === 'rain' ? '元宝雨' : '主体')
  } else {
    marks.slice(0, 7).forEach((m, k) => {
      if (m.end - m.at > 0.2 && seq !== 'set') sample(m.at + (m.end - m.at) * 0.5, k ? `换到第 ${k + 1} 个` : '过去')
      sample(m.end + (m.hold - m.end) * 0.6, `${k + 1}. ${nameOf(m.slot)}`)
    })
  }
  sample(beats.finale.at + (beats.finale.end - beats.finale.at) * 0.6, title ? '结尾 + 标题' : '结尾')
  sample(total - 0.06, '最后一帧')
  samples.sort((a, b) => a.t - b.t)
  let picked = samples
  if (samples.length > 12) {
    picked = []
    for (let i = 0; i < 12; i += 1) picked.push(samples[Math.round((i * (samples.length - 1)) / 11)])
  }
  cues.sort((a, b) => a.at - b.at)
  return { family: 'porcelain', total, beats, marks, slots, title, cues, samples: picked, notes }
}

/** 场景页面：三维片头引擎（ES 模块）的 porcelain 组，参数在 MG.params.intro（人在 params.__assets） */
export const PORCELAIN_SCENE_HTML = [
  '<script type="module">',
  "import { mountIntro } from 'kb-mg://lib/mg/kit/intro3d.js'",
  'await mountIntro(MG.params.intro)',
  '</script>',
  ''
].join('\n')
