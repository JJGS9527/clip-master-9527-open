/**
 * AI 对口型 · 画面这一半（二）：把生成的 256×256 下半张脸按遮罩贴回原画面（就地改 RGB24）。
 *
 * - 遮罩：MuseTalk 原版用 BiSeNet 人脸分割（权重只许非商用），这里换成 478 点的脸轮廓下半圈（绕鼻梁点放大一点，
 *   给张嘴时下巴往下的余量）∩ 框中线以下，再羽化。region = 'mouth' 时再乘一个只盖嘴和下巴的椭圆，两颊、下颌留原片。
 *   region = 'lips' 只盖原片嘴唇 ∪ 生成嘴唇外扩一小圈（见 lipsMask）。
 * - 调色：VAE 解出来的皮肤偏红偏亮，按皮肤区域（挖掉嘴附近）的均值 / 标准差逐通道对齐原画面。
 *   只换嘴唇时再单独给嘴唇调一次（见 lipToneMatch）：生成的嘴唇偏粉偏紫。
 * - 纹理：生成的皮肤比原片光滑（胡茬、毛孔没了）。嘴唇以外把原片的高频（亮度减去模糊版）叠回去；
 *   嘴唇附近原片和生成的嘴形状不一样，不叠原片，改叠和原片噪点一样强的高斯噪点。
 */
import { S, type FaceBox } from './lipSyncFace'

const OVAL_LOWER = [234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 454]
const LIPS = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185]

export type PasteOptions = {
  grow?: number
  feather?: number
  colorMatch?: boolean
  region?: 'lips' | 'mouth' | 'jaw'
  /**
   * region = 'lips'：生成的脸上找到的 478 点（原画面坐标）。遮罩 = 原片嘴唇轮廓 ∪ 生成嘴唇轮廓，各自外扩一小圈再羽化。
   * 没找到（null）就只按原片嘴唇、往下多留一截给张嘴。
   */
  genPts?: Float32Array | null
  /**
   * 原片上用找 genPts 的同一个网络、同一个框找到的点：嘴唇调色从这里取原片嘴唇色（和 genPts 同一把尺子，取色范围才对得上）。
   * 没有就用 pts。
   */
  origLips?: Float32Array | null
  texture?: boolean
  seed?: number
  /**
   * 生成图整体往右挪多少像素再贴（原画面像素，负数往左）：把生成的嘴左右对齐到原片的嘴上。
   * 头转得多、和参考帧角度差得远时，MuseTalk 画的嘴会往参考帧里嘴的位置偏。genPts 要已经按这个挪过。
   */
  shiftX?: number
  /**
   * 嘴唇调色（region = 'lips' 且有 genPts 时）：生成的嘴唇比原片偏粉偏紫，按原片嘴唇（挖掉张嘴的口腔）逐通道对齐。
   * 跨帧共用一个对象，参数做指数平滑，嘴型变化时颜色不跟着闪。
   */
  lipTone?: LipToneState
  /**
   * 张嘴幅度适配：生成的嘴在竖直方向放大多少倍（以生成嘴的口腔中心为圆心、往外渐弱）。
   * 由推理线程按「原片这个人平时张多大」÷「MuseTalk 画出来张多大」跨帧估出来（见 lipSyncWorker 的 openGain），1 = 不动。
   * MuseTalk 参考帧都是闭嘴的，画出来的嘴普遍比本人张得小；张嘴幅度大的人看起来像在含着嘴说话。
   */
  openGain?: number
  /**
   * 生成结果已经是和原画面对齐的整帧 RGB24（外部引擎 TBDub 出的就是贴回过的画面）：直接取同一位置的像素，
   * 不用 gen / off（256×256 的 MuseTalk 输出）。只借这里的遮罩把嘴周羽化贴回，盖住外部引擎自己的方框边。
   */
  src?: Uint8Array
}

export type LipToneState = { gain: number[]; bias: number[]; frames: number; upGain?: number; upDiag?: string }

export const newLipTone = (): LipToneState => ({ gain: [1, 1, 1], bias: [0, 0, 0], frames: 0 })

const smooth = (e0: number, e1: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** 扫描线填多边形：每行 4 条子扫描线，横向按区间精确算覆盖 → m（0–1） */
function fillPoly(poly: Array<[number, number]>, m: Float32Array, gx0: number, gy0: number, gw: number, gh: number): void {
  const SUB = 4
  const xs: number[] = []
  for (let y = 0; y < gh; y += 1) {
    for (let s = 0; s < SUB; s += 1) {
      const fy = gy0 + y + (s + 0.5) / SUB
      xs.length = 0
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
        const [xi, yi] = poly[i]
        const [xj, yj] = poly[j]
        if (yi > fy !== yj > fy) xs.push(((xj - xi) * (fy - yi)) / (yj - yi) + xi - gx0)
      }
      xs.sort((a, b) => a - b)
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.max(0, xs[k])
        const b = Math.min(gw, xs[k + 1])
        if (b <= a) continue
        const ia = Math.floor(a)
        const ib = Math.min(gw - 1, Math.floor(b))
        if (ia === ib) {
          m[y * gw + ia] += (b - a) / SUB
          continue
        }
        m[y * gw + ia] += (ia + 1 - a) / SUB
        for (let x = ia + 1; x < ib; x += 1) m[y * gw + x] += 1 / SUB
        if (ib < gw) m[y * gw + ib] += (b - ib) / SUB
      }
    }
  }
}

/** 三遍滑动窗口的盒式模糊（≈ 高斯），边上按实际样本数归一 */
export function boxBlur(a: Float32Array, w: number, h: number, r: number): void {
  if (r < 1) return
  const tmp = new Float32Array(a.length)
  for (let pass = 0; pass < 3; pass += 1) {
    for (let y = 0; y < h; y += 1) {
      const row = y * w
      let s = 0
      let c = 0
      for (let x = 0; x <= Math.min(w - 1, r); x += 1) {
        s += a[row + x]
        c += 1
      }
      for (let x = 0; x < w; x += 1) {
        tmp[row + x] = s / c
        const add = x + r + 1
        const del = x - r
        if (add < w) {
          s += a[row + add]
          c += 1
        }
        if (del >= 0) {
          s -= a[row + del]
          c -= 1
        }
      }
    }
    for (let x = 0; x < w; x += 1) {
      let s = 0
      let c = 0
      for (let y = 0; y <= Math.min(h - 1, r); y += 1) {
        s += tmp[y * w + x]
        c += 1
      }
      for (let y = 0; y < h; y += 1) {
        a[y * w + x] = s / c
        const add = y + r + 1
        const del = y - r
        if (add < h) {
          s += tmp[add * w + x]
          c += 1
        }
        if (del >= 0) {
          s -= tmp[del * w + x]
          c -= 1
        }
      }
    }
  }
}

/** 嘴唇外轮廓（MediaPipe 478 点，顺时针一圈，从左嘴角 61 起） */
const LIP_OUTER = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146]

/** 一圈点按中心外扩：dx 按嘴宽、上下分开（嘴唇往下张，下面多留一些） */
function grownLips(pts: Float32Array, out: Array<[number, number]>, grow: { side: number; up: number; down: number }): void {
  let x0 = Infinity
  let x1 = -Infinity
  let y0 = Infinity
  let y1 = -Infinity
  for (const i of LIP_OUTER) {
    x0 = Math.min(x0, pts[i * 2])
    x1 = Math.max(x1, pts[i * 2])
    y0 = Math.min(y0, pts[i * 2 + 1])
    y1 = Math.max(y1, pts[i * 2 + 1])
  }
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const mw = Math.max(1, x1 - x0)
  out.length = 0
  for (const i of LIP_OUTER) {
    const x = pts[i * 2]
    const y = pts[i * 2 + 1]
    const dx = x - cx
    const dy = y - cy
    const len = Math.max(1e-3, Math.hypot(dx / (mw / 2), dy / Math.max(1, (y1 - y0) / 2)))
    // 沿「从中心出去」的方向外扩，单位是嘴宽：左右 side、上 up、下 down
    const ux = dx / (mw / 2) / len
    const uy = dy / Math.max(1, (y1 - y0) / 2) / len
    const ext = Math.abs(ux) * grow.side + (uy < 0 ? -uy * grow.up : uy * grow.down)
    out.push([x + ux * ext * mw, y + uy * ext * mw])
  }
}

/**
 * region = 'lips' 的遮罩（写进 m，0–1）：原片嘴唇外轮廓 ∪ 生成嘴唇外轮廓，各外扩一圈（左右 12%、上 10%、下 16% 嘴宽），
 * 再羽化（半径 9% 嘴宽）。生成的脸上没找到嘴唇时，只用原片嘴唇、往下多留 35% 嘴宽给张嘴。
 * 不碰下巴、下颌线、脸颊：MuseTalk 重画的下半张脸和原片在这几处对不齐，头一转就看得见两层轮廓。
 */
function lipsMask(pts: Float32Array, genPts: Float32Array | null, m: Float32Array, gx0: number, gy0: number, gw: number, gh: number): void {
  const poly: Array<[number, number]> = []
  let x0 = Infinity
  let x1 = -Infinity
  for (const i of LIP_OUTER) {
    x0 = Math.min(x0, pts[i * 2])
    x1 = Math.max(x1, pts[i * 2])
  }
  const mw = Math.max(1, x1 - x0)
  const tmp = new Float32Array(m.length)
  grownLips(pts, poly, { side: 0.12, up: 0.1, down: genPts ? 0.16 : 0.35 })
  fillPoly(poly, m, gx0, gy0, gw, gh)
  if (genPts) {
    grownLips(genPts, poly, { side: 0.12, up: 0.1, down: 0.16 })
    fillPoly(poly, tmp, gx0, gy0, gw, gh)
    for (let k = 0; k < m.length; k += 1) m[k] = Math.max(Math.min(1, m[k]), Math.min(1, tmp[k]))
  }
  for (let k = 0; k < m.length; k += 1) m[k] = Math.min(1, m[k])
  boxBlur(m, gw, gh, Math.max(1, Math.round((mw * 0.09) / 1.7)))
}

/** 嘴唇内轮廓（上下唇之间的口腔边，从左嘴角内侧 78 起、和外轮廓同一方向） */
const LIP_INNER = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95]

/** 下唇：外轮廓下半圈（左嘴角 61 → 右嘴角 291）+ 内轮廓下半圈倒回来 */
const LOWER_LIP = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95, 78]

/** 嘴唇本身（外轮廓里、挖掉口腔）的覆盖度 → out（0–1） */
function lipTissue(p: Float32Array, out: Float32Array, gx0: number, gy0: number, gw: number, gh: number): void {
  out.fill(0)
  const inner = new Float32Array(out.length)
  fillPoly(LIP_OUTER.map((i): [number, number] => [p[i * 2], p[i * 2 + 1]]), out, gx0, gy0, gw, gh)
  fillPoly(LIP_INNER.map((i): [number, number] => [p[i * 2], p[i * 2 + 1]]), inner, gx0, gy0, gw, gh)
  for (let k = 0; k < out.length; k += 1) out[k] = Math.max(0, Math.min(1, out[k]) - Math.min(1, inner[k]))
}

/** 下唇的覆盖度 → out（0–1） */
function lowerLip(p: Float32Array, out: Float32Array, gx0: number, gy0: number, gw: number, gh: number): void {
  out.fill(0)
  fillPoly(LOWER_LIP.map((i): [number, number] => [p[i * 2], p[i * 2 + 1]]), out, gx0, gy0, gw, gh)
  for (let k = 0; k < out.length; k += 1) out[k] = Math.min(1, out[k])
}

/**
 * 嘴唇调色：MuseTalk 画的嘴唇比原片偏粉偏紫、偏暗。原片嘴唇（pts：同一网络在原片上找的点）和生成嘴唇（genPts）各取下唇中间的像素，
 * 逐通道对齐均值（标准差只许差 ±10%，均值最多挪 40 级），再按生成嘴唇的覆盖度（羽化过）改 G，口腔（牙、舌头）不动。
 * 参数跨帧指数平滑（新的占 30%）；这一帧嘴唇像素太少（嘴张太大、脸太小）就沿用上一帧的。
 */
function lipToneMatch(rgb: Uint8Array, W: number, G: Float32Array, A: Float32Array, pts: Float32Array, genPts: Float32Array, st: LipToneState, gx0: number, gy0: number, gw: number, gh: number, mw: number): void {
  const N = gw * gh
  // 取色两边都只取下唇（往里收 4% 嘴宽，避开混着皮肤的轮廓边）：原片上唇又薄又淡，取得到的几乎全是下唇；
  // 生成的上唇厚、轮廓清楚，上下唇都取得到。下唇朝上受光、偏亮偏黄，上唇背光偏暗偏红，混在一起比，目标色就偏黄偏亮了
  const eo = new Float32Array(N)
  const eg = new Float32Array(N)
  lowerLip(pts, eo, gx0, gy0, gw, gh)
  lowerLip(genPts, eg, gx0, gy0, gw, gh)
  const re = Math.max(1, Math.round((mw * 0.04) / 1.7))
  boxBlur(eo, gw, gh, re)
  boxBlur(eg, gw, gh, re)
  const so = [0, 0, 0, 0, 0, 0]
  const sg = [0, 0, 0, 0, 0, 0]
  let no = 0
  let ng = 0
  for (let y = 0; y < gh; y += 1) {
    for (let x = 0; x < gw; x += 1) {
      const q = y * gw + x
      if (eo[q] > 0.97) {
        const p = ((gy0 + y) * W + gx0 + x) * 3
        for (let ch = 0; ch < 3; ch += 1) {
          so[ch] += rgb[p + ch]
          so[ch + 3] += rgb[p + ch] ** 2
        }
        no += 1
      }
      if (eg[q] > 0.97 && A[q] > 0.002) {
        for (let ch = 0; ch < 3; ch += 1) {
          sg[ch] += G[q * 3 + ch]
          sg[ch + 3] += G[q * 3 + ch] ** 2
        }
        ng += 1
      }
    }
  }
  // 改色的范围：生成的整个嘴唇（上下唇，挖掉口腔），羽化
  const tg = new Float32Array(N)
  lipTissue(genPts, tg, gx0, gy0, gw, gh)
  if (no >= 10 && ng >= 10) {
    const k = st.frames ? 0.3 : 1
    for (let ch = 0; ch < 3; ch += 1) {
      const mo = so[ch] / no
      const mg = sg[ch] / ng
      const vo = Math.max(1, so[ch + 3] / no - mo * mo)
      const vg = Math.max(1, sg[ch + 3] / ng - mg * mg)
      const gn = Math.min(1.1, Math.max(0.9, Math.sqrt(vo / vg)))
      // 新值 = 原片均值 + gn ×（生成值 − 生成均值）；均值最多挪 40 级
      const target = mg + Math.max(-40, Math.min(40, mo - mg))
      const bs = target - gn * mg
      st.gain[ch] = st.gain[ch] * (1 - k) + gn * k
      st.bias[ch] = st.bias[ch] * (1 - k) + bs * k
    }
    st.frames += 1
  }
  if (!st.frames) return
  boxBlur(tg, gw, gh, Math.max(1, Math.round((mw * 0.05) / 1.7)))
  for (let q = 0; q < N; q += 1) {
    const w = tg[q]
    if (w < 0.01 || A[q] <= 0.002) continue
    for (let ch = 0; ch < 3; ch += 1) {
      const v = G[q * 3 + ch]
      G[q * 3 + ch] = v + w * (v * (st.gain[ch] - 1) + st.bias[ch])
    }
  }
  upperLipMatch(rgb, W, G, A, pts, genPts, st, gx0, gy0, gw, gh, mw)
}

/** 上唇：外轮廓上半圈（61 → 291）+ 内轮廓上半圈倒回来 */
const UPPER_LIP = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191, 78]
const lumaOf = (r: number, g: number, b: number): number => 0.299 * r + 0.587 * g + 0.114 * b
/**
 * 上唇亮度（2026-12-09 修：浅肤色的人对完口型，上唇是一条深红的黑影）：
 * MuseTalk 画的上唇比下唇暗得多，原片上唇和下唇亮度差不多。按「原片 上唇 ÷ 下唇」的亮度比，把生成的上唇整体提亮 / 压暗到同样的比例
 * （原片上唇太薄取不到就按 0.92），倍数限制在 0.9–1.4，跨帧平滑（新的占 30%）。只动上唇本身，口腔不动。
 */
function upperLipMatch(rgb: Uint8Array, W: number, G: Float32Array, A: Float32Array, pts: Float32Array, genPts: Float32Array, st: LipToneState, gx0: number, gy0: number, gw: number, gh: number, mw: number): void {
  const N = gw * gh
  const poly = (p: Float32Array, idx: number[], out: Float32Array): void => {
    out.fill(0)
    fillPoly(idx.map((i): [number, number] => [p[i * 2], p[i * 2 + 1]]), out, gx0, gy0, gw, gh)
  }
  const ou = new Float32Array(N)
  const ol = new Float32Array(N)
  const gu = new Float32Array(N)
  const gl = new Float32Array(N)
  poly(pts, UPPER_LIP, ou)
  poly(pts, LOWER_LIP, ol)
  poly(genPts, UPPER_LIP, gu)
  poly(genPts, LOWER_LIP, gl)
  const mean = (mask: Float32Array, fromRgb: boolean): [number, number] => {
    let s = 0
    let n = 0
    for (let y = 0; y < gh; y += 1) {
      for (let x = 0; x < gw; x += 1) {
        const q = y * gw + x
        if (mask[q] < 0.99) continue
        if (!fromRgb && A[q] <= 0.002) continue
        const p = ((gy0 + y) * W + gx0 + x) * 3
        s += fromRgb ? lumaOf(rgb[p], rgb[p + 1], rgb[p + 2]) : lumaOf(G[q * 3], G[q * 3 + 1], G[q * 3 + 2])
        n += 1
      }
    }
    return [n ? s / n : 0, n]
  }
  const [yuo, nuo] = mean(ou, true)
  const [ylo, nlo] = mean(ol, true)
  const [yug, nug] = mean(gu, false)
  const [ylg, nlg] = mean(gl, false)
  st.upDiag = `原片上/下 ${yuo.toFixed(0)}/${ylo.toFixed(0)}（${nuo}/${nlo} 点） 生成上/下 ${yug.toFixed(0)}/${ylg.toFixed(0)}（${nug}/${nlg} 点）`
  if (nug < 8 || nlg < 8 || yug < 1) return
  const ratio = nuo >= 8 && nlo >= 8 && ylo > 1 ? Math.min(1.05, Math.max(0.8, yuo / ylo)) : 0.92
  const want = Math.min(1.6, Math.max(0.9, (ylg * ratio) / yug))
  const prev = st.upGain ?? 1
  const k = st.upGain === undefined ? 1 : 0.5
  st.upGain = prev * (1 - k) + want * k
  const f = st.upGain
  if (Math.abs(f - 1) < 0.01) return
  const tg = new Float32Array(N)
  poly(genPts, UPPER_LIP, tg)
  boxBlur(tg, gw, gh, Math.max(1, Math.round((mw * 0.05) / 1.7)))
  // 提亮之后，上唇里比平均暗的像素（MuseTalk 沿上唇轮廓画的那圈深红边）再往平均拉 45%，原片上唇没有这圈边
  const target = yug * f
  for (let q = 0; q < N; q += 1) {
    const w = Math.min(1, tg[q])
    if (w < 0.01 || A[q] <= 0.002) continue
    const s = 1 + (f - 1) * w
    for (let ch = 0; ch < 3; ch += 1) G[q * 3 + ch] = Math.min(255, G[q * 3 + ch] * s)
    const y = lumaOf(G[q * 3], G[q * 3 + 1], G[q * 3 + 2])
    if (y < target) {
      // 三个通道加同样的量（只提亮度、不改色相）；按通道乘会把暗红边推成纯红
      const add = Math.min(30, (target - y) * 0.45 * w)
      for (let ch = 0; ch < 3; ch += 1) G[q * 3 + ch] = Math.min(255, G[q * 3 + ch] + add)
    }
  }
}

export function pasteFace(rgb: Uint8Array, W: number, H: number, box: FaceBox, pts: Float32Array, gen: Float32Array, off: number, opts: PasteOptions): void {
  const grow = opts.grow ?? 1.04
  const feather = opts.feather ?? 0.035
  const P = (i: number): [number, number] => [pts[i * 2], pts[i * 2 + 1]]
  const cx = box.noseX
  const cy = box.noseY
  const poly = OVAL_LOWER.map((i): [number, number] => {
    const [x, y] = P(i)
    return [cx + (x - cx) * grow, cy + (y - cy) * grow]
  })
  const faceW = box.x2 - box.x1
  const faceH = box.y2 - box.y1
  const r = Math.max(1, Math.round(feather * faceW))
  const gx0 = Math.max(0, Math.floor(box.x1))
  const gy0 = Math.max(0, Math.floor(box.y1))
  const gx1 = Math.min(W - 1, Math.ceil(box.x2))
  const gy1 = Math.min(H - 1, Math.ceil(box.y2))
  const gw = gx1 - gx0 + 1
  const gh = gy1 - gy0 + 1
  if (gw < 4 || gh < 4) return
  const lipsOnly = opts.region === 'lips'
  // 张嘴幅度适配：生成的嘴绕口腔中心竖着放大（往外渐弱）；遮罩和嘴唇调色用放大后的生成嘴唇点
  const k0 = opts.openGain ?? 1
  const og = !opts.src && opts.genPts && Math.abs(k0 - 1) > 0.02 ? Math.min(1.9, Math.max(0.8, k0)) : 1
  /** 张嘴主要是下巴往下：口腔中心以下按满倍数放，以上只放 25%（上唇基本不动，唇的厚度也少变） */
  const kAt = (fy: number, kk: number): number => (fy >= ocy ? kk : 1 + (kk - 1) * 0.25)
  let genPts = opts.genPts ?? null
  let ocx = 0
  let ocy = 0
  let orx = 1
  let ory = 1
  if (og !== 1 && genPts) {
    const gp = genPts
    const g = (i: number): [number, number] => [gp[i * 2], gp[i * 2 + 1]]
    ocx = (g(61)[0] + g(291)[0]) / 2
    ocy = (g(13)[1] + g(14)[1]) / 2
    const gmw = Math.max(1, Math.abs(g(291)[0] - g(61)[0]))
    orx = gmw * 0.8
    ory = Math.max(1, Math.abs(g(17)[1] - g(0)[1]) * 1.15 + (box.y2 - box.y1) * 0.04)
    const scaled = Float32Array.from(gp)
    for (let k = 0; k < scaled.length; k += 2) {
      const e = Math.sqrt(((scaled[k] - ocx) / orx) ** 2 + ((scaled[k + 1] - ocy) / ory) ** 2)
      const kk = kAt(scaled[k + 1], 1 + (og - 1) * (1 - smooth(0.55, 1, e)))
      scaled[k + 1] = ocy + (scaled[k + 1] - ocy) * kk
    }
    genPts = scaled
  }
  const m = new Float32Array(gw * gh)
  if (lipsOnly) lipsMask(pts, genPts, m, gx0, gy0, gw, gh)
  else {
    fillPoly(poly, m, gx0, gy0, gw, gh)
    boxBlur(m, gw, gh, Math.max(1, Math.round(r / 1.7)))
  }

  // 嘴的范围
  let lx0 = Infinity
  let lx1 = -Infinity
  let ly0 = Infinity
  let ly1 = -Infinity
  for (const i of LIPS) {
    const [x, y] = P(i)
    lx0 = Math.min(lx0, x)
    lx1 = Math.max(lx1, x)
    ly0 = Math.min(ly0, y)
    ly1 = Math.max(ly1, y)
  }
  const mcx = (lx0 + lx1) / 2
  const mw = Math.max(1, lx1 - lx0)
  const lh = Math.max(1, ly1 - ly0)
  // 只换嘴和下巴：上沿在鼻底和上唇之间，下沿过下巴一点，左右比嘴角宽一截
  const noseBottom = P(2)[1]
  const eTop = noseBottom + (ly0 - noseBottom) * 0.35
  const eBot = P(152)[1] + faceH * 0.05
  const ecy = (eTop + eBot) / 2
  const erx = mw * 0.95
  const ery = Math.max(1, (eBot - eTop) / 2)
  const mouthOnly = opts.region === 'mouth'
  // 嘴唇附近（不叠原片纹理的地方）
  const lcy = (ly0 + ly1) / 2 + lh * 0.25
  const lrx = mw * 0.62
  const lry = lh * 0.5 + faceH * 0.05
  const lipW = (fx: number, fy: number): number => 1 - smooth(0.8, 1.25, Math.sqrt(((fx - mcx) / lrx) ** 2 + ((fy - lcy) / lry) ** 2))

  const yTop = (box.y1 + box.y2) / 2
  const shiftX = opts.shiftX ?? 0
  const sx = S / faceW
  const sy = S / faceH
  const plane = S * S
  const N = gw * gh
  const A = new Float32Array(N)
  const G = new Float32Array(N * 3)
  const ring = new Uint8Array(lipsOnly ? N : 0)
  for (let y = 0; y < gh; y += 1) {
    const fy = gy0 + y + 0.5
    const top = smooth(yTop - r, yTop + r, fy)
    if (top <= 0) continue
    const edgeY = Math.min(smooth(box.y1, box.y1 + r, fy), 1 - smooth(box.y2 - r, box.y2, fy))
    for (let x = 0; x < gw; x += 1) {
      const fx = gx0 + x + 0.5
      const edgeX = Math.min(smooth(box.x1, box.x1 + r, fx), 1 - smooth(box.x2 - r, box.x2, fx))
      let a = m[y * gw + x] * top * edgeY * edgeX
      if (mouthOnly && a > 0) a *= 1 - smooth(0.7, 1.15, Math.sqrt(((fx - mcx) / erx) ** 2 + ((fy - ecy) / ery) ** 2))
      const q = y * gw + x
      A[q] = a
      // 只换嘴唇时遮罩里几乎没有皮肤：调色改看嘴周一圈（嘴和下巴的椭圆里、嘴唇椭圆外），那里也要取生成图
      if (lipsOnly && top > 0.99 && a < 0.5) {
        const e = Math.sqrt(((fx - mcx) / erx) ** 2 + ((fy - ecy) / ery) ** 2)
        if (e < 0.85 && lipW(fx, fy) < 0.05) ring[q] = 1
      }
      if (a <= 0.002 && !ring[q]) continue
      if (opts.src) {
        const p = ((gy0 + y) * W + gx0 + x) * 3
        G[q * 3] = opts.src[p]
        G[q * 3 + 1] = opts.src[p + 1]
        G[q * 3 + 2] = opts.src[p + 2]
        continue
      }
      // 原画面像素 → 256 图坐标，双线性取生成图（整体挪 shiftX：生成的嘴对齐到原片的嘴）
      // 张嘴放大：这一点往口腔中心收（÷ 放大倍数）再取样，越靠近嘴心放得越多，离开嘴的范围就不动
      let fy2 = fy
      if (og !== 1) {
        const e = Math.sqrt(((fx - ocx) / orx) ** 2 + ((fy - ocy) / ory) ** 2)
        const kk = kAt(fy, 1 + (og - 1) * (1 - smooth(0.55, 1, e)))
        fy2 = ocy + (fy - ocy) / kk
      }
      const u = (fx - shiftX - box.x1) * sx - 0.5
      const v = (fy2 - box.y1) * sy - 0.5
      const iu = Math.max(0, Math.min(S - 2, Math.floor(u)))
      const iv = Math.max(0, Math.min(S - 2, Math.floor(v)))
      const du = Math.min(1, Math.max(0, u - iu))
      const dv = Math.min(1, Math.max(0, v - iv))
      const q00 = iv * S + iu
      for (let ch = 0; ch < 3; ch += 1) {
        const base = off + ch * plane
        const gv = (gen[base + q00] * (1 - du) + gen[base + q00 + 1] * du) * (1 - dv) + (gen[base + q00 + S] * (1 - du) + gen[base + q00 + S + 1] * du) * dv
        G[q * 3 + ch] = Math.min(255, Math.max(0, (gv / 2 + 0.5) * 255))
      }
    }
  }

  // 调色：皮肤区域（遮罩实心处、嘴附近挖掉）逐通道对齐均值 / 标准差
  const gain = [1, 1, 1]
  const bias = [0, 0, 0]
  if (opts.colorMatch !== false) {
    const so = [0, 0, 0, 0, 0, 0]
    const sg = [0, 0, 0, 0, 0, 0]
    let n = 0
    const rx = mw * 0.75
    const ry = lh * 0.75 + faceH * 0.08
    for (let y = 0; y < gh; y += 2) {
      for (let x = 0; x < gw; x += 2) {
        const q = y * gw + x
        if (lipsOnly) {
          // 只换嘴唇：按嘴周一圈皮肤（不贴回、只拿来比颜色）对齐
          if (!ring[q]) continue
        } else {
          if (A[q] < 0.9) continue
          if (((gx0 + x + 0.5 - mcx) / rx) ** 2 + ((gy0 + y + 0.5 - (ly0 + ly1) / 2) / ry) ** 2 < 1) continue
        }
        const p = ((gy0 + y) * W + gx0 + x) * 3
        for (let ch = 0; ch < 3; ch += 1) {
          so[ch] += rgb[p + ch]
          so[ch + 3] += rgb[p + ch] ** 2
          sg[ch] += G[q * 3 + ch]
          sg[ch + 3] += G[q * 3 + ch] ** 2
        }
        n += 1
      }
    }
    if (n > 50) {
      for (let ch = 0; ch < 3; ch += 1) {
        const mo = so[ch] / n
        const mg = sg[ch] / n
        const vo = Math.max(1, so[ch + 3] / n - mo * mo)
        const vg = Math.max(1, sg[ch + 3] / n - mg * mg)
        gain[ch] = Math.min(1.25, Math.max(0.8, Math.sqrt(vo / vg)))
        bias[ch] = mo - gain[ch] * mg
      }
    }
  }
  for (let q = 0; q < N; q += 1) {
    if (A[q] <= 0.002) continue
    for (let ch = 0; ch < 3; ch += 1) G[q * 3 + ch] = G[q * 3 + ch] * gain[ch] + bias[ch]
  }
  if (lipsOnly && genPts && opts.lipTone) lipToneMatch(rgb, W, G, A, opts.origLips ?? pts, genPts, opts.lipTone, gx0, gy0, gw, gh, mw)

  /**
   * 嘴唇本身（原片嘴唇 ∪ 生成嘴唇，各外扩 18% 嘴宽，羽化）：这里原片和生成的嘴形状不一样，
   * 原片的纹理（尤其唇线、张嘴时黑的口腔边）不能叠上来，局部肤色也不按原片拉——浅肤色的人这里一叠就是一圈黑影。
   */
  const L = new Float32Array(N)
  {
    const tmp = new Float32Array(N)
    const pad = { side: 0.18, up: 0.18, down: 0.22 }
    const ring2: Array<[number, number]> = []
    grownLips(opts.origLips ?? pts, ring2, pad)
    fillPoly(ring2, tmp, gx0, gy0, gw, gh)
    if (genPts) {
      const ring3: Array<[number, number]> = []
      grownLips(genPts, ring3, pad)
      fillPoly(ring3, tmp, gx0, gy0, gw, gh)
    }
    boxBlur(tmp, gw, gh, Math.max(1, Math.round(mw * 0.08)))
    for (let q = 0; q < N; q += 1) L[q] = Math.min(1, tmp[q])
  }
  const lipAt = (q: number, fx: number, fy: number): number => Math.max(L[q], lipW(fx, fy))

  /**
   * 局部肤色：全局调色对齐了均值 / 标准差，但 MuseTalk 在嘴周画的阴影和原片不一样（浅肤色上最明显，看着像嘴边一圈灰）。
   * 在嘴唇以外的皮肤上，用大半径的加权模糊比较原片和生成的亮度，把生成的低频亮度拉回原片（最多 ±40 级）。
   */
  if (opts.colorMatch !== false && !opts.src) {
    const R = Math.max(2, Math.round(faceW / 22))
    const num = new Float32Array(N)
    const den = new Float32Array(N)
    for (let y = 0; y < gh; y += 1) {
      for (let x = 0; x < gw; x += 1) {
        const q = y * gw + x
        if (A[q] < 0.3 || lipAt(q, gx0 + x + 0.5, gy0 + y + 0.5) > 0.05) continue
        const p = ((gy0 + y) * W + gx0 + x) * 3
        const yo = 0.299 * rgb[p] + 0.587 * rgb[p + 1] + 0.114 * rgb[p + 2]
        const yg = 0.299 * G[q * 3] + 0.587 * G[q * 3 + 1] + 0.114 * G[q * 3 + 2]
        num[q] = yo - yg
        den[q] = 1
      }
    }
    boxBlur(num, gw, gh, R)
    boxBlur(den, gw, gh, R)
    boxBlur(num, gw, gh, R)
    boxBlur(den, gw, gh, R)
    for (let y = 0; y < gh; y += 1) {
      for (let x = 0; x < gw; x += 1) {
        const q = y * gw + x
        if (A[q] <= 0.002 || den[q] < 0.04) continue
        const d = Math.max(-40, Math.min(40, num[q] / den[q])) * (1 - lipAt(q, gx0 + x + 0.5, gy0 + y + 0.5)) * Math.min(1, den[q] * 3)
        for (let ch = 0; ch < 3; ch += 1) G[q * 3 + ch] += d
      }
    }
  }

  // 纹理
  let Y0: Float32Array | null = null
  let B0: Float32Array | null = null
  let sigAdd = 0
  let BG: Float32Array | null = null
  let mu = 0
  let clampD = 0
  if (opts.texture !== false) {
    Y0 = new Float32Array(N)
    const YG = new Float32Array(N)
    for (let y = 0; y < gh; y += 1) {
      for (let x = 0; x < gw; x += 1) {
        const p = ((gy0 + y) * W + gx0 + x) * 3
        const q = y * gw + x
        Y0[q] = 0.299 * rgb[p] + 0.587 * rgb[p + 1] + 0.114 * rgb[p + 2]
        YG[q] = A[q] > 0.002 ? 0.299 * G[q * 3] + 0.587 * G[q * 3 + 1] + 0.114 * G[q * 3 + 2] : Y0[q]
      }
    }
    const rd = Math.max(1, Math.round(faceW / 120))
    B0 = Float32Array.from(Y0)
    BG = Float32Array.from(YG)
    boxBlur(B0, gw, gh, rd)
    boxBlur(BG, gw, gh, rd)
    /**
     * 自动适配这个人的皮肤纹理（2026-12-09 修：浅肤色的人嘴唇上多一层黑影）：
     * - 只在嘴唇以外的皮肤上量（lipAt 挖掉原片和生成的嘴唇）；
     * - 两遍：先量 RMS，再只用 3 倍 RMS 以内的点重量，唇线、鼻翼、胡子边这类强边不算「纹理」；
     * - 量出纹理的均值 mu 减掉：浅肤色上毛孔、胡茬是暗点，高频平均偏负，原来直接叠上去整块会变暗；
     * - 每个点的纹理限制在 ±2.5σ，强边不搬到生成的嘴周；
     * - 纹理按亮度比例叠（原片高频 ÷ 原片局部亮度 × 生成局部亮度），生成的皮肤亮 / 暗时纹理跟着变，不会在亮皮肤上压出一层灰。
     */
    const y0 = Y0
    const b0 = B0
    const bg = BG
    const pass = (limit: number): { s2: number; m: number; n: number; g2: number } => {
      let s2 = 0
      let m = 0
      let g2 = 0
      let n = 0
      for (let y = 0; y < gh; y += 1) {
        for (let x = 0; x < gw; x += 1) {
          const q = y * gw + x
          if (A[q] < 0.5 || lipAt(q, gx0 + x + 0.5, gy0 + y + 0.5) > 0.05) continue
          const d = y0[q] - b0[q]
          if (limit > 0 && Math.abs(d) > limit) continue
          s2 += d * d
          m += d
          g2 += (YG[q] - bg[q]) ** 2
          n += 1
        }
      }
      return { s2, m, n, g2 }
    }
    const p1 = pass(0)
    const rms1 = p1.n ? Math.sqrt(p1.s2 / p1.n) : 0
    const p2 = rms1 > 0 ? pass(rms1 * 3) : p1
    mu = p2.n ? p2.m / p2.n : 0
    const sigO = p2.n ? Math.sqrt(Math.max(0, p2.s2 / p2.n - mu * mu)) : 0
    const sigG = p2.n ? Math.sqrt(p2.g2 / p2.n) : 0
    clampD = sigO * 2.5
    sigAdd = Math.sqrt(Math.max(0, sigO * sigO - sigG * sigG))
  }
  // 每帧不同的高斯噪点（线性同余 + Box–Muller）
  let seed = (opts.seed ?? 1) >>> 0 || 1
  const rand = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const u = (seed + 1) / 4294967297
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const v = (seed + 1) / 4294967297
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
  }
  for (let y = 0; y < gh; y += 1) {
    for (let x = 0; x < gw; x += 1) {
      const q = y * gw + x
      const a = A[q]
      if (a <= 0.002) continue
      let add = 0
      if (Y0 && B0 && BG) {
        const lw = lipAt(q, gx0 + x + 0.5, gy0 + y + 0.5)
        const d = Math.max(-clampD, Math.min(clampD, Y0[q] - B0[q] - mu))
        const rel = (d / Math.max(24, B0[q])) * Math.max(24, BG[q])
        add = rel * (1 - lw) + rand() * sigAdd * lw * 0.8
      }
      const p = ((gy0 + y) * W + gx0 + x) * 3
      for (let ch = 0; ch < 3; ch += 1) {
        const val = Math.min(255, Math.max(0, G[q * 3 + ch] + add))
        rgb[p + ch] = Math.round(rgb[p + ch] * (1 - a) + val * a)
      }
    }
  }
}
