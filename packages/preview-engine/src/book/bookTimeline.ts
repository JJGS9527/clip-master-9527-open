/**
 * 书本开场（fx-book-open）的时间轴、版面和镜头：纯函数，不碰画布。
 *
 * 渲染（WebGL / Canvas2D 兜底）和 AI 工具 make_book_intro 共用这一份：
 * 工具按 `bookTimeline(...).playAt` 决定开头定格多久、正片顺延多少，
 * 渲染按同一个时刻推近到位 —— 两边不会对不上（正片在推近快到位前 lead 秒开始播）。
 *
 * 坐标：书平放在桌面（z = 0）上，x 向右、y 向上（书顶）、z 朝向镜头。书脊在 x = 0，
 * 合上时书在 x ∈ [0, boardW]；翻开后封面落到左边 x ∈ [-boardW, 0]。单位：书页高 = 1。
 */
import { numParam, strParam, type MotionValues } from '../motionParams'

export const BOOK_EFFECT_ID = 'fx-book-open'

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const clamp01 = (v: number): number => clamp(v, 0, 1)
export const smooth = (t: number): number => {
  const x = clamp01(t)
  return x * x * (3 - 2 * x)
}
export const easeInOutCubic = (t: number): number => {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
const easeInOutSine = (t: number): number => -(Math.cos(Math.PI * clamp01(t)) - 1) / 2
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

// ── 时间轴 ────────────────────────────────────────────────────────────

export type BookOutro = 'stay' | 'fill' | 'close'

export type BookTimeline = {
  /** 封面停留结束 = 封面开始翻开（秒，相对效果条起点） */
  coverEnd: number
  /** 封面翻到底 */
  openEnd: number
  /** 再翻的每一页 */
  flips: Array<{ start: number; end: number }>
  /** 开始推近 / 推近到位 */
  pushStart: number
  pushEnd: number
  /** 正片开始播放：推近到位前 lead 秒 */
  playAt: number
  outro: BookOutro
  /** 结尾动作开始（stay 时为 Infinity） */
  outroStart: number
  end: number
  /** 效果条太短、各段等比例压缩的倍数（1 = 没压缩） */
  squeeze: number
}

/** 三档节奏（工具的 pace 参数）：封面停留 / 翻开 / 每页 / 推近 / 提前播放 */
export const BOOK_PACES: Readonly<Record<'quick' | 'normal' | 'slow', Readonly<Record<string, number>>>> = {
  quick: { coverSec: 0.6, openSec: 0.9, flipSec: 0.5, pushSec: 1.1, lead: 0.3 },
  normal: { coverSec: 1, openSec: 1.2, flipSec: 0.7, pushSec: 1.5, lead: 0.4 },
  slow: { coverSec: 1.6, openSec: 1.6, flipSec: 0.95, pushSec: 2.1, lead: 0.5 }
}

const SETTLE_SEC = 0.2

export function bookOutroOf(values: MotionValues): BookOutro {
  const raw = strParam(values, 'outro', 'stay')
  return raw === 'fill' || raw === 'close' ? raw : 'stay'
}

/**
 * 各段时刻。`durationSec` = 效果条长度；不传（Infinity）= 不压缩（工具算定格时长用）。
 * 效果条放不下整个开场（含结尾动作）时，所有段等比例压缩，保证推近一定走完。
 */
export function bookTimeline(values: MotionValues, durationSec = Number.POSITIVE_INFINITY): BookTimeline {
  const coverSec = clamp(numParam(values, 'coverSec', 1), 0, 10)
  const openSec = clamp(numParam(values, 'openSec', 1.2), 0.2, 8)
  const flips = Math.round(clamp(numParam(values, 'flips', 0), 0, 6))
  const flipSec = clamp(numParam(values, 'flipSec', 0.7), 0.2, 6)
  const pushSec = clamp(numParam(values, 'pushSec', 1.5), 0.2, 10)
  const lead = clamp(numParam(values, 'lead', 0.4), 0, pushSec)
  const outro = bookOutroOf(values)
  const outroSec = clamp(numParam(values, 'outroSec', 1.2), 0.2, 8)
  // 相邻两页错开 0.6 页的时长开始翻；第一页在封面快落桌时就起
  const step = flipSec * 0.6
  const flipLead = flips ? Math.min(openSec * 0.18, 0.25) : 0
  const flipsSpan = flips ? flipSec + step * (flips - 1) : 0
  const intro = coverSec + openSec - flipLead + flipsSpan + SETTLE_SEC + pushSec
  const tail = outro === 'stay' ? 0 : outroSec + 0.3
  const finite = Number.isFinite(durationSec)
  const avail = finite ? Math.max(0.5, durationSec) : Number.POSITIVE_INFINITY
  const squeeze = finite && intro + tail > avail ? Math.max(0.12, avail / (intro + tail)) : 1
  const s = squeeze
  const coverEnd = coverSec * s
  const openEnd = coverEnd + openSec * s
  const first = openEnd - flipLead * s
  const flipList = Array.from({ length: flips }, (_, k) => {
    const start = first + k * step * s
    return { start, end: start + flipSec * s }
  })
  const flipsEnd = flips ? flipList[flips - 1].end : openEnd
  const pushStart = Math.max(openEnd, flipsEnd) + SETTLE_SEC * s
  const pushEnd = pushStart + pushSec * s
  const playAt = Math.max(0, pushEnd - lead * s)
  const end = finite ? avail : pushEnd + tail
  const outroStart = outro === 'stay' ? Number.POSITIVE_INFINITY : Math.max(pushEnd + 0.1 * s, end - outroSec * s)
  return { coverEnd, openEnd, flips: flipList, pushStart, pushEnd, playAt, outro, outroStart, end, squeeze: s }
}

// ── 版面 ──────────────────────────────────────────────────────────────

export type BookLayout = {
  pageW: number
  pageH: number
  boardW: number
  boardH: number
  boardT: number
  /** 书页块厚度 */
  block: number
  /** 书页离书脊的空隙（书页从 x = gutter 开始） */
  gutter: number
  /** 视频在目标页上的位置（页面 uv，v = 0 在页顶） */
  rect: { u0: number; v0: number; u1: number; v1: number }
  /** 视频在书页上的实际宽高（书本单位） */
  vw: number
  vh: number
  aspect: number
}

/** 书的尺寸按视频比例挑：横屏 / 方形视频配 0.74 的书页，竖屏视频配窄一点的书页、视频占得更高 */
export function bookLayout(videoAspect: number): BookLayout {
  const a = clamp(Number.isFinite(videoAspect) && videoAspect > 0 ? videoAspect : 16 / 9, 0.3, 3.2)
  const wide = a >= 0.9
  const pageH = 1
  const pageW = wide ? 0.74 : 0.68
  const gutter = 0.014
  const over = 0.022
  let vw = pageW * 0.84
  let vh = vw / a
  // 竖屏视频不占满页高：上面要放章节标题、下面放图注，推近到位时它们得完整地落在画框外（见 bookPushWindow）
  const maxH = (wide ? 0.56 : 0.58) * pageH
  if (vh > maxH) {
    vh = maxH
    vw = vh * a
  }
  const cv = 0.47
  return {
    pageW,
    pageH,
    boardW: pageW + gutter + over,
    boardH: pageH + over * 2,
    boardT: 0.016,
    block: 0.08,
    gutter,
    rect: { u0: 0.5 - vw / pageW / 2, v0: cv - vh / pageH / 2, u1: 0.5 + vw / pageW / 2, v1: cv + vh / pageH / 2 },
    vw,
    vh,
    aspect: a
  }
}

export type PageWindow = { u0: number; v0: number; u1: number; v1: number }

/**
 * 推近到位时画框里看得到的那一块（目标页的页面 uv，可以超出 0..1 = 看到页外）。
 * 目标页排版按它摆章节标题和图注：要么整行在框里、要么整行在框外，不会被画框切掉半行。
 */
export function bookPushWindow(L: BookLayout, values: MotionValues, frameAspect: number): PageWindow {
  const zoom = clamp(numParam(values, 'zoom', 0.84), 0.3, 0.99)
  const aspect = clamp(Number.isFinite(frameAspect) && frameAspect > 0 ? frameAspect : 16 / 9, 0.2, 5)
  const hh = distFor(L.vw / 2, L.vh / 2, zoom, aspect) * Math.tan(BOOK_FOV / 2)
  const hw = hh * aspect
  const cu = (L.rect.u0 + L.rect.u1) / 2
  const cv = (L.rect.v0 + L.rect.v1) / 2
  return { u0: cu - hw / L.pageW, v0: cv - hh / L.pageH, u1: cu + hw / L.pageW, v1: cv + hh / L.pageH }
}

/** 视频中心的世界坐标（右页顶面上） */
export function videoCenter(L: BookLayout): [number, number, number] {
  const cu = (L.rect.u0 + L.rect.u1) / 2
  const cv = (L.rect.v0 + L.rect.v1) / 2
  return [L.gutter + L.pageW * cu, L.pageH / 2 - cv * L.pageH, L.boardT + L.block]
}

// ── 镜头 ──────────────────────────────────────────────────────────────

/** 竖直视场角（30° 偏长焦，透视不夸张，书合上时看着是正常的长方形） */
export const BOOK_FOV = (30 * Math.PI) / 180

export type BookCamera = {
  target: [number, number, number]
  /** 镜头到 target 的距离 */
  dist: number
  /** 俯角：0 = 正上方垂直往下看 */
  pitch: number
  /** 画面滚转 */
  roll: number
}

function distFor(halfW: number, halfH: number, fill: number, aspect: number): number {
  const t = Math.tan(BOOK_FOV / 2)
  return Math.max(halfH / (fill * t), halfW / (fill * t * aspect))
}

function mixCam(a: BookCamera, b: BookCamera, t: number): BookCamera {
  return {
    target: [lerp(a.target[0], b.target[0], t), lerp(a.target[1], b.target[1], t), lerp(a.target[2], b.target[2], t)],
    dist: Math.exp(lerp(Math.log(a.dist), Math.log(b.dist), t)),
    pitch: lerp(a.pitch, b.pitch, t),
    roll: lerp(a.roll, b.roll, t)
  }
}

/** 视频画面在输出画面里的位置（引擎 box，按画布比例的 0..1） */
export type FrameFit = { fw: number; fh: number; aspect: number }

export function bookKeyCameras(L: BookLayout, values: MotionValues, frame: FrameFit): {
  cover: BookCamera
  spread: BookCamera
  push: BookCamera
  fill: BookCamera
} {
  const aspect = frame.aspect
  const coverFill = clamp(numParam(values, 'coverFill', 0.8), 0.3, 0.98)
  const zoom = clamp(numParam(values, 'zoom', 0.84), 0.3, 0.99)
  const tilt = (clamp(numParam(values, 'tilt', 24), 0, 50) * Math.PI) / 180
  const topZ = L.boardT * 2 + L.block
  const cover: BookCamera = { target: [L.boardW / 2, 0, topZ], dist: distFor(L.boardW / 2, L.boardH / 2, coverFill, aspect), pitch: 0, roll: 0 }
  // 翻开后整本摊开（两块封面宽）要放得下；带俯角时离得再远一点
  const spreadDist = distFor(L.boardW + 0.05, L.boardH / 2 + 0.03, 0.9, aspect) / Math.max(0.6, Math.cos(tilt) ** 0.5)
  const spread: BookCamera = { target: [0, -0.02, L.boardT + L.block * 0.5], dist: spreadDist, pitch: tilt, roll: -0.035 }
  const c = videoCenter(L)
  const push: BookCamera = { target: c, dist: distFor(L.vw / 2, L.vh / 2, zoom, aspect), pitch: 0, roll: 0 }
  // 推满：视频正好盖住引擎里原来那块画面（box），效果条结束的那一帧接回正片不跳
  const t = Math.tan(BOOK_FOV / 2)
  const fillDist = Math.min(L.vh / (2 * Math.max(0.05, frame.fh) * t), L.vw / (2 * Math.max(0.05, frame.fw) * t * aspect))
  const fill: BookCamera = { target: c, dist: fillDist, pitch: 0, roll: 0 }
  return { cover, spread, push, fill }
}

// ── 每一帧的场景状态 ──────────────────────────────────────────────────

export type BookSheet = {
  /** 0 = 平躺在右边（正面朝上）… 1 = 翻到左边（背面朝上） */
  p: number
  /** 合书时整组跟封面一起转回去：不弯、按这个角度刚体转 */
  rigid?: number
}

export type BookScene = {
  camera: BookCamera
  /** 封面翻开的角度（0 合上，π 平躺在左边） */
  cover: number
  sheets: BookSheet[]
  /** 视频清晰度：越接近 1 越不受纸面光影影响（推近时升高，推满时到 1） */
  clarity: number
  /** 暗角强度（推满收尾时降到 0，接回正片不留边） */
  vignette: number
  /** 镜头离书页的距离（纹理分辨率挑选用） */
  close: number
}

export function bookSceneAt(L: BookLayout, values: MotionValues, tl: BookTimeline, t: number, frame: FrameFit): BookScene {
  const keys = bookKeyCameras(L, values, frame)
  const sway = clamp(numParam(values, 'sway', 0.35), 0, 1)
  const clarityParam = clamp(numParam(values, 'clarity', 0.85), 0, 1)
  const flips = tl.flips.length

  // 封面角度、每页进度
  let cover = Math.PI * easeInOutCubic((t - tl.coverEnd) / Math.max(1e-3, tl.openEnd - tl.coverEnd))
  const sheets: BookSheet[] = tl.flips.map((f) => ({ p: easeInOutCubic((t - f.start) / Math.max(1e-3, f.end - f.start)) }))

  // 镜头
  const pullEnd = Math.min(tl.pushStart, tl.openEnd + 0.15 * tl.squeeze)
  let cam: BookCamera
  if (t < tl.coverEnd) {
    const k = smooth(t / Math.max(0.01, tl.coverEnd))
    cam = { ...keys.cover, dist: keys.cover.dist * (1 - 0.025 * k) }
  } else if (t < pullEnd) {
    const from = { ...keys.cover, dist: keys.cover.dist * 0.975 }
    cam = mixCam(from, keys.spread, easeInOutSine((t - tl.coverEnd) / Math.max(1e-3, pullEnd - tl.coverEnd)))
  } else if (t < tl.pushStart) {
    cam = keys.spread
  } else if (t < tl.pushEnd) {
    cam = mixCam(keys.spread, keys.push, easeInOutCubic((t - tl.pushStart) / Math.max(1e-3, tl.pushEnd - tl.pushStart)))
  } else {
    cam = keys.push
  }

  let clarity = lerp(0.3, clarityParam, smooth((t - tl.pushStart) / Math.max(1e-3, tl.pushEnd - tl.pushStart)))
  let vignette = 1
  let driftAmp = 1

  if (t >= tl.outroStart && tl.outro !== 'stay') {
    const span = Math.max(1e-3, tl.end - tl.outroStart)
    const u = clamp01((t - tl.outroStart) / span)
    if (tl.outro === 'fill') {
      const e = easeInOutCubic(u)
      cam = mixCam(keys.push, keys.fill, e)
      clarity = lerp(clarity, 1, e)
      vignette = 1 - e
      driftAmp = 1 - e
    } else {
      // 合书：前一半拉远到摊开的全景，后一半封面带着翻过去的页一起合回来、镜头回到封面
      if (u < 0.45) {
        cam = mixCam(keys.push, keys.spread, easeInOutCubic(u / 0.45))
      } else {
        const w = easeInOutCubic((u - 0.45) / 0.55)
        cam = mixCam(keys.spread, keys.cover, w)
        cover = Math.PI * (1 - w)
        for (let k = 0; k < flips; k += 1) sheets[k] = { p: 1, rigid: Math.PI * (1 - w) }
      }
      clarity = lerp(clarity, 0.3, smooth(u / 0.45))
    }
  }

  // 呼吸感：极轻的漂移（按距离等比，远近看起来一样大），推满收尾时归零
  const amp = sway * driftAmp
  if (amp > 0) {
    const d = cam.dist
    cam = {
      ...cam,
      target: [
        cam.target[0] + amp * d * 0.0035 * Math.sin(t * 0.9),
        cam.target[1] + amp * d * 0.003 * Math.sin(t * 0.63 + 1.3),
        cam.target[2]
      ],
      dist: d * (1 + amp * 0.006 * Math.sin(t * 0.37 + 0.4)),
      roll: cam.roll + amp * 0.004 * Math.sin(t * 0.5 + 2.1)
    }
  }
  return { camera: cam, cover, sheets, clarity, vignette, close: keys.push.dist / Math.max(1e-3, cam.dist) }
}

/** 工具用：按这一组参数（不压缩）开场要多少秒才开始播正片 */
export function bookPlayAtSec(values: MotionValues): number {
  return bookTimeline(values).playAt
}
