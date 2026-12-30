// 对话的模型请求可以并发。编辑器命令共享撤销历史和试剪副本，按进入的先后逐步提交。
// 中止后，主循环可以立即返回，但下一个命令要等正在收尾的工具真正退出。
let tail: Promise<void> = Promise.resolve()

export function runEditorStep<T>(run: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  const result = tail.then(() => {
    if (signal?.aborted) throw new DOMException('这次编辑已停止', 'AbortError')
    return run()
  })
  tail = result.then(() => undefined, () => undefined)
  return result
}
