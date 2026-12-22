/**
 * 照片深度图（主进程 main/depthService.ts 算，万物生长 make_grow_beats 用）：
 * Depth Anything V2 Small（ONNX，Apache-2.0）在 CPU 上跑一张图约 1–2 秒，结果按「源文件 + 大小 + 修改时间 + 模型」缓存成 PNG。
 *
 * PNG 的 R = G = B = 8 位「近度」：相对逆深度按 99.5% 分位归一后取 log，最远的 3% 以下（天空、无穷远）记 0，最近记 255
 * （算法和预览引擎 packages/preview-engine/src/growLayers.ts 的说明一致）。宽高比和原图一样，短边 518 左右。
 * 深度按照片里的线贴齐过（main/depth/depthNearness.ts）：深度的跳变落在照片的边上，一个物体 / 一个面内部是平滑的，
 * 万物生长按它切出来的块沿着物体的轮廓走，不会把一辆车、一栋楼横着切成两半。
 *
 * 模型文件放在「设置 → API 配置 → AI 抠像」的模型目录里（和抠像模型同一个目录、同一个下载入口）：
 * install_model provider:"matting" modelId:"depth-anything-v2-small"（约 26 MB）。
 */

export const DEPTH_MODEL_ID = 'depth-anything-v2-small'
export const DEPTH_MODEL_NAME = 'Depth Anything V2 Small'

export type DepthMapRequest = { path: string }

export type DepthMapResult =
  | {
    ok: true
    /** 深度图 PNG（工程缓存「深度图」里） */
    path: string
    width: number
    height: number
    model: string
    /** 这次推理用了多少毫秒（命中缓存时没有） */
    ms?: number
    cached?: boolean
  }
  | {
    ok: false
    /** nomodel = 模型没下载；error = 读不了图 / 模型没跑成 */
    reason: 'nomodel' | 'error'
    message: string
  }
