import { type Box, C, R, Sel, T, sec } from './fxWgKit'
import { type DeckAt, rectPx } from './deckKit'
import { DECK_PAGE_PARAMS, roundPath, roundedFill, roundedPage, roundedStroke } from './deckRoundings'
import { numParam as num, strParam as str, type MotionParamDef, type MotionValues } from './motionParams'
import { illustratedLayout, type IllustratedKind } from './illustratedDeckLayouts'
import { paintIllustratedElement, paintIllustratedElementSet } from './illustratedDeckElements'
import { mixColor, rgba } from './motionLib/kit'
import { isShortVideoPortrait } from './subtitleLayout'
import { threadworkCloth, threadworkInterpolate, threadworkStitches } from './threadworkStage'
import { woodlandChange, woodlandEdge, woodlandPaper, type WoodlandArt } from './woodlandStage'

type Ctx = CanvasRenderingContext2D
type Palette = { paper: string; ink: string; ink2: string; accent: string }
type Art = Palette & { name: string; morph: number; radius: number; font: string }
export const ILLUSTRATED_KINDS = { s17: 'comic', s18: 'sketch', s19: 'color', s20: 'watercolor', s21: 'cartoon', s22: 'risograph', s23: 'foldout', s24: 'woodland', s25: 'threadwork' } as const

const SANS = '"Microsoft YaHei", sans-serif'
const SERIF = '"Noto Serif CJK SC", "SimSun", serif'
export const ILLUSTRATED_ART: Record<IllustratedKind, Art> = {
  comic: { name: '漫画分镜', paper: '#EFE0BC', ink: '#292236', ink2: '#56495C', accent: '#A62C42', morph: 0.37, radius: 0.011, font: SANS },
  sketch: { name: '素描手记', paper: '#E9E3D6', ink: '#34312D', ink2: '#60594F', accent: '#776847', morph: 0.72, radius: 0.017, font: SERIF },
  color: { name: '色彩切片', paper: '#F2E9DB', ink: '#212944', ink2: '#3F485F', accent: '#2354A6', morph: 0.42, radius: 0.015, font: SANS },
  watercolor: { name: '水彩流页', paper: '#EFF0E3', ink: '#254A44', ink2: '#476259', accent: '#336D6D', morph: 0.94, radius: 0.04, font: SERIF },
  cartoon: { name: '卡通游乐场', paper: '#F7EACF', ink: '#342643', ink2: '#64446D', accent: '#9E3567', morph: 0.51, radius: 0.055, font: SANS },
  risograph: { name: '错版印刷', paper: '#F0E7D2', ink: '#252A3F', ink2: '#495065', accent: '#A33A4F', morph: 0.43, radius: 0.012, font: SANS },
  foldout: { name: '折页漫游', paper: '#EFE7D9', ink: '#233F45', ink2: '#536366', accent: '#305C57', morph: 0.83, radius: 0.023, font: SERIF },
  woodland: { name: '风起山谷', paper: '#EDE9CE', ink: '#28403A', ink2: '#465747', accent: '#496D50', morph: .88, radius: .032, font: SERIF },
  threadwork: { name: '织纹接景', paper: '#EEE8DB', ink: '#34312F', ink2: '#58504C', accent: '#915138', morph: .66, radius: .025, font: '"Noto Sans SC", "Source Han Sans SC", sans-serif' }
}

const unit = (n: number): number => Math.min(1, Math.max(0, n))
const smooth = (n: number): number => { const u = unit(n); return u * u * (3 - 2 * u) }
const inset = (b: Box, n: number): Box => ({ x: b.x + n, y: b.y + n, w: b.w - n * 2, h: b.h - n * 2 })
const setting = (v: MotionValues, key: string, def: string): string => str(v, key, def).trim() || def

export function illustratedParams(kind: IllustratedKind): MotionParamDef[] {
  const d = ILLUSTRATED_ART[kind]
  return [
    ...DECK_PAGE_PARAMS,
    T('beats', '镜头时间表（按秒编排）', ''),
    R('grid', '默认排版', 'look', 1, 20, 1, 1),
    R('kit', '默认元素组合', 'look', 1, 20, 1, 1),
    T('element', '独立元素 ID（空时使用组合）', ''),
    T('keyword', '默认关键词', ''),
    T('keypoint', '默认重点句', ''),
    C('paper', '纸面', d.paper),
    C('ink', '墨色', d.ink),
    C('ink2', '说明文字', d.ink2),
    C('accent', '强调色', d.accent),
    R('texture', '纸面纹理', 'look', 0, 1, 0.01, 0.72),
    R('elementStrength', '元素浓度', 'look', 0, 1, 0.01, 0.82),
    ...(kind==='sketch'||kind==='threadwork' ? [
      {...R('markStroke',kind==='sketch'?'铅笔线稿粗细':'织标图案与针脚粗细','look',.65,2.4,.05,1),
        ...(kind==='sketch'?{when:[{key:'elementStrength',not:[0]}]}:{})}
    ]:[]),
    sec(R('morphSec', '镜头交接时长', 'anim', 0.08, 1.8, 0.01, d.morph)),
    R('cameraMotion', '镜头移动幅度', 'anim', 0, 1.5, 0.01, 0.8),
    ...(kind === 'risograph' || kind === 'foldout' || kind === 'woodland' || kind === 'threadwork' ? [
      R('windowRound', '双窗圆角（短边比例）', 'look', 0.002, 0.065, 0.001, d.radius * 0.73),
      R('frameWeight', '外卡描边粗细', 'look', 0, 2.8, 0.05, 1),
      R('labelScale', '关键词和重点句字号', 'look', 0.6, 1.4, 0.02, 1)
    ] : []),
    ...(kind === 'risograph' ? [
      C('secondInk', '叠印套色', '#346785'),
      R('registration', '两层印版的错位', 'look', 0, 1.6, 0.02, 0.8),
      R('dotPitch', '网点尺寸', 'look', 0.6, 1.8, 0.05, 1)
    ] : []),
    ...(kind === 'foldout' ? [
      R('foldShade', '翻折阴影', 'look', 0, 0.8, 0.01, 0.32),
      Sel('foldSide', '翻折起点', 'anim', 'alternate', [['alternate', '随镜头交替'], ['start', '左侧或上侧'], ['end', '右侧或下侧']])
    ] : []),
    ...(kind === 'woodland' ? [
      R('windDepth', '底板与窗边风摆', 'anim', 0, 1, .01, .65),
      { ...sec(R('windCycle', '风摆周期', 'anim', 1.4, 8, .1, 4.1)), when: [{ key: 'windDepth', not: [0] }] },
      Sel('windDirection', '换镜的风向', 'anim', 'forward', [['forward', '从左到右'], ['reverse', '从右到左']]),
      R('leafCount', '窗边叶片数', 'look', 2, 10, 1, 5),
      R('leafSize', '窗边叶片大小／短边', 'look', .065, .36, .005, .23),
      C('leafColor', '枝叶色', '#3B5B39'),
      R('sunAmount', '暖光和薄雾浓度', 'look', 0, 1, .01, .65),
      { ...C('sunColor', '暖光颜色', '#FFE6A0'), when: [{ key: 'sunAmount', not: [0] }] }
    ] : []),
    ...(kind === 'threadwork' ? [
      { ...R('weaveDensity', '布纹密度', 'look', .5, 2, .05, 1), when: [{ key: 'texture', not: [0] }] },
      R('stitchCount', '针脚数量', 'look', 3, 22, 1, 10),
      R('stitchStrength', '针脚深浅', 'look', 0, 1, .01, .56),
      Sel('seamDirection', '素材接出方向', 'anim', 'forward', [['forward', '顺向'], ['reverse', '反向']])
    ] : []),
    Sel('matFit', '素材取景', 'look', 'cover', [['cover', '铺满'], ['contain', '完整显示']]),
  ]
}

type Scene = { grid: number; kit: number; keyword: string; keypoint: string }
export function illustratedScene(arg: string | undefined, v: MotionValues = {}): Scene {
  let data: Partial<Scene> = {}
  if (arg) {
    try {
      const parsed: unknown = JSON.parse(decodeURIComponent(arg))
      if (parsed !== null && typeof parsed === 'object') data = parsed
    } catch {
      // 手动版式可只填排版号。
      const grid = Number(arg)
      if (Number.isInteger(grid)) data.grid = grid
    }
  }
  const index = (key: 'grid' | 'kit'): number => {
    const value = data[key]
    return Math.min(20, Math.max(1, Math.round(typeof value === 'number' && Number.isFinite(value) ? value : num(v, key, 1)))) - 1
  }
  const text = (key: 'keyword' | 'keypoint', length: number): string => {
    const value = data[key]
    return [...(typeof value === 'string' ? value : str(v, key, '')).trim()].slice(0, length).join('')
  }
  return { grid: index('grid'), kit: index('kit'), keyword: text('keyword', 12), keypoint: text('keypoint', 36) }
}

function polygon(g: Ctx, points: readonly (readonly [number, number])[]): void {
  g.beginPath()
  for (const [i, [x, y]] of points.entries()) i ? g.lineTo(x, y) : g.moveTo(x, y)
  g.closePath()
}

type PressArt = { ink: string; offset: number; pitch: number }
type FoldArt = { shade: number; side: string }
type ThreadArt = { density: number; count: number; strength: number; reverse: boolean }

function screenDots(g: Ctx, b: Box, ink: string, pitch: number, size: number, shift = 0): void {
  g.fillStyle = ink
  g.beginPath()
  for (let row = 0, y = b.y + pitch * 0.5; y < b.y + b.h; y += pitch, row++) {
    for (let x = b.x + pitch * (row % 2 ? 0.75 : 0.25) + shift; x < b.x + b.w; x += pitch) {
      const radius = pitch * size
      g.moveTo(x + radius, y)
      g.arc(x, y, radius, 0, Math.PI * 2)
    }
  }
  g.fill()
}

function paperArt(g: Ctx, kind: IllustratedKind, b: Box, r: number, p: Palette, dry: number, press: PressArt, shot: Shot): void {
  g.save()
  roundPath(g, b, r)
  g.clip()
  g.fillStyle = mixColor(p.paper, '#FFFFFF', kind === 'watercolor' ? 0.34 : 0.22)
  g.fillRect(b.x, b.y, b.w, b.h)
  g.globalAlpha = dry
  if (kind === 'threadwork') threadworkCloth(g, b, p.ink2, shot.thread.density, 0.54)
  else if (kind === 'woodland') woodlandPaper(g, b, p.paper, shot.woodland, shot.clock)
  else if (kind === 'risograph') {
    // Two misregistered ink fields remain subtle between the separately clipped windows.
    const u = Math.min(b.w, b.h)
    const pitch = Math.max(3, u * 0.021 * press.pitch)
    const shift = pitch * press.offset * 0.48
    screenDots(g, { x: b.x, y: b.y, w: b.w, h: b.h }, rgba(p.accent, 0.19), pitch, 0.18)
    screenDots(g, { x: b.x, y: b.y + pitch * 0.18, w: b.w, h: b.h }, rgba(press.ink, 0.21), pitch, 0.14, shift)
  } else if (kind === 'foldout') {
    // Pairs of lightly shaded leaves give the card a physical fold without drawing over the media panes.
    const vertical = b.h > b.w * 1.04
    for (let i = 1; i < 4; i++) {
      const extent = (vertical ? b.h : b.w) * 0.125
      const x = b.x + (vertical ? 0 : (i / 4) * b.w)
      const y = b.y + (vertical ? (i / 4) * b.h : 0)
      const fold = g.createLinearGradient(x, y, x + (vertical ? 0 : extent), y + (vertical ? extent : 0))
      fold.addColorStop(0, rgba(p.ink, i % 2 ? 0.13 : 0.065))
      fold.addColorStop(0.18, rgba('#FFFFFF', 0.25))
      fold.addColorStop(1, rgba(p.paper, 0))
      g.fillStyle = fold
      g.fillRect(x, y, vertical ? b.w : extent, vertical ? extent : b.h)
    }
  } else if (kind === 'comic') {
    g.fillStyle = rgba(p.accent, 0.29)
    const space = Math.max(3, Math.min(b.w, b.h) / 43)
    for (let row = 0; row < 12; row++) for (let col = 0; col < 20 - row; col++) {
      g.beginPath()
      g.arc(b.x + b.w - (col + 0.55) * space, b.y + (row + 0.6) * space, space * (0.29 - col * 0.008), 0, Math.PI * 2)
      g.fill()
    }
  } else if (kind === 'sketch') {
    g.lineWidth = Math.max(0.55, r * 0.035)
    for (let i = 0; i < 58; i++) {
      const x = b.x + ((i * 0.61803) % 1) * b.w
      const y = b.y + ((i * 0.41421) % 1) * b.h
      g.strokeStyle = rgba(p.ink2, 0.095 + (i % 4) * 0.019)
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + b.w * (0.014 + (i % 9) * 0.004), y - b.h * 0.019)
      g.stroke()
    }
  } else if (kind === 'color') {
    g.fillStyle = rgba(p.accent, 0.30)
    polygon(g, [[b.x, b.y], [b.x + b.w * 0.42, b.y], [b.x + b.w * 0.53, b.y + b.h * 0.17], [b.x, b.y + b.h * 0.32]])
    g.fill()
    g.fillStyle = 'rgba(233,122,72,0.38)'
    polygon(g, [[b.x + b.w, b.y + b.h * 0.61], [b.x + b.w, b.y + b.h], [b.x + b.w * 0.54, b.y + b.h]])
    g.fill()
  } else if (kind === 'watercolor') {
    for (let i = 0; i < 6; i++) {
      const x = b.x + b.w * (i % 2 ? 0.93 - i * 0.028 : i * 0.065)
      const y = b.y + b.h * (i % 2 ? 0.2 + i * 0.12 : 0.17 + i * 0.12)
      const radius = Math.min(b.h, b.w) * (0.28 + i * 0.028)
      const wash = g.createRadialGradient(x, y, 0, x, y, radius)
      wash.addColorStop(0, rgba(i % 2 ? '#CCA168' : p.accent, 0.23))
      wash.addColorStop(0.72, rgba(i % 2 ? '#CCA168' : p.accent, 0.07))
      wash.addColorStop(1, rgba(p.accent, 0))
      g.fillStyle = wash
      g.fillRect(x - radius, y - radius, radius * 2, radius * 2)
    }
  } else {
    g.fillStyle = 'rgba(241,161,78,0.30)'
    g.beginPath()
    g.ellipse(b.x + b.w * 0.96, b.y + b.h * 0.86, b.w * 0.20, b.h * 0.23, -0.25, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = rgba(p.accent, 0.23)
    g.lineWidth = Math.max(1, r * 0.07)
    g.beginPath()
    g.ellipse(b.x + b.w * 0.015, b.y + b.h * 0.13, b.w * 0.13, b.h * 0.18, 0.12, 0, Math.PI * 2)
    g.stroke()
  }
  g.restore()
}

type Video = (box: Box, zoom: number, previous?: boolean) => void
type Media = { host: Video; material: Video }
type Shot = { front: Scene; previous: boolean; material: boolean; clock: number; age: number; strength: number; element: string; woodland: WoodlandArt; thread: ThreadArt }
const wave = (x: number): number => Math.sin(x * Math.PI)

/** Every moving crop stays inside the original video lane. */
function windowArt(g: Ctx, kind: IllustratedKind, b: Box, r: number, p: Palette, shot: Shot, second: boolean, unitPx: number, draw?: Video): void {
  const border = Math.min(b.h * 0.09, unitPx * (kind === 'comic' ? 0.006 : kind === 'cartoon' ? 0.011 : 0.004))
  const frame = inset(b, border * 0.65)
  const window = inset(frame, border)
  g.save()
  roundPath(g, b, r)
  g.clip()
  g.fillStyle = kind === 'cartoon' ? mixColor(p.accent, '#F8C87C', second ? 0.85 : 0.3) : kind === 'color' ? (second ? '#D66749' : p.accent) : mixColor(p.paper, p.ink, kind === 'comic' ? 0.06 : 0.025)
  roundedFill(g, b, r)
  if (draw) {
    g.save()
    roundPath(g, window, r - border * 1.45)
    g.clip()
    const kick = 1 - smooth(shot.age / ILLUSTRATED_ART[kind].morph)
    const slow = (1 - Math.exp(-shot.age * 0.7)) * shot.strength
    const direction = second ? 1 : -1
    const w = shot.strength
    let dx = 0
    let dy = 0
    let zoom = 1 + 0.02 * slow
    if (kind === 'comic') { dx = direction * kick * 0.053 * w; zoom += (kick * 0.10 + slow * 0.02) * w }
    if (kind === 'sketch') { dy = direction * 0.026 * slow; zoom += 0.065 * slow }
    if (kind === 'color') { dx = direction * kick * 0.05 * w; dy = -direction * kick * 0.034 * w; zoom += (second ? 0.055 : 0.028) * slow; g.filter = 'saturate(1.14)' }
    if (kind === 'watercolor') { dx = direction * 0.027 * slow; dy = -0.019 * slow; zoom += 0.06 * slow; g.filter = 'saturate(0.83) contrast(0.93)' }
    if (kind === 'risograph') {
      const feed = wave(Math.min(shot.age / 0.37, 1)) * kick
      dx = direction * feed * 0.095 * w
      dy = (second ? -0.032 : 0.019) * feed * w
      zoom += kick * 0.074 * w
    }
    if (kind === 'foldout') {
      const toward = isShortVideoPortrait(b.w / b.h)
      dx = (toward ? 0.012 : 0.075) * slow * direction
      dy = (toward ? 0.065 : 0.012) * slow * direction
      zoom += (second ? 0.09 : 0.038) * slow
    }
    if (kind === 'threadwork') {
      dx = Math.sin(shot.clock * .91) * (second ? .035 : .016) * w * direction
      dy = Math.cos(shot.clock * .69) * .012 * w
      zoom = 1 + (.017 + .016 * Math.sin(shot.clock * .82)) * w
    }
    if (kind === 'cartoon') { dy = wave(shot.age * 7.8) * kick * 0.065 * w; zoom += 0.06 * kick * w }
    const cover = 2 * Math.max(Math.abs(dx), Math.abs(dy))
    const moving = {
      x: window.x + (dx - cover / 2) * window.w, y: window.y + (dy - cover / 2) * window.h,
      w: window.w * (1 + cover), h: window.h * (1 + cover)
    }
    draw(moving, zoom, shot.previous)
    g.restore()
  } else {
    g.fillStyle = rgba(p.ink, 0.085)
    roundedFill(g, window, r - border)
    const motif = inset(window, Math.min(window.h, window.w) * 0.19)
    g.save()
    g.globalAlpha *= second ? 0.48 : 0.32
    paintIllustratedElementSet(g, kind, (shot.front.kit + (second ? 5 : 0)) % 20, motif, shot.clock, { ...p, strength: 0.85, rate: 0.58 })
    g.restore()
  }
  g.strokeStyle = kind === 'color' ? rgba(p.ink, 0.5) : rgba(p.ink, kind === 'watercolor' ? 0.5 : 0.9)
  g.lineWidth = Math.max(0.8, border * (kind === 'cartoon' || kind === 'comic' ? 0.81 : 0.49))
  roundedStroke(g, frame, r - border * 0.5)
  if (kind === 'sketch') {
    g.strokeStyle = rgba(p.ink2, 0.25)
    roundedStroke(g, inset(frame, border * 1.3), r - border)
  }
  g.restore()
}

function linesIn(g: Ctx, value: string, width: number): string[] {
  const lines: string[] = []
  let row = ''
  for (const ch of value) {
    if (row && g.measureText(row + ch).width > width) {
      lines.push(row)
      row = ''
    }
    row += ch
  }
  if (row) lines.push(row)
  return lines
}

function textArt(g: Ctx, kind: IllustratedKind, b: Box, r: number, p: Palette, value: string, bold: boolean, unitPx: number, scale: number, reading=false): void {
  if (!value) return
  const radius = Math.min(r, b.h * 0.43)
  g.save()
  roundPath(g, b, radius)
  g.clip()
  const colored = bold && (kind === 'comic' || kind === 'color' || kind === 'risograph' || kind === 'woodland')
  g.fillStyle = colored ? p.accent : mixColor(p.paper, '#FFFFFF', kind === 'sketch' ? 0.16 : 0.56)
  roundedFill(g, b, radius)
  if ((bold && kind === 'threadwork' && !reading) || (!bold && kind === 'foldout')) {
    const line = Math.min(b.h * 0.17, unitPx * 0.009)
    g.fillStyle = rgba(p.accent, 0.28)
    g.fillRect(b.x, b.y, line, b.h)
  }
  if (kind !== 'watercolor') {
    const line = Math.max(0.65, unitPx * (kind === 'cartoon' ? 0.003 : 0.0018))
    g.lineWidth = line
    g.strokeStyle = rgba(p.ink, kind === 'comic' || kind === 'cartoon' ? 0.87 : 0.36)
    roundedStroke(g, inset(b, line * 0.52), radius - line * 0.52)
  }
  const width = b.w - Math.min(b.w * 0.17, b.h * 0.44)
  const weight = bold ? 780 : 600
  let size = Math.min(unitPx * (bold ? 0.046 : 0.031) * scale, b.h * 0.58)
  let lines = [value]
  for (; size > 8; size -= Math.max(0.6, unitPx * 0.0015)) {
    g.font = weight + ' ' + size + 'px ' + ILLUSTRATED_ART[kind].font
    lines = linesIn(g, value, width)
    if (lines.length * size * 1.18 <= b.h * 0.83 && lines.length <= (bold ? 2 : 4)) break
  }
  // Balance the final two rows in the tall reading rail. Use measured
  // widths, so mixed digits and Han glyphs remain within the original mat.
  if(reading && !bold && lines.length>1 && !/[a-z0-9]/i.test(value)){
    const chars=Array.from(value), balanced:string[]=[]
    let start=0
    for(let i=0;i<lines.length;i++){
      const count=Math.ceil((chars.length-start)/(lines.length-i))
      balanced.push(chars.slice(start,start+count).join(''))
      start+=count
    }
    if(balanced.every(x=>g.measureText(x).width<=width))lines=balanced
  }
  const lineH = size * 1.18
  g.fillStyle = colored ? '#FFFFFF' : bold || reading ? p.ink : p.ink2
  g.textAlign = bold || kind === 'cartoon' || reading ? 'center' : 'left'
  g.textBaseline = 'middle'
  const left = g.textAlign === 'center' ? b.x + b.w / 2 : b.x + (b.w - width) / 2
  const first = b.y + b.h / 2 - (lines.length - 1) / 2 * lineH
  for (const [i, row] of lines.entries()) g.fillText(row, left, first + i * lineH, width)
  g.restore()
}

type Stage = { markStroke: number; nativeReading: boolean; W: number; H: number; unitPx: number; radius: number; kind: IllustratedKind; pal: Palette; texture: number; elementStrength: number; windowRound: number; borderWeight: number; labelScale: number; press: PressArt; fold: FoldArt }

type DeckLayout = ReturnType<typeof illustratedLayout>
type ThreadHandoff = { layout: DeckLayout; previous: Shot; progress: number }

function drawScene(g: Ctx, stage: Stage, shot: Shot, media: Media, handoff?: ThreadHandoff): void {
  const { W, H, unitPx, radius, kind, pal, texture, elementStrength } = stage
  const layout = handoff?.layout ?? illustratedLayout(kind, shot.front.grid, W / H, shot.material,stage.nativeReading)
  const px = (b: Parameters<typeof rectPx>[0]): Box => rectPx(b, W, H)
  const card = px(layout.card)
  const upper = px(layout.host)
  const lower = px(layout.material)
  const frameWidth = stage.borderWeight * Math.max(0.9, unitPx * (kind === 'comic' ? 0.0041 : kind === 'cartoon' ? 0.0034 : 0.0018))
  if (kind === 'cartoon' || kind === 'color') {
    g.fillStyle = rgba(pal.ink, kind === 'cartoon' ? 0.18 : 0.12)
    roundedFill(g, { ...card, y: card.y + unitPx * 0.008 }, radius)
  }
  if (kind === 'risograph' && stage.press.offset > 0 && frameWidth > 0) {
    const register = Math.min(unitPx * 0.006 * stage.press.offset, unitPx * 0.018)
    g.strokeStyle = rgba(stage.press.ink, 0.53)
    g.lineWidth = frameWidth * 1.3
    roundedStroke(g, { ...card, x: card.x + register, y: card.y - register * 0.5 }, radius)
  }
  paperArt(g, kind, card, radius, pal, texture, stage.press, shot)
  if (frameWidth > 0) {
    g.strokeStyle = rgba(pal.ink, kind === 'comic' || kind === 'cartoon' ? 0.91 : 0.51)
    g.lineWidth = frameWidth
    roundedStroke(g, inset(card, frameWidth * 0.51), radius)
    if (kind === 'sketch' || kind === 'watercolor' || kind === 'foldout' || kind === 'woodland') {
      g.strokeStyle = rgba(pal.accent, 0.18)
      g.lineWidth = frameWidth * 0.64
      roundedStroke(g, inset(card, frameWidth * 2.6), radius * 0.8)
    }
  }
  if (kind === 'woodland') {
    g.save()
    roundPath(g, card, radius)
    g.clip()
    woodlandEdge(g, upper, shot.woodland, shot.clock, shot.strength)
    if (shot.material) woodlandEdge(g, lower, shot.woodland, shot.clock, shot.strength)
    g.restore()
  }
  // 竖屏短视频没有素材时 layout.host 已竖跨字幕带：只画这一扇真人窗，不再在下格放第二个真人。
  const single = kind !== 'threadwork' && isShortVideoPortrait(W / H) && !shot.material
  windowArt(g, kind, upper, stage.windowRound, pal, shot, false, unitPx, media.host)
  const mat = kind === 'threadwork'
    ? (b: Box, zoom: number) => threadMaterial(g, stage, b, zoom, shot, media, handoff)
    : shot.material ? media.material : undefined
  if (!single && (kind !== 'woodland' || shot.material))
    windowArt(g, kind, lower, stage.windowRound, pal, shot, true, unitPx, mat)
  const old = handoff && handoff.progress < 0.5 ? handoff.previous.front : shot.front
  const strength = handoff ? Math.abs(handoff.progress * 2 - 1) : 1
  g.save()
  if (old.keyword !== shot.front.keyword || (handoff && handoff.previous.front.keyword !== shot.front.keyword)) g.globalAlpha *= 0.12 + strength * .88
  textArt(g, kind, px(layout.keyword), radius * 0.68, pal, old.keyword, true, unitPx, stage.labelScale*(stage.nativeReading?1.15:1),stage.nativeReading)
  g.restore()
  g.save()
  if (old.keypoint !== shot.front.keypoint || (handoff && handoff.previous.front.keypoint !== shot.front.keypoint)) g.globalAlpha *= 0.12 + strength * .88
  textArt(g, kind, px(layout.keypoint), radius * 0.67, pal, old.keypoint, false, unitPx, stage.labelScale*(stage.nativeReading?1.90:1),stage.nativeReading)
  g.restore()
  const decor = px(layout.decor)
  const options = { ...pal, strength: elementStrength, stroke:stage.markStroke }
  if (shot.element) paintIllustratedElement(g, kind, shot.element.replace('eb1-' + kind + '-', ''), decor, shot.clock, options)
  else paintIllustratedElementSet(g, kind, old.kit, decor, shot.clock, options)
  if (kind === 'threadwork') {
    threadworkStitches(g, decor, pal.accent, handoff?.progress ?? 1, shot.thread.strength, shot.thread.count, stage.markStroke)
    if(stage.nativeReading && old.keyword) {
      const tag=px(layout.keyword)
      if(texture>0)threadworkCloth(g,inset(tag,unitPx*.009),pal.accent,shot.thread.density,texture*.42)
      // Use the original seam and the existing stitch controls on the
      // actual fabric label. Leave the central text field untouched.
      threadworkStitches(g,{...tag,y:tag.y+tag.h*.61,h:tag.h*.39},pal.accent,
        handoff?.progress??1,shot.thread.strength,shot.thread.count,stage.markStroke*1.36)
    }
  }
}

function threadMaterial(g: Ctx, stage: Stage, b: Box, zoom: number, shot: Shot, media: Media, handoff?: ThreadHandoff): void {
  const drawSource = (source: Shot): void => {
    if (source.material) media.material(b, zoom, source.previous)
    else {
      g.fillStyle = mixColor(stage.pal.paper, stage.pal.ink2, .085)
      g.fillRect(b.x, b.y, b.w, b.h)
      threadworkCloth(g, b, stage.pal.ink2, source.thread.density, stage.texture * .9)
      const sample = inset(b, Math.min(b.w, b.h) * .23)
      paintIllustratedElementSet(g, 'threadwork', source.front.kit, sample, source.clock, { ...stage.pal, stroke:stage.markStroke, strength: (stage.nativeReading?.92:.56) * stage.elementStrength })
    }
  }
  if (!handoff) { drawSource(shot); return }
  const vertical = stage.W / stage.H < 1
  const [start, size] = vertical ? [b.y, b.h] : [b.x, b.w]
  const reverse = shot.thread.reverse
  const edge = start + size * (reverse ? 1 - handoff.progress : handoff.progress)
  for (const isNew of [false, true]) {
    g.save()
    g.beginPath()
    const leading = isNew !== reverse
    const startAt = leading ? start : edge
    const length = leading ? edge - start : start + size - edge
    if (vertical) g.rect(b.x, startAt, b.w, length)
    else g.rect(startAt, b.y, length, b.h)
    g.clip()
    drawSource(isNew ? shot : handoff.previous)
    g.restore()
  }
}

function wipeShape(g: Ctx, kind: IllustratedKind, W: number, h: number, progress: number): void {
  const t = unit(progress)
  const edge = t * 1.32 - 0.16
  if (kind === 'comic') {
    polygon(g, [[0, 0], [W * (edge - 0.13), 0], [W * (edge + 0.10), h], [0, h]])
  } else if (kind === 'sketch') {
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(W * (edge + 0.05), 0)
    for (let i = 1; i <= 14; i++) g.lineTo(W * (edge + (i % 3 - 1) * 0.04), (i / 14) * h)
    g.lineTo(0, h)
    g.closePath()
  } else if (kind === 'color') {
    g.beginPath()
    const count = 5
    for (let i = 0; i < count; i++) {
      const f = unit(t * 1.44 - (i % 2 ? count - i : i) * 0.088)
      const x = i % 2 ? W * (1 - f) : 0
      g.rect(x, i * h / count, Math.max(0, W * f), h / count + 0.5)
    }
  } else {
    g.beginPath()
    const circle = kind === 'cartoon'
    const x = W * (circle ? 0.73 : 0.28)
    const y = h * (circle ? 0.63 : 0.37)
    g.ellipse(x, y, W * t * 1.12, h * t * 1.17, 0, 0, Math.PI * 2)
  }
}

function paintPressChange(g: Ctx, stage: Stage, previous: Shot, current: Shot, media: Media, t: number): void {
  const { W, H, unitPx, pal, press, radius } = stage
  const vertical = W / H < 1
  const span = vertical ? H : W
  const feed = 1 - Math.pow(1 - t, 1.65)
  const registered = span * unit(feed * 1.04 - 0.025)
  const ghostWidth = Math.min(span - registered, unitPx * (0.055 + press.offset * 0.037) * wave(t))
  drawScene(g, stage, previous, media)
  if (registered > 0) {
    g.save()
    g.beginPath()
    g.rect(0, 0, vertical ? W : registered, vertical ? registered : H)
    g.clip()
    g.fillStyle = pal.paper
    g.fillRect(0, 0, W, H)
    drawScene(g, stage, current, media)
    g.restore()
  }
  if (ghostWidth <= 0.2) return
  const plate = rectPx(illustratedLayout(stage.kind, current.front.grid, W / H, current.material).card, W, H)
  const strip = vertical ? { x: 0, y: registered, w: W, h: ghostWidth } : { x: registered, y: 0, w: ghostWidth, h: H }
  g.save()
  roundPath(g, plate, radius)
  g.clip()
  g.fillStyle = rgba(press.ink, 0.18)
  g.fillRect(strip.x, strip.y, strip.w, strip.h)
  screenDots(g, strip, rgba(pal.accent, 0.68), Math.max(3, unitPx * 0.014 * press.pitch), 0.28)
  g.restore()
}

// The seam follows the native fold. Keep the paper hinge and shading but
// allow the old sheet to slide behind the edge before its contents flatten.
export function portraitFoldWindow(t:number,end:boolean,small:boolean) {
  const remaining = 1 - smooth(t)
  const pageWidth = .82 + .18 * remaining
  const x = end ? 1 - remaining : remaining - pageWidth
  // In this layout the small presenter sits on the left. The time it
  // clears the spine depends on which edge the leaf folds towards.
  const crossover = small ? (end ? .59 : .36) : .465
  return { pageWidth, x, outgoing:1-smooth((t-crossover+.17)/.17), incoming:smooth((t-crossover)/.17) }
}

function paintFoldChange(g: Ctx, stage: Stage, previous: Shot, current: Shot, media: Media, t: number, index: number): void {
  const { W, H, pal, fold, unitPx, radius } = stage
  // The split layout has a fixed horizontal reading band. Fold around
  // the left/right spine so the old portrait never crosses that band.
  const vertical = W / H < 1 && !stage.nativeReading
  const end = fold.side === 'end' || (fold.side === 'alternate' && index % 2 === 0)
  const span = vertical ? H : W
  const scale = 1 - smooth(t)
  const angle = Math.acos(scale)
  const pivot = end ? span : 0
  const shift = pivot * (1 - scale)
  const seam = end ? shift : span * scale
  const split = stage.nativeReading && W < H ? portraitFoldWindow(t, end, previous.material) : null
  const protect = (draw:Video, opacity:number, width:number):Video => (box, zoom, last) => {
    if (opacity <= 0.001) return
    g.save()
    g.globalAlpha *= opacity
    if (width < 1) {
      const mid = box.x + box.w / 2
      // The paper window has already been clipped. Undo the fold's
      // nonuniform scale inside the aperture, never stretch the face.
      g.translate(mid, 0)
      g.scale(1 / width, 1)
      g.translate(-mid, 0)
    }
    draw(box, zoom, last)
    g.restore()
  }
  drawScene(g, stage, current, split ? {...media, host:protect(media.host, split.incoming, 1)} : media)
  if (scale < 0.002) return
  g.save()
  // Opaque old leaf compresses around its spine, so the visible portion of the following sheet never blends footage or labels.
  g.translate(split ? W * split.x : vertical ? 0 : shift, vertical ? shift : 0)
  g.scale(split ? split.pageWidth : vertical ? 1 : scale, vertical ? scale : 1)
  g.fillStyle = pal.paper
  g.fillRect(0, 0, W, H)
  drawScene(g, stage, previous, split ? {
    host:protect(media.host, split.outgoing, split.pageWidth),
    material:protect(media.material, 1, split.pageWidth)
  } : media)
  const oldCard = rectPx(illustratedLayout(stage.kind, previous.front.grid, W / H, previous.material).card, W, H)
  g.fillStyle = rgba(pal.ink, fold.shade * Math.sin(angle) * 0.54)
  roundedFill(g, oldCard, radius)
  g.restore()
  const band = Math.max(1, unitPx * 0.09 * Math.sin(angle))
  const tip = seam + (end ? -band : band)
  const fade = g.createLinearGradient(vertical ? 0 : seam, vertical ? seam : 0, vertical ? 0 : tip, vertical ? tip : 0)
  fade.addColorStop(0, rgba(pal.ink, fold.shade * wave(t)))
  fade.addColorStop(1, rgba(pal.ink, 0))
  const card = rectPx(illustratedLayout(stage.kind, current.front.grid, W / H, current.material).card, W, H)
  g.save()
  roundPath(g, card, radius)
  g.clip()
  g.fillStyle = fade
  const x = end ? tip : seam
  g.fillRect(vertical ? 0 : x, vertical ? x : 0, vertical ? W : band, vertical ? band : H)
  g.restore()
}

export function paintIllustratedDeck(
  g: Ctx, W: number, H: number, kind: IllustratedKind, st: DeckAt, t: number, morph: number, v: MotionValues,
  material: boolean, previousMaterial: boolean, media: Media
): void {
  const d = ILLUSTRATED_ART[kind]
  const pal: Palette = { paper: setting(v, 'paper', d.paper), ink: setting(v, 'ink', d.ink), ink2: setting(v, 'ink2', d.ink2), accent: setting(v, 'accent', d.accent) }
  const unitPx = Math.min(W, H)
  const stage: Stage = {
    markStroke:kind==='sketch'||kind==='threadwork'?Math.max(.65,Math.min(2.4,num(v,'markStroke',1))):1,
    nativeReading:v.nativeReading===true && isShortVideoPortrait(W/H), W, H, unitPx, radius: unitPx * d.radius, kind, pal, texture: unit(num(v, 'texture', 0.72)), elementStrength: unit(num(v, 'elementStrength', 0.82)),
    windowRound: unitPx * Math.min(0.1, Math.max(0, num(v, 'windowRound', d.radius * 0.73))),
    borderWeight: Math.min(3, Math.max(0, num(v, 'frameWeight', 1))),
    labelScale: Math.min(1.4, Math.max(0.6, num(v, 'labelScale', 1))),
    press: { ink: setting(v, 'secondInk', '#346785'), offset: Math.max(0, Math.min(1.6, num(v, 'registration', 0.8))), pitch: Math.max(0.6, Math.min(1.8, num(v, 'dotPitch', 1))) },
    fold: { shade: unit(num(v, 'foldShade', 0.32)), side: str(v, 'foldSide', 'alternate') }
  }
  const motion = Math.min(1.5, Math.max(0, num(v, 'cameraMotion', 0.8)))
  const woodland: WoodlandArt = {
    wind: unit(num(v, 'windDepth', .65)), cycle: Math.max(1.4, num(v, 'windCycle', 4.1)),
    direction: str(v, 'windDirection', 'forward') === 'reverse' ? -1 : 1, leaves: Math.min(10, Math.max(2, Math.round(num(v, 'leafCount', 5)))),
    size: Math.max(.065, Math.min(.36, num(v, 'leafSize', .23))), leaf: setting(v, 'leafColor', '#3B5B39'),
    light: setting(v, 'sunColor', '#FFE6A0'), haze: unit(num(v, 'sunAmount', .65))
  }
  const thread: ThreadArt = {
    density: Math.max(.5, Math.min(2, num(v, 'weaveDensity', 1))),
    count: Math.max(3, Math.min(22, Math.round(num(v, 'stitchCount', 10)))),
    strength: unit(num(v, 'stitchStrength', .56)),
    reverse: str(v, 'seamDirection', 'forward') === 'reverse'
  }
  const current: Shot = { front: illustratedScene(st.beat?.arg, v), previous: false, material, clock: t, age: st.age, strength: motion, element: str(v, 'element', '').trim(), woodland, thread }
  const previous: Shot = { ...current, front: illustratedScene(st.prev?.arg, v), previous: true, material: previousMaterial, age: t - (st.prev?.t ?? 0) }
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.filter = 'none'
  const page = roundedPage(g, v, W, H, pal.paper, pal.ink)
  g.fillStyle = pal.paper
  g.fillRect(0, 0, W, H)
  const stageBottom = H
  const changed = st.beat && st.beat.t > 0.005 && (st.from !== st.to || st.beat.arg !== st.prev?.arg || (material && previousMaterial))
  const exactSpan = kind === 'risograph' || kind === 'foldout' || kind === 'woodland' || kind === 'threadwork'
  const span = exactSpan && st.beat ? Math.min(morph, st.next - st.beat.t) : morph
  const move = changed && !st.beat?.hard ? unit(st.age / Math.max(exactSpan ? 0.001 : 0.08, span)) : 1
  if (st.to !== 'blank') {
    if (move < 1 && kind === 'threadwork' && (!stage.nativeReading || previous.material===current.material)) {
      const progress = smooth(move)
      const first = illustratedLayout(kind, previous.front.grid, W / H, previous.material,stage.nativeReading)
      const next = illustratedLayout(kind, current.front.grid, W / H, current.material,stage.nativeReading)
      drawScene(g, stage, current, media, { layout: threadworkInterpolate(first, next, progress), previous, progress })
    }
    else if (move < 1 && kind === 'risograph') paintPressChange(g, stage, previous, current, media, move)
    else if (move < 1 && kind === 'foldout') paintFoldChange(g, stage, previous, current, media, move, st.index)
    else if (move < 1 && kind === 'woodland') {
      woodlandChange(g, W, H, woodland.direction, move, () => drawScene(g, stage, previous, media), () => {
        g.fillStyle = pal.paper
        g.fillRect(0, 0, W, H)
        drawScene(g, stage, current, media)
      })
    }
    else if (move < 1) {
      const progress = kind === 'comic' ? 1 - Math.pow(1 - move, 2.1) : kind === 'color' ? smooth(move * 1.12) : smooth(move)
      drawScene(g, stage, previous, media)
      g.save()
      wipeShape(g, kind, W, stageBottom, progress)
      if (kind !== 'watercolor') {
        g.strokeStyle = rgba(pal.accent, 0.32 * wave(move))
        g.lineWidth = unitPx * (kind === 'cartoon' ? 0.028 : 0.015)
        g.stroke()
      }
      g.clip()
      g.fillStyle = pal.paper
      g.fillRect(0, 0, W, stageBottom)
      drawScene(g, stage, current, media)
      g.restore()
    } else drawScene(g, stage, current, media)
  }
  // Keep paper texture and the animated wipe out of the live subtitle lane.
  const lane = rectPx(illustratedLayout(kind, current.front.grid, W / H).subtitle, W, H)
  const sx = Math.floor(lane.x), sy = Math.floor(lane.y)
  g.fillStyle = pal.paper
  g.fillRect(sx, sy, Math.ceil(lane.x + lane.w) - sx, Math.ceil(lane.y + lane.h) - sy)
  page.finish()
  g.restore()
}

