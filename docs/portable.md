# 剪辑高手9527 开源版 · Windows x64 便携版

**下载后请先把整个 ZIP 解压到有写入权限的本地目录，再运行 `ClipMaster9527Open.exe`。** 不能只取出一个 EXE。无需安装 Node.js 或另装 FFmpeg，启动后可以直接剪辑。

[下载 v0.1.5 便携版](https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.5/ClipMaster9527Open-0.1.5-Windows-x64.zip) · [校验值和对应源码](https://github.com/JJGS9527/clip-master-9527-open/releases/tag/v0.1.5) · [查看操作指南](https://jjgs9527.github.io/clip-master-9527-open/windows.html)

## 第一次使用

1. 建议使用 Windows 10 / 11 的 64 位电脑。下载 ZIP 和同版 `SHA256SUMS.txt`，在 PowerShell 中用 `Get-FileHash -Algorithm SHA256 .\ClipMaster9527Open-0.1.5-Windows-x64.zip` 核对文件。这个便携包没有代码签名。若系统提示风险，先核对发布者和校验值。
2. 解压到独立目录。请保留 `resources`、`locales` 和所有 DLL 的相对位置。程序在同级的「用户数据」里保存本版的配置和运行库。首次启动请留出解压和初始化的空间。
3. 新建工程，导入自己的视频并拖到时间线。拖动播放头，切开片段，加一条字幕，在导出窗口选择输出文件。工程使用 `.jjgs9527` 后缀。移动工程时请一起保留原始媒体。
4. 想试剪辑技能，可以打开 AI 对话中的技能预览，或者访问[剪辑技能样片页](https://jjgs9527.github.io/clip-master-9527-open/showcase.html)。便携版内置 38 个剪辑技能的 659 条演示，有些含快速切换和闪光。其他工具技能请参阅[功能目录](https://jjgs9527.github.io/clip-master-9527-open/catalog.html)。
5. 想让 Agent 调用时间线，打开设置里的 MCP 服务，按所用客户端生成配置。[接入步骤与权限说明](https://github.com/JJGS9527/clip-master-9527-open/blob/main/docs/mcp.md)。默认关闭。启用后，令牌只用于授权客户端连接本机服务，请保留在自己的电脑上。

6. 「风格包」内有蓝纸片场.GSmotion。把文件拖进素材库，在「AI 剪辑风格」选中带转录的视频或已有字幕，先预演，再应用到时间线。

## 从旧版本升级

将新 ZIP 解压到独立目录，保留原目录和工程媒体。新版本仍能打开旧工程。账号管理和自动发布默认关闭，旧版本保存的这两项开关不会自动延续。AI 导出后会给出标题、简介、各比例封面和视频地址，复制到平台手动上传即可。

[本版功能与操作步骤](https://github.com/JJGS9527/clip-master-9527-open/blob/v0.1.5/docs/updates.md)

## 随包内容和选装项

- 包含 Windows x64 桌面程序、多轨编辑、内置动效与图形资源、技能样片、乐谱插件、FFmpeg 8.1 共享库版和 FFprobe。便携包不包含个人账户、云服务密钥或用户工程。
- 开源版免费使用，不要求卡密。两版都有 53 项通用技能，专业版增加 22 项剪辑师系列技能。选择付费云模型时，服务商可按自己的规则计费。
- 大型语音识别、语音合成、抠像、生成和口型模型，以及部分外部宿主、素材包与三维角色工程需另配。清亮女声是参考音色，合成新文案还需要配套引擎和模型。请查看[组件对应表](https://github.com/JJGS9527/clip-master-9527-open/blob/main/docs/setup.md)。
- 不要把「用户数据」文件夹上传或转发。使用新版本时建议先解压到新目录，备份自己的工程、素材和设置后再迁移。请不要覆盖专业版。
- Windows x64 以外的平台未提供本次便携包。遇到问题可在 [GitHub Issues](https://github.com/JJGS9527/clip-master-9527-open/issues) 提交复现步骤和脱敏后的报错。

## 源码与许可

主程序采用 GPL-3.0-only。发布页提供同版源码和 FFmpeg 对应上游源码、构建脚本。解压目录中的「说明」收录许可、素材来源和校验清单。Markdown 文件内的相对链接按[仓库目录](https://github.com/JJGS9527/clip-master-9527-open/tree/v0.1.5)组织。

从源码重建此便携版可按顺序运行 `npm ci`、`npm run setup:ffmpeg`、`npm run dist:open`。这条打包命令只使用公开仓库的程序与资源、锁文件依赖和固定版本的 FFmpeg。结果在 `apps/desktop/release/open-*/` 下。
