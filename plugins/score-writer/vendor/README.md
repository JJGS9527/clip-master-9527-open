# 第三方库

| 文件 | 来源 | 版本 | 许可证 |
|---|---|---|---|
| `opensheetmusicdisplay.min.js` | [OpenSheetMusicDisplay](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay)（npm `opensheetmusicdisplay`，`build/opensheetmusicdisplay.min.js` 原样拷贝） | 3.0.0 | BSD-3-Clause，见 `OSMD-LICENSE.txt` |

OSMD 的打包文件里带了它依赖的 VexFlow 1.2.93（MIT）、JSZip（MIT / GPLv3 双许可，按 MIT 用）和 loglevel（MIT）。

升级时：`npm pack opensheetmusicdisplay`，解开后拷贝 `package/build/opensheetmusicdisplay.min.js` 和 `package/LICENSE`。
插件面板的 CSP 不允许 `eval` / `new Function` / WebAssembly，换版本后要在软件里打开乐谱面板确认能画谱（`plugins/score-writer-dev/e2e.mjs`）。
