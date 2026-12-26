/**
 * 内置动效库：专业数据图表 + 各题材（口播 / 法律 / 学校 / 旅游 / Vlog / 学习 / 历史 / 财经时政 /
 * 科普 / 综艺 / 婚礼 / 拍摄 / 科技 / 新闻 / 生日 / 工作）的手写 Canvas 动效。
 *
 * 每个动效一个独立设计（不是同一模板换色），全部用 kit.ts 的 `motion()` 声明：
 * 参数走 ownParams，文案自己读（ownsText），时间按秒计、片段太短时等比压缩。
 * id 会存进工程（kb-motion:<id>），发布后不能改名。
 */
import { MOTION_ASSETS, type MotionAssetDef } from '../motion'
import { CHARTS_A } from './chartsA'
import { CHARTS_B } from './chartsB'
import { CHARTS_C } from './chartsC'
import { TALK } from './talk'
import { LAW } from './law'
import { JOURNAL_MOTIONS } from '../caseJournal'
import { SCHOOL } from './school'
import { TRAVEL } from './travel'
import { VLOG } from './vlog'
import { STUDY } from './study'
import { HISTORY } from './history'
import { FINANCE } from './finance'
import { SCIENCE } from './science'
import { VARIETY } from './variety'
import { WEDDING } from './wedding'
import { SHOOT } from './shoot'
import { TECH } from './tech'
import { NEWS } from './news'
import { BIRTHDAY } from './birthday'
import { WORK } from './work'
import { BG } from './bg'
import { BG_WG } from './wgBg'
import { LIGHT } from './light'
import { TITLE } from './title'
import { ARTICLE_PROMO } from './eb6Article'
import { CHICKEN_CHOIR } from './animalChoir'
import { SKY_STORIES } from './skyStories'
import { MATCH_CUT } from './matchCut'
import { CURSOR_FLEET } from './cursorFleet'
import { TUTORIAL_LAB_MOTIONS } from './tutorialLab'
import { CHAT_MOTIONS } from './chat'
import { LOWER } from './lower'
import { CHAPTER } from './chapter'
import { SOCIAL } from './social'
import { INFO } from './info'
import { CALLOUT } from './callout'
import { TEXT } from './text'
import { FILM_LETTERING } from './filmLettering'
import { PIC } from './pic'
import { DECOR } from './decor'
import { ACCENT } from './accent'
import { SPLIT_FX } from './split'
import { TEMPLATE } from './template'
import { SHIYI } from './shiyi'
import { EB1_MOTIONS } from './eb1'
import { EB1B_MOTIONS } from './eb1b'
import { TOPIC_GRAPHIC_MOTIONS } from '../topicGraphic'
import { KAWAII_MOTIONS } from '../kawaiiDeck'
import { LIVE_EDIT_MOTIONS } from '../fxLiveEdit'
import { ILLUSTRATED_ELEMENT_MOTIONS, ILLUSTRATED_KIT_MOTIONS } from '../illustratedDeckElements'
import { EDITORIAL_MOTIONS } from './editorial'
import { EB2_MOTIONS } from './eb2'
import { EB2B_MOTIONS } from './eb2b'
import { E19_MOTIONS } from './editor19'
import { EB7_MOTIONS } from './eb7'
import { EB7P_MOTIONS } from './eb7p'
import { EB7D_MOTIONS } from './eb7d'
import { EB7K_MOTIONS } from './eb7k'
import { EB7H_MOTIONS } from './eb7h'
import { EB7T_MOTIONS } from './eb7t'
import { EB6TUT_MOTIONS } from '../fxEb6Tutorial'
import { STORY_FX_MOTIONS, STORY_UI_MOTIONS } from '../fxEb7Story'
import { EB7O_MOTIONS } from './eb7o'
import { R3_MOTIONS } from './r3'
import { NOTE_MOTIONS } from './note'
import { CLEAN_STORY_MOTIONS } from './cleanStories'
import { FINANCE_MOTIONS } from './financeReels'
import { BOARD_MOTIONS } from './board'
import { WCARD_MOTIONS } from './wcard'
import { GLASS_MOTIONS } from './glass'
import { AI_DEPTH_MOTIONS } from './aiDepth'
import { AD_MOTIONS } from './aiDepthMore'
import { CRAFT } from './craft'
import { EVIDENCE } from './evidence'
import { REFVID } from './refvid'
import { VX_VLOG } from './vxVlog'
import { VX_VARIETY } from './vxVariety'
import { VX_TEMPLATE } from './vxTemplate'

export const MOTION_LIBRARY: MotionAssetDef[] = [
  ...CHARTS_A,
  ...CHARTS_B,
  ...CHARTS_C,
  // 口播包装（eb1.ts，eb1-）：自成一类「人物聚焦」，大多自带音效
  ...EB1_MOTIONS,
  ...EB1B_MOTIONS,
  // 口播排版文字和时间展示（eb2.ts，eb2-）：自成一类「人像排版」，大多自带音效
  ...EB2_MOTIONS,
  ...EDITORIAL_MOTIONS,
  ...ILLUSTRATED_ELEMENT_MOTIONS,
  ...ILLUSTRATED_KIT_MOTIONS,
  ...LIVE_EDIT_MOTIONS,
  ...KAWAII_MOTIONS,
  ...TOPIC_GRAPHIC_MOTIONS,
  ...EB2B_MOTIONS,
  // 三维动效 风格4「口播 MG」的 MG 零件（eb7.ts，eb7m-）：自成一类「三维动效 · 口播 MG」，画法和视频效果 fx-eb7m- 共用（fxEb7Mg.ts），都自带音效
  ...E19_MOTIONS,
  ...EB7_MOTIONS,
  // 三维动效 风格6「SaaS 网页动效」的零件（eb7p.ts，eb7p-）：自成一组「SaaS 网页动效」八类，画法和视频效果 fx-eb7p- 共用（fxEb7Saas*.ts），都自带音效
  ...EB7P_MOTIONS,
  // 三维动效 风格9「动效卡片」的零件（eb7d.ts，eb7d-）：自成一组「动效卡片」十类，画法和视频效果 fx-eb7d- 共用（fxEb7Mv*.ts），都自带音效
  ...EB7D_MOTIONS,
  // 三维动效 风格8「发布会大字」的零件（eb7k.ts，eb7k-）：自成一组「发布会大字」三类，画法和视频效果 fx-eb7k- 共用（fxEb7Key*.ts），都自带音效
  ...EB7K_MOTIONS,
  // 三维动效 风格16「青柠手绘」的零件（eb7h.ts，eb7h-）：自成一组「青柠手绘」三类，画法和视频效果 fx-eb7h- 共用（fxEb7Hand*.ts），都自带音效
  ...EB7H_MOTIONS,
  // 三维动效 风格18「3D 科技金融卡」的卡片（eb7t.ts，eb7t-）：自成一组「3D 科技金融卡」十一类，画法和视频效果 fx-eb7t- 共用（fxEb7Tf*.ts），都自带音效
  ...EB7T_MOTIONS,
  // 宣传展示 风格47「软件教程」：录屏上面的画框与光标、整屏卡片（fxEb6Tutorial.ts，eb6t-）
  ...EB6TUT_MOTIONS,
  ...TUTORIAL_LAB_MOTIONS,
  ...ARTICLE_PROMO,
  CHICKEN_CHOIR,
  ...SKY_STORIES,
  // 三维动效 风格17「火柴人故事」：天气与氛围、字卡与角标（fxEb7Story.ts，eb7s-）
  ...STORY_FX_MOTIONS,
  ...STORY_UI_MOTIONS,
  // 三维动效 风格10 / 11「十万个不小心 · 二维 MG」的整集动效（eb7o.ts，eb7o-）：编排 JSON 驱动，自成一组「十万个不小心」
  ...EB7O_MOTIONS,
  // 简约演示 风格3「双色海报」的零件（r3.ts，r3-）：字幕动画 / 并列词 / 文字入场 / 素材入场 / MG 动画五类各 50 种，画法和整片效果 fx-er1-s3 共用（fxR3*.ts）
  ...R3_MOTIONS,
  // 律动图文 风格2「便利签」的零件（note.ts，er2n-）：纸面背景 34 种、标题页 / 关键词 / 笔记 / 流程 / 数据 / 素材 / 手绘装饰 / 字幕 / MG 演示各 10–22 种，画法和整片效果 fx-er2-s2 共用（fxNote*.ts）
  ...CLEAN_STORY_MOTIONS,
  ...BOARD_MOTIONS,
  ...FINANCE_MOTIONS,
  // 律动图文 风格5「白卡讲解」的零件（wcard.ts，er2-wcard-）：白卡 / 清单 / 人名条 / 标签条 / 纸面背景，画法和整片效果 fx-er2-s5 共用（fxWcard*.ts）
  ...WCARD_MOTIONS,
  ...GLASS_MOTIONS,
  ...AI_DEPTH_MOTIONS,
  ...AD_MOTIONS,
  ...NOTE_MOTIONS,
  // 口播包装·参考成片（shiyi.ts，sy-）：奶黄关键词大字 / 逐字砸落 / 手写词 / 横幅 / 便利贴 / 软件图标 / 纸团转场……排在「口播」分类最前面
  ...SHIYI,
  ...TALK,
  ...LAW,
  ...JOURNAL_MOTIONS,
  ...SCHOOL,
  ...TRAVEL,
  // Vlog 第二批（vxVlog.ts，vx-vlog-：「排版-开发2」贴纸图里的片头字 / 取景框 / 打招呼 / 旅行路线 / 生活图标 / 相框 / 片尾），排在 Vlog 最前面
  ...VX_VLOG,
  ...VLOG,
  ...STUDY,
  ...HISTORY,
  ...FINANCE,
  ...SCIENCE,
  // 综艺第二批（vxVariety.ts，vx-show-：综艺现场标题 / 花字 / 转场字擦屏 / VS 分组 / 道具），排在综艺最前面
  ...VX_VARIETY,
  ...VARIETY,
  ...WEDDING,
  ...SHOOT,
  ...TECH,
  ...NEWS,
  ...BIRTHDAY,
  ...WORK,
  // 参考片包装（refvid.ts，rv-）：18 条参考片逐帧拆出来的包装元件，出现时机写在各自的 note 里
  ...REFVID,
  // ── 元件（按「这个元件是什么」归类）──
  // 口播包装卡片词汇（kc-：词槽轮换 / 首词占满 / 标题降格 / 数字重音 / 双箭头 / 多选一 / 多源汇聚）
  // 排在元件最前：面板按库顺序列，放在后面会沉到「标题 / 信息卡 / 提示角标 / 文字」各分类的最底下
  ...CRAFT,
  // 证据感包装（kc-：三层证据卡 / 红笔标注 / 黄字日期条 / 中英引语条 / 逐个点亮 / 术语白字注）
  ...EVIDENCE,
  // 同词快切片头（matchCut/）：一个词叠在同一个位置、代码画的书页 / 网页 / 聊天越切越快，整屏片头，排在标题分类最前面
  CURSOR_FLEET,
  ...MATCH_CUT,
  ...TITLE,
  ...LOWER,
  ...CHAPTER,
  // 微信聊天剪辑（chat/）：整段字幕 + 插入的图片 / 视频做成一屏聊天，排在社交分类最前面
  ...CHAT_MOTIONS,
  ...SOCIAL,
  ...INFO,
  ...CALLOUT,
  ...TEXT,
  FILM_LETTERING,
  ...PIC,
  ...DECOR,
  ...ACCENT,
  ...SPLIT_FX,
  // 排版第二批（vxTemplate.ts，vx-tpl-：「16款短视频与Vlog模板」/ pastel 社媒模板里的问答 / 进度条 / 优缺点 / 时间轴 / 清单 / 播放器 / 聊天…），排在排版最前面
  ...VX_TEMPLATE,
  ...TEMPLATE,
  // 网感背景（和视频效果「网感」同一套花纹）排在背景分类最前面
  ...BG_WG,
  ...BG,
  ...LIGHT
]

let installed = false

/** 把内置动效库装进 MOTION_ASSETS（index.ts 在模块加载时调一次；重复调用无副作用） */
export function installMotionLibrary(): void {
  if (installed) return
  installed = true
  const ids = new Set(MOTION_ASSETS.map((item) => item.id))
  for (const def of MOTION_LIBRARY) {
    if (ids.has(def.id)) continue
    ids.add(def.id)
    MOTION_ASSETS.push(def)
  }
}
