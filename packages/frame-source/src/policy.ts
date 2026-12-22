/**
 * 取帧策略：全是纯函数，不碰任何浏览器 API，所以可以单独跑数值验证。
 *
 * 这一层存在的理由是：「拖动时莫名很慢」「转场某一侧错帧」这类问题绝大多数是**策略 bug**，
 * 不是解码器 bug。把策略隔离成纯函数，就能不开解码器直接验证它。
 */

/**
 * 不知道关键帧在哪时：目标在解码器当前位置**之后**多少帧以内值得顺序解码过去，超过就 seek。
 *
 * 30fps 下 60 帧 = 2 秒。往回一律 seek —— 解码器只能向前读。
 * 知道关键帧位置时不用这个固定阈值，见 `planAccess` 的第三个参数。
 */
export const ROLL_FORWARD_FRAMES = 60

/**
 * 重开一次解码器（seek）折合多少帧的顺序解码。
 *
 * 实测（RTX 4070 SUPER，Chromium WebCodecs 硬解）：顺序解码一帧 1~2ms，
 * 而重开迭代器要建新的解码器、从关键帧重新起解，固定开销约 30~60ms。
 * 取 24 帧：目标所在的那一组画面（GOP）的关键帧比当前位置靠后，且从关键帧解到目标
 * 比从当前位置前滚少 24 帧以上，才值得 seek。
 */
export const SEEK_PENALTY_FRAMES = 24

/** 怎么把解码器移到目标帧。 */
export type Access =
  | { kind: 'roll'; frames: number }
  | { kind: 'seek' }

/**
 * `nextIndex` = 解码器下一次吐出来的会是第几帧（`null` = 刚 seek 完 / 还没开始，位置未知）。
 * `keyIndex` = 目标帧之前（含）最近的关键帧是第几帧（不知道就不传）。
 *
 * 有关键帧位置时决策是精确的：
 * - 关键帧不比当前位置靠后（同一组画面里）→ 前滚。seek 也得从这个关键帧起解，只会解得更多；
 * - 关键帧在当前位置之后 → 比较「从关键帧解到目标」和「从当前位置前滚到目标」，
 *   前者加上重开解码器的固定开销还更少才 seek。
 *
 * 原来只有固定的 60 帧阈值：代理素材四分之一秒一个关键帧，目标在 40 帧之外时
 * 从关键帧起解只要 10 帧，却老老实实前滚了 40 帧；原始素材两秒一个关键帧，
 * 目标在 70 帧之外、但其实还在同一组画面里时，又去 seek 一次、从关键帧重解 100 多帧。
 */
export function planAccess(nextIndex: number | null, target: number, keyIndex?: number | null): Access {
  if (nextIndex === null) return { kind: 'seek' }
  if (target < nextIndex) return { kind: 'seek' }
  const ahead = target - nextIndex
  if (keyIndex === undefined || keyIndex === null) {
    return ahead <= ROLL_FORWARD_FRAMES ? { kind: 'roll', frames: ahead } : { kind: 'seek' }
  }
  if (keyIndex <= nextIndex) return { kind: 'roll', frames: ahead }
  return target - keyIndex + SEEK_PENALTY_FRAMES < ahead ? { kind: 'seek' } : { kind: 'roll', frames: ahead }
}

/**
 * 第 `index` 帧的探测时间戳（秒）。
 *
 * mediabunny 的 `samples(from)` 语义是「从时间戳 ≤ from 的最后一帧开始」，
 * 和 Olive / Concat 的 floor 语义一致。所以要取第 N 帧，就把探测点放在**这一帧展示区间的中部**：
 * `(N + 0.5) / fps`。
 *
 * 为什么必须加这半帧：帧边界上的时间戳会被浮点误差和容器时基推到边界之外，
 * 直接用 `N / fps` 有可能 floor 到第 N-1 帧 —— 表现就是整条时间线的画面差一帧。
 */
export function frameProbeSec(index: number, fps: number): number {
  return (Math.max(0, index) + 0.5) / Math.max(1e-6, fps)
}

/** 时间戳（秒）落在第几帧上。和 `frameProbeSec` 互逆。 */
export function frameAtSec(seconds: number, fps: number): number {
  return Math.max(0, Math.floor(seconds * Math.max(1e-6, fps) + 1e-6))
}

/**
 * 解码器吐出来的那一帧，算它是第几帧。
 *
 * 用**四舍五入**而不是向下取整：解码器上报的是这一帧真实的展示时间戳，
 * 在 29.97 这种非整数帧率、或者时基换算有误差时它不会正好落在 `N / fps` 上，
 * 向下取整会把边界上的帧算成前一帧（整条时间线差一帧）。
 */
export function indexOfTimestamp(seconds: number, fps: number): number {
  return Math.max(0, Math.round(seconds * Math.max(1e-6, fps)))
}

/**
 * 这个源帧号会不会被时间线取到（时间线按 `gridFps` 走，素材是 `srcFps`）。
 *
 * 引擎取帧的换算是 `源帧号 = round(时间线源帧 / gridFps × srcFps)`（见 `indexOfTimestamp`），
 * 所以 60fps 素材放进 30fps 时间线，只有偶数帧会被取到；50fps 进 30fps 是五取三。
 * 解码器顺序前滚时路上的每一帧都要解，但只有「会被取到」的才值得转换成图片缓存起来 ——
 * 转换（画到画布 + 生成 ImageBitmap）的成本和解码同阶，白转一半等于白干一半。
 *
 * 只按 1 倍速算：变速片段取到的帧不在这个网格上，它们会走「目标帧总是转换」那条路，
 * 最坏只是少缓存几帧，不会取错帧。素材帧率不高于时间线时每一帧都会被取到。
 */
export function onFrameGrid(index: number, srcFps: number, gridFps: number): boolean {
  if (!(gridFps > 0) || !(srcFps > 0)) return true
  if (srcFps <= gridFps * 1.001) return true
  const k = Math.round((index / srcFps) * gridFps)
  for (let candidate = k - 1; candidate <= k + 1; candidate += 1) {
    if (candidate < 0) continue
    if (Math.round((candidate / gridFps) * srcFps) === index) return true
  }
  return false
}

/**
 * 解码档位：把「这一帧最终要显示多大」换算成「解码/缓存成多大」。
 *
 * 为什么不按原始分辨率缓存：预览画布通常远小于素材（4K 素材 + 1080p 工程），
 * 按输出尺寸缓存能让缓存密度和绘制成本都降到 1/4。而档位取 2 的幂次对齐，
 * 是为了让「稍微改一下工程尺寸」不会把整个缓存作废。
 *
 * 档位从素材原始尺寸开始不断折半，直到再折半就覆盖不住需求为止；
 * 永远不超过素材本身的尺寸（放大没有意义，只是浪费显存）。
 *
 * **不要改成「直接返回 want」**：折半是保持宽高比的，而 `reader.ts` 画到画布用的是
 * `fit: 'fill'`（拉满、不保宽高比），它的不变形完全依赖这里给出的档位与素材同比例。
 */
export function levelFor(
  source: { width: number; height: number },
  want: { width: number; height: number }
): { width: number; height: number } {
  const even = (w: number, h: number): { width: number; height: number } => ({
    width: Math.max(2, w & ~1),
    height: Math.max(2, h & ~1)
  })
  let level = even(source.width, source.height)
  for (; ;) {
    const half = even(Math.floor(level.width / 2), Math.floor(level.height / 2))
    if (half.width < want.width || half.height < want.height) break
    if (half.width === level.width && half.height === level.height) break
    level = half
  }
  return level
}

/**
 * 缓存键。**只有这三样**进键：文件、解码档位、帧号。
 *
 * 裁剪、效果链、不透明度一律不进键 —— 它们是在取出之后施加的。
 * 拧一个效果旋钮的代价应该是「每帧一次滤镜」，而不是「每帧一次解码」。
 */
export function frameKey(path: string, level: { width: number; height: number }, index: number): string {
  return `${path}|${level.width}x${level.height}|${index}`
}

/** 帧号夹到素材范围内。素材之外最诚实的画面就是最后一帧。 */
export function clampIndex(index: number, frameCount: number | null): number {
  const at = Math.max(0, Math.round(index))
  if (frameCount === null || frameCount <= 0) return at
  return Math.min(at, frameCount - 1)
}

/** 一张缓存帧占多少字节（RGBA）。用于按字节预算淘汰。 */
export function frameBytes(level: { width: number; height: number }): number {
  return Math.max(1, level.width * level.height * 4)
}
