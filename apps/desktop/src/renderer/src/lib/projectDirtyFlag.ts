/**
 * 「下一次工程变更不算用户修改」的一次性开关。
 *
 * 单独成一个模块，是为了避开循环依赖：`store.ts` 需要调 `skipNextDirty()`，
 * 而实现脏标记的 `projectFile.ts` 需要 `useEditor` —— 两边直接互相 import 就成了环。
 * 这个文件不依赖任何东西，谁都能安全引用。
 *
 * 用在后台回写上：预览代理路径是可重建的缓存信息，不该让工程变成「有未保存修改」，
 * 否则打开工程后什么都没做、关窗口也会被拦一下问要不要保存。
 */

let pending = false

/**
 * 同步块结束时自动作废（和 history.ts 的 skipNextHistory 同一套理由）。
 *
 * 调用点都是「置标记 → 紧跟着 set」。万一置了标记却没 set（早退、值没变），悬空的标记会吃掉
 * **用户下一次真实编辑**的脏标记 —— 工程明明改了却显示「已保存」，关窗口不拦，改动静默丢失。
 */
export function skipNextDirty(): void {
  pending = true
  queueMicrotask(() => {
    pending = false
  })
}

/** 读并清除。由脏标记的订阅逻辑调用。 */
export function consumeSkipNextDirty(): boolean {
  if (!pending) return false
  pending = false
  return true
}
