/**
 * 第五批封面预设（sheet19 ~ sheet30）共用的小帮手：照片格、抠图格（人像 / 产品）、手写标注。
 *
 * 抠图格的名字有讲究：模板填空里「抠图」按钮按名字决定抠什么 ——
 * 带「产品 / 物件 / 美食 …」的按主体抠，其余按人像抠（见 CoverTemplateFill 的 cutoutModeOf）。
 */
import { scene, type Figure, type Scene, type Thing, type ThingKind } from './art'
import { photo, slotPx, text, type Board, type BoxOpt, type PhotoOpt, type TextOpt } from './kit'
import type { CoverImageLayer, CoverTextLayer } from '../coverDraw'

export type CellOpt = Omit<PhotoOpt, keyof BoxOpt>

/** 一格照片（换图格）：占位插画按格子实际的像素尺寸出图 */
export function cell(b: Board, name: string, box: BoxOpt, s: Scene, o: CellOpt = {}): CoverImageLayer {
  return photo(b, scene(s, ...slotPx(b, box)), { name, ...box, ...o })
}

/** 抠图格：占位是透明底的人 / 物件，换成自己的图后点「抠图」 */
export function cutout(b: Board, name: string, box: BoxOpt, s: { figures?: Figure[]; things?: Thing[] }, o: CellOpt = {}): CoverImageLayer {
  return photo(b, scene({ sky: [], ...s }, ...slotPx(b, box)), { name, ...box, ...o })
}

/** 人像抠图格：n 给了就是「人像 2」这样编号 */
export function person(b: Board, box: BoxOpt, figures: Figure | Figure[], o: CellOpt & { n?: number | string; label?: string } = {}): CoverImageLayer {
  const { n, label, ...rest } = o
  const name = `${label ?? '人像'}${n !== undefined ? ` ${n}` : ''}（换图后点「抠图」）`
  return cutout(b, name, box, { figures: Array.isArray(figures) ? figures : [figures] }, rest)
}

/** 产品抠图格（按主体抠）：label 默认「产品」，也可以写「美食」「物件」 */
export function product(b: Board, box: BoxOpt, things: Thing | Thing[], o: CellOpt & { n?: number | string; label?: string } = {}): CoverImageLayer {
  const { n, label, ...rest } = o
  const name = `${label ?? '产品'}${n !== undefined ? ` ${n}` : ''}（换图后点「抠图」）`
  return cutout(b, name, box, { things: Array.isArray(things) ? things : [things] }, rest)
}

/**
 * 一件单品占满抠图格（底边居中，高 fill × 格高）：c / c2 / a = 物件的 color / color2 / accent。
 * 单品是画在正方形里的：宽的单品（眼影盘、气垫、手柄、鞋）给宽的格子，细长的（口红、睫毛膏）给窄的
 */
export function item(kind: ThingKind, c?: string, c2?: string, a?: string, fill = 0.94): Thing {
  return { kind, x: 0.5, y: 1 - (1 - fill) / 2, h: fill, color: c, color2: c2, accent: a }
}

/** 手写标注：白色手写字 + 一点投影（压在照片上也看得清） */
export function note(b: Board, t: string, o: Partial<TextOpt> & { x: number; y: number; size: number }): CoverTextLayer {
  return text(b, t, { name: '手写标注', font: 'marker', weight: 400, color: '#ffffff', shadow: 0.9, shadowColor: 'rgba(0,0,0,0.62)', ...o })
}
