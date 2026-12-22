/**
 * 讲解板的文字：**重点** 标记、按宽度断行（标点处优先断）、自动字号、一行带重点的文字（重点换色 / 荧光笔 / 反白块）。
 */
import { setFace, type C } from './fxBoardTheme'

export type Seg = { s: string; hot: boolean }
export type TStyle = { family: string; size: number; weight?: number; color: string; hot?: string; spacing?: number }

export const plainText = (raw: string): string => raw.replace(/\*\*/g, '')
export function segsOf(raw: string): Seg[] {
  const out: Seg[] = []
  raw.split('**').forEach((s, i) => {
    if (s) out.push({ s, hot: i % 2 === 1 })
  })
  return out
}
/** 一段里第一个重点（没有 ** 时返回空） */
export const hotWord = (raw: string): string => segsOf(raw).find((x) => x.hot)?.s ?? ''

const BREAK_AFTER = /[，。！？；、：,.!?;:）)」』”]/
function charsOf(raw: string): Array<{ ch: string; hot: boolean }> {
  return segsOf(raw).flatMap((g) => Array.from(g.s).map((ch) => ({ ch, hot: g.hot })))
}
function width(c: C, s: string, st: TStyle): number {
  setFace(c, st.family, st.size, st.weight)
  return c.measureText(s).width + (st.spacing ?? 0) * st.size * Math.max(0, Array.from(s).length - 1)
}
export function textWidth(c: C, raw: string, st: TStyle): number {
  return width(c, plainText(raw), st)
}
function pack(chars: Array<{ ch: string; hot: boolean }>): Seg[] {
  const out: Seg[] = []
  for (const x of chars) {
    const last = out[out.length - 1]
    if (last && last.hot === x.hot) last.s += x.ch
    else out.push({ s: x.ch, hot: x.hot })
  }
  return out
}
/** 断行：能在标点后断就在标点后断；放不下的最后一行不截断（交给自动字号） */
export function wrapRich(c: C, raw: string, st: TStyle, maxW: number, maxLines = 2): Seg[][] {
  const hard = raw.split(/\n|\s*\/\s*/)
  const lines: Seg[][] = []
  for (const part of hard) {
    let chars = charsOf(part)
    while (chars.length) {
      if (lines.length === maxLines - 1) {
        lines.push(pack(chars))
        chars = []
        break
      }
      let n = chars.length
      while (n > 1 && width(c, chars.slice(0, n).map((x) => x.ch).join(''), st) > maxW) n -= 1
      if (n < chars.length) {
        // 往回找最近的标点（不回退超过一半）
        for (let k = n; k > Math.max(1, n * 0.5); k--)
          if (BREAK_AFTER.test(chars[k - 1]!.ch)) {
            n = k
            break
          }
      }
      lines.push(pack(chars.slice(0, n)))
      chars = chars.slice(n)
      while (chars[0]?.ch === ' ') chars = chars.slice(1)
    }
    if (lines.length >= maxLines) break
  }
  return lines.length ? lines : [[]]
}
/** 在 [min, size] 里找最大的字号，让文字不超过 maxLines 行、每行不超过 maxW */
export function fitRich(c: C, raw: string, st: TStyle, maxW: number, maxLines = 2, min = st.size * 0.6): { size: number; lines: Seg[][] } {
  let size = st.size
  for (; ;) {
    const s = { ...st, size }
    const lines = wrapRich(c, raw, s, maxW, maxLines)
    const ok = lines.every((l) => width(c, l.map((g) => g.s).join(''), s) <= maxW)
    if (ok || size <= min) return { size, lines }
    size = Math.max(min, size * 0.93)
  }
}
export type HotFx = 'color' | 'mark' | 'block' | 'chip' | 'underline'
/**
 * 画一行。align 是整行对齐；hot 段：color 换色；mark 底部荧光笔（p 是扫过的进度）；block 整块色底深字；chip 反白小块；
 * underline 换强调色 + 词下面一条下划线从左往右长出来（干货风标题，band 是线的颜色）。
 * 返回整行宽度和每个重点段的位置。
 */
export function drawSegs(
  c: C,
  line: Seg[],
  x: number,
  y: number,
  st: TStyle,
  align: CanvasTextAlign = 'left',
  o: { fx?: HotFx; p?: number; band?: string; blockInk?: string } = {}
): { w: number; hot: Array<{ x: number; w: number }> } {
  setFace(c, st.family, st.size, st.weight)
  const ws = line.map((g) => width(c, g.s, st))
  const total = ws.reduce((a, b) => a + b, 0)
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x
  const hot: Array<{ x: number; w: number }> = []
  const p = o.p ?? 1
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  line.forEach((g, i) => {
    const w = ws[i]!
    if (g.hot) {
      hot.push({ x: cx, w })
      const band = o.band ?? st.hot ?? st.color
      if (o.fx === 'underline' && p > 0) {
        const lw = Math.min(6, st.size * 0.12)
        c.save()
        c.fillStyle = band
        c.fillRect(cx, y + st.size * 0.56, w * p, lw)
        c.restore()
      } else if (o.fx === 'mark' && p > 0) {
        c.save()
        c.fillStyle = band
        c.fillRect(cx - st.size * 0.04, y + st.size * 0.06, (w + st.size * 0.08) * p, st.size * 0.42)
        c.restore()
      } else if ((o.fx === 'block' || o.fx === 'chip') && p > 0) {
        c.save()
        c.fillStyle = band
        c.beginPath()
        c.roundRect(cx - st.size * 0.12, y - st.size * 0.62, (w + st.size * 0.24) * (o.fx === 'chip' ? 1 : p), st.size * 1.24, st.size * 0.12)
        if (o.fx === 'chip') c.globalAlpha *= p
        c.fill()
        c.restore()
      }
      if (o.fx === 'block' || o.fx === 'chip') cx += st.size * 0.12
    }
    setFace(c, st.family, st.size, st.weight)
    c.fillStyle =
      g.hot && (o.fx === 'block' || o.fx === 'chip') && p > 0.4
        ? (o.blockInk ?? '#12161C')
        : g.hot && o.fx !== 'mark'
          ? (st.hot ?? st.color)
          : st.color
    if (st.spacing) {
      let gx = cx
      for (const ch of Array.from(g.s)) {
        c.fillText(ch, gx, y)
        gx += c.measureText(ch).width + st.spacing * st.size
      }
    } else c.fillText(g.s, cx, y)
    cx += w + (g.hot && (o.fx === 'block' || o.fx === 'chip') ? st.size * 0.12 : 0)
  })
  return { w: total, hot }
}
/** 多行：行距 lh 倍字号，y 是第一行中线 */
export function drawLines(
  c: C,
  lines: Seg[][],
  x: number,
  y: number,
  st: TStyle,
  lh = 1.3,
  align: CanvasTextAlign = 'left',
  o: Parameters<typeof drawSegs>[6] = {}
): number {
  lines.forEach((l, i) => drawSegs(c, l, x, y + i * st.size * lh, st, align, o))
  return lines.length * st.size * lh
}
/** 一行纯文字，放不下就缩小（不断行） */
export function fitLine(c: C, raw: string, x: number, y: number, maxW: number, st: TStyle, align: CanvasTextAlign = 'left', o: Parameters<typeof drawSegs>[6] = {}): number {
  let size = st.size
  while (size > st.size * 0.5 && width(c, plainText(raw), { ...st, size }) > maxW) size *= 0.94
  return drawSegs(c, segsOf(raw), x, y, { ...st, size }, align, o).w
}
