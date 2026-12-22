# 三个可以重剪的示例

[仓库首页](../README.md) · [安装](../docs/setup.md) · [观看介绍片](https://jjgs9527.github.io/clip-master-9527-open/) · [完整素材出处](../docs/media/SOURCES.md)

下列命令都在仓库根目录运行。它们读取模板，核验媒体文件，把本机路径写进仓库旁的 `示例工程`。工程文件以 `.jjgs9527` 结尾，按 `Ctrl+O` 打开。模板中的相对路径需要由命令补全。

| 工程 | 尺寸 / 帧率 / 时长 | 可以改什么 |
|---|---|---|
| [人像实验室](portrait.json) | 1080 × 1080，30 fps，15 秒 | 一张肖像在六个区间重复使用。第一段为原图，后五段叠加人脸效果。 |
| [潮汐与星河](tides.json) | 1920 × 1080，30 fps，15.5 秒 | 四段原片、一个标题动效、两段字幕、一句配音和一条音乐。 |
| [海岸推镜](depth.json) | 1920 × 1080，30 fps，15.5 秒 | 把开场的海岸和标题变成复合片段，在独立 3D 合成里调整空间层与摄像机。 |

## 从一张肖像开始

```powershell
npm run demo
npm start
```

打开 `人像实验室.jjgs9527`，每段 75 帧。先在 1 秒处看原图，3.5 秒调整美颜，6 秒比较口红和腮红。8.5、11、13.5 秒观察大眼大嘴、歪嘴、压扁。完整说明见[人脸参数](../docs/reference/face.md)。[肖像](presenter.png)是为本次介绍新生成的虚构人物，工程不带个人识别缓存。

[![实机合成的六帧对比](../docs/media/portrait.webp)](https://jjgs9527.github.io/clip-master-9527-open/#face)

## 重剪海岸与星空

1. 从[来源文档](../docs/media/SOURCES.md)中提供的作者链接获取素材，在自己的素材目录中按下表命名。请核对许可与版本。
2. 保持五份文件在同一层。使用 [media.json](media.json) 或 [下载记录](../docs/media/sources.csv) 中的 SHA-256 核对原下载件。仓库里已经有合成音频 [line.wav](line.wav)。
3. 运行下方命令，把路径改为实际目录。省略目录时，脚本从本仓库的 `examples/media/` 查找。

| 文件 | 作者 | 进入主时间线的帧（从 0 开始） | 用途 |
|---|---|---:|---|
| `7587022.mp4` | Polina | 0 | 海岸和浪花 |
| `6255800.mp4` | Postcard Pictures | 126 | 暮色延时 |
| `5837931.mp4` | Dom Le Roy | 237 | 蓝调夜空 |
| `13384219.mp4` | Video Fullness | 324 | 星空和树梢 |
| `Horizons.mp3` | Scott Buckley | 0 | 音乐铺底，截取前 465 帧对应时段 |
| `line.wav` | 本次新合成的中文例句 | 86 | 123 帧人声，与两段字幕对齐 |

```powershell
npm run demo:tides -- "D:\素材\潮汐"
npm run demo:depth -- "D:\素材\潮汐"
npm start
```

**试剪一**　在《潮汐与星河》的 V2 轨找到开场大字，改标题，打开关键帧和曲线观察片名进入画面的过程。字幕在第 85 帧开始，第 158 帧切到下半句。对照[转写时间](../docs/media/words.json)和人声波形，试试让第二句提前或延后两帧。[下三分之一标题](tides.motion.json)是另附的动效设计文档，供阅读或改写。

**试剪二**　在「设置 → 实验功能」启用 3D 合成。打开《海岸推镜》，进入开头 126 帧的复合片段。先只移动摄像机，再调整标题平面与海岸平面的距离。回到主时间线，看第一个切点附近的构图。确认以完整合成方式导出。

[![三维合成与摄像机视口](../docs/media/depth.webp)](../docs/experiments.md)

两个风景工程是介绍片里的实机示例。完整的 10 分 27 秒介绍片还包含软件界面录制、章节编排、讲解与片尾署名，见[制作记录](../docs/media/SOURCES.md)。

## 文件处理

- 脚本[读取模板并校验](../scripts/examples.mjs)。已有同名工程时保留原件。要重新生成，请先将原件另存到其他位置，再让原文件名空出来。
- 若服务商更换了转码文件，脚本会提示版本不一致。先检查原片时长、帧率、分辨率和内容。确认有权使用后，可在个人副本中按新版本更新素材清单和切点。
- 这些工程按路径引用原片。移动工程时带上所有引用的输入文件。重新生成时仍要使用对应版本的原始下载件。
- 公开自己的成片前，请核对音乐和影像许可，保留需要的署名和改动说明。`‘Horizons’ by Scott Buckley - released under CC-BY 4.0. www.scottbuckley.com.au`　[音乐原页](https://www.scottbuckley.com.au/library/horizons/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
