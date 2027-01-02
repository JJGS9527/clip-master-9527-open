# 在 Codex 里使用剪辑高手9527

[English](#english) · [下载开源版](https://github.com/JJGS9527/clip-master-9527-open/releases/latest) · [查看插件源码](../codex-plugins/clip-master) · [市场清单](../.agents/plugins/marketplace.json)

用一句话调整本机正在打开的时间线。这个 GitHub 市场由 JJGS9527 维护。**开源版和专业版共用一个插件**，工程、素材和导出仍由你选择的桌面程序处理。

## 从本地包连接

开源版 0.1.9 的便携包在 Codex 子目录附带插件 1.3.0，源码归档的根目录也提供同一份清单。安装旧版插件后，单独更新编辑器不会自动替换插件。以下方式均不需要把个人密钥写进插件。

1. 先打开剪辑高手。新配置默认关闭 MCP。用户要求剪辑时，Codex 插件 1.3.0 的 `connect_editor` 会为正在运行的 0.1.8 编辑器开启本机 MCP 并选择「全部工具」。只读检查 `app_status` 不会开启服务。两版都打开时，请用 `edition` 指定 `open` 或 `pro`。其他本地助手可以在程序目录运行 `kb-agent.cmd start`，已有窗口也可以用 `kb-agent.cmd enable`。首次接入仍需在客户端添加 MCP 服务，设置会保留，随时可以在编辑器里关闭。请只使用可信的本机软件。
2. 在支持本地插件市场的客户端选含有 `.agents/plugins/marketplace.json` 的目录。清单中的插件路径为 `codex-plugins/clip-master`。保留整个目录结构。
3. 也可使用本地 MCP 客户端的 stdio 配置。命令填 `node`，唯一参数填解压目录里 `Codex/codex-plugins/clip-master/server/index.mjs` 的绝对路径。带空格的路径作为一个参数传入。插件使用本机 Node.js 22 或更高版本。
4. 先调用 `connect_editor`，指定 `edition: "open"`，检查工程名和时间线。多份同版本同时运行时，在客户端进程中指定 `CLIPMASTER_OPEN_USER_DATA` 为目标程序旁的“用户数据”绝对路径。关闭本机服务即可停止新的连接。

需要本地模型时，先用 `list_local_models` 核对安装状态，按清单的 `provider` 和 `modelId` 调用 `install_model`。只下载当前任务缺少的模型或引擎，可能占用较多磁盘和流量。收到 `jobId` 后用 `wait_job` 等待完成，再继续剪辑。连接时沿用现有授权设置。

外部 Agent 可用 `get_agent_access` 查看本机开关。用 `set_agent_access` 传入单个 `feature` 和布尔值 `enabled`。例如开启三维合成，传 `{"feature":"scene3d","enabled":true}`。只在用户要求时改变 `autoRun`。无需手动重启。付费免确认、录屏、电脑控制、账号管理、自动发布等权限不开放。

[用图形和字幕练习](editing-layers.md) 中有一段两秒以内的示例。首次写入前确认目标，生成后可以用 `timeline_elements` 查看实际图层。

## 在右侧剪辑

在支持右侧浏览器标签的 Codex 桌面应用里说「连接剪辑高手，在右侧打开剪辑工作台」。本机 0.1.8 和插件 1.3.0 支持此功能。保持剪辑高手打开，核对两边的配对码后在桌面确认。允许后，右侧能看见当前工程并用鼠标拖动播放头和片段边缘。面板不传声音，回听使用桌面端。弹窗、登录、激活与系统操作在本机处理。点窗口的「断开」、关闭标签或停用 MCP 均可中止联动。

工作台通过本机临时地址传递编辑窗口的画面与有限的输入事件。地址只用于打开面板，打开地址还需要本人确认。两小时后会话结束。客户端没有侧栏能力时可直接在桌面继续操作。

## 讲解分镜

启用「实验功能 → 2D 骨骼动画 · 猪大山」后，功能介绍脚本可统计内置目录、实录来源和案例占比。用 plan_dashan_film 创建分镜，配音复核可附素材库中的单人干声。用 make_dashan_2d 生成角色片段。分镜与回听报告保存在本机。制作口型与骨骼动画需要另装 Blender 5.3 或以上版本。录屏、动效和主字幕在时间线上独立添加。旧版编辑器仍可使用其已有工具。

## 从 GitHub 安装已发布版

以下命令跟随远端 main。未公开的本地修改不会通过这些命令安装。

1. 在 Windows x64 上打开剪辑高手9527 开源版或专业版。通过插件调用 `connect_editor` 时会开启本机 MCP 并选择全部工具。无需复制令牌，也不用再运行 `kb-agent.cmd setup`。
2. 准备可运行 `codex plugin` 的 [Codex CLI](https://developers.openai.com/codex/cli/)、[Git](https://git-scm.com/download/win) 和 [Node.js](https://nodejs.org/) 22 或更新版本。在 PowerShell 中确认 `node --version`、`git --version` 和 `codex plugin --help` 可用。
3. 在使用 Codex 的同一 Windows 用户下，运行下面两行。第一行订阅本仓库的插件市场，第二行安装插件。只需一次。保留两个 `--sparse` 参数可减少下载量。

```powershell
codex plugin marketplace add https://github.com/JJGS9527/clip-master-9527-open.git --ref main --sparse .agents/plugins --sparse codex-plugins/clip-master
codex plugin add clip-master@jjgs9527
```

用 `codex plugin list --marketplace jjgs9527` 检查安装状态。重新打开 Codex，在 **Windows 本地** 新建对话。插件目录里选择「剪辑高手9527 · ClipMaster」可查看插件。编辑器与插件分别安装，这里只会安装插件和技能。

## 第一次使用

先用工程副本试一遍。两版同时运行时，明确告诉 Codex 用哪一版。

> 用剪辑高手开源版读取当前工程，告诉我帧率、每条轨道的片段数和总时长。先别改工程。

> 用剪辑高手专业版把选中的字幕提前 6 帧。保持时长，别动视频轨。改完给我看字幕出现后的预览。

> 检查这段口播里有哪些重说和长停顿，只列建议，等我确认再剪。

插件提供 1 个连接工具与 62 个编辑器工具。可读取时间线、导入和摆放素材、粗剪、添加字幕与特效、调整音量、制作封面、预览、撤销、保存和导出。[查看完整参数表](../codex-plugins/clip-master/server/tools.json)。转写所需本地模型可按需下载。导出时把输出目录放在应用数据目录之外。预览、字幕或转写等工具结果会进入当前 Codex 会话，只处理同意分享的内容。插件不包含自动发布、账号管理和通用工具转调。

## 连接与排查

| 情况 | 操作 |
| --- | --- |
| 未找到编辑器 | 打开桌面程序，检查设置页是否有端口冲突。让 Codex 再调用 `connect_editor`。 |
| 两版同时打开 | 说“连接开源版”或“连接专业版”。工具参数分别是 `open` 和 `pro`。多份同一版本同时运行时，只保留目标实例的 MCP 接口。 |
| 手动切换工程或重启 | 用 `app_status` 核对工程。编辑器重启或令牌更新后重新连接。失败的写操作不会自动重放。 |
| 已有 `kb-clip-open` 或 `kb-clip` 配置 | 原手动配置保持不变。在同一个任务中只用一种接入方式，防止重复操作。 |
| 命令找不到或新对话看不到工具 | 确认运行 Codex 的 Windows 环境能找到 Node.js、Git 和 Windows PowerShell。重新打开桌面端，检查 `codex mcp list` 里是否有 `clip-master`。 |

**连接方式**　插件通过 Windows PowerShell 仅读取匹配的编辑器进程路径和 PID。开源便携版默认读取程序旁的 `用户数据`，专业版默认读取 `%APPDATA%\剪辑高手9527`。适配器从对应的 `mcp/connection.json` 读取连接信息，只接受本机回环上的编辑器接口，核对服务标识后才允许操作。请勿分享该文件、令牌或完整日志。

**源码或自定义目录**　如果启动器能向插件进程传入环境变量，可分别设置 `CLIPMASTER_OPEN_USER_DATA` 或 `CLIPMASTER_PRO_USER_DATA` 为对应的用户数据目录绝对路径，即包含 `mcp` 子目录的文件夹。只要配置了其中一个，就只检查明确指定的目录。没有透传这些变量时可按[手动接入文档](mcp.md#codex)连接。插件不会打开研发用的右侧工作台。

## 更新与移除

刷新市场后查看版本。如果仍在使用旧缓存，可移除插件再重新安装。

```powershell
codex plugin marketplace upgrade jjgs9527
codex plugin list --marketplace jjgs9527
```

移除插件和市场时依次运行以下命令。桌面编辑器和工程文件仍会保留。

```powershell
codex plugin remove clip-master@jjgs9527
codex plugin marketplace remove jjgs9527
```

<a id="english"></a>

## English

The local 0.1.9 ZIP includes the 1.3.0 plugin in the Codex folder. For a local stdio client, run Node.js 22 or later with the absolute path of `Codex/codex-plugins/clip-master/server/index.mjs` as its only argument. The GitHub commands below install the published version.

**ClipMaster9527 for Codex** connects to the local Windows x64 editor, Open or Pro. This repository hosts the GitHub marketplace. Install the [Open portable build](https://github.com/JJGS9527/clip-master-9527-open/releases/latest) or use an existing Pro installation. Start the editor. In 0.1.8, connect_editor enables the local server with all tools. Use list_local_models and install_model to fetch missing task dependencies. Install Git, Node.js 22+ and a Codex CLI with plugin support. Run these two commands in PowerShell.

```powershell
codex plugin marketplace add https://github.com/JJGS9527/clip-master-9527-open.git --ref main --sparse .agents/plugins --sparse codex-plugins/clip-master
codex plugin add clip-master@jjgs9527
```

Restart Codex and open a new local Windows conversation. Try “Use ClipMaster Open to inspect the current timeline. Report the frame rate and clip counts without changing anything.” If both editions are running, specify Open or Pro. The plugin checks the local editor identity and the active timeline before edits. Only share files and frames that may enter the Codex conversation. The plugin can write to your current project and export files. It does not publish videos.

Run `codex plugin marketplace upgrade jjgs9527` to refresh or `codex plugin remove clip-master@jjgs9527` to uninstall. The equivalent manual MCP setup is documented in [MCP](mcp.md#codex). Avoid using both integrations for the same edit.

## 维护与复测

插件是 [GPL-3.0-only](../LICENSE) 源码的一部分，图标原样取自本项目的 [icon-small.svg](../apps/desktop/build/icon-small.svg)。在完整源码仓库安装开发依赖后运行以下命令。插件运行时只依赖 Node.js 内置模块与 Windows PowerShell。

```powershell
node scripts/clip-master-codex-tools.mjs --check
node --test scripts/clip-master-codex.test.mjs
```

新增工具时，核对读写和副作用，显式加入 [生成清单](../scripts/clip-master-codex-tools.mjs)，再运行 `node scripts/clip-master-codex-tools.mjs`。发布前更新插件版本，验证两版的安装、连接、编辑与保存。请勿把用户数据或凭据放进插件目录。

The 1.3.0 plugin and 0.1.8 desktop app support a paired right-hand workspace in Codex. Confirm the matching code on your computer. The panel mirrors the editor, accepts limited pointer and navigation input, and keeps audio in the desktop app. Disconnect to end the session. The optional Blender 5.3 workflow plans short product demonstrations, checks voice consistency and creates character footage.
