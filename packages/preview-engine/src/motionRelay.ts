import { clamp, type Box, type Ctx } from './fxWgKit'
import { rectPx, type Rect } from './deckKit'
import { roundPath, roundedFill, roundedPage, roundedStroke } from './deckRoundings'
import { mixColor, rgba } from './motionLib/kit'
import { numParam as num, strParam as str, type MotionValues } from './motionParams'
import { editorCaptionRange, isShortVideoPortrait } from './subtitleLayout'

export type RelayLayout = {
  card: Rect
  host: Rect
  material: Rect | null
  detail: Rect | null
  divider: Rect | null
  keyword: Rect
  point: Rect
  subtitles: Rect
}

export type MotionRelayCue = {
  /** 当前镜头的编排参数。与相邻配图直切时，保留两个镜头的开口。 */
  arg?: string
  previousMaterial?: boolean
  nextMaterial?: boolean
  /** 实拍结束后紧接的短口播可承接上一镜的说明。 */
  carryArg?: string
}

/** 真人和素材从共同卡片里分出面积，字幕及文字空间随画幅固定。 */
export function motionRelayGeometry(
  aspect: number, focus: number, materialShare = 0.61, towardStart = true, edge = 0.032, nativeReading = false
): RelayLayout {
  const tall = aspect < 1
  const social = isShortVideoPortrait(aspect)
  const [subTop, subBottom] = editorCaptionRange(aspect)
  const card: Rect = tall ? [0.053, 0.031, 0.947, 0.982] : [0.04, 0.035, 0.96, 0.976]
  const insetX = tall ? 0.013 : 0.008
  const insetY = tall ? 0.007 : 0.011
  const room: Rect = [card[0] + insetX, .102 + insetY, card[2] - insetX, subTop - .019]
  const lower: Rect = [room[0], subBottom + .017, room[2], card[3] - .009]
  // 竖屏短视频：字幕在离底部约 1/3 处。真人和素材都在字幕上面那块里交接（不竖跨字幕带，人不会被字幕带横切），
  // 关键词签在顶上，重点句签放到字幕下面那格（放大成一张签），底部不留空纸。
  const answer: RelayLayout = {
    card, host: room, material: null, detail: null, divider: null,
    keyword: social ? [room[0], .048, room[2], .092] : [room[0], .048, 0.452, .092],
    point: social ? [lower[0] + .02, lower[1] + .012, lower[2] - .02, Math.min(lower[3] - .02, lower[1] + .16)] : [0.471, .048, room[2], .092],
    subtitles: [room[0], subTop, room[2], subBottom]
  }
  const f = clamp(focus, 0, 1)
  if (nativeReading && social) {
    // Keep both lenses clear of the reading band. At half travel only
    // the insert mask moves. The fixed lower lens never drifts or crops.
    answer.point=[lower[0],lower[1]+.018,lower[2],lower[3]-.028]
    if (f > 0) {
      const wid=clamp(materialShare*.62,.34,.405)
      answer.host=towardStart ? [room[2]-wid,lower[1]+.018,room[2],lower[3]-.028]
        : [room[0],lower[1]+.018,room[0]+wid,lower[3]-.028]
      if (towardStart) answer.point[2]=answer.host[0]-.027
      else answer.point[0]=answer.host[2]+.027
      const cover=(room[3]-room[1])*f
      answer.material=towardStart?[room[0],room[3]-cover,room[2],room[3]]:[room[0],room[1],room[2],room[1]+cover]
      const boundary=towardStart?answer.material[1]:answer.material[3]
      const rim=clamp(edge,.006,.065)*.17*Math.sin(f*Math.PI)
      if(rim>.0001) answer.divider=[room[0],boundary-rim,room[2],boundary+rim]
    }
    return answer
  }
  if (f === 0) return answer

  const axis = tall ? 1 : 0
  const start = room[axis] as number
  const end = room[axis + 2] as number
  const span = end - start
  const share = clamp(materialShare, 0.38, 0.70) * f * span
  const gap = (0.002 + clamp(edge, 0, 0.075) * 0.44) * f * span
  const windowOnAxis = (a: number, b: number): Rect =>
    tall ? [room[0], a, room[2], b] : [a, room[1], b, room[3]]

  const cut = towardStart ? end - share : start + share
  answer.host = towardStart ? windowOnAxis(start, cut - gap) : windowOnAxis(cut + gap, end)
  answer.material = towardStart ? windowOnAxis(cut, end) : windowOnAxis(start, cut)
  answer.divider = towardStart ? windowOnAxis(cut - gap, cut) : windowOnAxis(cut, cut + gap)
  return answer
}

/** 先由取景提前带动，窗口随后接力接管。进站、停留、退站的位移在边界均有零速度。 */
export function motionRelayTiming(
  t: number, age: number, remaining: number, travel: number, duration: number, cue: MotionRelayCue = {}
): { focus: number; speed: number; camera: number } {
  const fromStart = Math.max(0, age)
  const toEnd = Math.max(0, Number.isFinite(remaining) ? remaining : duration - t)
  const leg = Math.min(travel, Math.max(1 / 120, (fromStart + toEnd) * 0.46))
  const enter = cue.previousMaterial ? 1 : clamp(fromStart / leg, 0, 1)
  const exit = cue.nextMaterial ? 1 : clamp(toEnd / leg, 0, 1)
  const p = Math.min(enter, exit)
  const stopped = 1 - p
  const ease = (x: number): number => x * x * x * (10 + x * (-15 + 6 * x))
  const lane = clamp((p - 0.12) / 0.88, 0, 1)
  const speed = 16 * p * p * stopped * stopped * (enter <= exit ? 1 : -1)
  return { focus: ease(lane), speed, camera: ease(p) }
}

function shiftedCamera(box: Box, x: number, y: number): Box {
  // 同比例扩展以覆盖裁切区，避免平移时露出黑缝或改变真人的取景比例。
  const margin = Math.max(Math.abs(x), Math.abs(y))
  return {
    x: box.x + (x - margin) * box.w,
    y: box.y + (y - margin) * box.h,
    w: box.w * (1 + margin * 2),
    h: box.h * (1 + margin * 2)
  }
}

function outlinedRelayCard(g: Ctx, card: Box, radius: number, short: number, paper: string, ink: string): void {
  g.fillStyle = mixColor(paper, ink, 0.10)
  g.shadowColor = rgba('#101313', 0.66)
  g.shadowBlur = short * 0.032
  g.shadowOffsetY = short * 0.011
  roundedFill(g, card, radius)
  g.shadowColor = 'transparent'
  g.shadowBlur = 0
  g.shadowOffsetY = 0
  g.strokeStyle = rgba(ink, 0.32)
  g.lineWidth = Math.max(0.55, short * 0.0014)
  roundedStroke(g, card, radius)
}

function paintRelayDivider(g: Ctx, gutter: Box, tall: boolean, short: number, ink: string, focus: number, speed: number): void {
  const gap = tall ? gutter.h : gutter.w
  const exposure = Math.abs(speed)
  if (gap < 0.8 || exposure <= 0.012) return
  // 光点沿接缝滑动，窗口停稳时收回。
  const span = tall ? gutter.w : gutter.h
  const length = span * (0.1 + 0.22 * exposure) * focus
  const center = span * (0.21 + 0.58 * (speed > 0 ? focus : 1 - focus))
  const line = Math.max(0.35, Math.min(gap * 0.46, short * 0.004))
  const highlight = tall
    ? { x: gutter.x + center - length / 2, y: gutter.y + (gap - line) / 2, w: length, h: line }
    : { x: gutter.x + (gap - line) / 2, y: gutter.y + center - length / 2, w: line, h: length }
  g.fillStyle = rgba(ink, exposure * 0.55)
  roundedFill(g, highlight, line * 0.5)
}

function relayLabels(arg: string): { keyword?: string; keypoint?: string } {
  if (!arg) return {}
  try {
    const label: unknown = JSON.parse(decodeURIComponent(arg))
    if (!label || typeof label !== 'object') return {}
    const { keyword, keypoint } = label as Record<string, unknown>
    return {
      ...(typeof keyword === 'string' ? { keyword: keyword.trim().slice(0, 80) } : {}),
      ...(typeof keypoint === 'string' ? { keypoint: keypoint.trim().slice(0, 100) } : {})
    }
  } catch {
    return {}
  }
}

/** 原声穿镜的短回切会插入一个不带参数的 talk。只接续紧邻的说明，
 * 不为手编留白或有新主题的口播补上一段文字。只有一个短词时让它占下方重点位。 */
export function motionRelayLabels(cue: MotionRelayCue, reading: boolean, span: number): { keyword?: string; keypoint?: string } {
  const current = relayLabels(cue.arg ?? '')
  if (!reading) return current
  const carry = !cue.arg && cue.previousMaterial && span > 0 && span <= 5.5
  const labels = carry ? relayLabels(cue.carryArg ?? '') : current
  if (labels.keyword && (!labels.keypoint || labels.keyword === labels.keypoint)) return { keypoint: labels.keyword }
  return labels
}

function paintRelayText(
  g: Ctx, box: Box, short: number, text: string, alpha: number, ink: string, paper: string, keyword: boolean, reading = false
): void {
  if (!text || alpha < 0.005) return
  const pad = short * 0.015
  const radius = Math.min(box.h * 0.32, short * 0.013)
  g.save()
  roundPath(g, box, radius)
  g.clip()
  const travel = (1 - alpha) * box.h * 0.22
  g.translate(0, travel)
  g.globalAlpha = alpha
  const size = Math.min(box.h * 0.53, short * (reading ? keyword ? .049 : .064 : .028))
  g.font = `${keyword ? 690 : 520} ${size}px "Microsoft YaHei", sans-serif`
  if (reading && !keyword) {
    g.textAlign='center'
    g.textBaseline='middle'
    g.fillStyle=rgba(ink,.09)
    roundedFill(g,box,radius)
    g.fillStyle=ink
    const chars=Array.from(text)
    const rows=Math.max(1,Math.min(4,Math.ceil(g.measureText(text).width/(box.w-pad*3))))
    const span=Math.ceil(chars.length/rows)
    for(let i=0;i<rows;i++){
      const y=box.y+box.h*.5+(i-(rows-1)*.5)*Math.min(size*1.38,box.h/(rows+.45))
      g.fillText(chars.slice(span*i,span*(i+1)).join(''),box.x+box.w*.5,y,box.w-pad*3)
    }
    g.restore()
    return
  }
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  const used = Math.min(box.w, g.measureText(text).width + pad * 2)
  g.fillStyle = rgba(ink, keyword ? 0.94 : 0.12)
  roundedFill(g, { ...box, w: used }, radius)
  g.fillStyle = keyword ? paper : ink
  g.fillText(text, box.x + pad, box.y + box.h * 0.51, box.w - pad * 2)
  g.restore()
}

export function paintMotionRelay(
  g: Ctx, width: number, height: number, t: number, duration: number, age: number, remaining: number,
  v: MotionValues, material: boolean, drawHost: (dst: Box, zoom: number, detail?: boolean) => void,
  drawMaterial: (dst: Box, fit: string, zoom: number) => void, cue: MotionRelayCue = {}
): void {
  const aspect = width / height
  const tall = aspect < 1
  const short = Math.min(width, height)
  const paper = str(v, 'paper', '#171B1B')
  const ink = str(v, 'ink', '#E0DCD0')
  const towardStart = str(v, 'direction', 'left') === 'left'
  const flowSign = towardStart ? -1 : 1
  const edge = clamp(num(v, 'edge', 0.032), 0, 0.075)
  const travel = clamp(num(v, 'sweepSec', 0.57), 0.14, 1.3)
  const shot = material
    ? motionRelayTiming(t, age, remaining, travel, duration, cue)
    : { focus: 0, speed: 0, camera: 0 }
  const reading=v.nativeReading===true&&isShortVideoPortrait(aspect)
  const geo = motionRelayGeometry(aspect, shot.focus, num(v, 'relayShare', 0.61), towardStart, edge, reading)
  const phase = t * Math.PI * 2 / clamp(num(v, 'driftRate', 3.6), 1.2, 6)
  const pan = clamp(num(v, 'pan', 0.028), 0, 0.085) * Math.sin(phase)
  const lift = clamp(num(v, 'lift', 0.013), 0, 0.065) * Math.cos(phase * 0.52)
  const depth = clamp(num(v, 'matPush', 0.085), 0, 0.2)
  const shove = shot.camera * depth * flowSign
  const drag = clamp(num(v, 'relayBlur', 0.20), 0, 0.4) * Math.abs(shot.speed)
  const ghost = shot.speed * flowSign * 0.027
  const hostZoom = clamp(num(v, 'hostZoom', 1), 1, 1.6)
  const fit = str(v, 'matFit', 'cover')
  const intoFrame = 1 - shot.camera

  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.filter = 'none'
  const page = roundedPage(g, v, width, height, paper, ink)
  g.fillStyle = paper
  g.fillRect(0, 0, width, height)
  const card = rectPx(geo.card, width, height)
  const rim = Math.min(page.radius * 0.76, short * 0.048)
  outlinedRelayCard(g, card, rim, short, paper, ink)

  const lens = (rect: Rect, x: number, y: number, trail: number, draw: (dst: Box) => void, camera?: Rect): void => {
    const box = rectPx(rect, width, height)
    if (box.w < 0.05 || box.h < 0.05) return
    const frame = camera ? rectPx(camera, width, height) : box
    g.save()
    roundPath(g, box, page.radius * 0.56)
    g.clip()
    draw(shiftedCamera(frame, x, y))
    if (drag > 0.008 && trail !== 0) {
      g.globalAlpha = drag
      draw(shiftedCamera(frame, x + (tall ? 0 : trail), y + (tall ? trail : 0)))
    }
    g.restore()
  }
  const social = isShortVideoPortrait(aspect)
  const hostFrame = social ? motionRelayGeometry(aspect, 0).host : undefined
  if (reading && hostFrame && geo.material) {
    if(shot.focus<1) lens(hostFrame,pan,lift,-ghost*.65,dst=>drawHost(dst,hostZoom))
    g.save()
    g.globalAlpha=shot.focus
    lens(geo.host,0,0,0,dst=>drawHost(dst,hostZoom))
    g.restore()
  } else {
    lens(geo.host, pan + (tall ? 0 : shove * 0.48), lift + (tall ? shove * 0.48 : 0), -ghost * 0.65,
      (dst) => drawHost(dst, hostZoom * (1 + depth * shot.camera * 0.38)), hostFrame)
  }
  if (social) {
    // 字幕带盖一条卡片底色，浅色字幕不会压在真人画面上。
    const lane = rectPx(geo.subtitles, width, height)
    const y0 = Math.floor(lane.y)
    g.fillStyle = mixColor(paper, ink, 0.10)
    g.fillRect(lane.x, y0, lane.w, Math.ceil(lane.y + lane.h) - y0)
  }
  if (geo.material) {
    const carry = -flowSign * depth * intoFrame
    const fitKeepsFrame = fit === 'contain'
    const x = fitKeepsFrame ? 0 : -pan * 0.45 + (tall ? 0 : carry)
    const y = fitKeepsFrame ? 0 : -lift * 0.55 + (tall ? carry : 0)
    const z = fitKeepsFrame ? 1 : 1 + depth * (0.85 - shot.camera * 0.48)
    lens(geo.material, x, y, fitKeepsFrame ? 0 : ghost, (dst) => drawMaterial(dst, fit, z),reading?hostFrame:undefined)
  }
  if (geo.divider) {
    const divider = rectPx(geo.divider, width, height)
    paintRelayDivider(g, divider, tall, short, ink, shot.focus, shot.speed)
  }
  const span = age + Math.max(0, Math.min(remaining, duration - t))
  const { keyword, keypoint } = motionRelayLabels(cue, reading, span)
  if (keyword || keypoint) {
    // 图注独立于素材取帧且在各自的槽内，两段素材直切时也各自入场。
    const labelTime = motionRelayTiming(t, age, remaining, travel * 0.81, duration)
    paintRelayText(g, rectPx(geo.keyword, width, height), short, keyword ?? '', labelTime.camera, ink, paper, true, reading)
    paintRelayText(g, rectPx(geo.point, width, height), short, keypoint ?? '', labelTime.focus, ink, paper, false, reading)
  }
  page.finish()
  g.restore()
}
