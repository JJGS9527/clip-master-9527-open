/**
 * 视频效果「多层版式」第十二批：第十五种剪辑风格「多米诺」（fx-eb3-domino）。
 *
 * 照一张展览海报提炼：白纸上一排高饱和的长卡片（玫红、荧光绿、柠檬黄、淡紫、薄荷绿），像多米诺骨牌一样一张靠着一张斜倒着，
 * 每张卡片的上半截是一块方照片；右上角一个粗体的小写标题和日期，左上角几行小字。
 *
 * 整条片子是一排多米诺：
 * - 每来一句字幕，倒着的骨牌**从右到左一张张立起来**，立正时带一点回弹；这句说完，从右边开始一张张倒回去，等下一句；
 * - 每张卡片顶上一块矩形遮罩，里面都是同一个主画面，按卡片的颜色加一层很轻的滤镜：卡片颜色在色轮上的对面那个颜色（绿卡片 → 品红滤镜）；
 * - 字幕拆成每张卡 2–3 个字，放在卡片顶边的垂直线上（卡片正上方）：卡片立起来之前字是 0，立起来的过程中跟着回弹一起长到正常大小；
 * - 字的上面是一块带圆角的素材框（图片 / 视频 / MG / 动效视频，或者带底的关键词 / 重点句），也跟着骨牌的回弹弹出来。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { paintSpeaker } from './hostFraming'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { easeBack, easeInOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { cardShows, drawCardShow, drawGroup, groupAt, showsOf } from './fxEb3lShows'
import { trySubFx } from './fxEb3Subs'
import { B, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, sec, setFont, timeOf, type Box, type Ctx, type FxItem } from './fxWgKit'

const PALETTE = ['#ff5cc8', '#d6f53a', '#ffe83b', '#e9a8f2', '#7fe8cc', '#ff8a4c']

export const EB3L_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-domino',
    name: '多米诺（整片：一排多米诺卡片每句字幕从右到左立起来，卡片顶上是加了对面色滤镜的主画面，字幕每张卡 2–3 个字，上面一块圆角素材框）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('colors', '卡片颜色（逗号分隔，轮着用）', PALETTE.join(',')),
      R('tint', '卡片顶上主画面的对面色滤镜浓度（很轻）', 'look', 0, 0.6, 0.01, 0.16),
      R('per', '每张卡几个字', 'look', 2, 3, 1, 3),
      R('cards', '一排至少几张骨牌（字少的句子字放中间几张）', 'look', 3, 7, 1, 5),
      R('cardH', '卡片高（占画面高）', 'transform', 0.2, 0.42, 0.005, 0.3),
      Sel('show', '素材框怎么展示', 'anim', 'auto', [
        ['auto', '自动（挨得近的几张算一组，一组一种，轮着换）'],
        ['pop', '单张弹出'],
        ['carousel', '左右轮播（新的从右边滑进来，两边露出上一张 / 下一张）'],
        ['drawer', '上下抽屉（新的从上面抽下来，旧的收成窄条）'],
        ['stack', '叠放（新的掉下来压在最上面）'],
        ['fan', '扇形（像手里的牌一样扇开）'],
        ['cards', '每张骨牌上面一块（跟着骨牌立起来）']
      ]),
      T('modes', '每张素材单独指定展示方式（逗号分隔，按素材顺序；空着的跟上面）', ''),
      T('notes', '带底的字卡（「秒[@方式] 文字」用 | 分隔，/ 换行；和素材排在一起轮着出；字前面加 % = 大数字卡（数字/说明）、> = 清单卡、" = 金句卡、= = 对比卡（左/右））', ''),
      T('title', '右上角的粗体标题（空 = 不要）', 'domino!'),
      T('date', '标题下面几行（| 分行）', ''),
      T('info', '左上角几行小字（| 分行）', ''),
      B('subs', '字幕拆到骨牌上（收时间线上的字幕，字幕层不再单独画）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（素材位：在字的上面弹出来，按素材起点）`)),
      sec(R('hold', '一张素材 / 字卡最多停多久', 'anim', 0.8, 8, 0.01, 2.8)),
      sec(R('stand', '一张骨牌立起来用时', 'anim', 0.2, 1, 0.01, 0.42))
    ]
  }
]

export const EB3L_IDS: ReadonlySet<string> = new Set(EB3L_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

// ── 颜色：色轮对面 ───────────────────────────────────────────────────

function rgb(hex: string): [number, number, number] {
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i)
  if (!m) return [200, 200, 200]
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
/** 色轮上对面的颜色（色相 + 180°，饱和度、亮度不变） */
function complement(hex: string): string {
  const [r, g, b] = rgb(hex).map((x) => x / 255)
  const mx = Math.max(r, g, b)
  const mn = Math.min(r, g, b)
  const l = (mx + mn) / 2
  const d = mx - mn
  let h = 0
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  if (d !== 0) {
    if (mx === r) h = ((g - b) / d) % 6
    else if (mx === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
  }
  h = (h * 60 + 180 + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [rr, gg, bb] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  const to = (v: number): number => Math.round(clamp((v + m) * 255, 0, 255))
  return `rgb(${to(rr)},${to(gg)},${to(bb)})`
}

// ── 字幕拆成骨牌 ─────────────────────────────────────────────────────

/** 每张卡 2–3 个字：中文按字数切，英文 / 数字一个词算一个整体（不从中间切开）；最多 7 张 */
/**
 * 拆到骨牌上：按 per 拆出来不够 minCards 张时，把字平均摊到 minCards 张上（不会出现「比如这 / 支豆沙 / 色」这种前满后空），
 * 字比骨牌还少就一张一个字、放在中间那几张。
 */
function spreadChunks(text: string, per: number, minCards: number): string[] {
  const base = chunksOf(text, per)
  if (base.length >= minCards) return base
  const toks = text.replace(/\*\*/g, '').match(/[A-Za-z0-9%.]+|\S/g) ?? []
  if (toks.length <= minCards) return toks
  const out: string[] = []
  let k = 0
  for (let i = 0; i < minCards; i += 1) {
    const take = Math.round(((i + 1) * toks.length) / minCards) - k
    out.push(toks.slice(k, k + take).join(''))
    k += take
  }
  return out.filter(Boolean)
}

function chunksOf(text: string, per: number): string[] {
  const toks = text.replace(/\*\*/g, '').match(/[A-Za-z0-9%.]+|\S/g) ?? []
  const out: string[] = []
  let cur = ''
  let n = 0
  for (const tk of toks) {
    const w = /^[A-Za-z0-9%.]+$/.test(tk) ? Math.max(1, Math.ceil(tk.length / 3)) : 1
    if (n + w > per && cur) {
      out.push(cur)
      cur = ''
      n = 0
    }
    cur += tk
    n += w
  }
  if (cur) out.push(cur)
  // 太多张就两两合并（最多 7 张）
  while (out.length > 7) {
    const merged: string[] = []
    for (let i = 0; i < out.length; i += 2) merged.push(out[i] + (out[i + 1] ?? ''))
    out.splice(0, out.length, ...merged)
  }
  return out
}

// ── fx-eb3-domino ───────────────────────────────────────────────────

function paintDomino(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-domino', work)
  if (!snap) return
  const face = faceRect(item, box, null)
  const colors = wstr(v, 'colors', PALETTE.join(',')).split(',').map((s) => s.trim()).filter((s) => /^#?[0-9a-f]{6}$/i.test(s))
  const pal = colors.length ? colors.map((c) => (c.startsWith('#') ? c : `#${c}`)) : PALETTE
  const tint = clamp(wnum(v, 'tint', 0.16), 0, 1)
  const per = clamp(Math.round(wnum(v, 'per', 3)), 1, 4)
  const stand = clamp(wnum(v, 'stand', 0.42), 0.15, 1.5)
  // 这一句字幕（引擎收进来的），拆成骨牌；没字幕时一排 5 张倒着
  const sub = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').trim() : ''
  const subT = Math.max(0, wnum(v, '__subT', 0))
  const subD = Math.max(0.3, wnum(v, '__subD', 2))
  // 一排至少 minCards 张，最多 7 张
  const minCards = clamp(Math.round(wnum(v, 'cards', 5)), 3, 7)
  const chunks = sub ? spreadChunks(sub, per, minCards) : []
  const n = Math.max(chunks.length, minCards)
  const lead = Math.floor((n - chunks.length) / 2)
  const textOf = (i: number): string => chunks[i - lead] ?? ''
  // 骨牌的尺寸：一排占画面宽 0.9（横屏 0.7），卡片宽高比 1 : 1.75，高不超过 cardH
  let ch = H * clamp(wnum(v, 'cardH', 0.3), 0.1, 0.6)
  let cw = ch / 1.75
  const gapK = 0.26
  const rowW = W * (land ? 0.72 : 0.94)
  if (n * cw * (1 + gapK) > rowW) {
    cw = rowW / (n * (1 + gapK))
    ch = cw * 1.75
  }
  const gap = cw * gapK
  const total = n * cw + (n - 1) * gap
  const x0 = (W - total) / 2
  const base = H * (land ? 0.9 : 0.88)
  // 倒着的角度：每张靠在左边那张身上（最左边那张倒得最平）
  const lean = -Math.asin(clamp((cw + gap) / ch, 0, 0.98)) - 0.18
  // 立起来：从右到左，每张晚 0.09 秒；这句最后 0.35 秒从右往左一张张倒回去
  const angOf = (i: number): { ang: number; k: number } => {
    if (!sub) return { ang: i === 0 ? -1.35 : lean, k: 0 }
    const order = n - 1 - i
    const k = clamp01((subT - 0.05 - order * 0.09) / stand)
    const up = easeBack(k, 2.2)
    const fallStart = subD - 0.35 + order * 0.04
    const fall = easeInOut(clamp01((subT - fallStart) / 0.22))
    const rest = i === 0 ? -1.35 : lean
    const a = rest * (1 - clamp(up, 0, 1.12)) * (1 - fall) + rest * fall
    return { ang: a, k: k * (1 - fall) }
  }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  // 海报字：右上角粗体标题 + 日期，左上角几行小字
  const title = wstr(v, 'title', 'domino!').trim()
  if (title) {
    setFont(ctx, S * 0.075, { family: 'sans', weight: 900 })
    ctx.fillStyle = '#111111'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'top'
    ctx.fillText(title, W * 0.94, H * 0.04)
    const date = wstr(v, 'date', '').split('|').map((s) => s.trim()).filter(Boolean)
    date.forEach((s, i) => {
      setFont(ctx, S * 0.032, { family: 'sans', weight: 700 })
      ctx.fillText(s, W * 0.94, H * 0.04 + S * 0.1 + i * S * 0.042)
    })
  }
  const info = wstr(v, 'info', '').split('|').map((s) => s.trim()).filter(Boolean)
  info.forEach((s, i) => {
    setFont(ctx, S * 0.022, { family: 'sans', weight: i === 0 ? 800 : 600 })
    ctx.fillStyle = '#111111'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText(s, W * 0.06, H * 0.045 + i * S * 0.03)
  })

  // 字号：最长那一张的字要放进「卡宽 + 缝」里，相邻两张的字不碰到
  const longest = Math.max(1, ...chunks.map((c) => Array.from(c).length))
  const textSize = Math.min(S * 0.075, ((cw + gap) * 0.9) / longest)
  const textY = base - ch - textSize * 0.9
  // subFx 选了 native 以外的：骨牌上的分段字不画，改由 trySubFx 画整句（见骨牌循环后面）
  const fxMode = wstr(v, 'subFx', 'native')
  const fxOn = Boolean(fxMode) && fxMode !== 'native'
  // 素材框：字的上面那块（标题下面到字的上沿），几种展示方式见 fxEb3lShows.ts
  const hold = clamp(wnum(v, 'hold', 2.8), 0.5, 10)
  const shows = showsOf(v, tools.image, hold)
  const area: Box = { x: W * 0.04, y: H * 0.17, w: W * 0.92, h: Math.max(H * 0.1, textY - textSize * 0.9 - S * 0.03 - H * 0.17) }
  const grp = groupAt(shows, t)
  if (grp && grp.items[grp.items.length - 1].mode !== 'cards') drawGroup(ctx, grp, t, area, S, stand, land)
  // cards 方式：骨牌画完以后挂到各自的字上面（这里先记下每张骨牌的位置和立起来的进度）
  const perCard = cardShows(shows, t, n, Math.floor(n / 2))
  const cardTops: Array<{ x: number; up: number }> = []

  // 骨牌：从左往右画（右边的压在左边那张靠着的身上）
  for (let i = 0; i < n; i += 1) {
    const color = pal[i % pal.length]
    const { ang, k } = angOf(i)
    const px = x0 + i * (cw + gap)
    ctx.save()
    // 以右下角为轴往左倒（多米诺往左倒）：先挪到轴，转，再按卡片坐标画
    ctx.translate(px + cw, base)
    ctx.rotate(ang)
    ctx.translate(-cw, -ch)
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.16)'
    ctx.shadowBlur = S * 0.02
    ctx.shadowOffsetX = S * 0.004
    ctx.shadowOffsetY = S * 0.006
    ctx.fillStyle = color
    ctx.fillRect(0, 0, cw, ch)
    ctx.restore()
    // 顶上那块矩形遮罩：主画面（每张都一样，按人脸取景）+ 对面色的轻滤镜
    const m = cw * 0.1
    const mw = cw - m * 2
    const mh = mw * 1.0
    ctx.save()
    ctx.beginPath()
    ctx.rect(m, m, mw, mh)
    ctx.clip()
    paintSpeaker(ctx, snap, box, face, { x:m, y:m, w:mw, h:mh }, .48, .7)
    if (tint > 0.001) {
      // 很轻的一层：柔光叠对面色 + 一点点平铺（人脸还是人脸的颜色，只是偏一点色）
      ctx.globalCompositeOperation = 'soft-light'
      ctx.globalAlpha = Math.min(1, tint * 1.6)
      ctx.fillStyle = complement(color)
      ctx.fillRect(m, m, mw, mh)
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = tint * 0.25
      ctx.fillRect(m, m, mw, mh)
      ctx.globalAlpha = 1
    }
    ctx.restore()
    // 卡片下面一个白色小号码
    setFont(ctx, cw * 0.11, { family: 'sans', weight: 800 })
    ctx.fillStyle = 'rgba(255,255,255,0.95)'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'bottom'
    ctx.fillText(String(i + 1).padStart(2, '0'), m, ch - m * 0.8)
    ctx.restore()
    // 字：卡片顶边中点的正上方（竖直方向，不跟着卡片转），大小 = 立起来的进度（跟回弹同步）
    const word = textOf(i)
    // 卡片顶边中点这一刻的位置
    const ca = Math.cos(ang)
    const sa = Math.sin(ang)
    const tx = px + cw + (-cw / 2) * ca - -ch * sa
    const ty = base + (-cw / 2) * sa + -ch * ca
    const upK = clamp(easeBack(k, 2.2), 0, 1.15)
    cardTops.push({ x: tx, up: upK })
    if (sub && word && !fxOn) {
      const up = upK
      if (up > 0.01) {
        ctx.save()
        ctx.translate(tx, Math.min(ty, base - ch) - textSize * 0.9)
        ctx.scale(up, up)
        setFont(ctx, textSize, { family: 'douyin', weight: 900 })
        let s2 = textSize
        const tw = ctx.measureText(word).width
        if (tw > (cw + gap) * 0.92) s2 *= ((cw + gap) * 0.92) / tw
        setFont(ctx, s2, { family: 'douyin', weight: 900 })
        ctx.fillStyle = '#111111'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(word, 0, 0)
        ctx.restore()
      }
    }
  }
  // 选了别的字幕动画：不再一张骨牌顶一段字，整句画在骨牌上面那一行（中线 = 原来字的高度 textY；骨牌照样立起来 / 倒下去）
  if (fxOn) trySubFx(ctx, v, { x: W * 0.04, y: textY - textSize * 1.5, w: W * 0.92, h: textSize * 3 }, { fg: '#111111', hl: pal[0], stroke: '#ffffff', family: 'douyin', weight: 900, size: textSize })
  // cards 方式：每张骨牌字的上面一块，跟着那张骨牌立起来 / 倒下去（没字幕时骨牌倒着，块也不出来）
  const cardBottom = textY - textSize * 0.75 - S * 0.012
  for (const [ci, s] of perCard) {
    const top = cardTops[ci]
    if (!top) continue
    drawCardShow(ctx, s, top.x, cardBottom, (cw + gap) * 0.94, Math.min(area.h, (cw + gap) * 1.3), sub ? top.up : 0, t, S)
  }
  ctx.restore()
}

export const EB3L_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-domino': paintDomino
}

/** 效果面板缩略图：一排斜倒的彩色卡片 */
export function paintEb3lThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3L_IDS.has(id)) return false
  const W = width
  const H = height
  ctx.save()
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  const n = 5
  const cw = W * 0.14
  const ch = cw * 1.75
  for (let i = 0; i < n; i += 1) {
    ctx.save()
    ctx.translate(W * 0.12 + i * cw * 1.3 + cw, H * 0.85)
    ctx.rotate(i === n - 1 ? 0 : -0.5 + i * 0.08)
    ctx.fillStyle = PALETTE[i]
    ctx.fillRect(-cw, -ch, cw, ch)
    ctx.fillStyle = '#9a9a9a'
    ctx.fillRect(-cw * 0.9, -ch * 0.94, cw * 0.8, cw * 0.8)
    ctx.restore()
  }
  setFont(ctx, H * 0.12, { family: 'sans', weight: 900 })
  ctx.fillStyle = '#111111'
  ctx.textAlign = 'right'
  ctx.textBaseline = 'top'
  ctx.fillText('domino!', W * 0.94, H * 0.06)
  ctx.restore()
  return true
}
