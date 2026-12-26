/**
 * 人像排版 风格24–28「头部跟踪口播」的共用机制（手册 3.19）。
 *
 * 画面只允许这几样（用户 2026-12-09 定）：
 * - 主画面整屏真人，跟着头部跟踪运镜（headCamera：画面反向跟拍，头稳住、背景跟着人动），缩放按能挪的范围定，画面外的空白永远不进画面；
 *   关键词 / 重点词 / 并列词入场时主画面再小幅缩放一下（HostZoom）。
 * - 文字只在两种位置：人后、头顶（被头遮住一点点，placeBehind）；头的左右两侧（placeSide）。并列词同样只在这两处（placeList2）。
 * - 字幕在胸前（chestY），排法 24 种（paintChestSub）。
 * - MG 只有透明叠加（头后 / 头顶 / 字幕下方）和全屏两种；B-roll 全屏。
 * - 转场只有硬切、推入（上下左右）、甩镜（trackTransition）。
 * 每种风格自己的笔（外观）和挑哪些排法在 trackStyles.ts。
 */
import { c01, clamp, cut, E, hash, lerp, marks, plainOf, setFont, tw, txt, withEnt, wrap, zoomAt, type ChipOpt, type Ctx, type Ent, type Pen, type ZoomSpec } from './pushKit'

// ── 头部跟踪 ─────────────────────────────────────────────────────────
/** 某一时刻的头（画布像素）：脸框 + 两眼连线的角度（弧度） */
export type HeadSample = { x: number; y: number; w: number; h: number; roll: number }
export type HeadTrack = { fps: number; frames: Array<HeadSample | null> }
/** 478 点 → 头的样本（脸外轮廓的左右、额头 10、下巴 152；两眼外角 33 / 263） */
export function headFromMesh(p: ArrayLike<number>): HeadSample {
  const X = (i: number): number => p[i * 2]!
  const Y = (i: number): number => p[i * 2 + 1]!
  const x0 = Math.min(X(234), X(93), X(132))
  const x1 = Math.max(X(454), X(323), X(361))
  const y0 = Y(10)
  const y1 = Y(152)
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, roll: Math.atan2(Y(263) - Y(33), X(263) - X(33)) }
}
/** 以 t 为中心、σ 秒的高斯加权平均（零相位，不滞后）；跟踪丢了的帧跳过 */
function gaussAt(tr: HeadTrack, t: number, sigma: number): HeadSample | null {
  const n = tr.frames.length
  if (!n) return null
  const c = t * tr.fps
  const r = Math.ceil(sigma * tr.fps * 2.5)
  let sw = 0
  const acc = { x: 0, y: 0, w: 0, h: 0, roll: 0 }
  for (let i = Math.max(0, Math.floor(c) - r); i <= Math.min(n - 1, Math.ceil(c) + r); i += 1) {
    const f = tr.frames[i]
    if (!f) continue
    const d = (i - c) / Math.max(0.5, sigma * tr.fps)
    const w = Math.exp(-0.5 * d * d)
    acc.x += f.x * w
    acc.y += f.y * w
    acc.w += f.w * w
    acc.h += f.h * w
    acc.roll += f.roll * w
    sw += w
  }
  if (sw <= 0) return null
  return { x: acc.x / sw, y: acc.y / sw, w: acc.w / sw, h: acc.h / sw, roll: acc.roll / sw }
}
/** 平滑后的头（文字跟着人走用：σ 取 0.5 秒左右，文字跟着慢慢挪、不跟着抖） */
export const headAt = (tr: HeadTrack | null, t: number, sigma = 0.5): HeadSample | null => (tr ? gaussAt(tr, t, sigma) : null)
/** 跟踪数据从素材像素换到画布像素（素材按铺满画进 W×H，居中裁） */
export function trackToCanvas(tr: HeadTrack, iw: number, ih: number, W: number, H: number): HeadTrack {
  const s = Math.max(W / iw, H / ih)
  const ox = (W - iw * s) / 2
  const oy = (H - ih * s) / 2
  return { fps: tr.fps, frames: tr.frames.map((f) => (f ? { x: f.x * s + ox, y: f.y * s + oy, w: f.w * s, h: f.h * s, roll: f.roll } : null)) }
}
export type CameraOpts = {
  /** 跟头时画面最多挪多远（占画面短边），默认 0.06；画面按它放大到不露边 */
  amp?: number
  /** 跟随强度（头偏开多少，画面反向挪回多少；1 = 头锁死在构图里），默认 0.85 */
  follow?: number
  /** 头歪时画面反向扶正多少，默认 0（不转，转画面容易晕），最多 0.6° */
  rollFollow?: number
  /** 构图中心跟着人慢慢走的快慢（高斯平滑秒数），默认 3.5；越大头锁得越死 */
  anchorSec?: number
  /** 额外缩放（关键词入场的小幅缩放，1 = 不加） */
  extraZoom?: number
  /** 缩放中心（画布像素，默认头的中心） */
  focus?: { x: number; y: number }
  /** 额外竖直推移（像素，推镜上抬用；同样受不露边约束） */
  dyExtra?: number
}
/** s / dx / dy / rot：晃动层（绕画面中心）；k / cx / cy：关键词缩放层（绕头） */
export type Camera = { s: number; dx: number; dy: number; rot: number; k: number; cx: number; cy: number; head: HeadSample | null }
/**
 * 头部跟踪运镜（2026-12-12 用户：「跟踪人的头部，把跟踪数据给视频的位置」，原来是单纯的摇晃、看着眼花）：
 * - 画面跟着头走：头往哪边动，画面就往反方向挪多少（× 跟随强度），头在成片里稳住、背景跟着人动，像摄影师端着机器跟拍；
 *   原来是把头的中频运动「同方向」加到画面上（0.18 秒平滑 − 2.2 秒平滑 × 0.55），成片里头的晃动反而比原片大 20%，背景只是来回抖；
 * - 头的位置先按 0.3 秒平滑（去掉量头的抖动，跟拍有一点点滞后的手感），以 3.5 秒平滑的位置为构图中心：人慢慢挪位置时构图跟着慢慢走，不硬锁死；
 * - 能挪的范围是 amp × 短边（tanh 软限幅，接近上限慢慢收住）；画面固定放大到刚好盖住这个范围（不随时间变，画面不呼吸）；
 * - 默认不跟头歪转画面（转画面最容易晕）；rollFollow > 0 时反向扶正一点，最多 0.6°；
 * - 关键词缩放（extraZoom）绕头放大，倍数 ≥ 1，任何时候画面外都不会入镜（见 cameraCovers）。
 */
export function headCamera(tr: HeadTrack | null, t: number, W: number, H: number, o: CameraOpts = {}): Camera {
  const S = Math.min(W, H)
  const amp = (o.amp ?? 0.06) * S
  const fast = tr ? gaussAt(tr, t, 0.3) : null
  const slow = tr ? gaussAt(tr, t, o.anchorSec ?? 3.5) : null
  const follow = o.follow ?? 0.85
  let dx = 0
  let dy = 0
  let rot = 0
  const rotCover0 = (r: number): number => Math.abs(Math.cos(r)) + Math.abs(Math.sin(r)) * Math.max(W / H, H / W)
  const s0 = rotCover0((o.rollFollow ?? 0) > 0 ? 0.0105 : 0) * (1 + (2 * (amp + Math.abs(o.dyExtra ?? 0))) / S)
  if (fast && slow) {
    // 软限幅（tanh）：接近上限时慢慢收住，不会贴着上限走成一条直线（硬夹会让画面一顿一顿的）
    const soft = (v: number, m: number): number => (m <= 0 ? 0 : m * Math.tanh(v / m))
    // 头偏离构图中心 d → 画面反向挪 d × 放大倍数 × 跟随强度（放大以后头的位移也放大了）
    dx = soft(-(fast.x + fast.w / 2 - (slow.x + slow.w / 2)) * s0 * follow, amp)
    dy = soft(-(fast.y + fast.h / 2 - (slow.y + slow.h / 2)) * s0 * follow, amp)
    rot = soft(-(fast.roll - slow.roll) * (o.rollFollow ?? 0), 0.0105)
  }
  /**
   * 两层（2026-12-09 改：原来晃动和缩放都绕头转，头靠近画面上沿时余量不够，效果图自检横屏 340 帧里 71 帧露边）：
   * 1. 晃动层绕画面中心：缩放 s 刚好盖住「最大平移 + 旋转露出的角」；
   * 2. 关键词缩放层绕头（焦点在画面里），倍数 k ≥ 1：以画面内一点放大，画面只会变大，不会露边。
   */
  const s = s0
  const focus = o.focus ?? (fast ? { x: fast.x + fast.w / 2, y: fast.y + fast.h / 2 } : { x: W / 2, y: H / 2 })
  const cam: Camera = { s, dx, dy: dy + (o.dyExtra ?? 0), rot, k: Math.max(1, o.extraZoom ?? 1), cx: clamp(focus.x, 0, W), cy: clamp(focus.y, 0, H), head: fast }
  // 保险：万一还露（数值边界），平移收回到刚好不露的那一点（二分，随时间连续）
  if (!cameraCovers(cam, W, H)) {
    const dx0 = cam.dx
    const dy0 = cam.dy
    let lo = 0
    let hi = 1
    for (let j = 0; j < 14; j += 1) {
      const m = (lo + hi) / 2
      cam.dx = dx0 * m
      cam.dy = dy0 * m
      if (cameraCovers(cam, W, H)) lo = m
      else hi = m
    }
    cam.dx = dx0 * lo
    cam.dy = dy0 * lo
  }
  return cam
}
/**
 * 去掉量错的头（2026-12-12 风格8 实测：14.0 秒那一个点脸框忽然大了一倍、中心偏了 9%，居中跟踪跟着猛拽一下）：
 * 和前后各 3 个点的中位数比，脸框宽高差 35% 以上、或者中心偏开半个脸宽以上的点丢掉（前后都按剩下的点插值）。
 * 样本是 [秒, x, y, w, h]（源画面 0–1）。
 */
export function dropTrackOutliers<T extends { x: number; y: number; w: number; h: number }>(ss: T[]): T[] {
  if (ss.length < 5) return ss
  const med = (a: number[]): number => { const b = [...a].sort((p, q) => p - q); return b[Math.floor(b.length / 2)]! }
  return ss.filter((s, i) => {
    const nb = ss.slice(Math.max(0, i - 3), i).concat(ss.slice(i + 1, i + 4))
    const mw = med(nb.map((x) => x.w))
    const mh = med(nb.map((x) => x.h))
    const mx = med(nb.map((x) => x.x + x.w / 2))
    const my = med(nb.map((x) => x.y + x.h / 2))
    if (mw <= 0 || mh <= 0) return true
    if (Math.abs(s.w - mw) / mw > 0.35 || Math.abs(s.h - mh) / mh > 0.35) return false
    return Math.hypot(s.x + s.w / 2 - mx, s.y + s.h / 2 - my) <= mw * 0.5
  })
}
export type LockOpts = {
  /** 画面固定放大倍数（越大能挪的范围越大、越能把头拉到正中），默认 1.3 */
  zoom?: number
  /** 跟踪点要待在画面里的位置（占宽 / 高），默认正中 0.5 / 0.5 */
  x?: number
  y?: number
  /** 跟踪强度：1 = 跟踪点一直在目标位置，0 = 不跟（画面不动），默认 1 */
  strength?: number
  /** 头的位置平滑（秒），默认 0.2：去掉量头的抖动，不拖慢 */
  smooth?: number
  /** 关键词缩放（绕跟踪点放大，1 = 不加） */
  extraZoom?: number
}
/**
 * 头部居中跟踪（叙事排版 风格8，2026-12-12 用户：跟踪头部后，把头部的点通过视频的位置属性不断调节，使跟踪点一直在中部）：
 * - 跟踪点 = 头框中心（0.2 秒高斯平滑，零相位不滞后）；
 * - 画面以中心放大 zoom 倍，再平移 (dx, dy) = 目标点 − 跟踪点放大后的位置（× 强度）：跟踪点一直在目标点上，人走到哪画面跟到哪；
 * - 平移不能超过放大留出的余量（(zoom − 1) × 宽 / 2、× 高 / 2），到 80% 以后平滑收住：放大不够时头尽量靠近目标点，任何时候都不露边；
 * - 关键词缩放绕目标点放大，头还在原处。
 */
/**
 * 锁头放大倍数按画幅收（2026-12-13 用户：竖屏要重新定）：横屏用原值；9:16 只留三成（竖屏铺满时人已经很大，再放大头顶、胸前都没地方放字），
 * 中间按宽高比插值（1:1 约留 55%）。面板上的「锁头放大」照样起作用，只是竖屏按比例收小。
 */
export function lockZoomFor(zoom: number, W: number, H: number): number {
  const f = clamp((W / H - 9 / 16) / (16 / 9 - 9 / 16), 0, 1)
  return 1 + (Math.max(1, zoom) - 1) * (0.3 + 0.7 * f)
}
export function headLockCamera(tr: HeadTrack | null, t: number, W: number, H: number, o: LockOpts = {}): Camera {
  const s = Math.max(1, o.zoom ?? 1.3)
  const tx = (o.x ?? 0.5) * W
  const ty = (o.y ?? 0.5) * H
  const k0 = clamp(o.strength ?? 1, 0, 1)
  const fast = tr ? gaussAt(tr, t, o.smooth ?? 0.2) : null
  let dx = 0
  let dy = 0
  if (fast) {
    const hx = fast.x + fast.w / 2
    const hy = fast.y + fast.h / 2
    dx = (tx - (W / 2 + (hx - W / 2) * s)) * k0
    dy = (ty - (H / 2 + (hy - H / 2) * s)) * k0
  }
  // 余量：线性到 80%，之后 tanh 收住（不会一顿一顿地撞到边）
  const sat = (v: number, m: number): number => {
    if (m <= 0) return 0
    const a = Math.abs(v)
    const knee = m * 0.8
    return a <= knee ? v : Math.sign(v) * (knee + (m - knee) * Math.tanh((a - knee) / (m - knee)))
  }
  dx = sat(dx, ((s - 1) * W) / 2)
  dy = sat(dy, ((s - 1) * H) / 2)
  const focus = fast ? { x: W / 2 + dx + (fast.x + fast.w / 2 - W / 2) * s, y: H / 2 + dy + (fast.y + fast.h / 2 - H / 2) * s } : { x: tx, y: ty }
  const cam: Camera = { s, dx, dy, rot: 0, k: Math.max(1, o.extraZoom ?? 1), cx: clamp(focus.x, 0, W), cy: clamp(focus.y, 0, H), head: fast }
  if (!cameraCovers(cam, W, H)) {
    const dx0 = cam.dx
    const dy0 = cam.dy
    let lo = 0
    let hi = 1
    for (let j = 0; j < 14; j += 1) {
      const m = (lo + hi) / 2
      cam.dx = dx0 * m
      cam.dy = dy0 * m
      if (cameraCovers(cam, W, H)) lo = m
      else hi = m
    }
    cam.dx = dx0 * lo
    cam.dy = dy0 * lo
  }
  return cam
}
/** 把相机套到 ctx 上：先绕头放大 k（外层），再绕画面中心晃动（内层） */
export function applyCamera(c: Ctx, cam: Camera, W: number, H: number): void {
  c.translate(cam.cx, cam.cy)
  c.scale(cam.k, cam.k)
  c.translate(-cam.cx, -cam.cy)
  c.translate(W / 2 + cam.dx, H / 2 + cam.dy)
  c.rotate(cam.rot)
  c.scale(cam.s, cam.s)
  c.translate(-W / 2, -H / 2)
}
/** 画布坐标的点 → 套相机以后的画面坐标（文字、字幕跟着人走用） */
export function camPoint(cam: Camera, W: number, H: number, x: number, y: number): { x: number; y: number } {
  const ux = (x - W / 2) * cam.s
  const uy = (y - H / 2) * cam.s
  const c = Math.cos(cam.rot)
  const sn = Math.sin(cam.rot)
  const bx = W / 2 + cam.dx + ux * c - uy * sn
  const by = H / 2 + cam.dy + ux * sn + uy * c
  return { x: cam.cx + (bx - cam.cx) * cam.k, y: cam.cy + (by - cam.cy) * cam.k }
}
/** 自检：相机套上以后画面四个角都还落在源画面里（不露边） */
export function cameraCovers(cam: Camera, W: number, H: number): boolean {
  const inv = (X: number, Y: number): { x: number; y: number } => {
    const bx = cam.cx + (X - cam.cx) / cam.k
    const by = cam.cy + (Y - cam.cy) / cam.k
    const ux = bx - W / 2 - cam.dx
    const uy = by - H / 2 - cam.dy
    const c = Math.cos(-cam.rot)
    const sn = Math.sin(-cam.rot)
    return { x: W / 2 + (ux * c - uy * sn) / cam.s, y: H / 2 + (ux * sn + uy * c) / cam.s }
  }
  return [inv(0, 0), inv(W, 0), inv(0, H), inv(W, H)].every((p) => p.x >= -0.5 && p.x <= W + 0.5 && p.y >= -0.5 && p.y <= H + 0.5)
}

// ── 主画面跟着关键词入场的小幅缩放 ───────────────────────────────────
export type HostZoomKind = ZoomSpec['kind'] | 'nudge' | 'tilt' | 'doubleTap' | 'slowIn' | 'dolly'
export type HostZoom = { id: string; name: string; kind: HostZoomKind; amt: number; dur: number }
/** 返回额外缩放倍数（≥ 1，小幅：amt 一般 0.03–0.08）和一点竖直推移（占短边） */
export function hostZoomAt(z: HostZoom, lt: number): { k: number; dy: number } {
  if (lt < 0) return { k: 1, dy: 0 }
  const p = c01(lt / Math.max(0.05, z.dur))
  switch (z.kind) {
    case 'nudge': return { k: 1 + z.amt * (p < 0.25 ? E.out(p / 0.25) : 1 - 0.6 * E.inOut((p - 0.25) / 0.75)), dy: 0 }
    case 'tilt': return { k: 1 + z.amt * E.out(p), dy: 0 }
    case 'doubleTap': return { k: 1 + z.amt * (Math.max(0, Math.sin(Math.PI * c01(p * 2))) * 0.6 + (p > 0.5 ? 0.4 * E.out((p - 0.5) * 2) : 0)), dy: 0 }
    case 'slowIn': return { k: 1 + z.amt * E.inOut(p), dy: 0 }
    case 'dolly': return { k: 1 + z.amt * E.out(p), dy: -0.01 * E.out(p) }
    default: {
      const r = zoomAt({ id: z.id, name: z.name, kind: z.kind, amt: z.amt, dur: z.dur }, lt)
      return { k: Math.max(1, r.k), dy: 0 }
    }
  }
}

// ── 文字：人后头顶 / 头两侧 ─────────────────────────────────────────
/** 屏幕坐标的头（已套相机）：脸框；头顶 = 脸框上沿再往上 0.55 倍脸高（头发） */
export type HeadBox = { x: number; y: number; w: number; h: number; top: number; cx: number }
export const headBoxOf = (f: { x: number; y: number; w: number; h: number }): HeadBox => ({ ...f, top: f.y - f.h * 0.32, cx: f.x + f.w / 2 })
export type Placed2 = { behind: boolean; draw: (c: Ctx) => void }
export type BehindKind = 'big' | 'twoLine' | 'arc' | 'outline' | 'spaced' | 'split' | 'kicker' | 'number' | 'band' | 'echo' | 'stackDown' | 'tilted' | 'rule' | 'ghost'
export type SideKind = 'pairBig' | 'symmetric' | 'stack' | 'column' | 'leader' | 'bracket' | 'numberSide' | 'chips' | 'qa' | 'rotated' | 'underline' | 'tagEar'
/**
 * 风格自己画的组件（叙事排版 风格9–17：每种风格一套自己的关键词 / 并列词 / 字幕画法，不走共用的 kind）。
 * 写了 draw 就用 draw，kind 只留着给编号表和旧逻辑（人后 / 头侧、字幕高度）参考。
 */
export type KwDraw = (k: Ctx2, words: string[], p: number, q: number, t: number) => Placed2[]
export type SubDraw = (c: Ctx, o: { W: number; H: number; S: number; pen: Pen; text: string; st: number; x: number; y: number; scale: number; t: number }) => void
export type KwSpec2 = ({ id: string; name: string; at: 'behind'; kind: BehindKind; ent: Ent } | { id: string; name: string; at: 'side'; kind: SideKind; ent: Ent }) & { draw?: KwDraw }
/**
 * b 开头人后头顶、s 开头头两侧；f 开头是「文字流程图」（叙事排版 风格8：主画面上只有文字，流程图也只用字和箭头字符拼，画在人前、避开脸）
 */
/**
 * b 开头人后头顶、s 开头头两侧；f 开头是「文字流程图」（叙事排版 风格8：主画面上只有文字，流程图也只用字和箭头字符拼，画在人前、避开脸）
 */
export type ListKind2 = 'bRow' | 'bStack' | 'bPyramid' | 'bArc' | 'bEquation' | 'bVs' | 'bDots' | 'bGrid' | 'bCloud' | 'bCount' | 'sCol' | 'sSplit' | 'sNumbered' | 'sCheck' | 'sLadder' | 'sBrace' | 'sChips' | 'sVs' | 'sTimeline' | 'sArc'
  | 'fChain' | 'fDown' | 'fBranch' | 'fMerge' | 'fCycle' | 'fCause' | 'fStairs' | 'fIf' | 'fFunnel' | 'fLoop'
  | 'fChain' | 'fDown' | 'fBranch' | 'fMerge' | 'fCycle' | 'fCause' | 'fStairs' | 'fIf' | 'fFunnel' | 'fLoop'
/** zone：编号表里的种类（behind 人后要抠像 / side 头侧 / flow 文字流程图）；不写按 kind 的前缀 */
/** 竖屏横排（锁头风格）：竖着一条条叠的并列词，竖屏胸前 / 头顶那条又宽又矮，叠起来字很小，改成一排（mark：每项前的小记号；sep：项之间的符号，不写 = 并列用「·」、流程用「→」；open / close：整排两头的括号；top：固定放头顶上方） */
export type TallRow = { mode?: 'list' | 'flow'; sep?: string; mark?: string[]; open?: string; close?: string; top?: boolean }
export type ListSpec2 = { id: string; name: string; kind: ListKind2; ent: Ent; draw?: KwDraw; zone?: 'behind' | 'side' | 'flow'; tallRow?: TallRow }
/** fit：大字按「字数 ×（1 + fit）」算宽，并且以头为中心左右都不出画（字距大的风格用；不写 = 原来的算法，29–33 不变） */
/**
 * sideLeft：头两侧的字放哪边。不写 = 哪边宽放哪边（每帧比）；头锁在正中（叙事排版 风格8 起）时两边差不多宽，每帧比会让字在头左右两边来回跳，
 * 所以锁头的风格按这一段的种子定一边，整段不变（2026-12-12 用户：把头左右两边会左右跳的效果取消掉）。
 */
export type Ctx2 = { W: number; H: number; S: number; u: number; head: HeadBox; pen: Pen; seed: number; fit?: number; sideLeft?: boolean }

/** 头顶那一行被头盖住的比例（字高的 25%：被头遮住一点点） */
const OVER = 0.25
/**
 * 人后大字的字号：宽度不超过画面 92%，高度按头的大小；
 * 再按头顶上方的空间收：几行字摞起来（行距 0.95 字高）、最下一行只伸进头顶 25%，最上一行不出画。
 * 头顶太挤时字号最小到短边 8.5%（这时被遮得会多一点）。
 */
const bigSize = (k: Ctx2, s: string, mul = 1, lines = 1): number => {
  const room = Math.max(k.S * 0.085, (k.head.top - k.S * 0.015) / (1 - OVER + 0.95 * (lines - 1)))
  const n = Math.max(1, Array.from(s).length)
  if (k.fit !== undefined) {
    const cxh = clamp(k.head.cx, k.W * 0.2, k.W * 0.8)
    const maxW = Math.min(k.W * 0.92, 2 * Math.min(cxh, k.W - cxh) - k.S * 0.04)
    return Math.min(maxW / (n * (1 + k.fit)), k.head.h * 0.9 * mul, k.S * 0.3, room)
  }
  return Math.min((k.W * 0.92) / n, k.head.h * 0.9 * mul, k.S * 0.3, room)
}
/** 头顶最下一行的中线：下沿伸进头顶 25%；上面还有几行时整体不出画 */
const behindY = (k: Ctx2, size: number, lines = 1): number => Math.max(k.S * 0.015 + size * 0.5 + size * 0.95 * (lines - 1), k.head.top + size * OVER - size * 0.5)

export function placeBehind(k: Ctx2, kind: BehindKind, words0: string[], ent: Ent, p: number, q: number, lt: number): Placed2[] {
  const words = words0.filter(Boolean)
  if (!words.length) return []
  const { pen, head, u } = k
  const out: Placed2[] = []
  const one = (s: string, x: number, y: number, size: number, o: ChipOpt, delay = 0, e: Ent = ent): void => {
    const pp = c01(p * 1.3 - delay)
    out.push({ behind: true, draw: (c) => { const sz = fitSize(c, k, s, x, y, size, o); withEnt(c, e, pp, q, x, y, u, (r) => void pen.chip(c, cut(s, r), x, y, sz, o)) } })
  }
  const cxh = clamp(head.cx, k.W * 0.2, k.W * 0.8)
  const w0 = words[0]!
  /**
   * 头顶几乎没空（横屏近景常见：头发顶到画面上沿）：字压在头顶会被头挡掉大半。
   * 这时把词拆成两半，贴着头发两边排在头顶那一圈的高度，头发只压住靠里的一点字边。
   */
  const roomTop = (head.top - k.S * 0.015) / (1 - OVER)
  // 门槛 0.3 倍脸高（2026-12-10 从 0.42 调下来：竖屏头顶有一截空的时候，大字压在头顶、被头发盖住下沿更好看）
  if (kind !== 'arc' && roomTop < head.h * 0.3) {
    // 头发比脸框宽：两半各往外让 5% 脸宽，头发只压住靠里的字边
    const xl = head.x - head.w * 0.05
    const xr = head.x + head.w * 1.05
    const lRoom = Math.max(1, xl - k.S * 0.03)
    const rRoom = Math.max(1, k.W - k.S * 0.03 - xr)
    const yOf = (sz: number): number => Math.max(k.S * 0.015 + sz * 0.5, head.top + sz * 0.55)
    const spread = (s: string, o: ChipOpt, yy?: number, delay = 0, maxMul = 1): void => {
      const ch = Array.from(s)
      if (ch.length < 2) {
        const lft = lRoom > rRoom
        const sz = Math.min(head.h * 0.75 * maxMul, (lft ? lRoom : rRoom) / 1.1, k.S * 0.22)
        one(s, lft ? xl : xr, yy ?? yOf(sz), sz, { ...o, align: lft ? 'right' : 'left' }, delay, lft ? 'left' : 'right')
        return
      }
      const m = Math.ceil(ch.length / 2)
      const a = ch.slice(0, m).join('')
      const b = ch.slice(m).join('')
      const sz = Math.min(head.h * 0.75 * maxMul, lRoom / (m + 0.1), rRoom / (ch.length - m + 0.1), k.S * 0.22)
      const y = yy ?? yOf(sz)
      one(a, xl, y, sz, { ...o, align: 'right', acc: false }, delay, ent === 'left' || ent === 'right' ? 'left' : ent)
      one(b, xr, y, sz, { ...o, align: 'left' }, delay + 0.1, ent === 'left' || ent === 'right' ? 'right' : ent)
    }
    switch (kind) {
      case 'twoLine': {
        const a = words[0]!, b = words[1] ?? ''
        if (!b) { spread(a, { kind: 'big', acc: true }); break }
        const sa = Math.min(head.h * 0.6, lRoom / (Array.from(a).length + 0.1), k.S * 0.2)
        const sb = Math.min(head.h * 0.6, rRoom / (Array.from(b).length + 0.1), k.S * 0.2)
        one(a, xl, yOf(sa), sa, { kind: 'big', align: 'right' }, 0, 'left')
        one(b, xr, yOf(sb) + sb * 0.35, sb, { kind: 'big', align: 'left', acc: true }, 0.15, 'right')
        break
      }
      case 'stackDown': {
        const L = words.slice(0, 3)
        L.forEach((s, i) => {
          const lft = i % 2 === 0
          const sz = Math.min(head.h * (0.32 + 0.1 * i), (lft ? lRoom : rRoom) / (Array.from(s).length + 0.1), k.S * 0.16)
          // 越往下头越宽（耳朵、头发），每一行再往外让一点
          const out2 = head.w * 0.12 * i
          one(s, lft ? xl - out2 : xr + out2, head.top + head.h * (0.15 + 0.32 * i), sz, { kind: 'big', align: lft ? 'right' : 'left', acc: i === L.length - 1 }, i * 0.14, lft ? 'left' : 'right')
        })
        break
      }
      case 'band': {
        const sz = Math.min(head.h * 0.6, k.S * 0.2)
        const y = yOf(sz)
        const pp = c01(p * 1.3)
        out.push({ behind: true, draw: (c) => { if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; c.fillStyle = pen.accent; c.fillRect(0, y - sz * 0.62, k.W * E.out(pp), sz * 1.24); c.restore() } })
        spread(w0, { kind: 'big', color: pen.paper }, y, 0.15, 0.8)
        break
      }
      case 'kicker': {
        spread(w0, { kind: 'big' })
        // 小标题在头左边、眼睛那一高度：那里头发更宽，再往外让 0.2 倍脸宽（原来贴着脸框，被头发盖掉后面几个字）
        if (words[1]) one(words[1], xl - head.w * 0.2, head.top + head.h * 0.95, k.S * 0.045, { kind: 'tag', align: 'right', acc: true }, 0.25, 'drop')
        break
      }
      case 'echo': {
        // 重影：往下错开两层淡的，再压实的（头顶上面没空，只能往下错）
        const sz = Math.min(head.h * 0.6, k.S * 0.2)
        const y = yOf(sz)
          ;[0.18, 0.4].forEach((a, i) => spread(w0, { kind: 'big', alpha: a }, y + sz * (0.55 - i * 0.27), i * 0.12, 0.85))
        spread(w0, { kind: 'big', acc: true }, y, 0.25, 0.85)
        break
      }
      case 'tilted': spread(w0, { kind: 'big', acc: true, rot: -0.07 }); break
      case 'outline': {
        const ch = Array.from(w0)
        const m = Math.ceil(ch.length / 2)
        const sz = Math.min(head.h * 0.8, lRoom / (Math.max(1, m) + 0.1), rRoom / (Math.max(1, ch.length - m) + 0.1), k.S * 0.24)
        const y = yOf(sz)
        const pp = c01(p * 1.3)
        const parts: Array<[string, number, CanvasTextAlign]> = ch.length < 2 ? [[w0, lRoom > rRoom ? xl : xr, lRoom > rRoom ? 'right' : 'left']] : [[ch.slice(0, m).join(''), xl, 'right'], [ch.slice(m).join(''), xr, 'left']]
        parts.forEach(([s, x, al]) => out.push({ behind: true, draw: (c) => withEnt(c, ent, pp, q, x, y, u, (r) => txt(c, cut(s, r), x, y, sz, { family: pen.head, weight: 900, align: al, color: 'rgba(0,0,0,0)', stroke: pen.accent, sw: sz * 0.035 })) }))
        break
      }
      default: spread(w0, { kind: 'big', acc: true })
    }
    void lt
    return out
  }
  switch (kind) {
    case 'big': { const sz = bigSize(k, w0); one(w0, cxh, behindY(k, sz), sz, { kind: 'big', align: 'center', acc: true }); break }
    case 'twoLine': {
      const a = words[0]!, b = words[1] ?? ''
      const sz = bigSize(k, Array.from(a).length > Array.from(b).length ? a : b, 0.75, b ? 2 : 1)
      const y2 = behindY(k, sz, b ? 2 : 1)
      one(a, cxh, y2 - sz * 0.95, sz, { kind: 'big', align: 'center' })
      if (b) one(b, cxh, y2, sz, { kind: 'big', align: 'center', acc: true }, 0.15)
      break
    }
    case 'arc': {
      const s = words.join(' ')
      const chars = Array.from(s)
      // 圆心在脸中间，半径到头发外面；头顶空间不够时半径收小、字顺着两侧往下排（顶上那几个字被头发压一点）
      const ccy = head.y + head.h * 0.45
      const size = Math.min(k.S * 0.085, (head.h * 3.2) / Math.max(4, chars.length))
      const R = Math.max(head.h * 0.7, Math.min(head.h * 0.95 + size * 0.2, ccy - k.S * 0.015 - size * 0.5))
      const span = Math.min(Math.PI * 1.35, (chars.length * size * 1.08) / R)
      chars.forEach((ch, i) => {
        const ang = -Math.PI / 2 - span / 2 + (span * (i + 0.5)) / chars.length
        const x = cxh + Math.cos(ang) * R
        const y = ccy + Math.sin(ang) * R
        const pp = c01(p * 1.6 - i * 0.03)
        out.push({ behind: true, draw: (c) => withEnt(c, ent, pp, q, x, y, u, () => { c.save(); c.translate(x, y); c.rotate(ang + Math.PI / 2); pen.chip(c, ch, 0, 0, size, { kind: 'big', align: 'center', acc: i % 3 === 0 }); c.restore() }) })
      })
      break
    }
    case 'outline': {
      const sz = bigSize(k, w0, 1.1)
      const y = behindY(k, sz)
      const pp = c01(p * 1.3)
      out.push({ behind: true, draw: (c) => withEnt(c, ent, pp, q, cxh, y, u, (r) => txt(c, cut(w0, r), cxh, y, sz, { family: pen.head, weight: 900, align: 'center', color: 'rgba(0,0,0,0)', stroke: pen.accent, sw: sz * 0.035 })) })
      // 小标挂在描边字右下角（原来压在描边字正中，两层字叠在一起看不清）
      const ow = Array.from(w0).length * sz * 0.5
      one(words[1] ?? w0, Math.min(k.W - k.S * 0.03 - sz * 0.42 * Array.from(words[1] ?? w0).length, cxh + ow - sz * 0.15), y + sz * 0.28, sz * 0.26, { kind: 'tag', align: 'left', acc: true }, 0.25, 'pop')
      break
    }
    case 'spaced': {
      const s = words.join(' ')
      const n = Array.from(s).length
      const size = Math.min(k.S * 0.11, (k.W * 0.9) / Math.max(1, n * 1.6), Math.max(k.S * 0.085, (head.top - k.S * 0.015) / (1 - OVER)))
      const y = behindY(k, size)
      const pp = c01(p * 1.3)
      // 逐字交给笔画（字的颜色、发光、要不要阴影都归风格的笔管），字距随入场拉开
      const chars = Array.from(s)
      const gapOf = (pp: number): number => size * (0.85 + 0.75 * E.out(pp))
      out.push({
        behind: true, draw: (c) => withEnt(c, ent, pp, q, cxh, y, u, (r) => {
          const shown = Array.from(cut(s, r))
          const gap = gapOf(pp)
          const x0 = cxh - (gap * (chars.length - 1)) / 2
          shown.forEach((ch, i) => { if (ch.trim()) pen.chip(c, ch, x0 + i * gap, y, size, { kind: 'big', align: 'center' }) })
        })
      })
      void txt
      break
    }
    case 'split': {
      const ch = Array.from(w0)
      const h1 = ch.slice(0, Math.ceil(ch.length / 2)).join('')
      const h2 = ch.slice(Math.ceil(ch.length / 2)).join('')
      const sz = Math.min(bigSize(k, w0, 1.1), (head.x - k.S * 0.04) / Math.max(1, Array.from(h1).length), (k.W - head.x - head.w - k.S * 0.04) / Math.max(1, Array.from(h2).length)) * 1.15
      // 两半贴着头发两边，头发只压住靠里的字边（原来往里收了 1/4 个脸宽，被头挡掉一大半）
      const y = Math.max(k.S * 0.015 + sz * 0.5, head.top + sz * 0.55)
      one(h1, head.x + head.w * 0.03, y, sz, { kind: 'big', align: 'right' }, 0, 'left')
      one(h2, head.x + head.w * 0.97, y, sz, { kind: 'big', align: 'left', acc: true }, 0.1, 'right')
      break
    }
    case 'kicker': {
      const sz = bigSize(k, w0, 0.9, words[1] ? 1.45 : 1)
      const y = behindY(k, sz, words[1] ? 1.45 : 1)
      one(w0, cxh, y, sz, { kind: 'big', align: 'center' })
      if (words[1]) one(words[1], cxh, y - sz * 0.75, sz * 0.28, { kind: 'tag', align: 'center', acc: true }, 0.2, 'drop')
      break
    }
    case 'number': {
      const num = (w0.match(/[\d.,%$¥]+/) ?? [w0])[0]
      const unit = w0.replace(num, '').trim() || (words[1] ?? '')
      const sz = bigSize(k, num, 1.3)
      const y = behindY(k, sz)
      one(num, cxh, y, sz, { kind: 'big', align: 'center', acc: true }, 0, 'zoom')
      if (unit) one(unit, cxh + sz * 0.32 * Array.from(num).length + sz * 0.1, y + sz * 0.2, sz * 0.3, { kind: 'chip', align: 'left' }, 0.25, 'pop')
      break
    }
    case 'band': {
      const sz = bigSize(k, w0, 0.8)
      const y = behindY(k, sz)
      const pp = c01(p * 1.3)
      out.push({ behind: true, draw: (c) => { if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; c.fillStyle = pen.accent; c.fillRect(0, y - sz * 0.62, k.W * E.out(pp), sz * 1.24); c.restore() } })
      one(w0, cxh, y, sz, { kind: 'big', align: 'center', color: pen.paper }, 0.15, 'fade')
      break
    }
    case 'echo': {
      const sz = bigSize(k, w0, 0.85, 1.6)
      const y = behindY(k, sz, 1.6)
        ;[0.18, 0.4].forEach((a, i) => { const pp = c01(p * 1.4 - i * 0.12); out.push({ behind: true, draw: (c) => withEnt(c, ent, pp, q, cxh, y, u, (r) => { c.save(); c.globalAlpha *= a; pen.chip(c, cut(w0, r), cxh, y - sz * (0.55 - i * 0.27), sz, { kind: 'big', align: 'center' }); c.restore() }) }) })
      one(w0, cxh, y, sz, { kind: 'big', align: 'center', acc: true }, 0.25)
      break
    }
    case 'stackDown': {
      // 从下往上摞：最下一行最大、伸进头顶一点；上面的行依次小一号
      const L = words.slice(0, 3)
      const n = L.length
      const mul = (i: number): number => 0.6 + 0.2 * i
      let sum = 0
      for (let i = 0; i < n; i += 1) sum += mul(i) * 1.05
      // 顶边留 S·3.5%：字形比字号的一半高，原来留 1.5% 时头顶很低的画面最上一行贴到画面顶边
      const TOP = k.S * 0.035
      const fitH = (head.top - TOP) / Math.max(0.3, sum - OVER * mul(n - 1))
      const fitW = Math.min(...L.map((s, i) => (k.W * 0.92) / Math.max(1, Array.from(s).length) / mul(i)))
      const base = Math.max((k.S * 0.05) / mul(0), Math.min(fitH, fitW, (head.h * 0.9) / mul(n - 1)))
      let y = Math.max(TOP + sum * base - base * mul(n - 1) * 0.5, head.top + base * mul(n - 1) * (OVER - 0.5))
      for (let i = n - 1; i >= 0; i -= 1) {
        const sz = base * (0.6 + 0.2 * i)
        one(L[i]!, cxh, y, sz, { kind: 'big', align: 'center', acc: i === n - 1 }, i * 0.14)
        if (i > 0) y -= sz * 0.5 + base * (0.6 + 0.2 * (i - 1)) * 0.55
      }
      break
    }
    case 'tilted': {
      const sz = bigSize(k, w0, 0.9)
      one(w0, cxh, behindY(k, sz), sz, { kind: 'big', align: 'center', acc: true, rot: -0.09 }, 0, 'swing')
      break
    }
    case 'rule': {
      // 大字 + 字下面一条细线（线从中间往两边拉开；只是一根线，不是底纹）
      const sz = bigSize(k, w0, 0.9)
      const y = behindY(k, sz)
      one(w0, cxh, y, sz, { kind: 'big', align: 'center' })
      const pp = c01(p * 1.3 - 0.2)
      out.push({ behind: true, draw: (c) => { if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; const w = Array.from(w0).length * sz * 0.55 * E.out(pp); pen.line(c, [[cxh - w, y - sz * 0.62], [cxh + w, y - sz * 0.62]], u, { w: 2 }); c.restore() } })
      if (words[1]) one(words[1], cxh, y - sz * 0.62 - k.S * 0.03, sz * 0.22, { kind: 'plain', align: 'center', acc: true }, 0.3, 'fade')
      break
    }
    case 'ghost': {
      // 一层很淡的放大字垫在后面，上面压一层清楚的同一个词
      const sz = bigSize(k, w0, 0.85)
      const y = behindY(k, sz)
      one(w0, cxh, y - sz * 0.08, sz * 1.25, { kind: 'big', align: 'center', alpha: 0.16 }, 0, 'fade')
      one(w0, cxh, y, sz * 0.8, { kind: 'big', align: 'center', acc: true }, 0.2)
      break
    }
  }
  void lt
  return out
}
/**
 * 字号按真画出来的宽度收：先在空裁剪区里试画一次（不出像素）量占位框，伸出画面左右边（留 S·3%）就按比例缩小。
 * 估字号时按「一个字一个字号宽」算，字距拉开的字体、头两侧剩下很窄时（竖屏）会伸出去；没伸出去时字号不变。
 */
export function fitSize(c: Ctx, k: Ctx2, s: string, x: number, y: number, size: number, o: ChipOpt): number {
  if (o.rot || !s) return size
  c.save()
  c.beginPath()
  c.rect(0, 0, 0, 0)
  c.clip()
  const b = k.pen.chip(c, s, x, y, size, o)
  c.restore()
  const m = k.S * 0.03
  const lo = m
  const hi = k.W - m
  if (!(b.w > 0) || (b.x >= lo - 0.5 && b.x + b.w <= hi + 0.5)) return size
  const a = o.align ?? 'center'
  const room = a === 'right' ? x - lo : a === 'left' ? hi - x : 2 * Math.min(x - lo, hi - x)
  return size * clamp(room / b.w, 0.2, 1)
}
/** 头两侧可用的宽度和位置：左边 [S·4%, 脸框左 − 余量]，右边 [脸框右 + 余量, W − S·4%] */
const sides = (k: Ctx2): { lx: number; rx: number; lw: number; rw: number } => {
  const gap = k.head.w * 0.28
  const lx = k.head.x - gap
  const rx = k.head.x + k.head.w + gap
  return { lx, rx, lw: Math.max(0, lx - k.S * 0.04), rw: Math.max(0, k.W - k.S * 0.04 - rx) }
}
const sideSize = (room: number, s: string, max: number): number => Math.max(max * 0.3, Math.min(max, room / (Array.from(s).length + 1.2)))
export function placeSide(k: Ctx2, kind: SideKind, words0: string[], ent: Ent, p: number, q: number, lt: number): Placed2[] {
  const words = words0.filter(Boolean)
  if (!words.length) return []
  const { pen, head, u } = k
  const sd = sides(k)
  const out: Placed2[] = []
  const left = k.sideLeft ?? sd.lw > sd.rw
  const one = (s: string, x: number, y: number, size: number, o: ChipOpt, delay = 0, e: Ent = ent): void => {
    const pp = c01(p * 1.3 - delay)
    out.push({ behind: false, draw: (c) => { const sz = fitSize(c, k, s, x, y, size, o); withEnt(c, e, pp, q, x, y, u, (r) => void pen.chip(c, cut(s, r), x, y, sz, o)) } })
  }
  const cy0 = head.y + head.h * 0.45
  const maxS = k.S * 0.075
  const w0 = words[0]!
  const w1 = words[1] ?? ''
  const at = (lft: boolean): number => (lft ? sd.lx : sd.rx)
  const room = (lft: boolean): number => (lft ? sd.lw : sd.rw)
  const al = (lft: boolean): 'left' | 'right' => (lft ? 'right' : 'left')
  switch (kind) {
    case 'pairBig': {
      one(w0, at(true), cy0, sideSize(sd.lw, w0, maxS * 1.3), { kind: 'big', align: 'right', acc: true })
      if (w1) one(w1, at(false), cy0 + maxS * 0.2, sideSize(sd.rw, w1, maxS * 0.7), { kind: 'chip', align: 'left' }, 0.15)
      break
    }
    case 'symmetric': {
      const a = w1 ? w0 : Array.from(w0).slice(0, Math.ceil(Array.from(w0).length / 2)).join('')
      const b = w1 || Array.from(w0).slice(Math.ceil(Array.from(w0).length / 2)).join('')
      const sz = Math.min(sideSize(sd.lw, a, maxS), sideSize(sd.rw, b, maxS))
      one(a, at(true), cy0, sz, { kind: 'chip', align: 'right' }, 0, 'left')
      one(b, at(false), cy0, sz, { kind: 'chip', align: 'left', acc: true }, 0.1, 'right')
      break
    }
    case 'stack': {
      const L = words.slice(0, 3)
      const sz = Math.min(...L.map((s) => sideSize(room(left), s, maxS)))
      L.forEach((s, i) => one(s, at(left), cy0 + (i - (L.length - 1) / 2) * sz * 1.45, sz, { kind: 'chip', align: al(left), acc: i === 0 }, i * 0.12))
      break
    }
    case 'column': {
      const chars = Array.from(w0).slice(0, 7)
      const sz = Math.min(maxS * 1.1, (head.h * 1.8) / Math.max(1, chars.length))
      const x = left ? at(true) - sz * 0.6 : at(false) + sz * 0.6
      chars.forEach((ch, i) => one(ch, x, head.y - head.h * 0.2 + (i + 0.5) * sz * 1.05, sz, { kind: 'big', align: 'center', acc: i === 0 }, i * 0.05, 'drop'))
      break
    }
    case 'leader': {
      const sz = sideSize(room(left), w0, maxS)
      const x = left ? at(true) - sz : at(false) + sz
      const y = head.y - head.h * 0.15
      const pp = c01(p * 1.3)
      out.push({ behind: false, draw: (c) => { if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; const ex = left ? head.x + head.w * 0.1 : head.x + head.w * 0.9; pen.line(c, [[x + (left ? sz * 0.5 : -sz * 0.5), y + sz * 0.7], [lerp(x, ex, E.out(pp)), lerp(y + sz * 0.7, head.y + head.h * 0.35, E.out(pp))]], u, { arrow: pp > 0.9 }); c.restore() } })
      one(w0, x, y, sz, { kind: 'tag', align: 'center', acc: true }, 0.15)
      break
    }
    case 'bracket': {
      const L = words.slice(0, 3)
      const sz = Math.min(...L.map((s) => sideSize(room(left) * 0.85, s, maxS * 0.85)))
      const bx = left ? at(true) : at(false)
      const y0 = cy0 - L.length * sz * 0.75
      const y1 = cy0 + L.length * sz * 0.75
      const pp = c01(p * 1.4)
      out.push({ behind: false, draw: (c) => { if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; const d = left ? -1 : 1; pen.line(c, [[bx + d * 12 * u, y0], [bx, y0], [bx, lerp(cy0, y1, E.out(pp))], [bx + d * 12 * u, lerp(cy0, y1, E.out(pp))]], u, { w: 4 }); c.restore() } })
      L.forEach((s, i) => one(s, bx + (left ? -sz * 0.6 : sz * 0.6), y0 + (i + 0.5) * ((y1 - y0) / L.length), sz, { kind: 'plain', align: al(left), acc: i === 0 }, i * 0.12))
      break
    }
    case 'numberSide': {
      const num = (w0.match(/[\d.,%$¥]+/) ?? [w0])[0]
      const sz = sideSize(room(left), num, maxS * 2)
      one(num, at(left), cy0, sz, { kind: 'big', align: al(left), acc: true }, 0, 'zoom')
      one(w1 || w0.replace(num, '') || '', at(left), cy0 + sz * 0.75, sz * 0.32, { kind: 'chip', align: al(left) }, 0.2)
      break
    }
    case 'chips': {
      const L = words.slice(0, 4)
      L.forEach((s, i) => { const lft = i % 2 === 0; one(s, at(lft), cy0 + (Math.floor(i / 2) - 0.5) * maxS * 1.6, sideSize(room(lft), s, maxS * 0.8), { kind: 'chip', align: al(lft), acc: i === 0 }, i * 0.1, lft ? 'left' : 'right') })
      break
    }
    case 'qa': {
      one(w0.endsWith('？') || w0.endsWith('?') ? w0 : w0 + '？', at(true), cy0 - maxS * 0.4, sideSize(sd.lw, w0 + '？', maxS * 0.85), { kind: 'note', align: 'right' }, 0, 'pop')
      if (w1) one(w1, at(false), cy0 + maxS * 0.5, sideSize(sd.rw, w1, maxS * 0.85), { kind: 'hi', align: 'left' }, 0.35, 'pop')
      break
    }
    case 'rotated': {
      const sz = Math.min(maxS * 1.2, (head.h * 2) / Math.max(1, Array.from(w0).length))
      const x = left ? at(true) - sz * 0.7 : at(false) + sz * 0.7
      one(w0, x, cy0, sz, { kind: 'big', align: 'center', acc: true, rot: left ? -Math.PI / 2 : Math.PI / 2 }, 0, 'fade')
      break
    }
    case 'underline': {
      const sz = sideSize(room(left), w0, maxS)
      const x = at(left)
      const pp = c01(p * 1.3)
      one(w0, x, cy0, sz, { kind: 'plain', align: al(left), weight: 900 })
      out.push({ behind: false, draw: (c) => { if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; const w = tw(c, plainOf(w0), sz, { family: pen.family, weight: 900 }); c.fillStyle = pen.accent; const x0 = left ? x - w : x; c.fillRect(x0, cy0 + sz * 0.6, w * E.out(c01(pp * 1.3 - 0.2)), sz * 0.12); c.restore() } })
      break
    }
    case 'tagEar': {
      const sz = sideSize(room(left), w0, maxS * 0.75)
      one(w0, at(left), head.y + head.h * 0.3, sz, { kind: 'tag', align: al(left), acc: true }, 0, left ? 'left' : 'right')
      if (w1) one(w1, at(left), head.y + head.h * 0.3 + sz * 1.4, sz * 0.7, { kind: 'plain', align: al(left) }, 0.2)
      break
    }
  }
  void lt
  return out
}
type OneFn = (s: string, x: number, y: number, size: number, o: ChipOpt, i: number, behind: boolean, e?: Ent) => void
const chars = (s: string): number => Array.from(s).length
/**
 * 文字流程图（f 开头，叙事排版 风格8）：节点是字，连线是箭头字符（→ ↓ ↗ ↘ ↻ ↩），不画框、不画线；
 * 全部画在人前：头顶那条（头顶到画面上沿）或头旁边空的那一侧（脸框外到画面边，留 S·4%），字号按那块地方的宽高和字数定，伸出画面时 fitSize 再收。
 * 入场按读的顺序一个个出（i 是第几个，箭头算半个）。
 */
function placeFlow(k: Ctx2, kind: ListKind2, items: string[], one: OneFn, _p: number, _q: number): void {
  const { head, S, W } = k
  const n = items.length
  const m = S * 0.04
  const sd = sides(k)
  const lft = k.sideLeft ?? sd.lw > sd.rw
  const area = { x0: lft ? m : sd.rx, x1: lft ? sd.lx : W - m }
  const aw = Math.max(S * 0.12, area.x1 - area.x0)
  const ax = (area.x0 + area.x1) / 2
  const cy0 = head.y + head.h * 0.45
  const topY0 = S * 0.05
  const topY1 = Math.max(topY0 + S * 0.08, head.top - S * 0.015)
  const topH = topY1 - topY0
  const rowMid = topY0 + topH * 0.55
  const cxh = clamp(head.cx, W * 0.3, W * 0.7)
  const maxC = Math.max(1, ...items.map(chars))
  const node = (acc: boolean): ChipOpt => ({ kind: 'big', align: 'center', acc })
  const arrow: ChipOpt = { kind: 'plain', align: 'center', acc: true }
  /** 一行（字 + 箭头字符）横排居中在 cx：每个字按 1 个字号宽、箭头按 1.6 个 */
  const row = (parts: string[], cx: number, y: number, sz: number, i0 = 0, accLast = true): void => {
    const wOf = (s: string): number => (s.length === 1 && /[→↓↗↘⟶↻↩]/.test(s) ? 1.6 : chars(s) + 0.5) * sz
    const total = parts.reduce((a, s) => a + wOf(s), 0)
    let x = cx - total / 2
    parts.forEach((s, j) => {
      const w = wOf(s)
      const isArrow = w === 1.6 * sz
      one(s, x + w / 2, y, isArrow ? sz * 0.9 : sz, isArrow ? arrow : node(accLast && j === parts.length - 1), i0 + j / 2, false)
      x += w
    })
  }
  const rowChars = (parts: string[]): number => parts.reduce((a, s) => a + (s.length === 1 && /[→↓↗↘⟶↻↩]/.test(s) ? 1.6 : chars(s) + 0.5), 0)
  switch (kind) {
    case 'fChain': {
      // 头顶一行：A → B → C
      const parts = items.slice(0, 5).flatMap((s, i) => (i ? ['→', s] : [s]))
      const sz = Math.min(S * 0.07, (W * 0.88) / rowChars(parts), topH * 0.6)
      row(parts, cxh, rowMid, sz)
      break
    }
    case 'fCause': {
      // 头顶：因 ⟶ 果，箭头上面一行小字（第三项，没有就写「所以」）
      const a = items[0]!
      const b = items[1] ?? ''
      const cap = items[2] ?? '所以'
      const parts = b ? [a, '⟶', b] : [a]
      const sz = Math.min(S * 0.075, (W * 0.84) / rowChars(parts), topH * 0.55)
      const y = topY0 + topH * 0.62
      row(parts, cxh, y, sz)
      if (b) one(cap, cxh + ((chars(a) + 0.5) - (chars(b) + 0.5)) * sz * 0.5, y - sz * 0.95, sz * 0.36, { kind: 'plain', align: 'center' }, 0.5, false)
      break
    }
    case 'fFunnel': {
      // 头顶漏斗：上面一排小词 → ↓ → 下面一个大词（最后一项）
      const top = items.slice(0, Math.max(1, n - 1))
      const last = n > 1 ? items[n - 1]! : items[0]!
      const sz1 = Math.min(topH * 0.2, (W * 0.8) / Math.max(1, top.reduce((a, s) => a + chars(s) + 1.2, 0)))
      const sz3 = Math.min(topH * 0.36, (W * 0.6) / Math.max(1, chars(last)))
      const y1 = topY0 + topH * 0.16
      const y2 = topY0 + topH * 0.45
      const y3 = topY0 + topH * 0.8
      let x = cxh - top.reduce((a, s) => a + (chars(s) + 1.2) * sz1, 0) / 2
      top.forEach((s, i) => { const w = (chars(s) + 1.2) * sz1; one(s, x + w / 2, y1, sz1, { kind: 'chip', align: 'center' }, i * 0.5, false); x += w })
      one('↓', cxh, y2, sz1 * 1.1, arrow, top.length * 0.5, false)
      one(last, cxh, y3, sz3, node(true), top.length * 0.5 + 0.5, false)
      break
    }
    case 'fCycle': {
      // 绕头半圈：从头左边经过头顶到右边，字之间是顺着圆走的箭头，最后一个后面一个 ↻（回到第一个）
      const L = items.slice(0, 5)
      const nn = L.length
      const R = head.w * 1.3
      const cyH = head.y + head.h * 0.5
      const sz = Math.min(S * 0.048, (R * 1.1) / Math.max(1, maxC))
      const at = (a: number): [number, number] => [head.cx + Math.cos(a) * R * 1.3, Math.max(topY0 + sz * 0.6, cyH + Math.sin(a) * R * 1.12)]
      const angOf = (i: number): number => Math.PI + (nn === 1 ? 0.5 : i / (nn - 1)) * Math.PI
      L.forEach((s, i) => {
        const [x, y] = at(angOf(i))
        one(s, x, y, sz, node(i === nn - 1), i, false)
        if (i < nn - 1) { const a = (angOf(i) + angOf(i + 1)) / 2; const [ax2, ay2] = at(a); one('→', ax2, ay2, sz * 0.7, { ...arrow, rot: a + Math.PI / 2 }, i + 0.5, false) }
      })
      const [rx, ry] = at(Math.PI * 2 + 0.55)
      one('↻', rx, ry, sz * 0.95, arrow, nn, false)
      break
    }
    case 'fDown':
    case 'fLoop': {
      // 头旁边一列：A ↓ B ↓ C（fLoop 最后多一行「↩ 回到 A」）
      const L = items.slice(0, 4)
      const rows = L.length * 2 - 1 + (kind === 'fLoop' ? 1 : 0)
      const sz = Math.min(S * 0.055, aw / (maxC + 0.8), (head.h * 2.3) / Math.max(1, rows * 1.15))
      let y = cy0 - ((rows - 1) * sz * 1.15) / 2
      L.forEach((s, i) => {
        one(s, ax, y, sz, node(kind === 'fDown' && i === L.length - 1), i, false)
        y += sz * 1.15
        if (i < L.length - 1) { one('↓', ax, y, sz * 0.75, arrow, i + 0.5, false); y += sz * 1.15 }
      })
      if (kind === 'fLoop') one(`↩ 回到「${L[0]}」`, ax, y + sz * 0.1, sz * 0.5, { kind: 'plain', align: 'center', acc: true }, L.length, false)
      break
    }
    case 'fBranch':
    case 'fMerge': {
      // 头旁边：一分二（A ↗ B / ↘ C）或二合一（B ↘ / C ↗ A）
      const one1 = kind === 'fBranch' ? items[0]! : items[n - 1]!
      const two = kind === 'fBranch' ? items.slice(1, 3) : items.slice(0, Math.min(2, n - 1))
      const c2 = Math.max(1, ...two.map(chars))
      const sz = Math.min(S * 0.055, aw / (chars(one1) + c2 + 3.2), head.h * 0.42)
      const wa = (chars(one1) + 0.5) * sz
      const wb = (c2 + 0.5) * sz
      const total = wa + 1.6 * sz + wb
      const x0 = ax - total / 2
      const [xl, xm, xr] = [x0 + (kind === 'fBranch' ? wa : wb) / 2, x0 + (kind === 'fBranch' ? wa : wb) + 0.8 * sz, x0 + (kind === 'fBranch' ? wa : wb) + 1.6 * sz + (kind === 'fBranch' ? wb : wa) / 2]
      const dy = sz * 1.15
      if (kind === 'fBranch') {
        one(one1, xl, cy0, sz, node(false), 0, false)
        two.forEach((s, i) => { const sg = i ? 1 : -1; one(i ? '↘' : '↗', xm, cy0 + sg * dy * 0.5, sz * 0.95, arrow, 0.5 + i, false); one(s, xr, cy0 + sg * dy, sz, node(i === 0), 1 + i, false) })
      } else {
        two.forEach((s, i) => { const sg = i ? 1 : -1; one(s, xl, cy0 + sg * dy, sz, node(false), i, false); one(i ? '↗' : '↘', xm, cy0 + sg * dy * 0.5, sz * 0.95, arrow, i + 0.5, false) })
        one(one1, xr, cy0, sz, node(true), two.length, false)
      }
      break
    }
    case 'fStairs': {
      // 头旁边阶梯：01 A / 02 B / 03 C 一级级往上（往外）走，台阶之间一个 ↗
      const L = items.slice(0, 4)
      const nn = L.length
      const colW = aw / nn
      const sz = Math.min(S * 0.05, colW / (maxC + 0.4), (head.h * 1.9) / Math.max(1, nn * 1.5))
      const step = sz * 1.55
      L.forEach((s, i) => {
        const j = lft ? nn - 1 - i : i
        const x = area.x0 + colW * (j + 0.5)
        const y = cy0 + ((nn - 1) / 2 - i) * step
        one(String(i + 1).padStart(2, '0'), x, y - sz * 0.95, sz * 0.38, { kind: 'plain', align: 'center', acc: true }, i, false)
        one(s, x, y, sz, node(i === nn - 1), i + 0.2, false)
      })
      break
    }
    case 'fIf': {
      // 头旁边判断：A？ / 是 → B / 否 → C
      const cond = items[0]!.replace(/[？?]$/, '') + '？'
      const yes = items[1] ?? ''
      const no = items[2] ?? ''
      const sz = Math.min(S * 0.055, aw / (Math.max(chars(cond), chars(yes) + 3, chars(no) + 3) + 0.6), head.h * 0.42)
      const al: 'left' | 'right' = lft ? 'right' : 'left'
      const x = lft ? area.x1 : area.x0
      one(cond, x, cy0 - sz * 1.2, sz, { kind: 'big', align: al }, 0, false)
      if (yes) one(`是 → ${yes}`, x, cy0 + sz * 0.15, sz * 0.82, { kind: 'plain', align: al, acc: true }, 1, false)
      if (no) one(`否 → ${no}`, x, cy0 + sz * 1.35, sz * 0.82, { kind: 'plain', align: al }, 2, false)
      break
    }
  }
}
/** 并列词：只在人后头顶（b 开头）或头两侧（s 开头）；f 开头是文字流程图（placeFlow） */
export function placeList2(k: Ctx2, kind: ListKind2, items0: string[], ent: Ent, p: number, q: number, lt: number): Placed2[] {
  const items = items0.filter(Boolean).slice(0, 6)
  if (!items.length) return []
  const { pen, head, u } = k
  const n = items.length
  const out: Placed2[] = []
  const st = 0.13
  const one = (s: string, x: number, y: number, size: number, o: ChipOpt, i: number, behind: boolean, e: Ent = ent): void => {
    const pp = c01(p * (1 + n * st) - i * st)
    out.push({ behind, draw: (c) => { const sz = fitSize(c, k, s, x, y, size, o); withEnt(c, e, pp, q, x, y, u, (r) => void pen.chip(c, cut(s, r), x, y, sz, o)) } })
  }
  const sd = sides(k)
  const cxh = clamp(head.cx, k.W * 0.2, k.W * 0.8)
  const rowY = Math.max(k.S * 0.08, head.top + head.h * 0.05)
  const maxChars = Math.max(...items.map((s) => Array.from(s).length), 1)
  const rowSz = Math.min(k.S * 0.075, (k.W * 0.88) / Math.max(1, n * (maxChars + 1)))
  const colSz = (lft: boolean): number => Math.min(k.S * 0.06, (lft ? sd.lw : sd.rw) / (maxChars + 1.3), (head.h * 2.1) / Math.max(1, n * 1.5))
  const left = k.sideLeft ?? sd.lw > sd.rw
  const sideX = (lft: boolean): number => (lft ? sd.lx : sd.rx)
  const al = (lft: boolean): 'left' | 'right' => (lft ? 'right' : 'left')
  const cy0 = head.y + head.h * 0.45
  switch (kind) {
    case 'bRow': items.forEach((s, i) => one(s, k.W * ((i + 0.5) / n) * 0.88 + k.W * 0.06, rowY, rowSz, { kind: 'big', align: 'center', acc: i === n - 1 }, i, true)); break
    case 'bStack': items.slice(0, 3).forEach((s, i) => one(s, cxh, Math.max(k.S * 0.06, head.top - head.h * 0.75) + i * rowSz * 1.6, rowSz * 1.3, { kind: 'big', align: 'center', acc: i === 0 }, i, true)); break
    case 'bPyramid': {
      const rows: string[][] = []
      let j = 0
      for (let r = 1; j < n; r += 1) { rows.push(items.slice(j, j + r)); j += r }
      let idx = 0
      rows.forEach((row, ri) => row.forEach((s, ci) => { one(s, cxh + (ci - (row.length - 1) / 2) * k.W * 0.22, Math.max(k.S * 0.05, head.top - head.h * 0.6) + ri * rowSz * 1.5, rowSz, { kind: 'big', align: 'center', acc: ri === 0 }, idx, true); idx += 1 }))
      break
    }
    case 'bArc': items.forEach((s, i) => { const ang = -Math.PI / 2 + (i - (n - 1) / 2) * 0.42; one(s, cxh + Math.cos(ang) * head.w * 1.5, head.top + head.h * 0.85 + Math.sin(ang) * head.w * 1.5, rowSz * 0.9, { kind: 'chip', align: 'center', acc: i === 0, rot: ang + Math.PI / 2 }, i, true) }); break
    case 'bEquation': {
      const parts: string[] = []
      items.forEach((s, i) => { parts.push(s); if (i < n - 2) parts.push('+'); else if (i === n - 2) parts.push('=') })
      const m = parts.length
      parts.forEach((s, i) => one(s, k.W * (0.06 + (0.88 * (i + 0.5)) / m), rowY, s === '+' || s === '=' ? rowSz : Math.min(rowSz * 1.2, (k.W * 0.88) / m / Math.max(1, Array.from(s).length)), { kind: s === '+' || s === '=' ? 'plain' : 'big', align: 'center', acc: i === m - 1 }, i, true))
      break
    }
    case 'bVs': {
      one(items[0]!, k.W * 0.25, rowY, rowSz * 1.3, { kind: 'big', align: 'center' }, 0, true)
      one('VS', cxh, rowY - rowSz * 0.6, rowSz * 0.9, { kind: 'tag', align: 'center', acc: true }, 1, true, 'stamp')
      one(items[1] ?? '', k.W * 0.75, rowY, rowSz * 1.3, { kind: 'big', align: 'center', acc: true }, 2, true)
      break
    }
    case 'bDots': {
      const y = rowY
      out.push({ behind: true, draw: (c) => { if (p <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; pen.line(c, [[k.W * 0.08, y + rowSz], [k.W * (0.08 + 0.84 * E.out(p)), y + rowSz]], u, { w: 3 }); c.restore() } })
      items.forEach((s, i) => one(s, k.W * (0.12 + (0.76 * i) / Math.max(1, n - 1)), y, rowSz * 0.85, { kind: 'chip', align: 'center', acc: i === n - 1 }, i, true))
      break
    }
    case 'bGrid': items.slice(0, 4).forEach((s, i) => one(s, cxh + ((i % 2) - 0.5) * k.W * 0.36, Math.max(k.S * 0.06, head.top - head.h * 0.55) + Math.floor(i / 2) * rowSz * 1.7, rowSz, { kind: 'big', align: 'center', acc: i === 0 }, i, true)); break
    case 'bCloud': items.forEach((s, i) => one(s, k.W * (0.12 + 0.76 * hash(k.seed + i * 7)), Math.max(k.S * 0.05, head.top - head.h * 0.9) + head.h * 0.85 * hash(k.seed + i * 13), rowSz * (0.75 + 0.5 * hash(i + 3)), { kind: 'big', align: 'center', acc: i === 0, rot: (hash(i + 9) - 0.5) * 0.25 }, i, true)); break
    case 'bCount': items.forEach((s, i) => one(`${i + 1} ${s}`, k.W * ((i + 0.5) / n) * 0.88 + k.W * 0.06, rowY, rowSz * 0.9, { kind: 'chip', align: 'center', acc: i === 0 }, i, true, 'drop')); break
    case 'sCol': items.forEach((s, i) => one(s, sideX(left), cy0 + (i - (n - 1) / 2) * colSz(left) * 1.5, colSz(left), { kind: 'chip', align: al(left), acc: i === 0 }, i, false)); break
    case 'sSplit': items.forEach((s, i) => { const lft = i % 2 === 0; const row = Math.floor(i / 2); one(s, sideX(lft), cy0 + (row - (Math.ceil(n / 2) - 1) / 2) * colSz(lft) * 1.7, colSz(lft), { kind: 'chip', align: al(lft), acc: i === 0 }, i, false, lft ? 'left' : 'right') }); break
    case 'sNumbered': items.forEach((s, i) => one(`${i + 1}. ${s}`, sideX(left), cy0 + (i - (n - 1) / 2) * colSz(left) * 1.45, colSz(left), { kind: 'plain', align: al(left), acc: i === 0 }, i, false)); break
    case 'sCheck': items.forEach((s, i) => { const y = cy0 + (i - (n - 1) / 2) * colSz(left) * 1.6; const pp = c01(p * (1 + n * st) - i * st - 0.3); one(s, sideX(left) + (left ? 0 : colSz(left) * 1.2), y, colSz(left), { kind: 'plain', align: al(left) }, i, false); out.push({ behind: false, draw: (c) => { if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; pen.icon(c, 'check', left ? sideX(left) + colSz(left) * 0.7 : sideX(left) + colSz(left) * 0.5, y, colSz(left) * E.back(pp), u, pen.accent); c.restore() } }) }); break
    case 'sLadder': items.forEach((s, i) => one(s, sideX(left) + (left ? -1 : 1) * (i % 2) * colSz(left) * 1.5, cy0 + (i - (n - 1) / 2) * colSz(left) * 1.4, colSz(left) * 0.92, { kind: 'chip', align: al(left), acc: i === 0 }, i, false)); break
    case 'sBrace': {
      const sz = colSz(left)
      const bx = sideX(left)
      const y0 = cy0 - n * sz * 0.75
      const y1 = cy0 + n * sz * 0.75
      out.push({ behind: false, draw: (c) => { if (p <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; const d = left ? 1 : -1; const ym = (y0 + y1) / 2; pen.line(c, [[bx + d * 14 * u, y0], [bx, y0 + 14 * u], [bx, ym - 10 * u], [bx - d * 12 * u, ym], [bx, ym + 10 * u], [bx, y1 - 14 * u], [bx + d * 14 * u, y1]].map(([x, y]) => [x, lerp(ym, y, E.out(p))] as [number, number]), u, { w: 4 }); c.restore() } })
      items.forEach((s, i) => one(s, bx + (left ? -sz * 0.7 : sz * 0.7), y0 + (i + 0.5) * ((y1 - y0) / n), sz, { kind: 'plain', align: al(left), acc: i === 0 }, i, false))
      break
    }
    case 'sChips': items.forEach((s, i) => one(s, sideX(left) + (left ? -1 : 1) * hash(i + k.seed) * colSz(left), cy0 + (i - (n - 1) / 2) * colSz(left) * 1.55, colSz(left) * 0.9, { kind: i % 2 ? 'note' : 'chip', align: al(left), acc: i === 0, rot: (hash(i) - 0.5) * 0.08 }, i, false, 'pop')); break
    case 'sVs': {
      one(items[0]!, sideX(true), cy0, colSz(true) * 1.25, { kind: 'big', align: 'right' }, 0, false, 'left')
      one(items[1] ?? '', sideX(false), cy0, colSz(false) * 1.25, { kind: 'big', align: 'left', acc: true }, 1, false, 'right')
      one('VS', head.cx, head.y + head.h * 1.25, k.S * 0.04, { kind: 'tag', align: 'center', acc: true }, 2, false, 'stamp')
      break
    }
    case 'sTimeline': {
      const sz = colSz(left)
      const x = sideX(left) + (left ? -sz * 0.4 : sz * 0.4)
      const y0 = cy0 - (n - 1) * sz * 0.8
      out.push({ behind: false, draw: (c) => { if (p <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; pen.line(c, [[x, y0 - sz * 0.5], [x, lerp(y0 - sz * 0.5, y0 + (n - 1) * sz * 1.6 + sz * 0.5, E.out(p))]], u, { w: 3 }); c.restore() } })
      items.forEach((s, i) => { const y = y0 + i * sz * 1.6; one('●', x, y, sz * 0.5, { kind: 'plain', align: 'center', acc: true }, i, false); one(s, x + (left ? -sz * 0.6 : sz * 0.6), y, sz, { kind: 'plain', align: al(left) }, i, false) })
      break
    }
    case 'sArc': items.forEach((s, i) => { const lft = left; const ang = (i - (n - 1) / 2) * 0.38; const R = head.w * 1.25; const x = head.cx + (lft ? -1 : 1) * Math.cos(ang) * R; const y = cy0 + Math.sin(ang) * R * 1.1; one(s, x, y, colSz(lft) * 0.9, { kind: 'chip', align: al(lft), acc: i === 0 }, i, false) }); break
    default: placeFlow(k, kind, items, one, p, q)
  }
  void lt
  return out
}

// ── 字幕：胸前 ───────────────────────────────────────────────────────
export type ChestKind = 'plain' | 'keyBig' | 'keyBigSmallAbove' | 'keyBigSmallBelow' | 'keySandwich' | 'twoStagger' | 'karaoke' | 'wordPop' | 'type' | 'chips' | 'keyBar' | 'keyUnderline' | 'keyBlock' | 'keyOutline' | 'stackLeft' | 'boxed' | 'slideUp' | 'bounce' | 'fadeWords' | 'keyTilt' | 'keyNumber' | 'dimHalf' | 'centerKey' | 'quoteMarks' | 'keySpaced' | 'keyDot' | 'keyGlow' | 'thinRule'
export type ChestSpec = { id: string; name: string; kind: ChestKind; draw?: SubDraw }
/**
 * 每种字幕排法画出来占多高（以字幕基础字号为单位：中线往上 up、往下 down，含放大的关键词和上下的小字）。
 * 叠加 MG「放在字幕下方」时按它算字幕的上下沿：MG 只能在字幕下沿以下或上沿以上，不能压在字幕底下（2026-12-10 用户反馈）。
 */
export function chestSubExtent(kind: ChestKind): { up: number; down: number } {
  switch (kind) {
    case 'keyBig': return { up: 1.3, down: 0.85 }
    case 'keyBigSmallAbove': return { up: 1.45, down: 1.35 }
    case 'keyBigSmallBelow': return { up: 1.35, down: 1.45 }
    case 'keySandwich': return { up: 1.5, down: 1.5 }
    case 'twoStagger': return { up: 1.15, down: 1.15 }
    case 'keyBlock': return { up: 2.4, down: 0.6 }
    case 'keyOutline': return { up: 1.85, down: 1.0 }
    case 'stackLeft': return { up: 1.0, down: 1.1 }
    case 'keyTilt': return { up: 1.4, down: 1.0 }
    case 'keyNumber': return { up: 1.65, down: 1.35 }
    case 'thinRule': return { up: 1.65, down: 0.65 }
    case 'keySpaced': return { up: 1.45, down: 1.0 }
    case 'keyDot': return { up: 0.95, down: 0.65 }
    case 'quoteMarks': return { up: 1.05, down: 0.95 }
    case 'centerKey': return { up: 0.85, down: 0.75 }
    case 'chips': return { up: 0.8, down: 0.95 }
    case 'bounce': return { up: 0.95, down: 0.65 }
    case 'slideUp': return { up: 0.65, down: 1.65 }
    default: return { up: 0.7, down: 0.7 }
  }
}
/** 胸前那一行的中线：下巴往下 0.95 倍脸高，夹在画面 60%–88% 高度；横向跟着人，夹在画面中间 70% */
export function chestPos(W: number, H: number, head: HeadBox, compact = false): { x: number; y: number } {
  // 素净版竖屏固定阅读基线，只有下巴侵入时才下让。给下方透明 MG 预留位置。
  if (compact && H >= W * 1.6) return {x:W*.5, y:clamp(head.y + head.h + W*.135,H*.666,H*.845)}
  const y = clamp(head.y + head.h * 1.95, H * 0.6, H * 0.88)
  return { x: clamp(head.cx, W * 0.35, W * 0.65), y }
}
const keyOf = (text: string): { key: string; before: string; after: string } => {
  const m = marks(text)
  const i = m.findIndex((x) => x.acc)
  if (i < 0) {
    // 没标重点（**词**）就不猜：原来取最长的一段当关键词，常常是半句话，放大以后出画、读着也怪；这时整句按普通字幕画
    return { key: '', before: plainOf(text), after: '' }
  }
  return { key: m[i]!.t, before: m.slice(0, i).map((x) => x.t).join(''), after: m.slice(i + 1).map((x) => x.t).join('') }
}
/** st：这句字幕出来了几秒；size0：基础字号（按画幅） */
export function paintChestSub(c: Ctx, W: number, H: number, S: number, pen: Pen, kind: ChestKind, text: string, st: number, pos: { x: number; y: number }, scale = 1, quietPop = false, startOpacity = 0, smallScale = 1): void {
  if (!text) return
  const plain = plainOf(text)
  const base = S * (H > W ? 0.058 : 0.05) * scale
  const maxW = W * 0.84
  const fam = { family: pen.family, weight: 800 }
  // 整句宽度用字幕笔真画一次量（空裁剪区，不出像素）：笔的字体 / 字重和 fam 不一样时（宋体、拉开字距），按 fam 估会估窄，竖屏整句出画
  const realW = (() => { c.save(); c.beginPath(); c.rect(0, 0, 0, 0); c.clip(); const w = pen.subText(c, text, 0, 0, base, { align: 'left', onPic: true }); c.restore(); return Number.isFinite(w) && w > 0 ? w : 0 })()
  const size = Math.min(base, (maxW / Math.max(1, tw(c, plain, base, fam), realW)) * base)
  const { key, before, after } = keyOf(text)
  const rest = (before + after).replace(/^[，。、\s]+|[，。、\s]+$/g, '')
  // 字幕跟着人偏到一边时，整句会从那一边出画：按这句的真宽度把中心往里收（留画面 4%）
  const lineW = Math.max(tw(c, plain, size, fam), (realW * size) / Math.max(1e-6, base))
  const edge = W * 0.04
  const x = lineW + edge * 2 >= W ? W / 2 : clamp(pos.x, edge + lineW / 2, W - edge - lineW / 2)
  const y = pos.y
  const p = c01(st / 0.35)
  const sub = (s: string, xx: number, yy: number, sz: number, o: { align?: CanvasTextAlign; acc?: boolean; alpha?: number } = {}): number => {
    const px = sz < size*.8 ? Math.min(size*.88,sz*smallScale) : sz
    const a = o.alpha === undefined ? undefined : startOpacity + (1-startOpacity)*o.alpha
    return pen.subText(c, s, xx, yy, px, {align:o.align??'center',acc:o.acc,alpha:a,onPic:true})
  }
  const words = plain.split(/(?<=[，,。、！？])|\s+/).filter(Boolean)
  // 这句没有重点词：要关键词的排法都退成整句（逐字 / 逐词这类不依赖关键词的照常）
  const needsKey: ChestKind[] = ['keyBig', 'keyBigSmallAbove', 'keyBigSmallBelow', 'keySandwich', 'keyBar', 'keyUnderline', 'keyBlock', 'keyOutline', 'stackLeft', 'keyTilt', 'dimHalf', 'centerKey', 'keySpaced', 'keyDot', 'keyGlow', 'thinRule']
  if (!key && needsKey.includes(kind)) {
    sub(text, x, y, size, { alpha: c01(st / 0.15) })
    return
  }
  c.save()
  switch (kind) {
    case 'plain': sub(text, x, y, size, { alpha: c01(st / 0.15) }); break
    case 'keyBig': {
      // 一句里关键词放大，其余正常（同一行）
      // 放大的词也算进整行宽度：超出画面 84% 时整行一起缩（原来只按普通字号算宽度，词一放大右边出画）
      const sz0 = size
      const pad = quietPop ? .09 : 0
      const w0 = tw(c, before, sz0, fam) + tw(c, key, sz0 * 1.6, fam) * (1+pad) + tw(c, after, sz0, fam)
      const kk = Math.min(1, maxW / Math.max(1, w0))
      const sm = sz0 * kk
      const big = sm * 1.6
      const wb = tw(c, before, sm, fam)
      const wk = tw(c, key, big, fam)*(1+pad)
      const wa = tw(c, after, sm, fam)
      let px = x - (wb + wk + wa) / 2
      sub(before, px, y + sm * 0.15, sm, { align: 'left' }); px += wb
      c.save(); c.translate(px + wk / 2, y); const k = lerp(quietPop ? .92 : 1.5, 1, E.back(p)); c.scale(k, k); sub(key, 0, 0, big, { acc: true }); c.restore(); px += wk
      sub(after, px, y + sm * 0.15, sm, { align: 'left' })
      break
    }
    case 'keyBigSmallAbove': { sub(rest, x, y - size * 1.05, size * 0.62, { alpha: c01(st / 0.2) }); c.save(); c.translate(x, y + size * 0.3); const k = lerp(1.6, 1, E.expo(p)); c.scale(k, k); sub(key, 0, 0, size * 1.75, { acc: true }); c.restore(); break }
    case 'keyBigSmallBelow': { c.save(); c.translate(x, y - size * 0.3); const k = lerp(1.6, 1, E.expo(p)); c.scale(k, k); sub(key, 0, 0, size * 1.75, { acc: true }); c.restore(); sub(rest, x, y + size * 1.05, size * 0.62, { alpha: c01((st - 0.15) / 0.2) }); break }
    case 'keySandwich': { sub(before || ' ', x, y - size * 1.15, size * 0.6, { alpha: c01(st / 0.2) }); c.save(); c.translate(x, y); c.scale(lerp(0.4, 1, E.back(p)), lerp(0.4, 1, E.back(p))); sub(key, 0, 0, size * 1.7, { acc: true }); c.restore(); sub(after || ' ', x, y + size * 1.15, size * 0.6, { alpha: c01((st - 0.1) / 0.2) }); break }
    case 'twoStagger': { const ch = Array.from(plain); const m = Math.ceil(ch.length / 2); sub(ch.slice(0, m).join(''), x - size * 0.8, y - size * 0.62, size * 0.92); sub(ch.slice(m).join(''), x + size * 0.8, y + size * 0.62, size * 0.92, { acc: true, alpha: c01((st - 0.15) / 0.2) }); break }
    case 'karaoke': {
      sub(plain, x, y, size, { alpha: 0.4 })
      const w = tw(c, plain, size, fam)
      c.save(); c.beginPath(); c.rect(x - w / 2, y - size, w * c01(st / Math.max(0.8, Array.from(plain).length * 0.11)), size * 2); c.clip(); sub(plain, x, y, size, { acc: true }); c.restore()
      break
    }
    case 'wordPop': { const ws = words.length > 1 ? words : Array.from(plain); const ww = ws.map((s) => tw(c, s, size, fam)); let px = x - ww.reduce((a, b) => a + b, 0) / 2; ws.forEach((s, i) => { const pp = c01((st - i * 0.09) / 0.22); if (pp > 0) { c.save(); c.translate(px + ww[i]! / 2, y); const k = E.back(pp); c.scale(k, k); sub(s, 0, 0, size, { acc: s.includes(key) }); c.restore() } px += ww[i]! }); break }
    case 'type': sub(cut(plain, st / Math.max(0.5, Array.from(plain).length * 0.06)), x, y, size); break
    case 'chips': { const ws = words.length > 1 ? words : [before, key, after].filter(Boolean); const ww = ws.map((s) => tw(c, s, size * 0.85, fam) + size * 0.55); let px = x - ww.reduce((a, b) => a + b, 0) / 2; ws.forEach((s, i) => { const pp = c01((st - i * 0.07) / 0.2); if (pp > 0 || startOpacity > 0) { c.save(); c.globalAlpha *= startOpacity + (1-startOpacity)*pp; const yy=y + (1 - E.out(pp)) * size * .4; if (quietPop) sub(s,px+ww[i]!/2,yy,size*.85,{acc:!!key&&s===key}); else pen.chip(c, s, px + ww[i]! / 2, yy, size * 0.85, { kind: s.includes(key) ? 'hi' : 'chip', align: 'center' }); c.restore() } px += ww[i]! }); break }
    case 'keyBar': {
      const w = tw(c, plain, size, fam)
      const kw = tw(c, key, size, fam)
      const kx = x - w / 2 + tw(c, before, size, fam)
      c.fillStyle = pen.accent; c.globalAlpha = 0.85; c.fillRect(kx - size * 0.12, y - size * 0.6, (kw + size * 0.24) * E.out(c01(st / 0.4)), size * 1.2); c.globalAlpha = 1
      sub(text, x, y, size)
      break
    }
    case 'keyUnderline': { const w = tw(c, plain, size, fam); const kw = tw(c, key, size, fam); const kx = x - w / 2 + tw(c, before, size, fam); sub(text, x, y, size); c.fillStyle = pen.accent; c.fillRect(kx, y + size * 0.62, kw * E.out(c01((st - 0.1) / 0.4)), size * 0.13); break }
    case 'keyBlock': { const big = size * 1.25; const kw = tw(c, key, big, fam) + size * 0.6; pen.box(c, { x: x - kw / 2, y: y - size * 1.55 - big * 0.6, w: kw * E.out(p), h: big * 1.2 }, S / 1080, { fill: 'accent', r: size * 0.2 }); c.save(); c.globalAlpha = c01((st - 0.15) / 0.2); txt(c, key, x, y - size * 1.55, big, { family: pen.head, weight: 900, align: 'center', color: pen.paper }); c.restore(); sub(rest, x, y, size * 0.85); break }
    case 'keyOutline': { const big = size * 1.6; c.save(); c.globalAlpha = p; txt(c, key, x, y - size * 0.95, big, { family: pen.head, weight: 900, align: 'center', color: 'rgba(0,0,0,0)', stroke: '#FFFFFF', sw: big * 0.05, shadow: 'rgba(0,0,0,0.6)', blur: big * 0.15 }); c.restore(); sub(rest, x, y + size * 0.55, size * 0.75); break }
    case 'stackLeft': { const x0 = x - W * 0.28; sub(rest, x0, y - size * 0.62, size * 0.7, { align: 'left', alpha: c01(st / 0.2) }); sub(key, x0, y + size * 0.4, size * 1.3, { align: 'left', acc: true, alpha: c01((st - 0.1) / 0.2) }); break }
    case 'boxed': { const w = tw(c, plain, size, fam); pen.box(c, { x: x - w / 2 - size * 0.5, y: y - size * 0.78, w: (w + size) * E.out(p), h: size * 1.56 }, S / 1080, { fill: 'card', r: size * 0.3 }); c.save(); c.globalAlpha = c01((st - 0.1) / 0.2); pen.subText(c, text, x, y, size, { align: 'center', onPic: false }); c.restore(); break }
    case 'slideUp': c.globalAlpha = p; sub(text, x, y + (1 - E.out(p)) * size, size); break
    case 'bounce': { const ch = Array.from(plain); const w = tw(c, plain, size, fam); let px = x - w / 2; ch.forEach((t, i) => { const pp = c01((st - i * 0.03) / 0.3); const cw = tw(c, t, size, fam); if (pp > 0) sub(t, px, y - Math.sin(Math.PI * pp) * size * 0.35 * (pp < 1 ? 1 : 0), size, { align: 'left', acc: key.includes(t) }); px += cw }); break }
    case 'fadeWords': { const ws = words.length > 1 ? words : Array.from(plain); const w = tw(c, plain, size, fam); let px = x - w / 2; ws.forEach((t, i) => { const pp = c01((st - i * 0.12) / 0.3); sub(t, px, y, size, { align: 'left', alpha: 0.15 + 0.85 * pp, acc: t.includes(key) }); px += tw(c, t, size, fam) }); break }
    case 'keyTilt': { sub(rest, x, y + size * 0.6, size * 0.72); c.save(); c.translate(x, y - size * 0.55); c.rotate(-0.06 * E.back(p)); sub(key, 0, 0, size * 1.45, { acc: true, alpha: p }); c.restore(); break }
    case 'keyNumber': { const num = (plain.match(/[\d.,%$¥]+/) ?? [key])[0]; const restN = plain.replace(num, ' ').trim(); c.save(); c.translate(x, y - size * 0.5); c.scale(lerp(2, 1, E.expo(p)), lerp(2, 1, E.expo(p))); sub(num, 0, 0, size * 2.1, { acc: true }); c.restore(); sub(restN, x, y + size * 0.95, size * 0.65, { alpha: c01((st - 0.15) / 0.2) }); break }
    case 'dimHalf': { const w = tw(c, plain, size, fam); const wb = tw(c, before, size, fam); sub(before, x - w / 2, y, size, { align: 'left', alpha: quietPop ? .9 : .55 }); sub(key + after, x - w / 2 + wb, y, size, { align: 'left', acc: true }); break }
    case 'centerKey': {
      // 大词左右的文字不一定等长。先保留原来居中的位置，触边才移动，整行仍放不下时一起缩小。
      const big = size * 1.5
      const small = size * 0.65
      const width = (s: string, sz: number, acc = false): number => {
        if (!s) return 0
        c.save()
        c.beginPath()
        c.rect(0, 0, 0, 0)
        c.clip()
        const measured = sub(s, 0, 0, sz, { align: 'left', acc })
        c.restore()
        return Math.max(tw(c, s, sz, fam), Number.isFinite(measured) ? measured : 0)
      }
      const half = width(key, big, true) / 2
      const gap = half + size * 0.4
      const left = before ? gap + width(before, small) : half
      const right = after ? gap + width(after, small) : half
      const fit = Math.min(1, (W - 2 * edge) / Math.max(1, left + right))
      const cx = clamp(x, edge + left * fit, W - edge - right * fit)
      c.save()
      c.translate(cx, y)
      c.scale(fit, fit)
      sub(before, -gap, size * 0.15, small, { align: 'right', alpha: c01(st / 0.2) })
      sub(key, 0, 0, big, { acc: true, alpha: p })
      sub(after, gap, size * 0.15, small, { align: 'left', alpha: c01((st - 0.1) / 0.2) })
      c.restore()
      break
    }
    case 'keySpaced': {
      // 关键词拉开字距单独一行，整句小一号在下面
      const ch = Array.from(key)
      const big = size * 1.25
      const gap = big * (1.05 + 0.35 * E.out(p))
      const x0 = x - (gap * (ch.length - 1)) / 2
      ch.forEach((t, i) => sub(t, x0 + i * gap, y - size * 0.75, big, { acc: true, alpha: c01((st - i * 0.05) / 0.25) }))
      sub(rest, x, y + size * 0.6, size * 0.7, { alpha: c01((st - 0.15) / 0.2) })
      break
    }
    case 'keyDot': {
      // 整句；关键词每个字上面点一个小圆点（着重号）
      const w = tw(c, plain, size, fam)
      const kx = x - w / 2 + tw(c, before, size, fam)
      sub(text, x, y, size)
      Array.from(key).forEach((t, i) => {
        const cw = tw(c, t, size, fam)
        const off = tw(c, Array.from(key).slice(0, i).join(''), size, fam)
        const pp = c01((st - 0.15 - i * 0.05) / 0.2)
        if (pp <= 0) return
        c.save(); c.globalAlpha *= pp; c.fillStyle = pen.accent; c.beginPath(); c.arc(kx + off + cw / 2, y - size * 0.78, size * 0.08 * E.back(pp), 0, Math.PI * 2); c.fill(); c.restore()
      })
      break
    }
    case 'keyGlow': {
      // 整句一样大，关键词慢慢亮起来（颜色和发光由笔的强调色定）
      sub(before, x - tw(c, plain, size, fam) / 2, y, size, { align: 'left', alpha: c01(st / 0.15) })
      const wb = tw(c, before, size, fam)
      const wk = tw(c, key, size, fam)
      const x0 = x - tw(c, plain, size, fam) / 2
      sub(key, x0 + wb, y, size, { align: 'left', acc: true, alpha: 0.35 + 0.65 * E.inOut(c01((st - 0.1) / 0.5)) })
      sub(after, x0 + wb + wk, y, size, { align: 'left', alpha: c01(st / 0.15) })
      break
    }
    case 'thinRule': {
      // 整句，上面一条细线从中间拉开，关键词在线上方小字重复一次
      const w = tw(c, plain, size, fam)
      sub(text, x, y, size, { alpha: c01((st - 0.1) / 0.2) })
      const pp = E.out(c01(st / 0.4))
      c.save(); c.strokeStyle = pen.accent; c.globalAlpha *= 0.8; c.lineWidth = Math.max(1, size * 0.045); c.beginPath(); c.moveTo(x - (w / 2) * pp, y - size * 0.85); c.lineTo(x + (w / 2) * pp, y - size * 0.85); c.stroke(); c.restore()
      sub(key, x, y - size * 1.35, size * 0.5, { acc: true, alpha: c01((st - 0.25) / 0.2) })
      break
    }
    case 'quoteMarks': { const w = tw(c, plain, size, fam); sub('“', x - w / 2 - size * 0.55, y - size * 0.3, size * 1.4, { acc: true, alpha: p }); sub(text, x, y, size, { alpha: c01((st - 0.05) / 0.2) }); sub('”', x + w / 2 + size * 0.55, y + size * 0.2, size * 1.4, { acc: true, alpha: p }); break }
  }
  c.restore()
  void wrap
  void setFont
}

// ── 转场：硬切 / 推入 / 甩镜 ─────────────────────────────────────────
export type TransKind = 'cut' | 'push' | 'whip'
export type TransSpec = { id: string; name: string; kind: TransKind; from?: 'top' | 'bottom' | 'left' | 'right'; dur: number; blur?: number }
/**
 * 把两帧（上一段的最后一帧 a、这一段的这一帧 b，都是画好的整幅）按转场合成。
 * - 推入：a 被推走、b 推进来，两块紧贴着走（交界不留缝）；
 * - 甩镜：同方向快速平移 + 运动模糊，中点两帧交叉；
 * p 0→1。
 */
export function paintTransition(c: Ctx, W: number, H: number, spec: TransSpec, p0: number, a: CanvasImageSource, b: CanvasImageSource, u: number): void {
  const p = c01(p0)
  if (spec.kind === 'cut' || p >= 1) {
    c.drawImage(p < 1 && spec.kind !== 'cut' ? a : b, 0, 0)
    return
  }
  const from = spec.from ?? 'left'
  const vert = from === 'top' || from === 'bottom'
  const sign = from === 'top' || from === 'left' ? 1 : -1
  const L = vert ? H : W
  if (spec.kind === 'push') {
    const e = E.inOut(p)
    const d = e * L * sign
    c.save()
    c.translate(vert ? 0 : d, vert ? d : 0)
    c.drawImage(a, 0, 0)
    c.translate(vert ? 0 : -L * sign, vert ? -L * sign : 0)
    c.drawImage(b, 0, 0)
    c.restore()
    return
  }
  // 甩镜：前半段 a 甩出去，后半段 b 甩进来；速度最快时模糊最大
  const e = E.inOut(p)
  const blur = (spec.blur ?? 60) * u * Math.sin(Math.PI * p)
  c.save()
  if (blur > 0.5) c.filter = `blur(${blur.toFixed(1)}px)`
  const off = (e < 0.5 ? e * 2 : e * 2 - 2) * L * 0.6 * sign
  c.translate(vert ? 0 : off, vert ? off : 0)
  const img = e < 0.5 ? a : b
  // 甩的时候画面放大一点，平移出去的那边不露边
  const k = 1 + (2 * Math.abs(off)) / L + 0.02
  c.translate(W / 2, H / 2)
  c.scale(k, k)
  c.translate(-W / 2, -H / 2)
  c.drawImage(img, 0, 0)
  c.restore()
}
