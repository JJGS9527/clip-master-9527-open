export type CanvasImageRequest = {
  prompt: string
  negative?: string
  /**
   * 产物落到当前工程缓存的哪个分类（见 shared/storage.ts）。默认 aiImage；
   * 故事板传 storyboard、封面传 cover —— 分开放用户在设置里才能按用途清理。
   */
  storageCategory?: 'aiImage' | 'storyboard' | 'cover' | 'learning'
  width?: number
  height?: number
  steps?: number
  cfgScale?: number
  seed?: number
  modelId?: string
  /** IP-Adapter 参考图（风格 / 主体一致，零训练） */
  referenceImage?: string
  /**
   * 参考图是调用方自动带上的（故事板挑的角色定妆图），不是用户点名要的：用不了 IP-Adapter 时跳过它照常出图，
   * 结果的 hint 里写明「这次没用上参考图、为什么」。不传 = 用户点名要的（画布的风格参考节点），用不了就报错。
   */
  referenceOptional?: boolean
  ipAdapterStrength?: number
  /** 风格 LoRA：目录 + 文件名（提示词内会自动加 <lora:名:权重>） */
  loraDir?: string
  loraModel?: string
  loraWeight?: number
  /** ControlNet 构图控制 */
  controlImage?: string
  controlNetPath?: string
  /**
   * 控制图是哪种（画布按上游「线稿 / 边缘」节点的提取方式填）：主进程按它挑对应的 ControlNet 文件
   * （canny 图配 canny 模型、深度图配 depth 模型）。不填 = 有哪个用哪个。
   */
  controlType?: ControlNetType
  controlStrength?: number
  /** Flux Kontext / 参考图编辑 */
  refImage?: string
  /**
   * 以这张图为底重绘（经典 img2img，CLI 的 -i/--init-img）。
   *
   * 和 refImage 的区别：refImage 是 Kontext / MiniMax-H3 那类**编辑模型**的参考图（-r），
   * 走的是模型自己的图像条件通道；initImage 是对所有模型都成立的「加噪再去噪」。
   * 调用方可以两个都传同一张图 —— 主进程按模型家族挑一条走，不会同时用。
   */
  initImage?: string
  /** img2img 保留原图的程度：0 = 几乎不变，1 = 几乎重画。CLI 默认 0.75 */
  strength?: number
  /**
   * 局部重绘的蒙版（灰度 PNG 路径）：**白 = 重绘，黑 = 保留**。
   *
   * 这个极性是实测确认的（不是照抄文档）：拿黑底 + 右下角白方块跑一次，
   * 出来的新内容正好落在白方块那一块，其余原样。和 A1111 的约定一致。
   *
   * 传了蒙版就必须同时有 initImage —— 蒙版是「在这张图的哪些地方重绘」，
   * 没有底图无从谈起。主进程会强制走 `-i` + `--mask`，
   * 即使模型属于 Kontext 这类平时走 `-r` 的编辑家族（实测 flux2 也吃这条路）。
   *
   * 蒙版边缘要软：硬边会在成品上留下可见的接缝，UI 侧用软笔刷解决。
   */
  maskImage?: string
  /** 前端生成一个 id 传进来，用它取消这次出图（不传则不可取消） */
  requestId?: string
  /**
   * 走哪条生成通道：
   * - `local`（默认）：每次起一个 sd-cli 进程。有按步进度和采样预览。
   * - `server`：常驻 sd-server，省掉每次约 1.5s 的模型加载，
   *   但**没有按步进度、也没有预览帧**（服务端不提供），且不支持
   *   IP-Adapter / ControlNet（它们的模型是服务端启动参数）。
   * - `cloud`：云端模型（千问 / 万相 / Z-Image / 可灵、豆包 Seedream、MiniMax image-01），
   *   见 main/cloudImage.ts。要同时给 `providerId`，`modelId` 不填用这家的默认出图模型。
   *   LoRA / ControlNet / IP-Adapter / 蒙版 / 透明背景这些本地专属的参数云端不认。
   */
  engine?: 'local' | 'server' | 'cloud'
  /** 云端出图的厂商（engine = 'cloud' 时必填） */
  providerId?: string
  /**
   * 云端出图的参考图（本地路径，按顺序 = 提示词里的「图1、图2」）。
   * 不给就用 refImage / initImage。主进程会统一转成 JPEG base64 再发（厂商大多不收带透明通道的 PNG）。
   */
  referenceImages?: string[]
  /**
   * 显式指定配套模型，覆盖按家族自动挑选的结果。
   *
   * 值是**相对模型目录的路径**（`<子目录>/<文件名>`，例如 `components/flux2_ae.safetensors`），
   * 由主进程拼成绝对路径 —— 渲染层不碰绝对路径，也不该知道模型目录在哪。
   *
   * 为什么需要手动指定：自动挑选是按文件名模式猜的，一个目录里放了同一角色的
   * 多个候选（比如两版 VAE、三个量化档的文本编码器）时，猜中的不一定是你想用的那个。
   */
  components?: Partial<Record<'vae' | 'llm' | 'llmVision' | 'clipL' | 'clipG' | 't5xxl', string>>
  /**
   * 一次出几张（引擎的 `-b/--batch-count`）。
   *
   * 为什么值得做：模型加载和条件编码在一次进程里只付一次。
   * 实测 256²/4 步：张量加载 2.93s，第一张采样 2.67s，**第二张只要 0.76s**。
   * 出 4 张走 batch 约 8s，拆成 4 次进程约 22s。
   */
  batchCount?: number
  /**
   * 采样中实时预览。
   *
   * - `proj`：把 latent 线性投影成小图，几乎不花时间，**不需要额外模型**（默认）
   * - `vae`：用真 VAE 解码，画面准但每个预览步都要付一次完整解码
   *   （256² 约 0.06s，1024² 按面积约 1s —— 20 步就是十几秒，所以不做默认）
   * - `tae`：需要 TAESD 模型；**没有 TAESD 时引擎会退回 vae**
   *   （实测 tae 和 vae 的首帧字节完全相同，说明走的是同一条路）
   */
  previewMode?: 'none' | 'proj' | 'tae' | 'vae'
  /** 每隔几个采样步出一帧预览，默认 1（每步都出） */
  previewInterval?: number
  /** 采样器（引擎 `--sampling-method`），留空 = 模型家族默认 */
  sampler?: string
  /** 调度器（引擎 `--scheduler`），留空 = 模型家族默认 */
  scheduler?: string
  /**
   * 高清修复（引擎 `--hires`）：先按设定尺寸出一张，放大后**再采样一遍**。
   *
   * 和画布上的「放大节点」是两回事：放大节点是事后加工（插值或 ESRGAN，不重新扩散），
   * 高清修复是在同一次进程里跑第二遍扩散，能真的补出细节 ——
   * 所以它只能是生成的一个选项，做不成独立节点。
   */
  hires?: boolean
  /** 放大倍率（`--hires-scale`），默认 2.0 */
  hiresScale?: number
  /** 第二遍的采样步数（`--hires-steps`），0 = 沿用主步数 */
  hiresSteps?: number
  /** 第二遍的重绘强度（`--hires-denoising-strength`），默认 0.7 */
  hiresDenoise?: number
  /**
   * 放大方式（`--hires-upscaler`）。
   * Latent 系列和 Lanczos/Nearest 都是**内置的，不需要模型**；
   * 要用 ESRGAN 之类得先配 `--hires-upscalers-dir`，这里不暴露。
   */
  hiresUpscaler?: string
  /**
   * 出**透明背景**的 PNG（带 alpha 通道）。
   *
   * 只有能出 RGBA 的家族支持（目前是 Qwen-Image 2.1 / 2.1 Turbo，见 sdFolders 的 `alpha`）：
   * 主进程按官方格式把提示词包成「This is an RGBA image with transparency. … background is transparent.」——
   * 这个模型透明与否**只看提示词**，引擎没有开关。别的模型传 true 会直接报错，不悄悄出一张不透明的图。
   * 结果里的 `alphaCoverage` 告诉你实际透明了多少。
   */
  transparent?: boolean
}

/**
 * 高清修复的内置放大方式（照引擎 `--hires-upscaler` 的取值原样列出）。
 * 全部不需要额外模型文件。
 */
export const SD_HIRES_UPSCALERS = [
  'Latent',
  'Latent (nearest)',
  'Latent (nearest-exact)',
  'Latent (antialiased)',
  'Latent (bicubic)',
  'Latent (bicubic antialiased)',
  'Lanczos',
  'Nearest'
] as const

/** 引擎支持的采样器。顺序照 `--help` 里的原始顺序，别重排（第一个是多数模型的默认） */
export const SD_SAMPLERS = [
  'euler',
  'euler_a',
  'heun',
  'dpm2',
  'dpm++2s_a',
  'dpm++2m',
  'dpm++2mv2',
  'ipndm',
  'ipndm_v',
  'lcm',
  'ddim_trailing',
  'tcd',
  'res_multistep',
  'res_2s',
  'er_sde',
  'euler_cfg_pp',
  'euler_a_cfg_pp',
  'euler_ge',
  'dpm++2m_sde',
  'dpm++2m_sde_bt',
  'lms'
] as const

/** 引擎支持的调度器（`normal` 是 `discrete` 的别名，这里只列正名） */
export const SD_SCHEDULERS = [
  'discrete',
  'karras',
  'exponential',
  'ays',
  'gits',
  'sgm_uniform',
  'simple',
  'smoothstep',
  'kl_optimal',
  'lcm',
  'bong_tangent',
  'ltx2',
  'logit_normal',
  'flux2',
  'flux',
  'beta'
] as const

export type CanvasImageResult = {
  ok: boolean
  /** 第一张产物（batch=1 时就是全部）。老调用方只看这个字段，保持兼容 */
  path?: string
  /** 全部产物路径，按顺序。batch>1 时有多张 */
  paths?: string[]
  message: string
  /**
   * 失败时的可执行建议（缺哪个组件、显存不够、模型挑错了…）。
   *
   * 以前这些只写进主进程日志，用户在界面上只能看到引擎 stderr 的最后一截，
   * 根本对不上「你少放了 t5xxl」。现在跟着结果一起回来，UI 直接显示。
   */
  hint?: string
  /** 引擎实际用到的东西，出问题时方便对账 */
  used?: {
    modelId: string
    family: string
    components: string[]
    mode: 'text2img' | 'img2img' | 'ref-edit' | 'inpaint'
  }
  /**
   * 请求了透明背景时才有：第一张产物里**不完全不透明**（alpha < 250）的像素占比，0~1。
   *
   * 模型「透明与否看提示词」，偶尔会照样出一张满底的图 —— 引擎不报错、文件也是 RGBA PNG，
   * 只看 ok 发现不了。上层拿它决定要不要把素材标成透明叠加层，太低就该换个说法重出。
   * 量不出来（解不开图）时是 undefined，不是 0。
   */
  alphaCoverage?: number
}

/**
 * 透明像素占比达到多少才算「透明素材」（Asset.alpha → 当叠加层摆）。
 *
 * 0.2%：低于它基本就是一张满底图（模型这次没听提示词、或是存成 RGBA 的普通截图）。
 * AI 出透明图（generate_asset）、出图后的提示（sdGenerate）、导入时判透明（main/media.ts）三处共用这一个数。
 */
export const ALPHA_OVERLAY_MIN = 0.002

/** 出图进度（主进程按 sd-cli 的采样步数推送） */
export type CanvasImageProgress = {
  requestId: string
  /** 当前步 / 总步数；拿不到就都是 0 */
  step: number
  totalSteps: number
  /** 0~1；总步数未知时按已跑时间粗估 */
  ratio: number
  /** 给界面直接显示的一行字 */
  label: string
  /**
   * 最新一帧采样预览图的**文件路径**（开了 previewMode 才有）。
   *
   * 传路径而不是字节：预览一秒好几帧，走 IPC 传 base64 会把渲染层压垮，
   * 而且这些帧不需要持久化 —— 只是让人看着画面在成形。
   * 渲染层自己用 toMediaUrl 转成可显示的 url。
   */
  previewPath?: string
  /** batch>1 时当前在出第几张（从 1 开始） */
  imageIndex?: number
  batchCount?: number
}

/**
 * 风格资产清单（LoRA / IP-Adapter / CLIP Vision / ControlNet）。
 *
 * 为什么要单独一条：这些文件在**风格资产目录**（styleDir）下，
 * 而 listApiModels 只扫模型目录（modelDir）—— 渲染层原来根本看不到它们，
 * LoRA 下拉只能瞎填文件名。
 *
 * `roots` 是实际找过的目录，一个都没找到时直接显示给用户：
 * 「去这几个目录里放文件」比一句「没有 LoRA」有用得多。
 */
export type SdStyleAssets = {
  /** LoRA 文件名（含扩展名），提示词里会被写成 <lora:去掉扩展名:权重> */
  loras: string[]
  /** 找到的 IP-Adapter 模型路径，空串 = 没有 */
  ipAdapter: string
  /** IP-Adapter 必须配的 CLIP Vision 编码器路径，空串 = 没有 */
  clipVision: string
  /** ControlNet 模型路径，空串 = 没有 */
  controlNet: string
  /** SD1.5 / SDXL 各自的 IP-Adapter（空串 = 没有）：主模型是哪一代就要哪一个 */
  ipAdapterSd15?: string
  ipAdapterSdxl?: string
  /** 按种类找到的 SD1.5 ControlNet（canny / softedge / lineart / depth） */
  controlNets?: Partial<Record<ControlNetType, string>>
  /** 实际扫过的目录（包括不存在的，界面上照实列出来） */
  roots: string[]
  /** LoRA 目录（界面提示「把文件放这里」用） */
  loraDir: string
  /** 引擎配置里的默认文生图模型（画布主模型留空时用的就是它） */
  defaultImageModel?: string
}

/** 画布节点无损图像操作（裁剪 / 放大）：走主进程 ffmpeg 落文件，节点只存路径 */
export type ImageCropBox = { x: number; y: number; w: number; h: number }

export type ImageTransformRequest = {
  path: string
  /** 0~1 比例裁剪框 */
  crop?: ImageCropBox
  /** 放大倍率（1.5 / 2 / 4） */
  scale?: number
  outputDir?: string
  /**
   * 允许用 ESRGAN 真超分（需要模型目录里有 upscale_models）。
   * 拿不到模型就退回 ffmpeg lanczos 插值，并在结果里说明用的是哪种。
   */
  allowAiUpscale?: boolean
}

export type ImageTransformResult = {
  ok: boolean
  path?: string
  message: string
  /** 实际用的放大方式：真超分还是插值。UI 拿它写文案，避免把插值说成 AI 放大 */
  upscaler?: 'esrgan' | 'lanczos'
}

/**
 * 构图控制图的提取方式。
 *
 * 这三种**全部由 ffmpeg 内置滤镜完成，不需要任何模型**
 * （canny / sobel / edgedetect=wires，本机 ffmpeg 已确认带这些滤镜），
 * 和 ControlNet 的 canny / softedge / lineart 预处理器做的是同一件事。
 *
 * `depth` 例外：单目深度图要模型推理（ffmpeg 算不出深度），用的是「万物生长」那个
 * Depth Anything V2 Small（ONNX，26MB，main/depthService.ts），没下载时会说清楚去哪下。
 * 输出是**近白远黑**的灰度图，和 ControlNet depth 要的极性一致。
 */
export type ImagePreprocessMode = 'canny' | 'sobel' | 'wires' | 'depth'

/** ControlNet 的种类（SD1.5 v1.1）：和预处理方式一一对应，见 controlTypeOfPreprocess */
export type ControlNetType = 'canny' | 'softedge' | 'lineart' | 'depth'

/** 预处理出来的控制图该配哪种 ControlNet：canny → canny、软边缘 → softedge、线框 → lineart、深度 → depth */
export function controlTypeOfPreprocess(mode: ImagePreprocessMode | undefined): ControlNetType | undefined {
  if (mode === 'canny') return 'canny'
  if (mode === 'sobel') return 'softedge'
  if (mode === 'wires') return 'lineart'
  if (mode === 'depth') return 'depth'
  return undefined
}

/** 每种 ControlNet 的一键下载包（API 配置 → Stable Diffusion.cpp 的「组件·ControlNet …」） */
export const CONTROLNET_PACKS: Record<ControlNetType, { id: string; file: string; label: string }> = {
  canny: { id: 'comp-controlnet-sd15-canny', file: 'control_v11p_sd15_canny_fp16.safetensors', label: '组件·ControlNet SD1.5 线稿（canny）' },
  softedge: { id: 'comp-controlnet-sd15-softedge', file: 'control_v11p_sd15_softedge_fp16.safetensors', label: '组件·ControlNet SD1.5 软边缘（softedge）' },
  lineart: { id: 'comp-controlnet-sd15-lineart', file: 'control_v11p_sd15_lineart_fp16.safetensors', label: '组件·ControlNet SD1.5 线框（lineart）' },
  depth: { id: 'comp-controlnet-sd15-depth', file: 'control_v11f1p_sd15_depth_fp16.safetensors', label: '组件·ControlNet SD1.5 深度（depth）' }
}

export type ImagePreprocessRequest = {
  path: string
  mode: ImagePreprocessMode
  /**
   * 反色。
   *
   * canny 原始输出是**黑底白线**（实测确认），ControlNet Canny 要的就是这个极性；
   * 反色后是白底黑线，人看着顺眼但喂给模型是反的。所以默认关。
   */
  invert?: boolean
  /** canny 双阈值（0~1）：低的抓细节，高的定主轮廓 */
  low?: number
  high?: number
}
