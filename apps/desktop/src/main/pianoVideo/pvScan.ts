/**
 * 视频扒谱的逐帧扫描：车道采样 → 相邻帧配准滚动量 → 投到卷帘坐标上投票 → 定音符。
 *
 * - **独占区采样**：白键音符块比键距宽（相邻两块会连成一片、中间没有缝），黑键块整块落在两侧白键块的覆盖范围里。
 *   所以白键只在「自己的块减去左右邻居能盖到的部分」里采样；黑键看左右两条窄边：
 *   左窄边只有它自己和左邻白键能盖到，左邻白键没亮而左窄边亮 = 黑键亮（右边同理）。
 * - **逐帧配准**：实测有的视频帧时间戳均匀、画面里的滚动却一帧 8px 一帧 10px 地跳，按匀速换算局部会差几十毫秒。
 *   相邻两帧只拿各车道的上下沿（音符头尾）配准 —— 长音条中段没有纵向信息，拿进来会配错（孔径问题）。
 * - **投票**：每帧每行的观测投到卷帘坐标 Y = S[k] + (判定线 − y) 上，一个音大约被几十帧看到，取多数票，粒子特效被压掉。
 *   卷帘坐标离开采样区之后就不会再有新票，当场定稿，所以识别过程中就能一个个推出已经定下来的音。
 *
 * 只用 Node 内置模块（跑在 worker 线程里）。
 */
import type { PianoVideoCalibration, PianoVideoNote } from '../../shared/pianoVideo'
import { PIANO_VIDEO_DEFAULT_VELOCITY } from '../../shared/pianoVideo'
import { openFrames } from '../sam/samFrames'
import { PvCancelled } from './pvShared'
import { initialSpeed, noteEdges, ScrollTracker } from './pvMotion'
import { maskFixedColors } from './pvAppearance'

type Zone = { a: number; b: number }

type LaneSampler = {
  midi: number
  black: boolean
  center: number
  /** 白键：独占区 */
  u: Zone | null
  /** 音块主体也要被覆盖，避免一束粒子或白键边缘在窄采样区形成假音。 */
  body: Zone | null
  /** 黑键：左窄边 / 右窄边 / 中心（两条窄边都太窄时兜底） */
  bl: Zone | null
  br: Zone | null
  c: Zone | null
  /** 黑键左右邻白键在车道数组里的下标（-1 = 画面外） */
  lw: number
  rw: number
}

export type ScanHooks = {
  isCancelled: () => boolean
  /** 节流由调用方做：这里每帧都调 */
  onFrame: (info: ScanFrameInfo) => void
  log: (message: string, data?: Record<string, unknown>) => void
}

export type ScanFrameInfo = {
  frame: number
  time: number
  scroll: number
  /** 这一帧新定稿的音 */
  notes: PianoVideoNote[]
  /** 这一帧各车道亮着的段：扁平 [midi, 卷帘下沿, 卷帘上沿, …]。要推进度时才调（现算） */
  liveRuns: () => number[]
}

export type ScanResult = {
  notes: PianoVideoNote[]
  frameTimes: number[]
  scroll: number[]
  registered: number
  hidden: number
}

/** 车道采样区：按标定结果里的车道中心和块半宽算 */
export function buildSamplers(cal: PianoVideoCalibration): LaneSampler[] {
  const lanes = cal.lanes
  const W = cal.width
  const margin = Math.max(1, Math.round(W / 960))
  const byMidi = new Map<number, number>()
  lanes.forEach((lane, i) => byMidi.set(lane.midi, i))
  const zone = (a: number, b: number): Zone | null => {
    const lo = Math.max(0, Math.ceil(a))
    const hi = Math.min(W, Math.floor(b))
    return hi - lo >= 2 ? { a: lo, b: hi } : null
  }
  return lanes.map((lane) => {
    const center = Math.max(0, Math.min(W - 1, Math.round(lane.cx)))
    const half = lane.black ? cal.blackHalf : cal.whiteHalf
    const body = zone(lane.cx - 0.75 * half, lane.cx + 0.75 * half)
    let lo = lane.cx - half
    let hi = lane.cx + half
    if (!lane.black) {
      for (const d of [-2, -1, 1, 2]) {
        const j = byMidi.get(lane.midi + d)
        if (j === undefined) continue
        const nb = lanes[j]
        const nh = nb.black ? cal.blackHalf : cal.whiteHalf
        if (nb.cx < lane.cx) lo = Math.max(lo, nb.cx + nh)
        else hi = Math.min(hi, nb.cx - nh)
      }
      // 两侧都有黑键时，独占区可能只剩 2～3 像素。先取消安全边距，再退到键中心。
      // 否则白键永远不亮，黑键的窄边会把同一个白键音认作两个相邻的升降音。
      const u = zone(lo + margin, hi - margin) ?? zone(lo, hi) ?? zone(lane.cx - 1.5, lane.cx + 1.5)
      return { midi: lane.midi, black: false, center, u, body, bl: null, br: null, c: null, lw: -1, rw: -1 }
    }
    const lw = byMidi.get(lane.midi - 1) ?? -1
    const rw = byMidi.get(lane.midi + 1) ?? -1
    // 左窄边：自己的左缘 → 右邻白块的左缘；右窄边：左邻白块的右缘 → 自己的右缘
    const bl = rw >= 0 ? zone(lo + margin, lanes[rw].cx - cal.whiteHalf - margin) : zone(lo + margin, lane.cx - margin)
    const br = lw >= 0 ? zone(lanes[lw].cx + cal.whiteHalf + margin, hi - margin) : zone(lane.cx + margin, hi - margin)
    return { midi: lane.midi, black: true, center, u: null, body, bl, br, c: zone(lane.cx - 2, lane.cx + 2), lw, rw }
  })
}

/** 归一化颜色差。明暗渐变和同色反光不应被当成另一块音符。 */
function colorDistance(rgb: Uint8Array, p: number, q: number): number {
  const a = Math.max(1, rgb[p], rgb[p + 1], rgb[p + 2])
  const b = Math.max(1, rgb[q], rgb[q + 1], rgb[q + 2])
  return Math.max(Math.abs(rgb[p] * b - rgb[q] * a), Math.abs(rgb[p + 1] * b - rgb[q + 1] * a),
    Math.abs(rgb[p + 2] * b - rgb[q + 2] * a)) / (a * b)
}

/**
 * 一帧（采样区那一条，rgb24，宽 W、高 rows）→ 每行每个车道亮不亮（rows × lanes）。
 * 只看采样区那些列，不算整帧的掩码。
 */
function occupancy(rgb: Uint8Array, W: number, rows: number, samplers: LaneSampler[], brightness: number, saturation: number, out: Uint8Array, whiteOn: Uint8Array, strict = false): void {
  const L = samplers.length
  const isOn = (rowOff: number, z: Zone | null): number => {
    if (!z) return 0
    let count = 0
    for (let x = z.a, p = rowOff + z.a * 3; x < z.b; x += 1, p += 3) {
      const r = rgb[p]
      const g = rgb[p + 1]
      const b = rgb[p + 2]
      const mx = r > g ? (r > b ? r : b) : g > b ? g : b
      if (mx <= brightness) continue
      const mn = r < g ? (r < b ? r : b) : g < b ? g : b
      if (saturation === 0 || (mx - mn) * 100 > saturation * mx) count += 1
    }
    return strict ? Number(count >= 0.8 * (z.b - z.a)) : Number(count * 2 > z.b - z.a)
  }
  for (let r = 0; r < rows; r += 1) {
    const rowOff = r * W * 3
    const o = r * L
    for (let l = 0; l < L; l += 1) {
      const s = samplers[l]
      if (!s.black) {
        const v = isOn(rowOff, s.u) && (!s.body || isOn(rowOff, s.body)) ? 1 : 0
        whiteOn[l] = v
        out[o + l] = v
      }
    }
    for (let l = 0; l < L; l += 1) {
      const s = samplers[l]
      if (!s.black) continue
      const left = s.lw >= 0 ? whiteOn[s.lw] : 0
      const right = s.rw >= 0 ? whiteOn[s.rw] : 0
      let v = 0
      let used = false
      if (s.bl && s.bl.b - s.bl.a >= 3) {
        used = true
        if (!left && isOn(rowOff, s.bl)) v = 1
      }
      if (!v && s.br && s.br.b - s.br.a >= 3) {
        used = true
        if (!right && isOn(rowOff, s.br)) v = 1
      }
      if (!used && !left && !right && isOn(rowOff, s.c)) v = 1
      // 两边白键同时按住时，窄边都不独占。只有中心连续一段颜色一致，且与两侧都有
      // 明确色差才认中间的黑键。单纯两块白键在交界处混色不能补出一个升降音。
      if (!v && left && right && s.body && isOn(rowOff, s.c)) {
        const a = rowOff + s.body.a * 3
        const b = rowOff + (s.body.b - 1) * 3
        const lc = rowOff + samplers[s.lw].center * 3
        const rc = rowOff + samplers[s.rw].center * 3
        const required = Math.max(2, Math.ceil((s.body.b - s.body.a) * 0.34))
        // 白键有时画在黑键上层，只露出半条。找连续色带，不能要求整条都有同一颜色。
        let run = 0
        for (let p = a; p <= b; p += 3) {
          if (Math.max(rgb[p], rgb[p + 1], rgb[p + 2]) <= brightness ||
            colorDistance(rgb, p, lc) <= 0.32 || colorDistance(rgb, p, rc) <= 0.32) { run = 0; continue }
          run = run && colorDistance(rgb, p, p - 3) < 0.17 ? run + 1 : 1
          if (run >= required) { v = 1; break }
        }
      }
      out[o + l] = v && (!s.body || isOn(rowOff, s.body)) ? 1 : 0
    }
    // 同键零间隔连奏有时只靠颜色分块。中心三列都要有清楚的色相突变，
    // 再交给多帧投票核实。值 2 仍然是亮行，不能参与滚动量的边缘配准。
    if (r > 0) {
      for (let l = 0; l < L; l++) {
        if (!out[o + l] || !out[o + l - L]) continue
        const x = samplers[l].center
        if (x < 1 || x + 1 >= W) continue
        const p = rowOff + 3 * x
        const q = p - 3 * W
        if (colorDistance(rgb, p, q) > 0.4 && colorDistance(rgb, p - 3, q - 3) > 0.35 &&
          colorDistance(rgb, p + 3, q + 3) > 0.35) out[o + l] = 2
      }
    }
  }
}

/** 在标定出来的黑键带取样。黑键之间应普遍比两边的黑键亮，整片星空、字幕和淡出不会满足这个规律。 */
function keyboardDetector(cal: PianoVideoCalibration, row: number): (rgb: Uint8Array) => boolean {
  if (row < 0) return () => true
  const xs = cal.lanes.filter(l => l.black).map(l => Math.round(l.cx)).filter(x => x >= 0 && x < cal.width)
  if (xs.length < 5) return () => true
  const base = row * cal.width * 3
  const light = (rgb: Uint8Array, x: number): number => {
    const i = base + 3 * x
    return (rgb[i] + 2 * rgb[i + 1] + rgb[i + 2]) / 4
  }
  return (rgb) => {
    let matches = 0
    for (let i = 1; i < xs.length; i += 1) {
      const a = xs[i - 1]
      const b = xs[i]
      if (light(rgb, (a + b) >> 1) - (light(rgb, a) + light(rgb, b)) / 2 >= 12) matches += 1
    }
    return matches >= Math.ceil((xs.length - 1) * 0.32)
  }
}

/**
 * 标定时用几帧连续的整帧画面（rgb24，cal.width × cal.height）量每帧滚动多少像素。量不出来返回 0。
 * 扫描开头音符少、配准拿不准时按它推算，片头那几个音才不会糊掉。
 */
export function estimateScrollPerFrame(frames: Uint8Array[], cal: PianoVideoCalibration): number {
  const samplers = buildSamplers(cal)
  const L = samplers.length
  const W = cal.width
  const top = Math.max(0, Math.round(cal.scanTop))
  const bottom = Math.min(cal.height, Math.round(cal.scanBottom))
  const rows = bottom - top
  if (!L || rows < 20 || frames.length < 2) return 0
  const occ = new Uint8Array(rows * L)
  const whiteOn = new Uint8Array(L)
  const edges = frames.map(rgb => {
    const strip = rgb.subarray(top * W * 3, bottom * W * 3)
    const input = cal.fixedColors ? new Uint8Array(strip) : strip
    maskFixedColors(input, W, top, rows, cal.fixedColors)
    occupancy(input, W, rows, samplers, cal.brightness, cal.saturation, occ, whiteOn)
    return noteEdges(occ, rows, L, Math.max(3, Math.round(cal.height / 180)))
  })
  return initialSpeed(edges, Math.floor(rows * 0.7))
}

export async function scanVideo(ffmpeg: string, file: string, cal: PianoVideoCalibration, hooks: ScanHooks): Promise<ScanResult> {
  // 保留垂直方向的每一行。高分辨率片源只缩横向，管道开销随键数而非 4K 宽度增长。
  const W = Math.min(cal.width, Math.ceil(cal.width * 18 / Math.max(1, cal.whiteWidth)))
  const scale = W / cal.width
  const sampling = scale === 1 ? cal : {
    ...cal,
    width: W,
    whiteHalf: cal.whiteHalf * scale,
    blackHalf: cal.blackHalf * scale,
    lanes: cal.lanes.map(l => ({ ...l, cx: l.cx * scale }))
  }
  const samplers = buildSamplers(sampling)
  const L = samplers.length
  if (!L) throw new Error('没有琴键车道，先重新标定')
  const top = Math.max(0, Math.round(cal.scanTop))
  const bottom = Math.min(cal.height, Math.round(cal.scanBottom))
  const rows = bottom - top
  if (rows < 20) throw new Error('采样区太矮（判定线太靠上？）')
  const hitY = cal.hitY
  const keyRow = cal.keyRow ?? -1
  const decodeHeight = Math.max(rows, keyRow + 1 - top)
  // 片段可能从演奏中间开始。只在默认采样区的开头补读靠近键盘的部分，
  // 这里每个位置只会被看到几次，要求横向覆盖更完整以排除击键粒子。
  const openingRows = hitY - bottom === Math.round(cal.height * 0.065)
    ? Math.max(rows, Math.min(decodeHeight, hitY - top - Math.round(cal.height * 0.016)))
    : rows
  const firstVisibleY = hitY - top - openingRows + 1
  const hasKeyboard = keyboardDetector(sampling, keyRow - top)
  const tracker = new ScrollTracker(cal.fps || 25, rows, cal.scrollPerFrame)
  let hidden = 0
  const minLen = Math.max(3, Math.round(cal.height / 270))

  // 卷帘坐标的投票环形缓冲：只要盖住「还会有新票」的那一段
  let R = 1
  while (R < openingRows * 2 + 256) R <<= 1
  const mask = R - 1
  const onCnt = new Uint16Array(R * L)
  const seamCnt = new Uint16Array(R * L)
  const seams = Array.from({ length: L }, (): number[] => [])
  const totCnt = new Uint16Array(R)
  const openStart = new Int32Array(L).fill(-1)
  const pSum = new Float64Array(L)
  const openingPeak = new Uint8Array(L)

  const occ = new Uint8Array(openingRows * L)
  const whiteOn = new Uint8Array(L)
  const notes: PianoVideoNote[] = []
  let fresh: PianoVideoNote[] = []
  let nextId = 1
  const frameTimes: number[] = []
  const scroll: number[] = []
  let S = 0
  let finalized = Number.NaN

  const finalizeRow = (Y: number): void => {
    const slot = Y & mask
    const tot = totCnt[slot]
    const o = slot * L
    for (let l = 0; l < L; l += 1) {
      const p = tot ? onCnt[o + l] / tot : 0
      const left = seamCnt[((Y - 1) & mask) * L + l]
      const here = seamCnt[o + l]
      const right = seamCnt[((Y + 1) & mask) * L + l]
      seamCnt[((Y - 1) & mask) * L + l] = 0
      if (p >= (tot < 8 ? 0.6 : 0.5)) {
        if (openStart[l] < 0) {
          openStart[l] = Y
          pSum[l] = 0
          seams[l].length = 0
        } else if (here >= left && here > right && left + here + right >= Math.max(4, tot * 0.62) &&
          Y - (seams[l].at(-1) ?? openStart[l]) >= minLen) {
          seams[l].push(Y)
        }
        pSum[l] += p
      } else if (openStart[l] >= 0) {
        const len = Y - openStart[l]
        const clipped = openStart[l] === firstVisibleY && openingRows > rows
        const early = openStart[l] <= hitY - bottom && openingRows > rows
        // 只有片头第一帧看到的短片段可能只是从旁边溢出的击键光，没有一个独立的亮中心。
        const fringe = clipped && len <= cal.whiteWidth * 0.4 && !openingPeak[l]
        const minPixels = early && !clipped ? Math.max(minLen, 0.025 * cal.scrollPerFrame * cal.fps) : minLen
        if (len >= minPixels && !fringe) {
          const note: PianoVideoNote = {
            id: nextId,
            midi: samplers[l].midi,
            // 从第一行就按住的键，原始起音可能在剪切点前。从片头恢复剩余时值。
            rollStart: clipped ? 0 : openStart[l],
            rollEnd: Y,
            start: Number.NaN,
            end: Number.NaN,
            velocity: PIANO_VIDEO_DEFAULT_VELOCITY,
            conf: Math.round((pSum[l] / len) * 1000) / 1000
          }
          for (const cut of seams[l]) {
            if (Y - cut < minLen) break
            const head = { ...note, rollEnd: cut }
            notes.push(head)
            fresh.push(head)
            note.id = ++nextId
            note.rollStart = cut
          }
          nextId += 1
          notes.push(note)
          fresh.push(note)
        }
        openStart[l] = -1
      }
      onCnt[o + l] = 0
    }
    totCnt[slot] = 0
  }

  const stream = openFrames({
    ffmpeg,
    file,
    fromSec: 0,
    maxFrames: 10_000_000,
    size: 0,
    crop: { x: 0, y: top, w: cal.width, h: decodeHeight },
    width: W,
    height: decodeHeight,
    fps: cal.fps
  })
  try {
    for (let k = 0; ; k += 1) {
      if (hooks.isCancelled()) throw new PvCancelled()
      const frame = await stream.next()
      if (!frame) break
      const visible = hasKeyboard(frame.rgb)
      if (visible && cal.fixedColors) maskFixedColors(frame.rgb, W, top, decodeHeight, cal.fixedColors, scale)
      const opening = S <= 2 * (hitY - bottom) && openingRows > rows
      const voteRows = opening ? openingRows : rows
      if (k === 0 && opening && visible) {
        const light = (x: number): number => {
          const p = 3 * ((openingRows - 1) * W + Math.max(0, Math.min(W - 1, Math.round(x))))
          return Math.max(frame.rgb[p], frame.rgb[p + 1], frame.rgb[p + 2])
        }
        sampling.lanes.forEach(({ cx, black }, i) => {
          const radius = (black ? sampling.blackHalf : sampling.whiteHalf) * 0.8
          const center = light(cx)
          openingPeak[i] = Number(center >= Math.min(light(cx - radius), light(cx + radius)) - 6)
        })
      }
      if (visible) occupancy(frame.rgb, W, voteRows, samplers, cal.brightness, cal.saturation, occ, whiteOn, opening)
      else {
        hidden += 1
        occ.fill(0)
      }
      S = tracker.next(frame.time, noteEdges(occ, rows, L, Math.max(3, Math.round(cal.height / 180))))
      frameTimes.push(frame.time)
      scroll.push(S)

      // 投票：第 r 行 → Y = round(S + hitY − (top + r))
      const base = S + hitY - top
      for (let r = 0; visible && r < voteRows; r += 1) {
        const Y = Math.round(base - r)
        const slot = Y & mask
        totCnt[slot] += 1
        const o = slot * L
        const q = r * L
        for (let l = 0; l < L; l += 1) {
          const v = occ[q + l]
          if (v) onCnt[o + l] += 1
          if (v === 2) seamCnt[((Y + 1) & mask) * L + l] += 1
        }
      }
      // 定稿：以后的帧只会投到更大的 Y 上（滚动只增不减），这之前的行不会再有新票
      const lowest = Math.round(base - (voteRows - 1))
      if (Number.isNaN(finalized)) finalized = lowest - 1
      const upto = lowest - 2 // 留一行给跨像素的色带边界投票
      for (let Y = finalized + 1; Y <= upto; Y += 1) finalizeRow(Y)
      if (upto > finalized) finalized = upto

      hooks.onFrame({
        frame: k,
        time: frame.time,
        scroll: S,
        notes: fresh,
        liveRuns: () => {
          const live: number[] = []
          for (let l = 0; l < L; l += 1) {
            let r0 = -1
            for (let r = 0; r <= rows; r += 1) {
              const on = r < rows && occ[r * L + l] !== 0
              if (on && r0 < 0) r0 = r
              else if (!on && r0 >= 0) {
                // 屏幕上 [top + r0, top + r) → 卷帘：上沿 = base − r0，下沿 = base − r。
                // 比最短音还矮的是粒子 / 块边缘的闪烁，预览里不画（投票本来也会把它们压掉）
                if (r - r0 >= minLen) live.push(samplers[l].midi, Math.round(base - r), Math.round(base - r0))
                r0 = -1
              }
            }
          }
          return live
        }
      })
      fresh = []
    }
  } finally {
    stream.close()
  }
  if (!frameTimes.length) throw new Error('一帧都没解出来，文件可能损坏或者不是视频')
  // 收尾：剩下的行全部定稿，再关掉还开着的段
  const last = Math.round(S + hitY - top) + 1
  for (let Y = finalized + 1; Y <= last + 1; Y += 1) finalizeRow(Y)
  notes.sort((a, b) => a.rollStart - b.rollStart || a.midi - b.midi)
  const registered = tracker.registered
  hooks.log('扫描完成', { 帧数: frameTimes.length, 无键盘: hidden, 配准成功: registered, 音符: notes.length, 最终滚动: Math.round(S) })
  return { notes, frameTimes, scroll, registered, hidden }
}

export { rollToSec } from '../../shared/pianoVideo'

/** 平均滚动速度（像素 / 秒）：首尾两帧之间 */
export function averageSpeed(scroll: number[], times: number[]): number {
  const n = scroll.length
  if (n < 2) return 0
  const dt = times[n - 1] - times[0]
  return dt > 0 ? (scroll[n - 1] - scroll[0]) / dt : 0
}
