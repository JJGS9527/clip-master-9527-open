// SPDX-License-Identifier: GPL-3.0-only
// node scripts/test-project-files.mjs
// 使用实际的工程解析、读写和草稿逻辑。替代 Electron、素材服务及数据目录，测试只碰临时文件。
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(repo, 'apps/desktop/src')
const mocks = {
  electron: 'export const app={getVersion:()=>"test",getPath:()=>test.config,addRecentDocument:()=>{},clearRecentDocuments:()=>{}}',
  './fileLog': 'export const mainCount=()=>{},mainLog=()=>{},mainError=()=>{}',
  './paths': 'export const autosaveDir=()=>test.drafts,recentProjectsFile=()=>test.recent,registerMediaFiles=()=>{},cacheRoot=()=>test.cache,defaultCacheBase=()=>test.cache',
  './storageConfig': 'export const readStorageConfig=()=>({projectDir:test.projects})',
  './projectMedia': 'export const collectProjectMedia=async project=>({project,moved:{},failed:[],missing:[]})',
  './proxyMedia': 'export const carryProxies=()=>{}',
  './relinkMedia': 'export const registerProjectMediaRoots=()=>{},findMissingAssets=()=>[],autoRelink=()=>{},applyRelink=()=>{}',
  './storage': 'export const carryCoverFiles=async()=>({}),projectMediaRoots=()=>({unsavedCacheRoot:test.cache}),projectCacheDir=(name,root)=>require("node:path").join(root||test.cache,name)'
}
const bundled = await build({
  stdin: {
    contents: `
      export { PROJECT_EXT, createEmptyProject } from '@kb/project-schema'
      export * from './shared/projectFile'
      export * from './main/projectFiles'
      export { firstProjectPath, suggestedProjectPath } from './main/directoryPaths'
    `,
    resolveDir: src, loader: 'ts'
  },
  bundle: true, write: false, platform: 'node', format: 'cjs',
  plugins: [{
    name: 'project-test',
    setup(b) {
      b.onResolve({filter: /.*/}, ({path, importer}) => {
        if (Object.hasOwn(mocks, path) && (path === 'electron' || /[\\/]main[\\/](projectFiles|directoryPaths|bundledLogos|ballSources|projectMgSources)\.ts$/.test(importer))) {
          return { path, namespace: 'test' }
        }
      })
      b.onLoad({filter: /.*/, namespace: 'test'}, ({path}) => ({ contents: mocks[path] }))
    }
  }]
})
const temp = join(process.env.KB_TEST_TMP || join(dirname(repo), '临时文件'), '工程文件测试')
mkdirSync(temp, {recursive:true})
const dir = mkdtempSync(join(temp, 'run-'))
const test = {config:join(dir,'config'), drafts:join(dir,'autosave'), recent:join(dir,'recent.json'), projects:join(dir,'projects'), cache:join(dir,'cache')}
const m = {exports:{}}
new Function('require', 'module', 'test', bundled.outputFiles[0].text)(createRequire(import.meta.url), m, test)
const io = m.exports
try {
  const ext = '.jjgs9527'
  assert.equal(io.PROJECT_EXT, ext)
  assert.deepEqual(io.PROJECT_SAVE_FILTER, {name:'剪辑高手9527 工程',extensions:['jjgs9527']})
  if (process.argv.includes('--current')) {
    const base = join(dir, '本次工程')
    mkdirSync(base, {recursive:true})
    const target = join(base, '首存' + ext)
    const first = io.createEmptyProject('场景首存',30,640,360)
    const sceneId='mg-sample-v1'
    const cache = join(test.cache,'mgScene',sceneId)
    mkdirSync(join(cache,'assets'),{recursive:true})
    writeFileSync(join(cache,'scene.json'),JSON.stringify({id:sceneId,version:1,lastRender:{version:1,path:'tmp.mp4'}}))
    writeFileSync(join(cache,'index.html'),'<canvas id="editable"></canvas>')
    writeFileSync(join(cache,'assets','shape.js'),'export const radius=27')
    const video=join(base,'render.mp4')
    const project={...first,assets:[{id:'render',kind:'video',path:video,hasAudio:false,hasVideo:true,name:'场景',durationSec:2,durationFrames:60,width:640,height:360,fps:30,mgScene:{id:sceneId,version:1}}],
      kbSession:{note:'两个独立对话'},kbCover:{label:'首存封面'}}
    const saved=await io.saveProjectToPath(project,target)
    assert.ok(!saved.sourceWarnings?.length,JSON.stringify(saved.sourceWarnings))
    const read=await io.readProjectFile(target)
    assert.equal(read.project.name,project.name)
    assert.deepEqual(read.cover,project.kbCover)
    assert.deepEqual(read.session,project.kbSession)
    assert.equal(read.project.assets[0].mgScene.id,sceneId)
    const stored=join(base,'mgScene',sceneId)
    assert.equal(readFileSync(join(stored,'index.html'),'utf8'),'<canvas id="editable"></canvas>')
    assert.equal(readFileSync(join(stored,'assets','shape.js'),'utf8'),'export const radius=27')
    assert.equal(JSON.parse(readFileSync(join(stored,'scene.json'),'utf8')).lastRender.path,video)
    const tests={first:true,sceneSource:true,session:true,cover:true}
    const parallel = Array.from({length:12}, (_,i)=>({...first,name:'保存次序 '+i,kbSession:{note: String(i).repeat(20480)}}))
    await Promise.all(parallel.map(p=>io.saveProjectToPath(p,target)))
    const actual=await io.readProjectFile(target)
    assert.equal(actual.project.name,parallel.at(-1).name)
    assert.deepEqual(actual.session,parallel.at(-1).kbSession)
    assert.ok(!readdirSync(base).some(e=>e.endsWith('.tmp')))
    tests.saved=parallel.length
    const drafts=await Promise.all(parallel.map(p=>io.writeAutosave(p,target)))
    assert.equal(new Set(drafts.map(d=>d.path)).size,parallel.length)
    assert.equal(drafts.filter(d=>existsSync(d.path)).length,3)
    const sibling=join(dir,'第二个目录','首存'+ext)
    const copies=await Promise.all(parallel.slice(0,5).map(p=>io.writeAutosave(p,sibling)))
    assert.equal(copies.filter(d=>existsSync(d.path)).length,3)
    assert.equal(drafts.filter(d=>existsSync(d.path)).length,3)
    for(const [i,draft] of drafts.entries()){
      if(i<9){assert.ok(!existsSync(draft.path));continue}
      assert.equal((await io.readProjectFile(draft.path)).originPath,target)
      assert.equal((await io.readProjectFile(draft.path)).project.name,parallel[i].name)
    }
    tests.drafts=drafts.length
    tests.retained=[drafts,copies].map(group=>group.filter(d=>existsSync(d.path)).length)
    const others=await Promise.all(parallel.slice(0,5).map((p,i)=>io.saveProjectToPath(p,join(dir,'并发-'+i+ext))))
    const recent=await io.listRecentProjects()
    assert.ok(others.every(r=>recent.some(row=>row.path===r.path)))
    tests.distinctSaves=others.length
    assert.equal(recent.filter(row=>row.path===target).length,1)
    assert.ok(!readdirSync(test.drafts).some(e=>e.endsWith('.tmp')))
    if(process.env.QA_OUTPUT_DIR)writeFileSync(join(process.env.QA_OUTPUT_DIR,'files.json'),JSON.stringify(tests,null,2))
    console.log(tests)
  } else {
    assert.deepEqual(io.PROJECT_OPEN_FILTERS.flatMap(f=>f.extensions), ['jjgs9527','kbproj.json','json'])
    const stem = '样片.第2版'
    const file = stem + ext
    const base = join(dir,'目录.json','未完成.kbproj')
    const target = join(base,file)
    const legacy = join(base,stem + '.kbproj.json')
    for (const suffix of ['',ext,'.JJGS9527','.json','.kbproj','.kbproj.json','.kbproj.kbproj.json','.JSON.kbproj.JSON','.jjgs9527.jjgs9527','.kbproj.json.jjgs9527','.jjgs9527.json','.JJGS9527.  ']) {
      const request = join(base,stem+suffix)
      assert.equal(io.projectFileStem(request),stem)
      assert.equal(io.normalizeProjectFilePath(request),target)
      assert.equal(io.projectSaveDefaultPath(request,'忽略'),target)
    }
    assert.equal(io.normalizeProjectFilePath('a.b/c.json/x.kbproj.json'),'a.b/c.json/x'+ext)
    assert.equal(io.normalizeProjectFilePath('\\\\server\\作品\\剪辑.json'),'\\\\server\\作品\\剪辑'+ext)
    assert.equal(io.projectSaveDefaultPath(undefined,''),'未命名工程'+ext)
    assert.equal(io.suggestedProjectPath(legacy,stem),target)
    assert.equal(io.suggestedProjectPath(undefined,stem),join(test.projects,file))
    assert.equal(io.firstProjectPath(stem),join(test.projects,stem,file))
    assert.equal(io.firstProjectPath(stem),join(test.projects,stem+'-2',stem+'-2'+ext))
    assert.equal(io.canOpenProjectPath('demo.json'),true)
    assert.equal(io.hasProjectExtension('demo.json'),false)
    for (const invalid of [file+'.tmp',file+'.origin','视频.mp4','工程.json.bak','工程.jjgs95270']) {
      assert.equal(io.canOpenProjectPath(invalid),false)
    }
    for (const suffix of [ext,'.KBPROJ.JSON']) {
      assert(io.canOpenProjectPath(file+suffix))
      assert(io.isAutosaveDraftPath('/from/autosave/片子__2026-01-01T00-00-00-000Z'+suffix,test.drafts))
      assert(!io.isAutosaveDraftPath('/from/autosave/片子'+suffix,test.drafts))
    }

    mkdirSync(base,{recursive:true})
    const original = io.createEmptyProject('原工程',24,640,360)
    const source = JSON.stringify(original)
    writeFileSync(legacy,source)
    assert.equal((await io.readProjectFile(legacy)).project.name,'原工程')
    const next = {...original,name:'最新编辑',kbCover:{label:'封面'},kbSession:{note:'会话'}}
    assert.deepEqual(io.resolveProjectSaveTarget(legacy,existsSync),{path:target,needsConfirm:false})
    const migrated = await io.saveProjectToPath(next,legacy)
    assert.equal(migrated.path,target)
    assert.equal(readFileSync(legacy,'utf8'),source)
    const reopened = await io.readProjectFile(target)
    assert.equal(reopened.project.name,next.name)
    assert.equal(reopened.project.activeTimelineId,original.activeTimelineId)
    assert.deepEqual(reopened.cover,next.kbCover)
    assert.deepEqual(reopened.session,next.kbSession)
    const copy = readFileSync(target,'utf8')
    assert.deepEqual(io.resolveProjectSaveTarget(legacy,existsSync),{path:target,needsConfirm:true})
    assert.deepEqual(io.resolveProjectSaveTarget(target,existsSync),{path:target,needsConfirm:false})
    await assert.rejects(io.saveProjectToPath(original,legacy),/未覆盖/)
    assert.equal(readFileSync(target,'utf8'),copy)
    await io.saveProjectToPath({...next,name:'再保存'},target)
    assert.equal((await io.readProjectFile(target)).project.name,'再保存')
    assert.equal(readFileSync(legacy,'utf8'),source)
    const race = join(base,'并发.kbproj.json')
    const results = await Promise.allSettled([io.saveProjectToPath(original,race),io.saveProjectToPath(next,race)])
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
    assert.match(results.find(r=>r.status==='rejected').reason.message,/未覆盖/)
    assert(!readdirSync(base).some(f=>f.endsWith('.tmp')))

    const draft = await io.writeAutosave(original,legacy)
    assert(draft.path.endsWith(ext) && !draft.path.includes('kbproj.'))
    assert.equal((await io.readProjectFile(draft.path)).originPath,legacy)
    const oldDraft = join(test.drafts,'旧稿__2025-01-01T00-00-00-000Z.kbproj.json')
    writeFileSync(oldDraft,source)
    writeFileSync(oldDraft+'.origin',legacy)
    writeFileSync(join(test.drafts,'index.json'),'{}')
    const drafts = await io.listAutosaves()
    assert.equal(drafts.length,2)
    assert(drafts.some(d=>d.path===draft.path))
    assert(drafts.some(d=>d.path===oldDraft && d.originPath===legacy))
    assert.equal((await io.readProjectFile(oldDraft)).originPath,legacy)
    const recent = await io.listRecentProjects()
    assert(recent.some(r=>r.path===target))
    assert(recent.some(r=>r.path===legacy))
    assert(!recent.some(r=>r.path.includes('autosave')))
    assert.equal(new Set(recent.map(r=>r.path)).size,recent.length)
    console.log('工程文件通过：新旧后缀、打开与另存、同名保护、并发保存、最近工程、草稿恢复。')
  }
} finally {
  rmSync(dir,{recursive:true,force:true})
}

