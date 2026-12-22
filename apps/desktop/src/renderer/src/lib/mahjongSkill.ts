/**
 * 内置技能「麻将」（koubo-mahjong）：绿色台呢上的真三维麻将牌把素材一个个亮出来 —— 单牌走位 / 翻转换面 / 多牌阵三组 39 种风格。
 *
 * 画面是 MG 场景里的三维引擎（resources/mg/kit/intro3d.js 的 mahjong 组，intro3d-mahjong*.js，three.js），风格表和时间规划在 shared/mahjongType.ts，
 * 落地（存场景、抽帧、渲染、插进时间线并顺延）由「make_mahjong_scene」做完（见 mahjongTools.ts）。
 *
 * 正文里不要写反引号（整份是模板字符串），工具名用「」括起来。
 */

import type { AgentSkill } from './agentSkills'

export const MAHJONG_SKILL: Omit<AgentSkill, 'source'> = {
  id: 'skill-koubo-mahjong',
  slug: 'koubo-mahjong',
  name: '麻将：单牌走位 / 翻转换面 / 多牌阵（三维真引擎，39 种）',
  description:
    '台呢上的三维麻将牌：牌移开一格露出下面的素材，还有翻滚、华容道、多米诺、推倒胡、牌墙开门、洗牌、掷骰等玩法，可插在任意时间点。' +
    '用户说「麻将 / 麻将转场 / 麻将牌 / 推倒胡 / 华容道 / 牌墙 / 一条龙」时用它。',
  scenarios: ['麻将', '麻将转场', '麻将效果', '麻将牌', '麻将片头', '打麻将', '牌桌', '台呢', '推倒胡', '胡了', '碰杠', '华容道', '牌墙', '一条龙', '洗牌', '红中', '發财', 'mahjong'],
  tools: [
    'mahjong_reference',
    'make_mahjong_scene',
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
    '先说清楚用哪种风格、哪些素材（几个、什么顺序）、放在哪（正片最前面 / 第几秒 / 盖在上面）、要不要标题，给用户确认',
    '看返回的抽帧拼图：素材格 / 牌面里主体有没有被裁掉、标题读不读得出、最后停在哪个素材上；满意了再 render:true'
  ],
  body: `# 麻将

## 一览
台呢上的真三维麻将牌（一体的牌身：背面一截彩色、其余象牙白；凹刻的红中 / 發 / 万筒条、台灯阴影；桌面和牌背颜色都能换，可以写 #rrggbb），镜头在正上方和桌面平行：牌平移一格，原来那格的地面就变成一个素材，再移一格露出下一个，每揭开一个镜头轻轻推近再慢慢复位；还有翻滚、跳格、抛起、翻牌换面、猜牌、华容道、多米诺、推倒胡、牌阵拼图、洗牌、落牌雨、牌墙开门、推牌转场、碰杠、四风、一条龙、掷骰。图片视频都能当素材，最后一个素材铺满整屏（接下一段不跳），可以插在任意时间点、后面整体顺延。用户说「麻将 / 麻将转场 / 麻将牌 / 推倒胡 / 华容道 / 牌墙 / 一条龙」时用它。

> 画面是真三维引擎渲的（three.js：一体的真麻将牌 —— 背面一截彩色、其余象牙白，凹刻花色、程序生成的台呢、台灯 + 方向光阴影），不是平面贴图。
> 颜色：桌面 options.table、牌背 options.back，可以用预设名，也可以直接写 #rrggbb（比如 table:"#1f3f6b" 深蓝台呢、back:"#f2b705" 金黄牌背）。
> 镜头一直在正上方、和桌面 / 牌面平行，只推近、复位、平移，不歪不斜。
> 规矩：牌离开的那一格地面、翻过来的牌面、推开的牌墙底下，露出来的就是素材；每露出一个，镜头轻轻推近一下再慢慢复位。
> 结尾默认最后一个素材铺满整屏（最后几帧是素材原样整屏，接下一段不跳）；finale:"hold" 停在牌桌上。

## 三组

| 组 | 画面 | 适合 | 素材 |
|---|---|---|---|
| 单牌走位 | 一张牌在台呢上走格子：平移 mj-slide（最经典）、竖向 mj-slide-v、蛇形 mj-snake、长廊跟拍 mj-track、翻滚 mj-roll / mj-roll-v / mj-roll-snake、跳格翻身 mj-hop、旋转滑行 mj-spin、弹出 mj-flick、提起落下 mj-lift、抛起 mj-coin、绕圈 mj-loop、一串推着走 mj-train、盖章 mj-stamp、拖影（走过的地方整屏变素材）mj-trail | 按顺序一个个亮出来：旅行打卡、产品、步骤、盘点 | 2–8 个（拖影 1–3） |
| 翻转换面 | 牌面中间嵌着素材（四周刻边框）：翻牌 mj-flip、陀螺 mj-spin-top、空翻 mj-air、三张猜牌 mj-shell、圆阵翻牌 mj-circle | 揭晓、开奖、悬念 | 1–8 个 |
| 多牌阵 | 华容道 mj-huarong、多米诺 mj-domino、推倒胡 mj-pushdown、牌阵拼图 mj-mosaic / 涟漪 mj-ripple / 随机 mj-sparkle / 螺旋 mj-spiral、洗牌码牌 mj-shuffle、落牌雨 mj-rain、牌墙开门 mj-wall / 上下 mj-wall-v / 四角 mj-wall-quad、掷骰开局 mj-dice、推牌转场 mj-sweep、散牌 mj-scatter、碰杠 mj-pong、四风 mj-wind、一条龙 mj-dragon | 一张主图拼出来、两段画面之间的转场、麻将梗 | 1–6 个（四风固定 4 个） |

每种风格的名字和画面：「mahjong_reference」（group 只看一组）。效果预览页里每种都有一段样片。

## 流程

1. 「mahjong_reference」看一次；「list_assets」看素材库里有哪些图片 / 视频，问清楚：哪种风格（用户在效果预览里点了「用这个风格」，输入框第一行就是风格名）、
   用哪些素材（顺序 = 亮出来的顺序）、放在哪、要不要标题（2–10 个字）。
2. 「make_mahjong_scene」({ style, media:[...], title })：先不渲染，看返回的抽帧拼图 ——
   - 地面格 / 牌面嵌片是竖的（3:4 左右）：横着拍的素材两边会被裁掉，主体（人脸）不在中间就给 focus:[x, y]；
   - 最后停在哪个素材上（铺满整屏的就是它）：接下一段画面最好就是它；
   - 标题读不读得出。
   要换牌背 / 桌面（预设名或 #rrggbb）/ 牌面花色 / 走法 / 路线 / 镜头就用 options（不用换风格）；带 sceneId 再调就是改。
3. 满意了 render:true：默认 insert —— 插在 startSec（不给 = 正片最前面），后面所有内容（字幕、配音、B-roll、音效）一起往后顺延这一段那么长；
   盖在上面用 place:"overlay"（新建一条轨，startSec 起，时间线不动）。
4. 「capture_preview」看一下接前后画面的那两下。

## 别做坏的地方

- 一轮一个素材：素材比轮数少会轮着用（看得出重复），比轮数多只用前面的；返回的「提醒」里会说。
- 放在两段画面中间当转场：options.open:"cut"（不从黑里淡入），最后一个素材用下一段的第一帧或同一段视频，接过去才不跳。
- 太快看不清：每一轮至少 1 秒左右；duration 压得太短会提醒，素材多就别压。
- 不要再给它套 add_motion 入场 / 转场、也不要另加标题动效：镜头、转场、标题都是它自己的。
- 画幅跟着工程走，别为它改工程画幅；竖屏时横排的路线会自动换成竖排。`
}
