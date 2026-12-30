import { z } from 'zod'

/**
 * 3D合成的节点图，挂在复合片段的子时间线上（`Timeline.scene3d`）。
 *
 * 复合片段的子时间线放素材（一层画面 = 一个「素材输入」节点），节点图描述这些画面在三维里怎么摆、
 * 摄像机怎么动。预览、导出由 preview-engine/src/scene3d 求值、渲染（见那边的说明）。
 *
 * - 节点类型、参数名都是字符串：以后加节点不用改这里，不认识的节点原样保留。
 * - 参数值是数字时可以打关键帧：`{ keys: [{ frame, value, ease }] }`，帧号相对片段起点，
 *   缓动和片段参数关键帧同一套（composition-graph 的 paramTrackAt）。
 * - 长度单位：1 像素 = 1 毫米（1080 宽的画面就是 1.08 米宽的平面）；角度用度。
 */

export const Scene3dKeySchema = z.object({
  frame: z.number().int().nonnegative(),
  value: z.number(),
  ease: z.string().optional()
})

export const Scene3dAnimatedSchema = z.object({ keys: z.array(Scene3dKeySchema).min(1) })

export const Scene3dParamSchema = z.union([z.number(), z.string(), z.boolean(), Scene3dAnimatedSchema])

/**
 * 节点组对外露出来的一个插口：组外面看到的就是它，实际接的是组里面某个节点的某个插口（node / port）。
 * dir = in：组外面接进来的线实际接到 node 的输入口 port；out：从 node 的输出口 port 接出去。
 */
export const Scene3dGroupPortSchema = z.object({
  dir: z.enum(['in', 'out']),
  node: z.string(),
  port: z.string(),
  /** 组外面显示的名字（不写按里面那个插口的名字） */
  label: z.string().optional()
})

export const Scene3dNodeSchema = z.object({
  /** 视口、预览与导出共享的片段显隐，和节点的出现区间分别保存。 */
  hidden: z.boolean().optional(),
  id: z.string(),
  type: z.string(),
  /** 节点区里显示的名字（不写就按类型显示） */
  name: z.string().optional(),
  /** 节点在节点区里的位置（在组里的节点是组里面的坐标） */
  x: z.number().optional(),
  y: z.number().optional(),
  params: z.record(z.string(), Scene3dParamSchema).optional(),
  /**
   * 在哪个节点组里（节点组节点的 id；不写 = 在最外层）。组只是节点区里的收纳：连线照样直接连在组里的节点上，
   * 求值不看组（只看组的出现时间段），所以老版本打开带组的工程，画面照样一样
   */
  group: z.string().optional(),
  /** 节点组（type = group）对外露出的插口（见 Scene3dGroupPortSchema）；跨组边界的连线另外自动露出来 */
  ports: z.array(Scene3dGroupPortSchema).optional()
})

/** 一条连线：从 [节点 id, 输出插口] 到 [节点 id, 输入插口] */
export const Scene3dLinkSchema = z.object({
  from: z.tuple([z.string(), z.string()]),
  to: z.tuple([z.string(), z.string()])
})

export const Scene3dSchema = z.object({
  version: z.literal(1),
  nodes: z.array(Scene3dNodeSchema),
  links: z.array(Scene3dLinkSchema),
  /** 节点区的平移缩放，下次打开还是原样 */
  view: z.object({ x: z.number(), y: z.number(), zoom: z.number() }).optional()
})

export type Scene3dKey = z.infer<typeof Scene3dKeySchema>
export type Scene3dAnimated = z.infer<typeof Scene3dAnimatedSchema>
export type Scene3dParam = z.infer<typeof Scene3dParamSchema>
export type Scene3dGroupPort = z.infer<typeof Scene3dGroupPortSchema>
export type Scene3dNode = z.infer<typeof Scene3dNodeSchema>
export type Scene3dLink = z.infer<typeof Scene3dLinkSchema>
export type Scene3d = z.infer<typeof Scene3dSchema>
