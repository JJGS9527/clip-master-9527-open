/**
 * 内置技能「抠像入场」（koubo-matte-preroll）：前一段还没结束，后一段画面里的某个元素（人 / 车 / 物件 / 建筑 / 山脊）
 * 已经被抠出来先出现在画面里，到剪切点再整幅切过去。
 *
 * 这是**技能不是模板**：正文给的是从 30 条参考片（旅行 / 城市 / 电影混剪，B 站 / 抖音 / Ins）逐帧拆出来的原子手法、
 * 每个原子的参数口径和组合语法，AI 按素材和节奏挑、按不同顺序组合。三个原子工具在 mattePrerollTools.ts
 * （matte_preroll / matte_layer / matte_lock_swap），画面是预览引擎的 fx-matte-enter / fx-silhouette-flash（fxMatteEntry.ts），
 * 抠像走现成的 apply_matting（人像）和 fx-brush-matte + track_effect（SAM 物体）。
 * 频闪循环 / 跨镜头物体对齐（make_strobe_loop / align_match_cut，strobeAlignTools.ts）和人物显隐（make_person_vanish，
 * personVanishTools.ts + 引擎 fx-roto-mask）也写在这份技能里。
 *
 * 正文里不要写反引号（整份是模板字符串），工具名用「」括起来。
 */
import type { AgentSkill, AgentSkillRef } from './agentSkills'

const MATTE_REFS: AgentSkillRef = {
  name: 'matte-refs',
  title: '30 条参考片逐帧拆解：每种抠像入场 / 遮罩手法出现在哪、几帧、怎么动（要照着某种感觉做时取）',
  body: `# 参考片逐帧拆解（遮罩、抠像合集 30 条，23.98–30 fps，逐帧算帧差 + 局部变化 + 起音）

## 节奏总表
- 镜头中位 0.44–1.7 秒，最短 1–7 帧（闪切）。剪切点落在起音 ±50 毫秒的比例 50%–100%（02.disneyland 9/9、49.had to use the song 9/9、52.bay area 14/17、NYC x drizzy 13/17），落在强拍的比例低 —— 卡的是鼓点 / 起音和子拍，不只卡重拍。
- 频闪段（背景轮换、剪影换色、闪切循环）都是 3 帧一换（24 fps 下一秒 8 次）。
- 黑场停顿 0.5 秒再进鼓点（37.big sur 13.4 秒）是蓄力。

## 抠像入场（核心）实测
| 片子 | 时间 | 主体 | 预显 | 出现方式 | 切换 |
|---|---|---|---|---|---|
| 37.big sur | 20.77 秒 | 黑帽衫男生（人） | 12 帧 | 硬出现，人是活的（跟着 B 的时间在动） | 硬切，位置一帧不跳；随后人不动、背后换成 Morro 岩 |
| 07.Used fireworks | 9.88 秒 | 两人 + 冲浪板 | 14 帧 | 底边探出上半截 8 帧 → 卡拍一下跳到位，10px 白色贴纸描边 | 硬切（B 里没有白边） |
| 24.sf goldengate | 4.25 秒 | 背包人物 | 15 帧 | 3px 细白边，按子拍分 3–4 档往上升 | 硬切 |
| 17.christmas in chicago | 6.76 秒 | 两个咖啡杯 + 甜甜圈 | 20 帧 | 半拍一个累加（间隔 7 帧），硬出现，无描边 | 硬切 |
| 17.christmas in chicago | 2.5 秒 | 白色 SUV | 约 12 帧 | 硬出现 | 硬切 |
| 23.recognize these cities | 0.5 / 2.63 / 4.75 / 5.26 / 7.76 秒 | 山脊 / 后视镜 / 手持平板 / 两杯饮料 / 两碗盖饭 | 3–9 帧 | 硬出现，饮料半拍一杯 | 硬切 |
| 23.recognize these cities | 8.63–9.38 秒 | 马里奥、Splatoon、皮卡丘手办 | 约 24 帧 | 白描边贴纸逐个累加，中间一帧全屏白闪 | 硬切到商店里的皮卡丘 |
| 18.chicago vlog / 20.sf x chicago / 22.top 5 cities | 2.88 / 4.88 / 5.26 秒 | 地铁车头 | 3–5 帧 | 顺着车开的方向从右边缘驶入 | 硬切 |
| 18.chicago vlog | 5.88 秒 | 红绿灯杆 | 3 帧 | 硬出现 | 硬切 |
| 19.friendsmas | 4.38 秒 | 黑衣女生 | 3 帧 | 硬出现 | 硬切 |
| 49.had to use the song | 7.0–7.62 秒 | 灯笼 → 屏幕 → PIER 招牌字 | 约 15 帧 | 逐个累加 | 硬切 |
| 09.island hopping | 全片 | 楼、山、海面、伞、吉祥物、冲浪板 | 每个元素 3–6 帧 | 第 1 帧纯白剪影、下一帧变实景，按拍一个个拼齐 | 元素齐了再切 |
| #cine Joker / 52.bay area | 8.38 / 13.14 / 2.38 秒 | 人 | 1–2 帧 | 先以纯白剪影出现，再整幅切 | 硬切 |
| 24.sf goldengate / 23.recognize these cities | 8.5 / 0.5 秒 | 黑色山脊剪影 | 6–21 帧 | 从底部升起，盖住下半幅 | 硬切到日落山脊 |
| 37.big sur | 16.89 秒 | 天空区域 | 3–6 帧 | 下一段的天空先替换掉这一段的天空 | 再整幅切 |
| CINEMATIC TRAVEL TEMPLATE | 5.2 秒 | 长发女生（离场） | 1 帧 | 切到下一段后她的纯白剪影还留 1 帧 | — |
| NYC x drizzy | 10.89 秒 | 拿相机的女生（离场） | 1 帧 | 先变纯白剪影，再整屏烧白 | 胶片烧白 |

## 其它遮罩 / 抠像手法
- 人物锁定 + 背景卡点换：18.chicago vlog 0.38 秒、22.top 5 cities 4.38 / 8.63 / 12.0 / 15.0 秒、34.big sur 1.38 秒（3–6 帧一换）、39.does any spot 11.5 秒、Boys trip to Iceland 4.62 秒、37.big sur 21.65 秒。
- 抠像主体在前、背后几何窗逐个弹出：06.Newport 0–4.4 秒（蜂窝圆窗，每个先闪一帧纯色）、22.top 5 cities 7.88 秒（竖窗）、37.big sur 0.25 秒（竖条逐条换景，主体最后变白剪影退场）、55.colors of tokyo tower（塔在前，背后竖条换不同时段的天空）。
- 剪影当窗口：Moments that shaped me（人形里 3 帧换一种素材 / 颜色，背景不动）、39.does any spot 13.14 秒、44.take me（剪影内外各一段画面；半透明双重曝光 + 剪影里一拍一词大字）、20.sf x chicago 3.12 秒（雕塑轮廓里换素材、轮廓逐拍放大穿过去）、23.recognize these cities 3.13 秒（后视镜镜面里换画面）。
- 剪影闪白：49.had to use the song（米奇脸 / 轨道在鼓点上爆白）、CINEMATIC TRAVEL TEMPLATE 3.33 秒（两个行人闪一帧白）。
- 克隆阵列：53.paragliders（滑翔伞复制成环形 / 梯队 / 横排，按拍逐份增减；悬崖上人群逐个变多）。
- 人物显隐：Fragments of a memory（同机位多人版 ↔ 单人版按拍交替，消失的人位置上出现他的小照片卡再缩小）。
- 出框：39.does any spot 11.51 秒（扁条窗里背景换，人物头部高出条窗上沿）。
- 几何窗预显（下一段先在窗里露出来再满屏）：#cine 0.38 秒（矩形块逐块拼）、02.disneyland 2.27 / 4.67 秒（矩形窗、圆窗）、38.Coachella 2.5 / 5.5 秒（竖长窗 3 帧一个）、03.first time using davinci（胶囊竖条，卡点闪白）、04.august recap（梳齿竖条开场）、06.Newport 10.39 秒（竖条逐拍加到 6 条）、CINEMATIC TRAVEL TEMPLATE 4.13 / 7.2 秒（角落小窗变大）。
- 区域换景：23.recognize these cities 2.0 秒（建筑不动、天空每拍换）、55.colors of tokyo tower 4.88 秒起（同构图每拍换时段色调）。

## 字、色、闪
- 字：小号衬线歌词逐词（17.christmas、39.does any spot、A lil Malaga）；字内填视频的镂空大字（02.disneyland、22.top 5 cities、34.big sur、52.bay area）；乱码解码成地名（37.big sur）；打字光标（CINEMATIC TRAVEL TEMPLATE）；人压字（18.chicago vlog、CINEMATIC TRAVEL TEMPLATE）；路牌上的字换成歌词（52.bay area）。
- 色：暖橙青（04.august recap、37.big sur）、冷调去饱和压黑（03.davinci、07.fireworks、NYC x drizzy）、高饱和（09.island hopping、55.tokyo tower）、4:3 青调颗粒（Fragments of a memory）、2.39 遮幅（37.big sur、39.does any spot）。
- 闪：过曝白闪、反相一帧、过曝描边、胶片烧灼、3 帧闪切循环（38.Coachella 夜场）。`
}

const MATTE_RECIPES: AgentSkillRef = {
  name: 'matte-recipes',
  title: '组合写法：每种参考片效果拆成哪几个原子、按什么顺序调（要做某一种组合时取）',
  body: `# 组合写法（原子 + 顺序；同一个原子换个参数就是另一种感觉）

下面每条是「一个剪切点 / 一小段」的写法，箭头是先后。时间都是时间线绝对秒。

## A. 单剪切点的抠像入场
1. 硬出现（37.big sur 那种，最常用）：「matte_preroll」atSec: 剪切点，subject:"person"（或 object + points）。默认提前一拍、硬出现、硬切。
2. 白剪影先行（09.island hopping / Joker）：同上加 flashIn:1（快歌）或 2。
3. 底边探出、卡拍跳到位 + 贴纸白边（07.fireworks）：enter:"peek"，from:"bottom"，peek:0.4，enterSec: 半拍，stroke:10。
4. 分档上升 + 细白边（24.sf goldengate）：enter:"steps"，steps:3，enterSec: 0.4–0.5，stroke:3。
5. 车 / 地铁顺着方向驶入（18.chicago）：subject:"object"，points 点在车头，enter:"slide"，from: 车开过来的那一边，enterSec:0.15，leadSec:0.15–0.2。
6. 多个物件半拍一个累加（17.christmas 咖啡杯）：targets:[{points:杯 1},{points:杯 2},{points:甜甜圈}]，不给每个的 leadSec 就自动半拍一个、最后一个提前一拍。
7. 地形 / 建筑先入场（山脊、塔）：subject:"object" + box 框住山脊，enter:"slide"，from:"bottom"，enterSec: 提前量的六成。
8. 几何窗预显（02.disneyland 矩形窗 / 38.Coachella 竖窗）：subject:"window"，shape:"rect"（或 capsule / circle），box:[x0,y0,x1,y1]；几个窗逐个弹出就用 targets，每个一个 box。
9. 离场残影（CINEMATIC TRAVEL TEMPLATE）：side:"out"，clipId: 上一段，默认纯白剪影 2 帧。

## B. 剪切点之后接着用（顺序可以换）
- 抠像入场 → 人物锁定换背景（37.big sur 20.77 → 21.65 秒）：先「matte_preroll」，再对 B 那段「matte_lock_swap」backgrounds:[…]，every:"beat"。
- 人物锁定换背景 → 剪影闪白退场（37.big sur 开头）：「matte_lock_swap」之后，对最后那一截「matte_layer」fill:"#FFFFFF"（startSec / endSec 只给最后 2–3 帧）。
- 画面元素卡点爆白（49.had to use the song）：「matte_layer」subject:"object"，points 点在那个元素上，flashAtSec: 这一段里的几个鼓点，flashFrames:2；想要光晕加 glow:24。
- 主体先变白、再整屏白（NYC x drizzy）：「matte_layer」startSec / endSec 取剪切点前 2 帧，fill:"#FFFFFF"；剪切点上挂一个白闪（「add_transition」tr-flash-white，0.1–0.15 秒），或者给下一段开头叠一层整屏的 fx-silhouette-flash（mode:"start"，frames:2，不透明画面上就是整屏闪白）。
- 人形里换素材（Moments that shaped me）：「matte_fill」fills:[绿光, 火焰, 霓虹, 冰蓝…]，everyFrames:3，keepOriginal:6（每换 6 次露一次原人物）。
- 剪影换纯色：「matte_layer」抠出人，在那一层上分段加几条 fx-silhouette-flash（「add_effect」startOffsetSeconds 每 3 帧一段，mode:"hold"，每段一个颜色）。
- 双重曝光 + 剪影里一拍一词（44.take me）：「matte_fill」opacity:0.5，fills 给风景；字用「make_lyric_motion」或文字遮罩效果放在剪影中间。
- 克隆阵列（53.paragliders）：「matte_layer」subject:"object" 点在滑翔伞上，clones:6，cloneLayout:"stair"，cloneStepSec: 半拍；横排回声 cloneLayout:"row"、cloneSpacing:0.6；环形 cloneLayout:"ring"。人群逐个变多用 cloneLayout:"scatter"、cloneBuild:"grow"。
- 天空每拍换（23.recognize 2.0 秒）：「matte_lock_swap」subject:"object"，points 点在建筑上，backgrounds 给几段天空，every:"beat"。
- 出框（39.does any spot 11.51 秒）：「matte_lock_swap」背景按 3 帧换（every:0.125），再给背景轨上的第一段「add_effect」fx-letterbox（ratio 2.8，durationSeconds 盖住整串背景）—— 遮幅画在背景上、人物层在遮幅上面，头高出条窗。
- 主体压在几何窗前（06.Newport 圆窗、55.tokyo tower 竖条）：先用「make_shape_mask_beats」或「make_pip_window_beats」做窗口换景，再对主体那段「matte_layer」抠出来压在最上面（抠好的层会自动插在这些效果轨上方）。

## C. 一段（5–10 秒）怎么排
- 一个剪切点只放一个主手法。抠像入场之间至少隔一个普通硬切（23.recognize these cities 最密，也是一半剪切点用）。
- 相邻两次抠像入场换出现方式或换主体类型（人 → 物 → 窗），不要连续三次同一种。
- 出现那一下卡起音 / 半拍，整幅切换卡下一拍；有配乐时「matte_preroll」默认就这样排。
- 逐元素拼装（09.island hopping）可以整段用：每个剪切点都用 targets 拼两三个元素，第一个 flashIn:1。

## D. 频闪、对位快切、人物显隐
- 3 帧闪切循环（38.Coachella 夜场）：「make_strobe_loop」clipIds: 那几个镜头，framesPer:3，rounds:2（默认每遍同一截，参考片口径）；想越闪越快给 pattern:[6,4,3,2]；接着往后播 motion:"advance"。
- 物体锁定快切（NYC x drizzy 行人灯）：先「make_strobe_loop」sources 给 6 段街景、pattern:[3,6,9] 这类长短交替，再把返回的「片段」交给「align_match_cut」method:"query"，query:"行人信号灯"；不准的那一段单独给 targets 的 box 重做。
- 形状匹配快切（光圈 → 钟面 → 拉花 → 镜头）：「align_match_cut」query:"画面里最大的圆形物体"，reference:"center"；参考片这种片子每段只停 3–6 帧，对齐后不用再加动画。
- 人脸对位快切（不同镜头里同一个人 / 不同人脸叠在同一处）：「align_match_cut」method:"face"。
- 多人 ↔ 单人按拍交替（Fragments of a memory）：「make_person_vanish」keep:[{face:0}]（留下最大那张脸的人，其余去掉），pattern:"alternate"，every:"beat"；先 dryRun 看认出了几张脸、谁去谁留。消失的人位置上再弹他的小照片卡：在那几段上「add_sticker」或卡片类效果。
- 鬼影（人半透明地留在原地）：「make_person_vanish」opacity:0.5。人一个个消失：按拍分成首尾相接、不重叠的几段，每段一次「make_person_vanish」（startSec / endSec 只给这一段），remove 比上一段多一个人；同一段时间不要叠两次（后做的那次会被先做的那层盖住）。
- 对齐和频闪是两个原子：先排节奏、再对位；已有的一串硬切也能直接对齐。人物显隐之后还能接「matte_layer」把留下的人抠出来闪白。

## E. 调出参考片的颜色和字
- 统一调色：「auto_grade」，再按参考片口径微调（暖橙青 / 冷调去饱和压黑 / 高饱和）。2.39 遮幅用 letterbox 类效果。
- 地名大字字里填视频、歌词逐词：文字遮罩类效果（「list_packaging」kind:"effect" 查 textmask）或「make_lyric_motion」；人压字用「apply_visual_edit」的 text_behind（口播）或「matte_layer」后叠 fx-matte-text mode:"behind"。`
}

/**
 * 30 条参考片里出现过的全部遮罩 / 效果 / 抠像手法 → 软件里现成的做法（工具 / 效果 / 转场 id）。
 * 挂在多个技能下面（包装、卡点、网感、画面设计、切镜语法、几种遮罩卡点），哪个技能用到哪类手法就取这一份。
 */
export const MASK_CATALOG_REF: AgentSkillRef = {
  name: 'mask-catalog',
  title: '遮罩 / 效果 / 抠像手法总表：30 条参考片里每种手法用哪个工具、效果、转场做（要做某种遮罩、闪、字、换景时先查）',
  body: `# 遮罩 / 效果 / 抠像手法总表（参考片 30 条逐帧拆出来的，每条带现成做法）

效果 id 的参数先「describe_effect」查；转场只有 amount 一个参数，形状和方向写在 id 里，时长由剪切点上的转场长度决定。
「几号片」是参考片编号，细节见 koubo-matte-preroll 的引用 matte-refs。

## 一、抠出主体再做文章
| 手法 | 参考片 | 做法 |
|---|---|---|
| 抠像入场（下一段的人 / 车 / 物件剪切前先站进画面） | 37.big sur、17.christmas、23.recognize | 「matte_preroll」 |
| 离场白影（切走后上一段的主体留一帧白剪影） | CINEMATIC TRAVEL TEMPLATE | 「matte_preroll」side:"out" |
| 画面里某个东西卡点爆白 / 发光 | 49.had to use the song | 「matte_layer」flashAtSec + glow |
| 行人闪一帧白 | CINEMATIC TRAVEL TEMPLATE 3.33 秒 | 「matte_layer」flashAtSec，flashFrames:1 |
| 主体先变白、再整屏白 | NYC x drizzy 10.89 秒 | 「matte_layer」只取剪切点前 2 帧 + fill:"#FFFFFF"，剪切点挂 tr-flash-white 或 tr-film-burn |
| 纯色剪影 / 剪影换色 | Moments that shaped me | 「matte_layer」fill；换色就在抠好的层上分段加 fx-silhouette-flash（mode:"hold"，每段一个 color） |
| 剪影当窗口（人形里换素材，背景不动） | Moments that shaped me、39.does any spot 13.14 秒 | 「matte_fill」fills + everyFrames:3 |
| 双重曝光（半透明人形里透出风景） | 44.take me | 「matte_fill」opacity:0.5 左右，fills 给风景 |
| 人物锁定、背后按拍换景 | 18.chicago、22.top 5 cities、34.big sur | 「matte_lock_swap」every:"beat"（快的给秒数 0.125 ≈ 3 帧） |
| 建筑不动、天空每拍换 | 23.recognize 2.0 秒、55.tokyo tower | 「matte_lock_swap」subject:"object"，points 点在建筑 / 地面上（留下的是建筑，天空那块被换）；纯净蓝天也可以试 fx-chroma 键控 |
| 克隆阵列（一份份加上去再收回来） | 53.paragliders | 「matte_layer」clones:4–10，cloneLayout row / stair / ring / scatter，cloneStepSec 给半拍 |
| 主体压在几何窗 / 竖条 / 分屏前 | 06.Newport、55.tokyo tower、37.big sur 开头 | 先做窗口换景（「make_shape_mask_beats」/「make_pip_window_beats」/ 分屏效果），再对主体那段「matte_layer」（抠好的层自动插在这些效果轨上方） |
| 出框（头部高出扁条窗 / 相框） | 39.does any spot 11.51 秒 | 「matte_layer」先把人抠出来（抠好的层在原画面效果轨上方），再给**原画面**「add_effect」fx-letterbox（ratio 2.8 扁条）—— 遮幅只压原画面、人物层在遮幅上面；要背景还按拍换就用「matte_lock_swap」，fx-letterbox 加在背景轨那一串上。口播里的相框出框用 fx-popout-frame |
| 人压字 | 18.chicago、CINEMATIC TRAVEL TEMPLATE | 口播用「apply_visual_edit」text_behind；其它画面「matte_layer」后在抠好的层上加 fx-matte-text mode:"behind"，或 fx-sy-behind / fx-wg-bigtype mode:"behind" |
| 剪影里一拍一词大字 | 44.take me | 「matte_fill」之后在原画面上叠 fx-matte-text 或文字遮罩效果，字放在剪影中间 |
| 人物显隐（多人 ↔ 单人按拍交替 / 某个人消失 / 半透明鬼影） | Fragments of a memory | 「make_person_vanish」keep 或 remove 指人，pattern:"alternate" + every:"beat"；空景自己算（不需要空景素材，有就给 plateAssetId）；opacity:0.5 是鬼影。机位要固定，人要 SAM 2.1 逐个跟踪 |

## 二、几何遮罩、预显、转场
| 手法 | 参考片 | 做法 |
|---|---|---|
| 单个剪切点：下一段先在矩形 / 圆 / 胶囊竖条窗里露出来 | 02.disneyland、38.Coachella、CINEMATIC TRAVEL TEMPLATE | 「matte_preroll」subject:"window"，shape + box；几个窗逐个弹出用 targets |
| 整段：几何块一块块闪白揭开 | #cine Joker、06.Newport 网格 | 「make_shape_mask_beats」（patterns：inset-v / blinds-h / mosaic / checker / iris / windows…） |
| 整段：小窗弹出、套娃、横带展开 | 38.Coachella、57.japan | 「make_pip_window_beats」（pop / tele / expand / row） |
| 整段：方窗片头、格子拼图、文字蒙版 | 03.davinci | 「make_mask_cut_opener」 |
| 方块马赛克逐块显现 | 07.fireworks、57.japan 开头 | 转场 tr-random-sq / tr-mosaic-blocks / tr-pixel-wipe；整段画面逐块冒出来用效果 fx-pixelin |
| 百叶横条揭开 | 02.disneyland 3.33 秒 | tr-blinds / tr-venetian-h；条数可调的用效果 fx-motionblinds（amount = 叶片数） |
| 梳齿竖条 | 04.august recap 开场 | tr-comb-v / tr-comb-h；效果 fx-colwipe |
| 网格逐格换画面 | 06.Newport 5.88 秒、CINEMATIC TRAVEL TEMPLATE 12.93 秒 | fx-split-beat-layer-flash（count 格子数、order 顺序）、fx-split-9 / fx-split-6 / fx-split-rand-pop |
| 横带展开 / 遮幅收成一线 | #cine 6.88 秒、37.big sur 2.5 秒 | 展开：tr-slot / tr-barn-v / fx-splitwipe；收成一线：tr-squeeze-v 或 tr-barn-v 接 tr-fade-black |
| 圆形光圈展开 | #cine 15.14 秒、02.disneyland 4.67 秒 | tr-iris / fx-iris / fx-split-circle-open |
| 斜切分屏 / 斜向擦除 / 玻璃碎裂 | #cine 7.13 秒、03.davinci 4.12 秒 | fx-split-slash / fx-split-tilt3 / tr-slash-wipe / tr-shatter / tr-fracture |
| 对半拼接（一张脸两个镜头各一半） | #cine 0 秒 / 8.26 秒 | fx-split-2h，两段的脸用 fx-transform 对齐 |
| 设备屏幕里放下一段，再放大到全屏 | 38.Coachella、24.sf goldengate 1.38 秒、23.recognize 后视镜 | fx-track-screen（video 素材位 + 「track_effect」跟住屏幕四角），切换处 tr-match-zoom / tr-zoom-in |
| 招牌 / 路牌上的字换成歌词 | 52.bay area 3.5 秒 | fx-planar-track 或 fx-track-screen 贴一张写好字的图，「track_effect」region 给牌子四角 |
| 物体锁定快切 / 形状匹配快切 / 人脸对位 | NYC x drizzy（行人灯、圆形） | 「align_match_cut」method:"query"（query:"行人信号灯"）/ "face" / "prompts"（每段给 points / box），自动算每段的缩放 + 位移写进 fx-transform；快切节奏先用「make_strobe_loop」排；书页同词快切片头用「make_match_cut_intro」 |

## 三、字
| 手法 | 参考片 | 做法 |
|---|---|---|
| 字里填视频（镂空大字） | 02.disneyland、22.top 5 cities、34.big sur、52.bay area | fx-tm-knockout-black / fx-tm-knockout-white、fx-text-mask；剪切点上用 tr-text-mask |
| 乱码解码成地名 | 37.big sur 4.0 秒 | 动效「乱码解密」（「list_packaging」kind:"motion" query:"乱码" 拿 id） |
| 打字 + 下划线光标 | CINEMATIC TRAVEL TEMPLATE | 动效「打字机逐字」+ 贴纸「终端光标」 |
| 逐词歌词（小号衬线 / 大号粗体） | 17.christmas、39.does any spot、44.take me | 「make_lyric_motion」，或「make_kinetic_scene」style:"flash"、purpose:"lyrics"；动效「逐词弹出」 |
| 城市名字内填视频、亮度脉动 | 22.top 5 cities | 镂空字效果 + fx-flicker（深度小一点） |

## 四、闪、光、节奏
| 手法 | 做法 |
|---|---|
| 过曝白闪 | tr-flash-white / tr-flash-double；效果 fx-flashwhite、fx-beatflash |
| 反相一帧 | tr-invert-cut；或 1 帧长的一段挂 fx-invert |
| 漏光 / 胶片烧灼 | tr-light-leak / tr-film-burn；效果 fx-lightleak、fx-filmburn |
| 运动模糊甩切 / 虚焦过渡 | tr-blur-whip / tr-whip-left 等；tr-rack-focus |
| 3 帧闪切循环（几段画面轮着闪、整串再重复） | 「make_strobe_loop」framesPer:3，rounds:2（每遍同一截）；长短交替 pattern:[3,6,9]；只换背景的话「matte_lock_swap」every:0.125 |
| 黑场 0.5 秒蓄力再进鼓点 | 剪切点放 0.5 秒黑场（tr-fade-black 或留空），鼓点那一帧硬切进来 |
| 节奏口径 | 剪切卡起音 ±50 毫秒（不只卡重拍）；镜头 0.3–1.0 秒；频闪 3 帧一换；抠像入场提前一拍出现、下一拍整幅切 |

## 五、卡片、拼贴
| 手法 | 做法 |
|---|---|
| 照片卡逐张飞入堆叠 / 从一点放大弹出 / 爆发式铺开 | fx-wg-noteburst、fx-wg-cardsfan、fx-split-polaroid、fx-split-cascade；剪切点上 tr-cards-cascade |
| 小窗卡片逐拍弹出 | 「make_pip_window_beats」pop |

## 六、色
| 手法 | 做法 |
|---|---|
| 整片统一 | 「auto_grade」，再按口径微调：暖橙青（04.august recap、37.big sur）/ 冷调去饱和压黑（03.davinci、NYC x drizzy）/ 高饱和（09.island hopping） |
| 局部留色、外面黑白 | 「make_color_split_beats」（只收图片） |
| 同构图每拍换一种色调 | 「split_clip」按拍切开，每段「add_color」或 fx-hue / fx-tint 给不同色调（55.tokyo tower 是真实的不同时段素材，有就直接按拍硬切） |
| 分块调色（同一画面几块不同色调） | 「make_color_split_beats」的遮罩 + 不同组；或 fx-mask 分块各挂一层调色 |
| 2.39 遮幅 / 4:3 颗粒 | fx-letterbox（ratio 2.35）；「set_project_format」改 4:3 + fx-grain |`
}

export const MATTE_PREROLL_SKILL: Omit<AgentSkill, 'source'> = {
  id: 'skill-koubo-matte-preroll',
  slug: 'koubo-matte-preroll',
  name: '抠像入场：前一段还没结束，后一段里的人 / 车 / 物件已经被抠出来先站进画面，到剪切点再整幅切过去',
  description:
    '混剪 / Vlog 的剪切点上，下一段的主体先抠出来叠在上一段上，到剪切点整幅切过去；也管剪影闪白、人物锁定换背景、分身阵列、频闪、对位快切、人物显隐。' +
    '用户说「抠像入场 / 抠像转场 / 剪影闪白 / 人物锁定换背景 / 分身阵列 / 频闪 / 人物消失」或给了这类参考片时用它。',
  scenarios: [
    '抠像入场',
    '抠像转场',
    '抠像预显',
    '提前出现',
    '预显',
    '元素先进来',
    '主体先出现',
    '人先站进来',
    '车先开进来',
    '物体先出现',
    '逐个出现',
    '逐元素拼装',
    '抠像卡点',
    '剪影闪白',
    '白剪影',
    '离场残影',
    '人物锁定换背景',
    '人不动背景换',
    '天空替换',
    '人形窗口',
    '剪影里换画面',
    '双重曝光',
    '克隆阵列',
    '分身阵列',
    '出框',
    '贴纸描边',
    '频闪循环',
    '3帧闪切',
    '闪切循环',
    '物体对齐',
    '对位快切',
    '形状匹配快切',
    '物体锁定快切',
    '人物显隐',
    '人物消失',
    '多人单人交替',
    '去掉路人',
    '鬼影',
    'matte transition',
    'cutout transition',
    'object pre-roll',
    'subject reveal'
  ],
  tools: [
    'matte_preroll',
    'matte_layer',
    'matte_lock_swap',
    'matte_fill',
    'make_strobe_loop',
    'align_match_cut',
    'make_person_vanish',
    'read_timeline',
    'capture_preview',
    'extract_clip_frames',
    'inspect_assets',
    'check_environment',
    'install_model',
    'add_effect',
    'set_packaging_params',
    'track_effect',
    'add_transition',
    'make_shape_mask_beats',
    'make_pip_window_beats',
    'auto_grade',
    'update_plan'
  ],
  checkpoints: [
    '哪几个剪切点做抠像入场、每个抠谁（人 / 哪个物件 / 几何窗）、用哪种出现方式，先列给用户看（用户说全交给你就按正文的组合规则自己挑，做完再汇报）',
    '人像抠像按 AI 剪辑设置，默认自定义抠像（SAM 2.1），也支持 MODNet / BiRefNet，物体抠像和人物显隐（逐个跟踪要去掉的人）要智能抠像模型（SAM 2.1，约 190 MB）：没装先说清楚要下多大，等用户同意',
    '每做完一个剪切点按返回的「抓帧」capture_preview：提前出现的主体和切过去那一帧位置是不是一模一样、边缘干不干净、出现是不是卡在拍上'
  ],
  refs: [MATTE_REFS, MATTE_RECIPES, MASK_CATALOG_REF],
  body: `# 抠像入场

## 一览
混剪 / Vlog 的剪切点上，下一段里的人 / 车 / 物件 / 山脊先被抠出来叠在上一段上（位置和下一段一致，提前约一拍），到剪切点整幅切过去主体不跳；也管离场白影、元素卡点闪白、人物锁定换背景、剪影里换画面、克隆阵列、几何窗预显、3 帧频闪循环、跨镜头物体对位快切、人物显隐（多人 ↔ 单人按拍交替）。用户说「抠像入场 / 抠像转场 / 提前出现 / 剪影闪白 / 人物锁定换背景 / 人形窗口 / 分身阵列 / 频闪 / 对位快切 / 人物消失」或给了这类参考片时用它。

> 上一段是海滩上一个女生在走。还差半秒才切，下一段里那个戴帽子的男生已经出现在画面右前方 —— 不是淡进来的，是一帧就站在那，大小、位置都是他在下一段里的样子，他甚至在动。鼓点一响整幅画面切过去，他一动没动，只是背后的海滩换成了大海。

这是技能不是模板：下面是从 30 条参考片逐帧拆出来的**原子**和**组合语法**。每个剪切点挑哪个原子、什么顺序、什么参数，按素材和节奏判断，不要整片套同一种。

## 参考片拆出来的规律（逐帧量过，细节取引用 matte-refs）
- **位置不跳**：提前出现的主体就是下一段（B）里的主体，位置、大小和 B 第一帧一模一样；切过去那一下观众只觉得「背景换了」。所以要抠的是 B 的画面，不是另找素材。
- **主体是活的**：人、车在提前出现时就在动（B 提前开始播、只露主体），不是定格。B 的素材前面要有余量。
- **提前量**：3–20 帧，最常见一拍（约 0.5 秒，24 fps 下 12 帧）；车、地铁这种驶入的短（3–5 帧），几个物件累加的长（20 帧左右，半拍一个）。
- **卡点**：出现那一下落在起音 / 半拍上，整幅切换落在下一拍。参考片的剪切 50%–100% 都卡在起音 ±50 毫秒，强拍反而不多。
- **出现方式**（一个剪切点挑一种）：硬出现（最常见）/ 先纯白剪影 1–2 帧再变实景 / 从底边只探出一截、卡拍一下跳到位 / 按子拍分 3–4 档往上升 / 顺着运动方向从画边驶入 / 几何窗（矩形、圆、竖条）里先露出一块。
- **外观**：原样（大多数）/ 白色贴纸描边（细 3px 或粗 10px，B 里没有白边，切过去就没了）/ 纯白剪影。
- **主体类型**：人（人像抠像）、车 / 杯子 / 手办 / 招牌 / 红绿灯 / 山脊 / 建筑（物体抠像，SAM）、天空 / 一块区域（几何窗）。主体要在 B 第一帧完整入画、和背景分得开。
- **落在 A 的哪里**：主体落下的位置在 A 里最好是天空、地面、墙这类空处，不要正好压住 A 的主角。
- **离场对称**：A 的主体切走之后，在 B 上留 1 帧纯白剪影（离场残影）；或者先变白剪影、再整屏白场。

## 原子工具
- 「matte_preroll」**抠像入场 / 离场残影**：一个剪切点做一次。atSec（剪切点秒数）或 clipId（B）定位；subject:"person" / "object"（points / box / face）/ "window"（box + shape）；enter、from、enterSec、peek、steps、flashIn、stroke、fill；多个元素用 targets；side:"out" 是离场残影。有配乐时提前量自动一拍、出现落在拍点。返回抠好的层和抓帧时间点。
- 「matte_layer」**抠出一层**（原地三明治）：同一段画面复制到上层只留主体，原画面不动。顺手能做：flashAtSec 卡点闪白、fill 纯色剪影、stroke 白描边、glow 发光、enter 入场动画、clones 克隆阵列（一份份加上去再收回来，row / stair / ring / scatter）。之后还能在这一层上叠 fx-matte-text（字在主体后）。
- 「matte_lock_swap」**人物锁定换背景**：人不动，背后按拍换景（backgrounds + every:"beat" / "half" / switchSec）；subject:"object" 点在建筑上就是天空每拍换。
- 「matte_fill」**剪影当窗口**：人形（或物体）轮廓里每 3 帧换一段别的素材，轮廓外原画面不动；opacity 0.5 左右是双重曝光。
- 「make_strobe_loop」**频闪循环**：几段画面每段 N 帧轮着切（framesPer 默认 3，pattern 给长短交替），整串重复 rounds 遍；新开一条画面轨盖在上面，原画面不动；返回每一小段的片段 id。
- 「align_match_cut」**跨镜头物体对齐**：一串镜头里的同一类东西（人脸 / 按名字找的物体 / 给的点或框）挪到同一位置、同样大小，自动写 fx-transform；默认不露黑边，对不准的段报偏差像素。和频闪循环是两个原子：先排节奏、再对位。
- 「make_person_vanish」**人物显隐**：指定的人消失、背景照常在动；整段消失或按拍多人 ↔ 单人交替，opacity:0.5 是鬼影。空景自己算（前后多看几秒取中位数，一直挡着的地方 SD 补），要机位固定。
- 画面效果也能单独用：fx-matte-enter（抠像入场动画）、fx-silhouette-flash（剪影闪色）、fx-matte-clones（克隆阵列）加在任何有透明区的层上（抠像产物、透明贴纸），「set_packaging_params」改参数。
- 参考片里其它所有遮罩 / 闪 / 字 / 色手法用什么做：取引用 mask-catalog（总表，每条带工具或效果 id）。

## 流程
1. 「read_timeline」看剪切点（主画面轨上每段的起点）和配乐。没有配乐也能做，提前量按 0.5 秒。
2. 挑剪切点：每个候选剪切点「capture_preview」抓两帧 —— 剪切点那一帧（B 的第一帧，看主体是谁、在哪）和剪切点前半秒（A 的那块地方空不空）。B 里没有清楚主体的剪切点不做，或者改用几何窗（subject:"window"）。
3. 定每个剪切点的写法（组合语法见下，具体写法取引用 matte-recipes），「update_plan」列出来；停下来给用户看（检查点 1）。
4. 模型：人像要抠像模型（没装 → 「install_model」provider:"matting" modelId:"modnet-preview"，约 25 MB，成片可用 birefnet-portrait-fp16）；物体要智能抠像模型（SAM 2.1，约 190 MB，在效果「自定义抠像」的面板里下载）。先说清楚大小，等用户同意。
5. 逐个剪切点「matte_preroll」：拿不准先 dryRun:true 看提前几帧、同步方式（活的 / 缩短 / 时间错位）。物体的 points / box 用 B 第一帧上的位置（素材画面 0–1；B 整幅铺满、没大幅裁切时就是抓帧图上的位置）。
6. 每做完一个按返回的「抓帧」capture_preview（检查点 3）：
   - 主体在剪切点前后两帧位置不一样 → B 上有变换没对上：看返回的「说明」，或者把 B 的变换调成静态再重做。
   - 人像漏背景 / 发丝糊 → 撤销后改用 BiRefNet 重做（成片档）；物体多抠少抠 → 撤销后加 bgPoints / 改 points / 改 box 重做。
   - 出现不在拍上 → 改 leadSec 或 leadFrames 重做。
7. 剪切点之后要接人物锁定换背景、元素闪白、离场残影的，按组合语法接着调。
8. 整片收尾：统一调色（「auto_grade」）；节奏密的混剪用「check_cut_rhythm」看一眼刀数。

## 组合语法（同一个原子换顺序就是另一种片子）
- 一个剪切点 = [谁先进来：人 / 物 / 几个物件 / 一块区域] + [怎么进来：硬出现 / 白剪影先行 / 探出跳到位 / 分档上升 / 驶入 / 窗里露出] + [长什么样：原样 / 白描边 / 纯色剪影] + [怎么切过去：硬切（默认）/ 白闪（给 B 开头叠一层整屏 fx-silhouette-flash，mode:"start"，frames:2；不要在这个剪切点挂转场）]。
- 剪切点之后可以接：人物锁定换背景 → 主体变白剪影退场；或元素卡点闪白；或离场残影接到下一段。
- 密度：一段 10 秒里 2–5 次，最密也只有一半剪切点用；之间夹普通硬切或几何块遮罩。
- 相邻两次换出现方式或换主体类型，不要连续三次同一种；全片的描边粗细、剪影颜色统一。
- 慢歌（一拍超过 0.75 秒）提前半拍；快歌（一拍不到 0.3 秒）提前两拍。驶入、白剪影先行的提前量可以短到 3–5 帧。

## 怎么配

| 想要的感觉 | 参数 |
|---|---|
| 37.big sur 那种：人一帧站进来，切过去不跳 | 「matte_preroll」atSec，默认 |
| 白剪影先闪一下再变实景 | flashIn:1 |
| 从下面冒出来、卡拍跳到位，贴纸白边 | enter:"peek"，from:"bottom"，stroke:10 |
| 分几档往上升 | enter:"steps"，steps:3，stroke:3 |
| 地铁 / 车先开进来 | subject:"object"，points 点车头，enter:"slide"，from 车来的方向，leadSec:0.18 |
| 几个物件一个个摆上来 | targets:[{points:…},{points:…},{points:…}] |
| 下一段先在一个窗里露出来 | subject:"window"，shape:"rect" / "circle" / "capsule"，box:[…] |
| 上一段的人切走后留一帧白影 | side:"out" |
| 人不动、背景按拍换 | 「matte_lock_swap」backgrounds:[…]，every:"beat"（快一点 "half"） |
| 画面里某个东西在鼓点上爆白 | 「matte_layer」points:…，flashAtSec:[…]，glow:24 |
| 人形里每 3 帧换一段素材 | 「matte_fill」fills:[…]，everyFrames:3 |
| 半透明人形里透出风景（双重曝光） | 「matte_fill」opacity:0.5 |
| 主体复制成一排 / 梯队 / 环形，按拍加减 | 「matte_layer」clones:6，cloneLayout:"row" / "stair" / "ring" |
| 几个镜头每个 3 帧闪、再原样来一轮 | 「make_strobe_loop」clipIds:[…]，framesPer:3，rounds:2 |
| 6 个街景里行人灯一直在同一处 | 「make_strobe_loop」→「align_match_cut」clipIds: 返回的片段，query:"行人信号灯" |
| 一串圆形物体对位快切 | 「align_match_cut」query:"画面里最大的圆形物体"，reference:"center" |
| 一群人卡一拍只剩一个、再一拍全回来 | 「make_person_vanish」keep:[{face:0}]，pattern:"alternate"，every:"beat" |
| 某个路人消失 / 半透明鬼影 | 「make_person_vanish」remove:[{points:[[x,y]]}]；鬼影 opacity:0.5 |
| 方块 / 百叶 / 梳齿 / 圆形光圈 / 斜切 / 碎裂 / 反相 / 烧灼 / 漏光这些转场和遮罩 | 查引用 mask-catalog |

## 别做坏的地方
- 不要拿别的素材当「提前出现的主体」：位置对不上，切过去会跳。主体一定取自 B 本身。
- 不要给提前出现的主体加淡入淡出、缓慢缩放这类慢动画：参考片几乎全是硬出现，慢动画会把卡点拖软。要动就用探出 / 分档 / 驶入这几种「卡拍一下到位」的。
- B 是从素材第 0 帧开始用的，前面没有余量：人像会自动缩短提前量；想要满一拍就先把 B 的入点往后挪几帧（「trim_clip」或换一段入点）再做。物体会改成时间错位（静物看不出来）。
- 抠好的层是透明视频 / 带抠像效果的复制品，叠在原画面上面，不要删下面的原画面，也不要把它们并到一条轨上。
- 一个剪切点只做一次：重做先撤销，不然两层主体叠在一起会有重影。
- 剪切点上已经挂着转场的，先删转场再做（转场的过渡帧会和提前出现的主体打架）。
- 人物显隐只挑机位固定的镜头（三脚架、稳定器定住）：镜头一动，静止的空景就和周围错位，工具会提醒；人一直站着不动时空景的那块是补出来的，抓帧看糊不糊。影子、倒影不会跟着消失。
- 对齐之后别再给这几段加推近、晃动这类会动的效果（对齐只按静态变换算）；要动就整串一起加在上面。`
}
