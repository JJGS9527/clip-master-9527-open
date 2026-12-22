import { previewLog } from './previewLog'

export type ClockListener = (frame: number) => void

export class PreviewClock {
  fps: number
  frame = 0
  playing = false
  private readonly onFrame: ClockListener
  private readonly onStop: () => void
  private raf = 0
  private maxFrame = 0
  /**
   * 播放锚点：起始帧 + 起始墙钟时刻。
   *
   * 每一帧的位置都从这两个值**直接算**（`anchorFrame + 墙钟经过的帧数`），不做累加。
   * 原来的写法是累加式的，而且带 `Math.min(3, wanted)` 上限：渲染跟不上时只推进 3 帧、
   * `lastTs` 也只消费 3 帧的时间，**剩下的欠账永远不补** —— 时间线时钟于是系统性地
   * 落后于墙钟（日志里的「被夹住次数」和「画面比实际时间慢」就是这件事）。
   *
   * 这个落后是转场抽搐的根因：`<video>` 被 play() 之后跑的是墙钟，不会因为我们
   * canvas 合成慢就慢下来，于是「引擎认为该取的源时间」和「解码器实际在的位置」
   * 以我们掉帧的速率持续拉开；漂移越过容差就被 syncExtra 拉回去，而 seek 会让
   * readyState 掉到 1，那几帧转场某一侧压根画不出来 —— 表现就是画面高频抽动。
   * 转场帧是整个引擎最贵的帧，掉帧率峰值正好在窗口里，所以这是个自我强化的回路。
   *
   * 改成锚点式之后：掉的是**输出帧**（少画几次），不是**时间**。时间线时钟和解码器
   * 都跟墙钟，漂移恒≈0，纠偏几乎不再触发。副作用是渲染慢时预览会跳帧而不是变慢 ——
   * 这正是「实时预览」该有的语义，而且顺带修掉了视频落后于音频的 A/V 失同步
   * （混音器本来就按墙钟出声）。
   */
  private anchorFrame = 0
  private anchorTs = 0

  constructor(fps: number, onFrame: ClockListener, onStop: () => void) {
    this.fps = fps
    this.onFrame = onFrame
    this.onStop = onStop
  }

  setMaxFrame(maxFrame: number): void {
    this.maxFrame = Math.max(0, maxFrame)
  }

  seek(frame: number): void {
    this.frame = Math.max(0, Math.min(frame, this.maxFrame))
    // 播放中跳转必须重新打锚，否则下一次 loop 会用旧锚点把播放头拽回去
    if (this.playing) {
      this.anchorFrame = this.frame
      this.anchorTs = performance.now()
    }
    this.onFrame(this.frame)
  }

  step(delta: number): void {
    this.seek(this.frame + delta)
  }

  play(): void {
    if (this.playing) return
    this.playing = true
    const rewound = this.frame >= this.maxFrame
    if (rewound) this.frame = 0
    this.anchorFrame = this.frame
    this.anchorTs = performance.now()
    previewLog.info('clock', '开始播放', {
      起始帧: this.frame,
      结束帧: this.maxFrame,
      fps: this.fps,
      从头重播: rewound
    })
    if (this.maxFrame <= 0) {
      // 时间线是空的（或还没设 maxFrame）：播放会立刻结束，用户看到「按了播放没反应」
      previewLog.warn('clock', 'maxFrame 为 0，时间线上没有可播放内容')
    }
    // 跳帧统计：advance>1 说明这一帧渲染没跟上；maxJump 是最严重的一次
    let ticks = 0
    let skipped = 0
    let maxJump = 0
    const startedAt = performance.now()
    const loop = (ts: number) => {
      if (!this.playing) return
      /**
       * 位置直接从锚点算，不累加。渲染慢 → 这里一次跨过多帧（掉输出帧），
       * 但播放头始终落在墙钟该在的位置上，不会欠账。
       */
      const target = this.anchorFrame + Math.floor(((ts - this.anchorTs) / 1000) * this.fps)
      if (target > this.frame) {
        const advance = target - this.frame
        ticks += 1
        if (advance > 1) {
          skipped += advance - 1
          if (advance > maxJump) maxJump = advance
        }
        if (target >= this.maxFrame) {
          this.frame = this.maxFrame
          this.onFrame(this.frame)
          const seconds = (performance.now() - startedAt) / 1000
          previewLog.info('clock', '播到末尾，自动停止', {
            结束帧: this.frame,
            实际秒: Number(seconds.toFixed(2)),
            推进次数: ticks,
            跳过帧数: skipped,
            // 一次最多跨过几帧。>1 说明合成跟不上实时，但播放头没有落后于墙钟
            最大跨帧: maxJump
          })
          if (skipped > 0) {
            previewLog.warn(
              'clock',
              `播放中掉了 ${skipped} 个输出帧（最大一次跨 ${maxJump} 帧），合成跟不上实时`,
              { 提示: '播放头仍与墙钟/音频同步，掉的是画面刷新次数' }
            )
          }
          this.pause()
          return
        }
        this.frame = target
        this.onFrame(this.frame)
      }
      this.raf = requestAnimationFrame(loop)
    }
    this.raf = requestAnimationFrame(loop)
  }

  pause(): void {
    if (!this.playing) {
      cancelAnimationFrame(this.raf)
      return
    }
    this.playing = false
    cancelAnimationFrame(this.raf)
    previewLog.info('clock', '暂停', { 当前帧: this.frame })
    this.onStop()
  }

  toggle(): void {
    if (this.playing) this.pause()
    else this.play()
  }

  dispose(): void {
    this.pause()
  }
}
