/**
 * 内置技能「vlog 剪辑」（vlog-edit）：普通 vlog / 电影感 vlog 两种风格怎么剪——节奏、声音、字、调色、画幅。
 *
 * 数字全部来自 23 条参考片（普通 vlog 8、电影感 vlog / 短片 10、电影感教程 4、旅行攻略 1，共 321 分钟）：
 * 镜头检测 + 逐帧核验、whisper 逐词时间、HTDemucs 四轨分离 + AST 声音标签、478 点人脸网格判嘴型（同期声 / 画外旁白）、
 * 关键帧调色测量、RapidOCR 每秒 2 帧扫画面文字 + 逐帧判入场方式。产物和报告在
 * 参考/视频风格/vlog参考分析/（vlog剪辑分析报告.md、总览.md、<编号>/数据摘要.md），脚本在 tmp-audit/ref-vlog/。
 * 调色配方是用 preview-engine 着色器的公式（fx-color、fx-splittone）在普通 vlog 关键帧上反推的（grade_sim.py）。
 *
 * 和 cut-language 的分工：cut-language 管「这一刀为什么落在这里」（口播、访谈、评测通用）；
 * 这里管 vlog 这一类片子的整体做法——说话块和蒙太奇怎么排、配乐怎么铺怎么压、电影感的调色和画幅、字的样式和动画。
 *
 * 注意：正文是模板字符串，不要写反引号；工具名用「」括起来。关键数字放在每份引用文档的前面（历史里超长的消息会被截断）。
 */
import type { AgentSkill, AgentSkillRef } from './agentSkills'

const VLOG_BENCHMARKS: AgentSkillRef = {
  name: 'vlog-benchmarks',
  title: '普通 vlog / 电影感 vlog 实测数字（节奏、声音、调色、字，23 条参考片）',
  body: `# vlog 实测基线（23 条参考片，剔除手持晃动误检后的真切点）

| | 普通 vlog（8 条） | 电影感 vlog / 短片（10 条） |
|---|---|---|
| 每分钟刀数 | 17（8.5–44） | 24（6.6–66） |
| 镜头中位 | 2.6 s（1.0–3.4） | 2.0 s（0.8–6.2） |
| 说话镜头中位 | 2.5 s（四分位 1.3–4.9） | 2.4–2.8 s |
| 纯配乐镜头中位 | 2.6 s（1.5–3.8） | 1.4 s（0.9–2.4） |
| 前 30 s 镜头平均 ÷ 全片 | 0.48（开场快闪预告） | 0.91（开场不加速） |
| 第一句话 | 0 s | 中位 40 s 后 |
| 人声覆盖 | 73% | 2%（旁白型旅行片 53%） |
| 只有配乐的时长 | 11% | 65% |
| 只有现场声的时长 | 2% | 短片 20–63%，混剪约 2% |
| 说话时配乐压低 | 18–25 dB，人声高出配乐 14–20 dB | 约 11 dB |
| 说话里同期声（嘴在动） | 中位 78% | 旁白型 35%，其余画外旁白 |
| 无人脸镜头时长 | 35% | 61%（背影、剪影、风景、手和物件） |
| 中灰（0–255） | 118 | 74（约暗 1.5 档） |
| 白位 p99 | 215 | 208（压高光的 133–185） |
| 暖冷 b / 品红 a | +7.8 / +6.4 | +2.8 / −0.5 |
| 彩度 / 绿色饱和度 / 肤色饱和度 | 14.0 / 0.36 / 0.38 | 10.9 / 0.26 / 0.38（降彩度不降肤色） |
| 暗部色偏 b | +4.8（暖） | −0.1（中性偏青） |
| 青橙镜头 | 2% | 13%（暖调青橙那几条 43–55%） |
| 非 16:9 | 0 / 8 | 7 / 10（2.35:1 黑边、4:3、3:2） |
| 后期叠加的字 | 每分钟 2.8 条 | 每分钟 0.9 条 |

## 段落结构
- 普通 vlog（口播型）：说话块中位约 61 s（16–106 s），中间插 2–14 s、1–6 镜的纯配乐小蒙太奇，再回来说。
- 普通 vlog（无口播、字幕当旁白）：配乐块 17–172 s，叙述字幕一条接一条，现场声在 5–7% 的镜头里单独露出来。
- 电影感混剪 / 短片：配乐块 27–198 s 不断；短片会整段让位给现场声（22 号前 115 s 只有键盘、电话、硬币声）。
- 电影感旁白旅行片（15 号）：说话块 24 s、配乐块 10 s 交替。

## 卡拍
- 电影感纯配乐段：切点离节拍 ≤60 ms 31%（随机 20%），离伴奏起音 ≤50 ms 33%（随机 17%）；短 reel 和高潮段最明显（50% 对 10%）。
- 普通 vlog 的小蒙太奇不卡拍（24% 对 24%），配乐进点跟着说话的停顿走（上一句说完中位 9.6 s 后），只有 27% 落在切点 ±0.25 s。

## 用法
- 数字是英文参考片；中文口播按「句」「停顿」对应，不按词数套。
- 「check_cut_rhythm」的 style=vlog 基线对普通 vlog 的说话段适用；电影感混剪可以传 style=silent 看分布，但目标按上表（纯配乐镜头 0.9–2.4 s；4 条混剪每分钟 13–43 刀，中位约 31），不按 silent 的数字补刀。`
}

const VLOG_DAILY: AgentSkillRef = {
  name: 'vlog-daily',
  title: '普通 vlog 怎么剪：开场预告、说话块 + 小蒙太奇、一句一镜、字幕和关键词（8 条参考片）',
  body: `# 普通 vlog 剪法（05 06 08 11 12 14 18 23）

## 开场（前 30 s 镜头平均只有全片的一半）
1. 当天高光快闪 10–34 s：每镜 0.3–1.6 s，带原声或配一段节奏强的歌（06：60 多镜配说唱；18：10 镜，0.6–1.6 s）。
2. 片名叠在快闪上：手写 / 花体 + 衬线混排，挂满整段（18「preparing for Fall + back to school」10 s）。
3. 结束用闪白或淡入，接签名卡或直接一句招呼「Hi guys / 哈喽大家好」，招呼之后第一个说话镜头可以长到 5–14 s。

## 正片：说话块 + 小蒙太奇
- 说话块约 1 分钟（16–106 s）：一句一镜，镜头中位 2.5 s，句首跳切去气口；说的话没停就不切（对着镜头讲东西的单镜可以到 30 s 以上）。
- 说话块之间插 2–14 s 的纯配乐小段（1–6 镜，每镜约 2.6 s）：路上、店门口、做饭步骤、物件特写，交代下一段在哪。小段的切点不用卡拍。
- 说话时间里约八成是对着镜头说（一臂距离自拍、车里支架、三脚架）；其余是边拍东西边说（画外音），这类镜头画面要给到说的那个东西。
- 景别：近景 32%、特写 / 大特写 25%、无人脸 35%，中景全景不到一成。

## 三种声音结构（先判素材是哪种）
- 生说 + 段间音乐：说话时不垫配乐，配乐只在小蒙太奇里（覆盖 6–26%）。
- 全程轻配乐垫底：配乐覆盖 77–90%，人一开口压低约 20 dB，换段落换一首（单段 22–80 s）。
- 无口播：配乐整段铺，叙述字幕代替旁白（见 ref="vlog-text"）。

## 字
- 说话字幕（要上的话）：底部居中、字高约 5% 画面高、全小写、一个短语一条约 1.5 s。
- 关键词放大：画面中央、粗体白字 + 深色描边、常带 emoji，2–3 s，只给吐槽、结论、反转（「BUSY AF」「GIRL CALM DOWN」），一条片子十几处以内。
- 章节 / 活动标题：手写体或圆形徽章贴纸（「the fits」「cooking the pancakes」），3 s。
- 赞助：左下角品牌条 7 s，说完就撤。

## 画面
- 明亮暖调：中灰约 118、b +5 到 +11、肤色偏暖，16:9，不加黑边。
- 多条素材亮度色温不一，用「auto_grade」mode=match 统一就够，不要叠电影感调色。

## 不要做的事
- 不要把说话段剪成一秒一刀：参考片说话镜头中位 2.5 s。
- 不要全程配满响的音乐：要么不垫，要么压到人声下 14–20 dB。
- 不要满屏堆字：除了说话字幕，叠加字每分钟 0.1–4 条。`
}

const VLOG_CINEMATIC: AgentSkillRef = {
  name: 'vlog-cinematic',
  title: '电影感 vlog 怎么剪：配乐驱动、镜头组、现场声段、开场片名卡、转场（10 条参考片 + 4 条教程）',
  body: `# 电影感 vlog 剪法（01 02 03 04 07 13 15 16 17 22；方法论来自 09 10 19 21）

## 先定形态
| 形态 | 参考 | 做法 |
|---|---|---|
| 配乐混剪（旅行、城市、夏天） | 03 07 13 16 | 一首歌铺满，纯配乐镜头 0.9–2.4 s，不说话 |
| 情绪短片 | 01 17 22 04 | 现场声段 + 配乐段交替，高潮突然加速，片名最后出 |
| 旁白型旅行片 | 15 | 冷开场钩子 → 过去时旁白配画面，旁白块约 24 s、配乐块约 10 s 交替 |

## 镜头组（19、21 号教程，参考片里随处可见）
- 一件事拍成一组：全景交代地点 → 中景看人和环境 → 特写看情绪或细节 → 第四镜看故事定（离开用全景，接下一地点的全景）。
- 六成镜头没有正脸：背影、剪影、逆光、手和物件微距、风景；人物用中景和全景，不用一臂自拍。
- 画面里有动作就固定机位让动作讲故事；拍静物就加缓慢的摇镜或推镜（「fx-slowpush」），别让它像照片。
- 构图：三分法、对称居中、框中框（门窗、树）、引导线（路）、后视镜 / 玻璃反射。

## 节奏
- 纯配乐段 0.9–2.4 s 一镜，切点三成落在节拍或伴奏起音上：段落开头、鼓点进来、副歌第一拍必须对上，中间不必每刀都卡。
- 开场不加速：一张片名 / 拍摄器材卡（黑底小字 3.7–4.4 s）或一个 8 s 的建立镜头。
- 短片高潮：特写 0.3–0.6 s 连切十几到二十刀（22 号 12 s 切 19 刀），然后一个 15–20 s 的长镜头停住。
- 结尾：最后一个全景停 15–18 s，片名或署名压在上面。

## 声音（细节见 ref="vlog-sound"）
- 配乐整段铺，不随画面一镜一换；说话时压约 11 dB。
- 短片留整段只有现场声的段落（键盘、电话铃、车流、自动门叮、海浪），配乐晚进。
- 画面里拍到的东西要有声音：倒咖啡、关门、快门、脚步。

## 转场
- 硬切 90% 以上。
- 黑场淡出淡入分大段落（15 号 21 处；16 号一次 5.9 s 慢淡出）：「add_transition」tr-fade-black。
- 换地点用 0.2–0.3 s 运动模糊甩镜（03 号三处）：tr-blur-whip / tr-whip-left。速度坡、慢放只给 50 fps 以上的素材（本程序没有补帧，24 / 30 fps 慢放会卡），倍率和写法见 slowmo-vlog 技能的 edit-recipes。
- 叠化极少；不用花哨的 3D 转场。

## 画面和字
- 调色、画幅按 ref="vlog-grade"；字按 ref="vlog-text"（每分钟不到 1 条，片头片尾为主）。

## 旁白型怎么写（15 号）
- 冷开场：先放一句钩子和定格（「等一下，先暂停——没人告诉我这趟旅行会让我差点被抓」），再「我们回到开头」。
- 正文用过去时讲经过（「我们当时正往第一家酒店赶，路上出了不少状况」），现场对话夹在中间；结尾一句感想 + 署名卡。

## 不要做的事
- 不要在电影感片子里加说话字幕以外的大字、贴纸、emoji。
- 不要一镜一换配乐，也不要整片铺满响的音乐不留现场声。
- 不要只调色不改节奏和声音：调色只是三件事里的一件。`
}

const VLOG_SOUND: AgentSkillRef = {
  name: 'vlog-sound',
  title: 'vlog 的声音：配乐怎么铺、说话时压多少、现场声和音效怎么放（分离四轨 + 声音标签实测）',
  body: `# vlog 的声音

## 实测
- 普通 vlog 有配乐垫底时：人一开口配乐压低 18–25 dB，说话时人声比配乐高 14–20 dB；配乐分 13–31 段，单段 22–80 s，换段落换歌。
- 普通 vlog 生说型：配乐只占 6–26%，只在段间 2–14 s 的小蒙太奇里，从上一句说完之后几秒进，不贴着说话结尾。
- 电影感：配乐覆盖约 80%，块长 27–198 s；短片有 20–63% 的时长只有现场声；说话时配乐压约 11 dB。
- 现场声标签（按出现多少）：普通 vlog = 车、门、锅碗、碰杯、雨、拉链、快门（生活同期声）；电影感 = 车流、海浪、叮、马、蟋蟀、电话铃、键盘（和画面一一对应）。

## 做法
- 配乐：「add_music_bed」铺（电影感用 style=cinematic 或 ambient，普通 vlog 用 lofi / warm / pop），或用户给的歌「place_asset」；改完画面长度「fit_music」。
- 压配乐：按说话块和蒙太奇的边界「split_clip」切开配乐，说话段「set_clip_props」volume 约 0.1–0.15（比蒙太奇段低 16–20 dB），蒙太奇段 0.7–1.0，交接处 fadeIn / fadeOut 0.3–0.5 s。
- 原声：素材自带的环境声别全静音；电影感的现场声段把配乐拿掉，原声提到能听清。原声太脏用「search_web_sfx」找真实录音（keyboard typing、door chime、ocean waves、city traffic）「add_web_sfx」补，或内置「list_sfx」category=nature / foley / vehicle 再「add_sfx」，音量 0.3–0.5。
- 换地点的甩镜可以配一个 whoosh（内置 transition 类），全片几次就够。
- 剪碎的说话段导出前「add_room_tone」铺底噪。
- 要把素材里的歌单独拿出来当配乐：「separate_audio」mode=extract_audio。

## 不要做的事
- 配乐音量不要整条一个值：要么全程压在人声下，要么只在蒙太奇里响。
- 电影感片子不要在每个切点加音效；音效只给画面里真实发生的动作。`
}

const VLOG_GRADE: AgentSkillRef = {
  name: 'vlog-grade',
  title: '电影感调色和画幅：目标数字 + 本程序的参数配方（fx-color / fx-splittone / fx-letterbox / 颗粒暗角）',
  body: `# 调色和画幅

## 目标（关键帧实测，亮度 0–255；b 正 = 暖黄，a 正 = 品红）
| | 普通 vlog | 电影感：冷中性 | 电影感：暖调青橙 |
|---|---|---|---|
| 参考 | 05 06 08 12 18 23 | 03 04 07 13 22 | 15 16 17 |
| 中灰 | 105–125 | 60–90 | 75–90 |
| 白位 p99 | 205–235 | 180–220 | 175–215 |
| 黑位 p1 | 5–15 | 9–20（略抬） | 9–15 |
| b / a | +5 到 +12 / +5 到 +8 | 0 到 +4 / 约 0 | +5 到 +9 / 约 0 |
| 彩度 | 11–18 | 5–11 | 11–14 |
| 暗部 | 偏暖 | 中性偏青 | 偏青，亮部偏暖 |

## 配方（在普通 vlog 的 120 张关键帧上按着色器公式反推，换素材要看着微调）
- 冷中性：「fx-color」gamma 0.65、saturation 0.7、temperature −0.08、tint −0.06、whites −0.4、blacks 0.35；再加「fx-splittone」shadow #2a6f73、highlight #e0a070、amount 0.2。效果：中灰 122→81，白位 220→205，b 6.6→2.5，彩度 12.6→8.0，绿色饱和度 0.35→0.25。
- 暖调青橙：「fx-color」gamma 0.7、contrast 0.92、temperature −0.015、tint −0.1、highlights −0.1、blacks 0.35；「fx-splittone」同色、amount 0.5。效果：中灰 85，白位 199，亮部 b 9.4。
- gamma 小于 1 是压暗中间调（这个程序里输出 = 输入的 1/gamma 次方），blacks 正值是抬黑；别用 brightness 整体拉暗，会把黑位一起压死。

## 步骤
1. 一级校色：「auto_grade」mode=match（素材间亮度色温先对齐；夜景、逆光别校成白天）。
2. 风格层：「batch_edit」给每段画面「add_color」effectId=fx-color，params 用上面的配方；再「add_color」fx-splittone。风格层必须在校色之后；之后再重跑「auto_grade」会拆掉旧的 fx-color 层，要重新挂配方。
3. 想复刻 LOST IN TAIWAN / TAKE MY HAND / TOMORROW TONIGHT / BLACK MIST 的曲线配方，取 slowmo-vlog 技能的 grade-recipes，和这里的配方二选一，不要叠。
4. 画幅：2.35:1 用「add_color」fx-letterbox ratio=2.35（16:9 上下各遮约 12%）；素材或工程本来就是宽银幕、或者交付竖屏，就不加。全片统一，别有的镜头有黑边有的没有。
5. 质感（可选、轻）：「add_color」fx-grain amount 0.04–0.08；fx-vignette amount 0.2–0.3；只给逆光镜头少量 fx-softglow / fx-bloom。参考片暗角并不重（四角 ÷ 中心约 0.98）。
6. 先抽 2–3 帧给用户看调色前后，再整片落地；落地后「capture_preview」看白天肤色、暗部、夜景各一帧。

## 不要做的事
- 普通 vlog 不要叠电影感调色：它的参考片都是明亮暖调。
- 不要把肤色饱和度一起降：参考片降的是整体彩度和绿色，肤色 / 橙色饱和度不变（降饱和后看人脸，发灰就把 saturation 回调到 0.8–0.85）。
- 不要只靠「fx-cinematic」一个滤镜：它只做青橙偏色，不压中间调。`
}

const VLOG_TEXT: AgentSkillRef = {
  name: 'vlog-text',
  title: 'vlog 的字和文字动画：每类字放哪、多大、挂多久、怎么进出，对应哪个动效 id',
  body: `# vlog 的字（OCR 每秒 2 帧 + 逐帧判入场，位置 0 = 顶 / 左，1 = 底 / 右，字高 = 占画面高）

| 类型 | 普通 vlog | 电影感 vlog | 用什么做 |
|---|---|---|---|
| 说话字幕 | 底部居中（0.94），字高约 5%，全小写，一个短语一条约 1.5 s；不是每条都上 | 只有旁白型上，更小、白色、无底板 | 「add_subtitles_from_transcript」+「style_subtitles」 |
| 叙述小字（无口播 vlog 当旁白） | 底部居中（0.96），第一人称、小写为主，3–4.5 s 一条，和切点同帧或晚 0.5 s | 不用 | rv-vlog-caption |
| 关键词放大 | 中央，字高约 12%，粗体白字 + 深色描边，常带 emoji，2–3 s | 不用 | ttl-sticker-slap / txt-emph-grow；或「emphasize_keywords」 |
| 标题 / 章节 | 手写或花体 + 衬线混排，字高约 8%，3 s；圆形 / 波浪边徽章 | 片头片尾片名卡，字距拉开，2–3 s 或压在最后的长镜头上 | 普通：ttl-handwrite / ttl-circle-badge / rv-chapter-italic；电影感：txt-tracking-in / ttl-cinema-reveal / ttl-minimal-line |
| 拍摄器材 / 署名卡 | 片头签名卡 + 订阅按钮 | 黑底小字「shot on …」3.7–4.4 s；结尾一两行署名 | rv-signature-card；电影感用黑底 + ttl-minimal-line |
| 日期 / 地点 / 第几天 | 少量标签 | 少量，小字 | rv-date-pill / rv-place-card / rv-day-card / vl-date-stamp |
| 赞助 | 左下角品牌条 7 s | 无 | rv-ad-badge |

## 时机和动画
- 每分钟叠加字：普通 vlog 2.8 条（全程说话字幕的那种另算），电影感 0.9 条。
- 普通 vlog 约一半的字在切点 ±0.5 s 内出现，一半跨过切点继续挂；电影感字卡多在一个镜头里出完。
- 入场：普通 vlog 直接出现 44%、淡入 26%、缩放弹出 19%、逐字打出 4%、滑入 7%；电影感淡入 48%、直接出现 35%。有过渡的入场约 0.5 s。
- 出场：普通 vlog 直接消失约一半、淡出约三分之一；电影感淡出一半。
- 动效参数先 list_packaging kind=motion withParams=true 查，再「add_motion」；位置按上表填。

## 不要做的事
- 电影感片子不要用粗体描边大字、emoji、徽章贴纸。
- 普通 vlog 的关键词放大不要每句都上，只给吐槽、结论、反转。
- 字不要压在人脸上；说话字幕和叙述小字都放底部居中。`
}

export const VLOG_EDIT_REFS: AgentSkillRef[] = [VLOG_BENCHMARKS, VLOG_DAILY, VLOG_CINEMATIC, VLOG_SOUND, VLOG_GRADE, VLOG_TEXT]
export { VLOG_BENCHMARKS, VLOG_DAILY, VLOG_CINEMATIC, VLOG_SOUND, VLOG_GRADE, VLOG_TEXT }

export const VLOG_EDIT_SKILL: Omit<AgentSkill, 'source'> = {
  id: 'skill-vlog-edit',
  slug: 'vlog-edit',
  name: 'vlog 剪辑：普通 vlog / 电影感 vlog（23 条参考片实测）',
  description:
    '剪生活 / 旅行 vlog：先判普通 vlog（自拍口播、说话块 + 小蒙太奇、明亮暖调、字幕关键词）还是电影感 vlog（配乐驱动、少台词、现场声、压暗调色、宽银幕、少字），按实测的节奏、声音、字和调色参数剪。' +
    '用户说「vlog / 电影感 / 氛围感 / 调色 / 旅行片 / 日常记录」时用它；高帧率升格慢动作 MV 用 slowmo-vlog。',
  scenarios: [
    'vlog',
    '剪vlog',
    '日常vlog',
    '生活vlog',
    '旅行vlog',
    '普通vlog',
    '电影感',
    '电影感vlog',
    'cinematic',
    '氛围感',
    '大片感',
    '调色',
    '电影调色',
    '青橙',
    '宽银幕',
    '黑边',
    '胶片感',
    '旅拍',
    '旅行片',
    '日常记录',
    'day in my life',
    '一日vlog',
    '开场预告',
    '环境声',
    '声音设计',
    '配乐'
  ],
  tools: [
    'update_plan',
    'read_timeline',
    'get_transcript',
    'listen_audio',
    'check_cut_rhythm',
    'auto_rough_cut',
    'apply_cut_ranges',
    'find_retakes',
    'suggest_broll',
    'find_footage',
    'place_asset',
    'split_clip',
    'add_transition',
    'add_music_bed',
    'fit_music',
    'separate_audio',
    'set_clip_props',
    'list_sfx',
    'list_music',
    'add_sfx',
    'search_web_sfx',
    'add_web_sfx',
    'add_room_tone',
    'auto_grade',
    'add_color',
    'add_effect',
    'describe_effect',
    'add_subtitles_from_transcript',
    'style_subtitles',
    'emphasize_keywords',
    'list_packaging',
    'add_motion',
    'batch_edit',
    'capture_preview',
    'review_video'
  ],
  checkpoints: [
    '按哪种风格剪（普通 vlog / 电影感 vlog / 开头电影感、正片普通）先跟用户确认；用户给了参考片就按参考片',
    '整片调色、加黑边改画幅之前，先抽 2–3 帧给用户看前后对比',
    '换配乐或新铺配乐前，说清用哪首、铺哪几段、说话时压多少'
  ],
  refs: VLOG_EDIT_REFS,
  genre: 'vlog',
  body: `# vlog 剪辑（23 条参考片实测：普通 vlog 8、电影感 10、电影感教程 4、旅行攻略 1）

这个技能管 vlog 的整体做法：段落怎么排、配乐怎么铺怎么压、字怎么上、电影感怎么调色。具体某一刀落在哪，照常用切镜语法技能的切点规则（load_skill(name="cut-language", ref="cut-triggers")）。

## 先判风格（问用户，或看素材）
| 看到的 | 风格 | 取引用 |
|---|---|---|
| 大量对镜头说话（自拍、车里、三脚架），生活、购物、开箱、做饭 | 普通 vlog | vlog-daily |
| 没人说话，素材是生活片段 + 用户写好的字幕 | 普通 vlog（无口播，字幕当旁白） | vlog-daily、vlog-text |
| 风景、背影、细节、动作，没有或很少台词，用户要「电影感 / 氛围感」 | 电影感 vlog | vlog-cinematic、vlog-grade |
| 有旁白讲旅行经过，画面要电影感 | 电影感旁白旅行片 | vlog-cinematic、vlog-sound |
| 素材是 50 / 60 / 100 / 120 fps，要做升格慢动作旅行 MV，或点名 LOST IN TAIWAN / BLACK MIST 那几种 look | 升格慢动作 vlog | 改用 load_skill(name="slowmo-vlog")，声音和字仍可取这里的 vlog-sound、vlog-text |

两种风格最大的区别在声音：普通 vlog 73% 的时长有人在说话；电影感只有 2%，65% 的时长只有配乐，短片还有整段只有现场声。

## 流程（update_plan 发出来）
1. 「read_timeline」「get_transcript」看素材：说话的多不多、有没有正脸、有没有现场声；判风格，跟用户确认。
2. load_skill(name="vlog-edit", ref="vlog-benchmarks,对应风格的那份") 拿目标数字。
3. 结构：
   - 普通 vlog：开场 10–34 s 当天高光快闪（每镜 0.3–1.6 s）+ 片名 → 招呼 → 说话块（约 1 分钟，一句一镜，「auto_rough_cut」去气口、「find_retakes」删重说）↔ 2–14 s 纯配乐小蒙太奇（「suggest_broll」「find_footage」「place_asset」）。
   - 电影感：一件事一组镜头（全景 → 中景 → 特写 → 看故事定的第四镜），配乐整段铺，纯配乐段 0.9–2.4 s 一镜，段落开头和鼓点进来的那一刀对准节拍；短片留现场声段。
4. 声音：load_skill(name="vlog-edit", ref="vlog-sound")，铺配乐、按说话块压音量、补现场声。
5. 调色画幅：普通 vlog 只用「auto_grade」mode=match；电影感按 ref="vlog-grade" 的配方，先给用户看前后对比。
6. 字：load_skill(name="vlog-edit", ref="vlog-text")，按风格上字幕、关键词、片名卡（「add_subtitles_from_transcript」「style_subtitles」「add_motion」）。
7. 复查：「check_cut_rhythm」（普通 vlog 用 style=vlog 看说话段），「capture_preview」抽开头、两个段落交接、结尾，「review_video」。

## 不要做的事
- 不要只靠调色做电影感：节奏（配乐驱动）和声音（少台词、留现场声）同样重要。
- 不要把普通 vlog 的说话段剪成一秒一刀，也不要给普通 vlog 叠电影感调色和黑边。
- 不要让配乐整条一个音量：普通 vlog 说话时压到人声下 14–20 dB。
- 电影感片子不要用粗体描边大字、emoji、贴纸。`
}
