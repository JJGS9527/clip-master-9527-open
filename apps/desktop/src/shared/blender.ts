/**
 * 3D合成导入 Blender 工程（.blend）：渲染进程和主进程之间传的东西。
 * 主进程调本机装的 Blender（后台、不开窗口）把工程导出成 GLB（贴图打包进去），渲染进程再按 glTF 读。
 */

export type BlenderStatus = {
  /** 找到能用的 blender.exe 没有 */
  found: boolean
  /** 用的是哪个（自动找到的，或者手动指定的） */
  path: string | null
  /** 是手动指定的 */
  custom: boolean
  message: string
}

export type BlenderConvertResult = {
  ok: boolean
  /** 转好的 GLB（在程序的缓存目录里，同一个工程没改过就直接用上次转好的） */
  path?: string
  cached?: boolean
  ms?: number
  message: string
}
