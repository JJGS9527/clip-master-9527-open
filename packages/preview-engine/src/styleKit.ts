/**
 * 风格套件（styleKit）：给 Codex 做的人物聚焦 / 2 / 7 整片风格补全「一整套」——
 * 画面排版 18 套（横屏 + 9:16 各一张几何表）、关键词 / 重点句排版 18 种、素材进出 16 种、MG 演示 16 种、
 * 版式转场 15 种、字幕样式 15 种、每款 16 个装饰元素。每款风格用自己的主题（styleKitThemes）画：同一套排版在不同风格里
 * 换成各自的框形、底纹、字体、装饰和运动性格。
 *
 * paintKitScene 画一帧完整画面（效果图、预览都用它）；KIT_EFFECTS 是挂到效果窗口的整片效果（fx-eb1-kit / fx-eb2-kit），
 * 按时间串 kits 逐段换排版、关键词、素材进出和 MG，段与段之间按 transition 转场。
 */
import { ILLUSTRATED_ELEMENTS, paintIllustratedElement } from './illustratedDeckElements'
import { hostContent, hostFocus } from './fxEb7TfLayout'
import { drawHostCrop, solveHostCrop } from './hostFraming'
import type { MotionParamDef, MotionValues } from './motionParams'
import { rgba } from './motionLib/kit'
import { boxOf, c01, drawCover, drawTexture, drawWindow, font, roundPath, type Box, type Ctx, type KitImage } from './styleKitDraw'
import { kitLayout, kitRegions, KIT_LAYOUTS, type KitLayout, type KitRect, type KitRegion } from './styleKitLayouts'
import { drawKitCaption, drawKitMat, drawKitMg, drawKitTransition, KIT_CAPTIONS, KIT_MAT_ENTER, KIT_MG, KIT_TRANSITIONS, type KitCaption, type KitMatEnter, type KitMgData, type KitMgKind, type KitTransition } from './styleKitParts'
import { drawKitText, fitText, KIT_TEXT_STYLES, type KitTextStyle } from './styleKitText'
import { kitTheme, KIT_THEMES, type KitTheme } from './styleKitThemes'
import { drawKitCard } from './styleKitCards'
import { paintSection } from './paintObjects'
import { KIT_CARDS, parseSrt, planKitCards, type KitCard } from './styleKitCardPlan'
export { drawKitCard, KIT_CARDS, parseSrt, planKitCards }
export type { KitCard }

export { KIT_THEMES, kitTheme, KIT_LAYOUTS, kitLayout, KIT_TEXT_STYLES, KIT_MG, KIT_MAT_ENTER, KIT_CAPTIONS, KIT_TRANSITIONS }
export type { KitTheme, KitLayout, KitTextStyle, KitMgKind, KitMatEnter, KitCaption, KitTransition }
/** 效果图脚本和零件窗口单独画某一种用 */
export { drawKitText as drawKitTextPublic, drawTexture as drawKitTexturePublic, drawKitMg as drawKitMgPublic, drawKitTransition as drawKitTransitionPublic, drawKitCaption, drawKitMat }

/** 这一款的 16 个装饰元素 id（从主题的元素库里按偏移取） */
export function kitDecorIds(th: KitTheme): string[] {
  const all = ILLUSTRATED_ELEMENTS[th.marks]
  return Array.from({ length: 16 }, (_, i) => (all[(th.markOffset + i * 3) % all.length] as { id: string }).id)
}
export function drawKitDecor(g: Ctx, th: KitTheme, id: string, b: Box, t: number, strength = 1): void {
  paintIllustratedElement(g, th.marks, id, b, t, { ink: th.dark ? th.ink : th.ink, accent: th.accent, paper: th.card, strength })
}

/** 每款风格默认的关键词 / 重点句排版轮换顺序（按家族挑最贴主题的放前面，18 种都能用） */
export function kitTextOrder(th: KitTheme): KitTextStyle[] {
  const all = KIT_TEXT_STYLES.map(([id]) => id) as KitTextStyle[]
  const pref: Record<KitTheme['family'], KitTextStyle[]> = {
    paper: ['tape', 'sticky', 'marker', 'stamp', 'quote', 'circle'],
    illus: ['bubble', 'stamp', 'circle', 'twotone', 'bounce', 'sticky'],
    live: ['slab', 'block', 'bignum', 'chips', 'outline', 'tiles'],
    kawaii: ['bubble', 'badge', 'bounce', 'chips', 'sticky', 'tiles'],
    grid: ['bignum', 'block', 'tiles', 'slab', 'outline', 'chips'],
    saas: ['tiles', 'outline', 'chips', 'badge', 'bignum', 'slab'],
    ref: ['quote', 'block', 'outline', 'bignum', 'marker', 'chips'],
    host: ['bubble', 'sticky', 'badge', 'circle', 'marker', 'tape']
  }
  const first = pref[th.family]
  return [...first, ...all.filter((x) => !first.includes(x))]
}

export type KitScene = {
  theme: KitTheme
  layout: KitLayout
  t: number
  host: KitImage | null
  mats: Array<KitImage | null>
  keyword?: { style: KitTextStyle; text: string; p?: number }
  point?: { style: KitTextStyle; text: string; p?: number }
  title?: { num: string; text: string }
  mg?: { kind: KitMgKind; data?: KitMgData; p?: number }
  /** 第一个素材窗的入场 */
  matEnter?: { kind: KitMatEnter; p: number }
  caption?: { kind: KitCaption; text: string; key?: string }
  /** 真人窗推近（1 = 不推） */
  hostZoom?: number
  hostFocusY?: number
  hostFace?: Box
  /** 口播画面里真正有画的那块（像素，去黑边）；不给 = 整张 */
  hostSrc?: Box
  /** 字幕 MG 卡片：画在 mg 区（没有 mg 区的排版画在第一个素材窗的位置） */
  card?: { card: KitCard; p: number; q?: number; prev?: { card: KitCard; q: number } }
}

/** 画一帧完整画面：底纹 → 各区域 → 字幕 */
function paintSceneCard(g: Ctx, card: NonNullable<KitScene['card']>, b: Box, th: KitTheme, unit: number, time: number): void {
  const prev = card.prev
  if (prev && prev.q < 1) {
    paintSection(g, {id:'kitprev',name:'上一张卡退场'}, dest=>drawKitCard(dest,prev.card,b,th,1,unit,time,prev.q))
  }
  paintSection(g, {id:'kitcard',name:'当前卡片'}, dest=>drawKitCard(dest,card.card,b,th,card.p,unit,time,card.q ?? 0))
}
export function paintKitScene(g: Ctx, W: number, H: number, s: KitScene): void {
  const th = s.theme
  const unit = Math.min(W, H)
  const regions: KitRegion[] = kitRegions(s.layout, W / H)
  const decor = kitDecorIds(th)
  drawTexture(g, W, H, th, s.t)
  const fullVideo = regions.some((r) => r.shape === 'full')
  const hasKw = regions.some((r) => r.role === 'kw') && Boolean(s.keyword)
  // 字幕卡片：有 MG 区画在 MG 区；没有的排版把关键词 / 重点句那一栏让给卡片
  const slot = s.card && !regions.some((r) => r.role === 'mg') ? cardSlot(regions, W / H) : null
  // 这一版放得下卡片才按卡片模式分配文字格；放不下（横屏章节页那条窄格）就照常写关键词 / 重点句
  const cardShown = Boolean(s.card) && (Boolean(slot) || regions.some((r) => r.role === 'mg'))
  let mi = 0
  let di = 0
  regions.forEach((rg, i) => {
    const b = boxOf(rg.r, W, H)
    switch (rg.role) {
      case 'host': {
        const zoom = s.hostZoom ?? 1.04
        drawWindow(g, b, rg.shape, th, unit, i, (inner) => {
          if (s.host && s.hostSrc && s.hostFace) {
            const crop = solveHostCrop(s.hostSrc, inner, s.hostFace, {
              zoom, headFrac: .52, faceAt: s.hostFocusY, circle: rg.shape === 'circle'
            })
            drawHostCrop(g, s.host as CanvasImageSource, s.hostSrc, crop, inner)
          } else drawCover(g, s.host, inner, zoom, s.hostFocusY ?? 0.36, 0.5, s.hostSrc)
        }, rg.tilt ?? 0)
        break
      }
      case 'mat': {
        const img = s.mats.length ? (s.mats[mi % s.mats.length] ?? null) : null
        if (!img) {
          // 时间线上没有素材：素材窗不画灰块，换成这款的装饰卡（素材从时间线收进来以后自动换成素材）
          drawWindow(g, b, rg.shape, th, unit, i, (inner) => {
            g.fillStyle = th.card; g.fillRect(inner.x, inner.y, inner.w, inner.h)
            const d = Math.min(inner.w, inner.h) * 0.62
            drawKitDecor(g, th, decor[(di + mi) % decor.length] as string, { x: inner.x + (inner.w - d) / 2, y: inner.y + (inner.h - d) / 2, w: d, h: d }, s.t)
          }, rg.tilt ?? 0)
          mi += 1
          break
        }
        if (mi === 0 && s.matEnter) drawKitMat(g, s.matEnter.kind, b, rg.shape, th, unit, img, s.matEnter.p, i, rg.tilt ?? 0)
        else drawWindow(g, b, rg.shape, th, unit, i, (inner) => drawCover(g, img, inner, 1.02 + Math.sin(s.t * 0.5 + mi) * 0.01, 0.5), rg.tilt ?? 0)
        mi += 1
        break
      }
      case 'kw':
      case 'em': {
        // 字幕卡片模式右栏两条各管各的，不互相补位（免得同一个词出现两遍）
        // 关键词格优先放关键词；重点句格放重点句，这一版没有关键词格时才补关键词（同一个词不出现两遍）
        if (slot?.members.has(i)) break
        const item = cardShown ? (rg.role === 'kw' ? s.keyword : s.point) : rg.role === 'kw' ? s.keyword ?? s.point : s.point ?? (hasKw ? undefined : s.keyword)
        if (!item) break
        if (fullVideo) {
          // 压在画面上的文字：垫一块半透明底，保证读得清
          g.save(); roundPath(g, b, th.radius * unit + unit * 0.01, th.hand, i); g.fillStyle = rgba(th.dark ? th.paper : th.card, 0.78); g.fill(); g.restore()
        }
        drawKitText(g, item.style, b, item.text, th, item.p ?? 1, { unit, em: rg.role === 'em', seed: i, vertical: rg.vertical, t: s.t })
        break
      }
      case 'mg':
        if (s.card) {
          // 换卡：上一张按家族的出场方式走，这一张稍晚一点入场（两张在同一格里交接）
          paintSceneCard(g, s.card, b, th, unit, s.t)
        }
        else drawKitMg(g, s.mg?.kind ?? 'bars', b, th, s.mg?.p ?? 1, unit, s.mg?.data ?? {})
        break
      case 'title': {
        const tt = s.title ?? { num: '01', text: s.keyword?.text ?? '这一章讲什么' }
        drawKitTitle(g, b, th, unit, tt.num, tt.text)
        break
      }
      case 'decor': {
        const n = b.w / Math.max(1, b.h) > 1.6 ? 2 : 1
        for (let j = 0; j < n; j += 1) {
          const d = Math.min(b.h, b.w / n)
          drawKitDecor(g, th, decor[(di + j) % decor.length] as string, { x: b.x + j * (b.w / n) + (b.w / n - d) / 2, y: b.y + (b.h - d) / 2, w: d, h: d }, s.t)
        }
        di += n
        break
      }
    }
  })
  if (slot && s.card) {
    const b = boxOf(slot.r, W, H)
    paintSceneCard(g, s.card, b, th, unit, s.t)
  }
  if (s.caption) drawKitCaption(g, s.caption.kind, W, H, s.caption.text, th, { key: s.caption.key, overVideo: fullVideo })
}

/**
 * 没有 MG 区的排版里卡片放哪：横屏取同一栏（左边对齐）的关键词 + 重点句格合起来；
 * 竖屏 / 方一点的画幅取字幕下面那一层的文字格合起来（下半屏不空）。竖排的格子不用。
 */
function cardSlot(regions: readonly KitRegion[], aspect: number): { r: KitRect; members: Set<number> } | null {
  const cand = regions.map((rg, i) => ({ rg, i })).filter(({ rg }) => (rg.role === 'kw' || rg.role === 'em') && !rg.vertical)
  if (!cand.length) return null
  let pick: typeof cand
  if (aspect < 1.25) pick = cand.filter(({ rg }) => rg.r[1] >= 0.6)
  else {
    const groups = new Map<number, typeof cand>()
    for (const c of cand) {
      const key = [...groups.keys()].find((x) => Math.abs(x - c.rg.r[0]) < 0.02) ?? c.rg.r[0]
      groups.set(key, [...(groups.get(key) ?? []), c])
    }
    const area = (list: typeof cand): number => { const r = unionRect(list.map((c) => c.rg.r)); return (r[2] - r[0]) * (r[3] - r[1]) }
    pick = [...groups.values()].sort((a, b) => area(b) - area(a))[0] ?? []
  }
  if (!pick.length) return null
  const r = unionRect(pick.map((c) => c.rg.r))
  // 太扁的一条放不下卡片
  if ((r[3] - r[1]) < 0.12 || ((r[2] - r[0]) * aspect) / (r[3] - r[1]) > 5) return null
  return { r, members: new Set(pick.map((c) => c.i)) }
}
const unionRect = (rs: readonly KitRect[]): KitRect => [Math.min(...rs.map((r) => r[0])), Math.min(...rs.map((r) => r[1])), Math.max(...rs.map((r) => r[2])), Math.max(...rs.map((r) => r[3]))]

/** 章节 / 刊头大字：编号 + 标题，按主题字体 */
export function drawKitTitle(g: Ctx, b: Box, th: KitTheme, unit: number, num: string, text: string): void {
  g.save()
  const wide = b.w > b.h * 2.4
  const ns = Math.min(b.h * (wide ? 0.8 : 0.42), unit * 0.2)
  g.font = font(th, 'num', ns, 900)
  g.fillStyle = th.accent; g.textAlign = 'left'; g.textBaseline = 'top'
  g.fillText(num, b.x, b.y)
  const nw = g.measureText(num).width
  const tb = wide ? { x: b.x + nw + unit * 0.03, y: b.y, w: b.w - nw - unit * 0.03, h: b.h } : { x: b.x, y: b.y + ns * 1.05, w: b.w, h: b.h - ns * 1.05 }
  const f = fitText(g, th, 'title', text, tb.w, tb.h, wide ? 2 : 3, Math.min(tb.h * 0.5, unit * 0.1))
  g.font = font(th, 'title', f.size); g.fillStyle = th.ink; g.textBaseline = 'middle'
  const top = wide ? tb.y + tb.h / 2 - ((f.lines.length - 1) * f.size * 1.18) / 2 : tb.y + f.size * 0.6
  f.lines.forEach((l, i) => g.fillText(l, tb.x, top + i * f.size * 1.18))
  g.restore()
}

// ── 整片效果：fx-eb1-kit / fx-eb2-kit ─────────────────────────────────

type KitRow = { sec: number; layout: string; kw: KitTextStyle; em: KitTextStyle; keyword: string; point: string; mg: KitMgKind; enter: KitMatEnter; items: string[]; value: string; chapter: number; card: number }
const TEXT_IDS = new Set(KIT_TEXT_STYLES.map(([id]) => id as string))
const MG_IDS = new Set(KIT_MG.map(([id]) => id as string))
const ENTER_IDS = new Set(KIT_MAT_ENTER.map(([id]) => id as string))
const str = (v: MotionValues, k: string, d: string): string => (typeof v[k] === 'string' && (v[k] as string).trim() ? (v[k] as string).trim() : d)
const num = (v: MotionValues, k: string, d: number): number => (typeof v[k] === 'number' && Number.isFinite(v[k] as number) ? (v[k] as number) : d)

/** 时间串 kits：一行一段，「秒|排版|关键词排版|重点句排版|关键词|重点句|MG|素材入场|MG 条目（/ 分隔）|MG 数值|字幕卡片序号（cardsJson 里第几张）」，空的格子用面板默认值 */
export function parseKitRows(v: MotionValues): KitRow[] {
  const def: KitRow = {
    sec: 0, layout: str(v, 'layout', 'side-r'), kw: str(v, 'kwStyle', 'block') as KitTextStyle, em: str(v, 'emStyle', 'quote') as KitTextStyle,
    keyword: str(v, 'keyword', ''), point: str(v, 'point', ''), mg: str(v, 'mg', 'bars') as KitMgKind, enter: str(v, 'matEnter', 'slideR') as KitMatEnter,
    items: [], value: '', chapter: 0, card: -1
  }
  const rows = str(v, 'kits', '').split(/\n|;/).map((line) => line.split('|').map((x) => x.trim())).filter((c) => c.length && c[0] !== '' && Number.isFinite(Number(c[0])))
  if (!rows.length) return [def]
  return rows.map((c) => ({
    sec: Math.max(0, Number(c[0])),
    layout: c[1] && KIT_LAYOUTS.some((l) => l.id === c[1]) ? c[1] : def.layout,
    kw: (c[2] && TEXT_IDS.has(c[2]) ? c[2] : def.kw) as KitTextStyle,
    em: (c[3] && TEXT_IDS.has(c[3]) ? c[3] : def.em) as KitTextStyle,
    keyword: c[4] ?? def.keyword,
    point: c[5] ?? def.point,
    mg: (c[6] && MG_IDS.has(c[6]) ? c[6] : def.mg) as KitMgKind,
    enter: (c[7] && ENTER_IDS.has(c[7]) ? c[7] : def.enter) as KitMatEnter,
    items: (c[8] ?? '').split('/').map((x) => x.trim()).filter(Boolean),
    value: c[9] ?? '',
    chapter: 0,
    card: c[10] !== undefined && c[10] !== '' && Number.isInteger(Number(c[10])) ? Number(c[10]) : -1
  })).sort((a, b) => a.sec - b.sec).map((r, i, all) => ({ ...r, chapter: all.slice(0, i + 1).filter((x) => x.layout === 'chapter').length }))
}

type PainterTools = { snapshot: (slot: string, work: HTMLCanvasElement) => HTMLCanvasElement | null; image: (path: string) => CanvasImageSource | null }
type PainterItem = { face?: Box; time?: number; duration?: number; clipId?: string }
const SLOT_KEYS = ['img', 'img2', 'img3', 'img4']

function sceneOf(v: MotionValues, row: KitRow, age: number, th: KitTheme, host: KitImage | null, mats: Array<KitImage | null>, t: number, sub: string, hostSrc?: Box, cards: readonly KitCard[] = [], hostFace?: Box): KitScene {
  const inSec = Math.max(0.05, num(v, 'inSec', 0.6))
  const p = c01(age / inSec)
  // 章节页：关键词是章节标题本身（画在标题区），关键词区只放副标题，免得同一句写两遍
  const chapter = row.layout === 'chapter'
  return {
    theme: th, layout: kitLayout(row.layout), t, host, hostFace, mats, ...(hostSrc ? { hostSrc } : {}),
    ...(row.keyword && !chapter ? { keyword: { style: row.kw, text: row.keyword, p } } : {}),
    ...(row.point ? { point: { style: row.em, text: row.point, p: c01((age - inSec * 0.4) / inSec) } } : {}),
    // 章节号：第几个章节页（从面板的章节编号起数）
    title: { num: String((Number(str(v, 'chapterNum', '01')) || 1) + Math.max(0, row.chapter - 1)).padStart(2, '0'), text: row.keyword || str(v, 'chapterText', '这一章讲什么') },
    mg: { kind: row.mg, p: c01(age / (inSec * 2)), data: { title: str(v, 'mgTitle', ''), items: row.items.length ? row.items : str(v, 'mgItems', '').split(/[|，,]/).map((x) => x.trim()).filter(Boolean), ...(row.value ? { value: row.value, label: '' } : {}) } },
    matEnter: { kind: row.enter, p: c01(age / (inSec * 1.2)) },
    ...(row.card >= 0 && cards[row.card] ? { card: { card: cards[row.card] as KitCard, p: c01(age / (inSec * 1.6)) } } : {}),
    ...(v.caption === true && sub ? { caption: { kind: str(v, 'captionStyle', 'ink') as KitCaption, text: sub.replace(/\*\*/g, '') } } : {})
  }
}

export function paintStyleKit(work: HTMLCanvasElement, ctx: Ctx, _box: Box, item: PainterItem, v: MotionValues, tools: PainterTools): void {
  // 套件画满整个画面（和底板一样用工作画布的尺寸）：box 是口播片段自己的框，横素材放进竖屏时只是中间一条
  const W = work.width, H = work.height
  const box: Box = { x: 0, y: 0, w: W, h: H }
  const t = item.time ?? 0
  const th = kitTheme(str(v, 'theme', 'e1s10'))
  const snap = tools.snapshot('kitHost', work) as KitImage | null
  const hostSrc = snap ? hostContent(snap as unknown as HTMLCanvasElement, item.clipId) : undefined
  const hostFace = hostSrc && item.face ? hostFocus(item.face, hostSrc, _box).measured : undefined
  const mats = SLOT_KEYS.map((k) => (typeof v[k] === 'string' && v[k] ? (tools.image(v[k] as string) as KitImage | null) : null)).filter(Boolean) as KitImage[]
  const cards = parseCards(v)
  // 只有卡片、没有分段编排（三维动效 风格19）：按时间取卡；有 kits 时卡片由 kits 每行的卡片序号引用
  if (cards.length && !str(v, 'kits', '')) {
    const ms = t * 1000
    let ci = 0
    for (let i = 0; i < cards.length; i += 1) if ((cards[i] as KitCard).startMs <= ms + 1e-6) ci = i
    const cd = cards[ci] as KitCard
    const age = Math.max(0, ms - cd.startMs) / 1000
    const inSec = Math.max(0.1, num(v, 'inSec', 0.6))
    const sub = typeof v.__sub === 'string' ? v.__sub.replace(/\*\*/g, '') : ''
    const trans = Math.max(0, num(v, 'transSec', 0.5))
    const prevCard = ci > 0 ? (cards[ci - 1] as KitCard) : undefined
    // Earlier projects handed off at the start of the next card. Newly split
    // cards leave on their own span, so editing a title affects its exit too.
    const leave = prevCard && !prevCard.exitBeforeCut ? trans * 0.45 : 0
    const next = cards[ci+1]
    const span = Math.max(.01, ((next?.startMs ?? cd.endMs) - cd.startMs) / 1000)
    const exit = cd.exitBeforeCut && next ? Math.min(trans * .45, span * .28) : 0
    const q = exit > 0 ? c01(1 - (span - age) / exit) : 0
    const enter = cd.exitBeforeCut ? Math.min(inSec * 1.6, span * .62) : inSec * 1.6
    const handoff = prevCard && age < leave ? { card: prevCard, q: age / leave } : undefined
    ctx.save(); ctx.translate(box.x, box.y)
    paintKitScene(ctx, W, H, {
      theme: th, layout: kitLayout(str(v, 'layout', 'host-center')), t, host: snap, hostFace, mats, ...(hostSrc ? { hostSrc } : {}),
      card: { card: cd, p: c01((age - leave) / enter), q, ...(handoff ? { prev: handoff } : {}) },
      ...(cd.side?.[0] ? { keyword: { style: (str(v, 'kwStyle', 'badge')) as KitTextStyle, text: cd.side[0], p: c01(age / inSec) } } : {}),
      ...(cd.side?.[1] ? { point: { style: (str(v, 'emStyle', 'sticky')) as KitTextStyle, text: cd.side[1], p: c01((age - inSec * 0.4) / inSec) } } : {}),
      ...(v.caption === true && sub ? { caption: { kind: str(v, 'captionStyle', 'card') as KitCaption, text: sub } } : {})
    })
    ctx.restore()
    return
  }
  const rows = parseKitRows(v)
  let idx = 0
  for (let i = 0; i < rows.length; i += 1) if ((rows[i] as KitRow).sec <= t) idx = i
  const row = rows[idx] as KitRow
  const age = t - row.sec
  const sub = typeof v.__sub === 'string' ? v.__sub : ''
  const transSec = Math.max(0, num(v, 'transSec', 0.5))
  ctx.save()
  ctx.translate(box.x, box.y)
  if (idx > 0 && age < transSec && typeof document !== 'undefined') {
    const prev = rows[idx - 1] as KitRow
    const mk = (): HTMLCanvasElement => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c }
    const A = mk(), B = mk()
    paintKitScene(A.getContext('2d') as Ctx, W, H, sceneOf(v, prev, t - prev.sec, th, snap, mats, t, sub, hostSrc, cards, hostFace))
    paintKitScene(B.getContext('2d') as Ctx, W, H, sceneOf(v, row, age, th, snap, mats, t, sub, hostSrc, cards, hostFace))
    drawKitTransition(ctx, str(v, 'transition', 'fade') as KitTransition, W, H, A, B, age / Math.max(0.01, transSec), th)
  } else paintKitScene(ctx, W, H, sceneOf(v, row, age, th, snap, mats, t, sub, hostSrc, cards, hostFace))
  ctx.restore()
}

/** cardsJson：planKitCards 的结果（JSON 数组），引擎按时间取当前那张 */
function parseCards(v: MotionValues): KitCard[] {
  const raw = typeof v.cardsJson === 'string' ? v.cardsJson.trim() : ''
  if (!raw) return []
  try { const a = JSON.parse(raw) as KitCard[]; return Array.isArray(a) ? a.filter((c) => c && typeof c.startMs === 'number' && typeof c.kind === 'string') : [] } catch { return [] }
}

const opt = (list: ReadonlyArray<readonly [string, string]>): Array<{ value: string; label: string }> => list.map(([value, label]) => ({ value, label }))
function kitParams(family: 1 | 2 | 7): MotionParamDef[] {
  // 显示条件：分段编排 / 字幕卡片写了的时候各段会换排版，下面这些都可能用上，所以「写了 kits 或 cardsJson」也算满足
  const seg = [{ key: 'kits', not: [''] }, { key: 'cardsJson', not: [''] }]
  const ofLayouts = (ids: string[]) => ({ whenAny: [{ key: 'layout', is: ids }, ...seg] })
  const withRole = (role: string) => KIT_LAYOUTS.filter((l) => [...l.land, ...l.port].some((r) => r.role === role)).map((l) => l.id)
  const themes = KIT_THEMES.filter((t) => (family === 1 ? t.key.startsWith('e1') : family === 2 ? t.key.startsWith('e2') : t.key.startsWith('e7')))
  return [
    { key: 'theme', label: '风格主题', type: 'select', group: 'look', default: themes[0]?.key ?? 'e1s10', options: themes.map((t) => ({ value: t.key, label: t.name })) },
    { key: 'cardsJson', label: '字幕 MG 卡片（编排工具写入）', type: 'text', group: 'anim', default: '', hidden: true },
    { key: 'kits', label: '分段编排（一行一段：秒|排版|关键词排版|重点句排版|关键词|重点句|MG|素材入场）', type: 'text', group: 'anim', default: '' },
    { key: 'layout', label: '画面排版', type: 'select', group: 'look', default: family === 7 ? 'host-center' : 'side-r', options: KIT_LAYOUTS.map((l) => ({ value: l.id, label: l.name })) },
    { key: 'kwStyle', label: '关键词排版', type: 'select', group: 'look', default: family === 7 ? 'badge' : 'block', options: opt(KIT_TEXT_STYLES), whenAny: [{ key: 'keyword', not: [''] }, ...seg] },
    { key: 'emStyle', label: '重点句排版', type: 'select', group: 'look', default: family === 7 ? 'sticky' : 'quote', options: opt(KIT_TEXT_STYLES), whenAny: [{ key: 'point', not: [''] }, ...seg] },
    { key: 'keyword', label: '关键词', type: 'text', group: 'look', default: '' },
    { key: 'point', label: '重点句', type: 'text', group: 'look', default: '' },
    { key: 'mg', label: 'MG 演示', type: 'select', group: 'look', default: 'bars', options: opt(KIT_MG), ...ofLayouts(withRole('mg')) },
    { key: 'mgTitle', label: 'MG 标题', type: 'text', group: 'look', default: '', ...ofLayouts(withRole('mg')) },
    { key: 'mgItems', label: 'MG 条目（逗号分隔）', type: 'text', group: 'look', default: '', ...ofLayouts(withRole('mg')) },
    { key: 'matEnter', label: '素材入场', type: 'select', group: 'anim', default: 'slideR', options: opt(KIT_MAT_ENTER), ...ofLayouts(withRole('mat')) },
    { key: 'inSec', label: '入场时长', type: 'range', group: 'anim', min: 0.1, max: 2, step: 0.05, default: 0.6, unit: '秒', whenAny: [{ key: 'keyword', not: [''] }, { key: 'point', not: [''] }, { key: 'layout', is: withRole('mat') }, ...seg] },
    { key: 'transition', label: '段间转场', type: 'select', group: 'anim', default: 'fade', options: opt(KIT_TRANSITIONS), whenAny: [{ key: 'kits', has: '\n' }] },
    { key: 'transSec', label: '转场时长（段间转场 / 换卡交接）', type: 'range', group: 'anim', min: 0, max: 1.5, step: 0.05, default: 0.5, unit: '秒', whenAny: [{ key: 'kits', has: '\n' }, { key: 'cardsJson', not: [''] }] },
    { key: 'chapterNum', label: '章节编号', type: 'text', group: 'look', default: '01', ...ofLayouts(withRole('title')) },
    { key: 'chapterText', label: '章节标题', type: 'text', group: 'look', default: '这一章讲什么', ...ofLayouts(withRole('title')) },
    { key: 'caption', label: '由效果画字幕', type: 'toggle', group: 'look', default: false },
    { key: 'captionStyle', label: '字幕样式', type: 'select', group: 'look', default: 'ink', options: opt(KIT_CAPTIONS), when: [{ key: 'caption', is: [true] }] },
    ...SLOT_KEYS.map((key, i): MotionParamDef => ({ key, label: '素材 ' + (i + 1), type: 'image', group: 'look', default: '' }))
  ]
}

export const KIT_EFFECTS = [
  { id: 'fx-eb1-kit', name: '人物聚焦·风格套件', category: 'eb1' as const, durationFrames: 300, params: kitParams(1) },
  { id: 'fx-eb2-kit', name: '人像排版·风格套件', category: 'eb2' as const, durationFrames: 300, params: kitParams(2) },
  // 三维动效 风格19 真人口播版：口播视频铺在下面，主播居中，按字幕每 1–3 句换一张 MG 卡片
  { id: 'fx-eb7-kit', name: '三维动效·纸绘主播（真人口播）', category: 'eb1' as const, durationFrames: 300, params: kitParams(7) }
]
