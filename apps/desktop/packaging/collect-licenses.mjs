/**
 * 生成第三方许可清单（npm run dist 里，electron-builder 之前跑）。
 *
 * 产物：out/licenses/THIRD-PARTY-LICENSES.txt（electron-builder.yml 的 extraResources 把它带到
 * 安装目录的 licenses/ 下，「关于 → 开源组件」里可以直接打开）。
 *
 * 为什么必须有这份文件：MIT / BSD / ISC / Apache-2.0 这些许可都要求「分发时保留版权声明和许可文本」，
 * LGPL（FFmpeg）还要求随分发提供许可副本。只在界面上写一句「遵循各自许可」是不够的。
 *
 * 怎么收集：
 * - npm 依赖：从 apps/desktop 的 dependencies 出发**递归**解析整个生产依赖闭包（monorepo 有 hoisting，
 *   所以每一级都要从当前目录往上找 node_modules），读各自 package.json 的 license 字段和 LICENSE 文件正文。
 *   不靠人工维护清单 —— 依赖变了这里自动跟着变。
 * - 原生引擎 / 随包资源：它们不在 node_modules 里（是外部二进制和素材），用下面的 NATIVE 表维护，
 *   每项写明用途、上游地址、许可。拿不准的一律标注「以上游为准」而不是猜一个。
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(appDir, 'out', 'licenses')

/** 许可正文的候选文件名（各家写法不一） */
const LICENSE_FILES = [
  'LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENCE', 'LICENCE.md', 'LICENCE.txt',
  'LICENSE-MIT', 'LICENSE-MIT.txt', 'LICENSE-APACHE', 'LICENSE-APACHE.txt',
  'COPYING', 'COPYING.txt', 'COPYING.LESSER', 'ARPHICPL.TXT'
]
/** 一并收录的附加声明文件（Apache-2.0 的 NOTICE 必须随分发保留） */
const NOTICE_FILES = ['NOTICE', 'NOTICE.txt', 'NOTICE.md']

/**
 * 原生引擎与随包资源（不在 node_modules）。
 * 许可以各项目上游为准；这里的 license 字段只写能确认的，其余写「以上游为准」。
 */
const NATIVE = [
  {
    name: 'Electron（含 Chromium、Node.js）',
    use: '应用运行平台',
    url: 'https://github.com/electron/electron',
    license: 'MIT（Chromium 及其组件见安装目录下的 LICENSES.chromium.html）',
    note: 'Electron 自带的 LICENSE.electron.txt 与 LICENSES.chromium.html 已随安装包放在程序根目录。'
  },
  {
    name: 'FFmpeg',
    use: '音视频解码、编码、混音、响度处理',
    url: 'https://ffmpeg.org/',
    license:
      'LGPL-3.0-or-later（本软件使用的是 LGPL 动态库构建：配置里 --enable-version3、未开 --enable-gpl / --enable-nonfree，\n' +
      '    显式 --disable-libx264 / --disable-libx265 / --disable-libfdk-aac；以 DLL 形式动态调用，未静态链接）',
    note:
      'FFmpeg 以独立可执行文件与动态库形式随包分发，可自行替换为同版本的其他 LGPL 构建。\n' +
      '    其完整许可正文见安装目录：库\\ffmpeg-n8.1-latest-win64-lgpl-shared-8.1\\LICENSE.txt\n' +
      '    源码获取：https://ffmpeg.org/download.html'
  },
  {
    name: 'Node.js（独立运行时）',
    use: '运行 MotionGit .motion 模板自带的制作脚本（库\\node-runtime\\node.exe）',
    url: 'https://nodejs.org/',
    license: 'MIT（含 V8、libuv、OpenSSL 等组件的许可，正文见安装目录：库\\node-runtime\\LICENSE）',
    note: '官方发行版 node-v22 win-x64 原样分发，未修改。'
  },
  {
    name: 'whisper.cpp',
    use: '本地语音转写（词级时间戳）',
    url: 'https://github.com/ggml-org/whisper.cpp',
    license: 'MIT'
  },
  {
    name: 'stable-diffusion.cpp',
    use: '本地 GPU 文生图 / 图像编辑',
    url: 'https://github.com/leejet/stable-diffusion.cpp',
    license: 'MIT'
  },
  {
    name: 'audio.cpp',
    use: '本地配音（TTS）、AI 配乐、人声分离、强制对齐',
    url: 'https://github.com/0xShug0/audio.cpp',
    license: 'Apache-2.0（Copyright ShugoAI LLC）',
    note:
      '引擎与模型权重是两件事：模型各有自己的许可，程序内下载前会标注。\n' +
      '    注意 YuE2 系列权重为 CC-BY-NC-4.0（仅限非商用），商用请改用钢琴卷帘编曲（内置音色可商用）。'
  },
  {
    name: 'sherpa-onnx',
    use: '轻量语音识别与合成（按需下载的引擎包）',
    url: 'https://github.com/k2-fsa/sherpa-onnx',
    license: 'Apache-2.0'
  },
  {
    name: 'YuNet 人脸检测模型',
    use: '排版避开人脸、视频人脸跟踪',
    url: 'https://github.com/opencv/opencv_zoo',
    license: 'MIT（Copyright (c) 2020 Shiqi Yu，正文见 resources\\mg\\models\\yunet\\LICENSE）'
  },
  {
    name: 'Beat This! 节拍检测模型（ONNX 转换 + int8 量化版）',
    use: 'AI 节拍 / 强拍检测：配乐适配、音频节拍检测、卡点技能',
    url: 'https://github.com/CPJKU/beat_this',
    license: 'MIT（Copyright (c) 2024 Institute of Computational Perception, JKU Linz, Austria；从官方 final0 权重导出，正文见 resources\\mg\\models\\beat-this\\LICENSE）'
  },
  {
    name: 'MediaPipe Face Mesh V2 关键点模型（ONNX 转换版）',
    use: '美颜 / 人脸变形：逐帧 478 个五官点',
    url: 'https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker（转换：https://huggingface.co/senty-au/face_landmarks_detector-ONNX）',
    license: 'Apache-2.0（模型与权重 © Google LLC，只改了文件格式；正文见 resources\\mg\\models\\facemesh\\LICENSE）'
  },
  {
    name: 'Segment Anything（SAM）',
    use: '交互式分割与跟踪（按需下载的模型）',
    url: 'https://github.com/facebookresearch/segment-anything',
    license: 'Apache-2.0（模型权重以上游发布页为准）'
  },
  {
    name: 'HyperFrames（HeyGen, Inc.）',
    use: 'MG 场景模板：45 个 hf-* 示例场景（人名条、标题、数据图表、标注、光效、揭示转场等）改编自其 registry',
    url: 'https://github.com/heygen-com/hyperframes',
    license: 'Apache-2.0（Copyright 2026 HeyGen, Inc.）',
    note:
      '每个改编文件开头的注释都写明了原始路径和改动；修改说明、移植清单与 Apache-2.0 许可全文\n' +
      '    收录在本清单末尾「附录：随包素材的许可原文」。未移植 HyperFrames 标为第三方组件 / 其他许可的条目，\n' +
      '    也不含其图片、视频、音频、字体或捆绑库。'
  },
  {
    name: 'HyperFrames Student Kit（Nate Herk）',
    use:
      'MG 卡片版式库的改编来源（界面上叫「纸拼贴」「暗场极光玻璃」两套，对应上游 style-library 的 01-vox-explainer、02-kallaway），\n' +
      '    已去除品牌字样、品牌色和示意文字里的创作者 / 机构名',
    url: '随包提供',
    license: 'MIT（Copyright (c) 2026 Nate Herk）+ Student Kit Use Permission（允许复制、修改、分发并用于个人或商业视频）',
    note:
      '上游目录名里的「vox」「kallaway」只是风格参考名，与相应创作者或机构无关。两份声明的全文收录在本清单末尾附录，\n' +
      '    也随包放在 resources\\mg\\cards\\NOTICE.md。'
  },
  {
    name: 'mg-styles-15（Vincentwei1021）',
    use: 'MG 风格模板：14 个 style-* 场景（扁平矢量、线条、等轴、手绘、拼贴、液态、形变、包豪斯、合成波、玻璃拟态、综艺花字、贴纸科普、像素、HUD）与 15 种风格的风格指南改编自其成片源码和提示词',
    url: 'https://github.com/Vincentwei1021/mg-styles-15',
    license: 'MIT（Copyright (c) 2026 Vincentwei1021）',
    note:
      '修改说明（换本地资源路径、换字体、文字参数化、抽出原片声音）见 resources\\mg\\styles\\NOTICE.md；\n' +
      '    按原仓库说明，片中的纸张纹理、照片、乐器采样为 CC0 / 公有领域。MIT 许可全文与修改说明收录在本清单末尾附录。'
  },
  {
    name: '随包字体（思源黑体 / 思源宋体、JetBrains Mono、霞鹜漫黑、抖音美好体、缝合像素字体、龙藏体、站酷快乐体、Inter 等）',
    use: '字幕、花字、版式、封面的默认字体（黑体 / 宋体 / 等宽 / 像素等档位）、视频效果的文字遮罩，以及 MG 风格模板的标题与正文',
    url: 'https://fontsource.org（Google Fonts）、https://github.com/bytedance/fonts、https://github.com/TakWolf/fusion-pixel-font',
    license: 'SIL Open Font License 1.1（Luckiest Guy 为 Apache-2.0）',
    note:
      '逐个文件的来源、改动（部分中文字体子集化、Fraunces 切静态实例；抖音美好体因保留字体名而原样分发）和用途见\n' +
      '    resources\\mg\\styles\\_shared\\fonts\\README.md；每个字体家族的版权行与许可全文在同目录 licenses\\，也收录在本清单末尾附录。\n' +
      '    「设置 → 字体」里可下载的字体（站酷系列、马善政毛笔楷书、智漫行书、刘建毛草、滑油字、霞鹜文楷、缝合像素 8/10px、\n' +
      '    Pixelify Sans、Silkscreen 等）同为 OFL 1.1，由用户从 fontsource / GitHub 下载到自己的数据目录，不随安装包分发。'
  },
  {
    name: 'GSAP（GreenSock Animation Platform）',
    use: 'MG 动效场景的补间动画库（场景代码由本软件的 AI 生成，在离屏页面里逐帧渲染成视频）',
    url: 'https://gsap.com/standard-license',
    license: 'GSAP Standard License（Webflow 所有，非开源；自 2025-04-30 起免费、含商业用途）',
    note:
      '条款禁止「用于让用户无需写代码即可构建可视化动画、且与 Webflow 可视化动画构建能力竞争的工具」。\n' +
      '    本软件是视频剪辑软件，GSAP 只在内部用于把 AI 生成的场景代码渲染成视频画面，不对用户暴露 GSAP 的编辑界面；\n' +
      '    GSAP 的版权声明随其文件原样保留。许可原文随 npm 包附在下方第二部分。'
  },
  {
    name: 'NVIDIA CUDA 运行库（cudart、cuBLAS、cuBLASLt）',
    use: 'whisper.cpp 的 CUDA 加速后端（有 NVIDIA 显卡时启用，没有时退回 CPU）',
    url: 'https://docs.nvidia.com/cuda/eula/index.html',
    license: 'NVIDIA CUDA Toolkit EULA —— 这几个文件属于其 Attachment A 列出的可随应用再分发组件（专有，非开源）',
    note:
      '只随包分发 whisper 实际加载的这三个运行库（cudart64_12 / cublas64_12 / cublasLt64_12），未经修改。\n' +
      '    本软件不包含、也不分发 CUDA Toolkit 的其他部分。'
  },
  {
    name: 'Microsoft DirectML（DirectML.dll）',
    use: 'ONNX Runtime 在 Windows 上的 GPU 加速后端（抠像、分割等本地模型推理）',
    url: 'https://www.nuget.org/packages/Microsoft.AI.DirectML',
    license: 'Microsoft Software License Terms（DirectML 可再分发组件，专有，非开源）',
    note: '随 onnxruntime-node 的 Windows 预编译包一同分发，未经修改。许可原文收录在本清单末尾附录。'
  },
  {
    name: 'mediabunny',
    use: '媒体文件的解析与帧读取（预览引擎的帧源）',
    url: 'https://github.com/Vanilagy/mediabunny',
    license: 'MPL-2.0',
    note:
      'MPL-2.0 是「文件级」弱著佐权：本软件未修改 mediabunny 的任何源文件，只作为独立文件调用，\n' +
      '    因此本软件自身代码不受其约束（MPL-2.0 第 3.3 节「Larger Work」）。mediabunny 的源码可从上述地址获取。'
  },
  {
    name: '随包材质贴图（15 张）',
    use: 'MG 图文片场景的纸张、布料、木纹、大理石等真实材质底',
    url: 'https://ambientcg.com、https://polyhaven.com',
    license: 'CC0 1.0 Universal（公共领域，可商用、可改、无需署名）',
    note: '逐张出处见 resources\\mg\\textures\\NOTICE.md'
  },
  {
    name: '地球贴图（2 张）',
    use: 'MG 三维地球场景的昼 / 夜贴图',
    url: 'https://visibleearth.nasa.gov/images/73776、https://earthobservatory.nasa.gov/features/NightLights',
    license: 'NASA 图像使用政策：不受版权保护（public domain），可商用',
    note: '按 NASA 建议，使用其图像时标注「图像来源：NASA」。出处见 resources\\mg\\assets\\earth\\README.txt'
  },
  {
    name: '效果与转场预览素材',
    use: '效果卡片的预览图、转场悬停预览的两段视频（仅用于在界面中演示效果，不作为成片内容）',
    url: 'https://www.pexels.com/license/',
    license: 'Pexels License（可免费商用、无需署名）等',
    note:
      'Pexels 条款禁止「standalone」分发（未经有意义创意处理、内容基本不变的原样售卖 / 分发），\n' +
      '    也禁止在其他图库 / 壁纸平台转售；这些素材在本软件中仅作为效果演示的输入画面使用。'
  }
]

/** 从 startDir 逐级往上找 node_modules/<name>（npm workspaces 会把依赖提升到仓库根） */
function resolvePackage(name, startDir) {
  let dir = resolve(startDir)
  for (let depth = 0; depth < 12; depth += 1) {
    const candidate = join(dir, 'node_modules', name)
    if (existsSync(join(candidate, 'package.json'))) return candidate
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return null
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

/** package.json 的 license 字段（老包可能写成 licenses 数组） */
function licenseOf(pkg) {
  if (typeof pkg.license === 'string' && pkg.license) return pkg.license
  if (pkg.license && typeof pkg.license === 'object' && pkg.license.type) return String(pkg.license.type)
  if (Array.isArray(pkg.licenses)) return pkg.licenses.map((item) => item?.type).filter(Boolean).join(' / ')
  return '(package.json 未声明)'
}

/** 找出包目录里的许可 / 声明正文 */
function licenseTexts(dir) {
  const out = []
  let entries = []
  try {
    entries = readdirSync(dir)
  } catch {
    return out
  }
  const pick = (names) =>
    names
      .map((name) => entries.find((entry) => entry.toLowerCase() === name.toLowerCase()))
      .filter((found, index, list) => found && list.indexOf(found) === index)
  for (const file of [...pick(LICENSE_FILES), ...pick(NOTICE_FILES)]) {
    try {
      const text = readFileSync(join(dir, file), 'utf8').replace(/\r\n/g, '\n').trim()
      // 极长的正文（个别包把整份变更日志塞进 LICENSE）截断，避免清单膨胀到不可读
      if (text) out.push({ file, text: text.length > 20000 ? `${text.slice(0, 20000)}\n…（已截断，完整正文见该包目录）` : text })
    } catch {
      // 读不到就跳过这一份
    }
  }
  return out
}

/**
 * 附录：随包素材 / 原生组件的许可原文。
 *
 * 为什么要把这些正文抄进清单，而不是只指一个路径：
 * - Apache-2.0 第 4 节要求「给接收者一份许可副本」，有 NOTICE 时还要「可读的」NOTICE 副本。
 * - 专有组件（DirectML）的分发条款要随包带上。
 */
const APPENDIX = [
  { title: 'HyperFrames 第三方声明与修改说明（NOTICE）', file: 'resources/mg/examples/NOTICE-hyperframes.txt' },
  { title: 'HyperFrames 许可全文（Apache License 2.0）', file: 'resources/mg/examples/LICENSE-hyperframes.txt' },
  { title: 'HyperFrames Student Kit 卡片库的来源与许可（MIT + Student Kit Use Permission）', file: 'resources/mg/cards/NOTICE.md' },
  { title: '随包材质贴图出处（CC0）', file: 'resources/mg/textures/NOTICE.md' },
  { title: '地球贴图出处（NASA）', file: 'resources/mg/assets/earth/README.txt' },
  { title: 'YuNet 人脸检测模型许可（MIT）', file: 'resources/mg/models/yunet/LICENSE' },
  { title: 'Beat This! 节拍检测模型的来源与转换说明', file: 'resources/mg/models/beat-this/README.txt' },
  { title: 'Beat This! 节拍检测模型许可（MIT）', file: 'resources/mg/models/beat-this/LICENSE' },
  { title: 'MediaPipe Face Mesh V2 关键点模型的来源说明', file: 'resources/mg/models/facemesh/README.txt' },
  { title: 'MediaPipe Face Mesh V2 关键点模型许可（Apache License 2.0）', file: 'resources/mg/models/facemesh/LICENSE' },
  { title: 'Microsoft DirectML 许可条款（DirectML.dll）', file: 'packaging/licenses-extra/DirectML-LICENSE.txt' },
  { title: 'PP-OCRv4 中文文字识别模型的来源说明（直播评论识别）', file: 'resources/mg/models/ppocr/README.txt' },
  { title: 'PP-OCRv4 模型许可（Apache License 2.0）', file: 'resources/mg/models/ppocr/LICENSE' },
  // 方块人口播随包的 Blender 插件（resources\icecube\ice_cube_rig）和 pypinyin（resources\icecube\pylib）：stage-icecube.mjs 先暂存到 out/icecube
  { title: 'Ice Cube Rig（Blender 插件，方块人口播用）来源与修改说明', file: 'out/icecube/ice_cube_rig/NOTICE.txt' },
  { title: 'Ice Cube Rig 许可全文（GNU GPL v3.0 或更新版本）', file: 'packaging/licenses-extra/GPL-3.0-or-later.txt' },
  { title: 'pypinyin 许可（MIT，方块人口播的口型规划用）', file: 'out/icecube/pylib/pypinyin-LICENSE.txt' },
  { title: 'mg-styles-15 许可全文（MIT）', file: 'resources/mg/styles/LICENSE-mg-styles-15.txt' },
  { title: 'mg-styles-15 风格模板的修改说明与素材出处', file: 'resources/mg/styles/NOTICE.md' },
  { title: '风格模板字体清单（来源、改动、用途）', file: 'resources/mg/styles/_shared/fonts/README.md' },
  // 每个字体家族一份：OFL 要求每份字体都带上它的版权行和许可全文
  ...fontLicenseFiles('resources/mg/styles/_shared/fonts/licenses')
]

/** 风格模板字体的许可原文（scripts/build-mg-styles.mjs 整理进来的，一个字体家族一个文件） */
function fontLicenseFiles(rel) {
  const dir = join(appDir, rel)
  if (!existsSync(dir)) return [{ title: '风格模板字体许可', file: `${rel}/（目录不存在）` }]
  return readdirSync(dir)
    .filter((name) => name.endsWith('.txt'))
    .sort()
    .map((name) => ({ title: `字体许可：${name.replace(/\.txt$/, '')}`, file: `${rel}/${name}` }))
}

function appendix(parts, line) {
  parts.push(line)
  parts.push('附录　随包素材与原生组件的许可原文')
  parts.push(line)
  parts.push('')
  for (const item of APPENDIX) {
    const path = join(appDir, item.file)
    parts.push('-'.repeat(78))
    parts.push(item.title)
    parts.push(`（源文件：${item.file}）`)
    parts.push('-'.repeat(78))
    let text = ''
    try {
      text = readFileSync(path, 'utf8').replace(/\r\n/g, '\n').trim()
    } catch {
      text = ''
    }
    if (text) {
      parts.push(text)
    } else {
      parts.push('（构建时没找到这份文件，请核对来源后补上。）')
      console.warn(`[collect-licenses] 附录缺文件：${item.file}`)
    }
    parts.push('')
  }
}

/** 递归收集生产依赖闭包 */
function collectDependencies() {
  const appPkg = readJson(join(appDir, 'package.json'))
  if (!appPkg) throw new Error('读不到 apps/desktop/package.json')
  const found = new Map()
  const missing = new Set()
  const queue = Object.keys(appPkg.dependencies ?? {}).map((name) => ({ name, from: appDir }))
  // 自研包（packages/*）有的是被 electron-vite 直接按别名打进包里、没写在 apps/desktop 的 dependencies 里，
  // 所以把每个工作区包的依赖也当成种子 —— 不然它们引入的第三方库会漏掉。
  const packagesDir = join(appDir, '..', '..', 'packages')
  if (existsSync(packagesDir)) {
    for (const entry of readdirSync(packagesDir)) {
      const wsPkg = readJson(join(packagesDir, entry, 'package.json'))
      if (!wsPkg) continue
      for (const dep of Object.keys(wsPkg.dependencies ?? {})) queue.push({ name: dep, from: join(packagesDir, entry) })
    }
  }
  while (queue.length) {
    const { name, from } = queue.shift()
    if (found.has(name)) continue
    const dir = resolvePackage(name, from)
    if (!dir) {
      missing.add(name)
      continue
    }
    const pkg = readJson(join(dir, 'package.json'))
    if (!pkg) {
      missing.add(name)
      continue
    }
    // 工作区内部包（@kb/*）是自研代码，本身不算第三方 —— 但要继续往下展开它们的依赖：
    // 自研包里用到的第三方库（比如 frame-source 的 mediabunny）同样被打进安装包，同样要列许可。
    // （之前这里直接 continue，导致 @kb/* 引入的第三方依赖整个漏掉。）
    if (name.startsWith('@kb/')) {
      found.set(name, null)
      for (const dep of Object.keys(pkg.dependencies ?? {})) queue.push({ name: dep, from: dir })
      continue
    }
    found.set(name, {
      name,
      version: pkg.version ?? '',
      license: licenseOf(pkg),
      homepage: pkg.homepage || (typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url) || '',
      texts: licenseTexts(dir)
    })
    for (const dep of Object.keys(pkg.dependencies ?? {})) queue.push({ name: dep, from: dir })
    for (const dep of Object.keys(pkg.optionalDependencies ?? {})) queue.push({ name: dep, from: dir })
  }
  const packages = [...found.values()].filter(Boolean).sort((a, b) => a.name.localeCompare(b.name))
  return { packages, missing: [...missing].sort() }
}

function main() {
  const { packages, missing } = collectDependencies()
  const line = '='.repeat(78)
  const parts = []
  parts.push(line)
  parts.push('剪辑高手9527 · 开源版（ClipMaster9527 Open）第三方组件与许可清单')
  parts.push(line)
  parts.push('')
  parts.push(`生成时间：${new Date().toISOString()}`)
  parts.push('')
  parts.push('本软件的时间线合成引擎、动效引擎、界面与业务逻辑为自主开发；')
  parts.push('下列第三方组件按其各自的许可条款使用，版权归各自作者所有。')
  parts.push('')
  parts.push('— 第一部分：原生引擎与随包资源')
  parts.push('— 第二部分：npm 依赖（自动生成，含完整许可正文）')
  parts.push('')

  parts.push(line)
  parts.push('第一部分　原生引擎与随包资源')
  parts.push(line)
  parts.push('')
  for (const item of NATIVE) {
    parts.push(`● ${item.name}`)
    parts.push(`    用途：${item.use}`)
    parts.push(`    许可：${item.license}`)
    parts.push(`    来源：${item.url}`)
    if (item.note) parts.push(`    说明：${item.note}`)
    parts.push('')
  }

  parts.push(line)
  parts.push(`第二部分　npm 依赖（共 ${packages.length} 个）`)
  parts.push(line)
  parts.push('')
  parts.push('【许可类型一览】')
  for (const pkg of packages) parts.push(`  ${pkg.name}@${pkg.version}  —  ${pkg.license}`)
  parts.push('')
  if (missing.length) {
    parts.push(`注：以下依赖在生成时未能解析（可能为可选依赖或未安装）：${missing.join('、')}`)
    parts.push('')
  }
  parts.push(line)
  parts.push('【许可正文】')
  parts.push(line)
  parts.push('')
  for (const pkg of packages) {
    parts.push('-'.repeat(78))
    parts.push(`${pkg.name}@${pkg.version}　许可：${pkg.license}`)
    if (pkg.homepage) parts.push(`来源：${String(pkg.homepage).replace(/^git\+/, '').replace(/\.git$/, '')}`)
    parts.push('-'.repeat(78))
    if (pkg.texts.length) {
      for (const entry of pkg.texts) {
        parts.push(`[${entry.file}]`)
        parts.push(entry.text)
        parts.push('')
      }
    } else {
      parts.push(`（该包目录内未附许可正文文件；许可类型为 ${pkg.license}，完整条款见其来源页面。）`)
      parts.push('')
    }
  }

  appendix(parts, line)

  mkdirSync(outDir, { recursive: true })
  const file = join(outDir, 'THIRD-PARTY-LICENSES.txt')
  writeFileSync(file, `${parts.join('\n')}\n`, 'utf8')
  const kb = Math.round(readFileSync(file).length / 1024)
  console.log(`[collect-licenses] 已生成 ${packages.length} 个 npm 依赖 + ${NATIVE.length} 项原生组件的许可清单（${kb} KB）`)
  if (missing.length) console.log(`[collect-licenses] 未解析的依赖：${missing.join('、')}`)
}

main()
