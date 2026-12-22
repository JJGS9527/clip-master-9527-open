/**
 * electron-vite 的 `?nodeWorker` 导入（见 node_modules/electron-vite/node.d.ts）：
 * 把那个文件单独打成一个 worker_threads 入口，导入得到的是「建一个 Worker」的工厂函数。
 * 只声明用到的这一条，不整份引 electron-vite/node（它会顺带改 ImportMeta 的类型）。
 */
declare module '*?modulePath' {
  const path: string
  export default path
}
declare module '*?nodeWorker' {
  import { Worker, WorkerOptions } from 'node:worker_threads'
  export default function (options: WorkerOptions): Worker
}
