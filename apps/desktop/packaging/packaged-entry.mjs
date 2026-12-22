/**
 * 安装包里的主进程入口。
 *
 * 开发态不经过这里：package.json 的 main 仍是 out/main/index.js；只有 electron-builder.yml 的
 * extraMetadata.main 把安装包的入口改指这个文件（打包时复制到 out/main/ 下，和 index.js 放在一起）。
 *
 * 有两件事必须在主程序真正启动之前做：
 *
 * 1. MG 渲染进程分流。main/mgScene.ts 用「process.execPath + resources/mg/worker.cjs」拉起它：
 *    开发态的 electron.exe 会把命令行里的脚本当入口；打包后的 exe 只认自己的 app.asar，
 *    参数里的脚本会被忽略 —— 结果是又开出一个完整的剪辑高手窗口。所以在这里按参数分流。
 *
 * 2. 数据目录统一由主入口最先载入的 openProfile 管理。
 */
import { app } from 'electron'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

// MG 渲染进程分流：worker 路径来自命令行参数。只认本程序 resources/mg 下那一个 worker.cjs，
// 逐字匹配受信任的绝对路径——否则 `exe 任意路径\mg\worker.cjs` 就能让这个（受 asar 完整性保护的）
// 入口 require 执行任意外部代码，一步绕过 Electron fuses / asar 完整性。
const argWorker = process.argv.find((arg) => /[\\/]mg[\\/]worker\.cjs$/i.test(arg))
const trustedWorker = resolve(process.resourcesPath || '', 'mg', 'worker.cjs')
const samePath = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b)

if (argWorker) {
  if (samePath(resolve(argWorker), trustedWorker)) {
    createRequire(import.meta.url)(trustedWorker)
  } else {
    // 有人想借 MG 分流加载别处的 worker.cjs：拒绝执行、直接退出，不启动主程序
    process.stderr.write(`[security] 拒绝加载非信任的 MG worker：${argWorker}\n`)
    app.exit(1)
  }
} else {
  // 顶层 await：主程序在 ready 之前要做的事（协议注册、GPU 开关…）必须先跑完，Electron 会等这个模块
  await import('./index.js')
}
