// Stage the same tree in development, NSIS and portable builds. No dependency on an installed Blender.
import { zipSync } from 'fflate'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync, rmSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'

const app = join(dirname(fileURLToPath(import.meta.url)), '..')
const target = join(app, 'out', 'podcast-balls')
const src = join(app, 'resources', 'podcast-balls')
const assets = join(app, '../../../素材/黑框眼镜球')
const from = (p) => readFileSync(join(assets,p), 'utf8').replace(/^\uFEFF/, '')
const catalog = JSON.parse(from('catalog.json'))
const names = new Set(catalog.map(x=>x.title))
if (names.size!==34 || catalog.length!==34 || [9,10,5,10].some((count,i)=>catalog.filter(x=>x.style===i+3).length!==count)) throw Error('缺少黑框眼镜球动画，请检查素材/黑框眼镜球')
rmSync(target, {recursive:true,force:true})
const manifest={}
let bytes=0
function add(file, dest=file, base=assets) {
  const source=join(base,file), output=join(target,dest)
  if(!statSync(source).isFile() || !statSync(source).size) throw Error('缺失文件 '+source)
  mkdirSync(dirname(output),{recursive:true})
  copyFileSync(source,output)
  const buf=readFileSync(output)
  manifest[dest]=createHash('sha256').update(buf).digest('hex')
  bytes+=buf.length
}
const addon='podcast_balls'
const zip={}
for(const name of readdirSync(join(src,addon)).sort()){
  if(!/^(?:\w+\.py|blender_manifest\.toml|cast\.blend|README\.md)$/.test(name))continue
  const path=addon+'/'+name
  add(path,path,src)
  zip[name]=readFileSync(join(target,path))
}
for(const file of ['cast.blend','__init__.py','characters.py','props.py','sdf.py','face.py','ui.py','motion.py','keys.py','podcast.py','emotes.py','demo.py','expressions.py','studio.py','blender_manifest.toml']){
  if(!zip[file])throw Error('插件文件缺失 '+file)
}
add('licenses-extra/GPL-3.0-or-later.txt',addon+'/LICENSE.txt',join(app,'packaging'))
zip['LICENSE.txt']=readFileSync(join(target,addon,'LICENSE.txt'))
const version=Buffer.from(zip['blender_manifest.toml']).toString().match(/^version\s*=\s*"([\d.]+)"/m)?.[1]
if(!version)throw Error('插件版本缺失')
writeFileSync(join(target,'podcast_balls.zip'),zipSync(zip,{level:5}))
add('perform.py','perform.py',src)
add('stage/标题.png')
add('beatbox.py','samples/beatbox.py',src)
add('声部拍点.json','samples/声部拍点.json')
for(const p of ['glasses.blend','performance.blend','model.jpg','stage/五球Beatbox-动画.blend','stage/画面.mp4','catalog.json','制作说明.txt','口技采样来源.txt','声部拍点.json'])add(p)
for(const role of ['小讲师-底鼓','小黄-踩镲','小紫-军鼓','小绿-人声贝斯','小蓝-弹舌旋律'])add('分轨/'+role+'.wav')
const samples=Array.from(from('口技采样来源.txt').matchAll(/\/(VPFX - [^\r\n/]+\.wav)  ([a-f0-9]{32})/g))
if(!samples.length)throw Error('口技采样清单为空')
for(const [,name,md5] of samples){
  const p='samples/'+name
  add(p)
  if(createHash('md5').update(readFileSync(join(target,p))).digest('hex')!==md5)throw Error('采样校验失败 '+name)
}
for(const item of catalog){
  if(/[\\/:]|\.\./.test(item.title)||!item.lines?.length||item.cuts[0]!==0||!(item.frames>0))throw Error('异常动画 '+item.title)
  for(const part of ['动画.mp4','标题.png','配音.flac','拟音.flac','配乐.flac','提示.flac','台词.srt','来源.json'])add('shorts/'+item.title+'/'+part)
}
writeFileSync(join(target,'bundle.json'),JSON.stringify({version,templates:catalog.length,samples:samples.length,bytes,manifest},null,2))
console.log('[podcast-balls]',version, catalog.length,'条动画',samples.length,'个口技采样',Math.ceil(bytes/1048576),'MiB',target)

