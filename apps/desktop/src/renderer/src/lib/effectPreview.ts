import { previewLog } from '@kb/preview-engine'
import { uiAction, uiFail, uiWarn } from './uiLog'
import {
  FACE_IDS,
  FACE_MESH_IDS,
  LIVE_LIP_ID,
  KNOCKOUT_IDS,
  blitWithEffects,
  effectAssetById,
  effectControls,
  effectFontsReady,
  type EffectAssetDef,
  isMaterialSlot,
  mergeEffectParams,
  splitSourceCount,
  paintEffectThumb,
  paintSplitLayout,
  setEffectImageLookup,
  type SplitPaintSource
} from '@kb/preview-engine'

/**
 * 视频效果预览：用真实素材渲染效果动画（参考转场预览那套）。
 *
 * 素材按用途分两池（对应素材目录里的两个子文件夹）：
 * - `多轨效果素材/` → 多轨（分屏）效果用，2~4 张不同素材
 * - `其他效果/`     → 其它单层效果用，只用一张
 *
 * 静态封面 = 动画视频的**中间帧**（不悬停时暂停在中点，悬停从中点继续播）。
 */

const PREVIEW_W = 480
const PREVIEW_H = 270
const REC_FPS = 30
const REC_SECONDS = 2
const REC_FRAMES = Math.round(REC_FPS * REC_SECONDS)
const LOOP_SECONDS = 2.4
/** 合成卡点：卡点类效果没有卡点就永远停在第一帧，这里给一串稳定卡点 */
const SYNTH_BEATS = [0.15, 0.45, 0.75, 1.05, 1.35, 1.65, 1.95, 2.25]

/**
 * 分屏 / 标题类布局的示例文案。
 *
 * 这些字**会画在缩略图上**（带标题栏的布局会渲染每一路的 label），所以要像真实文案。
 * 短是必须的：卡片只有一百多像素宽，长了会被压成一团。
 */
const DEMO_LABELS = ['开场', '要点', '案例', '总结', '数据', '对比', '方法', '结论', '延伸']

/**
 * 参数型效果（没有时间动画、默认参数还都"不生效"）：
 * 给一组演示值，预览时从默认值动到演示值再动回来，缩略图才看得出这个效果在做什么。
 */
const DEMO_PARAMS: Record<string, Record<string, number>> = {
  'fx-crop': { left: 0.12, right: 0.12, top: 0.1, bottom: 0.1, round: 0.08, feather: 30 },
  'fx-color': { saturation: 1.55, contrast: 1.25, brightness: 0.08 },
  'fx-vignette': { amount: 0.6 }
}

/**
 * 「基础效果」这一大类（裁剪 / 遮罩 / 调色 / 滤镜 / 样式 / 抠像，约 150 条）
 * 本身不吃 progress 和 time —— 它们靠关键帧驱动参数。直接录 60 帧会得到
 * 60 帧一模一样的视频，看起来就是「这个效果没有动画」。
 *
 * 手写 150 条 DEMO_PARAMS 不现实，所以按参数定义自动推一组演示值：
 * 把每个数值参数从默认值推向「离它更远的那一端」的 60% 处，预览时再按 0→1→0
 * 三角形插值动过去。对两种常见形态都成立：
 * - amount: 默认 0、范围 0~1  → 推到 0.6（从无到有）
 * - saturation: 默认 1、范围 0~3 → 推到 2.2（从原样到明显过饱和）
 *
 * 只动 number 型、有明确 min/max、且不是结构性参数（网格密度、数量、随机种子之类，
 * 动它们只会让画面跳而不是演示效果本身）。
 */
const STRUCTURAL_PARAM = /^(gridX|gridY|count|columns|rows|seed|sides|steps|images|index|slot|track|audioTrackId)$/i

/**
 * 时间 / 节奏类参数：**绝不参与演示推导**。
 *
 * 这些参数的单位是秒，决定的是「这个效果按什么节奏走」，不是「效果有多强」。
 * 把它们当强度推向远端会直接毁掉动画：
 *
 * `inSec`（入场时长）默认 0.6、量程 0.05..8，按「推向更远的那一端」会得到 **5.04 秒**；
 * `stagger`（逐格错开）默认 0.12、量程 0..4，会得到 **2.45 秒**。于是「四格顶栏错开」
 * 里最后一格要等 3×2.45=7.35 秒才开始入场、自己再走 5 秒 —— 而缩略图的循环只有 2.4 秒。
 * 结果是整个循环都停在入场最开头：前 20% 一片空白，到末尾才勉强推进来两三格，
 * 从没展示过这个布局成型后的样子。
 *
 * 几乎所有布局 / 动效类效果都带这组参数，所以这一条影响的是**绝大多数**卡片。
 *
 * `speed` 也在这里：把循环速度推到最大只会让动画快到看不清，不会让效果更明显。
 */
const TIME_PARAM =
  /^(inSec|outSec|holdSec|delay|delaySec|stagger|inStagger|moveSec|slideSec|pullSec|dropSec|showSec|staySec|speed|fps|interval|period|cycle|loopSec|durationSec)$/i

/**
 * 「往哪一端推才是效果更明显」。
 *
 * 原来的规则是「推向离默认值更远的那一端」，它隐含一个假设：**默认值是中性的**
 * （效果不生效，所以远端一定是「生效」）。对 `amount` 默认 0、范围 0..1 这种成立，
 * 但对**默认值本来就在中间**的参数就反了 —— 比如 `amount` 默认 0.7、范围 0..1，
 * 远端是 min=0，于是演示动画变成「把效果关掉再打开」，而封面取的正是动画中点
 * （`paintEffectPoster` 用 `mid`），也就是**效果最淡的那一帧**。
 * 面板上看到的就是「这个效果好像没什么变化」。
 *
 * 所以要按语义判方向。判不出来的才退回原规则。
 */
const STRONGER_AT_MAX =
  /^(amount|intensity|opacity|strength|size|blur|glow|spread|gain|bloom|radius|width|height|contrast|saturation|vibrance|exposure|highlights|shadowAlpha|feather|density|depth|tilt|angle|distance|offset)$/i
/** 阈值类：值越**小**，被选中的区域越多、效果越明显 */
const STRONGER_AT_MIN = /^(threshold|cut|clip|floor|tolerance|softness)$/i

const autoDemoCache = new Map<string, Record<string, number> | null>()

function autoDemoParams(asset: EffectAssetDef): Record<string, number> | null {
  const id = asset.id
  const hand = DEMO_PARAMS[id]
  if (hand) return hand
  const cached = autoDemoCache.get(id)
  if (cached !== undefined) return cached
  let out: Record<string, number> | null = null
  try {
    const controls = effectControls(asset)
    /**
     * **自带时间动画的效果一律不推参数。**
     *
     * 这套自动推导的设计意图写在上面：给「本身不吃 progress 和 time」的基础效果
     * （裁剪 / 遮罩 / 调色 / 滤镜 / 样式 / 抠像）造一段演示动画，否则录 60 帧会得到
     * 60 帧一模一样的画面。
     *
     * 但它被无差别用在了**所有** 502 个效果上，包括布局类（`fx-split-*`）——
     * 而那些恰恰是最吃 time 的：它们的动画就是「逐格推入 → 标题出现」，
     * 参数是精心配好的。往它们身上推参数的后果，拿真实素材出图看得很清楚：
     * `titleSize` 默认 28、量程 10..160 被推到 **107**，标题文字糊满整个缩略图；
     * 入场时长被推到 5 秒、逐格错开推到 2.45 秒，整轮循环都停在入场最开头。
     *
     * 判据：**参数表里出现时间 / 节奏参数** = 这个效果自带时间动画 = 不要动它的参数，
     * 让它按自己的节奏演。这比按 id 前缀或 category 列名单可靠 ——
     * 新增效果只要声明了 inSec 之类就自动归到这一边。
     */
    if (controls.some((def) => TIME_PARAM.test(def.key))) {
      autoDemoCache.set(id, null)
      return null
    }
    const picked: Record<string, number> = {}
    for (const def of controls) {
      // 只有 range 是连续数值，其它（color/text/toggle/select/image）动了没有演示意义
      if (def.type !== 'range') continue
      if (STRUCTURAL_PARAM.test(def.key)) continue
      // 时间 / 节奏参数保持效果自己的默认节奏，见 TIME_PARAM 的说明
      if (TIME_PARAM.test(def.key)) continue
      // 单位是秒的一律按时间参数处理（有些键名没在名单里，但标了 unit）
      if (typeof def.unit === 'string' && /秒|sec|s$/i.test(def.unit)) continue
      const min = typeof def.min === 'number' ? def.min : null
      const max = typeof def.max === 'number' ? def.max : null
      if (min === null || max === null || max <= min) continue
      const base = typeof def.default === 'number' ? def.default : min
      /**
       * 方向：先按参数名判「哪一端更明显」，判不出来才退回「离默认值更远的那一端」。
       * 见 {@link STRONGER_AT_MAX} 的说明 —— 这一步决定了封面是效果最浓还是最淡的那一帧。
       */
      const far = STRONGER_AT_MAX.test(def.key)
        ? max
        : STRONGER_AT_MIN.test(def.key)
          ? min
          : max - base >= base - min
            ? max
            : min
      const target = base + (far - base) * 0.6
      if (Math.abs(target - base) < (max - min) * 0.02) continue
      picked[def.key] = target
      // 一次最多演示 4 个参数：全动会糊成一团，看不出这个效果到底在干什么
      if (Object.keys(picked).length >= 4) break
    }
    out = Object.keys(picked).length ? picked : null
  } catch (error) {
    // 取不到参数定义不该让预览挂掉，退化成「没有演示动画」
    uiWarn('effect', '推导效果演示参数失败，该效果的预览可能是静态的', {
      id,
      detail: error instanceof Error ? error.message : String(error)
    })
    out = null
  }
  autoDemoCache.set(id, out)
  return out
}

/**
 * path：素材文件（人脸类效果要拿它去识别五官）；
 * face：这张图里最大那张脸的 478 个点（源画面归一化），undefined = 还没识别，null = 没有脸。
 */
type Src = { bitmap: ImageBitmap; w: number; h: number; path?: string; face?: Float32Array | null }
export type EffectSources = { multi: Src[]; single: Src[] }

let sourcesPromise: Promise<EffectSources> | null = null
let cachePromise: Promise<Map<string, string>> | null = null
let workCanvas: HTMLCanvasElement | null = null
let lookupImage: ImageBitmap | null = null
const jobs = new Map<string, Promise<string | null>>()

/** 面板上没有轨道：素材位（并列句的每个词、遮罩图…）填这个记号 + 序号，按序号取演示素材 */
const DEMO_MATERIAL = 'kb-demo-material:'
let demoMaterials: Src[] = []

function previewImage(path: string): CanvasImageSource | null {
  if (path.startsWith(DEMO_MATERIAL)) return demoMaterials[Number(path.slice(DEMO_MATERIAL.length))]?.bitmap ?? null
  return lookupImage
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value
}

function work(): HTMLCanvasElement {
  if (!workCanvas) workCanvas = document.createElement('canvas')
  return workCanvas
}

async function cacheFiles(): Promise<Map<string, string>> {
  if (!cachePromise) {
    cachePromise = window.desktop
      .transitionPreviewList()
      .then((entries) => new Map(entries.map((entry) => [entry.id, entry.path])))
      .catch((error: unknown) => {
        uiFail('effect', '取效果预览缓存清单失败，每次都要重录', error)
        return new Map<string, string>()
      })
  }
  return cachePromise
}

/** 加载两池素材（多轨 / 其它） */
export async function loadEffectSources(): Promise<EffectSources> {
  if (!sourcesPromise) {
    sourcesPromise = (async () => {
      const paths = await window.desktop.effectPreviewSources().catch((error: unknown) => {
        uiFail('effect', '取效果预览素材路径失败', error)
        return { multi: [] as string[], single: [] as string[] }
      })
      const load = async (list: string[], limit: number, label: string): Promise<Src[]> => {
        const out: Src[] = []
        const failed: string[] = []
        for (const path of list.slice(0, limit)) {
          try {
            const response = await fetch(window.desktop.toMediaUrl(path))
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            const blob = await response.blob()
            const bitmap = await createImageBitmap(blob)
            out.push({ bitmap, w: bitmap.width, h: bitmap.height, path })
          } catch (error) {
            // 单张失败跳过 —— 但要能看出是哪张、为什么，否则「预览图不对」无从查
            failed.push(path)
            previewLog.debug('ui:effect', `${label} 素材加载失败，已跳过`, {
              path,
              detail: error instanceof Error ? error.message : String(error)
            })
          }
        }
        if (failed.length) {
          uiWarn('effect', `${label} 有 ${failed.length} 张素材加载失败`, {
            成功: out.length,
            失败: failed.slice(0, 5)
          })
        }
        return out
      }
      const multi = await load(paths.multi, 8, '多轨')
      const single = await load(paths.single, 2, '单层')
      if (multi.length === 0 && single.length === 0) {
        previewLog.log('effect-preview', 'warn', '效果预览素材为空', {
          multiPaths: paths.multi?.length ?? 0,
          singlePaths: paths.single?.length ?? 0,
          firstMulti: paths.multi?.[0] ?? null,
          firstSingle: paths.single?.[0] ?? null
        })
      } else {
        uiAction('effect', '效果预览素材已加载', {
          多轨: multi.length,
          单层: single.length,
          多轨退回单层: multi.length === 0,
          单层退回多轨: single.length === 0
        })
      }
      return {
        multi: multi.length > 0 ? multi : single,
        single: single.length > 0 ? single : multi
      }
    })()
  }
  return sourcesPromise
}

let faceDemoPromise: Promise<void> | null = null

/**
 * 人脸类效果（美颜 / 变形）的示例脸：单层素材池的前两张各识别一次五官（主进程推理线程，一张几十毫秒），
 * 找到一张有脸的就够。人脸类卡片的封面、悬停预览、录制都等它；都没有脸就画示意图。
 */
export function loadFaceDemo(): Promise<void> {
  if (!faceDemoPromise) {
    faceDemoPromise = (async () => {
      const srcs = await loadEffectSources()
      for (const src of srcs.single.slice(0, 2)) {
        if (!src.path || src.face !== undefined) continue
        try {
          const res = await window.desktop.faceMeshImage(src.path)
          src.face = res.ok && res.pts ? Float32Array.from(res.pts) : null
          if (!res.ok) uiWarn('effect', '示例图识别五官失败，人脸类效果的卡片用示意图', { path: src.path, detail: res.message })
        } catch (error) {
          src.face = null
          uiWarn('effect', '示例图识别五官失败，人脸类效果的卡片用示意图', { path: src.path, detail: error instanceof Error ? error.message : String(error) })
        }
        if (src.face) break
      }
    })()
  }
  return faceDemoPromise
}

/** 示例图的五官点换到「铺满 w × h、居中裁切」之后的画框坐标（和 drawCover 同一套裁切） */
function coverFace(src: Src, face: Float32Array, w: number, h: number): Float32Array {
  const scale = Math.max(w / Math.max(1, src.w), h / Math.max(1, src.h))
  const dw = src.w * scale
  const dh = src.h * scale
  const ox = (w - dw) / 2
  const oy = (h - dh) / 2
  const out = new Float32Array(face.length)
  for (let i = 0; i < face.length; i += 2) {
    out[i] = (ox + face[i] * dw) / w
    out[i + 1] = (oy + face[i + 1] * dh) / h
  }
  return out
}

/**
 * 多轨分屏效果需要几张素材：网格类由 id 里的数字决定（2d/3h/4/6/9…），
 * 条格/百叶类固定给 6 张，其余 4 张；素材不够时循环复用。
 */
function sourceCountFor(id: string): number {
  // 布局要几路素材只有布局自己知道。以前这里按 id 里的数字猜，会猜错：
  // `fx-split-head-march-rtl2` 的「2」是「顶部两张卡」，实际要 3 路，猜 2 路就永远空一格。
  const exact = splitSourceCount(id)
  if (exact > 0) return exact
  const short = id.replace(/^fx-split-/, '')
  const digits = /(\d+)/.exec(short)
  if (digits) {
    const n = Number.parseInt(digits[1] as string, 10)
    if (Number.isFinite(n) && n >= 2) return Math.min(9, n)
  }
  if (
    /strips|blinds|venetian|accordion|mosaic|cascade|filmstrip|columns|cluster|magazine|zigzag|splinter|leanbars|ribbon|comic|fan/.test(
      short
    )
  ) {
    return 6
  }
  return 4
}

/** 多轨效果：按 id 稳定取素材（不够就循环复用），保证格数够填满 */
function pickMulti(id: string, list: Src[], count: number): Src[] {
  const out: Src[] = []
  if (list.length === 0) return out
  let seed = 0
  for (let i = 0; i < id.length; i += 1) seed = (seed * 31 + id.charCodeAt(i)) >>> 0
  for (let i = 0; i < Math.max(1, count); i += 1) {
    out.push(list[(seed + i * 3) % list.length] as Src)
  }
  return out
}

function drawCover(
  target: CanvasRenderingContext2D,
  src: Src,
  box: { x: number; y: number; w: number; h: number }
): void {
  const scale = Math.max(box.w / Math.max(1, src.w), box.h / Math.max(1, src.h))
  const dw = src.w * scale
  const dh = src.h * scale
  target.drawImage(src.bitmap, box.x + (box.w - dw) / 2, box.y + (box.h - dh) / 2, dw, dh)
}

/**
 * 预览区间：三段式效果（入场 0 → 展示 1 → 出场 0）若从 progress=0 播，
 * 开头那段看着就是纯素材没效果。按效果自己的入场/出场占比，只在效果已生效的区间里循环。
 */
/**
 * 循环区间末尾一律留出的余量。
 *
 * 很多效果在片段最后一小段是「淡出」：淡入淡出、时钟擦除、对角擦除这类是**设计**
 * （它们就该收尾到透明），而动效类（抖动 / 漂浮 / 呼吸缩放 / 弹入…）的显式分支里
 * 也乘了一层 `phase.outT`。缩略图是 0→1 **循环**播的，播到那一段就是一帧全透明 ——
 * 于是每轮末尾闪一次黑，看起来像「缩略图动画坏了」。
 *
 * 缩略图要展示的是效果的典型状态，不是它的透明尾巴，所以统一躲开最后这一段。
 * 只影响预览取样，不碰时间线与导出。
 */
const PREVIEW_TAIL_GUARD = 0.08

export function previewRange(id: string): { from: number; to: number } {
  const asset = effectAssetById(id)
  const values = asset ? mergeEffectParams(asset) : {}
  const inRatio = typeof values.inRatio === 'number' ? values.inRatio : 0
  const outRatio = typeof values.outRatio === 'number' ? values.outRatio : 0
  const from = Math.min(0.45, Math.max(0, inRatio * 0.35))
  const to = 1 - Math.max(PREVIEW_TAIL_GUARD, Math.min(0.45, outRatio * 0.35))
  return to > from + 0.2 ? { from, to } : { from: 0, to: 1 - PREVIEW_TAIL_GUARD }
}

/** 分屏 / 排版缩略图按这个画幅高度的坐标系画（成片常用的 1080p），见 paintEffectFrame */
const SPLIT_PREVIEW_REF_H = 1080

/** 用真实素材画某个效果的一帧（progress 0..1，time 秒） */
export function paintEffectFrame(
  dest: CanvasRenderingContext2D,
  id: string,
  w: number,
  h: number,
  progress: number,
  time: number,
  duration: number,
  srcs: EffectSources
): boolean {
  const asset = effectAssetById(id)
  const pool = id.startsWith('fx-split-') ? srcs.multi : srcs.single
  if (!asset || pool.length === 0) return false
  const box = { x: 0, y: 0, w, h }
  // 参数型效果：演示值按 0→1→0 三角形动起来（封面取中点时正好是满强度）
  const values: Record<string, number | string | boolean> = { ...mergeEffectParams(asset) }
  // 要五官点的（人脸分类 + 跟踪里的人脸贴纸 / 气泡 / 多人打码 / 跟脸构图）：示例图里没有脸就画示意图
  const face = FACE_MESH_IDS.has(id)
  const faceSrc = face ? pool.find((src) => src.face) : undefined
  if (face) {
    if (!faceSrc?.face) {
      paintEffectThumb(dest, id, w, h)
      return true
    }
    // 人脸分类：从「不做」到默认强度再回去（看得出前后对比）；跟踪那几款自己有时间动画，不拧参数
    if (id === LIVE_LIP_ID) {
      // 素材库没有时间线声音，演示手动张合与收圆。
      values.drive = 'manual'
      values.opening = Math.sin(progress * Math.PI * 5) ** 2
      values.rounding = Math.sin(progress * Math.PI * 4)
    } else if (FACE_IDS.has(id)) {
      const k = 1 - Math.abs(2 * clamp01(progress) - 1)
      for (const def of asset.params) {
        if (def.type === 'range' && typeof values[def.key] === 'number') values[def.key] = (values[def.key] as number) * k
      }
    }
  }
  const demo = face ? null : autoDemoParams(asset)
  if (demo) {
    const k = 1 - Math.abs(2 * clamp01(progress) - 1)
    for (const [key, target] of Object.entries(demo)) {
      const neutral = typeof values[key] === 'number' ? (values[key] as number) : 0
      values[key] = neutral + (target - neutral) * k
    }
  }
  dest.setTransform(1, 0, 0, 1, 0, 0)
  dest.clearRect(0, 0, w, h)
  // 铺一层中性背景：遮罩/裁剪/对镜类效果会留透明区域，避免看着像黑屏
  const backdrop = dest.createLinearGradient(0, 0, 0, h)
  backdrop.addColorStop(0, '#1b2130')
  backdrop.addColorStop(1, '#11151f')
  dest.fillStyle = backdrop
  dest.fillRect(0, 0, w, h)
  try {
    if (id.startsWith('fx-split-')) {
      const picked = pickMulti(id, pool, sourceCountFor(id))
      const list: SplitPaintSource[] = []
      for (let i = 0; i < picked.length; i += 1) {
        const src = picked[i] as Src
        list.push({
          opacity: 1,
          srcW: src.w,
          srcH: src.h,
          lane: i + 1,
          kind: 'media',
          /**
           * 这里必须是 time，不能是 0。
           *
           * 「错开推入」这一类（named / march / turn / multi-* 等 pushIn 生成的布局）
           * 在 paintSplitLayout 里属于 traveling 格子，它的入场时钟走的是 `item.localSec`
           * 而不是 `time`（split.ts 里 `const age = layoutClock ? time : (item.localSec ?? time)`）。
           * 之前这里恒传 0，于是 `raw = (0 - delay*stagger) / inSec`：
           * 第 0 格停在完全出画的位置，第 1 格及之后 raw<0 直接被 `continue` 跳过 ——
           * 整个卡片家族只剩一层背景色，看起来就是「这些效果压根没有动画」。
           * 真实引擎里传的是片段内已播秒数，预览的等价物就是 time。
           */
          localSec: time,
          /**
           * `startSec` 只用于排序（split.ts 里几处 sort 按它定叠放次序），
           * 不参与入场计时 —— 计时走的是上面的 `localSec` 配 `stagger`。
           * 给个小间隔保持稳定次序即可，原来的 0.4 秒没有意义。
           */
          startSec: i * 0.05,
          /**
           * 标签是**会画在缩略图上**的。
           *
           * 原来传 `素材 ${i+1}`，于是「侧图大标题」「四格顶栏错开」这类带标题栏的布局
           * 在面板上显示的是「素材 2」「素材 3」—— 竖排挤在一起，既不好看也没有信息。
           * 换成一组像真实文案的短词，用户才看得出这个布局是用来放什么的。
           */
          label: DEMO_LABELS[i % DEMO_LABELS.length],
          paint: (ctx, b) => drawCover(ctx, src, b)
        })
      }
      /**
       * 缩略图专用的节奏收紧。
       *
       * 布局类效果的默认节奏是给**真实片段**（5~10 秒）定的：入场 0.6 秒、逐格错开
       * 0.12 秒，放到 6 格以上再算上出场，轻松占掉两三秒。而缩略图只有
       * {@link LOOP_SECONDS} 秒一轮，照默认节奏走，整轮都在入场，从没出现过布局成型的样子 ——
       * 用户看到的就是「前半段空白、末尾勉强推进来几格」。
       *
       * 所以这里把节奏压到「循环前 1/3 完成入场，后 2/3 展示成型的布局」。
       * 只影响预览取样，不碰效果自己的默认值（那是给成片用的）。
       */
      const cells = Math.max(1, list.length)
      const entryBudget = LOOP_SECONDS / 3
      const previewStagger = Math.min(0.14, (entryBudget * 0.55) / cells)
      const params = {
        ...values,
        inSec: Math.max(0.18, entryBudget - previewStagger * (cells - 1)),
        stagger: previewStagger,
        inStagger: previewStagger,
        // 出场留在循环之外：`previewRange` 已经躲开末尾，这里不让它提前淡出
        outSec: 0,
        holdSec: LOOP_SECONDS,
        // 引擎会把 beats 合并进 params，这里同样处理，卡点类多轨效果才会动
        beats: SYNTH_BEATS
      } as unknown as Parameters<typeof paintSplitLayout>[4]
      /**
       * 按成片画幅（高 1080）的坐标系画，再整体缩到缩略图上。
       *
       * 分屏 / 排版的标题字号、标题边距、格子间距这些参数是**像素值**（标题字号默认 28），
       * 是按成片画幅定的；一些标题条还有固定的最小宽高（如 28~80px）。
       * 直接按缩略图尺寸（宽 200 来像素）画，28px 的字比一个格子还宽，标题盖满整张缩略图。
       * 用变换缩放而不是先画大图再缩：像素量不变，悬停动画的开销和原来一样。只改预览，成片不受影响。
       */
      const refH = SPLIT_PREVIEW_REF_H
      const refW = Math.max(1, Math.round((w * refH) / Math.max(1, h)))
      dest.save()
      dest.setTransform(w / refW, 0, 0, h / refH, 0, 0)
      try {
        paintSplitLayout(dest, refW, refH, id, params, list, progress, time, duration)
      } finally {
        dest.restore()
      }
      return true
    }
    // 单层效果：只用池子里的第一张（人脸类用有脸的那张）
    const first = (faceSrc ?? pool[0]) as Src
    const canvas = work()
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    const wctx = canvas.getContext('2d')
    if (!wctx) return false
    const slots = asset.params.filter(isMaterialSlot)
    demoMaterials = pickMulti(id, srcs.multi, slots.length)
    slots.forEach((spec, i) => {
      values[spec.key] = DEMO_MATERIAL + i
    })
    lookupImage = first.bitmap
    // 引擎每帧合成前会挂上它自己的查找表，所以每次画之前都重新挂
    setEffectImageLookup(previewImage)
    const faceMesh = faceSrc?.face ? { pts: coverFace(faceSrc, faceSrc.face, w, h), weight: 1 } : undefined
    const effects = [{ id, params: values, progress, time, duration, beats: SYNTH_BEATS, ...(faceMesh ? { faceMesh } : {}) }]
    blitWithEffects(dest, canvas, wctx, box, 1, effects, (ctx, b) => drawCover(ctx, first, b))
    return true
  } catch (error) {
    previewLog.log('effect-preview', 'warn', '效果预览渲染失败', {
      id,
      message: error instanceof Error ? error.message : String(error)
    })
    return false
  } finally {
    lookupImage = null
    demoMaterials = []
  }
}

/**
 * 封面候选取样点（循环区间内的相对位置）。
 *
 * 中点排第一位：它对绝大多数效果都是对的（演示值在那里满档），打平时优先用它，
 * 也和悬停动画衔接得最顺。其余几个覆盖两类「中点抓不到」的情形：
 * 效果集中在开头一瞬（白闪 / 闪白 / 金句闪），以及**周期性**效果
 * （心跳 / 呼吸变焦 / RGB 故障闪）—— 后者的中点可能正好落在周期谷底，
 * 拿真实帧量到过封面强度 0.0 而峰值 36.8。
 */
const POSTER_PICKS = [0.5, 0.06, 0.2, 0.35, 0.65, 0.85]

/**
 * 自带时间动画的效果，封面取动画**后段**的这个位置。
 *
 * 这类效果（布局 / 入场 / 标题）的动画是「从无到有」：前段元素还在画外、标题还没出，
 * 后段才是布局成型、该有的都在位的样子。封面要展示的是后者。
 *
 * 不能沿用「相对纯素材差异最大」那套判据 —— 对从无到有的动画，**最空的那一帧
 * 差异最大**（满屏背景色 vs 铺满的素材），于是封面正好挑中半成品。
 * 拿真实素材出图看得很清楚：四格顶栏错开的封面停在「只推进来一格」的状态。
 *
 * 取 0.62 而不是 1.0：末尾可能已经开始出场（见 {@link PREVIEW_TAIL_GUARD}），
 * 而 {@link previewRange} 收紧后 0.62 稳定落在「入场已完成、出场还没开始」的展示期。
 */
const POSTER_SETTLED = 0.62

/**
 * 并列句排版（category list）的封面位置：词是陆续出来的，最后一个词在效果条一半处才出现、
 * 之后还要打字 / 滑入落位，0.62 时托盘、打字列表的最后一项还没写完。取后段的整版停留期。
 */
const POSTER_LIST = 0.85

/**
 * 入场类效果的封面候选：**运动进行中**的几个位置。
 *
 * 自带时间动画的效果其实分两种，落位之后的样子完全不同：
 *
 * - **布局类**（分屏 / 标题栏）：落位后画面有结构（多格、标题），取 {@link POSTER_SETTLED} 就对。
 * - **入场类**（滑入 / 弹入 / 翻转 / 擦除，约 40 个）：落位后画面**就等于原素材** ——
 *   拿真实素材量过，`fx-slidein` 在 0.25~0.75 处和纯素材差异**恒为 0**。
 *   封面取落位后，面板上这一排卡片全是同一张原图，分不出哪个是滑入哪个是弹入。
 *
 * 两者靠运行时量一下就能分开（见 {@link paintEffectPoster}）：落位那一帧和纯素材差异
 * 接近 0 的就是入场类，改从这几个候选里挑一帧运动中的姿态。
 */
const POSTER_ENTERING = [0.22, 0.14, 0.3, 0.08]

/** 入场类封面想要的「差异量」：能看见元素、又看得出它还在运动。0..255 尺度。 */
const ENTERING_TARGET = 28
/** 低于这个平均差就认为「和原素材没区别」。 */
const SETTLED_FLAT = 2

const ownTimelineCache = new Map<string, boolean>()

/**
 * 这个效果自带时间动画吗（动画来自 progress/time，而不是靠改参数演示）。
 *
 * 判据和 {@link autoDemoParams} 一致：参数表里出现时间 / 节奏参数就算。
 */
function hasOwnTimeline(asset: EffectAssetDef): boolean {
  const cached = ownTimelineCache.get(asset.id)
  if (cached !== undefined) return cached
  let own = false
  try {
    own = effectControls(asset).some((def) => TIME_PARAM.test(def.key))
  } catch {
    own = false
  }
  ownTimelineCache.set(asset.id, own)
  return own
}

/**
 * 一帧的「内容量」，用来比较两帧差多少。每 4 像素取 1 个 —— 挑帧不需要精确，省 3/4 时间。
 *
 * 三通道分别累加而不是只算亮度：黑白 / 饱和度 / 保留单色这类效果几乎不动亮度，
 * 只看亮度的话它们的所有候选帧得分都一样，封面就退化回固定取中点了。
 */
function frameEnergy(data: Uint8ClampedArray): [number, number, number] {
  let r = 0
  let g = 0
  let b = 0
  for (let i = 0; i < data.length; i += 16) {
    r += data[i]
    g += data[i + 1]
    b += data[i + 2]
  }
  return [r, g, b]
}

function energyGap(a: [number, number, number], b: [number, number, number]): number {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])
}

/**
 * 纯素材基线：和 `paintEffectFrame` 用同一套背景与 drawCover，但不施任何效果。
 *
 * 挑封面必须以它为参照。用「和中点的差」当判据是错的：擦除类效果的中点是半擦开，
 * 而全擦开那一帧「和中点差得最多」—— 于是封面会挑出一张**空白**画面。
 */
function paintBaseline(ctx: CanvasRenderingContext2D, id: string, srcs: EffectSources): boolean {
  const w = ctx.canvas.width
  const h = ctx.canvas.height
  const pool = id.startsWith('fx-split-') ? srcs.multi : srcs.single
  const src = pool[0]
  if (!src) return false
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, w, h)
  const backdrop = ctx.createLinearGradient(0, 0, 0, h)
  backdrop.addColorStop(0, '#1b2130')
  backdrop.addColorStop(1, '#11151f')
  ctx.fillStyle = backdrop
  ctx.fillRect(0, 0, w, h)
  drawCover(ctx, src, { x: 0, y: 0, w, h })
  return true
}

/**
 * 静态封面 = 动画里**最能看出这个效果**的那一帧。
 *
 * ## 为什么不是固定取中点
 *
 * 原来固定取循环区间中点。对匀速动画没问题，但对两类效果就抓瞎：
 *
 * - **瞬时闪光**（白闪冲击 / 闪白 / 金句闪 / RGB 故障闪）：闪光只占开头几帧，
 *   中点必然是「已经闪完」的原始画面 —— 封面上完全看不出这是个闪光效果。
 *   拿真实帧量过：`fx-whitehit` 在 p=0 处强度 112，p=0.5 处是 **0**。
 * - **参数型效果**：演示值按 0→1→0 三角形插值，中点是演示值满档 ——
 *   这一半是对的，前提是演示值指向「效果更强」（见 {@link STRONGER_AT_MAX}）。
 *
 * 所以改成：先按几个候选取样点各画一帧、量一下「和纯素材差多少」，
 * 再把差得最多的那一帧留在画布上。中点排在候选列表第一位 ——
 * 打平时优先用它，保持和悬停动画的衔接。
 *
 * 代价是封面从 1 次渲染变成最多 10 次。可以接受：封面只在卡片**进入可视区时**
 * 画一次（`EffectThumb` 有 IntersectionObserver 门控），一屏也就二十来张。
 */
export function paintEffectPoster(
  ctx: CanvasRenderingContext2D,
  id: string,
  srcs: EffectSources
): void {
  const w = ctx.canvas.width
  const h = ctx.canvas.height
  const range = previewRange(id)
  const at = (u: number): number => range.from + (range.to - range.from) * u

  /**
   * 自带时间动画的效果不挑帧，直接取展示期那一帧。
   *
   * 既更快（省 6 次整管线渲染），也更可预测 —— 「布局成型后的样子」是确定的位置，
   * 不需要靠像素统计去猜。挑帧只留给参数型效果（它们的动画是演示值 0→1→0，
   * 峰值在哪要量才知道）。
   */
  const asset = effectAssetById(id)
  if (asset && hasOwnTimeline(asset)) {
    /** 采样数：`frameEnergy` 每 16 字节取一个像素、累加三通道。用来把 gap 折回 0..255 */
    const samples = Math.max(1, Math.ceil((w * h * 4) / 16)) * 3
    // 并列句 / 网感是「分阶段成型」的效果：元素陆续出来，取后段的展示期当封面；
    // 托盘这种半透明的整体差异很小，不能走下面「入场类」的改挑
    const staged = asset.category === 'list' || asset.category === 'wanggan' || asset.category === 'talk' || asset.category === 'eb1' || asset.category === 'eb2'
    let base: [number, number, number] | null = null
    if (!staged && paintBaseline(ctx, id, srcs)) {
      try {
        base = frameEnergy(ctx.getImageData(0, 0, w, h).data)
      } catch {
        base = null
      }
    }
    const settled = at(staged ? POSTER_LIST : POSTER_SETTLED)
    if (!paintEffectFrame(ctx, id, w, h, settled, settled * LOOP_SECONDS, LOOP_SECONDS, srcs)) {
      const pool0 = id.startsWith('fx-split-') ? srcs.multi : srcs.single
      if (pool0.length > 0) drawCover(ctx, pool0[0] as Src, { x: 0, y: 0, w, h })
      else paintEffectThumb(ctx, id, w, h)
      return
    }
    if (!base) return
    let settledDiff: number
    try {
      settledDiff = energyGap(frameEnergy(ctx.getImageData(0, 0, w, h).data), base) / samples
    } catch {
      return
    }
    // 落位后和原素材有区别（布局类）→ 就用这一帧
    if (settledDiff >= SETTLED_FLAT) return

    /**
     * 落位后等于原素材（入场类）→ 改挑一帧「运动进行中」的姿态。
     * 目标是差异接近 {@link ENTERING_TARGET}：太小看不出动过，太大是元素还在画外。
     */
    let bestP = settled
    let bestScore = Number.POSITIVE_INFINITY
    for (const u of POSTER_ENTERING) {
      const p = at(u)
      if (!paintEffectFrame(ctx, id, w, h, p, p * LOOP_SECONDS, LOOP_SECONDS, srcs)) break
      let diff: number
      try {
        diff = energyGap(frameEnergy(ctx.getImageData(0, 0, w, h).data), base) / samples
      } catch {
        break
      }
      const score = Math.abs(diff - ENTERING_TARGET)
      if (score < bestScore) {
        bestScore = score
        bestP = p
      }
    }
    paintEffectFrame(ctx, id, w, h, bestP, bestP * LOOP_SECONDS, LOOP_SECONDS, srcs)
    return
  }

  let baseEnergy: [number, number, number] | null = null
  if (paintBaseline(ctx, id, srcs)) {
    try {
      baseEnergy = frameEnergy(ctx.getImageData(0, 0, w, h).data)
    } catch {
      // 取不到像素（跨源之类）就不挑帧，直接用中点
      baseEnergy = null
    }
  }

  let bestU = 0.5
  let bestScore = -1
  let painted = false
  for (const u of POSTER_PICKS) {
    const progress = at(u)
    if (!paintEffectFrame(ctx, id, w, h, progress, progress * LOOP_SECONDS, LOOP_SECONDS, srcs)) break
    painted = true
    if (baseEnergy === null) break
    let score: number
    try {
      score = energyGap(frameEnergy(ctx.getImageData(0, 0, w, h).data), baseEnergy)
    } catch {
      break
    }
    // 严格大于：打平时保留更早的候选，也就是中点优先
    if (score > bestScore) {
      bestScore = score
      bestU = u
    }
  }

  if (painted) {
    const progress = at(bestU)
    paintEffectFrame(ctx, id, w, h, progress, progress * LOOP_SECONDS, LOOP_SECONDS, srcs)
    return
  }

  const pool = id.startsWith('fx-split-') ? srcs.multi : srcs.single
  if (pool.length > 0) {
    drawCover(ctx, pool[0] as Src, { x: 0, y: 0, w, h })
    return
  }
  // 素材没拿到：至少显示引擎自带缩略图，别留一片黑
  paintEffectThumb(ctx, id, w, h)
}

/** 录制完成前：在卡片 canvas 上按真实时间循环播放（同一套渲染） */
export function startEffectPreviewLoop(id: string, canvas: HTMLCanvasElement): () => void {
  let alive = true
  let frame = 0
  let srcs: EffectSources = { multi: [], single: [] }
  const started = performance.now()
  const range = previewRange(id)
  const tick = (): void => {
    if (!alive) return
    const seconds = ((performance.now() - started) / 1000) % LOOP_SECONDS
    const ctx = canvas.getContext('2d')
    if (ctx) {
      const progress = range.from + (range.to - range.from) * (seconds / LOOP_SECONDS)
      paintEffectFrame(ctx, id, canvas.width, canvas.height, progress, seconds, LOOP_SECONDS, srcs)
    }
    frame = requestAnimationFrame(tick)
  }
  void loadEffectSources().then((next) => {
    srcs = next
  })
  if (FACE_MESH_IDS.has(id)) void loadFaceDemo()
  frame = requestAnimationFrame(tick)
  return () => {
    alive = false
    cancelAnimationFrame(frame)
  }
}

function pickMime(): string {
  const options = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
  for (const type of options) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) return type
  }
  return 'video/webm'
}

async function recordEffect(id: string, srcs: EffectSources): Promise<string | null> {
  const startedAt = performance.now()
  const canvas = document.createElement('canvas')
  canvas.width = PREVIEW_W
  canvas.height = PREVIEW_H
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    uiWarn('effect', '拿不到 2d 上下文，无法录制效果预览', { id })
    return null
  }
  const stream = canvas.captureStream(0)
  const track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined
  if (!track) {
    uiWarn('effect', 'captureStream 没给出视频轨，无法录制效果预览', { id })
    return null
  }
  const chunks: BlobPart[] = []
  const mimeType = pickMime()
  let recorder: MediaRecorder
  try {
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_000_000 })
  } catch (error) {
    uiFail('effect', 'MediaRecorder 创建失败，效果预览无法缓存', error, { id, mimeType })
    for (const item of stream.getTracks()) item.stop()
    return null
  }
  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data)
  }
  recorder.onerror = (event) => {
    uiFail('effect', '效果预览录制出错', (event as unknown as { error?: unknown }).error, { id })
  }
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve()
  })
  const range = previewRange(id)
  recorder.start()
  // 有多少帧真的画出来了：paintEffectFrame 返回 false 说明这一帧是空的
  let painted = 0
  try {
    for (let i = 0; i < REC_FRAMES; i += 1) {
      const u = i / (REC_FRAMES - 1)
      const progress = range.from + (range.to - range.from) * u
      if (paintEffectFrame(ctx, id, PREVIEW_W, PREVIEW_H, progress, progress * LOOP_SECONDS, LOOP_SECONDS, srcs)) {
        painted += 1
      }
      track.requestFrame()
      await new Promise((resolve) => window.setTimeout(resolve, 1000 / REC_FPS))
    }
  } catch (error) {
    uiFail('effect', '效果预览逐帧渲染异常', error, { id, 已画帧: painted })
  } finally {
    if (recorder.state !== 'inactive') recorder.stop()
  }
  await stopped
  for (const item of stream.getTracks()) item.stop()
  if (painted === 0) {
    // 一帧都没画出来 → 缓存下去会得到一段纯背景视频，看起来「效果没生效」
    uiWarn('effect', '所有帧都没渲染成功，不写缓存', { id, 计划帧: REC_FRAMES })
    return null
  }
  if (painted < REC_FRAMES) {
    uiWarn('effect', '部分帧渲染失败，预览可能不完整', { id, 成功帧: painted, 计划帧: REC_FRAMES })
  }
  const blob = new Blob(chunks, { type: 'video/webm' })
  if (blob.size <= 0) {
    uiWarn('effect', '录出来是空的（0 字节），不写缓存', { id, 数据块数: chunks.length, mimeType })
    return null
  }
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const path = await window.desktop.transitionPreviewWrite(id, bytes).catch((error: unknown) => {
    uiFail('effect', '效果预览写入失败', error, { id, 字节: bytes.length })
    return ''
  })
  if (!path) return null
  uiAction('effect', '效果预览已录制并缓存', {
    id,
    KB: Math.round(bytes.length / 1024),
    成功帧: painted,
    耗时ms: Math.round(performance.now() - startedAt)
  })
  const files = await cacheFiles()
  files.set(id, path)
  return window.desktop.toMediaUrl(path)
}

/** 拿到某个效果的预览视频地址（已缓存直接返回，否则现场录一轮，同一 id 只录一次） */
export async function ensureEffectPreview(id: string): Promise<string | null> {
  const files = await cacheFiles()
  const cached = files.get(id)
  if (cached) return window.desktop.toMediaUrl(cached)
  const running = jobs.get(id)
  if (running) return running
  const job = (async () => {
    const srcs = await loadEffectSources()
    // 人脸类：先等示例图识别完五官，不然录下来的是示意图（录好的小视频按 id 长期缓存）
    if (FACE_MESH_IDS.has(id)) await loadFaceDemo()
    // 文字遮罩（现代字体）：等随包字体注册完，不然录下来的一直是回退字体
    if (KNOCKOUT_IDS.has(id)) await effectFontsReady()
    const pool = id.startsWith('fx-split-') ? srcs.multi : srcs.single
    if (pool.length === 0) {
      // 素材池为空 → 效果卡片永远只有引擎自带色块缩略图
      previewLog.debug('ui:effect', '素材池为空，跳过录制', {
        id,
        是多轨: id.startsWith('fx-split-')
      })
      return null
    }
    return recordEffect(id, srcs)
  })().finally(() => jobs.delete(id))
  jobs.set(id, job)
  return job
}
