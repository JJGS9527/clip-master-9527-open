/**
 * 对话里新造效果：define_effect / list_custom_effects / remove_custom_effect。
 *
 * 分屏、排版、文字、花字四类都走同一种 JSON 文档（EffectDoc，见 preview-engine 的 effectDoc.ts）：
 * zod 校验 → 包装成普通资产进自定义注册表 → 落盘到「自定义效果」分类。
 * 之后放到时间线、调参数、抓帧核对全部复用现成工具（add_effect / add_motion / add_sticker），
 * 不需要为自制效果另开一套。
 *
 * 和 design_motion 一样的两条规矩：
 * - 校验不过就**不注册**，原因逐条交回，让模型自己改；
 * - id 撞上已有作品就换新 id —— **绝不静默覆盖**。overwrite 只能覆盖工程缓存里的同类文档，
 *   资产只能到资产目录手动删改。
 */

import {
  EFFECT_DOC_KIND_LABEL,
  customEffectDoc,
  customEffectDocs,
  effectAssetById,
  effectDocPlacement,
  effectDocTargetId,
  motionAssetById,
  parseEffectDoc,
  previewLog,
  registerEffectDoc,
  stickerAssetById,
  unregisterEffectDoc,
  type EffectDoc
} from '@kb/preview-engine'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { customDocInfo, customDocUsage, deleteCustomDoc, noteCustomDoc } from './customAssets'

export const EFFECT_DOC_TOOL_NAMES = new Set(['define_effect', 'list_custom_effects', 'remove_custom_effect'])

function reply(payload: Record<string, unknown>): AgentToolResult {
  return { content: JSON.stringify(payload) }
}

/** 这个 id 有没有被任何东西占着（内置 / 自制的动效、贴纸、效果，已落盘的文档） */
function idTaken(id: string): boolean {
  return Boolean(
    customDocInfo(id) ||
    customEffectDoc(id) ||
    motionAssetById(id) ||
    stickerAssetById(id) ||
    effectAssetById(id) ||
    effectAssetById(`fx-split-u-${id}`)
  )
}

function freshId(prefix: string): string {
  for (let i = 0; i < 50; i += 1) {
    const id = `${prefix}-${crypto.randomUUID().slice(0, 8)}`
    if (!idTaken(id)) return id
  }
  return `${prefix}-${Date.now().toString(36)}`
}

/** 面板上的定位信号：分屏在效果面板，花字在贴纸面板，排版 / 文字在动效面板 */
function panelKindOf(doc: Pick<EffectDoc, 'kind'>): 'effect' | 'sticker' | 'motion' {
  return doc.kind === 'split' ? 'effect' : doc.kind === 'fancyText' ? 'sticker' : 'motion'
}

/** 面板条目 id / 效果 id → 文档 id（分屏的效果 id 带 fx-split-u- 前缀） */
function docIdOf(id: string): string {
  return id.startsWith('fx-split-u-') ? id.slice('fx-split-u-'.length) : id
}

async function defineEffect(args: Record<string, unknown>): Promise<AgentToolResult> {
  let input: unknown = args.doc
  if (typeof input === 'string') {
    try {
      input = JSON.parse(input)
    } catch (error) {
      return reply({ ok: false, message: `doc 不是合法 JSON：${error instanceof Error ? error.message : String(error)}` })
    }
  }
  const parsed = parseEffectDoc(input)
  if (!parsed.ok) {
    return reply({
      ok: false,
      message: `${parsed.message}，没有装载。按下面逐条改完再试：`,
      问题: parsed.issues.slice(0, 14),
      提示:
        'split 的格子 x/y 是**左上角**（画面比例 0..1），和 layout/text 图层的 x/y（图层中心）不是一套；' +
        '格式细节 load_skill("koubo-custom-effect")。'
    })
  }
  let doc = parsed.doc
  const notes: string[] = [...(parsed.fixes ?? [])]
  const existing = customDocInfo(doc.id)
  const overwrite = args.overwrite === true && existing?.scope === 'cache' && existing.category === 'effect'
  if (args.overwrite === true && !overwrite && existing) {
    notes.push(existing.scope === 'asset' ? '同 id 的那份是资产，不能覆盖（资产只能手动改），已另存为新的' : '同 id 的那份不是自定义效果，不能覆盖，已另存为新的')
  }
  if (!overwrite && idTaken(doc.id)) {
    const fresh = freshId('fx')
    notes.push(`id「${doc.id}」已被占用，改用新 id「${fresh}」（不覆盖已有作品）`)
    doc = { ...doc, id: fresh }
  }
  if (overwrite) unregisterEffectDoc(doc.id)
  const registered = registerEffectDoc(doc)
  if (!registered.ok) return reply({ ok: false, message: `装载失败：${registered.message}` })

  // 落盘：写不进去只影响「重启后还在不在」，不该让工具算失败
  const scope: 'cache' | 'asset' = args.asAsset === true ? 'asset' : 'cache'
  const json = JSON.stringify(doc, null, 2)
  let persisted = false
  let diskNote = ''
  try {
    const saved = await window.desktop.saveMotionDoc(doc.id, json, { scope, category: 'effect', noOverwrite: !overwrite })
    persisted = saved.ok
    if (saved.ok) noteCustomDoc(doc.id, { scope, category: 'effect', path: saved.path ?? '' }, json)
    else diskNote = saved.message
  } catch (error) {
    diskNote = error instanceof Error ? error.message : String(error)
  }
  if (!persisted) {
    previewLog.warn('agent', '自定义效果落盘失败（本次会话仍可用）', { id: doc.id, detail: diskNote })
  }
  const targetId = effectDocTargetId(doc)
  const placement = effectDocPlacement(doc.kind)
  useEditor.getState().bumpCustomAssets()
  useEditor.getState().focusCustomAsset(panelKindOf(doc), targetId)
  previewLog.info('agent', 'AI 自定义效果已装载', { id: doc.id, kind: doc.kind, name: doc.name, 存放: scope, 已落盘: persisted })
  const label = EFFECT_DOC_KIND_LABEL[doc.kind]
  return reply({
    ok: true,
    message:
      `已造好${label}「${doc.name}」并装载（${placement.panel}，存在${scope === 'asset' ? '资产' : '当前工程缓存'}）。` +
      `用 ${placement.tool} 放到片段上，id 填 ${targetId}；放完**务必** capture_preview 抓帧核对。` +
      (doc.kind === 'split' ? '分屏要同一时间有 ≥2 层重叠素材才有东西可分。' : '') +
      (persisted ? '' : `（落盘失败：${diskNote}。本次会话可用，重启会丢）`),
    id: doc.id,
    kind: doc.kind,
    放到时间线: { tool: placement.tool, id: targetId },
    ...(notes.length ? { 说明: notes } : {})
  })
}

function listCustomEffects(args: Record<string, unknown>): AgentToolResult {
  const wanted = typeof args.id === 'string' && args.id ? docIdOf(args.id) : ''
  const docs = customEffectDocs()
  if (wanted) {
    const doc = docs.find((item) => item.id === wanted)
    if (!doc) return reply({ ok: false, message: `没有 id 为「${wanted}」的自定义效果` })
    // 要改一份已有的：把原文给回去，改完用 define_effect + overwrite:true 覆盖（仅限工程缓存）
    return reply({ ok: true, doc, 存放: customDocInfo(doc.id)?.scope ?? '未落盘' })
  }
  return reply({
    ok: true,
    count: docs.length,
    effects: docs.map((doc) => {
      const targetId = effectDocTargetId(doc)
      return {
        id: doc.id,
        name: doc.name,
        kind: doc.kind,
        类型: EFFECT_DOC_KIND_LABEL[doc.kind],
        放到时间线: { tool: effectDocPlacement(doc.kind).tool, id: targetId },
        存放:
          customDocInfo(doc.id)?.scope === 'asset'
            ? '资产'
            : customDocInfo(doc.id)?.scope === 'plugin'
              ? '插件（只读）'
              : customDocInfo(doc.id)
                ? '工程缓存'
                : '未落盘',
        被引用片段: customDocUsage(targetId)
      }
    }),
    note: docs.length ? '要看某一份的完整原文传 id。' : '还没有自定义效果；用 define_effect 新造。'
  })
}

async function removeCustomEffect(args: Record<string, unknown>): Promise<AgentToolResult> {
  const raw = typeof args.id === 'string' ? args.id.trim() : ''
  if (!raw) return reply({ ok: false, message: '要给 id' })
  const id = docIdOf(raw)
  const doc = customEffectDoc(id)
  if (!doc) return reply({ ok: false, message: `没有 id 为「${id}」的自定义效果（动效设计窗口做的动效不在这里删）` })
  const info = customDocInfo(id)
  if (info?.scope === 'asset') {
    return reply({ ok: false, message: '这是资产，软件里不能删除（资产只能到资产目录手动删）。' })
  }
  const used = customDocUsage(effectDocTargetId(doc))
  if (used > 0 && args.force !== true) {
    return reply({
      ok: false,
      message: `时间线上还有 ${used} 个片段在用它，删了这些片段会画不出来。确认要删就传 force:true（先问过用户）。`
    })
  }
  if (!info) {
    // 从没落盘（上次写盘失败）：只从内存里撤
    unregisterEffectDoc(id)
    useEditor.getState().bumpCustomAssets()
    return reply({ ok: true, message: `已撤掉「${doc.name}」` })
  }
  const result = await deleteCustomDoc(id)
  return reply({ ok: result.ok, message: result.ok ? `已从工程缓存删除「${doc.name}」` : result.message })
}

export async function runEffectDocTool(name: string, args: Record<string, unknown>): Promise<AgentToolResult | null> {
  if (name === 'define_effect') return defineEffect(args)
  if (name === 'list_custom_effects') return listCustomEffects(args)
  if (name === 'remove_custom_effect') return removeCustomEffect(args)
  return null
}
