/**
 * 宣传展示 风格47「软件教程」的元件：
 * - 视频效果 fx-eb6-tutcam（挂在录屏片段上）：镜头 —— 按录屏轨迹推近、平移、拉回（只改整层变换，录屏从原画面取样，放大后字照样清楚）；
 * - 动效 eb6t-frame（录屏上面一条轨）：画框外的壁纸、画框投影、光标、点击波纹、按键、高亮框、选文件示意窗、拖动缩略卡、课时标签；
 * - 动效 eb6t-card：整屏卡片（系列片头 / 课时开场 / 本课小结）。
 * 几何和时间都在 fxEb6TutorialKit.ts（tutLayout）：录屏层和叠层用同一套，所以光标、高亮框和界面严丝合缝。
 */
import type { MotionAssetDef, MotionCategory } from './motion'
import type { ObjectDescriptor } from './objectLayers'
import type { MotionParamDef, MotionValues } from './motionParams'
import type { Eb3EffectDef } from './fxEb3'
import { FRUIT_POP } from './eb6FruitPop'
import { DEMO_CHAT, DEMO_PAIR, DEMO_GUIDE, DEMO_CLICK } from './eb6Demo'
import { FRUIT_TITLE } from './eb6FruitTitle'
import { motion, type M } from './motionLib/kit'
import { B, C, R, Sel, T } from './fxWgKit'
import {
  WALLPAPERS,
  cursorAt,
  fitText,
  homeFrame,
  paintBadge,
  paintCursor,
  paintFrameSurround,
  paintHalo,
  paintHighlight,
  paintKeycaps,
  paintRipple,
  paintWallpaper,
  parseTutTrack,
  rrect,
  tutLayerTransform,
  tutLayout,
  uiFont,
  wallTone,
  type TutLayout,
  type TutTrack
} from './fxEb6TutorialKit'

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v)
const c01 = (v: number): number => clamp(v, 0, 1)
const easeOut = (t: number): number => 1 - Math.pow(1 - c01(t), 3)

export const TUT_CAT: MotionCategory = 'tutorial'

const hidden = (p: MotionParamDef): MotionParamDef => ({ ...p, hidden: true })
const P_TRACK = hidden(T('track', '录屏轨迹（工具写的 JSON）', ''))
const P_AT = hidden(R('at', '录屏第几秒对着这一段的开头', 'anim', 0, 36000, 0.01, 0))
const P_WALL = Sel('wallpaper', '壁纸', 'look', 'aurora', WALLPAPERS)
const P_ACCENT = C('accent', '强调色', '#3b82f6')

// ── 镜头效果 fx-eb6-tutcam ──────────────────────────────────────────

export const TUTCAM_ID = 'fx-eb6-tutcam'
export const EB6TUT_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: TUTCAM_ID,
    name: '宣传展示·软件教程镜头（录屏按操作推近 / 平移 / 拉回；配合动效「软件教程·画框与光标」）',
    category: 'eb3',
    durationFrames: 300,
    params: [P_TRACK, P_AT]
  }
]
export const EB6TUT_IDS: ReadonlySet<string> = new Set([TUTCAM_ID])

type CamItem = { id: string; time?: number; frameSec?: number }
type CamFrame = { box: { x: number; y: number; w: number; h: number }; width: number; height: number }

/** Each camera ramp owns the following hold, up to the next authored move.
 * The home view is kept alive so hiding a move restores the wide composition. */
export function tutorialCameraElements(v:MotionValues,total:number,fps:number):ObjectDescriptor[] {
  const track=parseTutTrack(String(v.track ?? ''))
  if (!track.cam.length) return []
  const at=Number(v.at ?? 0)
  const out:ObjectDescriptor[]=[{key:'tc-home',kind:'camera',name:'录屏基础取景',children:[]}]
  const start=(t:number)=>Math.max(0,Math.min(total,Math.ceil((t-at)*fps-.00001)))
  track.cam.forEach((k,i)=>{
    const startFrame=start(k.t0)
    const endFrame=track.cam[i+1]?start(track.cam[i+1].t0):total
    if(startFrame>=endFrame)return
    const last=i?track.cam[i-1].z:1
    const action=k.z>last?'推近':k.z<last?'拉回':'平移'
    out.push({key:'tc-move/'+i,kind:'camera',name:action+' · '+k.z.toFixed(2)+' 倍',children:[],startFrame,endFrame})
  })
  return out
}

/** 供录屏层的 foldTransform 计算该帧的位移和缩放，无匹配版面时返回 null。 */
export function tutCamTransform(item: CamItem, values: MotionValues, frame: CamFrame | undefined): { x: number; y: number; scale: number } | null {
  if (item.id !== TUTCAM_ID || !frame || frame.width <= 0 || frame.height <= 0 || frame.box.w <= 0) return null
  const track = parseTutTrack(values.track)
  const at = typeof values.at === 'number' ? values.at : Number(values.at) || 0
  // 和画框 / 光标那一层（eb6t-frame，按帧起点 localFrame / fps 取时间）同一个时刻：
  // 原来多加了半帧，推近 / 平移时录屏比画框、光标、高亮框超前半帧，快的时候差出几十像素，光标看着在按钮上来回晃
  const t = at + Math.max(0, item.time ?? 0)
  return tutLayerTransform(track, frame.width, frame.height, frame.box, t, String(values.__objectState ?? ''),at)
}

// ── 叠层 eb6t-frame ────────────────────────────────────────────────

/** 「选择文件」示意窗：标题栏 + 文件列表，选中的行亮起，右下角「打开」 */
function paintPicker(c: CanvasRenderingContext2D, W: number, H: number, lay: TutLayout, p: NonNullable<TutTrack['pick']>[number], t: number, accent: string): void {
  const age = t - p.t0
  const life = p.t1 - p.t0
  if (age < 0 || age > life) return
  const kin = easeOut(age / 0.25)
  const a = c01(age / 0.15) * (1 - c01((age - (life - 0.22)) / 0.22))
  const at = lay.map(p.x, p.y)
  const fs = H * 0.019 * Math.min(1.35, Math.sqrt(lay.z))
  const rowH = fs * 2.1
  const w = fs * 21
  const h = rowH * (p.files.length + 1) + fs * 4.6
  const x = clamp(at.x, fs, W - w - fs)
  const y = clamp(at.y + fs * 0.8, fs, H - h - fs)
  c.save()
  c.globalAlpha *= a
  c.translate(x + w / 2, y)
  c.scale(0.94 + 0.06 * kin, 0.94 + 0.06 * kin)
  c.translate(-(x + w / 2), -y)
  c.shadowColor = 'rgba(0,0,0,0.45)'
  c.shadowBlur = fs * 1.6
  c.shadowOffsetY = fs * 0.4
  rrect(c, x, y, w, h, fs * 0.6)
  c.fillStyle = '#23252b'
  c.fill()
  c.shadowColor = 'rgba(0,0,0,0)'
  c.font = uiFont(fs, 700)
  c.fillStyle = '#e8eaef'
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  c.fillText('选择要导入的素材', x + fs, y + rowH * 0.62)
  // 选中哪几行：按时间一行行点亮
  const sel = p.sel ?? p.files.map((_, i) => i)
  p.files.forEach((name, i) => {
    const ry = y + rowH * (i + 1.25)
    const order = sel.indexOf(i)
    const on = order >= 0 && age > 0.35 + order * 0.22
    if (on) {
      rrect(c, x + fs * 0.5, ry, w - fs, rowH * 0.9, fs * 0.3)
      c.fillStyle = 'rgba(59,130,246,0.32)'
      c.fill()
    }
    const video = /\.(mp4|mov|webm|mkv|avi)$/i.test(name)
    rrect(c, x + fs, ry + rowH * 0.2, fs * 1.1, rowH * 0.5, fs * 0.15)
    c.fillStyle = video ? '#8b5cf6' : /\.(mp3|wav|m4a|flac)$/i.test(name) ? '#10b981' : '#f59e0b'
    c.fill()
    c.fillStyle = '#d7dae2'
    c.font = uiFont(fs * 0.92, 500)
    c.fillText(fitText(c, name, w - fs * 4), x + fs * 2.6, ry + rowH * 0.46)
  })
  const bw = fs * 5
  const bh = rowH * 0.95
  const press = c01((age - (life - 0.6)) / 0.12)
  rrect(c, x + w - bw - fs, y + h - bh - fs * 0.8, bw, bh, fs * 0.3)
  c.fillStyle = press > 0 ? '#2563eb' : accent
  c.fill()
  c.fillStyle = '#fff'
  c.font = uiFont(fs, 700)
  c.textAlign = 'center'
  c.fillText('打开', x + w - bw / 2 - fs, y + h - bh / 2 - fs * 0.8)
  c.restore()
}

/** 拖动中的素材：一张小缩略卡跟在光标右下 */
function paintDragCard(c: CanvasRenderingContext2D, H: number, x: number, y: number, label: string, kind: string, age: number, life: number): void {
  if (age < 0 || age > life) return
  const a = c01(age / 0.12) * (1 - c01((age - (life - 0.1)) / 0.1))
  const fs = H * 0.017
  const w = fs * 9
  const h = fs * 6
  c.save()
  c.globalAlpha *= a * 0.92
  c.translate(x + fs * 1.2, y + fs * 1.4)
  c.rotate(-0.04)
  c.shadowColor = 'rgba(0,0,0,0.4)'
  c.shadowBlur = fs
  rrect(c, 0, 0, w, h, fs * 0.5)
  const g = c.createLinearGradient(0, 0, w, h)
  g.addColorStop(0, kind === 'audio' ? '#10b981' : '#6366f1')
  g.addColorStop(1, kind === 'audio' ? '#065f46' : '#1e1b4b')
  c.fillStyle = g
  c.fill()
  c.shadowColor = 'rgba(0,0,0,0)'
  c.fillStyle = 'rgba(0,0,0,0.45)'
  c.fillRect(0, h - fs * 1.8, w, fs * 1.8)
  c.fillStyle = '#fff'
  c.font = uiFont(fs * 0.85, 600)
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  c.fillText(fitText(c, label, w - fs), fs * 0.5, h - fs * 0.9)
  c.restore()
}

/** Emit independent editable tracks in the same order as drawFrame and drawCard. */
export function tutorialParts(id:string, v:Record<string,unknown>, duration:number) {
  const out: { part:string; label:string; start:number; end:number; lane:string; row?:number }[]=[]
  const add=(part:string,label:string,start=0,end=duration,lane=part,row?:number)=>out.push({part,label,start,end,lane,row})
  if(id==='eb6t-frame') {
    const track=parseTutTrack(String(v.track ?? ''))
    const at=Number(v.at ?? 0)
    add('wall','画框与投影')
    track.hl?.forEach((h,i)=>add('hl'+i,h.label || '高亮框',h.t0-at,h.t1-at,'hl',i))
    track.pick?.forEach((p,i)=>add('pick'+i,'选择文件',p.t0-at,p.t1-at,'pick',i))
    if(v.ripple!==false)track.clk?.forEach(([t],i)=>add('clk'+i,'点击波纹',t-at,t-at+.5,'clk',i))
    track.drag?.forEach((d,i)=>add('drag'+i,d.label || '拖动素材',d.t0-at,d.t1-at,'drag',i))
    if(track.cur?.length) {
      const segments=track.cur
      const first=segments[0].t0-at
      if(first>0)add('cursor','光标 · 起点',0,first,'cursor')
      segments.forEach((c,i)=>add('cursor','光标移动 '+(i+1),c.t0-at,segments[i+1]?segments[i+1].t0-at:duration,'cursor',i))
    } else if(v.halo!==false && track.pts?.length)add('cursor','光圈')
    if(v.keys!==false)track.keys?.forEach(([t,label],i)=>add('key'+i,label,t-at,t-at+1.5,'key',i))
    if(v.badge!==false)track.steps?.forEach((step,i)=>add('badge'+i,step.title || '课时标签',step.t0-at,step.t1-at,'badge',i))
  } else if(id==='eb6t-card') {
    const items=listOf(String(v.items ?? ''))
    add('paper','壁纸')
    add('heading',String(v.kind==='series'?v.kicker:v.head)||'课时标签')
    if(v.title)add('title',String(v.title))
    if(v.sub)add('sub',String(v.sub))
    if(v.kind!=='series' && items.length)add('panel','清单底板')
    items.forEach((item,i)=>add('row'+i,item,0,duration,'row',i))
  }
  return out
}

function drawFrame(m: M): void {
  const c = m.c
  const W = m.w
  const H = m.h
  const track = parseTutTrack(m.s('track', ''))
  const t = m.n('at', 0) + m.t
  const wall = m.s('wallpaper', 'aurora')
  const accent = m.s('accent', '#3b82f6')
  const lay = tutLayout(track, W, H, t,m.s('__cameraState',''),m.n('at',0))
  const part=m.s('__elementPart','')
  const show=(key:string)=>!part || key===part
  if (show('wall')) paintFrameSurround(c, W, H, lay, wall, t, m.b('shadow', true))
  // 画框里面的东西裁在画框里（推近后伸出画框的高亮框、示意窗不盖到壁纸上）
  c.save()
  rrect(c, lay.frame.x, lay.frame.y, lay.frame.w, lay.frame.h, lay.radius)
  c.clip()
  for (const [index,h] of (track.hl ?? []).entries()) {
    if(!show('hl'+index))continue
    if (t < h.t0 - 0.05 || t > h.t1 + 0.05) continue
    const p0 = lay.map(h.x, h.y)
    const p1 = lay.map(h.x + h.w, h.y + h.h)
    paintHighlight(c, W, H, { x: p0.x, y: p0.y, w: p1.x - p0.x, h: p1.y - p0.y }, t - h.t0, h.t1 - h.t0, accent, h.label ?? '', t)
  }
  for (const [i,p] of (track.pick ?? []).entries()) if(show('pick'+i)) paintPicker(c, W, H, lay, p, t, accent)
  c.restore()
  const cur = cursorAt(track, t)
  const size = H * 0.03 * clamp(Math.sqrt(lay.z), 1, 1.5) * m.n('cursorSize', 1)
  if (cur.visible) {
    const p = lay.map(cur.x, cur.y)
    if (m.b('ripple', true))
      for (const [index,k] of (track.clk ?? []).entries()) {
        if(!show('clk'+index))continue
        if (t < k[0] || t > k[0] + 0.5) continue
        const q = lay.map(k[1], k[2])
        paintRipple(c, q.x, q.y, size, t - k[0], accent, k[3])
      }
    for (const [i,d] of (track.drag ?? []).entries()) if(show('drag'+i)) paintDragCard(c, H, p.x, p.y, d.label, d.kind ?? 'video', t - d.t0, d.t1 - d.t0)
    if (show('cursor') && track.cur?.length) paintCursor(c, p.x, p.y, size, cur.press)
    else if (show('cursor') && m.b('halo', true)) paintHalo(c, p.x, p.y, size)
  }
  if (m.b('keys', true)) for (const [i,[kt, label]] of (track.keys ?? []).entries()) if(show('key'+i)) paintKeycaps(c, label, W / 2, H * 0.83, H, t - kt, 1.5)
  if (m.b('badge', true) && (!part || (part.startsWith('badge') && track.steps?.findIndex(s=>t>=s.t0 && t<s.t1)===Number(part.slice(5))))) paintBadge(c, W, H, track, lay, t, wall, accent)
}

/** 光标 / 点击波纹 / 按键 / 课时标签 / 高亮色都画在录屏轨迹上：工具还没写轨迹时这些拖了没反应（2026-11-28 参数体检） */
const ON_TRACK = { key: 'track', not: [''] }
const FRAME_PARAMS: MotionParamDef[] = [
  P_TRACK,
  P_AT,
  P_WALL,
  { ...P_ACCENT, when: [ON_TRACK] },
  { ...R('cursorSize', '光标大小', 'look', 0.6, 1.8, 0.05, 1), when: [ON_TRACK] },
  { ...B('ripple', '点击波纹', 'look', true), when: [ON_TRACK] },
  { ...B('keys', '按键提示', 'look', true), when: [ON_TRACK] },
  B('shadow', '画框投影', 'look', true),
  { ...B('badge', '课时标签', 'look', true), when: [ON_TRACK] },
  { ...B('halo', '手动录屏：光标光圈', 'look', true), when: [ON_TRACK] }
]

// ── 整屏卡片 eb6t-card ─────────────────────────────────────────────

const listOf = (raw: string): string[] =>
  raw
    .split(/\s*[|\n]\s*/)
    .map((s) => s.trim())
    .filter(Boolean)

/** 「分割视频：S」→ ['分割视频', 'S'] */
const splitKey = (s: string): [string, string] => {
  const i = s.search(/[：:]/)
  return i < 0 ? [s, ''] : [s.slice(0, i).trim(), s.slice(i + 1).trim()]
}

function drawCard(m: M): void {
  const c = m.c
  const W = m.w
  const H = m.h
  const kind = m.s('kind', 'lesson')
  const wall = m.s('wallpaper', 'aurora')
  const accent = m.s('accent', '#3b82f6')
  const tone = wallTone(wall)
  const T = m.T
  // 盖满整个画面（下面是录屏，卡片期间录屏在等）
  c.save()
  c.globalAlpha *= c01(m.t / 0.2) * (1 - m.X)
  const part=m.s('__elementPart','')
  const show=(key:string)=>!part || key===part
  if(show('paper')) paintWallpaper(c, W, H, wall, m.t)
  const kin = easeOut(T / 0.55)
  c.translate(0, (1 - kin) * H * 0.04)
  c.globalAlpha *= c01(T / 0.3)
  const S = Math.min(W, H)
  const portrait = H > W * 1.08
  const cx = W / 2
  const title = m.s('title', '')
  const sub = m.s('sub', '')
  const items = listOf(m.s('items', ''))
  const cardW = portrait ? W * 0.86 : W * 0.62
  // 整块内容在画面里上下居中（略偏上，下面留给字幕）
  const seriesCols = portrait ? 1 : Math.min(Math.max(1, items.length), 4)
  const contentH =
    kind === 'series'
      ? S * 0.3 + (items.length ? Math.ceil(items.length / seriesCols) * S * 0.103 : 0)
      : S * (m.s('sub', '') ? 0.25 : 0.2) + (items.length ? S * 0.07 * items.length + S * 0.05 : 0)
  const top = Math.max(H * 0.1, (H - contentH) / 2 - H * 0.03)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  if (kind === 'series') {
    // 系列的第二集：目录从第 4 课编起
    const first = Math.max(1, Math.round(m.n('first', 1)))
    c.fillStyle = accent
    c.font = uiFont(S * 0.03, 700)
    if(show('heading')) c.fillText(m.s('kicker', '软件教程'), cx, top)
    c.fillStyle = tone.ink
    c.font = uiFont(S * 0.085, 800)
    if(show('title')) c.fillText(fitText(c, title, W * 0.88), cx, top + S * 0.11)
    if (sub && show('sub')) {
      c.fillStyle = tone.sub
      c.font = uiFont(S * 0.032, 500)
      c.fillText(fitText(c, sub, W * 0.86), cx, top + S * 0.2)
    }
    // 课程目录：一排编号小卡
    const n = items.length
    if (n) {
      const cols = portrait ? 1 : Math.min(n, 4)
      const gw = portrait ? W * 0.8 : Math.min(W * 0.2, (W * 0.86) / cols - S * 0.02)
      const gh = S * 0.085
      const gap = S * 0.018
      const x0 = cx - (cols * gw + (cols - 1) * gap) / 2
      const y0 = top + S * 0.3
      items.forEach((it, i) => {
        if(!show('row'+i))return
        const k = easeOut((T - 0.35 - i * 0.12) / 0.4)
        if (k <= 0) return
        const col = i % cols
        const row = Math.floor(i / cols)
        const x = x0 + col * (gw + gap)
        const y = y0 + row * (gh + gap) + (1 - k) * S * 0.02
        c.save()
        c.globalAlpha *= k
        rrect(c, x, y, gw, gh, S * 0.014)
        c.fillStyle = tone.dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.78)'
        c.fill()
        c.fillStyle = accent
        c.font = uiFont(S * 0.026, 800)
        c.textAlign = 'left'
        c.fillText(String(first + i).padStart(2, '0'), x + S * 0.018, y + gh / 2)
        c.fillStyle = tone.ink
        c.font = uiFont(S * 0.024, 600)
        c.fillText(fitText(c, it, gw - S * 0.08), x + S * 0.062, y + gh / 2)
        c.restore()
      })
    }
  } else {
    const n = m.s('n', '')
    const head = m.s('head', '') || (kind === 'summary' ? '本课小结' : `第 ${n || 1} 课`)
    // 左上一枚强调色标签 + 大标题
    c.font = uiFont(S * 0.03, 800)
    const tw = c.measureText(head).width + S * 0.04
    const bh = S * 0.055
    rrect(c, cx - tw / 2, top - bh / 2, tw, bh, bh * 0.3)
    c.fillStyle = accent
    if(show('heading')) c.fill()
    c.fillStyle = '#fff'
    if(show('heading')) c.fillText(head, cx, top + S * 0.002)
    c.fillStyle = tone.ink
    c.font = uiFont(S * 0.074, 800)
    if(show('title')) c.fillText(fitText(c, title, W * 0.88), cx, top + S * 0.1)
    if (sub && show('sub')) {
      c.fillStyle = tone.sub
      c.font = uiFont(S * 0.03, 500)
      c.fillText(fitText(c, sub, W * 0.86), cx, top + S * 0.175)
    }
    if (items.length) {
      const rowH = S * 0.07
      const y0 = top + S * (sub ? 0.25 : 0.2)
      const boxH = rowH * items.length + S * 0.05
      const x0 = cx - cardW / 2
      rrect(c, x0, y0, cardW, boxH, S * 0.018)
      c.fillStyle = tone.dark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.72)'
      if(show('panel')) c.fill()
      if (show('panel') && kind === 'lesson') {
        c.fillStyle = tone.sub
        c.font = uiFont(S * 0.022, 600)
        c.textAlign = 'left'
        c.fillText('这一课你会学到', x0 + S * 0.03, y0 - S * 0.025)
      }
      items.forEach((it, i) => {
        if(!show('row'+i))return
        const k = easeOut((T - 0.4 - i * 0.16) / 0.4)
        if (k <= 0) return
        const [text, key] = splitKey(it)
        const y = y0 + S * 0.025 + rowH * (i + 0.5)
        c.save()
        c.globalAlpha *= k
        c.translate((1 - k) * S * 0.02, 0)
        // 勾（小结）/ 圆点编号（课时）
        c.beginPath()
        c.arc(x0 + S * 0.045, y, S * 0.017, 0, Math.PI * 2)
        c.fillStyle = accent
        c.fill()
        c.strokeStyle = '#fff'
        c.lineWidth = Math.max(1.5, S * 0.004)
        c.lineCap = 'round'
        c.lineJoin = 'round'
        if (kind === 'summary') {
          c.beginPath()
          c.moveTo(x0 + S * 0.037, y)
          c.lineTo(x0 + S * 0.043, y + S * 0.007)
          c.lineTo(x0 + S * 0.054, y - S * 0.007)
          c.stroke()
        } else {
          c.fillStyle = '#fff'
          c.font = uiFont(S * 0.019, 800)
          c.textAlign = 'center'
          c.fillText(String(i + 1), x0 + S * 0.045, y + S * 0.001)
        }
        c.fillStyle = tone.ink
        c.font = uiFont(S * 0.03, 600)
        c.textAlign = 'left'
        c.fillText(fitText(c, text, cardW - S * (key ? 0.32 : 0.12)), x0 + S * 0.08, y)
        if (key) {
          c.font = uiFont(S * 0.024, 700)
          const kw = c.measureText(key).width + S * 0.03
          const kh = S * 0.045
          const kx = x0 + cardW - kw - S * 0.03
          rrect(c, kx, y - kh / 2, kw, kh, kh * 0.22)
          c.fillStyle = tone.dark ? 'rgba(0,0,0,0.45)' : 'rgba(20,22,28,0.88)'
          c.fill()
          c.fillStyle = '#fff'
          c.textAlign = 'center'
          c.fillText(key, kx + kw / 2, y + S * 0.001)
        }
        c.restore()
      })
    }
  }
  c.restore()
}

const CARD_PARAMS: MotionParamDef[] = [
  Sel('kind', '哪种卡片', 'text', 'lesson', [
    ['series', '系列片头（大标题 + 课程目录）'],
    ['lesson', '课时开场（第 N 课 + 这一课学什么）'],
    ['summary', '本课小结（要点 + 快捷键）']
  ]),
  { ...T('n', '第几课', '1'), when:[{key:'kind',is:['lesson']},{key:'head',is:['']}] },
  { ...R('first', '系列片头：目录从第几课编号', 'text', 1, 99, 1, 1), when:[{key:'kind',is:['series']},{key:'items',not:['']}] },
  { ...T('head', '顶上小标签（空 = 第 N 课 / 本课小结）', ''), when:[{key:'kind',not:['series']}] },
  { ...T('kicker', '片头小字', '软件教程'), when:[{key:'kind',is:['series']}] },
  T('title', '标题', '导入素材'),
  T('sub', '副标题（空 = 不要）', ''),
  T('items', '条目（| 分开；小结里「文字：快捷键」）', '把视频导进素材库|拖到时间线上|看一眼预览'),
  P_WALL,
  P_ACCENT
]

export const EB6TUT_MOTIONS: MotionAssetDef[] = [
  motion({
    id: 'eb6t-frame',
    name: '软件教程·画框与光标',
    cat: TUT_CAT,
    sec: 20,
    note: '叠在录屏上面：画框外的壁纸和投影、平滑光标、点击波纹、按键提示、高亮框、选文件示意窗、课时标签（按录屏轨迹画，配合视频效果「软件教程镜头」）',
    params: FRAME_PARAMS,
    build: 0.01,
    exit: 0.01,
    exitMode: 'self',
    draw: drawFrame
  }),
  motion({
    id: 'eb6t-card',
    name: '软件教程·整屏卡片',
    cat: TUT_CAT,
    sec: 3.5,
    note: '系列片头 / 课时开场 / 本课小结：壁纸上一张卡，标题 + 条目一条条出来（小结的条目可以带快捷键）',
    params: CARD_PARAMS,
    build: 1.2,
    exit: 0.35,
    exitMode: 'self',
    draw: drawCard
  }),
  FRUIT_TITLE,
  FRUIT_POP,
  DEMO_CHAT, DEMO_PAIR, DEMO_GUIDE, DEMO_CLICK
]

/** 缩略图：示意录屏画框 + 光标（frame）/ 卡片中间那一刻（card） */
export function paintEb6TutThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  const key = id.replace(/^fx-/, '')
  if (key === 'eb6-tutcam' || key === 'eb6t-frame') {
    const track: TutTrack = { v: 1, w: 1600, h: 900, dur: 4, cam: [] }
    paintWallpaper(ctx, width, height, 'aurora', 0)
    const f = homeFrame(track, width, height)
    rrect(ctx, f.x, f.y, f.w, f.h, f.w * 0.012)
    ctx.fillStyle = '#16171b'
    ctx.fill()
    ctx.fillStyle = '#2a2c33'
    ctx.fillRect(f.x, f.y + f.h * 0.62, f.w, f.h * 0.38)
    ctx.fillStyle = '#6366f1'
    ctx.fillRect(f.x + f.w * 0.1, f.y + f.h * 0.7, f.w * 0.35, f.h * 0.08)
    paintCursor(ctx, f.x + f.w * 0.5, f.y + f.h * 0.4, height * 0.08, 0)
    return true
  }
  if (key === 'eb6t-fruit-pop') {
    ctx.save()
    ctx.translate(width / 2, height / 2)
    ctx.scale(1.75, 1.75)
    ctx.translate(-width * 1520 / 1920, -height * 272 / 1080)
    FRUIT_POP.draw?.(ctx, 0.5, width, height, { __clipSec: 4 })
    ctx.restore()
    return true
  }
  for (const demo of [DEMO_CHAT, DEMO_PAIR, DEMO_GUIDE, DEMO_CLICK]) {
    if (key === demo.id) {
      demo.draw?.(ctx, 0.36, width, height, { __clipSec: 8 })
      return true
    }
  }
  if (key === 'eb6t-fruit-title') {
    FRUIT_TITLE.draw?.(ctx, 0.5, width, height, { __clipSec: 4 })
    return true
  }
  if (key === 'eb6t-card') {
    const def = EB6TUT_MOTIONS[1]
    def.draw?.(ctx, 0.55, width, height, { __clipSec: 3.5 })
    return true
  }
  return false
}
