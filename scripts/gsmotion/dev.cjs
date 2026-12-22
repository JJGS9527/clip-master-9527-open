/** Local workspace entry for the ordinary development server. No build or changes to the installed desktop app. */
const { join, resolve } = require('node:path')
const { mkdirSync, writeFileSync, existsSync, copyFileSync, symlinkSync } = require('node:fs')
const { spawnSync } = require('node:child_process')
const repo = resolve(__dirname, '../..'), workspace = resolve(repo, '..')
const temp = join(workspace, '临时文件', 'GSmotion-1.0', 'dev')
const profile = join(workspace, '测试工程', 'GSmotion开发版', '用户数据')
const work = join(workspace, '测试工程', 'GSmotion开发版')
const storage = {
  projectDir: join(work, '工程'), exportDir: join(work, '导出'), cacheRoot: join(temp, 'cache'), assetRoot: join(work, '资产')
}
for (const dir of [temp, profile, ...Object.values(storage)]) mkdirSync(dir, { recursive:true })
const config = join(profile, 'storage-settings.json')
if (!existsSync(config)) writeFileSync(config, JSON.stringify(storage), { flag:'wx' })
const desktop = join(repo, 'apps/desktop')
const app = join(temp, 'app')
mkdirSync(app, { recursive: true })
copyFileSync(join(desktop,'package.json'), join(app,'package.json'))
for (const [link,target] of [['node_modules',join(repo,'node_modules')],['resources',join(desktop,'resources')]]) {
  if (!existsSync(join(app,link))) symlinkSync(target, join(app,link), 'junction')
}
const env = { ...process.env, TEMP: temp, TMP: temp, TMPDIR: temp,
  npm_config_cache: join(workspace, '临时文件', '缓存', 'npm'), KB_OPEN_LIB_ROOT: join(workspace,'库') }
const args = [join(repo,'node_modules/electron-vite/bin/electron-vite.js'), 'dev', '--outDir', join(app,'out'),
  '--entry', app, '--', '--user-data-dir='+profile]
const r = spawnSync(process.execPath, args, { cwd: desktop, env, stdio:'inherit', windowsHide:true })
if (r.error) throw r.error
process.exitCode = r.status ?? 1
