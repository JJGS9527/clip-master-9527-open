/**
 * 原片取景。直接对传入的画面做一次等比采样。即使竖屏里只露出一小截
 * 横屏软件窗口，也不能先缩成整屏缩略图再放大。坐标是素材比例，不含黑边。
 */
import { EffectMembers } from './effectMembers'
import type { ObjectChange, ObjectDescriptor } from './objectLayers'
import type { DrawBox, EffectAssetDef } from './effects'
import type { MotionParamCond, MotionParamDef, MotionValues } from './motionParams'

type C = CanvasRenderingContext2D
type When = MotionParamCond[]
const on = (key: string, ...is: (string | boolean)[]): When => [{ key, is }]
const range = (key: string, label: string, min: number, max: number, value: number, step = .01,
  group: 'look' | 'anim' | 'transform' = 'transform', when?: When): MotionParamDef =>
  ({ key, label, type: 'range', group, min, max, hardMin: min, hardMax: max, step, default: value, when })
const hue = (key: string, label: string, value: string, when: When): MotionParamDef =>
  ({ key, label, type: 'color', default: value, group: 'look', when })
const select = (key: string, label: string, choices: string[][], when?: When): MotionParamDef =>
  ({ key, label, type: 'select', default: choices[0][0], group: 'look', when,
    options: choices.map(([value, label]) => ({ value, label })) })
const border: When = [{ key: 'line', not: [0] }]
const shadow: When = [{ key: 'shade', not: [0] }]
const moving = on('move', 'glide', 'linear', 'snap')
const ring = on('cue', 'oval', 'brackets')
const params: MotionParamDef[] = [
  range('centerX', '窗口中心 X', 0, 1, .50), range('centerY', '窗口中心 Y', 0, 1, .48),
  range('spanX', '窗口宽度', .03, 1, .86), range('spanY', '窗口高度', .03, 1, .78),
  range('roundness', '圆角（短边比例）', 0, .5, .035, .005, 'look'),
  range('line', '边框宽度', 0, 28, 2, .5, 'look'),
  hue('rim', '边框色', '#a6fce5', border),
  range('shade', '阴影不透明度', 0, 1, .42, .01, 'look'),
  range('softness', '阴影柔度', 1, 140, 40, 1, 'look', shadow),
  range('drop', '阴影高度', -60, 100, 17, 1, 'look', shadow),
  hue('shadeColor', '阴影颜色', '#000b15', shadow),
  range('focusX', '起点 · 素材 X', 0, 1, .41, .001), range('focusY', '起点 · 素材 Y', 0, 1, .48, .001),
  range('zoom', '起点 · 放大', 1, 12, 1.24),
  select('move', '运镜', [['glide','柔和推拉'],['linear','匀速移动'],['snap','快推慢停'],['still','固定取景']]),
  range('toX', '终点 · 素材 X', 0, 1, .63, .001, 'transform', moving),
  range('toY', '终点 · 素材 Y', 0, 1, .55, .001, 'transform', moving),
  range('toZoom', '终点 · 放大', 1, 12, 1.81, .01, 'transform', moving),
  range('wait', '推近前停留（比例）', 0, .45, .08, .01, 'anim', moving),
  range('hold', '落定后停留（比例）', 0, .45, .19, .01, 'anim', moving),
  select('cue', '标记素材细节', [['none','无'],['oval','手圈'],['brackets','定位角']]),
  range('markX', '标记 · 素材 X', 0, 1, .56, .001, 'transform', ring),
  range('markY', '标记 · 素材 Y', 0, 1, .54, .001, 'transform', ring),
  range('markW', '标记宽度 · 素材比例', .003, 1, .13, .001, 'transform', ring),
  range('markH', '标记高度 · 素材比例', .003, 1, .12, .001, 'transform', ring),
  hue('ink', '标记颜色', '#ffb748', ring), range('nib', '笔画粗细', 1, 24, 5, .5, 'look', ring),
  range('markAt', '标记出现（比例）', 0, .9, .17, .01, 'anim', ring),
  range('trace', '落笔用时（比例）', 0, .8, .18, .01, 'anim', ring)
]

export const LAB_LENS: EffectAssetDef = {
  id: 'fx-lab-lens', name: '实剪取景 · 局部推近与圈画', category: 'layout', durationFrames: 120, params
}
const defaults = Object.fromEntries(params.map(p => [p.key, p.default]))
const clip = (x: number, a=0, b=1) => Math.max(a, Math.min(b, x))

/** 方框是覆盖裁切。静止素材和逐帧录像走同一条路径，焦点贴边时夹住取景范围。 */
// A shadow in the same context as a decoded video can round differently when
// that surface is reused in a multi-frame export. Keep the shadow on a small,
// transparent 2D surface; the same pixels are composited on seeks and exports.
const shades=new Map<string,HTMLCanvasElement>()
const shadeBudget=12*1024*1024
let shadePixels=0
export function disposeLensShadows(){
  for(const plate of shades.values())plate.width=plate.height=0
  shades.clear()
  shadePixels=0
}

function paintShade(ctx:C,frame:Path2D,x:number,y:number,w:number,h:number,round:number,
  opacity:number,ink:string,blur:number,drop:number) {
  const margin=Math.ceil(3*blur+Math.abs(drop)+3)
  const left=Math.floor(x)-margin, top=Math.floor(y)-margin
  const width=Math.ceil(x+w)-left+margin, height=Math.ceil(y+h)-top+margin
  const key=[x-left,y-top,width,height,w,h,round,opacity,ink,blur,drop].join('|')
  const size=width*height
  let plate=shades.get(key)
  if (!plate && typeof document!=='undefined' && size<=shadeBudget) {
    while(shades.size && (shadePixels+size>shadeBudget || shades.size>=16)){
      const [id,old]=shades.entries().next().value!
      shadePixels-=old.width*old.height
      shades.delete(id)
      old.width=old.height=0
    }
    const canvas=document.createElement('canvas')
    canvas.width=width
    canvas.height=height
    const g=canvas.getContext('2d',{willReadFrequently:true})
    if(g){
      g.translate(-left,-top)
      g.globalAlpha=opacity
      g.shadowColor=g.fillStyle=ink
      g.shadowBlur=blur
      g.shadowOffsetY=drop
      g.fill(frame)
      shades.set(key,canvas)
      shadePixels+=size
      plate=canvas
    }
  }
  if(plate) {
    ctx.drawImage(plate,left,top)
  }else{
    ctx.globalAlpha*=opacity
    ctx.shadowColor=ctx.fillStyle=ink
    ctx.shadowBlur=blur
    ctx.shadowOffsetY=drop
    ctx.fill(frame)
  }
}

/** Source sampling, border, shadow and the moving annotation can all be
 * timed separately. The cue starts on the first non-empty trace frame. */
export function lensElements(v: MotionValues, total: number): ObjectDescriptor[] {
  const values: MotionValues = {...defaults,...v}
  const out: ObjectDescriptor[] = []
  if (Number(values.shade) > 0) out.push({key:'lens-shade',kind:'shape',name:'窗口投影',color:String(values.shadeColor),children:[]})
  out.push({key:'lens-view',kind:'image',name:'原片取景与推近',children:[]})
  const start = Math.max(0,Math.floor(total * Number(values.markAt)) + 1)
  if (values.cue !== 'none' && start < total) out.push({key:'lens-mark',kind:'shape',name:values.cue==='oval'?'手绘圈':'定位角',
    color:String(values.ink),children:[],startFrame:start,endFrame:total})
  if (Number(values.line) > 0) out.push({key:'lens-rim',kind:'shape',name:'窗口边框',color:String(values.rim),children:[]})
  return out
}

export function drawLabLens(c: C, src: DrawBox, p: number, values: MotionValues,
  draw: (ctx: C, box: DrawBox) => void, duration = 1): void {
  const { width: w, height: h } = c.canvas
  if (src.w <= 0 || src.h <= 0 || w < 1 || h < 1) return
  const n = (k: string) => Number.isFinite(Number(values[k])) ? Number(values[k]) : Number(defaults[k])
  const s = (k: string) => String(values[k] ?? defaults[k])
  const u = Math.min(w,h)/1080
  const a = w*n('spanX'), b = h*n('spanY'), x = w*n('centerX')-a/2, y = h*n('centerY')-b/2
  const parts = new EffectMembers(values)
  const frame = new Path2D()
  frame.roundRect(x,y,a,b,Math.max(0, Math.min(a,b)*n('roundness')))
  const keys = ['lens-shade','lens-view','lens-mark','lens-rim']
  const controlled = parts.keys.has('lens-view')
  const live = controlled ? parts.state?.items ?? [] : keys.map(key=>({key,time:p*duration}))
  for (const e of live as ObjectChange[]) {
    if (!keys.includes(e.key) || e.alpha === 0) continue
    c.save()
    try {
      c.globalAlpha *= clip(e.alpha ?? 1)
      const tick = controlled ? clip(e.time/duration) : p
      const v = clip((tick - n('wait')) / Math.max(.01, 1 - n('wait') - n('hold')))
      const q = s('move') === 'still' ? 0 : s('move') === 'linear' ? v :
        s('move') === 'snap' ? 1-(1-v)**4 : v*v*(3-2*v)
      const at = (k: string, end: string) => n(k) + (n(end) - n(k))*q
      const z = Math.max(a/src.w, b/src.h) * Math.max(1, at('zoom','toZoom') * (e.zoom ?? 1))
      const sw = src.w*z, sh = src.h*z
      const sx = x + clip(a/2 - (at('focusX','toX')+(e.focusX ?? 0))*sw, a-sw, 0)
      const sy = y + clip(b/2 - (at('focusY','toY')+(e.focusY ?? 0))*sh, b-sh, 0)
      if (e.key === 'lens-mark') {
        const part = clip((tick-n('markAt'))/Math.max(.0001, Math.min(1-n('markAt'), n('trace'))))
        if (s('cue') === 'none' || part <= 0) continue
        c.clip(frame)
        const rx = n('markW')*sw/2, ry = n('markH')*sh/2
        c.translate(sx+n('markX')*sw+(e.x ?? 0)*w, sy+n('markY')*sh+(e.y ?? 0)*h)
        if (e.angle) c.rotate(e.angle * Math.PI/180)
        if (e.size !== undefined) c.scale(e.size,e.size)
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.strokeStyle = e.tint ?? s('ink')
        c.lineWidth = n('nib')*u*(e.width ?? 1)
        c.shadowBlur = 3*u
        c.shadowColor = '#00000080'
        c.beginPath()
        if (s('cue') === 'oval') {
          c.ellipse(0,0,rx,ry,-.055,-.73*Math.PI,(-.73+2.09*part)*Math.PI)
        } else {
          const l = Math.min(rx*.6,ry*.6,45*u)*part
          for (const i of [-1,1]) for (const j of [-1,1]) {
            c.moveTo(i*(rx-l),j*ry)
            c.lineTo(i*rx,j*ry)
            c.lineTo(i*rx,j*(ry-l))
          }
        }
        c.stroke()
        continue
      }
      if (e.x || e.y || e.angle || e.size !== undefined) {
        c.translate(x+a/2+(e.x ?? 0)*w, y+b/2+(e.y ?? 0)*h)
        c.rotate((e.angle ?? 0) * Math.PI/180)
        c.scale(e.size ?? 1,e.size ?? 1)
        c.translate(-x-a/2,-y-b/2)
      }
      if (e.key === 'lens-shade' && n('shade') > 0) {
        paintShade(c,frame,x,y,a,b,n('roundness'),n('shade'),e.tint ?? s('shadeColor'),
          n('softness')*u*(e.width ?? 1),n('drop')*u)
      } else if (e.key === 'lens-view') {
        c.clip(frame)
        draw(c,{x:sx, y:sy, w:sw, h:sh})
      } else if (e.key === 'lens-rim' && n('line') > 0) {
        c.strokeStyle = e.tint ?? s('rim')
        c.lineWidth = n('line')*u*(e.width ?? 1)
        c.stroke(frame)
      }
    } finally {
      c.restore()
    }
  }
}
