import { openSync,closeSync,readSync } from 'node:fs'

// Local voice tracks are commonly delivered as 24-bit 48 kHz WAVE. Launching
// an external decoder at every region boundary can stall all queued inference.
// This reader operates only on bounded PCM ranges; compressed containers still
// use the editor's normal decoder. It never writes or changes the audible track.
const target=16000
function gcd(a:number,b:number):number {
  while(b){const r=a%b;a=b;b=r}
  return a
}

let filter:{rate:number;step:number;phases:number;radius:number;table:Float64Array[]}|undefined
function design(rate:number) {
  if(filter?.rate===rate)return filter
  const div=gcd(rate,target)
  const step=rate/div,phases=target/div
  const radius=Math.ceil(15*rate/target),cutoff=.952*target/rate
  const table=Array.from({length:phases},(_,p)=>{
    const h=new Float64Array(radius*2)
    let sum=0
    for(let j=0;j<h.length;j++){
      const d=j+1-radius-p/phases
      const a=Math.PI*d/radius
      const win=.42+.5*Math.cos(a)+.08*Math.cos(2*a)
      const v=(d===0?cutoff:Math.sin(Math.PI*cutoff*d)/(Math.PI*d))*win
      h[j]=v
      sum+=v
    }
    for(let j=0;j<h.length;j++)h[j]/=sum
    return h
  })
  return filter={rate,step,phases,radius,table}
}

export function readVoicePcm(file:string,start:number,count:number):Float32Array|undefined {
  if(!Number.isSafeInteger(start)||start<0||start>target*86400*8||
    !Number.isInteger(count)||count<1||count>target*70)return
  const fd=openSync(file,'r')
  try {
    const h=Buffer.alloc(40)
    if(readSync(fd,h,0,12,0)!==12||h.toString('ascii',0,4)!=='RIFF'||h.toString('ascii',8,12)!=='WAVE')return
    let rate=0,channels=0,bytes=0,format=0
    for(let off=12,n=0;n<100;n++){
      if(readSync(fd,h,0,8,off)!==8)return
      const id=h.toString('ascii',0,4),size=h.readUInt32LE(4)
      if(id==='fmt '){
        const length=Math.min(size,40)
        if(length<16||readSync(fd,h,0,length,off+8)!==length)return
        format=h.readUInt16LE(0)
        if(format===65534){
          if(length<40||h.readUInt16LE(16)<22||h.toString('hex',28,40)!=='00001000800000aa00389b71')return
          format=h.readUInt32LE(24)
        }
        channels=h.readUInt16LE(2)
        rate=h.readUInt32LE(4)
        bytes=h.readUInt16LE(14)/8
        if(![16000,22050,24000,32000,44100,48000,88200,96000].includes(rate)||
          ![1,2].includes(channels)||h.readUInt16LE(12)!==channels*bytes||
          !(format===1&&[2,3,4].includes(bytes)||format===3&&bytes===4))return
      }
      if(id==='data'&&rate){
        const stride=channels*bytes,out=new Float32Array(count)
        const f=rate===target?undefined:design(rate)
        const radius=f?.radius??0
        const first=Math.floor(start*rate/target)-radius
        const last=Math.ceil((start+count)*rate/target)+radius
        const begin=Math.max(0,first),end=Math.min(last,Math.floor(size/stride))
        if(begin>=end)return out
        const raw=Buffer.allocUnsafe((end-begin)*stride)
        const got=readSync(fd,raw,0,raw.length,off+8+begin*stride)
        if(got!==raw.length)return
        const mono=f?new Float32Array(last-first):out
        for(let i=0,j=begin-first;i<got;i+=stride,j++){
          let value=0
          for(let k=i;k<i+stride;k+=bytes){
            value+=format===3?raw.readFloatLE(k):bytes===2?raw.readInt16LE(k)/32768:
              bytes===3?raw.readIntLE(k,3)/8388608:raw.readInt32LE(k)/2147483648
          }
          mono[j]=Number.isFinite(value)?value/channels:0
        }
        if(f)for(let i=0;i<count;i++){
          // Absolute sample positions, including the filter's two wings,
          // make a seek and a sequential read agree to the last float.
          const z=(start+i)*f.step,coeff=f.table[z%f.phases]
          const at=Math.floor(z/f.phases)-first-radius+1
          let sum=0
          for(let j=0;j<coeff.length;j++)sum+=coeff[j]*mono[at+j]
          out[i]=sum
        }
        return out
      }
      off+=8+size+(size&1)
    }
  } finally {closeSync(fd)}
}
