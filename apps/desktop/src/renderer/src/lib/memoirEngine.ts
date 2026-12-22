/**
 * 渲染层里跑一份回忆录引擎（resources/mg/kit/memoir.js —— 和 MG 渲染进程里画成片的是同一份代码）。
 * make_memoir_scene 落地前用它排一遍（真画布量字），查主照片出画 / 被挡、一句话太长，查出来的就是成片里会出现的问题。
 * 引擎是给页面用的 IIFE（往 window 上挂 MGMemoir）：给它一个空的 window，不碰真正的 window。
 */
import memoirSource from '../../../../resources/mg/kit/memoir.js?raw'

type Raw = Record<string, unknown>

export type MemoirIssue = {
  what: 'cut' | 'cover' | 'small' | 'lowres' | 'caption' | 'title' | 'fast' | 'error'
  block: boolean
  photo?: number
  text?: string
  at?: number
  amount?: number
}
export type MemoirSheet = {
  style: string
  themeKey: string
  total: number
  sec: number
  tr: number
  notes: string[]
  photos: Array<{ i: number; key: string; caption: string; date: string; aspect: number; px: number }>
  beats: Array<{ i: number; photo: number; from: number; land: number; leave: number }>
  intro: { at: number; titleEnd: number; end: number; title: string; sub: string }
  outro: { at: number; dur: number; end: number; text: string; sub: string }
  moves?: string[]
  items?: unknown[]
} & Raw

export type MemoirEngine = {
  plan: (spec: Raw) => MemoirSheet
  layoutReport: (sheet: MemoirSheet) => MemoirIssue[]
  sampleSetsOf: (sheet: MemoirSheet, max: number) => Array<{ shot: number; kind: string; times: number[]; calm: number; labels?: string[] }>
  sfxPlan: (sheet: MemoirSheet, opts: Raw) => Array<{ id: string; at: number; gain: number; why: string }>
  setMeasure: (ctx: unknown) => void
  STYLES: Record<string, { name: string; theme: string; sec: number }>
  THEMES: Record<string, { name: string }>
  FONTS: Record<string, { name: string }>
} & Raw

let cached: MemoirEngine | null = null

export function memoirEngine(): MemoirEngine {
  if (cached) return cached
  const sandbox: Raw = {}
  const doc = typeof document !== 'undefined' ? document : undefined
  // eslint-disable-next-line no-new-func
  new Function('window', 'document', 'Image', 'MG', memoirSource)(sandbox, doc, undefined, undefined)
  const engine = sandbox.MGMemoir as MemoirEngine | undefined
  if (!engine || typeof engine.plan !== 'function') throw new Error('回忆录引擎（memoir.js）没加载起来')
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
