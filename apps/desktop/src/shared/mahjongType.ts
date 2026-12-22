/**
 * 麻将（make_mahjong_scene）的目录 + 时间规划（纯数据 + 纯函数，工具层、预览样片脚本、自检共用；Node 22.18+ 能直接 import）。
 *
 * 画面由三维片头引擎画：resources/mg/kit/intro3d.js 的 mahjong 这一组（intro3d-mahjong.js，three.js，和 MG 渲染进程里画成片的是同一份代码）。
 * 工具层把「风格 → 参数（cfg）」解析好、把时间排好（plan），一起放进 MG.params.intro（family:'mahjong'）；引擎只管按 cfg / plan 搭场景、逐帧画。
 *
 * 世界：台呢在 z = 0（默认绿色，table 可换预设或 #rrggbb），镜头在正上方往下看（镜头和桌面、牌面平行），只做推近、复位、平移，不歪不斜。
 * 牌是一整块（背面一截彩色、其余象牙白，同一个圆角倒角），back 换牌背那一截的颜色（预设或 #rrggbb）。
 * 三组：
 * - walk 单牌走位：一张（或一串）牌在台呢上平移 / 翻滚 / 跳格 / 旋转 / 弹出 / 提起 / 抛起…，每走一格，原来那格的地面就换成一个素材；
 *   镜头每揭开一格轻轻推近、再慢慢复位。还有盖章、拖影（走过的地方整片变成素材）。
 * - turn 翻转换面：牌面中间嵌着素材（四周是刻出来的边框），翻一下 / 转一下 / 空翻一下就换成下一个；猜牌、圆阵翻牌。
 * - array 多牌阵：华容道、多米诺、推倒胡、牌阵翻牌（一张图拆在每张牌面上）、洗牌码牌、落牌雨、牌墙开门、推牌转场、散牌、碰杠、四风、一条龙、掷骰开局。
 *
 * 一段由若干「轮」组成：每一轮亮出一个素材（plan.marks[k] = 第 k 轮动作的起止 + 用第几个素材），轮和轮之间停一下让人看清；
 * 结尾 finale:"full" = 最后那个素材铺满整屏（最后几帧是素材原样整屏、不受光不调色，接下一段不跳），"hold" = 停在牌桌上。
 */

export type MahjongCfg = Record<string, string | number | boolean>
export type MahjongGroup = 'walk' | 'turn' | 'array'
export type MahjongStyle = {
  key: string
  group: MahjongGroup
  /** 分组名（预览窗口里的小标题） */
  groupName: string
  name: string
  desc: string
  cfg: MahjongCfg
}

export const MAHJONG_GROUPS: ReadonlyArray<{ key: MahjongGroup; name: string; desc: string; media: string }> = [
  {
    key: 'walk',
    name: '单牌走位',
    desc: '一张牌在绿色台呢上走格子（平移 / 翻滚 / 跳格 / 旋转 / 弹出 / 提起 / 抛起 / 绕圈 / 盖章 / 拖影），每走一格，原来那格的地面就变成一个素材，镜头每揭开一格轻轻推近再慢慢复位',
    media: '2–8 个素材（每格一个，按顺序；拖影类 1–3 个，每个铺满一整屏）'
  },
  {
    key: 'turn',
    name: '翻转换面',
    desc: '牌面中间嵌着素材（四周一圈刻出来的边框），翻一下 / 陀螺一样转一下 / 抛起空翻一下就换下一个；还有三张牌猜牌、一圈牌轮流翻开',
    media: '1–8 个素材（每翻一次换一个）'
  },
  {
    key: 'array',
    name: '多牌阵',
    desc: '很多张牌一起动：华容道挪空位、多米诺 / 推倒胡、牌阵翻牌拼出整张图、洗牌码牌、落牌雨、牌墙开门、推牌转场、散牌揭幕、碰杠、四风开门、一条龙、掷骰开局',
    media: '1–6 个素材（拼图类每一轮整张图拆在所有牌面上；揭幕类每一轮一个）'
  }
]

// ── 选项表（cfg 里的值；用户也可以用 options 单独换）──────────────────

export const MAHJONG_TABLES: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'felt', name: '绿色台呢（默认）' },
  { key: 'felt-deep', name: '墨绿台呢（麻将机那种深绿）' },
  { key: 'felt-blue', name: '蓝色台呢' },
  { key: 'felt-red', name: '酒红台呢' },
  { key: 'velvet', name: '黑丝绒' },
  { key: 'wood', name: '木桌' },
  { key: 'walnut', name: '深色胡桃木' },
  { key: 'marble', name: '白大理石' }
]
export const MAHJONG_BACKS: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'green', name: '翠绿（经典）' },
  { key: 'blue', name: '宝蓝' },
  { key: 'yellow', name: '明黄' },
  { key: 'red', name: '中国红' },
  { key: 'black', name: '墨黑' },
  { key: 'pink', name: '樱粉' },
  { key: 'purple', name: '葡萄紫' }
]
export const MAHJONG_GLYPHS: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'zhong', name: '红中' },
  { key: 'fa', name: '發财' },
  { key: 'bai', name: '白板' },
  { key: 'wan', name: '万子（一萬…九萬）' },
  { key: 'tong', name: '筒子（一筒…九筒）' },
  { key: 'tiao', name: '条子（一条…九条）' },
  { key: 'feng', name: '东南西北' },
  { key: 'mix', name: '混着来' }
]

const G_WALK = '单牌走位'
const G_TURN = '翻转换面'
const G_ARRAY = '多牌阵'

const wk = (key: string, name: string, desc: string, cfg: MahjongCfg): MahjongStyle => ({ key, group: 'walk', groupName: G_WALK, name, desc, cfg })
const tn = (key: string, name: string, desc: string, cfg: MahjongCfg): MahjongStyle => ({ key, group: 'turn', groupName: G_TURN, name, desc, cfg })
const ar = (key: string, name: string, desc: string, cfg: MahjongCfg): MahjongStyle => ({ key, group: 'array', groupName: G_ARRAY, name, desc, cfg })

/**
 * 全部风格。cfg：seq 动作（walk 单牌走格 / train 一串推着走 / stamp 盖章 / trail 拖影 / flip 翻牌 / spin 陀螺 / air 空翻 / shell 猜牌 / circle 圆阵 /
 * huarong 华容道 / domino 多米诺 / pushdown 推倒胡 / mosaic 牌阵翻牌 / shuffle 洗牌码牌 / rain 落牌雨 / wall 牌墙开门 / dice 掷骰开局 / sweep 推牌转场 /
 * scatter 散牌 / pong 碰杠 / wind 四风 / dragon 一条龙），move 走法（slide 平移 / roll 翻滚 / hop 跳格翻身 / spin 旋转滑行 / flick 弹出 / lift 提起落下 / coin 抛起翻转），
 * path 路线（row 一排 / col 一列 / snake 蛇形 / zigzag 之字 / diag 斜下 / ring 绕一圈 / track 长廊镜头跟着走），cam 镜头（pulse 每揭开一格推近再复位 / track 跟着走 / drift 慢慢漂 / still 不动），
 * size 牌多大（big / mid / small），grid 牌阵密度（big / mid / fine），wave 翻牌顺序（diag / ripple / random / rows / spiral），split 开门方向（h 左右 / v 上下 / quad 四角），
 * glyph 牌面（zhong / fa / bai / wan / tong / tiao / feng / mix），back 牌背颜色（预设名或 #rrggbb），table 桌面（预设名或 #rrggbb 台呢颜色），finale 结尾（full 素材铺满 / hold 停在牌桌上），open 开场（fade 从黑里淡入 / cut 直接开始）。
 */
export const MAHJONG_STYLES: ReadonlyArray<MahjongStyle> = [
  // ── 单牌走位（16）──
  wk('mj-slide', '平移揭幕', '一张红中在绿色台呢上往右平移一格，原来那格的地面变成第一个素材；再移一格露出第二个……镜头每揭开一格轻轻推近、再慢慢复位，最后一格铺满整屏', { seq: 'walk', move: 'slide', path: 'row', cam: 'pulse', size: 'big', glyph: 'zhong', back: 'green', table: 'felt' }),
  wk('mj-slide-v', '竖向平移', '一张發财从上往下一格格平移，每离开一格露出一个素材（竖屏最顺）', { seq: 'walk', move: 'slide', path: 'col', cam: 'pulse', size: 'big', glyph: 'fa', back: 'green', table: 'felt' }),
  wk('mj-snake', '蛇形走位', '一张白板走蛇形（两排来回），身后留下一排排素材格子，像在台呢上铺照片', { seq: 'walk', move: 'slide', path: 'snake', cam: 'pulse', size: 'mid', glyph: 'bai', back: 'blue', table: 'felt' }),
  wk('mj-track', '跟拍长廊', '大牌贴着镜头平移，镜头跟着往右走，身后一路留下素材格（素材多也放得下）', { seq: 'walk', move: 'slide', path: 'track', cam: 'track', size: 'big', glyph: 'zhong', back: 'blue', table: 'felt-deep' }),
  wk('mj-roll', '翻滚揭幕', '一张牌沿着边一翻一翻地滚过去（正面、背面交替朝上），每滚离一格露出一个素材', { seq: 'walk', move: 'roll', path: 'row', cam: 'pulse', size: 'big', glyph: 'zhong', back: 'green', table: 'felt' }),
  wk('mj-roll-v', '纵向翻滚', '牌从上往下沿长边翻滚，黄色牌背一闪一闪', { seq: 'walk', move: 'roll', path: 'col', cam: 'pulse', size: 'big', glyph: 'fa', back: 'yellow', table: 'felt' }),
  wk('mj-roll-snake', '蛇形翻滚', '牌走蛇形一路翻滚，到头拐弯接着滚，素材格子铺成两排', { seq: 'walk', move: 'roll', path: 'snake', cam: 'pulse', size: 'mid', glyph: 'tong', back: 'red', table: 'felt' }),
  wk('mj-hop', '跳格翻身', '牌跳起来在空中翻一个跟头落到下一格，啪一声落定，原来那格露出素材', { seq: 'walk', move: 'hop', path: 'row', cam: 'pulse', size: 'big', glyph: 'zhong', back: 'green', table: 'felt' }),
  wk('mj-spin', '旋转滑行', '牌一边原地打转一边滑向下一格，走之字形，留下上下错开的素材格', { seq: 'walk', move: 'spin', path: 'zigzag', cam: 'pulse', size: 'mid', glyph: 'fa', back: 'purple', table: 'felt' }),
  wk('mj-flick', '弹指滑出', '像被手指弹了一下，牌嗖地滑出去、冲过头一点再退回来停稳，斜着往下走', { seq: 'walk', move: 'flick', path: 'diag', cam: 'pulse', size: 'mid', glyph: 'tiao', back: 'green', table: 'felt' }),
  wk('mj-lift', '提起落下', '牌被提起来（影子变大变虚）挪到下一格，落下弹两下，走蛇形', { seq: 'walk', move: 'lift', path: 'snake', cam: 'pulse', size: 'mid', glyph: 'wan', back: 'blue', table: 'felt' }),
  wk('mj-coin', '抛起翻转', '牌像硬币一样被抛向镜头、侧翻一圈落到下一格，镜头跟着一推', { seq: 'walk', move: 'coin', path: 'row', cam: 'pulse', size: 'big', glyph: 'zhong', back: 'red', table: 'felt' }),
  wk('mj-loop', '绕圈一周', '牌沿着一圈格子走一周，素材围成一个框，标题在正中间', { seq: 'walk', move: 'slide', path: 'ring', cam: 'pulse', size: 'mid', glyph: 'fa', back: 'green', table: 'felt' }),
  wk('mj-train', '推牌前进', '一二三万连成一串被推着往前走，每推一格，队尾留下一个素材格', { seq: 'train', path: 'row', cam: 'pulse', size: 'mid', glyph: 'wan', back: 'green', table: 'felt' }),
  wk('mj-stamp', '盖章印图', '牌背朝上悬在台呢上方，按下去像盖章一样，抬起来那一格就印上了素材', { seq: 'stamp', cam: 'pulse', size: 'mid', glyph: 'zhong', back: 'red', table: 'felt' }),
  wk('mj-trail', '拖影揭幕', '一张大牌来回扫过台呢，走过的地方台呢被抹掉、露出整屏素材；下一轮再扫出下一个', { seq: 'trail', cam: 'drift', glyph: 'zhong', back: 'green', table: 'felt' }),

  // ── 翻转换面（5）──
  tn('mj-flip', '翻牌亮面', '一张大牌背面朝上，翻过来牌面中间就是素材（四周刻着边框）；再翻一下换下一个', { seq: 'flip', cam: 'pulse', size: 'big', back: 'green', table: 'felt' }),
  tn('mj-spin-top', '陀螺换面', '红中在台呢上像陀螺一样转起来，转得最快的时候（带动态模糊）换成素材，慢慢停稳', { seq: 'spin', cam: 'pulse', size: 'big', glyph: 'zhong', back: 'blue', table: 'felt' }),
  tn('mj-air', '空翻落定', '牌被抛向镜头、在空中翻滚，落回桌面时牌面换成下一个素材', { seq: 'air', cam: 'pulse', size: 'big', glyph: 'fa', back: 'green', table: 'felt' }),
  tn('mj-shell', '三张猜牌', '三张牌背面朝上来回换位（像猜杯子），停下来翻开一张就是素材，再洗再翻', { seq: 'shell', cam: 'pulse', size: 'mid', back: 'red', table: 'felt' }),
  tn('mj-circle', '圆阵翻牌', '一摞牌散开围成一圈慢慢转，一张张翻开亮出素材，标题在圆心', { seq: 'circle', cam: 'pulse', size: 'mid', back: 'green', table: 'felt' }),

  // ── 多牌阵（18）──
  ar('mj-huarong', '华容道', '一盘牌留一个空位，牌一张张滑进空位，每次空出来的那一格地面就是下一个素材', { seq: 'huarong', cam: 'pulse', glyph: 'mix', back: 'green', table: 'felt' }),
  ar('mj-domino', '多米诺', '一排排立着的牌像多米诺一样一张推一张倒下，倒下来的牌面拼出整张素材，再翻一波换下一张', { seq: 'domino', grid: 'mid', wave: 'rows', cam: 'drift', back: 'green', table: 'felt' }),
  ar('mj-pushdown', '推倒胡', '立着的手牌一排排推倒，牌面拼出整张素材，接缝消失铺满整屏', { seq: 'pushdown', grid: 'big', wave: 'rows', cam: 'pulse', back: 'blue', table: 'felt' }),
  ar('mj-mosaic', '牌阵拼图', '满桌背面朝上的牌从左上到右下一波波翻过来，每张牌面是素材的一块，拼成整张图', { seq: 'mosaic', grid: 'mid', wave: 'diag', cam: 'drift', back: 'green', table: 'felt' }),
  ar('mj-ripple', '涟漪翻牌', '牌阵从中心一圈圈往外翻，像水波一样，每一波换一张素材', { seq: 'mosaic', grid: 'mid', wave: 'ripple', cam: 'pulse', back: 'blue', table: 'felt' }),
  ar('mj-sparkle', '随机翻牌', '牌阵里的牌东一张西一张随机翻开，越翻越快，最后拼成整张图', { seq: 'mosaic', grid: 'fine', wave: 'random', cam: 'drift', back: 'purple', table: 'felt-deep' }),
  ar('mj-spiral', '螺旋翻牌', '牌阵沿着螺旋从中心往外翻，一圈圈拼出素材', { seq: 'mosaic', grid: 'mid', wave: 'spiral', cam: 'pulse', back: 'red', table: 'felt' }),
  ar('mj-shuffle', '洗牌码牌', '满桌牌背朝上一圈圈搓着洗（哗啦啦），然后码成整齐的牌阵，再翻开拼出素材', { seq: 'shuffle', wave: 'diag', cam: 'drift', back: 'green', table: 'felt' }),
  ar('mj-rain', '落牌雨', '牌从镜头四周落到桌上一张张拼出素材，再一起飞起来，底下露出下一张', { seq: 'rain', grid: 'mid', wave: 'random', cam: 'drift', back: 'green', table: 'felt' }),
  ar('mj-wall', '牌墙开门', '一整面牌墙盖住画面，从中间往左右推开像开门，露出素材；合上再推开换下一个', { seq: 'wall', split: 'h', cam: 'pulse', back: 'green', table: 'felt' }),
  ar('mj-wall-v', '上下开闸', '牌墙从中间往上下两边推开，露出素材', { seq: 'wall', split: 'v', cam: 'pulse', back: 'yellow', table: 'felt' }),
  ar('mj-wall-quad', '四门齐开', '牌墙分成四块往四个角推开，露出素材', { seq: 'wall', split: 'quad', cam: 'pulse', back: 'blue', table: 'felt' }),
  ar('mj-dice', '掷骰开局', '两颗骰子滚上牌墙停稳，牌墙带着骰子往两边推开，露出素材', { seq: 'dice', split: 'h', cam: 'pulse', back: 'green', table: 'felt' }),
  ar('mj-sweep', '推牌转场', '一列牌从左推到右，扫过的地方换成下一个素材；再从右推回来换下一个（干净的转场）', { seq: 'sweep', cam: 'pulse', glyph: 'mix', back: 'green', table: 'felt' }),
  ar('mj-scatter', '散牌揭幕', '一堆乱牌堆在桌子中间，嘭地一下往四周散开，底下露出素材；再拢回来换下一个', { seq: 'scatter', cam: 'pulse', glyph: 'mix', back: 'green', table: 'felt' }),
  ar('mj-pong', '碰杠', '三张红中从三个方向滑过来碰在一起，再分开露出素材；下一轮四张發财「杠」', { seq: 'pong', cam: 'pulse', back: 'green', table: 'felt' }),
  ar('mj-wind', '四风开门', '东南西北四张牌拼在中间，按东南西北的顺序各自往外推开，每推开一张露出一个素材', { seq: 'wind', cam: 'pulse', size: 'big', back: 'green', table: 'felt' }),
  ar('mj-dragon', '一条龙', '一到九条连成一条龙在台呢上蜿蜒游过，龙身扫过的地方露出整屏素材', { seq: 'dragon', cam: 'still', glyph: 'tiao', back: 'green', table: 'felt' })
]

export const MAHJONG_STYLE_KEYS: ReadonlyArray<string> = MAHJONG_STYLES.map((s) => s.key)

// ── 名字解析 ────────────────────────────────────────────────────────────

const norm = (v: unknown): string => (typeof v === 'string' ? v.trim().toLowerCase().replace(/[\s_·・.]+/g, '') : '')

const STYLE_ALIASES: Record<string, string> = {
  麻将: 'mj-slide', 麻将平移: 'mj-slide', 平移: 'mj-slide', 移动: 'mj-slide', mahjong: 'mj-slide', 一张牌: 'mj-slide',
  翻滚: 'mj-roll', 滚动: 'mj-roll', 翻跟头: 'mj-hop', 跳格: 'mj-hop', 旋转: 'mj-spin', 弹: 'mj-flick', 抛: 'mj-coin', 抛硬币: 'mj-coin',
  绕圈: 'mj-loop', 一圈: 'mj-loop', 推牌: 'mj-train', 盖章: 'mj-stamp', 印章: 'mj-stamp', 拖影: 'mj-trail', 扫: 'mj-trail',
  翻牌: 'mj-flip', 陀螺: 'mj-spin-top', 空翻: 'mj-air', 猜牌: 'mj-shell', 猜杯: 'mj-shell', 圆阵: 'mj-circle', 转圈: 'mj-circle',
  华容道: 'mj-huarong', 挪牌: 'mj-huarong', 多米诺: 'mj-domino', 推倒: 'mj-pushdown', 胡牌: 'mj-pushdown', 胡了: 'mj-pushdown',
  拼图: 'mj-mosaic', 牌阵: 'mj-mosaic', 涟漪: 'mj-ripple', 水波: 'mj-ripple', 随机: 'mj-sparkle', 螺旋: 'mj-spiral',
  洗牌: 'mj-shuffle', 搓麻将: 'mj-shuffle', 码牌: 'mj-shuffle', 落牌: 'mj-rain', 下雨: 'mj-rain', 牌墙: 'mj-wall', 开门: 'mj-wall',
  开闸: 'mj-wall-v', 四门: 'mj-wall-quad', 骰子: 'mj-dice', 掷骰: 'mj-dice', 转场: 'mj-sweep', 推牌转场: 'mj-sweep', 散牌: 'mj-scatter', 炸开: 'mj-scatter',
  碰: 'mj-pong', 杠: 'mj-pong', 碰杠: 'mj-pong', 东南西北: 'mj-wind', 四风: 'mj-wind', 龙: 'mj-dragon', 一条龙: 'mj-dragon'
}

/** 风格：key（mj-slide）、中文名（平移揭幕）、别名（麻将 / 翻滚 / 华容道 / 推倒胡…）都认 */
export function resolveMahjongStyle(v: unknown): MahjongStyle | null {
  const s = norm(v)
  if (!s) return null
  const byKey = MAHJONG_STYLES.find((x) => norm(x.key) === s) ?? MAHJONG_STYLES.find((x) => norm(x.name) === s)
  if (byKey) return byKey
  const alias = STYLE_ALIASES[s]
  if (alias) return MAHJONG_STYLES.find((x) => x.key === alias) ?? null
  return MAHJONG_STYLES.find((x) => norm(x.name).includes(s) || (s.length >= 2 && s.includes(norm(x.name)))) ?? null
}

const WALKERS = ['walk', 'train', 'stamp']
const SINGLE = ['walk', 'train', 'stamp', 'flip', 'spin', 'air', 'shell', 'circle', 'pong', 'wind']
const GRIDS = ['domino', 'pushdown', 'mosaic', 'rain']
const WAVES = ['domino', 'pushdown', 'mosaic', 'shuffle', 'rain']
const GLYPHED = ['walk', 'train', 'stamp', 'trail', 'spin', 'air', 'huarong', 'sweep', 'scatter', 'dragon']
const ALL_SEQ = ['walk', 'train', 'stamp', 'trail', 'flip', 'spin', 'air', 'shell', 'circle', 'huarong', 'domino', 'pushdown', 'mosaic', 'shuffle', 'rain', 'wall', 'dice', 'sweep', 'scatter', 'pong', 'wind', 'dragon']

/** 自定义颜色（桌面 / 牌背）：#rrggbb */
export const MAHJONG_HEX = /^#[0-9a-f]{6}$/i

/** 用户能单独换的参数：名字 → 可选值（值都是 key），seqs = 哪些动作用得上；hex = 也收 #rrggbb 自定义颜色 */
export const MAHJONG_OPTION_KEYS: Record<string, { seqs: ReadonlyArray<string>; values: ReadonlyArray<string>; desc: string; hex?: boolean }> = {
  table: { seqs: ALL_SEQ, values: MAHJONG_TABLES.map((x) => x.key), desc: '桌面（也可以写 #rrggbb：这个颜色的台呢）', hex: true },
  back: { seqs: ALL_SEQ, values: MAHJONG_BACKS.map((x) => x.key), desc: '牌背颜色（牌背那一截彩色的部分；也可以写 #rrggbb 自定义）', hex: true },
  glyph: { seqs: GLYPHED, values: MAHJONG_GLYPHS.map((x) => x.key), desc: '牌面花色' },
  move: { seqs: ['walk'], values: ['slide', 'roll', 'hop', 'spin', 'flick', 'lift', 'coin'], desc: '走法：平移 / 翻滚 / 跳格翻身 / 旋转滑行 / 弹出 / 提起落下 / 抛起翻转' },
  path: { seqs: WALKERS, values: ['row', 'col', 'snake', 'zigzag', 'diag', 'ring', 'track'], desc: '路线：一排 / 一列 / 蛇形 / 之字 / 斜下 / 绕一圈 / 长廊（镜头跟着走）。翻滚只走 row / col / snake / track；竖屏时 row 自动换成 col' },
  cam: { seqs: ALL_SEQ, values: ['pulse', 'track', 'drift', 'still'], desc: '镜头：每揭开一个推近再慢慢复位 / 跟着牌走 / 慢慢漂 / 不动（都保持和桌面平行）' },
  size: { seqs: SINGLE, values: ['big', 'mid', 'small'], desc: '牌多大（单牌 / 少量牌的风格）' },
  grid: { seqs: GRIDS, values: ['big', 'mid', 'fine'], desc: '牌阵密度：大块少 / 适中 / 细碎多' },
  wave: { seqs: WAVES, values: ['diag', 'ripple', 'random', 'rows', 'spiral'], desc: '翻牌顺序：斜着 / 中心往外 / 随机 / 一排排 / 螺旋' },
  split: { seqs: ['wall', 'dice'], values: ['h', 'v', 'quad'], desc: '牌墙往哪开：左右 / 上下 / 四角' },
  finale: { seqs: ALL_SEQ, values: ['full', 'hold'], desc: '结尾：最后一个素材铺满整屏（接下一段不跳）/ 停在牌桌上' },
  open: { seqs: ALL_SEQ, values: ['fade', 'cut'], desc: '开场：从黑里淡入 / 直接开始（接在别的画面后面用 cut）' }
}

/** options 盖到风格的 cfg 上（只收认识的键和值）；返回合并后的 cfg 和不认识的项 */
export function mergeMahjongOptions(style: MahjongStyle, options: unknown): { cfg: MahjongCfg; bad: string[] } {
  const cfg: MahjongCfg = { ...style.cfg }
  const bad: string[] = []
  if (!options || typeof options !== 'object') return { cfg, bad }
  const seq = String(style.cfg.seq)
  for (const [k, v] of Object.entries(options as Record<string, unknown>)) {
    const spec = MAHJONG_OPTION_KEYS[k]
    if (!spec) {
      bad.push(`${k}（没有这个参数）`)
      continue
    }
    if (!spec.seqs.includes(seq)) {
      bad.push(`${k}（「${style.name}」用不上）`)
      continue
    }
    const val = typeof v === 'string' ? v.trim() : ''
    if (val && spec.values.includes(val)) cfg[k] = val
    else if (val && spec.hex && MAHJONG_HEX.test(val)) cfg[k] = val.toLowerCase()
    else bad.push(`${k}=${String(v)}（可选：${spec.values.join(' / ')}${spec.hex ? ' / #rrggbb 自定义颜色' : ''}）`)
  }
  if (seq === 'walk' && cfg.move === 'roll' && !['row', 'col', 'snake', 'track'].includes(String(cfg.path))) bad.push(`翻滚只能走 row / col / snake / track（现在 path=${String(cfg.path)}）`)
  if (cfg.path === 'track' && cfg.cam !== 'track' && (options as Record<string, unknown>).cam === undefined) cfg.cam = 'track'
  return { cfg, bad }
}

// ── 时间规划 ────────────────────────────────────────────────────────────

export type MahjongCue = { id: string; at: number; gain: number; why: string; dur?: number }
export type MahjongSample = { t: number; label: string }
export type MahjongBeat = { at: number; end: number }
export type MahjongPlan = {
  family: 'mahjong'
  total: number
  /** setup 开场准备 / body 各轮 / finale 结尾 / tail 最后定格 */
  beats: Record<string, MahjongBeat>
  /** 每一轮：动作起止 + 用第几个素材（hold = 这一轮停到哪） */
  marks: Array<{ at: number; end: number; hold: number; media: number }>
  title: MahjongBeat | null
  cues: MahjongCue[]
  samples: MahjongSample[]
  notes: string[]
}

export type MahjongPlanSpec = {
  style: MahjongStyle
  cfg: MahjongCfg
  mediaCount: number
  duration?: number
  title?: string
  sfx?: 'sparse' | 'normal' | 'off'
  sfxGain?: number
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const r3 = (v: number): number => Math.round(v * 1000) / 1000
const r2 = (v: number): number => Math.round(v * 100) / 100

export const MAHJONG_MIN_SEC = 3
export const MAHJONG_MAX_SEC = 24
/** 一段最多放几个素材（再多也看不过来，渲染还慢） */
export const MAHJONG_MAX_MEDIA = 12

const MOVE_ACT: Record<string, number> = { slide: 0.62, roll: 0.9, hop: 0.8, spin: 0.85, flick: 0.5, lift: 0.95, coin: 1.05 }

type SeqTiming = { setup: number; act0?: number; act: number; act1?: number; hold: number; finale: number; min: number; max: number; fixed?: number }

/** 每种动作的节奏：开场准备多久、每一轮动作多久（act0 第一轮、act1 奇数轮）、每轮停多久、结尾多久、最少 / 最多几轮 */
function seqTiming(cfg: MahjongCfg): SeqTiming {
  const seq = String(cfg.seq || 'walk')
  switch (seq) {
    case 'walk':
      return { setup: 0.4, act: MOVE_ACT[String(cfg.move)] ?? 0.62, hold: 0.62, finale: 1.25, min: 2, max: 8 }
    case 'train':
      return { setup: 0.4, act: 0.72, hold: 0.58, finale: 1.25, min: 2, max: 8 }
    case 'stamp':
      return { setup: 0.45, act: 1.05, hold: 0.5, finale: 1.3, min: 2, max: 6 }
    case 'trail':
      return { setup: 0.3, act: 2.5, hold: 0.45, finale: 0.9, min: 1, max: 3 }
    case 'flip':
      return { setup: 0.55, act: 0.8, hold: 0.85, finale: 1.25, min: 1, max: 8 }
    case 'spin':
      return { setup: 0.5, act: 1.15, hold: 0.8, finale: 1.25, min: 1, max: 6 }
    case 'air':
      return { setup: 0.5, act: 1.2, hold: 0.8, finale: 1.25, min: 1, max: 6 }
    case 'shell':
      return { setup: 0.45, act0: 1.6, act: 1.9, hold: 0.85, finale: 1.25, min: 1, max: 5 }
    case 'circle':
      return { setup: 0.95, act: 0.62, hold: 0.55, finale: 1.25, min: 3, max: 10 }
    case 'huarong':
      return { setup: 0.45, act: 0.55, hold: 0.62, finale: 1.35, min: 2, max: 10 }
    case 'domino':
      return { setup: 0.5, act0: 2.0, act: 1.35, hold: 0.8, finale: 1.4, min: 1, max: 4 }
    case 'pushdown':
      return { setup: 0.55, act0: 1.35, act: 1.35, hold: 0.8, finale: 1.4, min: 1, max: 4 }
    case 'mosaic':
      return { setup: 0.4, act: 1.4, hold: 0.8, finale: 1.4, min: 1, max: 5 }
    case 'shuffle':
      return { setup: 2.7, act: 1.35, hold: 0.8, finale: 1.4, min: 1, max: 4 }
    case 'rain':
      return { setup: 0.15, act: 1.9, act1: 1.05, hold: 0.75, finale: 1.3, min: 1, max: 6 }
    case 'wall':
      return { setup: 0.45, act0: 0.9, act: 1.5, hold: 0.85, finale: 1.2, min: 1, max: 6 }
    case 'dice':
      return { setup: 2.0, act0: 0.9, act: 1.5, hold: 0.85, finale: 1.2, min: 1, max: 6 }
    case 'sweep':
      return { setup: 0.35, act: 1.0, hold: 0.8, finale: 0.9, min: 1, max: 8 }
    case 'scatter':
      return { setup: 0.5, act0: 0.95, act: 1.8, hold: 0.85, finale: 1.2, min: 1, max: 5 }
    case 'pong':
      return { setup: 0.3, act: 1.4, hold: 0.85, finale: 1.25, min: 1, max: 4 }
    case 'wind':
      return { setup: 0.5, act: 0.68, hold: 0.62, finale: 1.3, min: 4, max: 4, fixed: 4 }
    case 'dragon':
      return { setup: 0.1, act: 3.2, hold: 0.45, finale: 0.9, min: 1, max: 3 }
    default:
      return { setup: 0.4, act: 0.62, hold: 0.62, finale: 1.25, min: 2, max: 8 }
  }
}

/** 绕一圈的格子数（c×r 一圈的周长），轮数 = 格子数 − 1 */
const RING_SIZES = [4, 6, 8, 10, 12]

/** 这种风格按素材个数排几轮 */
export function mahjongRounds(cfg: MahjongCfg, mediaCount: number): number {
  const T = seqTiming(cfg)
  const M = Math.max(1, Math.round(mediaCount) || 1)
  if (T.fixed) return T.fixed
  if (cfg.seq === 'walk' && cfg.path === 'ring') {
    const S = RING_SIZES.find((s) => s >= M + 1) ?? RING_SIZES[RING_SIZES.length - 1]
    return S - 1
  }
  return clamp(M, T.min, T.max)
}

/**
 * 排时间：开场准备 → 每一轮（动作 + 停一下）→ 结尾 → 定格；给了 duration 就整体按比例伸缩（每一轮的动作和停留一起变快 / 变慢）。
 * 纯函数：工具层落地前、预览脚本、引擎（从 params 里读）用的是同一份。
 */
export function planMahjong(spec: MahjongPlanSpec): MahjongPlan {
  const notes: string[] = []
  const cfg = spec.cfg
  const seq = String(cfg.seq || 'walk')
  const T = seqTiming(cfg)
  const M = Math.max(1, Math.round(spec.mediaCount) || 1)
  const n = mahjongRounds(cfg, M)
  if (n > M && !T.fixed && !(seq === 'walk' && cfg.path === 'ring')) notes.push(`「${spec.style.name}」至少 ${n} 轮，只有 ${M} 个素材：轮着用，会重复`)
  if (T.fixed && M < T.fixed) notes.push(`「${spec.style.name}」固定 ${T.fixed} 轮，只有 ${M} 个素材：轮着用，会重复`)
  if (seq === 'walk' && cfg.path === 'ring' && n > M) notes.push(`绕一圈要 ${n} 格，只有 ${M} 个素材：轮着用，会重复`)
  if (M > n) notes.push(`「${spec.style.name}」最多 ${n} 轮，只用前 ${n} 个素材`)
  const hasTitle = Boolean(spec.title && spec.title.trim())
  const full = cfg.finale !== 'hold'
  const actOf = (k: number): number => (k === 0 && T.act0 ? T.act0 : k % 2 === 1 && T.act1 ? T.act1 : T.act)
  const tail = full ? 0.12 : 0.3
  // 铺满结尾有标题：铺满以后再停 1.1 秒让标题压在整屏素材上（不压在牌和小格子上）
  const titleHold = full && hasTitle ? 1.1 : 0
  const spreadDur = full ? T.finale : Math.max(0.8, T.finale * 0.75)
  const finDur = spreadDur + titleHold
  let natural = T.setup + finDur + tail
  for (let k = 0; k < n; k += 1) natural += actOf(k) + T.hold
  let s = 1
  const want = Number(spec.duration)
  if (Number.isFinite(want) && want > 0) {
    let w = want
    if (w < MAHJONG_MIN_SEC || w > MAHJONG_MAX_SEC) {
      notes.push(`${r2(w)} 秒不合适，按 ${clamp(w, MAHJONG_MIN_SEC, MAHJONG_MAX_SEC)} 秒排（${MAHJONG_MIN_SEC}–${MAHJONG_MAX_SEC} 秒）`)
      w = clamp(w, MAHJONG_MIN_SEC, MAHJONG_MAX_SEC)
    }
    s = (w - tail) / Math.max(0.1, natural - tail)
    if (s < 0.6 || s > 2) {
      const s2 = clamp(s, 0.6, 2)
      notes.push(`${n} 轮放进 ${r2(w)} 秒${s < 0.6 ? '太挤' : '太松'}，按 ${r2((natural - tail) * s2 + tail)} 秒排（要更${s < 0.6 ? '短就少给几个素材' : '长就多给几个素材'}）`)
      s = s2
    }
  }
  const beats: Record<string, MahjongBeat> = {}
  const marks: MahjongPlan['marks'] = []
  let t = T.setup * s
  beats.setup = { at: 0, end: r3(t) }
  for (let k = 0; k < n; k += 1) {
    const at = t
    const end = at + actOf(k) * s
    const hold = end + T.hold * s
    marks.push({ at: r3(at), end: r3(end), hold: r3(hold), media: k % M })
    t = hold
  }
  beats.body = { at: beats.setup.end, end: r3(t) }
  beats.finale = { at: r3(t), end: r3(t + finDur * s) }
  /** 铺满那一段（结尾里前面这一截；后面是标题停留） */
  beats.spread = { at: r3(t), end: r3(t + spreadDur * s) }
  t += finDur * s
  const total = r3(t + tail)
  beats.tail = { at: beats.finale.end, end: total }

  // 标题：绕圈 / 圆阵在中间、早一点出；其余在最后一个素材亮出来以后
  const last = marks[marks.length - 1]
  let title: MahjongBeat | null = null
  if (hasTitle) {
    const center = (seq === 'walk' && cfg.path === 'ring') || seq === 'circle'
    const sp = beats.spread
    const at = center ? beats.setup.end + 0.1 : full ? sp.at + (sp.end - sp.at) * 0.62 : last.end + 0.12
    title = { at: r3(at), end: full ? r3(beats.finale.end - 0.12) : total }
  }

  // ── 音效 ──
  const cues: MahjongCue[] = []
  const mode = spec.sfx === 'off' ? 'off' : spec.sfx === 'normal' ? 'normal' : 'sparse'
  const base = Number.isFinite(Number(spec.sfxGain)) ? clamp(Number(spec.sfxGain), -30, 6) : -10
  const cue = (id: string, at: number, gain: number, why: string, dur?: number): void => {
    if (mode === 'off' || !(at >= 0) || at > total - 0.02) return
    if (cues.some((c) => Math.abs(c.at - at) < 0.07)) return
    cues.push({ id, at: r3(at), gain: base + gain, why, ...(dur ? { dur: r2(dur) } : {}) })
  }
  const move = String(cfg.move || 'slide')
  marks.forEach((m, k) => {
    const d = m.end - m.at
    const at = m.at
    if (seq === 'walk') {
      if (move === 'slide') cue('swipe', at, -18, '推牌')
      if (move === 'roll') cue('wood', at + d * 0.5, -13, '翻滚')
      if (move === 'hop' || move === 'coin' || move === 'lift') cue('whoosh-soft', at + 0.04, -15, '起跳')
      if (move === 'spin') cue('swipe', at, -13, '打转')
      if (move === 'flick') cue('snap', at, -10, '弹出去')
      cue(move === 'hop' || move === 'coin' || move === 'lift' ? 'wood-hit' : 'wood', m.end - 0.02, -9, '落定')
    } else if (seq === 'train') {
      cue('wood', at + 0.02, -12, '推')
      cue('wood', m.end - 0.03, -10, '停住')
    } else if (seq === 'stamp') {
      cue('whoosh-soft', at + 0.05, -18, '挪过去')
      cue('stamp', at + d * 0.68, -6, '盖章')
    } else if (seq === 'trail' || seq === 'dragon') {
      cue('whoosh-soft', at + 0.05, -12, seq === 'dragon' ? '龙游过来' : '扫过去')
      const ticks = mode === 'normal' ? 8 : 4
      for (let i = 1; i <= ticks; i += 1) cue('tap', at + (d * i) / (ticks + 1), -20, '牌碰台呢')
    } else if (seq === 'flip') {
      cue('whoosh-cloth', at + 0.04, -12, '翻')
      cue('wood', m.end - 0.03, -9, '落定')
    } else if (seq === 'spin') {
      cue('whoosh', at + d * 0.35, -14, '转起来')
      cue('wood', m.end - 0.03, -11, '停稳')
    } else if (seq === 'air') {
      cue('whoosh-up', at + 0.03, -12, '抛起来')
      cue('wood-hit', m.end - 0.04, -8, '落桌')
    } else if (seq === 'shell') {
      for (let i = 0; i < 3; i += 1) cue('swipe', at + d * (0.12 + i * 0.16), -16, '换位')
      cue('reveal', at + d * 0.78, -10, '翻开')
    } else if (seq === 'circle') {
      cue('tap', at + 0.03, -14, '翻')
      cue('wood', m.end - 0.03, -11, '落定')
    } else if (seq === 'huarong') {
      cue('swipe', at, -18, '推')
      cue('wood', m.end - 0.03, -10, '滑进空位')
    } else if (seq === 'domino' || seq === 'pushdown') {
      if (k === 0) {
        const ticks = seq === 'domino' ? (mode === 'normal' ? 14 : 9) : 4
        for (let i = 0; i < ticks; i += 1) cue(seq === 'domino' ? 'tap' : 'wood-hit', at + d * (0.08 + (0.86 * i) / Math.max(1, ticks - 1)), seq === 'domino' ? -14 - (i % 3) : -9, '倒下')
        if (seq === 'pushdown') cue('impact', m.end - 0.05, -10, '推倒')
      } else {
        cue('whoosh-cloth', at + 0.05, -12, '翻一波')
        for (let i = 0; i < 3; i += 1) cue('tap', at + d * (0.3 + i * 0.22), -18, '翻牌')
      }
    } else if (seq === 'mosaic' || seq === 'shuffle') {
      cue('whoosh-cloth', at + 0.05, -12, '翻一波')
      for (let i = 0; i < (mode === 'normal' ? 6 : 3); i += 1) cue('tap', at + d * (0.25 + i * 0.13), -18, '翻牌')
    } else if (seq === 'rain') {
      if (k % 2 === 0) for (let i = 0; i < (mode === 'normal' ? 8 : 5); i += 1) cue(i % 2 ? 'tap' : 'wood', at + d * (0.12 + i * 0.14), -15, '落牌')
      else cue('whoosh-up', at + 0.05, -9, '飞起来')
    } else if (seq === 'wall' || seq === 'dice') {
      if (k > 0) cue('wood-hit', at + d * 0.4, -9, '合上')
      cue('swipe', at + (k > 0 ? d * 0.52 : 0.02), -10, '推开')
    } else if (seq === 'sweep') {
      cue('whoosh', at + 0.08, -11, '推牌扫过')
    } else if (seq === 'scatter') {
      if (k > 0) cue('dice', at + 0.04, -14, '拢回来', d * 0.4)
      cue('whoosh-heavy', at + (k > 0 ? d * 0.56 : 0.02), -9, '散开')
    } else if (seq === 'pong') {
      cue('swipe', at + 0.04, -15, '滑过来')
      cue('wood-hit', at + d * 0.38, -6, k % 2 ? '杠' : '碰')
      cue('whoosh-soft', at + d * 0.6, -14, '分开')
    } else if (seq === 'wind') {
      cue('swipe', at + 0.02, -14, '推开')
      cue('wood', m.end - 0.03, -12, '停住')
    }
  })
  if (seq === 'shuffle') {
    const su = beats.setup.end
    cue('dice', 0.15, -10, '洗牌', Math.min(1.2, su * 0.45))
    cue('dice', su * 0.5, -11, '洗牌', Math.min(1.0, su * 0.35))
    cue('wood', su - 0.08, -10, '码好')
  }
  if (seq === 'dice') cue('dice', 0.12, -6, '掷骰子', Math.min(1.6, beats.setup.end * 0.8))
  if (seq === 'circle') cue('swipe', 0.15, -14, '散开成一圈')
  if (full) cue('whoosh-soft', beats.finale.at + 0.08, -12, '铺满')
  if (title) cue('reveal', title.at, -12, '标题')

  // ── 抽帧点 ──
  const samples: MahjongSample[] = []
  const sample = (tt: number, label: string): void => {
    const v = r2(clamp(tt, 0, total - 0.04))
    if (!samples.some((x) => Math.abs(x.t - v) < 0.05)) samples.push({ t: v, label })
  }
  sample(Math.max(0.3, beats.setup.end * 0.7), '开场')
  const maxPick = titleHold ? 7 : 8
  const picks = n <= maxPick ? marks.map((_, k) => k) : [0, 1, 2, Math.floor(n / 2), n - 3, n - 2, n - 1].filter((k, i, a) => a.indexOf(k) === i)
  for (const k of picks) {
    const m = marks[k]
    sample(k === 0 ? m.at + (m.end - m.at) * 0.55 : m.end + (m.hold - m.end) * 0.4, k === 0 ? '第 1 轮（动作中）' : `第 ${k + 1} 轮`)
  }
  sample(marks[0].end + (marks[0].hold - marks[0].end) * 0.5, '第 1 个素材亮出来')
  sample(beats.spread.at + (beats.spread.end - beats.spread.at) * 0.5, full ? '铺满中' : '结尾')
  if (titleHold) sample(beats.finale.end - 0.3, '标题')
  sample(total - 0.06, '最后一帧')
  samples.sort((a, b) => a.t - b.t)
  cues.sort((a, b) => a.at - b.at)
  return { family: 'mahjong', total, beats, marks, title, cues, samples: samples.slice(0, 12), notes }
}

/** 场景页面：三维片头引擎（ES 模块）的 mahjong 组，参数在 MG.params.intro（素材在 params.__assets） */
export const MAHJONG_SCENE_HTML = [
  '<script type="module">',
  "import { mountIntro } from 'kb-mg://lib/mg/kit/intro3d.js'",
  'await mountIntro(MG.params.intro)',
  '</script>',
  ''
].join('\n')
