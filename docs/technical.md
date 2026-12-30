# 工程结构与本地运行

[返回首页](../README.md) · [从源码启动](setup.md) · [技能索引](skills.md) · [资源说明](../NOTICE.md) · [实机验证](validation.md)

## 一个工程如何变成视频

1. 主进程读取媒体信息，编辑器把素材、轨道和片段写入项目模型。工程以 `.jjgs9527` 保存。工程内容仍为 JSON，外部媒体仍是独立文件。打开旧版 `.kbproj.json` 或 `.json` 工程后，首次保存会在同一目录创建 `.jjgs9527`，原文件保持不变。同名新文件已存在时，请另存为其他名称。
2. 时间线上的入点、出点与字幕均以帧定位。剪点、轨道、文字和手动效果可以继续调整，多个时间线可以各自有独立画幅。
3. 节目预览合成视频、文字、包装和叠加轨。MG 场景先在独立进程渲染，可在不同时间点抓帧检查，再导回时间线。
4. 完整合成导出包含叠加轨、字幕和混音。快速导出适合只需主视频轨与随片声音的项目。单条视频可在默认导出目录生成同名的 `.publish.json` 本地文案。
5. 通过内置助手或 MCP 编辑时，使用同一工程和时间线。外部模型没有独立的工程副本。建议先保存原工程，再执行大范围改动。

## 保存和恢复工程

- 新建、另存为、自动保存和 `save_project` 都写出 `.jjgs9527`。指定工程目录时，首次保存会在该目录下建立与工程同名的子目录。
- `open_project` 使用实际文件路径。用旧后缀调用 `save_project` 时，后续请使用它返回的「存档路径」。换后缀后如果遇到同名文件，会保留两份已有文件。需要继续编辑时，请明确指定另存的路径。
- 运行 `node scripts/test-project-files.mjs` 可验证文件名、封面、会话、草稿、最近工程、同名保护及并发保存。

## 代码入口

| 模块 | 入口 | 用途 |
| --- | --- | --- |
| Electron 主进程 | [main](../apps/desktop/src/main/index.ts) | 窗口、项目读写、进程、媒体工具、引擎与本机服务 |
| 用户数据 | [openProfile.ts](../apps/desktop/src/main/openProfile.ts) | 首先设置本版数据、日志、会话和临时目录 |
| 通信桥 | [preload](../apps/desktop/src/preload/index.ts) | 界面调用本机能力的类型和通道 |
| React 界面 | [App.tsx](../apps/desktop/src/renderer/src/App.tsx) | 工作区、预览、时间线、素材和面板 |
| 工程模型 | [project-schema](../packages/project-schema/src/schema.ts) | 素材、轨道、片段、时间线和序列化 |
| 合成与预览 | [composition-graph](../packages/composition-graph) · [frame-source](../packages/frame-source) · [preview-engine](../packages/preview-engine) | 帧源、合成顺序、效果和渲染 |
| 导出 | [export-frames](../packages/export-frames) · [export-ffmpeg](../packages/export-ffmpeg) | 合成帧、音视频处理与编码 |
| 动效 | [MG 示例](../apps/desktop/resources/mg/examples) · [工作进程](../apps/desktop/resources/mg/worker.cjs) | HTML 场景、时间控制与逐帧渲染 |
| 内置 AI | [技能表](../apps/desktop/src/renderer/src/lib/agentSkills.ts) · [工具声明](../apps/desktop/src/shared/agentChat.ts) · [执行逻辑](../apps/desktop/src/renderer/src/lib/agentTools.ts) | 选择技能、参数约束与编辑动作 |
| 外部 AI | [MCP 服务](../apps/desktop/src/main/mcp) · [编辑器桥](../apps/desktop/src/renderer/src/lib/mcpBridge.ts) | 本机鉴权、工具调用、资源与任务状态 |
| 扩展 | [插件 SDK](../packages/plugin-sdk/README.md) · [示例](../packages/plugin-sdk/examples) | 命令、样式、权限、预览和插件清单 |
| AI 测评 | [比较时间线](../apps/desktop/src/renderer/src/lib/evalComparison.ts) · [回归用例](../scripts/test-comparison.mjs) | 参赛顺序、录屏、用时、成片、旁白与失败回退 |

## 公开目录如何生成

[窗口手册](windows.md)同时供 GitHub 和网站使用。修改表格后运行 `npm run docs:windows` 生成带检索与折叠控件的静态页面。构建时检查每个实现文件及主要编辑组件是否收录。这里按使用场景计数，单项操作可能经过多个面板。

[生成脚本](../scripts/build-catalog.cjs) 用 esbuild 载入公开版的窗口、效果、动画、快捷键、技能与模型定义，并合并[面板说明](reference/panels.json)、[人脸用法](reference/face-usage.json)与[实际 MCP 工具快照](reference/mcp-index.json)。每行记录类型、分类、名称、ID、说明、参数索引和文档路径。参数定义按内容去重。

使用 `npm run docs:catalog` 重建，再运行 `node scripts/build-catalog.cjs --check` 和 `npm run docs:check`。MCP 工具是独立快照，插件或工具协议变更后要另行检查并更新，不能只重新运行目录生成命令。

[介绍页](index.html)、[窗口手册](windows.html)和[搜索页](catalog.html)可以在本地浏览器中打开，也可以把 `docs/` 作为静态网站根目录。介绍页只在开始播放时读取完整视频，较大的目录脚本仅由搜索页引入。链接到 Markdown 的部分转向 GitHub 仓库。

## 工作目录

先按[源码启动说明](setup.md)完成基础安装。下面描述的是另外配齐本地资源的工作目录，仓库只提供其中的源码部分。桌面程序从当前位置推导目录，未在产品代码里固定开发机盘符。把源码迁到其他机器时重新执行 `npm ci`，让 npm 创建指向新目录的工作区链接。

```text
工作目录/
├── 剪辑高手9527开源版.exe     本地启动器
├── source/                    当前仓库，完整启动器按「源码」目录寻找程序
│   ├── apps/desktop/
│   ├── packages/
│   ├── plugins/
│   └── scripts/
├── 库/                        运行引擎、命令行程序、模型
├── 素材/                      转场、演示图片、技能预览、音乐与音效
├── 扩展组件/                  icecube、kbhost、dhs
├── 用户数据/                  本版偏好、日志和本机凭据，首次运行创建
├── 资产/、缓存/、导出/         默认工作数据，按需创建
└── 临时文件/                  构建和回归测试，每次回归使用独立配置
```

- **源码开发**　`npm ci` 后可以运行 `npm run dev`。开发服务固定使用本机 5178 端口。已构建版本使用进程内的同源页面响应，无需启动 Vite。
- **从源码运行**　`npm run build` 后执行 `npm start`。仅更新源码不会自动更新已构建的界面。
- **完整本地重建**　运行 `npm run build:open`。该命令还会核验口型资源、生成技能预览索引、构建插件 SDK、准备扩展、生成第三方清单并编译启动器。它需要上面列出的外部资源和 Windows .NET Framework 编译器。
- **本地启动器**　源码在 [OpenLauncher.cs](../scripts/windows/OpenLauncher.cs)。单独重编执行 `npm run build:launcher`。从完整工作目录执行 `剪辑高手9527开源版.exe --check` 会用独立配置测试命令行帮助入口。
- **项目迁移**　复制工程时请一起复制外部素材。若仅想查看旧项目，先另存工程到独立目录，再用开源版编辑。已生成的普通视频、字幕和效果仍按项目记录读取。只存在于移除技能中的新建、重排或再生成命令无法调用。

## 外部依赖

| 需要的功能 | 本地输入或配置 |
| --- | --- |
| 视频读取、缩略图和导出 | `库/ffmpeg-*/bin` 下的 FFmpeg、FFprobe 与配套动态库。模板编码转接器的 C# 源码在 [ffmpeg-shim](../apps/desktop/packaging/ffmpeg-shim)。 |
| 本地语音、配音、视觉和画面生成 | 按功能准备 Whisper、audio.cpp、视觉推理、抠像和图像生成引擎。仓库内有 [YuNet、Face Mesh、PP-OCR 与 Beat This!](../apps/desktop/resources/mg/models) 等基础模型。CLIP 可使用 `npm run models:clip` 安装。其他权重按需配置。引擎库可用 `KB_OPEN_LIB_ROOT` 指定。 |
| 逐项预览 | 源代码仅附预览索引。另行配置的预览目录含 WebM 与 JPG 文件。源表见 [skill-previews.json](../scripts/skill-previews.json)。执行 `node scripts/build-skill-previews.mjs` 重建索引，不手改生成的 `styles.json`。 |
| 音视频素材 | 音效和音乐分别位于 `素材/无版权音效`、`素材/无版权音乐`。本地目录可在设置里更换。使用具体素材前请查看来源和署名记录。 |
| 角色、三维与渲染 | 本仓库包含部分扩展源码。专用角色工程、口型资源、宿主与其他组件需另配。使用 Blender 或虚幻引擎的工作流需要对应宿主。这里不会替用户安装外部软件。 |
| 云 AI 和平台账号 | 按所选提供方配置自己的服务凭据。开源版不会携带专业版的凭据、登录会话或运营记录。 |

## MCP

详见 [MCP 工具清单与鉴权说明](reference/mcp.md)。默认关闭。用户启用后，本机端点默认为 `http://127.0.0.1:39528/mcp`，建议客户端配置键使用 `kb-clip-open`。连接所需令牌在本版设置页查看，不要写入仓库。已有程序占用该端口时，请在设置里选择其他端口。

常见流程为 `new_project` → `import_media` → `place_asset` → `add_subtitle` → `capture_preview` → `save_project` → `export_video`。内置工具数与 MCP 列表数不同，后者还有工程管理、状态、资源和插件相关工具，精简模式会进一步缩小列表。

## 验证

从 Git 取得的源码使用 `npm test` 和 `npm run typecheck`。构建后执行 `node scripts/verify-open.mjs --built`。文档入口可用 `npm run docs:check` 核对。准备好 FFmpeg 后，源码版运行 `npm run smoke:open -- --current-only` 可用新建工程验证导入、分层、预览与导出。具备全套本地引擎和素材的独立开发目录可再传 `--full-workspace`。回归程序使用自己生成的测试视频和示例数据，在新的本地配置中临时打开回环 MCP 服务。接口使用临时端口，日常编辑器可以继续运行。结果写入 `临时文件/开源版回归/run-*`，结束后不改变日常配置。

目录里的 `*.publish.json` 是和视频一起保存的文案文件。自检不连接运营后台，不发布内容，不使用云模型。
