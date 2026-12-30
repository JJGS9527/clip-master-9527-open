import type { ObjectDescriptor } from './objectLayers'
import type { MotionValues } from './motionParams'

/** 滤镜表：[id, 名字, 出处]（出处写进技能文档；顺序 = 面板里的顺序） */
export const FILTERS: ReadonlyArray<readonly [string, string, string]> = [
  ['paint', '平涂插画', '多层版式 风格16 涂鸦房间'],
  ['oil', '油画', '多层版式 风格34 厚涂油画'],
  ['thermal', '热成像', '多层版式 风格12 热像拼接'],
  ['xerox', '复印网点', '多层版式 风格41 黄色复印'],
  ['riso', '孔版颗粒', '多层版式 风格48 釉粉瓷展'],
  ['duo', '双色海报', '多层版式 风格30 双色海报'],
  ['manga', '漫画网点', '多层版式 风格20 漫画分格'],
  ['print', '印刷双色', '多层版式 风格19 复古印刷海报'],
  ['pen', '圆珠笔', '多层版式 风格27 手绘蓝笔'],
  ['mono', '黑白复印', '多层版式 风格11 黑白显影'],
  ['poster', '单色海报', '多层版式 风格6 花爆海报'],
  ['mosaic', '马赛克', '新'],
  ['pixel', '像素画', '新'],
  ['scan', '扫描线', '新'],
  ['led', '点阵屏', '新'],
  ['stencil', '黑白剪影', '新'],
  ['dots', '黑白网点', '新'],
  ['grit', '灰调复印', '新'],
  ['cmyk', '彩色网点', '新'],
  ['ascii', '字符画', '新'],
  ['glitch', '故障', '新']
]
export const FILTER_IDS: readonly string[] = FILTERS.map((f) => f[0])
export const filterName = (id: string): string => FILTERS.find((f) => f[0] === id)?.[1] ?? id


export const DEFAULT_BEAT_FILTERS = 'paint,pixel,thermal,dots,riso,led,cmyk,stencil,scan,glitch'
export const choices = FILTERS.map(([value,label]) => ({value,label}))

export function filterAtIndex(values: MotionValues, index: number, beat: boolean): string {
  if (!beat) {
    const f = String(values.filter ?? 'paint')
    return FILTER_IDS.includes(f) ? f : 'paint'
  }
  const raw = String(values.filters ?? '').split(/[,\s/|]+/).filter(id => FILTER_IDS.includes(id))
  const list = raw.length ? raw : DEFAULT_BEAT_FILTERS.split(',')
  return list[index % list.length]
}

const timings = new Map<string, number[]>()
function times(values: MotionValues) {
  const raw = String(values.cuts ?? '').trim()
  let cuts = timings.get(raw)
  if (!cuts) {
    cuts = raw.split(/[,\s|]+/).map(s => parseFloat(s))
      .filter(v => Number.isFinite(v) && v >= 0).sort((a,b) => a-b)
    if (timings.size >= 32) timings.clear()
    timings.set(raw, cuts)
  }
  return cuts
}
const interval = (v: MotionValues) => Math.min(4, Math.max(.1, Number(v.rate ?? .5) || .1))
export function beatTime(v: MotionValues, i: number) {
  return i ? times(v)[i-1] ?? i * interval(v) : 0
}
export function beatIndex(v: MotionValues, t: number) {
  const cuts = times(v)
  if (!cuts.length) return Math.floor(t / interval(v))
  let lo = 0, hi = cuts.length
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (cuts[mid] <= t + 1e-6) lo = mid + 1
    else hi = mid
  }
  return lo
}

export function filterElements(v: MotionValues, beat: boolean, total: number, fps: number): ObjectDescriptor[] {
  const out: ObjectDescriptor[] = []
  const count = beat ? beatIndex(v, (total - .5) / fps) + 1 : 1
  const frameAt = (time: number) => Math.max(0, Math.ceil((time - 1e-6) * fps - .5))
  if (count > 20000) throw Error('滤镜拍点过多，请先将长片分段')
  for (let i = 0; i < count; i++) {
    const start = beatTime(v,i)
    const from = frameAt(start)
    const to = i+1 === count ? total : Math.min(total, frameAt(beatTime(v,i+1)))
    if (to <= from) continue
    const name = filterName(filterAtIndex(v,i,beat))
    out.push({key:'fb-look/'+i, kind:'image', name: (beat ? '第 '+(i+1)+' 拍 · ' : '')+name,
      children:[],startFrame:from,endFrame:to})
    if (!i) continue
    if (Number(v.punch ?? .5) > 0) out.push({key:'fb-pulse/'+i,kind:'shape',name:'弹动 · '+(i+1),
      children:[],startFrame:from,endFrame:Math.min(to,frameAt(start+.2))})
    if (Number(v.flash ?? .3) > 0) out.push({key:'fb-flash/'+i,kind:'shape',name:'闪光 · '+(i+1),
      color:'#ffffff',children:[],startFrame:from,endFrame:Math.min(to,frameAt(start+.12))})
  }
  if (!beat || v.area !== 'full') {
    out.push({key:'fb-edge',kind:'shape',name:'笔刷蒙版',children:[]})
    if (Number(v.shadow ?? 0) > 0) out.push({key:'fb-shadow',kind:'shape',name:'滤镜投影',children:[]})
  }
  return out
}
