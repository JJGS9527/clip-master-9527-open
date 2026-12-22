/**
 * 联网视频画面上「不是内容」的东西（纯计算：输入 ffmpeg 抽的灰度小图，不碰文件和进程，方便离线标定）。
 *
 * ## 为什么要有
 *
 * 用户的原话：「明明有审核，但是剪辑的时候都没有对素材的水印或非内容的文字水印进行处理，进行裁剪或模糊」。
 * 2026-10-12 那支希特勒纪录片里，British Pathé 的公鸡台标、AP 的「AP」角标、Kinolibrary 的「K」、
 * PublicDomainFootage 的网址水印和时间码全都原样上了成片 —— 之前的体检只查黑场、色板、片尾推荐，
 * 水印只有「片商名单里的几家底部裁 20%」这一条。
 *
 * ## 认三样
 *
 * 1. **边框**（letterbox / pillarbox）：两边（上下）对称的、几乎不随时间变、竖着（横着）几乎一个颜色的暗条。
 *    不只认纯黑：YouTube 上很多 4:3 档案片两边是 25→48 的灰色渐变（上传者自己垫的）。
 * 2. **叠上去的台标 / 水印 / 网址 / 时间码**：后期叠上去的东西**边缘一直在同一个位置、同一个方向**，周围的画面却在变。
 *    内容里的边缘随镜头移动、换镜头就变了。半透明台标的亮度跟着底下的画面变，但轮廓的梯度方向不变 ——
 *    所以看梯度的「方向一致性」，不看亮度。
 *    固定机位的空镜（人群、建筑）里内容边缘也几乎不动：要求框**周围一圈没有别的不动边缘**、而且画面确实在变，
 *    不满足就不认 —— 宁可漏掉，也不把画面内容抹掉。位置也要像台标：贴着四角或上下边。
 * 3. **烧进去的字幕 / 字条**：字一直在变、位置不变 —— 底部（顶部）一条有上下边界的「亮笔画」带子，多数帧里都在同一个高度。
 *
 * 画面中间的水印（CriticalPast 这类）只报告不自动处理：抹掉中间就毁了画面，该换一段。
 *
 * ## 标定（tmp-audit/overlay/scan.cjs，2026-10-12 那支片子的 16 段素材）
 *
 * AP / British Movietone（右上角「AP」）、British Pathé（右上角公鸡）、PublicDomainFootage（底部网址 + 右上时间码）都认出来；
 * 固定机位的人群、废墟航拍不出框。
 */

export type OverlayRect = { x: number; y: number; w: number; h: number }

export type OverlayBox = OverlayRect & {
  /** corner = 四角的台标；edge = 贴着上下边的文字（网址、频道名、时间码）；center = 画面中间（只报告） */
  place: 'corner' | 'edge' | 'center'
  /** 框里的边缘在多少帧里都在（0–1，越高越确定是叠上去的） */
  persist: number
  /** 框周围一圈画面的变化量（亮度时间标准差，0–255）：越大越能确定框里的东西不是画面内容 */
  ringMotion: number
}

export type OverlayScan = {
  /** 边框（占整幅的比例）；都是 0 = 没有 */
  bars: { left: number; right: number; top: number; bottom: number }
  /** 去掉边框以后的画面区域（归一化到整幅，0–1） */
  picture: OverlayRect
  /** 叠上去的台标 / 水印（归一化到 picture，0–1；已经留了余量） */
  boxes: OverlayBox[]
  /** 烧进去的字幕 / 字条：从下（上）边算起要裁掉的高度（占 picture 高度的比例），0 = 没有 */
  bottomBand: number
  topBand: number
  /** 画面整体的变化量（亮度时间标准差的中位数）：太小说明是固定机位空镜，叠加物认不出来 */
  motion: number
  notes: string[]
}

/** 梯度（中心差分）大于它算边缘：0–255 的灰度上，清楚的轮廓一般在 40 以上，胶片颗粒在 10 上下 */
const EDGE = 24

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const round3 = (v: number): number => Math.round(v * 1000) / 1000

function quantile(values: ArrayLike<number>, q: number): number {
  const sorted = Array.from(values).sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0
}

/**
 * 边框（像素，按小图算）。一列算边框：所有帧里亮度 90 分位都暗（≤ 64）、时间上几乎不变（中位标准差 ≤ 5）。
 * 灰色渐变的边常带一点上下暗角，竖着不一定一个颜色，所以不要求均匀；靠的是**交界处的突变**：
 * 边框最里面那一列往里两三列，亮度或变化量一下子跳上去（画面开始了）。暗的固定机位镜头是慢慢过渡的，跳不起来。
 * 从外往里连着的边框列数，左右要对称（台标放在边框里的那一侧会短一点，容差 2.5%）。
 */
function detectBars(frames: Uint8Array[], w: number, h: number, tsd: Float32Array): { left: number; right: number; top: number; bottom: number } {
  type LineStat = { p90: number; sd: number }
  const stat = (pick: (frame: Uint8Array) => number[], sdValues: number[]): LineStat => {
    let p90 = 0
    for (const frame of frames) p90 = Math.max(p90, quantile(pick(frame), 0.9))
    return { p90, sd: quantile(sdValues, 0.5) }
  }
  const ys = Array.from({ length: Math.ceil(h / 2) }, (_, k) => k * 2)
  const xs = Array.from({ length: Math.ceil(w / 2) }, (_, k) => k * 2)
  const cols = new Map<number, LineStat>()
  const rows = new Map<number, LineStat>()
  const col = (x: number): LineStat => {
    let hit = cols.get(x)
    if (!hit) {
      hit = stat((frame) => ys.map((y) => frame[y * w + x] ?? 0), ys.map((y) => tsd[y * w + x] ?? 0))
      cols.set(x, hit)
    }
    return hit
  }
  const row = (y: number): LineStat => {
    let hit = rows.get(y)
    if (!hit) {
      hit = stat((frame) => xs.map((x) => frame[y * w + x] ?? 0), xs.map((x) => tsd[y * w + x] ?? 0))
      rows.set(y, hit)
    }
    return hit
  }
  const isBar = (s: LineStat): boolean => s.p90 <= 64 && s.sd <= 5
  /** 从外往里数边框有几列（行），再核对交界处有没有突变 */
  const measure = (size: number, at: (k: number) => LineStat): number => {
    const max = Math.floor(size * 0.3)
    let k = 0
    let barP90 = 0
    let barSd = 0
    while (k < max && isBar(at(k))) {
      barP90 = Math.max(barP90, at(k).p90)
      barSd = Math.max(barSd, at(k).sd)
      k += 1
    }
    if (k < size * 0.03 || k >= max) return 0
    const inner = [at(k), at(k + 1), at(k + 2)]
    const jump = inner.some((s) => s.p90 >= barP90 + 40 || s.sd >= Math.max(6, barSd * 3))
    return jump ? k : 0
  }
  const l = measure(w, (k) => col(k))
  const r = measure(w, (k) => col(w - 1 - k))
  const t = measure(h, (k) => row(k))
  const b = measure(h, (k) => row(h - 1 - k))
  const sides = l > 0 && r > 0 && Math.abs(l - r) <= w * 0.025
  const caps = t > 0 && b > 0 && Math.abs(t - b) <= h * 0.025
  // 往里多收 1 个小图像素：缩小时边界会糊进一点边框的颜色
  return { left: sides ? l + 1 : 0, right: sides ? r + 1 : 0, top: caps ? t + 1 : 0, bottom: caps ? b + 1 : 0 }
}

/**
 * 去掉长直线上的 strict 像素：老胶片的片框边、画面里的门框 / 旗杆、边框交界，都是一条长长的不动直线，
 * 膨胀以后会和旁边的台标连成一大块（台标就因为「太大」被丢掉）。竖线 = 一列里连着很长、梯度基本横向。
 */
function dropLongLines(strict: Uint8Array, sgx: Float32Array, sgy: Float32Array, w: number, rect: Rect): void {
  // 台标自己的竖笔画 / 底框边一般不到画面高度的 18%（AP 的黑底框约 16%），片框边、旗杆、边框交界长得多
  const minV = Math.max(8, Math.round((rect.y1 - rect.y0) * 0.2))
  const minH = Math.max(8, Math.round((rect.x1 - rect.x0) * 0.2))
  const vertical = (i: number): boolean => Math.abs(sgx[i] ?? 0) > 2 * Math.abs(sgy[i] ?? 0)
  const horizontal = (i: number): boolean => Math.abs(sgy[i] ?? 0) > 2 * Math.abs(sgx[i] ?? 0)
  const kill: number[] = []
  for (let x = rect.x0; x < rect.x1; x += 1) {
    let run: number[] = []
    for (let y = rect.y0; y <= rect.y1; y += 1) {
      // 允许左右偏 1 像素（胶片抖动 / 缩放的锯齿）
      const hit = y < rect.y1 ? [x, x - 1, x + 1].map((xx) => y * w + xx).find((i) => i >= 0 && strict[i] && vertical(i)) : undefined
      if (hit !== undefined) run.push(hit)
      else {
        if (run.length >= minV) kill.push(...run)
        run = []
      }
    }
  }
  for (let y = rect.y0; y < rect.y1; y += 1) {
    let run: number[] = []
    for (let x = rect.x0; x <= rect.x1; x += 1) {
      const hit = x < rect.x1 ? [y, y - 1, y + 1].map((yy) => yy * w + x).find((i) => i >= 0 && strict[i] && horizontal(i)) : undefined
      if (hit !== undefined) run.push(hit)
      else {
        if (run.length >= minH) kill.push(...run)
        run = []
      }
    }
  }
  for (const i of kill) strict[i] = 0
}

type Rect = { x0: number; y0: number; x1: number; y1: number }
type Component = Rect & { count: number; bins: number[]; freq: number }

/**
 * 一帧里贴着下（上）边的一行字：一段连续的行（高 2%–12%），每行「亮笔画边缘」（亮度跳变 ≥ 70、亮的一侧 ≥ 180）
 * 够多，而且这段的上下紧挨着的几行明显没有（字有上下边界；地面、人群、雪地那种纹理是连成一大片的）。
 * 返回这一帧里字所在的行（k = 离边缘几行），没有就空。
 */
function textRowsInFrame(px: Uint8Array, w: number, rect: Rect, side: 'bottom' | 'top', zone: number): number[] {
  const x0 = rect.x0 + Math.round((rect.x1 - rect.x0) * 0.05)
  const x1 = rect.x1 - Math.round((rect.x1 - rect.x0) * 0.05)
  const width = Math.max(1, x1 - x0 - 2)
  const ph = rect.y1 - rect.y0
  const density: number[] = []
  for (let k = 0; k < zone; k += 1) {
    const y = side === 'bottom' ? rect.y1 - 1 - k : rect.y0 + k
    let hits = 0
    for (let x = x0 + 1; x < x1 - 1; x += 1) {
      const a = px[y * w + x - 1] ?? 0
      const b = px[y * w + x + 1] ?? 0
      if (Math.abs(a - b) >= 70 && Math.max(a, b) >= 180) hits += 1
    }
    density.push(hits / width)
  }
  const minH = Math.max(2, Math.round(ph * 0.02))
  const maxH = Math.max(minH + 1, Math.round(ph * 0.12))
  const out: number[] = []
  let k = 0
  while (k < zone) {
    if ((density[k] ?? 0) < 0.05) {
      k += 1
      continue
    }
    let end = k
    while (end + 1 < zone && (density[end + 1] ?? 0) >= 0.03) end += 1
    const runH = end - k + 1
    let sum = 0
    for (let i = k; i <= end; i += 1) sum += density[i] ?? 0
    const mean = sum / runH
    // 上下各看 2 行：要明显比字所在的行干净
    const around = [k - 1, k - 2, end + 1, end + 2].filter((i) => i >= 0 && i < zone).map((i) => density[i] ?? 0)
    const quiet = around.every((value) => value < mean * 0.35)
    // 贴着边缘的那一侧可以没有（字幕紧贴画面下沿的少见，但滚动字条常这样）
    if (runH >= minH && runH <= maxH && mean >= 0.07 && quiet) for (let i = k; i <= end; i += 1) out.push(i)
    k = end + 1
  }
  return out
}

/**
 * 多数帧（≥ 40%）在同一个高度都有一行字 → 字带；返回从边缘算起要裁掉的比例（含余量），0 = 没有。
 * 字带那几行在时间上得有变化（字幕换句、底下的画面在动）：一张从头到尾不动的字卡（老新闻片的插卡字幕）是内容，不裁。
 */
function detectBand(frames: Uint8Array[], w: number, rect: Rect, side: 'bottom' | 'top', tsd: Float32Array): number {
  const ph = rect.y1 - rect.y0
  if (ph < 40 || frames.length < 6) return 0
  const zone = Math.round(ph * (side === 'bottom' ? 0.3 : 0.22))
  const hits = new Uint16Array(zone)
  for (const px of frames) for (const k of textRowsInFrame(px, w, rect, side, zone)) hits[k] = (hits[k] ?? 0) + 1
  let far = -1
  let near = -1
  for (let k = 0; k < zone; k += 1) {
    if ((hits[k] ?? 0) < frames.length * 0.4) continue
    far = k
    if (near < 0) near = k
  }
  if (far < 0) return 0
  const changes: number[] = []
  for (let k = near; k <= far; k += 1) {
    const y = side === 'bottom' ? rect.y1 - 1 - k : rect.y0 + k
    for (let x = rect.x0; x < rect.x1; x += 2) changes.push(tsd[y * w + x] ?? 0)
  }
  if (quantile(changes, 0.5) < 6) return 0
  // 字最靠里的一行 + 余量（字的上沿、描边、阴影）
  const cutRows = far + 1 + Math.max(2, Math.round(ph * 0.025))
  return round3(clamp(cutRows / ph, 0, side === 'bottom' ? 0.3 : 0.22))
}

/**
 * frames：N 帧灰度小图（w×h，行优先），**均匀分布在整段素材里**（帧越分散越好认：换过镜头的地方，内容的边缘全变了，
 * 叠上去的还在原地）。至少 6 帧。
 *
 * hints：已知这个频道的台标在哪（归一化到去掉边框的画面，见 footageOverlay.CHANNEL_LOGOS）。固定机位的镜头里
 * 光看画面分不出台标和内容，但知道「British Pathé 的公鸡就在右上角」：落在提示框里、每帧都在的边缘就直接认，
 * 不再要求周围的画面在变，框按提示框补全（台标只认出一半时也整块抹掉）。提示框里没有不动的边缘就不抹（这条上传可能没加台标）。
 * debug：标定用，逐个候选写下取舍理由。
 */
export function scanOverlays(frames: Uint8Array[], w: number, h: number, options: { debug?: string[]; hints?: OverlayRect[] } = {}): OverlayScan {
  const debug = options.debug
  const hints = options.hints ?? []
  const notes: string[] = []
  const n = frames.length
  const none: OverlayScan = {
    bars: { left: 0, right: 0, top: 0, bottom: 0 },
    picture: { x: 0, y: 0, w: 1, h: 1 },
    boxes: [],
    bottomBand: 0,
    topBand: 0,
    motion: 0,
    notes
  }
  if (n < 6 || w < 32 || h < 24) {
    notes.push('抽到的画面太少，没查水印')
    return none
  }
  const N = w * h
  // 亮度的时间均值 / 标准差（整幅：边框也要用）
  const sI = new Float32Array(N)
  const sI2 = new Float32Array(N)
  for (const px of frames) {
    for (let i = 0; i < N; i += 1) {
      const v = px[i] ?? 0
      sI[i] = (sI[i] ?? 0) + v
      sI2[i] = (sI2[i] ?? 0) + v * v
    }
  }
  const tsd = new Float32Array(N)
  for (let i = 0; i < N; i += 1) {
    const mean = (sI[i] ?? 0) / n
    tsd[i] = Math.sqrt(Math.max(0, (sI2[i] ?? 0) / n - mean * mean))
  }
  const bars = detectBars(frames, w, h, tsd)
  const rect: Rect = { x0: bars.left, y0: bars.top, x1: w - bars.right, y1: h - bars.bottom }
  const pw = rect.x1 - rect.x0
  const ph = rect.y1 - rect.y0
  const picture = { x: round3(rect.x0 / w), y: round3(rect.y0 / h), w: round3(pw / w), h: round3(ph / h) }
  const barsOut = { left: round3(bars.left / w), right: round3(bars.right / w), top: round3(bars.top / h), bottom: round3(bars.bottom / h) }
  if (pw < 32 || ph < 24) return { ...none, bars: barsOut, picture }

  // 梯度累计：方向一致性 = |Σg| / Σ|g|（1 = 每帧方向都一样）
  const sgx = new Float32Array(N)
  const sgy = new Float32Array(N)
  const smag = new Float32Array(N)
  const cnt = new Uint16Array(N)
  for (const px of frames) {
    for (let y = rect.y0 + 1; y < rect.y1 - 1; y += 1) {
      for (let x = rect.x0 + 1; x < rect.x1 - 1; x += 1) {
        const i = y * w + x
        const gx = (px[i + 1] ?? 0) - (px[i - 1] ?? 0)
        const gy = (px[i + w] ?? 0) - (px[i - w] ?? 0)
        const mag = Math.hypot(gx, gy)
        sgx[i] = (sgx[i] ?? 0) + gx
        sgy[i] = (sgy[i] ?? 0) + gy
        smag[i] = (smag[i] ?? 0) + mag
        if (mag > EDGE) cnt[i] = (cnt[i] ?? 0) + 1
      }
    }
  }
  // loose：不动的边缘（内容里的也算）；strict：数字叠加那种「每一帧都在、方向一点不差」的
  const loose = new Uint8Array(N)
  const strict = new Uint8Array(N)
  const tsdList: number[] = []
  for (let y = rect.y0; y < rect.y1; y += 1) {
    for (let x = rect.x0; x < rect.x1; x += 1) {
      const i = y * w + x
      if ((x & 1) === 0 && (y & 1) === 0) tsdList.push(tsd[i] ?? 0)
      const vec = Math.hypot(sgx[i] ?? 0, sgy[i] ?? 0)
      const coh = (smag[i] ?? 0) > 0 ? vec / (smag[i] ?? 1) : 0
      const freq = (cnt[i] ?? 0) / n
      if (freq >= 0.75 && coh >= 0.7 && vec / n >= EDGE * 0.7) loose[i] = 1
      if (freq >= 0.95 && coh >= 0.88 && vec / n >= EDGE) strict[i] = 1
    }
  }
  const motion = Math.round(quantile(tsdList, 0.5) * 10) / 10
  dropLongLines(strict, sgx, sgy, w, rect)

  // 连通块（strict 像素，横向多膨胀一点，把一个词里的字母连成一块）
  const grown = new Uint8Array(N)
  for (let y = rect.y0; y < rect.y1; y += 1) {
    for (let x = rect.x0; x < rect.x1; x += 1) {
      if (!strict[y * w + x]) continue
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -3; dx <= 3; dx += 1) {
          const xx = x + dx
          const yy = y + dy
          if (xx >= rect.x0 && xx < rect.x1 && yy >= rect.y0 && yy < rect.y1) grown[yy * w + xx] = 1
        }
      }
    }
  }
  const seen = new Uint8Array(N)
  const comps: Component[] = []
  const stack: number[] = []
  for (let y = rect.y0; y < rect.y1; y += 1) {
    for (let x = rect.x0; x < rect.x1; x += 1) {
      const start = y * w + x
      if (!grown[start] || seen[start]) continue
      const comp: Component = { x0: w, y0: h, x1: -1, y1: -1, count: 0, bins: [0, 0, 0, 0], freq: 0 }
      seen[start] = 1
      stack.push(start)
      while (stack.length) {
        const i = stack.pop() as number
        const cx = i % w
        const cy = (i - cx) / w
        if (strict[i]) {
          comp.x0 = Math.min(comp.x0, cx)
          comp.x1 = Math.max(comp.x1, cx)
          comp.y0 = Math.min(comp.y0, cy)
          comp.y1 = Math.max(comp.y1, cy)
          comp.count += 1
          comp.freq += (cnt[i] ?? 0) / n
          // 梯度方向分 4 档（0° / 45° / 90° / 135°）：字和图形各个方向都有，直线（边框交界、画框）只有一档
          const folded = ((Math.atan2(sgy[i] ?? 0, sgx[i] ?? 0) % Math.PI) + Math.PI) % Math.PI
          const bin = Math.round(folded / (Math.PI / 4)) % 4
          comp.bins[bin] = (comp.bins[bin] ?? 0) + 1
        }
        for (const next of [i - 1, i + 1, i - w, i + w]) {
          if (next < 0 || next >= N || seen[next] || !grown[next]) continue
          if (Math.abs((next % w) - cx) > 1) continue
          seen[next] = 1
          stack.push(next)
        }
      }
      if (comp.count) comps.push(comp)
    }
  }

  // 筛：大小、密度、方向、周围有没有别的不动边缘、周围的画面在不在变
  type Cand = Component & { ring: number; ringLoose: number; hint?: Rect }
  const cands: Cand[] = []
  const lowMotion = motion < 6
  // 提示框换成小图像素（去掉边框以后的画面坐标）
  const hintRects: Rect[] = hints.map((hint) => ({
    x0: rect.x0 + Math.floor(hint.x * pw),
    y0: rect.y0 + Math.floor(hint.y * ph),
    x1: rect.x0 + Math.ceil((hint.x + hint.w) * pw) - 1,
    y1: rect.y0 + Math.ceil((hint.y + hint.h) * ph) - 1
  }))
  /** 候选的外框有一半以上落在某个提示框里 */
  const hintOf = (comp: Rect): Rect | undefined =>
    hintRects.find((hint) => {
      const ix = Math.min(comp.x1, hint.x1) - Math.max(comp.x0, hint.x0) + 1
      const iy = Math.min(comp.y1, hint.y1) - Math.max(comp.y0, hint.y0) + 1
      return ix > 0 && iy > 0 && ix * iy >= (comp.x1 - comp.x0 + 1) * (comp.y1 - comp.y0 + 1) * 0.5
    })
  for (const comp of comps) {
    const bw = comp.x1 - comp.x0 + 1
    const bh = comp.y1 - comp.y0 + 1
    const where = `(${((comp.x0 - rect.x0) / pw).toFixed(2)},${((comp.y0 - rect.y0) / ph).toFixed(2)} ${(bw / pw).toFixed(2)}×${(bh / ph).toFixed(2)})`
    const reject = (why: string): void => {
      if (debug && comp.count >= 6) debug.push(`✗ ${where} n=${comp.count} ${why}`)
    }
    const hint = hintOf(comp)
    if (comp.count < 8 || bw < 3 || bh < 3) {
      reject('太小')
      continue
    }
    // 一行字（网址）最宽可以横跨大半个画面；台标（公鸡 + 「BRITISH PATHÉ」两行字）高到画面的 26%
    const lineLike = bh <= ph * 0.12 && bw <= pw * 0.85
    if (!(bw <= pw * 0.3 && bh <= ph * 0.3) && !lineLike) {
      reject('太大')
      continue
    }
    const density = comp.count / (bw * bh)
    if (density < (hint ? 0.08 : 0.1)) {
      reject(`太稀 ${density.toFixed(2)}`)
      continue
    }
    if (comp.bins.filter((value) => value >= comp.count * 0.12).length < 2) {
      reject('只有一个方向（直线）')
      continue
    }
    if (hint) {
      // 已知台标的位置：每帧都在的边缘就认，不看周围（固定机位的镜头里周围也不动）
      if (comp.count >= 20 && comp.freq / comp.count >= 0.95) {
        if (debug) debug.push(`✓ ${where} n=${comp.count} 落在已知台标的位置`)
        cands.push({ ...comp, ring: 0, ringLoose: 0, hint })
      } else reject('落在已知台标的位置，但不动的边缘太少')
      continue
    }
    const m = Math.max(3, Math.round(Math.max(Math.min(bw, pw * 0.15), bh) * 0.6))
    let ringSum = 0
    let ringN = 0
    let ringLooseN = 0
    for (let y = Math.max(rect.y0, comp.y0 - m); y <= Math.min(rect.y1 - 1, comp.y1 + m); y += 1) {
      for (let x = Math.max(rect.x0, comp.x0 - m); x <= Math.min(rect.x1 - 1, comp.x1 + m); x += 1) {
        if (x >= comp.x0 - 1 && x <= comp.x1 + 1 && y >= comp.y0 - 1 && y <= comp.y1 + 1) continue
        const i = y * w + x
        if (grown[i]) continue
        ringSum += tsd[i] ?? 0
        if (loose[i]) ringLooseN += 1
        ringN += 1
      }
    }
    const ring = ringN ? ringSum / ringN : 0
    const ringLoose = ringN ? ringLooseN / ringN : 1
    const persist = comp.freq / comp.count
    // 每一帧都在（数字叠加）、周围又干干净净没有别的不动边缘：暗场景里周围变化小一点也认
    const sure = persist >= 0.99 && ringLoose <= 0.01 && comp.count >= 60
    const needRing = lowMotion ? 20 : sure ? 8 : 12
    const needQuiet = lowMotion ? 0.03 : 0.06
    if (ring < needRing) {
      reject(`周围画面不怎么变 ${ring.toFixed(1)}（周围不动边缘 ${ringLoose.toFixed(3)}，一直在 ${persist.toFixed(3)}）`)
      continue
    }
    if (ringLoose > needQuiet) {
      reject(`周围也有不动的边缘 ${ringLoose.toFixed(3)}（固定机位的内容）`)
      continue
    }
    if (debug) debug.push(`✓ ${where} n=${comp.count} 密度 ${density.toFixed(2)} 周围变化 ${ring.toFixed(1)} 周围不动边缘 ${ringLoose.toFixed(3)}`)
    cands.push({ ...comp, ring, ringLoose })
  }

  // 挨得很近的合成一块（台标的图形和下面的字、时间码的几段数字）
  const merged: Cand[] = []
  for (const cand of cands.sort((a, b) => b.count - a.count)) {
    const gap = Math.max(4, Math.round(Math.min(pw, ph) * 0.02))
    const host = merged.find((box) => cand.x0 <= box.x1 + gap && cand.x1 >= box.x0 - gap && cand.y0 <= box.y1 + gap && cand.y1 >= box.y0 - gap)
    if (!host) {
      merged.push({ ...cand, bins: [...cand.bins] })
      continue
    }
    host.ring = (host.ring * host.count + cand.ring * cand.count) / (host.count + cand.count)
    host.hint = host.hint ?? cand.hint
    host.freq += cand.freq
    host.count += cand.count
    host.x0 = Math.min(host.x0, cand.x0)
    host.y0 = Math.min(host.y0, cand.y0)
    host.x1 = Math.max(host.x1, cand.x1)
    host.y1 = Math.max(host.y1, cand.y1)
  }

  const boxes: OverlayBox[] = []
  for (const box of merged) {
    const bw = box.x1 - box.x0 + 1
    const bh = box.y1 - box.y0 + 1
    // 余量：台标常带发光 / 阴影，时间码的末位数字在变（不一定每帧都是边缘），小图上一两个像素就是原片十来个像素
    const padX = Math.max(2, Math.round(bw * 0.12))
    const padY = Math.max(2, Math.round(bh * 0.25))
    // 已知台标：按提示框补全（只认出公鸡、没认出下面那行字时也整块抹掉）
    let x0 = Math.max(rect.x0, box.x0 - padX)
    let y0 = Math.max(rect.y0, box.y0 - padY)
    let x1 = Math.min(rect.x1, box.x1 + 1 + padX)
    let y1 = Math.min(rect.y1, box.y1 + 1 + padY)
    if (box.hint) {
      x0 = Math.max(rect.x0, Math.min(x0, box.hint.x0))
      y0 = Math.max(rect.y0, Math.min(y0, box.hint.y0))
      x1 = Math.min(rect.x1, Math.max(x1, box.hint.x1 + 1))
      y1 = Math.min(rect.y1, Math.max(y1, box.hint.y1 + 1))
    }
    const nx = (x0 - rect.x0) / pw
    const ny = (y0 - rect.y0) / ph
    const nw = (x1 - x0) / pw
    const nh = (y1 - y0) / ph
    const nearH = Math.min(ny, 1 - ny - nh)
    const nearV = Math.min(nx, 1 - nx - nw)
    const persist = box.freq / Math.max(1, box.count)
    // 一行字（网址、频道名）：PublicDomainFootage 的网址压在 68%–80% 的高度，离底边有 20%，也算贴边
    const line = nw >= 0.22 && nh <= 0.14
    const cy = ny + nh / 2
    const place: OverlayBox['place'] =
      nearH <= 0.15 && nearV <= 0.25 && nw <= 0.3 ? 'corner' : nearH <= 0.2 || nearV <= 0.06 || (line && (cy >= 0.62 || cy <= 0.38)) ? 'edge' : 'center'
    // 中间的只报「一行字」那种（CriticalPast 横在画面中间的字），还要证据很足：话筒、灯这类不动的小物件
    // 在演讲镜头里也满足「每帧都在、周围在动」，报错了会让模型把好素材换掉
    if (place === 'center' && !(line && persist >= 0.97 && box.ring >= 15 && box.ringLoose <= 0.02)) {
      if (debug) debug.push(`✗ 中间的候选不像水印字，不报 (${nx.toFixed(2)},${ny.toFixed(2)} ${nw.toFixed(2)}×${nh.toFixed(2)})`)
      continue
    }
    boxes.push({ x: round3(nx), y: round3(ny), w: round3(nw), h: round3(nh), place, persist: round3(persist), ringMotion: Math.round(box.ring * 10) / 10 })
  }
  boxes.sort((a, b) => b.w * b.h - a.w * a.h)
  if (boxes.length > 4) {
    notes.push(`认出 ${boxes.length} 处不动的叠加物，只处理最大的 4 处`)
    boxes.length = 4
  }
  if (!boxes.length && lowMotion) notes.push('画面几乎不动（固定机位），认不出叠上去的台标；放上去后 capture_preview 看一眼')

  const bottomBand = detectBand(frames, w, rect, 'bottom', tsd)
  const topBand = detectBand(frames, w, rect, 'top', tsd)
  return { bars: barsOut, picture, boxes, bottomBand, topBand, motion, notes }
}

/**
 * 按体检结果决定怎么处理（纯计算，像素坐标按**去掉边框以后**的画面算）：
 * - 边框：裁掉；
 * - 四角的台标、短的贴边水印：抹掉（removelogo 用周围的像素补上，比糊一块马赛克自然）；
 * - 长条的贴边文字（网址、频道名）和烧进去的字幕 / 字条：保持画幅比例放大，把那一条推出画面（两边跟着裁一点）；
 *   抹一长条会留下一道很显眼的糊痕，放大 15%–25% 看不出来；
 * - 中间的水印：不动，只报告。
 */
export type OverlayPlan = {
  /** 去边框的裁切（原片像素），null = 不裁 */
  crop: { x: number; y: number; w: number; h: number } | null
  /** 要抹掉的框（去边框以后的像素坐标，偶数对齐） */
  erase: Array<{ x: number; y: number; w: number; h: number; place: OverlayBox['place'] }>
  /** 保持比例放大的裁切（去边框以后的像素），null = 不裁；放回原尺寸由调用方 scale */
  bandCrop: { x: number; y: number; w: number; h: number } | null
  /** 上下各裁掉了画面高度的多少（0–1，0 = 没裁） */
  cut: { bottom: number; top: number }
  /** 画面中间的水印（只报告） */
  center: OverlayBox[]
  notes: string[]
}

/** 上下加起来最多裁掉这么多（再多画面就太糊、主体也可能被裁掉，剩下的用抹的） */
const MAX_BAND = 0.3

/**
 * keepBars：不裁边框、分辨率不变（已经上了时间线的素材换文件用：位置、缩放都是按原尺寸算的）。
 * 这时框换算到整幅的像素；上下有边框（letterbox）时不裁字带（字带的比例是按去掉边框的画面算的）。
 */
export function planOverlayFix(scan: OverlayScan, width: number, height: number, options: { keepBars?: boolean } = {}): OverlayPlan {
  const even = (value: number): number => Math.max(0, Math.round(value / 2) * 2)
  const notes: string[] = []
  const hasBars = scan.picture.w < 0.995 || scan.picture.h < 0.995
  const keepBars = options.keepBars === true
  const crop =
    hasBars && !keepBars
      ? { x: even(scan.picture.x * width), y: even(scan.picture.y * height), w: even(scan.picture.w * width), h: even(scan.picture.h * height) }
      : null
  // 框的坐标系：去掉边框以后的画面（keepBars 时是整幅里的那块画面）
  const offX = keepBars ? scan.picture.x * width : 0
  const offY = keepBars ? scan.picture.y * height : 0
  const pw = crop?.w ?? (keepBars ? scan.picture.w * width : width)
  const ph = crop?.h ?? (keepBars ? scan.picture.h * height : height)
  const frameW = crop?.w ?? width
  const frameH = crop?.h ?? height
  if (crop) notes.push('去掉了画面两边 / 上下的边框')
  const bandsAllowed = !(keepBars && scan.picture.h < 0.995)
  let bottom = bandsAllowed && scan.bottomBand >= 0.04 ? scan.bottomBand : 0
  let top = bandsAllowed && scan.topBand >= 0.04 ? scan.topBand : 0
  const dynamicBand = { bottom: bottom > 0, top: top > 0 }
  // 长条的贴边文字（网址、频道名）：能并进上下的裁切（≤ 25% / 22%）就裁，裁不了的交给下面去抹
  const lines = { bottom: false, top: false }
  if (bandsAllowed) {
    for (const box of scan.boxes) {
      if (box.place === 'center' || box.w < 0.22 || box.h > 0.14) continue
      const needBottom = 1 - box.y + 0.01
      const needTop = box.y + box.h + 0.01
      if (box.y >= 0.7 && needBottom <= 0.25) {
        bottom = Math.max(bottom, needBottom)
        lines.bottom = true
      } else if (box.y + box.h <= 0.3 && needTop <= 0.22) {
        top = Math.max(top, needTop)
        lines.top = true
      }
    }
  }
  if (bottom + top > MAX_BAND) {
    // 上下都要裁、加起来太多：只裁底部（字幕、网址更挡事），顶部的字交给「抹」
    top = 0
    dynamicBand.top = false
    lines.top = false
  }
  const erase: OverlayPlan['erase'] = []
  const center: OverlayBox[] = []
  for (const box of scan.boxes) {
    if (box.place === 'center') {
      center.push(box)
      continue
    }
    // 整块落在要裁掉的那一条里：不用单独抹
    if (bottom && box.y >= 1 - bottom - 0.005) continue
    if (top && box.y + box.h <= top + 0.005) continue
    const x = even(offX + box.x * pw)
    const y = even(offY + box.y * ph)
    const w = Math.min(frameW - x, even(box.w * pw))
    const h = Math.min(frameH - y, even(box.h * ph))
    if (w >= 4 && h >= 4) erase.push({ x, y, w, h, place: box.place })
  }
  if (erase.length) notes.push(`抹掉了 ${erase.length} 处台标 / 水印（${erase.map((box) => describePlace(box, frameW, frameH)).join('、')}）`)
  if (center.length) notes.push('画面中间压着水印（没自动处理：抹掉中间会毁了画面），能换就换一段')
  let bandCrop: OverlayPlan['bandCrop'] = null
  if (bottom || top) {
    // 保持画幅比例：高度去掉 top + bottom，宽度按同样比例两边收；放大回原尺寸由调用方 scale
    const keepH = 1 - bottom - top
    const h = even(frameH * keepH)
    const w = even(frameW * keepH)
    bandCrop = { x: even((frameW - w) / 2), y: even(frameH * top), w, h }
    const what = [
      ...(dynamicBand.bottom ? ['底部有烧进去的字幕 / 字条'] : lines.bottom ? ['底部压着网址 / 频道名水印'] : []),
      ...(dynamicBand.top ? ['顶部有字条'] : lines.top ? ['顶部压着文字水印'] : [])
    ].join('、')
    notes.push(`${what}：画面放大 ${Math.round((1 / keepH - 1) * 100)}%，把它推出了画面`)
  }
  return { crop, erase, bandCrop, cut: { bottom: round3(bottom), top: round3(top) }, center, notes }
}

/**
 * 抹台标的补丁从哪来：取框旁边（往画面里面那一侧）同样大的一块，翻过来盖上 —— 镜像的接缝和原画面是连着的，
 * 底下的画面在动它也跟着动；再轻轻糊一下去掉「复制」的感觉。长条（网址）糊得重一点，免得看出是翻过来的同一块。
 * 旁边放不下同样大的一块就整块重糊。
 *
 * 不用 removelogo：实测一段 6 秒 1400×1080 要编 95 秒，框贴着画面边的地方还冒出一块橙色（色度没有邻居可插）。
 * delogo 是 GPL 滤镜，软件自带的 LGPL 构建里没有。
 */
function patchSource(box: { x: number; y: number; w: number; h: number }, frameW: number, frameH: number): string {
  const long = box.w >= box.h * 3 && box.w >= frameW * 0.2
  const sigma = long ? Math.max(6, Math.round(box.h / 4)) : Math.max(3, Math.round(Math.min(box.w, box.h) / 25))
  const below = frameH - (box.y + box.h)
  const above = box.y
  const left = box.x
  const right = frameW - (box.x + box.w)
  const size = `${box.w}:${box.h}`
  if (Math.max(below, above) >= box.h) {
    const y = below >= above ? box.y + box.h : box.y - box.h
    return `crop=${size}:${box.x}:${y},vflip,gblur=sigma=${sigma}`
  }
  if (Math.max(left, right) >= box.w) {
    const x = left >= right ? box.x - box.w : box.x + box.w
    return `crop=${size}:${x}:${box.y},hflip,gblur=sigma=${sigma}`
  }
  return `crop=${size}:${box.x}:${box.y},gblur=sigma=${Math.max(12, Math.round(Math.min(box.w, box.h) / 3))}`
}

/**
 * 把计划拼成 ffmpeg 的 -vf：**单输入单输出**的滤镜图，可以直接当 trimFootageTo 的 crop 参数（后面会再接 `,format=yuv420p`）。
 * 顺序：去边框 → 逐个抹台标（split → 取补丁 → overlay）→ 保持比例裁字带、放大回原尺寸。没有要做的返回空串。
 */
export function overlayFilterGraph(plan: OverlayPlan, width: number, height: number): string {
  const frameW = plan.crop?.w ?? width
  const frameH = plan.crop?.h ?? height
  const head = plan.crop ? `crop=${plan.crop.w}:${plan.crop.h}:${plan.crop.x}:${plan.crop.y}` : ''
  const tail = plan.bandCrop
    ? [`crop=${plan.bandCrop.w}:${plan.bandCrop.h}:${plan.bandCrop.x}:${plan.bandCrop.y}`, `scale=${frameW}:${frameH}:flags=lanczos`, 'setsar=1']
    : []
  if (!plan.erase.length) return [head, ...tail].filter(Boolean).join(',')
  const chains: string[] = []
  let label = ''
  plan.erase.forEach((box, index) => {
    const from = label ? `[${label}]` : ''
    const pre = index === 0 && head ? `${head},` : ''
    chains.push(`${from}${pre}split[ov${index}m][ov${index}s]`)
    chains.push(`[ov${index}s]${patchSource(box, frameW, frameH)}[ov${index}p]`)
    chains.push(`[ov${index}m][ov${index}p]overlay=${box.x}:${box.y}[ov${index}o]`)
    label = `ov${index}o`
  })
  chains.push(`[${label}]${tail.length ? tail.join(',') : 'null'}`)
  return chains.join(';')
}

/** 简报：做了什么（见 shared/webMedia.ts 的 WebMediaOverlayFix）；什么都没做、也没什么要报告的返回 null */
export function overlaySummary(plan: OverlayPlan): {
  erased: number
  bottomCut: number
  topCut: number
  bars: boolean
  centerMark: boolean
  notes: string[]
} | null {
  if (!plan.crop && !plan.erase.length && !plan.bandCrop && !plan.center.length) return null
  return {
    erased: plan.erase.length,
    bottomCut: plan.cut.bottom,
    topCut: plan.cut.top,
    bars: Boolean(plan.crop),
    centerMark: plan.center.length > 0,
    notes: plan.notes
  }
}

function describePlace(box: { x: number; y: number; w: number; h: number }, pw: number, ph: number): string {
  const cx = (box.x + box.w / 2) / pw
  const cy = (box.y + box.h / 2) / ph
  const v = cy < 0.33 ? '上' : cy > 0.67 ? '下' : ''
  const hz = cx < 0.33 ? '左' : cx > 0.67 ? '右' : ''
  return v && hz ? `${hz}${v}角` : v ? `${v}边` : hz ? `${hz}边` : '中间'
}
