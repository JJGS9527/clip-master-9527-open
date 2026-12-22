/**
 * 风格8「橙色章节卡」的版式几何（和风格7 是两套模板，格子求解共用 sketchCardLayouts.ts 的 solveTemplate）。
 *   H 主画面   M 主卡（标签 + 两行标题 + 演示）   S 要点卡（DONE / NOW）   T 顶部目录条（章节 + 计时）
 *   R 竖排章节栏   B 进度条（章节进度 + 百分比）   Q 大字卡（金句 / 本段标题）   K 关键词卡   N 数据卡   P 素材卡
 * 竖屏模板里「~」那一行是字幕带（9:16 离底部约 1/3），其他画幅字幕在底部。
 * c01–c21 = 主画面作为一张卡；m01–m21 = 主画面缩成小窗。
 */
import { skFrame, solveTemplate, type SkFrame } from './sketchCardLayouts'
import type { Box } from './sketchCardKit'

export type OcRole = 'H' | 'M' | 'S' | 'T' | 'R' | 'B' | 'Q' | 'K' | 'N' | 'P'
export const OC_ROLES: OcRole[] = ['T', 'R', 'B', 'Q', 'M', 'S', 'K', 'N', 'P', 'H']
type Tpl = [string, number[], number[]]
export type OcLayout = { id: string; name: string; kind: 'card' | 'mini'; shape: string; land: Tpl; port: Tpl }
const L = (id: string, name: string, kind: 'card' | 'mini', shape: string, land: Tpl, port: Tpl): OcLayout => ({ id, name, kind, shape, land, port })

export const OC_LAYOUTS: OcLayout[] = [
  // ── 主画面作为卡片 ──
  L('c01', '参考图同款：目录条 · 主卡 · 要点 · 右下人像', 'card', 'round', ['T T / M S / M H', [1.6, 1], [0.13, 0.52, 0.62]], ['T T / M M / ~ ~ / S H', [1, 1], [0.1, 1, 0, 1]]),
  L('c02', '左侧章节栏 · 人像 · 大主卡', 'card', 'round', ['R H M', [0.42, 0.9, 1.5], [1]], ['T T / H M / ~ ~ / N N', [0.9, 1.1], [0.1, 1, 0, 1]]),
  L('c03', '大人像 · 右侧三张小卡竖排', 'card', 'round', ['H S / H K / H N', [1.3, 1], [1, 0.6, 0.6]], ['H S / H K / ~ ~ / N N', [1.1, 1], [1, 0.6, 0, 1]]),
  L('c04', '大字卡横跨顶部 · 人像 · 主卡', 'card', 'round', ['Q Q / H M', [0.85, 1.6], [0.3, 1]], ['Q / H / ~ / M', [1], [0.3, 1, 0, 1]]),
  L('c05', '宽主卡在上 · 数据卡 · 右下人像', 'card', 'round', ['M M / N H', [1.4, 1], [1, 0.75]], ['M M / ~ ~ / N H', [1, 1], [1, 0, 1]]),
  L('c06', '右侧人像 · 左上主卡 · 左下关键词和数据', 'card', 'round', ['M M H / K N H', [1, 1, 1.05], [1, 0.5]], ['M M / K N / ~ ~ / H H', [1, 1], [1, 0.45, 0, 1]]),
  L('c07', '人像 · 主卡 · 右侧章节栏', 'card', 'round', ['H M R', [0.95, 1.5, 0.42], [1]], ['T T / M H / ~ ~ / S S', [1.2, 0.9], [0.1, 1, 0, 1]]),
  L('c08', '人像居中 · 左主卡 · 右要点和关键词', 'card', 'round', ['M H S / M H K', [1.3, 0.8, 1], [1, 0.45]], ['S H / M M / ~ ~ / K K', [1, 1.1], [0.75, 1, 0, 0.7]]),
  L('c09', '主卡 · 人像 · 底部进度条', 'card', 'round', ['M H / B B', [1.6, 1], [1, 0.14]], ['M M / ~ ~ / H S / B B', [1, 1], [1, 0, 1, 0.25]]),
  L('c10', '左上大人像 · 右侧主卡 · 下排关键词和数据', 'card', 'round', ['H H M / K N M', [1, 0.6, 1.2], [1.3, 0.7]], ['H H / M M / ~ ~ / K N', [1, 1], [0.8, 1, 0, 1]]),
  L('c11', '素材卡 · 主卡 · 人像三栏', 'card', 'round', ['P M H', [1.1, 1.2, 0.9], [1]], ['P M / ~ ~ / H H', [1, 1], [1, 0, 1]]),
  L('c12', 'L 形：左上人像 · 右主卡 · 左下要点 · 右下数据', 'card', 'round', ['H M / S M / S N', [0.9, 1.6], [0.9, 0.6, 0.5]], ['H S / M M / ~ ~ / N N', [1, 1], [0.7, 1, 0, 1]]),
  L('c13', '大字卡 · 人像 · 要点', 'card', 'round', ['Q H / Q S', [1.5, 1], [1, 0.8]], ['Q Q / ~ ~ / H S', [1, 1], [1, 0, 1]]),
  L('c14', '左侧目录条 · 主卡 · 关键词 · 右侧整列人像', 'card', 'round', ['T H / M H / K H', [1.5, 1], [0.14, 1, 0.4]], ['T T / M M / ~ ~ / K H', [1, 1], [0.1, 1, 0, 1]]),
  L('c15', '顶部进度条 · 人像 · 主卡 · 要点', 'card', 'round', ['B B B / H M S', [0.9, 1.4, 0.85], [0.14, 1]], ['B B / M M / ~ ~ / H S', [1, 1], [0.12, 1, 0, 1]]),
  L('c16', '宽主卡在上 · 左下人像 · 右下数据', 'card', 'round', ['M M / H N', [1, 1.3], [1, 0.8]], ['M M / N N / ~ ~ / H S', [1, 1], [1, 0.4, 0, 1]]),
  L('c17', '三栏等宽：人像 · 主卡 · 要点', 'card', 'round', ['H M S', [1, 1, 1], [1]], ['H M / ~ ~ / S S', [1, 1], [1, 0, 1]]),
  L('c18', '竖大字卡 · 人像 · 主卡', 'card', 'round', ['Q H M', [0.55, 0.9, 1.4], [1]], ['Q Q / H M / ~ ~ / S S', [1, 1], [0.3, 1, 0, 1]]),
  L('c19', '主卡 · 右上人像 · 右下素材', 'card', 'round', ['M H / M P', [1.5, 1], [1, 0.8]], ['M M / ~ ~ / H P', [1, 1], [1, 0, 1]]),
  L('c20', '章节栏 · 大人像 · 要点', 'card', 'round', ['R H S', [0.42, 1.5, 0.9], [1]], ['T T / H H / ~ ~ / S N', [1, 1], [0.1, 1, 0, 1]]),
  L('c21', '目录条 · 主卡 · 中间关键词和数据 · 右侧人像', 'card', 'round', ['T T T / M K H / M N H', [1.4, 0.9, 1], [0.14, 1, 0.8]], ['T T / M M / ~ ~ / H H', [1, 1], [0.1, 1, 0, 1]]),
  // ── 主画面小窗 ──
  L('m01', '参考图小窗版：目录条 · 主卡 · 要点 · 右下小窗', 'mini', 'round', ['T T / M S / M H', [1.75, 0.75], [0.13, 0.7, 0.5]], ['T T / M M / ~ ~ / S H', [1.5, 0.6], [0.1, 1, 0, 1]]),
  L('m02', '左上小窗 · 左下数据 · 大主卡', 'mini', 'round', ['H M M / N M M', [0.5, 1, 1], [0.5, 1]], ['H N / M M / ~ ~ / S S', [0.55, 1.45], [0.45, 1, 0, 1]]),
  L('m03', '章节栏下方小窗 · 主卡 · 要点', 'mini', 'round', ['R M S / H M S', [0.5, 1.5, 0.85], [1, 0.5]], ['T T / M M / ~ ~ / H S', [0.55, 1.45], [0.1, 1, 0, 1]]),
  L('m04', '小窗在进度条右端 · 主卡 · 要点', 'mini', 'round', ['B B H / M M S', [1, 1, 0.5], [0.28, 1]], ['B H / M M / ~ ~ / S S', [1.4, 0.6], [0.32, 1, 0, 1]]),
  L('m05', '大字卡 · 右下圆窗 · 要点', 'mini', 'circle', ['Q Q S / Q Q H', [1, 1, 0.6], [1, 0.6]], ['Q Q / ~ ~ / S H', [1.45, 0.6], [1, 0, 1]]),
  L('m06', '主卡在上 · 左下拱窗 · 关键词和数据', 'mini', 'arch', ['M M M / H K N', [0.55, 1, 1], [1, 0.5]], ['M M M / ~ ~ ~ / H K N', [0.75, 1, 1], [1, 0, 1]]),
  L('m07', '小窗夹在主卡和要点之间', 'mini', 'round', ['M K S / M H S', [1.3, 0.55, 1], [0.8, 0.6]], ['M M / K H / ~ ~ / S S', [1.4, 0.6], [1, 0.5, 0, 1]]),
  L('m08', '左上小窗 · 大素材卡 · 要点', 'mini', 'round', ['H P P / S P P', [0.55, 1, 1], [0.6, 1]], ['H S / P P / ~ ~ / N N', [0.6, 1.4], [0.5, 1, 0, 1]]),
  L('m09', '大主卡 · 右上小窗 · 右下数据', 'mini', 'round', ['M M H / M M N', [1, 1, 0.6], [0.6, 1]], ['M H / M N / ~ ~ / S S', [1.45, 0.55], [0.5, 1, 0, 1]]),
  L('m10', '主卡在上 · 下排要点 · 中间小窗 · 关键词', 'mini', 'round', ['M M N / S H K', [1, 0.7, 1], [1, 0.45]], ['M M M / ~ ~ ~ / S H K', [1, 0.8, 1], [1, 0, 1]]),
  L('m11', '目录条下左侧小窗 · 大主卡', 'mini', 'round', ['T T / H M / S M', [0.6, 1.8], [0.13, 0.6, 1]], ['T T / M M / ~ ~ / H S', [0.6, 1.4], [0.1, 1, 0, 1]]),
  L('m12', '主卡 · 右侧要点 / 小窗 / 关键词三层', 'mini', 'round', ['M S / M H / M K', [1.8, 0.7], [0.8, 0.7, 0.6]], ['M M / ~ ~ / H K', [0.6, 1.4], [1, 0, 1]]),
  L('m13', '左侧小窗和数据 · 主卡 · 底部进度条', 'mini', 'round', ['H M / N M / B B', [0.6, 1.8], [0.6, 0.6, 0.14]], ['H M / ~ ~ / N N / B B', [0.6, 1.4], [1, 0, 1, 0.3]]),
  L('m14', '顶部大字卡 · 主卡 · 右侧小窗和要点', 'mini', 'round', ['Q Q / M H / M S', [1.7, 0.65], [0.3, 0.6, 0.8]], ['Q Q / M H / ~ ~ / S S', [1.45, 0.55], [0.35, 1, 0, 1]]),
  L('m15', '左上圆窗 · 目录条 · 主卡 · 要点', 'mini', 'circle', ['H T T / M M S', [0.4, 1.2, 0.9], [0.28, 1]], ['H T / M M / ~ ~ / S S', [0.45, 1.55], [0.35, 1, 0, 1]]),
  L('m16', '素材卡 · 主卡 · 右侧手机小窗', 'mini', 'phone', ['P M H', [1, 1.3, 0.42], [1]], ['P M / ~ ~ / S H', [1.5, 0.55], [1, 0, 1]]),
  L('m17', '章节栏 · 主卡 · 右下小窗', 'mini', 'round', ['R M M / R M H', [0.45, 1.3, 0.6], [1, 0.6]], ['M M / N H / ~ ~ / S S', [1.4, 0.6], [1, 0.45, 0, 1]]),
  L('m18', '顶部中间小窗 · 两侧关键词和数据 · 下方主卡', 'mini', 'round', ['K H N / M M M', [1, 0.7, 1], [0.45, 1]], ['K H N / M M M / ~ ~ ~ / S S S', [1, 0.8, 1], [0.45, 1, 0, 1]]),
  L('m19', '大字卡在上 · 左下圆窗 · 数据 · 素材', 'mini', 'circle', ['Q Q Q / H N P', [0.5, 1, 1], [1, 0.5]], ['Q Q / ~ ~ / H P', [0.6, 1.4], [1, 0, 1]]),
  L('m20', '主卡 · 右侧关键词 / 小窗 / 要点 · 左下数据', 'mini', 'round', ['M K / M H / N S', [1.6, 0.8], [0.5, 0.6, 0.5]], ['M M / K H / ~ ~ / N S', [1.3, 0.7], [1, 0.5, 0, 1]]),
  L('m21', '左侧手机小窗 · 主卡 · 要点 · 底部进度条', 'mini', 'phone', ['H M S / B B B', [0.5, 1.5, 0.9], [1, 0.14]], ['H M / ~ ~ / S S / B B', [0.55, 1.45], [1, 0, 1, 0.3]])
]
export const OC_LAYOUT_BY_ID = new Map(OC_LAYOUTS.map((l) => [l.id, l]))
export type OcGeom = { boxes: Partial<Record<OcRole, Box>>; frame: SkFrame; shape: string; kind: 'card' | 'mini' }
const CACHE = new Map<string, OcGeom>()
export function ocGeom(id: string, W: number, H: number, shapeOver = ''): OcGeom {
  const key = id + ':' + W + 'x' + H + ':' + shapeOver
  const hit = CACHE.get(key)
  if (hit) return hit
  const lay = OC_LAYOUT_BY_ID.get(id) ?? OC_LAYOUTS[0]!
  const fr = skFrame(W, H, { gap: 0.022 })
  const [a, c, r] = fr.portrait ? lay.port : lay.land
  const g: OcGeom = { boxes: solveTemplate(a, c, r, fr) as Partial<Record<OcRole, Box>>, frame: fr, shape: shapeOver || lay.shape, kind: lay.kind }
  if (CACHE.size > 400) CACHE.clear()
  CACHE.set(key, g)
  return g
}
export { skFrame }
