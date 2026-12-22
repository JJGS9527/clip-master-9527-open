import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cpSync, existsSync, lstatSync, rmSync } from 'node:fs'

// 本地组件已经各自带有许可和文件校验信息。可以使用独立上游项目重新生成。
export function stageLocalAddon(name, expected) {
  if (!['icecube', 'dhs', 'kbhost'].includes(name)) throw new Error('非法组件名')
  const app = join(dirname(fileURLToPath(import.meta.url)), '..')
  const src = join(app, '../../../扩展组件', name)
  if (!existsSync(src)) return false
  for (const file of expected) {
    if (!existsSync(join(src, file))) throw new Error('缺少组件文件 ' + name + '/' + file)
  }
  const out = join(app, 'out', name)
  if (existsSync(out)) {
    if (lstatSync(out).isSymbolicLink()) throw new Error('暂存目录不能是外部链接')
    rmSync(out, { recursive: true })
  }
  cpSync(src, out, { recursive: true, filter(file) {
    if (lstatSync(file).isSymbolicLink()) throw new Error('组件不允许外部链接 ' + file)
    return true
  } })
  console.log('已暂存本地扩展 ' + name)
  return true
}
