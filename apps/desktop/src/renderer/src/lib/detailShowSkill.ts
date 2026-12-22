/**
 * 内置技能「细节展示口播」两份：
 * - koubo-detail-show（美妆类细节叠窗）：边化妆边讲 / 边做菜边讲 / 开箱测评 / 果园助农…，说到细节词就弹出对应素材的遮罩小窗，躲开人脸；
 * - koubo-outfit-show（穿搭类全身展示）：一块大位置放全身（主画面靠边，或一个大遮罩窗），其余位置放外套 / 上衣 / 裤子 / 鞋 / 包；讲解和展示（无口播）都行。
 *
 * 两份共用一个工具 make_detail_show（detailShowTools.ts）和一个效果 fx-split-detail-show（preview-engine 的 splitDetailShow.ts，
 * 编排和几何在 detailShowLayout.ts，题材模板在 detailShowLooks.ts）。
 *
 * 编排总表 / 模板表 / 样式表在 detailShowSkillTables.ts：那是从引擎数据表生成的静态文本（node tmp-audit/detail-show-skill-tables.cjs），
 * 这个文件不 import 引擎 —— 技能索引自检（tmp-audit/skill-index-check.cjs）会把引擎换成桩。
 *
 * 正文里不要写反引号（整份是模板字符串），工具名用「」括起来。
 */
import type { AgentSkill, AgentSkillRef } from './agentSkills'
import { DS_DETAIL_COUNT, DS_DETAIL_TABLE, DS_LOOK_LIST, DS_OUTFIT_COUNT, DS_OUTFIT_TABLE, DS_TEMPLATE_COUNT, DS_TEMPLATE_TABLE } from './detailShowSkillTables'

const DETAIL_REF: AgentSkillRef = {
  name: 'detail-arrangements',
  title: `美妆类细节叠窗 ${DS_DETAIL_COUNT} 种编排总表（编号 / id / 主画面怎么处理）`,
  body: `# 美妆类细节叠窗编排总表
arrangement 写 id 或编号（D12）。「主画面」：整屏 = 主画面不动，小窗叠在空处（脸上方太窄时主画面往下 / 往旁边让一点）；被推到一边 = 素材从一侧推进来、主画面整体平移，被推出画面的那一侧裁掉、人脸留在画面里；
遮罩窗 + 素材拼底 = 主画面变成圆 / 拱门 / 圆角窗，素材拼满底层；遮罩窗 + 主题底 = 主画面和素材都是遮罩窗，空处铺模板的主题底（渐变 + 会动的装饰）。
「同时最多」= 同时在场几个，超过的：一排 / 传送带类把旧的顶出画面，格子类把最早的换下去。

${DS_DETAIL_TABLE}

挑法：
- 近景（脸占画面一大块，美妆最常见）：头顶空间小，优先 push（推移入场）、tiles / board（主画面变遮罩）、callout（侧边指示线）、bottom（下巴下方一排）；top 类会让主画面往下让一点。
- 中景 / 半身：top / bottom / ring / scatter / corners 都放得下。
- 一组只有一个细节：swap（单窗切换）、callout、corners、push 大图；三个以上：一排顶开、传送带、环绕、散落、拼底。
- 地方不够的编排自动挑时不会被挑中；点名了一个放不下的，会改成在人脸外面散落摆放并提醒。`
}

const OUTFIT_REF: AgentSkillRef = {
  name: 'outfit-arrangements',
  title: `穿搭类全身展示 ${DS_OUTFIT_COUNT} 种编排总表`,
  body: `# 穿搭类全身展示编排总表
都有一块大位置放全身：edge = 主画面整屏、人往一侧挪（被推出去的那一侧裁掉），单品叠在另一侧；board = 全是遮罩：一个大窗全身 + 单品格（主题底）；
tiles = 全身遮罩窗压在单品拼成的底上；callout = 单品 + 指示线连到身上对应部位。竖排的单品按部位排上下（帽子 / 配饰 → 外套 / 上衣 → 连衣裙 → 包 → 下装 → 鞋）。

${DS_OUTFIT_TABLE}

挑法：
- 讲解类（边穿边讲）：edge（主画面靠边）最自然；要更「杂志感」用 board-magazine / board-mosaic / board-split-half。
- 展示类（只有音乐）：board 大窗 + swap / deck / filmstrip，或者 tiles；items 用 atSec，或 materials 依次出来（everySec）。
- 有单独的全身照 / 全身视频（不是主画面）：items 里那一组第一个写 full:"素材 id"，只在大窗类（board / tiles）编排里生效。`
}

const TEMPLATE_REF: AgentSkillRef = {
  name: 'templates',
  title: `细节展示口播 ${DS_TEMPLATE_COUNT} 套题材模板 + 24 种样式`,
  body: `# 题材模板（template）
一套 = 用哪一类编排 + 样式 + 优先轮的编排 + 细节词库（自动模式扫原话用）。

${DS_TEMPLATE_TABLE}

# 样式（look，和运动口播通用）
${DS_LOOK_LIST}

用户说「可爱 / 少女心」→ candy / pastel-dots；「高级 / 轻奢」→ luxury / minimal；「清新」→ mint / morning；「复古」→ vintage；「科技感」→ neon / glass。`
}

const COMMON_RULES = `## 别做坏的地方
- 素材要对得上词：说「口红」的时候窗里得是口红 / 涂口红的画面。素材库里的素材没看过画面就先「inspect_assets」（长视频「detect_scenes」切镜头，工具会按镜头说明定入点），对不上的宁可不放，别拿无关素材凑。
- 小窗永远不压脸：工具每组量几次人脸取并集、只在禁区外放；人脸取景不对（认错人、侧脸没认出）就「set_clip_face」标一下再重做。
- 时间线上的字幕不动：底部默认留给字幕（有字幕 17%）；加了字幕后再调一次，小窗会让开字幕区。
- 素材片段是工具按每个细节的时间摆在口播和效果条之间的轨上的（同时在场的各占一条轨），别手动挪；视频原声静音。
- 这一段别再叠别的分屏类效果（运动口播、卡片式口播、小窗卡点…，一个时间只认一个）。不要了用 mode:"remove"，别只删效果条。`

export const DETAIL_SHOW_SKILL: Omit<AgentSkill, 'source'> = {
  id: 'skill-koubo-detail-show',
  slug: 'koubo-detail-show',
  name: `细节展示口播·美妆类：说到口红就弹出涂口红的画面，遮罩小窗躲开人脸（${DS_DETAIL_COUNT} 种编排、${DS_TEMPLATE_COUNT} 套题材模板）`,
  description:
    '边化妆 / 边做 / 边讲解的口播：说到一个细节词（口红、眼影、粉底、番茄、屏幕、果园…）就把对应素材用圆 / 圆角 / 拍立得等遮罩小窗叠到画面上，永远不压脸；连着说几个就是一组，' +
    '顶部依次顶开、传送带、环绕人脸、散落、指示线、推移入场、主画面遮罩 + 素材拼底等 59 种编排。美妆 / 护肤 / 美食 / 探店 / 测评 / 数码 / 三农 / 家居 / 母婴 / 萌宠 / 珠宝都能用。',
  scenarios: [
    '美妆口播',
    '边化妆边讲',
    '化妆教程',
    '说到口红',
    '细节特写',
    '细节叠窗',
    '素材叠在画面上',
    '弹出素材',
    '画中画素材',
    '遮罩小窗',
    '传送带',
    '环绕人脸',
    '散落',
    '推移入场',
    '护肤口播',
    '美食教程',
    '探店口播',
    '好物测评',
    '开箱',
    '助农',
    '三农',
    '带货口播',
    '种草'
  ],
  tools: [
    'make_detail_show',
    'get_transcript',
    'anchor_quote',
    'read_timeline',
    'list_assets',
    'inspect_assets',
    'detect_scenes',
    'import_media',
    'find_footage',
    'search_web_media',
    'capture_preview',
    'set_clip_face',
    'set_project_format',
    'set_packaging_params',
    'update_plan'
  ],
  checkpoints: [
    '先「get_transcript」读一遍，列出要弹素材的细节词和大概时间（哪些连着说成一组），每个词配哪个素材（素材库已有 / 要「import_media」/ 没看过画面的先「inspect_assets」），跟用户说清楚再落',
    '按题材定模板（template，美妆 beauty / 护肤 skincare / 美食 food / 探店 explore / 测评 review / 三农 agri…）或者只定样式 look；编排让工具自动轮换，用户有偏好（只要推移 / 只要传送带 / 只要遮罩拼底）就用 style 或 arrangement',
    '落地后按返回的抓帧时间「capture_preview」：小窗有没有压到脸、窗里是不是讲到的那个东西、标签字清不清楚、推移那一帧主画面在挪而人脸还在画面里'
  ],
  refs: [DETAIL_REF, TEMPLATE_REF],
  body: `# 细节展示口播（美妆类细节叠窗）
> 博主对着镜头边化妆边讲：说到「先涂一层妆前乳」，右上角弹出妆前乳的特写；接着说「然后粉底液、气垫」，两个圆窗依次从顶部落下，新的居中、旧的往左顶；说到「口红选这支豆沙色」，画面从上往下推开，口红试色的大图推进来，主画面整体往下让、脸始终在画面里；最后说「眼影」，侧边一个小窗带着一根细线指到眼睛上。

## 画面怎么构成
- 主画面一直是口播本身。小窗是素材（视频 / 图片）裁进遮罩形状：圆 / 圆角 / 胶囊 / 拱门 / 六边形 / 爱心，边框跟着样式（白边贴纸 / 拍立得 / 胶片 / 双线 / 霓虹…），下沿压一个细节词标签（可带价格 / 色号）。
- 一组 = 连着说的几个细节词（间隔不超过 gapSec，默认 2.4 秒）。一组里新的一个来了，按编排动：新的居中把旧的顶开 / 一直走的传送带 / 一个个点亮的环绕 / 散落 / 叠放 / 翻牌换下一个 / 拼接重新分格。
- 人脸永远不被盖住：每组在这一段里量几次人脸取并集，小窗只放在禁区外；地方不够时主画面平移让位（推移类直接把素材推进来、主画面推到一边），被推出去的那一侧裁掉，人脸留在画面里、不进字幕区。
- 主画面变成遮罩窗的编排（tiles / board）：空出来的地方铺模板的主题底（渐变 + 会动的装饰），不是黑底；tiles 是素材拼满底层、主画面窗压在上面。

## 流程
1. 「read_timeline」确认口播在哪条轨；没转写先「transcribe_media」。「get_transcript」读一遍，挑出细节词：产品 / 工具 / 部位 / 食材 / 卖点（不是每个名词都弹，一句里最值得看一眼的那个）。
2. 素材：「list_assets」看有没有对应画面。没看过画面的先「inspect_assets」（长视频「detect_scenes」切镜头，工具会按镜头说明找到涂口红那一段做入点）；缺的「import_media」或「find_footage」/「search_web_media」找真实素材。
3. 「make_detail_show」一次落地：
   - 精确：items:[{ word:"妆前乳", asset:"素材 id" }, { word:"粉底液" }, { word:"口红", asset:"…", note:"#豆沙" }, …]（按说话顺序；word 在原话里找时间，没给 asset 就按词配素材）。
   - 省事：words:["妆前乳","粉底液","口红"]（素材按词自动配），或者什么都不给（按模板的细节词库扫原话，只放配得上素材的）。
   - 想让某一组用某种编排：那一组第一个写 arrangement（D12 / id），或者 style:["push","tiles"] 只用这几类。拿不准先 dryRun:true 看分组和配了哪个素材。
4. 「capture_preview」按返回的「抓帧」时间点看一遍（见 checkpoints）。素材配错了就在 items 里点名 asset 再调一次；人脸认错就「set_clip_face」后重做。
5. 只改视觉（模板 / 样式 / 小窗大小 / 标签 / 指示线）：再调一次 make_detail_show 带上新参数，或者「set_packaging_params」改那条细节展示效果（plan 是工具写的方案，别手改）。

## 编排（${DS_DETAIL_COUNT} 种，「load_skill」ref:"detail-arrangements" 看总表）
- 叠在主画面上：顶部 / 底部一排（新的居中旧的往左 / 右顶、左右交替顶开、整排居中、拍立得落下、蜂窝、爱心、翻牌、叠放）、传送带（顶 / 底 / 侧边，左右都行）、侧边竖排、环绕人脸、头顶弧线、散落（拍立得 / 气泡 / 贴纸）、四角、侧边指示线。
- 推移入场：从上 / 下 / 左 / 右推进来，主画面被推到另一边（一排 / 顶开 / 传送带 / 拼接 / 叠放 / 大图切换）。
- 主画面遮罩：圆窗 / 拱门 / 圆角 / 胶囊 / 椭圆 / 角落圆窗 + 素材拼满底层；或者主题底上全是遮罩窗（上大下小一排、环绕、左右竖排、散落、传送带、田字格、杂志拼贴、胶片条）。

## 模板和样式
- template（${DS_TEMPLATE_COUNT} 套）= 类别 + 样式 + 优先编排 + 细节词库：美妆 beauty、护肤 skincare、美发美甲 hair、美食 food、探店 explore、好物测评 review、数码 digital、三农 agri、家居 home、母婴 baby、萌宠 pets、珠宝 jewelry、健身 fitness、旅行 travel（穿搭类的见「koubo-outfit-show」）。
- look（24 种，和运动口播通用）单独换视觉；「load_skill」ref:"templates" 看每套模板用哪个样式、优先哪些编排。

## 怎么配
| 想要的感觉 | 参数 |
|---|---|
| 美妆一键配好 | template:"beauty" |
| 近景大脸，头顶没地方 | style:["push","tiles","callout"] |
| 素材多、要热闹 | style:["belt","scatter","row"] |
| 一个一个讲清楚 | style:["swap","callout"] |
| 主画面也变遮罩、整屏都是窗 | style:["mask"] |
| 不要标签 / 不要指示线 | labels:false / lines:false |
| 小窗大一点 | size:1.25 |
| 标签带价格 / 色号 | items 里 note:"¥99" / "#520" |

${COMMON_RULES}`
}

export const OUTFIT_SHOW_SKILL: Omit<AgentSkill, 'source'> = {
  id: 'skill-koubo-outfit-show',
  slug: 'koubo-outfit-show',
  name: `细节展示口播·穿搭类：一块大位置放全身，其余放外套 / 上衣 / 裤子 / 鞋 / 包（${DS_OUTFIT_COUNT} 种编排，讲解和无口播展示都行）`,
  description:
    '穿搭讲解 / 穿搭展示：主画面靠边、单品叠在另一侧，或者全是遮罩（一个大窗放全身 + 单品格），单品按部位排上下、可以用指示线连到身上、带价签；' +
    '有口播按说到的单品出，只有音乐的展示类按时间依次出。也用于探店大场景（门店全景做大位置、菜品做单品）。',
  scenarios: ['穿搭', '穿搭口播', '穿搭展示', 'OOTD', 'lookbook', '一周穿搭', '全身', '单品', '上衣裤子鞋', '男生穿搭', '服装带货', '探店全景', '大图加小图'],
  tools: ['make_detail_show', 'get_transcript', 'read_timeline', 'list_assets', 'inspect_assets', 'import_media', 'find_footage', 'capture_preview', 'set_clip_face', 'set_project_format', 'set_packaging_params', 'update_plan'],
  checkpoints: [
    '先确认是讲解（有口播，按说到的单品出）还是展示（只有音乐，按时间 / 卡点依次出）；单品素材从哪来（素材库 / 要导入），有没有单独的全身照要放进大窗（full）',
    '定模板（fashion 穿搭讲解 / lookbook 无口播展示 / menswear 男士 / store 探店大场景）和偏好：主画面靠边（edge）还是全是遮罩（board / tiles），跟用户确认',
    '落地后「capture_preview」：全身是不是完整（头到脚）、单品窗没压到脸、单品上下顺序对不对（上衣在上、鞋在下）、价签字清楚'
  ],
  refs: [OUTFIT_REF, TEMPLATE_REF],
  body: `# 细节展示口播（穿搭类全身展示）
> 博主站着讲今天的通勤穿搭：说到「外面是一件驼色大衣」，人往左边让，右边从上往下第一格滑出大衣的平铺图；「里面配白衬衫」第二格；「下面是直筒西裤，鞋子是乐福鞋」第三格换成西裤、鞋子落在最下面。换下一套时，画面变成杂志排版：左边一个大窗放全身，右边三张斜放的单品拍立得。

## 画面怎么构成
- 永远有一块大位置放全身：
  - edge（主画面靠边）：主画面整屏，人往一侧挪（被推出去的那一侧裁掉），另一侧叠单品窗；
  - board（全是遮罩）：一个大遮罩窗（圆角 / 拱门 / 胶囊 / 椭圆 / 直角）按全身取景（头顶留一点、尽量看到脚），其余位置是单品窗，空处铺模板的主题底；
  - tiles：全身遮罩窗压在单品拼成的底上。
- 单品按部位排上下：帽子 / 配饰 → 外套 / 上衣 → 连衣裙 → 包 → 下装 → 鞋（工具按词猜部位，也可以 role 指定）；callout 类用细线连到身上对应的位置。
- 标签：单品名 + 价格（note），价签卡类在图下面一截卡片写字。

## 流程
1. 讲解类：「get_transcript」读一遍，挑出单品词（外套、衬衫、半身裙、乐福鞋、托特包…）。展示类：不用转写，想好每件单品第几秒出（或者让工具按 everySec 依次出）。
2. 单品素材：「list_assets」找平铺图 / 细节特写（没看过画面的「inspect_assets」）；有单独的全身照 / 全身视频，想放进大窗就记下它的 id。
3. 「make_detail_show」：
   - 讲解：template:"fashion", items:[{ word:"大衣", asset:"…", note:"¥599" }, { word:"衬衫", asset:"…" }, …]；或 words:[…] 让工具按词配素材。
   - 展示（无口播）：template:"lookbook", items:[{ atSec:1.2, asset:"…", label:"针织开衫", role:"outer" }, …]，或只给 materials:[…] + everySec:1.5 依次出；一组第一个写 full:"全身素材 id" 让大窗放全身照。
   - 指定排法：那一组第一个写 arrangement（O1 / board-magazine-l / …），或 style:["edge"] / ["board"] / ["callout"]。
4. 「capture_preview」看（见 checkpoints）。全身被裁得太多（主画面是半身近景）就换 edge 类或者给 full 全身素材。

## 编排（${DS_OUTFIT_COUNT} 种，「load_skill」ref:"outfit-arrangements" 看总表）
- 主画面靠边：右侧 / 左侧三格、四格、圆形、两列网格、指示线、价签卡、新的在上往下推、竖向传送带、大窗翻牌 / 滑入、卡片叠放、拍立得；主画面居中两侧交替 / 两侧指示线 / 两侧散落。
- 主画面遮罩 + 单品拼底：拱门全身居中、胶囊全身靠左。
- 全是遮罩：左 / 右 / 中间大窗全身 + 三格 / 两格 / 四格 / 网格 / 两侧、拱门 / 胶囊 / 椭圆大窗、指示线、杂志排版、竖向传送带、叠放、翻牌、散落、无缝拼接、马赛克、蜂窝、拱门小窗、上大下小、爱心、胶片条、四角、价签。

## 模板
fashion 穿搭讲解（莫兰迪）、lookbook 穿搭展示无口播（影棚灰白、杂志感）、menswear 男士穿搭（商务藏青）、store 探店大场景（青橙）。look 可以单独换（「load_skill」ref:"templates"）。

${COMMON_RULES}`
}
