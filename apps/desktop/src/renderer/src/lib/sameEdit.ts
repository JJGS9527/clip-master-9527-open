import type { Project } from '@kb/project-schema'

function sameExcept<T extends object>(a: T, b: T, skip: keyof T): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)] as (keyof T)[])
  for (const key of keys) {
    if (key !== skip && !Object.is(a[key], b[key])) return false
  }
  return true
}

// 打开工程时 setAssetProxies 会异步替换 project 和 assets。时间线仍须是原对象，
// 只容许预览代理路径变化。原片路径、素材顺序、透明通道等有变化都要重新规划。
export function sameEdit(before: Project, current: Project): boolean {
  if (before === current) return true
  if (!sameExcept(before, current, 'assets') || before.assets.length !== current.assets.length) return false
  return before.assets.every((asset, index) => {
    const next = current.assets[index]
    return asset === next || (!!next && sameExcept(asset, next, 'proxyPath'))
  })
}
