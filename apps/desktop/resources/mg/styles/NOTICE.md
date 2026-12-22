# 风格模板（改编自 mg-styles-15）

`resources/mg/styles/` 和 `resources/mg/examples/style-*.html` 改编自 mg-styles-15（https://github.com/Vincentwei1021/mg-styles-15）：
15 种 MG 动态设计风格，每种一支 10 秒成片，画面全部是网页代码逐帧渲染的。这里收了其中 14 支；
04-3d-render 的画面是 Blender 渲染的序列帧（原仓库里没有），做不成模板，只进了风格指南（mg_reference topic=styles）。

由 `scripts/build-mg-styles.mjs` 生成（2026-10-20），别手改；`_shared/bridge.js` 是手写的。

## 许可

- mg-styles-15 的代码、提示词、文档和成片（含原片声音）：MIT License，Copyright (c) 2026 Vincentwei1021，原文见 `LICENSE-mg-styles-15.txt`。
- 按原仓库 README 的说明，片子里的第三方文件都是 CC0 或公有领域：纸张纹理（`_shared/textures/paper/Paper001_4K_color.jpg`，ambientCG）、
  片中的照片（06 拼贴、18 花字、19 贴纸等）、原片声音里用到的乐器采样（VCSL）。其余纹理（颗粒 / 灰尘 / 和纸）原仓库没有列为第三方文件，随项目按 MIT。
- 08 形变的 `glyphs.json`：字形轮廓取自 SIL OFL 1.1 许可的字体，仍按 OFL 1.1。
- 19、22 的世界地图数据不再单独拷贝，直接用程序自带的 world-atlas（ISC；数据来自 Natural Earth，公有领域），两份文件逐字节相同。
- 字体：见 `_shared/fonts/README.md`（OFL 1.1 / Apache 2.0，许可原文在 `_shared/fonts/licenses/`）。

## 相对原片改了什么

- 资源路径换成本地地址：`kb-mg://lib/mg/styles/<名>/`、`_shared/textures/`，以及程序自带的库（three、d3、topojson-client、opentype.js、simplex-noise、world-atlas）；去掉 importmap。
- `index.html` 里的内联脚本挪到同目录的 `inline-*.js`（模板 HTML 只留结构和样式）。
- 字体换成随程序分发的 OFL / Apache 字体：HarmonyOS Sans SC、阿里巴巴普惠体、阿里妈妈数黑体、资源圆体按原名字映射到思源黑体（Noto Sans SC）。
- 主要文字改成模板参数（`window.MGS`，见 `_shared/bridge.js`）；12 弥散玻璃的界面字体默认带上中文字体，回复里有中文时逐字浮出。
- 原片声音：从成片 `videos/<片名>.mp4` 原样抽出 AAC 音轨（`<名>/audio.m4a`），场景用 `MG.music({ track })` 铺底。
- 加了 `_shared/bridge.js`：把每支片子的 `window.renderAt(t)` / `window.__ready` 接到 MG 运行时。

## 模板

| 模板 | 原片 | 风格 · 片名 | 尺寸 |
| --- | --- | --- | --- |
| style-flat-vector | 01-flat-vector | 扁平矢量动画 · popwise「One Dot」 | 1920×1080 |
| style-line-art | 02-line-art | 线条动画 · ATELIER LINEA「一笔画」 | 1920×1080 |
| style-isometric | 03-isometric | 等轴 2.5D · ISOPOLIS「让城市自己生长」 | 1920×1080 |
| style-cel-boil | 05-cel-boil | 逐帧手绘 / 线条沸腾 · 手作 HAND MADE | 1920×1080 |
| style-collage | 06-collage | 拼贴剪贴 · NOGGIN 脑洞季刊 | 1920×1080 |
| style-liquid | 07-liquid | 液态流动 · drop.「万物始于一滴」 | 1920×1080 |
| style-morph | 08-morph | 形变动画 · morphe.「一形万象」 | 1920×1080 |
| style-bauhaus | 09-bauhaus | 几何构成 / 包豪斯 · 二十拍构成 KONSTRUKTION | 1920×1080 |
| style-synthwave | 10-synthwave | 复古 80s Synthwave / VHS · NEON DRIVE | 1920×1080 |
| style-aurora-glass | 12-aurora-glass | 弥散渐变 / 玻璃拟态 · Aurora「思考，自有光」 | 1920×1080 |
| style-hanazi | 18-hanazi | 综艺花字 · 喵呜日记 EP.07 | 1080×1920 |
| style-paperclip | 19-paperclip | 粗描边贴纸人科普 MG · 一部手机里，藏着多少种元素？ | 1920×1080 |
| style-pixel | 20-pixel | 像素风 · PIXEL QUEST 像素冒险 | 1920×1080 |
| style-hud | 22-hud | 赛博朋克 HUD / FUI · 隼眼-9 · 目标锁定 | 1920×1080 |
