import type { PauseEdit } from './smartPauseCut'

export type ListeningWindow = {
  path: string
  from: number
  to: number
  cuts: PauseEdit[]
}
type Samples = {rate:number; pcm:Float32Array}

/** Preview only the source on both sides of long pauses. Avoid loading a
 * multi-minute silence into the renderer when auditioning a splice. */
export function auditionWindows(request: ListeningWindow): Array<[number,number]> {
  const { from,to,cuts }=request
  const pieces:Array<[number,number]>=[]
  let cursor=from
  for (const cut of cuts) {
    const start=Math.min(to,cut.startMs/1000)
    const end=Math.max(from,cut.endMs/1000)
    if (end<=cursor || start>=to) continue
    if (start>cursor) pieces.push([cursor,start])
    cursor=Math.max(cursor,end)
  }
  if (cursor<to) pieces.push([cursor,to])
  return pieces
}

export function spliceSamples(data:Samples, sourceStart:number, pieces:Array<[number,number]>):Float32Array {
  const index=(s:number)=>Math.max(0,Math.min(data.pcm.length,Math.round((s-sourceStart)*data.rate)))
  const chunks = pieces.map(([a,b])=>data.pcm.subarray(index(a),index(b)))
  const result = new Float32Array(chunks.reduce((n,x)=>n+x.length,0))
  let cursor=0
  for (const chunk of chunks) { result.set(chunk,cursor); cursor+=chunk.length }
  return result
}

export class PauseAudition {
  private context?: AudioContext
  private source?: AudioBufferSourceNode
  private audio?: { key:string; data:Promise<Samples> }
  private token=0

  stop():void {
    this.token++
    const source=this.source
    this.source=undefined
    if (source) {
      source.onended=null
      source.stop()
      source.disconnect()
    }
  }
  dispose():void {
    this.stop()
    this.audio=undefined
    void this.context?.close().catch(()=>undefined)
    this.context=undefined
  }
  async play(request:ListeningWindow, ended:()=>void) {
    this.stop()
    const token=this.token
    const { path,from,to }=request
    const pieces=auditionWindows(request)
    if(!pieces.length) throw Error('试听范围内没有保留的音频')
    const context=this.context??=new AudioContext()
    if(context.state==='suspended')await context.resume()
    if (token!==this.token) return
    const key=JSON.stringify([path,from,to])
    let samples:Float32Array, rate:number
    if (to-from<=25) {
      if(this.audio?.key!==key) {
        this.audio={key,data:window.desktop.pauseSamples(path,from,to)}
      }
      const data=await this.audio.data.catch(error=>{if(this.audio?.key===key)this.audio=undefined;throw error})
      rate=data.rate
      samples=spliceSamples(data,from,pieces)
    } else {
      // For a long cut request only the kept flanks. For raw playback the UI
      // explicitly previews the start of the pause, with a duration notice.
      const chunks:Float32Array[]=[]
      rate=48000
      let budget=20
      for (const [start,end] of pieces) {
        if (token!==this.token || budget<=0) break
        const duration=Math.min(end-start,budget)
        const part=await window.desktop.pauseSamples(path,start,start+duration)
        chunks.push(part.pcm)
        rate=part.rate
        budget-=duration
      }
      samples=new Float32Array(chunks.reduce((n,x)=>n+x.length,0))
      let cursor=0
      for(const chunk of chunks){samples.set(chunk,cursor);cursor+=chunk.length}
    }
    if(token!==this.token)return
    if(!samples.length)throw Error('没有可试听的声音')
    const buffer=context.createBuffer(1,samples.length,rate)
    buffer.getChannelData(0).set(samples)
    const source=context.createBufferSource()
    this.source=source
    source.buffer=buffer
    source.connect(context.destination)
    source.onended=()=>{
      source.disconnect()
      if(this.source===source) {this.source=undefined;ended()}
    }
    source.start()
    return { seconds:buffer.duration, rate, intervals:pieces.length }
  }
}
