/**
 * 「试剪工程正临时放在 store 里」的标记。
 *
 * 剪辑前先出效果图时，AI 的每次工具调用都要先把 store 的 project 换成试剪副本、跑完再换回来
 * （见 preEditSession.ts）。这段时间里自动保存不能写草稿：写进去的是试剪内容，不是用户的工程。
 *
 * 单独成一个模块、不依赖任何东西：projectFile.ts 要读它，preEditSession.ts 要写它，
 * 两边直接互相 import 会成环（写法同 projectDirtyFlag.ts）。
 */
let swapping = false
export function setPreEditSwapping(on: boolean): void {
  swapping = on
}
export function isPreEditSwapping(): boolean {
  return swapping
}
