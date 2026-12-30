/**
 * 自制动效 / 贴纸（MotionDoc）的「元件参数」：文档里每个带 id 的图层，在属性面板里自动有一节可调。
 *
 * 用户的原话是「动效的元件参数都没有」：AI 设计的动效放上时间线后，只能调文档作者想到要声明的那几个参数，
 * 标题条里的副标题挪一挪、某个装饰块关掉、某行字换个颜色，全都做不到。
 * 这里在**注册时**（motionDocToAsset / motionDocToSticker）对文档做一次处理，给每个元件生成一节参数：
 *
 * | key | 含义 |
 * |---|---|
 * | `m_{id}_on` | 显示 |
 * | `m_{id}_x` / `m_{id}_y` | 水平 / 垂直位移（画面比例，叠加在图层原来的位置和动画上） |
 * | `m_{id}_s` | 缩放（倍数，绕元件自己的中心） |
 * | `m_{id}_r` | 旋转（°，绕元件自己的中心） |
 * | `m_{id}_o` | 不透明度 |
 * | `m_{id}_text` | 文字（只给 text 图层里写死的字面量文字） |
 * | `m_{id}_fill` | 颜色（只给写死成 #RRGGBB 的填充色） |
 *
 * 命名和排版 / 分屏的元件参数（layoutMods.ts 的 modKey）同一套前缀，属性面板按 group 'mods' + section 分节。
 *
 * ## 两类参数两种接法
 *
 * - **文字、颜色**：在注册用的那份文档**副本**里，把字面量换成 `{ param: key }` 绑定，默认值就是原文 ——
 *   绑定是 MotionDoc 原生支持的写法，两套渲染器都认，不用改任何画法。原始文档不动（动效设计窗口的编辑区和预览还用它）。
 * - **位移 / 缩放 / 旋转 / 不透明度 / 显示**：这些 props 常常是关键帧或表达式，改写会把动画弄丢，
 *   所以不碰 props，而是画到这一层时把偏移**叠加**进去（见 {@link elementModsOf}，两套渲染器各调一处）。
 *   图层 → 元件 id 的对应关系记在 WeakMap 里，不给图层补 id：paintLayer 用 layer.id 派生随机种子，
 *   补了 id 抖动 / 粒子的随机结果就变了。
 *
 * 默认值下（显示、位移 0、缩放 1、旋转 0、不透明度 1、原文、原色）画面和处理前逐像素一致。
 */
import type { MotionParamDef, MotionValues } from './motionParams'
import { previewLog } from './previewLog'

/** 一份文档最多暴露几个元件。再多属性面板就是一长串折叠标题，AI 工具拿到的参数清单也会爆炸 */
const MAX_ELEMENTS = 24

/** 图层对象 → 元件 id。只登记注册用的那份副本里的图层 */
const ELEMENT_ID = new WeakMap<object, string>()

const TYPE_LABEL: Record<string, string> = {
  group: '组',
  rect: '矩形',
  ellipse: '圆形',
  line: '线',
  polyline: '折线',
  polygon: '多边形',
  text: '文字',
  arc: '圆弧',
  star: '星形',
  path: '路径',
  image: '图片',
  shape: '形状',
  particles: '粒子',
  background: '背景',
  annotation: '标注',
  counter: '计数器',
  textPath: '路径文字',
  chart: '图表',
  data: '数据',
  loader: '加载动画',
  burst: '爆发',
  repeater: '重复器',
  handText: '手写字'
}

export function elementParamKey(id: string, field: 'on' | 'x' | 'y' | 's' | 'r' | 'o' | 'text' | 'fill'): string {
  return `m_${id}_${field}`
}

type LayerLike = {
  id?: string
  type: string
  props?: Record<string, unknown>
  children?: LayerLike[]
}

type DocLike<L extends LayerLike> = {
  id: string
  params: Array<{ key: string }>
  layers: L[]
}

const HEX6 = /^#[0-9a-fA-F]{6}$/

function range(key: string, label: string, section: string, min: number, max: number, step: number, fallback: number, unit?: string, hard?: [number, number]): MotionParamDef {
  return {
    key,
    label,
    type: 'range',
    group: 'mods',
    section,
    min,
    max,
    step,
    default: fallback,
    ...(unit ? { unit } : {}),
    ...(hard ? { hardMin: hard[0], hardMax: hard[1] } : {})
  }
}

/**
 * 处理一份文档：返回注册用的副本（文字 / 颜色字面量已换成参数绑定）和元件参数清单。
 *
 * 副本是深拷贝（文档就是 JSON，结构化克隆最稳），原始文档对象不会被改。
 * 文档自己声明的参数 key 和自动生成的撞了：文档优先，自动那一项跳过（并记一次警告）。
 */
export function motionDocElements<L extends LayerLike, D extends DocLike<L>>(doc: D, exposeAnonymous = false): { doc: D; params: MotionParamDef[] } {
  const copy = structuredClone(doc) as D
  const declared = new Set(doc.params.map((item) => item.key))
  const params: MotionParamDef[] = []
  const seen = new Set<string>()
  let exposed = 0
  let skipped = 0
  const clash: string[] = []

  const add = (spec: MotionParamDef): boolean => {
    if (declared.has(spec.key)) {
      clash.push(spec.key)
      return false
    }
    params.push(spec)
    return true
  }

  // The alias is only for the parameter panel. Mutating layer.id would
  // restart seeded particles and expressions on an extracted clip.
  let anonymous = 0
  const visit = (layers: LayerLike[] | undefined): void => {
    for (const layer of layers ?? []) {
      let id = typeof layer.id === 'string' ? layer.id.trim() : ''
      if (!id && exposeAnonymous && layer.type !== 'group') id = 'part_' + (++anonymous)
      // 同一个 id 出现两次：只给第一次那层生成参数（第二层不登记，免得一组滑块同时推两个元件还看不出来）
      if (id && !seen.has(id)) {
        seen.add(id)
        if (exposed >= MAX_ELEMENTS) skipped += 1
        else {
          exposed += 1
          ELEMENT_ID.set(layer, id)
          const section = `${TYPE_LABEL[layer.type] ?? '元件'} · ${id}`
          add({ key: elementParamKey(id, 'on'), label: '显示', type: 'toggle', group: 'mods', section, default: true })
          const props = layer.props ?? {}
          if (layer.type === 'text' && typeof props.text === 'string' && add({
            key: elementParamKey(id, 'text'),
            label: '文字',
            type: 'text',
            group: 'mods',
            section,
            default: props.text
          })) {
            layer.props = { ...props, text: { param: elementParamKey(id, 'text') } }
          }
          const fill = (layer.props ?? {}).fill
          if (typeof fill === 'string' && HEX6.test(fill.trim()) && add({
            key: elementParamKey(id, 'fill'),
            label: '颜色',
            type: 'color',
            group: 'mods',
            section,
            default: fill.trim()
          })) {
            layer.props = { ...(layer.props ?? {}), fill: { param: elementParamKey(id, 'fill') } }
          }
          add(range(elementParamKey(id, 'x'), '水平位移', section, -0.5, 0.5, 0.005, 0, undefined, [-2, 2]))
          add(range(elementParamKey(id, 'y'), '垂直位移', section, -0.5, 0.5, 0.005, 0, undefined, [-2, 2]))
          add(range(elementParamKey(id, 's'), '缩放', section, 0.2, 3, 0.01, 1, undefined, [0, 20]))
          add(range(elementParamKey(id, 'r'), '旋转', section, -180, 180, 1, 0, '°', [-3600, 3600]))
          add(range(elementParamKey(id, 'o'), '不透明度', section, 0, 1, 0.01, 1, undefined, [0, 1]))
        }
      }
      visit(layer.children)
    }
  }
  visit(copy.layers)

  if (clash.length) {
    previewLog.warnOnce(`motionDoc-element-clash:${doc.id}`, 'motion', '文档自己声明的参数和自动生成的元件参数重名，按文档的来', {
      id: doc.id,
      重名: clash.slice(0, 8)
    })
  }
  if (skipped) {
    previewLog.warnOnce(`motionDoc-element-cap:${doc.id}`, 'motion', `带 id 的图层超过 ${MAX_ELEMENTS} 个，后面的不生成元件参数`, {
      id: doc.id,
      未暴露: skipped
    })
  }
  return { doc: copy, params }
}

export type ElementMods = { dx: number; dy: number; scale: number; rotate: number; opacity: number }

function numOf(values: MotionValues, key: string, fallback: number): number {
  const value = values[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

/**
 * 这一层的元件调整（像素）。没登记过、或全是默认值时返回 null —— 调用方照原样画，不多一次对象分配。
 * w / h 是这一层所在画布（版式区域）的宽高：位移按画面比例给。
 */
export function elementModsOf(layer: object, values: MotionValues, w: number, h: number): ElementMods | null {
  const id = ELEMENT_ID.get(layer)
  if (!id) return null
  const on = values[elementParamKey(id, 'on')]
  const opacity = on === false ? 0 : Math.min(1, Math.max(0, numOf(values, elementParamKey(id, 'o'), 1)))
  const dx = numOf(values, elementParamKey(id, 'x'), 0) * w
  const dy = numOf(values, elementParamKey(id, 'y'), 0) * h
  const scale = Math.max(0, numOf(values, elementParamKey(id, 's'), 1))
  const rotate = numOf(values, elementParamKey(id, 'r'), 0)
  if (opacity === 1 && dx === 0 && dy === 0 && scale === 1 && rotate === 0) return null
  return { dx, dy, scale, rotate, opacity }
}
