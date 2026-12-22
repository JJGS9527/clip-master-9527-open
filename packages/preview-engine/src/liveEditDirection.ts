import { rectPx, type DeckAt } from './deckKit'
import type { Box } from './fxWgKit'
import { drawTopicGraphic } from './topicGraphic'
import { drawLiveDiagram, liveDiagramLayout } from './liveDiagram'
import { rgba } from './motionLib/kit'
import { numParam as num, strParam as str, type MotionValues } from './motionParams'
import { editorCaptionRange, isShortVideoPortrait } from './subtitleLayout'
import { liveEditGeometry, portraitHostSlots, readLiveCue, type LiveProfile } from './fxLiveEdit'

type Canvas = CanvasRenderingContext2D
type Draw = (b: Box, zoom: number) => void
type Palette = { paper: string; ink: string; accent: string }
const unit = (x: number): number => Math.min(1, Math.max(0, x))
const smooth = (x: number): number => { const p = unit(x); return p * p * (3 - 2 * p) }
const quart = (x: number): number => 1 - (1 - unit(x)) ** 4

function rectangle(g: Canvas, b: Box, color: string, radius = 0): void {
  g.fillStyle = color
  if (!radius) { g.fillRect(b.x, b.y, b.w, b.h); return }
  g.beginPath()
  g.roundRect(b.x, b.y, b.w, b.h, radius)
  g.fill()
}

function window(g: Canvas, b: Box, draw: () => void, radius = 0): void {
  g.save()
  g.beginPath()
  if (radius) g.roundRect(b.x, b.y, b.w, b.h, radius)
  else g.rect(b.x, b.y, b.w, b.h)
  g.clip()
  draw()
  g.restore()
}

function movingSeam(g: Canvas, W: number, H: number, tall: boolean, cut: number, slant: number, width: number): void {
  const a = cut - slant / 2
  const b = cut + slant / 2
  g.beginPath()
  if (tall) {
    g.moveTo(0, H * b); g.lineTo(W, H * a)
    g.lineTo(W, H * (a + width)); g.lineTo(0, H * (b + width))
  } else {
    g.moveTo(W * b, 0); g.lineTo(W * a, H)
    g.lineTo(W * (a + width), H); g.lineTo(W * (b + width), 0)
  }
  g.closePath()
}

function relay(g: Canvas, W: number, H: number, tall: boolean, phaseIn: number, phaseOut: number,
  slant: number, graphics: number, paint: () => void, pal: Palette): void {
  // The foreground continues past the frame on exit, carrying the same direction through the cut.
  const pad = slant / 2 + .10
  const origin = phaseIn < 1 ? 1 + pad - phaseIn * (1 + pad * 2) : -pad
  const limit = phaseOut > 0 ? 1 + pad - phaseOut * (1 + pad * 2) : 1 + pad
  g.save()
  movingSeam(g, W, H, tall, origin, slant, Math.max(.001, limit - origin))
  g.clip()
  paint()
  g.restore()
  const sweep = phaseIn < 1 ? phaseIn : phaseOut
  if (!graphics || sweep <= 0 || sweep >= 1) return
  const position = phaseIn < 1 ? origin : limit
  const blur = g.createLinearGradient(tall ? 0 : W * (position - .07), tall ? H * (position - .07) : 0,
    tall ? 0 : W * (position + .07), tall ? H * (position + .07) : 0)
  blur.addColorStop(0, rgba(pal.accent, 0))
  blur.addColorStop(.47, rgba(pal.accent, graphics * .91))
  blur.addColorStop(1, rgba(pal.paper, 0))
  movingSeam(g, W, H, tall, position - .054, slant, .107)
  g.fillStyle = blur
  g.fill()
}

function diagramSurface(g: Canvas, b: Box, profile: LiveProfile, pal: Palette, strength: number, time: number): void {
  rectangle(g, b, pal.paper)
  if (!strength) return
  const { x, y, w, h } = b
  if (profile === 'direct') {
    const gap = Math.min(w, h) * .085
    const drift = (time * gap * .28) % gap
    g.fillStyle = rgba(pal.ink, .14 * strength)
    for (let yy = y + gap; yy < y + h; yy += gap) {
      for (let xx = x + gap - drift; xx < x + w; xx += gap) {
        g.beginPath(); g.arc(xx, yy, Math.max(1, gap * .019), 0, Math.PI * 2); g.fill()
      }
    }
    const light = g.createRadialGradient(x + w * (.28 + .13 * Math.sin(time * 1.2)), y + h * .2, 0, x + w * .3, y + h * .2, w * .72)
    light.addColorStop(0, rgba(pal.accent, .13 * strength))
    light.addColorStop(1, rgba(pal.accent, 0))
    g.fillStyle = light
    g.fillRect(x, y, w, h)
  } else {
    const light = g.createLinearGradient(x + w * .04, y, x + w * .94, y + h)
    light.addColorStop(0, rgba('#FFFFFF', .46 * strength))
    light.addColorStop(1, rgba(pal.accent, (profile === 'focus' ? .12 : .24) * strength))
    g.fillStyle = light
    g.fillRect(x, y, w, h)
  }
}

// The top note must remain readable when a portrait frame is scaled down to
// phone width. Older layouts and the two other live themes keep their metrics.
export function liveHeadingMetrics(W: number, H: number, profile: LiveProfile, reading: boolean) {
  const m = Math.min(W, H)
  const enlarged = reading && profile === 'notes' && isShortVideoPortrait(W / H)
  const font = m * (profile === 'focus' ? .065 : profile === 'direct' ? .052 : enlarged ? .048 : .037)
  const h = m * (profile === 'focus' ? .112 : enlarged ? .106 : .089)
  return { font, h, y: H * (enlarged ? .105 : W < H ? .115 : .151) }
}

function headline(g: Canvas, W: number, H: number, text: string, profile: LiveProfile, pal: Palette,
  p: number, tall: boolean, travel: number, reading: boolean): void {
  if (!text || p <= .001) return
  const m = Math.min(W, H)
  const x = W * .058
  const { font, h, y } = liveHeadingMetrics(W, H, profile, reading)
  const max = W * (tall ? .87 : profile === 'focus' ? .47 : .41)
  g.save()
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  g.font = profile === 'focus' ? 'italic 760 ' + font + 'px Georgia, serif'
    : '780 ' + font + 'px "Noto Sans SC", sans-serif'
  const span = Math.min(max, g.measureText(text).width)
  const pad = m * .025
  g.globalAlpha *= Math.min(1, p * 3)
  // The native portrait label used to slide across a stationary, still
  // expanding plate. Move both together and reveal the ink only once the
  // plate spans every glyph. Reverse the same envelope on exit.
  const coupled = reading && profile !== 'focus'
  const textY = y + (1 - p) * m * .045 * travel
  const revealAt = .26
  const paperProgress = coupled ? p / revealAt : p
  const b = { x, y: (coupled ? textY : y) - h / 2, w: span + pad * 2, h }
  window(g, b, () => {
    if (profile === 'focus') {
      rectangle(g, b, pal.accent, m * .008)
      g.fillStyle = pal.paper
    } else {
      rectangle(g, { ...b, w: b.w * quart(paperProgress) }, pal.paper, m * .018)
      if (profile === 'notes') rectangle(g, { ...b, y: b.y + b.h * .76, h: b.h * .065, w: b.w * smooth(p * .85) }, rgba(pal.accent, .68), b.h * .02)
      g.fillStyle = pal.ink
    }
    if (coupled) g.globalAlpha *= smooth((p - revealAt) / .4)
    if (g.globalAlpha > 0) g.fillText(text, x + pad, textY, span)
  })
  g.restore()
}

// Full-frame focus cards have no presenter behind them. Use the original
// reveal over the available spoken beat, then allow a short reading hold.
// Leave custom timings, insets and non-directed projects untouched.
export function liveDiagramSeconds(profile: LiveProfile, reading: boolean, span: number, seconds: number) {
  // The editor's generic fallback and the style 27 preset use different defaults.
  const preset = seconds === 1.35 || seconds === 1.5
  if (!reading || profile !== 'focus' || !preset || !Number.isFinite(span)) return seconds
  return Math.min(3.2, Math.max(.45, span - Math.max(.46, Math.min(.6, span * .16))))
}

// 扇形图的文字在节点阶段结束，早于整条时间轴。把最后一个节点的
// 实际揭晓时间对齐讲解，给枝线和文字各自的缓动留出空间。
export function liveCueProgress(profile: LiveProfile, reading: boolean, span: number,
  seconds: number, age: number, fanCount = 0): number {
  const wire = liveDiagramSeconds(profile, reading, span, seconds)
  const x = unit(age / Math.max(.12, wire))
  if (!reading || profile !== 'focus' || (seconds !== 1.35 && seconds !== 1.5) ||
      !Number.isFinite(span) || fanCount < 2 || age >= wire) return smooth(x)
  const nodes = liveDiagramLayout({ x: 0, y: 0, w: 1, h: 1 }, 'fan', fanCount, true).nodes
  const last = nodes[nodes.length - 1]
  if (!last) return smooth(x)
  const end = Math.min(1, last.at + .03)
  const reveal = .93
  return x < reveal ? end * (x / reveal) : end + (1 - end) * ((x - reveal) / (1 - reveal))
}

export function paintDirectedLiveEdit(g: Canvas, W: number, H: number, t: number, duration: number, st: DeckAt,
  v: MotionValues, present: boolean, drawHost: Draw, drawMaterial: Draw, profile: LiveProfile): void {
  const pal = { paper: str(v, 'paper'), ink: str(v, 'ink'), accent: str(v, 'accent') }
  const aspect = W / H
  const tall = aspect < 1
  const dock = isShortVideoPortrait(aspect)
  const [captionTop, captionBottom] = editorCaptionRange(aspect)
  const full = { x: 0, y: 0, w: W, h: H }
  const cue = readLiveCue(st.beat?.arg, str(v, 'keyword', ''))
  const remaining = (Number.isFinite(st.next) ? st.next : duration) - t
  const morph = Math.max(.1, num(v, 'morphSec', .42))
  const reading=dock && v.nativeReading===true
  const continuous=reading && present && st.prev?.state===st.to && (st.to==='mat'||st.to==='pair')
  const entered = st.beat?.t === 0 || continuous ? 1 : smooth(st.age / morph)
  const exiting = smooth(1 - remaining / morph)
  const visible = Math.min(entered, 1 - exiting)
  const graphics = num(v, 'graphicMotion', .76)
  const travel = num(v, 'frameTravel', 1)
  const zoom = num(v, 'hostPush', .043)
  const push = num(v, 'materialPush', .14)
  const visual = cue.demo || cue.graphic
  const shift = profile === 'notes' && (visual || present) ? visible : 0
  const emphasis = cue.label ? Math.sin(Math.PI * visible * .5) : 0
  // Travel has a tight acceleration at a spoken emphasis, with a longer settle during the hold.
  const hit = st.beat?.t === 0 ? 0 : quart(st.age / (morph * .95))
  const scale = 1 + zoom * (.18 + .98 * emphasis * hit) + zoom * shift * .38
  const extra = zoom * travel * (profile === 'notes' ? shift * 1.8 : (cue.label ? emphasis * .55 : 0))
  const side = profile === 'notes' && visual ? -.43 : .35
  const dx = side * W * extra
  const dy = (tall && profile === 'notes' ? -.28 : .13) * H * extra
  const host = { x: -W * extra / 2 + dx, y: -H * extra / 2 + dy, w: W * (1 + extra), h: H * (1 + extra) }
  const state = st.to
  const share = num(v, 'splitShare', .54)
  const size = num(v, 'insertSize', .37)
  const geo = liveEditGeometry(state, aspect, share, size, profile,reading)
  const materialZoom = 1 + push * (profile === 'focus' ? .16 + .84 * smooth(st.age / 2.1) : .20 + .8 * smooth(st.age / 3.0))
  const m = Math.min(W, H)
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  const paired=reading && state==='pair' && present && !!geo.mat
  if(paired&&geo.mat && visible>.001){
    const area=rectPx(geo.mat,W,H)
    const primary=rectPx(geo.host,W,H)
    const note=rectPx(geo.column,W,H)
    const rose=profile==='notes'
    rectangle(g,full,pal.paper)
    const pane=rose?{...area,x:area.x-(area.x+area.w)*(1-visible)}:
      {...area,y:area.y-area.h*(1-visible)}
    window(g,pane,()=>drawMaterial(pane,materialZoom),rose?m*.022:0)
    const slots=portraitHostSlots(W,H,primary,visible)
    if(slots.upper>.001){
      g.save();g.globalAlpha*=slots.upper
      window(g,slots.large,()=>drawHost(slots.large,scale),m*.026*visible)
      g.restore()
    }
    if(slots.lower>.001){
      g.save();g.globalAlpha*=slots.lower
      window(g,slots.inset,()=>drawHost(slots.inset,1+(scale-1)*.22),m*.026)
      g.restore()
    }
    if(cue.label){
      g.save()
      g.globalAlpha*=smooth((visible-.48)/.52)
      g.font='740 '+m*(rose?.057:.061)+'px "Noto Sans SC",sans-serif'
      g.fillStyle=pal.ink
      g.textBaseline='middle';g.textAlign='center'
      g.fillText(cue.label,note.x+note.w*.50,note.y+note.h*.50,note.w*.96)
      g.restore()
    }
  } else if (state === 'pair' && present && geo.mat && visible > .001) {
    const slot = rectPx(geo.mat, W, H)
    const primary = rectPx(geo.host, W, H)
    const split = { x: 0, y: 0, w: W + (primary.w - W) * visible, h: H + (primary.h - H) * visible }
    const gap = m * .029 * visible
    g.fillStyle = pal.paper
    g.fillRect(0, 0, W, H)
    drawHost(split, scale)
    const pane = tall
      ? { ...slot, y: H - (H - slot.y) * visible + gap * .28, h: Math.max(0, (H - slot.y) * visible - gap) }
      : { ...slot, x: split.w + gap, w: Math.max(0, W - split.w - gap) }
    if (pane.w > 1 && pane.h > 1) {
      const frame = { ...pane, x: pane.x - gap * .48, y: pane.y + gap * .58, w: pane.w + gap * .06, h: pane.h - gap * 1.15 }
      window(g, frame, () => drawMaterial({ ...pane, w: Math.max(pane.w, slot.w), h: Math.max(pane.h, slot.h) }, materialZoom), gap * .45)
    }
  } else {
    drawHost(host, scale)
    if (state === 'mat' && present && visible > .001 && geo.mat) {
      if (profile === 'focus') {
        relay(g, W, H, tall, entered, exiting, num(v, 'sweepSlant', .18), graphics,
          () => drawMaterial(full, materialZoom), pal)
      } else {
        const slot = profile === 'notes' && tall && !dock
          ? { x: W * .055, y: H * .37, w: W * size, h: H * .37 }
          : rectPx(geo.mat, W, H)
        const slide = (1 - visible) * travel
        const rose = profile === 'notes'
        const pane = rose
          ? { ...slot, x: dock ? slot.x : slot.x - slot.w * .58 * slide, y: dock ? slot.y + slot.h * .35 * slide : slot.y }
          : { ...slot, x: slot.x + slot.w * .6 * slide, y: slot.y + slot.h * .10 * slide }
        g.save()
        g.globalAlpha *= visible
        const edge = m * (rose ? .014 : .011)
        rectangle(g, { x: pane.x - edge, y: pane.y - edge, w: pane.w + 2 * edge, h: pane.h + 2 * edge }, pal.paper, 2 * edge)
        window(g, pane, () => drawMaterial(pane, materialZoom), edge)
        g.restore()
      }
    }
  }
  if (visual && visible > .001) {
    const render = (b: Box): void => {
      const progress = liveCueProgress(profile, reading, st.age + remaining, num(v, 'wireSec', 1.35),
        st.age, cue.demo === 'fan' && !cue.graphic ? cue.points.length : 0)
      const look={...pal,scale:num(v,'diagramScale',1),weight:num(v,'wireWeight',1),node:num(v,'wireNode',1),trail:num(v,'wireTrail',.62)}
      if(cue.graphic) drawTopicGraphic(g,b,cue.label,cue.graphic,progress,{...look,treatment:profile==='focus'?'paper':'plain'})
      else if(cue.demo) drawLiveDiagram(g,b,cue.demo,cue.label,cue.points,progress,{...look,treatment:profile,titleIn:visible,decoration:graphics})
    }
    if (profile === 'notes') {
      const start = captionBottom + .021
      const b = dock ? { x: W * .065, y: H * start, w: W * .87, h: H * (.969 - start) }
        : tall ? { x: W * .588, y: H * .308, w: W * .38, h: H * .485 }
        : { x: W * .656, y: H * .154, w: W * .309, h: H * .595 }
      const slide = (1 - visible) * travel
      const pane = { ...b, x: dock ? b.x : b.x + W * .095 * slide, y: dock ? b.y + H * .043 * slide : b.y }
      g.save()
      g.globalAlpha *= visible
      const opacity = num(v, 'noteOpacity', .75)
      const r = m * .018
      window(g, pane, () => {
        g.save()
        g.globalAlpha *= opacity
        diagramSurface(g, pane, profile, pal, graphics, st.age)
        g.restore()
        render(pane)
      }, r)
      g.restore()
    } else {
      const b = tall
        ? { x: W * .08, y: H * .106, w: W * .84, h: H * (captionTop - .137) }
        : { x: W * .105, y: H * .11, w: W * .79, h: H * .713 }
      const scene = (): void => { diagramSurface(g, full, profile, pal, graphics, st.age); render(b) }
      if (profile === 'focus') relay(g, W, H, tall, entered, exiting, num(v, 'sweepSlant', .18), graphics, scene, pal)
      else {
        const spill = travel * (1 - entered) * m * .13
        const band = tall ? { ...full, y: H * exiting, h: H * visible } : { ...full, x: W * exiting, w: W * visible }
        window(g, band, () => {
          diagramSurface(g, full, profile, pal, graphics, st.age)
          render({ ...b, x: b.x - spill, y: b.y + (tall ? spill * .65 : 0) })
        })
      }
    }
  } else if (cue.label && !paired && !(reading&&cue.retainFrame&&profile==='focus')) headline(g, W, H, cue.label, profile, pal, visible, tall, travel, reading)
  if(reading){ g.restore();return } // The native live caption already owns a contrast plate.
  const y = (captionTop + captionBottom) / 2
  g.translate(W * .50, H * y)
  g.scale(W * .50, H * .060)
  const dark = g.createRadialGradient(0, 0, 0, 0, 0, 1)
  const shade = profile === 'focus' ? .75 : .61
  dark.addColorStop(0, rgba('#0C0A10', shade))
  dark.addColorStop(.48, rgba('#0C0A10', shade * .84))
  dark.addColorStop(1, rgba('#0C0A10', 0))
  g.fillStyle = dark
  g.fillRect(-1, -1, 2, 2)
  g.restore()
}
