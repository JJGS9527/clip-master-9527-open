/**
 * 内置技能「时钟剪辑」（koubo-clock）：真三维挂钟 / 老式拨号转轮把素材一张张亮出来 —— 扫盘外环 / 数字换图 / 表盘换画 / 拨轮四组 57 种风格。
 *
 * 画面是 MG 场景里的三维引擎（resources/mg/kit/intro3d.js 的 clock 组，intro3d-clock*.js，three.js），风格表和时间规划在 shared/clockType.ts，
 * 落地（存场景、抽帧、渲染、插进时间线并顺延）由「make_clock_scene」做完（见 clockTools.ts）。
 *
 * 正文里不要写反引号（整份是模板字符串），工具名用「」括起来。
 */

import type { AgentSkill } from './agentSkills'

export const CLOCK_SKILL: Omit<AgentSkill, 'source'> = {
  id: 'skill-koubo-clock',
  slug: 'koubo-clock',
  name: '时钟剪辑：扫盘外环 / 数字换图 / 表盘换画 / 拨轮（三维真引擎，57 种）',
  description:
    '三维挂钟的秒针扫过露出扇形素材、镜头拉出钟外看外环图片；表盘数字换成图片跟着秒针走；表盘里秒针一扫换一张；老式拨号转轮一张张拨。' +
    '用户说「时钟剪辑 / 时钟转场 / 秒针扫过 / 扇形遮罩 / 表盘 / 拨轮 / 拨号盘」时用它。',
  scenarios: ['时钟剪辑', '时钟', '时钟转场', '钟表', '挂钟', '秒针', '秒针扫过', '扇形遮罩', '扇形', '外环', '表盘', '表盘换画', '数字换图', '拨轮', '拨号盘', '拨号', '转轮', '老电话', 'clock', 'rotary dial'],
  tools: [
    'clock_reference',
    'make_clock_scene',
    'list_assets',
    'inspect_assets',
    'import_media',
    'read_timeline',
    'get_transcript',
    'preview_mg_scene',
    'render_mg_scene',
    'wait_mg_renders',
    'capture_preview',
    'update_plan'
  ],
  checkpoints: [
    '先说清楚用哪一组哪种风格、哪些素材（几个、什么顺序）、放在哪（正片最前面 / 第几秒 / 盖在上面）、要不要标题，给用户确认',
    '看返回的抽帧拼图：扇形 / 圆 / 方块里主体有没有被裁掉、标题读不读得出、最后停在哪个素材上；满意了再 render:true'
  ],
  body: `# 时钟剪辑

## 一览
真三维的挂钟 / 老式拨号转轮放在纸、布、木头、大理石或黑绒布上（车出来的金属 / 木头 / 塑料表圈、程序画的表盘、挤出来的时分秒针、表镜反光、软阴影），镜头在钟面上方，正对或斜拍。四组玩法：
- 扫盘外环：红色秒针快速扫一圈，扫过的地方一格格露出素材（30° / 45° / 60° 扇形，外端是秒针针尖画出的那段弧）；扫完镜头拉出钟外，钟外一圈是每一格对应的完整图片（圆角带阴影，有相框 / 无相框，竖在每格弧线中点的径向上）；镜头往左 / 右 / 上 / 下平移对准那边那张，快到正中心时外环开始转（一格格顿挫 / 每格回弹 / 一口气转过去停下时回弹）。
- 数字换图：表盘上的数字换成一张张圆形 / 圆角方形的图片，镜头贴着秒针针尖跟着走（跟着转 / 只平移），秒针指到哪张哪张弹起来。
- 表盘换画：表盘内圆就是画面（图片、视频都行），秒针极速扫一圈就换下一张（扫过的地方换 / 柔边 / 扫完一刀切 / 双头针半圈 / 倒着扫）。
- 拨轮：老式拨号转轮（只有转轮，没有电话），孔里是圆形 / 方形素材；镜头跟着正在拨的那张转到止挡，松手后整个转轮快速回转一圈（镜头不动），快停时镜头沿着这一圈挪到下一次拨的起点。
结尾默认最后一张素材铺满整屏（最后几帧是素材原样整屏，接下一段不跳），可以插在任意时间点、后面整体顺延。用户说「时钟剪辑 / 时钟转场 / 秒针扫过 / 扇形遮罩 / 表盘 / 拨轮 / 拨号盘」时用它。

> 画面是真三维引擎渲的（three.js），不是平面贴图；钟的样子 options.clock、拨轮材质 options.wheel、背景 options.bg（预设名或 #rrggbb）都能单独换。
> 扫盘外环的方向 options.dir（left / right / up / down）、扇形 options.wedge（30 / 45 / 60）、相框 options.frame、外环转法 options.turn、外环朝向 options.orient 都能换，不用换风格。

## 四组

| 组 | 画面 | 适合 | 素材 |
|---|---|---|---|
| 扫盘外环 | 经典 ck-sweep（30°）/ ck-sweep-45 / ck-sweep-60；往右 ck-right、往上 ck-up、往下 ck-down；拍立得 ck-polaroid、金色画框 ck-gallery、木框 ck-wood-frame；摩天轮 ck-wheel；站台钟 ck-station、黑金 ck-noir、复古 ck-vintage、霓虹 ck-neon、大理石 ck-marble、厨房 ck-kitchen、马卡龙 ck-pastel；斜拍 ck-tilt、甩针 ck-whip、跳针 ck-tick、刻度叠加 ck-overlay | 一组照片做一个能记住的开场 / 转场：旅行、美食、合集、盘点 | 30° 一圈 12 格、45° 8 格、60° 6 格，一格一个（素材少就选大扇形） |
| 数字换图 | 跟针看图 cn-follow（镜头跟着转）、平移跟针 cn-pan、滑针 cn-glide、扫针掠过 cn-sweep、四刻钟 cn-quarter、六点钟 cn-six、十二时辰 cn-twelve、霓虹 cn-neon、大理石 cn-marble、倒拨 cn-back、斜拍 cn-tilt、马卡龙 cn-pastel | 一张张看过去、每张停一下：清单、时间线、作品集 | 3–12 个（auto 按素材个数排一圈） |
| 表盘换画 | 扫针换画 cf-wipe、柔边 cf-soft、一圈一切 cf-cut、双针 cf-double、倒转 cf-back、时光飞逝 cf-fly、斜拍 cf-tilt、霓虹 cf-neon、厨房 cf-kitchen、马卡龙 cf-pastel、只留秒针 cf-second | 一段段视频 / 图片快速换，像时间在走：前后对比、成长、一天的变化 | 1–12 个（扫一圈换一个） |
| 拨轮 | 经典黑色 cd-dial、方孔 cd-square、镀铬 cd-chrome、红色 cd-red、象牙按顺序拨 cd-ivory、六孔大图 cd-six、十二孔 cd-twelve、黄铜 cd-brass、透明 cd-clear、斜拍 cd-tilt、连转两圈 cd-double、木质 cd-wood、平移跟拍 cd-pan | 复古、怀旧、拨电话的仪式感 | 1–8 个（拨一次一个） |

每种风格的名字和画面：「clock_reference」（group 只看一组）。效果预览页里每种都有一段样片。

## 流程

1. 「clock_reference」看一次；「list_assets」看素材库里有哪些图片 / 视频，问清楚：哪一组哪种风格（用户在效果预览里点了「用这个风格」，输入框第一行就是风格名）、
   用哪些素材（顺序 = 亮出来的顺序）、放在哪、要不要标题（2–10 个字）。
2. 「make_clock_scene」({ style, media:[...], title })：先不渲染，看返回的抽帧拼图 ——
   - 扇形 / 圆 / 方块会裁素材：30° 扇形是很窄的竖条，主体（人脸）不在正中就给 focus:[x, y]；
   - 扫盘外环一圈的格子比素材多会轮着用（看得出重复）：素材少就换 45° / 60°（options.wedge）；
   - 最后停在哪个素材上（铺满整屏的就是它）：接下一段画面最好就是它；
   - 标题读不读得出。
   要换方向 / 扇形 / 相框 / 钟的样子 / 背景 / 镜头就用 options（不用换风格）；带 sceneId 再调就是改。
3. 满意了 render:true：默认 insert —— 插在 startSec（不给 = 正片最前面），后面所有内容（字幕、配音、B-roll、音效）一起往后顺延这一段那么长；
   盖在上面用 place:"overlay"（新建一条轨，startSec 起，时间线不动）。
4. 「capture_preview」看一下接前后画面的那两下。

## 别做坏的地方

- 一格 / 一个数字位 / 一次拨一个素材：素材比格子少会轮着用，比能放的多只用前面的；返回的「提醒」里会说。
- 放在两段画面中间当转场：options.open:"cut"（不从黑里淡入），最后一个素材用下一段的第一帧或同一段视频，接过去才不跳。
- 太快看不清：素材多（12 格、12 个数字位、8 次拨）本身就长，别再用 duration 压短；压得太短会提醒。
- 不要再给它套 add_motion 入场 / 转场、也不要另加标题动效：镜头、转场、标题都是它自己的。
- 画幅跟着工程走，别为它改工程画幅；竖屏横屏都会自己排。`
}
