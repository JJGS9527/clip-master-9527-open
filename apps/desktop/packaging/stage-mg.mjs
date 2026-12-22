import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cpSync, lstatSync, readFileSync, existsSync, rmSync } from 'node:fs'

const app = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(app, 'resources', 'mg')
const out = join(app, 'out', 'mg')
for (const name of ['runtime.js', 'worker.cjs', 'examples/index.json']) {
  if (!readFileSync(join(src, name)).length) throw new Error('空文件 ' + name)
}
if (existsSync(out)) {
  if (lstatSync(out).isSymbolicLink()) throw new Error('请检查 out/mg 的实际路径')
  rmSync(out, { recursive: true })
}
cpSync(src, out, {
  recursive: true,
  filter(file) {
    if (lstatSync(file).isSymbolicLink()) throw new Error('MG 资源不允许外部链接 ' + file)
    return true
  }
})
console.log('MG 运行资源已就绪')
