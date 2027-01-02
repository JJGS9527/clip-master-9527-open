# 剪辑高手9527 开源版 0.1.8 · Windows x64 便携版

**下载后请先把整个 ZIP 解压到有写入权限的本地目录，再运行 `ClipMaster9527Open.exe`。** 不能只取出一个 EXE。无需安装 Node.js 或另装 FFmpeg，启动后可以直接剪辑。

便携版附带 [分层剪辑入门](editing-layers.md)、[本版更新](updates.md) 和 [Codex 插件说明](codex-plugin.md)。[前往 v0.1.8 发布页](https://github.com/JJGS9527/clip-master-9527-open/releases/tag/v0.1.8) 下载程序、源码和校验清单。

在对话区选择本机 CLI 后，用右边的模型选择器切换模型。打开 Codex 右侧剪辑工作台，需插件 1.3.0、兼容客户端和用户在桌面配对。猪大山动画在实验功能里单独开启，需要外部 Blender 5.3。

外部 Agent 可用 `get_agent_access` 查看本机开关。用 `set_agent_access` 传入单个 `feature` 和布尔值 `enabled`。例如开启三维合成，传 `{"feature":"scene3d","enabled":true}`。只在用户要求时改变 `autoRun`。无需手动重启。付费免确认、录屏、电脑控制、账号管理、自动发布等权限不开放。

## 第一次使用

1. 建议使用 Windows 10 / 11 的 64 位电脑。找到 ZIP 和同目录的 `SHA256SUMS.txt`，在 PowerShell 中用 `Get-FileHash -Algorithm SHA256 .\ClipMaster9527Open-0.1.8-Windows-x64.zip` 核对文件。这个便携包没有代码签名。若系统提示风险，先核对发布者和校验值。
2. 解压到独立目录。请保留 `resources`、`locales` 和所有 DLL 的相对位置。程序在同级的「用户数据」里保存本版的配置和运行库。首次启动请留出解压和初始化的空间。
3. 新建工程，导入自己的视频并拖到时间线。拖动播放头，切开片段，加一条字幕，在导出窗口选择输出文件。工程使用 `.jjgs9527` 后缀。移动工程时请一起保留原始媒体。
4. 想试剪辑技能，可以打开 AI 对话中的技能预览，或者访问[剪辑技能样片页](https://jjgs9527.github.io/clip-master-9527-open/showcase.html)。便携版内置 38 个样片分组的 659 条演示，有些含快速切换和闪光。其他工具技能请参阅[功能目录](https://jjgs9527.github.io/clip-master-9527-open/catalog.html)。
5. 让 Agent 在本目录执行 `kb-agent.cmd start` 可直接开启全部 MCP 工具，首次连接按所用客户端生成配置。[接入步骤与权限说明](https://github.com/JJGS9527/clip-master-9527-open/blob/main/docs/mcp.md)。默认关闭。启用后，令牌只用于授权客户端连接本机服务，请保留在自己的电脑上。

6. 「风格包」内有蓝纸片场.GSmotion。把文件拖进素材库，在「AI 剪辑风格」选中带转录的视频或已有字幕，先预演，再应用到时间线。

## 从旧版本升级

把新 ZIP 解压到独立目录，保留原有程序和工程媒体。先新建工程核对素材路径。账号管理和自动发布默认关闭。AI 导出后会给出标题、简介、各比例封面和成片地址，供用户手动上传。

### 选用随包的本地插件

解压目录的 Codex 文件夹内有插件市场清单和 clip-master 1.3.0。用本机已配置的 Node.js 运行插件，使用 connect_editor 开启本机 MCP 全部工具，缺少的模型可用 install_model 按需下载。插件单独启用，双击编辑器不会更改 Codex 设置。 [本地接入步骤](codex-plugin.md)

## 随包内容和选装项

- 包含 Windows x64 桌面程序、多轨编辑、内置动效与图形资源、技能样片、乐谱插件、FFmpeg 8.1 共享库版和 FFprobe。便携包不包含个人账户、云服务密钥或用户工程。
- 开源版免费使用，不要求卡密。开源版有 53 项技能，其中 36 组共 657 种剪辑风格。专业版有 76 项技能，其中 59 组共 1,140 种剪辑风格。两版另有 1 种行业样式。选择付费云模型时，服务商可按自己的规则计费。
- 大型语音识别、语音合成、抠像、生成和口型模型，以及部分外部宿主、素材包与三维角色工程需另配。清亮女声是参考音色，合成新文案还需要配套引擎和模型。请查看[组件对应表](https://github.com/JJGS9527/clip-master-9527-open/blob/main/docs/setup.md)。
- 不要把「用户数据」文件夹上传或转发。使用新版本时建议先解压到新目录，备份自己的工程、素材和设置后再迁移。请不要覆盖专业版。
- Windows x64 以外的平台未提供本次便携包。遇到问题可在 [GitHub Issues](https://github.com/JJGS9527/clip-master-9527-open/issues) 提交复现步骤和脱敏后的报错。

## 源码与许可

主程序采用 GPL-3.0-only。同版源码为发布页中的 ClipMaster9527Open-0.1.8-src.zip。「说明」目录收录许可、素材来源和构建信息。FFmpeg 版本、构建脚本和源代码地址见「源码与更新.txt」。

从源码重建此便携版可按顺序运行 `npm ci`、`npm run setup:ffmpeg`、`npm run dist:open`。这条打包命令只使用公开仓库的程序与资源、锁文件依赖和固定版本的 FFmpeg。结果在 `apps/desktop/release/open-*/` 下。
