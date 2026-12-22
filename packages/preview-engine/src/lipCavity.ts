import type {MouthDetail} from './speakerDetail'
import { projectCrowns, type Calibration } from './lowerRig'
import { PATCH_BYTES, ORAL_H, ORAL_W, type LipShot } from './lipData'
import { lipAsset, nearestShot } from './liveLipCache'
import { numParam, strParam, type MotionValues } from './motionParams'

export type OralTexture = {
  native?: number
  width: number; height: number; pixels: Uint8Array
  amount: number
  measured?: { material: Uint8Array; enamel: Uint8Array; depth: Float32Array }
  surface?: { material: Uint8Array; enamel: Uint8Array; depth: Float32Array }
}
const sat = (v: number) => Math.max(0, Math.min(1, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t

type Detail={pixels:Uint8Array;restored?:Uint8Array}
function tone(s:Detail,i:number,f:number) {
  return s.restored ? mix(s.pixels[i],s.restored[i],f) : s.pixels[i]
}
function scan(s:Detail,i:number,t:number,f:number) {
  const k=i+ORAL_W*4
  return mix(tone(s,i,f),tone(s,k<4*ORAL_W*ORAL_H?k:i,f),t)
}

export function generated(v: MotionValues) {
  const list = lipAsset(strParam(v,'__ai',''))?.patches
  const index=numParam(v,'__aiLeft',0)
  const offset=numParam(v,'__aiOffset',0)
  function read(k:number) {
    if(offset && k>=offset) return
    const bytes=list?.[k]
    if (!bytes || bytes.length!==PATCH_BYTES) return
    const data=new DataView(bytes.buffer,bytes.byteOffset+ORAL_W*ORAL_H*4)
    return {gap:data.getFloat32(0,true),width:data.getFloat32(4,true),shot:data.getFloat32(8,true),pixels:bytes,restored:offset?list?.[k+offset]:undefined}
  }
  const a=read(index), b=read(index+1)
  const current = nearestShot(strParam(v,'__atlas',''),numParam(v,'__videoTime',0))
  const good=(x:ReturnType<typeof read>)=>x && (!current || current.shot===x.shot) ? x : undefined
  const left=good(a), right=good(b)
  if (!left) return right
  if (!right || left.shot!==right.shot) return left
  const f=sat(numParam(v,'__aiFrac',0))
  // Interpolate geometry only. Averaging two sets of teeth causes ghosting.
  return { ...((f<.5)?left:right), gap:mix(left.gap,right.gap,f),width:mix(left.width,right.width,f) }
}

export function aiInterior(v: MotionValues, base: OralTexture, gap:number, donor?:LipShot): OralTexture {
  const g=generated(v)
  if(!g || g.gap<.065 || gap<.031) return base
  const temporal=sat(numParam(v,'temporalMouth',0))
  const area=numParam(v,'aiArea',1), feather=numParam(v,'aiFeather',.24)
  const shift=numParam(v,'aiShift',0)
  const confidence=donor ? sat(1-Math.abs(gap-donor.gap)*7)*sat((donor.gap-.04)*12) : 0
  const strength=v.lipMode==='hybrid' ? numParam(v,'repair',.85)*(1-.78*confidence) : 1
  const w=ORAL_W,h=ORAL_H
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const u=(x+.5)/w-.5, t=(y+.5)/h
    const row=sat(t-shift)* (h-1)
    const a=(Math.floor(row)*w+x)*4, k=(y*w+x)*4
    const r=Math.max(Math.abs(u)*2,Math.abs(t-.5)*2)
    const f=strength*sat((area-r)/feather)*sat((g.gap-.065)/.07)
    for(let c=0;c<3;c++){
      const src=scan(g,a+c,row%1,temporal)
      base.pixels[k+c]=Math.round(mix(base.pixels[k+c],src,f))
    }
  }
  return base
}

export function sourceShot(v: MotionValues): LipShot | undefined {
  const time = numParam(v, '__originalTime', -1)
  return time >= 0 ? nearestShot(strParam(v, '__originalBank', ''), time) : undefined
}

/** 口腔局部的三维椭球。x、y、z 和半径按嘴宽计，z 朝镜头。用正交射线求前表面，
 * 在小纹理中做深度测试。上下齿弓相互独立，下牙与下颌同步，舌尖可抬到上牙背后。 */
type Solid = { x: number; y: number; z: number; rx: number; ry: number; rz: number; type: 'upper' | 'lower' | 'tongue' }
function geometry(gap: number, lift: number, show: number): Solid[] {
  const solids: Solid[] = [
    { x: 0, y: gap * (0.99 - 0.46 * lift), z: -0.23, rx: 0.4, ry: 0.084, rz: 0.18, type: 'tongue' },
    { x: 0, y: gap * (0.97 - 0.5 * lift), z: -0.113, rx: 0.18, ry: 0.035 + 0.038 * lift, rz: 0.069, type: 'tongue' }
  ]
  for (const lower of [false, true]) {
    const size = lower ? 0.094 : 0.127
    for (let j = -5; j < 5; j++) {
      const x = (j + 0.5) * size
      const arc = x * x
      const ry = lower ? 0.085 : 0.115
      const y = lower ? gap + ry - 0.029 + arc * 0.16 : show * 0.15 + Math.min(0.021, gap * 0.11) - ry - arc * 0.19
      solids.push({ x, y, z: -(lower ? 0.037 : 0.015) - arc * 0.61, rx: size * 0.69, ry,
        rz: 0.038, type: lower ? 'lower' : 'upper' })
    }
  }
  return solids
}

/** A stable tooth row per shot, independent of the order frames are rendered in.
 * Avoid a new nearest neighbour for every small change in aperture. */
const anchors = new WeakMap<LipShot[], Map<number,LipShot | null>>()
function dentition(shots: LipShot[], target: LipShot | undefined) {
  if (!target) return
  const group = target.shot ?? 0
  let map=anchors.get(shots)
  if (!map) { map=new Map(); anchors.set(shots,map) }
  if (!map.has(group)) {
    let best: LipShot | null=null, cost=Infinity
    const seq=shots.filter(s=>(s.shot??0)===group)
    const yaw=seq.reduce((x,s)=>x+s.yaw,0)/Math.max(1,seq.length)
    for (const s of seq) {
      if (s.gap<.145 || s.gap>.42) continue
      let brightness=0, samples=0
      for (let y=4;y<15;y+=2) for (let x=22;x<74;x+=3) {
        const k=4*(y*ORAL_W+x)
        brightness+=s.pixels[k+1]; samples++
      }
      const loss=Math.abs(s.yaw-yaw)*2+Math.abs(s.gap-.265)+Math.abs(brightness/samples-120)/500
      if (loss < cost) { cost=loss;best=s }
    }
    map.set(group,best)
  }
  return map.get(group) ?? undefined
}
function choose(shots: LipShot[], yaw: number, pitch: number, gap: number, width: number, exact?: LipShot) {
  if (exact && Math.abs(exact.gap-gap)<.14 && exact.gap > 0.075 && Math.abs(exact.yaw - yaw) < 0.16) return exact
  let closest: LipShot | undefined, cost = Infinity
  for (const s of shots) {
    if (s.gap < 0.1 || Math.abs(s.yaw - yaw) > 0.17) continue
    const score = 5 * Math.abs(s.yaw - yaw) + 3 * Math.abs(s.pitch - pitch) +
      4 * Math.abs(s.gap - Math.max(0.16, gap)) + 2 * Math.abs(s.width - width)
    if (score < cost) { closest = s; cost = score }
  }
  return closest
}

// A lip translation is not an equal displacement of the skull. Measure
// the enamel-to-cavity transition in the rectified reference. Use a soft
// centroid of edge energy instead of an argmax that jumps between rows.
function crownBounds(frame:Detail | undefined,temporal:number) {
  const lum=new Float32Array(ORAL_H)
  if(frame) for(let j=0;j<ORAL_H;j++){
    for(let i=29;i<67;i+=2) lum[j]+=tone(frame,(j*ORAL_W+i)*4+1,temporal)/19
  }
  function boundary(start:number,end:number,dir:number,prior:number){
    let weighted=prior*24,energy=24
    for(let j=start;j<end;j++){
      const gradient=(lum[j-2]+lum[j-1]-lum[j]-lum[j+1])*.5*dir
      const e=Math.max(0,gradient-1.5)
      weighted+=j/ORAL_H*e*e
      energy+=e*e
    }
    return weighted/energy
  }
  return [boundary(3,18,1,.245),boundary(21,37,-1,.81)]
}

export function makeOralTexture(v: MotionValues, amount: number, gap: number, yaw: number, pitch: number, width: number, guide?:LipShot, pose?:{fine?:MouthDetail;neural?:Float32Array;detail?:Calibration;rows:Float32Array;moveY:number;tilt:number;stretch:number;moveX:number}): OralTexture {
  const shots = lipAsset(strParam(v, '__atlas', ''))?.shots ?? []
  const streaming=v.lipMode==='stream'
  const preserve=streaming?0:sat(numParam(v,'sourceEnamel',0))
  const original=sourceShot(v)
  const current=preserve && typeof v.__carrierTime==='number'?nearestShot(strParam(v,'__atlas',''),v.__carrierTime):undefined
  const donor=original ?? (typeof v.__motionTime==='number'?nearestShot(strParam(v,'__atlas',''),v.__motionTime):undefined)
  // A donor on the other side of a cut can belong to a different person.
  const local=current && current.shot!==undefined?shots.filter(s=>s.shot===current.shot):shots
  const sample = streaming ? shots[0] : choose(local, yaw, pitch, gap, width,
    current && current.shot!==donor?.shot && !original ? undefined : donor)
  const temporal=streaming?0:sat(numParam(v,'temporalMouth',0))
  const physical=pose && numParam(v,'occlusion',0)>0 ? pose:undefined
  const flow=streaming?0:sat(numParam(v,'lipFlow',0))
  const follow=(flow || physical || preserve) && typeof v.__carrierTime==='number' ? nearestShot(strParam(v,'__atlas',''),v.__carrierTime) : undefined
  const anchor = follow && !sourceShot(v) ? dentition(shots, follow) : undefined
  let lift = streaming ? .16+.78*sat(numParam(v,'__tongue',0)) : sat(numParam(v, 'tongueLift', 0.27) + numParam(v, '__tongue', 0) * 0.58 * numParam(v, 'phoneMix', 0.8))
  const show = streaming ? sat(numParam(v,'teethShow',.52)-.31+.56*sat(numParam(v,'__teeth',0))) : numParam(v, 'teethShow', 0.52)
  const light = numParam(v, 'oralLight', 1)
  const shadow = numParam(v, 'depth', 0.68)
  const fine=pose?.fine
  if(fine)lift=mix(lift,fine.lift,.56*fine.tongue*fine.confidence)
  const learnedRGB=pose?.neural
  const opacity=learnedRGB ? sat(numParam(v,'actorTexture',0))*sat((gap-.025)/.085) : 0
  const share = sample ? streaming ? .62*sat((gap-.033)/.13) : numParam(v, 'oralMix', 0.86) : 0
  // Prefer a measured, same-shot tooth row to the analytic fallback. The
  // dark interior remains dark even if the generic surface predicts enamel.
  const native=sample ? preserve*sat((sample.gap-.075)/.065)*sat(1-Math.abs(yaw-sample.yaw)/.17) : 0
  const pixels = new Uint8Array(ORAL_W * ORAL_H * 4)
  const zbuf = new Float32Array(ORAL_W * ORAL_H).fill(-1)
  const yawRad = Math.max(-0.7, Math.min(0.7, (yaw - 0.5) * 2.15))
  const pitchRad = Math.max(-0.42, Math.min(0.42, (pitch - 0.25) * 1.9))
  const ca = Math.cos(yawRad), sa = Math.sin(yawRad), cb = Math.cos(pitchRad), sb = Math.sin(pitchRad)
  // 相机空间射线的方向变换到口腔坐标系。
  const dx = -sa * cb, dy = sb, dz = ca * cb
  // Evaluate rays in signed mouth-width units. In the measured path the
  // visible strip is the actual aperture, not a parabola scaled by the vowel.
  const surface=physical ? {material:new Uint8Array(zbuf.length),enamel:new Uint8Array(pixels.length),depth:zbuf} : undefined
  const top=new Float32Array(ORAL_W), span=new Float32Array(ORAL_W)
  let origin=0, upperEdge=0, lowerEdge=gap
  if (physical) {
    const {rows,moveY,tilt}=physical, n=rows.length/4-1, mid=n*2
    origin=rows[mid+2]+moveY
    const opening=Math.max(.001,rows[mid+3]-rows[mid+2])
    // The upper row stays with the maxilla, the lower row with the jaw.
    const ai=(v.lipMode==='hybrid'||v.lipMode==='ai') ? generated(v):undefined
    const tracked=guide ?? (ai && ai.gap>.07?ai:undefined)
    const [upper,lower]=crownBounds(tracked,temporal)
    const skull=rows[mid]+show*.146+.012-origin
    const observed=opening*(upper+.18*(show-.52))
    const limit=Math.min(.124,opening*(.31+show*.18))
    upperEdge=mix(Math.max(-.014,Math.min(limit,skull)),Math.min(limit,observed),tracked?.81:.57)
    // The bottom row recedes into shadow under the tongue. Bound its
    // exposure independently so that the crowns cannot fill the aperture.
    const rise=mix(.034,opening*(1-lower),tracked?.72:.38)
    lowerEdge=opening-Math.min(.078,opening*.31,rise)
    if(fine){
      const contact=sat((opening-.02)/.065)
      upperEdge=mix(upperEdge,Math.min(limit,opening*fine.upper*1.16)*contact,.79*fine.teeth)
      const visible=Math.min(.072,opening*.29,opening*fine.lower*1.42)*contact
      lowerEdge=mix(lowerEdge,opening-visible,.8*fine.teeth)
      lowerEdge+=Math.max(0,opening-lowerEdge)*fine.tongue*fine.confidence*lift
    }
    for(let i=0;i<ORAL_W;i++) {
      const u=(i+.5)/ORAL_W, j=Math.floor(n*u)*4, f=n*u%1
      const c=mix(rows[j+2],rows[j+6],f), d=mix(rows[j+3],rows[j+7],f)
      top[i]=c+moveY+(u-.5)*tilt-origin
      span[i]=Math.max(0,d-c)
    }
    gap=opening
  }
  gap = Math.max(0.065, gap)
  for (const o of geometry(gap, lift, show)) {
    if(fine?.tip && o.type==='tongue' && o.rx<.25){
      o.x+=fine.tip*Math.max(-.075,Math.min(.075,fine.tipX*1.8))
      const target=gap*Math.min(.94,Math.max(.32,fine.tipY))+.4*o.ry
      o.y=mix(o.y,target,fine.tip)
      o.z+=.038*fine.tip
    }
    if(physical && o.type!=='tongue') {
      const radius=o.x*o.x
      o.y=o.type==='upper'?upperEdge-o.ry-.14*radius:lowerEdge+o.ry+.13*radius
    }
    const x0 = o.x * ca + o.z * sa
    const r = Math.hypot(o.rx, o.rz)+(physical ? Math.abs(physical.moveX)+.11:0)
    const start = Math.max(0, Math.floor((x0 - r + 0.5) * ORAL_W))
    const end = Math.min(ORAL_W, Math.ceil((x0 + r + 0.5) * ORAL_W))
    const ax = dx / o.rx, ay = dy / o.ry, az = dz / o.rz
    const a = ax * ax + ay * ay + az * az
    for (let i = start; i < end; i++) {
      const screen = (i + 0.5) / ORAL_W - 0.5
      const u=physical ? screen/(1+physical.stretch)+physical.moveX:screen
      for (let j = 0; j < ORAL_H; j++) {
        const y = physical ? top[i]+(j+.5)/ORAL_H*span[i]-gap*.5 : ((j + 0.5) / ORAL_H - 0.5) * gap * (1 - 4 * u * u)
        const x1 = (u * ca - y * sa * -sb - o.x) / o.rx
        const y1 = (y * cb + gap * 0.5 - o.y) / o.ry
        const z1 = (u * sa - y * ca * sb - o.z) / o.rz
        const b = x1 * ax + y1 * ay + z1 * az
        const disc = b * b - a * (x1 * x1 + y1 * y1 + z1 * z1 - 1)
        if (disc < 0) continue
        const z = (Math.sqrt(disc) - b) / a, q = j * ORAL_W + i
        if (z <= zbuf[q]) continue
        zbuf[q] = z
        const normal = sat(0.85 * (z1 + az * z) - 0.35 * (y1 + ay * z) - 0.1 * (x1 + ax * z))
        const l = (0.6 + 0.4 * normal) * (o.type === 'lower' ? 0.52 : 1) * sat(1 + z * 1.38)
        const tongue = o.type === 'tongue'
        if(surface) {
          surface.material[q]=tongue?3:o.type==='upper'?1:2
          if(!tongue) {
            // Project the actor's own enamel through the winning surface.
            // Sample from inside the crown to avoid baking the lip edge in.
            const tx=sat(.5+o.x+o.rx*(x1+ax*z))
            const ty=o.type==='upper' ? .075+.18*sat(y1+ay*z) : .85+.085*(y1+ay*z)
            const pos=(Math.round(tx*(ORAL_W-1))+Math.floor(ty*ORAL_H)*ORAL_W)*4
            const plate=anchor && Math.abs(yaw-anchor.yaw)<.15 ? anchor:undefined
            for(let c=0;c<3;c++) {
              const fallback=[167,141,130][c]
              const tooth=plate ? scan(plate,pos+c,ty*ORAL_H%1,temporal) : fallback
              const natural=plate ? sat((plate.pixels[pos+1]-42)/48) : 0
              const lit=mix(fallback,tooth,natural)*(.4+.6*l)*(o.type==='lower'?.83:1)
              surface.enamel[q*4+c]=Math.round(Math.min(255,lit))
            }
          }
        }
        pixels[4 * q] = (tongue ? 168 : 222) * l
        pixels[4 * q + 1] = (tongue ? 74 : 209) * l
        pixels[4 * q + 2] = (tongue ? 77 : 193) * l
      }
    }
  }
  for (let y = 0; y < ORAL_H; y++) for (let x = 0; x < ORAL_W; x++) {
    const i = (y * ORAL_W + x) * 4
    const u = (x + 0.5) / ORAL_W - 0.5, t = (y + 0.5) / ORAL_H
    const attenuation = light * (1 - shadow * (1.85 * u * u + 0.3 * Math.exp(-9 * Math.min(t, 1 - t))))
    const srcY = sat(t + (0.52 - show) * 0.33 * (1 - t) + (lift - 0.27) * 0.27 * t)
    const row = srcY * (ORAL_H - 1), q = (Math.floor(row) * ORAL_W + x) * 4
    const reliable=anchor && Math.abs(yaw-anchor.yaw)<.16
    const stable=reliable ? mix(flow*(.6+.36*sat((.7-t)*3)),.13+.85*sat((.61-t)*4),native) : 0
    // Teeth are attached to the skull. As the jaw moves, reveal the fixed row
    // from the upper edge instead of scaling its height with every vowel.
    const y2=Math.min(ORAL_H-1,srcY*(ORAL_H-1)*(.47+.53*gap/Math.max(.14,anchor?.gap??gap)))
    const k2=4*(Math.floor(y2)*ORAL_W+x)
    for (let k = 0; k < 3; k++) {
      const model = zbuf[i / 4] === -1 ? (k === 0 ? 45 : 15) : pixels[i + k]
      const texture = sample ? scan(sample,q+k,row%1,temporal) : model
      const fixed=anchor && stable>0 ? scan(anchor,k2+k,y2%1,temporal) : texture
      let color=mix(texture,fixed,stable)
      if(guide && guide.gap>.025) {
        const detail=scan(guide,q+k,row%1,temporal)
        color=mix(color,detail,.94*flow)
      }
      const shadowAtContact=streaming ? .59+.41*sat((gap-.03)/.1) : 1-flow*.39*sat((.12-gap)/.055)
      let diffuse=mix(model,color,share+native*share*(1-share))
      if(learnedRGB && opacity>0) {
        // The temporal decoder only paints the measured strip between the
        // inner lips. Occlusion and crown projection still run afterwards.
        const source=(y*ORAL_W+x)*3+k
        const feather=sat((.47-Math.abs(u))*9)*sat(Math.min(t,1-t)*12)
        diffuse=mix(diffuse,255*sat(learnedRGB[source]),opacity*feather)
      }
      pixels[i + k] = Math.round(255 * sat(diffuse * shadowAtContact * attenuation / 255))
    }
    pixels[i + 3] = 255
  }
  const measured=physical?.detail && surface && numParam(v,'dentition3D',0)>0
    ? projectCrowns(physical.detail,top,span,upperEdge,lowerEdge,physical.moveX,physical.stretch,surface):undefined
  return { pixels, surface, measured, width: ORAL_W, height: ORAL_H, amount, native }
}

// The depth decision must be last, including for AI patches. Feather the
// correction, not the source image, to preserve video texture at tooth edges.
export function resolveOcclusion(v: MotionValues, texture: OralTexture) {
  const s=texture.surface
  if(!s) return
  if(texture.measured){
    const f=sat(numParam(v,'dentition3D',0))
    const next={...texture,measured:undefined,surface:texture.measured,pixels:texture.pixels.slice()}
    resolveOcclusion(v,next)
    resolveOcclusion(v,{...texture,measured:undefined})
    for(let i=0;i<next.pixels.length;i++)texture.pixels[i]=Math.round(mix(texture.pixels[i],next.pixels[i],f))
    return
  }
  const amount=sat(numParam(v,'occlusion',0))
  const light=numParam(v,'oralLight',1)
  const pixels=texture.pixels
  const native=texture.native??0
  const correction=new Float32Array(pixels.length)
  for(let j=0;j<ORAL_H;j++) for(let i=0;i<ORAL_W;i++) {
    const q=j*ORAL_W+i, k=q*4, mat=s.material[q]
    const t=(j+.5)/ORAL_H,u=(i+.5)/ORAL_W-.5
    const falloff=1-1.55*u*u-.21*Math.exp(-11*Math.min(t,1-t))
    const tooth=mat===1||mat===2
    const bright=sat((pixels[k+1]-46)/60)*sat((pixels[k+1]-pixels[k]*.36)/28)
    for(let c=0;c<3;c++) {
      const value=pixels[k+c]
      // Suppress bright residual enamel behind the tongue and in negative space.
      const shade=mat===3 ? (c===0?1:.74)*sat(1+s.depth[q]*1.38) : .39
      const delta=tooth ? (s.enamel[k+c]*light*falloff-value)*(mat===1?.74:.5) :
        -value*(1-shade)*bright
      // Brightening a dark pixel creates a false tooth. Reserve most of
      // the positive correction for already visible, low-chroma enamel.
      const trust=tooth ? delta>0 ? .08+.22*bright : .35 : .64
      correction[k+c]=delta*amount*sat((.48-Math.abs(u))*7)*(1-native*(1-trust))
    }
  }
  for(let j=0;j<ORAL_H;j++) for(let i=0;i<ORAL_W;i++) {
    const q=j*ORAL_W+i
    for(let c=0;c<3;c++) {
      const k=4*q+c, stride=4*ORAL_W
      const edges=correction[i?k-4:k]+correction[i+1<ORAL_W?k+4:k]+
        correction[j?k-stride:k]+correction[j+1<ORAL_H?k+stride:k]
      pixels[k]=Math.round(Math.min(255,Math.max(0,pixels[k]+.52*correction[k]+.12*edges)))
    }
  }
}
