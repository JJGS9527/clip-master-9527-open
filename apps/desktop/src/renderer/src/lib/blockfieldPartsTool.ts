import { previewLog } from '@kb/preview-engine'
import { BF_CAMERAS, BF_IDLES, BF_MOODS, BF_MOTIONS, BF_TEXT_POS, BF_THEMES, flattenShape, shapeById, validateShape, type BfOp, type BfShape } from '../../../shared/blockfieldParts'
import type { AgentToolResult } from './agentTools'
import { allBlockShapes, deleteBlockShape, isBuiltinBlockShape, saveBlockShape, userBlockShapes } from './blockfieldLibrary'

type Raw = Record<string, unknown>

export type LibraryDeps = { runTool: (name: string, rawArgs: string) => Promise<AgentToolResult> }

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })

const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))

export const PREVIEW_HTML = [
  '<style>html,body{margin:0;background:#000;overflow:hidden}#gl{position:absolute;left:0;top:0;width:100%;height:100%}#ui{position:absolute;inset:0;overflow:hidden}</style>',
  '<canvas id="gl"></canvas><div id="ui"></div>',
  '<script type="module">',
  "import { createBlockField } from 'kb-mg://lib/mg/kit/blockfield3d.js'",
  'await createBlockField({ canvas: "#gl", ui: "#ui", shots: MG.params.shots, moods: MG.params.moods, grid: MG.params.grid, sfx: MG.params.sfx })',
  '</script>'
].join('\n')

const GRIDS: Record<string, [number, number]> = { coarse: [96, 54], normal: [128, 72], dense: [160, 90] }

const MOOD_IDS = new Set(BF_MOODS.map((m) => m.id))

function resolveShape(ref: unknown, lib: BfShape[], errs: string[], where: string): (BfShape & { flat: BfOp[] }) | null {
  if (typeof ref === 'string') {
    const r = ref.trim()
    if (r.startsWith('text:')) {
      const t = r.slice(5).trim()
      if (!t) {
        errs.push(`${where}：text: 后面要写字`)
        return null
      }
      const n = [...t].length
      const size = clamp(118 / Math.max(1, n), 12, 52)
      const ops: BfOp[] = [{ o: 'text', t, x: 80, y: 44, size, z: 0.85, font: 'serif', weight: 900 }]
      return { id: `text-${t}`, name: `字：${t}`, tags: ['字'], soft: 0.3, ops, flat: ops }
    }
    const s = shapeById(lib, r)
    if (!s) {
      errs.push(`${where}：没有图形「${r}」（blockfield_parts list 看有哪些；没有就自己设计 ops 再 save）`)
      return null
    }
    const missing: string[] = []
    const flat = flattenShape(s, lib, missing)
    if (missing.length) errs.push(`${where}：图形「${r}」引用的 ${missing.join('、')} 不在零件库里`)
    return { ...s, flat }
  }
  if (ref && typeof ref === 'object') {
    const s = { id: 'inline-shape', name: '内联图形', tags: [], ...(ref as Raw) } as unknown as BfShape
    const v = validateShape(s, lib)
    if (v.length) {
      errs.push(`${where}：内联图形有问题：${v.slice(0, 4).join('；')}`)
      return null
    }
    const missing: string[] = []
    return { ...s, flat: flattenShape(s, lib, missing) }
  }
  errs.push(`${where}：shape 要写图形 id、「text:字」或者 { ops: [...] }`)
  return null
}

async function parts(args: Raw, deps: LibraryDeps): Promise<AgentToolResult> {
  const action = str(args.action) || 'list'
  const lib = allBlockShapes()
  if (action === 'list') {
    const q = str(args.query).toLowerCase()
    const tag = str(args.tag)
    const hit = lib.filter((s) => (!tag || s.tags.includes(tag)) && (!q || s.id.includes(q) || s.name.toLowerCase().includes(q) || s.tags.some((t) => t.includes(q))))
    return json({
      ok: true,
      图形: hit.map((s) => ({ id: s.id, name: s.name, tags: s.tags, 来源: isBuiltinBlockShape(s.id) ? '内置' : '用户' })),
      数量: { 内置: lib.length - userBlockShapes().length, 用户: userBlockShapes().length },
      标签: [...new Set(lib.flatMap((s) => s.tags))],
      运动: BF_MOTIONS.map((m) => `${m.id} ${m.name}：${m.note}`),
      停留: BF_IDLES.map((m) => `${m.id} ${m.name}：${m.note}`),
      运镜: BF_CAMERAS.map((m) => `${m.id} ${m.name}：${m.note}`),
      色调: BF_MOODS.map((m) => `${m.id} ${m.name}`),
      字的位置: Object.keys(BF_TEXT_POS),
      主题推荐: BF_THEMES.map((th) => ({ 主题: th.name, 色调走向: th.moods, 图形: th.shapes.join('、'), 停留: th.idles.join('、'), 起承转合: th.arc }))
    })
  }
  if (action === 'get') {
    const s = shapeById(lib, str(args.id))
    if (!s) return fail(`没有图形「${str(args.id)}」`)
    return json({ ok: true, 来源: isBuiltinBlockShape(s.id) ? '内置' : '用户', shape: s })
  }
  if (action === 'delete') {
    const id = str(args.id)
    if (isBuiltinBlockShape(id)) return fail(`「${id}」是内置图形，删不了`)
    return json({ ok: deleteBlockShape(id), message: `删了用户图形「${id}」` })
  }
  if (action === 'save') {
    const shape = (args.shape && typeof args.shape === 'object' ? args.shape : {}) as BfShape
    const errs = saveBlockShape(shape, args.overwrite === true)
    if (errs.length) return fail('没存：图形有问题', { 问题: errs.slice(0, 20) })
    return json({ ok: true, message: `存好了：「${shape.id}」${shape.name}（用户零件库现在 ${userBlockShapes().length} 个）。预览时使用 id "${shape.id}"` })
  }
  if (action === 'preview') {
    const errs: string[] = []
    const r = resolveShape(args.shape ?? args.id, lib, errs, '图形')
    if (!r) return fail(errs.join('；'))
    const mood = MOOD_IDS.has(str(args.mood)) ? str(args.mood) : 'night'
    const shot = (at: number, cam: string) => ({ at, shapes: [{ ops: r.flat, soft: r.soft, base: r.base, focus: r.focus, drips: r.drips, motion: 'pixel', dur: 0.05, spread: 0.1 }], cam, cut: true, idle: 'still', mood, text: r.name.slice(0, 14) })
    const w = JSON.parse((await deps.runTool('write_mg_scene', JSON.stringify({ html: PREVIEW_HTML, duration: 6, params: { shots: [shot(0, 'top'), shot(3, 'tilt')], moods: BF_MOODS, grid: GRIDS.normal, sfx: false }, name: `零件预览-${r.id}` }))).content) as Raw
    if (!str(w.sceneId)) return fail(`预览场景没写成：${str(w.message)}`)
    return deps.runTool('preview_mg_scene', JSON.stringify({ sceneId: str(w.sceneId), timesSec: [2.6, 5.6], size: 960 }))
  }
  return fail('action 要是 list / get / save / preview / delete')
}

export async function blockfieldPartsTool(args: Raw, deps: LibraryDeps): Promise<AgentToolResult> {
  try {
    return await parts(args, deps)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.error('agent', '方块图形处理失败', { message })
    return fail(message)
  }
}
