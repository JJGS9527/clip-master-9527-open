/**
 * 程序里能下载的原生引擎（不是模型）：sherpa-onnx、sd.cpp 的 CUDA 版、CUDA 12 运行库、COLMAP（摄像机跟踪）。
 *
 * 安装包只带了 ffmpeg / whisper / sd Vulkan 版 / audio.cpp（NSIS 安装包单文件 2 GB 上限），
 * 剩下这几样按需在「API 配置 → 本地引擎 → 引擎配置 → 下载引擎」里装（COLMAP 在 3D合成的摄像机跟踪节点里装）。
 *
 * 这些是要执行的程序，规矩和 yt-dlp、音色库一样：
 * - 只用上游官方发布：GitHub Releases（k2-fsa/sherpa-onnx、leejet/stable-diffusion.cpp、colmap/colmap）和 NVIDIA 官方 redist；
 * - 每个压缩包的字节数 + sha256 写死在这里（取自 GitHub 发布页的 digest、NVIDIA 的 redistrib_12.9.2.json），
 *   对不上就丢弃。所以 GitHub 的包可以再挂一个国内加速地址兜底 —— 换了地址，内容也换不了；
 * - 装到 {LIB} 下引擎解析认得的目录（main/localRuntime.ts 的 resolveSherpaRuntime / resolveSdEngine /
 *   resolveYueEngine），装好不用改任何设置。
 *
 * 升级版本：改 version / urls / bytes / sha256（GitHub API 的 assets[].digest，NVIDIA 的 redistrib_<版本>.json），
 * 目标目录名和 marker 里的文件名要和引擎解析对得上。
 */

export type EngineProviderId = 'sherpa' | 'sd' | 'yue'

export type EngineArchive = {
  /** 进度里给人看的名字 */
  label: string
  /** 落盘用的文件名。必须是纯 ASCII：系统 tar 打不开带中文的路径，解压时只传相对路径 */
  fileName: string
  /** 按顺序试 */
  urls: string[]
  bytes: number
  sha256: string
  /**
   * 要哪些文件：按文件名挑（不分大小写，在压缩包哪一层都行）。
   * 不写就要 `dir` 下的全部文件；`dir` 也不写就要整个包。
   * 挑出来的一律平铺到目标目录：引擎要求 exe 和 DLL 在同一层（ASCII 镜像也只带顶层的 exe / dll）。
   */
  files?: string[]
  /** 只要这个子目录下的文件（相对于压缩包唯一的顶层目录），如 sherpa 的 bin */
  dir?: string
  /** 文件名以这些结尾的不要（不分大小写），如 COLMAP 包里 148 个、114 MB 的 *_test.exe */
  skipSuffix?: string[]
  /** 不是压缩包、下下来的文件原样放进目标目录（ONNX 模型这种单个文件） */
  raw?: boolean
}

export type EnginePack = {
  id: string
  /** 挂在哪几个本地引擎的设置页下面 */
  providers: EngineProviderId[]
  name: string
  version: string
  note: string
  /** {LIB} 下的目标目录（用 / 分隔） */
  target: string
  archives: EngineArchive[]
  /** 装好的判定：目标目录里这些文件都在 */
  marker: string[]
  /** 先装哪些包（下载这个时一起装） */
  requires?: string[]
  /** 只有 N 卡能用 */
  needsNvidia?: boolean
  /** 装好后从随包引擎旁边补一份 VC++ 运行库（MSVC 编的引擎没装 VC++ 运行库的电脑上起不来） */
  vcRuntime?: boolean
  license: { name: string; url: string }
}

/**
 * GitHub 官方地址 + 几个国内加速地址（按顺序试；内容由 sha256 把关，加速站换不了文件）。
 * 加速站时好时坏（2026-10 实测 gh-proxy.com / ghproxy.net 通、ghfast.top 时通时不通），多挂几个。
 */
const github = (url: string): string[] => [
  url,
  `https://gh-proxy.com/${url}`,
  `https://ghproxy.net/${url}`,
  `https://ghfast.top/${url}`
]
const NVIDIA_REDIST = 'https://developer.download.nvidia.com/compute/cuda/redist'
const NVIDIA_CUDNN = 'https://developer.download.nvidia.com/compute/cudnn/redist/cudnn'
/**
 * cuDNN 9 要装的 DLL：调度库 cudnn64_9 + 它按需加载的几个子库。cudnn_adv64_9（227 MB，RNN / 多头注意力）
 * ALIKED 特征和显卡暴力匹配都用不到（实测去掉照样跑），不装
 */
const CUDNN_DLLS = [
  'cudnn64_9.dll',
  'cudnn_graph64_9.dll',
  'cudnn_ops64_9.dll',
  'cudnn_cnn64_9.dll',
  'cudnn_heuristic64_9.dll',
  'cudnn_engines_precompiled64_9.dll',
  'cudnn_engines_runtime_compiled64_9.dll'
]

export const ENGINE_PACKS: EnginePack[] = [
  {
    id: 'sherpa-cpu',
    providers: ['sherpa'],
    name: 'sherpa-onnx 识别引擎（CPU 版）',
    version: 'v1.13.8',
    note: '官方预编译包，任何电脑都能用，SenseVoice 这类模型在 CPU 上也很快。用它时推理后端自动按 CPU 跑',
    target: 'sherpa-onnx-master/build/bin',
    archives: [
      {
        label: 'sherpa-onnx v1.13.8',
        fileName: 'sherpa-onnx-v1.13.8-win-x64-shared-MT-Release.tar.bz2',
        urls: github(
          'https://github.com/k2-fsa/sherpa-onnx/releases/download/v1.13.8/sherpa-onnx-v1.13.8-win-x64-shared-MT-Release.tar.bz2'
        ),
        bytes: 24_805_859,
        sha256: '6dffdc715a4465b989446a6105265d2cb345e7101591a17d35534b6758f6e8df',
        dir: 'bin'
      }
    ],
    marker: ['sherpa-onnx-offline.exe', 'onnxruntime.dll'],
    license: { name: 'Apache-2.0', url: 'https://github.com/k2-fsa/sherpa-onnx/blob/master/LICENSE' }
  },
  {
    id: 'cuda12-runtime',
    providers: ['sd', 'yue'],
    name: 'CUDA 12 运行库（NVIDIA 官方）',
    version: '12.9',
    note: 'cudart / cuBLAS / cuFFT。sd.cpp 的 CUDA 版和 audio.cpp（本地配音、AI 音乐）都要它；需要 N 卡和较新的显卡驱动',
    target: 'cudart-cu12-win-x64',
    archives: [
      {
        label: 'CUDA Runtime 12.9.79',
        fileName: 'cuda_cudart-windows-x86_64-12.9.79-archive.zip',
        urls: [`${NVIDIA_REDIST}/cuda_cudart/windows-x86_64/cuda_cudart-windows-x86_64-12.9.79-archive.zip`],
        bytes: 3_521_238,
        sha256: '179e9c43b0735ffe67207b3da556eb5a0c50f3047961882b7657d3b822d34ef8',
        files: ['cudart64_12.dll']
      },
      {
        label: 'cuBLAS 12.9.2.10',
        fileName: 'libcublas-windows-x86_64-12.9.2.10-archive.zip',
        urls: [`${NVIDIA_REDIST}/libcublas/windows-x86_64/libcublas-windows-x86_64-12.9.2.10-archive.zip`],
        bytes: 549_731_131,
        sha256: '62782c354e1536118caab8fe5fd295ac5fd9076e4814aba0bdaf032fe2b833ae',
        files: ['cublas64_12.dll', 'cublasLt64_12.dll']
      },
      {
        label: 'cuFFT 11.4.1.4',
        fileName: 'libcufft-windows-x86_64-11.4.1.4-archive.zip',
        urls: [`${NVIDIA_REDIST}/libcufft/windows-x86_64/libcufft-windows-x86_64-11.4.1.4-archive.zip`],
        bytes: 198_361_265,
        sha256: 'f26f80bb9abff3269c548e1559e8c2b4ba58ccb8acc6095bbc6404fc962d4b80',
        files: ['cufft64_11.dll']
      }
    ],
    marker: ['cudart64_12.dll', 'cublas64_12.dll', 'cublasLt64_12.dll', 'cufft64_11.dll'],
    needsNvidia: true,
    license: { name: 'NVIDIA CUDA Toolkit EULA', url: 'https://docs.nvidia.com/cuda/eula/index.html' }
  },
  {
    id: 'sd-cuda12',
    providers: ['sd'],
    name: 'sd.cpp 出图引擎（CUDA 12 版）',
    version: '1d0a58a',
    note:
      'master-964（2026-10），N 卡上出图最快。Qwen-Image 2.1（能出透明 PNG）要 2026-09-20 之后的引擎，' +
      '旧的 7f410a3 跑不了；装好后设置里钉着旧目录也会自动改用这一版。要配 CUDA 12 运行库（没装会一起下载）',
    target: 'sd-master-1d0a58a-bin-win-cuda12-x64',
    archives: [
      {
        label: 'sd.cpp 1d0a58a CUDA 12',
        fileName: 'sd-master-1d0a58a-bin-win-cuda12-x64.zip',
        urls: github(
          'https://github.com/leejet/stable-diffusion.cpp/releases/download/master-964-1d0a58a/sd-master-1d0a58a-bin-win-cuda12-x64.zip'
        ),
        bytes: 338_016_915,
        sha256: '2f08572e143f0b15a764197ea937d219dd70f0cc7eefb30eb84c9dae6a7cba6d'
      }
    ],
    marker: ['sd-cli.exe', 'ggml-cuda.dll'],
    requires: ['cuda12-runtime'],
    needsNvidia: true,
    vcRuntime: true,
    license: { name: 'MIT', url: 'https://github.com/leejet/stable-diffusion.cpp/blob/master/LICENSE' }
  },
  {
    id: 'sd-vulkan',
    providers: ['sd'],
    name: 'sd.cpp 出图引擎（Vulkan 新版）',
    version: '1d0a58a',
    note:
      '和上面 CUDA 版同一版本，A 卡 / 核显 / 没装 CUDA 的机器用。安装包自带的 Vulkan 版是 7f410a3，' +
      '跑不了 Qwen-Image 2.1；装了这个之后引擎选 Vulkan 时自动用新版',
    target: 'sd-master-1d0a58a-bin-win-vulkan-x64',
    archives: [
      {
        label: 'sd.cpp 1d0a58a Vulkan',
        fileName: 'sd-master-1d0a58a-bin-win-vulkan-x64.zip',
        urls: github(
          'https://github.com/leejet/stable-diffusion.cpp/releases/download/master-964-1d0a58a/sd-master-1d0a58a-bin-win-vulkan-x64.zip'
        ),
        bytes: 30_155_040,
        sha256: '74211cb5c382aec2aeb086b64f2fdf525efec5faec4200a2d3257bc2328954ab'
      }
    ],
    marker: ['sd-cli.exe', 'ggml-vulkan.dll'],
    vcRuntime: true,
    license: { name: 'MIT', url: 'https://github.com/leejet/stable-diffusion.cpp/blob/master/LICENSE' }
  },
  {
    // 不挂在任何本地引擎的设置页下面：3D合成「摄像机跟踪」节点第一次跟踪时在节点面板里下载（main/colmapService.ts）
    id: 'colmap-cpu',
    providers: [],
    name: 'COLMAP 摄像机跟踪引擎（CPU 版）',
    version: '4.2.1',
    note:
      '3D合成「摄像机跟踪」用：从视频里解出每一帧的摄像机和场景点云（SIFT 特征 + GLOMAP 全局重建）。' +
      '官方 Windows 版里不带 CUDA 的那个包，只装命令行要用的 colmap.exe 和 DLL（测试程序不要）',
    target: 'colmap-4.2.1-nocuda',
    archives: [
      {
        label: 'COLMAP 4.2.1',
        fileName: 'colmap-x64-windows-nocuda.zip',
        urls: github('https://github.com/colmap/colmap/releases/download/4.2.1/colmap-x64-windows-nocuda.zip'),
        bytes: 127_731_595,
        sha256: 'c493d88cb4a43f21afba42cb55bf786e5434a0420e73db0ba1454c5d8b3686ae',
        dir: 'bin',
        skipSuffix: ['_test.exe']
      }
    ],
    marker: ['colmap.exe', 'ceres.dll', 'Qt6Core.dll', 'sqlite3.dll'],
    // 不补 VC++ 运行库：COLMAP 4.2.1 是 v145 工具集编的，随包那份旧的放到它旁边反而会让它起不来（见 colmapService 的启动自检）
    license: { name: 'BSD-3-Clause', url: 'https://github.com/colmap/colmap/blob/main/LICENSE.txt' }
  },
  {
    // ONNX Runtime 的 CUDA 后端（COLMAP 的 ALIKED 特征 / 暴力匹配在显卡上跑）要它；只给 colmap-cuda 当依赖
    id: 'cudnn9-runtime',
    providers: [],
    name: 'cuDNN 9 运行库（NVIDIA 官方）',
    version: '9.12.0',
    note: 'NVIDIA 官方 redist 包（CUDA 12 版），只装运行时 DLL。COLMAP 的 N 卡加速版要它；需要 N 卡和较新的显卡驱动',
    target: 'cudnn9-cu12-win-x64',
    archives: [
      {
        label: 'cuDNN 9.12.0.46',
        fileName: 'cudnn-windows-x86_64-9.12.0.46_cuda12-archive.zip',
        urls: [`${NVIDIA_CUDNN}/windows-x86_64/cudnn-windows-x86_64-9.12.0.46_cuda12-archive.zip`],
        bytes: 550_446_499,
        sha256: '47e83e940946a13d9707cbdde6886b8750110185354e8a3d9b5e9de52e4bec2e',
        files: CUDNN_DLLS
      }
    ],
    marker: CUDNN_DLLS,
    needsNvidia: true,
    license: { name: 'NVIDIA cuDNN SLA', url: 'https://docs.nvidia.com/deeplearning/cudnn/backend/latest/reference/eula.html' }
  },
  {
    // 和 colmap-cpu 一样不挂在设置页下：3D合成「摄像机跟踪」在 N 卡电脑上第一次跟踪时下载（main/colmapService.ts）
    id: 'colmap-cuda',
    providers: [],
    name: 'COLMAP 摄像机跟踪引擎（N 卡加速版）',
    version: '4.2.1',
    note:
      '官方 Windows 版里带 CUDA 的那个包 + COLMAP 发布页的 ALIKED 特征模型（BSD-3）和暴力匹配模型：找特征点、前后帧匹配在显卡上跑，' +
      '重建还在 CPU 上（官方包没编进 GPU 平差）。路面推进镜头 378 帧标准档实测（RTX 4070 SUPER）：CPU 版约 13 分钟、加速版约 4～5 分钟。' +
      '要配 cuDNN 9 和 CUDA 12 运行库（没装会一起下载）',
    target: 'colmap-4.2.1-cuda',
    archives: [
      {
        label: 'COLMAP 4.2.1（CUDA）',
        fileName: 'colmap-x64-windows-cuda.zip',
        urls: github('https://github.com/colmap/colmap/releases/download/4.2.1/colmap-x64-windows-cuda.zip'),
        bytes: 414_666_626,
        sha256: 'e9c5cbd84c2ea986d2e970a2473fc2d2e6b34a2cdcf5d3df2765c319a63af881',
        dir: 'bin',
        skipSuffix: ['_test.exe']
      },
      {
        label: 'ALIKED 特征模型',
        fileName: 'aliked-n16rot.onnx',
        urls: github('https://github.com/colmap/colmap/releases/download/3.13.0/aliked-n16rot.onnx'),
        bytes: 2_997_054,
        sha256: '39c423d0a6f03d39ec89d3d1d61853765c2fb6a8b8381376c703e5758778a547',
        raw: true
      },
      {
        // 不用 LightGlue（aliked-lightglue.onnx，46 MB）：视频前后帧离得近，暴力匹配（余弦相似度 + 互为最近）就够，
        // 实测匹配比 LightGlue 快约 4 倍、摄像机路线离参考更近（tmp-audit/_out/gpu-compare.txt）
        label: 'ALIKED 暴力匹配模型',
        fileName: 'bruteforce-matcher.onnx',
        urls: github('https://github.com/colmap/colmap/releases/download/3.13.0/bruteforce-matcher.onnx'),
        bytes: 5_014,
        sha256: '3c1282f96d83f5ffc861a873298d08bbe5219f59af59223f5ceab5c41a182a47',
        raw: true
      }
    ],
    marker: ['colmap.exe', 'onnxruntime.dll', 'onnxruntime_providers_cuda.dll', 'aliked-n16rot.onnx', 'bruteforce-matcher.onnx'],
    requires: ['cuda12-runtime', 'cudnn9-runtime'],
    needsNvidia: true,
    license: { name: 'BSD-3-Clause', url: 'https://github.com/colmap/colmap/blob/main/LICENSE.txt' }
  }
]

/**
 * 认得的 sd.cpp 发布版本，**旧 → 新**（目录名里那段 7 位提交号：`sd-master-<提交号>-bin-win-…`）。
 *
 * 用处在 main/localRuntime.ts 的 resolveSdEngine：设置里的引擎目录 / sd-cli 路径是**写死的绝对路径**
 * （默认设置就钉着 7f410a3 那个目录），「下载引擎」装好新版后不会去改设置 ——
 * 不处理的话新版躺在库里永远用不上，Qwen-Image 2.1 一跑就报不认识的模型。
 * 所以设置指向这张表里较旧的一版、而库里有同类型（CUDA / Vulkan）的较新版时，用较新的。
 * 不在表里的目录（用户自己编的、别处拷来的）一律照设置用，不替人做主。
 *
 * 升级引擎包时把新提交号**追加到末尾**。
 */
export const SD_ENGINE_BUILDS = ['7f410a3', '1d0a58a'] as const

/**
 * 从引擎目录名里认出版本：返回 { build, rank, variant }，认不出返回 null。
 * variant 是 `cuda12-x64` / `vulkan-x64` 这一段，换版本时只在同 variant 里找。
 */
export function sdEngineBuildOf(dirName: string): { build: string; rank: number; variant: string } | null {
  const match = /^sd-master-([0-9a-f]{7,})-bin-win-(.+)$/i.exec(dirName.trim())
  if (!match) return null
  const build = match[1].toLowerCase()
  return { build, rank: (SD_ENGINE_BUILDS as readonly string[]).indexOf(build), variant: match[2].toLowerCase() }
}

/**
 * 引擎目录是不是**至少**这一版（按 {@link SD_ENGINE_BUILDS} 的先后）。
 * 认不出（目录名不是发布包的样子、提交号不在表里）返回 undefined —— 由调用方决定认不出时怎么办，一般是照老规矩、不拦。
 */
export function sdEngineAtLeast(dirName: string, build: string): boolean | undefined {
  const found = sdEngineBuildOf(dirName)
  const need = (SD_ENGINE_BUILDS as readonly string[]).indexOf(build.toLowerCase())
  if (!found || found.rank < 0 || need < 0) return undefined
  return found.rank >= need
}

/**
 * 从这一版起引擎有 `--flash-attn on|off|auto[,模块=开关]`（默认 auto），老的 `--diffusion-fa` 变成
 * 「--flash-attn off,diffusion=on」的别名 —— 照旧传它反倒把文本编码器和 VAE 的 flash attention 关掉。
 */
export const SD_FLASH_ATTN_MODE_BUILD = '1d0a58a'

export function enginePack(id: string): EnginePack | undefined {
  return ENGINE_PACKS.find((pack) => pack.id === id)
}

export function enginePackBytes(pack: EnginePack): number {
  return pack.archives.reduce((sum, archive) => sum + archive.bytes, 0)
}

export type EnginePackStatus = {
  id: string
  providers: EngineProviderId[]
  name: string
  version: string
  note: string
  license: { name: string; url: string }
  needsNvidia: boolean
  requires: string[]
  /** 这个包自己要下载的字节数（不含依赖） */
  downloadBytes: number
  /** 装到哪 */
  dir: string
  installed: boolean
  /** 还缺的 marker 文件（没装 = 全部） */
  missing: string[]
  /** 正在下载 / 安装（可能是别的窗口点的） */
  running: boolean
}

export type EngineCatalogStatus = {
  libRoot: string
  nvidia: { ok: boolean; name: string }
  packs: EnginePackStatus[]
}

export type EngineDownloadProgress = {
  id: string
  /** 当前在处理哪个压缩包，给人看 */
  step: string
  phase: 'download' | 'verify' | 'extract' | 'install' | 'done' | 'error'
  received: number
  total: number
  percent: number
  message: string
}

export type EngineDownloadResult = {
  ok: boolean
  message: string
  dir?: string
}
