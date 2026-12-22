/**
 * 技能「黑框眼镜球」（glasses-ball）：用 3D合成里的黑框眼镜球当主播。风格1「白色办公室口播」= make_glasses_ball_style1，
 * 一整条是一个 3D合成（WebGL2 实时渲染），做完直接打开 3D合成接着改。节点图见 glassesOfficeScene.ts。
 */
import { ballStyles, ballMethod } from '../../../shared/ballShorts'
import type { AgentSkill } from './agentSkills'

export const GLASSES_BALL_SLUG = 'glasses-ball'
export const GLASSES_BALL_S1_TOOL = 'make_glasses_ball_style1'
export const GLASSES_BALL_S2_TOOL = 'make_glasses_ball_style2'
/** 黑框眼镜球的默认名字（自我介绍、竖屏上的「××打分」「××的排名」都用它）；hostName 参数可以改 */
export const GLASSES_BALL_HOST = '小讲师'

/** 读 hostName 参数：空着用默认名字，最长 8 个字 */
export function glassesHostName(v: unknown): string {
  const s = typeof v === 'string' ? v.replace(/[\s「」“”"']/g, '').slice(0, 8) : ''
  return s || GLASSES_BALL_HOST
}

const STYLE1 = `# 风格1：白色办公室口播（${GLASSES_BALL_S1_TOOL}）

## 画面
- 白色无缝影棚：地面和背景是同一个白，看不出地平线，地上只留柔和的投影（「白色影棚」节点）。
- 办公桌（浅橡木桌面、炭黑桌腿和挡板）、办公椅、打开的笔记本电脑（屏幕上是一个数据看板）、咖啡杯、小盆栽，都是 3D合成的内置模型，按真实尺寸摆。
- 黑框眼镜球坐在桌子后面：开场在电脑上打字，第一句前转过来对着镜头；每换一个机位就转向那台机位；讲到电脑上的事边打字边说；句子之间停得久就低头敲两下键盘；最后一句说完挥手。
- 每句一个机位，换句时硬切（相邻景别偶尔滑过去），镜头里一直慢慢推。

## 机位（cam）
- medium 中景：桌子以上、正面偏左（第一句、最后一句默认用它）
- close 特写：脸和眼镜
- side 侧面：从盆栽这一侧拍
- wide 全景：整个白色办公室（只给长句子）
- laptop 电脑旁：笔记本在前景，角色在后面
- screen 过肩看屏幕：从角色身后看电脑屏幕（角色背对镜头，适合讲电脑上的东西、边打字边说）
- top 俯拍、low 仰拍
- display 大屏幕、presenter 同框：开了教程扩展（screen）才有，见 ref tutorial
不写 cam 按顺序轮换，不会连着两句同一个机位。

## 表演
- 表情 emotion：happy 开心 / laugh 大笑 / surprised 惊讶 / think 疑惑 / sad 难过 / shy 害羞 / angry 生气 / proud 得意 / love 喜欢 / worry 流汗担心 / neutral。
- 手势 gesture：wave 挥手 / point 指一下 / present 摊手讲 / think 托腮 / cheer 举手欢呼 / clap 鼓掌 / nod 点头 / shake 摇头 / shrug 摊手疑惑 / bow 鞠躬 / heart 比心（摊手 + 爱心眼）/ type 打字 / none 不比划。
- 不写就按内容自动配（打招呼和告别挥手，问句托腮，「首先 / 第二」指一下，「比如 / 因为」摊手讲，感叹举手欢呼，「但是 / 小心」流汗摇头，「谢谢」鞠躬）；mood 定基调，gestures:"few" 少比划。
- type:true = 这句边打字边说（身子朝电脑、眼睛瞟镜头）；讲到电脑、打开、输入、搜索、代码、表格这类词的句子会自动这样做（隔几句才一次）。

## 写法
1. 稿子按口播写：口语、短句，每句带标点（句号 / 问号 / 叹号断句，一句一个机位，逗号不断）。一般 6–20 句，一条最长 10 分钟。
2. 简单的直接给 text；要控制机位和表演就写 steps:[{ say, cam, emotion, gesture, type }]。
3. 已经有配音 / 录音（或带声音的视频）就传 audioAssetId（同时给 text / steps 时按它们断句；不给就按转写断句）。
4. 先 dryRun:true 给用户看每句的机位和表演，确认了再落地。
5. 落地后它会新建一条时间线（配音 + 字幕 + 一整条 3D合成），并且直接打开 3D合成。capture_preview 看返回的「抓帧」时间点：脸有没有被挡、嘴有没有跟着动、投影在不在。
6. 颜色：deskColor / frameColor / chairColor / laptopColor / ballColor / background（#rrggbb）；props:false 去掉杯子和盆栽。
7. 名字：角色默认叫「${GLASSES_BALL_HOST}」，稿子里自我介绍写「我是${GLASSES_BALL_HOST}」；用户给它起了别的名字就传 hostName，稿子里也用那个名字。

## 在 3D合成里改
- 家具各是一个节点组（双击进组改桌面、桌腿、椅子、电脑外壳每一块的颜色、粗糙度）；笔记本「屏幕」那块的纹理节点可以换成别的图（接「画面」口就能放视频）。
- 「白色影棚」节点：底色、投影浓度 / 颜色 / 柔和、贴地处投影更实、主光强度 / 颜色 / 方向、影棚环境光；底选「透明」就只留投影，能叠到别的画面上。
- 「黑框眼镜球」节点：表情是关键帧，「手势时间轴」写「秒 手势」，朝向是「旋转 Y」的关键帧，嘴型可以「重新生成嘴型」。
- 「摄像机」节点的位置 / 目标点 / 焦距关键帧就是每句的机位。
- 要整条重排（换文案、换机位）改 steps 再跑一次（会新建一条时间线，原来的不动）。

## 别做坏的地方
- 3D合成是实验功能：没开时工具会报错，先问用户，同意了再加 enable3d:true。
- 不要对这条配音跑 auto_rough_cut / find_retakes（合成配音没有气口和口误）；要删句子改稿重做。
- 画幅跟工程：16:9、4:3、1:1、4:5、3:4、9:16 都行，比 16:9 越竖机位焦距收得越多（角色撑得住画面宽度）；要换画幅先 set_project_format 再做（3:4 用 width:1080, height:1440）。`

const TUTORIAL = `# 教程扩展：投屏大屏幕（${GLASSES_BALL_S1_TOOL} 的 screen / steps[].show）

## 画面
- 桌子左边多一块投屏大屏幕（落地支架、1.9 米宽的 16:9 屏，斜着朝向镜头和角色）；全景会把它一起拍进去。
- 讲教程内容的句子：镜头从当前机位**滑**到大屏幕（开口前 0.5 秒出发，走 1.4 秒左右），一连几句都在讲屏幕就停在那儿；讲完滑回角色。
- 屏幕上放：教程素材（录屏视频 / 截图，画面在屏幕里不变形，比例不同的两边留浅色底）或一页字（标题 + 几条要点）；没投屏时屏幕上是这一集的标题。每段淡入淡出。
- 角色在讲屏幕的句子里转向大屏幕、用靠屏幕那只手指过去（自己点名了别的手势就按点名的）。

## 写法
1. 先 import_media 导入教程素材（录屏、截图），记下 assetId。
2. screen:{ title 没投屏时的标题, sub 小字, media 教程素材, from 从第几秒放 }；只要大屏幕、没有素材写 screen:{}。
3. 逐句写 steps，讲屏幕的句子加 show：
   - show:true：接着放 screen.media（上一段放到哪，这一段接着往下放）；没给 media 就把这句话当一页字的标题。
   - show:{ media, from }：这句放别的素材 / 从指定秒数放。
   - show:{ title, points:[…] }：这句屏幕上是一页字（标题 + 最多 6 条要点）。
   - 科普演示可以直接用 show:{demo:"signal", title:"信号何时回来？", points:["地球","十光年外"], distance:10}。demo 可选 robot 机器人的反应、echo 两种解释、choice 选择岔路、horizon 观测窗口、signal 光信号往返、receiver 接收机调谐。points 是左右两个标注。startPct 和 endPct 控制演示起止进度（默认 0 到 100）。signal 的 distance 是单程光年，50% 时到达远端。可用两句分别走 0 到 50、50 到 100。每页都是能改字、颜色、大小和进度关键帧的「科普演示屏」节点。
   - 写了 show 的句子才上大屏幕；一句都没写时，按内容认（看屏幕、演示、第几步、点击、菜单、界面、快捷键…）。
4. cam:"presenter" 配 show：镜头拍角色和大屏幕同框（角色半转向屏幕、眼睛看镜头），适合「大家看这里」这种句子；不写 cam 就是 display（正对大屏幕）。
5. dryRun 会在每句后面标「大屏幕放素材 / 一页字」，先给用户看。

## 在 3D合成里改
- 「大屏幕画面」图层节点：最上面是「大屏幕 · 教程素材」（素材输入），下面是每页的标题 / 要点文字节点、没投屏时的标题，最下面是浅色渐变底；每层的不透明度关键帧就是亮起的时间。
- 教程素材放在 3D合成内部时间线新开的一条画面轨上（静音），右键 3D合成片段 →「打开内部时间线」可以细剪、换素材。
- 大屏幕模型是「投屏大屏幕」节点组（屏幕、边框、支架每一块能改颜色）；素材库「整套 + 投屏大屏幕」可以手动搭同样的场景。

## 别做坏的地方
- 教程素材只要画面，声音不进成片（只留口播）；要素材原声得在内部时间线里自己打开。
- 素材比讲的时间短会放到头停住，返回的「提醒」里会说；长录屏用 from 挑段落。`

const STYLE2 = `# 风格2：AI 剪辑大测评（${GLASSES_BALL_S2_TOOL}）

几个 AI 用剪辑高手9527 剪同一段素材（通常是豆包电脑版换不同的模型来剪），眼镜球在白色办公室里主持测评：报数据，也给每条成片打分、点评，最后颁奖。一整条是一个 3D合成。默认 3:4（1080×1440），也能 16:9 / 9:16 / 1:1 / 4:3。

## 场景
- 同风格1 的白色办公室；左边是**立式竖屏**（放原片、成片、排行截图、数据页），笔记本屏幕放剪辑过程录屏、提示词、时间线回放。
- 测评的东西是独立的 3D 物件，按分镜弹出、收起：3D 标题横幅、两张工具卡、每位一枚奖牌（logo）、选手卡、头顶评分牌、数据柱、领奖台 + 奖杯。

## 分镜（稿子标记）
开场【开场】→ 本期看点【看点】→ 工具介绍【工具】（两张 3D 工具卡）→ 选手登场【选手】（奖牌一枚枚弹起）→ 每位模型介绍【介绍 · 第 n 位】（3D 选手卡飞进来，竖屏放排行截图）→ 评分规则【规则】→ 原片【原片】（竖屏放原片，念完放 playSec 秒原声）→ 提示词【提示词】（眼镜球在笔记本上打字）→
每位：剪辑过程【剪辑 · 第 n 位】（笔记本放剪辑高手9527 录屏延时，竖屏放 AI 客户端录屏 + 用时 / 调用 / Token / 费用）→ 成片（竖屏整条带原声，不配音）→ 点评【点评 · 第 n 位】（头顶评分牌：分数 + 星 + 一句话）→
数据小结【小结】（3D 数据柱按用时升起，奖牌在柱顶）→ 轮流回看（每条 turnSec 秒原声）→ 颁奖【颁奖】（领奖台按眼镜球的打分排，第一名拿奖杯）→ 结尾【结尾】。
看点、工具、选手、规则可以不写（不写那个分镜就不出）；不给 script 时工具按数据和 reviews 写一篇。

## 用法
1. 数据：evalDir（ai_eval_run 写出的测评目录）；或者 contestants 直接给（provider、model、result 成片、editorRec / clientRec 两路录屏、timelineRec、time、calls、tokens、cost…）+ source:{ path, topic } + prompt。auto:true 一条龙（先自动操作豆包电脑版剪，要开「鼠标键盘操控」实验功能）。
2. **先 dryRun:true**：返回分镜时间、估计总长和每条成片的路径。
3. **看片打分**：import_media 导入成片，用 extract_clip_frames / inspect_assets 看画面（字幕清不清楚、包装多不多、节奏、开头有没有钩子），再写 reviews:[{ model, score: 0–10, verdict: 评分牌上的一句话（12 字内）, good:[优点], bad:[不足], say?: 自己写的点评稿 }]。**分数和点评只按看到的写**，数据（用时、调用、费用）只从测评数据里来。
4. 去掉 dryRun 落地：新建时间线（配音 + 字幕 + 原声 + 一整条 3D合成），直接打开 3D合成。capture_preview 看返回的「抓帧」，最后 export_video。

## 参数
hostName（主持人的名字，默认「${GLASSES_BALL_HOST}」：自动写的稿子里自我介绍、竖屏上的「××打分」「××的排名」都用它）、aspect（默认 3:4）、voice / engine / speed（配音）、playSec（原片放几秒，默认 12）、turnSec（回看每条几秒，默认 5）、music / musicVolume、accent（强调色）、title（片名）、tools（工具卡的名字 / 介绍 / 要点）、subtitles:false、open:false、fetchCards:false / fetchBoard:false（不去查价格 / 截排行）。

## 别做坏的地方
- 3D合成是实验功能：没开时工具会报错，问用户，同意了加 enable3d:true。
- 点评要先看过成片再写，别编；拿不到的数据写「免费」/「未公开」，不要猜。`

export const GLASSES_BALL_SKILL: Omit<AgentSkill, 'source'> = {
  id: 'skill-' + GLASSES_BALL_SLUG,
  slug: GLASSES_BALL_SLUG,
  name: '黑框眼镜球（小讲师 · 互动动画 / 卡点 / Blender 口技与主播）',
  description: `风格9 是小球课堂，小讲师在教室移动板书，其他小球当学生。风格3–6 用小讲师动画做互动猜谜、反转小剧场、创意卡点和猫耳追踪，风格7–8 用独立 Blender 播客球做五球 Beatbox、立体眼镜角色口播。风格1–2 用 3D合成里的红色黑框眼镜球（默认叫${GLASSES_BALL_HOST}）当主播：坐在白色无缝影棚的办公桌后对口型讲话，一整条是可改的 3D合成；也能主持 AI 剪辑大测评（几个模型剪同一段素材，眼镜球打分颁奖）。用户说「眼镜球 / ${GLASSES_BALL_HOST} / 红球主播 / 3D 办公室口播 / 眼镜球测评」时用。`,
  scenarios: ['小球课堂','红球老师','小球识字','小学数学','黑色眼镜球','黑色眼镜小球','别跟丢猫耳朵','小球卡点','小球口技','B box','Beatbox','播客表情球','追踪挑战','黑框眼镜球', '眼镜球', GLASSES_BALL_HOST, '红球', '红色表情球', '3D 主播', '3D 卡通主播', '办公室口播', '白色办公室', '白色影棚', '无缝影棚', '办公桌', '笔记本电脑', '3D合成口播', '虚拟主播', '投屏大屏幕', '3D 教程讲解', '眼镜球测评', '3D 测评', 'AI 剪辑测评', '模型打分'],
  tools: ['make_glasses_ball_style9', ...ballStyles.map(s => ballMethod(s.id)), GLASSES_BALL_S1_TOOL, GLASSES_BALL_S2_TOOL, 'generate_voiceover', 'import_media', 'extract_clip_frames', 'inspect_assets', 'list_assets', 'read_timeline', 'capture_preview', 'style_subtitles', 'add_music_bed', 'set_project_format', 'export_video'],
  checkpoints: ['按所选风格区分内置 3D 合成、分轨动画和 Blender 资产。配音不得提前揭晓答案。','风格1口播稿和每句的机位 / 表演（dryRun 的方案）先给用户看，确认了再落地', '3D合成没开时问用户要不要打开', '测评的打分和点评先看过成片再写，给用户过目再落地'],
  refs: [
    {name:'style9',title:'风格9：小球课堂（3D 合成 · 教具演示、手绘板书、师生互动）',tool:'make_glasses_ball_style9',
      body:[
        '# 小球课堂 · make_glasses_ball_style9',
        '横屏 16:9。在设置中启用 3D 合成。输入 lesson:"addition" 讲一加一，用红青两颗苹果数数。lesson:"ren" 用木人转身观察侧面垂手站立的轮廓，再写现代汉字。只有这两节预设课，先用 dryRun:true 获取逐句台词和时长。',
        '每课生成一条新时间线，默认打开 3D 合成窗口。open:false 留在剪辑页。subtitles:false 关闭字幕。gains 顺序为老师、小黄、小蓝、拟音、配乐。说话时各动自己的嘴，听讲者用转头、抬手和轻跳回应。',
        '拍新课先让学生说出直觉，再拿可数的实物或能旋转的教具演示，提问后留出思考时间。切反打，再回黑板。象形字只讲有依据的字源。人字参考香港中文大学漢語多功能字庫 https://humanum.arts.cuhk.edu.hk/Lexis/lexi-mf/search.php?word=%E4%BA%BA 。',
        '改场景双击合成，老师整体走位为父节点。落笔时先移动身体，再把短粉笔伸向板面。不要把手单独拖到远处。改手绘进度也要同帧改走位和粉笔手，检查笔尖接触。上课使用内置角色，无需外部建模插件。'
      ].join('\n') },
    {
      name: 'style1',
      title: '风格1：白色办公室口播（白色无缝影棚 + 办公桌和笔记本，眼镜球坐着讲，每句一个机位；一整条 3D合成）',
      tool: GLASSES_BALL_S1_TOOL,
      body: STYLE1
    },
    {
      name: 'tutorial',
      title: '教程扩展：桌子左边的投屏大屏幕，讲教程的句子镜头运镜到大屏幕（放录屏 / 截图 / 一页字）',
      tool: GLASSES_BALL_S1_TOOL,
      body: TUTORIAL
    },
    {
      name: 'style2',
      title: '风格2：AI 剪辑大测评（白色办公室 + 立式竖屏，眼镜球主持、打分点评、颁奖；3D 选手卡 / 奖牌 / 数据柱 / 领奖台）',
      tool: GLASSES_BALL_S2_TOOL,
      body: STYLE2
    },
    ...ballStyles.map(s => ({
      name: 'style'+s.id, title: '风格'+s.id+'：'+s.name+'（'+s.intro+'）', tool:ballMethod(s.id),
      body: [
        '# '+s.name+' · '+ballMethod(s.id), s.intro, s.recipe,
        '先 dryRun:true，检查题目、抓帧、原句时间窗和音轨顺序。用 gains 给每条声音轨设 0 至 2 倍音量。横屏与竖屏按当前项目选择，短片通常先 set_project_format preset=portrait。',
        s.id<7?'默认示例《'+s.example+'》。用 variant 选变体，先从 dryRun 的 variants 读取精准片名。保留预合成动画与花字，按原切点拆成多段。要重配传 lines 逐句改写，或指定 voice 重读原文，也可传 audioAssetId 或 muteVoice:true。不要改题目里的数字与物理关系。':'需要打开「设置 → 实验功能 → Blender 播客表情球」。和 3D 合成独立，不调用 create_scene3d，不转换模型。角色库和独立眼镜在该设置项打开。用材质预览查看五官。返回的 .blend 供独立调整。',
        s.id===7?'示例 startBar=9、bars=4、gains=[1,0.82,1,0.95,1]。五条分轨都是口技，勿加 TTS。改速或选段只改新时间线，Blender 保留整首原速。':'',
        s.id<8?'rate 0.8 到 1.25 会同步处理画面、声音和切点。':'例 text="大家好，我是小讲师。你看，眼镜也能摘下来啦！" role="red" emotion="smug"。眼镜示范需用模型试演，单句口播不自动摘镜。',
        s.id<7?'听辨、卡点和对白避让默认开启。先查 dryRun 的 cuePlan，再看执行结果的「声音检查」和 warnings。听辨段和回放分别复听；留白题不要补上故意缺失的声音。':'',
        '落地后 capture_preview 检查开场、停顿、结尾，回听提示点和混音再 export_video。详见 ref=audio。'
      ].join('\n')
    })),
    { name:'audio', title:'小讲师配音、真人口技、落点拟音与混音',body:[
      '观众必须听到的声音是题目本身。配音先交代任务，出题和回放时暂停讲话，音乐和转场让开。逐个比较 120 毫秒的短时加权能量与有效配音。短敲击可从高于配音约 2 至 3 dB 起调。用有中频起音的声音，双击要能分辨两次。辨重保留相对力度，消音题保留静音，视觉追踪的普通移动声不整体提响。',
      '风格 3 至 6 先 dryRun:true 读 cuePlan。内置听辨题、节拍片和需要台词避让的片段按原片逐帧标记。自定义听辨可传 listeningFrames，按 30 fps 原动画帧号从 0 开始，同时包含回放。只标真实有效的拟音落点，不能凭台词猜测。若未标记且没有内置计划，保留原音。省略 gains 允许自动调节，手填的音轨倍率优先。autoAudio:false 保留原始分轨。',
      '执行后查看「声音检查」和剪辑表.json，before、after 和 phoneBefore、phoneAfter 为拟音相对有效语音的分贝差。无语音时只看绝对值。遇到重叠、缺声、峰值或复听警告先修正。无声素材无法靠拉增益找回。节拍表演让关键动作从音乐里听得出来，连续律动不照搬听辨题音量。口技合奏和办公室口播维持各自混音。',
      'aacPreview 记录分轨混合后按 256 kbps AAC 试编码的真峰值和次数。默认自动留余量，手动倍率及自带录音遇到过高峰值只告警。交付前再查实际导出的 AAC 音轨。对原声与 350 至 6400 Hz 单声道模拟用相同播放音量复听，检查所有答题声、静音、回放、台词清晰度与真峰值。模拟记录标明非真机。不要只看整片 LUFS 或波形峰值。',
      '互动片原配音以本地 VoxCPM2 清亮女声合成为主。重配先读时间窗，短问句开场，挑战留白，答案后补反应。generate_voiceover timed=true 使用 [起秒-止秒] 台词，previewTiming 预检，超长就缩句。默认保留原分轨，指定 voice 才重读原文。新口播可直接给实际录音素材。',
      'Beatbox 用 Producer Space 的 Vocal Percussion FX 单音采样，记录为 CC0 1.0。https://archive.org/details/producer-space-cc0-sample-library 。未记录演唱者姓名。设置里的口技采样按钮提供原始 WAV、文件名和 MD5。不得冒称现录或署名给不明歌手。',
      '按起音阈值去首尾空段并留约 3ms 前沿。底鼓叠降调低通层，踩镲缩短尾音并轮换样本，军鼓叠气流，贝斯通过变速、低通和软饱和塑形，弹舌按半音变调。五轨按 48kHz，每帧 1600 采样。起音前蓄气，发声张嘴，重拍压缩、尾音回弹。检查声部拍点.json 与五轨实际落点。',
      '动作拟音由程序合成及按片选取的 Freesound CC0 样本组成，来源见各片记录。音乐给人声让位。回听手机外放，防止提示音盖住答案或抢在画面之前，成片约 -14 LUFS，真峰值留 1dB 以上。'
    ].join('\n') }

  ],
  body: `# 黑框眼镜球

红色的球形角色，戴立体黑框眼镜、半睁眼侧看、歪嘴笑（3D合成「角色 → 黑框眼镜球」），默认名字叫**${GLASSES_BALL_HOST}**（稿子里自我介绍用「我是${GLASSES_BALL_HOST}」；用户起了别的名字就传 hostName，稿子照用户的叫法写）。风格1、2 让它代替真人出镜讲话，画面在 3D合成里用 WebGL2 实时渲染，出来的东西不是一段死视频：双击时间线上的 3D合成片段就能接着改。

## 风格
| 风格 | id | 说明 | 工具 |
|---|---|---|---|
| 白色办公室口播 | style1 | 白色无缝影棚里，眼镜球坐在办公桌后对着镜头讲话，桌上有笔记本、咖啡杯和盆栽；每句一个机位，表情手势按内容配，讲到电脑的事边打字边说；做完直接打开 3D合成 | ${GLASSES_BALL_S1_TOOL} |
| AI 剪辑大测评 | style2 | 同一个办公室，左边换成立式竖屏：几个 AI 剪同一段素材，眼镜球主持测评，3D 选手卡、奖牌、数据柱、领奖台按分镜弹出；每条成片后眼镜球打分点评，最后颁奖 | ${GLASSES_BALL_S2_TOOL} |
${ballStyles.map(s=>'| '+s.name+' | style'+s.id+' | '+s.intro+' | '+ballMethod(s.id)+' |').join('\n')}

| 小球课堂 | style9 | 红球老师用实物和手绘板书上课，学生抢答，全片为内置 3D 合成 | make_glasses_ball_style9 |

动画、卡点和追踪从 style3–6 选择。口技合奏选 style7，新台词驱动的独立 Blender 主播选 style8。按所选风格 load_skill glasses-ball ref=styleN，配音和采样查 ref=audio。风格3–8 不要打开内置 3D 合成。

办公室口播先 load_skill ${GLASSES_BALL_SLUG} ref=style1 看机位、表演和写法。要讲软件 / 操作教程（左边放投屏大屏幕、讲到教程内容镜头运镜到大屏幕）再看 ref=tutorial。做 AI 剪辑测评（几个模型剪同一段素材、眼镜球打分）看 ref=style2。

## 办公室口播流程
1. 和用户定稿子（口语短句）和画幅（16:9、9:16、4:3、3:4、1:1 都行，要换先 set_project_format）。
2. ${GLASSES_BALL_S1_TOOL} dryRun:true 出方案给用户看，确认后去掉 dryRun 落地。
3. capture_preview 看返回的「抓帧」，有问题改参数重做或在 3D合成里改；最后 export_video。`
}
