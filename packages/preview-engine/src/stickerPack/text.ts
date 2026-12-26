/**
 * 文字：标题、人名条、引用、字幕、章节、倒计时这类「排版」贴纸。
 *
 * 统一调性：编辑排版风——墨黑 / 纸白为底，配一个强调色（荧光青柠、亮橙、钴蓝），
 * 讲究字重对比和留白；动作以「排版动效」为主：遮罩揭开、逐字进场、打字、翻牌、扫光。
 * 坐标与时间约定见 kit.ts。
 */

import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import { F, PI, TAU, c01, cut, ease, fill, lg, pColor, pText, pack, rgba, rr, rrc, seg, shade, stroke, text, type PackSpec, type S } from './kit'

export const TEXT_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  TEXT_STICKERS.push(pack({ ...spec, cat: 'text' }))
}

const INK = '#111317'
const WHITE = '#FFFFFF'
const LIME = '#D4FF3A'
const ORANGE = '#FF6A2B'
const BLUE = '#3A6BFF'
const PAPER = '#F4F1EA'
const PINK = '#FF4F8B'

/** 水平遮罩揭开：从 x0 到 x1 按 u 裁剪，fn 里画内容 */
function reveal(s: S, x0: number, x1: number, y0: number, y1: number, u: number, fn: () => void): void {
  if (u <= 0) return
  const c = s.c
  c.save()
  c.beginPath()
  c.rect(x0, y0, (x1 - x0) * c01(u), y1 - y0)
  c.clip()
  fn()
  c.restore()
}

/** 粗衬线 / 黑体标题字（白字 + 墨色描边 + 落影） */
function title(s: S, str: string, x: number, y: number, size: number, col = WHITE, maxW = 220, family = F.hei, sp = 0): void {
  text(s, str, x, y, { size, font: family, weight: 900, fill: col, st: [[INK, size * 0.16]], sh: ['rgba(0,0,0,0.35)', 8, 3], maxW, sp })
}

add({
  id: 'pk-text-typewriter',
  name: '打字机',
  box: [260, 120],
  at: [0.5, 0.8],
  kw: '打字机 打字 逐字 文字出现 光标 输入 字幕 typing',
  note: '纸白长条上文字一个一个敲出来，每敲一个字小幅下压，绿色方块光标跟在末尾闪烁，敲完后光标继续闪',
  params: [pText('text', '文字', '这是一段打字机效果'), pColor('accent', '光标色', LIME)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', LIME)
    const str = s.str('text', '这是一段打字机效果')
    const list = [...str]
    const size = K.fitSize(s, str, 24, 200, F.mono, 700)
    const e = s.still ? 1 : ease.out3(s.in(0.3))
    const bar = (): void => rrc(c, 0, 0, 240 * e, 60, 8)
    cut(s, bar, { w: 4 })
    bar()
    fill(c, PAPER)
    const n = s.still ? list.length : Math.floor(seg(t, 0.35, 0.35 + list.length * 0.09) * list.length)
    const shown = list.slice(0, n).join('')
    const full = K.measure(s, str, size, F.mono, 700)
    const w = K.measure(s, shown, size, F.mono, 700)
    const x0 = -full / 2
    const fresh = s.still ? 0 : 1 - c01(((t - 0.35) % 0.09) / 0.09)
    text(s, shown, x0, 1 + (n < list.length ? fresh : 0), { size, font: F.mono, weight: 700, fill: INK, align: 'left' })
    if (s.still || Math.floor(t * 2.4) % 2 === 0 || n < list.length) {
      rr(c, x0 + w + 2, -size * 0.55, size * 0.55, size * 1.1, 1)
      fill(c, col)
    }
  }
})

add({
  id: 'pk-text-lower-third',
  name: '人名条',
  box: [270, 120],
  at: [0.3, 0.82],
  kw: '人名条 字幕条 身份条 名字 职位 嘉宾 采访 下三分之一 lower third',
  note: '强调色竖条先「唰」地落下，黑色名字条从竖条后面向右滑出，接着白色职位小条错位跟出，名字逐字淡入，整体轻微视差',
  params: [pText('text', '名字', '张小明'), pText('text2', '职位', '资深剪辑师 · 10 年经验'), pColor('accent', '强调色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    const x0 = -120
    const vu = s.still ? 1 : ease.out3(seg(t, 0, 0.3))
    rr(c, x0, -34, 10, 74 * vu, 2)
    fill(c, col)
    const nu = s.still ? 1 : ease.out3(seg(t, 0.2, 0.6))
    reveal(s, x0 + 10, x0 + 250, -40, 4, nu, () => {
      c.save()
      c.translate((1 - nu) * -40, 0)
      rr(c, x0 + 10, -34, 190, 40, 0)
      fill(c, INK)
      text(s, s.str('text', '张小明'), x0 + 26, -13, { size: 24, font: F.hei, weight: 900, fill: WHITE, align: 'left', sp: 3, maxW: 160 })
      c.restore()
    })
    const ju = s.still ? 1 : ease.out3(seg(t, 0.4, 0.8))
    reveal(s, x0 + 10, x0 + 260, 6, 40, ju, () => {
      c.save()
      c.translate((1 - ju) * -60, 0)
      rr(c, x0 + 10, 6, 220, 28, 0)
      fill(c, WHITE)
      text(s, s.str('text2', '资深剪辑师 · 10 年经验'), x0 + 26, 20.5, { size: 13, font: F.hei, weight: 800, fill: INK, align: 'left', maxW: 196 })
      c.restore()
    })
  }
})

add({
  id: 'pk-text-split-title',
  name: '分割大标题',
  box: [270, 150],
  at: [0.5, 0.42],
  kw: '大标题 标题 片头 开场 主题 分割 遮罩 揭幕 title',
  note: '一道强调色横线从中间向两边拉开，大标题上半从线上方、下半从线下方分别「推」出来合成整字，英文副标随后逐字展开',
  params: [pText('text', '标题', '主标题'), pText('text2', '英文', 'MAIN TITLE'), pColor('accent', '强调色', LIME)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', LIME)
    const lu = s.still ? 1 : ease.io3(seg(t, 0, 0.4))
    const tu = s.still ? 1 : ease.out3(seg(t, 0.3, 0.75))
    const str = s.str('text', '主标题')
    const sz = 58
    for (const half of [-1, 1]) {
      c.save()
      c.beginPath()
      if (half < 0) c.rect(-140, -80, 280, 80)
      else c.rect(-140, 0, 280, 80)
      c.clip()
      c.translate(0, half * (1 - tu) * 60)
      title(s, str, 0, -6, sz, WHITE, 250)
      c.restore()
    }
    // 字合拢后横线落到标题下面当下划线，不横穿字面
    const drop1 = s.still ? 1 : ease.io3(seg(t, 0.72, 1.05))
    rr(c, -120 * lu, K.lerp(-2, 29, drop1), 240 * lu, 4, 2)
    fill(c, col)
    const eu = s.still ? 1 : seg(t, 0.7, 1.2)
    const en = s.str('text2', 'MAIN TITLE')
    K.chars(s, en, 0, 46, { size: 13, font: F.black, weight: 900, fill: col, sp: 6, maxW: 240 }, (i, n) => {
      const k = c01(eu * n - i)
      if (k <= 0) return null
      return { a: k, y: (1 - k) * 8 }
    })
  }
})

add({
  id: 'pk-text-quote',
  name: '金句引用',
  box: [260, 160],
  at: [0.5, 0.5],
  kw: '金句 引用 名言 语录 引号 quote 台词 一句话',
  note: '巨大的强调色左引号先砸下来，金句文字逐行从下往上淡入，右下角引号随后落下，最后出现「—— 出处」小字',
  params: [pText('text', '金句', '慢慢来，比较快'), pText('text2', '出处', '—— 某位前辈'), pColor('accent', '引号色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    const q1 = s.still ? 1 : ease.back(seg(t, 0, 0.3), 2.2)
    const q2 = s.still ? 1 : ease.back(seg(t, 0.7, 1.0), 2.2)
    if (q1 > 0) {
      c.save()
      K.scaleAt(c, -96, -40, Math.max(0.001, q1))
      text(s, '“', -96, -24, { size: 110, font: F.serif, weight: 900, fill: col })
      c.restore()
    }
    const tu = s.still ? 1 : ease.out3(seg(t, 0.25, 0.7))
    c.save()
    c.globalAlpha *= tu
    title(s, s.str('text', '慢慢来，比较快'), 0, 2 + (1 - tu) * 20, 32, WHITE, 220)
    c.restore()
    if (q2 > 0) {
      c.save()
      K.scaleAt(c, 100, 40, Math.max(0.001, q2))
      text(s, '”', 100, 66, { size: 90, font: F.serif, weight: 900, fill: col })
      c.restore()
    }
    const su = s.still ? 1 : ease.out3(seg(t, 0.9, 1.3))
    c.save()
    c.globalAlpha *= su
    // 出处放在右引号左边，不被它压住
    text(s, s.str('text2', '—— 某位前辈'), 68 - (1 - su) * 20, 46, { size: 14, font: F.song, weight: 700, align: 'right', fill: rgba(WHITE, 0.85), st: [[INK, 3]], maxW: 150 })
    c.restore()
  }
})

add({
  id: 'pk-text-big-number',
  name: '数字大字',
  box: [240, 160],
  at: [0.5, 0.45],
  kw: '数字 大数字 数据 统计 百分比 增长 计数 count 数据展示',
  note: '超大号数字从 0 快速滚到目标值（末位多转几圈），数字右上的单位小字弹出，下方强调色进度横线按比例画出，配说明文字',
  params: [pText('text', '数字', '98%'), pText('text2', '说明', '的人都不知道'), pColor('accent', '强调色', LIME)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', LIME)
    const u = s.still ? 1 : ease.out3(seg(t, 0.1, 1.2))
    const str = K.countUp(s.str('text', '98%'), u)
    title(s, str, 0, -12, 78, WHITE, 220, F.cond)
    const num = Number((s.str('text', '98%').match(/\d+(\.\d+)?/) ?? ['100'])[0])
    const ratio = num <= 100 ? num / 100 : 1
    const lu = s.still ? 1 : ease.io2(seg(t, 0.4, 1.3))
    rr(c, -100, 38, 200, 6, 3)
    fill(c, rgba(WHITE, 0.2))
    rr(c, -100, 38, 200 * ratio * lu, 6, 3)
    fill(c, col)
    const de = s.still ? 1 : ease.out3(seg(t, 0.9, 1.3))
    c.save()
    c.globalAlpha *= de
    text(s, s.str('text2', '的人都不知道'), 0, 64, { size: 16, font: F.hei, weight: 800, fill: WHITE, st: [[INK, 4]], maxW: 200 })
    c.restore()
  }
})

add({
  id: 'pk-text-glitch',
  name: '故障字',
  box: [260, 130],
  at: [0.5, 0.4],
  kw: '故障 glitch 赛博 信号干扰 错位 科技感 失真 RGB',
  note: '白字周期性「抽搐」：红青两色通道左右错开，横向切片随机错位，偶尔闪一下扫描线和噪点，平时稳定只留轻微色边',
  params: [pText('text', '文字', 'GLITCH'), pColor('accent', '通道色', '#00F0FF')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#00F0FF')
    const str = s.str('text', 'GLITCH')
    const size = 54
    const ph = s.still ? 0.05 : (t % 1.4) / 1.4
    const burst = ph < 0.16 ? 1 : 0
    const amp = 2 + burst * 8 * (0.5 + 0.5 * K.noise(t * 40, 2))
    const draw = (col2: string, dx: number): void => {
      text(s, str, dx, 0, { size, font: F.black, weight: 900, fill: col2, maxW: 230 })
    }
    c.save()
    c.globalCompositeOperation = 'lighter'
    draw(rgba('#FF2A4A', 0.85), -amp)
    draw(rgba(col, 0.85), amp)
    c.restore()
    if (burst && !s.still) {
      for (let i = 0; i < 5; i += 1) {
        const y = -30 + K.rnd(i + Math.floor(t * 20), 3) * 60
        const h = 4 + K.rnd(i, 5) * 8
        c.save()
        c.beginPath()
        c.rect(-130, y, 260, h)
        c.clip()
        c.translate((K.rnd(i + Math.floor(t * 20), 7) - 0.5) * 30, 0)
        draw(WHITE, 0)
        c.restore()
      }
      c.save()
      c.globalAlpha *= 0.3
      for (let y = -40; y < 40; y += 4) {
        c.fillStyle = '#FFFFFF'
        c.fillRect(-130, y, 260, 1)
      }
      c.restore()
    } else draw(WHITE, 0)
  }
})

add({
  id: 'pk-text-neon',
  name: '霓虹字',
  box: [260, 130],
  at: [0.5, 0.3],
  kw: '霓虹 霓虹灯 发光字 夜店 灯牌 neon 氛围 闪烁',
  note: '粉色霓虹灯管字通电：先「滋滋」不规则闪烁几下，随后稳定发光，外光晕缓缓呼吸，灯管中心是亮白芯',
  params: [pText('text', '文字', 'OPEN'), pColor('accent', '灯管色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const str = s.str('text', 'OPEN')
    const fl = [0.1, 0.18, 0.3, 0.36, 0.5, 0.62]
    let on = 1
    if (!s.still && t < 0.7) on = fl.reduce((acc, v, i) => (t > v ? (i % 2 ? 1 : 0.15) : acc), 0.1)
    const br = s.still ? 1 : t < 0.7 ? 1 : 0.85 + 0.15 * Math.sin(t * 2.5)
    const o = { size: 60, font: F.black, weight: 900, maxW: 240, sp: 4 }
    text(s, str, 0, 0, { ...o, fill: rgba(col, 0.01), st: [[rgba(shade(col, -0.5), 0.6), 7]] })
    if (on > 0.2) {
      c.save()
      c.globalAlpha *= on * br
      K.glow(s, rgba(col, 1), 24)
      text(s, str, 0, 0, { ...o, fill: rgba(col, 0.01), st: [[col, 6]] })
      c.restore()
      c.save()
      c.globalAlpha *= on
      text(s, str, 0, 0, { ...o, fill: rgba(col, 0.01), st: [['#FFE8F0', 2]] })
      c.restore()
    }
  }
})

add({
  id: 'pk-text-wave',
  name: '波浪字',
  box: [260, 120],
  at: [0.5, 0.5],
  kw: '波浪字 跳动 律动 逐字 可爱 活泼 音乐 节奏',
  note: '每个字按顺序上下起伏形成一道波浪，浪峰经过的字会被染成强调色并略微放大，持续循环',
  params: [pText('text', '文字', '跟着节奏摇摆'), pColor('accent', '浪峰色', LIME)],
  draw: (s) => {
    const t = s.t
    const col = s.col('accent', LIME)
    const e = s.still ? 1 : ease.out3(s.in(0.3))
    K.chars(s, s.str('text', '跟着节奏摇摆'), 0, 4, { size: 36, font: F.hei, weight: 900, fill: WHITE, st: [[INK, 6]], sh: ['rgba(0,0,0,0.3)', 6, 3], maxW: 240 }, (i, n) => {
      const ph = s.still ? i / n : t * 1.2 - i / n
      const w = Math.sin(ph * TAU)
      const peak = Math.max(0, w)
      return { y: -w * 10 * e, sc: 1 + peak * 0.12, fill: peak > 0.6 ? col : WHITE, a: e }
    })
  }
})

add({
  id: 'pk-text-drop-letters',
  name: '逐字砸落',
  box: [260, 130],
  at: [0.5, 0.4],
  kw: '砸落 逐字 弹出 冲击 震撼 标题 重磅 打字',
  note: '每个字从上方加速砸下，落地压扁再回弹，带一点灰尘小粒子，最后一个字落下时整行轻轻一震',
  params: [pText('text', '文字', '重磅消息'), pColor('accent', '最后一字色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    const str = s.str('text', '重磅消息')
    const n = [...str].length
    const lastHit = 0.15 + (n - 1) * 0.15 + 0.25
    const shake = s.still ? 0 : Math.sin(seg(t, lastHit, lastHit + 0.3) * PI * 4) * 3 * (1 - seg(t, lastHit, lastHit + 0.3))
    c.save()
    c.translate(0, shake)
    K.chars(s, str, 0, 8, { size: 48, font: F.hei, weight: 900, fill: WHITE, st: [[INK, 8]], sh: ['rgba(0,0,0,0.35)', 8, 4], maxW: 240 }, (i) => {
      const t0 = 0.15 + i * 0.15
      const u = s.still ? 1 : seg(t, t0, t0 + 0.25)
      if (u <= 0) return null
      const y = (1 - ease.in3(u)) * -120
      const sq = s.still || u < 1 ? 0 : Math.sin(seg(t, t0 + 0.25, t0 + 0.45) * PI)
      return { y: y + sq * 4, sx: 1 + sq * 0.2, sy: 1 - sq * 0.2, fill: i === n - 1 ? col : WHITE }
    })
    c.restore()
    if (!s.still) {
      for (let i = 0; i < n; i += 1) {
        const t0 = 0.15 + i * 0.15 + 0.25
        K.sparks(s, { n: 5, x: (i - (n - 1) / 2) * 50, y: 36, t0, dur: 0.35, r0: 4, r1: 22, size: 2.2, colors: [rgba(WHITE, 0.8)], seed: i + 1 })
      }
    }
  }
})

add({
  id: 'pk-text-block-reveal',
  name: '色块揭字',
  box: [270, 130],
  at: [0.5, 0.5],
  kw: '色块 揭开 遮罩 转场 标题 擦除 动效标题 wipe',
  note: '强调色色块从左往右扫过伸长到满，再从左往右收走，色块经过后露出黑底白字标题，下一行副标同样被第二块色块揭开',
  params: [pText('text', '标题', '色块揭字效果'), pText('text2', '副标', 'BLOCK REVEAL'), pColor('accent', '色块色', BLUE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLUE)
    const rows: Array<[string, number, number, number, number, string]> = [
      [s.str('text', '色块揭字效果'), -16, 44, 30, 0.05, col],
      [s.str('text2', 'BLOCK REVEAL'), 26, 26, 14, 0.35, ORANGE]
    ]
    for (const [str, y, h, size, t0, bc] of rows) {
      const w = Math.min(250, K.measure(s, str, size, F.hei, 900, size < 20 ? 4 : 0) + 24)
      const x0 = -w / 2
      const a = s.still ? 1 : ease.io3(seg(t, t0, t0 + 0.35))
      const b = s.still ? 1 : ease.io3(seg(t, t0 + 0.35, t0 + 0.7))
      if (b > 0) {
        c.save()
        c.beginPath()
        c.rect(x0, y - h / 2 - 1, w * b, h + 2)
        c.clip()
        rr(c, x0, y - h / 2, w, h, 2)
        fill(c, size < 20 ? WHITE : INK)
        text(s, str, 0, y + 0.5, { size, font: F.hei, weight: 900, fill: size < 20 ? INK : WHITE, sp: size < 20 ? 4 : 0, maxW: w - 12 })
        c.restore()
      }
      const l = x0 + w * b
      const r = x0 + w * a
      if (r > l + 0.1) {
        rr(c, l, y - h / 2, r - l, h, 2)
        fill(c, bc)
      }
    }
  }
})

add({
  id: 'pk-text-chapter',
  name: '章节标题',
  box: [260, 150],
  at: [0.5, 0.45],
  kw: '章节 第一章 Chapter 段落 分段 目录 篇章 Part 01',
  note: '「CHAPTER」小字先淡入，超大描边数字「01」由描边逐渐填实，一条细线从数字下方向右延伸，章节名随线滑出',
  params: [pText('text', '编号', '01'), pText('text2', '章节名', '开始之前'), pColor('accent', '强调色', LIME)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', LIME)
    const a = s.still ? 1 : ease.out3(seg(t, 0, 0.3))
    c.save()
    c.globalAlpha *= a
    text(s, 'CHAPTER', -60, -52, { size: 12, font: F.black, weight: 900, fill: col, sp: 6, align: 'left' })
    c.restore()
    const num = s.str('text', '01')
    const fu = s.still ? 1 : ease.io2(seg(t, 0.15, 0.8))
    const o = { size: 80, font: F.black, weight: 900, align: 'left' as CanvasTextAlign, maxW: 140 }
    text(s, num, -62, -6, { ...o, fill: rgba(WHITE, 0.01), st: [[WHITE, 3]] })
    reveal(s, -70, 80, -50 + (1 - fu) * 90, 40, 1, () => text(s, num, -62, -6, { ...o, fill: WHITE }))
    const lu = s.still ? 1 : ease.io3(seg(t, 0.6, 1.0))
    rr(c, -60, 40, 170 * lu, 2.4, 1.2)
    fill(c, col)
    const nu = s.still ? 1 : ease.out3(seg(t, 0.8, 1.2))
    reveal(s, -60, 120, 46, 76, nu, () => text(s, s.str('text2', '开始之前'), -60, 60, { size: 20, font: F.hei, weight: 900, fill: WHITE, st: [[INK, 4]], align: 'left', sp: 3, maxW: 170 }))
  }
})

add({
  id: 'pk-text-karaoke',
  name: '卡拉OK字幕',
  box: [280, 110],
  at: [0.5, 0.86],
  kw: '卡拉OK 字幕 歌词 逐字变色 唱词 KTV 跟唱 演唱',
  note: '白字字幕从左往右被强调色逐字「填充」，填色前沿有一道亮边，填满后整句闪一下，下一轮重新开始',
  params: [pText('text', '歌词', '跟着我一起唱起来'), pColor('accent', '填充色', '#FFD23A')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#FFD23A')
    const str = s.str('text', '跟着我一起唱起来')
    const size = K.fitSize(s, str, 32, 250, F.hei, 900)
    const w = K.measure(s, str, size, F.hei, 900)
    const P = 3
    const u = s.still ? 0.6 : c01(((t - 0.2) % P) / (P * 0.8))
    const o = { size, font: F.hei, weight: 900, st: [[INK, size * 0.2]] as Array<[K.Paint, number]>, sh: ['rgba(0,0,0,0.3)', 6, 3] as [string, number, number], maxW: 260 }
    text(s, str, 0, 0, { ...o, fill: WHITE })
    const x = -w / 2 + w * u
    reveal(s, -w / 2 - 4, w / 2 + 4, -size, size, u, () => text(s, str, 0, 0, { ...o, fill: lg(c, -w / 2, 0, w / 2, 0, col, ORANGE) }))
    if (u > 0 && u < 1) {
      c.save()
      c.globalAlpha *= 0.8
      rr(c, x - 1.5, -size * 0.6, 3, size * 1.2, 1.5)
      fill(c, WHITE)
      c.restore()
    }
    rr(c, -w / 2, size * 0.75, w, 3, 1.5)
    fill(c, rgba(WHITE, 0.25))
    rr(c, -w / 2, size * 0.75, w * u, 3, 1.5)
    fill(c, col)
  }
})

add({
  id: 'pk-text-shine-gold',
  name: '流光金字',
  box: [260, 130],
  at: [0.5, 0.4],
  kw: '流光 金字 扫光 质感 高级 奢华 标题 金属字',
  note: '厚重金属金色标题，一道亮白斜光从左往右周期性扫过字面，字底有深色厚度和柔和金光晕',
  params: [pText('text', '文字', '年度盛典'), pColor('accent', '光晕色', '#FFD36B')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FFD36B')
    const str = s.str('text', '年度盛典')
    const e = s.still ? 1 : ease.out3(s.in(0.5))
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * 12)
    // 光晕只在最底层打一次；立体字每层都带光晕会糊成一团
    c.save()
    K.glow(s, rgba(col, 0.55), 12)
    text(s, str, 1.5, 3, { size: 56, font: F.song, weight: 900, fill: '#3A2408', st: [['#3A2408', 6]], maxW: 240, sp: 4 })
    c.restore()
    K.block(s, str, 0, 0, { size: 56, font: F.song, weight: 900, fill: K.gold(c, -28, 28), st: [['#3A2408', 5]], maxW: 240, sp: 4 }, 4, '#4A2E08', 0.6, 1)
    const u = s.still ? -1 : seg(s.ph(2.4, 0.4), 0, 0.45)
    if (u > 0 && u < 1) {
      const x = K.lerp(-150, 150, u)
      text(s, str, 0, 0, { size: 56, font: F.song, weight: 900, fill: lg(c, x - 30, -30, x + 30, 30, 'rgba(255,255,255,0)', 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0)'), maxW: 240, sp: 4 })
    }
    c.restore()
  }
})

add({
  id: 'pk-text-outline-fill',
  name: '描边填充',
  box: [260, 130],
  at: [0.5, 0.4],
  kw: '描边 填充 空心字 实心 灌满 液体 标题 动效字',
  note: '空心描边字先出现，强调色像液体一样从字底往上灌满，液面带波纹起伏，灌满后整字轻轻一跳',
  params: [pText('text', '文字', 'FULL'), pColor('accent', '液体色', BLUE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLUE)
    const str = s.str('text', 'FULL')
    const o = { size: 76, font: F.black, weight: 900, maxW: 240, sp: 2 }
    const u = s.still ? 1 : ease.io2(seg(t, 0.3, 1.4))
    const hop = s.still ? 0 : Math.sin(seg(t, 1.4, 1.65) * PI) * -8
    c.save()
    c.translate(0, hop)
    text(s, str, 0, 0, { ...o, fill: rgba(INK, 0.6), st: [[WHITE, 4]] })
    const top = K.lerp(40, -40, u)
    c.save()
    c.beginPath()
    c.moveTo(-130, 60)
    for (let x = -130; x <= 130; x += 10) c.lineTo(x, top + Math.sin(x * 0.06 + t * 6) * (u < 1 ? 4 : 0))
    c.lineTo(130, 60)
    c.closePath()
    c.clip()
    text(s, str, 0, 0, { ...o, fill: lg(c, 0, -38, 0, 38, shade(col, 0.4), col, shade(col, -0.3)), st: [[WHITE, 4]] })
    c.restore()
    c.restore()
  }
})

add({
  id: 'pk-text-split-flap',
  name: '翻牌字',
  box: [270, 120],
  at: [0.5, 0.2],
  kw: '翻牌 机场 车站 翻页 字牌 split flap 时刻表 复古',
  note: '机场翻牌显示屏：每格字牌上下两半「哗啦啦」快速翻过随机字符，从左到右依次停在目标字母，中缝一道暗线',
  params: [pText('text', '文字', 'BOARDING'), pColor('accent', '字色', '#FFD23A')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#FFD23A')
    const str = s.str('text', 'BOARDING').toUpperCase()
    const list = [...str].slice(0, 10)
    const n = list.length
    const cw = Math.min(28, 240 / n)
    const x0 = -((n - 1) * cw) / 2
    const pool = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    list.forEach((ch, i) => {
      const stop = 0.3 + i * 0.12
      const done = s.still || t >= stop
      const flipK = done ? 0 : (t * 18) % 1
      const cur = done ? ch : pool[Math.floor(t * 18 + i * 7) % pool.length]
      const x = x0 + i * cw
      const card = (): void => rrc(c, x, 0, cw - 4, 52, 5)
      cut(s, card, { w: 2.5, blur: 4, oy: 2 })
      card()
      fill(c, lg(c, 0, -26, 0, 26, '#2A2E36', '#14161B'))
      c.save()
      c.translate(x, 0)
      c.scale(1, done ? 1 : Math.max(0.2, Math.abs(Math.cos(flipK * PI))))
      text(s, cur, 0, 2, { size: 34, font: F.cond, weight: 800, fill: done ? col : WHITE })
      c.restore()
      rr(c, x - cw / 2 + 2, -0.8, cw - 4, 1.6, 0)
      fill(c, 'rgba(0,0,0,0.75)')
    })
  }
})

add({
  id: 'pk-text-ticker',
  name: '滚动字条',
  box: [280, 70],
  at: [0.5, 0.94],
  kw: '滚动 字条 跑马灯 滚动字幕 公告 通知 ticker 走字',
  note: '黑色细长条左端固定一个强调色标签块，右侧文字从右向左无缝循环滚动，两端渐隐',
  params: [pText('text', '标签', '提示'), pText('text2', '滚动文字', '本视频仅供学习参考 · 欢迎关注获取更多干货 · '), pColor('accent', '标签色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    const e = s.still ? 1 : ease.out3(s.in(0.35))
    const W = 270 * e
    const bar = (): void => rr(c, -W / 2, -18, W, 36, 4)
    cut(s, bar, { w: 3 })
    bar()
    fill(c, INK)
    const tagW = 54
    const str = s.str('text2', '本视频仅供学习参考 · 欢迎关注获取更多干货 · ')
    const sw = K.measure(s, str, 15, F.hei, 800)
    c.save()
    c.beginPath()
    c.rect(-W / 2 + tagW, -18, W - tagW, 36)
    c.clip()
    const off = s.still ? 0 : (t * 50) % Math.max(1, sw)
    for (let k = 0; k < 3; k += 1) text(s, str, -W / 2 + tagW + 10 - off + k * sw, 0.5, { size: 15, font: F.hei, weight: 800, fill: WHITE, align: 'left' })
    c.fillStyle = lg(c, W / 2 - 30, 0, W / 2, 0, rgba(INK, 0), INK)
    c.fillRect(W / 2 - 30, -18, 30, 36)
    c.restore()
    rr(c, -W / 2, -18, tagW, 36, 4)
    fill(c, col)
    K.poly(c, [-W / 2 + tagW, -18, -W / 2 + tagW + 10, 0, -W / 2 + tagW, 18])
    fill(c, col)
    text(s, s.str('text', '提示'), -W / 2 + tagW / 2, 0.5, { size: 15, font: F.hei, weight: 900, fill: WHITE, maxW: tagW - 8 })
  }
})

add({
  id: 'pk-text-ribbon-title',
  name: '飘带标题',
  box: [270, 120],
  at: [0.5, 0.2],
  kw: '飘带 标题 横幅 丝带 节日 庆祝 标签 banner',
  note: '一条强调色飘带从中间向两侧展开，两端燕尾翻折出现，标题文字随飘带一起轻轻波动起伏',
  params: [pText('text', '标题', '本期精彩内容'), pColor('accent', '飘带色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const u = s.still ? 1 : ease.out3(seg(t, 0, 0.5))
    const W = 200 * u
    const wv = (x: number): number => (s.still ? 0 : Math.sin(x * 0.03 + t * 3) * 3)
    if (u > 0.85) {
      for (const d of [-1, 1]) {
        const x = d * W / 2
        K.poly(c, [x, -12 + wv(x), x + d * 34, -12 + wv(x) + 6, x + d * 24, 10, x + d * 34, 30, x, 24 + wv(x)])
        fill(c, shade(col, -0.35))
        K.poly(c, [x, 24 + wv(x), x - d * 10, 18 + wv(x), x, 14])
        fill(c, shade(col, -0.6))
      }
    }
    const body = (): void => {
      c.beginPath()
      for (let x = -W / 2; x <= W / 2; x += 8) c.lineTo(x, -22 + wv(x))
      for (let x = W / 2; x >= -W / 2; x -= 8) c.lineTo(x, 18 + wv(x))
      c.closePath()
    }
    cut(s, body, { w: 3.5 })
    body()
    fill(c, lg(c, 0, -22, 0, 18, shade(col, 0.3), col, shade(col, -0.2)))
    K.gloss(s, body, -22, -4, 0.3)
    c.save()
    body()
    c.clip()
    K.chars(s, s.str('text', '本期精彩内容'), 0, -2, { size: 22, font: F.hei, weight: 900, fill: WHITE, sp: 3, maxW: 180 }, (_i, _n, cx) => ({ y: wv(cx) }))
    c.restore()
  }
})

add({
  id: 'pk-text-signature',
  name: '手写签名',
  box: [260, 130],
  at: [0.75, 0.82],
  kw: '签名 手写 书写 落款 签字 署名 手写体 作者',
  note: '花体签名从左往右被一支笔尖「写」出来（笔尖光点跟随），写完后下方一道飘逸的下划线甩出，右下小字落款日期',
  params: [pText('text', '签名', 'Your Name'), pText('text2', '落款', '2026.10'), pColor('accent', '墨色', WHITE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', WHITE)
    const str = s.str('text', 'Your Name')
    const size = K.fitSize(s, str, 46, 220, F.script, 700)
    const w = K.measure(s, str, size, F.script, 700)
    const u = s.still ? 1 : ease.io2(seg(t, 0.1, 1.2))
    reveal(s, -w / 2 - 10, w / 2 + 10, -50, 40, u, () => {
      c.save()
      c.rotate(-0.05)
      text(s, str, 0, -6, { size, font: F.script, weight: 700, fill: col, sh: ['rgba(0,0,0,0.45)', 6, 2] })
      c.restore()
    })
    if (u > 0 && u < 1) {
      c.save()
      K.glow(s, rgba(col, 1), 10)
      K.circ(c, -w / 2 - 10 + (w + 20) * u, -6 + Math.sin(u * 30) * 10, 3)
      fill(c, col)
      c.restore()
    }
    const lu = s.still ? 1 : ease.out3(seg(t, 1.15, 1.5))
    const pts: K.Pt[] = K.bez([-w / 2, 24], [-w / 6, 34], [w / 4, 14], [w / 2 + 16, 22], 30)
    K.trim(c, pts, lu)
    stroke(c, col, 2.4)
    const du = s.still ? 1 : ease.out3(seg(t, 1.4, 1.7))
    c.save()
    c.globalAlpha *= du
    text(s, s.str('text2', '2026.10'), w / 2 - 10, 44, { size: 12, font: F.mono, weight: 700, fill: rgba(col, 0.75), st: [[rgba(INK, 0.6), 3]] })
    c.restore()
  }
})

add({
  id: 'pk-text-bounce-wow',
  name: '弹跳英文',
  box: [260, 130],
  at: [0.5, 0.4],
  kw: '弹跳 英文 WOW 字母 跳动 卡通 可爱 惊叹 OMG',
  note: '粗胖英文字母各自颜色不同，依次弹起落下像在蹦床上，落地时压扁，彼此错拍持续蹦跶，背后一层彩色错位影',
  params: [pText('text', '文字', 'WOW!'), pColor('accent', '影色', BLUE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLUE)
    const cols = [LIME, ORANGE, PINK, '#FFD23A', '#3AE0FF']
    const str = s.str('text', 'WOW!')
    const e = s.still ? 1 : ease.back(s.in(0.4), 2)
    c.save()
    c.scale(e, e)
    c.save()
    c.translate(5, 5)
    K.chars(s, str, 0, 6, { size: 70, font: F.fun, weight: 900, fill: col, maxW: 240 }, (i) => {
      const ph = s.still ? 0.5 : (t * 1.6 + i * 0.22) % 1
      return { y: -Math.sin(ph * PI) * 22 }
    })
    c.restore()
    K.chars(s, str, 0, 6, { size: 70, font: F.fun, weight: 900, fill: WHITE, st: [[INK, 9]], maxW: 240 }, (i) => {
      const ph = s.still ? 0.5 : (t * 1.6 + i * 0.22) % 1
      const h = Math.sin(ph * PI)
      const sq = ph > 0.9 || ph < 0.1 ? 1 - Math.abs(ph > 0.5 ? ph - 1 : ph) * 10 : 0
      return { y: -h * 22, sx: 1 + sq * 0.15, sy: 1 - sq * 0.15, fill: cols[i % cols.length] }
    })
    c.restore()
  }
})

add({
  id: 'pk-text-countdown',
  name: '倒计时 321',
  sec: 3.4,
  box: [200, 200],
  at: [0.5, 0.5],
  kw: '倒计时 321 3 2 1 开始 准备 计时 GO 预备',
  note: '圆环倒计时：3、2、1 每个数字砸出来再缩小淡出，外圈环每秒画满一圈，最后蹦出强调色「GO!」并迸出彩点',
  params: [pText('text', '结尾字', 'GO!'), pColor('accent', '强调色', LIME)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', LIME)
    const k = s.still ? 3 : Math.floor(t / 0.8)
    const fr = s.still ? 0.5 : (t % 0.8) / 0.8
    const ring = (): void => K.circ(c, 0, 0, 74)
    cut(s, ring, { w: 4 })
    ring()
    fill(c, rgba(INK, 0.9))
    if (k < 3) {
      c.beginPath()
      c.arc(0, 0, 66, -PI / 2, -PI / 2 + TAU * fr)
      stroke(c, col, 6)
      const n = 3 - k
      const sc = fr < 0.2 ? K.lerp(1.8, 1, ease.out3(fr / 0.2)) : K.lerp(1, 0.8, (fr - 0.2) / 0.8)
      c.save()
      c.globalAlpha *= fr > 0.8 ? 1 - (fr - 0.8) / 0.2 : 1
      c.scale(sc, sc)
      text(s, String(n), 0, 4, { size: 86, font: F.black, weight: 900, fill: WHITE })
      c.restore()
    } else {
      const u = s.still ? 1 : seg(t, 2.4, 2.7)
      c.save()
      c.scale(K.popScale(u, 0.3, 2.4), K.popScale(u, 0.3, 2.4))
      text(s, s.str('text', 'GO!'), 0, 4, { size: 58, font: F.black, weight: 900, fill: col, maxW: 130 })
      c.restore()
      K.circ(c, 0, 0, 66)
      stroke(c, col, 6)
      K.sparks(s, { n: 14, t0: 2.4, dur: 0.7, r0: 70, r1: 110, size: 3.6, colors: [col, ORANGE, PINK, WHITE], kind: 'star', seed: 5 })
    }
  }
})

// ── 静态 ─────────────────────────────────────────────────────────────

add({
  id: 'pk-text-title-card',
  name: '黑白标题卡',
  still: true,
  box: [260, 130],
  at: [0.5, 0.2],
  kw: '标题卡 标题 黑白 极简 杂志 封面字 片头 title',
  note: '墨黑矩形块上白色粗宋大标题，左上角强调色小方块，下方细线 + 英文小字，极简编辑风',
  params: [pText('text', '标题', '极简标题'), pText('text2', '英文', 'MINIMAL TITLE'), pColor('accent', '强调色', LIME)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', LIME)
    const p = (): void => rr(c, -120, -52, 240, 104, 2)
    cut(s, p, { w: 4 })
    p()
    fill(c, INK)
    rr(c, -120, -52, 14, 14, 0)
    fill(c, col)
    text(s, s.str('text', '极简标题'), 0, -8, { size: 40, font: F.song, weight: 900, fill: WHITE, sp: 6, maxW: 210 })
    rr(c, -80, 22, 160, 1.4, 0)
    fill(c, rgba(WHITE, 0.5))
    text(s, s.str('text2', 'MINIMAL TITLE'), 0, 36, { size: 10, font: F.black, weight: 900, fill: rgba(WHITE, 0.75), sp: 5, maxW: 200 })
  }
})

add({
  id: 'pk-text-caption-box',
  name: '说明框',
  still: true,
  box: [250, 120],
  at: [0.3, 0.8],
  kw: '说明框 注释 说明 解说 备注 信息框 文字框 caption',
  note: '纸白半透明说明框，左侧强调色粗竖条，上方小号加粗「说明」标签，正文两行深色文字',
  params: [pText('text', '标签', '说明'), pText('text2', '正文', '这里可以写一段补充说明文字'), pColor('accent', '竖条色', BLUE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    const p = (): void => rr(c, -115, -44, 230, 88, 6)
    cut(s, p, { w: 4 })
    p()
    fill(c, rgba(PAPER, 0.96))
    rr(c, -115, -44, 8, 88, 0)
    fill(c, col)
    text(s, s.str('text', '说明'), -96, -22, { size: 13, font: F.hei, weight: 900, fill: col, align: 'left', sp: 2 })
    text(s, s.str('text2', '这里可以写一段补充说明文字'), -96, 10, { size: 16, font: F.hei, weight: 800, fill: INK, align: 'left', maxW: 196 })
  }
})

add({
  id: 'pk-text-hash-tag',
  name: '标签字',
  still: true,
  box: [200, 80],
  at: [0.2, 0.12],
  kw: '标签 # tag 关键词 分类 话题 小标签 角标',
  note: '墨黑胶囊小标签，前缀强调色「#」，白色粗体关键词，简洁利落',
  params: [pText('text', '关键词', '干货分享'), pColor('accent', '#色', LIME)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', LIME)
    const str = s.str('text', '干货分享')
    const w = Math.min(180, K.measure(s, str, 20, F.hei, 900) + 56)
    const p = (): void => rrc(c, 0, 0, w, 44, 22)
    cut(s, p, { w: 4 })
    p()
    fill(c, INK)
    text(s, '#', -w / 2 + 22, 1, { size: 24, font: F.black, weight: 900, fill: col })
    text(s, str, 12, 1, { size: 20, font: F.hei, weight: 900, fill: WHITE, maxW: w - 50 })
  }
})

add({
  id: 'pk-text-quote-card',
  name: '引号卡',
  still: true,
  box: [240, 150],
  at: [0.5, 0.5],
  kw: '引号 引用 语录 金句卡 名言 文摘 quote',
  note: '纸白卡片左上一枚大号强调色引号，中间黑色宋体金句，右下灰色出处，卡片底边一道强调色粗线',
  params: [pText('text', '金句', '保持热爱，奔赴山海'), pText('text2', '出处', '— 佚名'), pColor('accent', '强调色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', ORANGE)
    const p = (): void => rr(c, -110, -62, 220, 124, 10)
    cut(s, p, { w: 4.5 })
    p()
    fill(c, PAPER)
    c.save()
    p()
    c.clip()
    rr(c, -110, 56, 220, 6, 0)
    fill(c, col)
    c.restore()
    text(s, '“', -84, -30, { size: 70, font: F.serif, weight: 900, fill: col })
    text(s, s.str('text', '保持热爱，奔赴山海'), 0, 0, { size: 22, font: F.song, weight: 900, fill: INK, maxW: 190 })
    text(s, s.str('text2', '— 佚名'), 90, 34, { size: 12, font: F.song, weight: 700, fill: rgba(INK, 0.55), align: 'right' })
  }
})

add({
  id: 'pk-text-chapter-num',
  name: '章节编号',
  still: true,
  box: [160, 160],
  at: [0.15, 0.2],
  kw: '编号 01 序号 第一部分 Part 章节号 大数字',
  note: '超大空心描边数字「01」，右下压一块强调色小方块写着「PART」，数字下方细线',
  params: [pText('text', '编号', '01'), pText('text2', '小字', 'PART'), pColor('accent', '强调色', LIME)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', LIME)
    text(s, s.str('text', '01'), 0, -6, { size: 100, font: F.black, weight: 900, fill: rgba(INK, 0.4), st: [[WHITE, 4]], sh: ['rgba(0,0,0,0.4)', 8, 3], maxW: 150 })
    rr(c, 10, 30, 62, 24, 2)
    fill(c, col)
    text(s, s.str('text2', 'PART'), 41, 42.5, { size: 13, font: F.black, weight: 900, fill: INK, sp: 3, maxW: 56 })
    rr(c, -64, 64, 128, 2, 1)
    fill(c, WHITE)
  }
})

add({
  id: 'pk-text-magazine',
  name: '杂志刊头',
  still: true,
  box: [260, 140],
  at: [0.5, 0.12],
  kw: '杂志 刊头 封面 时尚 VOGUE 大片 期刊 masthead',
  note: '时尚杂志刊头：超大细高衬线英文字压在上方，下方一行小字期号与日期，左右两条细分隔线，强调色小圆点',
  params: [pText('text', '刊名', 'STYLE'), pText('text2', '期号', 'ISSUE 07 · OCT 2026'), pColor('accent', '强调色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', ORANGE)
    text(s, s.str('text', 'STYLE'), 0, -14, { size: 78, font: F.serif, weight: 900, fill: WHITE, st: [[INK, 3]], sh: ['rgba(0,0,0,0.4)', 8, 3], sp: 6, maxW: 250 })
    for (const d of [-1, 1]) {
      rr(c, d > 0 ? 70 : -120, 40, 50, 1.4, 0)
      fill(c, WHITE)
    }
    text(s, s.str('text2', 'ISSUE 07 · OCT 2026'), 0, 41, { size: 10, font: F.black, weight: 900, fill: WHITE, sp: 3, st: [[INK, 3]], maxW: 130 })
    K.circ(c, 112, -48, 6)
    fill(c, col)
  }
})

add({
  id: 'pk-text-die-cut',
  name: '贴纸字',
  still: true,
  box: [250, 130],
  at: [0.5, 0.5],
  kw: '贴纸字 刀模 白边 立体字 可爱 标签字 文字贴纸',
  note: '强调色粗圆体文字外包一圈厚厚的白色刀模边和柔和投影，像真的贴在画面上的贴纸，轻微倾斜',
  params: [pText('text', '文字', '超好用！'), pColor('accent', '字色', PINK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PINK)
    c.save()
    c.rotate(-0.06)
    text(s, s.str('text', '超好用！'), 0, 2, { size: 52, font: F.fun, weight: 900, fill: lg(c, 0, -26, 0, 26, shade(col, 0.35), col, shade(col, -0.2)), st: [[WHITE, 18], [rgba(INK, 0.15), 19]], sh: ['rgba(0,0,0,0.35)', 10, 4], maxW: 220 })
    c.restore()
  }
})

add({
  id: 'pk-text-underline-title',
  name: '下划线标题',
  still: true,
  box: [260, 110],
  at: [0.5, 0.18],
  kw: '下划线 标题 小标题 段落标题 重点标题 强调',
  note: '白色粗体小标题，底部一道半高的强调色粗色带垫在文字下半部，像手账标题',
  params: [pText('text', '标题', '今天的三个技巧'), pColor('accent', '色带色', LIME)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', LIME)
    const str = s.str('text', '今天的三个技巧')
    const w = Math.min(240, K.measure(s, str, 32, F.hei, 900) + 16)
    K.poly(c, [-w / 2, 4, w / 2 + 4, 2, w / 2, 20, -w / 2 - 4, 22])
    fill(c, rgba(col, 0.9))
    text(s, str, 0, 0, { size: 32, font: F.hei, weight: 900, fill: WHITE, st: [[INK, 6]], maxW: 230 })
  }
})

add({
  id: 'pk-text-vertical',
  name: '竖排标题',
  still: true,
  box: [120, 240],
  at: [0.12, 0.5],
  kw: '竖排 竖版 标题 中式 书法 古风 侧边标题 纵向',
  note: '墨黑竖长条上白色宋体竖排大字，顶部强调色小方印，底部细竖线和英文小字竖排',
  params: [pText('text', '标题', '人间烟火'), pColor('accent', '印色', '#E8382F')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#E8382F')
    const p = (): void => rr(c, -36, -110, 72, 220, 2)
    cut(s, p, { w: 4 })
    p()
    fill(c, INK)
    rrc(c, 0, -88, 22, 22, 2)
    fill(c, col)
    text(s, '印', 0, -87, { size: 13, font: F.song, weight: 900, fill: WHITE })
    K.vtext(s, s.str('text', '人间烟火'), 0, 10, 36, { size: 32, font: F.song, weight: 900, fill: WHITE })
    rr(c, -0.7, 82, 1.4, 22, 0)
    fill(c, rgba(WHITE, 0.6))
  }
})

add({
  id: 'pk-text-dialog',
  name: '台词框',
  still: true,
  box: [260, 120],
  at: [0.5, 0.82],
  kw: '台词 对白 「」 引号 角色说 旁白 剧情 对话',
  note: '半透明黑底长条，左侧白色角色名小牌，正文用直角引号「」包住，适合剧情台词和旁白',
  params: [pText('text', '角色', '旁白'), pText('text2', '台词', '那一年，我们都还很年轻'), pColor('accent', '名牌色', BLUE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    const p = (): void => rr(c, -125, -26, 250, 60, 6)
    cut(s, p, { w: 3.5, a: 0.2 })
    p()
    fill(c, rgba(INK, 0.85))
    rr(c, -125, -44, 70, 26, 4)
    fill(c, col)
    text(s, s.str('text', '旁白'), -90, -30.5, { size: 13, font: F.hei, weight: 900, fill: WHITE, maxW: 60 })
    text(s, `「${s.str('text2', '那一年，我们都还很年轻')}」`, 0, 5, { size: 18, font: F.song, weight: 900, fill: WHITE, maxW: 230 })
  }
})
