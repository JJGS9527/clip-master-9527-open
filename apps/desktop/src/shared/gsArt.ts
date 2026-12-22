/** Content vocabulary is open. Only motion primitives are enumerated. */
export type GsConcept = {
  subject:string
  appearance:string
  prop:string
  propAppearance:string
  // Three points in the illustration area and the independently placed prop.
  path:number[]
  staging:'approach'|'pass'|'circle'|'apart'|'inspect'|'exchange'
  pace:'early'|'middle'|'late'
  camera:'follow'|'push'|'pull'|'still'
  trail:boolean
}
export type GsDecision = {
  headline:string
  detail:string
  art:number
  next:number
  action:'solo'|'pair'|'swap'|'scale'|'flow'
  presenter:boolean
  concept?:GsConcept
  record?:Record<string,string>
}
export type GsDirectRequest = {
  context:string
  choices:string[]
  lines:string[]
  create?:boolean
  topic?:string
  brief?:string
  analysis?:{instruction:string;fields:{name:string;values?:string[]}[]}
}
