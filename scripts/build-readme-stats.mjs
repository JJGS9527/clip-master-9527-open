// SPDX-License-Identifier: GPL-3.0-only
// Build the README navigation and the two-edition skill chart from this release's metadata.
import {readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve, dirname} from 'node:path'
import assert from 'node:assert/strict'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = p => readFileSync(resolve(repo,p), 'utf8').replace(/\r\n/g, '\n')
const {version} = JSON.parse(read('package.json'))
// The local working tree may be newer than the release behind the download link.
const release = read('README.md').match(/releases\/download\/v([0-9]+\.[0-9]+\.[0-9]+)\/ClipMaster9527Open-/)?.[1]
assert.ok(release && read('README.zh-CN.md').includes('/releases/download/v' + release + '/ClipMaster9527Open-'))
const data = JSON.parse(read('docs/reference/edition-counts.json'))
assert.equal(data.version, version)
const raw = read('docs/showcase-data.js')
const {groups} = JSON.parse(raw.slice(raw.indexOf('{'),raw.lastIndexOf('}')+1))
const clips = groups.reduce((n,g) => n+g.samples.length,0)
const open = Object.keys(JSON.parse(read('scripts/skill-previews.json'))).length
const pro = open + data.extraSkills
const num = n => n.toLocaleString('en-US')
const cyan='#80e6d5', orange='#ff984f', light='#f8fafc', soft='#bdd1df'
function emit(name,w,h,title,body) {
  const text = '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" role="img">\n<title>'+title+'</title>\n'+
    '<g font-family="Inter, Segoe UI, Microsoft YaHei, PingFang SC, Noto Sans CJK SC, sans-serif" font-weight="650" fill="'+light+'">\n'+body.join('\n')+'\n</g>\n</svg>\n'
  const target='docs/media/readme/'+name+'.svg'
  if (process.argv.includes('--check')) assert.equal(read(target),text,target)
  else writeFileSync(resolve(repo,target),text)
}
function type(x,y,size,label,color=light,end=false) {
  return '<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'"'+(end?' text-anchor="end"':'')+'>'+label+'</text>'
}
function rect(x,y,w,h,r,fill) {
  return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'"/>'
}
for (const cn of [true,false]) {
  const locale=cn?'zh':'en'
  const labels=cn?[
    ['下载便携版','Windows x64  ·  v'+release],
    ['看宣传片','2 分 20 秒  ·  1080p'],
    ['浏览样片',groups.length+' 个技能  ·  '+clips+' 条']
  ]:[
    ['Download','Windows x64  ·  v'+release],
    ['Watch trailer','2 min 20 s  ·  1080p'],
    ['Browse clips',groups.length+' skills  ·  '+clips+' clips']
  ]
  for (const [i,id] of ['download','film','clips'].entries()) {
    const [title,sub]=labels[i],fg=i?light:'#202126'
    const icon=[
      '<path d="M85 47v50m-22-21 22 22 22-22M56 101v17h58v-17" stroke="'+fg+'" stroke-width="8" fill="none" stroke-linejoin="round" stroke-linecap="round"/>',
      '<circle cx="85" cy="84" r="33" stroke="'+fg+'" stroke-width="7" fill="none"/><path d="M77 67l26 17-26 17Z" fill="'+fg+'"/>',
      [0,1,2,3].map(n=>rect(54+36*(n%2),53+36*Math.floor(n/2),26,26,5,fg)).join('')
    ][i]
    emit(id+'-'+locale,630,168,title+' · '+sub,[
      rect(0,0,630,168,30,i?'#365263':'#ffb477'),rect(3,3,624,162,27,i?'#193445':orange),icon,
      type(148,78,cn?52:50,title,fg),type(148,129,cn?33:34,sub,i?cyan:'#482708')
    ])
  }
  for (const small of [false,true]) {
    const w=small?804:1280,h=small?524:427,x=small?40:48,span=w-2*x
    const chart=[rect(0,0,w,h,30,'#112333')]
    const title=cn?'两版技能对比':'Skills by edition'
    chart.push(type(x,small?61:55,small?36:32,title),type(w-x,small?60:54,small?26:24,'v'+version,soft,true))
    for (let i=0;i<2;i++) {
      const y=(small?132:117)+i*(small?164:125)
      const tier=cn?(i?'专业版':'开源版'):(i?'Pro':'Open source')
      const price=cn?(i?'¥198':'免费'):(i?'CNY 198':'Free')
      const count=cn?(i?pro:open)+' 项技能':(i?pro:open)+' skills'
      const lines=num((i?data.pro:data.open).desktop.code)+(cn?' 行桌面代码':' desktop lines')
      chart.push(type(x,y,small?33:31,tier+'   '+price,i?orange:cyan))
      chart.push(type(w-x,y,small?31:28,small?count:count+'    /    '+lines,light,true))
      const common=Math.round(open/pro*span)
      chart.push(rect(x,y+20,span,small?33:37,8,'#294052'),rect(x,y+20,common,small?33:37,8,cyan))
      if (i) chart.push(rect(x+common+5,y+20,span-common-5,small?33:37,8,orange))
      if (small) chart.push(type(x,y+94,27,lines,soft))
    }
    const bottom=h-41
    chart.push(rect(x,bottom-21,20,20,4,cyan),type(x+33,bottom,small?26:24,cn?'通用技能 '+open+' 项':open+' shared skills'))
    const other=small?365:450
    chart.push(rect(other,bottom-21,20,20,4,orange),type(other+33,bottom,small?26:24,cn?'剪辑师系列 '+data.extraSkills+' 项':data.extraSkills+' Pro editor skills'))
    emit('edition-'+locale+(small?'-small':''),w,h,title,chart)
  }
}
console.log('README', version, groups.length, clips, open, pro)
