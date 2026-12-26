/**
 * 内置题材贴纸包：口播 / 法律 / 学校 / 旅游 / vlog / 学习 / 历史 / 科普 / 综艺 / 婚礼 /
 * 拍摄 / 科技 / 新闻 / 生日 / 工作。每类都有动态和静态两种（面板子筛选「动态 / 静态」）。
 *
 * 画法都在各分类文件里手写（Canvas 2D，见 kit.ts 的坐标与时间约定），不依赖图片素材，
 * 任何分辨率都清晰，预览和导出走同一条绘制管线。
 */

import { STICKER_ASSETS, type StickerAssetDef } from '../stickers'
import { previewLog } from '../previewLog'
import { HISTORY_STICKERS } from './history'
import { E19_STICKERS } from './editor19'
import { LAW_STICKERS } from './law'
import { JOURNAL_STICKERS } from './editor17'
import { SCHOOL_STICKERS } from './school'
import { SCIENCE_STICKERS } from './science'
import { TALK_STICKERS } from './talk'
import { STUDY_STICKERS } from './study'
import { TRAVEL_STICKERS } from './travel'
import { VLOG_STICKERS } from './vlog'
import { VARIETY_STICKERS } from './variety'
import { WEDDING_STICKERS } from './wedding'
import { SHOOT_STICKERS } from './shoot'
import { TECH_STICKERS } from './tech'
import { NEWS_STICKERS } from './news'
import { BIRTHDAY_STICKERS } from './birthday'
import { WORK_STICKERS } from './work'
import { HOT_STICKERS } from './hot'
import { MARK_STICKERS } from './mark'
import { SOCIAL_STICKERS } from './social'
import { TEXT_STICKERS } from './text'
import { DISCLAIMER_STICKERS } from './disclaimer'
import { GUIDE_STICKERS } from './guide'
import { EMOTION_STICKERS } from './emotion'
import { MEME_STICKERS } from './meme'
import { SPLIT_STICKERS } from './split'
import { TEMPLATE_STICKERS } from './template'
import { FILM_STICKERS } from './film'
import { ART_STICKERS } from './art'
import { SHIYI_STICKERS } from './shiyi'
import { EB1_STICKERS } from './eb1'
import { EB2_STICKERS } from './eb2'
import { BOARD_STICKERS } from './board'
import { WCARD_STICKERS } from './wcard'
import { VX_VLOG_STICKERS } from './vxVlog'
import { VX_VARIETY_STICKERS } from './vxVariety'

/** 全部贴纸包（按分类栏顺序） */
export const STICKER_PACK: StickerAssetDef[] = [
  // 小贴纸（eb1.ts，pk-eb1-）：自成一类「人物聚焦」，排在分类栏最前面
  ...EB1_STICKERS,
  // 贴纸动画（eb2.ts，pk-eb2-）：自成一类「人像排版」
  ...EB2_STICKERS,
  ...BOARD_STICKERS,
  // 律动图文 风格5「白卡讲解」的小零件（wcard.ts，pk-er2-wcard-：绿 ✓ / 红 ✗ / 编号 / 标签条 / 箭头 / 下划线 / 圈重点 / 闪光）
  ...WCARD_STICKERS,
  // 口播·参考成片贴纸（shiyi.ts，pk-sy-：键帽 / 加载转圈 / 手绘喇叭 / 汗滴 / 问号 / 火焰 / 灵光 / 雏菊 / 对勾 / 电脑），排在「口播」分类最前面
  ...SHIYI_STICKERS,
  ...TALK_STICKERS,
  ...E19_STICKERS,
  ...LAW_STICKERS,
  ...JOURNAL_STICKERS,
  ...SCHOOL_STICKERS,
  ...TRAVEL_STICKERS,
  // vlog 第二批（vxVlog.ts，pk-vlog-vx-：「Vlog综艺贴纸素材」里的片头字 / 录制 / 出镜互动 / 旅行 / 生活小图标 / 相框 / 装饰 / 文字排版 / 片尾），排在 vlog 最前面
  ...VX_VLOG_STICKERS,
  ...VLOG_STICKERS,
  ...STUDY_STICKERS,
  ...HISTORY_STICKERS,
  ...SCIENCE_STICKERS,
  // 综艺第二批（vxVariety.ts，pk-variety-vx-：「Vlog综艺贴纸素材」里的综艺标题 / 花字 / 转场字 / 分组对比 / 特写标签 / 话题总结 / 道具），排在综艺最前面
  ...VX_VARIETY_STICKERS,
  ...VARIETY_STICKERS,
  ...WEDDING_STICKERS,
  ...SHOOT_STICKERS,
  ...TECH_STICKERS,
  ...NEWS_STICKERS,
  ...BIRTHDAY_STICKERS,
  ...WORK_STICKERS,
  ...HOT_STICKERS,
  ...MARK_STICKERS,
  ...SOCIAL_STICKERS,
  ...TEXT_STICKERS,
  ...DISCLAIMER_STICKERS,
  ...ART_STICKERS,
  ...GUIDE_STICKERS,
  ...EMOTION_STICKERS,
  // 表情包：原创角色糯米猫配一句话（meme.ts，pk-meme-）
  ...MEME_STICKERS,
  ...SPLIT_STICKERS,
  ...TEMPLATE_STICKERS,
  ...FILM_STICKERS
]

/** 注册时发现的问题（重复 id 等），自检脚本会检查它是空的 */
export const STICKER_PACK_ISSUES: string[] = []

let installed = false

/** 把贴纸包塞进 STICKER_ASSETS。index.ts 在模块加载时调一次。 */
export function installStickerPack(): void {
  if (installed) return
  installed = true
  const seen = new Set(STICKER_ASSETS.map((item) => item.id))
  for (const def of STICKER_PACK) {
    if (seen.has(def.id)) {
      STICKER_PACK_ISSUES.push(`重复 id：${def.id}`)
      previewLog.error('sticker', `贴纸包 id 重复，已跳过：${def.id}`)
      continue
    }
    seen.add(def.id)
    STICKER_ASSETS.push(def)
  }
}
