<div align="center">
  <img src="docs/media/icon.png" width="88" height="88" alt="剪辑高手9527 应用图标">
  <h1>剪辑高手9527 · 开源版</h1>
  <p><b>ClipMaster9527 Open</b>　/　Windows x64　·　v0.1.3　·　GPL-3.0-only</p>
  <p>多轨剪辑　·　声音设计　·　动画与三维合成　·　原生 MCP 服务</p>
  <p><a href="https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.3/ClipMaster9527Open-0.1.3-Windows-x64.zip"><b>↓ 下载 Windows x64 便携版</b></a>　·　<a href="docs/portable.md">解压与启动</a>　·　<a href="https://github.com/JJGS9527/clip-master-9527-open/releases/tag/v0.1.3">校验和源码</a></p>
  <p>
    <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html"><b>640 条剪辑样片</b></a>　·　
    <a href="https://jjgs9527.github.io/clip-master-9527-open/"><b>▶ 播放新版介绍片</b></a>　·　
    <a href="#agent">Agent 实测</a>　·　
    <a href="#editions">版本对比</a>　·　
    <a href="#support">支持与关注</a>　·　
    <a href="#start">运行示例</a>　·　
    <a href="https://jjgs9527.github.io/clip-master-9527-open/windows.html">窗口指南</a>　·　
    <a href="https://jjgs9527.github.io/clip-master-9527-open/catalog.html">功能与参数目录</a>　·　
    <a href="docs/technical.md">开发文档</a>
  </p>
</div>

[![点开《从第一剪到成片》。预览包括同素材分屏、Codex 实机操控、时间线、滑板卡点、角色动画与美颜。](docs/media/preview.gif)](https://jjgs9527.github.io/clip-master-9527-open/)

<div align="center">
  <a href="https://jjgs9527.github.io/clip-master-9527-open/"><b>▶ 从第一剪到成片</b></a>　·　10:27　·　15 章　·　软件内「清亮女声」解说<br>
  <a href="https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.3/ClipMaster9527Open-0.1.3-Tour-1080p.mp4">下载 1080p（340 MiB）</a>　·　
  <a href="https://raw.githubusercontent.com/JJGS9527/clip-master-9527-open/main/docs/media/tour.mp4">保存 720p（82 MiB）</a>　·　
  <a href="docs/media/tour.zh-CN.srt">SRT 字幕</a>　·　
  <a href="docs/media/tour.zh-CN.vtt">WebVTT 字幕</a>　·　
  <a href="docs/media/SOURCES.md">素材来源与署名</a>
</div>

**剪辑高手9527** 是一款可在 Windows 上运行的桌面视频编辑器。你可以给旅行短片按音乐卡点，为教程录制屏幕和旁白，把一篇文章做成动态图解，或把人物、字幕和镜头装进可继续修改的三维场景。手工剪辑、内置对话和通过原生 MCP 接入的助手，共用同一条时间线。

**开源版免费使用，无需注册或输入卡密。** [查看源码、历史与便携包的核查记录](docs/validation.md#activation-check)。

| 你关心的事 | 开源版 |
| --- | --- |
| 卡密验证 | **无** |
| 内置技能 | [37 组剪辑风格、1 组行业剪辑技能、15 项工具技能](docs/skills.md)，共 53 项 |
| 剪辑师系列技能 | 专业版专属 |
| 原生 MCP 服务 | 内置，可选开启。[连接 Codex、豆包、腾讯 WorkBuddy、Claude Code](docs/mcp.md) |
| 可选云服务 | 使用自己的服务商账号和密钥，费用由所选服务商按用量或套餐收取 |

[Windows 便携版](https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.3/ClipMaster9527Open-0.1.3-Windows-x64.zip)已含 FFmpeg 和技能预览。完整解压后双击 `ClipMaster9527Open.exe` 即可启动。大型模型、外部宿主和扩展素材按需安装。[查看组件清单](docs/setup.md)　·　[从源码构建](#start)

## 一段试色，八种剪法

[![切素材、上下分屏与圆形小窗等剪法。点击打开剪辑技能播放器。](docs/media/skills-cover.webp)](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/split)

看口红的颜色，[切到上妆特写](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/broll)。看手法，[上面示范、下面讲解](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/split)。想让近景铺满屏幕，也可以把讲解者放进[圆形小窗](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/pip)。打开播放器就能让原片和成片停在同一帧上比。

[**38 个剪辑技能，640 条样片**](https://jjgs9527.github.io/clip-master-9527-open/showcase.html)　·　[按技能查找](docs/editing-skills.md)　·　[素材出处](docs/media/SHOWCASE-SOURCES.md)

从[动态图解](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#mg-video/isometric)、[卡点](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#beatsync/cut)、[慢动作](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#slowmo-vlog/hand)到[旁人说话的剪前剪后](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#other-speakers/default)和[室内漫游](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#interior-design/style1)，每个剪辑技能都可直接观看。部分示例包含快速切换和闪光。

<a id="agent"></a>

## 让 Codex、豆包、WorkBuddy 或 Claude Code 进剪辑台

编辑器内置 **原生 MCP 服务**。在「设置 → MCP 接口（外部 Agent）」开启后，助手可以读取工程、导入素材、剪片、写字幕、抓取合成画面，还能把改动留在时间线上，交给你继续剪。

> 找到滑板腾空的瞬间，加上「起飞」。把这条字幕提前 6 帧，保留原来的时长，再给我看改完的画面。

[![点击播放 Codex 实机操作。素材已上轨，选中的字幕起点为 410 帧，画面中可以看到“起飞”。](docs/media/mcp/final.webp)](https://raw.githubusercontent.com/JJGS9527/clip-master-9527-open/main/docs/media/mcp/codex-demo.mp4)

**[▶ 看 20.5 秒实机录屏](https://raw.githubusercontent.com/JJGS9527/clip-master-9527-open/main/docs/media/mcp/codex-demo.mp4)**　·　[四款客户端接入教程](docs/mcp.md)　·　[MCP 工具和参数](docs/reference/mcp.md)

这次用 Codex 客户端按脚本调用工具，字幕起点从 416 帧变为 410 帧，在 30 fps 工程里提前了 0.2 秒。HTTP 和 STDIO 两种连接均已实测。完整列表随插件变化，开发环境实测 281 项，便携版新配置实测 266 项。豆包电脑版、腾讯 WorkBuddy 和 Claude Code 已核对配置模板。接口默认关闭，访问令牌只用于本机连接鉴权。

### 选一章看实机操作

点击时间从对应镜头开始。部分卡点与转场示例含快切和闪光。

| 起点 | 这一章看什么 | 跟着试 |
| --- | --- | --- |
| [00:00](https://jjgs9527.github.io/clip-master-9527-open/?t=0) | 把同一段上妆素材剪成分屏、特写和圆头像 | [八种剪法](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/split) |
| [00:20](https://jjgs9527.github.io/clip-master-9527-open/?t=20.5) | 让 Codex 导入滑板片段，把「起飞」提前六帧 | [原生 MCP 接入](docs/mcp.md) |
| [01:08](https://jjgs9527.github.io/clip-master-9527-open/?t=68.7083) | 从空白工程铺出多轨，给冲浪镜头加推近曲线 | [时间轴](docs/guide.md#timeline) · [关键帧](docs/guide.md#keyframecurve) |
| [01:56](https://jjgs9527.github.io/clip-master-9527-open/?t=116.1667) | 按词找字幕，听清亮女声，移动钢琴卷帘里的一个音 | [试听女声](docs/media/clear-female.wav) · [声音指南](docs/reference/voice.md) |
| [02:45](https://jjgs9527.github.io/clip-master-9527-open/?t=165.5417) | 逐个看技能 1 的八种样式，比较构图、视线和节奏 | [逐镜记录](docs/media/tour-shots.csv) |
| [03:35](https://jjgs9527.github.io/clip-master-9527-open/?t=215.7083) | 让滑板落在鼓点上，再把信息做成图解和文字动画 | [滑板卡点](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#beatsync/cut) |
| [04:26](https://jjgs9527.github.io/clip-master-9527-open/?t=266.625) | 用角色、地图和数据解释一段故事 | [动态图解](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#mg-video/isometric) |
| [05:04](https://jjgs9527.github.io/clip-master-9527-open/?t=304.875) | 做片头、过渡镜头和聊天对话 | [按技能查找](docs/editing-skills.md) |
| [05:56](https://jjgs9527.github.io/clip-master-9527-open/?t=356.875) | 用节拍控制遮罩、小窗和商品特写 | [浏览样片](https://jjgs9527.github.io/clip-master-9527-open/showcase.html) |
| [06:45](https://jjgs9527.github.io/clip-master-9527-open/?t=405.375) | 剪一段 Vlog，听旁人插话剪前剪后，再看室内漫游 | [人声对照](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#other-speakers/default) · [室内设计](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#interior-design/style1) |
| [07:43](https://jjgs9527.github.io/clip-master-9527-open/?t=463.1667) | 对照同一张人像的美颜、妆容与趣味变脸 | [拖动对比](https://jjgs9527.github.io/clip-master-9527-open/#face) · [参数](docs/reference/face.md) |
| [08:12](https://jjgs9527.github.io/clip-master-9527-open/?t=492.625) | 跟随摄像机看空间层次，再看逐帧手绘和动效 | [动效设计](docs/guide.md#motiondesign) · [重建示例](examples/README.md) |
| [08:39](https://jjgs9527.github.io/clip-master-9527-open/?t=519.4167) | 辨认需另配组件的实验功能，检查画面并导出 | [实验功能](docs/experiments.md) · [导出](docs/guide.md#export) |
| [09:19](https://jjgs9527.github.io/clip-master-9527-open/?t=559.0417) | 对照通用技能、剪辑师系列技能与代码规模 | [两个版本的区别](docs/editions.md) |
| [09:46](https://jjgs9527.github.io/clip-master-9527-open/?t=586.375) | 了解 198 元专业版、关注入口和作者署名 | [支持与关注](#support) · [素材记录](docs/media/SOURCES.md) |

<a id="start"></a>

## 先打开一个能改的工程

使用 **Windows x64、Git、Node.js 24 和 .NET Framework 的 C# 编译器**。在能写入的目录里运行下列 PowerShell 命令。`setup:ffmpeg` 会下载并核对 Windows 版 FFmpeg 和 FFprobe。

```powershell
git clone https://github.com/JJGS9527/clip-master-9527-open.git ClipMasterOpen/source
Set-Location ClipMasterOpen/source
npm ci
npm run setup:ffmpeg
npm run build
npm run demo
npm start
```

按 `Ctrl+O` 打开终端打印的 `人像实验室.jjgs9527`。拖到 **3.5 秒**，选中人像上方的美颜片段，调低磨皮并切换效果可见性。拖到 **8.5 秒**，看看眼睛和嘴部的比例。修改后另存一份，再打开对比。

- [安装、构建和排错](docs/setup.md)　已有 FFmpeg、需要离线安装、配置模型或开发调试时从这里开始。
- [重建片中的风景工程](examples/README.md)　从原作者处下载四段视频和音乐，生成《潮汐与星河》和《海岸推镜》。
- [查看当前版的验证范围](docs/validation.md)　哪些流程已实机走通，哪些只核对了入口和参数。

## 从窗口找到功能

**[搜索 132 条操作说明](https://jjgs9527.github.io/clip-master-9527-open/windows.html)**　·　[在 GitHub 阅读全表](docs/windows.md)

选一项直接看入口、步骤、使用条件和对应源码。下面的关键词会自动筛出相关工具。

[人脸与变脸](https://jjgs9527.github.io/clip-master-9527-open/windows.html?q=变脸)　·　[按时间配音](https://jjgs9527.github.io/clip-master-9527-open/windows.html?q=按时间配音)　·　[抠像](https://jjgs9527.github.io/clip-master-9527-open/windows.html?q=抠像)　·　[教程录屏](https://jjgs9527.github.io/clip-master-9527-open/windows.html?q=录屏)　·　[AI 试剪](https://jjgs9527.github.io/clip-master-9527-open/windows.html?q=试剪)　·　[摄像机](https://jjgs9527.github.io/clip-master-9527-open/windows.html?q=摄像机)　·　[钢琴与 MIDI](https://jjgs9527.github.io/clip-master-9527-open/windows.html?q=MIDI)　·　[插件](https://jjgs9527.github.io/clip-master-9527-open/windows.html?q=插件)

[![《潮汐与星河》实机工作区。左侧是项目素材，中间是节目预览，右侧是示波器，下方是多轨时间轴。](docs/media/editor.webp)](https://jjgs9527.github.io/clip-master-9527-open/#windows)

[窗口指南](docs/guide.md)按 **21 个可停靠面板** 逐个说明入口、操作和检查方法，另列开始页、设置、录音、导出等独立窗口。可在「视图」里调整布局。下表的面板名可以直接点开。

| 想完成的事 | 用到的面板 | 可以怎样做 |
|---|---|---|
| 找镜头、做选段 | [项目](docs/guide.md#assets) · [外部资产](docs/guide.md#externalassets) · [源预览](docs/guide.md#source) | 导入文件夹，组织素材和多条时间线，查看单个原片，标记入点与出点。 |
| 排画面与声音 | [时间轴](docs/guide.md#timeline) · [节目预览](docs/guide.md#preview) · [属性](docs/guide.md#inspector) | 锁轨、吸附、分割、修剪、定格、分离音频、建立复合片段，逐帧检查叠放和声画同步。 |
| 让镜头和文字运动 | [关键帧](docs/guide.md#keyframes) · [关键帧曲线](docs/guide.md#keyframecurve) · [示波器](docs/guide.md#scope) | 定义起止状态和缓动，通过波形、直方图等观察色彩和亮度变化。 |
| 做包装和画面处理 | [动效](docs/guide.md#motion) · [视频效果](docs/guide.md#effects) · [贴纸动画](docs/guide.md#stickers) | 放标题、图表与贴纸，调色、抠像、遮罩、跟踪、美颜或变脸，在画面交界处加转场。 |
| 设计自己的动画 | [动效设计](docs/guide.md#motiondesign) · [手绘动画](docs/guide.md#handanim) | 编辑动效文档并预览，或按图层与帧绘制动作，做成可复用的时间线片段。 |
| 做声音和字幕 | [音效](docs/guide.md#sfx) · [字幕](docs/guide.md#subtitles) · [TTS](docs/guide.md#tts) · [AI 音乐](docs/guide.md#music) | 试听、录旁白、合成声音、从转写分句、强调关键词、调音量和节拍，也能处理钢琴卷帘与 MIDI。 |
| 组织创作与交付 | [对话](docs/guide.md#chat) · [AI 画布](docs/guide.md#canvas) · [封面](docs/guide.md#cover) | 在对话里调用工具，用节点组织参考图片和生成任务，选择封面并管理图层，最后核对导出。 |

### 一句解说的三种用法

> 当最后一朵浪花落下，星星就亮了。

[![声音工作台与时间线](docs/media/tts.webp)](docs/reference/voice.md)

1. **把文字变成旁白**　在 TTS 里选语言、引擎、音色和模型。按模型调语速、情绪或描述。支持参考音频的模型可以使用本人或明确获授权的录音。介绍片的[清亮女声](docs/media/clear-female.wav)由软件调用本地 VoxCPM2 生成。另有[风景工程的 Kokoro 示例](examples/line.wav)，可以导入同一条时间线试听差别。
2. **把人声变成字幕和切点**　对音频执行转写，从词级时间定位停顿、重说和字幕边界。例句实测得到 [14 个带时间的字](docs/media/words.json)。回听“落下”的读音，再把“星星”对齐画面变化。转写、合成和对口型分别配置。
3. **把声音交给角色**　在人脸片段上叠加实时口型，选择人声或手动控制。先检查开口时机，再调嘴宽、下颌和融合区域。高阶口型模式需要相应模型、缓存或宿主。

[声音工作台](docs/reference/voice.md)列出本地 audio.cpp 的 **33 个模型配置**、六个已接入的云端服务及其音色和接入条件。智谱 GLM 和混元的**云端 TTS** 是预留入口。模型登记不代表已经安装，本地 GLM-TTS 模型与云端接口分开。另见 [TTS 目录](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=TTS) 和 [人脸与口型](docs/reference/face.md)。

### 美颜、彩妆与趣味变脸

[![虚构数字人的六帧预览。上排为原图、美颜、日常妆，下排为大眼大嘴、歪嘴、压扁。](docs/media/portrait.webp)](https://jjgs9527.github.io/clip-master-9527-open/#face)

六帧取自同一张虚构数字人肖像的实机预览。打开[左右对比](https://jjgs9527.github.io/clip-master-9527-open/#face)，拖动分界线观察眼角、鼻翼、唇线与下巴。

| 人脸分类 | 在属性面板试什么 |
|---|---|
| 两档美颜 | 磨皮、美白、红润、去黑眼圈、白牙、瘦脸、大眼，保留鼻翼和脸侧的明暗。 |
| 七项彩妆 | 日常妆和口红、腮红、眼影、修容、高光、亮眼。先选颜色，再控制强度与覆盖区域。 |
| 十九种趣味变脸 | 大眼大嘴、歪嘴、眉毛上挑、大小头、V 脸、哈哈镜等。通过五官与轮廓形变产生表情，不替换人物身份。 |
| 一项实时口型 | 从声音驱动到可调的口腔合成。详见[七种模式与所需资源](docs/reference/face.md)。 |

[展开全部 29 项的参数](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=视频效果&group=人脸)　·　[看每一项适合怎样调](docs/reference/face.md)

### 从二维动效到三维镜头

| [关键帧与曲线](docs/guide.md#keyframecurve) | [手绘帆船](docs/guide.md#handanim) |
|---|---|
| [![关键帧曲线编辑器](docs/media/curve.webp)](docs/media/curve.webp) | [![手绘动画画布](docs/media/hand.webp)](docs/media/hand.webp) |
| 把片名推入画面，再调曲线让最后一段减速。 | 在独立图层画帆船，复制或重画相邻帧，再回到时间线。 |
| **[3D 合成](docs/experiments.md)** | **[AI 画布](docs/guide.md#canvas)** |
| [![三维场景中的海岸卡片和摄像机](docs/media/depth.webp)](docs/media/depth.webp) | [![参考图与生成节点](docs/media/canvas.webp)](docs/media/canvas.webp) |
| 在空间中摆放画面层，移动摄像机，比较工作视口和成片取景。 | 用节点连接素材、提示与生成任务。截图仅演示节点组织，生成需配置服务。 |

### 实验功能的入口和限制

打开「设置 → 设置… → 实验功能」。当前版本定义 **17 项**，其中 **16 项可见**。开发环境和打包环境的默认值有区别。开关只控制入口与调用权限，外部软件、角色工程、模型和平台授权需各自准备。

- **创作与辅助**　3D 合成、手绘动画、教程录屏、鼠标集群片头、水果助手、快捷工作流。
- **角色和外部宿主**　Blender 方块人口播、MetaHuman 数字人主播、Blender 播客表情球、Blender 角色唱歌。AIR SUIT 动捕歌舞 MV 当前隐藏。
- **直播与平台**　AI 剪辑直播、账号管理、自动发布、抖音参考视频下载、抖音助手、鼠标键盘操控。连接真实账号或允许桌面操作前先核对权限和目标窗口。

[逐项看默认状态、依赖、使用步骤与关闭后的行为](docs/experiments.md)　·　[查看设置界面](docs/media/labs.webp)

### 内置对话与 MCP

可以先给助手一个只读任务。

> 列出当前工程的时间线，找出含有“星星”的字幕，告诉我对应的画面和时间。先不要改动工程。

核对结果后，再让它移动字幕或调整音乐。保存前可以重新抓取预览，手工纠正切点。外部客户端通过本机 MCP 连接，默认关闭，启用后按设置页完成鉴权。请保管好令牌，不要把真实密钥、录音或登录资料提交到仓库。

- [53 项通用技能](docs/skills.md)涵盖字幕、节奏、图文、MG、专题、封面和交付自检。技能说明如何组织任务。
- [281 项 MCP 工具快照](docs/reference/mcp.md)列出实际工具名、用途与必填参数，包含 15 项插件工具。启用的插件、实验开关和工具范围会改变可见列表。
- [插件 SDK](packages/plugin-sdk/README.md)提供命令、样式、预览、权限与示例。[技术说明](docs/technical.md)给出工程、窗口、合成和导出的代码入口。

## 翻查效果与参数

[在线目录](https://jjgs9527.github.io/clip-master-9527-open/catalog.html)可按名称、内部 ID、描述和参数过滤。例如搜索 [`fx-chroma`](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?q=fx-chroma) 查色度抠像，或输入 [`美颜 瘦脸`](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?q=美颜%20瘦脸) 比较两档效果。每条记录可以展开检查默认值、范围、选项和显示条件。

| 画面与文字 | 数量 | 工作区和工具 | 数量 |
|---|---:|---|---:|
| [动效](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=动效) | 3,315 | [可停靠面板](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=窗口) | 21 |
| [视频效果](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=视频效果) | 3,225 | [快捷键命令](docs/reference/shortcuts.md) | 63 |
| [贴纸](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=贴纸) | 1,032 | [通用技能](docs/skills.md) | 53 |
| [转场](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=转场) | 357 | [MCP 工具](docs/reference/mcp.md) | 281 |
| [字幕动画，含无动画](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=字幕动画) | 68 | [TTS 引擎和模型记录](docs/reference/voice.md) | 62 |
| [实验开关，含隐藏项](docs/experiments.md) | 17 | **目录总计** | **8,494** |

数量按 v0.1.3 的注册记录统计，包含预设、选项与预留入口。多个预设可能使用同一个实现。功能实测范围见[验证记录](docs/validation.md)。

<a id="editions"></a>

## 开源版和专业版

| 版本 | 软件价格 | 卡密验证 | 两版共有技能 | 剪辑师系列 | 桌面程序代码 |
|---|---:|:---:|---:|---:|---:|
| 开源版 | **免费** | **无** | 53 项 | 0 项 | 1,093,000 行 |
| 专业版 | **198 元** | 有 | 53 项 | 22 项 | 1,178,078 行 |

两个版本都提供剪辑、音视频处理、动画、三维合成和原生 MCP 服务。专业版多出 22 项「剪辑师」系列技能，提供更多成套风格编排。以上代码量按相同桌面程序范围统计，排除空行、注释、依赖、模型与授权服务。详见[版本介绍、分项统计与复算方法](docs/editions.md)。

<a id="support"></a>

## 支持与关注

喜欢剪辑高手，可以点星、[提交反馈](https://github.com/JJGS9527/clip-master-9527-open/issues)，也可以选购 **198 元专业版** 支持开发。购买请通过公众号咨询，微信赞赏完全自愿。点击图片可放大扫码。

<table>
<tr>
  <th>哔哩哔哩</th><th>抖音</th><th>微信公众号</th><th>微信赞赏</th>
</tr>
<tr>
  <td><a href="docs/media/community/bilibili.png"><img width="205" src="docs/media/community/bilibili.png" alt="用哔哩哔哩扫描，打开 UID 508715752"></a></td>
  <td><a href="docs/media/community/douyin.png"><img width="205" src="docs/media/community/douyin.png" alt="用抖音扫描，剪辑高手9527，抖音号 AZU66150011"></a></td>
  <td><a href="docs/media/community/wechat.jpg"><img width="205" src="docs/media/community/wechat.jpg" alt="用微信扫描，关注公众号并咨询专业版"></a></td>
  <td><a href="docs/media/community/support.png"><img width="205" src="docs/media/community/support.png" alt="微信赞赏剪辑高手9527的作者，自愿支持"></a></td>
</tr>
<tr>
  <td><a href="https://space.bilibili.com/508715752">视频与教程 ↗</a></td><td>AZU66150011</td><td>更新与版本咨询</td><td>自愿支持开发</td>
</tr>
</table>

[哔哩哔哩](https://space.bilibili.com/508715752)　·　[YouTube · @daiyude3d](https://youtube.com/@daiyude3d?si=EH11Kf9OsTDPoGa3)　·　[Instagram · @jianjigaoshou9527](https://www.instagram.com/jianjigaoshou9527)　·　[X · @3DDaiyu](https://x.com/3DDaiyu)

## 开发、反馈与许可

[环境和构建](docs/setup.md)　·　[代码地图](docs/technical.md)　·　[参与开发](CONTRIBUTING.md)　·　[提交问题](https://github.com/JJGS9527/clip-master-9527-open/issues)　·　[第三方清单](THIRD-PARTY-LICENSES.txt)

自有源码以 [GNU GPL 第 3 版，仅此版本](LICENSE)（`GPL-3.0-only`）发布。项目名称和标识、媒体、字体、模型、第三方库与服务的适用条款见 [NOTICE](NOTICE.md)。在自己的作品中复用第三方素材时，请保留所需署名并查看原始许可。

> ‘Horizons’ by [Scott Buckley](https://www.scottbuckley.com.au/library/horizons/) - released under [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/). www.scottbuckley.com.au

介绍片配乐经过截取、电平调整、混音与淡入淡出。影像来自 Pexels 的 Polina、Postcard Pictures、Dom Le Roy 和 Video Fullness。完整的拍摄者、下载页、文件散列、加工方式与出场位置见[素材来源文档](docs/media/SOURCES.md)。
