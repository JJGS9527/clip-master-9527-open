export type SpeakerInfo={id:string;builtin?:boolean;pairedVoice?:string;timing?:{delayMs:number;maxGap:number};name:string;trained:string;seconds:number;hd?:boolean;sequence?:boolean;parts?:boolean;reference?:boolean;personalized?:boolean;bytes?:number;bankBytes?:number;matchesSource?:boolean;surfaceModel?:boolean;visualOnly?:boolean}
export type StudioRequest=
  | {action:'status'|'pick'|'cancel';source?:string}
  | {action:'train';video:string;name:string;quick?:boolean;sequence?:boolean;parts?:boolean;visualOnly?:boolean}
export type StudioResult={
  environment?:{state:'automatic'|'installed'|'cpu'|'cuda'|'external';downloadBytes:number;installedBytes:number}
  preparing?:boolean
  resources?:{
    runtimeBytes:number;trainingBytes:number;modelBytes:number
    bytes:Record<'stream'|'articulation'|'occlusion'|'pixels'|'reference'|'depth'|'hd'|'sequence'|'parts',number>
  }
  sharedAvailable?:boolean
  sequenceAvailable?:boolean
  partsAvailable?:boolean
  referenceAvailable?:boolean
  pixelsAvailable?:boolean
  occlusionAvailable?:boolean
  articulationAvailable?:boolean
  models:SpeakerInfo[]
  busy:boolean
  progress:number
  message:string
  problem?:string
  picked?:string
  ready?:string
}
