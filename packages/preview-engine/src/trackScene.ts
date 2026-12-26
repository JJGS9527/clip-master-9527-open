/**
 * 人像排版 风格24–28「头部跟踪口播」：一帧怎么画（整片效果和效果图脚本都调 paintTrackFrame，手册 3.19）。
 *
 * 一段（TScene）的画面只有三种：
 * - 主画面：整屏真人，套头部跟踪运镜（headCamera，反向跟拍人头 + 盖住画外的缩放），关键词 / 并列词入场时再小幅缩放（hostZoomAt）；
 *   层次：原画面 → 人后文字 / 头顶 MG → 抠像人像盖回 → 头两侧文字 / 字幕下 MG。
 * - 全屏 MG：风格的底 + 面板 + 演示动画。
 * - 全屏 B-roll：素材铺满，慢推。
 * 段与段之间按这一段的转场（硬切 / 推入 / 甩镜）合成，转场以换段时刻为中点。
 * 字幕最后画，在胸前（跟着人的头走），整条片子只用一种字幕排法。
 */
import { c01, cut, drawDemo, E, geoOf, plainOf, seedOf, withEnt, type Ent, type Box, type Ctx, type DemoData, type Geo, type Pen, type Pict } from './pushKit'
import { paintMedia, type E19Visual } from './editor19Media'
import { paintDirected19 } from './editor19Stage'
import { paintReading19 } from './editor19Reading'
import { speakerMargins19,trimMargins19 } from './editor19Matte'
import { filmCaption19, paintFilm19, type FilmText19 } from './editor19Film'
import { subtitle19 } from './editor19Subtitle'
import { storyShot } from './editor19Shot'
import { figure, verticalFigure } from './editor19Art'
import { drawAnyPremium } from './premiumMgAll'
import {
  applyCamera, camPoint, chestPos, lockZoomFor, chestSubExtent, headAt, headBoxOf, headCamera, headLockCamera, hostZoomAt, paintChestSub, paintTransition, placeBehind, placeList2, placeSide,
  type Camera, type Ctx2, type HeadBox, type HeadTrack, type Placed2, type TallRow
} from './trackKit'
import type { FullBg, LumFn, MgPlace, MgSpec, TrackStyle, WinSpec2 } from './trackStyles'
import { sizeFor, stagger, tall, zonesOf } from './lockKit'

export type TScene = {
  film?: number
  revision?: number
  role?: string
  visual?: E19Visual
  slots?: number[]
  shot?: number
  headline?: string
  strength?: number
  /** 段首（秒） */
  t: number
  /** 关键词 / 重点词排法 id + 词 */
  kw?: string
  words?: string[]
  /** 并列词排法 id + 各项 */
  list?: string
  items?: string[]
  /** MG：MG 表里的 id（叠加 / 全屏由 MG 表定）+ 数据 */
  mg?: string
  data?: DemoData
  /** 全屏 B-roll：素材序号（可不用，看剪辑要求；只能单独切一段全屏，主画面上不插） */
  broll?: number
  /** 全屏 MG 的底（默认按段轮流取这种风格的 fullBgs） */
  bg?: FullBg
  /** MG 放哪（默认按 MG 表；不用全屏 MG 的片子把全屏那几种改成 'below' / 'top'） */
  place?: MgPlace
  /** 主画面缩放 id（默认按段号轮流取） */
  zoom?: string
  /** 进这一段的转场 id（默认按段号轮流取；第一段没有） */
  trans?: string
  /** MG 放在小窗旁边（place = 'win'）时用哪个小窗 id（默认按段号轮流取这种风格的 wins） */
  win?: string
}
export type TrackHost = {
  /** 单独的人物格取原始画面和该时间段的固定平均框，忽略全屏运镜。 */
  sourceHead?: {x:number;y:number;w:number;h:number}
  fixedHead?: {x:number;y:number;w:number;h:number}
  fixedTile?: (ctx:CanvasRenderingContext2D,win:{x:number;y:number;w:number;h:number},room:number,circle?:boolean,progress?:number)=>void
  /** 这一帧的原画面和抠像（人形以外透明），都是素材原尺寸 */
  img: CanvasImageSource
  cut: CanvasImageSource | null
  iw: number
  ih: number
  /** 头部跟踪（画布像素，见 trackToCanvas） */
  track: HeadTrack | null
  /** 这一帧在素材里的时间（查跟踪用；默认和成片时间一样） */
  tt?: number
  /** 取景框（素材像素）：画进画布时只取这一块铺满（不给 = 整幅按铺满居中裁） */
  crop?: { sx: number; sy: number; sw: number; sh: number }
}
export type TrackFrameIn = {
  W: number
  H: number
  t: number
  style: TrackStyle
  scenes: TScene[]
  host: TrackHost | null
  pics: Array<Pict | null>
  sub: string
  /** 这句字幕出来了几秒 */
  subT: number
  /** 字幕排法 id（整条片子一种；默认风格的 subDefault） */
  subKind?: string
  subScale?: number
  subStartOpacity?: number
  subSmallScale?: number
  /** 人物叙事 相对各镜头原有的阅读位置微调，旧工程不偏移。 */
  subShiftY?: number
  filmText?: FilmText19
  /** 最后一段的段长 */
  dur?: number
  /** 文字 / MG 入场用时、出场用时（秒，默认 0.55 / 0.3） */
  inSec?: number
  outSec?: number
  /** 建离屏画布（转场合成用）；默认 OffscreenCanvas */
  mkCanvas?: (w: number, h: number) => { canvas: CanvasImageSource; ctx: Ctx }
}

const sceneAt = (scenes: TScene[], t: number): number => {
  let i = 0
  for (let k = 0; k < scenes.length; k++) if (scenes[k]!.t <= t + 1e-6) i = k
  return i
}
function drawCover(c: Ctx, img: CanvasImageSource, iw: number, ih: number, W: number, H: number, k = 1): void {
  const s = Math.max(W / iw, H / ih) * k
  c.drawImage(img, (W - iw * s) / 2, (H - ih * s) / 2, iw * s, ih * s)
}
/** 主画面：有取景框就只取那一块铺满画布（k > 1 时以画面中心再放大一点） */
function drawHost(c: Ctx, host: TrackHost, img: CanvasImageSource, W: number, H: number, k = 1): void {
  const cr = host.crop
  if (!cr) { drawCover(c, img, host.iw, host.ih, W, H, k); return }
  c.drawImage(img, cr.sx, cr.sy, cr.sw, cr.sh, (W - W * k) / 2, (H - H * k) / 2, W * k, H * k)
}
const pool = new Map<string, { canvas: CanvasImageSource; ctx: Ctx }>()
function scratch(f: TrackFrameIn, key: string, w = f.W, h = f.H): { canvas: CanvasImageSource; ctx: Ctx } {
  const id = `${key}-${w}x${h}`
  let r = pool.get(id)
  if (!r) {
    if (f.mkCanvas) r = f.mkCanvas(w, h)
    else {
      const oc = new OffscreenCanvas(w, h)
      r = { canvas: oc, ctx: oc.getContext('2d', { willReadFrequently: true }) as unknown as Ctx }
    }
    pool.set(id, r)
  }
  r.ctx.setTransform(1, 0, 0, 1, 0, 0)
  r.ctx.clearRect(0, 0, w, h)
  return r
}
/**
 * 画面亮度表：把已经画好的底（主画面 / B-roll / 压暗后的主画面）缩到 48 格宽读一次，
 * 笔按字所在位置周围 3×3 格的平均亮度决定要不要加淡阴影（手册 3.19.1：主画面偏白时文字加阴影）。
 */
function lumOf(c: Ctx, f: TrackFrameIn): LumFn {
  const src = (c as unknown as { canvas?: CanvasImageSource }).canvas
  if (!src) return null
  const gw = 48
  const gh = Math.max(8, Math.round((48 * f.H) / f.W))
  const sc = scratch(f, 'lum', gw, gh)
  let data: Uint8ClampedArray
  try {
    sc.ctx.drawImage(src, 0, 0, f.W, f.H, 0, 0, gw, gh)
    data = sc.ctx.getImageData(0, 0, gw, gh).data
  } catch {
    return null
  }
  const L = new Float32Array(gw * gh)
  for (let i = 0; i < gw * gh; i++) L[i] = (0.2126 * data[i * 4]! + 0.7152 * data[i * 4 + 1]! + 0.0722 * data[i * 4 + 2]!) / 255
  return (x, y) => {
    const cx = Math.min(gw - 1, Math.max(0, Math.floor((x / f.W) * gw)))
    const cy = Math.min(gh - 1, Math.max(0, Math.floor((y / f.H) * gh)))
    let sum = 0
    let n = 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = cx + dx
      const yy = cy + dy
      if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue
      sum += L[yy * gw + xx]!
      n++
    }
    return n ? sum / n : 0
  }
}
/** 画面里的头（套了运镜以后）：跟踪丢了 / 没有真人时放在画面上部正中 */
function screenHead(f: TrackFrameIn, cam: Camera | null): HeadBox {
  const { W, H } = f
  const S = Math.min(W, H)
  const sm = headAt(f.host?.track ?? null, f.host?.tt ?? f.t, 0.5)
  if (!sm || !cam) {
    const h = S * (H > W ? 0.24 : 0.3)
    return headBoxOf({ x: W / 2 - h * 0.4, y: H * (H > W ? 0.24 : 0.2), w: h * 0.8, h })
  }
  const a = camPoint(cam, W, H, sm.x, sm.y)
  const b = camPoint(cam, W, H, sm.x + sm.w, sm.y + sm.h)
  return headBoxOf({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) })
}
/** 演示：叙事排版 的（c 开头，premiumMg.ts）或通用的（pushKit drawDemo） */
function demo(c: Ctx, kind: MgSpec['kind'], b: Box, d: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  if (!drawAnyPremium(c, kind, b, d, p, t, pen, g)) drawDemo(c, kind as Parameters<typeof drawDemo>[1], b, d, p, t, pen, g)
}
/**
 * 竖屏全屏 MG 的铺法：先在小画布上按停稳的样子画一遍（p = 1），量出不透明的那一块；
 * 再算一个放大 + 平移，让这一块铺满「画面上沿到字幕上沿」那一整块（左右留边，最多放大 2.6 倍）。同一个 MG、同一份数据只量一次。
 */
const mgFitCache = new Map<string, { s: number; tx: number; ty: number } | null>()
function tallMgFit(f: TrackFrameIn, kind: MgSpec['kind'], box: Box, d: DemoData, pen: Pen, g: Geo, W: number, H: number, S: number): { s: number; tx: number; ty: number } | null {
  const key = `${kind}|${W}x${H}|${pen.accent}|${pen.head}|${JSON.stringify(d)}`
  const hit = mgFitCache.get(key)
  if (hit !== undefined) return hit
  const q = 0.25
  const w = Math.max(8, Math.round(W * q))
  const h = Math.max(8, Math.round(H * q))
  let out: { s: number; tx: number; ty: number } | null = null
  try {
    const r = scratch(f, 'mgfit', w, h)
    r.ctx.setTransform(q, 0, 0, q, 0, 0)
    demo(r.ctx, kind, box, d, 1, 2, pen, g)
    r.ctx.setTransform(1, 0, 0, 1, 0, 0)
    const px = r.ctx.getImageData(0, 0, w, h).data
    let x0 = w, y0 = h, x1 = -1, y1 = -1
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3]! > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
    if (x1 > x0 && y1 > y0) {
      const pad = S * 0.02
      const bb = { x: x0 / q - pad, y: y0 / q - pad, w: (x1 - x0 + 1) / q + pad * 2, h: (y1 - y0 + 1) / q + pad * 2 }
      const T = { x: S * 0.06, y: H * 0.07, w: W - S * 0.12, h: H * 0.75 - H * 0.07 }
      const s = Math.max(1, Math.min(2.6, T.w / bb.w, T.h / bb.h))
      out = { s, tx: T.x + T.w / 2 - s * (bb.x + bb.w / 2), ty: T.y + T.h / 2 - s * (bb.y + bb.h / 2) }
    }
  } catch { out = null }
  if (mgFitCache.size > 300) mgFitCache.clear()
  mgFitCache.set(key, out)
  return out
}
/**
 * 锁头风格用通用排法（风格8）时的竖屏排法（2026-12-13 用户：竖屏字不放头两边，放到头顶上方和胸前）：
 * - 关键词：第一个词一行大字（强调色），第二个词下面一行小字；
 * - 并列词：一排词居中，中间按种类夹「→」（流程）/「VS」（对照）/「·」（并列），排不下换两行；
 * 头顶那几种（at = behind、b 开头的并列词）放头顶上方，其余按段落种子在头顶上方 / 胸前二选一。入场动作用这一项自己的。
 */
function placeTallLock(k: Ctx2, words0: string[], ent: Ent, p: number, q: number, where: 'top' | 'any', mode: 'kw' | 'list' | 'flow' | 'vs', row?: TallRow): Placed2[] {
  const words = words0.filter(Boolean)
  if (!words.length) return []
  const zs = zonesOf(k)
  const z = where === 'top' ? zs.top : zs.wide
  const out: Placed2[] = []
  const one = (s: string, x: number, y: number, size: number, o: Parameters<Pen['chip']>[5], pp: number): void => {
    out.push({ behind: false, draw: (c) => withEnt(c, ent, pp, q, x, y, k.u, (r) => void k.pen.chip(c, cut(s, r), x, y, size, o)) })
  }
  if (mode === 'kw') {
    const a = words[0]!
    const b = words[1] ?? ''
    const sz = Math.min(z.h * (b ? 0.5 : 0.62), sizeFor(a, z.w * 0.92, k.S * 0.11, 0.3))
    const y = b ? z.cy - sz * 0.28 : z.cy
    one(a, k.W / 2, y, sz, { kind: 'big', align: 'center', acc: true }, stagger(p, 0, 2))
    if (b) one(b, k.W / 2, y + sz * 0.95, Math.min(sz * 0.48, sizeFor(b, z.w * 0.9, k.S * 0.06)), { kind: 'chip', align: 'center' }, stagger(p, 1, 2))
    return out
  }
  const items0 = words.slice(0, 5).map((x, i) => (row?.mark?.[i] ? `${row.mark[i]} ${x}` : x))
  const items = items0.map((x, i) => `${i === 0 && row?.open ? row.open + ' ' : ''}${x}${i === items0.length - 1 && row?.close ? ' ' + row.close : ''}`)
  const sep = row?.sep ?? (mode === 'flow' ? '→' : mode === 'vs' ? 'VS' : '·')
  const chars = (s: string): number => Array.from(plainOf(s)).length
  const rowW = (row: string[], sz: number): number => row.reduce((a, s) => a + (chars(s) + 0.4) * sz, 0) + (row.length - 1) * sz * (sep === 'VS' ? 1.6 : 1.1)
  // 一行放得下就一行，放不下拆两行（前一半 / 后一半）
  const rows: string[][] = []
  let sz = Math.min(k.S * 0.085, z.h * 0.5)
  if (rowW(items, sz) <= z.w * 0.94) rows.push(items)
  else {
    const h = Math.ceil(items.length / 2)
    rows.push(items.slice(0, h), items.slice(h))
    sz = Math.min(sz, z.h / 2.9)
  }
  sz = Math.min(sz, ...rows.map((r) => sz * ((z.w * 0.94) / Math.max(1, rowW(r, sz)))))
  let idx = 0
  const n = items.length
  rows.forEach((row, ri) => {
    const y = z.cy + (ri - (rows.length - 1) / 2) * sz * 1.45
    let x = k.W / 2 - rowW(row, sz) / 2
    row.forEach((s, j) => {
      const w = (chars(s) + 0.4) * sz
      const i = idx++
      one(s, x + w / 2, y, sz, { kind: 'big', align: 'center', acc: i === n - 1 }, stagger(p, i, n))
      x += w
      if (j < row.length - 1) {
        const ws = sz * (sep === 'VS' ? 1.6 : 1.1)
        one(sep, x + ws / 2, y, sep === 'VS' ? sz * 0.6 : sz * 0.8, { kind: 'plain', align: 'center', acc: true }, stagger(p, i + 0.5, n))
        x += ws
      }
    })
  })
  return out
}
/** paper：底是朴素背景（字幕改用 penFull） */
type Body = { reading?: boolean; head: HeadBox; onPic: boolean; subY?: number; subX?: number; paper?: boolean }
/** 一段的画面（不含转场、不含字幕） */
// 仅在换景或人物消失时保留与发言人连通的蒙版，滤掉沙发等孤立误抠。
// 用小图做连通域，外扩两格再乘回原分辨率的 alpha，不重新描头发边缘。
function speakerLayer(f:TrackFrameIn,host:TrackHost,cam:Camera,head:HeadBox,refined=false):CanvasImageSource {
  const {W,H}=f
  const pix=scratch(f,'e19-person')
  const c=pix.ctx
  c.save()
  applyCamera(c,cam,W,H)
  drawHost(c,host,host.cut!,W,H)
  c.restore()
  const w=Math.round(176*W/Math.max(W,H)),h=Math.round(176*H/Math.max(W,H))
  const mask=scratch(f,'e19-hold',w,h)
  const m=mask.ctx
  m.drawImage(pix.canvas,0,0,w,h)
  const data=m.getImageData(0,0,w,h)
  const rgba=data.data
  const start=Math.floor(head.cx*w/W)+Math.floor((head.y+head.h*.5)*h/H)*w
  if((rgba[4*start+3]??0)<88)return pix.canvas
  const seen=new Uint8Array(w*h),pending=new Int32Array(w*h)
  let end=1
  pending[0]=start;seen[start]=1
  for(let j=0;j<end;j++){
    const u=pending[j]!
    for(const v of [u-1,u+1,u-w,u+w]){
      if(v<0||v>=w*h||seen[v]||rgba[v*4+3]!<76||Math.abs(u%w-v%w)>1)continue
      pending[end++]=v;seen[v]=1
    }
  }
  if(end<w*h*.015)return pix.canvas
  const sides=refined && W>H*1.35&&head.w<W*.24
    ?speakerMargins19(rgba,w,h,head.cx*w/W,(head.y+head.h*.91)*h/H,Math.max(head.w*w/W,w*.143)):[]
  for(let i=0;i<w*h;i++)rgba[i*4+3]=seen[i]?255:0
  if(sides.length)trimMargins19(rgba,w,h,sides)
  // 沙发等背景有时在底边和衣物连成一块。只在宽幅单人口播上柔化远离肩线的边缘。
  if(W>H*1.35 && head.w<W*.24){
    const cx=head.cx*w/W
    const neck=(head.y+head.h*.91)*h/H
    const radius=Math.max(head.w*w/W,w*.143)
    for(let j=0;j<h;j++){
      const k=Math.max(0,Math.min(1,(j-neck+radius*.2)/(radius*.82)))
      const arm=radius*(.98+.57*k)
      for(let i=0;i<w;i++){
        const delta=Math.abs(i-cx)
        const idx=(j*w+i)*4+3
        const keep=Math.min(1,Math.max(0,(arm-delta)/(radius*.29)))
        if(keep<1)rgba[idx]=Math.round(rgba[idx]!*keep)
      }
    }
  }
  m.putImageData(data,0,0)
  const grow=scratch(f,'e19-dilate',w,h)
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)grow.ctx.drawImage(mask.canvas,i,j)
  c.save();c.globalCompositeOperation='destination-in'
  c.drawImage(grow.canvas,0,0,W,H);c.restore()
  return pix.canvas
}

function paintBody(c: Ctx, f: TrackFrameIn, i: number): Body {
  const { W, H } = f
  const S = Math.min(W, H)
  const g = geoOf(W, H)
  const st = f.style
  const pen = st.pen
  const scenes = f.scenes
  const s = scenes[i]!
  const next = scenes[i + 1]
  const lt = f.t - s.t
  const dur = Math.max(0.5, (next?.t ?? (st.story && f.dur ? f.dur : s.t + (f.dur ?? 6))) - s.t)
  const seed = seedOf(`${st.number}-${i}`)
  const mg0 = s.mg ? st.mgs.find((m) => m.id === s.mg) : undefined
  // 这条片子不用全屏 MG 时，编排把全屏那几种改成叠加（place 覆盖 MG 表里的默认位置）
  const mg = mg0 && s.place ? { ...mg0, place: s.place } : mg0
  // ── 主画面缩成小窗，MG 放旁边（风格6、7；不是全屏段，主画面一直在） ──
  if (mg && mg.place === 'win' && st.wins?.length) return paintWindow(c, f, i, mg)
  const pic = s.broll !== undefined ? f.pics[s.broll % Math.max(1, f.pics.length)] ?? null : null
  if(st.story && s.visual && s.slots?.length){
    const pics=s.slots.map(k=>f.pics[k]).filter((p):p is Pict=>!!p)
    const actor=f.host
    if(pics.length){
      const v=s.visual
      const camera={s:1,dx:0,dy:0,rot:0,k:1,cx:W/2,cy:H/2,head:null}
      const face=screenHead(f,v.revision===2?camera:null)
      const filmCut=!!(s.film && v.take && ['reaction','gift','location','vanish','anchor'].includes(v.take))
      const cut=filmCut&&actor?.cut&&actor.crop
        ?{img:actor.cut,iw:W,ih:H}
        :actor?.cut&&(['world','climate','vanish'].includes(s.visual.mode)||filmCut)
        ?{img:speakerLayer(f,actor,{s:1,dx:0,dy:0,rot:0,k:1,cx:W/2,cy:H/2,head:null},face,v.revision===2),iw:W,ih:H}:undefined
      if(v.revision===2){
        let raw=actor?.img
        if(actor?.crop&&(!actor.fixedTile||['prop','vanish'].includes(v.mode))){
          const shot=scratch(f,'e19-raw')
          drawHost(shot.ctx,actor,actor.img,W,H)
          raw=shot.canvas
        }
        let ghost:Pict|undefined
        if(cut&&v.mode==='vanish'&&lt>=(v.cue??.48)&&lt<=(v.cue??.48)+.64/(v.tempo??1)){
          const sil=scratch(f,'e19-memory')
          sil.ctx.save()
          sil.ctx.drawImage(cut.img,0,0,W,H)
          sil.ctx.globalCompositeOperation='source-in'
          sil.ctx.fillStyle=st.cfg.paper;sil.ctx.fillRect(0,0,W,H)
          sil.ctx.restore()
          ghost={img:sil.canvas,iw:W,ih:H}
        }
        const presenter=actor&&raw?{raw:{img:raw,iw:W,ih:H},cut,face,tile:actor.fixedTile,locked:actor.fixedHead,ghost}:undefined
        if(s.film&&v.take&&v.layout!=='split'){
          const subject=presenter&&filmCut&&actor?.crop?{...presenter,locked:actor.sourceHead??presenter.locked}:presenter
          const frame=paintFilm19(c,W,H,lt,dur,v,pics,subject)
          if(frame){
            st.setLum(lumOf(c,f))
            return {head:face,onPic:true,...frame}
          }
        }
        if(v.layout==='split'&&H>W*1.3&&presenter){
          const single=(x:TScene|undefined)=>!!x&&!x.visual&&!x.shot&&!x.mg&&!x.kw&&!x.list&&x.broll===undefined
          const center=paintReading19(c,W,H,lt,dur,v,pics,presenter,st,f.sub,single(scenes[i-1]),single(next))
          st.setLum(lumOf(c,f))
          return {head:face,onPic:true,reading:true,...center}
        }
        paintDirected19(c,W,H,lt,dur,v,pics,presenter,pen.accent)
      }else paintMedia(c,W,H,lt,dur,s.visual,pics,actor?{raw:{img:actor.img,iw:W,ih:H},cut,face}:undefined,pen.accent)
      st.setLum(lumOf(c,f))
      return {head:face,onPic:true,subY:H*(H>W?.817:.867),subX:W*.5}
    }
  }
  // ── 全屏 B-roll：直接铺满，慢推 ──
  if (pic) {
    c.save()
    drawCover(c, pic.img, pic.iw, pic.ih, W, H, 1.02 + 0.05 * c01(lt / Math.max(1, dur)))
    c.restore()
    st.setLum(lumOf(c, f))
    return { head: screenHead(f, null), onPic: true }
  }
  // ── 主画面 ──
  const host = f.host
  const hasText = Boolean(s.kw || s.list)
  const zSpec = hasText ? st.zooms.find((z) => z.id === s.zoom) ?? st.zooms[i % st.zooms.length]! : s.zoom ? st.zooms.find((z) => z.id === s.zoom) : undefined
  const z0 = zSpec ? hostZoomAt(zSpec, lt - 0.05) : { k: 1, dy: 0 }
  // 段尾 0.45 秒缩回 1：换段那一帧画面不跳
  const back = 1 - E.inOut(c01((lt - (dur - 0.45)) / 0.45))
  const zk = 1 + (z0.k - 1) * back
  const tt = host?.tt ?? f.t
  const sm = headAt(host?.track ?? null, tt, 0.5)
  // 叙事排版 风格8：跟踪点一直拉到画面中部（headLockCamera）；其余风格反向跟拍（headCamera）
  const cam = st.lock ? headLockCamera(host?.track ?? null, tt, W, H, { zoom: lockZoomFor(st.lock.zoom, W, H), x: st.lock.x, y: st.lock.y, strength: st.lock.strength, extraZoom: zk }) : headCamera(host?.track ?? null, tt, W, H, {
    amp: s.revision===2&&sm&&sm.w>W*.3 ? st.shake.amp*.34 : st.shake.amp,
    follow: st.shake.follow,
    extraZoom: zk,
    focus: sm ? { x: sm.x + sm.w / 2, y: sm.y + sm.h * 0.6 } : undefined,
    dyExtra: z0.dy * back * S
  })
  const head = screenHead(f, cam)
  // ── 全屏 MG（可不用，看剪辑要求）：MG 本身透明、不加底板；底下是主画面压暗 / 模糊，或者一块朴素背景 ──
  if (mg && mg.place === 'full') {
    const bg = s.bg ?? st.fullBgs[i % st.fullBgs.length]!
    const onHost = (bg === 'dim' || bg === 'blur') && Boolean(host)
    if (onHost && host) {
      c.save()
      if (bg === 'blur') c.filter = `blur(${(S * 0.018).toFixed(1)}px)`
      applyCamera(c, cam, W, H)
      // 模糊会把边上的透明吸进来：放大一点盖住
      drawHost(c, host, host.img, W, H, bg === 'blur' ? 1.06 : 1)
      c.restore()
      c.save()
      c.fillStyle = bg === 'blur' ? 'rgba(0,0,0,0.3)' : 'rgba(0,0,0,0.58)'
      c.fillRect(0, 0, W, H)
      c.restore()
      st.setLum(lumOf(c, f))
    } else {
      st.paintBg(c, g, bg === 'dim' || bg === 'blur' ? st.fullBgs.find((b) => b !== 'dim' && b !== 'blur') ?? 'solid' : bg, f.t)
      st.setLum(null)
    }
    const fp = onHost ? pen : st.penFull
    const m = S * 0.07
    const box = { x: m, y: m * 1.1, w: W - m * 2, h: H * (H > W ? 0.58 : 0.76) - m }
    const mgP = c01((lt - 0.1) / 1.4)
    // 锁头风格的竖屏：动画按画好的样子量出实际占的那块，放大、居中铺到字幕上面那一整块（不再挤在上面三分之一）
    if (mg.storyIndex !== undefined) {
      if (H>1.46*W && verticalFigure(c,mg.storyIndex,W,H,s.data??{},mgP,f.t,fp.accent,fp.ink,fp.head)) return {head,onPic:onHost,paper:!onHost}
      figure(c, mg.storyIndex, box, s.data ?? {}, mgP, f.t, fp.accent, fp.ink, fp.head)
      return { head, onPic: onHost, paper: !onHost }
    }
    const fit = st.lock && H > W * 1.15 ? tallMgFit(f, mg.kind, box, s.data ?? {}, fp, g, W, H, S) : null
    if (fit) { c.save(); c.translate(fit.tx, fit.ty); c.scale(fit.s, fit.s); demo(c, mg.kind, box, s.data ?? {}, mgP, f.t, fp, g); c.restore() }
    else demo(c, mg.kind, box, s.data ?? {}, mgP, f.t, fp, g)
    return { head, onPic: onHost, paper: !onHost }
  }
  // 锁头居中的风格：头两侧的字按这一段的种子定一边，整段不换边（不再每帧比哪边宽，免得字在头左右来回跳）
  // 锁头风格：竖屏头顶 / 胸前是整宽的一条、方屏头两边也比横屏宽，字号上限跟着放大（竖屏 1.25 倍、方屏 1.12 倍），线宽不变
  const kS = st.lock ? S * (H > W * 1.15 ? 1.25 : W < H * 1.3 ? 1.12 : 1) : S
  const k2: Ctx2 = { W, H, S: kS, u: S / 1080, head, pen, seed, ...(st.cfg.fitPad !== undefined ? { fit: st.cfg.fitPad } : {}), ...(st.lock ? { sideLeft: Math.floor(Math.abs(seed)) % 2 === 0 } : {}) }
  const inSec = Math.max(0.05, f.inSec ?? 0.55)
  const outSec = Math.max(0.05, f.outSec ?? 0.3)
  const textP = c01(lt / inSec)
  const textQ = c01((lt - (dur - outSec)) / outSec)
  const placed: Placed2[] = []
  const kwSpec = s.kw ? st.kws.find((k) => k.id === s.kw) ?? st.kws[0]! : undefined
  // 风格8（锁头、用通用排法）的竖屏：头两边放不下，关键词 / 并列词改放头顶上方或胸前（placeTallLock）
  const tall8 = Boolean(st.lock) && tall(k2)
  if (kwSpec && !kwSpec.draw && tall8) placed.push(...placeTallLock(k2, s.words ?? [], kwSpec.ent, textP, textQ, kwSpec.at === 'behind' ? 'top' : 'any', 'kw'))
  else if (kwSpec?.draw) placed.push(...kwSpec.draw(k2, s.words ?? [], textP, textQ, f.t))
  else if (kwSpec) placed.push(...(kwSpec.at === 'behind' ? placeBehind(k2, kwSpec.kind, s.words ?? [], kwSpec.ent, textP, textQ, lt) : placeSide(k2, kwSpec.kind, s.words ?? [], kwSpec.ent, textP, textQ, lt)))
  const listSpec = s.list ? st.lists.find((k) => k.id === s.list) ?? st.lists[0]! : undefined
  // 自己画的并列词里竖着叠的那几种（tallRow）：竖屏改一排，用这种风格自己的字体、颜色和入场
  if (listSpec?.tallRow && tall8 && (s.items ?? []).filter(Boolean).length >= 2) placed.push(...placeTallLock(k2, s.items ?? [], listSpec.ent, textP, textQ, listSpec.tallRow.top ? 'top' : 'any', listSpec.tallRow.mode ?? 'list', listSpec.tallRow))
  else if (listSpec && !listSpec.draw && tall8) placed.push(...placeTallLock(k2, s.items ?? [], listSpec.ent, textP, textQ, listSpec.kind.startsWith('b') ? 'top' : 'any', /Timeline|Numbered|bRow|Ladder|Count/.test(listSpec.kind) ? 'flow' : /Vs/.test(listSpec.kind) ? 'vs' : 'list'))
  else if (listSpec?.draw) placed.push(...listSpec.draw(k2, s.items ?? [], textP, textQ, f.t))
  else if (listSpec) placed.push(...placeList2(k2, listSpec.kind, s.items ?? [], listSpec.ent, textP, textQ, lt))
  // 叠加 MG：头顶那块在人后（被头遮一点），字幕下那块在最前
  const mgP = c01((lt - 0.15) / (1.3 * (inSec / 0.55)))
  const mgQ = textQ
  const overlay = mg && mg.place !== 'full' ? mg : undefined
  const chest = chestPos(W, H, head, st.number>=29 && st.number<=33 && !st.story && !st.lock)
  const subSize = S * (H > W ? 0.058 : 0.05) * (f.subScale ?? 1)
  /**
   * 叠加 MG 的位置（2026-12-10 用户定，手册 3.19.1 第 6 条）：
   * - 字幕的上下沿按这条片子用的字幕排法算（chestSubExtent，含放大的关键词和上下的小字）；MG 只能在字幕下沿以下或上沿以上，不能压在字幕底下；字幕不挪。
   * - 「字幕下方」只有 9:16 才有：下面放得下就放；放不下但缩小四分之一放得下就缩小放；还放不下就放到字幕上方（下巴以下到字幕上沿）；
   *   上方也不够就放头顶那一条；都不够就挑下方 / 上方大的那块、缩小四分之一放。
   * - 其他画幅（横屏、1:1、3:4）字幕下面放不了东西：放到字幕上方，不够就放到头旁边空的那一侧（下沿不超过字幕上沿）。
   * - 头顶 MG 放不下头顶时放到头旁边，同样不超过字幕上沿。
   */
  const subY = chest.y
  const subKindNow = (st.subs.find((x) => x.id === (f.subKind ?? st.subDefault)) ?? st.subs[0]!).kind
  const ext = chestSubExtent(subKindNow)
  const gap = S * 0.02
  const subTop = subY - ext.up * subSize - gap
  const subBot = subY + ext.down * subSize + gap
  const is916 = H / W >= 1.7
  const need = S * (H > W ? 0.26 : 0.3)
  const fullW = W * (H > W ? 0.86 : 0.6)
  const roomBelow = H - S * 0.025 - subBot
  const chin = head.y + head.h * 1.08
  const roomAbove = subTop - chin
  const topRoom = head.top + head.h * 0.15 - S * 0.03
  type MB = { x: number; y: number; w: number; h: number }
  const centered = (w: number, y: number, h: number): MB => ({ x: (W - w) / 2, y, w, h })
  const below = (k: number): MB => centered(fullW * k, subBot, Math.min(roomBelow, need * 1.3 * k))
  const above = (k: number): MB => { const h = Math.min(roomAbove, need * k); return centered(fullW * k, subTop - h, h) }
  const topBand = (): MB => { const w = W * (H > W ? 0.84 : 0.5); return { x: Math.min(W - S * 0.03 - w, Math.max(S * 0.03, head.cx - w / 2)), y: S * 0.03, w, h: topRoom } }
  const beside = (): MB => {
    const lw = head.x - head.w * 0.1 - S * 0.04
    const rw = W - S * 0.04 - (head.x + head.w * 1.1)
    const lft = lw >= rw
    const y0 = Math.max(S * 0.04, head.top)
    return { x: lft ? S * 0.04 : head.x + head.w * 1.1, y: y0, w: Math.max(S * 0.3, lft ? lw : rw), h: Math.max(S * 0.1, Math.min(H * 0.62, subTop - y0)) }
  }
  let mgBox: MB | null = null
  // 头顶 MG：头顶那条够高就放头顶；风格打开 mgPickBigger 时，头旁边能放得更大（按 16:10 放进去的面积大 15% 以上）就改放头旁边（叙事排版：头顶只剩一窄条时 MG 太小）
  const fitArea = (b: MB): number => { const w = Math.min(b.w, b.h * 1.6); return w * (w / 1.6) }
  if (overlay?.place === 'top') {
    const tb = topRoom >= H * 0.14 ? topBand() : null
    const bs = beside()
    mgBox = !tb ? bs : st.cfg.mgPickBigger && fitArea(bs) > fitArea(tb) * 1.15 ? bs : tb
  }
  else if (overlay && is916) {
    if (roomBelow >= need) mgBox = below(1)
    else if (roomBelow >= need * 0.75) mgBox = below(0.75)
    else if (roomAbove >= need * 0.75) mgBox = above(roomAbove >= need ? 1 : 0.75)
    else if (topRoom >= need * 0.75) mgBox = topBand()
    else mgBox = roomBelow >= roomAbove ? centered(fullW * 0.75, subBot, Math.max(S * 0.08, roomBelow)) : above(0.75)
  } else if (overlay) mgBox = roomAbove >= need * 0.75 ? above(roomAbove >= need ? 1 : 0.75) : beside()
  const drawMg = (): void => {
    if (!overlay || !mgBox || mgQ >= 1) return
    c.save()
    c.globalAlpha *= 1 - mgQ
    // 透明叠加：和主画面文字同一支笔（只有细线和淡色，字后面偏亮时笔自己加淡阴影）
    if (overlay.storyIndex !== undefined) figure(c, overlay.storyIndex, mgBox, s.data ?? {}, mgP, f.t, pen.accent, pen.ink, pen.head)
    else demo(c, overlay.kind, mgBox, s.data ?? { a: plainOf((s.words ?? []).join(' ')) }, mgP, f.t, pen, g)
    c.restore()
  }
  c.save()
  if (host) {
    c.save()
    applyCamera(c, cam, W, H)
    drawHost(c, host, host.img, W, H)
    c.restore()
    if (st.story && s.shot) {
      const isolated = host.cut && (st.number===1||st.number===9) ? speakerLayer(f,host,cam,head) : null
      storyShot(c,W,H,head,st.number,s.shot,lt,dur,pen.accent,s.headline ?? '',(ctx,cut)=>{
        if(cut&&isolated){ctx.drawImage(isolated,0,0,W,H);return}
        ctx.save()
        applyCamera(ctx,cam,W,H)
        drawHost(ctx,host,cut && host.cut ? host.cut : host.img,W,H)
        ctx.restore()
      },Boolean(host.cut),s.strength,inSec,outSec,host.fixedTile,s.revision===2)
    }
  } else pen.bg(c, g, f.t)
  st.setLum(lumOf(c, f))
  const behind = placed.filter((p) => p.behind)
  const front = placed.filter((p) => !p.behind)
  if (host?.cut && (behind.length || overlay?.place === 'top')) {
    behind.forEach((p) => p.draw(c))
    if (overlay?.place === 'top') drawMg()
    c.save()
    applyCamera(c, cam, W, H)
    drawHost(c, host, host.cut, W, H)
    c.restore()
  } else {
    behind.forEach((p) => p.draw(c))
    if (overlay?.place === 'top') drawMg()
  }
  if(st.story && H>W) {
    c.save()
    const layer=c.createLinearGradient(0,Math.max(head.y+head.h,subY-.30*S),0,H)
    layer.addColorStop(0,'rgba(9,18,34,0)')
    layer.addColorStop(.45,'rgba(9,18,34,.38)')
    layer.addColorStop(1,overlay?.place==='below'?'rgba(9,18,34,.67)':'rgba(9,18,34,.26)')
    c.fillStyle=layer;c.fillRect(0,0,W,H);c.restore()
  }
  front.forEach((p) => p.draw(c))
  if (overlay?.place === 'below') drawMg()
  c.restore()
  return { head, onPic: true, subY }
}

// ── 主画面小窗 ───────────────────────────────────────────────────────
/** 这一段的 MG（按 place 覆盖后的） */
function mgOf(st: TrackStyle, s: TScene | undefined): MgSpec | undefined {
  if (!s?.mg) return undefined
  const m = st.mgs.find((x) => x.id === s.mg)
  return m && s.place ? { ...m, place: s.place } : m
}
const isWinScene = (st: TrackStyle, s: TScene | undefined): boolean => Boolean(st.wins?.length) && mgOf(st, s)?.place === 'win'
const winOf = (st: TrackStyle, s: TScene, i: number): WinSpec2 => st.wins!.find((w) => w.id === s.win) ?? st.wins![i % st.wins!.length]!
type R = { x: number; y: number; w: number; h: number }
/** 小窗在画布上的框 */
export function winRect(w: WinSpec2, W: number, H: number): R {
  const S = Math.min(W, H)
  const [cx, cy, d] = H > W ? w.port : w.land
  const h = d * S
  const ww = w.shape === 'tall' ? h * 0.78 : h
  return { x: cx * W - ww / 2, y: cy * H - h / 2, w: ww, h }
}
/** 字幕那一条的上沿（小窗和 MG 都在它上面） */
const subBandTop = (W: number, H: number): number => H * (H > W ? 0.78 : 0.82)
/** 小窗旁边能放 MG 的最大一块（按 16:10 放进去算面积） */
export function winFree(r: R, W: number, H: number): R {
  const S = Math.min(W, H)
  const m = S * 0.05
  const bot = subBandTop(W, H) - S * 0.02
  const cands: R[] = [
    { x: m, y: m, w: r.x - m * 2, h: bot - m },
    { x: r.x + r.w + m, y: m, w: W - (r.x + r.w) - m * 2, h: bot - m },
    { x: m, y: m, w: W - m * 2, h: r.y - m * 2 },
    { x: m, y: r.y + r.h + m, w: W - m * 2, h: bot - (r.y + r.h) - m }
  ].filter((b) => b.w > S * 0.18 && b.h > S * 0.14)
  const area = (b: R): number => { const w = Math.min(b.w, b.h * 1.6); return w * (w / 1.6) }
  cands.sort((a, b) => area(b) - area(a))
  return cands[0] ?? { x: m, y: m, w: W - m * 2, h: S * 0.2 }
}
const lerpR = (a: R, b: R, e: number): R => ({ x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, w: a.w + (b.w - a.w) * e, h: a.h + (b.h - a.h) * e })
const radiusOf = (w: WinSpec2, r: R): number => (w.shape === 'circle' || w.shape === 'ring2' || w.shape === 'ticks' ? Math.min(r.w, r.h) / 2 : w.shape === 'round' ? Math.min(r.w, r.h) * 0.12 : 0)
function roundRect(c: Ctx, r: R, rad: number): void {
  const k = Math.max(0, Math.min(rad, r.w / 2, r.h / 2))
  c.beginPath()
  c.moveTo(r.x + k, r.y)
  c.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, k)
  c.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, k)
  c.arcTo(r.x, r.y + r.h, r.x, r.y, k)
  c.arcTo(r.x, r.y, r.x + r.w, r.y, k)
  c.closePath()
}
/** 小窗采用窗口自己的三帧均值。跟踪数据仅参与整屏运镜。 */
function drawHostIn(c: Ctx, f: TrackFrameIn, host: TrackHost, r: R, rad: number, w: WinSpec2, e: number): void {
  c.save()
  roundRect(c, r, rad)
  c.clip()
  const circle = w.shape === 'circle' || w.shape === 'ring2' || w.shape === 'ticks'
  if (host.fixedTile) {
    host.fixedTile(c, r, .1, circle, e)
  } else {
    // 离线效果图没有取景回调时，仍固定使用源图，不按当前帧读跟踪点。
    const k = Math.max(r.w/f.W,r.h/f.H)
    c.translate(r.x+(r.w-f.W*k)/2,r.y)
    c.scale(k,k)
    drawHost(c,host,host.img,f.W,f.H)
  }
  c.restore()
}
/** 小窗的边：都是细线，入场时跟着淡进来 */
function drawWinFrame(c: Ctx, r: R, rad: number, w: WinSpec2, pen: Pen, a: number, t: number, u: number): void {
  if (a <= 0) return
  c.save()
  c.globalAlpha *= a
  const gap = 8 * u
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  const ring = (rr: number, col: string): void => { c.strokeStyle = col; c.lineWidth = Math.max(1, 1.2 * u); c.beginPath(); c.arc(cx, cy, rr, 0, Math.PI * 2); c.stroke() }
  const box = (b: R, col: string, k = 0): void => { c.strokeStyle = col; c.lineWidth = Math.max(1, 1.2 * u); roundRect(c, b, k); c.stroke() }
  const grow = (b: R, d: number): R => ({ x: b.x - d, y: b.y - d, w: b.w + d * 2, h: b.h + d * 2 })
  switch (w.shape) {
    case 'circle': ring(r.w / 2 + gap, pen.soft); break
    case 'ring2': ring(r.w / 2 + gap, pen.accent); ring(r.w / 2 + gap * 3, pen.soft); break
    case 'ticks': {
      ring(r.w / 2 + gap, pen.soft)
      c.strokeStyle = pen.accent
      c.lineWidth = Math.max(1, 1.2 * u)
      for (let k = 0; k < 36; k++) {
        const an = (k / 36) * Math.PI * 2 + t * 0.05
        const r0 = r.w / 2 + gap * 2
        const r1 = r0 + (k % 3 === 0 ? gap * 1.6 : gap * 0.8)
        c.beginPath(); c.moveTo(cx + Math.cos(an) * r0, cy + Math.sin(an) * r0); c.lineTo(cx + Math.cos(an) * r1, cy + Math.sin(an) * r1); c.stroke()
      }
      break
    }
    case 'round': box(grow(r, gap), pen.soft, rad + gap); break
    case 'square': box(grow(r, gap), pen.soft); break
    case 'tall': box(grow(r, gap), pen.soft); c.strokeStyle = pen.accent; c.beginPath(); c.moveTo(r.x, r.y + r.h + gap * 2.5); c.lineTo(r.x + r.w * 0.3, r.y + r.h + gap * 2.5); c.stroke(); break
    case 'offset': box({ x: r.x + gap * 2, y: r.y + gap * 2, w: r.w, h: r.h }, pen.accent); break
    case 'corners': {
      const g2 = grow(r, gap)
      const L = Math.min(g2.w, g2.h) * 0.14
      c.strokeStyle = pen.accent
      c.lineWidth = Math.max(1, 1.4 * u)
      for (const [x, y, sx, sy] of [[g2.x, g2.y, 1, 1], [g2.x + g2.w, g2.y, -1, 1], [g2.x, g2.y + g2.h, 1, -1], [g2.x + g2.w, g2.y + g2.h, -1, -1]] as Array<[number, number, number, number]>) {
        c.beginPath(); c.moveTo(x + sx * L, y); c.lineTo(x, y); c.lineTo(x, y + sy * L); c.stroke()
      }
      break
    }
  }
  c.restore()
}
/** MG 在小窗旁边的一段：底（主画面压暗 / 模糊或朴素背景）→ 小窗里的主画面 → 窗边 → 标题（关键词）→ MG */
function paintWindow(c: Ctx, f: TrackFrameIn, i: number, mg: MgSpec): Body {
  const { W, H } = f
  const S = Math.min(W, H)
  const g = geoOf(W, H)
  const st = f.style
  const s = f.scenes[i]!
  const prev = f.scenes[i - 1]
  const next = f.scenes[i + 1]
  const lt = f.t - s.t
  const dur = Math.max(0.5, (next?.t ?? (st.story && f.dur ? f.dur : s.t + (f.dur ?? 6))) - s.t)
  const w = winOf(st, s, i)
  const r1 = winRect(w, W, H)
  const full: R = { x: 0, y: 0, w: W, h: H }
  // 变形：上一段不是小窗就从整屏缩进来；上一段是别的小窗就从那个窗挪过来；下一段不是小窗就在段尾放回整屏
  const MORPH = 0.6
  const pw = prev && isWinScene(st, prev) ? winOf(st, prev, i - 1) : null
  const from = pw ? winRect(pw, W, H) : full
  const same = Boolean(pw && pw.id === w.id)
  const eIn = same ? 1 : E.inOut(c01(lt / MORPH))
  const eOut = next && !isWinScene(st, next) ? E.inOut(c01((lt - (dur - 0.5)) / 0.5)) : 0
  let rect = lerpR(from, r1, eIn)
  if (eOut > 0) rect = lerpR(rect, full, eOut)
  const shapeE = (pw ? 1 : eIn) * (1 - eOut)
  const rad = radiusOf(w, rect) * shapeE
  const bg = s.bg ?? st.fullBgs[i % st.fullBgs.length]!
  const host = f.host
  const onHost = (bg === 'dim' || bg === 'blur') && Boolean(host)
  // ① 底
  if (onHost && host) {
    c.save()
    // 压暗也带一点虚：底下那张脸太清楚，会跟窗里的脸和旁边的 MG 抢
    const blurPx = (bg === 'blur' ? S * 0.02 : S * 0.006) * ((pw ? 1 : eIn) * (1 - eOut))
    if (blurPx > 0.3) c.filter = `blur(${blurPx.toFixed(1)}px)`
    drawHost(c, host, host.img, W, H, bg === 'blur' ? 1.08 : 1)
    c.restore()
    c.save()
    c.fillStyle = bg === 'blur' ? 'rgba(0,0,0,0.34)' : 'rgba(0,0,0,0.72)'
    c.globalAlpha *= (pw ? 1 : eIn) * (1 - eOut)
    c.fillRect(0, 0, W, H)
    c.restore()
  } else {
    st.paintBg(c, g, bg === 'dim' || bg === 'blur' ? st.fullBgs.find((b) => b !== 'dim' && b !== 'blur') ?? 'solid' : bg, f.t)
  }
  // ② 小窗里的主画面（变形中途还是同一张画面，只是窗在缩）
  if (host) drawHostIn(c, f, host, rect, rad, w, (pw ? 1 : eIn) * (1 - eOut))
  st.setLum(onHost ? lumOf(c, f) : null)
  const pen = onHost ? st.pen : st.penFull
  // ③ 窗边
  drawWinFrame(c, rect, rad, w, pen, c01((pw ? 1 : eIn) * 1.2 - 0.2) * (1 - eOut), f.t, S / 1080)
  // ④ 旁边：标题（关键词）+ MG
  const inSec = Math.max(0.05, f.inSec ?? 0.55)
  const outSec = Math.max(0.05, f.outSec ?? 0.3)
  // 放回整屏时主画面会盖过旁边，MG 要在窗放大前先退干净
  const q = Math.max(c01((lt - (dur - outSec)) / outSec), c01(eOut * 3))
  let box = winFree(r1, W, H)
  const words = (s.words ?? []).filter(Boolean)
  if (words.length) {
    const size = Math.min(box.h * 0.13, (box.w * 0.9) / Math.max(3, Array.from(words.join(' ')).length * 1.15))
    const tp = c01((lt - (same ? 0.05 : MORPH * 0.9)) / inSec)
    if (tp > 0 && q < 1) {
      c.save()
      c.globalAlpha *= c01(tp * 2) * (1 - q)
      pen.chip(c, words.join(' '), box.x + box.w * 0.02, box.y + size * 0.7 + (1 - E.out(tp)) * size * 0.4, size, { kind: 'big', align: 'left', acc: true })
      c.restore()
    }
    box = { x: box.x, y: box.y + size * 1.7, w: box.w, h: box.h - size * 1.7 }
  }
  // 从整屏缩进来时，等窗缩到位再画 MG，免得 MG 压在还没缩完的大画面上
  const mgStart = same ? 0.15 : MORPH
  const mgP = c01((lt - mgStart) / (1.3 * (inSec / 0.55)))
  if (q < 1 && lt >= mgStart) {
    c.save()
    c.globalAlpha *= 1 - q
    demo(c, mg.kind, box, s.data ?? {}, mgP, f.t, pen, g)
    c.restore()
  }
  // 字幕：横屏在底部正中；竖屏在小窗下面（不压 MG）
  const head = headBoxOf({ x: rect.x + rect.w * 0.35, y: rect.y + rect.h * 0.2, w: rect.w * 0.3, h: rect.h * 0.4 })
  const subY = H > W ? H * 0.86 : H * 0.9
  return { head, onPic: onHost, subY, subX: W / 2, paper: !onHost }
}
/** 正在进行的转场：换段时刻 ± 转场时长的一半 */
function transAt(f: TrackFrameIn): { j: number; p: number } | null {
  const st = f.style
  for (let j = 1; j < f.scenes.length; j++) {
    const s = f.scenes[j]!
    const spec = st.trans.find((x) => x.id === s.trans) ?? st.trans[(j - 1) % st.trans.length]!
    if (spec.kind === 'cut' || spec.dur <= 0) continue
    // 进出小窗那一下由小窗自己变形（缩进去 / 放回整屏），不再叠推入 / 甩镜
    if (isWinScene(st, s) || isWinScene(st, f.scenes[j - 1])) continue
    if(st.story && (s.visual?.layout==='split'||f.scenes[j-1]?.visual?.layout==='split'))continue
    const a = s.t - spec.dur / 2
    if (f.t >= a && f.t < a + spec.dur) return { j, p: (f.t - a) / spec.dur }
  }
  return null
}
export function paintTrackFrame(c: Ctx, f0: TrackFrameIn): void {
  const f: TrackFrameIn = { ...f0, scenes: f0.scenes.length ? f0.scenes : [{ t: 0 }] }
  const { W, H } = f
  const S = Math.min(W, H)
  const st = f.style
  const tr = transAt(f)
  let body: Body
  c.save()
  if (tr) {
    const s = f.scenes[tr.j]!
    const spec = st.trans.find((x) => x.id === s.trans) ?? st.trans[(tr.j - 1) % st.trans.length]!
    const A = scratch(f, 'a')
    const B = scratch(f, 'b')
    // 前半段（换段前）b 那段还没开始：按它的段首画；后半段 a 那段已结束：按它的段尾画
    const fa: TrackFrameIn = { ...f, t: Math.min(f.t, s.t - 1e-3) }
    const fb: TrackFrameIn = { ...f, t: Math.max(f.t, s.t) }
    paintBody(A.ctx, fa, tr.j - 1)
    const bb = paintBody(B.ctx, fb, tr.j)
    if ((st.number===30 || [32,33].includes(st.number)&&(spec.from==='top'||spec.from==='bottom')) && !st.story && !s.trans && spec.kind==='push') {
      // 暖色手札的自动过渡只换墨层，不把同一说话人上下堆叠。显式指定的转场保持原样。
      c.drawImage(A.canvas,0,0,W,H)
      c.save(); c.globalAlpha*=tr.p*tr.p*(3-2*tr.p); c.drawImage(B.canvas,0,0,W,H); c.restore()
    } else paintTransition(c, W, H, spec, tr.p, A.canvas, B.canvas, S / 1080)
    body = bb
  } else {
    body = paintBody(c, f, sceneAt(f.scenes, f.t))
  }
  // 字幕：胸前，整条片子一种排法
  const subSpec = st.subs.find((x) => x.id === (f.subKind ?? st.subDefault)) ?? st.subs[0]!
  const subPos = (() => {
    const cp=chestPos(W,H,body.head,st.number>=29 && st.number<=33 && !st.story && !st.lock)
    const pos=body.subY!==undefined?{x:body.subX??cp.x,y:body.subY}:cp
    if(!st.story||!f.subShiftY)return pos
    const margin=Math.min(H*.21,Math.max(H*.058,S*.095*(f.subScale??1)))
    return {x:pos.x,y:Math.min(H-margin,Math.max(margin,pos.y+H*f.subShiftY))}
  })()
  const current=f.scenes[sceneAt(f.scenes,f.t)]!
  if(st.story&&current.film&&!subSpec.draw&&(!f.subKind||f.subKind===st.subDefault)&&
    filmCaption19(c,W,H,current.film,f.sub,f.subT,subPos,f.subScale??1,!!body.paper,!!body.reading,f.filmText)){
    c.restore();return
  }
  const handled=st.story&&current.revision===2&&!subSpec.draw&&subtitle19(c,W,H,st,subSpec.kind,f.sub,f.subT,subPos,f.subScale??1,!!body.reading,!!body.paper,current.role)
  if(handled){c.restore();return}
  if (subSpec.draw) { if (f.sub) subSpec.draw(c, { W, H, S, pen: body.paper ? st.penFull : st.pen, text: f.sub, st: f.subT, x: subPos.x, y: subPos.y, scale: f.subScale ?? 1, t: f.t }) }
  else paintChestSub(c, W, H, S, body.paper ? st.penFull : st.pen, subSpec.kind, f.sub, f.subT, subPos, f.subScale ?? 1, (st.number===29||st.number===32) && !st.story, f.subStartOpacity, f.subSmallScale)
  c.restore()
}
