/**
 * 当前这次 AI 工具调用的停止信号。
 *
 * 对话主循环（agentRun）把每轮的 AbortSignal 交给 `scene.runTool`，可剪辑场景的工具入口 runAgentTool 只收
 * (name, rawArgs)，下面几十个工具一个也拿不到它：用户点停止时，等主进程下载 / 录屏的工具照样傻等。
 * 2026-10-13 一条 YouTube 下载卡住，停止按钮点了十几下都没反应。
 *
 * 不改 runAgentTool 一路的签名：主循环一次只跑一个工具，这里记住「正在跑的那个工具」的信号，
 * 需要的工具（fetch_web_media 这类要等很久的）自己来取。
 */

let current: AbortSignal | undefined

/** 正在跑的工具的停止信号；不在 AI 工具调用里（用户手动点按钮）时为 undefined */
export function toolSignal(): AbortSignal | undefined {
  return current
}

/**
 * 等一个异步结果，但最多等 ms 毫秒、点了停止也不再等：分别换成 `fallback.timeout()` / `fallback.stopped()` 的值；
 * 原来那个 Promise 抛错时换成 `fallback.error(err)`。没等完的那个照样在跑，结果丢掉。
 */
export function waitWithin<T>(
  run: Promise<T>,
  ms: number,
  signal: AbortSignal | undefined,
  fallback: { timeout: () => T; stopped: () => T; error: (error: unknown) => T }
): Promise<T> {
  return new Promise<T>((resolve) => {
    let settled = false
    const settle = (value: () => T): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      resolve(value())
    }
    const onAbort = (): void => settle(fallback.stopped)
    const timer = setTimeout(() => settle(fallback.timeout), ms)
    if (signal?.aborted) {
      onAbort()
      return
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    run.then(
      (value) => settle(() => value),
      (error: unknown) => settle(() => fallback.error(error))
    )
  })
}

/** 带着停止信号跑一个工具。嵌套调用（子 agent 里再调工具）结束后恢复外层的信号 */
export async function withToolSignal<T>(signal: AbortSignal | undefined, run: () => Promise<T>): Promise<T> {
  const outer = current
  current = signal ?? outer
  const mine = current
  try {
    return await run()
  } finally {
    // 被放弃的工具很晚才跑完时，别把后来那个工具的信号冲掉；外层是一个早就停掉的旧信号时也别留着它
    if (current === mine) current = outer?.aborted ? undefined : outer
  }
}
