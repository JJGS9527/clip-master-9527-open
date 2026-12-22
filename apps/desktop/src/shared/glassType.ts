/**
 * 玻璃球（make_glass_scene）的目录 + 时间规划（纯数据 + 纯函数，工具层、预览样片脚本、自检共用；Node 22.18+ 能直接 import）。
 *
 * 画面由三维片头引擎画：resources/mg/kit/intro3d.js 的 glass 这一组（intro3d-glass*.js，three.js）。
 * 球全是实心玻璃，折射是逐像素算的真光路（球透镜：后面的东西在球里倒过来、缩小；三种波长各算一遍、边上一点色散；表面按菲涅尔反射）。
 * 场景没有墙：黑背景 + 一盏聚光灯；地面可选（只有光池是亮的，往外自然黑掉）；看不见的灯箱只在玻璃里反射出来，勾出球的轮廓。
 * 球上可以带素材：一个永远正对镜头的圆形羽化遮罩（mask），或者一堆球拼成一整幅（mosaic），或者每颗球折射它自己身后一整张（local，倒着）。
 * 素材不当背景用：要么是中间抠出来的人，要么是正对镜头的一段（front），要么在球上。
 *
 * 六组：
 * - ring 环绕人像（空场景）：人站在中间，玻璃环 / 星环 / 大小环 / 随机环绕 / 原子轨道 / 螺旋 / 背后光圈绕着人转，全身像时球只在头和脚之间；
 * - field 平面光珠：玻璃球摆在一个平面上（地面 / 悬空平面 / 竖直面 / 方阵 / 波浪 / 半球穹顶），每颗球上一个正对镜头的圆形素材；穹顶中间正对镜头放一段（一对一 / 一对多）；
 * - stage 地面星环：有地面，人周围是星环 / 银色细杆 / 细丝吊着（腰部上下）/ 放在地上的玻璃球；
 * - pack 隐形容器：球装在看不见的方盒 / 球形 / 立柱 / 长方块里（有地面时一颗颗堆起来）；
 * - walk 侧面行走：侧面的人往前走、镜头跟着走，两侧的玻璃球不动（画面上往左滑过去）；
 * - fly 穿越转场：镜头穿过一片 / 一圈圈玻璃球，推到最后那段素材上整屏。
 *
 * 一段由「开场（球进场）→ 主体 → 结尾」组成。finale:"hold" 停在玻璃球画面上；"through" 镜头穿过玻璃球推到正对镜头那段素材上整屏；
 * "into" 镜头推进一颗球、它上面的素材盖满整屏（两种都是最后几帧是素材原样，接下一段不跳）。
 */

export type GlassCfg = Record<string, string | number | boolean>
export type GlassGroup = 'ring' | 'field' | 'stage' | 'pack' | 'walk' | 'fly'
export type GlassStyle = {
  key: string
  group: GlassGroup
  groupName: string
  name: string
  desc: string
  cfg: GlassCfg
}

export const GLASS_GROUPS: ReadonlyArray<{ key: GlassGroup; name: string; desc: string; media: string }> = [
  {
    key: 'ring',
    name: '环绕人像',
    desc: '空场景（没有地面和墙），聚光灯照着中间抠出来的人，玻璃环 / 星环 / 大小环 / 随机环绕 / 原子轨道 / 螺旋 / 背后光圈绕着人转；转到前面的球把人折射成倒影；全身像时球只在头和脚之间',
    media: 'person 一个人（没抠过的程序自己抠）；带画面的几种再给球上的素材'
  },
  {
    key: 'field',
    name: '平面光珠',
    desc: '玻璃球摆在一个平面上（地面 / 悬空平面 / 竖直面 / 方阵 / 波浪 / 半球穹顶），每颗球上一个正对镜头的圆形羽化素材；穹顶的中间正对镜头放一段素材，球上放另一段（一对一）或好几段（一对多）',
    media: '球上的素材 1 段（多画面 2–6 段）；穹顶类第一段是正对镜头那段，后面是球上的'
  },
  {
    key: 'stage',
    name: '地面星环',
    desc: '有地面（只有光池亮），人周围是悬空的星环、银色细杆上的一圈、细丝吊在腰部上下的、或者放在地上的玻璃球；球可以带素材',
    media: 'person 一个人；带画面的几种再给球上的素材'
  },
  {
    key: 'pack',
    name: '隐形容器',
    desc: '玻璃球装在看不见的方盒 / 球形 / 立柱 / 长方块里（容器不画出来），有地面时一颗颗堆起来；球上可以带素材、拼成一整幅',
    media: '纯玻璃的不用素材；带画面的给 1 段；双柱夹人要 person'
  },
  {
    key: 'walk',
    name: '侧面行走',
    desc: '侧面的人往前走、镜头跟着侧面走，两侧（前景和后面）的玻璃球不动，画面上一颗颗往左滑过去；细杆 / 悬空 / 吊着 / 放在地上，球可以带素材',
    media: 'person 一个侧面走路的人（视频最好；图片会加一点走路的起伏）'
  },
  {
    key: 'fly',
    name: '穿越转场',
    desc: '镜头往前穿过一片 / 一圈圈玻璃球，最后推到正对镜头的那段素材上整屏（当转场用）',
    media: '1 段最后推进去的素材；带画面的再给球上的素材'
  }
]

// ── 选项表 ──────────────────────────────────────────────────────────

export const GLASS_TONES: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'grey', name: '中灰地面 + 暖白光（默认）' },
  { key: 'warm', name: '暖色光' },
  { key: 'cool', name: '冷色光' },
  { key: 'ink', name: '黑地面' }
]
export const GLASS_TINTS: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'clear', name: '无色透明（默认）' },
  { key: 'aqua', name: '淡青（厚玻璃那种）' },
  { key: 'amber', name: '琥珀' },
  { key: 'rose', name: '玫瑰粉' },
  { key: 'smoke', name: '烟灰' }
]

const NAMES: Record<GlassGroup, string> = { ring: '环绕人像', field: '平面光珠', stage: '地面星环', pack: '隐形容器', walk: '侧面行走', fly: '穿越转场' }
const mk = (group: GlassGroup) => (key: string, name: string, desc: string, cfg: GlassCfg): GlassStyle => ({ key, group, groupName: NAMES[group], name, desc, cfg })
const rg = mk('ring')
const fd = mk('field')
const sg = mk('stage')
const pk = mk('pack')
const wk = mk('walk')
const fl = mk('fly')
const P = { seq: 'ring', mid: 'person' } as const

/**
 * 全部风格。cfg：seq 动作（ring 环绕 / field 平面光珠 / pack 容器 / walk 行走 / fly 穿越），ring 环的样子，field 平面的样子，pack 容器形状，
 * mount 球怎么放（none 悬空 / rod 银色细杆 / hang 细丝吊着 / floor 放在地上），balls 球上的素材（none / one 同一段 / multi 每颗一段 / mosaic 拼成一整幅 /
 * eyes 只取眼睛那块 / local 每颗折射自己身后一整张），front 正对镜头放一段素材，floor 地面（on / off），tilt 镜头（level 完全正对 / high 小角度俯拍 / low 小角度仰拍），
 * cam 镜头动作（still / push 慢推 / pull 慢拉 / drift 左右漂 / arc 小幅环绕），enter 进场（pop 弹出 / gather 从外面旋进来 / rise 从下面升上来 / drop 掉下来），
 * spin 转速，sizes 球大小（same 一样 / mix 大小不一），rows 行走时球在哪（both 两侧 / near 只在前景 / star 随身星环），finale 结尾（hold / through / into）。
 */
export const GLASS_STYLES: ReadonlyArray<GlassStyle> = [
  // ── 环绕人像（空场景，15）──
  rg('gl-ring', '玻璃环', '黑色空场景里聚光灯照着中间的人，一圈一样大的玻璃球斜着绕着人慢慢转，转到前面的那几颗把人折射成倒影', { ...P, ring: 'single', enter: 'pop', cam: 'still', balls: 'none', finale: 'hold' }),
  rg('gl-star', '星环', '几十颗大大小小的小玻璃球组成一条像土星环那样的星环，斜着套在人的腰间转，镜头慢慢推近', { ...P, ring: 'star', enter: 'pop', cam: 'push', balls: 'none', finale: 'hold' }),
  rg('gl-rings', '大小环', '一大一小两圈玻璃球，小圈在胸口、大圈在腰下，反着方向转', { ...P, ring: 'dual', enter: 'pop', cam: 'still', balls: 'none', finale: 'hold' }),
  rg('gl-orbit', '随机环绕', '大小不一的玻璃球散在人的中部一圈（高高低低、远远近近），从外面旋进来以后一起绕着人转', { ...P, ring: 'random', enter: 'gather', cam: 'drift', balls: 'none', finale: 'hold' }),
  rg('gl-star-roll', '斜星环', '星环往一边歪着套在人身上转，像一条倾斜的轨道', { ...P, ring: 'roll', enter: 'pop', cam: 'still', balls: 'none', finale: 'hold' }),
  rg('gl-atom', '原子轨道', '两圈玻璃球往两边斜着交叉，一里一外、反着转，像原子的电子轨道', { ...P, ring: 'atom', enter: 'pop', cam: 'arc', balls: 'none', finale: 'hold' }),
  rg('gl-helix', '螺旋环绕', '玻璃球排成一条螺旋从腰绕到胸口，一边转一边从下面升上来', { ...P, ring: 'helix', enter: 'rise', cam: 'still', balls: 'none', finale: 'hold' }),
  rg('gl-halo', '背后光圈', '人身后一圈竖着的玻璃球（像光圈），在画面平面里慢慢转', { ...P, ring: 'halo', enter: 'pop', cam: 'push', balls: 'none', finale: 'hold' }),
  rg('gl-star-high', '俯拍星环', '镜头小角度俯拍，星环看起来是一个更开的椭圆，从外面旋进来', { ...P, ring: 'star', enter: 'gather', tilt: 'high', cam: 'still', balls: 'none', finale: 'hold' }),
  rg('gl-ring-low', '仰拍玻璃环', '镜头小角度仰拍，一圈玻璃球从下面升上来套在人身上', { ...P, ring: 'single', enter: 'rise', tilt: 'low', cam: 'still', balls: 'none', finale: 'hold' }),
  rg('gl-gather', '星环聚拢', '星环从画面外面快速旋进来、收拢到人身上，再慢下来绕着转', { ...P, ring: 'star', enter: 'gather', spin: 'fast', cam: 'push', balls: 'none', finale: 'hold' }),
  rg('gl-star-media', '画面星环', '星环里的每颗球上都有一个正对镜头的圆形画面（同一段素材）', { ...P, ring: 'star', enter: 'pop', cam: 'still', balls: 'one', finale: 'hold' }),
  rg('gl-ring-media', '多画面环', '一圈玻璃球，每颗球上一段不一样的画面，绕着人转', { ...P, ring: 'single', enter: 'pop', cam: 'still', balls: 'multi', finale: 'hold' }),
  rg('gl-ring-eyes', '眼睛星环', '星环里每颗球上都是一只眼睛，绕着人转，像被很多只眼睛围着看', { ...P, ring: 'star', enter: 'gather', cam: 'still', balls: 'eyes', zoom: 0.6, finale: 'hold' }),
  rg('gl-rings-media', '大小画面环', '大小两圈玻璃球反着转，每颗球上一段画面', { ...P, ring: 'dual', enter: 'pop', cam: 'drift', balls: 'multi', finale: 'hold' }),

  // ── 平面光珠（16）──
  fd('gl-dots', '满地光珠', '一样大的玻璃球随意散在地面上（聚光灯只照亮中间），每颗球上一个正对镜头的圆形画面', { seq: 'field', field: 'floor', floor: 'on', sizes: 'same', balls: 'one', enter: 'pop', cam: 'push', finale: 'hold' }),
  fd('gl-dots-mix', '大小光珠', '大大小小的玻璃球散在地面上，每颗球上一个正对镜头的圆形画面', { seq: 'field', field: 'floor', floor: 'on', sizes: 'mix', balls: 'one', enter: 'drop', cam: 'still', finale: 'hold' }),
  fd('gl-dots-grid', '光珠方阵', '玻璃球在地面上排成整齐的方阵，一颗颗弹出来，每颗一个圆形画面', { seq: 'field', field: 'grid', floor: 'on', balls: 'one', enter: 'pop', cam: 'push', finale: 'hold' }),
  fd('gl-dots-float', '悬浮光珠', '没有地面，大大小小的玻璃球浮在一个看不见的水平面上，每颗一个圆形画面', { seq: 'field', field: 'float', sizes: 'mix', balls: 'one', enter: 'pop', cam: 'drift', finale: 'hold' }),
  fd('gl-dots-wave', '光珠波浪', '浮在半空的一片玻璃球像水面一样一波波起伏，每颗一个圆形画面', { seq: 'field', field: 'wave', sizes: 'same', balls: 'one', enter: 'pop', cam: 'still', finale: 'hold' }),
  fd('gl-dots-wall', '光珠平面', '大小不一的玻璃球排在一个正对镜头的竖直面上（互不重叠），每颗一个圆形画面', { seq: 'field', field: 'wall', sizes: 'mix', balls: 'one', enter: 'pop', cam: 'push', finale: 'hold' }),
  fd('gl-dots-mosaic', '光珠拼图', '一面大小不一的玻璃球，每颗球上是同一幅画面在那个位置的一块，合起来拼成一整幅', { seq: 'field', field: 'wall', sizes: 'mix', balls: 'mosaic', enter: 'pop', cam: 'push', finale: 'hold' }),
  fd('gl-dots-multi', '多画面光珠', '大大小小的玻璃球散在地面上，每颗球上一段不一样的画面', { seq: 'field', field: 'floor', floor: 'on', sizes: 'mix', balls: 'multi', enter: 'pop', cam: 'push', finale: 'hold' }),
  fd('gl-dots-into', '推进一颗', '地面上的玻璃球各放一段画面，最后镜头推进前排中间那一颗，它的画面盖满整屏（转场）', { seq: 'field', field: 'floor', floor: 'on', sizes: 'mix', balls: 'multi', enter: 'pop', cam: 'still', finale: 'into' }),
  fd('gl-dots-eyes', '满地眼睛', '大大小小的玻璃球散在地面上，每颗球上一只眼睛', { seq: 'field', field: 'floor', floor: 'on', sizes: 'mix', balls: 'eyes', zoom: 0.6, enter: 'drop', cam: 'still', finale: 'hold' }),
  fd('gl-wall-eyes', '复眼平面', '一面整齐的玻璃球（像昆虫复眼），每颗球上一只眼睛', { seq: 'field', field: 'wall', sizes: 'same', balls: 'eyes', zoom: 0.6, enter: 'pop', cam: 'push', finale: 'hold' }),
  fd('gl-dots-refract', '千眼折射', '一面大小不一的玻璃球，每颗球真折射出它身后的一整张画面（倒着的），一堆倒过来的小画面', { seq: 'field', field: 'wall', sizes: 'mix', balls: 'local', zoom: 0.75, enter: 'pop', cam: 'push', finale: 'hold' }),
  fd('gl-dome', '半球一对一', '中间正对镜头放一段素材，周围的玻璃球排成一个小于半球的穹顶，每颗球上放另一段素材', { seq: 'field', field: 'dome', front: true, sizes: 'same', balls: 'one', enter: 'pop', cam: 'push', finale: 'hold' }),
  fd('gl-dome-multi', '半球一对多', '中间正对镜头一段素材，穹顶上的每颗球各放一段不一样的素材，穹顶慢慢转', { seq: 'field', field: 'dome', front: true, sizes: 'mix', balls: 'multi', enter: 'pop', cam: 'still', finale: 'hold' }),
  fd('gl-dome-mosaic', '穹顶拼图', '中间正对镜头一段素材，穹顶的球合起来拼出另一段素材', { seq: 'field', field: 'dome', front: true, sizes: 'mix', balls: 'mosaic', enter: 'pop', cam: 'still', finale: 'hold' }),
  fd('gl-dome-through', '穹顶穿越', '穹顶的球带着画面散开在四周，镜头往前穿过去，推到中间那段素材上整屏（转场）', { seq: 'field', field: 'dome', front: true, sizes: 'mix', balls: 'one', enter: 'pop', cam: 'still', finale: 'through' }),

  // ── 地面星环（11）──
  sg('gl-floor-star', '地面星环', '有地面（只有光池亮），星环悬在人的腰间转，地上是球的影子和玻璃聚出来的亮斑', { ...P, floor: 'on', ring: 'star', enter: 'pop', cam: 'push', balls: 'none', finale: 'hold' }),
  sg('gl-floor-star-media', '地面画面环', '有地面，悬空的星环里每颗球上一个圆形画面', { ...P, floor: 'on', ring: 'star', enter: 'pop', cam: 'still', balls: 'one', finale: 'hold' }),
  sg('gl-stand-ring', '立杆环', '人周围一圈高高低低的银色细杆，玻璃球托在杆顶，镜头小角度俯拍、小幅环绕', { ...P, floor: 'on', ring: 'stand', mount: 'rod', tilt: 'high', enter: 'pop', cam: 'arc', balls: 'none', finale: 'hold' }),
  sg('gl-stand-spin', '旋转立杆', '一圈银色细杆上的玻璃球像转盘一样绕着人慢慢转', { ...P, floor: 'on', ring: 'standspin', mount: 'rod', tilt: 'high', enter: 'pop', cam: 'still', balls: 'none', finale: 'hold' }),
  sg('gl-stand-media', '立杆画面环', '一圈细杆上的玻璃球，每颗一段不一样的画面', { ...P, floor: 'on', ring: 'stand', mount: 'rod', tilt: 'high', enter: 'pop', cam: 'arc', balls: 'multi', finale: 'hold' }),
  sg('gl-hang', '悬吊玻璃球', '玻璃球用银色细丝从上面吊下来，挂在人腰部上下一圈，轻轻转', { ...P, floor: 'on', ring: 'hang', mount: 'hang', enter: 'rise', cam: 'still', balls: 'none', finale: 'hold' }),
  sg('gl-hang-media', '悬吊画面', '细丝吊着的玻璃球，每颗球上一个圆形画面', { ...P, floor: 'on', ring: 'hang', mount: 'hang', enter: 'pop', cam: 'drift', balls: 'one', finale: 'hold' }),
  sg('gl-hang-dark', '悬吊无地', '没有地面，细丝吊着的玻璃球在黑暗里绕着人转', { ...P, ring: 'hang', mount: 'hang', enter: 'rise', cam: 'push', balls: 'none', finale: 'hold' }),
  sg('gl-floor-ring', '落地环', '玻璃球一颗颗掉到地上停成一圈（半身像时在人身后的地上，全身像时围在脚边），镜头小角度俯拍', { ...P, floor: 'on', ring: 'floor', mount: 'floor', tilt: 'high', enter: 'drop', cam: 'still', balls: 'none', finale: 'hold' }),
  sg('gl-float-low', '贴地悬浮', '一带小玻璃球贴着地面低低地浮在人的下半身周围转', { ...P, floor: 'on', ring: 'low', enter: 'gather', cam: 'still', balls: 'none', finale: 'hold' }),
  sg('gl-floor-orbit', '地面随机环绕', '有地面，大小不一的玻璃球高高低低地绕着人转，地上的影子跟着走', { ...P, floor: 'on', ring: 'random', enter: 'gather', cam: 'drift', balls: 'none', finale: 'hold' }),

  // ── 隐形容器（10）──
  pk('gl-box', '方形堆', '一堆一样大的玻璃球堆成一个方块（看不见的方盒），放在地上', { seq: 'pack', pack: 'box', floor: 'on', sizes: 'same', tilt: 'high', enter: 'pop', cam: 'arc', balls: 'none', finale: 'hold' }),
  pk('gl-box-float', '悬空方块', '大大小小的玻璃球聚成一个悬在空中的方块，镜头小幅环绕', { seq: 'pack', pack: 'box', sizes: 'mix', enter: 'pop', cam: 'arc', balls: 'none', finale: 'hold' }),
  pk('gl-box-mosaic', '画面方块', '地上一个玻璃球堆成的方块，每颗球上是同一幅画面的一块，合起来是一整幅', { seq: 'pack', pack: 'box', floor: 'on', sizes: 'same', enter: 'pop', cam: 'push', balls: 'mosaic', finale: 'hold' }),
  pk('gl-box-fill', '倒满方块', '玻璃球一颗颗掉进看不见的方盒里，从下往上堆满', { seq: 'pack', pack: 'box', floor: 'on', sizes: 'same', tilt: 'high', enter: 'drop', cam: 'still', balls: 'none', finale: 'hold' }),
  pk('gl-sphere', '球形聚落', '大大小小的玻璃球聚成一个大球浮在空中，慢慢转', { seq: 'pack', pack: 'sphere', sizes: 'mix', enter: 'pop', cam: 'still', balls: 'none', finale: 'hold' }),
  pk('gl-sphere-media', '画面球', '玻璃球聚成的大球，每颗小球上一个圆形画面，慢慢转', { seq: 'pack', pack: 'sphere', sizes: 'mix', enter: 'pop', cam: 'push', balls: 'one', finale: 'hold' }),
  pk('gl-pillar', '立柱', '玻璃球在地上堆成一根圆立柱（看不见的圆筒）', { seq: 'pack', pack: 'column', floor: 'on', sizes: 'same', enter: 'pop', cam: 'arc', balls: 'none', finale: 'hold' }),
  pk('gl-pillars', '立柱阵', '地上几根高低不一的玻璃球立柱，像一排城市天际线', { seq: 'pack', pack: 'columns', floor: 'on', sizes: 'mix', enter: 'drop', cam: 'drift', balls: 'none', finale: 'hold' }),
  pk('gl-twin', '双柱夹人', '人站在中间，两边各一根玻璃球堆成的立柱', { seq: 'pack', pack: 'twin', mid: 'person', floor: 'on', sizes: 'mix', enter: 'pop', cam: 'push', balls: 'none', finale: 'hold' }),
  pk('gl-slab', '画面长方块', '没有地面，一块悬空的玻璃球长方块，合起来拼出一整幅画面', { seq: 'pack', pack: 'slab', sizes: 'mix', enter: 'pop', cam: 'push', balls: 'mosaic', finale: 'hold' }),

  // ── 侧面行走（9）──
  wk('gl-walk', '两侧立杆', '侧面的人往前走、镜头跟着走，前景和后面两侧是银色细杆上的玻璃球，一颗颗往左滑过去', { seq: 'walk', mid: 'person', rows: 'both', mount: 'rod', floor: 'on', cam: 'still', balls: 'none', finale: 'hold' }),
  wk('gl-walk-float', '两侧悬浮', '没有地面，人往前走，两侧悬在半空的大小玻璃球滑过去', { seq: 'walk', mid: 'person', rows: 'both', mount: 'none', cam: 'still', balls: 'none', finale: 'hold' }),
  wk('gl-walk-hang', '两侧悬吊', '两侧的玻璃球用细丝吊在腰部上下，人从中间走过去', { seq: 'walk', mid: 'person', rows: 'both', mount: 'hang', floor: 'on', cam: 'still', balls: 'none', finale: 'hold' }),
  wk('gl-walk-floor', '落地两侧', '两侧的玻璃球放在地上，人走过去，镜头小角度俯拍', { seq: 'walk', mid: 'person', rows: 'both', mount: 'floor', floor: 'on', tilt: 'high', cam: 'still', balls: 'none', finale: 'hold' }),
  wk('gl-walk-media', '画面两侧', '两侧悬空的玻璃球上各有一段画面，人走过去，一路滑过去', { seq: 'walk', mid: 'person', rows: 'both', mount: 'none', cam: 'still', balls: 'multi', finale: 'hold' }),
  wk('gl-walk-dense', '珠林行走', '两侧密密的大小玻璃球（前中后三层），人在中间穿过去', { seq: 'walk', mid: 'person', rows: 'both', mount: 'none', density: 'many', sizes: 'mix', cam: 'still', balls: 'none', finale: 'hold' }),
  wk('gl-walk-low', '仰拍行走', '镜头小角度仰拍，两侧细杆上的玻璃球滑过去', { seq: 'walk', mid: 'person', rows: 'both', mount: 'rod', floor: 'on', tilt: 'low', cam: 'still', balls: 'none', finale: 'hold' }),
  wk('gl-walk-near', '前景掠过', '只有前景一排大玻璃球从镜头前滑过，把走路的人一次次折射过去', { seq: 'walk', mid: 'person', rows: 'near', mount: 'none', cam: 'still', balls: 'none', finale: 'hold' }),
  wk('gl-walk-star', '随身星环', '一圈星环跟着人一起走（一直绕着转），后面一排玻璃球滑过去', { seq: 'walk', mid: 'person', rows: 'star', mount: 'none', cam: 'still', balls: 'none', finale: 'hold' }),

  // ── 穿越转场（3）──
  fl('gl-fly', '穿越珠林', '镜头往前穿过一大片大大小小的玻璃球，最后推到正对镜头的素材上整屏', { seq: 'fly', tunnel: 'cloud', front: true, balls: 'none', finale: 'through' }),
  fl('gl-fly-media', '穿越画面珠', '镜头穿过一片带画面的玻璃球（每颗一段），推到最后那段素材上整屏', { seq: 'fly', tunnel: 'cloud', front: true, balls: 'multi', finale: 'through' }),
  fl('gl-fly-rings', '珠环隧道', '一圈圈玻璃球排成隧道，镜头从圈中间穿过去，推到尽头的素材上整屏', { seq: 'fly', tunnel: 'rings', front: true, balls: 'none', finale: 'through' })
]

export const GLASS_STYLE_KEYS: ReadonlyArray<string> = GLASS_STYLES.map((s) => s.key)

// ── 名字解析 ────────────────────────────────────────────────────────────

const norm = (v: unknown): string => (typeof v === 'string' ? v.trim().toLowerCase().replace(/[\s_·・.]+/g, '') : '')

const STYLE_ALIASES: Record<string, string> = {
  玻璃球: 'gl-star', 玻璃: 'gl-star', glass: 'gl-star', 环绕: 'gl-ring', 玻璃环: 'gl-ring', 星环: 'gl-star', 土星环: 'gl-star', 大小环: 'gl-rings', 双环: 'gl-rings',
  随机: 'gl-orbit', 斜环: 'gl-star-roll', 原子: 'gl-atom', 螺旋: 'gl-helix', 光圈: 'gl-halo', 光环: 'gl-halo', 俯拍: 'gl-star-high', 仰拍: 'gl-ring-low', 聚拢: 'gl-gather',
  遮罩: 'gl-dots', 光珠: 'gl-dots', 满地: 'gl-dots', 方阵: 'gl-dots-grid', 悬浮: 'gl-dots-float', 波浪: 'gl-dots-wave', 平面: 'gl-dots-wall', 拼图: 'gl-dots-mosaic',
  多画面: 'gl-dots-multi', 推进: 'gl-dots-into', 眼睛: 'gl-dots-eyes', 很多眼睛: 'gl-dots-eyes', 千眼: 'gl-dots-refract', 复眼: 'gl-wall-eyes', 折射: 'gl-dots-refract',
  半球: 'gl-dome', 穹顶: 'gl-dome', 一对一: 'gl-dome', 一对多: 'gl-dome-multi',
  地面: 'gl-floor-star', 立杆: 'gl-stand-ring', 支架: 'gl-stand-ring', 转盘: 'gl-stand-spin', 悬吊: 'gl-hang', 吊着: 'gl-hang', 落地: 'gl-floor-ring',
  容器: 'gl-box', 方块: 'gl-box', 方盒: 'gl-box', 球形: 'gl-sphere', 立柱: 'gl-pillar', 柱子: 'gl-pillar', 天际线: 'gl-pillars', 长方块: 'gl-slab',
  行走: 'gl-walk', 走路: 'gl-walk', 侧面: 'gl-walk', 珠林: 'gl-walk-dense',
  穿越: 'gl-fly', 转场: 'gl-fly', 隧道: 'gl-fly-rings'
}

/** 风格：key（gl-star）、中文名（星环）、别名（玻璃球 / 穹顶 / 千眼 / 立柱…）都认 */
export function resolveGlassStyle(v: unknown): GlassStyle | null {
  const s = norm(v)
  if (!s) return null
  const byKey = GLASS_STYLES.find((x) => norm(x.key) === s) ?? GLASS_STYLES.find((x) => norm(x.name) === s)
  if (byKey) return byKey
  const alias = STYLE_ALIASES[s]
  if (alias) return GLASS_STYLES.find((x) => x.key === alias) ?? null
  return GLASS_STYLES.find((x) => norm(x.name).includes(s) || (s.length >= 2 && s.includes(norm(x.name)))) ?? null
}

/** 用户能单独换的参数（全部风格都收；用不上的引擎自己忽略） */
export const GLASS_OPTION_KEYS: Record<string, { values: ReadonlyArray<string>; desc: string }> = {
  tone: { values: GLASS_TONES.map((x) => x.key), desc: '地面和灯光颜色' },
  tint: { values: GLASS_TINTS.map((x) => x.key), desc: '玻璃颜色' },
  floor: { values: ['on', 'off'], desc: '有没有地面（只有聚光灯照到的那一圈亮）' },
  tilt: { values: ['level', 'high', 'low'], desc: '镜头：完全正对 / 小角度俯拍 / 小角度仰拍' },
  cam: { values: ['still', 'push', 'pull', 'drift', 'arc'], desc: '镜头动作：不动 / 慢推 / 慢拉 / 左右漂 / 小幅环绕' },
  balls: { values: ['none', 'one', 'multi', 'mosaic', 'eyes', 'local'], desc: '球上的素材：不要 / 每颗同一段 / 每颗一段 / 拼成一整幅 / 只取眼睛那块 / 每颗折射自己身后一整张（倒着）' },
  mount: { values: ['none', 'rod', 'hang', 'floor'], desc: '球怎么放：悬空 / 银色细杆 / 细丝吊着 / 放在地上（细杆和放在地上要有地面）' },
  sizes: { values: ['same', 'mix'], desc: '球的大小：一样 / 大小不一' },
  spin: { values: ['slow', 'mid', 'fast'], desc: '转速' },
  enter: { values: ['pop', 'gather', 'rise', 'drop', 'none'], desc: '进场：弹出 / 从外面旋进来 / 从下面升上来 / 掉下来 / 一开始就在' },
  density: { values: ['few', 'mid', 'many'], desc: '球的多少' },
  body: { values: ['auto', 'full', 'half'], desc: '人是全身还是半身（全身：球只在头和脚之间、有地面时站在地上）；auto 按抠像轮廓猜' },
  pace: { values: ['slow', 'mid', 'fast'], desc: '侧面行走的速度' },
  finale: { values: ['hold', 'through', 'into'], desc: '结尾：停住 / 镜头穿过玻璃球推到正对镜头那段素材上整屏 / 推进一颗球、它上面的画面盖满整屏' },
  open: { values: ['fade', 'cut'], desc: '开场：从黑里淡入 / 直接开始（接在别的画面后面用 cut）' }
}

export function mergeGlassOptions(style: GlassStyle, options: unknown): { cfg: GlassCfg; bad: string[] } {
  const cfg: GlassCfg = { ...style.cfg }
  const bad: string[] = []
  if (!options || typeof options !== 'object') return { cfg, bad }
  for (const [k, v] of Object.entries(options as Record<string, unknown>)) {
    const spec = GLASS_OPTION_KEYS[k]
    if (!spec) {
      bad.push(`${k}（没有这个参数）`)
      continue
    }
    const val = typeof v === 'string' ? v.trim() : typeof v === 'boolean' && k === 'floor' ? (v ? 'on' : 'off') : ''
    if (val && spec.values.includes(val)) cfg[k] = val
    else bad.push(`${k}=${String(v)}（可选：${spec.values.join(' / ')}）`)
  }
  return { cfg, bad }
}

// ── 时间规划 ────────────────────────────────────────────────────────────

export type GlassCue = { id: string; at: number; gain: number; why: string; dur?: number }
export type GlassSample = { t: number; label: string }
export type GlassBeat = { at: number; end: number }
export type GlassPlan = {
  family: 'glass'
  total: number
  /** setup 进场 / body 主体 / spread 结尾动作 / finale 结尾（含标题停留）/ tail 定格 */
  beats: Record<string, GlassBeat>
  /** 一轮：主体那一段（at 主体开始、end 进场完、hold 主体结束），media 永远是 0 */
  marks: Array<{ at: number; end: number; hold: number; media: number }>
  title: GlassBeat | null
  cues: GlassCue[]
  samples: GlassSample[]
  notes: string[]
}
export type GlassPlanSpec = {
  style: GlassStyle
  cfg: GlassCfg
  /** 素材个数（不算 person） */
  mediaCount: number
  duration?: number
  title?: string
  sfx?: 'sparse' | 'normal' | 'off'
  sfxGain?: number
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const r3 = (v: number): number => Math.round(v * 1000) / 1000
const r2 = (v: number): number => Math.round(v * 100) / 100

export const GLASS_MIN_SEC = 3
export const GLASS_MAX_SEC = 24
export const GLASS_MAX_MEDIA = 6

const ENTER_SEC: Record<string, number> = { pop: 1.5, gather: 2.0, rise: 1.7, drop: 1.9, none: 0.4 }
/** 每种动作：开场多久、主体多久、结尾多久 */
function seqTiming(cfg: GlassCfg): { setup: number; main: number; finale: number } {
  const seq = String(cfg.seq || 'ring')
  const enter = ENTER_SEC[String(cfg.enter)] ?? 1.5
  const end = cfg.finale === 'hold' || !cfg.finale ? 0.9 : 1.7
  switch (seq) {
    case 'ring':
      return { setup: enter, main: 4.2, finale: end }
    case 'field':
      return { setup: enter + (cfg.front ? 0.4 : 0), main: 3.8, finale: end }
    case 'pack':
      return cfg.enter === 'drop' ? { setup: 0.4, main: 5.2, finale: end } : { setup: enter, main: 3.8, finale: end }
    case 'walk':
      return { setup: 0.5, main: 6.2, finale: end }
    case 'fly':
      return { setup: 0.8, main: 4.6, finale: 1.8 }
    default:
      return { setup: enter, main: 4, finale: end }
  }
}

/** 一种风格一轮（留着给工具层 / 自检用） */
export function glassRounds(_cfg: GlassCfg, _mediaCount: number): number {
  return 1
}

/** 风格要不要人 / 要几段素材（工具层提醒用；cfg 是合并过 options 的） */
export function glassNeeds(style: GlassStyle, cfg: GlassCfg = style.cfg): { person: boolean; personOnly: boolean; front: boolean; balls: boolean; minMedia: number; media: string } {
  const person = cfg.mid === 'person'
  const front = Boolean(cfg.front)
  const balls = Boolean(cfg.balls) && cfg.balls !== 'none'
  const minMedia = front ? 1 : balls ? 1 : 0
  let media = '不用素材'
  if (front && balls) media = cfg.balls === 'multi' ? '第 1 段正对镜头；后面几段放在球上（每颗一段，轮着用）' : '第 1 段正对镜头；第 2 段放在球上（只给 1 段就共用）'
  else if (front) media = '1 段，最后推进去整屏'
  else if (balls) media = cfg.balls === 'multi' ? '球上的素材 2–6 段（每颗一段，轮着用）' : cfg.balls === 'eyes' ? '1 段眼睛特写（越紧越好）' : '球上的素材 1 段'
  return { person, personOnly: person && minMedia === 0, front, balls, minMedia, media }
}

export function planGlass(spec: GlassPlanSpec): GlassPlan {
  const notes: string[] = []
  const cfg = spec.cfg
  const seq = String(cfg.seq || 'ring')
  const T = seqTiming(cfg)
  const M = Math.max(0, Math.round(spec.mediaCount) || 0)
  if (cfg.balls === 'multi' && M > 0 && M < 2 + (cfg.front ? 1 : 0)) notes.push(`「${spec.style.name}」球上每颗一段：只有 ${M} 段，全部球都是同一段`)
  const hasTitle = Boolean(spec.title && spec.title.trim())
  const full = cfg.finale === 'through' || cfg.finale === 'into'
  const tail = full ? 0.12 : 0.3
  const titleHold = hasTitle && full ? 1.1 : 0
  const spreadDur = full ? T.finale : Math.max(0.6, T.finale * 0.7)
  const natural = T.setup + spreadDur + titleHold + tail + T.main
  let s = 1
  const want = Number(spec.duration)
  if (Number.isFinite(want) && want > 0) {
    let w = want
    if (w < GLASS_MIN_SEC || w > GLASS_MAX_SEC) {
      notes.push(`${r2(w)} 秒不合适，按 ${clamp(w, GLASS_MIN_SEC, GLASS_MAX_SEC)} 秒排（${GLASS_MIN_SEC}–${GLASS_MAX_SEC} 秒）`)
      w = clamp(w, GLASS_MIN_SEC, GLASS_MAX_SEC)
    }
    s = (w - tail) / Math.max(0.1, natural - tail)
    if (s < 0.55 || s > 2.5) {
      const s2 = clamp(s, 0.55, 2.5)
      notes.push(`放进 ${r2(w)} 秒${s < 0.55 ? '太挤' : '太松'}，按 ${r2((natural - tail) * s2 + tail)} 秒排`)
      s = s2
    }
  }
  const beats: Record<string, GlassBeat> = {}
  let t = T.setup * s
  beats.setup = { at: 0, end: r3(t) }
  const marks: GlassPlan['marks'] = [{ at: r3(t), end: r3(t + Math.min(0.6, T.main * s * 0.2)), hold: r3(t + T.main * s), media: 0 }]
  t += T.main * s
  beats.body = { at: beats.setup.end, end: r3(t) }
  beats.spread = { at: r3(t), end: r3(t + spreadDur * s) }
  beats.finale = { at: r3(t), end: r3(t + (spreadDur + titleHold) * s) }
  t += (spreadDur + titleHold) * s
  const total = r3(t + tail)
  beats.tail = { at: beats.finale.end, end: total }

  let title: GlassBeat | null = null
  if (hasTitle) {
    const sp = beats.spread
    title = full ? { at: r3(sp.at + (sp.end - sp.at) * 0.62), end: r3(beats.finale.end - 0.12) } : { at: r3(Math.max(beats.setup.end, beats.body.end - 1.6 * s)), end: total }
  }

  // ── 音效（玻璃的清脆声：碰杯、风铃、闪光）──
  const cues: GlassCue[] = []
  const mode = spec.sfx === 'off' ? 'off' : spec.sfx === 'normal' ? 'normal' : 'sparse'
  const base = Number.isFinite(Number(spec.sfxGain)) ? clamp(Number(spec.sfxGain), -30, 6) : -10
  const cue = (id: string, at: number, gain: number, why: string, dur?: number): void => {
    if (mode === 'off' || !(at >= 0) || at > total - 0.02) return
    if (cues.some((c) => Math.abs(c.at - at) < 0.07)) return
    cues.push({ id, at: r3(at), gain: base + gain, why, ...(dur ? { dur: r2(dur) } : {}) })
  }
  const su = beats.setup.end
  const enter = String(cfg.enter || '')
  if (enter === 'pop') for (let i = 0; i < (mode === 'normal' ? 6 : 4); i += 1) cue(i % 2 ? 'glass' : 'pop', 0.15 + (su * 0.8 * i) / 4, -16 - (i % 2) * 2, '球弹出来')
  if (enter === 'gather') cue('whoosh-soft', 0.15, -12, '旋进来', Math.min(1.6, su))
  if (enter === 'rise') cue('whoosh-up', 0.12, -14, '升上来', Math.min(1.4, su))
  if (enter === 'drop') for (let i = 0; i < (mode === 'normal' ? 6 : 4); i += 1) cue('glass', su * (0.3 + i * 0.14) + (seq === 'pack' ? i * 0.6 : 0), -12 - (i % 3), '落下来')
  if (seq === 'walk') cue('whoosh-soft', su, -18, '走过去', 2)
  if (seq === 'fly') cue('whoosh', su + 0.4, -10, '穿过去', 2.4)
  if (full) cue(seq === 'fly' ? 'zoom' : 'whoosh-soft', beats.spread.at + 0.08, -10, '推到素材上')
  if (title) cue('sparkle', title.at, -12, '标题')
  cue('chime', su + 0.2, -22, '玻璃的余音')

  // ── 抽帧点 ──
  const samples: GlassSample[] = []
  const sample = (tt: number, label: string): void => {
    const v = r2(clamp(tt, 0, total - 0.04))
    if (!samples.some((x) => Math.abs(x.t - v) < 0.05)) samples.push({ t: v, label })
  }
  sample(su * 0.45, '进场中')
  sample(su + 0.05, '进场完')
  const m = marks[0]
  for (const f of [0.25, 0.5, 0.75, 0.97]) sample(m.at + (m.hold - m.at) * f, '主体')
  sample(beats.spread.at + (beats.spread.end - beats.spread.at) * 0.5, full ? '结尾（推进去）' : '结尾')
  if (titleHold) sample(beats.finale.end - 0.3, '标题')
  sample(total - 0.06, '最后一帧')
  samples.sort((a, b) => a.t - b.t)
  cues.sort((a, b) => a.at - b.at)
  return { family: 'glass', total, beats, marks, title, cues, samples: samples.slice(0, 12), notes }
}

/** 场景页面：三维片头引擎（ES 模块）的 glass 组，参数在 MG.params.intro（素材在 params.__assets） */
export const GLASS_SCENE_HTML = [
  '<script type="module">',
  "import { mountIntro } from 'kb-mg://lib/mg/kit/intro3d.js'",
  'await mountIntro(MG.params.intro)',
  '</script>',
  ''
].join('\n')
