/**
 * AI 对口型（拍的时候嘴没动 / 说的不是这段话，按配音把嘴重新做一遍）：渲染进程 ↔ 主进程共用的类型和模型清单。
 *
 * 两个引擎：
 * - MuseTalk 1.5（内置，默认）：ONNX，onnxruntime-node + DirectML 跑在显卡上，不要 Python。4070 SUPER 上 1080p 约 13–15 帧/秒。
 *   模型第一次用时下载（约 1 GB）：nextgenomni/ngo-media-assets 的 ngo-media-assets-v2.tar（MuseTalk 1.5 UNet int8、
 *   sd-vae-ft-mse 编解码器、whisper-tiny 编码器，MIT），按字节范围只取要的 5 个文件，逐个核对 sha256。
 *   找脸 / 五官点用软件自带的 YuNet + 478 点 FaceMesh（Apache-2.0 / MIT），贴回用的遮罩也是按五官点画的。
 * - LatentSync 1.6（外部备用 · 默认，高质量慢速）：audio.cpp（≥ v0.9.6，Apache-2.0）+ audio-cpp/LatentSync-1.6-GGUF。
 *   慢（约为视频时长的 45 倍）、要 10 GB 左右显存，口型和皮肤纹理明显更好。
 *   许可：代码 Apache-2.0；权重 CreativeML OpenRAIL++-M（可商用，带用途限制）；GGUF 里打包的 InsightFace 找脸权重只许非商用研究
 *   —— 安装包不带。「一键配置外部备用」由用户自己点、确认许可后才从上游下载到用户电脑上。
 * - TBDub 学生版（外部备用，Apache-2.0）：淘宝开源的 6.3B DiT（两步），同步和 LatentSync 一档、画面更自然。
 *   只有 PyTorch 版：一键配置时在用户电脑上用 uv 装一份独立的 Python 3.10 + PyTorch（安装包里不带 Python），
 *   权重约 15 GB；12 GB 显卡要用 ComfyUI-TBDub 的 Windows 补丁逐层从硬盘读权重，一段要约 13 GB 内存，很慢。
 */

/** 模型包所在仓库与钉住的提交（换了提交，字节位置和 sha256 都要重新核对） */
export const MUSETALK_PACK_REPO = 'nextgenomni/ngo-media-assets'
export const MUSETALK_PACK_REV = '58dee6af745aef891e160fe8f84a424817679be3'
export const MUSETALK_PACK_FILE = 'ngo-media-assets-v2.tar'
export const MUSETALK_DIR_NAME = 'musetalk-v15-onnx'

export type LipSyncModelFile = {
  name: string
  /** 在 tar 里的字节起点 */
  offset: number
  bytes: number
  sha256: string
}

/** 只取要用的几个（包里的 blaze_face / face_mesh 不要：用软件自带的找脸和五官点） */
export const MUSETALK_FILES: readonly LipSyncModelFile[] = [
  { name: 'unet_int8.onnx', offset: 5120, bytes: 853_211_160, sha256: '02de46ed47a2863c77030af12ee874b139fab09e8a669380f601dc58122f37e6' },
  { name: 'vae_decoder_fp16.onnx', offset: 853_217_280, bytes: 99_094_635, sha256: 'e292698d6e5f68dcf98afaa0bb0c481b547fcab24391e7e3ab3381c83abc9f66' },
  { name: 'vae_encoder_fp16.onnx', offset: 957_772_800, bytes: 68_427_649, sha256: '56c9eef60daa97388b83321680f3cb48128016b735eb40e1d1349c4a535503be' },
  { name: 'whisper_tiny_encoder_fp16.onnx', offset: 1_026_201_088, bytes: 16_454_911, sha256: 'fd0fd8d357a62e6a1c0a1a333f4b0acc5e139e858edc9d2f7f2de380856f0c38' },
  { name: 'mel_filters_201x80.f32', offset: 957_707_776, bytes: 64_320, sha256: '039ce818842793b3547f84ca19dbf32488538b14016d3cb259342ed6667903c4' },
  { name: 'NOTICE', offset: 952_327_168, bytes: 1528, sha256: '9aa22d92791311c5ae417692fc771b924271d4f921c229e009ab6bb30063305e' },
  { name: 'LICENSE-MIT', offset: 952_325_120, bytes: 1479, sha256: 'c1412a7f3da8bd026cc51ba0f8fa5044e7e0868f661c7abb6c7f190f964469a4' },
  { name: 'LICENSE-Apache-2.0', offset: 952_312_832, bytes: 11_356, sha256: '43070e2d4e532684de521b885f385d0841030efa2b1a20bafb76133a5e1379c1' }
]

export const MUSETALK_BYTES = MUSETALK_FILES.reduce((sum, f) => sum + f.bytes, 0)

export function musetalkPackUrls(): string[] {
  return [
    `https://hf-mirror.com/${MUSETALK_PACK_REPO}/resolve/${MUSETALK_PACK_REV}/${MUSETALK_PACK_FILE}`,
    `https://huggingface.co/${MUSETALK_PACK_REPO}/resolve/${MUSETALK_PACK_REV}/${MUSETALK_PACK_FILE}`
  ]
}

/** GitHub 官方地址 + 国内加速地址（内容由 sha256 把关，加速站换不了文件；和 enginePacks.ts 同一套） */
const github = (url: string): string[] => [url, `https://gh-proxy.com/${url}`, `https://ghproxy.net/${url}`, `https://ghfast.top/${url}`]
/** Hugging Face 钉死提交的地址：国内先走 hf-mirror */
const hf = (repo: string, rev: string, path: string): string[] => [
  `https://hf-mirror.com/${repo}/resolve/${rev}/${path}`,
  `https://huggingface.co/${repo}/resolve/${rev}/${path}`
]

/** 一键配置要下的一个文件（整个文件，按字节核对 sha256） */
export type LipSyncSetupFile = {
  label: string
  /** 相对安装目录的落盘位置（/ 分隔） */
  path: string
  urls: string[]
  bytes: number
  sha256: string
}

/**
 * LatentSync 外部备用（默认）的一键配置：audio.cpp v0.9.6 CUDA 12.4 官方发布包（解到 {LIB}/lipsync-engines/ 下，
 * 保留 model_specs 子目录）+ LatentSync 1.6 GGUF（放到「模型文件」的默认位置）。CUDA 12 运行库走引擎包 cuda12-runtime。
 */
export const LATENTSYNC_SETUP = {
  engineDirName: 'audiocpp-v0.9.6-cuda12.4',
  engine: {
    label: 'audio.cpp v0.9.6（CUDA 12.4）',
    path: 'audio-v0.9.6-bin-windows-x64-cuda12.4.zip',
    urls: github('https://github.com/0xShug0/audio.cpp/releases/download/v0.9.6/audio-v0.9.6-bin-windows-x64-cuda12.4.zip'),
    bytes: 471_249_296,
    sha256: 'ff7783e29b02e9006fa4304b9cdeffa030cd5a184998090f769f0a1d221b2698'
  } satisfies LipSyncSetupFile,
  model: {
    label: 'LatentSync 1.6 模型（q8_0）',
    path: 'latentsync-1.6-q8_0-f16.gguf',
    urls: hf('audio-cpp/LatentSync-1.6-GGUF', '937b95aa98518dff8728541a8a38b94985d90dd1', 'latentsync-1.6-q8_0-f16.gguf'),
    bytes: 2_097_768_128,
    sha256: 'a1bf72c22ab9fe24202f4d4ecff7e9d8076957b111844dd256d5b90e8c53e4a0'
  } satisfies LipSyncSetupFile
} as const

/** 外部备用项的上游页面（设置窗口里的「打开下载页」） */
export const LATENTSYNC_LINKS = {
  engine: 'https://github.com/0xShug0/audio.cpp/releases',
  engineAsset: 'audio-v0.9.6-bin-windows-x64-cuda12.4.zip（或更新版本）',
  model: 'https://huggingface.co/audio-cpp/LatentSync-1.6-GGUF',
  modelFile: 'latentsync-1.6-q8_0-f16.gguf（约 2.0 GB）'
} as const

export const TBDUB_LINKS = {
  code: 'https://github.com/TaoLiveAIGC/TBDub',
  model: 'https://huggingface.co/TaoLiveAIGC/TBDub',
  windows: 'https://github.com/hiroki-abe-58/ComfyUI-TBDub'
} as const

/**
 * TBDub 外部备用的一键配置。装到一个**纯英文路径**的目录（MediaPipe 打不开中文路径）：
 *   uv/uv.exe          astral-sh/uv（单个 exe，装 Python 和依赖用）
 *   python/            uv 装的 CPython 3.10
 *   venv/              运行环境：torch 2.9.0 + cu128，其余照 ComfyUI-TBDub 验证过的锁定清单
 *   TBDub/             上游推理代码（钉死提交）
 *   ComfyUI-TBDub/     社区 Windows 补丁（逐层读权重、MediaPipe 路径、按帧解码），钉死提交
 *   checkpoints/       权重，逐个核对 sha256
 *   tools/ffmpeg.exe   venv 里 imageio-ffmpeg 自带的 ffmpeg（TBDub 写视频要 libx264；软件自带的 LGPL 版没有）
 *   ready.json         装好的标记
 */
export const TBDUB_SETUP = {
  uv: {
    label: 'uv 0.13.10（装 Python 用）',
    path: 'uv/uv-x86_64-pc-windows-msvc.zip',
    urls: github('https://github.com/astral-sh/uv/releases/download/0.13.10/uv-x86_64-pc-windows-msvc.zip'),
    bytes: 15_641_577,
    sha256: '297b3881fe1adfb922becc2c1613202abb41dc83ea5ff43d472aa087ca1f8683'
  } satisfies LipSyncSetupFile,
  python: '3.10',
  /** python-build-standalone 的国内加速（uv 自己核对 Python 包的 sha256） */
  pythonMirrors: ['', 'https://gh-proxy.com/https://github.com/astral-sh/python-build-standalone/releases/download'],
  /**
   * PyTorch 的两个 wheel 先自己下（PyTorch 官方源 / R2 / 阿里云镜像都按单条连接限速，国内实测每条 100–200 KB/s，
   * uv 一条连接下 2.9 GB 要几个小时）：16 条连接分块并行、三个源轮流，核对 sha256 后让 uv 从本地文件装。
   */
  torchWheels: [
    {
      label: 'PyTorch 2.9.0（CUDA 12.8）',
      path: 'wheels/torch-2.9.0+cu128-cp310-cp310-win_amd64.whl',
      urls: [
        'https://download-r2.pytorch.org/whl/cu128/torch-2.9.0%2Bcu128-cp310-cp310-win_amd64.whl',
        'https://download.pytorch.org/whl/cu128/torch-2.9.0%2Bcu128-cp310-cp310-win_amd64.whl',
        'https://mirrors.aliyun.com/pytorch-wheels/cu128/torch-2.9.0%2Bcu128-cp310-cp310-win_amd64.whl'
      ],
      bytes: 2_860_253_536,
      sha256: '397bfff20d46d22692726ca3450f9194a687244fce8fc01b755bf29d715485ee'
    },
    {
      label: 'torchvision 0.24.0（CUDA 12.8）',
      path: 'wheels/torchvision-0.24.0+cu128-cp310-cp310-win_amd64.whl',
      urls: [
        'https://download-r2.pytorch.org/whl/cu128/torchvision-0.24.0%2Bcu128-cp310-cp310-win_amd64.whl',
        'https://download.pytorch.org/whl/cu128/torchvision-0.24.0%2Bcu128-cp310-cp310-win_amd64.whl',
        'https://mirrors.aliyun.com/pytorch-wheels/cu128/torchvision-0.24.0%2Bcu128-cp310-cp310-win_amd64.whl'
      ],
      bytes: 9_014_692,
      sha256: '09a5767d186efe6a065e3a430865143d519bcd88a0d9b14e7865902e61b1aa69'
    }
  ] satisfies LipSyncSetupFile[],
  torchIndex: 'https://download.pytorch.org/whl/cu128',
  pypiMirror: 'https://pypi.tuna.tsinghua.edu.cn/simple',
  pypiMirror2: 'https://mirrors.aliyun.com/pypi/simple',
  code: [
    {
      label: 'TBDub 推理代码',
      path: 'src/TBDub-19e18e4.zip',
      dir: 'TBDub',
      urls: github('https://codeload.github.com/TaoLiveAIGC/TBDub/zip/19e18e4ba8e2a19e6716cb38110ee2de1dae9bb3').slice(0, 1).concat(
        github('https://github.com/TaoLiveAIGC/TBDub/archive/19e18e4ba8e2a19e6716cb38110ee2de1dae9bb3.zip')
      ),
      bytes: 100_890,
      sha256: '62b49484dd723c67e5444e254a47a44fbc5d00b38cf8ecbef7ffcf9081418d11'
    },
    {
      label: 'ComfyUI-TBDub Windows 补丁',
      path: 'src/ComfyUI-TBDub-8a7028e.zip',
      dir: 'ComfyUI-TBDub',
      urls: github('https://codeload.github.com/hiroki-abe-58/ComfyUI-TBDub/zip/8a7028e433356d96f6fb66a048c4b646c930c951').slice(0, 1).concat(
        github('https://github.com/hiroki-abe-58/ComfyUI-TBDub/archive/8a7028e433356d96f6fb66a048c4b646c930c951.zip')
      ),
      bytes: 2_561_390,
      sha256: 'aa909a9afe08ea9c31f65c1638a57a7954e2432659543aecdb9fe44e1cfdf683'
    }
  ],
  weights: [
    { label: 'TBDub 配置', path: 'checkpoints/config.json', urls: hf('TaoLiveAIGC/TBDub', 'b1ac43698859d35bca475301834be9d6133472e2', 'config.json'), bytes: 1855, sha256: '6d4cab684c9173ac024d0e5a26c05d555fc819521ddb43beae83e8c6efdf499e' },
    { label: '空提示词向量', path: 'checkpoints/null_prompt_emb.pt', urls: hf('TaoLiveAIGC/TBDub', 'b1ac43698859d35bca475301834be9d6133472e2', 'null_prompt_emb.pt'), bytes: 4_195_524, sha256: '57d6955bbb65afb6f013189edc7db55dd4f55a9964d8d5fc2c77524147386cb1' },
    { label: '人脸关键点（MediaPipe）', path: 'checkpoints/face_landmarker.task', urls: ['https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'], bytes: 3_758_596, sha256: '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff' },
    { label: 'HuBERT 配置', path: 'checkpoints/hubert-large-ll60k/config.json', urls: hf('facebook/hubert-large-ll60k', 'ff022d095678a2995f3c49bab18a96a9e553f782', 'config.json'), bytes: 1600, sha256: '52e48f7f44bf7f1be327cc3e82368681acf0cc8c5538d757eae9e6685bfe2b16' },
    { label: 'HuBERT 预处理配置', path: 'checkpoints/hubert-large-ll60k/preprocessor_config.json', urls: hf('facebook/hubert-large-ll60k', 'ff022d095678a2995f3c49bab18a96a9e553f782', 'preprocessor_config.json'), bytes: 212, sha256: 'a2254a5b58f72cd4de3632f8eee64f3f098b7c1402128d2f419e7d00ae13e335' },
    { label: 'HuBERT 语音特征', path: 'checkpoints/hubert-large-ll60k/pytorch_model.bin', urls: hf('facebook/hubert-large-ll60k', 'ff022d095678a2995f3c49bab18a96a9e553f782', 'pytorch_model.bin'), bytes: 1_261_920_069, sha256: '45a299050945479a68cffe2ab7a63fd08931718ba18f05a42dbb86a5164178e0' },
    { label: 'Wan2.2 VAE', path: 'checkpoints/Wan2.2_VAE.safetensors', urls: hf('KlingTeam/X-Dub', 'c84e9612b7c1160f06ea609882e12efd83cacbbe', 'Wan2.2_VAE.safetensors'), bytes: 1_409_401_152, sha256: '0e913a2ca571c75fcb63385a8edadcca73454af5842596cb1ad11e4142590996' },
    { label: 'TBDub 学生版模型', path: 'checkpoints/tbdub_student.safetensors', urls: hf('TaoLiveAIGC/TBDub', 'b1ac43698859d35bca475301834be9d6133472e2', 'tbdub_student.safetensors'), bytes: 12_591_523_048, sha256: '4e86900f9744b3650bfe58451ae89b3afba758233a3edf5947516268c1ea11e6' }
  ] satisfies LipSyncSetupFile[],
  /** 运行环境（PyTorch 等）下载 / 装完大约多大 */
  envDownloadBytes: 4.2e9,
  envDiskBytes: 7e9,
  /**
   * 一段（10 秒）的进程峰值约 13 GB（实测，含 CUDA 占的提交）。开跑前系统提交内存至少要空出 10 GB
   * （系统管理的页面文件会跟着涨，不用按 13 GB 卡死），跑的时候到上限的 98% 撑 6 秒就停。
   */
  needCommitGiB: 10
} as const

export const TBDUB_WEIGHT_BYTES = TBDUB_SETUP.weights.reduce((sum, f) => sum + f.bytes, 0)

export type LipSyncSetupTarget = 'latentsync' | 'tbdub'

/** musetalk = 内置；latentsync = 外部备用（默认）；tbdub = 外部备用 */
export type LipSyncEngine = 'musetalk' | 'latentsync' | 'tbdub'

/**
 * 贴回范围：
 * - lips（默认）= 只换嘴唇：原片嘴唇和生成嘴唇（在生成的脸上再跑一遍 478 点 FaceMesh）两个轮廓的并集，外扩一小圈羽化；
 *   下巴、下颌线、脸颊全留原片 —— 头一转就看得见「两层」的就是这几处；
 * - mouth = 嘴和下巴一圈（两颊、下颌留原片）；
 * - jaw = 整个下半张脸（MuseTalk 原样，张嘴幅度大时下巴会跟着动）。
 */
export type LipSyncRegion = 'lips' | 'mouth' | 'jaw'

export type LipSyncStatus = {
  musetalk: {
    installed: boolean
    dir: string
    missing: string[]
    downloading: boolean
    /** 上次推理用的设备：dml = 显卡；cpu；null = 还没跑过 */
    provider: 'dml' | 'cpu' | null
  }
  latentsync: {
    ready: boolean
    binary: string
    model: string
    message: string
  }
  tbdub: {
    ready: boolean
    /** 运行环境目录（纯英文路径） */
    root: string
    message: string
  }
  /** 一键配置外部备用：正在装哪一个（null = 没在装）；上一次的结果（这次启动以来） */
  setup: { running: LipSyncSetupTarget | null; last: { ok: boolean; message: string; at: number } | null }
  /** 这台电脑：有没有 N 卡、内存多大（一键配置面板据此提示） */
  machine: { nvidia: boolean; gpu: string; totalMemGiB: number }
}

export type LipSyncDownloadProgress = {
  received: number
  total: number
  percent: number
  phase: 'download' | 'verify' | 'done' | 'error'
  message: string
}

export type LipSyncDownloadResult = { ok: boolean; message: string; status: LipSyncStatus }

/** 一键配置外部备用的进度 */
export type LipSyncSetupProgress = {
  target: LipSyncSetupTarget
  /** 第几步 / 共几步（从 1 数） */
  step: number
  steps: number
  /** 这一步的进度（不知道总量时 total = 0，界面显示走动的条） */
  received: number
  total: number
  percent: number
  phase: 'download' | 'install' | 'verify' | 'done' | 'error'
  message: string
}

export type LipSyncSetupResult = { ok: boolean; message: string; status: LipSyncStatus; cancelled?: boolean }

/** 一段驱动嘴型的声音：从音频文件 path 的 startSec 处取 durationSec 秒，放在成片的 offsetSec 处 */
export type LipSyncAudioPart = { path: string; startSec: number; offsetSec: number; durationSec: number }

/** Move the driving window only. Keep the timeline, including the mix, unchanged. */
export function advanceLipAudio(parts: LipSyncAudioPart[], advanceMs: number, lengthSec: number): LipSyncAudioPart[] {
  if (!Number.isFinite(advanceMs) || advanceMs === 0) return parts
  const delta = advanceMs / 1000
  return parts.flatMap(part => {
    const start = part.offsetSec - delta
    const offsetSec = Math.max(0, start)
    const durationSec = Math.min(lengthSec, start + part.durationSec) - offsetSec
    if (durationSec <= .02) return []
    return [{ ...part, offsetSec, startSec: part.startSec + (offsetSec - start), durationSec }]
  })
}

export type LipSyncRequest = {
  jobId: string
  engine: LipSyncEngine
  /** 要改嘴的视频素材 */
  videoPath: string
  assetId: string
  /** 素材时间：从哪儿开始、多长（秒） */
  startSec: number
  durationSec: number
  /** 成片帧率（工程帧率） */
  fps: number
  audio: LipSyncAudioPart[]
  /** MuseTalk / TBDub：贴回哪一块 */
  region?: LipSyncRegion
  /** 叠回原片的皮肤纹理（MuseTalk 生成的皮肤偏光滑），默认开 */
  texture?: boolean
  /** 生成的皮肤颜色对齐原片，默认开 */
  colorMatch?: boolean
}

export type LipSyncProgress = {
  jobId: string
  phase: 'face' | 'load' | 'audio' | 'render' | 'encode'
  done: number
  total: number
  message: string
}

export type LipSyncResult =
  | {
    ok: true
    /** 成片（只有画面，没有声音：声音还是时间线上那条配音） */
    path: string
    frames: number
    fps: number
    ms: number
    engine: LipSyncEngine
    provider?: 'dml' | 'cpu' | 'cuda'
    /** 多少帧没找到脸（这些帧保持原样） */
    noFace: number
    message: string
  }
  | { ok: false; message: string; cancelled?: boolean; missingModel?: boolean }

/** 一次最多处理多长（秒） */
export const LIPSYNC_MAX_SEC = 10 * 60
