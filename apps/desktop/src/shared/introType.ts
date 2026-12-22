/**
 * 片头（make_intro_scene）的目录 + 时间规划（纯数据 + 纯函数，工具层、预览样片脚本、自检共用；Node 22.18+ 能直接 import）。
 *
 * 画面由三维引擎画：resources/mg/kit/intro3d.js（three.js，ES 模块，和 MG 渲染进程里画成片的是同一份代码）。
 * 工具层把「风格 → 参数（cfg）」解析好、把时间排好（plan），一起放进 MG.params.intro；引擎只管按 cfg / plan 搭场景、逐帧画。
 *
 * 六组：
 * - camera 取景胶片：老相机机身（真材质：皮纹 / 金属 / 木纹，法线贴图 + 环境反射 + 阴影），一块取景器（内凹边框、向内的阴影、玻璃反光）
 *   + 一条真胶片（齿孔、片边字、片基色）像传送带一样绕着两头的滚轴走（两端弯进机身里）；取景器里放胶片走到片门那一格；
 *   最后镜头推进取景器、画面铺满（接正片）。画的是整台相机。
 * - finder 取景传送带：不画机身 —— 主画面就是相机取景器里看到的画面（整屏或一大块圆角窗 + 取景标记：REC 时码 / 微单参数条 / 手机录像界面 /
 *   电影监视器框线…，每换一张先虚后实对一下焦），一条真胶片像传送带一样绕着两头滚轴转（或平直穿过画面），走到片门亮框那一格就是取景器里那一张；
 *   最后胶片退场、取景器铺满（接正片）。简洁款（fd-frame-*）：取景器就是一块带框的画面区域，胶片在框外（上下 / 左右），二维平面（belt flat）。
 *   各种画幅（16:9 / 9:16 / 1:1 / 4:5 / 4:3 / 21:9）都自适应，竖屏 / 4:5 的左右版式自动换成上下。
 * - puzzle 拼图：真拼图块（凸凹榫头、纸板厚度、背面纸板、桌面阴影），逐块飞来 / 散落归位，镜头跟着移；拼好接缝消失、画面铺满。
 * - cards 扑克牌：真扑克（圆角、四角数字花色、牌背花纹、覆膜反光），扇形展开 → 合上 → 翻一下 → 再展开时牌面中间换成素材（数字还在）。
 * - cuts 快切：真三维 / 着色器转场（闪白、频闪、甩镜、故障、烧片、立方体、翻页、百叶…），越切越快，最后标题砸进来。
 * - walk 地面大字：低模小人（多面体拼的，帽子 / 背包 / 围巾…）在一大片地面上走，标题像印在地上一样（有透视、人影落在字上），
 *   人从字上走过去；字可以一开始就在、一个字一个字印出来、慢慢浮现、跟着人显出来。素材可以不给（结尾 fill 推进字里才用第 1 个）。
 */

export type IntroFamily = 'camera' | 'finder' | 'puzzle' | 'cards' | 'cuts' | 'walk'
export type IntroCfg = Record<string, string | number | boolean>
export type IntroStyle = {
  key: string
  family: IntroFamily
  /** 分组（预览窗口里的小标题） */
  group: string
  name: string
  desc: string
  cfg: IntroCfg
}

export const INTRO_FAMILIES: ReadonlyArray<{ key: IntroFamily; name: string; desc: string; sec: number; media: string }> = [
  {
    key: 'camera',
    name: '取景胶片',
    desc: '老相机机身（画的是整台相机）：一块取景器（内凹边框 + 向内阴影 + 玻璃反光）放当前那张，一条真胶片像传送带一样走（两端弯进机身），最后推进取景器铺满',
    sec: 6.5,
    media: '3–8 个素材最好（图片或视频都行；胶片每格是一张，取景器里放走到片门那一格）'
  },
  {
    key: 'finder',
    name: '取景传送带',
    desc: '不画相机：主画面就是取景器里看到的画面（整屏或一大块圆角窗，REC 时码 / 微单参数 / 手机录像界面 / 监视器框线，每换一张对一下焦），一条真胶片像传送带一样绕着滚轴走，走到片门亮框那一格就是取景器里那张；最后胶片退场、画面铺满。' +
      '简洁款 fd-frame-*：取景器就是一块带框的画面（没有标记），胶片在框外（上下或左右）、二维平面不反光',
    sec: 6.5,
    media: '3–8 个素材最好（图片或视频都行；胶片每格是一张，取景器里放走到片门那一格）'
  },
  {
    key: 'puzzle',
    name: '拼图',
    desc: '真拼图块（凸凹榫头、纸板厚度、桌面阴影）逐块飞来 / 散落归位，镜头跟着移，拼好接缝消失、画面铺满',
    sec: 6,
    media: '一张图拼一整幅（第一个素材）；「一图一块」「接力」类要 3 个以上'
  },
  {
    key: 'cards',
    name: '扑克牌',
    desc: '真扑克牌：扇形展开 → 合上 → 翻一下 → 再展开时牌面中间换成圆角素材（四角数字花色还在），可以抽一张推满画面',
    sec: 6.5,
    media: '3–9 个素材（每张牌一个，不够轮着用）'
  },
  {
    key: 'cuts',
    name: '快切',
    desc: '一组画面越切越快（闪白 / 频闪 / 甩镜 / 故障 / 烧片 / 立方体 / 翻页 / 百叶…），最后标题砸进来',
    sec: 5,
    media: '5–12 个素材（越多越好，不够轮着用）'
  },
  {
    key: 'walk',
    name: '地面大字',
    desc: '低模小人在一大片地面上往前走（斜俯拍、软阴影），标题像印在地上一样大、带透视，人从字上走过去；字可以一开始就在 / 一个字一个字印出来 / 慢慢浮现 / 跟着人显出来',
    sec: 7,
    media: '可以不给（地上印的是标题，一定要有 title）；结尾推进字里铺满（finale:"fill"）用第 1 个素材'
  }
]

// ── 选项表（cfg 里的值；用户也可以用 options 单独换）──────────────────

export const INTRO_SKINS: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'leather-black', name: '黑色荔枝纹皮' },
  { key: 'vulcanite', name: '硫化橡胶细纹（徕卡那种）' },
  { key: 'leather-brown', name: '棕色皮革' },
  { key: 'leather-tan', name: '驼色皮革' },
  { key: 'leather-red', name: '红色皮革' },
  { key: 'leather-green', name: '墨绿皮革' },
  { key: 'leather-navy', name: '藏青皮革' },
  { key: 'leather-pink', name: '粉色皮革' },
  { key: 'lizard', name: '蜥蜴皮纹' },
  { key: 'cracked', name: '老化裂纹旧皮' },
  { key: 'crinkle', name: '黑色皱纹漆' },
  { key: 'aluminum', name: '拉丝铝' },
  { key: 'chrome', name: '镜面铬' },
  { key: 'gunmetal', name: '枪灰金属' },
  { key: 'walnut', name: '胡桃木' },
  { key: 'carbon', name: '碳纤维' },
  { key: 'canvas', name: '军绿帆布' },
  { key: 'white', name: '白色磨砂塑料' },
  { key: 'cream', name: '奶油色复古塑料' }
]
export const INTRO_TRIMS: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'chrome', name: '亮铬' },
  { key: 'black', name: '黑漆' },
  { key: 'brass', name: '黄铜' },
  { key: 'gold', name: '香槟金' },
  { key: 'gunmetal', name: '枪灰' },
  { key: 'rose', name: '玫瑰金' }
]
export const INTRO_VIEWFINDERS: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  { key: 'rangefinder', name: '旁轴亮框', desc: '白色亮框四角 + 中间黄色测距双影块' },
  { key: 'slr', name: '单反裂像对焦屏', desc: '中间裂像圆 + 微棱环，底下一行绿色测光读数' },
  { key: 'digital', name: '数码录像 HUD', desc: 'REC 红点闪 + 走动的时码、电量、ISO、对焦框、三分线' },
  { key: 'cine', name: '电影监视器', desc: '2.39 遮幅框线、中心十字、安全框、片名 + 时码' },
  { key: 'tlr', name: '双反磨砂屏', desc: '方形磨砂屏 + 网格线 + 菲涅尔环' },
  { key: 'super8', name: '超 8 家用', desc: '圆角片门、曝光指针、FILM 指示' },
  { key: 'vintage', name: '老式铜框', desc: '圆角暗角、细十字、灰尘点' },
  { key: 'clean', name: '干净无标记', desc: '只有边框和阴影' }
]
/** 取景传送带的取景标记：多了微单、手机录像两种（整屏取景器用） */
export const INTRO_FINDER_VIEWFINDERS: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  { key: 'digital', name: '数码录像 HUD', desc: 'REC 红点闪 + 走动的时码、电量、ISO、对焦框、三分线' },
  { key: 'mirrorless', name: '微单电子取景器', desc: '顶部 M 档 / 快门 / 光圈 / ISO / 剩余张数，底部曝光标尺，对焦框（合焦变绿）、水平仪' },
  { key: 'phone', name: '手机录像', desc: '顶上红色计时、九宫格、黄色对焦框 + 曝光小太阳、底部 0.5× 1× 2× 变焦档' },
  ...INTRO_VIEWFINDERS.filter((x) => x.key !== 'digital')
]
export const INTRO_FINDER_LAYOUTS: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'full', name: '整屏取景，胶片横在下方（盖在画面上）' },
  { key: 'stack', name: '上下：上面取景框，下面胶片' },
  { key: 'stack-up', name: '上下：胶片在上，取景框在下' },
  { key: 'stack-dual', name: '上下：取景框在中间，上下各一条胶片反向走' },
  { key: 'side', name: '左右：左边取景框，右边竖胶片（竖屏 / 4:5 自动换成上下）' },
  { key: 'side-l', name: '左右：左边竖胶片，右边取景框（竖屏 / 4:5 自动换成上下）' },
  { key: 'side-dual', name: '左右：取景框在中间，左右各一条竖胶片反向走（竖屏 / 4:5 自动换成上下）' },
  { key: 'dual', name: '整屏取景，上下两条胶片反向走（盖在画面上）' },
  { key: 'diag', name: '整屏取景，一条胶片斜着穿过' }
]
/** 取景框（干净款）：画在画面外面的一圈框；auto = 老样子（窗式版式一道细边 + 小圆角） */
export const INTRO_FINDER_FRAMES: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'line', name: '细线框' },
  { key: 'round', name: '圆角细线框' },
  { key: 'thick', name: '宽边框（像相纸白边）' },
  { key: 'double', name: '双线框（一粗一细）' },
  { key: 'corners', name: '只有四个角的取景标' },
  { key: 'none', name: '不要框（只有画面）' },
  { key: 'auto', name: '默认（窗式版式一道细边 + 小圆角）' }
]
export const INTRO_STOCKS: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  { key: 'slide', name: '彩色反转片', desc: '黑片基 + 正片色彩，两边齿孔' },
  { key: 'negative', name: '彩色负片', desc: '橙色片基、画面是反色的（真负片），取景器里是正片' },
  { key: 'bw', name: '黑白片', desc: '黑白正片，片边白字' },
  { key: 'cine35', name: '35mm 电影拷贝', desc: '每格 4 个齿孔 + 一侧光学声轨' },
  { key: 'medium', name: '120 中画幅', desc: '方画幅、没有齿孔、宽片边带格号' },
  { key: 'super8', name: '超 8', desc: '小格、一侧单齿孔' },
  { key: 'sepia', name: '棕褐老片', desc: '棕褐调、划痕灰尘' }
]
export const INTRO_TABLES: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'wood', name: '木桌' },
  { key: 'walnut', name: '深色胡桃木' },
  { key: 'felt', name: '绿色台呢' },
  { key: 'felt-red', name: '酒红台呢' },
  { key: 'cork', name: '软木板' },
  { key: 'mat', name: '切割垫（带网格）' },
  { key: 'linen', name: '亚麻布' },
  { key: 'slate', name: '深灰石板' },
  { key: 'velvet', name: '黑丝绒' },
  { key: 'marble', name: '白大理石' }
]
export const INTRO_CARD_BACKS: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'red', name: '经典红背' },
  { key: 'blue', name: '经典蓝背' },
  { key: 'black-gold', name: '黑金' },
  { key: 'green', name: '墨绿' },
  { key: 'purple', name: '紫罗兰' }
]
export const INTRO_FONTS: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'bold', name: '粗黑（抖音美好体 / 思源黑体）' },
  { key: 'display', name: '海报西文（Anton）+ 粗黑' },
  { key: 'serif', name: '宋体 / 衬线' },
  { key: 'mono', name: '等宽（打字机感）' },
  { key: 'hand', name: '手写（龙藏体）' },
  { key: 'marker', name: '马克笔' }
]
/** 地面大字：地面配色（字是同色系的深色墨，夜色是浅色字） */
export const INTRO_FLOORS: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'peach', name: '杏粉陶土' },
  { key: 'sand', name: '米沙色' },
  { key: 'mint', name: '薄荷绿' },
  { key: 'lilac', name: '雾紫' },
  { key: 'sky', name: '雾蓝' },
  { key: 'concrete', name: '水泥灰' },
  { key: 'terracotta', name: '赤陶' },
  { key: 'snow', name: '雪白' },
  { key: 'night', name: '夜色聚光（深色地面 + 一圈顶光，浅色字）' }
]
/** 地面大字：行人怎么走 */
export const INTRO_CROWDS: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  { key: 'forward', name: '往前走', desc: '几个人各自朝前走（画面里往上），中间那一刻有一个正好踩过字' },
  { key: 'cross', name: '来来往往', desc: '各个方向都有人走' },
  { key: 'crowd', name: '人潮', desc: '镜头拉远，二三十个人双向走' },
  { key: 'parade', name: '排队', desc: '一列人沿着弧线从字上走过去' },
  { key: 'gather', name: '围观', desc: '从四周走过来，停在字的上沿和两边转身看字' },
  { key: 'lone', name: '独行', desc: '一个人：字跟着人显出来（reveal:"wipe"）时他沿着字从左走到右，否则从画面下方往前走、踩过整行字' },
  { key: 'loop', name: '绕圈', desc: '一圈人绕着字走' }
]
/** 地面大字：小人穿什么 */
export const INTRO_FIGURES: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'casual', name: '休闲各色（帽子、背包、托特包）' },
  { key: 'bright', name: '糖果色' },
  { key: 'office', name: '通勤（深色大衣、公文包）' },
  { key: 'winter', name: '冬装（毛线帽、围巾、大衣）' },
  { key: 'mono', name: '石膏白（全身同一种颜色，雕塑感）' }
]
/** 地面大字：字怎么出来 */
export const INTRO_REVEALS: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'static', name: '一开始就印在地上' },
  { key: 'ink', name: '一个字一个字印出来' },
  { key: 'fade', name: '慢慢浮现' },
  { key: 'wipe', name: '从左往右显出来（独行时跟着人走到哪显到哪）' }
]
/** 地面大字：镜头 */
export const INTRO_SHOTS: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'high', name: '斜俯拍（慢慢往前推一点）' },
  { key: 'top', name: '正上方俯视（字不变形）' },
  { key: 'crane', name: '贴地升起（先贴着地面跟着一个人，再升起来俯拍）' },
  { key: 'track', name: '横移跟拍（字从右边移进画面）' },
  { key: 'push', name: '慢推（从远处推近）' }
]

const GROUP_CAMERA = '取景胶片'
const GROUP_FINDER = '取景传送带'
const GROUP_FINDER_CLEAN = '取景传送带 · 简洁'
const GROUP_PUZZLE = '拼图'
const GROUP_CARDS = '扑克牌'
const GROUP_CUTS = '快切'
const GROUP_WALK = '地面大字'

const cam = (key: string, name: string, desc: string, cfg: IntroCfg): IntroStyle => ({ key, family: 'camera', group: GROUP_CAMERA, name, desc, cfg })
const fd = (key: string, name: string, desc: string, cfg: IntroCfg): IntroStyle => ({ key, family: 'finder', group: GROUP_FINDER, name, desc, cfg })
const fdc = (key: string, name: string, desc: string, cfg: IntroCfg): IntroStyle => ({ key, family: 'finder', group: GROUP_FINDER_CLEAN, name, desc, cfg })
/** 简洁款的底子：二维平面胶片（belt flat）、没有取景标记、不对焦、片门一道细框、连续走、淡化换画面 */
const CLEAN: IntroCfg = { layout: 'stack', belt: 'flat', vf: 'clean', frame: 'line', gate: 'line', stock: 'slide', dir: 'rtl', motion: 'run', sw: 'fade', af: 'off', grade: 'none', bg: 'dark', outro: 'fill' }
const pz = (key: string, name: string, desc: string, cfg: IntroCfg): IntroStyle => ({ key, family: 'puzzle', group: GROUP_PUZZLE, name, desc, cfg })
const cd = (key: string, name: string, desc: string, cfg: IntroCfg): IntroStyle => ({ key, family: 'cards', group: GROUP_CARDS, name, desc, cfg })
const ct = (key: string, name: string, desc: string, cfg: IntroCfg): IntroStyle => ({ key, family: 'cuts', group: GROUP_CUTS, name, desc, cfg })
const wk = (key: string, name: string, desc: string, cfg: IntroCfg): IntroStyle => ({ key, family: 'walk', group: GROUP_WALK, name, desc, cfg })

/**
 * 全部风格。camera 的 cfg：layout 取景器在哪（top / bottom / left / right / center-h 上下两条胶片 / center-v 左右两条 / tri 下面两条），
 * dir 胶片往哪走（rtl / ltr / btt / ttb），skin 机身材质，trim 饰条金属，vf 取景器，stock 胶片，motion run 连续 / step 一格一格，
 * sw 取景器换画面的方式（shutter / fade / slide / iris / cut），light 光（warm / cool / studio / night），view 镜头（front / tilt / low / orbit），
 * outro 结尾（dive 推进取景器铺满 / pull 从取景器拉出来看整机），lightbox 胶片背光透亮，blur 走片动态模糊。
 * finder 的 cfg：layout 版式（full / stack / stack-up / stack-dual / side / side-l / side-dual / dual / diag），
 * belt 传送带（roll 两头滚轴转回去 / through 平直穿出画面 / tilt 斜着看 / flat 二维平面），frame 取景框（line / round / thick / double / corners / none / auto），
 * gate 片门（box / line / none），
 * vf 取景标记（INTRO_FINDER_VIEWFINDERS），stock / dir / motion 同 camera，sw 换画面（shutter / flash / iris / slide / fade / cut），af 对焦（on / off），
 * grade 取景画面调色（none / mono / warm / cool / contrast，铺满时回到原片），bg 背景（dark / blur / light，窗式版式才看得到），outro（fill 铺满 / hold 停住）。
 */
export const INTRO_STYLES: ReadonlyArray<IntroStyle> = [
  // ── 取景胶片（34）──
  cam('vf-classic', '经典旁轴', '黑色荔枝纹机身，上取景器下胶片，胶片从右往左走，旁轴亮框，最后推进取景器铺满', { layout: 'top', dir: 'rtl', skin: 'leather-black', trim: 'chrome', vf: 'rangefinder', stock: 'slide', motion: 'run', sw: 'shutter', light: 'warm', view: 'front', outro: 'dive' }),
  cam('vf-leica', '银黑徕卡风', '拉丝铝顶 + 硫化橡胶细纹，黑白胶片一格一格走，快门帘遮一下换画面', { layout: 'top', dir: 'rtl', skin: 'vulcanite', trim: 'chrome', vf: 'rangefinder', stock: 'bw', motion: 'step', sw: 'shutter', light: 'studio', view: 'front', outro: 'dive' }),
  cam('vf-slr', '单反对焦屏', '黑色皱纹漆机身，裂像对焦屏，橙色负片（片上是反色的）', { layout: 'top', dir: 'rtl', skin: 'crinkle', trim: 'black', vf: 'slr', stock: 'negative', motion: 'step', sw: 'shutter', light: 'studio', view: 'front', outro: 'dive' }),
  cam('vf-camcorder', '数码录像机', '碳纤维机身，REC 时码 HUD，35mm 电影拷贝连续走', { layout: 'top', dir: 'rtl', skin: 'carbon', trim: 'gunmetal', vf: 'digital', stock: 'cine35', motion: 'run', sw: 'cut', light: 'cool', view: 'front', outro: 'dive' }),
  cam('vf-cine', '电影摄影机', '枪灰金属机身，电影监视器框线（2.39 遮幅），电影拷贝带声轨', { layout: 'top', dir: 'rtl', skin: 'gunmetal', trim: 'black', vf: 'cine', stock: 'cine35', motion: 'run', sw: 'fade', light: 'night', view: 'front', outro: 'dive' }),
  cam('vf-tlr', '双反中画幅', '棕色皮革 + 黄铜饰条，方形磨砂屏，120 中画幅胶片（没有齿孔）', { layout: 'top', dir: 'rtl', skin: 'leather-brown', trim: 'brass', vf: 'tlr', stock: 'medium', motion: 'step', sw: 'fade', light: 'warm', view: 'front', outro: 'dive' }),
  cam('vf-super8', '超 8 家用机', '奶油色复古机身，超 8 取景器，超 8 胶片单侧齿孔', { layout: 'top', dir: 'rtl', skin: 'cream', trim: 'chrome', vf: 'super8', stock: 'super8', motion: 'run', sw: 'cut', light: 'warm', view: 'front', outro: 'dive' }),
  cam('vf-walnut', '胡桃木古董', '胡桃木机身 + 黄铜，老式铜框取景，棕褐老片', { layout: 'top', dir: 'rtl', skin: 'walnut', trim: 'brass', vf: 'vintage', stock: 'sepia', motion: 'step', sw: 'fade', light: 'warm', view: 'front', outro: 'dive' }),
  cam('vf-left-up', '左取景 · 胶片上行', '左边取景器、右边胶片从下往上走，黑皮机身', { layout: 'left', dir: 'btt', skin: 'leather-black', trim: 'chrome', vf: 'rangefinder', stock: 'slide', motion: 'run', sw: 'slide', light: 'warm', view: 'front', outro: 'dive' }),
  cam('vf-right-up', '右取景 · 胶片上行', '右边取景器、左边胶片从下往上走，拉丝铝机身 + 数码 HUD', { layout: 'right', dir: 'btt', skin: 'aluminum', trim: 'black', vf: 'digital', stock: 'slide', motion: 'run', sw: 'slide', light: 'cool', view: 'front', outro: 'dive' }),
  cam('vf-left-down', '左取景 · 胶片下行', '左边取景器、右边胶片从上往下走，驼色皮革 + 香槟金', { layout: 'left', dir: 'ttb', skin: 'leather-tan', trim: 'gold', vf: 'clean', stock: 'slide', motion: 'step', sw: 'fade', light: 'warm', view: 'front', outro: 'dive' }),
  cam('vf-bottom', '下取景 · 上胶片', '取景器在下、胶片在上从右往左走，红色皮革', { layout: 'bottom', dir: 'rtl', skin: 'leather-red', trim: 'chrome', vf: 'rangefinder', stock: 'slide', motion: 'run', sw: 'shutter', light: 'studio', view: 'front', outro: 'dive' }),
  cam('vf-top-ltr', '胶片左往右', '上取景下胶片，胶片从左往右倒着走（回放感）', { layout: 'top', dir: 'ltr', skin: 'leather-brown', trim: 'chrome', vf: 'vintage', stock: 'sepia', motion: 'run', sw: 'fade', light: 'warm', view: 'front', outro: 'dive' }),
  cam('vf-dual-h', '上下双胶片', '取景器在中间，上下两条胶片反向走', { layout: 'center-h', dir: 'rtl', skin: 'leather-black', trim: 'chrome', vf: 'clean', stock: 'slide', motion: 'run', sw: 'fade', light: 'studio', view: 'front', outro: 'dive' }),
  cam('vf-dual-v', '左右双胶片', '取景器在中间，左右两条胶片一上一下反向走', { layout: 'center-v', dir: 'btt', skin: 'gunmetal', trim: 'black', vf: 'cine', stock: 'cine35', motion: 'run', sw: 'fade', light: 'night', view: 'front', outro: 'dive' }),
  cam('vf-tri', '一窗两轨', '上面取景器，下面两条细胶片（反转片 + 超 8）一左一右反向走', { layout: 'tri', dir: 'rtl', skin: 'leather-navy', trim: 'chrome', vf: 'rangefinder', stock: 'slide', motion: 'run', sw: 'shutter', light: 'cool', view: 'front', outro: 'dive' }),
  cam('vf-lightbox', '看片灯箱', '胶片背后打光、整条透亮（看片台那种），白色机身', { layout: 'top', dir: 'rtl', skin: 'white', trim: 'chrome', vf: 'clean', stock: 'slide', motion: 'run', sw: 'fade', light: 'studio', view: 'front', outro: 'dive', lightbox: true }),
  cam('vf-tilt', '斜侧视角', '镜头斜着看机身（胶片弯进机身看得最清楚），慢慢摆正再推进', { layout: 'top', dir: 'rtl', skin: 'leather-black', trim: 'chrome', vf: 'rangefinder', stock: 'slide', motion: 'run', sw: 'shutter', light: 'warm', view: 'tilt', outro: 'dive' }),
  cam('vf-orbit', '环绕到正面', '镜头从侧面绕到正面，机身厚度、饰条反光都看得到', { layout: 'top', dir: 'rtl', skin: 'leather-brown', trim: 'brass', vf: 'tlr', stock: 'medium', motion: 'step', sw: 'fade', light: 'warm', view: 'orbit', outro: 'dive' }),
  cam('vf-low', '低角度仰拍', '镜头从下往上斜看机身，饰条和转盘的立体感最强', { layout: 'top', dir: 'rtl', skin: 'crinkle', trim: 'chrome', vf: 'slr', stock: 'slide', motion: 'run', sw: 'shutter', light: 'night', view: 'low', outro: 'dive' }),
  cam('vf-pull', '拉出全机', '开场贴着取景器，镜头往后拉出整台机身（结尾停在整机，适合放标题）', { layout: 'top', dir: 'rtl', skin: 'leather-black', trim: 'chrome', vf: 'rangefinder', stock: 'slide', motion: 'run', sw: 'fade', light: 'warm', view: 'front', outro: 'pull' }),
  cam('vf-green', '墨绿黄铜', '墨绿皮革 + 黄铜饰条，暖光', { layout: 'top', dir: 'rtl', skin: 'leather-green', trim: 'brass', vf: 'vintage', stock: 'slide', motion: 'step', sw: 'fade', light: 'warm', view: 'front', outro: 'dive' }),
  cam('vf-navy', '藏青银饰', '藏青皮革 + 亮铬，冷光', { layout: 'bottom', dir: 'ltr', skin: 'leather-navy', trim: 'chrome', vf: 'rangefinder', stock: 'bw', motion: 'step', sw: 'shutter', light: 'cool', view: 'front', outro: 'dive' }),
  cam('vf-tan', '驼色金饰', '驼色皮革 + 香槟金，暖光，干净取景器', { layout: 'top', dir: 'rtl', skin: 'leather-tan', trim: 'gold', vf: 'clean', stock: 'slide', motion: 'run', sw: 'fade', light: 'warm', view: 'front', outro: 'dive' }),
  cam('vf-lizard', '复古蜥蜴皮', '蜥蜴皮纹 + 黄铜，老式取景器，棕褐片', { layout: 'top', dir: 'rtl', skin: 'lizard', trim: 'brass', vf: 'vintage', stock: 'sepia', motion: 'step', sw: 'fade', light: 'warm', view: 'front', outro: 'dive' }),
  cam('vf-crinkle-neg', '皱纹漆负片', '黑色皱纹漆，橙色负片一格格走，快门帘切换', { layout: 'bottom', dir: 'rtl', skin: 'crinkle', trim: 'chrome', vf: 'slr', stock: 'negative', motion: 'step', sw: 'shutter', light: 'studio', view: 'front', outro: 'dive' }),
  cam('vf-chrome', '镜面铬', '整面镜面铬，反射环境光，数码取景', { layout: 'top', dir: 'rtl', skin: 'chrome', trim: 'black', vf: 'digital', stock: 'slide', motion: 'run', sw: 'cut', light: 'studio', view: 'tilt', outro: 'dive' }),
  cam('vf-military', '军绿帆布', '军绿帆布纹 + 枪灰，黑白片，冷光', { layout: 'left', dir: 'btt', skin: 'canvas', trim: 'gunmetal', vf: 'vintage', stock: 'bw', motion: 'step', sw: 'shutter', light: 'cool', view: 'front', outro: 'dive' }),
  cam('vf-white', '白色数码复古', '白色磨砂机身 + 银饰（复古数码风），数码 HUD', { layout: 'top', dir: 'rtl', skin: 'white', trim: 'chrome', vf: 'digital', stock: 'slide', motion: 'run', sw: 'slide', light: 'studio', view: 'front', outro: 'dive' }),
  cam('vf-night', '暗调扫光', '暗场，一束侧光慢慢扫过机身，皮纹和饰条一路反光', { layout: 'top', dir: 'rtl', skin: 'leather-black', trim: 'chrome', vf: 'cine', stock: 'slide', motion: 'run', sw: 'fade', light: 'night', view: 'front', outro: 'dive' }),
  cam('vf-sepia', '老化旧机', '裂纹旧皮 + 黄铜，棕褐片，颗粒灰尘', { layout: 'top', dir: 'rtl', skin: 'cracked', trim: 'brass', vf: 'vintage', stock: 'sepia', motion: 'step', sw: 'fade', light: 'warm', view: 'front', outro: 'dive' }),
  cam('vf-iris', '光圈切换', '取景器里光圈收拢再张开换画面，旁轴亮框', { layout: 'top', dir: 'rtl', skin: 'vulcanite', trim: 'black', vf: 'rangefinder', stock: 'slide', motion: 'step', sw: 'iris', light: 'studio', view: 'front', outro: 'dive' }),
  cam('vf-fast', '高速走片', '胶片飞快地走（带动态模糊），取景器跟着快切', { layout: 'top', dir: 'rtl', skin: 'leather-red', trim: 'black', vf: 'digital', stock: 'cine35', motion: 'run', sw: 'cut', light: 'studio', view: 'front', outro: 'dive', blur: true, speed: 2 }),
  cam('vf-pink', '粉色玫瑰金', '粉色皮革 + 玫瑰金，干净取景器，柔光', { layout: 'top', dir: 'rtl', skin: 'leather-pink', trim: 'rose', vf: 'clean', stock: 'slide', motion: 'run', sw: 'fade', light: 'warm', view: 'front', outro: 'dive' }),

  // ── 取景传送带（18）：主画面是取景器里看到的画面 + 传送带胶片，不画机身 ──
  fd('fd-classic', '取景器传送带', '整屏就是取景器画面（REC 时码、对焦框、三分线），下方一条胶片像传送带一样绕着两头滚轴走，走到亮框那格就换成取景器里的画面，最后胶片退场、画面铺满', { layout: 'full', belt: 'roll', vf: 'digital', stock: 'slide', dir: 'rtl', motion: 'step', sw: 'shutter', af: 'on', grade: 'none', bg: 'dark', outro: 'fill' }),
  fd('fd-mirrorless', '微单取景', '微单电子取景器：顶部快门 / 光圈 / ISO、底部曝光标尺，每换一张先虚后实、对焦框合焦变绿；下方传送带胶片一格一格过片', { layout: 'full', belt: 'roll', vf: 'mirrorless', stock: 'slide', dir: 'rtl', motion: 'step', sw: 'shutter', af: 'on', grade: 'none', bg: 'dark', outro: 'fill' }),
  fd('fd-phone', '手机录像取景', '手机录像界面：顶上红色计时、黄色对焦框和曝光小太阳、底部 0.5× 1× 2×；下方胶片平直穿过画面连续走，硬切换画面', { layout: 'full', belt: 'through', vf: 'phone', stock: 'slide', dir: 'rtl', motion: 'run', sw: 'cut', af: 'on', grade: 'none', bg: 'dark', outro: 'fill' }),
  fd('fd-cine', '电影监视器取景', '电影监视器框线（2.39 遮幅、安全框、时码），下方 35mm 电影拷贝（带声轨）绕着滚轴连续走，淡化换画面', { layout: 'full', belt: 'roll', vf: 'cine', stock: 'cine35', dir: 'rtl', motion: 'run', sw: 'fade', af: 'off', grade: 'contrast', bg: 'dark', outro: 'fill' }),
  fd('fd-stack', '上取景下胶片', '上面一大块圆角取景窗（数码 HUD），下面一条传送带胶片，背景是当前画面的虚化，最后取景窗长满整屏', { layout: 'stack', belt: 'roll', vf: 'digital', stock: 'slide', dir: 'rtl', motion: 'step', sw: 'shutter', af: 'on', grade: 'none', bg: 'blur', outro: 'fill' }),
  fd('fd-stack-up', '上胶片下取景', '胶片传送带在上、取景窗在下（微单取景），橙色负片一格一格过，光圈收拢再张开换画面', { layout: 'stack-up', belt: 'roll', vf: 'mirrorless', stock: 'negative', dir: 'rtl', motion: 'step', sw: 'iris', af: 'on', grade: 'none', bg: 'dark', outro: 'fill' }),
  fd('fd-side', '侧边竖胶片', '左边取景窗、右边一条竖着的胶片从下往上走（竖屏自动换成上下），旁轴亮框，推拉换画面', { layout: 'side', belt: 'roll', vf: 'rangefinder', stock: 'slide', dir: 'btt', motion: 'run', sw: 'slide', af: 'off', grade: 'none', bg: 'blur', outro: 'fill' }),
  fd('fd-dual', '上下双传送带', '整屏取景，上下两条胶片平直穿过画面、反向走，闪白换画面', { layout: 'dual', belt: 'through', vf: 'digital', stock: 'slide', dir: 'rtl', motion: 'run', sw: 'flash', af: 'on', grade: 'none', bg: 'dark', outro: 'fill' }),
  fd('fd-tilt', '斜看传送带', '下方的传送带斜着看（一头近一头远，滚轴和底下回程都看得到），整屏微单取景，快门帘换画面', { layout: 'full', belt: 'tilt', vf: 'mirrorless', stock: 'slide', dir: 'rtl', motion: 'run', sw: 'shutter', af: 'on', grade: 'none', bg: 'dark', outro: 'fill' }),
  fd('fd-diag', '斜穿胶片', '一条胶片斜着穿过整屏取景画面连续走，手机录像界面，闪白换画面', { layout: 'diag', belt: 'through', vf: 'phone', stock: 'slide', dir: 'rtl', motion: 'run', sw: 'flash', af: 'on', grade: 'none', bg: 'dark', outro: 'fill' }),
  fd('fd-bw', '黑白纪实取景', '黑白胶片 + 黑白取景画面，旁轴亮框，一格一格过片、快门帘换画面（铺满时回到原片颜色）', { layout: 'full', belt: 'roll', vf: 'rangefinder', stock: 'bw', dir: 'rtl', motion: 'step', sw: 'shutter', af: 'off', grade: 'mono', bg: 'dark', outro: 'fill' }),
  fd('fd-negative', '负片光圈', '橙色负片（片上是反色的）一格格走，单反裂像对焦屏，光圈收拢再张开换画面', { layout: 'full', belt: 'roll', vf: 'slr', stock: 'negative', dir: 'rtl', motion: 'step', sw: 'iris', af: 'off', grade: 'none', bg: 'dark', outro: 'fill' }),
  fd('fd-super8', '超 8 回忆', '超 8 取景框 + 单侧齿孔的超 8 胶片连续走，暖调颗粒，硬切换画面', { layout: 'full', belt: 'roll', vf: 'super8', stock: 'super8', dir: 'rtl', motion: 'run', sw: 'cut', af: 'off', grade: 'warm', bg: 'dark', outro: 'fill' }),
  fd('fd-sepia', '棕褐回忆录', '上取景下胶片，老式铜框取景，棕褐老片一格格走，暖调淡化换画面，背景是虚化的当前画面', { layout: 'stack', belt: 'roll', vf: 'vintage', stock: 'sepia', dir: 'rtl', motion: 'step', sw: 'fade', af: 'off', grade: 'warm', bg: 'blur', outro: 'fill' }),
  fd('fd-lightbox', '透光胶片带', '浅色背景上一块干净取景窗，下面胶片背后打光、整条透亮（看片灯箱那种），连续走', { layout: 'stack', belt: 'roll', vf: 'clean', stock: 'slide', dir: 'rtl', motion: 'run', sw: 'fade', af: 'off', grade: 'none', bg: 'light', outro: 'fill', lightbox: true }),
  fd('fd-fast', '飞速过片', '胶片平直穿过画面飞快地走（带动态模糊），整屏数码取景跟着快切，适合快节奏开场', { layout: 'full', belt: 'through', vf: 'digital', stock: 'cine35', dir: 'rtl', motion: 'run', sw: 'cut', af: 'off', grade: 'contrast', bg: 'dark', outro: 'fill', blur: true, speed: 2 }),
  fd('fd-medium', '中画幅方格', '上取景下胶片，方形磨砂屏取景，120 中画幅方格胶片（没有齿孔）一格格走', { layout: 'stack', belt: 'roll', vf: 'tlr', stock: 'medium', dir: 'rtl', motion: 'step', sw: 'fade', af: 'off', grade: 'none', bg: 'dark', outro: 'fill' }),
  fd('fd-hold', '取景定格', '整屏数码取景 + 下方传送带胶片，结尾不铺满、停在取景器和胶片上（标题一直在）', { layout: 'full', belt: 'roll', vf: 'digital', stock: 'slide', dir: 'rtl', motion: 'step', sw: 'shutter', af: 'on', grade: 'none', bg: 'dark', outro: 'hold' }),

  // ── 取景传送带 · 简洁（14）：取景器就是一块带框的画面区域（没有 REC / 时码这些标记），胶片在框外，上下或左右；胶片是二维的（平的、不受光、没有反光）──
  fdc('fd-frame-down', '上框下胶片', '上面一块细线框的画面，下面一条平面胶片从右往左走，走到片门细框那格就换成框里的画面，干净无标记', { ...CLEAN, layout: 'stack', frame: 'line', dir: 'rtl' }),
  fdc('fd-frame-up', '上胶片下框', '胶片在上从左往右走，下面一块细线框的画面', { ...CLEAN, layout: 'stack-up', frame: 'line', dir: 'ltr' }),
  fdc('fd-frame-right', '左框右胶片', '左边一块细线框的画面，右边一条竖着的平面胶片从下往上走（竖屏 / 4:5 自动换成上下）', { ...CLEAN, layout: 'side', frame: 'line', dir: 'btt' }),
  fdc('fd-frame-left', '左胶片右框', '左边一条竖胶片从上往下走，右边一块细线框的画面（竖屏 / 4:5 自动换成上下）', { ...CLEAN, layout: 'side-l', frame: 'line', dir: 'ttb' }),
  fdc('fd-frame-sandwich', '上下胶片夹框', '画面框在中间，上下各一条平面胶片反向走', { ...CLEAN, layout: 'stack-dual', frame: 'line', dir: 'rtl' }),
  fdc('fd-frame-sides', '左右胶片夹框', '画面框在中间，左右各一条竖胶片一上一下反向走（竖屏 / 4:5 自动换成上下）', { ...CLEAN, layout: 'side-dual', frame: 'line', dir: 'btt' }),
  fdc('fd-frame-corners', '四角取景标', '画面四周只有四个角的取景标，下面胶片一格一格过片、硬切换画面，片门用亮色框标出来', { ...CLEAN, layout: 'stack', frame: 'corners', gate: 'box', motion: 'step', sw: 'cut' }),
  fdc('fd-frame-white', '白边相框', '画面一圈宽白边（像相纸），下面平面胶片连续走，淡化换画面', { ...CLEAN, layout: 'stack', frame: 'thick' }),
  fdc('fd-frame-round', '圆角细框', '圆角画面 + 一道圆角细线框，右边竖胶片，背景是当前画面的虚化，推拉换画面', { ...CLEAN, layout: 'side', frame: 'round', dir: 'btt', sw: 'slide', bg: 'blur' }),
  fdc('fd-frame-double', '双线框 · 黑白', '一粗一细两道框，黑白胶片 + 黑白画面一格格过片、硬切（铺满时回到原片颜色）', { ...CLEAN, layout: 'stack', frame: 'double', stock: 'bw', motion: 'step', sw: 'cut', grade: 'mono' }),
  fdc('fd-frame-negative', '负片细框', '胶片在上（橙色负片，片上是反色的）一格格走，下面细线框画面', { ...CLEAN, layout: 'stack-up', frame: 'line', stock: 'negative', motion: 'step' }),
  fdc('fd-frame-light', '浅色极简', '浅色背景 + 深色细线框，左边竖胶片从上往下走，推拉换画面', { ...CLEAN, layout: 'side-l', frame: 'line', dir: 'ttb', sw: 'slide', bg: 'light' }),
  fdc('fd-frame-blur', '虚化底细框', '背景是当前画面的虚化，上面细线框画面、下面平面胶片', { ...CLEAN, layout: 'stack', frame: 'line', bg: 'blur' }),
  fdc('fd-frame-square', '宽边方格', '宽边框画面 + 右边竖着的 120 方格胶片（没有齿孔）一格格走', { ...CLEAN, layout: 'side', frame: 'thick', stock: 'medium', dir: 'btt', motion: 'step' }),

  // ── 拼图（24）──
  pz('pz-ltr', '从左往右拼', '一列一列从左往右飞来拼上，镜头跟着往右移，拼好接缝消失', { order: 'ltr', entry: 'fly', cam: 'track', table: 'wood', grid: 'mid', finale: 'fill' }),
  pz('pz-rtl', '从右往左拼', '一列一列从右往左飞来拼上，镜头跟着往左移', { order: 'rtl', entry: 'fly', cam: 'track', table: 'walnut', grid: 'mid', finale: 'fill' }),
  pz('pz-drop', '从天而降', '一块块从镜头这边落到桌上弹一下，从上往下一行行拼', { order: 'ttb', entry: 'drop', cam: 'push', table: 'felt', grid: 'mid', finale: 'fill' }),
  pz('pz-rise', '从下往上', '从画面下方一行行升上来拼好，镜头往上摇', { order: 'btt', entry: 'slide', cam: 'tiltup', table: 'linen', grid: 'mid', finale: 'fill' }),
  pz('pz-spiral', '中心螺旋', '从中心一圈圈往外拼，块绕着飞进来', { order: 'spiral', entry: 'fly', cam: 'pull', table: 'slate', grid: 'mid', finale: 'fill' }),
  pz('pz-outside', '外圈往里', '先拼外框，再一圈圈往中心收', { order: 'outside', entry: 'fly', cam: 'push', table: 'cork', grid: 'mid', finale: 'fill' }),
  pz('pz-diagonal', '对角线波', '从左上到右下斜着一波波拼', { order: 'diagonal', entry: 'drop', cam: 'track', table: 'mat', grid: 'mid', finale: 'fill' }),
  pz('pz-random', '随机落块', '一块块随机落下拼上，越来越快', { order: 'random', entry: 'drop', cam: 'drift', table: 'wood', grid: 'mid', finale: 'fill' }),
  pz('pz-scatter', '散落归位', '拼图块散在桌上，一块块滑回原位，俯拍镜头慢慢移', { order: 'random', entry: 'scatter', cam: 'drift', table: 'wood', grid: 'mid', finale: 'fill' }),
  pz('pz-scatter-flip', '散落翻面', '散在桌上、有的背面朝上，一块块翻过来滑回原位', { order: 'random', entry: 'scatter', flip: true, cam: 'drift', table: 'felt', grid: 'mid', finale: 'fill' }),
  pz('pz-explode', '爆炸还原', '拼图块散在三维空间里，一起收拢还原，镜头环绕到正面', { order: 'center', entry: 'explode', cam: 'orbit', table: 'slate', grid: 'mid', finale: 'fill' }),
  pz('pz-depth', '穿越飞来', '拼图块从镜头后面飞过来扎到桌上', { order: 'random', entry: 'depth', cam: 'push', table: 'velvet', grid: 'mid', finale: 'fill' }),
  pz('pz-tornado', '旋风汇聚', '拼图块绕着中心旋转着越收越紧，落定', { order: 'center', entry: 'tornado', cam: 'roll', table: 'marble', grid: 'mid', finale: 'fill' }),
  pz('pz-last', '最后一块', '只差最后一块，镜头推近，最后一块砸下去按实（闪一下）', { order: 'random', entry: 'drop', cam: 'push', table: 'wood', grid: 'mid', finale: 'last' }),
  pz('pz-wave', '拼好起波浪', '拼好后整幅像波浪一样一圈圈弹起再落定', { order: 'ltr', entry: 'fly', cam: 'track', table: 'linen', grid: 'mid', finale: 'wave' }),
  pz('pz-big', '大块特写', '六块大拼图慢慢拼，镜头贴着桌面掠过', { order: 'ltr', entry: 'slide', cam: 'crane', table: 'walnut', grid: 'big', finale: 'fill' }),
  pz('pz-fine', '细碎快拼', '八十多块小拼图飞快地铺满', { order: 'diagonal', entry: 'drop', cam: 'push', table: 'cork', grid: 'fine', finale: 'fill' }),
  pz('pz-wall', '一图一块 · 照片墙', '每块拼图是一张完整的照片，拼成照片墙，镜头横移，最后推进其中一块铺满', { order: 'ltr', entry: 'fly', cam: 'track', table: 'slate', grid: 'wall', multi: 'wall', finale: 'hero' }),
  pz('pz-wall-flip', '一图一块 · 翻面', '一块块背面朝上排好，波浪一样翻过来，每块一张照片', { order: 'diagonal', entry: 'flip', cam: 'push', table: 'felt-red', grid: 'wall', multi: 'wall', finale: 'hero' }),
  pz('pz-chain', '多图接力', '一张拼好就碎开飞走，露出下一张拼好的，最后一张铺满', { order: 'random', entry: 'drop', cam: 'push', table: 'wood', grid: 'mid', multi: 'chain', finale: 'fill' }),
  pz('pz-break', '碎开转场', '第一张整图碎成拼图朝镜头飞散，露出后面第二张', { order: 'center', entry: 'none', cam: 'push', table: 'slate', grid: 'mid', multi: 'break', finale: 'fill' }),
  pz('pz-tilt', '斜俯拍立正', '斜着俯拍桌面拼，拼好后镜头立起来正对画面', { order: 'ltr', entry: 'fly', cam: 'tilt', table: 'wood', grid: 'mid', finale: 'fill' }),
  pz('pz-stack', '一摞发块', '桌角一摞拼图块，一块块发到位置上', { order: 'ttb', entry: 'stack', cam: 'drift', table: 'mat', grid: 'mid', finale: 'fill' }),
  pz('pz-crane', '摇臂升起', '镜头贴着桌面低低地掠过正在拼的画，再升起来俯拍全图', { order: 'rtl', entry: 'slide', cam: 'crane', table: 'linen', grid: 'mid', finale: 'fill' }),

  // ── 扑克牌（18）──
  cd('cd-fan', '经典扇形', '五张牌扇形展开 → 合上翻一下 → 再展开时牌面中间换成圆角素材（四角数字还在）', { seq: 'fan', count: 5, back: 'red', table: 'felt', suits: 'spades', finale: 'pick' }),
  cd('cd-wide', '大扇面', '九张牌展开成 160° 大扇面，合上再展开换成素材', { seq: 'fan', count: 9, spread: 160, back: 'blue', table: 'felt', suits: 'hearts', finale: 'hold' }),
  cd('cd-circle', '圆形转轮', '十二张牌展开成一整圈转起来，合上再展开换成素材', { seq: 'circle', count: 12, back: 'black-gold', table: 'velvet', suits: 'mixed', finale: 'hold' }),
  cd('cd-double', '双扇对开', '两叠牌一左一右同时扇开，交叉合拢再展开换成素材', { seq: 'double', count: 10, back: 'red', table: 'felt', suits: 'mixed', finale: 'hold' }),
  cd('cd-riffle', '洗牌落叠', '两叠牌交错落下洗牌（一张压一张），再扇形展开换成素材', { seq: 'riffle', count: 8, back: 'blue', table: 'felt', suits: 'mixed', finale: 'pick' }),
  cd('cd-spring', '弹牌飞弧', '牌从一叠里一张张弹出去划着弧落成一扇，再翻成素材', { seq: 'spring', count: 7, back: 'red', table: 'wood', suits: 'hearts', finale: 'pick' }),
  cd('cd-deal', '发牌翻面', '一张张发到桌上排成一排（背面朝上），再一张张翻开就是素材', { seq: 'deal', count: 5, back: 'blue', table: 'felt', suits: 'mixed', finale: 'pick' }),
  cd('cd-grid', '网格翻面', '发成两排网格，像波浪一样翻开', { seq: 'grid', count: 8, back: 'green', table: 'wood', suits: 'mixed', finale: 'hold' }),
  cd('cd-spread', '桌面摊牌', '魔术师那种一字摊开，再像多米诺一样一路翻过去', { seq: 'spread', count: 13, back: 'red', table: 'felt', suits: 'mixed', finale: 'hold' }),
  cd('cd-pick', '抽一张推满', '扇开以后中间那张抽出来，转身飞向镜头，素材铺满画面', { seq: 'fan', count: 7, back: 'black-gold', table: 'velvet', suits: 'spades', finale: 'fill' }),
  cd('cd-flush', '同花顺', '10 J Q K A 同花顺一张张亮出来，牌面就是素材', { seq: 'flush', count: 5, back: 'red', table: 'felt-red', suits: 'royal', finale: 'hold' }),
  cd('cd-waterfall', '瀑布落牌', '牌从上方像瀑布一样一张张落下，收成一扇再翻成素材', { seq: 'waterfall', count: 8, back: 'blue', table: 'velvet', suits: 'mixed', finale: 'pick' }),
  cd('cd-orbit', '环绕收拢', '牌围着镜头转一圈，收拢成扇形，再翻成素材', { seq: 'orbit', count: 8, back: 'purple', table: 'velvet', suits: 'mixed', finale: 'hold' }),
  cd('cd-cut', '切牌', '一叠牌上半叠滑出来再插回去（切牌），然后扇开换成素材', { seq: 'cut', count: 6, back: 'green', table: 'felt', suits: 'mixed', finale: 'pick' }),
  cd('cd-rise', '牌堆升起', '一叠牌里一张张升起来转身亮出素材，排成一排', { seq: 'rise', count: 5, back: 'red', table: 'walnut', suits: 'mixed', finale: 'hold' }),
  cd('cd-throw', '甩牌飞来', '一张张旋转着飞向镜头、插在桌上排开，牌面就是素材', { seq: 'throw', count: 5, back: 'black-gold', table: 'slate', suits: 'mixed', finale: 'fill' }),
  cd('cd-carousel', '旋转木马', '牌竖立围成一圈慢慢转，转到正前方那张翻成素材', { seq: 'carousel', count: 8, back: 'purple', table: 'velvet', suits: 'mixed', finale: 'hold' }),
  cd('cd-pyramid', '金字塔', '牌摆成金字塔（背面朝上），一层层从底下翻上去', { seq: 'pyramid', count: 10, back: 'blue', table: 'felt', suits: 'mixed', finale: 'hold' }),

  // ── 快切（18）──
  ct('ct-flash', '闪白快切', '每一刀闪一下白，越切越快，最后标题砸进来', { kind: 'flash', rhythm: 'accel', grade: 'none' }),
  ct('ct-strobe', '三帧频闪', '画面每三帧换一张，越闪越快，黑白交替的闪', { kind: 'strobe', rhythm: 'accel', grade: 'contrast' }),
  ct('ct-punch', '推镜冲击', '每一刀从放大猛地缩回原位（带径向模糊）', { kind: 'punch', rhythm: 'accel', grade: 'none' }),
  ct('ct-whip', '甩镜横移', '每一刀横着甩过去（方向模糊），左右交替', { kind: 'whip', rhythm: 'accel', grade: 'none' }),
  ct('ct-glitch', '故障撕裂', '每一刀 RGB 错位、横向撕裂抖一下', { kind: 'glitch', rhythm: 'accel', grade: 'cool' }),
  ct('ct-burn', '胶片烧灼', '每一刀一团橙白的烧片漏光盖过去，颗粒、暗角', { kind: 'burn', rhythm: 'even', grade: 'warm' }),
  ct('ct-grid', '分格拼满', '画面分成 2×2、3×3 一格格填满，再合成一张', { kind: 'grid', rhythm: 'even', grade: 'none' }),
  ct('ct-cube', '立方体翻转', '每一刀画面像立方体的面一样转过去', { kind: 'cube', rhythm: 'even', grade: 'none' }),
  ct('ct-page', '三维翻页', '每一刀画面像书页一样卷起翻过去', { kind: 'page', rhythm: 'even', grade: 'warm' }),
  ct('ct-slam', '照片砸叠', '白边照片一张张砸到桌上叠起来，每一下震一下屏', { kind: 'slam', rhythm: 'accel', grade: 'none' }),
  ct('ct-zoom', '无限推进', '下一张在上一张中间，镜头一路往里推', { kind: 'zoom', rhythm: 'accel', grade: 'none' }),
  ct('ct-blinds', '百叶翻转', '画面切成竖条，一条条翻过去换成下一张', { kind: 'blinds', rhythm: 'even', grade: 'none' }),
  ct('ct-split', '分割滑入', '新画面切成三条，从上下交替滑进来', { kind: 'split', rhythm: 'accel', grade: 'none' }),
  ct('ct-black', '黑场卡点', '每一刀前黑半拍，画面带着推镜砸进来', { kind: 'black', rhythm: 'beat', grade: 'contrast' }),
  ct('ct-shake', '手持抖动', '镜头一直在抖，每一刀猛地变焦一下', { kind: 'shake', rhythm: 'accel', grade: 'none' }),
  ct('ct-title', '字卡穿插', '标题的字一个词一屏和画面交替闪，最后整句定住', { kind: 'title', rhythm: 'even', grade: 'contrast' }),
  ct('ct-polaroid', '拍立得快门', '快门一闪，一张白边照片弹到画面上，背后是它的虚化', { kind: 'polaroid', rhythm: 'even', grade: 'warm' }),
  ct('ct-slices', '斜条切', '新画面切成几条斜条从两边交替插进来', { kind: 'slices', rhythm: 'accel', grade: 'none' }),

  // ── 地面大字（15）── crowd 行人怎么走、figure 穿着、floor 地面、reveal 字怎么出来、shot 镜头、finale hold 停在地面 / fill 推进字里铺满
  wk('wk-museum', '美术馆大字', '杏粉地面印着衬线大字，几个低模小人各自往前走、有一个正好踩过字，斜俯拍慢慢往前推', { crowd: 'forward', figure: 'casual', floor: 'peach', reveal: 'static', shot: 'high', finale: 'hold' }),
  wk('wk-ink', '一字一印', '米沙色地面，字一个一个印到地上，行人从旁边走过', { crowd: 'forward', figure: 'casual', floor: 'sand', reveal: 'ink', shot: 'high', finale: 'hold' }),
  wk('wk-trail', '人过字显', '一个人沿着字的上沿从左走到右，走到哪字就显到哪', { crowd: 'lone', figure: 'casual', floor: 'peach', reveal: 'wipe', shot: 'high', finale: 'hold' }),
  wk('wk-lone', '独行穿字', '水泥灰地面，一个穿大衣的人从画面下方往前走、踩过整行字，镜头跟着他，字慢慢浮现', { crowd: 'lone', figure: 'office', floor: 'concrete', reveal: 'fade', shot: 'high', finale: 'hold' }),
  wk('wk-crowd', '人潮涌过', '镜头拉远，二三十个小人双向走过大字，字慢慢浮现', { crowd: 'crowd', figure: 'casual', floor: 'sand', reveal: 'fade', shot: 'high', finale: 'hold' }),
  wk('wk-parade', '排队过字', '薄荷绿地面，一队糖果色小人排成一列沿弧线从字上走过去', { crowd: 'parade', figure: 'bright', floor: 'mint', reveal: 'static', shot: 'high', finale: 'hold' }),
  wk('wk-gather', '围观大字', '雾紫地面，人从四周走过来、围在字边停下转身看，字慢慢浮现', { crowd: 'gather', figure: 'casual', floor: 'lilac', reveal: 'fade', shot: 'high', finale: 'hold' }),
  wk('wk-loop', '绕字转圈', '正上方俯视，一圈糖果色小人绕着字走，字一个一个印出来', { crowd: 'loop', figure: 'bright', floor: 'sky', reveal: 'ink', shot: 'top', finale: 'hold' }),
  wk('wk-top', '正上方俯视', '赤陶地面，镜头正对地面往下看（字不变形），戴帽子背包的小人来来往往', { crowd: 'cross', figure: 'casual', floor: 'terracotta', reveal: 'static', shot: 'top', finale: 'hold' }),
  wk('wk-crane', '贴地升起', '镜头先贴着地面跟在一个人身后，再升起来俯拍整行大字', { crowd: 'forward', figure: 'casual', floor: 'peach', reveal: 'static', shot: 'crane', finale: 'hold' }),
  wk('wk-track', '横移跟拍', '水泥灰地面，镜头横着移，通勤的行人来来往往，字从右边移进画面', { crowd: 'cross', figure: 'office', floor: 'concrete', reveal: 'static', shot: 'track', finale: 'hold' }),
  wk('wk-plaster', '石膏小人', '雾紫地面，所有人都是同一种石膏白（雕塑感，多面体的棱面看得清），各自往前走', { crowd: 'forward', figure: 'mono', floor: 'lilac', reveal: 'static', shot: 'high', finale: 'hold' }),
  wk('wk-winter', '冬日行人', '雪白地面，戴毛线帽、围巾的行人来来往往，字一个一个印出来，雪地脚步声', { crowd: 'cross', figure: 'winter', floor: 'snow', reveal: 'ink', shot: 'high', finale: 'hold' }),
  wk('wk-night', '夜色聚光', '深色地面一圈顶光，人走进光里又走出去，浅色字慢慢浮现', { crowd: 'cross', figure: 'casual', floor: 'night', reveal: 'fade', shot: 'high', finale: 'hold' }),
  wk('wk-dive', '俯冲进字', '慢推镜头，字一个一个印出来、行人走过，最后俯冲到字上，第一个素材铺满画面接正片', { crowd: 'forward', figure: 'casual', floor: 'peach', reveal: 'ink', shot: 'push', finale: 'fill' })
]

export const INTRO_STYLE_KEYS: ReadonlyArray<string> = INTRO_STYLES.map((s) => s.key)

// ── 名字解析 ────────────────────────────────────────────────────────────

const norm = (v: unknown): string => (typeof v === 'string' ? v.trim().toLowerCase().replace(/[\s_·・.]+/g, '') : '')

const STYLE_ALIASES: Record<string, string> = {
  // 说「取景器 / 胶片」要的是取景器画面 + 传送带胶片（不画机身）；要整台老相机的说「相机 / 老相机 / 取景胶片」
  取景器: 'fd-classic', 取景框: 'fd-classic', 取景器胶片: 'fd-classic', 取景器效果: 'fd-classic', 取景传送带: 'fd-classic', 传送带: 'fd-classic', 传送带胶片: 'fd-classic', 胶片传送带: 'fd-classic',
  胶片: 'fd-classic', viewfinder: 'fd-classic', film: 'fd-classic', filmstrip: 'fd-classic', 微单: 'fd-mirrorless', 微单取景器: 'fd-mirrorless', 手机录像: 'fd-phone', 手机取景: 'fd-phone', 录像界面: 'fd-phone', 监视器: 'fd-cine',
  取景胶片: 'vf-classic', 相机: 'vf-classic', 老相机: 'vf-classic', 相机机身: 'vf-classic', 旁轴: 'vf-classic', camera: 'vf-classic',
  徕卡: 'vf-leica', 单反: 'vf-slr', 负片: 'vf-slr', 录像机: 'vf-camcorder', 摄像机: 'vf-camcorder', 电影机: 'vf-cine', 电影摄影机: 'vf-cine', 双反: 'vf-tlr', 中画幅: 'vf-tlr', 超8: 'vf-super8', super8: 'vf-super8',
  木头相机: 'vf-walnut', 灯箱: 'vf-lightbox', 看片台: 'vf-lightbox',
  拼图: 'pz-ltr', puzzle: 'pz-ltr', jigsaw: 'pz-ltr', 散落拼图: 'pz-scatter', 照片墙: 'pz-wall', 一图一块: 'pz-wall',
  扑克: 'cd-fan', 扑克牌: 'cd-fan', 扇形: 'cd-fan', 纸牌: 'cd-fan', cards: 'cd-fan', poker: 'cd-fan', 洗牌: 'cd-riffle', 发牌: 'cd-deal', 同花顺: 'cd-flush',
  快切: 'ct-flash', 闪白: 'ct-flash', 频闪: 'ct-strobe', 甩镜: 'ct-whip', 故障: 'ct-glitch', 烧片: 'ct-burn', 漏光: 'ct-burn', 立方体: 'ct-cube', 翻页: 'ct-page', 百叶: 'ct-blinds', 百叶窗: 'ct-blinds', 拍立得: 'ct-polaroid',
  地面大字: 'wk-museum', 地上的字: 'wk-museum', 地面文字: 'wk-museum', 行人: 'wk-museum', 小人: 'wk-museum', 低模: 'wk-museum', 低模小人: 'wk-museum', 走路: 'wk-museum', 往前走: 'wk-museum', 美术馆: 'wk-museum', 博物馆: 'wk-museum', walk: 'wk-museum', walking: 'wk-museum', lowpoly: 'wk-museum',
  人潮: 'wk-crowd', 围观: 'wk-gather', 排队: 'wk-parade', 石膏: 'wk-plaster', 雪地: 'wk-winter', 聚光: 'wk-night'
}

/** 风格：key（vf-classic）、中文名（经典旁轴）、别名（拼图 / 扑克 / 快切…）都认 */
export function resolveIntroStyle(v: unknown): IntroStyle | null {
  const s = norm(v)
  if (!s) return null
  const byKey = INTRO_STYLES.find((x) => norm(x.key) === s) ?? INTRO_STYLES.find((x) => norm(x.name) === s)
  if (byKey) return byKey
  const alias = STYLE_ALIASES[s]
  if (alias) return INTRO_STYLES.find((x) => x.key === alias) ?? null
  return INTRO_STYLES.find((x) => norm(x.name).includes(s) || (s.length >= 2 && s.includes(norm(x.name)))) ?? null
}

/** 用户能单独换的参数：名字 → 可选值（值都是 key） */
export const INTRO_OPTION_KEYS: Record<
  string,
  { families: IntroFamily[]; values: ReadonlyArray<string>; desc: string; /** 某一组只收其中几个值（比如地面大字的 finale 只有 hold / fill） */ byFamily?: Partial<Record<IntroFamily, ReadonlyArray<string>>> }
> = {
  skin: { families: ['camera'], values: INTRO_SKINS.map((x) => x.key), desc: '机身材质' },
  trim: { families: ['camera'], values: INTRO_TRIMS.map((x) => x.key), desc: '饰条金属' },
  vf: { families: ['camera', 'finder'], values: INTRO_VIEWFINDERS.map((x) => x.key), desc: '取景器样式（取景标记）', byFamily: { finder: INTRO_FINDER_VIEWFINDERS.map((x) => x.key) } },
  stock: { families: ['camera', 'finder'], values: INTRO_STOCKS.map((x) => x.key), desc: '胶片' },
  layout: {
    families: ['camera', 'finder'],
    values: ['top', 'bottom', 'left', 'right', 'center-h', 'center-v', 'tri'],
    desc: '版式：camera 取景器在机身哪边 / finder 取景器和胶片怎么摆（竖屏 / 4:5 时左右布局自动换成上下）',
    byFamily: { finder: INTRO_FINDER_LAYOUTS.map((x) => x.key) }
  },
  frame: { families: ['finder'], values: INTRO_FINDER_FRAMES.map((x) => x.key), desc: '取景框（只对 stack / side 这类窗式版式；画在画面外面一圈，颜色 colors.frame）' },
  gate: { families: ['finder'], values: ['box', 'line', 'none'], desc: '片门怎么标：亮色框 + 小三角 / 一道和取景框同色的细框 / 不标' },
  dir: { families: ['camera', 'finder'], values: ['rtl', 'ltr', 'btt', 'ttb'], desc: '胶片走向（横着的胶片只看 rtl / ltr，竖着的只看 btt / ttb）' },
  motion: { families: ['camera', 'finder'], values: ['run', 'step'], desc: '连续走 / 一格一格走' },
  sw: { families: ['camera', 'finder'], values: ['shutter', 'fade', 'slide', 'iris', 'cut'], desc: '取景器换画面', byFamily: { finder: ['shutter', 'flash', 'iris', 'slide', 'fade', 'cut'] } },
  light: { families: ['camera'], values: ['warm', 'cool', 'studio', 'night'], desc: '光' },
  view: { families: ['camera'], values: ['front', 'tilt', 'low', 'orbit'], desc: '镜头角度' },
  outro: { families: ['camera', 'finder'], values: ['dive', 'pull'], desc: '结尾：camera 推进取景器铺满 / 拉出整机；finder fill 胶片退场取景器铺满 / hold 停在取景器上', byFamily: { finder: ['fill', 'hold'] } },
  belt: { families: ['finder'], values: ['roll', 'through', 'tilt', 'flat'], desc: '传送带：两头绕滚轴转回去 / 平直穿出画面 / 斜着看（一头近一头远）/ 二维平面（不受光、没有反光和滚轴，整个画面是平的）' },
  af: { families: ['finder'], values: ['on', 'off'], desc: '每换一张先虚后实对一下焦（对焦框合焦变色）' },
  bg: { families: ['finder'], values: ['dark', 'blur', 'light'], desc: '取景框四周的背景（stack / side 这类窗式版式才看得到）：深色 / 当前画面虚化 / 浅色；要纯色就给 colors.bg' },
  table: { families: ['puzzle', 'cards'], values: INTRO_TABLES.map((x) => x.key), desc: '桌面' },
  grid: { families: ['puzzle'], values: ['big', 'mid', 'fine', 'wall'], desc: '拼图块数' },
  back: { families: ['cards'], values: INTRO_CARD_BACKS.map((x) => x.key), desc: '牌背' },
  suits: { families: ['cards'], values: ['spades', 'hearts', 'mixed', 'royal'], desc: '花色' },
  finale: { families: ['puzzle', 'cards', 'walk'], values: ['fill', 'hold', 'pick', 'wave', 'last', 'hero'], desc: '结尾', byFamily: { walk: ['hold', 'fill'] } },
  floor: { families: ['walk'], values: INTRO_FLOORS.map((x) => x.key), desc: '地面' },
  crowd: { families: ['walk'], values: INTRO_CROWDS.map((x) => x.key), desc: '行人怎么走' },
  figure: { families: ['walk'], values: INTRO_FIGURES.map((x) => x.key), desc: '小人穿什么' },
  reveal: { families: ['walk'], values: INTRO_REVEALS.map((x) => x.key), desc: '字怎么出来' },
  shot: { families: ['walk'], values: INTRO_SHOTS.map((x) => x.key), desc: '镜头' },
  grade: { families: ['cuts', 'finder'], values: ['none', 'mono', 'warm', 'cool', 'contrast'], desc: '调色（finder 只调取景器画面，铺满时回到原片）' },
  rhythm: { families: ['cuts'], values: ['accel', 'even', 'beat'], desc: '节奏：越切越快 / 匀速 / 卡拍' }
}

/** options 盖到风格的 cfg 上（只收认识的键和值）；返回合并后的 cfg 和不认识的项 */
export function mergeIntroOptions(style: IntroStyle, options: unknown): { cfg: IntroCfg; bad: string[] } {
  const cfg: IntroCfg = { ...style.cfg }
  const bad: string[] = []
  if (!options || typeof options !== 'object') return { cfg, bad }
  for (const [k, v] of Object.entries(options as Record<string, unknown>)) {
    const spec = INTRO_OPTION_KEYS[k]
    if (!spec) {
      bad.push(`${k}（没有这个参数）`)
      continue
    }
    if (!spec.families.includes(style.family)) {
      bad.push(`${k}（${style.family} 这组用不上）`)
      continue
    }
    const val = typeof v === 'string' ? v.trim() : typeof v === 'boolean' ? v : ''
    const allowed = spec.byFamily?.[style.family] ?? spec.values
    if (typeof val === 'string' && allowed.includes(val)) cfg[k] = val
    else bad.push(`${k}=${String(v)}（可选：${allowed.join(' / ')}）`)
  }
  return { cfg, bad }
}

// ── 时间规划 ────────────────────────────────────────────────────────────

export type IntroCue = { id: string; at: number; gain: number; why: string; dur?: number }
export type IntroSample = { t: number; label: string }
export type IntroBeat = { at: number; end: number }
export type IntroPlan = {
  family: IntroFamily
  total: number
  /** 各段（引擎按名字取）：camera / finder run / outro，puzzle build / reveal / fill，cards 各段，cuts body / title，walk walk / cam / text / finale */
  beats: Record<string, IntroBeat>
  /** camera / finder：取景器每次换画面（at = 换的那一刻，media = 换成第几个素材）；cuts：每一刀 */
  marks: Array<{ at: number; media: number }>
  title: IntroBeat | null
  cues: IntroCue[]
  samples: IntroSample[]
  notes: string[]
}

export type IntroPlanSpec = {
  style: IntroStyle
  cfg: IntroCfg
  mediaCount: number
  duration?: number
  title?: string
  /** 地面大字逐字印时，小字算最后一个出来（排「印字」音效用） */
  subtitle?: string
  sfx?: 'sparse' | 'normal' | 'off'
  sfxGain?: number
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const r3 = (v: number): number => Math.round(v * 1000) / 1000
const r2 = (v: number): number => Math.round(v * 100) / 100

export const INTRO_MIN_SEC = 3
export const INTRO_MAX_SEC = 15

/**
 * 排时间：总长（默认按组：取景 6.5 / 取景传送带 6.5 / 拼图 6 / 扑克 6.5 / 快切 5 / 地面大字 7 秒）→ 各段起止、换画面 / 每一刀的时刻、标题、音效、抽帧点。
 * 纯函数：工具层落地前、预览脚本、引擎（从 params 里读）用的是同一份。
 */
export function planIntro(spec: IntroPlanSpec): IntroPlan {
  const fam = INTRO_FAMILIES.find((f) => f.key === spec.style.family) ?? INTRO_FAMILIES[0]
  const notes: string[] = []
  const want = Number(spec.duration)
  let total = Number.isFinite(want) && want > 0 ? want : fam.sec
  if (total < INTRO_MIN_SEC || total > INTRO_MAX_SEC) {
    notes.push(`片头 ${r2(total)} 秒不合适，按 ${clamp(total, INTRO_MIN_SEC, INTRO_MAX_SEC)} 秒排（${INTRO_MIN_SEC}–${INTRO_MAX_SEC} 秒）`)
    total = clamp(total, INTRO_MIN_SEC, INTRO_MAX_SEC)
  }
  const M = Math.max(1, Math.round(spec.mediaCount) || 1)
  const hasTitle = Boolean(spec.title && spec.title.trim())
  const cfg = spec.cfg
  const beats: Record<string, IntroBeat> = {}
  const marks: Array<{ at: number; media: number }> = []
  let title: IntroBeat | null = null
  const samples: IntroSample[] = []
  const cues: IntroCue[] = []
  const mode = spec.sfx === 'off' ? 'off' : spec.sfx === 'normal' ? 'normal' : 'sparse'
  const base = Number.isFinite(Number(spec.sfxGain)) ? clamp(Number(spec.sfxGain), -30, 6) : -10
  const cue = (id: string, at: number, gain: number, why: string, dur?: number): void => {
    if (mode === 'off' || !(at >= 0) || at > total - 0.02) return
    if (cues.some((c) => Math.abs(c.at - at) < 0.07)) return
    cues.push({ id, at: r3(at), gain: base + gain, why, ...(dur ? { dur: r2(dur) } : {}) })
  }
  const sample = (t: number, label: string): void => {
    const v = r2(clamp(t, 0, total - 0.04))
    if (!samples.some((s) => Math.abs(s.t - v) < 0.05)) samples.push({ t: v, label })
  }

  if (fam.key === 'camera') {
    const pull = cfg.outro === 'pull'
    const tail = pull ? 0 : 0.35
    const outroDur = pull ? Math.min(1.8, total * 0.26) : Math.min(1.5, total * 0.23)
    const run: IntroBeat = { at: pull ? 0.2 : 0.35, end: r3(total - outroDur - tail) }
    beats.run = run
    beats.outro = { at: run.end, end: r3(total - tail) }
    beats.hold = { at: r3(total - tail), end: total }
    const runDur = run.end - run.at
    const speed = Number(cfg.speed) > 0 ? Number(cfg.speed) : 1
    const pace = (cfg.motion === 'step' ? 1.05 : 0.85) / speed
    const want0 = Math.max(1, Math.round(runDur / pace))
    // 换画面的次数：最后一次停在最后一个素材上（M − 1 + M·k）
    let S = M - 1
    while (S + M <= want0 + Math.floor(M / 2)) S += M
    if (M === 1) S = want0
    const slot = runDur / Math.max(1, S + 0.5)
    for (let k = 1; k <= S; k += 1) marks.push({ at: r3(run.at + slot * k), media: k % M })
    if (hasTitle) title = pull ? { at: r3(beats.outro.at + outroDur * 0.55), end: total } : { at: r3(run.at + runDur * 0.18), end: r3(run.end + outroDur * 0.2) }
    for (const m of marks) {
      if (cfg.motion === 'step') cue('ratchet', m.at - 0.16, -8, '过片')
      if (cfg.sw === 'shutter') cue('shutter', m.at - 0.02, -4, '快门')
      else if (mode === 'normal') cue('click', m.at, -10, '换画面')
    }
    if (cfg.motion !== 'step') cue('gears', run.at, -18, '走片马达', Math.min(4, runDur))
    cue(pull ? 'zoom-out' : 'zoom', beats.outro.at + 0.05, -6, pull ? '拉出整机' : '推进取景器')
    if (hasTitle && title && pull) cue('reveal', title.at, -8, '标题')
    sample(run.at + 0.15, '开场')
    marks.slice(0, 6).forEach((m, k) => sample(m.at + Math.min(0.3, slot * 0.4), k === 0 ? '走片' : `第 ${k + 1} 格`))
    sample(beats.outro.at + outroDur * 0.5, pull ? '拉出' : '推进')
    sample(total - 0.1, '结尾')
  } else if (fam.key === 'finder') {
    // 取景传送带：run 走片 + 换画面（和 camera 同一个算法：最后一次停在最后一个素材上），outro fill 胶片退场、取景器铺满 / hold 停住
    const hold = cfg.outro === 'hold'
    const tail = hold ? 0 : 0.3
    const outroDur = hold ? Math.min(0.9, total * 0.14) : Math.min(1.3, total * 0.2)
    const run: IntroBeat = { at: 0.35, end: r3(total - outroDur - tail) }
    beats.run = run
    beats.outro = { at: run.end, end: r3(total - tail) }
    beats.hold = { at: r3(total - tail), end: total }
    const runDur = run.end - run.at
    const speed = Number(cfg.speed) > 0 ? Number(cfg.speed) : 1
    const pace = (cfg.motion === 'step' ? 1.05 : 0.85) / speed
    const want0 = Math.max(1, Math.round(runDur / pace))
    let S = M - 1
    while (S + M <= want0 + Math.floor(M / 2)) S += M
    if (M === 1) S = want0
    const slot = runDur / Math.max(1, S + 0.5)
    for (let k = 1; k <= S; k += 1) marks.push({ at: r3(run.at + slot * k), media: k % M })
    if (hasTitle) title = hold ? { at: r3(run.at + runDur * 0.22), end: total } : { at: r3(run.at + runDur * 0.2), end: r3(run.end + outroDur * 0.25) }
    for (const m of marks) {
      if (cfg.motion === 'step') cue('ratchet', m.at - 0.16, -9, '过片')
      if (cfg.sw === 'shutter' || cfg.sw === 'flash') cue('shutter', m.at - 0.02, -5, '快门')
      else if (mode === 'normal') cue('click', m.at, -10, '换画面')
      if (cfg.af === 'on' && mode === 'normal') cue('ding', m.at + 0.36, -24, '合焦')
    }
    // 二维平面款不配走片马达（画面是平面设计，机械声不搭）
    if (cfg.motion !== 'step' && cfg.belt !== 'flat') cue('gears', run.at, -18, '走片马达', Math.min(4, runDur))
    if (!hold) cue('whoosh-soft', beats.outro.at + 0.05, -10, '胶片退场、画面铺满')
    if (title) cue('reveal', title.at, -10, '标题')
    sample(run.at + 0.15, '开场')
    marks.slice(0, 6).forEach((m, k) => sample(m.at + Math.min(0.4, slot * 0.5), k === 0 ? '走片' : `第 ${k + 1} 格`))
    sample(beats.outro.at + outroDur * 0.5, hold ? '停住' : '铺满中')
    sample(total - 0.08, '结尾')
  } else if (fam.key === 'puzzle') {
    const multi = String(cfg.multi || '')
    const fill = 0.9
    const reveal = 0.55
    const build: IntroBeat = { at: multi === 'break' ? 0.8 : 0.3, end: r3(total - fill - reveal - (cfg.finale === 'wave' || cfg.finale === 'last' ? 1.0 : 0.45)) }
    beats.build = build
    if (cfg.finale === 'wave' || cfg.finale === 'last') beats.finale = { at: build.end, end: r3(build.end + 1.0) }
    beats.reveal = { at: r3(total - fill - reveal), end: r3(total - fill) }
    beats.fill = { at: r3(total - fill), end: r3(total - 0.25) }
    if (multi === 'chain') {
      // 三张接力：每张 build 段的一部分拼、一部分碎开
      const n = Math.min(3, Math.max(2, M))
      const seg = (build.end - build.at) / n
      for (let k = 0; k < n; k += 1) marks.push({ at: r3(build.at + seg * k), media: k % M })
    }
    if (multi === 'break') marks.push({ at: 0.8, media: 1 % M })
    if (hasTitle) title = { at: r3(beats.reveal.at - 0.1), end: r3(total - 0.3) }
    const n = 7
    for (let k = 0; k < n; k += 1) cue(k % 2 ? 'tap' : 'wood', build.at + ((k + 0.7) / n) * (build.end - build.at), -12 - (k % 3), '拼图块落下')
    if (cfg.finale === 'last' && beats.finale) cue('impact', beats.finale.at + 0.75, -4, '最后一块按下')
    if (cfg.finale === 'wave' && beats.finale) cue('whoosh-soft', beats.finale.at + 0.1, -8, '波浪')
    if (multi === 'chain' || multi === 'break') for (const m of marks.slice(multi === 'break' ? 0 : 1)) cue('whoosh', m.at, -6, '碎开')
    cue('reveal', beats.reveal.at, -8, '接缝消失')
    cue('whoosh-soft', beats.fill.at, -10, '推满')
    sample(build.at + (build.end - build.at) * 0.2, '开始拼')
    sample(build.at + (build.end - build.at) * 0.45, '拼一半')
    sample(build.at + (build.end - build.at) * 0.75, '快拼完')
    if (beats.finale) sample(beats.finale.at + 0.6, cfg.finale === 'last' ? '最后一块' : '波浪')
    sample(build.end + 0.05, '拼好')
    sample(beats.reveal.end, '接缝消失')
    sample(total - 0.1, '结尾')
  } else if (fam.key === 'cards') {
    const seq = String(cfg.seq || 'fan')
    const finale = String(cfg.finale || 'hold')
    const endDur = finale === 'fill' || finale === 'pick' ? 1.25 : 0.5
    const k = (total - endDur - 0.3) / 5.0
    const t0 = 0.3
    // 通用五段：一 进场 / 第一次亮相，二 收拢，三 翻转换面，四 第二次展开（素材），五 停留
    const seg = (a: number, b: number): IntroBeat => ({ at: r3(t0 + a * k), end: r3(t0 + b * k) })
    if (seq === 'fan' || seq === 'circle' || seq === 'double' || seq === 'riffle' || seq === 'spring' || seq === 'waterfall' || seq === 'orbit' || seq === 'cut') {
      beats.open1 = seg(0, 1.25)
      beats.close = seg(1.55, 2.25)
      beats.flip = seg(2.25, 3.0)
      beats.open2 = seg(3.0, 4.05)
      beats.hold = seg(4.05, 5.0)
    } else {
      // 发牌 / 摊牌 / 网格 / 同花顺 / 升起 / 甩牌 / 旋转木马 / 金字塔：先摆好（背面）再翻开（直接就是素材）
      beats.deal = seg(0, 2.1)
      beats.reveal = seg(2.1, 4.0)
      beats.hold = seg(4.0, 5.0)
    }
    beats.finale = { at: r3(total - endDur), end: r3(total - (finale === 'fill' ? 0.2 : 0.05)) }
    if (hasTitle) title = finale === 'fill' ? { at: r3(beats.hold.at), end: r3(beats.finale.at + 0.3) } : { at: r3(beats.hold.at - 0.1), end: total }
    if (beats.open1) {
      cue('swipe', beats.open1.at + 0.1, -8, '扇开')
      cue('swipe', beats.close.at + 0.05, -10, '合上')
      cue('whoosh-cloth', beats.flip.at + 0.1, -8, '翻一下')
      cue('swipe', beats.open2.at + 0.08, -6, '再展开')
      cue('reveal', beats.open2.at + 0.5, -10, '素材亮出来')
      if (seq === 'riffle' && mode !== 'off') cue('page', beats.open1.at + 0.05, -10, '洗牌', 0.6)
    } else {
      const n = Math.min(6, Number(cfg.count) || 5)
      for (let i = 0; i < n; i += 1) cue(seq === 'throw' ? 'whoosh' : 'snap', beats.deal.at + ((i + 0.6) / n) * (beats.deal.end - beats.deal.at), -12, '发牌')
      for (let i = 0; i < Math.min(5, n); i += 1) cue('whoosh-cloth', beats.reveal.at + (i / Math.max(1, n)) * (beats.reveal.end - beats.reveal.at), -12, '翻牌')
    }
    if (finale === 'fill' || finale === 'pick') cue('whoosh', beats.finale.at + 0.1, -6, '抽出来推满')
    if (beats.open1) {
      sample(beats.open1.end - 0.05, '扇开')
      sample((beats.close.at + beats.close.end) / 2, '合上')
      sample((beats.flip.at + beats.flip.end) / 2, '翻转')
      sample(beats.open2.end, '换成素材')
    } else {
      sample(beats.deal.at + (beats.deal.end - beats.deal.at) * 0.5, '发牌')
      sample(beats.deal.end, '摆好')
      sample((beats.reveal.at + beats.reveal.end) / 2, '翻开')
      sample(beats.reveal.end, '亮出素材')
    }
    sample(beats.hold.end - 0.1, '停留')
    sample(beats.finale.at + (beats.finale.end - beats.finale.at) * 0.6, '结尾')
    sample(total - 0.06, '最后一帧')
  } else if (fam.key === 'walk') {
    // 地面大字：人从头走到尾（walk），镜头（cam）一直在动；text = 字出来的那一段（static 从 0 起就在），
    // finale:"fill" 留最后一段俯冲进字里、第一个素材铺满。标题就是地上的字，title 段 = 字开始出来 → 片尾。
    const reveal = String(cfg.reveal || 'static')
    const shot = String(cfg.shot || 'high')
    const crowd = String(cfg.crowd || 'forward')
    const fill = cfg.finale === 'fill'
    const endDur = fill ? r3(Math.min(1.5, total * 0.22)) : 0
    beats.walk = { at: 0, end: total }
    beats.cam = { at: 0, end: r3(total - endDur) }
    if (fill) beats.finale = { at: r3(total - endDur), end: r3(total - 0.12) }
    const t0 = reveal === 'static' ? 0 : shot === 'crane' ? total * 0.3 : crowd === 'gather' ? total * 0.36 : 0.5
    const want = reveal === 'static' ? 0 : reveal === 'wipe' ? Math.min(3.2, total * 0.5) : reveal === 'ink' ? Math.min(2.6, total * 0.4) : Math.min(1.6, total * 0.26)
    const text: IntroBeat = { at: r3(t0), end: r3(Math.max(t0, Math.min(total - endDur - 0.2, t0 + want))) }
    beats.text = text
    if (hasTitle) title = { at: text.at, end: total }
    const step = cfg.figure === 'winter' || cfg.floor === 'snow' ? 'footsteps-snow' : cfg.figure === 'office' ? 'heels' : 'footsteps'
    cue(step, 0.3, crowd === 'crowd' ? -14 : -16, '脚步', Math.min(4, total - 0.6))
    if (mode === 'normal' && total > 5.5) cue(step, 4.1, -18, '脚步', Math.min(3.5, total - 4.4))
    if (crowd === 'crowd' || crowd === 'gather') cue('murmur', 0.1, -24, '人声', Math.min(6, total - 0.3))
    const dur = text.end - text.at
    if (reveal === 'ink' && dur > 0) {
      // 和引擎同一个算法：第 k 个字在进度 k / n 开始出来（柔边 0.12，见 intro3d-walk.js 的 SOFT）
      const n = [...String(spec.title || '')].filter((c) => c.trim()).length + (spec.subtitle && spec.subtitle.trim() ? 1 : 0)
      const keep = Math.max(1, Math.min(n, mode === 'normal' ? 14 : 8))
      for (let i = 0; i < keep; i += 1) {
        const k = Math.round((i * (n - 1)) / Math.max(1, keep - 1))
        cue('tap', text.at + ((k / Math.max(1, n) + 0.06) / 1.12) * dur, -14 - (i % 2) * 2, '印字')
      }
    } else if (reveal === 'fade' && dur > 0) cue('reveal', text.at, -12, '字浮现')
    else if (reveal === 'wipe' && dur > 0) cue('whoosh-soft', text.at, -14, '字显出来', dur)
    if (shot === 'crane') cue('whoosh-soft', total * 0.12, -14, '镜头升起')
    if (fill && beats.finale) cue('zoom', beats.finale.at + 0.05, -8, '俯冲进字里')
    sample(0.35, shot === 'crane' ? '贴地' : '开场')
    if (dur > 0) {
      sample(text.at + dur * 0.5, '字出来一半')
      sample(text.end + 0.1, '字齐了')
    }
    sample(total * 0.5, '走过字')
    sample(total * 0.72, '行人')
    if (fill && beats.finale) sample(beats.finale.at + (beats.finale.end - beats.finale.at) * 0.5, '俯冲')
    sample(total - 0.06, '最后一帧')
  } else {
    // 快切：0.25 秒起，越切越快（accel）/ 匀速（even）/ 半拍黑（beat），留 1.6 秒给标题 + 定格
    const kind = String(cfg.kind || 'flash')
    const rhythm = String(cfg.rhythm || 'accel')
    const titleLen = hasTitle ? Math.min(1.8, total * 0.34) : 0.7
    const body: IntroBeat = { at: 0.15, end: r3(total - titleLen) }
    beats.body = body
    beats.end = { at: body.end, end: total }
    const span = body.end - body.at
    const slowFirst = kind === 'grid' || kind === 'cube' || kind === 'page' || kind === 'blinds' || kind === 'polaroid' || kind === 'burn' || kind === 'title'
    const gap0 = slowFirst ? 0.55 : 0.42
    const gap1 = slowFirst ? 0.32 : kind === 'strobe' ? 0.085 : 0.12
    let at = body.at
    let k = 0
    while (at < body.end - 0.05 && k < 60) {
      marks.push({ at: r3(at), media: k % M })
      const p = clamp((at - body.at) / span, 0, 1)
      const gap = rhythm === 'even' ? (gap0 + gap1) / 2 : rhythm === 'beat' ? 0.5 : gap0 + (gap1 - gap0) * Math.pow(p, 0.8)
      at += gap
      k += 1
    }
    // 最后一刀落在标题前：结尾停在最后一个素材上
    marks.push({ at: r3(body.end), media: k % M })
    if (hasTitle) title = { at: r3(body.end + 0.02), end: total }
    const per: Record<string, string> = { flash: 'snap', strobe: 'tick', punch: 'punch', whip: 'whip', glitch: 'glitch', burn: 'whoosh-soft', grid: 'pop', cube: 'swipe', page: 'page', slam: 'thud', zoom: 'zoom', blinds: 'swipe', split: 'swipe', black: 'beat-kick', shake: 'punch', title: 'snap', polaroid: 'shutter', slices: 'swipe' }
    const step = mode === 'normal' ? 1 : marks.length > 14 ? 2 : 1
    marks.slice(0, -1).forEach((m, i) => {
      if (i % step === 0) cue(per[kind] || 'snap', m.at, -10 - (i % 2) * 2, '一刀')
    })
    if (span > 1.6 && mode !== 'off') cue('riser', body.at + span * 0.45, -14, '铺垫', span * 0.55)
    cue(hasTitle ? 'title-hit' : 'impact', body.end + 0.02, -4, hasTitle ? '标题砸入' : '落定')
    const picks = [0.12, 0.3, 0.5, 0.7, 0.88].map((p) => marks[Math.min(marks.length - 2, Math.max(0, Math.round(p * (marks.length - 2))))])
    picks.forEach((m, i) => {
      if (m) sample(m.at + 0.06, `第 ${marks.indexOf(m) + 1} 刀${i === 0 ? '（开场）' : ''}`)
    })
    sample(body.end + 0.35, hasTitle ? '标题' : '落定')
    sample(total - 0.06, '最后一帧')
  }
  samples.sort((a, b) => a.t - b.t)
  cues.sort((a, b) => a.at - b.at)
  return { family: fam.key, total: r3(total), beats, marks, title, cues, samples: samples.slice(0, 12), notes }
}

/** 场景页面：三维片头引擎（ES 模块），参数在 MG.params.intro（素材在 params.__assets） */
export const INTRO_SCENE_HTML = [
  '<script type="module">',
  "import { mountIntro } from 'kb-mg://lib/mg/kit/intro3d.js'",
  'await mountIntro(MG.params.intro)',
  '</script>',
  ''
].join('\n')

/** 一个片头最多放几个素材（再多也看不过来，渲染还慢） */
export const INTRO_MAX_MEDIA = 16
