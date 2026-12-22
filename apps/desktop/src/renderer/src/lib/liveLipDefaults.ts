import type {StudioResult} from '../../../shared/speakerStudio'

// Only used at insertion. A missing mode in an existing project still means fast.
export const depthLipDefaults = {archMotion:.94,archOpening:.63,lingualMotion:.76,muscleLink:.78}
export const depthLipOff = {archMotion:0,archOpening:0,lingualMotion:0,muscleLink:0}
export const naturalLipDefaults = {naturalMotion:.92,lipSeal:1,nativeDetail:.9,nativePlayback:true}
// Apply these to a previously tuned clip only after an explicit opt-in.
export const lipTimingDefaults = {
  speechBalance:.85, closure:.33, delayMs:-70, response:96, maxGap:.354, roundAmount:.6
}
// Recommendations are selected explicitly with the built-in performer.
// A locally trained model or an uncalibrated performer stays on the common preset.
export function recommendedLipTiming(state:StudioResult|undefined,speakerId:string) {
  const timing=state?.models.find(m=>m.builtin&&m.id===speakerId)?.timing
  if(!timing||!(timing.delayMs>=-500&&timing.delayMs<=0&&timing.maxGap>=.05&&timing.maxGap<=.48))return lipTimingDefaults
  return {...lipTimingDefaults,delayMs:timing.delayMs,maxGap:timing.maxGap}
}
export const newLiveLip = {
  ...naturalLipDefaults, ...depthLipDefaults, ...lipTimingDefaults,
  lipMode:'stream',drive:'audio',lipMix:1,gateDb:-48,
  teethShow:.52,oralLight:1.06,depth:.55,falloff:.49,occlusion:.76,
  jawMotion:.78,cheekMotion:.65
}

export function speakerParams(state:StudioResult,speakerId:string){
  const model=state.models.find(m=>m.id===speakerId)
  if(speakerId&&!model)throw Error('个人模型已不可用，请重新选择')
  const occ=!!model?.parts&&!!state.occlusionAvailable
  const pixels=occ&&!!state.pixelsAvailable
  const refs=pixels&&!!model?.reference&&(!!model?.personalized||!!state.referenceAvailable)&&!!state.articulationAvailable
  const cues=!!model?.parts&&!!state.articulationAvailable
  return {
    speakerPixels:pixels,oralPixels:pixels ? .85:0,speakerReference:refs,useReference:refs,oralFidelity:refs ? .85:0,
    speakerOcclusion:occ,rowMotion:occ ? .82:0,rowEdge:occ ? .7:0,surfaceGuard:occ ? .85:0,
    speakerCues:cues,soundTeeth:cues ? .82:0,soundTongue:0,soundLift:0,soundCheek:cues ? .42:0,
    speakerParts:!!model?.parts,
    toothTravel:model?.parts ? 0.85:0,
    tongueTravel:model?.parts ? 0.85:0,
    lipTravel:model?.parts ? 0.78:0,
    cheekTravel:model?.parts ? 0.72:0,
    toothSurface:model?.parts ? 0.9:0,
    tongueSurface:model?.parts ? 0.85:0,
    lipSurface:model?.parts ? 0.84:0,
    cheekSurface:model?.parts ? 0.74:0,
    speakerSequence:!!model?.sequence,facePixels:model?.sequence ? .78:0,
    faceSkin:model?.sequence ? .55:0,faceEdge:model?.sequence ? .56:0,faceShade:model?.sequence ? .38:0,
    speakerId,speakerHD:!!model?.hd,oralHigh:model?.hd ? .85:0,speakerV2:!!model?.surfaceModel,lipVelocity:model?.surfaceModel ? .78:0,tongueTip:model?.surfaceModel ? .75:0,
    actorMotion:model ? .84:0,actorTexture:model ? .54:0,
    detailTeeth:model ? .56:0,detailTongue:model ? .76:0,lipRidges:model ? .6:0,
    ...(model?{occlusion:.76,jawMotion:.78,cheekMotion:.65}:{})
  }
}

export function matchingSpeaker(state?:StudioResult){
  return state?.models.find(m=>m.matchesSource&&m.reference)?.id||''
}

export function trainingHint(env:StudioResult['environment']) {
  if(!env)return ''
  const mb=(bytes:number)=>Math.round(bytes/1e6)+' MB'
  if(env.state==='installed')return '本机训练环境已就绪 · CPU 版，约 '+mb(env.installedBytes)+'。可离线训练。'
  if(env.state==='cuda'||env.state==='cpu')return '已复用本机 '+(env.state==='cuda'?'NVIDIA GPU':'CPU')+' 训练环境，无需额外下载。'
  if(env.state==='external')return '当前系统需已有可用的 Python 与 PyTorch。自动配置支持 Windows 64 位（x64）。'
  return '首次训练会检查本机环境。缺少依赖时自动下载 Python 和 CPU 版 PyTorch 等组件，约 '+mb(env.downloadBytes)+'，安装后约 '+mb(env.installedBytes)+'。无需手动安装。'
}

export function modelSize(bytes:number){
  return bytes>=1048576?(bytes/1048576).toFixed(2)+' MiB':Math.ceil(bytes/1024)+' KiB'
}
