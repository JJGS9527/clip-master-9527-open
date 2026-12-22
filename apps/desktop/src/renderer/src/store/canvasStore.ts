import { create } from 'zustand'
import { controlTypeOfPreprocess, type ImagePreprocessMode } from '../../../shared/canvasImage'
import { parseChoiceKey } from '../../../shared/capabilities'
import { sdModelSupportsAlpha } from '../../../shared/sdFolders'
import { persistRead, persistWrite, storeAction, storeFail, storeNoop, trackedSet } from '../lib/storeLog'
import { createPanelHistory, registerUndoDomain } from '../lib/panelHistory'
import type { HistoryResult } from '../lib/history'
import { planVideo, type CanvasVideoParams, type VideoNodeInputs } from '../lib/canvasVideoPlan'
import { useEditor } from '../store'
import { storyboardIsBlank, useStoryboard } from './storyboardStore'
import { useVideoGen, type VideoGenJob } from './videoGenStore'

export type CanvasDockMode = 'hidden' | 'float' | 'docked'
/**
 * 节点类型。
 *
 * **图像节点是唯一的生成单元**：空的图像节点 + 提示词 = 文生图，
 * 有图的图像节点 + 提示词 = 以本图重绘。提示词不是一种节点 ——
 * 选中图像节点后在下方卡片里写就行，多一种「提示词节点」只会让人先建一个
 * 再连线才能出图，白绕一圈。
 *
 * 加工动作一律**派生成新节点**（在画布上看得见来源和产物），不做成卡片上的按钮：
 * - mask：在上游图像上涂要重绘的区域 → 局部重绘（inpainting），产物是新的图像节点
 * - upscale：把上游图像放大，放大结果就显示在这个节点里
 * - redraw：整张重绘。和图像节点勾「以本图为输入」的区别是**非破坏**：
 *   原图留在上游不动，变体落在这个节点里，可以并排比
 * - lora：挂一个 LoRA 再生成（引擎那边是 `--lora-model-dir` + 提示词里注入 `<lora:名:权重>`）
 * - style：拿上游那张图当风格参考生成新图（引擎那边是 IP-Adapter：
 *   `--ip-adapter` + `--clip_vision` + `--ip-adapter-image`）
 * - preprocess：从上游图提线稿 / 软边缘 / 线框，产出「构图控制图」。
 *   纯 ffmpeg 滤镜，不需要任何模型，所以这个节点开箱就能用
 * - control：拿上游那张控制图约束构图再生成（引擎那边是 ControlNet：
 *   `--control-net` + `--control-image` + `--control-strength`）
 *
 * 原来的「AI 视频」「AI 故事板」两个独立窗口并进来之后多了两类节点：
 * - video：云端生视频。左边接首帧 / 尾帧 / 参考图（都可选，按接线推断玩法），卡片里选模型、写描述，
 *   任务进「视频任务」抽屉（store/videoGenStore），成片进素材库、挂在节点上轮播
 * - sbScript / sbCharacter / sbScene / sbShot：故事板。数据（原文、画风、角色外观、分镜字段、出图、
 *   排到时间线）仍在 store/storyboardStore，画布只是把它摊开成节点：剧本节点管原文拆解与全片参数，
 *   角色 / 场景节点是定妆图 / 定调图，分镜节点出每一镜的图；「角色 → 分镜」「场景 → 分镜」的连线就是
 *   这一镜的出场角色和场景，拖线改的就是故事板里的数据
 */
export type CanvasNodeKind =
  | 'image'
  | 'mask'
  | 'upscale'
  | 'crop'
  | 'redraw'
  | 'lora'
  | 'style'
  | 'preprocess'
  | 'control'
  | 'note'
  | 'video'
  | 'sbScript'
  | 'sbCharacter'
  | 'sbScene'
  | 'sbShot'

/**
 * 每种节点的行为描述，**所有判断都从这里取**。
 *
 * 之前这些规则散在 UI 里（一长串 `kind === 'xxx'` 的三元表达式）：
 * 加一种节点要改五六个地方，漏一个就出现「菜单里能建、但卡片不认」这种不一致。
 * 集中成一张表之后，加节点只改这里 + 它自己的控件。
 */
/**
 * 输入槽 id。一个节点可以有多个输入 —— 引擎本来就支持同时吃多张图：
 * `-i`（输入图）、`--control-image`（构图控制）、`--ip-adapter-image`（风格参考）
 * 是三条**互不干扰的通道**。原来每个节点只有一个 sourceId，
 * 「在这张图上、按那张线稿的构图、重绘」这种组合根本表达不出来。
 */
export type CanvasSlotId =
  | 'source'
  | 'control'
  | 'style'
  // 视频节点：首帧 / 尾帧 / 参考图（参考图生视频最多吃三张，从这三个口进）
  | 'first'
  | 'last'
  | 'ref1'
  | 'ref2'
  | 'ref3'
  // 故事板分镜：出场角色（可以接好几个）/ 场景
  | 'roles'
  | 'scene'

export type CanvasSlotSpec = {
  id: CanvasSlotId
  label: string
  /** 少了它这个节点就跑不了 */
  required: boolean
  /** 一个口能接好几个上游（故事板分镜的「出场角色」）。连线存在 node.multi 里 */
  multi?: boolean
  /** 只认这几种上游节点；不写 = 任何能出图的节点 */
  accepts?: CanvasNodeKind[]
}

export type CanvasNodeSpec = {
  label: string
  /** 输入槽（顺序就是端口从上到下的顺序）。空数组 = 没有输入口 */
  slots: CanvasSlotSpec[]
  /** 走 generate（要提示词和采样参数） */
  generates: boolean
  /** 不走 generate、有自己的执行动作 */
  action?: 'upscale' | 'crop' | 'preprocess' | 'video' | 'storyboard'
  /** 能不能被别的节点当输入（便签不行；视频节点出的是视频，图像口接不了） */
  canBeSource: boolean
}

const SLOT_SOURCE_REQ: CanvasSlotSpec = { id: 'source', label: '源图', required: true }
const SLOT_SOURCE_OPT: CanvasSlotSpec = { id: 'source', label: '输入图', required: false }
const SLOT_CONTROL: CanvasSlotSpec = { id: 'control', label: '控制图', required: true }
const SLOT_STYLE: CanvasSlotSpec = { id: 'style', label: '风格参考图', required: true }
const SLOT_FIRST: CanvasSlotSpec = { id: 'first', label: '首帧', required: false }
const SLOT_LAST: CanvasSlotSpec = { id: 'last', label: '尾帧', required: false }
const SLOT_REF1: CanvasSlotSpec = { id: 'ref1', label: '参考1', required: false }
const SLOT_REF2: CanvasSlotSpec = { id: 'ref2', label: '参考2', required: false }
const SLOT_REF3: CanvasSlotSpec = { id: 'ref3', label: '参考3', required: false }
const SLOT_ROLES: CanvasSlotSpec = { id: 'roles', label: '角色', required: false, multi: true, accepts: ['sbCharacter'] }
const SLOT_SCENE: CanvasSlotSpec = { id: 'scene', label: '场景', required: false, accepts: ['sbScene'] }

/** 视频节点那三个参考图口 */
export const VIDEO_REF_SLOTS: CanvasSlotId[] = ['ref1', 'ref2', 'ref3']

/** 故事板的几类节点 */
const STORY_KINDS: ReadonlySet<CanvasNodeKind> = new Set(['sbScript', 'sbCharacter', 'sbScene', 'sbShot'])

/**
 * 派生节点摆在源节点右边；那里已经有节点（同一张图派生了好几个）就往下挪，直到不和任何节点重叠。
 * 原来固定摆在「右边 48px」，一张图连着派生几个就全叠在一起，只看得见最上面那个（2026-12-03 AI 搭画布时看到的）。
 */
function freeSpotRightOf(nodes: CanvasNode[], source: CanvasNode): { x: number; y: number } {
  const x = source.x + source.w + 48
  let y = source.y
  const gap = 32
  for (let guard = 0; guard < 200; guard += 1) {
    const hit = nodes.find((node) => node.x < x + source.w && node.x + node.w > x && node.y < y + source.h && node.y + node.h > y)
    if (!hit) break
    y = hit.y + hit.h + gap
  }
  return { x, y }
}

export function isStoryKind(kind: CanvasNodeKind): boolean {
  return STORY_KINDS.has(kind)
}

/** 故事板里「一个实体一个节点」的那几类（剧本节点不算：它是整个故事板，不对应某个实体） */
function isStoryEntity(node: CanvasNode): boolean {
  return node.kind === 'sbCharacter' || node.kind === 'sbScene' || node.kind === 'sbShot'
}

/**
 * 槽的通名，只用在「这种节点没有 xx 口」这类报错里。
 * 节点上显示的叫法用它自己 slots 里的 label（同一个 source 槽在重绘节点叫「源图」、
 * 在风格节点叫「输入图」，因为语义确实不一样）。
 */
export const CANVAS_SLOT_NAMES: Record<CanvasSlotId, string> = {
  source: '输入图',
  control: '控制图',
  style: '风格参考图',
  first: '首帧',
  last: '尾帧',
  ref1: '参考图 1',
  ref2: '参考图 2',
  ref3: '参考图 3',
  roles: '出场角色',
  scene: '场景'
}

export const CANVAS_NODE_SPECS: Record<CanvasNodeKind, CanvasNodeSpec> = {
  // 图像节点没有输入口：它自己就是「这一格图」，要不要拿自己当输入靠卡片上的开关
  image: { label: '图像', slots: [], generates: true, canBeSource: true },
  mask: { label: '蒙版重绘', slots: [SLOT_SOURCE_REQ], generates: true, canBeSource: true },
  redraw: { label: '整张重绘', slots: [SLOT_SOURCE_REQ], generates: true, canBeSource: true },
  lora: { label: 'LoRA', slots: [SLOT_SOURCE_OPT], generates: true, canBeSource: true },
  // 风格 / 控制都能再接一张输入图 —— 引擎的 ip-adapter / control-net 和 -i 是独立通道
  style: { label: '风格参考', slots: [SLOT_STYLE, SLOT_SOURCE_OPT], generates: true, canBeSource: true },
  control: { label: '构图控制', slots: [SLOT_CONTROL, SLOT_SOURCE_OPT], generates: true, canBeSource: true },
  upscale: { label: '放大', slots: [SLOT_SOURCE_REQ], generates: false, action: 'upscale', canBeSource: true },
  // 裁剪：按比例 / 大小 / 位置裁上游那张图，结果写回自己（和放大一样，ffmpeg 无损，不要模型）
  crop: { label: '裁剪', slots: [SLOT_SOURCE_REQ], generates: false, action: 'crop', canBeSource: true },
  preprocess: {
    label: '线稿/边缘',
    slots: [SLOT_SOURCE_REQ],
    generates: false,
    action: 'preprocess',
    canBeSource: true
  },
  note: { label: '便签', slots: [], generates: false, canBeSource: false },
  // 视频节点出的是视频：不能再当图像节点的输入。五个口都可选，玩法按接了哪几个推断
  video: {
    label: '视频',
    slots: [SLOT_FIRST, SLOT_LAST, SLOT_REF1, SLOT_REF2, SLOT_REF3],
    generates: false,
    action: 'video',
    canBeSource: false
  },
  sbScript: { label: '故事板', slots: [], generates: false, action: 'storyboard', canBeSource: false },
  // 角色 / 场景 / 分镜的图（定妆图、定调图、分镜图）都能往下接：放大、重绘、当视频首帧…
  sbCharacter: { label: '角色', slots: [], generates: false, action: 'storyboard', canBeSource: true },
  sbScene: { label: '场景', slots: [], generates: false, action: 'storyboard', canBeSource: true },
  sbShot: { label: '分镜', slots: [SLOT_ROLES, SLOT_SCENE], generates: false, action: 'storyboard', canBeSource: true }
}

/** 会出图的节点（要提示词、要采样参数） */
export const CANVAS_GEN_KINDS: CanvasNodeKind[] = (
  Object.keys(CANVAS_NODE_SPECS) as CanvasNodeKind[]
).filter((kind) => CANVAS_NODE_SPECS[kind].generates)

/** 有输入口的节点 */
export const CANVAS_DERIVED_KINDS: CanvasNodeKind[] = (
  Object.keys(CANVAS_NODE_SPECS) as CanvasNodeKind[]
).filter((kind) => CANVAS_NODE_SPECS[kind].slots.length > 0)

/**
 * 派生时默认接到哪个槽：有必填槽就接必填的第一个，否则接第一个。
 * 从图像节点右键「新建构图控制节点」时，那张图应该进「控制图」而不是「输入图」。
 */
export function primarySlotOf(kind: CanvasNodeKind): CanvasSlotId | null {
  const slots = CANVAS_NODE_SPECS[kind].slots
  if (!slots.length) return null
  return (slots.find((slot) => slot.required) ?? slots[0]).id
}

/**
 * 节点所有接上了线的输入槽（过滤掉空槽），顺序按 spec 里的槽顺序。
 * 画连线、算成环、查缺输入都走这里，免得每处各写一遍 Object.entries 过滤。
 */
export function linkedSlotsOf(node: CanvasNode): Array<{ slot: CanvasSlotSpec; sourceId: string }> {
  const inputs = node.inputs ?? {}
  const out: Array<{ slot: CanvasSlotSpec; sourceId: string }> = []
  for (const slot of CANVAS_NODE_SPECS[node.kind].slots) {
    // 多输入的口（分镜的出场角色）：一个口上好几条线，逐条列出来
    if (slot.multi) {
      for (const sourceId of node.multi?.[slot.id] ?? []) if (sourceId) out.push({ slot, sourceId })
      continue
    }
    const sourceId = inputs[slot.id]
    if (sourceId) out.push({ slot, sourceId })
  }
  return out
}

/** 必填但还没接线的槽。节点上那条红色「缺输入」条就看它 */
export function missingSlotsOf(node: CanvasNode): CanvasSlotSpec[] {
  const inputs = node.inputs ?? {}
  return CANVAS_NODE_SPECS[node.kind].slots.filter(
    (slot) => slot.required && !(slot.multi ? node.multi?.[slot.id]?.length : inputs[slot.id])
  )
}

/**
 * 蒙版的一笔。存的是**归一化坐标**（0~1，相对源图），不是屏幕像素 ——
 * 节点可以随便缩放、画布可以随便平移缩放，笔画都不用重算；
 * 导出蒙版时按源图真实分辨率还原，和源图严格对齐。
 */
export type MaskStroke = {
  /** 归一化点序列，至少一个点（单击也算一笔） */
  points: Array<{ x: number; y: number }>
  /** 笔刷半径，同样是归一化的（相对源图短边） */
  radius: number
  /** true = 擦除（把已涂的地方去掉） */
  erase?: boolean
}
export type CanvasNodeStatus = 'idle' | 'running' | 'error'

/**
 * 节点生成过的一张图 —— 节点下方那排圆点轮播的一格。
 *
 * 只存 url 和文件路径（都是字符串）。**绝不存 base64**：节点整体是要
 * JSON 化进 localStorage 的，内联图片几张就撑爆配额，整张画布都存不下去。
 */
export type CanvasImageVersion = {
  url: string
  path: string
  /** 这一版怎么来的：提示词片段，或者「2× 放大」 */
  label?: string
  at: number
}

/**
 * 每个节点最多留几版。
 *
 * 超了丢最老的 —— 每一版生成时都已经进素材库，丢的只是这个节点的轮播入口，
 * 文件本身还在。不设上限的话一个节点摇几百次就把 localStorage 写满了。
 */
const HISTORY_MAX = 20

/**
 * 追加一版并把它设为当前显示的那一版。
 * 同时更新 imageUrl / imagePath —— 下游派生（放大、蒙版）拿的就是「当前这一版」。
 */
function withNewVersion(node: CanvasNode, version: CanvasImageVersion): Partial<CanvasNode> {
  return withVersions(node, [version])
}

/**
 * 一次追加多版（batch 出图会一次回来好几张），并把**最后一版**设为当前显示。
 * 显示最后一版而不是第一版：用户会觉得「刚出的」就是最新那张。
 */
function withVersions(node: CanvasNode, versions: CanvasImageVersion[]): Partial<CanvasNode> {
  if (!versions.length) return {}
  /**
   * `at` 在一个节点内必须严格递增。
   *
   * 直接用 Date.now() 会撞：一批里的多张是同一毫秒，连着出两批更是整批撞。
   * 撞了之后按 at 做 key / 排序 / 定位都会出错。这里统一改写成
   * 「比已有的最后一版大」，保证节点内唯一 —— 这个不变量只在这一处维护。
   */
  const lastAt = node.history?.length ? node.history[node.history.length - 1].at : 0
  let next = Math.max(Date.now(), lastAt + 1)
  const stamped = versions.map((version) => ({ ...version, at: next++ }))
  const history = [...(node.history ?? []), ...stamped].slice(-HISTORY_MAX)
  const current = history[history.length - 1]
  return {
    history,
    historyIndex: history.length - 1,
    imageUrl: current.url,
    imagePath: current.path
  }
}

/** 视频节点追加一版成片并设为当前（和 withVersions 一样维护 at 递增，换的是 videoUrl / videoPath） */
function withVideoVersion(node: CanvasNode, version: CanvasImageVersion): Partial<CanvasNode> {
  const lastAt = node.history?.length ? node.history[node.history.length - 1].at : 0
  const stamped = { ...version, at: Math.max(Date.now(), lastAt + 1) }
  const history = [...(node.history ?? []), stamped].slice(-HISTORY_MAX)
  return { history, historyIndex: history.length - 1, videoUrl: stamped.url, videoPath: stamped.path }
}

export type CanvasRect = { x: number; y: number; width: number; height: number }
export type CanvasView = { x: number; y: number; zoom: number }

export type CanvasComponentRole = 'vae' | 'llm' | 'llmVision' | 'clipL' | 'clipG' | 't5xxl'

/**
 * 画布级的生成配置：引擎、主模型、配套模型。
 *
 * 为什么这些**不放在节点上**：它们回答的是「我在用哪条管线」，
 * 一张画布上不太可能这个节点用 flux2、那个节点用 sd15 —— 换模型就是换整套组件，
 * 逐节点存只会让人反复设置，而且很容易出现「两个节点配的组件不一致」这种查不出来的问题。
 * 逐节点变化的是提示词、尺寸、步数、种子这些，那些仍在 node.params 里。
 */
export type CanvasConfig = {
  /**
   * 生成通道。
   * - local：每次起一个 sd-cli，有按步进度和采样预览（默认）
   * - server：常驻 sd-server，快约 1.5s/次，但没有进度百分比和预览帧
   * - cloud：云端 API（千问 / 万相 / Z-Image / 可灵、豆包 Seedream、MiniMax image-01，见 main/cloudImage.ts）。
   *   LoRA / ControlNet / 风格参考 / 蒙版 / 透明背景这些本地专属的东西云端不认；输入图当参考图发
   */
  engine: 'local' | 'server' | 'cloud'
  /** 主模型 id（留空 = 用引擎配置里的 defaultImageModel） */
  modelId: string
  /** 云端模型：`providerId/modelId`（capabilities 的 choiceKey）。只在 engine = cloud 时用 */
  cloudKey?: string
  /**
   * 手动指定的配套模型，值是**相对模型目录的路径**（`<子目录>/<文件名>`）。
   * 留空的角色交给主进程按家族自动挑。
   */
  components: Partial<Record<CanvasComponentRole, string>>
  /**
   * 上一次用的生视频模型（`providerId/modelId`）。新建的视频节点默认用它，
   * 免得每建一个视频节点都要重新选一遍厂商和模型。
   */
  videoKey?: string
}

/** 裁剪比例：free = 和原图同比例（只按「大小」缩） */
export type CropAspect = 'free' | '1:1' | '16:9' | '9:16' | '4:3' | '3:4'
export const CROP_ASPECTS: CropAspect[] = ['free', '16:9', '9:16', '1:1', '4:3', '3:4']

/**
 * 裁剪框（0~1，相对原图）：先按比例在原图里放下最大的框，再按「大小」缩，最后按中心位置摆，摆出界就推回来。
 * 节点上的预览框和真正下发给 ffmpeg 的框都从这里算，两边不会对不上。
 */
export function cropBoxOf(
  params: { cropAspect?: CropAspect; cropScale?: number; cropX?: number; cropY?: number },
  srcW: number,
  srcH: number
): { x: number; y: number; w: number; h: number } {
  const aspect = params.cropAspect ?? 'free'
  const scale = Math.min(1, Math.max(0.1, params.cropScale ?? 1))
  let w = 1
  let h = 1
  if (aspect !== 'free' && srcW > 0 && srcH > 0) {
    const [aw, ah] = aspect.split(':').map(Number)
    const target = aw / ah
    const source = srcW / srcH
    // 宽高都是相对原图的比例：目标比原图宽 → 宽占满、高按比例缩；反之高占满
    if (target >= source) h = source / target
    else w = target / source
  }
  w *= scale
  h *= scale
  const cx = Math.min(1, Math.max(0, params.cropX ?? 0.5))
  const cy = Math.min(1, Math.max(0, params.cropY ?? 0.5))
  const x = Math.min(1 - w, Math.max(0, cx - w / 2))
  const y = Math.min(1 - h, Math.max(0, cy - h / 2))
  return { x, y, w, h }
}

/** 节点参数（右栏参数面板编辑的东西；提示词仍存在 node.text，避免老画布迁移） */
export type CanvasNodeParams = {
  negative?: string
  size?: string
  modelId?: string
  steps?: number
  seed?: number
  refImage?: string
  strength?: number
  /**
   * 把本节点现有的图当输入图重绘（img2img），而不是照提示词重新生成一张。
   *
   * 为什么要有这个开关：图像节点出图后结果就在它自己身上，再点「生成」到底是
   * **重新摇一张**还是**在这张上改**，光看节点是分不出来的。默认按图的来路定
   * （导入进来的默认重绘、自己生成的默认重新生成），但一律在卡片上显式画出来，
   * 免得点第二次才发现引擎在拿上一张图当底子越改越烂。
   */
  useSelfAsInput?: boolean
  /** 蒙版笔刷半径（归一化，相对源图短边）。0.08 ≈ 短边的 8% */
  brush?: number
  /** 蒙版是否处于擦除模式 */
  erase?: boolean
  /**
   * CFG（提示词引导强度）。0 或不填 = 用模型家族的官方推荐值。
   * 之所以默认「自动」而不是给个数：蒸馏模型要 1.0、普通模型要 5~7，写死哪个都会坑另一半。
   */
  cfg?: number
  /** 放大节点的倍率（1.5 / 2 / 4） */
  factor?: number
  /** 裁剪节点：比例（free = 不限，按「大小」等比缩原图）、大小（相对能放下的最大框，0.1~1）、中心位置（0~1） */
  cropAspect?: CropAspect
  cropScale?: number
  cropX?: number
  cropY?: number
  /** 裁剪节点：裁过之后又回到原图上调框（节点显示原图 + 框，而不是结果） */
  cropEdit?: boolean
  /**
   * 一次出几张。引擎的 `-b`：模型加载和条件编码只付一次，
   * 第二张起采样也快得多（实测 2.67s → 0.76s）。出来的每张都进历史轮播。
   */
  batch?: number
  /** 采样器，空 = 引擎按模型家族自己选 */
  sampler?: string
  /** 调度器，空 = 同上 */
  scheduler?: string
  /**
   * 高清修复：出图后放大再采样第二遍。
   *
   * 它**只能是生成的选项，做不成节点** —— 第二遍必须和第一遍在同一次进程里、
   * 接着 latent 继续跑。画布上的「放大节点」是事后加工（插值或 ESRGAN，
   * 不重新扩散），两者不是一回事。
   */
  hires?: boolean
  hiresScale?: number
  /** 第二遍步数，0 = 沿用主步数。注意引擎会按重绘强度再推一次，实际步数可能不等于这个值 */
  hiresSteps?: number
  hiresDenoise?: number
  hiresUpscaler?: string
  /** LoRA 节点：文件名（含扩展名，引擎会去掉扩展名注入 `<lora:名:权重>`） */
  loraModel?: string
  /** LoRA 权重，0~2，官方示例多用 0.6~1.0 */
  loraWeight?: number
  /** 风格节点：IP-Adapter 强度，0~1.5 */
  ipStrength?: number
  /**
   * LoRA 节点是否拿上游那张图当输入。
   *
   * 不勾 = 纯文生图 + LoRA（最常用：LoRA 就是拿来出新图的）。
   * 勾上 = 在上游图上重画一遍并挂 LoRA。
   */
  useUpstream?: boolean
  /** 预处理节点：提哪种控制图 */
  edgeMode?: ImagePreprocessMode
  /** 预处理节点：反色（只为了看得顺眼，喂模型时别开 —— canny 原始极性才是对的） */
  edgeInvert?: boolean
  /** 预处理节点：canny 双阈值 */
  edgeLow?: number
  edgeHigh?: number
  /** 控制节点：ControlNet 强度，0~1.5，官方默认 0.9 */
  controlStrength?: number
  /**
   * 出**透明背景**的 PNG（只出主体：贴纸、物件、图标）。
   *
   * 只有 Qwen-Image 2.1 / 2.1 Turbo 能出（透明与否看提示词，主进程按官方 RGBA 句式包好）；
   * 别的模型勾了会被主进程直接拒掉、说清楚原因，不会悄悄出一张满底的图。
   * 出来的图进素材库时主进程会量透明像素（main/media.ts），真透明的自动标成叠加层。
   */
  transparent?: boolean
  /** 视频节点：模型、玩法、时长、分辨率、比例、声音、seed（提示词在 node.text） */
  video?: CanvasVideoParams
}

export type CanvasNode = {
  id: string
  kind: CanvasNodeKind
  x: number
  y: number
  w: number
  h: number
  text?: string
  imageUrl?: string
  /**
   * **出处**：这张图是哪个节点生成的。只用来画一条淡色的溯源连线，
   * 和「接线」是两件事 —— 原来这两个概念挤在同一个字段里，
   * 结果「谁喂我」和「谁生了我」分不开。接线在 inputs 里。
   */
  sourceId?: string
  /**
   * 具名输入槽 → 上游节点 id。
   *
   * 每种节点有哪些槽看 CANVAS_NODE_SPECS。分开存是因为引擎的三条通道
   * （`-i` 输入图 / `--control-image` / `--ip-adapter-image`）互不干扰，
   * 可以同时给，所以「在这张图上、按那张线稿的构图重绘」必须能表达。
   */
  inputs?: Partial<Record<CanvasSlotId, string>>
  status?: CanvasNodeStatus
  error?: string
  params?: CanvasNodeParams
  /** 源文件路径（导入时记录；放大/图生图要靠它，因为渲染层不能存 base64） */
  imagePath?: string
  /**
   * 这张图是哪来的：导入/拖进来的，还是这个节点自己生成的。
   * 只用来决定「再点生成」的默认语义（导入的默认重绘、自己生成的默认重新摇一张）。
   */
  imageOrigin?: 'imported' | 'generated'
  /**
   * 这个节点出过的每一张图，挂在节点下面轮播。
   *
   * 出图结果写回节点自己（不另开节点）后，上一张不能就这么没了 ——
   * 摇了七八张才挑出想要的那张，这里就是回头找它的地方。
   */
  history?: CanvasImageVersion[]
  /** 当前显示第几版（对应 history 的下标） */
  historyIndex?: number
  /**
   * 已经按哪张图调过一次长宽比（存的是那张图的 url）。
   *
   * 有了它，「按图片比例调节点大小」就只在**图变了**的时候做一次：
   * 用户之后手动拖过大小就不会被下一次渲染又改回去。
   */
  fittedFor?: string
  /** 这一次出图的请求 id（取消要用）。跑完就清掉，所以不进持久化也无所谓 */
  requestId?: string
  /** 出图进度 0~1（主进程按采样步数推）。undefined = 没有进度信息 */
  progress?: number
  /**
   * 采样中最新一帧预览图的 url（生成过程中才有，跑完就清掉）。
   * **不进持久化**语义：它指向临时目录，跑完主进程就把整个预览目录删了。
   */
  previewUrl?: string
  /** batch>1 时的「第几张 / 共几张」，只为了界面上显示 */
  progressLabel?: string
  /** 蒙版节点：涂抹的笔画（归一化坐标，跟着持久化一起存） */
  strokes?: MaskStroke[]
  /** 蒙版节点：源图的真实像素尺寸，导出蒙版时要按它还原 */
  sourceWidth?: number
  sourceHeight?: number
  /**
   * 多输入口的连线：口 → 上游节点 id 列表（故事板分镜的「出场角色」）。
   * 普通的单输入口仍在 inputs 里。
   */
  multi?: Partial<Record<CanvasSlotId, string[]>>
  /**
   * 故事板节点：对应 storyboardStore 里哪个角色 / 场景 / 分镜（剧本节点没有）。
   * 节点上只存位置和连线的镜像，字段、图、出图状态都以故事板为准。
   */
  refId?: string
  /** 视频节点：当前显示的那一版成片（history 里存的也是视频） */
  videoUrl?: string
  videoPath?: string
  /** 视频节点：最近一次生成任务（videoGenStore 的 jobKey）。进度、成败、「接着取」都按它对 */
  videoJobKey?: string
}

/** 右栏面板的默认值（节点没设过时用它） */
export const CANVAS_PARAM_DEFAULTS = {
  negative: '',
  size: '1024x1024',
  modelId: '',
  /**
   * 0 = 自动（用模型家族的官方推荐步数）。
   *
   * 原来默认写死 20，而画布**每次都会把 steps 下发**，于是主进程里
   * `clampInt(request.steps, 1, 80, famSteps)` 的家族兜底永远轮不到 ——
   * flux2-klein 官方 4 步，实际一直在跑 20 步。cfg 早就有「0=自动」这个逃生口，
   * steps 没有，这个不一致是真实缺陷：两个都得有，否则家族推荐值形同虚设。
   */
  steps: 0,
  seed: -1,
  refImage: '',
  strength: 0.8,
  brush: 0.08,
  erase: false,
  // 0 = 自动（按模型家族的官方推荐）
  cfg: 0,
  factor: 2,
  cropAspect: 'free' as CropAspect,
  cropScale: 1,
  cropX: 0.5,
  cropY: 0.5,
  batch: 1,
  sampler: '',
  scheduler: '',
  hires: false,
  hiresScale: 2,
  hiresSteps: 0,
  hiresDenoise: 0.7,
  hiresUpscaler: 'Latent',
  loraModel: '',
  loraWeight: 0.8,
  ipStrength: 0.8,
  useUpstream: false,
  edgeMode: 'canny' as ImagePreprocessMode,
  edgeInvert: false,
  edgeLow: 0.08,
  edgeHigh: 0.22,
  controlStrength: 0.9,
  transparent: false
} as const

type CanvasState = {
  mode: CanvasDockMode
  rect: CanvasRect
  view: CanvasView
  nodes: CanvasNode[]
  selectedId: string | null
  /** 画布级生成配置（引擎 / 主模型 / 配套模型），底部配置行编辑的就是它 */
  config: CanvasConfig
  setConfig: (patch: Partial<CanvasConfig>) => void
  /** 单独设某个角色的配套模型；传空串 = 交回自动挑选 */
  setComponent: (role: CanvasComponentRole, value: string) => void
  openFloat: (rect: CanvasRect) => void
  dock: () => void
  hide: () => void
  setRect: (rect: CanvasRect) => void
  setView: (view: CanvasView) => void
  select: (id: string | null) => void
  addNote: (x: number, y: number) => string
  addImageNode: (imageUrl: string, x: number, y: number, imagePath?: string) => string
  /** 从一个图像节点派生蒙版节点（局部重绘用）。源节点没有 imagePath 就返回 null */
  addMaskNode: (sourceNodeId: string) => string | null
  /** 从一个图像节点派生放大节点。源节点没有 imagePath 就返回 null */
  addUpscaleNode: (sourceNodeId: string) => string | null
  /**
   * 从一个图像节点派生出重绘 / LoRA / 风格节点。源节点没有 imagePath 就返回 null。
   * 三种都是「带自己参数的生成节点」，出图走 generate，结果落在自己身上。
   */
  addDerivedNode: (
    kind: 'redraw' | 'lora' | 'style' | 'preprocess' | 'control' | 'crop',
    sourceNodeId: string
  ) => string | null
  /** 跑裁剪节点：按卡片上的比例 / 大小 / 位置裁上游那张图，结果写回这个节点自己（也进素材库） */
  runCrop: (id: string) => Promise<void>
  /**
   * 跑预处理节点：从上游图提线稿 / 软边缘 / 线框，结果写回这个节点自己。
   * 纯 ffmpeg 滤镜，不需要模型，所以这条开箱就能用。
   */
  runPreprocess: (id: string) => Promise<void>
  /**
   * 跑放大节点：拿上游图像按本节点的倍率放大，**结果写回这个节点自己**。
   *
   * 和蒙版节点不一样 —— 蒙版要留着反复改提示词重绘，所以产物另建节点；
   * 放大除了倍率没什么可迭代的，结果就显示在节点里，改倍率再点一次即可。
   */
  runUpscale: (id: string) => Promise<void>
  /** 切到历史里的第几版（节点下方那排圆点），越界会夹到两端 */
  showHistory: (id: string, index: number) => void
  /**
   * 改接线：把 childId 的**某个输入槽**接到 sourceId（传 null = 断开这个槽）。
   *
   * 返回 null 表示成功，否则返回拒绝的原因（界面直接显示，不静默失败）。
   * 一个槽只能接一个上游（再接就是替换），但一个节点可以有多个槽，
   * 所以整张图是 DAG 而不是树 —— 成环检测要穿过所有槽，见实现里的注释。
   */
  linkNodes: (childId: string, slot: CanvasSlotId, sourceId: string | null, fromId?: string) => string | null
  /**
   * 按图片真实比例把节点调成同样的长宽比（长边沿用现在的长边）。
   *
   * 图片 onLoad 时调。节点固定 320×320，出 768×1024 的图时上下留两条黑边，
   * 看着像生成错了尺寸 —— 这里让节点跟着图走。
   * 同一张图只调一次（靠 fittedFor 记住），之后手动拖过大小就不再动。
   */
  fitToImage: (id: string, naturalWidth: number, naturalHeight: number) => void
  /**
   * 追加一笔涂抹。**抬笔时调一次**、带整笔的点序列 ——
   * 每个 pointermove 都调会把整个画布 JSON 反复写进 localStorage。
   */
  addStroke: (id: string, stroke: MaskStroke) => void
  /** 撤销最后一笔 */
  undoStroke: (id: string) => void
  /** 清空所有涂抹 */
  clearStrokes: (id: string) => void
  /** 记录源图真实尺寸（图片 onLoad 时回填，导出蒙版要用） */
  setSourceSize: (id: string, width: number, height: number) => void
  updateNode: (id: string, patch: Partial<CanvasNode>) => void
  /** 右栏参数面板写入（prompt → node.text，其余 → node.params） */
  patchParams: (id: string, patch: Partial<CanvasNodeParams> & { prompt?: string }) => void
  /** 多选（框选 / Shift 加选） */
  selectedIds: string[]
  toggleSelect: (id: string, additive?: boolean) => void
  selectInRect: (rect: { x: number; y: number; w: number; h: number }, additive?: boolean) => void
  clearSelection: () => void
  /** 复制节点（悬浮工具条用）：偏移 24px，参数一并复制 */
  duplicateNode: (id: string) => string | null
  moveNode: (id: string, x: number, y: number) => void
  resizeNode: (id: string, w: number, h: number) => void
  removeNode: (id: string) => void
  /** 出图：空图像节点 = 文生图，带图的图像节点 = 以本图重绘，蒙版节点 = 只重绘涂抹区 */
  generate: (id: string) => Promise<void>
  /** 取消这个节点正在跑的出图 */
  cancelGenerate: (id: string) => void
  /** 主进程推来的出图进度 + 采样预览帧（都不落持久化） */
  setProgress: (id: string, progress: number, previewUrl?: string, label?: string) => void
  clear: () => void
  // ── 视频节点（原「AI 视频」窗口） ──
  /**
   * 新建视频节点。from 给了就把那个节点的图接进 slot（默认首帧），
   * 分镜「生视频」顺手带上这一镜的动作描述和时长。
   */
  addVideoNode: (
    x: number,
    y: number,
    from?: { sourceId: string; slot?: CanvasSlotId; prompt?: string; durationSec?: number }
  ) => string
  /** 视频节点接着的图（从上游节点取成文件路径） */
  videoInputs: (id: string) => VideoNodeInputs
  /** 按卡片上的参数发起一次生视频（云端，按秒计费）。进度和结果由任务表推回节点 */
  runVideo: (id: string) => void
  cancelVideo: (id: string) => void
  /** 接着取上一次没拿到结果的任务：只查询 + 下载，不重新提交、不重复收费 */
  resumeVideo: (id: string) => void
  // ── 故事板（原「AI 故事板」窗口） ──
  /** 在画布上摊开故事板（剧本节点 + 已有的角色 / 场景 / 分镜），返回剧本节点 id。已经有了就定位过去 */
  addStoryboard: (x: number, y: number) => string
  /** 按故事板的数据补齐 / 删掉画布上的角色、场景、分镜节点（数据在 storyboardStore，画布只管位置和连线） */
  syncStoryboard: () => void
  /** 把故事板的节点重新排一遍：剧本 | 角色 · 场景 | 分镜网格 */
  relayoutStoryboard: () => void
  /** 删掉整个故事板：分镜、角色、场景和分镜图都删，原文也清掉（画风留着） */
  removeStoryboard: () => void
  /** 多选「生成」：出图节点走 generate，故事板节点走故事板自己的出图（视频节点不在里面：按秒计费，要一个个点） */
  generateMany: (ids: string[]) => void
  /** 让画布视图移到这些节点上（画布还没打开就等打开时再移） */
  revealNodes: (ids: string[]) => void
  focusRequest: { ids: string[]; nonce: number } | null
  /** 工具条上的「视频任务」抽屉开没开（界面状态，不存） */
  jobsOpen: boolean
  setJobsOpen: (open: boolean) => void
  /**
   * 随工程保存（lib/projectSessionParts.ts 的 canvas 部分）：节点 + 视口进工程存档，每个工程一张画布。
   * 引擎 / 主模型 / 配套模型这些「用哪条管线」的设置不跟工程走，仍是本机的。
   */
  captureForProject: () => CanvasProjectData
  restoreForProject: (data: unknown, reason: 'open' | 'new') => void
  /**
   * 保存工程时主进程把生成的素材收进了工程文件夹（旧路径 → 新路径，见 main/projectMedia.ts）：
   * 画布节点上的图 / 视频路径跟着改过去，免得清掉「未保存工程」缓存后画布上的图变成死链。
   */
  adoptMovedPaths: (moved: Record<string, string>) => void
}

/** 工程存档里画布那一份 */
export type CanvasProjectData = { v: 1; nodes: CanvasNode[]; view: CanvasView }

/** 存档 / 撤销都不要的运行态字段 */
function stripRuntime(node: CanvasNode): CanvasNode {
  const { requestId, progress, previewUrl, progressLabel, ...rest } = node
  void requestId
  void progress
  void previewUrl
  void progressLabel
  return rest.status === 'running' ? { ...rest, status: 'idle' } : rest
}

const STORAGE_KEY = 'kb.canvas.v1'

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
}

/** 画布级配置的初值：引擎默认本地（唯一真能跑的），模型和组件都交给自动挑选 */
export const CANVAS_CONFIG_DEFAULT: CanvasConfig = { engine: 'local', modelId: '', components: {} }

type PersistShape = Pick<CanvasState, 'rect' | 'view' | 'nodes' | 'config'> & {
  /** 这张画布已经归某个工程管了（见 restoreForProject）。老版本存下的那一张没有这个标记 */
  bound?: boolean
}

function loadPersist(): Partial<PersistShape> | null {
  const parsed = persistRead<Partial<PersistShape> | null>('canvas', STORAGE_KEY, null)
  if (!parsed) return parsed
  return { ...parsed, nodes: migrateNodes(parsed.nodes ?? [], 'load') }
}

/** 老数据迁移 + 把上次没跑完的节点恢复成空闲（localStorage 和工程存档里读出来的都走这里） */
function migrateNodes(rawNodes: CanvasNode[], from: string): CanvasNode[] {
  const parsed = { nodes: rawNodes }
  /**
   * 老画布里可能存着 `kind: 'prompt'` 的节点（提示词节点已经取消了）。
   * 直接丢掉会让用户写过的提示词凭空消失，所以原地转成空的图像节点 ——
   * 语义完全一样：选中它、在卡片里写提示词、生成。
   */
  const migrated = (parsed.nodes ?? []).map((raw) => {
    const node = (raw.kind as string) === 'prompt' ? { ...raw, kind: 'image' as const } : { ...raw }
    /**
     * 老数据只有一个 sourceId，它当时既是「接线」又是「出处」。
     * 现在拆成两个字段，所以把它按节点类型灌进对应的输入槽 ——
     * 不迁移的话老画布上所有派生节点都会变成「缺输入」。
     */
    if (node.sourceId && !node.inputs) {
      const slot = primarySlotOf(node.kind)
      if (slot) node.inputs = { [slot]: node.sourceId }
    }
    /**
     * 上次关掉时还在跑的节点：那个出图请求早就没了，按「空闲」恢复。
     * 不恢复的话按钮一直是「生成中…」（禁用），点「取消」主进程也找不到这个请求，节点就卡死了。
     */
    if (node.status === 'running') {
      node.status = 'idle'
      delete node.requestId
      delete node.progress
      delete node.previewUrl
      delete node.progressLabel
    }
    return node
  })
  const promptCount = (parsed.nodes ?? []).filter((node) => (node.kind as string) === 'prompt').length
  storeAction('canvas', from, {
    节点数: migrated.length,
    老提示词节点已转成图像节点: promptCount,
    // 节点里如果混进了 base64（imageUrl 是 data: 开头）就会撑爆 localStorage 配额
    内联base64节点: migrated.filter((node) => node.imageUrl?.startsWith('data:')).length
  })
  return migrated
}

function persist(state: CanvasState): void {
  const body = JSON.stringify({
    rect: state.rect,
    view: state.view,
    nodes: state.nodes,
    // 引擎/模型/配套模型要记住：每次开画布都重选一遍模型没人受得了
    config: state.config,
    bound: canvasBound
  })
  // 原来是空 catch：配额一满整个画布就存不下去，用户重启后节点全没了却不知道为什么
  persistWrite('canvas', STORAGE_KEY, body)
}

const saved = loadPersist()
/**
 * 本机这张画布是不是已经跟着工程走了。false = 老版本留下的全局画布：
 * 第一次打开（或新建）工程时它整张交给那个工程，之后每个工程各有一张（见 restoreForProject）。
 */
let canvasBound = saved?.bound === true
/** 正在做「不算用户改动」的写入（保存后改指新路径）：随工程保存的订阅看到它就不标未保存 */
let silentWrite = false
export function isCanvasSilentWrite(): boolean {
  return silentWrite
}

let viewRaf = 0
let pendingView: CanvasView | null = null
/**
 * 视口的持久化要**延后合并**写。
 *
 * persist 是同步的 `JSON.stringify(整张画布) + localStorage.setItem`。
 * 滚轮缩放、拖画布、拖迷你地图都是每帧改视口，原来每帧都写一次 ——
 * 主线程被同步 IO 拖住，掉帧看起来就是「画布在闪/卡」。
 * 视口本身丢一帧不要紧，停手 400ms 再落盘就够了。
 */
let viewPersistTimer = 0
function persistViewSoon(getState: () => CanvasState): void {
  if (viewPersistTimer !== 0) clearTimeout(viewPersistTimer)
  // 落盘时重新取一次 state，别把当时那一帧的旧视口写进去
  viewPersistTimer = window.setTimeout(() => {
    viewPersistTimer = 0
    persist(getState())
  }, 400)
}

/**
 * 画布的撤销栈（Ctrl+Z 落在画布里时用它，见 canvasUndo）。
 *
 * 原来画布上增删节点、移动、连线、改参数一概撤销不了 —— 手一滑删掉一个摇了十几张图的节点，图和参数就都没了；
 * 而在画布里按 Ctrl+Z 撤掉的是时间线上一步看不见的编辑。
 * 只记「结构性编辑」（节点增删 / 位置大小 / 连线 / 参数 / 涂抹）；出图进度、生成结果这些后台写入不记，
 * 撤销时也不回滚它们（见 restoreCanvasNodes）。
 */
const canvasHistory = createPanelHistory<CanvasNode[]>('canvas')

export const useCanvas = create<CanvasState>((rawSet, get) => {
  const set = trackedSet<CanvasState>('canvas', rawSet, get)
  /** 改之前调一次：记下「这一步之前」的节点 */
  const mark = (label: string, options?: { coalesceKey?: string; coalesceMs?: number }): void =>
    canvasHistory.checkpoint(label, get().nodes, options)
  return {
    mode: 'hidden',
    rect: saved?.rect ?? { x: 120, y: 96, width: 1080, height: 720 },
    view: saved?.view ?? { x: 0, y: 0, zoom: 0.85 },
    nodes: saved?.nodes ?? [],
    selectedId: null,
    // 老画布没有 config 字段，合并一层默认值免得 components 是 undefined
    config: { ...CANVAS_CONFIG_DEFAULT, ...(saved?.config ?? {}), components: saved?.config?.components ?? {} },
    setConfig: (patch) => {
      set((state) => ({ config: { ...state.config, ...patch } }))
      storeAction('canvas', 'setConfig', patch as Record<string, unknown>)
      persist(get())
    },
    setComponent: (role, value) => {
      set((state) => {
        const next = { ...state.config.components }
        // 空串表示「交回自动挑选」，要真的把键删掉而不是留个空值
        if (value) next[role] = value
        else delete next[role]
        return { config: { ...state.config, components: next } }
      })
      storeAction('canvas', 'setComponent', { role, value: value || '(自动)' })
      persist(get())
    },
    openFloat: (rect) => {
      set({ mode: 'float', rect })
      persist(get())
    },
    dock: () => {
      set({ mode: 'docked' })
      persist(get())
    },
    hide: () => {
      set({ mode: 'hidden' })
      persist(get())
    },
    setRect: (rect) => {
      set({ rect })
      persist(get())
    },
    setView: (view) => {
      // rAF 合流：滚轮/拖动/迷你地图/框选同一帧内多次改视口，只提交一次渲染
      pendingView = view
      if (viewRaf !== 0) return
      viewRaf = requestAnimationFrame(() => {
        viewRaf = 0
        if (!pendingView) return
        set({ view: pendingView })
        pendingView = null
        persistViewSoon(get)
      })
    },
    // 单选入口也要维护多选数组，避免 selectedId 与 selectedIds 打架
    select: (id) => set({ selectedId: id, selectedIds: id ? [id] : [] }),
    addNote: (x, y) => {
      const id = uid('n')
      const node: CanvasNode = { id, kind: 'note', x, y, w: 240, h: 160, text: '' }
      mark('新建便签')
      set((state) => ({ nodes: [...state.nodes, node], selectedId: id }))
      persist(get())
      return id
    },
    /**
     * 建图像节点。
     *
     * `imagePath` 必须接住 —— 它是裁剪 / 放大 / 图生图的唯一依据（渲染层不能存 base64，
     * 所以节点里只有 url 是没法再加工的）。之前实现漏了这个参数，
     * 结果所有节点的 imagePath 恒为 undefined，派生放大/蒙版节点的条件永远不成立。
     */
    addImageNode: (imageUrl, x, y, imagePath) => {
      const id = uid('n')
      // imageUrl 传空串 = 空的图像节点，就是「我要文生图」的起点
      const node: CanvasNode = {
        id,
        kind: 'image',
        x,
        y,
        w: 320,
        h: 320,
        imageUrl,
        imagePath,
        // 带着源文件建出来的都是外面导入的图（拖入 / 导入 / 从素材库拿）
        imageOrigin: imagePath ? 'imported' : undefined,
        text: '',
        status: 'idle'
      }
      mark('新建图像节点')
      set((state) => ({ nodes: [...state.nodes, node], selectedId: id, selectedIds: [id] }))
      persist(get())
      return id
    },
    /**
     * 蒙版节点必须从一个**有源文件**的图像节点派生。
     *
     * 只有 imageUrl 没有 imagePath 的节点不行 —— 局部重绘要把底图路径交给引擎，
     * 拿不到路径就只能报错。所以这里直接拦住，而不是建一个注定跑不了的节点。
     */
    addMaskNode: (sourceNodeId) => {
      const source = get().nodes.find((item) => item.id === sourceNodeId)
      if (!source || source.kind !== 'image' || !source.imagePath) {
        storeNoop('canvas', 'addMaskNode', !source ? '找不到源节点' : '源节点不是带源文件的图像节点', {
          sourceNodeId,
          kind: source?.kind,
          有imagePath: Boolean(source?.imagePath)
        })
        return null
      }
      const id = uid('n')
      const node: CanvasNode = {
        id,
        kind: 'mask',
        ...freeSpotRightOf(get().nodes, source),
        w: source.w,
        h: source.h,
        // 蒙版节点自己也持有底图：显示要用，导出蒙版和送生成也要用
        imageUrl: source.imageUrl,
        imagePath: source.imagePath,
        inputs: { source: source.id },
        text: '',
        strokes: [],
        status: 'idle'
      }
      mark('新建蒙版节点')
      set((state) => ({ nodes: [...state.nodes, node], selectedId: id, selectedIds: [id] }))
      persist(get())
      storeAction('canvas', 'addMaskNode', { id, 源节点: sourceNodeId })
      return id
    },
    /**
     * 放大节点同样必须从一个**有源文件**的图像节点派生：
     * 放大要把底图路径交给主进程的 ffmpeg / ESRGAN，只有 url 没有路径就没法加工。
     */
    // 同上：建的时候不要求上游已经有图，跑的时候才要（runUpscale 里检查）
    addUpscaleNode: (sourceNodeId) => {
      const source = get().nodes.find((item) => item.id === sourceNodeId)
      if (!source || !CANVAS_NODE_SPECS[source.kind].canBeSource) {
        storeNoop('canvas', 'addUpscaleNode', !source ? '找不到源节点' : '这种节点不能当输入', {
          sourceNodeId,
          kind: source?.kind
        })
        return null
      }
      const id = uid('n')
      const node: CanvasNode = {
        id,
        kind: 'upscale',
        ...freeSpotRightOf(get().nodes, source),
        w: source.w,
        h: source.h,
        inputs: { source: source.id },
        params: { factor: 2 },
        status: 'idle'
      }
      mark('新建放大节点')
      set((state) => ({ nodes: [...state.nodes, node], selectedId: id, selectedIds: [id] }))
      persist(get())
      storeAction('canvas', 'addUpscaleNode', { id, 源节点: sourceNodeId })
      return id
    },
    /**
     * 派生节点**不要求上游现在就有图**。
     *
     * 原来强制 `source.imagePath` 存在，后果是没法先把管线搭好再跑：
     * 「图像 → 线稿 → 构图控制」这条链里，线稿节点刚建出来是空的，
     * 于是根本建不出下游的控制节点，必须先跑一次线稿。节点图不该有这种顺序约束。
     * 真正需要图的时刻是**执行**时，那里已经逐个检查过并给出可行动的报错
     * （generate / runUpscale / runPreprocess 都会说「上游图像没有源文件」）。
     * 例外是蒙版节点：要在底图上涂抹，没图连界面都画不出来，所以它仍然要求先有图。
     */
    addDerivedNode: (kind, sourceNodeId) => {
      const source = get().nodes.find((item) => item.id === sourceNodeId)
      if (!source || !CANVAS_NODE_SPECS[source.kind].canBeSource) {
        storeNoop('canvas', 'addDerivedNode', !source ? '找不到源节点' : '这种节点不能当输入', {
          kind,
          sourceNodeId,
          源类型: source?.kind
        })
        return null
      }
      const id = uid('n')
      /**
       * 从图像节点右键派生时，那张图要进**主槽**：
       * 建构图控制节点，图应该落在「控制图」上，而不是可选的「输入图」上。
       */
      const slot = primarySlotOf(kind)
      const node: CanvasNode = {
        id,
        kind,
        ...freeSpotRightOf(get().nodes, source),
        w: source.w,
        h: source.h,
        inputs: slot ? { [slot]: source.id } : undefined,
        text: '',
        status: 'idle',
        params:
          kind === 'lora'
            ? { loraWeight: 0.8 }
            : kind === 'style'
              ? { ipStrength: 0.8 }
              : kind === 'crop'
                ? { cropAspect: '16:9', cropScale: 1, cropX: 0.5, cropY: 0.5 }
                : kind === 'preprocess'
                  ? { edgeMode: 'canny' as ImagePreprocessMode, edgeLow: 0.08, edgeHigh: 0.22 }
                  : kind === 'control'
                    ? { controlStrength: 0.9 }
                    // 重绘默认 0.6：改得动，又不至于把构图整个推翻
                    : { strength: 0.6 }
      }
      mark(`新建${CANVAS_NODE_SPECS[kind].label}节点`)
      set((state) => ({ nodes: [...state.nodes, node], selectedId: id, selectedIds: [id] }))
      persist(get())
      storeAction('canvas', 'addDerivedNode', { id, kind, 源节点: sourceNodeId })
      return id
    },
    runUpscale: async (id) => {
      const node = get().nodes.find((item) => item.id === id)
      if (!node || node.kind !== 'upscale') {
        storeNoop('canvas', 'runUpscale', !node ? '找不到该节点' : '不是放大节点', { id, kind: node?.kind })
        return
      }
      const upstreamId = node.inputs?.source
      const source = upstreamId ? get().nodes.find((item) => item.id === upstreamId) : undefined
      const path = source?.imagePath
      if (!path) {
        // 上游被删了或本来就没有源文件：写进 error 让节点上看得见，而不是静默失败
        storeNoop('canvas', 'runUpscale', '上游节点没有源文件', { id, 输入: upstreamId })
        get().updateNode(id, {
          status: 'error',
          error: upstreamId
            ? '「源图」接的节点还没有图，先把那个节点跑出来'
            : '还没接「源图」：把一个图像节点的输出口拖到本节点左边的输入口'
        })
        return
      }
      const factor = node.params?.factor ?? 2
      get().updateNode(id, { status: 'running', error: undefined })
      storeAction('canvas', 'runUpscale', { id, 源文件: path, 倍率: factor })
      try {
        // allowAiUpscale：模型目录里有 ESRGAN 就走真超分，没有就退回 lanczos 插值
        const result = await window.desktop.transformImage({ path, scale: factor, allowAiUpscale: true })
        if (!result.ok || !result.path) {
          storeFail('canvas', 'runUpscale', undefined, { id, path, message: result.message })
          get().updateNode(id, { status: 'error', error: result.message || '放大失败' })
          return
        }
        // 产物入素材库，和出图一致：否则临时目录一清就变死链
        try {
          const fps = useEditor.getState().project.fps
          const imported = await window.desktop.importMediaPaths([result.path], fps)
          if (imported.assets.length) useEditor.getState().addAssets(imported.assets)
        } catch (error) {
          storeFail('canvas', 'runUpscale.import', error, { id, path: result.path })
        }
        // 放大也进历史：2× 试完再试 4×，两版都留着对比
        const fresh = get().nodes.find((item) => item.id === id) ?? node
        get().updateNode(id, {
          status: 'idle',
          error: undefined,
          ...withNewVersion(fresh, {
            url: window.desktop.toMediaUrl(result.path),
            path: result.path,
            label: `${factor}× 放大`,
            at: Date.now()
          })
        })
        // 如实告诉用户用的是真超分还是插值
        if (result.message) useEditor.getState().setStatus(result.message)
        storeAction('canvas', 'runUpscale.ok', { id, 产物: result.path, 放大方式: result.upscaler ?? '插值' })
      } catch (error) {
        storeFail('canvas', 'runUpscale', error, { id })
        get().updateNode(id, {
          status: 'error',
          error: error instanceof Error ? error.message : '放大失败'
        })
      }
    },
    runCrop: async (id) => {
      const node = get().nodes.find((item) => item.id === id)
      if (!node || node.kind !== 'crop') {
        storeNoop('canvas', 'runCrop', !node ? '找不到该节点' : '不是裁剪节点', { id, kind: node?.kind })
        return
      }
      const upstreamId = node.inputs?.source
      const source = upstreamId ? get().nodes.find((item) => item.id === upstreamId) : undefined
      const path = source?.imagePath
      if (!path || !source?.imageUrl) {
        storeNoop('canvas', 'runCrop', '上游节点没有源文件', { id, 输入: upstreamId })
        get().updateNode(id, {
          status: 'error',
          error: upstreamId
            ? '「源图」接的节点还没有图，先把那个节点跑出来'
            : '还没接「源图」：把一个图像节点的输出口拖到本节点左边的输入口'
        })
        return
      }
      get().updateNode(id, { status: 'running', error: undefined })
      try {
        // 比例要按原图真实像素算（节点框的比例只是近似），读一下图的原始尺寸
        const size = await new Promise<{ w: number; h: number }>((resolve, reject) => {
          const img = new Image()
          img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight })
          img.onerror = () => reject(new Error('读不到上游那张图'))
          img.src = source.imageUrl as string
        })
        const params = { ...CANVAS_PARAM_DEFAULTS, ...(node.params ?? {}) }
        const crop = cropBoxOf(params, size.w, size.h)
        storeAction('canvas', 'runCrop', { id, 源文件: path, 原图: `${size.w}x${size.h}`, 比例: params.cropAspect, 框: crop })
        const result = await window.desktop.transformImage({ path, crop })
        if (!result.ok || !result.path) {
          storeFail('canvas', 'runCrop', undefined, { id, path, message: result.message })
          get().updateNode(id, { status: 'error', error: result.message || '裁剪失败' })
          return
        }
        try {
          const imported = await window.desktop.importMediaPaths([result.path], useEditor.getState().project.fps)
          if (imported.assets.length) useEditor.getState().addAssets(imported.assets)
        } catch (error) {
          storeFail('canvas', 'runCrop.import', error, { id, path: result.path })
        }
        const fresh = get().nodes.find((item) => item.id === id) ?? node
        get().updateNode(id, {
          status: 'idle',
          error: undefined,
          // 裁出来的比例和节点框不一样，按新图重新调一次节点比例
          fittedFor: undefined,
          params: { ...(fresh.params ?? {}), cropEdit: false },
          ...withNewVersion(fresh, {
            url: window.desktop.toMediaUrl(result.path),
            path: result.path,
            label: `裁剪 ${params.cropAspect === 'free' ? '原比例' : params.cropAspect} · ${Math.round((params.cropScale ?? 1) * 100)}%`,
            at: Date.now()
          })
        })
        storeAction('canvas', 'runCrop.ok', { id, 产物: result.path })
      } catch (error) {
        storeFail('canvas', 'runCrop', error, { id })
        get().updateNode(id, { status: 'error', error: error instanceof Error ? error.message : '裁剪失败' })
      }
    },
    addStroke: (id, stroke) => {
      if (!stroke.points.length) return
      mark('涂抹')
      set((state) => ({
        nodes: state.nodes.map((node) =>
          node.id === id ? { ...node, strokes: [...(node.strokes ?? []), stroke] } : node
        )
      }))
      persist(get())
    },
    undoStroke: (id) => {
      if (!get().nodes.find((node) => node.id === id)?.strokes?.length) return
      mark('撤销一笔')
      set((state) => ({
        nodes: state.nodes.map((node) =>
          node.id === id ? { ...node, strokes: (node.strokes ?? []).slice(0, -1) } : node
        )
      }))
      persist(get())
    },
    clearStrokes: (id) => {
      if (!get().nodes.find((node) => node.id === id)?.strokes?.length) return
      mark('清空涂抹')
      set((state) => ({ nodes: state.nodes.map((node) => (node.id === id ? { ...node, strokes: [] } : node)) }))
      persist(get())
    },
    runPreprocess: async (id) => {
      const node = get().nodes.find((item) => item.id === id)
      if (!node || node.kind !== 'preprocess') {
        storeNoop('canvas', 'runPreprocess', !node ? '找不到该节点' : '不是预处理节点', { id, kind: node?.kind })
        return
      }
      const upstreamId = node.inputs?.source
      const source = upstreamId ? get().nodes.find((item) => item.id === upstreamId) : undefined
      const path = source?.imagePath
      if (!path) {
        storeNoop('canvas', 'runPreprocess', '上游节点没有源文件', { id, 输入: upstreamId })
        get().updateNode(id, {
          status: 'error',
          error: upstreamId
            ? '「源图」接的节点还没有图，先把那个节点跑出来'
            : '还没接「源图」：把一个图像节点的输出口拖到本节点左边的输入口'
        })
        return
      }
      const params = { ...CANVAS_PARAM_DEFAULTS, ...(node.params ?? {}) }
      get().updateNode(id, { status: 'running', error: undefined })
      storeAction('canvas', 'runPreprocess', { id, 源文件: path, mode: params.edgeMode, 反色: params.edgeInvert })
      try {
        const result = await window.desktop.preprocessImage({
          path,
          mode: params.edgeMode,
          invert: params.edgeInvert,
          low: params.edgeLow,
          high: params.edgeHigh
        })
        if (!result.ok || !result.path) {
          storeFail('canvas', 'runPreprocess', undefined, { id, path, message: result.message })
          get().updateNode(id, { status: 'error', error: result.message || '提取失败' })
          return
        }
        // 产物入素材库，和出图一致：临时目录一清就变死链
        try {
          const fps = useEditor.getState().project.fps
          const imported = await window.desktop.importMediaPaths([result.path], fps)
          if (imported.assets.length) useEditor.getState().addAssets(imported.assets)
        } catch (error) {
          storeFail('canvas', 'runPreprocess.import', error, { id, path: result.path })
        }
        const fresh = get().nodes.find((item) => item.id === id) ?? node
        get().updateNode(id, {
          status: 'idle',
          error: undefined,
          ...withNewVersion(fresh, {
            url: window.desktop.toMediaUrl(result.path),
            path: result.path,
            label: result.message,
            at: Date.now()
          })
        })
        storeAction('canvas', 'runPreprocess.ok', { id, 产物: result.path })
      } catch (error) {
        storeFail('canvas', 'runPreprocess', error, { id })
        get().updateNode(id, { status: 'error', error: error instanceof Error ? error.message : '提取失败' })
      }
    },
    linkNodes: (childId, slot, sourceId, fromId) => {
      const nodes = get().nodes
      const child = nodes.find((item) => item.id === childId)
      if (!child) return '找不到要接线的节点'
      const spec = CANVAS_NODE_SPECS[child.kind]
      // 只有带输入口的节点能接线（图像节点和便签没有输入）
      if (!spec.slots.length) return `${spec.label}节点没有输入口`
      const slotSpec = spec.slots.find((item) => item.id === slot)
      if (!slotSpec) return `${spec.label}节点没有「${CANVAS_SLOT_NAMES[slot]}」这个输入口`
      /**
       * 故事板分镜的「出场角色 / 场景」口：连线就是这一镜的数据，改的是 storyboardStore，
       * 画布上的线由同步镜像回来（见 syncStoryboardNodes）。
       */
      if (child.kind === 'sbShot') return linkStoryShot(child, slotSpec, sourceId, fromId)
      const inputs = { ...(child.inputs ?? {}) }
      if (sourceId === null) {
        if (!inputs[slot]) return null
        delete inputs[slot]
        mark('断开连线')
        get().updateNode(childId, { inputs, error: undefined })
        storeAction('canvas', 'linkNodes.detach', { childId, 槽: slotSpec.label })
        return null
      }
      if (sourceId === childId) return '不能接到自己'
      const source = nodes.find((item) => item.id === sourceId)
      if (!source) return '找不到源节点'
      if (!CANVAS_NODE_SPECS[source.kind].canBeSource) {
        return source.kind === 'video'
          ? '视频节点出的是视频，接不进图像口（成片已经在素材库里，要用的话从素材库拖到时间线）'
          : `${CANVAS_NODE_SPECS[source.kind].label}节点不能当输入`
      }
      if (slotSpec.accepts && !slotSpec.accepts.includes(source.kind)) {
        return `「${slotSpec.label}」口只能接${slotSpec.accepts.map((kind) => CANVAS_NODE_SPECS[kind].label).join(' / ')}节点`
      }
      if (inputs[slot] === sourceId) return null
      /**
       * 成环检测必须**穿过所有输入槽**。
       *
       * 多输入之后上游不再是一条链而是一张图：A 的「控制图」接 B、B 的「输入图」接 A
       * 这种环，沿单条 sourceId 链往上走是发现不了的。所以从候选源节点出发做一次
       * 广度遍历，沿途每个节点的每个槽都要看。seen 同时兜住老数据里可能已有的环，
       * 不然这里自己就会死循环。
       */
      const queue: string[] = [sourceId]
      const seen = new Set<string>([sourceId])
      while (queue.length) {
        const current = queue.shift()
        const cursor = nodes.find((item) => item.id === current)
        if (!cursor) continue
        for (const { sourceId: upstreamId } of linkedSlotsOf(cursor)) {
          if (upstreamId === childId) return '这样会连成环'
          if (seen.has(upstreamId)) continue
          seen.add(upstreamId)
          queue.push(upstreamId)
        }
      }
      inputs[slot] = sourceId
      mark('连线')
      get().updateNode(childId, { inputs, status: 'idle', error: undefined })
      storeAction('canvas', 'linkNodes', {
        childId,
        sourceId,
        槽: slotSpec.label,
        类型: `${source.kind}→${child.kind}`
      })
      return null
    },
    showHistory: (id, index) => {
      const node = get().nodes.find((item) => item.id === id)
      const history = node?.history ?? []
      if (!node || !history.length) {
        storeNoop('canvas', 'showHistory', '这个节点没有生成历史', { id })
        return
      }
      // 上一张/下一张按钮直接传 index±1，这里夹住，省得两端还要各判一次
      const next = Math.max(0, Math.min(history.length - 1, Math.round(index)))
      if (next === (node.historyIndex ?? history.length - 1)) return
      const version = history[next]
      // 视频节点的历史是一版版成片：换的是 videoUrl / videoPath（它不往下游出图）
      if (node.kind === 'video') {
        get().updateNode(id, { historyIndex: next, videoUrl: version.url, videoPath: version.path })
        storeAction('canvas', 'showHistory', { id, 第几版: next + 1, 共: history.length })
        return
      }
      // imagePath 要一起换：派生放大/蒙版节点时拿的就是「当前这一版」
      get().updateNode(id, { historyIndex: next, imageUrl: version.url, imagePath: version.path })
      storeAction('canvas', 'showHistory', { id, 第几版: next + 1, 共: history.length })
    },
    fitToImage: (id, naturalWidth, naturalHeight) => {
      const node = get().nodes.find((item) => item.id === id)
      if (!node || naturalWidth <= 0 || naturalHeight <= 0) return
      // 这张图已经调过了（或用户之后手动改过大小）就别再动
      if (node.fittedFor && node.fittedFor === node.imageUrl) return
      const ratio = naturalWidth / naturalHeight
      // 长边沿用节点现在的长边：之前手动放大过的节点不会被缩回默认尺寸
      const long = Math.max(160, Math.min(960, Math.max(node.w, node.h)))
      let w = ratio >= 1 ? long : long * ratio
      let h = ratio >= 1 ? long / ratio : long
      // 节点有最小尺寸（140×90）。等比放大到满足下限，而不是直接夹住 —— 夹住会把比例改坏
      const up = Math.max(1, 140 / w, 90 / h)
      w = Math.round(w * up)
      h = Math.round(h * up)
      /**
       * 再封一道上限。
       *
       * 极端比例（比如 100×900 的长条）为了保住比例会被上面那步撑到 1260px 高，
       * 一个节点就占满画布。这种情况下宁可让比例差一点 —— 图片本身是
       * `object-fit: contain`，顶多留两条窄边，比节点巨大好得多。
       * 正常出图不会是这种比例，这条只兜住乱七八糟的导入图。
       */
      w = Math.min(960, w)
      h = Math.min(960, h)
      if (w === node.w && h === node.h && node.fittedFor === node.imageUrl) return
      set((state) => ({
        nodes: state.nodes.map((item) => (item.id === id ? { ...item, w, h, fittedFor: item.imageUrl } : item))
      }))
      persist(get())
      storeAction('canvas', 'fitToImage', { id, 图片: `${naturalWidth}x${naturalHeight}`, 节点: `${w}x${h}` })
    },
    setSourceSize: (id, width, height) => {
      const node = get().nodes.find((item) => item.id === id)
      if (!node || (node.sourceWidth === width && node.sourceHeight === height)) return
      set((state) => ({
        nodes: state.nodes.map((item) =>
          item.id === id ? { ...item, sourceWidth: width, sourceHeight: height } : item
        )
      }))
      persist(get())
    },
    updateNode: (id, patch) => {
      set((state) => ({ nodes: state.nodes.map((node) => (node.id === id ? { ...node, ...patch } : node)) }))
      persist(get())
    },
    /**
     * 右栏参数面板的唯一写入点：prompt 写到 node.text（历史字段），其余进 node.params。
     * 节点内联控件与右栏都走这里，保证两边永远同源。
     */
    patchParams: (id, patch) => {
      // 拖滑块 / 连续打字每次都调：同一节点同一组参数在窗口内合成一步
      mark('修改节点参数', { coalesceKey: `params:${id}:${Object.keys(patch).sort().join(',')}`, coalesceMs: 1200 })
      set((state) => ({
        nodes: state.nodes.map((node) => {
          if (node.id !== id) return node
          const { prompt, ...rest } = patch
          return {
            ...node,
            ...(typeof prompt === 'string' ? { text: prompt } : {}),
            params: { ...(node.params ?? {}), ...rest }
          }
        })
      }))
      persist(get())
    },
    selectedIds: [],
    toggleSelect: (id, additive) =>
      set((state) => {
        const has = state.selectedIds.includes(id)
        const next = additive
          ? has
            ? state.selectedIds.filter((item) => item !== id)
            : [...state.selectedIds, id]
          : [id]
        return { selectedIds: next, selectedId: next[next.length - 1] ?? null }
      }),
    selectInRect: (rect, additive) =>
      set((state) => {
        const hit = state.nodes
          .filter(
            (node) =>
              node.x < rect.x + rect.w && node.x + node.w > rect.x && node.y < rect.y + rect.h && node.y + node.h > rect.y
          )
          .map((node) => node.id)
        const next = additive ? [...new Set([...state.selectedIds, ...hit])] : hit
        return { selectedIds: next, selectedId: next[next.length - 1] ?? null }
      }),
    clearSelection: () => set({ selectedIds: [], selectedId: null }),
    duplicateNode: (id) => {
      const source = get().nodes.find((node) => node.id === id)
      if (!source) return null
      // 故事板节点是故事板数据的镜像：复制一个节点不等于多一镜，要加分镜去剧本节点上点「新增分镜」
      if (isStoryKind(source.kind)) {
        storeNoop('canvas', 'duplicateNode', '故事板节点不能复制', { id, kind: source.kind })
        return null
      }
      const copy: CanvasNode = {
        ...source,
        id: uid('n'),
        x: source.x + 24,
        y: source.y + 24,
        params: source.params ? { ...source.params } : undefined,
        status: 'idle',
        error: undefined,
        // 视频节点的副本不跟着原来那条任务走（不然两个节点抢同一条任务的结果）
        videoJobKey: undefined
      }
      // 多选「复制」是同步连调：合成一步
      mark('复制节点', { coalesceKey: 'duplicate', coalesceMs: 150 })
      set((state) => ({ nodes: [...state.nodes, copy], selectedId: copy.id, selectedIds: [copy.id] }))
      persist(get())
      return copy.id
    },
    moveNode: (id, x, y) => {
      // 拖动每帧都调：同一次拖动（鼠标按着）算一步
      mark('移动节点', { coalesceKey: `move:${id}` })
      set((state) => ({ nodes: state.nodes.map((node) => (node.id === id ? { ...node, x, y } : node)) }))
      persist(get())
    },
    resizeNode: (id, w, h) => {
      mark('调整节点大小', { coalesceKey: `resize:${id}` })
      set((state) => ({
        nodes: state.nodes.map((node) =>
          node.id === id ? { ...node, w: Math.max(140, w), h: Math.max(90, h) } : node
        )
      }))
      persist(get())
    },
    removeNode: (id) => {
      /**
       * 删节点要**把下游每个槽上的连接都清掉**，不是只清一个。
       *
       * 原来只是把节点从数组里删掉，下游节点的输入还指着一个不存在的 id ——
       * 画布上连线消失了（找不到源节点就不画），但节点看起来一切正常，
       * 非要等到点生成才蹦出「上游图像没有源文件」。现在删的时候就把它们标成
       * 「缺输入」，状态在画布上直接可见。溯源用的 sourceId 一并清，
       * 否则会留下一条画不出来的断头线。
       */
      const target = get().nodes.find((node) => node.id === id)
      /**
       * 故事板节点删的是故事板里的东西：删分镜 = 少一镜（连图一起删），删角色 / 场景 = 资产没了；
       * 删剧本节点 = 删掉整个故事板（界面上先确认过）。数据删完同步会把节点也去掉，这里再顺手删一遍。
       */
      if (target && isStoryKind(target.kind)) {
        if (target.kind === 'sbScript') {
          get().removeStoryboard()
          return
        }
        const story = useStoryboard.getState()
        if (target.refId) {
          if (target.kind === 'sbShot') story.removeShot(target.refId)
          else if (target.kind === 'sbCharacter') story.removeCharacter(target.refId)
          else if (target.kind === 'sbScene') story.removeScene(target.refId)
        }
      }
      const orphans = get().nodes.filter(
        (node) => node.id !== id && linkedSlotsOf(node).some((link) => link.sourceId === id)
      )
      /**
       * 故事板节点删的是故事板里的数据（上面已经删了），画布这边撤销不回来，所以不记。
       * 多选删除是同步连调：合成一步，撤销一次全回来。
       */
      if (target && !isStoryKind(target.kind)) mark('删除节点', { coalesceKey: 'remove', coalesceMs: 150 })
      set((state) => ({
        nodes: state.nodes
          .filter((node) => node.id !== id)
          .map((node) => {
            const inputs = { ...(node.inputs ?? {}) }
            let touched = false
            for (const key of Object.keys(inputs) as CanvasSlotId[]) {
              if (inputs[key] === id) {
                delete inputs[key]
                touched = true
              }
            }
            let multi = node.multi
            if (multi && Object.values(multi).some((list) => list?.includes(id))) {
              multi = Object.fromEntries(
                Object.entries(multi).map(([key, list]) => [key, (list ?? []).filter((item) => item !== id)])
              ) as CanvasNode['multi']
              touched = true
            }
            if (!touched && node.sourceId !== id) return node
            return { ...node, inputs, multi, sourceId: node.sourceId === id ? undefined : node.sourceId }
          })
      }))
      if (orphans.length) {
        storeAction('canvas', 'removeNode.orphans', {
          删除的节点: id,
          被断开的下游: orphans.map((node) => `${node.kind}:${node.id}`)
        })
      }
      persist(get())
    },
    cancelGenerate: (id) => {
      const requestId = get().nodes.find((item) => item.id === id)?.requestId
      if (!requestId) {
        storeNoop('canvas', 'cancelGenerate', '这个节点没有在跑的请求', { id })
        return
      }
      storeAction('canvas', 'cancelGenerate', { id, requestId })
      void window.desktop.cancelGenerateImage(requestId)
    },
    /**
     * 出图。三种语义，按节点类型走：
     * - **空的图像节点 + 提示词** → 文生图
     * - **有图的图像节点 + 提示词** → 以本图为输入重绘（编辑模型走参考图通道，
     *   其它模型走经典 img2img；具体选哪条由主进程按模型家族决定）
     * - **蒙版节点 + 提示词 + 涂抹** → 只重绘涂过的区域
     *
     * 放大节点不走这里（它不需要提示词），走 runUpscale。
     * 任何失败都写进 node.error，让界面上看得见原因。
     */
    generate: async (id) => {
      const node = get().nodes.find((item) => item.id === id)
      if (!node) {
        storeNoop('canvas', 'generate', '找不到该节点', { id })
        return
      }
      // 已经在跑：右键菜单 / 「生成选中」不看按钮禁没禁用，再点一次就是两次出图排队
      if (node.status === 'running') {
        storeNoop('canvas', 'generate', '这个节点已经在生成了', { id })
        return
      }
      // 先判类型再判提示词：放大节点/便签本来就没有提示词，
      // 反过来的话它们只会收到「先写提示词」这种答非所问的报错
      if (node.kind === 'note') {
        storeNoop('canvas', 'generate', '便签节点不能生成', { id })
        get().updateNode(id, { status: 'error', error: '便签只是注释，新建一个图像节点再写提示词' })
        return
      }
      if (node.kind === 'upscale') {
        storeNoop('canvas', 'generate', '放大节点不走出图', { id })
        get().updateNode(id, { status: 'error', error: '放大节点不用提示词，在卡片里选倍率后点「放大」' })
        return
      }
      if (node.kind === 'preprocess') {
        storeNoop('canvas', 'generate', '预处理节点不走出图', { id })
        get().updateNode(id, { status: 'error', error: '预处理节点不用提示词，在卡片里选方式后点「提取」' })
        return
      }
      // 视频节点和故事板节点各有自己的执行入口（runVideo / 故事板出图），不走这里的出图
      if (!CANVAS_NODE_SPECS[node.kind].generates) {
        storeNoop('canvas', 'generate', '这种节点不走画布出图', { id, kind: node.kind })
        return
      }
      const prompt = node.text?.trim() ?? ''
      if (!prompt) {
        // 空提示词不再静默返回：写进 error，界面上能看到原因
        storeNoop('canvas', 'generate', '提示词为空', { id, kind: node.kind })
        get().updateNode(id, { status: 'error', error: '先写提示词再生成' })
        return
      }
      /**
       * 逐槽取上游的图。三个槽落到引擎的三条**互不干扰**的通道上：
       * source→`-i`、control→`--control-image`、style→`--ip-adapter-image`。
       * 所以「在这张图上、按那张线稿的构图、照第三张的风格重绘」是能同时表达的。
       */
      const pathOfSlot = (slot: CanvasSlotId): string | undefined => {
        const upstreamId = node.inputs?.[slot]
        if (!upstreamId) return undefined
        return get().nodes.find((item) => item.id === upstreamId)?.imagePath
      }
      /**
       * 要不要拿**自己**的图当输入图。
       *
       * - 蒙版：自己的底图（局部重绘就是在它上面改）
       * - 图像节点：自己的图，看「以本图为输入重绘」开关。用户没表态时按图的来路定 ——
       *   导入的默认在它上面改，自己生成的默认重新摇一张（不然连点两次就越改越远）
       */
      const useSelfAsInput =
        node.kind === 'mask' ||
        (node.kind === 'image' &&
          Boolean(node.imagePath) &&
          (node.params?.useSelfAsInput ?? node.imageOrigin === 'imported'))
      /**
       * LoRA 节点即使接了输入图，默认也**不用**它 —— LoRA 主要是拿来出新图的，
       * 要在上游图上改得显式勾「用上游图」。这条是 useUpstream 存在的全部理由。
       */
      const skipSourceSlot = node.kind === 'lora' && !node.params?.useUpstream
      const inputPath = useSelfAsInput ? node.imagePath : skipSourceSlot ? undefined : pathOfSlot('source')
      const referenceImage = pathOfSlot('style')
      const controlImage = pathOfSlot('control')

      /**
       * 缺输入就在这里拦住，并且**点名是哪个槽**。
       *
       * 必填槽一定检查；可选槽只有「接了线而且这次真要喂进去」才检查 ——
       * LoRA 接了上游但没勾「用上游图」是合法的，不该拦。
       */
      const slotsToCheck = CANVAS_NODE_SPECS[node.kind].slots.filter((slot) => {
        if (slot.required) return true
        if (!node.inputs?.[slot.id]) return false
        if (slot.id === 'source' && (skipSourceSlot || useSelfAsInput)) return false
        return true
      })
      for (const slot of slotsToCheck) {
        const upstreamId = node.inputs?.[slot.id]
        if (!upstreamId) {
          storeNoop('canvas', 'generate', '必填输入槽没接线', { id, kind: node.kind, 槽: slot.label })
          get().updateNode(id, {
            status: 'error',
            error: `还没接「${slot.label}」：把一个图像节点的输出口拖到本节点左边的「${slot.label}」口`
          })
          return
        }
        if (!pathOfSlot(slot.id)) {
          storeNoop('canvas', 'generate', '上游节点没有源文件', { id, kind: node.kind, 槽: slot.label })
          get().updateNode(id, {
            status: 'error',
            error: `「${slot.label}」接的节点还没有图（或图被删了），先把那个节点跑出来`
          })
          return
        }
      }
      if (node.kind === 'lora' && !node.params?.loraModel?.trim()) {
        storeNoop('canvas', 'generate', 'LoRA 节点没选文件', { id })
        get().updateNode(id, { status: 'error', error: '先在卡片里选一个 LoRA 文件' })
        return
      }
      if (node.kind === 'mask') {
        if (!inputPath) {
          get().updateNode(id, { status: 'error', error: '蒙版节点没有底图，重新从图像节点派生一个' })
          return
        }
        if (!node.strokes?.length) {
          get().updateNode(id, { status: 'error', error: '先在图上涂出要重绘的区域（白色区域会被重画）' })
          return
        }
      }
      const params = { ...CANVAS_PARAM_DEFAULTS, ...(node.params ?? {}) }
      const config = get().config
      const size = /^(\d+)\s*x\s*(\d+)$/i.exec(params.size ?? '')
      const requestId = uid('gen')
      /**
       * 在第一个 await（查默认模型、导出蒙版）之前就标成「在跑」：按钮马上禁用，上面那道检查也拦得住 ——
       * 以前到真正提交前才标，连点两下在这几毫秒里就排进去两次出图。后面出错的分支都会把它改成 error。
       */
      get().updateNode(id, { status: 'running', error: undefined, requestId })
      /**
       * 透明背景：蒙版（局部重绘）不收 —— 只重画涂抹的那块，透明了就是在原图上抠个洞。
       * 选了具体模型、而它出不了透明的，在这里就不下发（面板上那个勾是灰的，这里是兜底：
       * 勾上之后又换了模型）；留空（引擎默认）时照发，主进程知道默认是哪个，出不了会说清楚。
       */
      const pickedModel = params.modelId?.trim() || config.modelId.trim()
      /**
       * 留空 = 引擎默认：查一下默认模型是谁（面板也是按它把勾灰掉的）。不查的话「勾上之后把主模型改回引擎默认」
       * 这种情况，面板上看着没勾，这里却照样下发，主进程拒掉 —— 用户只看到一句莫名其妙的「出不了透明背景」。
       */
      const effectiveModel =
        pickedModel ||
        (params.transparent === true
          ? ((await window.desktop.getApiSettings().catch(() => null))?.providers.sd?.fields?.defaultImageModel?.trim() ?? '')
          : '')
      const wantsTransparent =
        params.transparent === true && node.kind !== 'mask' && (!effectiveModel || sdModelSupportsAlpha(effectiveModel))

      /**
       * 蒙版节点：把涂抹的笔画栅格化成灰度 PNG 落盘。
       *
       * 极性是**白 = 重绘、黑 = 保留**（实测确认过），所以底色填黑、笔画画白。
       * 笔刷用径向渐变做软边：硬边会在成品上留下可见的接缝。
       * 尺寸严格按源图真实分辨率，否则蒙版和底图对不上，重绘区域会整体偏移。
       */
      let maskPath: string | undefined
      if (node.kind === 'mask') {
        const mw = Math.max(1, Math.round(node.sourceWidth || 1024))
        const mh = Math.max(1, Math.round(node.sourceHeight || 1024))
        const canvas = document.createElement('canvas')
        canvas.width = mw
        canvas.height = mh
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          get().updateNode(id, { status: 'error', error: '拿不到 2D 画布，没法导出蒙版' })
          return
        }
        ctx.fillStyle = '#000'
        ctx.fillRect(0, 0, mw, mh)
        const short = Math.min(mw, mh)
        for (const stroke of node.strokes ?? []) {
          const radius = Math.max(1, stroke.radius * short)
          // 擦除就是把白色擦掉露出黑底，所以用 destination-out 而不是画黑色
          ctx.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over'
          for (const point of stroke.points) {
            const cx = point.x * mw
            const cy = point.y * mh
            const grad = ctx.createRadialGradient(cx, cy, radius * 0.55, cx, cy, radius)
            grad.addColorStop(0, 'rgba(255,255,255,1)')
            grad.addColorStop(1, 'rgba(255,255,255,0)')
            ctx.fillStyle = grad
            ctx.beginPath()
            ctx.arc(cx, cy, radius, 0, Math.PI * 2)
            ctx.fill()
          }
        }
        ctx.globalCompositeOperation = 'source-over'
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
        if (!blob) {
          get().updateNode(id, { status: 'error', error: '蒙版导出失败' })
          return
        }
        // 抛错也要落成 error：节点在上面已经标成「在跑」了，不接住就一直卡在「生成中…」
        const written = await blob
          .arrayBuffer()
          .then((buffer) => window.desktop.writeMaskPng(new Uint8Array(buffer)))
          .catch((error: unknown) => ({ ok: false as const, path: undefined, message: error instanceof Error ? error.message : String(error) }))
        if (!written.ok || !written.path) {
          storeFail('canvas', 'generate.mask', undefined, { id, message: written.message })
          get().updateNode(id, { status: 'error', error: written.message || '蒙版保存失败' })
          return
        }
        maskPath = written.path
        storeAction('canvas', 'generate.mask', { id, 蒙版: maskPath, 笔画数: node.strokes?.length, 尺寸: `${mw}x${mh}` })
      }

      /** 云端通道：底部配置行选的 `provider/model`；没选就别发 */
      const cloud = config.engine === 'cloud' ? parseChoiceKey(config.cloudKey ?? '') : null
      if (cloud && !cloud.modelId) {
        storeNoop('canvas', 'generate', '云端通道没选模型', { id })
        get().updateNode(id, { status: 'error', error: '引擎选的是云端 API：先在底部配置行选一个云端模型' })
        return
      }
      /**
       * 云端不认的东西直接拦下，不悄悄丢掉再出一张普通图（2026-12-03 排查：LoRA / 构图控制 / 蒙版 / 透明背景
       * 在云端通道原来都是静默不生效，节点照样显示出图成功）。风格参考在云端是当多图参考发，算能用，不拦。
       */
      if (cloud) {
        const unsupported =
          node.kind === 'lora'
            ? 'LoRA'
            : node.kind === 'control'
              ? '构图控制（ControlNet）'
              : node.kind === 'mask'
                ? '蒙版局部重绘'
                : params.transparent
                  ? '透明背景'
                  : ''
        if (unsupported) {
          storeNoop('canvas', 'generate', '云端通道不支持这个节点', { id, kind: node.kind, 不支持: unsupported })
          get().updateNode(id, {
            status: 'error',
            error: `云端出图不支持${unsupported}：把底部的引擎切回「本地 CLI」再生成${params.transparent ? '（或者取消勾选透明背景）' : ''}`
          })
          return
        }
      }
      // 控制图是哪种（上游线稿节点的提取方式）：主进程按它挑对应的 ControlNet
      const controlUpstream = node.inputs?.control ? get().nodes.find((item) => item.id === node.inputs?.control) : undefined
      const controlType =
        controlImage && controlUpstream?.kind === 'preprocess' ? controlTypeOfPreprocess(controlUpstream.params?.edgeMode ?? 'canny') : undefined

      // 开跑时把上一次的预览帧清掉，否则会先闪一下上回那张
      get().updateNode(id, {
        status: 'running',
        error: undefined,
        requestId,
        progress: 0,
        previewUrl: undefined,
        progressLabel: undefined
      })
      storeAction('canvas', 'generate', {
        id,
        requestId,
        节点类型: node.kind,
        提示词长度: prompt.length,
        负向长度: params.negative?.length ?? 0,
        尺寸: params.size,
        steps: params.steps,
        seed: params.seed,
        模型: params.modelId || '(引擎默认)',
        有输入图: Boolean(inputPath),
        有风格参考图: Boolean(referenceImage),
        有构图控制图: Boolean(controlImage),
        lora: node.kind === 'lora' ? `${params.loraModel}@${params.loraWeight}` : '-',
        图的来路: node.imageOrigin ?? '(空节点)',
        透明背景: wantsTransparent || undefined
      })
      try {
        // 参数**全量**下发。以前只传 prompt，面板上填的模型/尺寸/步数/种子/负向词全被丢掉，
        // 用户改了没反应，只会觉得「参数是假的」
        const result = await window.desktop.generateImage({
          requestId,
          prompt,
          negative: params.negative?.trim() || undefined,
          width: size ? Number(size[1]) : undefined,
          height: size ? Number(size[2]) : undefined,
          // steps 留空（0 或负）= 用家族官方推荐步数，和 cfg 一样交给主进程决定
          steps: params.steps != null && params.steps > 0 ? params.steps : undefined,
          seed: params.seed != null && params.seed >= 0 ? params.seed : undefined,
          // cfg 留空（0 或负）= 用家族官方推荐值，主进程那边会按模型家族套
          cfgScale: params.cfg != null && params.cfg > 0 ? params.cfg : undefined,
          engine: config.engine,
          // 节点上的 modelId 是老数据留下的，有就当覆盖用；正常走画布级配置
          modelId: params.modelId?.trim() || config.modelId.trim() || undefined,
          components: Object.keys(config.components).length ? config.components : undefined,
          // 两个都给同一张图，主进程按模型家族挑一条用；有蒙版时强制走 -i + --mask
          refImage: inputPath || params.refImage?.trim() || undefined,
          initImage: inputPath || params.refImage?.trim() || undefined,
          maskImage: maskPath,
          strength: params.strength,
          // 风格节点：IP-Adapter 参考图（和上面的 refImage 是两条不同的通道，别混）
          referenceImage,
          // 强度跟着**通道有没有图**走，不跟节点类型走：以后别的节点加了风格槽自动就对
          ipAdapterStrength: referenceImage ? params.ipStrength : undefined,
          // LoRA 节点：主进程会把它写成提示词里的 <lora:名:权重> 并下发 --lora-model-dir
          loraModel: node.kind === 'lora' ? params.loraModel?.trim() || undefined : undefined,
          loraWeight: node.kind === 'lora' ? params.loraWeight : undefined,
          // 控制节点：ControlNet 的控制图（又一条独立通道，和 refImage/referenceImage 都不同）
          controlImage,
          controlStrength: controlImage ? params.controlStrength : undefined,
          controlType,
          // 一次出几张：出来的每张都会进这个节点的历史轮播
          batchCount: Math.max(1, Math.min(8, Math.round(params.batch ?? 1))),
          sampler: params.sampler?.trim() || undefined,
          scheduler: params.scheduler?.trim() || undefined,
          // 高清修复：只在勾上时下发，关着的时候一个相关参数都不传
          hires: params.hires || undefined,
          hiresScale: params.hires ? params.hiresScale : undefined,
          hiresSteps: params.hires ? params.hiresSteps : undefined,
          hiresDenoise: params.hires ? params.hiresDenoise : undefined,
          hiresUpscaler: params.hires ? params.hiresUpscaler : undefined,
          transparent: cloud ? undefined : wantsTransparent || undefined,
          /**
           * 云端：厂商 + 模型来自底部配置行的云端下拉；这个节点的输入图、风格参考图都当参考图发
           * （顺序 = 提示词里的「图1、图2」）。主模型 / 配套模型 / LoRA / 蒙版这些本地专属字段主进程不看。
           */
          ...(cloud
            ? {
              providerId: cloud.providerId,
              modelId: cloud.modelId,
              referenceImages: [inputPath, referenceImage, params.refImage?.trim()].filter((item): item is string =>
                Boolean(item)
              )
            }
            : {})
        })
        if (!result.ok || !result.path) {
          storeFail('canvas', 'generate', undefined, {
            id,
            message: result.message,
            hint: result.hint,
            used: result.used
          })
          get().updateNode(id, {
            status: 'error',
            // 诊断建议比引擎原话有用得多，优先显示
            error: result.hint ? `${result.message}｜${result.hint}` : result.message,
            requestId: undefined,
            progress: undefined,
            previewUrl: undefined,
            progressLabel: undefined
          })
          persist(get())
          return
        }
        /**
         * 出图后**入素材库**。
         *
         * 以前只在画布上建个节点，图留在系统临时目录：不进工程、拖不到时间线、
         * 清一次临时目录 localStorage 里存的 url 就全变死链。
         * 现在和音乐/TTS/封面那几个弹窗一致，走 importMediaPaths → addAssets。
         */
        /**
         * batch>1 时一次会回来好几张。**全部**入素材库、**全部**进历史轮播 ——
         * 只收第一张的话另外几张就成了临时目录里的孤儿文件，
         * 用户设了「一次 4 张」却只看到 1 张，会以为参数是假的。
         */
        const outPaths = result.paths?.length ? result.paths : [result.path]
        const stamp = Date.now()
        const versions: CanvasImageVersion[] = outPaths.map((file, index) => ({
          url: window.desktop.toMediaUrl(file),
          path: file,
          label: outPaths.length > 1 ? `${prompt.slice(0, 32)}（${index + 1}/${outPaths.length}）` : prompt.slice(0, 40),
          // 时间戳错开 1ms，轮播的 key 才不会撞
          at: stamp + index
        }))
        let assetName = ''
        try {
          const fps = useEditor.getState().project.fps
          const imported = await window.desktop.importMediaPaths(outPaths, fps)
          if (imported.assets.length) {
            useEditor.getState().addAssets(imported.assets)
            assetName = imported.assets.length > 1 ? `${imported.assets[0].name} 等 ${imported.assets.length} 张` : imported.assets[0].name
            storeAction('canvas', 'generate.imported', { id, 素材: assetName, 张数: imported.assets.length })
          } else {
            // 入库失败不影响画布上看图，但要让用户知道它没进素材库
            storeFail('canvas', 'generate.import', undefined, { id, errors: imported.errors })
          }
        } catch (error) {
          storeFail('canvas', 'generate.import', error, { id, paths: outPaths })
        }
        /**
         * 出图结果落在哪里 —— 按节点类型分,而且**图像节点绝不另开节点**。
         *
         * - 图像节点：结果写回它自己。图像节点本来就是「这一格图」,
         *   再冒一个预览节点出来只是把同一张图摆两遍,画布很快就堆满。
         *   想要多个版本就多建几个图像节点,或者直接复制节点。
         * - 蒙版节点：结果只能另建图像节点。蒙版节点是**涂抹用的编辑面**,
         *   盖掉它的底图就没法再改选区、换个提示词重绘一次了。
         */
        if (node.kind === 'mask') {
          const imageNode: CanvasNode = {
            id: uid('n'),
            kind: 'image',
            x: node.x + node.w + 48,
            y: node.y,
            w: node.w,
            h: node.h,
            // 一批出了好几张时，产物节点显示最后一张、历史里全都在
            imageUrl: versions[versions.length - 1].url,
            // 关键：带上源文件路径,后续放大 / 再次重绘才有依据
            imagePath: versions[versions.length - 1].path,
            // 是生成出来的，所以它再点「生成」默认也是重新摇一张
            imageOrigin: 'generated',
            // 产物节点自己也开一份历史：在它上面继续摇，几版都留得住
            history: versions,
            historyIndex: versions.length - 1,
            sourceId: node.id,
            text: '',
            status: 'idle'
          }
          set((state) => ({
            nodes: [
              ...state.nodes.map((item) =>
                item.id === id
                  ? {
                    ...item,
                    status: 'idle' as const,
                    requestId: undefined,
                    progress: undefined,
                    previewUrl: undefined,
                    progressLabel: undefined
                  }
                  : item
              ),
              imageNode
            ],
            selectedId: imageNode.id,
            selectedIds: [imageNode.id]
          }))
        } else {
          // 取最新的 node：出图这段是 await 出来的，中途历史可能已经被别处改过
          const fresh = get().nodes.find((item) => item.id === id) ?? node
          get().updateNode(id, {
            status: 'idle',
            error: undefined,
            requestId: undefined,
            progress: undefined,
            previewUrl: undefined,
            // 标成「自己生成的」：再点一次生成默认是重新摇一张，不是拿这张当底子
            imageOrigin: 'generated',
            ...withVersions(fresh, versions)
          })
        }
        // 要了透明却几乎满底（模型这次没听提示词）：主进程的提示跟着状态栏说出来，别让人以为成功了
        const alphaNote = wantsTransparent && result.hint ? `｜${result.hint}` : ''
        if (assetName) useEditor.getState().setStatus(`已生成并加入素材库：${assetName}${alphaNote}`)
      } catch (error) {
        storeFail('canvas', 'generate', error, { id })
        get().updateNode(id, {
          status: 'error',
          error: error instanceof Error ? error.message : '生成失败',
          requestId: undefined,
          progress: undefined,
          previewUrl: undefined,
          progressLabel: undefined
        })
      }
      persist(get())
    },
    setProgress: (id, progress, previewUrl, label) => {
      // 进度和预览都是高频事件，不写 localStorage（persist 会 JSON.stringify 整个画布）
      set((state) => ({
        nodes: state.nodes.map((node) =>
          node.id === id
            ? {
              ...node,
              progress,
              // 预览帧来了就换，没来就保留上一帧（别让画面闪回进度条）
              previewUrl: previewUrl ?? node.previewUrl,
              progressLabel: label ?? node.progressLabel
            }
            : node
        )
      }))
    },
    clear: () => {
      const hadStory = get().nodes.some((node) => node.kind === 'sbScript')
      storeAction('canvas', 'clear', { 被清空的节点数: get().nodes.length, 连故事板一起: hadStory })
      // 故事板也在画布上：清空画布 = 连故事板一起删（界面上先确认过），否则同步会把它的节点又补回来
      if (hadStory) resetStoryData()
      // 普通节点能撤销回来（故事板节点以故事板数据为准，撤销时不恢复）
      if (get().nodes.length) mark('清空画布')
      set({ nodes: [], selectedId: null, selectedIds: [] })
      persist(get())
    },

    // ──────────────── 视频节点 ────────────────
    addVideoNode: (x, y, from) => {
      const id = uid('n')
      const node: CanvasNode = {
        id,
        kind: 'video',
        x,
        y,
        w: 360,
        h: 240,
        text: from?.prompt ?? '',
        status: 'idle',
        params: { video: { cloudKey: get().config.videoKey ?? '', mode: 'auto', durationSec: from?.durationSec } },
        inputs: from?.sourceId ? { [from.slot ?? 'first']: from.sourceId } : undefined
      }
      mark('新建视频节点')
      set((state) => ({ nodes: [...state.nodes, node], selectedId: id, selectedIds: [id] }))
      persist(get())
      storeAction('canvas', 'addVideoNode', { id, 上游: from?.sourceId, 口: from?.slot ?? (from ? 'first' : undefined) })
      return id
    },
    videoInputs: (id) => {
      const nodes = get().nodes
      const node = nodes.find((item) => item.id === id)
      const pathOf = (slot: CanvasSlotId): string | undefined => {
        const upstreamId = node?.inputs?.[slot]
        return upstreamId ? nodes.find((item) => item.id === upstreamId)?.imagePath : undefined
      }
      return {
        first: pathOf('first'),
        last: pathOf('last'),
        refs: VIDEO_REF_SLOTS.map(pathOf).filter((path): path is string => Boolean(path))
      }
    },
    runVideo: (id) => {
      const node = get().nodes.find((item) => item.id === id)
      if (!node || node.kind !== 'video') {
        storeNoop('canvas', 'runVideo', !node ? '找不到该节点' : '不是视频节点', { id })
        return
      }
      const job = node.videoJobKey ? useVideoGen.getState().jobs.find((item) => item.jobKey === node.videoJobKey) : undefined
      if (job?.status === 'running') {
        storeNoop('canvas', 'runVideo', '这个节点的视频还在生成', { id })
        return
      }
      const project = useEditor.getState().project
      const plan = planVideo({
        params: node.params?.video,
        prompt: node.text ?? '',
        inputs: get().videoInputs(id),
        fallbackKey: get().config.videoKey ?? '',
        projectWidth: project.width,
        projectHeight: project.height
      })
      if (!plan.request) {
        storeNoop('canvas', 'runVideo', plan.problem, { id })
        get().updateNode(id, { status: 'error', error: plan.problem })
        return
      }
      // 记住这次用的模型：下一个视频节点默认就用它
      if (plan.cloudKey && plan.cloudKey !== get().config.videoKey) get().setConfig({ videoKey: plan.cloudKey })
      const { jobKey } = useVideoGen.getState().submit(plan.request, { origin: 'canvas', nodeId: id })
      get().updateNode(id, { status: 'running', error: undefined, videoJobKey: jobKey })
    },
    cancelVideo: (id) => {
      const jobKey = get().nodes.find((item) => item.id === id)?.videoJobKey
      if (!jobKey) {
        storeNoop('canvas', 'cancelVideo', '这个节点没有在跑的任务', { id })
        return
      }
      void useVideoGen.getState().cancel(jobKey)
    },
    resumeVideo: (id) => {
      const jobKey = get().nodes.find((item) => item.id === id)?.videoJobKey
      if (!jobKey) {
        storeNoop('canvas', 'resumeVideo', '这个节点没有可以接着取的任务', { id })
        return
      }
      get().updateNode(id, { status: 'running', error: undefined })
      void useVideoGen.getState().resume(jobKey)
    },

    // ──────────────── 故事板 ────────────────
    addStoryboard: (x, y) => {
      const existing = get().nodes.find((node) => node.kind === 'sbScript')
      if (existing) {
        get().select(existing.id)
        get().revealNodes(get().nodes.filter((node) => isStoryKind(node.kind)).map((node) => node.id))
        return existing.id
      }
      const id = uid('n')
      const node: CanvasNode = { id, kind: 'sbScript', x, y, w: STORY_SIZES.scriptW, h: STORY_SIZES.scriptH, text: '', status: 'idle' }
      set((state) => ({ nodes: [...state.nodes, node], selectedId: id, selectedIds: [id] }))
      syncStoryboardNodes()
      persist(get())
      storeAction('canvas', 'addStoryboard', { id, 分镜: useStoryboard.getState().shots.length })
      get().revealNodes(get().nodes.filter((item) => isStoryKind(item.kind)).map((item) => item.id))
      return id
    },
    syncStoryboard: () => syncStoryboardNodes(),
    relayoutStoryboard: () => {
      const script = get().nodes.find((node) => node.kind === 'sbScript')
      if (!script) return
      const story = useStoryboard.getState()
      const place = new Map<string, { x: number; y: number }>()
      story.characters.forEach((item, index) => place.set(`sbCharacter:${item.id}`, storyCell(script, 'sbCharacter', index)))
      story.scenes.forEach((item, index) => place.set(`sbScene:${item.id}`, storyCell(script, 'sbScene', index)))
      story.shots.forEach((item, index) => place.set(`sbShot:${item.id}`, storyCell(script, 'sbShot', index)))
      set((state) => ({
        nodes: state.nodes.map((node) => {
          const at = isStoryEntity(node) && node.refId ? place.get(`${node.kind}:${node.refId}`) : undefined
          return at ? { ...node, x: at.x, y: at.y } : node
        })
      }))
      persist(get())
      storeAction('canvas', 'relayoutStoryboard', { 节点: place.size })
    },
    removeStoryboard: () => {
      storeAction('canvas', 'removeStoryboard', { 分镜: useStoryboard.getState().shots.length })
      resetStoryData()
      set((state) => {
        const nodes = state.nodes.filter((node) => !isStoryKind(node.kind))
        const alive = new Set(nodes.map((node) => node.id))
        return {
          nodes,
          selectedId: state.selectedId && alive.has(state.selectedId) ? state.selectedId : null,
          selectedIds: state.selectedIds.filter((item) => alive.has(item))
        }
      })
      persist(get())
    },
    generateMany: (ids) => {
      const story = useStoryboard.getState()
      for (const id of ids) {
        const node = get().nodes.find((item) => item.id === id)
        if (!node) continue
        if (CANVAS_GEN_KINDS.includes(node.kind)) void get().generate(id)
        else if (node.kind === 'sbShot' && node.refId) void story.generateShot(node.refId)
        else if (node.kind === 'sbCharacter' && node.refId) void story.generateCharacterSheet(node.refId)
        else if (node.kind === 'sbScene' && node.refId) void story.generateScenePlate(node.refId)
      }
    },
    focusRequest: null,
    revealNodes: (ids) => set((state) => ({ focusRequest: { ids, nonce: (state.focusRequest?.nonce ?? 0) + 1 } })),
    jobsOpen: false,
    setJobsOpen: (jobsOpen) => set({ jobsOpen }),
    adoptMovedPaths: (moved) => {
      const entries = Object.entries(moved)
      if (!entries.length) return
      const lower = new Map(entries.map(([from, to]) => [from.toLowerCase(), to]))
      const mapPath = (path: string | undefined): string | undefined => (path ? (moved[path] ?? lower.get(path.toLowerCase())) : undefined)
      let changed = 0
      const nodes = get().nodes.map((node) => {
        const image = mapPath(node.imagePath)
        const video = mapPath(node.videoPath)
        const history = node.history?.map((version) => {
          const to = mapPath(version.path)
          return to ? { ...version, path: to, url: window.desktop.toMediaUrl(to) } : version
        })
        const historyChanged = Boolean(history && node.history && history.some((version, index) => version !== node.history?.[index]))
        if (!image && !video && !historyChanged) return node
        changed += 1
        return {
          ...node,
          ...(image ? { imagePath: image, imageUrl: window.desktop.toMediaUrl(image) } : {}),
          ...(video ? { videoPath: video, videoUrl: window.desktop.toMediaUrl(video) } : {}),
          ...(historyChanged ? { history } : {})
        }
      })
      if (!changed) return
      silentWrite = true
      try {
        set({ nodes })
      } finally {
        silentWrite = false
      }
      persist(get())
      storeAction('canvas', 'adoptMovedPaths', { 节点数: changed })
    },
    captureForProject: () => {
      canvasBound = true
      return { v: 1, nodes: get().nodes.map(stripRuntime), view: get().view }
    },
    restoreForProject: (data, reason) => {
      const raw = data && typeof data === 'object' ? (data as Partial<CanvasProjectData>) : null
      if (raw && Array.isArray(raw.nodes)) {
        const nodes = migrateNodes(raw.nodes as CanvasNode[], 'restoreForProject')
        const view = raw.view && Number.isFinite(raw.view.zoom) ? raw.view : { x: 0, y: 0, zoom: 0.85 }
        canvasHistory.clear()
        canvasBound = true
        set({ nodes, view, selectedId: null, selectedIds: [] })
        persist(get())
        // 工程里有故事板节点：按（同样随工程恢复的）故事板数据对一遍
        if (nodes.some((node) => isStoryKind(node.kind))) get().syncStoryboard()
        return
      }
      /**
       * 存档里没有画布（老工程 / 新建工程）。
       * 本机这张还没归过任何工程（升级前的全局画布）：整张交给这个工程，下次保存就写进它的存档 ——
       * 否则一升级，用户攒的画布在打开第一个工程时就没了。归过的：换成空画布。
       */
      if (!canvasBound && get().nodes.length) {
        canvasBound = true
        persist(get())
        storeAction('canvas', 'restoreForProject.adoptLegacy', { 原因: reason, 节点数: get().nodes.length })
        return
      }
      canvasHistory.clear()
      canvasBound = true
      set({ nodes: [], view: { x: 0, y: 0, zoom: 0.85 }, selectedId: null, selectedIds: [] })
      persist(get())
      storeAction('canvas', 'restoreForProject.empty', { 原因: reason })
    }
  }
})

// ---------------------------------------------------------------------------
// 画布撤销 / 重做
// ---------------------------------------------------------------------------

/**
 * 后台写入的字段：出图 / 放大 / 预处理 / 生视频的进度和结果。撤销结构性编辑（挪一下、改个参数）时
 * 这些一律以**现在**为准 —— 不然「挪了一下节点 → 出完图 → 撤销挪动」会把刚出的图一起撤没。
 */
const LIVE_NODE_FIELDS = [
  'status',
  'error',
  'requestId',
  'progress',
  'previewUrl',
  'progressLabel',
  'history',
  'historyIndex',
  'imageUrl',
  'imagePath',
  'imageOrigin',
  'fittedFor',
  'videoUrl',
  'videoPath',
  'videoJobKey',
  'sourceWidth',
  'sourceHeight'
] as const satisfies ReadonlyArray<keyof CanvasNode>

function restoreCanvasNodes(snapshot: CanvasNode[], live: CanvasNode[]): CanvasNode[] {
  const liveById = new Map(live.map((node) => [node.id, node]))
  const out: CanvasNode[] = []
  const placed = new Set<string>()
  for (const node of snapshot) {
    const now = liveById.get(node.id)
    /**
     * 故事板节点是故事板数据的镜像：增删以故事板为准（快照里有、现在没有的不变回来，
     * 否则同步马上又把它删掉），只有画布自己的那部分 —— 位置和大小 —— 跟着撤销。
     */
    if (isStoryKind(node.kind)) {
      if (now) {
        out.push({ ...now, x: node.x, y: node.y, w: node.w, h: node.h })
        placed.add(node.id)
      }
      continue
    }
    if (now) {
      const merged: CanvasNode = { ...node }
      const writable = merged as Record<string, unknown>
      for (const field of LIVE_NODE_FIELDS) writable[field] = now[field]
      out.push(merged)
    } else if (node.status === 'running') {
      // 撤销「删除」：节点按删除前的样子回来；删除时还在跑的那次出图请求早就没了
      out.push({ ...node, status: 'idle', requestId: undefined, progress: undefined, previewUrl: undefined, progressLabel: undefined })
    } else {
      out.push(node)
    }
  }
  // 快照之后才出现的故事板节点（故事板那边新增的）原样留着
  for (const node of live) if (isStoryKind(node.kind) && !placed.has(node.id)) out.push(node)
  return out
}

function applyCanvasHistory(kind: '撤销' | '重做'): HistoryResult {
  const live = useCanvas.getState().nodes
  const step = kind === '撤销' ? canvasHistory.undo(live) : canvasHistory.redo(live)
  if (!step) return { ok: false, message: kind === '撤销' ? '画布：没有可撤销的操作' : '画布：没有可重做的操作' }
  const nodes = restoreCanvasNodes(step.state, live)
  const ids = new Set(nodes.map((node) => node.id))
  useCanvas.setState((state) => {
    const selectedIds = state.selectedIds.filter((id) => ids.has(id))
    return {
      nodes,
      selectedIds,
      selectedId: state.selectedId && ids.has(state.selectedId) ? state.selectedId : (selectedIds[selectedIds.length - 1] ?? null)
    }
  })
  persist(useCanvas.getState())
  storeAction('canvas', kind === '撤销' ? 'undo' : 'redo', { 步骤: step.label, 节点数: nodes.length, ...canvasHistory.depth() })
  return { ok: true, message: `画布：已${kind}「${step.label}」` }
}

export function canvasUndo(): HistoryResult {
  return applyCanvasHistory('撤销')
}

export function canvasRedo(): HistoryResult {
  return applyCanvasHistory('重做')
}

// 画布根元素标了 data-undo-domain="canvas"：焦点 / 最后点击落在画布里时，Ctrl+Z 交给这里
registerUndoDomain('canvas', { undo: canvasUndo, redo: canvasRedo })

// ---------------------------------------------------------------------------
// 故事板 ↔ 画布节点
// ---------------------------------------------------------------------------

/** 故事板节点的默认尺寸与排布间距（剧本 | 角色 · 场景 | 分镜网格） */
const STORY_SIZES = {
  scriptW: 300,
  scriptH: 230,
  assetW: 200,
  assetH: 200,
  shotW: 260,
  gap: 28,
  colGap: 120,
  shotCols: 4
}

/** 分镜节点的高：跟着故事板的出图尺寸走（竖版分镜就是竖的节点） */
function storyShotHeight(): number {
  const { width, height } = useStoryboard.getState().style
  const ratio = width > 0 && height > 0 ? height / width : 1
  return Math.round(Math.max(150, Math.min(460, STORY_SIZES.shotW * ratio)))
}

/** 第 index 个角色 / 场景 / 分镜该放哪（相对剧本节点） */
function storyCell(script: CanvasNode, kind: CanvasNodeKind, index: number): { x: number; y: number } {
  const story = useStoryboard.getState()
  const colB = script.x + STORY_SIZES.scriptW + STORY_SIZES.colGap
  const cellA = STORY_SIZES.assetH + STORY_SIZES.gap
  if (kind === 'sbCharacter') return { x: colB, y: script.y + index * cellA }
  if (kind === 'sbScene') return { x: colB, y: script.y + story.characters.length * cellA + 40 + index * cellA }
  const colC = colB + STORY_SIZES.assetW + STORY_SIZES.colGap + 40
  const cellW = STORY_SIZES.shotW + STORY_SIZES.gap
  const cellH = storyShotHeight() + STORY_SIZES.gap + 30
  return {
    x: colC + (index % STORY_SIZES.shotCols) * cellW,
    y: script.y + Math.floor(index / STORY_SIZES.shotCols) * cellH
  }
}

/** 删掉故事板的数据：分镜 / 角色 / 场景和它们的图（故事板的 reset），原文也清掉；画风不动 */
function resetStoryData(): void {
  const story = useStoryboard.getState()
  if (story.busyAll) story.cancelAll()
  story.reset()
  story.setSource('')
}

function sameList(a: readonly string[] | undefined, b: readonly string[]): boolean {
  const left = a ?? []
  return left.length === b.length && left.every((item, index) => item === b[index])
}

/** 节点上镜像的图：故事板里的路径变了才换（不然每个进度事件都给节点换一个新对象） */
function mirrorStoryImage(node: CanvasNode, path: string | undefined): CanvasNode {
  const next = path || undefined
  if (node.imagePath === next) return node
  return { ...node, imagePath: next, imageUrl: next ? window.desktop.toMediaUrl(next) : undefined }
}

/** 出图状态也镜像一份：画布上的「在跑 / 出错」样式、悬停提示都按节点自己的字段画 */
function mirrorStoryStatus(node: CanvasNode, entity: { status?: string; error?: string }): CanvasNode {
  const status: CanvasNodeStatus = entity.status === 'running' ? 'running' : entity.error ? 'error' : 'idle'
  if (node.status === status && node.error === entity.error) return node
  return { ...node, status, error: entity.error }
}

/**
 * 故事板数据 → 画布节点。
 *
 * - 画布上没有剧本节点 = 这张画布不显示故事板：清掉残留的角色 / 场景 / 分镜节点（数据不动）；
 * - 有剧本节点：每个角色 / 场景 / 分镜对应一个节点，新出现的按排布放好，没了的删掉；
 *   节点上镜像图、出图状态、分镜的出场角色 / 场景连线。
 * 只在真的有变化时才写 store（故事板出图的进度事件一秒好几次，都会触发这里）。
 */
function syncStoryboardNodes(): void {
  const state = useCanvas.getState()
  const script = state.nodes.find((node) => node.kind === 'sbScript')
  if (!script) {
    if (state.nodes.some(isStoryEntity)) {
      useCanvas.setState({ nodes: state.nodes.filter((node) => !isStoryEntity(node)) })
      persist(useCanvas.getState())
    }
    return
  }
  const story = useStoryboard.getState()
  const byRef = new Map<string, CanvasNode>()
  for (const node of state.nodes) if (isStoryEntity(node) && node.refId) byRef.set(`${node.kind}:${node.refId}`, node)
  const updated = new Map<string, CanvasNode>()
  const created: CanvasNode[] = []
  let changed = false
  const characterNode = new Map<string, string>()
  const sceneNode = new Map<string, string>()
  const shotH = storyShotHeight()
  const upsert = (kind: CanvasNodeKind, refId: string, index: number, w: number, h: number): CanvasNode => {
    const found = byRef.get(`${kind}:${refId}`)
    if (found) return found
    const at = storyCell(script, kind, index)
    const node: CanvasNode = { id: uid('n'), kind, refId, x: at.x, y: at.y, w, h, text: '', status: 'idle' }
    created.push(node)
    changed = true
    return node
  }
  const commit = (before: CanvasNode, after: CanvasNode): void => {
    if (after !== before) changed = true
    updated.set(after.id, after)
  }
  story.characters.forEach((person, index) => {
    const base = upsert('sbCharacter', person.id, index, STORY_SIZES.assetW, STORY_SIZES.assetH)
    commit(base, mirrorStoryStatus(mirrorStoryImage(base, person.sheetPath), person))
    characterNode.set(person.id, base.id)
  })
  story.scenes.forEach((scene, index) => {
    const base = upsert('sbScene', scene.id, index, STORY_SIZES.assetW, STORY_SIZES.assetH)
    commit(base, mirrorStoryStatus(mirrorStoryImage(base, scene.platePath), scene))
    sceneNode.set(scene.id, base.id)
  })
  story.shots.forEach((shot, index) => {
    const base = upsert('sbShot', shot.id, index, STORY_SIZES.shotW, shotH)
    let next = mirrorStoryStatus(mirrorStoryImage(base, shot.imagePath), shot)
    const sceneId = shot.sceneId ? sceneNode.get(shot.sceneId) : undefined
    const roles = shot.characterIds.map((id) => characterNode.get(id)).filter((id): id is string => Boolean(id))
    if (next.inputs?.scene !== sceneId || !sameList(next.multi?.roles, roles)) {
      next = { ...next, inputs: sceneId ? { scene: sceneId } : undefined, multi: roles.length ? { roles } : undefined }
    }
    commit(base, next)
  })
  const createdIds = new Set(created.map((node) => node.id))
  const nodes: CanvasNode[] = []
  for (const node of state.nodes) {
    if (!isStoryEntity(node)) {
      nodes.push(node)
      continue
    }
    const next = updated.get(node.id)
    if (next && !createdIds.has(node.id)) nodes.push(next)
    else changed = true // 故事板里已经没有它了
  }
  for (const node of created) nodes.push(updated.get(node.id) ?? node)
  if (!changed) return
  const alive = new Set(nodes.map((node) => node.id))
  useCanvas.setState({
    nodes,
    selectedId: state.selectedId && alive.has(state.selectedId) ? state.selectedId : null,
    selectedIds: state.selectedIds.filter((id) => alive.has(id))
  })
  persist(useCanvas.getState())
}

/**
 * 分镜的「出场角色 / 场景」口：接线、断线改的都是故事板里这一镜的数据。
 * fromId：断开多输入口上的某一条线时，是哪个上游节点。
 */
function linkStoryShot(child: CanvasNode, slot: CanvasSlotSpec, sourceId: string | null, fromId?: string): string | null {
  const story = useStoryboard.getState()
  const shot = story.shots.find((item) => item.id === child.refId)
  if (!shot) return '这一镜已经不在故事板里了'
  const nodes = useCanvas.getState().nodes
  if (sourceId === null) {
    if (slot.id === 'scene') story.updateShot(shot.id, { sceneId: undefined })
    else {
      const personId = fromId ? nodes.find((item) => item.id === fromId)?.refId : undefined
      const characterIds = personId ? shot.characterIds.filter((item) => item !== personId) : []
      story.updateShot(shot.id, {
        characterIds,
        speakerId: shot.speakerId && characterIds.includes(shot.speakerId) ? shot.speakerId : undefined
      })
    }
    storeAction('canvas', 'linkNodes.storyDetach', { 分镜: shot.id, 口: slot.label })
    syncStoryboardNodes()
    return null
  }
  const source = nodes.find((item) => item.id === sourceId)
  if (!source) return '找不到源节点'
  if (slot.id === 'roles') {
    if (source.kind !== 'sbCharacter' || !source.refId) return '「角色」口只能接故事板里的角色节点'
    if (!shot.characterIds.includes(source.refId)) {
      story.updateShot(shot.id, { characterIds: [...shot.characterIds, source.refId] })
    }
  } else if (slot.id === 'scene') {
    if (source.kind !== 'sbScene' || !source.refId) return '「场景」口只能接故事板里的场景节点'
    story.updateShot(shot.id, { sceneId: source.refId })
  } else {
    return `分镜节点没有「${slot.label}」这个口`
  }
  storeAction('canvas', 'linkNodes.story', { 分镜: shot.id, 口: slot.label, 接: source.refId })
  syncStoryboardNodes()
  return null
}

/** 故事板数据一变就同步一次（同一轮里改了好几处只同步一次） */
let storySyncQueued = false
useStoryboard.subscribe((next, prev) => {
  if (next.shots === prev.shots && next.characters === prev.characters && next.scenes === prev.scenes) return
  if (storySyncQueued) return
  storySyncQueued = true
  queueMicrotask(() => {
    storySyncQueued = false
    syncStoryboardNodes()
  })
})

/**
 * 合并之前在「AI 故事板」窗口里做过的故事板：第一次打开新版画布时摊到画布上（放在已有节点的右边），
 * 不然用户会以为自己的分镜丢了。空白的故事板（只有默认那一镜、没原文）不摊。
 */
{
  const state = useCanvas.getState()
  if (!state.nodes.some((node) => node.kind === 'sbScript') && !storyboardIsBlank(useStoryboard.getState())) {
    const right = state.nodes.length ? Math.max(...state.nodes.map((node) => node.x + node.w)) + 200 : 0
    const top = state.nodes.length ? Math.min(...state.nodes.map((node) => node.y)) : 0
    const id = uid('n')
    useCanvas.setState({
      nodes: [...state.nodes, { id, kind: 'sbScript', x: right, y: top, w: STORY_SIZES.scriptW, h: STORY_SIZES.scriptH, text: '', status: 'idle' }]
    })
    syncStoryboardNodes()
    persist(useCanvas.getState())
    storeAction('canvas', 'migrate.storyboard', { 剧本节点: id, 分镜: useStoryboard.getState().shots.length })
  } else {
    // 上次关画布之后故事板可能被 AI 对话改过（拆解）：节点按数据对一遍
    syncStoryboardNodes()
  }
}

// ---------------------------------------------------------------------------
// 视频任务 → 视频节点
// ---------------------------------------------------------------------------

/**
 * 任务表的变化推回发起它的视频节点：在跑 / 成了（成片挂进节点的历史轮播）/ 失败（原因写在节点上）。
 *
 * 结果不靠 runVideo 自己 await：「接着取」可能从视频任务抽屉里点，也可能是上次关软件前没取完的，
 * 只要任务还认得这个节点（videoJobKey），谁发起的都能落回节点上。
 */
function syncVideoJobs(jobs: readonly VideoGenJob[], prevJobs?: readonly VideoGenJob[]): void {
  const state = useCanvas.getState()
  let changed = false
  const nodes = state.nodes.map((node) => {
    if (node.kind !== 'video' || !node.videoJobKey) return node
    const job = jobs.find((item) => item.jobKey === node.videoJobKey)
    if (!job) return node
    const prev = prevJobs?.find((item) => item.jobKey === job.jobKey)
    if (prev && prev.status === job.status && prev.path === job.path && prev.message === job.message) return node
    let patch: Partial<CanvasNode> | null = null
    if (job.status === 'running') {
      if (node.status !== 'running' || node.error) patch = { status: 'running', error: undefined }
    } else if (job.status === 'done' && job.path) {
      const known = node.history?.some((version) => version.path === job.path)
      patch = {
        status: 'idle',
        error: undefined,
        ...(known
          ? {}
          : withVideoVersion(node, {
            url: window.desktop.toMediaUrl(job.path),
            path: job.path,
            label: job.prompt.slice(0, 40) || job.modelId,
            at: Date.now()
          }))
      }
    } else if (job.status === 'cancelled') {
      patch = { status: 'idle', error: undefined }
    } else if (job.status === 'failed') {
      const error = job.hint ? `${job.message}｜${job.hint}` : job.message
      if (node.status !== 'error' || node.error !== error) patch = { status: 'error', error }
    }
    if (!patch) return node
    changed = true
    return { ...node, ...patch }
  })
  if (!changed) return
  useCanvas.setState({ nodes })
  persist(useCanvas.getState())
}

useVideoGen.subscribe((next, prev) => {
  if (next.jobs !== prev.jobs) syncVideoJobs(next.jobs, prev.jobs)
})
// 启动时对一遍：上次关软件时还在跑的任务已被标成失败（带「接着取」），节点跟着显示出来
syncVideoJobs(useVideoGen.getState().jobs)


/**
 * 这里原来有个 runImageEdit：裁剪/放大加工完**另建一个节点**装结果。
 * 已经删掉 —— 放大是 upscale 节点、裁剪是 crop 节点（2026-12-03 加），结果都写回自己。
 * 留着它只会让「加工完凭空多一个节点」这个毛病有机会被接回去。
 */
