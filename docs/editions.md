# 选开源版还是专业版

[回到首页](../README.md)　·　[剪辑技能与工具技能](skills.md)　·　[`原生 MCP`](mcp.md)　·　[代码规模](#size)　·　[支持与关注](#support)

**开源版** `免费，无需注册和卡密`。 想用多轨剪辑、字幕、动效、人像、配音、三维合成或外部 Agent，可以从开源版开始。模型、素材和宿主环境按功能准备。

**专业版售价 198 元**，包含开源版的 53 项技能，另有 23 项「剪辑师」系列技能。它适合想在现有工具之外，直接选用更多成套剪法的创作者。例如，同一段素材里，哪里该换取景、什么时候突出重点词、音画如何衔接，可以交给一套剪辑师风格来编排，再回到时间线调整。专业版使用独立的商业授权，购买事宜请通过下方公众号咨询。

| 项目 | 开源版 | 专业版 |
|---|---|---|
| 软件价格 | **免费** | **198 元** |
| 激活方式 | `无需卡密` | `卡密激活` |
| 多轨剪辑、关键帧、声音、动效、导出 | 支持 | 支持 |
| 美颜、彩妆、趣味变脸与对口型 | 支持 | 支持 |
| 转写、TTS、音乐、AI 画布 | 支持 | 支持 |
| `原生 MCP` 服务 | 可开启 | 可开启 |
| 剪辑风格 | **36 组，657 种** | **59 组，1,140 种** |
| 其中「剪辑师」系列 | 无 | 23 组，483 种 |
| 行业剪辑（室内设计） | 1 组，1 种 | 1 组，1 种 |
| 含行业样式的风格合计 | **658 种** | **1,141 种** |
| 工具技能 | 16 项 | 16 项 |
| 内置技能合计 | **53 项** | **76 项** |
| 桌面源码 | 本仓库，`GPL-3.0-only` | 闭源 |
| 默认工程扩展名 | `.jjgs9527` | `.jjgs9527` |

**一组技能里可以有多种风格。** 例如「画面设计」算 1 项技能，包含切素材、上下分屏、圆头像等 8 种风格。开源版的 53 项技能由 36 组剪辑技能、1 组行业技能和 16 项工具组成。专业版再加 23 组「剪辑师」系列，其中 21 组为编号剪辑师，2 组为重制版。

[逐组查看开源版的 657 种剪辑风格](style-counts.md) · [浏览全部样片](https://jjgs9527.github.io/clip-master-9527-open/showcase.html) · [两版汇总数据](reference/edition-counts.json)

[实验功能](experiments.md)按设置与依赖启用。两个版本使用云模型、第三方接口或专用素材时，都要看所选服务与资源的授权和计费方式。编辑器里的 MCP 访问令牌用来保护本机工程，随时可以重新生成。开源版本地剪辑没有激活、扣次或倒计时流程。

<a id="size"></a>

## 代码规模怎样比较

按相同范围统计两个版本的桌面程序。只计算代码行，空行和注释行单列。**开源版 1,128,656 行，专业版 1,258,347 行**。两者相差 129,691 行、410 个源码文件。开源版代码行数为专业版的 **89.69%**。这个比例只反映代码规模，不能据此推算功能覆盖率或剪辑质量。

| 源码范围 | 开源版文件 | 开源版代码行 | 专业版文件 | 专业版代码行 |
|---|---:|---:|---:|---:|
| 桌面应用 | 1,289 | 401,868 | 1,577 | 497,520 |
| 共享引擎与 SDK | 1,020 | 643,652 | 1,128 | 670,254 |
| 动效运行时与组件 | 97 | 80,302 | 106 | 86,981 |
| 内置插件 | 12 | 2,834 | 17 | 3,592 |
| **桌面合计** | **2,418** | **1,128,656** | **2,828** | **1,258,347** |
| 另计授权组件与配套服务 | 0 | 0 | 45 | 6,539 |
| 扩大范围后的合计 | 2,418 | 1,128,656 | 2,873 | 1,264,886 |

<details>
<summary>统计日期、口径和复算方法</summary>

- 2027 年 1 月 2 日（UTC+8）统计开源版 v0.1.8 与同期专业版。使用 [cloc 2.12](https://github.com/AlDanial/cloc/releases/tag/v2.12) 及同一份[计数脚本](../scripts/count-source.mjs)，[查看两版统计结果](reference/edition-counts.json)。专业版只提供汇总数据。
- 桌面程序统计 `apps/desktop/src`、共享包的 `src`、`apps/desktop/resources/mg/kit` 和动效运行时入口、`plugins`。授权组件及配套服务单独列示。
- 只按脚本指定的扩展名计数。跳过依赖、构建输出、测试目录和测试文件、压缩代码、两份大型数据表、文档、样片、模型与下载缓存。不把仓库体积当作代码量。
- 开源版桌面范围另有 107,614 行注释、49,366 行空白。专业版桌面范围另有 115,223 行注释、53,694 行空白。`cloc` 的语言识别与版本会影响结果。

安装 cloc 后在仓库根目录执行。也可以把 `perl` 和本机 `cloc-2.12.pl` 路径作为两个参数传给脚本。

```powershell
node scripts/count-source.mjs cloc
```

</details>

<a id="support"></a>

## 支持与关注

喜欢剪辑高手，欢迎给项目点个 Star，或[提出改进建议](https://github.com/JJGS9527/clip-master-9527-open/issues)。

也可以选购 **专业版（198 元）** 支持开发。

[`购买请咨询微信公众号`](https://jjgs9527.github.io/clip-master-9527-open/media/community/wechat.jpg)　·　[`微信赞赏仅用于自愿支持`](https://jjgs9527.github.io/clip-master-9527-open/media/community/support.png)

在哔哩哔哩和抖音看**视频与教程**。点击卡片可放大原图，用对应应用扫码。

<p align="center">
  <a href="https://jjgs9527.github.io/clip-master-9527-open/media/community/bilibili.png"><picture><source media="(max-width: 700px)" srcset="media/readme/follow-bilibili-small.webp"><img src="media/readme/follow-bilibili.webp" width="48.5%" alt="哔哩哔哩 · 视频与教程，点击查看原图"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/media/community/douyin.png"><picture><source media="(max-width: 700px)" srcset="media/readme/follow-douyin-small.webp"><img src="media/readme/follow-douyin.webp" width="48.5%" alt="抖音 · 视频与教程，点击查看原图"></picture></a><br>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/media/community/wechat.jpg"><picture><source media="(max-width: 700px)" srcset="media/readme/follow-wechat-small.webp"><img src="media/readme/follow-wechat.webp" width="48.5%" alt="微信公众号 · 更新与版本咨询，点击查看原图"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/media/community/support.png"><picture><source media="(max-width: 700px)" srcset="media/readme/follow-support-small.webp"><img src="media/readme/follow-support.webp" width="48.5%" alt="微信赞赏 · 自愿支持开发，点击查看原图"></picture></a>
</p>

[哔哩哔哩](https://space.bilibili.com/508715752) · [YouTube](https://youtube.com/@daiyude3d?si=EH11Kf9OsTDPoGa3) · [Instagram](https://www.instagram.com/jianjigaoshou9527) · [X](https://x.com/3DDaiyu)

## 软件里的入口

宽屏点击菜单栏的「支持与关注」，较窄的窗口可以从「帮助 → 支持与关注」或「关于」进入。点任一张图片查看大图，按 Esc 返回，再按一次退出。二维码和说明随开源版保存在本机。点外部链接才打开浏览器。

![开源版支持与关注窗口，含四张原图、频道链接、版本和样片入口](media/community.webp)

[准备运行环境](setup.md)　·　[查看许可](../LICENSE)　·　[第三方组件和资源说明](../NOTICE.md)
