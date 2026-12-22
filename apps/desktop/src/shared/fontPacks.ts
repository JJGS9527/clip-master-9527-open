/**
 * 字体清单：随程序带的开源字体 + 可下载的开源字体。
 *
 * ## 为什么需要这个
 *
 * 排版靠 `measureText` 实测宽度，字体一变换行位置和省略号位置就跟着变；而雅黑 / 苹方 / 宋体 / 楷体 /
 * Segoe UI 都是随系统分发的商业字体，**不能随程序打包再分发**，拿它们出商用成片也得看字体厂商的条款。
 * 要做到「换台机器版式一样、且可嵌入闭源程序商用」，只能用 OFL / Apache 授权的字体：
 *
 * - **随程序带**（{@link BUNDLED_FONTS}）：安装包里本来就有的开源字体文件（resources/mg/styles/_shared/fonts，
 *   原来只给 MG 风格模板的场景页用），启动时按真实族名注册。默认的黑体 / 宋体 / 等宽三档直接落到
 *   思源黑体 / 思源宋体 / JetBrains Mono 上；像素、快乐体、龙藏体、漫黑、抖音美好体这几档也不用下载。
 * - **可下载**（{@link FONT_PACKS}）：设置 → 字体 里一键下载，落在程序自己的目录（`userData/字体`），
 *   随程序走，不装进系统。
 *
 * 两份清单里的每一个都是 **SIL Open Font License 1.1**（类型上也收 Apache 2.0），可商用、可嵌入闭源程序。
 * 系统字体只在 `FONT_FACES` 的 stack 末尾给开源字体缺的字兜底，不随程序分发。
 *
 * ## 地址为什么是两条
 *
 * 和 `localModelPacks.ts` 同一套策略：多源，逐个试，404 或超时就换下一个。
 * 主源 `cdn.jsdelivr.net`、备源 `fastly.jsdelivr.net`（同一个 CDN 的两个入口，
 * 国内对这两个的可达性经常不一样）。
 *
 * 清单里的体积是实测值（对下载地址做 HEAD 拿的 content-length），
 * 用于下载前告诉用户要花多少流量 —— 中文字体动辄一两兆，24 MB 的那个必须先说清楚。
 */

/** 字体授权。与 `fontKit.ts` 的 `FontLicense` 同名同义，这里只收可分发的两种。 */
export type FontPackLicense = 'ofl-1.1' | 'apache-2.0'

/** 设置页里怎么分组显示 */
export type FontPackGroup = 'base' | 'art' | 'pixel'

export const FONT_PACK_GROUPS: ReadonlyArray<{ id: FontPackGroup; label: string }> = [
  { id: 'base', label: '基础字体（黑体 / 宋体 / 圆体 / 楷体 / 等宽）' },
  { id: 'art', label: '艺术字（书法 / 手写 / 标题字）' },
  { id: 'pixel', label: '像素字体' }
]

export type FontPackFile = {
  /** 落盘文件名。同时也是 `kb-media://` 的路径末段 */
  fileName: string
  /** CSS `font-weight`。可变字体给 '100 900' 这样的区间串 */
  weight: string
  /** 候选下载地址，按顺序试 */
  urls: string[]
  /** 实测字节数，用于下载前提示 + 下载后校验 */
  bytes: number
}

export type FontPack = {
  id: string
  /** CSS font-family 名。**必须和 `FONT_FACES` 里 stack 写的逐字一致**，否则下载了也用不上 */
  family: string
  /** 面板上显示的中文名 */
  label: string
  group: FontPackGroup
  /** 装上之后会让哪一档字体变好看（对应 `FONT_FACES` 的 key） */
  faceKeys: string[]
  license: FontPackLicense
  /** 一句话说明它是什么、什么时候值得下 */
  note: string
  files: FontPackFile[]
}

/** 随安装包带的一个字体文件 */
export type BundledFontFile = {
  /** 注册用的族名，必须和 `FONT_FACES` 的 stack 里写的逐字一致 */
  family: string
  weight: string
  /** resources/mg/styles/_shared/fonts 下的文件名 */
  file: string
  license: FontPackLicense
}

function bundled(family: string, weights: string[], fileOf: (weight: string) => string): BundledFontFile[] {
  return weights.map((weight) => ({ family, weight, file: fileOf(weight), license: 'ofl-1.1' }))
}

/**
 * 随安装包带的开源字体，启动时按真实族名注册（主进程 fontLibrary.ts 列出文件，渲染进程 loadBundledFonts）。
 *
 * 文件、来源和许可原文在 resources/mg/styles/_shared/fonts（README.md、licenses/）。
 * 同一个文件有的还以 `KB …` 族名注册给视频效果用（effectFonts.ts），两边互不影响。
 */
export const BUNDLED_FONTS: readonly BundledFontFile[] = [
  ...bundled('Noto Sans SC', ['300', '400', '500', '700', '900'], (w) => `noto-sans-sc-${w}.woff2`),
  ...bundled('Noto Serif SC', ['300', '500', '600', '900'], (w) => `noto-serif-sc-${w}.woff2`),
  ...bundled('JetBrains Mono', ['400', '500', '600'], (w) => `jetbrains-mono-${w}.woff2`),
  ...bundled('Fusion Pixel 12px Proportional SC', ['400'], () => 'fusion-pixel-12.woff2'),
  ...bundled('ZCOOL KuaiLe', ['400'], () => 'zcool-kuaile-400.woff2'),
  ...bundled('Long Cang', ['400'], () => 'long-cang-400.woff2'),
  ...bundled('LXGW Marker Gothic', ['400'], () => 'lxgw-marker-gothic-400.woff'),
  ...bundled('Douyin Sans', ['700'], () => 'douyin-sans-700.ttf'),
  // 西文标题字（封面预设的英文大标题用；只有拉丁字母，汉字落到 FONT_FACES 里给它们配的抖音美好体 / 龙藏体 / 思源宋体）
  ...bundled('Anton', ['400'], () => 'anton-400.woff2'),
  ...bundled('Unbounded', ['800'], () => 'unbounded-800.woff2'),
  ...bundled('Mr Dafoe', ['400'], () => 'mr-dafoe-400.woff'),
  ...bundled('Cormorant Garamond', ['500'], () => 'cormorant-garamond-500.woff2'),
  // 叙事排版 风格2、3、5 的数字字体（西文，只有拉丁字母和数字）
  ...bundled('Sora', ['200', '300'], (w) => `sora-${w}.woff2`),
  ...bundled('IBM Plex Mono', ['500', '600'], (w) => `ibm-plex-mono-${w}.woff2`)
]

/** 随程序带的某个族有哪些字重 */
export function bundledWeightsOf(family: string): string[] {
  return BUNDLED_FONTS.filter((item) => item.family === family).map((item) => item.weight)
}

/** fontsource 的 CDN 有两个入口，国内可达性经常不一样，两个都给上。 */
function fontsourceUrls(pack: string, file: string): string[] {
  const path = `fontsource/fonts/${pack}@latest/${file}`
  return [`https://cdn.jsdelivr.net/${path}`, `https://fastly.jsdelivr.net/${path}`]
}

/** 简体中文子集的单文件 woff2（不是按 unicode-range 分片的那种，一个文件管全部汉字）。 */
function cjkFile(pack: string, weight: string, bytes: number, fileName: string): FontPackFile {
  return {
    fileName,
    weight,
    bytes,
    urls: fontsourceUrls(pack, `chinese-simplified-${weight}-normal.woff2`)
  }
}

function latinFile(pack: string, weight: string, bytes: number, fileName: string): FontPackFile {
  return { fileName, weight, bytes, urls: fontsourceUrls(pack, `latin-${weight}-normal.woff2`) }
}

/**
 * 缝合像素字体在 fontsource 上是「其它来源」的单文件字体：文件名叫 latin，里面其实是整套字形（中文也在），
 * 没有按子集拆开（fontsource 给的 unicodeRange 是空的）。版本 v2024.05.12。
 */
function pixelFile(pack: string, bytes: number, fileName: string): FontPackFile {
  return { fileName, weight: '400', bytes, urls: fontsourceUrls(pack, 'latin-400-normal.woff2') }
}

export const FONT_PACKS: readonly FontPack[] = [
  {
    id: 'noto-sans-sc',
    family: 'Noto Sans SC',
    label: '思源黑体（Noto Sans SC）',
    group: 'base',
    faceKeys: ['sans'],
    license: 'ofl-1.1',
    note: '「黑体」这一档。程序已经自带 300–900 五个字重，字幕、花字、版式默认都用它，不用下载。',
    files: [
      cjkFile('noto-sans-sc', '400', 1_143_000, 'NotoSansSC-Regular.woff2'),
      cjkFile('noto-sans-sc', '700', 1_174_000, 'NotoSansSC-Bold.woff2')
    ]
  },
  {
    id: 'noto-serif-sc',
    family: 'Noto Serif SC',
    label: '思源宋体（Noto Serif SC）',
    group: 'base',
    faceKeys: ['serif'],
    license: 'ofl-1.1',
    note: '「宋体」这一档。程序已自带 300 / 500 / 600 / 900 四个字重；下载补上常规 400 和加粗 700，正文和粗体的笔画粗细更准。',
    files: [
      cjkFile('noto-serif-sc', '400', 1_510_000, 'NotoSerifSC-Regular.woff2'),
      cjkFile('noto-serif-sc', '700', 1_562_000, 'NotoSerifSC-Bold.woff2')
    ]
  },
  {
    id: 'zcool-qingke-huangyou',
    family: 'ZCOOL QingKe HuangYou',
    label: '站酷庆科黄油体',
    group: 'base',
    faceKeys: ['round'],
    license: 'ofl-1.1',
    note: '圆润厚重的标题字。「圆体」这一档在 Windows 上本来整档回退成黑体（面板两个选项同一个字），装上它才真的不一样。只有一个字重。',
    files: [cjkFile('zcool-qingke-huangyou', '400', 1_762_000, 'ZCOOLQingKeHuangYou-Regular.woff2')]
  },
  {
    id: 'lxgw-wenkai',
    family: 'LXGW WenKai',
    label: '霞鹜文楷（完整版，24 MB）',
    group: 'base',
    faceKeys: ['kai'],
    license: 'ofl-1.1',
    note: '「楷体」这一档的首选，简繁日全覆盖、字形工整。代价是 24 MB —— 它是完整 TTF，没有 woff2 单文件版本。流量敏感就先用马善政楷书。',
    files: [
      {
        fileName: 'LXGWWenKai-Regular.ttf',
        weight: '400',
        bytes: 25_575_000,
        /**
         * 只能走 GitHub release。
         *
         * jsDelivr 的 gh 代理对单文件有 20 MB 上限，这个 24 MB 的包会被它拒掉
         * （实测返回失败），所以这里没有 CDN 备源 —— 下不动时只能提示用户
         * 换网络或者改用马善政楷书。版本号写死是有意的：`latest` 会在上游发版
         * 那一刻突然变成另一个文件，而我们对着旧版本实测了体积。
         */
        urls: ['https://github.com/lxgw/LxgwWenKai/releases/download/v1.522/LXGWWenKai-Regular.ttf']
      }
    ]
  },
  {
    id: 'jetbrains-mono',
    family: 'JetBrains Mono',
    label: 'JetBrains Mono（等宽，仅西文）',
    group: 'base',
    faceKeys: ['mono'],
    license: 'ofl-1.1',
    note: '「等宽」这一档的西文部分。程序已自带 400 / 500 / 600，下载补上加粗 700（很小，20 KB）。中文不在这个字体里，会按 stack 继续往后回退 —— 等宽档的中文本来就没有开源对应物。',
    files: [
      latinFile('jetbrains-mono', '400', 21_168, 'JetBrainsMono-Regular.woff2'),
      latinFile('jetbrains-mono', '700', 21_908, 'JetBrainsMono-Bold.woff2')
    ]
  },
  {
    id: 'zcool-kuaile',
    family: 'ZCOOL KuaiLe',
    label: '站酷快乐体',
    group: 'art',
    faceKeys: ['kuaile'],
    license: 'ofl-1.1',
    note: '活泼圆头的标题字，比黄油体更俏皮、笔画更细，适合可爱 / 综艺风的花字和歌词大字。程序已经自带，字体下拉里选「站酷快乐体」。',
    files: [cjkFile('zcool-kuaile', '400', 726_052, 'ZCOOLKuaiLe-Regular.woff2')]
  },
  {
    id: 'zcool-xiaowei',
    family: 'ZCOOL XiaoWei',
    label: '站酷小薇体',
    group: 'art',
    faceKeys: ['xiaowei'],
    license: 'ofl-1.1',
    note: '细瘦的宋楷之间，带一点手写味，文艺 / 抒情歌词和竖排标题好看。只有一个字重。',
    files: [cjkFile('zcool-xiaowei', '400', 2_194_136, 'ZCOOLXiaoWei-Regular.woff2')]
  },
  {
    id: 'ma-shan-zheng',
    family: 'Ma Shan Zheng',
    label: '马善政毛笔楷书',
    group: 'art',
    faceKeys: ['mashan'],
    license: 'ofl-1.1',
    note: '轻量的毛笔楷书（2.6 MB），毛笔味比较重。想要接近系统楷体的观感就选上面的霞鹜文楷。只有一个字重。',
    files: [cjkFile('ma-shan-zheng', '400', 2_708_796, 'MaShanZheng-Regular.woff2')]
  },
  {
    id: 'zhi-mang-xing',
    family: 'Zhi Mang Xing',
    label: '智漫行书',
    group: 'art',
    faceKeys: ['xingshu'],
    license: 'ofl-1.1',
    note: '毛笔行书，连笔流畅、带飞白，适合国风标题、诗句和情绪金句。只有一个字重。',
    files: [cjkFile('zhi-mang-xing', '400', 1_927_040, 'ZhiMangXing-Regular.woff2')]
  },
  {
    id: 'liu-jian-mao-cao',
    family: 'Liu Jian Mao Cao',
    label: '刘建毛草（草书）',
    group: 'art',
    faceKeys: ['maocao'],
    license: 'ofl-1.1',
    note: '毛笔草书，笔势奔放，适合武侠 / 国潮大标题和片名；字形潦草，不适合整段字幕。只有一个字重。',
    files: [cjkFile('liu-jian-mao-cao', '400', 1_954_472, 'LiuJianMaoCao-Regular.woff2')]
  },
  {
    id: 'wdxl-lubrifont-sc',
    family: 'WDXL Lubrifont SC',
    label: '滑油字（WDXL Lubrifont SC）',
    group: 'art',
    faceKeys: ['lubri'],
    license: 'ofl-1.1',
    note: '在站酷庆科黄油体基础上扩展的展示字：笔画粗而匀、转角圆润、字身方正紧凑，适合标题、综艺花字和封面大字。只有一个字重。',
    files: [cjkFile('wdxl-lubrifont-sc', '400', 1_436_776, 'WDXLLubrifontSC-Regular.woff2')]
  },
  {
    id: 'fusion-pixel-10',
    family: 'Fusion Pixel 10px Proportional SC',
    label: '缝合像素字体 10px',
    group: 'pixel',
    faceKeys: ['pixel10'],
    license: 'ofl-1.1',
    note: '10 像素网格的中文像素字（比例宽度），比程序自带的 12px 版更小巧，适合游戏风 / 复古屏幕字。字号取 10 的整数倍最清楚。',
    files: [pixelFile('fusion-pixel-10px-proportional-sc', 413_584, 'FusionPixel10pxProportionalSC.woff2')]
  },
  {
    id: 'fusion-pixel-8',
    family: 'Fusion Pixel 8px Proportional SC',
    label: '缝合像素字体 8px',
    group: 'pixel',
    faceKeys: ['pixel8'],
    license: 'ofl-1.1',
    note: '8 像素网格的中文像素字，点阵感最强、最复古（笔画多的字会糊成一团，适合短词和大字号）。字号取 8 的整数倍最清楚。',
    files: [pixelFile('fusion-pixel-8px-proportional-sc', 332_016, 'FusionPixel8pxProportionalSC.woff2')]
  },
  {
    id: 'pixelify-sans',
    family: 'Pixelify Sans',
    label: 'Pixelify Sans（像素西文）',
    group: 'pixel',
    faceKeys: ['pixelSans'],
    license: 'ofl-1.1',
    note: '圆润一点的像素西文，有常规和加粗两个字重，很小（16 KB）。只有拉丁字母，中文落到程序自带的缝合像素 12px 上。',
    files: [
      latinFile('pixelify-sans', '400', 7_692, 'PixelifySans-Regular.woff2'),
      latinFile('pixelify-sans', '700', 7_904, 'PixelifySans-Bold.woff2')
    ]
  },
  {
    id: 'silkscreen',
    family: 'Silkscreen',
    label: 'Silkscreen（像素西文）',
    group: 'pixel',
    faceKeys: ['silkscreen'],
    license: 'ofl-1.1',
    note: '经典的小号点阵西文（全大写观感），适合 HUD、计分板、游戏标签。只有拉丁字母，中文落到缝合像素 12px 上。',
    files: [
      latinFile('silkscreen', '400', 8_404, 'Silkscreen-Regular.woff2'),
      latinFile('silkscreen', '700', 7_524, 'Silkscreen-Bold.woff2')
    ]
  }
] as const

export function fontPackById(id: string): FontPack | undefined {
  return FONT_PACKS.find((item) => item.id === id)
}

/** 一个包的总字节数（下载前提示用）。 */
export function fontPackBytes(pack: FontPack): number {
  return pack.files.reduce((sum, item) => sum + item.bytes, 0)
}

/** 一个已装好的字体文件，交给渲染进程去 `loadBundledFonts`。 */
export type InstalledFontFile = {
  packId: string
  family: string
  weight: string
  /**
   * 字体文件的**本地绝对路径**。
   *
   * 存路径而不是 `kb-media://` URL：和 musicStore / sfxCatalog 一个口径 ——
   * URL 由渲染层用 `window.desktop.toMediaUrl()` 现算，协议一旦变化只改一处。
   * （渲染进程跑在 `file://` 下，不能直接 `new FontFace(..., 'url(file:///…)')`：
   * Chromium 把每个 file:// 文档当成独立 opaque origin，会被同源策略挡掉。）
   */
  file: string
  license: FontPackLicense
  bytes: number
}

export type FontPackStatus = {
  id: string
  family: string
  label: string
  group: FontPackGroup
  faceKeys: string[]
  license: FontPackLicense
  note: string
  /** 声明的总字节数（只算还要下载的文件；随程序带的字重不算） */
  bytes: number
  /** 已装好的文件数 / 总文件数（随程序带的字重算已装好） */
  have: number
  total: number
  /** 全部文件都在 = 装好了 */
  installed: boolean
  /** 这个包的字重程序全都自带了：不用下载，也不能删 */
  bundled: boolean
  /** 磁盘上实际占用（只算下载到字体目录的文件） */
  diskBytes: number
}

export type FontDownloadProgress = {
  packId: string
  received: number
  total: number
  percent: number
  phase: 'download' | 'verify' | 'done' | 'error'
  message: string
}

export type FontDownloadResult = {
  ok: boolean
  message: string
}

/** 把字节数说成人话。和模型下载那边的口径一致。 */
export function formatFontBytes(bytes: number): string {
  if (bytes <= 0) return '0 MB'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1048576).toFixed(bytes < 10 * 1048576 ? 1 : 0)} MB`
}
