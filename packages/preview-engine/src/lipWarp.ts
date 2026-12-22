import {lowerSample, FIELD_W, FIELD_H} from './lowerRig'
import type {LipPlan} from './fxLiveLips'
export const LIP_COLUMNS=32
function smooth(x:number) {
  const y=Math.min(1,Math.max(0,x))
  return y*y*(3-2*y)
}

/** CPU 和 glLiveLips 用同一组列。out = 源 x, y 和亮度乘数。 */
export function lipPixel(p: LipPlan, x: number, y: number, out: Float64Array): boolean {
  const dx = x - p.cx, dy = y - p.cy
  const rawU = (dx * p.cs + dy * p.sn) / p.width
  const rawV = (dy * p.cs - dx * p.sn) * p.sign / p.width
  const warp = (p.moveX||p.moveY||p.tilt) ? 1-smooth((Math.hypot(rawU,rawV*1.14)-.38)/.54) : 0
  let u0 = rawU-p.moveX*warp
  let v = rawV-(p.moveY+rawU*p.tilt)*warp
  if(p.jawDrop || p.cheek || p.pull) {
    const t=Math.min(1,Math.max(0,rawV/p.chinY))
    const side=rawU<0?p.left:p.right
    const dist=Math.abs(rawU-p.chin*t)/side
    const fade=1-smooth((Math.hypot(rawU,rawV)-1.29)/.35)
    const jaw=p.jawDrop*fade*smooth((rawV-p.lipFloor)/.41)*
      (1-smooth((rawV-p.chinY-.025)/.27))*(1-smooth((dist-.14)/.79))
    const wing=fade*smooth((Math.abs(rawU)-.38)/.29)*(1-smooth((Math.abs(rawU)/side-.58)/.44))*
      (1-smooth(Math.abs(rawV-.035)/.56))
    u0-=jaw*(p.chin*.34-rawU*.105)+Math.sign(rawU)*p.pull*wing
    v-=jaw+p.cheek*wing
  }
  if(p.field){
    lowerSample(p.field,rawU,rawV,FIELD_W,FIELD_H,out,0)
    const f=out[2]/255
    u0+=(rawU-p.moveX*warp-u0)*f-(out[0]-128)/800
    v+=(rawV-(p.moveY+rawU*p.tilt)*warp-v)*f-(out[1]-128)/800
  }
  out[5] = 0
  out[6] = 0
  const tex = p.texture
  const r=Math.sqrt(u0*u0+v*v*1.6)
  let taper=smooth((r-.32)/.46)
  if(p.adapt)taper+=p.adapt*(smooth((r-.52)/.49)-taper)
  let u=u0*(1+p.stretch*(1-taper))
  let src = v, shade = 1
  if (Math.abs(u) < 0.5) {
    const t = (u + 0.5) * LIP_COLUMNS
    const k = Math.min(LIP_COLUMNS - 1, Math.floor(t)), i = k * 4, f = t - k
    const r = p.rows
    const a = r[i] + (r[i + 4] - r[i]) * f, b = r[i + 1] + (r[i + 5] - r[i + 1]) * f
    const c = r[i + 2] + (r[i + 6] - r[i + 2]) * f, d = r[i + 3] + (r[i + 7] - r[i + 3]) * f
    const band=(n:number)=>p.bands[i+n]+(p.bands[i+n+4]-p.bands[i+n])*f
    const side=smooth((.5-Math.abs(u))/.24)
    let shiftY=0
    if(p.rim && (p.ridge||p.velocity) && (v<=c||v>=d)){
      const y=v<=c?1-(c-v)/Math.max(.001,band(0)):1+(v-d)/Math.max(.001,band(1))
      if(y>0&&y<2){
        const fade=smooth(Math.min(y%1,1-y%1)/.18)*smooth((.5-Math.abs(u))/.16)
        const scale=p.rim.length===192*48*4?2:1
        lowerSample(p.rim,u*192/70,(y*72-46)/70,96*scale,24*scale,out,0)
        out[6]=fade*(p.ridge??0)
        shade+=(out[0]-128)*.006*out[6]
        if(p.velocity){
          const movement=(c:number,limit:number)=>Math.max(-limit,Math.min(limit,(out[c]-128)*16/127))*fade*p.velocity!
          u+=movement(1,1.8)/96
          shiftY=movement(2,1.2)*band(y<1?0:1)/12
        }
      }
    }
    if(p.seal){
      const contact=p.seal*(1-smooth((d-c-.007)/.043))*side
      const seam=1-smooth(Math.abs(v-.5*(c+d))*p.width/Math.max(1.1,Math.min(2.5,p.width*.016)))
      shade-=.135*contact*seam
    }
    if(v<=c){
      const g=side*(p.upperGain??0),lift=g*Math.min(band(0),(c-v)/(1+g))
      src+=(a-c+lift)*(1-smooth((c-v-band(0)*(1+g))/band(2)))
    }else if(v>=d){
      const g=side*(p.lowerGain??0),drop=g*Math.min(band(1),(v-d)/(1+g))
      src+=(b-d-drop)*(1-smooth((v-d-band(1)*(1+g))/band(3)))
    }
    else {
      const alpha = (v - c) / Math.max(0.00001, d - c)
      src = a + (b - a) * alpha
      if (tex) {
        out[3] = u + 0.5
        out[4] = alpha
        out[5] = tex.amount * smooth(Math.min(v - c, d - v) * p.width / (1.6+(p.archFeather??0))) * smooth((0.5 - Math.abs(u)) / 0.09)
      }
      if(p.seal){
        const narrow=p.seal*(1-smooth((d-c-.018)/.049))
        const edgePx=Math.min(alpha,1-alpha)*(d-c)*p.width
        const guard=p.seal*(1-smooth((edgePx-.9-(p.archFeather??0))/1.7))
        src+=((alpha<.5?a:b)-src)*Math.max(guard,narrow)
        out[5]*=1-narrow
      }
      shade -= p.depth * (1-.7*(p.seal??0)) * smooth((d - c - (b - a)) / 0.11) * (1 - smooth((b - a) / 0.09)) * smooth(Math.min(alpha, 1 - alpha) * 6)
    }
    src+=shiftY
  }
  if (u === rawU && src === rawV && shade === 1 && !out[6] && !out[5] && !((p.render||p.generatedFace) && Math.abs(rawU)<1.37 && rawV>-.65 && rawV<1.39)) return false
  out[0] = p.cx + (u * p.cs - src * p.sign * p.sn) * p.width
  out[1] = p.cy + (u * p.sn + src * p.sign * p.cs) * p.width
  out[2] = shade
  return true
}
