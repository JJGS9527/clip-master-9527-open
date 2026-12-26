import { box, focus, glint, host, rect, sat, shade, vignette, type Film, type Frame } from './kit'

export type PresenterLook={
  subjectX?:number;subjectY?:number;light?:string;falloff?:number;softness?:number
  drift?:number;zoom?:number;depth?:number;pan?:number;rim?:number;grade?:number
}

/** 原片说话人是实拍前景。景深和环境光只画在后面，不让人脸跟着背景运动。
 * 分镜里的 cut 与工程画幅相同，独立动效第二路是已带 alpha 的任意比例素材。 */
export function locationPresenter(f:Film):Frame{
  const {c,W,H,P,S,v,b,pics,o,a,i}=f
  const look=o.presenter??{}, art=v.film, dark=i===2, neutral=i===3
  const pos=art===4?(dark?.62:.38):art===5?.39:art===7?.575:art===8?.46:.5
  const speed=v.tempo??1
  const progress=1-Math.exp(-f.t*speed*.58)
  const creep=(look.drift??(art===5?.057:art===3?.009:.028))*progress
  const focal=sat((look.zoom??1.11)+Math.abs(creep),1,4)
  const x=look.subjectX??(P?.5+(pos-.5)*.24:pos)
  const tint=look.light??v.color??(
    art===2?(neutral?'#ffeac2':dark?'#84cdff':'#ffae54'):
    art===3?'#ffe8b9':art===4?'#9be2fc':art===5?'#ff9454':
    art===7?(dark?'#84a3bf':'#fff2aa'):dark?'#bc4337':'#f4a555')
  const cold=art===2&&dark||art===7&&dark
  const light=art===8?.52:art===7?(dark?.62:.93):art===5?.86:.76
  const scale=look.depth??light
  const degree=look.softness??(art===5?.006:art===7?.0045:art===4?.009:.0125)
  const blur=degree*S
  const direction=art===4&&!dark||art===2&&dark||art===7?-1:1
  const stroke=look.pan??direction*.064
  const offset=stroke*progress
  const bleed=Math.ceil(3.3*blur)+1
  c.save()
  const saturation=look.grade??(art===8?.74:cold?.68:art===5?1.08:.84)
  c.filter='blur('+blur+'px) brightness('+scale+') saturate('+saturation+')'
  focus(c,pics[0]!,box(-bleed,-bleed,W+bleed*2,H+bleed*2),focal,
    sat((v.x??.5)+offset),v.y??.5)
  c.restore()
  const tone=art===8?'#140d19':cold?'#082839':art===4?'#092836':'#271610'
  rect(c,b,tone+(art===8?'49':cold?'38':'18'))
  const lx=direction===1?.18:.82
  c.save()
  c.globalAlpha=look.rim??(art===5?.56:art===7&&dark?.13:.36)
  glint(c,W*(lx+offset*.4),H*(art===5?.402:.235),.77*S,tint)
  c.restore()
  vignette(c,W,H,tone+(art===8?'cd':art===5?'79':'99'))

  if(a?.cut){
    const head=a.locked??a.face
    // 只用本段实测的固定头框，避免逐帧重新跟脸造成背景和肩线抖动。
    const center=(head.y+.46*head.h)/H
    const eye=sat(center,.185,.66)
    const normal=art===3?1.06:art===4?1.08:art===8?1.19:1.115
    const k=sat((v.scale??normal)*(P?1:1.183)+creep,1,2.25)
    const level=look.subjectY??(P?.338:.368)
    // 底边至少覆盖画幅。推近时允许下摆出画，不能把整个人向上顶到画框外。
    const top=Math.max(1-k,level-k*eye)
    host(f,x*W,(top+k)*H,k,tint)
  }else if(!a&&pics[1]){
    const p=pics[1]
    const h=H*((v.scale??1)+creep),w=h*p.iw/p.ih
    c.drawImage(p.img,x*W-.5*w,H*(look.subjectY??1)-h,w,h)
  }else if(a?.tile){
    // 用户关闭抠像或缓存尚未就绪时，继续播放原片。
    a.tile(c,b,.13)
  }else if(a)focus(c,a.raw,b)
  const fall=look.falloff??(art===8?.74:.60)
  shade(c,b,H*(P?.54:.45),fall)
  return {subY:H*(P?(art===4?.718:art===8?.698:.68):.825)}
}
