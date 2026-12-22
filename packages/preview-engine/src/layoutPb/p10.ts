/**
 * 排版 · 灵感墙（「短视频模板灵感墙」20 款）：口播为主，统一语言是作者名片
 * （头像 + 名字 + 副标）、毛笔 / 粗黑标题 + 黄笔刷下划线、白胶囊 / 气泡、笔刷色带结语。
 *
 * 尺寸按参考图逐格量过（一格宽 = 100 单位，每款注释里写了参考格高 H）：
 * - 竖向位置按 y/H 的比例放进画面（9:16 比参考格高，组和组之间按比例拉开）；
 * - 一组元件（标题几行 + 笔刷、名片、清单、气泡）组内按单位排，不跟着拉伸。
 *
 * 元件（mod，见 layoutMods.ts）：每组就是一个元件 —— 标题（连同笔刷 / 回折 / 小涂鸦）、作者名片、清单 / 胶囊列、
 * 气泡 / 字幕框、结语色带、内缩细白框、声波……；照片白边、垫在小格后面的白卡 / 托板、小格自己的说明字（步骤、底签、
 * 小格标签）按格子画，跟着「图片格」走，不做元件（颜色可改）。压暗渐层统一一个「画面压暗」（shade）。
 */
import { TAU, clamp, rgba, rrSub } from '../stickerPack/kit'
import { type AuthorCardOpt, type G, type Row, type TitleOpt, FONT, INK, WHITE, YELLOW, authorCard, band, bubble, caption, chatIcon, dArrow, dBulb, dFlourish as flourish, dPlane, dSparkle, dSprig, dStar, fillIt, hash, line, onRow, pill, pinBar, quote, rowBands, rowInfo, rowsAt, softShadow, strokeIt, sub, swash, swash2, swashTail as zig, title } from './els'
import { card, checks, pills, socialBar, soundBars, timeline, vs, waveLine } from './elsUi'
import { SH, ap, bgFill, bgGrad, bgPaper, bgSky, bgWash, cc, cell, circleCell, dim, gOf, grayRegion, holeCard, host, icon, innerFrame, layered, listOf, mod, P, pairsOf, pb, pcol, photoEdge, pnum, polyCell, scrim, scrimX, ts, wide, withK, type O, type T } from './kit'

type Pt = [number, number]

const NAVY = '#1E3A6E'
const BLUE = '#2F6FE0'

/** 参考格里的点 (x, y)（格宽 100、格高 H 单位）→ 画面像素：横向按格宽比例、竖向按 y/H 比例 */
const at10 = (o: O, H: number) => (x: number, y: number): Pt => P(o, x / 100, y / H)

/** 一组元件：锚点 (ax, ay) 按比例落位，组里别的点按单位相对锚点摆（组内间距不跟着画面拉伸） */
function grp(o: O, g: G, H: number, ax: number, ay: number): (x: number, y: number) => Pt {
  const [X0, Y0] = P(o, ax / 100, ay / H)
  return (x, y) => [X0 + (x - ax) * g.u, Y0 + (y - ay) * g.u]
}

/**
 * 一组元件竖向夹进像素 [y0, y1]：组从锚点往上占 up、往下占 down 单位（方屏 / 横屏里元件相对画面变大，组和组会顶上）。
 * 放不下就整组收小（最多收到 minS），还放不下先保上沿。返回锚点 y 和（可能收小的）画笔；竖屏宽裕时原样返回
 */
function fitY(g: G, y: number, up: number, down: number, y0: number, y1: number, minS = 0.8): { y: number; g: G } {
  const s = clamp((y1 - y0) / ((up + down) * g.u), minS, 1)
  const gs = s < 1 ? { ...g, u: g.u * s } : g
  const lo = y0 + up * gs.u
  return { y: clamp(y, lo, Math.max(lo, y1 - down * gs.u)), g: gs }
}

/** 毛笔标题（参考图笔画细，默认那圈同色描边去掉大半） */
const BR = (size: number, color: string, x: Partial<TitleOpt> = {}): TitleOpt => ts.brush(size, color, { bold: 0.012, ...x })

// ── 共用件 ──────────────────────────────────────────────────────────
// 斜排行 rowsAt / onRow、双股笔刷 swash2、笔刷回折 swashTail（zig）、干笔色带 rowBands、名片 authorCard、
// 定位条 pinBar、双气泡 chatIcon（els.ts），声波点线 waveLine（elsUi.ts），小花体 dFlourish（elsArt.ts）：
// 动效 / 贴纸「排版」也用同一份画法。

/** 作者名片：读 t('name') / t('sub')，名字 / 副标最远写到画面右边 */
const nameCard = (o: O, g: G, t: T, x: number, y: number, n: AuthorCardOpt, k: number): void => authorCard(g, t('name'), t('sub'), x, y, n, k, o.w)

/** 「画面压暗」：这一款所有压暗渐层的浓度倍数（0 = 不压暗） */
const shade = (o: O, label = '画面压暗'): number => pnum(o, 'shade', label, 1, 0, 2, 0.01)

/** 内缩细白框元件（a = 原来那道白线的透明度） */
const frameMod = (o: O, g: G, inset: number, a: number, lw: number, r: number, k: number): void =>
  mod(o, 'frame', '细白框', () => innerFrame(o, g, inset, `rgba(255,255,255,${a})`, lw, r, k))

/** 滤镜里的小数（三位，免得 1 - 0.7 这种写成 0.30000000000000004） */
const f3 = (x: number): number => +x.toFixed(3)

/** 几团柔光（叠在纸纹上的水彩晕染，不铺底色） */
const blobs =
  (cols: string[], seed = 1) =>
    (o: O): void => {
      const c = o.c
      cols.forEach((col, i) => {
        const x = (0.12 + hash(i + seed * 7, 3) * 0.76) * o.w
        const y = (0.1 + hash(i + seed * 7, 5) * 0.8) * o.h
        const r = (0.25 + hash(i + seed * 7, 7) * 0.3) * Math.max(o.w, o.h)
        const gr = c.createRadialGradient(x, y, 0, x, y, r)
        gr.addColorStop(0, col)
        gr.addColorStop(1, 'rgba(255,255,255,0)')
        c.fillStyle = gr
        c.fillRect(0, 0, o.w, o.h)
      })
    }

// ═══════════════════════════════════════════════════════════════════

// 01 今天想和你聊聊（参考格高 160.3）：整屏口播 + 内缩细白框 + 毛笔标题 + 两股黄笔刷 + 名片（白胶囊副标）+ 大白气泡
pb({
  id: 'p10-chat-bubble',
  name: '想和你聊聊·对话气泡',
  a: YELLOW,
  texts: [
    ['t', '标题（*黄字*）', '今天想和你聊聊…'],
    ['name', '名字', '小鹿'],
    ['sub', '副标', '生活分享'],
    ['say', '气泡', '最近我发现了一个\n超级好用的小技巧…']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const q = at10(o, 160.3)
    scrim(o, 0, 0.3, 0.35 * shade(o))
    frameMod(o, g, 3.6, 0.72, 0.3, 2.5, ap(o, 0, 0.6))
    mod(o, 't', '标题 + 黄笔刷', () => {
      const { rows } = rowsAt(g, t('t'), [q(12, 28)], [10.9], [-8], BR(10.9, pcol(o, 'tInk', '字色', WHITE), { bold: 0.022, shadow: SH, maxW: o.w * 0.86 }), ap(o, 0.1, 1))
      const r = rows[rows.length - 1]
      swash2(g, onRow(g, r, -3.1, 12.1), onRow(g, r, -4.3, 9.2, true), o.a, ap(o, 0.9, 0.5), 1.3)
    })
    const [ax, ay] = q(7.75, 115.6)
    mod(o, 'name', '作者名片', () =>
      nameCard(o, g, t, ax + 9.75 * g.u, ay, { r: 9.75, ring: 0.75, size: 5, ink: pcol(o, 'nameInk', '名字颜色', WHITE), gap: 4.65, dy: -2.7, sub: 4, subDy: 5.4, subInk: '#3A3F4A', pill: 'rgba(255,255,255,0.92)', pillL: -5, pillH: 8, pillPad: 5, shadow: SH }, ap(o, 0.6, 0.5))
    )
    const [bx, by] = q(9.75, 141.5)
    mod(o, 'say', '对话气泡', () =>
      bubble(g, t('say'), bx + 38.9 * g.u, by, { size: 5.8, w: 77.75, color: pcol(o, 'sayInk', '字色', INK), bg: pcol(o, 'sayBg', '气泡颜色', WHITE), weight: 700, radius: 9, padX: 1.34, padY: 0.73, lh: 1.5 }, ap(o, 0.8, 0.6))
    )
  }
})

// 02 旅行的意义（参考格高 153.4）：蓝天底 + 内缩细框 + 毛笔标题 + 两股黄笔刷 + 名片 + 四张倾斜白边照 + 定位条
pb({
  id: 'p10-travel-collage',
  name: '旅行的意义·照片拼贴',
  anim: 'pop',
  a: YELLOW,
  b: NAVY,
  texts: [
    ['t', '标题', '旅行的意义'],
    ['name', '名字', '旅途小沫'],
    ['sub', '副标', '旅行Vlog'],
    ['pin', '定位', '这里真的太美了！']
  ],
  cells: [
    cell(0.092, 0.4221, 0.344, 0.3031, { rotate: -4.5, mat: 'card' }),
    cell(0.448, 0.5293, 0.434, 0.1995, { rotate: 2.8, mat: 'card' }),
    cell(0.078, 0.7272, 0.456, 0.208, { rotate: -4.7, mat: 'card' }),
    cell(0.6075, 0.7924, 0.335, 0.1428, { rotate: 4.3, mat: 'card' })
  ],
  defaults: { round: 0.02 },
  under: (o) => bgSky(pcol(o, 'skyTop', '天空上色', '#3D84DD'), pcol(o, 'skyBot', '天空下色', '#CFE6FF'))(o),
  over: (o, t, g) => {
    const q = at10(o, 153.4)
    photoEdge(o, g, [0, 1, 2, 3], 1, WHITE, ap(o, 0, 0.4))
    frameMod(o, g, 3.4, 0.6, 0.3, 2.5, ap(o, 0, 0.6))
    mod(o, 't', '标题 + 黄笔刷', () => {
      const { rows } = rowsAt(g, t('t'), [q(13.4, 24.4)], [12.3], [-10.5], BR(12.3, pcol(o, 'tInk', '字色', WHITE), { shadow: SH, maxW: o.w * 0.8 }), ap(o, 0.1, 0.9))
      const r = rows[rows.length - 1]
      swash2(g, onRow(g, r, -7.3, 11.8), onRow(g, r, 2, 11.9, true), o.a, ap(o, 0.8, 0.5), 1.3)
    })
    mod(o, 'name', '作者名片', () => nameCard(o, g, t, ...q(15, 51.3), { r: 8.1, size: 4.4, ink: pcol(o, 'nameInk', '名字颜色', WHITE), gap: 2.9, dy: -2.3, sub: 3.6, subDy: 4.3, shadow: SH }, ap(o, 0.4, 0.5)))
    mod(o, 'pin', '定位条', () => pinBar(g, t('pin'), ...q(50.5, 70.8), o.b, ap(o, 0.9, 0.5)))
  }
})

// 03 如何提升工作效率（参考格高 137，格子偏宽）：整屏口播 + 白 / 黄粗黑两行 + 白细笔刷回折 + 右上名片 + 黄勾清单 + 白描边字幕框
pb({
  id: 'p10-tips-checks',
  name: '工作效率·干货清单',
  a: YELLOW,
  texts: [
    ['t', '标题（*黄字*）', '如何提升\n*工作效率？*'],
    ['name', '名字', '阿杰'],
    ['sub', '副标', '职场干货'],
    ['list', '清单（/分隔）', '时间管理/工具推荐/实用技巧'],
    ['say', '字幕', '今天给大家分享几个\n非常实用的方法…']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const H = 137
    const q = at10(o, H)
    const sh = shade(o)
    scrim(o, 0, 0.42, 0.6 * sh)
    scrim(o, 1, 0.7, 0.5 * sh)
    const T = grp(o, g, H, 11.2, 20.6)
    mod(o, 't', '标题 + 白笔刷', () => {
      const { rows } = rowsAt(g, t('t'), [T(11.2, 20.6), T(11.9, 33.75)], [10.5, 10.4], [-10.5], ts.hei(10.5, pcol(o, 'tInk', '字色', WHITE), { accent: o.a, shadow: SH, maxW: o.w * 0.62 }), ap(o, 0.1, 0.9))
      const r = rows[rows.length - 1]
      const p1 = onRow(g, r, -9.6, 8.2, true)
      const lc = rgba(pcol(o, 'swashCol', '笔刷颜色', WHITE), 0.95)
      swash(g, ...onRow(g, r, -5, 9.9), ...p1, lc, ap(o, 0.9, 0.4), 0.75, 0.2)
      zig(g, p1, -10.5, lc, ap(o, 1.25, 0.25), 6, 1.6, 0.6)
    })
    mod(o, 'name', '作者名片', () => nameCard(o, g, t, ...q(70.25, 13.4), { r: 7.75, size: 4.2, ink: pcol(o, 'nameInk', '名字颜色', WHITE), gap: 2.4, dy: -2.15, sub: 3.5, subDy: 2.85, shadow: SH }, ap(o, 0.3, 0.5)))
    const L = grp(o, g, H, 54.4, 61.9)
    mod(o, 'list', '打勾清单', () => {
      const ink = pcol(o, 'listInk', '字色', WHITE)
      const gap = pnum(o, 'listGap', '行距', 1.95, 1.3, 3.5, 0.05)
      checks(g, listOf(t('list')), ...L(53.64, 50), { size: 6.1, color: ink, weight: 800, tick: o.a, shadow: SH, gap, markScale: 1.38, textX: 1.7, maxW: o.w - L(64, 0)[0] - 3 * g.u }, ap(o, 0.6, 0.9))
    })
    const [cx, cy] = q(6, 121.8)
    mod(o, 'say', '字幕框', () =>
      caption(g, t('say'), cx + 31.25 * g.u, cy, { size: 4.7, w: 62.5, color: pcol(o, 'sayInk', '字色', WHITE), outline: rgba(pcol(o, 'sayEdge', '描边颜色', WHITE), 0.85), radius: 4, padX: 1.255, padY: 0.59, lh: 1.54, align: 'left', weight: 600 }, ap(o, 0.9, 0.6))
    )
  }
})

// 04 在家也能做好吃的（参考格高 155.5）：整屏美食 + 内框 + 毛笔两行 + 分叉黄笔刷带小勾 + 右上竖排名片
// + 右列三张步骤图（白底一整条、图下「序号 + 字」）+ 黄笔刷结语 + 绿枝
pb({
  id: 'p10-steps-cards',
  name: '在家也能做·步骤图卡',
  anim: 'pop',
  a: YELLOW,
  texts: [
    ['t', '标题', '在家也能做\n好吃的！'],
    ['name', '名字', '美食小当家'],
    ['sub', '副标', '美食制作'],
    ['steps', '步骤（/分隔）', '准备食材/翻炒调味/出锅装盘'],
    ['end', '结语', '简单几步，轻松搞定！']
  ],
  cells: [host(), cell(0.6025, 0.2611, 0.35, 0.1248), cell(0.6025, 0.4518, 0.35, 0.1232), cell(0.6025, 0.6392, 0.35, 0.1244)],
  defaults: { round: 0.012 },
  over: (o, t, g) => {
    const H = 155.5
    const q = at10(o, H)
    const u = g.u
    scrim(o, 0, 0.36, 0.55 * shade(o))
    frameMod(o, g, 3.4, 0.55, 0.25, 2.2, ap(o, 0, 0.5))
    const T = grp(o, g, H, 12.4, 29.4)
    mod(o, 't', '标题 + 黄笔刷', () => {
      const { rows } = rowsAt(g, t('t'), [T(12.4, 29.4), T(13.4, 44.4)], [10.6], [-15], BR(10.6, pcol(o, 'tInk', '字色', WHITE), { shadow: SH, maxW: o.w * 0.56 }), ap(o, 0.1, 0.9))
      const r = rows[rows.length - 1]
      const p1 = onRow(g, r, 0.6, 11.3, true)
      swash2(g, onRow(g, r, -6.25, 12.5), p1, o.a, ap(o, 0.9, 0.5), 1.5, 1.1)
      zig(g, p1, -15, o.a, ap(o, 1.3, 0.2), -2.4, -2.2, 0.8)
    })
    const a1 = cc(o, 1)
    const a3 = cc(o, 3)
    const top = a1.y - 1.3 * u
    mod(o, 'name', '作者名片', () => {
      // 名片竖排在步骤列正上方：方屏里元件相对画面变大，副标会压到步骤卡上 → 整张名片收小、挪进上面的空当
      const [nx, ny] = q(80.6, 14)
      const nf = fitY(g, ny, 9.6, 21.9, 1.2 * o.u, top - 1.2 * u, 0.75)
      nameCard(o, nf.g, t, nx, nf.y, { r: 8.75, size: 4.4, ink: pcol(o, 'nameInk', '名字颜色', WHITE), below: [14.1, 19.75], sub: 3.35, shadow: SH }, ap(o, 0.3, 0.5))
    })
    // 步骤列：白底一整条（图的位置挖空），每张图下面一条「序号 + 字」—— 都跟着步骤图走（「图片格」），不做元件
    holeCard(o, g, a1.x - 1.25 * u, top, a1.w + 1.9 * u, a3.b + 10.2 * u - top, 1.5, pcol(o, 'stripBg', '步骤白卡颜色', WHITE), [1, 2, 3], ap(o, 0.3, 0.5))
    const steps = listOf(t('steps'))
    const stepInk = pcol(o, 'stepInk', '步骤字色', INK)
    for (let i = 1; i <= 3; i += 1) {
      const s = cc(o, i)
      const k = ap(o, 0.4 + i * 0.12, 0.45)
      line(g, String(i), s.x + 3.5 * u, s.b + 4.8 * u, { size: 4.6, family: FONT.en, weight: 800, color: stepInk }, k)
      line(g, steps[i - 1] ?? '', s.x + 9.35 * u, s.b + 4.8 * u, { size: 4.1, weight: 800, color: stepInk, align: 'left', maxW: s.w - 10.5 * u }, k)
    }
    const [bx, by] = q(10.25, 142.2)
    // 参考图的结语笔刷带高 ≈12（字 5.2 → 上下各留 0.58 倍字号）
    mod(o, 'end', '结语笔刷带', () =>
      band(g, t('end'), bx + 33.4 * u, by, { size: 5.2, bg: o.a, color: pcol(o, 'endInk', '字色', INK), weight: 800, rot: -5.7, w: 67.2, padY: 0.58, lift: true }, ap(o, 1, 0.6))
    )
    // 右下绿枝：参考图是一大一小两枝叠成一丛
    mod(o, 'sprig', '绿枝', () => {
      dSprig(g, ...q(86.5, 144.4), 6.8, '#5E9E45', ap(o, 1.2, 0.6), 20)
      dSprig(g, ...q(83.2, 147.2), 4.3, '#7DB35B', ap(o, 1.35, 0.6), -28)
    })
  }
})

// 05 这款耳机值得买吗（参考格高 156.1）：蓝渐变 + 内框 + 标题后一条深蓝斜纸条 + 白粗黑两行 + 右上名片 + 出血产品图
// + 右列四张卖点白卡 + 浅蓝气泡 + 点线声波
pb({
  id: 'p10-review-pills',
  name: '好物测评·图标卖点',
  a: '#1B4FB5',
  b: BLUE,
  texts: [
    ['t', '标题', '真心好用！\n这款耳机值得买吗？'],
    ['name', '名字', '科技小白'],
    ['sub', '副标', '数码测评'],
    ['list', '卖点（/分隔）', '音质表现/佩戴舒适/续航能力/性价比'],
    ['say', '字幕', '今天从多个方面\n给大家详细测评一下…']
  ],
  cells: [cell(-0.03, 0.3395, 0.88, 0.474)],
  defaults: { round: 0.03 },
  under: (o) => bgGrad(pcol(o, 'bgTop', '渐变上色', '#3A78E2'), pcol(o, 'bgBot', '渐变下色', '#1E4DAA'))(o),
  over: (o, t, g) => {
    const H = 156.1
    const q = at10(o, H)
    const u = g.u
    frameMod(o, g, 4, 0.5, 0.35, 2.4, ap(o, 0, 0.6))
    // 标题后面一条斜纸条（比底色深一点，下沿压住产品图上沿）：从画面左边出血的一层底色带，不做元件，给颜色和浓度（0 = 不要）
    const stripA = pnum(o, 'stripA', '斜纸条浓度', 0.34, 0, 1, 0.01)
    const stripCol = rgba(pcol(o, 'stripCol', '斜纸条颜色', '#102E7C'), stripA)
    withK(g, ap(o, 0, 0.5), () => {
      if (stripA <= 0) return
      const c = o.c
      c.beginPath()
      c.moveTo(...q(0, 26))
      c.lineTo(...q(87, 12.5))
      c.lineTo(...q(87, 51))
      c.lineTo(...q(0, 57))
      c.closePath()
      softShadow(g, 0.25, 2, 0.6)
      fillIt(c, stripCol)
    })
    const T = grp(o, g, H, 11.9, 33.75)
    mod(o, 't', '标题', () =>
      rowsAt(g, t('t'), [T(11.9, 33.75), T(11.25, 48.1)], [10, 9.2], [-11.5, -10], ts.hei(10, pcol(o, 'tInk', '字色', WHITE), { shadow: 'rgba(0,0,0,0.25)', maxW: o.w * 0.86 }), ap(o, 0.15, 0.8))
    )
    mod(o, 'name', '作者名片', () => nameCard(o, g, t, ...q(68.1, 15.6), { r: 7.9, size: 4.3, gap: 3, dy: -2.5, sub: 3.5, subDy: 3.8, shadow: SH }, ap(o, 0.3, 0.5)))
    const L = grp(o, g, H, 62.5, 90.7)
    mod(o, 'list', '卖点白卡', () => {
      const bg = pcol(o, 'listBg', '卡片颜色', WHITE)
      const gap = pnum(o, 'listGap', '行距', 15.4, 10, 24, 0.1)
      pills(g, listOf(t('list')), ...L(62.5, 67.5), { size: 4.3, w: 33.75, h: 2.907, bg, color: INK, weight: 800, badge: 'icon', icons: ['music', 'user', 'battery', 'wallet'], badgeBg: o.b, badgeX: 6.25, badgeR: 3.1, textX: 12.1, radius: 1.5, gap, from: 'right' }, ap(o, 0.5, 0.8))
    })
    const [bx, by] = q(6.25, 139.55)
    mod(o, 'say', '浅蓝气泡', () =>
      bubble(g, t('say'), bx + 33.1 * u, by, { size: 4.8, w: 66.25, color: '#1C3F86', weight: 700, radius: 5, padX: 1.43, padY: 0.58, lh: 1.4, bg: rgba(pcol(o, 'sayBg', '气泡颜色', '#ECF4FF'), 0.97) }, ap(o, 0.9, 0.5))
    )
    const [wx, wy] = q(78.1, 141)
    mod(o, 'wave', '声波', () => waveLine(g, wx, wx + 15.65 * u, wy, 6.25 * u, 'rgba(255,255,255,0.9)', [[wx + 3 * u, wx + 12.6 * u]], ap(o, 1, 0.4)))
  }
})

// 06 改造前 VS 改造后（参考格高 141.4）：浅灰水彩纸 + 一行粗黑（VS 后面黄色 X 笔刷）+ 左右两张白边图卡（灰 / 黄底签）
// + 名片（灰胶囊）+ 粗手写两行 + 黄闪光 + 灰色小勾
pb({
  id: 'p10-before-after',
  name: '改造前后·对比底签',
  anim: 'reveal',
  a: YELLOW,
  texts: [
    ['l', '左标题', '改造前'],
    ['r', '右标题', '改造后'],
    ['l2', '左底签', '原来的样子'],
    ['r2', '右底签', '现在的样子'],
    ['name', '名字', '小七'],
    ['sub', '副标', '家居改造'],
    ['note', '手写', '花不多的钱，\n也能拥有理想的家！']
  ],
  cells: [cell(0.04, 0.2737, 0.4315, 0.3763), cell(0.531, 0.2737, 0.428, 0.3763)],
  defaults: { round: 0.025 },
  under: layered((o) => bgWash(pcol(o, 'bg', '底色', '#EDEDEB'), ['rgba(205,205,203,0.55)', 'rgba(250,250,248,0.9)', 'rgba(195,195,193,0.4)'])(o), (o) => {
    // 两张白卡（照片 + 底签一体，白边 0.6、圆角 2）垫在照片下面（跟着照片走，不做元件）
    const g = gOf(o)
    const bg = pcol(o, 'cardBg', '图卡颜色', WHITE)
    for (const i of [0, 1]) {
      const s = cc(o, i)
      card(g, s.x - 0.6 * g.u, s.y - 0.6 * g.u, s.w + 1.2 * g.u, s.h + 12.45 * g.u, 2, bg, true)
    }
  }),
  over: (o, t, g) => {
    const H = 141.4
    const q = at10(o, H)
    const u = g.u
    const c = o.c
    const T = grp(o, g, H, 13.75, 25.6)
    const tO = ts.hei(10.2, INK, { maxW: o.w * 0.36 })
    mod(o, 'l', '左标题', () => rowsAt(g, t('l'), [T(13.75, 25.6)], [10.2], [-5], tO, ap(o, 0.1, 0.5)))
    // VS：后面两笔交叉的黄笔刷
    mod(o, 'vs', 'VS', () => {
      const [vx, vy] = T(51.2, 23)
      const kv = ap(o, 0.4, 0.45)
      swash(g, vx - 8.5 * u, vy - 5.5 * u, vx + 8 * u, vy + 5.5 * u, o.a, sub(kv, 0, 0.6), 3.4, 0.1)
      swash(g, vx - 7.5 * u, vy + 6 * u, vx + 8 * u, vy - 6 * u, o.a, sub(kv, 0.3, 0.9), 3, 0.1)
      title(g, 'VS', vx, vy, { size: 10, family: FONT.black, weight: 900, italic: true, color: INK, rot: -5 }, sub(kv, 0.4, 1))
    })
    mod(o, 'r', '右标题', () => rowsAt(g, t('r'), [T(69, 20.6)], [9.7], [-5], { ...tO, maxW: o.w * 0.3 }, ap(o, 0.3, 0.5)))
    // 两张图卡的底签：图卡的下半截（跟着各自的照片走），不做元件
    const tagInk = pcol(o, 'tagInk', '底签字色', INK)
    const tags: Array<[string, string]> = [
      [t('l2'), pcol(o, 'lTagBg', '左底签颜色', '#EFEFEF')],
      [t('r2'), o.a]
    ]
    tags.forEach(([s, bg], i) => {
      const p = cc(o, i)
      const k = ap(o, 0.6 + i * 0.15, 0.5)
      withK(g, k, () => {
        c.beginPath()
        rrSub(c, p.x, p.b - 0.2 * u, p.w, 11.45 * u, 1.4 * u)
        fillIt(c, bg)
      })
      line(g, s, p.cx, p.b + 5.9 * u, { size: 5.9, weight: 900, color: tagInk, maxW: p.w - 4 * u }, k)
    })
    const [ax, ay] = q(6.15, 121.25)
    mod(o, 'name', '作者名片', () =>
      nameCard(o, g, t, ax + 8.1 * u, ay, { r: 8.1, size: 4.75, ink: pcol(o, 'nameInk', '名字颜色', INK), gap: 4.4, dy: -2.25, sub: 4, subDy: 4.7, subInk: '#6B6F78', subWt: 500, pill: 'rgba(0,0,0,0.08)', pillL: -2.15, pillH: 6.9, pillPad: 3.25 }, ap(o, 0.8, 0.5))
    )
    const N = grp(o, g, H, 55.25, 121.9)
    mod(o, 'note', '手写两行 + 闪光', () => {
      rowsAt(g, t('note'), [N(55.25, 121.9), N(55.25, 127.8)], [4.4, 4.65], [-9.5], ts.kai(4.4, pcol(o, 'noteInk', '字色', INK), { weight: 700, bold: 0.05, maxW: o.w * 0.43 }), ap(o, 1, 0.7))
      dSparkle(g, ...N(86.7, 115), 3.6, o.a, ap(o, 1.3, 0.4))
      withK(g, ap(o, 1.5, 0.3), () => {
        c.beginPath()
        c.moveTo(...N(54.6, 132.8))
        c.quadraticCurveTo(...N(56.6, 136.3), ...N(60.25, 133.1))
        c.lineCap = 'round'
        strokeIt(c, 'rgba(70,70,70,0.5)', 0.45 * u)
      })
    })
  }
})

// 07 大家都在问（参考格高 137）：浅蓝水彩 + 白漩涡 + 藏青粗黑两行（行尾小箭头 / 左下小卷）+ 右上名片（头像 = 口播圆格）
// + 黄灯泡 + 四条 Q 胶囊 + 蓝笔刷结语（右端白风线）
pb({
  id: 'p10-q-list',
  name: '大家都在问·问题清单',
  a: BLUE,
  b: '#FFC93C',
  texts: [
    ['t', '标题', '大家都在问\n这些问题你有吗？'],
    ['name', '名字', '小林'],
    ['sub', '副标', '知识科普'],
    ['list', '问题（/分隔）', '这个方法真的有效吗？/需要准备什么材料？/适合新手吗？/有什么注意事项？'],
    ['end', '结语', '今天统一为大家解答！']
  ],
  cells: [circleCell(0.756, 0.0883, 0.138, { role: 'face' })],
  under: layered((o) => bgWash(pcol(o, 'bg', '底色', '#DDEBFA'), ['rgba(160,200,245,0.55)', 'rgba(240,246,253,0.9)', 'rgba(150,190,240,0.35)'])(o), (o) => {
    // 列表后面那一大笔白漩涡（底层，不做元件；「白漩涡浓度」0 = 不要）：参考图是虚边的，三层由宽到窄的半透明笔刷叠出柔边
    // （不用 blur 滤镜，每帧都画，省开销）
    const g = gOf(o)
    const amt = pnum(o, 'swirlA', '白漩涡浓度', 1, 0, 2, 0.01)
    if (amt <= 0) return
    const soft = (a: Pt, b: Pt, alpha: number, w: number, bend: number): void => {
      const layers: Array<[number, number]> = [
        [1.6, 0.16],
        [1.25, 0.2],
        [0.9, 0.26]
      ]
      for (const [f, k] of layers) swash(g, ...a, ...b, `rgba(255,255,255,${(alpha * k * amt).toFixed(3)})`, 1, w * f, bend)
    }
    // 竖屏 / 方屏按画面比例铺；横屏里比例点会把这笔拉成一个大「>」→ 改成跟问题清单同一组（组内按单位，形状不变，垫在胶囊后面）
    const L = wide(o) ? grp(o, g, 137, 7.5, 78.25) : null
    const at = (fx: number, fy: number): Pt => (L ? L(fx * 100, fy * 137) : P(o, fx, fy))
    soft(at(0.55, 0.34), at(0.98, 0.55), 1, 14, -0.6)
    soft(at(0.98, 0.52), at(0.6, 0.8), 0.85, 12, 0.5)
  }),
  over: (o, t, g) => {
    const H = 137
    const q = at10(o, H)
    const u = g.u
    photoEdge(o, g, [0], 0.7, WHITE, ap(o, 0, 0.4))
    const a = cc(o, 0)
    // 头像就是口播圆格：元件只有名字 + 副标（跟着圆格定位）
    mod(o, 'name', '名字', () =>
      nameCard(o, g, t, a.cx, a.cy, { r: a.w / 2 / u, face: true, size: 4.2, ink: pcol(o, 'nameInk', '名字颜色', NAVY), gap: 3.5, dy: -2.1, sub: 2.8, subDy: 3.15, subInk: 'rgba(30,58,110,0.65)' }, ap(o, 0.2, 0.5))
    )
    const T = grp(o, g, H, 11.25, 22.5)
    mod(o, 't', '标题 + 小箭头', () => {
      const { rows } = rowsAt(g, t('t'), [T(11.25, 22.5), T(11.9, 33.75)], [8.4, 7.6], [-12.5, -11.2], ts.hei(8.4, pcol(o, 'tInk', '字色', NAVY), { maxW: o.w * 0.66 }), ap(o, 0.1, 0.8))
      const [ex, ey] = onRow(g, rows[0], 0.9, -4.3, true)
      dArrow(g, ex, ey, ex + 3.3 * u, ey - 1.2 * u, BLUE, ap(o, 0.9, 0.3), 0.05, 0.35)
      withK(g, ap(o, 1, 0.3), () => {
        const [cx, cy] = T(8.1, 40)
        o.c.beginPath()
        o.c.arc(cx, cy, 0.9 * u, Math.PI * 0.6, Math.PI * 2.1)
        o.c.lineCap = 'round'
        strokeIt(o.c, BLUE, 0.4 * u)
      })
    })
    // 参考图的灯泡连光芒 ≈13 单位宽
    mod(o, 'bulb', '黄灯泡', () => dBulb(g, ...q(88.1, 43.75), 5.6, o.b, ap(o, 0.5, 0.4), 'rgba(255,214,90,0.35)'))
    const L = grp(o, g, H, 7.5, 78.25)
    mod(o, 'list', '问题清单', () => {
      const bg = pcol(o, 'listBg', '胶囊颜色', WHITE)
      const ink = pcol(o, 'listInk', '字色', INK)
      const gap = pnum(o, 'listGap', '行距', 17, 11, 26, 0.1)
      pills(g, listOf(t('list')), ...L(7.5, 52.75), { size: 5, h: 2.62, bg, color: ink, weight: 800, badge: 'q', badgeBg: o.a, badgeX: 7.5, badgeR: 3.1, badgeSize: 3.6, textX: 15, padR: 9.6, gap }, ap(o, 0.5, 0.9))
    })
    const [bx, by] = q(18.75, 122.5)
    mod(o, 'end', '结语笔刷带', () => {
      // 结语蓝笔刷带高 ≈12（字 5.6 → 上下各留半个字号）
      band(g, t('end'), bx + 35.6 * u, by, { size: 5.6, bg: o.a, color: pcol(o, 'endInk', '字色', WHITE), weight: 900, rot: -8.9, w: 72, padY: 0.5, lift: true }, ap(o, 1.1, 0.6))
      // 结语右端两道白风线
      const kw = ap(o, 1.5, 0.4)
      swash(g, bx + 70 * u, by - 9.5 * u, bx + 75 * u, by - 12.5 * u, 'rgba(255,255,255,0.9)', kw, 0.5, -0.4)
      swash(g, bx + 71.5 * u, by - 6 * u, bx + 76 * u, by - 8.5 * u, 'rgba(255,255,255,0.9)', sub(kw, 0.3, 1), 0.45, -0.4)
    })
  }
})

// 08 诗和远方（参考格高 123，格子偏宽）：整屏暗调 + 毛笔两行（第二行大、往右错）+ 左下名片 + 两簇声波夹点线
pb({
  id: 'p10-poem-quote',
  name: '诗和远方·情感语录',
  texts: [
    ['t', '语录', '生活不止眼前的苟且\n还有诗和远方'],
    ['name', '名字', '阿远'],
    ['sub', '副标', '情感语录']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const H = 123
    const q = at10(o, H)
    const u = g.u
    const sh = shade(o)
    dim(o, 0.18 * sh)
    scrim(o, 0, 0.5, 0.45 * sh)
    const T = grp(o, g, H, 13.4, 40)
    // 参考图这条语录是粗笔画的书法字，比别的毛笔标题加粗一档
    mod(o, 't', '语录', () =>
      rowsAt(g, t('t'), [T(13.4, 40), T(23.4, 55.6)], [9.33, 11], [-9.1, -10.2], BR(9.33, pcol(o, 'tInk', '字色', WHITE), { bold: 0.035, shadow: SH, maxW: o.w * 0.86 }), ap(o, 0.1, 1.2))
    )
    const [ax, ay] = q(5.75, 102.25)
    mod(o, 'name', '作者名片', () => nameCard(o, g, t, ax + 7.25 * u, ay, { r: 7.25, size: 4, ink: pcol(o, 'nameInk', '名字颜色', WHITE), gap: 3.15, dy: -2.25, sub: 3.65, subDy: 3.65, shadow: SH }, ap(o, 0.8, 0.5)))
    const [wx, wy] = q(50.5, 115)
    mod(o, 'wave', '声波点线', () =>
      waveLine(g, wx, wx + 44.1 * u, wy, 6.9 * u, rgba(pcol(o, 'waveCol', '颜色', WHITE), 0.9), [[wx + 3 * u, wx + 18.5 * u], [wx + 28.5 * u, wx + 39.75 * u]], ap(o, 1, 0.5))
    )
  }
})

// 09 对话·两种观点（参考格高 138.8）：浅蓝渐变 + 深藏青标题条（左下小尖角）+ 蓝色双气泡图标 + 左右两张微斜照（白 / 红细边）
// + VS 白圆 + 支持方 / 反对方 + 名字白胶囊 + 小麦克风 + 两行结语
pb({
  id: 'p10-two-views',
  name: '两种观点·正反对决',
  anim: 'reveal',
  a: '#2F7BEA',
  b: '#F0454B',
  texts: [
    ['t', '标题', '对话 · 两种观点'],
    ['l', '左方', '支持方'],
    ['ln', '左名字', '小雨'],
    ['r', '右方', '反对方'],
    ['rn', '右名字', '阿凯'],
    ['end', '结语', '你更认同哪一方？\n欢迎在评论区留言~']
  ],
  cells: [cell(0.015, 0.2323, 0.475, 0.4701, { rotate: -1.5 }), cell(0.5125, 0.2251, 0.475, 0.473, { rotate: -1.5 })],
  defaults: { round: 0.04 },
  under: (o) => bgWash(pcol(o, 'bg', '底色', '#E3EDF9'), ['rgba(190,214,245,0.7)', 'rgba(246,249,253,0.9)'])(o),
  over: (o, t, g) => {
    const H = 138.8
    const q = at10(o, H)
    const u = g.u
    const c = o.c
    // 标题条（高 ≈16.9 单位）夹在顶边留白（≈9 单位）和两张照片上沿之间：方屏 / 横屏里放不下就收小
    const [bx0, by0] = P(o, 0.0525, 16.55 / H)
    const bf = fitY(g, by0, 8.45, 8.45, 5.6 * o.u + 3.2 * u, Math.min(cc(o, 0).y, cc(o, 1).y) - 0.8 * u)
    const gb = bf.g
    const B = (x: number, y: number): Pt => [bx0 + (x - 5.25) * gb.u, bf.y + (y - 16.55) * gb.u]
    const kb = ap(o, 0, 0.5)
    mod(o, 't', '标题条', () => {
      const bar = pcol(o, 'barBg', '条颜色', '#17305C')
      withK(gb, kb, () => {
        c.beginPath()
        c.moveTo(...B(11.6, 24.4))
        c.lineTo(...B(17.2, 24.4))
        c.lineTo(...B(11.4, 29.4))
        c.closePath()
        fillIt(c, bar)
      })
      band(gb, t('t'), ...B(44.5, 16.55), { size: 8.5, bg: bar, color: pcol(o, 'tInk', '字色', WHITE), weight: 900, clean: true, radius: 2, rot: -2, w: 78.5, padX: 1.08, padY: 0.494, align: 'left', lift: true }, kb)
    })
    mod(o, 'chat', '双气泡图标', () => chatIcon(gb, ...B(85.3, 20.9), o.a, ap(o, 0.4, 0.4)))
    photoEdge(o, g, [0], 0.5, WHITE, ap(o, 0.2, 0.4))
    photoEdge(o, g, [1], 0.5, o.b, ap(o, 0.3, 0.4))
    mod(o, 'vs', 'VS 圆标', () => vs(g, ...q(50, 65.9), 8.53, 'circle', o.b, ap(o, 0.5, 0.5)))
    // 两张照片下面各一组「支持方 / 反对方 + 名字」胶囊（按照片定位）
    const sideTags = (i: number, side: string, col: string, name: string): void => {
      const p = cc(o, i)
      pill(g, side, p.cx, p.b + 0.95 * u, { size: 5.1, bg: col, fg: WHITE, weight: 800, w: 28, h: 1.588, radius: 2.5 }, ap(o, 0.6 + i * 0.05, 0.4))
      pill(g, name, p.cx, p.b + 10.8 * u, { size: 5, bg: WHITE, fg: INK, weight: 800, w: 28, h: 1.92, radius: 2.5 }, ap(o, 0.7 + i * 0.05, 0.4))
    }
    mod(o, 'l', '左方胶囊', () => sideTags(0, t('l'), o.a, t('ln')))
    mod(o, 'r', '右方胶囊', () => sideTags(1, t('r'), o.b, t('rn')))
    const l = cc(o, 0)
    mod(o, 'mic', '小麦克风', () => icon(g, 'mic', l.x + 8.2 * u, l.b - 2.2 * u, 2.9, o.a, ap(o, 0.9, 0.4)))
    // 结语第一行别贴着名字胶囊（方屏里胶囊相对画面变大、往下顶）：胶囊下沿 = 照片下沿 + 10.8 + 半个胶囊高 4.8
    const [ex, ey0] = q(50, 123.1)
    const ey = Math.max(ey0, Math.max(l.b, cc(o, 1).b) + (10.8 + 4.8 + 4.4) * u)
    mod(o, 'end', '结语', () => title(g, t('end'), ex, ey, ts.body(4.5, pcol(o, 'endInk', '字色', '#22314F'), { weight: 800, lh: 1.53, maxW: o.w * 0.9 }), ap(o, 0.9, 0.6)))
  }
})

// 10 我的一天 Vlog（参考格高 140.2）：米纸灰水彩 + 毛笔标题 + 细线 + 手写 Vlog + 右上名片
// + 竖时间轴（首末大点、第二行小点）+ 右列四张斜白边照 + 淡声波
pb({
  id: 'p10-day-timeline',
  name: '我的一天·时间轴',
  anim: 'drop',
  a: '#22355E',
  texts: [
    ['t', '标题', '我的一天'],
    ['en', '英文', 'Vlog'],
    ['name', '名字', '小橙'],
    ['sub', '副标', '日常记录'],
    ['list', '日程（时间 内容/…）', '07:00 起床早餐/09:00 工作学习/12:30 美食时间/15:00 运动健身/19:00 朋友聚会/22:00 沉浸阅读']
  ],
  cells: [
    cell(0.5712, 0.2675, 0.3815, 0.1605, { rotate: 1, mat: 'card' }),
    cell(0.584, 0.4144, 0.387, 0.1698, { rotate: -3, mat: 'card' }),
    cell(0.59, 0.5706, 0.381, 0.1961, { rotate: 2, mat: 'card' }),
    cell(0.546, 0.7532, 0.413, 0.2186, { rotate: 5, mat: 'card' })
  ],
  defaults: { round: 0.015 },
  under: layered((o) => bgPaper(pcol(o, 'bg', '纸色', '#EEE7DD'), 'rgba(110,90,60,0.06)')(o), blobs(['rgba(150,150,150,0.16)', 'rgba(170,165,160,0.14)'], 2)),
  over: (o, t, g) => {
    const H = 140.2
    const q = at10(o, H)
    const u = g.u
    photoEdge(o, g, [0, 1, 2, 3], 1.2, WHITE, ap(o, 0, 0.4))
    const T = grp(o, g, H, 13.4, 20.6)
    mod(o, 't', '标题 + Vlog', () => {
      rowsAt(g, t('t'), [T(13.4, 20.6)], [12.3], [-5.8], BR(12.3, o.a, { maxW: o.w * 0.56 }), ap(o, 0.1, 0.7))
      const kv = ap(o, 0.5, 0.5)
      withK(g, kv, () => {
        o.c.beginPath()
        o.c.moveTo(...T(29, 29.75))
        o.c.lineTo(...T(40.1, 29.75))
        strokeIt(o.c, o.a, 0.4 * u)
      })
      line(g, t('en'), ...T(41.5, 29), { size: 8, family: FONT.hand, weight: 700, color: o.a, align: 'left' }, kv)
    })
    mod(o, 'name', '作者名片', () => nameCard(o, g, t, ...q(74, 14.4), { r: 6.9, size: 4.6, ink: o.a, gap: 3.35, dy: -2.5, sub: 2.9, subDy: 3.35, subInk: 'rgba(40,40,40,0.55)' }, ap(o, 0.3, 0.5)))
    mod(o, 'list', '时间轴', () => {
      const rows = pairsOf(t('list'))
      const n = rows.length
      const [lx, ly0] = q(6.25, 40)
      const dots = rows.map((_, i) => (i === 0 || i === n - 1 ? 1.5 : i === 1 ? 0.8 : 0))
      const lineCol = rgba(pcol(o, 'lineCol', '轴线颜色', '#22355E'), 0.7)
      timeline(g, rows, lx, ly0, q(6.25, 120)[1], { size: 4.7, color: o.a, weight: 700, dot: o.a, lineCol, lineW: 0.4, timeW: 3.26, timeK: 0.94, dots, maxW: cc(o, 0).x - lx - 22 * u }, ap(o, 0.4, 1))
    })
    const [sx, sy] = q(29.6, 130.5)
    mod(o, 'wave', '声波', () => soundBars(g, sx, sy, 15 * u, 9 * u, rgba(pcol(o, 'waveCol', '颜色', '#22355E'), 0.22), 12, ap(o, 1, 0.4)))
  }
})

// 11 化妆前 vs 化妆后（参考格高 129.6）：米灰纸 + 一行毛笔粗黑（白描边）+ 黄手写 VS + 一张脸左半去饱和 / 右半原色、中间白线
// + 左下名片压图（白胶囊副标）+ 白字幕胶囊 + 黑墨小花体
pb({
  id: 'p10-makeup-split',
  name: '妆前妆后·同脸对比',
  a: YELLOW,
  texts: [
    ['l', '左标题', '化妆前'],
    ['r', '右标题', '化妆后'],
    ['name', '名字', '小美'],
    ['sub', '副标', '美妆教程'],
    ['say', '底部', '让你轻松get同款妆容~']
  ],
  cells: [cell(0.056, 0.2122, 0.8815, 0.5883)],
  defaults: { round: 0.0425 },
  under: (o) => bgPaper(pcol(o, 'bg', '纸色', '#EAE5DF'), 'rgba(0,0,0,0.04)')(o),
  over: (o, t, g) => {
    const H = 129.6
    const q = at10(o, H)
    const u = g.u
    const p = cc(o, 0)
    // 参考图左半「素颜」不是纯黑白，是褪色发白（还看得出肤色）；褪色程度可调（0 = 原色）
    const fade = pnum(o, 'fade', '左半褪色', 1, 0, 1, 0.01)
    if (fade > 0) grayRegion(o, p.x, p.y, p.w / 2, p.h, `saturate(${f3(1 - 0.7 * fade)}) brightness(${f3(1 + 0.05 * fade)}) contrast(${f3(1 - 0.07 * fade)})`)
    const k = ap(o, 0, 0.6)
    mod(o, 'line', '中间白线', () => {
      const col = rgba(pcol(o, 'lineCol', '颜色', WHITE), 0.95)
      if (k > 0) {
        o.c.save()
        o.c.beginPath()
        o.c.moveTo(p.cx, p.y)
        o.c.lineTo(p.cx, p.y + p.h * k)
        o.c.strokeStyle = col
        o.c.lineWidth = Math.max(1, 0.45 * u)
        o.c.stroke()
        o.c.restore()
      }
    })
    photoEdge(o, g, [0], 1, 'rgba(255,255,255,0.9)', k)
    const T = grp(o, g, H, 12.5, 18.75)
    const tO = ts.brush(11.9, INK, { stroke: 'rgba(255,255,255,0.9)', strokeW: 1.1, maxW: o.w * 0.4 })
    mod(o, 'l', '左标题', () => rowsAt(g, t('l'), [T(12.5, 18.75)], [11.9], [-4], tO, ap(o, 0.1, 0.5)))
    mod(o, 'vs', 'VS', () => title(g, 'VS', ...T(52.5, 16.5), { size: 10.8, family: FONT.hand, weight: 700, italic: true, color: o.a, rot: -4 }, ap(o, 0.4, 0.4)))
    mod(o, 'r', '右标题', () => rowsAt(g, t('r'), [T(70, 14.4)], [11], [-4], { ...tO, maxW: o.w * 0.34 }, ap(o, 0.3, 0.5)))
    const [ax, ay] = q(6.5, 98.1)
    mod(o, 'name', '作者名片', () =>
      nameCard(o, g, t, ax + 8.75 * u, ay, { r: 8.75, size: 5, ink: pcol(o, 'nameInk', '名字颜色', WHITE), gap: 3.5, dy: -1.85, sub: 3.6, subDy: 5.35, subInk: '#6B6F78', pill: 'rgba(255,255,255,0.85)', pillL: -3.1, pillH: 6.9, pillPad: 4.35, shadow: SH }, ap(o, 0.7, 0.5))
    )
    const C = grp(o, g, H, 6.25, 115.3)
    mod(o, 'say', '底部胶囊', () => pill(g, t('say'), ...C(46.9, 115.3), { size: 5, bg: pcol(o, 'sayBg', '胶囊颜色', WHITE), fg: pcol(o, 'sayInk', '字色', INK), weight: 700, w: 81.25, h: 2.12 }, ap(o, 0.9, 0.5)))
    mod(o, 'flourish', '小花体', () => flourish(g, ...C(77.5, 124.2), 11.25, '#2A2A2A', ap(o, 1.2, 0.5)))
  }
})

// 12 高效学习法（参考格高 124）：上半天蓝 + 下半斜切桌面照 + 藏青粗黑两行 + 浅蓝小笔触 + 右上名片
// + 三条编号白胶囊（藏青圆号）+ 蓝色干笔结语带（右端飞白点）
pb({
  id: 'p10-study-numbered',
  name: '高效学习法·编号胶囊',
  a: '#1F3F7A',
  // 结语笔刷带是比通用蓝更深的宝蓝
  b: '#1F5AD2',
  texts: [
    ['t', '标题', '高效学习法'],
    ['t2', '副标题', '3个实用技巧'],
    ['name', '名字', '学霸小陈'],
    ['sub', '副标', '学习干货'],
    ['list', '要点（/分隔）', '番茄工作法/费曼学习法/任务清单法'],
    ['end', '结语', '助你提升学习效率！']
  ],
  cells: [polyCell([[0, 0.3528], [1, 0.2621], [1, 1], [0, 1]])],
  under: (o) => bgSky(pcol(o, 'skyTop', '天空上色', '#A4CBF2'), pcol(o, 'skyBot', '天空下色', '#E6F1FC'))(o),
  over: (o, t, g) => {
    const H = 124
    const q = at10(o, H)
    const u = g.u
    mod(o, 'name', '作者名片', () => nameCard(o, g, t, ...q(73, 12.5), { r: 6.9, size: 3.75, ink: o.a, gap: 2.6, dy: -1.9, sub: 3.5, subDy: 3.4, subInk: 'rgba(30,58,110,0.6)' }, ap(o, 0.3, 0.5)))
    const T = grp(o, g, H, 11.1, 20.25)
    mod(o, 't', '标题 + 小笔触', () => {
      rowsAt(g, t('t'), [T(11.1, 20.25)], [9.75], [-7.4], ts.hei(9.75, o.a, { maxW: o.w * 0.56 }), ap(o, 0.1, 0.7))
      swash(g, ...T(25, 25.6), ...T(36.5, 20.6), rgba(pcol(o, 'swashCol', '笔触颜色', '#468CE1'), 0.85), ap(o, 0.6, 0.35), 1.3, 0.3)
    })
    mod(o, 't2', '副标题', () => rowsAt(g, t('t2'), [T(9.6, 33.5)], [6.9], [-7.4], ts.hei(6.9, o.a, { maxW: o.w * 0.5 }), ap(o, 0.45, 0.5)))
    const L = grp(o, g, H, 44, 75.9)
    mod(o, 'list', '编号胶囊', () => {
      const bg = pcol(o, 'listBg', '胶囊颜色', WHITE)
      const gap = pnum(o, 'listGap', '行距', 15.3, 10, 24, 0.1)
      pills(g, listOf(t('list')), ...L(44, 60.6), { size: 4.75, w: 46.25, h: 2.368, bg, color: o.a, weight: 800, badge: 'num', badgeBg: o.a, badgeX: 3.4, badgeR: 4, badgeSize: 4.4, textX: 11.9, gap, from: 'right' }, ap(o, 0.5, 0.9))
    })
    const [bx, by] = q(19, 112.2)
    mod(o, 'end', '结语笔刷带', () => {
      const kb = ap(o, 1, 0.6)
      band(g, t('end'), bx + 30.6 * u, by, { size: 5.1, bg: o.b, color: pcol(o, 'endInk', '字色', WHITE), weight: 900, rot: -8.7, w: 62, padY: 0.36, padX: 1.02, align: 'left', lift: true }, kb)
      // 右端飞白点
      withK(g, sub(kb, 0.6, 1), () => {
        const c = o.c
        const spots: Array<[number, number, number, string]> = [
          [63.5, -6.2, 0.7, WHITE],
          [65.2, -9.6, 0.5, o.b],
          [66.4, -4.4, 0.45, WHITE],
          [64.6, -11.4, 0.35, o.b]
        ]
        spots.forEach(([dx, dy, r, col]) => {
          c.beginPath()
          c.arc(bx + dx * u, by + dy * u, r * u, 0, TAU)
          fillIt(c, col)
        })
      })
    })
  }
})

// 13 开箱啦（参考格高 112.9）：粉白底 + 标题后一块白色柔边对话框（左下尖角）+ 主图（斜顶边）+ 右上名片
// + 底部白半透明托板上四个白框配件小格（小格保持参考图的方块比例）
const TILE13 = [0.075, 0.306, 0.531, 0.75]
pb({
  id: 'p10-unbox-tiles',
  name: '开箱啦·配件小格',
  anim: 'pop',
  a: '#1E2D5A',
  texts: [
    ['t', '标题', '开箱啦！\n看看里面有什么？'],
    ['name', '名字', '潮流小哥'],
    ['sub', '副标', '数码开箱']
  ],
  cells: [
    polyCell([[0.025, 0.3543], [0.975, 0.2214], [0.975, 0.7565], [0.025, 0.7565]], { anim: 'fade' }),
    ...TILE13.map((x) => cell(x, 0.7737, 0.206, 0.1302, { mat: 'card', iso: true }))
  ],
  defaults: { round: 0.03 },
  under: layered((o) => bgWash(pcol(o, 'bg', '底色', '#F7E9EE'), ['rgba(240,205,220,0.7)', 'rgba(255,248,250,0.9)'])(o), (o) => {
    // 配件小格下面一块白半透明托板（跟着小格走，不做元件）
    const g = gOf(o)
    const a = cc(o, 1)
    const b = cc(o, 4)
    card(g, a.x - 1.9 * g.u, a.y - 1.2 * g.u, b.r - a.x + 3.2 * g.u, a.h + 2.45 * g.u, 2, rgba(pcol(o, 'trayCol', '托板颜色', WHITE), 0.55), false)
  }),
  over: (o, t, g) => {
    const H = 112.9
    const q = at10(o, H)
    const u = g.u
    const c = o.c
    photoEdge(o, g, [1, 2, 3, 4], 1, WHITE, ap(o, 0.2, 0.4))
    mod(o, 'name', '作者名片', () => nameCard(o, g, t, ...q(70.25, 11.9), { r: 6.25, size: 3.75, ink: o.a, gap: 3.25, dy: -2.5, sub: 3.5, subDy: 3.1, subInk: 'rgba(40,40,60,0.6)' }, ap(o, 0.3, 0.5)))
    const T = grp(o, g, H, 11.25, 20)
    mod(o, 't', '标题 + 对话框', () => {
      // 白色柔边对话框：按标题斜角排的圆角块 + 左下尖角（尖角碰到主图上沿），边缘发虚
      const box = rgba(pcol(o, 'boxCol', '对话框颜色', WHITE), 0.78)
      withK(g, ap(o, 0.05, 0.5), () => {
        c.translate(...T(11.25, 20))
        c.rotate((-10 * Math.PI) / 180)
        c.beginPath()
        rrSub(c, -9 * u, -11 * u, 61 * u, 27 * u, 7 * u)
        c.moveTo(-2.5 * u, 15 * u)
        c.lineTo(-4.4 * u, 19.6 * u)
        c.lineTo(4 * u, 15 * u)
        c.shadowColor = 'rgba(255,255,255,0.95)'
        c.shadowBlur = 3 * u
        fillIt(c, box)
      })
      rowsAt(g, t('t'), [T(11.25, 20), T(9.4, 31.25)], [9.4, 6.25], [-10, -12], ts.hei(9.4, o.a, { maxW: o.w * 0.62 }), ap(o, 0.1, 0.8))
    })
  }
})

// 14 这座城市太适合慢生活了（参考格高 125.3）：整屏风景 + 藏青粗黑两行（每行垫一条白色干笔刷带）+ 右上名片
// + 底部三张白边方格（美食 / 景点 / 夜景，保持方块比例）
const TILE14 = [0.046, 0.355, 0.6625]
pb({
  id: 'p10-city-strips',
  name: '城市慢生活·撕纸条标题',
  anim: 'pop',
  a: '#1E3A6E',
  texts: [
    ['t', '标题', '这座城市\n太适合慢生活了'],
    ['name', '名字', '旅行小暖'],
    ['sub', '副标', '城市探索'],
    ['tags', '小格标签（/分隔）', '美食/景点/夜景']
  ],
  cells: [host(), ...TILE14.map((x) => cell(x, 0.7591, 0.2975, 0.1687, { mat: 'card', iso: true }))],
  defaults: { round: 0.05 },
  over: (o, t, g) => {
    const H = 125.3
    const q = at10(o, H)
    const u = g.u
    const c = o.c
    mod(o, 'name', '作者名片', () => nameCard(o, g, t, ...q(72.1, 12.5), { r: 6.9, size: 3.75, ink: o.a, gap: 1.9, dy: -1.5, sub: 3.5, subDy: 3.4, subInk: 'rgba(40,50,70,0.65)' }, ap(o, 0.3, 0.5)))
    const T = grp(o, g, H, 13.4, 25.6)
    mod(o, 't', '标题 + 白刷带', () => {
      const kt = ap(o, 0.1, 0.9)
      const bandCol = rgba(pcol(o, 'bandCol', '刷带颜色', WHITE), 0.86)
      // 每行白刷带：[往前伸, 往后伸, 上沿, 下沿]（单位）
      const geo: Array<[number, number, number, number]> = [
        [3.8, 5.6, -5.1, 5.1],
        [3.6, 5.8, -5.75, 5.75]
      ]
      const pre = (r: Row, i: number): void => {
        const [a, b, top, bot] = geo[Math.min(i, geo.length - 1)]
        rowBands(g, [[r, a, b, top, bot]], bandCol, clamp(kt * 2.2 - i * 0.5, 0, 1))
      }
      rowsAt(g, t('t'), [T(13.4, 25.6), T(13.75, 39.4)], [8.4], [-11.5, -12.9], ts.hei(8.4, o.a, { maxW: o.w * 0.7 }), kt, { pre })
    })
    photoEdge(o, g, [1, 2, 3], 0.6, WHITE, ap(o, 0.3, 0.4))
    // 小格下半的渐暗 + 标签字：小格自己的（跟着各自的格子走），不做元件
    const tags = listOf(t('tags'))
    const sh = shade(o, '小格压暗')
    const tagInk = pcol(o, 'tagInk', '小格标签字色', WHITE)
    for (let i = 1; i <= 3; i += 1) {
      const p = cc(o, i)
      const k = ap(o, 0.5 + i * 0.1, 0.4)
      if (k <= 0) continue
      // 小格下半压一层渐暗（按小格圆角裁），白字压得住
      c.save()
      c.beginPath()
      rrSub(c, p.x, p.y, p.w, p.h, Math.min(p.w, p.h) * 0.05)
      c.clip()
      const gr = c.createLinearGradient(0, p.b - p.h * 0.45, 0, p.b)
      gr.addColorStop(0, 'rgba(0,0,0,0)')
      gr.addColorStop(1, `rgba(0,0,0,${0.5 * sh * Math.min(1, k * 1.5)})`)
      c.fillStyle = gr
      c.fillRect(p.x, p.b - p.h * 0.45, p.w, p.h * 0.45)
      c.restore()
      line(g, tags[i - 1] ?? '', p.cx, p.b - 4.15 * u, { size: 4.4, weight: 800, color: tagInk, shadow: SH }, k)
    }
  }
})

// 15 我为什么选择了这条路（参考格高 128.3）：整屏人像 + 钢蓝半透明干笔大块垫两行白粗黑 + 块下白细线 + 右上名片 + 白色大圆角字幕框
pb({
  id: 'p10-story-brush',
  name: '选择这条路·蓝笔刷标题',
  a: '#5B8CC8',
  texts: [
    ['t1', '标题第一行', '我为什么'],
    ['t2', '标题第二行', '选择了这条路？'],
    ['name', '名字', '阿宁'],
    ['sub', '副标', '个人成长'],
    ['say', '气泡', '这一路走来，\n有太多故事想和你分享…']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const H = 128.3
    const q = at10(o, H)
    const u = g.u
    mod(o, 'name', '作者名片', () =>
      nameCard(o, g, t, ...q(73.75, 13.1), { r: 6.5, size: 4.4, ink: pcol(o, 'nameInk', '名字颜色', '#1C2E5C'), gap: 4.15, dy: -2.5, sub: 3, subDy: 3.15, subInk: 'rgba(255,255,255,0.92)' }, ap(o, 0.3, 0.5))
    )
    const T = grp(o, g, H, 11.9, 21.9)
    mod(o, 't', '标题 + 蓝色带', () => {
      const tO = ts.hei(8.7, pcol(o, 'tInk', '字色', WHITE), { shadow: 'rgba(0,0,0,0.18)', maxW: o.w * 0.68 })
      const r1 = rowInfo(g, t('t1'), T(11.9, 21.9), 8.7, -13, tO)
      const r2 = rowInfo(g, t('t2'), T(11.9, 33.75), 8.7, -13, tO)
      // 两行合成一块干笔色带（一次填充，两行之间不叠色）。行首往前伸的量比原来少 3 单位：参考图色块左沿在 x≈4.4，
      // 原来 9:16 里色带斜上去的左上角贴到了画面左边（整块放大时被画面边裁掉一截，缩放中心就偏了）
      rowBands(
        g,
        [
          [r1, 1.2, 4.2, -7, 7.1],
          [r2, 1.7, 5.2, -7.1, 7.3]
        ],
        rgba(o.a, pnum(o, 'bandA', '色带浓度', 0.8, 0, 1, 0.01)),
        ap(o, 0.05, 0.6)
      )
      rowsAt(g, t('t1'), [T(11.9, 21.9)], [8.7], [-13], tO, ap(o, 0.15, 0.5))
      rowsAt(g, t('t2'), [T(11.9, 33.75)], [8.7], [-13], tO, ap(o, 0.35, 0.5))
      swash(g, ...T(11.9, 44.2), ...T(67, 37.6), 'rgba(255,255,255,0.92)', ap(o, 0.8, 0.4), 0.75, 0.15)
    })
    const [bx, by] = q(8.1, 107.8)
    // 气泡字比别的格子粗一档（参考图 ≈700）
    mod(o, 'say', '白色气泡', () =>
      bubble(g, t('say'), bx + 35.3 * u, by, { size: 4.9, w: 70.65, color: pcol(o, 'sayInk', '字色', INK), bg: pcol(o, 'sayBg', '气泡颜色', WHITE), weight: 700, radius: 5.6, padX: 1.53, padY: 0.9, lh: 1.7 }, ap(o, 0.9, 0.6))
    )
  }
})

// 16 5 个提升幸福感的小习惯（参考格高 124.8）：粉色纸 + 细白内框 + INK 粗黑两行 + 淡粉刷痕 + 右上名片（头像 = 口播圆格）
// + 五条白半透明圆角卡（彩色圆标）+ 粉描边白胶囊
pb({
  id: 'p10-habit-icons',
  name: '五个小习惯·彩色图标清单',
  a: '#EE6B7C',
  texts: [
    ['t', '标题', '5个提升幸福感\n的小习惯'],
    ['name', '名字', '暖暖'],
    ['sub', '副标', '生活日常'],
    ['list', '习惯（/分隔）', '早睡早起/多喝水/坚持运动/阅读书籍/保持好心情'],
    ['end', '结语', '让生活变得更美好！']
  ],
  cells: [circleCell(0.775, 0.0954, 0.13, { role: 'face' })],
  under: (o) => bgWash(pcol(o, 'bg', '底色', '#F8D9D7'), ['rgba(250,200,200,0.6)', 'rgba(255,240,238,0.9)'])(o),
  over: (o, t, g) => {
    const H = 124.8
    const q = at10(o, H)
    const u = g.u
    frameMod(o, g, 1.3, 0.75, 0.35, 1.8, ap(o, 0, 0.5))
    photoEdge(o, g, [0], 0.6, WHITE, ap(o, 0, 0.4))
    const a = cc(o, 0)
    // 头像就是口播圆格：元件只有名字 + 副标（跟着圆格定位）
    mod(o, 'name', '名字', () =>
      nameCard(o, g, t, a.cx, a.cy, { r: a.w / 2 / u, face: true, size: 4.4, ink: pcol(o, 'nameInk', '名字颜色', INK), gap: 3.1, dy: -2.15, sub: 2.9, subDy: 3.35, subInk: 'rgba(31,36,48,0.55)' }, ap(o, 0.2, 0.5))
    )
    mod(o, 't', '标题', () => title(g, t('t'), ...q(6.5, 16.25), ts.hei(8.1, pcol(o, 'tInk', '字色', '#1C1C22'), { align: 'left', lh: 1.31, maxW: o.w * 0.62 }), ap(o, 0.1, 0.7)))
    mod(o, 'brush', '淡粉刷痕', () => swash(g, ...q(72.75, 33.75), ...q(94, 25), rgba(pcol(o, 'brushCol', '颜色', '#EC8C96'), 0.32), ap(o, 0.6, 0.5), 1.8, 0.2))
    const L = grp(o, g, H, 13.4, 69.4)
    mod(o, 'list', '习惯清单', () => {
      const bg = rgba(pcol(o, 'listBg', '卡片颜色', WHITE), 0.72)
      const ink = pcol(o, 'listInk', '字色', '#2B2B33')
      const gap = pnum(o, 'listGap', '行距', 13.75, 9, 20, 0.05)
      pills(g, listOf(t('list')), ...L(13.4, 41.9), { size: 5.4, w: 73.1, h: 2.315, bg, color: ink, weight: 700, badge: 'icon', icons: ['alarm', 'water', 'dumbbell', 'book', 'smile'], iconBgs: ['#F6B93B', '#4C8DF6', '#F0616D', '#9B6CF2', '#F59E3B'], badgeX: 10.85, badgeR: 3.5, textX: 19.1, radius: 2, gap }, ap(o, 0.4, 1))
    })
    const [px, py] = q(22.75, 115)
    mod(o, 'end', '结语胶囊', () => pill(g, t('end'), px + 27.2 * u, py, { size: 4.75, bg: WHITE, fg: INK, weight: 900, outline: o.a, w: 54.35, h: 2.1 }, ap(o, 1.1, 0.5)))
  }
})

// 17 城市 vs 乡村（参考格高 120.8）：深藏青 + 一行白粗黑 + 黄手写 VS + 左右两张白细边高图 + 黄笔刷提问压住图底
pb({
  id: 'p10-city-vs-country',
  name: '城市vs乡村·二选一',
  anim: 'reveal',
  a: YELLOW,
  texts: [
    ['l', '左', '城市'],
    ['r', '右', '乡村'],
    ['q', '提问', '你更喜欢哪种生活？']
  ],
  cells: [cell(0.044, 0.2483, 0.437, 0.6258), cell(0.506, 0.2483, 0.444, 0.6258)],
  under: (o) => bgFill(pcol(o, 'bg', '底色', '#1B2440'))(o),
  over: (o, t, g) => {
    const q = at10(o, 120.8)
    photoEdge(o, g, [0, 1], 0.4, 'rgba(255,255,255,0.92)', ap(o, 0, 0.4))
    const tO = (ink: string): TitleOpt => ts.hei(11.25, ink, { bold: 0.02, maxW: o.w * 0.34 })
    mod(o, 'l', '左标题', () => rowsAt(g, t('l'), [q(20.6, 20)], [11.25], [-3], tO(pcol(o, 'lInk', '字色', WHITE)), ap(o, 0.1, 0.5)))
    mod(o, 'vs', 'VS', () => title(g, 'VS', ...q(51.25, 19.4), { size: 10.5, family: FONT.hand, weight: 700, italic: true, color: o.a, rot: -3 }, ap(o, 0.5, 0.4)))
    mod(o, 'r', '右标题', () => rowsAt(g, t('r'), [q(71.9, 16.9)], [11.25], [-3], tO(pcol(o, 'rInk', '字色', WHITE)), ap(o, 0.3, 0.5)))
    mod(o, 'q', '提问笔刷带', () => band(g, t('q'), ...q(59.05, 102.9), { size: 5.9, bg: o.a, color: pcol(o, 'qInk', '字色', INK), weight: 900, rot: -8.7, w: 63.8, padY: 0.4, lift: true }, ap(o, 0.8, 0.6)))
  }
})

// 18 慢一点（参考格高 109）：整屏暖色人像（左侧压暗）+ 白色大引号 + 三行白手写楷 + 白细线 + 下引号 + 左下名片（灰胶囊）
pb({
  id: 'p10-slow-quote',
  name: '慢一点·大引号金句',
  texts: [
    ['t', '金句', '慢一点\n才是生活的\n正确打开方式'],
    ['name', '名字', '小鹿'],
    ['sub', '副标', '生活感悟']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const H = 109
    const q = at10(o, H)
    const u = g.u
    scrimX(o, 0, 0.75, 0.5 * shade(o))
    const Q = grp(o, g, H, 10.25, 42.5)
    mod(o, 't', '金句（引号 + 三行）', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      quote(g, ...Q(11, 29.4), 5.2, ink, true, ap(o, 0.1, 0.4))
      rowsAt(g, t('t'), [Q(10.25, 42.5), Q(10.25, 52.4), Q(10.25, 62.3)], [6.75], [-7.3], ts.kai(6.75, ink, { weight: 700, bold: 0.03, shadow: SH, maxW: o.w * 0.62 }), ap(o, 0.3, 1))
      swash(g, ...Q(7.75, 71.6), ...Q(29.5, 68.8), rgba(ink, 0.92), ap(o, 1.2, 0.4), 0.5, 0.1)
      quote(g, ...Q(36.6, 70.9), 5.2, ink, false, ap(o, 1.3, 0.4))
    })
    const [ax, ay] = q(5.85, 92.5)
    mod(o, 'name', '作者名片', () =>
      nameCard(o, g, t, ax + 6.9 * u, ay, { r: 6.9, ring: 0.6, size: 4.1, ink: pcol(o, 'nameInk', '名字颜色', WHITE), gap: 3.1, dy: -1.9, sub: 3.4, subDy: 4.7, subInk: '#4A4A4A', subWt: 500, pill: 'rgba(225,225,225,0.8)', pillL: -1.5, pillH: 5.6, pillPad: 0.95, shadow: SH }, ap(o, 0.8, 0.5))
    )
  }
})

// 19 VLOG 一周日常（参考格高 121.4）：浅天蓝纸 + 蓝粗斜 VLOG + 小纸飞机 + 蓝手写楷「一周日常」+ 右上名片 + 四张错落白边照
// + 蓝手写两行 + 弧形箭头（粉星起、黄点收）
pb({
  id: 'p10-week-collage',
  name: '一周日常·错落拼贴',
  anim: 'drop',
  a: '#1E5BB5',
  b: '#F48FB1',
  texts: [
    ['en', '英文', 'VLOG'],
    ['t', '标题', '一周日常'],
    ['name', '名字', '小夏'],
    ['sub', '副标', '记录生活'],
    ['note', '手写', '生活很简单\n也很美好']
  ],
  cells: [
    cell(0.044, 0.2986, 0.475, 0.283, { rotate: -2, mat: 'card' }),
    cell(0.51, 0.2216, 0.4025, 0.2521, { rotate: -3, mat: 'card' }),
    cell(0.0625, 0.5815, 0.4815, 0.3089, { rotate: -3, mat: 'card' }),
    cell(0.5375, 0.4633, 0.4, 0.2574, { rotate: -2, mat: 'card' })
  ],
  // 横屏：斜放的格子按中心比例落位，四张会被拉开成左右两团 → 按竖版的相对位置（×0.75，16:9 的参考框缩放）收成居中的一簇
  // 横向间距按 16:9 参考框（宽 ≈0.42 倍）收、簇心在 0.47；竖向保持比例（高度不够再收，标题 / 名片会被顶到）
  cellsWide: [
    cell(0.1442, 0.2986, 0.475, 0.283, { rotate: -2, mat: 'card' }),
    cell(0.3618, 0.2216, 0.4025, 0.2521, { rotate: -3, mat: 'card' }),
    cell(0.1501, 0.5815, 0.4815, 0.3089, { rotate: -3, mat: 'card' }),
    cell(0.3741, 0.4633, 0.4, 0.2574, { rotate: -2, mat: 'card' })
  ],
  defaults: { round: 0.012 },
  under: (o) => bgWash(pcol(o, 'bg', '底色', '#D8E7F6'), ['rgba(175,205,240,0.6)', 'rgba(246,250,255,0.9)'])(o),
  over: (o, t, g) => {
    const H = 121.4
    const q = at10(o, H)
    const u = g.u
    photoEdge(o, g, [0, 1, 2, 3], 1.4, WHITE, ap(o, 0, 0.4))
    mod(o, 'name', '作者名片', () =>
      nameCard(o, g, t, ...q(73.1, 12.1), { r: 6.5, size: 4.4, ink: pcol(o, 'nameInk', '名字颜色', INK), gap: 3.5, dy: -2.1, sub: 3, subDy: 3.5, subInk: 'rgba(31,36,48,0.55)' }, ap(o, 0.3, 0.5))
    )
    const T = grp(o, g, H, 20, 15)
    mod(o, 'en', 'VLOG + 纸飞机', () => {
      title(g, t('en'), ...T(20, 15), ts.en(10.6, o.a, { italic: true, rot: -7.5, maxW: o.w * 0.4 }), ap(o, 0.1, 0.5))
      dPlane(g, ...T(35.3, 8.1), 2.2, o.a, ap(o, 0.5, 0.5), -20, 0)
    })
    // 参考图「一周日常」字距拉开、往上斜得更陡
    mod(o, 't', '一周日常', () => rowsAt(g, t('t'), [T(11.25, 27.4)], [9.6], [-12], ts.kai(9.6, o.a, { weight: 700, bold: 0.035, ls: 0.12, maxW: o.w * 0.54 }), ap(o, 0.4, 0.6)))
    // 手写两行 + 箭头：竖屏在右下那张照片正下方；横屏照片收成一簇后挪到这簇右边
    const N0 = grp(o, g, H, 65, 96.25)
    let N = N0
    if (wide(o)) {
      const [x0, y0] = N0(65, 96.25)
      const dx = Math.max(cc(o, 1).r, cc(o, 3).r) + 10 * u - x0
      const dy = cc(o, 3).b - 4 * u - y0
      N = (x, y) => {
        const p = N0(x, y)
        return [p[0] + dx, p[1] + dy]
      }
    }
    mod(o, 'note', '手写两行', () => rowsAt(g, t('note'), [N(65, 96.25), N(68.1, 103.5)], [5.6], [-9], ts.kai(5.6, o.a, { weight: 700, bold: 0.03, maxW: o.w * 0.3 }), ap(o, 0.9, 0.7)))
    mod(o, 'arrow', '弧形箭头', () => {
      const ka = ap(o, 1.3, 0.5)
      dArrow(g, ...N(63.2, 110.3), ...N(75.6, 108.4), o.a, ka, 0.3, 0.42)
      dStar(g, ...N(61.6, 108.8), 1.3, o.b, ka, true)
      withK(g, sub(ka, 0.7, 1), () => {
        o.c.beginPath()
        o.c.arc(...N(76.6, 107.7), 0.65 * u, 0, TAU)
        fillIt(o.c, YELLOW)
      })
    })
  }
})

// 20 感谢观看下期见（参考格高 124）：整屏晚霞 + 白行楷两行（居中）+ 白细线回勾 + 大头像名片 + 珊瑚红「+ 关注」
// + 点赞 / 评论 / 分享（竖分隔线）
pb({
  id: 'p10-thanks-follow',
  name: '感谢观看·关注互动栏',
  a: '#F0465A',
  texts: [
    ['t', '标题', '感谢观看\n下期见！'],
    ['name', '名字', '阿杰'],
    ['sub', '副标', '关注我'],
    ['follow', '关注按钮', '+ 关注'],
    ['bar', '互动栏（/分隔）', '点赞/评论/分享']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const H = 124
    const q = at10(o, H)
    const u = g.u
    const sh = shade(o)
    dim(o, 0.1 * sh)
    scrim(o, 1, 0.55, 0.55 * sh)
    const T = grp(o, g, H, 47.5, 19.2)
    mod(o, 't', '标题 + 细线', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      rowsAt(g, t('t'), [T(47.5, 19.2), T(48.75, 33.5)], [10.6], [-10.5], BR(10.6, ink, { shadow: SH, maxW: o.w * 0.76 }), ap(o, 0.1, 1), { center: true })
      const p1 = T(67.75, 40)
      const lc = rgba(ink, 0.92)
      swash(g, ...T(30.9, 48.1), ...p1, lc, ap(o, 1, 0.4), 0.7, 0.15)
      zig(g, p1, -12.4, lc, ap(o, 1.3, 0.25), 6, 2.6, 0.55)
    })
    // 名片 + 关注这一行：竖屏 / 方屏按格宽比例铺满；横屏按单位收成居中的一组（不然头像和关注按钮被拉到画面两头）
    const R = wide(o) ? grp(o, g, H, 50.1, 73.6) : q
    const [ax, ay] = R(8.15, 73.5)
    mod(o, 'name', '作者名片', () =>
      nameCard(o, g, t, ax + 10.6 * u, ay, { r: 10.6, ring: 0.75, size: 4.75, ink: pcol(o, 'nameInk', '名字颜色', WHITE), gap: 4.65, dy: -2.6, sub: 4.4, subDy: 4, subInk: 'rgba(255,255,255,0.92)', subWt: 600, shadow: SH }, ap(o, 0.7, 0.5))
    )
    mod(o, 'follow', '关注按钮', () => pill(g, t('follow'), ...R(92.1, 73.8), { size: 4.75, bg: o.a, fg: pcol(o, 'followInk', '字色', WHITE), weight: 800, w: 25.6, h: 1.98, align: 'right' }, ap(o, 0.9, 0.5)))
    mod(o, 'bar', '互动栏', () => {
      const labels = listOf(t('bar'))
      socialBar(g, [['heart', labels[0] ?? ''], ['chat', labels[1] ?? ''], ['share', labels[2] ?? '']], ...q(49.95, 102.8), 72, { dividers: true, size: 6.67, labelK: 0.66, labelWt: 800, iconCol: pcol(o, 'barIcon', '图标颜色', WHITE) }, ap(o, 1.1, 0.7))
    })
  }
})
