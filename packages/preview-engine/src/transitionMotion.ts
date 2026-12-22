/** Canvas 2D stand-ins for page-turn / 3D / geometric motion transitions. */

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function face(
  dest: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  width: number,
  height: number,
  tx: number,
  ty: number,
  sx: number,
  sy: number,
  rot = 0,
  alpha = 1
): void {
  const ax = Math.max(0.02, Math.abs(sx))
  const ay = Math.max(0.02, Math.abs(sy))
  dest.save()
  dest.globalAlpha = clamp(alpha, 0, 1)
  dest.translate(width / 2 + tx, height / 2 + ty)
  dest.rotate(rot)
  dest.scale(sx < 0 ? -ax : ax, sy < 0 ? -ay : ay)
  dest.drawImage(src, -width / 2, -height / 2)
  dest.restore()
}

function cube(
  dest: CanvasRenderingContext2D,
  a: HTMLCanvasElement,
  b: HTMLCanvasElement,
  width: number,
  height: number,
  t: number,
  axis: 'x' | 'y',
  dir: 1 | -1
): void {
  const ang = t * Math.PI * 0.5 * dir
  dest.fillStyle = '#050506'
  dest.fillRect(0, 0, width, height)
  dest.save()
  dest.translate(width / 2, height / 2)
  if (axis === 'x') {
    dest.save()
    dest.translate(-Math.sin(ang) * width * 0.5, 0)
    dest.scale(Math.max(0.02, Math.cos(ang)), 1 + Math.abs(Math.sin(ang)) * 0.08)
    dest.drawImage(a, -width / 2, -height / 2)
    dest.restore()
    dest.save()
    dest.translate(Math.cos(ang) * width * 0.5 * (dir === 1 ? 1 : -1), 0)
    dest.scale(Math.max(0.02, Math.sin(Math.abs(ang))), 1 + Math.abs(Math.cos(ang)) * 0.08)
    dest.drawImage(b, -width / 2, -height / 2)
    dest.restore()
  } else {
    dest.save()
    dest.translate(0, -Math.sin(ang) * height * 0.5)
    dest.scale(1 + Math.abs(Math.sin(ang)) * 0.08, Math.max(0.02, Math.cos(ang)))
    dest.drawImage(a, -width / 2, -height / 2)
    dest.restore()
    dest.save()
    dest.translate(0, Math.cos(ang) * height * 0.5 * (dir === 1 ? 1 : -1))
    dest.scale(1 + Math.abs(Math.cos(ang)) * 0.08, Math.max(0.02, Math.sin(Math.abs(ang))))
    dest.drawImage(b, -width / 2, -height / 2)
    dest.restore()
  }
  dest.restore()
}

function pageCurl(
  dest: CanvasRenderingContext2D,
  a: HTMLCanvasElement,
  b: HTMLCanvasElement,
  width: number,
  height: number,
  t: number,
  vertical: boolean
): void {
  dest.drawImage(b, 0, 0)
  const strips = 28
  const fold = clamp(t, 0, 1)
  for (let i = 0; i < strips; i += 1) {
    const u = i / strips
    if (u >= 1 - fold * 0.02 && u > 1 - fold) {
      const local = (u - (1 - fold)) / Math.max(0.001, fold)
      const c = Math.cos(local * Math.PI * 0.5)
      if (c < 0.04) continue
      dest.save()
      if (vertical) {
        const y = u * height
        const h = height / strips + 1
        dest.translate(width / 2, y + h / 2)
        dest.scale(1, c)
        dest.globalAlpha = 0.55 + c * 0.45
        dest.drawImage(a, 0, y, width, h, -width / 2, -h / 2, width, h)
      } else {
        const x = u * width
        const w = width / strips + 1
        dest.translate(x + w / 2, height / 2)
        dest.scale(c, 1)
        dest.globalAlpha = 0.55 + c * 0.45
        dest.drawImage(a, x, 0, w, height, -w / 2, -height / 2, w, height)
      }
      dest.restore()
    } else if (u < 1 - fold) {
      if (vertical) {
        const y = u * height
        const h = height / strips + 1
        dest.drawImage(a, 0, y, width, h, 0, y, width, h)
      } else {
        const x = u * width
        const w = width / strips + 1
        dest.drawImage(a, x, 0, w, height, x, 0, w, height)
      }
    }
  }
}

function hinge(
  dest: CanvasRenderingContext2D,
  a: HTMLCanvasElement,
  b: HTMLCanvasElement,
  width: number,
  _height: number,
  t: number,
  fromLeft: boolean
): void {
  dest.drawImage(b, 0, 0)
  dest.save()
  dest.translate(fromLeft ? 0 : width, 0)
  dest.transform(Math.max(0.02, Math.cos(t * Math.PI * 0.5)) * (fromLeft ? 1 : -1), 0, 0, 1, 0, 0)
  dest.drawImage(a, fromLeft ? 0 : -width, 0)
  dest.restore()
}

function strips(
  dest: CanvasRenderingContext2D,
  a: HTMLCanvasElement,
  b: HTMLCanvasElement,
  width: number,
  height: number,
  t: number,
  count: number,
  vertical: boolean,
  mode: 'drop' | 'wind' | 'blinds' | 'wave' | 'slide'
): void {
  /**
   * 底是出场侧 a，每条带子按自己的 `local`（0→1）把入场侧 b 推进来。
   *
   * 所有模式必须满足同一条不变量：**`local` 越大，b 在这条带子里露出得越多，
   * `local === 1` 时 b 完整盖住这条带子。**
   *
   * 原来 blinds / drop 以及横向的 wind 都写反了（`1 - local` / `local * height` /
   * `local * width`）—— b 在 `local` 刚过 0 时就满铺，然后被缩掉/推出剪裁区。
   * 结果是转场推进到末尾时屏幕上几乎全是 a，最后一帧再硬切到 b：
   * 用户看到的就是「整条转场都是左边那段，右边那段压根没出现」。
   */
  dest.drawImage(a, 0, 0)
  for (let i = 0; i < count; i += 1) {
    const delay = i / count
    const local = clamp((t - delay * 0.55) / 0.45, 0, 1)
    if (local <= 0) continue
    dest.save()
    dest.beginPath()
    if (vertical) {
      const x = (i / count) * width
      const w = width / count + 1
      dest.rect(x, 0, w, height)
      dest.clip()
      // drop：从带子上方落进来（local=0 时整条在剪裁区之上，local=1 时归位）
      const dy =
        mode === 'drop'
          ? (local - 1) * height
          : mode === 'wave'
            ? Math.sin(local * Math.PI) * 40
            : 0
      // wind / slide：从右侧滑进来，local=1 时归位
      const dx = mode === 'wind' || mode === 'slide' ? (1 - local) * w * (mode === 'wind' ? 8 : 1) : 0
      // blinds：叶片从带子顶部往下展开，local=1 时铺满
      const sy = mode === 'blinds' ? Math.min(1, local) : 1
      dest.translate(x + dx, dy)
      dest.scale(1, sy)
      dest.drawImage(b, x, 0, w, height, 0, 0, w, height)
    } else {
      const y = (i / count) * height
      const h = height / count + 1
      dest.rect(0, y, width, h)
      dest.clip()
      /**
       * 横向带子：按模式各自算落点，不再用「一个 dx 再减一项」的写法 ——
       * 那种写法下 wind 和 slide 共用同一个 dx，改一个必然把另一个带歪。
       * wind 从右边滑入、slide 从左边滑入，两者都在 local=1 时归位。
       */
      const dstX =
        mode === 'wind'
          ? (1 - local) * width
          : mode === 'slide'
            ? -(1 - local) * width
            : 0
      dest.drawImage(b, 0, y, width, h, dstX, y, width, h)
    }
    dest.restore()
  }
}

function gridFlip(
  dest: CanvasRenderingContext2D,
  a: HTMLCanvasElement,
  b: HTMLCanvasElement,
  width: number,
  height: number,
  t: number,
  cols: number,
  rows: number
): void {
  dest.drawImage(a, 0, 0)
  const cw = width / cols
  const ch = height / rows
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const delay = (x + y) / (cols + rows)
      const local = clamp((t - delay * 0.65) / 0.35, 0, 1)
      const sx = local < 0.5 ? 1 - local * 2 : (local - 0.5) * 2
      const src = local < 0.5 ? a : b
      dest.save()
      dest.translate(x * cw + cw / 2, y * ch + ch / 2)
      dest.scale(Math.max(0.02, sx), 1)
      dest.drawImage(src, x * cw, y * ch, cw, ch, -cw / 2, -ch / 2, cw, ch)
      dest.restore()
    }
  }
}

function wipeShape(
  dest: CanvasRenderingContext2D,
  a: HTMLCanvasElement,
  b: HTMLCanvasElement,
  clip: (ctx: CanvasRenderingContext2D) => void
): void {
  dest.drawImage(a, 0, 0)
  dest.save()
  dest.beginPath()
  clip(dest)
  dest.clip()
  dest.drawImage(b, 0, 0)
  dest.restore()
}

type GridSlideMove = { tile: number; from: number; to: number }
type GridSlidePlan = { start: number[][]; moves: GridSlideMove[] }

const GRID_SLIDE_PLANS = new Map<number, GridSlidePlan>()

function gridAdj(cell: number): number[] {
  const c = cell % 3
  const r = (cell / 3) | 0
  const out: number[] = []
  if (c > 0) out.push(cell - 1)
  if (c < 2) out.push(cell + 1)
  if (r > 0) out.push(cell - 3)
  if (r < 2) out.push(cell + 3)
  return out
}

function cloneStacks(stacks: number[][]): number[][] {
  return stacks.map((cell) => cell.slice())
}

function encodeStacks(stacks: number[][]): string {
  return stacks.map((cell) => cell.join('.')).join('/')
}

function isGridGoal(stacks: number[][]): boolean {
  return stacks.every((cell, i) => cell.length === 1 && cell[0] === i)
}

function gridSlideRng(seed: number): () => number {
  let s = seed || 1
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

function scrambleGrid(rand: () => number, steps: number): number[][] {
  const stacks: number[][] = Array.from({ length: 9 }, (_, i) => [i])
  for (let n = 0; n < steps; n += 1) {
    const options: Array<{ from: number; to: number }> = []
    for (let from = 0; from < 9; from += 1) {
      if (stacks[from].length === 0) continue
      for (const to of gridAdj(from)) {
        if (stacks[to].length > 0) options.push({ from, to })
      }
    }
    if (!options.length) break
    const pick = options[Math.floor(rand() * options.length)]
    stacks[pick.to].push(stacks[pick.from].pop() as number)
  }
  if (isGridGoal(stacks)) {
    stacks[1].push(stacks[0].pop() as number)
  }
  return stacks
}

function solveGridSlide(start: number[][]): GridSlideMove[] {
  if (isGridGoal(start)) return []
  const seen = new Set([encodeStacks(start)])
  const queue: Array<{ stacks: number[][]; path: GridSlideMove[] }> = [{ stacks: cloneStacks(start), path: [] }]
  while (queue.length) {
    const cur = queue.shift()
    if (!cur) break
    for (let from = 0; from < 9; from += 1) {
      if (cur.stacks[from].length === 0) continue
      const tile = cur.stacks[from][cur.stacks[from].length - 1]
      for (const to of gridAdj(from)) {
        if (cur.stacks[to].length !== 0) continue
        const next = cloneStacks(cur.stacks)
        next[to].push(next[from].pop() as number)
        const key = encodeStacks(next)
        if (seen.has(key)) continue
        const path = [...cur.path, { tile, from, to }]
        if (isGridGoal(next)) return path
        seen.add(key)
        queue.push({ stacks: next, path })
      }
    }
    if (seen.size > 20000) break
  }
  return []
}

function gridSlidePlan(amp: number): GridSlidePlan {
  const seed = 0x51ed ^ (Math.round(clamp(amp, 0.3, 1.8) * 8) << 8)
  const cached = GRID_SLIDE_PLANS.get(seed)
  if (cached) return cached
  const rand = gridSlideRng(seed)
  const extra = 10 + Math.round(clamp(amp, 0.3, 1.8) * 10)
  let start = scrambleGrid(rand, extra)
  let moves = solveGridSlide(start)
  for (let i = 0; i < 5 && moves.length < 8; i += 1) {
    start = scrambleGrid(rand, extra + 4 + i * 3)
    moves = solveGridSlide(start)
  }
  const plan = { start, moves }
  GRID_SLIDE_PLANS.set(seed, plan)
  return plan
}

function stacksAfter(start: number[][], moves: GridSlideMove[], done: number): number[][] {
  const stacks = cloneStacks(start)
  const n = Math.max(0, Math.min(done, moves.length))
  for (let i = 0; i < n; i += 1) {
    const move = moves[i]
    stacks[move.to].push(stacks[move.from].pop() as number)
  }
  return stacks
}

function gridSlide(
  dest: CanvasRenderingContext2D,
  a: HTMLCanvasElement,
  b: HTMLCanvasElement,
  width: number,
  height: number,
  progress: number,
  amp: number
): void {
  const plan = gridSlidePlan(amp)
  const cw = width / 3
  const ch = height / 3
  const holdIn = 0.1
  const holdOut = 0.08
  const span = 1 - holdIn - holdOut
  const p = clamp((progress - holdIn) / span, 0, 1)
  const count = plan.moves.length
  const raw = count === 0 ? 1 : p * count
  const moveIndex = count === 0 ? -1 : Math.min(count - 1, Math.floor(raw))
  const local = count === 0 || p >= 1 ? 1 : clamp(raw - Math.floor(raw), 0, 1)
  const eased = local * local * (3 - 2 * local)
  const done = p >= 1 || count === 0 ? count : moveIndex
  const stacks = stacksAfter(plan.start, plan.moves, done)
  const moving = p > 0 && p < 1 && count > 0 ? plan.moves[moveIndex] : null
  const gap = p >= 1 ? 0 : Math.max(1, Math.round(Math.min(cw, ch) * 0.03))
  const pile = Math.max(3, Math.min(8, Math.round(Math.min(cw, ch) * 0.045)))

  dest.drawImage(a, 0, 0)
  if (count === 0 && !isGridGoal(plan.start)) {
    dest.globalAlpha = clamp(progress, 0, 1)
    dest.drawImage(b, 0, 0)
    dest.globalAlpha = 1
    return
  }

  const order: number[] = []
  for (let cell = 0; cell < 9; cell += 1) {
    for (const tile of stacks[cell]) {
      if (moving && tile === moving.tile) continue
      order.push(tile)
    }
  }
  if (moving) order.push(moving.tile)

  const loc = (tile: number): { x: number; y: number } => {
    const offset = (cell: number, z: number): { ox: number; oy: number } => {
      const dirX = cell % 3 === 2 ? -1 : 1
      const dirY = cell >= 6 ? -1 : 1
      return { ox: z * pile * dirX, oy: z * pile * dirY }
    }
    if (moving && tile === moving.tile) {
      const fromZ = Math.max(0, stacks[moving.from].indexOf(tile))
      const from = offset(moving.from, fromZ)
      return {
        x: (((moving.from % 3) + ((moving.to % 3) - (moving.from % 3)) * eased) * cw + from.ox * (1 - eased)),
        y: ((((moving.from / 3) | 0) + (((moving.to / 3) | 0) - ((moving.from / 3) | 0)) * eased) * ch + from.oy * (1 - eased))
      }
    }
    for (let cell = 0; cell < 9; cell += 1) {
      const z = stacks[cell].indexOf(tile)
      if (z < 0) continue
      const at = offset(cell, z)
      return { x: (cell % 3) * cw + at.ox, y: ((cell / 3) | 0) * ch + at.oy }
    }
    return { x: (tile % 3) * cw, y: ((tile / 3) | 0) * ch }
  }

  for (const tile of order) {
    const homeX = (tile % 3) * cw
    const homeY = ((tile / 3) | 0) * ch
    const at = loc(tile)
    const lift = moving && tile === moving.tile ? 1 : 0
    dest.save()
    if (lift) {
      dest.shadowColor = 'rgba(0,0,0,0.4)'
      dest.shadowBlur = 10
      dest.shadowOffsetY = 3
    }
    dest.drawImage(b, homeX, homeY, cw, ch, at.x + gap / 2, at.y + gap / 2, cw - gap, ch - gap)
    dest.restore()
  }
}

export function paintMotionTransition(
  dest: CanvasRenderingContext2D,
  a: HTMLCanvasElement,
  b: HTMLCanvasElement,
  width: number,
  height: number,
  id: string,
  t: number,
  progress: number,
  amp: number
): boolean {
  const bounce = t < 0.7 ? (t / 0.7) * 1.12 : 1 - (t - 0.7) * 0.4

  if (id === 'tr-page-turn' || id === 'tr-page-right' || id === 'tr-page-curl') {
    pageCurl(dest, a, b, width, height, t, false)
    return true
  }
  if (id === 'tr-page-left') {
    dest.save()
    dest.translate(width, 0)
    dest.scale(-1, 1)
    pageCurl(dest, a, b, width, height, t, false)
    dest.restore()
    return true
  }
  if (id === 'tr-page-up' || id === 'tr-page-roll') {
    pageCurl(dest, a, b, width, height, t, true)
    return true
  }
  if (id === 'tr-page-peel' || id === 'tr-corner-peel') {
    dest.drawImage(b, 0, 0)
    dest.save()
    dest.beginPath()
    dest.moveTo(0, 0)
    dest.lineTo(width * (1 - t), 0)
    dest.lineTo(width * (1 - t * 0.72), height)
    dest.lineTo(0, height)
    dest.closePath()
    dest.clip()
    dest.drawImage(a, 0, 0)
    dest.restore()
    dest.save()
    dest.translate(width * (1 - t), 0)
    dest.transform(Math.max(0.05, 1 - t), 0.18 * t * amp, 0, 1, 0, 0)
    dest.globalAlpha = 1 - t * 0.25
    dest.drawImage(a, 0, 0, width * t + 8, height, 0, 0, width * t + 8, height)
    dest.restore()
    return true
  }
  if (id === 'tr-center-peel') {
    dest.drawImage(b, 0, 0)
    dest.save()
    dest.drawImage(a, 0, 0, width / 2, height, -t * width * 0.5, 0, width / 2, height)
    dest.drawImage(a, width / 2, 0, width / 2, height, width / 2 + t * width * 0.5, 0, width / 2, height)
    dest.restore()
    return true
  }
  if (id === 'tr-peel-back') {
    dest.drawImage(b, 0, 0)
    dest.save()
    dest.translate(width * t, 0)
    dest.scale(Math.max(0.02, 1 - t), 1)
    dest.drawImage(a, 0, 0)
    dest.restore()
    return true
  }
  if (id === 'tr-book3d') {
    dest.fillStyle = '#111'
    dest.fillRect(0, 0, width, height)
    dest.drawImage(b, width / 2, 0, width / 2, height, width / 2, 0, width / 2, height)
    dest.drawImage(a, 0, 0, width / 2, height, 0, 0, width / 2, height)
    dest.save()
    dest.translate(width / 2, 0)
    dest.transform(Math.cos(t * Math.PI), 0, 0, 1, 0, 0)
    const src = t < 0.5 ? a : b
    dest.drawImage(src, t < 0.5 ? width / 2 : 0, 0, width / 2, height, t < 0.5 ? 0 : -width / 2, 0, width / 2, height)
    dest.restore()
    return true
  }
  if (id === 'tr-fold-up' || id === 'tr-fold-left' || id === 'tr-map-fold' || id === 'tr-accordion') {
    dest.drawImage(b, 0, 0)
    const n = id === 'tr-accordion' || id === 'tr-map-fold' ? 6 : 2
    for (let i = 0; i < n; i += 1) {
      dest.save()
      if (id === 'tr-fold-left' || id === 'tr-accordion') {
        const w = width / n
        dest.translate(i * w + w / 2, height / 2)
        dest.scale(Math.max(0.02, 1 - t), 1)
        dest.drawImage(a, i * w, 0, w, height, -w / 2, -height / 2, w, height)
      } else {
        const h = height / n
        dest.translate(width / 2, i * h + h / 2)
        dest.scale(1, Math.max(0.02, 1 - t))
        dest.drawImage(a, 0, i * h, width, h, -width / 2, -h / 2, width, h)
      }
      dest.restore()
    }
    return true
  }

  if (id === 'tr-cube-left') {
    cube(dest, a, b, width, height, t, 'x', 1)
    return true
  }
  if (id === 'tr-cube-right') {
    cube(dest, a, b, width, height, t, 'x', -1)
    return true
  }
  if (id === 'tr-cube-up') {
    cube(dest, a, b, width, height, t, 'y', 1)
    return true
  }
  if (id === 'tr-cube-down') {
    cube(dest, a, b, width, height, t, 'y', -1)
    return true
  }
  if (id === 'tr-card-flip' || id === 'tr-card-h' || id === 'tr-flip-over') {
    const mid = t < 0.5
    const k = mid ? 1 - t * 2 : (t - 0.5) * 2
    dest.fillStyle = '#050506'
    dest.fillRect(0, 0, width, height)
    face(dest, mid ? a : b, width, height, 0, 0, id === 'tr-card-h' ? 1 : Math.max(0.02, k), id === 'tr-card-h' ? Math.max(0.02, k) : 1)
    return true
  }
  if (id === 'tr-swivel' || id === 'tr-spin-3d') {
    dest.fillStyle = '#050506'
    dest.fillRect(0, 0, width, height)
    face(dest, a, width, height, 0, 0, Math.cos(t * Math.PI), 1, t * 0.15, 1 - t)
    face(dest, b, width, height, 0, 0, Math.sin(t * Math.PI), 1, (t - 1) * 0.15, t)
    return true
  }
  if (id === 'tr-tumble') {
    face(dest, a, width, height, t * width * 0.2, t * height * 0.35, 1 - t * 0.25, 1 - t * 0.25, t * 0.9, 1 - t)
    face(dest, b, width, height, (t - 1) * width * 0.15, (1 - t) * -height * 0.2, 0.8 + t * 0.2, 0.8 + t * 0.2, (t - 1) * 0.4, t)
    return true
  }
  if (id === 'tr-hinge-left') {
    hinge(dest, a, b, width, height, t, true)
    return true
  }
  if (id === 'tr-hinge-right') {
    hinge(dest, a, b, width, height, t, false)
    return true
  }
  if (id === 'tr-door-3d') {
    dest.drawImage(b, 0, 0)
    dest.save()
    dest.translate(0, 0)
    dest.transform(Math.max(0.02, Math.cos(t * Math.PI * 0.5)), 0, 0, 1, 0, 0)
    dest.drawImage(a, 0, 0, width / 2, height, 0, 0, width / 2, height)
    dest.restore()
    dest.save()
    dest.translate(width, 0)
    dest.transform(-Math.max(0.02, Math.cos(t * Math.PI * 0.5)), 0, 0, 1, 0, 0)
    dest.drawImage(a, width / 2, 0, width / 2, height, 0, 0, width / 2, height)
    dest.restore()
    return true
  }
  if (id === 'tr-room' || id === 'tr-coverflow') {
    dest.fillStyle = '#08080a'
    dest.fillRect(0, 0, width, height)
    face(dest, a, width, height, -t * width * 0.55, 0, 1 - t * 0.45, 1, 0, 1 - t * 0.2)
    face(dest, b, width, height, (1 - t) * width * 0.55, 0, 0.55 + t * 0.45, 1, 0, 0.4 + t * 0.6)
    return true
  }
  if (id === 'tr-carousel' || id === 'tr-cylinder') {
    dest.fillStyle = '#050506'
    dest.fillRect(0, 0, width, height)
    const ang = t * Math.PI
    face(dest, a, width, height, -Math.sin(ang) * width * 0.42, 0, Math.max(0.12, Math.cos(ang)), 1, 0, Math.max(0, Math.cos(ang)))
    face(dest, b, width, height, Math.cos(ang) * width * 0.42, 0, Math.max(0.12, Math.sin(ang)), 1, 0, Math.max(0, Math.sin(ang)))
    return true
  }
  if (id === 'tr-tunnel' || id === 'tr-box-3d') {
    dest.fillStyle = '#000'
    dest.fillRect(0, 0, width, height)
    face(dest, a, width, height, 0, 0, 1 + t * 1.4 * amp, 1 + t * 1.4 * amp, 0, 1 - t)
    face(dest, b, width, height, 0, 0, 0.15 + t * 0.85, 0.15 + t * 0.85, 0, t)
    return true
  }
  if (id === 'tr-tilt-3d') {
    dest.fillStyle = '#050506'
    dest.fillRect(0, 0, width, height)
    dest.save()
    dest.translate(width / 2, height / 2)
    dest.transform(1 - t * 0.35, 0, t * 0.35 * amp, 1 - t * 0.12, 0, 0)
    dest.globalAlpha = 1 - t
    dest.drawImage(a, -width / 2, -height / 2)
    dest.restore()
    dest.save()
    dest.translate(width / 2, height / 2)
    dest.transform(0.65 + t * 0.35, 0, (t - 1) * 0.35 * amp, 0.88 + t * 0.12, 0, 0)
    dest.globalAlpha = t
    dest.drawImage(b, -width / 2, -height / 2)
    dest.restore()
    return true
  }
  if (id === 'tr-swap-3d') {
    face(dest, a, width, height, t * width * 0.55, -t * 20, 1 - t * 0.2, 1 - t * 0.2, 0, 1)
    face(dest, b, width, height, (t - 1) * width * 0.55, t * 12, 0.8 + t * 0.2, 0.8 + t * 0.2, 0, 1)
    return true
  }
  if (id === 'tr-grid-slide') {
    gridSlide(dest, a, b, width, height, progress, amp)
    return true
  }
  if (id === 'tr-grid-flip') {
    gridFlip(dest, a, b, width, height, t, 4, 3)
    return true
  }
  if (id === 'tr-tiles-flip') {
    gridFlip(dest, a, b, width, height, t, 6, 5)
    return true
  }
  if (id === 'tr-fan-3d') {
    dest.drawImage(a, 0, 0)
    dest.save()
    dest.translate(width / 2, height)
    dest.rotate((t - 1) * 0.9)
    dest.globalAlpha = t
    dest.drawImage(b, -width / 2, -height)
    dest.restore()
    dest.save()
    dest.translate(width / 2, height)
    dest.rotate(t * 0.9)
    dest.globalAlpha = 1 - t
    dest.drawImage(a, -width / 2, -height)
    dest.restore()
    return true
  }

  if (id === 'tr-bounce-in') {
    dest.drawImage(a, 0, 0)
    face(dest, b, width, height, 0, (1 - bounce) * height, 1, 1, 0, 1)
    return true
  }
  if (id === 'tr-wind') {
    strips(dest, a, b, width, height, t, 14, false, 'wind')
    return true
  }
  if (id === 'tr-window-blinds') {
    strips(dest, a, b, width, height, t, 12, true, 'blinds')
    return true
  }
  if (id === 'tr-window-slice') {
    strips(dest, a, b, width, height, t, 10, true, 'slide')
    return true
  }
  if (id === 'tr-doom') {
    strips(dest, a, b, width, height, t, 16, true, 'drop')
    return true
  }
  if (id === 'tr-tiles-wave') {
    strips(dest, a, b, width, height, t, 12, true, 'wave')
    return true
  }
  if (id === 'tr-bowtie-h' || id === 'tr-bowtie-v') {
    wipeShape(dest, a, b, (ctx) => {
      const cx = width / 2
      const cy = height / 2
      if (id === 'tr-bowtie-h') {
        ctx.moveTo(cx, cy)
        ctx.lineTo(cx - width * t, 0)
        ctx.lineTo(cx + width * t, 0)
        ctx.closePath()
        ctx.moveTo(cx, cy)
        ctx.lineTo(cx - width * t, height)
        ctx.lineTo(cx + width * t, height)
        ctx.closePath()
      } else {
        ctx.moveTo(cx, cy)
        ctx.lineTo(0, cy - height * t)
        ctx.lineTo(0, cy + height * t)
        ctx.closePath()
        ctx.moveTo(cx, cy)
        ctx.lineTo(width, cy - height * t)
        ctx.lineTo(width, cy + height * t)
        ctx.closePath()
      }
    })
    return true
  }
  if (id === 'tr-circle-crop' || id === 'tr-water-drop') {
    wipeShape(dest, a, b, (ctx) => {
      ctx.arc(width / 2, height / 2, Math.hypot(width, height) * 0.65 * t, 0, Math.PI * 2)
    })
    return true
  }
  if (id === 'tr-box-wipe' || id === 'tr-iris-box' || id === 'tr-inset') {
    const s = id === 'tr-inset' ? 1 - t : t
    const w = width * s
    const h = height * s
    wipeShape(dest, a, b, (ctx) => {
      ctx.rect((width - w) / 2, (height - h) / 2, w, h)
    })
    if (id === 'tr-inset') {
      dest.globalAlpha = t
      dest.drawImage(b, 0, 0)
      dest.globalAlpha = 1
    }
    return true
  }
  if (id === 'tr-iris-cross') {
    wipeShape(dest, a, b, (ctx) => {
      const w = width * t
      const h = height * t * 0.28
      ctx.rect((width - w) / 2, (height - h) / 2, w, h)
      ctx.rect((width - h) / 2, (height - w) / 2, h, w)
    })
    return true
  }
  if (id === 'tr-mosaic-blocks' || id === 'tr-random-sq' || id === 'tr-hex-tiles') {
    dest.drawImage(a, 0, 0)
    const n = id === 'tr-hex-tiles' ? 8 : 7
    const cw = width / n
    const ch = height / n
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        const seed = ((x * 13 + y * 31) % 17) / 17
        if (t < seed * 0.7) continue
        dest.drawImage(b, x * cw, y * ch, cw, ch, x * cw, y * ch, cw, ch)
      }
    }
    return true
  }
  if (id === 'tr-checker') {
    dest.drawImage(a, 0, 0)
    const n = 8
    const cw = width / n
    const ch = height / n
    dest.save()
    dest.beginPath()
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        if ((x + y) % 2 !== 0) continue
        dest.rect(x * cw, y * ch, cw * t, ch)
      }
    }
    dest.clip()
    dest.drawImage(b, 0, 0)
    dest.restore()
    dest.save()
    dest.beginPath()
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        if ((x + y) % 2 === 0) continue
        dest.rect(x * cw, y * ch, cw, ch * t)
      }
    }
    dest.clip()
    dest.drawImage(b, 0, 0)
    dest.restore()
    return true
  }
  if (id === 'tr-band-wipe' || id === 'tr-band-slide') {
    dest.drawImage(a, 0, 0)
    const bands = 8
    for (let i = 0; i < bands; i += 1) {
      const y = (i / bands) * height
      const h = height / bands + 1
      const local = clamp(t * 1.4 - i * 0.05, 0, 1)
      dest.save()
      dest.beginPath()
      dest.rect(id === 'tr-band-slide' ? (1 - local) * width * (i % 2 === 0 ? 1 : -1) : 0, y, width * local, h)
      dest.clip()
      dest.drawImage(b, 0, 0)
      dest.restore()
    }
    return true
  }
  if (id === 'tr-center-split' || id === 'tr-split-h') {
    dest.drawImage(b, 0, 0)
    dest.drawImage(a, 0, 0, width / 2, height, -t * width * 0.5, 0, width / 2, height)
    dest.drawImage(a, width / 2, 0, width / 2, height, width / 2 + t * width * 0.5, 0, width / 2, height)
    return true
  }
  if (id === 'tr-split-v') {
    dest.drawImage(b, 0, 0)
    dest.drawImage(a, 0, 0, width, height / 2, 0, -t * height * 0.5, width, height / 2)
    dest.drawImage(a, 0, height / 2, width, height / 2, 0, height / 2 + t * height * 0.5, width, height / 2)
    return true
  }
  if (id === 'tr-squeeze-h') {
    dest.drawImage(b, 0, 0)
    dest.save()
    dest.translate(width / 2, height / 2)
    dest.scale(Math.max(0.02, 1 - t), 1)
    dest.drawImage(a, -width / 2, -height / 2)
    dest.restore()
    return true
  }
  if (id === 'tr-squeeze-v') {
    dest.drawImage(b, 0, 0)
    dest.save()
    dest.translate(width / 2, height / 2)
    dest.scale(1, Math.max(0.02, 1 - t))
    dest.drawImage(a, -width / 2, -height / 2)
    dest.restore()
    return true
  }
  if (id === 'tr-radial-wipe' || id === 'tr-angular' || id === 'tr-pinwheel-wipe' || id === 'tr-wedge') {
    wipeShape(dest, a, b, (ctx) => {
      const cx = width / 2
      const cy = height / 2
      const rays = id === 'tr-pinwheel-wipe' ? 8 : id === 'tr-wedge' ? 1 : 1
      ctx.moveTo(cx, cy)
      if (id === 'tr-pinwheel-wipe') {
        for (let i = 0; i < rays; i += 1) {
          const a0 = (i / rays) * Math.PI * 2 - Math.PI / 2
          ctx.moveTo(cx, cy)
          ctx.arc(cx, cy, Math.hypot(width, height), a0, a0 + t * ((Math.PI * 2) / rays))
        }
      } else {
        ctx.arc(cx, cy, Math.hypot(width, height), -Math.PI / 2, -Math.PI / 2 + t * Math.PI * (id === 'tr-wedge' ? 1 : 2))
        ctx.closePath()
      }
    })
    return true
  }
  if (id === 'tr-zigzag') {
    dest.drawImage(a, 0, 0)
    dest.save()
    dest.beginPath()
    dest.moveTo(0, 0)
    const steps = 10
    for (let i = 0; i <= steps; i += 1) {
      dest.lineTo(width * t * (i % 2 === 0 ? 1.05 : 0.75), (i / steps) * height)
    }
    dest.lineTo(0, height)
    dest.closePath()
    dest.clip()
    dest.drawImage(b, 0, 0)
    dest.restore()
    return true
  }
  if (id === 'tr-spiral-box') {
    dest.drawImage(a, 0, 0)
    const cells = 5
    const cw = width / cells
    const ch = height / cells
    const order: Array<[number, number]> = []
    let x = 0
    let y = 0
    let dx = 1
    let dy = 0
    const seen = new Set<string>()
    for (let i = 0; i < cells * cells; i += 1) {
      order.push([x, y])
      seen.add(`${x},${y}`)
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= cells || ny >= cells || seen.has(`${nx},${ny}`)) {
        const tmp = dx
        dx = -dy
        dy = tmp
      }
      x += dx
      y += dy
    }
    const show = Math.floor(t * order.length)
    for (let i = 0; i <= show && i < order.length; i += 1) {
      const [cx, cy] = order[i]
      dest.drawImage(b, cx * cw, cy * ch, cw, ch, cx * cw, cy * ch, cw, ch)
    }
    return true
  }
  if (id === 'tr-rotate-vanish') {
    face(dest, a, width, height, 0, 0, 1 - t, 1 - t, t * Math.PI, 1 - t)
    face(dest, b, width, height, 0, 0, 0.4 + t * 0.6, 0.4 + t * 0.6, (t - 1) * 0.4, t)
    return true
  }
  if (id === 'tr-scale-in') {
    dest.drawImage(a, 0, 0)
    face(dest, b, width, height, 0, 0, 0.2 + t * 0.8, 0.2 + t * 0.8, 0, t)
    return true
  }
  if (id === 'tr-dir-warp' || id === 'tr-crosswarp' || id === 'tr-morph-geo') {
    dest.drawImage(a, 0, 0)
    dest.save()
    dest.beginPath()
    if (id === 'tr-crosswarp') {
      dest.moveTo(0, height * t)
      dest.lineTo(width, height * (1 - t))
      dest.lineTo(width, height)
      dest.lineTo(0, height)
    } else {
      dest.moveTo(0, 0)
      dest.lineTo(width * t * 1.2, 0)
      dest.lineTo(width * t * 0.85, height)
      dest.lineTo(0, height)
    }
    dest.closePath()
    dest.clip()
    dest.drawImage(b, id === 'tr-dir-warp' ? (1 - t) * 30 * amp : 0, 0)
    dest.restore()
    dest.globalAlpha = t * 0.35
    dest.drawImage(b, 0, 0)
    dest.globalAlpha = 1
    return true
  }
  if (id === 'tr-linear-blur' || id === 'tr-dreamy-zoom') {
    dest.filter = `blur(${Math.sin(t * Math.PI) * 10 * amp}px)`
    dest.globalAlpha = 1 - t
    dest.drawImage(a, 0, 0, width * (id === 'tr-dreamy-zoom' ? 1 + t * 0.3 : 1), height)
    dest.globalAlpha = t
    dest.drawImage(b, 0, 0, width * (id === 'tr-dreamy-zoom' ? 1.3 - t * 0.3 : 1), height)
    dest.filter = 'none'
    dest.globalAlpha = 1
    return true
  }
  if (id === 'tr-polka') {
    dest.drawImage(a, 0, 0)
    dest.save()
    dest.beginPath()
    const n = 8
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        dest.arc(((x + 0.5) / n) * width, ((y + 0.5) / n) * height, (Math.min(width, height) / n) * t, 0, Math.PI * 2)
      }
    }
    dest.clip()
    dest.drawImage(b, 0, 0)
    dest.restore()
    return true
  }
  if (id === 'tr-stereo') {
    dest.drawImage(a, 0, 0, width, height, -t * width * 0.5, 0, width, height)
    dest.globalAlpha = t
    dest.drawImage(b, 0, 0, width, height, (1 - t) * width * 0.5, 0, width, height)
    dest.globalAlpha = 1
    return true
  }

  if (id === 'tr-whip-diag2') {
    face(dest, a, width, height, t * width * 0.95, -t * height * 0.7, 1.08, 1.08, 0, 1 - t)
    face(dest, b, width, height, (t - 1) * width * 0.95, (1 - t) * height * 0.7, 1.08, 1.08, 0, t)
    return true
  }
  if (id === 'tr-smash-down') {
    dest.drawImage(t < 0.45 ? a : b, 0, 0)
    face(dest, t < 0.45 ? a : b, width, height, 0, t < 0.45 ? t * height * 0.2 : 0, 1 + (t < 0.5 ? t : 1 - t) * 0.35, 1, 0, 1)
    dest.fillStyle = `rgba(0,0,0,${Math.sin(t * Math.PI) * 0.25})`
    dest.fillRect(0, 0, width, height)
    return true
  }
  if (id === 'tr-dutch') {
    face(dest, a, width, height, -t * width * 0.4, 0, 1.05, 1.05, t * 0.45 * amp, 1 - t)
    face(dest, b, width, height, (1 - t) * width * 0.4, 0, 1.05, 1.05, (t - 1) * 0.45 * amp, t)
    return true
  }
  if (id === 'tr-blur-roll') {
    dest.filter = `blur(${Math.sin(t * Math.PI) * 14 * amp}px)`
    face(dest, a, width, height, -t * width, 0, 1, 1, t * 0.2, 1 - t)
    face(dest, b, width, height, (1 - t) * width, 0, 1, 1, (t - 1) * 0.2, t)
    dest.filter = 'none'
    return true
  }
  if (id === 'tr-warp-zoom' || id === 'tr-wormhole') {
    const z = id === 'tr-wormhole' ? 1 + t * 2.2 * amp : 1 + Math.sin(t * Math.PI) * 1.6 * amp
    dest.fillStyle = '#000'
    dest.fillRect(0, 0, width, height)
    face(dest, a, width, height, 0, 0, z, z, 0, 1 - t)
    face(dest, b, width, height, 0, 0, 0.2 + t * 0.8, 0.2 + t * 0.8, 0, t)
    return true
  }
  if (id === 'tr-zoom-shake') {
    const j = Math.sin(t * Math.PI) * 14 * amp
    face(dest, t < 0.5 ? a : b, width, height, Math.sin(progress * 50) * j, Math.cos(progress * 42) * j * 0.5, 1 + t * 0.2, 1 + t * 0.2)
    dest.globalAlpha = t
    dest.drawImage(b, 0, 0)
    dest.globalAlpha = 1
    return true
  }
  if (id === 'tr-zoom-spin-out') {
    face(dest, a, width, height, 0, 0, 1 + t * 1.2, 1 + t * 1.2, t * 1.1, 1 - t)
    face(dest, b, width, height, 0, 0, 0.35 + t * 0.65, 0.35 + t * 0.65, (t - 1) * 0.4, t)
    return true
  }
  if (id === 'tr-rack-focus') {
    dest.filter = `blur(${(1 - t) * 12 * amp}px)`
    dest.drawImage(a, 0, 0)
    dest.filter = `blur(${t * 12 * amp}px)`
    dest.globalAlpha = t
    dest.drawImage(b, 0, 0)
    dest.filter = 'none'
    dest.globalAlpha = 1
    return true
  }
  if (id === 'tr-stretch-v' || id === 'tr-stretch-h') {
    const peak = Math.sin(t * Math.PI)
    dest.drawImage(t < 0.5 ? a : b, 0, 0)
    dest.save()
    dest.translate(width / 2, height / 2)
    dest.scale(id === 'tr-stretch-h' ? 1 + peak * 0.85 * amp : 1, id === 'tr-stretch-v' ? 1 + peak * 0.85 * amp : 1)
    dest.drawImage(t < 0.5 ? a : b, -width / 2, -height / 2)
    dest.restore()
    return true
  }
  if (id === 'tr-fade-gray' || id === 'tr-additive' || id === 'tr-color-dip') {
    dest.drawImage(a, 0, 0)
    dest.globalAlpha = t
    dest.globalCompositeOperation = id === 'tr-additive' ? 'lighter' : 'source-over'
    dest.drawImage(b, 0, 0)
    dest.globalCompositeOperation = 'source-over'
    dest.globalAlpha = 1
    const peak = Math.sin(t * Math.PI)
    dest.fillStyle =
      id === 'tr-fade-gray'
        ? `rgba(120,120,120,${0.55 * peak})`
        : id === 'tr-color-dip'
          ? `rgba(180,40,90,${0.4 * peak * amp})`
          : `rgba(255,255,255,${0.2 * peak})`
    dest.fillRect(0, 0, width, height)
    return true
  }
  if (id === 'tr-push-right') {
    dest.drawImage(a, t * width, 0)
    dest.drawImage(b, (t - 1) * width, 0)
    return true
  }
  if (id === 'tr-push-down') {
    dest.drawImage(a, 0, t * height)
    dest.drawImage(b, 0, (t - 1) * height)
    return true
  }
  if (id === 'tr-cover-up') {
    dest.drawImage(a, 0, 0)
    dest.drawImage(b, 0, (1 - t) * -height)
    return true
  }
  if (id === 'tr-cover-down') {
    dest.drawImage(a, 0, 0)
    dest.drawImage(b, 0, (1 - t) * height)
    return true
  }
  if (id === 'tr-diag-slide') {
    dest.drawImage(a, -t * width, -t * height)
    dest.drawImage(b, (1 - t) * width, (1 - t) * height)
    return true
  }
  if (id === 'tr-conveyor' || id === 'tr-pan-left') {
    dest.drawImage(a, -t * width * 0.85, 0)
    dest.drawImage(b, (1 - t) * width * 0.85, 0)
    return true
  }
  if (id === 'tr-elastic' || id === 'tr-bounce-left') {
    const e = t < 0.75 ? (t / 0.75) * 1.12 : 1 - (t - 0.75) * 0.48
    dest.drawImage(a, 0, 0)
    dest.drawImage(b, (1 - e) * (id === 'tr-bounce-left' ? -width : width), 0)
    return true
  }
  if (id === 'tr-wipe-down') {
    wipeShape(dest, a, b, (ctx) => {
      ctx.rect(0, height * (1 - t), width, height * t)
    })
    return true
  }
  if (id === 'tr-barn-v') {
    dest.drawImage(a, 0, 0)
    dest.save()
    dest.beginPath()
    dest.rect(0, 0, width, (height / 2) * t)
    dest.rect(0, height - (height / 2) * t, width, (height / 2) * t)
    dest.clip()
    dest.drawImage(b, 0, 0)
    dest.restore()
    return true
  }
  if (id === 'tr-triangle' || id === 'tr-star-geo') {
    wipeShape(dest, a, b, (ctx) => {
      const cx = width / 2
      const cy = height / 2
      const r = Math.hypot(width, height) * t
      const n = id === 'tr-star-geo' ? 10 : 3
      for (let i = 0; i < n; i += 1) {
        const ang = (i / n) * Math.PI * 2 - Math.PI / 2
        const rad = id === 'tr-star-geo' && i % 2 ? r * 0.42 : r
        const x = cx + Math.cos(ang) * rad
        const y = cy + Math.sin(ang) * rad
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
    })
    return true
  }
  if (id === 'tr-clock-rev') {
    wipeShape(dest, a, b, (ctx) => {
      ctx.moveTo(width / 2, height / 2)
      ctx.arc(width / 2, height / 2, Math.hypot(width, height), -Math.PI / 2, -Math.PI / 2 - t * Math.PI * 2, true)
      ctx.closePath()
    })
    return true
  }
  if (id === 'tr-comb-h' || id === 'tr-comb-v') {
    dest.drawImage(a, 0, 0)
    const n = 10
    dest.save()
    dest.beginPath()
    for (let i = 0; i < n; i += 1) {
      if (id === 'tr-comb-h') {
        const y = (i / n) * height
        const dir = i % 2 === 0 ? 1 : -1
        dest.rect(dir > 0 ? 0 : width * (1 - t), y, width * t, height / n + 1)
      } else {
        const x = (i / n) * width
        const dir = i % 2 === 0 ? 1 : -1
        dest.rect(x, dir > 0 ? 0 : height * (1 - t), width / n + 1, height * t)
      }
    }
    dest.clip()
    dest.drawImage(b, 0, 0)
    dest.restore()
    return true
  }
  if (id === 'tr-shred' || id === 'tr-random-bars' || id === 'tr-rolls') {
    dest.drawImage(a, 0, 0)
    const n = id === 'tr-rolls' ? 18 : 14
    for (let i = 0; i < n; i += 1) {
      const delay = ((i * 7) % n) / n
      const local = clamp((t - delay * 0.5) / 0.5, 0, 1)
      const y = (i / n) * height
      const h = height / n + 1
      dest.save()
      dest.beginPath()
      dest.rect(id === 'tr-rolls' ? 0 : (1 - local) * width * (i % 2 ? 1 : -0.2), y, width * local, h)
      dest.clip()
      dest.drawImage(b, 0, y, width, h, 0, y, width, h)
      dest.restore()
    }
    return true
  }
  if (id === 'tr-honeycomb') {
    dest.drawImage(a, 0, 0)
    dest.save()
    dest.beginPath()
    const r = Math.min(width, height) * 0.09 * (0.4 + t * 2)
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const cx = ((x + (y % 2) * 0.5) / 7) * width
        const cy = (y / 7) * height
        for (let k = 0; k < 6; k += 1) {
          const ang = (k / 6) * Math.PI * 2 + Math.PI / 6
          const px = cx + Math.cos(ang) * r
          const py = cy + Math.sin(ang) * r
          if (k === 0) dest.moveTo(px, py)
          else dest.lineTo(px, py)
        }
        dest.closePath()
      }
    }
    dest.clip()
    dest.drawImage(b, 0, 0)
    dest.restore()
    return true
  }
  if (id === 'tr-puzzle' || id === 'tr-fracture') {
    dest.drawImage(a, 0, 0)
    const cols = 5
    const rows = 4
    const cw = width / cols
    const ch = height / rows
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const delay = ((x * 3 + y * 5) % 11) / 11
        const local = clamp((t - delay * 0.6) / 0.4, 0, 1)
        if (local <= 0) continue
        dest.save()
        dest.translate(x * cw + cw / 2, y * ch + ch / 2)
        dest.rotate(id === 'tr-fracture' ? (1 - local) * 0.4 : 0)
        dest.globalAlpha = local
        dest.drawImage(b, x * cw, y * ch, cw, ch, -cw / 2, -ch / 2, cw, ch)
        dest.restore()
      }
    }
    return true
  }
  if (id === 'tr-circle-out') {
    dest.drawImage(b, 0, 0)
    dest.save()
    dest.beginPath()
    dest.rect(0, 0, width, height)
    dest.arc(width / 2, height / 2, Math.hypot(width, height) * 0.7 * (1 - t), 0, Math.PI * 2, true)
    dest.clip()
    dest.drawImage(a, 0, 0)
    dest.restore()
    return true
  }
  if (id === 'tr-spin-180' || id === 'tr-spin-360' || id === 'tr-vortex' || id === 'tr-kaleido-spin') {
    const turns = id === 'tr-spin-360' || id === 'tr-vortex' ? Math.PI * 2 : Math.PI
    face(dest, a, width, height, 0, 0, 1 - t * 0.25, 1 - t * 0.25, t * turns, 1 - t)
    face(dest, b, width, height, 0, 0, 0.75 + t * 0.25, 0.75 + t * 0.25, (t - 1) * turns, t)
    if (id === 'tr-kaleido-spin') {
      dest.save()
      dest.globalAlpha = 0.28 * amp
      dest.globalCompositeOperation = 'screen'
      dest.drawImage(t < 0.5 ? a : b, 10, 0)
      dest.restore()
    }
    return true
  }
  if (id === 'tr-orbit' || id === 'tr-ferris' || id === 'tr-gallery') {
    dest.fillStyle = '#08080a'
    dest.fillRect(0, 0, width, height)
    const ang = t * Math.PI
    face(dest, a, width, height, Math.cos(ang) * width * 0.38, Math.sin(ang) * height * 0.12, 0.72, 0.72, 0, Math.max(0, 1 - t * 1.1))
    face(dest, b, width, height, Math.cos(ang - Math.PI) * width * 0.38, Math.sin(ang - Math.PI) * height * 0.12, 0.72 + t * 0.28, 0.72 + t * 0.28, 0, t)
    return true
  }
  if (id === 'tr-airplane' || id === 'tr-fall-over') {
    dest.drawImage(b, 0, 0)
    dest.save()
    dest.translate(id === 'tr-airplane' ? width * t : width / 2, id === 'tr-fall-over' ? height * t : height * 0.2 * t)
    dest.rotate(t * (id === 'tr-airplane' ? 0.7 : 1.15))
    dest.globalAlpha = 1 - t
    dest.drawImage(a, id === 'tr-airplane' ? 0 : -width / 2, id === 'tr-fall-over' ? -height / 2 : 0)
    dest.restore()
    return true
  }
  if (id === 'tr-switch') {
    face(dest, a, width, height, t * width * 0.5, 0, 1 - t * 0.15, 1, 0, 1)
    face(dest, b, width, height, (t - 1) * width * 0.5, 0, 0.85 + t * 0.15, 1, 0, 1)
    return true
  }
  if (id === 'tr-crush') {
    dest.drawImage(b, 0, 0)
    dest.save()
    dest.translate(width / 2, height / 2)
    dest.scale(1, Math.max(0.02, 1 - t))
    dest.drawImage(a, -width / 2, -height / 2)
    dest.restore()
    return true
  }
  if (id === 'tr-origami') {
    dest.drawImage(b, 0, 0)
    dest.save()
    dest.beginPath()
    dest.moveTo(0, 0)
    dest.lineTo(width * (1 - t), 0)
    dest.lineTo(0, height * (1 - t))
    dest.closePath()
    dest.clip()
    dest.drawImage(a, 0, 0)
    dest.restore()
    dest.save()
    dest.translate(width * (1 - t), 0)
    dest.transform(Math.max(0.04, 1 - t), t * 0.4, 0, 1, 0, 0)
    dest.globalAlpha = 1 - t * 0.3
    dest.drawImage(a, 0, 0, width * t + 12, height, 0, 0, width * t + 12, height)
    dest.restore()
    return true
  }
  if (id === 'tr-drape') {
    dest.drawImage(b, 0, 0)
    const n = 8
    for (let i = 0; i < n; i += 1) {
      const x = (i / n) * width
      const w = width / n + 1
      dest.save()
      dest.translate(x + w / 2, 0)
      dest.scale(Math.max(0.04, 1 - t), 1)
      dest.drawImage(a, x, 0, w, height, -w / 2, t * height * 0.15, w, height)
      dest.restore()
    }
    return true
  }
  if (id === 'tr-window-3d') {
    dest.drawImage(b, 0, 0)
    dest.save()
    dest.translate(0, 0)
    dest.transform(Math.max(0.04, Math.cos(t * Math.PI * 0.5)), 0.12 * t, 0, 1, 0, 0)
    dest.drawImage(a, 0, 0, width / 2, height, 0, 0, width / 2, height)
    dest.restore()
    dest.save()
    dest.translate(width, 0)
    dest.transform(-Math.max(0.04, Math.cos(t * Math.PI * 0.5)), -0.12 * t, 0, 1, 0, 0)
    dest.drawImage(a, width / 2, 0, width / 2, height, 0, 0, width / 2, height)
    dest.restore()
    return true
  }
  if (id === 'tr-doors-h') {
    dest.drawImage(b, 0, 0)
    dest.save()
    dest.translate(0, 0)
    dest.transform(1, 0, 0, Math.max(0.04, Math.cos(t * Math.PI * 0.5)), 0, 0)
    dest.drawImage(a, 0, 0, width, height / 2, 0, 0, width, height / 2)
    dest.restore()
    dest.save()
    dest.translate(0, height)
    dest.transform(1, 0, 0, -Math.max(0.04, Math.cos(t * Math.PI * 0.5)), 0, 0)
    dest.drawImage(a, 0, height / 2, width, height / 2, 0, 0, width, height / 2)
    dest.restore()
    return true
  }
  if (id === 'tr-cards-cascade') {
    dest.drawImage(a, 0, 0)
    for (let i = 0; i < 4; i += 1) {
      const local = clamp((t - i * 0.12) / 0.55, 0, 1)
      dest.save()
      dest.globalAlpha = local
      dest.translate(0, (1 - local) * -height * 0.35)
      dest.rotate((1 - local) * -0.08)
      dest.drawImage(b, 0, 0)
      dest.restore()
    }
    return true
  }
  if (id === 'tr-fly-through' || id === 'tr-prestige') {
    dest.fillStyle = '#000'
    dest.fillRect(0, 0, width, height)
    face(dest, a, width, height, 0, 0, 1 + t * 2.4 * amp, 1 + t * 2.4 * amp, 0, 1 - t)
    face(dest, b, width, height, 0, 0, 0.08 + t * 0.92, 0.08 + t * 0.92, 0, t)
    return true
  }
  if (id === 'tr-box-unfold') {
    dest.fillStyle = '#111'
    dest.fillRect(0, 0, width, height)
    dest.save()
    dest.translate(width / 2, height / 2)
    dest.scale(Math.max(0.04, t), Math.max(0.04, t))
    dest.drawImage(b, -width / 2, -height / 2)
    dest.restore()
    dest.save()
    dest.globalAlpha = 1 - t
    dest.drawImage(a, 0, 0)
    dest.restore()
    return true
  }
  if (id === 'tr-glitch-block' || id === 'tr-datamosh') {
    const src = t < 0.5 ? a : b
    dest.drawImage(src, 0, 0)
    const n = 8
    for (let i = 0; i < n; i += 1) {
      const y = (((i * 47 + progress * 90) % 1) * height)
      const h = 12 + (i % 4) * 10
      dest.drawImage(src, 0, y, width, h, Math.sin(progress * 18 + i) * 28 * amp, y, width, h)
    }
    dest.globalAlpha = t
    dest.drawImage(b, 0, 0)
    dest.globalAlpha = 1
    return true
  }
  if (id === 'tr-slice-h') {
    dest.drawImage(a, 0, 0)
    const n = 9
    for (let i = 0; i < n; i += 1) {
      const y = (i / n) * height
      const h = height / n + 1
      const dx = (i % 2 === 0 ? 1 : -1) * t * width * 0.55
      dest.drawImage(b, 0, y, width, h, dx, y, width, h)
    }
    return true
  }
  if (id === 'tr-skew') {
    dest.save()
    dest.transform(1, 0, t * 0.45 * amp, 1, -t * 40, 0)
    dest.globalAlpha = 1 - t
    dest.drawImage(a, 0, 0)
    dest.restore()
    dest.save()
    dest.transform(1, 0, (t - 1) * 0.45 * amp, 1, (1 - t) * 40, 0)
    dest.globalAlpha = t
    dest.drawImage(b, 0, 0)
    dest.restore()
    return true
  }
  if (id === 'tr-wave' || id === 'tr-twist' || id === 'tr-melt') {
    dest.drawImage(a, 0, 0)
    const n = 20
    for (let i = 0; i < n; i += 1) {
      const y = (i / n) * height
      const h = height / n + 1
      const dx =
        id === 'tr-twist'
          ? Math.sin((i / n) * Math.PI * 2 + t * 6) * 40 * t * amp
          : id === 'tr-melt'
            ? 0
            : Math.sin((i / n) * Math.PI * 4 + t * 8) * 28 * amp
      const dy = id === 'tr-melt' ? t * h * 3 : 0
      dest.drawImage(b, 0, y, width, h, dx, y + dy, width, h)
    }
    dest.globalAlpha = t * 0.45
    dest.drawImage(b, 0, 0)
    dest.globalAlpha = 1
    return true
  }
  if (id === 'tr-mirror') {
    dest.save()
    dest.beginPath()
    dest.rect(0, 0, width / 2, height)
    dest.clip()
    dest.translate(width * t * 0.5, 0)
    dest.scale(-1, 1)
    dest.drawImage(a, -width, 0)
    dest.restore()
    dest.save()
    dest.beginPath()
    dest.rect(width / 2, 0, width / 2, height)
    dest.clip()
    dest.globalAlpha = t
    dest.drawImage(b, 0, 0)
    dest.restore()
    dest.globalAlpha = t
    dest.drawImage(b, 0, 0)
    dest.globalAlpha = 1
    return true
  }
  if (id === 'tr-rotate-scale-fade' || id === 'tr-simple-zoom-out') {
    face(dest, a, width, height, 0, 0, 1 - t * 0.55, 1 - t * 0.55, id === 'tr-rotate-scale-fade' ? t * 0.5 : 0, 1 - t)
    face(dest, b, width, height, 0, 0, 0.55 + t * 0.45, 0.55 + t * 0.45, 0, t)
    return true
  }
  if (id === 'tr-left-right') {
    dest.drawImage(b, 0, 0)
    dest.drawImage(a, 0, 0, width / 2, height, -t * width * 0.5, 0, width / 2, height)
    dest.drawImage(a, width / 2, 0, width / 2, height, width / 2 + t * width * 0.5, 0, width / 2, height)
    dest.save()
    dest.globalAlpha = t
    dest.drawImage(b, 0, 0)
    dest.restore()
    return true
  }
  if (id === 'tr-top-bottom') {
    dest.drawImage(b, 0, 0)
    dest.drawImage(a, 0, 0, width, height / 2, 0, -t * height * 0.5, width, height / 2)
    dest.drawImage(a, 0, height / 2, width, height / 2, 0, height / 2 + t * height * 0.5, width, height / 2)
    return true
  }

  if (id === 'tr-whip-circle' || id === 'tr-sway') {
    const ang = id === 'tr-whip-circle' ? t * Math.PI * 2 : Math.sin(t * Math.PI) * 0.35 * amp
    face(dest, a, width, height, Math.sin(ang) * width * 0.4, 0, 1.06, 1.06, ang * 0.15, 1 - t)
    face(dest, b, width, height, -Math.sin(ang) * width * 0.4, 0, 1.06, 1.06, -ang * 0.15, t)
    return true
  }
  if (id === 'tr-recoil') {
    const e = t < 0.7 ? (t / 0.7) * 1.2 : 1.2 - (t - 0.7) * 0.67
    face(dest, a, width, height, -e * width, 0, 1, 1, 0, 1 - t)
    face(dest, b, width, height, (1 - e) * width, 0, 1, 1, 0, t)
    return true
  }
  if (id === 'tr-snap-cut' || id === 'tr-impact' || id === 'tr-scale-snap') {
    const hit = Math.sin(t * Math.PI)
    dest.drawImage(t < 0.5 ? a : b, 0, 0)
    face(dest, t < 0.5 ? a : b, width, height, 0, 0, 1 + hit * 0.22 * amp, 1 + hit * 0.22 * amp)
    dest.fillStyle = `rgba(255,255,255,${id === 'tr-impact' ? hit * 0.35 : 0})`
    dest.fillRect(0, 0, width, height)
    return true
  }
  if (id === 'tr-zoom-blur-in' || id === 'tr-macro-zoom' || id === 'tr-kenburns') {
    const z = id === 'tr-kenburns' ? 1 + t * 0.18 : 1 + t * (id === 'tr-macro-zoom' ? 1.1 : 0.7) * amp
    dest.filter = id === 'tr-zoom-blur-in' ? `blur(${(1 - t) * 8}px)` : 'none'
    face(dest, a, width, height, 0, 0, z, z, 0, 1 - t)
    dest.filter = id === 'tr-zoom-blur-in' ? `blur(${t * 8}px)` : 'none'
    face(dest, b, width, height, 0, 0, 0.7 + t * 0.3, 0.7 + t * 0.3, 0, t)
    dest.filter = 'none'
    return true
  }
  if (id === 'tr-punch-out') {
    face(dest, a, width, height, 0, 0, 1 - t * 0.55, 1 - t * 0.55, 0, 1 - t)
    face(dest, b, width, height, 0, 0, 1.45 - t * 0.45, 1.45 - t * 0.45, 0, t)
    return true
  }
  if (id === 'tr-fish-eye' || id === 'tr-tiny-planet') {
    dest.drawImage(a, 0, 0)
    dest.save()
    dest.translate(width / 2, height / 2)
    dest.scale(id === 'tr-tiny-planet' ? 0.2 + t * 0.8 : 1 + Math.sin(t * Math.PI) * 0.35, 0.2 + t * 0.8)
    dest.rotate(id === 'tr-tiny-planet' ? t * 0.4 : 0)
    dest.globalAlpha = t
    dest.drawImage(b, -width / 2, -height / 2)
    dest.restore()
    dest.globalAlpha = 1 - t
    dest.drawImage(a, 0, 0)
    dest.globalAlpha = 1
    return true
  }
  if (id === 'tr-flash-warm' || id === 'tr-flash-cool' || id === 'tr-dip-blue' || id === 'tr-dip-orange') {
    dest.drawImage(t < 0.5 ? a : b, 0, 0)
    const peak = Math.sin(t * Math.PI)
    dest.fillStyle =
      id === 'tr-flash-warm' || id === 'tr-dip-orange'
        ? `rgba(255,160,70,${peak * 0.7 * amp})`
        : `rgba(80,160,255,${peak * 0.7 * amp})`
    dest.fillRect(0, 0, width, height)
    dest.globalAlpha = Math.max(0, t * 2 - 1)
    dest.drawImage(b, 0, 0)
    dest.globalAlpha = 1
    return true
  }
  if (id === 'tr-cover-left') {
    dest.drawImage(a, 0, 0)
    dest.drawImage(b, (t - 1) * width, 0)
    return true
  }
  if (id === 'tr-cover-right') {
    dest.drawImage(a, 0, 0)
    dest.drawImage(b, (1 - t) * width, 0)
    return true
  }
  if (id === 'tr-uncover-up') {
    dest.drawImage(b, 0, 0)
    dest.drawImage(a, 0, -t * height)
    return true
  }
  if (id === 'tr-uncover-down') {
    dest.drawImage(b, 0, 0)
    dest.drawImage(a, 0, t * height)
    return true
  }
  if (id === 'tr-slide-rotate') {
    face(dest, a, width, height, -t * width, 0, 1, 1, t * 0.35, 1)
    face(dest, b, width, height, (1 - t) * width, 0, 1, 1, (t - 1) * 0.35, 1)
    return true
  }
  if (id === 'tr-stack-slide' || id === 'tr-parallax') {
    dest.drawImage(a, -t * width * (id === 'tr-parallax' ? 0.35 : 0.7), 0)
    dest.globalAlpha = 0.7
    dest.drawImage(a, -t * width * 0.9, 8)
    dest.globalAlpha = 1
    dest.drawImage(b, (1 - t) * width * (id === 'tr-parallax' ? 0.35 : 0.7), 0)
    return true
  }
  if (id === 'tr-overshoot' || id === 'tr-bounce-up') {
    const e = t < 0.72 ? (t / 0.72) * 1.14 : 1.14 - (t - 0.72) * 0.5
    dest.drawImage(a, 0, 0)
    if (id === 'tr-bounce-up') dest.drawImage(b, 0, (1 - e) * height)
    else dest.drawImage(b, (1 - e) * width, 0)
    return true
  }
  if (id === 'tr-push-diag') {
    dest.drawImage(a, -t * width, -t * height * 0.4)
    dest.drawImage(b, (1 - t) * width, (1 - t) * height * 0.4)
    return true
  }
  if (id === 'tr-wipe-diag2') {
    wipeShape(dest, a, b, (ctx) => {
      ctx.moveTo(width, 0)
      ctx.lineTo(width, height * t * 1.4)
      ctx.lineTo(width - width * t * 1.4, 0)
      ctx.closePath()
    })
    return true
  }
  if (id === 'tr-iris-diamond' || id === 'tr-iris-oval' || id === 'tr-center-out') {
    wipeShape(dest, a, b, (ctx) => {
      const cx = width / 2
      const cy = height / 2
      if (id === 'tr-iris-diamond') {
        const r = Math.max(width, height) * t
        ctx.moveTo(cx, cy - r)
        ctx.lineTo(cx + r, cy)
        ctx.lineTo(cx, cy + r)
        ctx.lineTo(cx - r, cy)
        ctx.closePath()
      } else if (id === 'tr-iris-oval') {
        ctx.ellipse(cx, cy, width * 0.7 * t, height * 0.45 * t, 0, 0, Math.PI * 2)
      } else {
        ctx.rect(cx - (width * t) / 2, cy - (height * t) / 2, width * t, height * t)
      }
    })
    return true
  }
  if (id === 'tr-venetian-h') {
    dest.drawImage(a, 0, 0)
    dest.save()
    dest.beginPath()
    const slats = 12
    for (let i = 0; i < slats; i += 1) {
      dest.rect((i / slats) * width, 0, (width / slats) * t, height)
    }
    dest.clip()
    dest.drawImage(b, 0, 0)
    dest.restore()
    return true
  }
  if (id === 'tr-clock-half') {
    wipeShape(dest, a, b, (ctx) => {
      ctx.moveTo(width / 2, height / 2)
      ctx.arc(width / 2, height / 2, Math.hypot(width, height), -Math.PI / 2, -Math.PI / 2 + t * Math.PI)
      ctx.closePath()
    })
    return true
  }
  if (id === 'tr-barndoor-diag' || id === 'tr-split-diag') {
    dest.drawImage(b, 0, 0)
    dest.save()
    dest.beginPath()
    dest.moveTo(0, 0)
    dest.lineTo(width * (1 - t), 0)
    dest.lineTo(0, height * (1 - t))
    dest.closePath()
    dest.clip()
    dest.drawImage(a, 0, 0)
    dest.restore()
    dest.save()
    dest.beginPath()
    dest.moveTo(width, height)
    dest.lineTo(width * t, height)
    dest.lineTo(width, height * t)
    dest.closePath()
    dest.clip()
    dest.drawImage(a, 0, 0)
    dest.restore()
    return true
  }
  if (id === 'tr-plus-wipe' || id === 'tr-ring-wipe' || id === 'tr-slot' || id === 'tr-edges-in') {
    dest.drawImage(a, 0, 0)
    dest.save()
    dest.beginPath()
    if (id === 'tr-plus-wipe') {
      dest.rect((width - width * t) / 2, 0, width * t, height)
      dest.rect(0, (height - height * t) / 2, width, height * t)
    } else if (id === 'tr-ring-wipe') {
      dest.arc(width / 2, height / 2, Math.hypot(width, height) * 0.55 * t, 0, Math.PI * 2)
      dest.arc(width / 2, height / 2, Math.hypot(width, height) * 0.25 * t, 0, Math.PI * 2, true)
    } else if (id === 'tr-slot') {
      dest.rect(0, (height - height * 0.18 * (0.3 + t)) / 2, width * t, height * 0.18 * (0.3 + t))
    } else {
      dest.rect(0, 0, width, height * t * 0.5)
      dest.rect(0, height * (1 - t * 0.5), width, height * t * 0.5)
      dest.rect(0, 0, width * t * 0.5, height)
      dest.rect(width * (1 - t * 0.5), 0, width * t * 0.5, height)
    }
    dest.clip()
    dest.drawImage(b, 0, 0)
    dest.restore()
    return true
  }
  if (id === 'tr-pixel-wipe') {
    dest.drawImage(a, 0, 0)
    const n = 12
    const cw = width / n
    const ch = height / n
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        if ((x + y) / (n * 2) > t) continue
        dest.drawImage(b, x * cw, y * ch, cw, ch, x * cw, y * ch, cw, ch)
      }
    }
    return true
  }
  if (id === 'tr-slash-wipe' || id === 'tr-corner-wipe') {
    wipeShape(dest, a, b, (ctx) => {
      if (id === 'tr-slash-wipe') {
        ctx.moveTo(0, height)
        ctx.lineTo(width * t * 1.5, height)
        ctx.lineTo(width * t * 1.5 - height, 0)
        ctx.lineTo(0, 0)
        ctx.closePath()
      } else {
        const s = width * t
        ctx.rect(0, 0, s, s)
        ctx.rect(width - s, 0, s, s)
        ctx.rect(0, height - s, s, s)
        ctx.rect(width - s, height - s, s, s)
      }
    })
    return true
  }
  if (id === 'tr-spin-ccw' || id === 'tr-tilt-spin' || id === 'tr-zoom-rotate-ccw') {
    face(dest, a, width, height, 0, 0, 1 + t * 0.2, 1 + t * 0.2, -t * Math.PI, 1 - t)
    face(dest, b, width, height, 0, 0, 0.8 + t * 0.2, 0.8 + t * 0.2, (1 - t) * Math.PI, t)
    return true
  }
  if (id === 'tr-wheel' || id === 'tr-helix' || id === 'tr-roll-360') {
    dest.fillStyle = '#050506'
    dest.fillRect(0, 0, width, height)
    const ang = t * Math.PI * 2
    face(dest, a, width, height, Math.cos(ang) * width * 0.2, Math.sin(ang) * height * 0.08, 1 - t * 0.3, 1 - t * 0.3, id === 'tr-helix' ? ang : t * 0.4, 1 - t)
    face(dest, b, width, height, -Math.cos(ang) * width * 0.2, -Math.sin(ang) * height * 0.08, 0.7 + t * 0.3, 0.7 + t * 0.3, id === 'tr-roll-360' ? ang : 0, t)
    return true
  }
  if (id === 'tr-cube-spin2') {
    cube(dest, a, b, width, height, (t * 1.15) % 1, t < 0.5 ? 'x' : 'y', 1)
    return true
  }
  if (id === 'tr-prism-3d' || id === 'tr-turntable' || id === 'tr-billboard') {
    dest.fillStyle = '#08080a'
    dest.fillRect(0, 0, width, height)
    const ang = t * Math.PI
    face(dest, a, width, height, -Math.sin(ang) * width * 0.4, 0, Math.max(0.08, Math.cos(ang)), 1, 0, Math.max(0, Math.cos(ang)))
    face(dest, b, width, height, Math.cos(ang) * width * 0.4, 0, Math.max(0.08, Math.sin(ang)), 1, 0, Math.max(0, Math.sin(ang)))
    return true
  }
  if (id === 'tr-flip-diag') {
    dest.fillStyle = '#050506'
    dest.fillRect(0, 0, width, height)
    const k = t < 0.5 ? 1 - t * 2 : (t - 0.5) * 2
    dest.save()
    dest.translate(width / 2, height / 2)
    dest.rotate(Math.PI / 4)
    dest.scale(Math.max(0.02, k), 1)
    dest.rotate(-Math.PI / 4)
    dest.drawImage(t < 0.5 ? a : b, -width / 2, -height / 2)
    dest.restore()
    return true
  }
  if (id === 'tr-swing' || id === 'tr-gate') {
    dest.drawImage(b, 0, 0)
    dest.save()
    dest.translate(id === 'tr-swing' ? width / 2 : 0, 0)
    dest.rotate(t * (id === 'tr-swing' ? 1.05 : 1.35) * (id === 'tr-gate' ? 1 : -1))
    dest.globalAlpha = 1 - t
    dest.drawImage(a, id === 'tr-swing' ? -width / 2 : 0, 0)
    dest.restore()
    return true
  }
  if (id === 'tr-louver') {
    dest.drawImage(a, 0, 0)
    const n = 8
    for (let i = 0; i < n; i += 1) {
      const y = (i / n) * height
      const h = height / n + 1
      const local = clamp((t - i * 0.06) / 0.55, 0, 1)
      dest.save()
      dest.translate(width / 2, y + h / 2)
      dest.scale(1, Math.max(0.02, Math.cos(local * Math.PI * 0.5)))
      dest.drawImage(local < 0.5 ? a : b, 0, y, width, h, -width / 2, -h / 2, width, h)
      dest.restore()
    }
    return true
  }
  if (id === 'tr-stack-3d' || id === 'tr-card-throw') {
    dest.drawImage(a, 0, 0)
    face(dest, b, width, height, (1 - t) * width * 0.55, (1 - t) * -30, 0.7 + t * 0.3, 0.7 + t * 0.3, (1 - t) * 0.25, t)
    return true
  }
  if (id === 'tr-page-down') {
    pageCurl(dest, a, b, width, height, t, true)
    return true
  }
  if (id === 'tr-scroll' || id === 'tr-peel-bottom') {
    dest.drawImage(b, 0, 0)
    dest.save()
    dest.translate(0, id === 'tr-scroll' ? -t * height : height * t)
    dest.scale(1, id === 'tr-peel-bottom' ? Math.max(0.04, 1 - t) : 1)
    dest.drawImage(a, 0, id === 'tr-peel-bottom' ? -height * t : 0)
    dest.restore()
    return true
  }
  if (id === 'tr-fold-diag' || id === 'tr-leaflet') {
    dest.drawImage(b, 0, 0)
    dest.save()
    dest.beginPath()
    dest.moveTo(0, 0)
    dest.lineTo(width * (1 - t), 0)
    dest.lineTo(0, height)
    dest.closePath()
    dest.clip()
    dest.drawImage(a, 0, 0)
    dest.restore()
    dest.save()
    dest.translate(width * (1 - t), 0)
    dest.transform(Math.max(0.04, Math.cos(t * Math.PI * 0.5)), 0.2 * t, 0, 1, 0, 0)
    dest.drawImage(a, 0, 0, width * t + 10, height, 0, 0, width * t + 10, height)
    dest.restore()
    return true
  }
  if (id === 'tr-door-slide') {
    dest.drawImage(b, 0, 0)
    dest.drawImage(a, 0, 0, width / 2, height, -t * width * 0.5, 0, width / 2, height)
    dest.drawImage(a, width / 2, 0, width / 2, height, width / 2 + t * width * 0.5, 0, width / 2, height)
    return true
  }
  if (id === 'tr-slice-v') {
    dest.drawImage(a, 0, 0)
    const n = 8
    for (let i = 0; i < n; i += 1) {
      const x = (i / n) * width
      const w = width / n + 1
      dest.drawImage(b, x, 0, w, height, x, (i % 2 === 0 ? 1 : -1) * t * height * 0.45, w, height)
    }
    dest.globalAlpha = t
    dest.drawImage(b, 0, 0)
    dest.globalAlpha = 1
    return true
  }
  if (id === 'tr-rgb-zoom' || id === 'tr-chromatic') {
    dest.save()
    dest.globalCompositeOperation = 'screen'
    dest.drawImage(t < 0.5 ? a : b, -12 * amp * Math.sin(t * Math.PI), 0)
    dest.drawImage(t < 0.5 ? a : b, 12 * amp * Math.sin(t * Math.PI), 0)
    dest.restore()
    dest.globalAlpha = 0.7
    face(dest, t < 0.5 ? a : b, width, height, 0, 0, 1 + t * 0.15, 1 + t * 0.15)
    dest.globalAlpha = t
    dest.drawImage(b, 0, 0)
    dest.globalAlpha = 1
    return true
  }
  if (id === 'tr-jitter' || id === 'tr-invert-cut' || id === 'tr-posterize') {
    dest.drawImage(t < 0.5 ? a : b, 0, 0)
    if (id === 'tr-jitter') {
      const j = Math.sin(t * Math.PI) * 16 * amp
      dest.drawImage(t < 0.5 ? a : b, Math.sin(progress * 40) * j, Math.cos(progress * 30) * j * 0.4)
    }
    dest.fillStyle =
      id === 'tr-invert-cut'
        ? `rgba(255,255,255,${Math.sin(t * Math.PI) * 0.45})`
        : id === 'tr-posterize'
          ? `rgba(40,0,80,${Math.sin(t * Math.PI) * 0.35})`
          : 'transparent'
    dest.globalCompositeOperation = id === 'tr-invert-cut' ? 'difference' : 'source-over'
    dest.fillRect(0, 0, width, height)
    dest.globalCompositeOperation = 'source-over'
    dest.globalAlpha = Math.max(0, t * 2 - 1)
    dest.drawImage(b, 0, 0)
    dest.globalAlpha = 1
    return true
  }
  if (id === 'tr-scan-wipe' || id === 'tr-block-drop') {
    dest.drawImage(a, 0, 0)
    if (id === 'tr-scan-wipe') {
      dest.save()
      dest.beginPath()
      dest.rect(0, 0, width, height * t)
      dest.clip()
      dest.drawImage(b, 0, 0)
      dest.restore()
      dest.fillStyle = `rgba(180,255,255,${0.35 * Math.sin(t * Math.PI)})`
      dest.fillRect(0, height * t - 3, width, 6)
    } else {
      const n = 6
      const cw = width / n
      const ch = height / n
      for (let y = 0; y < n; y += 1) {
        for (let x = 0; x < n; x += 1) {
          const delay = (x + y) / (n * 2)
          const local = clamp((t - delay) / 0.45, 0, 1)
          dest.drawImage(b, x * cw, y * ch, cw, ch, x * cw, y * ch + (1 - local) * -height * 0.4, cw, ch)
        }
      }
    }
    return true
  }

  return false
}
