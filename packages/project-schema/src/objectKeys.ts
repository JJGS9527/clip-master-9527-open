/** Ordered mask of the component keys controlled by one drawing. Hidden/deleted keys
 * stay in this mask, so the original painter cannot silently draw them again.
 * Large numbered families use a lossless run. This avoids a quadratic project
 * file when every stroke is unpacked into an independent timeline clip. */
export const MAX_OBJECT_KEYS = 20_000
const marker = '~run:'
const range = /^~run:(\d{1,5}):(\d{1,12}):(.+)$/
const numericKey = /^(.+?[^\d]|[^\d])(0|[1-9]\d{0,11})$/
export function validObjectKeys(keys:string[]) {
  let total=0
  for (const key of keys) {
    if (!key.startsWith(marker)) total++
    else {
      const match=range.exec(key)
      if (!match || Number(match[1])<2 || match[3].startsWith(marker)) return false
      total+=Number(match[1])
    }
    if (total>MAX_OBJECT_KEYS) return false
  }
  return true
}

export function packObjectKeys(keys:string[]):string[] {
  if (keys.length<64) return keys
  const result:string[]=[]
  for(let i=0;i<keys.length;){
    const key=keys[i],match=numericKey.exec(key)
    if(match){
      const prefix=match[1],start=Number(match[2])
      let count=1
      while(i+count<keys.length&&keys[i+count]===prefix+(start+count)) count++
      const packed=marker+count+':'+start+':'+prefix
      if(count>=4&&packed.length<=128){
        result.push(packed)
        i+=count
        continue
      }
    }
    result.push(key)
    i++
  }
  return result
}

const cache=new WeakMap<string[],string[]>()
export function objectKeys(keys:string[]):string[]{
  const known=cache.get(keys)
  if(known)return known
  if(!keys.some(k=>k.startsWith(marker))){cache.set(keys,keys);return keys}
  if(!validObjectKeys(keys))throw Error('无效的绘图对象范围')
  const expanded:string[]=[]
  for (const key of keys){
    const match=range.exec(key)
    if(!match)expanded.push(key)
    else for(let i=0;i<Number(match[1]);i++) expanded.push(match[3]+(Number(match[2])+i))
  }
  cache.set(keys,expanded)
  return expanded
}
