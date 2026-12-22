/**
 * 内置封面预设：照「排版参考1/封面」里的参考图逐款做的封面配方（项目窗口「封面预设」页的「内置预设」）。
 *
 * - 每款都出 9:16 / 3:4 / 4:3 / 16:9 四种比例（同一份写法，见 kit.ts 的版面说明）：照参考的比例是原样，别的比例按规则换算；
 * - 照片位置放的是占位插画（art.ts），套用后在「模板填空」里换成自己的照片、改字；
 * - 装饰（色块、遮罩、笔刷、图标、光条）是普通的形状图层，颜色、大小都能在属性里改；
 * - Vlog 拼贴那组（sheet6）还用了程序自带的贴纸 / 动效，抠图格换完图点「抠图」；
 * - sheet7 ~ sheet12 照第二批参考逐款做（合集里近方形 / 细长的卡片按版面改成竖版或横版），
 *   sheet13 是没有参考图、照前面几组的做法新排的横版十款；
 * - sheet14 是照 3:4 版面排的竖版十二款（标签 note，3:4 原样、9:16 中间拉开），sheet15 是新题材的横版十款；
 * - sheet16 ~ sheet18 是生活题材（Vlog、旅行、上班日常）：竖版八款、3:4 七款、横版八款，用到了程序自带的上班 / 旅行 / Vlog 贴纸。
 * - sheet19 ~ sheet30 是第五批（参考「排版参考1/封面」根目录那 57 张）：四张合集（fb50h / 1IAtn / FrdKm / QFSB3）各六款横版、
 *   YouTube 美妆穿搭截图 39 款横版、小红书美妆笔记 14 款照 3:4 排的竖版；大多带抠图格（人像 / 产品分开、白色贴纸边），
 *   共用的格子帮手在 batch5.ts，美妆 / 穿搭单品的占位在 art.ts 的 things 里。
 * - sheet31 ~ sheet40 是第六批（参考「参考/剪辑风格参考/李多慧」根目录的 YouTube 缩略图，挑出 61 款有封面设计的，纯照片没做）：
 *   全是横版，按题材分成器材教程、知识博主、副业赚钱、美妆测评两组、美妆日常、独居生活、Vlog 拼贴两组、剪辑教程 / 中文大字；
 *   占位插画按参考单位画（换比例时不变形），共用帮手在 ldh.ts。品牌名 / logo 一律换成通用的字和图形。
 *
 * 参考图上的编号、风格名、题材角标、视频时长角标都是合集 / 截图自带的标注，不做进封面。
 */
import { TALL, board, type CoverPresetDef, type CoverPresetRatio } from './kit'
import { SHEET1 } from './sheet1'
import { SHEET2 } from './sheet2'
import { SHEET3 } from './sheet3'
import { SHEET4 } from './sheet4'
import { SHEET5 } from './sheet5'
import { SHEET6 } from './sheet6'
import { SHEET7 } from './sheet7'
import { SHEET8 } from './sheet8'
import { SHEET9 } from './sheet9'
import { SHEET10 } from './sheet10'
import { SHEET11 } from './sheet11'
import { SHEET12 } from './sheet12'
import { SHEET13 } from './sheet13'
import { SHEET14 } from './sheet14'
import { SHEET15 } from './sheet15'
import { SHEET16 } from './sheet16'
import { SHEET17 } from './sheet17'
import { SHEET18 } from './sheet18'
import { SHEET19 } from './sheet19'
import { SHEET20 } from './sheet20'
import { SHEET21 } from './sheet21'
import { SHEET22 } from './sheet22'
import { SHEET23 } from './sheet23'
import { SHEET24 } from './sheet24'
import { SHEET25 } from './sheet25'
import { SHEET26 } from './sheet26'
import { SHEET27 } from './sheet27'
import { SHEET28 } from './sheet28'
import { SHEET29 } from './sheet29'
import { SHEET30 } from './sheet30'
import { SHEET31 } from './sheet31'
import { SHEET32 } from './sheet32'
import { SHEET33 } from './sheet33'
import { SHEET34 } from './sheet34'
import { SHEET35 } from './sheet35'
import { SHEET36 } from './sheet36'
import { SHEET37 } from './sheet37'
import { SHEET38 } from './sheet38'
import { SHEET39 } from './sheet39'
import { SHEET40 } from './sheet40'
import { EDITOR_COURSE } from './editorCourse'
import type { CoverSpec } from '../coverDraw'

export {
  COVER_PRESET_RATIOS,
  COVER_PRESET_TAGS,
  nativeRatio,
  nearestPresetRatio,
  type CoverPresetDef,
  type CoverPresetRatio,
  type CoverPresetTag
} from './kit'

/**
 * 面板上的顺序 = 这里的顺序：第一批竖版四组 36 款、横版 7 款、横版 Vlog 拼贴 10 款；
 * 第二批 sheet7 ~ sheet12 共 56 款（竖版 50、横版 6），sheet13 新设计横版 10 款；
 * 第三批 sheet14 照 3:4 排的竖版 12 款、sheet15 横版 10 款；
 * 第四批生活题材 sheet16 竖版 8 款、sheet17 照 3:4 排的 7 款、sheet18 横版 8 款；
 * 第五批 sheet19 ~ sheet28 横版 63 款、sheet29 / sheet30 照 3:4 排的美妆笔记 14 款；
 * 第六批 sheet31 ~ sheet40 横版 61 款（李多慧参考）
 */
export const COVER_PRESETS: CoverPresetDef[] = [
  ...SHEET1,
  ...SHEET2,
  ...SHEET3,
  ...SHEET4,
  ...SHEET5,
  ...SHEET6,
  ...SHEET7,
  ...SHEET8,
  ...SHEET9,
  ...SHEET10,
  ...SHEET11,
  ...SHEET12,
  ...SHEET13,
  ...SHEET14,
  ...SHEET15,
  ...SHEET16,
  ...SHEET17,
  ...SHEET18,
  ...SHEET19,
  ...SHEET20,
  ...SHEET21,
  ...SHEET22,
  ...SHEET23,
  ...SHEET24,
  ...SHEET25,
  ...SHEET26,
  ...SHEET27,
  ...SHEET28,
  ...SHEET29,
  ...SHEET30,
  ...SHEET31,
  ...SHEET32,
  ...SHEET33,
  ...SHEET34,
  ...SHEET35,
  ...SHEET36,
  ...SHEET37,
  ...SHEET38,
  ...SHEET39,
  ...SHEET40,
  EDITOR_COURSE
]

/**
 * 按比例出一份配方：每款都能出 9:16 / 3:4 / 4:3 / 16:9。
 * 和参考卡比例不同的那几种按 kit.ts 开头的版面规则换算（竖版放进横版左右留底、横版放进竖版上下留底）
 */
export function buildCoverPreset(def: CoverPresetDef, ratio: CoverPresetRatio): CoverSpec {
  return def.build(def.wide ? board(ratio, undefined, true) : board(ratio, def.ref ?? TALL))
}
