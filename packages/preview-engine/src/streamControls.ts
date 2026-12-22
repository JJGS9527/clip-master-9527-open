import { numParam, type MotionValues } from './motionParams'

const sat=(x:number)=>Math.min(1,Math.max(0,x))
// A compact look-ahead filter for file previews. Use real neighbouring audio
// predictions on both sides of a block, never previously rendered video.
export function streamControls(context:number[][], pos:number, v:MotionValues):MotionValues {
  const gate=Math.pow(10,numParam(v,'gateDb',-44)/20)
  const threshold=numParam(v,'closure',.46)
  const transition=Math.min(.24,threshold)
  const sigma=Math.max(.05,numParam(v,'response',54)/40)
  const i=Math.min(4,Math.floor(pos)),frac=pos-i
  const values=[0,0,0,0,0]
  let sum=0, maxOpen=1
  for(let k=-3;k<=3;k++){
    const a=context[3+i+k],b=context[4+i+k]
    const [gap,round,contact,tongue,show,rms]=a.map((n,j)=>n+(b[j]-n)*frac)
    const voiced=sat(rms/gate-.5)
    const w=Math.exp(-.5*(k/sigma)**2)
    const release=sat((threshold-contact)/transition)
    // Restrict aperture around predicted contacts. A complete stop in a
    // voiced phrase must survive smoothing, but its neighbours should ease in.
    const proximity=sat((contact-threshold+transition)/transition)
    maxOpen=Math.min(maxOpen,1-proximity+Math.abs(k)*.215)
    values[0]+=w*sat(gap*1.29)*voiced*release
    values[1]+=w*round*voiced
    values[2]+=w*tongue
    values[3]+=w*show
    values[4]+=w*voiced
    sum+=w
  }
  const [gap,round,tongue,show,voice]=values.map(n=>n/sum)
  const open=Math.min(gap,maxOpen)
  return {__lipOpen:voice<.06||open<.062?0:open,__lipRound:round,__tongue:tongue,__teeth:show}
}
