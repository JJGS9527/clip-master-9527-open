/**
 * 自动一级校色：逐段测光，反解出 `fx-color` 的参数，把各段对齐到同一个基准。
 *
 * ## 为什么需要它
 *
 * 素材来自不同拍摄者时，曝光、对比度、白平衡各不相同。以往的做法是给每段挂同一个
 * **风格滤镜**（`fx-pastel` 之类），但风格滤镜是固定变换 —— 它对每段施加一样的偏移，
 * 素材原本的差异一条不少地留在下面，只是外面糊了一层同样的颜色。
 * 实测两个平均亮度 48 / 176 的素材叠同一个 pastel，差距从 128 只降到 101.7，
 * 而且是靠把两者一起推向灰白换来的。
 *
 * 真正让段落看起来是同一场戏的是**一级校色**：先测量每段实际的黑场、白场、中灰、
 * 白平衡，再针对每段算出**不同的**参数，把它们各自拉到同一个目标基准上。
 * 段间对齐之后再统一叠风格，观感才会整齐。这是行业里 shot matching 的基本顺序。
 *
 * ## 为什么要迭代，不能一次算完
 *
 * `fx-color`（见 preview-engine 的 `applyColorBox`）的五个参数是**串行作用**的：
 *
 * ```
 * 1. v = (v - 0.5) * contrast + 0.5 + brightness   线性
 * 2. v = clamp(v, 0, 1) ** (1 / gamma)             幂
 * 3. v = luma + (v - luma) * saturation            绕亮度旋转
 * 4. r += temp * 0.18;  b -= temp * 0.18           平移
 * ```
 *
 * 后一步作用在前一步的结果上，而且第 2 步是非线性、第 4 步反过来又会改变亮度。
 * 所以「解一个方程组求五个参数」得不到闭式解。
 *
 * 这里的做法是**闭式解起步 + 直方图上迭代逼近**：
 * 1. 先忽略耦合，用线性/对数反解给出一个起点（`seedParams`）
 * 2. 把这组参数在**统计量**上正向模拟一遍（`simulateGrade`），看离目标差多少
 * 3. 按残差阻尼修正参数，回到第 2 步
 *
 * 关键是第 2 步不需要重新抽帧解码 —— 正向模拟跑在 256 格直方图上，一轮几微秒，
 * 所以迭代十几轮的成本可以忽略。这就是「自动调参」能做到的原因：
 * 有正向模型，就能用残差把参数推到位，而不是靠人试。
 *
 * ## 为什么目标必须是群体中位数而不是固定基准
 *
 * 实测 22 条真实美妆素材（各抽 3 帧合并测光）：
 *
 * | | 顶到上限的片段 | 校色后平均暖冷偏差 |
 * | --- | --- | --- |
 * | 固定基准（暖冷目标 = 中性灰） | 14 / 22 | 0.151 → 0.061（**肤色被抽掉**） |
 * | 群体目标（`deriveReferenceTarget`） | 1 / 22 | 0.151 → 0.165（暖调保住） |
 *
 * 那批素材的暖冷偏差全部落在 +0.047 ~ +0.270 —— 大面积肤色加暖光，红多于蓝
 * 是**内容本身的样子**，不是色偏。所以段间统一必须走群体中位数。
 *
 * ## 两道保险（第一版没有，出过事故）
 *
 * 第一版让求解器在参数的**物理范围**里自由优化、并且五个指标同等权重地朝群体值对齐。
 * 结果是实测 26 段素材算出 `saturation=1.665`、`gamma=0.402`、多段 `temperature` 贴死 ±0.4，
 * 成片「脸又黄又暗」。两个错误各修一道：
 *
 * 1. **`PARAM_SAFE_RANGE`** —— 求解全程夹在「微调」范围内（饱和度 ±12%、gamma 0.8–1.25…），
 *    而不是滑块的物理范围。一级校色的职责是对齐曝光基准，不是重构画面。
 * 2. **`GRADE_ALIGN_WEIGHT`** —— 区分技术性指标（黑白场、白平衡：全力对齐）
 *    和内容性指标（饱和度 0.25、中灰 0.6：只温和收敛）。
 *    饱和度本来就该跟着画面内容走，硬拉齐就是破坏。
 *
 * ## 边界
 *
 * - `fx-color` 只有 R−B 轴（`temperature`）能调白平衡，**没有绿−品轴**。
 *   偏绿/偏品的素材只能校到 R−B 平衡为止，剩下的残差会如实报在 `residual.rbBias` 里。
 * - 饱和度在 gamma 之后作用，正向模拟里按一阶近似处理（直接乘），
 *   所以 `residual.saturation` 通常比亮度类残差略大。
 * - 顶到 `PARAM_SAFE_RANGE` 的项会出现在 `clamped` 里。**这经常是正常的** ——
 *   尤其是饱和度，它说明「这段的饱和度和群体不同」，而那往往是内容差异而非缺陷。
 *   `note` 会分别说明哪些该管、哪些可以不管。
 *
 * ## 开销
 *
 * `measureFrameStats` 扫一张 1080p（stride=4）约 4.5ms，`planAutoGrade` 约 0.16ms。
 * 几十段素材各抽 3 帧也就几百毫秒，瓶颈全在抽帧解码上，算法本身可以忽略。
 */

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))

/** BT.709 亮度。和 `applyColorBox`、`fxMore` 里的 `lumaOf` 保持同一套系数 */
const lumaOf = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b

/** 一段画面的测光统计。亮度相关的量都归一化到 0–1，和 `applyColorBox` 的工作域一致。 */
export type FrameStats = {
  /** 亮度直方图，256 格，值是落在该格的采样数 */
  histogram: number[]
  /** 采样点总数 */
  samples: number
  /** 黑场：低百分位亮度（默认 1%） */
  black: number
  /** 白场：高百分位亮度（默认 99%） */
  white: number
  /** 中灰：中位亮度 */
  mid: number
  /** 平均亮度 */
  mean: number
  /** 三通道均值（0–1） */
  meanR: number
  meanG: number
  meanB: number
  /**
   * 暖冷偏差：`meanR - meanB`。
   * 正数偏暖（红多蓝少），负数偏冷。这是 `temperature` 唯一能校的那一个轴。
   */
  rbBias: number
  /** 平均饱和度（0–1），按 HSV 的 S 取 */
  saturation: number
}

/** `fx-color` 的五个参数 */
export type GradeParams = {
  brightness: number
  contrast: number
  saturation: number
  gamma: number
  temperature: number
}

/**
 * 各参数的合法范围。
 *
 * 必须和 preview-engine `effects.ts` 里 `fx-color` 的参数表一致 ——
 * 算出超范围的值写进去，UI 滑块会显示成夹过的样子，而渲染用的是原值，
 * 两边看到的画面不一样。
 */
export const PARAM_LIMITS: Record<keyof GradeParams, { min: number; max: number }> = {
  brightness: { min: -0.6, max: 0.6 },
  contrast: { min: 0.2, max: 2.4 },
  saturation: { min: 0, max: 2.4 },
  gamma: { min: 0.4, max: 2.4 },
  temperature: { min: -0.4, max: 0.4 }
}

/**
 * 一级校色允许的参数范围 —— 比 `PARAM_LIMITS` 窄得多，这是**刻意的**。
 *
 * ## 为什么需要第二套范围
 *
 * `PARAM_LIMITS` 是参数的物理上限（滑块能拉到哪）。让自动校色在整个物理范围里自由求解，
 * 出来的就是灾难：实测 26 段素材，算出过 `saturation=1.665`（画面浓艳到失真）、
 * `gamma=0.402`（`v ** 2.49`，严重压暗）、多段 `temperature` 贴死 ±0.4。
 * 叠起来的结果是「脸又黄又暗」—— 这正是用户报的问题。
 *
 * 根本原因：**一级校色是微调，不是重构画面。** 它的职责是把各段的曝光基准对齐，
 * 不是把每段都强行改造成同一张图。一旦需要 1.67 倍饱和度才能"对齐"，
 * 那说明要对齐的那个指标本身就不该对齐（见 `GRADE_ALIGN_WEIGHT`）。
 *
 * ## 各项的取值依据：按「这个参数搞坏画面的速度」分配额度
 *
 * 不是所有参数都同等危险，所以额度也不该一样宽：
 *
 * - `brightness` ±0.22 —— **最宽**。它是线性平移，把整条曲线原样抬高/压低，
 *   不改变任何层次关系。曝光对齐主要该靠它。
 * - `contrast` 0.82–1.3 —— 较宽。线性缩放，风险只在两端削顶，而目标黑白场
 *   （0.04 / 0.94）本来就留了余量。
 * - `gamma` 0.7–1.4 —— **较窄**。它是幂运算，`gamma=0.7` 已经是 `v ** 1.43`，
 *   中灰 0.5 → 0.37。再狠（第一版算出过 0.402 = `v ** 2.49`，0.5 → 0.18）
 *   就是把中间调整体推塌，那是二级调色（分区、曲线）的活，不是一级校色。
 * - `saturation` ±12% —— **最窄**。超过这个量肤色就往橙红跑，而口播的主体是人脸。
 * - `temperature` ±0.2 —— 窄。校到「不再明显偏色」就够；拉满会把肤色抽干。
 *
 * ## 为什么额度分配比额度大小更重要
 *
 * 第一版的教训不只是「范围太宽」，而是**没有指定该用哪个参数去对齐曝光**。
 * 求解器发现 gamma 对中灰最敏感，就一路压 gamma，于是中灰对齐了、画面塌了。
 * 现在 brightness 的额度（±0.22）明显大于 gamma 的偏离额度，
 * 加上迭代里让 brightness 也分担中灰误差（见 `planAutoGrade` 的修正规则），
 * 曝光对齐的主力就落在安全的线性参数上，gamma 只做收尾微调。
 *
 * 顶到这些边界时不是失败，是**信号**：这段素材偏得超出一级校色该管的范围，
 * `note` 会说清哪些该管、哪些属于正常的内容差异。
 */
export const PARAM_SAFE_RANGE: Record<keyof GradeParams, { min: number; max: number }> = {
  brightness: { min: -0.22, max: 0.22 },
  contrast: { min: 0.82, max: 1.3 },
  saturation: { min: 0.88, max: 1.12 },
  gamma: { min: 0.7, max: 1.4 },
  temperature: { min: -0.2, max: 0.2 }
}

/**
 * 各指标的对齐权重：0 = 完全不对齐，1 = 按 strength 全力对齐。
 *
 * ## 这是修掉「过饱和 + 脸发黄」的关键一步
 *
 * 之前把五个指标同等对待，全部朝群体中位数拉。错在**没有区分技术性指标和内容性指标**：
 *
 * | 指标 | 性质 | 为什么 |
 * | --- | --- | --- |
 * | 黑场 / 白场 | **技术性** | 曝光基准。两段素材的黑场差 0.1，那是拍摄/编码差异，对齐它是纯收益 |
 * | 白平衡 | **技术性** | 色温差异来自灯光和相机白平衡设置，对齐它也是纯收益（但目标是群体中位数，不是中性灰） |
 * | 中灰 | **半内容性** | 一半来自曝光、一半来自画面内容（暗调镜头的中灰天然低）。只做温和对齐 |
 * | 饱和度 | **内容性** | 大面积白墙的镜头饱和度天然低，大面积口红的镜头天然高。**强行对齐就是破坏** |
 *
 * 饱和度权重压到 0.25：只收敛极端值（某段明显过灰或过艳），不追求一致。
 * 中灰压到 0.6：跟随曝光但不强求。
 *
 * 这和 `rbBias` 改成「朝群体中位数而不是中性灰」是同一类修正 —— 那次只修了一半，
 * 剩下饱和度和中灰还在硬对齐，于是问题换了个形式出现。
 */
export const GRADE_ALIGN_WEIGHT: Record<'black' | 'white' | 'mid' | 'saturation' | 'rbBias', number> = {
  black: 1,
  white: 1,
  mid: 0.85,
  saturation: 0.25,
  rbBias: 1
}

/** 校色要对齐到的目标基准 */
export type GradeTarget = {
  /** 目标黑场。不取 0 —— 纯黑没有层次，暗部会糊成一块 */
  black: number
  /** 目标白场。不取 1 —— 留一点余量，高光才不会削顶 */
  white: number
  /** 目标中灰。略低于 0.5 更接近人眼对「正常曝光」的预期 */
  mid: number
  /** 目标饱和度 */
  saturation: number
  /**
   * 目标暖冷偏差（`meanR - meanB`）。
   *
   * ## 这一项**不该默认设成 0**
   *
   * 一开始我把它定成 0（「白平衡就是要中性」），拿真实素材一测就发现错了：
   * 22 条美妆素材的 `rbBias` 全部落在 +0.047 ~ +0.270，一条都不在 0 附近。
   * 那不是色偏 —— **大面积肤色加暖光，R 高于 B 是内容本身的样子**。
   * 硬把它拉到 0 等于把肤色抽成灰白，正好违背「口播优先保住肤色」。
   *
   * 所以段间对齐要朝**素材群体的中位数**走，而不是朝中性灰走：
   * 让各段彼此一致，同时保住这批素材共有的色彩性格。
   * 群体目标由 `deriveReferenceTarget` 算，单段独立校色时才用 0。
   */
  rbBias: number
}

/**
 * 默认基准。
 *
 * 黑场 0.04 / 白场 0.94：两头各留一点余量，避免校色本身造成削波 ——
 * 一旦削顶，那部分层次是**不可恢复**的，而留一点余量在后续风格层里随时能压回去。
 *
 * 中灰 0.46：口播的主体是人脸，中灰锚在这里肤色最舒服。
 *
 * 饱和度 0.34：实拍素材的常见区间。定得太高会把肤色推成橙红。
 */
export const DEFAULT_GRADE_TARGET: GradeTarget = {
  black: 0.04,
  white: 0.94,
  mid: 0.46,
  saturation: 0.34,
  // 单段独立校色时才把暖冷拉向中性；段间对齐请用 deriveReferenceTarget 算出的群体目标
  rbBias: 0
}

/** 中位数。用它而不是均值 —— 一两条极端素材不该把整组的目标拽走 */
function medianOf(values: number[]): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1
    ? (sorted[middle] as number)
    : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2
}

/**
 * 从一组素材算出共同的对齐目标 —— 这是段间统一（shot matching）该用的那个目标。
 *
 * ## 为什么不直接用 `DEFAULT_GRADE_TARGET`
 *
 * 固定基准解决的是「这一段曝光对不对」，段间统一解决的是「这些段像不像同一场戏」。
 * 两者经常冲突：一批整体偏暖的美妆素材，逐段拉向中性会让每段都失真，
 * 而朝它们自己的中位数拉，段间立刻整齐、每段又都还是自己。
 *
 * ## 为什么还要掺一点固定基准
 *
 * 纯中位数有个失效场景：整批素材都欠曝时，中位数也是欠曝的，
 * 于是「对齐」成了「统一地暗」。`anchorWeight` 就是为这个留的 ——
 * 把群体中位数朝理想基准拉一点，既保留群体性格，又不让整片跟着跑偏。
 *
 * 暖冷偏差是唯一**不掺** anchor 的项：那一项的 anchor 是中性灰，
 * 掺进去就等于又开始抽肤色了。它纯取中位数。
 */
export function deriveReferenceTarget(
  statsList: FrameStats[],
  options: { anchor?: GradeTarget; anchorWeight?: number } = {}
): GradeTarget {
  const anchor = options.anchor ?? DEFAULT_GRADE_TARGET
  const weight = clamp(options.anchorWeight ?? 0.5, 0, 1)
  if (!statsList.length) return anchor
  const blend = (groupValue: number, anchorValue: number): number =>
    groupValue + (anchorValue - groupValue) * weight
  return {
    black: blend(medianOf(statsList.map((item) => item.black)), anchor.black),
    white: blend(medianOf(statsList.map((item) => item.white)), anchor.white),
    mid: blend(medianOf(statsList.map((item) => item.mid)), anchor.mid),
    saturation: blend(medianOf(statsList.map((item) => item.saturation)), anchor.saturation),
    // 纯中位数，不掺中性灰 —— 见上面注释
    rbBias: medianOf(statsList.map((item) => item.rbBias))
  }
}

export type AutoGradeOptions = {
  /** 目标基准 */
  target?: GradeTarget
  /**
   * 校正强度 0–1。1 是完全对齐到目标，0 是不动。
   *
   * 默认 0.9：留一点原味，单段有意压暗/偏冷的处理不会被完全抹平。
   * 配合 `deriveReferenceTarget` 的群体目标用时，strength 调到 1 也是安全的 ——
   * 那时目标本身就是这批素材的中位数，抹平的只是段间差异，不是群体性格。
   */
  strength?: number
  /** 最大迭代轮数 */
  maxIterations?: number
  /** 收敛容差：所有残差都小于它就停 */
  tolerance?: number
}

export const DEFAULT_AUTO_GRADE: Required<Omit<AutoGradeOptions, 'target'>> & { target: GradeTarget } = {
  target: DEFAULT_GRADE_TARGET,
  strength: 0.9,
  /**
   * 40 轮。单次迭代跑在 256 格直方图上，实测 `planAutoGrade` 整体 0.16ms，
   * 轮数翻倍也才 0.3ms —— 给足余量比过早收手划算，
   * 反正顶到参数边界时 `stalled` 检测会提前退出，不会白跑。
   */
  maxIterations: 40,
  tolerance: 0.004
}

/** 一次自动校色的完整结果 */
export type AutoGradePlan = {
  /** 算出来的参数，已夹进合法范围 */
  params: GradeParams
  /** 实际生效的目标（按 strength 在原始值与基准之间插值后的） */
  effectiveTarget: GradeTarget
  /** 收敛后各项还差多少（正数表示模拟结果低于目标） */
  residual: {
    black: number
    white: number
    mid: number
    saturation: number
    rbBias: number
  }
  /** 迭代了多少轮 */
  iterations: number
  /** 是否在容差内收敛 */
  converged: boolean
  /**
   * 迭代为什么停下来。区分这三种很重要 ——
   * 「参数已经顶到 `fx-color` 的能力上限」和「算法没调好」是完全不同的两件事，
   * 前者要换手段（重新构图、换素材、上二级调色），后者才该改算法。
   *
   * - `converged`：所有残差进了容差，校到位了
   * - `at-limit`：参数被夹在边界上、再迭代也不会动了。素材偏得超出 `fx-color` 能表达的范围
   * - `max-iterations`：轮数用完还在动。通常离目标已经很近，残差里能看到还差多少
   */
  outcome: 'converged' | 'at-limit' | 'max-iterations'
  /** 被夹到边界的参数名。非空说明这段素材偏得太远，一级校色救不全 */
  clamped: Array<keyof GradeParams>
  /**
   * 人能读的诊断。没夹边时是空串；夹边时说清是哪一项顶住了、意味着什么。
   * 这句话会原样转给模型，让它知道该不该换别的手段，而不是反复调同一个参数。
   */
  note: string
  /** 校色前的测光 */
  before: Pick<FrameStats, 'black' | 'white' | 'mid' | 'mean' | 'saturation' | 'rbBias'>
  /** 按最终参数模拟出的校色后测光 */
  after: Pick<FrameStats, 'black' | 'white' | 'mid' | 'mean' | 'saturation' | 'rbBias'>
}

/**
 * 从 RGBA 像素算测光统计。
 *
 * `stride` 是采样步长（按像素计）：全像素扫一张 4K 帧是 800 万次循环，
 * 而测光要的是分布而不是每个像素，隔几个取一个对百分位的影响在小数点后三位。
 * 默认 4 在 1080p 上约 13 万采样点，足够稳定。
 *
 * 全透明像素（alpha=0）跳过 —— 那是画布空白，不是画面内容。
 */
export function measureFrameStats(
  pixels: Uint8ClampedArray | Uint8Array,
  options: { stride?: number; lowPercentile?: number; highPercentile?: number } = {}
): FrameStats | null {
  const stride = Math.max(1, Math.round(options.stride ?? 4))
  const lowPct = options.lowPercentile ?? 0.01
  const highPct = options.highPercentile ?? 0.99
  const histogram = new Array<number>(256).fill(0)
  let samples = 0
  let sumR = 0
  let sumG = 0
  let sumB = 0
  let sumSat = 0
  const step = stride * 4
  for (let i = 0; i + 3 < pixels.length; i += step) {
    if (pixels[i + 3] === 0) continue
    const r = pixels[i]
    const g = pixels[i + 1]
    const b = pixels[i + 2]
    const luma = lumaOf(r, g, b)
    histogram[clamp(Math.round(luma), 0, 255)] += 1
    samples += 1
    sumR += r
    sumG += g
    sumB += b
    // HSV 的 S：最大通道与最小通道的相对差。比「到灰的距离」更贴近肉眼说的「鲜艳」
    const max = r > g ? (r > b ? r : b) : g > b ? g : b
    const min = r < g ? (r < b ? r : b) : g < b ? g : b
    if (max > 0) sumSat += (max - min) / max
  }
  // 整帧全透明（空轨道、还没解出画面）时没有可测的东西，交给调用方跳过
  if (!samples) return null
  const meanR = sumR / samples / 255
  const meanG = sumG / samples / 255
  const meanB = sumB / samples / 255
  return {
    histogram,
    samples,
    black: percentileOf(histogram, samples, lowPct),
    white: percentileOf(histogram, samples, highPct),
    mid: percentileOf(histogram, samples, 0.5),
    mean: lumaOf(meanR, meanG, meanB),
    meanR,
    meanG,
    meanB,
    rbBias: meanR - meanB,
    saturation: sumSat / samples
  }
}

/** 直方图上取百分位，返回 0–1 的亮度 */
function percentileOf(histogram: number[], samples: number, percentile: number): number {
  const wanted = samples * clamp(percentile, 0, 1)
  let seen = 0
  for (let v = 0; v < 256; v += 1) {
    seen += histogram[v] as number
    if (seen >= wanted) return v / 255
  }
  return 1
}

/**
 * 合并多帧统计。
 *
 * 一段素材只测一帧是不够的：那一帧可能正好是转场、闪光、或者演员挡住了镜头。
 * 直方图直接相加，均值按采样数加权 —— 等价于把所有帧的像素拼成一张大图来测。
 */
export function mergeFrameStats(list: Array<FrameStats | null>): FrameStats | null {
  const valid = list.filter((item): item is FrameStats => item !== null && item.samples > 0)
  if (!valid.length) return null
  if (valid.length === 1) return valid[0] as FrameStats
  const histogram = new Array<number>(256).fill(0)
  let samples = 0
  let sumR = 0
  let sumG = 0
  let sumB = 0
  let sumSat = 0
  for (const item of valid) {
    for (let v = 0; v < 256; v += 1) histogram[v] = (histogram[v] as number) + (item.histogram[v] as number)
    samples += item.samples
    sumR += item.meanR * item.samples
    sumG += item.meanG * item.samples
    sumB += item.meanB * item.samples
    sumSat += item.saturation * item.samples
  }
  const meanR = sumR / samples
  const meanG = sumG / samples
  const meanB = sumB / samples
  return {
    histogram,
    samples,
    black: percentileOf(histogram, samples, 0.01),
    white: percentileOf(histogram, samples, 0.99),
    mid: percentileOf(histogram, samples, 0.5),
    mean: lumaOf(meanR, meanG, meanB),
    meanR,
    meanG,
    meanB,
    rbBias: meanR - meanB,
    saturation: sumSat / samples
  }
}

/**
 * 把一个亮度值过一遍 `fx-color` 的亮度链（第 1、2 步）。
 *
 * 第 3 步（saturation）绕亮度旋转，**不改亮度**，所以亮度模拟里不用管它。
 * 第 4 步（temperature）给 R 加、给 B 减，对亮度的净影响是
 * `(0.2126 - 0.0722) * temp * 0.18 ≈ 0.0253 * temp` —— 很小但不是零，一并算上，
 * 否则色温拉满时亮度目标会系统性偏一点。
 */
function transferLuma(value: number, params: GradeParams): number {
  const linear = (value - 0.5) * params.contrast + 0.5 + params.brightness
  const gammaed = clamp(linear, 0, 1) ** (1 / clamp(params.gamma, 0.2, 3))
  return clamp(gammaed + (0.2126 - 0.0722) * params.temperature * 0.18, 0, 1)
}

/** 把单个通道过完整的 `fx-color` 链，用来模拟三通道均值的变化 */
function transferChannel(
  value: number,
  luma: number,
  params: GradeParams,
  channel: 'r' | 'g' | 'b'
): number {
  const linear = (value - 0.5) * params.contrast + 0.5 + params.brightness
  const gammaed = clamp(linear, 0, 1) ** (1 / clamp(params.gamma, 0.2, 3))
  const saturated = luma + (gammaed - luma) * params.saturation
  const tinted =
    channel === 'r'
      ? saturated + params.temperature * 0.18
      : channel === 'b'
        ? saturated - params.temperature * 0.18
        : saturated
  return clamp(tinted, 0, 1)
}

/** 模拟一组参数作用后的测光结果。跑在直方图上，不需要重新解码画面。 */
export function simulateGrade(stats: FrameStats, params: GradeParams): FrameStats {
  const histogram = new Array<number>(256).fill(0)
  // 256 格各自过一次转移函数，把计数搬到新位置。等价于对每个像素做一遍，但只算 256 次
  for (let v = 0; v < 256; v += 1) {
    const count = stats.histogram[v] as number
    if (!count) continue
    const mapped = transferLuma(v / 255, params)
    histogram[clamp(Math.round(mapped * 255), 0, 255)] += count
  }
  const samples = stats.samples
  // 三通道均值按「原始均值的亮度」作为 saturation 的旋转中心，这是一阶近似：
  // 逐像素的真实旋转中心是各像素自己的亮度，均值上无法精确复现
  const meanLumaAfterGamma = transferLuma(stats.mean, params)
  const meanR = transferChannel(stats.meanR, meanLumaAfterGamma, params, 'r')
  const meanG = transferChannel(stats.meanG, meanLumaAfterGamma, params, 'g')
  const meanB = transferChannel(stats.meanB, meanLumaAfterGamma, params, 'b')
  return {
    histogram,
    samples,
    black: percentileOf(histogram, samples, 0.01),
    white: percentileOf(histogram, samples, 0.99),
    mid: percentileOf(histogram, samples, 0.5),
    mean: lumaOf(meanR, meanG, meanB),
    meanR,
    meanG,
    meanB,
    rbBias: meanR - meanB,
    // saturation 参数直接缩放饱和度，这是一阶近似（gamma 的非线性会让实际值略有偏差）
    saturation: clamp(stats.saturation * params.saturation, 0, 1)
  }
}

/**
 * 闭式起点：先不管参数之间的耦合，按理想情况直接反解。
 *
 * - `contrast` / `brightness` 把 [black, white] 线性映射到 [目标black, 目标white]
 * - `gamma` 让线性变换后的中灰落到目标中灰
 * - `saturation` 按比值
 * - `temperature` 抵消 R−B 偏差
 *
 * 这一步算出来的值通常离正解不远（亮度链的主要非线性只有 gamma 一处），
 * 迭代因此只要几轮就能收敛。
 */
function seedParams(stats: FrameStats, target: GradeTarget): GradeParams {
  // 黑白场挨太近（几乎纯色的画面）时不要去拉伸，那会把噪点放大成色块
  const span = Math.max(0.04, stats.white - stats.black)
  // 全程夹在 PARAM_SAFE_RANGE 而不是 PARAM_LIMITS —— 一级校色是微调，见 PARAM_SAFE_RANGE 的注释
  const contrast = clamp(
    (target.white - target.black) / span,
    PARAM_SAFE_RANGE.contrast.min,
    PARAM_SAFE_RANGE.contrast.max
  )
  const offset = target.black - contrast * stats.black
  const brightness = clamp(
    offset - 0.5 + 0.5 * contrast,
    PARAM_SAFE_RANGE.brightness.min,
    PARAM_SAFE_RANGE.brightness.max
  )
  // gamma 反解要取对数，两端都得离 0/1 有距离，否则 ln 爆掉或算出荒谬的值
  const midLinear = clamp((stats.mid - 0.5) * contrast + 0.5 + brightness, 0.02, 0.98)
  const targetMid = clamp(target.mid, 0.02, 0.98)
  const gamma = clamp(
    Math.log(midLinear) / Math.log(targetMid),
    PARAM_SAFE_RANGE.gamma.min,
    PARAM_SAFE_RANGE.gamma.max
  )
  const saturation = clamp(
    stats.saturation > 0.01 ? target.saturation / stats.saturation : 1,
    PARAM_SAFE_RANGE.saturation.min,
    PARAM_SAFE_RANGE.saturation.max
  )
  const temperature = clamp(
    -stats.rbBias / 2 / 0.18,
    PARAM_SAFE_RANGE.temperature.min,
    PARAM_SAFE_RANGE.temperature.max
  )
  return { brightness, contrast, saturation, gamma, temperature }
}

/**
 * 算出这一段该用什么 `fx-color` 参数。
 *
 * 流程：按 `strength` 把目标从「素材原值」朝「基准」拉 → 闭式起点 →
 * 在直方图上迭代逼近 → 夹进合法范围。
 *
 * 返回里带着 `before` / `after` / `residual` / `clamped`，调用方（以及模型）
 * 据此判断这段到底被校成什么样，而不是只拿到五个数字。
 */
export function planAutoGrade(stats: FrameStats, options: AutoGradeOptions = {}): AutoGradePlan {
  const base = { ...DEFAULT_AUTO_GRADE, ...options }
  const target = options.target ?? DEFAULT_GRADE_TARGET
  const strength = clamp(base.strength, 0, 1)
  /**
   * 按强度插值出实际要打的目标。
   *
   * strength=1 时就是基准；小于 1 时目标往素材原值退一点，
   * 于是「有意压暗的氛围」这类创作意图不会被完全抹平。
   */
  /**
   * 每个指标的实际对齐强度 = 全局 strength × 该指标的权重。
   *
   * 权重把「技术性指标」和「内容性指标」分开（见 `GRADE_ALIGN_WEIGHT`）：
   * 饱和度只有 0.25，所以即便 strength=1，它也只朝群体值挪四分之一 ——
   * 这是「不把大面积白墙的镜头硬拉成和口红特写一样艳」的机制保证。
   */
  const mix = (from: number, to: number, weight: number): number =>
    from + (to - from) * strength * weight
  const effectiveTarget: GradeTarget = {
    black: mix(stats.black, target.black, GRADE_ALIGN_WEIGHT.black),
    white: mix(stats.white, target.white, GRADE_ALIGN_WEIGHT.white),
    mid: mix(stats.mid, target.mid, GRADE_ALIGN_WEIGHT.mid),
    saturation: mix(stats.saturation, target.saturation, GRADE_ALIGN_WEIGHT.saturation),
    rbBias: mix(stats.rbBias, target.rbBias, GRADE_ALIGN_WEIGHT.rbBias)
  }
  const targetRbBias = effectiveTarget.rbBias

  let params = seedParams(stats, effectiveTarget)
  let simulated = simulateGrade(stats, params)
  let iterations = 0
  let outcome: AutoGradePlan['outcome'] = 'max-iterations'
  /**
   * 残差加权总和。用来在迭代过程里挑「最好的那一组参数」。
   *
   * 必须留这个：迭代不是单调下降的 —— 参数互相耦合时会在目标附近振荡，
   * 最后一轮完全可能比中间某一轮更差。不记最优解的话，
   * 好不容易调到的那组参数会被后面的振荡覆盖掉。
   *
   * 权重和 `gradeConsistencyScore` 的惩罚项一致：中灰最重，因为曝光不齐最扎眼。
   */
  const errorOf = (sim: FrameStats): number =>
    Math.abs(effectiveTarget.mid - sim.mid) * 0.4 +
    Math.abs(effectiveTarget.black - sim.black) * 0.25 +
    Math.abs(effectiveTarget.white - sim.white) * 0.15 +
    Math.abs(effectiveTarget.saturation - sim.saturation) * 0.12 +
    Math.abs(targetRbBias - sim.rbBias) * 0.08

  let bestParams = params
  let bestSimulated = simulated
  let bestError = errorOf(simulated)
  /**
   * 阻尼系数。
   *
   * 不能按残差全量修正：五个参数互相影响，全量修正会在目标附近来回振荡
   * （改 contrast 拉开了跨度，同时把中灰推走，于是 gamma 反向过冲，下一轮再来）。
   * 0.55 是收敛速度和稳定性之间的折中，实测十几轮内能进容差。
   */
  const damping = 0.55
  /** 连续几轮参数几乎不动了。全部顶在边界上时会这样，再迭代纯属浪费。 */
  let stalled = 0
  for (let iter = 0; iter < base.maxIterations; iter += 1) {
    iterations = iter + 1
    const errBlack = effectiveTarget.black - simulated.black
    const errWhite = effectiveTarget.white - simulated.white
    const errMid = effectiveTarget.mid - simulated.mid
    const errSat = effectiveTarget.saturation - simulated.saturation
    const errRb = targetRbBias - simulated.rbBias
    const worst = Math.max(
      Math.abs(errBlack),
      Math.abs(errWhite),
      Math.abs(errMid),
      Math.abs(errSat),
      Math.abs(errRb)
    )
    if (worst <= base.tolerance) {
      outcome = 'converged'
      bestParams = params
      bestSimulated = simulated
      break
    }
    const next: GradeParams = { ...params }
    /**
     * contrast 管**跨度**：目标跨度比当前宽就加，窄就减。
     * 用比例修正而不是加法，因为 contrast 是乘性参数。
     */
    const currentSpan = Math.max(0.02, simulated.white - simulated.black)
    const wantedSpan = Math.max(0.02, effectiveTarget.white - effectiveTarget.black)
    next.contrast = clamp(
      params.contrast * (1 + damping * (wantedSpan / currentSpan - 1)),
      PARAM_SAFE_RANGE.contrast.min,
      PARAM_SAFE_RANGE.contrast.max
    )
    /**
     * brightness 管**平移**：黑白两端的误差，**外加一部分中灰误差**。
     *
     * 最后那一项（`errMid * 0.5`）是关键。第一版只让 gamma 去追中灰，
     * 于是求解器一路压 gamma（算出过 0.402 = `v ** 2.49`）把画面整体推塌。
     * 中灰偏了，先用安全的线性平移去够 —— brightness 改变曝光但不改层次关系；
     * 剩下够不到的那点再交给 gamma。
     */
    next.brightness = clamp(
      params.brightness + damping * ((errBlack + errWhite) / 2 + errMid * 0.5),
      PARAM_SAFE_RANGE.brightness.min,
      PARAM_SAFE_RANGE.brightness.max
    )
    /**
     * gamma 只做**中间调的收尾微调**。
     *
     * 中灰偏低要加大 gamma（`v ** (1/gamma)` 在 v<1 时随 gamma 增大而变大）。
     * 修正量乘 0.5 是刻意压制：让 brightness 先把大头挪掉，gamma 补最后一点。
     * 不压的话两个参数会抢着修同一个误差，gamma 又会跑到边界上去。
     */
    next.gamma = clamp(
      params.gamma * (1 + damping * 0.5 * (errMid / Math.max(0.05, simulated.mid))),
      PARAM_SAFE_RANGE.gamma.min,
      PARAM_SAFE_RANGE.gamma.max
    )
    // saturation 和 rbBias 各自只有一个参数管，没有耦合，可以修得更狠一点
    next.saturation = clamp(
      params.saturation * (1 + damping * (errSat / Math.max(0.02, simulated.saturation))),
      PARAM_SAFE_RANGE.saturation.min,
      PARAM_SAFE_RANGE.saturation.max
    )
    next.temperature = clamp(
      params.temperature + (errRb / 2 / 0.18) * damping,
      PARAM_SAFE_RANGE.temperature.min,
      PARAM_SAFE_RANGE.temperature.max
    )
    /**
     * 参数还在动吗。
     *
     * 全部顶在边界上时修正量会被 `clamp` 吃掉，参数一轮比一轮没变化 ——
     * 这说明已经到了 `fx-color` 的能力上限，不是「还没调够」。
     * 继续跑到轮数上限只是白费，而且会把结果报成「未收敛」，
     * 让人误以为算法有问题。
     */
    const moved =
      Math.abs(next.contrast - params.contrast) +
      Math.abs(next.brightness - params.brightness) +
      Math.abs(next.gamma - params.gamma) +
      Math.abs(next.saturation - params.saturation) +
      Math.abs(next.temperature - params.temperature)
    params = next
    simulated = simulateGrade(stats, params)
    const error = errorOf(simulated)
    if (error < bestError) {
      bestError = error
      bestParams = params
      bestSimulated = simulated
    }
    if (moved < 1e-5) {
      stalled += 1
      // 连着两轮不动才判定，一轮可能只是刚好落在拐点上
      if (stalled >= 2) {
        outcome = 'at-limit'
        break
      }
    } else {
      stalled = 0
    }
  }
  // 用整个迭代过程里最好的那一组，而不是最后一轮的
  params = bestParams
  simulated = bestSimulated

  const clamped: Array<keyof GradeParams> = []
  for (const key of Object.keys(PARAM_SAFE_RANGE) as Array<keyof GradeParams>) {
    const limit = PARAM_SAFE_RANGE[key]
    // 贴边就算夹过：说明迭代想往外走但被拦住了，残差里那一项必然还在
    if (params[key] <= limit.min + 1e-6 || params[key] >= limit.max - 1e-6) clamped.push(key)
  }
  if (outcome !== 'converged' && clamped.length) outcome = 'at-limit'

  /**
   * 把「哪一项顶住了」翻成一句人话。
   *
   * 这句会原样转给模型。没有它的话，模型看到 `converged: false` 只会重试 ——
   * 而重试不可能有别的结果，因为顶住的是 `fx-color` 的参数范围，不是迭代轮数。
   * 说清楚「这段素材需要换手段」才能让它往下走。
   */
  const noteParts: string[] = []
  if (clamped.includes('temperature')) {
    noteParts.push(
      `白平衡偏得超出一级校色的安全范围（色温到 ±${PARAM_SAFE_RANGE.temperature.max} 就停，还差 ${Math.abs(targetRbBias - simulated.rbBias).toFixed(3)}）。` +
      '这段素材的底色和别的段对不齐，要么换素材，要么单独叠一层 fx-tint / fx-hue 手动补。'
    )
  }
  if (clamped.includes('contrast')) {
    noteParts.push('对比度到了安全上限，素材动态范围和别的段差得较多；再拉会削顶，削掉的层次不可恢复。')
  }
  if (clamped.includes('brightness')) {
    noteParts.push('亮度到了安全上限，这段素材整体过暗或过亮；再拉会把暗部抬成灰。')
  }
  if (clamped.includes('saturation')) {
    noteParts.push(
      '饱和度到了安全上限（±12%）。这通常**不是问题** —— 饱和度本来就该跟着画面内容走' +
      '（白墙镜头天然淡、口红特写天然艳），强行拉齐反而会把肤色推成橙红。'
    )
  }
  if (clamped.includes('gamma')) {
    noteParts.push(
      '伽马到了安全上限。中间调和目标差得较多，但再往下压就不是校色而是重构画面了 ——' +
      '需要的是二级调色（分区/曲线），不是一级校色。'
    )
  }
  if (!noteParts.length && outcome === 'max-iterations') {
    noteParts.push('迭代轮数用完但仍在逼近，残差见 residual —— 通常已经足够接近，不影响观感。')
  }

  const round = (value: number): number => Number(value.toFixed(3))
  return {
    params: {
      brightness: round(params.brightness),
      contrast: round(params.contrast),
      saturation: round(params.saturation),
      gamma: round(params.gamma),
      temperature: round(params.temperature)
    },
    effectiveTarget: {
      black: round(effectiveTarget.black),
      white: round(effectiveTarget.white),
      mid: round(effectiveTarget.mid),
      saturation: round(effectiveTarget.saturation),
      rbBias: round(effectiveTarget.rbBias)
    },
    residual: {
      black: round(effectiveTarget.black - simulated.black),
      white: round(effectiveTarget.white - simulated.white),
      mid: round(effectiveTarget.mid - simulated.mid),
      saturation: round(effectiveTarget.saturation - simulated.saturation),
      rbBias: round(targetRbBias - simulated.rbBias)
    },
    iterations,
    converged: outcome === 'converged',
    outcome,
    clamped,
    note: noteParts.join(' '),
    before: {
      black: round(stats.black),
      white: round(stats.white),
      mid: round(stats.mid),
      mean: round(stats.mean),
      saturation: round(stats.saturation),
      rbBias: round(stats.rbBias)
    },
    after: {
      black: round(simulated.black),
      white: round(simulated.white),
      mid: round(simulated.mid),
      mean: round(simulated.mean),
      saturation: round(simulated.saturation),
      rbBias: round(simulated.rbBias)
    }
  }
}

/**
 * 段间一致性打分：把若干段校色后的测光拿来比，给一个 0–100 的整齐度。
 *
 * 用途是自检 —— 「段间色彩是否一致」以前没有任何可量化的判据，
 * 只能靠人看。有了这个分数，校色到底有没有奏效可以直接对比数字。
 *
 * 算法：四项指标各取标准差，按各自的可感知尺度归一化后加权求和。
 * 亮度类（黑场/中灰）权重高于饱和度与白平衡，因为曝光不齐最容易被看出来。
 */
export function gradeConsistencyScore(
  list: Array<Pick<FrameStats, 'black' | 'mid' | 'saturation' | 'rbBias'>>
): {
  score: number
  spread: { black: number; mid: number; saturation: number; rbBias: number }
  /** 各项扣了多少分，用来解释分数低是低在哪 */
  penaltyBy: { black: number; mid: number; saturation: number; rbBias: number }
} {
  const zero = { black: 0, mid: 0, saturation: 0, rbBias: 0 }
  if (list.length < 2) return { score: 100, spread: zero, penaltyBy: zero }
  const stdev = (values: number[]): number => {
    const mean = values.reduce((sum, item) => sum + item, 0) / values.length
    const variance = values.reduce((sum, item) => sum + (item - mean) ** 2, 0) / values.length
    return Math.sqrt(variance)
  }
  const spread = {
    black: stdev(list.map((item) => item.black)),
    mid: stdev(list.map((item) => item.mid)),
    saturation: stdev(list.map((item) => item.saturation)),
    rbBias: stdev(list.map((item) => item.rbBias))
  }
  /**
   * 归一化尺度：各项「差这么多才算明显看得出来」。
   *
   * 这几个数字必须和 `GRADE_ALIGN_WEIGHT` 的策略自洽，否则评分会为
   * 「我们刻意不去对齐的东西」扣分，看起来像没修好。饱和度的尺度最宽（0.15）
   * 正是因为它是内容依赖的 —— 一批素材里有白墙也有口红特写时，
   * 饱和度离散 0.08 是正常的，不该判成缺陷。
   *
   * 中灰 0.08 / 黑场 0.10：专业调色里中灰标准差压到 0.04 以内已算相当整齐。
   * 白平衡 0.10：`temperature` 的物理校正能力只有 ±0.072（±0.2 × 0.18 × 2），
   * 尺度定得比这更严的话，分数会永远上不去而且无法改善。
   */
  const penaltyBy = {
    mid: (spread.mid / 0.08) * 0.4,
    black: (spread.black / 0.1) * 0.25,
    saturation: (spread.saturation / 0.15) * 0.2,
    rbBias: (spread.rbBias / 0.1) * 0.15
  }
  const penalty = penaltyBy.mid + penaltyBy.black + penaltyBy.saturation + penaltyBy.rbBias
  const round4 = (value: number): number => Number(value.toFixed(4))
  return {
    score: Math.round(clamp(100 - penalty * 100, 0, 100)),
    spread: {
      black: round4(spread.black),
      mid: round4(spread.mid),
      saturation: round4(spread.saturation),
      rbBias: round4(spread.rbBias)
    },
    penaltyBy: {
      black: Math.round(penaltyBy.black * 100),
      mid: Math.round(penaltyBy.mid * 100),
      saturation: Math.round(penaltyBy.saturation * 100),
      rbBias: Math.round(penaltyBy.rbBias * 100)
    }
  }
}
