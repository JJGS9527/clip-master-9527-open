/**
 * `@kb/frame-source` —— 真正的解码管线：按帧号取帧。
 *
 * 它取代 `HTMLVideoElement` 作为时间线预览与导出的取帧层。
 * 区别不在有没有硬件解码（`<video>` 内部也有），而在 API 语义：
 *
 * | | `<video>` | 这里（WebCodecs / mediabunny） |
 * |---|---|---|
 * | 能说什么 | `currentTime = 4.5667` / `play()` | `frameAt(url, 137, size)` |
 * | 能要「第 137 帧」吗 | 不能，只能给秒数 | 能，帧号是唯一坐标 |
 * | 时钟归谁 | 解码器（play 后按墙钟自己跑） | 调用方（不问就不出帧） |
 * | 拿一帧的代价 | seek 10~500ms + readyState 掉级 | 命中是哈希查表，未命中才解码 |
 *
 * 非线性编辑要的是后者：播放头是唯一坐标，帧号是它的纯函数，不累加、不漂移；
 * 拿不到就返回 null，绝不悄悄给一张邻近的错帧。
 */

export { FrameCache } from './cache'
export type { CachedFrame, FrameCacheStats } from './cache'
export {
  ROLL_FORWARD_FRAMES,
  SEEK_PENALTY_FRAMES,
  clampIndex,
  frameAtSec,
  frameBytes,
  frameKey,
  frameProbeSec,
  indexOfTimestamp,
  levelFor,
  onFrameGrid,
  planAccess
} from './policy'
export type { Access } from './policy'
export { LevelReader, MediaHandle } from './reader'
export type { MediaFacts, PullOptions, PullStats } from './reader'
export { FrameSourcePool } from './pool'
export type { FrameRequestOptions, FrameSourceStats, ReadAheadItem } from './pool'
