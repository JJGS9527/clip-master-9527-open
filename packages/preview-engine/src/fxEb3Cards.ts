/**
 * 多层版式 整片风格（13–49）共用的「信息卡」：重点词那一格里，字前面加一个符号就换成另一种卡片：
 * - %数字/说明   大数字卡：数字一档档滚上去，下面一条细线 + 一行说明
 * - >a/b/c      清单卡：编号圆点一条条出来
 * - "一行/一行  金句卡：大引号 + 1–3 行
 * - =左/右      对比卡：左右两半，中间 VS
 * 每种风格传自己的配色 / 字体（look），画在当前变换里，原点 = 卡片中心；k = 出现进度 0..1（数字滚、清单一条条出来跟着它）。
 * 卡片本身的底（圆角、纸、投影）由各风格自己画；这里只画内容（bg 写了才铺底色）。
 */
import { numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { easeBack, easeInOut, type Eb3Painter } from './fxEb3'
import { clamp, clamp01, faceRect, frameOf, setFont, timeOf, type Box, type Ctx } from './fxWgKit'

export type CardLook = {
  /** 底色（空 = 不铺，用风格自己的底） */
  bg?: string
  /** 主字色 */
  fg: string
  /** 强调色（数字、编号、引号、VS） */
  accent: string
  /** 强调色上的字色（编号圆点里的字） */
  onAccent?: string
  family?: string
  weight?: number
}

export const INFO_CARD_RE = /^[%>"=]/
export const isInfoCard = (text: string): boolean => INFO_CARD_RE.test(text.trim())

/** 卡片要多高合适（宽 w 时）：数字卡矮胖、清单按条数 */
export function infoCardAspect(text: string): number {
  const t = text.trim()
  const parts = t.slice(1).split('/').filter((s) => s.trim())
  if (t[0] === '>') return clamp(0.32 + parts.length * 0.16, 0.5, 1.1)
  if (t[0] === '"') return clamp(0.36 + parts.length * 0.14, 0.5, 0.9)
  if (t[0] === '=') return 0.55
  return parts.length > 1 ? 0.62 : 0.45
}

function fit(ctx: Ctx, s: string, size: number, maxW: number, family: string, weight: number): number {
  setFont(ctx, size, { family, weight })
  const tw = ctx.measureText(s).width
  return tw > maxW ? (size * maxW) / tw : size
}

/** 数字一档档滚到 target（12 档），前后缀保留 */
function rollNum(raw: string, k: number): string {
  const m = /^(\D*?)(-?\d+(?:\.\d+)?)(.*)$/.exec(raw)
  if (!m) return raw
  const dec = (m[2].split('.')[1] ?? '').length
  const e = Math.floor(clamp01(k) * 12) / 12
  return `${m[1]}${(parseFloat(m[2]) * e).toFixed(dec)}${m[3]}`
}

export function drawInfoCard(ctx: Ctx, raw: string, w: number, h: number, _S: number, look: CardLook, k = 1): void {
  const text = raw.trim()
  const kind = text[0]
  const parts = text.slice(1).split('/').map((s) => s.trim()).filter(Boolean)
  const family = look.family ?? 'sans'
  const weight = look.weight ?? 900
  ctx.save()
  if (look.bg) {
    ctx.fillStyle = look.bg
    ctx.fillRect(-w / 2, -h / 2, w, h)
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (kind === '%') {
    const num = parts[0] ?? ''
    const ns = fit(ctx, num, h * (parts[1] ? 0.5 : 0.66), w * 0.86, family, weight)
    setFont(ctx, ns, { family, weight })
    ctx.fillStyle = look.accent
    ctx.fillText(rollNum(num, k * 1.25), 0, parts[1] ? -h * 0.1 : 0)
    if (parts[1]) {
      const lk = clamp01(k * 1.6 - 0.5)
      ctx.fillStyle = look.accent
      ctx.fillRect(-w * 0.32 * lk, h * 0.18, w * 0.64 * lk, Math.max(2, h * 0.014))
      const ls = fit(ctx, parts[1], h * 0.13, w * 0.86, family, 800)
      setFont(ctx, ls, { family, weight: 800 })
      ctx.globalAlpha *= lk
      ctx.fillStyle = look.fg
      ctx.fillText(parts[1], 0, h * 0.31)
    }
  } else if (kind === '>') {
    const n = Math.max(1, Math.min(5, parts.length))
    const rh = (h * 0.86) / n
    const size = Math.min(rh * 0.44, ...parts.slice(0, n).map((p) => fit(ctx, p, rh * 0.44, w * 0.62, family, 800)))
    parts.slice(0, n).forEach((p, i) => {
      const ki = clamp01(k * (n + 1) - i)
      if (ki <= 0) return
      const y = -h * 0.43 + rh * (i + 0.5)
      const r = rh * 0.26
      ctx.save()
      ctx.globalAlpha *= ki
      ctx.translate((1 - ki) * -w * 0.08, 0)
      ctx.fillStyle = look.accent
      ctx.beginPath()
      ctx.arc(-w * 0.33, y, r, 0, Math.PI * 2)
      ctx.fill()
      setFont(ctx, r * 1.2, { family, weight: 900 })
      ctx.fillStyle = look.onAccent ?? '#ffffff'
      ctx.textAlign = 'center'
      ctx.fillText(String(i + 1), -w * 0.33, y + r * 0.06)
      setFont(ctx, size, { family, weight: 800 })
      ctx.fillStyle = look.fg
      ctx.textAlign = 'left'
      ctx.fillText(p, -w * 0.33 + r * 1.8, y)
      ctx.restore()
    })
  } else if (kind === '"') {
    const qs = h * 0.5
    setFont(ctx, qs, { family: 'serif', weight: 900 })
    ctx.fillStyle = look.accent
    ctx.textAlign = 'left'
    ctx.fillText('“', -w * 0.46, -h * 0.28)
    ctx.textAlign = 'center'
    const n = Math.max(1, Math.min(3, parts.length))
    const size = Math.min(h * 0.2, ...parts.slice(0, n).map((p) => fit(ctx, p, h * 0.2, w * 0.8, family, weight)))
    setFont(ctx, size, { family, weight })
    ctx.fillStyle = look.fg
    let shown = Math.floor(k * 1.4 * parts.slice(0, n).reduce((a, p) => a + Array.from(p).length, 0))
    parts.slice(0, n).forEach((l, i) => {
      const chars = Array.from(l)
      const vis = clamp(shown, 0, chars.length)
      shown -= chars.length
      ctx.fillText(chars.slice(0, vis).join(''), 0, h * 0.06 + (i - (n - 1) / 2) * size * 1.3)
    })
  } else if (kind === '=') {
    const [a = '', b = ''] = parts
    const ka = clamp01(k * 2)
    const kb = clamp01(k * 2 - 0.5)
    ctx.fillStyle = look.accent
    ctx.globalAlpha *= 0.14
    ctx.fillRect(-w / 2, -h / 2, w / 2, h)
    ctx.globalAlpha /= 0.14
    const size = Math.min(fit(ctx, a, h * 0.3, w * 0.4, family, weight), fit(ctx, b, h * 0.3, w * 0.4, family, weight))
    setFont(ctx, size, { family, weight })
    ctx.fillStyle = look.fg
    ctx.globalAlpha *= ka
    ctx.fillText(a, -w * 0.25, 0)
    ctx.globalAlpha = kb
    ctx.fillText(b, w * 0.25, 0)
    ctx.globalAlpha = 1
    const r = Math.min(h * 0.2, w * 0.08)
    ctx.fillStyle = look.accent
    ctx.beginPath()
    ctx.arc(0, 0, r * clamp01(k * 3), 0, Math.PI * 2)
    ctx.fill()
    setFont(ctx, r * 0.9, { family, weight: 900 })
    ctx.fillStyle = look.onAccent ?? '#ffffff'
    if (k > 0.2) ctx.fillText('VS', 0, r * 0.04)
  }
  ctx.restore()
}

/**
 * 元件车间表（shared/editor3Workshops.ts）里四种信息卡的写法，和上面的符号一一对应。
 * 这里只放说明文字：引擎不认识 plan，plan → 「%数字/说明」这种写法在 editor3Workshops.ts 里。
 */
export const INFO_CARD_DOC = '字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右）'

// ── 套在整片效果外面：时间串里 %…、>…、"…、=… 的行抽出来画成信息卡 ─────────────

/** 卡片的纸：底色、描边、圆角（占短边）、投影；fg / accent 是卡里的字色 */
export type CardSkin = CardLook & {
  paper: string
  edge?: string
  radius?: number
  shadow?: string
  tilt?: number
  /** 这个风格自己定卡片放哪（不写 = 竖屏下巴下面、横屏人旁边） */
  zone?: (W: number, H: number, S: number, face: Box, land: boolean, aspect: number) => Box
}

type CardRow = { t: number; text: string }

const ROW_RE = /^(\d+(?:\.\d+)?)\s+([%>"=].*)$/

function splitRows(raw: string): { rest: string; cards: CardRow[] } {
  const keep: string[] = []
  const cards: CardRow[] = []
  for (const part of raw.split('|')) {
    const m = ROW_RE.exec(part.trim())
    if (m) cards.push({ t: parseFloat(m[1]), text: m[2].trim() })
    else if (part.trim()) keep.push(part.trim())
  }
  return { rest: keep.join('|'), cards: cards.sort((a, b) => a.t - b.t) }
}

/** 卡片放哪：竖屏下巴下面那块（下沿 0.74，留出字幕），横屏人旁边空的那边 */
export function cardZone(W: number, H: number, S: number, face: Box, land: boolean, aspect: number): Box {
  if (land) {
    const w = W * 0.4
    const right = face.x + face.w / 2 < W / 2
    const h = Math.min(H * 0.6, w * aspect)
    return { x: right ? W * 0.55 : W * 0.05, y: H * 0.42 - h / 2, w, h }
  }
  // 竖屏：放在下巴和字幕之间（下巴往下 0.15 脸高 ~ 0.8 屏高）；放不下就把卡片压矮（最矮 0.15 屏高），宁可压胸口也不压嘴
  const w = Math.min(W * 0.86, S * 0.84)
  const top = Math.max(H * 0.3, face.y + face.h * 1.15)
  const bottom = H * 0.8
  const h = clamp(Math.min(H * 0.3, w * aspect), 0, Math.max(H * 0.15, bottom - top))
  const y = clamp(top, H * 0.3, bottom - h)
  return { x: (W - w) / 2, y, w, h }
}

/**
 * 包一层：先按原样画效果（时间串里去掉卡片行），再把正在讲的那张卡片画上去（放大弹进来、停 hold 秒、缩小收走）。
 * key = 这个效果的时间串参数名（words / back / cards / clicks…）。
 * 画效果时多给两个值：__cardK（卡片在不在 0..1，进出各 0.35 秒渐变）、__cardBox（卡片放哪「x,y,w,h」），
 * 风格可以据此把主画面挪开、给卡片让位置。
 */
export function withCards(paint: Eb3Painter, skin: CardSkin, key = 'words', opts: { endAtAny?: boolean } = {}): Eb3Painter {
  return (work, ctx, box, item, v, tools) => {
    const raw = wstr(v, key, '')
    if (!/(^|\|)\s*\d+(?:\.\d+)?\s+[%>"=]/.test(raw)) {
      paint(work, ctx, box, item, v, tools)
      return
    }
    const { rest, cards } = splitRows(raw)
    const t = timeOf(item)
    const hold = clamp(wnum(v, 'hold', 3), 1, 10)
    const cur = [...cards].reverse().find((c) => t >= c.t)
    // endAtAny：同一时间串里下一行（不只是下一张卡）一到卡片就收（卡片和风格自己的内容放在同一块地方时用，比如说话的鱼的内容区）
    const restTimes = opts.endAtAny ? rest.split('|').map((p) => parseFloat(p)).filter((x) => Number.isFinite(x)) : []
    const nextAt = cur ? Math.min(cards.find((c) => c.t > cur.t)?.t ?? Infinity, ...restTimes.filter((x) => x > cur.t)) : Infinity
    const end = cur ? Math.min(cur.t + Math.max(hold, 2.4), nextAt - 0.05) : -1
    const { W, H, S, land } = frameOf(work)
    const face = faceRect(item, box, null)
    const z = cur ? (skin.zone ?? cardZone)(W, H, S, face, land, infoCardAspect(cur.text)) : null
    // 卡片在不在：让主画面提前一点挪开、晚一点回来
    const present = cur && t <= end + 0.35 ? clamp01((t - cur.t + 0.15) / 0.35) * (1 - clamp01((t - end + 0.1) / 0.35)) : 0
    // __cardOut：卡片退场进度（end − 0.25 秒 → end + 0.2 秒走完 0..1；卡片本身在 0.56 左右消失），给要和卡片退场对齐的风格用（比如翻面）
    const out = cur ? clamp01((t - (end - 0.25)) / 0.45) : 0
    const pv: MotionValues = { ...v, [key]: rest, __cardK: present, __cardOut: out, __cardBox: z ? `${z.x},${z.y},${z.w},${z.h}` : '' }
    paint(work, ctx, box, item, pv, tools)
    if (!cur || !z || t > end) return
    // 风格自己给卡片腾了位置（画的时候写回 pv.__cardSlot = "x,y,w,h"，比如主画面让出来的素材框）：卡片放进那一块
    const slot = typeof pv.__cardSlot === 'string' ? pv.__cardSlot.split(',').map(Number) : null
    if (slot && slot.length === 4 && slot.every(Number.isFinite) && slot[2] > 10 && slot[3] > 10) {
      const aspect = infoCardAspect(cur.text)
      let w = slot[2] * 0.94
      let h = w * aspect
      if (h > slot[3] * 0.92) {
        h = slot[3] * 0.92
        w = Math.min(w, Math.max(h / aspect, slot[2] * 0.7))
      }
      z.x = slot[0] + (slot[2] - w) / 2
      z.y = slot[1] + (slot[3] - h) / 2
      z.w = w
      z.h = h
    }
    const kin = clamp01((t - cur.t) / 0.35)
    const kout = clamp01((t - (end - 0.25)) / 0.25)
    const sc = clamp(easeBack(kin, 1.7), 0, 1.08) * (1 - easeInOut(kout))
    if (sc <= 0.01) return
    // 风格要卡片暂时让开（画的时候写回 pv.__cardHide 0..1，比如说话的鱼飞过内容区的那一下）：卡片跟着淡掉
    const hide = typeof pv.__cardHide === 'number' ? clamp01(pv.__cardHide) : 0
    if (hide >= 0.99) return
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha *= 1 - hide
    ctx.translate(z.x + z.w / 2, z.y + z.h / 2)
    ctx.rotate(skin.tilt ?? 0)
    ctx.scale(sc, sc)
    const r = (skin.radius ?? 0.03) * S
    ctx.save()
    ctx.shadowColor = skin.shadow ?? 'rgba(0,0,0,0.22)'
    ctx.shadowBlur = S * 0.03
    ctx.shadowOffsetY = S * 0.01
    ctx.fillStyle = skin.paper
    ctx.beginPath()
    ctx.roundRect(-z.w / 2, -z.h / 2, z.w, z.h, r)
    ctx.fill()
    ctx.restore()
    if (skin.edge) {
      ctx.lineWidth = Math.max(2, S * 0.005)
      ctx.strokeStyle = skin.edge
      ctx.beginPath()
      ctx.roundRect(-z.w / 2, -z.h / 2, z.w, z.h, r)
      ctx.stroke()
    }
    drawInfoCard(ctx, cur.text, z.w * 0.92, z.h * 0.9, S, skin, clamp01((t - cur.t - 0.15) / 0.9))
    ctx.restore()
  }
}
