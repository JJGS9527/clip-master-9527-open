# 剪辑高手9527 开源版 v0.1.5

[下载 Windows x64 便携版](https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.5/ClipMaster9527Open-0.1.5-Windows-x64.zip)　·　[版本校验与源码](https://github.com/JJGS9527/clip-master-9527-open/releases/tag/v0.1.5)　·　[中文首页](../README.zh-CN.md)

## 剪完后，直接复制上传资料

在内置 AI 对话里，或者在连接了原生 MCP 的客户端里，试着说一句话。

> 把这一段剪到 20 秒，逐词点亮字幕。导出横屏和竖屏两条时间线，各写一份标题和简介。把封面和成片地址分行给我，我自己上传。

每条成功导出的成片都有一份独立的资料。标题和简介可以粘进发布页。每种比例的封面和视频各有一行本机绝对路径，可以直接粘进文件选择框。没有生成的文件会标明原因。视频旁边的同名 `.publish.json` 文件保留对应文案。

- 已经在工程里设计好的封面可以随成片一起导出。默认开启 AI 封面设计时，先按设置里的比例完成设计。关闭自动设计、又没有现成封面时，可从成片提取备用封面。明确跳过封面时不会自动补一张。
- 标题、简介、话题不带素材网址、下载地址或本地素材路径。必要署名保留为文字，原始链接单独放在来源文档里。
- 账号管理和自动发布默认关闭。升级时旧版这两项授权不会自动沿用。关着时不收片、不查账号、不运行发布队列。剪片、写文案和导出都不等于授权发布。

开发者可以直接读 `export_video` 返回的 `manualUpload`。单条使用 `publishTitle` 和 `publishDescription`，批量使用 `publishCopies`，每项包含 `timelineId`、`title`、`description`。单次导出可以设置 `outputDir` 和 `audioBitrate`。[查看工具索引](reference/mcp.md)

## 把一句话做成一段演示

[![蓝纸片场的时间线示范](media/skills/gsmotion/bluepaper.webp)](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#gsmotion/bluepaper)

「蓝纸片场」把讲解变成蓝底大字、分层纸景和操作示意。样片讲视差时，树比远山移动得快。讲剪辑点时，小摄影师把时间线放大。

1. 在解压目录打开「风格包」，把 `蓝纸片场.GSmotion` 拖进素材库。也可[单独下载](https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.5/Bluepaper-1.0.2.GSmotion)。
2. 在时间线上准备带转录的原片或不重叠的字幕。打开「AI 剪辑风格」，选择「蓝纸片场」和编排依据。
3. 选择保留真人镜头或「全演示动画」，点「预演编排」。核对台词和画面，另存工程后再应用到时间线。

[风格说明与源码](../scripts/gsmotion/styles/bluepaper/README.md)　·　[浏览 659 条剪辑样片](https://jjgs9527.github.io/clip-master-9527-open/showcase.html)

## 手动剪辑新增了什么

| 入口 | 新增 | 可以试试 |
|---|---:|---|
| 视频效果 | 48 | 用头部锁定稳定构图，用圆形遮罩聚焦主体。在分层文字效果里调整前景和背景的关系。 |
| 动效 | 22 | 把重点词、滚轮填空句、甩入字卡或演算标注单独放到轨道上。 |
| 贴纸 | 22 | 16 张法律主题贴纸和 6 张表情贴纸，可调颜色、位置和动作。 |
| 字幕动画 | 1 | 在字幕面板选「逐词高亮」，让当前读到的词依次亮起。 |

[按名称和参数查找](https://jjgs9527.github.io/clip-master-9527-open/catalog.html)　·　[窗口操作指南](guide.md)

多图版式可以把前面的素材位留空。例如三格画面只给右侧和底图指定片段时，两个绑定都会保留。

## 在 Codex 里操作同一个编辑器

使用 Windows 源码环境，装好依赖和 FFmpeg 后运行 `npm run codex:panel`。用本机浏览器或支持本地网页的 Codex 面板打开返回的 `panel_url`。可以手动剪切、拖动、打字，也可以用 MCP 继续操作。链接含当前工作台的临时访问凭据，请勿分享。

工作台使用独立的工程、配置和端口。它是源码开发入口。用便携版时，可直接在「设置 → MCP 接口」连接 Codex、豆包、腾讯 WorkBuddy 或 Claude Code。外部定位播放头时，播放中的预览会停在目标帧。时间线录制和屏幕录制可选 30 或 60 帧每秒。

[工作台命令与自检](../scripts/codex-panel/README.md)　·　[原生 MCP 接入指南](mcp.md)

## 两个版本的范围

开源版保留 53 项通用技能，采用 GPL-3.0-only，无需卡密。专业版另含 22 项剪辑师系列技能。开源版没有这套技能的自动编排、专属工具和样片。通用手动效果可以在时间线上独立使用。

[版本与代码规模](editions.md)　·　[验收记录](validation.md)　·　[安装和升级](portable.md)
