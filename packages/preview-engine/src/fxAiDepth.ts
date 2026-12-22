import { AI_DEPTH_CARDS, AI_DEPTH_EFFECTS, AI_DEPTH_LAYERS, type AiDepthCard, type AiDepthDiagram } from '@kb/project-schema'
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import { faceRect, timeOf } from './fxWgKit'
import { numParam, strParam, type MotionValues } from './motionParams'
import { clamp, E, P, rgba, shade } from './motionLib/kit'
import { drawSolidPanel, ink, polygon, type AiDepthContext as Ctx, type PanelPose, type Point } from './fxAiDepthGeometry'
import { AD_FX_ASSETS, AD_FX_IDS, AD_FX_PAINTERS, paintAdThumb } from './fxAdEffects'

export const AI_DEPTH_BLUE = '#327EC8'
const DEG = Math.PI / 180

function path(c: Ctx, points: Point[]): void {
  c.beginPath()
  c.moveTo(...points[0]!)
  for (const pt of points.slice(1)) c.lineTo(...pt)
  c.stroke()
}

function dot(c: Ctx, x: number, y: number, r: number): void {
  c.beginPath()
  c.arc(x,y,r,0,Math.PI*2)
  c.fill()
}

function diagram(c: Ctx, type: AiDepthDiagram | 'brief' | 'evidence', x: number, y: number,
  w: number, h: number, t: number, accent: string): void {
  c.save()
  c.translate(x,y)
  c.scale(w,h)
  c.lineWidth = .020
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.strokeStyle = rgba(accent,.76)
  c.fillStyle = rgba(accent,.18)
  c.fillRect(0,0,1,1)
  switch (type) {
    case 'energy': {
      path(c,[[.07,.62],[.28,.62],[.43,.23],[.53,.69],[.64,.43],[.93,.43]])
      c.fillStyle = accent
      dot(c,.1 + .8 * ((t % 1.4) / 1.4),.82,.025)
      break
    }
    case 'chips': {
      c.strokeRect(.32,.28,.36,.44)
      c.fillRect(.38,.36,.24,.28)
      for (let i = 0; i < 4; i += 1) {
        const v = .36 + i * .09
        path(c,[[v,.17],[v,.28]])
        path(c,[[v,.72],[v,.83]])
        path(c,[[.20,v],[.32,v]])
        path(c,[[.68,v],[.80,v]])
      }
      c.fillStyle = accent
      dot(c,.43 + .14 * (.5 + .5 * Math.sin(t*4)),.5,.035)
      break
    }
    case 'infra':
      for (let i=0;i<3;i+=1) {
        const y0 = .17 + i*.24
        c.strokeRect(.19,y0,.62,.16)
        c.fillStyle = rgba(accent,.38 + .42 * (.5 + .5 * Math.sin(t*6-i)))
        dot(c,.27,y0+.08,.028)
        path(c,[[.40,y0+.08],[.72,y0+.08]])
      }
      break
    case 'models': {
      const left = [[.18,.24],[.18,.5],[.18,.76]] as const
      const middle = [[.50,.32],[.50,.68]] as const
      const right = [[.82,.24],[.82,.50],[.82,.76]] as const
      for (const a of left) for (const b of middle) path(c,[a,b])
      for (const a of middle) for (const b of right) path(c,[a,b])
      for (const [i,[px,py]] of [...left,...middle,...right].entries()) {
        c.fillStyle = rgba(accent,.41 + .55*(.5 + .5*Math.sin(t*5-i*.9)))
        dot(c,px,py,.052)
      }
      break
    }
    case 'apps':
      for (let i=0;i<4;i+=1) {
        const px = .23 + (i%2)*.30, py = .19 + Math.floor(i/2)*.34
        c.fillStyle = rgba(accent,.13 + .3*(.5 + .5*Math.sin(t*4-i)))
        c.fillRect(px,py,.24,.27)
        c.strokeRect(px,py,.24,.27)
        path(c,[[px+.05,py+.13],[px+.19,py+.13]])
      }
      break
    default:
      for (let i=0;i<4;i+=1) {
        const yy = .22 + i*.17
        c.strokeStyle = rgba(accent,.28 + .42*(.5 + .5*Math.sin(t*3-i)))
        path(c,[[.16,yy],[.82-i*.085,yy]])
      }
  }
  c.restore()
}

type Scene = { c: Ctx; w: number; h: number; t: number; p: number; v: MotionValues }

export function aiDepthParams(def: AiDepthCard) {
  const layer = AI_DEPTH_LAYERS.find((l) => l.id === def.mode)
  return [
    P.text('title','标题',def.title),
    P.text('note',def.mode === 'case' || def.mode === 'duo' ? '条目（用 | 分隔）' : '说明',def.note),
    ...(layer ? [P.text('detail','技术提示',layer.detail)] : []),
    P.accent(AI_DEPTH_BLUE),
    P.pick('stage','构图','host',[['host','口播叠加'],['studio','独立演示台']]),
    P.num('yaw','绕 Y 轴倾角',29,10,48,1,'°'),
    P.num('pitch','绕 X 轴倾角',-16,-35,25,1,'°'),
    P.num('thickness','卡片厚度',1,.35,1.8,.05),
    P.num('inSec','入场时长',.68,.22,1.75,.02,'秒','anim')
  ]
}

function scenePanel(s: Scene, def: AiDepthCard, accent: string): void {
  const {c,w,h,t,p,v} = s
  const stage = strParam(v,'stage','host')
  const wide = w > h * 1.12
  const studio = stage === 'studio'
  const k = E.out3(clamp(p))
  const tower = def.mode === 'tower' || def.mode === 'recap' || def.mode === 'chain'
  const W = (wide ? w*(studio ? .72 : .38) : w*.89) * (tower ? .87 : 1)
  const H = Math.min(h*(studio ? .68 : wide ? .58 : .42),W*(wide && studio ? .66 : .82)) * (tower ? .83 : 1)
  const x = w*(wide && !studio ? .744 : .50)
  const y = h*(studio ? .42 : wide ? .40 : .275) + (1-k)*h*.055
  const title = strParam(v,'title',def.title)
  const note = strParam(v,'note',def.note)
  const detail = strParam(v,'detail',AI_DEPTH_LAYERS.find((l) => l.id === def.mode)?.detail ?? '')
  const yaw = numParam(v,'yaw',29) * DEG
  const pitch = numParam(v,'pitch',-16) * DEG
  const depth = numParam(v,'thickness',1)
  const layer = AI_DEPTH_LAYERS.find((l) => l.id === def.mode)
  const slots = note.split('|').map((s) => s.trim()).filter(Boolean)
  const orientation = 1 + .32 * (1-k)
  const solid = (cx: number, cy: number, fw: number, fh: number, z: number, direction: number,
    art: (fc: Ctx) => void, tilt = pitch): void => {
    const pose: PanelPose = { x:cx,y:cy,w:fw,h:fh,z,
      yaw:yaw*direction*orientation + Math.sin(t*1.65)*.033, pitch:tilt, roll: -direction*.037,
      thickness: Math.min(fw,fh)*.095*depth }
    drawSolidPanel(c,pose,accent,art)
  }
  const textCard = (cx: number,cy: number,fw: number,fh: number, z: number, dir: number, top: string, bottom: string, index?: number): void => {
    solid(cx,cy,fw,fh,z,dir,(g) => {
      g.fillStyle = accent
      g.fillRect(fw*.095,fh*.19,fw*.046,fh*.58)
      ink(g,top,fw*.19,fh*(bottom ? .37 : .50),fh*.30,fw*.72,'#102B4F',760)
      ink(g,bottom,fw*.19,fh*.70,fh*.16,fw*.72,'#315A87',560)
      if (index !== undefined) ink(g,String(index + 1).padStart(2,'0'),fw*.87,fh*.22,fh*.17,fw*.16,accent,750,'right')
    })
  }
  c.save()
  c.globalAlpha *= clamp(k*1.35)
  if (tower) {
    const captionH = H * .20
    textCard(x,y-H*.45,W*.72,captionH,0,1,title,note)
    const step = H*.114
    for (let i=0;i<AI_DEPTH_LAYERS.length;i+=1) {
      const data = AI_DEPTH_LAYERS[i]!
      const rise = E.out3(clamp(p*1.75-i*.14))
      if (rise < .005) continue
      const sw = W*(.81-i*.064)
      const sh = H*.132
      const f = def.mode === 'recap' ? 1 - k*.20 : 1
      const cy = y+H*.40-step*i*f + (1-rise)*H*.22
      const cx = x+(def.mode === 'chain' ? (i-2)*W*.066 : (i-2)*W*.021)
      c.save()
      c.globalAlpha *= rise
      solid(cx,cy,sw,sh,i*sw*.016,1,(g) => {
        const pulse = def.mode === 'chain' ? .24+.68*Math.pow(Math.max(0,Math.sin(t*4-i*.95)),5) : .75
        g.fillStyle = rgba(accent,pulse)
        g.fillRect(sw*.08,sh*.27,sw*.037,sh*.46)
        ink(g,data.name,sw*.16,sh*.52,sh*.42,sw*.52,'#122C50',750)
        ink(g,data.english,sw*.93,sh*.52,sh*.25,sw*.36,'#356294',660,'right')
      },pitch*1.35-.16)
      c.restore()
    }
  } else if (def.mode === 'duo' || def.mode === 'case') {
    textCard(x,y-H*.40,W*.70,H*.19,0,1,title,'')
    const cols = def.mode === 'duo' ? 2 : 3
    const gap = W*.035
    const fw = (W*.94-gap*(cols-1))/cols
    for (let i=0;i<cols;i+=1) {
      const appear = E.out3(clamp(p*1.65-i*.20))
      if (appear < .005 || !slots[i]) continue
      const cx = x+(i-(cols-1)/2)*(fw+gap)
      textCard(cx,y+H*(.11+i*.07+(1-appear)*.16),fw,H*(cols===2 ? .45 : .34),W*.012*i,i%2 ? -1 : 1,slots[i]!, '',i)
    }
  } else {
    const fw = W*.94, fh = H*.75
    const cx = x + (1-k)*W*.14
    const cy = y
    solid(cx-W*.054,cy+H*.060,fw*.92,fh*.94,-W*.018,1,(g) => {
      g.fillStyle = rgba(accent,.26)
      g.fillRect(fw*.10,fh*.66,fw*.27,fh*.065)
    })
    solid(cx,cy,fw,fh,W*.028,1,(g) => {
      const index = layer ? AI_DEPTH_LAYERS.indexOf(layer) : -1
      const slug = layer?.english ?? (def.mode === 'evidence' ? 'SOURCE' : 'AI EXPLAINER')
      g.fillStyle = accent
      g.fillRect(fw*.081,fh*.125,fw*.105,fh*.018)
      ink(g,slug,fw*.083,fh*.202,fh*.078,fw*.74,accent,720)
      ink(g,title,fw*.078,fh*.399,fh*.196,fw*.575,'#112A50',780)
      ink(g,note,fw*.082,fh*.590,fh*.082,fw*.57,'#274B75',620)
      ink(g,detail,fw*.082,fh*.785,fh*.061,fw*.80,'#456487',520)
      diagram(g,layer?.id ?? (def.mode === 'evidence' ? 'evidence' : 'brief'),fw*.683,fh*.325,fw*.253,fh*.35,t,accent)
      if (index >= 0) {
        for (let i=0;i<5;i+=1) {
          g.fillStyle = rgba(accent,i === index ? .94 : .18)
          g.fillRect(fw*(.686+i*.051),fh*.728,fw*.038,fh*.026)
        }
      }
    })
  }
  c.restore()
}

export function drawAiDepthCard(s: Scene, def: AiDepthCard): void {
  if (s.p > .002) scenePanel(s,def,strParam(s.v,'accent',AI_DEPTH_BLUE))
}

function background(c: Ctx,w: number,h: number,t: number,accent: string,strength: number): void {
  const S = Math.min(w,h)
  const grad = c.createLinearGradient(0,0,w,h)
  grad.addColorStop(0,'#F8FCFF')
  grad.addColorStop(.53,'#E9F4FF')
  grad.addColorStop(1,shade(accent,.72))
  c.globalAlpha *= strength
  c.fillStyle = grad
  c.fillRect(0,0,w,h)
  const light = c.createRadialGradient(w*.50,h*.38,S*.02,w*.50,h*.38,S*.68)
  light.addColorStop(0,'rgba(255,255,255,0.95)')
  light.addColorStop(1,'rgba(255,255,255,0)')
  c.fillStyle = light
  c.fillRect(0,0,w,h)
  c.strokeStyle = rgba(accent,.13)
  c.lineWidth = Math.max(.55,S*.0012)
  const skyline = h*.67
  for (let i=-12;i<=12;i+=1) path(c,[[w*.50+i*w*.021,skyline],[w*.50+i*w*.13,h]])
  for (let i=0;i<8;i+=1) {
    const phase = ((i + (t*.17)%1)/8)**2
    const y = skyline + h*.33*phase
    path(c,[[0,y],[w,y]])
  }
}

type EffectMode = (typeof AI_DEPTH_EFFECTS)[number]['id']
const effectDef = (id: EffectMode): AiDepthCard => AI_DEPTH_CARDS.find((c) => c.id === (id === 'wings' ? 'brief' : 'overview'))!

const CLASSIC_FX_ASSETS: EffectAssetDef[] = AI_DEPTH_EFFECTS.map((def) => ({
  id:'fx-er1-s9-'+def.id, name:def.name, category:'aidepth', durationFrames:Math.round(def.sec*30),
  params:[
    ...(def.id === 'stack' || def.id === 'wings' ? aiDepthParams(effectDef(def.id)).filter((p) => p.key !== 'stage') : [P.accent(AI_DEPTH_BLUE)]),
    ...(def.id === 'studio' || def.id === 'stack' ? [P.num('opacity','演示台遮盖量',1,.25,1,.01)] : []),
    ...(def.id === 'pulse' ? [P.num('intensity','脉冲亮度',.62,.15,1,.01)] : [])
  ]
}))

function renderEffect(mode: EffectMode, s: Scene, portraitSide = false): void {
  const {c,w,h,t,p,v} = s
  const accent = strParam(v,'accent',AI_DEPTH_BLUE)
  if (mode === 'pulse') {
    const x = w * (-.20+p*1.40)
    const gradient = c.createLinearGradient(x-w*.16,0,x+w*.16,0)
    gradient.addColorStop(0,rgba(accent,0))
    gradient.addColorStop(.5,rgba('#e9f6ff',numParam(v,'intensity',.62)*Math.sin(Math.PI*clamp(p))))
    gradient.addColorStop(1,rgba(accent,0))
    c.fillStyle = gradient
    polygon(c,[[x-w*.16,0],[x+w*.13,0],[x+w*.19,h],[x-w*.10,h]])
    c.fill()
    return
  }
  if (mode !== 'wings') {
    c.save()
    background(c,w,h,t,accent,numParam(v,'opacity',1))
    c.restore()
  }
  if (mode === 'studio') return
  c.save()
  if (portraitSide) {
    const scale = .88
    c.translate(-w*.345,h*.06)
    c.scale(scale,scale)
  }
  drawAiDepthCard({...s,v:{...v,stage:mode === 'wings' ? 'host' : 'studio'}},effectDef(mode))
  c.restore()
}

/** 最早的 4 款 + 新一批 80 款（fxAdEffects.ts：冰蓝演示台 / 人像展台 / 立体素材卡 / 蓝光过场） */
export const AI_DEPTH_FX_ASSETS: EffectAssetDef[] = [...CLASSIC_FX_ASSETS, ...AD_FX_ASSETS]
export const AI_DEPTH_FX_IDS = new Set([...CLASSIC_FX_ASSETS.map((def) => def.id), ...AD_FX_IDS])
const CLASSIC_PAINTERS: Record<string,Eb3Painter> = Object.fromEntries(AI_DEPTH_EFFECTS.map(({id,sec}) => [
  'fx-er1-s9-'+id,
  ((work,c,box,item,v) => {
    const w = work.width, h = work.height, t = timeOf(item)
    const duration = Math.max(.12,item.duration ?? sec)
    const p = id === 'pulse' ? clamp(t/duration) : clamp(t/Math.min(duration*.68,numParam(v,'inSec',.68)))
    const face = faceRect(item,box)
    c.save()
    c.setTransform(1,0,0,1,0,0)
    if (id === 'wings') c.globalAlpha *= E.io2(clamp((duration-t)/Math.min(.27,duration*.22)))
    renderEffect(id,{c,w,h,t,p,v},id === 'wings' && w > h*1.12 && face.x+face.w/2 > w*.54)
    c.restore()
  }) satisfies Eb3Painter
]))

export const AI_DEPTH_PAINTERS: Record<string,Eb3Painter> = { ...CLASSIC_PAINTERS, ...AD_FX_PAINTERS }

export function paintAiDepthThumb(c: Ctx,id: string,w: number,h: number): boolean {
  if (AD_FX_IDS.has(id)) return paintAdThumb(c,id,w,h)
  const def = AI_DEPTH_EFFECTS.find((x) => 'fx-er1-s9-'+x.id === id)
  if (!def) return false
  c.save()
  background(c,w,h,1,AI_DEPTH_BLUE,1)
  renderEffect(def.id,{c,w,h,t:1,p:def.id === 'pulse' ? .54 : 1,v:{}})
  c.restore()
  return true
}
