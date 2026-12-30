import type { ObjectChange, ObjectDescriptor } from '../objectLayers'
import type { EffectMembers } from '../effectMembers'

type Ctx = CanvasRenderingContext2D
type Ink = { g: Ctx; prefix: string; label: string; index: Map<string,number>; printer: BookPrinter }
const surfaces = new WeakMap<Ctx, Ink>()

export class BookPrinter {
  private readonly pending: Array<{order:number;paint:()=>void}> = []
  constructor(readonly changes: EffectMembers, readonly inspect?: ObjectDescriptor[]) {}
  finish() {
    this.pending.sort((a,b)=>a.order-b.order)
    for (const item of this.pending) item.paint()
    this.pending.length=0
  }
  stamp(ink: Ink, kind: string, title: string, x: number, y: number, text: string | undefined,
    run: (g: Ctx, edit: ObjectChange) => void) {
    const id = ink.index.get(kind) ?? 0
    ink.index.set(kind,id+1)
    const key = 'bk-art-' + ink.prefix + '/' + kind + id
    if (this.inspect) {
      this.inspect.push({key,kind:text===undefined?'shape':'text',name:(ink.label+' · '+(text||title+' '+(id+1))).slice(0,94),text:text?.slice(0,4096),children:[]})
      return
    }
    const g=ink.g
    const original = {
      font:g.font,textBaseline:g.textBaseline,textAlign:g.textAlign,fillStyle:g.fillStyle,strokeStyle:g.strokeStyle,
      globalAlpha:g.globalAlpha,lineWidth:g.lineWidth,lineJoin:g.lineJoin,lineCap:g.lineCap
    }
    for (const edit of this.changes.at(key)) {
      if (edit.alpha===0)continue
      const paint=()=>{
        g.save()
        try {
          Object.assign(g,original)
          g.globalAlpha*=Math.min(1,Math.max(0,edit.alpha??1))
          if(edit.tint)g.fillStyle=g.strokeStyle=edit.tint
          g.translate(x+(edit.x??0)*g.canvas.width,y+(edit.y??0)*g.canvas.height)
          g.rotate((edit.angle??0)*Math.PI/180)
          g.scale(edit.size??1,edit.size??1)
          g.translate(-x,-y)
          run(g,edit)
        } finally {g.restore()}
      }
      if (this.changes.state?.reordered) this.pending.push({order:this.changes.order.get(edit)??-1,paint})
      else paint()
    }
  }
}

/** The texture's book-side callbacks are synchronous. Bind ownership to the
 * drawing context so a preview nested inside another scene stays isolated. */
export function bookSurface(ctx: Ctx, printer: BookPrinter | undefined, prefix: string, label: string): Ctx {
  if (!printer) return ctx
  const ink: Ink={g:ctx,prefix,label,index:new Map(),printer}
  const proxy=new Proxy(ctx,{
    get(g,key) {
      if(key==='fillRect'||key==='strokeRect')return (x:number,y:number,w:number,h:number)=>{
        printer.stamp(ink,key==='fillRect'?'rule':'box',key==='fillRect'?'线条':'边框',x+w/2,y+h/2,undefined,c=>c[key](x,y,w,h))
      }
      if(key==='fillText')return (text:string,x:number,y:number,maxWidth?:number)=>{
        printer.stamp(ink,'label','文字',x,y,text,(c,e)=>c.fillText(e.text??text,x,y,maxWidth))
      }
      const value=Reflect.get(g,key,g)
      return typeof value==='function'?value.bind(g):value
    },
    set(g,key,value){return Reflect.set(g,key,value,g)}
  })
  surfaces.set(proxy,ink)
  return proxy
}
export function bookMark(g: Ctx, kind: string, name: string, x: number, y: number, text: string|undefined,
  paint: (raw: Ctx, edit: ObjectChange) => void) {
  const ink = surfaces.get(g)
  if(!ink){paint(g,{key:'',time:0});return}
  ink.printer.stamp(ink,kind,name,x,y,text,paint)
}
