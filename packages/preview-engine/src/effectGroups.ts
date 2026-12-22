/**
 * 视频效果面板的「按作用分类」。
 *
 * 效果定义上的 `category`（layout / template / wanggan / talk / motion / viral …）是**按来历**分的：
 * 哪一批做的、走哪条注册通道。它还带着行为语义（能不能打关键帧、要不要加淡入淡出包络、AI 的 add_color
 * 只认哪几类），不能动。可按来历分，面板上就是「排版 619 款」「分屏 275 款」这种一个分类几百个、
 * 里面清单 / 对比 / 金句 / 片尾混在一起的局面，找东西只能一页页翻。
 *
 * 这里在面板这一层另起一套**按实际作用**的分组（卡点、入场、运镜、分屏、画中画、人物＋素材、清单、对比、
 * 金句、问答、片尾…），只决定「在面板哪一栏出现」：
 * - 不改 `category`，不改 id（id 存在工程里），收藏照常按 id；
 * - 「基础效果」（能打关键帧的那一大类）和「自定义」保持原样；
 * - 每个效果只进一栏，规则按顺序匹配，先中先得（排版类先看用途 —— 片尾、对比、问答、金句、步骤、清单 ——
 *   再看形式 —— 字幕条、界面、关键词、标题、拼贴 —— 最后按人物＋素材 / 生活 Vlog 兜底）。
 *
 * 自检：tmp-audit/effect-groups-check.cjs 打印每栏数量和每栏样例。
 */
import type { EffectAssetDef } from './effects'

export type EffectPanelGroupId =
  | 'fg-eb1'
  | 'fg-eb2'
  | 'fg-eb3'
  | 'fg-eb4'
  | 'fg-eb5'
  | 'fg-eb6'
  | 'fg-eb7'
  | 'fg-eb7p'
  | 'fg-eb7k'
  | 'fg-eb7h'
  | 'fg-eb7t'
  | 'fg-er1'
  | 'fg-er2'
  | 'fg-glass'
  | 'fg-aidepth'
  | 'fg-er1reels'
  | 'fg-editor10vlog'
  | 'fg-editor17'
  | 'fg-editor10half'
  | 'fg-editor2track'
  | 'fg-editor2soft'
  | 'fg-editor19'
  | 'fg-editor15'
  | 'fg-beat'
  | 'fg-enter'
  | 'fg-camera'
  | 'fg-light'
  | 'fg-split'
  | 'fg-pip'
  | 'fg-host'
  | 'fg-showcase'
  | 'fg-photos'
  | 'fg-cascade'
  | 'fg-keyword'
  | 'fg-points'
  | 'fg-textmask'
  | 'fg-caption'
  | 'fg-title'
  | 'fg-list'
  | 'fg-steps'
  | 'fg-compare'
  | 'fg-quote'
  | 'fg-chat'
  | 'fg-product'
  | 'fg-collage'
  | 'fg-ui'
  | 'fg-ending'
  | 'fg-vlog'
  | 'fg-face'
  | 'fg-track'

export type EffectPanelGroup = { id: EffectPanelGroupId; label: string; desc: string }

/** 左栏顺序：先「让画面动起来」的，再「版式」，再按内容用途，最后人脸 / 跟踪这类工具型 */
export const EFFECT_PANEL_GROUPS: readonly EffectPanelGroup[] = [
  {
    id: 'fg-eb1',
    label: '人物聚焦',
    desc: '画面效果：圆形聚焦、压暗竖排重点词、人物聚焦光圈、情绪暗角 / 下沉、悬疑推近、反应色闪、四分屏、并列句多窗、心形羽化窗、DV、回忆、倒带、日剧暖调、缩小人物巨字、四周铺素材。'
  },
  {
    id: 'fg-eb2',
    label: '人像排版',
    desc: '口播排版：外框标题版、圆头像标题版、上下分屏、三段条带、斜切三段、抠像描边换底、巨字在人后、圆形环绕、四角巨字、透视卡、窗口大小互换、撕纸边窗、杂志拼贴。'
  },
  {
    id: 'fg-eb3',
    label: '多层版式',
    desc: '五种剪辑风格的版式：方格纸背景、上下分屏（缩略展示 / 单张 / 水平滑动）、人下方叠加区、跟头摇晃、背后素材（从人身后飞出）、主画面移出 / 推移 / 收进窗口、动效剪辑（按镜头表连续变形）。'
  },
  {
    id: 'fg-eb4',
    label: '插画叙事',
    desc: '不出镜视频版式：说话的鱼（纸上蓝色网点版画的鱼，嘴巴跟着字幕一张一合，字幕 / 素材 / 关键词按鱼的姿势各占一块）。'
  },
  {
    id: 'fg-eb6',
    label: '宣传展示',
    desc: '宣传片版式：剪辑前后对比（左原片、右成片、下时间线录屏）、作品轮播墙（多个视频 / 产品在倾斜的作品墙上滚着播，一个个飞到正中当主角）。'
  },
  {
    id: 'fg-eb5',
    label: '节奏快切',
    desc: '快切短片风格：疯狂快闪（背景保持原画，只有抠出来的人在变：每一刀换一种人像滤镜、刀口白闪，人身上长出剪影回声 / 眼睛条窗 / 银框换色 / 横切错位，标题夹在背景和人之间）；涂抹滤镜框（画面中间一块手绘涂抹边的框换一种滤镜，21 种）；卡点换滤镜（同一个框踩拍点轮着换）；12 种卡点风格（胶片闪切、霓虹描边、数码故障、漫画分格、镜像万花筒、格子快闪、瑞士网格、动漫冲击、双色波普、复古录像、像素街机、孔版印刷，一条盖住整段快切）。'
  },
  {
    id: 'fg-eb7',
    label: '三维动效',
    desc: '三维科普元件：真实贴图的太阳、八大行星和月球（光照、晨昏线、大气辉光，地球带夜面灯光和云层，土星带光环），叠在任意画面上，可以由小变大 / 飞进来 / 渐显，带名字标签。'
  },
  {
    id: 'fg-eb7p',
    label: '三维动效 · SaaS 网页动效',
    desc: ' SaaS 产品宣传片零件（高端官网动效风：近黑底 + 极光、玻璃卡片、边框流光、大字逐词由模糊变清晰、界面窗口 3D 立正、macOS 光标点击）：文字标题、界面组件（命令面板、通知、表单、看板、AI 对话…）、数据图表、流程与 AI、卡片版块（便当格、价格、口碑…）、设备展示（笔记本 / 手机 / 浏览器，放自己的产品截图）、背景、转场与点缀，一百多款；同一批也在动效窗口「SaaS 网页动效」。'
  },
  {
    id: 'fg-eb7k',
    label: '三维动效 · 发布会大字',
    desc: '发布会式零件（留白 + 大字 + 克制：浅灰 / 纯黑底，大字逐字从模糊里浮出、逐字往上散去，反色胶囊、蓝紫橙 AI 渐变）：大字文字（产品名登场、一句大字、短句接力、滚轮词、胶囊词、大数字、划掉改写、逐字点亮、前后对比、穿过大字、落版）、MG 演示（熬夜时钟、工序清单、AI 自动完成、一句话指令、AI 剪时间线、去口癖波形、自动字幕、时间对比条、照片长成满屏、缩略图墙、导出完成、功能三连）、背景与转场；同一批也在动效窗口「发布会大字」。'
  },
  {
    id: 'fg-eb7h',
    label: '三维动效 · 青柠手绘',
    desc: '孔版手绘 MG 零件（青柠绿底 + 奶油黄块面 / 剪纸大字 + 错开的玫红描边 + 薄荷线稿，沸腾线、四角星、孔版颗粒，不用渐变）：大字文字（片名登场、一句大字、关键词贴纸、大数字、清单、左右对比、章节页、落版）、MG 演示（代码窗、代码变视频、剪辑时间线、仓库卡、星数柱状图、增长曲线、流程、智能体循环、一句话指令、命令行、按文字剪、许可证、对比表、图层、功能三连）、背景与转场（手绘内框底、涂鸦底、圆团盖过、斜条推过、撕纸、角标）；同一批也在动效窗口「青柠手绘」。'
  },
  {
    id: 'fg-eb7t',
    label: '三维动效 · 3D 科技金融卡',
    desc: ' 3D 演示卡（真透视的厚玻璃 / 白瓷卡、立体柱、K 线、芯片、HBM 堆叠、时间刻度尺，科技青紫、金融金绿）：每张卡一条效果，拿下面的口播画面按「版式」排（整屏舞台、侧边浮卡、对半分屏、主画面缩成角落小窗……，主画面自动去黑边、按人脸取景），另有主画面底板（两张卡之间只有口播时铺）；同一批卡片也在动效窗口「3D 科技金融卡」。'
  },
  {
    id: 'fg-editor10vlog',
    label: '日常 Vlog',
    desc: '旅行影像风格1。日常 Vlog 正片组件，涵盖轻字幕、生活素材、时间跳跃、环境声提示、日记章节、出行、做饭家务和街景观察。'
  },
  {
    id: 'fg-editor17',
    label: '案件解读 · 法律案件解读',
    desc: '案卷拼贴。正讲、匿名人物与建筑、文书示意、时间轴、算式、分支和裁决。文书与标注可逐项改字。'
  },
  {
    id: 'fg-editor10half',
    label: '半长篇幅剪辑',
    desc: '旅行影像风格10–14（信息图财经台、拼贴手账、手绘剪辑台、白棚测评、杂志社论）。一条效果盖住整段口播，每种风格自己的版式、关键词摆法、入场和演示卡，9:16 字幕在距底部三分之一。'
  },
  {
    id: 'fg-editor2track',
    label: '跟头口播',
    desc: '人像排版风格24–28（爆款开场、棚拍霓虹、心理实验室、封面工坊、习惯打卡）。主画面整屏按头跟踪轻晃、关键词进来推一下；关键词在人后头顶或头侧，字幕在胸前，MG 叠在主画面或全屏，B-roll 全屏，转场只有硬切、推入、甩镜。'
  },
  {
    id: 'fg-editor2soft',
    label: '头部跟踪素净版',
    desc: '人像排版风格29–33（留白细字、宋体手札、冷光细线、淡彩手记、编号极简）。主画面整屏跟着头运镜、关键词进来小幅缩放；主画面上只有文字和透明 MG（不插视频 / 图片），字白色或偏淡的颜色、可淡发光，没有底纹和描边，画面偏白时自动加淡阴影；字幕在胸前；B-roll、全屏 MG 可用可不用；转场只有硬切、推入、甩镜。'
  },
  {
    id: 'fg-editor19', label: '人物叙事 · 高级口播2',
    desc: '沉浸换景、冷暖反转、追踪解谜、分身对谈、城市画报、表情重音、情绪天气、悬疑变调、错位消失。每套含整片编排和独立场景动作。'
  },
  {
    id: 'fg-editor15',
    label: '高级感口播',
    desc: '叙事排版「高级感口播」风格1–17（象牙香槟、月白青瓷、雾蓝铅字、赭石光谱、银线几何、圆窗苔绿、方窗素纸、正中字阵、报头排版、终端代码、手账批注、瑞士网格、霓虹招牌、片头字卡、公式推导、地铁导视、竖排题跋）。素净版：主画面整屏跟着头运镜、关键词进来小幅缩放；主画面上只有文字和透明细线 MG，没有底纹和描边，偏亮画面只加阴影不压暗；字幕在胸前；风格1、3–5 可用全屏 MG / B-roll，风格2 没有全屏段，风格6、7 没有全屏段、讲到演示时主画面缩成圆 / 方小窗，风格8–17 跟踪点锁在画面正中、主画面上只有字（9–17 每种一套自己的字排法和 MG 页）、MG 只放全屏硬切进出；转场只有硬切、推入、甩镜。'
  },
  {
    id: 'fg-er1reels',
    label: '播客与看房',
    desc: '简约演示风格10，36 款。原有九款之外，A 组字幕花字、B 组实拍插入、C 组房产信息各九款。'
  },
  {
    id: 'fg-aidepth',
    label: '蓝阶实验室',
    desc: '简约演示风格9（淡蓝 + 白的直角切边立体卡，AI 科普）：冰蓝演示台 20 款（纯配音时铺底）、人像展台 20 款（口播画面收进倾斜立体卡）、立体素材卡 20 款（图片 / 视频装进立体卡，避开人脸）、蓝光过场 20 款，另有最早的演示台、侧卡、五层结构和能量脉冲；同一批的标题卡、层叠结构、对照、流程、数据、技术图解在动效窗口「蓝阶实验室」。'
  },
  {
    id: 'fg-glass',
    label: '雾面玻璃',
    desc: '简约演示风格8。实景磨砂、景深素材、A/B 玻璃对照和柔焦标题。'
  },
  {
    id: 'fg-er1',
    label: '简约演示',
    desc: '整片风格：1 素白讲述（干净正式的口播，字幕 / 关键词 / 单素材 / 多素材 / 背景 / 情绪元素各三十多种零件按编号挑，字不描边、颜色不艳）；2 光影叙事（电影调色 + 2.5D 视差推镜，人身后的大字关键词 / 数字逐字升起，引语页、电影感素材插入、快推、姓名条）；3 双色海报（奶油纸 + 两色油墨的复古印刷海报风，人剪成贴纸 / 装进手绘画框，每句换站位，字幕是海报字动画；零件单独在动效窗口「双色海报」五类）；4 霓光快剪（开场缩小入场、全程推拉，发光字幕逐字往上弹、重点词大黄字，上下两块的视频钩子，素材从上下弹入，甩镜 / 飞出 / 人物飞入 / 放大抖动转场）。'
  },
  {
    id: 'fg-er2',
    label: '律动图文',
    desc: '整片风格：1 规整律动（背景一直流动，口播装在圆角画框里每句规整换位，关键词 / 素材让出整齐的格子，支持 MG 演示和信息卡，动效窗口「规整律动」可独立使用）；2 便利签（纸面背景 34 种，关键词 / 笔记 / 流程 / 数据 / 素材在纸上手绘出来，口播缩成圆形 / 方形小窗，关键句推近；没有真人时用 MG 演示 + AI 配音；零件单独在动效窗口「便利签」组）；3 讲解板（专业讲解 / 手作白板，支持人物窗、分镜卡片及无真人配音；另有独立的人物小窗、推近、轻震、板面展开和字幕底带）；4 财经 Reels 3D（整片、30 套人物排版；金融卡片在动效窗口）；5 白卡讲解（Reels 讲解口播：顶部白卡钩子、暖纸面分屏 + 圆角人物窗、✓ / ✗ 清单逐条弹出、配图铺满 + 左下人物小窗 + 标签条、人名条、结尾行动卡；另有独立的纸面分屏、配图小窗、重点推近和字幕胶囊）。'
  },
  { id: 'fg-beat', label: '卡点节奏', desc: '跟着音乐拍点闪、切、换层：冲击缩放、闪白、几何块遮罩、蒙版快切、小窗卡点、色彩分割、万物生长。配合「音频节拍检测」打的卡点用。' },
  { id: 'fg-enter', label: '入场揭示', desc: '画面怎么出现：擦除、展开、弹入、落下、翻转、百叶、中缝开幕、遮罩滑入、抠像主体入场。单个片段的进场 / 出场。' },
  { id: 'fg-camera', label: '运镜动感', desc: '假装摄影机在动：缓推、急推急拉、甩镜、手持晃、震动、呼吸缩放，以及速度线、集中线、残影分身这类速度感。' },
  { id: 'fg-light', label: '光效氛围', desc: '加在画面上的光和质感：扫光、光晕漏光、聚光、粒子、雨雪、压暗、胶片烧灼、故障、VHS、漫画网点、颗粒、抠像发光描边。' },
  { id: 'fg-split', label: '分屏拼接', desc: '几何分屏：二分、三分、四宫格、九宫格、斜切、竖条、百叶、折线、阶梯、杂志拼版。多段素材同屏，不需要人物。' },
  { id: 'fg-pip', label: '画中画·头像', desc: '人物放进小窗 / 头像：圆头像、方窗、胶囊、菱形、六边形、小窗收缩、样机框、环绕画中画。' },
  { id: 'fg-host', label: '人物＋素材·分区', desc: '口播出镜，人物和素材各占一块：上下 / 左右半屏、渐隐柔分、人物滑开让位、插入素材、斜切分区、画中画配图。' },
  { id: 'fg-showcase', label: '人物＋素材·展示卡', desc: '人物旁边放一张张素材卡：侧栏、上方 / 下方卡片、轮播、双卡三卡、扇形、拍立得散卡、白面板配图。讲解、带货、知识类最常用。' },
  { id: 'fg-photos', label: '口播配图', desc: '整屏口播的同时在一侧 / 底部 / 角落摆几张配图：右列三图、底部三图、白面板配图、四宫格配图、角落配图加地点条。' },
  { id: 'fg-cascade', label: '人物＋素材·依次推入', desc: '几张素材卡错开时间一张接一张推进来：顶三错开、四面围入、阶梯三卡、上栏依次左入、多轨抽卡 / 滑入卡片。' },
  { id: 'fg-keyword', label: '人物＋关键词', desc: '人物周围飘关键词：关键词环绕、气泡、胶囊、标签云、徽章、斜向标签。适合把一句话的重点词顶出来。' },
  { id: 'fg-points', label: '口播要点', desc: '人物出镜 + 要点清单：黄笔刷「重点来了」、编号条、对勾三条、大数字要点、今日清单、并列句动画。' },
  { id: 'fg-textmask', label: '文字遮罩·大字', desc: '字里有画面、字在人后、巨字压人、镂空大字、字内彩色字外黑白、文字揭示、文字隧道 / 文字墙。' },
  { id: 'fg-caption', label: '字幕条', desc: '字幕本身做成包装：黑底双行、斜排笔刷、黄色毛边纸块、胶囊字幕、竖排字幕、逐字面板、播客字幕条。' },
  { id: 'fg-title', label: '标题开场', desc: '开场标题、章节卡、大标题横幅、大数字、海报式大字、栏目名。片头和段落开头用。' },
  { id: 'fg-list', label: '清单要点', desc: '把几条内容列出来：打勾清单、编号要点、干货技巧、图标清单、并列句、总结便签、书单片单。' },
  { id: 'fg-steps', label: '步骤时间轴', desc: '有先后的：三步搞定、步骤卡、时间轴、行程日程、路线地图、进度条、课程目录。' },
  { id: 'fg-compare', label: '对比', desc: '两样放一起比：前后对比、过去 / 现在、A / B 方案、VS、妆前妆后、滑动对比。' },
  { id: 'fg-quote', label: '金句引言', desc: '一句话撑满画面：金句、引号引言、诗句短句、语录、宣言、手写寄语。' },
  { id: 'fg-chat', label: '问答对话', desc: '问答、聊天气泡、评论区、弹幕、提问框、投票、嘉宾对话、反应分屏。' },
  { id: 'fg-product', label: '好物·穿搭美妆', desc: '带货和种草：好物推荐、卖点胶囊、测评、开箱、产品讲解，以及穿搭单品、妆容细节、护肤步骤。' },
  { id: 'fg-collage', label: '拼贴相册', desc: '多张照片的生活感排版：拍立得、照片墙、瀑布流、撕纸胶带、手账散贴、胶片条、轮播叠卡、书本相框。' },
  { id: 'fg-ui', label: '播放器·界面', desc: '假装是某个界面：音乐 / 视频播放器、REC 录制框、直播界面、TikTok 界面、搜索框、手机样机、底部进度。' },
  { id: 'fg-ending', label: '片尾关注', desc: '结尾：感谢观看、点赞评论关注、下期见、互动按钮、片尾关注卡。' },
  { id: 'fg-vlog', label: '生活 Vlog', desc: '旅行、美食、城市、日常记录的整套图文版式（日程胶囊、三行图文、底栏三图、取景标签…）。' },
  { id: 'fg-face', label: '人脸美颜', desc: '跟着脸走的美颜、妆容和变形：磨皮瘦脸大眼、口红腮红、大头小头、哈哈镜。' },
  { id: 'fg-track', label: '跟踪打码', desc: '平面 / 人脸跟踪、打码、屏幕替换、跟踪标注、防抖锁机位、人脸贴纸、横屏转竖屏跟人裁。' }
]

const GROUP_IDS = new Set<string>(EFFECT_PANEL_GROUPS.map((group) => group.id))

export function isEffectPanelGroup(id: string): id is EffectPanelGroupId {
  return GROUP_IDS.has(id)
}

// ── 不是排版模板的那些：按 id 逐个点名（数量有限，点名比猜规则准）──────────────

const BY_ID: Record<string, EffectPanelGroupId> = {}
const put = (group: EffectPanelGroupId, ids: string): void => {
  for (const id of ids.split(/\s+/).filter(Boolean)) BY_ID[`fx-${id}`] = group
}

put(
  'fg-beat',
  `split-circle-open split-angular-sweep split-beat-layer-flash split-panel-beat split-grow split-vlog-cut split-pip-beat
   split-rand-pop split-rand-pop-face mask-beats color-split silhouette-flash punchzoom beatzoom flashwhite beatflash strobe
   impactflash whitehit beatdim hitzoom glitchcut redflash goldflash wg-surprise flicker`
)
put(
  'fg-enter',
  `wipe iris slidein bounce zoomin zoomout fadein rotatein swing drop rise flip elastic pop snap expand motionfold roll tumble
   slam hinge skew spinonce push pull newspaper lightspeed clock barn diagwipe motionblinds splitwipe colwipe pixelin
   diag-split-in split-diag-mask matte-enter page-flip split-page-flip strip-slide split-strip-slide reel-blurrise reel-ripple
   split-card-scale`
)
put(
  'fg-camera',
  `kenburns pulse shake float spin sway wobble pendulum heartbeat drift pan bob orbit crashzoom slowpush crashout breathezoom
   focuspunch camshake landshake whippan tiltsway handmicro handheld zoomshake dynazoom nudgezoom snapzoom speedlines focuslines
   afterimage ghosttrail clone3 speedtrail timefreeze zoomradial shockring sy-speedzoom magnifier speed reverse path-motion
   split-cursor-click`
)
put(
  'fg-light',
  `sparkle snowfall raindrop neonedge lightsweep softglow softpulse warmleak softmist rainsilk dustmotes followspot heatripple
   sidefade cornerburn softiris letterboxth filmburn edgeburn oldtv rgbpulse glitchbar vhsjump rgbglitch chromapulse filmjump
   comicdot papergrain scanbar glitchmove doodle sy-softedge sy-rays sy-glowcut sy-bgcycle`
)
put(
  'fg-pip',
  `split-pip split-orbit split-peek circle-title device-frame sy-window sy-card sy-shape sy-avatar sy-multi sy-duo sy-outro
   wg-badge wg-whitecircle wg-shrinkcircle`
)
put('fg-showcase', `split-talk-card split-column-roll`)
put('fg-split', `split-conveyor split-matrix-zoom`)
put('fg-cascade', `split-doc-stack split-pull-cards split-slide-cards`)
put('fg-points', `list-tray list-typer list-carousel list-bubbles list-flags list-icons list-bands list-cards3d`)
put('fg-keyword', `wg-noteburst wg-pillstack wg-avatarcluster list-orbit`)
put('fg-textmask', `wg-bigtype wg-textdepth wg-arcmark sy-behind reel-odometer`)
put('fg-caption', `sy-blurpanel`)
put('fg-title', `wg-textfirst wg-titlesplit wg-luxprem wg-bignumber wg-storycards wg-routine wg-luxstrip wg-teacards wg-magcard`)
put('fg-list', `sy-paper`)
put('fg-product', `wg-foodcard`)
put('fg-collage', `wg-torn wg-collage wg-photocross wg-halftonecard wg-stickercut wg-cardsfan reel-stamps book-open`)
put('fg-ui', `sy-search wg-uistrip wg-designsel progress`)
put('fg-ending', `wg-endcard`)

/** 分屏轨道（category=layout，不带装饰的那批）按 id 前缀分 */
function layoutGroup(id: string): EffectPanelGroupId {
  if (/^fx-split-head-(multi|march|turn)-/.test(id) || /^fx-split-head-show-push-/.test(id)) return 'fg-cascade'
  if (/^fx-split-head-(show|duo|strip|mag|cap)\b/.test(id)) return 'fg-showcase'
  if (/^fx-split-head-named-/.test(id)) return 'fg-title'
  if (/^fx-split-head-(half|slide|push|cover|dock|rise|peek-in|wipe-up|insert|swap|fade|grad)\b/.test(id)) return 'fg-host'
  if (/^fx-split-head-/.test(id)) return 'fg-pip'
  return 'fg-split'
}

// ── 排版模板（category=template，p01–p53）和参考版式（fx-split-ref-*）：按名字和 slug 的用途词分 ──

type Probe = { slug: string; name: string; file: string; host: boolean }

/** 口播出镜那几批（p17–p53）：版式本身就是「人物 + 东西」，主题词（美妆 / 学习 / 商务）不算用途 */
function isHostFile(file: string): boolean {
  const n = Number(file.slice(1))
  return file.startsWith('p') && n >= 17 && n <= 53
}

const RULES: Array<{ group: EffectPanelGroupId; test: (p: Probe) => boolean }> = [
  {
    group: 'fg-ending',
    test: (p) =>
      /(关注|感谢观看|谢谢观看|谢谢你|下期见|点赞|收藏分享|互动栏|互动按钮|互动引导|互动框|结尾|片尾|结束页)/.test(p.name) ||
      /(follow|thanks|cta|ending|see-you|endcard|action-bar|side-actions|side-buttons)/.test(p.slug)
  },
  {
    group: 'fg-compare',
    test: (p) =>
      /(对比|对照|VS|前后|妆前|以前|过去|二选一|正反|AB卡|A\/B|两种状态|两种观点|两种风格|一天两套|观点 A|你更认同|你更喜欢)/.test(p.name) ||
      /(before-after|then-now|now-then|past-now|(^|-)vs(-|$)|compare|(^|-)ab(-|$)|two-views|two-states|two-looks|slider-ba|-ba$|makeup-split|contrast)/.test(p.slug)
  },
  {
    group: 'fg-chat',
    test: (p) =>
      /(问答|对话|聊天|评论|提问|弹幕|投票|你呢|嘉宾|Q&A|Q&amp;A|聊聊|反应分屏|留言)/.test(p.name) ||
      /(^|-)(qa|chat|comments?|dialog|danmaku|poll|ask|reaction)(-|$)/.test(p.slug)
  },
  {
    group: 'fg-quote',
    test: (p) =>
      /(金句|引言|引号|语录|诗句|诗和远方|名言|大段引用|寄语|竖排诗|短句|宣言|感悟)/.test(p.name) || /(quote|poem)/.test(p.slug)
  },
  // 字幕条、播放器界面里也常带「进度条」：先按强特征认出来，免得被下面的「步骤 / 进度」抢走
  { group: 'fg-caption', test: (p) => p.file === 'p39' || /(caption|subtitle)/.test(p.slug) },
  { group: 'fg-ui', test: (p) => /(播放器|REC|直播|TikTok|唱片|播放键|播放条)/.test(p.name) || /(player|vinyl|tiktok)/.test(p.slug) },
  {
    group: 'fg-steps',
    test: (p) =>
      /(步骤|时间轴|时间线|行程|日程|路线|进度|递进|流程|[一二三四五3-5]步|从入门|第一步|课程目录|出发|返程|旅程)/.test(p.name) ||
      /(step|timeline|route|schedule|itinerary|progress|course|journey|next-stop|next-loading)/.test(p.slug)
  },
  {
    // 清单：有人物出镜的（口播出镜那几批）归「口播要点」，纯图文的归「清单要点」（见 templateGroup）
    group: 'fg-list',
    test: (p) =>
      /(清单|列表|编号|要点|干货|技巧|方法|打勾|勾选|对勾|小贴士|重点|核心|总结|三点|四点|五点|习惯|计划|书单|片单|歌单|并列|你知道吗|一定要看|大优势|理由|论证|实测结果|小确幸·三|三件小事|小物|几件)/.test(p.name) ||
      /(list|checks?|points|tips|numbered|(^|-)num-|rows|(^|-)key-|summary|habit|plan|reasons|remember|do-it|five-items)/.test(p.slug)
  },
  {
    group: 'fg-caption',
    test: (p) =>
      p.file === 'p39' ||
      /(caption|subtitle|boxes|box-two|two-boxes|rec-subtitle|vertical-pill|talk-podcast)/.test(p.slug) ||
      (/字幕/.test(p.name) && !/(配图|素材|画中画|多画面|拼格|宫格|图)/.test(p.name))
  },
  {
    group: 'fg-ui',
    test: (p) =>
      /(播放器|播放条|播放键|播放胶囊|进度控件|音乐|声波|唱片|REC|录制|直播|界面|搜索框|TikTok|手机|浏览器|取景框|LOADING|feed|App|演播室)/.test(p.name) ||
      /(player|music|vinyl|(^|-)rec(-|$)|live|(^|-)ui(-|$)|tiktok|phone|search|loading|feed|app-|vlog-frame|record|studio)/.test(p.slug)
  },
  {
    group: 'fg-product',
    test: (p) =>
      (!p.host &&
        /(好物|卖点|测评|开箱|推荐|产品|种草|值得入手|成分|面膜|补水|穿搭|单品|妆|口红|彩妆|护肤|梳妆|衣橱|街拍|OOTD|唇|眼妆|上妆|面料|新品|试色|配件)/.test(p.name)) ||
      /(product|sell|review|goods|unbox|(^|-)picks?(-|$)|outfit|makeup|skincare|lipstick|cosmetics|wardrobe|ootd|vanity|blush|fashion)/.test(p.slug)
  },
  { group: 'fg-textmask', test: (p) => /(文字遮罩|字中见景|镂空)/.test(p.name) },
  { group: 'fg-pip', test: (p) => !p.host && /(画中画|小窗)/.test(p.name) },
  {
    group: 'fg-keyword',
    test: (p) =>
      /(关键词|词云|话题标签|标签串|飘带|斜向标签|悬浮标签|徽章|浮动气泡|浮动椭圆|环绕|标签云|话题签|四色关键词)/.test(p.name) ||
      /(orbit|(^|-)ring|cloud|tags|pills|keyword|bubbles|capsules|badge|hashtags|tag-)/.test(p.slug)
  },
  {
    group: 'fg-title',
    test: (p) =>
      /(标题|开场|开篇|欢迎|HELLO|大字|大数字|海报|横幅|章节|栏目|笔刷|贴纸大字|纯文字|动态文字)/.test(p.name) ||
      /(title|opening|hello|banner|brush|poster|headline|pure-text|motion-text|cheer|cute-hit)/.test(p.slug)
  },
  {
    group: 'fg-collage',
    test: (p) =>
      // 口播出镜那几批里「堆叠 / 网格」说的是素材卡怎么摆，不算相册；只认明确的相册词
      p.host
        ? /(拼贴|拍立得|照片墙|胶片|撕纸|胶带|手账|相册)/.test(p.name)
        : /(拼贴|拍立得|照片墙|瀑布流|胶片|撕纸|撕边|胶带|手账|相册|散贴|错落|宫格|九格|马赛克|堆叠|轮播|叠卡|邮票|相框|书本|拼图|多画面|网格|拼接|拼格|散卡|立体透视卡片|白边照片)/.test(p.name) ||
        /(collage|polaroid|photo-wall|masonry|film|torn|tape|journal|scrap|grid|mosaic|pile|carousel|stamps|frame|book|stack|strip|cards-3d)/.test(p.slug)
  },
  {
    // 上下 / 左右分区、宫格：人物和素材各占一块
    group: 'fg-host',
    test: (p) =>
      p.host && /(上方人像|下方配图|上方口播|下方大图|下方素材|上下分区|宫格|四宫|六宫|分栏|斜切|分区)/.test(p.name)
  },
  {
    // 整屏口播 + 几张配图（P38 起的口播出镜版式）
    group: 'fg-photos',
    test: (p) => p.host && Number(p.file.slice(1)) >= 38 && /(配图|三图|四图|五图|小图|图标签|三张|四张|菜图|竖图)/.test(p.name)
  },
  {
    // 人物旁边一张张素材卡
    group: 'fg-showcase',
    test: (p) =>
      (p.host || /(人像|口播|人物|讲解|出镜|主讲|头像)/.test(p.name)) &&
      /(三张|两张|四张|三图|四图|五格|素材卡|图标卡|配图|面板|物料|浮卡|素材堆|堆叠|缩略图|双卡|三卡|小图|白卡|素材面板|丝带|报告卡|好物卡|竖卡)/.test(p.name)
  },
  { group: 'fg-host', test: (p) => p.host || /(人像|口播|人物|讲解|出镜|主讲|头像)/.test(p.name) },
  {
    // 带装饰的多画面版式（参考版式里的上下、左右、斜分、主图加侧边小图）
    group: 'fg-split',
    test: (p) =>
      /(分屏|上下|左右|三分|二分|斜分|分隔|三层|三格|四格|右列|侧边|小屏|三竖|斜带|放射|右图列|图标列|三圆|右四|右三)/.test(p.name)
  }
]

function templateGroup(def: Pick<EffectAssetDef, 'id' | 'name'>): EffectPanelGroupId {
  const pb = /^fx-split-pb-(p\d+)-(.+)$/.exec(def.id)
  const ref = pb ? null : /^fx-split-ref-(.+)$/.exec(def.id)
  const file = pb ? pb[1] : 'ref'
  const slug = pb ? pb[2] : ref ? ref[1] : def.id.replace(/^fx-/, '')
  const probe: Probe = { slug, name: def.name, file, host: isHostFile(file) }
  for (const rule of RULES) {
    if (!rule.test(probe)) continue
    return rule.group === 'fg-list' && probe.host ? 'fg-points' : rule.group
  }
  return 'fg-vlog'
}

const memo = new Map<string, EffectPanelGroupId | 'base' | 'custom'>()

/**
 * 一个效果在面板上归哪一栏。`base` = 基础效果（能打关键帧的那一类，面板上有自己的二级标签），
 * `custom` = 自定义效果；其余是 {@link EFFECT_PANEL_GROUPS} 里的一栏。
 *
 * `keyframeable` 由调用方给（effects.ts 的 effectSupportsKeyframe），免得这里反过来依赖 effects.ts。
 */
export function effectPanelGroupOf(
  def: Pick<EffectAssetDef, 'id' | 'name' | 'category'>,
  keyframeable: boolean
): EffectPanelGroupId | 'base' | 'custom' {
  if (def.category === 'custom') return 'custom'
  if (keyframeable) return 'base'
  const cached = memo.get(def.id)
  if (cached) return cached
  let group: EffectPanelGroupId
  if (def.category === 'eb1') group = 'fg-eb1'
  else if (def.category === 'eb2') group = 'fg-eb2'
  // 插画叙事 的效果借 eb3 分类走同一套分发（applyEb3Work / 字幕收进效果），面板上按 id 前缀单独一栏
  else if (def.category === 'eb3' && def.id.startsWith('fx-eb4-')) group = 'fg-eb4'
  else if (def.category === 'eb3' && def.id.startsWith('fx-eb5-')) group = 'fg-eb5'
  else if (def.category === 'eb3' && def.id.startsWith('fx-eb6-')) group = 'fg-eb6'
  else if (def.category === 'eb3' && (def.id.startsWith('fx-eb7-') || def.id.startsWith('fx-eb7m-') || def.id.startsWith('fx-eb7s-'))) group = 'fg-eb7'
  else if (def.category === 'eb3' && def.id.startsWith('fx-eb7p-')) group = 'fg-eb7p'
  else if (def.category === 'eb3' && def.id.startsWith('fx-eb7k-')) group = 'fg-eb7k'
  else if (def.category === 'eb3' && def.id.startsWith('fx-eb7h-')) group = 'fg-eb7h'
  else if (def.category === 'eb3' && def.id.startsWith('fx-eb7t-')) group = 'fg-eb7t'
  else if (def.category === 'eb3' && def.id.startsWith('fx-er1-')) group = 'fg-er1'
  else if (def.category === 'eb3' && def.id.startsWith('fx-er2-')) group = 'fg-er2'
  else if (def.category === 'eb3' && def.id.startsWith('fx-e2s-')) group = 'fg-editor2soft'
  else if (def.category === 'eb3' && def.id.startsWith('fx-e19-')) group = 'fg-editor19'
  else if (def.category === 'eb3' && def.id.startsWith('fx-e15-')) group = 'fg-editor15'
  else if (def.category === 'eb3') group = 'fg-eb3'
  else if (def.category === 'aidepth') group = 'fg-aidepth'
  else if (def.category === 'er1reels') group = 'fg-er1reels'
  else if (def.category === 'editor10vlog') group = 'fg-editor10vlog'
  else if (def.category === 'editor17') group = 'fg-editor17'
  else if (def.category === 'editor10half') group = 'fg-editor10half'
  else if (def.category === 'editor2track') group = 'fg-editor2track'
  else if (def.category === 'glass') group = 'fg-glass'
  else if (def.category === 'track') group = 'fg-track'
  else if (def.category === 'face') group = 'fg-face'
  else if (BY_ID[def.id]) group = BY_ID[def.id]
  else if (def.category === 'textmask') group = 'fg-textmask'
  else if (def.category === 'list') group = 'fg-list'
  else if (def.category === 'showcase') group = 'fg-showcase'
  else if (def.category === 'template' || def.id.startsWith('fx-split-ref-')) group = templateGroup(def)
  else if (def.category === 'layout') group = layoutGroup(def.id)
  else if (def.category === 'viral') group = 'fg-light'
  else if (def.category === 'motion') group = 'fg-enter'
  else if (def.category === 'talk' || def.category === 'wanggan') group = 'fg-host'
  else group = 'fg-light'
  memo.set(def.id, group)
  return group
}
