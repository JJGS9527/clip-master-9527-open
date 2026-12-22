import { nativePreview, restoreNative } from './nativeMouth'
import { sequencePatch } from './faceSequence'
import { speakerFrame,refineMouth } from './speakerDetail'
import { actorInputs, actorDelta, actorRGB } from './speakerLips'
import { calibration, muscleField, recruitMuscles } from './lowerRig'
import { hasDentalLayers, renderArches } from './oralArches'
import { dynamicPose } from './oralMotion'
import { coordinatedGesture } from './spectralGesture'
import type { FaceMeshSample } from './faceMeshes'
import { lipAsset, nearestShot } from './liveLipCache'
import { resolveOcclusion, aiInterior, generated, makeOralTexture, sourceShot, type OralTexture } from './lipCavity'
import { numParam, type MotionParamDef, type MotionValues } from './motionParams'

export const LIVE_LIP_ID = 'fx-face-live-lips'
const range = (key: string, label: string, min: number, max: number, value: number, mode?: string, unit?: string): MotionParamDef => ({
  key, label, group: 'shape', type: 'range', min, max, hardMin: min, hardMax: max,
  step: unit ? 1 : 0.01, default: value, unit, ...(mode ? { when: [{ key: 'drive', is: [mode] }] } : {})
})

const controls: MotionParamDef[] = [
  { key: 'drive', label: '口型驱动', group: 'shape', type: 'select', default: 'audio', options: [
    { value: 'audio', label: '跟随声音' }, { value: 'manual', label: '手动 / 关键帧' }
  ] },
  { key: 'audioTrackId', label: '驱动音轨', group: 'text', type: 'text', default: '', hidden: true, when: [{ key: 'drive', is: ['audio'] }] },
  range('lipMix', '口型强度', 0, 1, 0.8),
  range('delayMs', '嘴形延迟（负值提前）', -500, 500, 0, 'audio', 'ms'),
  range('gainDb', '声音灵敏度', -18, 24, 0, 'audio', 'dB'),
  range('gateDb', '闭嘴音量阈值', -70, -20, -44, 'audio', 'dB'),
  range('response', '平滑时长', 0, 150, 54, 'audio', 'ms'),
  range('opening', '张口程度', 0, 1, 0.55, 'manual'),
  range('rounding', '唇形（展宽 ↔ 收圆）', -1, 1, 0, 'manual'),
  range('maxGap', '最大开口（占嘴宽）', 0.05, 0.48, 0.32),
  range('roundAmount', '收圆与展宽幅度', 0, 1, 0.55, 'audio'),
  range('jawShare', '下唇动作占比', 0.3, 0.92, 0.72),
  range('falloff', '嘴周过渡范围', 0.22, 0.62, 0.38),
  range('depth', '张口内侧阴影', 0, 1, 0.68)
]

const depthWhen=[{key:'lipMode',is:['stream']},{key:'speakerId',not:['']},{key:'speakerSequence',is:[true]},
  {key:'speakerParts',is:[true]},{key:'speakerPixels',is:[true]},{key:'speakerOcclusion',is:[true]},
  {key:'speakerReference',is:[true]},{key:'useReference',is:[true]},{key:'facePixels',not:[0]},
  {key:'oralPixels',not:[0]},{key:'nativeDetail',not:[0]},{key:'naturalMotion',not:[0]}]
const onlyReal = { key: 'lipMode', is: ['real'] }
const onlyAI = { key: 'lipMode', is: ['ai','hybrid'] }
const newModes = {key:'lipMode',is:['personal','transfer','hybrid']}
export const LIVE_LIP_PARAMS: MotionParamDef[] = [
  { key: 'lipMode', label: '口型模式', type: 'select', group: 'shape', default: 'fast', options: [
    { value: 'fast', label: '极速模式' }, { value: 'real', label: '真实模式 · 本人嘴形 + 3D' },
    { value: 'stream', label: 'AI 实时口型 · 本人参考优先' },
    { value: 'ai', label: 'AI 精细 · 内唇补绘' },
    { value: 'transfer', label: '连续迁移 · 本人发音片段' },
    { value: 'personal', label: '个性化预测 · 新配音' },
    { value: 'hybrid', label: '细网格混合 · 预测 + 局部 AI' }
  ] },
  ...[range('naturalMotion','自然发音 · 嘴宽与开合校准',0,1,0),
    range('lipSeal','闭唇压合与齿边保护',0,1,0)]
    .map(p=>({...p,when:[{key:'lipMode',is:['stream']}]})),
  {key:'nativePlayback',label:'播放时用本人参考加速，暂停和导出用完整模型',type:'toggle',group:'shape',default:false,
    when:[{key:'lipMode',is:['stream']},{key:'speakerId',not:['']},{key:'speakerSequence',is:[true]},
    {key:'speakerParts',is:[true]},{key:'speakerPixels',is:[true]},{key:'speakerOcclusion',is:[true]},
    {key:'speakerReference',is:[true]},{key:'useReference',is:[true]},{key:'facePixels',not:[0]},
    {key:'oralPixels',not:[0]},{key:'nativeDetail',not:[0]}]},
  {...range('nativeDetail','本人原齿列与口腔质感',0,1,0),when:[{key:'lipMode',is:['stream']},
    {key:'speakerId',not:['']},{key:'speakerSequence',is:[true]},{key:'speakerParts',is:[true]},
    {key:'speakerPixels',is:[true]},{key:'speakerOcclusion',is:[true]},{key:'speakerReference',is:[true]},
    {key:'useReference',is:[true]},{key:'facePixels',not:[0]},{key:'oralPixels',not:[0]}]},
  {...range('archMotion','上下齿列分层与深度遮挡',0,1,0),when:depthWhen},
  ...[range('archOpening','说话时上下牙间距',0,1,0),range('lingualMotion','舌面起伏与舌尖前移',0,1,0)]
    .map(p=>({...p,when:[...depthWhen,{key:'archMotion',not:[0]}]})),
  {...range('muscleLink','下颌、颏肌与笑肌协同',0,1,0),when:[{key:'lipMode',is:['stream']},{key:'naturalMotion',not:[0]}]},
  { ...range('speechBalance','停顿收唇与发音力度',0,1,0), whenAny:[{key:'drive',is:['audio']},
    {key:'lipMode',is:['stream','personal','transfer','hybrid','ai']}] },
  { ...range('sourceEnamel','本人齿列与口腔阴影保护',0,1,0),
    when:[{key:'lipMode',is:['real','personal','transfer','hybrid','ai']}] },
  { ...range('lipFlow', '发音连贯度', 0, 1, 0),when:[{key:'lipMode',not:['stream']}] },
  { ...range('actorMotion','本人动作网络 · 嘴角与下颌',0,1,0),when:[{key:'lipMode',is:['stream']}] },
  { ...range('actorTexture','本人时序口腔 · 内唇细节',0,1,0),when:[{key:'lipMode',is:['stream']}] },
  { key:'speakerId',label:'个人模型',type:'text',group:'shape',hidden:true,default:'' },
  {key:'speakerPixels',label:'高清口腔像素模型',type:'toggle',group:'shape',hidden:true,default:false},
  {...range('oralPixels','高清口腔生成 · 细节强度',0,1,0),when:[{key:'lipMode',is:['stream']},
    {key:'speakerPixels',is:[true]},{key:'speakerOcclusion',is:[true]},{key:'speakerParts',is:[true]},
    {key:'speakerSequence',is:[true]},{key:'speakerId',not:['']},{key:'facePixels',not:[0]}]},
  {key:'speakerReference',label:'本人参考库可用',type:'toggle',group:'shape',hidden:true,default:false},
  {key:'useReference',label:'使用本人发音参考图',type:'toggle',default:false,group:'shape',
    when:[{key:'lipMode',is:['stream']},{key:'speakerPixels',is:[true]},{key:'speakerOcclusion',is:[true]},
      {key:'speakerParts',is:[true]},{key:'speakerSequence',is:[true]},{key:'speakerReference',is:[true]},
      {key:'speakerId',not:['']},{key:'facePixels',not:[0]},{key:'oralPixels',not:[0]}]},
  {...range('oralFidelity','齿缘与舌面 · 运动补偿',0,1,0),when:[{key:'lipMode',is:['stream']},
    {key:'speakerId',not:['']},{key:'speakerSequence',is:[true]},{key:'speakerParts',is:[true]},
    {key:'speakerPixels',is:[true]},{key:'speakerOcclusion',is:[true]},{key:'speakerReference',is:[true]},
    {key:'useReference',is:[true]},{key:'facePixels',not:[0]},{key:'oralPixels',not:[0]}]},
  {key:'speakerOcclusion',label:'时序口腔遮挡模型',type:'toggle',group:'shape',hidden:true,default:false},
  ...[range('rowMotion','时序遮挡 · 上下牙显隐',0,1,0),range('rowEdge','时序遮挡 · 分排齿缘',0,1,0),
      range('surfaceGuard','时序遮挡 · 舌面保护',0,1,0)]
    .map(p=>({...p,when:[{key:'lipMode',is:['stream']},{key:'speakerOcclusion',is:[true]},
      {key:'speakerParts',is:[true]},{key:'speakerSequence',is:[true]},{key:'speakerId',not:['']},{key:'facePixels',not:[0]}]})),
  {key:'speakerCues',label:'同开口发音显隐模型',type:'toggle',group:'shape',hidden:true,default:false},
  ...[range('soundTeeth','发音联动 · 牙齿显隐',0,1,0),range('soundTongue','发音联动 · 舌面显隐',0,1,0),
      range('soundLift','发音联动 · 舌面抬升',0,1,0),range('soundCheek','发音联动 · 面颊收缩',0,1,0)]
    .map(p=>({...p,when:[{key:'lipMode',is:['stream']},{key:'speakerCues',is:[true]},
      {key:'speakerParts',is:[true]},{key:'speakerSequence',is:[true]},{key:'speakerId',not:['']},{key:'facePixels',not:[0]}]})),
  {key:'speakerParts',label:'分区动作与纹理模型',type:'toggle',group:'shape',hidden:true,default:false},
  ...[range('toothTravel','牙齿位移补偿',0,1,0),
      range('tongueTravel','舌面位移补偿',0,1,0),
      range('lipTravel','唇部位移补偿',0,1,0),
      range('cheekTravel','脸颊收缩补偿',0,1,0),
      range('toothSurface','本人牙齿细纹',0,1,0),
      range('tongueSurface','本人舌面纹理',0,1,0),
      range('lipSurface','本人唇纹',0,1,0),
      range('cheekSurface','本人脸颊纹理',0,1,0)]
    .map(p=>({...p,when:[{key:'lipMode',is:['stream']},{key:'speakerParts',is:[true]},
      {key:'speakerSequence',is:[true]},{key:'speakerId',not:['']},{key:'facePixels',not:[0]}]})),
  {key:'speakerSequence',label:'下半脸连续生成模型',type:'toggle',group:'shape',hidden:true,default:false},
  ...[range('facePixels','连续下半脸生成强度',0,1,0),range('faceSkin','脸颊与下巴融合',0,1,0),
    range('faceEdge','牙齿与唇缘清晰度',0,1,0),range('faceShade','口腔内部阴影',0,1,0)]
    .map(p=>({...p,when:[{key:'lipMode',is:['stream']},{key:'speakerSequence',is:[true]},{key:'speakerId',not:['']},
      ...(p.key==='facePixels'?[]:[{key:'facePixels',not:[0]}])]})),
  {key:'speakerHD',label:'高清适配模型',type:'toggle',group:'shape',hidden:true,default:false},
  {...range('oralHigh','高清口腔与唇缘细节',0,1,0),when:[{key:'lipMode',is:['stream']},{key:'speakerHD',is:[true]},{key:'speakerId',not:['']}]},
  {key:'speakerV2',label:'光流模型',type:'toggle',group:'shape',hidden:true,default:false},
  ...[range('lipVelocity','唇部光流跟随',0,1,0),range('tongueTip','可见舌尖跟随',0,1,0)]
    .map(p=>({...p,when:[{key:'lipMode',is:['stream']},{key:'speakerV2',is:[true]},{key:'speakerId',not:['']}]})),
  ...[range('detailTeeth','牙齿动态遮挡与纹理',0,1,0),range('detailTongue','舌面运动与质感',0,1,0),
    range('lipRidges','上下唇细纹',0,1,0)].map(p=>({...p,when:[{key:'lipMode',is:['stream']},{key:'speakerId',not:['']}]})),
  { ...range('closure','双唇闭合判定阈值',.12,.92,.46),when:[{key:'lipMode',is:['stream']}] },
  ...[range('portrait3D','本人三维下半脸',0,1,0),range('dentition3D','实测牙冠形状与颜色',0,1,0),range('lowerRender','下半脸时序渲染',0,1,0)]
    .map(p=>({...p,when:[{key:'lipMode',not:p.key==='lowerRender'?['fast','stream']:['fast']},...(p.key==='dentition3D'?[{key:'occlusion',not:[0]}]:[])]})),
  range('jawMotion', '下颌与下巴联动', 0, 1, 0),
  range('cheekMotion', '嘴角与面颊联动', 0, 1, 0),
  ...[range('occlusion','牙齿三维遮挡',0,1,0),range('temporalMouth','五帧神经渲染',0,1,0)]
    .map(p=>({...p,when:[{key:'lipMode',not:p.key==='temporalMouth'?['fast','stream']:['fast']}]})),
  ...controls.map(p => {
    if (p.key === 'lipMix' || ['maxGap','jawShare','falloff','depth'].includes(p.key)) {
      return p.key==='lipMix' ? p : {...p,when:[{key:'lipMode',not:['ai','personal','transfer','hybrid']}]}
    }
    if (p.key==='roundAmount'||p.key==='gateDb'||p.key==='response')return {...p,when:[{key:'lipMode',not:['ai','personal','transfer','hybrid']}],
      whenAny:[{key:'lipMode',is:['stream']},{key:'drive',is:['audio']}]}
    if (p.key === 'drive') return {...p,when:[{key:'lipMode',is:['fast','real']}]}
    if (p.key === 'delayMs' || p.key === 'audioTrackId') return { ...p, when: undefined, whenAny: [onlyAI,newModes,{key:'lipMode',is:['stream']}, { key: 'drive', is: ['audio'] }] }
    return { ...p, when: [...(p.when ?? []), { key: 'lipMode', not: ['ai', 'personal','transfer','hybrid','stream'] }] }
  }),
  { key:'motionDriver',label:'发音预测',type:'select',group:'shape',default:'auto',when:[newModes],options:[
    {value:'auto',label:'优先 NVIDIA Mark · 无模型时用本人声学匹配'},
    {value:'voice',label:'本人声学匹配'}
  ]},
  { ...range('repair','口腔 AI 补绘强度',0,1,.85),when:[{key:'lipMode',is:['hybrid']}] },
  { ...range('phoneMix', '音素与同源嘴形权重', 0, 1, 0.8), when: [onlyReal, { key: 'drive', is: ['audio'] }] },
  { ...range('oralMix', '本人纹理占比', 0, 1, 0.86), when: [onlyReal] },
  { ...range('teethShow', '上牙露出量', 0, 1, 0.52), when: [{key:'lipMode',is:['real','stream']}] },
  { ...range('tongueLift', '舌尖高度', 0, 1, 0.27), when: [onlyReal] },
  { ...range('oralLight', '口腔亮度', 0.35, 1.55, 1), when: [{key:'lipMode',is:['real','stream']}] },
  { key: 'aiSampling', label: '推理采样', type: 'select', group: 'shape', default: 'smooth', when: [onlyAI], options: [
    { value: 'smooth', label: '几何插值 · 约 10 帧/秒采样' }, { value: 'full', label: '逐帧生成 · 建议先缓存' }
  ] },
  { ...range('aiArea', '口腔内部融合范围', 0.8, 1.13, 1), when: [onlyAI] },
  { ...range('aiFeather', '融合边缘柔化', 0.08, 0.42, 0.24), when: [onlyAI] },
  { ...range('aiShift', '口腔纹理上下偏移', -0.13, 0.13, 0), when: [onlyAI] }
]

/** 口角连线为横轴，所有距离用内嘴宽归一化。每列保存原上、原下、目标上、目标下。
 * 唇内仅重采样口腔，唇外分别平移上下唇，保持唇厚，位移衰减到脸颊和下巴。 */
import { LIP_COLUMNS } from './lipWarp'
export { lipPixel, LIP_COLUMNS } from './lipWarp'
const outerTop=[61,185,40,39,37,0,267,269,270,409,291]
const outerBottom=[61,146,91,181,84,17,314,405,321,375,291]
const upper = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308]
const lower = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308]
const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x))
const smooth = (x: number): number => {
  const t = clamp(x, 0, 1)
  return t * t * (3 - 2 * t)
}

export type LipPlan = {
  cx: number; cy: number; cs: number; sn: number; sign: number; width: number
  stretch: number; fade: number; depth: number; rows: Float32Array; bands: Float32Array; texture?: OralTexture; rim?:Uint8Array; ridge?:number; velocity?:number
  field?:Uint8Array; residual?:Uint8Array; render:number; generatedFace?:Uint8Array; oralInset?:boolean; native?:number; archFeather?:number; seal?:number; adapt?:number; upperGain?:number; lowerGain?:number
  chin: number; chinY: number; left: number; right: number
  jawDrop: number; cheek: number; pull: number; lipFloor: number
  moveX: number; moveY: number; tilt: number
}

export function lipPlan(face: FaceMeshSample | null | undefined, v: MotionValues, w: number, h: number, flipX = false, flipY = false): LipPlan | null {
  const manual = v.drive === 'manual' && !['ai','personal','transfer','hybrid','stream'].includes(String(v.lipMode))
  if (!face || face.unsafeLipFrame || face.pts.length < 956 || (!manual && typeof v.__lipOpen !== 'number')) return null
  const mix = clamp(numParam(v, 'lipMix', 0.8) * face.weight, 0, 1)
  if (!(mix > 0.001)) return null
  const x = (i: number): number => (flipX ? 1 - face.pts[2 * i] : face.pts[2 * i]) * w - 0.5
  const y = (i: number): number => (flipY ? 1 - face.pts[2 * i + 1] : face.pts[2 * i + 1]) * h - 0.5
  const dx = x(308) - x(78), dy = y(308) - y(78)
  const width = Math.hypot(dx, dy)
  const faceHeight = Math.hypot(x(152) - x(10), y(152) - y(10))
  if (!(width >= 5 && width > faceHeight * 0.09 && width < faceHeight * 0.65)) return null
  const cx = (x(78) + x(308)) / 2, cy = (y(78) + y(308)) / 2
  const cs = dx / width, sn = dy / width
  const sign = (y(152) - cy) * cs - (x(152) - cx) * sn < 0 ? -1 : 1
  const contour = (ids: number[]): ((u: number) => number) => {
    const path = ids.map(i => ({
      u: ((x(i) - cx) * cs + (y(i) - cy) * sn) / width,
      v: ((y(i) - cy) * cs - (x(i) - cx) * sn) * sign / width
    }))
    return u => {
      let j = 1
      while (j < path.length - 1 && path[j].u < u) j++
      const a = path[j - 1], b = path[j]
      return a.v + (b.v - a.v) * clamp((u - a.u) / Math.max(0.001, b.u - a.u), 0, 1)
    }
  }
  const top = contour(upper), bottom = contour(lower)
  let open = clamp(numParam(v, manual ? 'opening' : '__lipOpen', 0.55), 0, 1)
  let rounding = manual ? numParam(v, 'rounding', 0) : numParam(v, '__lipRound', 0) * numParam(v, 'roundAmount', 0.55)
  const mode = v.lipMode
  // Preserve all lip contours and the closure decision. The acoustic head
  // predicts deviations from this speaker's typical pose at the same gap.
  const cue=mode==='stream'&&v.speakerParts===true&&v.speakerCues===true&&v.speakerSequence===true&&v.speakerId
    ? lipAsset(String(v.__speech))?.articulation:undefined
  let cheekX=0,cheekY=0
  if(cue?.length===20){
    const pos=clamp(numParam(v,'__speechPos',0)*.6,0,3)
    const i=Math.min(2,Math.floor(pos)),f=pos-i
    const gate=clamp(numParam(v,'facePixels',0),0,1)*smooth((open-.055)/.27)
    const at=(c:number,key:string)=>gate*clamp(numParam(v,key,0),0,1)*
      ((1-f)*cue[5*i+c]+f*cue[5*(i+1)+c])
    const enamel=at(0,'soundTeeth'),surface=at(1,'soundTongue'),lift=at(2,'soundLift')
    cheekX=at(3,'soundCheek')
    cheekY=at(4,'soundCheek')
    v={...v,__enamel:enamel,__showTongue:surface,__tongueRise:lift,
      __teeth:clamp(numParam(v,'__teeth',0)+enamel*.68,0,1),
      __tongue:clamp(numParam(v,'__tongue',0)+surface*.36+lift*.48,0,1)}
  }
  const adaptive=mode==='transfer' || mode==='personal' || mode==='hybrid'
  const real = mode === 'stream' || mode === 'real' || adaptive || mode === 'ai'
  const faceWidth = Math.max(1, Math.hypot(x(454) - x(234), y(454) - y(234)))
  const measuredWidth=width/faceWidth
  const flow=mode==='stream'?0:clamp(numParam(v,'lipFlow',0),0,1)
  const manualGuide=manual && flow>0 && typeof v.__guideTime==='number' ? lipAsset(String(v.__atlas))?.guide : undefined
  const idx = numParam(v,'__guideTime',-1)
  const closest = manualGuide?.reduce((a,b)=>Math.abs(a.time-idx)<Math.abs(b.time-idx)?a:b)
  const guide=closest && Math.abs(closest.time-idx)<=.022 ? closest : undefined
  const original=sourceShot(v)
  const donor=original && (mode==='transfer'||mode==='real') ? original :
    typeof v.__motionTime==='number' ? nearestShot(String(v.__atlas),v.__motionTime) : undefined
  const power = numParam(v,'phoneMix',.8)
  const model = mode==='ai' ? generated(v) : undefined
  const energy=open
  const contactPoint=typeof v.__contact==='number' ? v.__contact<.06 : v.__phoneOpen===0
  const close = !manual && (open < .018 || (contactPoint && (!real || power>.25)))
  if (!manual) {
    const phonetic = typeof v.__phoneOpen==='number'
    if(phonetic && real) {
      const f=(adaptive ? .27:mode==='ai' ? .24:.78)*power
      open += (numParam(v,'__phoneOpen',0)-open)*f
      rounding += (numParam(v,'__phoneRound',0)-rounding)*f
    }
    if(adaptive && typeof v.__motionGap==='number'){
      open = .245*open + .755*clamp(v.__motionGap/.27,0,1.20)
      const wanted=numParam(v,'__motionWidth',measuredWidth)
      rounding=rounding*.2+.8*clamp((measuredWidth-wanted)*11,-1,1)
      if(donor && !(mode==='transfer' && original)) {
        const amount=mode==='transfer' ? .49:.17
        open+=(clamp(donor.gap/.32,0,1.25)-open)*amount
      }
    }
    if(original && (mode==='transfer'||mode==='real')){
      const amount=mode==='transfer'?1:power
      open+=(clamp(original.gap/.32,0,1.4)-open)*amount
      rounding+= (clamp((measuredWidth-original.width)*12,-1,1)-rounding)*amount
    }
    if(model) {
      open=.48*open+.52*clamp(model.gap/.32,0,1.2)
      rounding=.46*rounding+.54*clamp((measuredWidth-model.width)*10,-1,1)
    }
    if(flow && !(original && mode==='transfer')) {
      // The old hybrid path stacked two aperture reductions, so voiced vowels
      // often looked closed. Blend the predicted gap with a voiced floor.
      const vowel=numParam(v,'__phoneOpen',.45)
      let aim=open
      if (adaptive) {
        const pred=clamp(numParam(v,'__motionGap',open*.27)/.27,0,1.25)
        aim=.48*pred+.40*energy+.12*vowel
        aim=Math.max(aim,energy*(.5+.46*vowel))
        aim=aim*1.13
        if (typeof v.__motionWidth==='number')
          rounding=.57*clamp((measuredWidth-v.__motionWidth)*12,-1,1)+.43*numParam(v,'__phoneRound',rounding)
      } else if (real) aim=mode==='ai' ? .72*open+.28*energy : .48*open+.52*energy
      if (real && !adaptive && mode==='real' && power<=.25) aim=open
      const contact = mode==='real' && power<=.25 ? 1 : numParam(v,'__contact',1)
      aim*=smooth(energy/.145)*contact
      open+=(aim-open)*flow
      rounding*=1-.28*flow
    }
    // Keep the phonetic prediction and bilabial closures. A narrow energy
    // window controls the tails of a pause independently of vowel smoothing.
    const balance=clamp(numParam(v,'speechBalance',0),0,1)
    if(balance && !original && typeof v.__voiceLevel==='number'){
      const level=clamp(v.__voiceLevel,0,1)
      const contact=smooth((level-.065)/.32)
      const target=mode==='stream'
        ? open+(.72*level-open)*.23*smooth(open/.18)
        : .79*open*(.63+.21*level)+.14*level
      open+=balance*(target*contact-open)
      rounding*=1-balance*.4*(1-contact)
      if(open<.037*balance)open=0
    }
    if (close || (original && mode==='transfer' && original.gap<.044)) open=0
  }
  // The calibration is a residual on the phonetic prediction. Respect the
  // user's amplitude, explicit bilabial contact and silence at edit points.
  const natural=mode==='stream'&&typeof v.__spokenGap==='number'?clamp(numParam(v,'naturalMotion',0),0,1):0
  const seal=mode==='stream'?clamp(numParam(v,'lipSeal',0),0,1):0
  const eye=Math.hypot(x(263)-x(33),y(263)-y(33))
  const typical=numParam(v,'__restWidth',0)
  const scale=numParam(v,'__restGap',0)||.261
  const purse=clamp(numParam(v,'__spokenWidth',0),-.08,.22)
  const ease=natural*smooth((eye-15)/16)
  const muscleGain=ease*clamp(numParam(v,'muscleLink',0),0,1)
  const neutral=numParam(v,'__archWidth',typical)||.46
  const spectral=muscleGain&&typical&&v.__speech?
    coordinatedGesture(lipAsset(String(v.__speech)),numParam(v,'__speechPos',0),scale,neutral):undefined
  const syllable=open
  if(natural){
    const contact=smooth((numParam(v,'__spokenContact',0)-.19)/.38)
    const spoken=numParam(v,'__spokenGap',0)
    // A narrow aperture loses more of its height to the two lip edges than
    // a broad vowel does. Recover that small band only on weak openings.
    const narrow=smooth((spoken-.19)/.2)*(1-smooth((spoken-.44)/.25))
    const rim=Math.min(.018,scale*.083)*narrow
    const predicted=clamp(((1.04*spoken+.022)*scale+rim)/.34,0,1)
    const support=clamp(numParam(v,'__voiceSpan',0),0,1)
    const voice=typeof v.__voiceLevel==='number'?smooth((v.__voiceLevel-.025)/.34):1
    // Low RMS alone is not a bilabial. Let the neighbouring phonemes
    // sustain motion while preserving the explicit contact cap and edits.
    const audible=voice*smooth(open/.20)
    const relaxed=clamp(numParam(v,'__restPart',0)/.34,0,.34)
    const hold=relaxed*(1-smooth((purse-.03)/.09))*(1-contact)
    const voiced=Math.max(audible,support)
    const aim=predicted*voiced
    const coast=Math.max(aim,hold*support)
    const controlled=Math.min(numParam(v,'__contactCap',1),
      (aim+(coast-aim)*(1-audible))*(1-.82*contact))
    // After a bilabial, a sustained rounded vowel may need a small opening
    // even when the contact classifier still sees a very narrow mouth.
    const roundGap=numParam(v,'__roundGap',0)
    const release=roundGap>0?Math.min(.39,3.26*roundGap/.34)*
      smooth((purse-.055)/.09)*smooth((rounding-.045)/.155)*smooth((open-.16)/.20)*
      smooth((numParam(v,'__contactCap',1)-.14)/.78)*voice:0
    open+=natural*(Math.max(controlled,release)-open)
    if(spectral){
      // A quiet voiced consonant can still reveal the upper teeth.
      // Use the surrounding syllable for the weak portion. A closed
      // stop, a silent interval or an edit must stay closed.
      const cap=numParam(v,'__contactCap',1)
      const impulse=clamp(spectral[4],-1.8,1.8)
      const launch=scale*clamp(.73+.21*spectral[6]+.22*impulse,.16,1.14)
      const strong=.57*voice*smooth((open-.115)/.23)*(1-contact)*smooth((cap-.2)/.8)
      const available=smooth((cap-.014)/.36)*smooth((spoken-.15)/.29)*(1-contact)
      const follow=1.02*available*Math.max(voice,.63*support)*smooth((open-.014)/.13)
      const narrowBand=smooth((open-.04)/.12)*(1-smooth((open-.33)/.18))
      const lift=.043*scale*narrowBand*(1-contact)*support*smooth(muscleGain/.62)
      const origin=clamp(open+lift/.34,0,1)
      const travel=clamp(clamp(launch/.34,.04,1)-origin,-.19,.27)
      open=clamp(origin+muscleGain*Math.max(strong,follow)*travel,0,1)
    }
  }
  const strength = open<=.001 ? smooth(mix/.75) : mix
  let stretch = clamp(rounding, -1, 1) * 0.165 * mix
  const jaw = clamp(numParam(v, 'jawShare', 0.72), 0.3, 0.92)
  const fade = clamp(numParam(v, 'falloff', 0.38), 0.22, 0.62)
  const aperture = open * clamp(numParam(v, 'maxGap', 0.32), 0.05, 0.48)
  // A sub-pixel sliver of the original teeth should not survive at contact.
  const gap = !manual && !original && flow ? aperture*(1-flow*(1-smooth(aperture/.046))) :
    seal ? aperture*(1-seal*(1-smooth((aperture-.012)/.049))) : aperture
  const rows = new Float32Array(4 * (LIP_COLUMNS + 1))
  const bands = new Float32Array(rows.length)
  const skinTop = contour(outerTop), skinBottom = contour(outerBottom)
  const centerGap=bottom(0)-top(0)
  const weights=mode==='stream' && v.__actor ? lipAsset(String(v.__actor))?.actor : undefined
  const context=weights ? lipAsset(String(v.__speech))?.speech : undefined
  const input=context ? actorInputs(gap,context,numParam(v,'__speechPos',0)) : undefined
  const dynamics=clamp(numParam(v,'actorMotion',0),0,1)
  const appearance=clamp(numParam(v,'actorTexture',0),0,1)
  const learned=weights && input && dynamics ? actorDelta(weights,input,centerGap) : undefined
  const bank=mode==='stream'&&v.useReference===true&&v.__actor&&numParam(v,'nativeDetail',0)>0?
    lipAsset(String(v.__actor))?.nativeMouth:undefined
  const quick=!!bank && v.__nativePlay===true
  const neural=!quick && weights && input && appearance && gap>.025 ? actorRGB(weights,input) : undefined
  if(learned) stretch=clamp(stretch-.65*learned[0]*mix*dynamics,-.17,.17)
  // Preserve expression and head rotation but remove the fast mouth-width
  // component of the *old* speech. The target is relative to this shot's eyes.
  if(ease){
    const rest=typical>0 ? width/(eye*typical)-1 : 0
    let narrowing=purse
    if(spectral){
      // Scale lateral movement around this shot's neutral expression.
      // Suppress the carrier's fast smile while making room for the jaw.
      // When no neighbouring track is usable the correction is zero.
      const vocal=smooth((numParam(v,'__voiceLevel',0)-.042)/.35)*smooth((open-.053)/.26)
      const support=smooth((numParam(v,'__voiceSpan',0)-.02)/.68)
      const active=vocal+(1-vocal)*support*.78
      const forecast=clamp(.036-.097*spectral[7]-.014*spectral[5],-.065,.175)
      const delta=forecast-purse
      const trust=1-.72*smooth((Math.abs(delta)-.048)/.105)
      narrowing+=muscleGain*active*trust*1.1*.088*Math.tanh(delta/.088)
      const jawWidth=clamp(gap/scale-.51,-.54,.45)
      const oldSmile=(width/eye-numParam(v,'__smileNeutral',width/eye))/Math.max(.2,typical)
      const opening=clamp(.8*jawWidth+.2*(numParam(v,'__spokenGap',0)-.51),-.54,.45)
      const spread=clamp(.11*opening-.2*oldSmile-.02*(purse-.038),-.073,.073)
      narrowing-=muscleGain*support*spread
    }
    const shape=narrowing*(numParam(v,'roundAmount',.55)/.59)
    const desired=clamp((1+clamp(rest,-.19,.17))/(1-1.14*shape)-1,-.195,.22)
    stretch+=ease*(desired*mix-stretch)
  }
  const layered=!!bank && ease>0 && numParam(v,'archMotion',0)>0 && hasDentalLayers(bank)
  const response=(muscleGain||layered)&&v.__speech?lipAsset(String(v.__speech)):undefined
  const opening=width/(Math.max(1,eye)*(1+stretch))
  const kinetics=response ? dynamicPose(response.speechHalo,v,gap,opening,scale,neutral) : undefined
  const link=kinetics?muscleGain:0
  if(kinetics&&spectral&&link){
    // The geometric head sees the aperture and the audio. A second,
    // independent waveform estimate helps decouple the jaw from the lips.
    const trust=smooth((numParam(v,'__voiceLevel',0)-.03)/.26)
    kinetics.jaw+=.64*trust*clamp(.042*spectral[0]-kinetics.jaw,-.064,.064)
    kinetics.lift+=.56*trust*clamp(.019*spectral[1]-kinetics.lift,-.029,.029)
    kinetics.pull+=.37*trust*clamp(.013*spectral[2]-kinetics.pull,-.022,.022)
    kinetics.corner+=.55*trust*clamp(.028*spectral[3]-kinetics.corner,-.046,.046)
  }
  let centerCorrection=0,cornerCorrection=0,upperGain=0,lowerGain=0
  if(ease&&typical&&typeof v.__restLine==='number'){
    const baseline=((y(13)-y(2))*cs-(x(13)-x(2))*sn)*sign
    const lift=numParam(v,'__restLift',.32)
    const limit=scale*.81
    const travel=lift*Math.min(limit,gap)+.1*Math.max(0,gap-limit)
    const target=eye*v.__restLine-travel*width/(1+stretch)
    const predicted=baseline+(1-jaw)*(centerGap-gap)*width
    const measured=((cy-y(2))*cs-(cx-x(2))*sn)*sign
    const restHeight=numParam(v,'__restCenter',measured/eye)
    const closed=1-smooth(gap/.115),round=smooth((purse-.03)/.13)
    const desiredHeight=restHeight*eye+width*(.026*closed+.015*round+.26*Math.max(0,gap-limit))
    let desiredCorner=desiredHeight,desiredLine=target
    if(typeof v.__avgGap==='number'){
      const dg=gap-v.__avgGap
      const dw=width/(eye*(1+stretch))-numParam(v,'__avgWidth',typical)
      const position=(base:string,g:string,w:string)=>eye*(numParam(v,base,0)+dg*numParam(v,g,0)+dw*numParam(v,w,0))
      desiredCorner+=.83*(position('__avgHeight','__cornerOpen','__cornerWide')-desiredHeight)
      desiredLine+=.61*(position('__avgUpper','__upperOpen','__upperWide')-target)
    }
    cornerCorrection=clamp((desiredCorner-measured)/width,-.08,.08)*ease*mix*.88
    if(kinetics&&link){
      // The old displacement has already passed through a short time
      // filter. Calibrate the two gains separately, before limiting travel.
      const excursion=1.62*kinetics.corner-1.55*numParam(v,'__measuredCorner',0)
      const offset=clamp(.68*excursion+.0823*(gap-centerGap)+.304*stretch,-.085,.085)
      cornerCorrection+=link*.39*(mix*offset-.69*cornerCorrection)
    }
    centerCorrection=clamp((desiredLine-predicted)/width,-.094,.094)*ease*mix*.88-cornerCorrection
    // Match the lip bands to the measured speaker, not the previous word.
    // Estimate the body of the vermilion, never a skin colour threshold.
    const thick=(key:string,current:number,target:number)=>{
      const want=numParam(v,key,current*width/eye)*eye/width*target
      return clamp(want/Math.max(.035,current)-1,-.38,.55)*ease*mix
    }
    upperGain=thick('__lipTop',top(0)-skinTop(0),1+.19*closed+.18*round)
    lowerGain=thick('__lipBottom',skinBottom(0)-bottom(0),1+.06*closed+.08*round)
  }
  // The softened enamel edge takes about one pixel away from each lip.
  // Compensate the visible rim only. Preserve the hidden hinge, deliberate
  // contacts, weakly parted rests and the configured maximum aperture.
  let rimSpan=0
  if(layered&&kinetics){
    const support=smooth((gap-.05)/.085)*(1-.47*smooth((purse-.043)/.105))
    const span=seal*ease*clamp(numParam(v,'archMotion',0),0,1)*
      Math.min(.023,1.78/Math.max(40,width))*support
    rimSpan=Math.min(span,Math.max(0,numParam(v,'maxGap',.32)-gap))
  }
  for (let i = 0; i <= LIP_COLUMNS; i++) {
    const u = i / LIP_COLUMNS - 0.5
    const a = top(u), b = Math.max(a, bottom(u))
    if (!Number.isFinite(a + b) || Math.abs(a) > 0.65 || Math.abs(b) > 0.65) return null
    const profile = Math.max(0, 1 - 4 * u * u)
    let goal = real ? gap * profile : Math.min(gap * profile, 0.135 * profile + 1.8 * (b - a))
    let center=0
    const line=donor?.contour
    if (line && donor && donor.gap>.04 && open>0) {
      const f=(mode==='transfer' ? .82:.38)*(original ? 1 : 1-.65*flow)
      const shape=clamp((line[2*i+1]-line[2*i])/donor.gap,0,1.25)
      goal+=f*(gap*shape-goal)
      // Preserve the original smile. Only borrow the fast curvature of the donor.
      center=clamp((line[2*i+1]+line[2*i]-a-b)*.5,-.045,.045)*profile*f*strength
    }
    if(guide?.contour) {
      const l=guide.contour[i*2], r=guide.contour[i*2+1]
      const measured=guide.gap>.04?clamp((r-l)/guide.gap,0,1.22):profile
      goal+=flow*(gap*measured-goal)
      const natural=(l+r)*.5-(a+b)*.5-(jaw-.5)*(goal-(b-a))
      center=clamp(natural,-.16,.16)*flow*strength*smooth(profile*4)
    } else if(mode==='stream' && centerGap>.06) {
      const f=.36*smooth((centerGap-.06)/.08)
      goal+=f*(gap*clamp((b-a)/centerGap,0,1.15)-goal)
    } else if(flow>0 && !original) {
      // Keep the real asymmetry of the smile, with bounded curvature change.
      const faceShape=clamp((b-a)/Math.max(.075,centerGap),0,1.15)
      if (centerGap>.08) goal+=flow*.34*(gap*faceShape-goal)
    }
    if(ease){
      const rounded=smooth((purse-.015)/.15)
      const shape=Math.pow(profile,.81+rounded*.88)
      goal+=ease*.62*(gap*shape-goal)
      center+=centerCorrection*profile
    }
    goal+=rimSpan*profile
    const delta = strength * (goal - (b - a))
    const c=a-delta*(1-jaw)+center, d=b+delta*jaw+center
    // When the lips touch, sample just beyond the inner edge. Registration
    // and bilinear filtering can leave a one- or two-pixel tooth stripe there.
    const tuck = strength * (1-smooth((d-c)/.045)) * smooth((b-a)/.1) * profile
    const extraPad=seal*strength*smooth((b-a)/.067)*smooth(profile*2.5)*
      (.011+.017*(1-smooth((d-c)/.065)))*clamp(115/width,.58,1.25)
    // Opening a closed carrier must not stretch its old dark seam into
    // a second lower lip. Skip it on both sides of the aperture.
    const releasePad=seal*strength*(1-smooth((b-a)/.059))*smooth((d-c)/.11)*
      smooth(profile*2.3)*clamp(1.76/width,.01,.032)
    const pad = tuck * Math.min(.032,.018+1/width)+extraPad+releasePad
    // The inner lower vermilion may cover a bright moving edge on the
    // carrier, especially when the target vowel is rounded. Feather from
    // inside the lip, not from the old enamel. Keep outer contours fixed.
    const edge=layered&&kinetics?seal*strength*smooth((b-a)/.085)*smooth(profile*2.8)*
      smooth((d-c)/.061)*clamp(numParam(v,'archMotion',0),0,1)*
      clamp(1.45/width,.008,.022)*(.67+.85*smooth((purse-.017)/.071)):0
    const upperPad=pad+Math.min(.21*Math.max(0,a-pad-skinTop(u)),.52*edge)
    const lowerPad=pad+Math.min(.3*Math.max(0,skinBottom(u)-b-pad),1.24*edge)
    rows.set([a-upperPad,b+lowerPad,c,d],4*i)
    // Five quadrilateral bands per column. Outer strips are pinned to this frame.
    const topThickness=clamp(a-upperPad-skinTop(u),.025,.17)
    const bottomThickness=clamp(skinBottom(u)-b-lowerPad,.025,.2)
    bands.set([topThickness,bottomThickness, Math.max(.12,fade*.65, (a-c)*1.6+.025),
      Math.max(.15,fade*.88,(d-b)*1.6+.025)],4*i)
  }
  const yaw = (x(4) - x(234)) / (x(454) - x(234) || 1)
  const pitch = ((y(4) - (y(33) + y(263)) / 2) * cs - (x(4) - (x(33) + x(263)) / 2) * sn) * sign / faceWidth
  const mid=LIP_COLUMNS*2
  const actualGap=rows[mid+3]-rows[mid+2]
  const travel=guide?.travel
  const moveX=clamp(travel?.[0]??0,-.088,.088)*flow*mix
  const moveY=cornerCorrection+(learned ? .75*learned[1]*mix*dynamics*(1-.54*ease) : clamp(travel?.[1]??0,-.14,.14)*flow*mix)
  const tilt=learned ? .65*learned[2]*mix*dynamics : clamp(travel?.[2]??0,-.1,.1)*flow*mix
  const detail=calibration(lipAsset(String(v.__atlas))?.rig,numParam(v,'__carrierTime',-1))
  const fine=mode==='stream'&&v.speakerId?speakerFrame(v,lipAsset(String(v.__speech))?.detail,mix):undefined
  // The upper arch is attached to the skull. Express the upper incisal
  // edge in live aperture coordinates relative to the base of the nose.
  const high=((cy-y(2))*cs-(cx-x(2))*sn)*sign+(rows[mid+2]+moveY)*width
  const crown=typeof v.__restLine==='number'&&actualGap>.035 ?
    clamp(((v.__restLine-.009)*eye-high)/(actualGap*width),.16,.8):.45
  // Register the dental arch to the eye span. A pursed lip occludes the
  // outer teeth instead of shrinking them with the corners.
  const archWidth=numParam(v,'__archWidth',typical)
  const surfaceValues=bank&&archWidth&&ease?{...v,__archScale:1+ease*(width/(eye*archWidth*(1+stretch))-1)}:v
  const draft=quick&&gap>.002?nativePreview(bank,surfaceValues,gap,yaw,mix,crown):undefined
  const base = draft ?? (real && gap>.002 ? makeOralTexture(v, Math.min(1, mix * 1.45), gap, yaw, pitch, measuredWidth, guide,{rows,moveY,moveX,tilt,stretch,detail,neural,fine}) : undefined)
  const texture = base && (mode==='hybrid'||mode==='ai') ? aiInterior(v,base,gap,donor) : base
  if(texture?.surface) resolveOcclusion(v,texture)
  if(texture&&fine)refineMouth(v,texture,fine,gap)
  // Measure the jaw in this frame. Drive the difference from the actor's
  // actual aperture, so retained speech motion is never applied twice.
  const localX=(i:number)=>((x(i)-cx)*cs+(y(i)-cy)*sn)/width
  const chin=clamp(localX(152),-.32,.32)
  const chinY=clamp(((y(152)-cy)*cs-(x(152)-cx)*sn)*sign/width,.64,1.29)
  const left=clamp(-localX(172),.65,1.35), right=clamp(localX(397),.65,1.35)
  const lowerShift=rows[mid+3]-bottom(0)+moveY
  const delta=.35*(actualGap-centerGap)+.32*lowerShift
  const jawGain=clamp(numParam(v,'jawMotion',0),0,1)
  const jawDefault=.126*Math.tanh(delta/.126)
  let jawDrop=jawGain*(learned ? jawDefault+.65*dynamics*(learned[3]*mix-jawDefault) : jawDefault)
  let fieldGap=actualGap-centerGap
  if(ease&&typeof v.__jawOpen==='number'){
    // The mandible follows syllable effort. It does not have to close
    // completely just because the lips are touching, or spread with a smile.
    const actual=actualGap*(1+stretch)
    const level=typeof v.__voiceLevel==='number'?v.__voiceLevel:open
    const drive=.73*syllable+.27*level
    const goal=Math.min(.42,drive*clamp(numParam(v,'maxGap',.32),.05,.48))
    const gapDelta=(goal-centerGap)*mix
    const leverage=clamp(v.__jawOpen*eye/width,.19,.54)
    const target=(.35+.72*leverage)*gapDelta
    const personal=learned?.[3]??0
    const muscular=.125*Math.tanh(target/.125)
    const drop=learned?muscular+.36*dynamics*(personal*mix-muscular):muscular
    const wide=numParam(v,'__jawWide',0)*(1/(1+stretch)-1)
    jawDrop+=ease*(jawGain*(drop+.12*wide)-jawDrop)
    fieldGap+=ease*jawGain*((.12*actual+.88*goal-centerGap)*mix-fieldGap)
  }
  if(kinetics&&link){
    // Track the difference between the speaker's old and new gestures.
    // The lower jaw can stay open behind a bilabial closure.
    const lag=clamp(kinetics.jaw,-.067,.067)
    const held=clamp(numParam(v,'__measuredJaw',0),-.078,.078)
    const oldNeutral=numParam(v,'__hingeNeutral',centerGap)
    const widthNeutral=numParam(v,'__smileNeutral',width/eye)
    // The measured displacement is around a local neutral while the
    // audio estimator predicts the amplitude of a syllable. Retain the
    // long-term difference in openness and subtract the old impulse once.
    const force=.23*(gap-centerGap)-.19*(opening-width/eye)
    const carrier=.21*(centerGap-oldNeutral)-.16*(width/eye-widthNeutral)
    // These are gains on *residuals* about the local neutral. Preserve
    // the neutral gesture, the head rotation and the existing stroke cap.
    const angle=.83*force+1.793*lag-2.745*held+.38*carrier
    const stroke=.112*Math.tanh(angle/.112)
    jawDrop+=link*(mix*jawGain*stroke-jawDrop)
    fieldGap+=link*(.7*mix*(gap-centerGap)+.46*jawDrop-fieldGap)
  }
  const lipFloor=clamp(rows[mid+3]+moveY+.04,.12,.46)
  // At high compensation also transfer the predicted cheek contraction to
  // the underlying skin. Never move the jaw outline or the tracked head.
  const boost=mode==='stream'&&v.speakerParts===true&&v.speakerSequence===true&&v.speakerId
    ? clamp((numParam(v,'cheekTravel',0)-.72)/.28,0,1)*clamp(numParam(v,'facePixels',0),0,1):0
  const cheeks=clamp(numParam(v,'cheekMotion',0),0,1)*(1+.44*boost)
  const pullDefault=clamp(-stretch*.33-.075*(actualGap-centerGap),-.062,.062)
  const cheekDefault=clamp(.24*lowerShift+.19*moveY+.065*stretch,-.066,.066)
  let pull=.046*cheekX*mix+cheeks*(learned ? pullDefault+.7*dynamics*(learned[5]*mix-pullDefault) : pullDefault)
  let cheek=.044*cheekY*mix+cheeks*(learned ? cheekDefault+.7*dynamics*(learned[4]*mix-cheekDefault) : cheekDefault)
  if(kinetics&&link){
    const raise=2.14*kinetics.lift-2.4*numParam(v,'__measuredCheek',0)
    const drive=2.14*kinetics.pull-2.4*numParam(v,'__measuredPull',0)
    // The nasolabial fold follows the corner with a smaller excursion.
    // Opening a smile pulls the tissue up and out on each side.
    const deltaY=clamp(1.14*raise+.46*kinetics.corner+.28*moveY+.035*lowerShift+.096*stretch,-.053,.053)
    const deltaX=clamp(1.38*drive-.443*stretch-.02*(gap-centerGap),-.067,.067)
    cheek+=link*(mix*cheeks*deltaY-cheek)
    pull+=link*(mix*cheeks*deltaX-pull)
  }
  const amount=clamp(numParam(v,'portrait3D',0),0,1)
  let field:Uint8Array|undefined=amount && detail ? muscleField(detail,detail.rig.indices.map(i=>[localX(i),
    ((y(i)-cy)*cs-(x(i)-cx)*sn)*sign/width]),fieldGap,stretch,amount,typeof v.__jawOpen==='number'?ease*jawGain:0):undefined
  if(link&&kinetics&&mix>0&&(jawGain||cheeks)){
    field=recruitMuscles(field,{chin,chinY,left,right,jawDrop,cheek,pull,lipFloor,lowerShift:jawGain*lowerShift,
      effort:clamp(kinetics.jaw*18,-1,1)*mix*cheeks},link)
  }
  const residual=typeof v.__lower==='string'?lipAsset(v.__lower)?.lower?.[numParam(v,'__lowerIndex',0)]:undefined
  const render=residual?.length===192*144*4?clamp(numParam(v,'lowerRender',0),0,1)*mix:0
  const plan:LipPlan={ rim:fine?.rim,ridge:fine?.ridge,velocity:fine?.velocity,field,residual,render,chin,chinY,left,right,jawDrop,cheek,pull,lipFloor,cx, cy, cs, sn, sign, width, stretch, fade, moveX,moveY,tilt, depth: clamp(numParam(v, 'depth', 0.68), 0, 1), rows, bands, texture }
  if(seal)plan.seal=seal*strength
  if(ease){plan.adapt=ease*mix;plan.upperGain=upperGain;plan.lowerGain=lowerGain}
  if(mode==='stream'&&v.speakerSequence===true&&v.speakerId){
    if(bank&&texture&&!draft)plan.native=restoreNative(texture,bank,surfaceValues,gap,yaw,crown)
    if(layered&&bank&&texture&&kinetics&&gap>.045){
      const amount=renderArches(texture,{bank,v:surfaceValues,pose:kinetics,face:detail,gap,turn:yaw,pitch,
        crown,draft:!!draft,reply:response,pixelWidth:width,rows})
      if(amount){
        plan.native=Math.max(plan.native??0,amount)
        plan.archFeather=amount*seal*strength*clamp(.0135*width,.67,1.95)
      }
    }
    plan.generatedFace=sequencePatch(v,lipAsset(String(v.__speech)),plan,mix,yaw)
  }
  return plan
}

