// SPDX-License-Identifier: GPL-3.0-only
// 本地工作目录命令。均不安装到系统，不调用发布命令。
import { existsSync, mkdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import ensureOpenPreviews from './ensure-open-previews.cjs'
import { fileURLToPath } from 'node:url'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const root = dirname(repo)
const app = join(repo,'apps/desktop')
const tmp = join(root,'临时文件','本地开发')
const profile = join(root,'用户数据')
mkdirSync(tmp,{recursive:true})
const env = { ...process.env, TMP:tmp, TMPDIR:tmp, TEMP:tmp, KB_OPEN_LIB_ROOT:resolve(process.env.KB_OPEN_LIB_ROOT || join(root,'库')),
  npm_config_cache:join(root,'临时文件/缓存/npm'), ELECTRON_CACHE:join(root,'临时文件/缓存/electron'),
  ELECTRON_BUILDER_CACHE:join(root,'临时文件/缓存/electron-builder') }
if (!process.env.KB_OPEN_LIB_ROOT) mkdirSync(env.KB_OPEN_LIB_ROOT, {recursive:true})
for (const key of ['ELECTRON_RUN_AS_NODE','ELECTRON_RENDERER_URL','NODE_OPTIONS']) delete env[key]
function run(exe,args,cwd = repo,show = false) {
  const p = spawnSync(exe, args, {cwd, env, stdio:'inherit', windowsHide:!show})
  if (p.error) throw p.error
  if (p.status !== 0) process.exit(p.status ?? 1)
}
function node(file, ...args) { run(process.execPath,[join(repo,file),...args]) }
function stage(file) { run(process.execPath,[join(app,'packaging',file)],app) }
const vite = join(repo,'node_modules/electron-vite/bin/electron-vite.js')
const action = process.argv[2]
switch (action) {
  case 'start':
    if (!existsSync(join(app,'out/main/index.js'))) throw Error('请先在源码目录运行 npm run build')
    ensureOpenPreviews(env)
    run(createRequire(import.meta.url)('electron'),[app,'--user-data-dir='+profile],app,true)
    break
  case 'dev':
    ensureOpenPreviews(env)
    run(process.execPath,['--max-old-space-size=12288',vite,'dev'],app,true)
    break
  case 'local':
    // 面向完整工作目录的重建，运行引擎和配套素材仍由所在工作目录提供。
    stage('verify-lip-resources.cjs')
    node('scripts/windows/build-shim.mjs')
    node('scripts/build-skill-previews.mjs')
    node('scripts/build-open-style.cjs')
    run(process.execPath,['--max-old-space-size=12288',vite,'build'],app)
    node('packages/plugin-sdk/scripts/build.mjs')
    for (const part of ['icecube','kbhost','dhs','podcast-balls','plugins','free-music','mg']) stage('stage-'+part+'.mjs')
    stage('collect-licenses.mjs')
    stage('check-version.mjs')
    stage('check-hardcoded-paths.mjs')
    node('scripts/verify-open.mjs','--assets','--built')
    node('scripts/windows/build-launcher.mjs')
    console.log('本地构建完成。')
    break
  default: throw Error('请使用 npm start、npm run dev 或 npm run build:open')
}
