/**
 * 多层版式 整片风格共用的「字幕动画」：效果自己画字幕时（引擎收进来的 __sub / __subT / __subD），按 subFx 换一种字幕的样子和动法。
 * 不是花字，是字幕本身的排法和动画：
 * - pop     一行，整句放大弹进来（默认的样子）
 * - two     拆成两行（按字数平分），第二行晚 0.12 秒从下面滑上来
 * - focus   一行，重点词放大 1.4 倍、换强调色、底下一道色块（**词**；没标就挑数字 / 英文 / 最后一个词）
 * - stack   两行：上面一行小字，下面一行大字（像海报的副标题 + 主标题）
 * - rise    一个字一个字从下面升上来（错开 0.03 秒）
 * - karaoke 一行，读到哪亮到哪（强调色从左往右扫过去）
 * 画在 zone 里（水平居中，竖直居中），look 给字体 / 颜色 / 底（pill = 每行一块圆角底）。
 */
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { easeBack, easeInOut, easeOut } from './fxEb3'
import { clamp, clamp01, setFont, type Box, type Ctx } from './fxWgKit'

/** auto：按这一句挑一种（有 **重点词** / 数字 → focus；长句 → two；其余 → pop） */
export function autoSubMode(raw: string): string {
  const plain = raw.replace(/\*\*/g, '').trim()
  if (/\*\*.+?\*\*/.test(raw) || HOT_RE.test(plain)) return 'focus'
  if (Array.from(plain).length >= 9) return 'two'
  return 'pop'
}

/**
 * 风格画字幕之前先问一下：subFx 选了 native 以外的样子，就照它画在 zone 里、返回 true（风格自己那套字幕就别画了）。
 * 字从 __sub 取（保留 **重点词** 标记），subs 关掉时不画。
 */
export function trySubFx(ctx: Ctx, v: MotionValues, zone: Box, look: SubLook): boolean {
  const mode = wstr(v, 'subFx', 'native')
  if (!mode || mode === 'native') return false
  if (!boolParam(v, 'subs', true)) return true
  const raw = wstr(v, '__sub', '').trim()
  if (!raw) return true
  const st = Math.max(0, wnum(v, '__subT', 0))
  const sd = Math.max(0.2, wnum(v, '__subD', 2))
  // 字号保底：各风格按自己的字幕框给字号，横屏框扁时会给得很小，比原生字幕（铺满字幕框）小一半。
  // 保底按画面短边算：横屏 7.5%、竖屏 4.5%（竖屏各风格本来就够大，只兜底）；
  // 但不超过框高能放下的：一行的模式最多框高 0.55，两行的 0.3。太长的句子 drawSubFx 里还会按框宽缩
  const cw = ctx.canvas.width
  const chh = ctx.canvas.height
  const short = Math.min(cw, chh)
  const real = mode === 'auto' ? autoSubMode(raw) : mode
  const twoRows = real === 'two' || real === 'stack'
  const floor = Math.min(short * (cw > chh * 1.2 ? 0.075 : 0.045), zone.h * (twoRows ? 0.3 : 0.55))
  const lk: SubLook = look.size < floor ? { ...look, size: floor } : look
  ctx.save()
  drawSubFx(ctx, raw, st, sd, zone, lk, real)
  ctx.restore()
  return true
}

export const SUBFX_MODES: Array<[string, string]> = [
  ['native', '照这个风格原来的字幕'],
  ['auto', '按每句自动挑（有数字 / **重点词** → 重点放大；长句 → 两行；短句 → 弹进来）'],
  ['pop', '一行整句弹进来'],
  ['two', '拆成两行，第二行晚一点滑上来'],
  ['focus', '重点词放大换色 + 底下一道色块'],
  ['stack', '两行：上面小字、下面大字'],
  ['rise', '一个字一个字升上来'],
  ['karaoke', '读到哪亮到哪']
]

export type SubLook = {
  family?: string
  weight?: number
  /** 字色 */
  fg: string
  /** 强调色（重点词、karaoke 亮起来的颜色、focus 底下的色块） */
  hl: string
  /** 每行一块底（空 = 不要） */
  pill?: string
  /** 描边（空 = 不要） */
  stroke?: string
  /** 描边粗细（占一个字宽的比例，默认 0.16）：字色和底色一样、全靠描边认字时要细一点，不然笔画糊成一团 */
  strokeW?: number
  /** 字号（px） */
  size: number
}

type Run = { text: string; hot: boolean }

/** 自动挑的重点：阿拉伯数字 / 英文词 / 中文数量词（三点、九成、两倍…） */
const HOT_RE = /\d+(?:\.\d+)?%?|[A-Za-z]{2,}|[一二两三四五六七八九十百千万几]+[成倍点个种步招款秒天年块元]/

/** **词** 拆段；没标就挑数字 / 英文，再不行挑最后 2 个字 */
function runsOf(raw: string, autoHot: boolean): Run[] {
  const out: Run[] = []
  const re = /\*\*(.+?)\*\*/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(raw))) {
    if (m.index > last) out.push({ text: raw.slice(last, m.index), hot: false })
    out.push({ text: m[1], hot: true })
    last = m.index + m[0].length
  }
  if (last < raw.length) out.push({ text: raw.slice(last), hot: false })
  if (out.some((r) => r.hot) || !autoHot) return out.filter((r) => r.text)
  const plain = raw.replace(/\*\*/g, '')
  const num = HOT_RE.exec(plain)
  if (num) return [{ text: plain.slice(0, num.index), hot: false }, { text: num[0], hot: true }, { text: plain.slice(num.index + num[0].length), hot: false }].filter((r) => r.text)
  const chars = Array.from(plain)
  if (chars.length < 5) return [{ text: plain, hot: false }]
  return [{ text: chars.slice(0, -2).join(''), hot: false }, { text: chars.slice(-2).join(''), hot: true }]
}

/** 两行：按字数平分（标点不放行首） */
function twoLines(text: string): [string, string] {
  const chars = Array.from(text)
  if (chars.length < 7) return [text, '']
  let k = Math.ceil(chars.length / 2)
  while (k < chars.length - 1 && /[，。！？、；：,.!?]/.test(chars[k])) k += 1
  return [chars.slice(0, k).join(''), chars.slice(k).join('')]
}

function pill(ctx: Ctx, cx: number, cy: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2)
  ctx.fill()
}

function textLine(ctx: Ctx, s: string, x: number, y: number, look: SubLook, color: string, align: CanvasTextAlign = 'center'): void {
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  if (look.stroke) {
    ctx.lineJoin = 'round'
    ctx.lineWidth = ctx.measureText('字').width * (look.strokeW ?? 0.16)
    ctx.strokeStyle = look.stroke
    ctx.strokeText(s, x, y)
  }
  ctx.fillStyle = color
  ctx.fillText(s, x, y)
}

/**
 * 画一条字幕。st = 这条出来了几秒，sd = 这条一共几秒；zone = 放字幕的那一块（字号放不下会自动缩）。
 */
export function drawSubFx(ctx: Ctx, raw: string, st: number, sd: number, zone: Box, look: SubLook, mode: string): void {
  const plain = raw.replace(/\*\*/g, '').trim()
  if (!plain) return
  const family = look.family ?? 'douyin'
  const weight = look.weight ?? 900
  const kIn = clamp01(st / 0.22)
  const kOut = clamp01((st - (sd - 0.14)) / 0.14)
  const cx = zone.x + zone.w / 2
  const cy = zone.y + zone.h / 2
  const fitSize = (s: string, size: number, maxW: number): number => {
    setFont(ctx, size, { family, weight })
    const w = ctx.measureText(s).width
    return w > maxW ? (size * maxW) / w : size
  }
  // 框太窄（横屏海报里的小栏这种）：一行的模式要缩到原字号八成以下时，改成两行排（框高放得下的话），字能大一截
  if (mode === 'pop' || mode === 'rise' || mode === 'focus' || mode === 'karaoke') {
    const one = fitSize(plain, look.size, zone.w * 0.92) / look.size
    const [a, b] = twoLines(plain)
    if (one < 0.8 && b) {
      // 两行时的字号：两行都放得下框宽，且两行加行距（约 2.9 倍字号）放得下框高
      const two = Math.min(fitSize(a, look.size, zone.w * 0.92), fitSize(b, look.size, zone.w * 0.92), zone.h / 2.9)
      if (two > one * look.size * 1.25) {
        mode = 'two'
        look = { ...look, size: two }
      }
    }
  }
  ctx.save()
  ctx.globalAlpha *= 1 - easeInOut(kOut)
  if (mode === 'two' || mode === 'stack') {
    const [a, b] = twoLines(plain)
    const lines = b ? [a, b] : [a]
    const big = mode === 'stack' && b
    const s1 = fitSize(a, big ? look.size * 0.82 : look.size, zone.w * 0.92)
    const s2 = b ? fitSize(b, big ? look.size * 1.3 : look.size, zone.w * 0.92) : 0
    const sizes = [s1, s2]
    const gap = look.size * 0.18
    const total = s1 * 1.35 + (b ? s2 * 1.35 + gap : 0)
    let y = cy - total / 2
    lines.forEach((ln, i) => {
      const s = sizes[i]
      const k = clamp01((st - i * 0.12) / 0.24)
      if (k <= 0) {
        y += s * 1.35 + gap
        return
      }
      setFont(ctx, s, { family, weight: big && i === 0 ? 700 : weight })
      const w = ctx.measureText(ln).width
      const ly = y + (s * 1.35) / 2
      ctx.save()
      ctx.globalAlpha *= clamp01(k * 2)
      ctx.translate(0, (1 - easeOut(k)) * s * 0.7)
      if (look.pill) pill(ctx, cx, ly, w + s * 0.9, s * 1.35, look.pill)
      textLine(ctx, ln, cx, ly + s * 0.04, look, big && i === 1 ? look.hl : look.fg)
      ctx.restore()
      y += s * 1.35 + gap
    })
  } else if (mode === 'rise') {
    const s = fitSize(plain, look.size, zone.w * 0.92)
    setFont(ctx, s, { family, weight })
    const w = ctx.measureText(plain).width
    if (look.pill) {
      ctx.save()
      ctx.globalAlpha *= kIn
      pill(ctx, cx, cy, w + s * 0.9, s * 1.4, look.pill)
      ctx.restore()
    }
    let x = cx - w / 2
    Array.from(plain).forEach((ch, i) => {
      const cw = ctx.measureText(ch).width
      const k = clamp01((st - i * 0.03) / 0.2)
      if (k > 0) {
        ctx.save()
        ctx.globalAlpha *= clamp01(k * 2)
        ctx.translate(x + cw / 2, cy + s * 0.04 + (1 - easeBack(k, 1.8)) * s * 0.8)
        textLine(ctx, ch, 0, 0, look, look.fg)
        ctx.restore()
      }
      x += cw
    })
  } else if (mode === 'focus' || mode === 'karaoke') {
    const runs = mode === 'focus' ? runsOf(raw, true) : [{ text: plain, hot: false }]
    const scaleOf = (r: Run): number => (r.hot ? 1.4 : 1)
    let s = look.size
    const measure = (): number =>
      runs.reduce((a, r) => {
        setFont(ctx, s * scaleOf(r), { family, weight })
        return a + ctx.measureText(r.text).width
      }, 0)
    let w = measure()
    if (w > zone.w * 0.92) {
      s *= (zone.w * 0.92) / w
      w = measure()
    }
    const sc = clamp(easeBack(kIn, 1.6), 0, 1.08)
    ctx.translate(cx, cy)
    ctx.scale(sc, sc)
    ctx.translate(-cx, -cy)
    if (look.pill) pill(ctx, cx, cy, w + s * 0.9, s * 1.5, look.pill)
    let x = cx - w / 2
    const sweep = mode === 'karaoke' ? clamp01(st / Math.max(0.3, sd * 0.85)) : 0
    for (const r of runs) {
      const rs = s * scaleOf(r)
      setFont(ctx, rs, { family, weight })
      const rw = ctx.measureText(r.text).width
      if (r.hot) {
        // 重点词：底下一道强调色块（晚一点长出来）+ 换色
        const hk = clamp01((st - 0.18) / 0.25)
        ctx.save()
        ctx.globalAlpha *= 0.35
        ctx.fillStyle = look.hl
        ctx.fillRect(x - rs * 0.04, cy + rs * 0.1, (rw + rs * 0.08) * hk, rs * 0.32)
        ctx.restore()
      }
      ctx.save()
      if (mode === 'karaoke') ctx.globalAlpha *= 0.45
      textLine(ctx, r.text, x, cy + s * 0.04, look, r.hot ? look.hl : look.fg, 'left')
      ctx.restore()
      if (mode === 'karaoke' && sweep > 0) {
        const edge = cx - w / 2 + w * sweep
        if (edge > x) {
          ctx.save()
          ctx.beginPath()
          ctx.rect(x, cy - rs, Math.min(rw, edge - x), rs * 2)
          ctx.clip()
          textLine(ctx, r.text, x, cy + s * 0.04, look, look.hl, 'left')
          ctx.restore()
        }
      }
      x += rw
    }
  } else {
    // pop：一行整句弹进来
    const s = fitSize(plain, look.size, zone.w * 0.92)
    setFont(ctx, s, { family, weight })
    const w = ctx.measureText(plain).width
    const sc = clamp(easeBack(kIn, 1.6), 0, 1.08)
    ctx.translate(cx, cy)
    ctx.scale(sc, sc)
    ctx.translate(-cx, -cy)
    if (look.pill) pill(ctx, cx, cy, w + s * 0.9, s * 1.5, look.pill)
    textLine(ctx, plain, cx, cy + s * 0.04, look, look.fg)
  }
  ctx.restore()
}
