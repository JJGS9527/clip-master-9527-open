/**
 * 三维动效 风格21 舞台 · 分镜 6 原片和成片对比的其余呈现方式（第 1 种在 fxEb7Arena.ts 的 drawResult）。
 * 成片整条播放、放成片原声；原片、成片、时间线回放都按自己的比例放（不裁），只有擦除对比把两路切成左右两半。
 */
import type { ArenaScene, Box, Build, Cell } from './fxEb7Arena'
import { C, R, sec } from './fxWgKit'
import type { MotionParamDef } from './motionParams'
import { BX, K, P, deviceFrame, enter } from './fxEb7ArenaVarKit'

type ResultScene = Extract<ArenaScene, { k: 'result' }>
export type ResultVariant = { label: string; draw: (b: Build, s: ResultScene, cell: Cell) => void }

const arRes = (b: Build, s: ResultScene): number => K.arOf(b, s.res, K.arOf(b, s.orig, 9 / 16))
const arOrig = (b: Build, s: ResultScene): number => K.arOf(b, s.orig, arRes(b, s))

/** 角上的「原片」「成片」标签 */
function tag(b: Build, which: 'orig' | 'res', bx: Box, k: number, order = 34, o: { rz?: number; ry?: number } = {}): void {
  const L = b.look
  const ps = L.S * 0.03
  const inset = L.S * 0.018
  const txt = which === 'res' ? K.wstr(b.v, 'resLabel', '成片') : K.wstr(b.v, 'origLabel', '原片')
  K.pill(b, txt, bx.x - bx.w / 2 + inset, bx.y + bx.h / 2 - inset - ps * 0.75, { size: ps, fill: which === 'res' ? K.rgba(L.accent2) : [0.23, 0.2, 0.17, 0.85], color: '#ffffff', opacity: k, order })
  void o
}

/** 时间线回放（深色框按录屏比例收窄） */
const timeline = (b: Build, s: ResultScene, bx: Box, k: number, order = 12): Box => K.recPanel(b, s.tl, bx, k, order, 'fit')

/** logo（在给的那块空白正中） */
const logoIn = (b: Build, s: ResultScene, bx: Box, k: number, scale = 0.62): void => K.logo(b, s.i, bx.x, bx.y, Math.min(bx.w, bx.h) * scale * b.look.logoK, { opacity: k, order: 22 })

// ── 2 成片铺满 + 原片小窗 + 底下时间线条 ─────────────────────────────

const pip: ResultVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const k = enter(b, s.t0)
  const area = L.land ? BX(cell, b, 0.32, 0.08, 0.7, 0.86) : BX(cell, b, 0.09, 0.09, 0.91, 0.66)
  const res = K.fitIn(area, arRes(b, s))
  K.media(b, s.res, res, { opacity: k, order: 13 })
  tag(b, 'res', res, k)
  // 原片小窗：成片左下角外面一点，白边
  const ow = res.w * (L.land ? 0.42 : 0.36)
  const o = K.fitIn({ x: res.x - res.w / 2 + ow * 0.35, y: res.y - res.h / 2 + ow * 0.45, w: ow, h: ow * 1.6 }, arOrig(b, s))
  const ok = enter(b, s.t0, 0.3)
  K.push(b, { kind: 'panel', x: o.x, y: o.y, w: o.w + S * 0.012, h: o.h + S * 0.012, fill: [1, 1, 1, 1], radius: L.panelR, opacity: ok, order: 30 })
  K.media(b, s.orig, o, { opacity: ok, order: 31 }, 0)
  tag(b, 'orig', o, ok, 36)
  const tlb = L.land ? BX(cell, b, 0.73, 0.5, 0.93, 0.84) : BX(cell, b, 0.09, 0.69, 0.91, 0.86)
  timeline(b, s, tlb, enter(b, s.t0, 0.24))
  if (L.land) logoIn(b, s, BX(cell, b, 0.73, 0.12, 0.93, 0.46), k)
  else logoIn(b, s, { x: res.x + res.w / 2 + (P(cell, b, 0.91, 0)[0] - res.x - res.w / 2) / 2, y: res.y + res.h * 0.35, w: Math.max(1, P(cell, b, 0.91, 0)[0] - res.x - res.w / 2), h: res.h * 0.2 }, k, 0.8)
}

// ── 3 擦除对比：原片和成片在同一个框里，中间一条分割线来回扫 ───────────

const wipe: ResultVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k = enter(b, s.t0)
  const area = L.land ? BX(cell, b, 0.26, 0.08, 0.72, 0.86) : BX(cell, b, 0.1, 0.08, 0.9, 0.66)
  const f = K.fitIn(area, arRes(b, s))
  const per = K.clamp(K.wnum(b.v, 'wipeSec', 6), 2, 20)
  // 分割线：0.2 – 0.8 之间来回（三角波，两头缓一下）
  const ph = ((t - s.t0) / per) % 1
  const p = 0.2 + 0.6 * K.easeInOut(ph < 0.5 ? ph * 2 : 2 - ph * 2)
  const img = (slot: string): CanvasImageSource | null => {
    const tok = slot ? K.wstr(b.v, slot, '') : ''
    return tok ? b.image(tok) : null
  }
  // 原片和成片比例不一样（横的原片剪成竖的）时切成两半会变形：改成同一个位置上两路来回淡入淡出
  if (Math.abs(arOrig(b, s) / arRes(b, s) - 1) > 0.04) {
    const o = K.fitIn(area, arOrig(b, s))
    K.media(b, s.orig, o, { opacity: k * (1 - p), order: 13 }, 0)
    K.media(b, s.res, f, { opacity: k * (0.25 + 0.75 * p), order: 14 })
    tag(b, p < 0.5 ? 'orig' : 'res', p < 0.5 ? o : f, k)
    timeline(b, s, L.land ? BX(cell, b, 0.75, 0.5, 0.93, 0.84) : BX(cell, b, 0.24, 0.69, 0.91, 0.86), enter(b, s.t0, 0.2))
    logoIn(b, s, L.land ? BX(cell, b, 0.06, 0.1, 0.22, 0.34) : BX(cell, b, 0.08, 0.69, 0.22, 0.86), k)
    return
  }
  K.shadowOf(b, f.x, f.y, f.w, f.h, { radius: L.panelR, order: 12, opacity: k })
  // 左边原片、右边成片（各取自己画面的那一半，不拉伸）
  const lw = f.w * p
  K.push(b, { kind: 'panel', x: f.x - f.w / 2 + lw / 2, y: f.y, w: lw, h: f.h, src: img(s.orig), key: `live:${s.orig}`, live: Boolean(s.orig), uv: [0, 0, p, 1], fill: K.rgba(L.soft), radius: S * 0.006, opacity: k, order: 13 })
  K.push(b, { kind: 'panel', x: f.x - f.w / 2 + lw + (f.w - lw) / 2, y: f.y, w: f.w - lw, h: f.h, src: img(s.res), key: `live:${s.res}`, live: Boolean(s.res), uv: [p, 0, 1 - p, 1], fill: K.rgba(L.soft), radius: S * 0.006, opacity: k, order: 13 })
  const x = f.x - f.w / 2 + lw
  K.push(b, { kind: 'panel', x, y: f.y, w: Math.max(3, S * 0.006), h: f.h, fill: [1, 1, 1, 1], opacity: k, order: 20 })
  const d = S * 0.06
  K.push(b, { kind: 'panel', x, y: f.y, w: d, h: d, fill: [1, 1, 1, 1], radius: d / 2, border: Math.max(2, S * 0.004), borderColor: K.rgba(L.accent), opacity: k, order: 21 })
  K.text(b, '⇆', { size: d * 0.5, weight: 900, color: L.accent }, x, f.y, 'cc', { opacity: k, order: 22 })
  tag(b, 'orig', f, k)
  const ps = S * 0.03
  K.pill(b, K.wstr(b.v, 'resLabel', '成片'), f.x + f.w / 2 - S * 0.018 - ps * 2.2, f.y + f.h / 2 - S * 0.018 - ps * 0.75, { size: ps, fill: K.rgba(L.accent2), color: '#ffffff', opacity: k, order: 34 })
  const tlb = L.land ? BX(cell, b, 0.75, 0.5, 0.93, 0.84) : BX(cell, b, 0.24, 0.69, 0.91, 0.86)
  timeline(b, s, tlb, enter(b, s.t0, 0.2))
  logoIn(b, s, L.land ? BX(cell, b, 0.06, 0.1, 0.22, 0.34) : BX(cell, b, 0.08, 0.69, 0.22, 0.86), k)
}

// ── 4 景深前后：成片在前，原片斜放在后面 ─────────────────────────────

const depth: ResultVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const k = enter(b, s.t0)
  const back = K.fitIn(L.land ? BX(cell, b, 0.12, 0.12, 0.46, 0.66) : BX(cell, b, 0.08, 0.1, 0.5, 0.5), arOrig(b, s))
  const ang = (K.clamp(K.wnum(b.v, 'depthAngle', 24), 5, 50) * Math.PI) / 180
  const bo = { ry: ang }
  const kb = enter(b, s.t0, 0.05)
  K.shadowOf(b, back.x, back.y, back.w, back.h, { ...bo, radius: L.panelR, order: 11, opacity: kb })
  K.media(b, s.orig, back, { ...bo, opacity: kb, order: 11.5, dim: K.clamp(K.wnum(b.v, 'depthDim', 0.25), 0, 0.8) }, 0)
  K.pill(b, K.wstr(b.v, 'origLabel', '原片'), back.x - back.w / 2, back.y + back.h / 2 + S * 0.03, { size: S * 0.026, fill: [0.23, 0.2, 0.17, 0.85], color: '#ffffff', opacity: kb, order: 34 })
  const front = K.fitIn(L.land ? BX(cell, b, 0.4, 0.1, 0.78, 0.84) : BX(cell, b, 0.36, 0.2, 0.92, 0.7), arRes(b, s))
  const kf = enter(b, s.t0, 0.15)
  K.media(b, s.res, { ...front, y: front.y - (1 - kf) * S * 0.03 }, { opacity: kf, order: 20, border: Math.max(2, S * 0.004), borderColor: K.rgba(L.accent2) })
  tag(b, 'res', front, kf, 36)
  const tlb = L.land ? BX(cell, b, 0.8, 0.5, 0.94, 0.84) : BX(cell, b, 0.08, 0.73, 0.92, 0.86)
  timeline(b, s, tlb, enter(b, s.t0, 0.25))
  logoIn(b, s, L.land ? BX(cell, b, 0.8, 0.12, 0.94, 0.46) : BX(cell, b, 0.08, 0.53, 0.34, 0.7), k)
}

// ── 5 翻转：原片翻过来变成成片，之后一直放成片，原片缩到角上 ───────────

const flip: ResultVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k = enter(b, s.t0)
  const area = L.land ? BX(cell, b, 0.2, 0.1, 0.8, 0.84) : BX(cell, b, 0.12, 0.09, 0.88, 0.66)
  const trans = K.clamp(K.wnum(b.v, 'transSec', 0.9), 0.3, 2.5)
  const ang = K.easeInOut(K.seg(t, s.t0 + trans + 0.3, s.t0 + trans + 1.1)) * Math.PI
  const shrink = K.easeInOut(K.seg(t, s.t0 + trans + 1.2, s.t0 + trans + 1.8))
  const res = K.fitIn(area, arRes(b, s))
  const orig = K.fitIn(area, arOrig(b, s))
  if (ang < Math.PI / 2) {
    K.media(b, s.orig, orig, { ry: ang, opacity: k, order: 14 })
    tag(b, 'orig', orig, k)
  } else {
    K.media(b, s.res, res, { ry: ang - Math.PI, opacity: k, order: 14 })
    if (ang >= Math.PI * 0.95) tag(b, 'res', res, k)
  }
  // 翻过去以后原片缩到成片左下角
  if (shrink > 0.001) {
    const w = orig.w * 0.32
    const h = orig.h * 0.32
    const o = { x: K.lerp(res.x, res.x - res.w / 2 - w * 0.2, shrink), y: K.lerp(res.y, res.y - res.h / 2 + h * 0.4, shrink), w: K.lerp(res.w * 0.6, w, shrink), h: K.lerp(res.h * 0.6, h, shrink) }
    K.push(b, { kind: 'panel', x: o.x, y: o.y, w: o.w + S * 0.01, h: o.h + S * 0.01, fill: [1, 1, 1, 1], radius: L.panelR * 0.6, opacity: shrink, order: 30 })
    K.media(b, s.orig, o, { opacity: shrink, order: 31, radius: L.panelR * 0.5 }, 0)
  }
  const tlb = L.land ? BX(cell, b, 0.82, 0.5, 0.94, 0.84) : BX(cell, b, 0.3, 0.7, 0.9, 0.86)
  timeline(b, s, tlb, enter(b, s.t0, 0.25))
  logoIn(b, s, L.land ? BX(cell, b, 0.06, 0.12, 0.18, 0.4) : BX(cell, b, 0.09, 0.7, 0.28, 0.86), k)
}

// ── 6 剧场：成片在大银幕，原片在侧屏，时间线录屏铺在舞台地面 ───────────

const theater: ResultVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const k = enter(b, s.t0)
  const stage = BX(cell, b, 0.07, 0.08, 0.93, 0.86)
  K.push(b, { kind: 'panel', x: stage.x, y: stage.y, w: stage.w, h: stage.h, fill: K.rgba(K.wstr(b.v, 'theaterColor', '#17191F')), radius: S * 0.026, opacity: k, order: 10 })
  // 两边幕布（深红竖条）
  for (const sg of [-1, 1]) K.push(b, { kind: 'panel', x: stage.x + sg * (stage.w / 2 - stage.w * 0.035), y: stage.y, w: stage.w * 0.07, h: stage.h, fill: K.rgba(K.wstr(b.v, 'curtainColor', '#7A1F2B')), radius: S * 0.02, opacity: k, order: 10.5 })
  const screen = K.fitIn(L.land ? BX(cell, b, 0.3, 0.11, 0.78, 0.62) : BX(cell, b, 0.3, 0.1, 0.86, 0.56), arRes(b, s))
  K.media(b, s.res, screen, { opacity: k, order: 13, border: Math.max(2, S * 0.003), borderColor: [1, 1, 1, 0.9] })
  tag(b, 'res', screen, k)
  const side = K.fitIn(L.land ? BX(cell, b, 0.13, 0.2, 0.27, 0.56) : BX(cell, b, 0.12, 0.16, 0.27, 0.5), arOrig(b, s))
  K.media(b, s.orig, side, { opacity: k, order: 13, ry: 0.35, dim: 0.15 })
  K.pill(b, K.wstr(b.v, 'origLabel', '原片'), side.x - side.w / 2, side.y + side.h / 2 + S * 0.03, { size: S * 0.024, fill: [0.23, 0.2, 0.17, 0.85], color: '#ffffff', opacity: k, order: 34 })
  // 地面：时间线回放往后倒（rx），像铺在舞台上
  const floor = L.land ? BX(cell, b, 0.2, 0.66, 0.8, 0.84) : BX(cell, b, 0.14, 0.6, 0.86, 0.82)
  const fa = K.arOf(b, s.tl, 16 / 10)
  const f = K.fitIn(floor, fa)
  K.media(b, s.tl, f, { opacity: enter(b, s.t0, 0.2), order: 12, rx: K.clamp(K.wnum(b.v, 'floorTilt', 0.9), 0, 1.3), fit: 'stretch', radius: S * 0.008 }, 0)
  logoIn(b, s, L.land ? BX(cell, b, 0.8, 0.14, 0.88, 0.3) : BX(cell, b, 0.12, 0.52, 0.27, 0.6), k, 0.7)
}

// ── 7 双显示器：两台显示器并排放原片、成片，下面一台放时间线 ───────────

const monitors: ResultVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const k = enter(b, s.t0)
  const a = L.land ? BX(cell, b, 0.1, 0.1, 0.36, 0.56) : BX(cell, b, 0.1, 0.1, 0.42, 0.5)
  const r = L.land ? BX(cell, b, 0.42, 0.1, 0.9, 0.56) : BX(cell, b, 0.48, 0.1, 0.9, 0.5)
  const o = K.fitIn(a, arOrig(b, s))
  const q = K.fitIn(r, arRes(b, s))
  deviceFrame(b, o, 'monitor', enter(b, s.t0, 0), 11)
  K.media(b, s.orig, o, { opacity: k, order: 12, radius: S * 0.004 }, 0)
  tag(b, 'orig', o, k)
  deviceFrame(b, q, 'monitor', enter(b, s.t0, 0.1), 11)
  K.media(b, s.res, q, { opacity: k, order: 12, radius: S * 0.004 }, 0)
  tag(b, 'res', q, k)
  const tl = K.fitIn(L.land ? BX(cell, b, 0.3, 0.66, 0.74, 0.84) : BX(cell, b, 0.2, 0.62, 0.8, 0.84), K.arOf(b, s.tl, 16 / 10))
  const kt = enter(b, s.t0, 0.25)
  deviceFrame(b, tl, 'monitor', kt, 11)
  K.media(b, s.tl, tl, { opacity: kt, order: 12, fit: 'stretch', radius: S * 0.004 }, 0)
  logoIn(b, s, L.land ? BX(cell, b, 0.76, 0.64, 0.92, 0.84) : BX(cell, b, 0.06, 0.62, 0.2, 0.76), k, 0.6)
}

// ── 8 时间线环绕：成片居中，时间线回放弯成弧托在下面 ─────────────────

const arc: ResultVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const k = enter(b, s.t0)
  const res = K.fitIn(L.land ? BX(cell, b, 0.36, 0.08, 0.64, 0.56) : BX(cell, b, 0.24, 0.08, 0.76, 0.56), arRes(b, s))
  K.media(b, s.res, res, { opacity: k, order: 16 })
  tag(b, 'res', res, k, 36)
  // 时间线回放切成三段，弧形摆在成片下面（两边那段侧转、往后退），像一条托盘
  const tla = K.arOf(b, s.tl, 16 / 10)
  // 三段拼起来是完整的一幅（不变形）：总宽按下面剩的高度和录屏比例算
  const yb = P(cell, b, 0, 0.86)[1]
  const avail = Math.max(S * 0.08, res.y - res.h / 2 - S * 0.03 - yb)
  const total = Math.min(L.W * 0.75, avail * tla)
  const segH = total / tla
  const segW = total / 3
  const y = res.y - res.h / 2 - S * 0.03 - segH / 2
  const img = s.tl ? b.image(K.wstr(b.v, s.tl, '')) : null
  const bend = (K.clamp(K.wnum(b.v, 'arcBend', 30), 0, 60) * Math.PI) / 180
  for (let j = -1; j <= 1; j += 1) {
    const kk = enter(b, s.t0, 0.15 + Math.abs(j) * 0.1)
    K.push(b, { kind: 'panel', x: res.x + j * segW * 0.97, y: y + Math.abs(j) * segH * 0.06, z: -Math.abs(j) * S * 0.08, ry: -j * bend, w: segW, h: segH, src: img, key: `live:${s.tl}`, live: Boolean(s.tl), uv: [(j + 1) / 3, 0, 1 / 3, 1], fill: [0.09, 0.098, 0.12, 1], radius: S * 0.008, opacity: kk, order: 14 - Math.abs(j) })
  }
  const o = K.fitIn(L.land ? BX(cell, b, 0.08, 0.12, 0.3, 0.6) : BX(cell, b, 0.08, 0.1, 0.22, 0.38), arOrig(b, s))
  K.media(b, s.orig, o, { opacity: enter(b, s.t0, 0.1), order: 13 })
  tag(b, 'orig', o, k)
  logoIn(b, s, L.land ? BX(cell, b, 0.72, 0.14, 0.92, 0.5) : BX(cell, b, 0.78, 0.1, 0.92, 0.3), k)
}

// ── 9 设备框：成片放进手机（竖）或电视（横），原片放进旧电视 ───────────

const device: ResultVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const k = enter(b, s.t0)
  const ra = arRes(b, s)
  const res = K.fitIn(L.land ? BX(cell, b, 0.42, 0.12, 0.72, 0.8) : BX(cell, b, 0.45, 0.1, 0.9, 0.6), ra)
  deviceFrame(b, res, ra < 0.9 ? 'phone' : 'tv', k, 11)
  K.media(b, s.res, res, { opacity: k, order: 12, radius: ra < 0.9 ? Math.min(res.w, res.h) * 0.1 : S * 0.004 }, 0)
  tag(b, 'res', res, k)
  const ko = enter(b, s.t0, 0.12)
  const orig = K.fitIn(L.land ? BX(cell, b, 0.1, 0.2, 0.36, 0.6) : BX(cell, b, 0.1, 0.16, 0.38, 0.44), arOrig(b, s))
  deviceFrame(b, orig, 'oldtv', ko, 11)
  K.media(b, s.orig, orig, { opacity: ko, order: 12, radius: S * 0.016, dim: 0.08 }, 0)
  tag(b, 'orig', orig, ko)
  const tl = L.land ? BX(cell, b, 0.76, 0.5, 0.93, 0.84) : BX(cell, b, 0.1, 0.66, 0.9, 0.86)
  timeline(b, s, tl, enter(b, s.t0, 0.24))
  logoIn(b, s, L.land ? BX(cell, b, 0.76, 0.12, 0.93, 0.44) : BX(cell, b, 0.1, 0.5, 0.38, 0.62), k, 0.7)
}

// ── 10 时间标尺：原片、成片两条时长条，播放头跟着成片走 ───────────────

const ruler: ResultVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k = enter(b, s.t0)
  const o = K.fitIn(L.land ? BX(cell, b, 0.08, 0.1, 0.32, 0.56) : BX(cell, b, 0.08, 0.08, 0.42, 0.46), arOrig(b, s))
  const r = K.fitIn(L.land ? BX(cell, b, 0.36, 0.1, 0.64, 0.56) : BX(cell, b, 0.46, 0.08, 0.92, 0.46), arRes(b, s))
  K.media(b, s.orig, o, { opacity: k, order: 12 })
  tag(b, 'orig', o, k)
  K.media(b, s.res, r, { opacity: enter(b, s.t0, 0.1), order: 12 })
  tag(b, 'res', r, k)
  // 两条时长条：原片多长、成片多长（按秒算的比例），成片那条的播放头跟着播放走
  const info = K.wstr(b.v, 'topic', '').split('|').map((x) => x.trim())
  const os = K.secondsOf(info[1] || '') || s.t1 - s.t0
  const rs = Math.max(1, s.t1 - s.t0 - 1)
  const [x0, y0] = P(cell, b, L.land ? 0.08 : 0.1, L.land ? 0.64 : 0.53)
  const [x1] = P(cell, b, L.land ? 0.64 : 0.9, 0)
  const full = x1 - x0
  const bh = Math.max(10, S * 0.03)
  const ow = full
  const rw = full * Math.min(1, rs / os)
  const rows: Array<[string, number, string, string]> = [
    [K.wstr(b.v, 'origLabel', '原片'), ow, L.muted, `${Math.round(os)} 秒`],
    [K.wstr(b.v, 'resLabel', '成片'), rw, L.accent2, `${Math.round(rs)} 秒`]
  ]
  rows.forEach(([label, w, col, secTxt], j) => {
    const y = y0 - j * bh * 2.4
    const kk = enter(b, s.t0, 0.2 + j * 0.1)
    K.text(b, label, { size: S * 0.024, weight: 800, color: L.ink }, x0, y + bh * 0.95, 'lc', { opacity: kk, order: 30 })
    K.text(b, secTxt, { size: S * 0.022, weight: 700, color: L.muted }, x0 + w, y + bh * 0.95, 'rc', { opacity: kk, order: 30 })
    K.push(b, { kind: 'panel', x: x0 + (w * K.easeOut(kk)) / 2, y, w: w * K.easeOut(kk), h: bh, fill: K.rgba(col), radius: bh / 2, opacity: kk, order: 20 })
  })
  // 刻度尺 + 播放头
  const ry = y0 - bh * 2.4 * 2 + bh
  for (let q = 0; q <= 10; q += 1) K.vline(b, x0 + (full * q) / 10, ry - S * 0.012, ry + S * (q % 5 ? 0.006 : 0.016), { opacity: k, order: 20 })
  const p = K.seg(t, s.t0 + 0.5, s.t1 - 0.5)
  K.vline(b, x0 + rw * p, y0 + bh, ry, { width: Math.max(3, S * 0.005), color: L.accent, opacity: k, order: 22 })
  const tl = L.land ? BX(cell, b, 0.68, 0.12, 0.93, 0.56) : BX(cell, b, 0.28, 0.74, 0.92, 0.86)
  timeline(b, s, tl, enter(b, s.t0, 0.3))
  logoIn(b, s, L.land ? BX(cell, b, 0.68, 0.6, 0.93, 0.84) : BX(cell, b, 0.08, 0.72, 0.26, 0.86), k)
}

// ── 登记 ───────────────────────────────────────────────────────────────

export const RESULT_VARIANTS: Record<string, ResultVariant> = {
  pip: { label: '成片大窗 + 原片小窗 + 底下时间线', draw: pip },
  wipe: { label: '擦除对比（分割线来回扫）', draw: wipe },
  depth: { label: '景深前后（成片在前，原片斜放在后）', draw: depth },
  flip: { label: '翻转（原片翻成成片）', draw: flip },
  theater: { label: '剧场（大银幕 + 侧屏 + 地面时间线）', draw: theater },
  monitors: { label: '三台显示器', draw: monitors },
  arc: { label: '时间线弯成弧托在成片下面', draw: arc },
  device: { label: '设备框（成片放手机 / 电视，原片放旧电视）', draw: device },
  ruler: { label: '时间标尺（原片和成片的时长条）', draw: ruler }
}

const RS = 'vResult'
export const RESULT_PARAMS: MotionParamDef[] = [
  { ...sec(R('wipeSec', '成片对比 · 分割线来回一趟', 'anim', 2, 20, 0.1, 6)), when: [{ key: RS, is: ['wipe'] }] },
  { ...R('depthAngle', '成片对比 · 后面原片斜着的角度', 'look', 5, 50, 1, 24, '°'), when: [{ key: RS, is: ['depth'] }] },
  { ...R('depthDim', '成片对比 · 后面原片压暗', 'look', 0, 0.8, 0.01, 0.25), when: [{ key: RS, is: ['depth'] }] },
  { ...C('theaterColor', '成片对比 · 剧场底色', '#17191F'), when: [{ key: RS, is: ['theater'] }] },
  { ...C('curtainColor', '成片对比 · 幕布颜色', '#7A1F2B'), when: [{ key: RS, is: ['theater'] }] },
  { ...R('floorTilt', '成片对比 · 地面时间线往后倒', 'look', 0, 1.3, 0.01, 0.9), when: [{ key: RS, is: ['theater'] }] },
  { ...R('arcBend', '成片对比 · 时间线弧的弯度', 'look', 0, 60, 1, 30, '°'), when: [{ key: RS, is: ['arc'] }] }
]
export const RESULT_USES: Record<string, [string, string[]]> = {}
