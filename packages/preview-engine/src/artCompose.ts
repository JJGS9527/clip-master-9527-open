/**
 * 中文花字的可组合排版系统。
 *
 * ── 为什么要这一层 ──
 *
 * 上一版用的是「12 种板式枚举」（pill / comic / burst / ...），结果是同一个分类里
 * 十几条文案全落在 comic 上，只换颜色字号 —— 看上去就是一个模板刷出来的。
 * 板式是枚举，条目数远多于枚举值，重复是必然的。
 *
 * 真实短视频花字的多样性不来自「板式种类」，而来自几个独立维度的**组合**：
 *
 *   排版（字怎么摆） × 字面（字长什么样） × 装饰（周围有什么）
 *
 * 所以这里把三者拆开，各自可独立选择。5 种排版 × 8 种字面 × 10 种装饰 = 400 种组合，
 * 足够让几百条文案贴纸各不相同，而且新增一种维度值就能成倍扩充。
 *
 * emoji 配图走 `emojiArt`，中文排版自己做 —— 开源资源里有通用 emoji，没有中文花字。
 */

import { drawEmoji } from './emojiArt'
import {
  alpha,
  burstPath,
  darken,
  lighten,
  luma,
  paintRays,
  paintShape,
  paintStroke,
  paintText,
  roundRectPath,
  stickerFont,
  sweepFill,
  type PathFn
} from './paintKit'
import type { StickerArt, StickerArtCtx } from './stickerArt'

/* ══════════════════ 维度一：排版 ══════════════════ */

export type Layout =
  /** 单行横排 */
  | 'row'
  /** 整体倾斜 */
  | 'tilt'
  /** 逐字错落：每个字上下错开并微旋，手贴感 */
  | 'scatter'
  /** 首字放大，其余缩小跟在后面 */
  | 'lead'
  /** 竖排（每字一行） */
  | 'column'
  /** 两行拆分：按字数对半折行 */
  | 'stack'

/** 一个字的摆放结果 */
type Glyph = { ch: string; x: number; y: number; size: number; rot: number }

/**
 * 按排版算出每个字的位置。size 单位是相对 u 的比例。
 *
 * `track` 是额外字距（相对字号）。**带宽描边的字面必须给它留出空间** ——
 * comic 的外层描边宽度是字号的 17%，向字外扩张一半，光按 measureText 的字宽排字，
 * 相邻两字的描边会互相盖住，整行糊成一团。
 */
function layoutGlyphs(
  ctx: CanvasRenderingContext2D,
  text: string,
  u: number,
  base: number,
  layout: Layout,
  track = 0
): { glyphs: Glyph[]; w: number; h: number } {
  const chars = [...text]
  const gap = u * base * track
  const adv = (s: number, ch: string): number => {
    ctx.font = stickerFont(u * s, 900)
    return ctx.measureText(ch).width + gap
  }

  if (layout === 'column') {
    // 分层绘制后描边不再互相压盖，行距 1.18 倍字号就够（以前逐字描边要 1.45 倍才不粘连）
    const step = u * base * (1.18 + track)
    const glyphs = chars.map((ch, i) => ({
      ch,
      x: 0,
      y: (i - (chars.length - 1) / 2) * step,
      size: base,
      rot: 0
    }))
    return { glyphs, w: u * base, h: step * chars.length }
  }

  if (layout === 'stack') {
    // 对半折行，长的一半在上
    const cut = Math.ceil(chars.length / 2)
    const rows = [chars.slice(0, cut), chars.slice(cut)]
    // 同 column：分层绘制后两行描边在字面下融合，1.24 倍行距即可
    const rowH = u * base * (1.24 + track)
    const glyphs: Glyph[] = []
    rows.forEach((row, ri) => {
      const widths = row.map((ch) => adv(base, ch))
      const total = widths.reduce((a, b) => a + b, 0)
      let cursor = -total / 2
      row.forEach((ch, ci) => {
        glyphs.push({
          ch,
          x: cursor + widths[ci] / 2,
          y: (ri - (rows.length - 1) / 2) * rowH,
          size: base,
          rot: 0
        })
        cursor += widths[ci]
      })
    })
    const maxW = Math.max(
      ...rows.map((row) => row.reduce((a, ch) => a + adv(base, ch), 0))
    )
    return { glyphs, w: maxW, h: rowH * rows.length }
  }

  if (layout === 'lead') {
    // 首字放大到 1.5 倍，其余按基准
    const leadSize = base * 1.5
    const restSize = base * 0.88
    const leadW = adv(leadSize, chars[0] ?? '')
    const restW = chars.slice(1).reduce((a, ch) => a + adv(restSize, ch), 0)
    const total = leadW + restW + u * base * 0.06
    let cursor = -total / 2
    const glyphs: Glyph[] = []
    chars.forEach((ch, i) => {
      const s = i === 0 ? leadSize : restSize
      const cw = adv(s, ch)
      glyphs.push({ ch, x: cursor + cw / 2, y: i === 0 ? 0 : u * base * 0.08, size: s, rot: 0 })
      cursor += cw + (i === 0 ? u * base * 0.06 : 0)
    })
    return { glyphs, w: total, h: u * leadSize }
  }

  // row / tilt / scatter 都是单行，差别在每字的 y 和 rot
  const widths = chars.map((ch) => adv(base, ch))
  const total = widths.reduce((a, b) => a + b, 0)
  let cursor = -total / 2
  const glyphs = chars.map((ch, i) => {
    const cw = widths[i]
    // scatter 用固定序列而不是随机数：随机会让每帧抖动，固定序列才是「手贴歪了」
    const wob = [0.1, -0.16, 0.06, -0.08, 0.14, -0.05, 0.11, -0.13]
    const y = layout === 'scatter' ? u * base * wob[i % wob.length] : 0
    const rot = layout === 'scatter' ? wob[(i + 3) % wob.length] * 0.6 : 0
    const g = { ch, x: cursor + cw / 2, y, size: base, rot }
    cursor += cw
    return g
  })
  return { glyphs, w: total, h: u * base * 1.3 }
}

/* ══════════════════ 维度二：字面 ══════════════════ */

export type Face =
  /** 纯色 + 亮描边，最通用 */
  | 'solid'
  /** 竖向渐变 */
  | 'grad'
  /** 金属反光 */
  | 'metal'
  /** 霓虹灯管 */
  | 'neon'
  /** 镂空：只有描边没有字面 */
  | 'hollow'
  /** 双色上下分层 */
  | 'duo'
  /** 漫画三层描边 */
  | 'comic'
  /** RGB 故障错位 */
  | 'glitch'

type FaceStyle = { color: string; paper: string; ink: string; edge: string }

/**
 * 每种字面需要的额外字距（相对字号）。
 *
 * ## 为什么现在几乎为 0
 *
 * 以前是逐字「先描边再填充」，后一个字的描边会压到前一个字的字面上，只能靠加大字距
 * （0.15–0.28 个字号）把字隔开 —— 结果所有花字都是「家 人 们 谁 懂」这种稀稀拉拉的排法，
 * 一看就不专业。现在改成**分层绘制**（所有字的外描边 → 所有字的内描边 → 所有字的字面），
 * 相邻字的描边在字面**下面**融成一整圈轮廓，这正是综艺花字那种「一坨」的厚实感，
 * 字距只需要留一点呼吸感。
 */
const FACE_TRACK: Record<Face, number> = {
  comic: 0.03,
  glitch: 0.06,
  metal: 0.03,
  duo: 0.02,
  hollow: 0.08,
  neon: 0.06,
  grad: 0.02,
  solid: 0.02
}

/** 分层绘制的三层：外描边 / 内描边 / 字面 */
type GlyphPass = 'under' | 'mid' | 'top'
const GLYPH_PASSES: readonly GlyphPass[] = ['under', 'mid', 'top']

/**
 * 画一个字的某一层。所有字面处理都在这里分支。
 *
 * 调用方按 `under → mid → top` 把**所有字**的同一层画完再画下一层，
 * 描边才会在字面下面连成一片，而不是一个字的描边盖住邻字。
 */
function paintGlyph(
  ctx: CanvasRenderingContext2D,
  g: Glyph,
  u: number,
  face: Face,
  st: FaceStyle,
  time: number,
  pass: GlyphPass
): void {
  const px = u * g.size
  ctx.save()
  ctx.translate(g.x, g.y)
  if (g.rot) ctx.rotate(g.rot)
  /*
   * 这里的 edgeRatio 语义是「描边宽度占**字号**的比例」，不是 paintText 原本的
   * 「占 unit 的比例」。
   *
   * 原本那套在字号变化时会失控：paintText 里 lineWidth = unit * edgeRatio * 2，
   * 而字号是 unit * size，所以描边/字号 = 2 * edgeRatio / size。
   * size 从 0.36 掉到 0.2 时，同一个 edgeRatio 的相对描边宽度几乎翻倍 ——
   * 长文案（字号自动变小）的描边就把中文笔画间距填满了，整块糊掉。
   *
   * 换算回 paintText 需要的单位：edgeRatio_unit = R * size / 2。
   */
  const at = (s: number, o: Parameters<typeof paintText>[5]): void => {
    const r = o?.edgeRatio
    paintText(ctx, g.ch, 0, 0, u, {
      ...o,
      size: s,
      edgeRatio: r == null ? undefined : (r * s) / 2
    })
  }

  const clear = 'rgba(0,0,0,0)'

  /*
   * 可读性下限。
   *
   * 中文在 20px 以下时笔画间距不足 1px，粗描边会把字腔填平 ——
   * 长文案在面板缩略图里就是这个尺寸。以前这一档**完全放弃描边**，
   * 结果缩略图里的花字全是细细一条平字，和大图判若两个元件（这正是「贴纸看着不专业」的一大来源）。
   * 现在保留一圈**细的深色**轮廓（7% 字号，只占字腔一小半），字面用提亮色，
   * 小尺寸下既认得出字、又还是花字的样子。
   */
  if (px < 20) {
    const flat =
      face === 'metal'
        ? '#ffd76a'
        : face === 'neon'
          ? lighten(st.color, 0.7)
          : face === 'hollow'
            ? lighten(st.color, 0.5)
            : lighten(st.color, 0.28)
    if (pass === 'under') {
      at(g.size, { weight: 900, color: clear, edge: alpha(darken(st.color, 0.72), 0.9), edgeRatio: 0.09, shadow: 1 })
    } else if (pass === 'top') {
      at(g.size, { weight: 900, color: flat, edge: null, shadow: 0, glow: face === 'neon' ? st.color : null })
    }
    ctx.restore()
    return
  }

  if (face === 'comic') {
    /*
     * 三层描边（暗边 + 亮边 + 字面）是综艺花字的标志性效果。
     * 中文笔画密集，字号小的时候两层描边加起来会把字腔填平，所以按实际像素字号分档。
     */
    const dense = px < 26
    if (pass === 'under') {
      if (dense) {
        at(g.size, { weight: 900, color: clear, edge: darken(st.color, 0.62), edgeRatio: 0.12, shadow: 1 })
      } else {
        // 外层暗边占字号 26%，是花字最外那圈厚轮廓；分层绘制后相邻字的暗边连成一整块
        at(g.size, { weight: 900, color: clear, edge: darken(st.color, 0.62), edgeRatio: 0.26, shadow: 1 })
      }
    } else if (pass === 'mid') {
      at(g.size, { weight: 900, color: clear, edge: st.paper, edgeRatio: dense ? 0.07 : 0.13, shadow: 0 })
    } else {
      const grad = ctx.createLinearGradient(0, -px * 0.5, 0, px * 0.5)
      grad.addColorStop(0, lighten(st.color, 0.5))
      grad.addColorStop(0.55, lighten(st.color, 0.12))
      grad.addColorStop(1, st.color)
      at(g.size, { weight: 900, color: grad, edge: null, shadow: 0 })
    }
  } else if (face === 'metal') {
    /*
     * 金属字按字号分档：大字号五段金渐变 + 暗棕内边；小字号两段高亮渐变（五段在几个像素里会退化成土黄）。
     */
    const dense = px < 28
    if (pass === 'under') {
      at(g.size, {
        weight: 900,
        color: clear,
        edge: alpha('#fff6d0', 0.96),
        edgeRatio: dense ? 0.13 : 0.18,
        shadow: 1,
        glow: '#ffc247'
      })
    } else if (pass === 'mid') {
      if (!dense) at(g.size, { weight: 900, color: clear, edge: '#7a4f0a', edgeRatio: 0.055, shadow: 0 })
    } else {
      const gs = px * 0.36
      const metal = ctx.createLinearGradient(0, -gs, 0, gs)
      if (dense) {
        metal.addColorStop(0, '#fff4c2')
        metal.addColorStop(1, '#f7c24e')
      } else {
        metal.addColorStop(0, '#fffdf2')
        metal.addColorStop(0.28, '#ffe89a')
        metal.addColorStop(0.5, '#f6bd4e')
        metal.addColorStop(0.7, '#ffefae')
        metal.addColorStop(1, '#e8ae3c')
      }
      at(g.size, { weight: 900, color: metal, edge: null, shadow: 0 })
    }
  } else if (face === 'neon') {
    if (pass === 'under') {
      at(g.size, { weight: 800, color: clear, edge: st.color, edgeRatio: 0.11, shadow: 0, glow: st.color })
    } else if (pass === 'top') {
      at(g.size, { weight: 800, color: lighten(st.color, 0.8), edge: null, shadow: 0 })
    }
  } else if (face === 'hollow') {
    if (pass === 'under') {
      at(g.size, { weight: 900, color: clear, edge: st.color, edgeRatio: 0.12, shadow: 1, glow: st.color })
    }
  } else if (face === 'duo') {
    if (pass === 'under') {
      at(g.size, { weight: 900, color: clear, edge: st.edge, edgeRatio: 0.14, shadow: 1 })
    } else if (pass === 'top') {
      // 上下两半不同色：裁剪两次
      for (const [half, tint] of [
        [-1, lighten(st.color, 0.4)],
        [1, st.color]
      ] as const) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(-px, half < 0 ? -px : 0, px * 2, px)
        ctx.clip()
        at(g.size, { weight: 900, color: tint, edge: null, shadow: 0 })
        ctx.restore()
      }
    }
  } else if (face === 'glitch') {
    if (pass === 'under') {
      const jit = px * 0.07 + Math.sin(time * 23) * px * 0.03
      for (const [dx, tint] of [
        [-jit, '#22d3ee'],
        [jit, '#ff2a55']
      ] as const) {
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'
        paintText(ctx, g.ch, dx, 0, u, { size: g.size, weight: 900, color: tint, edge: null, shadow: 0, opacity: 0.85 })
        ctx.restore()
      }
    } else if (pass === 'mid') {
      at(g.size, { weight: 900, color: clear, edge: darken(st.color, 0.72), edgeRatio: 0.1, shadow: 0.8 })
    } else {
      at(g.size, { weight: 900, color: st.paper, edge: null, shadow: 0 })
    }
  } else if (face === 'grad') {
    if (pass === 'under') {
      at(g.size, { weight: 900, color: clear, edge: st.edge, edgeRatio: 0.14, shadow: 1 })
    } else if (pass === 'top') {
      const grad = ctx.createLinearGradient(0, -px * 0.45, 0, px * 0.45)
      grad.addColorStop(0, lighten(st.color, 0.5))
      grad.addColorStop(1, darken(st.color, 0.08))
      at(g.size, { weight: 900, color: grad, edge: null, shadow: 0 })
    }
  } else if (pass === 'under') {
    at(g.size, { weight: 900, color: clear, edge: st.edge, edgeRatio: 0.14, shadow: 1 })
  } else if (pass === 'top') {
    at(g.size, { weight: 900, color: st.color, edge: null, shadow: 0 })
  }
  ctx.restore()
}

/* ══════════════════ 维度三：装饰 ══════════════════ */

export type Decor =
  | 'none'
  /** 背后放射线 */
  | 'rays'
  /** 星爆底板 */
  | 'burst'
  /** 胶囊底板 */
  | 'pill'
  /** 方角标签 + 左侧强调条 */
  | 'tag'
  /** 飘带（两端切角） */
  | 'ribbon'
  /** 对话气泡 */
  | 'bubble'
  /** 手写波浪下划线 */
  | 'underline'
  /** 涂鸦圈出 */
  | 'circle'
  /** 漫画网点底 */
  | 'dots'
  /** 色块错位（字后面一块偏移的纯色） */
  | 'offset'
  /** 四角 emoji 环绕 */
  | 'orbit'

/** 装饰画在字之前（底层）。返回是否已经铺了底板（决定字要不要反白）。 */
function paintDecorUnder(
  ctx: CanvasRenderingContext2D,
  decor: Decor,
  u: number,
  box: { w: number; h: number },
  st: FaceStyle,
  a: StickerArtCtx
): void {
  const padX = u * 0.16
  const padY = u * 0.1
  const bw = box.w + padX * 2
  const bh = box.h + padY * 2
  const plate: PathFn = (c) => roundRectPath(c, -bw / 2, -bh / 2, bw, bh, bh / 2)

  if (decor === 'rays') {
    /**
     * 集中线：细、多、长短错落，从字组外沿向外发散。
     *
     * 以前是 14 根又短又粗的楔形（宽 16% 内径），缩略图里看就是一圈零散的三角形，
     * 像坏掉的星爆。漫画集中线的观感来自「细而密」，这里改成 26 根细线、放长、压低不透明度。
     */
    const inner = Math.hypot(bw, bh) * 0.5 * 1.08
    paintRays(ctx, 0, 0, inner, Math.min(inner * 1.45, u * 0.66), 26, alpha(lighten(st.color, 0.35), 0.75), {
      rotate: a.time * 0.08,
      width: 0.05,
      taper: 0.1,
      opacity: 0.36 + a.pulse * 0.16
    })
  } else if (decor === 'burst') {
    /**
     * 星爆底板：尺寸按字组外接圆算（刚好包住字），主色亮面 + 白边。
     *
     * 以前的星爆按「字组宽度 × 0.64」算半径，长文案的星爆比贴纸格子还大、四处出画；
     * 颜色又是主色压暗 30% 再 92% 不透明，成片是一团发暗的酱红色。
     */
    const want = Math.hypot(bw * 0.5, bh * 0.5) * 1.18
    const fit = Math.min(1, (u * 0.62) / Math.max(1e-6, want))
    // 超出上限时星爆本身按上限画；字组由 compose 按字数自动缩小，一般不会超太多
    const outer = want * fit
    const fillGrad = ctx.createRadialGradient(0, -outer * 0.3, outer * 0.1, 0, 0, outer)
    fillGrad.addColorStop(0, lighten(st.color, 0.3))
    fillGrad.addColorStop(1, st.color)
    paintShape(
      ctx,
      (c) => burstPath(c, 0, 0, outer * (1 + a.pulse * 0.03), outer * 0.8, 16, a.time * 0.08, 0.05),
      u,
      { fill: fillGrad, edge: st.paper, edgeRatio: 0.028, shadow: 1 }
    )
  } else if (decor === 'pill') {
    paintShape(ctx, plate, u, {
      fill: sweepFill(ctx, st.color, -bw / 2, -bh / 2, bw / 2, bh / 2),
      edge: st.edge,
      edgeRatio: 0.034,
      shadow: 1,
      sheen: 0.45
    })
  } else if (decor === 'tag') {
    const tag: PathFn = (c) => roundRectPath(c, -bw / 2, -bh / 2, bw, bh, u * 0.05)
    paintShape(ctx, tag, u, {
      fill: sweepFill(ctx, st.color, -bw / 2, -bh / 2, bw / 2, bh / 2),
      edge: st.edge,
      edgeRatio: 0.034,
      shadow: 1,
      sheen: 0.4
    })
    ctx.save()
    tag(ctx)
    ctx.clip()
    ctx.fillStyle = lighten(st.color, 0.55)
    ctx.fillRect(-bw / 2, -bh / 2, u * 0.05, bh)
    ctx.restore()
  } else if (decor === 'ribbon') {
    const cut = bh * 0.34
    paintShape(
      ctx,
      (c) => {
        c.beginPath()
        c.moveTo(-bw / 2 - cut * 0.5, -bh / 2)
        c.lineTo(bw / 2 + cut * 0.5, -bh / 2)
        c.lineTo(bw / 2, 0)
        c.lineTo(bw / 2 + cut * 0.5, bh / 2)
        c.lineTo(-bw / 2 - cut * 0.5, bh / 2)
        c.lineTo(-bw / 2, 0)
        c.closePath()
      },
      u,
      {
        fill: sweepFill(ctx, st.color, -bw / 2, -bh / 2, bw / 2, bh / 2),
        edge: st.edge,
        edgeRatio: 0.032,
        shadow: 1,
        sheen: 0.45
      }
    )
  } else if (decor === 'bubble') {
    const tail = bh * 0.3
    paintShape(
      ctx,
      (c) => {
        roundRectPath(c, -bw / 2, -bh / 2, bw, bh, bh * 0.36)
        c.moveTo(-bw * 0.2, bh / 2 - 1)
        c.lineTo(-bw * 0.3, bh / 2 + tail)
        c.lineTo(-bw * 0.04, bh / 2 - 1)
        c.closePath()
      },
      u,
      {
        fill: sweepFill(ctx, st.color, -bw / 2, -bh / 2, bw / 2, bh / 2),
        edge: st.edge,
        edgeRatio: 0.032,
        shadow: 1,
        sheen: 0.45
      }
    )
  } else if (decor === 'dots') {
    // 漫画网点：斜向排列的小圆，衬在字后面
    ctx.save()
    ctx.globalAlpha *= 0.5
    ctx.fillStyle = alpha(st.color, 0.85)
    const step = u * 0.062
    for (let gy = -bh * 0.6; gy < bh * 0.6; gy += step) {
      const odd = Math.round(gy / step) % 2
      for (let gx = -bw * 0.62 + odd * step * 0.5; gx < bw * 0.62; gx += step) {
        const fade = 1 - Math.abs(gx) / (bw * 0.7)
        if (fade < 0.15) continue
        ctx.beginPath()
        ctx.arc(gx, gy, step * 0.2 * fade, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.restore()
  } else if (decor === 'offset') {
    // 色块错位：字后面一块偏移的纯色，撞色贴纸的常见做法
    ctx.save()
    ctx.globalAlpha *= 0.92
    paintShape(
      ctx,
      (c) => roundRectPath(c, -bw / 2 + u * 0.05, -bh / 2 + u * 0.05, bw, bh, u * 0.04),
      u,
      { fill: st.color, edge: null, shadow: 1 }
    )
    ctx.restore()
    paintShape(ctx, (c) => roundRectPath(c, -bw / 2, -bh / 2, bw, bh, u * 0.04), u, {
      fill: st.paper,
      edge: st.ink,
      edgeRatio: 0.022,
      shadow: 0
    })
  }
}

/** 装饰画在字之后（上层）。 */
function paintDecorOver(
  ctx: CanvasRenderingContext2D,
  decor: Decor,
  u: number,
  box: { w: number; h: number },
  st: FaceStyle,
  a: StickerArtCtx,
  orbitEmoji: string | null
): void {
  if (decor === 'underline') {
    const uw = box.w * 0.56
    const drawn = Math.min(1, a.enter * 1.25)
    const y = box.h * 0.56 + u * 0.04
    paintStroke(
      ctx,
      (c) => {
        c.beginPath()
        for (let i = 0; i <= 24; i += 1) {
          const t = i / 24
          const x = -uw + t * uw * 2
          c.lineTo(x, y + Math.sin(t * Math.PI * 3) * u * 0.022)
          if (i === 0) c.moveTo(x, y)
        }
      },
      u,
      {
        color: st.color,
        width: 0.04,
        edge: st.edge,
        edgeRatio: 0.016,
        shadow: 0.7,
        dash: [uw * 2.2, uw * 2.2],
        dashOffset: uw * 2.2 * (1 - drawn)
      }
    )
  } else if (decor === 'circle') {
    // 涂鸦圈：椭圆画两圈，起止角错开，像手画的。
    // 圈半径要把字完整框进去（0.66 会压在字上），颜色提亮以便和字面区分 ——
    // 同色的圈和字叠在一起会分不开。
    const rx = box.w * 0.78 + u * 0.06
    const ry = box.h * 0.95 + u * 0.04
    const ring = lighten(st.color, 0.34)
    const drawn = Math.min(1, a.enter * 1.2)
    for (let i = 0; i < 2; i += 1) {
      paintStroke(
        ctx,
        (c) => {
          c.beginPath()
          c.ellipse(0, 0, rx * (1 + i * 0.05), ry * (1 + i * 0.07), i * 0.08 - 0.04, -0.4 + i * 0.3, Math.PI * 2 - 0.1 + i * 0.2)
        },
        u,
        {
          color: ring,
          width: 0.032 - i * 0.008,
          edge: null,
          shadow: 0,
          opacity: 0.9 - i * 0.3,
          dash: [rx * 8, rx * 8],
          dashOffset: rx * 8 * (1 - drawn)
        }
      )
    }
  } else if (decor === 'orbit' && orbitEmoji) {
    // 四角 emoji 环绕：让花字周围有「贴纸感」的点缀
    const spots: Array<[number, number, number]> = [
      [-box.w * 0.62, -box.h * 0.6, 0.2],
      [box.w * 0.62, -box.h * 0.5, 0.16],
      [box.w * 0.56, box.h * 0.62, 0.18],
      [-box.w * 0.58, box.h * 0.66, 0.14]
    ]
    spots.forEach(([x, y, s], i) => {
      const on = a.layer(i + 1)
      if (on <= 0.02) return
      const bob = Math.sin(a.time * 2.4 + i * 1.7) * u * 0.02
      drawEmoji(ctx, orbitEmoji, x, y + bob, u * s * on, { shadow: true, opacity: on })
    })
  }
}

/* ══════════════════ 组合入口 ══════════════════ */

/**
 * 按字数与排版自动挑字号。
 *
 * 固定字号是上一版可读性问题的主因：同一个 0.24 给「啊这」显得太小、
 * 给「这就是传说中的」又挤成一条。这里按「整组占多宽」反推字号，
 * 短文案自动放大、长文案自动缩小，两头都能读。
 *
 * `track` 要算进去 —— 带宽描边的字面每个字都要额外占位。
 */
function autoSize(charCount: number, layout: Layout, track: number): number {
  const n = Math.max(1, charCount)
  if (layout === 'column') {
    // 竖排受限于高度：画格是横向的，能放的行数比横排的字数少
    return Math.min(0.32, 1.1 / (n * (1.18 + track)))
  }
  // stack 折成两行，每行只有一半的字
  const perRow = layout === 'stack' ? Math.ceil(n / 2) : n
  const lead = layout === 'lead' ? 1.5 : 1
  // 上限 0.48：两三个字的短文案要够醒目，压到 0.36 会显得畏畏缩缩。
  // 下限 0.2：宽度预算 2.35u 容得下约 8 个字，再长就宁可超出预算也不继续缩 ——
  // 字号掉到 0.2 以下时中文已经糊了，缩小换来的整齐没有意义。
  return Math.max(0.2, Math.min(0.48, 2.35 / (perRow * (1 + track) * lead)))
}

export type ComposeOptions = {
  layout?: Layout
  face?: Face
  decor?: Decor
  /** 主色 */
  color?: string
  /** 字号（相对 u）。不传则按字数自适应 */
  size?: number
  /** 整体倾斜弧度，tilt 排版用 */
  tilt?: number
  /** orbit 装饰用的 emoji 键 */
  orbit?: string
  /** 左侧配图 emoji 键 */
  badge?: string
}

/**
 * 生成一个花字画法。
 *
 * 三个维度独立取值，所以同一个分类里可以给几十条文案排出互不重复的组合。
 */
export function compose(opts: ComposeOptions = {}): StickerArt {
  const { face = 'solid', decor = 'none', color, size, tilt = -0.06, orbit, badge } = opts
  return (a) => {
    const { ctx, u } = a
    const st: FaceStyle = {
      color: color ?? a.fill,
      paper: a.paper,
      ink: a.ink,
      edge: a.edge
    }
    const label = a.text || ''
    if (!label) return
    /**
     * 竖排只适合 2–4 个字：再长就会竖出画面（「救命这也能火」六个字竖排直接顶出缩略图），
     * 字号也会被压得很小。超过就改成两行横排。
     */
    const layout: Layout = opts.layout === 'column' && [...label].length > 4 ? 'stack' : (opts.layout ?? 'row')

    ctx.save()
    if (layout === 'tilt') ctx.rotate(tilt)

    const track = FACE_TRACK[face]
    // 没显式给字号就按字数自适应，避免长文案挤成一条、短文案又太小
    const fontSize = size ?? autoSize([...label].length, layout, track)
    // 带宽描边的字面要额外字距，否则相邻字的描边互相盖住
    const { glyphs, w, h } = layoutGlyphs(ctx, label, u, fontSize, layout, track)
    const box = { w, h }

    /*
     * 底板色决定字色，不能一律反白。
     *
     * offset 铺的是纸色（浅）板，白字压上去直接消失；
     * pill / tag / ribbon / bubble 铺的是主色板，主色字压上去也看不见。
     * 所以这里先算出「字实际压在什么颜色上」，再用亮度挑字色。
     */
    const plateColor =
      decor === 'offset'
        ? st.paper
        : decor === 'pill' || decor === 'tag' || decor === 'ribbon' || decor === 'bubble'
          ? st.color
          : decor === 'burst'
            ? st.color
            : null
    const glyphStyle: FaceStyle = plateColor
      ? luma(plateColor) > 0.58
        ? // 浅色板上用同色相的深色字、不描边：白色光圈套深字在浅板上是一团脏边
        { ...st, color: darken(plateColor, 0.72), edge: alpha('#ffffff', 0) }
        : { ...st, color: '#ffffff', edge: alpha('#000000', 0.28) }
      : st
    // 板上不用重描边字面：板已经提供了对比，再叠三层描边只会把字腔糊平
    const glyphFace: Face =
      plateColor && (face === 'comic' || face === 'metal' || face === 'hollow' || face === 'duo')
        ? 'solid'
        : face

    // 配图占左侧一格，字组相应右移，整组（配图 + 字）保持居中
    const badgeSize = badge ? u * fontSize * 1.15 : 0
    const badgeShift = badge ? badgeSize * 0.95 : 0

    ctx.save()
    ctx.translate(badgeShift / 2, 0)
    // 底板要把配图一起框进去，所以宽度算上 badgeShift
    paintDecorUnder(ctx, decor, u, { w: w + badgeShift, h }, st, a)
    if (badge) {
      // 放在字组左边界再往左半格，和底板的内边距对齐
      drawEmoji(ctx, badge, -w / 2 - badgeShift / 2, 0, badgeSize, { shadow: !plateColor })
    }
    // 分层绘制：先把所有字的外描边画完，再内描边，最后字面 —— 描边在字面下连成一整圈
    for (const pass of GLYPH_PASSES) {
      for (const g of glyphs) paintGlyph(ctx, g, u, glyphFace, glyphStyle, a.time, pass)
    }
    paintDecorOver(ctx, decor, u, box, st, a, orbit ?? null)
    ctx.restore()
    ctx.restore()
  }
}

/* ══════════════════ 预设 ══════════════════ */

/**
 * 经过出图验证的组合预设。
 *
 * ── 为什么不用三维笛卡尔积自动分配 ──
 *
 * 第一版试过「5 排版 × 8 字面 × 10 装饰，按互质步长自动取值」，理论上 400 种组合。
 * 实际出图后发现大量组合对**中文**不可读：
 *
 * - `hollow`（镂空字）：中文笔画密集，镂空后笔画间的空隙被描边填满，整个字糊成一团。
 *   英文字母笔画少所以镂空好看，中文不行。
 * - `rays` + 任何字面：放射线内半径小于字组宽度时，线直接穿过字。
 * - `circle` / `dots` 与字同色：装饰和字叠在一起分不开。
 * - 主色板 + 主色字：字和板同色，等于没画。
 *
 * 组合数多不等于设计好。所以这里收窄成一组**逐个出图核对过**的预设：
 * 字面与装饰互不冲突，每个都保证中文可读。多样性靠预设 × 配色 × 配图，
 * 而不是靠未经验证的排列组合。
 */
export type Preset =
  /** 综艺海报：漫画字 + 放射线 */
  | 'poster'
  /** 清晰胶囊：实色字 + 主色胶囊板 */
  | 'plate'
  /** 信息标签：实色字 + 方角标签 + 左强调条 */
  | 'tagLeft'
  /** 飘带：两端切角 */
  | 'ribbonCut'
  /** 对话气泡 */
  | 'bubbleSay'
  /** 星爆强调 */
  | 'starBurst'
  /** 金属箔字 */
  | 'goldFoil'
  /** 霓虹灯管 */
  | 'neonTube'
  /** 手写标注：错落字 + 波浪下划线 */
  | 'handNote'
  /** 涂鸦圈出 */
  | 'doodleRing'
  /** 撞色块错位 */
  | 'offsetBlock'
  /** 两行漫画字 */
  | 'stackTwo'
  /** 首字放大 */
  | 'leadBig'
  /** 竖排漫画字 */
  | 'columnSide'
  /** 故障字 */
  | 'glitchCut'
  /** 渐变实字，无装饰，最朴素 */
  | 'plainGrad'

const PRESETS: Record<Preset, { layout: Layout; face: Face; decor: Decor }> = {
  poster: { layout: 'row', face: 'comic', decor: 'rays' },
  plate: { layout: 'row', face: 'solid', decor: 'pill' },
  tagLeft: { layout: 'row', face: 'solid', decor: 'tag' },
  ribbonCut: { layout: 'row', face: 'solid', decor: 'ribbon' },
  bubbleSay: { layout: 'row', face: 'solid', decor: 'bubble' },
  starBurst: { layout: 'row', face: 'solid', decor: 'burst' },
  goldFoil: { layout: 'row', face: 'metal', decor: 'none' },
  neonTube: { layout: 'row', face: 'neon', decor: 'none' },
  handNote: { layout: 'scatter', face: 'solid', decor: 'underline' },
  doodleRing: { layout: 'row', face: 'grad', decor: 'circle' },
  offsetBlock: { layout: 'row', face: 'solid', decor: 'offset' },
  stackTwo: { layout: 'stack', face: 'comic', decor: 'none' },
  leadBig: { layout: 'lead', face: 'grad', decor: 'none' },
  columnSide: { layout: 'column', face: 'comic', decor: 'none' },
  glitchCut: { layout: 'row', face: 'glitch', decor: 'none' },
  plainGrad: { layout: 'row', face: 'grad', decor: 'none' }
}

/**
 * 三个维度与预设的**运行时清单**。
 *
 * 类型只在编译期存在；对话里定义花字（effectDoc 的 fancyText）要用 zod 校验取值，
 * 需要真实的数组。和上面的联合类型逐项对应，加维度值时两边一起改。
 */
export const ART_LAYOUTS: readonly Layout[] = ['row', 'tilt', 'scatter', 'lead', 'column', 'stack']
export const ART_FACES: readonly Face[] = ['solid', 'grad', 'metal', 'neon', 'hollow', 'duo', 'comic', 'glitch']
export const ART_DECORS: readonly Decor[] = [
  'none',
  'rays',
  'burst',
  'pill',
  'tag',
  'ribbon',
  'bubble',
  'underline',
  'circle',
  'dots',
  'offset',
  'orbit'
]
export const ART_PRESETS: readonly Preset[] = Object.keys(PRESETS) as Preset[]

/** 预设 → 三个维度的取值（给 AI 看「这个预设长什么样」）。 */
export function presetParts(name: Preset): { layout: Layout; face: Face; decor: Decor } {
  return PRESETS[name]
}

/** 用预设生成画法。 */
export function preset(
  name: Preset,
  extra: { color?: string; size?: number; orbit?: string; badge?: string; tilt?: number } = {}
): StickerArt {
  return compose({ ...PRESETS[name], ...extra })
}

/**
 * 按序号在给定预设池里轮转，同时错开配色。
 *
 * 预设和配色用不同的步长，两者的循环周期不同步，
 * 相邻条目才不会「同预设同色」。
 */
export function presetVaried(
  index: number,
  presets: readonly Preset[],
  colors: readonly string[],
  extra: { size?: number; orbit?: string; badge?: string } = {}
): StickerArt {
  return preset(presets[index % presets.length], {
    color: colors[(index * 3) % colors.length],
    ...extra
  })
}
