# 参与剪辑高手9527 开源版

感谢你愿意试用、复现问题或一起改进编辑器。先读[从源码启动](docs/setup.md)和[代码地图](docs/technical.md)。仓库自有代码按 [GPL-3.0-only](LICENSE) 提供，贡献前请确认你有权按适用条款提供所含代码和资源。

[Wiki 手册](docs/wiki/Home.md) · [社区交流约定](CODE_OF_CONDUCT.md) · [安全问题私密报告](SECURITY.md)

## 反馈实际问题

在 [Issues](https://github.com/JJGS9527/clip-master-9527-open/issues) 搜索相同现象，找不到时请选[程序问题、功能建议或文档纠错](https://github.com/JJGS9527/clip-master-9527-open/issues/new/choose)。写明以下信息更容易复现。

- 软件版本或 Git 提交号、Windows 版本、Node.js 版本、显卡与驱动。注明开发模式还是构建后运行。
- 从新工程起的最少步骤、启用的实验开关、期望与实际结果。时间线问题请写画幅、帧率、所在轨道与异常帧的时间码。
- 导入、输出或声画同步问题请给出编解码信息和可公开的小样，外部模型写明版本及是否已安装。人像和声音优先用[示例工程](examples/README.md)复现。
- 分享前请检查截图、报错、工程 JSON 和日志，移除个人姓名、路径、令牌、Cookie、账号与私人素材。涉及敏感安全问题时不要公开具体细节或真实凭据。

## 改代码

从当前 `main` 创建分支，一次解决一个可验证的问题。根目录安装依赖。修改效果参数时核对初始值、范围、序列化、预览以及导出。涉及工程格式时保留旧工程的读取路径、同名保护和原文件。增加需授权的操作时说明权限和失败后的状态。

```powershell
npm ci
npm test
npm run typecheck
npm run build
node scripts/verify-open.mjs --built
npm run docs:check
```

按改动范围做实机核对。短片段可检查开头、变更前后各一帧、最后一帧和声音尾部。人像效果可用 `npm run demo` 比较多种参数下的边界。请在 PR 中说明改动、测试环境、通过的项目和未覆盖的情况。

## 文档、效果与插件

- [插件 SDK](packages/plugin-sdk/README.md)和[示例](packages/plugin-sdk/examples)说明命令、样式和权限。提供插件时注明其文件访问、网络、宿主或模型要求。
- [Wiki 的文档源文件](docs/wiki/Home.md)保存在 `docs/wiki`。在首页表格中链接新页面，图片和文档用相对路径。运行 `npm run docs:wiki -- --output ../wiki-export`，可将适配 GitHub Wiki 的页面、侧栏与页脚写到空目录。导出命令只生成本地文件。发布前请与当前 Wiki 的历史版本对比，保留网页版的有效修改。
- 变更剪辑技能时，用 `npm run docs:stats` 更新[风格分组明细](docs/style-counts.md)和中英文图。检查两种语言的 README、版本对比、Wiki 和样片页，执行 `npm run docs:check` 核对数量、链接和媒体校验值。
- 修改[窗口手册](docs/windows.md)后运行 `npm run docs:windows`，文档检查会核对当前页面与表格是否一致。
- 注册表有变更时检查关联文档，执行 `npm run docs:catalog`、`node scripts/build-catalog.cjs --check` 和 `npm run docs:check`。在浏览器打开 `docs/catalog.html`，确认名称、内部编号、条件和参数含义。
- 插件或 MCP 工具范围变化后在新配置核对实际清单。更新[工具索引](docs/reference/mcp-index.json)时只包含公开定义，说明统计条件。不要复制会话或鉴权信息。
- 新增图片、音频、字体或模型时给出作者、链接、许可、改动和复现方法。具有使用权但不允许再分发的文件，请提供原作者来源和准备方法。不要提交用户目录、缓存、安装包或大型个人素材库。
