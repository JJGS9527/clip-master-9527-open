import { app } from 'electron'
import { mkdirSync, mkdtempSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { generatedDir } from './paths'

/** 把课堂声音拷入项目可用的本地媒体区，工程不依赖安装路径。 */
export function prepareClassAudio(lesson:string):string[]{
  if(lesson!=='a'&&lesson!=='r')throw Error('未知课堂')
  const pack=app.isPackaged?process.resourcesPath:join(app.getAppPath(),'resources')
  const base=join(generatedDir(),'小球课堂')
  mkdirSync(base,{recursive:true})
  const dir=mkdtempSync(join(base,lesson==='a'?'数学课-':'识字课-'))
  return ['小讲师','小黄','小蓝','课堂拟音','木琴配乐'].map(role=>{
    const p=join(dir,role+'.flac')
    copyFileSync(join(pack,'ball-class',lesson+'-'+role+'.flac'),p)
    return p
  })
}
