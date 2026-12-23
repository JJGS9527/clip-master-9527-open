# 《从第一剪到成片》素材与制作记录

[播放 15 章操作演示](https://jjgs9527.github.io/clip-master-9527-open/#tour)　·　[下载 1080p](https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.3/ClipMaster9527Open-0.1.3-Tour-1080p.mp4)　·　[中文字幕](tour.zh-CN.srt)　·　[逐镜头清单](tour-shots.csv)　·　[回到仓库](../../README.md)

剪辑高手9527 开源版介绍片，第二版。2026 年 12 月 22 日至 23 日制作，时间按 UTC+8 记录。两版输出共用一条 24 fps 时间线，片长 10:26.875，15,045 帧，206 条字幕。下载版 1920 × 1080，网页版 1280 × 720，均为 H.264 和 48 kHz AAC 立体声，内嵌 15 个章节。视频已带画面字幕，另备 [SRT](tour.zh-CN.srt) 和 [WebVTT](tour.zh-CN.vtt)。个别片头、卡点示例有快切和闪光。

如需核对 2 分 20 秒宣传片或 30 秒预告，请看[《下一帧交给你》素材与配音来源](../film/credits.md)。

## 如何从画面查到原片

1. 在 [97 个技能演示镜头](tour-shots.csv)中按时间找技能号、样式和样片编号。这部分从 [02:45](https://jjgs9527.github.io/clip-master-9527-open/?t=165.5417) 开始，覆盖 38 项剪辑技能、94 条不同样片，引用 40 个实拍素材 ID。时间列按分、秒与毫秒记录。镜头顺序包含回看和前后对照。
2. 打开表中链接看完整样片，或在 [640 条样片索引](showcase-index.csv)按编号查找。按 Pexels ID 对照[下载清单](showcase-sources.csv)，核对原作页、作者、下载时间、字节数和 SHA-256。桌面与网页版演示有裁切、合成、调速和重新配音。动画、图标、地图、角色与室内场景详见[样片素材说明](SHOWCASE-SOURCES.md)。
3. 冲浪、滑板、工作区和片头回顾等镜头也使用了下列素材。四段风景、字体、示例音频模型和第一版的下载记录另见 [sources.csv](sources.csv)。此处仅列出编辑和演示用法，原件请到作者页面按其许可获取。

| 片中用途 | 来源和制作方式 |
| --- | --- |
| 片头与技能 1 的八种剪法 | Alena Darmel、Los Muertos Crew、Pressmaster 等创作者的实拍镜头。以 [8999389](https://www.pexels.com/video/woman-looking-at-the-camera-while-putting-lipstick-8999389/) 为主镜头，结合 [8479081](https://www.pexels.com/video/woman-putting-on-lipstick-8479081/)、[3182018](https://www.pexels.com/video/a-woman-applying-color-on-her-lips-3182018/) 等镜头。比较切素材、上下分屏、圆头像、换背景、字在人后、压暗描边、推近和包装卡片。 |
| 滑板、卡点与 MCP 实测 | [Ali Alcántara · Man Jumping on Skateboard on Pavement in Park](https://www.pexels.com/video/man-jumping-on-skateboard-on-pavement-in-park-13184992/)。录制编辑器给画面加字幕、将起点提前六帧的过程。 |
| 冲浪示范《逐浪》 | [K · Surfer Surfing on Wave](https://www.pexels.com/video/surfer-surfing-on-wave-10391627/) 的 3840 × 2160 原片。截取片段、设置推近、保存并重新打开工程，导出 15.3 秒成片，演示多轨剪辑和镜头运动。 |
| 介绍片封面与动态预览 | 封面使用应用原图标、实机时间线、圆头像、滑板和五球口技画面。16.3 秒无声动图节选自新版介绍片。 |
| 片尾 | 项目作者提供的四张二维码和社交主页。公众号咨询、关注与微信自愿赞赏分列展示，未进行交易。 |

## 风景工程的四段影像

四段均为制作开源版介绍和示例时从 Pexels 新下载的原始素材。请到下方作者页核对版本与 [Pexels License](https://www.pexels.com/license/)。链接指向作品详情页。[CSV](sources.csv) 另列当时实际下载的文件地址、时间、字节数与 SHA-256。仓库提供编辑后的介绍片和部分界面画面，原始素材请从来源获取。

| 工程所用文件名 | 作品与作者 | 实测格式 | 在 15.5 秒示例时间线中的位置 | 示例与演示用途 |
|---|---|---|---|---|
| `7587022.mp4` | Polina · [Drone Footage of a Sea Coast](https://www.pexels.com/video/drone-footage-of-a-sea-coast-7587022/) | 1920 × 1080，30 fps | 00:00.00–00:04.20 | 浪花、项目面板、片头、摄像机空间层 |
| `6255800.mp4` | Postcard Pictures · [Time Lapse Video of the Sky](https://www.pexels.com/video/time-lapse-video-of-the-sky-6255800/) | 1920 × 1080，24 fps | 00:04.20–00:07.90 | 暮色、天空延时、旁白后半句和时间线回放 |
| `5837931.mp4` | Dom Le Roy · [Night Sky Timelapse](https://www.pexels.com/video/night-sky-timelapse-5837931/) | **1280 × 720**，30 fps | 00:07.90–00:10.80 | 蓝调夜空过渡、时间线与三维成片片段 |
| `13384219.mp4` | Video Fullness · [Time Lapse of a Starry Night Sky](https://www.pexels.com/video/time-lapse-of-a-starry-night-sky-13384219/) | 1920 × 1080，25 fps | 00:10.80–00:15.50 | 星空、树梢暗部、示波器和仓库结尾 |

第三段的下载链接文件名写有 1920 × 1080，实际解码尺寸为 1280 × 720。此处按媒体流记录。示例将画面统一到 1080p / 30 fps，截取、重排、叠加动效与字幕，部分切点使用叠化和柔光转场。介绍片还使用分栏、局部放大、界面演示与重新编排的镜头。摄像机演示的试拍工程曾从第一段抽取静帧，公开的 `depth.json` 直接引用同一原片。

## 音乐与声音

> “Horizons” and “Convergence” by Scott Buckley — released under CC BY 4.0. www.scottbuckley.com.au
>
> “Funkorama” by Kevin MacLeod (incompetech.com) — licensed under CC BY 4.0.

- **配乐**　[Horizons](https://www.scottbuckley.com.au/library/horizons/)、[Convergence](https://www.scottbuckley.com.au/library/convergence/) 与 [Funkorama](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100474) 均按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用。选取不同段落、配合镜头裁切与调速、过渡淡化，并在解说时降低音量。卡点示范保留样片的节拍。复用音乐请保留作者、曲名、网址、许可和改动说明。
- **本片解说**　66 段原创中文讲解在剪辑高手9527 内选择「清亮女声」，使用本地 VoxCPM2 的 `voxcpm2-q8_0` 模型合成，再按识别时间整理成字幕。可[试听片中原声](clear-female.wav)，查看[音色来源](../../apps/desktop/resources/mg/voices/README.md)和[调用方式](../reference/voice.md)。画面中的实拍人物没有参与解说。
- **人声对照**　[07:02 试听剪前和剪后](https://jjgs9527.github.io/clip-master-9527-open/?t=422.6667)。用清亮女声讲解，另用 [Kokoro v1.1-zh](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh) 的音色 96 模拟男声插话。此处静音配乐，便于核对保留和移除的句子。
- **钢琴卷帘与五球口技**　预览的两组旋律分别以 G4、C5 收尾，按画面时序合成演示音符。风声和提示音自行合成。五球段落使用 [Producer Space · Vocal Percussion FX](https://archive.org/details/producer-space-cc0-sample-library) 的 [CC0](https://creativecommons.org/publicdomain/zero/1.0/) 音效，经裁切、调音、编排和变速。
- **风景示例中的声音**　[示例音频](../../examples/line.wav)与片中清亮女声使用相同的一句话。示例工程另用 [sherpa-onnx](https://k2-fsa.github.io/sherpa/onnx/tts/pretrained_models/kokoro.html) 和 Kokoro 音色 24 离线合成。[转写时间](words.json)由开源版使用 Whisper 对该示例实测。模型包按需准备。

## 数字人、界面和字体

| 元素 | 由来与加工 |
|---|---|
| [虚构数字人肖像](../../examples/presenter.png) | 本次使用 OpenAI 图像生成工具创作的虚构成年女性正面肖像。没有导入真人照片。六张对比帧来自软件真实识别和合成。她作为人像处理示例出现，没有表演解说口型。 |
| [应用图标](../../apps/desktop/build/icon.png) 与操作界面 | 项目自有标识。录制开源版真实 Electron 窗口，使用隔离配置。录屏展示项目素材、合成回放、曲线、音色库、动效文档、3D、手绘、对话与导出等。窗口有裁切、放大、标注和加速。 |
| 图形和动画 | 本次编排的片头、章节、技能对照、时间标尺、参数与字幕。部分操作用对应帧和参数重新绘制。手绘帆船用本应用的画笔逐笔绘制。动效面板展示的[可编辑文档](../../examples/tides.motion.json)来自该面板。 |
| [Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc) 与 [Inter](https://github.com/google/fonts/tree/main/ofl/inter) | 从 Google Fonts 仓库新下载，用于介绍片标题、字幕和英文标签。各目录含 OFL 许可。介绍片只含渲染后的字形，不提供这两份原始字体文件。 |
| 合成与编码 | 软件导出和实机录屏提供镜头，独立的 Node Canvas 制作程序完成介绍片排版、时间编排与字幕，FFmpeg 完成转码、混音封装和章节写入。片中没有演示真实平台发布、付费生成或后台账号操作。 |

## 在自己的电脑上还原示例工程

1. 先运行 `npm run demo` 即可生成人像工程。它只使用随仓库提供的肖像。
2. 重建两个风景工程时，按上表取得四段视频和音乐，保存在同一目录，使用表中的五个文件名。不要把原始下载件提交到仓库。
3. 在仓库根目录运行下列命令。省略目录参数时从本仓库的 `examples/media` 读取。脚本按 [media.json](../../examples/media.json) 校验输入，生成本机工程，不覆盖已有作品。

```powershell
npm run demo:tides -- "D:\素材\潮汐"
npm run demo:depth -- "D:\素材\潮汐"
```

如提供方更新了转码版本，散列可能改变。先核对影片、帧率、尺寸和时长，再在个人副本中重新关联素材。工程用路径引用原文件。已生成的工程移动到另一台电脑时，建议从同一版本的模板重新生成。

## 授权边界

[GPL-3.0-only](../../LICENSE) 是项目自有源码的许可证。音乐、第三方影像、字体、模型、商标及其他组件按各自来源和许可使用。作者署名不代表作者参与开发或为产品背书。完整软件资源说明见 [NOTICE](../../NOTICE.md)。

| 输出 | SHA-256 |
| --- | --- |
| [网页版 720p](tour.mp4) | `a64924502308db3f069d0cac36e3d47e385ccdef35bcc9c81743c5403d94b7fc` |
| [下载版 1080p](https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.3/ClipMaster9527Open-0.1.3-Tour-1080p.mp4) | `a5ddcdeac7856fb19d7837d2978d83f843d713340058d271a6226a252b01d484` |

## 原生 MCP 实测与支持入口

- [滑板上轨、字幕移动实录](mcp/codex-demo.mp4)和[接入教程](../mcp.md)来自开源版实机操作。以 24 fps 保留连续采集的时序，按原帧间隔补帧，裁去最后的本机保存路径。演示素材为 [Ali Alcántara · Man Jumping on Skateboard on Pavement in Park](https://www.pexels.com/video/man-jumping-on-skateboard-on-pavement-in-park-13184992/)，按 [Pexels 许可](https://www.pexels.com/license/)用于剪辑与操作示范。下载的原片 SHA-256 为 `d50aee2d096475a0dc18e2cf832055508e1757a394575753a137d61b81f096e3`。实录 SHA-256 为 `317c3fb79dc987a656514ff394d1ce1a0ade3f9aa0036bfdd73dd0168800cf9a`。
- 四张二维码由项目作者提供，用于展示哔哩哔哩、抖音、公众号和自愿赞赏入口。以[版本与支持页](../editions.md)中的原图为准。所有社交链接均由项目作者指定。

## 仓库首页的图片与数据

[剪辑高手9527 开源版 README](../../README.md) 使用了同一套示例工程、实机截图和样片。封面、按钮、样片入口、版本对比与关注卡片均有桌面和窄屏排版。不同尺寸使用相同的素材和数据。按钮上的体积对应 [v0.1.3](https://github.com/JJGS9527/clip-master-9527-open/releases/tag/v0.1.3) 发布文件，视频时长取整到秒。

| 首页内容 | 画面、数据和处理方式 |
|---|---|
| [封面](readme/cover.webp) | [应用原图标](icon.png)和[实机剪辑台](editor.webp)。背景取自 Dom Le Roy 的夜空。时间线示意依次使用上文四段风景素材的静帧，分别取自 7587022 的 10.4 秒、6255800 的 9.33 秒、5837931 的 1 秒、13384219 的 1.9 秒。波形来自[示例旁白](../../examples/line.wav)。标题和标签沿用 Noto Sans SC 与 Inter。 |
| [字幕移动示意](readme/mcp.webp) | 左侧取自 [Codex 操作后的节目预览](mcp/final.webp)，滑板镜头作者为 Ali Alcántara。帧数对照按[实测记录](../mcp.md#trial)绘制。两条字幕块代表同一段字幕调整前后的状态。 |
| 11 张可播放封面 | 来自 [8 个画面设计样式](../editing-skills.md)、[滑板卡点](skills/beatsync/cut.webp)、[等轴图解](skills/mg-video/isometric.webp)、[室内漫游](skills/interior-design/style1.webp)。在样片封面下方排入名称，竖屏图按构图选取画幅。窄屏版将播放标记移入画面，留出整行显示名称。每个样式的拍摄者、素材 ID、场景资源与许可见[样片来源](SHOWCASE-SOURCES.md)和[样片索引](showcase-index.csv)。 |
| [旁白波形](readme/voice.webp) | 按 Kokoro 示例音频的实际采样绘制，用 [Whisper 转写结果](words.json)标出「下」的结束时间和第一个「星」的起点。0.39 秒是两次字词标注的间隔。介绍片[清亮女声](clear-female.wav)另用 VoxCPM2 合成。 |
| [人像对比](readme/face.webp) | 同一张虚构数字人的[原图](face-0.jpg)、[美颜](face-1.jpg)、[日常妆](face-2.jpg)和[大眼大嘴](face-3.jpg)实机合成帧。 |
| [版本对比](readme/edition.webp) | 色条长度表示两版内置技能数量。价格、代码行数和计数范围见[版本说明](../editions.md)。 |
| 支持与关注 | 四张卡片使用项目作者提供的[哔哩哔哩](community/bilibili.png)、[抖音](community/douyin.png)、[公众号](community/wechat.jpg)和[微信赞赏](community/support.png)原图。展示时等比缩放并在图外加用途说明，点击可打开原始文件。 |
