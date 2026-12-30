import { existsSync } from 'node:fs'
import { copyFile, lstat, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { Project } from '@kb/project-schema'
import { isMgSceneId, type MgSceneMeta } from '../shared/mgScene'
import { mediaUrlOf } from '../shared/templates'

/**
 * Saving a project directly (MCP, test API and batch workflows) does not necessarily
 * switch the UI's active directory. Carry the source here too, alongside the render.
 * File names and dependencies are resolved only under the editor's cache roots.
 */
export async function carryProjectScenes(project:Project, sourceRoots:string[], target:string){
  const byId=new Map(project.assets.map(a=>[a.id,a]))
  const refs=new Map<string,Set<number>>()
  const failures:string[]=[]
  for(const asset of project.assets){
    const link=asset.mgScene
    if(link&&isMgSceneId(link.id)&&Number.isSafeInteger(link.version)&&link.version>=0){
      const versions=refs.get(link.id)??new Set<number>()
      versions.add(link.version)
      refs.set(link.id,versions)
    }
  }
  async function copy(id:string,src:string,dst:string,expected?:number){
    if(resolve(src)===resolve(dst))return
    const meta=JSON.parse(await readFile(join(src,'scene.json'),'utf8')) as MgSceneMeta
    if(meta.id!==id||expected!=null&&meta.version!==expected)throw Error('场景版本不符')
    const stored=join(dst,'scene.json')
    const repair=existsSync(stored)
    if(repair){
      if(!(await lstat(stored)).isFile())return
      const current=JSON.parse(await readFile(stored,'utf8')) as MgSceneMeta
      // Only fill missing files of the exact same scene version. Never
      // substitute another revision for user-edited material.
      if(current.id!==id||current.version!==meta.version)return
    }
    if((await lstat(src)).isSymbolicLink())throw Error('跳过目录链接')
    await mkdir(dst,{recursive:true})
    if((await lstat(dst)).isSymbolicLink())throw Error('目标是目录链接')
    async function files(sub:string) {
      for(const f of await readdir(join(src,sub),{withFileTypes:true})){
        if(f.isSymbolicLink()||!sub&&['renders','_objects','scene.json'].includes(f.name)||!/^[A-Za-z0-9_.-]+$/.test(f.name))continue
        const name=join(sub,f.name)
        const to=join(dst,name)
        if(f.isFile()){
          if(!existsSync(to))await copyFile(join(src,name),to)
        }else if(!sub&&f.isDirectory()){
          await mkdir(to,{recursive:true})
          if(!(await lstat(to)).isSymbolicLink())await files(name)
        }
      }
    }
    await files('')
    if(!existsSync(join(dst,'index.html')))throw Error('缺少场景源码')
    if(repair)return
    const ids=meta.params?.__assetIds
    if(ids&&typeof ids==='object'){
      const paths={...(meta.params.__assets as Record<string,string>|undefined)}
      for(const [name,assetId] of Object.entries(ids)){
        const asset=byId.get(String(assetId))
        if(asset&&(asset.kind==='image'||asset.kind==='video'))paths[name]=mediaUrlOf(asset.path)
      }
      meta.params.__assets=paths
    }
    if(meta.lastRender){
      const srcAsset=project.assets.find(a=>a.mgScene?.id===id&&a.mgScene.version===meta.lastRender?.version)
      if(srcAsset)meta.lastRender.path=srcAsset.path
      else delete meta.lastRender
    }
    const tmp=join(dst,'.scene-'+randomUUID()+'.tmp')
    try{
      await writeFile(tmp,JSON.stringify(meta,null,2),'utf8')
      await rename(tmp,join(dst,'scene.json'))
    }finally{await rm(tmp,{force:true}).catch(()=>{})}
  }
  async function usable(dir:string,id:string,version?:number){
    try{
      const metadata=join(dir,'scene.json'),html=join(dir,'index.html')
      if(!(await lstat(dir)).isDirectory()||!(await lstat(metadata)).isFile()||!(await lstat(html)).isFile())return false
      const meta=JSON.parse(await readFile(metadata,'utf8')) as MgSceneMeta
      return meta.id===id && (version==null||meta.version===version)
    }catch{return false}
  }
  for(const [id,versions] of refs){
    const roots=[...new Set([...sourceRoots,target].map(root=>resolve(root,id)))]
    const dst=resolve(target,id)
    try{
      if(!await usable(dst,id)){
        const snapshots=[...versions].sort((a,b)=>b-a).flatMap(version=>roots.map(root=>({path:join(root,'_objects','v'+version),version})))
        const candidates:Array<{path:string;version?:number}>=[...roots.map(path=>({path})),...snapshots]
        for(const source of candidates){
          if(source.path===dst||!await usable(source.path,id,source.version))continue
          await copy(id,source.path,dst,source.version)
          if(await usable(dst,id))break
        }
        if(!await usable(dst,id))failures.push(id+' 缺少可供编辑的场景源码')
      }
      for(const version of versions){
        const sub=join('_objects','v'+version),snapshot=join(dst,sub)
        if(await usable(snapshot,id,version))continue
        // 旧工程有的只存当前版本，有的把历史版本留在未保存目录。
        // 先找精确快照，再从匹配的当前版本补齐，永远不拿新版本替代旧画面。
        const sources=[...roots.map(root=>join(root,sub)),...roots]
        for(const src of sources){
          if(src===snapshot||!await usable(src,id,version))continue
          await copy(id,src,snapshot,version)
          if(await usable(snapshot,id,version))break
        }
        if(!await usable(snapshot,id,version))failures.push(id+' v'+version+' 缺少对应版本的场景源码')
      }
    }catch(err){failures.push(id+' '+String(err).slice(0,180))}
  }
  return failures
}
