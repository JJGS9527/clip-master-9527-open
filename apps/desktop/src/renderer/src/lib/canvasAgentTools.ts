import { toolEditor as useEditor } from '../store'
import {
  CANVAS_NODE_SPECS,
  useCanvas,
  type CanvasNode,
  type CanvasNodeKind,
  type CanvasNodeParams,
  type CanvasSlotId
} from '../store/canvasStore'
import { useVideoGen } from '../store/videoGenStore'
import { previewLog } from '@kb/preview-engine'

/**
 * AI 对话操作 AI 画布的工具（canvas_read / canvas_add_node / canvas_link / canvas_set / canvas_run / canvas_remove_node，
 * 定义在 shared/agentChat.ts）。全部走画布 store 自己的动作：AI 搭的每一步都会出现在画布上，能撤销，也和用户手动点的一样随工程保存。
 *
 * 返回的都是给模型看的普通对象（agentTools 负责 JSON 化）。
 */

type Result = Record<string, unknown>

const DERIVED: ReadonlySet<CanvasNodeKind> = new Set(['redraw', 'lora', 'style', 'control', 'preprocess', 'crop'])
const SLOTS: ReadonlySet<CanvasSlotId> = new Set(['source', 'control', 'style', 'first', 'last', 'ref1', 'ref2', 'ref3'])
/** canvas_set 能改的参数（白名单：别让模型往节点里塞任意字段） */
const PARAM_KEYS: ReadonlySet<string> = new Set([
  'negative',
  'size',
  'steps',
  'seed',
  'strength',
  'useSelfAsInput',
  'cfg',
  'factor',
  'batch',
  'sampler',
  'scheduler',
  'hires',
  'hiresScale',
  'hiresSteps',
  'hiresDenoise',
  'hiresUpscaler',
  'loraModel',
  'loraWeight',
  'ipStrength',
  'useUpstream',
  'edgeMode',
  'edgeInvert',
  'edgeLow',
  'edgeHigh',
  'controlStrength',
  'transparent',
  'cropAspect',
  'cropScale',
  'cropX',
  'cropY',
  'video'
])

function canvas(): ReturnType<typeof useCanvas.getState> {
  return useCanvas.getState()
}

function nodeOf(id: unknown): CanvasNode | undefined {
  const key = typeof id === 'string' ? id.trim() : ''
  return key ? canvas().nodes.find((node) => node.id === key) : undefined
}

/** 产物在素材库里的 assetId（画布出图 / 放大 / 裁剪都会把结果导进素材库） */
function assetIdOf(path: string | undefined): string | undefined {
  if (!path) return undefined
  const lower = path.toLowerCase()
  return useEditor.getState().project.assets.find((asset) => asset.path?.toLowerCase() === lower)?.id
}

function brief(node: CanvasNode): Result {
  const spec = CANVAS_NODE_SPECS[node.kind]
  const params = node.params ?? {}
  const keep = Object.fromEntries(Object.entries(params).filter(([key, value]) => PARAM_KEYS.has(key) && value !== undefined && value !== ''))
  return {
    id: node.id,
    类型: `${node.kind}（${spec.label}）`,
    ...(node.text?.trim() ? { prompt: node.text.trim().slice(0, 300) } : {}),
    状态: node.status ?? 'idle',
    ...(node.error ? { 报错: node.error } : {}),
    ...(node.imagePath ? { imagePath: node.imagePath, assetId: assetIdOf(node.imagePath) } : {}),
    ...(node.videoPath ? { videoPath: node.videoPath, assetId: assetIdOf(node.videoPath) } : {}),
    ...(node.inputs && Object.keys(node.inputs).length ? { inputs: node.inputs } : {}),
    ...(spec.slots.length ? { 输入口: spec.slots.map((slot) => `${slot.id}${slot.required ? '(必填)' : ''}`).join(' ') } : {}),
    ...(Object.keys(keep).length ? { params: keep } : {}),
    ...(node.history && node.history.length > 1 ? { 历史版数: node.history.length } : {})
  }
}

/** 新节点摆在哪：派生的放源节点右边（store 自己摆），独立的放在现有节点的最右边 */
function freeSpot(): { x: number; y: number } {
  const nodes = canvas().nodes
  if (!nodes.length) return { x: 80, y: 80 }
  return { x: Math.max(...nodes.map((node) => node.x + node.w)) + 80, y: Math.min(...nodes.map((node) => node.y)) }
}

function cleanParams(raw: unknown): Partial<CanvasNodeParams> {
  if (!raw || typeof raw !== 'object') return {}
  return Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter(([key]) => PARAM_KEYS.has(key))) as Partial<CanvasNodeParams>
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function runOne(node: CanvasNode, wait: boolean): Promise<Result> {
  const state = canvas()
  const spec = CANVAS_NODE_SPECS[node.kind]
  if (spec.generates) await state.generate(node.id)
  else if (spec.action === 'upscale') await state.runUpscale(node.id)
  else if (spec.action === 'crop') await state.runCrop(node.id)
  else if (spec.action === 'preprocess') await state.runPreprocess(node.id)
  else if (spec.action === 'video') {
    state.runVideo(node.id)
    const key = nodeOf(node.id)?.videoJobKey
    if (!key) {
      const fresh = nodeOf(node.id)
      return { nodeId: node.id, ok: false, message: fresh?.error || '视频节点没能开始生成（看节点上的提示：模型、首帧、描述有没有填）' }
    }
    if (!wait) return { nodeId: node.id, ok: true, message: '视频已开始生成，进度在画布工具条「视频任务」里；之后用 canvas_read 看结果' }
    const deadline = Date.now() + 90 * 60_000
    for (; ;) {
      const job = useVideoGen.getState().jobs.find((item) => item.jobKey === key)
      if (!job || job.status !== 'running') {
        return job?.status === 'done'
          ? { nodeId: node.id, ok: true, videoPath: job.path, assetId: job.assetId, 时长秒: job.durationSec, message: job.message }
          : { nodeId: node.id, ok: false, message: job?.message || '视频任务没了', hint: job?.hint }
      }
      if (Date.now() > deadline) return { nodeId: node.id, ok: false, message: '等了 90 分钟还没出片，任务还在「视频任务」里跑' }
      await sleep(3000)
    }
  } else {
    return { nodeId: node.id, ok: false, message: `${spec.label}节点不用跑（${node.kind === 'note' ? '便签' : '故事板节点在故事板卡片里出图'}）` }
  }
  const after = nodeOf(node.id)
  if (!after) return { nodeId: node.id, ok: false, message: '节点在运行时被删了' }
  if (after.status === 'error') return { nodeId: node.id, ok: false, message: after.error || '失败了（看节点上的提示）' }
  // 蒙版重绘的结果落在新建的图像节点上：找「出处」是它、最新的那个
  const produced =
    node.kind === 'mask'
      ? [...canvas().nodes].reverse().find((item) => item.sourceId === node.id && item.kind === 'image')
      : after
  return {
    nodeId: node.id,
    ok: Boolean(produced?.imagePath),
    ...(produced && produced.id !== node.id ? { 结果节点: produced.id } : {}),
    imagePath: produced?.imagePath,
    assetId: assetIdOf(produced?.imagePath),
    版数: produced?.history?.length,
    message: produced?.imagePath ? '完成，结果已进素材库（assetId）' : '跑完了但节点上没有图'
  }
}

export async function runCanvasTool(name: string, args: Record<string, unknown>): Promise<Result> {
  const state = canvas()
  if (name === 'canvas_read') {
    const kind = typeof args.kind === 'string' ? args.kind.trim() : ''
    const nodes = state.nodes.filter((node) => !kind || node.kind === kind)
    return {
      ok: true,
      节点数: nodes.length,
      引擎: state.config.engine,
      主模型: state.config.engine === 'cloud' ? state.config.cloudKey || '(没选云端模型)' : state.config.modelId || '(引擎默认)',
      画布开着: state.mode !== 'hidden',
      nodes: nodes.map(brief)
    }
  }
  if (name === 'canvas_add_node') {
    const kind = String(args.kind ?? '') as CanvasNodeKind
    if (!(kind in CANVAS_NODE_SPECS) || kind === 'mask' || kind.startsWith('sb')) {
      return { ok: false, message: `不能建「${kind}」节点。能建：image / redraw / lora / style / control / preprocess / upscale / crop / video / note（蒙版要用手涂，故事板用 storyboard 那几个工具）` }
    }
    const source = args.sourceNodeId ? nodeOf(args.sourceNodeId) : undefined
    if (args.sourceNodeId && !source) return { ok: false, message: `找不到源节点 ${String(args.sourceNodeId)}（先 canvas_read）` }
    if ((DERIVED.has(kind) || kind === 'upscale') && !source) return { ok: false, message: `${CANVAS_NODE_SPECS[kind].label}节点要给 sourceNodeId（从哪张图派生）` }
    const prompt = typeof args.prompt === 'string' ? args.prompt : ''
    let id: string | null = null
    if (kind === 'image') {
      const assetId = typeof args.assetId === 'string' ? args.assetId.trim() : ''
      const asset = assetId ? useEditor.getState().project.assets.find((item) => item.id === assetId) : undefined
      if (assetId && !asset) return { ok: false, message: `素材库里没有 ${assetId}` }
      if (asset && asset.kind !== 'image') return { ok: false, message: `素材「${asset.name}」不是图片` }
      const at = freeSpot()
      id = state.addImageNode(asset?.path ? window.desktop.toMediaUrl(asset.path) : '', at.x, at.y, asset?.path)
    } else if (kind === 'note') {
      const at = freeSpot()
      id = state.addNote(at.x, at.y)
    } else if (kind === 'video') {
      const at = source ? { x: source.x + source.w + 60, y: source.y } : freeSpot()
      id = state.addVideoNode(at.x, at.y, source ? { sourceId: source.id, slot: 'first', prompt } : undefined)
    } else if (kind === 'upscale') {
      id = state.addUpscaleNode(source?.id as string)
    } else {
      id = state.addDerivedNode(kind as 'redraw' | 'lora' | 'style' | 'preprocess' | 'control' | 'crop', source?.id as string)
    }
    if (!id) return { ok: false, message: '没建成（源节点不能当输入？）' }
    const params = cleanParams(args.params)
    if (prompt || Object.keys(params).length) canvas().patchParams(id, { ...params, ...(prompt ? { prompt } : {}) })
    // 画布没开就打开：用户要看得到 AI 在画布上搭了什么
    if (canvas().mode === 'hidden') {
      const { openWindow } = await import('./windowOpeners')
      openWindow('canvas')
    }
    canvas().revealNodes([id])
    previewLog.log('agent', 'info', 'AI 在画布上建节点', { kind, id, 源: source?.id })
    const node = nodeOf(id)
    return { ok: true, nodeId: id, node: node ? brief(node) : undefined, message: '已建好（还没跑）：canvas_run 跑它' }
  }
  if (name === 'canvas_link') {
    const node = nodeOf(args.nodeId)
    if (!node) return { ok: false, message: `找不到节点 ${String(args.nodeId)}` }
    const slot = String(args.slot ?? '') as CanvasSlotId
    if (!SLOTS.has(slot)) return { ok: false, message: `没有「${slot}」这个口` }
    const sourceId = typeof args.sourceNodeId === 'string' && args.sourceNodeId.trim() ? args.sourceNodeId.trim() : null
    if (sourceId && !nodeOf(sourceId)) return { ok: false, message: `找不到上游节点 ${sourceId}` }
    const refused = state.linkNodes(node.id, slot, sourceId)
    if (refused) return { ok: false, message: refused }
    const fresh = nodeOf(node.id)
    return { ok: true, node: fresh ? brief(fresh) : undefined }
  }
  if (name === 'canvas_set') {
    const node = nodeOf(args.nodeId)
    if (!node) return { ok: false, message: `找不到节点 ${String(args.nodeId)}` }
    const params = cleanParams(args.params)
    // 视频参数是嵌套的一包：和节点上已有的合并，不整包覆盖
    if (params.video && typeof params.video === 'object') params.video = { ...(node.params?.video ?? {}), ...params.video }
    const prompt = typeof args.prompt === 'string' ? args.prompt : undefined
    state.patchParams(node.id, { ...params, ...(prompt !== undefined ? { prompt } : {}) })
    const fresh = nodeOf(node.id)
    return { ok: true, node: fresh ? brief(fresh) : undefined }
  }
  if (name === 'canvas_run') {
    const ids = (Array.isArray(args.nodeIds) ? args.nodeIds : [args.nodeIds]).filter((item): item is string => typeof item === 'string' && Boolean(item.trim()))
    if (!ids.length) return { ok: false, message: '给要跑的 nodeIds' }
    const wait = args.wait !== false
    const results: Result[] = []
    for (const id of ids) {
      const node = nodeOf(id)
      if (!node) {
        results.push({ nodeId: id, ok: false, message: '找不到这个节点' })
        continue
      }
      if (node.status === 'running') {
        results.push({ nodeId: id, ok: false, message: '这个节点正在跑' })
        continue
      }
      results.push(await runOne(node, wait))
    }
    return {
      ok: results.every((item) => item.ok),
      results,
      说明: '出来的图 / 视频已进素材库（assetId），要上时间线用 place_asset；结果也挂在画布节点上（历史版本在节点下方轮播）'
    }
  }
  if (name === 'canvas_remove_node') {
    const node = nodeOf(args.nodeId)
    if (!node) return { ok: false, message: `找不到节点 ${String(args.nodeId)}` }
    if (node.kind.startsWith('sb')) return { ok: false, message: '故事板节点跟着故事板走，不能单独删' }
    state.removeNode(node.id)
    return { ok: true, message: `已删掉 ${CANVAS_NODE_SPECS[node.kind].label}节点 ${node.id}（Ctrl+Z 能撤回）` }
  }
  return { ok: false, message: `不认识的画布工具 ${name}` }
}
