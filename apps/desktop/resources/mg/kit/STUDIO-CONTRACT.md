# MGStudio 分包契约（给写主题 / 组件 / 转场的人）

MGStudio = 声明式 MG 分镜层。AI（包括 mimo 这类弱模型）只写 JSON 分镜：主题 + 镜头 + 元素；
排版、字体、配色、入场出场、镜头运动、转场、音效全部由这里的代码按专业规则完成。
**画面质量的上限就是这里组件和主题的质量**：每个组件都要像专业动效设计师做的，而不是网页控件。

核心：`studio.js`（校验、版式、编排、镜头、转场、注册表、基础文字组件、默认主题 clean）。
读它的源码就知道所有细节；这份文档只写约定。

## 文件与分工

| 文件 | 内容 |
|---|---|
| `studio.js` | 核心（不要改；发现核心 bug 就在汇报里写清楚，自己先绕开） |
| `studio-fx.js` | 主题相关的转场（ink / glitch / light-leak …）、额外镜头运动、背景 / 粒子等画面小工具（挂在 `MGStudio.fx`） |
| `studio-themes.js` | 主题（配色、字体、背景质感、前景质感、每镜装饰、动效性格、音效映射、配乐建议） |
| `studio-text.js` | 文字类组件（覆盖核心里的基础版：kicker / title / subtitle / text / list，再加 quote、tag、callout …） |
| `studio-data.js` | 数据类组件（stat 大数字、bars、line、pie、progress、compare、timeline、steps、ranking …） |
| `studio-visual.js` | 画面类组件（image、icon、illustration、map、seal、chapter、end、character、particles、ghost …） |

加载顺序固定：studio.js → fx → themes → text → data → visual（`studio.js` 用 `document.write` 按这个顺序自动带上）。

## 分包文件的写法

```js
/* studio-xxx.js —— 一句话说明 */
(function () {
  const S = window.MGStudio
  if (!S || S.parts['studio-xxx']) return
  S.part('studio-xxx')
  const U = S.util          // mk / svg / css / setRich / splitUnits / fitText / loadIcon / drawStrokes / rand01 / clamp / injectCss …
  S.component('stat', { … })
})()
```

**载入时不许碰 DOM / GSAP / MG**（只做注册）。主进程会在一个只有 `window` 的 Node 沙箱里执行这些文件，
拿 `MGStudio.catalog()` 做文档、拿 `MGStudio.validate(spec)` 在保存前校验分镜。DOM / gsap 只能在 `build` / `fn` 里面用。

## 组件

```js
S.component('stat', {
  title: '大数字', role: 'data',              // role：text | visual | data | full | decor | overlay（决定进版式哪一格）
  hero: false,                                 // true = 这个镜头的主角（入场用 slow 时长，配主音效）
  prefer: 'title',                             // 可选：镜头只有这一个画面元素时建议的版式
  aliases: ['数字', '数据', 'number'],         // 中英文别名：弱模型写错名字也能对上
  desc: '一句话：什么时候用（给 AI 看，中文）',
  props: {                                     // 参数表：校验 + 自动文档；类型 text|string|number|boolean|enum|list|array|object|color|icon|asset
    value: { type: 'number', required: true, desc: '最终数值' },
    unit: { type: 'string', default: '', desc: '单位' },
    style: { type: 'enum', options: ['plain', 'ring'], default: 'plain' },
    label: { type: 'text', max: 16, desc: '下面一行说明' }
  },
  example: { type: 'stat', value: 3000, unit: '年', label: '有文字记载的历史' },
  defaultEnter: 'rise',                        // 可选：没写自定义 enter 时用的入场预设
  css: '.mgs-stat{…}',                         // 可选：组件 CSS（第一次用到时注入一次）；类名统一 mgs- 前缀
  async build(ctx, p) {                        // 可以 async（等图标 / 数据）；抛错 = 这个元素跳过并报问题
    // ctx.el 是已经放进版式格子里的外层 div（.mgs-item）。在里面建 DOM。
    return {
      enterDur: 1.2,                           // 估计入场要多久（编排用）
      enter(tl, at, o) { …; return endTime },  // 自定义入场：往 tl 上加动画，at / 返回值都是场景绝对秒；o = { dur, ease }
      exit(tl, at, o) { …; return endTime },   // 可选：自定义出场
      hold(tl, from, to) { … },                // 可选：停留期的微动（呼吸、漂移、光扫）；只动内部元素，别动 ctx.el
      target: someEl,                          // 可选：用预设入场时作用在哪个元素（默认 ctx.el）
      hero: true, marks: false, sfx: 'pop'     // 可选：主角 / 不自动播 ==高亮== / 预设入场时的音效语义（false = 不配）
    }
  }
})
```

规则：
- **入场用 `tl.fromTo`**（默认 immediateRender），这样元素在入场前就是隐藏的；出场用 `tl.to` 或 `fromTo(..., { immediateRender: false })`。
- 同一个元素同一个属性不要被入场和停留同时动（GSAP 会互相覆盖）：停留动画动内部元素，或换属性。
- **不要给 GSAP 要动的元素写 CSS transform**（translate(-50%,-50%) 之类会被 GSAP 覆盖、位置跳）。居中用 flex / inset，偏移用 gsap.set。
- 尺寸只用像素，按格子算：`ctx.slot.rect`（{x,y,w,h}，格子在画面里的位置）、`ctx.box()`（外层实际宽高）、`ctx.u`（画面短边的 1%）、
  字号用 `ctx.size('hero'|'h1'|'h2'|'h3'|'body'|'small'|'label')`。横屏 1920×1080、竖屏 1080×1920、方屏 1080×1080 都要好看（`ctx.orient`）。
- 颜色只用主题变量：`var(--bg) --fg --muted --surface --border --accent --accent2 --accent3 --mark`，或 `ctx.color(p.color)`（主题色名 → var，#hex 原样）。
  字体用 `ctx.font('display'|'title'|'body'|'serif'|'hand'|'mono')`，字重 `ctx.weight(同上)`。用户可以用 palette 覆盖主题色，所以别写死颜色。
- 用户给的文字一律 `ctx.setRich(el, text)`（支持 `**强调**`、`==荧光笔==`、`\n`）；标题类调用 `ctx.fit(el, { max, min, lines })`。不要用 `<br>`。
- 中文排版：`line-break: strict`、标题 `text-wrap: balance`；逐字动画用 `ctx.split(el, 'chars'|'words')`（标点跟着前一个字）。
- 随机只用 `ctx.rand(k)`（确定性）；**不许** Math.random / Date / setTimeout / 网络（除了 `kb-mg://` 的图标和地图数据）。
- 描线动画：SVG 线条用 `ctx.draw(tl, root, at, { dur })`（不要用 vector-effect:non-scaling-stroke，会让虚线长度对不上）。
- 图标：`await ctx.icon('building-castle')` → SVG 元素（Tabler 5000+ 线性图标，没有就返回 null；名字查 mg_reference topic=icons）。
- 素材图：`ctx.asset(key)` → URL（AI 生图 / 用户素材，由工具传进 MG.params.__assets）。
- 出错不要吞：参数不合理 `ctx.warn('人话说明', '怎么改')`，AI 会看到并改分镜。

## 音效

组件只报「语义」，主题映射成音效 id，核心统一去重、限密度（同一时刻只留优先级高的）：
`ctx.sfx(sem, 绝对秒, { gain })`。语义：whoosh transition title pop tick stamp impact draw count type highlight success chapter riser glitch sparkle map page reveal。
自定义 enter 里自己在关键那一帧报（数字开始滚 → count；印章砸下 → stamp；每根柱子长出 → tick 压低音量）。不要每个小元素都响。

## 主题

```js
S.theme('paper-ink', {
  title: '国潮纸本', desc: '…', mood: ['历史', '人文', '国风'], dark: false,
  tokens: { bg, fg, muted, surface, border, accent, accent2, accent3, mark? },
  fonts: { display, title, body, serif, hand, mono },         // CSS font-family 栈：首选（字体包）→ 系统常见 → 通用族
  weights: { display, title, body, serif, hand, mono },
  type: { hero: 0.2, … },                                     // 可选：字号（画面短边的比例）
  tempo: 'calm' | 'standard' | 'snappy' | 'bouncy', motion: { … 覆盖 TEMPOS 字段 },
  camera: 'push', transition: 'ink' | { type, dur },
  enter: { title: 'brush', seal: 'stamp', text: 'fade-up', visual: 'scale-in', data: 'rise' },   // 按组件 type 或 role 指定默认入场
  sfx: { title: 'title-hit', transition: 'whoosh-soft', … },   // 语义 → 音效 id（id 见 lib/mgSfxGroups.ts / lib/sfx/presets.ts）
  sfxStyle: 'cinematic',                                       // 渲染时自动配音效的风格：clean | tech | playful | cinematic
  music: { style: 'chinese', bpm: 76 },                        // 给配乐工具的建议（style 取 shared/mgMusicStyles.ts 里有的）
  radius: 1.1, stroke: 0.2, gap: 2.2, flash: '#fff',
  css: '…',                                                    // 主题 CSS，选择器前缀 .mgs-theme-<name>
  background(ctx, layer) { …; return { hold(tl, 0, D) } },     // 整场常驻背景（纸纹 / 暗场光晕 / 网格…）；透明场景不画
  overlay(ctx, layer) { …; return { hold } },                  // 最上层质感（颗粒 / 暗角 / HUD 角标）
  decor(ctx, layer, shot, layoutName) { …; return { enter, hold } },   // 每个镜头的装饰（跟着镜头运动和转场走）
  backgrounds: { mountains(ctx, layer) {…} }                   // 镜头背景变体：shots[i].bg = 'mountains'
})
```

每个场景都要有层次：背景质感 + 中景内容 + 前景点缀（HyperFrames 的经验：2–5 个慢慢动的装饰，静止的装饰显得死）。
暗底别用整屏线性渐变（H.264 会出色带），用径向光晕 / 纯色 + 局部光。颗粒、纸纹这种全屏纹理画一次（静态 SVG / canvas），不要每帧重算。

## 转场

```js
S.transition('ink', { title: '水墨晕开', desc: '…', dur: 0.9, energy: 'calm', aliases: ['水墨'], hit: 0.4,
  fn(ctx, tl, fromEl, toEl, at, dur) { … } })   // ctx.layer = 镜头上方的覆盖层；本镜头从 at 起可见，上一镜头在 at+dur 被核心隐藏
```

## 质量标准

- 视频不是网页：标题 64–220px、正文 ≥ 40px、标签 ≥ 28px（1080p）；装饰透明度 12–25%（< 10% 压缩后看不见）；线宽 2–4px。
- 撑满画面：主体占画面宽 60–80%；靠边锚定，不要所有东西小小地居中；至少两个视觉焦点。
- 一个主题只有一个强调色（+ 一个辅助）；中性色往主色调偏；不用纯 #000 / #fff。
- 反 AI 套路：渐变文字、卡片左边竖条、青色配暗底、紫蓝渐变、一模一样的卡片网格、全部居中等权重 —— 除非内容真需要，否则别用。
- 动效：入场 0.3–0.8s，出场比入场快；同一镜头至少 3 种不同缓动 / 方向；错峰 ≤ 0.5s 总长；停留期要有微动。
- 竖屏：上 10%、下 17% 是平台界面区，重要内容别放。

## 自检

```
node --check apps/desktop/resources/mg/kit/studio-xxx.js
node tmp-audit/mg-studio-scene.cjs <名字> <spec.json> [--w=1080 --h=1920] [--render]     # 看 tmp-audit/mg-out/<名字>/sheet.jpg
```
横屏、竖屏各至少一份样片；看联系表逐张检查：出框、重叠、太小、太空、配色、动画进度是否合理。
参考视频抽帧：`ffmpeg -i <视频> -vf "fps=1/6,scale=480:-1,tile=4x4" -frames:v 1 out.png`（使用本版「库」内的 FFmpeg）。
