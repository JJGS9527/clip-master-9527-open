/**
 * 3D合成导入模型：一个模型文件（glTF / GLB / FBX / OBJ，或 Blender 工程 .blend）变成节点。
 *
 * - 只有一块网格、没有灯的模型：就是一个模型节点（纹理节点接在它左边）。
 * - 多个物体的模型（一个完整的模型由好几块拼起来、或者一个 Blender 场景）：一个节点组，组里是
 *   根空物体（整体摆放：缩放到画面里看得见、中心放到原点）→ 文件里的父子关系照搬成空物体 → 每块一个模型节点 → 各自的纹理节点，
 *   文件里的灯变成灯光节点；组对外露一个 3D 场景口（根空物体），接进主链的合并3D。
 * - 材质照文件里的填进模型节点（颜色、金属度、粗糙度、自发光、透明…），文件里的贴图变成「模型自带的图」纹理节点，
 *   同一张图、同样贴法的只建一个（金属度粗糙度那张同时接粗糙度、金属度两个口）。
 * - Blender 工程先交给主进程调本机的 Blender 转成 GLB（见 main/blenderService.ts），再按 GLB 导入。
 *
 * 文件里的单位当米（glTF 就是米），换成场景的毫米。整个导入一步撤销。
 */
import { XIAOJU_FILE, loadModelAsset, modelError, modelFormatOf, type MaterialInfo, type ModelAsset, type TextureSlot } from '@kb/preview-engine'
import type { Scene3d } from '@kb/project-schema'
import { toolEditor as useEditor } from '../store'
import { useScene3d } from '../store/scene3dStore'
import { editGraph, scene3dTimeline, type Scene3dResult } from './scene3dActions'
import { addNode, attachToScene, connect, mainChain, setParam } from './scene3dGraph'
import { SLOT_PORT, baseName, buildModelImport, materialParams, round, type Built } from './scene3dModelBuild'
import { OFFICE_ITEM_FILE, addOfficeSet, type OfficeItem } from './glassesOfficeScene'
import { uiAction, uiFail } from './uiLog'

export { buildModelImport } from './scene3dModelBuild'

export const MODEL_IMPORT_EXTENSIONS = ['glb', 'gltf', 'fbx', 'obj', 'blend']

export function isModelFile(path: string): boolean {
  const ext = /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() ?? ''
  return MODEL_IMPORT_EXTENSIONS.includes(ext)
}

/** 从资源管理器拖进来的模型文件（本机路径） */
export function modelFilesOf(data: DataTransfer): string[] {
  return Array.from(data.files)
    .map((file) => window.desktop.pathFromFile(file))
    .filter((path) => Boolean(path) && isModelFile(path))
}

/** 拖进来的模型文件一个个导入（返回 true = 拖的是模型文件，已经接手） */
export function dropModelFiles(timelineId: string, data: DataTransfer, at?: { x: number; y: number }): boolean {
  const files = modelFilesOf(data)
  if (!files.length) return false
  void (async () => {
    for (const [i, file] of files.entries()) {
      await importModelToScene3d(timelineId, file, at ? { x: at.x, y: at.y + i * 160 } : undefined)
    }
  })()
  return true
}

const MATERIAL_KEYS = [
  'color',
  'metalness',
  'roughness',
  'emissive',
  'emissiveStrength',
  'opacity',
  'alphaMode',
  'alphaCutoff',
  'doubleSided',
  'vertexColors',
  'normalStrength',
  'aoStrength'
]

/**
 * 模型节点「用文件里的材质」：材质参数按文件里这一块的重填，文件里的贴图建成纹理节点接到左边（原来接的纹理口断开）
 */
export function applyFileMaterial(graph: Scene3d, nodeId: string, asset: ModelAsset, partId: string): Scene3d {
  const node = graph.nodes.find((item) => item.id === nodeId)
  if (!node) return graph
  const info = asset.materialOf(partId)
  let g = graph
  for (const key of MATERIAL_KEYS) g = setParam(g, nodeId, key, undefined)
  for (const [key, value] of Object.entries(materialParams(info))) g = setParam(g, nodeId, key, value)
  const ports = new Set(Object.values(SLOT_PORT))
  g = { ...g, links: g.links.filter((link) => !(link.to[0] === nodeId && ports.has(link.to[1]))) }
  const made = new Map<string, string>()
  let row = 0
  for (const [slot, map] of Object.entries(info?.maps ?? {}) as Array<[TextureSlot, MaterialInfo['maps'][TextureSlot]]>) {
    if (!map) continue
    const key = [map.index, map.repeat.join(','), map.offset.join(','), map.rotation, map.channel, map.wrap].join('|')
    let tex = made.get(key)
    if (!tex) {
      const params: Record<string, number | string | boolean> = { source: 'model', modelFile: asset.path, textureIndex: map.index }
      if (Math.abs(map.repeat[0] - 1) > 1e-6) params.repeatX = round(map.repeat[0], 4)
      if (Math.abs(map.repeat[1] - 1) > 1e-6) params.repeatY = round(map.repeat[1], 4)
      if (map.offset[0]) params.offsetX = round(map.offset[0], 4)
      if (map.offset[1]) params.offsetY = round(map.offset[1], 4)
      if (map.rotation) params.rotation = round(map.rotation, 3)
      if (map.channel) params.uvChannel = map.channel
      if (map.wrap !== 'repeat') params.wrap = map.wrap
      const added = addNode(g, 'texture', (node.x ?? 0) - 190, (node.y ?? 0) + row * 60, { name: `纹理 ${map.index + 1}`, params, group: node.group ?? null })
      g = added.graph
      tex = added.id
      made.set(key, tex)
      row += 1
    }
    g = connect(g, [tex, 'texture'], [nodeId, SLOT_PORT[slot]])
  }
  return g
}

type Progress = (text: string) => void

/** Blender 工程 → GLB（主进程调本机的 Blender）；别的格式原样返回。失败返回原因 */
export async function prepareModelFile(path: string, progress: Progress = () => { }): Promise<{ ok: true; path: string } | { ok: false; message: string }> {
  // 内置模型（builtin:planet-earth 这种）程序自己生成，不读文件
  if (path.startsWith('builtin:')) return { ok: true, path }
  if (/\.blend$/i.test(path)) {
    progress('正在用 Blender 把工程转成 glTF（第一次要几秒到几十秒）…')
    const result = await window.desktop.scene3dBlendToGlb(path)
    if (!result.ok || !result.path) return { ok: false, message: result.message || 'Blender 转换失败' }
    return { ok: true, path: result.path }
  }
  if (!modelFormatOf(path)) return { ok: false, message: '不认识的模型格式：支持 glb / gltf / fbx / obj，以及 Blender 工程 .blend' }
  // 拖进来的文件：让主进程放行它所在的目录（glTF 旁边的 .bin、贴图也在那里）
  const granted = await window.desktop.scene3dGrantModel(path)
  if (!granted) return { ok: false, message: '这个文件读不到（不存在，或者不是模型文件）' }
  return { ok: true, path }
}

/**
 * 导入一个模型文件到这个 3D合成：读文件 → 按上面的规则建节点 → 一步撤销。
 * at 不给就放在节点区现有节点的下面
 */
export async function importModelToScene3d(
  timelineId: string,
  source: string,
  at?: { x: number; y: number },
  /** 按真实尺寸摆（内置办公家具）：不自动缩放到画面里 */
  placement?: Parameters<typeof buildModelImport>[5]
): Promise<Scene3dResult & { nodeId?: string }> {
  const status = (text: string): void => useEditor.getState().setStatus(text)
  const name = baseName(source)
  try {
    const prepared = await prepareModelFile(source, status)
    if (!prepared.ok) {
      status(prepared.message)
      return { ok: false, message: prepared.message }
    }
    status(`正在读取模型「${name}」…`)
    const asset = await loadModelAsset(prepared.path)
    if (!asset) {
      const message = `模型「${name}」没读进来：${modelError(prepared.path) ?? '文件可能坏了'}`
      status(message)
      return { ok: false, message }
    }
    if (!asset.partOrder.length && !asset.nodes.some((node) => node.light)) {
      const message = `「${name}」里没有网格（空文件，或者只有动画数据）`
      status(message)
      return { ok: false, message }
    }
    const { project } = useEditor.getState()
    const graph = scene3dTimeline(project, timelineId)?.scene3d
    if (!graph) return { ok: false, message: '这个 3D合成已经不在了' }
    const level = useScene3d.getState().groupLevel
    const place =
      at ??
      (() => {
        const same = graph.nodes.filter((node) => (node.group ?? null) === level)
        const xs = same.map((node) => node.x ?? 0)
        const ys = same.map((node) => node.y ?? 0)
        return { x: xs.length ? Math.min(...xs) : 0, y: ys.length ? Math.max(...ys) + 120 : 0 }
      })()
    let built: Built | null = null
    const ok = editGraph(timelineId, `导入模型「${name}」`, (g) => {
      built = buildModelImport(g, asset, place, level, { width: project.width, height: project.height }, placement)
      return built.graph
    })
    const result = built as Built | null
    if (!ok || !result) return { ok: false, message: '没导进去' }
    const shown = result.group ?? result.root
    useScene3d.getState().select([shown], shown)
    // 节点区平移到新节点那里（组放在合并3D 左上，原来的视图里可能看不到）
    useScene3d.getState().requestReveal(result.group ? [shown] : result.created)
    const parts = [`${result.models} 块模型`, result.textures ? `${result.textures} 张纹理` : '', result.lights ? `${result.lights} 盏灯` : ''].filter(Boolean)
    const message = `已导入「${name}」：${parts.join('、')}${result.group ? '（是一个节点组：双击进去改每一块）' : ''}${asset.animations ? '；文件里的动画不播（按静止姿态）' : ''}`
    status(message)
    uiAction('scene3d', '导入模型', { 文件: prepared.path, 模型块: result.models, 纹理: result.textures, 灯: result.lights, 打组: Boolean(result.group) })
    return { ok: true, message, nodeId: shown }
  } catch (error) {
    const message = uiFail('scene3d', `导入模型「${name}」失败`, error)
    status(message)
    return { ok: false, message }
  }
}

/** 弹选文件对话框导入（素材库「模型」页、模型节点的「选择…」） */
export async function pickAndImportModel(timelineId: string): Promise<Scene3dResult> {
  const path = await window.desktop.scene3dPickModel()
  if (!path) return { ok: false, message: '已取消' }
  return importModelToScene3d(timelineId, path)
}

/** 内置办公家具（白色办公室）：按真实尺寸放在原点（桌面 0.74 米高，1 毫米 = 1 像素） */
export function importOfficeToScene3d(timelineId: string, file: string): Promise<Scene3dResult & { nodeId?: string }> {
  return importModelToScene3d(timelineId, file, undefined, { position: [0, 0, 0] })
}

/**
 * 素材库「白色办公室（整套）」：白色影棚 + 整套家具 + 坐在桌后的黑框眼镜球，摄像机摆到中景；一步撤销。
 * withDisplay = 再在桌子左边放一块投屏大屏幕（教程用：屏幕那一块的纹理节点「画面」口接图就是投屏内容）
 */
export async function addOfficeSetToScene3d(timelineId: string, withDisplay = false): Promise<Scene3dResult> {
  try {
    const assets: Partial<Record<OfficeItem, ModelAsset>> = {}
    for (const [item, file] of Object.entries(OFFICE_ITEM_FILE) as Array<[OfficeItem, string]>) {
      if ((item === 'display' && !withDisplay) || item === 'displayV') continue
      const asset = await loadModelAsset(file)
      if (asset) assets[item] = asset
    }
    const { project } = useEditor.getState()
    let notes: string[] = []
    const ok = editGraph(timelineId, withDisplay ? '加白色办公室（整套 + 投屏大屏幕）' : '加白色办公室（整套）', (g) => {
      const built = addOfficeSet(g, assets, { width: project.width, height: project.height })
      notes = built.notes
      return built.graph
    })
    if (!ok) return { ok: false, message: '没加进去（这个 3D合成已经不在了？）' }
    const message = `已加白色办公室：白色影棚、办公桌、办公椅、笔记本电脑、咖啡杯、小盆栽、${withDisplay ? '左边的投屏大屏幕（屏幕纹理节点的「画面」口接图就是投屏内容）、' : ''}黑框眼镜球，摄像机摆到${withDisplay ? '同框（角色和大屏幕）' : '中景'}${notes.length ? `（${notes.join('；')}）` : ''}`
    useEditor.getState().setStatus(message)
    uiAction('scene3d', '加白色办公室（整套）', { 家具: Object.keys(assets).length })
    return { ok: true, message }
  } catch (error) {
    const message = uiFail('scene3d', '加白色办公室失败', error)
    useEditor.getState().setStatus(message)
    return { ok: false, message }
  }
}

/** 渲染3D 的风格切到卡通（三渲二）：加低多边形模型 / 骨骼角色时一起切（已经是卡通就不动） */
function withToonStyle(g: Scene3d): Scene3d {
  const render = mainChain(g).render
  if (!render || render.params?.style === 'toon') return g
  return setParam(g, render.id, 'style', 'toon')
}

/** 内置低多边形模型（三渲二场景小件）：和导入模型一样建节点，渲染3D 顺手切到卡通风格 */
export async function importLowpolyToScene3d(timelineId: string, file: string): Promise<Scene3dResult & { nodeId?: string }> {
  const result = await importModelToScene3d(timelineId, file)
  if (result.ok) editGraph(timelineId, '渲染风格改成卡通', withToonStyle)
  return result
}

/** 加一个骨骼角色节点（内置简笔小人；params = 添加菜单里那几个样子的参数），接进主链，渲染3D 切到卡通 */
export function addRigToScene3d(timelineId: string, params: Record<string, string | number | boolean>, name = '简笔小人'): Scene3dResult & { nodeId?: string } {
  const graph = scene3dTimeline(useEditor.getState().project, timelineId)?.scene3d
  if (!graph) return { ok: false, message: '这个 3D合成已经不在了' }
  const level = useScene3d.getState().groupLevel
  const same = graph.nodes.filter((node) => (node.group ?? null) === level)
  const x = same.length ? Math.min(...same.map((node) => node.x ?? 0)) : 0
  const y = same.length ? Math.max(...same.map((node) => node.y ?? 0)) + 120 : 0
  let id = ''
  const ok = editGraph(timelineId, `加角色「${name}」`, (g) => {
    const added = addNode(g, 'rig', x, y, { name, params, group: level })
    id = added.id
    const scene = attachToScene(added.graph, added.id)
    return params.file === XIAOJU_FILE ? scene : withToonStyle(scene)
  })
  if (!ok || !id) return { ok: false, message: '没加进去' }
  useScene3d.getState().select([id], id)
  useScene3d.getState().requestReveal([id])
  uiAction('scene3d', '加骨骼角色', { 角色: name })
  const message = params.file === XIAOJU_FILE
    ? '已加小桔。在属性面板点选表情和动作，移动播放头可以继续编排。'
    : `已加角色「${name}」（骨骼角色节点：动作、表情在属性面板里写时间轴）`
  return { ok: true, message, nodeId: id }
}
