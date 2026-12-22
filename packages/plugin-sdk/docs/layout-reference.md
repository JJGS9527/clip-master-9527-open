# 版式描述参考（MotionDoc）

> 这份文件由 `node scripts/build.mjs` 从软件源码生成，不要手改。
> 正文是软件里「动效设计」AI 用的同一份写法说明；里面提到的 motion_reference、save_motion 之类是软件内置 AI 的工具，
> 插件开发者照着写 JSON 就行，预设清单都附在后面。

插件里怎么用：

- 文件放在 `contributes.content.docs` 指向的目录里（每份一个 `*.json`），`kind` 写 `motion`（动效库）或 `sticker`（贴纸库）。
- 软件里的 id 是 `p<插件短码>-<文档 id>`：命令里用 `kb.docs.id("文档 id")` 拿到，交给 `add_motion` 的 motionId / `add_sticker` 的 stickerId。
- `kb-plugin validate` 用软件同一套校验检查每份文档：写错的属性、没声明的参数绑定会报错；字太小、字压视频没描边、整份没动画这类会给提醒。
- 渲染器只按 JSON 画，不执行任何代码：这里没有的图形和属性就是做不到的。
- 用户在属性面板里能调的只有 `params` 里声明的参数：每个会变的东西（文案、颜色、位置、大小、开关）都开成参数，并且真的绑到图层上。

# MotionDoc 写法

一份动效就是一份 JSON。渲染器按它逐帧画，不执行任何代码，所以**写不出来的东西就是做不到的**——
需要的图形不在下面的清单里，就用现有图形拼，或者告诉用户做不到，不要编属性名。

## 顶层字段

```
schema         必填，固定 1
id             必填，全局唯一。用 mg- 前缀 + 英文短横线，例如 mg-neon-title
name           必填，中文短名，面板上显示，例如「霓虹标题」
kind           'motion'（动效库）或 'sticker'（贴纸库），默认 motion
durationFrames 元件时长，整数 1..3600，默认 150（30fps 下 5 秒）
note           一句话说明它是什么、什么时候用。面板上当 tooltip
params         用户可调的参数清单，见下
layers         图层数组，按顺序画，后面的盖在前面上
layout         可选，{ "maxAspect": 0.75, "anchor": 0.5 }：竖屏排好的卡片在横屏里不被拉长，见「横屏」一节
sounds         可选，元件自带的音效 [{ at, sfx, gain }]，见「声音」一节
```

## 两种长度单位（**不存在像素**）

| 属性 | 单位 |
|---|---|
| x y maxWidth · w h | **画面比例** 0..1。x=0.5 是水平居中，w=0.4 是占画面宽的四成 |
| **size** · radius strokeWidth（文字的 size 也是） | **相对短边**：乘 min(画面宽, 画面高) |
| rotate | 度 |
| scale opacity weight sides draw | 无单位（比例） |

这个设计是刻意的：同一份文档在 1080p、4K、竖屏下**相对粗细一致**，不会出现「在手机上看着正好、在电脑上细成一条线」。

### ⚠️ 要正圆 / 正方形，用 `size`，不要用 `w` 和 `h`

`w` 和 `h` 各自相对画面的**宽**和**高**，画面不是正方形，所以 **`w` 等于 `h` 得不到正方形**：
1920×1080 上 `w: 0.3, h: 0.3` 是 576×324 —— 圆会被横向拉长成椭圆，勾会被拉斜。

要保持形状就用 `size`（等比，都相对短边）：

- `"size": 0.3` → 正圆 / 正方形 / 正多边形，任何画幅下都不变形
- 给了 `size` 就**忽略** `w` 和 `h`，不要两个都写

`w`/`h` 留给真正该跟着画幅走的东西：铺满整宽的字幕条（`w: 1`）、顶部横幅、遮幅黑边。

### 横屏：顶层 `layout` 让竖屏排好的卡片不变形

按竖屏排好的卡片 / 气泡 / 清单放进 16:9，`w` 跟着画面宽、`h` 跟着画面高，整张卡会被横向拉长 3 倍多。
文档顶层写 `"layout": { "maxAspect": 0.75 }`：画面比 3:4 更宽时，整份文档改在一块「高 = 画面高、宽 = 高 × 0.75」
的区域里排版（x / w / 短边都换成这块区域的）；竖屏下与不写完全一样。
`anchor`（默认 0.5）决定区域放哪：区域左边 = anchor × (画面宽 − 区域宽)，即 x = anchor 那条竖线在任何画幅下位置不变 ——
左侧组件写它的左边距（0.06），右侧组件写它的右边缘（0.9），**贴纸写 `"anchor": "x"`**（取自己的 x 参数，位置仍是整幅画面的绝对位置）。
铺满整宽的横幅、滚动条、进度条、取景框、要框住画面某块区域的标注**不要写**。

## 图层

每个图层 `{ id?, type, props?, children? }`。

**所有类型通用的 props**（括号里是默认值）：
`x` `y` — 图层**中心**的位置。**顶层默认 0.5（画面正中）；`group` 的子层默认 0，
  语义是「相对父图层中心的偏移」** —— 子层不写 x/y 就正好叠在父中心，
  要错开一点就写小值（`x: 0.08` 是往右挪画面宽的 8%）
`size` — 等比尺寸（推荐，见上面那段）；或者 `w`(0.2) `h`(0.1) 各自相对画面宽高
`rotate`(0) `scale`(1) — 绕**自己中心**旋转/缩放
`opacity`(1) — 和父图层**累乘**
`visible`(true)
`draw`(1) — **描出进度** 0..1，见下面「让线条画出来」

**按类型额外支持的**：
- `group` — 自己不画东西，只给 children 提供一层变换和透明度。做「整组一起弹进来」用它
- `rect` — `radius`(0) 圆角、`fill`、`stroke`、`strokeWidth`(0)
- `ellipse` — `fill`、`stroke`、`strokeWidth`。**要正圆就用 `size`**
- `line` — 从框的左上角画到右下角（固定这一条对角线），**只有描边**。
  想画别的角度就用 `polyline`，不要拿 `line` 配 `rotate` 去凑
- `polyline` — **任意折线**。顶点写在 props **外面**的 `points` 字段里，
  是相对图层框的 0..1 坐标（左上角 [0,0]、右下角 [1,1]）。
  `close`(false) 闭合成多边形；不闭合时默认只描边不填充
- `polygon` — 正多边形。`sides`(6，最少 3)、`fill`、`stroke`、`strokeWidth`。一个顶点朝上
- `text` — `text`（可含 \n 换行）、`size`(0.06)、`weight`(700)、`fill`(#ffffff)、`align`(center)、`maxWidth`(0=不限)、
  `stroke`+`strokeWidth` 描边、`letterSpacing`(0，相对字号，标题常用 0.02–0.08)、`lineHeight`(1.25)、
  `reveal`(1，显示前多少比例的字 = 打字机)、`fill2` 渐变字
- `arc` — 圆弧 / 进度环 / 扇形。`size`、`start`(-90 度，12 点方向)、`sweep`(360 度)。
  只给 `stroke` = 进度环（`sweep` 打关键帧就是转圈进度）；给 `fill` = 扇形（饼图一块）
- `star` — 星形。`size`、`points`(5)、`inner`(0.45 内径比)、`fill`、`stroke`
- `path` — 任意矢量路径。路径数据写在 props **外面**的 `d` 字段（SVG path 语法），
  坐标系是 0..100 的图层框（左上 0,0 / 右下 100,100）。心形、闪电、对话框尾巴、手绘箭头用它；
  配合 `size` 保持比例。例：心形 `"d": "M50 88 C20 66 4 46 4 28 C4 14 16 4 28 4 C38 4 46 10 50 18 C54 10 62 4 72 4 C84 4 96 14 96 28 C96 46 80 66 50 88 Z"`
- `image` — **素材位**（图文排版用）：画面来自轨道，和多轨分屏一样 —— 和这条动效时间重叠、
  放在口播画面上方轨道上的图片 / 视频片段，按轨道从下到上（同一条轨按先后）依次进 slot 1、2…；没有素材时画占位块。
  `slot`(1..6，对应参数 img / img2…img6；参数里直接填图片路径也认，那一位就不收轨道素材)、`w`/`h` 或 `size`、
  `radius`(0.02 圆角，相对短边)、`fit`("cover" 铺满裁切 / "contain" 完整显示)、`stroke`+`strokeWidth` 相框。
  也能写 `src: {"param":"img2"}` 显式绑定。一份文档最多 6 个素材位

`fill` 或 `stroke` 留空字符串就是不画那一层。`strokeWidth` 为 0 时不描边（填了颜色也不画）。

## 质感属性（所有图层通用）

**纯色块 + 纯白字压在视频上就是「贴上去的」廉价感。** 专业包装靠这几样出层次：

| 属性 | 作用 | 常用值 |
|---|---|---|
| `fill2` + `gradientAngle`(90) | 渐变填充：fill → fill2。90 = 从上到下，0 = 从左到右 | 同色系浅→深，如 #ff5a7a → #e11d48 |
| `gradient: "radial"` | 改成由中心向外的径向渐变 | 光斑、按钮高光 |
| `shadowColor` `shadowBlur` `shadowX` `shadowY` | 投影（长度相对短边） | 底板：rgba(0,0,0,0.35) / 0.03 / 0 / 0.01 |
| `glow` + `glowColor` | 发光（零偏移彩色光晕，相对短边） | 霓虹、强调：0.02–0.05 |
| `blur` | 高斯模糊（相对短边） | 背景光斑 0.02–0.06 |
| `blend` | 混合模式 normal / add / screen / multiply / overlay | 光效用 add 或 screen |
| `dash` `dashGap` `dashOffset` | 虚线（相对短边）；dashOffset 打关键帧 = 蚂蚁线流动 | 选框、引导线 |
| `scaleX` `scaleY` `skewX` | 单轴缩放、斜切（度） | 斜切标签 skewX: -12 |
| `clip`(false) | 仅 rect / ellipse：把**子图层**裁在自己形状里 | 进度条填充、揭示动画 |

children 在父图层的变换里，所以父图层动、整组跟着动。

### 勾、箭头、任意路径：用 polyline

一个「对勾」就是三个点的折线，**配合 `size` 才不会被拉变形**：

```json
{
  "type": "polyline",
  "points": [[0.18, 0.52], [0.42, 0.76], [0.82, 0.28]],
  "props": {
    "size": 0.22,
    "stroke": "#ffffff",
    "strokeWidth": 0.022,
    "draw": { "keys": [{ "t": 0.15, "v": 0 }, { "t": 0.55, "v": 1 }] }
  }
}
```

箭头、下划线、签名、折线图的走势线都是同一个套路。

### 让线条「画出来」：draw

`draw` 控制描边画出多少（0 = 还没开始，1 = 整条画完）。配上关键帧就是**描出动画**：

- 勾：`draw` 从 0 到 1，看起来是被一笔勾出来的
- 圆形进度圈：`ellipse` 只给 `stroke`，`draw` 从 0 到目标比例
- 下划线：`polyline` 两个点，`draw` 从 0 到 1

**描出和淡入是两种完全不同的观感。** 勾、签名、进度圈这类「有笔顺」的东西必须用 `draw`；
只调 `opacity` 会显得整条线凭空浮现，很廉价。`draw` 只作用于描边，不影响填充。

## 属性值的三种写法

**1. 常量** — `"fill": "#ff3b6b"`、`"w": 0.4`、`"visible": true`

**2. 关键帧曲线** — 让它随进度变：
```json
"opacity": { "keys": [{ "t": 0, "v": 0 }, { "t": 0.25, "v": 1 }, { "t": 0.85, "v": 1 }, { "t": 1, "v": 0 }] }
```
`t` 是元件内进度 0..1（**不是帧号** —— 用户会改元件时长，用比例才不会错位）。
超出首/末关键帧时取端点值，不外推。

`ease` 写在**前一个**关键帧上，控制它到下一个之间的过渡：
- 不写 = 平滑（smoothstep）。**专业 MG 更常用下面这些**，smoothstep 起停太对称，像 PPT
- `easeOutCubic` / `easeOutQuart` / `easeOutExpo` —— **入场首选**：快速到位、柔和刹停（越往后越「利落」）
- `easeInCubic` —— **出场首选**：慢起、加速离开
- `easeInOutCubic` / `easeInOutQuart` / `easeInOutExpo` —— 画面内移动、镜头推拉
- `linear` 匀速（只用于旋转、滚动这类持续运动）
- `easeIn` / `easeOut` / `easeInOut` 二次曲线，比 Cubic 温和
- `easeOutBack` / `easeInBack` / `easeInOutBack` / `easeOutElastic` / `spring` **会冲过目标再弹回来**。
  只能用在位置、缩放、旋转上。用在 opacity、draw、进度条长度、计数数值这类**有上界**的量上，
  会画出「透明度 1.16」「进度条超出轨道」
- `easeOutBounce` 落地弹跳（掉落类）
- `hold` 保持前一个值不动，到下一个关键帧突变。做闪烁、分段出现用它

也认 GSAP / CSS 的完整写法：`cubic.out` `back.out(1.7)` `expo.inOut` `power2.out` `cubic-bezier(.16,1,.3,1)` `steps(6)` `spring(bounce=0.3)`（全表：motion_reference ease）。
认不出的名字会**校验失败**并列出最接近的名字，不会悄悄换成别的曲线。

## 入场 / 出场预设（**优先用它，而不是手写 opacity/scale 关键帧**）

图层上直接写 `enter` / `exit`（和 props 同级，不在 props 里面）：

```json
{ "type": "group", "enter": { "preset": "pop" }, "exit": { "preset": "fade" }, "props": { ... }, "children": [ ... ] }
```

| 预设 | 效果 |
|---|---|
| `fade` | 淡入 / 淡出 |
| `fadeUp` `fadeDown` `fadeLeft` `fadeRight` | 淡入同时朝该方向小位移（出场沿同方向继续走）—— **标题、文字的默认选择** |
| `slideUp` `slideDown` `slideLeft` `slideRight` | 大位移滑入（字幕条、侧边卡片） |
| `pop` | 从小弹到原大（默认带过冲）—— 标签、角标、贴纸 |
| `zoomIn` / `zoomOut` | 从小放大到位 / 从大缩小到位 |
| `blurIn` | 模糊变清晰（高级感标题） |
| `drop` | 从上方掉下来并弹跳 |
| `spin` | 旋转缩放入场 |
| `flipX` | 水平翻转展开 |
| `wipeRight` `wipeLeft` `wipeUp` `wipeDown` | 擦除揭示（底板、横幅、下划线） |
| `typewriter` | 文字逐字打出（只对 text 有意义） |
| `draw` | 描边画出（勾、线条、圈） |

可选字段：`at`（开始的进度，入场默认 0，出场默认 1 - dur）、`dur`（持续比例，入场默认 0.2、出场默认 0.16）、
`ease`（有合理默认：入场 easeOutCubic、pop 用 easeOutBack、drop 用 easeOutBounce；出场 easeInCubic）、
`dist`（位移距离，相对短边）。简写 `"enter": "fadeUp"` 也可以。

**group 的 `stagger`**（和 enter 同级）：子图层的入场依次晚这么多进度，做「逐个弹出」。
一组 3–5 个元素用 0.04–0.08。预设和图层自己的 props 关键帧**叠加生效**（例如 props 里 y 做缓慢漂移，enter 负责入场）。

## 周期摆动 wave

属性值第四种写法：`{ "wave": { "base": 1, "amp": 0.04, "cycles": 3, "phase": 0 } }` =
`base + amp·sin(2π(cycles·t + phase))`。呼吸（scale）、漂浮（y）、摇摆（rotate）、闪烁（opacity 配 base≈0.8）一行搞定。
cycles 是**整个元件时长内**摆几次；装饰性摆动幅度要小（scale ±3%、rotate ±4°、y ±0.01），大了晃眼。

**3. 绑定到参数** — 让用户能在属性面板里调：
```json
"fill": { "param": "mainColor" }
"w":    { "param": "cardWidth" }
"y":    { "param": "cardWidth", "scale": 0.5, "offset": 0.2 }
```
`scale`/`offset` 只对数值有意义，算式是 `值 * scale + offset`。
**绑定的 key 必须在 params 里声明过**，否则校验直接拒收。

## params（用户可调的旋钮）

```
key      英文标识，唯一
label    中文标签，面板上显示
type     'range' | 'color' | 'text' | 'toggle' | 'select'
group    'transform'（位置）| 'look'（外观）| 'text'（文案）| 'anim'（动画），默认 look
default  默认值，必填
min max step   range 必填。**default 必须落在 min..max 之间**，否则校验拒收
unit     可选，滑杆后面显示的单位名
options  select 必填，[{ value, label }]，且 default 必须是其中一个 value
```

参数是用户调这个元件的主要旋钮。做一个好元件的关键是挑对参数：
**所有上屏文案都声明成 text 参数并绑定**（文案支持 `\n` 换行）；主色 / 强调色 / 底色声明成 color；
最常改的尺寸和节奏（字号、卡片宽高、圆角、入场秒数、停留）声明成 range，给合理的 min / max / step / unit 和中文 label。
其余写成常量，不要把二十个参数全暴露 —— 面板会变成一堵墙。

**软件自动提供、不要自己声明的**（同名会被顶掉或重复）：
- 动效（kind:"motion"）的外层通用控制：`x` `y` 位移、`scale` 缩放、`rotate` 旋转、`intensity` 强度、`speed` 速度、`color` 主色染字。
- 贴纸（kind:"sticker"）：没声明 `x` / `y` / `size` / `rotate` 时，软件自动给外层「水平位置 / 垂直位置 / 大小 / 旋转」（0.5 = 画面中心，转和缩放绕贴纸所在的点）。
  要自己控制位置（例如配合 layout.anchor:"x"）才声明 x / y。
- **元件参数**：每个带 `id` 的图层，属性面板里自动有一节「显示 / 水平位移 / 垂直位移 / 缩放 / 旋转 / 不透明度」，
  写死的文字（text 图层的字面量 text）和写死的 #RRGGBB 填充色也自动能改。所以**给用户可能想单独调的图层起有意义的 id**
  （title、subtitle、bar、badge…），纯装饰的小碎片可以不写 id。这些 key 形如 `m_{图层id}_{x|y|s|r|o|on|text|fill}`，自己的参数 key 不要以 `m_` 开头。

## 例一：弹出标签（w/h 的正确用法）

```json
{
  "schema": 1,
  "id": "mg-pop-tag",
  "name": "弹出标签",
  "kind": "sticker",
  "durationFrames": 90,
  "note": "圆角标签从小弹到原大，适合强调一个短词",
  "params": [
    { "key": "label", "label": "文案", "type": "text", "group": "text", "default": "重点" },
    { "key": "tagColor", "label": "底色", "type": "color", "group": "look", "default": "#ff3b6b" },
    { "key": "tagX", "label": "水平位置", "type": "range", "group": "transform", "min": 0.1, "max": 0.9, "step": 0.01, "default": 0.72 }
  ],
  "layers": [
    {
      "id": "tag",
      "type": "group",
      "exit": { "preset": "fade" },
      "props": {
        "x": { "param": "tagX" },
        "y": 0.22,
        "scale": { "keys": [{ "t": 0, "v": 0.3, "ease": "easeOutBack" }, { "t": 0.45, "v": 1 }] },
        "opacity": { "keys": [{ "t": 0, "v": 0 }, { "t": 0.2, "v": 1 }] }
      },
      "children": [
        {
          "type": "rect",
          "props": { "w": 0.22, "h": 0.09, "radius": 0.045, "fill": { "param": "tagColor" } }
        },
        {
          "type": "text",
          "props": { "text": { "param": "label" }, "size": 0.045, "weight": 800, "fill": "#ffffff" }
        }
      ]
    }
  ]
}
```

这里用 `w`/`h` 是对的：胶囊条本来就该是扁的，横竖屏下跟着画幅变宽变窄正合适。

## 例二：打勾（size + polyline + draw）

```json
{
  "schema": 1,
  "id": "mg-checkmark",
  "name": "打勾",
  "kind": "sticker",
  "durationFrames": 75,
  "note": "圆形底板弹出，勾一笔描出来",
  "params": [
    { "key": "mainColor", "label": "主色", "type": "color", "group": "look", "default": "#4CAF50" },
    { "key": "iconColor", "label": "勾颜色", "type": "color", "group": "look", "default": "#ffffff" }
  ],
  "layers": [
    {
      "id": "badge",
      "type": "group",
      "exit": { "preset": "pop" },
      "props": {
        "x": 0.5,
        "y": 0.5,
        "scale": { "keys": [{ "t": 0, "v": 0.2, "ease": "easeOutBack" }, { "t": 0.4, "v": 1 }] }
      },
      "children": [
        {
          "id": "circle",
          "type": "ellipse",
          "props": { "size": 0.3, "fill": { "param": "mainColor" } }
        },
        {
          "id": "tick",
          "type": "polyline",
          "points": [[0.2, 0.52], [0.43, 0.75], [0.8, 0.3]],
          "props": {
            "size": 0.3,
            "stroke": { "param": "iconColor" },
            "strokeWidth": 0.024,
            "draw": { "keys": [{ "t": 0.3, "v": 0 }, { "t": 0.7, "v": 1 }] }
          }
        }
      ]
    }
  ]
}
```

这个例子里三处是关键：
- 底板和勾**都用 `size: 0.3`**，所以在横屏、竖屏、方屏下都是正圆配正比例的勾。
  写成 `w:0.3, h:0.3` 的话 16:9 上就是一个横椭圆加一个被拉斜的勾
- 勾用 `polyline` 三个点，不是两条 `line` 拼 —— 拼出来的接缝和角度几乎不可能对
- `draw` 从 0.3 到 0.7 描出：底板先弹进来（0→0.4），勾再画出来，有先后次序。
  两个动作同时开始会糊成一团

## 例三：章节标题卡（预设 + stagger + 质感，**照这个水准做**）

```json
{
  "schema": 1,
  "id": "mg-chapter-card",
  "name": "章节标题卡",
  "kind": "motion",
  "durationFrames": 120,
  "note": "左下角章节卡：强调条擦出、编号弹出、标题上浮，逐个错开入场，整体淡出",
  "params": [
    { "key": "no", "label": "编号", "type": "text", "group": "text", "default": "01" },
    { "key": "title", "label": "标题", "type": "text", "group": "text", "default": "先讲结论" },
    { "key": "sub", "label": "副标题", "type": "text", "group": "text", "default": "三十秒说清楚为什么" },
    { "key": "accent", "label": "强调色", "type": "color", "group": "look", "default": "#ff4d6d" }
  ],
  "layers": [
    {
      "id": "card",
      "type": "group",
      "props": { "x": 0.3, "y": 0.72 },
      "enter": { "preset": "fadeRight", "dur": 0.18 },
      "exit": { "preset": "fade" },
      "stagger": 0.06,
      "children": [
        {
          "id": "plate",
          "type": "rect",
          "props": {
            "w": 0.42, "h": 0.2, "radius": 0.022,
            "fill": "rgba(18,20,28,0.92)", "fill2": "rgba(8,9,14,0.92)",
            "shadowColor": "rgba(0,0,0,0.45)", "shadowBlur": 0.04, "shadowY": 0.012
          },
          "enter": { "preset": "wipeRight", "dur": 0.22 }
        },
        {
          "id": "bar",
          "type": "rect",
          "props": { "x": -0.205, "w": 0.008, "h": 0.2, "fill": { "param": "accent" } },
          "enter": { "preset": "wipeDown", "dur": 0.16 }
        },
        {
          "id": "no",
          "type": "text",
          "props": { "x": -0.16, "y": -0.035, "text": { "param": "no" }, "size": 0.07, "weight": 900,
                     "fill": { "param": "accent" }, "align": "left" },
          "enter": { "preset": "pop" }
        },
        {
          "id": "title",
          "type": "text",
          "props": { "x": -0.09, "y": -0.035, "text": { "param": "title" }, "size": 0.062, "weight": 800,
                     "fill": "#ffffff", "align": "left", "letterSpacing": 0.03 },
          "enter": { "preset": "fadeUp" }
        },
        {
          "id": "sub",
          "type": "text",
          "props": { "x": -0.16, "y": 0.045, "text": { "param": "sub" }, "size": 0.036, "weight": 500,
                     "fill": "#c9ced8", "align": "left" },
          "enter": { "preset": "fadeUp" }
        }
      ]
    }
  ]
}
```

要点：整组 `fadeRight` 带出，子层靠 `stagger` 依次落位（板 → 强调条 → 编号 → 标题 → 副标题），
底板渐变 + 投影出层次，主副标题字号比 ≈ 1.7、颜色一白一浅灰拉开主次，整组一个 `exit` 统一离场。

# 进阶能力（MG 工具箱）

上面是基础写法。下面这些能做出 AE 级别的动效和贴纸。**具体的预设名、参数表先用 motion_reference 查**
（topic：ease / values / poses / text / shapes / effects / masks / space / particles / backgrounds / annotations / data / modifiers / repeat / loaders），
不要凭记忆编名字 —— 写错会校验失败，并给出最接近的名字。

## 时间：进度和秒

- 关键帧写 `s` 就是**秒**（负数 = 距结尾：`{ "s": -0.4, "v": 0 }` = 结束前 0.4 秒）；`t` 仍是进度。
  用户改元件时长时，秒写法的节奏不变，进度写法会整体拉伸 —— **入场、出场、强调这类「动作」用秒，铺满全程的慢漂移用进度**
- enter / exit 写 `sec`（时长）、`delay`（入场晚几秒）、`lead`（出场提前几秒结束）就按秒走；不写仍是旧的 `at` / `dur` 进度
- 新图层和效果的计时字段（`start` `dur` `delay`）一律是秒

## 更多属性值

- 颜色也能打关键帧：`"fill": { "keys": [{ "t": 0, "v": "#ff5d8f" }, { "t": 1, "v": "#3dd6ff" }] }`（OKLab 插值，中间不发灰）
- AE 抖动 `{ "wiggle": { "amp": 3, "freq": 2 } }`（freq = 每秒次数）、平滑噪声 `{ "noise": { "amp": 0.01 } }`、叠加 `{ "add": [关键帧, 抖动] }`
- 每份不同（group 子层、重复器副本、爆发粒子按序号取）：`{ "rand": [0.8, 1.2] }` `{ "stagger": [0, 15] }` `{ "cycle": ["#ff5d8f", "#ffd23a"] }` `{ "pick": [...] }`
- 随机都是确定的（同一帧永远同一结果）；文档顶层写 `"seed": 7` 换一组。轨道选项 loop / extrapolate / hold 见 motion_reference values
- 属性值写法对效果、修改器、重复器、爆发的参数同样有效（例如 `{ "type": "glow", "strength": { "wave": { "base": 1, "amp": 0.3, "cycles": 4 } } }`）

## 预设库

- `enter` / `exit` 除了上面的旧预设，还有 **121 个入场、81 个出场**（animate.css 全套 + 常用 MG：bounceIn、backInUp、zoomInDown、rollIn、
  lightSpeedInLeft、jackInTheBox、flipInX、swirlIn、puffIn、trackingInExpand、driveInLeft、pageUnflipUp、doorInUL …；出场 hinge、holeOut、bombLeftOut、vanishOut …）。
  `intensity` 调幅度（0.5 = 收着点）
- 组合写法：`"enter": { "xyz": "fade up small", "sec": 0.5 }`，词自由拼：fade · up down left right · small big · rotate-right · flip-up · blur · ease-out-back …
- 图层 `loop`：停留期的强调循环 `{ "preset": "pulse", "period": 0.8 }`（61 个：pulse float heartBeat wobble tada swing jello shakeX bellRing glowPulse …），
  自动凑整数个周期，进场、出场时都停在静止姿态，不会和入场出场打架
- 文字 `animate`（和 props 同级）：逐字 / 逐词动画，82 个预设
  `{ "enter": { "preset": "rise", "unit": "char", "stagger": 0.04 }, "hold": { "preset": "float" }, "exit": { "preset": "blurOut" }, "emphasis": { "preset": "marker" } }`；
  文字里写 `**重点**`（`accent` 色）、`==荧光笔==`、`__下划线__` 标出关键词，emphasis 只作用在这些字上

## 新图层类型

| type | 用途 | 关键字段 |
|---|---|---|
| `shape` | 29 种参数化形状：heart bubble burst gear seal cloud blob lightning arrow check pin crescent spiral … | `shape`；形状参数写在 props（可打关键帧） |
| `background` | 20 种动态背景：渐变 光斑 极光 光束 网格涟漪 星空 流星 波浪 散景 霓虹波 颗粒渐变 … | `preset`、`params`；放 layers 最前面，不写位置 |
| `particles` | 26 种粒子：礼花 烟花 星光 雪 雨 气泡 爱心 金币 花瓣 光尘 冲击波 速度线 表情雨 … | `preset`；`particles` 深合并覆盖（只改颜色就只写 spawn.colors） |
| `annotation` | 手绘标注：underline circle box highlight strike crossedOff bracket wavyUnderline | `kind`；框（x y w h）= 被标注的那几个字 |
| `counter` | 数字滚动 | `from` `to`、`format: { "mode": "wan", "suffix": "+" }`（→ 12.8万+）、`style: "roll"` 滚轮 |
| `textPath` | 路径文字 | `d`（0..100 框坐标）、props `w` `h` 路径框、`size` 字号、`startOffset` 打关键帧 = 跑马灯 |
| `chart` | 条形 / 柱状 / 折线 / 面积 / 饼 / 环 / 堆叠 / 散点，自带生长入场 | `chart: { "type": "column", "data": [{ "label": "一月", "value": 32 }] }` |
| `data` | 进度环 / 进度条 / 仪表盘 / 条形仪表 / KPI 大数字 / 迷你折线 | `data: { "kind": "progress", "style": "ring", "value": 0.72 }` |
| `burst` | 放射爆发（点赞、强调的一瞬） | `burst: { "count": 12, "radius": [0.02, 0.2] }`、`start` 秒 |
| `repeater` | 把 children 复制多份（环形 / 网格 / 直线 / 步进 / 沿路径） | `repeat: { "mode": "radial", "count": 8, "radius": 0.12, "stagger": 0.05 }` |
| `loader` | 21 种加载 / 等待小动画 | `loader` |
| `handText` | **笔画艺术字**：书法 / 手写 / 涂鸦字按笔画一笔一笔画出来（不是换字体），默认逐笔书写入场 | `text` `style` `size` `fill`，见下一节 |

## 笔画艺术字 handText（艺术字 / 花字 / 书法 / 手写 / 涂鸦字一律用它）

用户要「艺术字、花字、书法字、毛笔字、手写字、涂鸦字、霓虹手写、泡泡字、写字动画」时用 `handText`，
**不要用 `text` 图层换字体冒充**——`text` 是字库字形，再怎么描边加阴影也只是「印刷字」。
`handText` 把每个字拆成笔画（汉字 9000+ 字走标准笔顺，拉丁字母 / 数字 / 常用标点有内置单线字形），
再用笔刷一笔一笔画：横细竖粗、起笔顿笔、撇捺出锋、飞白、手抖、错落、拆字装饰都在笔画层面。

| props | 作用 | 常用值 |
|---|---|---|
| `text` | 文字，`\n` 换行（可绑参数） | 「今天分享」 |
| `style` | 笔刷：`brush` 毛笔（顿笔·出锋·飞白）/ `kai` 描红原笔画（真实楷书轮廓）/ `marker` 马克笔 / `crayon` 蜡笔粉笔 / `pen` 手账签字笔 / `bubble` 泡泡胖字 / `neon` 霓虹灯管 / `dots` 灯泡点阵 / `block` 立体块字 | brush |
| `size` | 一个字的宽高（相对短边） | 标题 0.12–0.2 |
| `fill` `fill2` | 主色 / 渐变终色（每字自上而下） | #ffd23a → #ff8a3d |
| `palette` | 逐字轮换色，逗号分隔；`paletteMode:"stroke"` 改成逐笔轮换 | "#ff6b9d,#ffd23a,#4ecdc4" |
| `weight` | 笔画粗细倍数 | 0.8–1.6 |
| `edge` `edgeWidth` | 外描边（贴纸白边 / 黑边，沿笔画外扩），宽度是字号比例 | "#ffffff" / 0.05 |
| `depth` `depthColor` `depthAngle` | 立体厚度（字号比例）/ 侧面色 / 方向（度，45 = 右下） | 0.03–0.1 |
| `messy` | 错落：每个字随机歪一点、大小上下不一（网感开场字的关键） | 0.3–0.8 |
| `wave` | 基线波浪 | 0.3 |
| `slant` | 倾斜（度） | 8–15 |
| `jitter` | 手抖（字号比例） | 0.003–0.01 |
| `taper` `dry` | 笔锋轻重 / 飞白·颗粒（毛笔、蜡笔最明显） | 0.85 / 0.3–0.6 |
| `dots` `decorColor` | 拆字装饰：笔画里的「点」换成 heart / star / circle / sparkle / flower | heart |
| `swoosh` `swooshColor` | 字下一笔毛笔拖尾 | true |
| `vertical` | 竖排（多行 = 多列，从右往左） | false |
| `reveal` | 出现方式：`stroke` 逐笔书写（默认）/ `char` 逐字弹出 / `fade` / `none` | stroke |
| `write` | 书写进度 0..1（可打关键帧精确控制）；不写就按 `start`（秒）起、`dur`（秒，默认按笔画数）写完 | |
| `boil` | 手绘抖动帧率（8–12 = 逐帧手绘定格感，0 = 不抖） | 0 |
| `glow` `glowColor` `shadow*` | 通用质感属性照常有效 | |
| `align` `spacing` `lineHeight` | 对齐 / 字距（字号比例）/ 行距 | |

图层顶层还可以写 `d`（SVG 路径，0..100 框，每个子路径一笔）：**不写 text，只画手绘图形**——爱心、箭头、圈、星星、闪电、强调线、签名，
用同一套笔刷逐笔画出来（`size` 是图形边长）。

设计套路（常见网感包装字）：
- 网感开场大字：`brush` + 黄色 #ffd23a + `messy` 0.5 + `depth` 0.03（深棕侧面）——每字歪一点、逐笔写出
- 章节「第N招」：`block` + 白→黄渐变 + 黑 `edge` + `depth` 0.08 + `slant` 8
- 活泼彩字：`bubble` + `palette` 4–5 色 + 深紫 `edge` + `depth` 0.04 + `messy` 0.35
- 国风金句：`brush` 墨黑 + `dry` 0.5 + `swoosh`；描红教学用 `kai` 红色
- 多层次视觉：同一句话拆成几层 handText，每层不同笔刷 / 字号 / 颜色错落摆放（「营造**多**层次视觉效果」那种混排）
- 压在口播画面上要可读：浅色字加深色 `depth` 或 `edge`，深色字加白 `edge`

```json
{ "type": "handText", "props": { "text": "今天分享", "style": "brush", "size": 0.17, "fill": "#ffd23a", "messy": 0.5,
  "depth": 0.03, "depthColor": "#3a2600", "y": 0.22, "start": 0.1, "dur": 1.2 }, "exit": { "preset": "fade" } }
```

## 图层字段（和 props 同级，任何图层都能加）

- `effects`：`[{ "type": "glow", "radius": 0.02 }, { "type": "dropShadow" }]`。21 种：外发光 泛光 投影 长投影 立体厚度 内阴影 内发光 描边
  扫光 运动模糊 拖影 方向 / 缩放模糊 色散 故障 像素化 颗粒 暗角 调色 着色 双色调。执行顺序固定（调色 / 扫光 → 描边 / 投影 / 发光 → 故障 / 色散），一层 1–3 个
- `masks`：`[{ "shape": "circle", "props": { "size": { "keys": [{ "t": 0, "v": 0 }, { "t": 0.3, "v": 0.4 }] } } }]` 形状遮罩（圆形揭示、擦除、转场）；
  `matte`：`{ "layer": { 任意图层 }, "mode": "alpha" | "luma" | "alphaInverted" | "lumaInverted" }` 轨道蒙版（字里透画面）
- `warp`：`{ "kind": "flag", "amount": 0.08 }` 网格变形（wave flag bulge pinch twist arc ripple）
- `repeat`：把这一层自己复制多份（参数同 repeater）
- 矢量图层（shape rect ellipse star polygon path polyline line arc）：`modifiers`（圆角 锯齿 扭曲 偏移 镜像 平滑…）、
  `morph: { "shape": "heart" }` + props `morph` 0→1 变形成另一个形状、props `trimStart` `trimEnd` `trimOffset` 描边裁剪（追光线、画出来）
- `motionPath`：`{ "d": "M10 80 C40 10 60 10 90 80", "orient": true }`（画面 0..100 坐标）+ props `pathT` 0→1，沿曲线飞行
- `fps`：`12` = 一拍二（手绘 / 定格感）
- props 里的 3D：`rotateX` `rotateY`（度）、`z`（短边比例，正数靠近镜头）、`perspective`、`backface: "hidden"`；
  `anchorX` / `anchorY` 改旋转缩放中心（-0.5 = 左 / 上边：钟摆、开门、指针）
- `blend` 支持全套：multiply screen overlay softLight hardLight colorDodge colorBurn difference exclusion hue saturation color luminosity add subtract …

## 例四：数据高光（秒级计时 + 计数器 + 逐字动画 + 效果 + 爆发）

```json
{
  "schema": 1, "id": "mg-data-highlight", "name": "数据高光", "kind": "motion", "durationFrames": 120,
  "note": "大数字滚动 + 关键词画圈 + 爆发点缀，讲数据时用",
  "params": [
    { "key": "value", "label": "数值", "type": "range", "group": "text", "default": 128000, "min": 0, "max": 10000000, "step": 100 },
    { "key": "title", "label": "说明", "type": "text", "group": "text", "default": "播放量突破 **12万**" },
    { "key": "accent", "label": "强调色", "type": "color", "group": "look", "default": "#ffd23a" }
  ],
  "layers": [
    {
      "id": "card", "type": "group", "props": { "x": 0.5, "y": 0.3 },
      "enter": { "preset": "backInUp", "sec": 0.6 }, "exit": { "preset": "zoomOut", "sec": 0.35 },
      "children": [
        { "id": "plate", "type": "rect", "props": { "w": 0.46, "h": 0.3, "radius": 0.03, "fill": "rgba(18,20,28,0.92)" },
          "effects": [{ "type": "dropShadow", "blur": 0.03 }, { "type": "lightSweep", "delay": 0.9, "dur": 0.8 }] },
        { "id": "num", "type": "counter", "format": { "mode": "wan", "suffix": "+" },
          "props": { "y": -0.035, "to": { "param": "value" }, "size": 0.1, "weight": 900, "fill": { "param": "accent" }, "start": 0.3, "dur": 1.2 },
          "effects": [{ "type": "glow", "radius": 0.015, "strength": 0.8 }] },
        { "id": "title", "type": "text", "props": { "y": 0.08, "text": { "param": "title" }, "size": 0.042, "weight": 700, "fill": "#ffffff", "accent": { "param": "accent" } },
          "animate": { "enter": { "preset": "rise", "stagger": 0.03 }, "emphasis": { "preset": "circle" } } }
      ]
    },
    { "id": "pop", "type": "burst", "burst": { "count": 14, "radius": [0.16, 0.3] },
      "props": { "x": 0.5, "y": 0.3, "fill": { "cycle": ["#ffd23a", "#ff5d8f", "#3dd6ff"] }, "start": 1.4, "dur": 0.8 } }
  ],
  "sounds": [
    { "at": 0.3, "sfx": "number-roll", "gain": -12 },
    { "at": 1.4, "sfx": "emphasis-ding", "gain": -4 },
    { "at": -0.2, "sfx": "swipe", "gain": -14 }
  ]
}
```

要点：动作全用秒（卡片 0.6 秒弹入、数字 0.3 秒后开始滚、1.4 秒数字到位时爆发），元件改长改短节奏都不乱；
声音踩在同样的秒数上（数字开始滚 → 滚动声，1.4 秒爆发 → 重点叮，出场 → 压低的划过声，负数 at 跟着结尾走）；
数字 glow、底板投影 + 一道扫光，**每层最多一两个效果**；关键词用 `**…**` 标出来，emphasis 自动在它上面画圈。

## 声音（顶层 sounds）

元件可以**自带音效**：放到时间线上时，程序用自研音效引擎按片段长度合成、混好，挂在片段上 ——
预览和导出都会响，移动 / 复制 / 删除跟着片段走（用户在属性面板里能关掉，Ctrl+U 分离成单独的音效片段）。

```json
"sounds": [
  { "at": 0.16, "sfx": "pop", "gain": -4 },
  { "at": 0.6, "sfx": "swipe-text", "gain": -10 },
  { "at": -0.3, "sfx": "swipe", "gain": -14 }
]
```
（pop 踩在弹到位那一下，swipe-text 踩在副标题划入最快处，swipe 是出场。）

- `at` 秒，是**重音点**：画面上要对上的那一刻（弹到位、砸下、划过最快）；**负数 = 距结尾**（出场的声音这样写，用户拉长元件时跟着结尾走）。
  前面带铺垫的声音（whoosh 一类、riser）程序自动提前起声，最响处落在 at；`"align": "start"` 强制从 at 开始响。
  **元件开始之前没有声音**：铺垫比 at 长的（比如 whoosh-soft 要提前约 0.5 秒）开头会被截掉，render_motion_doc 的「声音 · 问题」会提醒 ——
  入场用一下就响的（pop、swipe-text、punch），铺垫类放到 0.5 秒以后的动作上。
- `sfx` 音效 id（**motion_reference topic=sounds** 查常用的）；`gain` dB（压在口播上的元件 -6 ~ -14，主音效 -4 左右，出场 -12 以下）；`pan` -1..1；`pitch` 半音。
- 动作用秒写（enter 的 sec / delay、关键帧的 s），声音的 at **用同一个数**才对得上：`"enter": { "preset": "pop", "sec": 0.4 }` 弹到位大约在 0.15–0.2 秒（回弹缓动先到位再回弹）。
- 只给关键动作配：一个元件 1–3 个（入场一个、强调一个、出场可选），贴纸一般一个；呼吸、漂浮这类循环的装饰动作不配声音。

## 进阶设计要点

- **一个元件一个主角**：效果、粒子、爆发都是给主角加分的。满屏都在发光 = 没有重点
- **动作对准口播的那一刻**：爆发、强调、画圈用秒写 `start` / `at`，数字滚完、关键词出现时再触发，不要一开场全炸
- 快速位移（飞入、甩出）配 `motionBlur` 才像 AE；静止的元素不要加运动模糊（白白多画几遍）
- 粒子 / 背景 / 故障 / 泛光都比较重，一个元件里各用一个就够；环境粒子（雪、星尘）透明度压低，别抢字
- 背景层只在「全屏片头 / 转场卡」这类元件里用；压在口播画面上的元件不要铺背景，会把人脸盖住

# 设计规范（口播包装的行业惯例，渲染后逐条自查）

1. **时间结构**：入场 0–0.2、停留、出场 0.84–1。入场 0.15–0.25（30fps 下约 0.5–0.8 秒），出场比入场短。
   元件时长 90–180 帧；贴纸 60–90 帧。**每个元件都要有入场和出场**，不要第一帧硬出现、最后一帧硬切。
2. **节奏**：多元素逐个入场（stagger 0.04–0.08），**不要全部同时出现**；主体先到、装饰后到、文字最后。
   同一个元件里曲线风格统一（都用 Cubic/Quart 家族），不要一层 linear 一层 Back。
3. **安全区**：主体放在 x 0.08–0.92、y 0.08–0.9 之内；竖屏底部 15%、顶部 10% 会被平台 UI 盖住。
   口播画面中央偏上是人脸，**标题放上方或下三分之一，不要压在画面正中**。
4. **字阶**：标题 0.06–0.1、副标题 0.035–0.045、角标 0.03；一个元件最多三级字号，主副字号比 1.5–2。
   字重：标题 800–900、正文 500–600。标题加一点 `letterSpacing`（0.02–0.05）更精致。
5. **可读性**：直接压在视频上的字必须有描边、投影或底板；浅色字配深色半透明底板（透明度 0.85–0.95）。
6. **配色**：一个元件最多 1 个强调色 + 1 个中性底色 + 白/浅灰字。强调色饱和、底板暗而不纯黑
   （用 #12141c 这类带一点冷调的深色），渐变用同色系浅→深，不要红配绿式的撞色渐变。
7. **质感**：底板要圆角（0.015–0.03）+ 投影；强调元素可加 glow；光效类用 `blend: "add"`。
8. **参数**：文案全部、主色 / 强调色、关键尺寸和节奏声明成参数（一般 4–8 个），其余写常量；位置 / 缩放 / 旋转和各元件的调整软件自动提供（见 params 一节），给图层起好 id。

# 常用配色（直接用）

- 口播红：强调 #ff4d6d / 底 #12141c / 副字 #c9ced8
- 科技蓝：强调 #3b82f6 → #22d3ee 渐变 / 底 #0b1220
- 活力橙：强调 #ff8a3d / 高光 #ffd166
- 清新绿：强调 #22c55e / 底 #0f1a14
- 高级金：#f5d27a → #c8962e 渐变字 / 底 #111111

---

## 参考：ease

# 缓动 ease（关键帧 / enter / exit / 文字动画 / 图表里的 ease 字段通用）
- 家族.方向：quad cubic quart quint sine expo circ back elastic bounce × in out inOut outIn，例 cubic.out、back.inOut(2)、elastic.out(1,0.35)、power.inOut(3)；裸族名 = .out
- 旧名照常可用：easeOutCubic / easeInOutQuart / easeOutBack / easeOutElastic / easeOutBounce / spring / hold / linear / ease(=smoothstep)
- 曲线：cubic-bezier(.16,1,.3,1) 或数组 [0.34,1.56,0.64,1]；steps(6) / steps(4,jump-none)；linear(0, 0.25 40%, 1)
- 弹簧：spring(bounce=0.3) / spring(k=300,c=10) / spring(预设)，预设：classic default nowobble gentle verygentle wobbly stiff slow molasses smooth snappy bouncy plate pop heavy jelly velocity transform swift.smooth swift.snappy swift.bouncy cascade logopop throw trailerheavy comet mc.default mc.beat mc.plop mc.bounce mc.swing mc.jump mc.strike mc.smooth flip.nowobble flip.stiff
- 特殊：linear  hold  smooth  smoother  steps(n,jump)  spring(preset|bounce=…)  wiggle(n,env)  anticipate(s)  slowMo(L,power)  rough(points,strength,seed=…)  bez(c0,…,cn)  linear(y x%, …)  curve(M0,0 C…)
- 组合：reverse(e)  mirror(e)  outIn(e)  squish(a,b,e)  bias(e,r)  yoyo(e)  thereAndBack(e)
- 具名曲线：css.ease css.easeIn css.easeOut css.easeInOut md.standard md.decelerate md.accelerate md.sharp ui.enter ui.move ui.pop ui.smoothOut ui.swift ui.shutter ui.tiles ui.minorSpring ui.slow lg.out reveal back.css.in back.css.out back.css.inOut motion.backOut zoom.in zoom.out
- 会过冲（back / elastic / spring / overshoot / anticipate / wiggle）的只用在位置、缩放、旋转；opacity、draw、trim、进度、计数用 cubic / quart / expo / sine。
（NAMED_BEZIERS 共 53 条）

---

## 参考：values

# 属性值写法（任何 props 数值 / 颜色都能用）
- 常量：0.5 / "#ff3b6b" / true
- 关键帧 { keys: [{ t, v, ease?, hold? }] }：t = 进度 0..1，或 s = 秒（负数 = 距结尾，例 s:-0.5）；v 可以是数字或颜色（一条轨道只能一种），v:null = 保持上一个值；hold:true = 停在这个值直到下一帧突变
  轨道选项（和 keys 同级）：loop（true / {count,type:"loop|reverse|mirror",delay}）、extrapolate（clamp 默认 / extend / hold / cycle / pingpong / offset / continue，或 [前,后]）、colorSpace（oklab 默认 / oklch / linear / srgb / hsl）、easeEach（每段默认缓动）、rotate（none / short / cw / ccw，角度插值）、scale（linear / perceptual / log）、interp（segment / smooth）
- 参数绑定 { param: "key", scale?, offset? }
- 周期摆动 { wave: { amp, base?, cycles?, phase? } }（cycles = 整段时长内摆几次）
- AE 抖动 { wiggle: { amp, freq?(每秒次数,默认2), octaves?, ampMult?, seed?, base?, loop? } }
- 平滑噪声 { noise: { amp, freq?(整段几个周期), type?: simplex|fbm|ridged, octaves?, seed?, loop?, base? } }
- 每份不同（group 子层 / repeater 副本 / burst 粒子按序号取）：{ rand: [min,max], seed?, round? }、{ stagger: [base, step] }（第 i 份 = base + i·step）、{ cycle: [a,b,c] }（轮换）、{ pick: [a,b,c], seed? }（随机挑）
- 叠加 { add: [值, 值, …] }：例 { add: [{ keys: [...] }, { wiggle: { amp: 0.004 } }] } = 关键帧运动 + 手持抖动
同一份文档同一帧结果恒定（随机都由 seed + 图层路径 + 属性名决定）；文档顶层 seed 换一组随机。

---

## 参考：poses

# 入场 / 强调循环 / 出场预设（enter / loop / exit）
写法：enter: { preset, sec?(时长秒，默认用预设自己的), delay?(秒), ease?, intensity?(幅度倍数) }；exit 用 lead?(提前几秒结束) 代替 delay；
loop: { preset, period?(秒), intensity?, delay? } 只在入场结束到出场开始之间播放，并自动凑成整数个周期（进出停留段都停在静止姿态）。
旧预设（fade / fadeUp / pop / slideUp / wipeRight / typewriter / draw …）照常可用，at / dur 仍是进度比例。
组合写法 enter: { xyz: "fade up small" }：词 fade、up/down/left/right（入场从反方向移入，出场原路退回；可加档位 up-3）、front/back、small/big、narrow/wide、short/tall、
rotate-left/right（-25% = 四分之一圈）、flip-up/down/left/right、skew-left/right/up/down、blur、perspective、origin-top-left 等、ease-out-back 这类缓动词。

## 入场 enter（121）
bounceIn「弹入」 bounceInDown「上方弹落」 bounceInUp「下方弹起」 bounceInLeft「左侧弹入」 bounceInRight「右侧弹入」 backInDown「远处落下」 backInUp「远处升起」 fadeInUp「上浮淡入」 fadeInDown「下沉淡入」 flipInX「横轴翻入」 flipInY「竖轴翻入」 lightSpeedInRight「光速右入」 lightSpeedInLeft「光速左入」 rotateIn「旋转入场」 rotateInDownLeft「左下旋入」 jackInTheBox「盒子弹出」 rollIn「滚入」 zoomIn「放大入场」 zoomInDown「俯冲放大」 slideInUp「底部滑入」 slideInLeft「左侧滑入」 slideInRight「右侧滑入」 popIn「弹出」 dropIn「掉落回弹」 stampIn「盖章砸下」 swirlIn「漩涡入场」 blurIn「模糊聚焦」 jellyIn「果冻弹入」 fadeIn「淡入」 fadeInLeft「左侧淡入」 fadeInRight「右侧淡入」 fadeInUpBig「从画外下方淡入」 fadeInDownBig「从画外上方淡入」 fadeInLeftBig「从画外左侧淡入」 fadeInRightBig「从画外右侧淡入」 fadeInTopLeft「左上淡入」 fadeInTopRight「右上淡入」 fadeInBottomLeft「左下淡入」 fadeInBottomRight「右下淡入」 backInLeft「从左后撤入场」 backInRight「从右后撤入场」 slideInDown「从上滑入」 rotateInDownRight「右下旋入」 rotateInUpLeft「左上旋入」 rotateInUpRight「右上旋入」 unfold「展开」 spinInWindup「蓄力旋入」 puffIn「膨胀聚拢」 puffInHor「横向聚拢」 puffInVer「纵向聚拢」 vanishIn「虚化聚合」 focusIn「对焦入场」 tiltInUp「倾斜落入」 tiltInDown「倾斜升入」 swingInTopFwd「上铰链摆入」 swingInBottomFwd「下铰链摆入」 swingInLeftFwd「左铰链摆入」 swingInRightFwd「右铰链摆入」 slitInV「纵向裂隙入场」 slitInH「横向裂隙入场」 unwindIn「回旋入场」 bounceInGravityDown「重力落下弹入」 bounceInGravityUp「反重力弹入」 trackingInExpand「字距展开入场」 trackingInContract「字距收拢入场」 flickerIn「灯管闪烁入场」 boingInUp「翻板弹起」 swashIn「花式缩放入场」 spinIn「旋转放大」 growFromCenter「从中心生长」 growFromBottom「从底部生长」 growFromTop「从顶部生长」 growFromLeft「从左侧生长」 growFromRight「从右侧生长」 growX「横向伸展」 growY「纵向伸展」 reveal「上浮显现」 softAdd「轻量加入」 iconFlipInY「图标翻入」 riseIn「柔和上浮」 scaleIn「缩放入场」 elasticIn「弹性入场」 zoomInLeft「从左缩放入场」 driveInLeft「从左驶入」 swoopInLeft「从左俯冲入场」 popInLeft「从左弹入」 slideInBlurredLeft「从左模糊滑入」 rollInBlurredLeft「从左模糊滚入」 pullLeft「向左拉出」 pageUnflipLeft「翻页回正（Left）」 zoomInRight「从右缩放入场」 driveInRight「从右驶入」 swoopInRight「从右俯冲入场」 popInRight「从右弹入」 slideInBlurredRight「从右模糊滑入」 rollInBlurredRight「从右模糊滚入」 pullRight「向右拉出」 pageUnflipRight「翻页回正（Right）」 zoomInUp「从下缩放入场」 driveInUp「从下驶入」 swoopInUp「从下俯冲入场」 popInUp「从下弹入」 slideInBlurredUp「从下模糊滑入」 rollInBlurredUp「从下模糊滚入」 pullUp「向上拉出」 pageUnflipUp「翻页回正（Up）」 driveInDown「从上驶入」 swoopInDown「从上俯冲入场」 popInDown「从上弹入」 slideInBlurredDown「从上模糊滑入」 rollInBlurredDown「从上模糊滚入」 pullDown「向下拉出」 pageUnflipDown「翻页回正（Down）」 jumpInLeft「从左跳入」 rollInSpinLeft「从左旋滚入场」 jumpInRight「从右跳入」 rollInSpinRight「从右旋滚入场」 doorInDL「左下开门入场」 doorInDR「右下开门入场」 doorInUL「左上开门入场」 doorInUR「右上开门入场」

## 强调循环 loop（61）
bounce「弹跳」 flash「闪烁」 pulse「脉冲」 rubberBand「橡皮筋」 shakeX「左右抖动」 shakeY「上下抖动」 headShake「摇头」 swing「秋千摆动」 tada「惊喜抖动」 wobble「晃动」 jello「果冻」 heartBeat「心跳」 float「漂浮」 wiggle「摇摆」 breathe「呼吸」 spin「自转」 blink「眨眼」 hop「蹦跳」 microJelly「微果冻」 opacityDip「透明呼吸」 pressDip「按压」 microBounce「微弹跳」 skewFlicker「斜切抖动」 groove「律动」 jerk「抽动」 squashPop「压扁弹起」 microShake「微摇」 squeeze「挤压」 microTada「微惊喜」 pulsate「脉动」 hitLeft「左撞」 hitRight「右撞」 ballBounce3「三连弹跳」 spinWindup「蓄力转圈」 flipY360「水平翻转一周」 vibrate「震动」 shakeLR「左右摇摆」 pendulumTop「顶部钟摆」 jelloVertical「纵向果冻」 jelloDiagonal「斜向果冻」 rotateScaleUp「旋转放大一周」 rotateScaleDown「旋转缩小一周」 bellRing「摇铃」 pendulum2「单摆」 flip「空翻」 indicate「指示放大」 wiggleOutThenIn「放大摇摆」 iconShake「图标抖动」 jiggle「左右扭」 seesaw「跷跷板」 heartBeat2「双跳心动」 tinPulse3「三连跳动」 dynShake「阻尼摇晃」 dynJelly「阻尼果冻」 dynHop「跳一下」 glowPulse「亮度呼吸」 floatSway「漂浮摇曳」 wobbleHorTop「顶部横向晃动」 wobbleHorBottom「底部横向晃动」 wobbleVerLeft「左侧纵向晃动」 wobbleVerRight「右侧纵向晃动」

## 出场 exit（81）
fadeOut「淡出」 fadeOutUp「上浮淡出」 zoomOut「缩小消失」 bounceOut「弹出消失」 backOutUp「后撤升起」 flipOutX「翻转消失」 rotateOut「旋转消失」 rollOut「滚出」 slideOutDown「下滑消失」 lightSpeedOut「光速离场」 popOut「弹跳消失」 fadeOutDown「向下淡出」 fadeOutLeft「向左淡出」 fadeOutRight「向右淡出」 fadeOutLeftSoft「向左轻淡出」 fadeOutUpBig「向上飞出画外」 fadeOutDownBig「向下飞出画外」 fadeOutLeftBig「向左飞出画外」 fadeOutRightBig「向右飞出画外」 fadeOutTopLeft「左上淡出」 fadeOutTopRight「右上淡出」 fadeOutBottomLeft「左下淡出」 fadeOutBottomRight「右下淡出」 backOutDown「后撤下落」 backOutLeft「后撤左移」 backOutRight「后撤右移」 bounceOutDown「弹跳下落」 bounceOutUp「弹跳上飞」 bounceOutLeft「弹跳左飞」 bounceOutRight「弹跳右飞」 flipOutY「纵轴翻出」 lightSpeedOutLeft「光速左离」 lightSpeedOutRight「光速右离」 rotateOutDownLeft「左下旋出」 rotateOutDownRight「右下旋出」 rotateOutUpLeft「左上旋出」 rotateOutUpRight「右上旋出」 slideOutUp「向上滑出」 slideOutLeft「向左滑出」 slideOutRight「向右滑出」 zoomOutDown「缩小下坠」 zoomOutUp「缩小上飞」 zoomOutLeft「缩小左飞」 zoomOutRight「缩小右飞」 hinge「合页脱落」 spinOutWindup「蓄力旋出」 fold「折叠」 tumbleOutUp「向上翻滚离场」 puffOut「膨胀消散」 vanishOut「虚化消失」 swashOut「花式缩出」 holeOut「黑洞吸入」 bombLeftOut「向左炸飞」 bombRightOut「向右炸飞」 softRemove「轻量移除」 shrinkOut「缩小消失」 sinkOut「下沉淡出」 driveOutLeft「向左驶离」 swoopOutLeft「向左俯冲离场」 popOutLeft「向左弹出离场」 pageFlipLeft「翻页离场（Left）」 driveOutRight「向右驶离」 swoopOutRight「向右俯冲离场」 popOutRight「向右弹出离场」 pageFlipRight「翻页离场（Right）」 driveOutUp「向上驶离」 swoopOutUp「向上俯冲离场」 popOutUp「向上弹出离场」 pageFlipUp「翻页离场（Up）」 driveOutDown「向下驶离」 swoopOutDown「向下俯冲离场」 popOutDown「向下弹出离场」 pageFlipDown「翻页离场（Down）」 jumpOutLeft「向左跳出」 rollOutSpinLeft「向左旋滚离场」 jumpOutRight「向右跳出」 rollOutSpinRight「向右旋滚离场」 doorOutDL「左下关门离场」 doorOutDR「右下关门离场」 doorOutUL「左上关门离场」 doorOutUR「右上关门离场」

查某个预设的说明和默认时长：motion_reference({ topic: "poses", name: "bounceIn" })

---

## 参考：text

# 文字（text / textPath / counter）
标记：**重点**（accent 色）、==荧光笔==（marker 色）、__下划线__（underline 色）；props.accent / marker / underline 给颜色，rich:false 关掉标记。
排版：wrap（balanced 平衡断行 / greedy / none，给了 maxWidth 默认 balanced）、maxLines、fit:true（按 w/h 框自动字号）、font（sans / serif / round / kai / mono 或 CSS 字体栈）。
逐字动画 animate: { enter?, hold?, exit?, emphasis?, koma? }，每段 { preset, unit?(char|charAll|word|line|all), stagger?(秒 或 { each | amount, from: lr|rl|center|edges|random…, ease }), dur?, ease?, amp?, seed? }。
  emphasis 只作用于带标记的字（span: accent|marker|underline|all）；koma: 12 = 一拍二的日式步进。
textPath：d = 0..100 框坐标的 SVG 路径（字沿路径排，基线贴在路径上），props.w / h 是路径框，size 是字号；startOffset（路径长比例，打关键帧 = 跑马灯）、align、orient（chord / tangent / none）、loop。
counter：from → to，start / dur（秒，默认 0.1 / 1.2）、ease（默认 expo.out）；format: { mode: auto|full|wan|yi|si|pct|plain, digits, decimals, prefix, suffix, sign }；style:"roll" = 数字滚轮。

## enter（36）
fadeUp「淡入上浮」 rise「逐字升起」 drop「逐字落下」 riseMask「遮罩上升」 dropMask「遮罩落下」 slideIn「侧滑入」 pop「弹出」 blurIn「模糊浮现」 deblur「整体对焦」 blurTrack「模糊收字距」 blurDrop「模糊坠落」 trackIn「字距收拢」 monument「巨字收拢」 slam「重砸」 fly「飞入」 zoomOut「巨大缩回」 stamp「盖章」 stretch「横向回弹」 whip「甩入」 spin「旋入」 flipX「翻转入」 foldIn「折叠展开」 squashRise「拉伸弹起」 bounceDrop「弹跳落下」 jelly「果冻」 waveIn「波浪入场」 waveReveal「柔波显现」 expose「过曝显影」 scan「扫描展开」 wipe「擦除揭示」 lightSpeedIn「光速冲入」 readAlong「逐词点亮」 typewriter「打字机」 scramble「乱码解码」 glitchIn「故障入场」 neonOn「霓虹点亮」

## hold（停留循环，16）
float「漂浮」 sway「摇摆」 breathe「呼吸」 wave「波浪」 jitter「抖动」 pulse「脉冲」 heartbeat「心跳」 beatHop「逐字跳」 colorRun「流光变色」 shimmer「闪烁」 trackBreathe「字距呼吸」 orbitSmall「小圆周」 drift「横向漂移」 shine「扫光」 glitchBursts「故障闪」 neonFlicker「霓虹闪烁」

## exit（19）
fadeOut「淡出」 fadeUpOut「上浮淡出」 sink「下沉遮罩」 riseOut「上冲离开」 slideOut「侧滑离开」 shrink「缩小消失」 blurOut「模糊消失」 stretchOut「拉伸飞出」 scatter「四散」 flipOut「翻转离开」 foldOut「折叠收起」 squash「关机」 wipeOut「擦除消失」 flyOff「冲镜头」 smokeOut「烟散」 evaporate「蒸发」 hinge「合页掉落」 backspace「退格删除」 glitchOut「故障消失」

## emphasis（11）
accent「重点变色」 marker「荧光笔」 underline「下划线」 circle「画圈」 box「方框」 strike「删除线」 dots「着重号」 burst「放射线」 focus「聚焦」 pulseKey「重点脉冲」 shake「抖一下」

---

## 参考：shapes

# 形状 shape（{ type: "shape", shape: 名字, props: { size 或 w/h, fill, stroke, strokeWidth, 形状参数… } }）
形状参数直接写在 props 里（可以打关键帧）。所有矢量图层（shape / rect / ellipse / polygon / star / path / polyline / line / arc）都支持：
trimStart / trimEnd / trimOffset（描边裁剪 0..1，做「画出来」和追光线）、modifiers（见 topic modifiers）、morph（变形到另一个形状，见下）。
morph: { shape: "heart" } 或 { d: "M…" } + props.morph 0..1 打关键帧；mode auto / resample / direct。
- rect「矩形」：Rectangle filling the layer box; radius (S) or radiusTL/TR/BR/BL per corner; cornerShape round|chamfer|notch; smoothing:true = iOS-like smooth corners.
    参数：radius=0 [0..]（圆角（S 比例），短边比例）；radiusTL=0 [0..]（左上圆角，短边比例）；radiusTR=0 [0..]（右上圆角，短边比例）；radiusBR=0 [0..]（右下圆角，短边比例）；radiusBL=0 [0..]（左下圆角，短边比例）；cornerShape="round"（round 圆 / chamfer 倒角 / notch 内凹）；smoothing=false（true = 平滑角（sharpness 0.6））；sharpness=0.55 [0..1]（平滑角把手系数 0..1）
- capsule「胶囊」：Pill / capsule: rect with fully rounded ends (tags, buttons, progress tracks).
- squircle「超椭圆」：Superellipse (n=2 ellipse, 4 ≈ iOS app icon, larger → rectangle).
    参数：n=4 [1..20]（指数）
- ellipse「椭圆」：Ellipse filling the box, starting at 12 o'clock clockwise (good for draw-on circles).
- circle「圆」：Circle with diameter = min(box w,h).
- polygon「正多边形」：Regular polygon, first vertex up; cornerRadius (true fillet), roundness (Lottie), or edgeRoundness (blob-like, 0.55 ≈ circle).
    参数：sides=6 [3..64]（边数）；rotation=0（旋转（度））；cornerRadius=0 [0..]（圆角（S），短边比例）；roundness=0 [-2..2]（Lottie 圆度 0..1（负数 = 内凹花瓣））；edgeRoundness=0 [-2..3]（边圆度（0 倒角 · 0.55 ≈ 圆 · >1 鼓起））
- star「星形」：Star with points and innerRatio (0.382 = regular pentagram, 0.88 with 20 points = seal badge); outer/innerRoundness for soft stars, cornerRadius [tip, valley].
    参数：points=5 [2..64]（角数）；innerRatio=0.5 [0..1]（内径 / 外径）；rotation=0（旋转（度））；outerRoundness=0 [-2..2]（尖角圆度 0..1）；innerRoundness=0 [-2..2]（凹角圆度 0..1）；cornerRadius=0 [0..]（尖角圆角（S），短边比例）；valleyRadius=0 [0..]（凹角圆角（S），短边比例）；edgeRoundness=0 [-2..3]（边圆度）
- seal「徽章」：Seal / badge outline (many-pointed star, innerRatio 0.86) for price tags and 爆款 stickers.
    参数：points=18 [6..60]（齿数）；innerRatio=0.86 [0.5..0.98]（内径比）；cornerRadius=0.004 [0..]（圆角（S），短边比例）
- heart「心形」：Heart (Remotion construction) starting at the bottom tip; bottom sharpens/rounds the tip, depth deepens the top dip.
    参数：aspect=1.1 [0.5..2]（宽高比）；bottom=0 [-0.3..0.3]（尖端圆润度）；depth=0 [-0.2..0.3]（顶部凹陷）
- arrow「箭头」：Filled block arrow fitted to the box; direction right|left|up|down or degrees (0 = up); shaftWidth (fraction of head width), headLength (fraction of length).
    参数：direction="right"（方向）；shaftWidth=0.43 [0.05..1]（杆宽 / 箭头宽）；headLength=0.4 [0.05..1]（箭头长 / 总长）；cornerRadius=0 [0..]（圆角（S），短边比例）
- bubble「对话气泡」：Speech bubble / callout: rounded body plus a pointer (down|up|left|right|none) at pointerPos 0..1, pointerSkew leans the tail; the box includes the pointer.
    参数：radius=0.03 [0..]（圆角（S），短边比例）；pointer="down"（尖角方向）；pointerLength=0.04 [0..]（尖角长（S），短边比例）；pointerBase=0.06 [0..]（尖角底宽（S），短边比例）；pointerPos=0.5 [0..1]（尖角位置 0..1）；pointerSkew=0 [-1..1]（尖角倾斜 −1..1）
- burst「放射线」：Burst of wedge rays (comic impact / sunburst); rays, innerRatio, duty (ray width 0..1), rotation.
    参数：rays=12 [2..100]（条数）；innerRatio=0.3 [0..0.95]（内径比）；duty=0.5 [0.02..1]（射线占比）；rotation=0（旋转（度））
- gear「齿轮」：Gear with teeth, rootRatio, topDuty/rootDuty and a centre hole; spin it with rotate keys.
    参数：teeth=12 [3..60]（齿数）；rootRatio=0.8 [0.3..0.98]（齿根半径比）；topDuty=0.35 [0.05..0.95]（齿顶占比）；rootDuty=0.55 [0.05..0.98]（齿根占比）；hole=0.3 [0..0.9]（中心孔半径比）；cornerRadius=0.004 [0..]（圆角（S），短边比例）；rotation=0（旋转（度））
- cross「十字」：Plus / cross; thickness (fraction of size), rotation 45 = ×, cornerRadius rounds the arm ends.
    参数：thickness=0.3 [0.02..0.98]（粗细比）；rotation=0（旋转（度））；cornerRadius=0 [0..]（圆角（S），短边比例）
- check「对勾」：Open check-mark stroke (✓): give stroke + strokeWidth, draw it on with trimEnd keys (≈0.35 s cubic.out).
- xMark「叉号」：Two open strokes (✗); draw on with trimEnd (mode sequential draws them one after another).
- ring「圆环」：Annulus (donut) as one fill with a hole; innerRatio sets the hole.
    参数：innerRatio=0.6 [0..0.99]（内径比）
- sector「扇形」：Pie / donut slice (d3 arc): startAngle/endAngle degrees (0 = 12 o'clock, clockwise), innerRatio for donut, cornerRadius, padAngle.
    参数：startAngle=0（起始角（度，0 = 12 点））；endAngle=90（结束角（度））；innerRatio=0 [0..0.99]（内径比（环形））；cornerRadius=0 [0..]（圆角（S），短边比例）；padAngle=0 [0..30]（间隙角（度））
- spiral「螺旋」：Open spiral (archimedean or log) from the centre out; turns, startAngle, direction cw|ccw. Stroke it and trim for a drawing spiral.
    参数：turns=3 [0.1..30]（圈数）；type="archimedean"（archimedean / log）；startAngle=0（起始角（度））；direction="cw"（cw / ccw）
- wave「波浪线」：Open wave line across the box width: cycles, amplitude (S, default half the box height), phase (animate for flow), shape sine|triangle|square|saw, taper 0..0.5.
    参数：cycles=3 [0.25..60]（周期数）；amplitude=0.03 [0..]（振幅（S），短边比例）；phase=0（相位（周期））；shape="sine"（sine / triangle / square / saw）；taper=0 [0..0.5]（两端收尖 0..0.5）
- triangle「三角形」：Equilateral triangle pointing direction (up|down|left|right|degrees), cornerRadius.
    参数：direction="up"（朝向）；cornerRadius=0 [0..]（圆角（S），短边比例）
- spark「四角星光」：Four-point sparkle ✦ with concave edges; edgeRoundness 1 = classic, 0 = straight diamond.
    参数：edgeRoundness=1 [0..1.5]（凹边圆度）
- cloud「云朵」：Cloud made of puffs (union of circles); animate phase slowly for churning (Skycons).
    参数：puffs=5 [3..12]（云团数）；phase=0（翻滚相位（周期））
- blob「有机团块」：Organic blob (seeded radii + time wobble, smooth Catmull-Rom); great morph target and sticker base.
    参数：points=7 [3..24]（控制点数）；variance=0.18 [0..0.9]（起伏 0..0.9）；seed=1（种子）；wobbleFreq=0.3 [0..5]（蠕动频率（Hz））；wobbleAmp=0.05 [0..0.5]（蠕动幅度）
- zigzag「锯齿线」：Open zigzag polyline across the box (points vertices); stroke it.
    参数：points=7 [2..200]（顶点数）
- lightning「闪电」：Lightning bolt ⚡ fitted to the box.
    参数：cornerRadius=0 [0..]（圆角（S），短边比例）
- droplet「水滴」：Tear drop with the tip up.
- pin「定位针」：Map location pin (tip down) with a hole; hole = hole radius ratio.
    参数：hole=0.42 [0..0.9]（孔半径比）
- crescent「月牙」：Crescent moon; thickness 0..1 (smaller = thinner), rotation.
    参数：thickness=0.35 [0.05..0.95]（月牙厚度）；rotation=-20（旋转（度））

---

## 参考：effects

# 图层效果 effects（图层字段，和 props 同级）：effects: [{ type, …参数 }]
参数可以是常量或关键帧 / wave 等属性值；长度参数都是短边比例，角度是度（0 = 向上，顺时针）。
执行顺序按阶段固定（同阶段按书写顺序），所以扫光不会照到投影上：
0. 时间（重画原图层）：motionBlur echo
1. 内容表面：adjust tint duotone innerShadow innerGlow lightSweep grain vignette
2. 外部（描边 / 投影 / 发光）：outline extrude longShadow dropShadow glow bloom
3. 整体扭曲：blurDirectional blurZoom rgbSplit glitch pixelate
别名：neon→glow shadow→dropShadow drop→dropShadow stroke→outline border→outline shine→lightSweep sweep→lightSweep chromatic→rgbSplit rgb→rgbSplit noise→grain film→grain blur→adjust colorize→tint mosaic→pixelate trail→echo zoomBlur→blurZoom directionalBlur→blurDirectional
一层最多 3–4 个效果；成本 C 的（运动模糊 / 拖影 / 故障…）只在需要的层用，glow 比 bloom 便宜。
- glow「外发光」[成本 A]：Soft light around the layer. radius (S) 0.005 subtle · 0.02 strong; color tints it; passes:3 = neon; knockout:true = glow only.
    参数：radius=0.012 [0..0.2]（模糊半径（S））；strength=1 [0..3]（强度 0..3）；color=null（发光颜色（缺省用图层自身颜色））；passes=1 [1..3]（层数 1..3（3 = 霓虹））；under=true（发光在内容下面）；knockout=false（只留发光）
- bloom「泛光」[成本 A]：Only bright parts spill light (neon, particles, light fx). threshold 0..1, intensity ~1.2. For plain halos use glow.
    参数：threshold=0.7 [0..0.98]（亮度阈值）；intensity=1.2 [0..5]（强度）；scatter=0.7 [0..1]（扩散 0..1）；levels=4 [1..6]（级数）；sigma0=0.004 [0..0.05]（首级模糊（S））
- dropShadow「投影」[成本 A]：Drop shadow: x/y offset (S) or angle+distance, blur (S), color. Keeps text readable on busy video.
    参数：x=0.006（水平偏移（S））；y=0.012（垂直偏移（S））；angle=（方向（度，0 = 上，给了就用 angle+distance））；distance=0.013（距离（S））；blur=0.02 [0..0.2]（模糊（S））；color="rgba(0,0,0,0.35)"（阴影颜色）；knockout=false（只留阴影）
- longShadow「长投影」[成本 B]：Flat-design long shadow streaking in one direction (angle deg, length S), fading out.
    参数：angle=135（方向（度，0 = 上，135 = 右下））；length=0.15 [0..1]（长度（S））；color="rgba(0,0,0,0.35)"（颜色）；fade=1 [0..1]（渐隐 0..1）
- extrude「立体挤出」[成本 B]：3D extruded thickness behind text / logo (depth S, angle deg); color null = darkened copy of the layer.
    参数：depth=0.03 [0..0.2]（厚度（S））；angle=135（方向（度））；color=null（侧面颜色（缺省自动压暗））
- innerShadow「内阴影」[成本 A]：Shadow inside the layer edges (inset / pressed look).
    参数：x=0.004（水平偏移（S））；y=0.006（垂直偏移（S））；blur=0.012 [0..0.2]（模糊（S））；color="rgba(0,0,0,0.5)"（颜色）
- innerGlow「内发光」[成本 A]：Light glowing inward from the layer edges.
    参数：blur=0.012 [0..0.2]（模糊（S））；color="rgba(255,255,255,0.8)"（颜色）；strength=1 [0..1]（强度）
- outline「描边」[成本 B]：Solid border around any layer silhouette (sticker white edge). width 0.004–0.012 S; position outside|inside.
    参数：width=0.006 [0..0.05]（宽度（S））；color="#FFFFFF"（颜色）；position="outside"（outside / inside）；softness=0 [0..1]（柔化 0..1）；opacity=1 [0..1]（不透明度）
- motionBlur「运动模糊」[成本 B]：Smears fast moves (whip, slam, spin) by averaging sub-frame renders; samples multiplies render cost — only on fast-moving layers.
    参数：shutterAngle=180 [0..720]（快门角 0..720）；samples=6 [1..32]（采样数）
- echo「拖影」[成本 B]：Fading copies of the layer at earlier times (count, lag s, decay) — kinetic titles, fast stickers.
    参数：count=5 [1..16]（副本数）；lag=0.05 [0.005..1]（间隔（秒））；decay=0.6 [0..1]（衰减）；blend="source-over"（混合（lighter = 发光拖尾））
- blurDirectional「方向模糊」[成本 B]：Motion-streak blur along angle (deg, 90 = horizontal) with length (S).
    参数：angle=90（方向（度））；length=0.02 [0..0.3]（长度（S））；samples=10 [3..16]（采样数）
- blurZoom「缩放模糊」[成本 B]：Radial zoom blur from the layer centre (amount = scale spread 0.02–0.2) — punch-in / zoom-through feel.
    参数：amount=0.05 [0..0.5]（缩放量）；center=null（中心 [x,y]（画面比例，缺省内容中心））；samples=10 [3..16]（采样数）
- rgbSplit「色散」[成本 A]：RGB channel split (amount S ~0.004–0.012, angle deg; mode linear|radial) — glitchy / energetic.
    参数：amount=0.006 [0..0.05]（错位（S））；angle=90（方向（度））；mode="linear"（linear / radial）
- glitch「故障」[成本 A]：Digital tearing bursts (slices shifted + RGB ghosts). intensity 0.3 subtle · 1 heavy; bursts auto|always|mild. Use at a climax, not the whole clip.
    参数：intensity=1 [0..3]（强度）；rate=12 [1..60]（跳变频率（Hz））；slices=8 [1..32]（切片数）；shift=0.06 [0..0.3]（最大错位（S））；rgb=0.008 [0..0.05]（色散（S））；bursts="auto"（auto / always / mild）；seed=0（种子）
- pixelate「像素化」[成本 A]：Mosaic pixelation (cell S); animate cell for pixelate-in/out transitions.
    参数：cell=0.02 [0..0.2]（格子大小（S））
- grain「胶片颗粒」[成本 A]：Film grain texture 0.03–0.08; put it on backgrounds / whole comps, not on small text.
    参数：amount=0.06 [0..1]（强度）；size=1 [0.25..8]（颗粒大小）；animated=true（随时间变化）；hold=2 [1..12]（每几帧换一次）；blend="overlay"（overlay / soft-light）；seed=0（种子）
- vignette「暗角」[成本 A]：Darkens the layer toward its edges (amount 0..1, inner/outer radius fractions).
    参数：amount=0.5 [0..1]（强度）；inner=0.45 [0..1]（内半径）；outer=1 [0.1..2]（外半径）；power=2 [0.1..6]（曲线）；color="#000"（颜色）
- lightSweep「扫光」[成本 A]：A soft light band sweeps across the layer once (delay/dur s) or every N s — premium title / product shine.
    参数：angle=120（扫动方向（度，0 = 向上））；width=0.3 [0.02..2]（光带宽（对角线比例））；softness=0.6 [0..1]（柔边 0..1）；color="#FFFFFF"（颜色）；opacity=0.8 [0..1]（亮度）；dur=0.8 [0.05..10]（扫一次多少秒）；delay=0.3（开始（秒））；every=0 [0..30]（每隔几秒重复（0 = 一次））；ease="sine.inOut"（缓动）；blend="source-atop"（source-atop / lighter）
- adjust「调色」[成本 A]：Colour adjust via CSS filters: brightness contrast saturate hue(deg) grayscale sepia invert blur(S).
    参数：brightness=1 [0..3]（亮度）；contrast=1 [0..3]（对比度）；saturate=1 [0..3]（饱和度）；hue=0 [-360..360]（色相（度））；grayscale=0 [0..1]（灰度）；sepia=0 [0..1]（怀旧）；invert=0 [0..1]（反相）；blur=0 [0..0.1]（模糊（S））
- tint「着色」[成本 A]：Tint the layer with a colour (amount 0..1) or colorize (mode:"colorize" = grayscale × colour).
    参数：color="#FF3366"（颜色）；amount=0.5 [0..1]（强度）；mode="tint"（tint / colorize）
- duotone「双色调」[成本 A]：Maps dark → shadow colour, light → highlight colour (poster / brand look).
    参数：shadow="#1B0B3A"（暗部颜色）；highlight="#FF6AC1"（亮部颜色）；contrast=1.1 [0.2..3]（对比度）

---

## 参考：masks

# 遮罩 masks / 轨道蒙版 matte / 混合 blend
masks: [{ shape?: 形状名 | d?: 路径, props?: { x, y（相对图层中心的偏移，画面比例）, size 或 w/h, rotate, scale, 形状参数 }, mode?: add|subtract|intersect|difference, inverted?, feather?(短边比例), expand?, opacity? }]
  mask 的 props 可以打关键帧：size 从 0 到 0.3 = 圆形揭示；配 group 用，把整组内容裁进去。
matte: { layer: 一个完整图层, mode?: alpha | alphaInverted | luma | lumaInverted }：用另一层的 alpha / 亮度决定这一层哪里可见（文字里透出画面、扫光字）。luma 较慢，少用。
blend（props 里）：normal multiply screen overlay darken lighten colorDodge colorBurn hardLight softLight difference exclusion hue saturation color luminosity add linearDodge lighter linearLight vividLight pinLight hardMix subtract linearBurn negation divide
  光效用 add / screen；暗角、阴影用 multiply；subtract / linearBurn / negation / divide 是模拟实现，较慢。

---

## 参考：space

# 3D / 锚点 / 路径运动 / 变形
3D（props）：rotateX / rotateY（度）、z（短边比例，正数靠近镜头）、perspective（短边的倍数，默认 3）、backface:"hidden" 背面不画。卡片翻转、立体标题、透视地面。
锚点（props）：anchorX / anchorY = 旋转缩放中心相对图层中心的偏移（图层框比例，-0.5 = 左 / 上边）。钟摆、门、指针。
motionPath: { d: "M10 80 C…"（画面 0..100 坐标；group 子层相对父中心）, orient?: true 沿路径转向, offsetDeg?, loop? } + props.pathT 0..1 打关键帧。
warp: { kind, …参数 }（网格变形，参数可打关键帧）：
- wave「波浪」：Travelling sine wave across the layer (water / heat / flowing ribbon). amount = fraction of height.
    参数：amount=0.06 [0..1]（振幅（框高比例））；wavelength=0.5 [0.02..5]（波长（框宽比例））；speed=1 [-10..10]（流速（周期/秒））；axis="x"（沿 x 传播 / y）
- flag「旗帜飘动」：Waving banner fixed at one side (pole left|right); amplitude grows away from the pole.
    参数：amount=0.08 [0..1]（振幅（框高比例））；wavelength=0.6 [0.05..5]（波长（框宽比例））；speed=1.2 [-10..10]（速度）；pole="left"（left / right）
- bulge「鼓起」：Magnifies the centre (amount 0..1); animate amount for a punch/zoom accent.
    参数：amount=0.4 [-1..1]（强度 −1..1）；radius=0.5 [0.05..2]（半径（框短边比例））；center=[0.5,0.5]（中心（框内比例））
- pinch「收缩」：Pinches toward the centre (inverse of bulge).
    参数：amount=0.4 [0..1]（强度 0..1）；radius=0.5 [0.05..2]（半径（框短边比例））；center=[0.5,0.5]（中心）
- twist「扭转」：Swirls around the centre by amount degrees (falls off with radius).
    参数：amount=60 [-720..720]（角度（度））；radius=0.6 [0.05..3]（半径（框短边比例））；center=[0.5,0.5]（中心）
- arc「拱形」：Bends the layer along an arc (titles / banners); amount 0.3–0.8; negative bends down.
    参数：amount=0.5 [-1.5..1.5]（弯曲（1 = 半圆））
- ripple「涟漪」：Radial water ripple moving outward from the centre.
    参数：amount=0.03 [0..0.5]（振幅（框高比例））；wavelength=0.15 [0.02..2]（波长（框宽比例））；speed=1.5 [-10..10]（速度）；center=[0.5,0.5]（中心）
fps（图层字段）：12 = 一拍二、8 = 一拍三，手绘 / 定格感。

---

## 参考：particles

# 粒子 particles（{ type: "particles", preset, props?: { x, y }, particles?: 覆盖, seed? }）
写了 props.x / y 发射器就跟着图层走（可以放进 group 一起动）；不写就用预设自己的发射位置（画面比例）。
particles 覆盖会**深合并**进预设：{ spawn: { colors: ["#ffd23a", "#ff5d8f"] } } 只换颜色，其余保留。
分区：emitter（shape point|line|rect|circle|ring、x、y、angle 度（这里 90 = 向上）、spread、bursts: [{ s: 秒, count }]、rate 每秒、duration、loops、prewarm）、
spawn（speed、life、size、rotation、spin、opacity、colors、glyphs 表情 / 文字粒子）、physics（gravity、drag、wind、turbulence、wobble、floor）、render（shapes、flutter、trail、glow、blend、twinkle）、over（size / opacity / color 随寿命的曲线）、split（烟花二次分裂）。
一次性爆发类要把 bursts[0].s 对准被强调的那一刻；环境类（雪、雨、星尘）用 prewarm 第一帧就铺满。
别名：confetti→confettiBurst burst→dotBurst sparkle→sparkles firework→fireworks hearts→heartsFloat stars→starsPop ring→shockwave meteors→meteorShower smoke→smokePuff emoji→emojiBurst
- confettiBurst「彩带礼花」：One-shot paper confetti cannon (canvas-confetti) at emitter x/y; tumbling 3D chips, 3.3 s. Put bursts[0].s on the celebrated word.
- confettiRealistic「真实礼花」：Five layered confetti bursts (tight fast core + wide slow fringe) — the most natural celebration.
- confettiCannons「双侧礼炮」：Two side cannons stream confetti for 3 s (school-pride); set spawn.colors to team colours.
- confettiRain「彩带雨」：Ambient confetti falling from the top with leaf sway; already full at frame 0 (prewarm).
- fireworks「烟花」：Rockets rise from the bottom and split into glowing spark rings with trails (lighter blend; best on dark video).
- burstFireworks「连环礼花」：Confetti fireworks: every 0.25 s two random bursts on the left/right thirds for 3 s, fading in number.
- starsPop「星星迸发」：Three quick gold star bursts (0 / 0.1 / 0.2 s) with dots; short 0.8 s pop for a highlight moment.
- sparkles「星光闪烁」：A handful of 4-point sparkles grow, spin and vanish around a spot (party-js sparkles). Good on buttons / product shots.
- twinkleStars「闪烁星空」：Ambient tiny stars scattered over the frame, twinkling; prewarmed. Night / dreamy scenes.
- snow「雪花飘落」：Soft snow: dots of mixed size fall at size-dependent speed with gentle sway; prewarmed ambient.
- rain「雨丝」：Diagonal rain streaks (thin light-blue lines), prewarmed ambient; lower opacity for subtle weather.
- embers「火星飞舞」：Glowing embers rise from the bottom with curl-noise swirl, heat colours and flicker (lighter blend).
- bubbles「气泡上升」：Transparent bubbles rise from the bottom with sine sway (ring + faint fill + highlight).
- heartsFloat「爱心飘升」：Live-stream "likes": hearts pop in at the lower right and float up with sway and rock.
- coins「金币迸发」：Gold coins burst up, flip (roll) and bounce on a floor line at y 0.92. Money / reward moments.
- petals「花瓣飘落」：Pink petals drift down tumbling in 3D with falling-leaf sway; prewarmed ambient (romance, spring).
- glitter「亮片撒落」：Tiny shimmering gold/silver flakes burst and drift (per-frame shimmer, lighter blend).
- magicDust「魔法星尘」：A moving emitter (figure-8 orbit) leaves a twinkling glowing dust trail. Set emitter.orbit or x/y keys.
- smokePuff「烟团」：Soft grey smoke puff that expands and fades (landing / poof / disappear).
- shockwave「冲击波」：Up to three expanding rings (radius 0.35 S in 0.6 s) — impact / slam / reveal accent.
- speedLines「速度线」：Radial manga speed lines rushing outward from a centre ring (focus / shock / zoom moments).
- hyperspace「穿越星流」：Warp-speed streaks accelerate out of the centre (negative drag = acceleration). Sci-fi / time-skip.
- dotBurst「放射爆点」：Small ring of 16 dots shooting out and shrinking in 0.45 s — put behind a landing word.
- emojiBurst「表情迸发」：Emoji (spawn.glyphs) pop out radially with confetti dots; 1 s. e.g. glyphs ["😂","👍"].
- fountain「喷泉」：Continuous fountain of balls arcing up and bouncing on the floor (ghost trails).
- meteorShower「流星雨」：Occasional glowing meteors with long tapered tails streak down-left from the top (lighter blend).
- confetti「彩带礼花」：旧名 / 别名，等同 confettiBurst
- burst「放射爆点」：旧名 / 别名，等同 dotBurst
- sparkle「星光闪烁」：旧名 / 别名，等同 sparkles
- firework「烟花」：旧名 / 别名，等同 fireworks
- hearts「爱心飘升」：旧名 / 别名，等同 heartsFloat
- stars「星星迸发」：旧名 / 别名，等同 starsPop
- ring「冲击波」：旧名 / 别名，等同 shockwave
- meteors「流星雨」：旧名 / 别名，等同 meteorShower
- smoke「烟团」：旧名 / 别名，等同 smokePuff
- emoji「表情迸发」：旧名 / 别名，等同 emojiBurst

查某个预设的完整默认参数：motion_reference({ topic: "particles", name: "fireworks" })

---

## 参考：backgrounds

# 背景 background（{ type: "background", preset, params?: {…}, props?: { speed, loop, opacity, blend } }）
铺满整个画面，放在 layers 最前面；params 是下面各预设的参数（颜色数组、速度…）。
props.speed 整体快慢；props.loop:true 按片段时长首尾无缝循环（matrixRain 不保证无缝）。
背景层不写位置，也不要给入场位移；要淡入就 opacity 打关键帧。1080p 下 waveLines / slicedBars / shootingStars 较重。
- gradient「渐变」：Multi-stop linear gradient (OKLab); spin deg/s slowly rotates it. Safest default backdrop.
    参数：colors=["#1f1c2c","#928dab"]（颜色列表）；angle=135（角度（度））；spin=0 [-90..90]（旋转速度（度/秒））
- blobs「流体光斑」：Soft coloured blobs drifting on a dark base (mesh-gradient look). Calm, premium.
    参数：colors=["#FF9FFC","#5227FF","#B497CF"]（颜色列表）；base="#120F17"（底色）；count=4 [1..12]（光斑数）；size=0.6 [0.1..2]（大小（长边比例））；speed=0.05 [0..1]（漂移频率（Hz））
- aurora「极光」：Aurora curtains from the top, colours ramp across x.
    参数：colors=["#5227FF","#7cff67","#5227FF"]（颜色列表）；base="#05060f"（底色）；amplitude=1 [0..3]（起伏）；blend=0.5 [0.05..1]（柔和度）
- lightRays「丁达尔光束」：God rays from an off-screen anchor (origin top-center|top-left|…); subtle shimmering.
    参数：origin="top-center"（光源位置）；color="#ffffff"（光色）；base="#06070c"（底色）；speed=1 [0..5]（速度）；lightSpread=1 [0.1..5]（扩散）；rayLength=2 [0.2..5]（光束长度（画宽倍数））；pulsating=false（脉动）
- starburst「放射线」：Comic / variety-show sunburst rays rotating slowly; colors alternate per ray.
    参数：colors=["#ffd400","#ffb000"]（颜色列表）；rays=12 [2..100]（射线数）；spin=10 [-180..180]（转速（度/秒））；smoothness=0 [0..1]（边缘柔化）；originX=0.5（中心 x）；originY=0.5（中心 y）；vignette=0.35 [0..1]（暗角）
- gridRipple「波纹网格」：Tech grid lines rippling outward from the centre.
    参数：color="#ffffff"（线色）；base="#0b0d14"（底色）；size=10 [2..60]（每短边几条线）；ripple=0.05 [0..0.3]（波动）；thickness=0.0015 [0.0005..0.01]（线宽（S））；speed=1 [0..5]（速度）；fade=0.9 [0..1]（边缘淡出）
- patterns「图案平铺」：Tiled dots|grid|diagonal|stripes|checker, optionally scrolling (scrollX/Y in S/s).
    参数：kind="dots"（dots / grid / diagonal / stripes / checker）；color="#cacaca"（图案色）；base="#15171f"（底色）；alpha=0.4 [0..1]（不透明度）；size=0.0093 [0.002..0.1]（图案大小（S））；spacing=2.5 [1..10]（间距（倍））；scrollX=0.02（横向滚动（S/秒））；scrollY=0（纵向滚动（S/秒））；rotation=0（旋转（度））
- starfield「星空」：Twinkling stars with slow parallax drift on a night gradient.
    参数：base="#050814"（顶部色）；base2="#0b1633"（底部色）；density=1 [0.1..5]（密度）；twinkle=0.5 [0..1]（闪烁）；drift=0.01 [0..0.2]（漂移（S/秒））
- shootingStars「流星」：Night sky with occasional shooting stars (seeded schedule).
    参数：density=1 [0.1..4]（流星密度）；speed=1 [0.1..5]（速度）；color="#ffffff"（颜色）
- meteorLanes「流星雨道」：Slanted hairline lanes with light beams sliding along some of them.
    参数：base="#1e1b4b"（顶部色）；base2="#312e81"（底部色）；spacing=0.037 [0.01..0.2]（间距（S））；angle=12（倾斜（度））；beamProb=0.3 [0..1]（光束比例）；fastProb=0.3 [0..1]（快速比例）；color="#ffffff"（颜色）
- waveLines「流动细线」：Fine vertical lines bent by a flowing noise field (silk / fabric feel). Light base by default.
    参数：color="#1d1d1d"（线色）；base="#f4f1ea"（底色）；gapX=0.012 [0.004..0.1]（线距（S））；ampX=0.03 [0..0.2]（横向摆幅（S））；ampY=0.015 [0..0.2]（纵向摆幅（S））；speed=1 [0..5]（速度）
- wavyLayers「叠浪」：Three translucent sine waves rolling at the bottom (water / audio feel).
    参数：colors=["rgba(255,64,129,0.45)","rgba(255,200,0,0.4)","rgba(0,229,255,0.4)"]（颜色列表）；base="#0f172a"（底色）；layers=3 [1..6]（层数）；amplitude=0.12 [0..0.5]（振幅（画高比例））；speed=1 [0..5]（速度）
- gradientBlinds「百叶渐变」：Gradient with a wandering spotlight and vertical blinds shading.
    参数：colors=["#FF9FFC","#5227FF"]（颜色列表）；angle=0（渐变角度（度））；count=16 [2..64]（百叶数）；depth=0.35 [0..1]（百叶明暗）；shine="left"（left / right）；speed=0.15 [0..2]（聚光移动（Hz））；spotRadius=0.5 [0.05..2]（聚光半径）
- slicedBars「切片律动」：Grid of rounded bars sliding in waves (techy texture).
    参数：colors=["#FF9FFC","#5227FF","#B497CF"]（颜色列表）；base="#0d0b14"（底色）；columns=14 [1..60]（列）；rows=8 [1..40]（行）；thickness=0.12 [0.02..0.5]（粗细）；travel=0.7 [0..1]（行程）；speed=0.35 [0..5]（速度）
- radar「雷达」：Radar rings, spokes and a rotating sweep (search / scan / data themes).
    参数：color="#3cff9e"（颜色）；base="#03110b"（底色）；rings=8 [1..30]（环数）；spokes=8 [0..36]（辐条）；ringSpeed=0.25 [0..3]（扩散速度）；sweepSpeed=0.2 [-3..3]（扫描（圈/秒））；falloff=1 [0.1..5]（衰减）
- matrixRain「代码雨」：Falling glyph streams (hacker / AI / data themes). Use sparingly behind text.
    参数：color="#2eff5c"（字色）；base="#020a04"（底色）；cell=0.02 [0.008..0.08]（字格（S））；speed=10 [1..40]（下落（格/秒））；tail=16 [4..40]（拖尾长度）；birthRate=0.5 [0.05..3]（每列每秒新串数）；charset="アイウエオカキクケコサシスセソタチツテトナニヌネノ0123456789ABCDEF"（字符集）
- bokeh「焦外光斑」：Soft out-of-focus light discs drifting and breathing (warm lifestyle / night city).
    参数：colors=["#ffb36b","#ff6fa5","#8fa8ff","#fff2c7"]（颜色列表）；base="#0c0a12"（底色）；count=24 [1..80]（数量）；size=1 [0.2..4]（大小倍数）；drift=0.01 [0..0.2]（漂移（S/秒））；shape="circle"（circle / hex）
- neonWaves「霓虹波」：Glowing neon sine lines with white cores.
    参数：colors=["#ff2bd6","#2bd9ff","#8a5cff"]（颜色列表）；base="#07030f"（底色）；lines=5 [1..12]（条数）；amplitude=0.08 [0..0.4]（振幅（画高比例））；speed=0.5 [0..5]（速度）
- noiseGradient「噪声渐变」：Domain-warped noise field through a colour ramp — organic premium backdrop (low-res field).
    参数：colors=["#0f0c29","#302b63","#24243e","#ff6fa5"]（颜色列表）；freq=1.5 [0.2..8]（频率）；warp=0.8 [0..3]（扭曲）；evolve=0.05 [0..1]（演化速度）；renderScale=12 [2..16]（降采样倍数）
- grainient「颗粒渐变」：Warped three-colour gradient with fine grain (react-bits Grainient) — good brand backdrop.
    参数：colors=["#FF9FFC","#5227FF","#B497CF"]（颜色列表）；timeSpeed=0.25 [0..3]（速度）；warpFrequency=5 [0..20]（扭曲频率）；warpAmplitude=50 [1..200]（扭曲幅度（越大越平））；rotationAmount=500 [0..2000]（旋转量）；grain=0.08 [0..0.5]（颗粒）；renderScale=10 [2..16]（降采样倍数）

---

## 参考：annotations

# 手绘标注 annotation（{ type: "annotation", kind, props: { x, y, w, h, color, start, dur, strokeWidth?, iterations?, roughness?, padding? } }）
框 = 被标注的文字范围（和那行字同一个 x / y / w / h）；start / dur 秒（默认 0.15 / 0.6），一笔一笔画出来；highlight 画在文字下面，要把标注层放在文字层前面。
- underline「下划线」：Hand-drawn underline below the word (2 back-and-forth strokes). Default for key claims.
- strike「删除线」：Rough line through the middle: "not this" / old price.
- crossedOff「打叉」：Both diagonals across the box: wrong / rejected.
- box「方框」：Rough rectangle around the word (thin pen, 2 passes).
- circle「圈出」：Hand-drawn ellipse around the word/number; box:"around" (default) passes through the corners, "inside" hugs the box.
- highlight「马克笔」：Highlighter marker BEHIND the text (default #FFE066, 85 %, multiply on light backgrounds).
- bracket「括号」：Square bracket on one or more sides: brackets:["right"] (left/top/bottom).
- wavyUnderline「波浪线」：Thin wavy underline (softer emphasis).

---

## 参考：data

# 数据可视化
图表 { type: "chart", chart: { type, data: [{ label, value, series? }] 或纯数字 + labels, format?, palette?(tableau10 / echarts / grafana / vivid 或颜色数组), color?, colorBy?, scale?, curve?, arc?, enter?: { preset, dur, order }, grid?, axis?, valueLabels?, legend?, unit?, highlight? }, props: { x, y, w, h, start? } }
仪表 { type: "data", data: { kind, value, … }, props: { x, y, size 或 w/h, value?(可打关键帧), start?, dur? } }：
  progress（style: ring | bar | spinner；value 0..1）、gauge（value / min / max / shape gauge|dial|half|circle / thresholds / segments）、barGauge（mode gradient|basic|lcd、orientation）、stat（value / from / title / delta / sparkline）、sparkline（data 数组）。
  都有 format（同 counter）、color / colors、ink（文字色）、ease。
数字用 format: { mode: "wan" } 显示成「12.8万」；动画开始时间用 props.start（秒）。数据至少停留 1 秒让人看清。

## chart.type
- bar「条形图（横向）」：Horizontal bars for rankings: labels left, values pop at the bar end; bars grow from 0.（入场 preset：grow / pop）
- column「柱状图」：Vertical columns grow from the baseline; y axis labels + 单位 title; value labels pop on top.（入场 preset：grow / pop）
- line「折线图」：Line draws on left→right with a glowing head (monotone curve, no overshoot); preset rise lifts points from the baseline.（入场 preset：draw / rise）
- area「面积图」：Line + filled area revealed with the head; growth trends.（入场 preset：draw / rise）
- pie「饼图」：Pie sweeping from 12 o'clock (rotate|clock|radial|pop); outer labels show label + %.（入场 preset：rotate / clock / radial / pop）
- donut「环形图」：Donut (inner 0.6R, padded rounded slices); centre total counts up.（入场 preset：rotate / clock / radial / pop）
- stackedBar「堆叠柱状图」：Columns stacked by the `series` field; the whole stack grows; legend on top; horizontal:true for bars.（入场 preset：grow）
- scatter「散点图」：Points {x, y, size?} pop in one by one; size maps to area.（入场 preset：pop）

## data.kind
- chart「图表」：Bar/column/line/area/pie/donut/stackedBar/scatter with enter animation: bars grow from the baseline, lines draw on, pies sweep from 12 o'clock. Use format.mode:"wan" for 万/亿; hold ≥ 1 s.
- gauge「仪表盘」：Radial gauge; shape gauge|dial|half|circle; value animates from min on enter; thresholds colour the arc; segments > 0 = LED ring.
- barGauge「条形仪表」：Horizontal/vertical meter: mode gradient | basic | lcd cells; fills to value on enter.
- stat「KPI 大数字」：Big KPI number with ▲/▼ delta badge and mini trend line; counts up on enter. One hero stat per scene.
- sparkline「迷你折线」：Tiny trend line without axes that draws on; last point highlighted.
- progress「进度」：Progress ring, bar or indeterminate spinner: {kind:"ring"|"bar"|"spinner", value}.

---

## 参考：modifiers

# 路径修改器 modifiers（矢量图层字段：modifiers: [{ type, …参数 }]，按顺序作用在路径上）
参数可以打关键帧（例如 zigzag 的 amount 从 0 到 0.02 = 线条开始抖动）。长度参数是短边比例。
- round「圆角」：真圆角：把尖角换成半径 radius 的圆弧（roundness 0 = 倒角，1 = 圆，>1 更紧）。别名 roundCorners。
    参数：radius=0.02 [0..]（圆角半径（S 比例），短边比例）；roundness=1 [0..2]（0 倒角直线 · 1 正圆弧 · 1.2–1.4 类超椭圆）；edgeLimit=0.5 [0..1]（一条边最多被一个圆角吃掉的比例）；minAngle=5 [0..90]（接近直线（差值小于此角度°）的顶点不处理）
- puckerBloat「收缩膨胀」：amount > 0 膨胀成花瓣，< 0 收缩成尖刺（−1..1，Lottie 同款）。
    参数：amount=0 [-1..1]（−1 收缩 … 1 膨胀）
- zigzag「锯齿波浪」：沿路径加锯齿：size 幅度、ridges 每段的齿数；smooth:true 变成波浪线。
    参数：size=0.02（齿高（S 比例），短边比例）；ridges=5 [0..200]（每段插入的齿数）；smooth=false（true = 圆滑波浪）
- twist「扭转」：绕中心扭转 angle°，中心转得最多、外缘不动。
    参数：angle=30 [-3600..3600]（扭转角（度））；centerX=0.5 [0..1]（中心 x（包围盒比例））；centerY=0.5 [0..1]（中心 y（包围盒比例））
- wiggle「噪声抖动」：手绘感的「活」线条：沿法线按噪声抖动，freq 次/秒（0 = 静态），可随意跳帧。
    参数：size=0.01 [0..]（抖动幅度（S 比例），短边比例）；detail=40 [1..400]（每个短边长度的采样点数）；freq=1 [0..30]（抖动频率（次/秒））；correlation=0.5 [0..0.98]（相邻点相关度，越大越平滑）；seed=0（随机种子）；smooth=true（用曲线连接（false = 折线））；alongNormals=true（只沿法线抖动（false = 自由方向））
- offset「偏移轮廓」：整体外扩（amount > 0）或内缩（< 0），join 控制拐角：miter / round / bevel。
    参数：amount=0.01（偏移距离（S 比例），短边比例）；join="miter"（miter | round | bevel）；miterLimit=4 [1..100]（尖角长度上限（超过改为 bevel））
- mirror「镜像」：关于过中心的直线镜像（angle 0 = 左右翻转，90 = 上下翻转），keepOriginal 保留原图形。
    参数：angle=0（镜像线方向（度，0 = 竖直线））；offset=0（镜像线沿法线平移（S 比例），短边比例）；keepOriginal=true（是否保留原路径）
- warp「整体变形」：kind: wave 波浪 / flag 旗帜 / bulge 鼓起 / pinch 收捏 / arc 拱形 / twist 扭转；amount 强度。
    参数：kind="wave"（wave | flag | bulge | pinch | arc | twist）；amount=0.02（wave/flag：振幅（S 比例）；bulge/pinch：−1..1；arc：弯曲 −1..1；twist：角度°）；wavelength=0.2 [0.001..]（波长（S 比例，wave/flag），短边比例）；phase=0（相位（周期数））；speed=0（波浪流动速度（周期/秒））；axis="x"（wave 沿 x 或 y 方向起伏）；radius=0.5 [0.01..2]（bulge/pinch 影响半径（包围盒半对角线比例））
- smooth「平滑」：把锚点重新连成平滑曲线：kind catmullRom（穿过各点）/ bspline（更柔）/ chaikin / natural / cardinal。
    参数：kind="catmullRom"（catmullRom | cardinal | natural | bspline | chaikin）；tension=0.4 [0..1]（cardinal 张力）；iterations=3 [1..8]（chaikin 迭代次数）
- reverse「反向」：反转路径方向（改变描边生长 / 沿路径运动的起点方向）。
- transform「变换」：平移 x/y（S 比例）、旋转 rotate°、缩放 scale（绕包围盒中心）。
    参数：x=0（平移 x（S 比例），短边比例）；y=0（平移 y（S 比例），短边比例）；rotate=0（旋转（度，顺时针））；scale=1 [0..]（缩放）

---

## 参考：repeat

# 重复器 repeat / repeater
任何图层加 repeat: { mode, …参数, stagger?(每份晚几秒) } 就被复制多份；或者 { type: "repeater", repeat, children: [...] } 复制一整组。
每份的序号参与 { rand } / { stagger } / { cycle } / { pick } 取值，所以颜色、大小、角度可以每份不同。长度参数都是短边比例。
mode:"path" 时 repeat.d 给路径（0..100 图层框坐标），副本沿路径分布；mode:"points" 时 repeat.points = [[x, y], …]（短边比例）。
- step「步进复制」：AE-style repeater: each copy applies position/rotate/scale again on top of the previous (compound) → arcs, spirals, tunnels; startOpacity→endOpacity fades the trail.
    参数：count=5（份数）；position=[0.05,0]（每步位移 [x,y]（S））；rotate=0（每步旋转（度））；scale=1（每步缩放）；anchor=[0,0]（旋转缩放锚点（S））；startOpacity=1（第一份不透明度）；endOpacity=1（最后一份不透明度）；offset=0（起始偏移（份））；compound=true（是否连乘）
- linear「线性铺开」：Copies spread linearly; `to` = offset/rotate/scale/opacity reached by the LAST copy (fans, trails, ladders).
    参数：count=5（份数）；to={"x":0.3,"y":0,"rotate":0,"scale":1,"opacity":1}（最后一份的目标（x/y 为 S））
- radial「环形排列」：Copies around a circle (0° = 12 o'clock, clockwise); orient rotates each copy to face outward (art drawn pointing up).
    参数：count=8（份数）；radius=0.15（半径（S））；startAngle=0（起始角（度））；sweep=360（张角（度））；orient=true（朝外旋转）
- grid「网格」：cols×rows grid centred on the layer; hex:true offsets odd rows; pair with stagger {from:"center", grid:[cols,rows]} for ripples.
    参数：cols=4（列）；rows=3（行）；gap=[0.08,0.08]（间距 [x,y]（S））；hex=false（蜂窝错位）
- path「沿路径」：Copies spaced along `d` (SVG path in the layer box, 0..100); animate startOffset to march them along; orient follows the tangent.
    参数：count=8（份数）；spacing=0（间距（S，给了就按间距））；startOffset=0（起点偏移 0..1（可动画））；orient=true（沿切线旋转）
- points「散点」：Copies at given points or Poisson-disc scattered inside `area` (S); random scale between scaleMin/Max and rotation ±rotRange/2.
    参数：points="poisson"（点列表 [[x,y]…]（S）或 "poisson"）；area=[0.6,0.4]（散布范围 [w,h]（S））；separation=0.06（最小间距（S））；scaleMin=1（最小缩放）；scaleMax=1（最大缩放）；rotRange=0（随机旋转范围（度））；seed=0（种子）

# 爆发 burst（mo.js Burst：{ type: "burst", burst: { count, radius: [起, 止]（短边比例）, angle?, degree?, … }, props: { x, y, fill, start, dur, dot? }, children? }）
从中心向外放射一圈小元素；没有 children 就画圆点（dot = 半径），有 children 就把子图层当粒子形状；fill 用 { cycle: [...] } 每个不同色。
start / dur 是秒（默认 0 / 0.8），配合被强调的时刻用，常和 pop 入场的主体叠在一起。

---

## 参考：loaders

# 加载动画 loader（{ type: "loader", loader: 名字, props: { x, y, size(默认 0.12), color, color2?, speed? } }）
无限循环的小动画（等待、加载、「正在输入」），也适合当贴纸点缀。
- ballPulse「三点脉冲」：Three dots pulsing in sequence (loaders.css ball-pulse).
- ballBeat「三点心跳」：Three dots beating (middle one out of phase).
- ballPulseSync「三点波浪」：Three dots bobbing in a wave.
- ballGridPulse「九宫格脉冲」：3×3 grid of dots pulsing at incommensurate rates.
- ballClipRotate「缺口旋转环」：Three-quarter ring spinning with a breathing scale.
- ballScaleRipple「涟漪」：Rings expanding and fading like ripples (3 staggered).
- ballScaleMultiple「扩散光斑」：Filled discs growing and fading (3 staggered).
- ballSpinFadeLoader「圆点转圈」：Eight dots around a circle fading in turn (iOS-like).
- lineSpinFadeLoader「菊花转圈」：Eight radial bars fading in turn (classic spinner).
- lineScale「音量条」：Five bars scaling vertically in sequence.
- lineScalePulseOut「中心外扩音量条」：Five bars pulsing out from the centre.
- audioEqualizer「均衡器」：Four bottom-anchored bars bouncing like an audio equalizer.
- ballDoubleBounce「双层呼吸」：Two concentric translucent discs breathing out of phase.
- ballPulseRound「单点闪现」：A single dot popping in and out.
- circleStrokeSpin「Material 转圈」：Material design indeterminate spinner (growing and shrinking arc).
- tripleRings「三环对转」：Three concentric ring arcs rotating in alternate directions.
- ping「雷达脉冲」：Radar ping: a dot with expanding fading halos (live/recording indicator).
- bouncingBalls「跳跳球」：Five balls hopping in sequence.
- pacman「吃豆人」：Pac-man chomping a row of dots.
- equalizer6「彩色律动条」：Six bars bouncing with a palette cycle (party equalizer).
- clock「时钟」：Clock ring with two sweeping hands.
