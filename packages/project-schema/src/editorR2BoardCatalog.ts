/**
 * 律动图文 · 讲解板（fx-er2-s3）的公开编号：卡片、背景、标记、两套风格包的选项。剪辑计划、素材面板和引擎共用。
 *
 * 两套视觉：
 * - studio「干货风」：石板灰 / 藏青这类沉稳底色上放带页眉的白卡，一种强调色贯穿全片（开场 / 数据 / 条文 / 流程 / 结尾）。
 * - board「白板风」：点格 / 横格 / 白卡纸上贴便签、写手写字、画手绘标记，人物收进页面一角的小相框。
 *
 * 条目（items）的写法，计划里和动效参数里一样：
 * - 每条一个字符串，或者 { text, sub, value, mark, say, markSay, out, outSay, who }；
 * - 字符串里「文字｜说明」带一行小字，「名称=数值」是数据，表格一行写「单元=单元=单元」（第一条是表头）；
 * - 开头写 ✓ / × / ○ / ★ / ~ 是这一条的标记：打勾、打叉、手绘圈、重点、橡皮擦擦掉；对话里「我：」开头是自己发的。
 */

/** [id, 名字, 分组, 视觉, 默认版式, 示例标题, 示例条目, 什么时候用] */
export type BoardCardRow = readonly [string, string, 'titles' | 'cards' | 'data' | 'demos', 'studio' | 'board', 'A' | 'B' | 'C', string, string, string]

export const BOARD_CARDS = [
  // ── 干货风 · A 叠在人物上 ──
  ['hook', '开场重话', 'titles', 'studio', 'A', '装修先别急着**交定金**', '准备装修的看过来', '片头第一句：一句话分两行，重点词下划线跟着话出现'],
  ['question', '开场设问', 'titles', 'studio', 'A', '每天走一万步，**真的够吗**？', '运动手环', '片头抛一个问题'],
  ['hook-num', '开场数字', 'titles', 'studio', 'A', '退租没拍照，押金常常说不清', '退租验房=7 处', '片头先亮一个数'],
  ['flip', '误区翻转', 'titles', 'studio', 'A', '信用卡只还最低额的注意', '只还最低就不算逾期；最低还款照样按天计息', '开头先摆一个常见误解，再翻过来'],
  ['term', '术语注解', 'cards', 'studio', 'A', '复利', '利息也开始生利息｜时间越长越明显；本金；利率；年限', '说到一个专业词：词、一句解释、几个组成部分依次亮起'],
  ['nameplate', '出镜名牌', 'titles', 'studio', 'A', '林教练', '体能训练师｜城市健身工作室；带课=8 年', '介绍自己是谁、凭什么讲'],
  ['quote', '一句点睛', 'cards', 'studio', 'A', '省钱不是少花，是**每一笔都花得明白**', '周会计 · 家庭理财咨询 9 年', '一句适合截图转发的话'],
  ['warn', '提醒条', 'titles', 'studio', 'A', '签租房合同前，先核对**房东身份和房产证**', 'risk', '风险、提醒、规定（kind 写 risk / info / law）'],
  ['chapter', '分段标题', 'titles', 'studio', 'A', '买二手车，先把这四项查清', '第；3；部分', '长视频切段'],
  // ── 干货风 · B 上卡下人 ──
  ['number', '核心数字', 'data', 'studio', 'B', '一套小户型翻新，要多久', '工期=45 天；拆改；水电；★软装进场', '一个关键数：天数、金额、比例、人数'],
  ['num-compare', '前后对照', 'data', 'studio', 'B', '换了一款套餐，每月差在哪', '原来套餐=128 元；新套餐=59 元；每月省下=69 元', '两个数放一起比、改之前和改之后'],
  ['percent', '占比圆环', 'data', 'studio', 'B', '久坐上班族的颈椎', '有不适=64%；每三个人里，就有两个；多数人没当回事', '占比、比例'],
  ['bars', '横条排行', 'data', 'studio', 'B', '租房最在意的，排第三的是它', '通勤时间=41%；房租价格=29%；★采光朝向=18%；房东好沟通=12%', '几项排个高低'],
  ['timeline', '时间节点', 'demos', 'studio', 'B', '护照办下来，要过这几关', '第 1 天｜网上预约；第 3 天｜现场采集；第 7 天｜审批通过；★第 10 天｜邮寄到家', '日期、期限、阶段'],
  ['table', '横向对比表', 'data', 'studio', 'B', '电动车和燃油车，看这 4 项', '项目=电动车=燃油车；每公里花费=约 0.1 元=约 0.6 元；保养频次=低=高；长途补能=要规划=随时加；★上牌限制=少=多', '几样东西逐项比；行多自动翻页或换全屏'],
  ['compare', '误解与真相', 'cards', 'studio', 'B', '冬天洗冷水澡', '以为=越冷越能增强抵抗力；其实=体质弱的人反而容易着凉', '「大家以为……实际上……」'],
  ['formula', '算账拆解', 'data', 'studio', 'B', '税后 9000，房贷能还多少', '税后收入=9,000 元；日常开销=-3,200 元；应急储蓄=-1,000 元；保险=-400 元；可承受月供=4,400 元', '一笔账一步步算出来'],
  ['doc', '条文摘录', 'cards', 'studio', 'B', '使用说明 · 第 5 条', '充电时请使用原装充电器，**环境温度不超过 35℃**。长期不用请保持半电量存放。｜某品牌扫地机说明书（示例）', '引用说明书、规定、合同原文，按口播顺序标出'],
  ['shot', '截图圈点', 'demos', 'studio', 'B', '先找到这个开关', '在设置里关掉自动续费', '截图、账单、App 页面（带素材）'],
  ['chat', '对话复述', 'demos', 'studio', 'B', '学员 · 小周', '我每天跑五公里，体重一个月没动；是不是该换成跳绳？；我：先别换，把一周三餐拍给我看看', '复述别人的原话、聊天记录'],
  ['steps', '分步指引', 'demos', 'studio', 'B', '手机进水了，按这 **3** 步来', '立刻关机｜别再按键试开机；擦干后静置｜开口朝下放通风处；送修检测｜24 小时内处理最好', '分几步、怎么做'],
  ['checklist', '对照打勾', 'cards', 'studio', 'B', '出门旅行前，这 5 项查了吗', '✓证件拍照存手机；✓订好第一晚住处；×行李塞满不留空；✓充电宝不超 100Wh；×现金一分不带', '让观众对照自己查一遍'],
  ['flow', '流程链', 'demos', 'studio', 'C', '猫咪突然不吃饭，按这个顺序查', '看看饭盆｜是不是换了粮；摸摸肚子｜有没有胀气；观察排便｜两天没拉要警惕；带去医院｜别自己喂药', '有先后顺序的流程（全屏讲解）'],
  ['qa', '留言答疑', 'cards', 'studio', 'B', '刚租的房子墙上发霉，能让房东处理吗？', '先拍照留存，写明发现日期；在聊天里明确提出维修；约好期限，没处理再协商退租', '回答观众提问'],
  ['end', '结尾划重点', 'titles', 'studio', 'C', '新手学游泳，记住 3 件事', '先学憋气再学换气；每次下水先热身；不在深水区单独练', '结尾收束（全屏）'],
  ['trio', '三件套', 'demos', 'studio', 'B', '资料交给我，一口气出三样', '提纲；对照表；问答', '一句话里点了三样东西'],
  ['savescore', '省时提分', 'data', 'studio', 'B', '时间省下来，分数也上去了', '时间；精力；分数=68→91', '先说省了什么，再说提高了多少'],
  ['line', '趋势折线', 'data', 'studio', 'B', '一周睡眠时长', '周一=6.1；周二=6.8；周三=5.9；周四=7.2；周五=6.5；周六=8.3；★周日=8.9', '几个时间点连成走势'],
  // ── 白板风 ──
  ['top-card', '顶部横幅', 'titles', 'board', 'A', '问题**不在设备**', '而是你；~买新相机；+ 多拍', '开头一句重话，人物全屏、顶上挂一条横幅'],
  ['strike', '改写一笔', 'demos', 'board', 'B', '拍好照片的**诀窍**', '换器材；+ 练构图；诀窍从来不是换器材，而是多练构图', '「不是 A，是 B」'],
  ['list', '清单条', 'cards', 'board', 'B', '早起成功的 **3 个前提**', '前一晚定好闹钟位置；○睡前不碰手机；起床先喝水', '「有几件事」「第一第二」，可逐项打勾打叉'],
  ['note-wall', '便签阵', 'cards', 'board', 'B', '背单词的 **4 个小招**', '✓每天固定时间；例句比释义重要；○出声读；隔天复习', '几件并列的事，一张便签一件'],
  ['step', '单步讲解', 'demos', 'board', 'B', '第一步', '1；先拍最简单的；别纠结；光线；角度；这些细节', '「第一步 / 第二步」，每步一页'],
  ['board-chat', '问答气泡', 'demos', 'board', 'B', '和 AI 对话的**节奏**', '我：先给一个任务；AI：给出草稿；不满意 → 再追问', '讲一来一回的对话'],
  ['board-compare', '左右对照', 'cards', 'board', 'B', '纸质书 vs **电子书**', '纸质书=记得牢；纸质书=占地方；电子书=随身带；电子书=能搜索；★电子书=一年多读 6 本', '「以前和现在」「A 和 B」'],
  ['board-number', '大号数字', 'data', 'board', 'B', '每天多出来的**时间**', '刷手机时间减少=70%；以前=150 分钟；现在=45 分钟', '一个数字、倍数、百分比'],
  ['board-shot', '贴图说明', 'demos', 'board', 'B', '我的**打卡记录**', '连续坚持 30 天', '指着一张截图说（带素材）'],
  ['board-quote', '整页金句', 'cards', 'board', 'B', '慢慢来，**反而快**', '', '一句话写满一页'],
  ['mindmap', '主题发散', 'demos', 'board', 'B', '好习惯', '容易开始；看得见进步；有人监督', '一个主题分几个方面（note 写一句手写补充）'],
  ['comment', '留言回复', 'cards', 'board', 'B', '大家问得**最多**的', '阿杰：零基础多久能学会？=1.3w；作者回复：每天半小时，三个月能入门', '「有人在评论里问……」'],
  ['outro', '收尾提问', 'titles', 'board', 'B', '你最想改掉哪个习惯？', '留言说说；question；heart', '结尾向观众提问（口播里真问了才用）']
] as const satisfies readonly BoardCardRow[]

export const BOARD_SURFACES = [
  ['grid', '方格纸'],
  ['ruled', '横格纸'],
  ['dot', '点格纸'],
  ['kraft', '牛皮卡纸'],
  ['cork', '软木告示板'],
  ['blank', '白卡纸'],
  ['carbon', '石板灰底'],
  ['ocean', '藏青底'],
  ['pine', '松烟绿底'],
  ['ivory', '燕麦白底']
] as const

export const BOARD_MARKS = [
  ['ring', '圈画'],
  ['wave', '波浪线'],
  ['arrow', '指向箭头'],
  ['highlight', '荧光笔'],
  ['stroke', '划掉'],
  ['erase', '橡皮擦'],
  ['check', '勾选'],
  ['cross', '叉号'],
  ['bulb', '灯泡'],
  ['question', '问号'],
  ['exclaim', '感叹号'],
  ['star', '星星'],
  ['fire', '火苗'],
  ['heart', '爱心'],
  ['bolt', '闪电'],
  ['eyes', '眼睛'],
  ['stamp', '圆章'],
  ['badge', '矩形印章'],
  ['tape', '胶带'],
  ['clip', '回形针'],
  ['pin', '图钉'],
  ['tag', '栏目标签'],
  ['pulse', '心电线']
] as const

// ── 干货风的风格包 ──
export const STUDIO_ACCENTS = [
  ['gold', '蜂蜜黄'],
  ['jade', '薄荷绿'],
  ['azure', '钴蓝'],
  ['wine', '莓果红'],
  ['coral', '柿子橙'],
  ['silver', '石墨灰']
] as const
/** 干货风的底色（surface 里的四个） */
export const STUDIO_BASES = [
  ['carbon', '石板灰'],
  ['ocean', '藏青'],
  ['pine', '松烟绿'],
  ['ivory', '燕麦白']
] as const
export const STUDIO_FINISHES = [
  ['paper', '白卡页眉'],
  ['glass', '磨砂半透'],
  ['line', '描边框'],
  ['slab', '厚底卡（底边色条）']
] as const
export const STUDIO_TITLE_FONTS = [
  ['sans', '黑体'],
  ['serif', '宋体（粗）'],
  ['elegant', '细宋体（留白多）']
] as const
export const BOARD_NUMBER_FONTS = [
  ['barlow', '窄体'],
  ['oswald', '粗窄体'],
  ['bebas', '海报体'],
  ['serif', '衬线数字']
] as const
export const STUDIO_MOTIONS = [
  ['rise', '上移淡入'],
  ['mask', '遮罩升起'],
  ['slide', '侧滑'],
  ['scale', '轻缩放'],
  ['wipe', '从左擦开']
] as const
export const STUDIO_SUBS = [
  ['shadow', '白字投影'],
  ['bar', '半透明底条'],
  ['outline', '细描边'],
  ['lowkey', '小字低调']
] as const
export const STUDIO_TAGS = [
  ['bar', '方点'],
  ['chip', '描边胶囊'],
  ['line', '上划线'],
  ['none', '不显示']
] as const
/** 六套推荐组合：[id, 名字, surface, accent, finish, titleFont, numberFont, entrance, subStyle, tag] */
export const STUDIO_PRESETS = [
  ['slate', '石板钴蓝', 'carbon', 'azure', 'paper', 'sans', 'bebas', 'wipe', 'bar', 'chip'],
  ['navy', '藏青蜂蜜', 'ocean', 'gold', 'line', 'serif', 'barlow', 'rise', 'outline', 'line'],
  ['ember', '松烟柿橙', 'pine', 'coral', 'slab', 'sans', 'oswald', 'scale', 'shadow', 'bar'],
  ['oat', '燕麦薄荷', 'ivory', 'jade', 'paper', 'elegant', 'serif', 'mask', 'lowkey', 'chip'],
  ['berry', '藏青莓果', 'ocean', 'wine', 'glass', 'sans', 'oswald', 'slide', 'shadow', 'line'],
  ['graphite', '松烟石墨', 'pine', 'silver', 'line', 'serif', 'bebas', 'mask', 'bar', 'bar']
] as const

// ── 白板风的风格包 ──
/** 白板风的纸（surface 里的六个） */
export const BOARD_PAPERS = [
  ['grid', '方格纸'],
  ['ruled', '横格纸'],
  ['dot', '点格纸'],
  ['kraft', '牛皮卡纸'],
  ['cork', '软木告示板'],
  ['blank', '白卡纸']
] as const
export const BOARD_PALETTES = [
  ['classic', '文具盒'],
  ['macaron', '汽水糖'],
  ['retro', '旧报纸'],
  ['contrast', '荧光'],
  ['morandi', '灰调'],
  ['mono', '黑白']
] as const
export const BOARD_TITLE_FONTS = [
  ['marker', '马克笔（霞鹜漫黑）'],
  ['kuaile', '快乐体（圆润俏皮）'],
  ['douyin', '粗圆体（粗壮醒目）']
] as const
export const BOARD_HAND_FONTS = [
  ['longcang', '龙藏体（潦草）'],
  ['mashan', '马善政（毛笔楷）'],
  ['xingshu', '智莽行（行草）'],
  ['kuaile', '快乐体（工整可爱）']
] as const
export const BOARD_FRAMES = [
  ['tape', '胶带角'],
  ['clip', '长尾夹'],
  ['photo', '白边相片'],
  ['drawn', '手绘框'],
  ['plain', '细墨线']
] as const
export const BOARD_NOTES = [
  ['tape', '透明胶'],
  ['sticky', '自粘便签'],
  ['pin', '按钉'],
  ['masking', '和纸胶'],
  ['torn', '撕页'],
  ['fold', '卷角'],
  ['clip', '长尾夹'],
  ['mix', '随机混搭']
] as const
export const BOARD_MOTIONS = [
  ['pop', '弹出'],
  ['slide', '侧滑贴上'],
  ['drop', '从上落下']
] as const
export const BOARD_SOUNDS = [
  ['marker', '马克笔'],
  ['pencil', '铅笔'],
  ['synth', '合成音']
] as const
/** 六套推荐组合：[id, 名字, surface, palette, titleFont, handFont, frame, note, entrance, sound] */
export const BOARD_PRESETS = [
  ['desk', '书桌速记', 'dot', 'classic', 'douyin', 'kuaile', 'plain', 'masking', 'slide', 'pencil'],
  ['zine', '旧报剪贴', 'grid', 'retro', 'marker', 'xingshu', 'clip', 'torn', 'drop', 'pencil'],
  ['candy', '汽水便签', 'ruled', 'macaron', 'kuaile', 'longcang', 'tape', 'fold', 'pop', 'marker'],
  ['neon', '荧光工作墙', 'blank', 'contrast', 'douyin', 'mashan', 'drawn', 'pin', 'pop', 'marker'],
  ['kraftgrey', '牛皮灰调', 'kraft', 'morandi', 'marker', 'kuaile', 'photo', 'sticky', 'drop', 'pencil'],
  ['corkmono', '软木黑白', 'cork', 'mono', 'marker', 'longcang', 'clip', 'mix', 'slide', 'marker']
] as const
/** 改版前的推荐组合 id → 现在的组合（旧工程、旧计划里写的 preset 照样能用） */
export const BOARD_PRESET_ALIAS: Readonly<Record<string, string>> = {
  classic: 'slate',
  midnight: 'navy',
  forest: 'ember',
  ivory: 'oat',
  coral: 'berry',
  silver: 'graphite',
  notes: 'desk',
  journal: 'zine',
  dots: 'candy',
  corkboard: 'neon',
  morandi: 'kraftgrey',
  mono: 'corkmono'
}

export type BoardCardId = (typeof BOARD_CARDS)[number][0]
export type BoardMarkId = (typeof BOARD_MARKS)[number][0]
export const BOARD_EFFECT_ID = 'fx-er2-s3'
/** 白板风的卡（其余是干货风） */
export const BOARD_WHITE_CARDS: ReadonlySet<string> = new Set(BOARD_CARDS.filter((c) => c[3] === 'board').map((c) => c[0]))
