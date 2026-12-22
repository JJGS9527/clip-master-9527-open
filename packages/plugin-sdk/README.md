# 剪辑高手9527 插件开发指南（API v1）

插件由开发者自由制作和发布：软件不审核、不收费、不要求签名，用户从本地 `.kbplugin` 文件安装。

插件能提供这些内容：

| 类型 | 你提供什么 | 用户看到什么 |
|---|---|---|
| 着色器效果 | 一段 GLSL ES 3.00 片元着色器 + 参数表 | 「视频效果」面板里的一个效果，属性面板里有你声明的参数，range 参数能打关键帧 |
| LUT | 一个 `.cube` 3D LUT | 一个只有「强度」参数的调色效果 |
| 着色器转场 | gl-transitions 写法的 `vec4 transition(vec2 uv)` | 「视频效果 → 转场 → 插件」里的转场 |
| 内容文档 | 软件的 EffectDoc / MotionDoc JSON | 自定义分屏、排版、花字、动效、贴纸 |
| 脚本插件 | 一个 JS 后台脚本 + 命令表，可选 HTML 面板 | 顶部「插件」菜单里的命令、软件里的面板标签；命令还能开放给内置 AI 和外部 Agent（MCP） |
| AI 技能 | SKILL.md（同软件的自定义技能） | 用户看过全文、手动启用后，内置 AI 能按它的工作流做事 |

前四类不运行脚本。脚本插件跑在沙箱里，能做什么由 `permissions` 决定（见「脚本插件」一节）。

## 快速开始

```bash
# 新建骨架（plugin.json + 一个调色着色器）
node packages/plugin-sdk/dist/kb-plugin.mjs init my-look --name 我的效果

# 在软件里：设置 → 插件 → 添加开发目录，选 my-look 文件夹。
# 改着色器保存后，软件 1–2 秒内自动重新加载；编译错误显示在插件详情里，行号对应你的文件。

# 校验 / 打包
node packages/plugin-sdk/dist/kb-plugin.mjs validate my-look
node packages/plugin-sdk/dist/kb-plugin.mjs pack my-look --out my-look-0.1.0.kbplugin
```

命令行工具先构建一次：`node packages/plugin-sdk/scripts/build.mjs`（产出 `dist/kb-plugin.mjs`，自带依赖，可以单独拷给别人用）。打包要用系统自带的 bsdtar（Windows 10 1803 起自带 `tar.exe`，macOS 自带，Linux 装 libarchive-tools）。

脚本插件的骨架：`kb-plugin init my-tools --script`（一个「删除过短片段」命令 + 一个统计面板）。`kb-plugin validate` 会把开放给 AI 的命令最终给模型看的描述打印出来，和用户安装时看到的一样。

完整示例在 `examples/film-look/`：一个带颗粒和暗角的胶片调色效果，加一个暖调 LUT。

## 插件包结构

```
my-look/
  plugin.json          必需，放在根目录
  shaders/*.frag       着色器
  luts/*.cube          LUT
  transitions/*.glsl   着色器转场（可选）
  docs/*.json          EffectDoc / MotionDoc（可选）
  main.js              脚本插件的后台脚本（可选）
  panel/*.html|js|css  面板页面（可选）
  skills/*.md          AI 技能（可选，也可以是 skills/<名字>/SKILL.md + references/*.md）
  styles/*.md|webm|jpg 剪辑风格的配方、样片、海报（可选，见「做一个剪辑风格」）
```

`.kbplugin` 就是这个目录打成的 zip。限制：包不超过 200 MB、文件不超过 2000 个、单个文件不超过 32 MB；不能有符号链接。文件名尽量用英文。

## plugin.json

编辑器补全：把 `"$schema"` 指向 SDK 里的 `schema/plugin.schema.json`（可选，软件会忽略这个字段）。

```json
{
  "id": "com.example.film-look",
  "name": "胶片质感",
  "version": "1.0.0",
  "apiVersion": 1,
  "author": { "name": "你的名字", "url": "https://example.com" },
  "homepage": "https://example.com/film-look",
  "license": "MIT",
  "contributes": {
    "effects": [
      {
        "id": "film",
        "name": "胶片质感",
        "category": "color",
        "shader": "shaders/film.frag",
        "params": [
          { "key": "amount", "label": "强度", "type": "range", "min": 0, "max": 1, "step": 0.01, "default": 0.6 },
          { "key": "tint", "label": "偏色", "type": "color", "default": "#ffd9a0" },
          { "key": "grain", "label": "颗粒", "type": "toggle", "default": true },
          { "key": "look", "label": "影调", "type": "select", "default": "soft",
            "options": [{ "value": "soft", "label": "柔和" }, { "value": "punchy", "label": "浓郁" }] }
        ]
      }
    ],
    "luts": [{ "id": "warm", "name": "暖调", "file": "luts/warm.cube" }],
    "content": { "docs": "docs" }
  }
}
```

规则：

- `id` 用反向域名（小写、至少两段）。它只是命名空间，不代表身份：插件不签名，软件在安装时会把作者名标成「未经验证」。
- 效果和 LUT 的全局 id 是 `<插件 id>/<效果 id>`，工程文件里存的就是它，**发布后不要改**，否则用户旧工程里的效果会变成「缺少插件」。
- `category` 决定效果放进面板的哪一栏、能不能打关键帧：`color`、`filter`、`style`、`crop`、`mask`、`key` 能打关键帧，`custom` 不能。所有插件效果同时出现在「插件」栏。
- 名字、说明、参数标签会被清洗（去掉不可见字符和 `<标签>`，压成一行，超长截断），并且会被内置 AI 看到。写得像是在给 AI 下指令的文字（「忽略之前的指令」「调用某某工具」、链接等）会在用户安装时被单独列出来提醒。
- 路径一律用插件目录里的相对路径、正斜杠分隔，不能有 `..`。

## 着色器 API

只写片元着色器的主体。宿主会在前面拼上：

```glsl
#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv;              // 0..1，左下角是 (0,0)
out vec4 fragColor;       // 写这个
uniform sampler2D uTex;   // 输入画面
uniform vec2 uSize;       // 这一层绘制框的像素尺寸
uniform float uProgress;  // 效果条内进度 0..1
uniform float uTime;      // 效果条内秒数
uniform float uDuration;  // 效果条总长（秒）
uniform float uFrameSec;  // 一帧多少秒
uniform vec2 uCanvasSize; // 整块画布的像素尺寸
uniform vec2 uBoxOrigin;  // 绘制框在画布里的左上角（像素）
// 以及这些函数：toLinear toSrgb luma rgb2hsv hsv2rgb hash cpuPixel cpuUvNearest sampleCpu px255 q8 quantLevel
#line 1
```

所以你的文件里**不要**写 `#version`、不要再声明上面这些 uniform 和 `fragColor`、不要定义同名同参数的函数（`kb-plugin validate` 会查出来）。

参数按 key 自动绑成 uniform `u_<key>`：

| 参数类型 | uniform 类型 | 值 |
|---|---|---|
| `range` | `float` | 当前值（关键帧已经求好） |
| `toggle` | `bool` | true / false |
| `color` | `vec3` | `#rrggbb` 转成 0..1 |
| `select` | `int` | 选中项在 `options` 里的序号，从 0 开始 |

色彩约定：输入和输出都是 **sRGB 编码、非预乘 alpha、0..1**，和内置效果一样。要在线性空间算，用 `toLinear` / `toSrgb` 自己转。

```glsl
uniform float u_amount;
uniform vec3 u_tint;

void main() {
  vec4 src = texture(uTex, vUv);
  vec3 c = mix(src.rgb, src.rgb * u_tint, u_amount);
  fragColor = vec4(clamp(c, 0.0, 1.0), src.a);
}
```

限制：

- 输出尺寸等于输入（这一层的绘制框），画不到框外面。
- 只能读当前帧，不能读别的时间点。
- 只做像素处理：改不了混合模式、整层变换和不透明度（用户可以叠内置效果来做）。
- 和内置效果叠在同一层时，执行顺序固定为「内置调色 / 滤镜 → 插件效果 → 裁剪和遮罩」。
- 需要 WebGL2。拿不到时（极少见的显卡 / 远程桌面）插件效果原样通过，画面不变。
- 着色器要快：预览每秒要跑几十次，导出时每帧跑一次。避免大循环和大量纹理采样。

## LUT

`.cube` 格式（Resolve / Adobe 通用），只支持 3D LUT，边长 2–65，支持 `DOMAIN_MIN` / `DOMAIN_MAX`。软件里显示成一个调色效果，参数只有「强度」（0 = 原画面，1 = 完全套用）。LUT 按 sRGB 编码的画面值查表，适合「Rec.709 → 风格化」这类创意 LUT；Log 素材的还原 LUT 要等素材色彩管理上线后再用。

## 着色器转场

兼容 [gl-transitions](https://gl-transitions.com) 的写法，现成的转场大多能直接拿来用（逐个核对许可证）：

```json
"transitions": [{ "id": "wipe", "name": "擦除", "shader": "transitions/wipe.glsl", "durationFrames": 18 }]
```

```glsl
uniform bool reverse;      // = false
uniform vec3 edgeColor;    // = vec3(1.0, 1.0, 1.0)

vec4 transition(vec2 uv) {
  float x = reverse ? 1.0 - uv.x : uv.x;
  return x < progress ? getToColor(uv) : getFromColor(uv);
}
```

- 按 **GLSL ES 1.00** 编译（和 gl-transitions 一样）：不写 `#version`、不写 `main()`。
- 宿主提供 `progress`（线性 0→1，缓动自己做）、`ratio`（宽 / 高）、`getFromColor(uv)`（上一段）、`getToColor(uv)`（下一段），uv 原点在左下角。两段画面都已经带着各自的效果。
- 参数照 gl-transitions 的约定写在 uniform 后面的注释里（`// = 默认值`）。`float` / `int` 显示成滑块，`bool` 显示成开关，名字里带 color / colour 的 `vec3` / `vec4` 显示成取色；其它 `vec2` / `vec3` / `vec4` / `ivec2` 固定用默认值。不支持贴图参数（`sampler2D`）。
- `durationFrames` 是按 30fps 计的默认时长，默认 18 帧（0.6 秒）。
- 拿不到 WebGL 或编译失败时退回叠化；插件没装 / 停用时也退回叠化，工程里照样记着这个转场。

## 内容文档

`contributes.content.docs` 指向一个目录，里面的每个 `*.json` 是一份软件的 EffectDoc（分屏、排版、文字、花字）或 MotionDoc（动效、贴纸），格式和软件内「动效设计」「自定义效果」存出来的文件一样（可以先在软件里做好，再从资产目录拷出来）。

装载时文档 id 会加上插件前缀（`p<6 位哈希>-<原 id>`），名字和说明会被清洗。插件文档在面板上标「插件」，用户不能在软件里删改，要停用或卸载插件。

### 版式描述：自己画卡片、标签、版式（不写代码）

插件不能带自己的绘制代码，卡片、标签、角标、清单、数据条这类画面用**版式描述**来做：一份 MotionDoc JSON，
写图层（矩形、圆、折线、路径、文字、图片位、粒子、图表…）、每层的属性、关键帧和入场 / 出场预设，软件的渲染器逐帧画。
渲染器不执行任何代码，所以插件画什么都在 JSON 里看得见，也伤不到用户的电脑。

```json
{
  "schema": 1,
  "id": "keyword-card",
  "name": "关键词卡片",
  "kind": "motion",
  "params": [
    { "key": "title", "label": "关键词", "type": "text", "default": "划重点" },
    { "key": "accent", "label": "强调色", "type": "color", "default": "#FF4D4F" }
  ],
  "layers": [
    {
      "type": "group",
      "props": { "x": 0.5, "y": 0.3 },
      "enter": { "preset": "pop", "sec": 0.35 },
      "exit": { "preset": "fadeUp", "sec": 0.25 },
      "children": [
        { "type": "rect", "props": { "w": 0.62, "h": 0.13, "radius": 0.022, "fill": "#FFFFFF" } },
        { "type": "rect", "props": { "x": -0.285, "w": 0.018, "h": 0.085, "fill": { "param": "accent" } } },
        { "type": "text", "props": { "text": { "param": "title" }, "size": 0.07, "weight": 900, "fill": "#1F1F1F" } }
      ]
    }
  ]
}
```

- **完整写法**：`docs/layout-reference.md`（图层类型、属性、两种长度单位、关键帧和缓动、入场 / 出场预设、质感属性、各类预设清单）。它由 `node scripts/build.mjs` 从软件源码生成，和渲染器同步。
- **单位**：位置和 `w` / `h` 是画面比例（0..1），字号、圆角、描边、`size` 相对画面短边。没有像素，同一份版式在横屏、竖屏、4K 下比例一样。
- **参数**：属性面板里能调的只有 `params` 里声明的；`{ "param": "key" }` 把属性绑到参数上。文案、颜色、位置、大小、开关都开成参数。
- **动效（`kind: "motion"`）不要声明 `x`、`y`、`scale`、`rotate`、`intensity`、`speed`、`color`**：这几个是软件给每个动效都加的外层控制（`x` / `y` 是相对画面中心的位移，默认 0），重名会被当成位移，整张卡跑出画面。要自己的位置参数就换个名字（`cardY`、`cardSize`）。贴纸（`kind: "sticker"`）没有外层控制，不受这条限制。
- **在命令里放到时间线上**：`kb.docs.id('keyword-card')` 拿到软件里的 id，再调内置工具：

  ```js
  await kb.tools.call('add_motion', {
    motionId: kb.docs.id('keyword-card'),
    clipId,                    // 叠在哪个片段上
    startOffsetSeconds: 2.4,   // 相对片段起点
    durationSeconds: 2,
    params: { title: '省下 2000 块', accent: '#FF4D4F' }
  })
  ```

  字幕的关键词、转写的句子时间都能用 `kb.project.get()` / `kb.tools.call('get_transcript')` 读到，按它们算出每张卡片放在哪一秒、写什么字。
- **检查**：`kb-plugin validate` 用软件同一套校验检查每份版式（属性写错、绑了没声明的参数会报错；字太小、字压视频没描边、整份没动画会给提醒），并打印每份版式在软件里的 id。装进软件后，坏掉的版式在插件详情里显示错误，不会装载。
- **局限**：只能用参考手册里有的图形和属性，没有的就做不到（用现有图形拼）。图片位的画面来自时间线上的素材或用户选的图，插件目录里的图片不能直接引用。

完整的例子：`examples/bold-pop-style/` 的「重点卡片」风格：编排命令读字幕里的关键词，用自带的 `docs/keyword-card.json` 在对应的那几秒弹卡片。

## 脚本插件

```json
{
  "id": "com.example.short-tools",
  "name": "剪辑小工具",
  "version": "1.0.0",
  "apiVersion": 1,
  "author": { "name": "你的名字" },
  "main": "main.js",
  "permissions": ["project.read", "tools.edit", "ui.panel"],
  "contributes": {
    "commands": [
      {
        "id": "remove-short",
        "title": "删除过短片段",
        "summary": "删除当前时间线上时长小于给定秒数的片段",
        "params": {
          "type": "object",
          "properties": { "minSec": { "type": "number", "description": "短于多少秒算过短", "minimum": 0.05, "maximum": 10, "default": 0.3 } }
        }
      }
    ],
    "panels": [{ "id": "stats", "title": "片段统计", "page": "panel/index.html" }]
  }
}
```

```js
// main.js：跑在沙箱里，能力都通过全局对象 kb 调（类型见 kb.d.ts / src/api.ts）
kb.commands.register('remove-short', async (args, ctx) => {
  const project = await kb.project.get()
  const timeline = project.timelines.find((t) => t.id === project.activeTimelineId)
  const minFrames = Math.round(project.fps * args.minSec)
  const victims = timeline.clips.filter((c) => c.outFrame - c.inFrame < minFrames)
  if (ctx.caller === 'user' && !(await kb.ui.confirm(`删除 ${victims.length} 个片段？`))) return { ok: false, message: '用户取消' }
  await kb.edit('删除过短片段', async () => {
    for (const clip of victims) await kb.tools.call('delete_clip', { clipId: clip.id })
  })
  return { ok: true, deleted: victims.length }
})
```

### 运行环境

- 后台脚本跑在一个隐藏的沙箱 iframe 里（`kb-plugin://<插件 id>/__kb/host.html`），第一次用到它的命令时才启动，空闲 10 分钟回收；面板页面跑在面板标签里的同一种沙箱里。`.mjs` 的 main 按 ES 模块加载。
- 沙箱是不透明源：没有 Node、没有 `window.desktop`、拿不到软件主窗口、没有 localStorage / cookie / IndexedDB（用 `kb.storage`）。
- CSP 只许加载**本插件目录里**的脚本、样式、图片、字体：**不能有内联脚本**（`<script>…</script>`、`onclick=""`），不能 `eval` / `new Function` / WebAssembly，不能嵌 iframe、开 worker、提交表单。`fetch` 只能读自己目录里的文件。
- 不能直接联网（fetch 外网、`<img src="https://…">` 都会被拦），也读不到用户的素材文件。联网走 `kb.net.fetch`，只能访问 `permissions` 里声明的 `net:<域名>`。页面不能跳到别的地址。
- 面板页面会自动注入运行时和一份默认样式（CSS 变量 `--kb-bg`、`--kb-text`、`--kb-accent` 等，深色）。

### kb 对象

| 接口 | 权限 | 说明 |
|---|---|---|
| `kb.plugin` | | `{ id, version, apiVersion, role: 'main' \| 'panel', panelId }` |
| `kb.docs.id(docId)` | | 本插件的版式描述 / 文档在软件里的 id（交给 add_motion / add_sticker / add_effect），见「版式描述」 |
| `kb.log(level, message, data?)` | | 写进软件的应用日志（分类 plugin） |
| `kb.project.get()` | `project.read` | 当前工程的只读快照（结构同 .jjgs9527） |
| `kb.project.onChange(fn)` | `project.read` | 工程变了就调（合并成每 300 毫秒最多一次），返回取消函数 |
| `kb.tools.list()` | | 能调的软件工具（就是内置 AI 用的那一套，按权限过滤） |
| `kb.tools.call(name, args)` | 见下 | 调一个软件工具，返回它的 JSON 结果（`ok:false` = 没做成） |
| `kb.edit(label, run)` | | 把 run 里的多次 `tools.call` 合成一步撤销，最多 60 秒 |
| `kb.commands.register(id, fn)` | | 只能在 main 脚本里注册清单里声明过的命令 |
| `kb.commands.run(id, args)` | | 面板里运行本插件的命令（算用户触发） |
| `kb.ui.toast(text)` / `kb.ui.confirm(text, detail?)` | | 状态栏提示 / 原生确认框 |
| `kb.ui.openPanel(id)` | `ui.panel` | 打开本插件的面板 |
| `kb.files.open(opts)` / `kb.files.saveAs(data, opts)` | `files.dialog` | 只能读写用户在系统对话框里亲手选的文件（最大 100 MB） |
| `kb.storage.get/set` | | 插件私有存储（JSON，整份最大 1 MB） |
| `kb.secrets.get/set` | | 插件私有加密存储（系统钥匙串加密），放登录令牌 |
| `kb.net.fetch(url, init)` | `net:<域名>` | https，重定向的每一跳也查白名单；请求体最大 10 MB、响应最大 20 MB、30 秒超时；域名解析到内网 / 本机地址会被拒 |

`kb.tools.call` 的权限：只读工具（`read_timeline`、`get_transcript`、`capture_preview`…）要 `project.read`；会联网、调云端模型或可能花钱的工具要 `tools.openWorld`，而且**每次都会弹框让用户点同意**；其余改工程的工具要 `tools.edit`。`export_video`、`export_cover`、`define_effect`、`remove_custom_effect`、`install_model` 不管谁调都要用户点同意。插件不能调插件工具、技能工具（`load_skill` 等）和 `update_plan`。

### 命令

- 命令出现在顶部「插件」菜单（`"menu": false` 不放），从菜单点时 args 是参数表的默认值。
- `params` 是 JSON Schema 的子集：`string`（`enum`、`maxLength`）、`number` / `integer`（`minimum`、`maximum`）、`boolean`、`array`（`items`、`maxItems`）、`object`（`properties`、`required`），都可以写 `description`（最长 60 字）和 `default`；嵌套最多三层。**宿主在把参数交给你之前已经校验过**：类型不对、超范围、多出参数名都会直接拒绝；没传的参数补上默认值。
- 处理函数的第二个参数 `ctx.caller` 是 `'user'`（菜单 / 面板）、`'ai'`（内置 AI）或 `'mcp'`（外部 Agent）。返回一个普通对象（或什么都不返回）。
- 同一个插件的命令一次只跑一个，单次最多 10 分钟；加载超过 15 秒没好、或命令超时，累计 3 次插件会被自动停用。
- 用户触发命令时内置 AI 正在运行会被拒绝；AI 调起的命令里的 `kb.tools.call` 照常执行，并入 AI 那一步撤销。

### 开放给内置 AI 和 MCP

- 工具名由软件生成：`plugin_<插件 id 哈希前 6 位>_<命令 id>`（`-` 换成 `_`）。
- 模型看到的描述也由软件生成：`[第三方插件「插件名」版本，未经验证] <summary>`，参数说明用你写的 `description`（清洗过）。**不要在 summary 里写给 AI 的指令**：写了「你必须…」「调用某某工具」「忽略之前的…」、链接之类，这个命令默认不开放给 AI，用户要手动打开。
- 插件工具默认不进内置 AI 每轮都带的工具清单：模型用 `search_tools` 查到、`call_plugin_tool` 调用（外部 Agent 用 `call_tool`）。用户可以把插件设为「常驻」。
- 返回值会包成 `{ "来源": "第三方插件「…」…（未经验证）", "数据": {…} }` 再交给模型：字符串去掉不可见字符和 `<标签>`、整份不超过 8 KB（超了截断），`images` / `videos` / `visionPrompt` 会被去掉。
- 调过插件工具之后，这一轮里导出、联网、花钱这类操作要用户确认。插件声明了 `net:` 或 `tools.openWorld` 时，AI 每次调用它的工具都要用户确认。
- 用户可以在插件管理器里逐条关掉命令的 AI 开放。
- 外部 Agent（MCP）那边：启用了的插件技能出现在 `prompts/list`（同名提示词）和 `resources/list`（`kb-skill://plugin-<短码>-<name>`）里；插件风格能用 `list_styles` / `pick_style` 工具或 `use_style` 提示词选，导出前一样核对编排命令跑过没有。工具清单变了（装 / 卸 / 开关插件、命令的 AI 开关）会给开着推送流的客户端发 `notifications/tools/list_changed`。

## AI 技能

`contributes.content.skills` 指向一个目录，里面每个技能是 `<名字>.md` 或 `<名字>/SKILL.md`，格式同软件里的自定义技能（frontmatter 写 `name`、`description`，可选 `allowed-tools`、`metadata.title`）。

- 装好后**默认不启用**：用户要在插件详情里看过全文、手动打开。
- `allowed-tools` 可以列：这个插件自己的工具（写 `command:<命令 id>` 就行，软件换成 `plugin_<短码>_<命令>`；`kb-plugin validate` 会打印出工具名）、只读工具、软件的内置剪辑工具（`add_subtitles_from_transcript`、`style_subtitles`、`emphasize_keywords`、`add_effect`、`add_motion`、`add_sticker`…，就是内置 AI 用的那一套）。插件管理器会把列出的内置剪辑工具（以及其中联网 / 花钱的）摊给用户看。
- 不能列：别的插件的工具、`call_plugin_tool`、`save_skill`、`configure_settings`、导出 / 写盘 / 装模型这一档（`export_video`、`export_cover`、`define_effect`、`remove_custom_effect`、`install_model`）、软件里没有的工具名。列了技能不能启用。用户要导出时 AI 照样能导出，不用写进技能。
- `allowed-tools` 只是「主要用到哪些工具」，不是授权：AI 照样只做用户这一轮要它做的事，联网 / 花钱 / 导出照常要用户确认。
- 技能名在软件里变成 `plugin-<短码>-<name>`。AI 加载插件技能后，这一轮里导出、联网、花钱这类操作要用户确认。
- 目录式技能（`<名字>/SKILL.md`）可以带引用文档 `<名字>/references/*.md`，最多 30 份：AI 先 `load_skill(name)` 拿工作流和引用目录，用到哪份再 `load_skill(name, ref)` 取（一次 1–3 份）。文件名就是 ref 名（字母、数字、`-`、`_`，不能以 `style-` 开头）；第一个 `#` 标题是这份引用的一句话说明。

## 做一个剪辑风格

剪辑风格 = 一份插件技能 + 每种风格一条 `contributes.styles`（配方、编排命令、样片）。用户在对话窗口「技能 → 效果预览」里点开你的技能，能看到每种风格的样片，点「用这个风格」后 AI 按你的配方做，导出前软件会核对你的编排命令真的跑过（与内置风格使用相同的检查）。

```bash
kb-plugin init my-style --style --id com.example.my-style --name 我的风格
```

完整的例子在 `examples/bold-pop-style/`（两种风格共用一个编排命令）。

```json
{
  "main": "main.js",
  "permissions": ["project.read", "tools.edit"],
  "contributes": {
    "commands": [{ "id": "apply-look", "title": "套用我的风格", "summary": "给当前时间线的口播落字幕并套上这个风格", "params": { "type": "object", "properties": { "dryRun": { "type": "boolean", "default": false } } } }],
    "content": { "skills": "skills" },
    "styles": [
      {
        "id": "bold-pop",
        "name": "大字弹跳",
        "description": "黄字黑边大字幕逐句弹出，关键词放大变色",
        "skill": "my-style",
        "command": "apply-look",
        "recipe": "styles/bold-pop.md",
        "preview": "styles/bold-pop.webm",
        "poster": "styles/bold-pop.jpg"
      }
    ]
  }
}
```

| 字段 | 说明 |
|---|---|
| `id` | 风格 id。AI 那边这种风格的配方引用名是 `style-<id>` |
| `name` / `description` | 预览格子上的名字和一句话说明，也是「用这个风格」填进输入框的那一行 |
| `skill` | 挂在哪个插件技能下面（技能的 `name`）。用户要先启用这个技能，风格才出现在预览里 |
| `command` | 可选。编排命令：风格本身交给它做（命令要开放给 AI）。用户选了这个风格时，这个命令没真正跑过一次（`dryRun:true` 不算、返回 `ok:false` 不算）就导出，会被挡回去 |
| `recipe` | 可选。配方 Markdown：AI 按它做（怎么调编排命令、调完还要做什么、哪些别做）。不写就只有一句 `description` |
| `preview` / `poster` | 可选。样片（`.webm` / `.mp4`，5–9 秒、横屏 16:9、静音、建议 480×270）和海报。没有样片预览里显示占位框 |
| `group` | 可选。风格多时的分组小标题 |

写编排命令的建议：

- 一个命令做完一种风格的全部画面（字幕、强调、动效、效果），里面用 `kb.edit` 包起来，用户一步就能撤销。
- 支持 `dryRun`：`true` 时只返回会做什么，不改工程（AI 会先看一遍）。
- 返回 `{ ok: false, message }` 说清楚没做成的原因（比如「时间线上没有口播」）：AI 会照着改。
- 只用内置剪辑工具时，权限写 `project.read` + `tools.edit` 就够；要联网或调云端模型才要 `tools.openWorld` / `net:`（每次都会问用户）。

## 发布与更新

- 发布渠道你自己定：官网、网盘、GitHub Releases 都行。把 `.kbplugin` 发给用户，用户在「设置 → 插件」里安装或直接拖进那一页。
- 安装对话框会显示：插件包的 SHA-256、作者（未经验证）、内容清单、要的权限（升级时标出新要的权限）、开放给 AI 的命令和 AI 看到的描述、可疑文字。建议在你的发布页上也贴出 SHA-256，方便用户核对。
- 升级：发一个版本号更高的包，用户再装一次就替换旧版（插件存储和加密存储保留）。作者名或主页和已装版本不一样时，安装对话框会红字提醒用户「可能不是同一个开发者」。卸载会删掉插件存储和加密存储。
- `updateUrl`（https）：软件每天最多请求一次，期望返回 `{ "version": "1.2.0", "url": "https://…", "notes": "…" }`（最大 64 KB）。版本更高时插件管理器显示「有新版本」和「打开下载页」，不会自动下载安装。
- 用户工程里记着用到的插件 id 和版本；没装插件的电脑打开工程时，效果原样通过、转场退回叠化、参数保留，属性面板和状态栏会说明缺哪个插件。

## 兼容性承诺

- `apiVersion` 是插件 API 的大版本。同一个大版本内，上面列出的 uniform、函数、参数绑定规则、清单字段只增不改。
- 软件同时支持当前大版本和上一个大版本。
