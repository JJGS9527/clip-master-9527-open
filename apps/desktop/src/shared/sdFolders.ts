/**
 * 图像/视频生成模型的目录规范 —— 直接对齐 ComfyUI 的分类表
 * （`库\ai程序\ComfyUI-master\folder_paths.py` 里 `folder_names_and_paths` 的定义）。
 *
 * ComfyUI 有几条**别名合并**规则，我们照抄，这样用户把 ComfyUI 的 models 目录指过来就能直接用：
 *   text_encoders  = text_encoders + clip
 *   diffusion_models = unet + diffusion_models
 *   controlnet     = controlnet + t2i_adapter
 */
export type SdFolderDef = {
  /** ComfyUI 里的类别 id */
  id: string
  /** 中文名（界面上显示） */
  label: string
  /** 实际目录名（含别名） */
  dirs: string[]
  /** 装什么 */
  what: string
}

export const SD_FOLDERS: SdFolderDef[] = [
  { id: 'checkpoints', label: '主模型 / Checkpoint', dirs: ['', 'models', 'checkpoints'], what: '完整底模（SD1.5/SDXL 等，单文件即可跑）' },
  {
    id: 'diffusion_models',
    label: '扩散模型 / UNet',
    dirs: ['unet', 'diffusion_models'],
    what: 'Flux / Z-Image / Qwen-Image 这类只含去噪主干的模型'
  },
  {
    id: 'text_encoders',
    label: '文本编码器',
    dirs: ['components', 'text_encoders', 'clip'],
    what: 't5xxl / clip_l / clip_g / qwen3-4b / ovis / mistral（多数新模型必需）'
  },
  { id: 'vae', label: 'VAE', dirs: ['vae'], what: 'ae / ae_z_image / flux2_ae / qwen_image_vae / wan*_vae' },
  { id: 'clip_vision', label: '图像编码器 CLIP Vision', dirs: ['clip_vision'], what: 'I2V / IP-Adapter / 参考图编辑要用' },
  { id: 'loras', label: 'LoRA', dirs: ['loras'], what: '低秩微调权重，按提示词 <lora:名:权重> 调用' },
  { id: 'controlnet', label: 'ControlNet', dirs: ['controlnet', 't2i_adapter'], what: '构图控制（线稿/深度/姿态）' },
  { id: 'style_models', label: '风格模型 IP-Adapter', dirs: ['style_models'], what: 'IP-Adapter 风格/主体一致（零训练）' },
  { id: 'embeddings', label: 'Embeddings', dirs: ['embeddings'], what: 'Textual Inversion 概念' },
  { id: 'upscale_models', label: '放大模型', dirs: ['upscale_models'], what: 'ESRGAN 等超分' },
  { id: 'vae_approx', label: 'VAE 近似（TAESD）', dirs: ['vae_approx'], what: '预览用快速解码' }
]

/** 组件扫描目录（用于「依赖是否齐全」判断） */
export const SD_COMPONENT_DIRS: string[] = Array.from(
  new Set(SD_FOLDERS.filter((item) => item.id !== 'checkpoints' && item.id !== 'loras').flatMap((item) => item.dirs))
)

/**
 * 只认**绝不可能是主模型**的文件名特征：VAE 和文本/视觉编码器。
 *
 * 像 ovis、qwen3 这种「既有主模型又有编码器」的名字一律不列进来 ——
 * 宁可多列一个用不了的，也不能把用户真正的主模型藏起来。
 */
const SD_COMPONENT_FILE_HINTS: RegExp[] = [
  // ae.safetensors / ae_z_image.safetensors / flux2_ae.safetensors
  /(^|[_\-])ae([_\-.]|$)/i,
  /vae/i,
  /t5xxl/i,
  /(^|[_\-])clip[_\-](l|g)([_\-.]|$)/i,
  /clip[_\-]vision/i,
  /umt5/i,
  /mmproj/i,
  /text[_\-]encoder/i
]

/**
 * 按文件名判断「这是配套组件，不该出现在主模型列表里」。
 *
 * 为什么需要：从 ComfyUI 或网盘拷文件过来时，VAE / 文本编码器经常被顺手丢在模型目录根，
 * 而根目录本身就是主模型扫描目录 —— 于是 `flux2_ae` 这种文件会出现在「主模型」下拉里。
 * 选中它一定失败，而且引擎只会报张量不匹配，报错里完全看不出「你选的其实是个 VAE」。
 */
export function looksLikeSdComponentFile(fileName: string): boolean {
  return SD_COMPONENT_FILE_HINTS.some((pattern) => pattern.test(fileName))
}

/**
 * 主模型扫描目录（都能直接当 --diffusion-model 用）：
 * 根目录 / models / checkpoints / unet / diffusion_models（后两个是 ComfyUI 的扩散模型目录）
 */
export const SD_MAIN_DIRS: string[] = ['', 'models', 'checkpoints', 'unet', 'diffusion_models']

/** 风格资产（LoRA / IP-Adapter / ControlNet / CLIP Vision）扫描目录 */
export const SD_STYLE_DIRS: string[] = ['loras', 'style_models', 'controlnet', 't2i_adapter', 'clip_vision', 'ip-adapter']

/** 每个组件角色对应去哪个目录找（界面提示用） */
export const SD_ROLE_HINT: Record<string, string> = {
  扩散模型: 'checkpoints 或 unet / diffusion_models',
  文本编码器: 'text_encoders 或 clip',
  '文本编码器 CLIP-L': 'text_encoders 或 clip',
  '文本编码器 CLIP-G': 'text_encoders 或 clip',
  '文本编码器 T5-XXL': 'text_encoders 或 clip',
  视觉投影: 'text_encoders 或 clip（mmproj）',
  VAE: 'vae',
  '图像编码器（I2V 用）': 'clip_vision'
}

/**
 * 家族 → 配套组件的文件名优先级（**唯一真源**：生成时按它挑文件，模型列表也按它报依赖）。
 * 越靠前的模式越优先；挑不到再退回通用模式（见 sdGenerate 的 pickComponent）。
 *
 * 依据是 stable-diffusion.cpp 官方 docs 里每个模型的实际命令行，不是猜的：
 * docs/flux2.md、docs/z_image.md、docs/ovis_image.md、docs/qwen_image.md、
 * docs/ltx2.md、docs/wan.md、docs/lens.md。
 *
 * **匹配顺序即优先级**：越具体的家族要排在越前面。flux2-klein 必须排在
 * 泛化的 flux2 之前，否则 klein 会被当成 flux2-dev 去找 Mistral。
 */
export type SdComponentRole = 'llm' | 'llmVision' | 'vae' | 'clipL' | 'clipG' | 't5xxl' | 'clipVision'

/**
 * 角色的中文名（界面上显示用）。
 *
 * 放在这里是因为原来主进程、API 配置弹窗各有一份，字面还不完全一样。
 * 角色名会出现在「缺什么组件」的报错里，两边说法不一致时用户会以为是两回事。
 */
export const SD_ROLE_LABELS_CN: Record<SdComponentRole, string> = {
  llm: '文本编码器',
  llmVision: '视觉投影（mmproj）',
  vae: 'VAE',
  clipL: '文本编码器 CLIP-L',
  clipG: '文本编码器 CLIP-G',
  t5xxl: '文本编码器 T5-XXL',
  clipVision: '图像编码器 CLIP Vision'
}

export type SdFamily = {
  key: string
  label: string
  test: RegExp
  need: string
  roles: Partial<Record<SdComponentRole, string[]>>
  /**
   * 官方推荐的采样参数。蒸馏/turbo 类模型必须用低 cfg + 少步数 ——
   * 拿默认的 cfg 7 去跑 klein 会过饱和、糊成一团，而它官方就是 cfg 1.0 / 4 步。
   * 用户没显式指定时由 sdGenerate 套用。sampler 也是（不给就交给引擎按家族选）。
   */
  defaults?: { cfg?: number; steps?: number; sampler?: string }
  /**
   * 固定的 sigma 表（`--sigmas`，服务端是 `sample_params.custom_sigmas`）。
   * 给了就**表长 - 1 就是实际步数**（引擎按 sigma 个数走，`--steps` 不起作用），
   * 所以 sdGenerate 会把步数钉成它，进度条的总步数才对得上。
   */
  sigmas?: number[]
  /**
   * 这些角色**只认家族自己的文件**：家族模式一个都没命中就算缺件、拒绝出图，不退回通用匹配。
   *
   * 通用兜底（见 sdGenerate 的 pickComponent）对「共用编码器」的家族是对的（klein 配 qwen3-4b 实测能用），
   * 但对组件和主模型绑死的家族是坑：Qwen-Image 2.1 的 VAE 官方明说和老 Qwen-Image / Wan2.2 的不能混用，
   * 兜底挑到它们只会换来一张噪点图或一屏张量不匹配 —— 不如直接说「缺 qwen_image_2.1_vae」。
   */
  strict?: SdComponentRole[]
  /**
   * 可选组件：有就用、没有也不拦，**只按这里的模式找**（不走通用兜底）。
   * 例：Qwen-Image 2.1 的 mmproj 只有拿参考图编辑才要；写进 roles 就成了必需件，没下它连文生图都会被拦。
   */
  optional?: Partial<Record<SdComponentRole, string[]>>
  /** 能直接出带透明通道的 PNG（由提示词决定，见 sdTransparentPrompt） */
  alpha?: boolean
  /** 支持 `-r` 参考图编辑（不支持的走经典 img2img `-i`） */
  refEdit?: boolean
  /** 出图尺寸要对齐的倍数，默认 16（Qwen-Image 2.1 官方要求 32） */
  align?: number
  /** 权重放内存、用到哪个搬哪个进显存（`--offload-to-cpu`）—— 文本编码器 + 主模型加起来逼近显存的家族用 */
  offload?: boolean
  /** 视频模型：本软件还没有视频生成入口，拿它出图直接报清楚，不让引擎吐一屏看不懂的错 */
  video?: boolean
  /** 不要 VAE（像素空间的模型 / 单文件自带 VAE）：别按通用规则挑一个 ae 塞给它 */
  noVae?: boolean
  /** 主模型按 --diffusion-model 传（拆开的 DiT；老家族按名字判断，新家族在这里写明） */
  diffusion?: boolean
  /**
   * 最低 sd.cpp 版本（shared/enginePacks.ts 的 SD_ENGINE_BUILDS 里的提交号）。
   * 认得出是更旧的引擎就不开跑、直接说去下新引擎：旧引擎不认新架构，报出来的多半像「组件不对」，
   * 用户会去换组件、白下好几个 G。认不出版本的引擎目录（自己编译的）不拦。
   */
  minBuild?: string
}

/**
 * Qwen-Image 2.1 Turbo 的 8 步 sigma 表（docs/qwen_image_2.1.md：`--sigmas qwen-image-2.1-turbo`
 * 这个预设名「等价于」下面这串）。写成数字而不用预设名：服务端只收数字数组（custom_sigmas），两条通道用同一份。
 */
export const QWEN_IMAGE_21_TURBO_SIGMAS = [1.0, 0.978453, 0.95418, 0.926626, 0.89508, 0.845148, 0.704534, 0.414568, 0.0]

/**
 * 固定 sigma 表的家族（Qwen-Image 2.1 Turbo）开「高清修复」时，第二遍用哪几个 sigma（`--hires-sigmas` / `hires.custom_sigmas`）。
 *
 * 不传不行：第二遍会走引擎默认的调度（不是 Turbo 那张表），实测 2× 放大后主体外面一圈橙色光晕。
 * 整张表也不行：引擎对自定义的 hires sigma **照单全收**（日志 `sigma_sched_size=9, custom_sigmas=true`），
 * 从 1.0 开始 = 第二遍完全重画，构图和第一遍无关、第一遍白跑。
 * 所以按重绘幅度截表尾，幅度按「跑多少比例的步数」算 —— 和引擎处理默认调度的算法一致
 * （8 步、幅度 0.7 → 跑最后 5 步，从 0.927 起），**不按 sigma 值截**：Turbo 的表前面挤在 1 附近，
 * 按 sigma ≤ 0.7 截只剩 2 步，Latent 放大带来的糊和光晕洗不掉（实测）。
 */
export function sdHiresSigmas(table: readonly number[], strength: number): number[] {
  const steps = table.length - 1
  if (steps < 1) return [...table]
  const amount = Number.isFinite(strength) ? Math.min(1, Math.max(0, strength)) : 0.7
  const keep = Math.min(steps, Math.max(1, Math.floor(amount * steps + 1e-6)))
  return table.slice(steps - keep)
}

/**
 * Qwen-Image 2.1 的组件文件名。
 *
 * 文本编码器的模式**故意不写成 `qwen3-vl-8b` 打头就算**之外的东西：它的 mmproj 我们存成
 * `mmproj-qwen3-vl-8b-f16.gguf`（mmproj 打头，和官方 `mmproj-Qwen3VL-8B-Instruct-F16.gguf` 同一个习惯）——
 * 要是存成 `qwen3-vl-8b-mmproj…`，按字母序它排在 `qwen3-vl-8b-q4_k_m` 前面，文本编码器会挑到 mmproj。
 */
const QWEN21_ROLES: Partial<Record<SdComponentRole, string[]>> = {
  vae: ['qwen_image_2*1*vae', 'qwen-image-2*1*vae', 'qwen_image2*1*vae'],
  llm: ['qwen3-vl*8b', 'qwen3vl*8b', 'qwen3_vl*8b']
}
const QWEN21_MMPROJ = ['mmproj*qwen3*vl*8b', 'qwen3*vl*8b*mmproj']

export const SD_FAMILY_COMPONENTS: SdFamily[] = [
  /**
   * 2026-11 补上下载地址的几个新家族。组件和采样参数都照 stable-diffusion.cpp 的 docs/*.md 里的官方命令行
   * （docs/anima.md、boogu_image.md、ernie_image.md、krea2.md、longcat_image.md、minit2i.md、hidream_o1_image.md、chroma_radiance.md）。
   * 文本编码器都写成 strict：这些家族的编码器和主模型绑死，拿别家的顶上只会张量不匹配。
   */
  {
    key: 'chroma-radiance',
    label: 'Chroma1-Radiance（像素空间，无 VAE）',
    test: /chroma.*radiance/i,
    need: '文本编码器 T5-XXL（不要 VAE）',
    roles: { t5xxl: ['t5xxl'] },
    noVae: true,
    diffusion: true,
    defaults: { cfg: 4, sampler: 'euler' }
  },
  {
    key: 'anima',
    label: 'Anima',
    // 不能是 animatediff（SD1.5 的运动模块）
    test: /anima(?!tediff)/i,
    need: 'VAE qwen_image_vae + 文本编码器 Qwen3-0.6B-Base',
    roles: { vae: ['qwen_image_vae'], llm: ['qwen_3_06b', 'qwen3*0*6b'] },
    strict: ['llm'],
    diffusion: true,
    offload: true,
    defaults: { cfg: 6, sampler: 'euler' }
  },
  {
    key: 'boogu-edit',
    label: 'Boogu Image Edit',
    test: /boogu.*edit/i,
    need: 'VAE ae（FLUX.1 的 ae）+ 文本编码器 Qwen3-VL-8B + 视觉投影 mmproj',
    roles: { vae: ['ae_z_image', 'ae_flux', 'ae'], llm: ['qwen3-vl*8b', 'qwen3vl*8b'], llmVision: ['mmproj*qwen3*vl*8b'] },
    strict: ['llm', 'llmVision'],
    diffusion: true,
    offload: true,
    refEdit: true
  },
  {
    key: 'boogu',
    label: 'Boogu Image',
    test: /boogu/i,
    need: 'VAE ae（FLUX.1 的 ae）+ 文本编码器 Qwen3-VL-8B',
    roles: { vae: ['ae_z_image', 'ae_flux', 'ae'], llm: ['qwen3-vl*8b', 'qwen3vl*8b'] },
    strict: ['llm'],
    diffusion: true,
    offload: true
  },
  {
    key: 'ernie-turbo',
    label: 'ERNIE-Image Turbo（8 步）',
    test: /ernie.*turbo/i,
    need: 'VAE flux2_ae + 文本编码器 Ministral-3-3B',
    roles: { vae: ['flux2_ae', 'ae_flux2'], llm: ['ministral*3*3b'] },
    strict: ['llm'],
    diffusion: true,
    offload: true,
    defaults: { cfg: 1, steps: 8 }
  },
  {
    key: 'ernie',
    label: 'ERNIE-Image',
    test: /ernie/i,
    need: 'VAE flux2_ae + 文本编码器 Ministral-3-3B',
    roles: { vae: ['flux2_ae', 'ae_flux2'], llm: ['ministral*3*3b'] },
    strict: ['llm'],
    diffusion: true,
    offload: true,
    defaults: { cfg: 5 }
  },
  {
    key: 'krea2',
    label: 'Krea-2',
    test: /krea[-_]?2/i,
    need: 'VAE wan_2.1_vae + 文本编码器 Qwen3-VL-4B',
    roles: { vae: ['wan_2*1_vae', 'wan*vae'], llm: ['qwen3-vl*4b', 'qwen3vl*4b'] },
    strict: ['llm'],
    diffusion: true,
    offload: true
  },
  {
    key: 'longcat-edit',
    label: 'LongCat-Image Edit',
    test: /longcat.*edit/i,
    need: 'VAE ae（FLUX.1 的 ae）+ 文本编码器 Qwen2.5-VL-7B + 视觉投影 mmproj',
    roles: { vae: ['ae_z_image', 'ae_flux', 'ae'], llm: ['qwen2*5-vl', 'qwen2*5_vl'], llmVision: ['qwen2*5*mmproj', 'mmproj*qwen2*5'] },
    strict: ['llm'],
    diffusion: true,
    offload: true,
    refEdit: true,
    defaults: { cfg: 5, sampler: 'euler' }
  },
  {
    key: 'longcat',
    label: 'LongCat-Image',
    test: /longcat/i,
    need: 'VAE ae（FLUX.1 的 ae）+ 文本编码器 Qwen2.5-VL-7B',
    roles: { vae: ['ae_z_image', 'ae_flux', 'ae'], llm: ['qwen2*5-vl', 'qwen2*5_vl'] },
    strict: ['llm'],
    diffusion: true,
    offload: true,
    defaults: { cfg: 5, sampler: 'euler' }
  },
  {
    key: 'minit2i',
    label: 'MiniT2I',
    test: /minit2i/i,
    need: '文本编码器 flan-t5-large（不要 VAE）',
    roles: { t5xxl: ['flan-t5', 'flan_t5'] },
    strict: ['t5xxl'],
    noVae: true,
    diffusion: true,
    defaults: { cfg: 6, steps: 100, sampler: 'euler' }
  },
  {
    key: 'hidream-o1',
    label: 'HiDream-O1-Image（单文件）',
    test: /hidream[-_]?o1/i,
    need: '单文件（自带编码器和 VAE）',
    roles: {},
    noVae: true,
    defaults: { cfg: 1 }
  },
  /**
   * FLUX.2 klein 4B / klein-base 4B —— 文本编码器是 **Qwen3-4B，不是 Mistral**。
   * 这一条曾经写错（整个 flux2 家族都写成 mistral），导致 klein 明明配齐了
   * qwen3-4b 却被判成「缺文本编码器」。官方命令行见 docs/flux2.md：
   *   --diffusion-model flux-2-klein-4b.safetensors --vae flux2_ae.safetensors --llm qwen_3_4b.safetensors
   * klein（蒸馏）用 cfg 1.0 / 4 步；klein-base（非蒸馏）用 cfg 4.0 / 20 步。
   */
  /**
   * klein-**base** 必须排在蒸馏版 klein 前面：两者组件一样，但官方采样参数相反
   * （base 没蒸馏，cfg 4.0 / 20 步；蒸馏版 cfg 1.0 / 4 步）。
   * 顺序反了 base 会套上 4 步，欠采样、糊。
   */
  {
    key: 'flux2-klein-base-4b',
    label: 'FLUX.2 klein base 4B',
    test: /flux-?2.*klein.*base.*4b/i,
    need: 'VAE flux2_ae + 文本编码器 Qwen3-4B',
    roles: { vae: ['flux2_ae', 'ae_flux2'], llm: ['qwen3*4b', 'qwen_3*4b', 'qwen3'] },
    defaults: { cfg: 4, steps: 20 }
  },
  {
    key: 'flux2-klein-base-9b',
    label: 'FLUX.2 klein base 9B',
    test: /flux-?2.*klein.*base.*9b/i,
    need: 'VAE flux2_ae + 文本编码器 Qwen3-8B',
    roles: { vae: ['flux2_ae', 'ae_flux2'], llm: ['qwen3*8b', 'qwen_3*8b'] },
    defaults: { cfg: 4, steps: 20 }
  },
  {
    key: 'flux2-klein-4b',
    label: 'FLUX.2 klein 4B（蒸馏）',
    test: /flux-?2.*klein.*4b/i,
    need: 'VAE flux2_ae + 文本编码器 Qwen3-4B',
    roles: { vae: ['flux2_ae', 'ae_flux2'], llm: ['qwen3*4b', 'qwen_3*4b', 'qwen3'] },
    defaults: { cfg: 1, steps: 4 }
  },
  {
    key: 'flux2-klein-9b',
    label: 'FLUX.2 klein 9B（蒸馏）',
    test: /flux-?2.*klein.*9b/i,
    need: 'VAE flux2_ae + 文本编码器 Qwen3-8B',
    roles: { vae: ['flux2_ae', 'ae_flux2'], llm: ['qwen3*8b', 'qwen_3*8b'] },
    defaults: { cfg: 1, steps: 4 }
  },
  {
    key: 'flux2',
    label: 'FLUX.2 dev',
    test: /flux2/i,
    need: 'VAE flux2_ae + 文本编码器 Mistral-Small-3.2-24B',
    roles: {
      vae: ['flux2_ae', 'ae_flux2'],
      llm: ['mistral_3_small_flux2', 'mistral*flux2', 'mistral']
    },
    defaults: { cfg: 1 }
  },
  /**
   * Z-Image：VAE 用的其实是 **FLUX.1-schnell 的 ae**（本地按 ae_z_image 命名保存），
   * 文本编码器是 Qwen3-4B-Instruct。Turbo 是蒸馏版：cfg 1.0 / 8 步；
   * base 版 cfg 5.0。见 docs/z_image.md。
   */
  {
    key: 'zimage-turbo',
    label: 'Z-Image Turbo',
    test: /z[_-]?image.*turbo/i,
    need: '文本编码器 Qwen3-4B-Instruct + VAE ae（FLUX.1-schnell 的 ae）',
    roles: { vae: ['ae_z_image', 'ae_z', 'ae'], llm: ['qwen3*4b', 'qwen_3*4b', 'qwen3'] },
    defaults: { cfg: 1, steps: 8 }
  },
  {
    key: 'zimage',
    label: 'Z-Image',
    test: /z[_-]?image/i,
    need: '文本编码器 Qwen3-4B + VAE ae（FLUX.1-schnell 的 ae）',
    roles: { vae: ['ae_z_image', 'ae_z', 'ae'], llm: ['qwen3*4b', 'qwen_3*4b', 'qwen3'] },
    defaults: { cfg: 5 }
  },
  {
    key: 'ovis',
    label: 'Ovis-Image 7B',
    test: /ovis/i,
    // 同样是 FLUX.1-schnell 的 ae，和 Z-Image 共用
    need: '文本编码器 ovis_2.5 + VAE ae（FLUX.1-schnell 的 ae）',
    roles: { vae: ['ae_z_image', 'ae_z', 'ae'], llm: ['ovis'] },
    defaults: { cfg: 5 }
  },
  /**
   * Qwen-Image 2.1（含 Turbo）—— 和老 Qwen-Image **不是一套组件**（docs/qwen_image_2.1.md）：
   * 文本编码器换成 Qwen3-VL-8B，VAE 是 2.1 自己的 qwen_image_2.1_vae（文档明说老 Qwen-Image / Wan2.2 的 VAE 不能混用）。
   * **必须排在泛化的 qwenimage 前面**，否则 /qwen.?image/ 会把它当老版本去找 Qwen2.5-VL。
   * Turbo 也要排在 base 前面：组件一样，但采样参数完全不同（8 步固定 sigma + cfg 1 / 20 步 cfg 6）。
   *
   * 能直接出透明 PNG（alpha）：透明与否由提示词决定，按官方格式包（sdTransparentPrompt）。
   * 尺寸官方要求 32 的倍数；文本编码器 5GB + 主模型 4GB 在 12GB 卡上贴着上限，所以开 --offload-to-cpu（官方示例也带）。
   * mmproj 只有拿参考图编辑才要，所以放 optional 而不是 roles。
   */
  {
    key: 'qwenimage21-turbo',
    label: 'Qwen-Image 2.1 Turbo（8 步）',
    // 「2.1」后面紧跟 turbo 才算：别家 4 步合并版（…-2.1-viggle-turbo）的 sigma 表不一样，不能套这张
    test: /qwen[-_]?image[-_]?2[._-]?1[-_ ]?turbo/i,
    need: '文本编码器 Qwen3-VL-8B + VAE qwen_image_2.1_vae（拿参考图编辑另要 Qwen3-VL-8B 的 mmproj）',
    roles: QWEN21_ROLES,
    strict: ['vae', 'llm'],
    optional: { llmVision: QWEN21_MMPROJ },
    defaults: { cfg: 1, steps: 8, sampler: 'euler' },
    sigmas: QWEN_IMAGE_21_TURBO_SIGMAS,
    alpha: true,
    refEdit: true,
    align: 32,
    offload: true,
    minBuild: '1d0a58a'
  },
  {
    key: 'qwenimage21',
    label: 'Qwen-Image 2.1',
    test: /qwen[-_]?image[-_]?2[._-]?1/i,
    need: '文本编码器 Qwen3-VL-8B + VAE qwen_image_2.1_vae（拿参考图编辑另要 Qwen3-VL-8B 的 mmproj）',
    roles: QWEN21_ROLES,
    strict: ['vae', 'llm'],
    optional: { llmVision: QWEN21_MMPROJ },
    defaults: { cfg: 6, steps: 20, sampler: 'euler' },
    alpha: true,
    refEdit: true,
    align: 32,
    offload: true,
    minBuild: '1d0a58a'
  },
  /**
   * 老 Qwen-Image（Qwen2.5-VL 那一代）。
   *
   * VAE 不再写 `qwen*vae`：它连 `qwen_image_2.1_vae_bf16` 也匹配，ComfyUI 布局（vae/ 和 components/ 分开放）下
   * 会先在 components/ 里挑中 2.1 的 VAE。mmproj 把 Qwen2.5-VL 的排在前面，
   * 同一个目录里放着 Qwen3-VL 的 mmproj（mmproj-qwen3-vl-8b…）时不会被它抢走。
   */
  {
    key: 'qwenimage',
    label: 'Qwen-Image 家族',
    test: /qwen.?image/i,
    need: 'Qwen2.5-VL + mmproj + VAE qwen_image_vae',
    roles: {
      vae: ['qwen_image_vae', 'qwen_image-vae', 'qwen-image-vae'],
      llm: ['qwen2*5-vl', 'qwen2*5_vl', 'qwen_2*5_vl', 'qwen3-vl'],
      llmVision: ['qwen2*5*mmproj', 'mmproj*qwen2*5', 'mmproj']
    }
  },
  {
    key: 'flux',
    label: 'Flux / Chroma 家族',
    test: /flux|schnell|kontext|chroma/i,
    need: 'clip_l + clip_g + t5xxl + VAE ae_flux1',
    roles: {
      vae: ['ae_flux', 'flux*ae', 'ae'],
      clipL: ['clip_l'],
      clipG: ['clip_g'],
      t5xxl: ['t5xxl']
    }
  },
  {
    key: 'sd35',
    label: 'SD 3.5 家族',
    test: /sd3\.?5|sd_?3\.?5/i,
    need: 'clip_l + clip_g + t5xxl',
    roles: { clipL: ['clip_l'], clipG: ['clip_g'], t5xxl: ['t5xxl'] }
  },
  /**
   * LTX-2.5 / 2.3（docs/ltx2.md）。两代 transformer 结构相同，但**组件一个都不通用**：
   * 2.5 的文本编码器是 LTX 微调的 Gemma 4 12B（投影打包在里面，不要 embeddings connectors，Google 原版 Gemma 4 顶不了），
   * 视频 VAE 必须用 conv 版；2.3 是 Gemma-3-12B + connectors。音频 VAE 两代都要，但它不是出图的角色，只写在 need 里。
   * 2.5 要排在泛化的 ltx 前面；两条都要排在 wan 前面（`ltx-2.3-…-i2v` 这种名字会被 wan 的 /i2v/ 抢走）。
   */
  {
    key: 'ltx25',
    label: 'LTX-2.5 视频',
    test: /ltx[-_]?2[._-]?5/i,
    need: 'LTX 版 Gemma 4 12B 编码器（自带投影，不要 connectors）+ 视频 VAE（conv 版）+ 音频 VAE',
    roles: { vae: ['ltx-2*5*video*vae', 'ltx2*5*video*vae'], llm: ['gemma4*ltx', 'gemma-4*ltx'] },
    strict: ['vae', 'llm'],
    video: true
  },
  {
    key: 'ltx2',
    label: 'LTX-2.3 视频',
    test: /ltx/i,
    need: 'Gemma-3-12B + embeddings connectors + 视频 VAE + 音频 VAE',
    roles: { vae: ['ltx-2*3*video_vae', 'ltx-2*3*video-vae'], llm: ['gemma-3-12b', 'gemma3*12b'] },
    video: true
  },
  /**
   * Wan 视频家族（docs/wan.md）。VAE 分两代、**不能混用**：只有 Wan2.2 TI2V 5B（含 Turbo）用 wan2.2_vae，
   * 其余（Wan2.1 全系、Wan2.2 A14B、VACE）都用 wan_2.1_vae。Wan2.1 的图生 / 首尾帧另要 CLIP Vision H。
   * 本地生视频真正挑组件按 shared/localVideo.ts 的规格表（main/sdVideo.ts），这里的角色给模型列表报依赖用。
   * 5B 和 Wan2.1 I2V / FLF2V 两条要排在通用的 wan 前面。
   */
  {
    key: 'wan22-5b',
    label: 'Wan2.2 TI2V 5B 视频',
    test: /wan2[._-]?2[^a-z]*ti2v|ti2v[^a-z]*5b/i,
    need: 'VAE wan2.2_vae（只有 5B 用这个）+ umt5-xxl 编码器',
    roles: { vae: ['wan2*2_vae', 'wan_2*2_vae'], t5xxl: ['umt5'] },
    strict: ['vae'],
    video: true
  },
  {
    key: 'wan21-i2v',
    label: 'Wan2.1 图生 / 首尾帧视频',
    test: /wan2[._-]?1[^a-z]*(i2v|flf2v)/i,
    need: 'VAE wan_2.1_vae + umt5-xxl 编码器 + CLIP Vision H',
    roles: { vae: ['wan_2*1_vae', 'wan2*1_vae'], t5xxl: ['umt5'], clipVision: ['clip_vision_h', 'clip_vision'] },
    strict: ['vae'],
    video: true
  },
  {
    key: 'wan',
    label: 'Wan 视频家族',
    test: /wan2|i2v|t2v|flf2v/i,
    need: 'VAE wan_2.1_vae + umt5-xxl 编码器（Wan2.2 A14B 还要高噪专家文件）',
    roles: { vae: ['wan_2*1_vae', 'wan2*1_vae'], t5xxl: ['umt5'] },
    strict: ['vae'],
    video: true
  },
  {
    key: 'hunyuan15',
    label: 'HunyuanVideo 1.5 视频',
    test: /hunyuan[-_]?video/i,
    need: 'VAE hunyuanvideo15_vae + Qwen2.5-VL 7B 编码器 + byt5 glyph 编码器',
    roles: { vae: ['hunyuanvideo15_vae', 'hunyuanvideo1*5*vae'], llm: ['qwen2*5-vl-7b'], t5xxl: ['byt5'] },
    strict: ['vae'],
    video: true
  },
  {
    key: 'minimax',
    label: 'MiniMax-H3 音视频',
    test: /minimax/i,
    need: 'MiniMax 视频 VAE + 音频 VAE + MiniMax 版 Qwen3-VL 32B',
    roles: { vae: ['minimax*video*vae', 'minimax*vae'], llm: ['qwen3vl*minimax'] },
    video: true
  }
]

export function sdFamilyComponentsFor(modelId: string): Omit<SdFamily, 'test'> {
  const hit = SD_FAMILY_COMPONENTS.find((family) => family.test.test(modelId))
  if (!hit) return { key: 'plain', label: '单文件模型', need: '单文件即可', roles: {} }
  return {
    key: hit.key,
    label: hit.label,
    need: hit.need,
    roles: hit.roles,
    defaults: hit.defaults,
    sigmas: hit.sigmas,
    strict: hit.strict,
    optional: hit.optional,
    alpha: hit.alpha,
    refEdit: hit.refEdit,
    align: hit.align,
    offload: hit.offload,
    video: hit.video,
    noVae: hit.noVae,
    diffusion: hit.diffusion,
    minBuild: hit.minBuild
  }
}

/**
 * 风格参考（IP-Adapter）和构图控制（ControlNet）在 stable-diffusion.cpp 里只接了老的 UNet 模型：
 * IP-Adapter 支持 SD1.5 / SDXL，ControlNet 只支持 SD1.5（引擎 README「Control Net support with SD 1.5」）。
 * Z-Image / FLUX / Qwen-Image 这些 DiT 家族传了也不起作用，所以出图前就按这里拦下、界面上也按这里提示。
 *
 * 判法：家族表里没登记的单文件模型（key = plain）就是 SD1.x / 2.x / SDXL；再按名字分 SDXL（含 SSD-1B、Vega 这类 SDXL 蒸馏）
 * 和 SD2.x 底子的（SD-Turbo、SDXS），这两类 ControlNet SD1.5 都用不了。
 */
const SDXL_NAME = /sdxl|juggernaut|pony|illustrious|ssd-?1b|segmind-?vega/i
const SD2_NAME = /sd-?turbo(?!.*xl)|sdxs|sd2|stable-diffusion-2/i

export type SdUnetBase = 'sd15' | 'sdxl' | 'sd2' | null

/** 这个主模型是哪一代 UNet（不是 UNet 返回 null） */
export function sdUnetBase(modelId: string): SdUnetBase {
  const id = modelId.trim()
  if (!id || sdFamilyComponentsFor(id).key !== 'plain') return null
  if (SDXL_NAME.test(id)) return 'sdxl'
  if (SD2_NAME.test(id)) return 'sd2'
  return 'sd15'
}

export function sdSupportsIpAdapter(modelId: string): boolean {
  const base = sdUnetBase(modelId)
  return base === 'sd15' || base === 'sdxl'
}

export function sdSupportsControlNet(modelId: string): boolean {
  return sdUnetBase(modelId) === 'sd15'
}

/**
 * 这个模型能不能直接出透明背景 PNG（目前只有 Qwen-Image 2.1 / 2.1 Turbo）。
 *
 * 配套组件不算：家族表的正则不锚定，`comp-qwen-image-2.1-vae`（目录里的组件条目）、
 * `component:vae/qwen_image_2.1_vae…`（扫到的组件文件）也会命中 2.1 家族 —— 它们不是能出图的主模型。
 */
export function sdModelSupportsAlpha(modelId: string): boolean {
  const id = modelId.trim()
  if (!id || /^(comp-|component:)/i.test(id)) return false
  return sdFamilyComponentsFor(id).alpha === true
}

/**
 * Qwen-Image 2.1 出透明图的官方提示词格式（docs/qwen_image_2.1.md「Alpha channel」，
 * 出处是 QwenLM/Qwen-Image-2.1 的 Transparent image generation 一节）：
 *
 *   This is an RGBA image with transparency. <描述>. The image has alpha channel and the background is transparent.
 *
 * 透明与否**只由提示词决定** —— 引擎没有开关，输入图带不带 alpha 也不影响，所以这串不能自己改写。
 * 编辑同样适用（例：「…Remove the background of the image, keeping only the cat…」就是抠图）。
 * 描述用中文也行（Qwen 两种语言都认），只是首尾这两句保持官方原文。已经包过的不重复包。
 */
export const SD_RGBA_PROMPT_HEAD = 'This is an RGBA image with transparency.'
export const SD_RGBA_PROMPT_TAIL = 'The image has alpha channel and the background is transparent.'

export function sdTransparentPrompt(prompt: string): string {
  const text = prompt.trim()
  if (!text || /^this is an rgba image/i.test(text)) return text
  // 句末标点去掉再补一个英文句点，免得出现「。.」
  const body = text.replace(/[\s。．.!！?？;；,，、]+$/u, '')
  return `${SD_RGBA_PROMPT_HEAD} ${body}. ${SD_RGBA_PROMPT_TAIL}`
}

/**
 * 把文件名模式串编成正则。
 *
 * 两点约定：
 * - 只锚定开头（^），因为真实文件名后面还挂着量化后缀和扩展名
 *   （qwen3-4b → qwen3-4b-instruct-2507-q4_k_m.gguf 要能命中）
 * - `.` 当字面点、`*` 当通配。所以模式串里写 `qwen3.*4b` 是「qwen3 开头、后面某处有 4b」
 */
export function sdPatternRegExp(pattern: string): RegExp {
  return new RegExp(`^${pattern.replace(/\./g, '\\.').replace(/\*/g, '.*')}`, 'i')
}

/** 界面里展示的目录规范清单（引擎配置页） */
export function sdFolderGuideLines(): string[] {
  return SD_FOLDERS.map((item) => `${item.label} → ${item.dirs.filter(Boolean).join(' / ') || '模型目录根'}：${item.what}`)
}
