<div lang="zh-CN" translate="no">

<p align="center"><b>简体中文</b> · <a href="README.en.md">English</a></p>

<p align="center">
  <a href="https://jjgs9527.github.io/clip-master-9527-open/#windows"><picture><source media="(max-width: 640px)" srcset="docs/media/readme/cover-small.webp"><img src="docs/media/readme/cover.webp" width="100%" alt="剪辑高手9527 开源版 · 和 AI 在同一条时间线上剪视频。点开查看实机工作区。"></picture></a>
</p>

<p align="center">
  <a href="https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.9/ClipMaster9527Open-0.1.9-Windows-x64.zip"><img src="docs/media/readme/download-zh.svg" width="32%" alt="下载 Windows x64 便携版，约 1 GiB"></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/film/"><img src="docs/media/readme/film-zh.svg" width="32%" alt="播放开源宣传片《下一帧交给你》，2 分 20 秒，1080p"></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html"><img src="docs/media/readme/clips-zh.svg" width="32%" alt="浏览 38 个样片分组的 659 条样片"></a>
</p>

<p align="center">
  <a href="https://jjgs9527.github.io/clip-master-9527-open/film/"><b>《下一帧交给你》正片 02:20</b></a> · <a href="https://jjgs9527.github.io/clip-master-9527-open/film/#trailer">预告 00:30</a> · <a href="https://jjgs9527.github.io/clip-master-9527-open/#tour">操作演示 10:27</a>
</p>

<p align="center">
  <a href="https://jjgs9527.github.io/clip-master-9527-open/">中文主页</a> · <a href="https://github.com/JJGS9527/clip-master-9527-open/wiki"><b>Wiki 使用手册</b></a> · <a href="docs/codex-plugin.md"><b>安装 Codex 插件</b></a> · <a href="https://github.com/JJGS9527/clip-master-9527-open/releases/tag/v0.1.9">v0.1.9</a> · <a href="LICENSE"><code>GPL-3.0-only</code></a>
</p>

**剪辑高手9527 开源版**（ClipMaster9527 Open）是免费的 Windows x64 多轨视频编辑器。你可以手动剪片、配音、做动画，也能通过 [`原生 MCP`](#agent) 让 Codex 等 AI 助手调整镜头和字幕，再回到时间线上精修。

[**下载便携版**](https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.9/ClipMaster9527Open-0.1.9-Windows-x64.zip) 后[完整解压](docs/portable.md)，双击 `ClipMaster9527Open.exe`，`无需注册，无需卡密`。包内含 FFmpeg 和 [659 条样片](#samples)，涵盖 [36 组、657 种剪辑风格](docs/style-counts.md)。大型模型和外部软件[按需配置](docs/setup.md)。付费云服务由服务商单独收费。

**v0.1.9 · 增量更新与猪大山配音**　正在用官方 0.1.8 的用户，可下载[更新工具](https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.9/ClipMaster9527OpenUpdater.exe)和[增量包](https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.9/ClipMaster9527Open-0.1.8-to-0.1.9.kbu)，按[升级说明](docs/portable.md)操作。新版从「帮助 → 软件更新」检查、续传和导入补丁，安装前会请求保存。TTS 音色库可搜索“猪大山”试听，生成新台词需单独安装语音模型。

**剪辑与插件**　[分层剪辑和多时间线](docs/editing-layers.md) · [更新说明](docs/updates.md) · [更新包发布说明](docs/program-updates.md) · [本地 Codex 插件 1.3.0](docs/codex-plugin.md)

可以在时间线上分别调整文字、图形和三维模型，拆开封面图层，或让多个工作流分别处理不同视频。新增纯算法抠像，本地模型会根据可用内存和显存排队。

**v0.1.5 · 剪完，直接拿到上传资料**
AI 导出后，内置对话和 MCP 会按成片给出标题、简介、封面和视频的完整路径。把路径粘进文件选择框就能手动上传。账号管理和自动发布默认关闭。

这版还加入了逐词高亮、头部锁定运镜和「蓝纸片场」。打开便携包的「风格包」目录，拖入素材库即可试用。用源码开发时，可以在 [Codex 工作台](scripts/codex-panel/README.md) 里边聊边剪。

[查看版本更新](docs/updates.md)　·　[看蓝纸片场样片](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#gsmotion/bluepaper)　·　[单独下载风格包](https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.9/Bluepaper-1.0.2.GSmotion)

<p align="center">
  <a href="#workbench">功能手册</a>　<a href="#editions">版本对比</a>　<a href="#support">支持与关注</a>　<a href="#start">源码</a>
</p>

<a id="film"></a>

## 下一帧 交给你

[![观看开源宣传片《下一帧交给你》，2 分 20 秒，含中文配音和字幕](docs/film/cover.webp)](https://jjgs9527.github.io/clip-master-9527-open/film/)

滑板刚刚离地，「起飞」两个字应该什么时候出现？看 Codex 通过原生 MCP 把字幕提前六帧，画面保持原样。再用同一段试色对比八种剪法，听听剪辑高手的「清亮女声」如何给这支片子配音。

[**观看正片**](https://jjgs9527.github.io/clip-master-9527-open/film/)　·　[30 秒预告](https://jjgs9527.github.io/clip-master-9527-open/film/#trailer)　·　[MP4 下载](https://jjgs9527.github.io/clip-master-9527-open/film/full.mp4)　·　[中文字幕](docs/film/full.srt)　·　[素材与配音来源](docs/film/credits.md)

<details>
<summary><b>操作演示《从第一剪到成片》 · 10 分 27 秒 · 展开查看 15 章目录和 16 秒动图</b></summary>

[![《从第一剪到成片》无声预览，含分屏、滑板卡点、人像和三维动画。点击播放有声版。](docs/media/preview.gif)](https://jjgs9527.github.io/clip-master-9527-open/#tour)

[**从第一剪到成片**](https://jjgs9527.github.io/clip-master-9527-open/#tour)　·　10 分 27 秒　·　软件内「清亮女声」解说　·　中文字幕

部分转场和卡点示例含快切与闪光。点击时间可直接跳到对应章节。

| 时间 | 画面与操作 |
|:---|:---|
| [00:00](https://jjgs9527.github.io/clip-master-9527-open/?t=0) | 同一段试色，什么时候该切到特写？ |
| [00:20](https://jjgs9527.github.io/clip-master-9527-open/?t=20.5) | Codex 导入滑板视频，把「起飞」提前六帧 |
| [01:08](https://jjgs9527.github.io/clip-master-9527-open/?t=68.7083) | 从空白工程铺出多轨，给冲浪镜头加推近曲线 |
| [01:56](https://jjgs9527.github.io/clip-master-9527-open/?t=116.1667) | 逐词找字幕，试听清亮女声，移动钢琴卷帘里的音符 |
| [02:45](https://jjgs9527.github.io/clip-master-9527-open/?t=165.5417) | 对照技能 1 的八种构图 |
| [03:35](https://jjgs9527.github.io/clip-master-9527-open/?t=215.7083) | 滑板卡点、信息图解和动态文字 |
| [04:26](https://jjgs9527.github.io/clip-master-9527-open/?t=266.625) | 用角色、地图和数据讲故事 |
| [05:04](https://jjgs9527.github.io/clip-master-9527-open/?t=304.875) | 片头、转场和聊天对话 |
| [05:56](https://jjgs9527.github.io/clip-master-9527-open/?t=356.875) | 让遮罩、小窗和商品特写跟着节拍走 |
| [06:45](https://jjgs9527.github.io/clip-master-9527-open/?t=405.375) | Vlog、旁人插话的剪前剪后、室内漫游 |
| [07:43](https://jjgs9527.github.io/clip-master-9527-open/?t=463.1667) | 用同一张脸比较美颜、彩妆和趣味变脸 |
| [08:12](https://jjgs9527.github.io/clip-master-9527-open/?t=492.625) | 3D 摄像机、逐帧手绘与动效设计 |
| [08:39](https://jjgs9527.github.io/clip-master-9527-open/?t=519.4167) | 配置实验功能，检查画面并导出 |
| [09:19](https://jjgs9527.github.io/clip-master-9527-open/?t=559.0417) | 对比两版技能和代码规模 |
| [09:46](https://jjgs9527.github.io/clip-master-9527-open/?t=586.375) | 支持开发、关注教程与素材署名 |

[下载 1080p（340 MiB）](https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.3/ClipMaster9527Open-0.1.3-Tour-1080p.mp4)　·　[保存 720p（82 MiB）](https://jjgs9527.github.io/clip-master-9527-open/media/tour.mp4)　·　[SRT](docs/media/tour.zh-CN.srt)　·　[WebVTT](docs/media/tour.zh-CN.vtt)　·　[逐镜清单](docs/media/tour-shots.csv)　·　[素材来源](docs/media/SOURCES.md)

</details>

<a id="agent"></a>

## 用 `原生 MCP` 连接 AI 助手

> 把「起飞」这条字幕提前 6 帧，时长不变。别动视频轨，改完给我看一帧预览。

<a href="https://jjgs9527.github.io/clip-master-9527-open/#mcp"><picture><source media="(max-width: 640px)" srcset="docs/media/readme/mcp-small.webp"><img src="docs/media/readme/mcp.webp" width="100%" alt="看 Codex 实机录屏。30 fps 工程里，字幕从第 416 帧移到第 410 帧，长度仍为 37 帧。"></picture></a>

[**播放 20.5 秒实录**](https://jjgs9527.github.io/clip-master-9527-open/#mcp)　·　[工具调用](docs/mcp.md#trial)　·　[实机原图](docs/media/mcp/final.webp)

在这段实录里，Codex 按脚本导入滑板素材、截帧、加字幕，再把字幕从第 **416** 帧移到第 **410** 帧。30 fps 下正好提前 **0.2 秒**，字幕仍长 37 帧。想再晚一点出现，直接拖动字幕就行。

**[通过 GitHub 插件市场安装剪辑高手9527](docs/codex-plugin.md)**，同一个 Codex 插件支持开源版和专业版。打开编辑器后，插件可自动开启 MCP 并选用全部工具。在 Windows 本地会话中试试“用剪辑高手检查当前时间线，先不要改动”。

手动接入其他客户端时，打开 `设置 → MCP 接口（外部 Agent）`，开启本机服务，生成对应客户端的配置。首次连接，建议先让助手读取时间线、核对帧率，再尝试修改。

[Codex](docs/mcp.md#codex)　·　[豆包电脑版](docs/mcp.md#doubao)　·　[WorkBuddy](docs/mcp.md#workbuddy)　·　[Claude Code](docs/mcp.md#claude)

<details>
<summary>客户端实测范围与工具清单</summary>

Codex 的 HTTP 和 STDIO 连接均已实测，滑板示例走 HTTP。豆包电脑版、WorkBuddy 和 Claude Code 已核对配置模板，尚未逐一联机测试。演示脚本指定了调用顺序和切点。

本版随附插件加载后，全量模式实测列出 [289 项工具](docs/reference/mcp.md)。另有 3 项账号工具，单独打开账号管理才会出现。可先用 `read_timeline` 读取编排，再用 `capture_preview` 查看合成帧。

服务默认关闭。连接令牌仅用于本机鉴权，请保存在本机。[连接与权限](docs/mcp.md)　·　[工具参数 JSON](docs/reference/mcp-index.json)

</details>

<a id="samples"></a>

## 同一段试色，八种剪法

看颜色时，切到唇部特写。想看清手法和讲解者的反应，可以上下分屏，也可以让讲解者留在圆形小窗里。**点击任一封面**，可同步播放原片与成片，也能暂停在同一帧上比较。

<p align="center">
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/broll"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-broll-small.webp"><img src="docs/media/readme/sample-broll.webp" width="23.8%" alt="播放切素材"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/split"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-split-small.webp"><img src="docs/media/readme/sample-split.webp" width="23.8%" alt="播放上下分屏"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/pip"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-pip-small.webp"><img src="docs/media/readme/sample-pip.webp" width="23.8%" alt="播放圆头像"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/behind"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-behind-small.webp"><img src="docs/media/readme/sample-behind.webp" width="23.8%" alt="播放字在人后"></picture></a><br>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/backdrop"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-backdrop-small.webp"><img src="docs/media/readme/sample-backdrop.webp" width="23.8%" alt="播放换背景"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/spotlight"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-spotlight-small.webp"><img src="docs/media/readme/sample-spotlight.webp" width="23.8%" alt="播放压暗描边"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/punch"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-punch-small.webp"><img src="docs/media/readme/sample-punch.webp" width="23.8%" alt="播放推近"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/card"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-card-small.webp"><img src="docs/media/readme/sample-card.webp" width="23.8%" alt="播放包装卡片"></picture></a>
</p>

上面是技能 1「画面设计」的八个样式。再换个题材，听滑板落地有没有踩中鼓点，看一座小岛怎样变成动态图解，或跟着镜头走进客厅。

<p align="center">
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#beatsync/cut"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-beat-small.webp"><img src="docs/media/readme/sample-beat.webp" width="32%" alt="播放滑板卡点"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#mg-video/isometric"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-mg-small.webp"><img src="docs/media/readme/sample-mg.webp" width="32%" alt="播放动态图解"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#interior-design/style1"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-room-small.webp"><img src="docs/media/readme/sample-room.webp" width="32%" alt="播放室内漫游"></picture></a>
</p>

[**试听 19 位二维主播**](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#character-host/avatar-cartoon-boy)　·　[从一个效果剪成一段视频](docs/skill-film.md)

角色主播里可以分别选择卡通男孩、狐狸、耳机狗、橘猫等角色。先听一段，再用自己的配音试剪。需要把一个效果延伸到整段视频时，选择「成片编排」。只想处理某个镜头时，选择「单独使用」。

[**浏览 38 个样片分组的 659 条样片**](https://jjgs9527.github.io/clip-master-9527-open/showcase.html)　·　[技能索引](docs/editing-skills.md)　·　[素材来源与署名](docs/media/SHOWCASE-SOURCES.md)

在软件里打开 `对话 → 技能与任务`。[36 组剪辑技能](docs/style-counts.md)提供 **657 种剪辑风格**。加上「室内设计」的 1 种行业样式和「去掉旁人说话」的 1 条工具示例，共 659 条样片。部分样片含快切与闪光。

<a id="workbench"></a>

## 试剪《潮汐与星河》

[**实机界面**](https://jjgs9527.github.io/clip-master-9527-open/#windows)　·　[133 条操作说明](https://jjgs9527.github.io/clip-master-9527-open/windows.html)　·　[示例工程](examples/README.md)

1. **选镜头**　把海岸、暮色和夜空拖进[项目面板](docs/guide.md#assets)。在[源预览](docs/guide.md#source)里找到浪花翻白的一帧，标好入点和出点。
2. **铺多轨**　在[时间轴](docs/guide.md#timeline)上拼好画面，把片名放在上方，旁白和配乐分轨。给片名加[关键帧曲线](docs/guide.md#keyframecurve)，让它在落稳前慢下来。
3. **检查成片**　在[节目预览](docs/guide.md#preview)里逐帧看切点，打开[示波器](docs/guide.md#scope)检查浪花的高光。按 `Ctrl+E` 选择[完整合成](docs/guide.md#export)，把字幕、动画和混音一起导出。

<details>
<summary>实机截图与 21 个面板入口</summary>

[![实机工作区，左侧项目素材，中间节目预览，右侧示波器，下方是多轨时间轴。](docs/media/editor.webp)](https://jjgs9527.github.io/clip-master-9527-open/#windows)

在「视图」里恢复或重排面板。下面每个名称都链接到相应步骤。

| 任务 | 打开哪些面板 |
|---|---|
| 导入与选段 | [项目](docs/guide.md#assets) · [外部资产](docs/guide.md#externalassets) · [源预览](docs/guide.md#source) |
| 叠画面、调声音 | [时间轴](docs/guide.md#timeline) · [节目预览](docs/guide.md#preview) · [属性](docs/guide.md#inspector) |
| 镜头运动与调色 | [关键帧](docs/guide.md#keyframes) · [关键帧曲线](docs/guide.md#keyframecurve) · [示波器](docs/guide.md#scope) |
| 人像、包装与转场 | [动效](docs/guide.md#motion) · [视频效果](docs/guide.md#effects) · [贴纸动画](docs/guide.md#stickers) |
| 自制动画 | [动效设计](docs/guide.md#motiondesign) · [手绘动画](docs/guide.md#handanim) |
| 配音与字幕 | [音效](docs/guide.md#sfx) · [字幕](docs/guide.md#subtitles) · [TTS](docs/guide.md#tts) · [AI 音乐](docs/guide.md#music) |
| AI 辅助与封面 | [对话](docs/guide.md#chat) · [AI 画布](docs/guide.md#canvas) · [封面](docs/guide.md#cover) |

[开始页](docs/guide.md#start)　·　[录音、设置与独立窗口](docs/guide.md#settings)　·　[导出](docs/guide.md#export)　·　[操作全表](docs/windows.md)

</details>

### 配音、转写与字幕

<a href="https://raw.githubusercontent.com/JJGS9527/clip-master-9527-open/main/examples/line.wav"><picture><source media="(max-width: 640px)" srcset="docs/media/readme/voice-small.webp"><img src="docs/media/readme/voice.webp" width="100%" alt="同一句旁白的 Kokoro 样例波形与 Whisper 字词时间。落下在 2.23 秒结束，星星从 2.62 秒开始。点击打开图中音频。"></picture></a>

[试听清亮女声](https://jjgs9527.github.io/clip-master-9527-open/media/clear-female.wav)　·　[Kokoro 旁白](https://raw.githubusercontent.com/JJGS9527/clip-master-9527-open/main/examples/line.wav)　·　[字词时间](docs/media/words.json)　·　[配套音效与音乐](#audio-resources)

试着在旁白说到第一个「星」字时切到夜空。图中这句旁白由 Kokoro 合成，用 Whisper 转写后，「落下」在 **2.23 秒**结束，「星星」在 **2.62 秒**开始。中间的 **0.39 秒** 可以留给浪声。介绍片的女声由剪辑台里的 VoxCPM2 合成。

<details>
<summary>TTS 音色、按时间配音与对口型</summary>

[![TTS 工作台、音色库和成片时间线](docs/media/tts.webp)](docs/reference/voice.md)

- **文字变旁白**　在「TTS → 文本」里选引擎、模型和音色。先试一句带多音字或数字的文案，再按模型调语速、情绪或描述。参考录音请使用本人或已获授权的声音。
- **旁白变字幕**　从[转写与字幕](docs/guide.md#subtitles)按词回听，处理停顿、重说、断句和关键词。配音片段可对齐镜头，配乐可以单独调音量和节奏。
- **声音驱动表情**　在人物上方添加实时口型，选人声轨，检查嘴部开合再调下颌和融合区域。[七种模式](docs/reference/face.md)对模型与宿主的要求不同。

本地 audio.cpp 登记了 33 个模型配置，另接入六类云端服务。智谱 GLM 和混元云端 TTS 目前为预留入口。试听音色和合成新文案需要的资源不同，转写与口型也需分别配置。

[声音工作台](docs/reference/voice.md)　·　[按时间配音](https://jjgs9527.github.io/clip-master-9527-open/windows.html?q=按时间配音)　·　[钢琴卷帘与 MIDI](https://jjgs9527.github.io/clip-master-9527-open/windows.html?q=MIDI)　·　[TTS 目录](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=TTS)

</details>

### 美颜、彩妆与趣味变脸

<a href="https://jjgs9527.github.io/clip-master-9527-open/#face"><picture><source media="(max-width: 640px)" srcset="docs/media/readme/face-small.webp"><img src="docs/media/readme/face.webp" width="100%" alt="同一张虚构数字人肖像的实机结果，依次为原图、美颜、日常妆和大眼大嘴。点击拖动对比。"></picture></a>

[**滑动对比**](https://jjgs9527.github.io/clip-master-9527-open/#face)　·　[六张对照图](docs/media/portrait.webp)　·　[29 项参数](docs/reference/face.md)

同一张虚构数字人肖像，可以用两档美颜调肤质，用七项彩妆改唇色和眼妆，或用 19 种趣味变脸改变五官比例。图里的「大眼大嘴」只调整脸部形状，保留人物身份。另有一项实时口型，可随人声驱动。

### 手绘、动效与三维合成

<p align="center">
  <a href="docs/guide.md#handanim"><img src="docs/media/hand.webp" width="48.5%" alt="逐帧手绘帆船"></a>
  <a href="docs/experiments.md"><img src="docs/media/depth.webp" width="48.5%" alt="在三维空间摆放海岸卡片并移动摄像机"></a>
</p>

在[手绘动画](docs/guide.md#handanim)里逐帧画一艘小船，给海浪单独分层。也可以把两张海岸画面摆进 [3D 合成](docs/experiments.md)，移动摄像机，让前景和远景以不同速度滑过画面。初次使用便携版时，在 `设置 → 实验功能` 里打开手绘或 3D 合成。

<details>
<summary>动效设计、AI 画布与 18 项实验功能</summary>

<p align="center">
  <a href="docs/guide.md#keyframecurve"><img src="docs/media/curve.webp" width="48.5%" alt="关键帧曲线控制推镜和减速"></a>
  <a href="docs/guide.md#canvas"><img src="docs/media/canvas.webp" width="48.5%" alt="AI 画布的参考图和生成节点"></a>
</p>

[动效设计](docs/guide.md#motiondesign)可以制作可复用的标题、图表和动画。[AI 画布](docs/guide.md#canvas)用节点连接参考图、提示词和生成任务。图中演示节点组织，实际生成需要配置服务。

v0.1.9 中有 18 项实验功能定义，设置里可见 17 项。便携版使用全新配置时默认关闭。插件、模型、外部宿主、角色工程和平台授权按功能准备。

- **创作与辅助**　3D 合成、手绘动画、教程录屏、鼠标集群片头、水果助手、快捷工作流。
- **角色动画**　Blender 方块人口播、MetaHuman 数字人主播、Blender 播客表情球、Blender 角色唱歌。AIR SUIT 动捕歌舞 MV 目前隐藏。
- **直播与平台**　AI 剪辑直播、账号管理、自动发布、抖音参考视频下载、抖音助手、鼠标键盘操控。连接真实账号或允许操作桌面前，请核对目标窗口和权限。

[实验功能逐项说明](docs/experiments.md)　·　[设置截图](docs/media/labs.webp)　·　[教程录屏](https://jjgs9527.github.io/clip-master-9527-open/windows.html?q=录屏)　·　[摄像机](https://jjgs9527.github.io/clip-master-9527-open/windows.html?q=摄像机)

</details>

<details>
<summary>动效、转场和参数 · 8,602 条记录</summary>

[本地目录](docs/catalog.html)能按名称、说明和参数筛选。试试查[色度抠像](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?q=fx-chroma)，或比较[两档美颜的瘦脸参数](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?q=美颜%20瘦脸)。展开条目可看默认值、范围、选项和显示条件。

| 画面与文字 | 登记数 | 工作区与工具 | 登记数 |
|---|---:|---|---:|
| [动效](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=动效) | 3,338 | [可停靠面板](docs/guide.md) | 21 |
| [视频效果](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=视频效果) | 3,275 | [快捷键命令](docs/reference/shortcuts.md) | 63 |
| [贴纸](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=贴纸) | 1,054 | [通用技能](docs/skills.md) | 53 |
| [转场](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=转场) | 357 | [MCP 工具，含 3 项可选](docs/reference/mcp.md) | 292 |
| [字幕动画](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=字幕动画) | 69 | [TTS 引擎和模型](docs/reference/voice.md) | 62 |
| [实验功能](docs/experiments.md) | 18 | **共计** | **8,602** |

按 v0.1.9 的注册记录统计，包含预设、无动画选项、隐藏项与预留入口。多个预设可能共用同一个实现。[查看实测范围](docs/validation.md)

</details>

<a id="editions"></a>

## 开源版和专业版怎么选

<a href="docs/editions.md"><picture><source media="(max-width: 640px)" srcset="docs/media/readme/edition-zh-small.svg"><img src="docs/media/readme/edition-zh.svg" width="100%" alt="开源版免费，53 项技能，36 组共 657 种剪辑风格。专业版 198 元，76 项技能，59 组共 1,140 种剪辑风格。点击查看分项对比。"></picture></a>

两个版本都支持多轨剪辑、字幕与配音、人像处理、动画、三维合成和 `原生 MCP`。

- **开源版**　`免费，无需卡密`。共 **53 项技能**。其中 **36 组剪辑技能提供 657 种剪辑风格**，另有 1 组行业剪辑技能和 16 项工具技能。
- **专业版**　`198 元，卡密激活`。共 **76 项技能**，其中 **59 组剪辑技能提供 1,140 种剪辑风格**。新增的 23 组「剪辑师」系列带来 **483 种**剪法，能按题材安排选段、镜头和字幕节奏。

两版还各有 1 种「室内设计」行业样式。计入这项后，开源版共 **658 种**，专业版共 **1,141 种**。[查看每组数量和样片](docs/style-counts.md)

桌面程序源码分别为 1,129,996 行和 1,259,701 行，相差 **129,705 行**。开源版和专业版采用相同的统计范围，只计算代码行。注释、空行、依赖、模型和授权服务不计入总数。

[版本与代码统计](docs/editions.md#size) · [通用技能](docs/skills.md) · [开源版验证记录](docs/validation.md#activation-check)

<a id="support"></a>

## 支持与关注

<a id="audio-resources"></a>

> **抖音粉丝群配套素材**　[无版权音效与音乐（飞书表格）](https://my.feishu.cn/sheets/K5zrsnqLLhrR3NtBpKtcCL0zn9f?from=from_copylink&sheet=0NARaZ)
>
> 使用前请核对所选素材的授权范围和署名要求。

在哔哩哔哩和抖音看**视频与教程**。点击卡片可放大原图，用对应应用扫码。

<p align="center">
  <a href="https://jjgs9527.github.io/clip-master-9527-open/media/community/bilibili.png"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/follow-bilibili-small.webp"><img src="docs/media/readme/follow-bilibili.webp" width="48.5%" alt="哔哩哔哩 · 视频与教程，点击查看原图"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/media/community/douyin.png"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/follow-douyin-small.webp"><img src="docs/media/readme/follow-douyin.webp" width="48.5%" alt="抖音 · 视频与教程，点击查看原图"></picture></a><br>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/media/community/wechat.jpg"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/follow-wechat-small.webp"><img src="docs/media/readme/follow-wechat.webp" width="48.5%" alt="微信公众号 · 更新与版本咨询，点击查看原图"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/media/community/support.png"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/follow-support-small.webp"><img src="docs/media/readme/follow-support.webp" width="48.5%" alt="微信赞赏 · 自愿支持开发，点击查看原图"></picture></a>
</p>

[哔哩哔哩](https://space.bilibili.com/508715752) · [YouTube](https://youtube.com/@daiyude3d?si=EH11Kf9OsTDPoGa3) · [Instagram](https://www.instagram.com/jianjigaoshou9527) · [X](https://x.com/3DDaiyu)

喜欢剪辑高手，欢迎给项目点个 Star，或[提出改进建议](https://github.com/JJGS9527/clip-master-9527-open/issues/new?template=feature.yml)。

也可以选购 **专业版（198 元）** 支持开发。

[`购买请咨询微信公众号`](https://jjgs9527.github.io/clip-master-9527-open/media/community/wechat.jpg)　·　[`微信赞赏仅用于自愿支持`](https://jjgs9527.github.io/clip-master-9527-open/media/community/support.png)

<a id="start"></a>

## 从源码运行

只想剪视频可以直接用 [Windows 便携版](docs/portable.md)。要修改代码或重建示例，请准备 Windows x64、Git、Node.js 24 和 .NET Framework 的 C# 编译器。在可写目录打开 PowerShell，依次执行以下命令。

```powershell
git clone https://github.com/JJGS9527/clip-master-9527-open.git ClipMasterOpen/source
Set-Location ClipMasterOpen/source
npm ci
npm run setup:ffmpeg
npm run build
npm run demo
npm start
```

`setup:ffmpeg` 会下载并校验 FFmpeg 和 FFprobe。按 `Ctrl+O` 打开终端打印的 `人像实验室.jjgs9527`。在 **3.5 秒**降低磨皮强度，在 **8.5 秒**比较眼睛和嘴部比例，再另存工程。工程引用外部媒体，换电脑时请一起保留原片。

[安装与排错](docs/setup.md)　·　[技术架构](docs/technical.md)　·　[插件 SDK](packages/plugin-sdk/README.md)　·　[三个示例工程](examples/README.md)　·　[贡献指南](CONTRIBUTING.md)　·　[项目看板](https://github.com/JJGS9527/clip-master-9527-open/projects)　·　[验证记录](docs/validation.md)

### 许可与素材来源

项目自有源码采用 [`GPL-3.0-only`](LICENSE)。标识、媒体、字体、模型、第三方库和服务的适用条款见 [NOTICE](NOTICE.md) 与 [第三方许可清单](THIRD-PARTY-LICENSES.txt)。

> ‘Horizons’ by [Scott Buckley](https://www.scottbuckley.com.au/library/horizons/) - released under [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/). www.scottbuckley.com.au

介绍片配乐经过截取、电平调整、混音和淡入淡出。海岸、暮色和夜空等影像来自 Pexels 的 Polina、Postcard Pictures、Dom Le Roy 和 Video Fullness。复用前请查阅[介绍片与本页素材来源](docs/media/SOURCES.md)和[样片作者与许可](docs/media/SHOWCASE-SOURCES.md)。

<p align="center">
  <a href="https://jjgs9527.github.io/clip-master-9527-open/">项目主页</a>　·　<a href="https://jjgs9527.github.io/clip-master-9527-open/windows.html">操作手册</a>　·　<a href="https://jjgs9527.github.io/clip-master-9527-open/catalog.html">功能目录</a>　·　<a href="https://github.com/JJGS9527/clip-master-9527-open/issues/new/choose">反馈问题</a>
</p>

</div>
