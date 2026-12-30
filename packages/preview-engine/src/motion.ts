import { MATCH_CUT_ID, hasArticleLayers } from './motionLib/matchCut/schedule'
import type { ObjectState } from './objectLayers'
import { withPaintObjects, inspectingObjects } from './paintObjects'
import { beginPhotoPass } from './motionImages'
import {
  mergeMotionParams,
  motionFade,
  motionProgress,
  numParam,
  strParam,
  type MotionParamDef,
  type MotionValues
} from './motionParams'
import { previewLog } from './previewLog'
import type { MotionSoundCue } from './motionSound'

/**
 * 动效（motion）的基础设施：类型、分类、注册表、绘制管线。
 *
 * ## 内置动效
 *
 * 2026-09-26 旧的 488 个内置动效（图表 / 标题 / 字幕条 / 章节 / 互动 / 信息卡 / 提示角标 / 文字 /
 * 图文 / 背景 / 光效 / 装饰 / 强调）连同只为它们服务的画法文件
 * （chartMotion / chartPack / chartPro / chartKit / talkCards* / layouts* / backgrounds / motionKit）
 * 已经全部删除，旧实现保存在分支 `backup/v1.6-2026-09-26`。
 *
 * 现在的内置动效是重新手写的 `motionLib/`（专业数据图表 + 15 类题材 + 12 类元件，每类至少 30 个独立设计），
 * 加载时由 `installMotionLibrary()` 装进 `MOTION_ASSETS`；没有内容的分类在分类栏里会自动隐藏。
 * 「动效设计」里自制的动效走 `custom` 分类。新的内置动效参数用 `ownParams` 声明。
 */

export const MOTION_PATH_PREFIX = 'kb-motion:'

/**
 * 资产分类。
 *
 * 分类描述「这个元件是什么、放在画面哪里」，不描述它的用途大类。
 * 内置动效清空后这些分类仍然保留：面板左侧的分类栏按它排，重新开发的动效也按它归类。
 */
export type MotionCategory =
  | 'chart'
  // ── 题材（内置动效库 motionLib/：按「用在什么内容里」归类，每类几十个独立设计）──
  /** 口播包装（motionLib/eb1.ts，eb1-：柔光关键词 / 黑底竖排字 / 角落小字 / 内心OS / 人物名条 / 故事标题 / 进度条…，大多自带音效） */
  | 'eb1'
  /** 口播排版文字和时间展示（motionLib/eb2.ts，eb2-：主副标题 / 斜切姓名条 / 卡牌关键词 / 清单 / 巨大数字 / 竖排书法 / 刻度盘 / 滚码 / 翻页钟…，大多自带音效） */
  | 'eb2'
  /** 三维动效 风格4「口播 MG」的 MG 零件（motionLib/eb7.ts，eb7m-，画法在 fxEb7Mg.ts，视频效果 fx-eb7m- 同一份）：演播室背景 / 大标题 / 手工时间线 / 环形数字 / AI 芯片 / 工作流 / 对比条 / 趋势线 / 清单 / 关键词 / 结尾提问 */
  | 'e19'
  | 'eb7'
  /** 三维动效 风格6「SaaS 网页动效」的零件（motionLib/eb7p.ts，eb7p-，画法在 fxEb7Saas*.ts，视频效果 fx-eb7p- 同一份）：八类一百多款 */
  /** 三维动效 风格6 的三维 MG 模板（fxEb7SaasMg.ts，eb7p-mg-）：放上时间线时离屏渲染成视频 */
  | 'saas-3d'
  | 'saas-text'
  | 'saas-ui'
  | 'saas-data'
  | 'saas-flow'
  | 'saas-card'
  | 'saas-device'
  | 'saas-bg'
  | 'saas-fx'
  /** 三维动效 风格9「动效卡片」的零件（motionLib/eb7d.ts，eb7d-，画法在 fxEb7Mv*.ts，视频效果 fx-eb7d- 同一份）：十类，叠在真人口播上 */
  | 'mv-social'
  | 'mv-creator'
  | 'mv-ai'
  | 'mv-dev'
  | 'mv-productivity'
  | 'mv-business'
  | 'mv-data'
  | 'mv-paper'
  | 'mv-system'
  | 'mv-explain'
  /** 三维动效 风格8「发布会大字」的零件（motionLib/eb7k.ts，eb7k-，画法在 fxEb7Key*.ts，视频效果 fx-eb7k- 同一份）：大字文字 / MG 演示 / 背景与转场 */
  | 'key-text'
  | 'key-demo'
  | 'key-pack'
  /** 三维动效 风格16「青柠手绘」的零件（motionLib/eb7h.ts，eb7h-，画法在 fxEb7Hand*.ts，视频效果 fx-eb7h- 同一份）：大字文字 / MG 演示 / 背景与转场 */
  | 'hand-text'
  | 'hand-demo'
  | 'hand-pack'
  /** 三维动效 风格18「3D 科技金融卡」的卡片（motionLib/eb7t.ts，eb7t-，画法在 fxEb7Tf*.ts，视频效果 fx-eb7t- 同一份，带版式）：科技五类、金融五类、片头章节结尾 */
  | 'tf-chip'
  | 'tf-mem'
  | 'tf-pc'
  | 'tf-ai'
  | 'tf-org'
  | 'tf-cap'
  | 'tf-report'
  | 'tf-flow'
  | 'tf-share'
  | 'tf-macro'
  | 'tf-common'
  /** 宣传展示 风格47「软件教程」的叠层和卡片（fxEb6Tutorial.ts，eb6t-）：录屏的画框、光标、波纹、按键、整屏卡片 */
  | 'tutorial'
  /** 三维动效 风格17「火柴人故事」：叠在插画上的天气与氛围、字卡与角标（fxEb7Story.ts，eb7s-） */
  | 'story-fx'
  | 'story-ui'
  /** 三维动效 风格10 / 11「十万个不小心 · 二维 MG」的整集动效（motionLib/eb7o.ts，eb7o-，画法在 fxEb7Oops2d*.ts）：编排 JSON 驱动的一整集 */
  | 'oops-2d'
  /** 简约演示 风格3「双色海报」的零件（motionLib/r3.ts，r3-，画法在 fxR3*.ts）：字幕动画 / 并列词 / 文字入场 / 素材入场 / MG 动画，各 50 种 */
  | 'r3sub'
  | 'r3list'
  | 'r3text'
  | 'r3mat'
  | 'r3mg'
  /** 律动图文 风格2「便利签」的零件（motionLib/note.ts，er2n-，画法在 fxNote*.ts）：纸面背景 / 标题页 / 关键词 / 笔记 / 流程 / 数据 / MG 演示 / 软件录屏 / 素材 / 手绘装饰 / 字幕 / 句子版式 */
  | 'notebg'
  | 'notetitle'
  | 'notekw'
  | 'notenote'
  | 'noteflow'
  | 'notedata'
  | 'notemat'
  | 'notedoodle'
  | 'notesub'
  | 'notemg'
  | 'boardbg'
  | 'finmarket' | 'finportfolio' | 'finbusiness' | 'finrisk'
  | 'boardtitle'
  | 'boardcard'
  | 'boarddata'
  | 'boarddemo'
  /** 律动图文 风格5「白卡讲解」（motionLib/wcard.ts：白卡 / 清单 / 人名条 / 标签条 / 纸面背景） */
  | 'wcardopen' | 'wcardpoint' | 'wcardlist' | 'wcardvs' | 'wcarddata' | 'wcardproof' | 'wcardend'
  | 'wcardtag'
  | 'wcardbg'
  | 'glasscard' | 'glassstack' | 'glasswire' | 'glasstools' | 'glassmg'
  | 'aidepth'
  /** 简约演示 风格 9「蓝阶实验室」新一批（motionLib/aiDepthMore.ts） */
  | 'adtitle' | 'adlayer' | 'adcompare' | 'adflow' | 'addata' | 'addiagram'
  | 'cleanmg'
  | 'cleancard'
  | 'noteanim'
  | 'law-diagram'
  | 'noterec'
  | 'talk'
  | 'law'
  | 'school'
  | 'travel'
  | 'vlog'
  | 'study'
  | 'history'
  /** 财经 / 时政深度解说（motionLib/finance.ts：分层生态图 / 章节轴 / 流向球 / 术语卡 / 原文高亮…） */
  | 'finance'
  | 'science'
  | 'variety'
  | 'wedding'
  | 'shoot'
  | 'tech'
  | 'news'
  | 'birthday'
  | 'work'
  /** 参考片包装（motionLib/refvid.ts，rv-：18 条参考片拆出来的叙事小字 / day 卡 / 日期标签 / 名条 / 规格卡 / AD 角标 / 史料卡 / 手写批注 / sting…） */
  | 'refvid'
  // ── 元件（按「这个元件是什么」归类，kb- 包装组件用这一套）──
  | 'title'
  | 'lower'
  | 'chapter'
  | 'social'
  | 'info'
  | 'callout'
  | 'text'
  | 'pic'
  | 'bg'
  | 'light'
  | 'decor'
  | 'accent'
  /** 分屏叠加层（motionLib/split.ts：分屏缝线 / 霓虹边框 / 平台界面 / 胶片遮幅…） */
  | 'split'
  /** 排版元件（motionLib/template.ts：视频效果「排版」里的标题 / 名片 / 清单 / 结语…拆成单独的全屏动效，画法同 layoutPb/els*） */
  | 'template'
  /** 「手绘动画」窗口里逐帧画出来的动画（见 animDoc.ts / animRegistry.ts），单独一张注册表 */
  | 'anim'
  /** 用户/AI 在动效设计窗口里做出来的，见 motionDoc.ts。内置资产不会用这一类。 */
  | 'custom'

export type FaceMask = {
  x: number
  y: number
  r: number
}

export const DEFAULT_FACE_MASK: FaceMask = { x: 0.5, y: 0.4, r: 0.27 }

export type MotionAssetDef = {
  id: string
  name: string
  category: MotionCategory
  durationFrames: number
  keepFace?: boolean
  /** Draw under the talking-head video (opaque backdrop plates). */
  behind?: boolean
  /** No base fill — grade / grain / light sitting on the picture. */
  transparent?: boolean
  /**
   * 资产自己按槽位读文案，不要再走 fillText 拦截替换。
   *
   * 拦截层是「按绘制顺序把用户文案顶上去」；只要文案要参与计算（打字机切片）
   * 或者槽位里有纯数字，拦截的槽位序号就和资产的实际意图对不上 —— 越替换越错。
   */
  ownsText?: boolean
  /** When false, the plate is cached and not redrawn every frame. */
  animated?: boolean
  /** How many custom picture slots this layout exposes. */
  images?: number
  /**
   * 自己声明的参数清单。
   *
   * 有这个字段时 `motionControls()` 直接用它（外层再拼上位置 / 缩放 / 强度 / 速度）；
   * 没有时按分类给一套通用控件（见 `motionParams.ts` 的 `uniqueFor`）。
   */
  ownParams?: MotionParamDef[]
  /** 面板上的说明文字（tooltip）。 */
  note?: string
  /** 自带的声音（MotionDoc.sounds）：放上时间线时由桌面端合成、挂到片段上（clip.sound） */
  sounds?: MotionSoundCue[]
  /** 画法里直接引用的本地图片（自制文档 image 图层的 src）：引擎提前解码，导出第一帧就有图 */
  imagePaths?: string[]
  /**
   * 这一帧要画的工程素材画面（聊天里的视频 / 图片消息这类）：哪个素材的哪一秒。
   * 只报画面里看得见的那几条。引擎和图层一起取帧（新解码器 / `<video>` 兜底 / 静帧），
   * 导出的准备遍会等它们到位；合成前按 key 挂进 livePictures，draw 里用 `motionPicture(key)` 取。
   * p / w / h 和 draw 收到的一样，params 已经合并过默认值、带着 `__clipSec`。
   */
  media?: (p: number, w: number, h: number, params: MotionValues) => MotionMediaRequest[]
  draw: (ctx: CanvasRenderingContext2D, p: number, w: number, h: number, params?: MotionValues) => void
}

/** 动效要引擎替它解的一块素材画面（见 MotionAssetDef.media） */
export type MotionMediaRequest = {
  /** draw 里 `motionPicture(key)` 取画面用的键 */
  key: string
  /** 工程素材 id（视频 / 图片） */
  assetId: string
  /** 素材里的秒（图片不看） */
  sec: number
  /** true = 这一路一直停在同一帧（还没开播的封面 / 播完的最后一帧）：`<video>` 兜底时按住不播 */
  hold?: boolean
}

function clamp01(p: number): number {
  return Math.min(1, Math.max(0, p))
}

function side(w: number, h: number): number {
  return Math.min(w, h)
}

function tall(w: number, h: number): boolean {
  return h > w * 1.08
}

/** 人脸框（归一化）→ 画幅像素坐标。竖屏里脸不会低于画面 38% 高度。 */
export function resolveFace(w: number, h: number, mask: FaceMask = DEFAULT_FACE_MASK): {
  cx: number
  cy: number
  r: number
} {
  const s = side(w, h)
  return {
    cx: mask.x * w,
    cy: (tall(w, h) ? Math.min(mask.y, 0.38) : mask.y) * h,
    r: mask.r * s
  }
}

/**
 * 内置动效表。源码里是空数组，加载时 `motionLib/` 的 `installMotionLibrary()` 往里装（见文件头）。
 *
 * 加进这里的动效：面板、注册表查重、`motionAssetById`、引擎绘制都会自动认它。
 */
export const MOTION_ASSETS: MotionAssetDef[] = []

/**
 * 标签顺序按使用频率排，不按字母。
 *
 * group 是分类栏里的小标题：数据图表 / 题材 / 元件三组。分类栏只显示有内容的分类
 * （「全部」「自定义」除外），所以这里多列几类不会在面板上留下空格子。
 */
export const MOTION_CATEGORIES: { id: MotionCategory | 'all'; label: string; group?: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'chart', label: '数据图表', group: '数据' },
  { id: 'eb1', label: '人物聚焦', group: '题材' },
  { id: 'eb2', label: '人像排版', group: '题材' },
  { id: 'e19', label: '人物叙事 · 高级口播2 MG', group: '题材' },
  { id: 'eb7', label: '三维动效 · 口播 MG', group: '题材' },
  { id: 'saas-3d', label: '3D 产品镜头', group: 'SaaS 网页动效' },
  { id: 'saas-text', label: '文字标题', group: 'SaaS 网页动效' },
  { id: 'saas-ui', label: '界面组件', group: 'SaaS 网页动效' },
  { id: 'saas-data', label: '数据图表', group: 'SaaS 网页动效' },
  { id: 'saas-flow', label: '流程与 AI', group: 'SaaS 网页动效' },
  { id: 'saas-card', label: '卡片版块', group: 'SaaS 网页动效' },
  { id: 'saas-device', label: '设备展示', group: 'SaaS 网页动效' },
  { id: 'saas-bg', label: '背景', group: 'SaaS 网页动效' },
  { id: 'saas-fx', label: '转场与点缀', group: 'SaaS 网页动效' },
  { id: 'mv-social', label: '社交互动', group: '动效卡片' },
  { id: 'mv-creator', label: '创作者', group: '动效卡片' },
  { id: 'mv-ai', label: 'AI 智能体', group: '动效卡片' },
  { id: 'mv-dev', label: '开发者', group: '动效卡片' },
  { id: 'mv-productivity', label: '效率办公', group: '动效卡片' },
  { id: 'mv-business', label: '商业交易', group: '动效卡片' },
  { id: 'mv-data', label: '数据图表', group: '动效卡片' },
  { id: 'mv-paper', label: '纸张实物', group: '动效卡片' },
  { id: 'mv-system', label: '系统界面', group: '动效卡片' },
  { id: 'mv-explain', label: '讲解拆解', group: '动效卡片' },
  { id: 'key-text', label: '大字文字', group: '发布会大字' },
  { id: 'key-demo', label: 'MG 演示', group: '发布会大字' },
  { id: 'key-pack', label: '背景与转场', group: '发布会大字' },
  { id: 'hand-text', label: '大字文字', group: '青柠手绘' },
  { id: 'hand-demo', label: 'MG 演示', group: '青柠手绘' },
  { id: 'hand-pack', label: '背景与转场', group: '青柠手绘' },
  { id: 'tf-chip', label: '芯片与算力', group: '3D 科技金融卡' },
  { id: 'tf-mem', label: '内存与存储', group: '3D 科技金融卡' },
  { id: 'tf-pc', label: '电脑与硬件', group: '3D 科技金融卡' },
  { id: 'tf-ai', label: 'AI 与模型', group: '3D 科技金融卡' },
  { id: 'tf-org', label: '公司与人物', group: '3D 科技金融卡' },
  { id: 'tf-cap', label: '市值与股价', group: '3D 科技金融卡' },
  { id: 'tf-report', label: '财报与营收', group: '3D 科技金融卡' },
  { id: 'tf-flow', label: '资金与投资', group: '3D 科技金融卡' },
  { id: 'tf-share', label: '份额与竞争', group: '3D 科技金融卡' },
  { id: 'tf-macro', label: '时间与宏观', group: '3D 科技金融卡' },
  { id: 'tf-common', label: '片头 · 章节 · 结尾', group: '3D 科技金融卡' },
  { id: 'tutorial', label: '软件教程', group: '题材' },
  { id: 'story-fx', label: '天气与氛围', group: '火柴人故事' },
  { id: 'story-ui', label: '字卡与角标', group: '火柴人故事' },
  { id: 'oops-2d', label: '二维 MG 整集', group: '十万个不小心' },
  { id: 'r3sub', label: '字幕动画', group: '双色海报' },
  { id: 'r3list', label: '并列词', group: '双色海报' },
  { id: 'r3text', label: '文字入场', group: '双色海报' },
  { id: 'r3mat', label: '素材入场', group: '双色海报' },
  { id: 'r3mg', label: 'MG 动画', group: '双色海报' },
  { id: 'notebg', label: '纸面背景', group: '便利签' },
  { id: 'notetitle', label: '标题页', group: '便利签' },
  { id: 'notekw', label: '关键词', group: '便利签' },
  { id: 'notenote', label: '笔记', group: '便利签' },
  { id: 'noteflow', label: '流程', group: '便利签' },
  { id: 'notedata', label: '数据', group: '便利签' },
  { id: 'notemat', label: '素材', group: '便利签' },
  { id: 'notedoodle', label: '手绘装饰', group: '便利签' },
  { id: 'notesub', label: '字幕', group: '便利签' },
  { id: 'boardbg', label: '背景', group: '讲解板' },
  { id: 'finmarket', label: '行情走势', group: '财经 Reels 3D' },
  { id: 'finportfolio', label: '资产组合', group: '财经 Reels 3D' },
  { id: 'finbusiness', label: '企业经营', group: '财经 Reels 3D' },
  { id: 'finrisk', label: '风险与估值', group: '财经 Reels 3D' },
  { id: 'boardtitle', label: '标题与标签', group: '讲解板' },
  { id: 'boardcard', label: '信息卡', group: '讲解板' },
  { id: 'boarddata', label: '数据与图表', group: '讲解板' },
  { id: 'boarddemo', label: '演示与流程', group: '讲解板' },
  { id: 'adtitle', label: '立体标题卡', group: '蓝阶实验室' },
  { id: 'adlayer', label: '层叠结构', group: '蓝阶实验室' },
  { id: 'adcompare', label: '倾斜对照', group: '蓝阶实验室' },
  { id: 'adflow', label: '依赖接力', group: '蓝阶实验室' },
  { id: 'addata', label: '立体数据', group: '蓝阶实验室' },
  { id: 'addiagram', label: '技术图解', group: '蓝阶实验室' },
  { id: 'aidepth', label: '经典五层卡', group: '蓝阶实验室' },
  { id: 'glasscard', label: '玻璃卡片', group: '雾面玻璃' },
  { id: 'glassstack', label: '玻璃叠卡', group: '雾面玻璃' },
  { id: 'glasswire', label: '线框入场', group: '雾面玻璃' },
  { id: 'glassmg', label: 'MG 讲解', group: '雾面玻璃' },
  { id: 'glasstools', label: '工具矩阵', group: '雾面玻璃' },
  { id: 'wcardopen', label: '开场', group: '白卡讲解' },
  { id: 'wcardpoint', label: '观点', group: '白卡讲解' },
  { id: 'wcardlist', label: '清单', group: '白卡讲解' },
  { id: 'wcardvs', label: '对比', group: '白卡讲解' },
  { id: 'wcarddata', label: '数据', group: '白卡讲解' },
  { id: 'wcardproof', label: '证据', group: '白卡讲解' },
  { id: 'wcardend', label: '人物与结尾', group: '白卡讲解' },
  { id: 'wcardtag', label: '人名条与标签', group: '白卡讲解' },
  { id: 'wcardbg', label: '纸面背景', group: '白卡讲解' },
  { id: 'cleanmg', label: 'MG 演示', group: '规整律动' },
  { id: 'cleancard', label: '信息卡片', group: '规整律动' },
  { id: 'noteanim', label: 'MG 演示', group: '便利签' },
  { id: 'noterec', label: '软件录屏', group: '便利签' },
  { id: 'notemg', label: '句子版式', group: '便利签' },
  { id: 'talk', label: '口播', group: '题材' },
  { id: 'law', label: '法律', group: '题材' },
  { id: 'law-diagram', label: 'MG 演示', group: '法律案件解读' },
  { id: 'school', label: '学校', group: '题材' },
  { id: 'travel', label: '旅游', group: '题材' },
  { id: 'vlog', label: 'Vlog', group: '题材' },
  { id: 'study', label: '学习', group: '题材' },
  { id: 'history', label: '历史', group: '题材' },
  { id: 'finance', label: '财经时政', group: '题材' },
  { id: 'science', label: '科普', group: '题材' },
  { id: 'variety', label: '综艺', group: '题材' },
  { id: 'wedding', label: '婚礼', group: '题材' },
  { id: 'shoot', label: '拍摄', group: '题材' },
  { id: 'tech', label: '科技', group: '题材' },
  { id: 'news', label: '新闻', group: '题材' },
  { id: 'birthday', label: '生日', group: '题材' },
  { id: 'work', label: '工作', group: '题材' },
  { id: 'refvid', label: '参考片包装', group: '题材' },
  { id: 'title', label: '标题', group: '元件' },
  { id: 'lower', label: '字幕条', group: '元件' },
  { id: 'chapter', label: '章节', group: '元件' },
  { id: 'social', label: '互动', group: '元件' },
  { id: 'info', label: '信息卡', group: '元件' },
  { id: 'callout', label: '提示角标', group: '元件' },
  { id: 'text', label: '文字', group: '元件' },
  { id: 'pic', label: '图文', group: '元件' },
  { id: 'bg', label: '背景', group: '元件' },
  { id: 'light', label: '光效', group: '元件' },
  { id: 'decor', label: '装饰', group: '元件' },
  { id: 'accent', label: '强调', group: '元件' },
  { id: 'split', label: '分屏', group: '元件' },
  { id: 'template', label: '排版', group: '元件' },
  // 放在最后：自定义 / 手绘动画是「自己做的」，不该和内置分类混在一起抢注意力
  { id: 'anim', label: '手绘动画' },
  { id: 'custom', label: '自定义' }
]

/**
 * 自定义动效注册表（运行时可增删）。
 *
 * 内置资产是编译期固定的 `const` 数组，这里是并行的第二张表：
 * 自定义的随时可以加载 / 卸载 / 替换，不需要重新打包。
 *
 * 值存成已经包好的 `MotionAssetDef`（`draw` 内部转发给 `paintMotionDoc`），
 * 于是下游全部代码 —— 面板网格、缩略图、引擎绘制、关键帧 —— 完全不用知道它是自定义的。
 */
const customMotion = new Map<string, MotionAssetDef>()

/** 注册（或替换）一个自定义动效。id 与内置资产冲突时拒绝，避免遮蔽内置。 */
export function registerCustomMotion(def: MotionAssetDef): { ok: boolean; message: string } {
  if (MOTION_ASSETS.some((item) => item.id === def.id)) {
    return { ok: false, message: `id「${def.id}」和内置动效冲突，换一个` }
  }
  customMotion.set(def.id, def)
  return { ok: true, message: `已注册自定义动效「${def.name}」` }
}

export function unregisterCustomMotion(id: string): boolean {
  return customMotion.delete(id)
}

/** 当前已注册的自定义动效（面板的「自定义」分类用它）。 */
export function customMotionAssets(): MotionAssetDef[] {
  return [...customMotion.values()]
}

/** 一次性替换全部自定义动效（启动时从磁盘加载完调一次）。 */
export function setCustomMotionAssets(defs: MotionAssetDef[]): void {
  customMotion.clear()
  for (const def of defs) {
    if (MOTION_ASSETS.some((item) => item.id === def.id)) continue
    customMotion.set(def.id, def)
  }
}

/**
 * 手绘动画注册表（第三张表）。
 *
 * 和自定义动效分开：`setCustomMotionAssets` 每次换工程都会整表替换自定义动效，
 * 手绘动画由 animRegistry 自己整批替换，两边互不误删。
 */
const animMotion = new Map<string, MotionAssetDef>()

export function registerAnimMotion(def: MotionAssetDef): { ok: boolean; message: string } {
  if (MOTION_ASSETS.some((item) => item.id === def.id) || customMotion.has(def.id)) {
    return { ok: false, message: `id「${def.id}」和已有动效冲突，换一个` }
  }
  animMotion.set(def.id, def)
  return { ok: true, message: `已注册手绘动画「${def.name}」` }
}

export function unregisterAnimMotion(id: string): boolean {
  return animMotion.delete(id)
}

export function setAnimMotionAssets(defs: MotionAssetDef[]): void {
  animMotion.clear()
  for (const def of defs) {
    if (MOTION_ASSETS.some((item) => item.id === def.id) || customMotion.has(def.id)) continue
    animMotion.set(def.id, def)
  }
}

// Project-only scenes stay alive with their assets (including undo/redo snapshots).
const gsByAsset = new WeakMap<object, MotionAssetDef>()
const gsById = new Map<string, WeakRef<MotionAssetDef>>()
export function attachGsMotion(asset: object, id: string, build: () => MotionAssetDef): void {
  if (gsByAsset.has(asset)) return
  const def = build()
  gsByAsset.set(asset, def)
  if (gsById.size >= 1024 && gsById.size % 128 === 0) {
    for (const [key, ref] of gsById) if (!ref.deref()) gsById.delete(key)
  }
  gsById.set(id, new WeakRef(def))
}

export function motionAssetById(id: string): MotionAssetDef | undefined {
  const scene = gsById.get(id)?.deref()
  if (scene) return scene
  // 内置优先：注册时已经挡了同名，这里再按同一顺序查，语义一致
  return MOTION_ASSETS.find((item) => item.id === id) ?? customMotion.get(id) ?? animMotion.get(id)
}

/** 内置 + 自定义 + 手绘动画的完整清单。面板遍历用这个，不要直接用 `MOTION_ASSETS`。 */
export function allMotionAssets(): MotionAssetDef[] {
  return customMotion.size || animMotion.size ? [...MOTION_ASSETS, ...customMotion.values(), ...animMotion.values()] : MOTION_ASSETS
}

export function motionIdFromPath(path: string): string | null {
  return path.startsWith(MOTION_PATH_PREFIX) ? path.slice(MOTION_PATH_PREFIX.length) : null
}

export function motionPath(id: string): string {
  return `${MOTION_PATH_PREFIX}${id}`
}

const plateCache = new Map<string, HTMLCanvasElement>()
const sheetPool = new Map<string, HTMLCanvasElement>()

function cacheKey(id: string, width: number, height: number): string {
  return `${id}:${Math.round(width)}:${Math.round(height)}`
}

function reset2d(ctx: CanvasRenderingContext2D): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  ctx.shadowBlur = 0
  ctx.shadowColor = 'rgba(0,0,0,0)'
  ctx.beginPath()
}

/**
 * 静态板的缓存。
 *
 * 注意缓存键只有 `id + 宽 + 高`，**不含参数** —— 所以只有「画法完全不读参数」的资产
 * 才能标 `animated: false`（主色 / 着色 / 亮度由外层 gradeSheet 在缓存之后叠加，不受影响）。
 * 给这类资产加任何「进绘制」的参数，必须同时把参数并进缓存键，否则改了参数不重绘。
 */
function cachedPlate(id: string, width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const key = cacheKey(id, width, height)
  const hit = plateCache.get(key)
  if (hit) return hit
  const sheet = document.createElement('canvas')
  sheet.width = Math.max(1, Math.round(width))
  sheet.height = Math.max(1, Math.round(height))
  const sheetCtx = sheet.getContext('2d')
  if (sheetCtx) paint(sheetCtx)
  if (plateCache.size > 56) {
    const oldest = plateCache.keys().next().value
    if (oldest) plateCache.delete(oldest)
  }
  plateCache.set(key, sheet)
  return sheet
}

function acquireSheet(width: number, height: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const key = `${w}x${h}`
  let sheet = sheetPool.get(key)
  if (!sheet) {
    sheet = document.createElement('canvas')
    sheet.width = w
    sheet.height = h
    if (sheetPool.size > 8) {
      const oldest = sheetPool.keys().next().value
      if (oldest) sheetPool.delete(oldest)
    }
    sheetPool.set(key, sheet)
  }
  const ctx = sheet.getContext('2d')
  if (!ctx) return null
  reset2d(ctx)
  ctx.clearRect(0, 0, w, h)
  return ctx
}

/**
 * 文案槽位键。拦截层最多认 5 个槽位（text … text5）。
 *
 * 少写一个的后果不是「那个槽位没反应」这么轻：`TEXT_SLOTS[i] ?? 'text'` 会回退到第一个键，
 * 于是第 5 处文案跟着第 1 个槽位一起变。
 */
const TEXT_SLOTS = ['text', 'text2', 'text3', 'text4', 'text5'] as const

function hasTextOverride(values: MotionValues): boolean {
  return TEXT_SLOTS.some((key) => strParam(values, key).trim().length > 0)
}

function isCopy(text: string): boolean {
  const t = text.trim()
  if (t.length < 2) return false
  if (/^[\d%.\s:+\-/]+$/.test(t)) return false
  if (/^[★♥↑↓✕✓✗·•─「」]+$/.test(t)) return false
  return true
}

function applyTextSlot(values: MotionValues, source: string, index: number): string {
  if (!isCopy(source)) return source
  const next = strParam(values, TEXT_SLOTS[index] ?? 'text').trim()
  return next || source
}

/**
 * 替换后的文案不许出画。
 *
 * 必须在拦截层做：资产里对着**默认文案**调 ellipsis / fitText 是无效的 ——
 * 那一步量的是默认串的宽度，而真正画出去的是稍后被替换进来的用户文案。
 *
 * budget 优先用调用方给的 fillText 第四个参数（那是它知道的底板宽度）；
 * 没给就退到「不出画」这条硬底线，按当前变换和 textAlign 算出还剩多少地方。
 *
 * 只截断、不缩字号：strokeText 和 fillText 是两次独立调用，
 * 改字号会让描边和填充错开；截断是纯函数，两边算出来一定一致。
 */
function limitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
  max?: number
): string {
  let budget = max !== undefined && max > 0 ? max : Number.NaN
  if (!Number.isFinite(budget)) {
    const m = ctx.getTransform()
    const sx = Math.hypot(m.a, m.b) || 1
    const dx = m.a * x + m.c * y + m.e
    // 描边和辉光会把字向外撑：只按字形宽度算余量的话，描边那一圈还是会压在画面边缘上。
    const expand = (ctx.lineWidth / 2 + (ctx.shadowBlur || 0)) * sx
    const margin = Math.max(4, width * 0.015) + expand
    const align = ctx.textAlign
    const room =
      align === 'center'
        ? 2 * Math.min(dx - margin, width - margin - dx)
        : align === 'right' || align === 'end'
          ? dx - margin
          : width - margin - dx
    budget = Math.max(0, room) / sx
  }
  if (!(budget > 0) || ctx.measureText(text).width <= budget) return text
  let out = text
  while (out.length > 1 && ctx.measureText(`${out}…`).width > budget) out = out.slice(0, -1)
  return `${out}…`
}

/**
 * 把 ctx 拉回 canvas 默认值，再交给资产去画。
 *
 * `ctx.save()` 保存的是**当前**状态，不是默认状态。资产只要用了自己没设过的属性，
 * 画出来就跟着上一层的残留值走 —— 最典型的是 `fillText` 不设 `textBaseline`，
 * 同一个动效在不同的图层顺序下长得不一样，预览和导出也可能不一致。在这一个入口统一归零。
 *
 * globalAlpha 故意不动：外层 drawMotionAsset 在 sheet 兜底路径上靠它做整体淡入淡出。
 */
function resetCtxDefaults(ctx: CanvasRenderingContext2D): void {
  ctx.font = '10px sans-serif'
  ctx.textAlign = 'start'
  ctx.textBaseline = 'alphabetic'
  ctx.direction = 'inherit'
  ctx.fillStyle = '#000000'
  ctx.strokeStyle = '#000000'
  ctx.lineWidth = 1
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'
  ctx.miterLimit = 10
  ctx.setLineDash([])
  ctx.lineDashOffset = 0
  ctx.shadowBlur = 0
  ctx.shadowColor = 'rgba(0, 0, 0, 0)'
  ctx.shadowOffsetX = 0
  ctx.shadowOffsetY = 0
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  ctx.imageSmoothingEnabled = true
  const spaced = ctx as CanvasRenderingContext2D & { letterSpacing?: string; wordSpacing?: string }
  if (typeof spaced.letterSpacing === 'string') spaced.letterSpacing = '0px'
  if (typeof spaced.wordSpacing === 'string') spaced.wordSpacing = '0px'
}

function paintMotion(
  ctx: CanvasRenderingContext2D,
  def: MotionAssetDef,
  progress: number,
  width: number,
  height: number,
  values: MotionValues
): void {
  // 图片位按绘制顺序取 img / img2 …（motionImages 的 takePhotoPath），每次绘制从头数
  beginPhotoPass(values)
  ctx.save()
  resetCtxDefaults(ctx)
  const run = (): void => {
    // Article pages expose text before lens processing. An outer capture would
    // expose the composited page a second time and obstruct isolated edits.
    if (def.category === 'anim' || (def.id === MATCH_CUT_ID && hasArticleLayers(values))) {
      def.draw(ctx, progress, width, height, values)
      return
    }
    const seconds = Number(values.__clipSec || 1)
    withPaintObjects(ctx, values, (surface, at) =>
      def.draw(surface, at == null ? progress : at / seconds, width, height, values), progress * seconds, def.id === MATCH_CUT_ID)
  }
  if (!hasTextOverride(values) && !strParam(values, 'color').trim()) {
    try {
      run()
    } finally {
      ctx.restore()
    }
    return
  }
  let slot = 0
  // 标了 ownsText 的资产自己按槽位读过文案了，这里只保留「主色染字」，不再替换内容。
  const owns = def.ownsText === true
  const fillText = ctx.fillText.bind(ctx)
  const strokeTextFn = ctx.strokeText.bind(ctx)
  /**
   * 这个槽位被用户填过就收宽度；没填过就原样画（默认串是作者按底板排过的，动它等于改设计）。
   *
   * 判据不能用 `next !== text`：资产自己先读了一遍用户文案时，传进来的已经是用户那串，
   * 和替换结果相等，「换过没换过」这个判断永远为假，长文案就会画到画面外面去。
   */
  const swap = (text: string, index: number, x: number, y: number, max?: number): string => {
    if (owns) return text
    const next = applyTextSlot(values, text, index)
    const filled = strParam(values, TEXT_SLOTS[index] ?? 'text').trim().length > 0
    if (!filled || !isCopy(text)) return next
    return limitText(ctx, next, x, y, width, max)
  }
  ctx.strokeText = ((text: string, x: number, y: number, max?: number) => {
    strokeTextFn(swap(text, slot, x, y, max), x, y, max)
  }) as typeof ctx.strokeText
  ctx.fillText = ((text: string, x: number, y: number, max?: number) => {
    const next = swap(text, slot, x, y, max)
    if (isCopy(text)) {
      slot += 1
      const tint = strParam(values, 'color').trim()
      if (tint) {
        const prevFill = ctx.fillStyle
        ctx.fillStyle = tint
        fillText(next, x, y, max)
        ctx.fillStyle = prevFill
        return
      }
    }
    fillText(next, x, y, max)
  }) as typeof ctx.fillText
  try {
    run()
  } finally {
    ctx.fillText = fillText
    ctx.strokeText = strokeTextFn
    ctx.restore()
  }
}

function gradeSheet(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  values: MotionValues
): void {
  const brightness = numParam(values, 'brightness', 0)
  const tint = numParam(values, 'tint', 0)
  const color = strParam(values, 'color').trim()
  const wash = color && tint > 0 ? tint : 0
  if (brightness !== 0) {
    ctx.globalCompositeOperation = 'source-atop'
    ctx.fillStyle = brightness > 0 ? `rgba(255,255,255,${brightness})` : `rgba(0,0,0,${-brightness})`
    ctx.fillRect(0, 0, width, height)
  }
  if (color && wash > 0) {
    ctx.globalCompositeOperation = 'source-atop'
    ctx.globalAlpha = Math.min(1, wash)
    ctx.fillStyle = color
    ctx.fillRect(0, 0, width, height)
    ctx.globalAlpha = 1
  }
  ctx.globalCompositeOperation = 'source-over'
}

export function drawMotionAsset(
  ctx: CanvasRenderingContext2D,
  id: string,
  progress: number,
  width: number,
  height: number,
  _face?: FaceMask,
  params?: MotionValues,
  opacity = 1,
  graphicFrame?: CanvasImageSource
): void {
  const def = motionAssetById(id)
  if (!def) {
    // 查不到 → 这一层什么都不画。旧工程里引用的内置动效已随内置库一起删除，会走到这里。
    // 逐帧都会走到这里，所以只警告一次（计数照常累加）。
    previewLog.warnOnce(`motion-miss:${id}`, 'motion', `动效 id 不存在，该层不会绘制：${id}`, {
      id,
      已注册数量: allMotionAssets().length
    })
    return
  }
  const values = mergeMotionParams(def, params)
  const raw = clamp01(progress)
  const drawn = motionProgress(raw, values)
  // An object's timeline clock is stored before the motion speed/pose warp.
  if (typeof values.__objectState === 'string' && def.category !== 'anim' &&
      (values.follow === false || numParam(values, 'speed', 1) !== 1 || numParam(values, 'offset', 0) !== 0)) {
    const state: ObjectState = JSON.parse(values.__objectState)
    const seconds = Number(values.__clipSec || 1)
    for (const item of state.items) item.time = motionProgress(item.time / seconds, values) * seconds
    values.__objectState = JSON.stringify(state)
  }
  const fade = motionFade(raw, values)
  const intensity = numParam(values, 'intensity', 1)
  const scale = numParam(values, 'scale', 1)
  const x = numParam(values, 'x', 0)
  const y = numParam(values, 'y', 0)
  // 外层旋转（PLACE_PARAMS 的 rotate）：绕平移后的画面中心转，和缩放同一个中心
  const rotate = numParam(values, 'rotate', 0)
  const radians = rotate ? (rotate * Math.PI) / 180 : 0
  const alpha = Math.min(1, Math.max(0, opacity * intensity * fade))
  if (alpha <= 0) return
  const brightness = numParam(values, 'brightness', 0)
  const tint = numParam(values, 'tint', 0)
  const color = strParam(values, 'color').trim()
  const needsGrade = brightness !== 0 || (Boolean(color) && tint > 0)
  const canDirect = !needsGrade && alpha >= 0.999

  const paintBody = (target: CanvasRenderingContext2D): void => {
    try {
      if (def.animated === false && !inspectingObjects() && !values.__objectState) {
        target.drawImage(
          cachedPlate(id, width, height, (plate) => def.draw(plate, 0, width, height)),
          0,
          0,
          width,
          height
        )
        return
      }
      paintMotion(target, def, drawn, width, height, values)
    } catch (error) {
      // 单个动效出错不应该让整帧变黑：吞掉异常并打日志
      console.error('[motion-draw]', id, error instanceof Error ? error.stack ?? error.message : error)
    }
  }

  const blit = (source: CanvasImageSource): void => {
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(width / 2 + x * width, height / 2 + y * height)
    if (radians) ctx.rotate(radians)
    ctx.scale(scale, scale)
    ctx.translate(-width / 2, -height / 2)
    ctx.drawImage(source, 0, 0, width, height)
    ctx.restore()
  }

  if (graphicFrame) { blit(graphicFrame); return }
  if (canDirect) {
    ctx.save()
    ctx.translate(width / 2 + x * width, height / 2 + y * height)
    if (radians) ctx.rotate(radians)
    ctx.scale(scale, scale)
    ctx.translate(-width / 2, -height / 2)
    paintBody(ctx)
    ctx.restore()
    return
  }

  const sheet = acquireSheet(width, height)
  if (!sheet) {
    ctx.save()
    ctx.globalAlpha = alpha
    paintBody(ctx)
    ctx.restore()
    return
  }
  paintBody(sheet)
  if (needsGrade) gradeSheet(sheet, width, height, values)
  blit(sheet.canvas)
}
