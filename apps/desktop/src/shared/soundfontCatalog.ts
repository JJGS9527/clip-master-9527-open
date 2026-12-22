import type { SoundFontLicense } from './soundfont'

/**
 * 免费、可商用的第三方 SoundFont 音色库（用户点了才下载；下载前说清楚许可、作者、体积）。
 *
 * ## 挑选标准
 *
 * - 许可允许把用它做出的音乐用于商业用途；要求署名的（CC BY）在 license.attribution 里写明署名文字，界面和渲染结果都会提醒；
 * - 来源是作者本人或官方的发布渠道；能钉版本的地址钉死版本（tag / commit / release）；
 * - 每一项都钉死**内容**：字节数和 sha256 是实际下载后算的，下载完对不上就丢弃
 *   （上游换了文件、镜像被劫持、断点续传拼错了都会被拦下，不会把许可安到别的文件上）；
 *   压缩包两层都钉：压缩包本身，和解出来的那个 sf2；
 * - **不收录**：GPL 等 copyleft 许可的、仅限非商用的、禁止广告用途的、来源或许可说不清的、
 *   从商业硬件 / 软件翻录的音色库（2026-09 核实过被排除的见文件末尾）。
 *
 * 软件本身不分发这些文件：下到资产目录「音色库」，旁边存一份许可说明（`<文件名>.license.json`，含许可原文）。
 * 内置音色库是本软件自研合成的（见 lib/music/gmBank.ts），不在这张表里。
 *
 * ## 为什么不再接 polyphone.io
 *
 * polyphone.io 是 Polyphone（GPL-3.0 的音色编辑器）的社区站，上面的音色库由网友上传、许可各不相同
 * （不少是仅限非商用或没写许可）。软件里不再给这个外链，也不再用 Polyphone 的名字。
 */

/** 清单分组（界面上按组列） */
export type SoundFontCatalogGroup = 'gm' | 'instrument' | 'synth'

export const SOUNDFONT_CATALOG_GROUPS: ReadonlyArray<{ id: SoundFontCatalogGroup; label: string; note: string }> = [
  { id: 'gm', label: '完整音色库（GM 全套）', note: '128 个音色 + 鼓组，一首曲子的所有声部都能配' },
  { id: 'instrument', label: '单件真实乐器', note: '一件乐器的真实录音，比全套音色库里的同类音色更像真的' },
  { id: 'synth', label: '合成器音色（电钢琴、铺底、音效）', note: '做 BGM 的氛围、情绪段落和转场音效很顺手' }
]

/** 压缩包：下载的是它，装进「音色库」的是里面那个 sf2（条目上的 fileName / bytes / sha256 说的是解出来的 sf2） */
export type SoundFontArchive = {
  /** 压缩包文件名（这台电脑解不开时原样放进「音色库」文件夹，让用户手动解压） */
  fileName: string
  format: '7z' | 'tar.bz2'
  bytes: number
  sha256: string
  /** 包里 sf2 的相对路径（日志和说明用；解开后实际按字节数 + sha256 找） */
  member: string
}

export type SoundFontCatalogItem = {
  id: string
  group: SoundFontCatalogGroup
  label: string
  /** 落盘文件名（资产目录「音色库」） */
  fileName: string
  /** 实测字节数（下载后校验；压缩包条目是解出来的 sf2 的） */
  bytes: number
  /** 文件内容的 sha256（小写十六进制）：下载后校验，和「已下载」的判断都按它 */
  sha256: string
  /** 候选下载地址，按顺序试（压缩包条目是压缩包的地址） */
  urls: string[]
  archive?: SoundFontArchive
  /** 许可原文的下载地址（一并存进许可说明里） */
  licenseUrls: string[]
  /** 压缩包里带的许可 / 说明文件（按文件名找，不分大小写）：存进许可说明，不用另外下载 */
  licenseFiles?: string[]
  license: SoundFontLicense
  /** 单件乐器（只有一个预设、放在 0:0）实际对应的 GM 音色号（0 起），见 shared/soundfont.ts SoundFontFile.gmProgram */
  gmProgram?: number
  /** 有什么、适合做什么 */
  note: string
  /** 来源 */
  source: string
}

const CC0_URL = 'https://creativecommons.org/publicdomain/zero/1.0/'

/** FreePats 的单件乐器：CC0（包里带 CC0 法律文本和写明 CC0 的 README） */
function freepatsCc0(author: string): SoundFontLicense {
  return {
    id: 'CC0-1.0',
    name: 'CC0 1.0（公共领域）',
    commercial: true,
    summary: '作者放弃全部权利：可商用、可修改、可再分发，用它做出的作品不用署名',
    author,
    url: CC0_URL
  }
}

/** FreePats 在 GitHub 上发布的单件乐器（7z 包：<名字> SF2-<日期>/ 里一个 sf2 + README.txt + LICENSE.txt） */
function freepatsGithub(o: {
  id: string
  group: SoundFontCatalogGroup
  label: string
  repo: string
  tag: string
  archive: string
  archiveBytes: number
  archiveSha256: string
  member: string
  fileName: string
  bytes: number
  sha256: string
  gmProgram?: number
  author: string
  note: string
}): SoundFontCatalogItem {
  return {
    id: o.id,
    group: o.group,
    label: o.label,
    fileName: o.fileName,
    bytes: o.bytes,
    sha256: o.sha256,
    urls: [`https://github.com/freepats/${o.repo}/releases/download/${o.tag}/${o.archive}`],
    archive: { fileName: o.archive, format: '7z', bytes: o.archiveBytes, sha256: o.archiveSha256, member: o.member },
    licenseUrls: [],
    licenseFiles: ['README.txt', 'LICENSE.txt'],
    license: freepatsCc0(o.author),
    ...(o.gmProgram !== undefined ? { gmProgram: o.gmProgram } : {}),
    note: o.note,
    source: `FreePats 项目（GitHub freepats/${o.repo}，发布 ${o.tag}）`
  }
}

const MIT_FLUID: SoundFontLicense = {
  id: 'MIT',
  name: 'MIT',
  commercial: true,
  summary: '可商用、可修改、可再分发；再分发音色库文件本身时要附上版权和许可声明（用它做出的音乐不需要）',
  author: 'Frank Wen',
  url: 'https://raw.githubusercontent.com/pianobooster/fluid-soundfont/24c5c8a82e2f2cec2497710c6a72e5ccfeca40cd/COPYING'
}

export const SOUNDFONT_CATALOG: readonly SoundFontCatalogItem[] = [
  // ── 完整音色库（GM 全套） ─────────────────────────────────────────────
  {
    id: 'fluidr3-mono',
    group: 'gm',
    label: 'FluidR3 Mono（GM 全套）',
    fileName: 'FluidR3Mono_GM.sf3',
    bytes: 23_712_790,
    sha256: '2aacd036d7058d40a371846ef2f5dc5f130d648ab3837fe2626591ba49a71254',
    urls: [
      'https://raw.githubusercontent.com/musescore/MuseScore/v3.6.2/share/sound/FluidR3Mono_GM.sf3',
      'https://github.com/musescore/MuseScore/raw/v3.6.2/share/sound/FluidR3Mono_GM.sf3'
    ],
    licenseUrls: ['https://raw.githubusercontent.com/musescore/MuseScore/v3.6.2/share/sound/FluidR3Mono_License.md'],
    license: {
      id: 'MIT',
      name: 'MIT',
      commercial: true,
      summary: '可商用、可修改、可再分发；再分发音色库文件本身时要附上版权和许可声明（用它做出的音乐不需要）',
      author: 'Frank Wen（FluidR3）、Michael Cowgill（单声道版）',
      url: 'https://raw.githubusercontent.com/musescore/MuseScore/v3.6.2/share/sound/FluidR3Mono_License.md'
    },
    note: 'MuseScore 3 的默认音色库：GM 128 个音色 + 鼓组，体积小、各声部均衡，配乐打底够用。',
    source: 'MuseScore 3.6.2 官方仓库'
  },
  {
    id: 'musescore-general',
    group: 'gm',
    label: 'MuseScore General（GM + GS）',
    fileName: 'MuseScore_General.sf3',
    bytes: 39_900_972,
    // 镜像上的地址不带版本号（目录里的 VERSION 是 0.2.0，2020-07-10 发布）：靠内容哈希钉死这一版
    sha256: '5b85b6c2c61d10b2b91cddd41efcce7b25cd31c8271d511c73afafbef20b6fa3',
    urls: ['https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/MuseScore_General.sf3'],
    licenseUrls: ['https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/MuseScore_General_License.md'],
    license: {
      id: 'MIT',
      name: 'MIT',
      commercial: true,
      summary: '可商用、可修改、可再分发；再分发或改编音色库本身时要保留作者致谢和版权声明（用它做出的音乐不需要）',
      author: 'S. Christian Collins（基于 FluidR3 / FluidR3 Mono）',
      url: 'https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/MuseScore_General_License.md'
    },
    note: 'FluidR3 Mono 的改良版：钢琴、弦乐、铜管等重新采样和编程，力度层次更细，整体更自然。',
    source: 'MuseScore 官方镜像（俄勒冈州立大学开源实验室），版本 0.2.0'
  },
  {
    id: 'generaluser-gs',
    group: 'gm',
    label: 'GeneralUser GS 2.0（GM + GS）',
    fileName: 'GeneralUser-GS.sf2',
    bytes: 32_319_396,
    sha256: '9575028c7a1f589f5770fccc8cff2734566af40cd26ed836944e9a5152688cfe',
    urls: ['https://raw.githubusercontent.com/mrbumpy409/GeneralUser-GS/684543d5e5efaef08d02be50dcda8d552478fa60/GeneralUser-GS.sf2'],
    licenseUrls: ['https://raw.githubusercontent.com/mrbumpy409/GeneralUser-GS/684543d5e5efaef08d02be50dcda8d552478fa60/documentation/LICENSE.txt'],
    license: {
      id: 'GeneralUser-GS-2.0',
      name: 'GeneralUser GS License v2.0（宽松许可）',
      commercial: true,
      summary: '用它做音乐（个人或商业）不受限制，可以修改；作者说明少量采样取自网上的免费音色库、来源无法百分之百确认',
      author: 'S. Christian Collins',
      url: 'https://raw.githubusercontent.com/mrbumpy409/GeneralUser-GS/684543d5e5efaef08d02be50dcda8d552478fa60/documentation/LICENSE.txt'
    },
    note: '261 个音色 + 13 套鼓组，编程细致（大量用调制器做力度 / 键位变化），同体积里音质最好的一档。',
    source: '作者的 GitHub 仓库（钉死版本 2.0.3）'
  },
  {
    id: 'fluidr3-gm',
    group: 'gm',
    label: 'FluidR3 GM（立体声原版）',
    fileName: 'FluidR3_GM.sf2',
    bytes: 148_398_306,
    sha256: '74594e8f4250680adf590507a306655a299935343583256f3b722c48a1bc1cb0',
    urls: ['https://github.com/pianobooster/fluid-soundfont/releases/download/v3.1/FluidR3_GM.sf2'],
    licenseUrls: ['https://raw.githubusercontent.com/pianobooster/fluid-soundfont/24c5c8a82e2f2cec2497710c6a72e5ccfeca40cd/COPYING'],
    license: MIT_FLUID,
    note: 'FluidR3 的立体声、未压缩原版：GM 128 个音色 + 变体音色 + 31 套鼓组，比单声道版更宽、更饱满。体积大（142 MB），第一次加载要多等一两秒。',
    source: 'GitHub pianobooster/fluid-soundfont 发布 v3.1'
  },

  // ── 单件真实乐器 ──────────────────────────────────────────────────────
  {
    id: 'freepats-upright-kw',
    group: 'instrument',
    label: 'Upright Piano KW（立式钢琴）',
    fileName: 'UprightPianoKW-20220221.sf2',
    bytes: 57_377_848,
    sha256: 'd9f5157720963671906727ca2e12b3293fd822c831bb0de477dd1c5f3ad37108',
    urls: ['https://freepats.zenvoid.org/Piano/UprightPianoKW/UprightPianoKW-SF2-20220221.7z'],
    archive: {
      fileName: 'UprightPianoKW-SF2-20220221.7z',
      format: '7z',
      bytes: 28_832_466,
      sha256: '17c084c6e4205233dc49b34e4bc44a9b2d7c7a2c02b04729ecda77079b07c826',
      member: 'UprightPianoKW-SF2-20220221/UprightPianoKW-20220221.sf2'
    },
    licenseUrls: [],
    licenseFiles: ['readme.txt', 'cc0.txt'],
    license: freepatsCc0('FreePats（Roberto、Gonzalo）'),
    note: '一台 Kawai 立式钢琴的立体声录音（两层力度），温暖、有房间感，适合抒情、Vlog、知识口播的配乐。FreePats 服务器在海外，下载较慢。',
    source: 'FreePats 项目（freepats.zenvoid.org），版本 2022-02-21'
  },
  {
    id: 'freepats-ydp-grand',
    group: 'instrument',
    label: 'YDP Grand Piano（三角钢琴）',
    fileName: 'YDP-GrandPiano-20160804.sf2',
    bytes: 118_398_836,
    sha256: '8757076aecf80abdad1e8f8f6168370399b06f94481796986e6e75ceca09ad21',
    urls: ['https://freepats.zenvoid.org/Piano/YDP-GrandPiano/YDP-GrandPiano-SF2-20160804.tar.bz2'],
    archive: {
      fileName: 'YDP-GrandPiano-SF2-20160804.tar.bz2',
      format: 'tar.bz2',
      bytes: 36_737_684,
      sha256: 'd243dc3e182a60df2a16e92828c1821cf3eb5748b45e2e2bdcfa9cf7af056026',
      member: 'YDP-GrandPiano-SF2-20160804/YDP-GrandPiano-20160804.sf2'
    },
    licenseUrls: [],
    licenseFiles: ['YDP-GrandPiano-20160804.txt'],
    license: {
      id: 'CC-BY-3.0',
      name: 'CC BY 3.0（署名）',
      commercial: true,
      summary: '可商用、可修改、可再分发，但发布用它做出的作品时要署名（写在视频简介或片尾）',
      author: 'FreePats（Roberto）；采样来自 Zenph Studios 为 OLPC 录制的 Yamaha Disklavier Pro',
      url: 'https://creativecommons.org/licenses/by/3.0/',
      // 包里的说明：音色库由 FreePats 以 CC BY 3.0 发布，采样来自 Zenph Studios 为 OLPC 录的 Yamaha Disklavier Pro 多重采样（CC BY）
      attribution: 'YDP Grand Piano soundfont by FreePats (freepats.zenvoid.org), from Zenph Studios Yamaha Disklavier Pro Piano Multisamples for OLPC, CC BY 3.0'
    },
    note: 'Yamaha Disklavier Pro 三角钢琴的多重采样，明亮、干净，88 个键都有。解开后 113 MB。FreePats 服务器在海外，下载较慢。',
    source: 'FreePats 项目（freepats.zenvoid.org），版本 2016-08-04'
  },
  freepatsGithub({
    id: 'freepats-eguitar-clean',
    group: 'instrument',
    label: 'Electric Guitar FSBS Clean（清音电吉他）',
    repo: 'electric-guitar-FSBS-clean',
    tag: '2026-08-07',
    archive: 'EGuitarFSBS-clean-bridge-small-SF2-20260807.7z',
    archiveBytes: 6_599_454,
    archiveSha256: 'bcea7d4c92a1cc6a26e545a218b34e59037d4bab6cf0fce24396428e6934d69c',
    member: 'EGuitarFSBS-clean bridge small SF2-20260807/EGuitarFSBS-clean bridge small 20260807.sf2',
    fileName: 'EGuitarFSBS-clean-bridge-small-20260807.sf2',
    bytes: 10_854_982,
    sha256: 'a58803acd8640a06a0a1a277a16ff4cd2610d9eab5fd6793741db4730c12f594',
    gmProgram: 27,
    author: 'FreePats（Roberto）',
    note: '芬达电吉他直录后过音箱和效果器的清音（琴桥拾音器，精简版），适合轻快的流行、校园、Vlog 配乐。'
  }),
  freepatsGithub({
    id: 'freepats-finger-bass',
    group: 'instrument',
    label: 'Finger Bass YR（指弹电贝斯）',
    repo: 'electric-bass-YR',
    tag: '2019-09-30',
    archive: 'FingerBassYR-SF2-20190930.7z',
    archiveBytes: 2_613_000,
    archiveSha256: 'f5b5cfe04435a9e9037d1f97d515dc596535acf26637db9579d724cd757f179e',
    member: 'FingerBassYR SF2-20190930/FingerBassYR 20190930.sf2',
    fileName: 'FingerBassYR-20190930.sf2',
    bytes: 4_220_300,
    sha256: 'bd1332696f61c0cb254ce7f202fb6b945ff46ccb1dcdd62e345a50bde3afb165',
    gmProgram: 33,
    author: 'Andrea Biasior；FreePats（Roberto）整理',
    note: 'Yamaha RBX 电贝斯的指弹录音，比全套音色库里的贝斯更扎实，流行、放克、Lo-fi 都好用。'
  }),
  freepatsGithub({
    id: 'freepats-ocarina',
    group: 'instrument',
    label: 'Ocarina（陶笛）',
    repo: 'ocarina1',
    tag: '2024-10-02',
    archive: 'Ocarina-SF2-20241002.7z',
    archiveBytes: 3_183_518,
    archiveSha256: '1d48403208a38555503bbd9f65d09815ee4edb10ba01e9a345935ae44c38179c',
    member: 'Ocarina SF2-20241002/Ocarina 20241002.sf2',
    fileName: 'Ocarina-20241002.sf2',
    bytes: 3_226_512,
    sha256: 'e92c42a68cb738663748ce512dfbc7f18c3c3ea38d12df9ce165b249e6da6bc6',
    gmProgram: 79,
    author: 'Xavimart、FreePats（Gonzalo、Roberto）',
    note: '陶笛的真实录音，清亮、带点民族味，适合古风、田园、治愈系配乐。'
  }),
  freepatsGithub({
    id: 'freepats-hang',
    group: 'instrument',
    label: 'Hang D minor（手碟）',
    repo: 'hang-D-minor',
    tag: '2022-03-30',
    archive: 'Hang-D-minor-SF2-20220330.7z',
    archiveBytes: 11_474_857,
    archiveSha256: '72dfe7c1e95898a74bcfb18c58ae4aae6e275454f3f677b163ede8255cac4bfe',
    member: 'Hang-D-minor SF2-20220330/Hang-D-minor 20220330.sf2',
    fileName: 'Hang-D-minor-20220330.sf2',
    bytes: 26_435_672,
    sha256: '6148308e484754c6a5468b344e46ed7b118ae73e12cb20231e2425e2beeef7f5',
    // GM 里没有手碟，按最接近的钢鼓（114）归类
    gmProgram: 114,
    author: 'Mar（演奏）、FreePats（Gonzalo、Roberto）',
    // 实测有声的键：57 62 64 65 67 69 70 72 74（包里的说明写了 C4，但音色库里没有这个键）
    note: 'D 小调手碟的真实录音，空灵、适合冥想、治愈、旅行 Vlog。只有真乐器上的音（A3、D4、E4、F4、G4、A4、B♭4、C5、D5），其余键不出声。'
  }),
  freepatsGithub({
    id: 'freepats-tubular-bells',
    group: 'instrument',
    label: 'Tubular Bells（管钟）',
    repo: 'tubular-bells1',
    tag: '2024-11-30',
    archive: 'TubularBells-SF2-20241130.7z',
    archiveBytes: 9_677_397,
    archiveSha256: 'e62e827ccfc11d843d91d6d54048627c02dbbc5ae56e2cdc1cb8dc5b765ea337',
    member: 'TubularBells SF2-20241130/TubularBells 20241130.sf2',
    fileName: 'TubularBells-20241130.sf2',
    bytes: 18_643_170,
    sha256: '29165c740478c6d87136e4b4ddb9134ad97555f829cc5b6d6fdfcfa2b20cb565',
    gmProgram: 14,
    author: 'Versilian Studios（VCSL 采样，CC0）、FreePats（Roberto）',
    note: '管钟（交响乐里的「钟」），做揭晓、仪式感、转场的钟声很合适。'
  }),
  freepatsGithub({
    id: 'freepats-timpani',
    group: 'instrument',
    label: 'Timpani（定音鼓）',
    repo: 'timpani',
    tag: '2024-08-10',
    archive: 'Timpani-SF2-20240810.7z',
    archiveBytes: 4_723_477,
    archiveSha256: '6a8dff96d9ad109c7ba6155b11f2c2dcc635850cdd43fc1db460f80c45a8e066',
    member: 'Timpani SF2-20240810/Timpani 20240809.sf2',
    fileName: 'Timpani-20240809.sf2',
    bytes: 22_569_396,
    sha256: 'f4f133d63bca297c98143e95c1f3fe5418a2a51d7b1f4d5470971eec7885d87b',
    gmProgram: 47,
    author: 'Versilian Studios（VCSL 采样，CC0）、FreePats（Roberto）',
    note: '交响乐定音鼓：滚奏、重音、史诗感开场和悬念铺垫。'
  }),
  freepatsGithub({
    id: 'freepats-world-percussion',
    group: 'instrument',
    label: 'World Percussion（世界打击乐）',
    repo: 'world-percussion',
    tag: '2020-09-05',
    archive: 'WorldPercussion-SF2-20200905.7z',
    archiveBytes: 5_100_075,
    archiveSha256: '5d72c35572259804091657e094fb094c4ee45ffd4bc37f1708878ef6cfeeb129',
    member: 'WorldPercussion SF2-20200905/WorldPercussion 20200905.sf2',
    fileName: 'WorldPercussion-20200905.sf2',
    bytes: 9_256_408,
    sha256: '0a848e8cb3df5ba9f2720093267fdc4edf9d8512a1a367f7a0365440cb629103',
    // 一个预设里按键位放了 24 种打击乐（不是 GM 鼓组的键位），按打击乐族归类
    gmProgram: 115,
    author: 'Xavimart、FreePats（Gonzalo、Roberto）；康加和响棒来自 VCSL（CC0）',
    note: '卡洪鼓、邦戈、蛋沙锤、铃鼓、拍手、响棒、响板、康加、沙锤、达布卡的真实录音，排在 C3–B4（第 48–71 键），适合手拍节奏和原声小清新 BGM。'
  }),

  // ── 合成器音色 ────────────────────────────────────────────────────────
  freepatsGithub({
    id: 'freepats-fm-piano1',
    group: 'synth',
    label: 'FM Piano 1（DX7 电钢琴）',
    repo: 'fm-piano1',
    tag: '2019-09-16',
    archive: 'FM-Piano1-SF2-20190916.7z',
    archiveBytes: 13_727_542,
    archiveSha256: '543774e268e00eaf13968c53d9a42eada7f13564e559d51534ed552507c971ad',
    member: 'FM-Piano1 SF2-20190916/FM-Piano1 20190916.sf2',
    fileName: 'FM-Piano1-20190916.sf2',
    bytes: 43_783_782,
    sha256: '5bbf457fa4ec98b1007fcae75f8e2f7ab39dbddea7a5f49c974059a5efdf7af4',
    author: 'FreePats（Roberto），用 Hexter 合成器录制',
    note: '仿 Yamaha DX7「E. Piano 1」的经典 FM 电钢琴，80 年代流行、City Pop、Lo-fi 必备；带 4 个力度版本。'
  }),
  freepatsGithub({
    id: 'freepats-new-age',
    group: 'synth',
    label: 'New Age（新世纪铺底）',
    repo: 'new-age',
    tag: '2019-07-30',
    archive: 'NewAge-SF2-20190730.7z',
    archiveBytes: 7_792_228,
    archiveSha256: '016c4b1c3053cdf1067dbe4a0c3a4a8ceb1ae5de31433edde27785f35c3387f4',
    member: 'NewAge SF2-20190730/NewAge 20190730.sf2',
    fileName: 'NewAge-20190730.sf2',
    bytes: 9_667_326,
    sha256: '39a85b39e85a4115bcb8ab99ac2bde3070ab802ba60ca45e15ba34a6bde990f6',
    gmProgram: 88,
    author: 'FreePats（Roberto），用 ZynAddSubFX / Yoshimi 制作',
    note: '带铃音的温暖铺底（GM 铺底 1），适合开场、情绪段落和片尾。'
  }),
  freepatsGithub({
    id: 'freepats-sweep-pad',
    group: 'synth',
    label: 'Sweep Pad（扫频铺底）',
    repo: 'sweep-pad',
    tag: '2019-08-13',
    archive: 'SweepPad-SF2-20190813.7z',
    archiveBytes: 7_588_540,
    archiveSha256: '2a2eb595b47e780fc633391f756e972e87512d61adcb9564c3c27b9ffca3fb63',
    member: 'SweepPad SF2-20190813/SweepPad 20190813.sf2',
    fileName: 'SweepPad-20190813.sf2',
    bytes: 8_414_208,
    sha256: '5a09a1d8ab60d236907572a46af8b4211881e2f8c7325e75f782ad5d7acce433',
    gmProgram: 95,
    author: 'FreePats（Roberto），用 ZynAddSubFX / Yoshimi 制作',
    note: '缓慢扫动的合成氛围（GM 铺底 8），适合科技、悬疑和转场。'
  }),
  freepatsGithub({
    id: 'freepats-synth-choir',
    group: 'synth',
    label: 'Synth Pad Choir（合成人声铺底）',
    repo: 'synth-pad-choir',
    tag: '2020-05-16',
    archive: 'SynthPadChoir-SF2-20200516.7z',
    archiveBytes: 12_594_157,
    archiveSha256: '4a6024721615d15bedff030a7e8259d380fdcef51f2a223961c69dfbbbdb39f1',
    member: 'SynthPadChoir SF2-20200516/SynthPadChoir 20200516.sf2',
    fileName: 'SynthPadChoir-20200516.sf2',
    bytes: 14_381_582,
    sha256: '8688e074a15a40f2d9a251f9a642f67f91b1667ba6f4a1e765b9ee7347260c2d',
    gmProgram: 91,
    author: '快乐爱的小精灵（Elf of Happy and Love）、FreePats（Roberto）',
    note: '空灵的合成人声「啊—」（GM 铺底 4），适合梦幻、感人、宏大的段落。'
  }),
  freepatsGithub({
    id: 'freepats-synth-soundtrack',
    group: 'synth',
    label: 'Synth Soundtrack（电影感铺底）',
    repo: 'synth-soundtrack',
    tag: '20200521',
    archive: 'SynthSoundtrack-SF2-20200521.7z',
    archiveBytes: 18_137_576,
    archiveSha256: '3465a2ba04eb8f1af9904dc2355079aeb93fef515deafb81970851b37fefbd9d',
    member: 'SynthSoundtrack SF2-20200521/SynthSoundtrack 20200521.sf2',
    fileName: 'SynthSoundtrack-20200521.sf2',
    bytes: 20_793_660,
    sha256: '8e99bdb95211875199b1d9b11c6e2650b6607af77cfe1dd4f9a6e3ed63101e33',
    gmProgram: 97,
    author: '快乐爱的小精灵（Elf of Happy and Love）、FreePats（Roberto）',
    note: '宽广、缓慢变化的电影感合成音色（GM 合成效果 2），适合片头和情绪铺垫。'
  }),
  freepatsGithub({
    id: 'freepats-synth-scifi',
    group: 'synth',
    label: 'Synth Sci-Fi（科幻音效）',
    repo: 'synth-scifi',
    tag: '2020-05-17',
    archive: 'SynthSciFi-SF2-20200517.7z',
    archiveBytes: 22_886_392,
    archiveSha256: 'bc4a7508f8e4e6cd463250fb58bf1a362a0e7e57eaddd042b246d6a79fce8fe1',
    member: 'SynthSciFi SF2-20200517/SynthSciFi 20200517.sf2',
    fileName: 'SynthSciFi-20200517.sf2',
    bytes: 25_207_720,
    sha256: '2c4bfbb66da355a9946c15b3845c4a494e9245405befac69fd2760cc033fa805',
    gmProgram: 103,
    author: '快乐爱的小精灵（Elf of Happy and Love）、FreePats（Roberto）',
    note: '未来感、太空感的合成音效（GM 合成效果 8），科技产品展示、科幻题材开场。'
  }),
  freepatsGithub({
    id: 'freepats-synth-goblins',
    group: 'synth',
    label: 'Synth Goblins（奇幻音效）',
    repo: 'synth-goblins',
    tag: '2020-06-12',
    archive: 'SynthGoblins-SF2-20200612.7z',
    archiveBytes: 19_534_910,
    archiveSha256: '01b0be2f96fa2acffe96a4af51a38e36834c7505835d31a04dc48129f366a1d0',
    member: 'SynthGoblins SF2-20200612/SynthGoblins 20200612.sf2',
    fileName: 'SynthGoblins-20200612.sf2',
    bytes: 21_565_652,
    sha256: '434d468021af78ea614d907d6ff83df6a1c4d23addfc74c055eba5ac04f42d87',
    gmProgram: 101,
    author: '快乐爱的小精灵（Elf of Happy and Love）、FreePats（Roberto）',
    note: '诡异、调皮的奇幻合成音效（GM 合成效果 6），游戏、万圣节、悬疑题材。'
  }),
  {
    id: 'fluidr3-gs',
    group: 'synth',
    label: 'FluidR3 GS 音效扩展',
    fileName: 'FluidR3_GS.sf2',
    bytes: 3_201_926,
    sha256: 'aadb5597fb95ea5f7d336999e3c68ad32aa6357027aed7d4d9ff0ac75f2988e6',
    urls: ['https://github.com/pianobooster/fluid-soundfont/releases/download/v3.1/FluidR3_GS.sf2'],
    licenseUrls: ['https://raw.githubusercontent.com/pianobooster/fluid-soundfont/24c5c8a82e2f2cec2497710c6a72e5ccfeca40cd/COPYING'],
    license: MIT_FLUID,
    note: '雨、雷、风、溪流、气泡、鸟叫、狗叫、马蹄、开门关门、汽车、警笛、火车、喷气机、飞船、笑声、尖叫、拳击、心跳、脚步、激光枪、爆炸等 30 个 GS 音效 + 一套音效鼓组，只有 3 MB。没有普通乐器音色。',
    source: 'GitHub pianobooster/fluid-soundfont 发布 v3.1'
  }
]

/*
 * 2026-09 核实过、没有收录的（原因）：
 * - Arachno：作者文档写明主要供私人非商用，商用要作者书面同意，且含 Roland / Korg / Yamaha 硬件的声音；
 * - Timbres of Heaven：All Rights Reserved，未经书面许可不得分发；
 * - FatBoy、SGM、Musyng Kite、Nice-Keys、Chorium、Airfont、Florestan：来源混杂或翻录商业硬件，找不到作者的许可原文；
 * - Sonivox EAS 的 sf2：网上流传的版本是从手机固件移植的，AOSP 里 Apache-2.0 的只有内嵌数据、没有官方 sf2；
 * - FreePats 的 General MIDI 音色集 / 打击乐集、TimGM6mb、ColomboADK：GPL；
 * - Sonatina：CC Sampling Plus，禁止广告用途；
 * - MuldjordKit：CC BY 4.0 可以商用，但键位不是 GM 鼓组、解开 209 MB，暂不收；
 * - Salamander Grand Piano 的 sf2：CC BY 3.0 可以商用，但单个文件 1.18 GB，播放时内存吃不消；
 * - musical-artifacts.com：下载地址对程序一律返回 Cloudflare 验证页，许可标签是上传者自己选的、不可靠。
 */

export function soundfontCatalogItem(id: string): SoundFontCatalogItem | undefined {
  return SOUNDFONT_CATALOG.find((item) => item.id === id)
}

export type SoundFontCatalogStatus = {
  id: string
  group: SoundFontCatalogGroup
  label: string
  fileName: string
  /** 解出来（装进「音色库」）的 sf2 有多大 */
  bytes: number
  /** 要下载多少（压缩包条目是压缩包的大小，否则同 bytes） */
  downloadBytes: number
  archiveFormat?: SoundFontArchive['format']
  license: SoundFontLicense
  note: string
  source: string
  installed: boolean
  /** 装好了的话，在资产目录里的路径 */
  path?: string
  /** 压缩包下好了、但这台电脑没能解开：压缩包放在这里，等用户手动解压 */
  pendingArchive?: string
}

export type SoundFontDownloadProgress = {
  id: string
  received: number
  total: number
  percent: number
  phase: 'download' | 'verify' | 'extract' | 'done' | 'error'
  message: string
}

export type SoundFontDownloadResult = { ok: boolean; message: string; path?: string }

/** 内置音色库的许可（界面上和第三方的放在一起显示） */
export const BUILTIN_SOUNDFONT_LICENSE: SoundFontLicense = {
  id: 'builtin',
  name: '自研',
  commercial: true,
  summary: '本软件自研合成，不含任何第三方采样；用它做出的音乐可以商用'
}

/** 用户自己导入、没有许可说明的音色库 */
export const UNKNOWN_SOUNDFONT_LICENSE: SoundFontLicense = {
  id: 'unknown',
  name: '许可未知',
  commercial: false,
  summary: '自己导入的音色库：软件不知道它的许可。商用前请确认来源允许（很多网上的免费音色库仅限非商用）'
}
