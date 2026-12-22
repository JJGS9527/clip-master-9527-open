// 16 kHz mono. One symmetric 25 ms Hann window per 20 ms control.
// Match the training spectrum, including quiet sections and random seeks.
const size=512, windows=18, bands=18
const rev=Uint16Array.from({length:size},(_,i)=>{
  let v=0
  for(let k=0;k<9;k++){v=2*v+(i&1);i>>>=1}
  return v
})
const win=Float64Array.from({length:400},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/399))
const real=Float64Array.from({length:256},(_,i)=>Math.cos(Math.PI*i/256))
const imag=Float64Array.from({length:256},(_,i)=>-Math.sin(Math.PI*i/256))
const weights=Array.from({length:bands},(_,j)=>{
  const start=Math.log1p(90/700)
  const step=(Math.log1p(7800/700)-start)/(bands+1)
  const center=start+(j+1)*step
  let sum=0
  const track:number[]=[]
  for(let i=0;i<=256;i++){
    const w=1-Math.abs(Math.log1p((i*16000/size)/700)-center)/step
    if(w>0){sum+=w;track.push(i,w)}
  }
  for(let k=1;k<track.length;k+=2)track[k]/=sum
  return new Float64Array(track)
})

export function speechBands(pcm:Float32Array,origin:number,block:number) {
  const output=new Float32Array(windows*bands)
  const re=new Float64Array(size),im=new Float64Array(size)
  for(let p=0;p<windows;p++){
    const sample=origin+Math.max(-block*5,p-6)*320-200
    re.fill(0);im.fill(0)
    for(let i=0;i<400;i++)re[rev[i]]=(pcm[sample+i]??0)*win[i]
    for(let step=1;step<size;step*=2){
      const stride=256/step
      for(let a=0;a<size;a+=2*step)for(let j=0;j<step;j++){
        const x=a+j,y=x+step,k=j*stride
        const ar=re[y]*real[k]-im[y]*imag[k],ai=re[y]*imag[k]+im[y]*real[k]
        re[y]=re[x]-ar;im[y]=im[x]-ai
        re[x]+=ar;im[x]+=ai
      }
    }
    for(let i=0;i<=256;i++)re[i]=re[i]*re[i]+im[i]*im[i]
    for(let i=0;i<bands;i++){
      const track=weights[i]
      let power=0
      for(let k=0;k<track.length;k+=2)power+=re[track[k]]*track[k+1]
      output[p*bands+i]=Math.log(.000013+power)
    }
  }
  return output
}
