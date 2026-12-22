/**
 * 音效渠道：AI 剪辑配音效（list_sfx / add_sfx、各剪辑风格自动配的、动效贴纸自带的）只用其中一个，不混用。
 *
 * - `builtin`：自研引擎合成的内置音效 + 我的音效（usfx-）+ AI 生成 / SoundFont 渲出的文件（csfx-）；
 * - `external`：外部资产「音效」文件夹（`ext:<rel>`）；
 * - `free`：随安装包的无版权音效（`free:<rel>`，见 shared/freeSfx.ts）。
 *
 * 选中的渠道缺某类音效时明确报出来，不去别的渠道拿（见 renderer/src/lib/sfxChannel.ts）。
 * 联网音效（search_web_sfx）不属于这三个渠道，只在用户点名要联网找时用。
 */
export type SfxChannel = 'builtin' | 'external' | 'free'

/** 用户 12-01 定的默认渠道是无版权音效（老存档没有这一项的也按它走）。这里是唯一定义 */
export const DEFAULT_SFX_CHANNEL: SfxChannel = 'free'

export const SFX_CHANNELS: readonly SfxChannel[] = ['builtin', 'external', 'free']

export const SFX_CHANNEL_LABEL: Record<SfxChannel, string> = {
  builtin: '自研音效 + 音色音效',
  external: '外部资产音效',
  free: '无版权音效'
}

export function isSfxChannel(value: unknown): value is SfxChannel {
  return value === 'builtin' || value === 'external' || value === 'free'
}

/** 音效的用途类别（22 类，就是无版权音效的 22 个文件夹；后 6 类是 12-01 补的，id 和内置分类同名） */
export type SfxRole =
  | 'whoosh'
  | 'riser'
  | 'impact'
  | 'click'
  | 'tick'
  | 'pop'
  | 'ding'
  | 'error'
  | 'typing'
  | 'glitch'
  | 'tech'
  | 'coin'
  | 'paper'
  | 'knock'
  | 'foley'
  | 'ambience'
  | 'nature'
  | 'cartoon'
  | 'mech'
  | 'bell'
  | 'magic'
  | 'animal'

/**
 * label = 无版权音效的文件夹名（一一对应）；
 * words 用来给外部资产文件判断类别：拿相对路径、名称、描述的小写去比，对上一个就算这一类。
 */
export const SFX_ROLES: ReadonlyArray<{ id: SfxRole; label: string; words: readonly string[] }> = [
  { id: 'whoosh', label: '转场嗖声', words: ['转场', '嗖', '呼', '飞入', '划', 'whoosh', 'swoosh', 'swish', 'swipe', 'woosh', 'transition', 'swing'] },
  { id: 'riser', label: '上升铺垫', words: ['上升', '铺垫', '蓄力', 'riser', 'rise', 'build', 'tension', 'uplifter'] },
  { id: 'impact', label: '冲击重音', words: ['冲击', '重音', '砸', '撞击', '低音炮', 'impact', 'hit', 'boom', 'slam', 'braam', 'punch', 'thud'] },
  { id: 'click', label: '点击按键', words: ['点击', '按键', '按钮', '鼠标', '开关', 'click', 'tap', 'button', 'mouse', 'toggle', 'switch'] },
  { id: 'tick', label: '滴答计数', words: ['滴答', '计数', '倒计时', '滚动', 'tick', 'count', 'clock', 'timer', 'scroll'] },
  { id: 'pop', label: '弹出出现', words: ['弹出', '出现', '气泡', '冒出', 'pop', 'bubble', 'appear', 'popup', 'blip'] },
  { id: 'ding', label: '提示叮咚', words: ['提示', '叮', '叮咚', '通知', '正确', '成功', 'ding', 'chime', 'notify', 'notification', 'success', 'correct', 'bell'] },
  { id: 'error', label: '错误警告', words: ['错误', '警告', '失败', '否定', 'error', 'wrong', 'fail', 'warning', 'alert', 'buzz', 'deny'] },
  { id: 'typing', label: '打字键盘', words: ['打字', '键盘', '打字机', 'typing', 'keyboard', 'typewriter', 'keys'] },
  { id: 'glitch', label: '故障数码', words: ['故障', '数码', '失真', '倒带', 'glitch', 'digital', 'static', 'rewind', 'distort'] },
  { id: 'tech', label: '科技音效', words: ['科技', '全息', '能量', '科幻', 'tech', 'scifi', 'sci-fi', 'hologram', 'futuristic', 'interface'] },
  { id: 'coin', label: '金币筹码', words: ['金币', '硬币', '筹码', '收银', '钱', 'coin', 'cash', 'money', 'chip'] },
  { id: 'paper', label: '纸张卡片', words: ['纸', '卡片', '翻页', '书', 'paper', 'page', 'card', 'flip'] },
  { id: 'knock', label: '物体碰撞', words: ['碰撞', '敲', '落地', '撞', 'knock', 'drop', 'collide', 'clank', 'wood', 'metal'] },
  { id: 'foley', label: '拟音生活', words: ['拟音', '生活', '门', '衣服', '脚步', 'foley', 'door', 'cloth', 'footstep'] },
  { id: 'ambience', label: '环境氛围', words: ['环境', '氛围', '底噪', '室内', 'ambience', 'ambient', 'room', 'atmosphere'] },
  { id: 'nature', label: '自然声音', words: ['自然', '雷声', '打雷', '雷雨', '闪电', '水滴', '溅水', '水花', '下雨', 'nature', 'thunder', 'storm', 'lightning', 'rain', 'drip', 'splash'] },
  { id: 'cartoon', label: '卡通搞笑', words: ['卡通', '搞笑', '弹簧', '晕', 'cartoon', 'comedy', 'boing', 'bonk', 'dizzy'] },
  { id: 'mech', label: '机械工具', words: ['机械', '工具', '棘轮', '剪刀', '齿轮', 'mech', 'mechanical', 'ratchet', 'scissors', 'wrench', 'gear'] },
  { id: 'bell', label: '铃铛钟声', words: ['铃', '钟声', '锣', '木鱼', '木块', 'bell', 'gong', 'woodblock'] },
  { id: 'magic', label: '魔法奇幻', words: ['魔法', '魔杖', '法术', '奇幻', '治愈', 'magic', 'spell', 'wand', 'fairy'] },
  { id: 'animal', label: '动物昆虫', words: ['动物', '昆虫', '苍蝇', '蜜蜂', '鸟', '狗', '猫', 'animal', 'insect', 'housefly', 'bee', 'bird', 'dog'] }
]

export function sfxRoleLabel(role: SfxRole): string {
  return SFX_ROLES.find((item) => item.id === role)?.label ?? role
}

// ── 内置音效 id → 用途类别（换到外部资产 / 无版权音效渠道时按它挑同类文件） ──
// 纯函数、不 import 任何东西：统计各风格用到哪些类别的脚本可以单独编译它（见 renderer/src/lib/sfxChannel.ts 的 builtinRoleOf）

const ID_ROLE_TABLE: ReadonlyArray<[SfxRole, readonly string[]]> = [
  ['pop', ['pop', 'bubble', 'popup', 'poof', 'swipe-text', 'message-in', 'message-out', 'send', 'subtitle', 'jump']],
  ['whoosh', ['whoosh', 'whoosh-soft', 'swipe', 'whip', 'whoosh-up', 'whoosh-down', 'whoosh-heavy', 'zoom', 'zoom-out', 'flyby', 'light-sweep']],
  ['glitch', ['reverse', 'tape-stop', 'rewind', 'glitch', 'glitch-cut']],
  ['tech', ['data']],
  ['impact', ['title-hit', 'impact', 'hit', 'punch', 'stamp', 'thud', 'snap', 'boom', 'cinematic-hit', 'braam', 'bass-drop', 'beat-kick', 'drop']],
  ['riser', ['riser', 'tension', 'drone', 'shock', 'magic-charge', 'electric-charge']],
  ['tick', ['number-roll', 'tick', 'clock', 'countdown']],
  ['click', ['click', 'tap', 'mouse-click', 'toggle', 'scroll', 'shutter']],
  ['typing', ['keyboard', 'type', 'typewriter']],
  ['ding', ['ding', 'emphasis-ding', 'ding-ding', 'notify', 'notify-soft', 'success', 'correct', 'achievement', 'like', 'ta-da', 'reveal', 'sparkle', 'bling', 'magic-shimmer', 'fairy-dust', 'level-up-magic', 'game-1up', 'powerup-8bit']],
  ['error', ['error', 'warning']],
  ['coin', ['coin', 'cash']],
  ['paper', ['page']],
  ['knock', ['box-drop']],
  ['nature', ['thunder', 'thunder-close', 'thunder-far', 'drip', 'splash']],
  ['cartoon', ['boing', 'bonk', 'spin', 'dizzy']],
  ['mech', ['ratchet', 'scissors', 'gears']],
  ['bell', ['gong', 'small-bell', 'boxing-bell', 'wood']],
  ['magic', ['magic', 'magic-cast', 'magic-wand', 'spell-hit', 'heal', 'wish-star']],
  ['animal', ['fly', 'bee']]
]
const ID_ROLE = new Map<string, SfxRole>(ID_ROLE_TABLE.flatMap(([role, ids]) => ids.map((id) => [id, role] as [string, SfxRole])))

/** 声音差异明显的提示和拟音，只能用找到对应声音的素材。 */
const SPECIFIC_SOUNDS: Readonly<Record<string, { role: SfxRole; words: readonly string[] }>> = {
  metal: { role: 'knock', words: ['金属叩击', '金属-', 'metal hit', 'metal clank', 'metal tap'] },
  glass: { role: 'knock', words: ['玻璃碰杯', '玻璃杯轻碰', 'glass clink', 'clinking glass'] },
  crowd: { role: 'ambience', words: ['人群欢呼', 'crowd cheer', 'crowd cheering'] },
  murmur: { role: 'ambience', words: ['人群低语', 'crowd murmur', 'crowd walla', 'crowd chatter'] },
  applause: { role: 'ambience', words: ['掌声', 'applause', 'clapping'] },
  'applause-small': { role: 'ambience', words: ['掌声', 'applause', 'clapping'] },
  'cheer-big': { role: 'ambience', words: ['人群欢呼', 'crowd cheer', 'crowd cheering'] },
  'laugh-crowd': { role: 'ambience', words: ['人群笑声', 'crowd laughter', 'audience laughter'] },
  dragon: { role: 'animal', words: ['龙吼', 'dragon roar'] },
  'ice-break': { role: 'nature', words: ['冰块碎裂', 'ice crack', 'ice break', 'ice shatter'] },
  rain: { role: 'nature', words: ['下雨', 'rain ambience', 'light rain', 'rainfall'] },
  'rain-window': { role: 'nature', words: ['雨打玻璃', 'rain window', 'rain on window'] },
  storm: { role: 'nature', words: ['雷雨', 'thunder storm', 'rain and thunder'] },
  fire: { role: 'nature', words: ['火焰', 'campfire', 'fire crackl'] },
  wind: { role: 'nature', words: ['风声', 'wind gust', 'strong wind'] },
  waves: { role: 'nature', words: ['海浪', 'ocean wave', 'waves on', 'surf sound'] },
  stream: { role: 'nature', words: ['溪流', 'water stream', 'running stream'] },
  pour: { role: 'nature', words: ['倒水', 'water pour', 'pouring water'] },
  birds: { role: 'animal', words: ['鸟鸣', 'bird song', 'birdsong', 'birds chirp'] },
  birdsong: { role: 'animal', words: ['鸟鸣', 'bird song', 'birdsong', 'birds chirp'] },
  crow: { role: 'animal', words: ['乌鸦叫', 'crow caw', 'raven call'] },
  cat: { role: 'animal', words: ['猫叫', 'cat meow', 'kitten meow'] },
  dog: { role: 'animal', words: ['狗叫', 'dog bark', 'barking dog', 'dogs barking'] },
  'slide-whistle': { role: 'cartoon', words: ['滑音哨', 'slide whistle', 'swanee whistle'] },
  trombone: { role: 'cartoon', words: ['失败长号', 'sad trombone', 'wah wah trombone'] },
  squeak: { role: 'cartoon', words: ['玩具吱叫', 'squeaky toy', 'rubber duck'] },
  'music-box': { role: 'bell', words: ['八音盒', 'music box', 'musicbox'] },
  doorbell: { role: 'bell', words: ['门铃', 'doorbell', 'door bell'] },
  zipper: { role: 'mech', words: ['拉拉链', 'zipper', 'unzip'] },
  drawer: { role: 'mech', words: ['抽屉开关', 'drawer opening', 'drawer close'] }
}

export function requiresSfxVariant(id: string): boolean {
  return Object.hasOwn(SPECIFIC_SOUNDS, id.trim().toLowerCase())
}

/** 讲解板音效池 `kbb-<类>-<n>` 的类 → 用途类别 */
const BOARD_ROLE: Record<string, SfxRole> = {
  whoosh: 'whoosh',
  swipe: 'whoosh',
  pop: 'pop',
  tick: 'tick',
  hit: 'impact',
  stamp: 'impact',
  ok: 'ding',
  no: 'error',
  key: 'typing',
  paper: 'paper',
  tear: 'paper',
  crumple: 'paper',
  write: 'foley',
  pencil: 'foley',
  tape: 'foley',
  erase: 'foley'
}

/** 按 id 里的词判断（写死的表里没有时） */
const ID_WORD_RULES: ReadonlyArray<[RegExp, SfxRole]> = [
  [/whoosh|swoosh|swipe|whip|zoom/, 'whoosh'],
  [/pop|bubble/, 'pop'],
  [/click|tap/, 'click'],
  [/ding|notify|chime/, 'ding'],
  [/error|wrong|buzz/, 'error'],
  [/hit|impact|punch|thud|boom|slam/, 'impact'],
  [/riser|rise/, 'riser'],
  [/tick|count|roll/, 'tick'],
  [/type|key/, 'typing'],
  [/glitch/, 'glitch'],
  [/coin|cash/, 'coin'],
  [/page|paper/, 'paper']
]

/**
 * 适合从通用用途类别补位的内置分类。自然、动物、人群等声音用具体 id 匹配，
 * 对应录音缺失时交给调用方报告，避免用同类但不相干的声音替换。
 */
const CATEGORY_ROLE: Record<string, SfxRole> = {
  transition: 'whoosh',
  impact: 'impact',
  ui: 'click',
  pack: 'pop',
  mood: 'ambience',
  scifi: 'tech',
  foley: 'foley',
  electric: 'glitch',
  game: 'ding'
}

/**
 * 同一类里按声音挑（文件相对路径 + 名称的小写里含其中一个词就优先挑它，一个都对不上再在整类里挑）。
 * 无版权音效的文件名是 `<分类简称>-<声音>-<序号>`（例如 `自然-远雷-03.ogg`），中文词对的就是这里的「声音」；
 * 英文词给外部资产用。不在表里的 id 照旧在整类里挑。
 */
const ID_VARIANT_WORDS: Record<string, readonly string[]> = {
  thunder: ['雷', 'thunder'],
  'thunder-close': ['近雷', 'thunderclap', 'thunder-close', 'thunder crack'],
  'thunder-far': ['远雷', 'distant', 'thunder-far'],
  drip: ['水滴', 'drip'],
  splash: ['溅水', '水花', 'splash'],
  boing: ['弹簧', 'boing', 'bounce'],
  bonk: ['敲头', 'bonk'],
  spin: ['旋转', 'spin', 'whirl'],
  dizzy: ['晕头', 'dizzy'],
  ratchet: ['棘轮', 'ratchet'],
  scissors: ['剪刀', 'scissor'],
  gears: ['齿轮', 'gears', 'cogwheel'],
  stamp: ['盖章', 'rubber stamp', 'stamping'],
  shutter: ['相机快门', 'camera shutter', 'camera click'],
  'pen-click': ['圆珠笔按键', 'pen click', 'ballpoint click'],
  'cork-pop': ['拔塞', 'cork pop', 'champagne cork'],
  typewriter: ['机械打字机', 'typewriter'],
  clock: ['钟表滴答', '闹钟滴答', 'clock ticking'],
  heartbeat: ['心跳', 'heartbeat', 'heart beat'],
  'paper-crumple': ['揉纸', 'paper crumple', 'crumpling paper'],
  'box-drop': ['纸箱落桌', 'box drop', 'cardboard drop'],
  knock: ['指关节叩门', 'door knock', 'knocking on door'],
  footsteps: ['木地板脚步', 'wood floor footsteps'],
  dice: ['掷骰', 'dice roll'],
  breath: ['耳边呼吸', 'breathing'],
  finger: ['打响指', 'finger snap'],
  'coin-drop': ['硬币落地', 'coin drop'],
  rewind: ['磁带倒带', 'tape rewind'],
  gong: ['锣', 'gong'],
  'small-bell': ['小铃铛', 'small-bell', 'small bell'],
  'boxing-bell': ['拳击铃', '重击铃铛', 'boxing'],
  wood: ['敲木', '木块', '木鱼', 'woodblock', 'wood-block', 'wood block'],
  fly: ['苍蝇', 'housefly', 'fly'],
  bee: ['蜜蜂', 'bee'],
  'magic-wand': ['闪光', '魔杖', 'wand', 'sparkle'],
  'wish-star': ['闪光', 'sparkle', 'star'],
  heal: ['治愈', 'heal']
}

/**
 * 有「优先挑的声音词」的内置 id（含讲解板 kbb- 池里按声音挑的几类）。
 * 打包挑随包音效时用：这些声音在随包那部分里也要找得到（packaging/pick-free-sfx.mjs）。
 */
export const SFX_VARIANT_IDS: readonly string[] = [
  ...Object.keys(SPECIFIC_SOUNDS),
  ...Object.keys(ID_VARIANT_WORDS),
  'kbb-tear-1',
  'kbb-crumple-1',
  'kbb-tape-1',
  'kbb-write-1',
  'kbb-erase-1',
  'kbb-stamp-1'
]

/** 内置 id 在同一类里优先挑的声音词（小写；空 = 整类里挑） */
export function builtinVariantWords(id: string): readonly string[] {
  const key = id.trim().toLowerCase()
  if (requiresSfxVariant(key)) return SPECIFIC_SOUNDS[key].words
  const boardCue = /^kbb-([a-z]+)-/.exec(key)?.[1]
  if (boardCue === 'tear') return ['撕纸', 'paper tear']
  if (boardCue === 'crumple') return ID_VARIANT_WORDS['paper-crumple']
  if (boardCue === 'tape') return ['拉胶带', 'tape peel']
  if (boardCue === 'write' || boardCue === 'pencil') return ['纸上书写', '签字', 'pencil writing', 'pen writing']
  if (boardCue === 'erase') return ['橡皮擦字', 'eraser']
  if (boardCue === 'stamp') return ID_VARIANT_WORDS.stamp
  return Object.hasOwn(ID_VARIANT_WORDS, key) ? ID_VARIANT_WORDS[key] : []
}

// ── 一个音效点该有多长 ────────────────────────────────────────────────

/**
 * 口播 / 包装里一个音效点的长度（秒）：min–max = 换成文件时优先挑这个长度的；cap = AI 放上时间线后超过就剪短、尾巴淡出。
 * max / cap 为 0 = 不限（环境声、雨声这类铺底）。
 *
 * 2026-12-11 用户反馈「该短的地方配了长音效，还很杂乱」：一个叫「轻柔短转场」的文件 8 秒、「电子数据流」7 秒，整条落在数字卡上。
 * 参考剪辑资料（chatcut / bouncecolor / tadaoto 等）的共识：短音（点击、弹出、叮）只为一瞬间把视线拉过去；
 * 稍长的嗖声配切换、飞入；长的上升铺垫只放在揭晓之前；强调不靠长音，尾巴拖到下一段就剪短、淡出。
 */
export type SfxLength = { min: number; max: number; cap: number }

const L = (min: number, max: number, cap: number): SfxLength => ({ min, max, cap })

const ROLE_LENGTH: Record<SfxRole, SfxLength> = {
  whoosh: L(0.2, 1.5, 1.8),
  riser: L(1.2, 4, 5),
  impact: L(0.15, 2, 2.5),
  click: L(0, 0.5, 0.8),
  tick: L(0, 0.8, 1.2),
  pop: L(0, 0.6, 0.8),
  ding: L(0.1, 1.2, 1.5),
  error: L(0.1, 1, 1.2),
  typing: L(0.3, 2.5, 3),
  glitch: L(0.1, 1.2, 1.5),
  tech: L(0.2, 1.5, 2),
  coin: L(0.1, 1.2, 1.5),
  paper: L(0.15, 1.2, 1.5),
  knock: L(0.05, 1, 1.2),
  foley: L(0.2, 2.5, 3),
  ambience: L(0, 0, 0),
  nature: L(0, 0, 0),
  cartoon: L(0.15, 1.5, 2),
  mech: L(0.2, 1.5, 2),
  bell: L(0.3, 2.5, 3),
  magic: L(0.3, 1.5, 2),
  animal: L(0.3, 2.5, 3)
}

/** 和所在类别默认长度不一样的内置 id（轻的更短、重的更长） */
const ID_LENGTH: Record<string, SfxLength> = {
  swipe: L(0.15, 0.9, 1.2),
  'swipe-text': L(0, 0.6, 0.8),
  'whoosh-soft': L(0.15, 0.9, 1.2),
  whip: L(0.1, 0.8, 1),
  'whoosh-heavy': L(0.4, 2, 2.5),
  flyby: L(0.4, 2, 2.5),
  'light-sweep': L(0.4, 2, 2.5),
  page: L(0.15, 1, 1.3),
  data: L(0.2, 1.2, 1.5),
  stamp: L(0.1, 1, 1.3),
  snap: L(0.05, 0.6, 0.8),
  punch: L(0.1, 0.8, 1),
  thud: L(0.1, 1, 1.3),
  'title-hit': L(0.2, 1.5, 2),
  braam: L(0.6, 3, 4),
  'cinematic-hit': L(0.5, 3, 4),
  boom: L(0.4, 2.5, 3.5),
  'bass-drop': L(0.5, 3, 4),
  'number-roll': L(0.4, 2.5, 3),
  countdown: L(0.4, 3, 4),
  clock: L(0.4, 2.5, 3),
  scroll: L(0.2, 1.5, 2),
  gong: L(1, 4, 5),
  thunder: L(1.5, 6, 8),
  'thunder-close': L(1, 5, 6),
  'thunder-far': L(1.5, 6, 8),
  drip: L(0, 0.8, 1.2),
  splash: L(0.1, 1.2, 1.5)
}

/**
 * 这个音效点该有多长：先看内置 id 有没有单独的，再看类别；都没有返回 null（不挑长度、不剪）。
 * id 可以给空串（只按类别）。
 */
export function sfxLengthOf(id: string, role: SfxRole | null): SfxLength | null {
  const key = id.trim().toLowerCase()
  if (key && Object.hasOwn(ID_LENGTH, key)) return ID_LENGTH[key]
  return role ? ROLE_LENGTH[role] : null
}

/**
 * 内置 / 我的音效的 id（+ 内置分类）→ 用途类别，按顺序：写死的 id 表 → 讲解板 kbb- 池 → id 里的词 → 分类兜底。
 * 返回 null = 外部资产 / 无版权音效渠道里没有对应的类别（会按缺口报出来）。
 */
export function builtinRoleOfId(id: string, category?: string | null): SfxRole | null {
  const key = id.trim().toLowerCase()
  if (requiresSfxVariant(key)) return SPECIFIC_SOUNDS[key].role
  const exact = ID_ROLE.get(key)
  if (exact) return exact
  const board = /^kbb-([a-z]+)-/.exec(key)
  if (board && BOARD_ROLE[board[1]]) return BOARD_ROLE[board[1]]
  for (const [pattern, role] of ID_WORD_RULES) if (pattern.test(key)) return role
  return (category && CATEGORY_ROLE[category]) || null
}
