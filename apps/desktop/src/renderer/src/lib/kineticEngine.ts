/**
 * 渲染层里跑一份动态文字引擎（resources/mg/kit/kinetic.js —— 和 MG 渲染进程里画成片的是同一份代码）。
 * make_kinetic_scene 落地前用它排一遍（真画布量字），查切字 / 字叠字，查出来的就是成片里会出现的问题。
 * 引擎是给页面用的 IIFE（往 window 上挂 MGKinetic）：给它一个空的 window，不碰真正的 window。
 */
import kineticSource from '../../../../resources/mg/kit/kinetic.js?raw'

type Raw = Record<string, unknown>

export type KineticIssue = { what: 'cut' | 'overlap' | 'small' | 'fast' | 'error'; block: boolean; word?: number; text?: string; at?: number; amount?: number; with?: string }
export type KineticSheet = {
  style: string
  themeKey: string
  faceKey: string
  total: number
  notes: string[]
  words: Array<{ i: number; text: string; at: number; end: number; emph: number; seg: number }>
  segs: Array<{ kind: string; at: number; end: number; words: unknown[] }>
  keys: unknown[]
} & Raw

export type KineticEngine = {
  plan: (spec: Raw) => KineticSheet
  layoutReport: (sheet: KineticSheet) => KineticIssue[]
  sampleSetsOf: (sheet: KineticSheet, max: number) => Array<{ shot: number; times: number[]; calm: number; labels?: string[] }>
  sfxPlan: (sheet: KineticSheet, opts: Raw) => Array<{ id: string; at: number; gain: number; why: string }>
  setMeasure: (ctx: unknown) => void
  STYLES: Record<string, { name: string; theme: string }>
  THEMES: Record<string, { name: string }>
  FACES: Record<string, { name: string }>
} & Raw

let cached: KineticEngine | null = null

export function kineticEngine(): KineticEngine {
  if (cached) return cached
  const sandbox: Raw = {}
  const doc = typeof document !== 'undefined' ? document : undefined
  // eslint-disable-next-line no-new-func
  new Function('window', 'document', 'Image', 'MG', kineticSource)(sandbox, doc, undefined, undefined)
  const engine = sandbox.MGKinetic as KineticEngine | undefined
  if (!engine || typeof engine.plan !== 'function') throw new Error('动态文字引擎（kinetic.js）没加载起来')
  if (doc) {
    try {
      engine.setMeasure(doc.createElement('canvas').getContext('2d'))
    } catch {
      engine.setMeasure(null)
    }
  }
  cached = engine
  return engine
}
