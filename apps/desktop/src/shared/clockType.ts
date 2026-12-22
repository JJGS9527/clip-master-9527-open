/**
 * 时钟剪辑（make_clock_scene）的目录 + 时间规划（纯数据 + 纯函数，工具层、预览样片脚本、自检共用；Node 22.18+ 能直接 import）。
 *
 * 画面由三维片头引擎画：resources/mg/kit/intro3d.js 的 clock 这一组（intro3d-clock*.js，three.js，和 MG 渲染进程里画成片的是同一份代码）。
 *
 * 四组：
 * - sweep 扫盘外环：真三维挂钟，秒针快速扫一圈，扫过的地方一格格露出素材（30° / 45° / 60° 扇形，外端是秒针针尖画出的那段圆弧）；
 *   扫完镜头拉出钟外，钟外一圈是每一格对应的完整图片（圆角 + 阴影，有相框 / 无相框，竖在每格弧线中点的径向上），
 *   镜头往左 / 右 / 上 / 下平移对准那边的图片，快到正中心时外环开始转（顿挫 / 回弹 / 一口气转过去）；
 * - numbers 数字换图：表盘上的数字换成一张张图片，镜头贴着秒针针尖跟着走，秒针指到哪张，哪张弹起来；
 * - face 表盘换画：表盘内圆就是画面（图片 / 视频），秒针极速扫一圈换下一张；
 * - dial 拨轮：老式电话拨号盘那样的转轮（只有转轮，没有电话），每个孔里一张圆形 / 方形素材，镜头跟着正在拨的那张走；
 *   松手后整个转轮快速回转一圈，回转时镜头不动，等转轮慢下来快停时，镜头沿着这一圈从松手的位置挪到下一次拨的起点。
 *
 * 结尾默认最后一张素材铺满整屏（最后几帧是素材原样整屏，接下一段不跳）；finale:"hold" 停在钟 / 转轮上。
 */

export type ClockCfg = Record<string, string | number | boolean>
export type ClockGroup = 'sweep' | 'numbers' | 'face' | 'dial'
export type ClockStyle = {
  key: string
  group: ClockGroup
  /** 分组名（预览窗口里的小标题） */
  groupName: string
  name: string
  desc: string
  cfg: ClockCfg
}

export const CLOCK_GROUPS: ReadonlyArray<{ key: ClockGroup; name: string; desc: string; media: string }> = [
  {
    key: 'sweep',
    name: '扫盘外环',
    desc: '三维挂钟，秒针快速扫一圈，扫过的地方一格格露出素材（30° / 45° / 60° 扇形，外端是弧形）；扫完镜头拉出钟外，外面一圈是每格对应的完整图片（圆角带阴影），镜头往左 / 右 / 上 / 下平移对准那张，外环顿挫 / 回弹着转，最后一张铺满',
    media: '2–12 个素材（30° 一圈 12 格、45° 8 格、60° 6 格，一格一个，素材少就轮着用）'
  },
  {
    key: 'numbers',
    name: '数字换图',
    desc: '表盘上的数字换成一张张圆形 / 圆角方形的图片，镜头贴着秒针针尖跟着走（跟着转 / 只平移），秒针指到哪张哪张弹起来',
    media: '3–12 个素材（一个数字位一个；auto 按素材个数排在表盘一圈）'
  },
  {
    key: 'face',
    name: '表盘换画',
    desc: '表盘内圆就是画面（图片、视频都行），秒针极速扫一圈就换下一张：扫过的地方换成下一张 / 柔边扫换 / 扫完一刀切 / 双头针对扫 / 倒着扫',
    media: '1–12 个素材（扫一圈换一个）'
  },
  {
    key: 'dial',
    name: '拨轮',
    desc: '老式拨号转轮（只有转轮，没有电话），每个孔里一张圆形 / 方形素材；镜头跟着正在拨的那张走到止挡，松手后整个转轮快速回转一圈（镜头不动），快停时镜头沿着这一圈挪到下一次拨的起点',
    media: '1–8 个素材（拨一次一个；孔比素材多时其余的孔轮着放）'
  }
]

// ── 选项表（cfg 里的值；用户也可以用 options 单独换）──────────────────

/** 钟的样子（表盘、刻度、指针、表圈） */
export const CLOCK_LOOKS: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'classic', name: '经典挂钟（米白表盘、阿拉伯数字、镀铬表圈、红秒针）' },
  { key: 'station', name: '站台钟（白表盘、黑色粗刻度、红色圆头秒针、黑表圈）' },
  { key: 'noir', name: '黑金（黑表盘、细金刻度、金色剑形针、枪灰表圈）' },
  { key: 'vintage', name: '复古（旧米黄表盘、罗马数字、蓝钢针、黄铜表圈）' },
  { key: 'wood', name: '原木（浅色表盘、圆点刻度、胡桃木表圈）' },
  { key: 'minimal', name: '极简（浅灰表盘、只有刻度、拉丝铝表圈、橙色秒针）' },
  { key: 'neon', name: '霓虹（深蓝表盘、发光青色刻度、粉色秒针）' },
  { key: 'marble', name: '大理石（白大理石表盘、金色罗马数字、金表圈）' },
  { key: 'kitchen', name: '厨房挂钟（白表盘、红色塑料表圈）' },
  { key: 'pastel', name: '马卡龙（奶白表盘、薄荷绿塑料表圈、粉色秒针）' }
]
/** 拨轮的材质 */
export const CLOCK_WHEELS: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'black', name: '黑色电木（经典）' },
  { key: 'ivory', name: '象牙白' },
  { key: 'chrome', name: '镀铬' },
  { key: 'red', name: '正红' },
  { key: 'brass', name: '黄铜' },
  { key: 'clear', name: '透明亚克力' },
  { key: 'wood', name: '胡桃木' },
  { key: 'mint', name: '薄荷绿' }
]
/** 钟 / 转轮放在什么上面（背景） */
export const CLOCK_BGS: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'paper', name: '白纸（默认）' },
  { key: 'cream', name: '米色纸' },
  { key: 'linen', name: '亚麻布' },
  { key: 'concrete', name: '水泥灰' },
  { key: 'walnut', name: '深色胡桃木' },
  { key: 'wood', name: '浅色木桌' },
  { key: 'marble', name: '白大理石' },
  { key: 'dark', name: '黑丝绒' }
]
/** 外环图片的相框 */
export const CLOCK_FRAMES: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'none', name: '无相框（圆角图片 + 阴影）' },
  { key: 'white', name: '白边相纸' },
  { key: 'polaroid', name: '拍立得（下边宽）' },
  { key: 'black', name: '黑色细框' },
  { key: 'wood', name: '木相框' },
  { key: 'gold', name: '金色画框' }
]

const GROUP_NAMES: Record<ClockGroup, string> = { sweep: '扫盘外环', numbers: '数字换图', face: '表盘换画', dial: '拨轮' }

const SWEEP_BASE: ClockCfg = { seq: 'sweep', clock: 'classic', bg: 'paper', cam: 'front', hands: 'all', wedge: '45', dir: 'left', turn: 'tick', frame: 'none', orient: 'radial', hand: 'sweep', steps: '3', marks: 'under' }
const NUM_BASE: ClockCfg = { seq: 'numbers', clock: 'classic', bg: 'paper', cam: 'front', hands: 'all', num: 'auto', thumb: 'circle', follow: 'roll', step: 'tick', spin: 'cw' }
const FACE_BASE: ClockCfg = { seq: 'face', clock: 'classic', bg: 'paper', cam: 'front', hands: 'all', wipe: 'wipe', time: 'still' }
const DIAL_BASE: ClockCfg = { seq: 'dial', wheel: 'black', bg: 'paper', cam: 'front', holes: '10', mask: 'circle', follow: 'roll', order: 'mix', turns: '1' }

const mk =
  (group: ClockGroup, base: ClockCfg) =>
    (key: string, name: string, desc: string, cfg: ClockCfg): ClockStyle => ({ key, group, groupName: GROUP_NAMES[group], name, desc, cfg: { ...base, ...cfg } })
const sw = mk('sweep', SWEEP_BASE)
const nm = mk('numbers', NUM_BASE)
const fc = mk('face', FACE_BASE)
const dl = mk('dial', DIAL_BASE)

export const CLOCK_STYLES: ReadonlyArray<ClockStyle> = [
  // ── 扫盘外环（21）──
  sw('ck-sweep', '经典扫盘', '米白挂钟，红秒针快速扫一圈，扫过的地方一格格露出素材（30° 扇形、外端是弧形）；扫完镜头拉出钟外，外面一圈是每格对应的完整图片（圆角带阴影），镜头往左平移对准左边那张，外环一格一格顿挫着转，最后一张铺满整屏', { wedge: '30', dir: 'left', turn: 'tick' }),
  sw('ck-sweep-45', '45° 扫盘', '一圈 8 格（45° 扇形），外环是白边相纸，镜头往左平移，外环顿挫着转', { wedge: '45', dir: 'left', turn: 'tick', frame: 'white' }),
  sw('ck-sweep-60', '60° 扫盘', '一圈 6 格（60° 大扇形，素材露得多），镜头往左平移，外环每转一格轻轻回弹', { wedge: '60', dir: 'left', turn: 'bounce' }),
  sw('ck-right', '右移展开', '站台钟扫出 8 格，镜头往右平移对准右边那张白边相纸，外环顿挫着转', { clock: 'station', wedge: '45', dir: 'right', turn: 'tick', frame: 'white', bg: 'cream' }),
  sw('ck-up', '上移展开', '极简钟扫出 12 格，镜头往上平移对准 12 点方向那张，外环每格回弹', { clock: 'minimal', wedge: '30', dir: 'up', turn: 'bounce', bg: 'concrete' }),
  sw('ck-down', '下移展开', '黑金钟扫出 6 格，镜头往下平移（画面跟着转过来）对准 6 点方向那张黑框照片，外环顿挫着转', { clock: 'noir', wedge: '60', dir: 'down', turn: 'tick', frame: 'black', bg: 'dark' }),
  sw('ck-polaroid', '拍立得外环', '原木钟扫出 8 格，外环是一圈拍立得（下边宽），镜头往左平移，外环顿挫着转', { clock: 'wood', wedge: '45', dir: 'left', turn: 'tick', frame: 'polaroid', bg: 'linen' }),
  sw('ck-gallery', '画廊相框', '复古钟扫出 6 格，外环是一圈正着挂的金色画框（像摩天轮的轿厢一直朝上），镜头往右平移，外环每格回弹', { clock: 'vintage', wedge: '60', dir: 'right', turn: 'bounce', frame: 'gold', orient: 'upright', bg: 'walnut' }),
  sw('ck-wheel', '摩天轮', '外环图片一直正着朝上，镜头往上平移，外环像摩天轮一样一口气转过去、停下时轻轻回弹', { wedge: '45', dir: 'up', turn: 'spin', frame: 'white', orient: 'upright' }),
  sw('ck-station', '站台钟', '站台钟（红色圆头秒针）扫出 12 格，外环白边相纸，镜头往左平移，外环顿挫着转', { clock: 'station', wedge: '30', dir: 'left', turn: 'tick', frame: 'white', bg: 'concrete' }),
  sw('ck-noir', '黑金表盘', '黑表盘金色针扫出 12 格，镜头往右平移，外环每格回弹', { clock: 'noir', wedge: '30', dir: 'right', turn: 'bounce', bg: 'dark' }),
  sw('ck-vintage', '复古怀表', '黄铜表圈、罗马数字的旧表盘扫出 8 格，镜头往下平移，外环金色画框顿挫着转', { clock: 'vintage', wedge: '45', dir: 'down', turn: 'tick', frame: 'gold', bg: 'walnut' }),
  sw('ck-neon', '霓虹钟', '深蓝表盘发光刻度，粉色秒针扫出 12 格，镜头往上平移，外环顿挫着转', { clock: 'neon', wedge: '30', dir: 'up', turn: 'tick', bg: 'dark' }),
  sw('ck-marble', '大理石钟', '白大理石表盘金色指针扫出 6 格，外环白边相纸，镜头往左平移，外环每格回弹', { clock: 'marble', wedge: '60', dir: 'left', turn: 'bounce', frame: 'white', bg: 'cream' }),
  sw('ck-tilt', '斜拍扫盘', '镜头斜着拍挂钟（看得到表圈的厚度），扫完镜头摆正拉出钟外，往左平移，外环顿挫着转', { wedge: '45', dir: 'left', turn: 'tick', cam: 'tilt' }),
  sw('ck-whip', '甩针扫盘', '秒针越扫越快像被甩出去，扫出 12 格，镜头往右平移，外环拍立得一口气转过去', { clock: 'kitchen', wedge: '30', dir: 'right', turn: 'spin', frame: 'polaroid', hand: 'whip', bg: 'linen' }),
  sw('ck-tick', '跳针扫盘', '秒针一格一格跳着走（每跳一下露出一格），扫出 6 格，镜头往上平移，外环黑框顿挫着转', { clock: 'station', wedge: '60', dir: 'up', turn: 'tick', frame: 'black', hand: 'tick' }),
  sw('ck-kitchen', '厨房挂钟', '红色塑料表圈的厨房挂钟扫出 8 格，镜头往右平移，外环拍立得每格回弹', { clock: 'kitchen', wedge: '45', dir: 'right', turn: 'bounce', frame: 'polaroid', bg: 'linen' }),
  sw('ck-pastel', '马卡龙钟', '薄荷绿表圈扫出 6 格，镜头往下平移，外环白边相纸每格回弹', { clock: 'pastel', wedge: '60', dir: 'down', turn: 'bounce', frame: 'white', bg: 'cream' }),
  sw('ck-wood-frame', '木框外环', '原木钟扫出 12 格，外环是一圈木相框，镜头往左平移，外环顿挫着转', { clock: 'wood', wedge: '30', dir: 'left', turn: 'tick', frame: 'wood', bg: 'linen' }),
  sw('ck-overlay', '刻度叠加', '扫出来的素材上面还压着钟的数字刻度（一直看得出是钟），扫出 6 格，镜头往上平移，外环顿挫着转', { wedge: '60', dir: 'up', turn: 'tick', marks: 'over', frame: 'white' }),

  // ── 数字换图（12）──
  nm('cn-follow', '跟针看图', '表盘上的数字换成一张张圆形图片，镜头贴着秒针针尖跟着转（秒针一直朝上，表盘在转），秒针跳到哪张哪张弹起来', { follow: 'roll', step: 'tick' }),
  nm('cn-pan', '平移跟针', '站台钟的数字换成圆角方图，镜头只平移跟着秒针针尖走（不转），秒针跳到哪张哪张弹起来', { clock: 'station', thumb: 'square', follow: 'pan', step: 'tick' }),
  nm('cn-glide', '滑针巡游', '极简表盘，秒针顺滑地滑到下一张、稳稳停住，镜头跟着转', { clock: 'minimal', follow: 'roll', step: 'glide', bg: 'concrete' }),
  nm('cn-sweep', '扫针掠过', '黑金表盘，秒针不停地匀速扫，镜头跟着针尖一路掠过每张图', { clock: 'noir', follow: 'roll', step: 'sweep', bg: 'dark' }),
  nm('cn-quarter', '四刻钟', '只在 12 / 3 / 6 / 9 四个位置放大图（复古表盘、圆角方图），镜头平移跟针', { clock: 'vintage', num: '4', thumb: 'square', follow: 'pan', step: 'tick', bg: 'walnut' }),
  nm('cn-six', '六点钟', '六个位置六张大圆图（原木钟），秒针滑过去停住，镜头跟着转', { clock: 'wood', num: '6', follow: 'roll', step: 'glide', bg: 'linen' }),
  nm('cn-twelve', '十二时辰', '十二个数字全换成小圆图，秒针一格格跳，镜头跟着转', { num: '12', follow: 'roll', step: 'tick' }),
  nm('cn-neon', '霓虹表盘', '深蓝发光表盘上一圈圆图，粉色秒针跳着走，镜头跟着转', { clock: 'neon', follow: 'roll', step: 'tick', bg: 'dark' }),
  nm('cn-marble', '大理石表盘', '白大理石表盘上一圈圆角方图，金色秒针滑过去，镜头平移跟针', { clock: 'marble', thumb: 'square', follow: 'pan', step: 'glide', bg: 'cream' }),
  nm('cn-back', '倒拨回放', '秒针倒着走（逆时针），镜头跟着倒转，像时间在倒流', { clock: 'kitchen', follow: 'roll', step: 'tick', spin: 'ccw', bg: 'linen' }),
  nm('cn-tilt', '斜拍跟针', '镜头斜着贴近表盘跟着秒针针尖走（看得到表圈厚度和指针影子），只平移不转', { clock: 'station', follow: 'pan', step: 'tick', cam: 'tilt' }),
  nm('cn-pastel', '马卡龙表盘', '奶白表盘薄荷绿表圈，圆角方图，秒针滑过去，镜头跟着转', { clock: 'pastel', thumb: 'square', follow: 'roll', step: 'glide', bg: 'cream' }),

  // ── 表盘换画（11）──
  fc('cf-wipe', '扫针换画', '表盘内圆就是画面，秒针极速扫一圈，扫过的地方换成下一张（像雷达扫过去，针后面拖一道残影）', { wipe: 'wipe' }),
  fc('cf-soft', '柔边扫换', '秒针扫过去，下一张从针后面柔柔地化出来（边缘是虚的）', { clock: 'minimal', wipe: 'soft', bg: 'concrete' }),
  fc('cf-cut', '一圈一切', '秒针极速扫一圈，回到 12 点那一下咔地切到下一张（带一下闪白）', { clock: 'station', wipe: 'cut' }),
  fc('cf-double', '双针对扫', '两头都是针尖的秒针，半圈就扫完（12 点和 6 点同时往两边扫），节奏更快', { clock: 'noir', wipe: 'double', bg: 'dark' }),
  fc('cf-back', '倒转回放', '秒针逆时针倒着扫，扫过的地方换成下一张，像倒带', { clock: 'vintage', wipe: 'back', bg: 'walnut' }),
  fc('cf-fly', '时光飞逝', '秒针扫一圈换一张，分针时针也跟着飞快地转（时间飞逝）', { clock: 'wood', wipe: 'wipe', time: 'fly', bg: 'linen' }),
  fc('cf-tilt', '斜拍换画', '镜头斜着绕着大理石钟慢慢转，秒针柔边扫换', { clock: 'marble', wipe: 'soft', cam: 'tilt', bg: 'cream' }),
  fc('cf-neon', '霓虹换画', '深蓝发光表盘，粉色秒针扫过去换下一张', { clock: 'neon', wipe: 'wipe', bg: 'dark' }),
  fc('cf-kitchen', '厨房钟换画', '红色厨房挂钟，秒针扫一圈一刀切', { clock: 'kitchen', wipe: 'cut', bg: 'linen' }),
  fc('cf-pastel', '马卡龙换画', '马卡龙钟柔边扫换，分针时针跟着飞快地转', { clock: 'pastel', wipe: 'soft', time: 'fly', bg: 'cream' }),
  fc('cf-second', '只留秒针', '表盘上只有一根秒针（没有时针分针挡画面），斜拍扫换', { wipe: 'wipe', hands: 'second', cam: 'tilt' }),

  // ── 拨轮（13）──
  dl('cd-dial', '经典拨轮', '黑色电木拨轮，十个孔里是圆形素材；镜头跟着正在拨的那张转到止挡，松手后整个转轮快速回转一圈（镜头不动），快停时镜头沿着这一圈挪到下一次拨的起点', {}),
  dl('cd-square', '方孔拨轮', '象牙白拨轮，十个方孔里是方形素材', { wheel: 'ivory', mask: 'square' }),
  dl('cd-chrome', '镀铬拨轮', '镀铬拨轮，镜头只平移跟拍（不跟着转，素材在画面里转过去）', { wheel: 'chrome', follow: 'pan', bg: 'dark' }),
  dl('cd-red', '红色拨轮', '正红拨轮，八个圆孔', { wheel: 'red', holes: '8', bg: 'cream' }),
  dl('cd-ivory', '象牙拨轮', '象牙白拨轮，八个圆孔，按顺序一个个拨（离止挡越远转得越多）', { wheel: 'ivory', holes: '8', order: 'seq', bg: 'linen' }),
  dl('cd-six', '六孔大图', '六个大孔（素材大），镀铬拨轮', { wheel: 'chrome', holes: '6', bg: 'concrete' }),
  dl('cd-twelve', '十二孔', '十二个小圆孔排满一圈', { holes: '12' }),
  dl('cd-brass', '黄铜拨轮', '黄铜拨轮，十个方孔', { wheel: 'brass', mask: 'square', bg: 'walnut' }),
  dl('cd-clear', '透明拨轮', '透明亚克力拨轮（看得到下面的底盘），十个圆孔', { wheel: 'clear', bg: 'dark' }),
  dl('cd-tilt', '斜拍拨轮', '镜头斜着贴近拨轮跟拍（看得到孔壁和转轮的厚度）', { cam: 'tilt' }),
  dl('cd-double', '连转两圈', '松手后转轮快速回转两圈才停，正红拨轮、八个方孔', { wheel: 'red', holes: '8', mask: 'square', turns: '2', bg: 'cream' }),
  dl('cd-wood', '木质拨轮', '胡桃木拨轮，八个方孔', { wheel: 'wood', holes: '8', mask: 'square', bg: 'linen' }),
  dl('cd-pan', '平移拨轮', '薄荷绿拨轮，镜头只平移跟拍', { wheel: 'mint', follow: 'pan', bg: 'cream' })
]

export const CLOCK_STYLE_KEYS: ReadonlyArray<string> = CLOCK_STYLES.map((s) => s.key)

// ── 名字解析 ────────────────────────────────────────────────────────────

const norm = (v: unknown): string => (typeof v === 'string' ? v.trim().toLowerCase().replace(/[\s_·・.°]+/g, '') : '')

const STYLE_ALIASES: Record<string, string> = {
  时钟: 'ck-sweep', 时钟剪辑: 'ck-sweep', 钟: 'ck-sweep', 挂钟: 'ck-sweep', 扫盘: 'ck-sweep', clock: 'ck-sweep', 秒针: 'ck-sweep', 扇形: 'ck-sweep', 扇形遮罩: 'ck-sweep',
  '30': 'ck-sweep', '45': 'ck-sweep-45', '60': 'ck-sweep-60', 外环: 'ck-sweep', 往右: 'ck-right', 右移: 'ck-right', 往上: 'ck-up', 上移: 'ck-up', 往下: 'ck-down', 下移: 'ck-down',
  拍立得: 'ck-polaroid', 相框: 'ck-gallery', 画框: 'ck-gallery', 摩天轮: 'ck-wheel', 站台: 'ck-station', 黑金: 'ck-noir', 怀表: 'ck-vintage', 复古: 'ck-vintage',
  霓虹: 'ck-neon', 大理石: 'ck-marble', 斜拍: 'ck-tilt', 甩针: 'ck-whip', 跳针: 'ck-tick', 厨房: 'ck-kitchen', 马卡龙: 'ck-pastel', 木框: 'ck-wood-frame', 刻度: 'ck-overlay',
  数字换图: 'cn-follow', 数字: 'cn-follow', 跟针: 'cn-follow', 跟着秒针: 'cn-follow', 针尖: 'cn-follow', 平移跟针: 'cn-pan', 滑针: 'cn-glide', 扫针: 'cn-sweep',
  四刻钟: 'cn-quarter', 六点: 'cn-six', 十二时辰: 'cn-twelve', 倒拨: 'cn-back', 倒走: 'cn-back',
  表盘换画: 'cf-wipe', 表盘: 'cf-wipe', 内圆: 'cf-wipe', 换画: 'cf-wipe', 雷达: 'cf-wipe', 柔边: 'cf-soft', 一刀切: 'cf-cut', 切: 'cf-cut', 双针: 'cf-double',
  倒转: 'cf-back', 倒带: 'cf-back', 时光飞逝: 'cf-fly', 飞逝: 'cf-fly', 只留秒针: 'cf-second',
  拨轮: 'cd-dial', 拨号: 'cd-dial', 拨号盘: 'cd-dial', 转轮: 'cd-dial', 电话: 'cd-dial', 老电话: 'cd-dial', 转盘: 'cd-dial', dial: 'cd-dial', rotary: 'cd-dial',
  方孔: 'cd-square', 镀铬: 'cd-chrome', 红色拨轮: 'cd-red', 象牙: 'cd-ivory', 六孔: 'cd-six', 十二孔: 'cd-twelve', 黄铜: 'cd-brass', 透明: 'cd-clear', 亚克力: 'cd-clear',
  两圈: 'cd-double', 木质: 'cd-wood'
}

/** 风格：key（ck-sweep）、中文名（经典扫盘）、别名（时钟 / 拨轮 / 摩天轮 / 表盘换画…）都认 */
export function resolveClockStyle(v: unknown): ClockStyle | null {
  const s = norm(v)
  if (!s) return null
  const byKey = CLOCK_STYLES.find((x) => norm(x.key) === s) ?? CLOCK_STYLES.find((x) => norm(x.name) === s)
  if (byKey) return byKey
  const alias = STYLE_ALIASES[s]
  if (alias) return CLOCK_STYLES.find((x) => x.key === alias) ?? null
  return CLOCK_STYLES.find((x) => norm(x.name).includes(s) || (s.length >= 2 && s.includes(norm(x.name)))) ?? null
}

const CLOCKED = ['sweep', 'numbers', 'face']
const ALL_SEQ = ['sweep', 'numbers', 'face', 'dial']

/** 自定义背景颜色：#rrggbb */
export const CLOCK_HEX = /^#[0-9a-f]{6}$/i

/** 用户能单独换的参数：名字 → 可选值（值都是 key），seqs = 哪些组用得上；hex = 也收 #rrggbb 自定义颜色 */
export const CLOCK_OPTION_KEYS: Record<string, { seqs: ReadonlyArray<string>; values: ReadonlyArray<string>; desc: string; hex?: boolean }> = {
  clock: { seqs: CLOCKED, values: CLOCK_LOOKS.map((x) => x.key), desc: '钟的样子（表盘、刻度、指针、表圈）' },
  wheel: { seqs: ['dial'], values: CLOCK_WHEELS.map((x) => x.key), desc: '拨轮材质' },
  bg: { seqs: ALL_SEQ, values: CLOCK_BGS.map((x) => x.key), desc: '钟 / 转轮放在什么上面（也可以写 #rrggbb：这个颜色的绒布）', hex: true },
  cam: { seqs: ALL_SEQ, values: ['front', 'tilt'], desc: '镜头：正对 / 斜着拍（看得到厚度和影子）' },
  hands: { seqs: CLOCKED, values: ['all', 'second'], desc: '指针：时分秒都有 / 只留秒针（不挡素材）' },
  wedge: { seqs: ['sweep'], values: ['30', '45', '60'], desc: '扇形多大：30°（一圈 12 格）/ 45°（8 格）/ 60°（6 格）' },
  dir: { seqs: ['sweep'], values: ['left', 'right', 'up', 'down'], desc: '扫完以后镜头往哪边平移（对准那边的外环图片）' },
  turn: { seqs: ['sweep'], values: ['tick', 'bounce', 'spin'], desc: '外环怎么转：一格一格顿挫 / 每格轻轻回弹 / 一口气转过去停下时回弹' },
  frame: { seqs: ['sweep'], values: CLOCK_FRAMES.map((x) => x.key), desc: '外环图片的相框：无 / 白边 / 拍立得 / 黑框 / 木框 / 金框' },
  orient: { seqs: ['sweep'], values: ['radial', 'upright'], desc: '外环图片朝向：顺着半径朝外（镜头转过去看）/ 一直正着朝上（像摩天轮）' },
  hand: { seqs: ['sweep'], values: ['sweep', 'tick', 'whip'], desc: '秒针怎么扫：顺滑扫一圈 / 一格一格跳 / 越扫越快像甩出去' },
  steps: { seqs: ['sweep'], values: ['2', '3', '4', '5', '6'], desc: '外环转几格（默认 3）' },
  marks: { seqs: ['sweep'], values: ['under', 'over'], desc: '钟的数字刻度：被素材盖住 / 压在素材上面' },
  num: { seqs: ['numbers'], values: ['auto', '4', '6', '8', '12'], desc: '表盘上放几张：auto 按素材个数（3–12）/ 4 / 6 / 8 / 12' },
  thumb: { seqs: ['numbers'], values: ['circle', 'square'], desc: '数字位的图片形状：圆形 / 圆角方形' },
  follow: { seqs: ['numbers', 'dial'], values: ['roll', 'pan'], desc: '镜头怎么跟：跟着转（素材一直正着）/ 只平移（素材在画面里转）' },
  step: { seqs: ['numbers'], values: ['tick', 'glide', 'sweep'], desc: '秒针怎么走：一格格跳（带回弹）/ 顺滑滑过去停住 / 不停地匀速扫' },
  spin: { seqs: ['numbers'], values: ['cw', 'ccw'], desc: '秒针方向：顺时针 / 逆时针（倒走）' },
  wipe: { seqs: ['face'], values: ['wipe', 'soft', 'cut', 'double', 'back'], desc: '怎么换下一张：扫过的地方换 / 柔边扫换 / 扫完一刀切 / 双头针半圈扫完 / 逆时针倒着扫' },
  time: { seqs: ['face'], values: ['still', 'fly'], desc: '时针分针：不动 / 跟着飞快地转（时光飞逝）' },
  holes: { seqs: ['dial'], values: ['6', '8', '10', '12'], desc: '拨轮几个孔（孔越少素材越大）' },
  mask: { seqs: ['dial'], values: ['circle', 'square'], desc: '孔里素材的形状：圆形 / 方形' },
  order: { seqs: ['dial'], values: ['mix', 'seq'], desc: '拨的顺序：像拨电话号码那样跳着拨 / 按孔的顺序一个个拨' },
  turns: { seqs: ['dial'], values: ['1', '2'], desc: '松手后转轮回转几圈' },
  finale: { seqs: ALL_SEQ, values: ['full', 'hold'], desc: '结尾：最后一张素材铺满整屏（接下一段不跳）/ 镜头拉远停在钟 / 转轮上' },
  open: { seqs: ALL_SEQ, values: ['fade', 'cut'], desc: '开场：从黑里淡入 / 直接开始（接在别的画面后面用 cut）' }
}

/** options 盖到风格的 cfg 上（只收认识的键和值）；返回合并后的 cfg 和不认识的项 */
export function mergeClockOptions(style: ClockStyle, options: unknown): { cfg: ClockCfg; bad: string[] } {
  const cfg: ClockCfg = { ...style.cfg }
  const bad: string[] = []
  if (!options || typeof options !== 'object') return { cfg, bad }
  const seq = String(style.cfg.seq)
  for (const [k, v] of Object.entries(options as Record<string, unknown>)) {
    const spec = CLOCK_OPTION_KEYS[k]
    if (!spec) {
      bad.push(`${k}（没有这个参数）`)
      continue
    }
    if (!spec.seqs.includes(seq)) {
      bad.push(`${k}（「${style.name}」用不上）`)
      continue
    }
    const val = typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : ''
    if (val && spec.values.includes(val)) cfg[k] = val
    else if (val && spec.hex && CLOCK_HEX.test(val)) cfg[k] = val.toLowerCase()
    else bad.push(`${k}=${String(v)}（可选：${spec.values.join(' / ')}${spec.hex ? ' / #rrggbb 自定义颜色' : ''}）`)
  }
  return { cfg, bad }
}

// ── 版式（工具层、引擎共用：几格 / 几个数字位 / 几个孔、拨的顺序）──────────────

/** 拨轮：止挡在几点钟方向（钟面角度，12 点 = 0°，顺时针）、第一个孔离止挡多远、孔和孔隔多少度 */
export const DIAL_STOP_DEG = 128
export const DIAL_GAP_DEG = 58
export const DIAL_STEP_DEG: Record<number, number> = { 6: 48, 8: 36, 10: 29, 12: 24 }
/** 跳着拨（像拨电话号码）：第 k 次拨第几个孔 */
const DIAL_MIX: Record<number, number[]> = {
  6: [2, 0, 4, 1, 5, 3],
  8: [3, 6, 1, 4, 0, 7, 2, 5],
  10: [4, 1, 7, 0, 5, 8, 2, 6, 3, 9],
  12: [5, 1, 8, 3, 10, 0, 6, 2, 9, 4, 11, 7]
}

/** 外环 / 数字位 / 孔一共几个（sweep：一圈几格；numbers：几个数字位；face：换几次；dial：几个孔） */
export function clockSlots(cfg: ClockCfg, mediaCount: number): number {
  const seq = String(cfg.seq)
  const M = Math.max(1, Math.round(mediaCount) || 1)
  if (seq === 'sweep') return Math.round(360 / (Number(cfg.wedge) || 45))
  if (seq === 'numbers') return cfg.num === 'auto' || !cfg.num ? Math.min(12, Math.max(3, M)) : Number(cfg.num)
  if (seq === 'face') return Math.min(CLOCK_MAX_MEDIA, M)
  return Number(cfg.holes) || 10
}

/** 用上几个素材（多的不加载） */
export function clockMediaUsed(cfg: ClockCfg, mediaCount: number): number {
  const seq = String(cfg.seq)
  const M = Math.max(1, Math.round(mediaCount) || 1)
  if (seq === 'dial') return Math.min(M, clockSlots(cfg, M), 8)
  return Math.min(M, clockSlots(cfg, M))
}

/** 拨轮：第 k 次拨哪个孔（mix 跳着拨 / seq 按顺序） */
export function dialOrder(cfg: ClockCfg): number[] {
  const n = Number(cfg.holes) || 10
  if (cfg.order === 'seq') return Array.from({ length: n }, (_, i) => i)
  return (DIAL_MIX[n] ?? Array.from({ length: n }, (_, i) => i)).slice()
}

/** 扫盘：镜头最后对准哪个方向（钟面角度） */
const DIR_DEG: Record<string, number> = { up: 0, right: 90, down: 180, left: 270 }

/** 扫盘外环怎么对齐：外环先多转 delta 度让一格正好落在镜头方向；转完以后镜头正对的是第几格 */
export function sweepRing(cfg: ClockCfg): { n: number; beta: number; target: number; delta: number; slotAt: (step: number) => number } {
  const n = Math.round(360 / (Number(cfg.wedge) || 45))
  const beta = 360 / n
  const target = DIR_DEG[String(cfg.dir)] ?? 270
  let delta = (((target - beta / 2) % beta) + beta) % beta
  if (delta > beta / 2 + 1e-9) delta -= beta
  const j0 = Math.round((target - delta) / beta - 0.5)
  return { n, beta, target, delta, slotAt: (step: number) => (((j0 - step) % n) + n) % n }
}

// ── 时间规划 ────────────────────────────────────────────────────────────

export type ClockCue = { id: string; at: number; gain: number; why: string; dur?: number }
export type ClockSample = { t: number; label: string }
export type ClockBeat = { at: number; end: number }
export type ClockMark = {
  at: number
  end: number
  hold: number
  media: number
  /** wedge 扫出一格 / ring 外环转一格 / num 秒针指到一个数字位 / face 换一张 / dial 拨一次 */
  kind: 'wedge' | 'ring' | 'num' | 'face' | 'dial'
  /** 第几格 / 第几个数字位 / 第几个孔 */
  slot: number
  /** 拨轮：这一次转多少度（钟面角度） */
  deg?: number
  /** 拨轮：松手以后回转到哪一刻（没有回转 = end + 停顿） */
  release?: number
}
export type ClockPlan = {
  family: 'clock'
  total: number
  beats: Record<string, ClockBeat>
  marks: ClockMark[]
  title: ClockBeat | null
  cues: ClockCue[]
  samples: ClockSample[]
  notes: string[]
  /** 版式：sweep 的外环对齐（slots / delta / target / final）、numbers 的数字位个数、dial 的孔 */
  layout: Record<string, number | number[] | string>
}

export type ClockPlanSpec = {
  style: ClockStyle
  cfg: ClockCfg
  mediaCount: number
  duration?: number
  title?: string
  sfx?: 'sparse' | 'normal' | 'off'
  sfxGain?: number
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const r3 = (v: number): number => Math.round(v * 1000) / 1000
const r2 = (v: number): number => Math.round(v * 100) / 100
const smooth = (x: number): number => {
  const t = clamp(x, 0, 1)
  return t * t * (3 - 2 * t)
}

export const CLOCK_MIN_SEC = 3
export const CLOCK_MAX_SEC = 24
/** 一段最多放几个素材（再多也看不过来，渲染还慢） */
export const CLOCK_MAX_MEDIA = 12

/**
 * 扫盘：秒针扫过的进度（0..1，不回弹；引擎 intro3d-clock-acts.js 的 sweepProgress 是同一个公式）。
 * sweep 顺滑（两头稍慢）/ whip 越扫越快 / tick 每格一跳（前 45% 跳到位）。
 */
export function sweepProgress(hand: string, n: number, u: number): number {
  const x = clamp(u, 0, 1)
  if (hand === 'whip') return (Math.exp(2.6 * x) - 1) / (Math.exp(2.6) - 1)
  if (hand === 'tick') {
    const y = x * n
    const k = Math.floor(y)
    if (k >= n) return 1
    const f = clamp((y - k) / 0.45, 0, 1)
    return (k + (1 - Math.pow(1 - f, 3))) / n
  }
  return 0.55 * x + 0.45 * smooth(x)
}
/** 进度到 p 是第几秒（0..1 的 u；单调函数二分） */
function sweepInverse(hand: string, n: number, p: number): number {
  let lo = 0
  let hi = 1
  for (let i = 0; i < 40; i += 1) {
    const mid = (lo + hi) / 2
    if (sweepProgress(hand, n, mid) < p) lo = mid
    else hi = mid
  }
  return hi
}

type Built = { beats: Record<string, ClockBeat>; marks: ClockMark[]; end: number }

function buildSweep(cfg: ClockCfg, M: number, s: number): Built & { layout: ClockPlan['layout'] } {
  const ring = sweepRing(cfg)
  const n = ring.n
  const per = n >= 12 ? 0.19 : n >= 8 ? 0.25 : 0.31
  const hand = String(cfg.hand || 'sweep')
  const sweepDur = n * per * (hand === 'whip' ? 0.82 : hand === 'tick' ? 1.25 : 1) * s
  const steps = clamp(Math.round(Number(cfg.steps) || 3), 1, 8)
  const turn = String(cfg.turn || 'tick')
  const stepDur = (turn === 'bounce' ? 0.58 : 0.46) * s
  const turnDur = turn === 'spin' ? (0.6 + 0.26 * steps) * s : steps * stepDur
  const beats: Record<string, ClockBeat> = {}
  const marks: ClockMark[] = []
  const setup = 0.45 * s
  beats.setup = { at: 0, end: r3(setup) }
  const sw0 = setup
  const sw1 = sw0 + sweepDur
  beats.sweep = { at: r3(sw0), end: r3(sw1) }
  for (let k = 0; k < n; k += 1) {
    const a = hand === 'tick' ? k / n : sweepInverse(hand, n, k / n)
    const b = hand === 'tick' ? (k + 0.45) / n : sweepInverse(hand, n, (k + 1) / n)
    const at = sw0 + a * sweepDur
    const end = Math.max(at + 0.01, sw0 + b * sweepDur)
    marks.push({ at: r3(at), end: r3(end), hold: r3(end), media: k % M, kind: 'wedge', slot: k })
  }
  const settle = sw1 + 0.32 * s
  beats.settle = { at: r3(sw1), end: r3(settle) }
  const pull = settle + 0.9 * s
  beats.pull = { at: r3(settle), end: r3(pull) }
  const look = pull + 0.22 * s
  beats.look = { at: r3(pull), end: r3(look) }
  const panEnd = look + 1.05 * s
  beats.pan = { at: r3(look), end: r3(panEnd) }
  const turnAt = look + 1.05 * s * 0.72
  const turnEnd = turnAt + turnDur
  beats.turn = { at: r3(turnAt), end: r3(turnEnd) }
  const bodyEnd = Math.max(panEnd, turnEnd) + 0.55 * s
  if (turn === 'spin') {
    const slot = ring.slotAt(steps)
    marks.push({ at: r3(turnAt), end: r3(turnEnd), hold: r3(bodyEnd), media: slot % M, kind: 'ring', slot })
  } else {
    for (let r = 0; r < steps; r += 1) {
      const at = turnAt + r * stepDur
      const end = at + stepDur * (turn === 'bounce' ? 0.66 : 0.5)
      const slot = ring.slotAt(r + 1)
      marks.push({ at: r3(at), end: r3(end), hold: r3(r === steps - 1 ? bodyEnd : at + stepDur), media: slot % M, kind: 'ring', slot })
    }
  }
  const last = ring.slotAt(steps)
  return {
    beats,
    marks,
    end: bodyEnd,
    layout: { slots: n, beta: ring.beta, target: ring.target, delta: r3(ring.delta), steps, final: last, finalMedia: last % M }
  }
}

function buildNumbers(cfg: ClockCfg, M: number, s: number): Built & { layout: ClockPlan['layout'] } {
  const n = clockSlots(cfg, M)
  const step = String(cfg.step || 'tick')
  const mv = (step === 'glide' ? 0.55 : step === 'sweep' ? 0.6 : 0.3) * s
  const hold = (step === 'glide' ? 0.34 : step === 'sweep' ? 0 : 0.52) * s
  const beats: Record<string, ClockBeat> = {}
  const marks: ClockMark[] = []
  const setup = 1.05 * s
  beats.setup = { at: 0, end: r3(setup) }
  let t = setup + Math.max(hold, 0.36 * s)
  marks.push({ at: r3(setup * 0.55), end: r3(setup), hold: r3(t), media: 0, kind: 'num', slot: 0 })
  for (let k = 1; k < n; k += 1) {
    const at = t
    const end = at + mv
    t = end + hold
    marks.push({ at: r3(at), end: r3(end), hold: r3(k === n - 1 ? end + Math.max(hold, 0.4 * s) : t), media: k % M, kind: 'num', slot: k })
  }
  const end = marks[marks.length - 1].hold
  return { beats, marks, end, layout: { slots: n } }
}

function buildFace(cfg: ClockCfg, M: number, s: number): Built & { layout: ClockPlan['layout'] } {
  const n = clockSlots(cfg, M)
  const wipe = String(cfg.wipe || 'wipe')
  const sw = ({ wipe: 0.62, soft: 0.74, cut: 0.58, double: 0.44, back: 0.62 } as Record<string, number>)[wipe] ?? 0.62
  const hold = 0.6 * s
  const beats: Record<string, ClockBeat> = {}
  const marks: ClockMark[] = []
  const setup = 0.55 * s
  beats.setup = { at: 0, end: r3(setup) }
  let t = setup
  for (let k = 0; k < n; k += 1) {
    const at = t
    const end = at + sw * s
    t = end + hold
    marks.push({ at: r3(at), end: r3(end), hold: r3(t), media: k % M, kind: 'face', slot: k })
  }
  return { beats, marks, end: t, layout: { slots: n } }
}

function buildDial(cfg: ClockCfg, M: number, s: number, full: boolean): Built & { layout: ClockPlan['layout'] } {
  const holes = Number(cfg.holes) || 10
  const stepDeg = DIAL_STEP_DEG[holes] ?? 29
  const order = dialOrder(cfg)
  const rounds = clockMediaUsed(cfg, M)
  const turns = cfg.turns === '2' ? 2 : 1
  const spin = (turns === 2 ? 1.42 : 1.08) * s
  const stop = 0.2 * s
  const beats: Record<string, ClockBeat> = {}
  const marks: ClockMark[] = []
  const setup = 1.05 * s
  beats.setup = { at: 0, end: r3(setup) }
  let t = setup
  for (let k = 0; k < rounds; k += 1) {
    const hole = order[k % order.length]
    const deg = DIAL_GAP_DEG + hole * stepDeg
    const at = t
    const end = at + (0.36 + (deg / 360) * 0.95) * s
    const rel = end + stop
    const last = k === rounds - 1
    const spins = !last || !full
    t = spins ? rel + spin : rel
    marks.push({ at: r3(at), end: r3(end), hold: r3(t), media: k % M, kind: 'dial', slot: hole, deg, release: r3(rel) })
  }
  return { beats, marks, end: t, layout: { holes, step: stepDeg, stop: DIAL_STOP_DEG, gap: DIAL_GAP_DEG, order, turns } }
}

export function planClock(spec: ClockPlanSpec): ClockPlan {
  const notes: string[] = []
  const cfg = spec.cfg
  const seq = ALL_SEQ.includes(String(cfg.seq)) ? String(cfg.seq) : 'sweep'
  const M0 = Math.max(1, Math.round(spec.mediaCount) || 1)
  const slots = clockSlots(cfg, M0)
  const M = clockMediaUsed(cfg, M0)
  if (M0 > M) notes.push(`「${spec.style.name}」最多用 ${M} 个素材，只用前 ${M} 个`)
  if (seq === 'sweep' && M < slots) notes.push(`一圈 ${slots} 格，只有 ${M} 个素材：轮着用，会重复（要不重复就给 ${slots} 个，或者换 ${slots >= 12 ? '45° / 60°' : '60°'} 的扇形）`)
  if (seq === 'numbers' && M < slots) notes.push(`表盘上 ${slots} 个数字位，只有 ${M} 个素材：轮着用，会重复（num:"auto" 按素材个数排）`)
  const hasTitle = Boolean(spec.title && spec.title.trim())
  const full = cfg.finale !== 'hold'
  const tail = full ? 0.12 : 0.3
  const titleHold = full && hasTitle ? 1.1 : 0
  const spreadDur = full ? 1.15 : 1.25
  const finDur = spreadDur + titleHold + (!full && hasTitle ? 0.6 : 0)
  const build = (s: number): Built & { layout: ClockPlan['layout'] } =>
    seq === 'sweep' ? buildSweep(cfg, M, s) : seq === 'numbers' ? buildNumbers(cfg, M, s) : seq === 'face' ? buildFace(cfg, M, s) : buildDial(cfg, M, s, full)
  const natural = build(1).end + finDur + tail
  let s = 1
  const want = Number(spec.duration)
  if (Number.isFinite(want) && want > 0) {
    let w = want
    if (w < CLOCK_MIN_SEC || w > CLOCK_MAX_SEC) {
      notes.push(`${r2(w)} 秒不合适，按 ${clamp(w, CLOCK_MIN_SEC, CLOCK_MAX_SEC)} 秒排（${CLOCK_MIN_SEC}–${CLOCK_MAX_SEC} 秒）`)
      w = clamp(w, CLOCK_MIN_SEC, CLOCK_MAX_SEC)
    }
    s = (w - tail) / Math.max(0.1, natural - tail)
    if (s < 0.6 || s > 2) {
      const s2 = clamp(s, 0.6, 2)
      notes.push(`放进 ${r2(w)} 秒${s < 0.6 ? '太挤' : '太松'}，按 ${r2((natural - tail) * s2 + tail)} 秒排（要更${s < 0.6 ? '短就少给几个素材' : '长就多给几个素材'}）`)
      s = s2
    }
  }
  // 时长太长（比如 12 个数字位 / 8 次拨）：整体压到上限
  if ((natural - tail) * s + tail > CLOCK_MAX_SEC) {
    s = (CLOCK_MAX_SEC - tail) / Math.max(0.1, natural - tail)
    if (!(Number.isFinite(want) && want > 0)) notes.push(`素材多，整体加快排进 ${CLOCK_MAX_SEC} 秒`)
  }
  const B = build(s)
  const beats = B.beats
  const marks = B.marks
  let t = B.end
  beats.body = { at: beats.setup.end, end: r3(t) }
  beats.finale = { at: r3(t), end: r3(t + finDur * s) }
  beats.spread = { at: r3(t), end: r3(t + spreadDur * s) }
  t += finDur * s
  const total = r3(t + tail)
  beats.tail = { at: beats.finale.end, end: total }

  const last = marks[marks.length - 1]
  let title: ClockBeat | null = null
  if (hasTitle) {
    const sp = beats.spread
    const at = full ? sp.at + (sp.end - sp.at) * 0.62 : last.end + 0.15
    title = { at: r3(at), end: full ? r3(beats.finale.end - 0.12) : total }
  }

  // ── 音效 ──
  const cues: ClockCue[] = []
  const mode = spec.sfx === 'off' ? 'off' : spec.sfx === 'normal' ? 'normal' : 'sparse'
  const base = Number.isFinite(Number(spec.sfxGain)) ? clamp(Number(spec.sfxGain), -30, 6) : -10
  const cue = (id: string, at: number, gain: number, why: string, dur?: number): void => {
    if (mode === 'off' || !(at >= 0) || at > total - 0.02) return
    if (cues.some((c) => Math.abs(c.at - at) < 0.06)) return
    cues.push({ id, at: r3(at), gain: base + gain, why, ...(dur ? { dur: r2(dur) } : {}) })
  }
  if (seq === 'sweep') {
    const sw = beats.sweep
    cue('whoosh', sw.at + 0.02, -16, '秒针扫起来')
    const wedges = marks.filter((m) => m.kind === 'wedge')
    const every = mode === 'normal' ? 1 : wedges.length > 8 ? 2 : 1
    wedges.forEach((m, k) => {
      if (k % every === 0) cue('clock', m.at + 0.01, -15, '扫过一格')
    })
    cue('click', beats.settle.at + 0.03, -9, '分针跳一格')
    cue('whoosh-soft', beats.pull.at + 0.05, -12, '镜头拉出钟外')
    cue('swipe', beats.pan.at + 0.1, -15, '镜头平移过去')
    if (cfg.turn === 'spin') {
      const m = marks[marks.length - 1]
      cue('whoosh', m.at + 0.04, -12, '外环转过去', m.end - m.at)
      cue('click', m.at + (m.end - m.at) * 0.84, -10, '停住回弹')
    } else for (const m of marks.filter((x) => x.kind === 'ring')) cue(cfg.turn === 'bounce' ? 'snap' : 'clock', m.at + 0.02, cfg.turn === 'bounce' ? -11 : -7, '外环转一格')
  } else if (seq === 'numbers') {
    cue('whoosh-soft', 0.12, -12, '镜头贴近针尖')
    marks.forEach((m, k) => {
      if (k === 0) return
      if (cfg.step === 'sweep') cue('tap', m.end - 0.02, -18, '掠过一张')
      else cue(cfg.step === 'glide' ? 'tap' : 'clock', m.end - 0.01, cfg.step === 'glide' ? -14 : -8, '秒针指到下一张')
      if (mode === 'normal' && cfg.step !== 'sweep') cue('pop', m.end + 0.04, -20, '图片弹起来')
    })
  } else if (seq === 'face') {
    const wipe = String(cfg.wipe)
    marks.forEach((m) => {
      if (wipe === 'back') cue('rewind', m.at + 0.02, -12, '倒着扫', m.end - m.at)
      else cue(wipe === 'double' ? 'whip' : wipe === 'soft' ? 'swipe' : 'whoosh', m.at + 0.02, -12, '秒针扫一圈')
      if (wipe === 'cut') cue('snap', m.end - 0.01, -6, '切到下一张')
      else if (mode === 'normal') cue('clock', m.end - 0.01, -14, '扫完')
    })
    if (cfg.time === 'fly') cue('gears', marks[0].at, -18, '时针分针飞转', Math.min(4, last.end - marks[0].at))
  } else {
    marks.forEach((m) => {
      cue('ratchet', m.at + 0.03, -11, '拨', m.end - m.at)
      cue('metal', m.end - 0.01, -8, '碰到止挡')
      if (m.release !== undefined && m.hold > m.release + 0.05) {
        cue('gears', m.release + 0.02, -13, '转轮回转', (m.hold - m.release) * 0.85)
        if (mode === 'normal') cue('whoosh-soft', m.release + (m.hold - m.release) * 0.55, -16, '镜头挪到下一个起点')
      }
    })
  }
  if (full) cue('whoosh-soft', beats.finale.at + 0.08, -12, '铺满')
  if (title) cue('reveal', title.at, -12, '标题')

  // ── 抽帧点 ──
  const samples: ClockSample[] = []
  const sample = (tt: number, label: string): void => {
    const v = r2(clamp(tt, 0, total - 0.04))
    if (!samples.some((x) => Math.abs(x.t - v) < 0.05)) samples.push({ t: v, label })
  }
  if (seq === 'sweep') {
    const sw = beats.sweep
    sample(sw.at + (sw.end - sw.at) * 0.3, '扫了三成')
    sample(sw.at + (sw.end - sw.at) * 0.7, '扫了七成')
    sample(beats.settle.end - 0.05, '扫完一圈')
    sample(beats.look.at + 0.08, '拉出钟外')
    sample(beats.pan.at + (beats.pan.end - beats.pan.at) * 0.55, '平移中')
    const rings = marks.filter((m) => m.kind === 'ring')
    rings.slice(0, 4).forEach((m, i) => sample(m.end + (m.hold - m.end) * 0.5, `外环第 ${i + 1} 格`))
  } else {
    sample(Math.max(0.3, beats.setup.end * 0.55), '开场')
    const n = marks.length
    const picks = n <= 7 ? marks.map((_, k) => k) : [0, 1, 2, Math.floor(n / 2), n - 3, n - 2, n - 1].filter((k, i, a) => a.indexOf(k) === i)
    for (const k of picks) {
      const m = marks[k]
      if (seq === 'dial') sample(m.at + (m.end - m.at) * 0.6, `第 ${k + 1} 次拨`)
      else sample(m.end + (m.hold - m.end) * 0.5, seq === 'face' ? `第 ${k + 1} 张` : `第 ${k + 1} 个数字位`)
    }
    if (seq === 'dial' && marks.length > 1) {
      const m = marks[0]
      if (m.release !== undefined) sample(m.release + (m.hold - m.release) * 0.35, '回转中')
    }
    if (seq === 'face') {
      const m = marks[Math.min(1, marks.length - 1)]
      sample(m.at + (m.end - m.at) * 0.5, '扫到一半')
    }
  }
  sample(beats.spread.at + (beats.spread.end - beats.spread.at) * 0.5, full ? '铺满中' : '结尾')
  if (titleHold) sample(beats.finale.end - 0.3, '标题')
  sample(total - 0.06, '最后一帧')
  samples.sort((a, b) => a.t - b.t)
  cues.sort((a, b) => a.at - b.at)
  // 抽帧最多 12 张：多了从中间去掉
  while (samples.length > 12) samples.splice(Math.floor(samples.length / 2), 1)
  return { family: 'clock', total, beats, marks, title, cues, samples, notes, layout: B.layout }
}

/** 场景页面：三维片头引擎（ES 模块）的 clock 组，参数在 MG.params.intro（素材在 params.__assets） */
export const CLOCK_SCENE_HTML = [
  '<script type="module">',
  "import { mountIntro } from 'kb-mg://lib/mg/kit/intro3d.js'",
  'await mountIntro(MG.params.intro)',
  '</script>',
  ''
].join('\n')
