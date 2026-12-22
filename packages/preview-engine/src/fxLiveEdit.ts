import { depthEntryOf, parseTopicGraphic, type DepthEntry, type TopicGraphic } from '@kb/project-schema'
import { drawTopicGraphic } from './topicGraphic'
import { C, R, Sel, T, sec, type Box } from './fxWgKit'
import { rectPx, type DeckAt, type DeckState, type Rect } from './deckKit'
import { numParam as num, strParam as str, type MotionValues } from './motionParams'
import { P, motion, rgba } from './motionLib/kit'
import { drawLiveDiagram, LIVE_DIAGRAMS, type LiveDiagram } from './liveDiagram'
import { editorCaptionRange, isShortVideoPortrait } from './subtitleLayout'

type Canvas = CanvasRenderingContext2D
type Diagram = LiveDiagram
export type LiveProfile = 'direct' | 'focus' | 'notes'
export const LIVE_VIEWS = ['small', 'overlay', 'full'] as const
export const LIVE_ENTRIES = ['up', 'left', 'right'] as const
type Cue = { label: string; summary?: string; retainFrame?:boolean; demo?: Diagram; graphic?: TopicGraphic; points: string[]; view?: typeof LIVE_VIEWS[number]; enter?: typeof LIVE_ENTRIES[number]; entry?: DepthEntry }

const font = '"Noto Sans SC", sans-serif'
const unit = (x: number): number => Math.min(1, Math.max(0, x))
const ease = (x: number): number => { const t = unit(x); return t * t * (3 - 2 * t) }
const colors = { paper: '#162326', ink: '#F6F0DF', accent: '#E2B578' }

export const liveEditParams = (profile: LiveProfile) => [
  T('beats', '镜头编排', ''),
  Sel('direction', '剪辑版本', 'look', 'classic', [['classic', '初版'], ['rework', '新版']]),
  { ...R('frameTravel', '跟拍与叠景位移', 'anim', 0, 1.6, .05, 1), when: [{ key: 'direction', is: ['rework'] }] },
  { ...R('materialPush', '素材推进幅度', 'anim', 0, .32, .01, .14), when: [{ key: 'direction', is: ['rework'] }] },
  { ...R('graphicMotion', '图解与接镜装饰强度', 'look', 0, 1, .05, .76), when: [{ key: 'direction', is: ['rework'] }] },
  sec(R('morphSec', '镜头交接时长', 'anim', .16, 1.25, .01, profile === 'focus' ? .34 : profile === 'notes' ? .58 : .46)),
  R('splitShare', '分屏人物占比（原声竖屏调整下方小窗）', 'look', .43, .67, .01, .54),
  // Focus uses only full-frame materials or a split, never an overlay.
  ...(profile === 'focus' ? [] : [R('insertSize', '叠加素材宽度', 'look', .22, .46, .01, .37)]),
  R('hostPush', '口播镜头缓推幅度', 'anim', 0, .18, .005, .043),
  ...(profile === 'focus' ? [R('sweepSlant', '接镜斜切幅度', 'anim', 0, .38, .01, .18)] : []),
  ...(profile === 'notes' ? [R('noteOpacity', '批注背景深浅', 'look', 0, 1, .01, .75)] : []),
  R('wireWeight', '图解连线粗细', 'look', .55, 2.2, .05, 1),
  R('wireNode', '图解节点大小', 'look', .55, 1.9, .05, 1),
  R('wireTrail', '未画路径可见度', 'look', 0, 1, .05, .62),
  sec(R('wireSec', '图解连线展开时长', 'anim', .45, 3.2, .05, 1.35)),
  R('diagramScale', '图解和标签大小', 'look', .68, 1.20, .01, 1),
  C('paper', '图解幕底色', colors.paper),
  C('ink', '图解和关键词墨色', colors.ink),
  C('accent', '图解连线和活动节点', colors.accent),
  T('keyword', '默认关键词（空 = 不显示）', ''),
  Sel('matFit', '素材取景', 'look', 'cover', [['cover', '铺满'], ['contain', '完整显示']])
]

export function readLiveCue(arg: string | undefined, defaultLabel = ''): Cue {
  try {
    const cue = JSON.parse(decodeURIComponent(arg ?? ''))
    const demo = LIVE_DIAGRAMS.find(t => t === cue.demo)
    const view = LIVE_VIEWS.find(x => x === cue.view)
    const enter = LIVE_ENTRIES.find(x => x === cue.enter)
    const entry = depthEntryOf(cue.entry)
    const graphic = cue.graphic === undefined ? undefined : parseTopicGraphic(cue.graphic).graphic
    return { label: typeof cue.label === 'string' ? cue.label : defaultLabel, demo,
      points: Array.isArray(cue.points) ? cue.points.filter((s: unknown): s is string => typeof s === 'string').slice(0, 5) : [],
      ...(typeof cue.summary==='string'?{summary:cue.summary.slice(0,12)}:{}),...(cue.retainFrame===true?{retainFrame:true}:{}), ...(graphic ? { graphic } : {}), ...(view ? { view } : {}), ...(enter ? { enter } : {}), ...(entry ? { entry } : {}) }
  } catch {
    return { label: defaultLabel, points: [] }
  }
}

// A near-full portrait has too little spare image above the face to aim for
// the inset's 43% centre. Keep the requested eye line inside the actual
// source crop while zoom changes. A small speaker window keeps its own pose.
export function liveHostFaceAt(fy: number, srcAspect: number, dstAspect: number, zoom: number, heightRatio: number) {
  const target = .43
  const scale = Math.max(1, dstAspect / Math.max(.001, srcAspect)) * Math.max(1, zoom)
  const reachable = Math.min(fy * scale, Math.max(1 - (1 - fy) * scale, target))
  const stage = unit((heightRatio - .46) / .36)
  return target + (reachable - target) * stage * stage * (3 - 2 * stage)
}

// A full host travelling vertically through a fixed subtitle crosses it
// eyes-first. Complete the scale change within each slot, and transfer
// coverage at the cut. Both directions use the same progress and crop.
export function portraitHostSlots(W:number,H:number,small:Box,progress:number){
  const p=unit(progress)
  const upper=1-ease(p/.56)
  const lower=ease((p-.44)/.56)
  const settle=1-.085*(1-lower)
  return {
    upper, lower,
    large:{x:W*.042*p,y:0,w:W*(1-.084*p),h:H*(1-.084*p)},
    inset:{x:small.x+small.w*(1-settle)*.5,y:small.y+small.h*(1-settle),w:small.w*settle,h:small.h*settle}
  }
}

export function liveEditGeometry(state: DeckState, aspect: number, share = .54, size = .37, profile: LiveProfile = 'direct', nativeReading=false) {
  const short = isShortVideoPortrait(aspect)
  const portrait = aspect < 1
  const [top, bottom] = editorCaptionRange(aspect)
  const subBand: Rect = [0, top, 1, bottom]
  const host: Rect = [0, 0, 1, 1]
  const column: Rect = portrait ? [.11, .11, .89, .20] : [.075, .10, .65, .22]
  if(short && nativeReading && state==='pair'){
    const notes=profile==='notes'
    const area:Rect=notes?[.067,.067,.933,top-.026]:[0,0,1,top-.009]
    // Only move the shared inner edge. The caption, outer margin and speaker
    // side are fixed for the whole shot, including 9:19. At .54 keep the
    // original rectangles exactly, even when replaying a saved project.
    const delta=(Math.min(.67,Math.max(.43,share))-.54)*.40
    const speaker:Rect=notes?[.573-delta,bottom+.03,.935,.936]:[.052,bottom+.027,.443+delta,.945]
    const info:Rect=notes?[.062,bottom+.04,.536-delta,.932]:[.478+delta,bottom+.037,.944,.932]
    return {host:speaker,mat:area,column:info,subBand,chrome:[]}
  }
  if (state === 'pair') {
    const primary: Rect = portrait ? [0, 0, 1, short ? top : share] : [0, 0, share, 1]
    const mat: Rect = portrait ? [0, short ? bottom : share, 1, 1] : [share, 0, 1, 1]
    return { host: primary, mat, column, subBand, chrome: [] }
  }
  if (state === 'mat' && profile === 'focus') return { host, mat: host, column, subBand, chrome: [] }
  if (state === 'mat' && profile === 'notes') {
    const mat: Rect = portrait ? [.08,.72,.08+size,.95] : [.04,.32,.04+size,.77]
    return { host, mat, column, subBand, chrome: [] }
  }
  if (state === 'mat') {
    const mat: Rect = short ? [.92 - size, .72, .92, .94] : portrait ? [.92 - size, .54, .92, .76] : [.957 - size, .14, .957, .70]
    return { host, mat, column, subBand, chrome: [] }
  }
  return { host, column, subBand, chrome: [] }
}

function label(g: Canvas, text: string, x: number, y: number, span: number, height: number, ink: string, weight = 740): void {
  if (!text) return
  g.fillStyle = ink
  g.font = weight + ' ' + height + 'px ' + font
  g.textBaseline = 'middle'
  g.fillText(text, x, y, span)
}

const materialState = (s: DeckState): boolean => s === 'pair' || s === 'mat'
type Draw = (b: Box, z: number) => void

export function paintLiveEdit(g: Canvas, W: number, H: number, t: number, duration: number, st: DeckAt, v: MotionValues,
  present: boolean, drawHost: Draw, drawMaterial: Draw, profile: LiveProfile = 'direct'): void {
  const morph = Math.max(.10, num(v, 'morphSec', profile === 'focus' ? .34 : profile === 'notes' ? .58 : .46))
  const current = readLiveCue(st.beat?.arg, str(v, 'keyword', ''))
  const hold = Number.isFinite(st.next) ? st.next - t : duration - t
  const into = st.beat?.t === 0 ? 1 : ease(st.age / morph)
  const leave = ease(hold / morph)
  const newMat = present && materialState(st.to)
  const mode = st.to
  const amt = newMat ? Math.min(into, leave) : 0
  const theme = profile === 'focus' ? {paper:'#202124',ink:'#FAF4E5',accent:'#DE9D81'} : profile === 'notes' ? {paper:'#202924',ink:'#F3EEE2',accent:'#D1B889'} : colors
  const paper = str(v, 'paper', theme.paper)
  const ink = str(v, 'ink', theme.ink)
  const accent = str(v, 'accent', theme.accent)
  const ratio = W / H
  const short = isShortVideoPortrait(ratio)
  const share = num(v, 'splitShare', .54)
  const size = num(v, 'insertSize', .37)
  const geo = liveEditGeometry(mode, ratio, share, size, profile)
  const tilt = 1 + num(v,'hostPush',.043) * (.55 + .44 * Math.sin(t * .86 - .62))
  const full = { x: 0, y: 0, w: W, h: H }
  const slot = geo.mat && rectPx(geo.mat, W, H)
  g.save()
  g.setTransform(1,0,0,1,0,0)
  g.globalAlpha = 1
  g.fillStyle = paper
  g.fillRect(0,0,W,H)
  if (mode === 'pair' && amt > .001 && slot) {
    const primary = rectPx(geo.host,W,H)
    const moving = { ...primary, w: W + (primary.w-W)*amt, h: H+(primary.h-H)*amt }
    drawHost(moving, tilt)
    const b = ratio < 1 ? { ...slot, y:H-slot.h*amt, h:slot.h*amt } : { ...slot, x:W-slot.w*amt, w:slot.w*amt }
    g.save()
    g.beginPath()
    g.rect(b.x,b.y,b.w,b.h)
    g.clip()
    drawMaterial({ ...slot, x:b.x, y:b.y }, 1.02)
    g.restore()
  } else {
    drawHost(full, tilt)
    if (profile === 'focus' && mode === 'mat' && amt > .001) {
      const slant=num(v,'sweepSlant',.18)
      const edge=1-amt*(1+slant)
      g.save()
      g.beginPath()
      if (ratio < 1) {
        g.moveTo(0,H*(edge+slant)); g.lineTo(W,H*edge); g.lineTo(W,H); g.lineTo(0,H)
      } else {
        g.moveTo(W*(edge+slant),0); g.lineTo(W*edge,H); g.lineTo(W,H); g.lineTo(W,0)
      }
      g.closePath()
      g.clip()
      drawMaterial(full,1.02 + .07 * ease(st.age/3))
      g.restore()
    } else if (mode === 'mat' && amt > .001 && slot) {
      const b = { ...slot, x: profile === 'notes' ? slot.x-(slot.x+slot.w)*(1-amt) : slot.x+(W-slot.x)*(1-amt) }
      g.save()
      g.beginPath()
      g.roundRect(b.x,b.y,b.w,b.h,Math.min(W,H)*.012)
      g.clip()
      g.globalAlpha = amt
      drawMaterial(b, 1 + .025 * ease(st.age/3))
      g.restore()
    }
  }
  const diagram = current.demo
  if (diagram || current.graphic) {
    const p = Math.min(into, leave)
    g.save()
    const box = profile === 'notes'
      ? (short ? { x:W*.06,y:H*.715,w:W*.88,h:H*.233 } : { x:W*.64,y:H*.15,w:W*.32,h:H*.60 })
      : (short ? { x:W*.07,y:H*.11,w:W*.86,h:H*.45 } : { x:W*.13,y:H*.13,w:W*.74,h:H*.66 })
    if (profile === 'notes') {
      g.globalAlpha *= p
      const fog=g.createLinearGradient(box.x, 0, box.x+box.w, 0)
      const opacity=num(v,'noteOpacity',.75)
      fog.addColorStop(0,rgba(paper,0))
      fog.addColorStop(.26,rgba(paper,opacity))
      fog.addColorStop(1,rgba(paper,opacity))
      g.fillStyle=fog
      g.fillRect(box.x-box.w*.13,box.y-box.h*.06,box.w*1.19,box.h*1.15)
    } else {
      g.beginPath()
      if(profile === 'focus') g.rect(0,H*(1-p),W,H*p)
      else g.rect(0,0,W*p,H)
      g.clip()
      const light=g.createRadialGradient(W*.65,H*.25,0,W*.65,H*.25,Math.max(W,H)*.66)
      light.addColorStop(0,rgba(ink,.085))
      light.addColorStop(1,rgba(ink,0))
      g.fillStyle=paper
      g.fillRect(0,0,W,H)
      g.fillStyle=light
      g.fillRect(0,0,W,H)
    }
    const progress=ease(st.age / Math.max(.12,num(v,'wireSec',1.35)))
    const look={ink,accent,scale:num(v,'diagramScale',1),weight:num(v,'wireWeight',1),node:num(v,'wireNode',1),trail:num(v,'wireTrail',.62)}
    if(current.graphic) drawTopicGraphic(g,box,current.label,current.graphic,progress,look)
    else if(diagram) drawLiveDiagram(g,box,diagram,current.label,current.points,progress,look)
    g.restore()
  } else if (current.label) {
    g.save()
    const r = rectPx(geo.column,W,H)
    g.globalAlpha = Math.min(into,leave)
    const top = r.y + r.h*.48
    g.fillStyle = 'rgba(20,27,27,.65)'
    const backdrop = g.createLinearGradient(r.x-12,0,r.x+r.w,0)
    backdrop.addColorStop(0,'rgba(20,27,27,.68)')
    backdrop.addColorStop(1,'rgba(20,27,27,0)')
    g.fillStyle = backdrop
    g.fillRect(r.x-W*.024,top-r.h*.48,r.w,r.h*.96)
    g.fillStyle = accent
    g.fillRect(r.x,top-r.h*.27,W*.004,r.h*.54)
    label(g,current.label,r.x+W*.016,top,r.w*.77,Math.min(W,H)*.043,ink)
    g.restore()
  }
  const center = short ? .632 : .875
  const fade = g.createLinearGradient(0,H*(center-.065),0,H*(center+.075))
  fade.addColorStop(0,'rgba(15,22,23,0)')
  fade.addColorStop(.5,'rgba(15,22,23,.62)')
  fade.addColorStop(1,'rgba(15,22,23,0)')
  g.fillStyle = fade
  g.fillRect(0,H*(center-.065),W,H*.14)
  g.restore()
}

export const LIVE_EDIT_MOTIONS = LIVE_DIAGRAMS.map((kind) => motion({
  id: 'eb1-live-' + kind,
  name: { flow:'实讲切场 · 顺序流程', compare:'实讲切场 · 答案分流', loop:'实讲切场 · 反馈回路', ladder:'实讲切场 · 阶梯推演', fan:'实讲切场 · 多路归纳' }[kind],
  cat: 'eb1', sec: 4, build: .34, note: '跟随原话组织图解。标题和各节点可修改，连线按实际路径长度推进。', params: [
    P.text('title','标题',''),
    P.text('first','第一个节点',''), P.text('second','第二个节点',''), P.text('third','第三个节点',''),
    P.text('fourth','第四个节点',''), P.text('fifth','第五个节点',''),
    P.color('ink','文字颜色',colors.ink), P.color('accent','节点和连线',colors.accent),
    P.num('diagramScale','图解和标签大小',1,.68,1.20,.01,'倍'),
    P.num('wireWeight','连线粗细',1,.55,2.2,.05,'倍'),
    P.num('wireNode','节点大小',1,.55,1.9,.05,'倍'),
    P.num('wireTrail','未画路径可见度',.62,0,1,.05),
    P.num('reveal','展开时长',1.3,.3,3,.05,'秒','anim')
  ],
  draw(m) {
    const labels = ['first','second','third','fourth','fifth'].map(key=>m.s(key)).filter(Boolean)
    drawLiveDiagram(m.c,{ x:m.w*.1,y:m.h*.10,w:m.w*.8,h:m.h*.68 },kind,m.s('title'),labels,ease(m.t / m.n('reveal')), {
      ink:m.s('ink'),accent:m.s('accent'),scale:m.n('diagramScale'),weight:m.n('wireWeight'),node:m.n('wireNode'),trail:m.n('wireTrail')
    })
  }
}))

