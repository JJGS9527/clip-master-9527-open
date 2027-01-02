# Codex 与 MCP

想让 Codex 帮你剪片，先打开**工程副本**。下面用 v0.1.8 桌面版和 1.3.0 插件，把一条字幕提前 6 帧。字幕的时长、视频和声音都应保持原样。

[![Codex 修改滑板镜头里的字幕，点击看实机录屏](../media/mcp/final.webp)](https://jjgs9527.github.io/clip-master-9527-open/#mcp)

## 连接本机工程

在 Windows 上启动剪辑高手，打开要试剪的工程。开源版和专业版共用同一插件，同时运行时要指明版本。下面两种安装方式选其一。

- **便携包安装**　选择解压目录下的 `Codex` 本地插件市场，里面有 `.agents/plugins/marketplace.json`。保留目录结构。[插件接入步骤](../codex-plugin.md)
- **通过 GitHub 安装**　也可用已配置 Git、Node.js 22 或以上版本和支持插件的 Codex CLI，在同一 Windows 用户下执行下面的命令。已用本地市场安装的用户可直接跳到下一节。

```powershell
codex plugin marketplace add https://github.com/JJGS9527/clip-master-9527-open.git --ref main --sparse .agents/plugins --sparse codex-plugins/clip-master
codex plugin add clip-master@jjgs9527
codex plugin list --marketplace jjgs9527
```

重新打开 Codex，使用 Windows 本地对话。编辑器首次运行时默认关闭 MCP。调用 `connect_editor` 会开启本机服务并选择「全部工具」。单独查询 `app_status` 不会开启服务。

## 先核对，再改一条字幕

> 连接剪辑高手开源版，只读当前工程。告诉我工程名、时间线名、帧率和第一条字幕的文字、开始帧与时长。先不要改动。

核对目标后，选一条开始位置大于第 6 帧的字幕。

> 只把刚才核对的那条字幕提前 6 帧，保持时长，保留视频和音频轨。给我看修改前后的起止帧和一帧预览。先不要覆盖原工程。

在 [30 fps 的实机例子](https://jjgs9527.github.io/clip-master-9527-open/#mcp) 里，字幕从第 416 帧移到第 410 帧，提前 0.2 秒，时长仍是 37 帧。如果遇到同名工程或多个窗口，先核对目标再重试。

## 在右侧打开编辑窗口

在支持右侧浏览器标签的 Codex 桌面客户端里说「连接剪辑高手，在右侧打开剪辑工作台」。核对配对码，在剪辑高手桌面端确认。可以在右侧拖动播放头和片段边缘，**回听声音请用桌面端**。结束时点「断开」或关闭面板，停用 MCP 可阻止新连接。

| 现象 | 先检查 |
| --- | --- |
| 找不到插件 | 核对安装用户、插件启用状态和版本。更新剪辑高手后，旧插件仍需单独更新。 |
| 连到另一版软件 | 明确指定 `edition` 为 `open` 或 `pro`，重新核对工程名。 |
| 缺少语音模型 | 用 `list_local_models` 查安装状态，确认磁盘空间，按需用 `install_model` 下载。 |
| 使用其他客户端 | 打开「设置 → MCP 接口（外部 Agent）」，按[对应客户端说明](../mcp.md)配置。 |

只连接可信客户端。令牌、配对码和临时地址留在本机。预览画面与转录文字可能进入当前对话，请先确认素材可分享。[分层编辑示例](../editing-layers.md)　·　[工具清单](../../codex-plugins/clip-master/server/tools.json)
