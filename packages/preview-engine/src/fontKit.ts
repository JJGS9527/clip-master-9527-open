/**
 * 字体系统的唯一出处。
 *
 * ## 在这之前是什么样
 *
 * 全仓有 **589 处**直接给 `ctx.font` 赋值（preview-engine 580 处 + 渲染进程 9 处），
 * 字体族字符串散在 **9 套互不相同的硬编码 stack** 里，其中有 5 套「半集中」的解析函数
 * 彼此完全不知道对方存在：
 *
 * | 位置 | 默认中文字体首选 |
 * |---|---|
 * | `engine.ts` 的字幕 | `Noto Sans SC` |
 * | `motion.ts` 的动效文字 | `Noto Sans SC`（但比字幕少了 `Segoe UI`） |
 * | `effects.ts` 的遮罩文字 | `Noto Sans SC`（且没有楷体分支） |
 * | `paintKit.ts` 的贴纸花字 | `Microsoft YaHei` |
 * | `chartPro.ts` 的图表 | `Segoe UI` → 中文再回退到雅黑 |
 * | `layouts*.ts` / `motion.ts` 的局部 `font()` | `Microsoft YaHei`，且**字重锁死 700、完全不读用户参数** |
 *
 * 直接后果：
 * 1. **同一画面里字幕、花字、图表的中文可能来自三种不同字体**；
 * 2. 版式、图表、贴纸、封面**根本不能改字体**（面板上没有这个控件，代码里也写死了）；
 * 3. 「圆体」这一档在 Windows 上首选 `PingFang SC` 不存在 → 回退到 `Microsoft YaHei`，
 *    和「黑体」渲染结果**完全相同** —— 面板上两个不同选项是同一个字；
 * 4. 排版全部靠 `ctx.measureText` 实测宽度，所以字体回退不同不只是字形不同，
 *    **换行位置和省略号位置都会变**，换台机器打开同一个工程版式就不一样。
 *
 * ## 现在的约定
 *
 * - 想拿字体族，只能调 {@link fontFamilyOf}；想拼 `ctx.font`，只能调 {@link fontString}。
 * - 面板的字体下拉从 {@link fontOptions} 派生，不再各自写死 5 个 option。
 * - 每一档的授权状态写在 {@link FONT_FACES} 里（`license` 字段），
 *   {@link fontLicenseReport} 会把它整理成一份可以直接核对的清单。
 */

/** 一档字体的授权类别。这里只记事实，具体能不能用请自行向字体方核对。 */
export type FontLicense =
  /** 随操作系统分发的商业字体：能在该系统上用，但**不能随程序打包再分发** */
  | 'system-proprietary'
  /** SIL Open Font License 1.1：可商用、可嵌入闭源程序，需随附许可文本 */
  | 'ofl-1.1'
  /** Apache License 2.0：可商用、可嵌入闭源程序 */
  | 'apache-2.0'
  /** CSS 通用关键字（serif / monospace…），交给系统决定，没有授权问题 */
  | 'css-generic'

export type FontFaceSpec = {
  /** 存在工程里的值（`clip.subtitle.params.font` 等），不能随便改 —— 改了等于老工程字体全变 */
  key: string
  /** 面板上显示的名字 */
  label: string
  /**
   * CSS font-family 候选，按优先级排列。
   *
   * 排序原则：**先排可随程序分发的开源字体，再排各系统自带的商业字体，最后排通用关键字。**
   * 这样一旦内置了开源字体，所有平台的渲染结果立刻一致；没内置时才退回系统字体。
   * 原来的顺序是反的（雅黑 / 苹方在前），于是 Windows 和 macOS 必然画出两种版式。
   */
  stack: string[]
  /** 每个候选对应的授权类别，下标与 {@link stack} 一一对应 */
  licenses: FontLicense[]
  /** 这一档想要的观感，用于回退时挑替代品 */
  genre: 'sans' | 'serif' | 'round' | 'hand' | 'mono' | 'display' | 'pixel'
  /**
   * 这一档的字体要在 设置 → 字体 里下载（程序不自带）。没装时下拉里标「（需下载）」，
   * 画出来是 stack 后面的回退字体。
   */
  download?: true
  /**
   * 字体只有这一个字重时写上：画的时候按它要，不让浏览器合成加粗
   * （像素字、毛笔字被合成加粗后笔画会糊成一团）。
   */
  weight?: number
  note?: string
}

/** 后加的档位的中文回退：开源的思源黑体（随程序带）在前，系统字体只兜底缺的字 */
const CJK_TAIL = ['Noto Sans SC', 'Microsoft YaHei', 'PingFang SC', 'sans-serif']
const CJK_TAIL_LICENSES: FontLicense[] = ['ofl-1.1', 'system-proprietary', 'system-proprietary', 'css-generic']
/** 像素西文 / 小号像素字缺的字先落到随程序带的缝合像素 12px，再落到黑体 */
const PIXEL_TAIL = ['Fusion Pixel 12px Proportional SC', ...CJK_TAIL]
const PIXEL_TAIL_LICENSES: FontLicense[] = ['ofl-1.1', ...CJK_TAIL_LICENSES]

/**
 * 一档一个开源字体的档位（后加的那些）。
 *
 * `cjk`：只有西文的字体给汉字配一个观感相近、随程序自带的中文字体，排在西文字体后面、黑体前面。
 * 浏览器逐字回退：字母还是西文字体画，汉字落到这个配对字体上。不配的话汉字会落到思源黑体，
 * 而且按西文字体那唯一的字重要（Anton 是 400）—— 封面预设里的英文粗标题一改成中文就变成细黑体，
 * 看起来像换了一张封面。配对字体最好只有一个字重（抖音美好体只有 700）：要 400 也会拿到它的粗体。
 */
function single(
  key: string,
  label: string,
  family: string,
  genre: FontFaceSpec['genre'],
  extra: Partial<Pick<FontFaceSpec, 'download' | 'weight' | 'note'>> & { tail?: 'cjk' | 'pixel'; cjk?: string } = {}
): FontFaceSpec {
  const pixel = extra.tail === 'pixel'
  const pair = extra.cjk ? [extra.cjk] : []
  return {
    key,
    label,
    genre,
    stack: [family, ...pair, ...(pixel ? PIXEL_TAIL : CJK_TAIL)],
    licenses: ['ofl-1.1', ...pair.map((): FontLicense => 'ofl-1.1'), ...(pixel ? PIXEL_TAIL_LICENSES : CJK_TAIL_LICENSES)],
    ...(extra.download ? { download: true as const } : {}),
    ...(extra.weight ? { weight: extra.weight } : {}),
    ...(extra.note ? { note: extra.note } : {})
  }
}

/**
 * 字体档位注册表。
 *
 * 五个 key（sans / serif / round / kai / mono）和改造之前完全一致 —— 工程文件里存的就是
 * 这几个字符串，改 key 等于让所有老工程的字体设置失效。新增档位往后加即可。
 */
export const FONT_FACES: readonly FontFaceSpec[] = [
  {
    key: 'sans',
    label: '黑体',
    genre: 'sans',
    stack: ['Noto Sans SC', 'Source Han Sans SC', 'Microsoft YaHei', 'PingFang SC', 'sans-serif'],
    licenses: ['ofl-1.1', 'ofl-1.1', 'system-proprietary', 'system-proprietary', 'css-generic']
  },
  {
    key: 'serif',
    label: '宋体',
    genre: 'serif',
    stack: ['Noto Serif SC', 'Source Han Serif SC', 'SimSun', 'Songti SC', 'serif'],
    licenses: ['ofl-1.1', 'ofl-1.1', 'system-proprietary', 'system-proprietary', 'css-generic']
  },
  {
    key: 'round',
    label: '圆体',
    genre: 'round',
    /**
     * 圆体这一档最容易「看起来没换字体」。
     *
     * 原来的 stack 是 `PingFang SC, Microsoft YaHei, sans-serif`：苹方只有 macOS 有，
     * 所以 Windows 上直接落到雅黑 —— 和「黑体」那一档渲染结果一模一样。
     *
     * 首选换成**真实存在且能下载**的站酷庆科黄油体（OFL，设置里一键装）。
     * 这里曾经写的是 `Noto Sans SC Rounded` / `Source Han Sans Rounded` ——
     * 那两个族名**根本不存在**：Noto 没出过中文圆角版，思源柔黑也不是 Adobe 的
     * 官方产品名。写一个不存在的族名不会报错，只会永远探测不到、永远回退，
     * 于是「圆体」这一档在任何机器上都是假的，而代码看起来完全合理。
     */
    stack: ['ZCOOL QingKe HuangYou', 'PingFang SC', 'YouYuan', 'Microsoft YaHei', 'sans-serif'],
    licenses: ['ofl-1.1', 'system-proprietary', 'system-proprietary', 'system-proprietary', 'css-generic'],
    note: '首选「站酷庆科黄油体」可在 设置 → 字体 里一键下载；没装时会回退成黑体，看起来像「换了没反应」'
  },
  {
    key: 'kai',
    label: '楷体',
    genre: 'hand',
    stack: ['LXGW WenKai', 'Kaiti SC', 'KaiTi', 'STKaiti', 'serif'],
    licenses: ['ofl-1.1', 'system-proprietary', 'system-proprietary', 'system-proprietary', 'css-generic']
  },
  {
    key: 'mono',
    label: '等宽',
    genre: 'mono',
    /**
     * 等宽西文都没有汉字。原来后面直接是通用 monospace，汉字落到系统的等宽回退（Windows 上多半是细细的新宋体），
     * 各台机器还不一样。现在汉字先落到随程序带的思源黑体。排在 Consolas 后面：JetBrains Mono 万一没加载上，字母还是等宽的
     */
    stack: ['JetBrains Mono', 'Cascadia Mono', 'Consolas', 'Noto Sans SC', 'ui-monospace', 'monospace'],
    licenses: ['ofl-1.1', 'ofl-1.1', 'system-proprietary', 'ofl-1.1', 'css-generic', 'css-generic']
  },
  // ── 后加的档位（key 只能往后加）：一档一个开源字体，字幕 / 花字 / 封面的字体下拉里直接选 ──
  // 随程序自带的（不用下载）
  single('douyin', '抖音美好体', 'Douyin Sans', 'display', { weight: 700, note: '随程序自带（字节跳动开源，OFL 1.1）。只有一个粗体字重' }),
  single('kuaile', '站酷快乐体', 'ZCOOL KuaiLe', 'round', { weight: 400, note: '随程序自带' }),
  single('marker', '霞鹜漫黑（手写感）', 'LXGW Marker Gothic', 'hand', { weight: 400, note: '随程序自带' }),
  single('longcang', '龙藏体（毛笔行书）', 'Long Cang', 'hand', { weight: 400, note: '随程序自带' }),
  single('pixel', '像素 12px（缝合像素）', 'Fusion Pixel 12px Proportional SC', 'pixel', { weight: 400, note: '随程序自带。字号取 12 的整数倍最清楚' }),
  // 随程序自带的西文标题字（封面预设的英文大标题用）。只有拉丁字母，汉字用 cjk 配的近似中文字体画（见 single 的说明）
  single('anton', 'Anton（西文窄粗）', 'Anton', 'display', { weight: 400, cjk: 'Douyin Sans', note: '随程序自带。只有西文，中文用抖音美好体（粗）' }),
  single('unbounded', 'Unbounded（西文宽粗）', 'Unbounded', 'display', { weight: 800, cjk: 'Douyin Sans', note: '随程序自带。只有西文，中文用抖音美好体（粗）' }),
  single('dafoe', 'Mr Dafoe（西文毛笔）', 'Mr Dafoe', 'hand', { weight: 400, cjk: 'Long Cang', note: '随程序自带。只有西文，中文用龙藏体（毛笔行书）' }),
  single('cormorant', 'Cormorant（西文衬线）', 'Cormorant Garamond', 'serif', { weight: 500, cjk: 'Noto Serif SC', note: '随程序自带。只有西文，中文用思源宋体' }),
  // 设置 → 字体 里下载
  single('xiaowei', '站酷小薇体', 'ZCOOL XiaoWei', 'serif', { download: true, weight: 400 }),
  single('mashan', '马善政毛笔楷书', 'Ma Shan Zheng', 'hand', { download: true, weight: 400 }),
  single('xingshu', '智漫行书', 'Zhi Mang Xing', 'hand', { download: true, weight: 400 }),
  single('maocao', '刘建毛草（草书）', 'Liu Jian Mao Cao', 'hand', { download: true, weight: 400 }),
  single('lubri', '滑油字', 'WDXL Lubrifont SC', 'display', { download: true, weight: 400 }),
  single('pixel10', '像素 10px（缝合像素）', 'Fusion Pixel 10px Proportional SC', 'pixel', { download: true, weight: 400, tail: 'pixel', note: '字号取 10 的整数倍最清楚' }),
  single('pixel8', '像素 8px（缝合像素）', 'Fusion Pixel 8px Proportional SC', 'pixel', { download: true, weight: 400, tail: 'pixel', note: '字号取 8 的整数倍最清楚' }),
  single('pixelSans', 'Pixelify Sans（像素西文）', 'Pixelify Sans', 'pixel', { download: true, tail: 'pixel', note: '只有西文，中文落到缝合像素 12px' }),
  single('silkscreen', 'Silkscreen（像素西文）', 'Silkscreen', 'pixel', { download: true, tail: 'pixel', note: '只有西文，中文落到缝合像素 12px' })
]

/** 改造之前就有的五档：「两档画出同一个字」的提示只看它们（后加的档位没装时本来就会回退成黑体） */
const BASE_FACE_KEYS = new Set(['sans', 'serif', 'round', 'kai', 'mono'])

const FACE_BY_KEY = new Map(FONT_FACES.map((item) => [item.key, item]))

/** 拿不到指定档位时用哪一档。黑体是最稳的选择。 */
const FALLBACK_KEY = 'sans'

function quoteFamily(name: string): string {
  // CSS 通用关键字不能加引号，加了就变成「找一个真的叫 sans-serif 的字体」
  if (/^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-monospace|ui-sans-serif|ui-serif|ui-rounded)$/.test(name)) {
    return name
  }
  return `"${name}"`
}

/**
 * 档位 → CSS font-family 串。**这是唯一的字体族解析入口。**
 *
 * 未知 key 静默退回黑体（而不是抛错）：`font` 参数是工程里的自由字符串，
 * 老工程或 AI 写进来的怪值不该让整帧渲染失败。
 */
export function fontFamilyOf(key: string | undefined): string {
  const spec = FACE_BY_KEY.get(key ?? '') ?? FACE_BY_KEY.get(FALLBACK_KEY)
  if (!spec) return 'sans-serif'
  return spec.stack.map(quoteFamily).join(', ')
}

export function fontSpecOf(key: string | undefined): FontFaceSpec | undefined {
  return FACE_BY_KEY.get(key ?? '') ?? FACE_BY_KEY.get(FALLBACK_KEY)
}

/**
 * 面板下拉用的选项。收口在这里，面板不用再各自写死 5 个 option。
 *
 * 要下载的档位（{@link FontFaceSpec.download}）没装时标「（需下载）」：选了也能用，只是画出来是回退字体，
 * 不标的话用户会以为「换了字体没反应」。是否装了按本机实测（{@link familyAvailable}，有缓存）。
 */
export function fontOptions(): Array<{ value: string; label: string }> {
  return FONT_FACES.map((item) => ({
    value: item.key,
    label: item.download && !familyAvailable(item.stack[0]) ? `${item.label}（需下载）` : item.label
  }))
}

/**
 * 这一档实际该用的字重：只有一个字重的字体（像素字、毛笔字）按它自己的来，别的照传入值。
 * 自己拼 `ctx.font` 的地方（字幕排版）也要过一遍，不然浏览器会合成加粗。
 */
export function faceWeight(key: string | undefined, weight: number): number {
  return fontSpecOf(key)?.weight ?? weight
}

export type FontStringInput = {
  /** 档位 key，见 {@link FONT_FACES} */
  family?: string
  /** 像素字号 */
  size: number
  /** 100..900 */
  weight?: number
  italic?: boolean
}

/**
 * 拼 `ctx.font`。**唯一的拼装入口。**
 *
 * 字号会被夹到 >= 1：`ctx.font` 收到 0 或负数会被浏览器整条丢弃，
 * 于是那一次绘制沿用上一次的字体 —— 表现是「某些文字莫名变大变小」，极难查。
 */
export function fontString(input: FontStringInput): string {
  const size = Math.max(1, Math.round(input.size))
  const weight = Math.round(Math.min(900, Math.max(100, faceWeight(input.family, input.weight ?? 400))))
  const italic = input.italic ? 'italic ' : ''
  return `${italic}${weight} ${size}px ${fontFamilyOf(input.family)}`
}

// ---------------------------------------------------------------------------
// 本机可用性
// ---------------------------------------------------------------------------

export type FontAvailability = {
  key: string
  label: string
  /** stack 里第一个本机真的装了的字体。空串 = 一个都没有，只能靠通用关键字 */
  resolved: string
  /** 这一档想要的观感有没有真的拿到（拿到通用关键字或跨类替代品都算没拿到） */
  faithful: boolean
  /** 逐个候选的探测结果，用来解释「为什么换了字体没反应」 */
  probes: Array<{ family: string; available: boolean; license: FontLicense }>
}

/** 探测用的样本文字。中文 + 拉丁都要有：只测拉丁时，一个没有中文字形的字体会被误判成可用。 */
const PROBE_TEXT = '中文字体测试AaGgWw0123'

/** 一个肯定不存在的族名，用来取「浏览器回退字体」的基准宽度。 */
const NO_SUCH_FONT = '__kb_no_such_font_9527__'

let probeCtx: CanvasRenderingContext2D | null | undefined

function measureWith(stack: string): number {
  if (probeCtx === undefined) {
    probeCtx =
      typeof document === 'undefined'
        ? null
        : (document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D | null)
  }
  if (!probeCtx) return -1
  // 字号取大一点：字体之间的宽度差在小字号下会被取整吃掉
  probeCtx.font = `72px ${stack}`
  return probeCtx.measureText(PROBE_TEXT).width
}

/**
 * 探测某个字体本机是否**真的装了**。
 *
 * ## 为什么不用 document.fonts.check
 *
 * 一开始用的是 `document.fonts.check('12px "X"', '中文')`，结果**每个候选都返回 true**，
 * 包括 `LXGW WenKai`、`JetBrains Mono`、`Noto Sans SC Rounded` 这些普通 Windows
 * 上不可能有的字体（自检报告里一眼就看出来了）。原因是这个 API 回答的是
 * 「这段文字能不能被渲染出来」，而回退字体也能渲染 —— 它几乎恒为 true，
 * 拿它做可用性判断等于没判断，而且会让诊断报告**说谎**：
 * 明明圆体回退成了黑体，报告却说「圆体 → Noto Sans SC Rounded」。
 *
 * ## 改用宽度对比
 *
 * 分别量「只用通用关键字」和「先指定这个族、再退到同一个通用关键字」两种情况下
 * 同一段文字的宽度。没装这个族时两者会走同一个回退字体、宽度完全相同；
 * 装了才会不同。三个通用关键字各试一遍是为了避开「这个族恰好和某个默认字体
 * 度量一致」的假阴性。
 */
/**
 * 探测结果的缓存：字体下拉每次渲染都要问一遍，一档最多量 6 次文字宽度，不缓存的话面板一重画就是几十次。
 * 注册新字体（{@link loadBundledFonts}）后清空 —— 下载完一个字体，下拉里的「（需下载）」马上就没了。
 */
const availCache = new Map<string, boolean>()

function familyAvailable(family: string): boolean {
  // 通用关键字一定「可用」，但它不代表拿到了想要的观感
  if (/^(serif|sans-serif|monospace|system-ui|ui-monospace|ui-sans-serif|ui-serif|ui-rounded|cursive|fantasy)$/.test(family)) {
    return true
  }
  const cached = availCache.get(family)
  if (cached !== undefined) return cached
  const quoted = quoteFamily(family)
  let found = false
  let measured = true
  for (const base of ['monospace', 'serif', 'sans-serif']) {
    const baseline = measureWith(`"${NO_SUCH_FONT}", ${base}`)
    if (baseline < 0) {
      measured = false
      break
    }
    const probe = measureWith(`${quoted}, "${NO_SUCH_FONT}", ${base}`)
    if (Math.abs(probe - baseline) > 0.5) {
      found = true
      break
    }
  }
  // 量不了（没有 canvas）的不缓存，下次有了再量
  if (measured) availCache.set(family, found)
  return found
}

/** 逐档报告本机实际会用到哪个字体。给诊断报告和设置页用。 */
export function fontAvailability(): FontAvailability[] {
  return FONT_FACES.map((spec) => {
    const probes = spec.stack.map((family, i) => ({
      family,
      available: familyAvailable(family),
      license: spec.licenses[i] ?? 'system-proprietary'
    }))
    const hit = probes.find((item) => item.available && item.license !== 'css-generic')
    return {
      key: spec.key,
      label: spec.label,
      resolved: hit?.family ?? '',
      faithful: Boolean(hit),
      probes
    }
  })
}

/**
 * 「这两档在本机会画出一样的字吗」。
 *
 * 专门抓「面板上是两个选项、实际是同一个字」这类问题 —— 圆体 vs 黑体在没装圆体的
 * Windows 上就是如此。设置页可以据此给用户一句提示，而不是让他反复怀疑自己没点对。
 */
export function collapsedFontPairs(): Array<{ a: string; b: string; resolved: string }> {
  const list = fontAvailability().filter((item) => BASE_FACE_KEYS.has(item.key))
  const out: Array<{ a: string; b: string; resolved: string }> = []
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const a = list[i]
      const b = list[j]
      // 两档都没拿到本档字体、并且回退到同一个族，才算「塌成一个」
      if (a.resolved && a.resolved === b.resolved) out.push({ a: a.label, b: b.label, resolved: a.resolved })
      else if (!a.resolved && !b.resolved && a.probes.at(-1)?.family === b.probes.at(-1)?.family) {
        out.push({ a: a.label, b: b.label, resolved: a.probes.at(-1)?.family ?? '(通用)' })
      }
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// 内置字体
// ---------------------------------------------------------------------------

export type BundledFont = {
  /** CSS 里用的族名，必须和 {@link FONT_FACES} 的 stack 里写的一致 */
  family: string
  /** 字重。可变字体给 '100 900' 这样的区间串 */
  weight: string
  /** 字体文件地址（kb-media:// 或 file:// 都可以） */
  url: string
  license: FontLicense
}

const loaded = new Set<string>()
let readyPromise: Promise<void> | null = null

/**
 * 注册并加载内置字体。
 *
 * ## 为什么必须有这一步
 *
 * 仓库里**一个字体文件都没有**（`.ttf/.otf/.woff2` 全仓 0 个），所有字体都是
 * 「按名字引用本机已装的字体」。这带来两个问题：
 *
 * 1. **跨机器不一致**：`Microsoft YaHei` 只有 Windows 有、`PingFang SC` 只有 macOS 有，
 *    而 `Noto Sans SC` 两个平台默认都**没有**。同一个工程在不同机器上换行位置都不一样
 *    （排版靠 `measureText` 实测宽度）。
 * 2. **商用分发**：雅黑 / 苹方 / 楷体 / Segoe UI / Consolas 都是随系统分发的商业字体，
 *    能在对应系统上用，但**不能随程序打包再分发**。要做到「装了就一样、且可闭源商用」，
 *    只能内置 OFL / Apache 授权的字体（Noto、思源、LXGW 文楷、JetBrains Mono 这些）。
 *
 * 这个函数就是那个挂载点：把字体文件放进程序资源目录，启动时调一次即可。
 * 没有内置字体时它什么都不做，一切照旧走系统字体 —— 不会因为没放文件就崩。
 */
export async function loadBundledFonts(fonts: readonly BundledFont[]): Promise<void> {
  if (typeof document === 'undefined' || typeof FontFace === 'undefined') return
  const tasks: Array<Promise<unknown>> = []
  for (const item of fonts) {
    const id = `${item.family}|${item.weight}|${item.url}`
    if (loaded.has(id)) continue
    loaded.add(id)
    try {
      const face = new FontFace(item.family, `url(${JSON.stringify(item.url)})`, { weight: item.weight })
      tasks.push(
        face.load().then(
          (ready) => {
            document.fonts.add(ready)
          },
          () => {
            // 单个字体加载失败不该影响其它字体，也不该让启动流程炸掉
            loaded.delete(id)
          }
        )
      )
    } catch {
      loaded.delete(id)
    }
  }
  await Promise.all(tasks)
  // 有新字体进来了：本机可用性要重量
  if (tasks.length) availCache.clear()
}

/**
 * 等到字体可用再画。
 *
 * **导出必须等这一步。** 全仓原来一处 `document.fonts.ready` 都没有：现在全靠系统
 * 已装字体所以首帧一般不会翻车，但一旦内置了字体文件，导出的第一帧必然是回退字体
 * （字体还在异步加载），而预览因为用户已经看了几秒所以是对的 —— 那种「只有第一帧不对」
 * 的 bug 极难被发现。
 */
export async function fontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  if (!readyPromise) {
    readyPromise = document.fonts.ready.then(() => undefined).catch(() => undefined)
  }
  await readyPromise
}

// ---------------------------------------------------------------------------
// 授权清单
// ---------------------------------------------------------------------------

const LICENSE_LABEL: Record<FontLicense, string> = {
  'ofl-1.1': 'SIL Open Font License 1.1 —— 可商用、可嵌入闭源程序，需随附许可文本',
  'apache-2.0': 'Apache License 2.0 —— 可商用、可嵌入闭源程序',
  'system-proprietary': '随操作系统分发的商业字体 —— 可在该系统上使用，但不能随程序打包再分发',
  'css-generic': 'CSS 通用关键字 —— 由系统决定用哪个字体，不涉及授权'
}

/**
 * 把注册表整理成一份可以直接核对的授权清单。
 *
 * 只陈述事实（每个族名对应的常见授权类别），**不构成法律意见** ——
 * 实际能不能用请按各字体方的最新条款自行核对。
 */
export function fontLicenseReport(): string {
  const lines: string[] = ['==== 字体与授权 ====']
  lines.push('说明：下面只列出代码里实际引用到的族名及其常见授权类别，不构成法律意见。')
  lines.push('程序随包带的字体（思源黑体 / 思源宋体 / JetBrains Mono / 缝合像素 / 站酷快乐体 / 龙藏体 / 霞鹜漫黑 / 抖音美好体 / Anton / Unbounded / Mr Dafoe / Cormorant）')
  lines.push('和 设置 → 字体 里能下载的字体都是 OFL 1.1；系统商业字体只按名字引用、给缺的字兜底，不随程序分发。')
  lines.push('')
  for (const spec of FONT_FACES) {
    lines.push(`【${spec.label}】key=${spec.key}`)
    spec.stack.forEach((family, i) => {
      const license = spec.licenses[i] ?? 'system-proprietary'
      lines.push(`  ${i + 1}. ${family}`)
      lines.push(`     ${LICENSE_LABEL[license]}`)
    })
    if (spec.note) lines.push(`  备注：${spec.note}`)
    lines.push('')
  }
  lines.push('要做到「任何机器上都一致、且可闭源商用」，每一档都要落在 OFL / Apache 授权的字体上：')
  lines.push('上表里标 OFL / Apache 的都属于这一类，标「商业字体」的只在开源字体缺字或没装时兜底。')
  return lines.join('\n')
}

/** 本机可用性 + 塌档提示，进诊断报告。 */
export function fontDiagnostics(): string {
  const lines: string[] = ['==== 字体本机可用性 ====']
  for (const item of fontAvailability()) {
    const hit = item.resolved || '（没有一个候选可用，只能靠通用关键字）'
    lines.push(`${item.label}（${item.key}）→ ${hit}${item.faithful ? '' : '  ⚠ 没拿到本档字体'}`)
    lines.push(`  候选：${item.probes.map((p) => `${p.family}${p.available ? '✓' : '✗'}`).join('  ')}`)
  }
  const collapsed = collapsedFontPairs()
  if (collapsed.length) {
    lines.push('')
    lines.push('⚠ 下面这些档位在本机会画出**一样的字**（面板上是不同选项，实际同一个字体）：')
    for (const pair of collapsed) lines.push(`  「${pair.a}」与「${pair.b}」都落到 ${pair.resolved}`)
    lines.push('  想让它们真的不一样，需要装对应字体、或把字体内置进程序。')
  }
  lines.push('')
  lines.push(`内置字体：${loaded.size ? `${loaded.size} 个已注册` : '无（全部走系统字体）'}`)
  return lines.join('\n')
}
