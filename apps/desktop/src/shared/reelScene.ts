/**
 * 图文片场景（make_reel_scene）的目录 —— 和引擎 resources/mg/kit/reel.js 一一对应。
 *
 * 为什么要在 TS 侧再写一份（和 lyricCatalog.ts 同一个理由）：工具要在**调用之前**认出
 * 「绒布」「缓推」「粗描边立体字」这种中文名、校验 shots 里的指定、给模型列清单。
 * 引擎在渲染进程的场景页面里，这边读不到它的注册表。
 * 加东西时两边一起加（自检 tmp-audit/reel-scene-check.cjs 会比对，少了会报错）。
 *
 * ## 这一套和 fx-reel-*（时间线效果）的分工
 *
 * - **场景模板（这里）**：从零搭一段画面。有真正的分层父子（底 ×0.35 / 中景 ×1 / 前景 ×1.7 /
 *   遮挡层 ×2.2 / 前景道具 ×3）和前景遮挡，镜头表 + 两镜合成的连续过渡（前景划过 / 穿越 / 匹配剪 / 画中画…）+ 一拍二。整段渲成一条视频上时间线。
 * - **时间线效果（fx-reel-*）**：给**已经在时间线上的画面**补一层（马克笔高亮、底衬条、甩镜进出、视差）。
 *   各自只认识自己那一条片段，做不出父子和遮挡。
 *
 * 要「前景的云遮住中景的物件」这种层级，只有场景模板做得到。
 */

// ── 配色档 ──────────────────────────────────────────────────────────

export type ReelLookKey = 'scrapbook' | 'crimson' | 'inkDoc' | 'orangeChat' | 'luxe' | 'vintage' | 'kinetic'

/**
 * 配色档 = 全片不变的那一层（底色、强调色、大字的颜色、质感）。一条片子一档；
 * 同一档里每镜的构图、字型、底照样要换（见 REEL_FRAMES / REEL_TITLE_FACES）。
 */
export const REEL_SCENE_LOOKS: ReadonlyArray<{ key: ReelLookKey; name: string; desc: string }> = [
  { key: 'scrapbook', name: '复古拼贴', desc: '蓝天白云 / 青绿底 + 红字黄块，产品发布、科技叙事（NVIDIA 那条）' },
  { key: 'crimson', name: '深红抠像', desc: '深红绒布 + 白字绿点，人物决策、商业对决' },
  { key: 'inkDoc', name: '纪录黑白', desc: '灰白纸面 + 近黑字 + 一点朱红，品牌史、商业复盘（Michelin 那条）' },
  { key: 'orangeChat', name: '橙底 UI', desc: '橙色纸纹 + 橙描边字，讲软件 / AI / 对话产品' },
  { key: 'luxe', name: '奢品暗金', desc: '暗场 + 米白大字 + 一点金，奢侈品、品牌溢价、高端消费（Chanel 那条）' },
  { key: 'vintage', name: '复古纸本', desc: '旧纸 / 羊皮纸 + 黄橙大字 + 一点朱红，历史起源、冷知识（高跟鞋那条）' },
  {
    key: 'kinetic',
    name: '动态排版',
    desc:
      '另一种风格（不是换个配色）：白色影棚底 + 一个绿色强调色 + 深灰字，字是主角 —— 一句话拆成词按语速出（phrase），大小词挤成一块；' +
      '抠像 / 剪影 / 线稿符号 / UI 清单；转场全靠形状接形状（dot / bloom / slide / liquid）；60fps 平滑、无纸纹颗粒。励志、观点、心理、人生建议类口播'
  }
]

// ── 底 ──────────────────────────────────────────────────────────────

/**
 * 底。用户原话：「现在的背景都是代码生成的纯色背景了」「总之不要全部都使用代码编写的底」。
 * - real：真实照片 —— asset（素材库里的照片）和材质底（resources/mg/textures 里的 CC0 材质照片：纸、牛皮纸、绒布、桌垫、木桌、大理石、天空……）。
 *   镜头没写底时程序只从这些里挑（场景照片优先）。
 * - program：程序画的（纯色卡、放射光芒、同心波纹、上下两色、黑板、聚光舞台）—— 只在镜头上点名时用，程序不会自己挑。
 * 和引擎 reel.js 的 BGS 一一对应（自检会比）。
 */
export const REEL_BGS: ReadonlyArray<{ key: string; name: string; desc: string; needsAsset?: boolean; real?: boolean; program?: boolean }> = [
  {
    key: 'asset',
    name: '真实素材',
    desc: '一张图片或**一段视频**铺满当底（场景照、实景、真材质、实拍空镜）—— 交代地点 / 年代 / 氛围最好用它。视频静音、按「填满」裁，bg.in = 从视频第几秒开始播、bg.loop 循环',
    needsAsset: true,
    real: true
  },
  { key: 'sky', name: '天空云', desc: '真实的蓝天白云照片（透视展开的天空）。tint 可以染成别的颜色', real: true },
  { key: 'velvet', name: '绒布', desc: '真实布纹照片染成深红绒布（扑克牌、手机、奢品那几镜）；tint 换颜色', real: true },
  { key: 'mat', name: '桌垫', desc: '真实毛毡照片染成深绿切割垫 + 细网格（一排笔记本、工具摊开）；tint 换颜色', real: true },
  { key: 'paper', name: '纸', desc: '真实的米白纸面照片，配色档的底色有颜色时染成那个颜色；最素的底', real: true },
  { key: 'grid', name: '方格纸', desc: '真实纸面 + 一层方格线（剪报、草稿、桌面拼贴；高跟鞋开场那张）。line 线色', real: true },
  { key: 'kraft', name: '牛皮纸', desc: '黄褐色牛皮纸（复古、手工、品牌史）', real: true },
  { key: 'crumple', name: '揉皱的纸', desc: '揉过又摊平的白纸（草稿、回忆、「当年」）', real: true },
  { key: 'cardboard', name: '纸板', desc: '黄色纸板，有几处擦痕（快递、仓库、拼贴）', real: true },
  { key: 'plaster', name: '白墙', desc: '粗糙的白色墙面（干净、高级的讲解底）', real: true },
  { key: 'concrete', name: '水泥', desc: '浅灰水泥 / 清水墙（工业、科技、冷静）', real: true },
  { key: 'linen', name: '亚麻布', desc: '米白亚麻布纹（生活、美妆、温柔）', real: true },
  { key: 'felt', name: '毛毡', desc: '浅灰毛毡（中性的布面，tint 染成任何颜色的布）', real: true },
  { key: 'cork', name: '软木板', desc: '软木留言板（钉照片、钉剪报、调查板）', real: true },
  { key: 'wood', name: '木桌', desc: '浅色木纹桌面（俯拍桌面、办公、手作）', real: true },
  { key: 'darkwood', name: '深色木桌', desc: '深胡桃木桌面（书房、历史、奢品）', real: true },
  { key: 'marble', name: '白大理石', desc: '白底灰纹大理石（奢品、珠宝、美妆）', real: true },
  { key: 'blackmarble', name: '黑大理石', desc: '黑底白纹大理石（奢品暗场、高端）', real: true },
  { key: 'leather', name: '黑皮革', desc: '黑色皮革（奢品、钱包、高端暗场）', real: true },
  // 下面是程序画的：只在点名时用（程序自己挑底时不会挑它们）
  { key: 'card', name: '纯色卡', desc: '一整屏强调色（结论页 / 数字页 / 纯字海报）；tint:"#111111" 就是纯黑字卡。程序画的，点名才用', program: true },
  { key: 'burst', name: '放射光芒', desc: '从一点放射出去的两色光芒条、中心亮四周暗（揭晓、强调一个物件；Chanel 那条）。cx / cy 光心、rays 条数。程序画的，点名才用', program: true },
  { key: 'ripple', name: '同心波纹', desc: '红白两色同心的剪纸波纹，中间放人 / 物件（巴菲特那条）。tint / tint2 两色、cx / cy 圆心。程序画的，点名才用', program: true },
  { key: 'split', name: '上下两色', desc: '上下两块颜色（默认上白下黑），人 / 物件跨着分界线站（Chanel「PRICE HIKE」那镜）。at 分界线高度，angle -60–60 让分界线斜着切（绿 / 黑对角块）。程序画的，点名才用', program: true },
  { key: 'chalk', name: '黑板', desc: '墨绿黑板 + 粉笔擦痕（手写大字、年代、「当年」）。程序画的，点名才用', program: true },
  // 第七版（22 条 Vox / EarnEdits 参考片里的程序底）
  {
    key: 'stripes',
    name: '条纹',
    desc: '条纹底：count:1 是品牌条纹旗（tint 底色 + 中间一条 tint2 竖条，Gucci 绿红绿那种），多条是斜条纹（angle 角度、width 条宽）。程序画的，点名才用',
    program: true
  },
  { key: 'gingham', name: '格子布', desc: '野餐格子布（白 + tint 两色，交叉处深一档，带布纹）：复古广告、生活、餐饮；cell 格子大小（短边比例，默认 0.08）。程序画的，点名才用', program: true },
  {
    key: 'dots',
    name: '点阵墙',
    desc: '暗场 + 一面往后弯的弧形点阵墙，中间（cx / cy）亮、往外暗 —— 物件站在一面 LED 墙前面（金币那条）。tint 底色、tint2 点色、pitch 点距（短边比例）。程序画的，点名才用',
    program: true
  },
  {
    key: 'wordwall',
    name: '重复字纹',
    desc: '一个词重复铺满整个底（暗字压暗底，Michelin「PROBLEM」那种），text 写那个词、tint 底色、tint2 字色、angle 斜着铺。程序画的，点名才用',
    program: true
  },
  { key: 'spot', name: '聚光舞台', desc: '暗场 + 顶上打下来的光束、地上一圈光斑（主角站在光里：展台、揭晓）。beams 1–4、floor 地面高度。程序画的，点名才用', program: true },
  {
    key: 'studio',
    name: '影棚',
    desc:
      '中心亮、四周压暗的柔光底（动态排版风的底；look:"kinetic" 时不写底默认就是它）。tint 中心色：白（默认）/ "#14c25a" 整屏绿 / "#111111" 黑，tint2 四周的颜色，edge 0–1 暗角深浅。程序画的',
    program: true
  }
]

/** 真实材质底（程序自己挑底时从这里挑；asset 要素材，不在里面） */
export const REEL_MATERIAL_BGS: ReadonlySet<string> = new Set(REEL_BGS.filter((b) => b.real && !b.needsAsset).map((b) => b.key))
/** 程序画的底（只在点名时用） */
export const REEL_PROGRAM_BGS: ReadonlySet<string> = new Set(REEL_BGS.filter((b) => b.program).map((b) => b.key))

/**
 * 大画布：一镜 = 一张大画布上的几组（groups），镜头按旁白在组之间摇过去，构图的变化来自镜头怎么取景。
 * 每组的取景（view）、下一组摆在哪（place）。和引擎 reel.js 的 BOARD 对得上（自检会比）。
 */
export const REEL_VIEWS: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  { key: 'fit', name: '整组装下', desc: '默认：镜头把这一组整个框住，四周留一点底' },
  { key: 'tight', name: '推近', desc: '再往里推一点（主体更大、字照样整个在画面里，放不下会自动少推）' },
  { key: 'wide', name: '让开一点', desc: '往后让，四周多露出底和材质（交代环境、换口气）' }
]
export const REEL_PLACES: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'right', name: '右边' },
  { key: 'down', name: '下面' },
  { key: 'left', name: '左边' },
  { key: 'up', name: '上面' },
  { key: 'downright', name: '右下' },
  { key: 'upright', name: '右上' },
  { key: 'downleft', name: '左下' },
  { key: 'upleft', name: '左上' }
]
/** 大画布的数字（和引擎 BOARD 对得上）：底的远近、组的远近轮着给的那几档 */
export const REEL_BOARD = { bgZ: 0.55, overZ: 1.6, nearZ: 2.4, zs: [1, 0.92, 1.08, 0.96, 1.05] } as const

// ── 大字的字型 ──────────────────────────────────────────────────────

/**
 * title 的 face。第一版的大字只有粗描边立体字一种（照 NVIDIA 一条参考片做的）；
 * 七条参考片里一条片子的大字一般有两三种「声音」轮着用 —— 这就是风格（字型的规矩），不是每镜同一种字。
 * 和引擎 reel.js 的 TITLE_FACES 一一对应（自检会比）。
 */
export const REEL_TITLE_FACES: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  { key: 'block', name: '粗描边立体字', desc: '默认：饱和填充 + 深色外描边 + 实心厚度（NVIDIA 那条的大字），开场、爆点' },
  { key: 'flat', name: '粗黑平涂', desc: '粗黑体平涂 + 一层软投影，整句大字（Ozempic「IT DOESN\'T SELL」、Chanel 的大白字）' },
  { key: 'serif', name: '衬线', desc: '宋体 / Georgia 衬线，人名、年代、历史感（高跟鞋「PERSIAN SOLDIERS」、法拉利的人名）' },
  { key: 'script', name: '手写', desc: '楷体 / 手写体斜着写，一句感慨、旁白里的弦外之音（「just got a new competitor」）' },
  { key: 'mono', name: '打字机', desc: '等宽打字机字，整屏一句话、档案感（「that\'s How one insult」）' },
  { key: 'boxed', name: '实心底块', desc: '黑 / 红实心块上的字，块跟着露出来的字变长（「2019」「IT CREATES IT」）；plate 块色、border:true 块里一圈虚线' },
  { key: 'outline', name: '空心描边', desc: '只有一圈粗描边的空心大字，压在人 / 物件上也不挡住它（「SAY」「MONEY」那种）；进场时每个字先实心闪一帧。color 描边色' }
]

// ── 构图（每镜都要换的东西）────────────────────────────────────────

/**
 * 一镜的构图（shot.frame）。**风格是全片不变的规矩，构图是每镜都要换的** —— 把七条参考片逐镜排开，
 * 同一条片子里没有两个相邻镜头是同一个构图：主角居中之后是满版场景配小字、再是俯拍桌面、纯字卡、分屏……
 *
 * 工具层（reelSceneTools 的 applyFrame）按构图给**没写位置的元件**摆位置、给没写底 / 运镜的镜头挑默认的底和运镜；
 * 写了 x / y 的元件不动。镜头不写 frame 时程序按内容挑一个、并且不和上一镜重样。
 */
export const REEL_FRAMES: ReadonlyArray<{ key: string; name: string; desc: string; when: string }> = [
  { key: 'hero', name: '主角居中', desc: '物件居中偏上、大字压在物件上方', when: '第一次亮出一个东西（产品、物件）' },
  { key: 'low', name: '大字压顶', desc: '一句大字占满上半屏、物件落在下面（像站在台子上）', when: '一句判断 + 一个佐证物件（「IT DOESN\'T SELL」+ 汉堡）' },
  { key: 'side', name: '左右分栏', desc: '物件在一边、几行字竖着排在另一边（左右每镜交替）', when: '介绍一个东西的几个特点、一边讲一边看' },
  { key: 'behind', name: '字在物件后', desc: '超大的字铺在后面、人 / 物件站在字前面挡住一截', when: '人物登场、一个年份 / 数字压场（「2008」后面站着黄仁勋）' },
  { key: 'macro', name: '大特写', desc: '物件放到撑出画面、只看局部（纹理、logo、细节），一行小字', when: '讲细节、质感、「同一个包」' },
  { key: 'full', name: '满版场景', desc: '底图本身就是画面（场景照 / 插画），只有一行小字或一个小标签放在角上', when: '交代地点、年代、氛围（门店、街景、历史场景）' },
  { key: 'type', name: '纯字海报', desc: '没有物件，一两句大字竖着叠、撑满画面（黑 / 白 / 色卡底）', when: '转折、金句、「HERE\'S THE PSYCHOLOGY」这种换段' },
  { key: 'flatlay', name: '俯拍桌面', desc: '桌垫 / 桌面上散放几样东西（带一点角度），一条小字', when: '一堆同类的东西、证据摊开来看' },
  { key: 'grid', name: '排列', desc: '几样东西一排排摆好、一个一个落下来，标题在上', when: '列举（几个品牌、几款产品、「10 个人里 3 个」）' },
  { key: 'stage', name: '聚光展台', desc: '暗场聚光，主角站在光里偏下，标题在上', when: '揭晓、隆重介绍一个东西 / 人' },
  { key: 'split', name: '上下分屏', desc: '上下两色的底，主角跨着分界线，上面一行字、下面一行字', when: '前后对比、价格变化（「PRICE HIKE」）' },
  { key: 'card', name: '照片卡', desc: '一张照片当卡片贴在底上（白边、胶带、略歪），标题条压在上 / 下沿', when: '老照片、截图、证据' },
  // 第五版：用户「素材有多种摆放方式」。下面七种不是换一张海报，而是同一组物件在桌面 / 纵深里的不同关系。
  { key: 'fan', name: '扇形铺开', desc: '三到七张卡 / 钞票 / 票据捏着下沿扇形铺开，中间最高、两边斜出去；按发牌节奏一张张来', when: '钱、卡、票、扑克牌、几份方案 / 证据一起亮出来' },
  { key: 'stack', name: '叠放', desc: '几张照片 / 文件错一点位置、错一点角度叠成一摞，最上面那张最大最清楚', when: '积累、文件堆、历史层层覆盖、上一张盖住下一张' },
  { key: 'orbit', name: '环绕', desc: '一个主角在中间，三到六个小物件绕在四周，前后的大小和层级有差', when: '生态、围绕核心、竞争者 / 参与者、组成部分' },
  { key: 'depth', name: '纵深队列', desc: '几样东西沿左下到右上 / 右下到左上的透视线排，近的大、远的小，镜头一动就有明显视差', when: '一代接一代、排队、从近到远、穿过一串东西' },
  { key: 'pinboard', name: '调查板', desc: '照片 / 剪报 / 地图钉在软木板上，大小不一、角度不一，圈注和箭头连证据', when: '调查、案情、人物关系、证据链、品牌史资料墙' },
  { key: 'screen', name: '设备主屏', desc: '手机 / 电视 / 笔记本 / 相框占主位，标签、人物贴纸、小图标围在屏幕边上', when: 'App、网页、新闻播报、视频里发生的事、手机上的内容' },
  { key: 'collage', name: '密集拼贴', desc: '一张大图压住画面一侧，几张小图从角上探进来，大字穿插在前后层；不对称、密但有一个焦点', when: '信息很多、人物群像、时代切片、商品 / 证据大集合' }
]

// ── 运镜 ────────────────────────────────────────────────────────────

/**
 * 运镜。**focus 是默认，也是这一套真正的运镜**：镜头跟着画面里的重点推、摇 ——
 * 旁白说到哪个元件，镜头就冲着哪个元件过去，起步很快、收尾很慢，一拍一拍往里推。
 * 这是从 EarnEdits / Vox / Instagram 那几套 AE 教程里学来的（摄像机挂在一串 Null 上，每个动作一个 Null），
 * 引擎里的说明见 reel.js 文件头「镜头怎么动」。
 *
 * 其余五种是第一版的**匀速小运动**（幅度 1.00→1.04 这个量级，`amount` 别超过 0.12），
 * 只在没有重点可跟、只想让底慢慢动的时候用。之前把「匀速极慢」当成了这套风格的运镜，是读错了。
 */
export const REEL_CAMS: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  {
    key: 'focus',
    name: '聚焦跟拍',
    desc:
      '默认。按元件进场的先后，一个一个推 / 摇过去框住它（元件在镜头落点那里进场），一记约 0.85 秒、起步快收尾慢，' +
      '一拍推近一档（1.04 → 1.14 → 1.24…，最多 1.5，推到出血之前就停），落稳后还在极慢地推。' +
      '只有一个重点的长镜头会「推、停、再推」。元件可以摆在画外（x / y 超出 0–1），镜头摇过去才看得见'
  },
  { key: 'push', name: '缓推', desc: '匀速推近（老的小运动）：没有重点可跟时让底慢慢动' },
  { key: 'pull', name: '缓拉', desc: '匀速拉远，落位感' },
  { key: 'drift', name: '横移', desc: '匀速横移（dir=-1 反向）' },
  { key: 'rise', name: '上移', desc: '匀速上移，一边轻微放大' },
  { key: 'orbit', name: '轻转', desc: '极慢地转一点角度，俯拍桌面用' },
  { key: 'still', name: '不动', desc: '完全静止 —— 只给纯文字页（参考片里 AND THEN REPLACED IT 那一镜就是静止的）' }
]

/**
 * 聚焦跟拍的速度曲线（cam.beats[].ease）。和引擎的 FOCUS_EASES 一一对应。
 * 默认 snap：第 1 张画面只走 8%、峰速在 14% 处、一半时间走完 85% —— 教程说的「起步很快、收尾很慢」。
 */
export const REEL_FOCUS_EASES: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  { key: 'snap', name: '起步快收尾慢', desc: '默认：AE 里把速度峰值往左拖的那种（影响力 90/65）' },
  { key: 'open', name: '带着速度进来', desc: '第一张就走四成：切点上接着上一镜的速度冲进来（开场那一推默认用它）' },
  { key: 'smooth', name: '长缓移', desc: '缓入缓出（33/65），大桌面上长距离慢摇用' },
  { key: 'linear', name: '匀速', desc: '不加缓动' },
  { key: 'punch', name: '跳推', desc: '0.2 秒冲到位：重音上「怼」一下（拍子写 zoom 1.2–1.4、ease:"punch"）' },
  { key: 'whip', name: '甩摇', desc: '慢起、中间极快、慢停（至少半秒）：组和组之间甩过去（组上写 ease:"whip"）' }
]

/** 聚焦跟拍的默认值（和引擎的 FOCUS 对得上，自检会比） */
export const REEL_FOCUS = {
  /** 一记移动多久（秒） */
  dur: 0.85,
  /** 每一拍推近多少 */
  step: 0.1,
  maxZoom: 1.5,
  /** 把目标往画面中心拉多少（1 = 正中） */
  center: 0.6,
  /** 两拍之间的慢推（每秒） */
  drift: 0.012,
  /** 每拍顺带转几度 */
  tilt: 1,
  /** 运动模糊快门 */
  blur: 0.5
} as const

/**
 * 第五版的运镜字段（cam 上写，和 focus 一起用）。用户：「基本上只有镜头拉近、拉远、移动」——
 * 参考片里还有景深（前景台灯虚着、背景虚化）、移焦、重音上的冲击震动、跳推、希区柯克变焦、整镜歪着。
 */
export const REEL_CAM_EXTRAS: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  { key: 'dof', name: '景深', desc: '0–1.5：离对焦面越远越虚，对焦面跟着镜头的拍子走 —— 镜头从一组摇到另一组就是一次移焦。0.6–1 最常用；配 near 层的前景道具最像实拍' },
  { key: 'shake', name: '冲击震动', desc: '砸下（enter:"slam"）/ 掉落落地 / 印章落地时镜头自动震一下；shake 调强弱（0 / false 关，默认 1，最多 3）' },
  { key: 'shakes', name: '手写震动', desc: '[{ at 秒, amp 0.1–3 }]：重音、爆点上震一下' },
  { key: 'dolly', name: '希区柯克变焦', desc: '-0.6–0.6：整镜慢慢地「远的越来越大、近的越来越小」（正数）或反过来，主体那一层不变 —— 紧张、恍然大悟' },
  { key: 'roll', name: '整镜歪', desc: '-20–20 度：整镜慢慢歪过去（荷兰角），不安、失衡、反转' },
  { key: 'beats[].ease:"punch"', name: '跳推', desc: '一拍 0.2 秒冲到位（zoom 1.2–1.4），重音上用' },
  { key: 'groups[].ease:"whip"', name: '甩摇', desc: '组和组之间慢起、中间极快、慢停地甩过去（带运动模糊）' }
]

/**
 * 「这一镜进来时的那一下」之外，镜头里的慢动作：底匀速推拉（cam）、物件自己慢转（spin）。
 * 实测扑克牌 1.5 秒转十来度、桌上的平板慢慢转正 —— spin 给 6–12 度。
 */
export const REEL_SPIN_DEG = { min: 4, typical: 8, max: 14 }

// ── 层 ──────────────────────────────────────────────────────────────

export const REEL_LAYERS: ReadonlyArray<{ key: string; name: string; rate: number; desc: string }> = [
  { key: 'bg', name: '底', rate: 0.35, desc: '镜头运动只走 35%，最慢' },
  { key: 'mid', name: '中景', rate: 1, desc: '物件、标签卡、设备样机' },
  { key: 'fg', name: '前景', rate: 1.7, desc: '大字、方块数字、签名、底衬条（默认）' },
  { key: 'over', name: '遮挡层', rate: 2.2, desc: '画在所有东西上面 —— 「前景的云遮住中景的物件」靠它' },
  {
    key: 'near',
    name: '前景道具',
    rate: 3,
    desc: '贴着镜头的道具（台灯、绿植、一摞书、硬币），画在最前面、默认虚焦（blur 0–1 调）、视差最大 —— 镜头一推一摇它就从前面掠过去（汽车史那条的台灯）'
  }
]

// ── 元件 ────────────────────────────────────────────────────────────

export const REEL_COMPS: ReadonlyArray<{ key: string; name: string; desc: string; fields: string }> = [
  {
    key: 'title',
    name: '粗描边立体字',
    desc:
      '大字。默认 face=block：饱和填充 + 内细描边 + 外深色描边 + 实心立体厚度 + 倾斜，整块持续放大；' +
      '**一条片子里大字要有两三种字型轮着用**（face：flat 粗黑平涂 / serif 衬线 / script 手写 / mono 打字机 / boxed 实心底块，见 字型）。' +
      '中文描边自动收细（笔画密，粗描边会把缝糊上）、量宽时把描边和厚度算进去、镜头推近也不出画。' +
      '文案里 ==词== 荧光笔划过、~~词~~ 删除线（label / band 也认）',
    fields:
      'text（| 分行，一行别超过 6–7 个字；==重点== / ~~划掉~~）, face（block / flat / serif / script / mono / boxed）, plate（boxed 的块色）, border（boxed 块里的虚线框）, ' +
      'size 0.06–0.12, x, y, rot, align, color, stroke 内描边色, stroke2 外描边色, ' +
      'strokeWidth 外描边宽（字号比例，默认中文 0.1 / 英文 0.17）, depth 立体厚度（默认 0.06）, shadowX / shadowY 厚度方向, lead, grow, ' +
      'markAt（第几秒划，默认进场 / 打完字之后）, markColor, strikeColor'
  },
  { key: 'tiles', name: '方块数字', desc: '每个字一块白色圆角方块、块里一个描边字（2026 那种）', fields: 'text, size, x, y, color, stroke, plate' },
  { key: 'sign', name: '手写签名', desc: '斜体连写一行，从左到右「写」出来', fields: 'text, size, x, y, color, drawSec（写多久）' },
  {
    key: 'sticker',
    name: '物件贴纸',
    desc:
      '一张抠好的物件图摆在底上，可自转、默认轻轻漂浮。**程序会自动抠**：纯色 / 白底、画出来的棋盘格假透明底去掉，实景底的照片交给物体分割模型（设置里下载过的话），四周留白裁掉；' +
      '抠不了的自动按照片卡（白边 + 卷角投影 + 胶带）放。拼贴 / 橙底 UI 档默认沿边加一圈白色模切边 + 硬投影（剪下来贴上去的感觉）。没给 asset 时画一张中性卡片。' +
      '**asset 也可以是视频**：按照片卡（白边 + 投影）放一段在播的画面（in 从第几秒播、loop 循环）；要放进手机 / 电视里用 screen。' +
      '配 anim 让它自己动起来（扇形展开、叠高、炸开、扫光……见「物件动画」）',
    fields:
      'asset, w（默认 0.46 个画面宽；主角物件 0.45–0.7，两件并排 0.32–0.4）, maxH（最高占画面高，默认 0.42）, x, y, rot, spin, shadow 0–1, stroke, frame（"print" 照片卡）, ' +
      'cut 模切白边宽（px@1080，false 关）, tape（top / corners / none）, pin（true 或颜色：顶上一颗图钉，默认改成吊着摇摆）, curl:false 关卷角, treat 调色（人脸照片给 "none"）, idle 待机动作；' +
      '第七版的抠像样式（matte AI 抠像 / key 色度抠像 / frame:"circle" 破框 / "stamp" 邮票 / backdrop / ring3d / rim / mirror / fade / split / scribble / swap 换图）见手册「贴纸样式」'
  },
  {
    key: 'label',
    name: '标签卡',
    desc: '圆角色卡 + 白边 + 内细网格，压白字（==词== 划过的字变深色压在荧光带上）。别和这一句的字幕写一样的字（字幕已经有了）；免责声明不放这里（片尾资料来源卡带）',
    fields: 'text（| 分行）, w, size, x, y, color, plate, ink, markAt, markColor'
  },
  { key: 'band', name: '底衬条', desc: '一条实色条 + 条上的字，从一侧长出来', fields: 'text, w, size, x, y, color, ink, markAt' },
  { key: 'cloud', name: '前景云', desc: '画在所有东西上面的一团软云 / 纸片（layer 自动当 over 用）', fields: 'count, w, x, y, color, alpha' },
  // ── 注释类 ──
  {
    key: 'mark',
    name: '手绘圈注',
    desc: '手画的圈 / 下划线 / 方框 / 叉，一笔画出来。to = 圈住这一镜的第几个元件（从 0 数）：跟着它走、跟着它漂、跟着它出场，默认在它进完场之后画',
    fields: 'to（元件序号）或 x / y / w / h（画面比例）, style（circle 默认 / underline / box / cross）, color, width（线宽 px@1080，默认 9）, drawSec（默认 0.5）, delay'
  },
  {
    key: 'arrow',
    name: '箭头',
    desc: '从 A 画到 B 的手绘箭头：from / to 写元件序号（从元件的边上出发、停在另一个的边上）或 { x, y }；线先长出来、箭头在后半程弹出',
    fields: 'from, to（元件序号或 { x, y }）, bend 弯多少（-1–1，默认 0.25）, color, width（px@1080，默认 10）, drawSec（默认 0.55）, delay'
  },
  {
    key: 'stamp',
    name: '印章',
    desc: '「砰」地砸下来的印章：从 2.1 倍砸到原大、落地回弹一下，双线框 + 印泥不匀，默认斜 -12°，浅色底上正片叠底',
    fields: 'text（短：「已确认」「暴跌」「CONFIRMED」）, size（默认 0.06）, x, y, rot, color, alpha, delay'
  },
  // ── 数据类 ──
  {
    key: 'counter',
    name: '数字滚动',
    desc: '大数字从 from 滚到 value，粗描边立体字。≥ 1 万自动用中文大数（1.28 万亿、3.5 亿），滚动过程中单位和小数位不变、字号按最终那串定',
    fields: 'value（必填）, from（默认 0）, rollSec（默认 1.2）, zh（true / false，默认 ≥1 万开）, decimals, prefix（$ ¥）, suffix（% 桶 吨）, sign（正数带 +）, tone（按涨跌上色）, conv, size（默认 0.1）, x, y, color'
  },
  {
    key: 'badge',
    name: '涨跌徽章',
    desc: '圆角药丸 ▲ +3.20% / ▼ -1.10%：红涨绿跌（A 股习惯；conv:"intl" 绿涨红跌）',
    fields: 'value（涨跌幅，正数涨）或 text, decimals（默认 2）, suffix（默认 %）, conv（cn / intl）, size（默认 0.04）, x, y, color'
  },
  {
    key: 'bars',
    name: '柱状图',
    desc: '纸卡上的柱状图：柱子一根根长出来、数值跟着滚；highlight 只亮第几根（其余变淡）',
    fields: 'data（[数] 或 [{ label, value, color }]）, title, highlight, zh, decimals, prefix, suffix, w（默认 0.84）, h（默认 0.3）, x, y, color, plate, stagger, growSec'
  },
  {
    key: 'line',
    name: '折线图',
    desc: '纸卡上的折线一笔画出来，笔尖带圆点、画完终点脉冲，线下铺渐变；颜色按首尾涨跌（红涨绿跌）',
    fields: 'data（[数] 或 [{ label, value }]，首尾的 label 标在横轴上）, title, drawSec（默认 1.2）, area:false 不铺渐变, conv, zh, decimals, prefix, suffix, w, h, x, y, color'
  },
  {
    key: 'compare',
    name: '对比条',
    desc: '两三条横条比大小（A 对比 B）：一条条从左长出来、数值跟着滚；第一条强调色',
    fields: 'data（[{ label, value, color }]）, title, highlight, zh, decimals, prefix, suffix, w, h, x, y, color'
  },
  // ── 新闻 / 文档 ──
  {
    key: 'doc',
    name: '新闻卡',
    desc:
      '一张纸质新闻 / 报告卡（贴着胶带、卷角投影）：刊头、日期、标题、截图、正文。==关键句== 荧光笔划过（截图上用 region 框出要划的那块），' +
      '划的那一刻镜头再往那一句推一记。截图用 screenshot_webpage 截下来的新闻 / 报告（入库后当 asset）',
    fields:
      'masthead（刊头：「路透社」「华尔街日报」）, date, title（==重点==）, body（正文，==关键句== / ~~划掉~~）, asset（截图）, region（截图上要划的那块 { x, y, w, h }，图的比例）, ' +
      'markAt（默认卡片落稳后）, w（默认 0.82）, x, y, rot（默认 -1.2）, tape（默认 top）, plate'
  },
  // ── 地图 ──
  {
    key: 'map',
    name: '地图',
    desc:
      '一张地图卡：国家高亮、航线 / 油轮路线一条条描出来、地点钉依次落下。合规画法：没装 china 数据包时只画海陆轮廓、不画国界、不高亮中国 / 印度；' +
      '装了按标准国界、带南海诸岛；台湾 / 香港 / 澳门标「中国台湾」「中国香港」「中国澳门」；角上永远标「地图为示意图」',
    fields:
      'highlight（国家名数组：「沙特阿拉伯」「伊朗」）, fit（取景：国家名数组，或 "world"；不给按高亮 + 航线 + 钉）, routes（[{ path: [[经, 纬] 或 国家名, …], color, dash }]）, ' +
      'pins（[{ at: [经, 纬] 或 国家名, label }]）, labels:false 不标国名, color 高亮色, w（默认 0.86）, h, x, y'
  },
  // ── 粒子 / 成组 ──
  {
    key: 'rain',
    name: '撒钱 / 金币雨',
    desc: '钞票 / 金币 / 彩纸 / 一张素材从画面上方撒下来，每张自己飘、翻、转（同一个种子永远同一场雨），默认在遮挡层',
    fields: 'what（bills 钞票 / coins 金币 / confetti 彩纸 / asset）, asset, symbol（$ ¥）, count, size（一张占画面宽，钞票默认 0.2）, fallSec, spread（多久撒完，默认 0.9）, loop, x, w（撒的范围）, delay'
  },
  {
    key: 'icons',
    name: '成组小图标',
    desc: '一排 / 一格小图标依次弹出（Tabler 图标，mg_reference topic=icons 查名字）：highlight 前几个亮色、其余灰 —— 「10 个人里有 3 个」「五家公司」',
    fields: 'names（图标名数组）或 icon + count, highlight（前几个亮）, labels（每个下面一行小字）, cols, size（默认 0.055）, stagger（默认 0.07）, color, dim, plate:false 不要底托, x, y'
  },
  // ── 第五版：设备屏幕 ──
  {
    key: 'screen',
    name: '设备屏幕',
    desc:
      '手机 / 平板 / 笔记本 / 显示器 / 老电视 / 相框 / 拍立得，屏幕里放图片、**视频**，或者 content:"prev" 放上一镜的最后一张画面 —— ' +
      '配 trans:"screen"（画中画拉出：上一镜缩进屏幕、镜头从屏幕里拉出来）；content:"next" 的屏幕配下一镜的 trans:"through"（冲进屏幕穿到下一镜）。' +
      '讲 App、网页、新闻直播、视频片段、老照片时比一张方图像样得多',
    fields:
      'device（phone / tablet / laptop / monitor / tv / frame / polaroid，不写竖屏 phone、横屏 tv）, asset（图片或视频）, content（"prev" / "next"）, in（视频从第几秒播）, loop, ' +
      'w（机身宽，画面宽的比例）, x, y, rot, color（机身色）, glare:false 关玻璃反光'
  },
  // ── 第六版：动态排版（look:"kinetic" 那一路的主力，别的配色档也能用）──
  {
    key: 'phrase',
    name: '动态排版',
    desc:
      '一句话拆成一个个词按语速出（动态排版风的主角）：**词** 大号强调色、*词* 大号墨色、~~词~~ 大号带删除线、其余小号灰字，大小词挤成一块；' +
      '| 分行，行首 < / > 这一行左 / 右对齐（「than」贴着「you.」右上那种错开）。每个词由虚变实、略缩小落位（wordIn 换）；' +
      '写了 say 程序按转写的词时间戳给每个词定时间（times），没有就按 wordSec。换句时上一句 out:"recede" 虚化退后、留在后面垫底。' +
      'box 给每行垫一块字框（白 / 黑 / 强调色：访谈视频上的字幕框那种，框先长出来、字再浮现）',
    fields:
      'text（必填，例：「**comfort**|is a|*death*」「that were|*no* **smarter**|>than|*you.*」；中文要逐词出就用空格隔开）, ' +
      'size（大号词字号，画面高的比例，默认 0.068）, small（小号是大号的几成，默认 0.36）, w（整块最宽，默认 0.84）, x, y（默认 0.42）, align（center / left / right）, ' +
      'italic（默认 true 大号词斜体）, font（"serif" 衬线）, wordIn（blur 默认 / pop / rise / slide / fade / type）, wordSec（默认 0.22）, times（每个词的秒数，从 delay 算）, ' +
      'color（大号墨色词的颜色）, accent, mute（小号词的颜色）, box（true / "white" / "black" / "accent"）, strikeColor, lead'
  },
  {
    key: 'shape',
    name: '形状',
    desc:
      '圆 / 圆环 / 圆点 / 胶囊 / 圆角块 / 三角（对角块）/ 泼墨 / 坡地，纯色平涂：装饰（角上的大绿圆点、底边的泼墨、地平线的坡）、' +
      '给字垫底（胶囊签、白卡），也是形状转场的接口（dot 过渡缩成的那个点、bloom 盖满的那个圆）。' +
      'morph 让它变形：一个点长成写着字的胶囊 / 卡片（「Present」「Real life」）；ring + draw:true 圆环一笔画出来；默认 enter「长出来」',
    fields:
      'shape（circle 默认 / ring / dot / pill / rect / tri / splat / hill）, size（圆类直径，短边比例：circle 0.5、dot 0.05）, w / h（其余的宽高，画面宽 / 高的比例）, radius（rect 圆角 0–0.5）, ' +
      'corner（tri 的直角在哪：br 默认 / bl / tr / tl）, curve（hill 的弧度）, color（accent 默认 / accent2 / ink / white / black / #hex）, soft 0–1 软边, stroke（ring 线宽）, draw（ring 画出来）, ' +
      'text, textColor, morph（{ to: pill / rect / circle / dot, at 秒, sec, w, h, size, radius, color, text }）, x, y, layer（装饰放 bg）'
  },
  {
    key: 'checklist',
    name: '清单打勾',
    desc:
      'UI 清单：行一行行升上来，全出完再一个个打勾（「Housing / Food / Travel」的胶囊开关、「To Do List」的复选框）；state:"cross" 打叉（「stop doomscrolling」那一项）、"empty" 留空。' +
      '每行一声轻点、打勾「咔哒」、打叉「错误」',
    fields:
      'rows（["文字", { text, state: check / cross / empty, icon: Tabler 图标名, at 秒 }]，最多 10 行）, style（pill 默认深色胶囊 / box 方框行）, title（顶上一张白签）, ' +
      'w（默认 0.62）, size（字号，画面高比例，默认 0.024）, rowSec（行间隔，默认 0.16）, checkAt（第几秒开始勾）, checkSec（勾的间隔，默认 0.32）, accent, color, pill（胶囊色）, x, y'
  },
  {
    key: 'symbol',
    name: '线稿符号',
    desc:
      '自己会动的线稿符号：heart 心跳（ring:true 套一个白圈 + 心电图线，「心跳圈」）/ clock 指针在走 / check 打勾 / cross 打叉（一笔画出来）/ ecg 心电图 / icon 一个 Tabler 图标。' +
      '常和 dot 过渡配：上一镜收成一个点、这一镜从点长成这个符号',
    fields: 'symbol（heart 默认 / clock / check / cross / ecg / icon）, icon（symbol:"icon" 时的 Tabler 名）, size（直径，短边比例，默认 0.22）, ring, ringColor, ecg:false, bpm, speed（clock 每秒转几圈）, from, plate:false, color, x, y'
  },
  // ── 第七版：UI 模拟（22 条参考片里的聊天气泡、搜索框、通知、弹窗、窗口、按钮）──
  {
    key: 'ui',
    name: 'UI 模拟',
    desc:
      '程序画的界面：bubble 对话气泡（「Are you sure?」）/ search 搜索框打字（Google 那种，光标在闪）/ notify 手机通知横幅（「+ $1,000,000」）/ alert 弹窗（style:"win98" 老 Windows 灰框）/ ' +
      'window 电脑窗口（style:"win" 蓝标题栏，默认 mac 三个点）/ button 按钮（swap 到点被另一种颜色从左往右填满、换字：BUY → SOLD）。enter:"type" / "words" / "scramble" 字逐个出',
    fields:
      'ui（bubble 默认 / search / notify / alert / window / button）, text（| 分行）, title（通知 / 弹窗 / 窗口的标题）, time（通知右上角，默认 now）, icon（通知图标的字）, ' +
      'buttons（弹窗按钮 ["Cancel","OK"]，最多 3 个）, style（alert:"win98" / window:"win"）, tail（气泡尖角 left 默认 / right / bottom / none）, ' +
      'swap（button：{ text, color, at 秒, sec }）, size（字号，画面高比例，默认 0.026）, w, h（window）, color（强调色：通知图标 / 按钮）, plate（底色）, ink（字色）, x, y'
  }
]

/** 设备屏幕的机型（screen 元件的 device，和引擎 SCREEN_DEVICES 对得上） */
export const REEL_SCREEN_DEVICES: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'phone', name: '手机' },
  { key: 'tablet', name: '平板' },
  { key: 'laptop', name: '笔记本' },
  { key: 'monitor', name: '显示器' },
  { key: 'tv', name: '老电视' },
  { key: 'frame', name: '相框' },
  { key: 'polaroid', name: '拍立得' }
]

/**
 * 物件自己的动画（元件上写 anim，第五版）。用户原话：「当配音当中有美元相关的内容时，现在的效果就是一张美元图……
 * 可以做一个扑克牌一样扇形展开，然后收回」。一张图能变成一把、一摞、一圈；自己会跳、会抖、会翻；也能加一层光。
 * 和引擎 reel.js 的 ANIMS 一一对应（自检会比）。
 */
export const REEL_ANIMS: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  { key: 'fan', name: '扇形展开', desc: '一张变成一把（count 默认 5），像扑克牌那样捏着下沿扇形展开、停 animSec 秒、再收回成一张（close:false 不收）。钱、卡、票、照片、牌' },
  { key: 'spread', name: '摊成一排', desc: '一摞往两边推开摊成一排（count 默认 4）、停一会再收回。几款产品、几张证件、几份合同' },
  { key: 'stack', name: '叠高', desc: '一张张从上面落下来叠高（count 默认 5，animSec = 叠完用多久）。硬币越堆越高、书一摞、箱子码起来、库存' },
  { key: 'burst', name: '炸开', desc: '一圈小一号的复制往外炸开、带转、往下坠、淡掉（count 默认 10）。暴涨、爆款、撒钱、「一下子全没了」' },
  { key: 'orbit', name: '环绕', desc: '一圈小的绕着它转（转到后面的在后面，像三维），animSec = 转一圈多久。生态、围绕一个核心、卫星、粉丝' },
  { key: 'pulse', name: '心跳', desc: '「咚咚」跳两下、一个周期一次（animSec 默认 1.1）。重点、心动、警告' },
  { key: 'shake', name: '抖动', desc: '每个周期抖半秒（闹钟响、手机振、生气、发抖）' },
  { key: 'wobble', name: '果冻', desc: '压扁拉长地颤几下（支点在底边）。软、可爱、Q 弹、落地' },
  { key: 'flip', name: '翻面', desc: '每个周期绕竖轴翻一圈（硬币翻面、卡片翻过来）' },
  { key: 'spin3d', name: '立体转', desc: '一直绕竖轴匀速转（金币、logo、奖杯在展台上转）' },
  { key: 'cross', name: '横穿', desc: '从画面一边开到另一边（车开过去、飞机飞过去、人走过去；from:"right" 反方向），animSec 不写 = 用完这一镜剩下的时间' },
  { key: 'shine', name: '扫光', desc: '一道斜的亮光从物件上扫过（只亮在物件本身上），一个周期一次。奢品、金卡、新品、「高级」' },
  { key: 'sparkle', name: '闪光', desc: '物件边上几颗星星轮流闪。新的、干净、亮晶晶、宝贵' },
  { key: 'ring', name: '波纹', desc: '一圈圈波纹往外扩（color 改颜色）。信号、提醒、定位、来电、广播' },
  { key: 'glow', name: '光晕', desc: '身后一团呼吸的光（color 改颜色，默认配色档的第二强调色）。珍贵、神圣、「最重要的那个」' },
  // 第七版
  { key: 'roll', name: '滚进来', desc: '从一边滚进来停住，转的角度 = 走过的路 / 半径（不打滑）。轮胎、硬币、球、齿轮；from:"right" 从右边滚' },
  { key: 'wave', name: '飘动', desc: '像旗子 / 布 / 纸一样飘（竖条按正弦错开的网格变形，左边沿钉住）。旗帜、横幅、钞票、海报；amp 幅度' }
]

/** 元件公共字段（第二版加的）：出场 / 镜内换图、待机动作、调色、音效、跟着旁白的词 */
export const REEL_ITEM_FIELDS =
  'out 出场（fly 飞走 / shrink 缩没 / fade 淡出 / peel 撕走 / drop 掉下去）+ outAt（这一镜第几秒走，不写 = 镜尾）+ outSec；' +
  'idle 待机（breathe / float / sway / none，贴纸默认 float）+ idleAmp；treat 调色（贴纸）；sfx:false 不出声 / sfx:"音效id" 换音效；' +
  'say:"旁白里的原话"（make_reel_scene 按转写的词时间换成 delay，要传 startSec）；' +
  // 第五版
  'anim 物件自己的动画（见「物件动画」：fan 扇形展开 / stack 叠高 / burst 炸开 / shine 扫光 / cross 横穿…）+ animAt（这一镜第几秒开始，不写 = 进完场）+ animSec + count + spread + amp + close；' +
  'blur 0–1.5 虚焦（near 层默认 0.6）；视频素材（贴纸 / 屏幕 / 底）in = 从视频第几秒开始播、loop:true 循环；' +
  // 第六版
  'treat:"silhouette" 抠像压成纯色剪影 + tone（white / ink / accent / #hex）；out:"recede" 虚化退后（换句时上一句退到后面垫底）；' +
  // 第七版（22 条 Vox / EarnEdits 参考片）：任何元件都能写
  'blend 混合模式（screen 黑底的火 / 烟 / 光直接叠、multiply 白底线稿、difference 反相…）；' +
  'fill 字里透出画面（"bg" 这一镜的照片底 / { asset } 一张素材 / "ghost" 深色半透明 / "glass" 白色半透明）+ fillAlpha + fillDim（压暗 0–1）；' +
  'echo 身后一个慢慢放大的虚影（true 或 { scale 默认 1.6, alpha 默认 0.14 }）；tilt 3D 透视（{ x 后仰度, y 侧转度, to:{ x, y } 这一镜慢慢转到, sec }）；' +
  'quad 四角钉（[左上 x,y, 右上 x,y, 右下 x,y, 左下 x,y] 画面比例：把元件钉进照片里的屏幕 / 广告牌 / 纸上，网格变形那一路）；enter:"write" 写出来、"scramble" 乱序拼出'

/**
 * 第七版：贴纸（抠像主体）的样式字段。22 条参考片里抠像不是「贴上去就完了」—— 人从圆框里伸出头、背后一圈圈同心环在扭、
 * 绕着转的 3D 轨道环、背光一侧一圈轮廓光、地上一道倒影、劈成两半合上、白色排线擦掉露出本色、硬币一样翻面换图……
 */
export const REEL_STICKER_FIELDS =
  'matte 抠像（"person" 人像 / "object" 物体 / { points:[[x,y]…], box:[x0,y0,x1,y1] } 点哪抠哪；图片走 AI 抠像 / SAM，视频走 AI 视频抠像出透明视频）；' +
  'key 色度抠像（"green" / "blue" / "black" / "white" / #hex / { color, tol, soft }：绿幕、黑底火光、白底产品）；treat:"keep" + keepColor 只留一种颜色；' +
  'frame:"circle" 圆框（ring 圈色 / false、ringWidth、circle 圆的大小 0.3–1.2、plate 圆里的底色）+ popOut:"top" 头伸出圆框 / "all" 整个人盖在圈上（要 matte 或程序自动抠）；' +
  'frame:"stamp" 齿孔邮票（brand 左上、caption 左下、value 右下竖排）；' +
  'backdrop:"contour" 沿轮廓一圈圈往外扩的同心环（{ colors:[…], width px@1080, wobble, flow:true 往外流 }）/ "hole" 背后撕开一个洞（{ size, ring }）；' +
  'ring3d 绕着转的 3D 轨道环（true 或 { tilt, roll, rx, y, count, color, width, speed, ball }）；rim 单边轮廓光（true 或 { color, x, y, blur, alpha }）；' +
  'mirror 地上一道倒影（true 或 { alpha, fade, gap }）；fade 边缘融进底（"bottom" / true / { bottom, top, left, right }）；' +
  'split 劈成两半合上（true 或 { angle, gap, at, sec, break:true 反过来裂开 }）；scribble 白色排线擦掉露出本色（true 或 { color, angle, density, at, sec, dir }）；' +
  'swap 同一个位置换图（[{ at 秒, asset }]，或 assets:[…] + swapEvery 秒按节拍轮换）+ swapFx（cut / pop / flip 硬币翻面）；cutColor 模切边换颜色'

/** 第七版：底的字段（bg 里写） */
export const REEL_BG_FIELDS =
  'swap 一镜里换底（[{ at 秒, asset | kind | treat, fx }]，人 / 物件 / 字不动只换后面：fx cut 硬换 / blocks 色块跳 4 帧 / ink 墨团涌过来 / sweep 一道光扫过 / negative 负片一帧 / flash 白闪一帧；front:false 这一张不要前景）；' +
  'front 前景抠出来盖在字上（true / "person" / "object" / { points, box }：照片底里的人 / 物件抠一份盖在大字上面，字像插在人后面；换底时人留在原地）+ frontAbove（前景压在哪一层下面，默认 fg 大字层之上、遮挡层之下）'

/** 第七版：整屏覆盖层（make_reel_scene 的 overlay 参数） */
export const REEL_OVERLAY_FIELDS =
  'gobo 窗格光影（true 或 { angle 度, count 1–10, strength 0–0.9, drift }：百叶窗 / 窗框的影子斜着压在整个画面上、慢慢走）, aberration 常驻红青色差（错开几像素 px@1080，1–6；只在细线小字上看得见）, ' +
  'halftone 网点 0–1 + cell 网点大小, lines:"v" | "h" 细竖线 / 横线纹理 + lineAlpha'

/** 第七版的几张小清单（和引擎 reel.js 对得上，自检会比） */
export const REEL_BLENDS = ['screen', 'lighter', 'add', 'multiply', 'overlay', 'soft-light', 'softlight', 'difference', 'color', 'luminosity'] as const
export const REEL_UI_KINDS = ['bubble', 'search', 'notify', 'alert', 'window', 'button'] as const
export const REEL_BG_SWAP_FX = ['cut', 'blocks', 'ink', 'sweep', 'negative', 'flash'] as const
export const REEL_STICKER_FRAMES = ['print', 'circle', 'stamp'] as const
export const REEL_KEY_NAMES = ['green', 'blue', 'black', 'white'] as const

/**
 * 出场。参考片里切点前的那一镜**不做出场** —— 出场是给「镜内换图」用的：一张飞走、下一张进来（新元件的 delay ≥ 上一张的 outAt），
 * 不用每换一张图就硬切一刀。
 */
export const REEL_EXITS: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  { key: 'fly', name: '飞走', desc: '往一侧甩出去（to: left 默认 / right / top / bottom），越走越快' },
  { key: 'shrink', name: '缩没', desc: '原地缩到没有，边缩边转一点' },
  { key: 'fade', name: '淡出', desc: '原地淡掉（最安静，不配音效）' },
  { key: 'peel', name: '撕走', desc: '像贴纸被揭起来：往一侧歪着往上飘走（拼贴风格最搭）' },
  { key: 'drop', name: '掉下去', desc: '往下掉出画面，边掉边转' },
  { key: 'recede', name: '虚化退后', desc: '虚掉、缩一点、变淡，但**留在画面里**垫底 —— 动态排版换句的标配（上一句退后，下一句在前面对焦）；不配音效' }
]

/** 待机小动作（进场之后一直在，幅度很小：「这东西是活的」） */
export const REEL_IDLES: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  { key: 'breathe', name: '呼吸', desc: '轻轻缩放（2.4 秒一次）' },
  { key: 'float', name: '漂浮', desc: '上下漂一点、带一点转（贴纸默认）' },
  { key: 'sway', name: '摇摆', desc: '绕上沿左右摆（挂着 / 钉着的东西；带图钉的贴纸默认）' },
  { key: 'none', name: '不动', desc: '' }
]

/**
 * 统一调色：网上找的图色调五花八门，按配色档统一一下才像同一套美术。图加载好之后每张做一次（像素处理）。
 * **人脸照片别加 mono / duotone / halftone**：那个元件上给 treat:"none"。
 */
export const REEL_TREATS: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  { key: 'none', name: '原样', desc: '不调（人脸照片用这个）' },
  { key: 'unify', name: '统一色调', desc: '降一点饱和、提一点对比、往纸色偏一点、加细颗粒（真实照片底默认）' },
  { key: 'mono', name: '黑白', desc: '黑白 + 对比（纪录黑白档默认）' },
  { key: 'duotone', name: '双色调', desc: '按亮度映射到配色档的暗部色 → 亮部色' },
  { key: 'halftone', name: '半调网点', desc: '黑白网点（报纸 / 波普感）' },
  { key: 'print', name: '报纸印刷', desc: '低饱和、偏纸色、层次压一点、颗粒' },
  { key: 'silhouette', name: '纯色剪影', desc: '抠像压成一块纯色剪影（白色人群、黑色握手剪影）；颜色写在元件的 tone（white / ink / accent / #hex，默认墨色）' },
  {
    key: 'keep',
    name: '只留一种颜色',
    desc: '黑白照片里只留一种颜色（法拉利那条只有车是红的、Gucci 只留绿红条）：留哪种写 keepColor（颜色名 / #hex，默认配色档的强调色），keepTol 色相容差 0.02–0.4（默认 0.09）'
  }
]

/** 自动音效的档位（make_reel_scene 的 sfx 参数） */
export const REEL_SFX_MODES: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  { key: 'normal', name: '正常', desc: '默认：入场 / 出场 / 过渡 / 打字 / 印章都配，挤在一起的按优先级留（一秒最多 4 个）' },
  { key: 'sparse', name: '只留重点', desc: '只留过渡、印章、数字滚动、荧光笔、撒钱这些重点（一秒最多 2 个）' },
  { key: 'rich', name: '多一点', desc: '一秒最多 6 个，挨得更近也留' },
  { key: 'off', name: '关', desc: '场景不出声' }
]

/** 圈注的笔画（第七版加了 corners 四角取景框 / strike 一笔划掉） */
export const REEL_MARK_STYLES = ['circle', 'underline', 'box', 'cross', 'corners', 'strike'] as const
export const REEL_RAIN_KINDS = ['bills', 'coins', 'confetti', 'asset'] as const

// ── 第六版：动态排版的几张小清单（和引擎 reel.js 的 PHRASE_INS / SHAPE_KINDS / SYMBOLS 对得上，自检会比）──
/** phrase 逐词进场：blur 由虚变实（默认）/ pop 弹出 / rise 升起 / slide 从左滑入 / fade 淡入 / type 逐字打出 */
export const REEL_PHRASE_INS = ['blur', 'pop', 'rise', 'slide', 'fade', 'type'] as const
/** shape 的形状 */
export const REEL_SHAPES = ['circle', 'ring', 'dot', 'pill', 'rect', 'tri', 'splat', 'hill'] as const
/** symbol 的符号 */
export const REEL_SYMBOLS = ['heart', 'clock', 'check', 'cross', 'ecg', 'icon'] as const
/** 能写颜色名的地方（color / accent / box / transColor…）认的名字；其余写 #hex */
export const REEL_COLOR_NAMES = ['accent', 'accent2', 'ink', 'mute', 'paper', 'white', 'black'] as const
export const isReelColor = (v: unknown): boolean =>
  typeof v === 'string' && ((REEL_COLOR_NAMES as readonly string[]).includes(v.trim()) || /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v.trim()))
/**
 * 动态排版风（look:"kinetic"）自动轮着配的过渡：形状接形状为主（dot / bloom / slide / liquid），
 * 圆形展开、虚焦、推进物件、匹配剪穿插，硬切极少（参考片六条几乎没有硬切）。
 */
export const REEL_KINETIC_TRANS = ['dot', 'bloom', 'slide', 'liquid', 'iris', 'defocus', 'zoomin', 'match', 'screen', 'cut'] as const

/**
 * 入场。参考片里切点之后 4–8 帧，新镜头的主角就进来了 —— 离开的那一镜**不做出场**。
 * 实测：手机从下方大特写升起落位约 14 帧（fly）、标签卡从左侧斜着飞入约 7 帧（fly + from=left）、
 * YOU TALK 约 2 帧一个字母（type）、ALL ALREADY ON BOARD 约 5 帧一个词（words）。
 */
export const REEL_ENTERS: ReadonlyArray<{ key: string; name: string; desc: string }> = [
  { key: 'pop', name: '弹出', desc: '带一点过冲（默认）' },
  { key: 'fly', name: '飞入', desc: '从画外大尺寸、带倾斜飞进来，边走边缩边转正（from: bottom 默认 / left / right / top）—— 手机、标签卡都是这个' },
  { key: 'rise', name: '升起', desc: '从下方升起一点 + 放大，强 ease-out' },
  { key: 'blur', name: '虚入', desc: '由虚变实（AT COMPUTEX 那种）' },
  { key: 'type', name: '逐字打出', desc: '一个字一个字露出来（charSec 默认 0.075）；title / label / band / ui 能用' },
  { key: 'words', name: '逐词出现', desc: '一个词一个词出来（wordSec 默认 0.18；中文按 | 分的行一行一行出）' },
  { key: 'none', name: '直接出现', desc: '没有入场（tiles / sign / band / cloud 默认这个，它们自己有节奏）' },
  // 第五版：用户「素材也只有简单的入场」—— 参考片里物件是掉下来、砸下来、发牌、展开、挂上去、冒出来、显影出来的
  { key: 'drop', name: '掉落回弹', desc: '从上面掉下来、落地压扁一下弹一点再站稳（镜头跟着轻震）。东西「掉」进画面、价格跌、砸下来的消息' },
  { key: 'slam', name: '砸下', desc: '从镜头前 2.5 倍狠狠砸到原大，镜头震一下（印章那种力度）。结论、爆点、重音上的大字' },
  { key: 'spin', name: '旋入', desc: '转着圈从小变大落位。硬币、logo、轮子、「转眼之间」' },
  { key: 'flip', name: '翻入', desc: '像卡片绕竖轴翻过来（侧着时暗一点）。卡片、证件、扑克、揭晓背面' },
  { key: 'unfold', name: '展开', desc: '像折着的纸从上沿往下展开。信、地图、清单、文件、横幅' },
  { key: 'swing', name: '摆入', desc: '挂在钉子上摆进来、阻尼摆几下停住。招牌、价签、吊牌、相框' },
  { key: 'slide', name: '滑入', desc: '从一边（from: left 默认 / right / top / bottom）长距离滑进来、急停，带一点拖影。标签、条目、侧栏' },
  { key: 'zoom', name: '由远及近', desc: '从很远（很小、很虚）飞到眼前。远方来的、未来、「突然出现」' },
  { key: 'bounce', name: '弹跳', desc: '弹簧一样冲过头、来回弹两三下。可爱、轻松、出乎意料' },
  { key: 'wipe', name: '擦出', desc: '从一边擦出来（from 定方向），像打印 / 刷出来。字、标签、条幅、截图' },
  { key: 'deal', name: '发牌', desc: '从下面的「牌堆」甩出来、带着转落位，相邻两张左右交替。一组卡片 / 照片 / 选项一张张发出来（配 delay 错开）' },
  { key: 'stick', name: '拍上', desc: '一巴掌拍上去：大一点歪一点、一下贴住。便签、贴纸、照片贴墙、证据' },
  { key: 'iris', name: '圆形展开', desc: '从中心开一个圆露出来。人像、圆形 logo、「聚焦到它」' },
  { key: 'emerge', name: '冒出', desc: '从一条看不见的地平线（它的底边）后面冒出来、冲过头一点。产品登场、建筑拔地而起、「冒头」' },
  { key: 'glitch', name: '故障闪入', desc: '亮灭几下 + 错位 + 红青色散。科技、黑客、AI、数据、出问题' },
  { key: 'develop', name: '显影', desc: '拍立得那样从一片发白发灰慢慢显出颜色。老照片、回忆、证据照片' },
  { key: 'scatter', name: '碎片聚合', desc: '切成碎块从四面八方飞回来拼上。拼起来、组装、真相拼图、整合' },
  { key: 'grow', name: '长出来', desc: '从一个点长出来、略冲过头（形状 / 符号默认这个）。圆点、圆环、心跳圈、胶囊签、地球' },
  // 第七版
  {
    key: 'scramble',
    name: '乱序拼出',
    desc: '字母不按顺序、每一拍随机多亮几个，很快拼齐（MICHELIN GUIDE / EDITORS 那种，charSec 默认 0.045）；title / label / band / ui 能用'
  },
  { key: 'write', name: '写出来', desc: '一道软边从左往右扫过、扫过的露出来，像签名 / 手写一样写出来（inSec 默认 0.9，Jensen Huang 那条）；什么元件都能用，签名字、手写大字最像' }
]

/**
 * 镜头之间。第一版只照 NVIDIA 一条参考片做，那条的真切点全是硬切；
 * 第五版逐帧看了金字塔 / 汽车史 / 1930 乌拉圭 / Sam Altman 四条（用户：「讲解主打一个镜头连续……每段素材之间的过渡方式也是有多种」）：
 * 镜头横移时石墙边缘从镜头前划过去、上一幕缩进电视屏幕、小足球接成下一幕的大足球、云团铺满再散开、画面转 90°、色块错落划过 ——
 * 切点上前后两幕常常同时在画面里。引擎在过渡窗口里两镜一起画（reel.js 的 pairFrame），所以这些都能做。
 *
 * 之前这里写过一个「频闪：每 4 帧一闪」—— 是读错了：参考片是 15fps 一拍二放在 30 的容器里，
 * 快速甩镜那一段每张画面停两帧，场景检测把这种跳帧当成了连续的切点。画面本身是一记连续的竖向甩镜。
 *
 * group：camera 镜头连续（镜头运动穿过去 / 借画面里的东西接）、object 物件参与、graphic 图形转场、light 光和故障。
 */
export const REEL_TRANS: ReadonlyArray<{ key: string; name: string; desc: string; group?: 'camera' | 'object' | 'graphic' | 'light' }> = [
  { key: 'cut', name: '硬切', desc: '离开的那一镜不做出场。一条片子留几刀硬切当节奏（重音、反转、快节奏的列举），别全是硬切' },
  {
    key: 'whip',
    name: '甩镜',
    group: 'camera',
    desc: '上一镜最后 0.3 秒同方向加速甩出，这一镜从画外甩进来、先快后慢地落位，带纵向拖影，近的层走得快（whipDir: up 默认 / down / left / right，whipSec 默认 0.8）。参考片开场就是这一下'
  },
  {
    key: 'push',
    name: '推镜穿越',
    group: 'camera',
    desc: '上一镜最后 0.3 秒加速往里推（越推越快），在速度最快的那一帧切；这一镜从远处（0.7 倍）接着冲进来、减速落稳，带放射状的运动模糊。EarnEdits 换大段落就是这一下，全片一两次'
  },
  { key: 'blink', name: '眨眼黑场', desc: '先 2 帧纯黑再硬切进来（SAME INTERACTION → NVIDIA 那一刀）', group: 'light' },
  { key: 'white', name: '白闪', desc: '先 2 帧纯白再硬切进来', group: 'light' },
  {
    key: 'zoomin',
    name: '推进物件',
    group: 'object',
    desc:
      '物件级转场：上一镜最后 0.45 秒冲着画面里的一个物件越推越快、放到铺满画面（transFrom = 上一镜的元件序号；非 route 老写法 from 也认，默认最大的那张贴纸 / 卡片），' +
      '切进这一镜接着从 1.25 倍落下来 —— 「贴纸放大成下一镜的底」「镜头推进照片里」。这一镜的底用同一张图最像'
  },
  { key: 'tear', name: '撕纸', desc: '上一镜的最后一张画面从左往右被撕开（锯齿撕边 + 白色纸芯 + 投影），露出这一镜（约 0.55 秒）', group: 'graphic' },
  { key: 'page', name: '翻页', desc: '一张纸从右边扫过来盖住画面，盖满的那一刻切，再往左扫走（前后各 0.4 秒）', group: 'graphic' },
  // ── 第五版：两镜合成（过渡里前后两镜同时画）──
  {
    key: 'through',
    name: '穿越',
    group: 'object',
    desc:
      '冲着上一镜的物件（transFrom = 上一镜元件序号；非 route 老写法 from 也认，默认最大的那个）越推越快，下一镜先出现在**物件的轮廓里**（贴纸的剪影、屏幕、照片卡），铺满后切，带放射状拖影 —— ' +
      '穿过窗户 / 屏幕 / 一张照片 / 一个字进到下一幕。上一镜放一个 content:"next" 的 screen 就是「冲进手机屏幕」'
  },
  {
    key: 'pass',
    name: '前景划过',
    group: 'camera',
    desc:
      '镜头横移，上一镜的那个物件（from）被放大、虚焦、压暗，从镜头前整块扫过去 —— 借上一段素材的边当前景，切点藏在它后面，下一镜从另一边跟进来。' +
      'dir：left 默认（往左扫）/ right / up（从下面升起来，像镜头拉起时一堵墙从前景冒上来）/ down。没有物件就拿上一镜的底当前景'
  },
  { key: 'defocus', name: '虚焦', group: 'camera', desc: '上一镜失焦、放大、发亮，最虚的时候换成下一镜再对上焦，中间飘过几个光斑 —— 回忆、梦、时间跳转、「后来」' },
  {
    key: 'match',
    name: '匹配剪',
    group: 'object',
    desc:
      '深度匹配：下一镜的主体（transTo = 这一镜元件序号）从上一镜主体（transFrom）的位置、大小、角度出发，落到自己的位置；切点上两帧叠化。' +
      '小足球接大足球、一张脸接另一张脸、旧手机接新手机、一个圆接另一个圆 —— 两个东西形状像的时候最好用'
  },
  { key: 'screen', name: '画中画拉出', group: 'object', desc: '这一镜放一个 screen 元件（content:"prev"）：上一镜的最后一张就在屏幕里，镜头从屏幕里面拉出来 —— 「这条新闻在电视上播」「这是手机上的一张图」' },
  { key: 'slice', name: '切片', group: 'graphic', desc: '上一镜切成竖条交错着上下抽走（dir:"left"/"right" 改成横条左右抽），露出这一镜' },
  { key: 'shatter', name: '碎裂', group: 'graphic', desc: '上一镜从主体那里（from）碎成三角碎片，朝镜头飞散、往下坠 —— 崩盘、打破、幻灭' },
  {
    key: 'grow',
    name: '万物生长',
    group: 'graphic',
    desc:
      '这一镜是静态照片底时，自动用本地 Depth Anything V2 按真实景物前后分块：近处先从底边升起，人 / 建筑 / 树依次跟上，天空最后；上一镜往后退、变暗。' +
      '模型没装、深度图失败、程序底或视频底自动按网格生长，不阻断成片。bg.depthGrow:false 只对这一镜关；depthBands 2–6、depthOrder near|far、depthSpeed 0.25–4、depthBlur 0–3'
  },
  { key: 'cover', name: '盖上', group: 'graphic', desc: '这一镜像一张纸从下面（dir：up 默认 / down / left / right）盖上来、带投影，上一镜往后退、变暗 —— 一份文件盖在另一份上、翻到下一张' },
  { key: 'iris', name: '圆形展开', group: 'graphic', desc: '从这一镜的主体（to）那里开一个圆，带一圈白边 —— 聚焦到一个人 / 一个点' },
  { key: 'spin', name: '旋转甩', group: 'camera', desc: '上一镜加速转 90°，这一镜接着转回正，带旋转拖影（dir:"left" 反着转）—— 天旋地转、局面反转' },
  { key: 'cloud', name: '穿云', group: 'camera', desc: '镜头往前冲，云团涌进来铺满画面，换镜以后往四周散开 —— 飞过去、去远方、换地点' },
  { key: 'blocks', name: '色块', group: 'graphic', desc: '配色档的几种颜色条错落着从一边划过来盖满、再划走（dir 定方向）—— 换章节、列下一条' },
  { key: 'glitch', name: '故障', group: 'light', desc: 'RGB 错位 + 横向撕裂 + 噪块，切点前后两镜一帧一帧交替闪 —— 科技、AI、黑客、出事了' },
  { key: 'leak', name: '漏光', group: 'light', desc: '暖色光斑从一边扫过去，最亮的那一帧切 —— 温暖、回忆、高光时刻' },
  { key: 'flip', name: '翻转', group: 'graphic', desc: '整个画面像一张卡片绕竖轴翻过去（有透视），背面是这一镜（dir:"left" 往另一边翻）—— 另一面、对比、反转' },
  // ── 第六版：动态排版的形状过渡（transColor 换颜色，不写按强调色）──
  {
    key: 'dot',
    name: '收成圆点',
    group: 'object',
    desc:
      '上一镜缩进一个白边圆镜（圆心在 transFrom 那个元件上）、越缩越小、糊成一个小点（圆镜外面一直是上一镜的底）；小点挪到这一镜 transTo 的元件那里，长成圆形遮罩把这一镜露出来。' +
      '小点不写 transColor 时是这一镜的底色（黑底上缩成白点、白点长开就是下一幕的白影棚）；两镜底色差不多时用强调色 —— ' +
      '清单缩成一个绿勾、绿勾长成心跳圈；一个结论缩成一个点、点打开下一幕'
  },
  { key: 'bloom', name: '色块圆盖', group: 'graphic', desc: '强调色（transColor）大圆带软边从 dir 那一侧（up = 从下往上，默认）长进来盖满全屏，再淡掉露出这一镜 —— 这一镜是同色影棚 / 纯色卡时就是「绿色变成下一幕的底」' },
  { key: 'slide', name: '卡片横滑', group: 'camera', desc: '两镜缩成两张圆角卡片，上一镜往 dir（left 默认）滑走、这一镜跟着滑进来，中间一道缝，到位后放大回整屏 —— 访谈片段一张推一张、「另一个例子」' },
  { key: 'liquid', name: '液体灌满', group: 'graphic', desc: '一道液柱（transColor，默认第二强调色）从上沿倒下、液面带波浪涨满全屏，切点后液面往下退露出这一镜 —— 果汁、油、水、「灌满」「淹没」' },
  // ── 第七版：22 条 Vox / EarnEdits 参考片里反复出现、前面没有的 ──
  { key: 'negative', name: '负片闪', group: 'light', desc: '切点上插 1–2 帧去色反相的负片再进来（闪回感；EarnEdits 的大切点几乎都有这一下）—— 回忆、震惊、「但是」' },
  { key: 'tv', name: '老电视切台', group: 'light', desc: '切点上三帧：过曝 → 雪花和扫描线 → 中间一块白，再是新画面（老电视换台）—— 年代、新闻、「换个频道」' },
  { key: 'lights', name: '开灯', group: 'light', desc: '先黑场，再像开了灯一样从中间亮起来（光从中心往外漫开）—— 揭晓、开场、走进一个房间' },
  {
    key: 'sphere',
    name: '鼓成球',
    group: 'object',
    desc: '上一镜像被吹起来一样鼓成一颗带高光的球，缩进这一镜里的一个东西（transTo = 这一镜元件序号，眼球 / 硬币 / 地球 / 球），这一镜从那里展开 —— 「整个世界装进一颗球里」'
  },
  { key: 'shutter', name: '卷帘门', group: 'graphic', desc: '金属卷帘门从上面放下来盖满（带横纹和阴影），切点后再卷上去露出这一镜 —— 关店、打烊、下一家、「第二天」' },
  { key: 'curtain', name: '舞台幕布', group: 'graphic', desc: '两扇红丝绒幕布从两边合上（带褶皱），切点后拉开露出这一镜 —— 登场、揭幕、表演、「好戏开场」' }
]

/** 两镜合成过渡的方向（shot.dir） */
export const REEL_TRANS_DIRS = ['up', 'down', 'left', 'right'] as const

/** 一镜的推荐时长（秒）：实测 14 镜平均 3.5，最短 1.5、最长 6.0 */
export const REEL_SHOT_SEC = { min: 1.4, typical: 3, max: 6 }

/** 一拍几：参考片是 15fps 一拍二（全片 34% 的帧和上一帧一模一样）。0 = 每帧都动 */
export const REEL_KOMA = 15

/** 甩镜方向 */
export const REEL_WHIP_DIRS = ['up', 'down', 'left', 'right'] as const

const norm = (v: unknown): string => String(v ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '')

function resolve(list: ReadonlyArray<{ key: string; name: string }>, value: unknown): string | null {
  const v = norm(value)
  if (!v) return null
  return (
    list.find((x) => norm(x.key) === v)?.key ??
    list.find((x) => norm(x.name) === v)?.key ??
    list.find((x) => norm(x.name).includes(v))?.key ??
    null
  )
}

export const resolveReelSceneLook = (v: unknown): ReelLookKey | null => resolve(REEL_SCENE_LOOKS, v) as ReelLookKey | null
export const resolveReelBg = (v: unknown): string | null => resolve(REEL_BGS, v)
export const resolveReelCam = (v: unknown): string | null => resolve(REEL_CAMS, v)
export const resolveReelComp = (v: unknown): string | null => resolve(REEL_COMPS, v)
export const resolveReelLayer = (v: unknown): string | null => resolve(REEL_LAYERS, v)
export const resolveReelEnter = (v: unknown): string | null => resolve(REEL_ENTERS, v)
export const resolveReelTrans = (v: unknown): string | null => resolve(REEL_TRANS, v)
export const resolveReelFocusEase = (v: unknown): string | null => resolve(REEL_FOCUS_EASES, v)
export const resolveReelExit = (v: unknown): string | null => resolve(REEL_EXITS, v)
export const resolveReelIdle = (v: unknown): string | null => resolve(REEL_IDLES, v)
export const resolveReelTreat = (v: unknown): string | null => resolve(REEL_TREATS, v)
export const resolveReelTitleFace = (v: unknown): string | null => resolve(REEL_TITLE_FACES, v)
export const resolveReelFrame = (v: unknown): string | null => resolve(REEL_FRAMES, v)
export const resolveReelAnim = (v: unknown): string | null => resolve(REEL_ANIMS, v)
export const resolveReelScreenDevice = (v: unknown): string | null => resolve(REEL_SCREEN_DEVICES, v)
export const resolveReelTransDir = (v: unknown): string | null => resolveReelWhipDir(v)
export const resolveReelView = (v: unknown): string | null => resolve(REEL_VIEWS, v)
export const resolveReelPlace = (v: unknown): string | null => {
  const s = norm(v)
  const zh: Record<string, string> = { 右: 'right', 下: 'down', 左: 'left', 上: 'up', 右下: 'downright', 右上: 'upright', 左下: 'downleft', 左上: 'upleft' }
  return resolve(REEL_PLACES, v) ?? zh[s] ?? null
}
export const resolveReelWhipDir = (v: unknown): string | null => {
  const s = norm(v)
  const zh: Record<string, string> = { 上: 'up', 向上: 'up', 下: 'down', 向下: 'down', 左: 'left', 向左: 'left', 右: 'right', 向右: 'right' }
  if ((REEL_WHIP_DIRS as readonly string[]).includes(s)) return s
  return zh[s] ?? null
}

/** 场景页面：图文片引擎（resources/mg/kit/reel.js），参数在 MG.params.reel */
export const REEL_SCENE_HTML = [
  '<script src="kb-mg://lib/mg/kit/reel.js"></script>',
  '<script>MGReel.mount(MG.params.reel)</script>',
  ''
].join('\n')

/** 地图元件要的脚本（d3 + topojson + MGKit.geo）：只有用到地图的场景才带，不然每个场景白加载几百 KB */
export const REEL_MAP_SCRIPTS = [
  '<script src="kb-mg://lib/d3/dist/d3.min.js"></script>',
  '<script src="kb-mg://lib/topojson/dist/topojson-client.min.js"></script>',
  '<script src="kb-mg://lib/mg/kit/geo.js"></script>'
] as const

/** 场景页面（按用到的元件带上依赖） */
export function reelSceneHtml(opts?: { map?: boolean }): string {
  return opts?.map ? [...REEL_MAP_SCRIPTS, REEL_SCENE_HTML].join('\n') : REEL_SCENE_HTML
}
