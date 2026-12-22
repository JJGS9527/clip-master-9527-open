/**
 * 内置技能「几何块遮罩卡点」（koubo-shape-mask-beats）：一组视频 / 图片 + 一首歌，下一段画面用一组几何块
 * 「淡白 → 纯白 → 露出画面」一块块揭开，块外面是更早的画面；中间穿插人物剪影（AI 抠像）。
 *
 * 画面是预览引擎的 fx-split-panel-beat（packages/preview-engine/src/splitPanelBeat.ts）；排拍点、抠像、落时间线由
 * make_shape_mask_beats 做（见 panelBeatTools.ts）。参考片逐帧拆解在 tmp-audit/beat-refs/B。
 *
 * 正文里不要写反引号（整份是模板字符串），工具名用「」括起来。
 */
import type { AgentSkill } from './agentSkills'

export const PANEL_BEAT_SKILL: Omit<AgentSkill, 'source'> = {
  id: 'skill-koubo-shape-mask-beats',
  slug: 'koubo-shape-mask-beats',
  name: '几何块遮罩卡点：下一段画面一块块闪白揭开，一拍换一段',
  description:
    '一组视频 / 图片 + 音乐的混剪：每拍下一段画面用一组几何块（窗格、百叶、棋盘、圆环、碎片…）闪白揭开，中间穿插人物剪影换背景。' +
    '用户说「遮罩卡点 / 几何遮罩 / 闪白卡点 / 块状转场 / 人物剪影卡点」或给了这种参考片时用它；局部留色是 koubo-color-split-beats。',
  scenarios: [
    '遮罩卡点',
    '几何遮罩',
    '几何块',
    '闪白卡点',
    '白闪卡点',
    '分块换镜',
    '块状转场',
    '方块揭开',
    '竖条揭开',
    '三角揭开',
    '人物剪影卡点',
    '剪影闪白',
    '混剪卡点',
    '卡点混剪',
    '动漫混剪',
    '踩点混剪',
    'mask transition',
    'shape reveal'
  ],
  tools: ['make_shape_mask_beats', 'matte_preroll', 'matte_lock_swap', 'list_assets', 'import_media', 'capture_preview', 'read_timeline', 'set_packaging_params', 'install_model', 'update_plan'],
  checkpoints: [
    '用哪些素材（文件夹 / 全部 / 点名、出场顺序）、配哪首歌、一共几段、节奏（默认一拍一段）、要不要人物剪影，先跟用户说清楚',
    '落地后按返回的抓帧时间点 capture_preview：块是不是一块块闪出来、中间框 / 菱形外面是不是更早的画面、人物剪影是不是人的轮廓、换背景时人是不是站在最前面'
  ],
  body: `# 几何块遮罩卡点

## 一览
一组视频 / 图片 + 音乐做混剪：第一段整屏出来，之后每一拍下一段画面用一组几何块（四扇窗、圆里四块、百叶窗、棋盘格、圆环、回字框、箭头条、碎片、菱形三角…）揭开，每块先淡白、再纯白、然后露出画面，块外面是更早的画面在播，同一时间常有三段画面在场；中间穿插人物剪影（人按自己的轮廓闪出来，下一段从人后面换背景）。视频和图片都行。用户说「遮罩卡点 / 几何遮罩 / 闪白卡点 / 块状转场 / 分块换镜 / 方块揭开 / 人物剪影卡点 / 混剪卡点」，或者给了这种参考片时用它。（图里几处留原色、外面黑白的「色彩分割遮罩卡点」是另一个技能 koubo-color-split-beats）

> 一段画面在播，拍点一到，画面中间一块矩形里先闪出一条竖条（蒙着一层淡白，接着纯白一下，再露出下一段画面），四分之一拍后第二条、第三条、第四条依次闪出来，四周一圈还是上一段；下一拍，下下段画面用菱形的四个三角闪出来，四个角还留着更早的画面；再下一拍四条横带整屏盖满；然后下一段里的人按自己的轮廓白闪一下站到最前面，背景从人后面一块块换掉……
## 参考片拆出来的规律（Coco 混剪，117.5 BPM，前 5 秒逐帧量过：每块最后一帧纯白，白色区域就是块的准确形状）
- 每块占 1/4 拍（4 帧）：前两帧新画面上蒙约三成的白，第三帧六成，第四帧纯白，下一帧白撤掉、露出画面。所有块都踩在 1/4 拍的网格上。
- 一组块不一定盖满整屏，块外面是更早的画面（视频都在播，不定格），同一时间常有三段画面在场：
  - 第一组：画面中间一块矩形（四周各留一成多）里的 4 条竖条，从左到右；四周一圈还是上一段。
  - 第二组：内接菱形的 4 个三角（左上 → 右上 → 右下 → 左下）；菱形外的四个角还是更早的两段。
  - 第三组：4 条横带从上到下，整屏盖满。
  - 第四组：人物剪影。下一段里的人按自己的轮廓白闪一下（只占 1 块），背景还是上一段。
  - 第五组：对角线切开的 4 个三角从人后面换掉背景，人一直站在最前面。
  - 第六、七组：菱形 4 个三角 + 菱形外 4 个角，两组合起来把人也盖住。
- 前两秒是普通的整段画面，这个效果从歌的重拍那里进。
## 流程
1. 「list_assets」看素材：视频 / 图片在哪个文件夹、有没有歌。没有就「import_media」导入。
2. 「make_shape_mask_beats」一次做完：clips:[{asset:"素材 id", inSec: 视频从第几秒用}, …]（顺序就是出场顺序），或 folder:"文件夹名"，都不给 = 素材库里全部视频和图片。
   - 拍点从歌里测（也可以 bpm 指定）；入点对在声音开始后的第一个强拍，第一段整屏和第一拍一起出来（introBeats 默认 1 拍）。
   - 节奏：默认一拍一段（参考片口径），一块 1/4 拍；拍子太快（一拍不到 0.33 秒）自动两拍一段。想慢一点：beatsPerShot:2（一块 1/2 拍），或 holdBeats:1（揭完停一拍再接下一段）。
   - 段数：默认一个素材一段。素材少、想做长一点：shots 指定段数，素材轮着用，同一条视频每次取后面一截。视频入点不指定时自动挑（一条只用一次取三成处，用几次就在整条里错开取）。
   - 块的样子看 look。默认 rich「丰富」：骨架和参考片一样（先两组不盖满的、几段画面同时在场 → 一组整屏 → 人物剪影 → 一组整屏从人后面换背景 → 两组互补的把人盖住），块换成更多花样：windows 四扇窗 → circle-q 圆里四块 → blinds-h 百叶窗 → person → pinwheel 风车 → circle-q + circle-out 圆外四角 → checker 棋盘格 → chevron 箭头条 → iris 圆环 → inset-h 中间框横带 → frames 回字框 → person → … → shards 碎片 → zigzag 三角排 → cross 十字 → mosaic 马赛克 → diag-bands 斜带 → strips-mid / bands-mid 从中间往两边 → clock8 时钟扫一圈 → …。look:"ref" 是参考片原样（inset-v 中间框竖条 → diamond-q 菱形三角 → bands-h 横带 → person → diag-x 对角三角 → diamond-q → corners → slant → fan → …）；look:"random" 骨架不变、整屏的那几组每次随机挑（用户说「换一批 / 再来一版不一样的」时用）。
   - patterns 改轮换顺序（给了就不看 look）；某段单独指定就在 clips 里给那段 pattern（加 :x 左右翻、:y 上下翻、:r 倒序，如 iris:r 圆环从外往里收、frames:r 回字框从中间往外）。第一段总是整屏，最后一段总是整屏的一组收尾。
   - 自己排 patterns 时：不盖满的（inset-v / inset-h / diamond-q / corners / circle-q / circle-out / windows）后面要跟能把它盖住的，人物位后面那组要整屏，再接一对互补的（circle-q → circle-out、diamond-q → corners）把人盖住。
   - 人物剪影：轮到人物位的那段，画面里有够大的人脸（脸宽占画面一成左右）才做，用本机 AI 抠像抠出这段在场的那一截（MODNet，CPU 上一段十几秒），最多 persons 段（默认 2，persons:0 不要）。没人、人太小的换成竖条；抠像失败的换成整屏一块闪白，节奏不变。图片素材的人物剪影要 BiRefNet Portrait 模型。
   - 本机没装抠像模型时工具会提醒：用户想要人物剪影，就先说一声再「install_model」provider:"matting" modelId:"modnet-preview"（约 25 MB），装好重做。
   - 视频原声默认静音（混剪只听配乐），keepAudio:true 保留。配乐裁到片尾淡出，每段开始的拍点写成配乐上的标记。
   - 竖屏素材放横屏默认铺满（裁上下），fit:"contain" 完整显示留边。
   - 拿不准先 dryRun:true：看每段用哪个素材、哪组块、几秒、哪几段做人物剪影（不改工程、不抠像）。
3. 「capture_preview」按返回的「抓帧」时间点看：块是不是淡白 → 纯白 → 露出画面、中间框 / 菱形外面是不是更早的画面、人物剪影是不是人的轮廓、换背景时人是不是站在最前面、人脸 / 主体有没有被裁掉。
4. 要改：再调「make_shape_mask_beats」（整段重做，旧的先删掉，一步撤销；抠过的同一截不会重抠）；只改闪白强度 / 闪光颜色 / 适配也可以「set_packaging_params」改那条遮罩卡点效果（每段的块和时间是工具写的内部数据，别手改）。

## 怎么配

| 想要的感觉 | 参数 |
|---|---|
| 一拍一段、一块 1/4 拍、闪白、带人物剪影，块的花样多 | 默认（look:"rich"） |
| 和参考片一模一样的块 | look:"ref" |
| 再来一版不一样的 | look:"random" |
| 圆形、柔一点的 | patterns:["circle-q","circle-out","iris","iris:r","pinwheel"] |
| 硬朗、科技感 | patterns:["blinds-v","checker","mosaic","chevron","frames","cross"] |
| 抒情、慢歌 | beatsPerShot:2，holdBeats:1，flash:0.7 |
| 画面想多看一会儿 | holdBeats:2 |
| 只要整屏、规整的块 | patterns:["strips-v","bands-h","strips-v:x","bands-h:y"]，persons:0 |
| 不要人物剪影 / 素材里没人 | persons:0 |
| 闪白太刺眼 | flash:0.5 |
| 动漫 / 游戏混剪，素材少 | shots:16，素材轮着用 |

## 别做坏的地方

- 画面片段是工具按覆盖情况摆的：每段从第一块开始闪上轨、到后面的块把它整个盖住下轨，同时在场的几段各占一条画面轨（一般 3–4 条）。不要手动挪、不要并到一条轨上，不然对不上每段的块。
- 人物剪影那段是抠好的透明背景视频（素材库里叫「… 人物剪影」），不要换回原视频。
- 不要在这段上再叠转场：块本身就是转场，再叠会糊掉卡点。
- 不要给这几段另加分屏效果：一个时间只认一个分屏类效果。
- 台标 PNG、角标、画中画放在遮罩卡点效果条**上面**的轨道：照常叠在最上层。放在效果条下面的画面轨上会被收进遮罩卡点、不单独显示。
- 重要的人脸 / 字幕别放在画面最边上：块是从边上开始闪的，第一块只露出一窄条。

## 和抠像入场组合（技能 koubo-matte-preroll）
- 这里的「人物剪影」是下一段的人按轮廓白闪一下；抠像入场是同一个思路的单剪切点版本：「matte_preroll」flashIn:1（先白剪影一帧再变实景），
  物件、车、建筑也能做（subject:"object" + points）。两者别挨着用在同一拍上。
- 块揭完、整屏停住的那几拍之后的剪切点，适合换成抠像入场或人物锁定换背景（「matte_lock_swap」every:"beat"），让节奏从「块」换成「主体」。
- 另一批 30 条旅行混剪里的块对应哪个 pattern：随机方块逐块拼满（07.fireworks）→ mosaic；横百叶（02.disneyland）→ blinds-h；圆形光圈（#cine Joker）→ iris；
  3x2 网格逐格换（06.Newport）→ quads / checker；斜切平行四边形（03.davinci）→ slant / diag-bands。单个剪切点上只要一下的，用转场（引用 mask-catalog 第二节）。`
}
