# 《剪辑高手9527 · 开源版介绍》素材来源与复现

[回到仓库](../../README.md) · [播放介绍片](https://jjgs9527.github.io/clip-master-9527-open/) · [中文字幕](tour.zh-CN.srt) · [下载记录与完整散列](sources.csv)

本片为本次开源发布重新制作。2026 年 12 月 22 日晚下载素材，23 日完成剪辑、合成与复核，时间按 UTC+8 记录。成片 02:34.250，1920 × 1080，24 fps，H.264 / AAC 立体声，共 3,702 帧、9 章。动态预览、封面与站点截图取自同一批制作文件。

[查看 38 个剪辑技能的 640 条样片和素材出处](SHOWCASE-SOURCES.md)　·　[本次软件内清亮女声样句](clear-female.wav)　·　[参考声音记录](../../apps/desktop/resources/mg/voices/README.md)

## 四段影像

四段均为本次从 Pexels 新下载的原始素材，没有使用旧样片。请到下方作者页核对版本与 [Pexels License](https://www.pexels.com/license/)。链接指向作品详情页。[CSV](sources.csv) 另列当时实际下载的文件地址、时间、字节数与 SHA-256。仓库提供编辑后的介绍片和部分界面画面，原始素材请从来源获取。

| 工程所用文件名 | 作品与作者 | 实测格式 | 在 15.5 秒示例时间线中的位置 | 介绍片用途 |
|---|---|---|---|---|
| `7587022.mp4` | Polina · [Drone Footage of a Sea Coast](https://www.pexels.com/video/drone-footage-of-a-sea-coast-7587022/) | 1920 × 1080，30 fps | 00:00.00–00:04.20 | 开场浪花、项目面板、片头、摄像机空间层 |
| `6255800.mp4` | Postcard Pictures · [Time Lapse Video of the Sky](https://www.pexels.com/video/time-lapse-video-of-the-sky-6255800/) | 1920 × 1080，24 fps | 00:04.20–00:07.90 | 暮色、天空延时、旁白后半句和时间线回放 |
| `5837931.mp4` | Dom Le Roy · [Night Sky Timelapse](https://www.pexels.com/video/night-sky-timelapse-5837931/) | **1280 × 720**，30 fps | 00:07.90–00:10.80 | 蓝调夜空过渡、时间线与片尾成片片段 |
| `13384219.mp4` | Video Fullness · [Time Lapse of a Starry Night Sky](https://www.pexels.com/video/time-lapse-of-a-starry-night-sky-13384219/) | 1920 × 1080，25 fps | 00:10.80–00:15.50 | 星空、树梢暗部、示波器和仓库结尾 |

第三段的下载链接文件名写有 1920 × 1080，实际解码尺寸为 1280 × 720。此处按媒体流记录。示例将画面统一到 1080p / 30 fps，截取、重排、叠加动效与字幕，部分切点使用叠化和柔光转场。介绍片还使用分栏、局部放大、界面演示与重新编排的镜头。摄像机演示的试拍工程曾从第一段抽取静帧，公开的 `depth.json` 直接引用同一原片。

## 音乐与声音

> 'Horizons' by Scott Buckley - released under CC-BY 4.0. www.scottbuckley.com.au

- **音乐**　Scott Buckley 的 [Horizons](https://www.scottbuckley.com.au/library/horizons/)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。本次新下载为 `Horizons.mp3`。介绍片从原曲约 7.5 秒处截取连续配乐，调整音量，在解说出现时降低背景电平，首尾淡入淡出，混为 48 kHz 立体声并转码。示例项目另从原曲开头铺底。复用音乐时请保留作者、曲名、网址、许可和改动说明。
- **旁白**　原创中文稿，用本次下载的 [Kokoro v1.1-zh](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh) 和 [sherpa-onnx](https://k2-fsa.github.io/sherpa/onnx/tts/pretrained_models/kokoro.html) 离线合成。主讲音色 ID 为 37，旅行样句为 24。修正多音字、切除首尾空白、调整电平并重采样。模型页标注 Apache-2.0，模型包未随仓库上传。
- **例句**　[示例音频](../../examples/line.wav) 为“当最后一朵浪花落下，星星就亮了”。[`转写时间`](words.json) 由本机开源版使用 Whisper 对这段合成音频实测获得。初次误读“落下”后修正了合成词典，重新合成、识别和剪辑。
- **试听库**　[七段合成示例](../../apps/desktop/resources/mg/voices/README.md) 用同一套新下载模型生成。没有使用以前的私有参考录音，也没有克隆真人声音。

## 数字人、界面和字体

| 元素 | 由来与加工 |
|---|---|
| [虚构数字人肖像](../../examples/presenter.png) | 本次使用 OpenAI 图像生成工具创作的虚构成年女性正面肖像。没有导入真人照片。六张对比帧来自软件真实识别和合成。她作为人像处理示例出现，没有表演解说口型。 |
| [应用图标](../../apps/desktop/build/icon.png) 与操作界面 | 项目自有标识。录制开源版真实 Electron 窗口，使用隔离配置。录屏展示项目素材、合成回放、曲线、音色库、动效文档、3D、手绘、对话与导出等。窗口有裁切、放大、标注和加速。 |
| 图形和动画 | 本次编排的片头、章节、色块、时间标尺、参数与字幕。片中“按词回听”按真实时间数据重新绘制。手绘帆船用本应用的画笔逐笔绘制。动效面板展示的[可编辑文档](../../examples/tides.motion.json)来自该面板。 |
| [Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc) 与 [Inter](https://github.com/google/fonts/tree/main/ofl/inter) | 从 Google Fonts 仓库新下载，用于介绍片标题、字幕和英文标签。各目录含 OFL 许可。介绍片只含渲染后的字形，不提供这两份原始字体文件。 |
| 合成与编码 | 软件导出和实机录屏提供镜头，独立的 Node Canvas 制作程序完成介绍片排版、时间编排与字幕，FFmpeg 完成转码、混音封装和章节写入。片中没有演示真实平台发布、付费生成或后台账号操作。 |

## 在自己的电脑上还原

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

介绍片 SHA-256 为 `8f3551c2f29a7b630027009eed769ff47bfcf5349a8dd6d69d886c84c147253c`。

## 原生 MCP 实测与支持入口

- [滑板上轨、字幕移动实录](mcp/codex-demo.mp4)和[接入教程](../mcp.md)来自开源版实机操作。以 24 fps 保留连续采集的时序，按原帧间隔补帧，裁去最后的本机保存路径。演示素材为 [Ali Alcántara · Man Jumping on Skateboard on Pavement in Park](https://www.pexels.com/video/man-jumping-on-skateboard-on-pavement-in-park-13184992/)，按 [Pexels 许可](https://www.pexels.com/license/)用于剪辑与操作示范。下载的原片 SHA-256 为 `d50aee2d096475a0dc18e2cf832055508e1757a394575753a137d61b81f096e3`。实录 SHA-256 为 `317c3fb79dc987a656514ff394d1ce1a0ade3f9aa0036bfdd73dd0168800cf9a`。
- 四张二维码由项目作者提供，用于展示哔哩哔哩、抖音、公众号和自愿赞赏入口。以[版本与支持页](../editions.md)中的原图为准。所有社交链接均由项目作者指定。
