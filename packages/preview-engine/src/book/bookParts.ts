import type { EffectMembers } from '../effectMembers'
import type { ObjectChange } from '../objectLayers'
import type { BookTimeline } from './bookTimeline'

export function bookTimes(parts:EffectMembers, t:number, tl:BookTimeline) {
  const camera=parts.first('bk-camera',t)
  const cover=parts.first('bk-front',t)
  return {camera,cover,leaves:tl.flips.map((_,k)=>parts.first('bk-leaf-'+k,t)),
    cameraAt:camera.alpha===0?0:camera.time,coverAt:cover.time}
}

export function editBookCamera(camera:{target:[number,number,number];dist:number;roll:number;pitch:number}, edit:ObjectChange) {
  camera.target[0]+=edit.x??0
  camera.target[1]-=edit.y??0
  camera.target[2]+=edit.z??0
  camera.dist/=Math.max(.001,edit.size??1)
  camera.roll+=(edit.angle??0)*Math.PI/180
  camera.pitch+=(edit.tilt??0)*Math.PI/180
}

export function book2dPart(g:CanvasRenderingContext2D,edit:ObjectChange,x:number,y:number,ppu:number,draw:()=>void) {
  if(edit.alpha===0)return
  g.save()
  try {
    g.translate(x+(edit.x??0)*ppu,y+(edit.y??0)*ppu)
    g.scale(edit.size??1,edit.size??1)
    g.rotate((edit.angle??0)*Math.PI/180)
    g.translate(-x,-y)
    g.globalAlpha*=Math.min(1,Math.max(0,edit.alpha??1))
    draw()
  } finally { g.restore() }
}
