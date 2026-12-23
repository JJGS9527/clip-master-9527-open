# 《下一帧交给你》素材来源

本页对应剪辑高手 9527 开源宣传片第 2 版和同版 30 秒预告。产品基于 [开源版 v0.1.3](https://github.com/JJGS9527/clip-master-9527-open/tree/v0.1.3)，片中时间均指 2 分 20 秒正片。

## 创作与声音

- 片头和落版从仓库里的[正式应用图标](https://github.com/JJGS9527/clip-master-9527-open/blob/v0.1.3/docs/media/icon.png)提取图形轮廓，在三维空间中计算壳体、斜面、金属反射和灯光。片中使用剪辑高手自己的标识。
- 本片使用剪辑高手的本地 TTS，音色为「清亮女声」，标识为 clear-female，使用 VoxCPM2 Q8_0 合成。正片采用 29 个录音段，30 秒预告从中选取 7 个。中文旁白和字幕为本次原创。片中受访者和试色人物未参与录音。
- 配乐《六帧》、钢琴四音、滑板轮声、落板、海浪和界面提示音由本次的合成器脚本生成，未使用素材片的原声或其他商业歌曲。
- 数字人沿用开源项目的[虚构成年女性肖像](https://github.com/JJGS9527/clip-master-9527-open/blob/v0.1.3/examples/presenter.png)，由 OpenAI 图像生成工具创作。美颜、彩妆、趣味变脸采用软件实际合成帧。01:39 起的实时口型另外用本片女声驱动并导出。
- 中文字体 [Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc) 与西文字体 [Inter](https://github.com/google/fonts/tree/main/ofl/inter) 来自 Google Fonts。字体文件的 SIL Open Font License 1.1 随本地工程保留。

## 实机演示与图形说明

| 时间 | 画面依据 |
| --- | --- |
| 00:05–00:25 | 采用原[Codex 实录](https://github.com/JJGS9527/clip-master-9527-open/blob/v0.1.3/docs/media/mcp/codex-demo.mp4)和该次工程的导出结果。410 与 416 为 30 fps 时间线上的字幕位置。帧拆解、轨道示意与倍率变化为本片动效。Codex 有实测，豆包电脑版、WorkBuddy 和 Claude Code 只列作[配置示例](https://github.com/JJGS9527/clip-master-9527-open/blob/v0.1.3/docs/mcp.md)。 |
| 00:25–00:52 | 时间线和曲线窗口来自开源版，冲浪推近、三轨拆解和文字清理过程另作动画演示。重说示例复用了本片「我想让它早一点」，没有把中文台词归给素材里的受访者。 |
| 00:52–01:04 | 真实 TTS 面板、旁白包络控制的彩色曲线、钢琴卷帘画面和本片所写的 E4、G4、A4、C5 四个音。 |
| 01:04–01:33 | 同一段试色采用「画面设计」8 个样片，随后是硬切卡点、等轴图解、室内设计和样片墙。38 个剪辑技能、640 条样片与 15 个工具技能为该版本的[清单数据](https://github.com/JJGS9527/clip-master-9527-open/blob/v0.1.3/docs/skills.md)。成片只选播其中一部分。 |
| 01:42–01:55 | AI 画布展示实机窗口，海岸到星空使用下表已有素材演示构思。生成需要另配模型或服务。帆船来自手绘工作区笔画回放，后续起伏与水波由本片原创线稿动画续接。3D 节点与摄像机取自软件录屏。 |
| 01:55–02:01 | 示波器、混音、导出界面和多轨预览来自开源版。片中导出窗口为功能示例，成片规格以实际媒体文件为准。 |
| 02:01–02:20 | 画面里出现的代码取自下列 3 个开源文件。片尾二维码只指向 [JJGS9527/clip-master-9527-open](https://github.com/JJGS9527/clip-master-9527-open)，无转跳服务。 |

## 外部实拍

从本机已下载、带原始作者记录的 Pexels 原片和开源版样片选取。以下包含实机界面内的风景片段、样片及缩略图引用的源视频。不同剪法包括变速、裁切、抠像、调色与图形合成。来源对应 [Pexels 许可页面](https://www.pexels.com/license/)，署名不表示素材作者或镜头中人物为产品背书。

| ID | 作者和原作 | 出现位置 |
| --- | --- | --- |
| 4625096 | Åke Wall · [Close Shot of a Person Riding Skateboard](https://www.pexels.com/video/close-shot-of-a-person-riding-skateboard-4625096/) | 00:05 滑板近景 |
| 5837931 | Dom Le Roy · [night sky timelapse](https://www.pexels.com/video/night-sky-timelapse-5837931/) | 01:59 软件预览素材 |
| 6255800 | Postcard Pictures · [time lapse video of the sky](https://www.pexels.com/video/time-lapse-video-of-the-sky-6255800/) | 01:59 软件预览素材 |
| 6883826 | cottonbro studio · [Podcast Interview](https://www.pexels.com/video/podcast-interview-6883826/) | 00:39 访谈录音和人物 |
| 7587022 | Polina · [drone footage of a sea coast](https://www.pexels.com/video/drone-footage-of-a-sea-coast-7587022/) | 01:43 构思参考图和实机画面 |
| 8565343 | Sergey Meshkov · [Boy Doing Skateboard Tricks](https://www.pexels.com/video/boy-doing-skateboard-tricks-8565343/) | 00:26 夜间跟拍 |
| 8999389 | Alena Darmel · [Woman Looking at the Camera While Putting Lipstick](https://www.pexels.com/video/woman-looking-at-the-camera-while-putting-lipstick-8999389/) | 01:04 试色原镜头及样片 |
| 10391627 | K · [Surfer Surfing on Wave](https://www.pexels.com/video/surfer-surfing-on-wave-10391627/) | 00:29 浪花、分轨图和推镜 |
| 13184992 | Ali Alcántara · [Man Jumping on Skateboard on Pavement in Park](https://www.pexels.com/video/man-jumping-on-skateboard-on-pavement-in-park-13184992/) | 00:06 起跳、定格、码字转场和实机示范 |
| 13384219 | Video Fullness · [time lapse of a starry night sky](https://www.pexels.com/video/time-lapse-of-a-starry-night-sky-13384219/) | 01:44 构思示意及实机画面 |
| 19336706 | Kassandre Pedro · [A person is walking down a street with a skateboard](https://www.pexels.com/video/a-person-is-walking-down-a-street-with-a-skateboard-19336706/) | 00:25 滑板俯拍 |
| 3044715 | fauxels · [A Woman In Leather Jacket Walks By The Wall Of Lockers](https://www.pexels.com/video/a-woman-in-leather-jacket-walks-by-the-wall-of-lockers-3044715/) | 剪辑技能样片或缩略图 |
| 3182018 | Pressmaster · [A Woman Applying Color On Her Lips](https://www.pexels.com/video/a-woman-applying-color-on-her-lips-3182018/) | 剪辑技能样片或缩略图 |
| 4909396 | Taryn Elliott · [A woman is pouring coffee into a mug](https://www.pexels.com/video/a-woman-is-pouring-coffee-into-a-mug-4909396/) | 剪辑技能样片或缩略图 |
| 5155841 | Budgeron Bach · [A Person Doing a Skateboard Trick](https://www.pexels.com/video/a-person-doing-a-skateboard-trick-5155841/) | 剪辑技能样片或缩略图 |
| 5156724 | Budgeron Bach · [Skateboarders Jumping Off The Skate Park Ramp](https://www.pexels.com/video/skateboarders-jumping-off-the-skate-park-ramp-5156724/) | 剪辑技能样片或缩略图 |
| 6047749 | Anna Shvets · [Female with Backpack Walking Down a Street](https://www.pexels.com/video/female-with-backpack-walking-down-a-street-6047749/) | 剪辑技能样片或缩略图 |
| 6951580 | Ivan S · [Skateboarders Skating on the Road Pavement](https://www.pexels.com/video/skateboarders-skating-on-the-road-pavement-6951580/) | 剪辑技能样片或缩略图 |
| 7205862 | Tima Miroshnichenko · [Woman Posing in Studio](https://www.pexels.com/video/woman-posing-in-studio-7205862/) | 剪辑技能样片或缩略图 |
| 8479081 | Los Muertos Crew · [Woman Putting on Lipstick](https://www.pexels.com/video/woman-putting-on-lipstick-8479081/) | 剪辑技能样片或缩略图 |
| 9495914 | Timo Volz · [A city at night with a bridge and highway](https://www.pexels.com/video/a-city-at-night-with-a-bridge-and-highway-9495914/) | 剪辑技能样片或缩略图 |
| 9583995 | Taryn Elliott · [A Spacious Modern Living Room](https://www.pexels.com/video/a-spacious-modern-living-room-9583995/) | 剪辑技能样片或缩略图 |
| 12433098 | Hanna Pad · [A Woman Talking while Recording a Video with her Camera](https://www.pexels.com/video/a-woman-talking-while-recording-a-video-with-her-camera-12433098/) | 剪辑技能样片或缩略图 |
| 12433101 | Hanna Pad · [A Vlogger Recording a Video while Showing a Cosmetic Product](https://www.pexels.com/video/a-vlogger-recording-a-video-while-showing-a-cosmetic-product-12433101/) | 剪辑技能样片或缩略图 |
| 16110126 | EJ Merl · [Drone Video of a River in a Mountain Area](https://www.pexels.com/video/drone-video-of-a-river-in-a-mountain-area-16110126/) | 剪辑技能样片或缩略图 |
| 16916660 | Soner Özcan · [A woman in a white shirt and black skirt walking down a sidewalk](https://www.pexels.com/video/a-woman-in-a-white-shirt-and-black-skirt-walking-down-a-sidewalk-16916660/) | 剪辑技能样片或缩略图 |

## 技能样片与封面

各项对应[剪辑技能展厅](https://jjgs9527.github.io/clip-master-9527-open/showcase.html)。素材列按原样片完整索引列出。图解里的数据用于说明画面效果。

| 样片 | 本片使用 | 外部素材 ID |
| --- | --- | --- |
| [卡点与节奏打断 · 硬切卡点](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#beatsync/cut) | 视频 | 5155841 / 5156724 / 6951580 / 13184992 |
| [书本开场 · 棕色皮革](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#book-intro/leather-brown) | 视频 | 10391627 |
| [时钟剪辑 · 经典扫盘](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#clock/ck-sweep) | 视频、缩略图 | 3044715 / 6047749 / 9495914 / 10391627 / 13184992 / 16110126 |
| [数据图解 · 双轴组合图](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#finance-doc/combo) | 视频 | 项目内生成或绘制 |
| [玻璃球 · 玻璃环](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#glass/gl-ring) | 缩略图 | 16916660 |
| [黑框眼镜球 · 白色办公室口播](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#glasses-ball/style1) | 视频 | 项目内生成或绘制 |
| [GSmotion 剪辑风格 · 未来科技](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#gsmotion/future) | 缩略图 | 13184992 |
| [GSmotion 剪辑风格 · 光迹实验室](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#gsmotion/lightlab) | 视频、缩略图 | 项目内生成或绘制 |
| [GSmotion 剪辑风格 · 真话印社](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#gsmotion/press) | 缩略图 | 项目内生成或绘制 |
| [地图与纪录片 · 地球飞线](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#history-doc/globe) | 视频、缩略图 | 项目内生成或绘制 |
| [地图与纪录片 · 路线地图](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#history-doc/route) | 缩略图 | 项目内生成或绘制 |
| [室内设计 · 刁钻的业主](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#interior-design/style1) | 视频、缩略图 | 项目内生成或绘制 |
| [创意片头 · 经典旁轴](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#intro/vf-classic) | 视频 | 3044715 / 3182018 / 7205862 / 8479081 / 12433098 / 12433101 |
| [回忆录与相册 · 3D 相册](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#memoir/gallery3d) | 视频 | 4909396 / 10391627 / 16110126 |
| [MG 动画 · 拼贴剪贴](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#mg-video/collage) | 缩略图 | 6047749 / 10391627 / 12433098 |
| [MG 动画 · 扁平矢量](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#mg-video/flat-vector) | 缩略图 | 6047749 / 10391627 / 12433098 |
| [MG 动画 · 等轴 2.5D](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#mg-video/isometric) | 视频、缩略图 | 6047749 / 10391627 / 12433098 |
| [画面设计 · 换背景](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/backdrop) | 视频 | 8999389 / 9583995 |
| [画面设计 · 字在人后](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/behind) | 视频 | 8999389 |
| [画面设计 · 切素材](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/broll) | 视频 | 8479081 / 8999389 |
| [画面设计 · 包装卡片](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/card) | 视频 | 8999389 |
| [画面设计 · 圆头像](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/pip) | 视频 | 8479081 / 8999389 |
| [画面设计 · 推近](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/punch) | 视频 | 8999389 |
| [画面设计 · 上下分屏](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/split) | 视频 | 3182018 / 8999389 |
| [画面设计 · 压暗描边](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/spotlight) | 视频 | 8999389 |

[逐条样片索引](https://github.com/JJGS9527/clip-master-9527-open/blob/v0.1.3/docs/media/showcase-index.csv) · [下载记录](https://github.com/JJGS9527/clip-master-9527-open/blob/v0.1.3/docs/media/showcase-sources.csv) · [项目原始说明](https://github.com/JJGS9527/clip-master-9527-open/blob/v0.1.3/docs/media/SHOWCASE-SOURCES.md)

样片墙的地球元素见项目的 [NASA 贴图记录](https://github.com/JJGS9527/clip-master-9527-open/blob/v0.1.3/apps/desktop/resources/mg/assets/earth/README.txt)。室内漫游使用 kb_interior 的户型示例、项目绘制资产和 [Poly Haven 素材](https://polyhaven.com/license)，详见[室内资产清单](https://github.com/JJGS9527/clip-master-9527-open/blob/v0.1.3/apps/desktop/resources/interior/kb_interior/sources.json)。

## 代码与授权记录

片中代码来自剪辑高手 9527 项目。GPL-3.0-only 适用于该项目以此条款发布的源码。图标、第三方视频、字体和模型分别按原有授权管理。

- [packages/project-schema/src/schema.ts](https://github.com/JJGS9527/clip-master-9527-open/blob/v0.1.3/packages/project-schema/src/schema.ts)
- [apps/desktop/src/shared/projectFile.ts](https://github.com/JJGS9527/clip-master-9527-open/blob/v0.1.3/apps/desktop/src/shared/projectFile.ts)
- [packages/preview-engine/src/fxFace.ts](https://github.com/JJGS9527/clip-master-9527-open/blob/v0.1.3/packages/preview-engine/src/fxFace.ts)

[软件许可证](https://github.com/JJGS9527/clip-master-9527-open/blob/v0.1.3/LICENSE) · [第三方组件说明](https://github.com/JJGS9527/clip-master-9527-open/blob/v0.1.3/NOTICE.md)
