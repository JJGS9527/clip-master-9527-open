# 许可与资源边界

**剪辑高手9527 · 开源版 0.1.6**　[源码与构建](README.md) · [安装说明](docs/setup.md) · [介绍片来源](docs/media/SOURCES.md)

项目自有源码采用 **GPL-3.0-only**，许可全文见 [LICENSE](LICENSE)。根包、桌面应用和七个内部工作区包使用同一 SPDX 标识。保留各文件中的第三方署名、许可与上游声明。此处的代码许可不替代独立素材、字体、商标、第三方运行时、模型或云服务的条款。

## 这份源码包含什么

| 内容 | 来源、许可或使用说明 |
|---|---|
| 主程序与开发工具 | [桌面应用](apps/desktop)、[七个工作区包](packages)、[扩展](plugins)、[脚本](scripts)。源码与构建说明可用于检查、修改和重建。 |
| npm 与原生依赖 | [锁文件](package-lock.json)列出版本。[第三方组件清单](THIRD-PARTY-LICENSES.txt)来自完整运行环境，含需另外安装的组件及许可正文。清单中的“随包”指完整发行环境。源码仓库不含 `node_modules`、完整引擎库或 Windows 安装程序。 |
| 动效与场景 | [卡片](apps/desktop/resources/mg/cards/NOTICE.md)、[风格和示例](apps/desktop/resources/mg/styles/NOTICE.md)、[材质纹理](apps/desktop/resources/mg/textures/NOTICE.md)、[HyperFrames 示例](apps/desktop/resources/mg/examples/NOTICE-hyperframes.txt)。其中第三方文件沿用原有署名及许可。 |
| 地球、行星与室内场景 | [NASA 地球影像](apps/desktop/resources/mg/assets/earth/README.txt)、[Solar System Scope 纹理](apps/desktop/resources/mg/assets/planets/README.txt)、[室内模型和环境贴图明细](apps/desktop/resources/interior/kb_interior/sources.json)。Planet textures © Solar System Scope (solarsystemscope.com), CC BY 4.0, based on NASA imagery. |
| 图标、字体与品牌 | [应用图标](apps/desktop/build/icon.png)用于识别本项目。[标识字形来源](apps/desktop/build/logo-font/来源说明.md)、[AI 服务标志](apps/desktop/resources/mg/assets/ailogos/NOTICE.txt)、[Tabler 许可](apps/desktop/resources/visual/Tabler-LICENSE.txt)。第三方商标归各自权利人。 |
| 本地分析模型 | [YuNet](apps/desktop/resources/mg/models/yunet/LICENSE)、[Face Mesh](apps/desktop/resources/mg/models/facemesh/README.txt)、[PP-OCRv4](apps/desktop/resources/mg/models/ppocr/README.txt)、[Beat This!](apps/desktop/resources/mg/models/beat-this/README.txt)。许可文件保留于各目录。 |
| 介绍片与示例 | [素材和署名明细](docs/media/SOURCES.md)、[下载与校验记录](docs/media/sources.csv)、[三个示例的输入](examples/media.json)、[合成参考音色](apps/desktop/resources/mg/voices/README.md)。示例中使用的虚构数字人肖像、合成语音、界面截图与项目模板用于展示和复现本版功能。 |
| Codex 工作台 | 开发入口使用 [ws@8.22.0](https://github.com/websockets/ws/tree/8.22.0)，采用 MIT 许可。源包安装后可在 `node_modules/ws/LICENSE` 阅读许可原文。 |
| 蓝纸片场 | [独立风格源码](scripts/gsmotion/styles/bluepaper/README.md)与本项目一同提供，另附[风格资源说明](scripts/gsmotion/styles/bluepaper/License/license.txt)。 |
| 剪辑技能预览 | [659 条样片署名](docs/media/SHOWCASE-SOURCES.md)、[样片索引](docs/media/showcase-index.csv)与[原片下载记录](docs/media/showcase-sources.csv)。实拍素材按 [Pexels 许可](https://www.pexels.com/license/)使用，样片中的对话、图形和角色表演用于功能展示。 |

**介绍片音乐**　‘Horizons’ by [Scott Buckley](https://www.scottbuckley.com.au/library/horizons/) - released under [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/). www.scottbuckley.com.au

‘Convergence’ by [Scott Buckley](https://www.scottbuckley.com.au/library/convergence/) – www.scottbuckley.com.au · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

‘Funkorama’ by [Kevin MacLeod](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100474) – incompetech.com · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

音乐经截取、调音、淡入淡出与混音。四段影像由 Polina、Postcard Pictures、Dom Le Roy、Video Fullness 在 Pexels 提供，已剪辑并与界面、文字和配音合成。作品链接、改动记录和许可见[逐项来源](docs/media/SOURCES.md)。

## Windows x64 便携版

[便携版](docs/portable.md)附原版 [FFmpeg](https://ffmpeg.org/) 8.1 LGPL 共享库构建和 FFprobe，以独立进程调用。二进制未经修改，许可见对应目录的 LICENSE.txt。[采用同一 FFmpeg 版本的历史发布页](https://github.com/JJGS9527/clip-master-9527-open/releases/tag/v0.1.5)另列 FFmpeg 源码、上游构建脚本和校验清单。Electron 的许可证和 Chromium 第三方声明保留在程序目录。

## 单独取得的内容

- [运行工具脚本](scripts/get-runtime.mjs)只在使用者执行对应命令时下载指定的 FFmpeg 或 CLIP 文件。请检查实际使用的发行形式、版本、模型与上游条款。
- 风景示例所需的原始 Pexels 视频与 Scott Buckley 音乐由使用者从作者处取得。仓库只含成片、演示画面及重建模板。不要把原始下载目录提交到仓库。
- 部分模板、角色、模拟器、TTS 音色、预览与插件需要另备素材或宿主。专用演员工程、旧版整套预览媒体、个人参考录音、平台登录数据和服务密钥均未随源码提供。
- 使用 Blender、虚幻引擎、其他宿主、第三方动画运行库或在线 API 时，按所选组件核对其安装与分发条件。使用参考人像、声音、账号和外部媒体前取得必要授权。

## 再分发前

请按实际提供的文件清单核对源代码、构建说明、第三方版权、许可与署名要求。完整工作目录还可能含个人素材、缓存、日志、账号凭据与单独取得的第三方文件。发布时只选择已核对的内容。
