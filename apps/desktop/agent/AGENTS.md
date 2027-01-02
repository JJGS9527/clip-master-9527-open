## 外部 AI 剪辑接入

用户要求用本软件剪辑时，在本安装目录运行 `kb-agent.cmd start`。它会启动未运行的编辑器，或让已运行的编辑器立即开启 MCP 并切换到「全部工具」。已有窗口时也可单独执行 `kb-agent.cmd enable`。不需要改配置文件、手动复制令牌或重启软件。使用 `kb-agent.cmd check` 检查连接。付费、授权和实验功能沿用用户设置。

用 `get_agent_access` 查开关，对任务需要的普通剪辑功能调用 `set_agent_access`，传 feature 和 enabled。仅用户要求时改变 autoRun。付费免确认、录屏、电脑控制、账号和发布不在开放范围。

先确认当前工程。需要本机模型时用 `list_local_models` 查找清单，只对缺失的任务依赖直接调用 `install_model`，传 provider 和 modelId。已有完整文件会跳过。长任务返回 jobId 时用 `wait_job` 查询进度，完成后继续原步骤。不得传入外部下载地址或绕开用户限制。


# 剪辑高手9527开源版 · 给 AI 工具的接入说明

> For AI agents: this folder is the install directory of 剪辑高手9527开源版 (ClipMaster9527), a local video editor that exposes its editing tools over MCP (server name `kb-clip-open`). Run `kb-agent.cmd setup --client <your-id>` in this folder to add it to your own MCP config, reload your MCP servers, then run `kb-agent.cmd check`. Details below (in Chinese).

这个目录是「剪辑高手9527开源版」（视频剪辑软件）的安装目录。软件通过 MCP 把剪辑功能开放给 AI 工具：导入素材、转写、剪口误和停顿、字幕、包装、配乐、剪辑风格、导出成片。MCP 服务名是 `kb-clip-open`。

你（AI 工具）按下面做，就能用你自己的模型操作这个软件剪视频。

## 1. 把 kb-clip-open 接进你自己的 MCP 配置

在这个目录里运行（Windows 终端、PowerShell 都行；路径里有空格要加引号）：

```
kb-agent.cmd setup --client <你是哪个工具>
```

`--client` 写你自己：

| 你是 | 写 |
|---|---|
| Claude Code | `claude-code` |
| Claude Desktop | `claude-desktop` |
| Codex（命令行、IDE 插件、ChatGPT 桌面版的 Codex） | `codex` |
| Cursor | `cursor` |
| Windsurf | `windsurf` |
| Kiro | `kiro` |
| VS Code / GitHub Copilot | `vscode` |
| Cline | `cline` |
| Roo Code | `roo` |
| Gemini CLI | `gemini` |
| Qwen Code | `qwen-code` |
| OpenCode | `opencode` |
| Kimi Code | `kimi-code` |
| MiMo Code / 小米 MiMo 电脑版 | `mimocode` |
| 不确定 | `auto`（把这台电脑上找到的这些工具都接上） |

它会：
- 把 kb-clip-open 写进你的 MCP 配置文件（只加 kb-clip-open 这一项，别的不动；改之前备份原文件；文件里有注释就不改，给出要手动合并的那一段）；
- 在剪辑高手9527开源版 里打开 MCP 接口、写好命令行桥（配置里不含令牌，软件换端口、换令牌都不用改）。

写完以后**重新加载你的 MCP 配置**（或者新开一个会话），kb-clip-open 才会出现在你的工具列表里。

只能在界面里加 MCP 的工具（豆包电脑版、Trae、Cherry Studio、千问办公、Kimi Work）写不了文件：运行 `kb-agent.cmd print --client <doubao / trae / cherry-studio / qwen-work / kimi-work>`，把打印出来的内容告诉用户，请他在那个工具的界面里填。

上面没有的工具：`kb-agent.cmd print --client stdio` 打印通用写法（命令行方式 stdio），填进你的「添加 MCP 服务 → 本地命令」。

## 2. 确认连上

```
kb-agent.cmd check
```

看到「✓ 连上了：N 个工具」就好了。连不上时它会说原因，常见的是：
- 剪辑高手9527开源版 没开 → 运行 `kb-agent.cmd start` 打开它，等启动好再 check；
- MCP 接口没开 → 在安装目录运行 `kb-agent.cmd enable`，再用 `kb-agent.cmd check` 核对。仍未连上时检查本机端口。

`kb-agent.cmd clients` 能看到这台电脑上找到了哪些 AI 工具、配置文件在哪。

## 3. 开始剪

- 先调 `app_status`（软件现在开着什么工程、素材库里有什么）和 `editing_guide`（剪辑流程和规矩），再按用户的要求剪。
- 想套用现成的剪辑风格：`list_styles` 看有哪些，`pick_style` 选一个。
- 工具直接改软件里当前打开的工程，用户在软件界面上能实时看到，每一步都能撤销。
- 用户要成片时用 `export_video` 导出。单条按内容填写 `publishTitle`、`publishDescription`，多条通过 `publishCopies` 按 `timelineId` 分别填写。
- 发布标题、简介、话题只用纯文字。不要插入素材来源地址、下载地址、授权链接或素材文件路径。必要的作者、机构和授权名称用文字注明。完整来源另存本地文档，封面和视频路径仍放在各自字段。
- 成片由用户手动上传。在最终回复中逐条列出 `manualUpload` 中的标题、简介、所有封面地址和视频地址。每个值独占一行，路径保持原始完整格式，不加引号或链接标记。没有输出的文件要说明原因，不猜文件名。
- 账号管理和自动发布默认关闭。未开启时禁止调用或绕过。剪辑、导出、写文案都不表示同意上传或发布。
- 软件里的内置 AI 正在跑任务时，你的调用会被拒绝（免得两边同时改一个工程），等它跑完再调。

## 注意

- 只在这台电脑上能用：服务只监听本机（127.0.0.1）。网页版、云端的 AI 连不到。
- 不要把软件「设置 → MCP 接口」里的访问令牌发到网上；命令行方式的配置里本来就不含令牌。

## 右侧剪辑工作台和角色分镜

- 只有用户明确要打开工作台时才调用 open_editor_panel。用支持右侧浏览器面板的 Codex 打开返回的本机临时地址，不能把地址发到聊天或外部网站。本人核对配对码并确认。用 action=status 验证 displayed。关闭用 action=close。弹窗、激活、其他授权和系统操作留在桌面。用户直接修改过时间线时，重新读取剪辑点后再续剪。
- 角色分镜须启用 greasePencil2d。功能介绍用 plan_dashan_film 加 purpose=showcase。核对 catalog 的内置数量，在 feature 标明功能、在 source 标明自录来源。案例及其对照都给 example=true，按 coverage 检查占比，默认建议控制在一成以内。教程用 tutorial。实机录屏与字幕另行放入时间线。
- 固定同一条授权参考声。用素材库干声的 audioAssetId 复核台词时长和配音，听检异常段。调用 make_dashan_2d 时带上同一个 audioAssetId 和有效的 storyId。常规转身切到左行，只有明确要求一整圈才使用 SPIN。账号操作和实际发布需单独授权。
