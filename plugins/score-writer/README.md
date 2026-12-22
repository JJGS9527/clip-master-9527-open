# AI 乐谱（剪辑高手9527 插件）

在剪辑高手的 AI 对话窗口里直接说「写一首……」「把第 5 小节改成……」，AI 把五线谱写进「乐谱」窗口，窗口实时更新（改过的小节会闪一下）。写好后导出 MusicXML，用 MuseScore 打开继续编辑、试听、打印。

## 安装
- **随软件自带**：`npm run dist` 时 `apps/desktop/packaging/stage-plugins.mjs` 把它校验后带进安装包（`resources\plugins\score-writer`），装好软件就有，技能「AI 乐谱」默认开着。不能卸载，可以在「设置 → 插件」里停用、关掉技能。开发版直接读仓库里的这个文件夹。
- 用户另外装了同 id、版本更高的 .kbplugin 时，用用户装的那份；软件自带的版本更高时用自带的。
- 开发时也可以「设置 → 插件 → 添加开发目录」选这个文件夹：开发目录优先，改了文件 1–2 秒内自动重新加载。
- 单独发给别人：`node packages/plugin-sdk/dist/kb-plugin.mjs pack plugins/score-writer --out score-writer-0.1.0.kbplugin`。
- 可选：在插件详情里把插件设为「常驻」，AI 每一轮都直接带着这些命令，不用先加载技能或搜索。

## 用法
- 对 AI 说：「写一首 16 小节的 D 大调钢琴小品，3/4 拍，温柔一点」「给这首加一条大提琴」「第 9–12 小节的和声换得更有色彩」「整首降一个全音」「填上歌词：……」。
- 乐谱窗口（「设置 → 扩展 → AI 乐谱」打开，AI 新建乐谱时也会自动打开）：切换乐谱、▶ 试听（简单音色，听个大概）、撤销 / 重做、缩放、导出 MusicXML。
- 窗口默认浮在界面上；标题栏点「停靠」变成界面里的一个面板标签，停靠着时上方点「弹出为窗口」变回浮窗。关软件时开着的浮窗、停靠着的标签，下次启动都还在。
- 正式的音色、排版和打印用 MuseScore：导出的 `.musicxml` 直接用 MuseScore 4 打开。

## 能写什么
- 多声部（最多 16 个），钢琴类乐器两行谱表，每行谱表两条独立旋律线（voice 1 / 2）。
- 音符、休止、和弦、附点、三 / 五 / 六连音、连线、圆滑线、力度和渐强渐弱、断音 / 重音 / 保持音 / 强音 / 延长记号。
- 和弦名、歌词（中文一字一音、英文分音节、多段歌词）、调号 / 拍号 / 速度变化、弱起、反复记号、跳房子、排练号、表情文字、终止线。
- 乐器：钢琴、电钢琴、风琴、竖琴、古筝、人声（女高、女低、男高、男低）、弦乐四件、二胡、长笛、笛子、双簧管、单簧管、大管、萨克斯、小号、圆号、长号、大号、吉他、电吉他、电贝斯、琵琶。移调乐器（单簧管、小号、萨克斯、圆号）和八度移调乐器按实际音高写，导出时程序换成记谱音高。
- 暂时不支持：打击乐（鼓谱）、装饰音、琶音记号、踏板、从 MusicXML 导入现有乐谱。

## 权限
只要 `ui.panel`（乐谱面板）和 `files.dialog`（导出时弹保存对话框）。不读工程、不联网、不改时间线。乐谱存在插件私有存储里（上限 1 MB，大约能放几十份乐谱；当前乐谱保留最近 25 步撤销）。

## 文件
| 路径 | 作用 |
|---|---|
| `main.mjs` | 后台脚本：注册命令，读写存储，撤销记录 |
| `lib/theory.mjs` | 音高、调号、拍号、时值、和弦名、移调 |
| `lib/notation.mjs` | 记谱写法（`C4q` `[C4 E4 G4]h` `{3 …}`）的解析和规范化 |
| `lib/score.mjs` | 乐谱模型和所有修改操作 |
| `lib/musicxml.mjs` | 导出 MusicXML（临时记号、符杠、连线、歌词、和弦名、移调乐器） |
| `lib/playback.mjs`、`panel/synth.mjs` | 面板试听 |
| `lib/instruments.mjs` | 乐器表（谱号、音域、移调、MusicXML 音色 id） |
| `panel/` | 乐谱面板（OpenSheetMusicDisplay 画谱） |
| `skills/score-writing/` | AI 技能：流程、记谱写法、作曲要点 |
| `vendor/` | OpenSheetMusicDisplay 3.0.0（BSD-3-Clause） |

## 开发自检（在 `口播剪辑\` 下）
- 单元：`node plugins/score-writer-dev/unit.mjs`
- MuseScore 能不能打开导出的谱：单元自检会把示例写进 `plugins/score-writer-dev/out/*.musicxml`，再用 `MuseScore4.exe -r 90 -T 20 -o x.png x.musicxml` 转成图片看。
- 端到端（真实软件 + 面板截图）：见 `plugins/score-writer-dev/e2e.mjs` 开头的说明。
