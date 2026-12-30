import { open, type FileHandle } from 'node:fs/promises'
import type { AssetTranscript } from '@kb/project-schema'

// A long silent section can make Whisper distribute tokens across the silence.
// Only the recognizer gets a shortened, temporary 16 kHz mono PCM. Every
// timing below is mapped back onto the original recording before publication.
type Rest = { from: number; to: number; seam: number }
type Recording = { wavPath: string; rests: Rest[]; duration: number }
const BYTES_PER_MS = 32
const HOP = 10 * BYTES_PER_MS
const BLOCK = 2000 * HOP
const PAD = 75

async function pcm(file: FileHandle) {
  const header = Buffer.alloc(65536)
  const { bytesRead } = await file.read(header, 0, header.length, 0)
  if (header.toString('ascii',0,4)!=='RIFF' || header.toString('ascii',8,12)!=='WAVE') return
  let valid = false
  for (let i=12; i+8<=bytesRead;) {
    const name=header.toString('ascii',i,i+4), n=header.readUInt32LE(i+4)
    if (name==='fmt ' && n>=16 && i+24<=bytesRead) {
      valid = header.readUInt16LE(i+8)===1 && header.readUInt16LE(i+10)===1 &&
        header.readUInt32LE(i+12)===16000 && header.readUInt16LE(i+22)===16
    }
    if (name==='data' && valid && n && n<0xffffffff) return { header: header.subarray(0,i+8), size:n }
    i+=8+n+(n&1)
  }
}

async function readExact(src: FileHandle, data: Buffer, bytes: number, offset: number) {
  let cursor=0
  while(cursor<bytes) {
    const { bytesRead }=await src.read(data,cursor,bytes-cursor,offset+cursor)
    if (!bytesRead) throw Error('原声音轨不完整')
    cursor+=bytesRead
  }
}
async function writeAll(out: FileHandle, data: Buffer) {
  let cursor=0
  while(cursor<data.length) {
    const { bytesWritten }=await out.write(data,cursor,data.length-cursor)
    if (!bytesWritten) throw Error('无法写入临时音频')
    cursor+=bytesWritten
  }
}

export async function prepareWhisperPauses(file: string, output: string): Promise<Recording> {
  const src=await open(file,'r')
  const unchanged={wavPath:file,rests:[],duration:0}
  try {
    const shape=await pcm(src)
    if (!shape) return unchanged
    const {header,size}=shape
    const duration = Math.floor(size/BYTES_PER_MS)
    let quiet = -1, removed=0
    const rests: Rest[]=[]
    const data=Buffer.alloc(BLOCK)
    const finish=(at: number)=>{
      if (quiet>=0 && at-quiet>=460) {
        const from=quiet+(quiet===0?0:PAD),to=at-(at===duration?0:PAD)
        rests.push({from,to,seam:from-removed})
        removed+=to-from
      }
      quiet=-1
    }
    for(let off=0;off<size;off+=BLOCK) {
      const take=Math.min(size-off,BLOCK)
      await readExact(src,data,take,header.length+off)
      for(let i=0;i+HOP<=take;i+=HOP) {
        let peak=0,power=0
        for(let j=i;j<i+HOP;j+=2) {
          const x=data.readInt16LE(j)
          peak=Math.max(peak,Math.abs(x))
          power+=x*x
        }
        // Conservative threshold. Normal breaths and faint consonants stay.
        const time=(off+i)/BYTES_PER_MS
        if (peak<272 && power<100*100*(HOP/2)) {
          if (quiet<0) quiet=time
        } else finish(time)
      }
    }
    finish(duration)
    if (!rests.length || duration-removed<500) return unchanged
    const out=await open(output,'w')
    try {
      const newSize=size-removed*BYTES_PER_MS
      header.writeUInt32LE(newSize+header.length-8,4)
      header.writeUInt32LE(newSize,header.length-4)
      await writeAll(out,header)
      let cursor=0
      for (const r of [...rests,{from:size/BYTES_PER_MS,to:size/BYTES_PER_MS}]) {
        while(cursor<r.from*BYTES_PER_MS) {
          const take=Math.min(BLOCK,r.from*BYTES_PER_MS-cursor)
          await readExact(src,data,take,header.length+cursor)
          await writeAll(out,data.subarray(0,take))
          cursor+=take
        }
        cursor=r.to*BYTES_PER_MS
      }
    } finally { await out.close() }
    return { wavPath:output,rests,duration }
  } finally { await src.close() }
}

export function restoreWhisperPauses(raw:AssetTranscript, recording:Recording):AssetTranscript {
  const {rests,duration}=recording
  if (!rests.length) return raw
  function at(ms:number, end:boolean) {
    let lo=0, hi=rests.length
    while (lo<hi) {
      const mid=(lo+hi)>>>1
      if (rests[mid].seam<ms || (!end && rests[mid].seam===ms)) lo=mid+1
      else hi=mid
    }
    const prev=rests[lo-1]
    const offset=prev ? prev.to-prev.seam : 0
    return Math.min(duration,Math.max(0,ms+offset))
  }
  const words=raw.words.map(w=>({...w}))
  let cursor=0
  for (const rest of rests) {
    let boundary=cursor, best=Infinity
    if (rest.from===0) continue
    if (rest.to===duration) { boundary=words.length }
    else {
      // Prefer punctuation near the join, never move a word over a long
      // distance on the strength of a punctuation mark.
      for(let j=cursor;j<words.length;j++) {
        const w=words[j], next=words[j+1]
        if (w.endMs<rest.seam-360) continue
        if (w.startMs>rest.seam+360) break
        const gap = (w.endMs+(next?.startMs ?? w.endMs))/2
        const distance=Math.abs(gap-rest.seam)
        const cost=distance - (/[.!?。！？…]$/.test(w.word) && distance<225 ? 115 : 0)
        if(cost<best) {best=cost;boundary=j+1}
      }
      if (best===Infinity) {
        while (boundary<words.length && words[boundary].endMs<=rest.seam) boundary++
      }
    }
    for (let j=cursor;j<boundary;j++) {
      const w=words[j]
      w.endMs=Math.min(rest.from,at(w.endMs,true))
      w.startMs=Math.min(w.endMs-1,at(w.startMs,false))
      w.startMs=Math.max(0,w.startMs)
    }
    cursor=boundary
    // Shift tokens right of the join to at least its new onset.
    for(let j=boundary;j<words.length && words[j].startMs<rest.seam;j++){
      words[j].startMs=rest.seam
      words[j].endMs=Math.max(rest.seam+1,words[j].endMs)
    }
  }
  for(let j=cursor;j<words.length;j++) {
    const w=words[j]
    w.startMs=Math.min(duration-1,at(w.startMs,false))
    w.endMs=Math.max(w.startMs+1,at(w.endMs,true))
  }
  const segments=raw.segments?.map(s=>{
    const startMs=Math.min(duration-1,at(s.startMs,false))
    return {...s,startMs,endMs:Math.max(startMs+1,at(s.endMs,true))}
  })
  return {...raw,words,segments}
}
