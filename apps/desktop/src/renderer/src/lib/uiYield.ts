/**
 * 长循环里把主线程还给浏览器。
 *
 * ## 为什么 await 一个 Promise 不够
 *
 * `await Promise.resolve()` / `await fetch(...)` 排的是**微任务**，微任务队列清空之前
 * 浏览器不会重绘。所以一个「每步都 set 一次 store」的循环，只要中间没有宏任务，
 * React 仍然只在整个循环结束后提交一次 —— 用户看到的就是「啥都没动，然后一下子全出现」。
 *
 * `setTimeout(0)` 排的是宏任务，让出之后浏览器有机会跑一帧渲染。这是「一段段出现」
 * 和「一次性跳变」的唯一区别，跟 store 是不是逐条写入无关。
 *
 * 导出（`exportRender.ts`）早就是这么做的，那边的注释写着「不让的话界面整段卡死、
 * 进度条也不动」。这里把它提成公共模块，让 AI 落片走同一套。
 */
export function yieldToUi(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0)
  })
}

/**
 * 算「每几步让出一次」。
 *
 * 让出一次的实付成本不是 0：`setTimeout(0)` 被浏览器钳到约 1ms，嵌套超过 5 层后是 4ms。
 * 所以段数很多时不能每段都让 —— 200 段逐段让出就是接近 1 秒的纯等待，
 * 用户感受到的是「粗剪变慢了」，而流式的收益（看得见进度）在 60 次刷新之后就饱和了。
 *
 * @param total 总步数
 * @param maxYields 整个循环最多让出多少次。60 次 ≈ 一秒内 60 帧，视觉上已经是连续的
 */
export function yieldEvery(total: number, maxYields = 60): number {
  if (!Number.isFinite(total) || total <= 0) return 1
  return Math.max(1, Math.ceil(total / Math.max(1, maxYields)))
}
