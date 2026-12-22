/**
 * 内置技能「题材化包装」（genre-packaging）：内核写流程，17 个题材的长文规格做引用文档按需加载。
 *
 * 另外导出 packaging-roles（句子语义角色 → 包装组件）给「koubo-packaging」共用。
 * 正文不要写反引号（模板字符串），工具名用「」括起来。
 */

import type { AgentSkill, AgentSkillRef } from './agentSkills'
import { GENRE_BASELINE, GENRE_GUIDES } from './genreGuides'
import { GENRE_PRESETS } from './genrePresets'

const PACKAGING_ROLES: AgentSkillRef = {
  name: 'packaging-roles',
  title: '句子语义角色 → 包装组件 / 音效 / 时长的对照表，以及密度与避让规则',
  body: `# 语义角色 → 包装

先判断每句话在说什么（角色），再决定放什么。**不是每句都要包装**：推镜、关键词强调、B-roll 也算视觉变化。

| 角色 | 典型句子 | 首选组件 | 备选 | 音效 |
|---|---|---|---|---|
| hook 开场钩子 | 前 3 秒那句 | kb-hook-title | 关键词强调 + 推镜 | whoosh / impact |
| question 提问 | 「为什么…？」「你知道…吗」 | kb-question-card | kb-hook-title | question |
| data 数字数据 | 金额、百分比、倍数、年份 | kb-big-number | kb-bar-chart / kb-sparkline | data / ding |
| list 列举 | 「第一…第二…」「有三点」 | kb-checklist | kb-step-card | click |
| step 步骤 | 「先…然后…最后」 | kb-step-card | kb-checklist | click |
| contrast 转折 | 「但是」「其实」「千万别」 | kb-but-slam | kb-pros-cons | shock / hit |
| conclusion 结论金句 | 「所以记住…」「一句话…」 | kb-golden-quote | 关键词强调 + 推镜 + 静止 | ding / chime |
| cta 行动号召 | 「关注 / 收藏 / 评论」 | kb-cta-end（最后 3–7 s） | kb-follow-pop | like / ding |
| product 产品卖点 | 产品名、成分、参数 | kb-product-card | kb-callout-line | sparkle |
| price 价格 | 「只要 xx 元」 | kb-price-tag | kb-big-number | cash |
| warning 避坑风险 | 「踩雷」「注意」「危险」 | kb-risk-bar | kb-stamp（踩雷） | alarm / error |
| verdict 结论评价 | 「回购」「推荐」「踩雷」 | kb-stamp | kb-rating | stamp |
| person 人物介绍 | 自我介绍、嘉宾、身份 | kb-lower-third | kb-tag-pill | swipe |
| chapter 章节 | 「接下来说第二部分」 | kb-chapter-card | kb-progress-bar | page / whoosh |
| quote 引用 | 法条、书摘、原文 | kb-quote-card | kb-golden-quote | page |
| time-place 时间地点 | 日期、城市、店名 | kb-date-stamp | kb-tag-pill | type |
| compare 对比 | 前后、A vs B | kb-before-after | kb-compare-table / kb-pros-cons | whoosh |
| timeline 时间线 | 事件经过、历史 | kb-timeline | kb-step-card | click |
| news 快讯 | 新闻、政策、公告 | kb-news-flash | kb-quote-card | type |
| chat 对话 | 聊天记录、对话复现 | kb-chat-bubbles | kb-thought-bubble | notify |
| thought 内心戏 | 心里话、宠物 OS | kb-thought-bubble | kb-chat-bubbles | bubble |
| mark 指向强调 | 「看这里」「这个地方」 | kb-mark-circle / kb-mark-arrow | 推镜 | pop |
| tag 标签 | 肤质、月龄、难度 | kb-tag-pill | kb-lower-third | 无 |
| disclaimer 免责 | 旁白里自己念到「不构成投资建议 / 仅为普法」的那一句（没念到的免责语放片尾资料来源卡，不进正片）；AI 画面标识 | kb-compliance-badge（跟着那句 ≥3 s） | kb-risk-bar | 无 |
| countdown 计时计数 | 「休息 30 秒」「3 组 12 个」「距考研 86 天」 | kb-countdown-ring（片段时长 = 秒数） | kb-set-counter | tick |
| word 词条讲解 | 单词、公式、术语、成语 | kb-word-card | kb-quote-card | ding |
| series 栏目 | 系列节目名 + 期数 | kb-column-badge（常驻 5–10 s 或全程） | kb-chapter-card | 无 |

另有几件「整段挂着」的氛围件，不按句子放：kb-rec-frame（vlog 取景框）、kb-ticker-tape（财经行情条）、kb-progress-bar（顶部进度条）。
数字要从 0 滚上去用 kb-count-up（data 的备选），「今天花了多少 / 食材用量」这类左名右值的清单用 kb-item-list（list 的备选）。

## 时机
- 入场比关键词早 0.1–0.2 s（观众要先看到再听到）；出场在这句话说完后 0.2–0.5 s。
- 停留 = 字数 ÷ 3–4 字/秒 + 1 s，最短 1.5 s；卡片类 3–5 s；角标可以全程。
- 入场 0.2–0.4 s、出场 0.15–0.3 s（组件自带，不用另加）。

## 密度
- 每 2–4 s 一次视觉变化，但同屏只放 1 个大组件（小角标除外），不要叠。
- 同一个组件相邻连用不超过 2 次；全片同一组件不超过总量的 1/3。
- 60 s 口播：大组件 6–10 个 + 关键词强调 + 推镜，足够。

## 避让
- 先看人脸框（set_clip_face / 抽帧），组件放在脸的另一侧；不压字幕带（画面 63–78% 高度）。
- 平台安全区（抖音真机实测，1080×1920）：顶部页签 y < 120；右侧头像点赞栏 x ≥ 880、y ≥ 630 一直到底，这一列不放字；
  左下昵称和文案 y ≥ 1680。所以画面上半段（y 120–630）整个宽度都能用，下半段右边要让出头像点赞栏。
- 横屏（16:9）：卡片类组件自动在居中的 3:4 区域里排版、不会被拉长；要放到人物一侧就用 set_packaging_params 改水平位移 x（动效的外层位移，约 ±0.25）。
  铺满整宽的快讯条 / 行情条 / 进度条 / 取景框照常铺满。

## 配色
- 题材色只换组件的 accent（plan_packaging 会自动填）。强调色本身有意义的组件保持默认：kb-rec-frame（REC 红）、kb-risk-bar（警示黄）、
  kb-chat-bubbles（微信绿）、kb-news-flash（快讯红）、kb-follow-pop（关注红）、kb-stamp（印章红）。
- 浅色卡片（kb-product-card / kb-word-card / kb-quote-card）上，浅黄、米白、纯白这类题材色和白底对比不够，保持默认。

## 工具
- 「anchor_quote」：给原话 → 时间线上的精确时间（跨剪切点会返回多段）。
- 「plan_packaging」：把「原话 + 角色 + 文案」交给它，按上表挑组件、算时间、错开重叠、避开人脸，返回可直接交给「batch_edit」的 ops（先 dryRun 给用户看）。
- 组件参数（文案、颜色）用「list_packaging」withParams=true 查，改用「set_packaging_params」。`
}

const BASELINE_REF: AgentSkillRef = {
  name: 'baseline',
  title: '通用基线：字幕、节奏推镜、动效时长、音频、封面、合规、平台脚本结构（所有题材共用）',
  body: GENRE_BASELINE
}

/** 每个题材各一份（ref 名 = 题材 id） */
const GENRE_REFS: AgentSkillRef[] = GENRE_PRESETS.map((preset) => ({
  name: preset.id,
  title: `${preset.name}：${preset.scope}`,
  body: GENRE_GUIDES[preset.id]
}))

export const GENRE_SKILL_REFS: AgentSkillRef[] = [PACKAGING_ROLES, BASELINE_REF, ...GENRE_REFS]

const GENRE_TABLE = GENRE_PRESETS.map((preset) => `| ${preset.id} | ${preset.name} | ${preset.scope} |`).join('\n')

export const GENRE_SKILL: Omit<AgentSkill, 'source'> = {
  id: 'skill-genre-packaging',
  slug: 'genre-packaging',
  name: '题材化包装',
  description:
    '按博主题材（美妆、vlog、财经、财经时政长视频、情感、科普、法律、穿搭、美食、健身、读书、职场、母婴、科技、房产、宠物、教育）给口播定配色、字体、字幕样式、包装组件、音效、节奏和合规角标。用户说「按美妆 / 财经…的风格包装」「做成 xx 博主那种」或会话选了题材时用它。',
  scenarios: ['题材', '风格包装', '美妆', 'vlog', '财经', '情感', '科普', '法律', '穿搭', '美食', '健身', '读书', '职场', '母婴', '科技', '房产', '宠物', '教育', '博主'],
  tools: [
    'load_skill',
    'get_transcript',
    'anchor_quote',
    'plan_packaging',
    'emphasize_keywords',
    'style_subtitles',
    'plan_punch_ins',
    'list_packaging',
    'batch_edit',
    'set_packaging_params',
    'add_sfx',
    'capture_preview'
  ],
  checkpoints: [
    '题材和整体方案（配色、组件清单、放在哪几句）先给用户确认',
    '合规角标（广告 / AI 标识）和片尾卡脚注（免责声明）跟着「设置 → AI 剪辑 → 角标与片尾」走，默认都不加；用户要了才加。免责声明不进正片'
  ],
  body: `# 题材化包装

## 目标
让这条口播一眼看上去就是「这个题材的博主做的」：配色、字体、字幕、组件、音效、节奏、合规全部对味，而且不喧宾夺主。

## 题材表（ref 名 = 第一列）
| ref | 题材 | 细分 |
|---|---|---|
${GENRE_TABLE}

另有两份通用引用：baseline（所有题材共用的字幕 / 节奏 / 音频 / 封面 / 合规基线）、packaging-roles（句子角色 → 组件对照表、时机、密度、避让、横屏、配色）。

## 步骤
1. **定题材**：会话里有 <genre_preset> 就用它；没有就从内容判断，给用户 1 个首选 + 1 个备选，确认后再做。
2. **取规格**：load_skill(name="genre-packaging", ref="<题材>")；第一次做这类活再取 packaging-roles。一次最多 3 份。
3. **读稿**：get_transcript 通读，给每句标角色（hook / data / list / contrast / conclusion / cta …，见 packaging-roles）。
4. **出方案卡**（确认节点）：首选方案 + 理由；列出「哪句 → 什么组件 → 什么音效」，6–10 个大组件就够；设置里开了合规角标才单列一项。
5. **落地**：
   - 包装：plan_packaging（items 传原话 + 角色 + 文案，genre 传题材）→ 检查返回的 ops → batch_edit；
   - 字幕：style_subtitles（传 genre 就按题材预设批量改 style / anim / 颜色 / 字体），重点词用 emphasize_keywords；
   - 推镜：plan_punch_ins（倍率按题材预设，情感类只慢推）；
   - 合规角标：**看「当前设置」**（默认关 = 不加）。开着才用 kb-compliance-badge，文案用预设 badgeTexts（广告 / 合作 / AI 生成 / 数据来源）；
     关着时商业合作 / AI 生成画面在汇报里提醒用户一句（发布时勾选平台声明，要画面标识就说一声）。
   - 免责声明**不挂在正片上**：设置里「片尾卡脚注」开着时收尾调 add_source_credits，片尾资料来源卡会按题材带上；关着（默认）就不带。
6. **自检**：capture_preview 抽 3–5 帧（开头、组件最密处、结尾）：配色对味、没挡脸、没进平台按钮区；设置里开了的标识 / 脚注在不在。

## 取舍
- 用户的创作者画像（<creator_profile>）和明确要求优先于题材默认值。
- 题材只是默认：同一个财经博主也可能走「深夜电台」情感风，按用户说的来。
- 组件库里没有的（色号卡、拍立得相框…）用 design_motion 现做，配色取预设。`,
  refs: GENRE_SKILL_REFS
}
