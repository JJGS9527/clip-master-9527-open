# 让 Agent 直接操作剪辑高手9527

[仓库首页](../README.md)　·　[播放 20.5 秒实机录屏](https://raw.githubusercontent.com/JJGS9527/clip-master-9527-open/main/docs/media/mcp/codex-demo.mp4)　·　[查工具和参数](reference/mcp.md)　·　[查看两版差异](editions.md)

剪辑高手9527 在桌面应用里提供 **原生 MCP 服务**。外部助手可以读到时间线上真正的片段，拿到字幕与轨道的标识，还能把编辑器合成的画面取回来检查。

例如，在素材里找一次滑板起跳，让 **Codex、豆包电脑版、腾讯 WorkBuddy 或 Claude Code** 把字幕放进去。回到软件时，你能选中同一个字幕片段，拖动切点、换字体，或者撤销修改。用哪个客户端取决于它是否能在这台电脑上连接自定义 MCP 服务。

[![Codex 调用后，时间线上选中了蓝色字幕片段。右上方属性显示起点 410 帧、长度 37 帧。点击播放实测。](media/mcp/final.webp)](https://raw.githubusercontent.com/JJGS9527/clip-master-9527-open/main/docs/media/mcp/codex-demo.mp4)

## 联动编辑和角色动画

当用户明确要求在右侧看编辑器时，调用 `open_editor_panel`。客户端打开返回的本机页面，用户核对两边配对码后在剪辑高手里确认。用 `action=status` 查看首帧状态，`action=close` 结束联动。不要把临时地址发送到对话中。参阅 [Codex 配置](codex-plugin.md)。

启用实验功能 `greasePencil2d` 后，先用 `plan_dashan_film` 规划镜头，检查干声与案例比例，再将返回的 `storyId` 交给 `make_dashan_2d`。本机须有 Blender 5.3，生成的角色动画可在时间线上与实录、字幕和音乐分层编辑。

## 让外部助手按需开启 MCP

新配置默认关闭 MCP。用户要求剪辑时，Codex 插件 1.3.0 的 `connect_editor` 会为正在运行的 0.1.8 编辑器开启本机 MCP 并选择「全部工具」。只读检查 `app_status` 不会开启服务。两版都打开时，请用 `edition` 指定 `open` 或 `pro`。其他本地助手可以在程序目录运行 `kb-agent.cmd start`，已有窗口也可以用 `kb-agent.cmd enable`。首次接入仍需在客户端添加 MCP 服务，设置会保留，随时可以在编辑器里关闭。请只使用可信的本机软件。

需要本地模型时，先用 `list_local_models` 核对安装状态，按清单的 `provider` 和 `modelId` 调用 `install_model`。只下载当前任务缺少的模型或引擎，可能占用较多磁盘和流量。收到 `jobId` 后用 `wait_job` 等待完成，再继续剪辑。连接时沿用现有授权设置。

外部 Agent 可用 `get_agent_access` 查看本机开关。用 `set_agent_access` 传入单个 `feature` 和布尔值 `enabled`。例如开启三维合成，传 `{"feature":"scene3d","enabled":true}`。只在用户要求时改变 `autoRun`。无需手动重启。付费免确认、录屏、电脑控制、账号管理、自动发布等权限不开放。

## 手动连接并试一句只读指令

1. 打开编辑器，载入一份示例工程或自己工程的副本。选择 **设置 → 设置… → MCP 接口（外部 Agent）**。新配置默认关闭。
2. 把「MCP 接口」改成「开启」，确认显示运行中。保留本机地址。常用地址是 `http://127.0.0.1:39528/mcp`，如果改过端口，按窗口显示值填写。
3. 第一次试用建议把「自动执行」改成「关」。在「在 AI 工具里配置」选择客户端，只在可信的客户端中粘贴本机生成的配置。**复制得到的内容可能含有完整令牌**。请勿把它发进聊天、代码仓库、截图或问题单。
4. 回到客户端，刷新 MCP 连接或重启客户端。先给出下面这句要求，核对返回的画幅、帧率与片段数。

> 只读取当前工程。告诉我时间线名称、画幅、帧率、视频轨和字幕轨上各有多少个片段。不要改动、导出或上传任何内容。

![MCP 设置界面，可查看启用状态、端口、工具清单和自动执行方式](media/mcp/settings.webp)

## 选一个客户端

内置选择器提供 **37 种配置写法**，包括通用方式和客户端专用模板。下面的截图来自开源版的配置页，令牌和本机路径已隐藏。客户端界面和可用能力随版本、账号、操作系统而变化。

| 客户端 | 建议从哪里开始 | 本轮核验 |
|---|---|---|
| [Codex](#codex) | 在配置文件添加 MCP 服务，选 HTTP 或本机命令 | 两种传输都已连接，HTTP 完成滑板示例 |
| [豆包电脑版](#doubao) | 技能 → 新建自定义连接器 → 本地电脑 | 已核对配置模板 |
| [WorkBuddy / CodeBuddy](#workbuddy) | 连接器或 MCP 设置 → 自定义连接器 | 已核对配置模板 |
| [Claude Code](#claude) | 命令行添加服务，通过 `/mcp` 检查状态 | 已核对配置模板 |

<a id="codex"></a>

### Codex

在 Codex 的 `~/.codex/config.toml` 中添加一项。下面用环境变量名引用令牌。将当前客户端进程的 `CLIPMASTER_MCP_TOKEN` 设为本机设置页的值，然后从这个环境启动 Codex。也可在软件里选「Codex」，直接使用它为本机生成的私有配置。两种方式选一种即可。

```toml
[mcp_servers.kb-clip-open]
url = "http://127.0.0.1:39528/mcp"
bearer_token_env_var = "CLIPMASTER_MCP_TOKEN"
```

手工添加时先检查已有条目，避免重复同名配置。运行 `codex mcp list`，或在 Codex 中查看 MCP 工具列表。使用命令行桥接时，把软件生成的本机启动程序填入 `command`，每个参数按原次序放进 `args` 数组，保留路径中的空格。

[Codex 接入文档](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)　·　[查看软件内的 Codex 示例](media/mcp/codex.webp)

<a id="doubao"></a>

### 豆包电脑版

在剪辑高手的客户端列表里选择「豆包电脑版（自定义连接器）」。在支持自定义连接器的豆包电脑版中，进入「技能 → 新建自定义连接器」。工作位置要选 **本地电脑**，以便访问正在运行的编辑器。

- 选 STDIO 时，把命令和参数分开填，命令栏只放可执行程序，参数栏每行一项。路径按本机配置复制。
- 如果界面提供 Streamable HTTP，可以使用本机服务器地址和 `Authorization` 请求头。值按配置页填写，包括 `Bearer` 后的一处空格。
- 保存后在当前任务启用连接器。找不到入口时，先核对客户端版本、工作模式与账号权限。

[豆包开放平台](https://open.doubao.com/document/plugin-docs-center/getting-started/quick-start-doubao-work)　·　[查看软件内的豆包示例](media/mcp/doubao.webp)

<a id="workbuddy"></a>

### 腾讯 WorkBuddy 与 CodeBuddy

在剪辑高手的客户端列表里选择「CodeBuddy / WorkBuddy（腾讯）」。打开 WorkBuddy 的连接器管理，添加自定义连接器。支持手动配置或 JSON 的版本，可粘贴软件生成的配置。只提供命令行表单时，选择软件里的通用命令行方式，逐项填写命令和参数。保存后回到本地任务，确认已启用该连接器。

[WorkBuddy 连接器文档](https://www.workbuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Connector)　·　[查看软件内的腾讯客户端示例](media/mcp/codebuddy.webp)

<a id="claude"></a>

### Claude Code

在软件设置里选择「Claude Code」，复制本机生成的命令。在需要使用此服务的本地环境运行，然后用 `claude mcp list` 或会话内的 `/mcp` 核对。若不想在命令行历史里留下含令牌的网址，可以选择本机 STDIO 桥接。下式是命令结构，执行前需替换中文占位内容。

```text
claude mcp add --transport stdio kb-clip-open -- <本机命令> <逐项填入软件显示的参数>
```

[Claude Code MCP 文档](https://code.claude.com/docs/zh-CN/mcp)　·　[查看软件内的 Claude Code 示例](media/mcp/claude.webp)

<a id="trial"></a>

## 滑板实测，怎样检查助手改对了

先播放[无声录屏](https://raw.githubusercontent.com/JJGS9527/clip-master-9527-open/main/docs/media/mcp/codex-demo.mp4)。以右侧属性和下方字幕轨为准。影片保留应用连续采集的画面和操作间隔，结尾停在本地保存前。素材是 [Ali Alcántara 拍摄的滑板视频](https://www.pexels.com/video/man-jumping-on-skateboard-on-pavement-in-park-13184992/)，使用条款见 [Pexels 许可](https://www.pexels.com/license/)。

| 时间 | 调用 | 在界面上看什么 |
|---|---|---|
| 00:01 | `import_media` | 左上出现滑板素材 |
| 00:03 | `place_asset` | 视频片段和缩略图出现在主轨 |
| 00:06 | `read_timeline`、`capture_preview` | 读取时间线，取六幅画面比较动作 |
| 00:07 | `set_playhead` | 停到 14.1 秒附近的腾空动作 |
| 00:09 | `add_subtitle`、`select_clip` | 「起飞」出现在画面和字幕轨上 |
| 00:11 | `move_clip`、`read_timeline` | 字幕起点从 416 帧移到 410 帧，长度保持 37 帧 |
| 00:13 | `capture_preview` | 取回五张含字幕的合成帧，再回放检查前后动作 |

项目帧率为 30 fps。起点向前 6 帧，等于提前 0.2 秒。可以对照[移动前](media/mcp/sub.webp)与[移动后](media/mcp/final.webp)的属性数值。下面的指令适合复做这步修改，换片源后请按自己的镜头重选时刻。

> 找到字幕轨上的「起飞」。只把这条字幕向前移 6 帧，保持时长不变。把修改前后的起点和修改后的预览给我看。不要动视频轨。

实测使用隔离的 Codex 客户端，通过其 app-server 的 `mcpServer/tool/call` 顺序调用软件工具。HTTP 流程共 17 次调用，包含录屏外的读状态、设置画幅和保存工程。STDIO 另测了查询状态与读取时间线。这里只验证客户端到剪辑器的连接与编辑结果，演示操作由脚本指定，没有让在线模型自主选择切点。其余客户端尚未逐一联机实测。

<a id="keyframes"></a>

## 怎样确认关键帧已经写进工程

以《逐浪》中的推近镜头为例，操作后用 `list_param_keyframes` 读取目标片段，核对第 0 帧和第 155 帧的缩放值是否为 1 和 1.24。帧号相对片段起点计算。保存后重新打开，也可以在曲线面板检查首尾的画面位置。

`set_param_keyframes` 支持 `ease`、`linear`、`easeIn`、`easeOut` 和 `hold`。当前源码会整体校验输入。遇到不支持的 `easeInOut`、空数组、重帧、越界或混用时间单位会返回错误，保留原关键帧。需要平滑过渡时请用 `ease`。清空请明确传 `clear: true`。旧版 v0.1.3 客户端曾在传入 `easeInOut` 时误报成功，使用旧版时仍需回读。

## 导出与手动上传

收到导出结果时，按输出顺序读取下列字段，一条成片一组。把标题、简介和每个文件路径分行回复，路径保留原值，方便复制。遇到缺失的文件，转述导出结果中的说明。

| 字段 | 用途 |
| --- | --- |
| manualUpload[].title | 平台标题 |
| manualUpload[].description | 纯文字简介和话题 |
| manualUpload[].covers[].path | 各比例封面的完整本机路径 |
| manualUpload[].videoPath | 成片的完整本机路径 |

文案使用纯文字，必要署名留在文案里，来源网址另存本地。要为多条时间线分别写标题和简介，使用 publishCopies。只收到剪辑或导出请求时不调用发布工具。[查看完整交付说明](updates.md)

源码用户可选用 [Codex 工作台](../scripts/codex-panel/README.md)。工作台和普通编辑器使用独立配置，连接时以当前实例给出的地址和令牌为准。

## 工具清单、任务和权限

- **精简模式**直接提供一组常用工具。其余工具先用 `search_tools` 查找，再用 `call_tool` 调用。切换「全部」后重新连接。v0.1.8 随附插件载入后，全量模式列出 289 项。账号管理默认关闭，开启后另有 3 项账号工具。便携版的全新数据目录会按随附插件载入工具，实际可用项还受插件、实验开关、模型和当前工程影响。[完整工具索引](reference/mcp.md) · [机器可读参数](reference/mcp-index.json)
- **自动执行**默认允许常规剪辑，付费生成仍应先询问。关掉自动执行后，结构修改先走方案确认。访问令牌赋予客户端操作编辑器的能力，请只连接可信的客户端。连接到云端助手时，工具返回的文字、文件名和预览可能会交给模型处理。
- **长任务**默认在 45 秒后转入后台。收到任务号，可用 `wait_job` 继续查结果，避免重复配音或导出。客户端超时后先看软件内的任务状态。
- **连接失败**先核对软件仍在运行、接口已开启、端口一致、客户端和编辑器在同一台电脑。看不到工具时刷新连接。收到 401 时重新核对令牌。代理环境下检查本机回环地址是否被转发。无需向公网开放端口。
- **结束使用**可以关闭 MCP 接口。令牌泄露时用「重新生成访问令牌」，旧令牌会失效，逐一更新可信客户端的配置。

[配置模板源码](../apps/desktop/src/renderer/src/lib/mcpClients.ts)　·　[编辑器设置界面](../apps/desktop/src/renderer/src/components/McpSection.tsx)　·　[全部功能窗口](windows.md)

## 按风格编排整片

[从选择风格到审片与局部重排](skill-film.md)。可用 `scope` 区分整片编排和单次操作。
