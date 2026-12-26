/**
 * 表情包：原创角色「糯米猫」（白色团子猫）配一句话。
 * 啊？ / 就这？ / 我裂开了 / 笑不活了 / 懂了懂了 / 下次一定。
 *
 * 角色手写 Canvas 2D（粗线描边 + 平涂 + 贴纸白边），单位与时间约定见 kit.ts。
 * 猫的原点在身子中间：耳尖约 y=-80，脚底约 y=54，身子左右约 ±70，尾巴在右边伸到 x≈100。
 */

import type { MotionParamDef } from '../motionParams'
import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import { F, PI, TAU, c01, ease, fill, lerp, pColor, pRange, pSelect, pText, pToggle, pack, rgba, stroke, text, type C, type PackSpec, type Pt, type S } from './kit'

export const MEME_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat' | 'box' | 'sec'>): void => {
  MEME_STICKERS.push(pack({ ...spec, cat: 'meme', box: [220, 220], sec: 3 }))
}

const INK = '#2B2220'
const PINK = '#FF9AAE'
const MOUTH = '#7A2233'
const FACES: Record<string, string> = { fun: F.fun, hei: F.hei, song: F.song, kai: F.kai, brush: F.brush }

// ── 参数 ────────────────────────────────────────────────────────────

/** 台词样式参数：没填台词时都收起来 */
const onText = (p: MotionParamDef): MotionParamDef => ({ ...p, group: 'text', when: [{ key: 'text', not: [''] }] })

/** 台词 + 这一款自己的 + 猫的长相 + 台词样式 */
function params(caption: string, own: MotionParamDef[]): MotionParamDef[] {
  return [
    pText('text', '台词', caption),
    ...own,
    pColor('fur', '毛色', '#FFFFFF'),
    pSelect('pattern', '花色', 'patch', [['none', '纯色'], ['patch', '耳朵花斑'], ['tabby', '虎斑'], ['calico', '三花']]),
    { ...pColor('patch', '花纹颜色', '#F7A944'), when: [{ key: 'pattern', not: ['none'] }] },
    { ...pColor('patch2', '第二花色', '#5A4640'), when: [{ key: 'pattern', is: ['calico'] }] },
    pColor('ink', '线条颜色', INK),
    pRange('line', '线条粗细', 4, 1.5, 7, 0.1),
    pColor('pink', '耳朵、鼻头、腮红颜色', PINK),
    pRange('blush', '腮红浓度', 0.8, 0, 1, 0.01),
    pToggle('whiskers', '胡须', true),
    pToggle('tuft', '头顶呆毛', true),
    pRange('edgeW', '白边宽度', 5, 0, 12, 0.5),
    { ...pColor('edge', '白边颜色', '#FFFFFF'), when: [{ key: 'edgeW', not: [0] }] },
    pRange('breath', '呼吸起伏', 1, 0, 3, 0.05, 'anim'),
    onText(pRange('textSize', '台词字号', 30, 14, 48, 1)),
    onText(pSelect('textFace', '台词字体', 'fun', [['fun', '圆体'], ['hei', '黑体'], ['song', '宋体'], ['kai', '楷体'], ['brush', '毛笔']])),
    onText(pColor('textColor', '台词颜色', INK)),
    onText(pColor('textEdge', '台词描边颜色', '#FFFFFF')),
    onText(pSelect('textPos', '台词位置', 'bottom', [['bottom', '猫下面'], ['top', '猫上面']])),
    onText(pRange('textDelay', '台词几秒后出现', 0.2, 0, 1.5, 0.05, 'text', '秒'))
  ]
}

type Look = {
  fur: string
  pattern: string
  patch: string
  patch2: string
  ink: string
  line: number
  pink: string
  blush: number
  whiskers: boolean
  tuft: boolean
  edgeW: number
  edge: string
}

function lookOf(s: S): Look {
  return {
    fur: s.col('fur', '#FFFFFF'),
    pattern: s.str('pattern', 'patch'),
    patch: s.col('patch', '#F7A944'),
    patch2: s.col('patch2', '#5A4640'),
    ink: s.col('ink', INK),
    line: s.num('line', 4),
    pink: s.col('pink', PINK),
    blush: s.num('blush', 0.8),
    whiskers: s.on('whiskers', true),
    tuft: s.on('tuft', true),
    edgeW: s.num('edgeW', 5),
    edge: s.col('edge', '#FFFFFF')
  }
}

// ── 轮廓 ────────────────────────────────────────────────────────────

const mixPt = (a: Pt, b: Pt, k: number): Pt => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]

/** 耳尖：flop 0 竖着，1 绕耳根往两边撇成飞机耳。d = -1 左耳 / 1 右耳 */
function earTip(d: number, flop: number): Pt {
  const mx = d * 30
  const my = -51.5
  const a = d * flop * 0.96
  const x = d * 48 - mx
  const y = -80 - my
  return [mx + x * Math.cos(a) - y * Math.sin(a), my + x * Math.sin(a) + y * Math.cos(a)]
}

/** 接着当前点画一只耳朵（左耳从外根画到内根，右耳从内根画到外根） */
function earEdge(c: C, d: number, flop: number, fold: number): void {
  const outer: Pt = [d * 43, -48]
  const inner: Pt = [d * 17, -55]
  const tip = earTip(d, flop)
  const bow = (p: Pt, ox: number, oy: number): Pt => [(p[0] + tip[0]) / 2 + ox, (p[1] + tip[1]) / 2 + oy]
  const from = d < 0 ? outer : inner
  const to = d < 0 ? inner : outer
  let c1 = d < 0 ? bow(outer, -4, -1) : bow(inner, -2, -4)
  let c2 = d < 0 ? bow(inner, 2, -4) : bow(outer, 4, -1)
  let a = mixPt(tip, from, 0.16)
  let b = mixPt(tip, to, 0.16)
  let top = tip
  // 折耳（只有右耳用）：耳朵从折痕处截平，上半截翻到前面画（flapPath）
  if (fold > 0) {
    c1 = mixPt(c1, [22, -66], fold)
    a = mixPt(a, [31, -70], fold)
    top = mixPt(top, [42, -74], fold)
    b = mixPt(b, [50, -66], fold)
    c2 = mixPt(c2, [50, -56], fold)
  }
  c.quadraticCurveTo(c1[0], c1[1], a[0], a[1])
  c.quadraticCurveTo(top[0], top[1], b[0], b[1])
  c.quadraticCurveTo(c2[0], c2[1], to[0], to[1])
}

/** 脑袋连身子（带两只耳朵）的子路径，不 beginPath */
function bodyPath(c: C, flopL: number, flopR: number, foldR = 0): void {
  c.moveTo(-50, 46)
  c.bezierCurveTo(-72, 43, -73, 12, -67, -9)
  c.bezierCurveTo(-63, -29, -55, -41, -43, -48)
  earEdge(c, -1, flopL, 0)
  c.bezierCurveTo(-7, -59, 7, -59, 17, -55)
  earEdge(c, 1, flopR, foldR)
  c.bezierCurveTo(55, -41, 63, -29, 67, -9)
  c.bezierCurveTo(73, 12, 72, 43, 50, 46)
  c.bezierCurveTo(22, 53, -22, 53, -50, 46)
  c.closePath()
}

function addPoly(c: C, pts: Pt[]): void {
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.closePath()
}

function addOval(c: C, x: number, y: number, rx: number, ry: number): void {
  c.moveTo(x + rx, y)
  c.ellipse(x, y, rx, ry, 0, 0, TAU)
}

function tuftPath(c: C): void {
  c.moveTo(-2, -55)
  c.quadraticCurveTo(-7, -69, 5, -73)
  c.moveTo(4, -56)
  c.quadraticCurveTo(7, -65, 16, -66)
}

/** 沿中线拉成一根圆头的管子（尾巴、胳膊） */
function tube(mid: Pt[], w0: number, w1: number): Pt[] {
  const left: Pt[] = []
  const right: Pt[] = []
  const n = mid.length - 1
  for (let i = 0; i <= n; i += 1) {
    const a = mid[Math.max(0, i - 1)]
    const b = mid[Math.min(n, i + 1)]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const nx = -(b[1] - a[1]) / len
    const ny = (b[0] - a[0]) / len
    const h = lerp(w0, w1, i / n) / 2
    left.push([mid[i][0] + nx * h, mid[i][1] + ny * h])
    right.push([mid[i][0] - nx * h, mid[i][1] - ny * h])
  }
  const end = mid[n]
  const dir = Math.atan2(end[1] - mid[n - 1][1], end[0] - mid[n - 1][0])
  const cap: Pt[] = []
  for (let k = 1; k < 6; k += 1) {
    const a = dir + PI / 2 - (PI * k) / 6
    cap.push([end[0] + Math.cos(a) * (w1 / 2), end[1] + Math.sin(a) * (w1 / 2)])
  }
  return [...left, ...cap, ...right.reverse()]
}

/** 尾巴中线，swing 是绕尾根摆的弧度 */
function tailMid(swing: number): Pt[] {
  const root: Pt = [52, 30]
  const turn = (p: Pt): Pt => {
    const x = p[0] - root[0]
    const y = p[1] - root[1]
    return [root[0] + x * Math.cos(swing) - y * Math.sin(swing), root[1] + x * Math.sin(swing) + y * Math.cos(swing)]
  }
  return K.bez(root, turn([92, 44]), turn([102, 10]), turn([86, -8]), 16)
}

// ── 猫 ──────────────────────────────────────────────────────────────

function bodyPatches(s: S, L: Look): void {
  const c = s.c
  if (L.pattern === 'patch' || L.pattern === 'calico') {
    K.blob(c, 44, -58, 30, 5, 8, 0.1)
    fill(c, L.patch)
  }
  if (L.pattern === 'calico') {
    K.blob(c, -46, -56, 27, 11, 8, 0.1)
    fill(c, L.patch2)
    K.blob(c, 60, 34, 19, 2, 7, 0.14)
    fill(c, L.patch)
  }
  if (L.pattern === 'tabby') {
    const bar = (x0: number, y0: number, x1: number, y1: number): void => {
      c.beginPath()
      c.moveTo(x0, y0)
      c.lineTo(x1, y1)
      stroke(c, L.patch, 6.5)
    }
    bar(-12, -57, -10, -43)
    bar(0, -59, 0, -40)
    bar(12, -57, 10, -43)
    for (const d of [-1, 1]) {
      bar(d * 72, -5, d * 56, -1)
      bar(d * 72, 24, d * 57, 25)
    }
  }
}

function tailPatches(s: S, L: Look, mid: Pt[], shape: Pt[]): void {
  if (L.pattern === 'none') return
  const c = s.c
  c.save()
  c.beginPath()
  addPoly(c, shape)
  c.clip()
  if (L.pattern === 'tabby') {
    for (const i of [6, 10, 14]) {
      K.circ(c, mid[i][0], mid[i][1], 0.5)
      const a = Math.atan2(mid[i + 1][1] - mid[i - 1][1], mid[i + 1][0] - mid[i - 1][0]) + PI / 2
      c.beginPath()
      c.moveTo(mid[i][0] - Math.cos(a) * 14, mid[i][1] - Math.sin(a) * 14)
      c.lineTo(mid[i][0] + Math.cos(a) * 14, mid[i][1] + Math.sin(a) * 14)
      stroke(c, L.patch, 5)
    }
  } else {
    const end = mid[mid.length - 1]
    K.circ(c, end[0], end[1], 17)
    fill(c, L.pattern === 'calico' ? L.patch2 : L.patch)
  }
  c.restore()
}

/** 右耳尖往前折下来的那一片（子路径，不 beginPath）：顶边贴着折痕，尖角朝下 */
function flapPath(c: C, fold: number): void {
  const a = mixPt([40, -76], [31, -69], fold)
  const b = mixPt([50, -74], [50, -66], fold)
  const tip = mixPt([48, -80], [46, -45], fold)
  c.moveTo(a[0], a[1])
  c.quadraticCurveTo(lerp(46, 42, fold), lerp(-80, -73, fold), b[0], b[1])
  c.quadraticCurveTo(lerp(50, 55, fold), lerp(-78, -55, fold), tip[0], tip[1])
  c.quadraticCurveTo(lerp(42, 36, fold), lerp(-80, -55, fold), a[0], a[1])
  c.closePath()
}

function earFlap(s: S, L: Look, fold: number): void {
  const c = s.c
  c.beginPath()
  flapPath(c, fold)
  K.shadow(s, 'rgba(0,0,0,0.28)', 3, 3)
  fill(c, L.pattern === 'patch' || L.pattern === 'calico' ? L.patch : L.fur)
  K.noShadow(c)
  stroke(c, L.ink, L.line)
}

function innerEar(s: S, L: Look, d: number, flop: number, fold = 0): void {
  const c = s.c
  const tip = earTip(d, flop)
  const a = mixPt([d * 40, -51], tip, 0.12)
  const b = mixPt([d * 21, -55], tip, 0.12)
  const top = mixPt(mixPt([d * 31, -53], tip, 0.66), [d * 31, -66], fold)
  c.beginPath()
  c.moveTo(a[0], a[1])
  c.quadraticCurveTo(top[0] + d * 4, top[1] - 1, top[0], top[1])
  c.quadraticCurveTo(top[0] - d * 4, top[1] - 1, b[0], b[1])
  c.quadraticCurveTo(d * 31, -50, a[0], a[1])
  c.closePath()
  fill(c, L.pink)
}

type Paw = [x: number, y: number, rx: number, ry: number]
const REST_PAWS: Paw[] = [[-23, 44, 15, 10], [23, 44, 15, 10]]

type Pose = {
  flopL?: number
  flopR?: number
  /** 右耳尖折下来 0..1 */
  foldR?: number
  /** 尾巴摆角（弧度） */
  swing?: number
  /** 搭在身前的脚 */
  paws?: Paw[]
  /** 抬起来挥的手：贝塞尔的四个点，从身子后面的肩膀到手掌（带肉球） */
  arm?: [Pt, Pt, Pt, Pt]
  face: () => void
}

/** 三个圆并成的一小团云（叹气、灰尘） */
function puffCloud(s: S, L: Look, x: number, y: number, r: number, col: string, side: number): void {
  const c = s.c
  c.beginPath()
  for (const [ox, oy, k] of [[-0.9, 0.2, 0.75], [0, -0.35, 1], [0.95, 0.15, 0.8]]) addOval(c, x + ox * r * side, y + oy * r, r * k, r * k)
  stroke(c, L.ink, L.line * 1.2)
  fill(c, col)
}

function drawPaw(s: S, L: Look, [x, y, rx, ry]: Paw): void {
  const c = s.c
  K.ell(c, x, y, rx, ry)
  fill(c, L.fur)
  stroke(c, L.ink, L.line)
  for (const k of [-5, 5]) {
    c.beginPath()
    c.moveTo(x + k, y + ry * 0.3)
    c.lineTo(x + k, y + ry * 0.85)
    stroke(c, L.ink, L.line * 0.55)
  }
}

function drawCat(s: S, L: Look, P: Pose): void {
  const c = s.c
  const flopL = P.flopL ?? 0
  const flopR = P.flopR ?? 0
  const foldR = P.foldR ?? 0
  const body = (): void => bodyPath(c, flopL, flopR, foldR)
  const mid = tailMid(P.swing ?? 0)
  const tail = tube(mid, 18, 15)
  const paws = P.paws ?? REST_PAWS
  const arm = P.arm ? tube(K.bez(...P.arm, 14), 21, 17) : null
  const hand: Paw | null = P.arm ? [P.arm[3][0], P.arm[3][1], 14, 13] : null

  // 贴纸白边：整只猫的外轮廓一次描完，影子不会在部件接缝处叠出来
  if (L.edgeW > 0) {
    c.save()
    c.beginPath()
    body()
    addPoly(c, tail)
    if (arm) addPoly(c, arm)
    for (const p of hand ? [...paws, hand] : paws) addOval(c, p[0], p[1], p[2], p[3])
    if (L.tuft) tuftPath(c)
    if (foldR >= 0.05) flapPath(c, foldR)
    K.shadow(s, 'rgba(0,0,0,0.3)', 10, 4)
    stroke(c, L.edge, L.edgeW * 2 + L.line)
    K.noShadow(c)
    for (const shape of arm ? [tail, arm] : [tail]) {
      c.beginPath()
      addPoly(c, shape)
      fill(c, L.edge)
    }
    for (const [x, y, rx, ry] of hand ? [hand] : []) {
      K.ell(c, x, y, rx, ry)
      fill(c, L.edge)
    }
    c.beginPath()
    body()
    fill(c, L.edge)
    c.restore()
  }

  c.beginPath()
  addPoly(c, tail)
  fill(c, L.fur)
  tailPatches(s, L, mid, tail)
  c.beginPath()
  addPoly(c, tail)
  stroke(c, L.ink, L.line)

  // 抬起来的手长在身子后面：先画它，肩膀那头让身子盖住
  if (arm && hand) {
    c.beginPath()
    addPoly(c, arm)
    stroke(c, L.ink, L.line * 2)
    K.ell(c, hand[0], hand[1], hand[2], hand[3])
    stroke(c, L.ink, L.line * 2)
    fill(c, L.fur)
    c.beginPath()
    addPoly(c, arm)
    fill(c, L.fur)
    K.ell(c, hand[0], hand[1] + 3, 6.5, 5)
    fill(c, L.pink)
    for (const [bx, by] of [[-7, -3.5], [0, -6.5], [7, -3.5]]) {
      K.circ(c, hand[0] + bx, hand[1] + by, 2.6)
      fill(c, L.pink)
    }
  }

  c.beginPath()
  body()
  fill(c, L.fur)
  c.save()
  c.beginPath()
  body()
  c.clip()
  bodyPatches(s, L)
  c.restore()
  c.beginPath()
  body()
  stroke(c, L.ink, L.line)
  innerEar(s, L, -1, flopL)
  innerEar(s, L, 1, flopR, foldR)
  if (foldR >= 0.05) earFlap(s, L, foldR)
  if (L.tuft) {
    c.beginPath()
    tuftPath(c)
    stroke(c, L.ink, L.line * 0.8)
  }

  for (const d of [-1, 1]) {
    if (L.blush > 0) {
      K.ell(c, d * 43, 7, 11, 6.5)
      fill(c, rgba(L.pink, 0.8 * L.blush))
    }
    if (L.whiskers) {
      for (const [x0, y0, x1, y1] of [[48, -2, 64, -6], [50, 8, 66, 9], [47, 16, 62, 21]]) {
        c.beginPath()
        c.moveTo(d * x0, y0)
        c.lineTo(d * x1, y1)
        stroke(c, L.ink, L.line * 0.5)
      }
    }
  }
  P.face()

  for (const p of paws) drawPaw(s, L, p)
}

// ── 五官 ────────────────────────────────────────────────────────────

type EyeKind = 'dot' | 'wide' | 'lid' | 'happy' | 'closed' | 'squint' | 'blank'

function eyes(s: S, L: Look, kind: EyeKind, o: { y?: number; open?: number; lid?: number; look?: number; size?: [number, number] } = {}): void {
  const c = s.c
  const y = o.y ?? -14
  for (const d of [-1, 1]) {
    const x = d * 25
    if (kind === 'dot') {
      const r = o.size ? o.size[d < 0 ? 0 : 1] : 6.5
      const open = Math.max(0.1, o.open ?? 1)
      K.ell(c, x, y, r, r * 1.2 * open)
      fill(c, L.ink)
      if (open > 0.5) {
        K.circ(c, x - r * 0.3, y - r * 0.45, r * 0.36)
        fill(c, '#FFFFFF')
      }
    } else if (kind === 'wide' || kind === 'blank') {
      K.circ(c, x, y, 12)
      fill(c, '#FFFFFF')
      stroke(c, L.ink, L.line * 0.8)
      K.circ(c, x, y, kind === 'wide' ? 4 : 1.8)
      fill(c, L.ink)
    } else if (kind === 'lid') {
      const yl = y - 10 + 20 * (o.lid ?? 0.55)
      const look = o.look ?? 0
      c.save()
      c.beginPath()
      c.rect(x - 20, yl, 40, 30)
      c.clip()
      K.circ(c, x, y, 11)
      fill(c, '#FFFFFF')
      stroke(c, L.ink, L.line * 0.7)
      K.circ(c, x + look * 4.5, yl + 3.5, 5.2)
      fill(c, L.ink)
      c.restore()
      c.beginPath()
      c.moveTo(x - 13, yl)
      c.lineTo(x + 13, yl)
      stroke(c, L.ink, L.line)
    } else if (kind === 'happy') {
      c.beginPath()
      c.arc(x, y + 4, 9, PI * 1.12, PI * 1.88)
      stroke(c, L.ink, L.line)
    } else if (kind === 'closed') {
      c.beginPath()
      c.arc(x, y - 5, 9, PI * 0.14, PI * 0.86)
      stroke(c, L.ink, L.line)
    } else {
      // > <
      c.beginPath()
      c.moveTo(x + d * 8, y - 7)
      c.lineTo(x - d * 5, y)
      c.lineTo(x + d * 8, y + 6)
      stroke(c, L.ink, L.line * 1.15)
    }
  }
}

function nose(s: S, L: Look): void {
  const c = s.c
  c.beginPath()
  c.moveTo(-5.5, -1)
  c.quadraticCurveTo(0, -3.5, 5.5, -1)
  c.quadraticCurveTo(3, 4.5, 0, 5)
  c.quadraticCurveTo(-3, 4.5, -5.5, -1)
  c.closePath()
  fill(c, L.pink)
  stroke(c, L.ink, L.line * 0.4)
}

function mouth(s: S, L: Look, kind: 'w' | 'o' | 'flat' | 'wavy' | 'laugh', open = 1, dir = 1): void {
  const c = s.c
  const w = L.line * 0.85
  if (kind === 'w') {
    c.beginPath()
    c.moveTo(-11, 9)
    c.quadraticCurveTo(-6, 17, 0, 9)
    c.quadraticCurveTo(6, 17, 11, 9)
    stroke(c, L.ink, w)
  } else if (kind === 'o') {
    K.ell(c, 0, 16, 6.5 * open, 7.5 * open)
    fill(c, MOUTH)
    stroke(c, L.ink, w)
  } else if (kind === 'flat') {
    c.beginPath()
    c.moveTo(-10 * dir, 15)
    c.quadraticCurveTo(0, 13, 11 * dir, 11)
    stroke(c, L.ink, w)
  } else if (kind === 'wavy') {
    c.beginPath()
    c.moveTo(-15, 16)
    for (const [x, y] of [[-7.5, 11], [0, 16], [7.5, 11], [15, 16]]) c.lineTo(x, y)
    stroke(c, L.ink, w)
  } else {
    const h = 30 * open
    const shape = (): void => {
      c.beginPath()
      c.moveTo(-20, 9)
      c.quadraticCurveTo(0, 13, 20, 9)
      c.bezierCurveTo(18, 9 + h, -18, 9 + h, -20, 9)
      c.closePath()
    }
    shape()
    fill(c, MOUTH)
    c.save()
    shape()
    c.clip()
    K.ell(c, 0, 9 + h * 0.8, 12, h * 0.28)
    fill(c, L.pink)
    c.restore()
    shape()
    stroke(c, L.ink, w)
  }
}

// ── 版面 ────────────────────────────────────────────────────────────

/** 台词在下面时猫往上让一点，在上面时往下让；没台词就居中 */
function layout(s: S): { catY: number; textY: number } {
  if (!s.str('text')) return { catY: 8, textY: 0 }
  return s.str('textPos', 'bottom') === 'top' ? { catY: 24, textY: -82 } : { catY: -12, textY: 80 }
}

/** 从脚底弹出来，落定后轻轻呼吸 */
function popIn(s: S): void {
  const u = s.in(0.5)
  const e = Math.max(0.001, ease.back(u, 2.2))
  const w = Math.sin(u * PI * 2.5) * (1 - u) * 0.18
  const br = s.osc(1.9) * 0.02 * s.num('breath', 1)
  s.c.translate(0, 54)
  s.c.scale(e * (1 + w - br), e * (1 - w + br))
  s.c.translate(0, -54)
}

function caption(s: S, y: number): void {
  const str = s.str('text')
  if (!str) return
  const u = s.in(0.3, s.num('textDelay', 0.2))
  if (u <= 0) return
  const c = s.c
  const size = s.num('textSize', 30)
  const k = lerp(0.6, 1, ease.back(u, 2.4))
  const face = s.str('textFace', 'fun')
  // 多行台词往远离猫的方向长，不压到猫身上
  const extra = (K.splitLines(str).length - 1) * size * 0.6 * (y < 0 ? -1 : 1)
  c.save()
  c.translate(0, y + extra)
  c.scale(k, k)
  c.globalAlpha *= c01(u * 2.5)
  text(s, str, 0, 0, {
    size,
    font: FACES[face] ?? F.fun,
    // 快乐体只有一个字重，再加粗笔画多的字（懂、裂）会糊成一团
    weight: face === 'fun' ? 400 : 900,
    fill: s.col('textColor', INK),
    st: [[s.col('textEdge', '#FFFFFF'), size * 0.3]],
    sh: ['rgba(0,0,0,0.3)', 6, 3],
    maxW: 200
  })
  c.restore()
}

/** 猫旁边蹦出来的字（问号、哈哈）：白边跟着「白边宽度」走 */
function popWord(s: S, L: Look, str: string, x: number, y: number, size: number, col: string, u: number, rot: number): void {
  if (u <= 0 || !str) return
  const c = s.c
  const k = ease.back(u, 3)
  c.save()
  c.translate(x, y)
  c.rotate(K.rad(rot))
  c.scale(k, k)
  const st: Array<[string, number]> = L.edgeW > 0 ? [[L.edge, size * 0.4], [L.ink, size * 0.18]] : [[L.ink, size * 0.18]]
  text(s, str, 0, 0, { size, font: F.fun, weight: 900, fill: col, st })
  c.restore()
}

// ── 六个表情 ────────────────────────────────────────────────────────

add({
  id: 'pk-meme-huh',
  name: '糯米猫·啊？',
  at: [0.8, 0.32],
  kw: '表情包 猫 糯米猫 啊 问号 疑惑 懵 没听懂 什么意思 黑人问号',
  note: '白色团子猫弹出来歪头，一只耳朵耷拉下来，大小眼眨一下，头顶问号一个个冒出来，台词「啊？」',
  params: params('啊？', [
    pRange('marks', '问号个数', 3, 0, 6, 1),
    { ...pText('markText', '冒出来的符号', '？'), when: [{ key: 'marks', not: [0] }] },
    { ...pColor('markColor', '符号颜色', '#FF5A5F'), when: [{ key: 'marks', not: [0] }] },
    pRange('tilt', '歪头角度', 13, 0, 35, 1, 'anim', '°'),
    pRange('fold', '右耳折下来', 1, 0, 1, 0.01, 'anim'),
    pToggle('blink', '眨眼', true, 'anim')
  ]),
  draw: (s) => {
    const c = s.c
    const L = lookOf(s)
    const { catY, textY } = layout(s)
    const lean = ease.back(c01((s.t - 0.3) / 0.45), 2)
    const open = s.on('blink', true) && s.t % 1.6 > 1.4 ? 0.1 : 1
    c.save()
    c.translate(0, catY)
    popIn(s)
    c.save()
    c.translate(0, 40)
    c.rotate(K.rad(-s.num('tilt', 13) * lean))
    c.translate(0, -40)
    drawCat(s, L, {
      foldR: s.num('fold', 1) * c01(lean),
      swing: s.osc(1.6) * 0.14,
      face: () => {
        eyes(s, L, 'dot', { open, size: [6, 8.5] })
        nose(s, L)
        mouth(s, L, 'o', 0.8)
      }
    })
    c.restore()
    const spots = [[60, -80, 32, 12], [86, -44, 23, 24], [-70, -82, 25, -16], [28, -100, 19, 6], [-94, -44, 19, -24], [-34, -100, 18, -8]]
    const marks = Math.min(spots.length, Math.round(s.num('marks', 3)))
    for (let i = 0; i < marks; i += 1) {
      const [x, y, size, rot] = spots[i]
      popWord(s, L, s.str('markText', '？'), x, y + Math.sin(s.t * 3.2 + i * 1.7) * 3, size, s.col('markColor', '#FF5A5F'), c01((s.t - 0.4 - i * 0.18) / 0.3), rot)
    }
    c.restore()
    caption(s, textY)
  }
})

add({
  id: 'pk-meme-meh',
  name: '糯米猫·就这？',
  at: [0.8, 0.32],
  kw: '表情包 猫 糯米猫 就这 无语 斜眼 嫌弃 不屑 黑线 鄙视 呵呵',
  note: '团子猫耷下眼皮斜着看人，耳朵往两边撇，额头挂黑线，嘴边飘一小团叹气，台词「就这？」',
  params: params('就这？', [
    pRange('lid', '眼皮耷拉', 0.55, 0.2, 0.8, 0.01, 'anim'),
    pSelect('look', '斜眼方向', 'right', [['right', '往右'], ['left', '往左']], 'anim'),
    pRange('lines', '黑线根数', 4, 0, 7, 1),
    { ...pColor('lineColor', '黑线颜色', '#6B5B95'), when: [{ key: 'lines', not: [0] }] },
    pToggle('puff', '叹气小云', true, 'anim'),
    { ...pColor('puffColor', '小云颜色', '#FFFFFF'), when: [{ key: 'puff', is: [true] }] }
  ]),
  draw: (s) => {
    const c = s.c
    const L = lookOf(s)
    const { catY, textY } = layout(s)
    const e = ease.io2(c01((s.t - 0.25) / 0.5))
    const dir = s.str('look', 'right') === 'left' ? -1 : 1
    c.save()
    c.translate(0, catY)
    popIn(s)
    c.translate(0, 46)
    c.rotate(K.rad(4 * dir * e))
    c.translate(0, -46)
    drawCat(s, L, {
      flopL: 0.42 * e,
      flopR: 0.42 * e,
      swing: s.osc(2.6) * 0.08,
      face: () => {
        eyes(s, L, 'lid', { lid: lerp(0.2, s.num('lid', 0.55), e), look: dir * e })
        nose(s, L)
        mouth(s, L, 'flat', 1, dir)
      }
    })
    const lines = Math.round(s.num('lines', 4))
    for (let i = 0; i < lines; i += 1) {
      const v = c01((s.t - 0.45 - i * 0.07) / 0.25)
      if (v <= 0) continue
      const x = -dir * (10 + i * 6.5)
      c.beginPath()
      c.moveTo(x, -52)
      c.lineTo(x, -52 + (15 + (i % 2) * 7) * v)
      stroke(c, s.col('lineColor', '#6B5B95'), 2.8)
    }
    if (s.on('puff', true) && s.t > 0.7) {
      const u = ((s.t - 0.7) / 1.4) % 1
      c.save()
      c.globalAlpha *= 1 - ease.in3(u)
      puffCloud(s, L, dir * (58 + u * 34), 32 + u * 6, 7 + u * 5, s.col('puffColor', '#FFFFFF'), dir)
      c.restore()
    }
    c.restore()
    caption(s, textY)
  }
})

add({
  id: 'pk-meme-crack',
  name: '糯米猫·裂开了',
  at: [0.8, 0.32],
  kw: '表情包 猫 糯米猫 我裂开了 裂开 崩溃 麻了 心态崩了 震惊 破防',
  note: '团子猫先瞪大眼发抖，接着从头顶裂成两半，眼睛变白、碎片往下掉，台词「我裂开了」',
  params: params('我裂开了', [
    pRange('crackAt', '几秒后裂开', 0.7, 0, 2.5, 0.05, 'anim', '秒'),
    pRange('gap', '裂开多宽', 18, 4, 44, 1, 'anim'),
    pRange('jag', '裂口锯齿', 1, 0, 2, 0.05),
    pRange('shards', '碎片个数', 7, 0, 14, 1)
  ]),
  draw: (s) => {
    const c = s.c
    const L = lookOf(s)
    const { catY, textY } = layout(s)
    const at = s.num('crackAt', 0.7)
    const draw = c01((s.t - at) / 0.18)
    const part = c01((s.t - at - 0.18) / 0.3)
    const sep = part > 0 ? s.num('gap', 18) * ease.back(part, 2.4) * (1 + 0.035 * Math.sin(s.t * 11)) : 0
    const jag = s.num('jag', 1)
    const zig: Pt[] = ([[0, -160], [-6, -66], [8, -48], [-7, -29], [7, -9], [-8, 11], [6, 29], [-5, 47], [0, 160]] as Pt[]).map(([x, y]) => [x * jag, y])
    const zigPath = (): void => {
      c.beginPath()
      zig.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
    }
    const face = (): void => {
      eyes(s, L, draw < 1 ? 'wide' : 'blank')
      nose(s, L)
      mouth(s, L, 'wavy')
    }
    const whole = (tuft = L.tuft): void => drawCat(s, { ...L, tuft }, { flopL: 0.3 * part, flopR: 0.3 * part, face })
    const inBody = (paint: () => void): void => {
      c.save()
      c.beginPath()
      bodyPath(c, 0.3 * part, 0.3 * part)
      c.clip()
      paint()
      c.restore()
    }
    c.save()
    c.translate(0, catY)
    popIn(s)
    if (sep <= 0.01) {
      // 裂开前越抖越凶
      const shake = c01((s.t - at + 0.45) / 0.45) * (draw > 0 ? 0.4 : 1)
      c.translate(Math.sin(s.t * 67) * 2.4 * shake, Math.sin(s.t * 53) * 1.2 * shake)
      whole()
      if (draw > 0) {
        inBody(() => {
          c.beginPath()
          c.rect(-160, -160, 320, 100 + 120 * draw)
          c.clip()
          zigPath()
          stroke(c, L.ink, L.line)
        })
      }
    } else {
      for (const d of [-1, 1]) {
        c.save()
        c.translate((d * sep) / 2, 0)
        c.translate(0, 52)
        c.rotate(K.rad(d * sep * 0.32))
        c.translate(0, -52)
        zigPath()
        c.lineTo(d * 240, 160)
        c.lineTo(d * 240, -160)
        c.closePath()
        c.clip()
        // 呆毛长在裂口右边，左半只猫不画（不然裂口顶上冒一小块白边）
        whole(L.tuft && d > 0)
        inBody(() => {
          zigPath()
          stroke(c, L.ink, L.line * 2)
        })
        c.restore()
      }
      const shards = Math.round(s.num('shards', 7))
      for (let i = 0; i < shards; i += 1) {
        const age = s.t - at - 0.18 - K.rnd(i, 4) * 0.12
        if (age <= 0 || age >= 1) continue
        const x = (K.rnd(i, 1) - 0.5) * 16 + (K.rnd(i, 2) - 0.5) * 120 * age
        const y = -50 + K.rnd(i, 3) * 80 - (50 + K.rnd(i, 5) * 60) * age + 210 * age * age
        const r = 4 + K.rnd(i, 6) * 4
        c.save()
        c.globalAlpha *= 1 - c01((age - 0.6) / 0.4)
        c.translate(x, y)
        c.rotate(age * 7 + i)
        K.poly(c, [0, -r, r * 0.9, r * 0.7, -r * 0.9, r * 0.4])
        fill(c, L.fur)
        stroke(c, L.ink, L.line * 0.6)
        c.restore()
      }
    }
    c.restore()
    caption(s, textY)
  }
})

add({
  id: 'pk-meme-rofl',
  name: '糯米猫·笑不活了',
  at: [0.8, 0.32],
  kw: '表情包 猫 糯米猫 笑不活了 哈哈哈 笑死 爆笑 打滚 笑出眼泪 太好笑了',
  note: '团子猫笑得左右打滚，眼睛挤成 > <，爪子拍地，眼泪往两边飞，周围蹦出「哈」字，台词「笑不活了」',
  params: params('笑不活了', [
    pRange('roll', '打滚幅度', 15, 0, 40, 1, 'anim', '°'),
    pRange('rate', '一秒抖几下', 4, 1, 8, 0.5, 'anim'),
    pRange('tears', '眼泪滴数', 8, 0, 16, 1),
    { ...pColor('tearColor', '眼泪颜色', '#4FC3F7'), when: [{ key: 'tears', not: [0] }] },
    pRange('haCount', '笑声个数', 4, 0, 8, 1),
    { ...pText('haText', '笑声字', '哈'), when: [{ key: 'haCount', not: [0] }] },
    { ...pColor('haColor', '笑声颜色', '#FF8A3D'), when: [{ key: 'haCount', not: [0] }] }
  ]),
  draw: (s) => {
    const c = s.c
    const L = lookOf(s)
    const { catY, textY } = layout(s)
    const rate = s.num('rate', 4)
    const beat = Math.abs(Math.sin(s.t * PI * rate))
    const roll = Math.sin(s.t * TAU * 0.8) * s.num('roll', 15)
    c.save()
    c.translate(0, catY)
    popIn(s)
    c.save()
    c.translate(roll * 0.5, -beat * 6)
    c.translate(0, 30)
    c.rotate(K.rad(roll))
    c.translate(0, -30)
    drawCat(s, L, {
      flopL: 0.2,
      flopR: 0.2,
      swing: Math.sin(s.t * PI * rate) * 0.22,
      paws: [[-24, 44, 15, 10], [32, 44 - beat * 17, 15, 11]],
      face: () => {
        eyes(s, L, 'squint', { y: -16 })
        nose(s, L)
        mouth(s, L, 'laugh', 0.75 + beat * 0.25)
      }
    })
    const tears = Math.round(s.num('tears', 8))
    for (let i = 0; i < tears; i += 1) {
      const d = i % 2 ? 1 : -1
      const u = (s.t * 1.3 + i / tears) % 1
      const x = d * (37 + u * 60)
      const y = -11 - Math.sin(u * PI) * 17 + u * u * 46
      const a = Math.atan2(-PI * Math.cos(u * PI) * 17 + 92 * u, d * 60)
      c.save()
      c.globalAlpha *= c01((1 - u) * 3)
      c.translate(x, y)
      c.rotate(a - PI / 2)
      c.beginPath()
      c.moveTo(0, -9)
      c.bezierCurveTo(6.5, -1, 6, 6, 0, 6)
      c.bezierCurveTo(-6, 6, -6.5, -1, 0, -9)
      c.closePath()
      fill(c, s.col('tearColor', '#4FC3F7'))
      stroke(c, L.ink, L.line * 0.45)
      c.restore()
    }
    c.restore()
    const spots = [[-82, -64, -18], [80, -76, 16], [-94, -8, -8], [96, -30, 20], [-44, -100, -10], [42, -102, 8], [104, 34, 14], [-102, 36, -14]]
    const count = Math.min(spots.length, Math.round(s.num('haCount', 4)))
    for (let i = 0; i < count; i += 1) {
      const [x, y, rot] = spots[i]
      popWord(s, L, s.str('haText', '哈'), x, y + Math.sin(s.t * 6 + i * 2) * 3, 23, s.col('haColor', '#FF8A3D'), c01((s.t - 0.3 - i * 0.2) / 0.25), rot + Math.sin(s.t * 9 + i) * 6)
    }
    c.restore()
    caption(s, textY)
  }
})

add({
  id: 'pk-meme-nod',
  name: '糯米猫·懂了懂了',
  at: [0.8, 0.32],
  kw: '表情包 猫 糯米猫 懂了 点头 明白了 原来如此 学到了 灵光一闪 get到了',
  note: '团子猫托着下巴闭眼猛点头，头顶灯泡「叮」地亮起来，周围闪小星星，台词「懂了懂了」',
  params: params('懂了懂了', [
    pRange('depth', '点头幅度', 10, 0, 22, 1, 'anim'),
    pRange('rate', '一秒点几下', 2.2, 0.5, 5, 0.1, 'anim'),
    pToggle('idea', '灵光灯泡', true),
    { ...pColor('bulbColor', '灯泡颜色', '#FFD23A'), when: [{ key: 'idea', is: [true] }] },
    pRange('sparks', '星星个数', 4, 0, 8, 1),
    { ...pColor('sparkColor', '星星颜色', '#FFC021'), when: [{ key: 'sparks', not: [0] }] }
  ]),
  draw: (s) => {
    const c = s.c
    const L = lookOf(s)
    const { catY, textY } = layout(s)
    const depth = s.num('depth', 10)
    const n = (1 - Math.cos(s.t * TAU * s.num('rate', 2.2))) / 2
    const dy = depth * n
    c.save()
    c.translate(0, catY)
    popIn(s)
    c.save()
    c.translate(0, 54)
    c.scale(1 + dy * 0.004, 1 - dy * 0.006)
    c.translate(0, -54)
    drawCat(s, L, {
      flopL: dy * 0.012,
      flopR: dy * 0.012,
      swing: s.osc(1.8) * 0.12,
      // 一只爪子抬到下巴那儿来回摸
      paws: [[-23, 44, 15, 10], [11 + Math.sin(s.t * 7) * 2.5, 27 + dy * 0.6, 13, 10.5]],
      face: () => {
        c.save()
        c.translate(0, dy * 0.6)
        eyes(s, L, 'closed')
        nose(s, L)
        mouth(s, L, 'w')
        c.restore()
      }
    })
    c.restore()
    const bulb = c01((s.t - 0.55) / 0.3)
    if (s.on('idea', true) && bulb > 0) {
      const col = s.col('bulbColor', '#FFD23A')
      const k = ease.back(bulb, 3)
      c.save()
      c.translate(68, -76)
      c.rotate(K.rad(14))
      c.scale(k * 0.9, k * 0.9)
      for (let i = 0; i < 5; i += 1) {
        const a = -PI + (PI * i) / 4
        const r = 23 + Math.sin(s.t * 9) * 2
        c.beginPath()
        c.moveTo(Math.cos(a) * r, Math.sin(a) * r - 3)
        c.lineTo(Math.cos(a) * (r + 8), Math.sin(a) * (r + 8) - 3)
        stroke(c, L.ink, L.line * 0.8)
      }
      K.glow(s, rgba(col, 0.85), 14)
      K.circ(c, 0, -3, 15)
      fill(c, col)
      K.noShadow(c)
      stroke(c, L.ink, L.line * 0.8)
      K.rr(c, -7.5, 11, 15, 11, 3)
      fill(c, '#B8C0CC')
      stroke(c, L.ink, L.line * 0.8)
      K.ell(c, -5.5, -8, 3.5, 5.5, 0.6)
      fill(c, 'rgba(255,255,255,0.85)')
      c.restore()
    }
    const spots = [[-78, -66], [-92, -12], [94, -22], [-42, -98], [98, 30], [-86, 30], [22, -104], [98, -56]]
    const sparks = Math.min(spots.length, Math.round(s.num('sparks', 4)))
    for (let i = 0; i < sparks; i += 1) {
      if (s.t < 0.35 + i * 0.12) continue
      K.twinkle(s, spots[i][0], spots[i][1], 11 + (i % 3) * 2, s.col('sparkColor', '#FFC021'), 0.9, i * 0.31)
    }
    c.restore()
    caption(s, textY)
  }
})

add({
  id: 'pk-meme-bye',
  name: '糯米猫·下次一定',
  at: [0.8, 0.32],
  thumbAt: 1.2,
  kw: '表情包 猫 糯米猫 下次一定 溜了 拜拜 挥手 告辞 先走了 敷衍 跑路',
  note: '团子猫眯眼笑着挥爪，过一会儿嗖地溜出画面、扬起一串灰尘，台词「下次一定」留在原地',
  params: params('下次一定', [
    pSelect('dir', '溜走方向', 'right', [['right', '往右'], ['left', '往左']], 'anim'),
    pRange('leaveAt', '几秒后开溜', 1.9, 0.4, 4, 0.05, 'anim', '秒'),
    pRange('distance', '溜走距离', 170, 40, 320, 5, 'anim'),
    pRange('wave', '一秒挥几下', 2.5, 1, 6, 0.5, 'anim'),
    pRange('dust', '灰尘团数', 6, 0, 10, 1),
    { ...pColor('dustColor', '灰尘颜色', '#E4DCCF'), when: [{ key: 'dust', not: [0] }] }
  ]),
  draw: (s) => {
    const c = s.c
    const L = lookOf(s)
    const { catY, textY } = layout(s)
    const dir = s.str('dir', 'right') === 'left' ? -1 : 1
    const leave = s.num('leaveAt', 1.9)
    const u = c01((s.t - leave) / 0.6)
    // 先往后一缩蓄力，再加速冲出去
    const go = u < 0.28 ? -0.09 * Math.sin((u / 0.28) * PI) : ease.in2((u - 0.28) / 0.72)
    const away = Math.max(0, go)
    const far = s.num('distance', 170)
    const a = -0.95 + Math.sin(s.t * TAU * s.num('wave', 2.5)) * 0.42
    const hand: Pt = [-dir * (68 + Math.cos(a) * 24), 2 + Math.sin(a) * 40]
    c.save()
    c.translate(0, catY)
    // 灰尘在起跑点往反方向散开
    const dust = Math.round(s.num('dust', 6))
    for (let i = 0; i < dust; i += 1) {
      const v = (s.t - leave - 0.16 - i * 0.04) / 0.65
      if (v <= 0 || v >= 1) continue
      const x = -dir * (6 + v * (26 + K.rnd(i, 1) * 54)) + (K.rnd(i, 2) - 0.5) * 40
      const y = 46 - v * (4 + K.rnd(i, 3) * 30)
      c.save()
      c.globalAlpha *= 1 - ease.in2(v)
      puffCloud(s, L, x, y, 5 + v * 7 + K.rnd(i, 4) * 3, s.col('dustColor', '#E4DCCF'), -dir)
      c.restore()
    }
    c.save()
    c.globalAlpha *= 1 - c01((u - 0.82) / 0.18)
    c.translate(dir * far * go, 0)
    if (away > 0.02 && u < 1) {
      for (const [y, len] of [[-30, 34], [4, 52], [34, 40]]) {
        c.beginPath()
        c.moveTo(-dir * 82, y)
        c.lineTo(-dir * (82 + len * Math.min(1, away * 3)), y)
        stroke(c, L.edge, L.line * 1.8)
        stroke(c, L.ink, L.line * 0.8)
      }
    }
    popIn(s)
    c.translate(0, 54)
    c.transform(1 + away * 0.16, 0, -dir * go * 0.34, 1 - away * 0.08, 0, 0)
    c.translate(0, -54)
    drawCat(s, L, {
      swing: s.osc(0.7) * 0.2,
      paws: [[dir * 23, 44, 15, 10]],
      arm: [[-dir * 40, 22], [-dir * 70, 24], [hand[0] - dir * 2, hand[1] + 24], hand],
      face: () => {
        eyes(s, L, 'happy')
        nose(s, L)
        mouth(s, L, 'w')
      }
    })
    c.restore()
    c.restore()
    caption(s, textY)
  }
})
