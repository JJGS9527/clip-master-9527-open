/**
 * 逐帧导出已经实现了，但**不在这个包里**。
 *
 * 原因是它天生跨进程：画面必须由渲染进程用预览引擎画（主进程没有 DOM、没有
 * HTMLVideoElement、没有 WebGL，那一万多行效果实现在 Node 里跑不起来），
 * 而编码必须在主进程（要 spawn ffmpeg、要写文件）。所以实现被拆成三块：
 *
 * - `apps/desktop/src/renderer/src/lib/exportRender.ts` —— 离屏引擎逐帧渲染 + 推帧
 * - `apps/desktop/src/main/exportComposite.ts` —— rawvideo 管道、混音、合流
 * - `packages/export-ffmpeg/src/compositePlan.ts` —— 算清楚渲多少帧、多大、编成什么
 *
 * 这个包保留下来只为两件事：
 * 1. 让 `mode: 'frame'` 这条老入参路径有个明确的去处（而不是抛一句「尚未实现」）；
 * 2. 给未来「纯 Node 侧逐帧导出」（比如命令行批处理，不开窗口）留一个位置。
 */

export type FrameExportRequest = { mode: 'frame'; outputPath: string }

/** @deprecated 用 export:composite-begin / -frame / -finish 那套 IPC，见文件头注释。 */
export function exportByFrames(_request: FrameExportRequest): never {
  throw new Error(
    '逐帧导出不走这个入口了：请用导出弹窗里的「完整合成」（渲染进程 exportRender + 主进程 exportComposite）'
  )
}
