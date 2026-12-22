// The two networks operate on the same 120 ms context as the PCM filter.
// Fixed dimensions permit direct evaluation on a cold seek, without a
// second inference session or any decoding of the original video.
export const ACTOR_FLOATS=36*2+6+(36+1)*32+33*24+25*6+(36+1)*48+49*32+33*12+13*96*40*3
const pixels=96*40*3
const bound=(x:number,n:number)=>Math.max(-n,Math.min(n,x))
export function actorInputs(gap:number, speech:number[][], pos:number):Float32Array {
  const input=new Float32Array(36)
  input[0]=gap
  const i=Math.min(4,Math.floor(pos)), f=pos-i
  for(let k=0;k<7;k++) {
    const a=speech[i+k],b=speech[i+k+1]
    for(let j=0;j<5;j++)input[1+k*5+j]=a[j]+f*(b[j]-a[j])
  }
  return input
}
function encoded(net:Float32Array,input:Float32Array) {
  const x=new Float32Array(36)
  for(let i=0;i<36;i++) x[i]=bound((input[i]-net[i])/net[36+i],2.5)*(i ? .26 : 1)
  return x
}
function layer(net:Float32Array,offset:number,x:Float32Array,n:number,last=false){
  const y=new Float32Array(n)
  const bias=offset+x.length*n
  for(let i=0;i<n;i++){
    let v=net[bias+i]
    for(let j=0;j<x.length;j++)v+=x[j]*net[offset++]
    y[i]=last?v:Math.tanh(v)
  }
  return y
}
const trunk=78, head=trunk+37*32, last=head+33*24
const generator=last+25*6, hidden=generator+37*48, latent=hidden+49*32, basis=latent+33*12
export function actorMotion(net:Float32Array,input:Float32Array) {
  const x=layer(net,trunk,encoded(net,input),32)
  const y=layer(net,last,layer(net,head,x,24),6,true)
  for(let i=0;i<6;i++)y[i]*=net[72+i]
  return y
}
// Subtract the model's mean prediction at the carrier's measured gap.
// Applying absolute displacement here would repeat the original jaw motion.
export function actorDelta(net:Float32Array,input:Float32Array,sourceGap:number) {
  const base=net.slice(0,36)
  base[0]=sourceGap
  const a=actorMotion(net,input), b=actorMotion(net,base)
  const limits=[.095,.056,.054,.123,.054,.045]
  return a.map((x,i)=>bound(x-b[i],limits[i]))
}
export function actorRGB(net:Float32Array,input:Float32Array) {
  const x=layer(net,generator,encoded(net,input),48)
  const code=layer(net,latent,layer(net,hidden,x,32),12,true)
  const rgb=net.slice(basis+12*pixels)
  for(let channel=0;channel<12;channel++){
    const at=basis+channel*pixels, weight=code[channel]
    for(let p=0;p<pixels;p++)rgb[p]+=weight*net[at+p]
  }
  return rgb
}
