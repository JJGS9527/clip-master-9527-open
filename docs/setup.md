# 安装、启动与本地资源

[仓库首页](../README.md) · [三个示例](../examples/README.md) · [窗口指南](guide.md) · [技术说明](technical.md) · [验证记录](validation.md)

**直接使用**　[下载并解压 Windows x64 便携版](portable.md)，从目录里的 `ClipMaster9527Open.exe` 启动。已经含 FFmpeg 和 659 条样片，其中有 [36 组、657 种剪辑风格](style-counts.md)。下面的 Node.js、Git 和编译器用于开发与构建。

**从源码运行**　这里从一个新目录开始。推荐把仓库放在独立父目录的 `source` 子目录中。应用把模型、示例工程、临时文件和用户配置放在仓库旁边。这样克隆代码和更新版本时，可以单独保留个人资料。

## 运行前准备

| 项目 | 用途与检查 |
|---|---|
| Windows x64 | 本次验证的平台。源码含 Windows 录屏、进程、OCR、转接器和部分原生推理组件。没有验证 macOS 或 Linux 构建。 |
| Git | `git --version`。也可下载 [main 分支源码 ZIP](https://github.com/JJGS9527/clip-master-9527-open/archive/refs/heads/main.zip) 并解压到独立父目录，跳过克隆命令。 |
| Node.js 24 与 npm | `node -v`、`npm -v`。本次使用 Node.js 24.18.0 和 npm 11.16.0。使用根目录的锁文件安装工作区。 |
| .NET Framework C# 编译器 | 构建前的 [build-shim.mjs](../scripts/windows/build-shim.mjs) 从 Windows 目录的 `Microsoft.NET\Framework64\v4.0.30319` 或 `Framework\v4.0.30319` 查找 `csc.exe`，用它编译本项目的 [FFmpeg 转接器](../apps/desktop/packaging/ffmpeg-shim/FfmpegShim.cs)。 |
| 网络与磁盘 | 首次安装需获取 npm 包、Electron 和媒体程序。确认工作目录可写，给依赖、构建、缓存与导出留出空间。大型模型按需准备。 |

## 第一次运行

在 PowerShell 中进入准备用来放项目的目录，再依次执行。若当前终端不允许调用 `npm.ps1`，可将命令中的 `npm` 写成 `npm.cmd`。

```powershell
git clone https://github.com/JJGS9527/clip-master-9527-open.git ClipMasterOpen/source
Set-Location ClipMasterOpen/source
npm ci
npm run setup:ffmpeg
npm run build
npm run demo
npm start
```

1. `npm ci` 安装锁定的依赖并运行所需的安装步骤。根包中的 `private: true` 用来避免把这个工作区推送到 npm，代码许可证见 [LICENSE](../LICENSE)。
2. `npm run setup:ffmpeg` 下载并校验本机的媒体工具。已有工具时可改用下方的手动方案。
3. `npm run build` 构建主进程、预加载脚本和界面，结果在 `apps/desktop/out`。`npm start` 运行这份构建。更新代码后需要重新构建。首次运行编辑器、开发模式或 Codex 工作台时，会从仓库自带的样片准备本地预览。以后启动会跳过已准备的文件，并补齐缺失项。
4. `npm run demo` 在源码旁的 `示例工程` 下生成 `人像实验室.jjgs9527`。在应用内按 `Ctrl+O` 打开。例子使用仓库内的虚构数字人肖像，首次分析人脸需要一点时间。把播放头分别放在 1.0、3.5、6.0、8.5、11.0、13.5 秒比较结果。
5. 尝试用「另存为」保留修改。若要跟着视频重剪《潮汐与星河》，见[示例制作说明](../examples/README.md)。

```text
ClipMasterOpen/
├── source/                  当前仓库，名称可改
│   ├── apps/desktop/
│   ├── packages/
│   ├── examples/
│   └── docs/
├── 库/                      FFmpeg、可选模型与本地程序
├── 示例工程/                demo 命令产生的本机工程
├── 用户数据/                偏好、日志、插件状态和本机凭据
├── 临时文件/                临时下载、构建和测试
└── 素材/、资产/、缓存/、导出/  由使用者准备或在使用时创建
```

建议每个版本使用独立的父目录。不要把家庭目录、既有软件目录或已有项目目录直接作为多个版本的共同父目录。迁移前先备份工程及引用的媒体。不要上传整个父目录。

## FFmpeg 与 FFprobe

安装命令使用 [get-runtime.mjs](../scripts/get-runtime.mjs) 中锁定的 [Windows x64 FFmpeg 8.1 共享库压缩包](https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/autobuild-2026-11-30-12-45/ffmpeg-n8.1.3-1018-g945159fc5b-win64-lgpl-shared-8.1.zip)。脚本使用 `curl.exe` 通过 HTTPS 下载，校验成功再解压。首次下载的 ZIP 的 SHA-256 应为

```text
ee25bbe9f737686b2184ff119cada3f3db3371e73d9a5839c63feaee84537d4e
```

- **手动安装**　用 `Get-FileHash -Algorithm SHA256` 核验原压缩包。把解压后的 `ffmpeg-...` 目录放入父目录的 `库` 下，保留 `bin\ffmpeg.exe`、`bin\ffprobe.exe` 和配套 DLL 的相对位置。已存在同名目录时，脚本检查两个程序是否存在，保留该目录。已有目录不会重新核验整份发行包。
- **使用其他位置**　在启动前的同一个 PowerShell 窗口里设置下面的环境变量。改为自己的实际路径。对本次验证以外的版本，需要自行核对编解码器和滤镜。转接器本身无法承担解码任务。
- **自定义整个引擎库**　设置 `KB_OPEN_LIB_ROOT` 可指定引擎根目录。下载命令、开发与启动脚本读取它。指定目录时请确保可写，变更后重启应用。

```powershell
$env:FFMPEG_PATH = "D:\MediaTools\bin\ffmpeg.exe"
$env:FFPROBE_PATH = "D:\MediaTools\bin\ffprobe.exe"
& $env:FFMPEG_PATH -version
& $env:FFPROBE_PATH -version
npm start
```

## 按任务选择组件

| 想做的事情 | 还需要准备什么 |
|---|---|
| 导入、预览、多轨剪辑、合成导出 | 安装上述媒体工具，用自己的短视频先试一次导入、首尾预览和导出。部分编码方式取决于本机 GPU 与驱动。 |
| 人像实验室 | 使用仓库里的虚构肖像和人脸分析模型。基础人像效果可直接试。高阶 AI 对口型、牙齿口腔补绘、主播工作流另有引擎与资源要求，见[人脸与口型](reference/face.md)。 |
| 以图搜图和语义匹配 | 可选 `npm run models:clip`。脚本从 [Xenova/clip-vit-base-patch32 的固定版本](https://huggingface.co/Xenova/clip-vit-base-patch32/tree/6b7c523703ae26e39be4b03774966f8571c7f523) 获取 `onnx/text_model_quantized.onnx`、`onnx/vision_model_quantized.onnx` 和 `tokenizer.json`，逐个校验后放到 `库/visual-clip/`，三项在同一层。完整镜头分析还可能需要 Python、视觉工具和其他模型。 |
| 从音频生成字幕 | 本地方案需要 Whisper 等引擎和对应模型，云端识别使用服务商自己的配置。先用 [line.wav](../examples/line.wav) 检查语言、断句和时间。 |
| 从文字合成旁白 | 安装 audio.cpp 与所选模型，或配置已支持的云端服务。参考音频和试听文件无法代替合成引擎。见 [TTS 清单](reference/voice.md)。 |
| 音乐、音效与技能预览 | 可配置自己的素材目录。需要完整校验时，在仓库根目录执行 `npm run stage:previews`，重新核验并安装 659 条剪辑技能样片。指定 `KB_OPEN_SKILL_PREVIEW_DIR` 时优先使用自选预览，启动时不会修改该目录。旧版整套曲库、音效库和工具技能预览需另备。已有文件可导入，生成功能需对应引擎。 |
| AI 对话、AI 画布与云端工具 | 按提供方设置接口、模型及个人密钥。使用云服务前审查会发送的文本、图片、声音和费用。不要把密钥写进工程或提交到 Git。 |
| Blender、虚幻引擎、数字人和高级生成 | 需要兼容版本、插件、角色文件、舞台、宿主和可用算力。开关与条件见 [实验功能](experiments.md)。 |
| 外部客户端 | 在「设置 → MCP 接口」单独启用。本机回环服务默认使用端口 `39528`。不要公开令牌或把服务直接暴露在公网。见 [MCP 操作说明](reference/mcp.md)。 |

## 开发和检查

| 命令 | 用途 |
|---|---|
| `npm run dev` | 从源码启动开发模式，使用本机 5178 端口。 |
| `npm test` | 验证公开版注册项、工程文件、比较时间线、帧时间、钢琴视频转 MIDI 和便携音效等。 |
| `npm run typecheck` | 分别检查 Node 与前端的 TypeScript。 |
| `npm run build` | 构建可由 `npm start` 运行的桌面版本。无需先把可选的大型模型全部安装。 |
| `node scripts/verify-open.mjs --built` | 在源码核查之外检查构建结果。 |
| `npm run docs:catalog` | 从功能注册表与公开说明数据重新生成 [catalog-data.js](catalog-data.js)。 |
| `node scripts/build-catalog.cjs --check` | 检查功能目录与源码、MCP 快照等输入是否一致，不改文件。 |
| `npm run docs:check` | 核查项目文档、页面、章节、示例与媒体清单。 |

**打包公开版**　使用 Windows x64。按顺序在仓库根目录执行下列命令。

```powershell
npm ci
npm run setup:ffmpeg
npm run dist:open
```

[独立打包脚本](../scripts/package-open.mjs)检查开源版构建和 FFmpeg 文件，自动校验预览视频与封面，在 `apps/desktop/release/open-*/` 生成全新目录和 ZIP。只需要目录调试时，在 `npm run build` 之后运行 `node scripts/package-open.mjs --dir`。建议准备至少 10 GB 可用空间，输出目录与工作目录分开。

`npm run build:open` 和 `npm run verify:local` 针对另外配齐引擎、口型资源、扩展及预览素材的完整工作目录。仅从 Git 克隆时请使用上表。完成构建并准备好 FFmpeg 后，可用 `npm run smoke:open -- --current-only` 实测新工程和 659 条样片的加载。`npm run dist` 为完整发行包流程，需先准备外部资源并逐项核对许可，本仓库提供源码和构建说明。

## 常见问题

<details>
<summary>安装中断，或启动提示缺少 Electron</summary>

确认在仓库根目录，检查网络是否能取得 npm 包和 Electron 二进制文件，查看最早的错误。不要使用禁用安装脚本的方式作为常规安装。缓存已有对应平台和版本的资源时可以离线安装。断网前请准备好 npm、Electron、运行工具和需要的模型，避免在新机器直接拷贝 `node_modules` 中的工作区链接。

</details>

<details>
<summary>编译器缺失、内存不足，或运行后界面还是旧的</summary>

检查上方的 .NET Framework 目录。关闭占用较大内存的任务，必要时在内存允许的情况下为当前 PowerShell 会话设置 `$env:NODE_OPTIONS="--max-old-space-size=12288"`，再执行 `npm run build`。确认构建成功后重新运行 `npm start`。开发过程中可用 `npm run dev` 观察改动。

</details>

<details>
<summary>能打开界面，但无缩略图、素材离线或导出失败</summary>

检查素材文件是否仍在原路径，确认 FFmpeg 与 FFprobe 都能执行，采用共享库时保留配套 DLL。检查「设置」中的引擎、导出与缓存目录是否有写入权限。先用很短的一段验证。画面缺标题、字幕或混音时检查导出模式与轨道可见性，选完整合成再试。

</details>

<details>
<summary>面板、模型、示例预览或角色看不到</summary>

先读[窗口指南](guide.md)检查布局，再对照[实验开关](experiments.md)。模型需要实际下载并被识别。云端需要自己的服务配置。部分风格有描述和参数，但没有附预览视频。Blender 和虚幻引擎工作流需要兼容宿主、角色和插件。

</details>

<details>
<summary>如何带走工程，或继续编辑旧后缀文件</summary>

工程另存为 `.jjgs9527`。媒体文件、音频和外部模型仍在工程以外，移动时一起保留。旧 `.kbproj.json` 和 `.json` 工程可打开，首次保存写到新后缀，保留原件。同名冲突时请另存。具体行为见[技术说明](technical.md)。

</details>

## 独立风格与开发工作台

在仓库根目录运行 `npm run build:style`，输出 `apps/desktop/out/open-styles/蓝纸片场.GSmotion`。拖入素材库即可试用。配好依赖和 FFmpeg 后运行 `npm run codex:panel`，可以在浏览器面板里操作编辑器。[工作台用法与测试](../scripts/codex-panel/README.md)。
