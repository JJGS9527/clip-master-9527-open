/**
 * 内置技能「升格慢动作vlog」（slowmo-vlog）。
 *
 * 依据用户指定的 4 条 Sony cinematic vlog 逐帧分析：LOST IN TAIWAN、TAKE MY HAND、
 * TOMORROW TONIGHT、BLACK MIST。分析产物在工作区根目录 _tmp_slowmo；本文件只保留
 * 可执行的剪辑规则和四套 fx-color 起始配方。
 *
 * 正文里不要写反引号（整份是模板字符串），工具名和参数名用「」括起来。
 */
import type { AgentSkill, AgentSkillRef } from './agentSkills'

export const SLOWMO_VLOG_REFS: AgentSkillRef[] = [
  {
    name: 'fingerprint',
    title: '四条参考片的量化指纹：节奏、镜头、卡点、画幅和颜色',
    body: `# 升格慢动作 vlog：四片量化指纹

## 样本与口径

四条片均为 24 fps 成片。LOST IN TAIWAN、TAKE MY HAND、BLACK MIST 是 1280×640 容器，TOMORROW TONIGHT 是 1280×720；去掉上下黑边后的有效画面均约 2.33:1。统计逐帧完成；镜头数是硬切检测结果，缓慢叠化会漏计，所以不能把它当逐刀 EDL。

| 参考片 | 时长 | 硬切 | 每分钟硬切 | 镜头时长 P25 / 中位 / P75 | 固定拍格 ±1.5 帧命中 |
|---|---:|---:|---:|---:|---:|
| LOST IN TAIWAN | 207.5s | 91 | 26.3 | 1.67 / 2.08 / 2.21s | 64%（约 113 BPM） |
| TAKE MY HAND | 206.3s | 58 | 16.9 | 1.75 / 3.04 / 3.96s | 60%（约 140 BPM） |
| TOMORROW TONIGHT | 207.3s | 91 | 26.3 | 1.21 / 1.56 / 2.59s | 54%（约 138 BPM） |
| BLACK MIST | 185.0s | 74 | 24.0 | 1.54 / 1.83 / 2.85s | 51%（约 157 BPM） |

共同基线：常态 1.5–3.0 秒一镜；抒情段保留 4–10 秒呼吸镜；高潮连续 2–4 拍一切，偶尔 1–2 拍快切。只有约一半到三分之二的刀严格踩固定拍格，其余服从动作、视线和段落，所以不能机械地每拍一刀。

## 镜头语法

- 主角是连续的视觉锚。每个小段按「环境远景 → 跟随中景 → 手脚 / 食物 / 相机等细节 → 面部或动作 → 远景释放」组织 4–7 镜，不是同景别随机洗牌。
- 慢动作靠画面内部运动维持：走路、回头、抬手、裙摆、头发、树叶、车和列车、逆光尘雾。静止构图不因慢放自动变得高级。
- 低机位跟脚、背后跟拍、侧向跟拍、轻推拉、仰拍建筑和固定空镜交替。相邻镜头尽量保持人物行进方向、视线方向或画面重心连续。
- 切在动作中间：脚落地、回头、举相机、手遮镜头、车进入画面时切；下一镜延续同方向。动作完成后再切会迟钝。
- 速度变化不是主角。四片的主体是稳定升格慢放，花哨速度坡道很少；不要套短视频式反复快慢快。

## 段落

1. 0–5 秒：黑场 / 极短标题或一记环境建立镜，不急着堆镜头。
2. 前段：用 4–8 拍镜头建立地点与人物，变化克制。
3. 歌曲进入完整鼓组或副歌：压到 2–4 拍一镜，穿插 1–2 拍细节；连续快切后必须给一条 6–16 拍的呼吸镜。
4. 桥段：允许 0.4–1.0 秒叠化、黑场或 4–10 秒长镜，不加多种转场。
5. 结尾：复现人物 / 地点主意象，留 4–12 秒淡出或极简署名，不把音乐硬截在半拍。

## 调色测量

| 参考片 | 亮度 P1 / P50 / P99 | HSV 平均饱和度 | 颜色性格 |
|---|---:|---:|---|
| LOST IN TAIWAN | .055 / .287 / .945 | .333 | 青蓝覆盖暗部到高光，深黑、高对比，霓虹和暖色作点缀 |
| TAKE MY HAND | .098 / .275 / .831 | .246 | 暖秋自然色，黑位抬起，柔和高光，肤色和红叶保留 |
| TOMORROW TONIGHT | .071 / .290 / .863 | .298 | 冷青暗部，中间调较中性，白天干净、夜景通透 |
| BLACK MIST | .086 / .282 / .851 | .216 | 最低饱和，暗部偏绿青、亮部偏暖，逆光柔雾明显 |

共同点是压低中间调、保留高光余量、暗部带冷色，并用暖肤色 / 夕阳形成冷暖分离；不是把整幅一键染青。`
  },
  {
    name: 'edit-recipes',
    title: '可执行剪法：升格倍率、拍点排镜、镜头选择和转场边界',
    body: `# 升格慢动作 vlog：执行配方

## 升格倍率

最终时间线优先 24 fps。恒速慢放倍率 = 时间线 fps ÷ 素材真实 fps：

| 素材 | 24 fps 时间线 | 「fx-speed」写法 |
|---|---:|---|
| 48 / 50 fps | 0.50× / 0.48× | preset「const05」；50 fps 可直接取 0.5× |
| 60 fps | 0.40× | curve「[[0,0.4],[1,0.4]]」 |
| 100 fps | 0.24× | curve「[[0,0.24],[1,0.24]]」 |
| 120 fps | 0.20× | preset「const02」 |

参数统一带 audioMode「mute」、amount 1。参考风格以恒速升格为主，不默认用 hero / wave / punch。只有一个动作需要从现实时间坠入慢动作时才用 hero，而且全片不超过 1–2 次 / 分钟。

本软件目前没有光流补帧。24 / 25 / 30 fps 素材不要硬做 0.5× 或 0.2×，否则是重复帧卡顿；这类素材保持 1×，只把镜头剪长，或换真正的 50 / 60 / 100 / 120 fps 素材。成片文件本身显示 24 fps 不能反推出当时拍了 60 还是 120 fps，所以素材元数据读不到时必须问用户。

## 按音乐搭结构

1. 先把音乐放好，再用「detect_audio_anchors」source「beats」、method「ai」、write true 测拍；用「describe_clip_timing」读绝对拍点。
2. 先定段落，不先定每一刀：前奏 / 主歌 / 预副歌 / 副歌 / 桥段 / 尾奏。能量增加时缩短镜头，能量回落时放长。
3. 常态镜头取 4 拍；慢段 8 / 12 / 16 拍；高潮 2 / 3 / 4 拍混用。不要让所有镜头同长。
4. 目标至少 50% 的硬切离拍点或清晰起音不超过 2 帧，但动作峰值比网格更重要。人物脚落地差 2 帧才对上动作，就让动作优先。
5. 每 4–7 镜形成一个小句；小句之间用一条 6–20 拍的环境 / 人物长镜换气。连续 1–2 拍快切不要超过 4 镜。

## 选镜和排序

给候选镜头同时标五项：地点、主体、景别、运动方向、可慢放动作。优先级是：

1. 动作有完整起承转合，慢放后仍有持续位移；
2. 主体清楚，逆光轮廓、前景遮挡或浅景深能分层；
3. 能和前后镜头做方向 / 形状 / 动作匹配；
4. 画面技术质量；
5. 单独一帧是否好看。

排序时避免：同景别连三条、左右方向突然反转、连续三条仰拍建筑、主体刚走出画面又无理由跳回原位。建立镜 → 人物 → 细节 → 人物反应 → 环境，是最稳的五镜句式。

## 转场

- 80% 以上用硬切。参考风格的流畅来自动作和构图接力，不来自插件。
- 「tr-dissolve」只用于时间流逝、地点换段、梦境或桥段，约每分钟 0–2 次；两侧必须有 handles，不能靠定格补余量。默认时长偏长时宁可不用。
- 甩镜、前景遮挡、镜头贴近黑物体可直接作为自然转场。不要再叠数字转场。
- 漏光、柔光、胶片烧灼只在段落边界单次出现；同片最多选一种，不要漏光 + 白闪 + 变焦转场一起上。

## 画幅和文字

- 横屏电影版：24 fps、有效画面约 2.35:1；16:9 工程可用「fx-letterbox」ratio 2.35。工程本来就是宽银幕或用户要竖屏时不要重复加黑边。
- 画幅和时间线 fps 都属于交付规格。改 fps 会重算整条时间线，必须先确认。
- 正片无常驻字幕。片头 / 片尾若需要，只用一组 2–5 秒极简小字：白或暖白、细字重、宽字距、居中或贴空白处；不加旅行贴纸、地图卡和口播式大字幕。`
  },
  {
    name: 'grade-recipes',
    title: '四套 fx-color 调色配方：冷青都市、暖秋柔和、清透冷调、黑雾低饱和',
    body: `# 升格慢动作 vlog：调色配方

## 固定顺序

1. 先「auto_grade」mode「match」、strength 0.70、anchorWeight 0.35，只解决段间曝光和白平衡差异。刻意的夜景 / 逆光镜头不要校成白天。
2. 从下面选一套，全片只选一套。用「batch_edit」给每条可见画面执行「add_color」，effectId「fx-color」，params 用对应配方。
3. 最后按镜头少量加质感：全片「fx-grain」amount 0.04–0.08；只有逆光高光镜头可加「fx-bloom」threshold 0.72、amount 0.12–0.22、size 12–20。BLACK MIST 可用「fx-softmist」amount 0.15–0.25。不要三种柔光叠加。
4. 「capture_preview」至少看白天肤色、暗部、逆光高光、夜景四类镜头。肤色黄绿就减弱通道曲线，暗部糊死就抬 curveM25 0.02，高光削顶就降 curveM75 0.03 或 curveM100 0.02。

下面的值由四条参考片像素分布拟合，前提是已经做过一级校色。它们是起始值，不是不同相机素材的万能 LUT。

## A：LOST IN TAIWAN，冷青高对比都市

适合霓虹街道、潮湿路面、蓝天海边、暖肤色人物。青色贯穿暗部和中间调，对比最强。

params:
{curveM0:0, curveM25:0.091, curveM50:0.460, curveM75:0.852, curveM100:1, curveR0:0, curveR25:0.195, curveR50:0.451, curveR75:0.700, curveR100:0.946, curveG0:0.023, curveG25:0.243, curveG50:0.477, curveG75:0.727, curveG100:0.985, curveB0:0.019, curveB25:0.255, curveB50:0.506, curveB75:0.768, curveB100:1, saturation:0.62}

## B：TAKE MY HAND，暖秋柔和

适合红叶、公园、日常约会、温暖回忆。黑位略抬，高光压柔，中间调温暖；四套里最自然。

params:
{curveM0:0.081, curveM25:0.147, curveM50:0.356, curveM75:0.622, curveM100:1, curveR0:0, curveR25:0.266, curveR50:0.527, curveR75:0.761, curveR100:0.997, curveG0:0.019, curveG25:0.258, curveG50:0.516, curveG75:0.782, curveG100:1, curveB0:0.017, curveB25:0.248, curveB50:0.488, curveB75:0.735, curveB100:0.998, saturation:1.02}

## C：TOMORROW TONIGHT，清透冷调

适合白天城市、公园花海、室内窗光、雨夜霓虹。冷暗部明显，中间调和高光接近中性，色彩比 BLACK MIST 鲜活。

params:
{curveM0:0.061, curveM25:0.114, curveM50:0.414, curveM75:0.746, curveM100:1, curveR0:0, curveR25:0.188, curveR50:0.495, curveR75:0.743, curveR100:0.967, curveG0:0.033, curveG25:0.238, curveG50:0.481, curveG75:0.738, curveG100:0.998, curveB0:0.035, curveB25:0.250, curveB50:0.489, curveB75:0.753, curveB100:1, saturation:0.74}

## D：BLACK MIST，黑雾低饱和

适合阴天城市、逆光街拍、黑衣人物、冷峻叙事。暗部偏绿青、高光略暖，色彩最克制。

params:
{curveM0:0.066, curveM25:0.135, curveM50:0.436, curveM75:0.762, curveM100:1, curveR0:0, curveR25:0.238, curveR50:0.497, curveR75:0.771, curveR100:1, curveG0:0.043, curveG25:0.270, curveG50:0.504, curveG75:0.750, curveG100:0.998, curveB0:0, curveB25:0.252, curveB50:0.504, curveB75:0.750, curveB100:0.998, saturation:0.55}

## 重跑规则

「auto_grade」和风格层都使用 fx-color。必须先一级校色、后风格层；如果后来重跑 auto_grade，它会替换同目标上的旧 fx-color 层，风格配方可能被拆掉，所以校色一旦通过就不要再重跑。确实重跑后，按本引用重新加一次风格层。不要再叠「fx-cinematic」或色温滤镜，否则肤色和青色会过量。`
  }
]

export const SLOWMO_VLOG_SKILL: Omit<AgentSkill, 'source'> = {
  id: 'skill-slowmo-vlog',
  slug: 'slowmo-vlog',
  name: '升格慢动作vlog',
  description:
    '用 50–120fps 高帧率素材做电影感升格慢动作 Vlog / 旅行 MV：按音乐段落排镜、恒速慢放、匹配剪辑、2.35:1 宽银幕，带四套参考片调色。' +
    '用户说「升格慢动作vlog / cinematic vlog / 慢动作旅行片 / Sony A7III 那种氛围片」时用它。',
  scenarios: [
    '升格慢动作vlog',
    '升格',
    '慢动作vlog',
    '慢动作旅行片',
    'cinematic vlog',
    '电影感vlog',
    '旅行MV',
    '氛围感短片',
    'LOST IN TAIWAN',
    'TAKE MY HAND',
    'TOMORROW TONIGHT',
    'BLACK MIST',
    'Sony A7III'
  ],
  tools: [
    'list_assets',
    'import_media',
    'inspect_assets',
    'detect_scenes',
    'read_timeline',
    'place_asset',
    'split_clip',
    'trim_clip',
    'move_clip',
    'batch_edit',
    'detect_audio_anchors',
    'describe_clip_timing',
    'set_clip_props',
    'add_effect',
    'add_color',
    'add_transition',
    'auto_grade',
    'fit_music',
    'set_project_format',
    'capture_preview',
    'check_cut_rhythm',
    'review_video',
    'update_plan'
  ],
  checkpoints: [
    '先确认素材 / 文件夹、配乐、横竖屏交付规格，以及四种调色方向选哪一种；要改时间线 fps 必须单独确认',
    '素材是长视频、需要 detect_scenes 花费画面理解费用时，先报素材时长与预计抽帧量并确认',
    '先给用户看段落结构和选镜清单（每段用哪些镜头、慢放倍率、镜头拍数），确认后再批量落时间线',
    '完成前抓白天肤色、暗部、逆光、夜景和两处切点自检；调色与慢放有问题不能只看统计就交片'
  ],
  refs: SLOWMO_VLOG_REFS,
  genre: 'vlog',
  body: `# 升格慢动作vlog

## 一览
用 50/60/100/120fps 高帧率素材做电影感升格慢动作 Vlog / 旅行 MV：按音乐段落排镜、恒速慢放、动作与构图匹配硬切、2.35:1 宽银幕，并复刻 LOST IN TAIWAN / TAKE MY HAND / TOMORROW TONIGHT / BLACK MIST 的四种调色。用户说「升格慢动作vlog / cinematic vlog / 慢动作旅行片 / Sony A7III 那种氛围片」时用。

> 用真正的高帧率素材做稳定升格慢放，以人物 / 地点的小叙事串起音乐；靠动作接力、景别变化、逆光和统一调色形成电影感。它不是每拍一刀的模板混剪，也不是给 24 fps 素材强行减速。

## 开始前先取两份依据

先 load_skill(name="slowmo-vlog", ref="fingerprint,edit-recipes")。做到调色时再取 ref「grade-recipes」，不要凭印象写曲线。

## 1. 明确交付和素材资格

1. 「list_assets」按用户点名的文件夹列视频与配乐；没进素材库才「import_media」。
2. 「inspect_assets」批量看画面，categoryHint 写 vlog。长录制素材需要「detect_scenes」时先经过确认，再按 0.5–1 秒抽帧找镜头边界。
3. 确认横屏 / 竖屏、成片时长、配乐、四种调色方向。横屏参考规格是 24 fps + 有效 2.35:1；用户没要求横屏时保留交付画幅，不把竖屏硬塞黑边。
4. 读取素材真实帧率。50 fps 以上才列入慢放池；读不到帧率就问用户哪些素材用高帧率拍摄。低帧率镜头列入 1× 池。
5. 如需把时间线改成 24 fps，用「set_project_format」前单独确认；不能因为参考片是 24 fps 就擅自重算已有工程。

## 2. 音乐先行，但不机械卡拍

1. 配乐上轨后「fit_music」让结尾落在画面最后；「detect_audio_anchors」source「beats」、method「ai」、write true 测拍，再「describe_clip_timing」读拍点。
2. 先划前奏 / 主歌 / 副歌 / 桥段 / 尾奏，给每段定能量。常态 4 拍一镜，慢段 8–16 拍，高潮 2–4 拍，偶尔 1–2 拍细节；不许整片等长。
3. 写出选镜表：时间段、素材 / 场景、景别、动作、方向、慢放倍率、占几拍、切点动机。先给用户看，确认后用「batch_edit」落地。

## 3. 排成能看懂的小叙事

- 每 4–7 镜组成一句：环境远景 → 人物跟随 → 动作或物件细节 → 面部 / 反应 → 远景释放。
- 主角反复回来做锚，交通、建筑、植物、食物只补地点和情绪；不要把所有好看空镜平均洗牌。
- 用同方向运动、相似构图、相同动作阶段接镜。优先在脚落地、回头、举相机、衣摆甩到峰值、车辆入画时硬切。
- 同景别最多连两条；连续 1–2 拍快切最多四条，然后放一条长镜换气。
- 正片至少 80% 硬切。地点 / 时间明显换段才考虑「tr-dissolve」；自然遮挡或甩镜已经完成转场时不叠插件。

## 4. 正确做慢动作

按 ref「edit-recipes」的倍率，用「add_effect」给对应画面加「fx-speed」：50 fps 约 const05，60 fps 用 0.4 自定义恒速曲线，100 / 120 fps 约 0.24 / const02，audioMode 一律 mute。

慢动作效果条只覆盖要慢放的画面区间；检查源素材余量，不能让变速段后半停在最后一帧。参考风格默认恒速升格，不用 wave / punch；hero 只给用户明确要的单个英雄动作。

视频原声默认静音，音乐主导；若用户要现场感，只在脚步、列车、快门、风声等 2–4 个关键处保留短环境声，不让整条原声和音乐打架。

## 5. 调色和质感

1. load_skill(name="slowmo-vlog", ref="grade-recipes")，按素材和情绪只选 A / B / C / D 一套：都市冷青 / 暖秋柔和 / 清透冷调 / 黑雾低饱和。
2. 先「auto_grade」mode「match」、strength 0.70、anchorWeight 0.35 做段间对齐。检查返回中的中灰和黑场离散度，不追求把夜景抬成日景。
3. 再用「batch_edit」逐画面「add_color」挂「fx-color」风格配方。风格层必须最后做；以后重跑 auto_grade 会拆旧 fx-color 时，要重新加配方。
4. 横屏 16:9 需要电影窗才加「fx-letterbox」ratio 2.35；素材或工程已有宽银幕就不重复加。颗粒 0.04–0.08，柔光只给逆光镜头，不全片发灰。
5. 不在精确曲线上再叠「fx-cinematic」、色温、粉彩或另一套配方。全片一套 look，夜景只微调曝光，不换色系。

## 6. 自检和交付

- 「check_cut_rhythm」style「silent」：目标常态 17–26 刀 / 分钟、镜头中位约 1.6–3.0 秒；TAKE MY HAND 式慢版可降到约 17 刀 / 分钟。数字偏离时先看音乐段落，不为达标乱补刀。
- 「capture_preview」看白天肤色、暗部、逆光、夜景；再抓两处动作切点前后各一帧，检查方向接力和主体位置有没有跳。
- 逐段播放慢动作：没有重复帧卡顿、停尾、源素材用尽；人物动作持续，静态镜头没有被无意义拉长。
- 「review_video」检查黑场、配乐硬切、画面尾巴和音量。P0 / P1 修完再交付。
- 汇报时说清：用了哪套 look、哪些镜头因帧率不足保持 1×、哪些转场刻意没加。`
}
