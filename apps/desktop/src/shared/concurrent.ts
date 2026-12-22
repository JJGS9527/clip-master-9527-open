/**
 * 限并发的任务池。
 *
 * ## 为什么需要它
 *
 * 这个项目原来**没有任何并发原语**：要么 `for ... await` 一条一条等（AI 逐条看素材
 * 就是这样，几十条素材的总时长等于每条之和），要么 `Promise.all` 全部一起上
 * （`run_folders_auto` 是这样，没有上限）。
 *
 * 两头都不对。云厂商有 RPM / TPM 限流，无上限并发换来的是 429 —— 而 429 比串行更慢，
 * 因为还得重试。所以要的是「同时最多 N 个」。
 *
 * ## 为什么不直接用 p-limit
 *
 * 这是 Electron 渲染进程，装一个依赖就要进打包体积；而这件事的核心逻辑只有十几行，
 * 自己写能连注释一起讲清「为什么保序」「失败为什么不炸整批」这两个容易踩的点。
 */

export type MapLimitResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: unknown }

/**
 * 并发跑一批任务，同时最多 `limit` 个在飞。
 *
 * 两个刻意的设计：
 *
 * 1. **结果保序**。返回数组的第 i 项对应输入的第 i 项，和完成顺序无关。
 *    不保序的话调用方就得自己在任务里塞 index 再排一遍，而漏了这一步的表现是
 *    「素材描述和素材对不上」—— 这种错看起来像模型答错了，极难归因。
 * 2. **单个失败不中断整批**。每项各自包成 `{ ok }`，调用方自己决定怎么处理部分失败。
 *    用 `Promise.all` 的话一条素材失败会让已经跑完的几十条结果全部丢掉，
 *    而这类活儿（逐条看素材）单条失败是常态，不该连坐。
 *
 * @param items 输入项
 * @param limit 并发上限，会被夹到 [1, items.length]
 * @param worker 单项任务。拿到 index 方便写日志
 */
export async function mapLimit<In, Out>(
  items: readonly In[],
  limit: number,
  worker: (item: In, index: number) => Promise<Out>
): Promise<Array<MapLimitResult<Out>>> {
  const total = items.length
  if (total === 0) return []
  const width = Math.max(1, Math.min(Math.floor(limit) || 1, total))
  const results = new Array<MapLimitResult<Out>>(total)

  /**
   * 共享游标 + 固定数量的 worker，而不是「切成 width 份各跑一段」。
   *
   * 切片分配在任务耗时不均时会退化：某一份里全是长素材，其它 worker 早就空转完了
   * 还得等它。共享游标是天然的负载均衡 —— 谁空了谁取下一个。
   */
  let cursor = 0
  const runners: Array<Promise<void>> = []
  for (let slot = 0; slot < width; slot += 1) {
    runners.push(
      (async () => {
        for (; ;) {
          const index = cursor
          cursor += 1
          if (index >= total) return
          try {
            results[index] = { ok: true, value: await worker(items[index] as In, index) }
          } catch (error) {
            results[index] = { ok: false, error }
          }
        }
      })()
    )
  }
  await Promise.all(runners)
  return results
}

/** 把 {@link mapLimit} 的结果拆成「成功的值」和「失败的原因」两摞。 */
export function splitResults<T>(results: Array<MapLimitResult<T>>): {
  values: T[]
  errors: Array<{ index: number; message: string }>
} {
  const values: T[] = []
  const errors: Array<{ index: number; message: string }> = []
  results.forEach((item, index) => {
    if (item.ok) values.push(item.value)
    else errors.push({ index, message: item.error instanceof Error ? item.error.message : String(item.error) })
  })
  return { values, errors }
}

/**
 * 并发条数的上界。
 *
 * ## 为什么是 32，而不是原来的 8
 *
 * 原来写死 8，理由是「再往上容易撞厂商限流」。但那个数字按**最保守的那一家**定的，
 * 而各家差得很远：小米 MiMo 的限流是账号级、按模型分别算 RPM / TPM
 * （见官方《速率限制》），豆包这类的 RPM 是数万级。用一个 8 去套所有厂商，
 * 结果是在限流宽松的厂商上白白慢好几倍 —— 几十条素材的盘点时间差是分钟级的。
 *
 * 而且 8 这个位置挡不住真正想撞限流的人，只挡住了正常想调快的人：
 * 限流是**按分钟**算的，并发度只决定「同时在飞几个」，真正决定 RPM 的是
 * 并发度除以单次耗时。画面识别一次十几秒，32 并发也才 ~120 RPM 出头。
 *
 * 那为什么还要有上界？两条实际约束，跟限流无关：
 * · 每个在飞的请求都攥着几张 base64 帧（3 帧约 600KB），32 个约 20MB，这是渲染进程的内存；
 * · 撞到 429 要重试，比串行更慢 —— 所以「能调大」不等于「应该调大」。
 *
 * 结论：上界放到 32（够用且仍然有界），默认仍是 3，界面上把「一般 3–6 比较稳」写清楚。
 * 谁要往上调，是他自己对自己那家厂商的限流负责。
 */
export const CONCURRENCY_MAX = 32

/** 把用户/AI 给的并发数夹到安全区间。上界见 {@link CONCURRENCY_MAX}。 */
export function clampConcurrency(value: number | undefined, fallback = 3): number {
  if (!Number.isFinite(value) || !value) return fallback
  return Math.max(1, Math.min(CONCURRENCY_MAX, Math.floor(value as number)))
}
