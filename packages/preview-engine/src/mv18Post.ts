import { numParam, type MotionValues } from './motionParams'
import type { ObjectState, ObjectChange } from './objectLayers'
import { registerPaintNode } from './paintObjects'

const label = {
  glow:'辉光', grain:'颗粒', rgb:'色散', blur:'放射模糊', lens:'镜头畸变', vignette:'暗角', grid:'网格', flecks:'划痕与缺口'
} as const
type Pass = keyof typeof label
export type MvPass = Exclude<Pass,'grid'|'flecks'>

export const traceGlow = (n:number) => [7,8,14,16].includes(n)
export function tracePasses(n:number, values:MotionValues) {
  const grain = numParam(values,'grain',traceGlow(n) ? 0.83 : 0)
  // These switches follow the actual GLSL branches. A preset without a halo
  // must not acquire a glow clip just because other presets default to 1.
  return {
    glow:traceGlow(n) ? numParam(values,'glow',1) : 0, grain,
    rgb:n===13||n===18 ? 1 : 0,
    blur:[8,12,13,14,18].includes(n) ? 1 : 0,
    grid:n===12 ? 1 : 0, flecks:n===16 ? grain : 0
  }
}
export function hasMvFinish(id:string, values:MotionValues = {}) {
  const trace = /^fx-e18-pts-(\d+)$/.exec(id)
  return !trace || values.performance==='studio'&&!!String(values.text||'').trim()
    || Object.values(tracePasses(Number(trace[1]),values)).some(Boolean)
}

export function registerMvPost(values:Partial<Record<Pass,number>>) {
  for (const k of Object.keys(label) as Pass[]) {
    if (!values[k]) continue
    registerPaintNode({key:'mv-post-'+k,kind:'finish',name:label[k],children:[]})
  }
}

export function postControl(key:string) {
  if (!key.startsWith('mv-post-')) return
  const pass = key.slice(8) as Pass
  if (!Object.prototype.hasOwnProperty.call(label,pass)) return
  return { label:label[pass]+'强度', key:pass==='glow'?'Glow':pass==='grain'?'Grain':pass==='rgb'?'Rgb':'Size' }
}

// Existing projects stored the whole stack as mv_finish. Keep its values until
// the user expands the stack, then resolve each pass on its own local clock.
export function mvPostValue(state:ObjectState | undefined, pass:Pass, source:(item?:ObjectChange)=>number) {
  const key = 'mv-post-'+pass
  const id = state?.keys.includes(key) ? key : 'mv_finish'
  if (!state?.keys.includes(id)) return source()
  const field = pass==='glow' || pass==='rgb' || pass==='grain' ? pass : pass==='flecks'&&id==='mv_finish' ? 'grain' : 'size'
  let sum = 0
  for (const item of state.items) {
    if (item.key !== id) continue
    sum += source(item) * (item[field] ?? 1) * (item.alpha ?? 1)
  }
  return sum
}
