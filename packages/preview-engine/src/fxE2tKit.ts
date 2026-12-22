/**
 * 人像排版 风格24–28 共用的小工具：字幕拆词和同一基线上排大小字、逐字显出、入场动画的基本变换。
 * 画法（长什么样）都在各风格文件里，这里只放和外观无关的排字 / 变换计算。
 */
import { clamp, Ez, fitSize, lerp, measure, txt, type Box, type Ctx, type TxtOpt } from './fxE10HalfKit'

/** 一条字幕按强调词拆成前 / 词 / 后；没有强调词（或不在这条里）时词为空 */
export function splitKey(text: string, key: string): [string, string, string] {
  const i = key ? text.indexOf(key) : -1
  if (i < 0) return [text, '', '']
  return [text.slice(0, i), key, text.slice(i + key.length)]
}
/** 去掉句末标点（字幕上不显示句号逗号） */
export const clean = (s: string): string => s.replace(/[，,。.！!？?；;：:、\s]+$/g, '').replace(/^[，,。.！!？?；;：:、\s]+/g, '')
/** 逐字显出：k 0–1 */
export const reveal = (s: string, k: number): string => Array.from(s).slice(0, Math.ceil(Array.from(s).length * clamp(k))).join('')
/** 打字机：lt 秒，每秒 cps 个字 */
export const typed = (s: string, lt: number, cps = 14): string => Array.from(s).slice(0, Math.max(0, Math.floor(lt * cps))).join('')
/** 字幕切成小块（逐词点亮用）：按标点和空格切，太长的再每 2–3 字切一刀 */
export function chunks(s: string): string[] {
  const parts = s.split(/(?<=[，,。！？、\s])/).filter(Boolean)
  const out: string[] = []
  for (const p of parts) {
    const a = Array.from(p)
    if (a.length <= 4) out.push(p)
    else for (let i = 0; i < a.length; i += 3) out.push(a.slice(i, i + 3).join(''))
  }
  return out.length ? out : [s]
}

export type Run = { s: string; font: string; size: number; color: string; o?: TxtOpt; dy?: number }
/**
 * 一行里排几段大小不同的字（同一中线），整体居中在 cx；放不下时整体等比缩小。返回每段的框（画完之后的位置）。
 */
export function runLine(c: Ctx, runs: Run[], cx: number, cy: number, maxW: number, gap = 0): Box[] {
  const rs = runs.filter((r) => r.s)
  const ws = rs.map((r) => measure(c, r.s, r.font, r.size) * (1 + (r.o?.spacing ?? 0) * 0.5))
  const total = ws.reduce((a, w) => a + w, 0) + gap * Math.max(0, rs.length - 1)
  const sc = total > maxW ? maxW / total : 1
  let x = cx - (total * sc) / 2
  const boxes: Box[] = []
  rs.forEach((r, i) => {
    const w = (ws[i] as number) * sc
    const size = r.size * sc
    txt(c, r.s, x, cy + (r.dy ?? 0) * sc, r.font, size, r.color, { ...r.o, align: 'left' })
    boxes.push({ x, y: cy - size * 0.6 + (r.dy ?? 0) * sc, w, h: size * 1.2 })
    x += w + gap * sc
  })
  return boxes
}
/** 一行字放进 maxW 的字号（不超过 size）。下限压得很低：宁可字小，也不能伸出画面被切掉（竖屏头侧地方窄、AI 给的词又长时会碰到） */
export const fit = (c: Ctx, s: string, font: string, size: number, maxW: number): number => fitSize(c, s, font, size, maxW, size * 0.08)

// ── 入场的基本变换（各风格挑自己的组合，参数各不相同） ───────────────

export const A = {
  fade: (c: Ctx, p: number, ease = Ez.out2): void => {
    c.globalAlpha *= ease(p)
  },
  move: (c: Ctx, p: number, dx: number, dy: number, ease = Ez.out3): void => {
    const q = 1 - ease(p)
    c.translate(dx * q, dy * q)
  },
  scale: (c: Ctx, b: Box, p: number, from: number, ease = Ez.out3, ox = 0.5, oy = 0.5): void => {
    const s = lerp(from, 1, ease(p))
    const x = b.x + b.w * ox
    const y = b.y + b.h * oy
    c.translate(x, y)
    c.scale(Math.max(0.001, s), Math.max(0.001, s))
    c.translate(-x, -y)
  },
  scaleXY: (c: Ctx, b: Box, sx: number, sy: number, ox = 0.5, oy = 0.5): void => {
    const x = b.x + b.w * ox
    const y = b.y + b.h * oy
    c.translate(x, y)
    c.scale(Math.max(0.001, sx), Math.max(0.001, sy))
    c.translate(-x, -y)
  },
  rotate: (c: Ctx, b: Box, rad: number, ox = 0.5, oy = 0.5): void => {
    const x = b.x + b.w * ox
    const y = b.y + b.h * oy
    c.translate(x, y)
    c.rotate(rad)
    c.translate(-x, -y)
  },
  /** 裁切显出：dir 'l' 从左往右，'r'，'u' 从下往上，'d' 从上往下 */
  clip: (c: Ctx, b: Box, p: number, dir: 'l' | 'r' | 'u' | 'd', pad = 30): void => {
    const x = b.x - pad
    const y = b.y - pad
    const w = b.w + pad * 2
    const h = b.h + pad * 2
    c.beginPath()
    if (dir === 'l') c.rect(x, y, w * p, h)
    else if (dir === 'r') c.rect(x + w * (1 - p), y, w * p, h)
    else if (dir === 'u') c.rect(x, y + h * (1 - p), w, h * p)
    else c.rect(x, y, w, h * p)
    c.clip()
  },
  iris: (c: Ctx, b: Box, p: number): void => {
    c.beginPath()
    c.arc(b.x + b.w / 2, b.y + b.h / 2, Math.hypot(b.w, b.h) * 0.56 * p + 1, 0, Math.PI * 2)
    c.clip()
  },
  blinds: (c: Ctx, b: Box, p: number, n: number, vertical = false): void => {
    c.beginPath()
    for (let i = 0; i < n; i += 1) {
      const q = clamp(p * 1.5 - (i / n) * 0.5)
      if (vertical) c.rect(b.x - 10 + ((b.w + 20) / n) * i, b.y - 10, ((b.w + 20) / n) * q + 0.5, b.h + 20)
      else c.rect(b.x - 10, b.y - 10 + ((b.h + 20) / n) * i, b.w + 20, ((b.h + 20) / n) * q + 0.5)
    }
    c.clip()
  }
}
/** 弹簧：超过 1 再回来 */
export const spring = (p: number, amp = 1.2, freq = 2.4): number => {
  const x = clamp(p)
  return 1 - Math.exp(-6 * x) * Math.cos(freq * Math.PI * x) * amp + (amp - 1) * Math.exp(-6 * x) * 0
}
/** 抖动：0–1 衰减 */
export const jitter = (p: number, seed: number, amp: number): [number, number] => {
  const d = (1 - clamp(p)) * amp
  return [Math.sin(seed * 12.9 + p * 60) * d, Math.cos(seed * 7.3 + p * 53) * d]
}
